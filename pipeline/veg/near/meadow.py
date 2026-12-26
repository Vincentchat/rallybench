"""The meadow of the summer: five grasses and clovers and four flowers from Fab (Quixel Megascans, private/fab, docs/nature.md 8c) and four flowers of our own (flowers.py), all in five steps of distance.  Started by pipeline/veg/meadow.mjs.
    blender -b --python pipeline/veg/near/meadow.py -- FAB PLANT          shapes of one plant: build/near/meadow_PLANT.pickle; own = our own flowers
    blender -b --python pipeline/veg/near/meadow.py -- FAB PLANT:pictures its pictures: build/near/meadow_PLANT*_{base,nrm}.rgba
    blender -b --python pipeline/veg/near/meadow.py -- FAB pack           all pickles -> build/near/meadow.raw.pack
    py pipeline/veg/near/meadow.py base|nrm                               build/near/*.rgba -> public/assets/meadow/base.avif, nrm.avif (needs Pillow 11.3 or newer)

Steps: 0 = "mid" (of Wild Grass the file from Fab, of the others made here out of the raw scan), 1 and 2 = the two steps of "low", 3 = the flat picture of the whole plant three times across each other, 4 = twice.
The flowers from Fab use the three steps of "mid", made lighter where they are heavy.
Vertices as in near.pack (pack.py). In most of the grey pictures from Fab only the RED channel is right."""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(os.path.dirname(os.path.dirname(HERE))); WORK = os.path.join(ROOT, "build", "near"); NAMES = ["wild", "tall", "cocksfoot", "velvet", "clover", "cards", "bloom", "petals"]
# where the picture of a plant lies, and the flat one of the whole plant: layer, right, down, size. Eight layers are the most that a vertex can name
ATLAS = dict(wild=("wild", 0, 0, 1), tall=("tall", 0, 0, 1), cocksfoot=("cocksfoot", 0, 0, 1), velvet=("velvet", 0, 0, 1), clover=("clover", 0, 0, .5), lupin=("bloom", 0, 0, .5), thrift=("bloom", .5, 0, .5), goldenrod=("bloom", 0, .5, .5), campion=("bloom", .5, .5, .5), own=("petals", 0, 0, .5))
PLACE = dict(wild=("cards", 0, 0, .5), tall=("cards", .5, 0, .5), cocksfoot=("cards", 0, .5, .5), velvet=("cards", .5, .5, .5), clover=("clover", .5, 0, .5), thrift=("clover", 0, .5, .5), lupin=("petals", .5, 0, .5), goldenrod=("petals", 0, .5, .5), campion=("petals", .5, .5, .5))
try: import bpy
except ImportError: bpy = None
if not bpy:
    from PIL import Image
    kind = sys.argv[1]; OUT = os.path.join(ROOT, "public", "assets", "meadow"); os.makedirs(OUT, exist_ok=True); a = Image.new("RGBA", (2048, 2048 * len(NAMES)))
    for m, (layer, x, y, s) in [*ATLAS.items(), *((n + "_card", q) for n, q in PLACE.items())]:
        s = round(s * 2048)
        with open(os.path.join(WORK, f"meadow_{m}_{kind}.rgba"), "rb") as f: a.paste(Image.frombytes("RGBA", (s, s), f.read()), (round(x * 2048), NAMES.index(layer) * 2048 + round(y * 2048)))
    t = os.path.join(WORK, f"meadow_{kind}.avif"); a.save(t, quality=62 if kind == "base" else 52, subsampling="4:4:4", speed=6); os.replace(t, os.path.join(OUT, kind + ".avif")); print(kind, a.size, round(os.path.getsize(os.path.join(OUT, kind + ".avif")) / 1e6, 2), "MB"); sys.exit()

sys.path.insert(0, HERE); import re, common; from common import *; sys.path.insert(0, os.path.join(ROOT, "pipeline", "lib")); from pack import write_pack, oct_encode, snorm, unorm, interleave
common.LAYERS[:] = NAMES; FAB, JOB = sys.argv[sys.argv.index("--") + 1:][:2]; os.path.isdir(FAB) or sys.exit("Error: no plants from Fab in " + FAB)

