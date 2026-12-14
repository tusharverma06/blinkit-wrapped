// Turns each site's raw order-history JSON into one common shape:
// { key, platform, id, ts, dateText, total, refund, status, items:[{name, qty}] }
// ts = epoch ms (null for Blinkit until the year is inferred - see inferBlinkitYears)
// total/refund are in rupees. status: "delivered" | "cancelled" | "other".

const MONTHS = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11 };

export function detectPlatform(url, pageUrl = "") {
  const s = `${url} ${pageUrl}`;
  if (/blinkit\.com|grofers/i.test(s)) return "blinkit";
  if (/zepto/i.test(s)) return "zepto";
  if (/instamart|swiggy/i.test(s)) return "instamart";
  return null;
}

function normStatus(s) {
  const v = String(s || "").toUpperCase();
  if (/CANCEL|FAILED|REJECT/.test(v)) return "cancelled";
  if (/DELIVERED|COMPLETED|SUCCESS/.test(v)) return "delivered";
  return "other";
}

const rupees = (txt) => {
  const n = parseFloat(String(txt ?? "").replace(/[^0-9.]/g, ""));
  return Number.isFinite(n) ? n : 0;
};

// ---------- Blinkit (layout / widget response) ----------
export function parseBlinkitDate(text) {
  // This year: "12 Nov, 4:48 pm". Earlier years: "12 Nov 2025", with no time.
  const m = String(text || "").match(/(\d{1,2})\s+([A-Za-z]{3})[a-z]*,?\s*(\d{4})?(?:,?\s*(\d{1,2}):(\d{2})\s*([ap]m)?)?/i);
  if (!m || (!m[3] && !m[4])) return null;
  const timed = m[4] !== undefined;
  let h = timed ? +m[4] : 12; // noon keeps the order on its own day
  const ap = (m[6] || "").toLowerCase();
  if (ap === "pm" && h < 12) h += 12;
  if (ap === "am" && h === 12) h = 0;
  const mon = MONTHS[m[2].toLowerCase()];
  if (mon === undefined) return null;
  return { day: +m[1], month: mon, year: m[3] ? +m[3] : null, hour: h, minute: +(m[5] || 0), timed };
}

function findAll(node, pred, out = []) {
  if (Array.isArray(node)) node.forEach((n) => findAll(n, pred, out));
  else if (node && typeof node === "object") {
    if (pred(node)) out.push(node);
    for (const v of Object.values(node)) if (v && typeof v === "object") findAll(v, pred, out);
  }
  return out;
}

export function parseBlinkit(json) {
  const snippets = json?.response?.snippets;
  if (!Array.isArray(snippets)) return null;
  const orders = [];
  for (const sn of snippets) {
    if (!/order_history/i.test(sn.widget_type || "")) continue;
    const items = sn?.data?.items || [];
    const header = items.find((i) => i?.tracking?.common_attributes?.order_id) || items[0];
    const attrs = header?.tracking?.common_attributes || {};
    const id = attrs.order_id;
    if (!id) continue;
    const hd = header.data || {};
    const names = findAll(sn, (o) => o.accessibility_text && typeof o.accessibility_text.text === "string")
      .map((o) => ({ name: o.accessibility_text.text.trim(), image: typeof o.url === "string" ? o.url : null }))
      .filter((i) => i.name);
    const dateText = hd.subtitle?.text || "";
    const d = parseBlinkitDate(dateText);
    let ts = null;
    if (d && d.year) ts = new Date(d.year, d.month, d.day, d.hour, d.minute).getTime();
    orders.push({
      key: `blinkit:${id}`,
      platform: "blinkit",
      id: String(id),
      cartId: (attrs.deeplink || "").match(/cart_id=(\d+)/)?.[1] || null,
      ts,
      dateParts: d,
      dateText,
      total: rupees(hd.left_underlined_subtitle?.text),
      refund: 0,
      status: normStatus(attrs.order_status || hd.title?.text),
      items: names.map((i) => ({ ...i, qty: 1 })),
    });
  }
  const nextUrl = json?.response?.pagination?.next_url;
  return { orders, end: !nextUrl };
}

