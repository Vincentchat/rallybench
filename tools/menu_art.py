"""The generated pictures in docs/mockups/art as small files: for the menus of the game, and for the mock pages.
    python tools/menu_art.py          needs Pillow with AVIF
In the game generated pictures stand only behind the menus. Settings, pause and results show the game itself."""
import os
from PIL import Image

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'); A = os.path.join(ROOT, 'docs', 'mockups', 'art'); G = os.path.join(ROOT, 'public', 'assets', 'ui', 'menu')
SHEETS = {'main': (2, 2), 'garage': (2, 2), 'online': (4, 1), 'mods': (3, 2), 'default': (2, 2)}       # columns, rows
EDGE = 12                                                                                                # the black line between the photos and a little more
BACK = ['main', 'garage', 'calm', 'chase']                                                               # behind the menus of the game
TILES = {'cup': 'main-1', 'single': 'main-2', 'attack': 'main-3', 'online': 'main-4', 'paint': 'garage-2', 'cars': 'garage-3', 'you': 'online-1',
         'new-car': 'default-1', 'new-stage': 'default-2', 'new-mode': 'default-3', 'no-photo': 'default-4'}

os.makedirs(os.path.join(A, 'cut'), exist_ok=True); os.makedirs(G, exist_ok=True)
for f in sorted(os.listdir(A)):
    if f.startswith('bg-') and f.endswith('.png'):
        im = Image.open(os.path.join(A, f)).convert('RGB').resize((1920, 1080), Image.LANCZOS); im.save(os.path.join(A, f[:-4] + '.jpg'), quality=90)
        if f[3:-4] in BACK: im.save(os.path.join(G, f[3:-4] + '.avif'), quality=64)
for name, (cols, rows) in SHEETS.items():
    im = Image.open(os.path.join(A, f'tiles-{name}.png')).convert('RGB'); w, h = im.width / cols, im.height / rows
    for i in range(cols * rows):
        x, y = i % cols, i // cols; im.crop((round(x * w + EDGE), round(y * h + EDGE), round((x + 1) * w - EDGE), round((y + 1) * h - EDGE))).save(os.path.join(A, 'cut', f'{name}-{i + 1}.jpg'), quality=90)
for name, cut in TILES.items(): Image.open(os.path.join(A, 'cut', cut + '.jpg')).save(os.path.join(G, f'tile-{name}.avif'), quality=62)
print(len(os.listdir(os.path.join(A, 'cut'))), 'tiles for the mock pages;', len(os.listdir(G)), 'pictures for the game,', sum(os.path.getsize(os.path.join(G, f)) for f in os.listdir(G)) // 1000, 'kB')
