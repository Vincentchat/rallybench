"""Boulders and small stones out of the scan rock_moss_set_02 (seven rocks). Every one keeps the box of the old model: it stops a car in the same place.  blender -b --python pipeline/veg/near/rocks.py"""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *
CELL = {11: (0, 0, 1024), 13: (1024, 0, 1024), 7: (0, 1024, 1024), 12: (1024, 1024, 512), 8: (1536, 1024, 512), 9: (1024, 1536, 512), 10: (1536, 1536, 512)}
# rock (the ones that need the least stretching for the old box), more quarter turns, moss on top, triangles of the five levels and where they end (m)
BOULDER = {"boulder_a": (11, 2, .30, [900, 320, 120, 48, 16]), "boulder_b": (8, 0, .62, [1500, 480, 170, 60, 18]), "boulder_c": (7, 0, .52, [2400, 700, 240, 80, 22]), "boulder_d": (13, 0, .42, [3000, 900, 300, 90, 24]), "boulder_e": (11, 0, .56, [3600, 1100, 360, 110, 28])}; UNTIL = [10, 24, 55, 130, 1e5]
STONE = {"stone_a": (9, 0, .25), "stone_b": (10, 0, .0), "stone_c": (12, 0, .34), "stone_d": (8, 0, .0)}; SMALL = ([260, 90, 40, 18, 10], [6, 13, 28, 55, 1e5])

O = {int(k[-2:]): o for k, o in scan("rock_moss_set_02").items()}; D = os.path.join(SCANS, "rock_moss_set_02", "textures", "rock_moss_set_02_%s_4k.jpg"); diff, nor, rough = (load(D % k)[..., :3] for k in ("diff", "nor_gl", "rough")); W = diff.shape[0]; L = Layer("rocks"); CORNER = {}
for k, (x, y, n) in CELL.items():
    uv = arrays(O[k])["uv"]; cx, cy = int(uv[:, 0].min() * 3 + .02), int(uv[:, 1].min() * 3 + .02); CORNER[k] = (cx, cy); a, b, w = round(cx * W / 3), round(cy * W / 3), W // 3; cut = lambda q: area(q[b:b + w, a:a + w], n, n)
    c = lin(cut(diff)); g = lum(c)[..., None]; c = grade(srgb(np.clip(c * ((g + .012) / (g.mean() + .012)) ** -.38, 0, 1)), (.135, .129, .112), .85); h, hollow = cavity(c, n // 40); g = cut(nor); L.put(x, y, c, h, np.dstack([g[..., 0], 1 - g[..., 1]]), np.clip(cut(rough)[..., 0], .45, 1), hollow)
L.save()

def fit(k, turns, tris, box):
    """Rock k with so many triangles in the box [lo, size], turned by quarters."""
    m = arrays(fewer(O[k], tris)); p = m["pos"] - (m["pos"].min(0) + m["pos"].max(0)) / 2
    for _ in range(turns): p = np.stack([-p[:, 1], p[:, 0], p[:, 2]], 1)
    lo, size = map(np.array, box); s = size / (p.max(0) - p.min(0)); m["pos"] = p * s + lo + size / 2; (cx, cy), (x, y, n) = CORNER[k], CELL[k]; m["uv"] = (np.array([x, y]) + (m["uv"] * 3 - (cx, cy)) * n) / SIZE; return normals(m)
def moss(m, much, seed):
    if much <= 0: return np.zeros(len(m["pos"]), np.float32)
    z = m["pos"][:, 2]; up = m["nrm"][:, 2] + .55 * (fbm(m["pos"] * 5 / max(z.max(), .1) * .5, 4, seed) - .5) * 2; foot = 1 - step(0, .35 * z.max(), z); return np.clip(step(1.05 - much, 1.45 - much, up) + foot * much * .7, 0, 1)
out = {}
for n, (k, q, much, tris) in BOULDER.items():
    v = OLD[n]; best = min(range(2), key=lambda t: abs(math.log((v["size"][0] / v["size"][1]) / ((lambda d: d[t] / d[1 - t])(np.ptp(arrays(O[k])["pos"], 0)))))); lods = []
    for i, t in enumerate(tris): m = fit(k, best + q, t, (v["lo"], v["size"])); lods.append(level(m, UNTIL[i], "rocks", sky_=sky(m) if t > 60 else .9, more=moss(m, much, k)))
    out[n] = dict(lods=lods); log(n, "rock", k, "turned" if best else "")
for n, (k, q, much) in STONE.items():
    v = OLD[n]; lods = []; best = min(range(2), key=lambda t: abs(math.log((v["size"][0] / v["size"][1]) / ((lambda d: d[t] / d[1 - t])(np.ptp(arrays(O[k])["pos"], 0))))))
    for t, u in zip(*SMALL): m = fit(k, best, t, (v["lo"], v["size"])); lods.append(level(m, u, "rocks", sky_=sky(m, near=.03) if t > 60 else .85, more=moss(m, much, k)))
    out[n] = dict(lods=lods)
keep("rocks", out)
