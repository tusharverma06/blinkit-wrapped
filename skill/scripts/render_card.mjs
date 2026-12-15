// payload.json -> one 2160x2700 PNG, made on this computer. See lib/render.mjs.
//
// Usage: node render_card.mjs --in payload.json --out blinkit-wrapped-2026.png [--design bag|yellow|kraft]
// An --out ending in .jpg gives a smaller 1080x1350 preview.

import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { PAGES, renderCard } from "./lib/render.mjs";

const arg = (name) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : undefined; };
const input = arg("in"), output = arg("out"), design = arg("design") || "bag";
if (!input || !output || !Object.hasOwn(PAGES, design)) { console.error("usage: node render_card.mjs --in payload.json --out card.png [--design bag|yellow|kraft]"); process.exit(2); }

try {
  writeFileSync(output, await renderCard(JSON.parse(readFileSync(input, "utf8")), { design, jpeg: /\.jpe?g$/i.test(output) }));
  console.log(resolve(output));
} catch (e) {
  console.error(`error: ${e.message}`);
  process.exitCode = 2;
}
