# Topo Map boards: from map to X-Carve

> **Owner: Website lane** (since Dec 5; the Topo lane was folded in). Engine `topo/core.mjs` v1.1. Full handoff notes: project doc `claude/topo-handoff-to-website.md`.

One engine, `topo/core.mjs`, does everything from the order code to the G-code. The designer uses it for the 3D preview, the shop uses it for the cut files, and the CLI uses it offline. So the preview is the board that gets cut.

```
order code ─► map bounds ─► elevation tiles ─► board heights ─► one file per bit ─► X-Carve
 t2_…          (Leaflet)     (AWS Terrarium)    (mm, Z0=spoil)    (GRBL, mm)
```

## The board

| | |
|---|---|
| Sizes | S 10×7", M 14×10", L 18×12" (wide or tall). The long side always runs along X with the grain. Tall maps are turned 90° so north points to +X. |
| Stock | 3/4" (19.05 mm, carve 12.7), 1" (25.4, carve 19.05) or 1-1/2" (38.1, carve 25.4); shop passes `thickMm`, `maxReliefMm`, `roughStockMm` = thickness + 6.35. At least 1/4" of solid wood stays under the deepest valley. |
| Blank | Board + 12 mm all round (M = 380 × 278 mm, L = 481 × 329 mm). Fits the 500 mm work area. |
| Zero | Same as every Handgrain job: X/Y = jig corner, Z = spoilboard. Re-zero Z after each bit change. |
| Styles | **Smooth** (ball-nose finish) or **Stepped** (flat terraces, 8 levels). **Natural edge** (terrain runs off the edge) or **Framed rim** (12.7 mm flat rim, rounded over). |
| Paint | Optional: colors by elevation band. Smooth painted boards also get faint 0.25 mm contour grooves along the band edges as paint guides. |

## How the heights are made

1. **Sample** Terrarium elevation at a resolution matched to the board (about 0.75 mm per data pixel, zoom ≤ 15). Uses bicubic interpolation, so there's no faceting.
2. **Flatten the sea** (and anything below sea level) to sea level, then smooth slightly. The smoothing scales with the data resolution and is a bit stronger for stepped boards.
3. **Scale** the lowest-to-highest range of the board into the carve depth. If that would stretch heights past **10× true scale** (flat towns), the carve gets shallower instead. Flat places stay honest and don't turn into noise.
4. **Stepped:** quantise into 8 terraces. **Framed:** the rim stays at full thickness.

## The passes (one file per bit, run in this order)

| # | File | Bit (DeWalt dial) | What it does |
|---|---|---|---|
| 1 | `_1_surf.nc` | 1-3/8" surfacing (1–2) | Surface rough → 3/4", then **hog** the bulk of the relief with the same bit. It leaves 0.5 mm, except where the ground is dead flat (lakes, sea, flat floors), which it cuts to size. |
| 2 | `_2_rgh.nc` | 1/4" flat end mill (3–4) | Layered roughing (1.5 mm steps) that only cuts where the big bit couldn't reach. Smooth: leaves 0.5 mm. Stepped: cuts terraces to exact depth. Framed: one lap of the inside of the rim wall. |
| 3 | `_3_ball.nc` *(smooth)* | 1/8" ball nose (2) | Rest pass where needed, so the ball never bites more than 2 mm. Then the finishing raster with the grain at 0.5 mm stepover (scallops ≈ 0.02 mm), plus a cross pass on slopes over 35°, plus optional paint guide lines. |
| 3 | `_3_d18.nc` *(stepped)* | 1/8" flat end mill (4–5) | Traces every terrace edge one radius off the wall: crisp walls and tight inside corners. |
| 4 | `_4_e14.nc` | 1/4" flat end mill (3–4) | Cut out with 4 tabs. Skips the air layers above the edge. |
| 5 | `_5_round.nc` *(framed)* | 1/8" roundover (3–4) | Rounds over the rim edge. Natural-edge boards are eased by hand. |

Feeds, depths and stepovers come from the shop's `TOOLS` table (shop.js) when it passes them in. They merge field by field over `TOPO_TOOLS` (core.mjs). The ball nose defaults are new: 1800 mm/min, plunge 300, dial 2.

