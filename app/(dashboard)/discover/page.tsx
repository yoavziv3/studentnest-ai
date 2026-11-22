import type { ReactNode } from "react";
import {
  Search,
  SlidersHorizontal,
  Home,
  Building2,
  Users,
  DoorOpen,
  BedDouble,
  Ruler,
  Footprints,
  Sparkles,
  Heart,
  MapPin,
  GraduationCap,
  Sofa,
  Snowflake,
  Sun,
  Car,
  Plus,
  Minus,
  Locate,
  Info,
} from "lucide-react";
import { PageHeader, ComingSoonBanner } from "@/components/layout/page-header";
import { ComingSoon } from "@/components/layout/mode-badge";
import { Card, CardHeader, CardBody, Badge, Input, Button } from "@/components/ui";

/* ------------------------------------------------------------------ */
/* Demo data — illustrative only, nothing here comes from a live source */
/* ------------------------------------------------------------------ */

type Listing = {
  id: number;
  title: string;
  address: string;
  rooms: number;
  sqm: number;
  price: number;
  walk: number;
  match: number;
  photo: string;
  alt: string;
};

const LISTINGS: Listing[] = [
  {
    id: 1,
    title: "דירת 2 חדרים ברחוב רגר",
    address: "רגר 12, שכונה ד׳, באר שבע",
    rooms: 2,
    sqm: 58,
    price: 2850,
    walk: 6,
    match: 96,
    photo: "https://images.unsplash.com/photo-1502672260266-1c1ef2d93688?auto=format&fit=crop&w=640&q=70",
    alt: "סלון מואר עם ספה בהירה וצמחים",
  },
  {
    id: 2,
    title: "דירת שותפים 3 חדרים",
    address: "המצודה 7, שכונה ב׳, באר שבע",
    rooms: 3,
    sqm: 78,
    price: 3200,
    walk: 8,
    match: 88,
    photo: "https://images.unsplash.com/photo-1522708323590-d24dbb6b0267?auto=format&fit=crop&w=640&q=70",
    alt: "חדר שינה מסודר עם שולחן עבודה ליד החלון",
  },
  {
    id: 3,
    title: "דירת 2.5 חדרים משופצת",
    address: "שדרות טוביהו 18, באר שבע",
    rooms: 2.5,
    sqm: 64,
    price: 3100,
    walk: 12,
    match: 73,
    photo: "https://images.unsplash.com/photo-1484154218962-a197022b5858?auto=format&fit=crop&w=640&q=70",
    alt: "מטבח פתוח עם פינת אוכל מעץ",
  },
  {
    id: 4,
    title: "דירת גג 2 חדרים עם מרפסת",
    address: "השלום 25, שכונה ג׳, באר שבע",
    rooms: 2,
    sqm: 55,
    price: 3900,
    walk: 15,
    match: 62,
    photo: "https://images.unsplash.com/photo-1493809842364-78817add7ffb?auto=format&fit=crop&w=640&q=70",
    alt: "מרפסת גג עם ספה ונוף לעיר בשקיעה",
  },
];

const PINS = [
  { x: 24, y: 22, price: 3200, tone: "mid" as const },
  { x: 58, y: 30, price: 2850, tone: "high" as const },
  { x: 14, y: 40, price: 3100, tone: "mid" as const },
  { x: 80, y: 46, price: 3900, tone: "low" as const },
  { x: 36, y: 60, price: 2950, tone: "high" as const },
  { x: 70, y: 72, price: 2700, tone: "high" as const },
  { x: 22, y: 80, price: 4200, tone: "low" as const },
];

/* ------------------------------------------------------------------ */
/* Small helpers                                                        */
/* ------------------------------------------------------------------ */

function matchTone(score: number): "green" | "amber" | "neutral" {
  if (score >= 80) return "green";
  if (score >= 60) return "amber";
  return "neutral";
}

