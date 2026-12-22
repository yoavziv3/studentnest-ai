import { afterEach, describe, expect, it, vi } from "vitest";
import { freshTestDb } from "./setup-db";

freshTestDb();
const { prisma } = await import("@/lib/db");
const { hashPassword, verifyPassword } = await import("@/lib/auth");
const { registrationCodeMatches, registrationMode } = await import("@/lib/auth/limits");
const { changeEmail } = await import("@/lib/auth/account");
const { linkReasonHe, providerLabelHe } = await import("@/lib/ingestion/labels");
const { processListingText, LISTINGS_PER_DAY } = await import("@/lib/listings/process");

afterEach(() => vi.unstubAllEnvs());

describe("who may open an account", () => {
  it("is closed in production until an invitation code is set", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("REGISTRATION_CODE", "");
    expect(registrationMode()).toBe("closed");
  });
  it("is open in development", () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("REGISTRATION_CODE", "");
    expect(registrationMode()).toBe("open");
  });
  it("asks for the code once one is set, and accepts only that code", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("REGISTRATION_CODE", "nest-2027-abc");
    expect(registrationMode()).toBe("code");
    expect(registrationCodeMatches("nest-2027-abc")).toBe(true);
    expect(registrationCodeMatches("nest-2027-abd")).toBe(false);
    expect(registrationCodeMatches("")).toBe(false);
    expect(registrationCodeMatches("nest-2027-abc ")).toBe(false);
  });
  it("never matches when no code is set", () => {
    vi.stubEnv("REGISTRATION_CODE", "");
    expect(registrationCodeMatches("")).toBe(false);
  });
});

describe("password change", () => {
  it("a new hash verifies the new password only", async () => {
    const h = await hashPassword("a-new-long-password");
    expect(await verifyPassword("a-new-long-password", h)).toBe(true);
    expect(await verifyPassword("demo1234", h)).toBe(false);
  });
});

describe("model calls per account", () => {
  it("stops a real model call once the account used its daily quota", async () => {
    const user = await prisma.user.create({ data: { email: "quota@example.test", name: "מכסה", passwordHash: "x" } });
    await prisma.ingestionRun.createMany({ data: Array.from({ length: LISTINGS_PER_DAY }, () => ({ userId: user.id, provider: "listings_ai", trigger: "manual", mode: "live", inputCount: 1 })) });
    const before = await prisma.ingestionRun.count({ where: { userId: user.id } });
    const r = await processListingText(user.id, { text: "להשכרה דירת 3 חדרים ברחוב הבדיקה 5 באר שבע, 2,400 ₪ לחודש" }, { trigger: "manual" });
    expect(r.status).toBe("error");
    expect(r.status === "error" && r.error).toContain(String(LISTINGS_PER_DAY));
    expect(await prisma.ingestionRun.count({ where: { userId: user.id } })).toBe(before); // refused before anything ran
  });
  it("runs older than 24 hours do not count", async () => {
    const user = await prisma.user.create({ data: { email: "old@example.test", name: "ישן", passwordHash: "x" } });
    const old = new Date(Date.now() - 2 * 86400_000);
    await prisma.ingestionRun.createMany({ data: Array.from({ length: LISTINGS_PER_DAY }, () => ({ userId: user.id, provider: "listings_ai", trigger: "manual", mode: "live", inputCount: 1, startedAt: old })) });
    const r = await processListingText(user.id, { text: "להשכרה דירת 3 חדרים ברחוב הבדיקה 5 באר שבע, 2,400 ₪ לחודש" }, { trigger: "test", callModel: async () => ({ text: "{}" }) as never });
    expect(r.status === "error" && r.error.includes("מכסה")).toBe(false);
  });
});

describe("Hebrew wording for technical values", () => {
  it("translates the reasons a conversation was not linked", () => {
    expect(linkReasonHe("דנה: no contact matches +972500000000")).toBe("דנה: אין דירה במעקב עם איש הקשר +972500000000");
    expect(linkReasonHe("ambiguous: 2 candidates share a@b.co")).toBe("2 דירות במעקב חולקות את איש הקשר a@b.co");
    expect(linkReasonHe("no phone/email on conversation")).toBe("אין בשיחה מספר טלפון או כתובת מייל");
    expect(linkReasonHe("טקסט בעברית נשאר כמו שהוא")).toBe("טקסט בעברית נשאר כמו שהוא");
  });
  it("names providers in Hebrew and leaves an unknown one as is", () => {
    expect(providerLabelHe("mac_whatsapp")).toBe("וואטסאפ דרך סוכן במק");
    expect(providerLabelHe("something_new")).toBe("something_new");
  });
});

describe("changing the account's e-mail", () => {
  it("needs the password, a valid address and one that no other account uses", async () => {
    const a = await prisma.user.create({ data: { email: "first@example.com", name: "א", passwordHash: await hashPassword("first-password") } });
    await prisma.user.create({ data: { email: "taken@example.com", name: "ב", passwordHash: await hashPassword("second-password") } });
    expect(await changeEmail(a.id, { password: "wrong-password", email: "new@example.com" })).toEqual({ error: "הסיסמה אינה נכונה" });
    expect(await changeEmail(a.id, { password: "first-password", email: "not-an-address" })).toHaveProperty("error");
    expect(await changeEmail(a.id, { password: "first-password", email: "TAKEN@example.com" })).toEqual({ error: "הכתובת הזאת כבר רשומה לחשבון אחר" });
    expect(await changeEmail(a.id, { password: "first-password", email: "first@example.com" })).toHaveProperty("error");
    expect((await prisma.user.findUniqueOrThrow({ where: { id: a.id } })).email).toBe("first@example.com");

    expect(await changeEmail(a.id, { password: "first-password", email: "  New@Example.com " })).toEqual({ ok: true, email: "new@example.com" });
    const after = await prisma.user.findUniqueOrThrow({ where: { id: a.id } });
    expect(after.email).toBe("new@example.com");
    expect(await verifyPassword("first-password", after.passwordHash)).toBe(true); // the password is untouched
  });
});
