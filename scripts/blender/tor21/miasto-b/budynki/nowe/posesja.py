# POSESJA SZEFA na końcu liścia palmy (16 sztuk, 3 odmiany). Język willi „Liść”, tylko większy: trzy dachy-liście nad szkłem, basen na całą
# szerokość, wieża z jednego płatka, lądowisko w ogrodzie, okrągły szyb windy do Drugiego Dna, mur z wartowniami i pomost na głębokiej wodzie.
# +X to czubek liścia i otwarta woda, +Y — zatoka po stronie kanału.
import math
import numpy as np
import elementy as E
import hotele_wspolne as H
import willa_lisc as W
from elementy import N, R, K, plat

OPIS = dict(nazwa='Posesja szefa', zespol='polswiatek', rola='powtarzalny', teren='taras', przod=64.0, promien=110.0, odmiany=3, budzet=12000)
pi = math.pi
# liście dachu: (początek, koniec, pół szerokości, z nasady, wznios, przechył); wieża (x, y, kierunek); lądowisko; szyb
ODMIANY = (
    dict(dachy=[((-74, -26), (20, 22), 27, 21, 11, 2), ((-20, -34), (46, 4), 19, 17, 8, -1.5), ((-62, -44), (4, -30), 14, 31, 7, 1)], wieza=(-78, -34, 60), plyta=(62, -18), szyb=(34, -34)),
    dict(dachy=[((30, -36), (-50, 22), 28, 20, 13, -2), ((-34, -40), (-82, -4), 16, 16, 9, 1.5), ((44, -20), (8, 26), 15, 15, 6, 1)], wieza=(48, -40, 118), plyta=(-62, 30), szyb=(-76, -30)),
    dict(dachy=[((-66, 4), (22, -8), 24, 24, 9, 1), ((-60, -30), (10, -42), 15, 16, 8, -1), ((18, -34), (56, 18), 17, 18, 12, 1.5)], wieza=(-20, -48, 90), plyta=(66, -22), szyb=(-76, 34)),
)


def teren_(g, odm):
    P = E.elipsa(92, 60, 44, 0, 0, 3.0); E.profil(P, [(0, -9, E.PIASKOWIEC), (0, 3.9, E.CIEPLA), (.4, 4.5, E.BIEL), (1.0, 4.9, E.BIEL), (1.0, 6.4, E.BIEL), (-.4, 6.4, E.BIEL), (-.4, 5.0, None)], True); E.pokrywa(P, 5.0, E.TRAWA)
    T = E.elipsa(66, 30, 30, -12, 18, 3.2); E.profil(T, [(0, 5, E.PIASKOWIEC), (0, 5.9, E.CICHA), (0, 6.2, E.BIEL), (.5, 6.2, E.BIEL), (.5, 6.9, E.BIEL), (-.3, 6.9, E.BIEL), (-.3, 6.4, None)], True); E.pokrywa(T, 6.4, E.POSADZKA)
    q = np.array([(x, y) for x, y in E.punkty_w(P, 95, 61 + odm, 5) if abs(x + 12) > 62 or y < -14 or y > 50]); hh = g.uniform(4, 12, len(q)); N.drzewa(q[:, 0], q[:, 1], np.full(len(q), 5.0), hh * .48, hh, g, 'gesta', None, .22, 'oranzeria', .5); a = np.radians(np.arange(8, 368, 12.0)); E.palmy(np.column_stack([86 * np.sign(np.cos(a)) * np.abs(np.cos(a)) ** .67, 54 * np.sign(np.sin(a)) * np.abs(np.sin(a)) ** .67, np.full(len(a), 5.0)]), (10, 15), odm + 5)
    for x, y in ((-86, -40), (-86, 40), (82, 44)):                                # wartownie w murze: szkło ze światłem pod płytką muszlą
        N.obrotowa(x, y, [(4, 4.6, E.BIEL), (9.5, 3.8, E.SALA2), (12.0, 3.8, E.BIEL), (12.6, 6.2, E.BIEL), (13.0, 6.0, E.MUSZLA), (14.8, 1.2, E.ZLOTO), (15.4, 0, None)], 12)


