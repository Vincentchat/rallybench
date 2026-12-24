# Raw RGB bytes and a list of marks to a PNG.   py plan.py in.rgb width height marks.json out.png
import json, sys
from PIL import Image, ImageDraw
src, w, h, marks, out = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]), sys.argv[4], sys.argv[5]
with open(src, 'rb') as f: im = Image.frombuffer('RGB', (w, h), f.read(), 'raw', 'RGB', 0, 1).copy()
d = ImageDraw.Draw(im)
for x, y, text, big in json.load(open(marks, encoding='utf-8')):
    if text == '*': d.ellipse((x - 3, y - 3, x + 3, y + 3), fill=(230, 60, 60)); continue
    d.ellipse((x - 2, y - 2, x + 2, y + 2), fill=(255, 255, 255)); d.text((x + 7, y - 6), text, fill=(255, 240, 120) if big else (255, 255, 255), stroke_width=2, stroke_fill=(0, 0, 0))
im.save(out)
