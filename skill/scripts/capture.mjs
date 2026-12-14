// Collects the user's own Blinkit order-history pages.
// Opens a separate browser window, waits for the user to sign in there, then
// scrolls the orders page until the year is covered. The site makes every
// request itself; this only keeps a copy of the order-history responses.
//
// Usage: node capture.mjs --year 2026 --out captures.json
// Exit codes: 0 complete, 3 saved but incomplete, 2 failed or cancelled.

process.env.TZ = "Asia/Kolkata";

import { readFileSync, writeFileSync } from "node:fs";
import { openBrowser, sleep } from "./lib/browser.mjs";
import { inferBlinkitYears, parseBlinkit } from "./lib/parsers.js";

const arg = (name) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : undefined; };
const args = { year: arg("year"), out: arg("out"), url: arg("url"), stall: arg("stall") };
const year = Number(args.year);
const ordersUrl = args.url || "https://blinkit.com/account/orders"; // --url is for the local test page
if (!Number.isInteger(year) || !args.out) { console.error("usage: node capture.mjs --year 2026 --out captures.json"); process.exit(2); }

const SIGN_IN_LIMIT_MS = 10 * 60 * 1000;
const STALL_LIMIT_MS = Number(args.stall || 30000);

const interceptor = readFileSync(new URL("./browser/interceptor.js", import.meta.url), "utf8");
const collector = `(() => {
  window.__wrappedPages = [];
  window.addEventListener("message", (e) => {
    const d = e.data;
    if (e.source === window && d && d.__groceryBudget && /\\/layout\\/order_history/.test(d.url)) {
      window.__wrappedPages.push({ url: d.url, body: d.body, pageUrl: location.origin + location.pathname });
    }
  });
})();`;

const pages = new Map(); // by URL, so a reload does not duplicate a page
let finished = false; // Blinkit says there are no older orders

function keep(batch) {
  for (const p of batch || []) {
    let parsed;
    try { parsed = parseBlinkit(JSON.parse(p.body)); } catch { continue; }
    if (!parsed) continue;
    pages.set(p.url, p);
    finished = parsed.end;
  }
}

function progress() {
  const byId = new Map();
  for (const p of pages.values()) for (const o of parseBlinkit(JSON.parse(p.body)).orders) byId.set(o.id, o);
  const orders = inferBlinkitYears([...byId.values()]).filter((o) => o.dateParts);
  const yearOf = (o) => o.dateParts.year || new Date(o.ts).getFullYear();
  return { inYear: orders.filter((o) => yearOf(o) === year && o.status !== "cancelled").length, passed: orders.some((o) => yearOf(o) < year) };
}

let browser;
try {
  browser = await openBrowser({ headless: !!process.env.WRAPPED_TEST }); // tests run without a window
  const { evaluate, goto, runBeforePage } = browser;
  const drain = async () => keep(await evaluate("(window.__wrappedPages || []).splice(0)").catch((e) => { if (/closed/.test(e.message)) throw e; return []; }));
  await runBeforePage(interceptor);
  await runBeforePage(collector);
  await goto(ordersUrl);
  console.log("A browser window is open. Sign in to Blinkit there; your orders are read once you are in.");

  // Wait for the first orders page. After a sign-in the site may land elsewhere,
  // so go back to the orders page when no sign-in prompt is showing.
  const giveUp = Date.now() + SIGN_IN_LIMIT_MS;
  let lastVisit = Date.now();
  while (!pages.size) {
    if (Date.now() > giveUp) throw new Error("no sign-in within 10 minutes");
    await sleep(1000);
    await drain();
    if (pages.size || Date.now() - lastVisit < 8000) continue;
    const signedOut = await evaluate(`/\\b(log ?in|sign ?in|verify|otp)\\b/i.test(document.body ? document.body.innerText.slice(0, 3000) : "login") || !!document.querySelector("input[type=tel]")`).catch(() => true);
    if (!signedOut) { lastVisit = Date.now(); await goto(ordersUrl); }
  }
  console.log("Signed in. Reading your orders...");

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
      if (seen % 5 === 0) console.log(`${state.inYear} orders from ${year} so far`);
    } else if (Date.now() - lastNew > STALL_LIMIT_MS) break;
  }

  const complete = finished || state.passed;
  const out = [...pages.values()];
  if (!complete) out.push({ incomplete: true });
  writeFileSync(args.out, JSON.stringify(out), { mode: 0o600 });
  console.log(complete ? `Done: ${state.inYear} orders from ${year}.` : `INCOMPLETE: the page stopped loading after ${state.inYear} orders from ${year}. Run it again.`);
  process.exitCode = complete ? 0 : 3;
} catch (e) {
  console.error(`error: ${e.message}`);
  process.exitCode = 2;
} finally {
  await browser?.close();
}
