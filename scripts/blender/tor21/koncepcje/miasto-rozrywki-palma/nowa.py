# Wpina nowy kształt palmy w bryłę miasta rozrywki bez zmiany jej plików: podmienia funkcje uklad.py, moduł palma i część zycie.py.
import math
from pathlib import Path
import numpy as np
import uklad as U
import ksztalt as K

KAT = Path(__file__).resolve().parents[5] / '.tmp/miasto-rozrywki/atrakcje/palma'
PI = math.pi


def wlacz():
    K.wstaw(); import mapy; mapy.KAT = KAT / 'mapy'
    import teren, zycie, wzory, palma, budowle as B
    from siatki import instancje
    assert Path(palma.__file__).parent == Path(__file__).parent
    postaw = teren.postaw
    def postaw2(*a, **k):
        w, p = U.wysokosc, U.w_palmie; U.wysokosc, U.w_palmie = K.wysokosc_gruntu, lambda x, g: np.full(np.shape(x), -1.0)
        try: postaw(*a, **k)
        finally: U.wysokosc, U.w_palmie = w, p
    teren.postaw = postaw2; rad = np.radians; PALMY = zycie.PALMY

    def na_palmie():
        W, B_ = palma.wille(); L = np.random.default_rng(4); print(f'  wille na liściach: {len(W)} (tarasy {int((W[:, 4] > 0).sum())}, końce liści {int((W[:, 4] == 0).sum())}, falochron {int((W[:, 4] < 0).sum())}), posesje: {len(B_)}', flush=True)
        for i in range(3): m = np.arange(len(W)) % 3 == i; wzory.stawiaj(f'lisc{i}', W[m, 0], W[m, 1], W[m, 2], W[m, 3], 1.0, drzewa=False)
        for i in range(3): q = B_[i::3]; instancje(f'PN posesje {i}', B.willa_bossa(i), q[:, 0], q[:, 1], q[:, 2], q[:, 3], .95)
        u = np.arange(-4020, -2400, 390.0); k = np.arange(len(u))
        for z in (-1, 1):
            x, g = U.osiowo(u + 95 * z, z * 78.0); w = (k * 2 + (z > 0)) % 3
            for i in range(3): m = w == i; wzory.stawiaj(f'fala{i}', x[m], g[m], U.H_BULWARU + 6, rad(U.OS) + (PI if z > 0 else 0), .62 + .12 * ((k[m] * 7) % 3) / 2, nazwa=f'Fala na pniu {z}{i}')
        for z in (-1, 1): u = np.concatenate([np.arange(K.poczatek_pnia(k) + 120, (K.poczatek_pnia(k + 1) if k < 8 else 2200) - 60, 150.0) for k in range(1, 9)]); x, g = U.osiowo(u, z * 72.0 + 0 * u); instancje(f'PN wydmy na pniu {z}', B.wydma(), x, g, K.h_grzbietu(u), rad(U.OS) + (PI if z > 0 else 0), np.stack([.40 + 0 * u, .55 + 0 * u, .34 + 0 * u], 1))
        for z, rr, sk in ((1, 34, .95),):                       # falochron: hotele „Wydma” z widokiem na kanał i na liście
            kk = np.concatenate([np.arange(a + 5.5, b - 5, 6.0) + (z < 0) * 3 for a, b in K.WYSPY_FALOCHRONU]); f = np.radians(kk); x, g = U.osiowo((K.R_FALOCHRONU + rr) * np.cos(f), (K.R_FALOCHRONU + rr) * np.sin(f)); instancje(f'PN falochron {z}', B.wydma(), x, g, zycie._na(x, g) - .5, f + rad(U.OS) + PI / 2 + (PI if z > 0 else 0), np.stack([.82 + 0 * f, .62 + 0 * f, sk * L.uniform(.6, 1.15, len(f))], 1))
        f = np.radians(np.arange(28, 124, 4.6)); r = K.R_ZATOKI + 40; x, g = U.osiowo(r * np.cos(f), r * np.sin(f)); d = zycie.teren.lad(x, g); r = r + np.clip(88 - d, -150, 200); x, g = U.osiowo(r * np.cos(f), r * np.sin(f)); m = (zycie.teren.lad(x, g) > 60) & (g > 6300); instancje('PN wydmy zatoki', B.wydma(), x[m], g[m], zycie._na(x, g)[m] - .5, (f + rad(U.OS) + PI / 2)[m], np.stack([.9 + 0 * f, .8 + 0 * f, L.uniform(.6, 1.2, len(f))], 1)[m])
        kk = np.array([c for a, b in K.WYSPY_FALOCHRONU for c in (a + 21, a + 23.4, a + 26)]); f = np.radians(kk); x, g = U.osiowo(K.R_FALOCHRONU * np.cos(f), K.R_FALOCHRONU * np.sin(f))
        for i in range(3): wzory.stawiaj(f'fala{(1, 3, 0)[i]}', x[i::3], g[i::3], zycie._na(x[i::3], g[i::3]) - .5, f[i::3], .85, nazwa=f'Fala na falochronie {i}')
    zycie.na_palmie = na_palmie; zielen = zycie.zielen

    def zielen2():
        l = U.LISCIE; U.LISCIE = []
        try: zielen()
        finally: U.LISCIE = l
        for q in range(len(wzory.DRZEWA)): D = wzory.DRZEWA[q]; u, v = U.w_osi(D[:, 0], D[:, 1]); wzory.DRZEWA[q] = D[(np.hypot(u, v) > 3180) | (u < -2300) & (np.abs(v) < 300)]
        L = np.random.default_rng(52)
        for i, s in K.LISCIE:
            S, N, r, t, dl = palma.os_liscia(i, s, 420); j = np.arange(10, 408, 2); pr = K.progi(i + 1) * dl; j = j[np.abs(t[j][:, None] * dl - pr[None]).min(1) > 30]
            for w in (K.NERW + 7, -K.NERW - 7, r[j] - 4, -r[j] + 5): q = S[j] + N[j] * np.broadcast_to(w, (len(j),))[:, None]; k = K.poziom_zatoki(i + 1, t[j]); wzory.sadz(q[:, 0], q[:, 1], np.where(k > 0, K.h_pietra(k), zycie._na(q[:, 0], q[:, 1])) - .3, 12, PALMY, los=L)
            n = int(dl / 1.5); jj = L.integers(8, 415, n); w = L.uniform(-1, 1, n) * (r[jj] - 5); m = (np.abs(w) > K.NERW + 12) & (np.abs(t[jj][:, None] * dl - pr[None]).min(1) > 34); jj, w = jj[m], w[m]; q = S[jj] + N[jj] * w[:, None]; k = K.poziom_zatoki(i + 1, t[jj]); wzory.sadz(q[:, 0], q[:, 1], np.where(k > 0, K.h_pietra(k), zycie._na(q[:, 0], q[:, 1])) - .3, 10, dict(palma=3, krzew=3, kwitnace=.8, bananowiec=1), los=L)
        u = np.arange(-2130, 2230, 13.0)
        for v in (-52, -36, 36, 52): x, g = U.osiowo(u, v + 0 * u); m = np.min(np.abs(u[:, None] - [K.poczatek_pnia(k) + 20 for k in range(1, 9)]), 1) > 34; wzory.sadz(x[m], g[m], K.h_grzbietu(u)[m], 14, PALMY, los=L)
        for l, N, top, nj, mok in palma.KEPY:                                      # kępy na półkach wodospadów
            c = 5.0 if nj == 8 else 10.0; n = len(l); k = np.convolve(L.random(n + 8), np.ones(9) / 9, 'valid') > .60; k = ~mok if nj == 8 else k
            for s in (1, -1):
                for d, z in ((2 + c * .5, 27), (4 + c * 1.5, 54)): m = k & (L.random(n) < .8); q = palma._xy(l[m], s) + palma._kier(N[m], s) * d; wzory.sadz(q[:, 0], q[:, 1], top - z, 11, dict(palma=3, krzew=3, bananowiec=1.5), los=L)
        n = 26000; f, r = np.radians(L.uniform(-40, 130, n)), K.R_ZATOKI + L.uniform(-150, 620, n); x, g = U.osiowo(r * np.cos(f), r * np.sin(f)); d = zycie.teren.lad(x, g); m = (d > 46) & (g > 5200) & (d < 700); wzory.sadz(x[m], g[m], zycie._na(x[m], g[m]) - .4, 16, dict(palma=4, daktylowiec=2, pinia=1.5, bananowiec=1, kwitnace=.5), los=L)
        n = 15000; f, r = np.radians(L.uniform(-123, 123, n)), K.R_FALOCHRONU + L.uniform(-110, 110, n); x, g = U.osiowo(r * np.cos(f), r * np.sin(f)); m = U.palma_lad(x, g) > 24; wzory.sadz(x[m], g[m], zycie._na(x[m], g[m]) - .4, 14, dict(palma=4, daktylowiec=2, pinia=1, kwitnace=.6, krzew=1.5), los=L)
        f, r = L.uniform(0, 6.28, 900), np.sqrt(L.random(900)); x, g = U.osiowo(K.U_SZCZYT + 222 * r * np.cos(f), 200 * r * np.sin(f)); m = r > .70; wzory.sadz(x[m], g[m], float(K.h_pietra(8)), 14, PALMY, los=L)
    zycie.zielen = zielen2
