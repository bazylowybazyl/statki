# -*- coding: utf-8 -*-
"""MINIATURY KASYN do kart menu: python scripts/blender/miasto-rozrywka/miniatury_kasyn.py [kasyno-male …]

Wspólny `budowle-miasta/miniatury.py` nie zna bębnów automatu, bo ich znaki rysuje dopiero materiał gry, i na karcie zostawały białe tablice.
Tu te same portrety dostają znaki kart jako zwykłą geometrię, tylko w pamięci podglądu. Pliki gry się nie zmieniają."""
import os
import sys
TU = os.path.dirname(os.path.abspath(__file__)); BM = os.path.join(TU, '..', 'budowle-miasta')
sys.path[:0] = [TU, BM]
EKRAN, BEBNY, SWIATLO = 16, 11, 11                                          # rola ekranu, pole bębnów, rola światła w barwie wierzchołka
TLO, BARWY = (.16, .022, .060), {'kier': (.86, .09, .07), 'karo': (.86, .09, .07), 'pik': (.16, .56, .70), 'trefl': (.16, .56, .70)}


def wyspy(np, P, T):
    """Numer spójnego ekranu na trójkąt (po wspólnych położeniach narożników)."""
    _, nr = np.unique(np.round(P[T.ravel()], 3), axis=0, return_inverse=True); nr = nr.reshape(-1, 3); w = np.arange(nr.max() + 1)
    while True:
        m = w[nr].min(1); stare = w.copy(); [np.minimum.at(w, nr[:, k], m) for k in range(3)]; w = w[w]
        if (w == stare).all(): return w[nr[:, 0]]


def ze_znakami(np, A, I):
    """Bębny jednej siatki: ciemne tło i po jednym znaku karty na bęben."""
    import kasyna_czesci as K
    s = (np.round(A['_ROLA'][I[:, 0], 0]).astype(int) == EKRAN) & (np.round(A['_PAR'][I[:, 0], 2]).astype(int) == BEBNY)
    if not s.any(): return A, I
    A = {k: v.copy() for k, v in A.items()}; T = I[s]; w = np.unique(T); P, UV, N, par = A['POSITION'], A['TEXCOORD_1'], A['NORMAL'], A['_PAR'].copy(); nowe, sc = {k: [] for k in A}, []; ile_v = len(P); lab = wyspy(np, P, T); nr = 0
    for L in np.unique(lab):
        t = T[lab == L]; W, H = par[t[0, 0], :2]; ile = int(np.clip(np.floor(W / H * 1.15 + .5), 3, 24)); R = .37 * min(W / ile, H); a, b, c = (UV[t[:, k]] for k in range(3)); D = (b[:, 0] - a[:, 0]) * (c[:, 1] - a[:, 1]) - (c[:, 0] - a[:, 0]) * (b[:, 1] - a[:, 1])
        for i in range(ile):
            rodz = ('kier', 'pik', 'karo', 'trefl')[nr % 4]; nr += 1
            for wiel in K.znak(rodz, 20):
                Q = np.asarray(wiel, float); Q = np.vstack([Q.mean(0), Q]) * (R / W, R / H) + ((i + .5) / ile, .5); wz = t[0, 0]
                for q in Q:                                                 # punkt wzoru na zakrzywionym ekranie: trójkąt, w którym leży
                    v = ((q[0] - a[:, 0]) * (c[:, 1] - a[:, 1]) - (c[:, 0] - a[:, 0]) * (q[1] - a[:, 1])) / D; u = ((b[:, 0] - a[:, 0]) * (q[1] - a[:, 1]) - (q[0] - a[:, 0]) * (b[:, 1] - a[:, 1])) / D; j = int(np.argmin(np.maximum(0, -v) + np.maximum(0, -u) + np.maximum(0, u + v - 1)))
                    g = np.array([1 - u[j] - v[j], v[j], u[j]]); n = N[t[j]].mean(0)
                    for k in A: nowe[k].append(A[k][wz])
                    nowe['POSITION'][-1] = g @ P[t[j]] + n * .15; nowe['NORMAL'][-1] = n; nowe['COLOR_0'][-1] = np.r_[np.array(BARWY[rodz]) * .5, np.ones(A['COLOR_0'].shape[1] - 3)]; r_ = np.array(A['_ROLA'][wz]); r_[0] = SWIATLO; nowe['_ROLA'][-1] = r_; nowe['_PAR'][-1] = np.array([.1, 0, 1.0])
                m = len(Q) - 1; sc += [(ile_v, ile_v + 1 + k, ile_v + 1 + (k + 1) % m) for k in range(m)] + [(ile_v, ile_v + 1 + (k + 1) % m, ile_v + 1 + k) for k in range(m)]; ile_v += len(Q)
    A['_ROLA'][w, 0] = SWIATLO; A['_PAR'][w] = (.1, 0, 1.0); A['COLOR_0'][w, :3] = np.array(TLO) * .5
    return {k: np.vstack([v, np.array(nowe[k]).reshape(-1, v.shape[1])]) for k, v in A.items()}, np.vstack([I, np.array(sc, np.int64)])


if __name__ == '__main__' and '--' in sys.argv:                             # w Blenderze: ten sam skrypt miniatur, inny odczyt pliku
    import runpy
    import numpy as np
    import tn_obraz
    czytaj = tn_obraz.czytaj_glb; tn_obraz.czytaj_glb = lambda p: {n: [ze_znakami(np, A, I) for A, I in q] for n, q in czytaj(p).items()}
    runpy.run_path(os.path.join(BM, 'miniatury.py'), run_name='__main__')
elif __name__ == '__main__':
    import miniatury
    dawny = miniatury.blender; miniatury.blender = lambda skrypt, *a: dawny(os.path.abspath(__file__), *a)
    miniatury.zrob(sys.argv[1:] or ['kasyno-male', 'kasyno-miejskie', 'kasyno-luksusowe'])
