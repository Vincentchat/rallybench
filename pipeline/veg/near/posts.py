"""The nine granite stones at the edge of the road: split blocks with bitten edges, drill marks, lichen and moss. A fine model of half a million points, baked onto a light one, with pictures of weathered granite projected onto its sides.
    blender -b --python pipeline/veg/near/posts.py -- 0 1 2        these stones; without numbers: put the finished ones together"""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *
# half width, half thickness, height above the ground: exactly the sizes that pipeline/builder/props.mjs gives them, so the renderer finds the right one by height / half width
SIZES = [(.17103, .11580, .68135), (.13849, .13219, .69834), (.17129, .12677, .68140), (.14920, .13336, .77011), (.17140, .13154, .64239), (.14964, .12653, .68039), (.15617, .13239, .65755), (.15377, .12648, .76124), (.16222, .12979, .63207)]; DEEP = .25
FACES = np.array([[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0]], float)

def planes(k):
    """The cuts that make the block: every side is hewn in a few flat pieces, the edges and the head are chipped. A chip is a cut that opens again above and below its middle: normal, distance, height of the middle, how fast it opens."""
    r = np.random.default_rng(500 + k); w, t, H = SIZES[k]; half = np.array([w, w, t, t]); C = []
    def cut(n, p, z=0, opens=0): n = unit(np.asarray(n, float)); C.append((n, n @ p, z, opens))
    for f, h in zip(FACES, half):
        side = np.cross(f, [0, 0, 1])
        for _ in range(5): cut(f + side * r.normal(0, .07) + [0, 0, r.normal(.02, .022)], f * h * r.uniform(.95, 1.0) + side * r.uniform(-.6, .6) * w + [0, 0, r.uniform(.1, H)])
        for _ in range(3): z = r.uniform(.05, H); cut(f + side * r.normal(0, .30), f * h + side * r.uniform(-.5, .5) * h - f * r.uniform(.004, .014), z, r.uniform(.12, .35))
    for sx in (1, -1):                                                                             # upright edges
        for sy in (1, -1):
            q = lambda: (lambda s: np.array([sx * s, sy * (1 - s), 0]))(r.uniform(.25, .75)); edge = np.array([sx * w, sy * t, 0]); n = q(); cut(n + [0, 0, r.normal(0, .012)], edge - unit(n) * r.uniform(.010, .020) + [0, 0, H / 2])
            for _ in range(7): n = q(); cut(n, edge - unit(n) * r.uniform(.016, .046), r.uniform(-.05, H * 1.02), r.uniform(.25, .9))
    cut([*r.normal(0, .10, 2), 1], [0, 0, H * .985])
    for f, h in zip(FACES, half):                                                                  # edges of the head
        side = np.cross(f, [0, 0, 1])
        for _ in range(5): n = unit(f * r.uniform(.35, 1) + side * r.normal(0, .5) + [0, 0, r.uniform(.5, 1.1)]); cut(n, f * h + side * r.uniform(-.9, .9) * h + [0, 0, H] - n * r.uniform(.006, .040))
    for _ in range(3): a = r.uniform(0, 6.283); cut([math.cos(a) * .3, math.sin(a) * .3, 1], [math.cos(a) * w * .6, math.sin(a) * t * .6, H - r.uniform(.0, .02)])
    for _ in range(4): a = r.uniform(0, 6.283); cut([math.cos(a) * .35, math.sin(a) * .35, -1], [math.cos(a) * w * .5, math.sin(a) * t * .5, r.uniform(.0, .03) - DEEP])         # the foot: broken off, seen when a car knocks the stone over
    for f, h in zip(FACES, half):
        side = np.cross(f, [0, 0, 1])
        for _ in range(4): n = unit(f * r.uniform(.35, 1) + side * r.normal(0, .5) - [0, 0, r.uniform(.5, 1.1)]); cut(n, f * h + side * r.uniform(-.9, .9) * h - [0, 0, DEEP] - n * r.uniform(.008, .055))
    return C
