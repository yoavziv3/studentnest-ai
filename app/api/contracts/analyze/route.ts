import { apiUser } from "@/lib/auth";
import { analyzeContract, CONTRACT_MAX_BYTES, type AnalyzeStage } from "@/lib/contracts/analyze";

export const dynamic = "force-dynamic";

/**
 * POST /api/contracts/analyze: process 4, one run. A multipart form with `file` (one PDF lease contract)
 * and optionally `candidateId` (the apartment card it belongs to).
 *
 * The analysis takes about a minute, so the answer is a stream of JSON lines: `{type:"stage"}` as the run
 * moves on, `{type:"ping"}` to keep the connection open, and one final `{type:"result"}` with the id of
 * the saved analysis or the reason nothing was saved.
 */
export async function POST(req: Request) {
  const user = await apiUser();
  if (!user) return Response.json({ error: "unauthorized" }, { status: 401 });

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return Response.json({ error: "הבקשה אינה טופס עם קובץ." }, { status: 400 });
  }
  const file = form.get("file");
  if (!(file instanceof File)) return Response.json({ error: "לא צורף קובץ." }, { status: 400 });
  if (file.size > CONTRACT_MAX_BYTES) return Response.json({ error: `הקובץ גדול מדי (עד ${CONTRACT_MAX_BYTES / 1024 / 1024}MB).` }, { status: 413 });
  const bytes = new Uint8Array(await file.arrayBuffer());
  const candidate = form.get("candidateId");
  const candidateId = typeof candidate === "string" && candidate.trim() ? candidate.trim() : null;

  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let open = true;
      const send = (o: object) => { if (open) controller.enqueue(encoder.encode(`${JSON.stringify(o)}\n`)); };
      const ping = setInterval(() => send({ type: "ping" }), 5000);
      let stage: AnalyzeStage | null = null;
      try {
        const outcome = await analyzeContract(user.id, { name: file.name, bytes }, {
          candidateId,
          onStage: (s) => { if (s !== stage) { stage = s; send({ type: "stage", stage: s }); } },
        });
        send({ type: "result", ...outcome });
      } catch {
        send({ type: "result", ok: false, error: "אירעה שגיאה לא צפויה בזמן הניתוח. נסו שוב." });
      } finally {
        clearInterval(ping);
        open = false;
        controller.close();
      }
    },
  });
  return new Response(stream, { headers: { "content-type": "application/x-ndjson; charset=utf-8", "cache-control": "no-store", "x-accel-buffering": "no" } });
}
