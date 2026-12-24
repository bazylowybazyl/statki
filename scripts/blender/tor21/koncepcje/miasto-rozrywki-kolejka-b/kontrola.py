# KONTROLA: skrajnia wielkiej kolejki i kolejek parku wobec budowli, gruntu, Red, tras statków, pasa gracza i wolnego szybu.   python kontrola.py
import math
import sys
from pathlib import Path
import numpy as np
TU = Path(__file__).resolve().parent; sys.dont_write_bytecode = True; sys.path[:0] = [str(TU), str(TU.parent / 'miasto-rozrywki')]
import uklad as U                                                            # noqa: E402
import miasto_numpy as M                                                     # noqa: E402
import golfsztrom as F                                                       # noqa: E402


def w_szybie(P): return (U.zapad_q(P[:, 0], P[:, 1]) < .47) & (P[:, 1] > -1060) & (P[:, 2] > -1900) & (P[:, 2] < -300)
def reda(P): return min(float((np.sqrt(((P[:, 0] - c[0]) / a) ** 2 + ((P[:, 1] - c[1]) / b) ** 2).min() - 1) * min(a, b)) for c, a, b in U.REDY)


# Trasy statków z kontraktu i z bryły: (nazwa, punkty x, g, h, pół szerokości, pół wysokości)
def trasy():
    px, pg = U.PRZYSTAN; mx, mg = 3350., 160.; W = []
    for n, A, C, lu in (('prom Przystań–Manta', (px, pg, 120), (mx + 500, mg - 200, 140), 210), ('prom Perła–pień', (*U.PERLA, 160), (*U.osiowo(-2700, 0), 180), 420), ('prom Przystań–Grot i Fok', (px, pg, 170), (*U.osiowo(2300, 0), 900), 260), ('prom Przystań–Marina', (px + 300, pg - 500, 220), (22250, 500, 140), 520)):
        t = np.linspace(0, 1, 400)[:, None]; A, C = np.array(A, float), np.array(C, float); Q = A + (C - A) * t; Q[:, 2] += (4 * t * (1 - t) * lu)[:, 0]; W.append((n, Q, 45, 40))
    L = np.array([(3350, 660, 125), (3300, 950, 125), (3420, 1250, 150), (5200, 2600, 380), (6100, 3350, 120)], float); d = np.concatenate([[0], np.linalg.norm(np.diff(L, axis=0), axis=1).cumsum()]); q = np.linspace(0, d[-1], 400); W.append(('prom Manta–Perła (pod spadkiem)', np.stack([np.interp(q, d, L[:, i]) for i in range(3)], 1), 45, 40))      # nad wyspą trzyma h 125, wznosi się dopiero za torem
    def lam(L, h, n=400): L = np.array(L, float); d = np.concatenate([[0], np.linalg.norm(np.diff(L, axis=0), axis=1).cumsum()]); q = np.linspace(0, d[-1], n); return np.column_stack([np.interp(q, d, L[:, 0]), np.interp(q, d, L[:, 1]), np.full(n, h)])
    W += [('jachty marina–palma', lam([(21800, 2600), (19900, 3000), (16900, 2100), (14600, 2500), (13300, 3300)], 265.), 90, 125), ('jachty marina–Reda', lam([(23200, 2600), (26000, 2500), (28400, 3400)], 265.), 90, 125), ('jachty kanał–marina', lam([(14200, -1300), (20000, -1000), (21700, 300), (21800, 700)], 265.), 90, 125)]
    return W


