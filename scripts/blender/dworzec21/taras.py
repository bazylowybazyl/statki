# TARASY PO STRONIE MIASTA: promenada korony, pięć uskoków ze schodami, ogrodami i witrynami, rotunda nad szybami na perony, górny plac
# z wiaduktem ekspresu, który już jeździ po ringu (g = 2007, główka szyny na z = −370). Pole 946 m.
import numpy as np
from siatka import A, PI, Bufor
from barwy import *
from drobne import *
from sciana import P2, gwiazda, kolumna, styki
from wymiary import L, PER, W

T = W.taras
Z0, Z1 = T.z0, T.z1
N = 5
STOPIEN = (Z1 - Z0) / N                      # 56,2 m na uskok
BIEG, SPOCZNIK, G0 = 78.0, 16.0, 1500.0      # schody 36°
def uskok(i): return G0 + i * (BIEG + SPOCZNIK), Z0 + i * STOPIEN      # początek biegu i: (g, z)
GP = uskok(N)[0] - SPOCZNIK                  # początek górnego placu


def schody(b, x0, x1, detal=2):
    """Pięć biegów szerokich schodów z marmuru; stopnie grupowane po 1,1 m, żeby były widoczne z kanału."""
    for i in range(N):
        g, z = uskok(i); n = (26 if detal > 1 else 10) if detal else 1; u = np.linspace(0, 1, n + 1); p = []
        for j in range(n): p += [(g + BIEG * u[j], z + STOPIEN * u[j]), (g + BIEG * u[j], z + STOPIEN * u[j + 1])] if n > 1 else [(g, z)]
        p += [(g + BIEG, z + STOPIEN), (g + BIEG + SPOCZNIK, z + STOPIEN)]; b.profil(p, x0, x1, [(KAMIEN_J if j % 2 == 0 else POSADZKA) for j in range(len(p) - 2)] + [POSADZKA] if n > 1 else POSADZKA, zamkniety=False)
        for x, s in ((x0, -1), (x1, 1)):                                       # policzki z lampami
            a, c = sorted((x, x + s * 7)); o = [(g - 3, z), (g + BIEG + 3, z + STOPIEN), (g + BIEG + 3, z + STOPIEN + 4), (g + BIEG, z + STOPIEN + 4), (g - 3, z + 4)]; b.profil(o, a, c, KAMIEN_J)
            if detal: b.pudlo(a, c, g - 9, g - 1, z, z + 8, KAMIEN_J, 'z-', faza=.8); kula(b, (a + c) / 2, g - 5, z + 10.2, 2.4, LAMPA, 8, 4)
        if detal > 1:
            for x in np.linspace(x0, x1, 5)[1:-1]: b.lamana([(x, g, z + 1.2), (x, g + BIEG, z + STOPIEN + 1.2)], .3, .24, MOSIADZ)


