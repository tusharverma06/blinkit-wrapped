# Blinkit Wrapped

Your year of Blinkit orders, on one shareable card. It's a skill for [Claude Code](https://claude.com/claude-code): ask for your Blinkit Wrapped, sign in to Blinkit, and get a picture. The card is made on your own computer.

<p align="center">
  <img src="docs/example-bag.jpg" alt="Example card that looks like a paper grocery bag. Tag: Midnight Muncher. ₹56,900 spent on 158 orders. Most ordered: Maggi noodles, 31 orders." width="520">
</p>
<p align="center"><sub>Example card with made-up numbers.</sub></p>

## Get your card

You need [Claude Code](https://claude.com/claude-code), [Node.js](https://nodejs.org) 18 or newer, and Chrome, Brave, Edge or Chromium. Tested on a Mac only; Linux and Windows may work.

**1. Install the skill** (once, in the Terminal):

```bash
git clone https://github.com/tusharverma06/blinkit-wrapped.git
mkdir -p ~/.claude/skills
cp -R blinkit-wrapped/skill ~/.claude/skills/blinkit-wrapped
```

**2. Open Claude Code and ask:**

> Make my Blinkit Wrapped

**3. Sign in.** A separate browser window opens on Blinkit. Type your phone number and code there, never in the chat. The window scrolls through your orders by itself and then closes.

Claude shows you the card and saves it as a PNG.

## What's on it

- **Your tag**, such as *Midnight Muncher*, *Paneer Patriot* or *Forgot The Dhania*. There are 65 to earn, based on how you really shop.
- **Total spent** and number of orders
- **Most ordered item**, with its photo
- **Biggest order**, longest streak of delivery days, and usual delivery time
- **Late-night orders**, from 11 pm to 5 am
- **Average order**, busiest day and items per order
- **Spend for each month**

## Pick a look

The paper bag is the default. To change it, ask Claude for the yellow or kraft card.

| `bag` | `yellow` | `kraft` |
|:---:|:---:|:---:|
| <img src="docs/example-bag.jpg" alt="Paper bag design" width="250"> | <img src="docs/example-yellow.jpg" alt="Yellow design" width="250"> | <img src="docs/example-kraft.jpg" alt="Illustrated bag paper design" width="250"> |

## Your privacy

- **No server.** The skill does not upload your orders, stats or card. Its only extra request fetches the product photo from Blinkit's public image server.
- **What Claude sees.** Claude reads the finished stats and the card so it can show them to you. The skill tells it not to print your raw orders.
- **Your sign-in stays in the browser window.** The window uses a temporary profile that is deleted when it closes. Your normal browser is not touched.
- **Your order data is temporary.** The skill tells Claude to delete it after the card is made.
- **Some items are never named.** Condoms, period care, medicine, tobacco and similar items are kept off the card and don't affect your tag. They still count in your totals.

The card does show what you spent, so look at it before you share it.

## Good to know

- **Make this year's card by 31 December.** Blinkit doesn't show the time of day for earlier years' orders. A card for a past year shows your most orders in one day instead of late-night orders.
- **Which year you get:** this year if you ask in December, otherwise last year. You can also name a year.
- **Returns are not subtracted.** Blinkit's orders page doesn't show refund amounts, so your total can be a little high.
- **Cancelled orders are not counted.**

## If something goes wrong

| What you see | What to do |
|---|---|
| `No Chrome, Brave, Edge or Chromium found` | Install one of them, or set `WRAPPED_BROWSER` to its path |
| `no sign-in within 10 minutes` | Run it again and sign in when the window opens |
| `no Blinkit orders found` | Check that you used the right phone number and year |
| `INCOMPLETE` | Blinkit stopped loading part of the way. Run it again |

## Use it without Claude

There are no packages to install. From the `skill` folder:

```bash
node scripts/capture.mjs --year 2026 --out captures.json
node scripts/wrapped_stats.mjs --year 2026 --in captures.json --out payload.json
node scripts/render_card.mjs --in payload.json --out my-wrapped.png --design bag
rm captures.json payload.json
```

`captures.json` holds your raw orders, so don't skip the last line.

## How it works

```mermaid
flowchart LR
  A[You sign in to Blinkit] --> B[capture.mjs<br>reads the orders page]
  B --> C[wrapped_stats.mjs<br>works out stats and tag]
  C --> D[render_card.mjs<br>draws the PNG]
```

| To change | Edit |
|---|---|
| Tags and how they are won | `skill/scripts/lib/tags.js` |
| Items kept off the card | `skill/scripts/lib/private_items.js` |
| The bag design | `skill/assets/bag.html` |
| The yellow and kraft designs | `skill/assets/card.html` |
| What Claude is told to do | `skill/SKILL.md` |

Where each number comes from: [`data_map.md`](skill/references/data_map.md). How orders are read: [`fetch.md`](skill/references/fetch.md).

Run the tests with `node skill/scripts/test/run.mjs`. They use made-up orders, so you don't need a Blinkit account. Add `WINDOW=1` in front to also check a minimised window.

`server/` is an earlier, unfinished hosted version. The skill doesn't use it.

## Credits

This is an unofficial fan project. It is not made, approved or sponsored by Blinkit. The Blinkit name and logo belong to their owner.

The illustrations were made for this project with an image generator. The fonts are [Inter](https://github.com/rsms/inter) and [JetBrains Mono](https://github.com/JetBrains/JetBrainsMono), both under the SIL Open Font License.
