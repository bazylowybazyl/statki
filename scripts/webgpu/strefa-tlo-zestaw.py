# Zestawienia kadrów tła strefy obok siebie (narzędzie `strefa-tlo.mjs`): python scripts/webgpu/strefa-tlo-zestaw.py
#   <katalog kadrów> <katalog wyniku> [--uklad pion|siatka|poziom] [--skala 0.5] [--tla stare,a,b,c] [--kadry 00-mapa,10-lot-pusto]
# Każde zestawienie: te same kadry wariantów z podpisem („stare | a | b | c”), PNG bezstratny. Wymaga PIL.
import os
import sys
from PIL import Image, ImageDraw, ImageFont

args = sys.argv[1:]
src, dst = args[0], args[1]
opt = {'uklad': 'siatka', 'skala': '1', 'tla': 'stare,a,b,c', 'kadry': ''}
for i in range(2, len(args) - 1, 2):
    opt[args[i].lstrip('-')] = args[i + 1]
tla = opt['tla'].split(',')
skala = float(opt['skala'])
os.makedirs(dst, exist_ok=True)
names = sorted({f.split('-', 1)[1][:-4] for f in os.listdir(src) if f.endswith('.png') and f.split('-', 1)[0] in tla})
if opt['kadry']:
    names = [n for n in names if n in opt['kadry'].split(',')]
try:
    font = ImageFont.truetype('arial.ttf', 22)
except OSError:
    font = ImageFont.load_default()
for name in names:
    ims = []
    for t in tla:
        p = os.path.join(src, f'{t}-{name}.png')
        if not os.path.exists(p):
            continue
        im = Image.open(p).convert('RGB')
        if skala != 1:
            im = im.resize((round(im.width * skala), round(im.height * skala)), Image.LANCZOS)
        d = ImageDraw.Draw(im)
        d.rectangle([0, 0, 150, 34], fill=(0, 0, 0))
        d.text((8, 5), f'tlo={t}', fill=(255, 255, 255), font=font)
        ims.append(im)
    if not ims:
        continue
    w, h = ims[0].size
    n = len(ims)
    if opt['uklad'] == 'pion':
        cols, rows = 1, n
    elif opt['uklad'] == 'poziom':
        cols, rows = n, 1
    else:
        cols, rows = 2, (n + 1) // 2
    gap = 6
    out = Image.new('RGB', (cols * w + (cols - 1) * gap, rows * h + (rows - 1) * gap), (40, 40, 40))
    for i, im in enumerate(ims):
        out.paste(im, ((i % cols) * (w + gap), (i // cols) * (h + gap)))
    out.save(os.path.join(dst, f'zestaw-{name}.png'))
    print('zestaw', name, out.size)
