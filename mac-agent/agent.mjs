#!/usr/bin/env node
/**
 * StudentNest Mac agent — reads the local, official WhatsApp Desktop database (read-only) and pushes
 * new messages from APPROVED chats to the StudentNest site. No WhatsApp protocol access, no linked device.
 *
 * Usage:
 *   node agent.mjs list [filter]   list chats (id, name, last message date) to pick the ones to approve
 *   node agent.mjs once            one sync pass
 *   node agent.mjs run             loop forever (used by launchd)
 * Chats are resolved automatically from the landlord contacts you entered on the site (by phone, then by
 * exact contact name) plus any jids listed in config.json. Config: mac-agent/config.json. State: state.json
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const CONFIG_PATH = process.env.SN_AGENT_CONFIG || path.join(HERE, "config.json");
const STATE_PATH = process.env.SN_AGENT_STATE || path.join(HERE, "state.json");
const DB_PATH = process.env.SN_WA_DB || path.join(os.homedir(), "Library/Group Containers/group.net.whatsapp.WhatsApp.shared/ChatStorage.sqlite");
const AGENT_VERSION = "mac-whatsapp-agent/1.1";
const CORE_DATA_EPOCH = 978307200; // 2001-01-01 in unix seconds

function log(...a) { console.log(new Date().toISOString(), ...a); }
function readJson(p, fallback) { try { return JSON.parse(fs.readFileSync(p, "utf8")); } catch { return fallback; } }
function sql(query, db = DB_PATH) {
  if (!fs.existsSync(db)) throw new Error(`WhatsApp Desktop database not found at ${db}. Is WhatsApp (Mac App Store version) installed?`);
  const out = execFileSync("/usr/bin/sqlite3", ["-readonly", "-json", db, query], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
  return out.trim() ? JSON.parse(out) : [];
}
const esc = (s) => `'${String(s).replace(/'/g, "''")}'`;
const toIso = (coreDataSeconds) => new Date((Number(coreDataSeconds) + CORE_DATA_EPOCH) * 1000).toISOString();
const phoneFromJid = (jid) => (/^\d+@s\.whatsapp\.net$/.test(jid) ? `+${jid.split("@")[0]}` : null);

function listChats(filter) {
  const rows = sql(`SELECT ZCONTACTJID jid, ZPARTNERNAME name, ZSESSIONTYPE type, ZLASTMESSAGEDATE last, ZMESSAGECOUNTER n
    FROM ZWACHATSESSION WHERE ZCONTACTJID IS NOT NULL AND ZREMOVED = 0 ORDER BY ZLASTMESSAGEDATE DESC LIMIT 400`);
  const f = (filter || "").toLowerCase();
  for (const r of rows) {
    const label = `${r.name ?? ""} ${r.jid}`.toLowerCase();
    if (f && !label.includes(f)) continue;
    const kind = r.type === 1 ? "group" : "chat ";
    const last = r.last && r.last < 4e9 ? toIso(r.last).slice(0, 10) : "";
    console.log(`${kind}  ${last}  ${String(r.n ?? "").padStart(5)}  ${r.jid.padEnd(34)}  ${r.name ?? ""}`);
  }
  console.log("\nPut the jid values of the chats you approve into config.json → chats[]. Nothing else is ever read.");
}

async function fetchSiteContacts(cfg) {
  const res = await fetch(new URL("/api/agent/contacts", cfg.siteUrl), { headers: { Authorization: `Bearer ${cfg.apiKey}` } });
  if (!res.ok) throw new Error(`contacts endpoint responded ${res.status}`);
  return res.json(); // { contacts: [{phone, name, candidateId, address, addedAt, closed}], approvedChatIds: [] }
}

/**
 * WhatsApp stores many one-to-one chats under a privacy id ("…@lid") instead of the phone number.
 * Its own address book (ContactsV2.sqlite, next to the chat database) links the two; only the rows
 * for the site's landlord phones are read. Returns { "<lid jid>": "<phone jid>" }.
 */
