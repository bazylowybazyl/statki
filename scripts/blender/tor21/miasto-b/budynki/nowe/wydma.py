# HOTEL „WYDMA” — niski hotel tarasowy na plażę, falochron i pień palmy: ok. 190 sztuk. Jeden gest: grzbiet nawianej wydmy, siedem falujących
# tarasów, najwyższy punkt z boku. Od wody szkło w cieniu, ścianki pokojów, na tarasach ogrody i małe baseny; od lądu gładka porcelana
# z żebrami i ogrodem na stopniach. Trzy odmiany: 0 — grzbiet po lewej, 1 — grzbiet po prawej i wnęka-ogród przez trzy piętra,
# 2 — dwa garby, wyższy i niższy, z siodłem i basenem między nimi.
import math
import numpy as np
import elementy as E
import hotele_wspolne as H
from elementy import N, R, K

OPIS = dict(nazwa='Hotel „Wydma”', zespol='hotele', rola='powtarzalny', teren='taras', przod=60.0, promien=150.0, odmiany=3, budzet=12000)
PIETER, HP, NP = 7, 15.0, 27
pi = math.pi


def zasieg(i, odm):
    """Odcinki (x od, x do) tarasu nr i: cofają się nierówno, szybciej od strony niskiego stoku."""
    a, b = -130 + 5.6 * i ** 1.3, 130 - 14.5 * i ** 1.12
    if odm == 1: a, b = -b, -a
    if odm == 2 and i >= 4: return [(-122 + 7 * i, -14 - 5.5 * (i - 4))] + ([(34 + 5 * (i - 4), 118 - 8.5 * i)] if i < 6 else [])
    return [(a, b)]


def obrys(a, b, i, odm, od=0.0, n=NP):
    """Lico piętra: od prawego końca przodem do lewego (zewnętrzna strona, +Y, po prawej), potem tyłem z powrotem. → (przód, tył)."""
    t = np.linspace(1, -1, n); s = (a + b) / 2 + (b - a) / 2 * np.sin(t * pi / 2); k = np.sqrt(np.clip(1 - np.abs(t) ** 6, 0, 1)); y0 = 11 * np.sin(s / 43 + odm * 1.4)
    fala = 2.8 * np.sin(s / 12.5 + i * 1.3 + odm) * k; prz = np.column_stack([s, y0 + (37 - 4.4 * i) * k + fala + .6]); t2 = np.linspace(-1, 1, 13); s2 = (a + b) / 2 + (b - a) / 2 * np.sin(t2 * pi / 2); k2 = np.sqrt(np.clip(1 - np.abs(t2) ** 6, 0, 1))
    return prz, np.column_stack([s2, 11 * np.sin(s2 / 43 + odm * 1.4) - (33 - 2.6 * i) * k2 - .6])