def points(k, nu, nv):
    """The block as one closed skin: from the middle of the foot to its edge, up the sides, and over the head to the middle. nv rows, and an eighth more for the foot."""
    w, t, H = SIZES[k]; side = int(nv * .82); a = np.arange(nu) / nu * 2 * math.pi; e = 1 / (np.abs(np.cos(a)) ** 14 + np.abs(np.sin(a)) ** 14) ** (1 / 14); X, Y = np.cos(a) * e * w * 1.08, np.sin(a) * e * t * 1.08; foot = nv // 8; low = -DEEP * 1.06; z = np.concatenate([np.full(foot, low), np.linspace(low, H * 1.02, side), np.full(nv - side, H * 1.02)]); s = np.concatenate([np.linspace(0, 1, foot + 1)[:-1], np.ones(side), np.linspace(1, 0, nv - side + 1)[1:]])
    return np.stack([np.outer(s, X), np.outer(s, Y), np.repeat(z[:, None], nu, 1)], -1).reshape(-1, 3)
def shape(k, P):
    """Every point goes towards the axis until it lies behind all cuts; where two cuts meet, a hundred winters have made the edge round."""
    H = SIZES[k][2]; c = np.stack([np.zeros(len(P)), np.zeros(len(P)), np.clip(P[:, 2], .10 - DEEP, H - .16)], 1); d = P - c; s = np.ones(len(P))
    for n, q, z, opens in planes(k): b = d @ n; f = np.where(b > 1e-6, np.maximum(q + opens * np.abs(P[:, 2] - z) - c @ n, .02) / np.maximum(b, 1e-6), 9); s = s + np.maximum(f, .05) ** -18.
    return c + d * (s ** (-1 / 18))[:, None], unit(d)
def rough(k, p, out, fine):
    """Bites out of the edges, the grain of the break, and the marks of the drill that split the block. Metres outwards."""
    w, t, H = SIZES[k]; q = p + k * 3.1; h = .012 * (fbm(q * 6, 3, 1) - .5) + .008 * (fbm(q * 21, 3, 2) - .5); r = np.random.default_rng(700 + k)
    for _ in range(int(r.integers(4, 8))): b = np.array([w * (1 if r.random() < .5 else -1), t * (1 if r.random() < .5 else -1), r.uniform(.08, H * .98)]); R, deep = r.uniform(.045, .085), r.uniform(.010, .024); d = np.linalg.norm((p - b) * (1, 1, .8) + .02 * (noise(q * 26, 31) - .5)[:, None], axis=1) / R; h -= deep * np.sqrt(np.clip(1 - d * d, 0, 1))
    n = int(r.integers(0, 3)); f = 1 if r.random() < .5 else -1; on = out[:, 1] * f > .55; g = np.zeros(len(p))
    for x in np.linspace(-.6, .6, n + 1) * w if n else []: g = np.maximum(g, np.sqrt(np.maximum(.0125 ** 2 - (p[:, 0] - x - .006 * r.normal()) ** 2, 0)) * step(H - r.uniform(.14, .24), H - .13, p[:, 2]))
    h -= g * on; return h + (.0050 * (fbm(q * 75, 2, 5) - .5) + .0034 * (noise(q * 210, 9) - .5) if fine else 0)
FACE = {}
def face(name, mean):
    """A flat picture of weathered granite, 50 x 75 cm (pipeline/veg/faces, drawn by an image generator after the briefs in refs.mjs), linear, brought to a mean brightness."""
    if name not in FACE: c = lin(area(load(os.path.join(ROOT, "pipeline", "veg", "faces", f"granite_{name}.jpg"))[..., :3], 600, 400)); FACE[name] = c * mean / lum(c).mean()
    return FACE[name]
def look(im, u, v):
    """The picture at u, v (0 .. 1, v down), smooth between its pixels; beyond an edge it runs back."""
    h, w = im.shape[:2]; m = lambda x: 1 - np.abs(np.mod(x, 2) - 1); x, y = m(u) * (w - 1.001), m(v) * (h - 1.001); i, j = x.astype(int), y.astype(int); f, g = (x - i)[:, None], (y - j)[:, None]; return (im[j, i] * (1 - f) + im[j, i + 1] * f) * (1 - g) + (im[j + 1, i] * (1 - f) + im[j + 1, i + 1] * f) * g
