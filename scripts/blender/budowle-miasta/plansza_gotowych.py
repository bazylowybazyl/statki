# -*- coding: utf-8 -*-
"""PLANSZA GOTOWYCH BUDOWLI w jednej skali, z plików gry (`dema/budynki-miasta/tn2/`).

  blender --factory-startup -b --python scripts/blender/budowle-miasta/plansza_gotowych.py -- <katalog> [noc]      — pasy
  python scripts/blender/budowle-miasta/plansza_gotowych.py <katalog> [noc]                                       — podpisy i plansza
"""
import json
import math
import os
import sys
TU = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, TU)
PX, KAT, EL, ODSTEP, MARG, POLE = 4.4, 35.0, 35.0, 9.0, 9.0, 74.0     # pikseli na metr, obrót działek i wysokość kamery [°], odstępy [m], najwęższe pole pod podpis
PASY = (
    ('energia', 'Energia', (('turbina', 'Turbina wiatrowa', 'głowica staje do wiatru'), ('mala-elektrownia', 'Mała elektrownia', 'pewny prąd na start'),
        ('farma-sloneczna', 'Farma słoneczna', 'panele idą za Słońcem'), ('magazyn-energii', 'Magazyn energii', 'paski pokazują naładowanie'))),
    ('woda', 'Woda i roboty', (('ujecie-wody', 'Ujęcie wody', 'woda z rzeki'), ('oczyszczalnia', 'Oczyszczalnia', 'odzyskuje wodę ze ścieków'), ('baza-robotow', 'Baza robotów', 'miejsca i ładowarki robotów'))),
    ('uslugi', 'Usługi', (('przychodnia', 'Przychodnia', 'krzyż z zieloną linią'), ('posterunek', 'Posterunek', 'tarcza z gwiazdą'), ('szkola', 'Szkoła', 'otwarta książka'), ('uczelnia', 'Uczelnia', 'biret, książki i atom'))),
    ('wladza', 'Władza, pieniądze, transport', (('ratusz', 'Ratusz', 'zegar i sala obrad'), ('bank', 'Bank', 'stos monet'), ('stacja-aut', 'Stacja aut latających', 'drzewo z lądowiskami'),
        ('port-kolonistow', 'Port kolonistów', 'prom przywozi mieszkańców'))),
)
noc = 'noc' in sys.argv
KOL = lambda k: k + ('-noc' if noc else '')

if '--' in sys.argv:
    from tn_obraz import TN2, Scena
    OUT = sys.argv[sys.argv.index('--') + 1]
    s_, c_ = math.sin(KAT * math.pi / 180), math.cos(KAT * math.pi / 180)
    se, ce = math.sin(EL * math.pi / 180), math.cos(EL * math.pi / 180)
    for klucz, _, lista in PASY:
        x, gora, dol, opis = 0.0, 0.0, 0.0, []
        s = Scena(noc=noc, probki=32, slonce=(46, 222))
        s.teren(bok=2400)
        for n, _, _ in lista:
            J = json.load(open(os.path.join(TN2, 'tn-bo-%s.json' % n), encoding='utf-8'))
            dl, gl = J['dzialka']
            wid, gleb = dl * c_ + gl * s_, dl * s_ + gl * c_
            pole = max(wid, POLE)
            s.model('tn-bo-' + n, x=x + wid / 2, y=0, obrot=KAT, czas=20.6, scena=7 if n == 'magazyn-energii' else 1 if n == 'port-kolonistow' else 0)
            h = {'stacja-aut': 45}.get(n) or J['wysokoscBezPary']      # bez taksówek krążących nad stacją
            gora, dol = max(gora, gleb / 2 * se, h * ce + gleb / 2 * se * 0.6), min(dol, -gleb / 2 * se)
            opis.append(dict(x=x, dl=dl, gl=gl, h=round(h)))
            x += pole + ODSTEP
        W, H = x - ODSTEP + 2 * MARG, gora - dol + 2 * MARG
        cel_v = (gora + dol) / 2                            # środek kadru w pionie obrazu: v = y·sin(el) + z·cos(el)
        s.kadr(os.path.join(OUT, 'gotowe-%s.png' % KOL(klucz)), cel=(W / 2 - MARG, cel_v / se, 0), odl=900, az=270, el=EL, orto=W, rozm=(round(W * PX), round(H * PX)))
        json.dump(opis, open(os.path.join(OUT, 'gotowe-%s.json' % KOL(klucz)), 'w', encoding='utf-8'))
else:
    from PIL import Image, ImageDraw, ImageFont
    K = sys.argv[1]
    CZ = lambda r, g=False: ImageFont.truetype('C:/Windows/Fonts/%s.ttf' % ('seguisb' if g else 'segoeui'), r)
    ob = [(t, l, json.load(open(os.path.join(K, 'gotowe-%s.json' % KOL(k)), encoding='utf-8')), Image.open(os.path.join(K, 'gotowe-%s.png' % KOL(k))).convert('RGB')) for k, t, l in PASY]
    W = max(i.width for *_, i in ob) + 80
    P = Image.new('RGB', (W, 170 + sum(i.height + 176 for *_, i in ob)), (238, 236, 231))
    d = ImageDraw.Draw(P)
    d.text((40, 24), 'Budowle miasta Terra Nova: piętnaście gotowych', font=CZ(54, True), fill=(22, 28, 32))
    d.text((42, 96), 'Wszystkie w jednej skali. Rendery w Blenderze z plików gry, nie zrzuty z gry.', font=CZ(30), fill=(70, 78, 84))
    y = 160
    for t, l, J, im in ob:
        d.text((40, y), t, font=CZ(36, True), fill=(120, 78, 12))
        P.paste(im, (40, y + 52))
        for (n, nazwa, opis), b in zip(l, J):
            x = 40 + (MARG + b['x']) * PX
            d.text((x, y + 58 + im.height), nazwa, font=CZ(30, True), fill=(22, 28, 32))
            d.text((x, y + 94 + im.height), '%d × %d m, %d m wysokości' % (b['dl'], b['gl'], b['h']), font=CZ(24), fill=(70, 78, 84))
            d.text((x, y + 122 + im.height), opis, font=CZ(24), fill=(70, 78, 84))
        y += im.height + 176
    P.save(os.path.join(K, KOL('plansza-gotowych') + '.png'))
    print('PLANSZA', P.size)