def pietro(i, a, b, odm, nad, g):
    z = i * HP; P, T = obrys(a, b, i, odm); polka = i % 3 == 2; w = (5.6 if polka else 4.4) + 1.5 * np.sin(np.linspace(0, 9, len(P)) + i * 2.1)
    w[[0, -1]] = 2.4; q, z1 = H.warstwa(P, z, HP, wysun=w, zamk=False, swiatlo=E.CIEPLA if polka else E.CICHA, szklo=.60, parapet=1.15)
    # tył: gładka ściana z pionowym oknem klatki co kilka osi i jednym okapem
    E.profil(T, [(0, z, E.MUSZLA), (0, z + HP - 2.2, E.CICHA), (.7, z + HP - 1.7, E.BIEL), (1.5, z + HP - 1.2, E.BIEL), (1.5, z + HP + 1.15, E.BIEL), (.5, z + HP + 1.15, E.BIEL), (.5, z + HP, None)], False)
    W = N._wzdluz(T, 21.0, False); Q = [[(x - ux * 3.4 + uy * .25, y - uy * 3.4 - ux * .25, z + h0), (x + ux * 3.4 + uy * .25, y + uy * 3.4 - ux * .25, z + h0), (x + ux * 3.4 + uy * .25, y + uy * 3.4 - ux * .25, z + h1), (x - ux * 3.4 + uy * .25, y - uy * 3.4 - ux * .25, z + h1)] for x, y, ux, uy in W for h0, h1 in ((2.0, 11.4),)]
    E.czworokaty(Q, E.SZKLO, np.array([(uy, -ux, 0) for x, y, ux, uy in W]))
    N.pilastry(T, z, z + HP - 2.0, 10.5, 1.5, 1.1, E.BIEL, False)                              # żebra biegną przez wszystkie piętra ku grzbietowi
    for e, f in ((0, -1), (-1, 0)):                                              # szczyty: styk przodu z tyłem
        p, r = P[e], T[f]; E.czworokaty([[(*p, z), (*r, z), (*r, z1), (*p, z1)]], E.BIEL, (1 if e == 0 else -1, 0, 0))
    E.pokrywa(np.concatenate([P, T]), z1 + .02, E.DREWNO if nad is None else E.POSADZKA)
    if i: H.scianki(P, z, HP * .58, 3.0, 8.5)
    if nad is None: return
    # taras: pas ogrodu na krawędzi z przerwami, małe baseny przed apartamentami, ludzie
    zas = lambda x: any(c - 3 < x < d + 3 for c, d in nad); m = len(P); og = E.odsun(q, -1.6, False); we = E.odsun(P, .3, False); st = int(g.integers(0, 4)); Qz = []
    for j in range(1, m - 2):
        if (j + st) % 5 < 2: Qz.append([(*og[j], z1 + .35), (*og[j + 1], z1 + .35), (*we[j + 1], z1 + .35), (*we[j], z1 + .35)])
        elif (j + st) % 5 == 3 and zas(P[j][0]): c = (og[j] * .55 + we[j] * .45); H.wanna(float(c[0]), float(c[1]), z1, 2.0, 7)
    if Qz: E.czworokaty(Qz, E.TRAWA, (0, 0, 1)); c = np.array(Qz).mean(1); hh = g.uniform(2.6, 5.2, len(c)); N.drzewa(c[:, 0], c[:, 1], c[:, 2] - .2, hh * .7, hh, g, 'gesta', None, .25, 'krzewy', .4)
    j = np.arange(2, m - 2, 6); E.palma_w_donicy(np.column_stack([og[j] * .4 + we[j] * .6, np.full(len(j), z1)]), (5, 8), i + odm, 1.0); j = g.integers(1, m - 1, 5); E.ludzie(np.column_stack([og[j] * .5 + we[j] * .5, np.full(5, z1 + .05)]), i * 7 + odm)
    if polka: E.zwisy(q[2:-2], z1 + .6, (5, 10), 15, .6)
    # odsłonięty stopień z boku: tam, gdzie wyższe piętro się kończy, leży prawdziwy ogród
    lo, hi = min(c for c, _ in nad), max(d for _, d in nad)
    for x0, x1 in ((a + 1.6, lo - .8), (hi + .8, b - 1.6)):
        if x1 - x0 < 4: continue
        xm = (x0 + x1) / 2; ym = 11 * np.sin(xm / 43 + odm * 1.4); gy = 23 - 2.6 * i; og_ = E.elipsa((x1 - x0) / 2, gy, 10, xm, ym, 4.0); E.pokrywa(og_, z1 + .3, E.TRAWA); m_ = max(2, int(gy * (x1 - x0) / 34)); h = g.uniform(4, 9, m_); N.drzewa(xm + g.uniform(-.32, .32, m_) * (x1 - x0), ym + np.linspace(-.8, .8, m_) * gy, np.full(m_, z1 + .2), h * .42, h, g, 'gesta', None, .2, 'oranzeria', .7)


