# PRZEKRÓJ W POPRZEK RINGU przez środek palmy (x = 9,3 km) i dwa powiększenia ściany kanału: Wielka Szyba oraz Kurtyna z portem „Odpływ”.
#   python scripts/blender/tor21/koncepcje/miasto-rozrywki-laguna/przekroj.py   → .tmp/miasto-rozrywki/laguna/przekroj.png
import json
import math
import numpy as np
from PIL import Image, ImageDraw, ImageFont
import uklad as U
import przyroda as P
from plan_barwy import F, TEKST, CICHY, TLO, B

SZER = 3000; YA, YB, ZA, ZB = -23200.0, 12600.0, -6100.0, 10300.0; PX = (YB - YA) / SZER; H1 = int((ZB - ZA) / PX); SS = 2
KOL = {k: tuple(int(q) for q in v) for k, v in B.items()}; GOLD, CYJ, ROZ = (255, 205, 110), (150, 235, 250), (255, 130, 205)
opis = json.loads((U.REPO / '.tmp/blender/tor21/baza/miejsca/centrum/opis.json').read_text(encoding='utf-8'))


class R:
    """Rysunek w metrach (y w lewo ku planecie, z w górę), z nadpróbkowaniem."""
    def __init__(self, w, h, y0, z1, px): self.w, self.h, self.y0, self.z1, self.px = w, h, y0, z1, px; self.im = Image.new('RGB', (w * SS, h * SS), (10, 14, 22)); self.d = ImageDraw.Draw(self.im, 'RGBA')
    def p(self, y, z): return ((y - self.y0) / self.px * SS, (self.z1 - z) / self.px * SS)
    def w_(self, P_, kol, obw=None, sz=2): self.d.polygon([self.p(*q) for q in P_], fill=kol); obw and self.d.line([self.p(*q) for q in [*P_, P_[0]]], fill=obw, width=sz * SS)
    def l(self, P_, kol, sz=2): self.d.line([self.p(*q) for q in P_], fill=kol, width=int(sz * SS), joint='curve')
    def b(self, y0, y1, z0, z1, kol, obw=None): self.w_([(y0, z0), (y1, z0), (y1, z1), (y0, z1)], kol, obw)
    def k(self, y, z, r, kol, obw=None): a, c = self.p(y, z); r = r / self.px * SS; self.d.ellipse((a - r, c - r, a + r, c + r), fill=kol, outline=obw, width=3 * SS)
    def gotowe(self): self.im = self.im.resize((self.w, self.h), Image.LANCZOS); self.d = ImageDraw.Draw(self.im, 'RGBA'); self.ss = 1; return self
    def o(self, y, z, t, dx=0, dy=0, n=26, kol=TEKST, b=True, kot='lm'):
        a, c = (y - self.y0) / self.px, (self.z1 - z) / self.px; u, v = a + dx, c + dy
        if dx or dy: self.d.line((a, c, u, v), fill=(255, 255, 255, 200), width=2); self.d.ellipse((a - 4, c - 4, a + 4, c + 4), fill=(255, 255, 255, 240))
        q = self.d.multiline_textbbox((u, v), t, font=F(n, b), anchor=kot, spacing=2); self.d.rounded_rectangle((q[0] - 8, q[1] - 4, q[2] + 8, q[3] + 6), 6, fill=(12, 17, 24, 215)); self.d.multiline_text((u, v), t, font=F(n, b), fill=kol, anchor=kot, spacing=2)


