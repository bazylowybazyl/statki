# PIERZEJE na półkach Zapadliska, po trzy odmiany.
#   sierp  — Złoty Sierp, h −560: jasne kamienice z arkadami, loggiami i ogrodami na dachu, ciche salony w parterze; złoto i ciepłe okna;
#   srodek — półka −1100: czynszówki załogi z galeriami, przybudówkami, zbiornikami i praniem, na parterze targ; bursztyn, rdza, wyblakła zieleń.
# Lico +Y patrzy ku środkowi Zapadliska, tył ma własne okna i podwórka. Długość 120–240 m, więc na łuku 3 km stoją prosto.
import math
import numpy as np
import elementy as E
import hotele_wspolne as H
from elementy import N, R, K

OPIS = dict(nazwa='Pierzeja Zapadliska', zespol='polswiatek', rola='powtarzalny', teren='taras', przod=70.0, promien=150.0, odmiany=6, budzet=8000)
pi = math.pi
TYNK = E._k('pierzeja tynk ciepły', (.52, .44, .325)); TYNK2 = E._k('pierzeja tynk różowy', (.50, .36, .285)); CEGLA = E._k('pierzeja cegła', (.235, .115, .070)); ZIELONY = E._k('pierzeja wyblakła zieleń', (.115, .165, .145)); OCHRA = E._k('pierzeja ochra', (.275, .185, .095)); BURSZTYN = E._k('pierzeja bursztyn', (1.0, .36, .06), .81)
#          człony: (x od, x do, piętra po 7 m, cofnięcie lica, tynk)
SIERP = ([(-66, -24, 11, 0, 0), (-24, 28, 14, 5, 1), (28, 66, 9, 1, 2)], [(-92, -50, 12, 2, 1), (-50, -14, 17, 0, 0), (-14, 34, 20, 6, 2), (34, 92, 14, 1, 0)], [(-118, -70, 10, 0, 2), (-70, -28, 15, 4, 0), (28, 74, 16, 4, 1), (74, 118, 11, 0, 0)])
SRODEK = ([(-62, -10, 12, 0, 0), (-10, 26, 15, 3, 1), (26, 62, 10, 0, 2)], [(-86, -40, 13, 1, 2), (-40, 10, 17, 4, 0), (10, 48, 12, 0, 1), (48, 86, 15, 3, 2)], [(-108, -66, 11, 0, 1), (-66, -20, 14, 3, 2), (22, 70, 18, 4, 0), (70, 108, 12, 1, 1)])
GL = 24.0                                             # pół głębokości domu


def arkada(x0, x1, y, h, m, sala, krok=11.0, wn=4.0):
    """Parter: filary i łuki, w głębi jasna sala. Ok. 26 trójkątów na przęsło."""
    n = max(2, int(round((x1 - x0) / krok))); b = (x1 - x0) / n; r = b / 2 - 1.3; hs = h - r - 1.6; t = np.linspace(pi, 0, 7); Q = []; E.czworokaty([[(x0, y - wn, 0), (x1, y - wn, 0), (x1, y - wn, h - .8), (x0, y - wn, h - .8)]], sala, (0, 1, 0)); E.czworokaty([[(x0, y - wn, h - .8), (x1, y - wn, h - .8), (x1, y, h - .8), (x0, y, h - .8)]], E.CICHA, (0, 0, -1))
    for i in range(n):
        c = x0 + (i + .5) * b; L = np.column_stack([c + r * np.cos(t), np.full(7, y), hs + r * np.sin(t)]); D = L.copy(); D[:, 2] = h; Q += [[L[j], L[j + 1], D[j + 1], D[j]] for j in range(6)]; W = L - (0, 2.2, 0); E.plat(np.stack([L, W], 1), m, ('do', (c, y, hs - 4)), 40)
    E.czworokaty(Q, m, (0, 1, 0)); X = [x0 + i * b for i in range(n + 1)]; N.pudla([(max(x0, x - 1.3), min(x1, x + 1.3), y - 2.2, y, 0, hs) for x in X], m, 'dgo'); E.czworokaty([[(max(x0, x - 1.3), y, hs), (min(x1, x + 1.3), y, hs), (min(x1, x + 1.3), y, h), (max(x0, x - 1.3), y, h)] for x in X], m, (0, 1, 0))


