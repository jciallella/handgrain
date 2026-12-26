// Crisp 3D geometry for a make.mjs part: a solid board with a rounded top edge, and every pocket, well,
// groove, V-line and dot actually cut out of it (CSG). Dependencies are injected so this runs in the browser and in tests.
//   buildBoardGeometry(part, { THREE, CSG: { Brush, Evaluator, SUBTRACTION }, Clipper, toCreasedNormals })
//   → { geometry (non-indexed, uv + color), fills: [{ polys, color }] }
const SC = 1000;   // clipper works in integers: µm
const TIP = 3.175;

export function buildBoardGeometry(p, D) {
  const { THREE, CSG, Clipper: CL, toCreasedNormals } = D;
  const toC = P => P.map(([x, y]) => ({ X: Math.round(x * SC), Y: Math.round(y * SC) }));
  const fromC = P => P.map(q => [q.X / SC, q.Y / SC]);
  const union = paths => { const c = new CL.Clipper(); c.AddPaths(paths, CL.PolyType.ptSubject, true); const t = new CL.PolyTree(); c.Execute(CL.ClipType.ctUnion, t, CL.PolyFillType.pftNonZero, CL.PolyFillType.pftNonZero); return t; };
  const offsetClosed = (paths, d) => { const co = new CL.ClipperOffset(2, 0.02 * SC); co.AddPaths(paths, CL.JoinType.jtRound, CL.EndType.etClosedPolygon); const out = new CL.Paths(); co.Execute(out, d * SC); return out; };
  const offsetOpen = (paths, r) => { const co = new CL.ClipperOffset(2, 0.02 * SC); co.AddPaths(paths, CL.JoinType.jtRound, CL.EndType.etOpenRound); const out = new CL.Paths(); co.Execute(out, r * SC); return out; };
  const treeShapes = tree => {   // PolyTree → THREE.Shape[] (outer contours with their holes; islands inside holes recurse)
    const shapes = [];
    const walk = node => { for (const ch of node.Childs()) { if (ch.IsHole()) continue; const s = new THREE.Shape(fromC(ccwC(ch.Contour())).map(([x, y]) => new THREE.Vector2(x, y)));
      for (const h of ch.Childs()) { s.holes.push(new THREE.Path(fromC(h.Contour()).map(([x, y]) => new THREE.Vector2(x, y)))); walk(h); } shapes.push(s); } };
    walk(tree); return shapes;
  };
  const ccwC = P => (CL.Clipper.Area(P) < 0 ? P.slice().reverse() : P);
  const T = p.T, R = Math.min(5, T / 3.2);

  // 1) body: outline inset by R, extruded with an R bevel, so the outside edge is a smooth roundover. Through holes are cut by CSG below.
  const inset = offsetClosed((p.outlines?.length ? p.outlines.map(o => o.poly) : [p.outline]).map(toC), -R);
  const bodyShapes = treeShapes(union(inset));
  const body = new THREE.ExtrudeGeometry(bodyShapes, { depth: T - 2 * R, bevelEnabled: true, bevelThickness: R, bevelSize: R, bevelSegments: 10, curveSegments: 32 });
  body.translate(0, 0, R);

  // 2) cutters, grouped by depth (each group unioned so overlaps cut cleanly)
  const soft = []; for (const h of p.hogs || []) if (h.depth >= 1.5) soft.push(toC(h.poly)); for (const q of p.pockets) if (q.depth >= 1.5) soft.push(toC(q.poly));
  const groups = new Map(); const add = (depth, paths) => { const k = Math.min(T + 1, +depth.toFixed(2)); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(...paths); };
  for (const h of p.hogs || []) add(h.depth, [toC(h.poly)]);
  for (const q of p.pockets) add(q.depth >= p.T ? T + 1 : q.depth, [toC(q.poly)]);
  for (const g of p.grooves || []) add(g.depth, offsetOpen([toC(g.pts)], (p.layout?.grooveW || 6.35) / 2));
  for (const l of p.lines) add(Math.max(0.5, l.depth * 0.8), offsetOpen([toC(l.pts)], Math.max(0.45, l.depth * 0.95)));
  for (const d of p.dots) add(d.depth * 0.8, [toC(Array.from({ length: 24 }, (_, i) => [d.x + d.depth * Math.cos(i / 24 * 2 * Math.PI), d.y + d.depth * Math.sin(i / 24 * 2 * Math.PI)]))]);

  const ev = new CSG.Evaluator(); ev.attributes = ["position", "normal"]; ev.useGroups = false;
  let brush = new CSG.Brush(body); brush.updateMatrixWorld();
  const sorted = [...groups.entries()].sort((a, b) => b[0] - a[0]);
  for (const [depth, paths] of sorted) {
    const shapes = treeShapes(union(paths)); if (!shapes.length) continue;
    const top = depth > T ? T + 2 : T + 2, z0 = depth > T ? -2 : T - depth;
    const g = new THREE.ExtrudeGeometry(shapes, { depth: top - z0, bevelEnabled: false, curveSegments: 24 }); g.translate(0, 0, z0);
    const cutter = new CSG.Brush(g); cutter.updateMatrixWorld();
    brush = ev.evaluate(brush, cutter, CSG.SUBTRACTION); brush.updateMatrixWorld(); g.dispose();
  }
  if (soft.length && (p.chamfer ?? 1) > 0) {   // the V-bit eases every pocket rim before it's cut, so round the lip a touch
    const c = 1.4, shapes = treeShapes(union(soft));
    if (shapes.length) { const g = new THREE.ExtrudeGeometry(shapes, { depth: 0.01, bevelEnabled: true, bevelThickness: c, bevelSize: c, bevelSegments: 4, curveSegments: 24 }); g.translate(0, 0, T - 0.005);
      const cutter = new CSG.Brush(g); cutter.updateMatrixWorld(); brush = ev.evaluate(brush, cutter, CSG.SUBTRACTION); brush.updateMatrixWorld(); g.dispose(); }
  }
  let geo = brush.geometry; geo.deleteAttribute("uv");
  if (toCreasedNormals) geo = toCreasedNormals(geo, Math.PI / 3.2);
  // 3) planar UVs (top/floors) + side UVs, and vertex colors: sides darker, cut floors a touch darker, paint/chalk fills colored
  const pos = geo.attributes.position, nor = geo.attributes.normal, n = pos.count, uv = new Float32Array(n * 2), col = new Float32Array(n * 3), pnt = new Float32Array(n);
  const fills = [];
  if (p.fill && p.grooves?.length) fills.push({ paths: union(offsetOpen(p.grooves.map(g => toC(g.pts)), (p.layout?.grooveW || 6.35) / 2 + 0.05)), color: new THREE.Color(p.fill), minDepth: 0.4 });
  if (!p.fill && p.shade && p.lines.length) fills.push({ paths: union(p.lines.flatMap(l => offsetOpen([toC(l.pts)], Math.max(0.6, l.depth)))), color: new THREE.Color(0.42, 0.3, 0.2), minDepth: 0.15, stain: true });   // oil soaks into the cut fibres, so a bare carve reads darker than the face
  if (p.fill && p.lines.length) fills.push({ paths: union(p.lines.flatMap(l => offsetOpen([toC(l.pts)], Math.max(1.6, l.depth)))), color: new THREE.Color(p.fill), minDepth: 0.15 });
  const chalk = p.pockets.filter(q => q.label === "Chalk labels"); if (chalk.length) fills.push({ paths: union(chalk.map(q => toC(q.poly))), color: new THREE.Color("#2b2f2c"), minDepth: 0.3 });
  const fillPolys = fills.map(f => ({ ...f, polys: flatten(f.paths) }));
  const W = Math.max(p.W, p.H);
  for (let i = 0; i < n; i += 3) {   // per triangle so a face is colored as one
    const cz = (pos.getZ(i) + pos.getZ(i + 1) + pos.getZ(i + 2)) / 3, cx = (pos.getX(i) + pos.getX(i + 1) + pos.getX(i + 2)) / 3, cy = (pos.getY(i) + pos.getY(i + 1) + pos.getY(i + 2)) / 3;
    const nz = (nor.getZ(i) + nor.getZ(i + 1) + nor.getZ(i + 2)) / 3, side = Math.abs(nz) < 0.6, depth = T - cz;
    let c = side ? [0.78, 0.76, 0.74] : depth > 0.25 ? [0.86, 0.84, 0.82] : [1, 1, 1];
    for (const f of fillPolys) if (depth > f.minDepth) { const pt = { X: Math.round(cx * SC), Y: Math.round(cy * SC) }; if (f.polys.some(P => CL.Clipper.PointInPolygon(pt, P) !== 0)) { c = [f.color.r, f.color.g, f.color.b, 1]; if (!f.stain) pnt[i] = pnt[i + 1] = pnt[i + 2] = 1; break; } }
    for (let k = 0; k < 3; k++) { const j = i + k, x = pos.getX(j), y = pos.getY(j), z = pos.getZ(j);
      if (side) { const nx = nor.getX(j), ny = nor.getY(j); uv[j * 2] = (Math.abs(nx) > Math.abs(ny) ? y : x) / W; uv[j * 2 + 1] = z / W * 4 + 0.37; }
      else { uv[j * 2] = x / W; uv[j * 2 + 1] = y / W; }
      col.set(c.length === 4 ? [c[0], c[1], c[2]] : c, j * 3); }
  }
  geo.setAttribute("uv", new THREE.BufferAttribute(uv, 2)); geo.setAttribute("color", new THREE.BufferAttribute(col, 3)); geo.setAttribute("paint", new THREE.BufferAttribute(pnt, 1));
  geo.userData.painted = fillPolys.length > 0;
  return { geometry: geo };
  function flatten(tree) { const out = []; const walk = nd => { for (const ch of nd.Childs()) { out.push(ch.Contour()); walk(ch); } }; walk(tree); return out; }
}
