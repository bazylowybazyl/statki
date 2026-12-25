# KEJA: korona ściany kanału po stronie kosmosu, moduł 946 m, bok 1326…1950. Od kanału: lico z szeroką turkusową linią i pilastrami, chodnik obsługi za
# parapetem, ławy światła u stóp parapetu i na końcu tarasu (nocą jasny pas wzdłuż kanału prowadzi do stacji), niższy taras (−640) na sprzęt, półka nad skosem kadłuba i zejście na pokład. Odmiany: `gladka` (pokrywy kanałów kablowych, maszty reflektorów
# kanału), `rozdzielnia` (transformatory i szyny zbiorcze: zasila kolej i doki), `wezwanie` (strzałki ku szynie: tu wolno wezwać platformę).
import numpy as np
from klocki import *

G0, TARAS, CHODNIK = 1326.0, -640.0, -606.0
PRZEKROJ = [(1344, -690, KAMIEN_C), (1331, -690, KAMIEN_J), (G0, -684, KAMIEN_J), (G0, -656, KAMIEN_C), (1333, -654, TURKUS_L), (1333, -642, KAMIEN_C), (G0, -640, MOSIADZ), (G0, -634, KAMIEN_J), (1330, -632, KAMIEN_J), (1330, -604, KAMIEN_J), (G0, -600, MOSIADZ), (G0, -595, KAMIEN_J), (1334, -578, KAMIEN_J), (1338, -565, MOSIADZ), (1342, -561, KAMIEN_J), (1347, -561, TURKUS_L), (1357, -561, KAMIEN_J), (1364, -561, MOSIADZ),
            (1367, -565, KAMIEN_J), (1367, CHODNIK + 9, LAMPA), (1367, CHODNIK + 4, KAMIEN_J), (1367, CHODNIK, POSADZKA), (1411, CHODNIK, LAMPA), (1415, CHODNIK, KAMIEN_J), (1422, CHODNIK - 4, TECH_C), (1422, TARAS + 7, LAMPA), (1422, TARAS + 3, TECH_C), (1422, TARAS, PLYTA), (1628, TARAS, KAMIEN_J), (1628.6, TARAS + 2, LAMPA), (1629.6, TARAS + 6, KAMIEN_J), (1630, TARAS + 8, KAMIEN_J), (1640, TARAS + 8, KAMIEN_J), (1644, TARAS + 4, TECH), (1657, -690, TECH), (1660.4, -690.8, LAMPA), (1660.9, -695, TECH), (1661, -702, PLYTA_S), (1838, -702, KAMIEN_J), (1949, -839, None)]
PRZEKROJ1 = [(1340, -690, KAMIEN_J), (G0, -684, KAMIEN_J), (G0, -653, TURKUS_L), (G0, -641, KAMIEN_J), (G0, -598, KAMIEN_J), (1340, -564, KAMIEN_J), (1346, -562, TURKUS_L), (1357, -562, KAMIEN_J), (1366, -563, KAMIEN_J), (1367, CHODNIK + 7, LAMPA), (1367, CHODNIK, POSADZKA), (1409, CHODNIK, LAMPA), (1415, CHODNIK, TECH_C), (1422, TARAS, PLYTA), (1629, TARAS, LAMPA), (1630, TARAS + 6, KAMIEN_J), (1642, TARAS + 7, TECH), (1657, -690, TECH), (1661, -702, PLYTA_S), (1838, -702, KAMIEN_J), (1949, -839, None)]
OSIE = (np.arange(8) - 3.5) * ZEBRO


def tlo(b, detal):
    q = PRZEKROJ if detal > 1 else PRZEKROJ1; lico(b, [(g, z) for g, z, _ in q], -POL, POL, [m for _, _, m in q[:-1]], (1560, -1100))
    G_ = [(G0, -598), (1338, -567), (1367, -563), (1367, CHODNIK), (1420, CHODNIK), (1420, TARAS), (1628, TARAS), (1661, -702), (1838, -702), (1949, -839)]      # domknięcie końców: kawałek kei kończy się przy bramach, portach i dworcu
    for x, s in ((-POL, -1), (POL, 1)):
        for (g0, z0), (g1, z1) in zip(G_[:-1], G_[1:]):
            if g1 > g0: d = -690 if g1 <= 1661 else -840; F = [(x, g0, d), (x, g1, d), (x, g1, max(z1, d + .5)), (x, g0, z0)]; b.kw([F if s > 0 else F[::-1]], KAMIEN_J)
    for x in OSIE:                                                             # pilastry w rytmie żeber; pod gzymsem lampa myjąca lico
        if detal > 1:
            b.pudlo(x - 9, x + 9, G0, 1346, -690, -655, KAMIEN_J, 'g+ z+'); b.pudlo(x - 12, x + 12, G0, 1343, -636, -562, KAMIEN_J, 'g+ z-', 3); b.pudlo(x - 7, x + 7, G0, 1334, -632, -604, GRANAT, 'g+'); b.pudlo(x - 5, x + 5, 1331.4, 1334, -655, -636, LAMPA, 'g+ z- z+')
        else: b.pudlo(x - 11, x + 11, G0, 1346, -690, -562, KAMIEN_J, 'g+ z-')
    if detal > 1:
        for x in (*(OSIE - 29.5), *(OSIE + 29.5)): b.pudlo(x - 13, x + 13, 1364, 1371, CHODNIK, CHODNIK + .7, LAMPA, 'z-')           # oprawy w chodniku
        for x in OSIE[::2] + ZEBRO / 2: b.pudlo(x - 12, x + 12, 1660.5, 1676, -702, -668, KAMIEN_J, 'g-', 2); b.kw([[(x + 8, 1676.3, -701), (x - 8, 1676.3, -701), (x - 8, 1676.3, -680), (x + 8, 1676.3, -680)]], CIEPLE)      # zejścia z tarasu na pas serwisowy
        pas(b, -POL, POL, 1700, 1702.5, -701.8, MOSIADZ); pas(b, -POL, POL, 1820, 1826, -701.8, TURKUS_S)


