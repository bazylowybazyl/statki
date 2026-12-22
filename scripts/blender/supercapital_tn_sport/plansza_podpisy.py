"""Składa planszę porównawczą z rzutów zrobionych przez plansza.py i dokłada podpisy (zwykły Python z PIL).

python scripts/blender/supercapital_tn_sport/plansza_podpisy.py"""
import json
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

KON = Path(__file__).resolve().parents[3] / '.tmp' / 'blender' / 'supercapital-tn-sport' / 'koncowe'
U = json.loads((KON / 'wymiary.json').read_text(encoding='utf-8'))
PX = U['px']
JASNY, SZARY = (236, 232, 224), (138, 156, 178)
OPIS = {'bellator': ('Bellator', 'pancernik Terra Novy'), 'sport': ('Nowy supercapital', 'Terra Nova, wersja sportowa'), 'mars': ('Supercapital Marsa', 'dla porównania')}


def krój(r, gruby=False):
    f = ImageFont.truetype('C:/Windows/Fonts/bahnschrift.ttf', max(8, round(r * PX)))
    f.set_variation_by_axes([600 if gruby else 380, 100])
    return f


def podpis(d, x, y, n, kotwica):
    """Trzy wiersze: nazwa, opis, długość x szerokość."""
    w = U['wymiary'][n]['wymiary']
    d.text((x, y), OPIS[n][0], JASNY, krój(40, True), anchor=kotwica + 'a')
    d.text((x, y + 50 * PX), OPIS[n][1], SZARY, krój(27), anchor=kotwica + 'a')
    d.text((x, y + 86 * PX), f'długość {round(w[0])} j., szerokość {round(w[1])} j.', SZARY, krój(27), anchor=kotwica + 'a')


g, b = (Image.open(KON / f'plansza-{n}.png').convert('RGB') for n in ('gora', 'burta'))
tlo = g.getpixel((3, 3))
dol = round(170 * PX)
wys = max(g.height + dol, b.height + dol)
P = Image.new('RGB', (g.width + b.width, wys), tlo)
P.paste(g, (0, 0))
yb = (g.height - b.height) // 2 if g.height > b.height else 0
P.paste(b, (g.width, yb))
d = ImageDraw.Draw(P)
for n, x in U['gora']['srodki'].items():
    podpis(d, x * PX, g.height + 4 * PX, n, 'm')
for n, y in U['burta']['osie'].items():
    w = U['wymiary'][n]
    gora = yb + (-y - w['hi'][2]) * PX
    dziob = g.width + (60 + w['wymiary'][0]) * PX
    podpis(d, dziob + (50 * PX if n == 'bellator' else 0), gora + (-26 if n == 'mars' else 8) * PX, n, 'l' if n == 'bellator' else 'r')
# podziałka
x1, y1 = P.width - 60 * PX, g.height + 74 * PX
d.line([(x1 - 500 * PX, y1), (x1, y1)], JASNY, max(2, round(3 * PX)))
for x in (x1 - 500 * PX, x1 - 250 * PX, x1):
    d.line([(x, y1 - 12 * PX), (x, y1 + 12 * PX)], JASNY, max(2, round(3 * PX)))
d.text((x1 - 250 * PX, y1 - 24 * PX), '500 j.', JASNY, krój(30), anchor='ms')
P.save(KON / 'plansza.png')
print(P.size)
