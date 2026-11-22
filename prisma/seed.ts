import { PrismaClient } from "@prisma/client";
import crypto from "node:crypto";

const prisma = new PrismaClient();

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  return `${salt}:${crypto.scryptSync(password, salt, 64).toString("hex")}`;
}

export const DEMO_EMAIL = "demo@studentnest.local";
export const DEMO_PASSWORD = "demo1234";

const APARTMENTS = [
  { id: "apt-001", address: "רחוב רגר 12", neighborhood: "שכונה ד׳", monthlyRent: 3200, roomCount: 3, sqm: 78, furnished: true, listingSource: "יד2 (דוגמה)", description: "דירת 3 חדרים משופצת, מרפסת שמש, 12 דק׳ הליכה מהאוניברסיטה.", imageUrl: "https://images.unsplash.com/photo-1502672260266-1c1ef2d93688?w=800&q=70", landlord: { name: "דנה לוי", phone: "050-555-0001", email: "dana.levi@example.com" } },
  { id: "apt-002", address: "שדרות בן גוריון 105", neighborhood: "שכונה ג׳", monthlyRent: 3400, roomCount: 4, sqm: 95, furnished: false, listingSource: "פייסבוק (דוגמה)", description: "דירת 4 חדרים לשותפים, קומה 2, חניה.", imageUrl: "https://images.unsplash.com/photo-1484154218962-a197022b5858?w=800&q=70", landlord: { name: "יוסי כהן", phone: "052-555-0002", email: "yossi.cohen@example.com" } },
  { id: "apt-003", address: "הפלמ״ח 7", neighborhood: "שכונה ב׳", monthlyRent: 3100, roomCount: 3, sqm: 70, furnished: true, listingSource: "הומלס (דוגמה)", description: "3 חדרים מרוהטת, ממ״ד, קרוב לסורוקה.", imageUrl: "https://images.unsplash.com/photo-1522708323590-d24dbb6b0267?w=800&q=70", landlord: { name: "מיכל אברהם", phone: "054-555-0003", email: "michal.a@example.com" } },
  { id: "apt-004", address: "רחוב מצדה 27", neighborhood: "שכונה א׳", monthlyRent: 2950, roomCount: 3, sqm: 72, furnished: false, listingSource: "קבוצת סטודנטים (דוגמה)", description: "דירה שקטה, קומה ראשונה, מתאימה לזוג או שותפים.", imageUrl: "https://images.unsplash.com/photo-1493809842364-78817add7ffb?w=800&q=70", landlord: { name: "אבי פרץ", phone: "053-555-0004", email: "avi.peretz@example.com" } },
  { id: "apt-005", address: "שדרות יצחק רגר 18", neighborhood: "שכונה ד׳", monthlyRent: 2700, roomCount: 2, sqm: 55, furnished: true, listingSource: "יד2 (דוגמה)", description: "2 חדרים מרוהטת, מיזוג בכל חדר, 9 דק׳ מהקמפוס.", imageUrl: "https://images.unsplash.com/photo-1560448204-e02f11c3d0e2?w=800&q=70", landlord: { name: "רונית שלו", phone: "058-555-0005", email: "ronit.shalev@example.com" } },
];

const CANDIDATES: Record<string, { id: string; status: string; notes?: string }> = {
  "apt-001": { id: "cand-001", status: "CONTACTED", notes: "שלחתי הודעה בוואטסאפ, מחכה לתשובה על מועד סיור." },
  "apt-002": { id: "cand-002", status: "NEGOTIATING", notes: "ביקשתי הנחה של 200 ש״ח." },
  "apt-003": { id: "cand-003", status: "WAITING_RESPONSE" },
  "apt-004": { id: "cand-004", status: "SAVED" },
  "apt-005": { id: "cand-005", status: "SAVED", notes: "נראית קטנה מדי לשני שותפים, לבדוק." },
};

