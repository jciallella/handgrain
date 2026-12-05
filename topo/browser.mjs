// Browser helpers for the topo engine — tile loading (main thread or worker), paint guide, carved-preview image, downloads.
import { TERRARIUM } from "./core.mjs";

const cache = new Map();
/** Terrarium tile → RGBA bytes. Works in a Worker too (no DOM). Colour management off, so elevations stay exact. */
export function getTile(z, x, y) {
  const k = `${z}/${x}/${y}`;
  if (!cache.has(k)) cache.set(k, (async () => {
    const r = await fetch(TERRARIUM.replace("{z}", z).replace("{x}", x).replace("{y}", y));
    if (!r.ok) throw new Error(`elevation tile ${k}: HTTP ${r.status}`);
    const bmp = await createImageBitmap(await r.blob(), { colorSpaceConversion: "none", premultiplyAlpha: "none" });
    const c = new OffscreenCanvas(256, 256), g = c.getContext("2d", { willReadFrequently: true });
    g.drawImage(bmp, 0, 0); return g.getImageData(0, 0, 256, 256).data;
  })().catch(e => { cache.delete(k); throw e; }));
  return cache.get(k);
}

const FT = 3.28084;
export const bandOf = (t, n) => Math.min(n - 1, Math.floor(t * n));
export const bandRange = (k, n, lo, hi) => `${Math.round((lo + (hi - lo) * k / n) * FT).toLocaleString()} – ${Math.round((lo + (hi - lo) * (k + 1) / n) * FT).toLocaleString()} ft`;

/** Paint guide: top-down colour map by elevation band + numbered legend. prep = previewHeights() result (board only, north up). */
export function paintGuideCanvas(prep, order, title = "") {
  const { t, sea, rim, nx, ny, lo, hi } = prep, n = order.bands, cols = order.colors.map(h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16))), wc = [1, 3, 5].map(i => parseInt(order.water.slice(i, i + 2), 16));
  const small = new OffscreenCanvas(nx, ny), sx = small.getContext("2d"), im = sx.createImageData(nx, ny), hasSea = sea.some((v, k) => v && !rim[k]);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const k = j * nx + i, c = rim[k] ? [228, 214, 190] : sea[k] ? wc : cols[bandOf(t[k], n)], o = ((ny - 1 - j) * nx + i) * 4;     // row 0 is south → draw north up; rim = bare wood
    im.data[o] = c[0]; im.data[o + 1] = c[1]; im.data[o + 2] = c[2]; im.data[o + 3] = 255;
  }
  sx.putImageData(im, 0, 0);
  const rows = []; for (let k = n - 1; k >= 0; k--) rows.push([String(k + 1), order.colors[k], bandRange(k, n, lo, hi)]);
  if (hasSea) rows.push(["W", order.water, "Water"]);
  const Wp = 1200, Hm = Math.round(Wp * ny / nx), pad = 40, rh = 54, head = 70;
  const c = document.createElement("canvas"); c.width = Wp + pad * 2; c.height = head + Hm + pad + rows.length * rh + pad;
  const x = c.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height);
  x.fillStyle = "#2b241d"; x.font = "600 30px Arial, sans-serif"; x.textBaseline = "middle"; x.fillText(title || "Paint guide", pad, head / 2 + 4);
  x.imageSmoothingEnabled = false; x.drawImage(small, pad, head, Wp, Hm); x.strokeStyle = "#2b241d"; x.lineWidth = 2; x.strokeRect(pad, head, Wp, Hm);
  rows.forEach((r, i) => { const y = head + Hm + pad + i * rh;
    x.fillStyle = r[1]; x.fillRect(pad, y, 90, rh - 12); x.strokeRect(pad, y, 90, rh - 12);
    x.fillStyle = "#2b241d"; x.font = "600 26px Arial, sans-serif"; x.fillText(r[0], pad + 110, y + (rh - 12) / 2);
    x.font = "26px Arial, sans-serif"; x.fillText(r[2], pad + 160, y + (rh - 12) / 2); x.fillStyle = "#7a6d5f"; x.fillText(r[1].toUpperCase(), pad + 560, y + (rh - 12) / 2); });
  return c;
}

/** Shaded picture of a height grid (plan.sim = what the bits leave, or plan.target). Machine coords: +Y up. */
export function shadedCanvas(grid, T, depthMm) {
  const { a, nx, ny, g } = grid, c = document.createElement("canvas"); c.width = nx; c.height = ny;
  const x = c.getContext("2d"), im = x.createImageData(nx, ny);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const k = j * nx + i, zx = (a[j * nx + Math.min(nx - 1, i + 1)] - a[j * nx + Math.max(0, i - 1)]) / (2 * g), zy = (a[Math.min(ny - 1, j + 1) * nx + i] - a[Math.max(0, j - 1) * nx + i]) / (2 * g);
    const n = Math.hypot(zx, zy, 1), sh = Math.max(0, (zx * 0.55 - zy * 0.55 + 0.63) / n), d = (T - a[k]) / Math.max(1, depthMm), o = ((ny - 1 - j) * nx + i) * 4;
    [214, 178, 128].forEach((v, q) => im.data[o + q] = Math.min(255, v * (1 - 0.18 * d) * (0.35 + 0.8 * sh))); im.data[o + 3] = 255;
  }
  x.putImageData(im, 0, 0); return c;
}

export function download(name, data, type = "text/plain") {
  const a = document.createElement("a"); a.href = URL.createObjectURL(data instanceof Blob ? data : new Blob([data], { type })); a.download = name;
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
