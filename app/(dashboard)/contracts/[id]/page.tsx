import Link from "next/link";
import { notFound } from "next/navigation";
import { AlertTriangle, ArrowRight, ClipboardCheck, Download, FileText, FileWarning, GitCompareArrows, ListX, MessageSquareText, Scale, ShieldCheck, Sparkles, Table2 } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { DeleteAnalysisButton, FollowupPanel } from "@/components/contracts/followup-panel";
import { Badge, Card, CardBody, CardHeader } from "@/components/ui";
import { reportFileName } from "@/lib/contracts/docx";
import { followupMessage, parseFollowup } from "@/lib/contracts/followup";
import type { ReportCitation } from "@/lib/contracts/schema";
import { DETAIL_HE, DISCLAIMER_HE, LEVELS, LEVEL_HE, NO_QUESTION_HE, PRECEDENCE, SIGNALS, TOPIC_HE, type Level } from "@/lib/contracts/topics";
import { STATE_HE, checksLineHe, dash, detailValueHe, parseReport, quoteCellHe, quoteNoteHe } from "@/lib/contracts/view";
import { normalizePhone } from "@/lib/crm/phone";
import { cn, fmtDate } from "@/lib/utils";

export const dynamic = "force-dynamic";

const LEVEL_TONE: Record<Level, "green" | "amber" | "red"> = { low: "green", medium: "amber", high: "red" };
const LEVEL_BOX: Record<Level, string> = { low: "border-forest-200 bg-forest-50 text-forest-900", medium: "border-amber-200 bg-amber-50 text-amber-900", high: "border-red-200 bg-red-50 text-red-800" };

