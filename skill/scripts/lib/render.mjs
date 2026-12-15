// Draws the card from a stats payload in a hidden browser, on this computer.
// The only network request is for the product photo, from Blinkit's public image server.
// Returns the image as a Buffer: PNG at 2x (2160x2700) by default, or a 1x JPEG for a quick preview.

import { openBrowser } from "./browser.mjs";

export const PAGES = { yellow: "card.html", kraft: "card.html", bag: "bag.html" };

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

export async function renderCard(payload, { design = "bag", jpeg = false } = {}) {
  if (!Object.hasOwn(PAGES, design)) throw new Error(`design must be one of ${Object.keys(PAGES).join(", ")}`);
  const PHOTO = payload.most_repeated?.image ? await photo(payload.most_repeated.image) : null;
  const browser = await openBrowser({ headless: true, size: [1200, 1600] }); // window larger than the card, or the screenshot can come out tiled
  try {
    await browser.send("Emulation.setDeviceMetricsOverride", { width: 1080, height: 1350, deviceScaleFactor: jpeg ? 1 : 2, mobile: false });
    await browser.runBeforePage(`window.PAYLOAD=${JSON.stringify(payload)};window.PHOTO=${JSON.stringify(PHOTO)};window.DESIGN=${JSON.stringify(design)};`);
    const { errorText } = await browser.goto(new URL(`../../assets/${PAGES[design]}`, import.meta.url).href);
    if (errorText) throw new Error(errorText);
    const wait = `new Promise((ok, no) => { const t = Date.now(); (function look() { if (window.CARD_ERROR) return no(new Error(window.CARD_ERROR)); if (window.CARD_READY) return ok(true); if (Date.now() - t > 10000) return no(new Error("the card did not finish drawing")); setTimeout(look, 50); })(); })`;
    await browser.evaluate(wait);
    await browser.evaluate("new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(() => ok(true))))");
    const { data } = await browser.send("Page.captureScreenshot", jpeg ? { format: "jpeg", quality: 85 } : { format: "png" });
    return Buffer.from(data, "base64");
  } finally {
    await browser.close();
  }
}
