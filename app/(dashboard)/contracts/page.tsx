import Link from "next/link";
import { AlertTriangle, Check, Clock, Download, FileSearch, FileText, Info, ListChecks, Scale, Send } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { ActiveBanner, PageHeader, StatCard } from "@/components/layout/page-header";
import { UploadPanel } from "@/components/contracts/upload-panel";
import { Badge, Card, CardBody, CardHeader, EmptyState } from "@/components/ui";
import { CONTRACT_MAX_BYTES } from "@/lib/contracts/analyze";
import { parseFollowup } from "@/lib/contracts/followup";
import { LEVEL_HE, PRECEDENCE, TOPICS } from "@/lib/contracts/topics";
import { STATE_HE, parseReport } from "@/lib/contracts/view";
import { fmtDate } from "@/lib/utils";

export const dynamic = "force-dynamic";

/** The order of process 4, as `analyzeContract` runs it. */
const STEPS: { title: string; body: string; by: "קוד" | "AI" | "אתם" }[] = [
  { by: "קוד", title: "בדיקת הקובץ", body: "הקוד בודק שזה קובץ PDF תקין ולא מוגן בסיסמה, וקורא את הטקסט של כל עמוד. קובץ שאינו קריא נעצר כאן, עם בקשה להעלות קובץ תקין." },
  { by: "AI", title: "קריאת החוזה", body: `המודל קורא את הקובץ, מחלץ את פרטי השכירות ועובר על ${TOPICS.length} נושאי הבדיקה הקבועים. לכל ממצא הוא מצרף מספר סעיף, מספר עמוד וציטוט, הסבר פשוט ושאלה לבעל הדירה.` },
  { by: "קוד", title: "כיסוי הנושאים", body: `הקוד מוודא שיש שורה לכל אחד מ-${TOPICS.length} הנושאים. נושא שאין לו שורה מסומן "לא נמצא בחוזה" ומקבל שאלה מתאימה.` },
  { by: "קוד", title: "אימות ציטוטים", body: "כל ציטוט מחופש בטקסט הקובץ. מספר עמוד שגוי מתוקן, וציטוט שלא אותר בקובץ אינו מוצג כממצא מאומת." },
  { by: "קוד", title: "רמת תשומת לב", body: `המודל רק מדווח אילו תנאים מתקיימים בסעיף. את הרמה קובע הקוד לפי כלל הקדימות: כשמתקיימים תנאים מכמה רמות, נבחרת הרמה ${PRECEDENCE === "lowest" ? "הנמוכה" : "הגבוהה"} ביותר.` },
  { by: "קוד", title: "דוח Word", body: "מהדוח השמור מופק קובץ DOCX בעברית, מימין לשמאל, עם טבלת הניתוח, צבעי הרמות, מידע חסר, סתירות ושאלות מרוכזות." },
  { by: "אתם", title: "שאלות לבעל הדירה", body: "אתם בוחרים אילו שאלות להעביר לכרטיס הדירה. שם נבנית הודעת המשך שאתם שולחים בעצמכם. האתר אינו פונה לבעל הדירה." },
];

const DELIVERABLES = [
  "סיכום פרטי החוזה בשפה פשוטה",
  `טבלת ניתוח של ${TOPICS.length} נושאים קבועים, עם סעיף, עמוד וציטוט`,
  "רמת תשומת לב לכל נושא: נמוכה, בינונית או גבוהה",
  "רשימת מידע חסר וסתירות בין סעיפים",
  "שאלות מרוכזות לבעל הדירה",
  "קובץ Word מסודר להורדה",
];

