# Niezależna kontrola podłóg świetlnych: rasteryzacja pól na siatkę 4 m wobec cokołów z odlewów, drzew, piasku, wody, budowli i siebie nawzajem.
import sys, math
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw
sys.stdout.reconfigure(encoding='utf-8'); sys.dont_write_bytecode = True
TU = Path(__file__).resolve().parent; MR = TU.parent / 'miasto-rozrywki'; sys.path[:0] = [str(MR), str(TU.parents[1] / 'wspolne')]
import miasto_numpy as M
M.atrapy()
import uklad as U, swiatla as W, kolejka as F
KR = 4.0; KAT = M.REPO / '.tmp/miasto-rozrywki/projekt/wzory'; KL = M.klocki(); D = np.load(next(M.ROB.glob('drzewa-*.npy'))); WODNE = dict(lodzik=U.H_WODY + 4, zagiel=float(U.h_pietra(8)), stepka=U.PIETRA[2][1] + 14)
def raster(wiel, o, n): im = Image.new('1', (n[0], n[1]), 0); d = ImageDraw.Draw(im); [d.polygon([((x - o[0]) / KR, (g - o[1]) / KR) for x, g in q], 1) for q in wiel]; return np.asarray(im)
WS = {}; podp = F.podpory()
for n in W.PODLOGI:
    K = W.komorki(n); Q = K['Q']; o = Q[..., :2].reshape(-1, 2).min(0) - 300; hi = Q[..., :2].reshape(-1, 2).max(0) + 300; sz = np.ceil((hi - o) / KR).astype(int); R = raster(Q[..., :2], o, sz); WS[n] = (R, o); X, G = np.meshgrid(o[0] + (np.arange(sz[0]) + .5) * KR, o[1] + (np.arange(sz[1]) + .5) * KR); ha = R.sum() * KR * KR / 1e4
    L, S = U.lad(X, G), U.piasek(X, G); w = f'■ {n:9} {ha:6.1f} ha'; woda = R & (L <= 0); pia = R & (L > 0) & (L < S)
    w += f'; w wodzie {woda.sum() * 16 / 1e4:.2f} ha, na piasku {pia.sum() * 16 / 1e4:.2f} ha'
    i = ((D[:, 0] - o[0]) / KR).astype(int), ((D[:, 1] - o[1]) / KR).astype(int); m = (i[0] >= 0) & (i[1] >= 0) & (i[0] < sz[0]) & (i[1] < sz[1]); w += f'; drzew na podłodze {int(R[i[1][m], i[0][m]].sum())}'
    h0 = float(np.median(Q[..., 2])); p = KL['p']; j = (p[:, 0] > o[0]) & (p[:, 0] < hi[0]) & (p[:, 1] > o[1]) & (p[:, 1] < hi[1]); q = p[j]; ob = KL['o'][j]; ix = np.clip(((q[:, 0] - o[0]) / KR).astype(int), 0, sz[0] - 1), np.clip(((q[:, 1] - o[1]) / KR).astype(int), 0, sz[1] - 1); hg = U.wysokosc(q[:, 0].astype(float), q[:, 1].astype(float)) if n not in ('przystan', 'zagiel', 'lodzik') else np.full(len(q), h0); na = R[ix[1], ix[0]] & (q[:, 2] > hg + 1.5) & (q[:, 2] < hg + 25); print(w); c = {}
    for k in np.unique(ob[na]): c[str(KL['nazwy'][k])] = (int((ob[na] == k).sum()), np.round(q[na][ob[na] == k][:, :2].mean(0)).astype(int).tolist())
    print('     bryły stojące na polach (nisko, 1,5–25 m nad podłogą):', c or 'brak')
    st = [(q_['rodzaj'], np.round(q_['st']).astype(int).tolist()) for q_ in podp if 0 <= (a := int((q_['st'][0] - o[0]) / KR)) < sz[0] and 0 <= (b := int((q_['st'][1] - o[1]) / KR)) < sz[1] and R[max(0, b - 6):b + 7, max(0, a - 6):a + 7].any()]
    if st: print('     stopy podpór kolejki na podłodze:', st)
    if (KAT / f'{n}.npz').exists() and 'r0' in W.PODLOGI[n]:                 # cokół z odlewu: rzut brył z wysokości 0–9 m nad zerem modelu
        x0, g0, kt = W._miejsce(n); v = np.load(KAT / f'{n}.npz')['v'].reshape(-1, 3, 3).astype(float); lo, hi_ = (0., 9.); t = v[(v[:, :, 2].max(1) > lo + .3) & (v[:, :, 2].min(1) < hi_)]; a = math.radians(kt); t2 = np.stack([x0 + t[..., 0] * math.cos(a) + t[..., 1] * math.sin(a), g0 + t[..., 0] * math.sin(a) - t[..., 1] * math.cos(a)], -1); C = raster(t2, o, sz); r = np.hypot(X - x0, G - g0); k = np.degrees(np.arctan2(G - g0, X - x0)).astype(int) % 360 // 10; zach = R & C; print(f'     cokół (rzut 0–9 m): {C.sum() * 16 / 1e4:.1f} ha, zachodzi z podłogą {zach.sum() * 16 / 1e4:.2f} ha'); ln = []
        for s in range(36):
            m = k == s; rc = r[m & C].max() if (m & C).any() else 0; rf = r[m & R].min() if (m & R).any() else np.nan; ln.append(rf - rc)
        ln = np.array(ln); print('     szczelina cokół → podłoga co 10° [m] (ujemna = zachodzą):', ' '.join('–' if np.isnan(e) else f'{e:.0f}' for e in ln))
N = list(WS)
for i, a in enumerate(N):
    for b in N[i + 1:]:
        (A, oa), (B, ob) = WS[a], WS[b]; lo = np.maximum(oa, ob); hi = np.minimum(oa + np.array(A.shape[::-1]) * KR, ob + np.array(B.shape[::-1]) * KR)
        if (hi <= lo).any(): continue
        x, g = np.meshgrid(np.arange(lo[0], hi[0], KR), np.arange(lo[1], hi[1], KR)); f = lambda Z, o: Z[np.clip(((g - o[1]) / KR).astype(int), 0, Z.shape[0] - 1), np.clip(((x - o[0]) / KR).astype(int), 0, Z.shape[1] - 1)]; w = f(A, oa) & f(B, ob); print(f'podłogi {a} i {b} zachodzą na siebie: {w.sum() * 16 / 1e4:.2f} ha')
s, k = W.PODLOGI['kolo']['luk'], W.PODLOGI['kolo']['q']; f = np.radians(np.linspace(*s, 4000)); P = np.stack(U.punkt_zapadu(sum(k) / 2, f), 1); print('podłoga „kolo”: długość łuku', round(np.linalg.norm(np.diff(P, axis=0), axis=1).sum()), 'm; pól razem', sum(len(np.unique(W.komorki(n)['pole'])) for n in N))