def paint(k, P, on):
    """Colour (linear) of every pixel of the picture of stone k: each side gets a piece of one of the three faces, the head the one seen from above. P = where on the stone the pixel lies."""
    S = P.shape[0]; w, t, H = SIZES[k]; a = on.astype(np.float32); g = np.maximum(blur(a, 7), 1e-3)[..., None]; Q = blur(P * a[..., None], 7) / g; N = unit(np.cross(np.gradient(Q, axis=1), np.gradient(Q, axis=0))); p, n = P[on], N[on]; axis = np.stack([p[:, 0], p[:, 1], np.maximum(p[:, 2] - (H - .16), 0) + np.minimum(p[:, 2] + DEEP - .10, 0)], 1); n = n * np.sign((n * axis).sum(1) + 1e-9)[:, None]
    r = np.random.default_rng(300 + k); W = np.abs(n) ** 7; W = W / np.maximum(W.sum(1, keepdims=True), 1e-9); c = np.zeros((len(p), 3)); light = r.uniform(.86, 1.14)
    for axis_, half, along in ((0, w, 1), (1, t, 0)):
        for sign in (1, -1):
            q = "abc"[(k + 2 * axis_ + (sign > 0)) % 3]; im = face(q, dict(a=.185, b=.105, c=.150)[q] * light); m = n[:, axis_] * sign > 0; u = p[m, along] * (1 if r.random() < .5 else -1) / .5 + .5 + r.uniform(-.16, .16); c[m] += look(im, u, (H - p[m, 2]) / .78) * W[m, axis_][:, None]
    a = r.uniform(0, 6.283); x, y = p[:, 0] * math.cos(a) - p[:, 1] * math.sin(a), p[:, 0] * math.sin(a) + p[:, 1] * math.cos(a); c += look(face("top", .165 * light), .5 + x / .5 + r.uniform(-.2, .2), .5 + y / .75 + r.uniform(-.3, .3)) * W[:, 2:] * (n[:, 2:] > 0) + look(face("b", .105 * light), .5 + x / .5, .5 + y / .75) * W[:, 2:] * (n[:, 2:] <= 0)
    foot = 1 - step(.0, .10, p[:, 2] + .10 * (fbm(p * 14 + k, 3, 8) - .5)); return c * (1 - .45 * foot)[:, None]
def mesh(name, P, nu, nv):
    m = bpy.data.meshes.new(name); i = np.arange(nu * nv).reshape(nv, nu); a, b, c, d = i[:-1], np.roll(i[:-1], -1, 1), np.roll(i[1:], -1, 1), i[1:]; F = np.stack([a, b, c, d], -1).reshape(-1, 4); m.vertices.add(len(P)); m.vertices.foreach_set("co", P.astype(np.float32).ravel()); m.loops.add(F.size); m.loops.foreach_set("vertex_index", F.astype(np.int32).ravel()); m.polygons.add(len(F)); m.polygons.foreach_set("loop_start", np.arange(0, F.size, 4, dtype=np.int32)); m.polygons.foreach_set("use_smooth", np.ones(len(F), bool)); m.update(calc_edges=True); m.validate(); o = bpy.data.objects.new(name, m); bpy.context.collection.objects.link(o); return o
def material(o, kind, image=None):
    m = bpy.data.materials.new(kind); m.use_nodes = True; T = m.node_tree; T.nodes.clear(); out_ = T.nodes.new("ShaderNodeOutputMaterial")
    if image: n = T.nodes.new("ShaderNodeTexImage"); n.image = image; T.nodes.active = n; s = T.nodes.new("ShaderNodeBsdfDiffuse")
    else: a = T.nodes.new("ShaderNodeAttribute"); a.attribute_name = kind; s = T.nodes.new("ShaderNodeEmission"); T.links.new(a.outputs["Color"], s.inputs["Color"])
    T.links.new(s.outputs[0], out_.inputs[0]); o.data.materials.clear(); o.data.materials.append(m)