def ring(r, x, szyba=True):
    """Kadłub, taras, ściana i dach w przekroju x; szyba z rowem w miejsce ściany kanału."""
    f = float(U.zgiecie(x / 1000)); pk = [(a, b) for a, b, *_ in opis['profilKadluba']]; r.w_(pk, (56, 64, 76), (150, 160, 172), 2)
    r.b(-21500, -5200, -5300, -4650, (40, 47, 58)); r.b(-21000, -3300, -4100, -1000, (44, 51, 62))
    for z in np.arange(-3900, -1000, 420): r.l([(-21000, z), (-3300, z)], (84, 92, 104), 1)
    for y in np.arange(-20600, -3300, 640): r.l([(y, -4100), (y, -1000)], (70, 78, 90), 1)
    r.b(2100, 11000, -3600, -1000, (44, 51, 62)); [r.l([(2100, z), (10600, z)], (84, 92, 104), 1) for z in np.arange(-3400, -1000, 420)]
    r.b(-1540, 1540, -2700, 12000, (10, 14, 22)); r.b(-1540, 1540, -2740, -2690, (120, 128, 140)); r.b(-2900, 2900, -4300, -2790, (24, 28, 36)); r.d.rectangle((*r.p(-2850, -2900), *r.p(2850, -4050)), outline=(150, 160, 172), width=2 * SS)
    for y in (0, -1550, 1550): r.b(y - 190, y + 190, -3860, -3790, KOL['laguna']); r.b(y - 60, y + 60, -4050, -3860, (120, 128, 140))
    t = np.linspace(0, P.SZER_TARASU, 500); g, h = P.przekroj(f, t); T = [(-P.BRZEG - a, P.POZIOM + b) for a, b in zip(g, h)]; sp = [(a - 260 * math.cos(0), b - 260) if b < 400 else (a - 420, b - 120) for a, b in T]; r.w_(T + sp[::-1], (96, 90, 86)); r.l(T, (190, 182, 168), 3)
    yk = T[-1][0]; ok = 3030 * max(0, (f - .43) / .57) ** 2; r.w_([(yk - 900, T[-1][1]), (yk - 190 + .95 * ok, T[-1][1] + 380), (yk - 190 + .95 * ok, T[-1][1] + 844), (-21900, T[-1][1] + 844), (-21900, T[-1][1])], (110, 104, 98), (190, 182, 168)); r.w_([(-21900, T[-1][1]), (yk - 420, T[-1][1]), (yk - 420, 2000), (-14200, -300), (-21900, -842)], (50, 56, 66)); return f, T


