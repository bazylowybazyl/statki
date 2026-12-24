# DOMKI NA WODZIE „KROPLE” — powtarzalny moduł laguny: łuk pomostu na palach i dwanaście domków. Jeden gest: kropla, która właśnie
# spadła na wodę; ogonek każdej odchyla się ku pomostowi, brzuch ze szkła patrzy na lagunę. Dach ze strzechy z jasnym czubkiem, nocą poświata w wodzie. Każdy domek ma pokład, zejście do wody i wannę.
# Dwie odmiany łuku (półksiężyc i esownica), cel 4 tys. trójkątów na moduł.
import math
import numpy as np
import elementy as E
import hotele_wspolne as H
from elementy import N, R, K

OPIS = dict(nazwa='Domki na wodzie „Krople”', zespol='hotele', rola='powtarzalny', teren='woda', przod=0.0, promien=170.0, odmiany=2, budzet=5500)
Z_P = -1.4                                           # pokład: 2,6 m nad lustrem laguny


def kropla(x, y, kier, ziarno, r=6.4, duzy=False):
    """Jeden domek: (x, y) środek, `kier` — kąt ku otwartej wodzie [rad]. Ogonek odchylony w stronę pomostu."""
    c, s = math.cos(kier), math.sin(kier); g = E.los(ziarno, 5); d = g.uniform(.85, 1.1); brzuch = E.SALA2 if g.random() < .62 else E.SZKLO      # w większości domków ktoś jest: brzuch świeci ciepło
    with N.zmien(lambda P: np.column_stack([P[:, 0] - c * ((P[:, 2] - Z_P) / 13.5).clip(0) ** 2.2 * 7.5 * d, P[:, 1] - s * ((P[:, 2] - Z_P) / 13.5).clip(0) ** 2.2 * 7.5 * d, P[:, 2]])):
        N.obrotowa(x, y, [(Z_P, r * .97, brzuch), (Z_P + 3.1, r * 1.02, E.SPOD), (Z_P + 3.1, r * 1.14, E.CIEPLA), (Z_P + 3.25, r * 1.26, E.CIEPLA), (Z_P + 3.62, r * 1.27, E.MUSZLA), (Z_P + 4.4, r * 1.22, H.STRZECHA), (Z_P + 6.6, r * .98, H.STRZECHA), (Z_P + 8.6, r * .62, H.STRZECHA_J), (Z_P + 10.4, r * .32, E.MUSZLA), (Z_P + 13.2, r * .12, E.ZLOTO), (Z_P + 16.8, .03, None)], 10)
    # pokład: krążek większy od domku, przesunięty ku wodzie
    px, py = x + c * 3.4, y + s * 3.4; N.obrotowa(px, py, [(Z_P - .7, r * 1.42, E.CICHA), (Z_P - .45, r * 1.5, E.DREWNO), (Z_P, r * 1.5, E.DREWNO), (Z_P, 0.0, None)], 10); E.pokrywa(E.elipsa(r * 2.5, r * 2.5, 10, px, py), E.Z_WODY + .35, H.TON)                  # turkusowa poświata w wodzie pod domkiem
    if duzy: N.obrotowa(px + c * r * 1.15 - s * r * 1.25, py + s * r * 1.15 + c * r * 1.25, [(Z_P - .6, r * .95, E.DREWNO), (Z_P - .02, r * .95, E.DREWNO), (Z_P - .02, 0.0, None)], 10); E.parasole([(px + c * r * 1.2 - s * r * 1.3, py + s * r * 1.2 + c * r * 1.3, Z_P)], 2.3, 2.5, (0, 3), ziarno); E.lezaki([(px + c * r * 1.5 - s * r * 1.0, py + s * r * 1.5 + c * r * 1.0, Z_P)], kier)
    N.pudla([(px + a * r - .3, px + a * r + .3, py + b * r - .3, py + b * r + .3, E.Z_WODY - 5, Z_P - .6) for a, b in ((.9, .5), (-.9, .5), (.2, -1.0), (-.4, 1.05))], E.DREWNO, 'dg')
    wx, wy = px + c * r * .86 - s * 2.6, py + s * r * .86 + c * 2.6; H.wanna(wx, wy, Z_P, 1.5, 6); lx, ly = px + c * r * .9 + s * 3.0, py + s * r * .9 - c * 3.0; E.lezaki([(lx, ly, Z_P)], kier)
    if g.random() < .7: E.ludzie([(lx - s * 1.5, ly + c * 1.5, Z_P), (wx - c * 2.4, wy - s * 2.4, Z_P)][: int(g.integers(1, 3))], ziarno)
    sx, sy = px + c * r * 1.5, py + s * r * 1.5                                # zejście do wody
    for i in range(3): q = 1.1 * i; N.pudlo(*sorted((sx + c * q - s * 1.2, sx + c * (q + 1.1) + s * 1.2)), *sorted((sy + s * q + c * 1.2, sy + s * (q + 1.1) - c * 1.2)), Z_P - .8 * (i + 1) - .25, Z_P - .8 * (i + 1), E.DREWNO) if abs(c) < .3 or abs(s) < .3 else N.pudlo(sx + c * (q + .55) - 1.0, sx + c * (q + .55) + 1.0, sy + s * (q + .55) - 1.0, sy + s * (q + .55) + 1.0, Z_P - .8 * (i + 1) - .25, Z_P - .8 * (i + 1), E.DREWNO)
    return px, py


