"use client";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertTriangle, BedDouble, Bell, Building2, Check, DoorOpen, ExternalLink, Footprints, Home, Loader2, MapPin, Phone, PhoneOff, Plus, RotateCcw, Ruler, Search, SlidersHorizontal, Users, X } from "lucide-react";
import { addLeadAction, dismissLeadAction, geocodePendingAction, restoreLeadAction, savePreferencesAction } from "@/lib/actions";
import { ListingMap } from "@/components/discover/listing-map";
import { OutreachNote } from "@/components/crm/outreach-note";
import { MobileFold } from "@/components/layout/mobile-fold";
import { ComingSoon } from "@/components/layout/mode-badge";
import { Badge, Button, Card, CardBody, CardHeader, Input, Select } from "@/components/ui";
import { RangeSlider } from "@/components/ui/range-slider";
import { DEFAULT_ALERT_THRESHOLD, MATCH_POINTS, type Preferences } from "@/lib/listings/match";
import { DISTANCE_SCALE, EMPTY_FILTER, filterFromPreferences, filterLeads, preferencesFromFilter, RENT_SCALE, ROOMS_SCALE, THRESHOLD_SCALE, WALK_MINUTES_PER_KM, walkMinutes, type LeadFilter, type LeadView } from "@/lib/listings/view";
import { cn, relativeHe } from "@/lib/utils";

function FilterGroup({ title, children, soon, points }: { title: string; children: React.ReactNode; soon?: boolean; points?: number }) {
  return (
    <div>
      <p className="mb-2 flex items-center gap-2 text-sm font-semibold text-ink-900">{title}{soon && <ComingSoon />}{points != null && <span className="mr-auto rounded-full bg-forest-100 px-2 py-0.5 text-[11px] font-medium text-forest-800" title="הנקודות שהתנאי הזה נותן בציון ההתאמה"><span className="ltr">{points}</span> נק׳ בציון</span>}</p>
      {children}
    </div>
  );
}

const shekel = (v: number) => `₪${v.toLocaleString("he-IL")}`;

function Check2({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex cursor-pointer items-center gap-3 py-1.5 text-sm text-ink-700">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="h-4 w-4 rounded border-ivory-300 accent-forest-700" />
      <span>{label}</span>
    </label>
  );
}

