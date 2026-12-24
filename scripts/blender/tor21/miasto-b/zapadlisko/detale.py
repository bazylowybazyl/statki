# ZAPADLISKO · rzeczy powtarzane na półkach: windy przy ścianach, schody zygzakiem, mostki, latarnie, stragany, stawy, sterty.
# Lokalnie: X wzdłuż półki, −Y ku przepaści, Z od posadzki.
import math
import numpy as np
from detal import *
from siatka import S, PI, barwa, jedn, los, okrag, odsun, owal, prostokat, gladko

H_WINDY = 541.0


def winda(i, lod=0):
    """Panoramiczna winda 541 m: szklany szyb w czterech masztach, jadące kabiny, hala u stóp, stacja z kładką na gzyms (+Y). 0 — porcelana, 1 — rdza."""
    s = S(lod); H = H_WINDY; c, l, k = ((BIEL, CIEPLA, ZLOTO), (RDZA, POMARANCZ, BLACHA))[i]; n = (16, 8, 4)[lod]
    if lod == 2: s.pudlo(0, 0, 0, 15, 15, H + 16, mieszaj(barwa(c, .8), (.4, .3, .18, 0), .4), c); s.pudlo(0, 0, 0, 44, 34, 15, barwa(SALA, .7), c); return s
    s.slup(owal(56, 40, n + 4), 0, 1.4, KAMIEN if i == 0 else BETON_J, POSADZKA); o = owal(48, 32, n + 4)
    if lod == 0: arkady(s, np.vstack([o, o[:1]]), 1.4, 10.5, 6.0, 9.0, c, SALA, 7 + i); s.pasmo(np.column_stack([o, np.full(len(o), 11.9)]), np.column_stack([odsun(o, 2.4), np.full(len(o), 13.4)]), c, True, 40); s.pasmo(np.column_stack([odsun(o, 2.4), np.full(len(o), 13.4)]), np.column_stack([odsun(o, 1.6), np.full(len(o), 15.4)]), c, True, 40); s.denko(odsun(o, 1.6), 15.4, (KRZEW2, SMOLA)[i])
    else: s.slup(o, 1.4, 12, barwa(SALA, .7), c); s.slup(odsun(o, 2), 12, 15, c, (KRZEW2, SMOLA)[i])
    r = 8.2; z = np.linspace(15, H + 12, (22, 5)[lod])
    for a in range(4): f = a * PI / 2 + PI / 4; s.pudlo(r * math.cos(f), r * math.sin(f), 14, 2.4, 2.4, H + 2, c, False, kat=f)
    s.pudlo(0, 0, 14, 4.2, 4.2, H - 6, l, False) if lod == 0 else s.pudlo(0, 0, 14, 5, 5, H - 6, barwa(l, .55), False)
    if lod == 0:
        for h in z[1:-1]: q = okrag(r + .6, 8, od=PI / 8); s.pasmo(np.column_stack([q, np.full(8, h - .9)]), np.column_stack([q, np.full(8, h + .9)]), c); q = q[::-1] * .86; s.pasmo(np.column_stack([q, np.full(8, h - .9)]), np.column_stack([q, np.full(8, h + .9)]), barwa(c, .7))
        for a in range(4):                                                                      # ukośne ściągi na ścianach szybu
            f = a * PI / 2; d = np.array([math.cos(f), math.sin(f)]); t = np.array([-d[1], d[0]]); P = np.array([(*(d * 6.4 + t * 5.6 * (1 if j % 2 else -1)), h) for j, h in enumerate(z)]); pasek(s, P[:-1], P[1:], .7, barwa(c, .8), (*d, 0))
        for h, a in ((92, 0), (236, 1), (301, 2), (428, 3)): f = a * PI / 2; s.pudlo(4.6 * math.cos(f), 4.6 * math.sin(f), h, 6.5, 6.5, 9, (.98, .62, .30, .61), k, k, kat=f); s.pudlo(4.6 * math.cos(f), 4.6 * math.sin(f), h - 1.2, 7.4, 7.4, 1.2, k, k, SPOD, kat=f)
    else: [s.pudlo(4.6 * (1 if j else -1), 0, h, 6.5, 8, 10, (.98, .62, .30, .61), k) for j, h in enumerate((160, 380))]
    s.pudlo(0, 21, H - 1.2, 9, 32, 1.6, barwa(c, .9), POSADZKA, SPOD); [s.pudlo(x, 21, H + .4, .5, 32, 1.3, c) for x in (-4.4, 4.4)] if lod == 0 else None       # kładka na gzyms
    s.toczona([(9, H - 3, c), (13.5, H, c), (13.5, H + 1.6, OKNA), (13.5, H + 9, c), (14.6, H + 10, l), (14.6, H + 11.2, c), (12, H + 13, c), (6, H + 16.5, k), (.4, H + (30 if i == 0 else 22), None)], n=n, dno=SPOD)
    cz = ZLOTY if i == 0 else AMBER; return swiec(s, [], tlo=lambda P, N: ((.60 * np.exp(-np.maximum(P[:, 2], 0) / 12) + .30 * (np.hypot(P[:, 0], P[:, 1]) < 12) + np.where(N[:, 2] < -.4, .5, 0) + .05)[:, None] * cz))


