"use client";
import { useState, useTransition } from "react";
import { changePasswordAction } from "@/lib/actions";
import { Button, Field, Input } from "@/components/ui";

/** The account's own password. Changing it signs out every other browser that is signed in to the account. */
export function AccountPanel({ email, passwordMin }: { email: string; passwordMin: number }) {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const submit = (form: HTMLFormElement) => {
    const data = new FormData(form);
    const next = String(data.get("next") ?? "");
    if (next !== String(data.get("again") ?? "")) { setMsg({ ok: false, text: "שתי ההקלדות של הסיסמה החדשה אינן זהות" }); return; }
    start(async () => {
      const r = await changePasswordAction({ current: String(data.get("current") ?? ""), next }).catch(() => ({ error: "ההחלפה נכשלה, נסו שוב" }));
      if ("error" in r && r.error) { setMsg({ ok: false, text: r.error }); return; }
      form.reset();
      const n = ("signedOut" in r ? r.signedOut : 0) ?? 0;
      setMsg({ ok: true, text: n > 0 ? `הסיסמה הוחלפה. ${n} חיבורים אחרים לחשבון נותקו.` : "הסיסמה הוחלפה. לא היו חיבורים אחרים לחשבון." });
    });
  };

  return (
    <form onSubmit={(e) => { e.preventDefault(); submit(e.currentTarget); }} className="grid gap-3 sm:grid-cols-3">
      <p className="text-sm text-ink-700 sm:col-span-3">מחוברים כ-<span className="ltr font-medium">{email}</span>. החלפת הסיסמה מנתקת כל דפדפן אחר שמחובר לחשבון.</p>
      <Field label="סיסמה נוכחית"><Input name="current" type="password" dir="ltr" required autoComplete="current-password" /></Field>
      <Field label="סיסמה חדשה" hint={`לפחות ${passwordMin} תווים`}><Input name="next" type="password" dir="ltr" required minLength={passwordMin} autoComplete="new-password" /></Field>
      <Field label="הסיסמה החדשה שוב"><Input name="again" type="password" dir="ltr" required minLength={passwordMin} autoComplete="new-password" /></Field>
      <div className="flex flex-wrap items-center gap-3 sm:col-span-3">
        <Button type="submit" size="sm" disabled={pending}>{pending ? "מחליף…" : "החלפת סיסמה"}</Button>
        {msg && <p role="status" className={msg.ok ? "text-sm text-forest-800" : "text-sm text-red-700"}>{msg.text}</p>}
      </div>
    </form>
  );
}
