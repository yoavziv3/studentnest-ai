import Link from "next/link";
import { Home, Zap, CalendarCheck, ClipboardList, Bell, ArrowLeft, Sparkles, MessageSquare, MessageSquareText, FlaskConical, Search } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { StatCard } from "@/components/layout/page-header";
import { Card, CardHeader, CardBody, Badge, EmptyState } from "@/components/ui";
import { STATUS_LABELS_HE, STATUS_TONES, TERMINAL_STATUSES, type CandidateStatus } from "@/lib/crm/status";
import { fmtDate, fmtMoney, readableDates, relativeHe } from "@/lib/utils";
import { listNotifications } from "@/lib/crm/notifications";
import { cn } from "@/lib/utils";
import { aiMode } from "@/lib/ai/analyze";
import { linkReasonHe, providerLabelHe } from "@/lib/ingestion/labels";
import { groupOutreach } from "@/lib/listings/outreach-view";
import { getPreferences } from "@/lib/listings/score";
import { pullShared } from "@/lib/listings/shared";
import { toLeadView } from "@/lib/listings/view";
import { ApartmentImage } from "@/components/crm/apartment-image";
import { historyLineHe } from "@/lib/ingestion/labels";

function greeting() {
  const h = Number(new Intl.DateTimeFormat("en-GB", { hour: "numeric", hour12: false, timeZone: "Asia/Jerusalem" }).format(new Date()));
  if (h < 5) return "לילה טוב";
  if (h < 12) return "בוקר טוב";
  if (h < 17) return "צהריים טובים";
  return "ערב טוב";
}