**Deep boards (v1.1).** Each bit has `loc` (cutting length) and `shankDia`. Defaults: 1/8" ball and 1/8" flat are 12.7 mm long on a 6.35 mm shank; the 1/4" is 19.05 mm long.

- Where a stepped shank would touch the wood, the engine lifts the bit 0.3 mm clear and leaves that spot proud. It also warns with the share of the surface affected.
- The setup sheet lists how far below the top each bit must reach. It warns when a 1/4" needs more stickout.
- Set `loc` and `shankDia` in shop.js TOOLS to Jack's real bits. A long-reach 1/8" ball (25.4 mm or more) removes the limit.
- Test results:
  - Crater Lake 1" framed: 1.7% left proud with the standard ball, clean with a 25.4 mm ball.
  - Yosemite 1-1/2": no shank contact, but ~10.4 h total.

## Machine time

1" boards add ~1.5–2 h; 1-1/2" boards roughly double the time (Yosemite M at 1-1/2" ≈ 10.4 h, Grand Canyon stepped ≈ 9.2 h).


Estimates include the X-Carve's slow Z axis ($112 = 500 mm/min) and 1" rough stock.

| Test board | Time |
|---|---|
| Yosemite Valley · M · smooth · natural edge | ~5.4 h |
| Big Sur coast · M tall · smooth (lots of flat sea) | ~4.8 h |
| Grand Canyon · M · stepped | ~5.9 h |
| Mount Rainier · L · smooth · framed · painted | ~8.1 h |
| Chicago (flat, depth capped) · S · smooth | ~1.9 h |

Three things change the time:

- **Finishing stepover.** `finishStepMm: 0.75` cuts about 50 min off a medium board; scallops are still only 0.045 mm.
- **Stock thickness.** Stock close to 3/4" skips most of the surfacing (about 40 min).
- **Ball feed.** Raising the ball feed in TOOLS is the biggest lever on file 3.

## Checked

Every test order's G-code was re-simulated by `tools/gsim.py`, a separate Python simulator that shares no code with the engine. It uses the real tool shapes on a 0.25 mm grid.

- Zero rapid moves into stock.
- Every bite stays within the bit's limit: surfacing ≤ 0.82 mm, 1/4" ≤ 1.52 mm, ball ≤ 2.0 mm, 1/8" flat ≤ 0.8 mm. Tab plunges are vertical.
- Smooth boards finish within 0.03 mm of the target on 99% of the surface. Gouges are ≤ 0.016 mm.
- Stepped boards have no gouges. Terrace walls end up within about 0.45 mm of their exact position. The 1/8" leaves its radius in sharp inside corners.

## Files

| File | Use |
|---|---|
| `topo/core.mjs` | The engine. No DOM, so it runs in the browser, a worker, Node or Cloudflare. |
| `topo/browser.mjs` | Tile loader (works in workers too), paint guide canvas, shaded preview canvas, downloads. |
| `topo/worker.mjs` | Runs a cut job off the main thread (3–10 s) and posts back files, bodies, setup sheet and simulation. |
| `topo.html`, `topo.js`, `topo.css` | Customer designer (reference build, ready to restyle). |
| `tools/topo-cut.mjs` | CLI: `node tools/topo-cut.mjs <code> --id HG-1042 --out cut-files [--rough 25.4] [--split 200000]`. Behind a proxy, prefix with `NODE_USE_ENV_PROXY=1`. |
| `tools/gsim.py` | Independent G-code checker (numpy, Pillow): `node tools/topo-cut.mjs <code> [--thick 25.4] [--ball-loc 25.4] --out dir --check && python3 tools/gsim.py dir`. It reports paint guide grooves apart from the open surface, and ball shank rubs. |

## Order code

```
t2_<n>_<w>_<s>_<e>_<size>_<orient>_<wood>_<style>_<edge>[_<palette>_<bands>_<colors>_<water>]
t2_3779273_-11968223_3767723_-11947777_m_l_walnut_sm_e
```

The code uses only letters, digits, `-` and `_`, and runs 55–110 characters. It's safe as Stripe's `client_reference_id`, and it's the whole order. Bounds are degrees × 1e5. `decodeOrder()` also reads the older `t1_` codes.
