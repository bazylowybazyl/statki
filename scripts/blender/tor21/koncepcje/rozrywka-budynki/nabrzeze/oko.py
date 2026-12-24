# MOLO Z KOŁEM WIDOKOWYM „OKO”
# Jeden gest: sama obręcz, bez piasty i szprych. Gondole jadą po jej wewnętrznej stronie, więc środek zostaje pusty i widać przez niego Ziemię.
# Gondole to szklane kapsuły z ludźmi w środku (prawdziwa szyba), obręcz ma rytm 40 wręg i pas okien, stacja ma pawilony, windy i schody.
# Obręcz stoi w płaszczyźnie XZ (patrzy na kanał i na miasto), trzymają ją dwie łapy wyrastające z wody po obu stronach mola, molo przechodzi
# pod jej najniższym punktem. Część „Oko · gondole” jest osobna: gra obraca ją wokół osi (0, 0, zc) w kierunku Y.
# Woda zaczyna się 230 m za środkiem (przód = −230): koło stoi w lagunie, molo ma 760 m.
import math
import numpy as np
import elementy as E
from elementy import N, R, K, plat, czworokaty
import nab

OPIS = dict(nazwa='Molo z kołem „Oko”', zespol='nabrzeze', rola='dominanta', teren='taras', przod=-230.0, promien=400.0, budzet=60000)
pi = math.pi
# przekrój obręczy: (odsunięcie od promienia, y, barwa do następnego punktu); linia gestu to pas 5 m na obu licach, od środka dwie szyny i turkus
SEK = [(16, 11, 'p'), (16, -11, E.BIEL), (10, -15, E.CIEPLA), (5, -15, 'o'), (-2, -15, E.ZLOTO), (-8, -12, E.BIEL), (-10, -8, E.ZLOTO), (-10, -6, E.SPOD), (-10, -1.4, E.TURKUS), (-10, 1.4, E.SPOD), (-10, 6, E.ZLOTO),
       (-10, 8, E.BIEL), (-8, 12, E.ZLOTO), (-2, 15, 'o'), (5, 15, E.CIEPLA), (10, 15, E.BIEL)]


