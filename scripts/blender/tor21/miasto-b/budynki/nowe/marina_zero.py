# MARINA ZERO: wielki pomost (1840 m) i palec (290 m) między stanowiskami jachtów 437 m. Pomost biegnie wzdłuż +Y od nabrzeża (y −920) do głowicy
# (y +920), na niej klub pod muszlą. Palce odchodzą od osi pomostu w bok (+X), od x = 20 do 310; druga strona to ten sam model obrócony o 180°.
# z = 0 to lustro laguny; pokład pomostu na z = 12, palca na z = 9.
import math
import numpy as np
import elementy as E
import hotele_wspolne as H
from elementy import N, R, K

OPIS = dict(nazwa='Marina Zero', zespol='nabrzeze', rola='powtarzalny', teren='woda', przod=0.0, promien=200.0, odmiany=4, budzet=12000)
pi = math.pi
ZP, ZF, WODA = 12.0, 9.0, 0.0
TEAK = E._k('marina · teak', (.30, .185, .095))


def przekroj(P, prof, zamk=False): E.profil(P, prof, zamk, 20)


def pomost():
    """Aleja nad wodą: dwa pasy teaku, środkiem szpaler palm w długich donicach, zadaszone przystanki elektrycznych wagoników, latarnie."""
    y0, y1 = -920.0, 860.0; ys = np.linspace(y0, y1, 3); w = 20.0
    for s in (1, -1):                                                            # burta: kamień, turkusowa linia nad wodą, biały kant i balustrada
        P = np.column_stack([np.full(3, s * w), ys]); P = P if s > 0 else P[::-1]
        przekroj(P, [(-5, -3, E.KAMIEN), (-3.5, 5.0, E.BETON_J), (0, 7.8, E.TURKUS), (.5, 8.4, E.BIEL), (1.4, 9.4, E.BIEL), (1.4, ZP + 1.1, E.BIEL), (.7, ZP + 1.1, E.BIEL), (.7, ZP, None)])
        A = np.array([(s * 20.7, y0), (s * 20.7, y1)]); E.czworokaty([[(s * 7.2, y0, ZP), (s * 20.7, y0, ZP), (s * 20.7, y1, ZP), (s * 7.2, y1, ZP)]], TEAK, (0, 0, 1)); E.czworokaty([[(s * 18.6, y0, ZP + .04), (s * 19.4, y0, ZP + .04), (s * 19.4, y1, ZP + .04), (s * 18.6, y1, ZP + .04)]], E.CIEPLA, (0, 0, 1))
    E.czworokaty([[(-7.2, y0, ZP), (7.2, y0, ZP), (7.2, y1, ZP), (-7.2, y1, ZP)]], E.POSADZKA, (0, 0, 1)); E.czworokaty([[(-15, y0, 3.2), (15, y0, 3.2), (15, y1, 3.2), (-15, y1, 3.2)]], E.SPOD, (0, 0, -1)); g = E.los(601); Y = np.arange(y0 + 34, y1 - 20, 44.5)
    N.pudla([(sx * 11 - 2.4, sx * 11 + 2.4, y - 2.4, y + 2.4, -22, 4) for y in np.arange(y0 + 30, y1, 89.0) for sx in (-1, 1)], E.BETON_J, 'dg')
    for i, y in enumerate(Y):
        r = i % 5
        if r in (0, 1, 3):                                                       # donica-ławka z palmami i linią światła przy ziemi
            D = E.elipsa(3.0, 16.5, 8, 0, y, 3.4); E.profil(D, [(0, ZP, E.CICHA), (0, ZP + .35, E.BIEL), (.35, ZP + .7, E.BIEL), (.35, ZP + 1.3, E.BIEL), (-.4, ZP + 1.3, None)], True); E.pokrywa(E.odsun(D, -.4, True), ZP + 1.15, E.TRAWA); E.palmy([(0, y + d, ZP + 1.1) for d in (-11.5, 0, 11.5)], (10, 15), i, .6)
        elif r == 2:                                                             # przystanek pod muszlą
            u, v = np.meshgrid(np.linspace(-1, 1, 5), np.linspace(-1, 1, 5), indexing='ij'); S = np.stack([u * 8.6, y + v * 13 * (1 - .22 * u ** 2), ZP + 4.4 + 2.6 * (1 - u ** 2) - 1.0 * (1 - v ** 2) * (1 - u ** 2)], 2); E.plat(S, E.MUSZLA, (0, 0, 1), 50); E.plat(S - (0, 0, .35), E.CIEPLA, (0, 0, -1), 50); [R.rura([(sx * 5.6, y + sy * 8, ZP), (sx * 6.2, y + sy * 8.4, ZP + 5.4)], .26, E.ZLOTO, 4, (False, False)) for sx in (-1, 1) for sy in (-1, 1)]; N.pudla([(-3.4, -2.0, y - 7, y + 7, ZP, ZP + .55), (2.0, 3.4, y - 7, y + 7, ZP, ZP + .55)], E.BIEL, 'd')
        else:                                                                   # pawilon: bar albo biuro bosmana
            N.obrotowa(0, y, [(ZP, 5.2, E.CICHA), (ZP + .4, 5.2, E.SZKLO_C), (ZP + 1.1, 5.2, E.SALA), (ZP + 3.8, 5.2, E.BIEL), (ZP + 4.3, 8.2, E.BIEL), (ZP + 4.8, 7.8, E.MUSZLA), (ZP + 7.2, 1.6, E.ZLOTO), (ZP + 7.9, 0, None)], 16); E.parasole([(sx * 10, y + sy * 7, ZP) for sx in (-1, 1) for sy in (-1, 0, 1)], 2.5, 2.7, ((0, 1), (0, 2), (3, 0))[i % 3], i, 5)
        if i % 2:                                                               # wagonik na pasie jezdnym
            s = 1 if i % 4 == 1 else -1; x = s * 11.5; N.pudla([(x - 1.4, x + 1.4, y + 14 + k * 5.2, y + 18.6 + k * 5.2, ZP + .4, ZP + 1.5) for k in range(3)], E.TKANINA[(1, 2, 0)[i % 3]], 'd'); N.pudla([(x - 1.5, x + 1.5, y + 13.8 + k * 5.2, y + 18.8 + k * 5.2, ZP + 2.9, ZP + 3.1) for k in range(3)], E.BIEL); N.pudla([(x - 1.3, x + 1.3, y + 14.2 + k * 5.2, y + 14.4 + k * 5.2, ZP + 1.5, ZP + 2.9) for k in range(3)], E.BIEL, 'dg')
    for y in np.arange(y0 + 12, y1, 44.5):
        for s in (1, -1): R.rura([(s * 17.6, y, ZP), (s * 17.6, y, ZP + 6.0), (s * 14.8, y, ZP + 6.8)], .17, E.BIEL, 4, (False, False)); E.lampion((s * 14.6, y, ZP + 6.3), .55, n=4)
    n = 130; x = g.choice([-1, 1], n) * g.uniform(8, 17.5, n); E.ludzie(np.column_stack([x, g.uniform(y0, y1, n), np.full(n, ZP)]), 9)
    for k in range(6):                                                          # nasady palców: portal z numerem stanowiska
        y = -920 + 190 + 134 + k * 268 - 0.0
        for s in (1, -1): N.pudla([(s * 21.5 - .6, s * 21.5 + .6, y + d - .6, y + d + .6, ZP - 1, ZP + 7.5) for d in (-5, 5)], E.BIEL, 'd'); N.pudla([(s * 21.5 - .9, s * 21.5 + .9, y - 6.4, y + 6.4, ZP + 7.5, ZP + 9.6)], E.ZLOTO); E.czworokaty([[(s * 21.5 - s * .95, y - 5.6, ZP + 7.9), (s * 21.5 - s * .95, y + 5.6, ZP + 7.9), (s * 21.5 - s * .95, y + 5.6, ZP + 9.2), (s * 21.5 - s * .95, y - 5.6, ZP + 9.2)]], E.TURKUS, (-s, 0, 0))
    glowica()


