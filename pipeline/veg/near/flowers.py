"""Flowers of the summer meadow that we build ourselves: buttercup, oxeye daisy, cow parsley and the heads of white clover, out of pictures of single parts (pipeline/veg/fronds, briefs.json; docs/nature.md 8c).
Called by meadow.py: job own = shapes, own:pictures = their picture, a quarter of the layer "petals". Every plant is drawn up once (stems, heads, leaves) and then built in five steps of distance: fewer triangles, thicker stems, fewer and larger heads."""
from common import *
EDGE = 1024; TAU = 2 * math.pi
# part -> place in the picture (x, y, width); how its colour is set: a factor, or its mean (linear); roughness; light that comes through
PART = {
    "parsley": (8, 8, 392, .95, .7, .30), "daisy": (424, 8, 312, .92, .6, .26), "buttercup": (760, 8, 250, (.80, .60, .030), .38, .26),
    "parsley_leaf": (8, 392, 372, (.150, .195, .050), .62, .42), "buttercup_leaf": (404, 392, 324, (.140, .185, .046), .6, .40), "clover": (752, 392, 260, 1.0, .75, .24),
    "daisy_leaf": (752, 664, 106, (.115, .160, .044), .55, .34),
}
STEM = (900, 664, 40, 330); CACHE = {}
# middles of the small clusters in the picture of the cow parsley: right, down, in widths and heights of the picture
CLUSTER = [(.221, .209), (.474, .132), (.737, .211), (.142, .445), (.505, .364), (.856, .440), (.147, .718), (.379, .606), (.849, .702), (.377, .863), (.628, .852)]

def part(n):
    if n not in CACHE:
        q = load(os.path.join(ROOT, "pipeline", "veg", "fronds", n + ".png")); a = q[..., 3]; r, c = np.where(a.max(1) > .3)[0], np.where(a.max(0) > .3)[0]; CACHE[n] = q[r[0]:r[-1] + 1, c[0]:c[-1] + 1]
    return CACHE[n]
def box(n):
    """Place of a part in the layer (x0, y0, x1, y1) and its width / height."""
    if n == "stem": x, y, w, h = STEM; return x / SIZE, y / SIZE, (x + w) / SIZE, (y + h) / SIZE, w / h
    H, W = part(n).shape[:2]; x, y, w = PART[n][:3]; h = round(w * H / W); return x / SIZE, y / SIZE, (x + w) / SIZE, (y + h) / SIZE, w / h
def pictures():
    B, N = np.zeros((EDGE, EDGE, 4), np.float32), np.zeros((EDGE, EDGE, 4), np.float32); N[...] = (.5, .5, .72, .3)
    for n, (x, y, w, tone, rough, thin) in PART.items():
        q = part(n); H, W = q.shape[:2]; h = round(w * H / W); q = area(np.dstack([q[..., :3] * q[..., 3:], q[..., 3]]), h, w); c, a = q[..., :3] / np.maximum(q[..., 3:], 1e-4), q[..., 3]
        c = grade(c, tone, 1, a > .6) if isinstance(tone, tuple) else srgb(lin(np.clip(c, 0, 1)) * tone); c = spread(c, a); g = lum(c); hp = g - blur(g, 5)
        B[y:y + h, x:x + w] = np.dstack([c, a]); N[y:y + h, x:x + w] = np.dstack([bump(blur(a, 2) * 1.6 + hp * 6, .5), np.clip(rough - hp * .6, .3, .9), np.clip(thin + (g - g[a > .6].mean()) * .3, .08, .55)]); log(n, (w, h))
    x, y, w, h = STEM; u = np.linspace(-1, 1, w); streak = noise(np.stack([np.repeat(u[None], h, 0).ravel() * 7, np.repeat(np.arange(h)[:, None], w, 1).ravel() / 60, np.zeros(w * h)], 1), 5).reshape(h, w); c = np.array([.165, .205, .060]) * (.82 + .36 * streak[..., None]); B[y:y + h, x:x + w] = np.dstack([srgb(c), np.ones((h, w))]); N[y:y + h, x:x + w] = np.dstack([.5 + np.broadcast_to(u * .3, (h, w)), np.full((h, w), .5), np.full((h, w), .6), np.full((h, w), .2)])
    B[..., :3] = spread(B[..., :3], B[..., 3])
    for k, a in (("base", B), ("nrm", N)): np.round(np.clip(a, 0, 1) * 255).astype(np.uint8).tofile(os.path.join(WORK, f"meadow_own_{k}.rgba"))

