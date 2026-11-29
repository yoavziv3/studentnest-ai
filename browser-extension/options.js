const L = globalThis.SNLib;
const $ = (id) => document.getElementById(id);
const NUM = ["facebookVisitsPerDay", "yad2VisitsPerDay", "activeFromHour", "activeToHour", "dailyCap"];
const BOOL = ["onlyListings", "expandSeeMore", "yad2Contact"];
let cfg;

function renderSources() {
  const box = $("sources");
  box.textContent = "";
  if (!cfg.sources.length) { const p = document.createElement("p"); p.className = "hint"; p.textContent = "עדיין לא הוגדרו עמודים."; box.append(p); return; }
  cfg.sources.forEach((s, i) => {
    const row = document.createElement("div"); row.className = "src";
    const tag = document.createElement("span"); tag.className = "tag"; tag.textContent = L.kindOf(s.url) === "yad2" ? "יד2" : "פייסבוק";
    const u = document.createElement("span"); u.className = "u"; u.textContent = s.url; u.title = s.url;
    const lab = document.createElement("label"); lab.className = "check"; lab.style.margin = "0";
    const cb = document.createElement("input"); cb.type = "checkbox"; cb.checked = Boolean(s.auto); cb.onchange = () => { s.auto = cb.checked; };
    const t = document.createElement("span"); t.textContent = "ביקור אוטומטי";
    lab.append(cb, t);
    const del = document.createElement("button"); del.className = "ghost small"; del.textContent = "הסרה"; del.onclick = () => { cfg.sources.splice(i, 1); renderSources(); };
    row.append(tag, u, lab, del); box.append(row);
  });
}

async function load() {
  cfg = { ...L.DEFAULT_CONFIG, ...((await chrome.storage.local.get({ config: {} })).config) };
  $("webhookUrl").value = cfg.webhookUrl;
  NUM.forEach((k) => { $(k).value = cfg[k]; });
  BOOL.forEach((k) => { $(k).checked = cfg[k]; });
  renderSources();
}

$("add").onclick = () => {
  const url = $("newUrl").value.trim();
  const kind = L.kindOf(url);
  if (!kind) { $("addMsg").textContent = "הכתובת צריכה להיות קבוצת פייסבוק או עמוד חיפוש נדל״ן ביד2."; $("addMsg").className = "hint err"; return; }
  if (cfg.sources.some((s) => s.url === url)) { $("addMsg").textContent = "הכתובת כבר ברשימה."; return; }
  cfg.sources.push({ url, auto: kind === "yad2" });
  $("newUrl").value = ""; $("addMsg").textContent = ""; renderSources();
};

$("save").onclick = async () => {
  const hook = $("webhookUrl").value.trim();
  if (hook && !/^https:\/\/[^/]+\.make\.com\//.test(hook)) { $("saved").textContent = "כתובת ה-webhook צריכה להיות של make.com"; $("saved").className = "err"; return; }
  cfg.webhookUrl = hook;
  NUM.forEach((k) => { const el = $(k); cfg[k] = Math.min(Number(el.max), Math.max(Number(el.min), Math.round(Number(el.value) || L.DEFAULT_CONFIG[k]))); });
  if (cfg.activeToHour <= cfg.activeFromHour) cfg.activeToHour = Math.min(24, cfg.activeFromHour + 1);
  BOOL.forEach((k) => { cfg[k] = $(k).checked; });
  await chrome.storage.local.set({ config: cfg, nextVisit: {} });
  await load();
  $("saved").textContent = "נשמר"; $("saved").className = "ok";
};

load();
