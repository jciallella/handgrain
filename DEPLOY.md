# Launching Handgrain (Cloudflare Pages + Stripe)

GitHub Pages can only serve files. Checkout needs a tiny server, so the site runs on **Cloudflare Pages**
(free, custom domain, HTTPS, and it runs the `functions/` folder as the API).

## 1. Cloudflare Pages (10 min)
1. Make a free account at dash.cloudflare.com → **Workers & Pages → Create → Pages → Connect to Git**.
2. Pick `jciallella/handgrain`. Build command: *none*. Output directory: `/`. Deploy.
3. **Storage → KV → Create namespace** named `handgrain-orders`.
4. Project → **Settings → Bindings → KV namespace**: variable `ORDERS` → `handgrain-orders`.
5. Project → **Settings → Variables and secrets** (encrypt all three):
   | Name | Value |
   |---|---|
   | `STRIPE_SECRET_KEY` | `sk_test_…` first, `sk_live_…` when ready |
   | `STRIPE_WEBHOOK_SECRET` | from step 2.3 below |
   | `ADMIN_PASSWORD` | a long password for the shop page |
6. In `config.js` set `api: "/api"` and your real `siteUrl`, commit, and it redeploys.

## 2. Stripe (test mode first)
1. New account for the business (Individual / sole prop is fine). Statement name: `HANDGRAIN`.
2. Developers → API keys → copy the **test** secret key into Cloudflare.
3. Developers → Webhooks → **Add endpoint**: `https://YOUR-DOMAIN/api/webhook`,
   event `checkout.session.completed`. Copy the signing secret (`whsec_…`) into Cloudflare.
4. Place a test order with card `4242 4242 4242 4242`, any future date, any CVC.
5. Open `/admin.html`, log in with `ADMIN_PASSWORD` — the order is there with its cut files.

## 3. Domain
Cloudflare Pages → Custom domains → add it. If you buy the domain through Cloudflare it's one click.

## How an order flows
customer designs → `POST /api/checkout` (server re-prices from `pricing.mjs`, checks tray cut files)
→ Stripe Checkout → webhook marks it paid → it shows up as **new** in `admin.html` → you download the
files per bit (or batch several boards) → set status as you go.

## Safety rails built in
- Prices are recomputed on the server; editing the page can't change what someone pays.
- Tray cut files (made in the customer's browser) are rejected unless they only use plain moves,
  stay inside the blank, never go more than 0.5 mm into the spoilboard, and use sane feeds.
- Shop data needs the admin password; the order list doesn't include the heavy cut files.
- **Still air-cut every new file before it touches wood.**

## Local dev (optional)
`npx wrangler pages dev .` with a `.dev.vars` file holding the three secrets (never commit it).
