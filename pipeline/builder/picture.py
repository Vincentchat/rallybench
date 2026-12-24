# Raw RGB bytes to AVIF (needs Pillow 11.3 or newer).   py picture.py in.rgb width height out.avif quality [444]
import sys
from PIL import Image
src, w, h, out, q = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]), sys.argv[4], int(sys.argv[5])
with open(src, 'rb') as f: im = Image.frombuffer('RGB', (w, h), f.read(), 'raw', 'RGB', 0, 1)
im.save(out, quality=q, subsampling='4:4:4' if '444' in sys.argv else '4:2:0', speed=6)
