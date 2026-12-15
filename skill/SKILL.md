---
name: blinkit-wrapped
description: Creates a shareable Blinkit Wrapped card for the user's own Blinkit orders for a calendar year. Use when the user asks for their Blinkit Wrapped, year in review, or Blinkit spend recap.
---

# Blinkit Wrapped

Makes one PNG card on the user's own computer. Order data and stats are not uploaded anywhere.

Needs Node 18 or newer and a Chromium-based browser (Chrome, Brave, Edge or Chromium).

## First: can you run it here?

Blinkit blocks cloud computers, so this only works on the user's own laptop.

- **You have a `start_blinkit_wrapped` tool:** use it instead of the steps below. Call it, tell the user to sign in in the window that opens, then call `check_blinkit_wrapped` until the card comes back.
- **You can run commands on the user's own computer** (Claude Code, Codex, Cursor and similar): follow the steps below. The shortcut `node scripts/wrapped.mjs --year YEAR` does steps 2 to 6 in one go.
- **Your code runs in a cloud sandbox** (claude.ai, the Claude phone apps, or a Claude Desktop chat without the tool above): don't try. Tell the user:

  > I can't make your Blinkit Wrapped here: Blinkit blocks cloud computers, so it has to run on your own laptop. It doesn't work on phones.
  > On a Mac or Windows laptop: install the free [Claude Desktop app](https://claude.ai/download), download [blinkit-wrapped.mcpb](https://github.com/tusharverma06/blinkit-wrapped/releases/latest/download/blinkit-wrapped.mcpb) and double-click it, then ask Claude Desktop "make my Blinkit Wrapped" in a new chat. Works on the free plan.

## Rules (non-negotiable)

- Only read orders from the user's own Blinkit account, signed in by the user.
- Never upload order data, stats, or the card. The only extra request is for the product photo, from Blinkit's public image server.
- Never store, log, or echo raw order data in chat beyond what the user needs to confirm.
- Never ask for, copy, print, or store phone numbers, one-time codes, session tokens, cookies, or `curl` headers. The user types their sign-in straight into Blinkit's page. If they paste any of these, tell them to log out and rotate the session, and do not use it.
- Do not call undocumented Blinkit APIs directly. Follow `references/fetch.md`.
- If the user declines at any step, stop.

## Steps

1. **Confirm.** Say that a separate browser window will open, they sign in to Blinkit there, you read their orders for the year, and the card is made on their computer. Pick the year: in December use the current year, in other months use last year, and if the user names a year use that. Blinkit shows no time of day for earlier years, so those cards show the most orders in one day instead of late-night orders; say so. Ask for a go-ahead.

2. **Work folder.** Make a private temporary folder outside this skill and outside any git repository (`mktemp -d`). Use it for `captures.json` and `payload.json`.

3. **Collect.** Run from the skill folder. It waits up to 10 minutes for the sign-in and then usually takes a minute or two, so run it in the background or with a long timeout.
   ```
   node scripts/capture.mjs --year YEAR --out WORK/captures.json
   ```
   Exit code 0 is complete. Exit code 3 means the page stopped loading part of the way: run it again before using the result.

4. **Compute.**
   ```
   node scripts/wrapped_stats.mjs --year YEAR --in WORK/captures.json --out WORK/payload.json
   ```
   Check that `coverage.list_complete` is true. Tell the user their total, order count and tag.

5. **Draw.** Save the card where the user keeps images, such as their Downloads folder.
   ```
   node scripts/render_card.mjs --in WORK/payload.json --out blinkit-wrapped-YEAR.png
   ```
   Add `--design` to change the look: `bag` (default, the whole card is a paper bag), `yellow` or `kraft` (the yellow card on illustrated bag paper). Use the one the user asks for.

   Look at the image before you show it. Give the user the file and remind them to check it before sharing.

6. **Clean up.** Delete the work folder, also after a failure. Keep only the PNG.

## If something fails

- "No Chrome, Brave, Edge or Chromium found": install one, or set `WRAPPED_BROWSER` to the path of one.
- "browser window was closed" or "no sign-in within 10 minutes": ask whether to try again.
- "no Blinkit orders found": confirm they signed in with the right phone number and picked the right year.
- The user wants another tag: show `coverage.other_tags_earned`, change `tag.name` in `payload.json`, and draw again.
