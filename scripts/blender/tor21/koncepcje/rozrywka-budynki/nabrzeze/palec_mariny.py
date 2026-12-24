# PALEC MARINY — część powtarzalna przystani jachtów przy klubie „Bukszpryt” (i wszędzie, gdzie układ miasta chce przystani).
# Pomost od brzegu (y = 0) w głąb wody (+Y). Trzy odmiany o różnych funkcjach i zakończeniach, `lustro=True` odbija w X:
#   0 — prosty, łodzie 36–60 m po obu stronach, na głowicy stacja paliw pod płytką muszlą;
#   1 — głowica T na duże jachty 85–110 m: szeroka platforma z wieżyczką kapitanatu, barem pod markizami i palmami;
#   2 — łukowy z falochronem, stanowiska od środka łuku, na końcu światło wejścia i zadaszony przystanek łodzi.
# Łodzie (nab.lodz: jacht motorowy, łódź sportowa, slup, katamaran) stoją rufą do pomostu, między burtą a pomostem zostaje woda.
# Nocą świecą: gęste latarenki, linia pod krawędzią pomostu, turkus pod kadłubami i lampy wejścia.
import math
import numpy as np
import elementy as E
from elementy import N, R, K, plat, czworokaty
import nab

OPIS = dict(nazwa='Palec mariny', zespol='nabrzeze', rola='powtarzalny', teren='taras', przod=0.0, promien=150.0, odmiany=3, budzet=12000)
pi = math.pi
ZP = -1.3                                            # pokład pomostu nad wodą (lustro −4)


def pomost(P, szer=7.0, krok=14.0, linia=None):
    """Pomost przystani: jasny teak, białe krawężniki, pod nimi linia światła, pale co `krok`."""
    P = np.asarray(P, float); a, b = E.odsun(P, szer / 2, False), E.odsun(P, -szer / 2, False); A, B = E.pion(a, ZP), E.pion(b, ZP); plat(np.stack([A, B], 1), nab.TEAK, (0, 0, 1), 5)
    for q, o, zn in ((A, a, 1), (B, b, -1)):
        n = np.cross(q[-1] - q[0], (0, 0, 1)) * zn; i = E.pion(E.odsun(P, zn * (szer / 2 - .55), False), ZP)
        plat(np.stack([q - (0, 0, .9), q - (0, 0, .35), q + (0, 0, .22), i + (0, 0, .22), i], 1), lambda u, v: K((linia or E.CIEPLA, E.BIEL, E.BIEL, E.BIEL)[v]), tuple(n + (0, 0, 2.0)), 5)
    W = N._wzdluz(P, krok, False)
    if len(W): N.pudla([(x - .45, x + .45, y - .45, y + .45, E.Z_WODY - 6, ZP - .1) for x, y, *_ in W], E.BIEL, 'dg')


def bosmanka(x, y, r=6.2):
    """Pawilon bosmana u nasady: szklany walec pod płytką muszlą dachu, światło w środku."""
    N.obrotowa(x, y, [(ZP, r, E.CICHA), (ZP + .4, r, E.SZKLO_C), (ZP + 1.2, r, E.SALA), (ZP + 3.4, r, E.BIEL), (ZP + 4.0, r * 1.5, E.BIEL), (ZP + 4.5, r * 1.4, E.MUSZLA), (ZP + 6.0, r * .32, E.ZLOTO), (ZP + 6.4, 0, None)], 14)


def stanowisko(x, y, strona, dl, ziarno, typ=None, palec=True, barwa=0):
    """Łódź rufą do pomostu, boczny pomost cumowniczy ze szczeliną wody, odbojnice, poler, słupek zasilania i mała markiza przy trapie."""
    bm = dl * .125; yp = y - bm - 3.4                                         # oś bocznego pomostu: 2 m wody między nim a burtą
    if palec:
        pomost([(x, yp), (x + strona * dl * .78, yp)], 2.6, 11, E.TURKUS); xs = x + strona * np.arange(dl * .16, dl * .76, dl * .2)
        nab.odbojnice([(q, yp + 1.5, ZP + .1) for q in xs], 0.0); nab.pacholki([(q + strona * 2, yp + .7, ZP) for q in xs[::2]]); nab.slupek([(x + strona * dl * .40, yp - .8, ZP)])
    nab.lodz(x + strona * (dl * .5 + 3.2), y, dl, 0 if strona > 0 else pi, ziarno, typ)
    a, b = x + strona * .6, x + strona * 5.4; E.markiza([(a, y - 3, ZP + 3.4), (b, y - 3, ZP + 2.6), (b, y + 3, ZP + 3.4), (a, y + 3, ZP + 2.6)], E.TKANINA[barwa], .06, 2, True, .1)
    czworokaty([[(x + strona * 2.4, y - .7, ZP + .25), (x + strona * (3.2 + dl * .03), y - .7, ZP + .9), (x + strona * (3.2 + dl * .03), y + .7, ZP + .9), (x + strona * 2.4, y + .7, ZP + .25)]], E.BIEL, (0, 0, 1))      # trap