def ogrody(b, x0, x1, detal=2, ziarno=0):
    """Uskoki z trzema kondygnacjami witryn w licu i ogrodem na wierzchu."""
    r = np.random.default_rng(ziarno)
    for i in range(N):
        g, z = uskok(i); gl = g + BIEG * .34; zt = z + STOPIEN; gk = uskok(i + 1)[0] + BIEG * .34 if i < N - 1 else GP + 20
        b.profil([(gl, z), (gl, z + 4)], x0, x1, COKOL, zamkniety=False); n = max(1, round((x1 - x0) / 21)); a = (x1 - x0) / n; xs = x0 + (np.arange(n) + .5) * a
        b.sciana_z_lukami(x0, x1, z + 4, zt - 9, gl, gl + 6, [(x, a * .36, z + 28, a * .36) for x in xs], KAMIEN, KAMIEN_J, n=8 if detal > 1 else 4)
        b.profil([(gl + 6, z + 4), (gl + 6, z + 38)], x0, x1, CIEPLE, zamkniety=False)
        for zz in (z + 15.5, z + 27): b.profil([(gl + 5.8, zz), (gl + 5.8, zz + 1.6)], x0, x1, MOSIADZ_C, zamkniety=False)
        if detal > 1: b.skrzynie(np.column_stack([xs, 0 * xs + gl + 5.4, 0 * xs + z + 4]), (.8, 1.0, 33), MOSIADZ_C, 'z- z+ g+')
        b.profil([(gl, zt - 9), (gl - 4, zt - 6), (gl - 4, zt - 1.5), (gl - 5.5, zt - .8), (gl - 5.5, zt + 1.2), (gl - 4.8, zt + 1.2), (gl - 4.8, zt), (gl + 8, zt)], x0, x1, [KAMIEN_J, KAMIEN_J, KAMIEN_J, KAMIEN_J, MOSIADZ, KAMIEN_J, POSADZKA], zamkniety=False)
        b.profil([(gl - 4.1, zt - 5), (gl - 4.1, zt - 4)], x0, x1, LAMPA, zamkniety=False)
        b.profil([(gl + 8, zt), (gl + 8, zt + 1.6), (gl + 9, zt + 1.6), (gl + 9, zt + 1.1), (gk - 14, zt + 1.1), (gk - 14, zt), (gk, zt)], x0, x1, [KAMIEN_J, KAMIEN_J, KAMIEN_J, ZIELEN_J, KAMIEN_J, POSADZKA], zamkniety=False)
        if detal:
            m = int((x1 - x0) / (17 if detal > 1 else 34)); x = x0 + (np.arange(m) + .5 + r.uniform(-.3, .3, m)) * (x1 - x0) / m; q = r.uniform(gl + 14, gk - 20, m)
            for u, v, k in zip(x, q, r.uniform(5, 8.5, m)): korona(b, u, v, zt + 1, k, r.integers(0, 3))


@bufor
def _korona(b, i):
    r = np.random.default_rng(i); b.toczenie((0, 0, 0), [(.075, 0), (.05, 1.0)], DREWNO, 5)
    for j in range(5): a = j * 2.4 + i; q = .42 * (j > 0); kula(b, q * np.cos(a), q * np.sin(a), 1.0 + .22 * j - .1 * (j == 0), r.uniform(.46, .62), (ZIELEN, ZIELEN_J)[(i + j) % 2], 6, 4)


def korona(b, x, g, z, r, i=0): b.wstaw(_korona(int(i)), [(x, g, z, i * 1.3, r)])


def rotunda(b, x, g, z, r=104.0, h=62.0, detal=2):
    """Okrągła hala zejść: kolumnada, granatowy bęben z mosiężnymi żebrami, szklana kopuła i latarnia."""
    n = 48 if detal > 1 else 24; b.toczenie((x, g, z), [(r * 1.30, 0), (r * 1.30, 3), (r * 1.24, 3), (r * 1.24, 6), (r * 1.18, 6), (r * 1.18, 9), (0, 9)], [KAMIEN_J, POSADZKA, KAMIEN_J, POSADZKA, KAMIEN_J, POSADZKA], n, gladko=False)
    b.toczenie((x, g, z), [(r * .90, 9), (r * .90, h)], CIEPLE, n); k = np.arange(24) * PI / 12
    for a in k: kolumna(b, x + r * 1.05 * np.cos(a), g + r * 1.05 * np.sin(a), z + 9, h - 9, 3.4, 8 if detal > 1 else 5)
    if detal > 1:
        k2 = np.arange(72) * PI / 36; P = np.column_stack([x + r * .905 * np.cos(k2), g + r * .905 * np.sin(k2), 0 * k2 + z + 9]); b.prety(P, P + A(0, 0, h - 9), 1.0, 1.6, MOSIADZ_C, gora=(0, 1, 0))
        for zz in (.36, .70): b.rura(np.column_stack([x + r * .91 * np.cos(k2), g + r * .91 * np.sin(k2), 0 * k2 + z + 9 + (h - 9) * zz]), .9, MOSIADZ, 5, True)
    b.toczenie((x, g, z), [(r * .90, h), (r * 1.14, h), (r * 1.14, h + 5), (r * 1.18, h + 7), (r * 1.18, h + 10), (r * 1.10, h + 12), (r * 1.02, h + 12), (r * 1.02, h + 27), (r * 1.05, h + 28), (r * 1.05, h + 31), (r * .97, h + 32)],
               [KAMIEN_C, KAMIEN_J, KAMIEN_J, KAMIEN_J, KAMIEN_J, KAMIEN_J, GRANAT, KAMIEN_J, MOSIADZ, KAMIEN_J], n); b.toczenie((x, g, z), [(r * 1.142, h + 1.2), (r * 1.142, h + 3)], LAMPA, n)
    m = 12 if detal > 1 else 7; t = np.linspace(0, PI / 2 * .90, m + 1); rr, zz = r * .97 * np.cos(t), h + 32 + r * .80 * np.sin(t); b.toczenie((x, g, z), np.column_stack([rr, zz]), SZYBA if detal > 1 else SZKLO_M, n)
    q = 24 if detal > 1 else 12
    for a in np.arange(q) * 2 * PI / q: b.lamana(np.column_stack([x + (rr + .6) * np.cos(a), g + (rr + .6) * np.sin(a), z + zz + .3]), 2.2, 2.4, MOSIADZ, gora=(np.cos(a), np.sin(a), .3))
    if detal > 1:
        for j in (3, 6, 9): b.rura(np.column_stack([x + rr[j] * np.cos(k2), g + rr[j] * np.sin(k2), 0 * k2 + z + zz[j]]), .8, MOSIADZ, 5, True)
    a, c = rr[-1], zz[-1]; b.toczenie((x, g, z), [(a, c), (a * 1.25, c + 2), (a * 1.25, c + 5), (a, c + 6), (a * .9, c + 26), (a * 1.1, c + 27), (a * 1.1, c + 30), (a * .7, c + 38), (a * .12, c + 46), (a * .08, c + 72), (0, c + 73)], [KAMIEN_J, KAMIEN_J, KAMIEN_J, LAMPA, KAMIEN_J, KAMIEN_J, GRANAT, GRANAT, MOSIADZ, MOSIADZ], 16)
    b.toczenie((x, g, z), [(r * .9, 9.1), (r * .55, 9.1)], POSADZKA_C, n)


