import { LayoutGrid } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { PageHeader } from "@/components/layout/page-header";
import { CrmBoard } from "@/components/crm/kanban";
import type { CandidateCardData } from "@/components/crm/types";
import { LeadsInbox, type LeadData } from "@/components/crm/leads-inbox";
import { normalizePhone } from "@/lib/crm/phone";
import type { LeadDetails } from "@/lib/listings/intake";

export default async function ApartmentsPage() {
  const user = await requireUser();
  const cands = await prisma.candidate.findMany({
    where: { userId: user.id, archivedAt: null },
    include: { apartment: true, contacts: true, tasks: { where: { state: "open" } }, proposals: { where: { state: "pending" } }, analyses: { orderBy: { createdAt: "desc" }, take: 1 }, conversations: { include: { _count: { select: { messages: true } }, messages: { orderBy: { sentAt: "desc" }, take: 1 } } } },
    orderBy: [{ sortOrder: "asc" }, { updatedAt: "desc" }],
  });
  const data: CandidateCardData[] = cands.map((c) => {
    const last = c.analyses[0]?.output ? (JSON.parse(c.analyses[0].output) as { summary_he?: string }) : null;
    return {
      id: c.id, status: c.status, address: c.apartment.address, neighborhood: c.apartment.neighborhood, monthlyRent: c.apartment.monthlyRent, roomCount: c.apartment.roomCount, sqm: c.apartment.sqm, imageUrl: c.apartment.imageUrl, listingUrl: c.apartment.listingUrl,
      landlordName: c.contacts[0]?.name ?? null, viewingAt: c.viewingAt?.toISOString() ?? null, viewingConfirmed: c.viewingConfirmed, openTasks: c.tasks.length, pendingProposals: c.proposals.length, lastSummary: last?.summary_he ?? null, updatedAt: c.updatedAt.toISOString(),
      messageCount: c.conversations.reduce((n, cv) => n + cv._count.messages, 0),
      lastMessageAt: c.conversations.flatMap((cv) => cv.messages).sort((a, b) => b.sentAt.getTime() - a.sentAt.getTime())[0]?.sentAt.toISOString() ?? null,
    };
  });
  const leadRows = await prisma.listingLead.findMany({ where: { userId: user.id, state: "new" }, orderBy: { createdAt: "desc" }, take: 30 });
  const leads: LeadData[] = leadRows.map((l) => {
    const d = JSON.parse(l.details ?? "{}") as LeadDetails;
    const tags = [
      l.furnished === true ? "מרוהטת" : null,
      d.floor != null ? (d.floor === 0 ? "קומת קרקע" : `קומה ${d.floor}`) : null,
      d.available_from ? `כניסה ${d.available_from}` : null,
      d.distance_to_university_minutes != null ? `${d.distance_to_university_minutes} דק׳ לאוניברסיטה` : null,
      d.pets_allowed === true ? "מותר בעלי חיים" : d.pets_allowed === false ? "ללא בעלי חיים" : null,
      d.shelter_available === true ? "מקלט/ממ״ד" : null,
      d.brokerage_fee === false ? "ללא תיווך" : d.brokerage_fee === true ? "דמי תיווך" : null,
    ].filter((t): t is string => Boolean(t));
    return { id: l.id, address: l.address, city: l.city, monthlyRent: l.monthlyRent, roomCount: l.roomCount, sqm: l.sqm, contactName: l.contactName, contactPhone: l.contactPhone, phoneRecognized: Boolean(normalizePhone(l.contactPhone)), tags, description: l.description, createdAt: l.createdAt.toISOString() };
  });
  return (
    <div>
      <PageHeader title="הדירות שלי" subtitle="ניהול ומעקב אחר כל הדירות שמעניינות אותך, עם עזרה חכמה של AI" icon={<LayoutGrid size={26} />} />
      <LeadsInbox leads={leads} />
      <CrmBoard initial={data} />
    </div>
  );
}
