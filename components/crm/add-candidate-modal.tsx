"use client";
import { useState, useTransition } from "react";
import { createCandidateAction, updateCandidateAction } from "@/lib/actions";
import { Modal } from "@/components/ui/modal";
import { Button, Field, Input, Textarea } from "@/components/ui";

export interface CandidateFormDefaults {
  address?: string; neighborhood?: string | null; monthlyRent?: number | null; roomCount?: number | null; sqm?: number | null; furnished?: boolean; listingSource?: string | null; listingUrl?: string | null; description?: string | null; imageUrl?: string | null; landlordName?: string; landlordPhone?: string | null; landlordEmail?: string | null; notes?: string | null;
}

export function AddCandidateModal({ open, onClose, candidateId, defaults }: { open: boolean; onClose: () => void; candidateId?: string; defaults?: CandidateFormDefaults }) {
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const d = defaults ?? {};
  return (
    <Modal open={open} onClose={onClose} title={candidateId ? "עריכת פרטי הדירה" : "הוספת דירה למעקב"} className="w-[min(94vw,760px)]">
      <form
        action={(fd) => start(async () => {
          setError(null);
          const r = candidateId ? await updateCandidateAction(candidateId, fd) : await createCandidateAction(fd);
          if (r && "error" in r && r.error) setError(r.error);
          else onClose();
        })}
        className="grid grid-cols-1 gap-4 sm:grid-cols-2"
      >
        <div className="sm:col-span-2"><Field label="כתובת *"><Input name="address" required defaultValue={d.address} placeholder="למשל: רחוב רגר 12" /></Field></div>
        <Field label="שכונה"><Input name="neighborhood" defaultValue={d.neighborhood ?? ""} placeholder="שכונה ד׳" /></Field>
        <Field label="שכר דירה חודשי (₪)"><Input name="monthlyRent" type="number" dir="ltr" min={0} defaultValue={d.monthlyRent ?? ""} /></Field>
        <Field label="מספר חדרים"><Input name="roomCount" type="number" dir="ltr" step="0.5" min={0} defaultValue={d.roomCount ?? ""} /></Field>
        <Field label="שטח (מ״ר)"><Input name="sqm" type="number" dir="ltr" min={0} defaultValue={d.sqm ?? ""} /></Field>
        <Field label="מקור המודעה"><Input name="listingSource" defaultValue={d.listingSource ?? ""} placeholder="יד2 / פייסבוק / חבר" /></Field>
        <Field label="קישור למודעה"><Input name="listingUrl" type="url" dir="ltr" defaultValue={d.listingUrl ?? ""} placeholder="https://" /></Field>
        <div className="sm:col-span-2"><Field label="תמונה (קישור)"><Input name="imageUrl" type="url" dir="ltr" defaultValue={d.imageUrl ?? ""} placeholder="https://" /></Field></div>
        <label className="flex items-center gap-2 text-sm sm:col-span-2"><input type="checkbox" name="furnished" defaultChecked={d.furnished} className="h-4 w-4 accent-forest-700" /> מרוהטת</label>
        <div className="sm:col-span-2"><Field label="תיאור"><Textarea name="description" defaultValue={d.description ?? ""} className="min-h-16" /></Field></div>
        <div className="sm:col-span-2 border-t border-ivory-200 pt-3 font-semibold text-sm">איש קשר (בעל הדירה)</div>
        <Field label="שם *"><Input name="landlordName" required defaultValue={d.landlordName} /></Field>
        <Field label="טלפון" hint="ישמש לזיהוי אוטומטי של שיחות וואטסאפ"><Input name="landlordPhone" dir="ltr" defaultValue={d.landlordPhone ?? ""} placeholder="050-1234567" /></Field>
        <Field label="אימייל" hint="ישמש לזיהוי אוטומטי של מיילים"><Input name="landlordEmail" type="email" dir="ltr" defaultValue={d.landlordEmail ?? ""} /></Field>
        <div className="sm:col-span-2"><Field label="הערות"><Textarea name="notes" defaultValue={d.notes ?? ""} className="min-h-16" /></Field></div>
        {error && <p className="sm:col-span-2 rounded-xl bg-red-50 border border-red-100 px-3 py-2 text-sm text-red-700">{error}</p>}
        <div className="sm:col-span-2 flex justify-start gap-2 pt-1">
          <Button type="submit" disabled={pending}>{pending ? "שומר…" : candidateId ? "שמירה" : "הוספה"}</Button>
          <Button type="button" variant="secondary" onClick={onClose}>ביטול</Button>
        </div>
      </form>
    </Modal>
  );
}
