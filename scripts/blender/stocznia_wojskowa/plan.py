# PLAN Z GÓRY I PRZEKRÓJ (kadr 6 i 7): rzut prostokątny tej samej sceny plus opisy z liczb z `miary.py`.
#   blender -b … --python render.py -- kadr=plan szer=1920      → podkład .tmp/stocznia-wojskowa/_plan.png (światło rysunkowe, nie z gry)
#   python scripts/blender/stocznia_wojskowa/plan.py            → 6-plan.png i 7-przekroj.png
import sys
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFont

sys.path.insert(0, str(Path(__file__).resolve().parent))
from miary import *

X0, X1, BG = -14.6, 19.4, 13.35                              # zakres planu: x w poziomie, górna krawędź b
SZ, WY_ = 1920, 1080
SK = SZ / (X1 - X0)                                         # px na km
px = lambda x, b: ((x - X0) * SK, (BG - b) * SK)
F = lambda r, g=False: ImageFont.truetype('C:/Windows/Fonts/' + ('bahnschrift.ttf' if g else 'segoeui.ttf'), r)
JASNY, ZLOTY, TURK, CZER = (240, 236, 226), (255, 200, 90), (90, 215, 235), (255, 120, 90)


def etykieta(d, x, b, tekst, cel=None, r=19, kol=JASNY, kotw='lm', opis=None):
    """Podpis z ciemną podkładką; `cel` (x, b): kreska do opisywanego miejsca."""
    p = px(x, b); f, f2 = F(r, True), F(r - 4); w = d.textlength(tekst, font=f); w2 = max((d.textlength(q, font=f2) for q in opis.split('\n')), default=0) if opis else 0; n = len(opis.split('\n')) if opis else 0; W, H = max(w, w2) + 16, r + 12 + n * (r + 1); x0 = p[0] - (0 if kotw[0] == 'l' else W if kotw[0] == 'r' else W / 2); y0 = p[1] - H / 2
    if cel is not None: c = px(*cel); q = (min(max(c[0], x0), x0 + W), min(max(c[1], y0), y0 + H)); d.line([q, c], fill=(*kol, 230), width=2); d.ellipse([c[0] - 4, c[1] - 4, c[0] + 4, c[1] + 4], fill=(*kol, 255))
    d.rounded_rectangle([x0, y0, x0 + W, y0 + H], 6, fill=(10, 15, 24, 205)); d.text((x0 + 8, y0 + 3), tekst, font=f, fill=(*kol, 255))
    if opis:
        for i, q in enumerate(opis.split('\n')): d.text((x0 + 8, y0 + r + 7 + i * (r + 1)), q, font=f2, fill=(205, 210, 216, 255))


def wymiar(d, a, b, tekst, r=16, kol=(200, 206, 214)):
    p, q = np.array(px(*a)), np.array(px(*b)); d.line([tuple(p), tuple(q)], fill=(*kol, 255), width=2); u = (q - p) / np.linalg.norm(q - p); n = np.array([-u[1], u[0]]) * 6
    for e in (p, q): d.line([tuple(e - n), tuple(e + n)], fill=(*kol, 255), width=2)
    f = F(r); w = d.textlength(tekst, font=f); m = (p + q) / 2; d.rounded_rectangle([m[0] - w / 2 - 5, m[1] - r / 2 - 4, m[0] + w / 2 + 5, m[1] + r / 2 + 6], 4, fill=(10, 15, 24, 225)); d.text((m[0] - w / 2, m[1] - r / 2 - 3), tekst, font=f, fill=(*kol, 255))


def strzalka(d, P, kol, w, grot=16, kresk=None):
    P = [px(*q) for q in P]
    if kresk:
        s = 0
        for a, b in zip(P[:-1], P[1:]):
            L = np.hypot(b[0] - a[0], b[1] - a[1]); 
            if int(s / kresk) % 2 == 0: d.line([a, b], fill=kol, width=w)
            s += L
    else: d.line(P, fill=kol, width=w, joint='curve')
    a, b = np.array(P[-2]), np.array(P[-1]); u = (b - a) / max(np.linalg.norm(b - a), 1e-6); n = np.array([-u[1], u[0]]); d.polygon([tuple(b + u * grot * .6), tuple(b - u * grot * .6 + n * grot * .55), tuple(b - u * grot * .6 - n * grot * .55)], fill=kol)


