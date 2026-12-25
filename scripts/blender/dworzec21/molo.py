# MOLO PASAŻERSKIE za wielką halą (brzeg kosmosu): budynek odpraw i wysokie pirsy, przy których statki pasażerskie cumują nad dachem
# dworca. Pole 946 m: dwa pirsy (x = ±236,5), stanowisko liniowca pośrodku, na styku pól stanowisko promów i jachtów.
import numpy as np
from siatka import A, PI, Bufor
from barwy import *
from drobne import *
from sciana import P2, gwiazda, kolumna, styki
from wymiary import L, PER, W

M = W.molo
ZB = -842.0                 # pokład kadłuba ringu
ZP = -468.0                 # pokład pirsu
G0, G1 = 2412.0, 2560.0     # budynek odpraw
KONIEC = 3420.0
STEPKA = ZP + 26            # najniższy punkt statku


def odprawy(b, detal=2):
    """Długi budynek z arkadami bram ku pirsom i tarasem widokowym na dachu."""
    z1 = ZP - 6; n = 8 if detal else 4; a = L / n; xs = -P2 + (np.arange(n) + .5) * a
    b.profil([(G1, z1), (G1, ZB)][::-1][::-1], -P2, P2, KAMIEN, zamkniety=False)
    q = Bufor(); q.sciana_z_lukami(-P2, P2, ZB, z1, -G1, -G1 + 14, [(x, a * .36, ZB + 200, a * .36) for x in xs], KAMIEN, KAMIEN_J, n=12 if detal > 1 else 6); q.profil([(-G1 + 13, ZB), (-G1 + 13, z1)], -P2, P2, OKNO_D, zamkniety=False)
    for x in xs:
        q.archiwolta(x, a * .36, ZB + 200, a * .36, -G1, KAMIEN_J, 6, 4, 12 if detal > 1 else 6, dol=ZB)
        if detal > 1: q.witraz(x, a * .36, ZB + 200, a * .36, ZB, -G1 + 8, GALERIA, MOSIADZ_C, piony=7, poziomy=(ZB + 50, ZB + 100, ZB + 150), gr=1.6, gl=2.2, wachlarz=9, pierscienie=(.6,), n=12)
    b.p.pop(); b.n.pop(); b.m.pop(); b.wstaw(q, [(0, 0, 0, PI)])
    b.profil([(G0 - 8, ZB), (G0 - 8, z1), (G1 + 8, z1), (G1 + 8, z1 + 6), (G0 - 8, z1 + 6)][1:], -P2, P2, KAMIEN_J, czapki=False); b.profil([(G0 - 8, z1 + 6.1), (G1 + 8, z1 + 6.1)], -P2, P2, POSADZKA, zamkniety=False)
    b.profil([(G0 - 8, -700), (G0 - 8, z1)], -P2, P2, KAMIEN, zamkniety=False); b.profil([(G0 - 8.2, -640), (G0 - 8.2, -630)], -P2, P2, CIEPLE, zamkniety=False); b.profil([(G0 - 8.4, z1 - 8), (G0 - 8.4, z1 - 5)], -P2, P2, LAMPA, zamkniety=False)
    # fryz nad arkadami: granatowe pole z mosiężnymi żebrami między dwiema liniami światła, pilastry schodzące między łuki
    P = lambda pkt, m: b.profil(pkt[::-1], -P2, P2, m, zamkniety=False)
    P([(G1 + 3, -586), (G1 + 3, -516)], GRANAT)
    for z, h in ((-592, 6), (-516, 7)): P([(G1, z), (G1 + 6, z), (G1 + 6, z + h), (G1, z + h)], KAMIEN_J); P([(G1 + 6.2, z + h * .35), (G1 + 6.2, z + h * .35 + 1.6)], LAMPA)
    if detal:
        x = -P2 + (np.arange(64 if detal > 1 else 16) + .5) * L / (64 if detal > 1 else 16); b.skrzynie(np.column_stack([x, 0 * x + G1 + 4, 0 * x - 586]), (2.4 if detal > 1 else 5, 3.0, 70), MOSIADZ, 'z- z+')
        for x in -P2 + np.arange(1, n) * a: b.pudlo(x - 9, x + 9, G1, G1 + 7, ZB, -592, KAMIEN_J, 'z- z+ g-'); b.pudlo(x - 1.1, x + 1.1, G1 + 7, G1 + 7.6, ZB + 30, -620, LAMPA, 'z- z+ g-')
    if detal: b.wstaw(latarnia(18, 3), [(x + a / 2, (G0 + G1) / 2, z1 + 6) for x in xs])