def latarenki(P, co=1):
    """Latarenki pomostu: słupek i kulka, na przemian po obu stronach."""
    for i, (x, y, ux, uy) in enumerate(P):
        s = 1 if i % 2 else -1; p = np.array((x + uy * s * 2.7, y - ux * s * 2.7, ZP)); R.rura([p, p + (0, 0, 3.4)], .13, E.BIEL, 4, (False, False)); E.lampion(p + (0, 0, 3.8), .42, n=4)


def stacja_paliw(x, y):
    """Głowica odmiany 0: okrągła platforma, dystrybutory pod płytką muszlą na trzech słupach, turkusowa kula wejścia."""
    N.obrotowa(x, y, [(E.Z_WODY - 6, 1.6, E.BIEL), (ZP - 1.2, 1.6, E.BIEL), (ZP - .9, 12.5, E.TURKUS), (ZP - .35, 12.5, E.BIEL), (ZP + .2, 12.5, E.BIEL), (ZP + .2, 11.9, nab.TEAK), (ZP + .02, 0, None)], 18)
    for a in (.5, 2.6, 4.7): R.rura([(x + 7.5 * math.cos(a), y + 7.5 * math.sin(a), ZP), (x + 6.8 * math.cos(a), y + 6.8 * math.sin(a), ZP + 6.2)], .28, E.BIEL, 5, (False, False))
    N.obrotowa(x, y, [(ZP + 6.0, 0.01, E.CIEPLA), (ZP + 6.2, 9.5, E.BIEL), (ZP + 6.5, 11.5, E.BIEL), (ZP + 7.0, 11.0, E.MUSZLA), (ZP + 8.6, 3.0, E.ZLOTO), (ZP + 9.0, 0, None)], 18)
    E.skrzynki([(x - 3, y, ZP + .2), (x + 3, y, ZP + .2), (x, y + 3.2, ZP + .2)], [(1.1, .8, 1.9)], E.TKANINA[1]); E.skrzynki([(x - 3, y, ZP + 2.1), (x + 3, y, ZP + 2.1), (x, y + 3.2, ZP + 2.1)], [(1.2, .9, .5)], E.LAMPA)
    nab.latarnia(x, y + 11.2, ZP, 8.5); nab.tlum(E.elipsa(10, 10, 12, x, y), 9, ZP + .25, 351, .8); nab.pacholki([(x + 11.6 * math.cos(a), y + 11.6 * math.sin(a), ZP + .2) for a in np.arange(.3, 6.2, .8)])


