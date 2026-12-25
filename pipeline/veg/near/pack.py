"""The last two steps: shapes to one pack, pictures to two AVIF files.
    blender -b --python pipeline/veg/near/pack.py          build/near/*.pickle -> build/near/near.raw.pack (squeeze it with pipeline/lib/squeeze.mjs into public/assets/veg/near.pack)
    py pipeline/veg/near/pack.py [near|pbr] [base|nrm]      build/near/*.rgba -> public/assets/veg/near_*.avif and bark_pbr_*.avif (needs Pillow 11.3 or newer)
    py pipeline/veg/near/pack.py take                       the bark the game has -> build/near/bark_*.png, for bark.py

Vertex, 20 bytes: place in the box of the shape (unorm16 x 3) and how much the wind moves it, normal (oct, snorm8 x 2), sky, layer (3 bits) + moss or light that comes through (5 bits), tint (sRGB x 3, 188 = as in the picture) and roughness (128 = as in the picture), uv (unorm16 x 2)."""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(os.path.dirname(os.path.dirname(HERE))); WORK = os.path.join(ROOT, "build", "near"); OUT = os.path.join(ROOT, "public", "assets", "veg")
try: import bpy
except ImportError: bpy = None

if not bpy:
    from PIL import Image
    NAMES = ["rocks", "posts", "trunks", "stumps", "green", "moss", "grain", "bark"]; ask = sys.argv[1:]; Image.MAX_IMAGE_PIXELS = None
    if "take" in ask:
        for kind in ("base", "nrm"): Image.open(os.path.join(OUT, f"bark_{kind}.avif")).convert("RGBA").save(os.path.join(WORK, f"bark_{kind}.png"), compress_level=1)
        sys.exit()
    if not ask or "pbr" in ask:                                                 # bark of the trees (bark.py)
        for kind, q in (("base", 80), ("nrm", 70)):
            if len(ask) > 1 and kind not in ask: continue
            with open(os.path.join(WORK, f"pbr_{kind}.rgba"), "rb") as f: a = Image.frombytes("RGBA", (1024, 8192), f.read())
            t = os.path.join(WORK, f"bark_pbr_{kind}.avif"); a.save(t, quality=q, subsampling="4:4:4", speed=6); os.replace(t, os.path.join(OUT, f"bark_pbr_{kind}.avif")); print("bark", kind, a.size, round(os.path.getsize(os.path.join(OUT, f"bark_pbr_{kind}.avif")) / 1e6, 2), "MB")
    for kind, q in (("base", 64), ("nrm", 58)):
        if ask and ("near" not in ask or len(ask) > 1 and kind not in ask): continue
        a = Image.new("RGBA", (2048, 2048 * len(NAMES)))
        for i, n in enumerate(NAMES):
            with open(os.path.join(WORK, f"{n}_{kind}.rgba"), "rb") as f: a.paste(Image.frombytes("RGBA", (2048, 2048), f.read()), (0, i * 2048))
        t = os.path.join(WORK, f"near_{kind}.avif"); a.save(t, quality=q, subsampling="4:4:4", speed=6); os.replace(t, os.path.join(OUT, f"near_{kind}.avif")); print(kind, a.size, round(os.path.getsize(os.path.join(OUT, f"near_{kind}.avif")) / 1e6, 2), "MB")
    sys.exit()

sys.path.insert(0, HERE); from common import *; sys.path.insert(0, os.path.join(ROOT, "pipeline", "lib")); from pack import write_pack, oct_encode, snorm, unorm, interleave
shapes = {}
for n in ("rocks", "wood", "green", "posts", "timber"):
    with open(os.path.join(WORK, n + ".pickle"), "rb") as f: shapes.update(pickle.load(f))
GROUP = {"boulder": "stones", "stone": "stones", "log": "logs", "stump": "logs", "stick": "logs", "leaf": "leaves", "leaves": "leaves", "fern": "ferns", "bracken": "ferns", "post": "posts", "timber": "timber"}
V, I, meta, nv, ni = [], [], {}, 0, 0
for name, s in shapes.items():
    o = OLD.get(name); every = np.concatenate([l["pos"] for l in s["lods"]]); lo = every.min(0); size = np.maximum(every.max(0) - lo, 1e-4); lo, size = (np.array(q, float) for q in s["box"]) if "box" in s else (lo, size); reach = float(np.hypot(every[:, 0], every[:, 1]).max()); L = []
    for l in s["lods"]:
        n = len(l["pos"]); byte = (l["layer"] | (np.round(np.clip(l["more"], 0, 1) * 31).astype(int) << 3)).astype(np.uint8); V.append(interleave(np.column_stack([unorm((l["pos"] - lo) / size, 16), unorm(l["flex"], 16)]), snorm(oct_encode(l["nrm"]), 8), unorm(l["sky"], 8), byte, unorm(np.column_stack([l["tint"], l["rough"]]), 8), unorm(l["uv"], 16))); t = l["tri"].astype(np.uint32); I.append((t + nv).ravel())
        L.append(dict(tris=len(t), until=float(l["until"]), parts=[dict(mat=l["mat"], zlo=round(float(lo[2]), 4), zhi=round(float(lo[2] + size[2]), 4), first=ni, count=t.size)])); nv += n; ni += t.size
    m = dict(group=GROUP[name.split("_")[0]], kind=o["kind"] if o else GROUP[name.split("_")[0]], height=round(float(o["height"] if o else s["height"]), 4), radius=round(max(reach, o["radius"] if o else s["radius"]), 4), lo=[round(float(x), 5) for x in lo], size=[round(float(x), 5) for x in size], lods=L, impostor=None)
    if o: m.update({k: o[k] for k in ("far", "thin", "vary") if o.get(k) is not None})
    else: m["half"] = s["half"]
    meta[name] = m
VB, IB = np.concatenate(V), np.concatenate(I); b = write_pack(os.path.join(WORK, "near.raw.pack"), dict(variants=meta, layers=LAYERS, doc="Second models of stones, logs, leaves and ferns: pipeline/veg/near, docs/nature.md"), dict(vb=VB, ib=IB), dict(vb="vertex", ib="index")); log(len(meta), "shapes", nv, "vertices", ni // 3, "triangles", round(b / 1e6, 2), "MB")
