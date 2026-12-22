import { z } from "zod";
import { prisma } from "@/lib/db";
import { verifyPassword } from "./password";

/**
 * Changes the e-mail the account signs in with. The current password is asked for again, so a browser
 * left signed in is not enough to take the account over.
 */
export async function changeEmail(userId: string, input: { password: string; email: string }): Promise<{ ok: true; email: string } | { error: string }> {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) return { error: "החשבון לא נמצא" };
  const email = String(input.email ?? "").trim().toLowerCase();
  if (email.length > 200 || !z.string().email().safeParse(email).success) return { error: "כתובת המייל אינה תקינה" };
  if (email === user.email) return { error: "זו כבר כתובת המייל של החשבון" };
  if (!(await verifyPassword(String(input.password ?? ""), user.passwordHash))) return { error: "הסיסמה אינה נכונה" };
  if (await prisma.user.findUnique({ where: { email } })) return { error: "הכתובת הזאת כבר רשומה לחשבון אחר" };
  await prisma.user.update({ where: { id: userId }, data: { email } });
  return { ok: true, email };
}
