"""What the scripts in this folder share: pictures, noise, meshes with levels of detail, how much sky a point sees. Runs in Blender's Python (numpy, no scipy, no Pillow)."""
import bpy, json, math, os, pickle, struct, sys, time
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(os.path.dirname(os.path.dirname(HERE))); SCANS = os.path.join(ROOT, "build", "scans"); WORK = os.path.join(ROOT, "build", "near"); ASSETS = os.path.join(ROOT, "public", "assets"); os.makedirs(WORK, exist_ok=True)
SIZE = 2048; LAYERS = ["rocks", "posts", "trunks", "stumps", "green", "moss", "grain", "bark"]; T0 = time.time()
def log(*a): print("@@", f"{time.time() - T0:5.1f}", *a, flush=True)
def old(file):
    """Header of a pack of the game: the shapes that are replaced."""
    b = open(os.path.join(ASSETS, file), "rb").read(); return json.loads(b[8:8 + struct.unpack("<I", b[4:8])[0]])["meta"]["variants"]
OLD = {**old("veg/veg.pack"), **old("stage/litter.pack")}

# ---------------------------------------------------------------- pictures: float arrays (h, w, 4), first row on top, values as in the file
def load(path):
    im = bpy.data.images.load(path, check_existing=False); im.colorspace_settings.name = "Non-Color"; im.alpha_mode = "CHANNEL_PACKED"; w, h = im.size; a = np.empty(w * h * 4, np.float32); im.pixels.foreach_get(a); bpy.data.images.remove(im); return a.reshape(h, w, 4)[::-1].copy()
def lin(c): return np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)
def srgb(c): c = np.clip(c, 0, 1); return np.where(c <= .0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - .055)
def lum(c): return c[..., 0] * .2126 + c[..., 1] * .7152 + c[..., 2] * .0722
def area(a, h, w):
    """Resize by the mean over the area of each new pixel."""
    for ax, n in ((0, h), (1, w)):
        m = a.shape[ax]
        if m == n: continue
        a = np.moveaxis(a, ax, 0); c = np.concatenate([np.zeros_like(a[:1], np.float64), np.cumsum(a, 0, dtype=np.float64)]); x = np.linspace(0, m, n + 1); i = np.minimum(x.astype(int), m - 1); f = (x - i).reshape(-1, *[1] * (a.ndim - 1)); C = c[i] + a[i] * f; a = np.moveaxis((np.diff(C, axis=0) * (n / m)).astype(np.float32), 0, ax)
    return a
def blur(a, r, times=2, wrap=False):
    """Box blur, several times."""
    r = int(r)
    if r < 1: return a
    for _ in range(times):
        for ax in (0, 1):
            b = np.moveaxis(a, ax, 0); b = np.pad(b, [(r + 1, r)] + [(0, 0)] * (b.ndim - 1), mode="wrap" if wrap else "edge"); c = np.cumsum(b, 0, dtype=np.float64); a = np.moveaxis(((c[2 * r + 1:] - c[:-2 * r - 1]) / (2 * r + 1)).astype(np.float32), 0, ax)
    return a
def bump(h, strength):
    """Height (in pixels) to a normal map as the game wants it: red to the right, green DOWN the picture."""
    x, y = -np.gradient(h, axis=1) * strength, -np.gradient(h, axis=0) * strength; l = 1 / np.sqrt(x * x + y * y + 1); return np.stack([x * l, y * l], -1) * .5 + .5
