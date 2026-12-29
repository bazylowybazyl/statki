# -*- coding: utf-8 -*-
"""Arkusz budowli z gotowych renderów: python arkusz.py <wynik.png> <tytuł> <opis> <szerokość> wiersz… ; wiersz = plik|podpis[;;plik|podpis…]"""
import sys
from PIL import Image, ImageDraw, ImageFont
WY, TYT, OPIS, W = sys.argv[1], sys.argv[2], sys.argv[3], int(sys.argv[4])
CZ = lambda r, g=False: ImageFont.truetype('C:/Windows/Fonts/%s.ttf' % ('seguisb' if g else 'segoeui'), r)
M, G = 28, 14
rz = [[p.split('|') for p in w.split(';;')] for w in sys.argv[5:]]
bloki = []
for w in rz:
    im = [Image.open(p).convert('RGB') for p, _ in w]
    h = (W - 2 * M - G * (len(im) - 1)) / sum(i.width / i.height for i in im)
    bloki.append([(i.resize((round(i.width / i.height * h), round(h)), Image.LANCZOS), t) for i, (_, t) in zip(im, w)])
H = 128 + sum(b[0][0].height + 48 for b in bloki) + 6
P = Image.new('RGB', (W, H), (238, 236, 231))
d = ImageDraw.Draw(P)
d.text((M, 18), TYT, font=CZ(44, True), fill=(22, 28, 32))
d.text((M, 76), OPIS, font=CZ(25), fill=(70, 78, 84))
y = 124
for b in bloki:
    x = M
    for i, t in b:
        P.paste(i, (x, y))
        d.text((x + 2, y + i.height + 6), t, font=CZ(23), fill=(50, 58, 64))
        x += i.width + G
    y += b[0][0].height + 48
P.save(WY)
print('ARKUSZ', P.size, WY)
