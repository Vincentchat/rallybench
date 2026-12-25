"""The logs of the stacks: bark that runs round them without a seam, and five grown shapes that the game stretches to the length and thickness of every old log, and bends, flattens and turns a little more for each one (src/render/timber.ts).
    blender -b --python pipeline/veg/near/timber.py
Space of a log: x = 0 .. 1 from end to end, y and z in radii. Bark: u = once round, v = 0 .. 1 along (the game repeats it, so that it keeps its shape); cuts: 0 .. 1, middle = pith (pictures: wood.py, layer stumps). `more` > 0 on a cut = the small one of a branch."""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *
BOX = ([-.04, -1.6, -1.6], [1.08, 3.2, 3.2])                                # the same for all shapes: LOG_LO and LOG_SIZE in timber.wgsl
K = .032                                                                    # radius of a usual log / its length: what is round on the log is K times as long along x

# ---------------------------------------------------------------- bark: the scan of a thick pine, once round a log, so its plates get as small as on a thin trunk. Light plates, dark cracks
D = os.path.join(SCANS, "pine_bark", "pine_bark_%s_2k.jpg"); pic = lambda k: area(load(D % k), SIZE, SIZE)
H = pic("displacement")[..., 0]; H = H - blur(H, 220, 2, True); H = np.clip(.5 + H / (np.percentile(H, 98) - np.percentile(H, 2)) * .9, 0, 1); ao = np.clip(pic("ao")[..., 0] / .95, .1, 1)
c = lin(pic("diffuse")[..., :3]); g = lum(c); top = np.percentile(g, 95); c = c * (np.minimum(g, top + (g - top) * .15) / np.maximum(g, 1e-4))[..., None]; g = lum(c)[..., None]      # the white resin would show that the picture repeats
WARM = np.array([1.30, .96, .62]); c = (g + (c - g) * .55) * .45 + g * WARM * .55; c *= (.46 + .66 * step(.15, .75, H))[..., None] * (.6 + .4 * ao)[..., None]; c *= np.array([.116, .080, .050]) / c.reshape(-1, 3).mean(0)
q = pic("nor_gl"); N = np.clip((np.dstack([q[..., 0], 1 - q[..., 1]]) - .5) * .85 + .5, 0, 1); rough = np.clip(.82 + (pic("rough")[..., 0] - .707) * 2.2 + (.5 - H) * .25, .55, 1)
print("@@ bark mean", np.round(c.reshape(-1, 3).mean(0), 3), "rough", round(float(rough.mean()), 2), "ao", round(float(ao.mean()), 2), flush=True)
L = Layer("bark"); L.put(0, 0, srgb(c), H, N, rough, ao); L.save()

# ---------------------------------------------------------------- the logs. branches: place along it, angle, radius, how far the stub stands out (radii of the log)
SHAPES = dict(
    timber_a=dict(seed=1, flare=.00, lumps=1.0, branches=((.31, .6, .21, .13), (.33, 3.4, .17, .08), (.78, 2.1, .19, .16))),
    timber_b=dict(seed=2, flare=.07, lumps=.8, branches=((.55, 1.4, .24, .10), (.57, 4.6, .18, .14))),
    timber_c=dict(seed=3, flare=.00, lumps=1.5, branches=((.18, 5.2, .20, .18), (.47, 2.7, .25, .09), (.71, .3, .18, .12))),
    timber_d=dict(seed=4, flare=.05, lumps=1.2, branches=((.40, 3.9, .22, .12), (.86, 1.0, .17, .15))),
    timber_e=dict(seed=5, flare=.00, lumps=.9, branches=((.12, 2.4, .18, .10), (.52, 5.7, .20, .17), (.54, 3.1, .23, .07))))
