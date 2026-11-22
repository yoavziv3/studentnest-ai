"use client";
import Link from "next/link";
import { BedDouble, Ruler, CalendarClock, ClipboardCheck, Sparkles, MessageSquareText, GripVertical } from "lucide-react";
import { fmtDate, fmtMoney, cn } from "@/lib/utils";
import { Badge } from "@/components/ui";
import type { CandidateCardData } from "./types";

export function CandidateCard({ c, dragging, handleProps }: { c: CandidateCardData; dragging?: boolean; handleProps?: Record<string, unknown> }) {
  return (
    <div className={cn("card p-3 transition-shadow", dragging && "shadow-soft ring-2 ring-forest-300 rotate-[0.5deg]")}>
      <div className="flex gap-3">
        <img src={c.imageUrl ?? ""} alt="" className="h-20 w-24 shrink-0 rounded-lg object-cover bg-sage-200" />
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-1">
            <Link href={`/apartments/${c.id}`} className="font-semibold leading-tight hover:text-forest-700 line-clamp-2">{c.address}</Link>
            {handleProps && <button {...handleProps} className="cursor-grab touch-none text-ink-300 hover:text-ink-500 -ml-1" aria-label="גרירה"><GripVertical size={16} /></button>}
          </div>
          <p className="text-xs text-ink-500 mt-0.5">באר שבע{c.neighborhood ? ` · ${c.neighborhood}` : ""}{c.landlordName ? ` · ${c.landlordName}` : ""}</p>
          <div className="mt-1.5 flex items-center gap-3 text-xs text-ink-700">
            {c.roomCount != null && <span className="flex items-center gap-1"><BedDouble size={13} /> <span className="ltr">{c.roomCount}</span> חד׳</span>}
            {c.sqm != null && <span className="flex items-center gap-1"><Ruler size={13} /> <span className="ltr">{c.sqm}</span> מ״ר</span>}
            <span className="mr-auto font-bold text-forest-800 ltr">{fmtMoney(c.monthlyRent)}</span>
          </div>
        </div>
      </div>
      {c.lastSummary && (
        <p className="mt-2.5 flex items-start gap-1.5 rounded-lg bg-ivory-100 px-2 py-1.5 text-xs text-ink-700 line-clamp-2"><MessageSquareText size={13} className="mt-0.5 shrink-0 text-forest-600" />{c.lastSummary}</p>
      )}
      <div className="mt-2.5 flex items-center justify-between gap-2 text-xs text-ink-500">
        <span className="flex items-center gap-1"><ClipboardCheck size={13} /> {c.openTasks ? `${c.openTasks} משימות` : "ללא משימות"}</span>
        <span className="flex items-center gap-1"><CalendarClock size={13} /> {c.viewingAt ? `${fmtDate(c.viewingAt, "EEE HH:mm")}${c.viewingConfirmed ? "" : " (טרם אושר)"}` : "ללא סיור"}</span>
      </div>
      {c.pendingProposals > 0 && <Badge tone="amber" className="mt-2"><Sparkles size={11} /> {c.pendingProposals} הצעות AI לאישור</Badge>}
    </div>
  );
}
