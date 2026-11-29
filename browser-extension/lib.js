/* Shared logic for the StudentNest listing collector. No chrome.* calls here, so it is unit-testable. */
(function (root) {
  const DEFAULT_CONFIG = {
    webhookUrl: "",
    sources: [], // { url, auto }
    facebookVisitsPerDay: 3,
    yad2VisitsPerDay: 6,
    activeFromHour: 8,
    activeToHour: 23,
    dailyCap: 20,
    expandSeeMore: true,
    yad2Contact: true, // open each new Yad2 listing in a background tab to read the advertiser's name and WhatsApp number
    onlyListings: true,
    paused: false,
    pausedReason: "",
  };

  function kindOf(url) {
    try {
      const u = new URL(url);
      if (u.hostname.endsWith("facebook.com") && /^\/groups\/[^/]+/.test(u.pathname)) return "facebook";
      if (u.hostname.endsWith("yad2.co.il") && u.pathname.startsWith("/realestate/")) return "yad2";
    } catch { /* not a URL */ }
    return null;
  }

  const fbGroup = (url) => { const m = new URL(url).pathname.match(/^\/groups\/([^/]+)/); return m ? m[1].toLowerCase() : null; };

  /** Does the page the user is on belong to a configured source? Yad2 redirects search URLs, so compare the filters, not the path. */
  function matchSource(sources, pageUrl) {
    const kind = kindOf(pageUrl);
    if (!kind) return null;
    for (const s of sources || []) {
      if (kindOf(s.url) !== kind) continue;
      if (kind === "facebook") { if (fbGroup(s.url) === fbGroup(pageUrl)) return s; continue; }
      const want = new URL(s.url).searchParams, have = new URL(pageUrl).searchParams;
      const keys = [...want.keys()];
      if (keys.length ? keys.every((k) => have.get(k) === want.get(k)) : new URL(s.url).pathname === new URL(pageUrl).pathname) return s;
    }
    return null;
  }

  const normText = (t) => (t || "").replace(/‎|‏|‪|‫|‬/g, "").replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim();

  function hashText(t) { // FNV-1a, enough for de-duplication keys
    let h = 0x811c9dc5;
    for (let i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 0x01000193); }
    return (h >>> 0).toString(36);
  }

  /** A group feed also has people looking for an apartment, questions and ads. Keep what reads like an offer. */
  function looksLikeListing(text) {
    const t = normText(text);
    if (t.length < 30) return false;
    if (/מחפש(ת|ים|ות)?(?![א-ת])/.test(t.slice(0, 80)) && !/להשכרה|מפנה|מתפנה/.test(t.slice(0, 80))) return false;
    const offer = /להשכרה|השכרה|שכ["״׳']?ד|שכר דירה|חדרים|חד['׳]|דירה|דירת|סאבלט|יחידת דיור|שותפ/.test(t);
    const price = /(?:^|\D)\d{1,2}[,.]?\d{3}(?:\D|$)/.test(t) || /₪|ש["״]ח/.test(t);
    return offer && price;
  }

  const SEE_MORE = /^(עוד|ראה עוד|הצג עוד|See more)$/;

  /** Posts currently rendered in a Facebook group feed. Comments are nested role="article" and are skipped. */
  function extractFacebook(doc) {
    const feed = doc.querySelector('[role="feed"]');
    let posts = feed ? [...feed.querySelectorAll(':scope > div')] : [];
    if (posts.length < 2) posts = [...doc.querySelectorAll('[role="article"]')].filter((a) => !a.parentElement.closest('[role="article"]'));
    const out = [];
    for (const post of posts) {
      let msg = post.querySelector('[data-ad-rendering-role="story_message"], [data-ad-comet-preview="message"], [data-ad-preview="message"]');
      if (!msg) {
        const blocks = [...post.querySelectorAll('div[dir="auto"]')].filter((d) => { const a = d.closest('[role="article"]'); return !a || a === post || !post.contains(a) || a.contains(post); });
        msg = blocks.sort((a, b) => b.innerText.length - a.innerText.length)[0];
      }
      if (!msg) continue;
      const seeMore = [...msg.querySelectorAll('[role="button"]')].find((b) => SEE_MORE.test(b.innerText.trim())) || null;
      const text = normText(msg.innerText).replace(/…?\s*(עוד|ראה עוד|הצג עוד|See more)$/, "").trim();
      if (!text) continue;
      const link = [...post.querySelectorAll('a[href*="/posts/"], a[href*="/permalink/"]')].map((a) => a.href.match(/\/groups\/([^/]+)\/(?:posts|permalink)\/(\d+)/)).find(Boolean);
      out.push({ key: "fb:" + hashText(text.slice(0, 160)), text, url: link ? `https://www.facebook.com/groups/${link[1]}/posts/${link[2]}` : null, truncated: Boolean(seeMore), seeMore });
    }
    return out;
  }

  /** Result cards on a Yad2 real-estate search page. Cards carry no phone number; the item link identifies them. */
  function extractYad2(doc, origin) {
    const out = [], seen = new Set();
    for (const a of doc.querySelectorAll('a[href*="/realestate/item/"]')) {
      const u = new URL(a.getAttribute("href"), origin || "https://www.yad2.co.il");
      const id = u.pathname.split("/").filter(Boolean).pop();
      const text = normText(a.innerText);
      if (!id || seen.has(id) || text.length < 15) continue;
      seen.add(id);
      out.push({ key: "yad2:" + id, text, url: u.origin + u.pathname });
    }
    return out;
  }

  /** A Yad2 item page: advertiser name, agency, the WhatsApp number (a real number; "show phone" may return a virtual one) and the description block. */
  function extractYad2Detail(doc) {
    const html = doc.documentElement.innerHTML;
    const pick = (re) => { const m = html.match(re); return m && m[1] ? normText(m[1]) : null; };
    const wa = doc.querySelector('a[href*="api.whatsapp.com/send"], a[href*="wa.me/"]');
    let phone = null;
    if (wa) {
      const u = new URL(wa.getAttribute("href"), "https://www.yad2.co.il");
      const digits = (u.searchParams.get("phone") || u.pathname).replace(/\D/g, "");
      if (digits.length >= 9) phone = digits.startsWith("972") ? "0" + digits.slice(3) : digits;
    }
    const main = normText((doc.querySelector("main") || doc.body).innerText);
    const h1 = normText(doc.querySelector("h1")?.innerText);
    const start = h1 ? Math.max(0, main.indexOf(h1)) : 0;
    const rest = main.slice(start);
    const end = rest.search(/מה יש בנכס|מצאת את הבית שחיפשת|היסטוריית|מודעות דומות|נכסים דומים/);
    // Yad2 lists every amenity and greys out the ones the apartment lacks; plain text would read them all as present.
    const has = [], lacks = [];
    const heading = [...doc.querySelectorAll("main *")].find((e) => e.children.length === 0 && normText(e.innerText) === "מה יש בנכס");
    if (heading) {
      const leaves = (box) => [...box.querySelectorAll("*")].filter((e) => e !== heading && e.children.length === 0 && normText(e.innerText) && normText(e.innerText).length <= 30);
      let box = heading.parentElement;
      for (let i = 0; i < 4 && box.parentElement && leaves(box).length < 3; i++) box = box.parentElement;
      for (const e of leaves(box)) (e.closest('[class*="disabled"]') ? lacks : has).push(normText(e.innerText));
    }
    const details = [(end > 0 ? rest.slice(0, end) : rest).slice(0, 1200).trim(), has.length ? `יש בנכס: ${has.join(", ")}` : null, lacks.length ? `אין בנכס: ${lacks.join(", ")}` : null].filter(Boolean).join("\n");
    return { name: pick(/customer\\?":\{\\?"name\\?":\\?"(.*?)\\?"/), agency: pick(/agencyName\\?":\\?"(.*?)\\?"/), phone, details };
  }

  function listingText(kind, item) {
    const head = kind === "yad2" ? "מודעה מאתר יד2" : "מודעה מקבוצת פייסבוק";
    const c = item.contact || {};
    const lines = [
      head, item.text,
      c.details ? `פרטים מעמוד המודעה:\n${c.details}` : null,
      c.agency ? `המודעה פורסמה על ידי משרד התיווך ${c.agency}` : null,
      c.name ? `איש קשר: ${c.name}` : null,
      c.phone ? `טלפון: ${c.phone}` : null,
      item.url ? `קישור למודעה: ${item.url}` : null,
    ];
    return lines.filter(Boolean).join("\n");
  }

  /** Spread visits over the active hours; `rand` in [0,1) varies the gap by ±40% so visits do not land on a fixed clock. */
  function nextVisitAt(now, cfg, kind, rand) {
    const from = cfg.activeFromHour, to = cfg.activeToHour;
    const perDay = Math.max(1, Math.min(12, kind === "facebook" ? cfg.facebookVisitsPerDay : cfg.yad2VisitsPerDay));
    const gapMs = ((to - from) * 3600_000) / perDay;
    const t = new Date(now + gapMs * (0.6 + 0.8 * rand));
    if (t.getHours() >= to) { t.setDate(t.getDate() + 1); t.setHours(from, Math.floor(rand * 50) + 5, 0, 0); }
    else if (t.getHours() < from) t.setHours(from, Math.floor(rand * 50) + 5, 0, 0);
    return t.getTime();
  }

  const inActiveHours = (now, cfg) => { const h = new Date(now).getHours(); return h >= cfg.activeFromHour && h < cfg.activeToHour; };
  const dayKey = (now) => { const d = new Date(now); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };

  const api = { DEFAULT_CONFIG, kindOf, matchSource, normText, hashText, looksLikeListing, extractFacebook, extractYad2, extractYad2Detail, listingText, nextVisitAt, inActiveHours, dayKey };
  root.SNLib = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
