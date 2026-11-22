"use client";
import { useState, useTransition } from "react";
import { RefreshCw, KeyRound, Unplug, Plus, Trash2, Link2, RotateCcw, Check } from "lucide-react";
import { disconnectAction, linkConversationAction, markNotificationsReadAction, refreshChatsAction, removeAllowlistAction, resetDemoCursorAction, runSyncAction, saveCirclesKeyAction, toggleAllowlistAction, upsertAllowlistAction } from "@/lib/actions";
import { Button, Input, Select, Switch, Badge } from "@/components/ui";
import { fmtDate } from "@/lib/utils";

export interface AllowData { id: string; externalChatId: string; label: string; enabled: boolean; candidateId: string | null }
export interface CandOpt { id: string; label: string }

export function SyncControls({ connectionId, isMock, canSync, lastSyncedAt }: { connectionId: string; isMock: boolean; canSync: boolean; lastSyncedAt: string | null }) {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button size="sm" disabled={pending || !canSync} onClick={() => start(async () => { const r = await runSyncAction(connectionId); setMsg("error" in r ? `שגיאה: ${r.error}` : r.summary ?? "בוצע"); })}><RefreshCw size={14} className={pending ? "animate-spin" : ""} /> {isMock ? "הרצת סנכרון דמו" : "סנכרון עכשיו"}</Button>
      {isMock && <Button size="sm" variant="ghost" disabled={pending} onClick={() => start(async () => { await resetDemoCursorAction(connectionId); setMsg("הסמן אופס — הסנכרון הבא יקרא את כל קובצי הדוגמה מחדש (כפילויות ידולגו)"); })}><RotateCcw size={14} /> איפוס סמן</Button>}
      <span className="text-xs text-ink-500">{lastSyncedAt ? `סונכרן לאחרונה: ${fmtDate(lastSyncedAt)}` : "טרם סונכרן"}</span>
      {msg && <span className="text-xs text-forest-800 bg-forest-50 rounded-lg px-2 py-1">{msg}</span>}
    </div>
  );
}

export function CirclesKeyForm({ hasKey }: { hasKey: boolean }) {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);
  return (
    <form action={(fd) => start(async () => { const r = await saveCirclesKeyAction(fd); setMsg("error" in r ? r.error! : "המפתח נשמר (מוצפן) והחיבור נבדק בהצלחה"); })} className="space-y-2">
      <div className="flex gap-2">
        <Input name="apiKey" type="password" dir="ltr" placeholder={hasKey ? "מפתח שמור — הדביקו מפתח חדש להחלפה" : "circ_…"} className="flex-1" />
        <Button type="submit" disabled={pending}><KeyRound size={15} /> {hasKey ? "החלפה" : "חיבור"}</Button>
      </div>
      {msg && <p className="text-xs text-ink-700">{msg}</p>}
    </form>
  );
}

export function DisconnectButton({ connectionId, isMock }: { connectionId: string; isMock: boolean }) {
  const [pending, start] = useTransition();
  return (
    <Button size="sm" variant="danger" disabled={pending} onClick={() => { const del = confirm("למחוק גם את כל ההודעות שיובאו מחיבור זה? (ביטול = לנתק בלי למחוק)"); start(() => { disconnectAction(connectionId, del); }); }}><Unplug size={14} /> {isMock ? "ניקוי נתוני דמו" : "ניתוק"}</Button>
  );
}

