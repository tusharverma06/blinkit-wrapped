// Collects the user's own Blinkit order-history pages. See lib/capture.mjs.
//
// Usage: node capture.mjs --year 2026 --out captures.json
// Exit codes: 0 complete, 3 saved but incomplete, 2 failed or cancelled.

process.env.TZ = "Asia/Kolkata";

import { writeFileSync } from "node:fs";
import { capture } from "./lib/capture.mjs";

const arg = (name) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : undefined; };
const args = { year: arg("year"), out: arg("out"), url: arg("url"), stall: arg("stall") };
const year = Number(args.year);
if (!Number.isInteger(year) || !args.out) { console.error("usage: node capture.mjs --year 2026 --out captures.json"); process.exit(2); }

try {
  const { pages, complete, inYear } = await capture({
    year,
    ordersUrl: args.url, // --url is for the local test page
    stallMs: args.stall ? Number(args.stall) : undefined,
    headless: !!process.env.WRAPPED_TEST, // tests run without a window
    log: console.log,
  });
  writeFileSync(args.out, JSON.stringify(pages), { mode: 0o600 });
  console.log(complete ? `Done: ${inYear} orders from ${year}.` : `INCOMPLETE: the page stopped loading after ${inYear} orders from ${year}. Run it again.`);
  process.exitCode = complete ? 0 : 3;
} catch (e) {
  console.error(`error: ${e.message}`);
  process.exitCode = 2;
}
