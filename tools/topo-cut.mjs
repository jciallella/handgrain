#!/usr/bin/env node
// Topo order → cut files, from the command line. Same engine as the shop page (topo/core.mjs).
//
//   node tools/topo-cut.mjs <order code> [--id HG-T1] [--out cut-files] [--thick 19.05|25.4|38.1] [--rough mm] [--relief mm] [--ball-loc mm] [--ball-shank mm] [--split 250000] [--check]
//   --check also writes target.f32 + meta.json so `python3 tools/gsim.py <out>` can re-simulate the files independently.
//
// Writes one .nc per bit (run them in the numbered order), a setup sheet and a picture of the simulated carve.
// Needs internet for elevation tiles. Behind a proxy: NODE_USE_ENV_PROXY=1 node tools/topo-cut.mjs …
import { mkdirSync, writeFileSync, readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { decodeOrder, cutJob, passFiles, setupSheet, TERRARIUM, TOPO_DEFAULTS, TOPO_TOOLS } from "../topo/core.mjs";
import { decodePNG, encodePNG } from "./png.mjs";

const args = process.argv.slice(2), flag = (k, d) => { const i = args.indexOf("--" + k); return i >= 0 ? args[i + 1] : d; };
const code = args.find(a => /^t[12]_/.test(a));
const order = decodeOrder(code);
if (!order) { console.error("Usage: node tools/topo-cut.mjs <t2_… order code> [--id HG-T1] [--out dir] [--thick mm] [--rough mm] [--split lines] [--lakes = cut pools for resin]"); process.exit(1); }
const id = flag("id", "TOPO"), out = flag("out", "cut-files"), cache = flag("cache", join(tmpdir(), "handgrain-tiles"));
mkdirSync(out, { recursive: true }); mkdirSync(cache, { recursive: true });

async function getTile(z, x, y) {
  const f = join(cache, `${z}_${x}_${y}.png`);
  if (!existsSync(f)) {
    const r = await fetch(TERRARIUM.replace("{z}", z).replace("{x}", x).replace("{y}", y));
    if (!r.ok) throw new Error(`tile ${z}/${x}/${y}: HTTP ${r.status}`);
    writeFileSync(f, Buffer.from(await r.arrayBuffer()));
  }
  return decodePNG(readFileSync(f)).data;
}

const t0 = Date.now();
const thickMm = +flag("thick", TOPO_DEFAULTS.thickMm), RELIEF = { 19.05: 12.7, 25.4: 19.05, 38.1: 25.4 };   // same table as shop.js TOPO_RELIEF
const opt = { lakes: args.includes("--lakes"), thickMm, roughStockMm: +flag("rough", thickMm + 6.35), maxReliefMm: +flag("relief", RELIEF[thickMm] || Math.min(12.7, thickMm - 6.35)),
  tools: flag("ball-loc") || flag("ball-shank") ? { ball: { ...TOPO_TOOLS.ball, loc: +flag("ball-loc", TOPO_TOOLS.ball.loc), shankDia: +flag("ball-shank", TOPO_TOOLS.ball.shankDia) } } : undefined };
const plan = await cutJob(order, getTile, opt);
const written = [];
for (const k of plan.runOrder) for (const f of passFiles(plan, k, id, { maxLines: +flag("split", 0) || undefined })) { writeFileSync(join(out, f.name), f.text); written.push(f.name); }
writeFileSync(join(out, `${id}_setup.txt`), setupSheet(plan, id)); written.push(`${id}_setup.txt`);

// picture of the simulated carve (what's left after the last relief pass), lit from the north-west
const { a, nx, ny, g } = plan.sim, img = new Uint8Array(nx * ny * 4), T = plan.T;
for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
  const k = j * nx + i, zx = (a[j * nx + Math.min(nx - 1, i + 1)] - a[j * nx + Math.max(0, i - 1)]) / (2 * g), zy = (a[Math.min(ny - 1, j + 1) * nx + i] - a[Math.max(0, j - 1) * nx + i]) / (2 * g);
  const n = Math.hypot(zx, zy, 1), sh = Math.max(0, (-zx * -0.55 + -zy * 0.55 + 0.63) / n), depth = (T - a[k]) / Math.max(1, plan.relief.depthMm);
  const base = [214, 178, 128].map(c => c * (1 - 0.18 * depth)), o = ((ny - 1 - j) * nx + i) * 4;
  img[o] = Math.min(255, base[0] * (0.35 + 0.8 * sh)); img[o + 1] = Math.min(255, base[1] * (0.35 + 0.8 * sh)); img[o + 2] = Math.min(255, base[2] * (0.35 + 0.8 * sh)); img[o + 3] = 255;
}
writeFileSync(join(out, `${id}_carved.png`), encodePNG(nx, ny, img)); written.push(`${id}_carved.png`);
writeFileSync(join(out, `${id}_plan.json`), JSON.stringify({ engine: plan.engine, order, layout: plan.layout, relief: plan.relief, check: plan.check, warnings: plan.warnings, minutes: plan.minutes,
  passes: Object.fromEntries(plan.runOrder.map(k => [k, { name: plan.passes[k].name, tool: plan.passes[k].tool, minutes: plan.passes[k].minutes, lines: plan.passes[k].lines.length, labels: plan.passes[k].labels }])) }, null, 1));

if (args.includes("--check")) {      // extra files for the independent checker: python3 tools/gsim.py <out>
  const t = plan.target; writeFileSync(join(out, "target.f32"), Buffer.from(t.a.buffer, t.a.byteOffset, t.a.byteLength));
  const ball = { ...TOPO_TOOLS.ball, ...(opt.tools?.ball || {}) };
  writeFileSync(join(out, "meta.json"), JSON.stringify({ nx: t.nx, ny: t.ny, g: t.g, T: plan.T, rough: plan.rough, layout: plan.layout, runOrder: plan.runOrder, guide: plan.guide, ball: { loc: ball.loc, shankDia: ball.shankDia } }));
}
console.log(setupSheet(plan, id));
console.log(`\nWrote ${written.length} files to ${out}/ in ${((Date.now() - t0) / 1000).toFixed(1)} s:\n  ` + written.join("\n  "));