def kapitanat(x, y, s0):
    """Głowica odmiany 1: platforma 132 × 26 m, wieżyczka kapitanatu ze szklaną latarnią, bar pod trzema markizami, sofy, palmy."""
    P = E.elipsa(66, 13, 28, x, y, 5.0); E.profil(P, [(0, E.Z_WODY - 7, E.KAMIEN), (0, ZP - 1.0, E.TURKUS), (0, ZP - .45, E.BIEL), (.5, ZP - .2, E.BIEL), (.5, ZP + .35, E.BIEL), (-.2, ZP + .35, E.BIEL), (-.2, ZP + .05, None)], True); E.pokrywa(E.odsun(P, -.2, True), ZP + .05, nab.TEAK)
    N.obrotowa(x, y, [(ZP, 5.4, E.CICHA), (ZP + .4, 5.4, E.SZKLO_C), (ZP + 1.4, 5.4, E.SALA), (ZP + 4.2, 5.4, E.BIEL), (ZP + 4.8, 7.0, E.BIEL), (ZP + 5.2, 4.2, E.BIEL), (ZP + 10.5, 3.4, E.SALA), (ZP + 13.0, 3.6, E.BIEL), (ZP + 13.5, 6.4, E.BIEL), (ZP + 14.0, 5.8, E.MUSZLA), (ZP + 15.6, 1.4, E.ZLOTO), (ZP + 16.0, 0, None)], 14)
    E.lampion((x, y, ZP + 17.4), 1.2, E.TURKUS, 6)
    for i, dx in enumerate((-40, -24, 24, 40)):
        E.markiza([(x + dx - 7, y - 6, ZP + 5.2), (x + dx + 7, y - 6, ZP + 3.8), (x + dx + 7, y + 6, ZP + 5.2), (x + dx - 7, y + 6, ZP + 3.8)], E.TKANINA[(1, 0, 3, 2)[i]], .08, 3, True, .16)
        N.pudla([(x + dx - 4, x + dx + 4, y - 1.2, y + 1.2, ZP + .05, ZP + 1.25)], E.SALA2, 'd'); N.pudla([(x + dx - 4.4, x + dx + 4.4, y - 1.6, y + 1.6, ZP + 1.25, ZP + 1.4)], E.BIEL, 'd')
    nab.lawki([(x + dx, y + sy * 8.5, ZP + .05) for dx in (-52, -32, -14, 14, 32, 52) for sy in (1, -1)], 0.0, E.TKANINA[0], 4.0); E.palma_w_donicy([(x + dx, y - 9.5, ZP) for dx in (-58, -12, 12, 58)], (5, 8), 352, 1.1)
    nab.tlum(E.odsun(P, -1.5, True), 60, ZP + .1, 353, .6); nab.pacholki([(x + dx, y + 12.3, ZP + .35) for dx in range(-56, 57, 16)]); nab.odbojnice([(x + dx, y + 13.4, ZP + .3) for dx in range(-48, 49, 16)], pi / 2)
    for dx in (-64, 64): nab.latarnia(x + dx, y, ZP, 9)


def przystanek(p, t, nrm):
    """Koniec odmiany 2: wieża światła wejścia i zadaszony przystanek łodzi (muszla na dwóch słupach, ławka, tablica)."""
    N.obrotowa(*p, [(ZP, 5.2, E.CICHA), (ZP + .5, 5.2, E.BIEL), (ZP + 2.2, 3.4, E.BIEL), (ZP + 12, 1.5, E.SALA), (ZP + 13.2, 1.7, E.BIEL), (ZP + 13.5, 2.6, E.BIEL), (ZP + 14, 0, None)], 12); E.lampion((*p, ZP + 15.6), 2.2, E.TURKUS, 8)
    c = p - t * 22 + nrm * 9; pomost([p - t * 22, c + nrm * 6], 6.0, 9, E.TURKUS); kat = math.atan2(t[1], t[0])
    with N.obrot_z(c[0], c[1], ZP, kat):
        U, V = np.meshgrid(np.linspace(-1, 1, 7), np.linspace(0, 1, 4), indexing='ij'); S = np.stack([U * 8.5, -2.6 + V * 7.5 * (1 - .25 * U ** 2), 3.2 + 1.6 * (1 - U ** 2) * (1 - V * .5) + V * .9], 2); plat(S, E.BIEL, (0, 0, 1), 50); plat(S - (0, 0, .25), E.CIEPLA, (0, 0, -1), 50)
        for sx in (-6.5, 6.5): R.rura([(sx, -2.2, 0), (sx, -2.4, 3.6)], .22, E.BIEL, 5, (False, False))
        N.pudla([(-5, 5, -2.2, -1.2, 0, .5)], E.TKANINA[2], 'd'); czworokaty([[(-2.2, -2.5, 1.0), (2.2, -2.5, 1.0), (2.2, -2.5, 2.7), (-2.2, -2.5, 2.7)]], E.SALA, (0, 1, 0))
    nab.lodz(*(c + nrm * 15 + t * 2), 22, kat, 360, 1); nab.tlum(E.elipsa(5, 4, 8, *c), 7, ZP + .05, 361, .3)


