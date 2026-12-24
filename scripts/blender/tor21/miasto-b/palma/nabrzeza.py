# PALMA · falochron (promenada na wodzie wzdłuż czterech wysp, zaokrąglone końce z latarnią) i akwedukt ze wzgórz na szczyt.
import math
import numpy as np
from siatka import *
import ksztalt as K
from ksztalt import U
from lico import Prosta, loft, zamknij, _pudla
from grunt import drzewa

ODST, DL, KAT_K = 28.0, 120.0, math.radians(112)     # promenada leży tyle za linią brzegu; moduł; o ile zawija się koniec
def _pol(k, a, b): return U.SZER_FALOCHRONU * (.70 + .30 * np.sin(np.pi * np.clip((k - a) / (b - a), 0, 1)))
R_K = float(_pol(-119, -121, -71)) + ODST


def falochron(m, poziom, odmiana=0, latarnia=0, drzew=True):
    """Moduł promenady: ku morzu falochron z głazów i gięty mur ze światłem, ku wyspie stopnie do wody. z = 0 na lustrze laguny, o rośnie ku morzu."""
    b = Siatka(); g = los(81, odmiana, latarnia + 1); p = m.dl / 2 + .5; kret = abs(float(np.arccos(np.clip(m.n(np.float64(-p)) @ m.n(np.float64(p)), -1, 1)))); n = (max(8, math.ceil(kret / .12)), max(2, math.ceil(kret / .3)), max(1, math.ceil(kret / .55)))[poziom]; x = np.linspace(-p, p, n + 1)
    if poziom == 0: pr = [(23, -4, SKALA), (15, 1.2, SKALA), (9.2, 4.0, BIEL, True), (8.2, 6.6, BIEL, True), (8.6, 7.6, CIEPLE), (8.75, 8.3, BIEL), (8.6, 8.9, BIEL), (7.4, 8.9, BIEL), (7.2, 5.5, KREM), (3.6, 5.5, DREWNO), (-3.6, 5.5, KREM), (-7, 5.5, CIEPLE2), (-7, 4.9, PIASKOWIEC), (-7, 3.4, PIASKOWIEC), (-9.4, 3.4, PIASKOWIEC), (-9.4, 1.8, PIASKOWIEC), (-11.8, 1.8, PIASKOWIEC), (-11.8, -4, None)]
    elif poziom == 1: pr = [(23, -4, SKALA), (9, 4.4, BIEL), (8.4, 7.0, CIEPLE), (8.6, 8.9, BIEL), (7.2, 8.9, KREM), (3.6, 5.5, DREWNO), (-3.6, 5.5, KREM), (-7, 5.5, PIASKOWIEC), (-11.8, 1.0, PIASKOWIEC), (-13, -4, None)]
    else: pr = [(20, -3, SKALA), (8.6, 6.4, CIEPLE), (8.6, 8.9, BIEL), (-7, 5.5, PIASKOWIEC), (-12, -3, None)]
    loft(b, m, x, pr)
    if poziom < 2:
        for e, z in ((-p, -1), (p, 1)):
            nn = m.n(np.float64(e)); t = np.array([-nn[1], nn[0], 0]) * z; b.wielokat([(*m(np.float64(e), np.float64(o)), h) for o, h in ((15, -3), (9, 4), (7.2, 5.5), (-7, 5.5), (-12, 1.8), (-12, -3))], KAMIEN, t); b.wielokat([(*m(np.float64(e), np.float64(o)), h) for o, h in ((9, 4), (8.4, 8.9), (7.2, 8.9), (7.2, 5.5))], BIEL, t)
    D = None
    if poziom == 0:
        k = round(2 * p / 3.0); q = np.linspace(-p + 1.5, p - 1.5, k) + g.uniform(-1, 1, k); o = g.uniform(11, 21, k); s = g.uniform(2.2, 4.6, k)            # głazy: spłaszczone ośmiościany
        P = np.column_stack([m(q, o), 4.3 - (o - 9) * .55]); f = np.linspace(0, 2 * math.pi, 7)[:-1] + g.uniform(0, 1, k)[:, None]; f = np.sort(f + g.uniform(-.28, .28, (k, 6)), 1)           # nieregularne głazy: dół, pas, ścięty wierzch
        def pas_(r, z): v = r * g.uniform(.78, 1.2, (k, 6)) * s[:, None]; return P[:, None] + np.stack([np.cos(f) * v, np.sin(f) * v * .85, z * s[:, None] * g.uniform(.8, 1.2, (k, 6))], -1)
        A, B, C = pas_(.85, -.7), pas_(1.0, .15), pas_(.58, .62); ton = np.asarray(SKALA) * np.column_stack([np.repeat(g.uniform(.72, 1.18, k)[:, None], 3, 1), np.ones(k)])
        for c in range(6):
            e = (c + 1) % 6; r_ = (B[:, c] + B[:, e]) / 2 - P; b.czworokaty(np.stack([A[:, c], A[:, e], B[:, e], B[:, c]], 1), ton, r_); b.czworokaty(np.stack([B[:, c], B[:, e], C[:, e], C[:, c]], 1), ton, r_ + (0, 0, 1.2))
        for c in range(1, 5): b.trojkaty(np.stack([C[:, 0], C[:, c], C[:, c + 1]], 1), ton, (0, 0, 1))
        q = np.arange(-p + 10, p - 5, 20.0)                                    # latarnie, ławki, donice
        for a in q: c = m(np.float64(a), np.float64(5.6)); b.toczona((*c, 5.5), [(.22, 0, MOSIADZ), (.16, 6, None)], 4); b.toczona((*c, 11.3), [(.05, 0, CIEPLE), (.8, .5, CIEPLE), (.05, 1.1, None)], 6)
        _pudla(b, m, q + 6, 6.2, 5.5, (5, 1.2, .8), DREWNO); _pudla(b, m, q - 7, -5.4, 5.5, (4.4, 1.6, .9), BIEL)
        for a in q - 7: zywoplot(b, np.column_stack([m(np.array([a - 2, a, a + 2]), -5.4), np.full(3, 6.3)]), 1.3, 1.2, ZIELEN, int(a) % 71)
        D = drzewa(np.column_stack([m(q - 7, -5.4), np.full(len(q), 6.2)]), 10, dict(palma=5, daktylowiec=2), g) if drzew else None
        if not latarnia:
            c = 0.0; W = np.array([-7, -14, -24, -36, -46.0]); h = np.array([5.5, 5.5, 5.0, 4.4, 3.8])                      # pomost na plażę wyspy
            for e in (-1, 1):
                E = np.column_stack([m(c + e * 2.6, W), h]); b.pasmo(E, E - (0, 0, 1.2), BIEL, (e, 0, 0))
            b.pasmo(np.column_stack([m(c - 2.6, W), h]), np.column_stack([m(c + 2.6, W), h]), DREWNO, (0, 0, 1)); b.pudla(np.column_stack([m(np.array([c, c]), np.array([-20., -32.])), [-4., -4.]]), (3.4, 1.2, 8.4), BIEL, bez='dg')
            if odmiana:                                                        # żagiel cienia i pokład widokowy nad głazami
                a = -34.0; Q = np.array([(-10, 7, 4.5), (10, 7, 5.5), (12, -6, 3.6), (-12, -6, 6.4)]); r = np.array([[*m(np.float64(a + i), np.float64(j)), 5.5 + z] for i, j, z in Q]); s = r.mean(0) - (0, 0, 1.0)
                for i in range(4): b.trojkaty([[r[i], r[(i + 1) % 4], s]], TKANINY[0], (0, 0, 1)); b.trojkaty([[r[i], r[(i + 1) % 4], s]], TKANINY[3], (0, 0, -1)); b.rura([(*r[i][:2], 5.0), r[i]], .25, MOSIADZ, 4)
                f = np.linspace(-math.pi / 2, math.pi / 2, 11); O = np.column_stack([m(30 + 13 * np.sin(f), 8 + 17 * np.cos(f)), np.full(11, 5.6)]); C = np.array([*m(np.float64(30), np.float64(8)), 5.6]); b.trojkaty([[C, O[i], O[i + 1]] for i in range(10)], DREWNO, (0, 0, 1)); no = np.column_stack([np.sin(f), -np.cos(f), 0 * f]); b.pasmo(O + (0, 0, 1.1), O - (0, 0, .4), BIEL, no); b.pasmo(O - (0, 0, .4), O - (0, 0, .9), CIEPLE, no); b.pasmo(O - (0, 0, .9), O - (0, 0, 6), SKALA, no); b.pasmo(O + (0, 0, 1.1), O, BIEL, -no)
            else:                                                              # dwie motorówki przy stopniach
                for a in (-26.0, 34.0): c = m(np.float64(a), np.float64(-15.5)); b.pudla([[*c, -.4]], (9, 2.6, 1.7), BIEL, wierzch=DREWNO); b.pudla([[c[0] - 1, c[1], 1.3]], (3, 2, 1.1), OKNA, wierzch=BIEL)
    if latarnia:                                                             # latarnia na końcu wyspy: tarcza, gięty trzon z jednej linii, płatek z lampą
        e = latarnia * (p - 13); c = np.array([*m(np.float64(e), np.float64(1.0)), 0]); nk = (20, 10, 5)[poziom]; b.toczona(c, [(19, -4, SKALA), (15, 5.6, BIEL), (14, 6.4, KREM), (.01, 6.4, None)], nk)
        b.toczona(c, [(7.0, 6.4, JASNY), (4.6, 18, JASNY), (3.5, 34, JASNY), (3.6, 44, JASNY), (6.4, 48, BIEL), (6.4, 49.2, CIEPLE), (3.2, 49.2, CIEPLE), (3.2, 55, BIEL), (6.0, 55.6, BIEL), (4.2, 58, MOSIADZ), (.01, 66, None)][:: 1 if poziom < 2 else 2], nk)
        if poziom == 0:
            for v in range(9): a = v * .7; b.pudla([[*(c[:2] + np.array([math.cos(a), math.sin(a)]) * (5.6 - v * .27)), 9 + v * 3.7]], (1.2, 1.2, 1.8), CIEPLE, a, bez='d')
    return b, D


