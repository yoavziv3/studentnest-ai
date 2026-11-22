import { runIngestion } from "@/lib/ingestion/pipeline";
import { withUser } from "../_lib";

/**
 * POST /api/ingest { connectionId } — trigger one ingestion run for a connection (manual/scheduled).
 * A scheduler (cron, n8n, GitHub Action) can call this with the user's session cookie or, for a
 * server-side job, use scripts/run-demo.ts / a service token (see docs/API.md).
 */
export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as { connectionId?: string; trigger?: "manual" | "scheduled" };
  return withUser(async (userId) => {
    if (!body.connectionId) throw new Error("connectionId required");
    return runIngestion({ userId, connectionId: body.connectionId, trigger: body.trigger ?? "manual" });
  });
}
