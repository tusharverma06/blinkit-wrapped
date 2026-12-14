# Data map (payload v3)

Every value on the design, its payload field, and its source. Nothing here includes a name, region, address, order ID, or receipt line. The payload stays on the user's computer.

Source key:
- LIST: the order-list page (every order).
- DETAIL: the order-detail page (one per order). The collector does not open these, so DETAIL values are null. No value on the card needs them.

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
| Items per order | `items_per_order` | LIST thumbnails | 19 products across 10 orders = 1.9. The "+N" tile is added |
| Units (1,284) | `units` | DETAIL quantities | Null until full detail |
| Monthly spend and orders | `monthly` | LIST dates and totals | 12 entries, IST months |
| Busiest month | `busiest_month` | LIST | |
| Saved on the billed order | `saved_on_billed_order` | DETAIL bill (MRP minus bill total) | Null without detail |
| Tag | `tag` | LIST | Sits where a name would go. Rules below |

## Tag rules

- All tags and their bars are in `scripts/lib/tags.js`. Names are 20 characters or fewer, so they fit the card.
- Each tag has a bar. Clearing it scores 1, rising to a maximum of 2 at full marks (twice the bar, or halfway to 100% for high percentages). The highest score wins.
- Equal scores go to the tag fewer people are likely to earn (`RARITY` in the same file), then to the bigger raw margin.
- A percentage tag also needs at least 3 matching orders.
- Fewer than 8 orders in the year gives "Still Warming Up". No bar cleared gives "Suspiciously Normal".
- The bars and rarity ranks are estimates from one real account. Adjust them once more people have tried the skill.

## Private items

Condoms, period care, medicine, pregnancy tests, tobacco and similar items (`scripts/lib/private_items.js`) are never named on the card and never count towards a tag. The next item is used instead. They still count in totals.

## Known issues

- **Product identity is by name.** "Pepsi Zero Sugar Soft Drink - Pack of 2" and "Pepsi Zero Sugar Soft Drink" are treated as different products. The sample's "none, all one-offs" result depends on that.
- **Cancelled orders** are excluded by status.
- **Returns and exchanges** are separate rows ("Return completed", "Exchange completed") with no order date and no amount. They are not counted as orders. The refund cannot be subtracted, so the total can be higher than what the user paid in the end.
- **Dates:** this year's orders read "12 Nov, 4:48 pm"; earlier years read "12 Nov 2025" with no time. Hour-based stats are null and hour-based tags cannot be won for earlier years.