def main():
    x = U.SRODEK[0]; r = R(SZER, H1, YA, ZB, PX); f, T = ring(r, x)
    # Doki po stronie kosmosu — sama sylwetka.
    r.w_([(1850, -842), (1850, 200), (2700, 780), (4200, 520), (6900, 860), (8100, 300), (8100, -842)], (98, 88, 66), (200, 178, 120))
    # Morze: rów przy szybie i laguna na pokładzie.
    r.w_([(-1640, -405), (-1640, -2620), (-1900, -2560), (-2150, -1900), (-2420, -1150), (-2640, -520), (-2760, -470), (-3400, -462), (-5000, -450), (-9900, -446), (-10650, -415), (-10650, -405)], KOL['glebia']); r.w_([(-1640, -405), (-1640, -900), (-2500, -900), (-2640, -500), (-10600, -440), (-10640, -405)], KOL['laguna'])
    y_ = lambda g: -P.BRZEG - g
    m = U.mapy(); g = np.arange(5, 8800, 6.0); E = U.czytaj(m['E'], np.full(len(g), x), g); h = np.where(E > 0, 14 + np.minimum(E * .05, 6), -6)
    for c in np.split(np.arange(len(g)), np.nonzero(np.diff((E > 0).astype(int)))[0] + 1):
        if E[c[0]] > 0: r.w_([(y_(g[c[0]]), -470), *[(y_(g[i]), P.POZIOM + h[i] + 22) for i in c], (y_(g[c[-1]]), -470)], KOL['piasek'])
    for b in U.budowle():                                                     # budowle z pasa ± 1,6 km, w prawdziwej wysokości
        W = dict(pelnia=(300, 1100), blizniak=(60, 560), grzebien=(120, 150), fala=(130, 195), korona=(90, 470), dom=(40, 60), zagiel=(60, 580), zagle=(180, 860), zetony=(95, 440), piramida=(140, 290), diament=(120, 316), fortuna=(290, 530), muszla=(300, 314)).get(b[0])
        if W and abs(b[1] - x) < 1700: r.b(y_(b[2]) - W[0] / 2 * b[4], y_(b[2]) + W[0] / 2 * b[4], -400, -405 + W[1] * b[4], (244, 238, 224), (120, 96, 60))
    c = y_(U.xg(U.R_POLK, 0)[1]); r.k(c, 155, 560, None, (255, 205, 110)); r.k(c, 155, 470, None, (244, 238, 224))
    # Kaskady i wodospad.
    from morze import kask_profil, g_sciany
    K = int(float(kask_profil(np.array([x]))[0]) * 34)
    for k in range(K): hh = 26 + 62 * k; ga = float(g_sciany(np.array([f]), np.array([hh]))[0]); w = 150 + 70 * math.sin(k * 1.3); r.b(y_(ga + 60), y_(ga - w), P.POZIOM + hh - 46, P.POZIOM + hh, (244, 238, 224)); r.b(y_(ga + 40), y_(ga - w), P.POZIOM + hh, P.POZIOM + hh + 14, KOL['zielen'])
    r.l([(y_(float(g_sciany(np.array([f]), np.array([26 + 62 * k]))[0]) - 215), P.POZIOM + 30 + 62 * k) for k in range(K - 1, -1, -1)] + [(y_(8420), -400)], (190, 235, 245, 255), 5)
    # Szyba, korona, kolumna.
    r.l([(-1640, -2620), (-1640, -400)], CYJ, 5); r.b(-1770, -1570, -400, -375, (244, 238, 224)); r.w_([(-1545, -2690), (-1480, -2690), (-1560, -1400), (-1520, -420), (-1600, -420), (-1620, -1400)], (244, 238, 224))
    # Obieg wody: rury od rowu pod pokładem do źródeł.
    r.l([(-2150, -2650), (-3300, -4480), (-13000, -5000), (-14600, -2200), (-14300, 1200), (-13400, P.POZIOM + 26 + 62 * K)], (90, 200, 225, 255), 5)
    for y in (-6000, -9000, -12000): r.k(y, -4480 - (y + 3300) / -9700 * 520, 170, (90, 200, 225), (220, 245, 250))
    # Okręt.
    r.w_([(-297, -20), (-180, 190), (180, 190), (297, -20), (150, -180), (-150, -180)], (150, 160, 175), (240, 240, 240)); r.l([(0, 1370), (-9000, -400)], (255, 214, 120, 120), 2); r.k(0, 1370, 70, (255, 214, 120))
    r.gotowe(); G = lambda g: -P.BRZEG - g
    r.o(0, 60, 'Atlas w kanale\n594 × 376 m', 60, -40, 25); r.o(0, 1370, 'oko kamery gry (3 km z tyłu)', 40, -60, 25, GOLD); r.o(0, -3600, 'TOR SZYBKIEGO RUCHU w tunelu\nciepło hamowania platform grzeje morze', 330, 20, 25); r.o(-1640, -1500, 'WIELKA SZYBA 2,2 km\nrów „Otchłań”', 330, -40, 25, CYJ)
    r.o(G(4450), -400, 'PALMA (przekrój przez pień i liście)\nwoda 5–25 m na pokładzie miasta', -120, 125, 25); r.o(c, 700, 'PEŁNIA (za przekrojem)\npierścień 1100 m', 150, -110, 27, GOLD); r.o(G(9700), P.POZIOM + 26 + 31 * K, f'KASKADY\n{K} poziomów × 62 m', 150, -230, 26); r.o(-13500, 4200, 'ściana miasta z gry', 60, 0, 25, CICHY, False); r.o(-12000, 8900, 'dach tarasu z Koroną, nawis 3 km', 40, -60, 25, CICHY, False)
    r.o(-9000, -4780, 'MAGISTRALA WODNA: pompy i filtry; stąd woda wraca do źródeł', 0, 90, 25, CYJ, kot='mm'); r.o(-12300, -2900, 'PODMORZE — miasto pod dnem: obsługa, magazyny,\nmieszkania załogi kurortu i półświatek', 0, 0, 27, ROZ, kot='mm'); r.o(5200, -100, 'doki po stronie kosmosu\n(bez zmian)', 0, -170, 25, CICHY, False); r.o(-19500, 3500, 'planeta →' if False else '← planeta', 0, 0, 30, CICHY, False, 'mm'); r.o(11300, 4500, 'kosmos →', 0, 0, 30, CICHY, False, 'mm')
    for i in range(5): a = 60 + i * 1000 / PX; r.d.rectangle((a, H1 - 40, a + 1000 / PX, H1 - 28), fill=TEKST if i % 2 == 0 else (110, 120, 130))
    r.d.text((60, H1 - 80), '5 km, skala pionowa taka sama jak pozioma', font=F(25), fill=TEKST)
    H2 = 1180; im = Image.new('RGB', (SZER, 96 + H1 + 30 + H2 + 40), TLO); d = ImageDraw.Draw(im); d.text((40, 20), 'PALMA NOVA — przekrój w poprzek ringu przez środek palmy (x = 9,3 km), widok z lotu', font=F(44, True), fill=TEKST); im.paste(r.im, (0, 96)); im.paste(szczegol_szyby(1485, H2), (0, 96 + H1 + 30)); im.paste(szczegol_kurtyny(1485, H2), (1515, 96 + H1 + 30)); im.save(U.WYNIKI / 'przekroj.png'); print(im.size)