def zbuduj(teren='taras', odmiana=0, lustro=False, lodzie=True):
    nab.otoczenie([(0, 60, 110), (0, 170, 110)]); odm = int(odmiana) % 3; g = E.los(300 + odm); s0 = -1 if lustro in (True, 1, '1', 'true') else 1
    if odm == 0:
        L = 168.0; pomost([(0, -2), (0, L)], 7.0, 14); bosmanka(0, 10)
        for k, (y, st, dl, typ) in enumerate(((44, 1, 58, 0), (64, -1, 40, 2), (98, 1, 44, 1), (118, -1, 56, 3), (146, 1, 36, 2))):
            if lodzie: stanowisko(st * s0 * 3.5, y, st * s0, dl, 310 + k, typ, barwa=(1, 0, 2, 3, 0)[k])
        stacja_paliw(0, L + 11); P = N._wzdluz(np.array([(0, 22.0), (0, L - 4)]), 12.0, False); T = nab.prostokat(-3, 3, 20, L)
    elif odm == 1:
        L = 196.0; pomost([(0, -2), (0, L)], 9.0, 16); bosmanka(0, 12, 6.8)
        for k, (y, st, dl, typ) in enumerate(((60, 1, 96, 0), (104, -1, 86, 0), (158, 1, 104, 3), (164, -1, 62, 2))):
            if lodzie: stanowisko(st * s0 * 4.5, y, st * s0, dl, 320 + k, typ, barwa=(2, 1, 0, 3)[k])
        kapitanat(0, L + 13, s0)
        if lodzie: nab.lodz(6 * s0, L + 13 + 13 + 4 + 110 * .125, 110, 0 if s0 > 0 else pi, 325, 0)
        P = N._wzdluz(np.array([(0, 26.0), (0, L - 2)]), 12.0, False); T = nab.prostokat(-4, 4, 22, L)
    else:
        a = np.radians(np.linspace(0, 82, 15)); r = 190.0; Q = np.stack([s0 * (r * (1 - np.cos(a))), r * np.sin(a)], 1); Q = np.concatenate([[(0, -2)], Q])
        E.profil(Q if s0 < 0 else Q[::-1], [(0, E.Z_WODY - 8, E.KAMIEN), (0, -1.9, E.CICHA), (0, -1.4, E.BIEL), (2.2, -1.0, E.BIEL), (2.2, 1.3, E.BIEL), (1.4, 1.3, E.BIEL), (1.4, ZP + .1, None)], False)             # falochron: mur od strony laguny
        pomost(Q, 8.0, 16); bosmanka(0, 10)
        for k, i in enumerate((3, 5, 7, 9, 11)):
            p = Q[i + 1]; t = Q[i + 2] - Q[i]; t /= np.linalg.norm(t); nrm = np.array((t[1], -t[0])) * -s0; dl = (52, 40, 60, 36, 46)[k]; typ = (0, 2, 3, 1, 2)[k]; bm = dl * .125
            if lodzie:
                pomost([p + nrm * 3, p + nrm * (dl * .8)], 2.6, 11, E.TURKUS); nab.lodz(*(p + nrm * (dl * .5 + 7.2) + t * (bm + 3.4)), dl, math.atan2(nrm[1], nrm[0]), 330 + k, typ)
                nab.odbojnice([(*(p + nrm * (dl * f) + t * 1.5), ZP + .1) for f in (.25, .45, .65)], math.atan2(nrm[1], nrm[0])); nab.slupek([(*(p + nrm * dl * .4 - t * .8), ZP)])
        t = Q[-1] - Q[-2]; t /= np.linalg.norm(t); przystanek(Q[-1], t, np.array((t[1], -t[0])) * -s0)
        P = N._wzdluz(Q[2:], 12.0, False); T = None
    latarenki(P)
    q = P[:, :2] + g.uniform(-2.2, 2.2, (len(P), 2)); E.ludzie(np.column_stack([np.repeat(q, 3, 0) + g.uniform(-1.5, 1.5, (len(q) * 3, 2)), np.full(len(q) * 3, ZP + .05)]), 340 + odm)
    nab.pacholki([(x + uy * s * 3.1, y - ux * s * 3.1, ZP + .2) for x, y, ux, uy in P[::2] for s in (1, -1)])
    return [E.czesc(f'Palec mariny {odm}' + (' lustro' if s0 < 0 else ''))]
