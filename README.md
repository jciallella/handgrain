# Handgrain 🪵
Design-your-own hand-finished wood boards — custom-fit rolling trays, charcuterie, game boards, topo maps (soon).

| Page | What |
|---|---|
| `index.html` + `app.js` | Storefront + 3D wizard (charcuterie, game boards). Thickness 1/2", 3/4", 7/8". FAQ, care. |
| `tray.html` | **Custom-fit rolling tray builder**: layouts, piece catalog, photo tracing (lighter = ruler), rolling station (deck → sweep ramp → card gutter → card dock), 3D, gear add-ons, share link + Insta image. |
| `admin.html` + `shop.js` | **Your shop floor**: orders, preview, blank size, per-bit `.nc` files, batching, pocket depths, packing list, status. |
| `thanks.html` | After-payment page. |
| `pricing.mjs` | **All prices** — shared by the site and the checkout server. |
| `config.js` | Woods (colors), sizes, domain, API switch, contact email. |
| `functions/api/` | Checkout server (Cloudflare Pages Functions + Stripe). See **DEPLOY.md**. |

## Cutting rules (every file)
- **X/Y zero = jig corner** (blank's front-left). Set once.
- **Z zero = spoilboard.** Re-zero only when you change bits. Files know the stock thickness.
- Pass order: **1 Surface** (1-3/8", rough → finished) · **2 Detail/slots** (1/8") · **3 Engrave** (V-bit, trays with text only) · **4 Pockets & cut out** (1/4", tabs) · **5 Roundover** (1/8", rides the cutout slot).
- Batch: tick 2+ orders in the shop → one file per bit with `M0` pauses to swap blanks (gSender / UGS).
- Measure rough stock with calipers and enter it per order. Air-cut new files first.

Demo mode (no `api` in config.js): orders save in the browser and show in the shop next to sample orders.

## Images (`img/`)
Midjourney renders, stand-ins until you shoot real boards:
- `img/photos/` — tray + lifestyle photos (galleries, board cards, craft section). Set `rendersNote: false` in `config.js` once they're real.
- `img/wood/` — top-down wood photos. The tray builder fills the board with them; the 3D wizard crops each board differently. Hard maple has no photo yet (drawn texture).
- `img/gear/` — product cutouts that sit inside the pockets and show in the catalog and cart. Swap `paper-brown`/`paper-white` for official RAW / Zig-Zag pack shots from your supplier.
Same file name = drop-in replacement.


## Games builder (games.html)
Cribbage, chess & checkers, backgammon, mancala, Go, Tafl and Nine Men's Morris, with pieces cut to match.
- `gamekit.mjs` makes every board and piece sheet as geometry, then per-bit G-code (1/8" peg holes, V-bit lines + text, 1/4" pockets + tabbed cutout, roundover). Pure JS, tested in Node.
- A game order is several blanks (board, light pieces, dark pieces). The shop page shows a tab per blank; batching runs every blank of every selected order with M0 swaps.
- Prices: `GAME` + `quoteGame()` in pricing.mjs, recomputed by the checkout server.
- Pieces are flat (2.5D) because the X-Carve has no rotary axis.

### Modern game night (games.html)
Meeple sets (cut with a 1/8" bit, 1/2" cutting length), island hex set (19 terrain hexes in six woods, number tokens, optional carved frame), hex terrain tile packs, word game set (board, 100 letter tiles, 4 racks), dice trays and card & token caddies. Letters and numbers use a built-in single-stroke font so they V-carve cleanly.
- "Real look" view: three.js render of the cut file on linen, slate or an oak table.
- Checkout is inline everywhere (`hgcheckout.js`): Checkout opens a form under itself and becomes Purchase now. With `api` + `stripePk` set in config.js, Stripe's embedded checkout mounts in place.