function Citation({ label, c }: { label: string; c: ReportCitation }) {
  const note = quoteNoteHe(c.quoteCheck);
  return (
    <div className="rounded-xl border border-ivory-300 bg-white p-3 text-sm">
      <p className="text-xs font-semibold text-ink-500">{label} · סעיף <span className="ltr">{dash(c.section)}</span> · עמוד <span className="ltr">{dash(c.page)}</span></p>
      <p className="mt-1 leading-relaxed text-ink-900">{c.quote ? `"${c.quote}"` : "אין ציטוט"}</p>
      {note && <p className="mt-1 text-xs text-amber-800">{note}</p>}
    </div>
  );
}

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireUser();
  const row = await prisma.contractAnalysis.findFirst({ where: { id, userId: user.id }, include: { candidate: { include: { apartment: { select: { address: true } } } } } });
  if (!row) notFound();
  const report = row.state === "done" ? parseReport(row.report) : null;
  const back = <Link prefetch={false} href="/contracts" className="inline-flex items-center gap-1 text-sm text-ink-500 hover:text-forest-700"><ArrowRight size={14} /> חזרה לניתוח חוזים</Link>;

  if (!report) {
    return (
      <div className="space-y-6">
        {back}
        <Card className="fade-up">
          <CardHeader icon={<FileWarning size={20} />} title={<span dir="auto">{row.fileName}</span>} subtitle={`${fmtDate(row.createdAt)}${row.pageCount ? ` · ${row.pageCount} עמודים` : ""}`} action={<Badge tone={row.state === "failed" ? "red" : "amber"}>{STATE_HE[row.state] ?? row.state}</Badge>} />
          <CardBody className="space-y-4">
            <p className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm leading-relaxed text-amber-900">{row.failure ?? "לא הופק דוח לקובץ הזה."}</p>
            <p className="text-sm text-ink-700">לא הופק דוח ולא נוצר קובץ Word. אפשר להעלות קובץ אחר בעמוד ניתוח חוזים.</p>
            <DeleteAnalysisButton analysisId={row.id} />
          </CardBody>
        </Card>
      </div>
    );
  }

  const followup = parseFollowup(row.followup);
  const candidates = await prisma.candidate.findMany({ where: { userId: user.id, archivedAt: null }, orderBy: { updatedAt: "desc" }, include: { apartment: { select: { address: true } }, contacts: { take: 1 } } });
  const candidateOptions = candidates.map((c) => {
    const phone = normalizePhone(c.contacts[0]?.phoneE164 ?? null);
    const digits = (phone ?? "").replace(/\D/g, "");
    return { id: c.id, address: c.apartment.address, contactName: c.contacts[0]?.name ?? null, whatsappDigits: digits.length >= 8 ? digits : null };
  });
  const docxName = reportFileName(report);

  return (
    <div className="space-y-6">
      {back}

      <Card className="fade-up">
        <div className="flex flex-wrap items-start justify-between gap-4 p-5">
          <div className="flex min-w-0 items-start gap-4">
            <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-forest-100 text-forest-700 shadow-soft"><FileText size={26} /></span>
            <div className="min-w-0">
              <p className="text-sm text-ink-500">דוח ניתוח חוזה שכירות</p>
              <h1 className="break-words text-right text-2xl font-bold tracking-tight text-ink-900" dir="auto">{report.fileName}</h1>
              <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-ink-500">
                <span>נותח {fmtDate(report.analyzedAt)}</span>
                <span><span className="ltr">{report.pageCount}</span> עמודים</span>
                {row.candidate && <Link prefetch={false} href={`/apartments/${row.candidate.id}`} className="font-medium text-forest-700 hover:underline">כרטיס הדירה: {row.candidate.apartment.address}</Link>}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <a href={`/api/contracts/${row.id}/report`} download={docxName} className="inline-flex h-10 items-center gap-2 rounded-xl bg-forest-800 px-4 text-sm font-medium text-white shadow-soft hover:bg-forest-700"><Download size={16} /> הורדת דוח Word</a>
            <DeleteAnalysisButton analysisId={row.id} />
          </div>
        </div>
        <div className="space-y-2 px-5 pb-5">
          <p className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900"><Scale size={16} className="mt-0.5 shrink-0" /><span><strong>{DISCLAIMER_HE}</strong> אין בו המלצה לחתום או לא לחתום על החוזה.</span></p>
          {report.partial && <p className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900"><AlertTriangle size={16} className="mt-0.5 shrink-0" /><span><strong>הניתוח חלקי.</strong> {report.partialReason ?? "נראה שחסר עמוד או חלק מהחוזה."}</span></p>}
          <p className="ltr text-right text-xs text-ink-500" dir="ltr">{docxName}</p>
        </div>
      </Card>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        {[...LEVELS].reverse().map((l) => (
          <div key={l} className={cn("fade-up rounded-2xl border p-4", LEVEL_BOX[l])}>
            <p className="text-sm font-medium">רמת תשומת לב {LEVEL_HE[l]}</p>
            <p className="ltr mt-1 text-right text-3xl font-bold">{report.counts[l]}</p>
            <p className="mt-1 text-xs opacity-80">{l === "high" ? "התחייבות כספית משמעותית, מגבלת יציאה, קנס, סתירה או תנאי מכביד" : l === "medium" ? "המידע חסר או אינו ברור" : "המידע ברור, או נדרשת הבהרה קטנה"}</p>
          </div>
        ))}
      </div>

      <Card className="fade-up">
        <CardHeader icon={<Sparkles size={20} />} title="סיכום פרטי החוזה" subtitle="הפרטים המרכזיים כפי שהם כתובים בחוזה" />
        <CardBody className="space-y-4">
          {report.summary && <p className="rounded-2xl bg-forest-50 p-4 text-sm leading-relaxed text-ink-900">{report.summary}</p>}
          <dl className="grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2">
            {report.details.map((d) => (
              <div key={d.field} className="flex items-baseline justify-between gap-3 border-b border-ivory-300 pb-2">
                <dt className="shrink-0 text-sm text-ink-500">{DETAIL_HE[d.field]}</dt>
                <dd className="text-left text-sm font-medium text-ink-900">{d.value ?? <span className="font-normal text-ink-500">{detailValueHe(d)}</span>}{d.value && d.page ? <span className="mr-2 text-xs font-normal text-ink-500">עמ׳ <span className="ltr">{d.page}</span></span> : null}</dd>
              </div>
            ))}
          </dl>
        </CardBody>
      </Card>

      <Card className="fade-up">
        <CardHeader icon={<Table2 size={20} />} title="טבלת הניתוח" subtitle={`${report.rows.length} שורות ב-15 נושאי הבדיקה הקבועים. הרמה נקבעת בקוד: כשמתקיימים תנאים מכמה רמות, נבחרת הרמה ${PRECEDENCE === "lowest" ? "הנמוכה" : "הגבוהה"} ביותר.`} />
        <CardBody>
          {/* seven columns do not fit a phone, so below lg every row is a card with the level beside the topic */}
          <ul className="space-y-3 lg:hidden">
            {report.rows.map((r, i) => {
              const note = quoteNoteHe(r.quoteCheck);
              return (
                <li key={`${r.topic}-${i}`} className="space-y-2.5 rounded-xl border border-ivory-300 bg-white p-3.5 text-sm">
                  <div className="flex items-start justify-between gap-3">
                    <h3 className="min-w-0 font-semibold text-ink-900">{TOPIC_HE[r.topic]}</h3>
                    <Badge tone={LEVEL_TONE[r.level]} className="shrink-0">{LEVEL_HE[r.level]}</Badge>
                  </div>
                  <p className="text-xs leading-snug text-ink-500">סעיף <span className="ltr">{dash(r.section)}</span> · עמוד <span className="ltr">{dash(r.page)}</span> · {r.signals.map((s) => SIGNALS[s].he).join(" · ")}</p>
                  <div className="break-words rounded-lg bg-ivory-50 px-3 py-2 leading-relaxed text-ink-900">
                    <span className={r.status === "not_found" ? "text-ink-500" : undefined}>{quoteCellHe(r)}</span>
                    {note && <span className="mt-1 block text-xs text-amber-800">{note}</span>}
                    {r.quoteCheck === "page_corrected" && <span className="mt-1 block text-xs text-ink-500">מספר העמוד תוקן בקוד לפי מיקום הציטוט בקובץ</span>}
                  </div>
                  <p className="leading-relaxed text-ink-700">{r.explanation}</p>
                  <p className="leading-relaxed text-ink-700"><span className="font-semibold text-ink-900">שאלה לבעל הדירה: </span>{r.question ?? <span className="text-ink-500">{NO_QUESTION_HE}</span>}</p>
                </li>
              );
            })}
          </ul>
          <div className="scroll-thin hidden overflow-x-auto rounded-xl border border-ivory-300 lg:block">
            <table className="w-full min-w-[980px] table-fixed border-collapse text-right text-sm">
              <thead className="bg-ivory-100 text-xs text-ink-700">
                <tr>
                  <th scope="col" className="w-[13%] px-3 py-2.5 font-semibold">נושא</th>
                  <th scope="col" className="w-[6%] px-2 py-2.5 font-semibold">סעיף</th>
                  <th scope="col" className="w-[6%] px-2 py-2.5 font-semibold">עמוד</th>
                  <th scope="col" className="w-[26%] px-3 py-2.5 font-semibold">ציטוט מהחוזה</th>
                  <th scope="col" className="w-[22%] px-3 py-2.5 font-semibold">הסבר בשפה פשוטה</th>
                  <th scope="col" className="w-[9%] px-2 py-2.5 font-semibold">רמת תשומת לב</th>
                  <th scope="col" className="w-[18%] px-3 py-2.5 font-semibold">שאלה לבעל הדירה</th>
                </tr>
              </thead>
              <tbody>
                {report.rows.map((r, i) => {
                  const note = quoteNoteHe(r.quoteCheck);
                  return (
                    <tr key={`${r.topic}-${i}`} className="border-t border-ivory-300 align-top">
                      <th scope="row" className="px-3 py-3 font-semibold text-ink-900">{TOPIC_HE[r.topic]}</th>
                      <td className="ltr px-2 py-3 text-right text-ink-700">{dash(r.section)}</td>
                      <td className="ltr px-2 py-3 text-right text-ink-700">{dash(r.page)}</td>
                      <td className="break-words px-3 py-3 leading-relaxed text-ink-900">
                        <span className={r.status === "not_found" ? "text-ink-500" : undefined}>{quoteCellHe(r)}</span>
                        {note && <span className="mt-1 block text-xs text-amber-800">{note}</span>}
                        {r.quoteCheck === "page_corrected" && <span className="mt-1 block text-xs text-ink-500">מספר העמוד תוקן בקוד לפי מיקום הציטוט בקובץ</span>}
                      </td>
                      <td className="px-3 py-3 leading-relaxed text-ink-700">{r.explanation}</td>
                      <td className="px-2 py-3">
                        <Badge tone={LEVEL_TONE[r.level]}>{LEVEL_HE[r.level]}</Badge>
                        <span className="mt-1 block text-[11px] leading-snug text-ink-500">{r.signals.map((s) => SIGNALS[s].he).join(" · ")}</span>
                      </td>
                      <td className="px-3 py-3 leading-relaxed text-ink-700">{r.question ?? <span className="text-ink-500">{NO_QUESTION_HE}</span>}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="mt-2 text-xs text-ink-500">הסיווג נועד לתעדף נושאים לבדיקה ואינו הערכת סיכון משפטית מקצועית.</p>
        </CardBody>
      </Card>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card className="fade-up">
          <CardHeader icon={<ListX size={20} />} title={<span className="flex items-center gap-2">מידע חסר <Badge tone={report.missing.length ? "amber" : "green"}>{report.missing.length}</Badge></span>} />
          <CardBody>
            {report.missing.length ? <ul className="list-inside list-disc space-y-1.5 text-sm leading-relaxed text-ink-700">{report.missing.map((m) => <li key={m}>{m}</li>)}</ul> : <p className="text-sm text-ink-700">לא זוהה מידע חסר.</p>}
          </CardBody>
        </Card>
        <Card className="fade-up">
          <CardHeader icon={<GitCompareArrows size={20} />} title={<span className="flex items-center gap-2">סתירות שהתגלו <Badge tone={report.contradictions.length ? "red" : "green"}>{report.contradictions.length}</Badge></span>} subtitle={report.contradictions.length ? "שני הסעיפים מוצגים זה מול זה. ההכרעה עוברת לבדיקה אנושית." : undefined} />
          <CardBody className="space-y-4">
            {report.contradictions.length === 0 && <p className="text-sm text-ink-700">לא התגלו סתירות.</p>}
            {report.contradictions.map((c, i) => (
              <div key={i} className="space-y-2">
                <p className="text-sm font-semibold text-ink-900">{TOPIC_HE[c.topic]}: <span className="font-normal text-ink-700">{c.explanation}</span></p>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2"><Citation label="סעיף ראשון" c={c.first} /><Citation label="סעיף שני" c={c.second} /></div>
              </div>
            ))}
          </CardBody>
        </Card>
      </div>

      <Card className="fade-up" id="followup">
        <CardHeader icon={<MessageSquareText size={20} />} title={<span className="flex items-center gap-2">שאלות מרוכזות לבעל הדירה <Badge tone="dark">{report.questions.length}</Badge></span>} subtitle="בוחרים אילו שאלות להעביר לכרטיס הדירה. שם נבנית הודעת המשך, ואתם שולחים אותה בעצמכם." />
        <CardBody>
          <FollowupPanel
            analysisId={row.id}
            questions={report.questions.map((q) => ({ id: q.id, topic: TOPIC_HE[q.topic], text: q.text }))}
            candidates={candidateOptions}
            linkedCandidateId={row.candidateId}
            followup={followup ? { text: followupMessage(followup), edited: Boolean(followup.edited), generated: followup.text, questionIds: followup.questionIds, createdAt: followup.createdAt, sentAt: followup.sentAt } : null}
          />
        </CardBody>
      </Card>

      <Card className="fade-up">
        <CardHeader icon={<ShieldCheck size={20} />} title="בקרת איכות" subtitle="מה הקוד בדק ומה הוא שינה בתשובת המודל" />
        <CardBody className="space-y-3 text-sm text-ink-700">
          <p className="flex items-start gap-2"><ClipboardCheck size={16} className="mt-0.5 shrink-0 text-forest-700" /><span>{checksLineHe(report)}</span></p>
          {report.checks.notes.length > 0 && <ul className="list-inside list-disc space-y-1 text-xs leading-relaxed">{report.checks.notes.map((n, i) => <li key={i}>{n}</li>)}</ul>}
          <p className="text-xs text-ink-500">מודל: <span className="ltr">{row.modelVersion}</span> · גרסת הנחיות: <span className="ltr">{row.promptVersion}</span> · משך: <span className="ltr">{(row.latencyMs / 1000).toFixed(1)}</span> שניות{row.inputTokens != null ? <> · טוקנים: <span className="ltr">{row.inputTokens}</span> קלט, <span className="ltr">{row.outputTokens ?? 0}</span> פלט</> : null}</p>
        </CardBody>
      </Card>
    </div>
  );
}