def plan(kat):
    im = Image.open(kat / '_plan.png').convert('RGB'); im = Image.blend(im, Image.new('RGB', im.size, (8, 12, 20)), .22); k = 2; w = Image.new('RGBA', im.size, (0, 0, 0, 0)); d = ImageDraw.Draw(w); t = droga(); strzalka(d, [tuple(q) for q in t if q[0] < 13.2] + [(13.6, 0.0)], (255, 190, 60, 255), 5, 22); strzalka(d, [(AQUILA['x'] + .9, AQUILA['b']), (-.4, 5.5), (1.6, 6.3), (3.2, 7.2), (4.3, 8.9), (WIELKA_X, 11.0), (WIELKA_X, 12.9)], (*TURK, 235), 4, 18, 14)
    strzalka(d, [(-1.2, 11.75), (-1.2, 13.0)], (*TURK, 235), 4, 18); p = px(X_GRACZA, B_GRACZA); d.ellipse([p[0] - 12, p[1] - 12, p[0] + 12, p[1] + 12], outline=(255, 190, 60, 255), width=4)
    E = lambda *a, **q: etykieta(d, *a, **q)
    E(-14.3, 12.75, 'STOCZNIA WOJSKOWA TERRA NOVY', r=30, opis='środek miasta wojskowego, km 41 329 obwodu; plan w skali, u góry kosmos, u dołu Ziemia')
    E(-9.9, 5.05, 'START GRACZA', (X_GRACZA - .1, B_GRACZA), kol=ZLOTY, r=22, kotw='mm', opis='Velox, gniazdo N1'); E(-9.6, 3.55, 'Pirs patrolowy', (-7.0, 4.7), kotw='mm', opis='5 gniazd, wieża kontroli,\npod spodem hangary myśliwców')
    E(-11.4, 10.95, 'Zbiorniki paliwa', (-10.6, 9.3), kotw='mm'); E(-4.6, 12.55, 'Pochylnia: Augusta w budowie', (-2.6, 9.0), kotw='mm', opis='5,3 km; wodowanie bokiem, prosto w kosmos'); E(1.9, 12.6, 'Szpony z torami suwnic', (.85, 11.6), kotw='mm')
    E(8.7, 12.55, 'BRAMA WIELKA', (WIELKA_X + 1.0, 11.4), kotw='mm', kol=TURK, r=22, opis='światło 2,9 × 1,9 km: Aquila i Augusta w kosmos'); E(11.9, 9.1, 'Plac gotowych sekcji', (9.9, 8.5), kotw='mm')
    E(-4.8, 3.0, 'Magazyny amunicji', (-4.85, 3.95), kotw='mm', opis='za okrągłymi grodziami'); E(-2.1, 2.05, 'Nabrzeże Aquili', (-2.4, 4.6), kotw='mm', opis='1,75 km'); E(.35, 3.0, 'Dok remontowy', (.1, 3.9), kotw='mm', opis='pancernik 0,71 km'); E(3.3, 2.75, 'Warsztat wież', (3.2, 3.95), kotw='mm', opis='kule dział na suwnicach')
    E(10.3, 4.75, 'BRAMA DO KANAŁU', (BRAMA[0] + .25, BRAMA[1] + .1), kotw='mm', kol=ZLOTY, r=22, opis='światło 860 × 560 m'); E(15.2, 6.3, 'Stacja szybkiej kolei', (STACJA, 4.9), kotw='mm', kol=TURK, r=20); E(17.4, 0.0, 'KANAŁ → port R01', None, kotw='mm', r=20, kol=ZLOTY); E(-11.6, 0.0, 'Kanał (aleja 3 km)', None, kotw='mm', r=18); E(4.4, -2.9, 'Miasto wojskowe (sylwetka, osobny projekt)', None, kotw='mm', r=18)
    wymiar(d, (POCH_X[0], 6.86), (POCH_X[1], 6.86), 'pochylnia 5,95 km'); wymiar(d, (.95, AQUILA['b'] + .36), (.95, AUGUSTA['b'] - 1.15), '2,05 km wolne'); wymiar(d, (12.6, -KANAL), (12.6, KANAL), '3,08 km'); wymiar(d, (-13.9, WIERZCH_PORTU * 0 + 1.95), (-13.9, LICO), '9,85 km'); wymiar(d, (BASEN_X[0], 9.95), (BASEN_X[1], 9.95), 'basen 13,6 km') if False else None
    x0, y = 60, SK * (BG + 3.35); y = min(y, WY_ - 34); L = 5 * SK; d.rectangle([x0 - 14, y - 40, x0 + L + 330, y + 26], fill=(10, 15, 24, 215)); [d.rectangle([x0 + i * SK, y - 6, x0 + (i + 1) * SK, y + 4], fill=(240, 236, 226, 255) if i % 2 == 0 else (90, 100, 116, 255)) for i in range(5)]; [d.text((x0 + i * SK, y - 32), f'{i} km' if i else '0', font=F(17), fill=(*JASNY, 255), anchor='ma') for i in (0, 1, 5)]
    d.line([(x0 + L + 40, y - 18), (x0 + L + 84, y - 18)], fill=(255, 190, 60, 255), width=5); d.text((x0 + L + 94, y - 31), 'droga gracza', font=F(18), fill=(*JASNY, 255)); d.line([(x0 + L + 40, y + 8), (x0 + L + 84, y + 8)], fill=(*TURK, 255), width=4); d.text((x0 + L + 94, y - 5), 'okręty kapitalne', font=F(18), fill=(*JASNY, 255))
    im = Image.alpha_composite(im.convert('RGBA'), w).convert('RGB'); im.save(kat / '6-plan.png'); print(kat / '6-plan.png')


if __name__ == '__main__':
    from warsztat import WY
    plan(WY)