def spread(rgb, a, levels=11):
    """Fills what is transparent with the colours of the nearest edge, so that the smaller pictures have no dark rims."""
    w = np.clip(a, 0, 1)[..., None]; P = [(rgb * w, w)]
    for _ in range(levels):
        c, q = P[-1]
        if min(q.shape[:2]) < 2: break
        c, q = (x[:x.shape[0] // 2 * 2, :x.shape[1] // 2 * 2] for x in (c, q)); P.append(tuple((x[::2, ::2] + x[1::2, ::2] + x[::2, 1::2] + x[1::2, 1::2]) / 4 for x in (c, q)))
    out = P[-1][0] / np.maximum(P[-1][1], 1e-5)
    for c, q in P[-2::-1]:
        up = np.repeat(np.repeat(out, 2, 0), 2, 1); up = np.pad(up, [(0, q.shape[0] - up.shape[0]), (0, q.shape[1] - up.shape[1]), (0, 0)], mode="edge"); out = c + up * (1 - np.clip(q, 0, 1))
    return out
class Layer:
    """One layer of the two arrays: base = sRGB colour and height (scans) or cover (leaves), nrm = normal (x, y), roughness, and hollows (scans) or how much light comes through (leaves)."""
    def __init__(s, name): s.name = name; s.base = np.zeros((SIZE, SIZE, 4), np.float32); s.nrm = np.zeros((SIZE, SIZE, 4), np.float32); s.nrm[...] = (.5, .5, .8, 1); s.base[..., :3] = .4
    def put(s, x, y, rgb, a, nxy, rough, last): h, w = a.shape; s.base[y:y + h, x:x + w] = np.dstack([rgb, a]); s.nrm[y:y + h, x:x + w] = np.dstack([nxy, rough, last])
    def save(s):
        for k in ("base", "nrm"): np.round(np.clip(getattr(s, k), 0, 1) * 255).astype(np.uint8).tofile(os.path.join(WORK, f"{s.name}_{k}.rgba"))
        log("layer", s.name)
def grade(rgb, target, k=1.0, where=None):
    """Brings the mean colour (linear) to the target, k = how far."""
    c = lin(rgb); m = c[where].mean(0) if where is not None else c.reshape(-1, 3).mean(0); log("mean", np.round(m, 3), "->", target); return srgb(c * (np.asarray(target) / np.maximum(m, 1e-4)) ** k)
def tiled(a, k=.14):
    """The picture (square, h, w, c) so that it can be repeated: its edges fade over into the opposite ones. The result is smaller by the width of the seam, brought back to SIZE."""
    n = a.shape[0]; m = int(n * k); w = np.linspace(0, 1, m, dtype=np.float32); w = w * w * (3 - 2 * w)
    for ax in (0, 1): a = np.moveaxis(a, ax, 0); q = w.reshape(-1, *[1] * (a.ndim - 1)); a = np.concatenate([a[:m] * q + a[-m:] * (1 - q), a[m:-m]]); a = np.moveaxis(a, 0, ax)
    s = a.shape[0]; x = (np.arange(SIZE) + .5) * s / SIZE - .5; i = np.floor(x).astype(int); f = (x - i).astype(np.float32)
    for ax in (0, 1): a = np.moveaxis(a, ax, 0); q = f.reshape(-1, *[1] * (a.ndim - 1)); a = np.moveaxis(a[i % s] * (1 - q) + a[(i + 1) % s] * q, 0, ax)
    return a
def cavity(rgb, r, much=1.6):
    """Height and hollows as the colour tells them: what is darker than its surroundings lies deeper."""
    g = lum(rgb); d = g - blur(g, r); return np.clip(.5 + d * much, 0, 1), np.clip(.93 + d * 2.2, .45, 1)

# ---------------------------------------------------------------- noise in space, 0 .. 1
def _h(i, j, k, seed):
    u = lambda n: np.uint32(n & 0xffffffff)
    with np.errstate(over="ignore"): x = i.astype(np.uint32) * u(374761393) + j.astype(np.uint32) * u(668265263) + k.astype(np.uint32) * u(2246822519) + u(seed * 974711 + 12345); x = (x ^ (x >> u(13))) * u(1274126177); x = (x ^ (x >> u(16))) * u(2654435761); return ((x ^ (x >> u(15))) & u(0xffffff)).astype(np.float32) / 0xffffff
def noise(p, seed=0):
    f = np.floor(p); i = f.astype(np.int64); t = (p - f).astype(np.float32); t = t * t * (3 - 2 * t); o = 0
    for a in (0, 1):
        for b in (0, 1):
            for c in (0, 1): o = o + _h(i[:, 0] + a, i[:, 1] + b, i[:, 2] + c, seed) * (t[:, 0] if a else 1 - t[:, 0]) * (t[:, 1] if b else 1 - t[:, 1]) * (t[:, 2] if c else 1 - t[:, 2])
    return o
def fbm(p, octaves=4, seed=0):
    s, w, n = 0, .5, 0
    for k in range(octaves): s = s + noise(p * 2 ** k + k * 17.3, seed + k) * w; n += w; w *= .5
    return s / n
def cells(p, seed=0):
    """Distance to the nearest and the second nearest point of a random lattice, and a number of the nearest one."""
    f = np.floor(p).astype(np.int64); best = np.full((len(p), 2), 9., np.float32); who = np.zeros(len(p), np.float32)
    for a in (-1, 0, 1):
        for b in (-1, 0, 1):
            for c in (-1, 0, 1):
                i, j, k = f[:, 0] + a, f[:, 1] + b, f[:, 2] + c; q = np.stack([i + _h(i, j, k, seed), j + _h(i, j, k, seed + 1), k + _h(i, j, k, seed + 2)], 1); d = np.sqrt(((q - p) ** 2).sum(1)).astype(np.float32); n = d < best[:, 0]; best[:, 1] = np.where(n, best[:, 0], np.minimum(best[:, 1], d)); who = np.where(n, _h(i, j, k, seed + 3), who); best[:, 0] = np.where(n, d, best[:, 0])
    return best[:, 0], best[:, 1], who
def step(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)

# ---------------------------------------------------------------- meshes
def clear(): bpy.ops.wm.read_factory_settings(use_empty=True)
def scan(name): clear(); bpy.ops.import_scene.gltf(filepath=os.path.join(SCANS, name, name + ".gltf"), merge_vertices=True); return {o.name: o for o in bpy.data.objects if o.type == "MESH"}
def unit(v): return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-12)
def arrays(o):
    """Triangles of an object, with a vertex of its own for every pair of place and uv: pos, nrm, uv (v down), tri."""
    e = o.evaluated_get(bpy.context.evaluated_depsgraph_get()); m = e.to_mesh(); m.calc_loop_triangles(); L, V, T = len(m.loops), len(m.vertices), len(m.loop_triangles)
    vi = np.empty(L, np.int32); m.loops.foreach_get("vertex_index", vi); co = np.empty(V * 3, np.float32); m.vertices.foreach_get("co", co); n = np.empty(V * 3, np.float32); m.vertex_normals.foreach_get("vector", n); uv = np.empty(L * 2, np.float32); m.uv_layers.active.data.foreach_get("uv", uv); t = np.empty(T * 3, np.int32); m.loop_triangles.foreach_get("loops", t); W = np.array(o.matrix_world); e.to_mesh_clear()
    co = co.reshape(-1, 3) @ W[:3, :3].T + W[:3, 3]; n = n.reshape(-1, 3) @ np.linalg.inv(W[:3, :3]); uv = uv.reshape(-1, 2); q = np.round(uv * 16384).astype(np.int64) + 1024; key = (vi.astype(np.int64) << 32) + (q[:, 0] << 16) + q[:, 1]; _, first, inv = np.unique(key, return_index=True, return_inverse=True); uv = uv[first]
    return dict(pos=co[vi[first]], nrm=unit(n[vi[first]]), uv=np.stack([uv[:, 0], 1 - uv[:, 1]], 1), tri=inv.reshape(-1)[t].reshape(-1, 3).astype(np.int32))
def fewer(o, tris):
    """The object with about so many triangles."""
    n = sum(len(p.vertices) - 2 for p in o.data.polygons); q = o.copy(); q.data = o.data.copy(); bpy.context.collection.objects.link(q)
    if tris < n: d = q.modifiers.new("d", "DECIMATE"); d.ratio = tris / n; d.use_collapse_triangulate = True
    bpy.context.view_layer.update(); return q
def normals(m):
    """Smooth normals of the triangles as they are now; vertices at the same place share one."""
    p = m["pos"]; t = m["tri"]; f = np.cross(p[t[:, 1]] - p[t[:, 0]], p[t[:, 2]] - p[t[:, 0]]); _, who = np.unique(np.round(p * 20000).astype(np.int64), axis=0, return_inverse=True); who = who.reshape(-1); n = np.zeros((who.max() + 1, 3))
    for k in range(3): np.add.at(n, who[t[:, k]], f)
    m["nrm"] = unit(n[who]).astype(np.float32); return m
_k = np.arange(44) + .5; DIRS = np.stack([np.sqrt(_k / 44) * np.cos(_k * 2.39996), np.sqrt(_k / 44) * np.sin(_k * 2.39996), np.sqrt(1 - _k / 44)], 1)
def sky(m, near=.16, reach=1.2, tree=None):
    """Share of the open directions of every vertex: the thing itself stands in the way, and the ground (z = 0) with its grass up to `near` metres."""
    P, N = m["pos"], m["nrm"]; tree = tree or BVHTree.FromPolygons(P.tolist(), m["tri"].tolist()); a = np.where(np.abs(N[:, 2:]) < .9, [[0, 0, 1.]], [[1., 0, 0]]); X = unit(np.cross(a, N)); Y = np.cross(N, X); o = np.ones(len(P), np.float32)
    for i in range(len(P)):
        D = DIRS[:, :1] * X[i] + DIRS[:, 1:2] * Y[i] + DIRS[:, 2:] * N[i]; p = Vector(P[i] + N[i] * .004); z = max(float(P[i][2]), 0); s = 0
        for d in D: s += 0 if (d[2] < -.02 and z / -d[2] < near) or tree.ray_cast(p, Vector(d), reach)[0] is not None else 1
        o[i] = s / len(D)
    return o
def level(m, until, layer, mat="scan", sky_=1, more=0, tint=(.737, .737, .737), rough=.5, flex=0):
    """One level of a shape, ready for the pack. more: moss (scans) or light that comes through (leaves), 0 .. 1; tint: sRGB, .737 = as in the picture; rough: .5 = as in the picture."""
    n = len(m["pos"]); f = lambda a, k=0: np.broadcast_to(np.asarray(a, np.float32), (n, k) if k else (n,)).copy(); return dict(until=until, mat=mat, layer=LAYERS.index(layer), pos=m["pos"].astype(np.float32), nrm=m["nrm"].astype(np.float32), uv=m["uv"].astype(np.float32), tri=m["tri"], sky=f(sky_), more=f(more), tint=f(tint, 3), rough=f(rough), flex=f(flex))
def keep(name, shapes):
    with open(os.path.join(WORK, name + ".pickle"), "wb") as f: pickle.dump(shapes, f)
    log(name, {k: [len(l["tri"]) for l in v["lods"]] for k, v in shapes.items()})