def wyspy():
    """→ [(id, x, g, h, obrót, mnożnik długości, ziarno)]."""
    M = []
    for a, b in U.WYSPY_FALOCHRONU:
        k = np.radians(np.linspace(a + 2, b - 2, 600)); r = U.R_FALOCHRONU + _pol(np.degrees(k), a, b) + ODST; P = K.xy(np.stack([r * np.cos(k), r * np.sin(k)], 1)); d = np.concatenate([[0], np.linalg.norm(np.diff(P, axis=0), axis=1).cumsum()]); n = round(d[-1] / DL)
        for j in range(n):
            q = np.interp([d[-1] * (j + e) / n for e in (0, .5, 1)], d, np.arange(600)); A, S, B = (np.array([np.interp(v, np.arange(600), P[:, i]) for i in (0, 1)]) for v in q); t = K.jedn(B - A); no = np.array([-t[1], t[0]]); no = no if no @ (S - U.PALMA) > 0 else -no; M.append((f'falochron_{"ab"[j % 2]}', *((A + B) / 2 + S) / 2, U.H_WODY, float(K.obrot(no)), float(np.linalg.norm(B - A)) / DL, j))
        for e, zn in ((a + 2, 1), (b - 2, -1)): f = math.radians(e); s = K.xy((U.R_FALOCHRONU * math.cos(f), U.R_FALOCHRONU * math.sin(f))); f2 = f - zn * KAT_K / 2; n2 = K.kier(np.array([math.cos(f2), math.sin(f2)])); M.append((f'falochron_koniec_{"l" if zn > 0 else "p"}', *(s + n2 * R_K), U.H_WODY, float(K.obrot(n2)), 1.0, 0))
    return M


