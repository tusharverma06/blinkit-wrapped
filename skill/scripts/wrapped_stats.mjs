// Blinkit Wrapped stats (v3). Runs locally; no network.
// Inputs: captures.json from the capture step (list pages + optional order-detail responses).
// Output: payload.json with aggregates only. No name, region, order IDs, addresses, or receipts.
//
// Usage: node wrapped_stats.mjs --year 2026 --in captures.json --out payload.json

process.env.TZ = "Asia/Kolkata"; // every date and hour is IST

import { readFileSync, writeFileSync } from "node:fs";
import { parseCapture, inferBlinkitYears } from "./lib/parsers.js";
import { parseOrderDetail } from "./lib/detail.js";
import { isPrivate } from "./lib/private_items.js";
import { rankTags } from "./lib/tags.js";

const MAX_ENTRIES = 5000;
const MAX_BODY = 8 * 1024 * 1024;
const IST_OFFSET_MS = 19800000;
const DAY_MS = 86400000;
const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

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
if (!Array.isArray(entries) || entries.length > MAX_ENTRIES) fail("bad input");

// 1) Read captures. List pages carry totals, status, product thumbnails and
//    "Arrived in N minutes". Detail responses add exact lines, bill and year.
const listOrders = {};
const details = {};
for (const e of entries) {
  if (!e || typeof e.url !== "string" || typeof e.body !== "string" || e.body.length > MAX_BODY) continue;
  let json;
  try { json = JSON.parse(e.body); } catch { continue; }

  if (/order_details/.test(e.url)) {
    const id = (e.url.match(/order_details\/(\d+)/) || [])[1];
    const d = parseOrderDetail(json);
    if (id && d) details[id] = d;
    continue;
  }

  const parsed = parseCapture(e.url, e.body, typeof e.pageUrl === "string" ? e.pageUrl : "");
  if (!parsed || parsed.platform !== "blinkit") continue;
  // Arrival minutes live on each order's title in the list response.
  const arrivedById = {};
  const moreById = {}; // "+N" tile: products beyond the visible thumbnails
  for (const sn of json?.response?.snippets || []) {
    if (!/order_history/i.test(sn.widget_type || "")) continue;
    for (const it of sn?.data?.items || []) {
      const id = it?.tracking?.common_attributes?.order_id;
      const m = String(it?.data?.title?.text || "").match(/Arrived in (\d+) minute/i);
      if (id && m) arrivedById[String(id)] = +m[1];
    }
    const orderId = (JSON.stringify(sn).match(/"order_id":\s*"?(\d+)/) || [])[1];
    const more = JSON.stringify(sn).match(/"\+ ?(\d+)"/);
    if (orderId && more) {
      moreById[orderId] = +more[1];
    }
  }
  for (const o of parsed.orders) {
    listOrders[o.id] = { ...listOrders[o.id], ...o, arrivedMin: arrivedById[o.id] ?? null, moreItems: moreById[o.id] ?? 0 };
  }
}

// 2) Dates. Detail gives the full date; list needs the year inferred.
const list = Object.values(listOrders);
inferBlinkitYears(list);

const orders = list.map((o) => {
  const d = details[o.id];
  return {
    id: o.id,
    status: o.status,
    placedMs: d?.placed_at_ms ?? o.ts,
    timed: !!d?.placed_at_ms || !!o.dateParts?.timed,
    total: d?.bill?.["Bill total"] ?? o.total,
    billed: d ? { mrp: d.bill?.MRP ?? null, total: d.bill?.["Bill total"] ?? null } : null,
    arrivedMin: d?.delivery_minutes ?? o.arrivedMin,
    listNames: (o.items || []).map((i) => i.name),
    images: Object.fromEntries((o.items || []).filter((i) => i.image).map((i) => [i.name, i.image])),
    moreItems: o.moreItems || 0,
    lines: d ? d.lines : null,
  };
}).filter((o) => o.placedMs);

const inYear = orders.filter((o) => new Date(o.placedMs).getFullYear() === year);
const live = inYear.filter((o) => o.status !== "cancelled");
if (live.length === 0) fail(`no Blinkit orders found for ${year}`);
const sorted = [...live].sort((a, b) => a.placedMs - b.placedMs);

// 3) Money. Cancelled = 0. Refunds are not in any response seen yet, so none are subtracted.
const spend = (o) => Math.max(0, o.total || 0);
const amounts = live.map(spend).sort((a, b) => a - b);
const total = amounts.reduce((s, x) => s + x, 0);
const median = (arr) => (arr.length ? arr[Math.floor(arr.length / 2)] : null);
const medianOrder = amounts.length % 2
  ? amounts[(amounts.length - 1) / 2]
  : Math.round((amounts[amounts.length / 2 - 1] + amounts[amounts.length / 2]) / 2);
const biggest = live.reduce((b, o) => (spend(o) > spend(b) ? o : b));
const smallest = live.reduce((b, o) => (spend(o) < spend(b) ? o : b));

// 4) Days, streaks and gaps (IST calendar days).
const dayNum = (ms) => Math.floor((ms + IST_OFFSET_MS) / DAY_MS);
// Calendar date in IST, not UTC: a 1 am order must not report the previous day.
const istDate = (ms) => new Date(ms + IST_OFFSET_MS).toISOString().slice(0, 10);
const perDay = new Map();
for (const o of live) perDay.set(dayNum(o.placedMs), (perDay.get(dayNum(o.placedMs)) || 0) + 1);
const days = [...perDay.keys()].sort((a, b) => a - b);
let best = 0, cur = 0, prev = null;
for (const d of days) { cur = prev !== null && d - prev === 1 ? cur + 1 : 1; best = Math.max(best, cur); prev = d; }

const gaps = [];
for (let i = 1; i < sorted.length; i++) gaps.push(dayNum(sorted[i].placedMs) - dayNum(sorted[i - 1].placedMs));
gaps.sort((a, b) => a - b);
const medianGap = median(gaps);

const daysCovered = dayNum(sorted[sorted.length - 1].placedMs) - dayNum(sorted[0].placedMs); // span between first and last order
const ordersPerWeek = Math.round((live.length / (Math.max(daysCovered, 7) / 7)) * 10) / 10;

// 5) Hours and weekdays. Blinkit drops the time of day from earlier years' orders, so hours are null there.
const timed = live.every((o) => o.timed);
const hourOf = (ms) => new Date(ms).getHours();
const inLateWindow = (h) => h >= 23 || h < 5; // 11 pm to 5 am
const lateNight = live.filter((o) => inLateWindow(hourOf(o.placedMs))).length;
const hourCounts = new Array(24).fill(0);
for (const o of live) hourCounts[hourOf(o.placedMs)]++;
const busiestHour = hourCounts.indexOf(Math.max(...hourCounts));
const dayCounts = new Array(7).fill(0);
for (const o of live) dayCounts[new Date(o.placedMs).getDay()]++;
const busiestWeekday = WEEKDAYS[dayCounts.indexOf(Math.max(...dayCounts))];
const latestHour = hourOf(sorted[sorted.length - 1].placedMs);

// 6) Delivery times: list text covers every order that has it.
const minutes = live.map((o) => o.arrivedMin).filter((m) => m != null && m >= 0).sort((a, b) => a - b);
const deliveryStats = minutes.length
  ? { median: median(minutes), fastest: minutes[0], slowest: minutes[minutes.length - 1], count: minutes.length }
  : { median: null, fastest: null, slowest: null, count: 0 };
const firstShareable = (o) => o.listNames.find((n) => !isPrivate(n)) || null; // private items never reach the card
const fastestOrder = live.filter((o) => o.arrivedMin != null && firstShareable(o)).sort((a, b) => a.arrivedMin - b.arrivedMin)[0] || null;

// 7) Months.
const monthly = Array.from({ length: 12 }, (_, i) => ({ m: i + 1, spend: 0, orders: 0 }));
for (const o of live) {
  const m = new Date(o.placedMs).getMonth();
  monthly[m].spend += spend(o);
  monthly[m].orders++;
}
monthly.forEach((m) => (m.spend = Math.round(m.spend)));
const busiestMonth = monthly.reduce((b, m) => (m.spend > b.spend ? m : b)).m;

// 8) Products. Repeats are counted by normalized name, so "Pack of 2" variants count separately.
const nameKey = (n) => n.toLowerCase().replace(/\s+/g, " ").trim();
const productOrders = new Map();
let itemThumbs = 0;
for (const o of live) {
  const seen = new Set();
  itemThumbs += o.moreItems;
  for (const name of o.listNames) {
    itemThumbs++;
    const k = nameKey(name);
    if (seen.has(k)) continue;
    seen.add(k);
    const p = productOrders.get(k) || { name, orders: 0, image: o.images[name] || null };
    p.orders++;
    productOrders.set(k, p);
  }
}
const ranked = [...productOrders.values()].filter((p) => !isPrivate(p.name)).sort((a, b) => b.orders - a.orders);
const topProduct = ranked[0] ? { name: ranked[0].name, orders: ranked[0].orders, image: ranked[0].image } : null;
const mostRepeated = topProduct && topProduct.orders > 1 ? topProduct : null;
const itemsPerOrder = Math.round((itemThumbs / live.length) * 10) / 10;

// 9) Detail-only values. Null unless every order has a detail capture.
const fullDetail = live.every((o) => o.lines);
let saved = null;
if (live.some((o) => o.billed && o.billed.mrp != null && o.billed.total != null)) {
  const withBill = live.filter((o) => o.billed && o.billed.mrp != null);
  saved = withBill.reduce((s, o) => s + (o.billed.mrp - o.billed.total), 0);
}
const units = fullDetail ? live.reduce((s, o) => s + o.lines.reduce((x, l) => x + (l.qty || 0), 0), 0) : null;

// 10) The tag. Private items are dropped first, so no tag can hint at one.
const spendOn = (pick) => live.filter(pick).reduce((s, o) => s + spend(o), 0);
const lines = live.flatMap((o) => [...new Set(o.listNames.map(nameKey))]).filter((n) => !isPrivate(n));
const tags = rankTags({
  count: live.length,
  orders: live.map((o) => {
    const d = new Date(o.placedMs);
    return { hour: timed ? d.getHours() : NaN, weekday: d.getDay(), month: d.getMonth() + 1, names: o.listNames.filter((n) => !isPrivate(n)) };
  }),
  perWeek: ordersPerWeek,
  maxPerDay: Math.max(...perDay.values()),
  streak: best,
  repeatDays: [...perDay.values()].filter((n) => n > 1).length / perDay.size,
  longestGap: gaps.length ? gaps[gaps.length - 1] : 0,
  total,
  avg: total / live.length,
  median: medianOrder,
  biggest: spend(biggest),
  under100: live.filter((o) => spend(o) < 100).length / live.length,
  activeMonths: monthly.filter((m) => m.orders).length,
  topMonthShare: total ? Math.max(...monthly.map((m) => m.spend)) / total : 0,
  paydayShare: total ? spendOn((o) => new Date(o.placedMs).getDate() <= 5) / total : 0,
  medianDelivery: deliveryStats.median,
  topItemOrders: topProduct ? topProduct.orders : 0,
  itemLines: lines.length,
  distinctShare: lines.length ? new Set(lines).size / lines.length : 0,
  singleItem: live.filter((o) => o.listNames.length + o.moreItems === 1).length / live.length,
  itemsPerOrder,
});

const payload = {
  v: 3,
  year,
  currency: "INR",
  tag: { name: tags[0].name, why: tags[0].when },
  total_spent: Math.round(total),
  order_count: live.length,
  avg_order: Math.round(total / live.length),
  median_order: medianOrder,
  smallest_order: Math.round(spend(smallest)),
  biggest_order: { amount: Math.round(spend(biggest)), date: istDate(biggest.placedMs) },
  first_order_date: istDate(sorted[0].placedMs),
  last_order_date: istDate(sorted[sorted.length - 1].placedMs),
  days_covered: daysCovered,
  longest_streak_days: best,
  median_gap_days: medianGap,
  orders_per_week: ordersPerWeek,
  max_orders_one_day: Math.max(...perDay.values()),
  late_night_orders: timed ? lateNight : null,
  busiest_hour: timed ? busiestHour : null,
  busiest_weekday: busiestWeekday,
  latest_order_hour: timed ? latestHour : null,
  fastest_delivery: deliveryStats.fastest,
  slowest_delivery: deliveryStats.slowest,
  median_delivery: deliveryStats.median,
  fastest_order: fastestOrder ? { minutes: fastestOrder.arrivedMin, product: firstShareable(fastestOrder), date: istDate(fastestOrder.placedMs) } : null,
  top_product: topProduct,
  most_repeated: mostRepeated,
  items_per_order: itemsPerOrder,
  monthly,
  busiest_month: busiestMonth,
  saved_on_billed_order: saved,
  units,
};

// Coverage stays local so the user can see what is complete.
const coverage = {
  other_tags_earned: tags.slice(1, 6).map((t) => `${t.name} (${t.when})`),
  orders_in_year: live.length,
  orders_with_detail: live.filter((o) => o.lines).length,
  delivery_times_found: deliveryStats.count,
  list_complete: !entries.some((e) => e && e.incomplete),
};

writeFileSync(args.out, JSON.stringify(payload, null, 2));
console.log(JSON.stringify({ payload, coverage }, null, 2));
