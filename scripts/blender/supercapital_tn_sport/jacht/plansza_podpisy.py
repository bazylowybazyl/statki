"""Składa planszę w jednej skali z rzutów zrobionych przez plansza.py i dokłada podpisy (zwykły Python z PIL).

python scripts/blender/supercapital_tn_sport/jacht/plansza_podpisy.py"""
import json
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

KON = Path(__file__).resolve().parents[4] / '.tmp' / 'blender' / 'supercapital-tn-sport' / 'jacht' / 'koncowe'
U = json.loads((KON / 'wymiary.json').read_text(encoding='utf-8'))
PX = U['px']
JASNY, SZARY, WYROZ = (236, 232, 224), (138, 156, 178), (240, 178, 120)
OPIS = {'fregata': ('Fregata', 'Terra Nova'), 'niszczyciel': ('Niszczyciel', 'Terra Nova'), 'jacht': ('Jacht „Stella Nova”', 'turystyczny, nowy'), 'bellator': ('Bellator', 'pancernik Terra Novy')}


def krój(r, gruby=False):
    f = ImageFont.truetype('C:/Windows/Fonts/bahnschrift.ttf', max(8, round(r * PX)))
    f.set_variation_by_axes([600 if gruby else 380, 100])
    return f


def podpis(d, x, y, n, kotwica, wiersze):
    d.text((x, y), OPIS[n][0], WYROZ if n == 'jacht' else JASNY, krój(17, True), anchor=kotwica + 'a')
    for i, t in enumerate(wiersze):
        d.text((x, y + (22 + 14.5 * i) * PX), t, SZARY, krój(11.5), anchor=kotwica + 'a')


g, b = (Image.open(KON / f'plansza-{n}.png').convert('RGB') for n in ('gora', 'burta'))
dol = round(78 * PX)
P = Image.new('RGB', (g.width + b.width, max(g.height, b.height) + dol), g.getpixel((3, 3)))
P.paste(g, (0, 0))
yb = max(0, (g.height - b.height) // 2)
P.paste(b, (g.width, yb))
d = ImageDraw.Draw(P)
for n, x in U['gora']['srodki'].items():
    w = U['wymiary'][n]['wymiary']
    podpis(d, x * PX, g.height + 2 * PX, n, 'm', (OPIS[n][1], f'długość {round(w[0])} m', f'szerokość {round(w[1])} m'))
for n, y in U['burta']['osie'].items():
    w = U['wymiary'][n]
    x = g.width + (40 + w['wymiary'][0]) * PX
    if n == 'bellator':
        podpis(d, x, yb + (-y - w['hi'][2] - 6) * PX, n, 'r', (f"wysokość {round(w['wymiary'][2])} m",))
    else:
        podpis(d, x + 18 * PX, yb + (-y - 16) * PX, n, 'l', (f"wysokość {round(w['wymiary'][2])} m",))
# podziałka
x1, y1 = P.width - 40 * PX, g.height + 40 * PX
d.line([(x1 - 200 * PX, y1), (x1, y1)], JASNY, max(2, round(1.4 * PX)))
for x in (x1 - 200 * PX, x1 - 100 * PX, x1):
    d.line([(x, y1 - 5 * PX), (x, y1 + 5 * PX)], JASNY, max(2, round(1.4 * PX)))
d.text((x1 - 100 * PX, y1 - 9 * PX), '200 m', JASNY, krój(13), anchor='ms')
P.save(KON / 'plansza.png')
print(P.size)