def body(s, a, x):
    """How far the bark is from the axis: swellings and hollows, thicker where branches grew, wider at the root. Calmer at the cuts, so that neighbours do not grow into each other where one sees it."""
    p = np.stack([np.cos(a) * .85, np.sin(a) * .85, x * 8 + s["seed"] * 11.], 1); calm = .45 + .55 * step(.02, .16, np.minimum(x, 1 - x)); r = .955 + calm * s["lumps"] * (.24 * (fbm(p, 2, s["seed"]) - .5) + .15 * (fbm(p * (2.7, 2.7, 2.3), 2, s["seed"] + 4) - .5)) + s["flare"] * np.exp(-x / .06) * (.7 + .6 * noise(p * (2.2, 2.2, .1), s["seed"] + 7))
    for X, A, w, _ in s["branches"]: dx, da = (x - X) / K, (a - A + math.pi) % (2 * math.pi) - math.pi; r = r + .045 * np.exp(-(dx / 1.4) ** 2) + .12 * np.exp(-((dx / 1.5) ** 2 + da ** 2) / (w * 2) ** 2)
    return r
def saw(s, e, y_, z_): t = np.random.default_rng(s["seed"] * 7 + e).uniform(-.0055, .0055, 2); return e + t[0] * y_ + t[1] * z_
def outward(V, t, side): f = np.cross(V[t[:, 1]] - V[t[:, 0]], V[t[:, 2]] - V[t[:, 0]]); return np.where(((f * side).sum(1) > 0)[:, None], t, t[:, ::-1]).astype(np.int32)
def strip(k, close, at=0):
    """Triangles between two rows of corners, k quads."""
    a = np.arange(k); b = (a + 1) % k if close else a + 1; w = k if close else k + 1; return np.concatenate([np.stack([a, a + w, b], 1), np.stack([b, a + w, b + w], 1)]) + at
