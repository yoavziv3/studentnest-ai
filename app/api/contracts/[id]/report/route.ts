import { apiUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { buildReportDocx, reportFileName } from "@/lib/contracts/docx";
import { parseReport } from "@/lib/contracts/view";

export const dynamic = "force-dynamic";

/** GET /api/contracts/:id/report: the Word report of one analysis, generated from the stored report. */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await apiUser();
  if (!user) return Response.json({ error: "unauthorized" }, { status: 401 });
  const { id } = await ctx.params;
  const row = await prisma.contractAnalysis.findFirst({ where: { id, userId: user.id } });
  const report = parseReport(row?.report);
  if (!row || row.state !== "done" || !report) return Response.json({ error: "not_found" }, { status: 404 });

  const bytes = buildReportDocx(report);
  const name = reportFileName(report);
  const ascii = name.replace(/[^\x20-\x7E]/g, "_").replace(/"/g, "_");
  return new Response(bytes as unknown as BodyInit, {
    headers: {
      "content-type": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "content-disposition": `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(name)}`,
      "content-length": String(bytes.length),
      "cache-control": "private, no-store",
    },
  });
}