function lidsForPhoneJids(phoneJids) {
  const db = process.env.SN_WA_CONTACTS_DB || path.join(path.dirname(DB_PATH), "ContactsV2.sqlite");
  if (!phoneJids.length || !fs.existsSync(db)) return {};
  try {
    const rows = sql(`SELECT ZWHATSAPPID wa, ZLID lid FROM ZWAADDRESSBOOKCONTACT WHERE ZLID IS NOT NULL AND ZWHATSAPPID IN (${phoneJids.map(esc).join(",")})`, db);
    return Object.fromEntries(rows.map((r) => [r.lid, r.wa]));
  } catch (e) { log("could not read WhatsApp contacts for @lid chats:", e.message); return {}; }
}

/** Resolve the chats to read: site landlord contacts (by phone, by the phone's @lid id, then by exact name) + explicit config chats. */
function resolveSessions(cfg, site) {
  const phoneJids = site.contacts.filter((c) => c.phone).map((c) => `${c.phone.replace(/^\+/, "")}@s.whatsapp.net`);
  const names = site.contacts.map((c) => c.name).filter(Boolean);
  const explicit = [...(cfg.chats ?? []).map((c) => (typeof c === "string" ? c : c.jid)), ...(site.approvedChatIds ?? [])].filter(Boolean);
  const lidToPhoneJid = lidsForPhoneJids(phoneJids);
  const wanted = [...new Set([...phoneJids, ...Object.keys(lidToPhoneJid), ...explicit])];
  const byJid = wanted.length ? sql(`SELECT Z_PK pk, ZCONTACTJID jid, ZPARTNERNAME name FROM ZWACHATSESSION WHERE ZREMOVED = 0 AND ZCONTACTJID IN (${wanted.map(esc).join(",")})`) : [];
  const byName = names.length ? sql(`SELECT Z_PK pk, ZCONTACTJID jid, ZPARTNERNAME name FROM ZWACHATSESSION WHERE ZREMOVED = 0 AND ZSESSIONTYPE = 0 AND ZPARTNERNAME IN (${names.map(esc).join(",")})`) : [];
  const sessions = new Map();
  for (const s of [...byJid, ...byName]) if (s.jid) sessions.set(s.jid, s);
  // attach the matching site contact (gives a phone for @lid chats matched by name)
  for (const s of sessions.values()) {
    const phoneJid = lidToPhoneJid[s.jid] ?? s.jid;
    const contact = site.contacts.find((c) => (c.phone && phoneJid.startsWith(c.phone.replace(/^\+/, "") + "@")) || c.name === s.name);
    s.phone = phoneFromJid(s.jid) ?? contact?.phone ?? null;
    s.address = contact?.address ?? null;
    // Only messages from the moment the apartment was added on the site are read; earlier ones never leave this Mac.
    // A landlord chat without a known add time is not read at all (fail closed), rather than falling back to history.
    s.isContact = Boolean(contact);
    s.sinceSec = contact?.addedAt ? Math.floor(Date.parse(contact.addedAt) / 1000) - CORE_DATA_EPOCH : null;
    // A closed card (signed, rejected, unavailable): the chat is personal again and is not read.
    s.closed = Boolean(contact?.closed);
  }
  return { sessions: [...sessions.values()], contactsTotal: site.contacts.length };
}

