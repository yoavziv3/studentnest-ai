import fs from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { freshTestDb } from "./setup-db";
import { CONTRACT_3_ANSWER, fixedModel } from "./contract-fixtures";

// The session is replaced by a fixed user; the routes, the analysis and the database are real.
let sessionUser: { id: string } | null = { id: "user-demo" };
vi.mock("@/lib/auth", async (original) => ({ ...(await original<typeof import("@/lib/auth")>()), apiUser: async () => sessionUser }));

freshTestDb();
const { prisma } = await import("@/lib/db");
const { hashPassword } = await import("@/lib/auth");
const { analyzeContract, cleanFileName, parseModelOutput } = await import("@/lib/contracts/analyze");
const { deleteAnalysis, discardFollowup, followupText, parseFollowup, prepareFollowup, saveFollowupText, setFollowupSent } = await import("@/lib/contracts/followup");
const { parseReport } = await import("@/lib/contracts/view");
const { GET: downloadReport } = await import("@/app/api/contracts/[id]/report/route");
const { POST: upload } = await import("@/app/api/contracts/analyze/route");
const { GET: hook } = await import("@/app/api/hooks/contract-received/route");

const USER = "user-demo";
const CANDIDATE = "cand-002"; // שדרות בן גוריון 105, contact יוסי כהן
const other = await prisma.user.create({ data: { email: "other@example.com", name: "אחר", passwordHash: await hashPassword("other-password-1") } });
const pdf = new Uint8Array(fs.readFileSync("fixtures/contracts/contract-3-missing-contradicting.pdf"));
const file = (name = "contract-3-missing-contradicting.pdf", bytes = pdf) => ({ name, bytes });
const analyses = () => prisma.contractAnalysis.count();
const done = async (candidateId: string | null = null) => {
  const r = await analyzeContract(USER, file(), { model: fixedModel(CONTRACT_3_ANSWER).model, candidateId });
  if (!r.ok) throw new Error(r.error);
  return r.id;
};

describe("process 4: one analysis run", () => {
  it("stores a report for a readable contract and logs the run", async () => {
    const { model, calls } = fixedModel(CONTRACT_3_ANSWER);
    const r = await analyzeContract(USER, file("C:\\Users\\me\\חוזה שכירות.pdf"), { model, candidateId: CANDIDATE, now: new Date("2026-12-22T10:00:00Z") });
    expect(r).toMatchObject({ ok: true, state: "done" });
    if (!r.ok) return;
    expect(calls).toEqual([expect.objectContaining({ fileName: "חוזה שכירות.pdf", today: "22.12.2026" })]);
    const row = await prisma.contractAnalysis.findUniqueOrThrow({ where: { id: r.id } });
    expect(row).toMatchObject({ userId: USER, candidateId: CANDIDATE, fileName: "חוזה שכירות.pdf", pageCount: 2, partial: true, modelVersion: "test-model", inputTokens: 1000 });
    const report = parseReport(row.report)!;
    expect(report.rows.length).toBeGreaterThanOrEqual(15);
    expect(report.textLayer).toBe(true);
    const run = await prisma.ingestionRun.findFirstOrThrow({ where: { userId: USER, provider: "contracts" }, orderBy: { startedAt: "desc" } });
    expect(run).toMatchObject({ inputCount: 1, outputCount: 1 });
    expect(JSON.parse(run.log!).steps.map((s: { step: string }) => s.step)).toEqual(["received", "file", "model", "validate", "topics", "quotes", "levels"]);
    const audit = await prisma.auditEvent.findFirstOrThrow({ where: { candidateId: CANDIDATE, type: "contract" } });
    expect(audit.summary).toContain("חוזה שכירות.pdf");
  });

  it("refuses an upload that is not a PDF, is empty, or names another account's apartment, and stores nothing", async () => {
    const before = await analyses();
    const { model, calls } = fixedModel(CONTRACT_3_ANSWER);
    expect(await analyzeContract(USER, file("notes.pdf", new TextEncoder().encode("hello, this is text")), { model })).toEqual({ ok: false, error: "אפשר להעלות קובץ PDF בלבד." });
    expect(await analyzeContract(USER, file("empty.pdf", new Uint8Array()), { model })).toMatchObject({ ok: false });
    expect(await analyzeContract(other.id, file(), { model, candidateId: CANDIDATE })).toEqual({ ok: false, error: "הדירה שנבחרה לא נמצאה." });
    expect(calls).toHaveLength(0);
    expect(await analyses()).toBe(before);
  });

  it("stops at an unreadable file before the model, and asks for a proper file", async () => {
    const { model, calls } = fixedModel(CONTRACT_3_ANSWER);
    const r = await analyzeContract(USER, file("broken.pdf", new TextEncoder().encode("%PDF-1.7\nnot a real pdf body")), { model });
    expect(r).toMatchObject({ ok: true, state: "unreadable" });
    expect(calls).toHaveLength(0);
    if (r.ok) expect(r.message).toContain("יש להעלות קובץ תקין");
  });

  it("stops when the model finds the file unreadable or not a lease contract", async () => {
    const unreadable = await analyzeContract(USER, file(), { model: fixedModel({ ...CONTRACT_3_ANSWER, readable: false, unreadable_reason: "הסריקה מטושטשת" }).model });
    expect(unreadable).toMatchObject({ ok: true, state: "unreadable", message: "הקובץ אינו קריא: הסריקה מטושטשת. יש להעלות קובץ תקין." });
    const notLease = await analyzeContract(USER, file(), { model: fixedModel({ ...CONTRACT_3_ANSWER, is_lease_contract: false }).model });
    expect(notLease).toMatchObject({ ok: true, state: "not_a_lease" });
    if (notLease.ok) expect((await prisma.contractAnalysis.findUniqueOrThrow({ where: { id: notLease.id } })).report).toBeNull();
  });

  it("produces no report from an answer that is cut off or has the wrong structure", async () => {
    expect(await analyzeContract(USER, file(), { model: fixedModel(CONTRACT_3_ANSWER, { stopReason: "max_tokens" }).model })).toMatchObject({ ok: true, state: "failed" });
    expect(await analyzeContract(USER, file(), { model: fixedModel({ rows: [] }).model })).toMatchObject({ ok: true, state: "failed" });
    expect(await analyzeContract(USER, file(), { model: fixedModel("no json here").model })).toMatchObject({ ok: true, state: "failed" });
    expect(await analyzeContract(USER, file(), { model: async () => { throw new Error("network"); } })).toMatchObject({ ok: true, state: "failed", message: "התקבלה שגיאה בהפעלת המודל. נסו שוב בעוד רגע." });
    expect(await analyzeContract(USER, file(), { model: null })).toMatchObject({ ok: true, state: "failed" });
  });

  it("accepts enum values in another capitalisation and JSON wrapped in text", () => {
    const loud = { ...CONTRACT_3_ANSWER, rows: CONTRACT_3_ANSWER.rows.map((r) => ({ ...r, topic: r.topic.toUpperCase(), status: r.status.toUpperCase(), signals: r.signals.map((s) => s.toUpperCase()) })) };
    expect(parseModelOutput("```json\n" + JSON.stringify(loud) + "\n```").ok).toBe(true);
    expect(cleanFileName("../../etc/passwd\u0000.pdf")).toBe("passwd.pdf");
  });
});