def one(s, k, X, fine):
    """k corners round it, rings at X, two cuts; fine: torn edge of the bark, stubs of branches. A list of (mesh, layer, more)."""
    n = len(X); rnd = np.random.default_rng(s["seed"] + 90); X = np.asarray(X, float); an = np.tile(np.arange(k + 1) / k * 2 * math.pi, n); x_ = np.repeat(X, k + 1)
    if fine:                                                                                                                # no straight rings and lines: every corner a little out of its row
        gap = np.minimum(np.diff(X, prepend=-1), np.diff(X, append=2)); j = rnd.uniform(-.28, .28, (n, k + 1)) * gap[:, None]; j[[0, 1, -2, -1]] = 0; j[:, k] = j[:, 0]; t = rnd.uniform(-.2, .2, (n, k + 1)) * 2 * math.pi / k; t[:, 0] = t[:, k] = 0; t[[0, 1, -2, -1]] = 0; x_ = x_ + j.ravel(); an = an + t.ravel()
    R = body(s, an % (2 * math.pi), x_); P = np.stack([x_, np.cos(an) * R, np.sin(an) * R], 1); near = np.clip(1 - np.minimum(x_, 1 - x_) / .06, 0, 1); P[:, 0] += near * np.where(x_ < .5, saw(s, 0, P[:, 1], P[:, 2]), saw(s, 1, P[:, 1], P[:, 2]) - 1); parts = []
    rims = [np.arange(k), (n - 1) * (k + 1) + np.arange(k)]; plane = [P[r].copy() for r in rims]
    if fine:                                                                                                                # the saw tears the bark back from the wood
        for e in (0, 1): a = an[:k]; torn = .0048 * np.clip(noise(np.stack([np.cos(a) * 3.4, np.sin(a) * 3.4, np.full(k, s["seed"] * 3. + e)], 1), 31) * 1.9 - .55, .06, 1); row = (n - 1) * e * (k + 1); P[row:row + k + 1, 0] += np.append(torn, torn[0]) * (1 if e == 0 else -1)
    t = np.concatenate([strip(k, False, i * (k + 1)) for i in range(n - 1)]); out_ = P[t].mean(1) * (0, 1, 1); parts.append((normals(dict(pos=P, uv=np.stack([an / 2 / math.pi, np.clip(x_, 0, 1)], 1), tri=outward(P, t, out_))), "bark", 0))
    for e in (0, 1):
        a = np.arange(k) / k * 2 * math.pi; turn = np.stack([np.cos(a), np.sin(a)], 1); m = turn * (1, 1 if e else -1); face = np.array([1. if e else -1., 0, 0]); rim = plane[e]
        mid = np.array([[rim[:, 0].mean(), 0, 0]]); inner = rim.copy()
        if fine: inner[:, 1:] *= .925; inner[:, 0] = saw(s, e, inner[:, 1], inner[:, 2]); mid[0, 0] = saw(s, e, 0, 0)
        V = [inner, mid]; uv = [.5 + m * (.437 if fine else .47), [[.5, .5]]]; nrm = [np.tile(face, (k + 1, 1))]; t = [np.stack([np.arange(k), (np.arange(k) + 1) % k, np.full(k, k)], 1)]
        if fine: V.append(P[rims[e]]); uv.append(.5 + m * .478); nrm.append(unit(np.concatenate([np.full((k, 1), face[0]), turn * K * 1.1], 1))); q = strip(k, True); t.append(np.where(q >= k, q + 1, q))
        V = np.concatenate(V); t = np.concatenate(t); parts.append((dict(pos=V, nrm=np.concatenate(nrm), uv=np.concatenate(uv), tri=outward(V, t, face)), "stumps", 0))
    for X0, A, w, high in s["branches"] if fine else ():
        m = 6; b = np.arange(m) / m * 2 * math.pi; R0 = float(body(s, np.array([A]), np.array([X0]))[0]); u, v = np.array([math.cos(A), math.sin(A)]), np.array([-math.sin(A), math.cos(A)]); wob = 1 + rnd.uniform(-.14, .14, m)
        def ring(r, h, lean): o = np.outer(np.sin(b) * r * wob, v) + u * (R0 + h); return np.column_stack([X0 + (np.cos(b) * r * wob * 1.15 + lean) * K, o])
        lo, hi = ring(w * 1.12, -.12, 0), ring(w * .86, high, high * .6); V = np.concatenate([lo, hi]); mid = np.array([X0, *(u * R0)]); t = strip(m, True); ang = np.clip((A + np.sin(b) * w) / 2 / math.pi, 0, 1)
        parts.append((normals(dict(pos=V, uv=np.stack([np.tile(ang, 2), np.clip(V[:, 0], 0, 1)], 1), tri=outward(V, t, V[t].mean(1) - mid))), "bark", 0))
        C = hi.copy(); up = np.array([0, *u]); t = np.array([[0, i, i + 1] for i in range(1, m - 1)]); parts.append((dict(pos=C, nrm=np.tile(up, (m, 1)), uv=.5 + .455 * np.stack([np.cos(b), np.sin(b)], 1), tri=outward(C, t, up)), "stumps", 1))
    return parts
def join(parts):
    """One level out of bark, cuts and stubs: the layer tells them apart."""
    q = [level(m, 0, l, more=f) for m, l, f in parts]; n = np.cumsum([0] + [len(m["pos"]) for m in q]); o = {k: np.concatenate([m[k] for m in q]) for k in ("pos", "nrm", "uv", "sky", "more", "tint", "rough", "flex")}; return dict(q[0], **o, layer=np.concatenate([np.full(len(m["pos"]), m["layer"]) for m in q]), tri=np.concatenate([m["tri"] + a for m, a in zip(q, n)]))
RINGS = [0, .009, .04, .085, .135, .19, .245, .30, .345, .40, .455, .51, .56, .615, .67, .725, .78, .835, .89, .95, .991, 1]; out = {}
for name, s in SHAPES.items():
    lods = [dict(join(one(s, k, X, fine)), until=u) for k, X, u, fine in ((20, RINGS, 9, True), (12, [0, .06, .18, .32, .46, .60, .74, .88, 1], 22, False), (8, [0, .3, .7, 1], 55, False), (6, [0, 1], 1e5, False))]
    out[name] = dict(lods=lods, height=1, radius=1, half=1, box=BOX); every = np.concatenate([l["pos"] for l in lods]); assert (every >= BOX[0]).all() and (every <= np.add(BOX[0], BOX[1])).all(), (name, every.min(0), every.max(0))
keep("timber", out)
