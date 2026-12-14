# Blinkit Wrapped

`skill/` is a Claude skill. It reads the user's own Blinkit orders, works out the stats and draws a shareable card, all on the user's computer. There is no server, endpoint or key.

- `scripts/capture.mjs` collects the orders, `scripts/wrapped_stats.mjs` does the maths, `scripts/render_card.mjs` draws the PNG.
- Tags: `scripts/lib/tags.js`. Items kept off the card: `scripts/lib/private_items.js`. Designs: `assets/card.html` (`yellow` and `kraft`) and `assets/bag.html` (`bag`), both filled in by `assets/card.js`; pick one with `--design`. The artwork in `assets/art/` was made for this card with an image generator; it is not copied from Blinkit's bags.
- Tests: `node skill/scripts/test/run.mjs` (no Blinkit account needed, no windows open; add `WINDOW=1` to also check a minimised window).

`server/` is the earlier hosted version. The skill does not use it, and its card renderer was never finished.

The cards use Blinkit's logo. The `yellow` and `kraft` cards are marked "unofficial"; the `bag` card is not. This project is not made or approved by Blinkit.
