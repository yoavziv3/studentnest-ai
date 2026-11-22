import { prisma } from "@/lib/db";
import { withUser } from "../_lib";

/** GET /api/candidates — the signed-in user's pipeline (JSON). */
export async function GET() {
  return withUser(async (userId) => {
    const rows = await prisma.candidate.findMany({ where: { userId, archivedAt: null }, include: { apartment: true, contacts: true, tasks: { where: { state: "open" } } }, orderBy: { updatedAt: "desc" } });
    return rows.map((c) => ({ candidate_id: c.id, apartment_id: c.apartmentId, status: c.status, viewing_at: c.viewingAt, viewing_confirmed: c.viewingConfirmed, apartment: c.apartment, contacts: c.contacts.map((x) => ({ name: x.name, phone: x.phoneE164, email: x.email })), open_tasks: c.tasks.length, updated_at: c.updatedAt }));
  });
}
