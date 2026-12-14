# Data map (payload v2)

Every value on the design, its payload field, and its source. Nothing here includes a name, region, address, order ID, or receipt line.

Source key:
- LIST: the order-list page (every order).
- DETAIL: the order-detail page (one per order). Values marked DETAIL are null until every order in the year has a detail capture.

| Design element | Field | Source | Notes |
|---|---|---|---|
| Year | `year` | LIST (year inferred) or DETAIL | Detail gives the full date |
| Total spent | `total_spent` | LIST totals | Cancelled orders count as 0. Totals include handling and delivery |
| Orders | `order_count` | LIST | Non-cancelled orders in the year |
| Average order | `avg_order` | LIST | Total / orders |
| Median order | `median_order` | LIST | |
| Biggest order | `biggest_order` | LIST | Amount and date |
| Smallest order | `smallest_order` | LIST | |
| Days covered | `days_covered` | LIST dates | Span from first to last order (23 in the sample) |
| Longest streak | `longest_streak_days` | LIST dates (IST) | Consecutive days with at least one order |
| Gap between orders | `median_gap_days` | LIST dates | Median of gaps between consecutive orders |
| Orders per week | `orders_per_week` | LIST | Orders / (days covered / 7) |
| Late night (11 pm to 5 am) | `late_night_orders` | LIST times (IST) | Hours 23, 0, 1, 2, 3, 4 |
| Busiest hour | `busiest_hour` | LIST times | Most common hour |
| Busiest weekday | `busiest_weekday` | LIST dates | Most common weekday |
| Latest order hour | `latest_order_hour` | LIST times | |
| Delivery median / fastest / slowest | `median_delivery`, `fastest_delivery`, `slowest_delivery` | LIST "Arrived in N minutes" text | Present on 9 of 10 orders in the sample. The missing one fills from DETAIL |
| Fastest run (product, minutes, date) | `fastest_order` | LIST delivery text and product | |
| Most ordered item | `top_product` | LIST product thumbnails | Orders containing the item |
| Most repeated item | `most_repeated` | LIST | Null if every product appears once |
| Items per order | `items_per_order` | LIST thumbnails | 19 products across 10 orders = 1.9 |
| Units (1,284) | `units` | DETAIL quantities | Null until full detail |
| Monthly spend and orders | `monthly` | LIST dates and totals | 12 entries, IST months |
| Busiest month | `busiest_month` | LIST | |
| Saved on the billed order | `saved_on_billed_order` | DETAIL bill (MRP minus bill total) | Null without detail |
| Persona | server | `persona` | Rules below. Not sent in the payload |

## Persona rules (server, first match wins)

1. Late-night orders are at least 30% of orders: "The Late-Night Regular" (the sample gives 4 of 10, 40%)
2. At least one order a week: "The Weekly Restocker"
3. Average order at least ₹600: "The Big Basket"
4. Longest streak at least 7 days: "The Never-Off Streak"
5. Otherwise: "The Quiet Shopper"

## Known issues

- **Product identity is by name.** "Pepsi Zero Sugar Soft Drink - Pack of 2" and "Pepsi Zero Sugar Soft Drink" are treated as different products. The sample's "none, all one-offs" result depends on that.
- **Items per order.** The ledger on the design shows 1.0. The data gives 1.9, because it counts every product thumbnail. The design should use 1.9 or be corrected.
- **Cancelled orders and refunds** have not appeared in any response yet. Cancelled orders are excluded by status. Refunds are not subtracted until a real example shows how they appear.
- **Full-year coverage.** Detail-dependent values need one detail capture per order (roughly 5 to 10 minutes for 200 orders, paced).