def glowica():
    """Koniec pomostu: okrągły taras z klubem pod muszlą z siedmiu fałd, basen na krawędzi i światło wejścia do mariny."""
    y = 930.0; N.obrotowa(0, y, [(-14, 40, E.KAMIEN), (6.5, 58, E.KAMIEN), (7.8, 70, E.TURKUS), (8.5, 70.6, E.BIEL), (9.6, 71.4, E.BIEL), (ZP + 1.1, 71.4, E.BIEL), (ZP + 1.1, 70.6, E.BIEL), (ZP, 70.6, TEAK), (ZP, 0, None)], 48)
    P = E.elipsa(40, 34, 28, 0, y - 4, 2.4); q, z = H.warstwa(P, ZP, 11, wysun=5, szklo=.66, swiatlo=E.CIEPLA, okna=E.SALA2, posadzka=E.POSADZKA, cof=8); P2 = E.elipsa(27, 22, 24, 0, y - 6, 2.4); H.warstwa(P2, z, 11, wysun=4, szklo=.66, swiatlo=E.CIEPLA, cof=2); zt = z + 11; E.pokrywa(P2, zt, E.POSADZKA)
    f = np.linspace(-.05 * pi, 1.05 * pi, 15); zeb = 1 + .07 * (np.arange(15) % 2); S = np.stack([np.stack([33 * r * np.cos(f) * zeb, y - 20 + 40 * r * np.sin(f) * zeb, zt + 5 + 24 * (1 - r ** 2) + 2.6 * (np.arange(15) % 2) * r], 1) for r in np.linspace(.05, 1, 6)], 1); E.plat(S, E.MUSZLA, (0, 0, 1), 12); E.plat(S - (0, 0, 1.1), E.SALA2, (0, 0, -1), 12); E.plat(np.stack([S[:, -1], S[:, -1] - (0, 0, 1.1)], 1), E.CIEPLA, ('od', (0, y - 20, zt)), 20)
    for i in range(1, 15, 2): R.rura([(*(np.array((0, y - 6)) + (S[i, -1, :2] - (0, y - 6)) * .72), zt), S[i, -1] - (0, 0, .7)], .6, E.ZLOTO, 4, (False, False)); R.rura(S[i] + (0, 0, .2), .45, E.ZLOTO, 3, (False, False))
    a = np.linspace(28, 152, 13); B = np.concatenate([E.elipsa(69, 69, 12, 0, y, 2, 0, 28, 152), E.elipsa(60, 60, 12, 0, y, 2, 0, 28, 152)[::-1]]); E.basen(B, ZP, 1.0, przelew=(0, 1)); q = E.elipsa(55, 55, 14, 0, y, 2, 0, 24, 156); E.lezaki(np.column_stack([q, np.full(len(q), ZP + .05)]), 1.57); E.parasole(np.column_stack([q[::2], np.full(len(q[::2]), ZP)]), 2.7, 2.7, (0, 1), 7); q = E.elipsa(62, 62, 10, 0, y, 2, 0, 168, 372); E.palma_w_donicy(np.column_stack([q, np.full(len(q), ZP)]), (9, 13), 8, 1.6); H.zycie(E.elipsa(58, 58, 24, 0, y), ZP + .05, 50, 9)
    N.obrotowa(0, y + 64.6, [(ZP, 3.0, E.BIEL), (ZP + 16, 1.7, E.SALA), (ZP + 20, 1.9, E.BIEL), (ZP + 20.6, 3.2, E.ZLOTO), (ZP + 22.5, .4, None)], 12); E.lampion((0, y + 64.6, ZP + 24), 1.6, E.TURKUS, 6)


