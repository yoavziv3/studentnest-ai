"use client";
import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { BedDouble, Building2, Check, DoorOpen, ExternalLink, Footprints, Home, MapPin, Phone, PhoneOff, Plus, RotateCcw, Ruler, Search, SlidersHorizontal, Sparkles, Users, X } from "lucide-react";
import { addLeadAction, dismissLeadAction, restoreLeadAction } from "@/lib/actions";
import { ComingSoon } from "@/components/layout/mode-badge";
import { Badge, Button, Card, CardBody, CardHeader, Input, Select } from "@/components/ui";
import { EMPTY_FILTER, filterLeads, type LeadFilter, type LeadView, type RoomBucket } from "@/lib/listings/view";
import { cn, relativeHe } from "@/lib/utils";

function FilterGroup({ title, children, soon }: { title: string; children: React.ReactNode; soon?: boolean }) {
  return (
    <div>
      <p className="mb-2 flex items-center gap-2 text-sm font-semibold text-ink-900">{title}{soon && <ComingSoon />}</p>
      {children}
    </div>
  );
}

const num = (v: string) => (v.trim() === "" || Number.isNaN(Number(v)) ? null : Math.max(0, Number(v)));

function Check2({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex cursor-pointer items-center gap-3 py-1.5 text-sm text-ink-700">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="h-4 w-4 rounded border-ivory-300 accent-forest-700" />
      <span>{label}</span>
    </label>
  );
}

