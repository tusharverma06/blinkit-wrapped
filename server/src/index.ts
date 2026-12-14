import { validate } from "./validate";
import { personaFor } from "./tags";
import { renderCard } from "./render";

export interface Env {
  CARDS: R2Bucket;
  RATE_LIMITER: { limit(opts: { key: string }): Promise<{ success: boolean }> };
  PUBLIC_BASE: string;
}

const MAX_BODY_BYTES = 2048;
const SECURITY_HEADERS = {
  "Content-Type": "application/json; charset=utf-8",
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
};

function json(body: unknown, status: number, extra: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...SECURITY_HEADERS, ...extra },
  });
}

async function readLimited(req: Request, max: number): Promise<string | null> {
  if (!req.body) return "";
  const reader = req.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > max) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  const merged = new Uint8Array(total);
  let off = 0;
  for (const c of chunks) {
    merged.set(c, off);
    off += c.byteLength;
  }
  return new TextDecoder().decode(merged);
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url);
    if (url.pathname !== "/v1/cards") return json({ error: "not found" }, 404);
    if (req.method !== "POST") return json({ error: "method not allowed" }, 405, { Allow: "POST" });

    const ctype = (req.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase();
    if (ctype !== "application/json") return json({ error: "unsupported media type" }, 415);

    const declared = Number(req.headers.get("content-length") ?? "0");
    if (declared > MAX_BODY_BYTES) return json({ error: "payload too large" }, 413);

    const ip = req.headers.get("CF-Connecting-IP") ?? "unknown";
    const rl = await env.RATE_LIMITER.limit({ key: ip });
    if (!rl.success) return json({ error: "rate limited" }, 429, { "Retry-After": "60" });

    const text = await readLimited(req, MAX_BODY_BYTES);
    if (text === null) return json({ error: "payload too large" }, 413);

    let body: unknown;
    try {
      body = JSON.parse(text);
    } catch {
      return json({ error: "invalid json" }, 400);
    }

    const result = validate(body);
    if (!result.ok) return json({ error: result.error }, 400);

    const persona = personaFor(result.data);

    let png: ArrayBuffer;
    try {
      png = await renderCard(result.data, { name: persona });
    } catch {
      return json({ error: "render failed" }, 500);
    }

    const key = `cards/${crypto.randomUUID()}.png`;
    await env.CARDS.put(key, png, {
      httpMetadata: {
        contentType: "image/png",
        cacheControl: "public, max-age=2592000",
      },
    });

    return json({ url: `${env.PUBLIC_BASE}/${key}`, persona }, 200);
  },
};
