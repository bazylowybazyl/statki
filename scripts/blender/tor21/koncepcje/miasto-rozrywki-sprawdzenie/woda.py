# Niezależna kontrola wody palmy: czy każde lustro jest poziome i zamknięte (brzeg wyższy od lustra, spadek najwyżej o jeden próg), czy brzegi są ciągłe.
import sys, math
from pathlib import Path
import numpy as np
sys.stdout.reconfigure(encoding='utf-8'); sys.dont_write_bytecode = True
TU = Path(__file__).resolve().parent; sys.path[:0] = [str(TU.parent / 'miasto-rozrywki')]
import uklad as U
KR = 5.0; u = np.arange(-2500, 3300, KR); v = np.arange(0, 3300, KR); UU, VV = np.meshgrid(u, v, indexing='ij'); W = [U.opisz(UU[a:a + 100], VV[a:a + 100]) for a in range(0, len(u), 100)]; O = {k: np.concatenate([w[k] for w in W]) for k in W[0]}
bl = (np.hypot(UU, VV) < 3100) & (UU > -2350); lad = O['brzeg'] > 0; ner = np.concatenate([U.nerw(w) for w in W]) > 0
h = np.where(~lad, U.h_basenu(O['woda']), np.where(O['plaza'], np.where(O['woda'] > 0, U.h_basenu(O['woda']) + 4, U.H_WODY + 3), np.where(O['wierzch'] > 0, U.h_pietra(O['wierzch']), U.H_PLAZY)))
print('poziomy wody:', sorted(set(np.unique(U.h_basenu(O['woda'][~lad & bl])).tolist())))
def pary(os):
    s = [slice(None)] * 2; e = [slice(None)] * 2; s[os] = slice(None, -1); e[os] = slice(1, None); return tuple(s), tuple(e)
sk = {}; wyc = []; 
for os in (0, 1):
    a, b = pary(os); m = bl[a] & bl[b]
    ww = m & ~lad[a] & ~lad[b]; d = np.abs(O['woda'][a] - O['woda'][b])[ww]
    for k in np.unique(d): sk[int(k)] = sk.get(int(k), 0) + int((d == k).sum())
    for p, q in ((a, b), (b, a)):                                             # woda p przy lądzie q niższym niż lustro
        z = m & ~lad[p] & lad[q] & (h[q] < h[p] - .5); i = np.nonzero(z); wyc += [(float(UU[p][x, y]), float(VV[p][x, y]), float(h[p][x, y]), float(h[q][x, y]), int(O['lisc'][q][x, y])) for x, y in zip(*i)]
print('przejścia między sąsiednimi lustrami (różnica poziomów: ile par komórek 5 m):', sk)
W_ = np.array(wyc) if wyc else np.zeros((0, 5)); print('woda przy lądzie niższym od lustra (wyciek):', len(W_)); 
if len(W_):
    r = np.hypot(W_[:, 0], W_[:, 1])
    for q in np.unique(W_[:, 4]): m = W_[:, 4] == q; print(f'  liść {int(q)}: {m.sum()} par, u {W_[m, 0].min():.0f}…{W_[m, 0].max():.0f}, v {W_[m, 1].min():.0f}…{W_[m, 1].max():.0f}, różnica do {(W_[m, 2] - W_[m, 3]).max():.0f} m')
for os in (0, 1):
    a, b = pary(os); m = (sk and True) and bl[a] & bl[b] & ~lad[a] & ~lad[b] & (np.abs(O['woda'][a] - O['woda'][b]) > 1)
    if m.any(): i = np.nonzero(m); print('  skok o więcej niż próg: u', UU[a][i].min(), UU[a][i].max(), 'v', VV[a][i].min(), VV[a][i].max(), 'poziomy', np.unique(np.stack([O['woda'][a][i], O['woda'][b][i]], 1), axis=0).tolist())
