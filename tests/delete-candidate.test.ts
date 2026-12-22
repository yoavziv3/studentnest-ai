import { describe, expect, it } from "vitest";
import { freshTestDb } from "./setup-db";

freshTestDb();
process.env.GEOCODING = "off";
const { prisma } = await import("@/lib/db");
const { deleteCandidate } = await import("@/lib/crm/service");
const { intakeListing, addLeadToPipeline } = await import("@/lib/listings/intake");

const USER = "user-demo";

describe("deleting a card", () => {
  it("removes the card with everything stored for it and leaves other cards alone", async () => {
    const before = await prisma.candidate.count({ where: { userId: USER } });
    const r = await intakeListing(USER, { address: "רחוב המחיקה 5", monthly_rent: 2500, contact_name: "בודק", contact_phone: "0547770001" });
    if (!r.ok) throw new Error("intake failed");
    const added = await addLeadToPipeline(USER, r.leadId);
    if ("error" in added) throw new Error(added.error);
    const id = added.candidateId;
    const conn = await prisma.connection.upsert({ where: { userId_provider: { userId: USER, provider: "mac_whatsapp" } }, update: {}, create: { userId: USER, provider: "mac_whatsapp", state: "connected" } });
    await prisma.chatAllowlist.create({ data: { connectionId: conn.id, externalChatId: "del-chat@lid", label: "בודק", candidateId: id } });
    const conv = await prisma.conversation.create({ data: { userId: USER, provider: "mac_whatsapp", externalChatId: "del-chat@lid", candidateId: id, title: "בודק" } });
    await prisma.message.create({ data: { conversationId: conv.id, userId: USER, provider: "mac_whatsapp", externalId: "del-1", direction: "outbound", senderLabel: "אני", body: "שלום", sentAt: new Date() } });
    await prisma.task.create({ data: { candidateId: id, title: "לבדוק", dedupeKey: "t1" } });
    const apartmentId = (await prisma.candidate.findUniqueOrThrow({ where: { id } })).apartmentId;

    expect(await deleteCandidate("someone-else", id)).toEqual({ error: "הדירה לא נמצאה" });
    expect(await deleteCandidate(USER, id)).toMatchObject({ ok: true, address: "רחוב המחיקה 5" });

    expect(await prisma.candidate.count({ where: { id } })).toBe(0);
    expect(await prisma.apartment.count({ where: { id: apartmentId } })).toBe(0);
    expect(await prisma.conversation.count({ where: { id: conv.id } })).toBe(0);
    expect(await prisma.message.count({ where: { externalId: "del-1" } })).toBe(0);
    expect(await prisma.task.count({ where: { candidateId: id } })).toBe(0);
    expect(await prisma.landlordContact.count({ where: { candidateId: id } })).toBe(0);
    expect(await prisma.chatAllowlist.count({ where: { externalChatId: "del-chat@lid" } })).toBe(0);
    // the listing it came from stays known (so a sync does not bring it back) but is out of the inbox
    const lead = await prisma.listingLead.findUniqueOrThrow({ where: { id: r.leadId } });
    expect(lead).toMatchObject({ state: "dismissed", candidateId: null });
    expect((await intakeListing(USER, { address: "רחוב המחיקה 5", contact_phone: "0547770001" }))).toMatchObject({ ok: true, created: false });
    expect(await prisma.candidate.count({ where: { userId: USER } })).toBe(before);
  });
});
