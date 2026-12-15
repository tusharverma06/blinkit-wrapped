#!/usr/bin/env node
// One command for any agent: opens a Blinkit sign-in window, reads the year's
// orders, draws the card into Downloads and deletes the order data.
//
//   npx -y github:tusharverma06/blinkit-wrapped               waits until the card is saved
//   npx -y github:tusharverma06/blinkit-wrapped --background  returns at once; then...
//   npx -y github:tusharverma06/blinkit-wrapped --status      ...waits up to 45 s for news
//
// Options: --year 2026  --design bag|yellow|kraft
// Exit codes: 0 card saved (or still running for --background/--status), 1 failed, 2 bad arguments.

import { spawn } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { capture } from "./lib/capture.mjs";
import { computeStats } from "./lib/stats.mjs";
import { renderCard } from "./lib/render.mjs";

process.env.TZ = "Asia/Kolkata"; // every date and hour is IST

const script = (name) => fileURLToPath(new URL(name, import.meta.url));
const STATUS = join(tmpdir(), "blinkit-wrapped-status.json"); // state only, never order data
const DESIGNS = ["bag", "yellow", "kraft"];
const ist = (opt) => Number(new Date().toLocaleString("en-IN", { timeZone: "Asia/Kolkata", ...opt }));
const thisYear = ist({ year: "numeric" });

const argv = process.argv.slice(2);
const flag = (name) => argv.includes(`--${name}`);
const arg = (name) => { const i = argv.indexOf(`--${name}`); return i >= 0 ? argv[i + 1] : undefined; };
const year = Number(arg("year") ?? (ist({ month: "numeric" }) === 12 ? thisYear : thisYear - 1));
const design = arg("design") ?? "bag";
if (!Number.isInteger(year) || year < 2015 || year > thisYear) bad(`--year must be between 2015 and ${thisYear}`);
if (!DESIGNS.includes(design)) bad(`--design must be one of ${DESIGNS.join(", ")}`);

function bad(m) { console.error(`error: ${m}`); process.exit(2); }

const SAY = {
  "signing-in": "A Blinkit window is open on this computer. Ask the user to sign in there with their phone number and the code Blinkit texts them. Never ask for the code in chat.",
  reading: "Signed in. Reading this year's orders.",
  drawing: "All orders read. Drawing the card.",
};

const readStatus = () => { try { return JSON.parse(readFileSync(STATUS, "utf8")); } catch { return null; } };
const alive = (pid) => { try { process.kill(pid, 0); return true; } catch { return false; } };
const running = (s) => s && SAY[s.state] && alive(s.pid);

function report(s) {
  if (!s) return console.log("Nothing has started yet. Run it with --background first."), 1;
  if (s.state === "done") {
    console.log(`DONE. Card saved to: ${s.file}`);
    console.log(`${s.orders} orders in ${s.year}, ₹${Number(s.total).toLocaleString("en-IN")} spent, tag: ${s.tag}.`);
    console.log("The order data was deleted; only the image is kept. Show the user the card and remind them it shows what they spent.");
    return 0;
  }
  if (s.state === "failed") return console.log(`FAILED: ${s.error}`), 1;
  if (!alive(s.pid)) return console.log("FAILED: the run stopped unexpectedly. Start it again."), 1;
  console.log(`RUNNING: ${SAY[s.state]}${s.progress ? ` (${s.progress})` : ""} Check again with --status.`);
  return 0;
}

// --status: wait up to 45 s for the state to change, then report.
if (flag("status")) {
  const before = readStatus()?.state, until = Date.now() + 45000;
  while (Date.now() < until) {
    const s = readStatus();
    if (!running(s) || s.state !== before) break;
    await new Promise((r) => setTimeout(r, 500));
  }
  process.exit(report(readStatus()));
}

// --background: start a detached worker and return at once.
if (flag("background")) {
  if (running(readStatus())) { report(readStatus()); process.exit(0); }
  const child = spawn(process.execPath, [script("wrapped.mjs"), "--worker", "--year", String(year), "--design", design], { detached: true, stdio: "ignore" });
  child.unref();
  writeFileSync(STATUS, JSON.stringify({ state: "signing-in", pid: child.pid, year }), { mode: 0o600 });
  console.log(`STARTED Blinkit Wrapped ${year}. ${SAY["signing-in"]}`);
  console.log("Then run the same command with --status until it says DONE or FAILED.");
  process.exit(0);
}

// Foreground or --worker: do the whole job, in this process. Order data stays in memory.
const worker = flag("worker");
const status = { state: "signing-in", pid: process.pid, year };
const save = (patch) => { Object.assign(status, patch); writeFileSync(STATUS, JSON.stringify(status), { mode: 0o600 }); };
const say = (m) => { if (!worker) console.log(m); };
if (!worker && running(readStatus())) { report(readStatus()); process.exit(0); }

function savePath() {
  const dir = existsSync(join(homedir(), "Downloads")) ? join(homedir(), "Downloads") : homedir();
  for (let n = 1; ; n++) {
    const p = join(dir, `blinkit-wrapped-${year}${n > 1 ? `-${n}` : ""}.png`);
    if (!existsSync(p)) return p;
  }
}

let browser = null;
const stop = () => { save({ state: "failed", error: "stopped" }); (browser ? browser.close() : Promise.resolve()).finally(() => process.exit(1)); };
process.on("SIGINT", stop);
process.on("SIGTERM", stop);

let code = 1;
try {
  save({});
  say(`Blinkit Wrapped ${year}. ${SAY["signing-in"]}`);
  const test = process.env.WRAPPED_ORDERS_URL ? { ordersUrl: process.env.WRAPPED_ORDERS_URL, stallMs: 6000 } : {}; // local test page only
  const cap = await capture({
    year, ...test,
    headless: !!process.env.WRAPPED_TEST,
    onBrowser: (b) => (browser = b),
    log: (l) => {
      if (/^Signed in/.test(l)) { save({ state: "reading" }); say(SAY.reading); }
      if (/so far$/.test(l)) { save({ progress: l }); say(l); }
    },
  });
  browser = null;
  if (!cap.complete) throw new Error("Blinkit stopped loading older orders before the whole year was read. Run it again; it usually finishes on a second try.");

  save({ state: "drawing", progress: undefined });
  say(SAY.drawing);
  const { payload } = computeStats(cap.pages, year);
  const file = savePath();
  writeFileSync(file, await renderCard(payload, { design }));
  save({ state: "done", file, orders: payload.order_count, total: payload.total_spent, tag: payload.tag?.name });
  code = 0;
} catch (e) {
  save({ state: "failed", error: /window was closed/.test(e.message) ? "The Blinkit window was closed before the orders were read." : e.message });
}
if (!worker) report(status);
process.exit(code);
