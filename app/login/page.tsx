import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { GraduationCap } from "lucide-react";
import { prisma } from "@/lib/db";
import { createSession, getCurrentUser, hashPassword, verifyPassword } from "@/lib/auth";
import { PASSWORD_MIN, registrationCodeMatches, registrationMode, withinLimit } from "@/lib/auth/limits";
import { Button, Field, Input } from "@/components/ui";

async function login(formData: FormData) {
  "use server";
  const email = String(formData.get("email") || "").trim().toLowerCase();
  const password = String(formData.get("password") || "");
  const mode = String(formData.get("mode") || "login");
  if (!email || password.length < 6) redirect("/login?error=invalid");
  // Slows password guessing: a few attempts a minute for one address and for one network address.
  const ip = (await headers()).get("cf-connecting-ip") ?? "local";
  if (!(await withinLimit("LOGIN_LIMITER", `email:${email}`)) || !(await withinLimit("LOGIN_LIMITER", `ip:${ip}`))) redirect(`/login?error=wait${mode === "register" ? "&mode=register" : ""}`);
  if (mode === "register") {
    const reg = registrationMode();
    if (reg === "closed") redirect("/login?error=closed");
    if (reg === "code" && !registrationCodeMatches(String(formData.get("code") || "").trim())) redirect("/login?error=code&mode=register");
    if (password.length < PASSWORD_MIN) redirect("/login?error=short&mode=register");
    const name = String(formData.get("name") || "").trim() || email.split("@")[0];
    const exists = await prisma.user.findUnique({ where: { email } });
    if (exists) redirect("/login?error=exists");
    const u = await prisma.user.create({ data: { email, name, passwordHash: await hashPassword(password) } });
    for (const p of ["mock_whatsapp", "mock_gmail", "circles", "gmail", "mac_whatsapp", "make"]) {
      await prisma.connection.create({ data: { userId: u.id, provider: p, state: p.startsWith("mock") ? "demo" : "disconnected" } });
    }
    await createSession(u.id);
    redirect("/");
  }
  const u = await prisma.user.findUnique({ where: { email } });
  if (!u || !(await verifyPassword(password, u.passwordHash))) redirect("/login?error=bad");
  await createSession(u.id);
  redirect("/");
}

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string; mode?: string }> }) {
  if (await getCurrentUser()) redirect("/");
  const { error, mode } = await searchParams;
  const reg = registrationMode();
  const register = mode === "register" && reg !== "closed";
  const showDemo = process.env.NODE_ENV !== "production"; // the seeded demo user exists only in local development
  const msg = ({
    bad: "אימייל או סיסמה שגויים",
    exists: "כבר קיים משתמש עם האימייל הזה",
    invalid: "נא למלא אימייל וסיסמה",
    short: `הסיסמה צריכה להיות באורך ${PASSWORD_MIN} תווים לפחות`,
    wait: "יותר מדי ניסיונות. נסו שוב בעוד דקה.",
    closed: "ההרשמה לאתר סגורה כרגע.",
    code: "קוד ההזמנה אינו נכון",
  } as Record<string, string>)[error ?? ""] ?? null;
  return (
    <main className="min-h-screen grid lg:grid-cols-2">
      <section className="hidden lg:flex flex-col justify-between bg-forest-800 text-white p-12 relative overflow-hidden">
        <div className="absolute -left-24 -bottom-24 h-96 w-96 rounded-full bg-forest-600/40 blur-3xl" />
        <div className="absolute -right-10 top-10 h-64 w-64 rounded-full bg-forest-400/20 blur-3xl" />
        <div className="flex items-center gap-3 relative">
          <span className="grid h-11 w-11 place-items-center rounded-2xl bg-white/10 ring-1 ring-white/15"><GraduationCap size={24} /></span>
          <span className="text-2xl font-bold">StudentNest <span className="font-light">AI</span></span>
        </div>
        <div className="relative max-w-md">
          <h2 className="text-4xl font-bold leading-tight">כל חיפוש הדירה שלך, במקום אחד.</h2>
          <p className="mt-4 text-forest-200 text-lg">מעקב אחר דירות, שיחות עם בעלי דירות, משימות ותזכורות — עם עוזר AI שמסכם ומציע, ואתם מאשרים.</p>
        </div>
        <p className="relative text-sm text-forest-300">באר שבע · אוניברסיטת בן-גוריון · פרויקט קורס יסודות מערכות מידע</p>
      </section>
      <section className="flex items-center justify-center p-6 sm:p-12">
        <div className="w-full max-w-sm fade-up">
          <h1 className="text-2xl font-bold">{register ? "יצירת חשבון" : "התחברות"}</h1>
          <p className="text-ink-500 mt-1 text-sm">{register ? "חשבון חדש ל-StudentNest AI" : "ברוכים השבים"}</p>
          <form action={login} className="mt-6 space-y-4">
            <input type="hidden" name="mode" value={register ? "register" : "login"} />
            {register && <Field label="שם"><Input name="name" placeholder="השם שלך" /></Field>}
            <Field label="אימייל"><Input name="email" type="email" dir="ltr" required placeholder="you@example.com" defaultValue={!register && showDemo ? "demo@studentnest.local" : ""} /></Field>
            <Field label="סיסמה"><Input name="password" type="password" dir="ltr" required minLength={register ? PASSWORD_MIN : 6} autoComplete={register ? "new-password" : "current-password"} defaultValue={!register && showDemo ? "demo1234" : ""} /></Field>
            {register && reg === "code" && <Field label="קוד הזמנה" hint="ההרשמה פתוחה רק למי שקיבל קוד מבעל האתר."><Input name="code" dir="ltr" required autoComplete="off" /></Field>}
            {msg && <p className="text-sm text-red-700 bg-red-50 border border-red-100 rounded-xl px-3 py-2">{msg}</p>}
            <Button type="submit" size="lg" className="w-full">{register ? "יצירת חשבון" : "כניסה"}</Button>
          </form>
          <div className="mt-6 text-sm text-ink-500">
            {register ? <a href="/login" className="text-forest-700 font-medium">יש לכם חשבון? התחברות</a> : reg !== "closed" ? <a href="/login?mode=register" className="text-forest-700 font-medium">אין חשבון? הרשמה</a> : null}
          </div>
          {!register && showDemo && (
            <div className="mt-6 rounded-xl bg-forest-50 border border-forest-100 p-3 text-xs text-forest-800">
              משתמש דמו: <span className="ltr font-mono">demo@studentnest.local</span> / <span className="ltr font-mono">demo1234</span>
            </div>
          )}
        </div>
      </section>
    </main>
  );
}
