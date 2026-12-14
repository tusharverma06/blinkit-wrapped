// Offline checks: node scripts/test/run.mjs
// Add WINDOW=1 to also run the minimised-window check, which opens a real window.
// Uses made-up orders and a local copy of how the orders page behaves.
process.env.TZ = "Asia/Kolkata";
import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { createServer } from "node:http";
import { mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openBrowser, sleep } from "../lib/browser.mjs";
import { isPrivate } from "../lib/private_items.js";
import { FALLBACKS, TAGS, rankTags } from "../lib/tags.js";

const dir = mkdtempSync(join(tmpdir(), "bw-test-"));
const script = (n) => new URL(`../${n}`, import.meta.url).pathname;
const MONTH = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const YEAR = new Date().getFullYear() - 1; // last year is always complete

// One made-up order in the shape of Blinkit's list response. Like the real site,
// this year's dates have a time and no year; earlier ones have a year and no time.
const dateText = (at) => `${String(at.getDate()).padStart(2, "0")} ${MONTH[at.getMonth()]}` + (at.getFullYear() === new Date().getFullYear()
  ? `, ${at.getHours() % 12 || 12}:${String(at.getMinutes()).padStart(2, "0")} ${at.getHours() < 12 ? "am" : "pm"}` : ` ${at.getFullYear()}`);
let nextId = 1000;
const order = ({ at, total = 300, items = ["Plain Thing"], min = 12, status = "DELIVERED" }) => ({
  widget_type: "order_history_container_vr",
  data: { items: [
    { tracking: { common_attributes: { order_id: String(nextId++), order_status: status } }, data: {
      title: { text: status === "CANCELLED" ? "Cancelled" : `Arrived in ${min} minutes` },
      subtitle: { text: dateText(at) },
      left_underlined_subtitle: { text: `₹${total}` } } },
    { data: { horizontal_item_list: items.map((text) => ({ data: { image: { url: null, accessibility_text: { text } } } })) } },
  ] },
});
// Returns and exchanges are rows too: the date sits where the total goes.
const returned = (at) => ({ widget_type: "order_history_container_vr", data: { items: [{ tracking: { common_attributes: { order_id: String(nextId++), order_status: "DELIVERED" } },
  data: { title: { text: "Return completed" }, left_underlined_subtitle: { text: dateText(at) } } }] } });
const page = (snippets, next = null) => ({ response: { snippets, pagination: next ? { next_url: next } : {} } });
const stats = (orders, year = YEAR) => {
  writeFileSync(join(dir, "c.json"), JSON.stringify([{ url: "https://blinkit.com/v1/layout/order_history", pageUrl: "", body: JSON.stringify(page(orders)) }]));
  execFileSync("node", [script("wrapped_stats.mjs"), "--year", year, "--in", join(dir, "c.json"), "--out", join(dir, "p.json")]);
  return JSON.parse(readFileSync(join(dir, "p.json"), "utf8"));
};

// 1. Private items, and ordinary ones that look alike.
for (const n of ["Durex Air Ultra Thin Condom - 3 pcs", "Whisper Ultra Pads", "Dolo 650 Tablet", "Prega News Kit", "Classic Cigarettes", "Friends Adult Diapers"]) assert(isPrivate(n), n);
for (const n of ["SuperYou Chocolate Wafer Protein Bar", "Scotch-Brite Scrub Pad", "Amul Milk", "Pampers Baby Diaper Pants", "Classmate Notebook"]) assert(!isPrivate(n), n);
const days = (n, f) => Array.from({ length: n }, (_, i) => order(f(i, new Date(YEAR, 0, 3 + i * 3, 10 + (i % 9)))));
const priv = stats(days(30, (i, at) => ({ at, min: i === 0 ? 2 : 12, items: i < 25 ? ["Durex Condom", "Amul Milk"].slice(0, i < 20 ? 2 : 1) : ["Dolo 650 Tablet"] })));
assert.equal(priv.top_product.name, "Amul Milk");
assert(!/durex|condom|dolo|tablet/i.test(JSON.stringify(priv)), "a private item leaked into the payload");
console.log("ok  private items stay off the card");

