// Blinkit Wrapped for Claude Desktop: a local MCP server with no dependencies.
// Runs the skill's own code on this computer with the Node.js that ships with
// Claude Desktop. Order data never leaves the computer and is never saved; only
// the finished card is.

process.env.TZ = "Asia/Kolkata"; // every date and hour is IST

import { existsSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { capture } from "./skill/scripts/lib/capture.mjs";
import { computeStats } from "./skill/scripts/lib/stats.mjs";
import { renderCard } from "./skill/scripts/lib/render.mjs";

const DESIGNS = ["bag", "yellow", "kraft"];
const thisYear = () => Number(new Date().toLocaleString("en-IN", { timeZone: "Asia/Kolkata", year: "numeric" }));

let job = null; // one run at a time

function savePath(year) {
  const dir = existsSync(join(homedir(), "Downloads")) ? join(homedir(), "Downloads") : homedir();
  for (let n = 1; ; n++) {
    const p = join(dir, `blinkit-wrapped-${year}${n > 1 ? `-${n}` : ""}.png`);
    if (!existsSync(p)) return p;
  }
}

// Everything runs inside this process: Claude Desktop's built-in Node.js cannot
// start other Node.js processes. Order data stays in memory and is never written.
async function work(j) {
  try {
    const test = process.env.WRAPPED_ORDERS_URL ? { ordersUrl: process.env.WRAPPED_ORDERS_URL, stallMs: 6000 } : {}; // local test page only
    const cap = await capture({
      year: j.year, ...test,
      headless: !!process.env.WRAPPED_TEST,
      onBrowser: (b) => (j.browser = b),
      log: (l) => {
        if (/^Signed in/.test(l)) j.state = "reading";
        if (/so far$/.test(l)) j.progress = l;
      },
    });
    j.browser = null;
    if (j.cancelled) return;
    if (!cap.complete) throw new Error("Blinkit stopped loading older orders before the whole year was read. Start again; it usually finishes on a second try.");

    j.state = "drawing";
    const { payload } = computeStats(cap.pages, j.year);
    const file = savePath(j.year);
    writeFileSync(file, await renderCard(payload, { design: j.design }));
    const preview = await renderCard(payload, { design: j.design, jpeg: true });
    j.result = {
      file,
      preview: preview.toString("base64"),
      summary: { year: j.year, orders: payload.order_count, total_spent: payload.total_spent, tag: payload.tag?.name },
    };
    j.state = "done";
  } catch (e) {
    j.state = "failed";
    j.error = /window was closed/.test(e.message) ? "The Blinkit window was closed before the orders were read." : e.message;
  } finally {
    j.browser = null;
  }
}

function status(j) {
  if (!j) return "Nothing is running. Call start_blinkit_wrapped first.";
  if (j.state === "signing-in") return "A Blinkit window is open on this computer. The user needs to sign in there with their phone number and the code Blinkit texts them. Call check_blinkit_wrapped again.";
  if (j.state === "reading") return `Signed in. Reading this year's orders${j.progress ? ` (${j.progress})` : ""}. Call check_blinkit_wrapped again.`;
  if (j.state === "drawing") return "All orders read. Drawing the card. Call check_blinkit_wrapped again.";
  if (j.state === "failed") return `It did not finish: ${j.error}`;
  return "";
}

const tools = [
  {
    name: "start_blinkit_wrapped",
    description: "Make the user's Blinkit Wrapped card: one image with their year of Blinkit orders (total spent, streaks, most-ordered item and a funny tag). Opens a separate browser window on the user's computer where they sign in to their own Blinkit account. Everything runs on their computer. After calling this, tell the user to sign in in the window that opened, then call check_blinkit_wrapped until it returns the card.",
    inputSchema: {
      type: "object",
      properties: {
        year: { type: "integer", description: "Year to wrap. Defaults to the current year." },
        design: { type: "string", enum: DESIGNS, description: "Card look. Default bag." },
      },
    },
    annotations: { title: "Start Blinkit Wrapped", readOnlyHint: false, openWorldHint: true },
  },
  {
    name: "check_blinkit_wrapped",
    description: "Check on the Blinkit Wrapped run started with start_blinkit_wrapped. Waits up to about 40 seconds for progress. Returns the finished card image and where it was saved, or what is still happening. Keep calling it until the card comes back or it reports a failure.",
    inputSchema: { type: "object", properties: {} },
    annotations: { title: "Check Blinkit Wrapped", readOnlyHint: true },
  },
];

async function callTool(name, args = {}) {
  const text = (t) => ({ content: [{ type: "text", text: t }] });
  if (name === "start_blinkit_wrapped") {
    if (job && ["signing-in", "reading", "drawing"].includes(job.state)) return text(`Already running. ${status(job)}`);
    const year = args.year ?? thisYear();
    const design = args.design ?? "bag";
    if (!Number.isInteger(year) || year < 2015 || year > thisYear()) return { ...text(`Year must be between 2015 and ${thisYear()}.`), isError: true };
    if (!DESIGNS.includes(design)) return { ...text(`Design must be one of ${DESIGNS.join(", ")}.`), isError: true };
    job = { year, design, state: "signing-in" };
    work(job);
    return text(`Started Blinkit Wrapped ${year}. ${status(job)}`);
  }
  if (name === "check_blinkit_wrapped") {
    const start = Date.now(), before = job?.state;
    while (job && job.state === before && !["done", "failed"].includes(job.state) && Date.now() - start < 40000) await new Promise((r) => setTimeout(r, 500));
    if (job?.state !== "done") return text(status(job));
    const { file, preview, summary } = job.result;
    return {
      content: [
        { type: "image", data: preview, mimeType: "image/jpeg" },
        { type: "text", text: `Done. Full-size card saved to ${file}. ${summary.orders} orders in ${summary.year}, ₹${Number(summary.total_spent).toLocaleString("en-IN")} spent, tag: ${summary.tag}. The order data was deleted; only the image is kept. Show the user the card and where it is saved.` },
      ],
    };
  }
  return { ...text(`Unknown tool: ${name}`), isError: true };
}

// MCP over stdio: one JSON-RPC message per line. Nothing else may go to stdout.
const send = (m) => process.stdout.write(JSON.stringify(m) + "\n");
createInterface({ input: process.stdin }).on("line", async (line) => {
  let msg;
  try { msg = JSON.parse(line); } catch { return; }
  const { id, method, params } = msg;
  if (id === undefined) return; // notifications need no answer
  try {
    if (method === "initialize") {
      return send({ jsonrpc: "2.0", id, result: {
        protocolVersion: params?.protocolVersion || "2025-06-18",
        capabilities: { tools: {} },
        serverInfo: { name: "blinkit-wrapped", version: "0.2.0" },
      } });
    }
    if (method === "ping") return send({ jsonrpc: "2.0", id, result: {} });
    if (method === "tools/list") return send({ jsonrpc: "2.0", id, result: { tools } });
    if (method === "tools/call") return send({ jsonrpc: "2.0", id, result: await callTool(params?.name, params?.arguments) });
    send({ jsonrpc: "2.0", id, error: { code: -32601, message: `Method not found: ${method}` } });
  } catch (e) {
    send({ jsonrpc: "2.0", id, error: { code: -32603, message: e.message } });
  }
});

const stop = async () => {
  if (job?.browser) { job.cancelled = true; await job.browser.close().catch(() => {}); }
  process.exit(0);
};
process.stdin.on("end", stop);
process.on("SIGTERM", stop);
process.on("SIGINT", stop);