// Blinkit's list shows "12 Nov, 4:48 pm" without a year. Order ids grow over time,
// so walk from newest to oldest and step the year back whenever the date jumps forward.
export function inferBlinkitYears(orders, now = Date.now()) {
  const list = orders
    .filter((o) => o.platform === "blinkit" && o.dateParts && !o.dateParts.year)
    .sort((a, b) => (BigInt(b.id) > BigInt(a.id) ? 1 : -1));
  const nowYear = new Date(now).getFullYear();
  let year = nowYear;
  let prev = null;
  for (const o of list) {
    const p = o.dateParts;
    let t = new Date(year, p.month, p.day, p.hour, p.minute).getTime();
    if (prev === null) {
      if (t > now + 2 * 864e5) { year--; t = new Date(year, p.month, p.day, p.hour, p.minute).getTime(); }
    } else if (t > prev + 864e5) {
      year--;
      t = new Date(year, p.month, p.day, p.hour, p.minute).getTime();
    }
    o.ts = t;
    prev = t;
  }
  return orders;
}

// ---------- Zepto ----------
export function parseZepto(json) {
  const arr = json?.orders;
  if (!Array.isArray(arr)) return null;
  if (arr.length && !("grandTotalAmount" in arr[0] || "productsNamesAndCounts" in arr[0])) return null;
  const orders = arr.map((o) => {
    const ts = Date.parse(o.placedTime || o.createdAt || "") || null;
    return {
      key: `zepto:${o.id}`,
      platform: "zepto",
      id: String(o.id),
      code: o.code || null,
      ts,
      dateText: o.placedTime || "",
      total: (o.grandTotalAmount ?? 0) / 100, // paise -> rupees
      refund: (o.totalRefundAmount ?? 0) / 100,
      status: normStatus(o.status || o.formattedStatus),
      items: (o.productsNamesAndCounts || []).map((p) => ({ name: String(p.name || "").trim(), qty: +p.count || 1 })),
    };
  });
  return { orders, end: json.endOfList === true || arr.length === 0 };
}

// ---------- Instamart ----------
export function parseInstamart(json, url = "") {
  const arr = json?.data?.orders;
  if (!Array.isArray(arr)) return null;
  if (arr.length && !(arr[0].order_data_v2 || arr[0].order_data)) return null;
  const orders = arr.map((o) => {
    const v2 = o.order_data_v2 || {};
    const total = v2.total ? (+v2.total.units || 0) + (+v2.total.nanos || 0) / 1e9 : +(o.order_data?.payment_info_v2?.amount_collected || 0);
    const items = [];
    for (const sh of v2.shipments || []) for (const it of sh.items || []) items.push({ name: String(it.name || "").trim(), qty: +it.quantity || 1 });
    return {
      key: `instamart:${o.order_id || o.order_group_id}`,
      platform: "instamart",
      id: String(o.order_id || o.order_group_id),
      ts: +o.created_at || null,
      dateText: o.details_text?.line1 || "",
      total,
      refund: rupees(o.refund_details?.refund_processed),
      status: normStatus(o.history_status || v2.status),
      businessLine: v2.business_line || null,
      items,
    };
  });
  const count = +(new URL(url, "https://x").searchParams.get("count") || 10);
  return { orders, end: arr.length === 0 || arr.length < count };
}

// Try every parser; returns { platform, orders, end } or null if nothing recognised.
export function parseCapture(url, body, pageUrl = "") {
  let json;
  try { json = typeof body === "string" ? JSON.parse(body) : body; } catch { return null; }
  const hint = detectPlatform(url, pageUrl);
  const attempts = [
    ["blinkit", () => parseBlinkit(json)],
    ["zepto", () => parseZepto(json)],
    ["instamart", () => parseInstamart(json, url)],
  ];
  // try the hinted platform first
  attempts.sort((a, b) => (a[0] === hint ? -1 : b[0] === hint ? 1 : 0));
  for (const [platform, fn] of attempts) {
    try {
      const r = fn();
      if (r && r.orders.length) return { platform, ...r };
      if (r && platform === hint) return { platform, ...r };
    } catch { /* shape mismatch - try next */ }
  }
  return null;
}
