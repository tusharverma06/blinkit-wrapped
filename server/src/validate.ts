// Strict validation for payload v2. Unknown fields are rejected, so nothing
// outside this schema (IDs, addresses, names, receipts) can reach storage.

const TOP_KEYS = [
  "v", "year", "currency", "total_spent", "order_count", "avg_order", "median_order",
  "smallest_order", "biggest_order", "first_order_date", "last_order_date", "days_covered",
  "longest_streak_days", "median_gap_days", "orders_per_week", "max_orders_one_day",
  "late_night_orders", "busiest_hour", "busiest_weekday", "latest_order_hour",
  "fastest_delivery", "slowest_delivery", "median_delivery", "fastest_order",
  "top_product", "most_repeated", "items_per_order", "monthly", "busiest_month",
  "saved_on_billed_order", "units",
] as const;

export type Payload = Record<(typeof TOP_KEYS)[number], unknown>;

export class ValidationError extends Error {}

const CTRL = /[\u0000-\u001f\u007f]/g;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

const isNullable = (v: unknown) => v === null;

function int(obj: Record<string, unknown>, key: string, min: number, max: number, nullable = false): number | null {
  const v = obj[key];
  if (nullable && isNullable(v)) return null;
  if (typeof v !== "number" || !Number.isInteger(v) || v < min || v > max) {
    throw new ValidationError(`${key} out of range`);
  }
  return v;
}

function num(obj: Record<string, unknown>, key: string, min: number, max: number, nullable = false): number | null {
  const v = obj[key];
  if (nullable && isNullable(v)) return null;
  if (typeof v !== "number" || !Number.isFinite(v) || v < min || v > max) {
    throw new ValidationError(`${key} out of range`);
  }
  return v;
}

function text(v: unknown, max: number, key: string): string {
  if (typeof v !== "string") throw new ValidationError(`${key} must be a string`);
  const s = v.normalize("NFKC").replace(CTRL, " ").replace(/\s+/g, " ").trim();
  if (s.length < 1 || s.length > max) throw new ValidationError(`${key} length`);
  return s;
}

function date(v: unknown, key: string): string {
  if (typeof v !== "string" || !DATE.test(v)) throw new ValidationError(`${key} must be YYYY-MM-DD`);
  return v;
}

export function validate(input: unknown): { ok: true; data: Payload } | { ok: false; error: string } {
  try {
    if (typeof input !== "object" || input === null || Array.isArray(input)) {
      throw new ValidationError("body must be an object");
    }
    const o = input as Record<string, unknown>;

    for (const k of Object.keys(o)) {
      if (!(TOP_KEYS as readonly string[]).includes(k)) throw new ValidationError("unknown field");
    }
    for (const k of TOP_KEYS) {
      if (!(k in o)) throw new ValidationError(`missing ${k}`);
    }
    if (o.v !== 2) throw new ValidationError("unsupported version");
    if (o.currency !== "INR") throw new ValidationError("unsupported currency");

    const thisYear = new Date().getUTCFullYear();
    int(o, "year", 2000, thisYear);
    int(o, "total_spent", 0, 10_000_000);
    int(o, "order_count", 1, 20_000);
    int(o, "avg_order", 0, 1_000_000);
    int(o, "median_order", 0, 1_000_000);
    int(o, "smallest_order", 0, 1_000_000);
    int(o, "longest_streak_days", 1, 366);
    int(o, "median_gap_days", 0, 366, true);
    num(o, "orders_per_week", 0, 7);
    int(o, "max_orders_one_day", 1, 500);
    int(o, "late_night_orders", 0, 20_000);
    int(o, "busiest_hour", 0, 23);
    int(o, "latest_order_hour", 0, 23);
    int(o, "fastest_delivery", 0, 10_000, true);
    int(o, "slowest_delivery", 0, 10_000, true);
    int(o, "median_delivery", 0, 10_000, true);
    num(o, "items_per_order", 0, 1000);
    int(o, "busiest_month", 1, 12);
    int(o, "days_covered", 0, 366);
    int(o, "saved_on_billed_order", -1_000_000, 1_000_000, true);
    int(o, "units", 0, 1_000_000, true);

    if (typeof o.busiest_weekday !== "string" || !["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"].includes(o.busiest_weekday)) {
      throw new ValidationError("busiest_weekday");
    }
    date(o.first_order_date, "first_order_date");
    date(o.last_order_date, "last_order_date");

    const bo = o.biggest_order as Record<string, unknown>;
    if (!bo || typeof bo !== "object") throw new ValidationError("biggest_order");
    int(bo, "amount", 0, 1_000_000);
    date(bo.date, "biggest_order.date");

    if (o.fastest_order !== null) {
      const fo = o.fastest_order as Record<string, unknown>;
      int(fo, "minutes", 0, 10_000);
      date(fo.date, "fastest_order.date");
      if (fo.product !== null) text(fo.product, 120, "fastest_order.product");
    }

    for (const key of ["top_product", "most_repeated"] as const) {
      if (o[key] !== null) {
        const p = o[key] as Record<string, unknown>;
        text(p.name, 120, `${key}.name`);
        int(p, "orders", 1, 20_000);
      }
    }

    const monthly = o.monthly;
    if (!Array.isArray(monthly) || monthly.length !== 12) throw new ValidationError("monthly must have 12 entries");
    monthly.forEach((m: Record<string, unknown>, i) => {
      if (m.m !== i + 1) throw new ValidationError("monthly order");
      int(m, "spend", 0, 10_000_000);
      int(m, "orders", 0, 20_000);
    });

    const late = o.late_night_orders as number;
    const count = o.order_count as number;
    if (late > count) throw new ValidationError("inconsistent counts");

    return { ok: true, data: o as Payload };
  } catch (e) {
    if (e instanceof ValidationError) return { ok: false, error: e.message };
    return { ok: false, error: "invalid payload" };
  }
}