export default async function Page({ searchParams }: { searchParams: Promise<{ candidate?: string }> }) {
  const user = await requireUser();
  const { candidate: wanted } = await searchParams;
  const [rows, candidates] = await Promise.all([
    prisma.contractAnalysis.findMany({ where: { userId: user.id }, orderBy: { createdAt: "desc" }, take: 50, include: { candidate: { include: { apartment: { select: { address: true } } } } } }),
    prisma.candidate.findMany({ where: { userId: user.id, archivedAt: null }, orderBy: { updatedAt: "desc" }, include: { apartment: { select: { address: true } } } }),
  ]);
  const analysed = new Set(rows.filter((r) => r.state === "done" && r.candidateId).map((r) => r.candidateId));
  const waiting = candidates.filter((c) => c.status === "CONTRACT_RECEIVED" && !analysed.has(c.id));
  const options = candidates
    .map((c) => ({ id: c.id, address: c.apartment.address, waiting: c.status === "CONTRACT_RECEIVED" }))
    .sort((a, b) => Number(b.waiting) - Number(a.waiting));
  const preselect = options.find((o) => o.id === wanted)?.id ?? (waiting.length === 1 ? waiting[0].id : null);

  const done = rows.filter((r) => r.state === "done");
  const reports = done.map((r) => parseReport(r.report));
  const highRows = reports.reduce((n, r) => n + (r?.counts.high ?? 0), 0);
  const pendingFollowups = done.filter((r) => { const f = parseFollowup(r.followup); return f && !f.sentAt; }).length;
  const noKey = !process.env.ANTHROPIC_API_KEY;

  return (
    <div className="space-y-6">
      <PageHeader
        title="ניתוח חוזים"
        subtitle="מעלים חוזה שכירות ומקבלים דוח מסודר: מה כתוב בכל נושא, למה כדאי לשים לב ומה לשאול את בעל הדירה."
        icon={<FileText size={26} />}
        actions={<Badge tone="amber"><Scale size={12} /> אינו ייעוץ משפטי</Badge>}
      />

      <ActiveBanner text="העלאת חוזה מפעילה ניתוח אמיתי ומפיקה דוח Word להורדה. הדוח ממתין לבדיקה שלכם ואינו ייעוץ משפטי. האתר אינו פונה לבעל הדירה: את השאלות אתם שולחים בעצמכם." />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="חוזים שנותחו" value={done.length} hint={done.length ? `האחרון ${fmtDate(done[0].createdAt, "d בMMM")}` : "עדיין לא נותח חוזה"} icon={<FileSearch size={22} />} tone="green" />
        <StatCard label="שורות ברמת תשומת לב גבוהה" value={highRows} hint="בכל החוזים שנותחו" icon={<AlertTriangle size={22} />} tone="amber" />
        <StatCard label="דירות שממתינות לניתוח" value={waiting.length} hint={'בשלב "התקבל חוזה", בלי ניתוח'} icon={<Clock size={22} />} tone="blue" />
        <StatCard label="הודעות המשך שממתינות לשליחה" value={pendingFollowups} hint="שאלות שאישרתם וטרם סומנו כנשלחו" icon={<Send size={22} />} tone="violet" />
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <aside className="space-y-5 lg:col-span-4">
          <Card className="fade-up">
            <CardBody className="pt-5">
              <UploadPanel candidates={options} defaultCandidateId={preselect} maxBytes={CONTRACT_MAX_BYTES} disabledReason={noKey ? "בסביבה הזאת לא הוגדר מפתח AI, ולכן אי אפשר לנתח חוזים." : null} />
            </CardBody>
          </Card>

          <Card className="fade-up border-forest-200 bg-forest-50">
            <CardHeader title="מה מקבלים?" icon={<Info size={20} />} />
            <CardBody>
              <ul className="space-y-2.5 text-sm text-ink-700">
                {DELIVERABLES.map((d) => (
                  <li key={d} className="flex items-start gap-2"><Check size={16} className="mt-0.5 shrink-0 text-forest-600" /><span>{d}</span></li>
                ))}
              </ul>
            </CardBody>
          </Card>
        </aside>

        <section className="space-y-5 lg:col-span-8">
          {waiting.length > 0 && (
            <Card className="fade-up border-amber-200 bg-amber-50">
              <CardBody className="pt-5">
                <p className="text-sm font-semibold text-amber-900">דירות שהתקבל להן חוזה ועדיין לא נותח</p>
                <ul className="mt-2 flex flex-wrap gap-2">
                  {waiting.map((c) => (
                    <li key={c.id}><Link prefetch={false} href={`/contracts?candidate=${c.id}`} className="inline-flex h-8 items-center rounded-xl border border-amber-200 bg-white px-3 text-sm font-medium text-amber-900 hover:bg-amber-100">{c.apartment.address}</Link></li>
                  ))}
                </ul>
                <p className="mt-2 text-xs text-amber-900">לחיצה על דירה בוחרת אותה בטופס ההעלאה. את קובץ החוזה מעלים ידנית.</p>
              </CardBody>
            </Card>
          )}

          <Card className="fade-up">
            <CardHeader title={<span className="flex items-center gap-2">חוזים שנותחו <Badge tone="dark">{rows.length}</Badge></span>} subtitle="כל ניתוח נשמר כאן עד שתמחקו אותו. קובץ החוזה עצמו אינו נשמר." icon={<Clock size={20} />} />
            <CardBody>
              {rows.length === 0 ? (
                <EmptyState icon={<FileText size={28} />} title="עדיין לא נותח חוזה" body="העלו קובץ PDF של חוזה שכירות, והדוח יופיע כאן בתוך כדקה." />
              ) : (
                <ul className="space-y-2">
                  {rows.map((r) => {
                    const report = r.state === "done" ? parseReport(r.report) : null;
                    const followup = parseFollowup(r.followup);
                    return (
                      <li key={r.id} className="flex flex-wrap items-center gap-3 rounded-xl border border-ivory-300 bg-white px-3 py-3">
                        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-red-50 text-red-600"><FileText size={18} /></span>
                        <Link prefetch={false} href={`/contracts/${r.id}`} className="min-w-0 flex-1 basis-56 hover:underline">
                          <span className="block truncate text-right text-sm font-semibold text-ink-900" dir="auto">{r.fileName}</span>
                          <span className="block text-xs text-ink-500">{fmtDate(r.createdAt)}{r.candidate ? ` · ${r.candidate.apartment.address}` : ""}{r.pageCount ? ` · ${r.pageCount} עמודים` : ""}</span>
                        </Link>
                        <span className="flex flex-wrap items-center gap-1.5">
                          {report ? (
                            <>
                              <Badge tone="red">{LEVEL_HE.high} <span className="ltr">{report.counts.high}</span></Badge>
                              <Badge tone="amber">{LEVEL_HE.medium} <span className="ltr">{report.counts.medium}</span></Badge>
                              <Badge tone="green">{LEVEL_HE.low} <span className="ltr">{report.counts.low}</span></Badge>
                              {r.partial && <Badge tone="amber">ניתוח חלקי</Badge>}
                              {followup && <Badge tone="blue">{followup.sentAt ? "השאלות נשלחו" : "הודעה ממתינה"}</Badge>}
                            </>
                          ) : (
                            <Badge tone={r.state === "failed" ? "red" : "amber"}>{STATE_HE[r.state] ?? r.state}</Badge>
                          )}
                        </span>
                        {report && (
                          <a href={`/api/contracts/${r.id}/report`} download aria-label={`הורדת דוח Word של ${r.fileName}`} className="inline-flex h-8 items-center gap-1.5 rounded-xl border border-ivory-300 bg-white px-3 text-sm font-medium text-forest-800 hover:bg-ivory-50"><Download size={14} /> Word</a>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </CardBody>
          </Card>
        </section>
      </div>

      <Card className="fade-up">
        <CardHeader icon={<ListChecks size={20} />} title="איך נוצר הדוח" subtitle="שבע תחנות. רק באחת מהן מעורב מודל, וכל השאר הן כללים קבועים בקוד או החלטה שלכם." />
        <CardBody>
          <ol className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
            {STEPS.map((s, i) => (
              <li key={s.title} className="rounded-xl border border-ivory-300 bg-ivory-50 p-3">
                <p className="flex items-center gap-2 text-sm font-semibold text-ink-900">
                  <span className="ltr grid h-6 w-6 place-items-center rounded-full bg-forest-800 text-xs font-bold text-white">{i + 1}</span>
                  {s.title}
                  <Badge tone={s.by === "AI" ? "violet" : s.by === "אתם" ? "amber" : "green"} className="mr-auto">{s.by}</Badge>
                </p>
                <p className="mt-1.5 text-xs leading-relaxed text-ink-700">{s.body}</p>
              </li>
            ))}
          </ol>
          <details className="mt-4 text-sm">
            <summary className="cursor-pointer font-semibold text-ink-900">{TOPICS.length} נושאי הבדיקה הקבועים</summary>
            <ol className="mt-2 grid grid-cols-1 list-inside list-decimal gap-x-6 gap-y-1 text-ink-700 sm:grid-cols-2 lg:grid-cols-3">
              {TOPICS.map((t) => <li key={t.key}>{t.he}</li>)}
            </ol>
          </details>
        </CardBody>
      </Card>
    </div>
  );
}