def wiadukt(b, x0=-P2, x1=P2, detal=2):
    """Tor ekspresu nad górnym placem: te same wysokości co szlak nad oranżeriami; perony z wiatą po obu stronach."""
    g, z = T.ekspresG, T.ekspresZ - 1.2
    b.profil([(g - 7, z - 5), (g - 4, z - 7), (g + 4, z - 7), (g + 7, z - 5), (g + 7, z), (g - 7, z)], x0, x1, [KAMIEN_J, KAMIEN_J, KAMIEN_J, KAMIEN_J, TOROWISKO, KAMIEN_J], czapki=False); b.profil([(g - 7.1, z - 4), (g - 7.1, z - 3)], x0, x1, LAMPA, zamkniety=False)
    n = 16; xs = -P2 + (np.arange(n) + .5) * L / n; xs = xs[(xs > x0) & (xs < x1)]
    for x in xs: b.slup([([(x - 2.6, g - 3), (x + 2.6, g - 3), (x + 2.6, g + 3), (x - 2.6, g + 3)], Z1), ([(x - 2, g - 2.4), (x + 2, g - 2.4), (x + 2, g + 2.4), (x - 2, g + 2.4)], z - 16), ([(x - 9, g - 5), (x + 9, g - 5), (x + 9, g + 5), (x - 9, g + 5)], z - 6.5)], [KAMIEN, KAMIEN_J], dol=False, gora=False)
    for s in (-1, 1):                                                          # peron przy ekspresie: wiata z mosiądzu i szkła
        q = g + s * 12.5; b.pudlo(-150, 150, q - 5.2, q + 5.2, z - 1.0, z + .9, KAMIEN_J); b.kw([[(-150, q - 5, z + .95), (150, q - 5, z + .95), (150, q + 5, z + .95), (-150, q + 5, z + .95)]], POSADZKA)
        for x in np.linspace(-135, 135, 10): b.pudlo(x - .5, x + .5, q + s * 1.5 - .5, q + s * 1.5 + .5, Z1, z + 9, MOSIADZ, 'z- z+')
        b.profil([(q - 6, z + 9.6), (q - 6, z + 9), (q + 6, z + 9), (q + 6, z + 9.6), (q, z + 11.4)], -152, 152, [KAMIEN_J, LAMPA, KAMIEN_J, GRANAT, GRANAT])
        if s < 0:
            for x in (-110, 110): schody_ruchome(b, x + np.sign(x) * 88, x, q, Z1, z + .9, 3.6, 2)