def obrys(x0, x1, y0, y1, r=5.0): return E.elipsa((x1 - x0) / 2, (y1 - y0) / 2, 16, (x0 + x1) / 2, (y0 + y1) / 2, 7.0)


def kamienica(x0, x1, pieter, cof, t, g, glowna):
    m = (E.MUSZLA, TYNK, TYNK2)[t]; y1 = GL - cof; y0 = -GL + .4 * cof; hp = 15.0; arkada(x0 + .6, x1 - .6, y1, hp, E.PIASKOWIEC if t == 1 else E.KAMIEN, E.SALA if glowna else E.SALA2); N.pudla([(x0 + .6, x1 - .6, y0, y1 - 4.0, 0, hp)], E.KAMIEN, 'dgk'); z = hp; P = np.array([(x1 - .6, y1), (x0 + .6, y1)]); T = np.array([(x0 + .6, y0), (x1 - .6, y0)]); C = np.array([(x0 + .6, y0), (x1 - .6, y0), (x1 - .6, y1), (x0 + .6, y1)])
    E.profil(C, [(0, z, m), (1.8, z + .5, E.CIEPLA), (1.8, z + 1.0, E.BIEL), (1.8, z + 2.0, E.BIEL), (0, z + 2.0, None)], True, 12); z += 2.0; k = 0
    while k < pieter:                                                           # kondygnacje po 14 m: loggie, wykusze, gzymsy
        kr = min(2, pieter - k); h = kr * 7.0; ost = k + kr >= pieter; atyka = ost and kr == 2; d = 4.5 if atyka else 0.0; Cp = np.array([(x0 + .6 + d * .4, y0 + d * .5), (x1 - .6 - d * .4, y0 + d * .5), (x1 - .6 - d * .4, y1 - d), (x0 + .6 + d * .4, y1 - d)])
        if atyka: E.pokrywa(C, z, E.POSADZKA); E.balustrada(E.odsun(C, -.5, True)[[2, 3]], z, 1.1)
        E.profil(Cp, [(0, z, E.SZKLO), (0, z + h - 1.8, E.SPOD), (1.5, z + h - 1.8, E.CICHA if k % 4 else E.CIEPLA), (1.9, z + h - 1.4, E.BIEL), (1.9, z + h, E.BIEL), (0, z + h, None)], True, 12)
        Lp = Cp[[2, 3]]; N.pilastry(Lp, z, z + h - 1.8, 8.4, 3.2, .9, m); N.pilastry(Cp[[0, 1]], z, z + h - 1.8, 13.0, 5.6, .8, m); [N.pilastry(Cp[list(q)], z, z + h - 1.8, 12.0, 5.0, .8, m) for q in ((1, 2), (3, 0))]; W = N._wzdluz(Lp, 8.4, False)
        for i, (x, y, ux, uy) in enumerate(W):                                   # wykusze i balkony w stałym rytmie domu, nie losowo
            if not atyka and (i + t) % 4 == 1 and k and x - 7 > x0: N.pudla([(x - 6.8, x - 1.6, y, y + 2.3, z + 1.0, z + h - 3)], E.SZKLO, 'dgo'); N.pudla([(x - 7.1, x - 1.3, y, y + 2.8, z + h - 3, z + h - 2.2), (x - 7.1, x - 1.3, y, y + 2.8, z + .2, z + 1.0)], E.BIEL, 'o')
            elif (i + t) % 4 == 3 and x - 7 > x0: N.pudla([(x - 7.4, x - 1.0, y, y + 2.2, z + 6.6, z + 7.0)], E.BIEL, 'o'); E.czworokaty([[(x - 7.4, y + 2.2, z + 7), (x - 1.0, y + 2.2, z + 7), (x - 1.0, y + 2.2, z + 8.1), (x - 7.4, y + 2.2, z + 8.1)]], E.ZLOTO, (0, 1, 0))
        z += h; k += kr; C = Cp if atyka else C
    dach(x0, x1, C, z, t, g, glowna); return z


