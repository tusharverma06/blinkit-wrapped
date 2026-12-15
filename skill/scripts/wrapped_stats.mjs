// Blinkit Wrapped stats (v3). Runs locally; no network.
// Inputs: captures.json from the capture step (list pages + optional order-detail responses).
// Output: payload.json with aggregates only. No name, region, order IDs, addresses, or receipts.
//
// Usage: node wrapped_stats.mjs --year 2026 --in captures.json --out payload.json

process.env.TZ = "Asia/Kolkata"; // every date and hour is IST

import { readFileSync, writeFileSync } from "node:fs";
import { computeStats } from "./lib/stats.mjs";

const fail = (msg) => { console.error(`error: ${msg}`); process.exit(2); };

function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i += 2) {
    const k = argv[i], v = argv[i + 1];
    if (!k || !k.startsWith("--") || v === undefined) fail("bad arguments");
    out[k.slice(2)] = v;
  }
  return out;
}

const args = parseArgs(process.argv.slice(2));
const year = Number(args.year);
if (!Number.isInteger(year) || year < 2000 || year > new Date().getFullYear()) fail("year out of range");
if (!args.in || !args.out) fail("--in and --out are required");

let entries;
try { entries = JSON.parse(readFileSync(args.in, "utf8")); } catch { fail("cannot read input"); }

let result;
try { result = computeStats(entries, year); } catch (e) { fail(e.message); }
writeFileSync(args.out, JSON.stringify(result.payload, null, 2));
console.log(JSON.stringify(result, null, 2));