def schodnia(i, lod=0):
    """Wielkie schody zygzakiem przed murem: szesnaście biegów, podesty z kawiarniami albo budkami, 512 m. 0 — złote, 1 — neonowe."""
    s = S(lod); H, n = 512.0, 16; c, l = ((BIEL, CIEPLA), (BETON_J, MAGENTA))[i]; dz = H / n; w = 58.0; gl = 13.0
    if lod == 2:
        k = mieszaj(barwa(c, .8), (.5, .32, .16, 0) if i == 0 else (.40, .12, .18, 0), .35); [s.pudlo(x, 2, 0, 8, 8, H, k, k) for x in (-w / 2 - 6, w / 2 + 6)]; z = np.arange(n) * dz; a = np.where(np.arange(n) % 2 == 0, -1, 1) * w / 2
        for y, e in ((-gl / 2, 1), (gl / 2, -1)): Q = np.stack([np.column_stack([a, 0 * a + y, z - 3]), np.column_stack([-a, 0 * a + y, z + dz - 3]), np.column_stack([-a, 0 * a + y, z + dz + 3]), np.column_stack([a, 0 * a + y, z + 3])], 1); o = (a < 0) ^ (e < 0); s.cz(np.where(o[:, None, None], Q, Q[:, ::-1]), k)
        cz = ZLOTY if i == 0 else np.array((1.0, .22, .30)); return swiec(s, [], tlo=lambda P, N: np.full((len(P), 1), .42) * cz)
    for x in (-w / 2 - 6, w / 2 + 6): s.pudlo(x, 2, 0, 7, 8, H, barwa(c, .8), False, bez_boku=()) if False else s.pudlo(x, 2, 0, 7, 8, H, barwa(c, .8), c)
    for k in range(n):
        z0, z1 = k * dz, (k + 1) * dz; a, b = (-w / 2, w / 2) if k % 2 == 0 else (w / 2, -w / 2); y0, y1 = -gl / 2, gl / 2; d = 1 if b > a else -1; Q = np.array([(a, y0, z0), (b, y0, z1), (b, y1, z1), (a, y1, z0)]); Q = Q if d > 0 else Q[::-1]; s.cz([Q], (.36, .32, .25, 0.) if i == 0 else BETON); s.cz([(Q - (0, 0, 2.4))[::-1]], barwa(l, .45))
        for y, z in ((y0, -1), (y1, 1)): f = np.array([(a, y, z0 - 2.4), (b, y, z1 - 2.4), (b, y, z1 + 1.4), (a, y, z0 + 1.4)]); f = f if d * -z > 0 else f[::-1]; s.cz([f], c)
        if lod == 0:
            f = np.array([(a, y0 - .1, z0 + 1.5), (b, y0 - .1, z1 + 1.5), (b, y0 - .1, z1 + 2.2), (a, y0 - .1, z0 + 2.2)]); s.cz([f if d > 0 else f[::-1]], l); st = np.linspace(0, 1, 9)[1:-1]; s.pudla(np.column_stack([a + (b - a) * st, 0 * st + y1 - .8, z0 + (z1 - z0) * st]), [(.5, .5, 4.2)], barwa(l, .8))
        else: f = np.array([(a, y0 - .3, z0 + 1.2), (b, y0 - .3, z1 + 1.2), (b, y0 - .3, z1 + 2.6), (a, y0 - .3, z0 + 2.6)]); s.cz([f if d > 0 else f[::-1]], l)
        s.pudlo(b + d * 9, 0, z1 - 2.4, 22, gl + 6, 2.4, c, POSADZKA if i == 0 else BETON, SPOD)
        if lod == 0:
            kol = TKANINY[(k * 3 + i) % 5]; s.pudlo(b + d * 14, 3, z1, 9, 6, 5.2, (.70, .38, .14, .61) if (k + i) % 3 else barwa(l, .55), kol); s.cz([[(b + d * 14 - 5, -3.2, z1 + 4.4), (b + d * 14 + 5, -3.2, z1 + 4.4), (b + d * 14 + 5, .2, z1 + 5.6), (b + d * 14 - 5, .2, z1 + 5.6)]], kol)
            s.cz([[(b + d * 9 - 11, y0 - 3, z1), (b + d * 9 + 11, y0 - 3, z1), (b + d * 9 + 11, y0 - 3, z1 + 1.3), (b + d * 9 - 11, y0 - 3, z1 + 1.3)]], c)
    cz = ZLOTY if i == 0 else np.array((1.0, .22, .30)); return swiec(s, [], tlo=lambda P, N: (np.where(N[:, 2] > .3, .55, np.where(N[:, 2] < -.3, .2, .30))[:, None] * cz))