def dach(x0, x1, C, z, t, g, glowna):
    """Dach: ogród z małym basenem albo mansarda z kopułą nad głównym domem."""
    c = C.mean(0); a, b = np.ptp(C, axis=0) / 2; E.balustrada(E.odsun(C, -.4, True), z, 1.2, True); E.pokrywa(C, z + .02, E.POSADZKA)
    if glowna:                                                                  # kopuła salonu: żebra ze złota, latarnia świeci
        r = min(a, b) * .62; N.obrotowa(*c, [(z, r, E.SZKLO_C), (z + 1.0, r, E.SALA), (z + 6.5, r, E.BIEL), (z + 7.4, r * 1.10, E.BIEL), (z + 8.0, r * 1.04, E.MUSZLA), (z + 8 + r * .55, r * .72, E.MUSZLA), (z + 8 + r * .82, r * .26, E.CIEPLA), (z + 11 + r * .82, r * .24, E.ZLOTO), (z + 17 + r * .85, 0, None)], 20)
        for i in range(10): q = i * pi / 5; e = np.array((math.cos(q), math.sin(q))); R.rura([(*(c + e * r * 1.05), z + 8), (*(c + e * r * .74), z + 8 + r * .56), (*(c + e * r * .28), z + 8 + r * .83)], .35, E.ZLOTO, 3, (False, False))
        for s in (-1, 1): E.ogrod(E.elipsa(a * .13, b * .6, 8, c[0] + s * a * .82, c[1], 3), z, 5 + t, 7, (4, 8))
    else:
        og = E.elipsa(a * .42, b * .62, 14, c[0] - a * .46, c[1], 3.0); E.ogrod(og, z, 7 + t, 7.5, (4, 10)); E.basen(E.elipsa(a * .32, b * .30, 14, c[0] + a * .48, c[1] + b * .42, 2.6), z + .05, .8); N.pudla([(c[0] + a * .30, c[0] + a * .72, c[1] - b * .74, c[1] - b * .22, z, z + 4.2)], E.SALA2, 'd'); N.pudla([(c[0] + a * .26, c[0] + a * .76, c[1] - b * .82, c[1] - b * .14, z + 4.2, z + 4.9)], E.BIEL); q = c + np.array([(a * .2, b * .05), (a * .5, b * .02), (a * .8, b * .05)]); E.parasole(np.column_stack([q, np.full(3, z)]), 2.3, 2.5, (0, 1), t); H.zycie(C, z + .1, 6, int(x0) % 9 + 1, 2)


def sierp(odm):
    g = E.los(560, odm); Z = SIERP[odm]; naj = max(range(len(Z)), key=lambda i: Z[i][2]); H_ = [kamienica(*z, g, i == naj) for i, z in enumerate(Z)]
    if odm == 2: brama(-28, 28, H_[1], E.BIEL, E.CIEPLA, True)
    x0, x1 = Z[0][0], Z[-1][1]; q = np.arange(x0 + 8, x1 - 4, 15.0); E.palma_w_donicy(np.column_stack([q, np.full(len(q), GL + 7.5), 0 * q]), (8, 12), 4 + odm, 1.4); M = np.arange(x0 + 15, x1 - 10, 22.0)
    for i, x in enumerate(M): E.markiza([(x - 5, GL - 1, 6.4), (x + 5, GL - 1, 6.4), (x + 5, GL + 5, 4.4), (x - 5, GL + 5, 4.4)], E.TKANINA[(0, 4, 3)[i % 3]], .03, 2, False); E.lampion((x + 9, GL + 5.5, 4.2), .55, n=4)
    P = np.column_stack([g.uniform(x0, x1, 40), g.uniform(GL + 1, GL + 14, 40), np.zeros(40)]); E.ludzie(P, odm + 1)


