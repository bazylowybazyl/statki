# GROBLA między kanałem a laguną: przęsło 1892 × 62 m, cztery sztuki na odcinku x −560 … 6170. Mur od kanału, środkiem ekspres pod szklanym dachem
# z żebrami, po obu stronach promenady ze szpalerem palm, od laguny schodki na wodę. Odmiana 0 — zwykła, z tarasami widokowymi; 1 — z przystankiem
# ekspresu pod muszlą i kładką nad torem. x środek przęsła, +Y ku kanałowi (y −31 … 31), z = 0 to bulwar (h 22), lustro laguny z = −8.
import math
import numpy as np
import elementy as E
import hotele_wspolne as H
from elementy import N, R, K

OPIS = dict(nazwa='Grobla z ekspresem', zespol='nabrzeze', rola='powtarzalny', teren='taras', przod=31.0, promien=120.0, odmiany=2, budzet=12000)
pi = math.pi
L2, POL, WODA = 946.0, 31.0, -8.0
RT, HT = 9.5, 11.0                                    # tunel: pół szerokości i wysokość dachu


def ciag(prof, xs=(-L2, L2)):
    """Profil w (y, z) przeciągnięty przez całe przęsło: [(y, z, barwa do następnego), …], bieg w lewo patrząc wzdłuż +X od góry muru."""
    for (y0, z0, m), (y1, z1, _) in zip(prof, prof[1:]):
        if m is None: continue
        n = (z1 - z0, -(y1 - y0)); E.czworokaty([[(xs[0], y0, z0), (xs[1], y0, z0), (xs[1], y1, z1), (xs[0], y1, z1)]], m, (0, n[0], n[1]))


def przekroj():
    # od kanału: mur z linią światła i balustrada; promenada; ścianka tunelu; … ; od laguny: niska krawędź i dwa stopnie do wody
    ciag([(POL, -20, E.KAMIEN), (POL, -9, E.SZKLO), (POL, -4.2, E.CIEPLA), (POL + .5, -3.6, E.BIEL), (POL + 1.2, -2.6, E.BIEL), (POL + 1.2, 1.15, E.BIEL), (POL + .5, 1.15, E.BIEL), (POL + .5, 0, E.POSADZKA), (RT + 1.6, 0, E.BIEL), (RT + 1.6, 1.6, E.BIEL), (RT, 1.6, None)])
    ciag([(-RT, 1.6, E.BIEL), (-RT - 1.6, 1.6, E.BIEL), (-RT - 1.6, 0, E.POSADZKA), (-POL + 6.2, 0, E.PIASKOWIEC), (-POL + 6.2, -2.6, E.CICHA), (-POL + 6.2, -3.0, E.DREWNO), (-POL + 2.4, -3.0, E.PIASKOWIEC), (-POL + 2.4, -5.6, E.CICHA), (-POL + 2.4, -6.0, E.PIASKOWIEC), (-POL, -6.0, E.PIASKOWIEC), (-POL, -20, None)])
    for y, sz in ((POL - 2.6, .5), (RT + 3.0, .35), (-RT - 3.0, .35), (-POL + 7.4, .5)): E.czworokaty([[(-L2, y - sz, .04), (L2, y - sz, .04), (L2, y + sz, .04), (-L2, y + sz, .04)]], E.CIEPLA if sz > .4 else E.CICHA, (0, 0, 1))
    for x in (-L2, L2):                                                          # czoła przęsła: skrajne widać z laguny
        E.czworokaty([[(x, a, z0), (x, b, z0), (x, b, z1), (x, a, z1)] for a, b, z0, z1 in ((RT, POL, -20, 0), (-RT, RT, -20, -5.4), (-POL + 6.2, -RT, -20, 0), (-POL, -POL + 6.2, -20, -6))], E.KAMIEN, (x, 0, 0))
    # niecka toru: jasne ściany z linią światła, dwie belki i skład ekspresu
    ciag([(RT, 1.6, E.BIEL), (RT, -1.0, E.CIEPLA), (RT, -1.8, E.BETON_J), (RT, -5.4, E.BETON), (-RT, -5.4, E.BETON_J), (-RT, -1.8, E.CIEPLA), (-RT, -1.0, E.BIEL), (-RT, 1.6, None)])
    for y in (4.4, -4.4): E.czworokaty([[(-L2, y - .9, -4.3), (L2, y - .9, -4.3), (L2, y + .9, -4.3), (-L2, y + .9, -4.3)]], E.BIEL, (0, 0, 1)); [E.czworokaty([[(-L2, y + s * .9, -5.4), (L2, y + s * .9, -5.4), (L2, y + s * .9, -4.3), (-L2, y + s * .9, -4.3)]], E.TURKUS if s > 0 else E.BIEL, (0, s, 0)) for s in (-1, 1)]