describe("process 4: the endpoints", () => {
  it("serves the Word report to its owner only", async () => {
    const id = await done();
    const ctx = { params: Promise.resolve({ id }) };
    const res = await downloadReport(new Request("http://x"), ctx);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("wordprocessingml");
    expect(res.headers.get("content-disposition")).toContain("Lease_Analysis_contract-3-missing-contradicting_");
    const bytes = new Uint8Array(await res.arrayBuffer());
    expect([bytes[0], bytes[1]]).toEqual([0x50, 0x4b]); // a zip package
    sessionUser = { id: other.id };
    expect((await downloadReport(new Request("http://x"), ctx)).status).toBe(404);
    sessionUser = null;
    expect((await downloadReport(new Request("http://x"), ctx)).status).toBe(401);
    sessionUser = { id: USER };
  });

  it("answers an upload as a stream that ends with the result", async () => {
    const form = new FormData();
    form.set("file", new File([new TextEncoder().encode("plain text")], "x.pdf", { type: "application/pdf" }));
    const res = await upload(new Request("http://x/api/contracts/analyze", { method: "POST", body: form }));
    expect(res.status).toBe(200);
    const lines = (await res.text()).trim().split("\n").map((l) => JSON.parse(l));
    expect(lines[lines.length - 1]).toEqual({ type: "result", ok: false, error: "אפשר להעלות קובץ PDF בלבד." });
    sessionUser = null;
    expect((await upload(new Request("http://x/api/contracts/analyze", { method: "POST", body: form }))).status).toBe(401);
    sessionUser = { id: USER };
    expect((await upload(new Request("http://x/api/contracts/analyze", { method: "POST", body: new FormData() }))).status).toBe(400);
  });

  it("shows the latest analysis of a card in stage 'contract received'", async () => {
    await prisma.candidate.update({ where: { id: CANDIDATE }, data: { status: "CONTRACT_RECEIVED" } });
    await done(CANDIDATE);
    const body = await (await hook()).json();
    expect(body).toMatchObject({ module: "contract-analysis", status: "active" });
    const card = body.candidates.find((c: { candidate_id: string }) => c.candidate_id === CANDIDATE);
    expect(card.analysis).toMatchObject({ file_name: "contract-3-missing-contradicting.pdf", partial: true });
    expect(card.analysis.questions).toBeGreaterThan(0);
  });
});