def akwedukt(poziom):
    """Od szczytu palmy w stok: +X wzdłuż osi miasta, zero nad krawędzią wyspy, z = 0 na posadzce koryta."""
    ua, ub, hh, sl, gr = K.akwedukt(); b = Siatka(); L = ub - ua; n = (40, 12, 3)[poziom]; x = np.linspace(0, L, n + 1); m = Prosta(1.0, 0.0)
    pr = [(27, 5.6, JASNY), (28.5, 1.0, JASNY), (31, -7.0, CIEPLE2), (31, -9.6, JASNY), (24, -15, SPOD), (0, -18, None)]
    if poziom == 2: pr = [(27, 5.6, JASNY), (31, -7, CIEPLE2), (31, -10, SPOD), (0, -18, None)]
    for zn in (-1, 1):
        for (o, z, c), (o1, z1, _) in zip(pr, pr[1:]): b.pasmo(np.column_stack([x, 0 * x - zn * o, 0 * x + z]), np.column_stack([x, 0 * x - zn * o1, 0 * x + z1]), c, jedn(np.array([0, -zn * abs(z1 - z), -abs(o - o1) if z < -8 else abs(o - o1)])))
        for (o, z), (o1, z1), c, no in (((27, 5.6), (22.5, 5.6), KREM, (0, 0, 1)), ((22.5, 5.6), (22.5, 2.5), CIEPLE2 if poziom < 2 else BIEL, (0, zn, 0))): b.pasmo(np.column_stack([x, 0 * x - zn * o, 0 * x + z]), np.column_stack([x, 0 * x - zn * o1, 0 * x + z1]), c, no)
        if poziom == 0: b.pasmo(np.column_stack([x, 0 * x - zn * 26.6, 0 * x + 5.6]), np.column_stack([x, 0 * x - zn * 26.6, 0 * x + 6.8]), BIEL, (0, -zn, 0)); b.pasmo(np.column_stack([x, 0 * x - zn * 26.6, 0 * x + 6.8]), np.column_stack([x, 0 * x - zn * 26.2, 0 * x + 6.8]), MOSIADZ, (0, 0, 1)); b.pasmo(np.column_stack([x, 0 * x - zn * 26.2, 0 * x + 5.6]), np.column_stack([x, 0 * x - zn * 26.2, 0 * x + 6.8]), BIEL, (0, zn, 0))
    b.pasmo(np.column_stack([x, 0 * x - 22.5, 0 * x + 2.5]), np.column_stack([x, 0 * x + 22.5, 0 * x + 2.5]), WODA, (0, 0, 1))
    for e, zn in ((0, -1), (L, 1)): b.wielokat([(e, y, z) for y, z in ((-27, 2.4), (-31, -7), (-31, -9.6), (-24, -15), (0, -18), (24, -15), (31, -9.6), (31, -7), (27, 2.4))], JASNY, (zn, 0, 0))
    xs = sl - ua; prz = xs[1] - xs[0]; nf = (28, 12, 6)[poziom]; nr = (8, 5, 3)[poziom]
    for zn in (-1, 1):
        for a, c in zip(xs, xs[1:]):                                          # łuk z jednej rury i słupki do pomostu
            f = np.linspace(0, math.pi, nf + 1); r = prz / 2; H = prz * .40; X = (a + c) / 2 - r * np.cos(f); S = np.column_stack([X, 0 * X + zn * (19 + 4 * (1 - np.sin(f))), -20.5 - H + H * np.sin(f)]); gr_ = np.interp(X, xs, gr - hh); ok = S[:, 2] > gr_ - 14
            if ok.sum() < 3: continue
            i = np.nonzero(ok)[0]; S = S[i[0]:i[-1] + 1]; b.rura(S, 2.4 + 2.2 * np.abs(np.cos(f[i[0]:i[-1] + 1])), JASNY, nr)
            if poziom == 0: b.rura(S + (0, zn * 2.6, .4), .55, CIEPLE, 4)
            if poziom < 2:
                for v in np.linspace(a, c, 12 if poziom == 0 else 6)[1:-1]:
                    zz = np.interp(v, S[:, 0], S[:, 2], np.nan, np.nan); yy = np.interp(v, S[:, 0], S[:, 1])
                    if np.isfinite(zz) and zz < -26: b.rura([(v, yy, zz), (v, zn * 21, -14.5)], 1.1, JASNY, 6 if poziom == 0 else 3)
        for q, h0 in zip(xs[1:-1], gr[1:-1]):                                  # słupy: dwa ramiona schodzą w jeden pień
            zt = -20.5 - prz * .40; h0 = h0 - hh - 8
            if zt - h0 < 6: continue
            t = np.linspace(0, 1, (12, 6, 3)[poziom]); w = 1 - (1 - t) ** 2.2; b.rura(np.column_stack([q + 0 * t, zn * (9 + 14 * t ** 2.2), h0 + (zt + 3 - h0) * t]), 9.0 - 4.2 * w, JASNY, (12, 6, 4)[poziom])
    for q, h0 in zip(xs[1:-1], gr[1:-1]):
        zt = -20.5 - prz * .40; h0 = h0 - hh
        if zt - h0 < 6: continue
        b.toczona((q, 0, h0), [(30, -8, PIASKOWIEC), (26, 2.5, BIEL), (24.5, 3.4, KREM), (.01, 5.0, None)], (24, 12, 6)[poziom], 1.0, .95)
        if poziom < 2:
            for z in np.arange(h0 + 90, zt - 20, 95.0): y = 9 + 14 * ((z - h0) / (zt - h0)) ** 2.2; b.rura([(q, -y, z), (q, 0, z + 5), (q, y, z)], 2.6, JASNY, 6 if poziom == 0 else 4)
    return b, K.xy((ua, 0)), hh


def zestaw():
    p = Prosta(DL, 1 / (U.R_FALOCHRONU + 110 + ODST)); w = {}
    for j in (0, 1): w[f'falochron_{"ab"[j]}'] = [falochron(p, k, j) for k in range(3)]
    q = Prosta(R_K * KAT_K, 1 / R_K)
    for z, zn in (('l', -1), ('p', 1)): w[f'falochron_koniec_{z}'] = [falochron(q, k, 1, zn) for k in range(3)]
    return w


if __name__ == '__main__':
    for n, s in zestaw().items(): print(n, [q[0].ile for q in s])
    print('akwedukt', [akwedukt(k)[0].ile for k in range(3)], len(wyspy()), sorted(set(round(m[5], 2) for m in wyspy())))