# folder; picture and first step come from; variants that are green, with the triangles of step 0 (0 = the file "mid"); mean colour (linear) that leaves throw back AND let through together; light that comes through; metres at which it ends; from here on fewer and larger ones; steps
PLANTS = {
    "wild": dict(dir="wild_grass", src="mid", vars=dict(A=0, B=0, C=0, F=0, G=0), color=(.176, .195, .050), thin=.40, far=62, less=34, until=(4.5, 11, 23, 44)),
    "tall": dict(dir="tall_grass", src="raw", vars=dict(A=1700, B=5000, C=5400), color=(.182, .200, .054), thin=.40, far=95, less=45, until=(5, 12, 26, 55)),
    "cocksfoot": dict(dir="cocksfoot_grass", src="raw", vars=dict(A=7000, B=4600, C=4600, D=1900), color=(.235, .225, .085), thin=.32, far=95, less=45, until=(5, 12, 26, 55)),
    "velvet": dict(dir="velvet_grass", src="raw", vars=dict(C=1300, D=1500, E=1500, F=1000, H=700), color=(.186, .210, .052), thin=.44, far=62, less=34, until=(5, 11, 23, 44)),
    "clover": dict(dir="clover_varieties", src="raw", vars=dict(A=5200, B=1000, C=2500), color=(.138, .185, .045), thin=.42, far=34, less=24, until=(4, 9, 18, 26)),
    # flowers from Fab: only variants that bloom; for the steps 0, 1, 2 the step of "mid" that is taken, and how many triangles it may have
    "lupin": dict(dir="blue_lupin", src="mid", steps=dict(A=((0, 900), (1, 500), (2, 250)), B=((0, 900), (1, 510), (2, 240)), C=((0, 800), (1, 500), (2, 260))), color=(.145, .190, .050), thin=.38, far=95, less=45, until=(5, 12, 26, 55)),
    "thrift": dict(dir="sea_thrift", src="mid", steps=dict(A=((1, 2700), (2, 1620), (2, 560)), C=((1, 2150), (2, 1200), (2, 460)), E=((1, 1280), (2, 780), (2, 360))), color=(.155, .200, .055), thin=.36, far=62, less=30, until=(3.5, 8, 17, 36)),
    "goldenrod": dict(dir="goldenrods", src="mid", steps=dict(A=((1, 1260), (2, 510), (2, 300)), B=((1, 1050), (2, 450), (2, 270)), D=((1, 2000), (2, 1000), (2, 440))), color=(.130, .175, .045), thin=.36, far=95, less=45, until=(5, 12, 26, 55)),
    "campion": dict(dir="sea_campion", src="mid", steps=dict(A=((1, 3600), (2, 1630), (2, 720)), D=((1, 2850), (2, 1260), (2, 560)), G=((1, 3850), (2, 1700), (2, 760))), color=(.160, .200, .060), thin=.38, far=62, less=30, until=(3.5, 8, 17, 36)),
    # and our own
    "buttercup": dict(far=62, less=30, until=(3.5, 8, 16, 32)), "daisy": dict(far=62, less=30, until=(3.5, 8, 16, 32)), "parsley": dict(far=95, less=45, until=(5, 11, 22, 45)), "heads": dict(far=40, less=24, until=(3, 7, 14, 26)),
}
FLOWERS = [n for n, p in PLANTS.items() if "vars" not in p]
# parts of the flowers that are not leaves: where (linear red, green, blue), the hue they are pulled to and how far, their mean colour. The scans are dark and hard: goldenrod is burnt to orange, half of the thrift is faded
BLOOM = {
    "lupin": [(lambda r, g, b: b > 1.15 * g, (.17, .13, .60), .45, (.185, .150, .56))],
    "thrift": [(lambda r, g, b: np.maximum(r, b) > 1.12 * g, (.62, .27, .52), .72, (.52, .235, .44))],
    "goldenrod": [(lambda r, g, b: r > 1.25 * g, (.70, .47, .03), .96, (.58, .40, .032))],
    "campion": [(lambda r, g, b: (np.minimum(np.minimum(r, g), b) > .55 * np.maximum(r, g)) & (g > .16), (1, 1, .95), .5, (.56, .56, .53)), (lambda r, g, b: r > 1.05 * g, (.36, .27, .19), .4, (.27, .205, .150))],
}
# Cock's-foot was scanned in autumn, red and brown: in June only its heads are straw. The others have yellow stalks and feet, which would make the blades blue-green when the mean colour is set. How far to one hue, and which
EVEN = {"cocksfoot": (.7, (1.0, 1.0, .34)), "tall": (.62, (.92, 1.04, .28)), "velvet": (.65, (.92, 1.04, .26)), "wild": (.6, (.92, 1.04, .27)), "clover": (.4, (.78, 1.08, .26))}
# leaves and stems of the flowers: how far light and dark parts come together (the stem of the lupin is lime, its leaves nearly black), how far to one hue, and which
CALM = {"lupin": (.62, .5, (.90, 1.04, .30)), "thrift": (.2, .2, (.92, 1.04, .28)), "goldenrod": (.25, .3, (.90, 1.04, .28)), "campion": (.5, .45, (.92, 1.04, .32))}
SWELL = {"lupin": 5, "thrift": 2, "goldenrod": 2, "campion": 2}                                             # pixels that the petals grow by in the flat pictures: far away they would get lost
def files(d, pattern): return sorted(os.path.join(b, f) for b, _, fs in os.walk(d) for f in fs if re.search(pattern, f))
def picture(p, kind, size):
    a = load(files(os.path.join(FAB, p["dir"], p["src"]), r"_\dK_" + kind + r"\.jpg$")[0]); f = a.shape[0] // size; return a[..., :3].reshape(size, f, size, f, 3).mean((1, 3)) if f > 1 else a[..., :3]
