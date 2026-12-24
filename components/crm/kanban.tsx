"use client";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { DndContext, DragOverlay, PointerSensor, useDraggable, useDroppable, useSensor, useSensors, type DragEndEvent, type DragStartEvent } from "@dnd-kit/core";
import { ChevronLeft, ChevronRight, LayoutGrid, List, Plus, Search } from "lucide-react";
import { BOARD_COLUMNS, STATUS_DESCRIPTIONS_HE, STATUS_LABELS_HE, STATUS_TONES, TERMINAL_STATUSES, type CandidateStatus } from "@/lib/crm/status";
import { setStatusAction } from "@/lib/actions";
import { cn, fmtDate, fmtMoney } from "@/lib/utils";
import { Button, Input, Select } from "@/components/ui";
import { CandidateCard } from "./candidate-card";
import { AddCandidateModal } from "./add-candidate-modal";
import type { CandidateCardData } from "./types";
import Link from "next/link";
import { useRouter } from "next/navigation";

function Column({ status, items, active }: { status: CandidateStatus; items: CandidateCardData[]; active: boolean }) {
  const { setNodeRef, isOver } = useDroppable({ id: status });
  return (
    <section ref={setNodeRef} className={cn("flex w-[260px] shrink-0 snap-start flex-col rounded-2xl border bg-ivory-50/70 transition-colors", isOver ? "border-forest-400 bg-forest-50" : "border-ivory-300", active && "ring-1 ring-forest-200")}>
      <header className="px-3.5 pt-3.5 pb-2">
        <div className="flex items-center justify-between">
          <h3 className="font-semibold flex items-center gap-2"><span className={cn("h-2.5 w-2.5 rounded-full", STATUS_TONES[status].split(" ")[0])} />{STATUS_LABELS_HE[status]}</h3>
          <span className="grid h-6 min-w-6 place-items-center rounded-full bg-white px-1.5 text-xs font-bold text-ink-700 border border-ivory-300 ltr">{items.length}</span>
        </div>
        <p className="text-xs text-ink-500 mt-0.5">{STATUS_DESCRIPTIONS_HE[status]}</p>
      </header>
      <div className="flex-1 space-y-2.5 px-2.5 pb-3 min-h-28">
        {items.map((c) => <DraggableCard key={c.id} c={c} />)}
        {items.length === 0 && <div className="grid h-24 place-items-center rounded-xl border border-dashed border-sage-300 text-xs text-ink-300">גררו לכאן דירה</div>}
      </div>
    </section>
  );
}

function DraggableCard({ c }: { c: CandidateCardData }) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: c.id });
  return (
    <div ref={setNodeRef} className={cn(isDragging && "opacity-30")}>
      <CandidateCard c={c} handleProps={{ ...attributes, ...listeners }} />
    </div>
  );
}