function matchLabel(score: number): string {
  if (score >= 90) return "התאמה גבוהה מאוד";
  if (score >= 80) return "התאמה גבוהה";
  if (score >= 60) return "התאמה בינונית";
  return "התאמה נמוכה";
}

function FilterGroup({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div>
      <p className="mb-2 text-sm font-semibold text-ink-900">{title}</p>
      {children}
    </div>
  );
}

function Chip({ children, active, icon }: { children: ReactNode; active?: boolean; icon?: ReactNode }) {
  return (
    <button
      type="button"
      disabled
      aria-disabled="true"
      className={
        "flex h-11 cursor-not-allowed items-center justify-center gap-2 rounded-xl border text-sm font-medium opacity-70 " +
        (active ? "border-forest-800 bg-forest-800 text-white" : "border-ivory-300 bg-ivory-50 text-ink-700")
      }
    >
      {icon}
      {children}
    </button>
  );
}

function Pill({ children, active }: { children: ReactNode; active?: boolean }) {
  return (
    <button
      type="button"
      disabled
      aria-disabled="true"
      className={
        "h-10 cursor-not-allowed rounded-xl border text-sm font-medium opacity-70 " +
        (active ? "border-forest-800 bg-forest-800 text-white" : "border-ivory-300 bg-ivory-50 text-ink-700")
      }
    >
      {children}
    </button>
  );
}

function FakeSlider({ from, to, single }: { from: number; to: number; single?: boolean }) {
  return (
    <div className="relative my-3 h-5" aria-hidden="true">
      <div className="absolute inset-x-0 top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-ivory-300" />
      <div className="absolute top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-forest-600" style={{ right: `${from}%`, left: `${100 - to}%` }} />
      {!single && <span className="absolute top-1/2 h-5 w-5 -translate-y-1/2 translate-x-1/2 rounded-full border-2 border-forest-700 bg-white shadow-soft" style={{ right: `${from}%` }} />}
      <span className="absolute top-1/2 h-5 w-5 -translate-y-1/2 translate-x-1/2 rounded-full border-2 border-forest-700 bg-white shadow-soft" style={{ right: `${to}%` }} />
    </div>
  );
}

function CheckRow({ label, icon, checked }: { label: string; icon: ReactNode; checked?: boolean }) {
  return (
    <label className="flex cursor-not-allowed items-center gap-3 py-1.5 text-sm text-ink-700 opacity-70">
      <input type="checkbox" disabled defaultChecked={checked} className="h-4 w-4 rounded border-ivory-300 accent-forest-700" />
      <span className="text-ink-500">{icon}</span>
      <span>{label}</span>
    </label>
  );
}

function ListingCard({ l, featured }: { l: Listing; featured?: boolean }) {
  return (
    <article className={"card fade-up overflow-hidden p-3 " + (featured ? "ring-2 ring-forest-300" : "")}>
      <div className="flex gap-3">
        <div className="relative h-36 w-36 shrink-0 overflow-hidden rounded-xl bg-ivory-200 sm:w-40">
          <img src={l.photo} alt={l.alt} loading="lazy" className="h-full w-full object-cover" />
          <span className="absolute bottom-2 right-2 rounded-full bg-forest-950/70 px-2 py-0.5 text-[11px] font-medium text-white">דוגמה</span>
          <button type="button" disabled aria-label="שמירה (בקרוב)" className="absolute left-2 top-2 grid h-8 w-8 cursor-not-allowed place-items-center rounded-full bg-white/90 text-ink-500 opacity-80">
            <Heart size={15} />
          </button>
        </div>
        <div className="flex min-w-0 flex-1 flex-col">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={matchTone(l.match)}>
              <Sparkles size={12} />
              <span className="ltr">{l.match}%</span> {matchLabel(l.match)}
            </Badge>
            <Badge tone="neutral">התאמה (AI) · דוגמה</Badge>
          </div>
          <h3 className="mt-2 truncate text-base font-semibold text-ink-900">{l.title}</h3>
          <p className="flex items-center gap-1 text-sm text-ink-500">
            <MapPin size={13} className="shrink-0" />
            <span className="truncate">{l.address}</span>
          </p>
          <div className="mt-2 flex flex-wrap gap-1.5 text-xs text-ink-700">
            <span className="inline-flex items-center gap-1 rounded-lg bg-ivory-100 px-2 py-1"><BedDouble size={13} /> <span className="ltr">{l.rooms}</span> חד׳</span>
            <span className="inline-flex items-center gap-1 rounded-lg bg-ivory-100 px-2 py-1"><Ruler size={13} /> <span className="ltr">{l.sqm}</span> מ״ר</span>
            <span className="inline-flex items-center gap-1 rounded-lg bg-ivory-100 px-2 py-1"><Footprints size={13} /> <span className="ltr">{l.walk}</span> דק׳ מהאוניברסיטה</span>
          </div>
          <div className="mt-auto flex items-baseline gap-1 pt-2">
            <span className="text-xl font-bold text-forest-800 ltr">₪{l.price.toLocaleString("he-IL")}</span>
            <span className="text-xs text-ink-500">/ חודש</span>
          </div>
        </div>
      </div>
    </article>
  );
}

