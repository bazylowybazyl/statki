# Plansze porównawcze: dziś | po zmianie, te same kadry.   python plansze.py
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont
R = Path(__file__).resolve().parents[5] / '.tmp/miasto-rozrywki'; A = R / 'atrakcje/palma'; F = lambda s: ImageFont.truetype('C:/Windows/Fonts/segoeui.ttf', s)
def stary(n): return next((p for p in (A / 'dzis/kadry' / f'{n}.png', R / 'projekt/kadry' / f'{n}.png') if p.exists()), None)
def plansza(plik, tytul, wiersze, w=1200):
    """wiersze: (nazwa kadru, podpis, wycinek (x0, y0, x1, y1) w ułamkach albo None)"""
    q = []
    for n, pod, c in wiersze:
        c = c or (0, 0, 1, 1); P = [stary(n), A / 'nowa/kadry' / f'{n}.png']
        if not all(p and p.exists() for p in P): print('brak', n); continue
        im = [Image.open(p).convert('RGB') for p in P]; im = [i.crop((int(c[0] * i.width), int(c[1] * i.height), int(c[2] * i.width), int(c[3] * i.height))) for i in im]; h = round(w * im[0].height / im[0].width); q.append((pod, [i.resize((w, h), Image.LANCZOS) for i in im], h))
    W = 2 * w + 60; out = Image.new('RGB', (W, 90 + sum(h + 62 for *_, h in q)), (13, 17, 24)); d = ImageDraw.Draw(out); d.text((20, 20), tytul, (240, 240, 236), F(38)); y = 90
    for pod, im, h in q:
        for i, t in enumerate(('dziś', 'nowa')): d.text((20 + i * (w + 20), y + 6), f'{pod}: {t}', (206, 214, 224), F(28)); out.paste(im[i], (20 + i * (w + 20), y + 48))
        y += h + 62
    out.save(A / plik, quality=90); print(plik, out.size)
plansza('porownanie-z-gory.jpg', 'Palma z góry', [('z_gory', 'Kadr z projektu', None), ('prosto_z_gory', 'Prosto z góry', None), ('z_gory-noc', 'Noc', None)])
plansza('porownanie-z-kanalu.jpg', 'Palma z kanału (kadry gry)', [('po_rampie', 'x = 1,5 km', None), ('6_km_dalej', 'x = 7,5 km', None), ('12_km_skret', 'x = 12 km, kamera obrócona o 24°', None)])
plansza('porownanie-z-kanalu-zblizenie.jpg', 'Palma z kanału: wycinki tych samych kadrów', [('po_rampie', 'x = 1,5 km', (.58, .06, .90, .30)), ('6_km_dalej', 'x = 7,5 km', (.62, .06, 1., .345)), ('12_km_skret', 'x = 12 km', (.60, .08, 1., .38)), ('po_rampie-noc', 'x = 1,5 km, noc', (.58, .06, .90, .30)), ('6_km_dalej-noc', 'x = 7,5 km, noc', (.62, .06, 1., .345))])
plansza('porownanie-z-boku.jpg', 'Palma z boku', [('z_boku', 'Dzień', None), ('z_boku-noc', 'Noc', None)])