def mostek(i, lod=0):
    """Mostek 130 m (długość zmienia skala): łukowa kładka z dwoma żebrami i lampami. 0 — porcelana, 1 — stal i bursztyn."""
    s = S(lod); L_, sz = 130.0, 13.0; n = (22, 8, 3)[lod]; x = np.linspace(-L_ / 2, L_ / 2, n); z = 1.0 + 9.0 * (1 - (2 * x / L_) ** 2); c, l = ((BIEL, CIEPLA), (RDZA, POMARANCZ))[i]; P = lambda y, h: np.column_stack([x, np.full(n, y), z + h])
    s.plat(np.stack([P(-sz / 2, 0), P(sz / 2, 0)]), (POSADZKA, BLACHA)[i], False); s.plat(np.stack([P(sz / 2, -1.6), P(-sz / 2, -1.6)]), barwa(l, .3) if lod < 2 else SPOD, False)
    for y, q in ((-sz / 2, 1), (sz / 2, -1)): s.plat(np.stack([P(y, 1.4), P(y, -1.6)][::-q]), c, False); s.plat(np.stack([P(y - q * .1, -.2), P(y - q * .1, -.9)][::-q]), l, False) if lod < 2 else None
    if lod == 0:
        for y in (-sz / 2 - 1, sz / 2 + 1): t = np.linspace(-1, 1, 17); s.rura(np.column_stack([t * L_ / 2, np.full(17, y), 2 + 21 * (1 - t * t)]), 1.0, c, 6); q = np.linspace(-.8, .8, 11); pasek(s, np.column_stack([q * L_ / 2, np.full(11, y), 1 + 9 * (1 - q * q)]), np.column_stack([q * L_ / 2, np.full(11, y), 2 + 21 * (1 - q * q)]), .35, c)
        q = np.linspace(-.85, .85, 9); [s.pudla(np.column_stack([q * L_ / 2, np.full(9, y), 1 + 9 * (1 - q * q) + 1.4]), [(.4, .4, 4)], c) or s.pudla(np.column_stack([q * L_ / 2, np.full(9, y), 1 + 9 * (1 - q * q) + 5.2]), [(1.2, 1.2, 1.2)], LAMPA if i == 0 else POMARANCZ, dol=LAMPA) for y in (-5.8, 5.8)]
    return swiec(s, [], tlo=lambda P_, N: np.where(N[:, 2] > .5, .75, .28)[:, None] * (ZLOTY if i == 0 else AMBER))