// 2. Every tag is short, unique, and winnable by somebody.
const names = [...TAGS, ...Object.values(FALLBACKS)].map((t) => t.name);
assert.equal(new Set(names).size, names.length);
const base = { count: 100, perWeek: 2, maxPerDay: 1, streak: 2, repeatDays: 0, longestGap: 8, total: 30000, avg: 300, median: 290, biggest: 900, under100: 0, activeMonths: 12, topMonthShare: 0.1, paydayShare: 0.15, medianDelivery: 12, topItemOrders: 3, itemLines: 200, distinctShare: 0.7, singleItem: 0.1, itemsPerOrder: 2 };
const plain = (over = () => ({})) => Array.from({ length: 100 }, (_, i) => ({ hour: [9, 11, 13, 15, 18, 19, 21, 22][i % 8], weekday: i % 7, month: (i % 12) + 1, names: ["Plain Thing"], ...over(i) }));
const only = (o) => rankTags({ ...base, orders: plain(), ...o })[0].name;
const buys = (n) => only({ orders: plain(() => ({ names: [n] })) });
const at = (o) => only({ orders: plain(() => o) });
assert.equal(only({}), "Suspiciously Normal");
assert.equal(only({ count: 5, orders: plain().slice(0, 5) }), "Still Warming Up");
const wins = {
  "3 AM Philosopher": at({ hour: 3 }), "Midnight Muncher": at({ hour: 23 }), "Rooster Rival": at({ hour: 6 }), "Lunch Break Looter": at({ hour: 13 }),
  "Chai O'Clock Club": at({ hour: 16 }), "Dinner Panic": at({ hour: 20 }), "Working From Cart": only({ orders: plain((i) => ({ hour: [10, 11, 15, 12][i % 4], weekday: 1 + (i % 5), names: [] })) }),
  "Weekend Warlord": only({ orders: plain((i) => ({ weekday: i % 2 ? 0 : 6 })) }), "Monday Survivor": at({ weekday: 1 }), "Friday Fridge Raid": at({ weekday: 5 }),
  "Too Hot To Step Out": only({ orders: plain((i) => ({ month: 4 + (i % 3) })) }), "Monsoon Hermit": at({ month: 7 }), "Razai Resident": at({ month: 1 }),
  "Basically Staff": only({ perWeek: 7 }), "Doorbell DJ": only({ maxPerDay: 7 }), "Streak Freak": only({ streak: 15 }), "Forgot The Dhania": only({ repeatDays: 0.5 }),
  "Ghosted, Came Back": only({ longestGap: 90 }), "Rare Sighting": only({ perWeek: 0.2 }), "One True Love": only({ topItemOrders: 40 }), "Commitment Issues": only({ distinctShare: 0.97 }),
  "Repeat Offender": only({ distinctShare: 0.2 }), "Just One Thing": only({ singleItem: 0.8 }), "Trolley Tetris": only({ itemsPerOrder: 9 }), "Lakh Laga Diya": only({ total: 150000 }),
  "Big Cart Energy": only({ avg: 1400 }), "Chillar Champion": only({ median: 90 }), "Handling Fee Hero": only({ under100: 0.5 }), "Cart Goes Boom": only({ biggest: 6000 }),
  "One-Month Wonder": only({ topMonthShare: 0.6 }), "Payday Royalty": only({ paydayShare: 0.6 }), "Dark Store Roomie": only({ medianDelivery: 6 }), "Patience Champ": only({ medianDelivery: 28 }),
  "Zero Sugar Zealot": buys("Pepsi Zero Sugar Soft Drink - Pack of 2"), "Fizz Minister": buys("Thums Up Soft Drink"), "Battery At 1%": buys("Red Bull Energy Drink"), "Caffeine Cartel": buys("Nescafe Classic Instant Coffee"),
  "Kadak Chai Club": buys("Tata Tea Gold"), "Nariyal Negotiator": buys("Raw Pressery Coconut Water"), "Protein Baron": buys("SuperYou Chocolate Wafer Protein Bar"), "Oats & Prayers": buys("Saffola Masala Oats"),
  "Chips Sommelier": buys("Lay's American Style Cream & Onion Potato Chips"), "Namkeen Nawab": buys("Haldiram's Aloo Bhujia"), "Makhana Mogul": buys("Roasted Makhana"), "Cocoa Criminal": buys("Cadbury Dairy Milk Silk"),
  "Brain Freeze Boss": buys("Amul Vanilla Ice Cream Cup"), "Mithai Mantri": buys("Haldiram's Gulab Jamun"), "Noodle Ninja": buys("Maggi 2-Minute Noodles"), "Air Fryer Alumni": buys("McCain French Fries"),
  "Doodh Dependent": buys("Amul Taaza Toned Milk"), "Dahi Diplomat": buys("Epigamia Mishti Doi"), "Paneer Patriot": buys("Mother Dairy Paneer"), "Anda Agent": buys("Eggoz Eggs"), "Bread Winner": buys("The Health Factory Zero Maida Multigrain Bread"),
  "Sabzi Mandi Boss": buys("Onion"), "Vitamin See": buys("Banana Robusta"), "Aam Admirer": buys("Alphonso Mango"), "Ghar Ka Manager": buys("Aashirvaad Whole Wheat Atta"), "Phenyl Philosopher": buys("Surf Excel Detergent"),
  "Ten-Step Routine": buys("Minimalist Niacinamide Serum"), "Xerox Royalty": buys("Black & White Single Side Portrait"), "Lost The Charger": buys("Portronics USB Cable"), "House Party HQ": buys("Party Ice Cubes"),
  "Pet's Unpaid Intern": buys("Pedigree Dog Food"), "Tiny Boss's Staff": buys("Pampers Diaper Pants"),
};
for (const t of TAGS) assert.equal(wins[t.name], t.name);
// Overlaps: a 5% bar beaten 4x must not outrank a shopper who is all weekend.
const mix = (n, name) => (i) => (i % 100 < n ? [name] : ["Plain Thing"]);
const weekend = (i) => (i % 2 ? 0 : 6);
assert.equal(only({ orders: plain((i) => ({ weekday: weekend(i), names: mix(8, "USB Cable")(i) })) }), "Weekend Warlord");
assert.equal(only({ distinctShare: 0.97, orders: plain((i) => ({ names: mix(30, "Amul Milk")(i) })) }), "Commitment Issues");
// Both at full marks: the rarer tag wins, whichever margin is bigger.
assert.equal(only({ orders: plain((i) => ({ names: i % 2 ? ["Maggi Noodles", "Xerox"] : ["Maggi Noodles"] })) }), "Xerox Royalty");
console.log(`ok  all ${names.length} tags can be won, and overlaps settle as described`);

