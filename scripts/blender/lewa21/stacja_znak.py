# ZNAK STACJI (160 m wzdłuż, bok 1700…2300, od pokładu do z +250): lira z dwóch porcelanowych ramion i mosiężnych strun, w niej nazwa stacji literami 120 m
# i ekran odjazdów 420 × 140 m, po obu stronach. Pod strunami maszynownia: naciąg strun, chłodzenie i dyspozytornia wezwań. Widać go z kanału i z 20 km, więc świecą
# ramiona (turkus), litery i korona. Bok 1700…1950 stoi na kei, dalej na pasie serwisowym.
import numpy as np
from klocki import *
from siatka import _norm

G, GORA = 2000.0, 250.0
EKRAN = dict(g0=G - 210, g1=G + 210, z0=-150.0, z1=-10.0)
LITERY_Z, WYS_LITER = 46.0, 120.0


def ramie(n=24):
    """Oś ramienia liry od strony kanału: (odległość od środka, z), od stopy po koronę."""
    w = np.array([(148, -826), (172, -700), (222, -520), (258, -330), (262, -150), (247, 20), (238, 150), (262, 246)], float); u = np.linspace(0, 1, len(w)); t = np.linspace(0, 1, n + 1)
    # krzywa Catmulla-Roma przez węzły: ramię bez załamań
    i = np.clip((t * (len(w) - 1)).astype(int), 0, len(w) - 2); f = (t * (len(w) - 1) - i)[:, None]; e = np.r_[[2 * w[0] - w[1]], w, [2 * w[-1] - w[-2]]]; a, b, c, d = e[i], e[i + 1], e[i + 2], e[i + 3]
    return .5 * (2 * b + (c - a) * f + (2 * a - 5 * b + 4 * c - d) * f ** 2 + (3 * b - a - 3 * c + d) * f ** 3)


