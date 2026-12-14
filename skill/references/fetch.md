# Capture module (isolated)

This is the only part of the skill that touches Blinkit. Keep it isolated so that when Blinkit changes its page, only this file changes.

## What it produces

`captures.json`: an array of raw responses from the user's own Blinkit account pages.

```json
[
  {"url": "https://blinkit.com/v1/layout/order_history?...", "body": "<raw JSON>", "pageUrl": "https://blinkit.com/account/orders"},
  {"url": "https://blinkit.com/v1/layout/order_details/<order id>?cart_id=<cart id>", "body": "<raw JSON>", "pageUrl": "..."}
]
```

- One entry per list page (10 orders per page, cursor-paged).
- One entry per order (the detail view the site loads when an order is opened). The detail URL contains `order_details`, which is how the script tells them apart.

## How to capture

1. The user opens their Blinkit orders page in Chrome, signed in, on the account whose orders they want.
2. Inject `scripts/browser/interceptor.js` into the page (unchanged). It copies order-related JSON responses the site loads and posts them as `{__groceryBudget: true, url, status, body}`. It makes no requests of its own and never reads cookies or tokens.
3. Scroll the list and click "load more" until the requested year is covered. Re-implement this loop in the injected script, since the extension's `bridge.js` depends on `chrome.runtime`.
4. For each order in scope, open its detail view and wait for the detail response to be captured. Pace these: about 1 to 2 seconds per order. A 200-order year takes roughly 5 to 10 minutes.
5. Write all collected entries to `captures.json`.

## Rules

- Read only the user's own order pages. No replaying requests, no calls with copied headers or tokens, no other accounts.
- Never write tokens, cookies, or headers into `captures.json`. Only the response bodies and URLs.
- If an order's detail cannot be captured, leave it out of the detail set and let the script fall back to list data. The coverage report will show it.
- If the browser tool cannot run page JavaScript, the fallback is for the user to export the response bodies themselves. Do not ask them to paste headers or cookies.

## Known gaps

- Cancelled orders and refunds have not been seen in a real response yet. See `references/data_map.md`.
- Blinkit's page structure can change. Verify the parsers on a real account before launch.
- There is no official Blinkit API for consumers.
