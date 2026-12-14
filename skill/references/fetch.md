# Capture module (isolated)

This is the only part of the skill that touches Blinkit. Keep it isolated, so that when Blinkit changes its page, only `scripts/capture.mjs`, `scripts/browser/interceptor.js` and `scripts/lib/parsers.js` change.

## What it produces

`captures.json`: an array of the order-history responses that the user's own orders page loaded, 10 orders each.

```json
[
  {"url": "https://blinkit.com/v1/layout/order_history?...", "body": "<raw JSON>", "pageUrl": "https://blinkit.com/account/orders"}
]
```

A last entry of `{"incomplete": true}` means the page stopped loading before the year was covered.

## How it works

1. `capture.mjs` opens a separate browser window with a throwaway profile. The user's normal browser is not touched.
2. The user signs in to Blinkit in that window.
3. `interceptor.js` is in the page before Blinkit's own code runs. This matters: Blinkit keeps its own reference to `fetch` at load time, so adding the interceptor to a page that is already open captures nothing.
4. The script scrolls to the bottom until it sees an order from before the requested year, or Blinkit reports no older orders.
5. Only order-history responses are kept. The window closes and the profile, including the sign-in, is deleted.

## Rules

- Read only the user's own orders page. No replaying requests, no calls with copied headers or tokens, no other accounts.
- Never write tokens, cookies, or headers into `captures.json`. Only the response bodies and URLs.

## Known gaps

- Cancelled orders and refunds: see `data_map.md`.
- Blinkit's page structure can change. Run `node scripts/test/run.mjs`, then try a real account before each release.
- There is no official Blinkit API for consumers.