function PricePin({ x, y, price, tone }: { x: number; y: number; price: number; tone: "high" | "mid" | "low" }) {
  const dot = tone === "high" ? "bg-forest-500" : tone === "mid" ? "bg-amber-400" : "bg-orange-400";
  return (
    <div className="absolute flex -translate-x-1/2 -translate-y-full flex-col items-center" style={{ left: `${x}%`, top: `${y}%` }}>
      <span className="rounded-full border border-ivory-300 bg-white px-2.5 py-1 text-xs font-semibold text-ink-900 shadow-card ltr">₪{price.toLocaleString("he-IL")}</span>
      <span className={"mt-1 h-3 w-3 rounded-full border-2 border-white shadow " + dot} />
    </div>
  );
}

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

      {PINS.map((p, i) => (
        <PricePin key={i} {...p} />
      ))}

      {/* legend */}
      <div className="absolute right-4 top-4 rounded-xl border border-ivory-300 bg-white/95 p-3 text-xs text-ink-700 shadow-card">
        <p className="mb-2 flex items-center gap-1 font-semibold text-ink-900">
          <Info size={13} /> מקרא התאמה (AI)
        </p>
        <ul className="space-y-1">
          <li className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full bg-forest-500" /> התאמה גבוהה (80%+)</li>
          <li className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full bg-amber-400" /> התאמה בינונית (60%–79%)</li>
          <li className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full bg-orange-400" /> התאמה נמוכה (&lt;60%)</li>
        </ul>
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

/* ------------------------------------------------------------------ */
/* Page                                                                 */
/* ------------------------------------------------------------------ */

