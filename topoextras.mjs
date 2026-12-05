// Shop-side helpers for topo extras (website lane). Uses the Topo lane's exported layout math, never edits it.
// Frame text: V-carved into the flat rim, same zero as every topo file (X/Y = jig corner, Z = spoilboard).
import { layout, reliefRect, decodeOrder, TOPO_DEFAULTS } from "./topo/core.mjs";
import { strokeText } from "./gamekit.mjs";

export const RELIEF = { 19.05: 12.7, 25.4: 19.05, 38.1: 25.4 };   // finished thickness → deepest carve (mm)
export const reliefFor = t => RELIEF[t] || Math.min(12.7, t - 6.35);

const fm = n => (Math.round(n * 1000) / 1000).toString();
export function coordsText(code) {
  const o = decodeOrder(code); if (!o) return "";
  const la = (o.b.n + o.b.s) / 2, lo = (o.b.w + o.b.e) / 2;
  return `${Math.abs(la).toFixed(3)}°${la >= 0 ? "N" : "S"} ${Math.abs(lo).toFixed(3)}°${lo >= 0 ? "E" : "W"}`;
}
// strokes for the rim, in blank coordinates (mm)
export function rimStrokes(code, eng, thick) {
  const ord = decodeOrder(code); if (!ord || ord.edge !== "f") return null;
  const L = layout(ord, { marginMm: 12 }), R = reliefRect(L, "f"), rim = TOPO_DEFAULTS.rimMm;
  const top = [eng.l2, eng.coords && !eng.l2 ? coordsText(code) : ""].filter(Boolean).join(""), bot = eng.l1 || "";
  const top2 = eng.coords && eng.l2 ? `${eng.l2} · ${coordsText(code)}` : top;
  // map frame: u east (0..mapW), v north (0..mapH); blank frame depends on rotation
  const toBlank = L.rot ? ([u, v]) => [L.x0 + v, L.y1 - u] : ([u, v]) => [L.x0 + u, L.y0 + v];
  const usable = L.mapW - 2 * (rim + TOPO_DEFAULTS.cornerMm);
  const lines = [];
  for (const [txt, vMid] of [[bot, rim / 2], [top2, L.mapH - rim / 2]]) {
    if (!txt) continue;
    let h = Math.min(6.35, rim * 0.5); const w = n => n * h * 4 / 6 * 1.45;   // ≈ strokeText's advance
    if (w(txt.length) > usable) h = Math.max(3.2, h * usable / w(txt.length));
    strokeText(txt, L.mapW / 2, vMid, h, 0).forEach(s => lines.push(s.pts.map(toBlank)));
  }
  return { lines, depth: 0.6, z: thick, L, R };
}
export function rimFile({ id, code, eng, thick, tool }) {
  const r = rimStrokes(code, eng, thick); if (!r) return null;
  const zc = thick - r.depth, safe = thick + 4, out = [
    `; Handgrain — ${id} · Engrave the frame`, `; TOOL: ${tool.name} (DeWalt ${tool.rpm})`,
    "; ZERO: X/Y = jig corner (blank front-left), Z = SPOILBOARD top · same zero as the relief files",
    `; Run after the finish relief, before the cut out. Text ${fm(r.depth)} mm deep on the rim (Z ${fm(zc)}).`,
    "G21 G90 G17", "M3 S18000 ; router ON (manual on X-Carve)", "G4 P3"];
  for (const P of r.lines) {
    out.push(`G0 Z${fm(safe)}`, `G0 X${fm(P[0][0])} Y${fm(P[0][1])}`, `G1 Z${fm(zc)} F${tool.plunge}`);
    for (let i = 1; i < P.length; i++) out.push(`G1 X${fm(P[i][0])} Y${fm(P[i][1])} F${tool.feed}`);
  }
  out.push(`G0 Z${fm(thick + 15)}`, "M5", "G0 X0 Y0", "M30");
  return out.join("\n");
}
export function rimSVG({ code, eng, thick }) {
  const r = rimStrokes(code, eng, thick); if (!r) return "";
  const { L } = r, W = L.bw, H = L.bh, y = v => H - v;
  const d = r.lines.map(P => "M" + P.map(p => `${fm(p[0])} ${fm(y(p[1]))}`).join(" L")).join(" ");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${fm(W)} ${fm(H)}"><rect x="${fm(L.x0)}" y="${fm(y(L.y1))}" width="${fm(L.Lw)}" height="${fm(L.Lh)}" rx="6" fill="#efe4d2" stroke="#b89a74"/><rect x="${fm(r.R.x0)}" y="${fm(y(r.R.y1))}" width="${fm(r.R.x1 - r.R.x0)}" height="${fm(r.R.y1 - r.R.y0)}" fill="#c9b08c"/><path d="${d}" fill="none" stroke="#2b241d" stroke-width="1.2" stroke-linecap="round"/></svg>`;
}

// finishing steps for the bench, in order
export function finishSteps(x, ord, resinName) {
  const s = [];
  if (x?.resin) s.push(`Resin water (${resinName}): seal the flat water with a thin coat of shellac, tape the board edge wherever water meets it, mix clear epoxy with a few drops of ${x.resin === "smoke" ? "black (smoke)" : x.resin} pigment, pour 1–2 mm so it self-levels against the shore, torch the bubbles, cure 24 h, scuff and buff. Pour before any oil or paint.`);
  if (x?.finish === "shaded") s.push("Shaded: seal with thin shellac, wipe dark gel stain into the whole relief, wipe off the excess, dry. Then sand only the high ground with 220 on a flat block: peaks go bright, valleys stay dark.");
  if (x?.finish === "painted" || ord?.paint) s.push("Hand-paint: seal first (shellac) so paint doesn't bleed. Paint bands lowest to highest with the paint guide, each band slightly over the line, then dry-brush the top band for crisp ridges. Water last (or resin).");
  return s;
}
