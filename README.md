# Handgrain 🪵
Design-your-own hand-finished wood boards — rolling trays, charcuterie, game boards, topo maps.

**Flow:** pick board → Simple or Designed (+$) → size → wood → personalize → live 3D → share / checkout.

| File | What |
|---|---|
| `index.html` | Landing page + wizard |
| `app.js` | 3D builder (Three.js), procedural grain, sharing, checkout |
| `styles.css` | Look & feel |
| `config.js` | **Prices, woods, Stripe link, domain** — edit here |
| `topo.html` `topo.js` `topo.css` | Topo Map designer: map picker → carved 3D preview → share / checkout |

- Every design gets a unique **grain seed** → no two previews alike.
- Share link encodes the whole design (`#d=…`) → opens straight to that board.
- "Save image" makes a 1080×1350 Insta-ready PNG with your URL on it.
- Hosting: GitHub Pages (Settings → Pages → main / root), then point the domain.

## Topo Map boards
- Customer frames any area on the map; elevation comes from the free AWS Terrain Tiles and the board is carved live in 3D.
- The whole order is one short code in the link (`topo.html#t=t1_…`): area, size, wood, carve style, paint colors. The same code is sent to Stripe as `client_reference_id`.
- **Shop files:** open any order link with `?maker=1` (e.g. `topo.html?maker=1#t=…`) → last step shows downloads: `.stl` (mm, for Easel Pro), layer `.svg`, heightmap, paint guide.
- Prices, carve depth and map servers live under `topo` in `config.js`.

## Next
- [ ] Buy domain, set `siteUrl`
- [ ] Stripe Payment Link → `stripePaymentLink`
- [ ] Order export → X-Carve toolpath (SVG/G-code)
