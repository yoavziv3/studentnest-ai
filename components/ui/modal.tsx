"use client";
import * as React from "react";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";

export function Modal({ open, onClose, title, children, className }: { open: boolean; onClose: () => void; title: React.ReactNode; children: React.ReactNode; className?: string }) {
  const ref = React.useRef<HTMLDialogElement>(null);
  React.useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog ref={ref} onClose={onClose} onClick={(e) => { if (e.target === ref.current) onClose(); }}
      className={cn("m-auto w-[min(92vw,640px)] rounded-2xl border border-ivory-300 bg-white p-0 shadow-soft text-ink-900", className)} dir="rtl">
      <div className="flex items-center justify-between border-b border-ivory-200 px-5 py-4">
        <h3 className="text-lg font-semibold">{title}</h3>
        <button onClick={onClose} className="rounded-lg p-1.5 text-ink-500 hover:bg-ivory-100" aria-label="סגירה"><X size={18} /></button>
      </div>
      <div className="px-5 py-4">{children}</div>
    </dialog>
  );
}
