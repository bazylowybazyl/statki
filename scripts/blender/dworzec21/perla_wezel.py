# WĘZEŁ PRZESIADKOWY pod Palma Novą: peron-wyspa w nawie szybkiego toru (przęsła 992–995), po stronie miasta, między klingą główną a arkadą.
# Osie jak w innych modułach, ale z liczy się od osi toru (gra stawia moduł na z = −3650): posadzka nawy −598, progi pod żebrami do −548, strop
# ok. 750 nad peronem. Nad pokładem falująca muszla z tablicą odjazdów, dwie windy jak łodygi niosą podróżnych do dworca w ścianie wyrwy.
import numpy as np
from siatka import A, PI, Bufor
from barwy import *
from drobne import bufor, drzewo, kula, lawka, zegar_peronowy
from perla_bryly import fala, lampa_perla, zebro

GS, HD, HX, Z, PODLOGA = 770.0, 104.0, 400.0, -536.0, -598.0
strop = lambda g: 714 + 116 * (1 - min(1, (g / 1010) ** 2))


def obrys(k=1.0, n=64, e=0.0):
    t = np.linspace(0, 2 * PI, n + 1)[:-1]; c, s = np.cos(t), np.sin(t); return [((HX * k + e) * np.sign(a) * abs(a) ** .62, GS + (HD * k + e) * np.sign(b) * abs(b) ** .86) for a, b in zip(c, s)]


def poklad(b, detal):
    n = {2: 72, 1: 32, 0: 14}[detal]; o = lambda k, e=0.0: obrys(k, n, e)
    b.slup([(o(.93), Z - 15), (o(.985), Z - 12), (o(1), Z - 8), (o(1), Z - 6.4), (o(1), Z - 5.6), (o(1), Z - .6), (o(.996), Z)], [MACICA, MUSZLA, MUSZLA, CYJAN, MUSZLA, MUSZLA], gora=False, gladko=False); b.wielokat([(*q, Z) for q in o(.996)], POSADZKA)
    if detal: [b.slup([(o(k), Z + .04), (o(k - w), Z + .05)], [m], dol=False, gora=False) for k, w, m in ((.975, .012, LAMPA), (.93, .02, POSADZKA_C), (.60, .012, MOSIADZ))]
    for x in np.arange(-350, 351, 100.0):                                       # nogi rozszerzone ku górze, poza progami pod żebrami
        for g in (GS - 52, GS + 52):
            if abs(x) > 300 and detal == 0: continue
            b.toczenie((x, g, PODLOGA), [(9, 0), (5.2, 10), (5.6, 28), (11, 42), (17, 48)], MUSZLA, 12 if detal > 1 else 6)
    if detal > 1:                                                              # balustrada od strony klingi i od arkady, przerwana przy windach
        p = np.array(obrys(.985, 120)); q = np.column_stack([p, np.full(len(p), Z)]); b.prety(q, q + A(0, 0, 1.15), .10, .10, MOSIADZ); b.lamana(q + A(0, 0, 1.2), .16, .10, MOSIADZ, zamknij=True); s = np.concatenate([q, q[:1]]); b.kw(np.stack([s[:-1], s[1:], s[1:] + A(0, 0, 1.05), s[:-1] + A(0, 0, 1.05)], 1), SZYBA)


def dach(x, v):
    """Wysokość muszli nad pokładem: trzy garby wzdłuż peronu, krawędź od toru (v = 0) podniesiona, tylna schodzi niżej."""
    f = .5 + .5 * np.cos(2 * PI * x / 262); kon = np.clip((365 - np.abs(x)) / 120, 0, 1) ** .7; return Z + 25 + kon * (16 + 20 * f) * (1 - .55 * v * v) + 7 * (1 - v) * kon


def muszla(b, detal):
    n = {2: 96, 1: 36, 0: 12}[detal]; m = {2: 9, 1: 5, 0: 2}[detal]; xs = np.linspace(-372, 372, n + 1); vs = np.linspace(0, 1, m + 1); g = lambda x, v: GS - 82 * np.cos(np.clip(np.abs(x) / 372, 0, 1) * 1.15) + v * 164 * np.cos(np.clip(np.abs(x) / 372, 0, 1) * 1.15)
    P = np.array([[(x, g(x, v), dach(x, v)) for v in vs] for x in xs]); fala(b, P, MUSZLA, tuple(range(1, m)), ciagle=False); D = P[:, ::-1] - A(0, 0, 1.6); fala(b, D, MACICA if detal else MUSZLA, tuple(range(1, m)))
    for v, s in ((0, -1), (m, 1)):                                              # świecąca krawędź
        q = P[:, v]; r = np.stack([q - A(0, 0, 1.6), q], 1); r = r if s < 0 else r[::-1]; b.siec(r, LAMPA)
    if detal > 1:
        for x in xs[::4]: q = np.array([(x, g(x, v), dach(x, v) - 1.7) for v in np.linspace(.02, .98, 12)]); zebro(b, q, 1.3, 1.6, (0, 0, -1), MUSZLA)
    # tablica pod przednią krawędzią i trąbki, które niosą muszlę
    if detal:
        x0, x1 = -210.0, 210.0; zt = Z + 24; gg = GS - 74; b.kw([[(x0, gg, zt), (x1, gg, zt), (x1, gg, zt + 7.5), (x0, gg, zt + 7.5)]], TABLICA); b.pudlo(x0 - 1, x1 + 1, gg + .1, gg + 1.4, zt - .8, zt + 8.3, MACICA, ''); b.kw([[(x0, gg - .1, zt - .7), (x1, gg - .1, zt - .7), (x1, gg - .1, zt - .2), (x0, gg - .1, zt - .2)]], CYJAN)
        for x in np.arange(-262, 263, 65.5):
            h = float(dach(x, .42)) - Z - 2; b.toczenie((x, GS + 6, Z), [(3.0, 0), (1.5, 2), (1.2, h * .55), (2.0, h * .8), (7.5, h)], [MOSIADZ, MUSZLA, MUSZLA, MUSZLA], 12 if detal > 1 else 6)


