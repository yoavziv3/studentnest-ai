import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { aiMode, aiModel } from "@/lib/ai/analyze";

export async function GET() {
  const users = await prisma.user.count();
  return NextResponse.json({ ok: true, db: "sqlite", users, ai: { mode: aiMode(), model: aiMode() === "live" ? aiModel() : null }, time: new Date().toISOString() });
}