def dom(o, odm, g):
    """Trzy bryły szkła pod liśćmi: parter z salonem otwartym na basen, piętro z gabinetem, nad nim sypialnia szefa."""
    for i, (A, B, pol, z0, wz, prz) in enumerate(o['dachy']):
        A, B = np.array(A, float), np.array(B, float); d = B - A; L = np.linalg.norm(d); kat = math.atan2(d[1], d[0]); c = A + d * .42; G = E.elipsa(L * .30, pol * .62, 22, *c, 2.8, kat); z = 6.4; H.warstwa(G, z, 6.6, wysun=3.4, szklo=.78, swiatlo=E.CIEPLA, posadzka=E.DREWNO, cof=6, lekka=True, parapet=1.1); H.scianki(G, z, 5.0, 2.4, 6.5, True)
        U = E.elipsa(L * .20, pol * .42, 18, *(A + d * .36), 2.8, kat); zt = z0 - 1.0; E.profil(U, [(0, z + 6.6, E.SZKLO), (0, zt - 1.2, E.SPOD), (1.8, zt - 1.2, E.CICHA), (2.4, zt - .9, E.BIEL), (2.4, zt, E.BIEL), (0, zt, None)], True); E.pokrywa(E.odsun(U, 2.4, True), zt, E.MUSZLA); os_, zr = W.lisc(A, B, pol, z0, wz, prz, 0.0, 9, 16)
        for j in (6, 9): p = os_[j]; t = d / L; [R.rura([(p[0] - t[1] * s * pol * .45, p[1] + t[0] * s * pol * .45, 6.4), (p[0] - t[1] * s * pol * .30, p[1] + t[0] * s * pol * .30, zr[j] - 1.9)], .5, E.BIEL, 5, (False, False)) for s in (-1, 1)]
        R.rura([(*os_[0], zr[0] - .3), (*(os_[0] - d / L * 7), zr[0] * .5), (*(os_[0] - d / L * 10), 5.0)], [.9, 1.3, 1.8], E.BIEL, 6, (False, False)); E.lampion((*c, 12.2), .9, n=5)
        q = E.punkty_w(E.odsun(G, 3, True), 7, odm * 9 + i, .5); E.ludzie(np.column_stack([q, np.full(len(q), 13.1)]), i + 3)


def basen(odm):
    a = np.linspace(-68, 44, 15); y = 41 + 5.5 * np.sin(np.linspace(0, pi, 15)) + 1.4 * np.sin(a / 11 + odm); zew = np.column_stack([a, y])[::-1]; wew = np.column_stack([a, y - 12 - 3 * np.sin(np.linspace(0, 3 * pi, 15) + odm)])[::-1]; B = H.pas(zew, wew); E.basen(B, 6.4, 1.2, przelew=(0, 1)); E.profil(zew, [(1.3, 1.0, E.PIASKOWIEC), (1.3, 6.3, None)], False)
    N.obrotowa(-8 + 9 * odm, float(np.interp(-8 + 9 * odm, a, y)) - 7, [(6.4, 5.2, E.BIEL), (7.4, 5.2, E.DREWNO), (7.4, 0, None)], 14); E.palmy([(-8 + 9 * odm, float(np.interp(-8 + 9 * odm, a, y)) - 7, 7.3)], (9, 11), 3)      # wysepka z palmą
    q = np.array([(x, 23.5) for x in np.arange(-58, 36, 8.5)]); E.lezaki(np.column_stack([q, np.full(len(q), 6.5)]), 1.57); E.parasole(np.column_stack([q[::2] + (1.4, -.8), np.full(len(q[::2]), 6.5)]), 2.7, 2.7, ((1, 0), (2, 0), (4, 0))[odm], odm); H.zycie(np.array([(-66, 15), (42, 15), (42, 27), (-66, 27)]), 6.5, 22, odm + 90)


def wieza(x, y, kier):
    """Jeden płatek muszli z oknami od środka: gabinet z widokiem na wszystkie liście."""
    k = math.radians(kier); f, s = np.array((math.cos(k), math.sin(k), 0)), np.array((-math.sin(k), math.cos(k), 0)); u, v = np.linspace(-1, 1, 9), np.linspace(0, 1, 18); sz = 11.5 * np.sin(pi * np.clip(v * .78 + .17, 0, 1)) ** .8; S = np.zeros((9, 18, 3))
    for i, a in enumerate(u): S[i] = np.array((x, y, 5.0)) + s * (a * sz)[:, None] + f * (-(sz * .75) * (1 - a * a) + 14 * v ** 2.2)[:, None] + np.array((0, 0, 1.0)) * (62 * v)[:, None]
    c = np.array((x, y, 30.0)) + f * 14; E.platek(S, 1.6, zebra=4, zebro=(1.3, 1.0), okna=1, srodek=c, swiatlo=E.CIEPLA)
    for i in range(6): t = (i + .5) / 9 + .06; w_ = float(np.interp(t, v, sz)) * .80; b = np.array((x, y, 5 + 62 * t)) + f * (14 * t ** 2.2 - w_ * .30); G = np.array([b[:2] + s[:2] * w_ * q + f[:2] * w_ * .42 * (1 - q * q) for q in np.linspace(-1, 1, 7)]); G = G if (G[1] - G[0])[0] * f[1] - (G[1] - G[0])[1] * f[0] < 0 else G[::-1]; H.warstwa(G, b[2], 6.6, wysun=1.6, zamk=False, szklo=.74, lekka=True, parapet=.9, okna=E.SZKLO, swiatlo=E.CICHA)


