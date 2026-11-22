import { Badge } from "@/components/ui";
import { Radio, FlaskConical, Unplug, AlertTriangle, Ban } from "lucide-react";

/** Accurate Live / Demo / Disconnected indicator. Never shows "Live" for fixture data. */
export function ModeBadge({ state }: { state: string }) {
  switch (state) {
    case "connected":
      return <Badge tone="green"><Radio size={12} /> חי</Badge>;
    case "demo":
      return <Badge tone="amber"><FlaskConical size={12} /> דמו</Badge>;
    case "needs_setup":
      return <Badge tone="blue"><AlertTriangle size={12} /> דורש הגדרה</Badge>;
    case "permission_denied":
    case "subscription_ended":
      return <Badge tone="red"><Ban size={12} /> אין הרשאה</Badge>;
    case "rate_limited":
      return <Badge tone="amber"><AlertTriangle size={12} /> מגבלת קצב</Badge>;
    case "offline":
      return <Badge tone="red"><Unplug size={12} /> לא מקוון</Badge>;
    case "unsupported":
      return <Badge tone="neutral"><Ban size={12} /> לא נתמך</Badge>;
    default:
      return <Badge tone="neutral"><Unplug size={12} /> מנותק</Badge>;
  }
}

export function ComingSoon({ className = "" }: { className?: string }) {
  return <Badge tone="amber" className={className}>בקרוב</Badge>;
}