export default async function OverviewPage() {
  const user = await requireUser();
  await pullShared(user.id); // listings of the shared bank this account does not have yet
  const [candidates, openTasks, openTaskCount, pendingProposals, allNotifications, recentEvents, connections, lastRun, newLeadRows, outreachRows, prefs] = await Promise.all([
    prisma.candidate.findMany({ where: { userId: user.id, archivedAt: null }, include: { apartment: true, tasks: { where: { state: "open" } } }, orderBy: { updatedAt: "desc" } }),
    prisma.task.findMany({ where: { state: "open", candidate: { userId: user.id } }, include: { candidate: { include: { apartment: true } } }, orderBy: [{ dueAt: "asc" }], take: 6 }),
    prisma.task.count({ where: { state: "open", candidate: { userId: user.id } } }),
    prisma.proposal.count({ where: { state: "pending", candidate: { userId: user.id } } }),
    listNotifications(user.id, 40),
    prisma.auditEvent.findMany({ where: { candidate: { userId: user.id } }, include: { candidate: { include: { apartment: true } } }, orderBy: { createdAt: "desc" }, take: 8 }),
    prisma.connection.findMany({ where: { userId: user.id } }),
    prisma.ingestionRun.findFirst({ where: { userId: user.id }, orderBy: { startedAt: "desc" } }),
    prisma.listingLead.findMany({ where: { userId: user.id, state: "new" }, orderBy: { createdAt: "desc" }, take: 300 }),
    prisma.listingLead.findMany({ where: { userId: user.id, details: { contains: '"outreach"' } }, orderBy: { createdAt: "desc" }, take: 300 }),
    getPreferences(user.id),
  ]);
  // an agent report with nothing new leaves no run record, so the connections' own clocks count too
  const lastSync = Math.max(0, lastRun?.startedAt.getTime() ?? 0, ...connections.map((c) => c.lastSyncedAt?.getTime() ?? 0));
  // What processes 1 and 2 left for the student: new listings, the ones that fit, and drafts not sent yet.
  const newLeads = newLeadRows.map(toLeadView);
  const threshold = prefs?.alertThreshold ?? 80;
  const fitting = newLeads.filter((l) => (l.matchScore ?? -1) >= threshold).sort((a, b) => (b.matchScore ?? 0) - (a.matchScore ?? 0));
  // counted over the same rows as the assistant page: a draft for an apartment already tracked is still unsent
  const draftsWaiting = groupOutreach(outreachRows.map(toLeadView)).drafts.length;
  // an approval request that was already decided is no news; the settings page keeps the full list
  const notifications = allNotifications.filter((n) => !n.handled).slice(0, 5);
  const liveConnections = connections.filter((c) => c.state === "connected" || (c.secretRef && !c.provider.startsWith("mock")));
  const active = candidates.filter((c) => !TERMINAL_STATUSES.includes(c.status as CandidateStatus));
  const upcomingViewings = candidates.filter((c) => c.viewingAt && c.viewingAt > new Date()).sort((a, b) => a.viewingAt!.getTime() - b.viewingAt!.getTime());
  const negotiating = active.filter((c) => ["NEGOTIATING", "CONTRACT_RECEIVED"].includes(c.status)).length;
  const mode = aiMode();

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">{greeting()}, {user.name} 👋</h1>
          <p className="text-ink-500 mt-1">הנה הסיכום שלך לחיפוש הדירה בבאר שבע</p>
        </div>
        <div className="flex items-center gap-2 text-sm">
          <Badge tone={mode === "live" ? "green" : "amber"}>{mode === "live" ? <><Sparkles size={12} /> AI חי</> : <><FlaskConical size={12} /> AI במצב דמו</>}</Badge>
          {lastSync > 0 && <span className="text-ink-500">סנכרון אחרון: {relativeHe(new Date(lastSync))}</span>}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="דירות במעקב" value={active.length} hint={`מתוכן ${negotiating} בשלבי משא ומתן / חוזה`} icon={<Home size={22} />} />
        <StatCard label="הצעות AI לאישור" value={pendingProposals} hint={pendingProposals ? "ממתינות להחלטה שלך" : "אין הצעות פתוחות"} icon={<Zap size={22} />} tone="amber" />
        <StatCard label="משימות פתוחות" value={openTaskCount} hint="מעקב, אישורים ובדיקות" icon={<ClipboardList size={22} />} tone="blue" />
        <StatCard label="סיורים קרובים" value={upcomingViewings.length} hint={upcomingViewings[0] ? `הקרוב: ${fmtDate(upcomingViewings[0].viewingAt, "EEE d.M HH:mm")}` : "אין סיורים מתוכננים"} icon={<CalendarCheck size={22} />} tone="violet" />
      </div>

      <Card className="fade-up">
        <CardHeader icon={<Search size={20} />} title="חדש מחיפוש הדירות" subtitle="מודעות שהגיעו ועוד לא החלטתם עליהן" action={<Link prefetch={false} href="/discover" className="text-sm font-medium text-forest-700 flex items-center gap-1">לחיפוש דירות <ArrowLeft size={14} /></Link>} />
        <CardBody>
          {newLeads.length === 0 ? <EmptyState title="אין מודעות חדשות" body="מודעה שתדביקו בחיפוש דירות, או שתגיע מתהליך האיתור, תופיע כאן" /> : (
            <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
              <Link prefetch={false} href="/discover" className="rounded-xl border border-ivory-200 p-3 hover:bg-ivory-50 transition-colors">
                <p className="text-sm text-ink-500">מודעות חדשות</p>
                <p className="mt-0.5 text-2xl font-bold text-forest-800"><span className="ltr">{newLeads.length}</span></p>
                <p className="text-xs text-ink-500">מתוכן <span className="ltr">{fitting.length}</span> עם ציון התאמה <span className="ltr">{threshold}</span> ומעלה</p>
              </Link>
              <Link prefetch={false} href="/assistant" className="rounded-xl border border-ivory-200 p-3 hover:bg-ivory-50 transition-colors">
                <p className="flex items-center gap-1.5 text-sm text-ink-500"><MessageSquareText size={14} /> טיוטות פנייה שממתינות לשליחה</p>
                <p className="mt-0.5 text-2xl font-bold text-forest-800"><span className="ltr">{draftsWaiting}</span></p>
                <p className="text-xs text-ink-500">{draftsWaiting ? "מוכנות בעוזר האישי" : "אין טיוטה שממתינה"}</p>
              </Link>
              <div className="rounded-xl border border-ivory-200 p-3">
                <p className="text-sm text-ink-500">המתאימות ביותר</p>
                {fitting.length === 0 ? <p className="mt-1 text-xs text-ink-500">אף מודעה חדשה לא הגיעה לציון <span className="ltr">{threshold}</span>.</p> : (
                  <ul className="mt-1 space-y-1">
                    {fitting.slice(0, 3).map((l) => (
                      <li key={l.id} className="flex items-center gap-2 text-sm">
                        <Link prefetch={false} href={`/discover#lead-${l.id}`} className="min-w-0 flex-1 truncate font-medium hover:underline">{l.address}</Link>
                        <span className="ltr shrink-0 text-xs text-ink-500">{fmtMoney(l.monthlyRent)}</span>
                        <Badge tone="green" className="shrink-0"><span className="ltr">{l.matchScore}</span></Badge>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          )}
        </CardBody>
      </Card>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-5">
        <Card className="lg:col-span-3 fade-up">
          <CardHeader icon={<Home size={20} />} title="הדירות הפעילות" subtitle="לפי עדכון אחרון" action={<Link prefetch={false} href="/apartments" className="text-sm font-medium text-forest-700 flex items-center gap-1">לכל הדירות <ArrowLeft size={14} /></Link>} />
          <CardBody className="space-y-3">
            {active.length === 0 && <EmptyState title="עדיין אין דירות במעקב" body="הוסיפו דירה ראשונה כדי להתחיל" />}
            {active.slice(0, 5).map((c) => (
              <Link prefetch={false} key={c.id} href={`/apartments/${c.id}`} className="flex items-center gap-4 rounded-xl border border-ivory-200 p-3 hover:bg-ivory-50 transition-colors">
                <ApartmentImage src={c.apartment.imageUrl} className="h-16 w-20 shrink-0 rounded-lg" />
                <div className="flex-1 min-w-0">
                  <p className="font-semibold truncate">{c.apartment.address}</p>
                  <p className="text-sm text-ink-500">{[c.apartment.neighborhood, c.apartment.roomCount != null ? `${c.apartment.roomCount} חדרים` : null, c.apartment.sqm != null ? `${c.apartment.sqm} מ״ר` : null].filter(Boolean).join(" · ")}</p>
                </div>
                <div className="text-left shrink-0">
                  <p className="font-bold text-forest-800 ltr">{fmtMoney(c.apartment.monthlyRent)}</p>
                  <span className={cn("inline-block mt-1 rounded-full px-2 py-0.5 text-xs font-medium", STATUS_TONES[c.status as CandidateStatus])}>{STATUS_LABELS_HE[c.status as CandidateStatus]}</span>
                </div>
              </Link>
            ))}
          </CardBody>
        </Card>

        <Card className="lg:col-span-2 fade-up">
          <CardHeader icon={<ClipboardList size={20} />} title="המשימות הקרובות" subtitle="כולל משימות שה-AI הציע" />
          <CardBody>
            {openTasks.length === 0 ? <EmptyState title="אין משימות פתוחות" /> : (
              <ul className="divide-y divide-ivory-200">
                {openTasks.map((t) => (
                  <li key={t.id} className="py-2.5 flex items-start gap-3">
                    <span className={cn("mt-1.5 h-2 w-2 rounded-full shrink-0", t.dueAt && t.dueAt < new Date() ? "bg-red-500" : "bg-forest-500")} />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium">{t.title}</p>
                      <p className="text-xs text-ink-500">{t.candidate.apartment.address}{t.dueAt ? ` · ${fmtDate(t.dueAt, "EEE d.M HH:mm")}` : ""}</p>
                    </div>
                    {t.source === "ai" && <Badge tone="violet"><Sparkles size={11} /> AI</Badge>}
                  </li>
                ))}
              </ul>
            )}
          </CardBody>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card className="fade-up">
          <CardHeader icon={<Bell size={20} />} title="עדכונים אחרונים" subtitle="התראות מהמערכת" />
          <CardBody>
            {notifications.length === 0 ? <EmptyState title="אין עדכונים חדשים" body="כשיגיעו הודעות חדשות מבעלי דירות, תראו אותן כאן" /> : (
              <ul className="divide-y divide-ivory-200">
                {notifications.map((n) => (
                  <li key={n.id} className="py-2.5 flex gap-3">
                    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-forest-50 text-forest-700"><MessageSquare size={16} /></span>
                    <div className="min-w-0">
                      <p className="text-sm font-medium">{n.title}</p>
                      {n.body && <p className="text-xs text-ink-500 truncate">{readableDates(linkReasonHe(n.body))}</p>}
                      <p className="text-xs text-ink-300">{relativeHe(n.createdAt)}</p>
                    </div>
                    {n.href && <Link prefetch={false} href={n.href} className="mr-auto text-xs text-forest-700 self-center">פתיחה</Link>}
                  </li>
                ))}
              </ul>
            )}
          </CardBody>
        </Card>
        <Card className="fade-up">
          <CardHeader icon={<Zap size={20} />} title="פעילות אחרונה" subtitle="יומן שינויים (CRM)" />
          <CardBody>
            <ul className="divide-y divide-ivory-200">
              {recentEvents.map((e) => (
                <li key={e.id} className="py-2 flex items-start gap-3 text-sm">
                  <span className="w-20 shrink-0 text-xs text-ink-300 ltr text-right">{fmtDate(e.createdAt, "d.M HH:mm")}</span>
                  <Badge tone={e.actor === "ai" ? "violet" : e.actor === "system" ? "neutral" : "green"} className="shrink-0">{e.actor === "ai" ? "AI" : e.actor === "system" ? "מערכת" : "אני"}</Badge>
                  <div className="min-w-0"><p className="truncate">{readableDates(historyLineHe(e.summary))}</p><p className="text-xs text-ink-500">{e.candidate.apartment.address}</p></div>
                </li>
              ))}
            </ul>
            <p className="mt-3 text-xs text-ink-500">{liveConnections.length ? `חיבורים פעילים: ${liveConnections.map((c) => providerLabelHe(c.provider)).join(" · ")}` : "אין חיבור פעיל להודעות."} <Link prefetch={false} href="/settings" className="text-forest-700 hover:underline">להגדרות</Link></p>
          </CardBody>
        </Card>
      </div>
    </div>
  );
}