def maszynownia(b, detal, zd):
    """Podstawa strun: blok naciągu z żebrami chłodzenia, włazem i mosiężną opaską, ta sama porcelana co ramiona. W bocznym pasie za szkłem dyspozytornia
    wezwań. Z barków wychodzą dwa ramiona jarzma, do którego schodzą struny."""
    o = lambda x, g, f: np.array([(-x + f, G - g), (x - f, G - g), (x, G - g + f), (x, G + g - f), (x - f, G + g), (-x + f, G + g), (-x, G + g - f), (-x, G - g + f)])
    b.slup([(o(64, 88, 14), Z0), (o(64, 88, 14), Z0 + 12), (o(58, 82, 13), Z0 + 18)], [KAMIEN, KAMIEN_J], dol=False)
    b.slup([(o(52, 76, 12), Z0 + 18), (o(50, 73, 12), Z0 + 104)], TECH_C if detal > 1 else KAMIEN_J, dol=False, gora=False)
    b.slup([(o(56, 80, 13), Z0 + 104), (o(56, 80, 13), Z0 + 116), (o(51, 75, 12), Z0 + 118), (o(51, 75, 12), Z0 + 126), (o(55, 79, 13), Z0 + 128), (o(55, 79, 13), Z0 + 136), (o(38, 58, 10), Z0 + 168), (o(38, 58, 10), Z0 + 174)] if detal > 1 else [(o(56, 80, 13), Z0 + 104), (o(55, 79, 13), Z0 + 136), (o(38, 58, 10), Z0 + 170)],
           [KAMIEN_J, KAMIEN_J, STEROWNIA, KAMIEN_J, MOSIADZ, KAMIEN_J, KAMIEN_J] if detal > 1 else [KAMIEN_J, KAMIEN_J])
    if detal > 1:
        # żebra chłodzenia na wszystkich ścianach, między nimi pas żarzących się wymienników
        for e in (-1, 1):
            g = np.r_[np.arange(-66, -17, 8.0), np.arange(20, 67, 8.0)]; b.prety(np.column_stack([0 * g + e * 55, G + g, 0 * g + Z0 + 18]), np.column_stack([0 * g + e * 53, G + g, 0 * g + Z0 + 104]), 3.2, 7.5, KAMIEN_J, gora=(1, 0, 0)); x = np.arange(-40, 41, 8.0); b.prety(np.column_stack([x, 0 * x + G + e * 79, 0 * x + Z0 + 18]), np.column_stack([x, 0 * x + G + e * 76.5, 0 * x + Z0 + 104]), 3.2, 7.5, KAMIEN_J, gora=(0, 1, 0))
            b.pudlo(*sorted((e * 51, e * 60)), G - 15, G + 15, Z0 + 18, Z0 + 66, KAMIEN_J, 'z-', 2); b.pudlo(*sorted((e * 60, e * 61.4)), G - 11, G + 11, Z0 + 18, Z0 + 56, MOSIADZ, 'z-'); F = [(e * 61.7, G - 9, Z0 + 18.5), (e * 61.7, G + 9, Z0 + 18.5), (e * 61.7, G + 9, Z0 + 53), (e * 61.7, G - 9, Z0 + 53)]; b.kw([F[:: e]], ROLETA)
            for z in (28, 37, 46): b.pudlo(*sorted((e * 61.7, e * 62.5)), G - 9, G + 9, Z0 + z, Z0 + z + 1.6, MOSIADZ_C)
            b.pudlo(*sorted((e * 60, e * 66)), G - 13, G + 13, Z0 + 60, Z0 + 62.5, MOSIADZ); b.kw([[(e * 60.6, G - 11, Z0 + 59.8), (e * 65, G - 11, Z0 + 59.8), (e * 65, G + 11, Z0 + 59.8), (e * 60.6, G + 11, Z0 + 59.8)][:: -e]], LAMPA)      # właz pod daszkiem z lampą
        b.slup([(o(56.4, 80.4, 13), Z0 + 107), (o(56.4, 80.4, 13), Z0 + 112)], TURKUS_L, dol=False, gora=False)
    # jarzmo: dwa ramiona i belka, w której siedzą struny
    b.prety(A((0, G - 40, Z0 + 166), (0, G + 40, Z0 + 166)), A((0, G - 62, zd - 6), (0, G + 62, zd - 6)), 24, 18, KAMIEN_J, gora=(1, 0, 0)); b.pudlo(-14, 14, G - 88, G + 88, zd - 14, zd + 2, KAMIEN_J, faza=3)
    if detal > 1: b.pudlo(-15.2, 15.2, G - 84, G + 84, zd - 9, zd - 5, MOSIADZ); b.pudlo(-9, 9, G - 80, G + 80, zd + 2, zd + 6, MOSIADZ_C, 'z-', 1)


