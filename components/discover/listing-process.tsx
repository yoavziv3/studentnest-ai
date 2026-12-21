"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, Bell, CheckCircle2, ClipboardPaste, Copy, Loader2, Target } from "lucide-react";
import { processListingTextAction, savePreferencesAction } from "@/lib/actions";
import { Button, Card, CardBody, CardHeader, Input } from "@/components/ui";
import { MATCH_POINTS, DEFAULT_ALERT_THRESHOLD, type Preferences } from "@/lib/listings/match";

type Outcome = Awaited<ReturnType<typeof processListingTextAction>>;

const FIELD_HE: Record<string, string> = {
  address: "כתובת", city: "עיר", monthly_rent: "שכר דירה", rooms: "חדרים", size_sqm: "מ״ר", floor: "קומה", furnished: "ריהוט",
  pets_allowed: "בעלי חיים", shelter_available: "ממ״ד/מקלט", brokerage_fee: "תיווך", available_from: "כניסה",
  distance_to_university_minutes: "דקות לאוניברסיטה", contact_name: "איש קשר", contact_phone: "טלפון", source_url: "קישור",
};
const show = (v: unknown) => (v === true ? "כן" : v === false ? "לא" : v == null || v === "" ? "—" : Array.isArray(v) ? v.join(", ") || "—" : String(v));

/** Process 1: the student's search preferences (used by the score in code) and the alert threshold. */
export function PreferencesPanel({ prefs }: { prefs: Preferences | null }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);
  const [v, setV] = useState({
    maxRent: String(prefs?.maxRent ?? ""), desiredRooms: String(prefs?.desiredRooms ?? ""), maxDistanceMinutes: String(prefs?.maxDistanceMinutes ?? ""),
    alertThreshold: String(prefs?.alertThreshold ?? DEFAULT_ALERT_THRESHOLD), alertEmail: prefs?.alertEmail ?? "",
  });
  const set = (k: keyof typeof v) => (e: React.ChangeEvent<HTMLInputElement>) => setV((p) => ({ ...p, [k]: e.target.value }));
  return (
    <Card className="fade-up">
      <CardHeader icon={<Target size={20} />} title="מה אני מחפש" subtitle={`ציון ההתאמה מחושב בקוד: ${MATCH_POINTS.budget} נק׳ בתקציב, ${MATCH_POINTS.rooms} למספר החדרים, ${MATCH_POINTS.distance} למרחק. נתון שלא מופיע במודעה לא מקבל נקודות.`} />
      <CardBody className="space-y-3">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <label className="text-sm text-ink-700">שכר דירה מקסימלי (₪)<Input className="ltr mt-1" inputMode="numeric" value={v.maxRent} onChange={set("maxRent")} placeholder="2500" /></label>
          <label className="text-sm text-ink-700">לפחות חדרים<Input className="ltr mt-1" inputMode="decimal" value={v.desiredRooms} onChange={set("desiredRooms")} placeholder="3" /></label>
          <label className="text-sm text-ink-700">עד דקות לאוניברסיטה<Input className="ltr mt-1" inputMode="numeric" value={v.maxDistanceMinutes} onChange={set("maxDistanceMinutes")} placeholder="15" /></label>
          <label className="text-sm text-ink-700">התראה מציון<Input className="ltr mt-1" inputMode="numeric" value={v.alertThreshold} onChange={set("alertThreshold")} /></label>
          <label className="col-span-2 text-sm text-ink-700">מייל להתראות (רשות)<Input className="ltr mt-1" type="email" value={v.alertEmail} onChange={set("alertEmail")} placeholder="name@example.com" /></label>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Button size="sm" disabled={pending} onClick={() => start(async () => {
            const r = await savePreferencesAction(v);
            setMsg("error" in r && r.error ? r.error : `נשמר. ${"rescored" in r ? r.rescored : 0} מודעות קיבלו ציון מחדש.`);
            router.refresh();
          })}>{pending && <Loader2 size={14} className="animate-spin" />} שמירה</Button>
          {msg && <p className="text-xs text-ink-700">{msg}</p>}
        </div>
        <p className="flex items-center gap-1.5 text-xs text-ink-500"><Bell size={13} /> מודעה חדשה שמגיעה לציון ההתראה מופיעה בפעמון, ונשלחת גם במייל אם הוגדר שירות מייל באתר.</p>
      </CardBody>
    </Card>
  );
}

