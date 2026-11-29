import { GraduationCap, Locate, Minus, Plus, Search } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { PageHeader, ComingSoonBanner } from "@/components/layout/page-header";
import { ListingSearch } from "@/components/discover/listing-search";
import { toLeadView } from "@/lib/listings/view";

export const dynamic = "force-dynamic";

function StylisedMap() {
  return (
    <div className="relative h-full w-full overflow-hidden bg-[#eef1ea]" aria-label="מפה מעוצבת להמחשה" role="img">
      {/* street grid */}
      <svg className="absolute inset-0 h-full w-full" viewBox="0 0 800 800" preserveAspectRatio="none" aria-hidden="true">
        <defs>
          <pattern id="minor" width="40" height="40" patternUnits="userSpaceOnUse">
            <path d="M40 0H0V40" fill="none" stroke="#dfe5db" strokeWidth="1" />
          </pattern>
          <pattern id="major" width="160" height="160" patternUnits="userSpaceOnUse">
            <rect width="160" height="160" fill="url(#minor)" />
            <path d="M160 0H0V160" fill="none" stroke="#ffffff" strokeWidth="6" />
          </pattern>
        </defs>
        <rect width="800" height="800" fill="url(#major)" />
        {/* parks */}
        <rect x="90" y="110" width="140" height="90" rx="18" fill="#cfe4d3" />
        <rect x="560" y="520" width="170" height="120" rx="20" fill="#cfe4d3" />
        <ellipse cx="300" cy="640" rx="70" ry="45" fill="#cfe4d3" />
        {/* arterial roads */}
        <path d="M0 300 C 200 280, 420 340, 800 260" fill="none" stroke="#ffffff" strokeWidth="14" strokeLinecap="round" />
        <path d="M0 300 C 200 280, 420 340, 800 260" fill="none" stroke="#f1d58c" strokeWidth="5" strokeLinecap="round" />
        <path d="M520 0 C 480 250, 560 500, 470 800" fill="none" stroke="#ffffff" strokeWidth="14" strokeLinecap="round" />
        <path d="M520 0 C 480 250, 560 500, 470 800" fill="none" stroke="#f1d58c" strokeWidth="5" strokeLinecap="round" />
        <path d="M0 600 L 800 520" fill="none" stroke="#ffffff" strokeWidth="10" strokeLinecap="round" />
        {/* walking radius around the university */}
        <circle cx="440" cy="470" r="150" fill="#2f8a6e" fillOpacity="0.08" stroke="#2f8a6e" strokeOpacity="0.5" strokeWidth="2" strokeDasharray="8 8" />
        {/* street labels */}
        <g fill="#8a948d" fontSize="13" fontFamily="inherit">
          <text x="60" y="290" transform="rotate(-4 60 290)">שדרות רגר</text>
          <text x="545" y="140" transform="rotate(82 545 140)">דרך המצודה</text>
          <text x="80" y="590" transform="rotate(-6 80 590)">דרך חברון</text>
          <text x="560" y="690" fontSize="22" fontWeight="700" fill="#3a463f">באר שבע</text>
        </g>
      </svg>

      {/* university marker */}
      <div className="absolute flex -translate-x-1/2 -translate-y-1/2 flex-col items-center" style={{ left: "55%", top: "59%" }}>
        <span className="grid h-11 w-11 place-items-center rounded-full bg-forest-800 text-white shadow-soft ring-4 ring-white">
          <GraduationCap size={22} />
        </span>
        <span className="mt-1 rounded-lg bg-white/95 px-2 py-0.5 text-center text-xs font-semibold leading-tight text-forest-900 shadow-card">
          אוניברסיטת
          <br />
          בן-גוריון בנגב
        </span>
      </div>

      {/* zoom controls (decorative) */}
      <div className="absolute left-4 top-4 flex flex-col gap-1.5">
        {[<Plus key="p" size={16} />, <Minus key="m" size={16} />, <Locate key="l" size={16} />].map((ic, i) => (
          <button key={i} type="button" disabled aria-disabled="true" className="grid h-9 w-9 cursor-not-allowed place-items-center rounded-lg border border-ivory-300 bg-white text-ink-700 opacity-80 shadow-card">
            {ic}
          </button>
        ))}
      </div>

      {/* preview overlay */}
      <div className="absolute inset-x-4 bottom-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-forest-200 bg-forest-950/85 px-4 py-3 text-white shadow-soft backdrop-blur-sm">
        <p className="text-sm font-medium">מפה להמחשה בלבד — ספק מפות יוגדר בהמשך</p>
        <span className="rounded-full bg-amber-200 px-2.5 py-0.5 text-xs font-bold text-amber-900">בקרוב</span>
      </div>
    </div>
  );
}

export default async function Page() {
  const user = await requireUser();
  const rows = await prisma.listingLead.findMany({ where: { userId: user.id }, orderBy: { createdAt: "desc" }, take: 500 });
  const leads = rows.map(toLeadView);
  return (
    <div className="space-y-6">
      <PageHeader title="חיפוש דירות" subtitle="כל המודעות שהגיעו מתהליך איתור הדירות, עם סינון לפי מחיר, חדרים ומה שחשוב לכם." icon={<Search size={26} />} />

      <ComingSoonBanner text="הרשימה והסינונים עובדים על מודעות אמיתיות שתרחיש איתור הדירות שלח לאתר. סוג נכס, ציון התאמה אישי (AI) והמפה עדיין אינם פעילים ויפותחו כחלק מתהליך איתור הדירות." />

      <div className="grid gap-5 lg:grid-cols-12">
        <ListingSearch leads={leads} />
        <section className="lg:col-span-5">
          <div className="card fade-up sticky top-24 h-[420px] overflow-hidden lg:h-[calc(100vh-9rem)] lg:min-h-[560px]">
            <StylisedMap />
          </div>
        </section>
      </div>
    </div>
  );
}