def dach(a, b, krok=31.0):
    """Szklana kolebka nad torem: szyby gry, białe żebra co `krok`, mosiężny grzbiet z linią światła."""
    n = max(1, int(round((b - a) / krok))); xs = np.linspace(a, b, n + 1); t = np.linspace(0, pi, 7); Y, Z = RT * np.cos(t), 1.6 + (HT - 1.6) * np.sin(t) ** .85
    for j in range(6): E.czworokaty([[(a, Y[j], Z[j]), (b, Y[j], Z[j]), (b, Y[j + 1], Z[j + 1]), (a, Y[j + 1], Z[j + 1])]], E.w.szyba, (0, math.cos((t[j] + t[j + 1]) / 2), math.sin((t[j] + t[j + 1]) / 2)))
    for x in xs:
        A = np.column_stack([np.full(7, x), Y * 1.0, Z]); O = np.column_stack([np.full(7, x), Y * 1.075, Z + .8 * np.sin(t)]); w = np.array((.55, 0, 0)); E.plat(np.stack([O - w, O + w], 1), E.BIEL, ('od', (x, 0, 2)), 40); E.plat(np.stack([A - w, O - w], 1), E.BIEL, (-1, 0, 0), 5); E.plat(np.stack([A + w, O + w], 1), E.BIEL, (1, 0, 0), 5)
    N.pudla([(a, b, -.6, .6, HT + .05, HT + .75)], E.ZLOTO, 'd'); E.czworokaty([[(a, -.25, HT + .8), (b, -.25, HT + .8), (b, .25, HT + .8), (a, .25, HT + .8)]], E.CIEPLA, (0, 0, 1))


def sklad(x, y, dl=132.0):
    """Ekspres: trzy człony z opływowym czołem, ciemne okna w ciepłym świetle."""
    z = -4.2; X = np.array([-dl / 2, -dl / 2 + 5, -dl / 2 + 14, dl / 2 - 14, dl / 2 - 5, dl / 2]) + x; W = np.array([.5, 1.5, 1.75, 1.75, 1.5, .5]); H_ = np.array([1.2, 3.1, 4.1, 4.1, 3.1, 1.2])
    for s in (-1, 1): E.plat(np.stack([np.column_stack([X, y + s * W, 0 * X + z]), np.column_stack([X, y + s * W * 1.05, z + H_ * .40])], 1), E.BIEL, (0, s, 0), 30); E.plat(np.stack([np.column_stack([X, y + s * W * 1.05, z + H_ * .40]), np.column_stack([X, y + s * W, z + H_ * .74])], 1), E.SALA2, (0, s, 0), 30); E.plat(np.stack([np.column_stack([X, y + s * W, z + H_ * .74]), np.column_stack([X, y + s * W * .55, z + H_])], 1), E.TKANINA[1], (0, s, .6), 30)
    E.plat(np.stack([np.column_stack([X, y - W * .55, z + H_]), np.column_stack([X, y + W * .55, z + H_])], 1), E.BIEL, (0, 0, 1), 30)


