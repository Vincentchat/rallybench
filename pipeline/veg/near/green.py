"""Leaves on the ground (scans of single leaves) and ferns (pictures of single fronds, pipeline/veg/fronds), cut out of one picture.  blender -b --python pipeline/veg/near/green.py"""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *
L = Layer("green"); L.base[...] = 0; L.nrm[...] = (.5, .5, .6, .4); PIC = {}                       # name -> x0, y0, x1, y1 in the picture, width / height, mean colour (linear)
def shrink(c, a, h, w): q = area(np.dstack([c * a[..., None], a]), h, w); return q[..., :3] / np.maximum(q[..., 3:], 1e-4), q[..., 3]
def enter(n, x, y, c, a, nxy, rough, thin): h, w = a.shape; L.put(x, y, c, a, nxy, rough, thin); k = a > .6; PIC[n] = (x / SIZE, y / SIZE, (x + w) / SIZE, (y + h) / SIZE, w / h, lin(c[k]).mean(0))

# ---------------------------------------------------------------- fronds: they stand upright in the picture, the stem ends in the middle of the lower edge
FROND = {"bracken_yellow": (0, 0, 1152, 768), "fern_autumn": (1160, 0, 778, 1084), "bracken_gold": (0, 776, 768, 1152), "fern_green": (776, 776, 384, 998)}
# mean colours, near those of the plants that the game has had until now: the autumn stays the same autumn
TONE = {"bracken_yellow": (172, 152, 52), "fern_autumn": (164, 140, 52), "bracken_gold": (170, 134, 52), "fern_green": (138, 135, 50)}
for n, (x, y, w, h) in FROND.items():
    q = load(os.path.join(ROOT, "pipeline", "veg", "fronds", n + ".png")); a = q[..., 3]; r, c = np.where(a.max(1) > .3)[0], np.where(a.max(0) > .3)[0]; q = q[r[0]:r[-1] + 1, c[0]:c[-1] + 1]; H, W = q.shape[:2]; s = min(w / W, h / H); w2, h2 = int(W * s) // 2 * 2, int(H * s); x += (w - w2) // 2
    c, a = shrink(q[..., :3], q[..., 3], h2, w2); c = grade(c, lin(np.array(TONE[n]) / 255.), 1, a > .6); c = spread(c, a); g = lum(c); hp = g - blur(g, 7); nxy = bump(blur(a, 2) * 2.2 + hp * 9, .55); enter(n, x, y, c, a, nxy, np.clip(.62 - hp * .8, .4, .85), np.clip(.34 + (g - g.mean()) * .5, .12, .6)); log(n, (w2, h2))
