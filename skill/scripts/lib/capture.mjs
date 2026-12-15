// Collects the user's own Blinkit order-history pages.
// Opens a separate browser window, waits for the user to sign in there, then
// scrolls the orders page until the year is covered. The site makes every
// request itself; this only keeps a copy of the order-history responses.
// Returns { pages, complete, inYear }. pages stay in memory; the caller decides where they go.

import { readFileSync } from "node:fs";
import { openBrowser, sleep } from "./browser.mjs";
import { inferBlinkitYears, parseBlinkit } from "./parsers.js";

const SIGN_IN_LIMIT_MS = 10 * 60 * 1000;
const BLOCKED_LIMIT_MS = 30 * 1000; // a "you have been blocked" page that stays this long is not a passing check
const NO_ORDERS_LIMIT_MS = 3 * 60 * 1000; // signed in this long with no order list means the site changed

export const BLOCKED = "Blinkit blocked this connection. Turn off any VPN or proxy, or try another Wi-Fi network, then run it again.";
export const UNREADABLE = "Signed in, but your orders could not be read. Blinkit may have changed its website. Please report it at https://github.com/tusharverma06/blinkit-wrapped/issues";
const interceptor = readFileSync(new URL("../browser/interceptor.js", import.meta.url), "utf8");
const collector = `(() => {
  window.__wrappedPages = [];
  window.addEventListener("message", (e) => {
    const d = e.data;
    if (e.source === window && d && d.__groceryBudget && /\\/layout\\/order_history/.test(d.url)) {
      window.__wrappedPages.push({ url: d.url, body: d.body, pageUrl: location.origin + location.pathname });
    }
  });
})();`;

// log(message) gets the progress lines: "A browser window is open...", "Signed in...", "N orders from YEAR so far".
// --url (ordersUrl) and stallMs are for the local test page.
export async function capture({ year, ordersUrl = "https://blinkit.com/account/orders", stallMs = 30000, headless = false, log = () => {}, onBrowser }) {
  const pages = new Map(); // by URL, so a reload does not duplicate a page
  let finished = false; // Blinkit says there are no older orders
  let unreadableAt = 0; // when an order list arrived that we could not read

  const keep = (batch) => {
    for (const p of batch || []) {
      let parsed;
      try { parsed = parseBlinkit(JSON.parse(p.body)); } catch {}
      if (!parsed) { unreadableAt ||= Date.now(); continue; }
      pages.set(p.url, p);
      finished = parsed.end;
    }
  };

  const progress = () => {
    const byId = new Map();
    for (const p of pages.values()) for (const o of parseBlinkit(JSON.parse(p.body)).orders) byId.set(o.id, o);
    const orders = inferBlinkitYears([...byId.values()]).filter((o) => o.dateParts);
    const yearOf = (o) => o.dateParts.year || new Date(o.ts).getFullYear();
    return { inYear: orders.filter((o) => yearOf(o) === year && o.status !== "cancelled").length, passed: orders.some((o) => yearOf(o) < year) };
  };

  const browser = await openBrowser({ headless });
  onBrowser?.(browser);
  try {
    const { evaluate, goto, runBeforePage } = browser;
    const drain = async () => keep(await evaluate("(window.__wrappedPages || []).splice(0)").catch((e) => { if (/closed/.test(e.message)) throw e; return []; }));
    await runBeforePage(interceptor);
    await runBeforePage(collector);
    await goto(ordersUrl);
    log("A browser window is open. Sign in to Blinkit there; your orders are read once you are in.");

    // Wait for the first orders page. After a sign-in the site may land elsewhere,
    // so go back to the orders page when no sign-in prompt is showing.
    const giveUp = Date.now() + SIGN_IN_LIMIT_MS;
    let lastVisit = Date.now(), blockedSince = 0, signedInSince = 0;
    const look = `(() => { const t = (document.title + " " + (document.body ? document.body.innerText.slice(0, 3000) : "")); return {
      blocked: /you have been blocked|error 1020|you don't have permission to access/i.test(t),
      signedOut: !document.body || /\\b(log ?in|sign ?in|verify|otp)\\b/i.test(t) || !!document.querySelector("input[type=tel]") }; })()`;
    while (!pages.size) {
      if (Date.now() > giveUp) throw new Error("no sign-in within 10 minutes");
      await sleep(1000);
      await drain();
      if (pages.size) break;
      if (unreadableAt && Date.now() - unreadableAt > 20000) throw new Error(UNREADABLE);
      const page = await evaluate(look).catch((e) => { if (/closed/.test(e.message)) throw e; return { blocked: false, signedOut: true }; });
      blockedSince = page.blocked ? blockedSince || Date.now() : 0;
      if (blockedSince && Date.now() - blockedSince > BLOCKED_LIMIT_MS) throw new Error(BLOCKED);
      signedInSince = !page.blocked && !page.signedOut ? signedInSince || Date.now() : 0;
      if (signedInSince && Date.now() - signedInSince > NO_ORDERS_LIMIT_MS) throw new Error(UNREADABLE);
      if (signedInSince && Date.now() - lastVisit > 8000) { lastVisit = Date.now(); await goto(ordersUrl); }
    }
    log("Signed in. Reading your orders...");

    let lastNew = Date.now(), seen = pages.size, state = progress();
    while (!finished && !state.passed) {
      // A small scroll up first makes the site notice the bottom again after a stall.
      await evaluate(`(() => { const e = document.scrollingElement; if (${Date.now() - lastNew > 5000}) scrollTo(0, e.scrollHeight - innerHeight * 2.5); setTimeout(() => scrollTo(0, e.scrollHeight), 150); })()`);
      await sleep(1200 + Math.random() * 600);
      await drain();
      if (pages.size > seen) {
        seen = pages.size;
        lastNew = Date.now();
        state = progress();
        if (seen % 5 === 0) log(`${state.inYear} orders from ${year} so far`);
      } else if (Date.now() - lastNew > stallMs) break;
    }

    const complete = finished || state.passed;
    const out = [...pages.values()];
    if (!complete) out.push({ incomplete: true });
    return { pages: out, complete, inYear: state.inYear };
  } finally {
    await browser.close();
  }
}