BARWY_LATARNI = ((1.0, .66, .32, .85), (1.0, .46, .14, .85), (1.0, .07, .38, .85), (.10, .62, .95, .85))
def latarnia(i, lod=0):
    s = S(lod); k = BARWY_LATARNI[i]; c = (BIEL, RDZA, SMOLA, SMOLA)[i]
    if lod == 2: s.pudlo(0, 0, 12, 2.6, 2.6, 2.2, k, k, k); return s
    s.pudlo(0, 0, 0, .7, .7, 13, c, False, zwez=.7)
    if lod == 0: s.pudlo(0, 0, 0, 1.8, 1.8, 1.0, c); s.pudlo(0, 0, 12.2, 5.6, .5, .5, c, c, c); [s.toczona([(.3, 10.6, k), (1.1, 11.3, k), (.9, 12.2, c), (.1, 12.6, None)], (x, 0, 0), 6, dno=k) for x in (-2.6, 2.6)]
    else: s.pudlo(0, 0, 11, 5.4, 1.6, 1.6, k, c, k)
    return swiec(s, [], tlo=lambda P, N: np.full((len(P), 1), .4) * np.array(k[:3]))


def stragany(i, lod=0):
    """Rząd dwunastu straganów pod daszkami, 46 × 12 m: skrzynie towaru, sznury żarówek."""
    s = S(lod); L = los(44, i)
    if lod == 2: s.pudlo(0, 0, 0, 44, 11, 4, (.62, .32, .13, .61), (.33, .17, .10, 0.)); return s
    for a in range(6):
        for b in (-1, 1):
            x, y = -19 + a * 7.6, b * 3.6; k = TKANINY[int(L.integers(0, 5))]
            if lod: s.pudlo(x, y, 0, 6, 4.4, 3.6, (.62, .33, .13, .61), k); continue
            z0, z1 = 3.6, 5.0; p = [(x - 3.4, y - b * -2.6, z0), (x + 3.4, y - b * -2.6, z0), (x + 3.4, y - b * 1.4, z1), (x - 3.4, y - b * 1.4, z1)]; p = np.array(p); q = p if np.cross(p[1] - p[0], p[2] - p[0])[2] > 0 else p[::-1]; s.cz([q], k); s.cz([q[::-1] - (0, 0, .1)], (.42, .22, .09, .61)); [s.pudlo(x + u, y + b * 2.3, 0, .25, .25, 3.6, RDZA2) for u in (-3.2, 3.2)]; s.pudlo(x, y + b * .8, 0, 6.2, 2.2, 1.2, DREWNO, barwa(k, .8)); s.pudla([(x + u, y + b * .8 + L.uniform(-.5, .5), 1.2) for u in (-2.2, -.6, 1.0, 2.4)], np.column_stack([L.uniform(.8, 1.4, 4), L.uniform(.8, 1.4, 4), L.uniform(.4, 1.1, 4)]), [barwa(TKANINY[int(q_)], .9) for q_ in L.integers(0, 5, 4)])
    if lod == 0: kabel(s, (-23, 0, 7), (0, 0, 7.4), .05, .12, CIEMNE, 5, LAMPA, 3.2); kabel(s, (0, 0, 7.4), (23, 0, 7), .05, .12, CIEMNE, 5, LAMPA, 3.2); [s.pudlo(x, 0, 0, .4, .4, 7.4, RDZA2) for x in (-23, 0, 23)]
    return swiec(s, [], tlo=lambda P, N: np.full((len(P), 1), .95) * AMBER)


def staw(i=0, lod=0):
    """Basen ogrodowy Sierpa 66 × 18 m z trzema fontannami i ławkami."""
    s = S(lod); o = owal(66, 18, (24, 12, 6)[lod], p=3.0); s.slup(o, 0, 1.0, BIEL, BIEL); s.denko(odsun(o, -1.8), 1.15, BASEN)
    if lod < 2:
        for x in (-20, 0, 20): s.toczona([(2.6, 1, BIEL), (2.0, 2.4, (.62, .84, .86, .88)), (.9, 7.5, (.75, .92, .94, .88)), (.1, 9.2 if x else 11.5, None)], (x, 0, 0), (8, 4)[lod])
    if lod == 0: [s.pudlo(x, y, 0, 7, 1.6, .9, BIEL, DREWNO) for x in (-24, -8, 8, 24) for y in (-12.5, 12.5)]
    return swiec(s, [], tlo=lambda P, N: np.array([[.28, .55, .55]]) * .6 + .25 * ZLOTY)


