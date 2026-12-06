#!/usr/bin/env python3
# Usage: node tools/topo-cut.mjs <code> --out cut-files --check  &&  python3 tools/gsim.py cut-files
"""Independent check of Handgrain topo G-code: re-simulates every .nc file (in run order) on a 0.25 mm grid with the real tool
shapes, and reports rapid-move collisions, deepest bite per move, out-of-bounds moves and how the final carve compares to the target.
Shares no code with topo/core.mjs."""
import sys, json, glob, os, re, math
import numpy as np
from PIL import Image

TOOLS = {"surf": ("flat", 34.925 / 2), "rgh": ("flat", 6.35 / 2), "e14": ("flat", 6.35 / 2), "ball": ("ball", 3.175 / 2), "d18": ("flat", 3.175 / 2)}

def moves(path):
    x = y = z = None; f = None
    for ln in open(path):
        ln = ln.split(";")[0].strip()
        if not ln: continue
        w = ln.split()
        if w[0] not in ("G0", "G1"):
            if w[0] not in ("G21", "G90", "G17", "G4", "M3", "M5", "M30", "G0", "G1"): raise SystemExit(f"{path}: unexpected word {w[0]}")
            continue
        d = {t[0]: float(t[1:]) for t in w[1:]}
        nx, ny, nz = d.get("X", x), d.get("Y", y), d.get("Z", z)
        if "F" in d: f = d["F"]
        if w[0] == "G1" and f is None: raise SystemExit(f"{path}: feed move before any F")
        yield w[0], (x, y, z), (nx, ny, nz), f
        x, y, z = nx, ny, nz

class Sim:
    def __init__(s, bw, bh, g, top):
        s.g = g; s.nx = int(math.ceil(bw / g - 1e-9)); s.ny = int(math.ceil(bh / g - 1e-9))
        s.S = np.full((s.ny, s.nx), top, np.float32)
        s.xc = (np.arange(s.nx) + 0.5) * g; s.yc = (np.arange(s.ny) + 0.5) * g
    def box(s, x0, y0, x1, y1, r):
        i0 = max(0, int((min(x0, x1) - r) / s.g) - 1); i1 = min(s.nx, int((max(x0, x1) + r) / s.g) + 2)
        j0 = max(0, int((min(y0, y1) - r) / s.g) - 1); j1 = min(s.ny, int((max(y0, y1) + r) / s.g) + 2)
        return i0, i1, j0, j1
    def flat(s, a, b, r):
        """exact sweep of a flat end mill moving in a straight line (z linear): lowest bottom over every cell it covers"""
        (x0, y0, z0), (x1, y1, z1) = a, b
        i0, i1, j0, j1 = s.box(x0, y0, x1, y1, r)
        if i1 <= i0 or j1 <= j0: return 0.0
        X, Y = np.meshgrid(s.xc[i0:i1], s.yc[j0:j1])
        dx, dy = x1 - x0, y1 - y0; A = dx * dx + dy * dy; ex, ey = x0 - X, y0 - Y
        C = ex * ex + ey * ey - r * r
        if A < 1e-12:
            cov = C <= 0; zmin = np.full(X.shape, min(z0, z1), np.float32)
        else:
            B = 2 * (dx * ex + dy * ey); disc = B * B - 4 * A * C; cov = disc >= 0
            sq = np.sqrt(np.maximum(disc, 0)); ua = np.clip((-B - sq) / (2 * A), 0, 1); ub = np.clip((-B + sq) / (2 * A), 0, 1)
            cov &= ((-B + sq) / (2 * A) >= 0) & ((-B - sq) / (2 * A) <= 1)
            zmin = np.minimum(z0 + ua * (z1 - z0), z0 + ub * (z1 - z0)).astype(np.float32)
        blk = s.S[j0:j1, i0:i1]
        bite = float(np.max(np.where(cov, blk - zmin, -1e9))) if cov.any() else 0.0
        np.minimum(blk, np.where(cov, zmin, np.inf).astype(np.float32), out=blk)
        return bite
    def ball(s, a, b, R, shank=None):
        (x0, y0, z0), (x1, y1, z1) = a, b
        L = math.dist((x0, y0, z0), (x1, y1, z1)); n = max(1, int(math.ceil(L / 0.15)))
        best = 0.0
        for c0 in range(0, n + 1, 40):                         # chunks keep the boxes small on long moves
            ks = np.arange(c0, min(n, c0 + 40) + 1) / n
            px, py, pz = x0 + (x1 - x0) * ks, y0 + (y1 - y0) * ks, z0 + (z1 - z0) * ks
            i0, i1, j0, j1 = s.box(px.min(), py.min(), px.max(), py.max(), R)
            if i1 <= i0 or j1 <= j0: continue
            X, Y = np.meshgrid(s.xc[i0:i1], s.yc[j0:j1])
            d2 = (X[None] - px[:, None, None]) ** 2 + (Y[None] - py[:, None, None]) ** 2
            surf = np.where(d2 <= R * R, pz[:, None, None] + R - np.sqrt(np.maximum(R * R - d2, 0)), np.inf).min(axis=0).astype(np.float32)
            blk = s.S[j0:j1, i0:i1]; cov = np.isfinite(surf)
            if shank:                                             # stepped shank: stock inside its radius above tip + loc = a rub
                loc, rs = shank; inside = d2 <= rs * rs
                rub = np.where(inside, blk[None] - (pz[:, None, None] + loc), -1e9).max()
                s.rub = max(getattr(s, "rub", 0.0), float(rub))
            if cov.any(): best = max(best, float(np.max(np.where(cov, blk - surf, -1e9))))
            np.minimum(blk, surf, out=blk)
        return best