def obrecz(r, zc, n=160, wreg=40):
    """Obręcz: na licach pas okien galerii między wręgami, co 9° biała wręga dookoła przekroju (nośnik gondoli): widać, że ma 650 m."""
    a = np.arange(n) * 2 * pi / n; e = np.stack([np.cos(a), 0 * a, np.sin(a)], 1); C = np.array((0, 0, zc)); co = n // wreg
    P = np.stack([C + e * (r + p) + (0, q, 0) for p, q, _ in SEK], 1)
    def barwa(i, j):
        m = SEK[j][2]
        if m == 'p': return K(E.BIEL if i % co == 0 else E.MUSZLA, 1 - .05 * ((i // co) % 2))
        if m == 'o': return K(E.BIEL if i % co in (0, co - 1) else E.SALA2 if (i // co) % 4 == 1 else E.SZKLO_C)
        return K(m)
    plat(P, barwa, ('od', tuple(C)), 24, zu=True, zv=True)
    for k in range(wreg):                                                    # wręgi: przekrój powiększony o 1,6 m, szerokość 3,6 m po łuku
        f = (k + .5) * 2 * pi / wreg + .04; d = 1.8 / r; Q, Z = [], []
        for g in (f - d, f + d):
            eg = np.array((math.cos(g), 0, math.sin(g))); Z.append([C + eg * (r + p) + (0, q, 0) for p, q, _ in SEK]); Q.append([C + eg * (r + p + (1.6 if p > 0 else -1.2 if p < -5 else 0)) + (0, q * 1.09, 0) for p, q, _ in SEK])
        Q, Z = np.array(Q), np.array(Z); plat(Q, E.BIEL, ('od', tuple(C)), 30, zv=True)
        for j, zn in ((0, -1), (1, 1)): plat(np.stack([Q[j], Z[j]], 0), E.BIEL, (-zn * math.sin(f), 0, zn * math.cos(f)), 30, zv=True)


def gondole(r, zc, ile=40):
    """Kapsuły na 40 osób: jajo z prawdziwej szyby na białej łodzi podłogi, w środku ciepłe światło, sofa i ludzie; mosiężny pierścień
    przegubu trzyma kapsułę poziomo, ramię łączy go z wręgą obręczy. Wiszą po wewnętrznej stronie obręczy, oś wolna."""
    C = np.array((0, 0, zc)); g = E.los(64)
    prof = [(-11.2, 2.1), (-10.2, 4.7), (-8.0, 6.7), (-5.0, 7.75), (-4.2, 7.9), (0, 8.1), (4.2, 7.9), (5.0, 7.75), (8.0, 6.7), (10.2, 4.7), (11.2, 2.1)]; A = 2.25      # szyba do 129° od zenitu
    szk = [(y, q, E.BIEL if i in (3, 6) else E.w.galeria) for i, (y, q) in enumerate(prof)]; dno = [(y, q + .12, E.ZLOTO if i in (3, 6) else E.BIEL) for i, (y, q) in enumerate(prof)]
    for i in range(ile):
        f = (i + .5) * 2 * pi / ile + .04; e = np.array((math.cos(f), 0, math.sin(f))); c = C + e * (r - 22.6)
        R.toczenie(c, (0, 1, 0), szk, E.w.galeria, 11, 50.0, (-A, A)); R.toczenie(c, (0, 1, 0), dno, E.BIEL, 6, 50.0, (A, 2 * pi - A))
        R.toczenie(c, (0, 1, 0), [(-.7, 8.75), (.7, 8.75)], E.ZLOTO, 14, 50.0)                                                    # pierścień przegubu
        for s in (1, -1): R.wachlarz([c + (2.1 * math.sin(q), s * 11.2, 2.1 * math.cos(q)) for q in np.arange(8) * pi / 4], K(E.SALA), odwroc=s < 0)                # drzwi
        zf = c[2] - 4.9; E.pokrywa(PODLOGA + (c[0], 0), zf, E.SALA); N.pudla([(c[0] - .9, c[0] + .9, -5.5, 5.5, zf, zf + .8)], E.TKANINA[1], 'd')
        czworokaty([[(c[0] - .5, -6, c[2] + 6.2), (c[0] + .5, -6, c[2] + 6.2), (c[0] + .5, 6, c[2] + 6.2), (c[0] - .5, 6, c[2] + 6.2)]], E.CIEPLA, (0, 0, -1))      # listwa światła pod zwornikiem
        E.ludzie(np.column_stack([c[0] + g.uniform(1.6, 5.0, 8) * g.choice((-1, 1), 8), g.uniform(-5.5, 5.5, 8), np.full(8, zf + .05)]), 600 + i)
        R.rura([c + e * 8.7, c + e * 13.2], [1.0, 1.7], E.ZLOTO, 6, (False, False))


PODLOGA = np.array([(-6.3, 0), (-5.9, 5), (-4.4, 8), (-2, 9.6), (2, 9.6), (4.4, 8), (5.9, 5), (6.3, 0), (5.9, -5), (4.4, -8), (2, -9.6), (-2, -9.6), (-4.4, -8), (-5.9, -5)], float)


def lapa(strona, r, zc, ns=22):
    """Łapa trzymająca obręcz od dołu: półksiężyc o grubości do 54 m, z boków pasy okien hal wsiadania."""
    s = np.linspace(0, 1, ns); a = np.radians(-90 + strona * (6 + 60 * s)); t = 4 + 50 * np.sin(pi * s) ** .9; w = 17 + 26 * np.sin(pi * s) ** .8; C = np.array((0, 0, zc)); e = np.stack([np.cos(a), 0 * a, np.sin(a)], 1)
    sek = lambda i: [(0, -w[i]), (t[i] * .30, -w[i]), (t[i] * .74, -w[i] * .88), (t[i], -w[i] * .42), (t[i], w[i] * .42), (t[i] * .74, w[i] * .88), (t[i] * .30, w[i]), (0, w[i])]
    P = np.array([[C + e[i] * (r + 17.5 + p) + (0, q, 0) for p, q in sek(i)] for i in range(ns)])
    barwa = lambda i, j: K((E.SZKLO if 2 < i < ns - 4 and i % 3 else E.BIEL, E.BIEL, E.MUSZLA, E.CICHA if i % 5 == 2 else E.MUSZLA, E.MUSZLA, E.BIEL, E.SZKLO if 2 < i < ns - 4 and i % 3 else E.BIEL)[j], 1 - .05 * (i % 2))
    plat(P, barwa, ('od', tuple(C)), 30)
    for k in (0, -1): R.wachlarz(P[k], K(E.BIEL), odwroc=(k == 0) == (strona > 0))
    plat(np.stack([P[:, 0], P[:, -1]], 1), E.SPOD, ('do', tuple(C)), 30)                                                            # lico przy obręczy: szczelina cienia


def stacja(r, zc):
    """Stacja pod najniższym punktem obręczy: dwa perony na 36 m pod muszlami dachu, pod nimi przeszklone pawilony wejścia z kasami,
    schody w trzech biegach ze spocznikami i szklaną balustradą, w czterech filarach panoramiczne windy."""
    z = zc - r + 10 + .5
    for s in (1, -1):
        y0, y1 = (16.5, 27.0) if s > 0 else (-27.0, -16.5); yz = y1 if s > 0 else y0; N.pudla([(-64, 64, y0, y1, z - 1.6, z)], E.BIEL); E.pokrywa(nab.prostokat(-64, 64, y0, y1), z + .05, E.DREWNO)
        for x0, x1 in ((-64, -14.5), (14.5, 64)): E.balustrada(np.array([(x0, yz), (x1, yz)])[::s], z)
        czworokaty([[(-64, y0, z - 1.6), (64, y0, z - 1.6), (64, y1, z - 1.6), (-64, y1, z - 1.6)]], E.CICHA, (0, 0, -1)); nab.tlum(nab.prostokat(-62, 62, y0 + .8, y1 - .8), 70, z + .1, 3 + s, .3)
        # dach peronu: płytka muszla na smukłych słupkach, od spodu ciepła
        U, V = np.meshgrid(np.linspace(-1, 1, 17), np.linspace(0, 1, 4), indexing='ij'); S = np.stack([U * 66, s * (15.2 + V * 14.5), z + 6.4 + 1.5 * V * (1 - V) * 4 * (1 - .5 * U ** 2) + .9 * V], 2); plat(S, E.BIEL, (0, 0, 1), 50); plat(S - (0, 0, .35), E.CIEPLA, (0, 0, -1), 50)
        plat(np.stack([S[:, -1], S[:, -1] - (0, 0, .35)], 1), E.ZLOTO, (0, s, 0), 50); N.pudla([(x - .3, x + .3, s * 26.2 - .3, s * 26.2 + .3, z, z + 7.2) for x in np.arange(-56, 57, 16.0)], E.BIEL, 'dg')
        nab.lawki([(x, s * 24.5, z + .05) for x in (-52, -36, 36, 52)], 0.0, E.TKANINA[2], 6.0)
        # pawilon wejścia pod peronem: szkło, ciepłe wnętrze, kasy pod markizami
        q = E.elipsa(40, 6.2, 20, 0, s * 23.5, 5.0); E.warstwa(q, 0, 9.0, .68, 2.2, swiatlo=E.CIEPLA, okna=E.SALA2)
        for x in (-34, -22, 22, 34): N.pudla([(x - 3, x + 3, s * 31, s * 34.5, 0, 2.9)], E.SALA, 'd'); N.pudla([(x - 3.4, x + 3.4, s * 30.6, s * 34.9, 2.9, 3.3)], E.BIEL, 'd'); E.markiza([(x - 4, s * 34.5, 4.6), (x + 4, s * 34.5, 3.6), (x + 4, s * 40, 4.6), (x - 4, s * 40, 3.6)], E.TKANINA[(1, 2)[x > 0]], .06, 2, True, .12)
        for x in (-46, 46):                                                  # windy: szklana rura z białymi obręczami, w środku jasna kabina
            N.obrotowa(x, s * 31.2, [(0, 4.4, E.BIEL), (1.2, 4.0, E.SZKLO_C), (z * (.30 if x * s > 0 else .62), 4.0, E.SALA), (z * (.30 if x * s > 0 else .62) + 4.0, 4.0, E.SZKLO_C), (z + 4.6, 4.0, E.BIEL), (z + 5.4, 5.2, E.BIEL), (z + 5.8, 4.6, E.BIEL), (z + 7.0, 0, None)], 12)
            for zz in (12.0, 24.0): N.obrotowa(x, s * 31.2, [(zz, 4.0, E.BIEL), (zz + .1, 4.2, E.BIEL), (zz + .5, 4.2, E.BIEL), (zz + .6, 4.0, None)], 12)
            N.pudla([(x - 2.2, x + 2.2, s * 27.0 if s > 0 else s * 28.2, s * 28.2 if s > 0 else s * 27.0, z - .4, z + 3.2)], E.SALA2, 'dg')
        # schody: dwa biegi obok siebie (w górę i w dół), po 3 odcinki ze spocznikami, szklane balustrady z linią światła, daszek
        n, sp = 30, 5.0; dy = 1.55; ys, zs = [27.0], [z]
        for i in range(n):
            if i in (10, 20): ys.append(ys[-1] + sp); zs.append(zs[-1])
            ys.append(ys[-1] + dy); zs.append(z * (1 - (i + 1) / n))
        ys, zs = np.array(ys), np.array(zs); Q = []
        for a, b, za, zb in zip(ys[:-1], ys[1:], zs[:-1], zs[1:]):
            for x0, x1 in ((-12.5, -1.5), (1.5, 12.5)): Q.append((x0, x1, *sorted((s * a, s * b)), min(za, zb) - 1.5, za))
        N.pudla(Q, E.PIASKOWIEC, 'd')
        for x in (-12.5, -1.5, 1.5, 12.5):
            A = np.stack([np.full(len(ys), x), s * ys, zs], 1); zn = -1 if x in (-12.5, 1.5) else 1
            for ku in (1, -1): plat(np.stack([A + (0, 0, .15), A + (0, 0, .5), A + (0, 0, 1.35)], 1), lambda i, j: K((E.CIEPLA, E.SZKLO_C)[j]), (ku, 0, 0), 5)
        g = E.los(65 + s); k = g.integers(0, len(ys) - 1, 26); E.ludzie(np.column_stack([g.choice((-7.0, 7.0), 26) + g.uniform(-4, 4, 26), s * (ys[k] + .6), zs[k] + .02]), 66 + s)
    E.lampa((0, 0, z + 3), (0, 0, 1), 2.2, (110, 24), (1.0, .64, .36))


def molo(dl_lad=200.0, koniec=330.0):
    """Molo 46 m: pokład z drewna, palmy, markizy, przystanki łodzi, na końcu okrągły taras z basenem nad wodą."""
    yl = OPIS['przod']; p = nab.pirs(0, yl, koniec - 30, 46.0, linia=E.TURKUS, n=2)
    for y in np.arange(yl + 30, koniec - 60, 30.0):                          # filary: między nimi cień i odbicie
        for x in (-23.6, 23.6): N.pudla([(x - 1.2, x + 1.2, y - 3, y + 3, -6, 1.0)], E.BIEL, 'd')
    # plac pod kołem i taras na końcu
    for cy, rx, ry in ((0, 86, 52), (koniec, 54, 54)):
        q = E.elipsa(rx, ry, 36, 0, cy, 2.4); E.profil(q, [(0, E.Z_WODY - 8, E.KAMIEN), (0, -2.3, E.TURKUS), (0, -1.6, E.BIEL), (.9, -1.2, E.BIEL), (.9, 1.0, E.BIEL), (-.3, 1.0, E.BIEL), (-.3, 0, None)], True); E.pokrywa(q, .02, E.POSADZKA)
    E.pokrywa(E.elipsa(40, 40, 28, 0, koniec), .08, E.DREWNO); bas = nab.luk(46, 46, 20, 160, 16, 0, koniec); bas = np.concatenate([bas, nab.luk(33, 33, 160, 20, 16, 0, koniec)]); E.basen(bas, .1, 1.2, przelew=(0, 1))
    N.obrotowa(0, koniec - 8, [(0, 13, E.CICHA), (.5, 13, E.SZKLO), (6.5, 13, E.BIEL), (8, 17, E.BIEL), (9, 15.5, E.POSADZKA), (9.2, 0, None)], 16); E.lampion((0, koniec - 8, 13), 2.6, n=8)
    q = np.radians(np.arange(200, 341, 20)); E.palma_w_donicy(np.column_stack([28 * np.cos(q), koniec - 8 + 28 * np.sin(q), 0 * q]), (8, 12), 3)
    nab.tlum(E.elipsa(50, 50, 20, 0, koniec), 120, .1, 7, 1.5); E.lezaki(np.column_stack([nab.luk(27, 27, 30, 150, 9, 0, koniec), np.full(10, .1)]), pi / 2); E.parasole(np.column_stack([nab.luk(24, 24, 40, 140, 5, 0, koniec), np.full(6, .1)]), 2.6, 2.6, (0, 2))
    # brama od bulwaru: dwa niskie skrzydła pawilonu i portal
    for s in (1, -1): q = np.array([(s * 16, yl - 62), (s * 74, yl - 70), (s * 86, yl - 96), (s * 16, yl - 92)])[::s]; E.warstwa(q, 0, 11, szklo=.62, wysun=3.2, swiatlo=E.CIEPLA); E.ogrod(E.odsun(q, -1.5, True), 11, 5 + s, 8.0, (5, 9))
    E.wejscie(0, yl - 92, 0, -90, 30, 21, 30, jezyk=10)
    # życie mola
    g = E.los(61); ys = np.arange(yl + 24, koniec - 70, 26.0); ys = ys[np.abs(ys) > 62]
    for i, y in enumerate(ys):
        s = 1 if i % 2 else -1; E.markiza([(s * 9, y - 7, 5.6), (s * 20, y - 7, 4.2), (s * 20, y + 7, 5.6), (s * 9, y + 7, 4.2)], E.TKANINA[(0, 1, 0, 2, 0, 3)[i % 6]], maszty=True, r=.22); N.pudla([(s * 12, s * 12 + s * 6, y - 3, y + 3, 0, 2.6)][:1] if s > 0 else [(-18, -12, y - 3, y + 3, 0, 2.6)], E.SALA2, 'd')
    E.palma_w_donicy([(s * 21, y, 0) for y in ys[::2] + 13 for s in (1, -1)], (7, 10), 4); nab.tlum(nab.prostokat(-20, 20, yl - 40, koniec - 40), 420, .1, 62, .6); nab.tlum(E.elipsa(80, 46, 20), 150, .1, 63, 1.0)
    for i, (y, s) in enumerate(((-150, 1), (-96, -1), (118, 1), (190, -1), (250, 1))):                                         # przystanki łodzi
        E.pomost([(s * 22, y), (s * 64, y)], 5.0, -1.3, 12); E.pomost([(s * 64, y - 22), (s * 64, y + 22)], 4.0, -1.3, 12); nab.jacht(s * 74, y, float((38, 52, 30, 44, 58)[i]), pi / 2, 70 + i, zagle=i == 2); nab.latarnia(s * 64, y + 22, -1.3, 7)
    for s in (1, -1): nab.latarnia(s * 52, koniec, 0, 14)


def zbuduj(teren='taras', promien_kola=312.0, gondol=40, statki=True):
    r = float(promien_kola); zc = r + 26.0; wyn = []
    nab.otoczenie([(0, -325, 95)] + [(0, y, 75) for y in range(-200, 331, 90)] + [(-200, 0, 150), (200, 0, 150), (0, 330, 110)])
    obrecz(r, zc); wyn.append(E.czesc('Oko · obręcz'))
    gondole(r, zc, int(gondol)); wyn.append(E.czesc('Oko · gondole', None, os_obrotu=[0.0, 0.0, zc], kierunek_osi=[0.0, 1.0, 0.0]))
    lapa(1, r, zc); lapa(-1, r, zc); stacja(r, zc); wyn.append(E.czesc('Oko · łapy i peron'))
    molo(); wyn.append(E.czesc('Oko · molo'))
    for s in (1, -1): E.lampa((s * 150, 60, 12), (-s * .35, -.25, 1), 1.4, (70, 30), (1.0, .66, .40))                        # łapy od dołu
    if statki not in (0, False, '0'): nab.statek('kurier', 150, 265, 160, 16)
    return wyn + E.zamknij_ekrany()