# każde lustro jednym obszarem? liczba plam na poziom (zatoki bywają osobne dla każdej pary liści)
def plamy(m):
    L = np.zeros(m.shape, int); nr = 0; roz = []
    kol = np.nonzero(m); 
    for x, y in zip(*kol):
        if L[x, y]: continue
        nr += 1; st = [(x, y)]; L[x, y] = nr; ile = 0
        while st:
            i, j = st.pop(); ile += 1
            for p, q in ((i + 1, j), (i - 1, j), (i, j + 1), (i, j - 1)):
                if 0 <= p < m.shape[0] and 0 <= q < m.shape[1] and m[p, q] and not L[p, q]: L[p, q] = nr; st.append((p, q))
        roz.append(ile)
    return sorted(roz, reverse=True)
s = (slice(None, None, 2),) * 2
for k in range(0, 9): r = plamy(((O['woda'] == k) & ~lad & bl)[s]); print(f'  lustro {k} (h {float(U.h_basenu(k)):.0f}): plam {len(r)}, ha: {[round(q * 100 / 1e4, 1) for q in r[:9]]}', '' if not r or r[-1] > 9 else f'drobnych (< 0,1 ha) {sum(q < 10 for q in r)}')
r = plamy((lad & bl)[s]); print('  ląd palmy (połowa, bez falochronu): kawałków', len(r), [round(q * 100 / 1e4, 1) for q in r[:12]])
# wymiary z dokumentów
print('długości liści', [round(U.dlugosc(i)) for i in range(8)], 'szerokość z plażą', round(min(2 * (float(U.szer(i, .02 * U.dlugosc(i))) + U.PLAZA) for i in range(8))), '…', round(max(2 * (float(U.szer(i, np.linspace(0, 1, 50) * U.dlugosc(i)).max()) + U.PLAZA) for i in range(8))))
C = [U.R_CZUBKA[i] * np.array([math.cos(math.radians(U.KAT_LISCIA[i])), math.sin(math.radians(U.KAT_LISCIA[i]))]) for i in range(8)]; print('odstęp osi czubków', [round(float(np.linalg.norm(C[i] - C[i + 1]))) for i in range(7)], '; woda między czubkami', [round(float(np.linalg.norm(C[i] - C[i + 1]) - sum(U.szer(k, U.dlugosc(k) * .96) + U.PLAZA for k in (i, i + 1)))) for i in range(7)])
g = 2 * math.pi * U.R_FALOCHRONU / 360; K = U.WYSPY_FALOCHRONU; print('przerwy falochronu [m]:', [round((b[0] - a[1]) * g) for a, b in zip(K, K[1:])], 'za szczytem', round((K[0][0] - K[-1][1] + 360) * g), '; progów', 2 * sum(range(1, 9)), '; średnica', 2 * (U.R_FALOCHRONU + U.SZER_FALOCHRONU))
# wody w całym układzie: powierzchnie, ciągłość linii brzegowej w tabeli
x = np.arange(-1500, 38700, 24.); y = np.arange(-450, 11300, 24.); X, G = np.meshgrid(x, y); L = np.concatenate([U.lad(X[a:a + 60], G[a:a + 60]) for a in range(0, len(y), 60)]); ob = U.obszar(X, G); z = U.zapad(X, G) > 0; wo = (L <= 0) & ob & ~z; r = plamy(wo[::2, ::2]); print('woda razem', round(wo.sum() * 576 / 1e6, 1), 'km²; obszarów wody', len(r), [round(q * 2304 / 1e6, 2) for q in r[:8]])
import json
J = json.load(open(TU.parents[4] / '.tmp/miasto-rozrywki/projekt/uklad.json', encoding='utf-8')); b = np.array(J['brzeg']); d1 = np.abs(np.diff(b[:, 1])); d2 = np.abs(np.diff(b[:, 2])); i = np.argsort(-d2)[:4]; print('brzeg w uklad.json: punktów', len(b), 'odstępy x', np.unique(np.diff(b[:, 0])), 'największe skoki w głębi', [(b[k, 0], round(d2[k])) for k in i], 'przy kanale', [(b[k, 0], round(d1[k])) for k in np.argsort(-d1)[:4]])
