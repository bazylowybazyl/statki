# DOLNE MIASTO „PODSZEWKA” — powtarzalny moduł skraju bulwaru (236,5 m = 1/8 przęsła ringu, 8 pól po 29,56 m). Bulwar schodzi tu trzema poziomami
# arkad do mokrego zaułka i kanału: te same łuki i półki co na Klifie, tylko z betonu, obrośnięte dobudówkami, rurami i neonem.
# Przekrój na obu końcach jest ten sam, więc moduły i odmiany stykają się w dowolnej kolejności.
#   odmiana 0 zaułek z kładkami i straganami · 1 kanał z łodziami · 2 zaplecze hotelu · 3 zejście z bulwaru · −1 wszystkie cztery obok siebie (arkusz)
import math
import numpy as np
import elementy as E
import dol_narz as D
from elementy import N, R, K

OPIS = dict(nazwa='Dolne miasto „Podszewka”', zespol='polswiatek', rola='powtarzalny', teren='dol', przod=-20.0, promien=200.0, odmiany=4, budzet=12000)
pi = math.pi
DL, POL = 236.5, 8                                   # długość modułu i liczba pól
DNO, Z1, Z2, ZB = -132.0, -88.0, -44.0, -13.0         # posadzka zaułka, tarasy poziomów, spód płyty bulwaru
Y_TYL, Y0, Y1, Y2, Y_B = -70.0, 0.0, -28.0, -50.0, -20.0      # tył, lica trzech poziomów, krawędź bulwaru
NEONY = (E.MAGENTA, E.FIOLET, E.ABSYNT, E.MAGENTA)


NEON = E.MAGENTA                                     # barwa zaułka: ustawia ją `modul` przed budową