def promenady(g, wolne=lambda x: True):
    """Szpaler palm w donicach-ławkach, latarnie, kioski, ludzie; co drugie pole taras nad wodą z parasolami."""
    for i, x in enumerate(np.arange(-L2 + 22, L2, 43.0)):
        if not wolne(x): continue
        for y in (POL - 9.0, -RT - 7.4):
            D = E.elipsa(9.0, 1.9, 8, x, y, 3.2); E.profil(D, [(0, 0, E.CICHA), (0, .35, E.BIEL), (.25, 1.1, E.BIEL), (-.35, 1.1, None)], True); E.pokrywa(E.odsun(D, -.35, True), .95, E.TRAWA); E.palmy([(x + d, y, .9) for d in (-5.5, 5.5)], (11, 16), i + int(y), .6)
        y = POL - 2.0; R.rura([(x + 21, y, 0), (x + 21, y, 6.8), (x + 21, y - 2.4, 7.6)], .17, E.BIEL, 4, (False, False)); E.lampion((x + 21, y - 2.6, 7.1), .55, n=4)
        if i % 4 == 1: N.obrotowa(x + 21, POL - 13.5, [(0, 3.0, E.CICHA), (.4, 3.0, E.BIEL), (1.1, 3.0, E.SALA), (2.9, 3.0, E.BIEL), (3.3, 4.8, E.BIEL), (3.7, 4.5, E.MUSZLA), (5.2, .8, E.ZLOTO), (5.7, 0, None)], 10); E.parasole([(x + 21 + d, POL - 7.5, 0) for d in (-6, 6)], 2.3, 2.6, ((0, 1), (0, 2), (0, 3))[i % 3], i)
        if i % 4 == 3: q = [(x + d, -POL + 4.3, -3.0) for d in (-7, -2.5, 2.5, 7)]; E.lezaki(q, 0.0); E.parasole([(x - 5, -POL + 4.6, -3), (x + 5, -POL + 4.6, -3)], 2.2, 2.5, ((1, 0), (2, 0), (3, 0))[i % 3], i)
    n = 130; x = g.uniform(-L2, L2, n); s = g.random(n) < .5; y = np.where(s, g.uniform(RT + 4, POL - 1.5, n), g.uniform(-POL + 7.6, -RT - 4, n)); E.ludzie(np.column_stack([x, y, np.zeros(n)]), 31)


def taras(x):
    """Wykusz widokowy nad kanałem: półokrągły taras na wsporniku z ciepłą linią i lunetami."""
    a = np.linspace(0, pi, 13)[::-1]; P = np.column_stack([x + 24 * np.cos(a), POL + 1.0 + 11 * np.sin(a)])[::-1]; E.profil(P[::-1] if False else P, [(-9, -13, E.KAMIEN), (-1.0, -3.6, E.CIEPLA), (0, -3.0, E.BIEL), (.6, -2.0, E.BIEL), (.6, 1.15, E.BIEL), (-.1, 1.15, E.BIEL), (-.1, 0, None)], False); E.pokrywa(P, .02, E.DREWNO); E.palma_w_donicy([(x + d, POL + 3, 0) for d in (-15, 15)], (7, 10), int(x) % 9, 1.3); E.lezaki([(x + d, POL + 5.5, 0) for d in (-7, -3, 3, 7)], 1.57); E.parasole([(x - 5, POL + 6, 0), (x + 5, POL + 6, 0)], 2.5, 2.7, (0, 1), int(x) % 5); q = np.column_stack([x + np.linspace(-17, 17, 9), np.full(9, POL + 7.5), np.zeros(9)]); E.ludzie(q, 6)


