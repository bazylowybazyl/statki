# TARG NOCNY „SIEĆ” — powtarzalny moduł półświatka: płachty i sieci ładunkowe rozpięte na starych masztach dźwigów, pod nimi ciasne alejki kramów.
# Gest: namiot z kilku żagli na kratowych masztach różnej wysokości; czerwone światła na czubkach widać z bulwaru. Nocą płachty świecą od spodu jak
# lampion, a górna warstwa to ażurowe sieci: z góry (stamtąd patrzy gracz) widać przez nie kramy, tłum i żarówki. Barwny jest jeden neon na barze.
#   odmiana 0 wysoki namiot środkowy, alejki w kratę · 1 dwa szczyty i podwieszony pomost, alejki promieniste · 2 niski długi dach z jednym masztem
#   na skraju, alejki skośne i plac ze sceną · −1 wszystkie trzy obok siebie (arkusz)
#   teren „dol” stawia targ na posadzce dolnego miasta (poziom = −132), inaczej na bulwarze
import math
import numpy as np
import elementy as E
import dol_narz as D
from elementy import N, R, K

OPIS = dict(nazwa='Targ nocny „Sieć”', zespol='polswiatek', rola='powtarzalny', teren='taras', przod=240.0, promien=150.0, odmiany=3, budzet=12000)
pi = math.pi
# maszty: (x, y, wysokość); pierwszy niesie szczyt namiotu
MASZTY = (((0, 0, 108), (-72, -62, 60), (70, -58, 66), (-68, 60, 62), (72, 64, 56), (0, -78, 48), (-84, 2, 52), (84, 4, 58), (2, 78, 46)),
          ((-34, 12, 92), (-78, -50, 50), (46, -30, 104), (-60, 70, 58), (80, 50, 54), (-6, -80, 46), (-88, 10, 44), (84, -40, 62), (20, 80, 48)),
          ((70, -52, 112), (-76, -60, 44), (-10, -10, 52), (-72, 58, 50), (66, 62, 46), (-4, -80, 40), (-88, 0, 42), (86, 6, 54), (-2, 80, 42)))
# żagle górne (cztery rogi: numery masztów i ułamek ich wysokości) i dolne; trzecia lista to sieci
ZAGLE = ((((0, .62), (5, .80), (2, .62), (7, .70)), ((0, .62), (7, .70), (4, .74), (8, .82)), ((0, .62), (8, .82), (3, .70), (6, .78)), ((0, .62), (6, .78), (1, .66), (5, .80))),
         (((0, .66), (6, .82), (1, .74), (5, .84)), ((0, .66), (5, .84), (2, .50), (8, .80)), ((2, .58), (5, .84), (7, .74), (4, .80)), ((0, .66), (8, .80), (3, .76), (6, .82))),
         (((2, .84), (5, .86), (0, .40), (7, .72)), ((2, .84), (7, .72), (4, .80), (8, .88)), ((2, .84), (8, .88), (3, .78), (6, .86)), ((2, .84), (6, .86), (1, .82), (5, .86))))
SIECI = ((((0, .92), (1, .86), (5, .96), (2, .90)), ((0, .88), (4, .92), (8, .98), (3, .90))),
         (((0, .96), (2, .86), (7, .92), (5, .98)), ((2, .94), (4, .96), (8, .98), (0, .90))),
         (((0, .70), (7, .96), (4, .98), (2, .98)), ((0, .56), (2, .98), (1, .96), (5, .98))))
BARWY = ((2, 4, 3, 1), (4, 3, 1, 2), (3, 2, 4, 1))
# płachty świecą od środka: barwa tkaniny przygaszona, kod ciepłego wnętrza (0,61) — w dzień zwykłe płótno, nocą lampion
LAMPION = tuple(E._k(f'płachta lampion {i}', c, .61) for i, c in enumerate(((.30, .26, .19), (.36, .085, .045), (.035, .20, .21), (.38, .21, .055), (.24, .042, .09))))


def lampion(c, n=4):
    """Barwa płachty pole po polu: najjaśniej pośrodku, gdzie pod spodem wisi światło, ku brzegom gaśnie (płaska świecąca plama wygląda jak plastik)."""
    b = np.array(K(LAMPION[c]), float); s = (n - 1) / 2
    def f(i, j): q = .16 + .44 * max(0.0, 1 - math.hypot(i - s, j - s) / (s * 1.5 + .5)) ** 1.3; return b * (q, q, q, 1.0)
    return f


