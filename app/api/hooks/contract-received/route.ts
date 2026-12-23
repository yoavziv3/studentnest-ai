import { prisma } from "@/lib/db";
import { parseReport } from "@/lib/contracts/view";
import { withUser } from "../../_lib";

/**
 * GET /api/hooks/contract-received: the meeting point of process 3 (CRM) and process 4 (contract analysis).
 * Lists the apartment cards in stage CONTRACT_RECEIVED with the evidence messages, and for each one the
 * latest contract analysis when there is one. A contract is analysed by uploading its PDF on the
 * contracts page (POST /api/contracts/analyze).
 */
export async function GET() {
  return withUser(async (userId) => {
    const rows = await prisma.candidate.findMany({
      where: { userId, status: "CONTRACT_RECEIVED" },
      include: { apartment: true, conversations: { include: { messages: { orderBy: { sentAt: "desc" }, take: 3 } } }, contractAnalyses: { where: { state: "done" }, orderBy: { createdAt: "desc" }, take: 1 } },
    });
    return {
      module: "contract-analysis",
      status: "active",
      candidates: rows.map((c) => {
        const analysis = c.contractAnalyses[0];
        const report = parseReport(analysis?.report);
        return {
          candidate_id: c.id,
          apartment: c.apartment.address,
          recent_messages: c.conversations.flatMap((cv) => cv.messages.map((m) => ({ id: m.id, body: m.body, sent_at: m.sentAt }))),
          analysis: analysis && report ? { id: analysis.id, file_name: analysis.fileName, analyzed_at: analysis.createdAt, partial: analysis.partial, counts: report.counts, questions: report.questions.length } : null,
        };
      }),
    };
  });
}
