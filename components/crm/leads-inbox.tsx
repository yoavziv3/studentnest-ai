"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { BedDouble, Ruler, Phone, Plus, X, Inbox, PhoneOff } from "lucide-react";
import { addLeadAction, dismissLeadAction } from "@/lib/actions";
import { Badge, Button, Card, CardBody, CardHeader } from "@/components/ui";
import { fmtMoney, relativeHe } from "@/lib/utils";

export interface LeadData {
  id: string;
  address: string;
  city: string | null;
  monthlyRent: number | null;
  roomCount: number | null;
  sqm: number | null;
  contactName: string | null;
  contactPhone: string | null;
  phoneRecognized: boolean;
  tags: string[];
  description: string | null;
  createdAt: string;
}

/** Listings delivered by the apartment-discovery process. Nothing here is a CRM card until the student adds it. */
export function LeadsInbox({ leads }: { leads: LeadData[] }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  if (leads.length === 0) return null;
  const run = (id: string, fn: () => Promise<unknown>) => {
    setBusy(id);
    setError(null);
    start(async () => {
      const r = await fn();
      if (r && typeof r === "object" && "error" in r) setError(String((r as { error: unknown }).error));
      setBusy(null);
      router.refresh();
    });
  };
  return (
    <Card className="mb-6 fade-up">
      <CardHeader icon={<Inbox size={20} />} title={<span className="flex items-center gap-2">דירות חדשות <Badge tone="dark">{leads.length}</Badge></span>} subtitle="מודעות שהגיעו מתהליך איתור הדירות. דירה נכנסת ללוח רק אחרי שבחרתם להוסיף אותה למעקב." />
      <CardBody>
        {error && <p className="mb-3 rounded-xl bg-red-50 border border-red-100 px-3 py-2 text-sm text-red-700">{error}</p>}
        <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {leads.map((l) => (
            <li key={l.id} className="flex flex-col rounded-xl border border-ivory-300 bg-white p-3">
              <div className="flex items-start justify-between gap-2">
                <p className="font-semibold leading-tight break-words">{l.address}</p>
                <span className="shrink-0 text-[11px] text-ink-500">{relativeHe(l.createdAt)}</span>
              </div>
              <p className="mt-1 font-bold text-forest-800 leading-tight"><span className="ltr">{fmtMoney(l.monthlyRent)}</span><span className="text-xs font-normal text-ink-500"> /חודש</span></p>
              <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-700">
                {l.roomCount != null && <span className="flex items-center gap-1"><BedDouble size={13} /> <span className="ltr">{l.roomCount}</span> חדרים</span>}
                {l.sqm != null && <span className="flex items-center gap-1"><Ruler size={13} /> <span className="ltr">{l.sqm}</span> מ״ר</span>}
                {(l.contactName || l.contactPhone) && (
                  <span className="flex items-center gap-1">
                    {l.contactPhone && !l.phoneRecognized ? <PhoneOff size={13} className="text-amber-700" /> : <Phone size={13} />}
                    {l.contactName ?? ""} {l.contactPhone && <span className="ltr">{l.contactPhone}</span>}
                  </span>
                )}
              </div>
              {l.contactPhone && !l.phoneRecognized && <p className="mt-1 text-[11px] text-amber-800">מספר הטלפון לא זוהה כמספר תקין, ולכן לא יקושר לשיחת וואטסאפ.</p>}
              {l.tags.length > 0 && <div className="mt-2 flex flex-wrap gap-1">{l.tags.map((t) => <Badge key={t}>{t}</Badge>)}</div>}
              {l.description && (
                <details className="mt-2 text-xs text-ink-500">
                  <summary className="cursor-pointer text-forest-700">המודעה המקורית</summary>
                  <p className="mt-1 whitespace-pre-wrap break-words text-ink-700">{l.description}</p>
                </details>
              )}
              <div className="mt-auto flex items-center gap-2 pt-3">
                <Button size="sm" disabled={pending} onClick={() => run(l.id, () => addLeadAction(l.id))}><Plus size={14} /> {busy === l.id ? "מוסיף…" : "הוסף למעקב"}</Button>
                <Button size="sm" variant="ghost" disabled={pending} onClick={() => run(l.id, () => dismissLeadAction(l.id))}><X size={14} /> לא רלוונטי</Button>
              </div>
            </li>
          ))}
        </ul>
      </CardBody>
    </Card>
  );
}
