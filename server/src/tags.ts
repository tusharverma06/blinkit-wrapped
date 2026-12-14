// Persona rules, first match wins. Server-side so the rules can change without
// updating installed skills. Inputs come only from the validated payload.
import type { Payload } from "./validate";

export function personaFor(p: Payload): string {
  const late = (p.late_night_orders as number) / (p.order_count as number);
  if (late >= 0.3) return "The Late-Night Regular";
  if ((p.orders_per_week as number) >= 1) return "The Weekly Restocker";
  if ((p.avg_order as number) >= 600) return "The Big Basket";
  if ((p.longest_streak_days as number) >= 7) return "The Never-Off Streak";
  return "The Quiet Shopper";
}
