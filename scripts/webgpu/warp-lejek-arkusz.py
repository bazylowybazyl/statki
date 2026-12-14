# Arkusze zrzutów dema „Warp — lejek ze śladem” (scripts/webgpu/warp-lejek-demo.mjs → <katalog>/*.png).
#   python scripts/webgpu/warp-lejek-arkusz.py <katalog> [--szer 640] [--obraz lejek|bryla]
# Składa:
#  • arkusz-<obraz>.jpg — 3 sceny (wiersze) × 3 pozy kamery (kolumny: zablokowana, od tyłu, z boku), obraz lejek / tafla;
#  • pary.jpg — pary tafla | lejek z pozy zablokowanej (ta sama klatka), wiersz na chwilę;
#  • przebieg-<kamera>.jpg — seria klatek jednego skoku (siatka po 5).
import sys, os, glob
from PIL import Image, ImageDraw, ImageFont

def czcionka(r):
    for f in ('C:/Windows/Fonts/segoeui.ttf', 'C:/Windows/Fonts/arial.ttf'):
        if os.path.exists(f):
            return ImageFont.truetype(f, r)
    return ImageFont.load_default()

def siatka(pliki, kolumny, szer, podpisy, wyj):
    if not pliki:
        return
    obr = [Image.open(p).convert('RGB') for p in pliki]
    w0, h0 = obr[0].size
    h = int(szer * h0 / w0)
    wiersze = (len(obr) + kolumny - 1) // kolumny
    pas = 22
    A = Image.new('RGB', (kolumny * szer, wiersze * (h + pas)), (8, 10, 14))
    d = ImageDraw.Draw(A)
    f = czcionka(14)
    for i, im in enumerate(obr):
        x, y = (i % kolumny) * szer, (i // kolumny) * (h + pas)
        A.paste(im.resize((szer, h), Image.LANCZOS), (x, y + pas))
        d.text((x + 6, y + 3), podpisy[i], fill=(200, 215, 225), font=f)
    A.save(wyj, quality=90)
    print('arkusz', wyj)

def main():
    kat = sys.argv[1]
    szer = int(sys.argv[sys.argv.index('--szer') + 1]) if '--szer' in sys.argv else 640
    nowy = sys.argv[sys.argv.index('--obraz') + 1] if '--obraz' in sys.argv else 'lejek'
    sceny = [('prosty', 'Skok prosty'), ('luk', 'Skok z omijaniem planety'), ('przelot', 'Przelot obok planety')]
    kamery = [('zablokowana', 'zablokowana'), ('tyl', 'od tyłu'), ('bok', 'z boku')]
    for obraz in (nowy, 'tafla'):
        pl, po = [], []
        for s, sn in sceny:
            for k, kn in kamery:
                p = os.path.join(kat, f'arkusz-{s}-{k}-{obraz}.png')
                if os.path.exists(p):
                    pl.append(p); po.append(f'{sn} · {kn} · {obraz}')
        siatka(pl, 3, szer, po, os.path.join(kat, f'arkusz-{obraz}.jpg'))
    pary = sorted(glob.glob(os.path.join(kat, 'para-*-tafla.png')))
    pl, po = [], []
    for p in pary:
        q = p.replace('-tafla.png', f'-{nowy}.png')
        if os.path.exists(q):
            n = os.path.basename(p)[5:-10]
            pl += [p, q]; po += [f'{n} · tafla (dziś)', f'{n} · {nowy}']
    siatka(pl, 2, szer, po, os.path.join(kat, 'pary.jpg'))
    for ob in (nowy, 'tafla'):
        pl, po = [], []
        for ch in ('ladowanie', 'kop', 'wyjscie', 'hamowanie'):
            for k, kn in (('zablokowana', 'zablokowana'), ('tyl', 'od tyłu'), ('bok', 'z boku')):
                p = os.path.join(kat, f'wejscie-{ch}-{k}-{ob}.png')
                if os.path.exists(p):
                    pl.append(p); po.append(f'{ch} · {kn} · {ob}')
        siatka(pl, 3, szer, po, os.path.join(kat, f'wejscie-{ob}.jpg'))
    for k in ('zablokowana', 'tyl'):
        pl = sorted(glob.glob(os.path.join(kat, f'przebieg-{k}-*.png')))
        siatka(pl, 5, max(320, szer // 2), [os.path.basename(p)[:-4] for p in pl], os.path.join(kat, f'przebieg-{k}.jpg'))
    z = [os.path.join(kat, n) for n in ('zaslanianie-tafla.png', f'zaslanianie-{nowy}.png', f'zaslanianie-{nowy}-bez-statku.png') if os.path.exists(os.path.join(kat, n))]
    siatka(z, 3, szer, [os.path.basename(p)[:-4] for p in z], os.path.join(kat, 'zaslanianie.jpg'))

main()
