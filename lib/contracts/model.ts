import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { aiModel } from "@/lib/ai/analyze";
import { CONTRACT_SYSTEM_PROMPT, buildContractUserPrompt } from "./prompt";
import { ModelOutputSchema } from "./schema";

export interface ContractModelInput { pdfBase64: string; fileName: string; today: string }
export interface ContractModelAnswer { raw: string; stopReason: string | null; model: string; inputTokens?: number; outputTokens?: number }
/** Reads one contract and returns the model's JSON text. `onProgress` gets the length written so far. */
export type ContractModel = (input: ContractModelInput, onProgress?: (chars: number) => void) => Promise<ContractModelAnswer>;

/** The model for contracts: its own setting when there is one, otherwise the site's model. */
export const contractModelName = (): string => process.env.ANTHROPIC_CONTRACT_MODEL || aiModel();

export function contractModel(): ContractModel | null {
  if (!process.env.ANTHROPIC_API_KEY) return null;
  const client = new Anthropic({ timeout: 280_000, maxRetries: 0 });
  return async (input, onProgress) => {
    const model = contractModelName();
    // Streamed, because the answer is long: the connection stays alive and progress can be shown.
    const stream = client.messages.stream({
      model,
      max_tokens: 32000,
      system: [{ type: "text", text: CONTRACT_SYSTEM_PROMPT, cache_control: { type: "ephemeral" } }],
      messages: [{
        role: "user",
        content: [
          { type: "document", source: { type: "base64", media_type: "application/pdf", data: input.pdfBase64 } },
          { type: "text", text: buildContractUserPrompt(input.fileName, input.today) },
        ],
      }],
      output_config: { format: zodOutputFormat(ModelOutputSchema), effort: "medium" },
    });
    if (onProgress) stream.on("text", (_delta, snapshot) => onProgress(snapshot.length));
    const message = await stream.finalMessage();
    const raw = message.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("");
    return { raw, stopReason: message.stop_reason, model, inputTokens: message.usage.input_tokens, outputTokens: message.usage.output_tokens };
  };
}