# ---------------------------------------------------------------- pieces: dict(pos, uv, tri)
def join(M):
    n, T = 0, []
    for m in M: T.append(m["tri"] + n); n += len(m["pos"])
    return dict(pos=np.concatenate([m["pos"] for m in M]).astype(np.float32), uv=np.concatenate([m["uv"] for m in M]).astype(np.float32), tri=np.concatenate(T).astype(np.int32), nrm=np.zeros((n, 3), np.float32))
def sheet(P, uv):
    """Rows of points (v, u, 3) to triangles."""
    h, w = P.shape[:2]; i = np.arange(h * w).reshape(h, w); a, b, c, d = i[:-1, :-1].ravel(), i[:-1, 1:].ravel(), i[1:, :-1].ravel(), i[1:, 1:].ravel(); return dict(pos=P.reshape(-1, 3), uv=np.asarray(uv).reshape(-1, 2), tri=np.concatenate([np.stack([a, b, d], 1), np.stack([a, d, c], 1)]))
def frame(n): n = unit(np.asarray(n, float)); a = np.array([1., 0, 0]) if abs(n[0]) < .8 else np.array([0, 1., 0]); x = unit(np.cross(a, n)); return x, np.cross(n, x), n
def curve(a, b, sag, n):
    """From a to b, rising steeply first (sag > 0) and leaning over later."""
    t = np.linspace(0, 1, n + 1)[:, None]; a, b = np.asarray(a, float), np.asarray(b, float); m = (a + b) / 2 + np.array([-(b - a)[0], -(b - a)[1], 0]) * sag; return a * (1 - t) ** 2 + 2 * m * t * (1 - t) + b * t * t
def stem(P, w0, w1, k, turn):
    """Step 0: three sides; after that a ribbon that gets wider with the distance, so that it does not flicker."""
    x0, y0, x1, y1, _ = box("stem"); n = len(P); t = np.linspace(0, 1, n); r = (w0 + (w1 - w0) * t) / 2; least = (0, .0032, .0052, .0085, .013)[k] / 2; r = np.maximum(r, least); vv = y1 + (y0 - y1) * t
    if k == 0: A = turn + np.arange(4) * TAU / 3; Q = np.stack([P + np.stack([np.cos(a) * r, np.sin(a) * r, 0 * r], 1) for a in A], 1); u = np.linspace(x0, x1, 4)
    else: Q = np.stack([P + np.stack([math.cos(turn) * r * s, math.sin(turn) * r * s, 0 * r], 1) for s in (-1, 1)], 1); u = np.array([x0, x1])
    return sheet(Q, np.stack(np.broadcast_arrays(u[None], vv[:, None]), -1))
def disc(pic, at, normal, radius, rings, seg, spin):
    """A head seen from above, laid over a dish: rings = (radius, height) from the middle outwards, in radii of the head."""
    x0, y0, x1, y1, _ = box(pic); X, Y, Z = frame(normal); cx, cy, hx, hy = (x0 + x1) / 2, (y0 + y1) / 2, (x1 - x0) / 2, (y1 - y0) / 2; out = 1 / math.cos(math.pi / seg); a = np.arange(seg) * TAU / seg; pos, uv, tri = [np.asarray(at) + Z * rings[0][1] * radius], [(cx, cy)], []
    for j, (r, z) in enumerate(rings[1:]):
        q = r * out; b = a + spin; pos += list(np.asarray(at) + (np.cos(b)[:, None] * X + np.sin(b)[:, None] * Y) * q * radius + Z * z * radius); g = a + math.pi / seg if seg == 4 else a; uv += [(np.clip(cx + math.cos(t) * q * hx, x0, x1), np.clip(cy - math.sin(t) * q * hy, y0, y1)) for t in g]
        for i in range(seg):
            m = (i + 1) % seg; p, s = 1 + j * seg + i, 1 + j * seg + m
            if j == 0: tri.append((0, p, s))
            else: o, e = p - seg, s - seg; tri += [(o, p, s), (o, s, e)]
    return dict(pos=np.array(pos), uv=np.array(uv), tri=np.array(tri))
def card(pic, foot, X, Y, w, h, cut=(0, 0, 1, 1)):
    """An upright (or any) rectangle: foot = middle of its lower edge."""
    x0, y0, x1, y1, _ = box(pic); u0, v0, u1, v1 = x0 + (x1 - x0) * cut[0], y0 + (y1 - y0) * cut[1], x0 + (x1 - x0) * cut[2], y0 + (y1 - y0) * cut[3]; f, X, Y = np.asarray(foot, float), np.asarray(X, float), np.asarray(Y, float); return sheet(np.stack([np.stack([f - X * w / 2 + Y * h, f + X * w / 2 + Y * h]), np.stack([f - X * w / 2, f + X * w / 2])]), [[(u0, v0), (u1, v0)], [(u0, v1), (u1, v1)]])
