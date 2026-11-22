import type { ReactNode } from "react";
import {
  FileText,
  UploadCloud,
  FolderOpen,
  Sparkles,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Coins,
  LogOut,
  Wrench,
  Lightbulb,
  Info,
  Clock,
  Download,
  Share2,
  ChevronDown,
  Scale,
  Webhook,
  Check,
} from "lucide-react";
import { PageHeader, ComingSoonBanner } from "@/components/layout/page-header";
import { ComingSoon } from "@/components/layout/mode-badge";
import { Card, CardHeader, CardBody, Badge, Button } from "@/components/ui";

/* ------------------------------------------------------------------ */
/* Demo data — illustrative only, this is not legal advice               */
/* ------------------------------------------------------------------ */

type Status = "ok" | "warn" | "issue";

const CLAUSES: { icon: ReactNode; title: string; status: Status; text: string }[] = [
  {
    icon: <Coins size={18} />,
    title: "פיקדון",
    status: "ok",
    text: "גובה הפיקדון הוא 2 חודשי שכירות (₪5,700), מתועד בחוזה ותנאי ההחזרה ברורים.",
  },
  {
    icon: <LogOut size={18} />,
    title: "יציאה מוקדמת",
    status: "warn",
    text: "ניתן לצאת מהחוזה לפני תום התקופה, אך נדרשת הודעה מראש של 60 יום ותשלום פיצוי בגובה חצי חודש שכירות.",
  },
  {
    icon: <Wrench size={18} />,
    title: "תיקונים",
    status: "issue",
    text: "החוזה מטיל על השוכר אחריות רחבה לתיקונים, גם בגין בלאי סביר — סעיף שכדאי לבקש לצמצם.",
  },
];

const STATUS_META: Record<Status, { label: string; tone: "green" | "amber" | "red"; icon: ReactNode }> = {
  ok: { label: "תקין", tone: "green", icon: <CheckCircle2 size={13} /> },
  warn: { label: "שימו לב", tone: "amber", icon: <AlertTriangle size={13} /> },
  issue: { label: "בעייתי", tone: "red", icon: <XCircle size={13} /> },
};

const RECENT: { name: string; date: string; state: "done" | "pending" }[] = [
  { name: "חוזה שכירות — רגר 12", date: "16 בנוב׳ 2026", state: "done" },
  { name: "חוזה — המצודה 7", date: "10 בנוב׳ 2026", state: "done" },
  { name: "טיוטה — שדרות טוביהו 18", date: "5 בנוב׳ 2026", state: "pending" },
  { name: "חוזה — השלום 25", date: "28 באוק׳ 2026", state: "done" },
];

const RECOMMENDATIONS = [
  "לשקול לנהל משא ומתן על הפחתת הפיצוי ביציאה מוקדמת.",
  "להוסיף סעיף שמגביל את אחריות התיקונים לבלאי חריג בלבד.",
  "לוודא שיש תיעוד מסודר של מצב הדירה בתחילת השכירות.",
];

const DELIVERABLES = [
  "סיכום קצר של תנאי החוזה בשפה פשוטה",
  "ניתוח סעיפים חשובים (פיקדון, יציאה, תיקונים ועוד)",
  "זיהוי סיכונים וסעיפים בעייתיים",
  "המלצות מעשיות לשיפור או משא ומתן",
];

/* ------------------------------------------------------------------ */
/* Helpers                                                              */
/* ------------------------------------------------------------------ */

function ScoreRing({ value }: { value: number }) {
  const r = 34;
  const c = 2 * Math.PI * r;
  const dash = (value / 100) * c;
  return (
    <div className="relative grid h-24 w-24 shrink-0 place-items-center" aria-label={`רמת ביטחון ${value}%`} role="img">
      <svg viewBox="0 0 80 80" className="absolute inset-0 h-full w-full -rotate-90">
        <circle cx="40" cy="40" r={r} fill="none" stroke="#dbe6df" strokeWidth="8" />
        <circle cx="40" cy="40" r={r} fill="none" stroke="#2f8a6e" strokeWidth="8" strokeLinecap="round" strokeDasharray={`${dash} ${c - dash}`} />
      </svg>
      <span className="text-2xl font-bold text-forest-800 ltr">{value}%</span>
    </div>
  );
}