def przystanek(x):
    """Przystanek ekspresu: dziewięć fałd muszli nad torem, perony po obu stronach, kładka i wieżyczka zegara bez cyfr."""
    n = 19; u = np.linspace(-1, 1, n); X = x + 74 * u; fa = np.arange(n) % 2; t = np.linspace(.02, pi - .02, 9); S = np.array([[(X[i] + (0 if j in (0, 8) else 0), (24 + 3.0 * fa[i]) * (1 - .30 * u[i] ** 2) * math.cos(b), 1.5 + (25 + 3.4 * fa[i]) * (1 - .42 * u[i] ** 2) * math.sin(b) ** .8) for j, b in enumerate(t)] for i in range(n)]); E.plat(S[:, 2:7], E.MUSZLA, (0, 0, 1), 12); D = S[:, 2:7] - (0, 0, .8); E.plat(D, E.SALA2, (0, 0, -1), 12)
    for j in (2, 6): s = 1 if j == 2 else -1; E.plat(np.stack([S[:, j], S[:, j] - (0, 0, .8)], 1), E.CIEPLA, (0, s, 0), 20)
    for i in range(0, n, 3):
        for j, s in ((2, 1), (6, -1)): R.rura([(S[i, j, 0], s * (RT + 8.5), 0), S[i, j] - (0, 0, .6)], [.75, .4], E.BIEL, 6, (False, False))
        R.rura(S[i, 2:7] + (0, 0, .15), .4, E.ZLOTO, 3, (False, False))
    for s in (-1, 1): N.pudla([(x - 66, x + 66, *sorted((s * 6.9, s * RT)), -5.4, -.6)], E.POSADZKA, 'd'); N.pudla([(x - 40 + k * 20, x - 36 + k * 20, *sorted((s * 7.8, s * 9.0)), -.6, 0) for k in range(5)], E.DREWNO, 'd'); q = np.column_stack([np.linspace(x - 60, x + 60, 22), np.full(22, s * 8.2), np.full(22, -.6)]); E.ludzie(q, 40 + s)
    for xk in (x - 30, x + 30): P = np.array([(xk, y) for y in (-20, 20)]); N.pudla([(xk - 2.2, xk + 2.2, -15.5, 15.5, 7.4, 8.0)], E.BIEL); [N.pudla([(xk + e * 2.2 - .1, xk + e * 2.2 + .1, -15.5, 15.5, 8.0, 9.1)], E.ZLOTO, 'd') for e in (-1, 1)]; [E.schody(0, 1, 0, 1, 0, .1, 1) if False else E.czworokaty([[(xk - 2.2, s * 15.5, 8), (xk + 2.2, s * 15.5, 8), (xk + 2.2, s * 25.5, 0), (xk - 2.2, s * 25.5, 0)]], E.PIASKOWIEC, (0, s, 1)) for s in (-1, 1)]
    for s in (-1, 1): E.wejscie(x, s * 25.0, 0, 90 * s, 17, 12, 7, jezyk=6, n=8)
    N.obrotowa(x + 84, POL - 7, [(0, 3.6, E.CICHA), (.4, 3.6, E.BIEL), (4, 2.8, E.BIEL), (24, 1.9, E.SALA), (28, 2.1, E.BIEL), (28.6, 3.6, E.ZLOTO), (31, .5, None)], 12); E.lampion((x + 84, POL - 7, 32.2), 1.3, E.TURKUS, 6)


def zbuduj(teren='taras', odmiana=0):
    odm = int(odmiana) % 2; g = E.los(620, odm); przekroj()
    if odm == 0: dach(-L2, L2); [taras(x) for x in (-630, 0, 630)]; sklad(-420, 4.4); sklad(310, -4.4); promenady(g)
    else: dach(-L2, -74); dach(74, L2); przystanek(0.0); [taras(x) for x in (-520, 520)]; sklad(-8, 4.4, 118); sklad(560, -4.4); promenady(g, lambda x: abs(x) > 92)
    return [E.czesc(f'Grobla · odmiana {odm + 1}')]
