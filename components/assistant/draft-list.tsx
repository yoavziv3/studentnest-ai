"use client";
import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { BedDouble, Check, Copy, ExternalLink, MessageCircle, Phone, PhoneOff, Plus } from "lucide-react";
import { addLeadAction } from "@/lib/actions";
import { Badge, Button } from "@/components/ui";
import { fmtMoney, relativeHe } from "@/lib/utils";
import type { OutreachLead } from "@/lib/listings/outreach-view";

export interface DraftItem { lead: OutreachLead; whatsapp: string | null }

/** Process 2 drafts. The site never sends: the student copies the text or opens WhatsApp and sends it there. */
export function DraftList({ items }: { items: DraftItem[] }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [busy, setBusy] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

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
  const add = (id: string) => {
    setBusy(id);
    setError(null);
    start(async () => {
      const r = await addLeadAction(id);
      if (r && typeof r === "object" && "error" in r) setError(String((r as { error: unknown }).error));
      setBusy(null);
      router.refresh();
    });
  };

  return (
    <div className="space-y-3">
      {error && <p className="rounded-xl border border-red-100 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
      <ul className={items.length > 1 ? "grid gap-4 xl:grid-cols-2" : "grid gap-4"}>
        {items.map(({ lead: l, whatsapp }) => (
          <li key={l.id} className="flex flex-col rounded-2xl border border-ivory-300 bg-white p-4">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="green">התאמה <span className="ltr">{l.outreach.score ?? l.matchScore ?? "?"}</span>/100</Badge>
              {l.state === "added" ? <Badge tone="blue"><Check size={12} /> במעקב</Badge> : <Badge tone="amber">ממתינה לשליחה</Badge>}
              <span className="mr-auto text-[11px] text-ink-500">הוכנה {relativeHe(l.outreach.at)}</span>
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
              <p className="mb-1 text-[11px] font-semibold text-forest-700">טיוטה, טרם נשלחה</p>
              <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-ink-900">{l.outreach.draft}</p>
            </div>

            <div className="mt-auto flex flex-wrap items-center gap-2 pt-3">
              <Button size="sm" variant="secondary" onClick={() => copy(l.id, l.outreach.draft ?? "")}>
                {copied === l.id ? <><Check size={14} /> הועתקה</> : <><Copy size={14} /> העתקת הטיוטה</>}
              </Button>
              {whatsapp && (
                <a href={whatsapp} target="_blank" rel="noreferrer" className="inline-flex h-8 items-center gap-1.5 rounded-xl bg-forest-800 px-3 text-sm font-medium text-white shadow-soft hover:bg-forest-700">
                  <MessageCircle size={14} /> פתיחה בוואטסאפ
                </a>
              )}
              {l.state === "new" && <Button size="sm" variant="soft" disabled={pending} onClick={() => add(l.id)}><Plus size={14} /> {busy === l.id ? "מוסיף…" : "הוסף למעקב"}</Button>}
              {l.state === "added" && l.candidateId && <Link prefetch={false} href={`/apartments/${l.candidateId}`} className="inline-flex h-8 items-center rounded-xl bg-forest-100 px-3 text-sm font-medium text-forest-800 hover:bg-forest-200">לכרטיס הדירה</Link>}
              {l.sourceUrl && <a href={l.sourceUrl} target="_blank" rel="noreferrer" className="mr-auto inline-flex items-center gap-1 text-xs text-forest-700 hover:underline"><ExternalLink size={13} /> למודעה במקור</a>}
            </div>
            {l.description && (
              <details className="mt-2 text-xs text-ink-500">
                <summary className="cursor-pointer text-forest-700">המודעה המקורית</summary>
                <p className="mt-1 whitespace-pre-wrap break-words text-ink-700">{l.description}</p>
              </details>
            )}
            {!whatsapp && <p className="mt-2 text-[11px] text-amber-800">אין במודעה מספר טלפון תקין, ולכן אין קישור לוואטסאפ. אפשר להעתיק את הטיוטה ולשלוח דרך המודעה המקורית.</p>}
          </li>
        ))}
      </ul>
    </div>
  );
}
