"use client";
import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, CheckCheck, Copy, MessageCircle, Pencil, RotateCcw, Trash2 } from "lucide-react";
import { deleteAnalysisAction, discardFollowupAction, prepareFollowupAction, saveFollowupTextAction, setFollowupSentAction } from "@/lib/actions";
import { Badge, Button, Label, Select, Textarea } from "@/components/ui";
import { relativeHe } from "@/lib/utils";

export interface FollowupQuestion { id: string; topic: string; text: string }
export interface FollowupCandidate { id: string; address: string; contactName: string | null; whatsappDigits: string | null }
export interface FollowupState { text: string; edited: boolean; generated: string; questionIds: string[]; createdAt: string; sentAt: string | null }

const MAX_LENGTH = 3000; // the server enforces the same limit
// a 44px bordered target on a phone, a plain text link from sm up
const PICK_BUTTON = "inline-flex min-h-11 items-center rounded-xl border border-ivory-300 bg-white px-3 text-sm font-medium text-forest-700 hover:underline sm:min-h-0 sm:border-0 sm:bg-transparent sm:px-0 sm:text-xs";

type ActionResult = { ok: true } | { error: string };

/**
 * The link to process 3: the student ticks questions, approves, and a follow-up message to the landlord is
 * built on the apartment card. The site never sends it.
 */