def palec(odm):
    """Palec między dwoma jachtami: ciężki pokład na palach, odbojnice, polery wielkości człowieka, słupy zasilania, trapy sięgają 43 m w bok, do burty jachtu.
    0 — z obsługą paliwową (ramiona), 1 — z salonem powitalnym na końcu, 2 — z przesuwnymi trapami i bagażownią."""
    x0, x1 = 20.0, 310.0; w = 4.6
    for s in (1, -1):
        P = np.array([(x0, s * w), (x1 - 6, s * w)]); P = P[::-1] if s > 0 else P; przekroj(P, [(-1.4, 4.4, E.BETON_J), (0, 6.6, E.TURKUS), (.3, 7.0, E.BIEL), (.8, 7.6, E.BIEL), (.8, ZF + .35, E.BIEL), (.1, ZF + .35, E.BIEL), (.1, ZF, None)]); X = np.arange(x0 + 16, x1 - 14, 22.0); N.pudla([(x - 1.5, x + 1.5, *sorted((s * (w + .8), s * (w + 2.5))), 2.0, 8.0) for x in X], E.CIEMNE); N.pudla([(x - 1.7, x + 1.7, *sorted((s * (w + .7), s * (w + 1.0))), 1.6, 8.4) for x in X], E.ZLOTO)
        for x in X[:-1] + 11: N.obrotowa(x, s * (w - .7), [(ZF, .55, E.CIEMNE), (ZF + .8, .42, E.ZLOTO), (ZF + 1.05, .75, E.ZLOTO), (ZF + 1.3, .6, None)], 6); E.pokrywa(E.elipsa(.6, .6, 6, x, s * (w - .7)), ZF + 1.3, E.ZLOTO)
        E.czworokaty([[(x0, s * (w - .15), ZF + .05), (x1 - 8, s * (w - .15), ZF + .05), (x1 - 8, s * (w - .5), ZF + .05), (x0, s * (w - .5), ZF + .05)]], E.CIEPLA, (0, 0, 1))
    E.czworokaty([[(x0, -w - .1, ZF), (x1, -w - .1, ZF), (x1, w + .1, ZF), (x0, w + .1, ZF)]], TEAK, (0, 0, 1)); E.czworokaty([[(x0, -3.2, 4.4), (x1, -3.2, 4.4), (x1, 3.2, 4.4), (x0, 3.2, 4.4)]], E.SPOD, (0, 0, -1)); N.pudla([(x - 1.3, x + 1.3, -2.6, 2.6, -22, 4.6) for x in np.arange(x0 + 8, x1, 36.0)], E.BETON_J, 'dg')
    E.czworokaty([[(x0 + 2, -4.8, ZF + .02), (x0 - 1.0, -4.8, ZP), (x0 - 1.0, 4.8, ZP), (x0 + 2, 4.8, ZF + .02)]], TEAK, (0, 0, 1)); g = E.los(610, odm)
    for i, x in enumerate(np.arange(x0 + 12, x1 - 22, 24.0)):                    # słupy zasilania z lampą, na przemian po obu stronach
        s = 1 if i % 2 else -1; N.pudla([(x - .5, x + .5, s * 3.0 - .4, s * 3.0 + .4, ZF, ZF + 1.7)], E.BIEL, 'd'); E.czworokaty([[(x - .35, s * 3.0 - s * .42, ZF + .9), (x + .35, s * 3.0 - s * .42, ZF + .9), (x + .35, s * 3.0 - s * .42, ZF + 1.4), (x - .35, s * 3.0 - s * .42, ZF + 1.4)]], E.TURKUS, (0, -s, 0)); R.rura([(x, s * 3.3, ZF), (x, s * 3.3, ZF + 5.2), (x, s * 1.8, ZF + 5.8)], .13, E.BIEL, 4, (False, False)); E.lampion((x, s * 1.6, ZF + 5.4), .42, n=4)
    for i, x in enumerate((92.0, 212.0)):                                       # wieża trapu: szklany szyb i kładki na wysokość pokładów (ok. 40 m nad wodą)
        s = 1 if i else -1; N.pudla([(x - 3, x + 3, -3, 3, ZF, 47)], E.SZKLO, 'dg'); N.pilastry(np.array([(x + 3, -3), (x + 3, 3), (x - 3, 3), (x - 3, -3)]), ZF, 47, 6.0, .7, .3, E.BIEL, True); N.pudla([(x - 3.8, x + 3.8, -3.8, 3.8, 47, 48.2), (x - 3.6, x + 3.6, -3.6, 3.6, 33.0, 34.0)], E.BIEL); E.czworokaty([[(x - 3.05, -2.4, z), (x - 3.05, 2.4, z), (x - 3.05, 2.4, z + .5), (x - 3.05, -2.4, z + .5)] for z in (20, 30, 40)], E.CIEPLA, (-1, 0, 0)); E.lampion((x, 0, 49.3), .9, E.LAMPA, 5)
        for t in (s, -s): z = 34.0 if t == s else 42.0; A = np.array([(x - 1.3, t * 3), (x + 1.3, t * 3), (x + 1.3, t * 43), (x - 1.3, t * 43)]); N.pudla([(x - 1.4, x + 1.4, *sorted((t * 3, t * 43)), z - .9, z)], E.BIEL); N.pudla([(x - 1.45, x + 1.45, *sorted((t * 3.2, t * 42)), z + 2.6, z + 2.8)], E.TKANINA[(0, 1, 2)[odm]]); R.rura([(x, t * 3, z - 17), (x, t * 27, z - .9)], .4, E.ZLOTO, 4, (False, False)); N.pudla([(x - 2.6, x + 2.6, *sorted((t * 38, t * 43.5)), z - 1.4, z + 3.4)], E.BIEL); E.czworokaty([[(x - 1.42, t * 3, z + 1.0), (x - 1.42, t * 43, z + 1.0), (x - 1.42, t * 43, z + 1.2), (x - 1.42, t * 3, z + 1.2)]], E.CICHA, (-1, 0, 0))
    if odm == 1:                                                                # salon powitalny
        c = x1 + 6; P = E.elipsa(19, 13, 22, c, 0, 2.5); przekroj(P, [(-3, 2.0, E.KAMIEN), (0, 6.6, E.TURKUS), (.3, 7.0, E.BIEL), (.9, 7.8, E.BIEL), (.9, ZF + 1.0, E.BIEL), (.2, ZF + 1.0, E.BIEL), (.2, ZF, None)], True); E.pokrywa(P, ZF, TEAK); E.pokrywa(E.odsun(P, -3, True), 2.0, E.SPOD, True); G = E.elipsa(10, 6.5, 18, c, 0, 2.5); E.profil(G, [(0, ZF, E.SALA), (0, ZF + 4.2, E.BIEL), (3.0, ZF + 4.6, E.CIEPLA), (3.6, ZF + 5.0, E.BIEL), (3.4, ZF + 5.6, E.MUSZLA), (-3.0, ZF + 8.0, None)], True, 40); E.pokrywa(E.odsun(G, -3.0, True), ZF + 8.0, E.ZLOTO); E.palma_w_donicy([(c - 14, y, ZF) for y in (-7, 7)] + [(c + 15, 0, ZF)], (7, 10), 3, 1.2); E.parasole([(c + 12, y, ZF) for y in (-6, 6)], 2.4, 2.6, (0, 1), 3); H.zycie(P, ZF + .05, 16, 5)
    else:
        c = x1 - 6; a = np.linspace(-pi / 2, pi / 2, 9); P = np.column_stack([c + 5.4 * np.cos(a), 5.4 * np.sin(a)]); przekroj(P, [(-1.4, 4.4, E.BETON_J), (0, 6.6, E.TURKUS), (.3, 7.0, E.BIEL), (.5, ZF + .35, E.BIEL), (-.2, ZF + .35, None)]); E.pokrywa(P, ZF + .02, TEAK); N.obrotowa(c, 0, [(ZF, 1.6, E.BIEL), (ZF + 8, .9, E.SALA), (ZF + 10, 1.0, E.BIEL), (ZF + 10.4, 1.8, E.ZLOTO), (ZF + 11.6, .3, None)], 10); E.lampion((c, 0, ZF + 12.4), .9, E.TURKUS, 5)
    if odm == 0:                                                                # ramiona paliwowe z przewodami
        for i, x in enumerate((60, 150, 246)):
            s = 1 if i % 2 else -1; N.obrotowa(x, 0, [(ZF, 2.0, E.BIEL), (ZF + 2, 1.5, E.BIEL), (ZF + 16, 1.1, E.ZLOTO), (ZF + 17.5, 1.5, E.BIEL), (ZF + 18.5, 0, None)], 10); A = [(x, 0, ZF + 17), (x + 3, s * 8, ZF + 22), (x + 4, s * 15, ZF + 17)]; R.rura(A, [.8, .65, .45], E.BIEL, 6, (False, False)); R.rura(R.krzywa(np.array([(x, s * .5, ZF + 15), (x + 2, s * 6, ZF + 13), (x + 4, s * 14, ZF + 16)], float), 6), .28, E.CIEMNE, 4, (False, False)); N.pudla([(x - 5, x - 2.4, -1.4, 1.4, ZF, ZF + 2.6)], E.TKANINA[2], 'd'); E.czworokaty([[(x - 5.05, -1, ZF + 1.2), (x - 5.05, 1, ZF + 1.2), (x - 5.05, 1, ZF + 2.1), (x - 5.05, -1, ZF + 2.1)]], E.TURKUS, (-1, 0, 0))
    if odm == 2:                                                                # bagażownia: wózki, skrzynie, markizy
        for i, x in enumerate((52, 128, 170, 260)): H.daszek([(x - 7, -3.6, ZF + 4.2), (x + 7, -3.6, ZF + 3.0), (x + 7, 3.6, ZF + 4.2), (x - 7, 3.6, ZF + 3.0)], ZF, E.TKANINA[(1, 0, 2, 3)[i]], .07, 3, .14); E.skrzynki([(x - 3 + k * 2.1, 1.5, ZF) for k in range(4)], [(1.6, 1.4, 1.2 + .5 * (i % 2))], E.TKANINA[(4, 2, 1, 0)[i]]); E.lezaki([(x - 2, -1.6, ZF), (x + 2, -1.6, ZF)], 0.0)
    q = np.column_stack([g.uniform(x0 + 4, x1 - 8, 26), g.uniform(-2.2, 2.2, 26), np.full(26, ZF + .03)]); E.ludzie(q, 11 + odm); E.palma_w_donicy([(x, 0, ZF) for x in (40, 74, 184, 228, 276)], (5, 7), 12 + odm, .9)


def zbuduj(teren='woda', rodzaj='pomost', odmiana=0):
    if rodzaj == 'pomost': pomost(); return [E.czesc('Marina Zero · pomost')]
    palec(int(odmiana) % 3); return [E.czesc(f'Marina Zero · palec {int(odmiana) % 3 + 1}')]
