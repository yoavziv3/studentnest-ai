import Link from "next/link";
import { CheckCheck, CircleSlash, ClipboardCheck, ListChecks, MessageSquareText, ShieldAlert, Sparkles } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { ActiveBanner, PageHeader, StatCard } from "@/components/layout/page-header";
import { DraftList } from "@/components/assistant/draft-list";
import { Badge, Card, CardBody, CardHeader, EmptyState } from "@/components/ui";
import { normalizePhone } from "@/lib/crm/phone";
import { groupOutreach, OUTREACH_REASON_HE, OUTREACH_STAGE_HE, type OutreachLead } from "@/lib/listings/outreach-view";
import { toLeadView } from "@/lib/listings/view";
import { relativeHe } from "@/lib/utils";

export const dynamic = "force-dynamic";

/** The order of process 2, as `prepareOutreach` runs it. */
const STEPS: { title: string; body: string; by: "קוד" | "AI" | "אתם" }[] = [
  { by: "קוד", title: "סף הציון", body: "רק מודעה חדשה עם ציון התאמה 80 ומעלה ממשיכה. ציון חסר או נמוך נעצר כאן ונרשם." },
  { by: "קוד", title: "כתובת כפולה", body: "אם כבר יש בחשבון מודעה או דירה באותה כתובת, לא נוצרת טיוטה והמודעה עוברת לבדיקה שלכם." },
  { by: "AI", title: "בחירת שאלות", body: "המודל בוחר עד שלוש שאלות מתוך רשימה סגורה, ורק על פרטים שחסרים במודעה. הוא לא כותב את ההודעה." },
  { by: "קוד", title: "בדיקת התשובה", body: "הקוד בודק את מבנה התשובה, שהשאלות מותרות ושאין כפילויות, ובודק שוב את הכתובת. תשובה לא תקינה נדחית." },
  { by: "קוד", title: "ניסוח הטיוטה", body: "הטיוטה נבנית מניסוחים קבועים של השאלות שנבחרו, כך שלא נכנס אליה טקסט חופשי של המודל." },
  { by: "אתם", title: "שליחה", body: "אתם עורכים את הנוסח אם צריך, שולחים בעצמכם ומסמנים כאן שהפנייה נשלחה. האתר אינו שולח הודעות." },
];

function StoppedRow({ l }: { l: OutreachLead }) {
  const s = l.outreach.status;
  return (
    <li className="py-2.5 text-sm">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="font-medium text-ink-900">{l.address}</span>
        {l.outreach.score != null && <Badge>ציון <span className="ltr">{l.outreach.score}</span></Badge>}
        <span className="text-ink-700">{s === "draft_saved" ? "הרשומה נשמרה בלי טקסט טיוטה." : OUTREACH_REASON_HE[s]}</span>
        <span className="mr-auto flex items-center gap-2 text-xs text-ink-500"><span>{s === "draft_saved" ? "רשומה חסרה" : OUTREACH_STAGE_HE[s]}</span><span>·</span><span>{relativeHe(l.outreach.at)}</span></span>
      </div>
      {l.description && (
        <details className="mt-1 text-xs text-ink-500">
          <summary className="cursor-pointer text-forest-700">המודעה המקורית</summary>
          <p className="mt-1 whitespace-pre-wrap break-words text-ink-700">{l.description}</p>
        </details>
      )}
    </li>
  );
}

