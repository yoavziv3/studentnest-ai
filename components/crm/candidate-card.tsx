"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { BedDouble, Ruler, CalendarClock, ClipboardCheck, Sparkles, MessageSquareText, GripVertical, MessageCircle, Home, PhoneOff, Trash2 } from "lucide-react";
import { ChatModal } from "./chat-modal";
import { deleteCandidateAction } from "@/lib/actions";
import { fmtDate, fmtMoney, cn, relativeHe } from "@/lib/utils";
import { Badge } from "@/components/ui";
import type { CandidateCardData } from "./types";

export function CandidateCard({ c, dragging, handleProps }: { c: CandidateCardData; dragging?: boolean; handleProps?: Record<string, unknown> }) {
  const [chatOpen, setChatOpen] = useState(false);
  const [deleting, startDelete] = useTransition();
  const router = useRouter();
  const remove = () => {
    if (!confirm(`למחוק את "${c.address}" לצמיתות?\nיימחקו גם ההודעות, המשימות וההיסטוריה שלה. אי אפשר לשחזר.`)) return;
    startDelete(async () => { const r = await deleteCandidateAction(c.id); if ("error" in r) alert(r.error); router.refresh(); });
  };
  return (
    <div className={cn("card p-3 overflow-hidden transition-shadow", deleting && "opacity-40 pointer-events-none", dragging && "shadow-soft ring-2 ring-forest-300 rotate-[0.5deg]")}>
      <div className="flex gap-3">
        {c.imageUrl ? <img src={c.imageUrl} alt="" className="h-[4.75rem] w-[4.75rem] shrink-0 rounded-lg object-cover bg-sage-200" /> : <div className="h-[4.75rem] w-[4.75rem] shrink-0 rounded-lg bg-sage-200 grid place-items-center text-forest-700"><Home size={22} /></div>}
        <div className="min-w-0 flex-1 overflow-hidden">
          <div className="flex items-start justify-between gap-1">
            <Link prefetch={false} href={`/apartments/${c.id}`} className="font-semibold leading-tight hover:text-forest-700 line-clamp-2 break-words">{c.address}</Link>
            {handleProps && <button {...handleProps} className="shrink-0 cursor-grab touch-none text-ink-300 hover:text-ink-500" aria-label="גרירה"><GripVertical size={16} /></button>}
          </div>
          <p className="text-xs text-ink-500 mt-0.5 truncate">{c.neighborhood ?? "באר שבע"}{c.landlordName ? ` · ${c.landlordName}` : ""}</p>
          <p className="mt-1 font-bold text-forest-800 leading-tight"><span className="ltr">{fmtMoney(c.monthlyRent)}</span><span className="text-xs font-normal text-ink-500"> /חודש</span></p>
        </div>
      </div>
      {(c.roomCount != null || c.sqm != null) && (
        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-700">
          {c.roomCount != null && <span className="flex items-center gap-1"><BedDouble size={13} /> <span className="ltr">{c.roomCount}</span> חדרים</span>}
          {c.sqm != null && <span className="flex items-center gap-1"><Ruler size={13} /> <span className="ltr">{c.sqm}</span> מ״ר</span>}
        </div>
      )}
      {c.status === "NEEDS_CONTACT" && (
        <p className="mt-2.5 flex items-start gap-1.5 rounded-lg bg-amber-50 px-2 py-1.5 text-xs text-amber-900">
          <PhoneOff size={13} className="mt-0.5 shrink-0" />
          <span>אין עדיין טלפון של בעל הדירה. {c.listingUrl ? <a href={c.listingUrl} target="_blank" rel="noreferrer" className="font-medium underline">פתחו את המודעה</a> : "פנו לבעל הדירה"}, צרו קשר ראשון והזינו את המספר בכרטיס.</span>
        </p>
      )}
      {c.lastSummary && (
        <p className="mt-2.5 flex items-start gap-1.5 rounded-lg bg-ivory-100 px-2 py-1.5 text-xs text-ink-700 line-clamp-2"><MessageSquareText size={13} className="mt-0.5 shrink-0 text-forest-600" />{c.lastSummary}</p>
      )}
      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-xs text-ink-500">
        <span className="flex items-center gap-1"><ClipboardCheck size={13} /> {c.openTasks ? `${c.openTasks} משימות` : "ללא משימות"}</span>
        <span className="flex items-center gap-1"><CalendarClock size={13} /> {c.viewingAt ? `${fmtDate(c.viewingAt, "EEE HH:mm")}${c.viewingConfirmed ? "" : " (טרם אושר)"}` : "ללא סיור"}</span>
      </div>
      <div className="mt-2.5 flex items-center justify-between gap-2">
        <button type="button" onClick={() => setChatOpen(true)} className="inline-flex items-center gap-1.5 rounded-lg bg-forest-50 px-2.5 py-1 text-xs font-medium text-forest-800 hover:bg-forest-100">
          <MessageCircle size={13} /> צ׳אט{c.messageCount ? ` (${c.messageCount})` : ""}
        </button>
        <span className="flex items-center gap-2">
          {c.lastMessageAt && <span className="text-[11px] text-ink-500">הודעה אחרונה {relativeHe(c.lastMessageAt)}</span>}
          {!dragging && <button type="button" onClick={remove} disabled={deleting} title="מחיקת הדירה" aria-label={`מחיקת הדירה ${c.address}`} className="rounded-lg p-1.5 text-ink-300 hover:bg-red-50 hover:text-red-700"><Trash2 size={14} /></button>}
        </span>
      </div>
      {c.pendingProposals > 0 && <Badge tone="amber" className="mt-2"><Sparkles size={11} /> {c.pendingProposals} הצעות AI לאישור</Badge>}
      {!dragging && <ChatModal candidateId={c.id} title={c.address} open={chatOpen} onClose={() => setChatOpen(false)} />}
    </div>
  );
}