async function main() {
  const user = await prisma.user.upsert({
    where: { email: DEMO_EMAIL },
    update: {},
    create: { id: "user-demo", email: DEMO_EMAIL, name: "יואב", passwordHash: hashPassword(DEMO_PASSWORD) },
  });

  for (const a of APARTMENTS) {
    const { landlord, ...apt } = a;
    await prisma.apartment.upsert({ where: { id: apt.id }, update: {}, create: apt });
    const c = CANDIDATES[apt.id];
    const cand = await prisma.candidate.upsert({
      where: { id: c.id },
      update: {},
      create: { id: c.id, userId: user.id, apartmentId: apt.id, status: c.status, notes: c.notes ?? null },
    });
    const phoneE164 = `+972${landlord.phone.replace(/\D/g, "").replace(/^0/, "")}`;
    const existing = await prisma.landlordContact.findFirst({ where: { candidateId: cand.id, phoneE164 } });
    if (!existing) await prisma.landlordContact.create({ data: { candidateId: cand.id, name: landlord.name, phoneE164, email: landlord.email } });
    const audit = await prisma.auditEvent.count({ where: { candidateId: cand.id } });
    if (audit === 0) await prisma.auditEvent.create({ data: { candidateId: cand.id, actor: "user", type: "candidate", summary: "הדירה נוספה למעקב" } });
  }

  // Manual tasks (idempotent)
  const seedTasks = [
    { candidateId: "cand-002", title: "לשלוח ליוסי הצעה סופית למחיר", dedupeKey: "seed:1", dueAt: new Date("2026-11-25T10:00:00+02:00") },
    { candidateId: "cand-004", title: "לפנות לאבי בוואטסאפ לגבי זמינות", dedupeKey: "seed:2", dueAt: new Date("2026-11-24T18:00:00+02:00") },
  ];
  for (const t of seedTasks) {
    await prisma.task.upsert({ where: { candidateId_dedupeKey: { candidateId: t.candidateId, dedupeKey: t.dedupeKey } }, update: {}, create: { ...t, source: "manual" } });
  }

  // Demo connections with explicit per-chat consent. The unknown number is deliberately NOT allowlisted.
  const wa = await prisma.connection.upsert({ where: { userId_provider: { userId: user.id, provider: "mock_whatsapp" } }, update: {}, create: { userId: user.id, provider: "mock_whatsapp", state: "demo" } });
  for (const [chat, label] of [["wa-chat-dana-levi", "דנה לוי"], ["wa-chat-michal-avraham", "מיכל אברהם"]]) {
    await prisma.chatAllowlist.upsert({ where: { connectionId_externalChatId: { connectionId: wa.id, externalChatId: chat } }, update: {}, create: { connectionId: wa.id, externalChatId: chat, label } });
  }
  // Unknown number: allowlisted on purpose so run 3 demonstrates "allowed but unlinkable" (review, no CRM change)
  await prisma.chatAllowlist.upsert({ where: { connectionId_externalChatId: { connectionId: wa.id, externalChatId: "wa-chat-unknown-0599" } }, update: {}, create: { connectionId: wa.id, externalChatId: "wa-chat-unknown-0599", label: "+972 59-999-0009 (לא מזוהה)" } });
  const gm = await prisma.connection.upsert({ where: { userId_provider: { userId: user.id, provider: "mock_gmail" } }, update: {}, create: { userId: user.id, provider: "mock_gmail", state: "demo" } });
  await prisma.chatAllowlist.upsert({ where: { connectionId_externalChatId: { connectionId: gm.id, externalChatId: "yossi.cohen@example.com" } }, update: {}, create: { connectionId: gm.id, externalChatId: "yossi.cohen@example.com", label: "יוסי כהן <yossi.cohen@example.com>" } });
  // Real providers start disconnected
  for (const p of ["circles", "gmail"]) {
    await prisma.connection.upsert({ where: { userId_provider: { userId: user.id, provider: p } }, update: {}, create: { userId: user.id, provider: p, state: "disconnected" } });
  }
  console.log(`Seeded demo user ${DEMO_EMAIL} / ${DEMO_PASSWORD} with ${APARTMENTS.length} apartments.`);
}

main().finally(() => prisma.$disconnect());
