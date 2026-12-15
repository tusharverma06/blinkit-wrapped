// Finds a Chromium-based browser on this computer and drives it over a private
// pipe (no open port, no extra packages). Set WRAPPED_BROWSER to force a path.
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, rmSync } from "node:fs";
import { homedir, platform, tmpdir } from "node:os";
import { delimiter, join } from "node:path";

function candidates() {
  const home = homedir();
  if (platform() === "darwin") {
    const apps = ["Google Chrome", "Brave Browser", "Microsoft Edge", "Chromium", "Vivaldi", "Google Chrome Canary"];
    return ["/Applications", join(home, "Applications")].flatMap((d) => apps.map((a) => join(d, `${a}.app`, "Contents/MacOS", a)));
  }
  if (platform() === "win32") {
    const exes = ["Google/Chrome/Application/chrome.exe", "BraveSoftware/Brave-Browser/Application/brave.exe", "Microsoft/Edge/Application/msedge.exe"];
    return [process.env.PROGRAMFILES, process.env["PROGRAMFILES(X86)"], process.env.LOCALAPPDATA].filter(Boolean).flatMap((d) => exes.map((e) => join(d, e)));
  }
  const names = ["google-chrome", "google-chrome-stable", "chromium", "chromium-browser", "brave-browser", "microsoft-edge", "microsoft-edge-stable"];
  return (process.env.PATH || "").split(delimiter).flatMap((d) => names.map((n) => join(d, n)));
}

// A browser that Playwright downloaded also works.
function playwright() {
  const root = platform() === "darwin" ? join(homedir(), "Library/Caches/ms-playwright")
    : platform() === "win32" ? join(process.env.LOCALAPPDATA || "", "ms-playwright") : join(homedir(), ".cache/ms-playwright");
  if (!existsSync(root)) return [];
  const inner = ["chrome-mac-arm64", "chrome-mac-x64", "chrome-mac", "chrome-linux64", "chrome-linux", "chrome-win64", "chrome-win"];
  const bins = ["Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing", "Chromium.app/Contents/MacOS/Chromium", "chrome", "chrome.exe"];
  return readdirSync(root).filter((d) => /^chromium-\d+$/.test(d)).sort().reverse()
    .flatMap((d) => inner.flatMap((i) => bins.map((b) => join(root, d, i, b))));
}

export function findBrowser() {
  const forced = process.env.WRAPPED_BROWSER;
  if (forced) {
    if (!existsSync(forced)) throw new Error(`WRAPPED_BROWSER does not exist: ${forced}`);
    return forced;
  }
  const hit = [...candidates(), ...playwright()].find((p) => existsSync(p));
  if (!hit) throw new Error("No Chrome, Brave, Edge or Chromium found. Install one, or set WRAPPED_BROWSER to its path.");
  return hit;
}

// Opens a browser with a throwaway profile. The profile is deleted on close, so
// no sign-in is left behind and the user's normal browser is never touched.
export async function openBrowser({ headless = false, size = [1200, 900] } = {}) {
  const profile = mkdtempSync(join(tmpdir(), "blinkit-wrapped-"));
  const child = spawn(findBrowser(), [
    `--user-data-dir=${profile}`, "--remote-debugging-pipe", "--no-first-run", "--no-default-browser-check", "--disable-sync",
    "--password-store=basic", "--use-mock-keychain", `--window-size=${size.join(",")}`,
    ...(headless ? ["--headless=new", "--disable-gpu", "--hide-scrollbars"] : []), "about:blank",
  ], { stdio: ["ignore", "ignore", "ignore", "pipe", "pipe"] });

  const waiting = new Map();
  let nextId = 1, buffer = "", closed = false, sessionId;
  const onClose = () => {
    if (closed) return;
    closed = true;
    for (const { reject } of waiting.values()) reject(new Error("browser window was closed"));
    waiting.clear();
  };
  child.on("exit", onClose);
  child.on("error", onClose);
  child.stdio[3].on("error", onClose);
  child.stdio[4].setEncoding("utf8");
  child.stdio[4].on("data", (chunk) => {
    buffer += chunk;
    let end;
    while ((end = buffer.indexOf("\0")) >= 0) {
      const msg = JSON.parse(buffer.slice(0, end));
      buffer = buffer.slice(end + 1);
      const w = waiting.get(msg.id);
      if (!w) continue;
      waiting.delete(msg.id);
      if (msg.error) w.reject(new Error(msg.error.message)); else w.resolve(msg.result);
    }
  });

  const send = (method, params = {}, session = sessionId) => new Promise((resolve, reject) => {
    if (closed) return reject(new Error("browser window was closed"));
    const id = nextId++;
    waiting.set(id, { resolve, reject });
    child.stdio[3].write(`${JSON.stringify({ id, method, params, sessionId: session })}\0`);
  });

  const onSignal = () => close().finally(() => process.exit(130));
  const close = async () => {
    for (const sig of ["SIGINT", "SIGTERM"]) process.off(sig, onSignal);
    if (!closed) {
      const gone = new Promise((r) => child.once("exit", r));
      send("Browser.close").catch(() => {});
      await Promise.race([gone, new Promise((r) => setTimeout(r, 5000))]);
      if (child.exitCode === null) child.kill("SIGKILL");
    }
    rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  };
  for (const sig of ["SIGINT", "SIGTERM"]) process.once(sig, onSignal);

  try {
    let page;
    for (let i = 0; i < 50 && !page; i++) {
      page = (await send("Target.getTargets", {}, undefined)).targetInfos.find((t) => t.type === "page");
      if (!page) await sleep(100);
    }
    if (!page) throw new Error("the browser did not open a page");
    ({ sessionId } = await send("Target.attachToTarget", { targetId: page.targetId, flatten: true }, undefined));
    await send("Page.enable");
    // A covered or minimised window gets no scroll events, so the orders page stops
    // loading. This keeps the page running as if it were in front.
    await send("Emulation.setFocusEmulationEnabled", { enabled: true });
  } catch (e) {
    await close();
    throw e;
  }

  const evaluate = async (expression) => {
    const r = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
    return r.result.value;
  };
  const runBeforePage = (source) => send("Page.addScriptToEvaluateOnNewDocument", { source });
  const goto = (url) => send("Page.navigate", { url });
  return { send, evaluate, runBeforePage, goto, close };
}

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
