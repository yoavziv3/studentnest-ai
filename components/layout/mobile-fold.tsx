"use client";
import { useState, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";

/**
 * On a phone the content starts folded behind one row, so a long form does not push the page's main
 * list two screens down. From the `lg` width up the content is always shown and the row is not rendered.
 */
export function MobileFold({ label, icon, children, className }: { label: string; icon?: ReactNode; children: ReactNode; className?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <div className={className}>
      <button type="button" aria-expanded={open} onClick={() => setOpen((o) => !o)}
        className="card flex min-h-12 w-full items-center gap-2 px-4 py-3 text-sm font-semibold text-ink-900 lg:hidden">
        {icon && <span className="text-forest-700">{icon}</span>}
        {label}
        <span className="mr-auto flex items-center gap-1 text-xs font-normal text-ink-500">{open ? "הסתרה" : "הצגה"} <ChevronDown size={16} className={open ? "rotate-180 transition-transform" : "transition-transform"} /></span>
      </button>
      <div className={open ? "mt-3 lg:mt-0" : "hidden lg:block"}>{children}</div>
    </div>
  );
}
