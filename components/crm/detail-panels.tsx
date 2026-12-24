"use client";
import { useState, useTransition } from "react";
import { Check, X, Pencil, Plus, Sparkles, RotateCcw, Archive, CalendarClock, Trash2 } from "lucide-react";
import { addNoteAction, addTaskAction, archiveCandidateAction, deleteCandidateAction, editTaskAction, resolveProposalAction, setStatusAction, setTaskStateAction, setViewingAction } from "@/lib/actions";
import { BOARD_COLUMNS, STATUS_LABELS_HE, TERMINAL_STATUSES } from "@/lib/crm/status";
import { Badge, Button, Input, Select, Textarea, EmptyState } from "@/components/ui";
import { AddCandidateModal, type CandidateFormDefaults } from "./add-candidate-modal";
import { cn, fmtDate, readableDates } from "@/lib/utils";

export function StatusControl({ candidateId, status }: { candidateId: string; status: string }) {
  const [pending, start] = useTransition();
  return (
    <Select aria-label="סטטוס הדירה" value={status} disabled={pending} onChange={(e) => start(() => { setStatusAction(candidateId, e.target.value); })} className="w-52">
      {[...BOARD_COLUMNS, ...TERMINAL_STATUSES].map((s) => <option key={s} value={s}>{STATUS_LABELS_HE[s]}</option>)}
    </Select>
  );
}

export function EditButtons({ candidateId, defaults }: { candidateId: string; defaults: CandidateFormDefaults }) {
  const [open, setOpen] = useState(false);
  const [, start] = useTransition();
  return (
    <>
      <Button variant="secondary" onClick={() => setOpen(true)}><Pencil size={15} /> עריכה</Button>
      <Button variant="ghost" onClick={() => { if (confirm("להעביר את הדירה לארכיון?")) start(() => { archiveCandidateAction(candidateId); }); }}><Archive size={15} /> ארכיון</Button>
      <Button variant="ghost" className="text-red-700 hover:bg-red-50" onClick={() => { if (confirm("למחוק את הדירה לצמיתות? יימחקו גם ההודעות, המשימות וההיסטוריה שלה. אי אפשר לשחזר.")) start(() => { deleteCandidateAction(candidateId, true); }); }}><Trash2 size={15} /> מחיקה</Button>
      <AddCandidateModal open={open} onClose={() => setOpen(false)} candidateId={candidateId} defaults={defaults} />
    </>
  );
}

