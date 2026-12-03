"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Home, Search, LayoutGrid, Sparkles, FileText, Settings, Bell, LogOut, GraduationCap } from "lucide-react";
import { cn } from "@/lib/utils";

const TABS = [
  { href: "/", label: "סקירה כללית", icon: Home },
  { href: "/discover", label: "חיפוש דירות", icon: Search },
  { href: "/apartments", label: "הדירות שלי", icon: LayoutGrid },
  { href: "/assistant", label: "העוזר האישי", icon: Sparkles },
  { href: "/contracts", label: "ניתוח חוזים", icon: FileText },
  { href: "/settings", label: "הגדרות וחיבורים", icon: Settings },
];

export function TopNav({ userName, unread }: { userName: string; unread: number }) {
  const path = usePathname();
  return (
    <header className="sticky top-0 z-40 bg-forest-800 text-white shadow-soft">
      <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between gap-4 px-4 sm:px-6">
        <Link prefetch={false} href="/" className="flex items-center gap-2.5 shrink-0">
          <span className="grid h-9 w-9 place-items-center rounded-xl bg-white/10 ring-1 ring-white/15"><GraduationCap size={20} /></span>
          <span className="text-lg font-bold tracking-tight">StudentNest <span className="font-light">AI</span></span>
        </Link>
        <nav className="hidden lg:flex items-center gap-1" aria-label="ניווט ראשי">
          {TABS.map((t) => {
            const active = t.href === "/" ? path === "/" : path.startsWith(t.href);
            const Icon = t.icon;
            return (
              <Link prefetch={false} key={t.href} href={t.href} className={cn("flex items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-medium transition-colors", active ? "bg-white/15 text-white" : "text-white/75 hover:bg-white/10 hover:text-white")}>
                <Icon size={16} />
                {t.label}
              </Link>
            );
          })}
        </nav>
        <div className="flex items-center gap-2">
          <Link prefetch={false} href="/settings#notifications" className="relative grid h-9 w-9 place-items-center rounded-xl hover:bg-white/10" aria-label="התראות">
            <Bell size={18} />
            {unread > 0 && <span className="absolute top-1.5 left-1.5 grid min-w-4 h-4 place-items-center rounded-full bg-amber-400 px-1 text-[10px] font-bold text-forest-900 ltr">{unread}</span>}
          </Link>
          <div className="hidden sm:flex items-center gap-2 rounded-xl bg-white/10 px-2.5 py-1.5">
            <span className="grid h-7 w-7 place-items-center rounded-full bg-forest-300 text-forest-900 text-sm font-bold">{userName.slice(0, 1)}</span>
            <span className="text-sm">{userName}</span>
          </div>
          <form action="/api/auth/logout" method="post">
            <button className="grid h-9 w-9 place-items-center rounded-xl hover:bg-white/10" aria-label="התנתקות" title="התנתקות"><LogOut size={17} /></button>
          </form>
        </div>
      </div>
      <nav className="lg:hidden flex overflow-x-auto scroll-thin gap-1 px-3 pb-2" aria-label="ניווט ראשי">
        {TABS.map((t) => {
          const active = t.href === "/" ? path === "/" : path.startsWith(t.href);
          return (
            <Link prefetch={false} key={t.href} href={t.href} className={cn("shrink-0 rounded-lg px-3 py-1.5 text-xs font-medium", active ? "bg-white/15" : "text-white/75")}>{t.label}</Link>
          );
        })}
      </nav>
    </header>
  );
}
