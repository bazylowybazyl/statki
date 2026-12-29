# -*- coding: utf-8 -*-
"""Plansza jednego poziomu biur: pas w skali (dzień, noc), karty budynków i zbliżenia.
python plansza_poziomu.py <katalog z renderami> <opis.json> <wynik.jpg>"""
import json, sys
from PIL import Image, ImageDraw, ImageFont

K, O, WY = sys.argv[1].rstrip('/') + '/', json.load(open(sys.argv[2], encoding='utf-8')), sys.argv[3]
F = lambda r, g=False: ImageFont.truetype('C:/Windows/Fonts/%s.ttf' % ('seguisb' if g else 'segoeui'), r)
W, M = 2400, 16; TLO, JASNY, SZARY = (18, 20, 24), (238, 232, 218), (168, 170, 172); 
czesci = []
def napis(t, g=26, b=False, kol=JASNY, pod=8): czesci.append(('napis', t, g, b, kol, pod))
def obraz(im): czesci.append(('obraz', im))
napis(O['tytul'], 40, True, pod=2); napis(O['opis'], 24, False, SZARY, 14)
for pora, t in (('dzien', 'Dzień'), ('noc', 'Noc')):
    im = Image.open(K + 'skala-%s.png' % pora).convert('RGB'); a, b = O['pas']; im = im.crop((0, int(im.height * a), im.width, int(im.height * b))); obraz(im.resize((W - 2 * M, im.height * (W - 2 * M) // im.width), Image.LANCZOS))
for rzad in O['rzedy']:
    kol = max(len(rzad), O.get('kolumn', 3)); w = (W - (kol + 1) * M) // kol; h = int(w * O.get('proporcja', 9 / 16)); R = Image.new('RGB', (W - 2 * M, h + 44), TLO); d = ImageDraw.Draw(R)
    for i, (plik, t) in enumerate(rzad):          # kadr przycięty do proporcji karty, bez rozciągania
        x = i * (w + M); im = Image.open(K + plik).convert('RGB'); s = max(w / im.width, h / im.height); im = im.resize((round(im.width * s), round(im.height * s)), Image.LANCZOS); u, v = (im.width - w) // 2, (im.height - h) // 2; R.paste(im.crop((u, v, u + w, v + h)), (x, 40)); r = 24
        while r > 15 and d.textlength(t, font=F(r)) > w: r -= 1
        d.text((x + 2, 4), t, font=F(r), fill=JASNY)
    obraz(R)
wys = M + sum((q[2] + 12 + q[5]) if q[0] == 'napis' else q[1].height + M for q in czesci); A = Image.new('RGB', (W, wys), TLO); d = ImageDraw.Draw(A); y = M
for q in czesci:
    if q[0] == 'napis': d.text((M, y), q[1], font=F(q[2], q[3]), fill=q[4]); y += q[2] + 12 + q[5]
    else: A.paste(q[1], (M, y)); y += q[1].height + M
A.save(WY, quality=90); print(A.size, WY)
