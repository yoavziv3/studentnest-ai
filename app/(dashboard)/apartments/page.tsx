import { LayoutGrid } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { PageHeader } from "@/components/layout/page-header";
import { CrmBoard } from "@/components/crm/kanban";
import type { CandidateCardData } from "@/components/crm/types";
import { LeadsInbox } from "@/components/crm/leads-inbox";
import { toLeadView } from "@/lib/listings/view";
import { refreshListings } from "@/lib/listings/sheet-sync";

const INBOX_SIZE = 3;

export default async function ApartmentsPage() {
  const user = await requireUser();
  await refreshListings(user.id); // the shared bank and the sheets behind it; at most one sheet read every few minutes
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
  // The board is this page's subject, so only the few strongest new listings are shown above it; the rest are on the search page.
  const leadRows = await prisma.listingLead.findMany({ where: { userId: user.id, state: "new" }, orderBy: { createdAt: "desc" }, take: 300 });
  const allLeads = leadRows.map(toLeadView);
  const leads = [...allLeads].sort((a, b) => (b.matchScore ?? -1) - (a.matchScore ?? -1)).slice(0, INBOX_SIZE);
  return (
    <div>
      <PageHeader title="הדירות שלי" subtitle="ניהול ומעקב אחר כל הדירות שמעניינות אותך, עם עזרה חכמה של AI" icon={<LayoutGrid size={26} />} />
      <LeadsInbox leads={leads} total={allLeads.length} />
      <CrmBoard initial={data} />
    </div>
  );
}