def znak(detal=2, odmiana=0):
    if detal == 0:
        import daleko; return daleko.znak()
    b = Bufor(); n = 24 if detal > 1 else 10; p = ramie(n); t = np.clip((p[:, 1] - Z0) / (GORA - Z0), 0, 1)[:, None]; o = np.ones_like(t); d = _norm(np.gradient(p, axis=0)); q = np.column_stack([d[:, 1], -d[:, 0]])      # normalna na zewnątrz liry
    gx = 57 * (1 - t) ** 1.6 + 21; gg = 34 * (1 - t) ** 1.2 + 13; V = A(1, 0, 0); f = lambda *a: np.stack([np.hstack([v * o, u * o]) for v, u in a], 1)
    for s in (-1, 1):
        C = np.column_stack([0 * p[:, 0], G + s * p[:, 0], p[:, 1]]); U = np.column_stack([0 * q[:, 0], s * q[:, 0], q[:, 1]])
        if detal > 1: powloka(b, C, U, V, f((-gx * .72, -gg), (-gx, -gg * .45), (-gx, gg * .45), (-gx * .62, gg), (-4, gg), (-4, gg + 4), (4, gg + 4), (4, gg), (gx * .62, gg), (gx, gg * .45), (gx, -gg * .45), (gx * .72, -gg)), [KAMIEN_J, KAMIEN_J, KAMIEN_J, KAMIEN_J, MOSIADZ, TURKUS_L, MOSIADZ, KAMIEN_J, KAMIEN_J, KAMIEN_J, KAMIEN_J, KAMIEN_J], 'wzdluz', czapki=True)
        else: powloka(b, C, U, V, f((-gx * .72, -gg), (-gx, 0), (-gx * .62, gg), (-5, gg + 1.5), (5, gg + 1.5), (gx * .62, gg), (gx, 0), (gx * .72, -gg)), [KAMIEN_J, KAMIEN_J, KAMIEN_J, TURKUS_L, KAMIEN_J, KAMIEN_J, KAMIEN_J, KAMIEN_J], 'wzdluz', czapki=True)
        for e in (-1, 1): powloka(b, C[1:], U[1:], V, f((e * (gx + .4), -4.5), (e * (gx + 2.6), -4.5), (e * (gx + 2.6), 4.5), (e * (gx + .4), 4.5))[1:], [KAMIEN_J, TURKUS_L, KAMIEN_J, KAMIEN_J], 'wzdluz')      # turkusowa linia na obu licach ramienia
        zb = -702.0 if s < 0 else Z0; go = np.interp(zb + 30, p[:, 1], p[:, 0]); r = lambda k, z: (np.array(oblo(78 * k, 56 * k, 16, 3 if detal > 1 else 1)) + A(0, G + s * go), z)      # stopa: od strony kanału stoi na półce kei (−702)
        if s < 0: b.slup([r(1.02, Z0), r(1.02, zb)], KAMIEN, dol=False, gora=False)
        b.slup([r(1.02, zb), r(1.02, zb + 14), r(.96, zb + 20)], [KAMIEN, KAMIEN_J], dol=False); b.slup([r(.94, zb + 20), r(.90, zb + 66), r(.80, zb + 84), r(.70, zb + 88)], [MOSIADZ, MOSIADZ_C, MOSIADZ], dol=False)
        if detal > 1:
            for e in (-1, 1): [b.pudlo(min(e * 74, e * 80), max(e * 74, e * 80), G + s * go + u - 7, G + s * go + u + 7, zb + 20, zb + 25, LAMPA, 'z-') for u in (-24, 24)]
            for i in range(7, n, 4):                                           # opaski ramion
                k = A((-gx[i, 0] * .72, -gg[i, 0]), (-gx[i, 0], -gg[i, 0] * .45), (-gx[i, 0], gg[i, 0] * .45), (-gx[i, 0] * .62, gg[i, 0]), (gx[i, 0] * .62, gg[i, 0]), (gx[i, 0], gg[i, 0] * .45), (gx[i, 0], -gg[i, 0] * .45), (gx[i, 0] * .72, -gg[i, 0])) * 1.03; q_ = C[i] + k[:, :1] * V + k[:, 1:] * U[i]; b.lamana(q_, 3.2, 1.8, MOSIADZ, gora=_norm(q_ - C[i]), zamknij=True)
    # poprzeczka górna z nazwą i korona: nazwa między dwiema mosiężnymi listwami na granatowym polu
    z0, z1 = LITERY_Z - 24, LITERY_Z + WYS_LITER + 24; b.pudlo(-15, 15, G - 226, G + 226, z0, z1, GRANAT, faza=4)
    for z, h in ((z0 - 9, 11), (z1 - 2, 13)): b.pudlo(-23, 23, G - 240, G + 240, z, z + h, KAMIEN_J, faza=3); [b.pudlo(min(e * 23, e * 25), max(e * 23, e * 25), G - 236, G + 236, z + 3, z + h - 3, MOSIADZ) for e in (-1, 1)] if detal > 1 else None
    for e in (-1, 1): napis(b, 'PORT', e * 15.2, G, LITERY_Z, WYS_LITER, e, 7, LITERY, MOSIADZ, n=12 if detal > 1 else 6)
    # ekran odjazdów w kamiennej ramie
    E = EKRAN; b.pudlo(-13, 13, E['g0'] - 16, E['g1'] + 16, E['z0'] - 14, E['z1'] + 14, KAMIEN_J, faza=5)
    for e in (-1, 1):
        spoczynek(b, e * 13.2, E['g0'], E['g1'], E['z0'], E['z1'], e, 1, 4 if detal > 1 else 3); [b.pudlo(min(e * 13, e * 17.5), max(e * 13, e * 17.5), E['g0'] - 6, E['g1'] + 6, z, z + 5, MOSIADZ) for z in (E['z0'] - 6, E['z1'] + 1)]
        if detal > 1: ekran(b, e * 16.4, E['g0'], E['g1'], E['z0'], E['z1'], e)
    if detal > 1:
        for s in (-1, 1):                                                      # mosiężne trzpienie między ramą a ramionami, listwy światła nad i pod nazwą
            for z in (E['z0'] + 24, E['z1'] - 24, LITERY_Z + 12, LITERY_Z + WYS_LITER - 12): g0 = G + s * (224 if z < 20 else 224); b.prety(A(0, g0, z), A(0, G + s * (np.interp(z, p[:, 1], p[:, 0]) - 8), z), 9, 9, MOSIADZ); b.toczenie((0, G + s * 232, z), [(8, -7), (8, 7)], MOSIADZ_C, 8, 'g')
            for e in (-1, 1): b.pudlo(min(e * 13, e * 19), max(e * 13, e * 19), G + s * 219 - 4, G + s * 219 + 4, E['z0'] - 8, E['z1'] + 8, KAMIEN_J, faza=1.5); b.kw([[(e * 19.2, G + s * 219 - 1.5, E['z0']), (e * 19.2, G + s * 219 + 1.5, E['z0']), (e * 19.2, G + s * 219 + 1.5, E['z1']), (e * 19.2, G + s * 219 - 1.5, E['z1'])][:: e]], TURKUS_L)
        for e in (-1, 1): [b.kw([[(e * 23.6, G - 214, z), (e * 23.6, G + 214, z), (e * 23.6, G + 214, z + 3), (e * 23.6, G - 214, z + 3)][:: e]], LAMPA) for z in (z0 - 4, z1 + 3)]
        for u in np.linspace(-200, 200, 9): b.toczenie((0, G + u, z1 + 11), [(4, 0), (4, 4), (1.2, 14)], [MOSIADZ, KAMIEN_J], 6, gladko=False)
    # struny: od poprzeczki pod ekranem do kołnierza rotundy; ściągają ramiona liry
    m = 13 if detal > 1 else 7; u = np.linspace(-1, 1, m); g0, g1 = G + u * 196, G + u * 74; zg, zd = E['z0'] - 14, -604.0
    b.prety(np.column_stack([0 * u, g1, 0 * u + zd]), np.column_stack([0 * u, g0, 0 * u + zg]), 3.4 if detal > 1 else 5, 3.4 if detal > 1 else 5, MOSIADZ, gora=(1, 0, 0))
    if detal > 1:
        for h in (.33, .66): i = np.linspace(-1, 1, 9); b.lamana(np.column_stack([0 * i, G + i * (74 + 122 * h), zd + (zg - zd) * h - 16 * (1 - i ** 2)]), 7, 5, KAMIEN_J, gora=(1, 0, 0))      # rozpory strun
    maszynownia(b, detal, zd)
    # korony ramion: mosiężne końcówki z lampą
    for s in (-1, 1): g = G + s * p[-1, 0]; b.toczenie((0, g, GORA - 26), [(26, 0), (28, 6), (20, 12), (12, 14)], [MOSIADZ, MOSIADZ, KAMIEN_J], 10 if detal > 1 else 6, gladko=False); b.toczenie((0, g, GORA - 13), [(9, 0), (9, 8), (2, 13)], TURKUS_L, 8 if detal > 1 else 5)
    return b