export default function Page() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="חיפוש דירות"
        subtitle="מצאו דירות ליד הקמפוס עם ציון התאמה אישי — מסננים, רשימה ומפה במסך אחד."
        icon={<Search size={26} />}
        actions={
          <div className="relative w-full sm:w-80">
            <Input disabled placeholder="חיפוש לפי כתובת, שכונה או רחוב…" className="pr-10" aria-label="חיפוש (בקרוב)" />
            <Search size={16} className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-ink-300" />
            <ComingSoon className="absolute left-2 top-1/2 -translate-y-1/2" />
          </div>
        }
      />

      <ComingSoonBanner text="מודול חיפוש הדירות מוצג כאן כתצוגה חזותית בלבד ויפותח על ידי חבר צוות אחר. שום דבר בעמוד זה אינו אוסף נתונים, אינו מחפש דירות בפועל ואינו שולח הודעות — כל הכרטיסים והמפה הם דוגמאות להמחשה." />

      <div className="grid gap-5 lg:grid-cols-12">
        {/* Filters — right column in RTL */}
        <aside className="lg:col-span-3">
          <Card className="fade-up">
            <CardHeader
              title="סינון תוצאות"
              icon={<SlidersHorizontal size={20} />}
              action={<ComingSoon />}
            />
            <CardBody className="space-y-6">
              <FilterGroup title="סוג נכס">
                <div className="grid grid-cols-2 gap-2">
                  <Chip active icon={<Home size={16} />}>דירה</Chip>
                  <Chip icon={<Building2 size={16} />}>יחידת דיור</Chip>
                  <Chip icon={<DoorOpen size={16} />}>סטודיו</Chip>
                  <Chip icon={<Users size={16} />}>שותפים</Chip>
                </div>
              </FilterGroup>

              <FilterGroup title="טווח מחירים (חודשי)">
                <FakeSlider from={12} to={70} />
                <div className="grid grid-cols-2 gap-2">
                  <div className="rounded-xl border border-ivory-300 bg-ivory-100 px-3 py-2 text-center text-sm text-ink-700 ltr">₪2,000</div>
                  <div className="rounded-xl border border-ivory-300 bg-ivory-100 px-3 py-2 text-center text-sm text-ink-700 ltr">₪4,500</div>
                </div>
              </FilterGroup>

              <FilterGroup title="מספר חדרים">
                <div className="grid grid-cols-4 gap-2">
                  <Pill>1</Pill>
                  <Pill active>2</Pill>
                  <Pill>3</Pill>
                  <Pill>4+</Pill>
                </div>
              </FilterGroup>

              <FilterGroup title="מרחק מהאוניברסיטה">
                <FakeSlider from={0} to={45} single />
                <p className="text-sm text-ink-700">עד <span className="ltr font-medium">3</span> ק״מ · כ-<span className="ltr font-medium">15</span> דק׳ הליכה</p>
              </FilterGroup>

              <FilterGroup title="תוספות">
                <CheckRow label="ריהוט מלא" icon={<Sofa size={15} />} checked />
                <CheckRow label="מיזוג אוויר" icon={<Snowflake size={15} />} />
                <CheckRow label="מרפסת" icon={<Sun size={15} />} />
                <CheckRow label="חניה" icon={<Car size={15} />} />
                <CheckRow label="מתאים לשותפים" icon={<Users size={15} />} />
              </FilterGroup>

              <div className="flex gap-2 pt-1">
                <Button disabled className="flex-1">החל סינון</Button>
                <Button disabled variant="secondary">איפוס</Button>
              </div>
              <p className="text-xs text-ink-500">המסננים אינם פעילים בתצוגה זו.</p>
            </CardBody>
          </Card>
        </aside>

        {/* Listings — middle column */}
        <section className="space-y-3 lg:col-span-4">
          <div className="flex flex-wrap items-center justify-between gap-2 px-1">
            <h2 className="flex items-center gap-2 text-lg font-semibold text-ink-900">
              <Home size={18} className="text-forest-700" />
              נמצאו <span className="ltr">4</span> דירות לדוגמה
            </h2>
            <button type="button" disabled aria-disabled="true" className="inline-flex h-9 cursor-not-allowed items-center gap-2 rounded-xl border border-ivory-300 bg-white px-3 text-sm text-ink-700 opacity-70">
              <Sparkles size={14} className="text-forest-600" />
              מיון: התאמה חכמה (AI)
              <ComingSoon />
            </button>
          </div>
          {LISTINGS.map((l, i) => (
            <ListingCard key={l.id} l={l} featured={i === 0} />
          ))}
          <p className="px-1 text-xs text-ink-500">
            ציון ההתאמה וכל הנתונים בכרטיסים הם דוגמאות בלבד. החיפוש האמיתי, הדירוג והתמונות יגיעו עם השלמת המודול.
          </p>
        </section>

        {/* Map — left column */}
        <section className="lg:col-span-5">
          <div className="card fade-up sticky top-24 h-[520px] overflow-hidden lg:h-[calc(100vh-9rem)] lg:min-h-[640px]">
            <StylisedMap />
          </div>
        </section>
      </div>
    </div>
  );
}