// 3. Cards draw for odd payloads: one order, no repeats, no delivery times, longest tag.
const render = (p, n, design = "bag") => { writeFileSync(join(dir, "r.json"), JSON.stringify(p)); const out = join(dir, n); execFileSync("node", [script("render_card.mjs"), "--in", join(dir, "r.json"), "--out", out, "--design", design]); assert(statSync(out).size > 50000); };
const one = stats([order({ at: new Date(YEAR, 5, 1, 1, 5), items: ["Condom"] })]);
assert.equal(one.tag.name, "Still Warming Up");
assert.equal(one.fastest_order, null);
assert.equal(one.biggest_order.date, `${YEAR}-06-01`);
assert.equal(one.late_night_orders, null); // no time of day for earlier years
assert.equal(stats([order({ at: new Date(), total: 250 }), returned(new Date())], YEAR + 1).total_spent, 250);
render(one, "one.png");
// A window-size mismatch once made about half the cards come out tiled.
for (let i = 0; i < 6; i++) { render(one, "again.png"); assert(readFileSync(join(dir, "again.png")).equals(readFileSync(join(dir, "one.png"))), "the same card drew differently"); }
const long = { ...priv, tag: { name: names.sort((a, b) => b.length - a.length)[0] }, total_spent: 1234567 };
for (const design of ["yellow", "kraft", "bag"]) { render(one, `one-${design}.png`, design); render(long, `long-${design}.png`, design); }
console.log("ok  cards draw");

