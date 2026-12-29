# -*- coding: utf-8 -*-
"""Składa plansze rezydencji z rendererów `rezydencje_render.py`: python rezydencje_sklad.py <katalog>

plansza-rezydencje-ulica-dzien / -noc.png — cztery kierunki na zboczu wśród zwykłych domów, jedna skala; plansza-rezydencje-karty.png — 12 budynków osobno.
"""
import json
import os
import sys
from PIL import Image, ImageDraw, ImageFont
sys.stdout.reconfigure(encoding='utf-8')
K = os.path.abspath(sys.argv[1]); TU = os.path.dirname(os.path.abspath(__file__)); CZ = lambda r, g=False: ImageFont.truetype('C:/Windows/Fonts/%s.ttf' % ('seguisb' if g else 'segoeui'), r)
t = open(os.path.join(TU, 'rezydencje.py'), encoding='utf-8').read(); E = {}
for n in ('RZUTY = {', 'SPIS = {'): a = t.index(n); b = t.index('}', a) + 1; exec(t[a:b], E)
RZUTY, SPIS = E['RZUTY'], E['SPIS']; KIER = list(SPIS); NAZWA = {'S': 'mała', 'M': 'średnia', 'L': 'duża'}; OSOB = {8: '8 osób', 24: '24 osoby', 45: '45 osób'}; liczba = lambda v: ('%g' % v).replace('.', ',')


def ulica(pora):
    I = [(k, json.load(open(os.path.join(K, 'ulica-%s.json' % k), encoding='utf-8')), Image.open(os.path.join(K, 'ulica-%s-%s.png' % (k, pora))).convert('RGB')) for k in KIER]; noc = pora == 'noc'; TLO, JAS, SRE, ZL = ((13, 18, 24), (240, 243, 245), (176, 190, 200), (255, 205, 130)) if noc else ((236, 238, 238), (12, 18, 22), (70, 80, 86), (130, 78, 0))
    W = I[0][2].width + 60; NAG = 104; H = 176 + sum(i.height + NAG for *_, i in I) + 20; P = Image.new('RGB', (W, H), TLO); d = ImageDraw.Draw(P)
    d.text((30, 18), 'Rezydencje patrycjuszy: cztery kierunki' + (' nocą' if noc else ''), font=CZ(56, True), fill=JAS); d.text((32, 96), 'Ta sama dzielnica na zboczu, widok z kamery gry, jedna skala. Dookoła zwykłe bloki, szeregowce i kwartały Terra Novy.', font=CZ(29), fill=SRE); y = 160
    for nr, (k, J, im) in enumerate(I):
        a = '%d. %s' % (nr + 1, SPIS[k][0]); d.text((30, y + 18), a, font=CZ(42, True), fill=ZL); d.text((30 + d.textlength(a, font=CZ(42, True)) + 22, y + 32), SPIS[k][1], font=CZ(29), fill=JAS); y += NAG; P.paste(im, (30, y)); px = J['px']
        for m in J['miejsca']:
            if '-' not in m['k']: continue
            r = m['k'].split('-')[1]; tx = '%s, %s' % (NAZWA[r], OSOB[RZUTY[r][2]]); f = CZ(25, True); w = d.textlength(tx, font=f); cx = 30 + (m['x'] + 7) * px; yy = y + im.height - 40 if r != 'L' else y + 10; d.rounded_rectangle((cx - w / 2 - 12, yy - 2, cx + w / 2 + 12, yy + 34), 8, fill=(0, 92, 106)); d.text((cx - w / 2, yy), tx, font=f, fill=(255, 255, 255))
        y += im.height
    f = os.path.join(K, 'plansza-rezydencje-ulica-%s.png' % pora); P.save(f); print(f, P.size)


def karty():
    """12 budynków osobno: duży dzień, pod nim podpis i mała noc (niczego nie zasłania)."""
    w, h, gora = 880, 560, 64; mw, mh = 430, 296; NAG, POD, G = 92, mh + 26, 150; P = Image.new('RGB', (3 * w + 40, G + 4 * (NAG + h + POD)), (236, 238, 238)); d = ImageDraw.Draw(P)
    d.text((30, 16), 'Rezydencje patrycjuszy z bliska', font=CZ(56, True), fill=(12, 18, 22)); d.text((32, 92), 'Każdy kierunek na trzech działkach, w dzień i w nocy. Skale są różne.', font=CZ(29), fill=(70, 80, 86)); y = G
    for nr, k in enumerate(KIER):
        a = '%d. %s' % (nr + 1, SPIS[k][0]); d.text((30, y + 16), a, font=CZ(42, True), fill=(130, 78, 0)); d.text((30 + d.textlength(a, font=CZ(42, True)) + 22, y + 30), SPIS[k][1], font=CZ(29), fill=(12, 18, 22)); y += NAG
        for i, r in enumerate('SML'):
            x = 10 + i * (w + 10); D, N = (Image.open(os.path.join(K, 'karta-%s-%s-%s.png' % (k, r, p))).convert('RGB') for p in ('dzien', 'noc')); dl, gl, n = RZUTY[r]
            P.paste(D.crop((0, gora, w, gora + h)), (x, y))
            P.paste(N.crop((0, gora - 40, w - 24, 622)).resize((mw, mh), Image.LANCZOS), (x + w - mw, y + h + 8))          # róg karty (skrawek tła za zboczem) odcięty
            d.text((x + 14, y + h + 14), '%s działka' % NAZWA[r].capitalize(), font=CZ(36, True), fill=(0, 92, 106)); d.text((x + 14, y + h + 62), '%s × %s m' % (liczba(dl), liczba(gl)), font=CZ(29), fill=(70, 80, 86)); d.text((x + 14, y + h + 100), OSOB[n], font=CZ(29), fill=(12, 18, 22))
        y += h + POD
    f = os.path.join(K, 'plansza-rezydencje-karty.png'); P.save(f); print(f, P.size)


for p in ('dzien', 'noc'):
    if all(os.path.exists(os.path.join(K, 'ulica-%s-%s.png' % (k, p))) for k in KIER): ulica(p)
if all(os.path.exists(os.path.join(K, 'karta-%s-%s-noc.png' % (k, r))) for k in KIER for r in 'SML'): karty()
