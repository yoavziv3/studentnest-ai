import { prisma } from "@/lib/db";
import { changeStatus } from "@/lib/crm/service";
import { CandidateStatusSchema } from "@/lib/crm/status";
import { withUser } from "../../_lib";

/** GET /api/candidates/:id — full detail incl. timeline. PATCH { status } — manual status change. */
export async function GET(_: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  return withUser(async (userId) => {
    const c = await prisma.candidate.findFirst({ where: { id, userId }, include: { apartment: true, contacts: true, tasks: true, proposals: true, auditEvents: { orderBy: { createdAt: "desc" } }, conversations: { include: { messages: { include: { analyses: true } } } } } });
    if (!c) throw new Error("not found");
    return c;
  });
}

export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const body = (await req.json()) as { status?: string };
  return withUser(async (userId) => {
    const s = CandidateStatusSchema.parse(body.status);
    return changeStatus({ userId, candidateId: id, to: s, actor: "user", reason: "API" });
  });
}