def maszt(x, y, z0, h, g, ramie=True):
    """Stary maszt dźwigu: cztery zbieżne nogi, ramy co 16 m, zastrzały, pomost i czerwone światło na czubku."""
    b0, b1 = 4.6, 1.2; rog = ((-1, -1), (1, -1), (1, 1), (-1, 1)); m = (E.RDZA, E.RDZA, E.BLACHA)[g.integers(0, 3)]
    for sx, sy in rog: R.rura([(x + sx * b0, y + sy * b0, z0), (x + sx * b1, y + sy * b1, z0 + h)], .45, m, 3, (False, False))
    zs = np.arange(12.0, h - 3, 16.0)
    for k, z in enumerate(zs):
        b = b0 + (b1 - b0) * z / h; q = [(x + sx * b, y + sy * b, z0 + z) for sx, sy in rog]; R.rura(q + q[:1], .22, m, 3, (False, False))
        if k + 1 < len(zs): bb = b0 + (b1 - b0) * zs[k + 1] / h; R.rura([q[k % 4], (x + rog[(k + 1) % 4][0] * bb, y + rog[(k + 1) % 4][1] * bb, z0 + zs[k + 1])], .18, m, 3, (False, False))
    N.pudla([(x - 2.6, x + 2.6, y - 2.6, y + 2.6, z0 + h - 2.2, z0 + h - 1.8)], E.BLACHA); E.lampion((x, y, z0 + h + 1.6), 1.5, E.CZERWONE, 5)
    if ramie: a = g.uniform(0, 6.28); L = h * .32; R.rura([(x - math.cos(a) * 3, y - math.sin(a) * 3, z0 + h * .93), (x + math.cos(a) * L, y + math.sin(a) * L, z0 + h * .78)], (1.1, .4), m, 3, (False, True)); R.rura([(x, y, z0 + h - 2), (x + math.cos(a) * L, y + math.sin(a) * L, z0 + h * .78)], .12, E.CIEMNE, 3, (False, False))


