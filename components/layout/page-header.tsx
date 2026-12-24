import type { ReactNode } from "react";

export function PageHeader({ title, subtitle, icon, actions }: { title: string; subtitle?: string; icon?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4 mb-6">
      <div className="flex items-center gap-4">
        {icon && <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-forest-100 text-forest-700 shadow-soft">{icon}</span>}
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-ink-900">{title}</h1>
          {subtitle && <p className="text-ink-500 mt-1">{subtitle}</p>}
        </div>
      </div>
      {actions && <div className="flex items-center gap-2">{actions}</div>}
    </div>
  );
}

export function StatCard({ label, value, hint, icon, tone = "green" }: { label: string; value: ReactNode; hint?: ReactNode; icon: ReactNode; tone?: "green" | "amber" | "blue" | "violet" }) {
  const tones = { green: "bg-forest-100 text-forest-700", amber: "bg-amber-50 text-amber-700", blue: "bg-sky-50 text-sky-700", violet: "bg-violet-50 text-violet-700" };
  return (
    <div className="card p-5 flex items-start justify-between gap-3 fade-up">
      <div>
        <p className="text-sm text-ink-500">{label}</p>
        <p className="mt-1 text-3xl font-bold text-forest-800 ltr text-right">{value}</p>
        {hint && <p className="mt-1 text-xs text-ink-500">{hint}</p>}
      </div>
      <span className={`grid h-12 w-12 shrink-0 place-items-center rounded-2xl ${tones[tone]}`}>{icon}</span>
    </div>
  );
}

export function ComingSoonBanner({ text }: { text: string }) {
  return (
    <div className="mb-6 flex items-center gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-amber-900">
      <span className="rounded-full bg-amber-200 px-2.5 py-0.5 text-xs font-bold">בקרוב</span>
      <p className="text-sm">{text}</p>
    </div>
  );
}

/** A capability that runs for real: what is active, and where its limit is. */
export function ActiveBanner({ text }: { text: ReactNode }) {
  return (
    <div className="mb-6 flex items-center gap-3 rounded-2xl border border-forest-200 bg-forest-50 px-4 py-3 text-forest-900">
      <span className="rounded-full bg-forest-200 px-2.5 py-0.5 text-xs font-bold">פעיל</span>
      <p className="text-sm">{text}</p>
    </div>
  );
}
