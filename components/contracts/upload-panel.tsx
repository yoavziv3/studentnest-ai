"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { FileText, FolderOpen, Loader2, UploadCloud, X } from "lucide-react";
import { Button, Label, Select } from "@/components/ui";
import { cn } from "@/lib/utils";

type Stage = "upload" | "file" | "model" | "checks";
const STAGES: { key: Stage; label: string; by: string }[] = [
  { key: "upload", label: "מעלה את הקובץ", by: "" },
  { key: "file", label: "בודק שהקובץ תקין וקורא את הטקסט שלו", by: "קוד" },
  { key: "model", label: "המודל קורא את החוזה ומחלץ את הסעיפים", by: "AI" },
  { key: "checks", label: "מאמת ציטוטים, קובע רמות תשומת לב ושומר", by: "קוד" },
];

export interface CandidateOption { id: string; address: string; waiting: boolean }

/** Process 4 upload: one PDF contract per run. The file goes to the server for the analysis and is not kept. */
export function UploadPanel({ candidates, defaultCandidateId, maxBytes, disabledReason }: { candidates: CandidateOption[]; defaultCandidateId: string | null; maxBytes: number; disabledReason: string | null }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [candidateId, setCandidateId] = useState(defaultCandidateId ?? "");
  const [stage, setStage] = useState<Stage | null>(null);
  const [seconds, setSeconds] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [over, setOver] = useState(false);
  const busy = stage !== null;
  const maxMb = Math.round(maxBytes / 1024 / 1024);

  useEffect(() => {
    if (!busy) return;
    const started = Date.now();
    const t = setInterval(() => setSeconds(Math.round((Date.now() - started) / 1000)), 1000);
    return () => clearInterval(t);
  }, [busy]);

  const pick = (f: File | null | undefined) => {
    if (!f) return;
    if (f.type !== "application/pdf" && !f.name.toLowerCase().endsWith(".pdf")) { setError("אפשר להעלות קובץ PDF בלבד."); return; }
    if (f.size > maxBytes) { setError(`הקובץ גדול מדי (עד ${maxMb}MB).`); return; }
    setError(null);
    setFile(f);
  };

  const analyze = async () => {
    if (!file || busy) return;
    setError(null);
    setSeconds(0);
    setStage("upload");
    try {
      const body = new FormData();
      body.set("file", file);
      if (candidateId) body.set("candidateId", candidateId);
      const res = await fetch("/api/contracts/analyze", { method: "POST", body });
      if (!res.ok || !res.body) {
        const j = (await res.json().catch(() => null)) as { error?: string } | null;
        throw new Error(j?.error === "unauthorized" ? "פג תוקף ההתחברות. התחברו מחדש ונסו שוב." : j?.error ?? "ההעלאה נכשלה. נסו שוב.");
      }
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let result: { ok: boolean; id?: string; error?: string } | null = null;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        let nl: number;
        while ((nl = buffer.indexOf("\n")) >= 0) {
          const line = buffer.slice(0, nl).trim();
          buffer = buffer.slice(nl + 1);
          if (!line) continue;
          const ev = JSON.parse(line) as { type: string; stage?: Stage; ok?: boolean; id?: string; error?: string };
          if (ev.type === "stage" && ev.stage) setStage(ev.stage);
          if (ev.type === "result") result = { ok: Boolean(ev.ok), id: ev.id, error: ev.error };
        }
      }
      if (!result) throw new Error("החיבור נקטע לפני שהניתוח הסתיים. בדקו ברשימת החוזים אם הוא נשמר, או נסו שוב.");
      if (!result.ok || !result.id) throw new Error(result.error ?? "הניתוח נכשל. נסו שוב.");
      router.push(`/contracts/${result.id}`);
      router.refresh();
    } catch (e) {
      setError((e as Error).message || "הניתוח נכשל. נסו שוב.");
      setStage(null);
    }
  };

  const current = stage ? STAGES.findIndex((s) => s.key === stage) : -1;

  return (
    <div className="space-y-4">
      <div
        onDragOver={(e) => { e.preventDefault(); if (!busy) setOver(true); }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => { e.preventDefault(); setOver(false); if (!busy) pick(e.dataTransfer.files?.[0]); }}
        className={cn("flex flex-col items-center rounded-2xl border-2 border-dashed px-4 py-7 text-center transition-colors", over ? "border-forest-500 bg-forest-50" : "border-sage-300 bg-ivory-50")}
      >
        <span className="grid h-14 w-14 place-items-center rounded-full bg-forest-100 text-forest-700"><UploadCloud size={28} /></span>
        <p className="mt-3 text-lg font-semibold text-ink-900">העלאת חוזה שכירות</p>
        <p className="mt-1 text-sm text-ink-500">גררו קובץ לכאן או בחרו קובץ. חוזה אחד בכל פעם.</p>
        <input ref={input} type="file" accept="application/pdf,.pdf" className="sr-only" aria-label="קובץ חוזה השכירות" disabled={busy} onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ""; }} />
        <Button type="button" variant="secondary" className="mt-4" disabled={busy} onClick={() => input.current?.click()}><FolderOpen size={16} /> בחירת קובץ</Button>
        <p className="mt-3 text-xs text-ink-500">קובץ PDF, עד <span className="ltr">{maxMb}MB</span></p>
      </div>

      {file && (
        <div className="flex items-center gap-3 rounded-xl border border-forest-200 bg-forest-50 px-3 py-2.5">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-white text-red-600"><FileText size={18} /></span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-semibold text-ink-900" dir="auto">{file.name}</span>
            <span className="ltr block text-right text-xs text-ink-500">{Math.max(1, Math.round(file.size / 1024))} KB</span>
          </span>
          {!busy && <button type="button" onClick={() => setFile(null)} aria-label="הסרת הקובץ" className="grid h-8 w-8 place-items-center rounded-lg text-ink-500 hover:bg-white"><X size={16} /></button>}
        </div>
      )}

      {candidates.length > 0 && (
        <div>
          <Label htmlFor="contract-candidate">לאיזו דירה שייך החוזה? (לא חובה)</Label>
          <Select id="contract-candidate" value={candidateId} disabled={busy} onChange={(e) => setCandidateId(e.target.value)}>
            <option value="">בלי שיוך לדירה</option>
            {candidates.map((c) => <option key={c.id} value={c.id}>{c.address}{c.waiting ? " · התקבל חוזה" : ""}</option>)}
          </Select>
          <p className="mt-1 text-xs text-ink-500">השיוך מציג את הניתוח בכרטיס הדירה, ומשם אפשר לשלוח את השאלות לבעל הדירה.</p>
        </div>
      )}

      {error && <p role="alert" className="rounded-xl border border-red-100 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
      {disabledReason && <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">{disabledReason}</p>}

      {busy ? (
        <div className="rounded-xl border border-ivory-300 bg-white p-3" role="status" aria-live="polite">
          <ol className="space-y-2">
            {STAGES.map((s, i) => (
              <li key={s.key} className={cn("flex items-center gap-2 text-sm", i < current ? "text-forest-700" : i === current ? "font-semibold text-ink-900" : "text-ink-300")}>
                {i === current ? <Loader2 size={15} className="shrink-0 animate-spin" /> : <span className={cn("grid h-[15px] w-[15px] shrink-0 place-items-center rounded-full text-[9px] font-bold", i < current ? "bg-forest-600 text-white" : "bg-ivory-200")}>{i < current ? "✓" : ""}</span>}
                <span>{s.label}</span>
              </li>
            ))}
          </ol>
          <p className="mt-2 text-xs text-ink-500">הניתוח נמשך בדרך כלל כדקה. <span className="ltr">{seconds}</span> שניות עד כה. אפשר להשאיר את העמוד פתוח.</p>
        </div>
      ) : (
        <Button type="button" className="w-full" disabled={!file || Boolean(disabledReason)} onClick={analyze}>ניתוח החוזה</Button>
      )}
      <p className="text-xs text-ink-500">הקובץ נשלח לניתוח ואינו נשמר באתר. נשמר רק הדוח שהופק ממנו, ואפשר למחוק אותו בכל רגע.</p>
    </div>
  );
}