describe("process 4 to process 3: the follow-up message", () => {
  it("builds the message from the approved questions and opens a task on the apartment card", async () => {
    const id = await done();
    const report = parseReport((await prisma.contractAnalysis.findUniqueOrThrow({ where: { id } })).report)!;
    const [q1, q2] = report.questions;
    expect(await prepareFollowup(USER, id, { questionIds: [], candidateId: CANDIDATE })).toEqual({ error: "יש לבחור לפחות שאלה אחת." });
    expect(await prepareFollowup(other.id, id, { questionIds: [q1.id], candidateId: null })).toEqual({ error: "הניתוח לא נמצא." });
    expect(await prepareFollowup(USER, id, { questionIds: [q2.id, q1.id, "q999"], candidateId: CANDIDATE })).toEqual({ ok: true });

    const row = await prisma.contractAnalysis.findUniqueOrThrow({ where: { id } });
    const followup = parseFollowup(row.followup)!;
    expect(row.candidateId).toBe(CANDIDATE);
    expect(followup.questionIds).toEqual([q1.id, q2.id]);
    expect(followup.text).toBe(`שלום יוסי כהן,\nעברתי על טיוטת חוזה השכירות ויש לי כמה שאלות לפני החתימה:\n1. ${q1.text}\n2. ${q2.text}\nאשמח לתשובה. תודה!`);
    const task = await prisma.task.findFirstOrThrow({ where: { candidateId: CANDIDATE, dedupeKey: `contract-followup:${id}` } });
    expect(task).toMatchObject({ title: "לשלוח לבעל הדירה את השאלות על החוזה", state: "open" });
    expect(await prisma.auditEvent.count({ where: { candidateId: CANDIDATE, type: "contract", summary: { contains: "אושרה הודעת המשך" } } })).toBeGreaterThan(0);
  });

  it("keeps the student's wording, marks the message as sent and closes the task", async () => {
    const id = await done();
    const report = parseReport((await prisma.contractAnalysis.findUniqueOrThrow({ where: { id } })).report)!;
    await prepareFollowup(USER, id, { questionIds: [report.questions[0].id], candidateId: CANDIDATE });
    const read = async () => parseFollowup((await prisma.contractAnalysis.findUniqueOrThrow({ where: { id } })).followup)!;
    expect((await read()).text).toContain("יש לי שאלה אחת לפני החתימה");

    expect(await saveFollowupText(USER, id, "  היי יוסי, רציתי לשאול על החוזה.  ")).toEqual({ ok: true });
    expect((await read()).edited).toBe("היי יוסי, רציתי לשאול על החוזה.");
    expect(await saveFollowupText(USER, id, "")).toEqual({ ok: true });
    expect((await read()).edited).toBeNull();
    expect(await saveFollowupText(USER, id, "א".repeat(3001))).toMatchObject({ error: expect.stringContaining("ארוכה מדי") });

    expect(await setFollowupSent(USER, id, true)).toEqual({ ok: true });
    expect((await read()).sentAt).toBeTruthy();
    const task = () => prisma.task.findFirstOrThrow({ where: { candidateId: CANDIDATE, dedupeKey: `contract-followup:${id}` } });
    expect((await task()).state).toBe("done");
    expect(await saveFollowupText(USER, id, "שינוי אחרי שליחה")).toEqual({ error: "ההודעה כבר סומנה כנשלחה." });
    expect(await setFollowupSent(USER, id, false)).toEqual({ ok: true });
    expect((await task()).state).toBe("open");
  });

  it("works without an apartment card, and can be discarded or deleted with the analysis", async () => {
    const id = await done();
    const report = parseReport((await prisma.contractAnalysis.findUniqueOrThrow({ where: { id } })).report)!;
    expect(await prepareFollowup(USER, id, { questionIds: [report.questions[0].id], candidateId: null })).toEqual({ ok: true });
    expect(followupText(["שאלה?"], null)).toBe("שלום,\nעברתי על טיוטת חוזה השכירות ויש לי שאלה אחת לפני החתימה:\n1. שאלה?\nאשמח לתשובה. תודה!");
    expect(await discardFollowup(USER, id)).toEqual({ ok: true });
    expect((await prisma.contractAnalysis.findUniqueOrThrow({ where: { id } })).followup).toBeNull();

    await prepareFollowup(USER, id, { questionIds: [report.questions[0].id], candidateId: CANDIDATE });
    expect(await deleteAnalysis(other.id, id)).toEqual({ error: "הניתוח לא נמצא." });
    expect(await deleteAnalysis(USER, id)).toEqual({ ok: true });
    expect(await prisma.contractAnalysis.findUnique({ where: { id } })).toBeNull();
    expect(await prisma.task.count({ where: { dedupeKey: `contract-followup:${id}` } })).toBe(0);
  });

  it("keeps the analysis when its apartment card is deleted", async () => {
    const cand = await prisma.candidate.findFirstOrThrow({ where: { userId: USER, id: "cand-004" } });
    const id = await done(cand.id);
    const { deleteCandidate } = await import("@/lib/crm/service");
    expect(await deleteCandidate(USER, cand.id)).toMatchObject({ ok: true });
    expect(await prisma.contractAnalysis.findUniqueOrThrow({ where: { id } })).toMatchObject({ candidateId: null, state: "done" });
  });
});
