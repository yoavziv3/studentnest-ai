/* Service worker: decides what a tab is for, de-duplicates, sends listings to the webhook, and schedules visits. */
importScripts("lib.js");
const L = self.SNLib;
const get = async (k, d) => (await chrome.storage.local.get({ [k]: d }))[k];
const set = (k, v) => chrome.storage.local.set({ [k]: v });
const getConfig = async () => ({ ...L.DEFAULT_CONFIG, ...(await get("config", {})) });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const siteName = (kind) => (kind === "yad2" ? "יד2" : "פייסבוק");

async function log(text, level = "info") {
  const entries = await get("log", []);
  entries.unshift({ t: Date.now(), text, level });
  await set("log", entries.slice(0, 40));
}

async function pause(reason) {
  const cfg = await getConfig();
  await set("config", { ...cfg, paused: true, pausedReason: reason });
  await log(`האיסוף הושהה: ${reason}`, "error");
  chrome.notifications.create({ type: "basic", iconUrl: "icon.png", title: "StudentNest – האיסוף הושהה", message: `${reason}. פתחו את האתר, טפלו בזה, והמשיכו מהתוסף.` });
}

async function todayCounter() {
  const today = L.dayKey(Date.now());
  const c = await get("sentToday", { day: today, count: 0 });
  return c.day === today ? c : { day: today, count: 0 };
}

async function markSeen(key) {
  const seen = await get("seen", {});
  seen[key] = Date.now();
  const keys = Object.keys(seen);
  if (keys.length > 4000) keys.sort((a, b) => seen[a] - seen[b]).slice(0, keys.length - 4000).forEach((k) => delete seen[k]);
  await set("seen", seen);
}

/** POST one listing to the scenario. Marks it seen only when the webhook accepted it. */
async function sendOne(kind, item) {
  const cfg = await getConfig();
  try {
    const res = await fetch(cfg.webhookUrl, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ listing_text: L.listingText(kind, item), source: siteName(kind), source_url: item.url }) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
  } catch (e) { await log(`שליחה ל-webhook נכשלה (${e.message}); ננסה שוב בביקור הבא`, "error"); return false; }
  await markSeen(item.key);
  const c = await todayCounter();
  await set("sentToday", { day: c.day, count: c.count + 1 });
  return true;
}

/** New items from a page: drop what was seen or is not a listing, respect the daily cap, then send or queue for contact lookup. */
async function accept(kind, items) {
  const cfg = await getConfig();
  if (!cfg.webhookUrl) { await log("לא הוגדרה כתובת webhook, המודעות לא נשלחו", "error"); return { sent: 0, queued: 0 }; }
  const seen = await get("seen", {});
  const queue = await get("detailQueue", []);
  const queuedKeys = new Set(queue.map((q) => q.key));
  let budget = cfg.dailyCap - (await todayCounter()).count - queue.length;
  let sent = 0, queued = 0, capped = false;
  for (const item of items) {
    if (seen[item.key] || queuedKeys.has(item.key)) continue;
    if (kind === "facebook" && cfg.onlyListings && !L.looksLikeListing(item.text)) { await markSeen(item.key); continue; }
    if (budget <= 0) { capped = true; break; }
    budget--;
    if (kind === "yad2" && cfg.yad2Contact && item.url) { queue.push(item); queuedKeys.add(item.key); queued++; continue; }
    if (!(await sendOne(kind, item))) break;
    sent++;
    await sleep(1200);
  }
  await set("detailQueue", queue);
  if (capped) await log(`הגעתם למכסה היומית (${cfg.dailyCap}); השאר יישלחו מחר`);
  if (sent) await log(`נשלחו ${sent} מודעות חדשות מ${siteName(kind)}`);
  if (queued) { await log(`${queued} מודעות חדשות מיד2 ממתינות לקריאת איש הקשר`); nextDetail(); }
  return { sent, queued };
}

/* ---- Yad2 contact lookup: one listing page at a time, in a background tab ---- */
async function nextDetail() {
  const cfg = await getConfig();
  if (cfg.paused) return;
  const queue = await get("detailQueue", []);
  const open = await get("detailTabs", {});
  if (!queue.length || Object.keys(open).length) return;
  if ((await todayCounter()).count >= cfg.dailyCap) return; // the rest of the queue waits for tomorrow
  const item = queue[0];
  try {
    const tab = await chrome.tabs.create({ url: item.url, active: false });
    await set("detailTabs", { [tab.id]: { key: item.key, startedAt: Date.now() } });
  } catch (e) { await log(`לא ניתן לפתוח לשונית (${e.message}). ודאו ש-Chrome פתוח.`, "error"); }
}

async function finishDetail(tabId, contact) {
  const open = await get("detailTabs", {});
  const entry = open[tabId];
  if (!entry) return;
  await set("detailTabs", {});
  chrome.tabs.remove(Number(tabId)).catch(() => null);
  const queue = await get("detailQueue", []);
  const idx = queue.findIndex((q) => q.key === entry.key);
  if (idx < 0) return;
  // Send first and only then drop it from the queue, so the daily budget never sees a moment with the item counted nowhere.
  const item = queue[idx];
  const ok = await sendOne("yad2", { ...item, contact: contact || undefined });
  const after = await get("detailQueue", []);
  await set("detailQueue", after.filter((q) => q.key !== entry.key));
  if (ok) await log(contact?.phone ? `נשלחה מודעה מיד2 עם איש קשר${contact.name ? ` (${contact.name})` : ""}` : "נשלחה מודעה מיד2 בלי טלפון: בעמוד המודעה אין כפתור וואטסאפ");
  await sleep(4000 + Math.random() * 5000);
  nextDetail();
}

