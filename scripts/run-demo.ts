/**
 * Repeatable demo: trigger -> ingestion -> AI (live) or MOCK -> validation -> CRM update -> audit log.
 * Usage: npm run demo:run            (all fixture runs, in order)
 *        npm run demo:run -- fixtures/whatsapp/run-1-viewing-proposal.json
 * Writes docs/run-evidence/<date>-<run>.md + .json
 */
import fs from "node:fs";
import path from "node:path";
import { prisma } from "@/lib/db";
import { runIngestion } from "@/lib/ingestion/pipeline";
import { MockProvider, loadFixture, listFixtureFiles } from "@/lib/integrations/mock";
import { aiMode, aiModel } from "@/lib/ai/analyze";
import { STATUS_LABELS_HE } from "@/lib/crm/status";

const OUT = path.join(process.cwd(), "docs", "run-evidence");

async function snapshot(userId: string) {
  const cands = await prisma.candidate.findMany({ where: { userId }, include: { apartment: true, tasks: true, proposals: true }, orderBy: { id: "asc" } });
  return Object.fromEntries(cands.map((c) => [c.id, { address: c.apartment.address, status: c.status, viewingAt: c.viewingAt?.toISOString() ?? null, viewingConfirmed: c.viewingConfirmed, tasks: c.tasks.length, pendingProposals: c.proposals.filter((p) => p.state === "pending").length }]));
}

async function runOne(file: string, userId: string) {
  const fx = loadFixture(file);
  const providerId = fx.provider === "whatsapp" ? "mock_whatsapp" : "mock_gmail";
  const conn = await prisma.connection.findUniqueOrThrow({ where: { userId_provider: { userId, provider: providerId } } });
  const before = await snapshot(userId);
  const provider = new MockProvider(providerId, fx.provider === "whatsapp" ? "whatsapp" : "email", [file]);
  const summary = await runIngestion({ userId, connectionId: conn.id, trigger: "demo", provider, ignoreCursor: true });
  const after = await snapshot(userId);
  const analyses = await prisma.analysisRun.findMany({ where: { message: { ingestionRunId: summary.runId } }, include: { message: true, proposals: true } });
  const events = await prisma.auditEvent.findMany({ where: { createdAt: { gte: new Date(Date.now() - summary.latencyMs - 2000) } }, orderBy: { createdAt: "asc" } });
  const diff = Object.entries(after).filter(([k, v]) => JSON.stringify(v) !== JSON.stringify(before[k])).map(([k, v]) => ({ candidate: k, before: before[k], after: v }));

  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const base = path.basename(file, ".json");
  const name = `${stamp}-${base}`;
  const record = { date: new Date().toISOString(), timezone: "Asia/Jerusalem", input: { file, description: fx.description, messages: fx.chats.flatMap((c) => c.messages.map((m) => ({ chat: c.externalChatId, ...m }))) }, aiMode: aiMode(), model: aiMode() === "live" ? aiModel() : "MOCK-recorded-fixture", summary, analyses: analyses.map((a) => ({ messageExternalId: a.message.externalId, mode: a.mode, model: a.modelVersion, prompt: a.promptVersion, validated: a.validated, latencyMs: a.latencyMs, inputTokens: a.inputTokens, outputTokens: a.outputTokens, output: a.output ? JSON.parse(a.output) : null, errors: a.validationErrors, proposals: a.proposals.map((p) => ({ kind: p.kind, state: p.state, reason: p.reason, payload: JSON.parse(p.payload) })) })), diff, auditEvents: events.map((e) => ({ at: e.createdAt.toISOString(), candidate: e.candidateId, actor: e.actor, type: e.type, summary: e.summary })) };
  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(path.join(OUT, `${name}.json`), JSON.stringify(record, null, 2));

  const md = `# Run evidence — ${base}

- **Date:** ${record.date} (UTC; display timezone Asia/Jerusalem)
- **Input file:** \`${file}\` — ${fx.description}
- **AI mode:** ${record.aiMode === "live" ? `LIVE (${record.model})` : "**MOCK** (recorded fixtures, no model call)"}
- **Ingestion run id:** ${summary.runId}
- **Counts:** input ${summary.inputCount}, processed ${summary.outputCount}, skipped (duplicates) ${summary.skippedCount}, failures ${summary.failures.length}
- **Duration:** ${summary.latencyMs} ms

## Input messages
${record.input.messages.map((m) => `- \`${m.externalId}\` (${m.direction}, ${m.sentAt}) **${m.senderLabel}:** ${m.body.replace(/\n/g, " ")}`).join("\n")}

## Structured outputs (validated against ExtractionSchema)
${record.analyses.length ? record.analyses.map((a) => `### ${a.messageExternalId} — ${a.mode.toUpperCase()}, ${a.latencyMs} ms, validated=${a.validated}
\`\`\`json
${JSON.stringify(a.output ?? a.errors, null, 2)}
\`\`\`
Proposals: ${a.proposals.length ? a.proposals.map((p) => `${p.kind} → ${p.state} (${p.reason})`).join("; ") : "none"}`).join("\n\n") : "_No inbound messages were analyzed (duplicates or outbound only)._"}

## CRM differences (before → after)
${diff.length ? diff.map((d) => `- **${d.candidate}** (${d.after.address}): ${STATUS_LABELS_HE[d.before.status as keyof typeof STATUS_LABELS_HE] ?? d.before.status} → ${STATUS_LABELS_HE[d.after.status as keyof typeof STATUS_LABELS_HE] ?? d.after.status}; viewingAt ${d.before.viewingAt ?? "—"} → ${d.after.viewingAt ?? "—"} (confirmed=${d.after.viewingConfirmed}); tasks ${d.before.tasks} → ${d.after.tasks}; pending proposals ${d.before.pendingProposals} → ${d.after.pendingProposals}`).join("\n") : "_No CRM fields changed (expected for duplicate re-runs and unlinked conversations)._"}

## Audit events written during this run
${record.auditEvents.map((e) => `- ${e.at} [${e.actor}/${e.type}] ${e.candidate}: ${e.summary}`).join("\n") || "_none_"}

## Errors
${summary.failures.length ? summary.failures.map((f) => `- ${f.externalId}: ${f.error}`).join("\n") : "none"}

## Pipeline log
${summary.log.map((l) => `- ${l.t} **${l.step}** ${l.detail}`).join("\n")}
`;
  fs.writeFileSync(path.join(OUT, `${name}.md`), md);
  console.log(`✔ ${base}: processed ${summary.outputCount}, skipped ${summary.skippedCount}, failures ${summary.failures.length} → docs/run-evidence/${name}.md`);
  return summary;
}

async function main() {
  const user = await prisma.user.findUniqueOrThrow({ where: { email: "demo@studentnest.local" } });
  const args = process.argv.slice(2);
  const files = args.length ? args : [...listFixtureFiles("whatsapp"), ...listFixtureFiles("email")];
  console.log(`AI mode: ${aiMode()}${aiMode() === "live" ? ` (${aiModel()})` : " — set ANTHROPIC_API_KEY for a real model call"}`);
  for (const f of files) await runOne(f, user.id);
  if (!args.length) {
    console.log("Re-running run 1 to demonstrate idempotency…");
    await runOne(listFixtureFiles("whatsapp")[0], user.id);
  }
}

main().catch((e) => { console.error(e); process.exit(1); }).finally(() => prisma.$disconnect());
