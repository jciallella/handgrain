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
