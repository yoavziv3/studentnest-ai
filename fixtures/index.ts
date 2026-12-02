/** Static registry of fixture files so they are bundled (Cloudflare Workers have no filesystem). */
import wa1 from "./whatsapp/run-1-viewing-proposal.json";
import wa2 from "./whatsapp/run-2-unavailable.json";
import wa3 from "./whatsapp/run-3-ambiguous-and-confirmation.json";
import gm4 from "./gmail/run-4-contract-email.json";
import ai1002 from "./ai/wa-msg-1002.json";
import ai2001 from "./ai/wa-msg-2001.json";
import ai3001 from "./ai/wa-msg-3001.json";
import ai3102 from "./ai/wa-msg-3102.json";
import ai4001 from "./ai/gm-msg-4001.json";
import ai5001 from "./ai/wa-msg-5001.json";
import ai5002 from "./ai/wa-msg-5002.json";
import ai5101 from "./ai/wa-msg-5101.json";
import ai5201 from "./ai/wa-msg-5201.json";
import ai5301 from "./ai/wa-msg-5301.json";
import ai5302 from "./ai/wa-msg-5302.json";

export const MESSAGE_FIXTURES: Record<string, unknown> = {
  "fixtures/whatsapp/run-1-viewing-proposal.json": wa1,
  "fixtures/whatsapp/run-2-unavailable.json": wa2,
  "fixtures/whatsapp/run-3-ambiguous-and-confirmation.json": wa3,
  "fixtures/gmail/run-4-contract-email.json": gm4,
};

export const AI_RECORDINGS: Record<string, unknown> = {
  "wa-msg-1002": ai1002,
  "wa-msg-2001": ai2001,
  "wa-msg-3001": ai3001,
  "wa-msg-3102": ai3102,
  "gm-msg-4001": ai4001,
  // the student's own messages (outbound): a viewing they proposed / confirmed, and one that must change nothing
  "wa-msg-5001": ai5001,
  "wa-msg-5002": ai5002,
  "wa-msg-5101": ai5101,
  "wa-msg-5201": ai5201,
  "wa-msg-5301": ai5301,
  "wa-msg-5302": ai5302,
};