def leaves(name, p, size, card=False):
    """One picture of a plant as the game wants it: colour, cover, normal (green down, Fab has it up), roughness, light that comes through."""
    k = "Billboard_" if card else ""; c, a, n, t = (picture(p, k + q, size) for q in ("BaseColor", "Opacity", "Normal", "Translucency")); a = a[..., 0]; inside = a > .6; g = lum(lin(c))
    if name in EVEN: k_, hue = EVEN[name]; c = srgb(lin(c) * (1 - k_) + k_ * g[..., None] * hue)
    if name in BLOOM:
        c = lin(c); left = np.ones(a.shape, bool); parts = []
        for test, hue, far_, mean in BLOOM[name]: m = test(c[..., 0], c[..., 1], c[..., 2]) & left; left &= ~m; parts.append((m, srgb(c * (1 - far_) + far_ * (lum(c) if name != "goldenrod" else c[..., 1] + .03)[..., None] * np.array(hue) / .5), mean))
        near_, k_, hue = CALM[name]; g = lum(c); m0 = g[left & inside].mean(); q = c * ((m0 / np.maximum(g, .002)) ** near_)[..., None]; parts.append((left, srgb(q * (1 - k_) + k_ * lum(q)[..., None] * np.array(hue)), p["color"])); total = 1e-4; mix = 0
        for m, q, mean in parts: w = blur(m.astype(np.float32), 1, 1)[..., None]; mix = mix + w * lin(grade(q, mean, 1, m & inside)); total = total + w
        c = srgb(mix / total)
        if card: r_ = SWELL[name]; pet = (parts[0][0] & inside).astype(np.float32); more = np.clip(blur(pet, r_, 1) * 6 - .5, 0, 1) * (1 - pet); c = c * (1 - more[..., None]) + spread(c, pet) * more[..., None]; a = np.maximum(a, more)
    else: c = grade(c, p["color"], 1, inside)
    c = spread(c, a); r = picture(p, "Roughness", size)[..., 0] if not card else np.full_like(a, .72); tl = lum(lin(t)); tl = tl / np.maximum(tl[inside].mean(), 1e-4); log(name, k, "cover", round(float(inside.mean()), 3))
    return c, a, np.dstack([n[..., 0], 1 - n[..., 1]]), np.clip(r, .45, .9), np.clip(p["thin"] * tl ** .5, .08, .62)