def pokrywy(b, detal):
    """Kanał kablowy pod tarasem: rzędy pokryw, między nimi zasuwy; reflektory kanału na niskich masztach."""
    n = 16 if detal > 1 else 8; x = (np.arange(n) - (n - 1) / 2) * L / n
    for g0, g1, m in ((1446, 1500, PLYTA_S), (1514, 1568, KAMIEN_J)): b.skrzynie(np.column_stack([x, 0 * x + (g0 + g1) / 2, 0 * x + TARAS]), (L / n - 5, g1 - g0, 2.2 if detal > 1 else 1), m, 'z-')
    pas(b, -POL, POL, 1590, 1596, TARAS + .3, TURKUS_S)
    if detal > 1:
        b.skrzynie(np.column_stack([x[::2], 0 * x[::2] + 1507, 0 * x[::2] + TARAS]), (10, 7, 5), MOSIADZ, 'z-')
        for u in OSIE[1::2]:                                                   # reflektor: mosiężne ramię nad parapetem, głowica świeci na ścianę i dno kanału
            b.prety(A(u, 1392, CHODNIK), A(u, 1378, -566), 4, 5, KAMIEN_J, gora=(1, 0, 0)); b.pudlo(u - 16, u + 16, 1366, 1382, -569, -561.5, MOSIADZ); b.kw([[(u - 14, 1365.7, -568), (u + 14, 1365.7, -568), (u + 14, 1365.7, -563), (u - 14, 1365.7, -563)]], KLOSZ)
        for u in OSIE[::4] + ZEBRO: b.pudlo(u - 34, u + 34, 1576, 1624, TARAS, TARAS + 26, TECH, 'z-', 2); b.pudlo(u - 37, u + 37, 1572, 1627, TARAS + 26, TARAS + 30, KAMIEN_J, faza=1.5); b.kw([[(u - 12, 1575.6, TARAS + 1), (u + 12, 1575.6, TARAS + 1), (u + 12, 1575.6, TARAS + 18), (u - 12, 1575.6, TARAS + 18)]], CIEPLE)      # szafy sterowania


def rozdzielnia(b, detal):
    """Dwa zespoły: trzy miedziane uzwojenia w porcelanowych jarzmach, szyny zbiorcze na izolatorach, nastawnia z pasem okien i chłodnice."""
    for c in (-236.5, 236.5):
        pas(b, c - 130, c + 140, 1430, 1624, TARAS + .2, PLYTA_C)
        for j in range(3):
            x = c - 92 + j * 62; g, z, r, h = 1512, TARAS + 31, 21, 62
            b.toczenie((x, g + h / 2, z), [(r * .5, 0), (r * 1.18, 0), (r * 1.18, 6), (r * .9, 7), (r * .9, 10)], [KAMIEN_J, KAMIEN_J, KAMIEN_J, MOSIADZ], 10 if detal > 1 else 5, 'g', gladko=False)
            p = [(r * .9, 10)] + [q for i in range(3) for q in ((r, 11 + i * 14), (r, 22 + i * 14), (r * .84, 23.5 + i * 14))] if detal > 1 else [(r * .9, 8), (r, 12), (r, h - 12), (r * .9, h - 8)]
            b.toczenie((x, g + h / 2, z), p, CEWKA, 10 if detal > 1 else 5, 'g', gladko=False); b.toczenie((x, g + h / 2, z), [(r * .9, h - 9), (r * 1.18, h - 7), (r * 1.18, h), (r * .5, h), (0, h)], [KAMIEN_J, KAMIEN_J, KAMIEN_J, TURKUS_L], 10 if detal > 1 else 5, 'g', gladko=False)
            for u in ((-1, 1) if detal > 1 else (-1,)): b.pudlo(x - 19, x + 19, g + u * 26 - 5, g + u * 26 + 5, TARAS, TARAS + 16, KAMIEN_J, 'z-')
            if detal > 1: b.toczenie((x, g + 4, z + r - 2), [(4.5, 0), (4.5, 8), (2.4, 20)], KAMIEN, 5, gladko=False)
        zb = TARAS + 71
        b.prety(A(c - 118, 1516, zb), A(c + 118, 1516, zb), 5, 5, MOSIADZ, konce=True)
        for g in ((1536, 1556) if detal > 1 else (1546,)): b.prety(A(c - 118, g, zb - 8), A(c + 118, g, zb - 8), 5, 5, MOSIADZ, konce=True)
        b.pudlo(c + 66, c + 132, 1452, 1536, TARAS, TARAS + 30, TECH, 'z-', 3); b.pudlo(c + 69, c + 129, 1455, 1533, TARAS + 30, TARAS + 41, STEROWNIA, 'z- z+'); b.pudlo(c + 62, c + 136, 1448, 1540, TARAS + 41, TARAS + 47, KAMIEN_J, faza=2)
        if detal > 1:
            b.kw([[(c + 90, 1451.6, TARAS + 1), (c + 108, 1451.6, TARAS + 1), (c + 108, 1451.6, TARAS + 20), (c + 90, 1451.6, TARAS + 20)]], CIEPLE); b.pudlo(c + 78, c + 120, 1470, 1510, TARAS + 47, TARAS + 55, TECH_C, 'z-', 2)
            for u in np.linspace(c - 108, c + 108, 5): b.pudlo(u - 3, u + 3, 1514, 1558, TARAS, zb - 12, KAMIEN, 'z- z+'); b.pudlo(u - 4, u + 4, 1510, 1562, zb - 14, zb - 11, MOSIADZ)
        x = c - 112 + np.arange(7 if detal > 1 else 1) * 37; b.skrzynie(np.column_stack([x + (0 if detal > 1 else 109), 0 * x + 1600, 0 * x + TARAS]), (11 if detal > 1 else 230, 36, 34), TECH_C, 'z- z+'); b.pudlo(c - 124, c + 118, 1580, 1620, TARAS + 34, TARAS + 38, KAMIEN_J)      # chłodnice
        pas(b, c - 118, c + 118, 1440, 1445, TARAS + .4, BURSZTYN)


