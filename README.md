# Handgrain 🪵
Design-your-own hand-finished wood boards — rolling trays, charcuterie, game boards, topo maps (soon).

**Flow:** pick board → Simple or Designed (+$) → size → wood → personalize → live 3D → share / checkout.

| File | What |
|---|---|
| `index.html` | Landing page + wizard |
| `app.js` | 3D builder (Three.js), procedural grain, sharing, checkout |
| `styles.css` | Look & feel |
| `config.js` | **Prices, woods, Stripe link, domain** — edit here |

- Every design gets a unique **grain seed** → no two previews alike.
- Share link encodes the whole design (`#d=…`) → opens straight to that board.
- "Save image" makes a 1080×1350 Insta-ready PNG with your URL on it.
- Hosting: GitHub Pages (Settings → Pages → main / root), then point the domain.

## Next
- [ ] Buy domain, set `siteUrl`
- [ ] Stripe Payment Link → `stripePaymentLink`
- [ ] Topo boards via TieIn (heightmap → board top)
- [ ] Order export → X-Carve toolpath (SVG/G-code)

## Shop page (`shop.html`) — orders → cut files
Per order: preview with toolpaths, specs, blank size, and one `.nc` per bit:
1. **Rough / surface** — 1" surfacing bit: skim top, hog tray pockets
2. **Detail** (only if text/cribbage/backgammon) — 1/8" downcut
3. **Shape & cut out** — 1/4" end mill: walls, grooves, squares, handles, cutout w/ tabs
4. **Roundover** — 1/8" roundover rides the cutout slot

**Setup:** corner jig = X/Y zero (set once). **Z zero = spoilboard**, so stock thickness doesn't matter → re-zero Z only on bit change.
**Batch:** tick 2+ orders → one file per bit with `M0` pauses to swap blanks (needs a sender that honors M0, e.g. gSender/UGS).
Edit bits/feeds in `TOOLS` at the top of `shop.js`. ⚠ Air-cut first run to verify.
