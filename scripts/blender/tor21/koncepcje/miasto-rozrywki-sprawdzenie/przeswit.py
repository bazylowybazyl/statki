# Niezależna kontrola prześwitów: trójkąty modeli budynków (odlewy zespołów) i brył układu próbkowane co ok. 2 m wokół toru, bez rastra 8 m projektanta.
import sys, math
from pathlib import Path
import numpy as np
sys.stdout.reconfigure(encoding='utf-8'); sys.dont_write_bytecode = True
TU = Path(__file__).resolve().parent; MR = TU.parent / 'miasto-rozrywki'; sys.path[:0] = [str(MR), str(TU.parents[1] / 'wspolne')]
import miasto_numpy as M
M.atrapy()
import kolejka as F, uklad as U, bryly_kolejki as BK, budowle as B
T = F.tor(); P, R, U_, Tk = T.P, T.R, T.U, T.T; n = len(P); s = T.s; dol = -38 - F.sierp(s); t0, t1 = F.tunel(); tun = (s > t0 - 110) & (s < t1 + 60)
RZ = P[::8].astype(np.float32)


def odl_toru(c):
    """Odległość punktów od osi toru (próbki co 40 m, błąd do 20 m w górę)."""
    c = np.asarray(c, np.float32); w = np.empty(len(c), np.float32)
    for a in range(0, len(c), 20000): q = c[a:a + 20000]; w[a:a + 20000] = np.sqrt((((q[:, None] - RZ[None]) ** 2).sum(2)).min(1))
    return w


def blisko(Tr, zas=140.0):
    c = Tr.mean(1); r = np.linalg.norm(Tr - c[:, None], axis=2).max(1); d = odl_toru(c); return Tr[d < zas + 20 + r]


def gesto(Tr, krok=2.0):
    """Punkty na trójkątach co `krok`, duże trójkąty tylko w pobliżu toru (podział na ćwiartki)."""
    O = []
    for _ in range(12):
        L = np.maximum(np.linalg.norm(Tr[:, 1] - Tr[:, 0], axis=1), np.maximum(np.linalg.norm(Tr[:, 2] - Tr[:, 0], axis=1), np.linalg.norm(Tr[:, 1] - Tr[:, 2], axis=1))); m = L <= 12
        O.append(Tr[m]); Tr = Tr[~m]
        if not len(Tr): break
        a, b, c = Tr[:, 0], Tr[:, 1], Tr[:, 2]; ab, bc, ca = (a + b) / 2, (b + c) / 2, (c + a) / 2; Tr = blisko(np.concatenate([np.stack(q, 1) for q in ((a, ab, ca), (ab, b, bc), (ca, bc, c), (ab, bc, ca))]), 100)
    D = np.concatenate(O); return M.chmura(D, krok)[0].astype(float) if len(D) else np.zeros((0, 3))


def zapas(X, bok=21., gora=16., promien=130., maska=None):
    """Najmniejszy odstęp punktów X od skrajni w ramie najbliższych próbek toru."""
    naj = (1e9, None, None)
    if not len(X): return naj
    si = M.Siec(X); q_ = np.unique(np.floor(X / 96).astype(int), axis=0) * 96 + 48; bl = np.concatenate([np.nonzero((((P[a:a + 500, None] - q_[None]) ** 2).sum(2) < (promien + 84) ** 2).any(1))[0] + a for a in range(0, n, 500)])
    for q in bl:
        if maska is not None and not maska[q]: continue
        j = si.blisko(P[q], promien)
        if not len(j): continue
        e = X[j] - P[q]; j = j[np.abs(e @ Tk[q]) < 4]
        if not len(j): continue
        e = X[j] - P[q]; b, c = np.abs(e @ R[q]) - bok, e @ U_[q]; h = np.maximum(dol[q] - c, c - gora); od = np.where((b > 0) & (h > 0), np.hypot(np.maximum(b, 0), np.maximum(h, 0)), np.maximum(b, h)); k = od.argmin()
        if od[k] < naj[0]: naj = (float(od[k]), int(q), X[j[k]])
    return naj


def pisz(co, w):
    if w[1] is None: print(f'  {co:40} dalej niż 130 m'); return
    print(f'  {co:40} {w[0]:7.1f} m   przy s {s[w[1]]:.0f}  tor ({P[w[1], 0]:.0f}, {P[w[1], 1]:.0f}, {P[w[1], 2]:.0f}), punkt {np.round(w[2]).astype(int)}')


print('A. Odlewy modeli zespołów, własne wstawienie (+Y ku kanałowi)')
KAT = M.REPO / '.tmp/miasto-rozrywki/projekt/wzory'; WODNE = dict(lodzik=U.H_WODY + 4, zagiel=float(U.h_pietra(8)), stepka=U.PIETRA[2][1] + 14)
for nz, x, g, k, sk in U.JEDYNE:
    v = np.load(KAT / f'{nz}.npz')['v'].astype(float) * sk; a = math.radians(k); h = WODNE.get(nz, U.H_BULWARU if nz in ('manta', 'bukszpryt') else float(U.wysokosc(np.array([x]), np.array([g]))[0])); q = np.column_stack([x + v[:, 0] * math.cos(a) + v[:, 1] * math.sin(a), g + v[:, 0] * math.sin(a) - v[:, 1] * math.cos(a), h + v[:, 2]]).reshape(-1, 3, 3); lo, hi = q.reshape(-1, 3).min(0), q.reshape(-1, 3).max(0); X = gesto(blisko(q)); w = zapas(X, maska=~tun); pisz(f'{nz}  h {lo[2]:.0f}…{hi[2]:.0f}', w)

print('B. Wszystkie bryły układu (także marina, wodospady i ściana, które kontrola projektanta pomija)')
W = M.zbuduj(bez=('zieleń', 'plaże', 'ruch')); nazwy = sorted({q[0] for q in W}); grupy = {}
for q in W:
    t = blisko(q[1].astype(float))
    if len(t): grupy.setdefault(q[0], []).append(t)
print('  rodzajów:', len(nazwy), 'w pobliżu toru:', len(grupy))
for nz, L in sorted(grupy.items()):
    w = zapas(gesto(np.concatenate(L)), maska=~tun)
    if w[0] < 60: pisz(nz, w)

print('C. Koło: obwiednia gondol w pełnym obrocie')
G = B.gondola(); GT = B.gondola(True); kat = math.radians(U.OS + 90); fi = np.linspace(0, 2 * math.pi, 2881)[:-1]; best = (1e9, None, None)
for g_ in (G, GT):
    me = g_.data; v = me.v.astype(float); v = v[np.unique((v / 3).round().astype(int), axis=0, return_index=True)[1]]
    # te same osie co baza.instancje: obrót o kąt planu wokół pionu
    C = B.kolo_punkt(fi, U.KOLO['r'] - 232.0); C = C[odl_toru(C) < 330]; X = np.concatenate([np.column_stack([c[0] + v[:, 0] * math.cos(kat) + v[:, 1] * math.sin(kat), c[1] + v[:, 0] * math.sin(kat) - v[:, 1] * math.cos(kat), c[2] - 55 + v[:, 2]]) for c in C]); w = zapas(X, maska=~tun)
    if w[0] < best[0]: best = w
pisz('gondole', best)
fi = np.linspace(0, 2 * math.pi, 7201); X = np.concatenate([B.kolo_punkt(fi, U.KOLO['r'] + r, u) for r in (-102, -56) for u in np.arange(-130, 131, 10)]); pisz('obręcz Koła', zapas(X, maska=~tun))