def leaf(pic, foot, az, e0, e1, length, segs, across, fold=.3, roll=0):
    """A leaf that rises at the angle e0 and ends at e1 (radians above the horizon)."""
    x0, y0, x1, y1, aspect = box(pic); t = np.linspace(0, 1, segs + 1); f = np.linspace(0, 1, 25); e = e0 + (e1 - e0) * f; d = np.stack([np.cos(e) * math.cos(az), np.cos(e) * math.sin(az), np.sin(e)], 1); way = np.concatenate([[[0, 0, 0]], np.cumsum((d[1:] + d[:-1]) / 2, 0) / 24]) * length; P = np.stack([np.interp(t, f, way[:, k]) for k in range(3)], 1) + foot; D = np.stack([np.interp(t, f, d[:, k]) for k in range(3)], 1)
    S = np.broadcast_to([-math.sin(az), math.cos(az), 0], D.shape); U = np.cross(D, S); S = S * math.cos(roll) + U * math.sin(roll); a = np.linspace(-1, 1, across + 1); w = length * aspect / 2; Q = P[:, None] + S[:, None] * a[None, :, None] * w + U[:, None] * (np.abs(a) * math.sin(fold) * (across > 1))[None, :, None] * w; return sheet(Q, np.stack(np.broadcast_arrays((x0 + (x1 - x0) * (a + 1) / 2)[None], (y1 + (y0 - y1) * t)[:, None]), -1))

# ---------------------------------------------------------------- the four plants. big = how much larger the heads of a step are, some = how many of them are left
BIG, SOME = (1, 1.05, 1.18, 1.45, 1.8), (1, 1, 1, .7, .5)
def tilted(R, most): a, b = R.uniform(0, TAU), R.uniform(.1, most); return np.array([math.cos(a) * math.sin(b), math.sin(a) * math.sin(b), math.cos(b)])
def lean(n, k):
    """Far away one looks along the meadow: heads that lie flat would be seen as a line, so they stand up a little more."""
    return unit(np.asarray(n) * np.array([1, 1, (1, 1, .85, .6, .5)[k]]))
def few(l, k): return l[:max(1, round(len(l) * SOME[k]))]

def daisy(seed, many):
    R = np.random.default_rng(seed); S = []
    for i in range(many): a, r = R.uniform(0, TAU), .11 * math.sqrt(R.random()); foot = np.array([math.cos(a) * r, math.sin(a) * r, 0]); high = R.uniform(.30, .50); out = R.uniform(.03, .12); b = a + R.normal(0, .6); S.append(dict(foot=foot, top=foot + (math.cos(b) * out, math.sin(b) * out, high), n=tilted(R, .75), r=R.uniform(.0215, .027), spin=R.uniform(0, TAU), turn=R.uniform(0, TAU), cup=R.uniform(-.14, .10)))
    L = [dict(foot=(math.cos(a) * .03, math.sin(a) * .03, .0), az=a + R.normal(0, .3), e0=R.uniform(.7, 1.2), e1=R.uniform(-.2, .4), length=R.uniform(.09, .15)) for a in np.arange(9) * TAU / 9 + R.normal(0, .3, 9)]; small = [(i, R.uniform(.25, .6), R.uniform(0, TAU), R.uniform(.035, .055)) for i in range(many)]
    def step(k):
        M = []
        for s in few(S, k):
            P = curve(s["foot"], s["top"], .35, (5, 3, 2, 1, 1)[k]); M.append(stem(P, .0026, .0018, k, s["turn"])); r = s["r"] * BIG[k]; n = lean(s["n"], k); c = s["cup"]
            M.append(disc("daisy", s["top"], n, r, *(([(0, .13), (.30, .08), (.66, .03 + c * .5), (1, c)], 9), ([(0, .12), (.34, .06), (1, c)], 6), ([(0, .12), (1, c)], 5), ([(0, .10), (1, 0)], 4), ([(0, .10), (1, 0)], 4))[k], s["spin"]))
        for l in L[:(9, 7, 4, 2, 0)[k]]: M.append(leaf("daisy_leaf", segs=(3, 2, 1, 1, 1)[k], across=(2, 1, 1, 1, 1)[k], **l))
        if k < 2:
            for i, t, a, q in small: s = S[i]; P = curve(s["foot"], s["top"], .35, 20); M.append(leaf("daisy_leaf", P[int(t * 20)], a, .9, .5, q, 1, 1))
        return join(M)
    return [step(k) for k in range(5)]