def pirs(b, x, detal=2):
    """Pirs na łukowych podporach: pokład, szklana galeria boardingowa, światła prowadzące na krawędziach, głowica z latarnią."""
    w = 21.0; g0, g1 = G1, KONIEC
    q = Bufor(); q.profil([(-w, ZP - 12), (-w * .5, ZP - 22), (w * .5, ZP - 22), (w, ZP - 12), (w, ZP), (-w, ZP)], g0, g1, [KAMIEN_J, KAMIEN_J, KAMIEN_J, KAMIEN_J, POSADZKA, KAMIEN_J]); obroc(b, q, x)
    for s in (-1, 1): b.pudlo(min(x + s * w, x + s * (w + .4)), max(x + s * w, x + s * (w + .4)), g0, g1, ZP - 4, ZP - 2.4, CYJAN); b.pudlo(x + s * w - .8, x + s * w + .8, g0, g1, ZP, ZP + 1.6, KAMIEN_J, 'z-')
    # galeria boardingowa: kolebka ze szkła na mosiężnych ramach
    n = 12 if detal > 1 else 6; t = np.linspace(0, PI, n + 1); r = 9.0; P = np.stack([np.stack([x - r * np.cos(t), 0 * t + g, ZP + 3 + r * np.sin(t)], 1) for g in (g0, g1 - 40)], 1); b.siec(P, SZYBA if detal > 1 else SZKLO_M, True)
    for g in np.arange(g0 + 12, g1 - 40, 24 if detal > 1 else 72): b.lamana(np.stack([x - (r + .3) * np.cos(t), 0 * t + g, ZP + 3 + (r + .3) * np.sin(t)], 1), 1.5, .8, MOSIADZ, gora=(0, 1, 0))
    b.pudlo(x - 8, x + 8, g0, g1 - 42, ZP + .1, ZP + 1.2, CIEPLE)
    for g in np.arange(g0 + 130, g1, 215.0):                                    # podpora: dwa ramiona łuku i trzon
        b.slup([([(x - 17, g - 13), (x + 17, g - 13), (x + 17, g + 13), (x - 17, g + 13)], ZB), ([(x - 12, g - 9), (x + 12, g - 9), (x + 12, g + 9), (x - 12, g + 9)], ZB + 90), ([(x - 11, g - 8), (x + 11, g - 8), (x + 11, g + 8), (x - 11, g + 8)], ZP - 120)], [KAMIEN, KAMIEN], dol=False, gora=False)
        for s in (-1, 1):
            u = np.linspace(0, 1, 9); y = g + s * 100 * u ** 1.8; z = ZP - 130 + 108 * np.sin(u * PI / 2) ** .9; b.lamana(np.column_stack([0 * u + x, y, z]), 15, 11, KAMIEN_J)
        b.pudlo(x - 12.4, x + 12.4, g - 9.4, g + 9.4, ZP - 126, ZP - 116, MOSIADZ); b.pudlo(x - 1.6, x + 1.6, g - 9.6, g - 8, ZB + 40, ZP - 140, LAMPA, 'g+')
    # głowica: okrągły taras z latarnią
    b.toczenie((x, g1, 0), [(8, ZP - 60), (34, ZP - 14), (36, ZP - 6), (36, ZP), (33, ZP + .2), (0, ZP + .2)], [KAMIEN_J, KAMIEN_J, KAMIEN_J, KAMIEN_J, POSADZKA], 24 if detal > 1 else 12); b.toczenie((x, g1, 0), [(9, ZP), (7, ZP + 46), (12, ZP + 48), (12, ZP + 52), (8, ZP + 53), (8, ZP + 66), (11, ZP + 67), (6, ZP + 76), (1, ZP + 80), (.7, ZP + 110), (0, ZP + 110)], [KAMIEN, KAMIEN_J, KAMIEN_J, KAMIEN_J, CYJAN, KAMIEN_J, GRANAT, GRANAT, MOSIADZ, MOSIADZ], 14)
    for s in (-1, 1): ramie(b, x + s * w, g0 + 250, s, detal); ramie(b, x + s * w, g0 + 520, s, detal); trap(b, x + s * w, g0 + 330, s, detal)


