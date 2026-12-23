"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { changeEmailAction, changePasswordAction } from "@/lib/actions";
import { Button, Field, Input } from "@/components/ui";

/**
 * The account's own e-mail and password. Changing the password signs out every other browser that is
 * signed in to the account; changing the e-mail asks for the password again.
 */
export function AccountPanel({ email, passwordMin }: { email: string; passwordMin: number }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [mailMsg, setMailMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const submitEmail = (form: HTMLFormElement) => {
    const data = new FormData(form);
    start(async () => {
      const r = await changeEmailAction({ email: String(data.get("email") ?? ""), password: String(data.get("password") ?? "") }).catch(() => ({ error: "השינוי נכשל, נסו שוב" }));
      if ("error" in r && r.error) { setMailMsg({ ok: false, text: r.error }); return; }
      form.reset();
      setMailMsg({ ok: true, text: "כתובת המייל הוחלפה. מהכניסה הבאה מתחברים איתה." });
      router.refresh();
    });
  };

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
    <div className="space-y-5">
    <form onSubmit={(e) => { e.preventDefault(); submitEmail(e.currentTarget); }} className="grid grid-cols-1 gap-3 sm:grid-cols-3">
      <p className="text-sm text-ink-700 sm:col-span-3">מחוברים כ-<span className="ltr font-medium">{email}</span>. זו הכתובת שאיתה נכנסים לאתר.</p>
      <Field label="כתובת מייל חדשה"><Input name="email" type="email" dir="ltr" required maxLength={200} autoComplete="email" placeholder="you@example.com" /></Field>
      <Field label="הסיסמה, לאישור"><Input name="password" type="password" dir="ltr" required autoComplete="current-password" /></Field>
      <div className="flex flex-wrap items-end gap-3 sm:col-span-3">
        <Button type="submit" size="sm" variant="secondary" disabled={pending}>{pending ? "מחליף…" : "החלפת כתובת המייל"}</Button>
        {mailMsg && <p role="status" className={mailMsg.ok ? "text-sm text-forest-800" : "text-sm text-red-700"}>{mailMsg.text}</p>}
      </div>
    </form>
    <form onSubmit={(e) => { e.preventDefault(); submit(e.currentTarget); }} className="grid grid-cols-1 gap-3 border-t border-ivory-300 pt-5 sm:grid-cols-3">
      <p className="text-sm text-ink-700 sm:col-span-3">החלפת הסיסמה מנתקת כל דפדפן אחר שמחובר לחשבון.</p>
      <Field label="סיסמה נוכחית"><Input name="current" type="password" dir="ltr" required autoComplete="current-password" /></Field>
      <Field label="סיסמה חדשה" hint={`לפחות ${passwordMin} תווים`}><Input name="next" type="password" dir="ltr" required minLength={passwordMin} autoComplete="new-password" /></Field>
      <Field label="הסיסמה החדשה שוב"><Input name="again" type="password" dir="ltr" required minLength={passwordMin} autoComplete="new-password" /></Field>
      <div className="flex flex-wrap items-center gap-3 sm:col-span-3">
        <Button type="submit" size="sm" disabled={pending}>{pending ? "מחליף…" : "החלפת סיסמה"}</Button>
        {msg && <p role="status" className={msg.ok ? "text-sm text-forest-800" : "text-sm text-red-700"}>{msg.text}</p>}
      </div>
    </form>
    </div>
  );
}
