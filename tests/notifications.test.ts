import { describe, expect, it } from "vitest";
import { freshTestDb } from "./setup-db";

freshTestDb();
const { prisma } = await import("@/lib/db");
const { notify, resolveProposal } = await import("@/lib/crm/service");
const { PROPOSAL_HANDLED_HE, PROPOSAL_NOTICE_HE, candidateHref, countUnread, listNotifications } = await import("@/lib/crm/notifications");

const USER = "user-demo";

describe("notifications about AI proposals", () => {
  it("stop asking for approval once the proposal is decided, on the list and on the bell", async () => {
    const candidate = await prisma.candidate.findFirstOrThrow({ where: { userId: USER } });
    const analysis = await prisma.analysisRun.findFirst() ?? await (async () => {
      const conv = await prisma.conversation.create({ data: { userId: USER, provider: "mac_whatsapp", externalChatId: "notice@lid", candidateId: candidate.id, title: "בודק" } });
      const message = await prisma.message.create({ data: { conversationId: conv.id, userId: USER, provider: "mac_whatsapp", externalId: "notice-1", direction: "inbound", senderLabel: "בודק", body: "שלום", sentAt: new Date() } });
      return prisma.analysisRun.create({ data: { messageId: message.id, promptVersion: "t", modelVersion: "t", mode: "mock", rawOutput: "{}", validated: true, latencyMs: 1 } });
    })();
    const start = await countUnread(USER);
    const summary = "שכר הדירה בהודעה (3400) שונה מהרשום (3200)";
    const proposal = await prisma.proposal.create({ data: { candidateId: candidate.id, analysisId: analysis.id, kind: "field", payload: JSON.stringify({ kind: "field", field: "notes", current: null, proposed: "x", summary_he: summary }) } });
    const notice = await notify(USER, PROPOSAL_NOTICE_HE, summary, candidateHref(candidate.id));
    await notify(USER, "דירה מתאימה", "₪2,500", "/discover");
    const find = async () => (await listNotifications(USER, 50)).find((n) => n.id === notice.id)!;

    expect(await countUnread(USER)).toBe(start + 2);
    expect(await find()).toMatchObject({ handled: false, title: PROPOSAL_NOTICE_HE });

    await resolveProposal({ userId: USER, proposalId: proposal.id, approve: false });

    expect(await find()).toMatchObject({ handled: true, title: PROPOSAL_HANDLED_HE });
    expect(await countUnread(USER)).toBe(start + 1); // the other notification still counts
    // only the display changes: the stored notification is untouched
    expect(await prisma.notification.findUniqueOrThrow({ where: { id: notice.id } })).toMatchObject({ title: PROPOSAL_NOTICE_HE, readAt: null });
  });
});