def arkady(y, z0, z1, g, zamkniete=0.15, sklep=E.SALA2, gl=7.0):
    """Rząd ośmiu łuków: filary z przyporami, pachwiny, sklepienie w głąb, dwupiętrowe wypełnienie (sklep u dołu, okna wyżej), antresola i markiza."""
    b = DL / POL; fil = 3.3; zt = z1 - 3.0; hs = z0 + (zt - z0) * .40; strz = (zt - z0) * .44; t = np.linspace(0, pi, 9); Q, C, U, PR = [], [], [], []; PY, GORA, DOL = (0, 1, 0), (0, 0, 1), (0, 0, -1)
    def d(q, m, ku): Q.append(q); C.append(K(m)); U.append(ku)
    for i in range(POL):
        xa = -DL / 2 + i * b; xc = xa + b / 2; r = b / 2 - fil; ax = xc + r * np.cos(t); az = hs + strz * np.sin(t); m = (E.BETON_J, E.BETON_J, D.ZACIEK, E.BETON)[g.integers(0, 4)]; yy = y - gl; hsk = z0 + 5.2; zam = g.random() < zamkniete; czynny = (not zam) and g.random() < .45; okno = E.BETON_J if zam else E.SALA2 if czynny else E.SZKLO_C      # światło tylko w czynnych lokalach, między nimi ciemne przejścia
        for x0, x1 in ((xa, xa + fil), (xa + b - fil, xa + b)): d([(x0, y, z0), (x1, y, z0), (x1, y, zt), (x0, y, zt)], E.BETON_J, PY)
        for j in range(8):
            d([(ax[j + 1], y, az[j + 1]), (ax[j], y, az[j]), (ax[j], y, zt), (ax[j + 1], y, zt)], m, PY)                                       # pachwina
            d([(ax[j], y, az[j]), (ax[j + 1], y, az[j + 1]), (ax[j + 1], yy, az[j + 1]), (ax[j], yy, az[j])], E.BETON, (xc - (ax[j] + ax[j + 1]) / 2, 0, hs - (az[j] + az[j + 1]) / 2 - .5))      # sklepienie
            d([(xc, yy, hs), (ax[j], yy, az[j]), (ax[j + 1], yy, az[j + 1]), (ax[j + 1], yy, az[j + 1])], okno, PY)     # okna w łuku
        for x_, kier in ((xc - r, 1), (xc + r, -1)): d([(x_, y, z0), (x_, yy, z0), (x_, yy, hs), (x_, y, hs)], E.BETON, (kier, 0, 0))
        d([(xc - r, yy, z0), (xc + r, yy, z0), (xc + r, yy, hsk), (xc - r, yy, hsk)], D.BRAMA if zam else (E.SALA if g.random() < .6 else sklep) if czynny else E.SZKLO_C, PY)
        d([(xc - r, yy, hsk), (xc + r, yy, hsk), (xc + r, yy, hs), (xc - r, yy, hs)], okno, PY)
        if not zam: Q.extend([[(xc + q - .22, yy + .15, hsk + .7), (xc + q + .22, yy + .15, hsk + .7), (xc + q + .22, yy + .15, hs + strz * math.sqrt(max(0, 1 - (q / r) ** 2)) - .2), (xc + q - .22, yy + .15, hs + strz * math.sqrt(max(0, 1 - (q / r) ** 2)) - .2)] for q in (-r * .5, 0.0, r * .5)]); C.extend([K(E.CIEMNE)] * 3); U.extend([PY] * 3); d([(xc - r, yy + .15, hs - .25), (xc + r, yy + .15, hs - .25), (xc + r, yy + .15, hs + .25), (xc - r, yy + .15, hs + .25)], E.CIEMNE, PY)      # szprosy witryny
        if not zam and not czynny and g.random() < .5: w1 = g.uniform(-r * .7, r * .5); d([(xc + w1, yy + .1, hsk + 1.6), (xc + w1 + 2.2, yy + .1, hsk + 1.6), (xc + w1 + 2.2, yy + .1, hsk + 4.4), (xc + w1, yy + .1, hsk + 4.4)], NEON if g.random() < .5 else E.SALA2, PY)      # pojedyncze okno w barwie neonu
        # antresola w łuku: płyta z listwą światła i poręczą; nad sklepem markiza z tkaniny
        d([(xc - r, yy, hsk + .7), (xc + r, yy, hsk + .7), (xc + r, y + 1.6, hsk + .7), (xc - r, y + 1.6, hsk + .7)], E.BLACHA, GORA); d([(xc - r, y + 1.6, hsk), (xc + r, y + 1.6, hsk), (xc + r, y + 1.6, hsk + .7), (xc - r, y + 1.6, hsk + .7)], E.BETON_J, PY)
        d([(xc - r, y + 1.6, hsk), (xc - r, yy, hsk), (xc + r, yy, hsk), (xc + r, y + 1.6, hsk)], E.CICHA if czynny else E.SPOD, DOL); PR.append([(xc - r, y + 1.5, hsk + 1.9), (xc + r, y + 1.5, hsk + 1.9)])
        if czynny or (not zam and g.random() < .3): w_ = r * g.uniform(.5, .95); mk = E.TKANINA[g.integers(0, 5)]; q_ = [(xc - w_, y + 1.7, hsk - .2), (xc + w_, y + 1.7, hsk - .2), (xc + w_, y + 5.4, hsk - 1.7), (xc - w_, y + 5.4, hsk - 1.7)]; d(q_, mk, GORA); d([(px, py, pz - .12) for px, py, pz in q_], mk, DOL)
    E.czworokaty(np.array(Q, float), np.array(C), np.array(U, float))
    for p in PR: R.rura(p, .12, E.RDZA, 3, (False, False))
    N.pudla([(max(-DL / 2, -DL / 2 + i * b - 1.5), min(DL / 2, -DL / 2 + i * b + 1.5), y, y + 1.7, z0, zt - 2.5 - (i % 2) * 6) for i in range(POL + 1)], E.BETON_J, 'do')      # przypory filarów


def okap(y, z, swiatlo=E.CICHA, m=E.BETON_J, wy=4.0):
    """Krawędź tarasu nad arkadą: spód, listwa światła, wypukły okap i parapet — ta sama warstwa co na górze."""
    P = np.array([(DL / 2, y), (-DL / 2, y)]); E.profil(P, [(0, z - 3.0, E.SPOD), (wy * .55, z - 3.0, swiatlo), (wy * .8, z - 3.0, m), (wy, z - 2.1, m), (wy, z + 1.2, m), (wy - .6, z + 1.2, m), (wy - .6, z, None)], False)


