# Blinkit Wrapped

Two parts:

- `skill/`  Claude skill. Reads the user's own Blinkit orders, computes stats locally, sends only aggregates to our API, returns a hosted card image.
- `server/` Cloudflare Worker. Validates stats, assigns the spend tag, renders the card, stores the PNG in R2, returns a URL.

No secrets live in the skill. The skill only knows the public endpoint URL.

## Deploy the server

1. `cd server && npm i -D wrangler typescript @cloudflare/workers-types`
2. Create the bucket: `npx wrangler r2 bucket create blinkit-wrapped-cards`
3. Bind a public custom domain to the bucket (for example `cards.yourdomain.com`) and set it as `PUBLIC_BASE` in `wrangler.toml`.
4. Add an R2 lifecycle rule on the bucket to delete objects after 30 days.
5. Set the endpoint in `skill/SKILL.md` (`WRAPPED_ENDPOINT`).
6. `npx wrangler deploy`

## Before launch

- Fill in the card renderer (`server/src/render.ts`) once the design is ready.
- Replace the placeholder tag brackets in `server/src/tags.ts`.
- Confirm the ratelimit binding syntax against your installed wrangler version.
- Put the Worker on a route with Cloudflare WAF rules enabled.