def pictures(name, p):
    for stem, q in ((name, leaves(name, p, round(ATLAS[name][3] * SIZE))), (name + "_card", leaves(name, p, SIZE // 2, True))):
        for k, a in (("base", np.dstack([q[0], q[1]])), ("nrm", np.dstack([q[2], q[3], q[4]]))): np.round(np.clip(a, 0, 1) * 255).astype(np.uint8).tofile(os.path.join(WORK, f"meadow_{stem}_{k}.rgba"))
def fbx(p, tier, var, lod):
    clear(); bpy.ops.import_scene.fbx(filepath=files(os.path.join(FAB, p["dir"], tier), rf"_Var{var}_LOD{lod}\.fbx$")[0]); bpy.context.view_layer.update(); return [o for o in bpy.data.objects if o.type == "MESH"][0]
def shade(z, high, plant):
    """Dark at the foot: there the neighbours of a dense meadow stand in the way. The lower the plant, the sooner it is in the open."""
    return .52 + .45 * step(0, min(.30, .65 * high), z) if plant not in ("clover", "heads") else .68 + .29 * step(0, .10, z)
def dress(m, name, high, until, layer):
    """Wind is a function of the place, the same in every step. Shade and the turn of the normals come last, below."""
    z = m["pos"][:, 2]; normals(m); m["nrm"] = m["nrm"] * np.where(m["nrm"][:, 2:] < 0, -1, 1); return level(m, until, layer, "blade", 1, 1, NEUTRAL, .5, np.clip(z / high, 0, 1) ** .8)
NEUTRAL = (.737,) * 3
def crossed(m, name, turns):
    """The flat picture of a plant several times, turned about its middle."""
    layer, x, y, k = PLACE[name]; P, uv = m["pos"], m["uv"] * k + (x, y); M = []
    if name == "clover": return dict(pos=P + (0, 0, .05), uv=uv, tri=m["tri"], nrm=m["nrm"])               # clover lies on the ground, seen from above
    c = (P[:, 0].min() + P[:, 0].max()) / 2; n = len(P)
    for t in turns: r = P[:, 0] - c; M.append(np.column_stack([r * math.cos(t), r * math.sin(t), P[:, 2]]))
    return dict(pos=np.concatenate(M), uv=np.tile(uv, (len(turns), 1)), tri=np.concatenate([m["tri"] + i * n for i in range(len(turns))]), nrm=np.zeros((n * len(turns), 3)))
def fuller(m, name, p):
    """The lupins beside our roads are garden lupins gone wild, with thicker spikes than the scanned one: what is blue gets wider around its stem, and a little longer."""
    c = lin(picture(p, "BaseColor", 1024)); pet = blur((BLOOM[name][0][0](c[..., 0], c[..., 1], c[..., 2]) & (picture(p, "Opacity", 1024)[..., 0] > .5)).astype(np.float32), 5, 2); uv = m["uv"][m["tri"]].mean(1); t = pet[np.clip((uv[:, 1] * 1024).astype(int), 0, 1023), np.clip((uv[:, 0] * 1024).astype(int), 0, 1023)] > .10; v = np.unique(m["tri"][t]); P = m["pos"].copy()
    if len(v) > 5: q = P[v]; z0 = q[:, 2].min(); A = np.column_stack([q[:, 2], np.ones(len(q))]); axis = A @ np.linalg.lstsq(A, q[:, :2], rcond=None)[0]; P[v] = np.column_stack([axis + (q[:, :2] - axis) * 1.6, z0 + (q[:, 2] - z0) * 1.22]); log(name, "wider", len(v), "of", len(P))
    return dict(m, pos=P.astype(np.float32))
def lighter(o, tris, reach=False):
    """The scan with about so many triangles. Its blades and seeds come in loose pieces; where these alone are too many, the smallest go and the others get a little wider. reach: small = short, so that thin stems stay (flowers)."""
    bpy.context.view_layer.objects.active = o; w = o.modifiers.new("w", "WELD"); w.merge_threshold = .0002; bpy.ops.object.modifier_apply(modifier="w"); m = arrays(fewer(o, tris)); t = m["tri"]
    if len(t) < tris * 1.3: return m
    who = np.arange(len(m["pos"])); _, same = np.unique(np.round(m["pos"] * 1e5).astype(np.int64), axis=0, return_inverse=True); same = same.reshape(-1); who = same.copy()
    for _ in range(400):                                                                                    # pieces: every point takes the smallest number among its neighbours
        low = who[t].min(1); new = who.copy(); [np.minimum.at(new, t[:, k], low) for k in range(3)]; best = np.full(same.max() + 1, 1 << 40); np.minimum.at(best, same, new); new = best[same]
        if (new == who).all(): break
        who = new
    piece = who[t[:, 0]]; P = m["pos"]; big = np.linalg.norm(np.cross(P[t[:, 1]] - P[t[:, 0]], P[t[:, 2]] - P[t[:, 0]]), axis=1); ids, inv, n = np.unique(piece, return_inverse=True, return_counts=True); inv = inv.reshape(-1); ends = [f.reduceat(P[t].reshape(-1, 3)[np.repeat(np.argsort(inv, kind="stable"), 3) * 3 + np.tile([0, 1, 2], len(t))], np.concatenate([[0], np.cumsum(n)[:-1]]) * 3) for f in (np.minimum, np.maximum)]; worth = (((ends[1] - ends[0]) ** 2).sum(1) if reach else np.bincount(inv, big)) / n * np.random.default_rng(5).uniform(.5, 1, len(ids)); order = np.argsort(-worth); keep_ = np.zeros(len(ids), bool); keep_[order[np.cumsum(n[order]) <= tris]] = True; k = keep_[inv]; t = t[k]; grow = min(math.sqrt(big.sum() / max(big[k].sum(), 1e-9)), 1.6)
    ids, inv = np.unique(who, return_inverse=True); inv = inv.reshape(-1); c = np.stack([np.bincount(inv, P[:, i]) / np.bincount(inv) for i in range(3)], 1)[inv]; small = np.stack([np.bincount(inv, (P[:, i] - c[:, i]) ** 2) for i in range(3)], 1).sum(1)[inv] / np.bincount(inv)[inv] < .02 ** 2; P = np.where(small[:, None], c + (P - c) * grow, P); used, tri = np.unique(t, return_inverse=True); log("pieces", len(n), "kept", int(keep_.sum()), "wider by", round(grow, 2)); return dict(pos=P[used].astype(np.float32), nrm=m["nrm"][used], uv=m["uv"][used], tri=tri.reshape(-1, 3).astype(np.int32))
if JOB.startswith("own"):
    import flowers
    if JOB == "own:pictures": flowers.pictures(); sys.exit()
    shapes = {}
    for (name, var), S in flowers.shapes().items(): high = float(S[0]["pos"][:, 2].max()); shapes[f"meadow_{name}_{var}"] = dict(plant=name, height=high, lods=[dress(m, name, high, u, "petals") for m, u in zip(S, (*PLANTS[name]["until"], 1e5))]); log(name, var, [len(m["tri"]) for m in S], round(high, 2), "m")
    with open(os.path.join(WORK, "meadow_own.pickle"), "wb") as f: pickle.dump(shapes, f)
    sys.exit()
if JOB.endswith(":pictures"): name = JOB.split(":")[0]; pictures(name, PLANTS[name]); sys.exit()
if JOB != "pack":
    name, p, shapes = JOB, PLANTS[JOB], {}
    for var, tris in (p.get("vars") or p["steps"]).items():
        S = []
        if "vars" in p: first = fbx(p, "raw" if tris else "mid", var, 0); S.append(lighter(first, tris) if tris else arrays(first)); S.append(arrays(fbx(p, "low", var, 0))); S.append(arrays(fbx(p, "low", var, 1))); flat = arrays(fbx(p, "low", var, 2))
        else:
            for lod, most in tris: o = fbx(p, "mid", var, lod); S.append(lighter(o, most, True) if sum(len(q.vertices) - 2 for q in o.data.polygons) > most * 1.05 else arrays(o))
            if name == "lupin": S = [fuller(m, name, p) for m in S]
            flat = arrays(fbx(p, "mid", var, 3))
        high = float(S[1]["pos"][:, 2].max()); picture_, x, y, k = ATLAS[name]; [m.update(uv=np.clip(m["uv"], 0, 1) * k + (x, y)) for m in S if k < 1]
        mid = (S[1]["pos"][:, :2].min(0) + S[1]["pos"][:, :2].max(0)) / 2; [m.update(pos=(m["pos"] - (*mid, 0)).astype(np.float32)) for m in S]; far = [crossed(flat, name, [0, math.pi / 3, 2 * math.pi / 3]), crossed(flat, name, [0, math.pi / 2])]
        if name == "clover": far = [dict(q, pos=(q["pos"] - (*mid, 0)).astype(np.float32)) for q in far]
        at = PLACE[name][0]; shapes[f"meadow_{name}_{var.lower()}"] = dict(plant=name, height=high, lods=[dress(m, name, high, u, picture_ if k < 3 else at) for k, (m, u) in enumerate(zip(S + far, (*p["until"], 1e5)))])
        log(name, var, [len(l["tri"]) for l in shapes[f"meadow_{name}_{var.lower()}"]["lods"]], round(high, 2), "m")

    with open(os.path.join(WORK, f"meadow_{name}.pickle"), "wb") as f: pickle.dump(shapes, f)
    sys.exit()

UP = (.55, .55, .6, .8, .8)                                                                                 # how far the normals of a step are turned up: a tuft takes light as a whole, not blade by blade
shapes = {}; V, I, meta, nv, ni = [], [], {}, 0, 0
for n in [*(n for n, p in PLANTS.items() if "dir" in p), "own"]:                                           # new plants go to the end: the numbers of the others stay
    with open(os.path.join(WORK, f"meadow_{n}.pickle"), "rb") as f: shapes.update(pickle.load(f))
for name, s in shapes.items():
    p = PLANTS[s["plant"]]; every = np.concatenate([l["pos"] for l in s["lods"]]); lo = every.min(0); size = np.maximum(every.max(0) - lo, 1e-4); L = []
    for k, l in enumerate(s["lods"]):
        n = len(l["pos"]); up = UP[k]; l["nrm"] = unit(l["nrm"] * (1 - up) + np.array([0, 0, up])); byte = (l["layer"] | (np.round(np.clip(l["more"], 0, 1) * 31).astype(int) << 3)).astype(np.uint8); V.append(interleave(np.column_stack([unorm((l["pos"] - lo) / size, 16), unorm(l["flex"], 16)]), snorm(oct_encode(l["nrm"]), 8), unorm(shade(l["pos"][:, 2], s["height"], s["plant"]), 8), byte, unorm(np.column_stack([l["tint"], l["rough"]]), 8), unorm(np.clip(l["uv"], 0, 1), 16))); t = l["tri"].astype(np.uint32); I.append((t + nv).ravel())
        L.append(dict(tris=len(t), until=float(l["until"]), parts=[dict(mat="blade", zlo=round(float(lo[2]), 4), zhi=round(float(lo[2] + size[2]), 4), first=ni, count=t.size)])); nv += n; ni += t.size
    meta[name] = dict(kind="meadow_" + s["plant"], height=round(s["height"], 4), radius=round(float(np.hypot(every[:, 0], every[:, 1]).max()), 4), lo=[round(float(x), 5) for x in lo], size=[round(float(x), 5) for x in size], lods=L, impostor=None, far=p["far"], thin=p["less"], **(dict(flower=True, vary=dict(tint0=[1.04, 1.0, .96], tint1=[.96, 1.0, 1.04], bright=[.88, 1.12])) if s["plant"] in FLOWERS else dict(vary=dict(tint0=[1.10, 1.0, .90], tint1=[.88, 1.0, 1.08], bright=[.80, 1.20]))))
b = write_pack(os.path.join(WORK, "meadow.raw.pack"), dict(variants=meta, layers=NAMES, doc="Meadow of the summer, plants from Quixel Megascans on Fab: pipeline/veg/near/meadow.py, docs/nature.md 8c"), dict(vb=np.concatenate(V), ib=np.concatenate(I)), dict(vb="vertex", ib="index")); log(len(meta), "shapes", nv, "vertices", ni // 3, "triangles", round(b / 1e6, 2), "MB")
