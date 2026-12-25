"""The bark of the trees as a complete material: the pictures the game has (pipeline/veg/bark.py), with the roughness, the hollows and the finer relief that were left out.
    blender -b --python pipeline/veg/near/bark.py          bark_base.avif, bark_nrm.avif (as PNG in build/near, near.mjs makes them) and the scans -> build/near/pbr_base.rgba, pbr_nrm.rgba
Colours stay as they are. base: sRGB colour, A = hollows (1 = open). nrm: RG = normal in the direction of the stored uv (its length tells the third number), B = roughness, A = height."""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *
S = 1024; base, nrm = load(os.path.join(WORK, "bark_base.png")), load(os.path.join(WORK, "bark_nrm.png")); B, M = np.zeros_like(base), np.zeros_like(nrm)
# layer -> its scan (Poly Haven, neither turned nor shifted), or None: drawn in the film, so its own relief and colour tell the rest. rough: middle; swing: how far it goes with the scan or the relief; relief: strength of the slopes against today
KIND = [("spruce_bark", "knotted_pine_bark", dict(rough=.80, swing=2.2, relief=1.15)), ("birch_bark", None, dict(rough=.58, swing=.45, relief=1.2)), ("birch_foot", None, dict(rough=.80, swing=.35, relief=1.0)), ("pine_top", None, dict(rough=.66, swing=.40, relief=.9)),
        ("pine_bark", "pine_bark", dict(rough=.72, swing=2.2, relief=1.35)), ("rock", "mossy_rock", dict(rough=.80, swing=1.0, relief=3.0)), ("moss", None, dict(rough=.90, swing=.15, relief=1.0)), ("wood", None, dict(rough=.76, swing=.30, relief=1.2))]
wide = lambda a, r: blur(a, r, 2, True); size = lambda s: float(np.sqrt((s ** 2).sum(-1).mean()))
def slopes(n): n = n * 2 - 1; return n[..., :2] / np.sqrt(np.maximum(1 - (n[..., :2] ** 2).sum(-1, keepdims=True), .05))
for i, (name, scan_, p) in enumerate(KIND):
    y = slice(i * S, (i + 1) * S); c, n = base[y, :, :3], nrm[y]; H = n[..., 3]; g = slopes(n); was = size(g); deep = np.clip((wide(H, 14) - H) * 2.4, 0, 1) + np.clip((wide(H, 4) - H) * 2.0, 0, 1)
    if scan_:
        q = lambda k: area(load(os.path.join(SCANS, scan_, f"{scan_}_{k}_2k.jpg")), S, S); f = slopes(q("nor_gl")); f[..., 1] *= -1; f = f * (was / size(f)) if name != "rock" else f * (3 * was / size(f)) * .6; near = float((g * f).sum() / np.sqrt((g ** 2).sum() * (f ** 2).sum())); g = (g + f) if near > .35 else g + .6 * f; r = q("rough")[..., 0]; r = p["rough"] + (r - r.mean()) * p["swing"]; a = np.clip(q("ao")[..., 0] / .95, 0, 1) * (1 - .35 * np.clip(deep, 0, 1)); log(name, "scan and picture agree by", round(near, 2))
    else:
        # dark cracks and scars are rough, what is worn or papery is smooth
        l = lum(lin(c)); dark = np.clip(1 - l / np.maximum(wide(l, 60), 1e-4), -1, 1); f = np.stack([np.roll(l, 1, 1) - np.roll(l, -1, 1), np.roll(l, 1, 0) - np.roll(l, -1, 0)], -1); g = g + f * (.35 * was / max(size(f), 1e-6)); dark = wide(dark.astype(np.float32), 1); soft = wide(np.clip((wide(H, 12) - wide(H, 1)) * 1.7, 0, 1), 1); r = p["rough"] + p["swing"] * (.55 * np.clip(dark, -.3, 1) + .6 * (soft - .12)); a = 1 - .55 * soft - .25 * np.clip(dark - .35, 0, 1)
    g = g * (was * p["relief"] / size(g)); a = np.clip(a * .93 / a.mean(), .12, 1); r = np.clip(r, .32, .98); z = 1 / np.sqrt((g ** 2).sum(-1, keepdims=True) + 1); B[y] = np.dstack([c, a]); M[y] = np.dstack([g * z * .5 + .5, r, H]); log(name, "rough", np.round(np.percentile(r, [2, 50, 98]), 2), "hollows", np.round(np.percentile(a, [2, 50, 98]), 2), "slope", round(was, 3), "->", round(size(g), 3))
for k, a in (("base", B), ("nrm", M)): np.round(np.clip(a, 0, 1) * 255).astype(np.uint8).tofile(os.path.join(WORK, f"pbr_{k}.rgba"))
log("bark")
