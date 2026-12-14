// Pure aggregation helpers used by the dashboard (and the tests).
import { categorize } from "./categorize.js";

export const PLATFORMS = ["blinkit", "zepto", "instamart"];
export const PLATFORM_NAMES = { blinkit: "Blinkit", zepto: "Zepto", instamart: "Instamart" };

export const monthKey = (ts) => {
  const d = new Date(ts);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
};

export const monthLabel = (key, long = false) => {
  const [y, m] = key.split("-").map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString("en-IN", { month: long ? "long" : "short", year: long ? "numeric" : "2-digit" });
};

// What you actually paid: cancelled orders count as 0, refunds are subtracted.
export const spendOf = (o) => (o.status === "cancelled" ? 0 : Math.max(0, (o.total || 0) - (o.refund || 0)));

// Per-item prices aren't in any of the three APIs, so an order's spend is split
// across its items in proportion to quantity. Category totals are estimates.
export function splitOrder(o, matchers, overrides) {
  const spend = spendOf(o);
  const items = o.items && o.items.length ? o.items : [{ name: "(items not listed)", qty: 1 }];
  const units = items.reduce((s, i) => s + (i.qty || 1), 0) || 1;
  return items.map((i) => ({
    name: i.name,
    qty: i.qty || 1,
    category: i.name === "(items not listed)" ? "Other" : categorize(i.name, matchers, overrides),
    est: (spend * (i.qty || 1)) / units,
  }));
}

export function aggregate(orders, { matchers, overrides = {}, platforms = PLATFORMS } = {}) {
  const months = {};
  const items = {};
  const kept = orders.filter((o) => o.ts && platforms.includes(o.platform));
  for (const o of kept) {
    const mk = monthKey(o.ts);
    const m = (months[mk] ||= { key: mk, total: 0, orders: 0, cancelled: 0, byPlatform: {}, byCategory: {} });
    const spend = spendOf(o);
    if (o.status === "cancelled") m.cancelled++;
    else m.orders++;
    m.total += spend;
    m.byPlatform[o.platform] = (m.byPlatform[o.platform] || 0) + spend;
    for (const li of splitOrder(o, matchers, overrides)) {
      m.byCategory[li.category] = (m.byCategory[li.category] || 0) + li.est;
      if (o.status === "cancelled") continue;
      const k = li.name.toLowerCase();
      const it = (items[k] ||= { name: li.name, category: li.category, qty: 0, est: 0, orders: 0, platforms: new Set(), months: new Set() });
      it.qty += li.qty;
      it.est += li.est;
      it.orders++;
      it.platforms.add(o.platform);
      it.months.add(mk);
    }
  }
  return { months, items, orders: kept };
}

export function lastNMonthKeys(n, endKey) {
  const [y, m] = endKey.split("-").map(Number);
  const out = [];
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(y, m - 1 - i, 1);
    out.push(monthKey(d.getTime()));
  }
  return out;
}

// Linear projection to month end (only meaningful for the current month).
export function projectMonth(spent, key, now = new Date()) {
  const [y, m] = key.split("-").map(Number);
  const days = new Date(y, m, 0).getDate();
  if (now.getFullYear() !== y || now.getMonth() + 1 !== m) return null;
  const elapsed = Math.max(1, now.getDate() - 1 + now.getHours() / 24);
  return (spent / elapsed) * days;
}

export function budgetState(spent, budget, projected) {
  if (!budget) return null;
  if (spent > budget) return "over";
  if (spent >= 0.85 * budget || (projected && projected > budget)) return "warn";
  return "ok";
}

export const inr = (n, digits = 0) =>
  "₹" + (n || 0).toLocaleString("en-IN", { maximumFractionDigits: digits, minimumFractionDigits: digits });
