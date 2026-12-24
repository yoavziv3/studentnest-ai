import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight, BedDouble, Ruler, Sofa, Link2, Phone, Mail, Sparkles, MessageSquare, ClipboardList, History, StickyNote, Home, FileText } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { Card, CardHeader, CardBody, Badge, EmptyState } from "@/components/ui";
import { STATUS_LABELS_HE, STATUS_TONES, type CandidateStatus } from "@/lib/crm/status";
import { FACT_LABELS_HE, INTENT_LABELS_HE, type Intent } from "@/lib/ai/schema";
import { cn, fmtDate, fmtMoney, readableDates } from "@/lib/utils";
import { EditButtons, NoteForm, ProposalList, StatusControl, TaskList, ViewingForm, type ProposalData } from "@/components/crm/detail-panels";
import { parseFollowup } from "@/lib/contracts/followup";
import { LEVEL_HE } from "@/lib/contracts/topics";
import { STATE_HE, parseReport } from "@/lib/contracts/view";
import { ApartmentImage } from "@/components/crm/apartment-image";
import { historyLineHe } from "@/lib/ingestion/labels";

export default async function CandidatePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireUser();
  const c = await prisma.candidate.findFirst({
    where: { id, userId: user.id },
    include: {
      apartment: true,
      contacts: true,
      tasks: { orderBy: [{ state: "asc" }, { dueAt: "asc" }] },
      proposals: { orderBy: { createdAt: "desc" }, include: { analysis: { include: { message: true } } } },
      auditEvents: { orderBy: { createdAt: "desc" } },
      conversations: { include: { messages: { orderBy: { sentAt: "asc" }, include: { analyses: { orderBy: { createdAt: "desc" }, take: 1 } } } } },
      contractAnalyses: { orderBy: { createdAt: "desc" }, take: 5 },
    },
  });
  if (!c) notFound();
  const contact = c.contacts[0];
  const status = c.status as CandidateStatus;
  const proposals: ProposalData[] = c.proposals.map((p) => {
    const out = p.analysis.output ? (JSON.parse(p.analysis.output) as { confidence?: number }) : null;
    return { id: p.id, kind: p.kind, state: p.state, reason: p.reason, payload: JSON.parse(p.payload), evidence: p.analysis.message ? { body: p.analysis.message.body, sender: p.analysis.message.senderLabel, sentAt: p.analysis.message.sentAt.toISOString() } : null, createdAt: p.createdAt.toISOString(), confidence: out?.confidence ?? null };
  });
  const messages = c.conversations.flatMap((cv) => cv.messages.map((m) => ({ ...m, convoTitle: cv.title, provider: cv.provider }))).sort((a, b) => a.sentAt.getTime() - b.sentAt.getTime());

  return (
    <div className="space-y-6">
      <Link prefetch={false} href="/apartments" className="inline-flex items-center gap-1 text-sm text-ink-500 hover:text-forest-700"><ArrowRight size={14} /> חזרה ללוח הדירות</Link>

      <Card className="overflow-hidden fade-up">
        <div className="grid grid-cols-1 md:grid-cols-[320px_minmax(0,1fr)]">
          <ApartmentImage src={c.apartment.imageUrl} className={c.apartment.imageUrl ? "h-56 w-full md:h-full" : "h-32 w-full md:h-full"} iconSize={44} />
          <div className="p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h1 className="text-2xl font-bold">{c.apartment.address}</h1>
                  <span className={cn("rounded-full px-2.5 py-0.5 text-xs font-medium", STATUS_TONES[status])}>{STATUS_LABELS_HE[status]}</span>
                </div>
                <p className="text-ink-500 mt-0.5">באר שבע{c.apartment.neighborhood ? ` · ${c.apartment.neighborhood}` : ""}{c.apartment.listingSource ? ` · מקור: ${c.apartment.listingSource}` : ""}</p>
              </div>
              <div className="flex flex-wrap items-center gap-2"><StatusControl candidateId={c.id} status={c.status} /><EditButtons candidateId={c.id} defaults={{ ...c.apartment, landlordName: contact?.name, landlordPhone: contact?.phoneE164, landlordEmail: contact?.email, notes: c.notes }} /></div>
            </div>
            <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-sm text-ink-700">
              <span className="text-xl font-bold text-forest-800 ltr">{fmtMoney(c.apartment.monthlyRent)}<span className="text-xs font-normal text-ink-500"> /חודש</span></span>
              {c.apartment.roomCount != null && <span className="flex items-center gap-1.5"><BedDouble size={16} /> <span className="ltr">{c.apartment.roomCount}</span> חדרים</span>}
              {c.apartment.sqm != null && <span className="flex items-center gap-1.5"><Ruler size={16} /> <span className="ltr">{c.apartment.sqm}</span> מ״ר</span>}
              <span className="flex items-center gap-1.5"><Sofa size={16} /> {c.apartment.furnished ? "מרוהטת" : "לא מרוהטת"}</span>
              {c.apartment.listingUrl && <a href={c.apartment.listingUrl} target="_blank" rel="noreferrer" className="flex items-center gap-1.5 text-forest-700"><Link2 size={16} /> למודעה</a>}
            </div>
            {c.apartment.description && <p className="mt-3 break-words text-sm text-ink-700">{c.apartment.description}</p>}
            <div className="mt-4 rounded-xl bg-ivory-100 p-3 text-sm">
              <p className="font-medium mb-1">איש קשר</p>
              {contact ? (
                <div className="flex flex-wrap gap-x-5 gap-y-1 text-ink-700">
                  <span>{contact.name}</span>
                  {contact.phoneE164 && <span className="flex items-center gap-1"><Phone size={14} /><span className="ltr">{contact.phoneE164}</span></span>}
                  {contact.email && <span className="flex items-center gap-1"><Mail size={14} /><span className="ltr">{contact.email}</span></span>}
                </div>
              ) : <span className="text-ink-500">לא הוגדר איש קשר</span>}
            </div>
            <div className="mt-3"><ViewingForm candidateId={c.id} viewingAt={c.viewingAt?.toISOString() ?? null} confirmed={c.viewingConfirmed} /></div>
          </div>
        </div>
      </Card>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2 space-y-6">
          <Card className="fade-up">
            <CardHeader icon={<Sparkles size={20} />} title="הצעות AI לאישור" subtitle="שינויים שה-AI הציע ודורשים את אישורך. כל הצעה מגיעה עם ההודעה המקורית." />
            <CardBody><ProposalList proposals={proposals} /></CardBody>
          </Card>

          <Card className="fade-up">
            <CardHeader icon={<MessageSquare size={20} />} title="שיחות והודעות" subtitle={messages.length ? `${messages.length} הודעות מ-${c.conversations.length} שיחות` : "עדיין לא נקלטו הודעות"} />
            <CardBody>
              {messages.length === 0 ? <EmptyState title="אין הודעות" body="חברו וואטסאפ או Gmail בהגדרות, או הריצו סנכרון דמו, כדי לראות כאן את השיחה עם בעל הדירה" /> : (
                <ol className="space-y-3">
                  {messages.map((m) => {
                    const a = m.analyses[0];
                    const out = a?.output ? (JSON.parse(a.output) as { summary_he: string; detected_intent: Intent; confidence: number; facts: { field: string; value: string; evidence_quote: string }[] }) : null;
                    return (
                      <li key={m.id} className={cn("flex", m.direction === "outbound" ? "justify-start" : "justify-end")}>
                        <div className={cn("min-w-0 max-w-[85%] break-words rounded-2xl px-4 py-3 text-sm", m.direction === "outbound" ? "bg-forest-800 text-white rounded-tl-sm" : "bg-ivory-100 rounded-tr-sm")}>
                          <p className={cn("text-xs mb-1", m.direction === "outbound" ? "text-forest-200" : "text-ink-500")}>{m.senderLabel} · {fmtDate(m.sentAt)} · {m.provider.includes("gmail") ? "אימייל" : "וואטסאפ"}{m.provider.startsWith("mock") && " (דמו)"}</p>
                          <p className="whitespace-pre-wrap break-words">{m.body}</p>
                          {out && (
                            <div className="mt-2.5 rounded-xl bg-white/90 text-ink-900 p-2.5 border border-forest-100">
                              <p className="text-xs font-semibold text-forest-800 flex items-center gap-1.5 flex-wrap"><Sparkles size={12} /> ניתוח {a.mode === "mock" ? "(MOCK — הקלטה)" : `AI (${a.modelVersion})`} <Badge tone="blue">{INTENT_LABELS_HE[out.detected_intent]}</Badge><span className="text-ink-500 font-normal">ביטחון {Math.round(out.confidence * 100)}%</span></p>
                              <p className="text-sm mt-1">{readableDates(out.summary_he)}</p>
                              {out.facts.length > 0 && <ul className="mt-1.5 text-xs text-ink-700 space-y-0.5">{out.facts.map((f, i) => <li key={i}><span className="font-medium">{FACT_LABELS_HE[f.field as keyof typeof FACT_LABELS_HE] ?? f.field}:</span> {readableDates(f.value)} <span className="text-ink-300">— ״{f.evidence_quote}״</span></li>)}</ul>}
                            </div>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ol>
              )}
            </CardBody>
          </Card>
        </div>

        <div className="space-y-6">
          <Card className="fade-up">
            <CardHeader icon={<ClipboardList size={20} />} title="משימות" subtitle="ידניות ומוצעות על ידי AI" />
            <CardBody><TaskList candidateId={c.id} tasks={c.tasks.map((t) => ({ id: t.id, title: t.title, dueAt: t.dueAt?.toISOString() ?? null, state: t.state, source: t.source }))} /></CardBody>
          </Card>
          <Card className="fade-up">
            <CardHeader icon={<FileText size={20} />} title="ניתוח חוזה" subtitle="דוח על חוזה השכירות של הדירה, ושאלות לבעל הדירה" />
            <CardBody className="space-y-3">
              {c.contractAnalyses.length === 0 && <p className="text-sm text-ink-500">{c.status === "CONTRACT_RECEIVED" ? "התקבל חוזה לדירה הזאת, והוא עדיין לא נותח." : "עדיין לא נותח חוזה לדירה הזאת."}</p>}
              {c.contractAnalyses.map((a) => {
                const report = a.state === "done" ? parseReport(a.report) : null;
                const followup = parseFollowup(a.followup);
                return (
                  <div key={a.id} className="rounded-xl border border-ivory-300 bg-white p-3">
                    <Link prefetch={false} href={`/contracts/${a.id}`} className="block truncate text-right text-sm font-semibold text-ink-900 hover:underline" dir="auto">{a.fileName}</Link>
                    <p className="text-xs text-ink-500">{fmtDate(a.createdAt)}</p>
                    <div className="mt-2 flex flex-wrap items-center gap-1.5">
                      {report ? (
                        <>
                          <Badge tone="red">{LEVEL_HE.high} <span className="ltr">{report.counts.high}</span></Badge>
                          <Badge tone="amber">{LEVEL_HE.medium} <span className="ltr">{report.counts.medium}</span></Badge>
                          <Badge tone="green">{LEVEL_HE.low} <span className="ltr">{report.counts.low}</span></Badge>
                          {a.partial && <Badge tone="amber">ניתוח חלקי</Badge>}
                        </>
                      ) : <Badge tone="amber">{STATE_HE[a.state] ?? a.state}</Badge>}
                    </div>
                    {report && (
                      <p className="mt-2 text-xs text-ink-700">
                        {followup ? (followup.sentAt ? "השאלות נשלחו לבעל הדירה." : "הודעת המשך עם השאלות ממתינה לשליחה שלכם.") : `${report.questions.length} שאלות לבעל הדירה ממתינות לבחירה שלכם.`}{" "}
                        <Link prefetch={false} href={`/contracts/${a.id}#followup`} className="font-medium text-forest-700 hover:underline">{followup && !followup.sentAt ? "להודעה" : "לשאלות"}</Link>
                      </p>
                    )}
                  </div>
                );
              })}
              <Link prefetch={false} href={`/contracts?candidate=${c.id}`} className="inline-flex h-8 items-center rounded-xl bg-forest-100 px-3 text-sm font-medium text-forest-800 hover:bg-forest-200">{c.contractAnalyses.length ? "ניתוח חוזה נוסף" : "העלאת חוזה לניתוח"}</Link>
            </CardBody>
          </Card>
          <Card className="fade-up">
            <CardHeader icon={<StickyNote size={20} />} title="הערות" />
            <CardBody className="space-y-3">
              {c.notes ? <p className="whitespace-pre-wrap text-sm text-ink-700 rounded-xl bg-ivory-100 p-3">{c.notes}</p> : <p className="text-sm text-ink-500">אין הערות עדיין</p>}
              <NoteForm candidateId={c.id} />
            </CardBody>
          </Card>
          <Card className="fade-up">
            <CardHeader icon={<History size={20} />} title="היסטוריית שינויים" subtitle="יומן מלא — מי שינה מה ומתי" />
            <CardBody>
              <ol className="relative border-r border-ivory-300 mr-2 space-y-3">
                {c.auditEvents.map((e) => (
                  <li key={e.id} className="pr-4 relative">
                    <span className={cn("absolute -right-[5px] top-1.5 h-2.5 w-2.5 rounded-full", e.actor === "ai" ? "bg-violet-500" : e.actor === "system" ? "bg-ink-300" : "bg-forest-600")} />
                    <p className="text-sm break-words">{readableDates(historyLineHe(e.summary))}</p>
                    <p className="text-xs text-ink-500">{e.actor === "ai" ? "AI" : e.actor === "system" ? "מערכת" : "אני"} · {fmtDate(e.createdAt)}</p>
                  </li>
                ))}
              </ol>
            </CardBody>
          </Card>
        </div>
      </div>
      <p className="text-xs text-ink-500 break-words"><Home size={12} className="ml-1 inline" />מזהה דירה: <span className="ltr break-all">{c.apartmentId}</span> · מזהה מעקב: <span className="ltr break-all">{c.id}</span></p>
    </div>
  );
}