CELL = SIZE // 3 // 4 * 4
def make(k, S=CELL):
    clear(); C = bpy.context; sc = C.scene; sc.render.engine = "CYCLES"; pr = C.preferences.addons["cycles"].preferences; pr.compute_device_type = "OPTIX"; pr.get_devices()
    for d in pr.devices: d.use = d.type == "OPTIX"
    sc.cycles.device = "GPU"; w, t, H = SIZES[k]; nu, nv = 720, 640; P, o = shape(k, points(k, nu, nv)); P = P + o * rough(k, P, o, True)[:, None]; hi = mesh("hi", P, nu, len(P) // nu); hi.data.color_attributes.new("where", "FLOAT_COLOR", "POINT").data.foreach_set("color", np.c_[P + 2, np.ones(len(P))].astype(np.float32).ravel())
    log(k, "fine model"); mu, mv = 104, 92; Q, o = shape(k, points(k, mu, mv)); Q = Q + o * rough(k, Q, o, False)[:, None]; mid = mesh("mid", Q, mu, len(Q) // mu); C.view_layer.update(); lo = fewer(mid, 1700); C.view_layer.objects.active = lo
    for q in C.selected_objects: q.select_set(False)
    lo.select_set(True); bpy.ops.object.modifier_apply(modifier="d"); bpy.data.objects.remove(mid); bpy.ops.object.mode_set(mode="EDIT"); bpy.ops.mesh.select_all(action="SELECT"); bpy.ops.mesh.remove_doubles(threshold=.0004); bpy.ops.uv.smart_project(angle_limit=math.radians(72), island_margin=.012, area_weight=.3, correct_aspect=True, scale_to_bounds=False); bpy.ops.object.mode_set(mode="OBJECT"); lo.data.shade_smooth()
    pic = {}; sc.world = bpy.data.worlds.new("w"); sc.world.light_settings.distance = .06; material(hi, "where"); hi.select_set(True)
    for name, kind, n in (("nrm", "NORMAL", 8), ("where", "EMIT", 1), ("ao", "AO", 32)):
        im = bpy.data.images.new(name, S, S, float_buffer=True, is_data=True); material(lo, "to", im); C.view_layer.objects.active = lo; sc.cycles.samples = n; bpy.ops.object.bake(type=kind, use_selected_to_active=True, cage_extrusion=.02, max_ray_distance=.06, margin=8, margin_type="EXTEND", normal_space="TANGENT"); a = np.empty(S * S * 4, np.float32); im.pixels.foreach_get(a); pic[name] = a.reshape(S, S, 4)[::-1, :, :3].copy()
    np.savez(os.path.join(WORK, f"post_{k}.npz"), **pic); log(k, "baked"); r = np.random.default_rng(40 + k); lods = []
    for tris, u in ((1700, 7), (540, 16), (170, 38), (56, 90), (22, 1e5)):
        m = arrays(fewer(lo, tris)); normals(m); p = m["pos"]; q = p + k * 2.2; top = m["nrm"][:, 2] + .7 * (fbm(q * 6, 3, 60) - .5); foot = 1 - step(.0, .10 + .10 * r.random(), p[:, 2] + .16 * (fbm(q * 9, 3, 61) - .5)); much = [.35, .8, .2, .55, 0, .7, .4, .15, .6][k]; lods.append(level(m, u, "posts", sky_=sky(m, .10) if tris > 50 else .9, more=np.clip(np.maximum(step(1.12 - .35 * much, 1.32 - .35 * much, top) * (much > 0), foot * .95), 0, 1)))
    with open(os.path.join(WORK, f"post_{k}.pickle"), "wb") as f: pickle.dump(dict(lods=lods, height=H, radius=max(w, t), half=w), f)
    log(k, "done", [len(l["tri"]) for l in lods])

ask = [int(a) for a in sys.argv[sys.argv.index("--") + 1:]] if "--" in sys.argv else []
for k in ask: make(k)
if not ask:
    L = Layer("posts"); out = {}; n = CELL
    for k in range(9):
        q = np.load(os.path.join(WORK, f"post_{k}.npz")); x, y = k % 3 * n, k // 3 * n; on = q["where"].sum(-1) > .5; c = np.full((n, n, 3), .1); c[on] = paint(k, q["where"] - 2, on); log(k, "mean", np.round(c[on].mean(0), 3)); c = srgb(spread(c, on.astype(np.float32))); d = lum(c); fine = d - blur(d, 3); h, hollow = cavity(c, 9, .9); g = q["nrm"][..., :2].copy(); g[..., 1] = 1 - g[..., 1]; g = np.clip(g + bump(fine * 5.5, .9) - .5, 0, 1); L.put(x, y, c, h, g, np.clip(.86 - fine * .5, .5, 1), np.clip(q["ao"][..., 0], .2, 1) * (.35 + .65 * hollow))
        with open(os.path.join(WORK, f"post_{k}.pickle"), "rb") as f: v = pickle.load(f)
        for l in v["lods"]: l["uv"] = ((np.array([x, y]) + l["uv"] * n) / SIZE).astype(np.float32)
        out[f"post_{k}"] = v
    L.save(); keep("posts", out)