def plac(b, x0=-P2, x1=P2, detal=2):
    b.profil([(GP, Z1), (T.g1 + 6, Z1)], x0, x1, POSADZKA, zamkniety=False)
    for q in np.arange(GP + 24, T.g1, 47.3): b.profil([(q, Z1 + .05), (q + 2, Z1 + .05)], x0, x1, POSADZKA_C, zamkniety=False)
    x = np.arange(np.ceil(x0 / 47.3) * 47.3, x1 - 1, 47.3); b.kw(np.array([[-1, GP, 0], [1, GP, 0], [1, T.g1, 0], [-1, T.g1, 0]])[None] + np.column_stack([x, 0 * x, 0 * x + Z1 + .05])[:, None], POSADZKA_C)


def promenada(b, x0=-P2, x1=P2, detal=2):
    """Korona ściany przed schodami: ciąg pieszy z latarniami i drzewami."""
    b.profil([(W.gzyms.lico - 22, Z0), (G0 + BIEG * .34, Z0)], x0, x1, POSADZKA, zamkniety=False); b.profil([(1470, Z0 + .05), (1473, Z0 + .05)], x0, x1, POSADZKA_C, zamkniety=False)
    n = 16; xs = -P2 + (np.arange(n) + .5) * L / n
    if detal > 0: b.wstaw(latarnia(24, 4), [(x, 1428, Z0) for x in xs])


def taras(odmiana='rotunda', detal=2):
    b = Bufor(); promenada(b, detal=detal); plac(b, detal=detal); wiadukt(b, detal=detal)
    if odmiana == 'rotunda':
        for s in (-1, 1): schody(b, s * 210 - 62, s * 210 + 62, detal)
        ogrody(b, -P2, -279, detal, 1); ogrody(b, 279, P2, detal, 2); ogrody(b, -141, -118, 1, 3); ogrody(b, 118, 141, 1, 4)
        srodek(b, detal)
    else:
        schody(b, -90, 90, detal); ogrody(b, -P2, -97, detal, 5); ogrody(b, 97, P2, detal, 6)
        for s in (-1, 1): rotunda(b, s * 280, GP + 60, Z1, 34, 26, min(detal, 1))
    return b


def srodek(b, detal):
    """Zejście środkowe: rotunda na poziomie korony, za nią mur oporowy z kaskadą wody i zegarem."""
    b.kw([[(-118, G0, Z0 + .1), (118, G0, Z0 + .1), (118, 1880, Z0 + .1), (-118, 1880, Z0 + .1)]], POSADZKA); g = 1884.0
    b.sciana_z_lukami(-118, 118, Z0, Z1 - 8, g, g + 22, [(0, 60, Z0 + 120, 60), (-91, 15, Z0 + 150, 15), (91, 15, Z0 + 150, 15)], KAMIEN, KAMIEN_J, n=16)
    b.kw([[(-118, g + 21, Z0), (118, g + 21, Z0), (118, g + 21, Z1 - 8), (-118, g + 21, Z1 - 8)]], CIEPLE); b.witraz(0, 60, Z0 + 120, 60, Z0, g + 12, GALERIA, MOSIADZ_C, piony=9, poziomy=(Z0 + 40, Z0 + 80), gr=1.8, gl=2.4, wachlarz=11, pierscienie=(.6, .84), n=16)
    b.profil([(g, Z1 - 8), (g - 6, Z1 - 5), (g - 6, Z1 + 1.4), (g - 5, Z1 + 1.4), (g - 5, Z1), (g + 40, Z1)], -118, 118, [KAMIEN_J, KAMIEN_J, KAMIEN_J, KAMIEN_J, POSADZKA], zamkniety=False)
    for s in (-1, 1): p = [(s * 118, G0, Z0), (s * 118, g + 30, Z0), (s * 118, g + 30, Z1), (s * 118, G0 + 60, Z0 + 4)]; b.kw([p if s < 0 else p[::-1]], KAMIEN)
    rotunda(b, 0, 1690, Z0, 88, 58, detal)


if __name__ == '__main__':
    for d in (2, 1, 0): print(d, taras('rotunda', d).trojkaty(), taras('ogrody', d).trojkaty())