def winda(b, x, detal):
    """Łodyga z dwiema windami: szklany szyb z jasnymi kabinami, u góry kielich wrasta w sklepienie."""
    g = GS + 78; h = strop(g) + 4 - Z; n = 28 if detal > 1 else 12 if detal else 7; t = np.linspace(0, 1, 15 if detal > 1 else 8); r = 13.5 + 5 * (1 - t) ** 6 + 46 * np.clip((t - .72) / .28, 0, 1) ** 2.4; p = list(zip(r, t * h)); b.toczenie((x, g, Z), p, MUSZLA, n)
    if detal:
        for k in range(6 if detal > 1 else 3): a = k * 2 * PI / (6 if detal > 1 else 3); u = np.linspace(0, 1, 26 if detal > 1 else 12); f = a + u * 1.9; q = 13.5 + 5 * (1 - u) ** 6 + 46 * np.clip((u - .72) / .28, 0, 1) ** 2.4 + .3; b.lamana(np.column_stack([x + q * np.cos(f), g + q * np.sin(f), Z + u * h]), 1.1, .6, CIEPLE if k % 2 else CYJAN, gora=(0, 0, 1))
        for s in (-1, 1):
            xx, gg = x + s * 21, g - 11; b.toczenie((xx, gg, Z), [(6.2, 0), (6.2, h * .80)], SZYBA if detal > 1 else SZKLO_M, 16 if detal > 1 else 8); b.toczenie((xx, gg, Z), [(6.9, 0), (6.9, 1.2), (6.3, 1.3)], MOSIADZ, 16 if detal > 1 else 8)
            for z in np.linspace(.05, .74, 6): zz = Z + h * (z + .03 * s); b.toczenie((xx, gg, zz), [(0, 0), (4.6, .2), (5.0, 1.2), (5.0, 6.4), (4.2, 7.6), (0, 8)], [MOSIADZ, MOSIADZ, CIEPLE, MOSIADZ, MUSZLA], 10 if detal > 1 else 6)
            for z in np.arange(40, h * .8, 60): b.toczenie((xx, gg, Z + z), [(6.4, 0), (6.4, 1.4)], MOSIADZ, 12 if detal > 1 else 6)


def meble(b):
    for i, x in enumerate(np.arange(-330, 331, 44.0)): b.wstaw(lampa_perla(12.0), [(x, GS - 88 * np.cos(x / 420), Z, PI / 2)]); b.wstaw(lawka(9), [(x + 20, GS - 30, Z), (x + 20, GS + 34, Z, PI)])
    for x in (-300, -165, 165, 300):
        b.toczenie((x, GS, Z), [(13, 0), (14, 1.0), (13.2, 1.5), (12, 1.5), (12, 1.0), (0, 1.3)], [MUSZLA, DREWNO, DREWNO, MUSZLA, ZIELEN_J], 28, gladko=False)
        for k in range(5): a = k * 2.4; q = 8.5 * np.sqrt(k / 4.5); drzewo(b, x + q * np.cos(a), GS + q * np.sin(a), Z + 1.2, 11 + 4 * ((k * 3) % 4) / 3, ('palma', 'daktylowiec', 'palma', 'bananowiec', 'krzew')[k])
    b.wstaw(zegar_peronowy(2.6, 11), [(-60, GS - 40, Z), (60, GS - 40, Z)])


def wezel(detal=2):
    b = Bufor(); poklad(b, detal); muszla(b, detal); [winda(b, x, detal) for x in (-118.0, 118.0)]
    if detal > 1: meble(b)
    return b


def czesci(): return {'perla-wezel': lambda: [wezel(d) for d in (2, 1, 0)]}


if __name__ == '__main__':
    from sprawdz import raport
    for d in (2, 1, 0): raport(f'węzeł {d}', wezel(d))
