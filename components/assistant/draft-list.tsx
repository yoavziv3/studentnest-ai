"use client";
import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { BedDouble, Check, CheckCheck, Copy, ExternalLink, MessageCircle, Pencil, Phone, PhoneOff, Plus, RotateCcw } from "lucide-react";
import { addLeadAction, saveDraftAction, setDraftSentAction } from "@/lib/actions";
import { Badge, Button, Textarea } from "@/components/ui";
import { fmtMoney, relativeHe } from "@/lib/utils";
import { draftText, whatsappLink, type OutreachLead } from "@/lib/listings/outreach-view";

/** `phone` is the listing's number in international form, or null when the listing has no usable number. */
export interface DraftItem { lead: OutreachLead; phone: string | null }

const DRAFT_MAX_LENGTH = 1000; // the server enforces the same limit

/**
 * Process 2 drafts. The site never sends: the student may reword the text, copies it or opens WhatsApp,
 * sends it there, and then marks it here as sent.
 */
export function DraftList({ items }: { items: DraftItem[] }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [busy, setBusy] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<{ id: string; text: string } | null>(null);

  const copy = async (id: string, text: string) => {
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
    if (ok) { setCopied(id); setError(null); }
    else setError("ההעתקה נחסמה בדפדפן. אפשר לסמן את הטקסט ולהעתיק ידנית.");
  };
  /** Runs a server action for one card; returns to the caller whether it went through. */
  const act = (id: string, fn: () => Promise<unknown>, done?: () => void) => {
    setBusy(id);
    setError(null);
    start(async () => {
      const r = await fn();
      if (r && typeof r === "object" && "error" in r) setError(String((r as { error: unknown }).error));
      else done?.();
      setBusy(null);
      router.refresh();
    });
  };
  const add = (id: string) => act(id, () => addLeadAction(id));
  const save = (id: string, text: string) => act(id, () => saveDraftAction(id, text), () => { setEditing(null); setCopied(null); });
  const markSent = (id: string, sent: boolean) => act(id, () => setDraftSentAction(id, sent));

  return (
    <div className="space-y-3">
      {error && <p className="rounded-xl border border-red-100 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
      <ul className={items.length > 1 ? "grid grid-cols-1 gap-4 xl:grid-cols-2" : "grid grid-cols-1 gap-4"}>
        {items.map(({ lead: l, phone }) => {
          const text = draftText(l.outreach);
          const whatsapp = whatsappLink(phone, text);
          const sent = Boolean(l.outreach.sentAt);
          const edit = editing?.id === l.id ? editing : null;
          const working = pending && busy === l.id;
          return (
          <li key={l.id} className="flex flex-col rounded-2xl border border-ivory-300 bg-white p-4">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="green">התאמה <span className="ltr">{l.outreach.score ?? l.matchScore ?? "?"}/100</span></Badge>
              {sent ? <Badge tone="blue"><CheckCheck size={12} /> נשלחה</Badge> : l.state === "added" ? <Badge tone="blue"><Check size={12} /> במעקב</Badge> : <Badge tone="amber">ממתינה לשליחה</Badge>}
              <span className="mr-auto text-[11px] text-ink-500">{sent ? `סומנה כנשלחה ${relativeHe(l.outreach.sentAt!)}` : `הוכנה ${relativeHe(l.outreach.at)}`}</span>
            </div>
            <h3 className="mt-2 break-words text-base font-semibold text-ink-900">{l.address}{l.city ? <span className="text-sm font-normal text-ink-500"> · {l.city}</span> : null}</h3>
            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-700">
              <span className="font-semibold text-forest-800"><span className="ltr">{fmtMoney(l.monthlyRent)}</span> /חודש</span>
              {l.roomCount != null && <span className="flex items-center gap-1"><BedDouble size={13} /> <span className="ltr">{l.roomCount}</span> חדרים</span>}
              <span className="flex items-center gap-1">
                {whatsapp ? <Phone size={13} /> : <PhoneOff size={13} className="text-amber-700" />}
                {l.contactName ?? "בעל הדירה"} {l.contactPhone ? <span className="ltr">{l.contactPhone}</span> : <span className="text-amber-800">· אין טלפון במודעה</span>}
              </span>
            </div>

            <div className="mt-3 rounded-2xl rounded-tr-sm border border-forest-100 bg-forest-50 px-4 py-3">
              <div className="mb-1 flex items-center gap-2">
                <p className="text-[11px] font-semibold text-forest-700">{sent ? "ההודעה שנשלחה" : l.outreach.edited ? "טיוטה בניסוח שלכם, טרם נשלחה" : "טיוטה, טרם נשלחה"}</p>
                {!sent && !edit && (
                  <button type="button" onClick={() => setEditing({ id: l.id, text })} className="mr-auto inline-flex items-center gap-1 text-[11px] font-medium text-forest-700 hover:underline">
                    <Pencil size={12} /> עריכה
                  </button>
                )}
              </div>
              {edit ? (
                <div className="space-y-2">
                  <Textarea value={edit.text} onChange={(e) => setEditing({ id: l.id, text: e.target.value })} rows={5} maxLength={DRAFT_MAX_LENGTH} aria-label={`נוסח הפנייה לדירה ב${l.address}`} className="bg-white text-sm leading-relaxed" />
                  <div className="flex flex-wrap items-center gap-2">
                    <Button size="sm" disabled={working || edit.text.trim() === ""} onClick={() => save(l.id, edit.text)}>{working ? "שומר…" : "שמירת הנוסח"}</Button>
                    <Button size="sm" variant="ghost" disabled={working} onClick={() => setEditing(null)}>ביטול</Button>
                    <span className="ltr mr-auto text-[11px] text-ink-500">{edit.text.length}/{DRAFT_MAX_LENGTH}</span>
                  </div>
                </div>
              ) : (
                <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-ink-900">{text}</p>
              )}
              {!sent && !edit && l.outreach.edited && (
                <button type="button" disabled={working} onClick={() => save(l.id, "")} className="mt-2 inline-flex items-center gap-1 text-[11px] text-ink-500 hover:text-forest-800 hover:underline">
                  <RotateCcw size={11} /> חזרה לנוסח שהמערכת הכינה
                </button>
              )}
            </div>

            <div className="mt-auto flex flex-wrap items-center gap-2 pt-3">
              {!edit && (
                <Button size="sm" variant="secondary" onClick={() => copy(l.id, text)}>
                  {copied === l.id ? <><Check size={14} /> הועתקה</> : <><Copy size={14} /> {sent ? "העתקת ההודעה" : "העתקת הטיוטה"}</>}
                </Button>
              )}
              {!sent && !edit && whatsapp && (
                <a href={whatsapp} target="_blank" rel="noreferrer" className="inline-flex h-8 items-center gap-1.5 rounded-xl bg-forest-800 px-3 text-sm font-medium text-white shadow-soft hover:bg-forest-700">
                  <MessageCircle size={14} /> פתיחה בוואטסאפ
                </a>
              )}
              {!sent && !edit && <Button size="sm" variant="soft" disabled={pending} onClick={() => markSent(l.id, true)}><CheckCheck size={14} /> {working ? "מסמן…" : "שלחתי, לסמן כנשלחה"}</Button>}
              {!sent && !edit && l.state === "new" && <Button size="sm" variant="ghost" disabled={pending} onClick={() => add(l.id)}><Plus size={14} /> הוסף למעקב</Button>}
              {l.state === "added" && l.candidateId && <Link prefetch={false} href={`/apartments/${l.candidateId}`} className="inline-flex h-8 items-center rounded-xl bg-forest-100 px-3 text-sm font-medium text-forest-800 hover:bg-forest-200">לכרטיס הדירה</Link>}
              {sent && <button type="button" disabled={pending} onClick={() => markSent(l.id, false)} className="text-xs text-ink-500 hover:text-forest-800 hover:underline">{working ? "מבטל…" : "ביטול הסימון"}</button>}
              {l.sourceUrl && <a href={l.sourceUrl} target="_blank" rel="noreferrer" className="mr-auto inline-flex items-center gap-1 text-xs text-forest-700 hover:underline"><ExternalLink size={13} /> למודעה במקור</a>}
            </div>
            {!sent && <p className="mt-2 text-[11px] text-ink-500">סימון כנשלחה מוסיף את הדירה למעקב ומעביר אותה לשלב &quot;נוצר קשר&quot;.</p>}
            {l.description && (
              <details className="mt-2 text-xs text-ink-500">
                <summary className="cursor-pointer text-forest-700">המודעה המקורית</summary>
                <p className="mt-1 whitespace-pre-wrap break-words text-ink-700">{l.description}</p>
              </details>
            )}
            {!sent && !whatsapp && <p className="mt-2 text-[11px] text-amber-800">אין במודעה מספר טלפון תקין, ולכן אין קישור לוואטסאפ. אפשר להעתיק את הטיוטה ולשלוח דרך המודעה המקורית.</p>}
          </li>
          );
        })}
      </ul>
    </div>
  );
}
