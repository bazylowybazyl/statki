# WRĘGI AUGUSTY: przekroje poprzeczne prawdziwego kadłuba z gry, z których scena składa szkielet okrętu na pochylni.
#   python scripts/blender/stocznia_wojskowa/wregi.py        (po dekoduj.mjs, ok. minuty)
# Każdy przekrój to wypełniony raster (oczko 1,5 j. modelu = 4,5 m) z zamkniętych brył kadłuba i płyt, a jego brzegi to pętle wręgi. Układ: x dziób, y lewa burta, z góra, jednostki modelu.
import json
import subprocess
import time
from pathlib import Path
import numpy as np

TU = Path(__file__).resolve().parent
GRA = Path(subprocess.check_output(['git', 'rev-parse', '--path-format=absolute', '--git-common-dir'], cwd=TU, text=True).strip()).parent
DANE = GRA / '.tmp/stocznia-wojskowa/dane'
OCZKO, KROK = 1.5, 18.0


def surowe(n):
    q = json.loads((DANE / f'{n}.json').read_text(encoding='utf-8')); b = (DANE / f'{n}.bin').read_bytes(); v, t = q['n'], q['t']
    P = np.frombuffer(b, '<f4', 3 * v).reshape(v, 3).astype(float); I = np.frombuffer(b, '<u4', 3 * t, 40 * v).reshape(t, 3); return q, np.column_stack([P[:, 0], -P[:, 2], P[:, 1]]), I


def petle(F):
    """Brzegi wypełnionych pól rastra jako zamknięte łamane (wnętrze po lewej), wygładzone i rzadsze."""
    n, m = F.shape; G = np.zeros((n + 2, m + 2), bool); G[1:-1, 1:-1] = F; kr = {}
    for (a, b) in zip(*np.nonzero(G[1:, :] & ~G[:-1, :])): kr.setdefault((a + 1, b), []).append((a + 1, b + 1))          # dolny bok (y rośnie z a)
    for (a, b) in zip(*np.nonzero(G[:-1, :] & ~G[1:, :])): kr.setdefault((a + 1, b + 1), []).append((a + 1, b))
    for (a, b) in zip(*np.nonzero(G[:, 1:] & ~G[:, :-1])): kr.setdefault((a + 1, b + 1), []).append((a, b + 1))
    for (a, b) in zip(*np.nonzero(G[:, :-1] & ~G[:, 1:])): kr.setdefault((a, b + 1), []).append((a + 1, b + 1))
    wy = []
    while kr:
        p0 = next(iter(kr)); p = p0; L = []
        while p in kr:
            k = kr[p]; q = k.pop()
            if not k: del kr[p]
            L.append(p); p = q
            if p == p0: break
        P = np.array(L, float) - 1.0
        pole = .5 * np.sum(P[:, 0] * np.roll(P[:, 1], -1) - np.roll(P[:, 0], -1) * P[:, 1])
        if len(P) < 34 or pole > 0: continue                                       # drobiazg albo dziura w środku
        for _ in range(34): P = .5 * P + .25 * (np.roll(P, 1, 0) + np.roll(P, -1, 0))
        d = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(np.vstack([P, P[:1]]), axis=0), axis=1))]); ile = max(16, int(d[-1] / 3.6)); t = np.linspace(0, d[-1], ile, endpoint=False); Z = np.vstack([P, P[:1]])
        wy.append(np.column_stack([np.interp(t, d, Z[:, 0]), np.interp(t, d, Z[:, 1])]))
    return wy


def main():
    t0 = time.time(); q, P, I = surowe('augusta'); ob = [(n, a, k) for n, a, k in q['obiekty'] if k and (n.startswith('plyta__') or n.startswith('czesc__kadlub'))]
    y0, y1, z0, z1 = P[:, 1].min() - 6, P[:, 1].max() + 6, P[:, 2].min() - 6, P[:, 2].max() + 6; ny, nz = int((y1 - y0) / OCZKO), int((z1 - z0) / OCZKO); zs = z0 + (np.arange(nz) + .5) * OCZKO + 1e-4
    X = np.arange(P[:, 0].min() + 5, P[:, 0].max() - 2, KROK) + .0137; R = np.zeros((len(X), ny, nz), bool)
    for n, a, k in ob:
        T = P[I[a:a + k]]; lo, hi = T[:, :, 0].min(), T[:, :, 0].max()
        for i in np.nonzero((X > lo) & (X < hi))[0]:
            d = T[:, :, 0] - X[i]; s = d > 0; w = np.nonzero(s.any(1) & ~s.all(1))[0]
            if not len(w): continue
            t, dd, ss = T[w], d[w], s[w]; sam = np.where(ss.sum(1) == 1, ss.argmax(1), (~ss).argmax(1)); r = np.arange(len(w)); A = t[r, sam]; da = dd[r, sam]; seg = []
            for j in (1, 2): B = t[r, (sam + j) % 3]; db = dd[r, (sam + j) % 3]; f = (da / (da - db))[:, None]; seg.append((A + (B - A) * f)[:, 1:])
            S0, S1 = seg; lo2, hi2 = np.minimum(S0[:, 1], S1[:, 1]), np.maximum(S0[:, 1], S1[:, 1])
            for j in range(max(0, int((lo2.min() - z0) / OCZKO) - 1), min(nz, int((hi2.max() - z0) / OCZKO) + 2)):
                w2 = (lo2 <= zs[j]) & (hi2 > zs[j])
                if not w2.any(): continue
                a0, a1 = S0[w2], S1[w2]; y = np.sort(a0[:, 0] + (zs[j] - a0[:, 1]) / (a1[:, 1] - a0[:, 1]) * (a1[:, 0] - a0[:, 0]))
                for c in range(0, len(y) - 1, 2): u, v = int(np.ceil((y[c] - y0) / OCZKO - .5)), int(np.floor((y[c + 1] - y0) / OCZKO - .5)); R[i, max(0, u):v + 1, j] = True
    wy, nr, pol = [], [], []
    for i in range(len(X)):
        F = R[i]
        for _ in range(5): F = F | np.roll(F, 1, 0) | np.roll(F, -1, 0) | np.roll(F, 1, 1) | np.roll(F, -1, 1)               # domknięcie szpar między płytami
        for _ in range(8): F = F & np.roll(F, 1, 0) & np.roll(F, -1, 0) & np.roll(F, 1, 1) & np.roll(F, -1, 1)
        for _ in range(3): F = F | np.roll(F, 1, 0) | np.roll(F, -1, 0) | np.roll(F, 1, 1) | np.roll(F, -1, 1)               # i otwarcie: pióra i listwy odpadają z obrysu
        G = F; R[i] = F
        for L in petle(F): wy.append(np.column_stack([y0 + L[:, 0] * OCZKO, z0 + L[:, 1] * OCZKO])); nr.append(i)
        pol.append(F.sum() * OCZKO ** 2)
    np.savez_compressed(DANE / 'wregi-augusta.npz', x=X, nr=np.array(nr), od=np.cumsum([0] + [len(q) for q in wy]), p=np.vstack(wy).astype('f4'), pole=np.array(pol), raster=np.packbits(R), ksztalt=R.shape, y0=y0, z0=z0, oczko=OCZKO)
    print('przekrojów', len(X), 'pętli', len(wy), 'punktów', sum(map(len, wy)), round(time.time() - t0, 1), 's')


main()