def wezwanie(b, detal):
    """Strzałki 88 × 96 m wpuszczone w posadzkę tarasu, w mosiężnych ramkach, zwrócone ku szynie: tu wolno wezwać platformę. W spoczynku świecą w 30%, bo pełny
    turkus to sygnał stacji (maszt, znak, hala). Co drugie pole słupek wezwania; na licu kanału ten sam znak."""
    for i, x in enumerate(OSIE):
        pas(b, x - 50, x + 50, 1430, 1584, TARAS + .2, PLYTA_S)
        for k in range(2):
            g = 1452 + k * 62; w, h, t = 37, 34, 15; z = TARAS + .5
            if detal > 1:                                                      # ramka: ten sam kształt o 2 m większy, pod spodem
                R = [[(x - w - 1.6, g - 3.4, z - .15), (x, g + h - 2.0, z - .15), (x, g + h + t + 2.0, z - .15), (x - w - 1.6, g + t + .6, z - .15)], [(x, g + h - 2.0, z - .15), (x + w + 1.6, g - 3.4, z - .15), (x + w + 1.6, g + t + .6, z - .15), (x, g + h + t + 2.0, z - .15)]]; b.kw(R, MOSIADZ)
            P = [[(x - w, g, z), (x, g + h, z), (x, g + h + t, z), (x - w, g + t, z)], [(x, g + h, z), (x + w, g, z), (x + w, g + t, z), (x, g + h + t, z)]]; b.kw([q for q in P], TURKUS_W)
        if detal > 1 and i % 2:
            u = x + ZEBRO / 2
            if u < POL - 10: b.toczenie((u, 1602, TARAS), [(9, 0), (9, 3), (4.6, 7), (3.0, 40), (4.4, 43)], [MOSIADZ, KAMIEN_J, KAMIEN_J, MOSIADZ], 6, gladko=False); b.toczenie((u, 1602, TARAS + 43), [(3.6, 0), (3.6, 20), (5.0, 21), (.4, 25)], [TURKUS_L, MOSIADZ, KAMIEN_J], 6, gladko=False)
        if detal > 1: g = G0; w = 13; b.kw([[(x + 59 - w, g - .4, -628), (x + 59, g - .4, -612), (x + 59, g - .4, -604), (x + 59 - w, g - .4, -620)], [(x + 59, g - .4, -612), (x + 59 + w, g - .4, -628), (x + 59 + w, g - .4, -620), (x + 59, g - .4, -604)]], TURKUS_W) if x + 59 + w < POL else None
    pas(b, -POL, POL, 1590, 1594, TARAS + .3, TURKUS_S)


def keja(rodzaj):
    def f(detal=2, odmiana=0):
        if detal == 0:
            import daleko; return daleko.keja(rodzaj)
        b = Bufor(); tlo(b, detal); {'gladka': pokrywy, 'rozdzielnia': rozdzielnia, 'wezwanie': wezwanie}[rodzaj](b, detal); return b
    return f


keja_gladka, keja_rozdzielnia, keja_wezwanie = keja('gladka'), keja('rozdzielnia'), keja('wezwanie')