def plac(b, detal=2):
    """Płyta postojowa między budynkiem odpraw a drogą portową: pola pod statkami, droga wózków, szpaler drzew przed arkadą, pawilony bagażu."""
    z = ZB + .6; g0, g1 = G1, 3500.0; p = lambda a, c, e, f, h, m: b.kw([[(a, e, z + h), (c, e, z + h), (c, f, z + h), (a, f, z + h)]], m); nx = 16 if detal > 1 else 8; wx = L / nx; G = np.linspace(2668, g1, 2 * nx - nx // 8 - 1)
    p(-P2, P2, g0, 2606, 0, PLAC_J); p(-P2, P2, 2606, 2668, 0, GRAFIT); p(-P2, P2, 2668, g1, 0, GRAFIT if detal else PLAC)
    for i in range(nx if detal else 0):
        for j in range(len(G) - 1): p(-P2 + i * wx + .7, -P2 + (i + 1) * wx - .7, G[j] + .7, G[j + 1] - .7, .3, PLAC_J if (i * 5 + j * 3 + (i * j) % 4) % 7 < 3 else PLAC)
    if not detal: return
    for g in (2607.5, 2665.5): p(-P2, P2, g, g + 1.1, .3, CYJAN)
    for i in range(24): u = -P2 + (i + .5) * L / 24; p(u - 11, u + 11, 2636, 2637.6, .3, KAMIEN_J)
    for x in (0.0, -P2, P2):                                                    # obrys stanowiska pod statkiem, ucięty na granicy pola
        t = np.linspace(0, 2 * PI, 49); o = np.column_stack([x + 118 * np.sign(np.cos(t)) * np.abs(np.cos(t)) ** .5, 3080 + 330 * np.sign(np.sin(t)) * np.abs(np.sin(t)) ** .7, 0 * t + z + .6])
        for a, c in zip(o[:-1], o[1:]):
            if max(abs(a[0]), abs(c[0])) > P2 + .01: continue
            d = c - a; w = A(-d[1], d[0], 0) / max(np.linalg.norm(d), 1e-6) * 1.6; b.kw([[a - w, c - w, c + w, a + w]], LAMPA)
        if abs(x) < 1:
            for k in range(6): p(x - 1.6, x + 1.6, 2790 + k * 100, 2840 + k * 100, .6, KAMIEN_J)
            for s in (-1, 1): p(x + s * 14 - .5, x + s * 14 + .5, 2700, 3460, .6, CYJAN); [p(x + s * 14 - 5, x + s * 14 + 5, 2820 + k * 130, 2824 + k * 130, .65, MOSIADZ) for k in range(5)]
    if detal < 2: return
    a = L / 8
    for i in range(8):                                                          # drzewa w kwaterach między łukami
        u = -P2 + i * a; e, f = max(-P2, u - 24), min(P2, u + 24); b.pudlo(e, f, 2576, 2592, z, z + 1.6, KAMIEN_J, 'z-'); p(e + .8, f - .8, 2576.8, 2591.2, 1.65, ZIELEN_J)
        for d in (-14, 14):
            if abs(u + d) < P2 - 6: drzewo(b, u + d, 2584, z + 1.6, 21, 'platan' if i % 2 else 'lipa')
        v = u + a / 2; b.wstaw(latarnia(15), [(v - 30, 2600, z), (v + 30, 2600, z)])
    for x in (-236.495, 236.495):                                               # pawilon bagażu przy każdym pirsie i wózki na drodze
        for s in (-1, 1):
            c = x + s * 62; b.pudlo(c - 26, c + 26, 2690, 2716, z, z + 1.0, KAMIEN_J, 'z-'); b.pudlo(c - 24, c + 24, 2692, 2714, z + 1, z + 9, CIEPLE, 'z- z+'); b.pudlo(c - 27, c + 27, 2689, 2717, z + 9, z + 11, GRANAT)
            u = np.arange(-24, 25, 8.0); b.skrzynie(np.column_stack([c + u, 0 * u + 2691.6, 0 * u + z + 1]), (.8, .8, 8), MOSIADZ, 'z- z+'); b.skrzynie(np.column_stack([c + u, 0 * u + 2714.4, 0 * u + z + 1]), (.8, .8, 8), MOSIADZ, 'z- z+')
    r = np.random.default_rng(5)
    for i in range(14):
        x, g = r.uniform(-450, 450), 2622 + 28 * (i % 2)
        for k in range(3 + i % 3): b.pudlo(x + k * 8.4, x + k * 8.4 + 7, g - 2, g + 2, z + 1, z + 4.6, (BIEL, GRANAT, STAL)[(i + (k > 0)) % 3], 'z-', faza=.4)


def obroc(b, q, x):
    """Bufor zbudowany wzdłuż x (przekrój g, z) obrócony tak, żeby biegł wzdłuż g i leżał w x."""
    b.wstaw(q, [(x, 0, 0, PI / 2)])


def ramie(b, x, g, s, detal):
    """Ramię cumownicze: porcelanowy wysięgnik z mosiężnym przegubem i miękką głowicą przy burcie."""
    P = np.array([(x - s * 8, g, ZP), (x - s * 6, g, ZP + 52), (x + s * 30, g, ZP + 74), (x + s * 62, g, ZP + 66)]); b.lamana(P[:2], 11, 13, KAMIEN_J, gora=(0, 1, 0)); b.lamana(P[1:], 9, 11, KAMIEN_J, gora=(0, 1, 0))
    for p in P[1:3]: q = Bufor(); q.toczenie((0, 0, 0), [(8.5, -8), (8.5, 8), (0, 8.4)], MOSIADZ, 14, 'g'); b.wstaw(q, [tuple(p)])
    b.pudlo(min(P[3][0], P[3][0] + s * 5), max(P[3][0], P[3][0] + s * 5), g - 11, g + 11, ZP + 54, ZP + 78, GRAFIT, faza=1.5); b.lamana(P[1:] + A(0, 0, -6.2), 3, .8, CYJAN, gora=(0, 1, 0))


def trap(b, x, g, s, detal):
    """Rękaw do statku: szklany łącznik z numerem stanowiska."""
    b.pudlo(min(x, x + s * 60), max(x, x + s * 60), g - 5, g + 5, ZP + 6, ZP + 7.4, KAMIEN_J); b.pudlo(min(x, x + s * 60), max(x, x + s * 60), g - 4.4, g + 4.4, ZP + 7.4, ZP + 13.4, CIEPLE, 'z- z+'); b.pudlo(min(x, x + s * 61), max(x, x + s * 61), g - 5.4, g + 5.4, ZP + 13.4, ZP + 14.6, GRANAT)
    b.lamana([(x + s * 30, g, ZP + 6), (x, g, ZP - 14)], 3, 3, MOSIADZ, gora=(0, 1, 0))


def molo(detal=2):
    b = Bufor(); odprawy(b, detal); plac(b, detal)
    for x in (-236.495, 236.495): pirs(b, x, detal)
    return b


if __name__ == '__main__':
    for d in (2, 1, 0): print(d, molo(d).trojkaty())
