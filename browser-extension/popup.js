const L = globalThis.SNLib;
const $ = (id) => document.getElementById(id);
const store = (d) => chrome.storage.local.get(d);

async function render() {
  const { config, sentToday, log } = await store({ config: {}, sentToday: { day: "", count: 0 }, log: [] });
  const cfg = { ...L.DEFAULT_CONFIG, ...config };
  const today = sentToday.day === L.dayKey(Date.now()) ? sentToday.count : 0;
  $("status").textContent = `${cfg.paused ? "מושהה" : "פעיל"} · נשלחו היום ${today} מתוך ${cfg.dailyCap} · ${cfg.sources.length} עמודים מוגדרים`;
  const warn = !cfg.webhookUrl ? "עדיין לא הוגדרה כתובת webhook, ולכן שום דבר לא נשלח." : cfg.paused && cfg.pausedReason ? `הושהה: ${cfg.pausedReason}` : "";
  $("warn").hidden = !warn; $("warn").textContent = warn;
  $("toggle").textContent = cfg.paused ? "המשך איסוף" : "השהה איסוף";
  $("toggle").onclick = async () => { await chrome.storage.local.set({ config: { ...cfg, paused: !cfg.paused, pausedReason: "" } }); render(); };
  const ul = $("log"); ul.textContent = "";
  for (const e of log.slice(0, 12)) {
    const li = document.createElement("li"); if (e.level === "error") li.className = "err";
    const t = document.createElement("time"); t.textContent = new Date(e.t).toLocaleString("he-IL", { day: "numeric", month: "numeric", hour: "2-digit", minute: "2-digit" });
    li.append(t, " ", e.text); ul.append(li);
  }
}

async function ask(type) {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab || !L.kindOf(tab.url || "")) return { error: "הלשונית הזו אינה קבוצת פייסבוק או חיפוש ביד2." };
  try { return await chrome.tabs.sendMessage(tab.id, { type }); } catch { return { error: "התוסף עוד לא נטען בעמוד הזה. רעננו את העמוד ונסו שוב." }; }
}

$("count").onclick = async () => { const r = await ask("count"); $("result").textContent = r.error ?? `נמצאו ${r.found} מודעות בחלק של העמוד שנטען עד עכשיו.`; };
$("collect").onclick = async () => {
  $("collect").disabled = true; $("result").textContent = "אוסף וגולל, זה לוקח כחצי דקה…";
  const r = await ask("collectNow");
  $("result").textContent = r.error ?? (r.blocked ? "העמוד מציג מסך אימות, האיסוף נעצר." : `נמצאו ${r.found} מודעות בעמוד, מתוכן ${r.queued} שעוד לא נבדקו. מה שנשלח מופיע ביומן למטה.`);
  $("collect").disabled = false; render();
};
$("options").onclick = () => chrome.runtime.openOptionsPage();
render();
