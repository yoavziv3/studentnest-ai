import { Search } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { PageHeader, ComingSoonBanner } from "@/components/layout/page-header";
import { ListingSearch } from "@/components/discover/listing-search";
import { toLeadView } from "@/lib/listings/view";
import { syncSheet } from "@/lib/listings/sheet-sync";
import { getPreferences } from "@/lib/listings/score";
import { ListingTextIntake, PreferencesPanel } from "@/components/discover/listing-process";

export const dynamic = "force-dynamic";

export default async function Page() {
  const user = await requireUser();
  await syncSheet(user.id); // new rows in the discovery sheet; at most one read every few minutes
  const rows = await prisma.listingLead.findMany({ where: { userId: user.id }, orderBy: { createdAt: "desc" }, take: 500 });
  const leads = rows.map(toLeadView);
  const prefs = await getPreferences(user.id);
  return (
    <div className="space-y-6">
      <PageHeader title="חיפוש דירות" subtitle="כל המודעות שהגיעו מתהליך איתור הדירות: סינון, רשימה ומפה במסך אחד." icon={<Search size={26} />} />

      <ComingSoonBanner text="תהליך איתור הדירות רץ באתר: מודעה בטקסט חופשי (מודבקת כאן או נשלחת ב-webhook) עוברת חילוץ AI, בדיקה בקוד מול הטקסט, בדיקת שדות חובה וכפילויות, ציון התאמה לפי ההעדפות והתראה. סוג נכס עדיין אינו פעיל." />

      <div className="grid gap-5 lg:grid-cols-2">
        <ListingTextIntake />
        <PreferencesPanel prefs={prefs} />
      </div>

      <div className="grid gap-5 lg:grid-cols-12">
        <ListingSearch leads={leads} />
      </div>
    </div>
  );
}