def szczyt(a, b, i, odm, g, glowny=True):
    """Dach grzbietu: drewniany pokład, basen na krawędzi od wody, pawilon pod muszlą, parasole."""
    z = (i + 1) * HP; P, T = obrys(a, b, i, odm, n=15); c = (a + b) / 2; L = b - a; ys = 11 * math.sin(c / 43 + odm * 1.4); d = 37 - 4.4 * i; bas = E.faluj(E.elipsa(L * .30, 5.2, 18, c + L * .10, ys + d - 9.5, 2.6), .8, 3, odm); E.basen(bas, z + .02, 1.1, przelew=(0, 1)); E.balustrada(E.odsun(P, -.6, False), z, swiatlo=True)
    q = np.array([(c + L * .10 + x, ys + d - 18.5) for x in np.linspace(-L * .27, L * .27, 8)]); E.lezaki(np.column_stack([q, np.full(8, z + .05)]), 1.57); E.parasole(np.column_stack([q[::2] + (1.2, -.6), np.full(4, z + .05)]), 2.4, 2.6, (0, 1 + odm), odm); E.palma_w_donicy([(c - L * .36, ys + 8, z), (c + L * .40, ys + 2, z), (c + L * .34, ys - 12, z)], (6, 9), odm + 3, 1.2)
    if glowny:
        x, y = c - L * .22, ys - 4; N.obrotowa(x, y, [(z, 9.5, E.CICHA), (z + .4, 9.5, E.SZKLO_C), (z + 1.2, 9.5, E.SALA), (z + 4.2, 9.5, E.BIEL), (z + 4.8, 12.5, E.BIEL), (z + 5.4, 12.0, E.MUSZLA), (z + 8.2, 4.0, E.ZLOTO), (z + 9.4, 0.0, None)], 16)
        u, v = np.meshgrid(np.linspace(-1, 1, 6), np.linspace(0, 1, 7), indexing='ij'); S = np.stack([x + 3 + 21 * v + 1.5 * u, y + 8.5 * u * np.sin(pi * np.clip(v * .8 + .14, 0, 1)), z + 6.2 + 3.4 * v ** 2 - 2.0 * u ** 2], 2); E.plat(S, E.MUSZLA, (0, 0, 1), 60); E.plat(S - (0, 0, .5), E.CIEPLA, (0, 0, -1), 60)      # język dachu nad barem
        for px, py in ((x + 20, y - 4), (x + 20, y + 4)): R.rura([(px, py, z), (px + .6, py, z + 7.4)], .25, E.BIEL, 4, (False, False))
    H.zycie(E.odsun(np.concatenate([P, T]), -4, True), z + .1, 16 if glowny else 6, odm * 3 + i)


def zbuduj(teren='taras', odmiana=0):
    odm = int(odmiana) % 3; g = E.los(501, odm); Z = [zasieg(i, odm) for i in range(PIETER)]
    for i in range(PIETER):
        for a, b in Z[i]:
            nad = [q for q in (Z[i + 1] if i + 1 < PIETER else []) if q[0] < b and q[1] > a] or None; pietro(i, a, b, odm, nad, g)
            if nad is None: szczyt(a, b, i, odm, g, i == PIETER - 1)
    # cokół: płyta tarasu z basenem od wody, portal, schodki na plażę
    xb = (-1, 1, .35)[odm] * 62; C = E.elipsa(64, 15, 24, xb, 45, 2.8); E.profil(C, [(0, -2, E.PIASKOWIEC), (0, 1.1, E.CIEPLA), (.4, 1.5, E.BIEL), (.4, 2.2, E.BIEL), (-.4, 2.2, E.BIEL), (-.4, 1.8, None)], True); E.pokrywa(C, 1.8, E.DREWNO); B = E.faluj(E.elipsa(44, 6.0, 26, xb, 50, 2.4), 1.3, 3, odm); E.basen(B, 1.8, 1.0, przelew=(0, 1)); q = N._wzdluz(np.array([(xb + 46, 39.5), (xb - 46, 39.5)]), 7.5, False)
    E.lezaki(np.column_stack([q[:, :2], np.full(len(q), 1.85)]), 1.57); E.parasole(np.column_stack([q[::2, :2] + (1.2, -.5), np.full(len(q[::2]), 1.85)]), 2.5, 2.6, (0, 1, 3), odm); E.palma_w_donicy([(xb + s * d, 43 + 6 * (d > 50), 1.8) for s in (-1, 1) for d in (18, 56)], (8, 12), odm, 1.4); H.zycie(C, 1.9, 14, odm + 40)
    xp = -xb * .55; yp = float(np.interp(xp, *obrys(*Z[0][0], 0, odm)[0][::-1].T)); E.wejscie(xp, yp + 5.5, 0, 90, 25, 14.5, 16, jezyk=10, n=8); E.schody(xp - 11, xp + 11, yp + 6, yp + 13, -1.2, .3, 3)
    return [E.czesc(f'Wydma · odmiana {odm + 1}')]