def buttercup(seed, stems):
    R = np.random.default_rng(seed); S, F, L = [], [], []
    for i in range(stems):
        a = i * TAU / stems + R.normal(0, .5); foot = np.array([math.cos(a) * .02, math.sin(a) * .02, 0]); high = R.uniform(.30, .42); knee = foot + (math.cos(a) * R.uniform(.03, .09), math.sin(a) * R.uniform(.03, .09), high); S.append((curve(foot, knee, .3, 8), .0032, .0022, R.uniform(0, TAU))); L.append(dict(pic="buttercup_leaf", foot=knee, az=a + R.uniform(-1, 1), e0=.8, e1=.2, length=R.uniform(.045, .07)))
        for j in range(int(R.integers(2, 4))): b = a + (j - 1) * 1.7 + R.normal(0, .4); up = R.uniform(.10, .22); out = R.uniform(.03, .09); top = knee + (math.cos(b) * out, math.sin(b) * out, up); S.append((curve(knee, top, .3, 4), .0019, .0014, R.uniform(0, TAU))); F.append(dict(at=top, n=unit(np.array([math.cos(b) * .35, math.sin(b) * .35, 1.]) + R.normal(0, .15, 3)), r=R.uniform(.0115, .0145), spin=R.uniform(0, TAU), cup=R.uniform(.35, .75)))
    F = [F[i] for i in R.permutation(len(F))]
    for a in np.arange(6) * TAU / 6 + R.normal(0, .35, 6): q = R.uniform(.05, .13); foot = np.array([math.cos(a) * q * .8, math.sin(a) * q * .8, q]); S.append((curve((0, 0, 0), foot, .3, 4), .0020, .0016, a)); L.append(dict(pic="buttercup_leaf", foot=foot, az=a, e0=.45, e1=-.25, length=R.uniform(.07, .115)))
    L = L[stems:] + L[:stems]
    def step(k):
        M = [stem(P[::(1, 2, 4, 8, 8)[k]] if len(P) > 5 else P[::(1, 2, 4, 4, 4)[k]], a, b, k, t) for P, a, b, t in (S if k < 3 else S[:-6])]
        for f in few(F, k): c = f["cup"]; M.append(disc("buttercup", f["at"], lean(f["n"], k), f["r"] * BIG[k] * (1, 1.05, 1.1, 1.15, 1.2)[k], *(([(0, .06), (.42, .10 + c * .25), (1, c)], 10), ([(0, 0), (1, c)], 6), ([(0, 0), (1, c)], 5), ([(0, 0), (1, .6)], 4), ([(0, 0), (1, .6)], 4))[k], f["spin"]))
        for l in L[:(99, 99, 5, 3, 0)[k]]: M.append(leaf(segs=(2, 1, 1, 1, 1)[k], across=(2, 2, 1, 1, 1)[k], **l))
        return join(M)
    return [step(k) for k in range(5)]

