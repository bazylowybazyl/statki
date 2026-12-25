# PALMA NOVA: plansza kadrów miasta do reklam na ekranach → assets/terra-nova/miasto-b/reklamy.webp (2 × 4 kadry po 1280 × 256, 5:1).
#   python scripts/blender/tor21/miasto-b/hologramy/reklamy.py [projekt=<katalog obrazów projektu>] [gra=<katalog zrzutów z gry>]
# Reklamy miasta pokazują samo miasto: kadry są z obrazów projektu (`koncepcje/miasto-rozrywki/r.sh`) i ze zrzutów gry (`scripts/webgpu/miasto-b.mjs`),
# przycięte tak, żeby nie było na nich napisów. Kolejność kadrów: `PASY_OBRAZOW` w src/data/reklamyMiastaB.js. Po zmianie wystarczy ponowny zapis.
import sys
from pathlib import Path
from PIL import Image, ImageEnhance, ImageFilter
K = Path(__file__).resolve().parents[5]; par = dict(a.split('=', 1) for a in sys.argv[1:] if '=' in a)
P = Path(par.get('projekt', K.parents[1] / '.tmp/miasto-rozrywki/atrakcje/calosc')); G = Path(par.get('gra', K / '.tmp/miasto-b/zlozenie/final/palma'))
W, H = 1280, 256
KADRY = [('laguna', P / 'laguna.png', 560, 560, 1360), ('golfsztrom', P / 'sklad.png', 330, 420, 1500), ('petla', G / 'park-noc.png', 560, 610, 1280), ('plaza', P / 'promenada.png', 120, 650, 1760),
         ('palma', G / 'palma-korona.png', 150, 420, 1700), ('wir', P / 'wir_blisko-noc.png', 330, 560, 1500), ('fotele', P / 'fotel.png', 0, 690, 1920), ('wachlarz', P / 'sklad_petla-noc.png', 110, 500, 640)]
if __name__ == '__main__':
    A = Image.new('RGB', (W * 2, H * 4))
    for i, (n, f, x, y, w) in enumerate(KADRY):
        im = Image.open(f).convert('RGB').crop((x, y, x + w, y + round(w / 5))).resize((W, H), Image.LANCZOS)
        im = ImageEnhance.Color(ImageEnhance.Contrast(im.filter(ImageFilter.UnsharpMask(1.2, 60, 2))).enhance(1.06)).enhance(1.12); A.paste(im, (i % 2 * W, i // 2 * H))
    cel = K / 'assets/terra-nova/miasto-b/reklamy.webp'; A.save(cel, quality=88, method=6); print(cel, f'{cel.stat().st_size / 1024:.0f} KB', A.size)
    if 'podglad' in par: A.save(par['podglad'])