def geometria(teren='woda', odmiana=0, do_brzegu=60.0):
    odm = int(odmiana) % 2; t = np.linspace(0, 1, 41)
    if odm == 0: a = np.radians(205 + 130 * t); P = np.stack([150 * np.cos(a), 112 * np.sin(a) + 100], 1)                                  # półksiężyc otwarty ku lagunie
    else: P = np.stack([-140 + 280 * t, 34 + 44 * np.sin(2 * math.pi * (t - .08)) * (1 - .25 * t)], 1)                                    # esownica
    E.pomost(P, 4.2, Z_P, 13.0); j0 = 20 if odm == 0 else 14; E.pomost([P[j0], P[j0] + (0, -do_brzegu * .5), P[j0] + ((6 if odm else 0), -do_brzegu)], 4.2, Z_P, 13.0)
    # pawilon recepcji u nasady: większa kropla i przystań łodzi
    N.obrotowa(*P[j0], [(Z_P - .6, 11.5, E.DREWNO), (Z_P, 11.5, E.DREWNO), (Z_P, 6.0, E.SALA2), (Z_P + 3.4, 6.2, E.SPOD), (Z_P + 3.4, 8.6, E.CIEPLA), (Z_P + 3.6, 9.4, E.MUSZLA), (Z_P + 5.6, 7.0, E.MUSZLA), (Z_P + 8.4, 3.2, E.MUSZLA), (Z_P + 11, .9, E.ZLOTO), (Z_P + 13.6, .05, None)], 12)
    E.ludzie([(*(P[j0] + (q * 3.1 - 5, 8.4 + (q % 2))), Z_P) for q in range(4)], 3 + odm)
    for i in range(12):
        j = 2 + i * 3 + (i > 5) * 3; e = P[min(j + 1, 40)] - P[j - 1]; e /= np.linalg.norm(e); n = np.array((e[1], -e[0])); st = 1 if i % 2 else -1
        if odm == 0: st = -1 if i % 3 else 1                                     # w półksiężycu większość domków patrzy do środka zatoki
        od = (15.5, 21.5, 18.0)[(i * 2 + odm) % 3]; c = P[j] + st * n * od; kier = math.atan2(st * n[1], st * n[0]); kropla(*c, kier, 100 + i + odm * 20, 6.4 if i % 4 else 7.4, i % 4 == 0)      # domki stoją w różnej odległości od pomostu
        E.pomost([P[j], P[j] + st * n * (od - 8.0)], 2.2, Z_P, 30.0)
    for x, y, *_ in N._wzdluz(P, 31.0, False): N.pudlo(x - .12, x + .12, y + 1.8, y + 2.04, Z_P, Z_P + 3.0, E.ZLOTO, 'dg'); E.lampion((x, y + 1.92, Z_P + 3.5), .6, n=4)      # latarnie wzdłuż pomostu
    g = E.los(5 + odm); k = g.integers(0, 40, 16); E.ludzie(np.column_stack([P[k] + g.uniform(-1.4, 1.4, (16, 2)), np.full(16, Z_P)]), 8 + odm)
    q = P[30 if odm == 0 else 34]; E.jacht(q[0] + 9, q[1] + (16 if odm else -14), 17, .4, 3 + odm); q = P[8]; E.jacht(q[0] - 4, q[1] + (15 if odm else -13), 13, 2.2, 5 + odm, zagle=True)


def zbuduj(teren='woda', odmiana=0, do_brzegu=60.0):
    geometria(teren, odmiana, float(do_brzegu)); return [E.czesc(f'Krople · łuk {int(odmiana) % 2 + 1}')] + E.zamknij_ekrany()
