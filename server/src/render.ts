import type { Stats } from "./validate";

// TODO: implement once the card design is final.
// Suggested stack: satori (JSX/HTML to SVG) + @resvg/resvg-wasm (SVG to PNG),
// with fonts bundled as ArrayBuffers. All text must be rendered as text nodes,
// never as HTML, so user-provided item names cannot inject markup.
export async function renderCard(_stats: Stats, _tag: { name: string }): Promise<ArrayBuffer> {
  throw new Error("renderCard not implemented");
}
