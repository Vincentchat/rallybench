"""The pictures of granite, moss and sawn log ends of refs.mjs as files that stay with the project: build/refs/*.png -> pipeline/veg/faces/*.jpg.  py pipeline/veg/refs.py"""
import glob, os
from PIL import Image
os.makedirs("pipeline/veg/faces", exist_ok=True)
for f in glob.glob("build/refs/granite_*.png") + glob.glob("build/refs/moss.png") + glob.glob("build/refs/end_?.png"): o = "pipeline/veg/faces/" + os.path.basename(f)[:-4] + ".jpg"; Image.open(f).convert("RGB").save(o, quality=93, subsampling=0); print(o, round(os.path.getsize(o) / 1e6, 2), "MB")