def parsley(seed, branches):
    R = np.random.default_rng(seed); high = R.uniform(.80, .98); a = R.uniform(0, TAU); main = curve((0, 0, 0), (math.cos(a) * .05, math.sin(a) * .05, high), .3, 10); S, U, L = [(main, .0065, .0030, R.uniform(0, TAU))], [], []
    def umbel(at, n, r): U.append(dict(at=np.asarray(at), n=unit(np.asarray(n, float)), r=r, spin=R.uniform(0, TAU), w=R.uniform(.9, 1.1, len(CLUSTER))))
    umbel(main[-1], (0, 0, 1), R.uniform(.042, .052))
    for i in range(branches): b = a + 1 + i * 2.4 + R.normal(0, .3); p = main[int(R.integers(5, 8))]; out = R.uniform(.09, .17); top = p + (math.cos(b) * out, math.sin(b) * out, max(.10, high * R.uniform(.80, .99) - p[2])); S.append((curve(p, top, .35, 5), .0034, .0022, R.uniform(0, TAU))); umbel(top, (math.cos(b) * .3, math.sin(b) * .3, 1), R.uniform(.030, .044)); L.append(dict(foot=p, az=b + .5, e0=.7, e1=-.1, length=R.uniform(.10, .15)))
    for i in range(6): b = i * TAU / 6 + R.normal(0, .35); L.insert(0, dict(foot=(0, 0, .02 + .05 * (i % 3)), az=b, e0=R.uniform(.75, 1.15), e1=R.uniform(-.3, .3), length=R.uniform(.26, .38)))
    def step(k):
        M = [stem(P[::(1, 2, 5, 10, 10)[k]] if len(P) > 7 else P[::(1, 5, 5, 5, 5)[k]], w0, w1, k, t) for P, w0, w1, t in S]
        for q in U:
            r = q["r"] * (1, 1, 1.08, 1.2, 1.35)[k]; X, Y, Z = frame(q["n"]); c, s = math.cos(q["spin"]), math.sin(q["spin"]); X, Y = X * c + Y * s, Y * c - X * s
            if k == 0:                                                                                   # every small cluster by itself on its own ray: one card from above, one upright
                foot = q["at"]; rise = .95 * r
                for (u, v), w in zip(CLUSTER, q["w"]):
                    x, y = (u - .5) * 2, (.5 - v) * 2 * .92; rho2 = x * x + y * y; at = foot + (X * x + Y * y) * r + Z * rise * w * (1.12 - .28 * rho2); n = unit(Z + (X * x + Y * y) * .55); A, B, C = frame(n); size = r * .27 * w; cut = (u - .125, v - .137, u + .125, v + .137); M.append(card("parsley", at - B * size, A, B, 2 * size, 2 * size, cut)); T = unit(np.cross(n, X * y - Y * x + 1e-6)); M.append(card("parsley", at - C * size * .55, T, C, 2 * size, size, (u - .125, v - .137, u + .125, v)))
                    M.append(ray(foot, at - C * size * .3, .0013))
            else:                                                                                        # the whole umbel over a funnel (its rays) and, near, a low dome
                M.append(disc("parsley", q["at"], Z, r, [(0, 0), (1, .85)], (0, 7, 5, 4, 4)[k], q["spin"]))
                if k == 1: M.append(disc("parsley", q["at"], Z, r, [(0, 1.1), (1, .84)], 6, q["spin"]))
        for l in L[:(99, 99, 5, 3, 2)[k]]: M.append(leaf("parsley_leaf", segs=(3, 2, 1, 1, 1)[k], across=(2, 2, 1, 1, 1)[k], **l))
        return join(M)
    return [step(k) for k in range(5)]
def ray(a, b, w):
    x0, y0, x1, y1, _ = box("stem"); d = unit(np.asarray(b) - a); s = unit(np.cross(d, (.3, .2, 1.))) * w / 2; return sheet(np.stack([np.stack([b - s, b + s]), np.stack([a - s, a + s])]), [[(x0, y0), (x1, y0)], [(x0, y1), (x1, y1)]])

def heads(seed, many):
    R = np.random.default_rng(seed); S = []; x0, y0, x1, y1, aspect = box("clover")
    for i in range(many): a, r = R.uniform(0, TAU), .15 * math.sqrt(R.random()); foot = np.array([math.cos(a) * r, math.sin(a) * r, 0]); S.append(dict(foot=foot, top=foot + (*R.normal(0, .018, 2), R.uniform(.09, .18)), r=R.uniform(.0095, .0125), turn=R.uniform(0, TAU)))
    def step(k):
        M = []
        for s in few(S, k):
            r = s["r"] * BIG[k]; h = 2 * r / aspect; M.append(stem(curve(s["foot"], s["top"], .3, (3, 1, 1, 1, 1)[k]), .0020, .0016, k, s["turn"])); n = (3, 2, 2, 2, 2)[k]
            for j in range(n): t = s["turn"] + j * math.pi / n; M.append(card("clover", s["top"] - (0, 0, h * .1), (math.cos(t), math.sin(t), 0), (0, 0, 1), 2 * r, h * .76, (0, 0, 1, .76)))     # without the faded brown ones at the bottom
            if k < 3: M.append(card("clover", s["top"] + (0, -r * .72, h * .36), (1, 0, 0), (0, 1, 0), 1.44 * r, 1.44 * r, (.14, .02, .86, .50)))
        return join(M)
    return [step(k) for k in range(5)]
OWN = {"buttercup": dict(a=(11, 3), b=(12, 2), c=(13, 4)), "daisy": dict(a=(21, 6), b=(22, 4), c=(23, 9)), "parsley": dict(a=(31, 2), b=(32, 3), c=(33, 1)), "heads": dict(a=(41, 6), b=(42, 9))}
def shapes(): return {(plant, v): globals()[plant](*args) for plant, V in OWN.items() for v, args in V.items()}
