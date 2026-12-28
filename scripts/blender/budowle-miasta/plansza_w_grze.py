# -*- coding: utf-8 -*-
"""Plansza ze zrzutów z gry, dzień obok nocy: python plansza_w_grze.py <wynik.png> <przedrostek zrzutów> rodzaj|podpis…

Bierze pliki `<przedrostek>dzien-<rodzaj>.png` i `<przedrostek>noc-<rodzaj>.png` (kadry bez interfejsu) i układa po dwie budowle w rzędzie."""
import sys
from PIL import Image, ImageDraw, ImageFont
WY, Z, L = sys.argv[1], sys.argv[2], [w.split('|') for w in sys.argv[3:]]
CZ = lambda r, g=False: ImageFont.truetype('C:/Windows/Fonts/%s.ttf' % ('seguisb' if g else 'segoeui'), r)
W, H, M, G, S = 620, 388, 30, 6, 26                                         # kafel, brzeg, odstęp w parze, odstęp między parami


def kafel(p):
    i = Image.open(p).convert('RGB')
    w = round(i.height * W / H)
    return i.crop(((i.width - w) // 2, 0, (i.width + w) // 2, i.height)).resize((W, H), Image.LANCZOS)


R = (len(L) + 1) // 2
P = Image.new('RGB', (2 * M + 4 * W + 2 * G + S, 118 + R * (H + 54)), (238, 236, 231))
d = ImageDraw.Draw(P)
d.text((M, 18), 'Budowle miasta Terra Nova w grze', font=CZ(46, True), fill=(22, 28, 32))
d.text((M + 2, 76), 'Zrzuty z city buildera: po lewej dzień, po prawej noc.', font=CZ(25), fill=(70, 78, 84))
for k, (n, t) in enumerate(L):
    x, y = M + (k % 2) * (2 * W + G + S), 118 + (k // 2) * (H + 54)
    for j, pora in enumerate(('dzien', 'noc')):
        P.paste(kafel(Z + '%s-%s.png' % (pora, n)), (x + j * (W + G), y))
    d.text((x + 2, y + H + 7), t, font=CZ(26, True), fill=(50, 58, 64))
P.save(WY)
print('PLANSZA', P.size, WY)