function ListingCard({ l, busy, onAdd, onDismiss, onRestore }: { l: LeadView; busy: boolean; onAdd: () => void; onDismiss: () => void; onRestore: () => void }) {
  return (
    <article className={cn("card fade-up p-4", l.state === "dismissed" && "opacity-60")}>
      <div className="flex flex-wrap items-center gap-2">
        {l.source && <Badge tone="neutral">{l.source}</Badge>}
        {l.state === "added" && <Badge tone="green"><Check size={12} /> במעקב</Badge>}
        {l.state === "dismissed" && <Badge tone="neutral">סומנה כלא רלוונטית</Badge>}
        <span className="mr-auto text-[11px] text-ink-500">{relativeHe(l.createdAt)}</span>
      </div>
      <h3 className="mt-2 break-words text-base font-semibold text-ink-900">{l.address}</h3>
      {l.city && <p className="flex items-center gap-1 text-sm text-ink-500"><MapPin size={13} className="shrink-0" /> {l.city}</p>}
      <div className="mt-2 flex flex-wrap gap-1.5 text-xs text-ink-700">
        {l.roomCount != null && <span className="inline-flex items-center gap-1 rounded-lg bg-ivory-100 px-2 py-1"><BedDouble size={13} /> <span className="ltr">{l.roomCount}</span> חד׳</span>}
        {l.sqm != null && <span className="inline-flex items-center gap-1 rounded-lg bg-ivory-100 px-2 py-1"><Ruler size={13} /> <span className="ltr">{l.sqm}</span> מ״ר</span>}
        {l.distanceMinutes != null && <span className="inline-flex items-center gap-1 rounded-lg bg-ivory-100 px-2 py-1"><Footprints size={13} /> <span className="ltr">{l.distanceMinutes}</span> דק׳ מהאוניברסיטה</span>}
        {l.tags.filter((t) => !t.includes("לאוניברסיטה")).map((t) => <span key={t} className="rounded-lg bg-ivory-100 px-2 py-1">{t}</span>)}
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
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <p className="ml-auto flex items-baseline gap-1">
          <span className="text-xl font-bold text-forest-800 ltr">{l.monthlyRent != null ? `₪${l.monthlyRent.toLocaleString("he-IL")}` : "—"}</span>
          <span className="text-xs text-ink-500">/ חודש</span>
        </p>
        {l.sourceUrl && <a href={l.sourceUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs text-forest-700 hover:underline"><ExternalLink size={13} /> למודעה</a>}
        {l.state === "new" && <><Button size="sm" variant="ghost" disabled={busy} onClick={onDismiss}><X size={14} /> לא רלוונטי</Button><Button size="sm" disabled={busy} onClick={onAdd}><Plus size={14} /> הוסף למעקב</Button></>}
        {l.state === "added" && l.candidateId && <Link href={`/apartments/${l.candidateId}`} className="inline-flex h-8 items-center rounded-xl bg-forest-100 px-3 text-sm font-medium text-forest-800 hover:bg-forest-200">לכרטיס הדירה</Link>}
        {l.state === "dismissed" && <Button size="sm" variant="secondary" disabled={busy} onClick={onRestore}><RotateCcw size={14} /> החזר לרשימה</Button>}
      </div>
    </article>
  );
}

/** Filters + list over the listings the discovery process delivered. Property type and the AI match score are not available yet. */
export function ListingSearch({ leads }: { leads: LeadView[] }) {
  const router = useRouter();
  const [f, setF] = useState<LeadFilter>(EMPTY_FILTER);
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const set = <K extends keyof LeadFilter>(k: K, v: LeadFilter[K]) => setF((p) => ({ ...p, [k]: v }));
  const shown = useMemo(() => filterLeads(leads, f), [leads, f]);
  const dismissed = leads.filter((l) => l.state === "dismissed").length;
  const run = (fn: () => Promise<unknown>) => start(async () => {
    setError(null);
    const r = await fn();
    if (r && typeof r === "object" && "error" in r) setError(String((r as { error: unknown }).error));
    router.refresh();
  });
  const toggleRoom = (r: RoomBucket) => set("rooms", f.rooms.includes(r) ? f.rooms.filter((x) => x !== r) : [...f.rooms, r]);
  const active = JSON.stringify(f) !== JSON.stringify(EMPTY_FILTER);

  return (
    <>
      <aside className="lg:col-span-3">
        <Card className="fade-up">
          <CardHeader title="סינון תוצאות" icon={<SlidersHorizontal size={20} />} action={active ? <Button size="sm" variant="ghost" onClick={() => setF(EMPTY_FILTER)}>איפוס</Button> : undefined} />
          <CardBody className="space-y-6">
            <div className="relative">
              <Input value={f.query} onChange={(e) => set("query", e.target.value)} placeholder="כתובת, רחוב או מילה מהמודעה…" className="pr-10" aria-label="חיפוש בכתובת ובטקסט המודעה" />
              <Search size={16} className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-ink-300" />
            </div>

            <FilterGroup title="טווח מחירים (חודשי)">
              <div className="grid grid-cols-2 gap-2">
                <Input type="number" inputMode="numeric" min={0} step={100} dir="ltr" placeholder="מ-₪" aria-label="מחיר מינימלי" value={f.minRent ?? ""} onChange={(e) => set("minRent", num(e.target.value))} />
                <Input type="number" inputMode="numeric" min={0} step={100} dir="ltr" placeholder="עד ₪" aria-label="מחיר מקסימלי" value={f.maxRent ?? ""} onChange={(e) => set("maxRent", num(e.target.value))} />
              </div>
            </FilterGroup>

            <FilterGroup title="מספר חדרים">
              <div className="grid grid-cols-4 gap-2">
                {([1, 2, 3, 4] as RoomBucket[]).map((r) => (
                  <button key={r} type="button" aria-pressed={f.rooms.includes(r)} onClick={() => toggleRoom(r)} className={cn("h-10 rounded-xl border text-sm font-medium transition-colors", f.rooms.includes(r) ? "border-forest-800 bg-forest-800 text-white" : "border-ivory-300 bg-ivory-50 text-ink-700 hover:bg-ivory-100")}>
                    {r === 4 ? "4+" : r}
                  </button>
                ))}
              </div>
              <p className="mt-1.5 text-xs text-ink-500">חצאי חדרים נכללים: ״2״ מציג גם 2.5.</p>
            </FilterGroup>

            <FilterGroup title="מרחק מהאוניברסיטה">
              <Select value={f.maxDistance ?? ""} onChange={(e) => set("maxDistance", e.target.value ? Number(e.target.value) : null)} aria-label="מרחק מקסימלי בדקות">
                <option value="">כל מרחק</option>
                {[5, 10, 15, 20, 30].map((m) => <option key={m} value={m}>עד {m} דקות</option>)}
              </Select>
              {f.maxDistance != null && <Check2 label="להציג גם מודעות שלא צוין בהן מספר דקות" checked={f.includeUnknownDistance} onChange={(v) => set("includeUnknownDistance", v)} />}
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

            {dismissed > 0 && <Check2 label={`להציג גם ${dismissed} מודעות שסומנו כלא רלוונטיות`} checked={f.showDismissed} onChange={(v) => set("showDismissed", v)} />}
          </CardBody>
        </Card>
      </aside>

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
          </Select>
        </div>
        <p className="flex items-center gap-2 px-1 text-xs text-ink-500"><Sparkles size={13} className="text-forest-600" /> מיון לפי ציון התאמה אישי (AI) <ComingSoon /></p>
        {error && <p className="rounded-xl border border-red-100 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
        {leads.length === 0 ? (
          <div className="card p-6 text-sm text-ink-700">
            <p className="font-semibold text-ink-900">המאגר ריק כרגע</p>
            <p className="mt-1">מודעות יופיעו כאן כשתרחיש איתור הדירות ישלח אותן לאתר. החיבור מוגדר ב<Link href="/settings" className="text-forest-700 underline">הגדרות</Link>, בכרטיס ״איתור דירות (תהליך 1)״.</p>
          </div>
        ) : shown.length === 0 ? (
          <div className="card p-6 text-sm text-ink-700">
            <p className="font-semibold text-ink-900">אין דירות שמתאימות לסינון</p>
            <p className="mt-1">נסו להרחיב את טווח המחירים או להסיר תנאי.</p>
            <Button size="sm" variant="secondary" className="mt-3" onClick={() => setF(EMPTY_FILTER)}>איפוס הסינון</Button>
          </div>
        ) : (
          shown.map((l) => <ListingCard key={l.id} l={l} busy={pending} onAdd={() => run(() => addLeadAction(l.id))} onDismiss={() => run(() => dismissLeadAction(l.id))} onRestore={() => run(() => restoreLeadAction(l.id))} />)
        )}
      </section>
    </>
  );
}