def _woda(r, y0, y1, z0, z1):
    for i in range(60): t = i / 60; k = tuple(int(a * (1 - t) + b * t) for a, b in zip((60, 196, 208), (6, 30, 78))); r.b(y0, y1, z1 - (z1 - z0) * (i + 1) / 60, z1 - (z1 - z0) * i / 60, k)


def szczegol_szyby(w, h):
    px = 3150 / h; r = R(w, h, -3950, 330, px); los = np.random.default_rng(5); r.b(-3950, 200, -2900, -405, (44, 51, 62)); r.b(-1540, 200, -2690, 400, (10, 14, 22)); _woda(r, -2700, -1640, -2620, -405)
    z = [(-1640, -2620), (-1900, -2570), (-2050, -2200), (-2180, -2150), (-2230, -1700), (-2380, -1620), (-2440, -1050), (-2560, -980), (-2640, -520), (-2760, -462), (-3950, -446), (-3950, -900), (-2800, -900), (-2800, -2700), (-1640, -2700)]; r.w_(z, (92, 72, 62), (170, 120, 90)); r.w_([(-2640, -520), (-2760, -462), (-3950, -446), (-3950, -405), (-2600, -405)], KOL['laguna']); r.w_([(-3950, -405), (-3950, -385), (-3700, -385), (-3620, -405)], KOL['piasek'])
    for _ in range(70): i = los.integers(0, 9); t = los.random(); a = np.array(z[i]) * (1 - t) + np.array(z[i + 1]) * t; r.k(*a, los.uniform(14, 42), ((214, 90, 80), (230, 150, 80), (110, 170, 110), (190, 110, 190))[los.integers(0, 4)])
    for y, H in ((-1790, 900), (-1960, 520)): r.w_([(y - 70, -2620), (y - 24, -2620 + H * .6), (y, -2620 + H), (y + 20, -2620 + H * .55), (y + 66, -2620)], (120, 84, 70), (214, 120, 90))
    for i in range(6): r.k(-1860 + 30 * (-1) ** i, -760 - i * 125, 62, (255, 196, 120), (244, 238, 224))
    r.l([(-1860, -640), (-1860, -2600)], (244, 238, 224), 5); r.l([(-1640, -2620), (-1640, -400)], (200, 245, 255), 7); r.w_([(-1545, -2690), (-1470, -2690), (-1555, -1400), (-1500, -420), (-1600, -420), (-1622, -1400)], (244, 238, 224), (200, 160, 90)); r.b(-1770, -1576, -405, -384, (244, 238, 224)); r.b(-1680, -1590, -440, -405, (255, 196, 120)); r.b(-1700, -1240, -2700, -2612, (190, 180, 160)); r.b(-1500, -1300, -2640, -2612, KOL['plytka'])
    for y in (-1745, -1720, -1600): r.l([(y, -384), (y, -350)], (60, 110, 60), 3); r.k(y, -345, 13, (74, 148, 66))
    r.w_([(-2320, -1240), (-2180, -1180), (-1960, -1200), (-1900, -1250), (-1980, -1290), (-2180, -1290)], (54, 84, 104)); r.gotowe(); r.d.text((24, 16), 'SZYBA: życie morza widziane z okrętu', font=F(34, True), fill=TEKST)
    r.o(-1640, -1650, 'tafla 13,2 × 2,2 km\ndzielona co 473 m', 60, 40, 24, CYJ); r.o(-1520, -900, 'kolumna-palma\nco 1,9 km', 60, -30, 24); r.o(-1620, -390, 'Grobla: promenada 190 m', -40, -95, 24); r.o(-1860, -760, 'hotel „Głębia”\n(dojazd z wyspy Fortuna)', -330, 60, 24, GOLD); r.o(-2100, -1235, 'lewiatan, 240–420 m', -190, 90, 24); r.o(-2300, -1650, 'rafa i iglice', -200, 80, 24); r.o(-1400, -2620, 'dolny bulwar', -10, -110, 24); r.o(-3400, -405, 'laguna 5–25 m', 0, -60, 24); r.o(-3350, -1700, 'Podmorze', 0, 0, 27, ROZ, kot='mm'); return r.im


