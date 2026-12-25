"""Logs, stumps and sticks out of scans, and the moss that grows on them and on the stones.  blender -b --python pipeline/veg/near/wood.py"""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *

def maps(name, w, h, target, k=.5):
    D = os.path.join(SCANS, name, "textures", name + "_%s_2k.jpg"); c = grade(area(load(D % "diff")[..., :3], h, w), target, k); g = area(load(D % "nor_gl"), h, w); arm = area(load(D % "arm"), h, w); H, hollow = cavity(c, max(w, h) // 60); return c, H, np.dstack([g[..., 0], 1 - g[..., 1]]), np.clip(arm[..., 1], .35, 1), np.clip(arm[..., 0], .25, 1) * (.4 + .6 * hollow)
CELL = {"dead_tree_trunk": ("trunks", 0, 0, 1024, 2048), "dead_tree_trunk_02": ("trunks", 1024, 0, 1024, 2048), "tree_stump_01": ("stumps", 0, 0, 1024, 1024), "tree_stump_02": ("stumps", 1024, 0, 1024, 1024), "dry_branches_medium_01": ("stumps", 0, 1024, 1024, 1024)}
def cell(m, name): l, x, y, w, h = CELL[name]; m["uv"] = (np.array([x, y]) + m["uv"] * (w, h)) / SIZE; return m
def turn(p, a): c, s = math.cos(a), math.sin(a); return np.stack([p[:, 0] * c - p[:, 1] * s, p[:, 0] * s + p[:, 1] * c, p[:, 2]], 1)
def moss(m, much, seed, size=1.0, foot=None):
    """How much moss every vertex carries: on what looks up, in patches, and round the foot."""
    p = m["pos"]; q = m["nrm"][:, 2] * .8 + 1.5 * (fbm(p * 1.7 / size + seed * 7.7, 4, seed) - .5); w = step(1 - much, 1.45 - much, q)
    if foot: w = np.maximum(w, 1 - step(*foot, p[:, 2] + .08 * fbm(p * 6, 3, seed + 5)))
    return np.clip(w, 0, 1)
out = {}; L = {n: Layer(n) for n in ("trunks", "stumps")}
for n, tone in (("dead_tree_trunk", (.105, .087, .066)), ("dead_tree_trunk_02", (.12, .098, .072)), ("tree_stump_01", (.10, .08, .055)), ("tree_stump_02", (.10, .082, .055)), ("dry_branches_medium_01", (.12, .105, .088))): l, x, y, w, h = CELL[n]; L[l].put(x, y, *maps(n, w, h, tone))
# sawn ends of the logs in the stacks (timber.py), 2 x 2 in the free quarter: drawn pictures of cut wood (pipeline/veg/refs.mjs), round them the bark as the saw cuts it
n = 512; y, x = (np.mgrid[0:n, 0:n].astype(np.float32) + .5) / n - .5; far = np.hypot(x, y) / .47; an = np.arctan2(y, x); around = lambda f, z: np.stack([np.cos(an).ravel() * f, np.sin(an).ravel() * f, np.broadcast_to(z, (n, n)).ravel()], 1)
for k, (name, tone, gray) in enumerate((("end_a", (.225, .147, .073), .10), ("end_b", (.200, .146, .086), .62), ("end_c", (.150, .117, .082), .25), ("end_d", (.212, .132, .064), .15))):
    c = lin(area(load(os.path.join(ROOT, "pipeline", "veg", "faces", name + ".jpg"))[..., :3], n, n)); c = c + (lum(c)[..., None] - c) * gray; c = (c / c.reshape(-1, 3).mean(0)) ** 1.35; c = c * np.array(tone) / c.reshape(-1, 3).mean(0)          # not paler than this: the low sun shines straight on them, and they would be plain white
    w = noise(around(3, k * 5.3), 3).reshape(n, n); fine = noise(around(14, far * 26 + k), 4).reshape(n, n); edge = .925 + .035 * w; ring = step(edge - .008, edge + .008, far); rim = np.exp(-((far - edge) / .012) ** 2)
    c = c * (1 - .30 * step(.55, .95, far) * w)[..., None]; c = c * (1 - ring[..., None]) + np.array([.085, .050, .030]) * (.45 + 1.1 * fine[..., None]) * ring[..., None]; c = c * (1 - .55 * rim[..., None])
    d = lum(srgb(c)); H = np.clip(.62 + (d - blur(d, 9)) * 1.4 - .25 * ring - .3 * rim, 0, 1); crack = np.clip((blur(d, 7) - d - .06) * 5, 0, 1); L["stumps"].put(1024 + k % 2 * n, 1024 + k // 2 * n, srgb(c), H, bump(blur(H, 1) * 5, .9), np.clip(.83 + .06 * ring + .15 * crack - (d - blur(d, 9)) * .4, .45, 1), np.clip(1 - .7 * crack - .35 * rim, .2, 1)); log(name, np.round(c.reshape(-1, 3).mean(0), 3))
for q in L.values(): q.save()

# ---------------------------------------------------------------- logs lie along x, sunk into the ground a little. Length as before: the solid of the stage is a row of circles along them
def log_(name, o, tris, size, bottom, much, mirror=False, seed=1):
    v = OLD[name]; lods = []
    for t, u in zip(tris, [8, 18, 40, 90, 1e5]):
        m = cell(arrays(fewer(O[o], t)), o); p = m["pos"]; d = np.ptp(p, 0); p = turn(p, math.pi / 2) if d[1] > d[0] else p; p = p - (p.min(0) + p.max(0)) / 2; p = p * (np.array(size) / np.ptp(p, 0))
        if mirror: p[:, 0] *= -1; m["tri"] = m["tri"][:, ::-1]
        p[:, 2] += bottom + size[2] / 2; m["pos"] = p; normals(m); lods.append(level(m, u, "trunks", sky_=sky(m, .12) if t > 100 else .85, more=moss(m, much, seed, foot=(-.02, .12))))
    out[name] = dict(lods=lods)
O = scan("dead_tree_trunk"); log_("log_a", "dead_tree_trunk", [6000, 1500, 380, 110, 36], (4.04, .40, .42), -.06, .62, seed=1)
O = scan("dead_tree_trunk_02"); log_("log_b", "dead_tree_trunk_02", [6500, 1600, 400, 120, 36], (2.64, .58, .52), -.12, .45, seed=2); log_("log_c", "dead_tree_trunk_02", [8000, 2000, 480, 130, 40], (6.19, .86, .84), -.22, .70, True, seed=3)

# ---------------------------------------------------------------- stumps: the scans stand on a mound of earth. It goes down at its rim and grows moss, so that no edge shows on the forest floor
def stump(name, o, tris, height, mirror, much, a, seed):
    lods = []; big = OLD[name]["radius"]
    for t, u in zip(tris, [8, 18, 40, 80, 1e5]):
        m = cell(arrays(fewer(O[o], t)), o); p = turn(m["pos"], a); s = height / p[:, 2].max(); p = p * s
        if mirror: p[:, 0] *= -1; m["tri"] = m["tri"][:, ::-1]
        r = np.hypot(p[:, 0], p[:, 1]); p[:, :2] *= (1 - .22 * step(.5 * big, 1.6 * big, r))[:, None]; p[:, 2] -= .5 * height * step(.8 * big, 1.9 * big, r) ** 1.3; reach = np.hypot(p[:, 0], p[:, 1]).max(); p[:, :2] *= 1.45 * big / reach; r = r * 1.45 * big / reach; m["pos"] = p; normals(m); w = np.maximum(moss(m, much, seed, .6), step(.50 * big, 1.05 * big, r + .3 * big * (fbm(p * 6, 3, seed) - .5))); lods.append(level(m, u, "stumps", sky_=sky(m, .06) if t > 100 else .85, more=w))
    out[name] = dict(lods=lods)
O = scan("tree_stump_01"); stump("stump_a", "tree_stump_01", [5000, 1300, 340, 100, 28], .43, False, .55, .4, 4); stump("stump_c", "tree_stump_01", [6000, 1500, 380, 110, 30], .60, True, .62, 2.1, 5)
O = scan("tree_stump_02"); stump("stump_b", "tree_stump_02", [5000, 1300, 340, 100, 28], .30, False, .55, 1.3, 6)

# ---------------------------------------------------------------- sticks: length as before; the scans are thick branches, so they are made thinner
O = scan("dry_branches_medium_01"); T = "dry_branches_medium_01"
for name, o, length, thin, mirror, much, lift in (("stick_a", "_b", 1.52, .42, False, .0, 0), ("stick_b", "_a", 1.45, .75, False, .25, .0), ("stick_c", "_a", 1.24, .55, True, .1, 0), ("stick_d", "_c", 1.5, .62, False, .45, 0)):
    lods = []
    for t, u in zip([700, 260, 90, 30, 12], [6, 13, 28, 55, 1e5]):
        m = cell(arrays(fewer(O[T + o], t)), T); p = turn(m["pos"], math.pi / 2); p = p - (p.min(0) + p.max(0)) / 2; s = length / np.ptp(p[:, 0])
        # thinner only across: the bends of the branch stay where they are
        x = p[:, 0]; n = 14; e = np.linspace(x.min(), x.max(), n); k = np.clip(np.searchsorted(e, x) - 1, 0, n - 2); mid = np.array([p[k == i][:, 1:].mean(0) if (k == i).any() else (np.nan, np.nan) for i in range(n - 1)]); c = (e[1:] + e[:-1]) / 2; ok = ~np.isnan(mid[:, 0]); axis = np.stack([np.interp(x, c[ok], mid[ok, j]) for j in (0, 1)], 1); p[:, 1:] = axis * (1, .5) + (p[:, 1:] - axis) * thin; p *= s
        if mirror: p[:, 1] *= -1; m["tri"] = m["tri"][:, ::-1]
        p[:, 2] -= p[:, 2].min() + .006; m["pos"] = p; normals(m); lods.append(level(m, u, "stumps", sky_=sky(m, .02) if t > 80 else .85, more=moss(m, much, 8, .5) if much else 0))
    out[name] = dict(lods=lods)

# ---------------------------------------------------------------- moss: one tile, repeated, out of a drawn picture (pipeline/veg/refs.mjs); its height is what its colour tells: hollows are dark
def wide(a, r): return blur(a, r, 2, True)
c = tiled(load(os.path.join(ROOT, "pipeline", "veg", "faces", "moss.jpg"))[..., :3]); c = grade(c, (.088, .098, .026), .8); g = lum(c); H = np.clip(.5 + (wide(g, 5) - wide(g, 60)) * 2.4 + (g - wide(g, 5)) * .8, 0, 1); q = Layer("moss"); q.put(0, 0, c, H, bump(wide(H, 1) * 16, .8), np.clip(.95 - .25 * H, .6, 1), np.clip(.25 + H * 1.25, .25, 1)); q.save()
# ---------------------------------------------------------------- grain: what boulders look like from half a metre, colours around their mean (.5, linear .214)
D = os.path.join(SCANS, "Rock046S", "Rock046S_2K-JPG_%s.jpg"); q = Layer("grain"); c = lin(load(D % "Color")[..., :3]); far = wide(c, 260); c = srgb(np.clip(c / far * .214, 0, 1)); H = load(D % "Displacement")[..., 0]; H = (H - H.min()) / np.ptp(H); q.put(0, 0, c, H, load(D % "NormalDX")[..., :2], np.clip(load(D % "Roughness")[..., 0], .4, 1), np.clip(load(D % "AmbientOcclusion")[..., 0], .2, 1)); q.save()
keep("wood", out)