def ladowisko(x, y):
    N.obrotowa(x, y, [(4.6, 25, E.KAMIEN), (8.2, 25, E.CIEPLA), (8.8, 25.5, E.BIEL), (9.6, 25.5, E.BIEL), (9.6, 24.6, E.POSADZKA), (9.4, 24.0, E.BETON_J), (9.4, 0, None)], 32); a = np.linspace(0, 2 * pi, 33); r = lambda q, h: np.column_stack([x + q * np.cos(a), y + q * np.sin(a), np.full(33, h)])
    plat(np.stack([r(18.4, 9.5), r(17.2, 9.5)], 1), E.TURKUS, (0, 0, 1), 5); E.czworokaty([[(x - 7, y - 8, 9.52), (x - 4.6, y - 8, 9.52), (x - 4.6, y + 8, 9.52), (x - 7, y + 8, 9.52)], [(x + 4.6, y - 8, 9.52), (x + 7, y - 8, 9.52), (x + 7, y + 8, 9.52), (x + 4.6, y + 8, 9.52)], [(x - 4.6, y - 1.2, 9.52), (x + 4.6, y - 1.2, 9.52), (x + 4.6, y + 1.2, 9.52), (x - 4.6, y + 1.2, 9.52)]], E.BIEL, (0, 0, 1))
    P = np.array([(x + dx, y + dy) for dx, dy in ((-9, -3.2), (2, -3.6), (9.5, 0), (2, 3.6), (-9, 3.2))]); N.tasma(P, 10.4, P, 12.2, E.CIEMNE, True, 20); c = P.mean(0); P2 = c + (P - c) * .6; N.tasma(P, 12.2, P2, 13.6, E.SZKLO_C, True, 20); E.pokrywa(P2, 13.6, E.CIEMNE); E.pokrywa(P, 10.4, E.CIEMNE, True); N.pudla([(x - 6, x + 4, y + s * 4.2 - .3, y + s * 4.2 + .3, 9.5, 10.6) for s in (-1, 1)], E.ZLOTO, 'd')      # czarny prom właściciela
    for i in range(8): b = i * pi / 4 + .4; E.lampion((x + 24.2 * math.cos(b), y + 24.2 * math.sin(b), 10.3), .5, E.LAMPA, 4)


def szyb(x, y):
    """Winda do Drugiego Dna: walec z ciemnego szkła pod mosiężną koroną, dookoła krąg światła w posadzce."""
    N.obrotowa(x, y, [(5.0, 10.5, E.POSADZKA), (5.7, 10.5, E.CIEPLA), (5.72, 8.6, E.POSADZKA), (5.75, 7.0, E.SZKLO_C), (8.2, 7.0, E.SALA2), (12.8, 7.0, E.SZKLO_C), (17.5, 7.0, E.ZLOTO), (18.2, 8.6, E.ZLOTO), (19.2, 8.2, E.MUSZLA), (22.0, 3.2, E.CIEPLA), (22.6, 3.0, E.ZLOTO), (25.0, 0, None)], 20); a = np.arange(8) * pi / 4; [R.rura([(x + 7.2 * math.cos(b), y + 7.2 * math.sin(b), 5.7), (x + 7.2 * math.cos(b), y + 7.2 * math.sin(b), 18)], .28, E.ZLOTO, 4, (False, False)) for b in a]


def pomost():
    """Pomost na czubku liścia: głowica z pawilonem straży, motorowa łódź i jacht właściciela."""
    P = np.array([(91.0, 0.0), (150.0, 0.0)]); a, b = E.odsun(P, 3.6, False), E.odsun(P, -3.6, False); z = -2.6; E.plat(np.stack([E.pion(a, z), E.pion(b, z)], 1), E.DREWNO, (0, 0, 1), 5)
    for q, zn in ((a, -1), (b, 1)): A = E.pion(q, z); E.plat(np.stack([A - (0, 0, 1.0), A - (0, 0, .4), A + (0, 0, .25)], 1), lambda i, j: K((E.CIEPLA, E.BIEL)[j]), (0, zn, 0), 5)
    N.pudla([(x - .5, x + .5, y - .5, y + .5, -14, z) for x in np.arange(96, 150, 11.0) for y in (-3, 3)], E.BIEL, 'dg'); N.obrotowa(156, 0, [(-14, 2.4, E.BIEL), (z - 1.4, 2.4, E.BIEL), (z - 1.0, 12.5, E.TURKUS), (z - .4, 12.5, E.BIEL), (z + .3, 12.5, E.BIEL), (z + .3, 12, E.DREWNO), (z + .05, 0, None)], 18); N.obrotowa(157, 0, [(z, 4.4, E.SALA2), (z + 3.0, 4.4, E.BIEL), (z + 3.5, 7.4, E.BIEL), (z + 3.9, 7.0, E.MUSZLA), (z + 5.6, 1.0, E.ZLOTO), (z + 6.2, 0, None)], 12)
    with N.obrot_z(91.4, 0, 0, -pi / 2): E.schody(-3.4, 3.4, 0, 12, -2.6, 5.0, 7)
    E.jacht(122, 11.5, 52, 0, 3, z=-6.5); E.jacht(118, -9.0, 24, pi, 6, z=-6.5)


def zbuduj(teren='taras', odmiana=0):
    odm = int(odmiana) % 3; o = ODMIANY[odm]; g = E.los(520, odm); teren_(g, odm); dom(o, odm, g); basen(odm); wieza(*o['wieza']); ladowisko(*o['plyta']); szyb(*o['szyb']); pomost(); return [E.czesc(f'Posesja · odmiana {odm + 1}')]
