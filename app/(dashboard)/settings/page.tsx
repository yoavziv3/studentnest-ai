import { Settings, Search, MessageCircle, Mail, Bot, Laptop, ShieldCheck, Bell, Link2, Activity, Sparkles, FlaskConical, ChevronDown, KeyRound } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { prisma, parseJson } from "@/lib/db";
import { PageHeader } from "@/components/layout/page-header";
import { ModeBadge } from "@/components/layout/mode-badge";
import { Card, CardHeader, CardBody, Badge } from "@/components/ui";
import { AgentKeyPanel, ListingsKeyPanel, ListingsSheetPanel, AllowlistEditor, CirclesKeyForm, DisconnectButton, MarkReadButton, ReviewQueue, SyncControls } from "@/components/crm/settings-panels";
import { AccountPanel } from "@/components/crm/account-panel";
import { PASSWORD_MIN } from "@/lib/auth/limits";
import { linkReasonHe, providerLabelHe } from "@/lib/ingestion/labels";
import { INSTINCT_STATUS } from "@/lib/integrations/instinct";
import { GmailProvider } from "@/lib/integrations/gmail";
import { aiMode, aiModel } from "@/lib/ai/analyze";
import { durationHe, fmtDate, relativeHe, readableDates } from "@/lib/utils";
import { listNotifications } from "@/lib/crm/notifications";
import { siteOwnerId } from "@/lib/listings/shared";
import { sheetViewUrl, type SheetRef, type SheetSyncStatus } from "@/lib/listings/sheet-sync";

const PROVIDER_META: Record<string, { title: string; desc: string; icon: React.ReactNode }> = {
  mock_whatsapp: { title: "וואטסאפ — דמו (קבצי דוגמה)", desc: "מדמה קליטת הודעות מתוך שיחות לדוגמה. אין חיבור לחשבון אמיתי.", icon: <FlaskConical size={20} /> },
  mock_gmail: { title: "Gmail — דמו (קבצי דוגמה)", desc: "מדמה קליטת מיילים מתוך מיילים לדוגמה. אין חיבור לחשבון אמיתי.", icon: <FlaskConical size={20} /> },
  make: { title: "מיילים דרך Make", desc: "תרחיש ב-Make מזהה מייל חדש מבעל דירה, מריץ שלב AI שמחלץ את הפרטים ושולח את התוצאה לאתר. האתר מאמת את התוצאה בסכימה ומפעיל את כללי העסק. נקלטות רק כתובות שאישרתם.", icon: <Mail size={20} /> },
  mac_whatsapp: { title: "וואטסאפ דרך סוכן במק", desc: "סוכן קטן על המק שלכם קורא את מסד הנתונים המקומי של WhatsApp Desktop (אפליקציה רשמית, קריאה בלבד) ושולח לכאן רק שיחות שאישרתם. שני הצדדים של השיחה, השלמה אוטומטית כשהמק נדלק, ללא מכשיר מקושר נוסף.", icon: <Laptop size={20} /> },
  circles: { title: "וואטסאפ דרך Circles", desc: "חיבור ישיר ל-API של Circles עם מפתח אישי. קריאה בלבד; נקראות רק שיחות שאישרתם.", icon: <MessageCircle size={20} /> },
  gmail: { title: "Gmail (OAuth)", desc: "חיבור רשמי ל-Gmail בהרשאת קריאה בלבד (gmail.readonly). נקראים רק מיילים מכתובות שאישרתם.", icon: <Mail size={20} /> },
};

/** Milliseconds since an ISO timestamp (null when absent). Kept outside the component for render purity. */
function ageMs(iso?: string | null): number | null {
  return iso ? Date.now() - Date.parse(iso) : null;
}

