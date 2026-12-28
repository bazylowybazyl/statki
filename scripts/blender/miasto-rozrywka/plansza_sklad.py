# -*- coding: utf-8 -*-
"""Skład planszy sylwetek rozrywki: rendery z `plansza.py` + podpisy. Zwykły Python z Pillow."""
import json, math, os, sys
from PIL import Image, ImageDraw, ImageFont
WE, PLIK = sys.argv[1], sys.argv[2]; D = json.load(open(os.path.join(WE, 'plansza.json'), encoding='utf-8')); W = 2600
F = lambda r, b=False: ImageFont.truetype('C:/Windows/Fonts/' + ('segoeuib.ttf' if b else 'segoeui.ttf'), r)
TLO, JASNY, SZARY, ZLOTY, TURKUS, LINIA = (20, 26, 36), (238, 240, 243), (158, 168, 182), (240, 190, 96), (110, 205, 216), (58, 70, 86)
NAZWY = {r: v[0] for r, v in D['spis'].items()} | {'cytadela': 'Cytadela', 'wiezowiec': 'Wieżowiec z gry', 'dom': 'Dom z gry'}
im = {n: Image.open(os.path.join(WE, n + '.png')) for n in ('makieta', 'ulica', 'gora')}; hm, hu, hg = im['makieta'].height, im['ulica'].height, im['gora'].height
MIN = list(D['spis']); mw, mh = 634, 476
Y0 = 170; Y1 = Y0 + hm + 70; Y2 = Y1 + hu + 34; Y3 = Y2 + hg + 14; Y4 = Y3 + 196; H = Y4 + 2 * (mh + 92) + 40
P = Image.new('RGB', (W, H), TLO); d = ImageDraw.Draw(P)
d.text((48, 34), 'ROZRYWKA MIASTA', font=F(52, True), fill=JASNY); d.text((48, 104), 'Osiem budowli jako bryły wstępne, w jednej skali obok domu, wieżowca i cytadeli. Wymiary w metrach.', font=F(27), fill=SZARY)
P.paste(im['makieta'].convert('RGB'), (0, Y0))


def napis(x, y, t, f, k, cien=True):
    w = d.textlength(t, font=f); x = min(max(x - w / 2, 14), W - w - 14)
    if cien: d.text((x + 2, y + 2), t, font=f, fill=(20, 26, 20))
    d.text((x, y), t, font=f, fill=k)


# makieta: podpis pod przednią krawędzią działki
el = math.radians(D['el']); pm = W / D['orto']; cx, cy, cz = D['cel']
for r, (x, y) in D['makieta'].items():
    gl = D['szer'][r][1]; X = W / 2 + (x - cx) * pm; v = (y - gl / 2 - cy) * math.sin(el) - cz * math.cos(el); Y = Y0 + hm / 2 - v * pm + 10; napis(X, Y, NAZWY[r], F(25, True), JASNY)
# z ulicy: linie wysokości; z góry
px = D['px']; d.text((48, Y1 - 48), 'Z ulicy', font=F(30, True), fill=JASNY); zg = Y1 + hu / 2 + 150 * px
for z in range(0, 301, 50):
    Y = zg - z * px; d.line((0, Y, W, Y), fill=(96, 110, 130) if z == 0 else LINIA, width=2 if z == 0 else 1)
    if z: d.text((W - 76, Y - 26), f'{z} m', font=F(18), fill=SZARY)
P.paste(im['ulica'], (0, Y1), im['ulica']); d.text((48, Y2 - 14), 'Z góry', font=F(30, True), fill=JASNY); P.paste(im['gora'], (0, Y2), im['gora'])
for r in D['kol']:
    X = (D['poz'][r] - D['x0']) * px; w, g = D['szer'][r]; q = D['spis'].get(r); y = Y3
    linie = [(NAZWY[r], F(21, True), JASNY if q else SZARY), (f'{w} × {g}', F(18), SZARY), (f'wys. {round(D["wys"][r])}', F(18), SZARY)] + ([(q[2], F(18), TURKUS)] if q else [])
    # nazwy wąskich kolumn łamią się na słowa
    n = linie[0]; sl = n[0].split(); szer = (w + 34) * px
    if d.textlength(n[0], font=n[1]) > szer and len(sl) > 1: c = max(1, len(sl) // 2); linie[0:1] = [(' '.join(sl[:c]), n[1], n[2]), (' '.join(sl[c:]), n[1], n[2])]
    else: linie.insert(0, ('', n[1], n[2]))
    for t, f, k in linie: napis(X, y, t, f, k, False); y += 29
# z bliska
for i, r in enumerate(MIN):
    X, Y = 16 + (i % 4) * (mw + 10), Y4 + (i // 4) * (mh + 92); P.paste(Image.open(os.path.join(WE, 'z-' + r + '.png')).convert('RGB').resize((mw, mh), Image.LANCZOS), (X, Y)); q = D['spis'][r]
    d.text((X + 6, Y + mh + 8), q[0], font=F(26, True), fill=JASNY); d.text((X + 6, Y + mh + 44), q[3], font=F(21), fill=SZARY)
P.save(PLIK); print('PLANSZA', PLIK, P.size)