/** Process 1 trigger in the site: paste a listing; the server extracts, checks, dedupes, stores, scores and alerts. */
export function ListingTextIntake() {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [text, setText] = useState("");
  const [url, setUrl] = useState("");
  const [r, setR] = useState<Outcome | null>(null);
  return (
    <Card className="fade-up">
      <CardHeader icon={<ClipboardPaste size={20} />} title="הוספת מודעה מטקסט" subtitle="מדביקים מודעה מקבוצת פייסבוק, מיד2 או וואטסאפ. ה-AI מחלץ רק מה שכתוב, והקוד מוחק כל נתון שלא מופיע בטקסט." />
      <CardBody className="space-y-3">
        <textarea value={text} onChange={(e) => setText(e.target.value)} rows={5} maxLength={6000} placeholder="להשכרה ברח׳ … 3 חדרים, 2,400 ₪, כניסה מיידית, 050-…"
          className="w-full rounded-xl border border-ivory-300 bg-white px-3 py-2 text-sm text-ink-900 focus:border-forest-400 focus:outline-none" aria-label="טקסט המודעה" />
        <div className="flex flex-wrap items-center gap-2">
          <Input className="ltr min-w-[14rem] flex-1" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="קישור למודעה (רשות)" aria-label="קישור למודעה" />
          <Button size="sm" disabled={pending || text.trim().length < 20} onClick={() => start(async () => {
            setR(null);
            const out = await processListingTextAction({ text, sourceUrl: url });
            setR(out);
            if (out.status === "created") { setText(""); setUrl(""); }
            router.refresh();
          })}>{pending ? <><Loader2 size={14} className="animate-spin" /> מנתח…</> : "ניתוח והוספה"}</Button>
        </div>
        {r && <OutcomeView r={r} />}
      </CardBody>
    </Card>
  );
}

function OutcomeView({ r }: { r: Outcome }) {
  if (r.status === "error") return <p className="flex items-center gap-2 rounded-xl border border-red-100 bg-red-50 px-3 py-2 text-sm text-red-700"><AlertTriangle size={15} /> {r.error}</p>;
  const head =
    r.status === "created" ? <p className="flex items-center gap-2 text-sm font-semibold text-forest-800"><CheckCircle2 size={16} /> המודעה נוספה{r.score != null ? ` · ציון התאמה ${r.score}/100` : " · אין העדפות חיפוש, לא חושב ציון"}{r.alert ? " · נשלחה התראה" : ""}</p>
    : r.status === "duplicate" ? <p className="flex items-center gap-2 text-sm font-semibold text-ink-900"><Copy size={16} /> המודעה כבר קיימת במאגר (אותה כתובת ואותו טלפון), לא נשמרה שוב.</p>
    : <p className="flex items-center gap-2 text-sm font-semibold text-amber-800"><AlertTriangle size={16} /> המודעה לא נשמרה: חסר {r.missing.join(", ")}.</p>;
  const l = r.listing;
  const rows: [string, unknown][] = [["כתובת", l.address], ["עיר", l.city], ["שכר דירה", l.monthly_rent], ["חדרים", l.rooms], ["מ״ר", l.size_sqm], ["קומה", l.floor], ["כניסה", l.available_from], ["דקות לאוניברסיטה", l.distance_to_university_minutes], ["ריהוט", l.furnished], ["ממ״ד/מקלט", l.shelter_available], ["תיווך", l.brokerage_fee], ["טלפון", l.contact_phone], ["איש קשר", l.contact_name], ["מאפיינים", l.features]];
  return (
    <div className="space-y-2 rounded-xl border border-ivory-300 bg-ivory-50 p-3">
      {head}
      <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs sm:grid-cols-3">
        {rows.map(([k, v]) => <div key={k} className="flex gap-1"><dt className="text-ink-500">{k}:</dt><dd className="font-medium text-ink-900">{show(v)}</dd></div>)}
      </dl>
      {r.corrections.length > 0 && (
        <div className="text-xs text-amber-800">
          <p className="font-semibold">נתונים שה-AI החזיר והקוד מחק כי אינם בטקסט:</p>
          <ul className="list-inside list-disc">{r.corrections.map((c) => <li key={c.field}>{FIELD_HE[c.field] ?? c.field} ({show(c.value)}): {c.reason}</li>)}</ul>
        </div>
      )}
    </div>
  );
}