export default async function SettingsPage() {
  const user = await requireUser();
  const [connections, candidates, review, notifications, runs] = await Promise.all([
    prisma.connection.findMany({ where: { userId: user.id }, include: { allowlist: { orderBy: { createdAt: "asc" } } }, orderBy: { provider: "asc" } }),
    prisma.candidate.findMany({ where: { userId: user.id, archivedAt: null }, include: { apartment: true } }),
    prisma.conversation.findMany({ where: { userId: user.id, candidateId: null, needsReview: true }, include: { messages: { orderBy: { sentAt: "desc" }, take: 1 } } }),
    listNotifications(user.id, 20),
    prisma.ingestionRun.findMany({ where: { userId: user.id }, orderBy: { startedAt: "desc" }, take: 8 }),
  ]);
  const candOpts = candidates.map((c) => ({ id: c.id, label: c.apartment.address }));
  const order = ["mock_whatsapp", "mac_whatsapp", "circles", "mock_gmail", "make", "gmail"];
  const ownerId = await siteOwnerId();
  const listingsConn = connections.find((c) => c.provider === "listings");
  const listingsHealth = parseJson<{ lastReportAt?: string; sheet?: SheetSyncStatus }>(listingsConn?.health ?? null, {});
  const sheetRef = parseJson<SheetRef | null>(listingsConn?.lastSyncCursor ?? null, null);
  const sheetOk = Boolean(sheetRef?.sheetId && listingsHealth.sheet && !listingsHealth.sheet.error);
  const sorted = connections.filter((c) => c.provider !== "listings").sort((a, b) => order.indexOf(a.provider) - order.indexOf(b.provider));

  // Connections that work in this account stay in view; the rest, and the demo ones once a real one is used, are folded away.
  const used = (c: (typeof sorted)[number]) => Boolean(c.secretRef || c.lastSyncedAt || c.allowlist.length);
  const realInUse = sorted.some((c) => !c.provider.startsWith("mock") && used(c));
  const inUse = sorted.filter((c) => (c.provider.startsWith("mock") ? !realInUse : used(c)));
  const more = sorted.filter((c) => !inUse.includes(c));

  const connectionCard = (c: (typeof sorted)[number]) => {
    const meta = PROVIDER_META[c.provider];
    const isMock = c.provider.startsWith("mock");
    const health = parseJson<{ chats?: { externalChatId: string; title: string; access?: string }[]; note?: string; lastReportAt?: string }>(c.health, {});
    const isPush = c.provider === "mac_whatsapp" || c.provider === "make";
    const reportAgeMs = ageMs(health.lastReportAt);
    const gmailConfigured = GmailProvider.isConfigured();
    const canSync = isMock || (c.provider === "circles" && Boolean(c.secretRef || process.env.CIRCLES_API_KEY)) || (c.provider === "gmail" && gmailConfigured && Boolean(c.secretRef));
    const state = isPush
      ? (!c.secretRef ? "disconnected" : reportAgeMs == null ? "needs_setup" : c.provider === "make" || reportAgeMs < 5 * 60_000 ? "connected" : "offline")
      : c.provider === "gmail" && !gmailConfigured ? "needs_setup" : c.provider === "circles" && !c.secretRef && !process.env.CIRCLES_API_KEY ? "disconnected" : c.state;
    return (
      <Card key={c.id} className="fade-up">
        <CardHeader icon={meta.icon} title={<span className="flex flex-wrap items-center gap-2">{meta.title} <ModeBadge state={state} /></span>} subtitle={meta.desc} action={isMock || c.secretRef ? <DisconnectButton connectionId={c.id} isMock={isMock} /> : undefined} />
        <CardBody className="space-y-4">
          {c.lastError && <p className="rounded-xl bg-red-50 border border-red-100 px-3 py-2 text-sm text-red-700">{c.lastError}</p>}
          {c.provider === "circles" && (
            <div className="space-y-2 text-sm">
              <CirclesKeyForm hasKey={Boolean(c.secretRef)} />
              <details className="text-xs text-ink-500">
                <summary className="cursor-pointer text-forest-700">הוראות חיבור (5 צעדים)</summary>
                <ol className="list-decimal pr-5 mt-1 space-y-1">
                  <li>פתחו חשבון ב-Circles וקשרו את מספר הוואטסאפ שלכם (כמו WhatsApp Web, מכשיר מקושר).</li>
                  <li>בעמוד <b>Chats</b> ב-Circles: הגדירו את השיחות עם בעלי הדירות כ-<b>read only</b> והסתירו (hide) את כל השאר. ברירת המחדל של Circles היא קריאה ושליחה — שנו אותה לפני החיבור.</li>
                  <li>בעמוד <b>Agents</b> לחצו <b>New token</b> והעתיקו את המפתח (מוצג פעם אחת).</li>
                  <li>הדביקו את המפתח כאן. הוא נשמר מוצפן בשרת ונבדק מול <span className="ltr">GET /api/v1/agent/allowed_chats</span>.</li>
                  <li>טענו את רשימת השיחות ואשרו רק את אלה שרלוונטיות. הסנכרון הוא בתשאול (polling) — ל-Circles אין webhooks מתועדים.</li>
                </ol>
              </details>
            </div>
          )}
          {isPush && <AgentKeyPanel provider={c.provider === "make" ? "make" : "mac_whatsapp"} hasKey={Boolean(c.secretRef)} lastReportAt={health.lastReportAt ?? null} agentNote={health.note ?? null} />}
          {c.provider === "gmail" && (
            <div className="text-sm text-ink-700 rounded-xl bg-ivory-100 p-3 space-y-1">
              <p>{gmailConfigured ? "פרטי לקוח OAuth מוגדרים. השלמת ההתחברות דורשת אישור Google בחלון נפרד (זרימת OAuth מתועדת ב-docs/INTEGRATIONS.md)." : "דורש הגדרה: יש להגדיר GOOGLE_CLIENT_ID ו-GOOGLE_CLIENT_SECRET בקובץ .env (Google Cloud Console → OAuth client, scope gmail.readonly)."}</p>
              <p className="text-xs text-ink-500">עד אז, השתמשו בחיבור הדמו של Gmail. זיהוי מיילים חדשים: תשאול מתוזמן לפי כתובות מאושרות; חלופת push (users.watch + Pub/Sub) מתועדת.</p>
            </div>
          )}
          <div>
            <p className="text-sm font-medium mb-2 flex items-center gap-1.5"><ShieldCheck size={15} className="text-forest-700" /> שיחות מאושרות לקריאה ({c.allowlist.filter((a) => a.enabled).length})</p>
            <AllowlistEditor connectionId={c.id} items={c.allowlist.map((a) => ({ id: a.id, externalChatId: a.externalChatId, label: a.label, enabled: a.enabled, candidateId: a.candidateId }))} candidates={candOpts} discovered={health.chats ?? []} canRefresh={!isPush} />
          </div>
          {!isPush && <SyncControls connectionId={c.id} isMock={isMock} canSync={canSync} lastSyncedAt={c.lastSyncedAt?.toISOString() ?? null} />}
        </CardBody>
      </Card>
    );
  };

  return (
    <div className="space-y-6">
      <PageHeader title="הגדרות וחיבורים" subtitle="חיבורים לספקי הודעות, הרשאות לכל שיחה, והתראות" icon={<Settings size={26} />} />

      <Card className="fade-up">
        <CardHeader icon={<ShieldCheck size={20} />} title="איך זה עובד — פרטיות והרשאות" />
        <CardBody className="text-sm text-ink-700 grid grid-cols-1 gap-2 md:grid-cols-2">
          <p>• <b>הסכמה לכל שיחה בנפרד:</b> המערכת קוראת רק שיחות/כתובות שסימנתם במפורש. מספר טלפון של בעל דירה אינו הרשאה לקרוא את השיחה איתו.</p>
          <p>• <b>קריאה בלבד:</b> בגרסה זו המערכת לעולם לא שולחת הודעות — גם אם הספק מאפשר זאת.</p>
          <p>• <b>סודות בצד השרת:</b> מפתחות API ואסימוני OAuth נשמרים מוצפנים בשרת ואינם נשלחים לדפדפן.</p>
          <p>• <b>מה מתעדכן לבד ומה מחכה לכם:</b> הדירה מתקדמת שלב לבד רק כשה-AI בטוח ב-75% ומעלה, והשינוי נרשם בהיסטוריה. דחייה של דירה, חזרה לשלב קודם, סתירה במחיר או במועד וביטחון נמוך ממתינים לאישורכם עם ההודעה המקורית.</p>
          <p>• <b>ניתוק ומחיקה:</b> אפשר לנתק כל חיבור ולמחוק את ההודעות שיובאו ממנו.</p>
          <p>• <b>מצב AI:</b> {aiMode() === "live" ? <Badge tone="green"><Sparkles size={11} /> חי — {aiModel()}</Badge> : <Badge tone="amber" className="whitespace-normal"><FlaskConical size={11} /> דמו: לא הוגדר מפתח למודל, והתשובות מגיעות מהקלטות קבועות</Badge>}</p>
        </CardBody>
      </Card>

      <Card id="account" className="fade-up">
        <CardHeader icon={<KeyRound size={20} />} title="החשבון שלי" subtitle="כתובת המייל וסיסמת הכניסה לאתר" />
        <CardBody><AccountPanel email={user.email} passwordMin={PASSWORD_MIN} /></CardBody>
      </Card>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {inUse.map(connectionCard)}

        <Card className="fade-up">
          <CardHeader icon={<Search size={20} />} title={<span className="flex flex-wrap items-center gap-2">איתור דירות (תהליך 1) <ModeBadge state={sheetOk || (listingsConn?.secretRef && listingsHealth.lastReportAt) ? "connected" : listingsConn?.secretRef || sheetRef?.sheetId ? "needs_setup" : "disconnected"} /></span>} subtitle="הדירות מגיעות מתהליך האיתור בשתי דרכים: קריאה שוטפת של גיליון המאגר, או שליחה ישירה מהתרחיש ב-Make. המודעות מופיעות תחת «דירות חדשות» בעמוד הדירות, וכרטיס נוצר רק כשאתם בוחרים להוסיף דירה למעקב." />
          <CardBody className="space-y-4"><ListingsKeyPanel hasKey={Boolean(listingsConn?.secretRef)} lastReportAt={listingsHealth.lastReportAt ?? null} /><ListingsSheetPanel sheetUrl={sheetRef?.sheetId ? sheetViewUrl(sheetRef) : null} status={listingsHealth.sheet ?? null} feedsAll={ownerId === user.id} /></CardBody>
        </Card>
      </div>

      <details className="card fade-up group">
        <summary className="cursor-pointer list-none px-5 py-4 text-sm font-semibold text-ink-900 flex items-center gap-2">
          <ChevronDown size={16} className="transition-transform group-open:rotate-180" /> חיבורים נוספים <span className="ltr font-normal text-ink-500">({more.length + 1})</span>
          <span className="font-normal text-ink-500">חיבורים שלא הופעלו בחשבון הזה{more.some((c) => c.provider.startsWith("mock")) ? ", וחיבורי דמו שקוראים קבצי דוגמה" : ""}</span>
        </summary>
        <div className="grid grid-cols-1 gap-6 px-5 pb-5 lg:grid-cols-2">
          {more.map(connectionCard)}
          <Card className="fade-up">
            <CardHeader icon={<Bot size={20} />} title={<span className="flex flex-wrap items-center gap-2">Instinct (עוזר וואטסאפ) <ModeBadge state="unsupported" /></span>} subtitle="סנכרון CRM אוטומטי דרך Instinct אינו נתמך" />
            <CardBody className="text-sm text-ink-700 space-y-2">
              <p>{INSTINCT_STATUS.reasonHe}</p>
              <p className="text-xs text-ink-500">נבדק ב-{INSTINCT_STATUS.checkedAt} מול: {INSTINCT_STATUS.sources.map((s) => <a key={s} href={s} target="_blank" rel="noreferrer" className="ltr text-forest-700 block">{s}</a>)}</p>
            </CardBody>
          </Card>
        </div>
      </details>

      <Card id="review" className="fade-up">
        <CardHeader icon={<Link2 size={20} />} title="שיחות שממתינות לשיוך" subtitle="הודעות שנקלטו אך לא ניתן היה לשייך בוודאות לדירה. שום דירה לא עודכנה בעקבותיהן." />
        <CardBody><ReviewQueue conversations={review.map((r) => ({ id: r.id, title: r.title, provider: r.provider, counterpart: r.counterpartPhone ?? r.counterpartEmail, lastBody: r.messages[0]?.body ?? null, lastAt: r.messages[0]?.sentAt.toISOString() ?? null }))} candidates={candOpts} /></CardBody>
      </Card>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card id="notifications" className="fade-up">
          <CardHeader icon={<Bell size={20} />} title="התראות" action={<MarkReadButton />} />
          <CardBody>
            {notifications.length === 0 ? <p className="text-sm text-ink-500">אין התראות</p> : (
              <ul className="divide-y divide-ivory-200">
                {notifications.map((n) => (
                  <li key={n.id} className="py-2 text-sm flex gap-2">
                    <span className={`mt-2 h-2 w-2 shrink-0 rounded-full ${n.readAt || n.handled ? "bg-ivory-300" : "bg-amber-500"}`} />
                    <div className="min-w-0"><p className="font-medium">{n.title}</p>{n.body && <p className="text-xs text-ink-500">{readableDates(linkReasonHe(n.body))}</p>}<p className="text-xs text-ink-300">{relativeHe(n.createdAt)}</p></div>
                    {n.href && <a href={n.href} className="mr-auto text-xs text-forest-700 self-center">פתיחה</a>}
                  </li>
                ))}
              </ul>
            )}
          </CardBody>
        </Card>
        <Card className="fade-up">
          <CardHeader icon={<Activity size={20} />} title="ריצות קליטה אחרונות" subtitle="כל ריצה נרשמת עם מונים, זמן ושגיאות" />
          <CardBody>
            {runs.length === 0 ? <p className="text-sm text-ink-500">עדיין לא בוצעו ריצות</p> : (
              <div className="scroll-thin overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="text-ink-500"><tr><th className="text-right py-1 font-medium">זמן</th><th className="text-right font-medium">ספק</th><th className="text-right font-medium">מצב</th><th className="text-right font-medium">קלט</th><th className="text-right font-medium">נקלטו</th><th className="text-right font-medium">דולגו</th><th className="text-right font-medium">שגיאות</th><th className="text-right font-medium">משך</th></tr></thead>
                <tbody className="divide-y divide-ivory-200">
                  {runs.map((r) => <tr key={r.id}><td className="py-1.5">{fmtDate(r.startedAt)}</td><td>{providerLabelHe(r.provider)}</td><td><Badge tone={r.mode === "live" ? "green" : "amber"}>{r.mode === "live" ? "חי" : "דמו"}</Badge></td><td>{r.inputCount}</td><td>{r.outputCount}</td><td>{r.skippedCount}</td><td>{parseJson<unknown[]>(r.failures, []).length}</td><td>{r.latencyMs != null ? durationHe(r.latencyMs) : "—"}</td></tr>)}
                </tbody>
              </table>
              </div>
            )}
          </CardBody>
        </Card>
      </div>
    </div>
  );
}
