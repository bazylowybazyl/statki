# Arkusze par „demo | gra” z katalogu narzędzia warp-kilwater-gra.mjs (zrzuty demo-<faza>.png i gra-<faza>.png):
#   python scripts/webgpu/warp-kilwater-arkusz.py <katalog> [--szer 1600] [--lewy demo] [--prawy gra]
# Wynik: <katalog>/para-<faza>.jpg (obok siebie, podpisy) i <katalog>/arkusz.jpg (wszystkie pary w kolumnie, pomniejszone).
import sys, os, glob
from PIL import Image, ImageDraw
d = sys.argv[1]
args = sys.argv[2:]
def opt(name, dflt):
    return args[args.index(name) + 1] if name in args else dflt
W = int(opt('--szer', '1600'))
L = opt('--lewy', 'demo')
R = opt('--prawy', 'gra')
pairs = []
for p in sorted(glob.glob(os.path.join(d, f'{R}-*.png'))):
    phase = os.path.basename(p)[len(R) + 1:-4]
    q = os.path.join(d, f'{L}-{phase}.png')
    pairs.append((phase, q if os.path.exists(q) else None, p))
rows = []
for phase, a, b in pairs:
    imgs = [Image.open(x).convert('RGB') if x else None for x in (a, b)]
    ref = imgs[1]
    h = int(ref.height * (W / 2) / ref.width)
    out = Image.new('RGB', (W, h + 22), (16, 16, 20))
    for i, im in enumerate(imgs):
        if im is None: continue
        out.paste(im.resize((W // 2, h), Image.LANCZOS), (i * (W // 2), 22))
    dr = ImageDraw.Draw(out)
    dr.text((6, 4), f'{L}: {phase}', fill=(230, 230, 230))
    dr.text((W // 2 + 6, 4), f'{R}: {phase}', fill=(230, 230, 230))
    out.save(os.path.join(d, f'para-{phase}.jpg'), quality=88)
    rows.append(out)
if rows:
    tw = W // 2
    th = sum(int(r.height / 2) for r in rows)
    sheet = Image.new('RGB', (tw, th), (0, 0, 0))
    y = 0
    for r in rows:
        rr = r.resize((tw, r.height // 2), Image.LANCZOS)
        sheet.paste(rr, (0, y)); y += rr.height
    sheet.save(os.path.join(d, 'arkusz.jpg'), quality=85)
print(len(rows), 'par')