# ---------------------------------------------------------------- leaves: stem to the left, tip to the right
R3 = [(i / 2, j / 3, (i + 1) / 2, (j + 1) / 3) for j in range(3) for i in range(2)]; CUT = {"LeafSet007": R3, "LeafSet008": R3, "LeafSet015": [(0, 0, .335, .475), (.335, 0, .635, .475), (.64, 0, 1, .475), (.2, .48, .8, 1)]}; k = 0
for s, boxes in CUT.items():
    D = os.path.join(SCANS, s, s + "_2K-JPG_%s.jpg"); C, A, N, G = load(D % "Color")[..., :3], load(D % "Opacity")[..., 0], load(D % "NormalDX")[..., :2], load(D % "Roughness")[..., 0]
    for x0, y0, x1, y1 in boxes:
        q = np.s_[int(y0 * 2048):int(y1 * 2048), int(x0 * 2048):int(x1 * 2048)]; c, a, m, g = C[q], np.where(A[q] > .12, A[q], 0), N[q], G[q]; r, t = np.where((a > .5).sum(1) > 3)[0], np.where((a > .5).sum(0) > 3)[0]; q = np.s_[r[0]:r[-1] + 1, t[0]:t[-1] + 1]; c, a, m, g = c[q], a[q], m[q], g[q]
        if s == "LeafSet015": c, a, m, g = (np.rot90(z, -1).copy() for z in (c, a, m, g)); m = np.dstack([1 - m[..., 1], m[..., 0]])
        H, W = a.shape; f = min(244 / W, 110 / H); w, h = int(W * f), int(H * f); m, g = area(m, h, w), area(g, h, w); c, a = shrink(c, a, h, w); c = spread(c, a); u = lum(c); enter(f"leaf{k}", 1536 + k % 2 * 256 + 6, 1088 + k // 2 * 120 + 5, c, a, m, np.clip(g, .3, .9), np.clip(.30 + (u - blur(u, 5)) * 1.2, .08, .5)); k += 1
L.base[..., :3] = spread(L.base[..., :3], L.base[..., 3]); L.save(); log({n: (round(p[4], 2), np.round(srgb(p[5]) * 255).astype(int).tolist()) for n, p in PIC.items()}); LEAF = [n for n in PIC if n.startswith("leaf")]

# ---------------------------------------------------------------- shapes
R = np.random.default_rng(77); out = {}; NEUTRAL = .737
def tinted(f): return srgb(np.clip(np.asarray(f) * .5, 0, 1))                                         # factor on the picture -> sRGB with .5 (linear) = as it is
def grid(P, uv, nu, nv):
    """Points (nv + 1, nu + 1, 3) to triangles that look along the cross product of u and v."""
    i = np.arange((nu + 1) * (nv + 1)).reshape(nv + 1, nu + 1); a, b, c, d = i[:-1, :-1].ravel(), i[:-1, 1:].ravel(), i[1:, :-1].ravel(), i[1:, 1:].ravel(); return dict(pos=P.reshape(-1, 3), uv=uv.reshape(-1, 2), tri=np.concatenate([np.stack([a, b, d], 1), np.stack([a, d, c], 1)]).astype(np.int32))
def join(M):
    o, n = {k: np.concatenate([m[k] for m in M]) for k in M[0] if k != "tri"}, 0; T = []
    for m in M: T.append(m["tri"] + n); n += len(m["pos"])
    o["tri"] = np.concatenate(T); return o
def ready(M, until, rough=.5): m = join(M); return level(m, until, "green", "card", m["sky"], m["more"], m["tint"], rough, m["flex"])

def leaf(pic, length, nu, nv, curl, at=(0, 0, 0), turn=0, tilt=(0, 0), tint=(1, 1, 1), back=False):
    """A leaf that lies on the ground, tip along +y. curl = how far its ends, its sides and its corners stand up, in lengths."""
    x0, y0, x1, y1, aspect, _ = PIC[pic]; u, v = np.meshgrid(np.linspace(0, 1, nu + 1), np.linspace(0, 1, nv + 1)); X, Y = (v - .5) / aspect * (-1 if back else 1), u - .5; Z = curl[0] * (Y * 2) ** 2 + curl[1] * (X * 2 * aspect) ** 2 + curl[2] * 4 * X * Y * aspect; p = np.stack([X, Y, Z], -1) * length; p[..., 2] -= p[..., 2].min()
    if nu == 1: p[..., 2] = p[..., 2].mean()
    p[..., 2] += p[..., 0] * tilt[0] + p[..., 1] * tilt[1]; c, s = math.cos(turn), math.sin(turn); p = np.stack([p[..., 0] * c - p[..., 1] * s + at[0], p[..., 0] * s + p[..., 1] * c + at[1], p[..., 2] + at[2]], -1); m = grid(p, np.stack([x0 + (x1 - x0) * u, y0 + (y1 - y0) * v], -1), nu, nv)
    normals(m); m["tri"] = m["tri"] if m["nrm"][:, 2].mean() > 0 else m["tri"][:, ::-1]; normals(m); n = len(m["pos"]); return {**m, "sky": np.full(n, .96), "more": np.full(n, 1.), "tint": np.broadcast_to(tinted(tint), (n, 3)), "flex": np.zeros(n)}
def nearest(rgb):
    """The leaf whose colour comes nearest, and the factor that takes it most of the way."""
    t = lin(np.array(rgb) / 255.); e = lambda c: c / c.sum(); d = [np.abs(e(PIC[n][5]) - e(t)).sum() + .12 * abs(math.log(lum(PIC[n][5]) / lum(t))) + .1 * R.random() for n in LEAF]; n = LEAF[int(np.argmin(d))]; return n, np.clip((t / PIC[n][5]) ** .6, .35, 1.7)
import json; MEAN = json.load(open(os.path.join(HERE, "old_colours.json")))                          # mean colours of the shapes until now (sRGB): the autumn stays the same autumn
for n in [q for q in OLD if q.startswith("leaf_")]:
    v = OLD[n]; litter = n[-1].isdigit(); pic, f = nearest(MEAN[n]); a = PIC[pic][4]; length = math.sqrt(v["size"][0] * v["size"][1] * a) * 1.12; curl = (R.uniform(.02, .10), R.uniform(.02, .12), R.uniform(-.08, .08)); back = "back" in n; f = f * ((1.02, 1.05, 1.15) if back else 1); q = dict(length=length, curl=curl, tint=f, back=back)
    rough = .27 if litter else .40; lods = [ready([leaf(pic, nu=6, nv=4, **q)], v["lods"][0]["until"], rough)]
    if litter: lods += [ready([leaf(pic, nu=2, nv=2, **q)], 14, rough), ready([leaf(pic, nu=1, nv=1, **q)], v["lods"][1]["until"], rough)]
    else: lods += [ready([leaf(pic, nu=2, nv=2, **q)], 14, rough), ready([leaf(pic, nu=1, nv=1, **q)], 1e5, rough)]
    out[n] = dict(lods=lods)
OFTEN = np.array([3, 3, 3, 3, 3, 3, 1.4, 1.4, 2, 2.6, 2.6, 3, .5, .7, .4, .25])                    # mostly yellow, some brown, few red
for n, many in (("leaves_a", 46), ("leaves_b", 22), ("leaves_c", 10), ("leaves_d", 32)):
    v = OLD[n]; lo, size = np.array(v["lo"]), np.array(v["size"]); want = lin(np.array(MEAN[n]) / 255.); Q = []
    for i in range(many):
        r, a = v["radius"] * math.sqrt(R.random()) ** 1.15, R.uniform(0, 2 * math.pi); at = np.clip((r * math.cos(a), r * math.sin(a)), lo[:2] + .02, lo[:2] + size[:2] - .02); pic = LEAF[int(R.choice(16, p=OFTEN / OFTEN.sum()))]; Q.append(dict(pic=pic, length=R.uniform(.045, .078) * (1.5 if pic == "leaf15" else 1), at=(*at, .001 + .004 * (i % 5)), turn=R.uniform(0, 6.283), tilt=tuple(R.normal(0, .10, 2)), curl=(R.uniform(.02, .13), R.uniform(.02, .16), R.uniform(-.1, .1)), back=R.random() < .4, tint=np.full(3, R.uniform(.75, 1.15))))
    mean = np.mean([PIC[q["pic"]][5] * q["tint"] for q in Q], 0); g = (want / mean) ** .7; log(n, "tint", np.round(g, 2))
    for q in Q: q["tint"] = q["tint"] * g
    few = lambda k, big: [{**q, "length": q["length"] * big} for q in Q[::k]]; out[n] = dict(lods=[ready([leaf(nu=4, nv=2, **q) for q in Q], 6, .42), ready([leaf(nu=2, nv=1, **q) for q in Q], 13, .42), ready([leaf(nu=1, nv=1, **q) for q in Q], 24, .42), ready([leaf(nu=1, nv=1, **q) for q in few(3, 1.6)], 45, .42), ready([leaf(nu=1, nv=1, **q) for q in few(5, 2.0)], 1e5, .42)])

def frond(pic, az, e0, e1, length, segs, across, fold=.25, droop=.12, roll=0, flip=False, tint=1, foot=(0, 0, 0), bend=1.4, dark=.35, base=0, wave=0, seed=0):
    """A frond that rises at the angle e0 and ends at e1 (radians above the horizon); fold = its sides stand up like a shallow V, droop = their tips hang."""
    x0, y0, x1, y1, aspect, _ = PIC[pic]; t = np.linspace(0, 1, segs + 1); f = np.linspace(0, 1, 41); e = e0 + (e1 - e0) * f ** bend; d = np.stack([np.cos(e) * math.cos(az), np.cos(e) * math.sin(az), np.sin(e)], 1); way = np.concatenate([[[0, 0, 0]], np.cumsum((d[1:] + d[:-1]) / 2, 0) / 40]) * length
    P = np.stack([np.interp(t, f, way[:, k]) for k in range(3)], 1) + foot; et = e0 + (e1 - e0) * t ** bend; D = np.stack([np.cos(et) * math.cos(az), np.cos(et) * math.sin(az), np.sin(et)], 1); S = np.broadcast_to([-math.sin(az), math.cos(az), 0], D.shape); U = np.cross(D, S); S, U = S * math.cos(roll) + U * math.sin(roll), U * math.cos(roll) - S * math.sin(roll); a = np.linspace(-1, 1, across + 1); w = length * aspect / 2; q = np.abs(a)
    lift = math.sin(fold) * q - droop * q ** 2 * 1.6; up = lift[None, :] + (wave * np.sin(t * 9 + seed)[:, None] * a[None, :] * .5); p = P[:, None] + S[:, None] * (a * math.cos(fold))[None, :, None] * w + U[:, None] * up[..., None] * w; u = (1 - a if flip else 1 + a) / 2; uv = np.stack(np.broadcast_arrays(x0 + (x1 - x0) * u[None, :], y0 + (y1 - y0) * (1 - t)[:, None]), -1); m = grid(p, uv, across, segs)
    normals(m); s = (m["nrm"] * np.repeat(U, across + 1, 0)).sum(1).mean(); m["tri"] = m["tri"] if s > 0 else m["tri"][:, ::-1]; normals(m); T = np.repeat(t, across + 1); g = base + (1 - base) * T; return {**m, "sky": np.clip(dark + (1 - dark) * step(0, .75, g), 0, 1) * .97, "more": np.ones(len(T)), "tint": np.broadcast_to(tinted(np.broadcast_to(tint, 3)), (len(T), 3)), "flex": np.clip(g, 0, 1)}
def stem(foot, top, wide, tint):
    """Bare stem of the bracken: two narrow strips that cross."""
    x0, y0, x1, y1, _, _ = PIC["bracken_gold"]; M = []
    for s in ((1, 0, 0), (0, 1, 0)): t = np.linspace(0, 1, 3)[:, None, None]; a = np.array([-.5, .5])[None, :, None]; p = np.array(foot) + (np.array(top) - foot) * t ** (1, 1, .9) + np.array(s) * a * wide; m = grid(p, np.stack(np.broadcast_arrays((x0 + x1) / 2 + a[..., 0] * .0045, y1 - .012 - .03 * t[..., 0]), -1), 1, 2); normals(m); n = 6; M.append({**m, "sky": np.repeat([.45, .6, .75], 2), "more": np.full(n, .3), "tint": np.broadcast_to(tinted(np.broadcast_to(tint, 3)), (n, 3)), "flex": np.repeat([0, .2, .45], 2)})
    return M
def plant(name, build, rough=.66):
    """build(level) gives the parts; the plant is brought to the height and the reach of the old one, and its mean colour to the old mean."""
    v = OLD[name]; M = [build(k) for k in range(5)]; m = join(M[0]); r, h = np.hypot(m["pos"][:, 0], m["pos"][:, 1]).max(), m["pos"][:, 2].max(); s = np.array([v["radius"] / r, v["radius"] / r, v["height"] / h]); A = np.cross(m["pos"][m["tri"][:, 1]] - m["pos"][m["tri"][:, 0]], m["pos"][m["tri"][:, 2]] - m["pos"][m["tri"][:, 0]]); A = np.linalg.norm(A, axis=1); names = list(PIC); mid = m["uv"][m["tri"]].mean(1); c = np.zeros(3); W = 0
    for n in FROND: q = PIC[n]; k = (mid[:, 0] > q[0]) & (mid[:, 0] < q[2]) & (mid[:, 1] > q[1]) & (mid[:, 1] < q[3]); c += (q[5] * lin(m["tint"][m["tri"][k, 0]]) * 2 * A[k, None]).sum(0); W += A[k].sum()
    f = np.clip(lin(np.array(MEAN[name]) / 255.) / (c / W), .78, 1.3); log(name, "scale", np.round(s, 2), "tint", np.round(f, 2)); lods = []
    for k, u in enumerate([7, 14, 30, 62, 1e5]):
        q = join(M[k]); q["pos"] = q["pos"] * s; q["tint"] = srgb(lin(q["tint"]) * f); normals(q); q["nrm"] = unit(q["nrm"] + [0, 0, .25]); lods.append(level(q, u, "green", "card", q["sky"], q["more"], q["tint"], rough, q["flex"]))
    out[name] = dict(lods=lods)
DETAIL = [(9, 4), (5, 2), (3, 2), (2, 1), (1, 1)]
def fern(name, many, e0, e1, long, green, seed):
    r = np.random.default_rng(seed); F = []
    for i in range(many): inner = r.random() < .3; az = i * 2.39996 + r.normal(0, .22); F.append(dict(pic="fern_green" if r.random() < green + .25 * inner else "fern_autumn", az=az, e0=min(e0 + r.normal(0, .10) + .2 * inner, 1.5), e1=e1 + r.normal(0, .22) + .5 * inner, length=long * r.uniform(.68, 1.08) * (.8 if inner else 1), fold=r.uniform(.12, .38), droop=r.uniform(.05, .22), roll=r.normal(0, .22), flip=r.random() < .5, tint=np.array([1, 1, 1]) * r.uniform(.78, 1.18) * (1 + r.normal(0, .06, 3)), foot=(.025 * math.cos(az), .025 * math.sin(az), 0), bend=r.uniform(1.1, 1.7), wave=r.uniform(0, .2), seed=i))
    # some lie broken at the ground, as in every October
    for q in F[:2]: q.update(pic="fern_autumn", e0=.35, e1=-.25, tint=q["tint"] * (.7, .6, .55))
    plant(name, lambda k: [frond(segs=DETAIL[k][0], across=DETAIL[k][1], **q) for q in F])
fern("fern_a", 13, 1.22, -.30, .92, .45, 1); fern("fern_b", 11, .80, -.25, .66, .30, 2); fern("fern_c", 15, 1.10, -.42, 1.0, .5, 3); fern("fern_d", 8, 1.25, .10, .52, .2, 4)
def bracken(name, many, gold, high, seed):
    r = np.random.default_rng(seed); F = []
    for i in range(many):
        az = i * 2.6 + r.normal(0, .3); foot = np.array([r.normal(0, .07), r.normal(0, .07), 0]); pic = "bracken_gold" if r.random() < gold else "bracken_yellow"; h = high * r.uniform(.62, 1.0); top = foot + (.10 * h * math.cos(az), .10 * h * math.sin(az), h); tint = np.array([1, 1, 1]) * r.uniform(.8, 1.15) * (1 + r.normal(0, .07, 3))
        F.append((dict(pic=pic, az=az, e0=r.uniform(.55, .95), e1=r.uniform(-.55, -.1), length=r.uniform(.80, 1.02) if pic == "bracken_gold" else r.uniform(.56, .72), fold=r.uniform(.02, .2), droop=r.uniform(.10, .26), roll=r.normal(0, .2), flip=r.random() < .5, tint=tint, foot=top, bend=1.2, dark=.62, base=.5, wave=r.uniform(0, .25), seed=i), (foot, top, tint)))
        if r.random() < .55: F.append(({**F[-1][0], "az": az + r.uniform(1.6, 2.4) * (1 if r.random() < .5 else -1), "length": F[-1][0]["length"] * .62, "foot": foot + (top - foot) * .8, "e0": .4}, None))
    plant(name, lambda k: [frond(segs=DETAIL[k][0], across=DETAIL[k][1], **q) for q, _ in F] + [m for _, s in F if s and k < 3 for m in stem(s[0], s[1], .010, s[2])])
bracken("bracken_a", 4, .75, .46, 11); bracken("bracken_b", 4, .30, .56, 12); bracken("bracken_c", 6, .5, .54, 14); keep("green", out)