def szkielet(g, odm):
    """To, co wspólne dla wszystkich odmian: trzy poziomy arkad, tarasy, płyta bulwaru z balustradą, słupy, posadzka zaułka i kanał."""
    a = DL / 2; arkady(Y0, DNO, Z1, g, .22 if odm == 2 else .10); arkady(Y1, Z1, Z2, g, .12); arkady(Y2, Z2, ZB, g, .12, E.SALA2)
    okap(Y0, Z1, E.CICHA); okap(Y1, Z2, D.ZAPLECZE if odm == 2 else E.CICHA)
    Q = [[(-a, Y1, Z1), (a, Y1, Z1), (a, Y0 + 3.4, Z1), (-a, Y0 + 3.4, Z1)], [(-a, Y2, Z2), (a, Y2, Z2), (a, Y1 + 3.4, Z2), (-a, Y1 + 3.4, Z2)], [(-a, Y0, DNO), (a, Y0, DNO), (a, 60, DNO), (-a, 60, DNO)]]; E.czworokaty(Q, E.BETON, (0, 0, 1))
    # płyta bulwaru: spód, czoło z ciepłą linią, biała balustrada i nawierzchnia
    for xa, xb in (((a, -86.0), (-100.0, -a)) if odm == 3 else ((a, -a),)): E.profil(np.array([(xa, Y_B), (xb, Y_B)]), [(-30, ZB, E.SPOD), (0, ZB, E.BETON_J), (0, -9, E.CICHA), (0, -8.3, E.BIEL), (1.4, -5, E.BIEL), (1.4, 1.2, E.BIEL), (.5, 1.2, E.BIEL), (.5, .05, None)], False)
    if odm == 3:                                                             # przerwa w balustradzie: brama zejścia z dwiema latarniami i spocznik
        N.pudla([(-100, -86, Y_B - .2, Y_B + 12, -1.2, .05)], E.BETON_J, ''); E.czworokaty([[(-100, Y_B, ZB), (-86, Y_B, ZB), (-86, Y_B, -1.2), (-100, Y_B, -1.2)]], E.BETON_J, (0, 1, 0)); E.czworokaty([[(-100, Y_B + 12.05, -1.0), (-86, Y_B + 12.05, -1.0), (-86, Y_B + 12.05, -.5), (-100, Y_B + 12.05, -.5)]], E.CIEPLA, (0, 1, 0))
        for x in (-100.6, -85.4): N.pudla([(x - .7, x + .7, Y_B - .7, Y_B + .7, 0, 6.5)], E.BIEL, 'd'); E.lampion((x, Y_B, 7.6), 1.1, n=5)
        E.balustrada(np.array([(-100, Y_B + 12), (-100, Y_B + .7)]), .05, 1.2, m=E.BIEL); E.balustrada(np.array([(-86, Y_B + 12), (-100, Y_B + 12)]), .05, 1.2, m=E.BIEL)
    E.czworokaty([[(-a, Y_TYL, .05), (a, Y_TYL, .05), (a, Y_B + .5, .05), (-a, Y_B + .5, .05)]], E.POSADZKA, (0, 0, 1))
    b = DL / POL
    for i in (1, 3, 5, 7): x = -a + i * b; N.obrotowa(x, Y_B - 5, [(Z2, 3.0, E.BETON_J), (ZB - 9, 3.0, E.BETON_J), (ZB, 7.5, None)], 8)
    # kanał przy krawędzi modułu i jego nabrzeże
    y0 = 20.0 if odm == 1 else 36.0; E.czworokaty([[(-a, y0, DNO + .5), (a, y0, DNO + .5), (a, 58, DNO + .5), (-a, 58, DNO + .5)]], D.WODA_C, (0, 0, 1)); E.profil(np.array([(a, y0), (-a, y0)]), [(0, DNO + .4, E.CICHA), (0, DNO + .9, E.BETON_J), (-1.2, DNO + .9, None)], False); N.pudla([(-a, a, 58, 60, DNO, DNO + 1.6)], E.BETON_J, 'dpt')
    return y0


