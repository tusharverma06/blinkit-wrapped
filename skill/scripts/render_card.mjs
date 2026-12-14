// payload.json -> one 2160x2700 PNG, made on this computer.
// The only network request is for the product photo, from Blinkit's public image server.
//
// Usage: node render_card.mjs --in payload.json --out blinkit-wrapped-2026.png [--design yellow|kraft|bag]

import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { openBrowser } from "./lib/browser.mjs";

const arg = (name) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : undefined; };
const PAGES = { yellow: "card.html", kraft: "card.html", bag: "bag.html" };
const input = arg("in"), output = arg("out"), design = arg("design") || "yellow", strip = arg("strip") || "";
if (!input || !output || !Object.hasOwn(PAGES, design)) { console.error("usage: node render_card.mjs --in payload.json --out card.png [--design yellow|kraft|bag]"); process.exit(2); }
const payload = JSON.parse(readFileSync(input, "utf8"));

async function photo(url) {
  try {
    const u = new URL(url);
    if (u.protocol !== "https:" || u.hostname !== "cdn.grofers.com") return null;
    const r = await fetch(u, { signal: AbortSignal.timeout(10000), redirect: "error" });
    const type = r.headers.get("content-type") || "";
    if (!r.ok || !/^image\/(jpeg|png|webp|avif)/.test(type)) return null;
    return `data:${type.split(";")[0]};base64,${Buffer.from(await r.arrayBuffer()).toString("base64")}`;
  } catch { return null; } // the card then shows the item's first letter
}

const PHOTO = payload.most_repeated?.image ? await photo(payload.most_repeated.image) : null;
const browser = await openBrowser({ headless: true, size: [1200, 1600] }); // window larger than the card, or the screenshot can come out tiled
try {
  await browser.send("Emulation.setDeviceMetricsOverride", { width: 1080, height: 1350, deviceScaleFactor: 2, mobile: false });
  await browser.runBeforePage(`window.PAYLOAD=${JSON.stringify(payload)};window.PHOTO=${JSON.stringify(PHOTO)};window.DESIGN=${JSON.stringify(design)};window.STRIP=${JSON.stringify(strip)};`);
  const { errorText } = await browser.goto(new URL(`../assets/${PAGES[design]}`, import.meta.url).href);
  if (errorText) throw new Error(errorText);
  const wait = `new Promise((ok, no) => { const t = Date.now(); (function look() { if (window.CARD_ERROR) return no(new Error(window.CARD_ERROR)); if (window.CARD_READY) return ok(true); if (Date.now() - t > 10000) return no(new Error("the card did not finish drawing")); setTimeout(look, 50); })(); })`;
  await browser.evaluate(wait);
  await browser.evaluate("new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(() => ok(true))))");
  const { data } = await browser.send("Page.captureScreenshot", { format: "png" });
  writeFileSync(output, Buffer.from(data, "base64"));
  console.log(resolve(output));
} catch (e) {
  console.error(`error: ${e.message}`);
  process.exitCode = 2;
} finally {
  await browser.close();
}
