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


def _obrys(nazwa, x, pas, j):
    """Zarys okrętu w przekroju przy x: góra i dół w kolumnach szerokości, z siatki gry [km]."""
    import json
    from warsztat import DANE
    q = json.loads((DANE / f'{nazwa}.json').read_text(encoding='utf-8')); P = np.fromfile(DANE / f'{nazwa}.bin', '<f4', 3 * q['n']).reshape(-1, 3).astype(float); P = np.column_stack([P[:, 0], -P[:, 2], P[:, 1]]); S = P[np.abs(P[:, 0] - x) < pas]; k = np.linspace(S[:, 1].min(), S[:, 1].max(), 60); i = np.digitize(S[:, 1], k); g = [(k[n - 1], S[i == n, 2].max()) for n in range(1, 60) if (i == n).any()]; d = [(k[n - 1], S[i == n, 2].min()) for n in range(1, 60) if (i == n).any()]; return [(y * j, z * j) for y, z in g + d[::-1]]


def przekroj(kat):
    """Przekrój w poprzek przez środek pochylni i nabrzeże Aquili: co na jakiej wysokości."""
    from bryly import krzywa, zaokr
    k = 2; W_, H_ = 1920 * k, 1080 * k; im = Image.new('RGB', (W_, H_), (13, 18, 28)); d = ImageDraw.Draw(im); s = 112 * k; b0, zg = 13.2, 2.75; Q = lambda b, z: ((b0 - b) * s + 40 * k, (zg - z) * s + 150 * k); f = lambda r, g=True: ImageFont.truetype('C:/Windows/Fonts/' + ('bahnschrift.ttf' if g else 'segoeui.ttf'), r * k); wiel = lambda P, kol, obr=None, w=2: d.polygon([Q(*q) for q in P], fill=kol, outline=obr, width=w * k); lin = lambda P, kol, w=2: d.line([Q(*q) for q in P], fill=kol, width=w * k, joint='curve')
    PAN, GRA, GRF, MIN = (222, 214, 198), (44, 66, 108), (58, 64, 76), (150, 74, 44)
    for z in range(-4, 3): lin([(13.2, z), (-3.4, z)], (30, 38, 52), 1); d.text((Q(-3.42, z)[0] - 4 * k, Q(0, z)[1] - 20 * k), f'{z * 1000:+d} m' if z else 'poziom gry 0', font=f(15), fill=(120, 132, 150) if z else (255, 200, 90), anchor='ra')
    lin([(13.2, 0), (-3.4, 0)], (255, 200, 90), 2)
    wiel([tuple(q) for q in zaokr([(-3.4, WIERZCH_PORTU), (-1.95, WIERZCH_PORTU), (-1.54, -.79), (-1.54, DNO_KANALU), (1.54, DNO_KANALU), (1.54, -.79), (1.95, WIERZCH_PORTU), (3.42, -.842), (3.42, -.40), (4.36, -.40), (4.55, -.55), (4.36, -.76), (4.24, DNO), (5.42, DNO), (5.80, -.98), (5.96, -.60), (6.01, GROBLA), (6.39, GROBLA), (6.44, -.60), (6.60, -.98), (6.98, DNO), (7.05, DNO), (7.05, POCH_Z), (11.8, POCH_Z), (11.8, -1.0), (11.5, DNO + .1), (11.86, DNO - .05), (11.86, -1.95), (11.8, -2.54), (10.4, -3.9), (8.23, -3.9), (7.02, -4.35), (-3.4, -4.35)], .10, 5)[0]], GRF, (120, 130, 146))
    D = [(1.95, -.842), (2.00, -.45), (2.22, .02), (2.62, .40), (3.20, .64), (3.80, .70), (4.22, .64), (4.44, .52), (4.48, .40), (4.40, .315), (4.24, .30), (3.42, .30), (3.42, -.842)]; D = [tuple(q) for q in zaokr(D, [.02, .1, .2, .25, .25, .2, .12, .05, .04, .03, .02, 0, 0], 6)[0]]; wiel(D, PAN, (250, 246, 236)); [d.ellipse([Q(*q)[0] - 7 * k, Q(*q)[1] - 7 * k, Q(*q)[0] + 7 * k, Q(*q)[1] + 7 * k], fill=PAN) for q in krzywa(np.array([(4.43, .40), (4.26, .24), (4.06, .06), (4.00, -.12), (4.12, -.29), (4.40, -.42)]), 90)]
    S = krzywa(SZPON, 400); [d.ellipse([Q(*q)[0] - r, Q(*q)[1] - r, Q(*q)[0] + r, Q(*q)[1] + r], fill=PAN) for q, r in zip(S, np.linspace(.27, .02, 400) * s)]
    for b in TORY_SUWNIC: wiel([(b - .05, TOR_Z - .08), (b + .05, TOR_Z - .08), (b + .05, TOR_Z + .06), (b - .05, TOR_Z + .06)], (235, 160, 40)); lin([(b, TOR_Z), (b, TOR_Z + .45)], (170, 176, 186), 3)
    lin([(7.75, TOR_Z - .16), (9.75, TOR_Z - .16)], (235, 160, 40), 8); lin([(8.45, TOR_Z - .16), (8.45, .72)], (190, 196, 204), 2); G = np.load(kat / 'dane/wregi-augusta.npz'); i = int(np.argmin(np.abs(G['x'] - 60))); [wiel([(AUGUSTA['b'] + y * .003, z * .003) for y, z in G['p'][G['od'][j]:G['od'][j + 1]]], MIN, (240, 170, 120)) for j in np.nonzero(G['nr'] == i)[0]]; A = _obrys('aquila', 0, 8, .001); wiel([(AQUILA['b'] + y, z) for y, z in A], (196, 188, 172), (255, 255, 255)); A = _obrys('velox', 0, 5, .001); wiel([(B_GRACZA + y, z) for y, z in A], (255, 200, 90)); p = Q(B_GRACZA, 0); d.ellipse([p[0] - 16 * k, p[1] - 16 * k, p[0] + 16 * k, p[1] + 16 * k], outline=(255, 190, 60), width=3 * k)
    def n(b, z, t_, o=None, kol=(240, 236, 226), cel=None):
        x, y = Q(b, z)
        if cel: d.line([(x, y), Q(*cel)], fill=kol, width=2 * k); c = Q(*cel); d.ellipse([c[0] - 4 * k, c[1] - 4 * k, c[0] + 4 * k, c[1] + 4 * k], fill=kol)
        w = max(d.textlength(t_, font=f(19)), d.textlength(o, font=f(15, False)) if o else 0); h = 28 * k + (20 * k if o else 0); d.rounded_rectangle([x - w / 2 - 8 * k, y - h / 2, x + w / 2 + 8 * k, y + h / 2], 5 * k, fill=(10, 15, 24)); d.text((x, y - h / 2 + 3 * k), t_, font=f(19), fill=kol, anchor='ma')
        if o: d.text((x, y - h / 2 + 25 * k), o, font=f(15, False), fill=(200, 206, 214), anchor='ma')
    n(9.3, 2.62, 'Szpon z torami suwnic', 'wierzch +2060 m', cel=(9.5, 2.0)); n(9.9, .75, 'Augusta w budowie', '2,3 km szerokości, 1,3 km wysokości', cel=(8.9, .12)); n(9.4, -1.15, 'Pochylnia', 'wodowanie bokiem w kosmos'); n(6.2, -1.02, 'Grobla ze złotą linią', 'wierzch −560 m'); n(6.2, .42, 'Velox gracza', None, (255, 200, 90), (B_GRACZA, .03)) if False else n(6.2, 1.55, 'Droga gracza', 'po poziomie gry', (255, 200, 90), (B_GRACZA, .05)); n(4.9, 1.05, 'Aquila', '700 m szerokości', cel=(AQUILA['b'], .2)); n(2.4, 1.25, 'Grzbiet', 'magazyny, dok remontowy, warsztat wież', cel=(3.2, .5)); n(0, -.6, 'Kanał', '3080 m między ścianami'); n(9.6, -3.2, 'Ta sama krawędź co w porcie', 'lico b = 11,8 km od osi kanału'); n(-2.7, -1.5, 'Miasto', None)
    d.text((40 * k, 26 * k), 'PRZEKRÓJ W POPRZEK STOCZNI', font=f(30), fill=(240, 236, 226)); d.text((40 * k, 66 * k), 'po lewej kosmos i Słońce, po prawej Ziemia; skala jednakowa w obu kierunkach', font=f(18, False), fill=(168, 176, 190)); im.resize((1920, 1080), Image.LANCZOS).save(kat / '7-przekroj.png'); print(kat / '7-przekroj.png')


if __name__ == '__main__':
    from warsztat import WY
    if 'przekroj' not in sys.argv: plan(WY)
    przekroj(WY)