export function CrmBoard({ initial }: { initial: CandidateCardData[] }) {
  const [items, setItems] = useState(initial);
  const router = useRouter();
  // Keep the board in sync with the server (the Mac agent / syncs move cards): refresh every 45s and adopt new data.
  const [prevInitial, setPrevInitial] = useState(initial);
  if (initial !== prevInitial) {
    setPrevInitial(initial);
    setItems(initial);
  }
  useEffect(() => {
    const t = setInterval(() => { if (document.visibilityState === "visible") router.refresh(); }, 60_000);
    return () => clearInterval(t);
  }, [router]);
  const [view, setView] = useState<"kanban" | "list">("kanban");
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<string>("");
  const [activeId, setActiveId] = useState<string | null>(null);
  const [addOpen, setAddOpen] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ more: false, back: false }); // more = content further left (RTL), back = content to the right
  const scrollBy = (dir: 1 | -1) => scrollRef.current?.scrollBy({ left: dir * 560, behavior: "smooth" });
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const update = () => {
      const max = el.scrollWidth - el.clientWidth;
      const pos = Math.abs(el.scrollLeft);
      setEdges({ more: max > 8 && pos < max - 8, back: pos > 8 });
    };
    update();
    el.addEventListener("scroll", update, { passive: true });
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => { el.removeEventListener("scroll", update); ro.disconnect(); };
  }, [view, items, q, filter]);
  const [, startTransition] = useTransition();
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }));

  const filtered = useMemo(() => items.filter((c) => (!q || `${c.address} ${c.neighborhood ?? ""} ${c.landlordName ?? ""} ${c.lastSummary ?? ""}`.includes(q)) && (!filter || c.status === filter)), [items, q, filter]);
  const byStatus = (s: string) => filtered.filter((c) => c.status === s);
  const activeCard = items.find((c) => c.id === activeId) ?? null;

  function onDragStart(e: DragStartEvent) { setActiveId(String(e.active.id)); }
  function onDragEnd(e: DragEndEvent) {
    setActiveId(null);
    const id = String(e.active.id);
    const to = e.over?.id ? String(e.over.id) : null;
    const card = items.find((c) => c.id === id);
    if (!to || !card || card.status === to) return;
    const prev = items;
    setItems((xs) => xs.map((c) => (c.id === id ? { ...c, status: to, viewingConfirmed: to === "VIEWING_CONFIRMED" ? true : to === "VIEWING_PROPOSED" ? false : c.viewingConfirmed } : c)));
    startTransition(async () => {
      const r = await setStatusAction(id, to);
      if (r && "error" in r) setItems(prev);
    });
  }

  const counts = {
    total: items.filter((c) => !TERMINAL_STATUSES.includes(c.status as CandidateStatus)).length, // open cards only, as on the overview
    viewings: items.filter((c) => c.viewingAt && new Date(c.viewingAt) > new Date()).length,
    tasks: items.reduce((n, c) => n + c.openTasks, 0),
    proposals: items.reduce((n, c) => n + c.pendingProposals, 0),
  };

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
        {[{ l: "דירות במעקב", v: counts.total }, { l: "סיורים מתוכננים", v: counts.viewings }, { l: "משימות פתוחות", v: counts.tasks }, { l: "הצעות AI לאישור", v: counts.proposals }].map((s) => (
          <div key={s.l} className="card px-4 py-3 flex items-center justify-between"><span className="text-sm text-ink-500">{s.l}</span><span className="text-2xl font-bold text-forest-800 ltr">{s.v}</span></div>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Button onClick={() => setAddOpen(true)}><Plus size={16} /> הוספת דירה</Button>
        <div className="flex rounded-xl border border-ivory-300 bg-white p-0.5">
          <button onClick={() => setView("kanban")} className={cn("rounded-lg p-2", view === "kanban" ? "bg-forest-800 text-white" : "text-ink-500")} aria-label="תצוגת לוח"><LayoutGrid size={16} /></button>
          <button onClick={() => setView("list")} className={cn("rounded-lg p-2", view === "list" ? "bg-forest-800 text-white" : "text-ink-500")} aria-label="תצוגת רשימה"><List size={16} /></button>
        </div>
        <div className="relative flex-1 min-w-56 max-w-md">
          <Search size={16} className="absolute right-3 top-1/2 -translate-y-1/2 text-ink-300" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="חיפוש דירה, כתובת או הערה…" className="pr-9" />
        </div>
        <Select aria-label="סינון לפי סטטוס" value={filter} onChange={(e) => setFilter(e.target.value)} className="w-48">
          <option value="">כל הסטטוסים</option>
          {[...BOARD_COLUMNS, ...TERMINAL_STATUSES].map((s) => <option key={s} value={s}>{STATUS_LABELS_HE[s]}</option>)}
        </Select>
      </div>

      {view === "kanban" ? (
        <DndContext id="crm-board" sensors={sensors} onDragStart={onDragStart} onDragEnd={onDragEnd}>
          <div className="relative">
            <div ref={scrollRef} className="board-scroll flex gap-3 overflow-x-scroll snap-x snap-proximity pb-3 px-1" dir="rtl">
              {BOARD_COLUMNS.map((s) => <Column key={s} status={s} items={byStatus(s)} active={filter === s} />)}
              <div className="flex w-[260px] shrink-0 snap-start flex-col gap-3">
                {TERMINAL_STATUSES.map((s) => <Column key={s} status={s} items={byStatus(s)} active={filter === s} />)}
              </div>
            </div>
            {edges.more && <div className="pointer-events-none absolute inset-y-0 left-0 w-12 bg-gradient-to-l from-transparent to-ivory-100/90" aria-hidden />}
            {edges.back && <div className="pointer-events-none absolute inset-y-0 right-0 w-12 bg-gradient-to-r from-transparent to-ivory-100/90" aria-hidden />}
            {edges.more && <button type="button" onClick={() => scrollBy(-1)} className="absolute left-1 top-1/2 -translate-y-1/2 grid h-10 w-10 place-items-center rounded-full bg-white border border-ivory-300 shadow-soft text-forest-800 hover:bg-forest-50" aria-label="גלילה שמאלה"><ChevronLeft size={18} /></button>}
            {edges.back && <button type="button" onClick={() => scrollBy(1)} className="absolute right-1 top-1/2 -translate-y-1/2 grid h-10 w-10 place-items-center rounded-full bg-white border border-ivory-300 shadow-soft text-forest-800 hover:bg-forest-50" aria-label="גלילה ימינה"><ChevronRight size={18} /></button>}
          </div>
          <p className="text-xs text-ink-500 -mt-1">הלוח נגלל לרוחב: {BOARD_COLUMNS.length} שלבים פעילים ועוד {TERMINAL_STATUSES.length} סופיים. אפשר גם לסנן לפי סטטוס.</p>
          <DragOverlay>{activeCard ? <div className="w-[250px]"><CandidateCard c={activeCard} dragging /></div> : null}</DragOverlay>
        </DndContext>
      ) : (
        <div className="card overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-ivory-100 text-ink-500 text-xs">
              <tr><th className="px-4 py-2.5 text-right font-medium">דירה</th><th className="px-4 py-2.5 text-right font-medium">סטטוס</th><th className="px-4 py-2.5 text-right font-medium">שכ״ד</th><th className="px-4 py-2.5 text-right font-medium">סיור</th><th className="px-4 py-2.5 text-right font-medium">משימות</th><th className="px-4 py-2.5 text-right font-medium">עדכון</th></tr>
            </thead>
            <tbody className="divide-y divide-ivory-200">
              {filtered.map((c) => (
                <tr key={c.id} className="hover:bg-ivory-50">
                  <td className="px-4 py-2.5"><Link prefetch={false} href={`/apartments/${c.id}`} className="font-medium hover:text-forest-700">{c.address}</Link><div className="text-xs text-ink-500">{c.neighborhood} · {c.landlordName}</div></td>
                  <td className="px-4 py-2.5">
                    <Select aria-label={`סטטוס של ${c.address}`} value={c.status} onChange={(e) => { const to = e.target.value; setItems((xs) => xs.map((x) => (x.id === c.id ? { ...x, status: to } : x))); startTransition(() => { setStatusAction(c.id, to); }); }} className="h-9 py-1 w-44">
                      {[...BOARD_COLUMNS, ...TERMINAL_STATUSES].map((s) => <option key={s} value={s}>{STATUS_LABELS_HE[s]}</option>)}
                    </Select>
                  </td>
                  <td className="px-4 py-2.5 ltr text-right font-semibold text-forest-800">{fmtMoney(c.monthlyRent)}</td>
                  <td className="px-4 py-2.5">{c.viewingAt ? `${fmtDate(c.viewingAt, "EEE d.M HH:mm")}${c.viewingConfirmed ? "" : " (טרם אושר)"}` : "—"}</td>
                  <td className="px-4 py-2.5 ltr text-right">{c.openTasks}</td>
                  <td className="px-4 py-2.5 text-ink-500">{fmtDate(c.updatedAt, "d.M HH:mm")}</td>
                </tr>
              ))}
              {filtered.length === 0 && <tr><td colSpan={6} className="px-4 py-8 text-center text-ink-500">לא נמצאו דירות</td></tr>}
            </tbody>
          </table>
        </div>
      )}
      <AddCandidateModal open={addOpen} onClose={() => setAddOpen(false)} />
    </div>
  );
}