def zycie(g, odm, y_kan):
    """Dobudówki, rury, neon jednej barwy, zwisy z bulwaru, ludzie na trzech poziomach."""
    a = DL / 2; barwa = NEONY[odm % 4]; zaul = 4000.0
    for y, z0, z1, ile in ((Y0, DNO, Z1, 13), (Y1, Z1, Z2, 11), (Y2, Z2, ZB, 7)):
        P = np.array([(a - 5, y), (-a + 5, y)]); E.dobudowki(P, z0 + 19, z1 - 9, ile, int(-z0) + odm * 7, (3, 7), (6, 15), (3.4, 7), .30, zaul); r = np.array([(-a, y + 1.6, z1 - 5.2), (a, y + 1.6, z1 - 5.2)]); E.rury(r, 1.0, 2 if z0 > DNO else 3, 2.2, kier=(0, .25, -1), n=5)
    E.dobudowki(np.array([(a - 8, Y0 - 11), (-a + 8, Y0 - 11)]), Z1, Z1, 7, 71 + odm, (5, 9), (7, 13), (3.4, 6.5), .5, zaul); E.dobudowki(np.array([(a - 8, Y1 - 8), (-a + 8, Y1 - 8)]), Z2, Z2, 5, 81 + odm, (4, 7), (6, 11), (3.2, 5.5), .5, zaul)      # budy na tarasach
    for i in range(4): x = -a + (g.integers(0, POL) + (.03 if i % 2 else .97)) * DL / POL; R.rura([(x, Y0 + 1.2, DNO), (x, Y0 + 1.2, Z1 - 4), (x, Y1 + 1.2, Z1 + 3), (x, Y1 + 1.2, Z2 - 4)], .8, (E.RDZA, E.BLACHA)[i % 2], 5, (False, False))
    x0 = -a + DL * (.12 + .1 * (odm % 3)); E.neon([(x0, Y0 + 4.6, Z1 - 3.4), (x0 + DL * .46, Y0 + 4.6, Z1 - 3.4)], barwa, .55); E.neon([(x0 + 60, Y1 + 4.6, Z2 - 3.4), (x0 + 60 + DL * .2, Y1 + 4.6, Z2 - 3.4)], barwa, .45)
    b = DL / POL                                                             # szyldy-kształty na filarach, prostopadle do ściany: czyta się je wzdłuż zaułka
    for y, z0, ile, w_ in ((Y0, DNO, 6, 9.0), (Y1, Z1, 4, 7.0), (Y2, Z2, 2, 6.0)):
        for i in g.choice(np.arange(1, POL), ile, replace=False): D.szyld((-a + i * b, y + 1.7, z0 + g.uniform(13, 24)), (0, 1, 0), barwa if g.random() < .7 else D.ZARNIK, int(g.integers(0, 4)), w_, 3.6)
    for i in range(6):                                                       # kable z lampionami w poprzek zaułka i między poziomami
        x = -a + DL * (i + .5) / 6 + g.uniform(-9, 9); D.kabel((x, Y0 + 1.8, DNO + g.uniform(18, 30)), (x + g.uniform(-14, 14), y_kan - 1.5, DNO + 9.2), .08, .1, n=5, lampki=5, ziarno=i)
        if i % 2: D.kabel((x + 12, Y1 + 1.8, Z1 + 20), (x + 20, Y0 + 3.2, Z1 + 3.4), .07, .1, n=4, lampki=3, ziarno=i + 9)
    for i in range(4): x = float(np.clip(-a + DL * (i + .5) / 4 + g.uniform(-12, 12), -a + 12, a - 38)); D.pranie((x - 9, Y1 + 1.8, Z1 + 9.5), (x + 9, Y1 + 1.8, Z1 + 9.5 + g.uniform(-1, 1)), 7, i + odm * 5); D.pranie((x + 20, Y2 + 1.8, Z2 + 9), (x + 34, Y2 + 1.8, Z2 + 9), 5, i + 40)
    xk = (-84.0, 96.0, -20.0, 60.0)[odm % 4]; t = np.linspace(0, 1, 7); yk = y_kan - 3 + (62 - y_kan) * t; zk = DNO + .9 + 4.6 * np.sin(pi * t)      # garbata kładka nad kanałem
    E.plat(np.stack([np.column_stack([np.full(7, xk - 1.6), yk, zk]), np.column_stack([np.full(7, xk + 1.6), yk, zk])], 1), E.BLACHA, (0, 0, 1), 30); E.plat(np.stack([np.column_stack([np.full(7, xk - 1.6), yk, zk - .4]), np.column_stack([np.full(7, xk + 1.6), yk, zk - .4])], 1), E.CICHA, (0, 0, -1), 30)
    for s in (-1.6, 1.6): R.rura(np.column_stack([np.full(7, xk + s), yk, zk + 1.1]), .09, E.RDZA, 3, (False, False))
    E.ludzie(np.column_stack([np.full(4, xk) + g.uniform(-1, 1, 4), yk[1:5], zk[1:5]]), 8)
    E.zwisy(np.array([(a - 6, Y_B + 1.4), (-a + 6, Y_B + 1.4)])[::-1], -8.4, (6, 14), 13.0, .7); E.palma_w_donicy([(-a + DL * f, Y_B - 6, .05) for f in (.14, .39, .64, .89)], (8, 12), odm + 2)
    for y0, y1, z, ile in ((Y0 + 2, y_kan - 2, DNO, 70), (Y1 + 1, Y0 - 1, Z1, 40), (Y2 + 1, Y1 - 1, Z2, 26), (Y_B - 16, Y_B - 2, .05, 22)): D.tlum(-a + 3, a - 3, y0, y1, z + .05, ile, int(-z) + odm)
    D.kaluze(-a + 6, a - 6, 3, y_kan - 3, DNO, 9, odm + 1, (2.5, 7)); D.kaluze(-a + 6, a - 6, Y1 + 5, Y0 - 3, Z1, 4, odm + 5, (2, 5))
    for i in range(5): x = -a + DL * (i + .5) / 5 + g.uniform(-6, 6); p = (x, y_kan - 1.5, DNO); R.rura([p, (x, y_kan - 1.5, DNO + 9)], .22, E.BLACHA, 3, (False, False)); E.lampion((x, y_kan - 1.5, DNO + 9.4), .7, n=4)
    E.lampa((0, 14, DNO + 30), (0, -.5, -1), 1.3, (DL * .8, 16), (1.0, .56, .26))