export function AllowlistEditor({ connectionId, items, candidates, discovered }: { connectionId: string; items: AllowData[]; candidates: CandOpt[]; discovered: { externalChatId: string; title: string; access?: string }[] }) {
  const [pending, start] = useTransition();
  const [adding, setAdding] = useState(false);
  const known = new Set(items.map((i) => i.externalChatId));
  return (
    <div className="space-y-3">
      <ul className="divide-y divide-ivory-200 rounded-xl border border-ivory-200">
        {items.map((a) => (
          <li key={a.id} className="flex flex-wrap items-center gap-3 px-3 py-2.5 text-sm">
            <Switch checked={a.enabled} disabled={pending} onChange={(v) => start(() => { toggleAllowlistAction(a.id, v); })} label="הרשאת קריאה" />
            <div className="min-w-0 flex-1">
              <p className="font-medium truncate">{a.label}</p>
              <p className="text-xs text-ink-500 ltr text-right truncate">{a.externalChatId}</p>
            </div>
            <Select value={a.candidateId ?? ""} disabled={pending} onChange={(e) => start(() => { upsertAllowlistAction(connectionId, a.externalChatId, a.label, e.target.value || null); })} className="w-56 h-9 py-1">
              <option value="">שיוך אוטומטי לפי טלפון/אימייל</option>
              {candidates.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
            </Select>
            <button disabled={pending} onClick={() => start(() => { removeAllowlistAction(a.id); })} className="text-ink-300 hover:text-red-600" aria-label="הסרה"><Trash2 size={15} /></button>
          </li>
        ))}
        {items.length === 0 && <li className="px-3 py-4 text-sm text-ink-500">לא אושרו שיחות. שום הודעה לא תיקרא עד שתאשרו שיחה ספציפית.</li>}
      </ul>
      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" variant="secondary" disabled={pending} onClick={() => start(() => { refreshChatsAction(connectionId); })}><RefreshCw size={14} /> טעינת רשימת שיחות מהספק</Button>
        <Button size="sm" variant="ghost" onClick={() => setAdding((v) => !v)}><Plus size={14} /> הוספה ידנית</Button>
      </div>
      {discovered.filter((d) => !known.has(d.externalChatId)).length > 0 && (
        <div className="rounded-xl bg-ivory-100 p-3">
          <p className="text-xs font-medium text-ink-700 mb-2">שיחות שהספק חושף ושעדיין לא אושרו (אישור = הרשאה לקרוא את השיחה הזו בלבד):</p>
          <ul className="space-y-1.5">
            {discovered.filter((d) => !known.has(d.externalChatId)).map((d) => (
              <li key={d.externalChatId} className="flex items-center gap-2 text-sm">
                <span className="flex-1 truncate">{d.title} {d.access && <Badge>{d.access === "read only" ? "קריאה בלבד" : d.access === "read and send" ? "קריאה ושליחה" : d.access}</Badge>}</span>
                <Button size="sm" variant="soft" disabled={pending} onClick={() => start(() => { upsertAllowlistAction(connectionId, d.externalChatId, d.title, null); })}><Check size={13} /> אישור קריאה</Button>
              </li>
            ))}
          </ul>
        </div>
      )}
      {adding && (
        <form action={(fd) => start(async () => { await upsertAllowlistAction(connectionId, String(fd.get("chat")), String(fd.get("label")) || String(fd.get("chat")), String(fd.get("cand")) || null); setAdding(false); })} className="flex flex-wrap gap-2">
          <Input name="chat" dir="ltr" placeholder="מזהה שיחה / chat_ref / כתובת אימייל" required className="flex-1 min-w-48" />
          <Input name="label" placeholder="שם לתצוגה" className="w-44" />
          <Select name="cand" className="w-52"><option value="">שיוך אוטומטי</option>{candidates.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}</Select>
          <Button size="md" type="submit" disabled={pending}>הוספה</Button>
        </form>
      )}
    </div>
  );
}

export function ReviewQueue({ conversations, candidates }: { conversations: { id: string; title: string; provider: string; counterpart: string | null; lastBody: string | null; lastAt: string | null }[]; candidates: CandOpt[] }) {
  const [pending, start] = useTransition();
  if (conversations.length === 0) return <p className="text-sm text-ink-500">אין שיחות שממתינות לשיוך. כל ההודעות שנקלטו שויכו לדירה.</p>;
  return (
    <ul className="space-y-2">
      {conversations.map((c) => (
        <li key={c.id} className="rounded-xl border border-amber-200 bg-amber-50/50 p-3 text-sm">
          <div className="flex flex-wrap items-center gap-2">
            <Link2 size={15} className="text-amber-700" />
            <span className="font-medium">{c.title}</span>
            <span className="text-xs text-ink-500 ltr">{c.counterpart}</span>
            <Badge>{c.provider.includes("gmail") ? "אימייל" : "וואטסאפ"}</Badge>
            <Select disabled={pending} defaultValue="" onChange={(e) => { if (e.target.value) start(() => { linkConversationAction(c.id, e.target.value); }); }} className="mr-auto w-60 h-9 py-1">
              <option value="">שיוך לדירה…</option>
              {candidates.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}
            </Select>
          </div>
          {c.lastBody && <p className="mt-2 text-ink-700 bg-white rounded-lg px-3 py-2">״{c.lastBody}״ <span className="text-xs text-ink-500">({c.lastAt ? fmtDate(c.lastAt) : ""})</span></p>}
        </li>
      ))}
    </ul>
  );
}

export function MarkReadButton() {
  const [pending, start] = useTransition();
  return <Button size="sm" variant="ghost" disabled={pending} onClick={() => start(() => { markNotificationsReadAction(); })}>סימון הכל כנקרא</Button>;
}
