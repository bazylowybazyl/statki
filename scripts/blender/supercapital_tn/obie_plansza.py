"""Składa planszę z ujęć obie.py: dwie kolumny (propozycja 1 i 2), a pod nimi wszystkie okręty w jednej skali z podpisami.

python scripts/blender/supercapital_tn/obie_plansza.py [widoki=dziob,gra,burta,rufa]
"""
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

OUT = Path(__file__).resolve().parents[3] / '.tmp' / 'blender' / 'supercapital-tn' / 'out'
OPC = dict(a.split('=', 1) for a in sys.argv[1:] if '=' in a)
WID = OPC.get('widoki', 'dziob,gra,burta,rufa').split(',')
TLO, JASNY, SZARY = (9, 12, 20), (236, 232, 222), (150, 158, 172)
SZ, ODST, GORA = 1200, 14, 74


def czcionka(n):
    for f in ('bahnschrift.ttf', 'segoeui.ttf', 'arial.ttf'):
        try:
            return ImageFont.truetype('C:/Windows/Fonts/' + f, n)
        except OSError:
            pass
    return ImageFont.load_default()


def kolumny():
    obr = [[Image.open(OUT / f'obie-{m}-{w}.png').convert('RGB') for m in ('ptak', 'sport')] for w in WID]
    obr = [[o.resize((SZ, round(o.height * SZ / o.width)), Image.LANCZOS) if o.width != SZ else o for o in r] for r in obr]
    P = Image.new('RGB', (2 * SZ + 3 * ODST, GORA + sum(r[0].height + ODST for r in obr)), TLO)
    d = ImageDraw.Draw(P)
    for i, t in enumerate(('1  •  „ptak”', '2  •  sportowa')):
        d.text((ODST + i * (SZ + ODST) + SZ / 2, GORA / 2), t, JASNY, czcionka(38), 'mm')
    y = GORA
    for r in obr:
        for i, o in enumerate(r):
            P.paste(o, (ODST + i * (SZ + ODST), y))
        y += r[0].height + ODST
    P.save(OUT / 'obie.png')
    print('obie.png', P.size)


def zestaw():
    r = Image.open(OUT / 'obie-zestaw4.png').convert('RGB')
    o = Image.new('RGB', (r.width, r.height + round(r.width * .055)), r.getpixel((r.width // 2, r.height - 2)))
    o.paste(r, (0, 0))                                      # pas na podpisy pod okrętami
    d = ImageDraw.Draw(o)
    f, g = czcionka(max(15, o.width // 62)), czcionka(max(12, o.width // 90))
    skala = o.width / 2700
    for x, t, p in ((-1210, 'Bellator', 'pancernik, dla skali'), (-690, 'Propozycja 1', '„ptak”'), (70, 'Propozycja 2', 'sportowa'), (830, 'Mars', 'supercapital')):
        px = (x + 85) * skala + o.width / 2
        d.text((px, o.height - o.width * .038), t, JASNY, f, 'mm')
        d.text((px, o.height - o.width * .018), p, SZARY, g, 'mm')
    o.save(OUT / 'obie-skala.png')
    print('obie-skala.png', o.size)


if OPC.get('co', 'obie,skala').find('obie') >= 0:
    kolumny()
if 'skala' in OPC.get('co', 'obie,skala'):
    zestaw()