def odm_zaulek(g):
    """Zaułek: stragany pod arkadami, kładka z tarasu do wieży schodów, zbiorniki na tarasie."""
    a = DL / 2
    for i in range(10): E.stragan(-a + 14 + i * 22.5 + g.uniform(-3, 3), 9 + (i % 2) * 15, DNO, pi if i % 2 == 0 else 0, 300 + i, 6.5)
    x = 46.0; N.pudla([(x - 4, x + 4, 15, 23, DNO, Z1 + 1.2)], E.BLACHA, 'd'); E.czworokaty([[(x - 3, 23.1, DNO + 3 + k * 7), (x + 3, 23.1, DNO + 3 + k * 7), (x + 3, 23.1, DNO + 6 + k * 7), (x - 3, 23.1, DNO + 6 + k * 7)] for k in range(6)], E.SALA2, (0, 1, 0)); D.kladka((x, 3.4, Z1), (x, 15, Z1), 3.4, swiatlo=D.ZAPLECZE)
    D.kladka((-70, Y1 + 3.4, Z2), (-70, Y0 - 12, Z2), 3.0); D.schodki((-70, Y0 - 12, Z1), (-52, Y0 - 12, Z2), 3.0, 12); D.schodki((-36, 2.0, DNO), (-8, 2.0, Z1), 3.0, 16)
    D.zbiornik(-100, -14, Z1, 3.6, 8); D.zbiornik(-92, -20, Z1, 2.6, 6, E.BLACHA); D.zbiornik(82, -40, Z2, 3.0, 7)
    # dwie wolno stojące bryły w zaułku (wysoka i niska), spięte z tarasami kładkami: zaułek ma głębię, a nie jedną ścianę
    for x0, x1, y0, y1, zt, zi in ((-74, -56, 10, 27, Z2 + 9, 5), (2, 20, 12, 26, Z1 + 12, 6), (84, 100, 9, 24, Z1 - 12, 7)):
        N.pudla([(x0, x1, y0, y1, DNO, zt)], (E.BETON_J, D.ZACIEK, E.BETON_J)[zi % 3], 'd'); N.pudla([(x0 - 1, x1 + 1, y0 - 1, y1 + 1, zt, zt + 1.0)], E.BETON, 'd'); gg = D.los(zi); n = int((zt - DNO - 6) // 6.5)
        Q = [[(x0 + 1.5, y1 + .1, DNO + 5 + k * 6.5), (x1 - 1.5, y1 + .1, DNO + 5 + k * 6.5), (x1 - 1.5, y1 + .1, DNO + 8 + k * 6.5), (x0 + 1.5, y1 + .1, DNO + 8 + k * 6.5)] for k in range(n)]; E.czworokaty(Q, np.array([K(E.SALA2 if gg.random() < .18 else E.SZKLO_C) for _ in Q]), (0, 1, 0))
        Q = [[(x0 - .1, y0 + 2, DNO + 5 + k * 6.5), (x0 - .1, y1 - 2, DNO + 5 + k * 6.5), (x0 - .1, y1 - 2, DNO + 8 + k * 6.5), (x0 - .1, y0 + 2, DNO + 8 + k * 6.5)] for k in range(n)]; E.czworokaty(Q, np.array([K(NEON if gg.random() < .12 else E.SALA2 if gg.random() < .25 else E.SZKLO_C) for _ in Q]), (-1, 0, 0))
        E.dobudowki(np.array([(x1, y1 + .2), (x0, y1 + .2)]), DNO + 12, zt - 8, 4, 90 + zi, (2, 4), (4, 8), (3, 5), .3, 4000.0); D.zbiornik((x0 + x1) / 2, (y0 + y1) / 2, zt + 1, 2.6, 5)
        xm = (x0 + x1) / 2; D.kladka((xm, 3.4, Z1), (xm, y0, Z1), 3.0, swiatlo=D.ZAPLECZE) if zt > Z1 else None
        if zt > Z2: D.kladka((xm + 4, Y1 + 3.4, Z2), (xm + 4, y0, Z2), 2.6, swiatlo=E.CICHA)
    D.szyld((-74, 18, DNO + 30), (-1, 0, 0), NEON, 2, 12.0, 4.0)


def odm_kanal(g):
    """Kanał: szeroka woda pod samymi arkadami, pomost, łodzie i brama wodna w środkowym polu."""
    a = DL / 2; z = DNO + .5
    for i, (x, y, dl, k) in enumerate(((-78, 30, 24, .1), (-20, 44, 32, 3.2), (36, 29, 19, 0.0), (86, 46, 27, 3.0))): E.jacht(x, y, dl, k, 20 + i, z)
    N.pudla([(x - 1.6, x + 1.6, 20, 38, DNO + .2, DNO + 1.3) for x in (-50, 8, 62)], E.DREWNO); E.ludzie(np.array([(x + s, 22 + i * 4, DNO + 1.3) for x in (-50, 8, 62) for i in range(4) for s in (-.8, .7)]), 5)
    for i in range(6): E.stragan(-a + 20 + i * 38, 8, DNO, 0, 320 + i, 6.0)
    D.schodki((-110, 2.0, DNO), (-84, 2.0, Z1), 3.0, 16); D.schodki((104, Y1 + 5, Z1), (80, Y1 + 5, Z2), 3.0, 14); D.zbiornik(40, -12, Z1, 3.2, 7)
    for x in (-88, 92): R.rura([(x, 20, DNO - 2), (x, 20, DNO + 5.5)], .5, E.RDZA, 4, (False, True)); E.lampion((x, 20, DNO + 6), .55, E.CZERWONE, 4)
    # brama wodna: basen wcina się pod arkady między dwa pylony z belką; łodzie wpływają pod sam budynek
    b = DL / POL; xa, xb = -b + 3.3, b - 3.3; E.czworokaty([[(xa, Y0 - 6.5, DNO + .5), (xb, Y0 - 6.5, DNO + .5), (xb, 20.2, DNO + .5), (xa, 20.2, DNO + .5)]], D.WODA_C, (0, 0, 1))
    for x, s in ((xa, -1), (xb, 1)): E.profil(np.array([(x, 20.0), (x, Y0 + 1.7)][::s]), [(0, DNO + .4, E.CICHA), (0, DNO + .9, E.BETON_J), (-1.2, DNO + .9, None)], False); N.pudla([(x - 2.2 + s * 2.2, x + 2.2 + s * 2.2, Y0 + 1.7, Y0 + 15, DNO, DNO + 31)], E.BETON_J, 'd'); E.lampion((x + s * 2.2, Y0 + 15.8, DNO + 24), .9, E.CZERWONE, 4)
    N.pudla([(xa - 4.4, xb + 4.4, Y0 + 9, Y0 + 15, DNO + 31, DNO + 37)], E.BETON, ''); E.neon([(xa, Y0 + 15.3, DNO + 30.4), (xb, Y0 + 15.3, DNO + 30.4)], NEON, .5); D.cyfry('K-7', (xa + 14, Y0 + 15.1, DNO + 32.2), (1, 0, 0), (0, 0, 1), 3.6)
    E.jacht(-10, 6, 22, 1.4, 31, DNO + .5); D.barka(12, 9, 24, 1.65, 32, DNO + .5); D.barka(-64, 50, 40, 0.05, 33, DNO + .5); N.pudla([(xa, xb, Y0 + 1.0, Y0 + 2.2, DNO + 9, DNO + 10)], E.RDZA, '')


def odm_zaplecze(g):
    """Zaplecze hotelu: rampy dostaw, kontenery, kanały wentylacji idące pod bulwar, zbiorniki, żółte światło."""
    a = DL / 2; b = DL / POL
    for i in (1, 2, 5, 6): x = -a + (i + .5) * b; N.pudla([(x - 10, x + 10, Y0, Y0 + 9, DNO, DNO + 1.5)], E.BETON_J, 'd'); E.czworokaty([[(x - 10, Y0 + 9.05, DNO + .9), (x + 10, Y0 + 9.05, DNO + .9), (x + 10, Y0 + 9.05, DNO + 1.5), (x - 10, Y0 + 9.05, DNO + 1.5)]], D.PAS_Z, (0, 1, 0))
    P = np.column_stack([g.uniform(-a + 8, a - 8, 22), g.uniform(12, 30, 22), np.full(22, DNO), g.uniform(0, .5, 22)]); kol = np.array([K(q) for q in (E.TKANINA[2], E.RDZA, E.BLACHA, E.TKANINA[3], E.BETON_J)])[g.integers(0, 5, 22)]; E.skrzynki(P, [(6.1, 2.5, 2.6)], kol); E.skrzynki(P[:7] + (0, 0, 2.6, 0), [(6.1, 2.5, 2.6)], kol[:7][::-1])
    for i, x in enumerate((-96, -58, 30, 74, 100)): R.rura([(x, Y0 + 2.6, DNO + 30), (x, Y0 + 2.6, Z1 + 3), (x, Y1 + 2.6, Z1 + 8), (x, Y1 + 2.6, Z2 + 3), (x, Y2 + 2.6, Z2 + 8), (x, Y2 + 2.6, ZB)], 2.1 - .25 * (i % 2), (E.BLACHA, E.BETON_J)[i % 2], 6, (True, False))
    for x, y, r, h in ((-30, -14, 4.6, 10), (-18, -18, 3.2, 8), (56, -16, 4.0, 9), (-76, -40, 3.0, 6)): D.zbiornik(x, y, Z1 if y > Y1 else Z2, r, h)
    D.klima([(x, Y1 + .2, Z1 + 12 + (i % 3) * 5) for i, x in enumerate(np.linspace(-a + 12, a - 12, 14))], (0, 1, 0)); D.schodki((108, 2.0, DNO), (84, 2.0, Z1), 3.0, 16)
    # dwa szyby wind towarowych od dna do bulwaru: kratowa klatka, w niej oświetlona kabina; przy nich pas ostrzegawczy
    for x, zk in ((-44.0, Z1 + 16), (54.0, DNO + 30)):
        N.pudla([(x - 5.5 + i * 10, x - 4.5 + i * 10, Y0 + 2 + j * 10, Y0 + 3 + j * 10, DNO, 0.0) for i in (0, 1) for j in (0, 1)], E.RDZA, 'dg'); N.pudla([(x - 5.5, x + 5.5, Y0 + 2, Y0 + 13, z, z + .8) for z in np.arange(DNO + 14, -2, 14.0)], E.RDZA, ''); N.pudla([(x - 6.5, x + 6.5, Y0 + 1, Y0 + 14, 0.0, 6.0)], E.BLACHA, 'd')
        N.pudla([(x - 4.4, x + 4.4, Y0 + 3.2, Y0 + 11.8, zk, zk + 7)], E.BLACHA, ''); E.czworokaty([[(x - 3.6, Y0 + 11.9, zk + 1.2), (x + 3.6, Y0 + 11.9, zk + 1.2), (x + 3.6, Y0 + 11.9, zk + 5.6), (x - 3.6, Y0 + 11.9, zk + 5.6)]], D.ZAPLECZE, (0, 1, 0)); E.czworokaty([[(x - 6, Y0 + 14.1, DNO + .1), (x + 6, Y0 + 14.1, DNO + .1), (x + 6, Y0 + 14.1, DNO + 1.2), (x - 6, Y0 + 14.1, DNO + 1.2)]], D.PAS_Z, (0, 1, 0))
        R.rura([(x, Y0 + 7.5, zk + 7), (x, Y0 + 7.5, -.5)], .12, E.CIEMNE, 3, (False, False)); E.lampion((x, Y0 + 7.5, 6.9), .8, E.CZERWONE, 4)
    N.pudla([(-6, 6, Y1 + 3.4, Y1 + 16, Z1, Z1 + 7)], E.BLACHA, 'd'); E.czworokaty([[(-5, Y1 + 16.1, Z1 + 2.6), (5, Y1 + 16.1, Z1 + 2.6), (5, Y1 + 16.1, Z1 + 5.4), (-5, Y1 + 16.1, Z1 + 5.4)]], D.ZAPLECZE, (0, 1, 0))


def odm_zejscie(g):
    """Zejście z bulwaru: trzy biegi szerokich schodów zygzakiem po licach, spoczniki na tarasach, pod biegami linia światła."""
    y = Y_B + 8.5; y3 = Y0 + 8.5; BIEGI = (((-10, y, Z2), (-88, y, 0.0)), ((74, Y1 + 11.5, Z1), (-2, Y1 + 11.5, Z2)), ((0, y3, DNO), (78, y3, Z1))); gg = D.los(77)
    for a, b in BIEGI:
        a, b = np.asarray(a, float), np.asarray(b, float); D.schodki(a, b, 12.0, max(6, int(abs(b[2] - a[2]) / 2.2)), E.BETON_J); v = np.array((0, 6.1, 0)); E.czworokaty([[a + v - (0, 0, 1.1), b + v - (0, 0, 1.1), b + v - (0, 0, .55), a + v - (0, 0, .55)]], E.CICHA, (0, 1, 0))
        for t in (.3, .7): p = a + (b - a) * t; R.rura([(p[0], p[1], p[2] - 1), (p[0], p[1] - 2.6, p[2] - 17)], .5, E.BLACHA, 4, (False, False))
        t = gg.uniform(.03, .97, 16)[:, None]; E.ludzie(a + (b - a) * t + np.column_stack([np.zeros(16), gg.uniform(-5.2, 5.2, 16), np.full(16, .9)]), 3)
    N.pudla([(-16, 10, Y1 + 3.4, Y1 + 20, Z2 - 1.0, Z2), (72, 98, Y0 - 3, y3 + 8, Z1 - 1.0, Z1)], E.BETON_J)      # spoczniki wysunięte przed lico, z balustradą i latarniami
    for (x0, x1, yy, z) in ((-16, 10, Y1 + 20, Z2), (72, 98, y3 + 8, Z1)): E.balustrada(np.array([(x1, yy), (x0, yy)]), z, 1.2, m=E.BETON_J); E.czworokaty([[(x0, yy + .05, z - .9), (x1, yy + .05, z - .9), (x1, yy + .05, z - .4), (x0, yy + .05, z - .4)]], E.CIEPLA, (0, 1, 0)); E.lampion((x0 + 1, yy - 1, z + 4.2), .8, n=5); E.lampion((x1 - 1, yy - 1, z + 4.2), .8, n=5); N.pudla([(q - .2, q + .2, yy - 1.2, yy - .8, z, z + 3.6) for q in (x0 + 1, x1 - 1)], E.BLACHA, 'dg')
    for i in range(5): E.stragan(-104 + i * 21, 20, DNO, pi, 340 + i, 6.0)
    D.zbiornik(100, -42, Z2, 3.0, 7)


ODMIANY = (odm_zaulek, odm_kanal, odm_zaplecze, odm_zejscie)


def modul(odm, konce=True):
    global NEON; NEON = NEONY[odm % 4]; g = D.los(900 + odm); y_kan = szkielet(g, odm); ODMIANY[odm % 4](g); zycie(g, odm, y_kan)
    if konce:                                                                # zaślepki przekroju: tylko gdy moduł stoi sam
        for s in ((1, -1) if konce is True else konce): x = s * DL / 2; E.czworokaty([[(x, Y_TYL, DNO), (x, Y0, DNO), (x, Y0, Z1), (x, Y_TYL, Z1)], [(x, Y_TYL, Z1), (x, Y1, Z1), (x, Y1, Z2), (x, Y_TYL, Z2)], [(x, Y_TYL, Z2), (x, Y2, Z2), (x, Y2, ZB), (x, Y_TYL, ZB)], [(x, Y_TYL, ZB), (x, Y_B, ZB), (x, Y_B, 0), (x, Y_TYL, 0)]], E.BETON, (s, 0, 0))


def zbuduj(teren='dol', odmiana=0, konce=None, **_):
    odmiana = int(odmiana)
    if odmiana >= 0: modul(odmiana, True if konce is None else bool(konce)); return [E.czesc(f'Podszewka · odmiana {odmiana % 4}')] + E.zamknij_ekrany()
    wyn = []
    for i in range(4):
        with N.obrot_z((i - 1.5) * DL, 0, 0, 0.0): modul(i, {0: (-1,), 3: (1,)}.get(i, False))
        E.LAMPY[-1] = (tuple(np.add(E.LAMPY[-1][0], ((i - 1.5) * DL, 0, 0))),) + E.LAMPY[-1][1:]; wyn.append(E.czesc(f'Podszewka · odmiana {i}'))
    return wyn + E.zamknij_ekrany()
