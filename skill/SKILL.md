---
name: blinkit-wrapped
description: Creates a shareable Blinkit Wrapped card for the user's own Blinkit orders for a calendar year. Use when the user asks for their Blinkit Wrapped, year in review, or Blinkit spend recap.
---

# Blinkit Wrapped

Endpoint: `WRAPPED_ENDPOINT = https://api.example.com/v2/cards` (replace before publishing)

## Rules (non-negotiable)

- Only read orders from the user's own logged-in Blinkit account, in their own browser.
- Never send names, addresses, regions, order IDs, phone numbers, or receipts to the endpoint. Only the payload from step 3 leaves the machine.
- Never store, log, or echo raw order data in chat beyond what the user needs to confirm.
- Never copy, print, or store session tokens, cookies, or `curl` headers. If the user pastes any, tell them to log out and rotate the session, and do not use it.
- Do not call undocumented Blinkit APIs directly. Follow `references/fetch.md`.
- If the user declines at any step, stop.

## Steps

1. **Confirm.** Say what you will read (their Blinkit orders for the year), what you will send (the aggregate fields in `references/data_map.md`), and that the card will be hosted at a link they can share. Ask for the year (default: previous calendar year).

2. **Capture.** Follow `references/fetch.md`. Produce `captures.json`: the order-list pages and one order-detail response per order.

3. **Compute.** Run from the skill folder:
   ```
   node scripts/wrapped_stats.mjs --year 2026 --in captures.json --out payload.json
   ```
   The script prints the payload and a coverage report. Show the user the headline values and the coverage (how many orders have detail). If coverage is incomplete, say which cards will be missing values and ask whether to continue.

4. **Send.** POST `payload.json` as JSON to `WRAPPED_ENDPOINT`. Send nothing else.

5. **Return.** The response is `{"url": "...", "persona": "..."}`. Show the user the persona and the link. Do not download, re-host, or modify the image.

6. **Clean up.** Delete `captures.json` and `payload.json`.

## Error handling

- `400`: payload failed validation. Re-run compute and check the year and totals. Do not retry blindly.
- `429`: rate limited. Tell the user to try again in a minute.
- `5xx`: tell the user the service is down. Retry at most once.
- "no Blinkit orders found": confirm the user is signed in and that captures include the requested year.