def brama(x0, x1, h, m, linia, ogrod):
    """Przejście przez pierzeję: łuk na pięć pięter, nad nim most z salą albo galeriami."""
    c, r = (x0 + x1) / 2, (x1 - x0) / 2; t = np.linspace(pi, 0, 15); z0, zb = 34.0, 34 + r * .95; L = np.column_stack([c + r * np.cos(t), z0 + r * .82 * np.sin(t)]); zg = min(h, zb + 30)
    for y, ku in ((GL - 7, 1), (-GL + 7, -1)): E.plat(np.stack([np.column_stack([L[:, 0], np.full(15, y), L[:, 1]]), np.column_stack([L[:, 0], np.full(15, y), np.full(15, zb)])], 1), m, (0, ku, 0), 5); Q = np.column_stack([L[:, 0], np.full(15, y + ku * .5), L[:, 1]]); E.plat(np.stack([Q, Q + (0, 0, 1.8)], 1), linia, (0, ku, 0), 30)
    A = np.column_stack([L[:, 0], np.full(15, GL - 7), L[:, 1]]); B = A.copy(); B[:, 1] = -GL + 7; E.plat(np.stack([A, B], 1), E.SPOD, (0, 0, -1), 40); C = np.array([(x0, -GL + 7), (x1, -GL + 7), (x1, GL - 7), (x0, GL - 7)]); z = zb
    while z < zg - 6: E.profil(C, [(0, z, E.SZKLO if ogrod else E.SALA2), (0, z + 7.5, E.SPOD), (1.8, z + 7.5, linia if z == zb else E.CICHA), (2.2, z + 8, m), (2.2, z + 10, m), (0, z + 10, None)], True, 12); z += 10
    E.pokrywa(E.odsun(C, 1, True), z, E.POSADZKA)
    if ogrod: E.ogrod(E.odsun(C, -2.5, True), z, 9, 8, (5, 11))
    else: H.daszek([(x0 + 3, -12, z + 9), (x1 - 3, -12, z + 5), (x1 - 3, 12, z + 9), (x0 + 3, 12, z + 5)], z, E.TKANINA[3], .08, 3, .3)


