import { NextResponse } from "next/server";
import { apiUser } from "@/lib/auth";

export async function withUser<T>(fn: (userId: string) => Promise<T>) {
  const u = await apiUser();
  if (!u) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  try {
    const r = await fn(u.id);
    return NextResponse.json(r);
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 400 });
  }
}