export interface TaskData { id: string; title: string; dueAt: string | null; state: string; source: string }
export function TaskList({ candidateId, tasks }: { candidateId: string; tasks: TaskData[] }) {
  const [pending, start] = useTransition();
  const [editing, setEditing] = useState<string | null>(null);
  const open = tasks.filter((t) => t.state === "open");
  const closed = tasks.filter((t) => t.state !== "open");
  const toLocal = (iso: string | null) => (iso ? new Date(new Date(iso).getTime() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16) : "");
  return (
    <div className="space-y-3">
      <ul className="space-y-2">
        {open.map((t) => (
          <li key={t.id} className="rounded-xl border border-ivory-200 p-2.5">
            {editing === t.id ? (
              <form className="flex flex-wrap gap-2" action={(fd) => start(async () => { await editTaskAction(t.id, String(fd.get("title")), String(fd.get("dueAt")) || null); setEditing(null); })}>
                <Input name="title" defaultValue={t.title} className="flex-1 min-w-40" />
                <Input name="dueAt" type="datetime-local" dir="ltr" defaultValue={toLocal(t.dueAt)} className="w-52" />
                <Button size="sm" type="submit">שמירה</Button>
                <Button size="sm" variant="ghost" type="button" onClick={() => setEditing(null)}>ביטול</Button>
              </form>
            ) : (
              <div className="flex items-start gap-2">
                <button disabled={pending} onClick={() => start(() => { setTaskStateAction(t.id, "done"); })} className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-md border border-sage-300 hover:bg-forest-100" aria-label="סימון כבוצע"><Check size={13} className="text-forest-700 opacity-0 hover:opacity-100" /></button>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium">{t.title}</p>
                  <p className="text-xs text-ink-500 flex items-center gap-2">{t.dueAt ? <span className={cn(new Date(t.dueAt) < new Date() && "text-red-600")}>{fmtDate(t.dueAt, "EEE d.M HH:mm")}</span> : "ללא תאריך יעד"}{t.source === "ai" && <Badge tone="violet"><Sparkles size={10} /> הצעת AI</Badge>}</p>
                </div>
                <button onClick={() => setEditing(t.id)} className="text-ink-300 hover:text-ink-700" aria-label="עריכה"><Pencil size={14} /></button>
                <button disabled={pending} onClick={() => start(() => { setTaskStateAction(t.id, "dismissed"); })} className="text-ink-300 hover:text-red-600" aria-label="ביטול משימה"><X size={15} /></button>
              </div>
            )}
          </li>
        ))}
        {open.length === 0 && <li className="text-sm text-ink-500 py-1">אין משימות פתוחות</li>}
      </ul>
      <form action={(fd) => start(async () => { await addTaskAction(candidateId, fd); })} className="flex flex-wrap gap-2">
        <Input name="title" placeholder="משימה חדשה…" required className="min-w-40 flex-1" />
        <Input name="dueAt" type="datetime-local" dir="ltr" className="w-48 flex-1" />
        <Button size="md" type="submit" disabled={pending} aria-label="הוספה"><Plus size={16} /></Button>
      </form>
      {closed.length > 0 && (
        <details className="text-sm">
          <summary className="cursor-pointer text-ink-500">{closed.length} משימות שהושלמו/בוטלו</summary>
          <ul className="mt-2 space-y-1">
            {closed.map((t) => (
              <li key={t.id} className="flex items-center gap-2 text-ink-500"><span className={cn("line-through", t.state === "dismissed" && "no-underline opacity-60")}>{t.title}</span><Badge>{t.state === "done" ? "בוצע" : "בוטל"}</Badge><button onClick={() => start(() => { setTaskStateAction(t.id, "open"); })} className="text-ink-300 hover:text-forest-700" aria-label="פתיחה מחדש"><RotateCcw size={13} /></button></li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}

export interface ProposalData { id: string; kind: string; state: string; reason: string | null; payload: { summary_he: string; from?: string; to?: string; field?: string; current?: string | null; proposed?: string }; evidence: { body: string; sender: string; sentAt: string } | null; createdAt: string; confidence: number | null }
export function ProposalList({ proposals }: { proposals: ProposalData[] }) {
  const [pending, start] = useTransition();
  const open = proposals.filter((p) => p.state === "pending");
  if (open.length === 0) return <EmptyState title="אין הצעות ממתינות" body="כשה-AI יזהה שינוי שדורש אישור, הוא יופיע כאן עם ההודעה המקורית" />;
  return (
    <ul className="space-y-3">
      {open.map((p) => (
        <li key={p.id} className="rounded-xl border border-amber-200 bg-amber-50/60 p-3.5">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="font-medium flex items-center gap-2"><Sparkles size={15} className="text-amber-600" />{readableDates(p.payload.summary_he)}</p>
              <p className="text-xs text-ink-500 mt-0.5">{p.reason}{p.confidence != null ? ` · ביטחון ${Math.round(p.confidence * 100)}%` : ""} · {fmtDate(p.createdAt)}</p>
            </div>
            <Badge tone="amber">{p.kind === "status" ? "סטטוס" : "שדה"}</Badge>
          </div>
          {p.evidence && (
            <blockquote className="mt-2.5 rounded-lg border-r-4 border-forest-300 bg-white px-3 py-2 text-sm text-ink-700">
              <p className="text-xs text-ink-500 mb-1">ראיה — {p.evidence.sender}, {fmtDate(p.evidence.sentAt)}</p>
              <p className="whitespace-pre-wrap">{p.evidence.body}</p>
            </blockquote>
          )}
          <div className="mt-3 flex gap-2">
            <Button size="sm" disabled={pending} onClick={() => start(() => { resolveProposalAction(p.id, true); })}><Check size={14} /> אישור</Button>
            <Button size="sm" variant="secondary" disabled={pending} onClick={() => start(() => { resolveProposalAction(p.id, false); })}><X size={14} /> דחייה</Button>
          </div>
        </li>
      ))}
    </ul>
  );
}

export function NoteForm({ candidateId }: { candidateId: string }) {
  const [pending, start] = useTransition();
  return (
    <form action={(fd) => start(async () => { await addNoteAction(candidateId, fd); })} className="space-y-2">
      <Textarea name="note" placeholder="הערה חדשה…" className="min-h-16" required />
      <Button size="sm" type="submit" disabled={pending}>הוספת הערה</Button>
    </form>
  );
}

export function ViewingForm({ candidateId, viewingAt, confirmed }: { candidateId: string; viewingAt: string | null; confirmed: boolean }) {
  const [pending, start] = useTransition();
  const [open, setOpen] = useState(false);
  const toLocal = (iso: string | null) => (iso ? new Date(new Date(iso).getTime() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16) : "");
  return (
    <div>
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2 text-sm"><CalendarClock size={16} className="text-forest-700" />{viewingAt ? <span>{fmtDate(viewingAt, "EEEE, d בMMMM HH:mm")} <Badge tone={confirmed ? "green" : "amber"}>{confirmed ? "מאושר" : "טרם אושר"}</Badge></span> : <span className="text-ink-500">לא נקבע סיור</span>}</div>
        <button onClick={() => setOpen((v) => !v)} className="text-xs text-forest-700">{open ? "סגירה" : "עריכה"}</button>
      </div>
      {open && (
        <form action={(fd) => start(async () => { await setViewingAction(candidateId, fd); setOpen(false); })} className="mt-3 flex flex-wrap items-center gap-2">
          <Input name="viewingAt" type="datetime-local" dir="ltr" defaultValue={toLocal(viewingAt)} className="w-56" />
          <label className="flex items-center gap-1.5 text-sm"><input type="checkbox" name="confirmed" defaultChecked={confirmed} className="accent-forest-700" /> אושר על ידי בעל הדירה</label>
          <Button size="sm" type="submit" disabled={pending}>שמירה</Button>
          <Button size="sm" variant="ghost" type="button" onClick={() => start(async () => { const fd = new FormData(); await setViewingAction(candidateId, fd); setOpen(false); })}><Trash2 size={13} /> הסרה</Button>
        </form>
      )}
    </div>
  );
}