def czynszowka(x0, x1, pieter, cof, t, g, odm):
    """Dom załogi: żelbetowa rama, cegła, galerie od lica z poręczą i drzwiami, klatka schodowa na zewnątrz, przybudówki."""
    m = (CEGLA, OCHRA, ZIELONY)[t]; y1, y0 = GL - 4 - cof, -GL + .5 * cof; z = 9.0; x0, x1 = x0 + .4, x1 - .4; E.czworokaty([[(x0, y1 - 3, 0), (x1, y1 - 3, 0), (x1, y1 - 3, z), (x0, y1 - 3, z)]], E.SALA2 if (t + odm) % 2 else E.SALA, (0, 1, 0)); n = max(2, int((x1 - x0) / 9)); X = np.linspace(x0, x1, n + 1); N.pudla([(max(x0, x - .8), min(x1, x + .8), y1 - 3, y1 + 3.6, 0, z) for x in X], E.BETON_J, 'dg'); N.pudla([(x0, x1, y0, y1 - 3, 0, z)], E.BETON_J, 'dgk'); zg = z + pieter * 7.0
    N.pudla([(x0, x1, y0, y1, z, zg)], m, 'd'); Q, S, D_ = [], [], []; k_ = g.random((pieter, n))
    for p in range(pieter):
        zp = z + p * 7.0; N.pudla([(x0, x1, y1, y1 + 3.6, zp - .6, zp)], E.BETON_J, 'o'); A = np.array([(x1, y1 + 3.5), (x0, y1 + 3.5)]); N.tasma(A, zp + .55, A, zp + 1.25, (E.BLACHA, E.RDZA, m)[(p + t) % 3], False, 1.0)
        for i in range(n):
            c = (X[i] + X[i + 1]) / 2; b = (X[1] - X[0]) / 2; (Q if k_[p, i] < .48 else S).append([(c - b * .72, y1 + .06, zp + .9), (c + b * .20, y1 + .06, zp + .9), (c + b * .20, y1 + .06, zp + 5.0), (c - b * .72, y1 + .06, zp + 5.0)]); D_.append([(c + b * .38, y1 + .06, zp + .1), (c + b * .76, y1 + .06, zp + .1), (c + b * .76, y1 + .06, zp + 4.6), (c + b * .38, y1 + .06, zp + 4.6)])
        if p % 3 == 1: E.czworokaty([[(x0, y1 + 3.62, zp - .55), (x1, y1 + 3.62, zp - .55), (x1, y1 + 3.62, zp - .15), (x0, y1 + 3.62, zp - .15)]], E.CICHA, (0, 1, 0))
    E.czworokaty(Q, E.SALA2, (0, 1, 0)); E.czworokaty(S, E.SZKLO_C, (0, 1, 0)); E.czworokaty(D_, E.RDZA if t != 0 else E.BLACHA, (0, 1, 0)); N.pudla([(max(x0, x - .5), min(x1, x + .5), y1 + 2.8, y1 + 3.6, z, zg) for x in X[::2]], E.BETON_J, 'dgo'); T = np.array([(x0, y0), (x1, y0)])
    E.czworokaty([[(x0 + 2 + i * 9.0, y0 - .06, zz), (x0 + 7.4 + i * 9.0, y0 - .06, zz), (x0 + 7.4 + i * 9.0, y0 - .06, zz + h_), (x0 + 2 + i * 9.0, y0 - .06, zz + h_)] for i in range(int((x1 - x0) / 9)) for zz, h_ in ((z + 3, zg - z - 9),)], E.SZKLO, (0, -1, 0)); [E.czworokaty([[(x, y0 + 8, z + 4), (x, y0 + 20, z + 4), (x, y0 + 20, zg - 6), (x, y0 + 8, zg - 6)]], E.SZKLO, (s, 0, 0)) for x, s in ((x0 - .05, -1), (x1 + .05, 1))]
    E.dobudowki(np.array([(x1 - 3, y1 + 3.6), (x0 + 3, y1 + 3.6)]), z + 6, zg - 8, max(3, int((x1 - x0) / 9)), odm * 7 + int(abs(x0)) % 13, (2.5, 5), (6, 12), (4, 6.5), .6); E.dobudowki(T, z, zg - 8, 4, int(abs(x1)) % 11, (3, 7), (7, 14), (4, 8), .5)
    N.pudla([(x0 - .6, x1 + .6, y0 - .6, y1 + 4.0, zg, zg + 1.4)], E.BETON_J); xr = x0 + (x1 - x0) * g.uniform(.2, .4); N.obrotowa(xr, y0 + 14, [(zg + 1.4, .6, E.BLACHA), (zg + 4.0, 4.2, E.RDZA), (zg + 11, 4.2, E.BLACHA), (zg + 13, .3, None)], 12); [N.pudla([(xr + sx * 3 - .25, xr + sx * 3 + .25, y0 + 14 + sy * 3 - .25, y0 + 14 + sy * 3 + .25, zg + 1.4, zg + 5)], E.BLACHA, 'dg') for sx in (-1, 1) for sy in (-1, 1)]
    xs = x0 + (x1 - x0) * .68; N.pudla([(xs - 6, xs + 6, y0 + 5, y0 + 15, zg + 1.4, zg + 6.5)], m, 'd'); E.czworokaty([[(xs - 4, y0 + 15.06, zg + 2.2), (xs + 4, y0 + 15.06, zg + 2.2), (xs + 4, y0 + 15.06, zg + 5), (xs - 4, y0 + 15.06, zg + 5)]], E.SALA, (0, 1, 0)); H.daszek([(xs - 11, y1 - 13, zg + 7), (xs + 11, y1 - 13, zg + 4.5), (xs + 11, y1 + 2, zg + 7), (xs - 11, y1 + 2, zg + 4.5)], zg + 1.4, E.TKANINA[int(g.integers(0, 5))], .08, 3, .2); H.zycie(np.array([(x0 + 2, y0 + 16), (x1 - 2, y0 + 16), (x1 - 2, y1), (x0 + 2, y1)]), zg + 1.45, 7, int(abs(x0)) % 7 + 2, 1); return zg


