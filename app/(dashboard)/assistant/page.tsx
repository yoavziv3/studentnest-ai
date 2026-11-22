import type { ReactNode } from "react";
import {
  Sparkles,
  MessageSquare,
  Send,
  Paperclip,
  ShieldCheck,
  UserCheck,
  CalendarClock,
  FileSearch,
  Languages,
  BellRing,
  Bot,
  User,
  Search,
  Check,
  Pencil,
  Phone,
} from "lucide-react";
import { PageHeader, ComingSoonBanner } from "@/components/layout/page-header";
import { ComingSoon } from "@/components/layout/mode-badge";
import { Card, CardHeader, CardBody, Badge, Input, Button } from "@/components/ui";

/* ------------------------------------------------------------------ */
/* Demo data — illustrative only                                        */
/* ------------------------------------------------------------------ */

type Conversation = {
  id: number;
  landlord: string;
  apartment: string;
  last: string;
  time: string;
  unread?: number;
  active?: boolean;
};

const CONVERSATIONS: Conversation[] = [
  { id: 1, landlord: "יצחק רגר", apartment: "רגר 12 · 2 חדרים", last: "טיוטת תשובה ממתינה לאישורך", time: "16:07", unread: 1, active: true },
  { id: 2, landlord: "מיכל לוי", apartment: "המצודה 7 · 3 חדרים", last: "סיור נקבע ליום ג׳ בשעה 17:00", time: "אתמול" },
  { id: 3, landlord: "דוד כהן", apartment: "שדרות טוביהו 18 · 2.5 חדרים", last: "ביקשנו הבהרה לגבי גובה הפיקדון", time: "יום א׳" },
];

type Bubble = {
  from: "student" | "assistant" | "landlord";
  text: string;
  time: string;
  draft?: boolean;
};

const BUBBLES: Bubble[] = [
  { from: "landlord", text: "שלום, הדירה ברגר 12 עדיין פנויה. אפשר לקבוע סיור השבוע?", time: "15:42" },
  { from: "student", text: "מעולה! אני פנוי ביום ג׳ או ד׳ אחר הצהריים. אפשר לשאול גם מה גובה הפיקדון?", time: "15:50" },
  {
    from: "assistant",
    text: "הכנתי טיוטת תשובה לבעל הדירה: ״היי יצחק, תודה! יום ג׳ בשעה 17:00 מתאים לי מאוד. אשמח לדעת מראש מה גובה הפיקדון ואילו תשלומים נוספים יש (ועד בית, ארנונה). תודה רבה!״ — לשלוח?",
    time: "16:07",
    draft: true,
  },
];

const CAPABILITIES: { icon: ReactNode; title: string; body: string }[] = [
  { icon: <Pencil size={18} />, title: "ניסוח הודעות לבעלי דירות", body: "טיוטה מנומסת ומדויקת בעברית, לפי ההקשר של השיחה." },
  { icon: <CalendarClock size={18} />, title: "תיאום סיורים", body: "הצעת מועדים לפי היומן שלכם, ממתינה לאישור לפני שליחה." },
  { icon: <FileSearch size={18} />, title: "שאלות הבהרה חכמות", body: "זיהוי מה חסר (פיקדון, ועד בית, תקופת שכירות) והצעת שאלות." },
  { icon: <Languages size={18} />, title: "תרגום ותמצות", body: "תמצות שיחות ארוכות ותרגום הודעות בין עברית לאנגלית." },
  { icon: <BellRing size={18} />, title: "תזכורות מעקב", body: "התראה כשבעל דירה לא ענה, עם טיוטת תזכורת מוכנה." },
];

/* ------------------------------------------------------------------ */
/* Helpers                                                              */
/* ------------------------------------------------------------------ */

function Avatar({ name, tone = "green" }: { name: string; tone?: "green" | "sage" }) {
  const initials = name.split(" ").map((p) => p[0]).slice(0, 2).join("");
  const cls = tone === "green" ? "bg-forest-100 text-forest-800" : "bg-sage-200 text-sage-700";
  return <span className={"grid h-10 w-10 shrink-0 place-items-center rounded-full text-sm font-semibold " + cls}>{initials}</span>;
}

