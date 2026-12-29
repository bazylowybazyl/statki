# PLAN Z GÓRY I PRZEKRÓJ (kadr 6 i 7): rzut prostokątny tej samej sceny plus opisy z liczb z `miary.py`.
#   blender -b … --python render.py -- kadr=plan szer=1920      → podkład .tmp/stocznia-wojskowa/_plan.png (światło rysunkowe, nie z gry)
#   python scripts/blender/stocznia_wojskowa/plan.py            → 6-plan.png i 7-przekroj.png
import sys
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFont

sys.path.insert(0, str(Path(__file__).resolve().parent))
import warsztat                                                     # noqa: F401  (ścieżki)
from miary import *

X0, X1, BG = PLAN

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


def wymiar(d, a, b, tekst, gdzie=.5, r=16, kol=(225, 230, 236)):
    p, q = np.array(px(*a)), np.array(px(*b)); d.line([tuple(p), tuple(q)], fill=(*kol, 255), width=2); u = (q - p) / np.linalg.norm(q - p); n = np.array([-u[1], u[0]]) * 6
    for e in (p, q): d.line([tuple(e - n), tuple(e + n)], fill=(*kol, 255), width=2)
    f = F(r); w = d.textlength(tekst, font=f); m = p + (q - p) * gdzie; d.rounded_rectangle([m[0] - w / 2 - 5, m[1] - r / 2 - 4, m[0] + w / 2 + 5, m[1] + r / 2 + 6], 4, fill=(10, 15, 24, 225)); d.text((m[0] - w / 2, m[1] - r / 2 - 3), tekst, font=f, fill=(*kol, 255))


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
    im = Image.open(kat / '_plan.png').convert('RGB'); im = Image.blend(im, Image.new('RGB', im.size, (8, 12, 20)), .22); k = 2; w = Image.new('RGBA', im.size, (0, 0, 0, 0)); d = ImageDraw.Draw(w); t = droga(); strzalka(d, [tuple(q) for q in t if q[0] < 13.2] + [(13.6, 0.0)], (255, 190, 60, 255), 5, 22); strzalka(d, [tuple(q) for q in droga_kapitalna() if q[0] > AQUILA['x'] + .9 and q[1] < 12.9], (*TURK, 235), 4, 18, 14)
    strzalka(d, [(-1.2, 11.75), (-1.2, 13.0)], (*TURK, 235), 4, 18); p = px(X_GRACZA, B_GRACZA); d.ellipse([p[0] - 12, p[1] - 12, p[0] + 12, p[1] + 12], outline=(255, 190, 60, 255), width=4)
    E = lambda *a, **q: etykieta(d, *a, **q)
    E(-10.6, 5.35, 'START GRACZA', (X_GRACZA - .1, B_GRACZA), kol=ZLOTY, r=22, kotw='mm', opis='Velox, gniazdo N1'); E(-10.7, 3.75, 'Pirs patrolowy', (-7.0, 4.7), kotw='mm', opis='5 gniazd, wieża kontroli,\npod spodem hangary myśliwców')
    E(-11.4, 11.0, 'Zbiorniki paliwa', (-10.6, 9.3), kotw='mm'); E(-6.9, 8.95, 'Pochylnia', (-3.6, 8.2), kotw='mm', opis='Augusta w budowie, 5,3 km,\nwodowanie bokiem w kosmos'); E(-6.6, 10.6, 'Szpony z suwnicami', (-4.5, 10.6), kotw='mm')
    E(13.9, 10.75, 'Wieża obrony', (BATERIE[2] + .5, 11.8), kotw='mm', opis='kula na górze i taka sama na dole')
    E(8.6, 12.45, 'BRAMA WIELKA', (WIELKA_X + 1.0, 11.4), kotw='mm', kol=TURK, r=22, opis='światło 2,9 × 1,9 km, tędy Aquila wychodzi w kosmos'); E(14.9, 7.75, 'Plac sekcji i płyt', (11.0, 6.8), kotw='mm')
    E(-4.9, 3.0, 'Magazyny amunicji', (-4.85, 3.95), kotw='mm', opis='za okrągłymi grodziami'); E(-2.1, 1.95, 'Nabrzeże Aquili', (-2.4, 4.6), kotw='mm', opis='1,75 km'); E(.35, 3.0, 'Dok remontowy', (.1, 3.9), kotw='mm', opis='pancernik 0,71 km'); E(3.75, 2.75, 'Warsztat wież', (2.6, 3.95), kotw='mm', opis='kule dział na suwnicach')
    E(10.4, 9.25, 'BRAMA DO KANAŁU', (BRAMA[0] + .1, BRAMA[1] + .1), kotw='mm', kol=ZLOTY, r=22, opis='światło 860 × 560 m'); E(15.9, 5.9, 'Stacja szybkiej kolei', (STACJA + 1.6, 4.8), kotw='mm', kol=TURK, r=20); E(16.9, .75, 'KANAŁ, do portu R01', None, kotw='mm', r=20, kol=ZLOTY); E(-11.6, 0.0, 'Kanał, aleja 3 km', None, kotw='mm', r=18); E(6.0, -2.55, 'Miasto wojskowe: tylko sylwetka, osobny projekt', None, kotw='mm', r=18)
    wymiar(d, (POCH_X[0], 6.86), (POCH_X[1], 6.86), 'pochylnia 6,05 km', .30); wymiar(d, (.9, AQUILA['b'] + .35), (.9, AUGUSTA['b'] - 1.15), '1,48 km wolne', .80); wymiar(d, (13.4, -KANAL), (13.4, KANAL), '3,08 km', .22); wymiar(d, (-14.3, 1.95), (-14.3, LICO), '9,85 km', .5)
    y0 = WY_ - 96; d.rectangle([0, y0, SZ, WY_], fill=(9, 13, 21, 238)); d.text((28, y0 + 10), 'STOCZNIA WOJSKOWA TERRA NOVY', font=F(34, True), fill=(*JASNY, 255)); d.text((28, y0 + 56), 'środek miasta wojskowego, km 41 329 obwodu; u góry kosmos, u dołu Ziemia', font=F(19), fill=(178, 186, 198, 255))
    x0, y = 860, y0 + 58; [d.rectangle([x0 + i * SK, y - 6, x0 + (i + 1) * SK, y + 6], fill=(240, 236, 226, 255) if i % 2 == 0 else (90, 100, 116, 255)) for i in range(5)]; [d.text((x0 + i * SK, y - 34), f'{i} km' if i else '0', font=F(17), fill=(*JASNY, 255), anchor='ma') for i in (0, 1, 5)]
    for k, (kol, t_) in enumerate((((255, 190, 60), 'droga gracza'), (TURK, 'okręty kapitalne, prosto w kosmos'))): yy = y0 + 30 + k * 34; d.line([(1300, yy), (1350, yy)], fill=(*kol, 255), width=5); d.text((1364, yy - 13), t_, font=F(20), fill=(*JASNY, 255))
    im = Image.alpha_composite(im.convert('RGBA'), w).convert('RGB'); im.save(kat / '6-plan.png'); print(kat / '6-plan.png')