async function closeAutoTab(tabId, summary) {
  const autoTabs = await get("autoTabs", {});
  if (!autoTabs[tabId]) return;
  delete autoTabs[tabId];
  await set("autoTabs", autoTabs);
  chrome.tabs.remove(Number(tabId)).catch(() => null);
  if (summary) await log(summary);
}

chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  (async () => {
    const tabId = sender.tab?.id;
    if (msg.type === "hello") {
      const cfg = await getConfig();
      const autoTabs = await get("autoTabs", {});
      const detailTabs = await get("detailTabs", {});
      return reply({ auto: Boolean(tabId != null && autoTabs[tabId]), detail: Boolean(tabId != null && detailTabs[tabId]), source: L.matchSource(cfg.sources, msg.url), config: cfg });
    }
    if (msg.type === "items") return reply(await accept(msg.kind, msg.items));
    if (msg.type === "detail") { reply({}); return finishDetail(tabId, msg.contact); }
    if (msg.type === "blocked") {
      await pause(msg.reason);
      await closeAutoTab(tabId);
      const detailTabs = await get("detailTabs", {});
      if (detailTabs[tabId]) { await set("detailTabs", {}); chrome.tabs.remove(tabId).catch(() => null); } // the listing stays queued
      return reply({});
    }
    if (msg.type === "done") { await closeAutoTab(tabId, `ביקור אוטומטי הסתיים: ${msg.found} מודעות בעמוד, ${msg.queued} חדשות`); return reply({}); }
    reply({});
  })();
  return true;
});

async function visit(source) {
  try {
    const tab = await chrome.tabs.create({ url: source.url, active: false });
    const autoTabs = await get("autoTabs", {});
    autoTabs[tab.id] = { url: source.url, startedAt: Date.now() };
    await set("autoTabs", autoTabs);
  } catch (e) { await log(`לא ניתן לפתוח לשונית (${e.message}). ודאו ש-Chrome פתוח.`, "error"); }
}

async function tick() {
  const cfg = await getConfig();
  const now = Date.now();
  const autoTabs = await get("autoTabs", {});
  for (const [id, t] of Object.entries(autoTabs)) if (now - t.startedAt > 3 * 60_000) await closeAutoTab(id, "ביקור אוטומטי נסגר אחרי 3 דקות בלי סיום");
  // A listing page that never answered: send the listing without a contact rather than lose it.
  for (const [id, t] of Object.entries(await get("detailTabs", {}))) if (now - t.startedAt > 60_000) await finishDetail(id, null);
  if (cfg.paused) return;
  nextDetail();
  if (!L.inActiveHours(now, cfg) || Object.keys(await get("autoTabs", {})).length) return;
  const next = await get("nextVisit", {});
  for (const s of cfg.sources.filter((x) => x.auto)) {
    const kind = L.kindOf(s.url);
    if (!kind) continue;
    if (next[s.url] == null) { next[s.url] = L.nextVisitAt(now, cfg, kind, Math.random()) - Math.floor(Math.random() * 3600_000); await set("nextVisit", next); continue; }
    if (now < next[s.url]) continue;
    next[s.url] = L.nextVisitAt(now, cfg, kind, Math.random());
    await set("nextVisit", next);
    await visit(s);
    return; // one visit per tick
  }
}

/**
 * Optional local file next to the extension (git-ignored): {"webhookUrl": "...", "dailyCap": 3}.
 * It fills in the webhook only while none is set, so the address never has to live in the repository
 * and a value saved on the settings page always wins.
 */
async function applyLocalConfig() {
  try {
    const res = await fetch(chrome.runtime.getURL("config.local.json"));
    if (!res.ok) return;
    const local = await res.json();
    const cfg = await getConfig();
    const next = { ...cfg };
    const notes = [];
    if (!cfg.webhookUrl && typeof local.webhookUrl === "string" && /^https:\/\/[^/]+\.make\.com\//.test(local.webhookUrl)) {
      next.webhookUrl = local.webhookUrl;
      if (Number.isInteger(local.dailyCap) && local.dailyCap > 0) next.dailyCap = Math.min(200, local.dailyCap);
      notes.push(`כתובת ה-webhook נטענה מקובץ ההגדרות המקומי; מכסה יומית: ${next.dailyCap}`);
    }
    if (!cfg.sources.length && Array.isArray(local.sources)) {
      next.sources = local.sources.filter((x) => x && typeof x.url === "string" && L.kindOf(x.url)).map((x) => ({ url: x.url, auto: Boolean(x.auto) }));
      if (next.sources.length) notes.push(`${next.sources.length} עמודים נטענו מקובץ ההגדרות המקומי`);
    }
    if (!notes.length) return;
    await set("config", next);
    for (const n of notes) await log(n);
  } catch { /* no local file: nothing to do */ }
}

chrome.alarms.onAlarm.addListener((a) => { if (a.name === "tick") tick(); });
const arm = () => { chrome.alarms.create("tick", { periodInMinutes: 5 }); applyLocalConfig(); };
chrome.runtime.onInstalled.addListener(arm);
chrome.runtime.onStartup.addListener(arm);
chrome.tabs.onRemoved.addListener(async (tabId) => {
  const a = await get("autoTabs", {});
  if (a[tabId]) { delete a[tabId]; await set("autoTabs", a); }
  const d = await get("detailTabs", {});
  if (d[tabId]) await finishDetail(tabId, null); // closed by hand: send what we have
});