def kramy(S, z0, g):
    """Gęste kramy (ok. 30 trójkątów): lada, piętrowa wystawa towaru, świecąca ścianka, daszek z tkaniny, wystający szyld co trzeci. S — (x, y, kąt)."""
    Q, C, U = [], [], []
    def d(q, m, ku): Q.append(q); C.append(K(m)); U.append(ku)
    for i, (x, y, k) in enumerate(S):
        c, s = math.cos(k), math.sin(k); w = g.uniform(2.6, 3.6); P = lambda a, b, h: (x + a * c - b * s, y + a * s + b * c, z0 + h); f = (-s, c, 0); bk = (s, -c, 0); t = E.TKANINA[g.integers(0, 5)]; m = (E.RDZA, E.BLACHA, E.DREWNO)[g.integers(0, 3)]
        d([P(-w, 1.6, 0), P(w, 1.6, 0), P(w, 1.6, 1.05), P(-w, 1.6, 1.05)], m, f); d([P(-w, .6, 1.05), P(w, .6, 1.05), P(w, 1.6, 1.05), P(-w, 1.6, 1.05)], t, (0, 0, 1))                    # lada z towarem
        d([P(-w, -.5, 1.9), P(w, -.5, 1.9), P(w, .5, 1.5), P(-w, .5, 1.5)], E.TKANINA[g.integers(0, 5)], (f[0], f[1], 1.5)); d([P(-w, -1.4, 2.9), P(w, -1.4, 2.9), P(w, -.6, 2.4), P(-w, -.6, 2.4)], E.TKANINA[g.integers(0, 5)], (f[0], f[1], 1.5))      # dwa piętra wystawy
        d([P(-w, -1.5, .0), P(w, -1.5, .0), P(w, -1.5, 3.7), P(-w, -1.5, 3.7)], E.SALA if g.random() < .7 else E.SALA2, f); d([P(-w, -1.6, .0), P(w, -1.6, .0), P(w, -1.6, 3.9), P(-w, -1.6, 3.9)], E.BLACHA, bk)
        for sx in (-w, w): d([P(sx, -1.5, 0), P(sx, 1.6, 0), P(sx, 1.6, 1.05), P(sx, -1.5, 3.7)], m, (c * sx, s * sx, 0))
        h0, h1 = g.uniform(3.9, 4.6), g.uniform(3.0, 3.5); q = [P(-w - .4, -1.9, h0), P(w + .4, -1.9, h0), P(w + .4, 3.0, h1), P(-w - .4, 3.0, h1)]; d(q, t, (0, 0, 1)); d([(a, b, e - .1) for a, b, e in q], t, (0, 0, -1))                # daszek
        if i % 3 == 0: d([P(w + .1, 2.2, 2.2), P(w + .1, 3.0, 2.2), P(w + .1, 3.0, 4.4), P(w + .1, 2.2, 4.4)], (D.ZARNIK, E.SALA, D.ZAPLECZE)[i // 3 % 3], (c, s, 0)); d([P(w + .0, 2.2, 2.2), P(w + .0, 3.0, 2.2), P(w + .0, 3.0, 4.4), P(w + .0, 2.2, 4.4)], (D.ZARNIK, E.SALA, D.ZAPLECZE)[i // 3 % 3], (-c, -s, 0))
    E.czworokaty(np.array(Q, float), np.array(C), np.array(U, float))


def targ(odm, z0=0.0):
    o = odm % 3; g = D.los(500 + odm); M = MASZTY[o]; wierz = lambda i, f=1.0: np.array((M[i][0], M[i][1], z0 + M[i][2] * f))
    for i, (x, y, h) in enumerate(M): maszt(x, y, z0, h, g, i not in (0, 2))
    # żagle: cztery płachty, każda innej barwy; świecą od spodu światłem targu
    for k, rg in enumerate(ZAGLE[o]):
        nar = [wierz(i, f * .78) for i, f in rg]; sr = np.mean(nar, 0); rogi = [sr + (q - sr) * .80 for q in nar]; E.markiza(rogi, lampion(BARWY[o][k] if k != 2 else 0), .11, 4, False)      # między płachtami szpary: z góry widać przez nie targ
        for p, q, r in zip(rogi, rogi[1:] + rogi[:1], nar): R.rura([p, q], .16, E.CIEMNE, 3, (False, False)); R.rura([p, r], .12, E.CIEMNE, 3, (False, False))
    for k, (a, b, c, f) in enumerate(((1, 5, 2, .34), (7, 4, 8, .30), (3, 6, 1, .36))):      # niższa warstwa: mniejsze płachty z łat, pod kątem do górnych
        rogi = [wierz(a, f), wierz(b, f - .06), wierz(c, f + .05), np.array((M[0][0] * .3, M[0][1] * .3, z0 + 17.0 + 3 * k))]; E.markiza(rogi, lampion((0, BARWY[o][k], 3)[k], 3), .08, 3, False)
    for rg in SIECI[o]: D.siec_azurowa([wierz(i, f) for i, f in rg], 8, .12, 1.1)          # sieci ładunkowe: ażur, przez który z góry widać targ
    # sznury żarówek od masztów zewnętrznych do środka i dookoła
    for i in range(1, 9): D.kabel(wierz(i, .32), np.array((M[0][0] * .4, M[0][1] * .4, z0 + 22.0)), .10, .13, n=4, lampki=4, ziarno=i)
    obw = (1, 5, 2, 7, 4, 8, 3, 6, 1)
    for a, b in zip(obw, obw[1:]): D.kabel(wierz(a, .28), wierz(b, .28), .12, .13, n=4, lampki=3, ziarno=a)
    # okrągły bar pod namiotem: lada, świecące wnętrze, daszek, jeden neon
    cx, cy = (0.0, 0.0) if o != 2 else (-18.0, 8.0); barwa = (E.MAGENTA, E.FIOLET, E.ABSYNT)[o]
    N.obrotowa(cx, cy, [(z0, 10.5, E.DREWNO), (z0 + 1.15, 10.5, E.BLACHA), (z0 + 1.15, 9.2, E.SALA), (z0 + .2, 8.6, None)], 14); N.obrotowa(cx, cy, [(z0 + 3.6, 6.0, E.SPOD), (z0 + 3.9, 13.0, barwa), (z0 + 4.5, 13.0, LAMPION[BARWY[o][0]]), (z0 + 6.4, 5.4, None)], 14)
    a = np.linspace(0, 2 * pi, 26); E.ludzie(np.column_stack([cx + 11.6 * np.cos(a), cy + 11.6 * np.sin(a), np.full(26, z0)]), 2)
    # alejki kramów: ciasno, plecami do siebie
    S = []
    if o == 0:
        for xi in (-70, -52, -34, -16, 16, 34, 52, 70):
            for j in range(14): y = -72 + j * 11.0; S.append((xi + 3.1, y, -pi / 2)); S.append((xi - 3.1, y, pi / 2))
    elif o == 1:
        for k in range(12):
            a = k * pi / 6 + .2
            for r in np.arange(22, 84, 9.5): x, y = cx + r * math.cos(a), cy + r * math.sin(a); S.append((x - math.sin(a) * 3.1, y + math.cos(a) * 3.1, a + pi)); S.append((x + math.sin(a) * 3.1, y - math.cos(a) * 3.1, a))
    else:
        for u in (-72, -54, -36, 36, 54, 72):
            for j in range(15): v = -78 + j * 11.0; c, s = math.cos(.6), math.sin(.6); S.append((u * c - v * s + 3.1 * c, u * s + v * c + 3.1 * s, .6 - pi / 2)); S.append((u * c - v * s - 3.1 * c, u * s + v * c - 3.1 * s, .6 + pi / 2))
    S = [(x, y, k) for x, y, k in S if (x / 86) ** 2 + (y / 80) ** 2 < 1 and math.hypot(x - cx, y - cy) > 19 and min(math.hypot(x - m[0], y - m[1]) for m in M) > 8]; S = [S[i] for i in np.sort(g.permutation(len(S))[:96])]
    kramy(S, z0, g)
    if o == 1:                                                               # podwieszony pomost między dwoma szczytami
        p, q = wierz(0, .30), wierz(2, .28); D.kladka(p, q, 3.2, E.RDZA, True, D.ZAPLECZE); t = g.uniform(.1, .9, 12)[:, None]; E.ludzie(p + (q - p) * t + (0, 0, .05), 7)
        for f in (.25, .5, .75): c_ = p + (q - p) * f; R.rura([c_, c_ + (0, 0, 26)], .1, E.CIEMNE, 3, (False, False))
    if o == 2:                                                               # plac ze sceną pod niskim dachem
        N.obrotowa(8, -6, [(z0, 13.0, E.DREWNO), (z0 + 1.4, 13.0, E.BLACHA), (z0 + 1.4, 12.2, E.SALA2), (z0 + 1.4, 0.0, None)], 12); a = g.uniform(0, 6.28, 46); r = g.uniform(15, 27, 46); E.ludzie(np.column_stack([8 + r * np.cos(a), -6 + r * np.sin(a), np.full(46, z0)]), 9); E.ludzie(np.array([(8 + i * 2.2, -6, z0 + 1.4) for i in (-1, 0, 1)]), 3)
    # tłum w alejkach, skrzynie, beczki z ogniem, kałuże
    P = np.array([(x + math.sin(k) * -3.4 + g.uniform(-2.5, 2.5), y + math.cos(k) * 3.4 + g.uniform(-2.5, 2.5), z0) for x, y, k in S for _ in range(3)]); E.ludzie(P, odm + 11); D.tlum(-74, 74, -70, 70, z0, 30, odm + 21)
    q = g.uniform(-80, 80, (12, 2)); E.skrzynki(np.column_stack([q, np.full(12, z0), g.uniform(0, 3, 12)]), np.column_stack([g.uniform(1.6, 3.4, 12), g.uniform(1.4, 2.4, 12), g.uniform(1.0, 2.2, 12)]), np.array([K(m) for m in (E.DREWNO, E.BLACHA, E.RDZA, E.TKANINA[3])])[g.integers(0, 4, 12)])
    for x, y in g.uniform(-70, 70, (6, 2)): N.walec(x, y, z0, z0 + 1.1, .55, E.RDZA, 5, gora=D.ZARNIK)
    D.kaluze(-82, 82, -78, 78, z0, 8, odm + 31, (2, 6))
    # posadzka targu: mokry beton, bez świecącej obwódki (świecić mają kramy)
    pl = E.elipsa(92, 86, 24, 0, 0, 3.4); E.pokrywa(pl, z0 + .03, E.BETON); E.profil(pl, [(0, z0 + .03, E.BETON_J), (0, z0 + .4, E.BETON_J), (-1.0, z0 + .4, None)], True)
    E.lampa((M[0][0] * .3, M[0][1] * .3, z0 + 15.0), (0, 0, 1), 2.6, (90, 90), (1.0, .56, .26)); E.lampa((cx + 8, cy, z0 + 9), (.3, 0, -1), 1.0, (16, 16), ((1.0, .08, .40), (.35, .15, 1.0), (.25, 1.0, .35))[o])      # pierwsza świeci W GÓRĘ, w spody płacht


def zbuduj(teren='taras', odmiana=0, poziom=None, **_):
    odmiana = int(odmiana); z0 = float(poziom) if poziom is not None else (-132.0 if teren == 'dol' else 0.0)
    if odmiana >= 0: targ(odmiana % 3, z0); return [E.czesc(f'Sieć · odmiana {odmiana % 3}')] + E.zamknij_ekrany()
    wyn = []; OPIS['promien'] = 400.0                                       # arkusz: sąsiedzi studia stają dalej
    for i in range(3):
        n0 = len(E.LAMPY)
        with N.obrot_z((i - 1) * 215.0, 0, 0, 0.0): targ(i, z0)
        for k in range(n0, len(E.LAMPY)): E.LAMPY[k] = (tuple(np.add(E.LAMPY[k][0], ((i - 1) * 215.0, 0, 0))),) + E.LAMPY[k][1:]
        wyn.append(E.czesc(f'Sieć · odmiana {i}'))
    return wyn + E.zamknij_ekrany()