def szczegol_kurtyny(w, h):
    px = 3150 / h; r = R(w, h, -3950, 330, px); r.b(-3950, 200, -2900, -405, (44, 51, 62)); r.b(-1540, 200, -2690, 400, (10, 14, 22)); r.w_([(-3950, -405), (-1660, -405), (-1660, -470), (-2600, -470), (-3950, -455)], KOL['laguna']); neon = ((255, 60, 150), (130, 80, 255), (60, 255, 160), (255, 160, 70), (60, 190, 255))
    r.b(-2800, -1680, -2210, -1580, (20, 18, 24), (120, 110, 104)); los = np.random.default_rng(3)
    for p in range(5):
        z = -2202 + p * 92
        for i in range(17): y = -1760 - i * 57; H = los.uniform(26, 72); r.b(y - 23, y + 23, z, z + H, (66, 60, 58)); r.b(y - 14, y + 14, z + H * .4, z + H * .75, neon[los.integers(0, 5)])
        r.l([(-2740, z), (-1720, z)], neon[p], 3)
    r.b(-1680, -1430, -2240, -2205, (90, 92, 98)); r.l([(-1430, -2212), (-1430, -2236)], neon[0], 5)
    for k in range(4): r.w_([(-3850 + 0, -640 - k * 420), (-2900, -640 - k * 420), (-2900, -960 - k * 420), (-3850, -960 - k * 420)], (30, 32, 40), (110, 110, 116)); [r.b(-3800 + j * 150, -3710 + j * 150, -950 - k * 420, -950 - k * 420 + los.uniform(90, 260), (70, 66, 66)) for j in range(6)]
    r.l([(-2900, -2160), (-2820, -2160)], (120, 110, 104), 8)
    f = np.linspace(0, 1, 40)
    for s, a in ((0, 235), (34, 190), (64, 150)): r.l([(-1660 + (170 + s) * math.sqrt(t), -400 - 2260 * t ** 1.25) for t in f], (205, 240, 248, a), 9)
    r.b(-1700, -1240, -2700, -2612, (190, 180, 160)); r.b(-1560, -1260, -2640, -2612, KOL['plytka']); r.w_([(-1600, -2000), (-1470, -1960), (-1100, -1900), (-900, -1930), (-1000, -2010), (-1450, -2040)], (150, 160, 175), (230, 230, 235)); r.gotowe(); r.d.text((24, 16), 'KURTYNA: wejście do półświatka', font=F(34, True), fill=TEKST)
    r.o(-1560, -900, 'przelew 1,9 × 2,2 km\n(ciepła woda z laguny)', 70, -30, 24, CYJ); r.o(-1200, -1960, 'mały statek gracza\nprzelatuje przez wodę', -60, -190, 24); r.o(-2300, -1600, 'PORT „ODPŁYW”: otwór 1000 × 640 m,\npięć pięter nabrzeży, 1 km w głąb', -330, -140, 24, ROZ); r.o(-3380, -1300, 'Podmorze: hale pomp, kluby,\nmagazyny bez okien', -10, -260, 24, ROZ); r.o(-1400, -2240, 'pomost przeładunkowy', -10, 60, 24); r.o(-3000, -420, 'dno laguny i świetliki', 0, -60, 24); return r.im


if __name__ == '__main__': main()