function ClauseRow({ icon, title, status, text }: { icon: ReactNode; title: string; status: Status; text: string }) {
  const m = STATUS_META[status];
  return (
    <div className="flex flex-col gap-3 rounded-xl border border-ivory-300 bg-white px-4 py-3 sm:flex-row sm:items-center">
      <div className="flex w-full shrink-0 items-center gap-2 sm:w-40">
        <span className="grid h-9 w-9 place-items-center rounded-xl bg-forest-100 text-forest-700">{icon}</span>
        <span className="font-semibold text-ink-900">{title}</span>
      </div>
      <Badge tone={m.tone} className="w-fit shrink-0">{m.icon} {m.label}</Badge>
      <p className="flex-1 text-sm leading-relaxed text-ink-700">{text}</p>
      <button type="button" disabled aria-label="הרחבה (בקרוב)" className="hidden h-8 w-8 shrink-0 cursor-not-allowed place-items-center rounded-lg text-ink-300 sm:grid">
        <ChevronDown size={16} />
      </button>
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
        title="ניתוח חוזים"
        subtitle="העלו חוזה שכירות וקבלו סיכום בשפה פשוטה, סעיפים שכדאי לשים לב אליהם והמלצות למשא ומתן."
        icon={<FileText size={26} />}
        actions={<Badge tone="amber"><Scale size={12} /> אינו ייעוץ משפטי</Badge>}
      />

      <ComingSoonBanner text="מודול ניתוח החוזים מוצג כאן כתצוגה חזותית בלבד ויפותח על ידי חבר צוות אחר. העמוד אינו מקבל קבצים, אינו מנתח חוזים ואינו שומר מידע — התוצאות המוצגות הן דוגמה להמחשה בלבד." />

      <div className="grid gap-5 lg:grid-cols-12">
        {/* Upload + what you get — right column in RTL */}
        <aside className="space-y-5 lg:col-span-3">
          <Card className="fade-up">
            <CardBody className="pt-5">
              <div className="relative flex flex-col items-center rounded-2xl border-2 border-dashed border-sage-300 bg-ivory-50 px-4 py-8 text-center opacity-80" aria-disabled="true">
                <ComingSoon className="absolute left-3 top-3" />
                <span className="grid h-14 w-14 place-items-center rounded-full bg-forest-100 text-forest-700">
                  <UploadCloud size={28} />
                </span>
                <p className="mt-4 text-lg font-semibold text-ink-900">העלאת חוזה שכירות</p>
                <p className="mt-1 text-sm text-ink-500">גררו קובץ לכאן או לחצו לבחירה</p>
                <Button disabled className="mt-5"><FolderOpen size={16} /> בחר קובץ</Button>
                <p className="mt-3 text-xs text-ink-500">תומך בקובצי PDF (עד <span className="ltr">20MB</span>)</p>
              </div>
              <p className="mt-3 text-xs text-ink-500">ההעלאה אינה פעילה בתצוגה זו. שום קובץ אינו נשלח או נשמר.</p>
            </CardBody>
          </Card>

          <Card className="fade-up border-forest-200 bg-forest-50">
            <CardHeader title="מה תקבלו?" icon={<Info size={20} />} />
            <CardBody>
              <ul className="space-y-2.5 text-sm text-ink-700">
                {DELIVERABLES.map((d) => (
                  <li key={d} className="flex items-start gap-2">
                    <Check size={16} className="mt-0.5 shrink-0 text-forest-600" />
                    <span>{d}</span>
                  </li>
                ))}
              </ul>
            </CardBody>
          </Card>

          <Card className="fade-up">
            <CardHeader title="חיבור ל-CRM" subtitle="נקודת החיבור למודול העתידי" icon={<Webhook size={20} />} />
            <CardBody className="space-y-2 text-sm text-ink-700">
              <p>
                כאשר מועמדות ב-CRM מגיעה לסטטוס <Badge tone="green">התקבל חוזה</Badge> המערכת חושפת נקודת קצה עבור מודול זה:
              </p>
              <code className="ltr block rounded-lg border border-ivory-300 bg-ivory-100 px-3 py-2 text-xs text-forest-900" dir="ltr">
                POST /api/hooks/contract-received
              </code>
              <p className="text-xs text-ink-500">מודול ניתוח החוזים יוכל להאזין לאירוע זה ולהציע ניתוח לחוזה שהתקבל.</p>
            </CardBody>
          </Card>
        </aside>

        {/* Analysis results — center column */}
        <section className="lg:col-span-6">
          <Card className="fade-up">
            <CardHeader
              title="תוצאות הניתוח"
              subtitle="חוזה שכירות — רגר 12, באר שבע"
              icon={<Sparkles size={20} />}
              action={
                <div className="flex items-center gap-2">
                  <Button variant="secondary" size="sm" disabled><Download size={14} /> הורדת דוח</Button>
                  <Button variant="secondary" size="sm" disabled><Share2 size={14} /> שיתוף</Button>
                </div>
              }
            />
            <CardBody className="space-y-5">
              <div className="flex flex-wrap items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                <AlertTriangle size={14} />
                <span className="font-semibold">דוגמה להמחשה — אינו ייעוץ משפטי.</span>
                <span>לא בוצע ניתוח של חוזה אמיתי; התוכן להלן נכתב מראש לצורכי תצוגה בלבד.</span>
              </div>

              {/* Summary */}
              <div className="flex flex-col gap-4 rounded-2xl bg-forest-50 p-5 sm:flex-row sm:items-center">
                <ScoreRing value={72} />
                <div className="flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="flex items-center gap-2 text-lg font-semibold text-ink-900">
                      <FileText size={18} className="text-forest-700" /> סיכום כללי
                    </h3>
                    <Badge tone="neutral">דוגמה</Badge>
                  </div>
                  <p className="mt-1 text-sm leading-relaxed text-ink-700">
                    החוזה נראה סביר ברובו, עם כמה סעיפים שכדאי לשים לב אליהם — בעיקר בנוגע ליציאה מוקדמת ולאחריות על תיקונים.
                  </p>
                  <p className="mt-2 text-xs text-ink-500">רמת ביטחון: <span className="ltr">72%</span></p>
                </div>
              </div>

              {/* Clauses */}
              <div>
                <h3 className="mb-3 text-base font-semibold text-ink-900">ניתוח סעיפים מרכזיים</h3>
                <div className="space-y-2.5">
                  {CLAUSES.map((c) => (
                    <ClauseRow key={c.title} {...c} />
                  ))}
                </div>
              </div>

              {/* Recommendations */}
              <div className="rounded-2xl border border-ivory-300 bg-ivory-50 p-5">
                <h3 className="mb-3 flex items-center gap-2 text-base font-semibold text-ink-900">
                  <Lightbulb size={18} className="text-amber-500" /> המלצות לדוגמה
                </h3>
                <ul className="space-y-2 text-sm text-ink-700">
                  {RECOMMENDATIONS.map((r) => (
                    <li key={r} className="flex items-start gap-2">
                      <Check size={16} className="mt-0.5 shrink-0 text-forest-600" />
                      <span>{r}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <p className="flex items-start gap-2 rounded-xl border border-ivory-300 bg-white px-3 py-2 text-xs text-ink-500">
                <Scale size={14} className="mt-0.5 shrink-0" />
                <span>
                  <strong className="text-ink-700">הבהרה:</strong> המערכת אינה מבצעת ניתוח משפטי ואינה מחליפה ייעוץ של עורך דין. גם לאחר השלמת המודול, התוצאות יהיו עזר להבנה בלבד.
                </span>
              </p>
            </CardBody>
          </Card>
        </section>

        {/* Recent contracts — left column */}
        <aside className="lg:col-span-3">
          <Card className="fade-up">
            <CardHeader title="חוזים אחרונים" subtitle="רשימה לדוגמה" icon={<Clock size={20} />} action={<Badge tone="neutral">דוגמה</Badge>} />
            <CardBody className="space-y-2">
              {RECENT.map((r, i) => (
                <button
                  key={r.name}
                  type="button"
                  disabled
                  aria-disabled="true"
                  className={
                    "flex w-full cursor-not-allowed items-center gap-3 rounded-xl border px-3 py-3 text-right " +
                    (i === 0 ? "border-forest-200 bg-forest-50" : "border-ivory-300 bg-white")
                  }
                >
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-red-50 text-red-600">
                    <FileText size={18} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold text-ink-900">{r.name}</span>
                    <span className="block text-xs text-ink-500">{r.date}</span>
                  </span>
                  {r.state === "done" ? <Badge tone="green">נותח</Badge> : <Badge tone="amber">בניתוח</Badge>}
                </button>
              ))}
              <Button variant="secondary" disabled className="mt-2 w-full">צפה בכל החוזים <ComingSoon /></Button>
            </CardBody>
          </Card>
        </aside>
      </div>
    </div>
  );
}