def raport(P, T, Up, R, W, nazwa, s=None, pomin=(), zapas=12.0, tunel=None):
    zly = 0; bylo = {}
    for i, n, ile, od in M.kolizje(P, T, Up, R, W['skrajnia_bok'], W['skrajnia_dol'], W['skrajnia_gora'], zapas, pomin):
        if tunel is not None and tunel[i]: continue
        bylo.setdefault(n, []).append((i, od))
    for n, L in bylo.items():
        k = np.array([q[0] for q in L]); od = np.array([q[1] for q in L])
        for g in np.split(np.arange(len(k)), np.nonzero(np.diff(k) > 12)[0] + 1): j = g[np.argmin(od[g])]; p = P[k[j]]; print(f'  {nazwa}: {n:28} prześwit {od[j]:6.0f} m przy x {p[0]:.0f} g {p[1]:.0f} h {p[2]:.0f}' + (f' (s {s[k[j]] / 1000:.2f} km)' if s is not None else '')); zly += od[j] < 0
    for n, Q, sz, wy in trasy():
        d = np.linalg.norm(Q[:, None, :2] - P[None, ::2, :2], axis=2); dz = np.abs(Q[:, None, 2] - P[None, ::2, 2] + 10); m = (d < sz + 25) & (dz < wy + 28)
        if tunel is not None: m &= ~tunel[None, ::2]
        if m.any(): i, j = np.nonzero(m); p = P[::2][j[len(j) // 2]]; print(f'  {nazwa}: TRASA {n} za blisko przy x {p[0]:.0f} g {p[1]:.0f} h {p[2]:.0f} (statek h {Q[i[len(i) // 2], 2]:.0f})'); zly += 1
    m = P[:, 1] < -1060 + 40; print(f'  {nazwa}: pas gracza', 'NARUSZONY' if m.any() else f'wolny (najbliżej kanału g = {P[:, 1].min():.0f})', '| szyb Zapadliska', 'NARUSZONY' if w_szybie(P).any() else 'wolny', f'| Redy: {reda(P):.0f} m zapasu'); return zly


def park():
    """Kolejki parku wobec miasta, tras i Golfsztromu; atrakcje wobec siebie (punkty brył co 6 m)."""
    M.atrapy(); import bryly_parku as BP, bryly_kolejki as BK, park as K, szybki as S
    skr = lambda k: dict(skrajnia_bok=16 * k, skrajnia_dol=-38 * k, skrajnia_gora=14 * k); zly = 0
    for n, T in (('Fiszbin', K.fiszbin()), ('Płaszczka', K.plaszczka())): i = np.arange(0, len(T.P), 3); zly += raport(T.P[i], T.T[i], T.U[i], T.R[i], skr(.42), n, T.s[i], zapas=4)
    MA = K.marlin(); i = slice(None, None, 8); zly += raport(MA['P'][i], MA['T'][i], MA['U'][i], MA['R'][i], skr(.5), 'Marlin', MA['s'][i], zapas=4); L = K.LILIOWIEC
    for n, x, g, r, h0, h1 in (('Liliowiec', L['x'], L['g'], L['korona'] + 24, 700, 960), ('Ukwiał', K.UKWIAL['x'], K.UKWIAL['g'], 190, 140, 340), ('Kołyska', K.KOLYSKA['x'], K.KOLYSKA['g'], 245, 60, 320), ('Bystrze', *K.PLATY['bystrze'][:2], 180, 20, 400)):
        for m, Q, sz, wy in trasy():
            w = (np.hypot(Q[:, 0] - x, Q[:, 1] - g) < r + sz) & (Q[:, 2] > h0 - wy) & (Q[:, 2] < h1 + wy)
            if w.any(): zly += 1; print(f'  {n}: TRASA {m} przecina atrakcję')
    # wzajemnie: skrajnia każdej kolejki wobec brył pozostałych
    B = {n: M.chmura(S.trojkaty(b)[0], 6.0)[0] for n, b in BP.wszystko() if 'składy' not in n and 'plac' not in n}; W = [(n, T.P[::3], T.T[::3], T.U[::3], T.R[::3], .42) for n, T in (('Fiszbin', K.fiszbin()), ('Płaszczka', K.plaszczka()))] + [('Marlin', MA['P'][i], MA['T'][i], MA['U'][i], MA['R'][i], .5)]; T = F.tor(); q = np.nonzero((T.P[:, 0] > 15500) & (T.P[:, 0] < 20600) & (T.P[:, 1] < 3000) & (T.P[:, 2] > 20))[0][::2]; W.append(('Golfsztrom', T.P[q], T.T[q], T.U[q], T.R[q], 1.0))
    for n, P, t, u, r, k in W:
        for m, p in B.items():
            if n in m: continue
            si = M.Siec(p); naj = 1e9; gdz = None
            for j in range(0, len(P), 2):
                e = si.blisko(P[j], 60)
                if len(e): d = p[e] - P[j]; od = np.maximum(np.maximum(np.abs(d @ r[j]) - 16 * k, np.maximum(-38 * k - d @ u[j], d @ u[j] - 14 * k)), np.abs(d @ t[j]) - 8); f = od.min(); (naj, gdz) = (f, P[j]) if f < naj else (naj, gdz)
            if naj < 10: print(f'  {n} ↔ {m}: prześwit {naj:.0f} m przy {gdz.round()}'); zly += naj < 0
    return zly


def podpory():
    """Kolumny, maszty i stopy wobec Red, pasa gracza, wolnego szybu, tras i budowli."""
    M.atrapy(); import bryly_kolejki as BK, szybki as S
    zly = 0; K = M.klocki(); si = M.Siec(K['p'])
    for n, f in (('kolumny', BK.kolumny), ('maszty', BK.maszty), ('struny', BK.struny), ('dworzec', BK.dworzec)):
        P = M.chmura(S.trojkaty(f())[0], 7.0)[0]; P = P[P[:, 2] > 16]; r = reda(P); g = P[:, 1].min(); w = int(w_szybie(P).sum()); T_ = []
        for m, Q, sz, wy in trasy():
            q = P[np.abs(P[:, 2, None] - Q[None, ::40, 2]).min(1) < wy + 260] if len(P) > 4e5 else P; d = np.concatenate([np.hypot(q[a:a + 20000, 0, None] - Q[None, ::4, 0], q[a:a + 20000, 1, None] - Q[None, ::4, 1]) + 1e6 * (np.abs(q[a:a + 20000, 2, None] - Q[None, ::4, 2]) > wy) for a in range(0, len(q), 20000)]).min() if len(q) else 1e9
            if d < sz: T_.append((m, round(float(d))))
        ob = {}
        for a in range(0, len(P), 3):
            j = si.blisko(P[a].astype(float), 6.0)
            if len(j): d = np.linalg.norm(K['p'][j] - P[a], axis=1); m = d < 6; [ob.__setitem__(str(K['nazwy'][o]), ob.get(str(K['nazwy'][o]), 0) + 1) for o in np.unique(K['o'][j][m])]
        print(f'  {n}: Redy {r:.0f} m, najbliżej kanału g = {g:.0f}, punktów w szybie {w}, trasy {T_ or "wolne"}, styka się z: { {k: v for k, v in sorted(ob.items(), key=lambda q: -q[1])[:8]} }'); zly += (r < 0) + (g < -1060) + (w > 0) + len(T_)
    return zly


def sklady_w_kadrach():
    """Ile jadących składów widać w każdym z ośmiu kadrów przelotu, najgorsza i najlepsza chwila z całego odstępu między składami."""
    import rysunek as RY
    od = F.czas_obiegu() / F.SKLADOW; W = {}
    for km in (0., 3., 6., 9., 12., 16., 21., 27.):
        o = RY.Oko(RY.kadr_gry(km * 1000), 960, 540); o.miasto(); zb = o.zb.reshape(540, 960); L = []
        for f in np.linspace(0, od, 9)[:-1]:
            s = F.polozenie(f, np.arange(F.SKLADOW)); v = np.interp(s, F.tor().s, F.tor().v); s = s[v > 20]; P = F.ramka(s)[0]; x, y, z = o.rzut(P); w = (z > 50) & (x > 5) & (x < 955) & (y > 5) & (y < 535); L.append(int((z[w] < zb[y[w].astype(int), x[w].astype(int)] + 60).sum()))
        W[km] = (min(L), max(L))
    return W


if __name__ == '__main__':
    sys.stdout.reconfigure(encoding='utf-8'); T = F.tor(); i = np.arange(0, len(T.P), 2); a, b = T.sw[T.zn['kurtyna']], T.sw[T.zn['krater']]; tn = (T.s[i] > a - 150) & (T.s[i] < b + 40); print('złych:', raport(T.P[i], T.T[i], T.U[i], T.R[i], F.WYM, 'Golfsztrom', T.s[i], tunel=tn)); print('park, złych:', park()); print('podpory, złych:', podpory()); print('jadące składy w kadrach przelotu (najmniej, najwięcej):', sklady_w_kadrach())