def srodek(odm):
    g = E.los(580, odm); Z = SRODEK[odm]; H_ = [czynszowka(*z, g, odm) for z in Z]
    if odm == 2: brama(-20, 22, H_[1], E.BETON_J, BURSZTYN, False)
    # zewnętrzne schody na styku domów: zygzak z podestami, z daleka czytelny jak zamek błyskawiczny
    x = Z[1][0] if odm != 2 else Z[2][1]; y = GL + 2.6; ile = int((min(H_[0], H_[1]) - 9) / 7)
    for i in range(ile): z0, z1 = 9 + i * 7.0, 16 + i * 7.0; xa, xb = (x - 6, x + 6) if i % 2 else (x + 6, x - 6); Q = [(xa, y, z0), (xb, y, z1), (xb, y + 2.4, z1), (xa, y + 2.4, z0)]; E.czworokaty([Q], E.BLACHA, (0, 0, 1)); E.czworokaty([[(p, q, r - .4) for p, q, r in Q]], E.CIEMNE, (0, 0, -1)); E.czworokaty([[(xa, y + 2.45, z0 + .8), (xb, y + 2.45, z1 + .8), (xb, y + 2.45, z1 + 1.4), (xa, y + 2.45, z0 + 1.4)]], E.RDZA, (0, 1, 0)); N.pudla([(min(xb, xb + 3 * (1 if xb > x else -1)), max(xb, xb + 3 * (1 if xb > x else -1)), y - .2, y + 2.6, z1 - .4, z1)], E.BLACHA)
    x0, x1 = Z[0][0], Z[-1][1]
    for i, x in enumerate(np.arange(x0 + 10, x1 - 6, 24.0)): E.stragan(x, GL + 11, 0, pi, i + odm, 7.0); E.markiza([(x + 6, GL - 2, 8), (x + 17, GL - 2, 8), (x + 17, GL + 9, 5.6), (x + 6, GL + 9, 5.6)], E.TKANINA[(1, 3, 2, 4)[i % 4]], .05, 2, True, .18)
    for i in range(3 + odm):                                                    # szyldy pionowe w bursztynie, najwyżej jeden na dom
        a, b, p, c, _ = Z[i % len(Z)]; x = a + (b - a) * (.25 + .5 * (i > 2)); y = GL - c + .3; z = 24 + 12 * (i % 2); N.pudla([(x - .4, x + .4, y - .4, y + 3.8, z - .5, z + 18.5)], E.CIEMNE); E.czworokaty([[(x + s * .46, y + .3, z), (x + s * .46, y + 3.4, z), (x + s * .46, y + 3.4, z + 18), (x + s * .46, y + .3, z + 18)] for s in (-1, 1)], BURSZTYN, [(-1, 0, 0), (1, 0, 0)])
    r = [(x0, GL + .5, 40), ((x0 + x1) / 2 - 20, GL + .8, 38), ((x0 + x1) / 2 + 20, GL + .5, 41), (x1, GL + .5, 39)]; E.rury(R.krzywa(np.array(r, float), 8), .8, 2, 2.2, (E.RDZA, E.BETON_J), n=4); P = np.column_stack([g.uniform(x0, x1, 60), g.uniform(GL + 2, GL + 18, 60), np.zeros(60)]); E.ludzie(P, odm + 11)


def zbuduj(teren='taras', rodzaj='sierp', odmiana=0): (sierp if rodzaj == 'sierp' else srodek)(int(odmiana) % 3); return [E.czesc(f'Pierzeja · {rodzaj} {int(odmiana) % 3 + 1}')]
