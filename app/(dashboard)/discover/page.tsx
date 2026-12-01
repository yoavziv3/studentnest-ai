import { Search } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { PageHeader, ComingSoonBanner } from "@/components/layout/page-header";
import { ListingSearch } from "@/components/discover/listing-search";
import { toLeadView } from "@/lib/listings/view";
import { syncSheet } from "@/lib/listings/sheet-sync";

export const dynamic = "force-dynamic";

export default async function Page() {
  const user = await requireUser();
  await syncSheet(user.id); // new rows in the discovery sheet; at most one read every few minutes
  const rows = await prisma.listingLead.findMany({ where: { userId: user.id }, orderBy: { createdAt: "desc" }, take: 500 });
  const leads = rows.map(toLeadView);
  return (
    <div className="space-y-6">
      <PageHeader title="חיפוש דירות" subtitle="כל המודעות שהגיעו מתהליך איתור הדירות: סינון, רשימה ומפה במסך אחד." icon={<Search size={26} />} />

      <ComingSoonBanner text="הרשימה והסינונים עובדים על מודעות אמיתיות שתרחיש איתור הדירות שלח לאתר. המפה מציגה את הדירות לפי הרחוב שבכתובת. סוג נכס וציון התאמה אישי (AI) עדיין אינם פעילים ויפותחו כחלק מתהליך איתור הדירות." />

      <div className="grid gap-5 lg:grid-cols-12">
        <ListingSearch leads={leads} />
      </div>
    </div>
  );
}