// 4. The collector against a page that behaves like Blinkit's: it keeps its own
// reference to fetch from before load, needs a sign-in, and loads 10 orders per scroll.
const all = [];
// Newest first, 10 days apart, for almost three years. Order ids must grow over time.
const now = new Date(), when = (i) => new Date(now.getFullYear(), now.getMonth(), now.getDate() - i * 10, 12);
nextId = 5000;
for (let i = 99; i >= 0; i--) all.unshift(order({ at: when(i), status: i === 40 ? "CANCELLED" : "DELIVERED" }));
const expected = (y) => all.filter((_, i) => when(i).getFullYear() === y && i !== 40).length;
const pagesFor = (y) => Math.ceil((all.findIndex((_, i) => when(i).getFullYear() < y) + 1) / 10);
let signedIn = false, stallAfter = Infinity, served = 0;
const html = `<body><div id=a></div><script>const f=window.fetch;let next="/v1/layout/order_history?c=0",busy=false;
async function more(){if(busy||!next)return;busy=true;const r=await f(next);if(r.status!==200){document.body.innerHTML="<button>Login</button>";setTimeout(()=>f("/signin").then(()=>location.href="/home"),1500);return}
const j=await r.json();next=j.response.pagination.next_url;for(const s of j.response.snippets){const d=document.createElement("div");d.style.height="180px";a.append(d)}busy=false}
more();addEventListener("scroll",()=>{if(innerHeight+scrollY>document.body.scrollHeight-200)more()})</script>`;
const server = createServer((q, r) => {
  const u = new URL(q.url, "http://x");
  if (u.pathname === "/signin") { signedIn = true; return r.end("{}"); }
  if (u.pathname === "/home") { r.setHeader("content-type", "text/html"); return r.end("<body>Welcome</body>"); }
  if (u.pathname === "/v1/layout/order_history") {
    if (!signedIn) { r.statusCode = 401; return r.end("{}"); }
    if (++served > stallAfter) return; // never answers
    const c = +u.searchParams.get("c");
    r.setHeader("content-type", "application/json");
    return r.end(JSON.stringify(page(all.slice(c, c + 10), c + 10 < all.length ? `/v1/layout/order_history?c=${c + 10}` : null)));
  }
  r.setHeader("content-type", "text/html");
  r.end(html);
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const collect = (out, year = YEAR) => new Promise((done) => {
  const p = spawn("node", [script("capture.mjs"), "--year", year, "--out", out, "--url", `http://127.0.0.1:${server.address().port}/account/orders`, "--stall", "6000"], { env: { ...process.env, WRAPPED_TEST: "1" } });
  let text = ""; p.stdout.on("data", (d) => (text += d)); p.stderr.on("data", (d) => (text += d)); p.on("exit", (code) => done({ code, text }));
});
for (const y of [YEAR + 1, YEAR]) {
  served = 0;
  const full = await collect(join(dir, "full.json"), y);
  assert.equal(full.code, 0, full.text);
  assert(served <= pagesFor(y) + 1, `${y}: read ${served} pages, needed ${pagesFor(y)}`); // must not wander into older years
  execFileSync("node", [script("wrapped_stats.mjs"), "--year", y, "--in", join(dir, "full.json"), "--out", join(dir, "full-p.json")]);
  assert.equal(JSON.parse(readFileSync(join(dir, "full-p.json"), "utf8")).order_count, expected(y));
}
assert.equal(statSync(join(dir, "full.json")).mode & 0o77, 0);
served = 0; stallAfter = 2;
const cut = await collect(join(dir, "cut.json"));
assert.equal(cut.code, 3, cut.text);
console.log("ok  collector signs in, scrolls, stops at the right year, and reports a cut-off run");

// 5. People cover or minimise the window while it works; the page must keep scrolling.
if (process.env.WINDOW) {
const win = await openBrowser();
try {
  await win.goto("data:text/html,<body style='height:9000px'><script>n=0;addEventListener('scroll',()=>n++)</script>");
  await sleep(1000);
  const { targetInfos } = await win.send("Target.getTargets", {}, undefined);
  const { windowId } = await win.send("Browser.getWindowForTarget", { targetId: targetInfos.find((t) => t.type === "page").targetId }, undefined);
  await win.send("Browser.setWindowBounds", { windowId, bounds: { windowState: "minimized" } }, undefined);
  await sleep(1500);
  await win.evaluate("n = 0; scrollTo(0, 5000)");
  await sleep(1000);
  assert((await win.evaluate("n")) > 0, "a minimised window stopped scrolling");
} finally { await win.close(); }
console.log("ok  a minimised window keeps loading");
}

server.close(); server.closeAllConnections();
if (process.env.KEEP) console.log(dir); else rmSync(dir, { recursive: true, force: true });