async function syncOnce(cfg, state) {
  const site = await fetchSiteContacts(cfg);
  const { sessions, contactsTotal } = resolveSessions(cfg, site);
  const open = sessions.filter((s) => !s.closed);
  const chats = open.map((s) => ({ externalChatId: s.jid, title: s.name || s.jid, counterpartPhone: s.phone }));
  // Closed cards: nothing is read. Only the cursor moves to the newest message id, so that if the card is
  // reopened later, what was written while it was closed still never leaves this Mac.
  state.lastPk = state.lastPk ?? {};
  let cursorsMoved = false;
  for (const s of sessions.filter((x) => x.closed)) {
    const top = sql(`SELECT MAX(Z_PK) pk FROM ZWAMESSAGE WHERE ZCHATSESSION = ${s.pk}`)[0]?.pk ?? 0;
    if (top > (state.lastPk[s.jid] ?? 0)) { state.lastPk[s.jid] = top; cursorsMoved = true; }
  }
  if (sessions.length === 0) log(`site has ${contactsTotal} landlord contacts; none found in WhatsApp yet — sending heartbeat only`);
  const sinceSec = Math.floor(Date.now() / 1000) - (cfg.historyDays ?? 30) * 86400 - CORE_DATA_EPOCH;
  const messages = [];
  for (const s of open) {
    if (s.isContact && s.sinceSec == null) { log(`skipping ${s.name ?? s.jid}: the site did not say when its apartment was added`); continue; }
    const lastPk = state.lastPk?.[s.jid] ?? 0;
    const rows = sql(`SELECT m.Z_PK pk, m.ZSTANZAID stanza, m.ZISFROMME fromMe, m.ZMESSAGEDATE date, m.ZTEXT text, m.ZPUSHNAME pushName
      FROM ZWAMESSAGE m WHERE m.ZCHATSESSION = ${s.pk} AND m.ZMESSAGETYPE = 0 AND m.ZTEXT IS NOT NULL AND m.ZTEXT <> ''
      AND m.Z_PK > ${lastPk} ${s.sinceSec != null ? `AND m.ZMESSAGEDATE >= ${s.sinceSec}` : lastPk === 0 ? `AND m.ZMESSAGEDATE >= ${sinceSec}` : ""} ORDER BY m.Z_PK ASC LIMIT ${cfg.batchSize ?? 200}`);
    for (const r of rows) {
      messages.push({
        externalChatId: s.jid,
        chatTitle: s.name || s.jid,
        counterpartPhone: s.phone,
        externalId: r.stanza || `pk-${r.pk}`,
        direction: r.fromMe ? "outbound" : "inbound",
        senderLabel: r.fromMe ? "אני" : r.pushName || s.name || s.jid,
        body: r.text,
        sentAt: toIso(r.date),
        _pk: r.pk,
      });
    }
  }
  // Nothing new: report to the site only every few minutes (it shows the agent as connected), not every pass.
  const heartbeatMs = (cfg.heartbeatSeconds ?? 300) * 1000;
  if (messages.length === 0 && state.lastReportAt && Date.now() - Date.parse(state.lastReportAt) < heartbeatMs) {
    if (cursorsMoved) fs.writeFileSync(STATE_PATH, JSON.stringify(state, null, 2));
    return;
  }
  const payload = { agent: AGENT_VERSION, host: os.hostname(), chats, messages: messages.map(({ _pk, ...m }) => m) };
  const res = await fetch(new URL("/api/ingest/webhook", cfg.siteUrl), {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${cfg.apiKey}` },
    body: JSON.stringify(payload),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`site responded ${res.status}: ${text.slice(0, 300)}`);
  const result = JSON.parse(text);
  // advance cursors only after the site accepted the batch
  for (const m of messages) state.lastPk[m.externalChatId] = Math.max(state.lastPk[m.externalChatId] ?? 0, m._pk);
  state.lastSyncAt = state.lastReportAt = new Date().toISOString();
  fs.writeFileSync(STATE_PATH, JSON.stringify(state, null, 2));
  if (open.length) log(`chats: ${open.map((s) => `${s.name ?? s.jid}${s.address ? ` → ${s.address}` : ""}`).join(" | ")}`);
  log(`sent ${messages.length} messages from ${open.length} chats → accepted ${result.outputCount ?? "?"}, duplicates ${result.skippedCount ?? "?"}${result.autoApproved ? `, auto-approved ${result.autoApproved}` : ""}${result.notAllowlisted?.length ? `, awaiting approval on site: ${result.notAllowlisted.join(", ")}` : ""}`);
}

async function main() {
  const [cmd = "once", arg] = process.argv.slice(2);
  if (cmd === "list") return listChats(arg);
  const cfg = readJson(CONFIG_PATH, null);
  if (!cfg?.siteUrl || !cfg?.apiKey) { console.error(`Missing ${CONFIG_PATH}. Copy config.example.json and fill siteUrl + apiKey (from the site's Settings page).`); process.exit(2); }
  const state = readJson(STATE_PATH, {});
  if (cmd === "once") return syncOnce(cfg, state);
  if (cmd === "run") {
    const every = (cfg.intervalSeconds ?? 60) * 1000;
    log(`agent started; polling every ${every / 1000}s; db=${DB_PATH}`);
    for (;;) {
      try { await syncOnce(cfg, state); } catch (e) { log("sync failed:", e.message); }
      await new Promise((r) => setTimeout(r, every));
    }
  }
  console.error("unknown command"); process.exit(2);
}
main().catch((e) => { console.error(e); process.exit(1); });
