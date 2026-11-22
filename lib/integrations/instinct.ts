/**
 * InstinctBridge — intentionally UNSUPPORTED.
 *
 * Research (2026-11-22, usecircles.app/en/agents/instinct + api-mcp-docs + openapi.json):
 * - Instinct is a consumer assistant that lives in WhatsApp and reads a user's chats through Circles.
 * - There is NO documented developer API, webhook or callback to invoke a specific user's Instinct
 *   agent from an external application, and no way to receive structured results from it.
 * - Access to Instinct via WhatsApp is not programmatic access to the user's chats.
 * Therefore StudentNest does not integrate Instinct for automated CRM sync. The direct Circles path
 * (CirclesWhatsAppProvider) is the supported route. This file exists to keep the boundary explicit.
 */
export const INSTINCT_STATUS = {
  supported: false,
  state: "unsupported" as const,
  reasonHe:
    "ל-Instinct אין API מתועד לקריאה חיצונית או ל-callback מובנה. חיבור ל-Instinct דרך WhatsApp אינו שקול לגישה תכנותית לצ׳אטים, ולכן סנכרון CRM אוטומטי אינו נתמך. המסלול הנתמך הוא חיבור ישיר ל-Circles.",
  checkedAt: "2026-11-22",
  sources: [
    "https://usecircles.app/en/agents/instinct",
    "https://usecircles.app/en/api-mcp-docs",
    "https://app.usecircles.app/api/openapi.json",
  ],
};