export function FollowupPanel({ analysisId, questions, candidates, linkedCandidateId, followup }: { analysisId: string; questions: FollowupQuestion[]; candidates: FollowupCandidate[]; linkedCandidateId: string | null; followup: FollowupState | null }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [picked, setPicked] = useState<string[]>(followup?.questionIds ?? questions.map((q) => q.id));
  const [candidateId, setCandidateId] = useState(linkedCandidateId ?? "");
  const [reselect, setReselect] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const act = (fn: () => Promise<ActionResult>, done?: () => void) => {
    setError(null);
    start(async () => {
      const r = await fn();
      if ("error" in r) setError(r.error);
      else done?.();
      router.refresh();
    });
  };
  const copy = async (text: string) => {
    let ok = false;
    try {
      await navigator.clipboard.writeText(text);
      ok = true;
    } catch {
      // the clipboard API is refused without permission or focus; the older selection copy often still works
      const area = document.createElement("textarea");
      area.value = text;
      area.setAttribute("readonly", "");
      area.style.position = "fixed";
      area.style.opacity = "0";
      document.body.appendChild(area);
      area.select();
      try { ok = document.execCommand("copy"); } catch { ok = false; }
      area.remove();
    }
    if (ok) { setCopied(true); setError(null); }
    else setError("ההעתקה נחסמה בדפדפן. אפשר לסמן את הטקסט ולהעתיק ידנית.");
  };

  if (questions.length === 0) return <p className="text-sm text-ink-700">הניתוח לא העלה שאלות לבעל הדירה.</p>;

  const linked = candidates.find((c) => c.id === linkedCandidateId) ?? null;
  const showDraft = followup && !reselect;

  if (showDraft) {
    const sent = Boolean(followup.sentAt);
    const whatsapp = linked?.whatsappDigits ? `https://wa.me/${linked.whatsappDigits}?text=${encodeURIComponent(followup.text)}` : null;
    return (
      <div className="space-y-3">
        {error && <p role="alert" className="rounded-xl border border-red-100 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
        <div className="flex flex-wrap items-center gap-2">
          {sent ? <Badge tone="blue"><CheckCheck size={12} /> סומנה כנשלחה {relativeHe(followup.sentAt!)}</Badge> : <Badge tone="amber">ממתינה לשליחה שלכם</Badge>}
          <Badge><span className="ltr">{followup.questionIds.length}</span> שאלות</Badge>
          {linked ? <Link prefetch={false} href={`/apartments/${linked.id}`} className="text-sm font-medium text-forest-700 hover:underline">כרטיס הדירה: {linked.address}</Link> : <span className="text-sm text-ink-500">לא שויכה לדירה</span>}
        </div>
        <div className="rounded-2xl rounded-tr-sm border border-forest-100 bg-forest-50 px-4 py-3">
          <div className="mb-1 flex items-center gap-2">
            <p className="text-[11px] font-semibold text-forest-700">{sent ? "ההודעה שנשלחה" : followup.edited ? "הודעת המשך בניסוח שלכם, טרם נשלחה" : "הודעת המשך, טרם נשלחה"}</p>
            {!sent && editing === null && <button type="button" onClick={() => setEditing(followup.text)} className="mr-auto inline-flex items-center gap-1 text-[11px] font-medium text-forest-700 hover:underline"><Pencil size={12} /> עריכה</button>}
          </div>
          {editing !== null ? (
            <div className="space-y-2">
              <Textarea value={editing} onChange={(e) => setEditing(e.target.value)} rows={9} maxLength={MAX_LENGTH} aria-label="נוסח הודעת ההמשך לבעל הדירה" className="bg-white text-sm leading-relaxed" />
              <div className="flex flex-wrap items-center gap-2">
                <Button size="sm" disabled={pending || editing.trim() === ""} onClick={() => act(() => saveFollowupTextAction(analysisId, editing), () => { setEditing(null); setCopied(false); })}>{pending ? "שומר…" : "שמירת הנוסח"}</Button>
                <Button size="sm" variant="ghost" disabled={pending} onClick={() => setEditing(null)}>ביטול</Button>
                <span className="ltr mr-auto text-[11px] text-ink-500">{editing.length}/{MAX_LENGTH}</span>
              </div>
            </div>
          ) : (
            <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-ink-900">{followup.text}</p>
          )}
          {!sent && editing === null && followup.edited && (
            <button type="button" disabled={pending} onClick={() => act(() => saveFollowupTextAction(analysisId, ""), () => setCopied(false))} className="mt-2 inline-flex items-center gap-1 text-[11px] text-ink-500 hover:text-forest-800 hover:underline"><RotateCcw size={11} /> חזרה לנוסח שהמערכת הכינה</button>
          )}
        </div>
        {editing === null && (
          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" variant="secondary" onClick={() => copy(followup.text)}>{copied ? <><Check size={14} /> הועתקה</> : <><Copy size={14} /> העתקת ההודעה</>}</Button>
            {!sent && whatsapp && <a href={whatsapp} target="_blank" rel="noreferrer" className="inline-flex h-8 items-center gap-1.5 rounded-xl bg-forest-800 px-3 text-sm font-medium text-white shadow-soft hover:bg-forest-700"><MessageCircle size={14} /> פתיחה בוואטסאפ</a>}
            {!sent && <Button size="sm" variant="soft" disabled={pending} onClick={() => act(() => setFollowupSentAction(analysisId, true))}><CheckCheck size={14} /> {pending ? "מסמן…" : "שלחתי, לסמן כנשלחה"}</Button>}
            {!sent && <Button size="sm" variant="ghost" disabled={pending} onClick={() => setReselect(true)}>בחירת שאלות מחדש</Button>}
            {sent && <button type="button" disabled={pending} onClick={() => act(() => setFollowupSentAction(analysisId, false))} className="text-xs text-ink-500 hover:text-forest-800 hover:underline">ביטול הסימון</button>}
            {!sent && <button type="button" disabled={pending} onClick={() => act(() => discardFollowupAction(analysisId))} className="mr-auto text-xs text-ink-500 hover:text-red-700 hover:underline">ביטול ההודעה</button>}
          </div>
        )}
        <p className="text-[11px] text-ink-500">האתר אינו שולח הודעות. אתם שולחים בעצמכם ומסמנים כאן. {linked ? "בכרטיס הדירה נפתחה משימה לשליחה, והיא נסגרת כשמסמנים שההודעה נשלחה." : ""}{!sent && !whatsapp && linked ? " לדירה אין מספר טלפון תקין, ולכן אין קישור לוואטסאפ." : ""}</p>
      </div>
    );
  }

  const toggle = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
  return (
    <div className="space-y-4">
      {error && <p role="alert" className="rounded-xl border border-red-100 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
      <div className="flex flex-wrap items-center gap-2 text-xs sm:gap-3">
        <span className="text-ink-500">נבחרו <span className="ltr">{picked.length}</span> מתוך <span className="ltr">{questions.length}</span></span>
        <button type="button" className={PICK_BUTTON} onClick={() => setPicked(questions.map((q) => q.id))}>בחירת הכול</button>
        <button type="button" className={PICK_BUTTON} onClick={() => setPicked([])}>ניקוי הבחירה</button>
      </div>
      <ol className="space-y-2">
        {questions.map((q, i) => (
          <li key={q.id}>
            <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-ivory-300 bg-white px-3 py-2.5 hover:bg-ivory-50">
              <input type="checkbox" className="mt-1 h-4 w-4 shrink-0 accent-forest-700" checked={picked.includes(q.id)} onChange={() => toggle(q.id)} />
              <span className="min-w-0 flex-1">
                <span className="block text-sm leading-relaxed text-ink-900"><span className="ltr text-ink-500">{i + 1}.</span> {q.text}</span>
                <span className="mt-0.5 block text-[11px] text-ink-500">{q.topic}</span>
              </span>
            </label>
          </li>
        ))}
      </ol>
      {candidates.length > 0 && (
        <div className="max-w-md">
          <Label htmlFor="followup-candidate">לכרטיס של איזו דירה להעביר את השאלות?</Label>
          <Select id="followup-candidate" value={candidateId} onChange={(e) => setCandidateId(e.target.value)}>
            <option value="">בלי כרטיס דירה (רק כאן)</option>
            {candidates.map((c) => <option key={c.id} value={c.id}>{c.address}{c.contactName ? ` · ${c.contactName}` : ""}</option>)}
          </Select>
        </div>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <Button disabled={pending || picked.length === 0} onClick={() => act(() => prepareFollowupAction(analysisId, { questionIds: picked, candidateId: candidateId || null }), () => { setReselect(false); setCopied(false); })}>{pending ? "מכין…" : "אישור והכנת הודעת המשך"}</Button>
        {reselect && <Button variant="ghost" disabled={pending} onClick={() => setReselect(false)}>ביטול</Button>}
      </div>
      <p className="text-xs text-ink-500">ההודעה נבנית מהשאלות שסימנתם, ואפשר לערוך אותה לפני השליחה. שום דבר לא נשלח לבעל הדירה בלי שתשלחו בעצמכם.</p>
    </div>
  );
}

/** Deletes one analysis after a second click. */
export function DeleteAnalysisButton({ analysisId }: { analysisId: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!confirm) return <Button variant="ghost" size="sm" onClick={() => setConfirm(true)}><Trash2 size={14} /> מחיקת הניתוח</Button>;
  return (
    <span className="inline-flex flex-wrap items-center gap-2 text-sm">
      {error ? <span className="text-red-700">{error}</span> : <span className="text-ink-700">למחוק את הניתוח? אי אפשר לשחזר.</span>}
      <Button variant="danger" size="sm" disabled={pending} onClick={() => start(async () => { const r = await deleteAnalysisAction(analysisId); if ("error" in r) setError(r.error); else { router.push("/contracts"); router.refresh(); } })}>{pending ? "מוחק…" : "כן, למחוק"}</Button>
      <Button variant="ghost" size="sm" disabled={pending} onClick={() => setConfirm(false)}>ביטול</Button>
    </span>
  );
}
