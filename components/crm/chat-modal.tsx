"use client";
import { useEffect, useState } from "react";
import { ExternalLink, MessageCircle, RefreshCw } from "lucide-react";
import { Modal } from "@/components/ui/modal";
import { Button, EmptyState } from "@/components/ui";
import { cn, fmtDate } from "@/lib/utils";

interface ChatMsg { id: string; direction: string; sender: string; body: string; sentAt: string; provider: string }

export function ChatModal({ candidateId, title, open, onClose }: { candidateId: string; title: string; open: boolean; onClose: () => void }) {
  const [data, setData] = useState<{ phone: string | null; landlord: string | null; messages: ChatMsg[] } | null>(null);
  const [loading, setLoading] = useState(false);
  const load = async () => {
    setLoading(true);
    try {
      const r = await fetch(`/api/candidates/${candidateId}/chat`, { cache: "no-store" });
      if (r.ok) setData(await r.json());
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => {
    if (!open) return;
    const first = setTimeout(load, 0);
    const t = setInterval(load, 30_000);
    return () => { clearTimeout(first); clearInterval(t); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, candidateId]);
  const waLink = data?.phone ? `https://wa.me/${data.phone.replace(/\D/g, "")}` : null;
  return (
    <Modal open={open} onClose={onClose} title={<span className="flex items-center gap-2"><MessageCircle size={18} className="text-forest-700" /> הצ׳אט עם {data?.landlord ?? "בעל הדירה"} · {title}</span>} className="w-[min(94vw,680px)]">
      <div className="flex items-center justify-between gap-2 mb-3">
        <p className="text-xs text-ink-500">{data ? `${data.messages.length} הודעות · מתעדכן אוטומטית` : loading ? "טוען…" : ""}</p>
        <div className="flex gap-2">
          <Button size="sm" variant="ghost" onClick={load} disabled={loading}><RefreshCw size={14} className={loading ? "animate-spin" : ""} /></Button>
          {waLink && <a href={waLink} target="_blank" rel="noreferrer" className="inline-flex h-8 items-center gap-1.5 rounded-xl bg-forest-800 px-3 text-sm font-medium text-white hover:bg-forest-700"><ExternalLink size={14} /> פתיחה בוואטסאפ</a>}
        </div>
      </div>
      <div className="max-h-[60vh] overflow-y-auto scroll-thin rounded-xl bg-ivory-100 p-3 space-y-2">
        {data && data.messages.length === 0 && <EmptyState title="עדיין אין הודעות" body="כשתתכתבו עם בעל הדירה בוואטסאפ, השיחה תופיע כאן אוטומטית" />}
        {data?.messages.map((m) => (
          <div key={m.id} className={cn("flex", m.direction === "outbound" ? "justify-start" : "justify-end")}>
            <div className={cn("max-w-[85%] rounded-2xl px-3.5 py-2 text-sm shadow-sm", m.direction === "outbound" ? "bg-forest-800 text-white rounded-tl-sm" : "bg-white rounded-tr-sm")}>
              <p className="whitespace-pre-wrap">{m.body}</p>
              <p className={cn("mt-1 text-[11px]", m.direction === "outbound" ? "text-forest-200" : "text-ink-500")}>{m.direction === "outbound" ? "אני" : m.sender} · {fmtDate(m.sentAt, "d.M HH:mm")}</p>
            </div>
          </div>
        ))}
      </div>
    </Modal>
  );
}
