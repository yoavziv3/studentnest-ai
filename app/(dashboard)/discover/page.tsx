import { ClipboardPaste, Search } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { PageHeader, ActiveBanner } from "@/components/layout/page-header";
import { ListingSearch } from "@/components/discover/listing-search";
import { toLeadView } from "@/lib/listings/view";
import { refreshListings } from "@/lib/listings/sheet-sync";
import { getPreferences } from "@/lib/listings/score";
import { ListingTextIntake } from "@/components/discover/listing-process";
import { MobileFold } from "@/components/layout/mobile-fold";

export const dynamic = "force-dynamic";

export default async function Page() {
  const user = await requireUser();
  await refreshListings(user.id); // the shared bank and the sheets behind it; at most one sheet read every few minutes
  const rows = await prisma.listingLead.findMany({ where: { userId: user.id }, orderBy: { createdAt: "desc" }, take: 500 });
  const leads = rows.map(toLeadView);
  const prefs = await getPreferences(user.id);
  return (
    <div className="space-y-6">
      <PageHeader title="חיפוש דירות" subtitle="המאגר המשותף של תהליך איתור הדירות, יחד עם מודעות שהדבקתם בעצמכם: סינון, רשימה ומפה במסך אחד." icon={<Search size={26} />} />

      <ActiveBanner text="מודעה בטקסט חופשי (מודבקת כאן או נשלחת ב-webhook) עוברת חילוץ AI, בדיקה בקוד מול הטקסט, בדיקת שדות חובה וכפילויות, ציון התאמה לפי ההעדפות והתראה. סינון לפי סוג נכס עדיין אינו זמין." />

      <MobileFold label="הוספת מודעה מטקסט" icon={<ClipboardPaste size={18} />}><ListingTextIntake /></MobileFold>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <ListingSearch leads={leads} prefs={prefs} emailEnabled={Boolean(process.env.RESEND_API_KEY)} />
      </div>
    </div>
  );
}