def _obrys(nazwa, x, pas, j, gladz=0):
    """Zarys okrętu w przekroju przy x: góra i dół w kolumnach szerokości, z siatki gry [km]. `gladz`: o tyle kolumn w bok sięga obwiednia, żeby wnęki nie szarpały zarysu."""
    import json
    from warsztat import DANE
    q = json.loads((DANE / f'{nazwa}.json').read_text(encoding='utf-8')); P = np.fromfile(DANE / f'{nazwa}.bin', '<f4', 3 * q['n']).reshape(-1, 3).astype(float); P = np.column_stack([P[:, 0], -P[:, 2], P[:, 1]]); S = P[np.abs(P[:, 0] - x) < pas]; k = np.linspace(S[:, 1].min(), S[:, 1].max(), 60); i = np.digitize(S[:, 1], k); g = [(k[n - 1], S[i == n, 2].max()) for n in range(1, 60) if (i == n).any()]; d = [(k[n - 1], S[i == n, 2].min()) for n in range(1, 60) if (i == n).any()]; o = lambda q, f: [(y, f(z for _, z in q[max(0, n - gladz):n + gladz + 1])) for n, (y, _) in enumerate(q)]; g, d = o(g, max), o(d, min); return [(y * j, z * j) for y, z in g + d[::-1]]