function ListingCard({ l, busy, selected, onAdd, onDismiss, onRestore }: { l: LeadView; busy: boolean; selected: boolean; onAdd: () => void; onDismiss: () => void; onRestore: () => void }) {
  return (
    <article id={`lead-${l.id}`} className={cn("card fade-up scroll-mt-28 p-4", l.state === "dismissed" && "opacity-60", selected && "ring-2 ring-forest-400")}>
      <div className="flex flex-wrap items-center gap-2">
        {l.shared && <Badge tone="neutral">מהמאגר המשותף</Badge>}
        {l.source && <Badge tone="neutral">{l.source}</Badge>}
        {l.state === "added" && <Badge tone="green"><Check size={12} /> במעקב</Badge>}
        {l.state === "dismissed" && <Badge tone="neutral">סומנה כלא רלוונטית</Badge>}
        {l.matchScore != null && <Badge tone={l.matchScore >= 80 ? "green" : "neutral"}><span title={l.matchDetail ? `תקציב ${l.matchDetail.budget} · חדרים ${l.matchDetail.rooms} · מרחק ${l.matchDetail.distance}` : undefined}>התאמה <span className="ltr">{l.matchScore}</span>/100</span></Badge>}
        <span className="mr-auto text-[11px] text-ink-500">{relativeHe(l.createdAt)}</span>
      </div>
      <h3 className="mt-2 break-words text-base font-semibold text-ink-900">{l.address}</h3>
      {l.city && <p className="flex items-center gap-1 text-sm text-ink-500"><MapPin size={13} className="shrink-0" /> {l.city}</p>}
      <div className="mt-2 flex flex-wrap gap-1.5 text-xs text-ink-700">
        {l.roomCount != null && <span className="inline-flex items-center gap-1 rounded-lg bg-ivory-100 px-2 py-1"><BedDouble size={13} /> <span className="ltr">{l.roomCount}</span> חד׳</span>}
        {l.sqm != null && <span className="inline-flex items-center gap-1 rounded-lg bg-ivory-100 px-2 py-1"><Ruler size={13} /> <span className="ltr">{l.sqm}</span> מ״ר</span>}
        {l.distanceKm != null && <span className="inline-flex items-center gap-1 rounded-lg bg-ivory-100 px-2 py-1"><Footprints size={13} /> {`כ-${l.distanceKm} ק״מ מהאוניברסיטה`}</span>}
        {l.tags.map((t) => <span key={t} className="rounded-lg bg-ivory-100 px-2 py-1">{t}</span>)}
      </div>
      {(l.contactName || l.contactPhone) && (
        <p className="mt-2 flex items-center gap-1.5 text-xs text-ink-700">
          {l.contactPhone && l.phoneRecognized ? <Phone size={13} /> : <PhoneOff size={13} className="text-amber-700" />}
          {l.contactName ?? "איש קשר"} {l.contactPhone ? <span className="ltr">{l.contactPhone}</span> : <span className="text-amber-800">· אין טלפון במודעה</span>}
        </p>
      )}
      {l.description && (
        <details className="mt-2 text-xs text-ink-500">
          <summary className="cursor-pointer text-forest-700">המודעה המקורית</summary>
          <p className="mt-1 whitespace-pre-wrap break-words text-ink-700">{l.description}</p>
        </details>
      )}
      <OutreachNote outreach={l.outreach} />
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <p className="ml-auto flex items-baseline gap-1">
          <span className="text-xl font-bold text-forest-800 ltr">{l.monthlyRent != null ? `₪${l.monthlyRent.toLocaleString("he-IL")}` : "—"}</span>
          <span className="text-xs text-ink-500">/ חודש</span>
        </p>
        {l.sourceUrl && <a href={l.sourceUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs text-forest-700 hover:underline"><ExternalLink size={13} /> למודעה</a>}
        {l.state === "new" && <><Button size="sm" variant="ghost" disabled={busy} onClick={onDismiss}><X size={14} /> לא רלוונטי</Button><Button size="sm" disabled={busy} onClick={onAdd}><Plus size={14} /> הוסף למעקב</Button></>}
        {l.state === "added" && l.candidateId && <Link prefetch={false} href={`/apartments/${l.candidateId}`} className="inline-flex h-8 items-center rounded-xl bg-forest-100 px-3 text-sm font-medium text-forest-800 hover:bg-forest-200">לכרטיס הדירה</Link>}
        {l.state === "dismissed" && <Button size="sm" variant="secondary" disabled={busy} onClick={onRestore}><RotateCcw size={14} /> החזר לרשימה</Button>}
      </div>
    </article>
  );
}

type SaveState = { state: "idle" | "saving" | "saved" | "error"; text?: string };

/**
 * One panel for "what I am looking for": the sliders filter the list on the spot, and the highest rent,
 * the fewest rooms and the longest walk are saved as the student's preferences, which the match score
 * and the alert of process 1 use. Property type is not available yet.
 */
export function ListingSearch({ leads, prefs, emailEnabled }: { leads: LeadView[]; prefs: Preferences | null; emailEnabled: boolean }) {
  const router = useRouter();
  const [f, setF] = useState<LeadFilter>(() => filterFromPreferences(prefs));
  const [threshold, setThreshold] = useState(prefs?.alertThreshold ?? DEFAULT_ALERT_THRESHOLD);
  const [email, setEmail] = useState(prefs?.alertEmail ?? "");
  const [emailDraft, setEmailDraft] = useState(prefs?.alertEmail ?? "");
  const [save, setSave] = useState<SaveState>({ state: "idle" });

  // Saved a moment after the last change, so dragging a thumb does not write on every step.
  const { maxRent, minRooms, maxDistanceMinutes } = f;
  const wanted = JSON.stringify({ ...preferencesFromFilter({ maxRent, minRooms, maxDistanceMinutes }), alertThreshold: threshold, alertEmail: email });
  const stored = useRef(wanted);
  useEffect(() => {
    if (wanted === stored.current) return;
    const timer = setTimeout(async () => {
      setSave({ state: "saving" });
      const r = await savePreferencesAction(JSON.parse(wanted)).catch(() => ({ error: "השמירה נכשלה, נסו שוב" }));
      if ("error" in r && r.error) { setSave({ state: "error", text: r.error }); return; }
      stored.current = wanted;
      setSave({ state: "saved", text: `נשמר. ${"rescored" in r ? r.rescored : 0} מודעות קיבלו ציון מחדש.` });
      router.refresh();
    }, 700);
    return () => clearTimeout(timer);
  }, [wanted, router]);
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const set = <K extends keyof LeadFilter>(k: K, v: LeadFilter[K]) => setF((p) => ({ ...p, [k]: v }));
  const shown = useMemo(() => filterLeads(leads, f), [leads, f]);
  const dismissed = leads.filter((l) => l.state === "dismissed").length;
  const unlocated = leads.filter((l) => walkMinutes(l) == null).length;
  const radiusKm = maxDistanceMinutes == null ? 1 : Math.round((maxDistanceMinutes / WALK_MINUTES_PER_KM) * 10) / 10;
  const onMap = shown.filter((l) => l.lat != null).length;
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const pick = (id: string) => { setSelectedId(id); document.getElementById(`lead-${id}`)?.scrollIntoView({ behavior: "smooth", block: "center" }); };

  // Listings that arrived before the map existed (or while the geocoder was down) get their position now, a few at a time.
  const [geoStalled, setGeoStalled] = useState(false);
  const pendingGeo = leads.some((l) => l.geoPending);
  useEffect(() => {
    if (!pendingGeo) return;
    let stop = false;
    (async () => {
      for (let i = 0; i < 6 && !stop; i++) {
        const r = await geocodePendingAction().catch(() => null);
        if (stop) return;
        if (!r || r.done === 0) { setGeoStalled(true); return; } // geocoder unreachable; the next visit tries again
        router.refresh();
        if (r.remaining === 0) return;
      }
    })();
    return () => { stop = true; };
  }, [pendingGeo, router]);
  const run = (fn: () => Promise<unknown>) => start(async () => {
    setError(null);
    const r = await fn();
    if (r && typeof r === "object" && "error" in r) setError(String((r as { error: unknown }).error));
    router.refresh();
  });
  const active = JSON.stringify(f) !== JSON.stringify(EMPTY_FILTER);

  return (
    <>
      <MobileFold label="מה אני מחפש" icon={<SlidersHorizontal size={18} />} className="lg:col-span-3">
        <Card className="fade-up">
          <CardHeader title="מה אני מחפש" icon={<SlidersHorizontal size={20} />} action={active ? <Button size="sm" variant="ghost" onClick={() => setF(EMPTY_FILTER)}>איפוס</Button> : undefined} />
          <CardBody className="space-y-6">
            <p className="-mt-2 text-xs text-ink-500">הפסים מסננים את הרשימה מיד, ונשמרים כהעדפות שלפיהן מחושב ציון ההתאמה של כל מודעה.</p>
            <div className="relative">
              <Input value={f.query} onChange={(e) => set("query", e.target.value)} placeholder="כתובת, רחוב או מילה מהמודעה…" className="pr-10" aria-label="חיפוש בכתובת ובטקסט המודעה" />
              <Search size={16} className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-ink-300" />
            </div>

            <FilterGroup title="טווח מחירים (חודשי)" points={MATCH_POINTS.budget}>
              <RangeSlider {...RENT_SCALE} value={[f.minRent ?? RENT_SCALE.min, f.maxRent ?? RENT_SCALE.max]} labelLow="מחיר מינימלי" labelHigh="מחיר מקסימלי" format={shekel}
                onChange={([lo, hi]) => setF((p) => ({ ...p, minRent: lo <= RENT_SCALE.min ? null : lo, maxRent: hi >= RENT_SCALE.max ? null : hi }))} />
              <div className="mt-2 grid grid-cols-2 gap-2 text-center text-sm text-ink-700">
                <div className="rounded-xl border border-ivory-300 bg-ivory-100 px-3 py-2"><span className="text-xs text-ink-500">מ-</span> <span className="ltr font-medium">{f.minRent == null ? "ללא מינימום" : shekel(f.minRent)}</span></div>
                <div className="rounded-xl border border-ivory-300 bg-ivory-100 px-3 py-2"><span className="text-xs text-ink-500">עד</span> <span className="ltr font-medium">{f.maxRent == null ? "ללא מקסימום" : shekel(f.maxRent)}</span></div>
              </div>
            </FilterGroup>

            <FilterGroup title="מספר חדרים" points={MATCH_POINTS.rooms}>
              <RangeSlider {...ROOMS_SCALE} value={[f.minRooms ?? ROOMS_SCALE.min, f.maxRooms ?? ROOMS_SCALE.max]} labelLow="מינימום חדרים" labelHigh="מקסימום חדרים" format={String}
                onChange={([lo, hi]) => setF((p) => ({ ...p, minRooms: lo <= ROOMS_SCALE.min ? null : lo, maxRooms: hi >= ROOMS_SCALE.max ? null : hi }))} />
              <p className="mt-2 text-sm text-ink-700">{f.minRooms == null && f.maxRooms == null ? "כל מספר חדרים" : <>מ-<span className="ltr font-medium">{f.minRooms ?? ROOMS_SCALE.min}</span> {f.maxRooms == null ? "ומעלה" : <>עד <span className="ltr font-medium">{f.maxRooms}</span></>} · חדרים</>}</p>
            </FilterGroup>

            <FilterGroup title="מרחק מהאוניברסיטה" points={MATCH_POINTS.distance}>
              <RangeSlider {...DISTANCE_SCALE} single value={[DISTANCE_SCALE.min, maxDistanceMinutes ?? DISTANCE_SCALE.max]} labelLow="" labelHigh="מרחק מקסימלי בדקות הליכה" format={(v) => (v >= DISTANCE_SCALE.max ? "כל מרחק" : `עד ${v} דקות הליכה`)}
                onChange={([, hi]) => set("maxDistanceMinutes", hi >= DISTANCE_SCALE.max ? null : hi)} />
              <p className="mt-2 text-sm text-ink-700">{maxDistanceMinutes == null ? "כל מרחק" : <>עד <span className="ltr font-medium">{maxDistanceMinutes}</span> דקות הליכה <span className="text-xs text-ink-500">(כ-<span className="ltr">{radiusKm}</span> ק״מ)</span></>}</p>
              <p className="mt-1 text-xs text-ink-500">לפי הדקות שכתובות במודעה. כשלא כתוב, הערכה לפי המיקום במפה: <span className="ltr">{WALK_MINUTES_PER_KM}</span> דקות לקילומטר בקו אווירי.</p>
              {maxDistanceMinutes != null && unlocated > 0 && <Check2 label={`להציג גם ${unlocated} מודעות שהמרחק שלהן לא ידוע`} checked={f.includeUnknownDistance} onChange={(v) => set("includeUnknownDistance", v)} />}
            </FilterGroup>

            <FilterGroup title="מה חשוב לי">
              <Check2 label="מרוהטת" checked={f.furnished} onChange={(v) => set("furnished", v)} />
              <Check2 label="מותר בעלי חיים" checked={f.petsAllowed} onChange={(v) => set("petsAllowed", v)} />
              <Check2 label="מקלט או ממ״ד" checked={f.shelter} onChange={(v) => set("shelter", v)} />
              <Check2 label="ללא תיווך" checked={f.noBrokerage} onChange={(v) => set("noBrokerage", v)} />
              <p className="mt-1 text-xs text-ink-500">מוצגות רק מודעות שהדבר נאמר בהן במפורש.</p>
            </FilterGroup>

            <FilterGroup title="סוג נכס" soon>
              <div className="grid grid-cols-2 gap-2">
                {[["דירה", <Home key="a" size={16} />], ["יחידת דיור", <Building2 key="b" size={16} />], ["סטודיו", <DoorOpen key="c" size={16} />], ["שותפים", <Users key="d" size={16} />]].map(([label, icon]) => (
                  <button key={String(label)} type="button" disabled aria-disabled="true" className="flex h-11 cursor-not-allowed items-center justify-center gap-2 rounded-xl border border-ivory-300 bg-ivory-50 text-sm font-medium text-ink-700 opacity-60">{icon}{label}</button>
                ))}
              </div>
            </FilterGroup>

            <FilterGroup title="התראה על דירה חדשה">
              <RangeSlider {...THRESHOLD_SCALE} single value={[THRESHOLD_SCALE.min, threshold]} labelLow="" labelHigh="ציון ההתאמה שממנו נשלחת התראה" format={(v) => `מציון ${v}`}
                onChange={([, hi]) => setThreshold(hi)} />
              <p className="mt-2 flex items-center gap-1.5 text-sm text-ink-700"><Bell size={14} className="shrink-0 text-forest-700" /> מציון <span className="ltr font-medium">{threshold}</span> ומעלה, בפעמון שבראש העמוד</p>
              {emailEnabled ? (
                <>
                  <Input className="ltr mt-2" type="email" value={emailDraft} onChange={(e) => setEmailDraft(e.target.value)} onBlur={() => setEmail(emailDraft.trim())}
                    onKeyDown={(e) => { if (e.key === "Enter") setEmail(emailDraft.trim()); }} placeholder="name@example.com" aria-label="מייל להתראות (רשות)" />
                  <p className="mt-1 text-xs text-ink-500">מייל להתראות, רשות. בלי כתובת ההתראה מופיעה רק בפעמון.</p>
                </>
              ) : (
                <p className="mt-1 text-xs text-ink-500">התראה במייל אינה זמינה: באתר לא מוגדר שירות לשליחת מיילים.</p>
              )}
            </FilterGroup>

            {dismissed > 0 && <Check2 label={`להציג גם ${dismissed} מודעות שסומנו כלא רלוונטיות`} checked={f.showDismissed} onChange={(v) => set("showDismissed", v)} />}

            <p className={cn("flex items-start gap-1.5 border-t border-ivory-300 pt-3 text-xs", save.state === "error" ? "text-red-700" : "text-ink-500")} aria-live="polite">
              {save.state === "saving" ? <><Loader2 size={13} className="mt-0.5 shrink-0 animate-spin" /> שומר את ההעדפות…</>
                : save.state === "error" ? <><AlertTriangle size={13} className="mt-0.5 shrink-0" /> ההעדפות לא נשמרו: {save.text}</>
                : save.state === "saved" ? <><Check size={13} className="mt-0.5 shrink-0 text-forest-700" /> {save.text}</>
                : <><Check size={13} className="mt-0.5 shrink-0" /> ההעדפות נשמרות אוטומטית. נתון שלא מופיע במודעה לא מקבל נקודות בציון.</>}
            </p>
          </CardBody>
        </Card>
      </MobileFold>

      <section className="space-y-3 lg:col-span-4">
        <div className="flex flex-wrap items-center justify-between gap-2 px-1">
          <h2 className="flex items-center gap-2 text-lg font-semibold text-ink-900" aria-live="polite">
            <Home size={18} className="text-forest-700" />
            {leads.length === 0 ? "עדיין אין מודעות" : <>נמצאו <span className="ltr">{shown.length}</span> דירות{shown.length !== leads.length && <span className="mr-1 text-sm font-normal text-ink-500">מתוך <span className="ltr">{leads.length}</span></span>}</>}
          </h2>
          <Select value={f.sort} onChange={(e) => set("sort", e.target.value as LeadFilter["sort"])} aria-label="מיון" className="h-9 w-auto py-1">
            <option value="newest">מיון: החדשות קודם</option>
            <option value="priceAsc">מיון: מחיר, מהזול</option>
            <option value="priceDesc">מיון: מחיר, מהיקר</option>
            <option value="match">מיון: ציון התאמה</option>
          </Select>
        </div>
        {error && <p className="rounded-xl border border-red-100 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
        {leads.length === 0 ? (
          <div className="card p-6 text-sm text-ink-700">
            <p className="font-semibold text-ink-900">המאגר ריק כרגע</p>
            <p className="mt-1">הדביקו מודעה בתיבה ״הוספת מודעה מטקסט״ שלמעלה, או חברו את תרחיש איתור הדירות. החיבור מוגדר ב<Link prefetch={false} href="/settings" className="text-forest-700 underline">הגדרות</Link>, בכרטיס ״איתור דירות (תהליך 1)״.</p>
          </div>
        ) : shown.length === 0 ? (
          <div className="card p-6 text-sm text-ink-700">
            <p className="font-semibold text-ink-900">אין דירות שמתאימות לסינון</p>
            <p className="mt-1">נסו להרחיב את טווח המחירים או להסיר תנאי.</p>
            <Button size="sm" variant="secondary" className="mt-3" onClick={() => setF(EMPTY_FILTER)}>איפוס החיפוש</Button>
          </div>
        ) : (
          shown.map((l) => <ListingCard key={l.id} l={l} busy={pending} selected={l.id === selectedId} onAdd={() => run(() => addLeadAction(l.id))} onDismiss={() => run(() => dismissLeadAction(l.id))} onRestore={() => run(() => restoreLeadAction(l.id))} />)
        )}
      </section>

      <section className="lg:col-span-5">
        <div className="card fade-up sticky top-24 flex h-[420px] flex-col overflow-hidden lg:h-[calc(100vh-9rem)] lg:min-h-[560px]">
          <div className="min-h-0 flex-1"><ListingMap leads={shown} selectedId={selectedId} onSelect={pick} radiusKm={radiusKm} radiusLabel={maxDistanceMinutes == null ? undefined : `${maxDistanceMinutes} דקות הליכה, כ-${radiusKm} ק״מ`} /></div>
          <p className="border-t border-ivory-300 bg-white px-4 py-2 text-xs text-ink-500">
            {pendingGeo && geoStalled ? "חלק מהכתובות עוד לא אותרו במפה; ננסה שוב בכניסה הבאה. " : pendingGeo ? "מאתר כתובות במפה… " : <>במפה <span className="ltr">{onMap}</span> מתוך <span className="ltr">{shown.length}</span> הדירות שברשימה.{shown.length > onMap && " השאר לא אותרו לפי הכתובת."} </>}המיקום הוא לפי הרחוב, לא לפי מספר הבית.
          </p>
        </div>
      </section>
    </>
  );
}
