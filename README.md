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
- The scheduled refresh is off, because the [PullPush](https://pullpush.io) archive has had no new r/pebble comments since October 2026. To turn it on, set `crons` in `wrangler.toml`. It then adds newer comments from PullPush, or from Reddit if a `REDDIT_COOKIE` secret is set. Two scheduled runs in production stored nothing, for reasons not yet known.

The page shows the date the data runs to. PullPush keeps comments as first posted, so status edits made after May 30, 2026 are missing.

Run `npm run update:snapshot` to add new reports to `fallback-reports.json`.