def przekroj(kat):
    """Przekrój w poprzek ringu przez środek pochylni, kanał i wylot alei. Stocznia stoi na górnej krawędzi, a miasto na lądzie: na ścianie zwróconej ku Ziemi, dachami w jej stronę."""
    from bryly import krzywa, zaokr
    k = 2; W_, H_ = 1920 * k, 1080 * k; im = Image.new('RGB', (W_, H_), (13, 18, 28)); d = ImageDraw.Draw(im); s = 69 * k; b0, zg = 13.4, 2.75; Q = lambda b, z: ((b0 - b) * s + 40 * k, (zg - z) * s + 150 * k); f = lambda r, g=True: ImageFont.truetype('C:/Windows/Fonts/' + ('bahnschrift.ttf' if g else 'segoeui.ttf'), r * k); wiel = lambda P, kol, obr=None, w=2: d.polygon([Q(*q) for q in P], fill=kol, outline=obr, width=w * k); lin = lambda P, kol, w=2: d.line([Q(*q) for q in P], fill=kol, width=w * k, joint='curve')
    PAN, GRA, GRF, MIN = (222, 214, 198), (44, 66, 108), (58, 64, 76), (150, 74, 44)
    for z in range(-10, 3, 2): lin([(13.2, z), (-13.3, z)], (30, 38, 52), 1); d.text((Q(-13.32, z)[0] - 4 * k, Q(0, z)[1] - 20 * k), f'{z * 1000:+d} m' if z else 'poziom gry 0', font=f(15), fill=(120, 132, 150) if z else (255, 200, 90), anchor='ra')
    lin([(13.2, 0), (-13.3, 0)], (255, 200, 90), 2)
    RING = [(-6.0, -1.0), (-5.86, WIERZCH_PORTU), (-1.95, WIERZCH_PORTU), (-1.54, -.79), (-1.54, DNO_KANALU), (1.54, DNO_KANALU), (1.54, -.79), (1.95, WIERZCH_PORTU), (3.42, -.842), (3.42, -.40), (4.36, -.40), (4.55, -.55), (4.42, -.76), (4.455, DNO), (5.42, DNO), (5.80, -.98), (5.96, -.60), (6.01, GROBLA), (6.39, GROBLA), (6.44, -.60), (6.53, -.98), (6.60, DNO), (6.72, DNO), (6.72, POCH_Z), (10.50, POCH_Z), (10.50, -.78), (10.95, -.95), (11.1, -1.02), (11.95, -1.02), (12.0, -2.3), (11.4, -2.8), (10.4, -3.9), (8.23, -3.9), (7.02, -4.35), (4.0, -4.6), (4.0, -10.9), (-6.0, -10.9)]
    LAS = np.random.default_rng(8); y = -4.7                                                                    # miasto rośnie z lądu w prawo: nabrzeża i doki, dalej kwartały i wieże
    while y > -10.7: g_ = LAS.uniform(.16, .34); h = LAS.uniform(.25, .5) if y > -6.4 else LAS.uniform(.45, 1.1) * (2.3 if LAS.random() > .86 else 1); wiel([(-6.0, y), (-6.0 - h, y), (-6.0 - h, y - g_), (-6.0, y - g_)], (92, 98, 112), (150, 158, 172), 1); y -= g_ + LAS.uniform(.05, .13)
    wiel([tuple(q) for q in zaokr(RING, .10, 5)[0]], GRF, (120, 130, 146)); lin([(-6.0, -4.33), (-6.0, -10.9)], (110, 160, 90), 5)
    T = krzywa(np.array([(B_GRACZA, 0), (0, 0), (-5.4, 0), (-7.9, -.9), (-8.9, -3.4), (-8.6, -6.4), (-8.3, -10.6)]), 120); [lin(T[i:i + 3], (255, 200, 90), 3) for i in range(0, 118, 5)]
    D = [(1.95, -.842), (2.00, -.45), (2.22, .02), (2.62, .40), (3.20, .64), (3.80, .70), (4.22, .64), (4.44, .52), (4.48, .40), (4.40, .315), (4.24, .30), (3.42, .30), (3.42, -.842)]; D = [tuple(q) for q in zaokr(D, [.02, .1, .2, .25, .25, .2, .12, .05, .04, .03, .02, 0, 0], 6)[0]]; wiel(D, PAN, (250, 246, 236)); [d.ellipse([Q(*q)[0] - 7 * k, Q(*q)[1] - 7 * k, Q(*q)[0] + 7 * k, Q(*q)[1] + 7 * k], fill=PAN) for q in krzywa(np.array([(4.43, .40), (4.26, .24), (4.06, .06), (4.00, -.12), (4.12, -.29), (4.40, -.42)]), 90)]
    S = krzywa(SZPON, 400); [d.ellipse([Q(*q)[0] - r, Q(*q)[1] - r, Q(*q)[0] + r, Q(*q)[1] + r], fill=PAN) for q, r in zip(S, np.linspace(.27, .02, 400) * s)]
    for b in TORY_SUWNIC: wiel([(b - .05, TOR_Z - .08), (b + .05, TOR_Z - .08), (b + .05, TOR_Z + .06), (b - .05, TOR_Z + .06)], (235, 160, 40)); lin([(b, TOR_Z), (b, TOR_Z + .45)], (170, 176, 186), 3)
    lin([(TORY_SUWNIC[0] - .2, TOR_Z - .16), (TORY_SUWNIC[1] + .2, TOR_Z - .16)], (235, 160, 40), 8); lin([(AUGUSTA['b'], TOR_Z - .16), (AUGUSTA['b'], .55)], (190, 196, 204), 2); A = _obrys('augusta', 60, 14, .003, 4); wiel([(AUGUSTA['b'] + y, z) for y, z in A], MIN, (240, 170, 120)); A = _obrys('aquila', 0, 8, .001); wiel([(AQUILA['b'] + y, z) for y, z in A], (196, 188, 172), (255, 255, 255)); A = _obrys('velox', 0, 5, .001); wiel([(B_GRACZA + y, z) for y, z in A], (255, 200, 90)); p = Q(B_GRACZA, 0); d.ellipse([p[0] - 16 * k, p[1] - 16 * k, p[0] + 16 * k, p[1] + 16 * k], outline=(255, 190, 60), width=3 * k)
    def n(b, z, t_, o=None, kol=(240, 236, 226), cel=None):
        x, y = Q(b, z)
        if cel: d.line([(x, y), Q(*cel)], fill=kol, width=2 * k); c = Q(*cel); d.ellipse([c[0] - 4 * k, c[1] - 4 * k, c[0] + 4 * k, c[1] + 4 * k], fill=kol)
        w = max(d.textlength(t_, font=f(19)), d.textlength(o, font=f(15, False)) if o else 0); h = 28 * k + (20 * k if o else 0); d.rounded_rectangle([x - w / 2 - 8 * k, y - h / 2, x + w / 2 + 8 * k, y + h / 2], 5 * k, fill=(10, 15, 24)); d.text((x, y - h / 2 + 3 * k), t_, font=f(19), fill=kol, anchor='ma')
        if o: d.text((x, y - h / 2 + 25 * k), o, font=f(15, False), fill=(200, 206, 214), anchor='ma')
    n(11.6, 2.62, 'Szpon z torami suwnic', 'wierzch +2060 m', cel=(9.9, 2.0)); n(9.7, 1.0, 'Augusta w budowie', '2,3 km szerokości', cel=(8.4, .12)); n(8.7, -1.5, 'Pochylnia', 'wodowanie bokiem w kosmos'); n(5.4, -2.3, 'Basen', 'dno −1500 m, złota linia na grobli', cel=(6.2, -.62)); n(6.2, .42, 'Velox gracza', None, (255, 200, 90), (B_GRACZA, .03)) if False else n(6.0, 1.25, 'Dok startowy', 'na poziomie gry', (255, 200, 90), (B_GRACZA, .06)); n(3.9, 2.2, 'Aquila', '700 m szerokości', cel=(AQUILA['b'], .2)); n(1.2, 1.35, 'Grzbiet', 'magazyny, dok remontowy, wieże', cel=(3.0, .55)); n(0, -1.7, 'Kanał', '3080 m'); n(-3.8, -1.35, 'Pokład od strony miasta', None); n(-10.9, -1.6, 'Droga do miasta', 'przez kanał i krawędź w wylot alei', (255, 200, 90), (-8.5, -2.0)); n(-10.9, -6.6, 'Miasto wojskowe', 'stoi na lądzie, dachami ku Ziemi', cel=(-6.5, -6.9)); n(-.9, -7.4, 'Obręcz ringu', 'ląd ma 146 km, tu widać pierwsze 6', cel=None)
    d.text((40 * k, 26 * k), 'PRZEKRÓJ W POPRZEK STOCZNI', font=f(30), fill=(240, 236, 226)); d.text((40 * k, 66 * k), 'po lewej kosmos i Słońce, po prawej Ziemia; skala jednakowa w obu kierunkach. Obok wylotu alei stoją doki miasta.', font=f(18, False), fill=(168, 176, 190)); im.resize((1920, 1080), Image.LANCZOS).save(kat / '7-przekroj.png'); print(kat / '7-przekroj.png')


if __name__ == '__main__':
    from warsztat import WY
    if 'przekroj' not in sys.argv: plan(WY)
    przekroj(WY)
