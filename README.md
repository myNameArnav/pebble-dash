# Pebble Shipping Dashboard

Tracking the 2026 Pebble rollout, built from community-submitted reports on [r/pebble](https://www.reddit.com/r/pebble/comments/1sjk3c7/shipping_mega_thread).

<img width="3420" height="5832" alt="image" src="https://github.com/user-attachments/assets/489c02f1-a6f2-4d8d-819e-898ad23465f7" />

## How it works

The dashboard loads parsed report data from a Cloudflare Worker. The Worker collects comments from the shipping mega thread, parses order details (device, color, country, batch, status) and stores the result, and the frontend visualizes the rollout progress with interactive charts and a filterable table.

## Cloudflare Worker

Deploy the parser API with:

```sh
npm install
npx wrangler deploy
```

The Worker serves parsed dashboard data at `/api/reports`. The deployed dashboard points `window.PEBBLE_DATA_API_URL` at `https://pebble-api.o-0.dev/api/reports`.

Reports are stored in the `REPORTS_CACHE` KV namespace. To use your own, create one and put its ID in `wrangler.toml`:

```sh
npx wrangler kv namespace create REPORTS_CACHE
```

Deploy the dashboard with:

```sh
npm run build:pages
npx wrangler pages deploy pages-dist --project-name pebble-dash
```

## Where the data comes from

Reddit stopped serving threads to logged-out clients in late May 2026. Since then:

- `fallback-reports.json` ships with the Worker. It holds everything collected so far, so the dashboard always has data.
- Every 6 hours the Worker asks the [PullPush](https://pullpush.io) archive for newer comments and stores the merged result. If that fails, the last good data stays up.
- If a `REDDIT_COOKIE` secret is set, the Worker tries Reddit directly first.

The page shows the date the data runs to. PullPush keeps comments as first posted, so status edits made after May 30, 2026 are missing.

Run `npm run update:snapshot` to add new reports to `fallback-reports.json`.