function ConversationRow({ c }: { c: Conversation }) {
  return (
    <button
      type="button"
      disabled
      aria-disabled="true"
      className={
        "flex w-full cursor-not-allowed items-start gap-3 rounded-xl px-3 py-3 text-right transition-colors " +
        (c.active ? "bg-forest-50 ring-1 ring-forest-200" : "hover:bg-ivory-50")
      }
    >
      <Avatar name={c.landlord} tone={c.active ? "green" : "sage"} />
      <span className="min-w-0 flex-1">
        <span className="flex items-center justify-between gap-2">
          <span className="truncate font-semibold text-ink-900">{c.landlord}</span>
          <span className="shrink-0 text-xs text-ink-500">{c.time}</span>
        </span>
        <span className="block truncate text-xs text-ink-500">{c.apartment}</span>
        <span className="mt-1 flex items-center justify-between gap-2">
          <span className="truncate text-sm text-ink-700">{c.last}</span>
          {c.unread && <span className="grid h-5 min-w-5 place-items-center rounded-full bg-forest-700 px-1.5 text-[11px] font-bold text-white ltr">{c.unread}</span>}
        </span>
      </span>
    </button>
  );
}

function ChatBubble({ b }: { b: Bubble }) {
  const mine = b.from === "student";
  const isAssistant = b.from === "assistant";
  const wrapper = mine ? "flex-row-reverse" : "flex-row";
  const bubble = mine
    ? "bg-forest-800 text-white rounded-tl-2xl rounded-bl-2xl rounded-br-2xl"
    : isAssistant
      ? "bg-forest-50 border border-forest-200 text-ink-900 rounded-tr-2xl rounded-bl-2xl rounded-br-2xl"
      : "bg-white border border-ivory-300 text-ink-900 rounded-tr-2xl rounded-bl-2xl rounded-br-2xl";
  const icon = mine ? <User size={15} /> : isAssistant ? <Bot size={15} /> : <Phone size={15} />;
  const who = mine ? "אתם" : isAssistant ? "העוזר האישי" : "יצחק (בעל הדירה)";

  return (
    <div className={"flex items-end gap-2 " + wrapper}>
      <span className={"grid h-8 w-8 shrink-0 place-items-center rounded-full " + (isAssistant ? "bg-forest-700 text-white" : mine ? "bg-forest-100 text-forest-800" : "bg-sage-200 text-sage-700")}>
        {icon}
      </span>
      <div className={"max-w-[85%] sm:max-w-[70%] " + (mine ? "items-end" : "items-start")}>
        <div className={"mb-1 flex items-center gap-2 text-xs text-ink-500 " + (mine ? "justify-end" : "")}>
          <span>{who}</span>
          <span className="ltr">{b.time}</span>
          <Badge tone="neutral" className="text-[10px]">דוגמה</Badge>
        </div>
        <div className={"px-4 py-3 text-sm leading-relaxed shadow-card " + bubble}>
          {isAssistant && (
            <p className="mb-1.5 flex items-center gap-1 text-xs font-semibold text-forest-700">
              <Sparkles size={12} /> טיוטה — טרם נשלחה
            </p>
          )}
          <p>{b.text}</p>
          {b.draft && (
            <div className="mt-3 flex flex-wrap gap-2">
              <Button size="sm" disabled><Check size={14} /> אשר ושלח</Button>
              <Button size="sm" variant="secondary" disabled><Pencil size={14} /> ערוך טיוטה</Button>
              <ComingSoon className="self-center" />
            </div>
          )}
        </div>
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
        title="העוזר האישי"
        subtitle="סוכן AI שמנסח עבורכם הודעות לבעלי דירות — אתם מאשרים, הוא כותב."
        icon={<Sparkles size={26} />}
        actions={<Badge tone="amber"><ShieldCheck size={12} /> שום הודעה לא נשלחת אוטומטית</Badge>}
      />

      <ComingSoonBanner text="העוזר האישי מוצג כאן כתצוגה חזותית בלבד ויפותח על ידי חבר צוות אחר. העמוד אינו שולח הודעות, אינו מתחבר לוואטסאפ או למייל ואינו אוסף נתונים — כל השיחות והבועות הן דוגמאות להמחשה." />

      <div className="grid gap-5 lg:grid-cols-12">
        {/* Conversations sidebar — right in RTL */}
        <aside className="lg:col-span-3">
          <Card className="fade-up flex flex-col lg:h-[640px]">
            <CardHeader title="שיחות" subtitle="3 בעלי דירות לדוגמה" icon={<MessageSquare size={20} />} action={<ComingSoon />} />
            <CardBody className="flex flex-1 flex-col gap-3">
              <div className="relative">
                <Input disabled placeholder="חיפוש בשיחות…" className="pr-9" aria-label="חיפוש בשיחות (בקרוב)" />
                <Search size={15} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-ink-300" />
              </div>
              <div className="space-y-1">
                {CONVERSATIONS.map((c) => (
                  <ConversationRow key={c.id} c={c} />
                ))}
              </div>
              <p className="mt-auto pt-3 text-xs text-ink-500">השיחות יסונכרנו מהדירות שבמעקב ב-CRM לאחר השלמת המודול.</p>
            </CardBody>
          </Card>
        </aside>

        {/* Chat panel */}
        <section className="lg:col-span-6">
          <Card className="fade-up flex flex-col lg:h-[640px]">
            <div className="flex items-center justify-between gap-3 border-b border-ivory-300 px-5 py-4">
              <div className="flex items-center gap-3">
                <Avatar name="יצחק רגר" />
                <div>
                  <p className="font-semibold text-ink-900">יצחק רגר</p>
                  <p className="text-xs text-ink-500">רגר 12 · דירת 2 חדרים · ₪2,850 לחודש</p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Badge tone="green"><Sparkles size={12} /> התאמה 96%</Badge>
                <Badge tone="neutral">דוגמה</Badge>
              </div>
            </div>

            <div className="scroll-thin flex-1 space-y-5 overflow-y-auto bg-ivory-50 px-5 py-6">
              <p className="text-center text-xs text-ink-500">היום</p>
              {BUBBLES.map((b, i) => (
                <ChatBubble key={i} b={b} />
              ))}
            </div>

            <div className="border-t border-ivory-300 px-4 py-3">
              <div className="flex items-center gap-2">
                <button type="button" disabled aria-label="צרף קובץ (בקרוב)" className="grid h-10 w-10 shrink-0 cursor-not-allowed place-items-center rounded-xl text-ink-500 opacity-60">
                  <Paperclip size={18} />
                </button>
                <Input disabled placeholder="כתבו הודעה או בקשו מהעוזר לנסח…" aria-label="הודעה (בקרוב)" className="flex-1" />
                <Button disabled aria-label="שליחה (בקרוב)" className="shrink-0">
                  <Send size={16} className="-scale-x-100" />
                  <span className="hidden sm:inline">שליחה</span>
                </Button>
                <ComingSoon />
              </div>
              <p className="mt-2 flex items-center gap-1 text-xs text-ink-500">
                <ShieldCheck size={13} className="text-forest-600" />
                כל טיוטה מוצגת לאישורכם לפני שליחה. העוזר לעולם לא שולח הודעה בעצמו.
              </p>
            </div>
          </Card>
        </section>

        {/* Explanation + capabilities */}
        <aside className="space-y-5 lg:col-span-3">
          <Card className="fade-up border-forest-200 bg-forest-50">
            <CardHeader title="איך זה יעבוד?" icon={<UserCheck size={20} />} />
            <CardBody className="space-y-3 text-sm text-ink-700">
              <p>העוזר האישי יקרא את השיחה עם בעל הדירה ויציע <strong className="text-ink-900">טיוטת תשובה</strong> בלבד.</p>
              <ol className="list-decimal space-y-1.5 pr-5">
                <li>העוזר מנסח הצעה לפי ההקשר.</li>
                <li>אתם קוראים, עורכים או דוחים.</li>
                <li>רק לאחר אישור מפורש ההודעה נשלחת.</li>
              </ol>
              <p className="rounded-xl border border-forest-200 bg-white px-3 py-2 text-xs text-forest-900">
                <ShieldCheck size={13} className="ml-1 inline" />
                אף הודעה אינה נשלחת אוטומטית — לעולם. ה-AI מציע, המשתמש מאשר.
              </p>
            </CardBody>
          </Card>

          <Card className="fade-up">
            <CardHeader title="יכולות מתוכננות" icon={<Bot size={20} />} />
            <CardBody>
              <ul className="divide-y divide-ivory-200">
                {CAPABILITIES.map((c) => (
                  <li key={c.title} className="flex items-start gap-3 py-3 first:pt-0 last:pb-0">
                    <span className="mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-forest-100 text-forest-700">{c.icon}</span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="font-medium text-ink-900">{c.title}</p>
                        <ComingSoon />
                      </div>
                      <p className="mt-0.5 text-xs text-ink-500">{c.body}</p>
                    </div>
                  </li>
                ))}
              </ul>
            </CardBody>
          </Card>
        </aside>
      </div>
    </div>
  );
}