export default async function Page() {
  const user = await requireUser();
  const rows = await prisma.listingLead.findMany({ where: { userId: user.id, details: { contains: '"outreach"' } }, orderBy: { createdAt: "desc" }, take: 300 });
  const { drafts, sent, held, below } = groupOutreach(rows.map(toLeadView));
  const toItems = (leads: OutreachLead[]) => leads.map((lead) => ({ lead, phone: normalizePhone(lead.contactPhone) }));
  const nothing = drafts.length + sent.length + held.length + below.length === 0;

  return (
    <div className="space-y-6">
      <PageHeader title="העוזר האישי" subtitle="טיוטות פנייה ראשונה לבעלי דירות. המודל בוחר מה לשאול, הקוד בודק ומנסח, ואתם שולחים." icon={<Sparkles size={26} />} />

      <ActiveBanner text="לכל מודעה חדשה עם ציון התאמה 80 ומעלה מוכנה כאן טיוטת פנייה ראשונה. האתר אינו שולח הודעות: אתם שולחים בעצמכם. המשך השיחה עם בעל הדירה מנוהל בכרטיס הדירה, בעמוד ״הדירות שלי״." />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="טיוטות שממתינות לשליחה" value={drafts.length} hint={drafts.length ? "קוראים, עורכים ושולחים" : "אין טיוטה שממתינה"} icon={<MessageSquareText size={22} />} tone="green" />
        <StatCard label="סומנו כנשלחו" value={sent.length} hint="הדירות האלה כבר במעקב" icon={<CheckCheck size={22} />} tone="violet" />
        <StatCard label="נעצרו לבדיקה שלכם" value={held.length} hint="הקוד לא אישר טיוטה" icon={<ShieldAlert size={22} />} tone="amber" />
        <StatCard label="מתחת לסף הציון" value={below.length} hint="ציון נמוך מ-80, בלי טיוטה" icon={<CircleSlash size={22} />} tone="blue" />
      </div>

      {nothing ? (
        <Card><CardBody className="pt-5">
          <EmptyState icon={<MessageSquareText size={28} />} title="עדיין אין טיוטות" body="טיוטה נוצרת כשמודעה חדשה מגיעה ומקבלת ציון התאמה 80 ומעלה. אפשר להדביק מודעה בעמוד חיפוש דירות."
            action={<Link prefetch={false} href="/discover" className="inline-flex h-10 items-center rounded-xl bg-forest-800 px-4 text-sm font-medium text-white hover:bg-forest-700">לחיפוש דירות</Link>} />
        </CardBody></Card>
      ) : (
        <>
          <Card className="fade-up">
            <CardHeader icon={<ClipboardCheck size={20} />} title={<span className="flex items-center gap-2">טיוטות פנייה <Badge tone="dark">{drafts.length}</Badge></span>} subtitle="קוראים, מעתיקים או פותחים בוואטסאפ, ושולחים. אפשר לשנות את הנוסח לפני השליחה." />
            <CardBody>
              {drafts.length > 0 ? <DraftList items={toItems(drafts)} /> : <p className="text-sm text-ink-700">{sent.length > 0 ? "אין טיוטה שממתינה: כל הטיוטות שהוכנו סומנו כנשלחו." : "אין כרגע טיוטה מוכנה. המודעות שהגיעו נעצרו באחת הבדיקות שלמטה."}</p>}
            </CardBody>
          </Card>

          {sent.length > 0 && (
            <Card className="fade-up">
              <CardHeader icon={<CheckCheck size={20} />} title={<span className="flex items-center gap-2">פניות שנשלחו <Badge tone="blue">{sent.length}</Badge></span>} subtitle="פניות שסימנתם כנשלחו. ההמשך מתנהל בכרטיס הדירה, בעמוד הדירות שלי." />
              <CardBody><DraftList items={toItems(sent)} /></CardBody>
            </Card>
          )}

          {held.length > 0 && (
            <Card className="fade-up">
              <CardHeader icon={<ShieldAlert size={20} />} title={<span className="flex items-center gap-2">נעצרו בבדיקת הקוד <Badge tone="amber">{held.length}</Badge></span>} subtitle="למודעות האלה הציון היה מספיק, אבל הקוד לא אישר טיוטה. כדאי לקרוא את המודעה ולהחליט." />
              <CardBody><ul className="divide-y divide-ivory-300">{held.map((l) => <StoppedRow key={l.id} l={l} />)}</ul></CardBody>
            </Card>
          )}

          {below.length > 0 && (
            <Card className="fade-up">
              <CardBody className="pt-5">
                <details>
                  <summary className="cursor-pointer text-sm font-semibold text-ink-900">מודעות מתחת לסף הציון <span className="ltr font-normal text-ink-500">({below.length})</span></summary>
                  <p className="mt-2 text-xs text-ink-500">למודעות האלה לא מוכנה טיוטה, והמודל לא נקרא עבורן. הציון נקבע לפי ההעדפות בעמוד חיפוש דירות, בזמן שהמודעה הגיעה.</p>
                  <ul className="mt-1 divide-y divide-ivory-300">{below.map((l) => <StoppedRow key={l.id} l={l} />)}</ul>
                </details>
              </CardBody>
            </Card>
          )}
        </>
      )}

      <Card className="fade-up">
        <CardHeader icon={<ListChecks size={20} />} title="איך נוצרת טיוטה" subtitle="שש תחנות. רק באחת מהן מעורב מודל, וכל השאר הן כללים קבועים בקוד או החלטה שלכם." />
        <CardBody>
          <ol className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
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
        </CardBody>
      </Card>
    </div>
  );
}
