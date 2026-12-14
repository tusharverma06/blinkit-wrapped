// Parses one Blinkit order-detail response (layout/order_details/{id}).
// Returns exact placed/arrived times (with year), product lines with qty and
// prices, and the bill breakdown. Pure function; no network.

const MON = { jan:0, feb:1, mar:2, apr:3, may:4, jun:5, jul:6, aug:7, sep:8, oct:9, nov:10, dec:11 };

const hourOf = (h, m, ap) => {
  let hh = +h % 12;
  if (/pm/i.test(ap)) hh += 12;
  return { hour: hh, minute: +m };
};

export function parsePlaced(text) {
  // "placed on Fri, 11 Dec'26, 7:26 PM"
  const m = String(text || "").match(/(\d{1,2})\s+([A-Za-z]{3})'?(\d{2})?,?\s*(\d{1,2}):(\d{2})\s*([AP]M)/i);
  if (!m) return null;
  const year = m[3] ? 2000 + +m[3] : null;
  const { hour, minute } = hourOf(m[4], m[5], m[6]);
  return { day: +m[1], month: MON[m[2].toLowerCase()], year, hour, minute };
}

export function parseArrived(text, placed) {
  // "Arrived at 7:37 pm" -> epoch ms, using the placed date; +1 day if it wraps past midnight
  const m = String(text || "").match(/Arrived at\s*(\d{1,2}):(\d{2})\s*([ap]m)/i);
  if (!m || !placed || placed.year == null) return null;
  const { hour, minute } = hourOf(m[1], m[2], m[3]);
  let t = new Date(placed.year, placed.month, placed.day, hour, minute).getTime();
  const p = new Date(placed.year, placed.month, placed.day, placed.hour, placed.minute).getTime();
  if (t < p) t += 864e5;
  return t;
}

const rupees = (s) => {
  const n = parseFloat(String(s || "").replace(/[^0-9.]/g, ""));
  return Number.isFinite(n) ? n : null;
};

export function parseOrderDetail(json) {
  const snippets = json?.response?.snippets;
  if (!Array.isArray(snippets)) return null;
  const all = JSON.stringify(json);
  const displayId = (all.match(/ORD\d+/) || [null])[0];

  let placed = null;
  let arrivedText = "";
  const lines = [];
  const bill = {};

  const walk = (n, fn) => {
    if (Array.isArray(n)) n.forEach((x) => walk(x, fn));
    else if (n && typeof n === "object") { fn(n); for (const v of Object.values(n)) walk(v, fn); }
  };

  walk(json, (n) => {
    if (typeof n.text === "string" && /placed on/i.test(n.text) && !placed) placed = parsePlaced(n.text);
    if (typeof n.subtitle1?.text === "string" && /Arrived at/i.test(n.subtitle1.text)) arrivedText = n.subtitle1.text;
    if (n.widget_type === "cart_bill_item" && n.data?.left_header && n.data?.right_header) {
      bill[n.data.left_header.text.trim()] = rupees(n.data.right_header.text);
    }
    const pid = n.tracking?.common_attributes?.product_id;
    if (pid && /image_text_snippet_type_30/.test(n.widget_type || "")) {
      const d = n.data || {};
      const qtyMatch = String(d.subtitle1?.text || "").match(/^(.*?)\s*x\s*(\d+)\s*$/i);
      const priceText = String(d.subtitle3?.text || "");
      const selling = rupees(priceText.split("₹").pop());
      const mrp = priceText.includes("~~") ? rupees(priceText.match(/₹[\d.,]+/)?.[0]) : null;
      const qty = qtyMatch ? +qtyMatch[2] : 1;
      lines.push({
        product_id: String(pid),
        name: String(d.title?.text || "").trim(),
        pack: qtyMatch ? qtyMatch[1].trim() : (d.subtitle1?.text || null),
        qty,
        unit_price: selling,
        mrp,
        line_total: selling !== null ? selling * qty : null,
      });
    }
  });

  // Dedupe lines by product_id (the widget can repeat across layouts)
  const seen = new Map();
  for (const l of lines) {
    const k = l.product_id || l.name;
    if (!seen.has(k)) seen.set(k, l);
  }
  const uniqueLines = [...seen.values()];

  const arrived = parseArrived(arrivedText, placed);
  const placedMs = placed && placed.year != null
    ? new Date(placed.year, placed.month, placed.day, placed.hour, placed.minute).getTime()
    : null;

  return {
    display_id: displayId,
    placed_at_ms: placedMs,
    arrived_at_ms: arrived,
    delivery_minutes: placedMs && arrived ? Math.round((arrived - placedMs) / 60000) : null,
    lines: uniqueLines,
    units: uniqueLines.reduce((s, l) => s + (l.qty || 0), 0),
    bill, // keys: MRP, "Product discount", "Item total", "Handling charge", "Delivery charges", "Bill total" (as shown)
  };
}
