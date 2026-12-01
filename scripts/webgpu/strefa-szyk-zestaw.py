# Zestawienie serii klatek ruchu okrętów flot (narzędzie `strefa-szyk.mjs`): kadry serii obok siebie z podpisem czasu.
#   python scripts/webgpu/strefa-szyk-zestaw.py <katalog serii> <plik wyniku.png> [--w 480] [--h 360] [--dx 0] [--dy 0]
#        [--kolumny 6] [--skala 1]
# Wycinek w × h wokół środka kadru przesuniętego o (dx, dy) px; PNG bezstratny. Wymaga PIL.
import os
import sys
from PIL import Image, ImageDraw, ImageFont

args = sys.argv[1:]
src, dst = args[0], args[1]
opt = {'w': '480', 'h': '360', 'dx': '0', 'dy': '0', 'kolumny': '6', 'skala': '1'}
for i in range(2, len(args) - 1, 2):
    opt[args[i].lstrip('-')] = args[i + 1]
w, h, dx, dy = int(opt['w']), int(opt['h']), int(opt['dx']), int(opt['dy'])
cols = int(opt['kolumny'])
skala = float(opt['skala'])
files = sorted(f for f in os.listdir(src) if f.endswith('.png'))
try:
    font = ImageFont.truetype('arial.ttf', 16)
except OSError:
    font = ImageFont.load_default()
tiles = []
for f in files:
    im = Image.open(os.path.join(src, f)).convert('RGB')
    cx, cy = im.width // 2 + dx, im.height // 2 + dy
    im = im.crop((cx - w // 2, cy - h // 2, cx - w // 2 + w, cy - h // 2 + h))
    if skala != 1:
        im = im.resize((round(w * skala), round(h * skala)), Image.LANCZOS)
    d = ImageDraw.Draw(im)
    label = f.split('-t', 1)[1][:-4] + ' s' if '-t' in f else f
    d.text((6, 4), label, fill=(230, 230, 230), font=font)
    tiles.append(im)
if not tiles:
    sys.exit('brak kadrów')
tw, th = tiles[0].size
rows = (len(tiles) + cols - 1) // cols
sheet = Image.new('RGB', (cols * tw + (cols - 1) * 2, rows * th + (rows - 1) * 2), (40, 40, 40))
for i, t in enumerate(tiles):
    sheet.paste(t, ((i % cols) * (tw + 2), (i // cols) * (th + 2)))
os.makedirs(os.path.dirname(os.path.abspath(dst)), exist_ok=True)
sheet.save(dst)
print(dst, sheet.size)