def sterta(i, lod=0):
    """Plac składowy Dołu: stos kontenerów, beczki, plandeka, lampa robocza. 40 × 26 m."""
    s = S(lod); L = los(81, i); ne = (MAGENTA, POMARANCZ, TURKUS)[i % 3]
    if lod == 2: s.pudlo(0, 0, 0, 34, 20, 8, barwa(KONTENERY[i], .8)[:3] + (0.,), SMOLA); return s
    for k in range(7 if lod == 0 else 4): kontener(s, L.uniform(-15, 15), L.uniform(-9, 9), 0 if k < 4 else 5.2, L.uniform(9, 14), 5, 5.2, KONTENERY[int(L.integers(0, 7))], L.choice((0, PI / 2, .2)), 5 + k, .25, (barwa(ne, .6), CICHA), lod)
    if lod == 0: [s.toczona([(1.2, 0, RDZA), (1.2, 3, RDZA2), (.1, 3.05, None)], (L.uniform(-20, 20), L.uniform(-13, 13), 0), 7) for _ in range(9)]; s.pudlo(17, 10, 0, .7, .7, 15, RDZA); s.pudlo(17, 9, 14, 4, 2, 1.2, ne, RDZA, ne)
    return swiec(s, [], tlo=lambda P, N: (.55 * np.exp(-P[:, 2:] / 14) + .1) * np.array(ne[:3]) * .8 + .12)


def trawnik(i, lod=0):
    """Wyspa zieleni 100 × 40 m o miękkim brzegu (wymiary zmienia skala): krawężnik, ciemniejszy brzeg, trzy odcienie trawy, krzewy, żywopłot. Drzewa daje `polki`."""
    s = S(lod); L = los(31, i); n = (24, 12, 7)[lod]; f = np.arange(n) * 2 * PI / n; e = 2.7; c, q = np.cos(f), np.sin(f); a = L.uniform(0, 6, 3); r = 1 + .09 * np.sin(2 * f + a[0]) + .06 * np.sin(3 * f + a[1]) + (.03 * np.sin(7 * f + a[2]) if lod == 0 else 0)
    o = np.column_stack([50 * np.sign(c) * np.abs(c) ** (2 / e) * r, 20 * np.sign(q) * np.abs(q) ** (2 / e) * r]); t = (1.0, .82, 1.18, 1.0)[i]; k = np.array((.050, .108, .024, 0.)) * (t, t, t * (1, .85, .8, 1.15)[i], 1); z0 = .7
    if lod == 2: return swiec(s.denko(o, z0, k * (1.15, 1.1, 1.1, 1)), [], tlo=lambda P, N: np.full((len(P), 1), .22) * ZLOTY)
    P = lambda m, z: np.column_stack([o * m, np.full(n, z)]); s.pasmo(P(1, 0), P(1, z0), KAMIEN) if lod == 0 else None; j = (np.arange(n) + 1) % n; m = np.arange(n); A, B, sr = P(1, z0), P(.70, z0 + .5), np.array([0, 0, z0 + 1.0]); B0 = np.tile(k * (.60, .64, .7, 1), (n, 1)); B1 = k * L.uniform(.82, 1.25, n)[:, None]; B1[:, 3] = 0; ks = np.broadcast_to(k * (1.5, 1.25, 1.2, 1), (n, 4))
    if lod: s.tr(np.stack([A[m], A[j], np.broadcast_to(sr, (n, 3))], 1), np.stack([B0, B0[j], ks], 1))
    else: s.tr(np.concatenate([np.stack([A[m], A[j], B[j]], 1), np.stack([A[m], B[j], B[m]], 1), np.stack([B[m], B[j], np.broadcast_to(sr, (n, 3))], 1)]), np.concatenate([np.stack([B0, B0[j], B1[j]], 1), np.stack([B0, B1[j], B1], 1), np.stack([B1, B1[j], ks], 1)]))
    if lod == 0:
        for h in range(8): g = int(L.integers(0, n)); p = o[g] * L.uniform(.72, .9); r_ = L.uniform(1.8, 3.6); kr = (KRZEW, KRZEW2, (.17, .05, .065, 0.), KRZEW, (.20, .15, .05, 0.))[int(L.integers(0, 5))]; s.toczona([(r_, z0, barwa(kr, .7)), (r_ * .92, z0 + r_ * .55, barwa(kr, 1.15)), (.1, z0 + r_ * .95, None)], (*p, 0), 6)
        zywoplot(s, krawedz(o * .93, .06, .40), z0, 1.8, 1.7, KRZEW, i)
    return swiec(s, [], tlo=lambda P, N: np.full((len(P), 1), .22) * ZLOTY)