def shade(S, g, T, D):
    zy, zx = np.gradient(S.astype(np.float64), g)
    n = np.sqrt(zx * zx + zy * zy + 1); sh = np.clip((-zx * -0.55 + -zy * 0.55 + 0.63) / n, 0, 1)
    depth = np.clip((T - S) / max(D, 1), 0, 1.5)
    base = np.array([214, 178, 128])[None, None, :] * (1 - 0.18 * depth[..., None])
    return Image.fromarray(np.clip(base * (0.35 + 0.8 * sh[..., None]), 0, 255).astype(np.uint8)[::-1])

def main(d):
    meta = json.load(open(f"{d}/meta.json")); L = meta["layout"]; T = meta["T"]; rough = meta["rough"]
    tgt = np.fromfile(f"{d}/target.f32", np.float32).reshape(meta["ny"], meta["nx"])
    sim = Sim(L["bw"], L["bh"], 0.25, rough)
    def order(p):
        m = re.search(r"_(\d+)_[a-z0-9]+(?:_part(\d+)of\d+)?\.nc$", p); return (int(m.group(1)), int(m.group(2) or 0))
    files = sorted(glob.glob(f"{d}/*.nc"), key=order)
    report = []
    for path in files:
        key = re.search(r"_\d+_([a-z0-9]+)(?:_part\d+of\d+)?\.nc$", path).group(1)
        if key == "round": report.append((os.path.basename(path), "roundover — edge profile, not simulated")); continue
        kind, r = TOOLS[key]; rapid_hits = 0; worst_rapid = 0.0; bites = []; oob = 0; zlo = 1e9; n = 0; sim.rub = 0.0
        b_ = meta.get("ball") or {}; shank = (b_["loc"], b_["shankDia"] / 2) if kind == "ball" and b_.get("loc") and (b_.get("shankDia") or 0) > 3.175 else None
        for g, a, b, f in moves(path):
            if None in a or None in b or a == b: continue
            n += 1; zlo = min(zlo, b[2])
            if not (-0.01 <= b[0] <= L["bw"] + 0.01 and -0.01 <= b[1] <= L["bh"] + 0.01): oob += 1
            bite = sim.flat(a, b, r) if kind == "flat" else sim.ball(a, b, r, shank)
            if g == "G0" and bite > 0.05: rapid_hits += 1; worst_rapid = max(worst_rapid, bite)
            if g == "G1": bites.append(bite)
        bites = np.array(bites) if bites else np.zeros(1)
        report.append((os.path.basename(path), f"{n} moves · rapids into stock: {rapid_hits} (worst {worst_rapid:.2f} mm) · deepest bite {bites.max():.2f} mm (99.9%: {np.percentile(bites, 99.9):.2f}) · lowest Z {zlo:.2f} · out of blank: {oob}" + (f" · shank rub: {'none' if sim.rub <= 0.05 else f'{sim.rub:.2f} mm'}" if shank else "")))
        shade(sim.S, 0.25, T, 12.7).resize((sim.nx // 2, sim.ny // 2)).save(f"{d}/after_{key}.png")
    # compare to target inside the board (target grid may be 0.5 mm: sample it)
    gt = meta["g"]; S = sim.S
    jj = np.minimum(((np.arange(sim.ny) + 0.5) * 0.25 / gt).astype(int), meta["ny"] - 1); ii = np.minimum(((np.arange(sim.nx) + 0.5) * 0.25 / gt).astype(int), meta["nx"] - 1)
    Zt = tgt[np.ix_(jj, ii)]
    X, Y = np.meshgrid(sim.xc, sim.yc); cr = 5.0                       # board outline (6 mm corners) inset 1 mm
    qx = np.maximum(np.abs(X - (L["x0"] + L["x1"]) / 2) - (L["Lw"] / 2 - 1 - cr), 0); qy = np.maximum(np.abs(Y - (L["y0"] + L["y1"]) / 2) - (L["Lh"] / 2 - 1 - cr), 0)
    inner = np.hypot(qx, qy) <= cr
    # cells at a terrace step / rim wall (target jumps > 0.3 mm within 0.5 mm) are reported separately: a 0.25 mm grid can't place a vertical wall exactly
    zmax = Zt.copy(); zmin_ = Zt.copy()
    for dj in (-2, -1, 0, 1, 2):
        for di in (-2, -1, 0, 1, 2):
            sh = np.roll(np.roll(Zt, dj, 0), di, 1); zmax = np.maximum(zmax, sh); zmin_ = np.minimum(zmin_, sh)
    open_ = inner & ((zmax - zmin_) <= 0.6)
    gd = meta.get("guide") or {}; guide = np.zeros_like(open_)
    if gd.get("levels"):                                      # cells within ~1.2 mm of a guide line (the target crosses its level nearby)
        lo5 = Zt.copy(); hi5 = Zt.copy()
        for dj in range(-5, 6):
            for di in range(-5, 6):
                if di * di + dj * dj > 25: continue
                sh = np.roll(np.roll(Zt, dj, 0), di, 1); lo5 = np.minimum(lo5, sh); hi5 = np.maximum(hi5, sh)
        for zl in gd["levels"]: guide |= (lo5 <= zl) & (hi5 >= zl)
        guide &= open_ & ((S - Zt) >= -(gd["depth"] + 0.06))
        open_ = open_ & ~guide
    d_ = (S - Zt)[open_]; dw = (S - Zt)[inner & ~open_ & ~guide]
    report.append(("vs target (open surface)", f"gouge min {d_.min():.3f} mm · cells below −0.05: {(d_ < -0.05).mean() * 100:.3f}% · median left {np.median(d_):.3f} mm · 95% {np.percentile(d_, 95):.3f} · 99% {np.percentile(d_, 99):.3f} · >0.5 mm: {(d_ > 0.5).mean() * 100:.2f}%"))
    if guide.any(): report.append(("guide-line grooves (intended)", f"{int(guide.sum())} cells · deepest {float((S - Zt)[guide].min()):.3f} mm (planned {gd['depth']:.2f})"))
    if dw.size: report.append(("vs target (wall cells)", f"{dw.size} cells · below −0.3: {(dw < -0.3).mean() * 100:.2f}% · above +0.5: {(dw > 0.5).mean() * 100:.2f}%"))
    shade(S, 0.25, T, 12.7).save(f"{d}/final.png")
    for k, v in report: print(f"  {k}: {v}")

if __name__ == "__main__":
    for d in sys.argv[1:]: print(d); main(d)
