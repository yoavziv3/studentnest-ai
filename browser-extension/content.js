/* Runs on facebook.com and Yad2 real-estate pages. It reads a page only when that page is a source the user
   configured (or when the user presses "collect" in the popup). It never navigates, posts, likes or messages. */
(async function () {
  const L = globalThis.SNLib;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const send = (msg) => chrome.runtime.sendMessage(msg).catch(() => null);
  const kind = () => L.kindOf(location.href);

  const blockedReason = () => {
    if (location.hostname.endsWith("facebook.com")) {
      if (/^\/(checkpoint|login)/.test(location.pathname) || document.querySelector("form#login_form")) return "פייסבוק מבקשת התחברות או אימות";
    } else if (/captcha|shieldsquare|are you for real/i.test(document.title + " " + (document.body?.innerText || "").slice(0, 400))) return "יד2 מציג בדיקת רובוט";
    return null;
  };

  const sent = new Set();
  async function scan(expand) {
    const k = kind();
    if (!k) return { found: 0, fresh: [] };
    let items = k === "facebook" ? L.extractFacebook(document) : L.extractYad2(document, location.origin);
    if (k === "facebook" && expand && items.some((i) => i.truncated)) {
      for (const i of items) if (i.truncated && i.seeMore) { i.seeMore.click(); await sleep(350); }
      items = L.extractFacebook(document);
    }
    const fresh = items.filter((i) => !sent.has(i.key));
    fresh.forEach((i) => sent.add(i.key));
    return { found: items.length, fresh: fresh.map(({ key, text, url }) => ({ key, text, url })) };
  }

  async function collect({ scroll, expand }) {
    const k = kind();
    const steps = scroll ? (k === "facebook" ? 6 : 4) : 1;
    let found = 0, queued = 0;
    for (let s = 0; s < steps; s++) {
      const why = blockedReason();
      if (why) { await send({ type: "blocked", reason: why }); return { found, queued, blocked: true }; }
      const r = await scan(expand);
      found = Math.max(found, r.found);
      if (r.fresh.length) { queued += r.fresh.length; await send({ type: "items", kind: k, items: r.fresh, pageUrl: location.href }); }
      if (s < steps - 1) { window.scrollBy({ top: window.innerHeight * 0.9, behavior: "smooth" }); await sleep(2500 + Math.random() * 2500); }
    }
    return { found, queued };
  }

  chrome.runtime.onMessage.addListener((msg, _sender, reply) => {
    if (msg.type === "count") { scan(false).then((r) => reply({ found: r.found })); return true; }
    if (msg.type === "collectNow") { send({ type: "hello", url: location.href }).then((role) => collect({ scroll: true, expand: role?.config.expandSeeMore })).then(reply); return true; }
  });

  const first = await send({ type: "hello", url: location.href });
  if (!first) return;
  if (first.detail) {
    // A Yad2 listing opened by the extension to read the advertiser's name and WhatsApp number. Nothing is clicked.
    await sleep(2500 + Math.random() * 1500);
    const why = blockedReason();
    if (why) { await send({ type: "blocked", reason: why }); return; }
    await send({ type: "detail", contact: L.extractYad2Detail(document) });
    return;
  }
  if (first.auto) {
    const why = blockedReason();
    if (why) { await send({ type: "blocked", reason: why }); return; }
    await sleep(3000 + Math.random() * 2000);
    const r = await collect({ scroll: true, expand: first.config.expandSeeMore });
    await send({ type: "done", ...r });
    return;
  }
  // Passive mode. Facebook and Yad2 change pages without reloading, so re-check where we are as the address changes.
  let lastUrl = "", role = null;
  for (;;) {
    if (location.href !== lastUrl) { lastUrl = location.href; role = kind() ? await send({ type: "hello", url: lastUrl }) : null; }
    if (role?.source && !role.config.paused && document.visibilityState === "visible" && !blockedReason()) await collect({ scroll: false, expand: role.config.expandSeeMore });
    await sleep(4000);
  }
})();
