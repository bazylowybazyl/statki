# Niezależna kontrola wielkiej kolejki: tylko punkty osi i strefy napędu z projektu, reszta liczona tu od nowa.
import sys, math
from pathlib import Path
import numpy as np
sys.stdout.reconfigure(encoding='utf-8'); sys.dont_write_bytecode = True
TU = Path(__file__).resolve().parent; MR = TU.parent / 'miasto-rozrywki'; sys.path[:0] = [str(MR), str(TU.parents[1] / 'wspolne')]
import kolejka as F, park as PK
g0 = 9.81


def gladkie_poch(P, krok, okno=32.0):
    """Pierwsza i druga pochodna po drodze z lokalnego wielomianu 4. stopnia (okno w metrach w każdą stronę)."""
    m = max(3, int(round(okno / krok))); x = np.arange(-m, m + 1) * krok; A = np.vander(x, 5, increasing=True); W = np.linalg.pinv(A); n = len(P); i = (np.arange(n)[:, None] + np.arange(-m, m + 1)) % n; Q = P[i]
    c = np.einsum('kj,njd->nkd', W, Q); return c[:, 1], 2 * c[:, 2]


def przelicz(nazwa, T, strefy, dl, wag, v0):
    print(f'\n■ {nazwa}'); P = T.P; n = len(P); d = np.linalg.norm(np.roll(P, -1, 0) - P, axis=1); print(f'  zamknięcie: odcinek końcowy {d[-1]:.2f} m, inne {d[:-1].min():.2f}…{d[:-1].max():.2f}; długość {d.sum():.0f} (podana {T.L:.0f})')
    D1, D2 = gladkie_poch(P, T.krok, 32 if T.krok > 3.5 else 14); t = D1 / np.linalg.norm(D1, axis=1, keepdims=True); K = (D2 - (D2 * t).sum(1, keepdims=True) * t) / (D1 ** 2).sum(1)[:, None]
    zal = np.degrees(np.arccos(np.clip((t * np.roll(t, -1, 0)).sum(1), -1, 1))); print(f'  największe załamanie kierunku na {T.krok:.1f} m: {zal.max():.2f}° (szew: {zal[-3:].round(2)}, {zal[:3].round(2)}); różnica kierunku od T.T: {np.degrees(np.arccos(np.clip((t * T.T).sum(1), -1, 1))).max():.2f}°; krzywizna: {np.abs(np.linalg.norm(K, axis=1) - np.linalg.norm(T.K, axis=1)).max() * 1e4:.1f}e-4 1/m różnicy')
    # skok przeciążenia (zryw) i wejścia w łuki
    # energia: środek masy = średnia wysokości wagonów
    od = (np.arange(wag) - (wag - 1) / 2) * dl / wag; hs = np.mean([np.interp((np.arange(n) * T.krok + o) % T.L, np.append(T.s, T.L), np.append(P[:, 2], P[0, 2])) for o in od], 0)
    cel, am = np.zeros(n), np.zeros(n)
    for a, b, v, q in strefy: i, j = T.i(a), T.i(b); k = np.arange(i, j if j > i else j + n) % n; cel[k], am[k] = v, q
    e = v0 ** 2; v = np.zeros(n); utkn = []
    for ob in range(2):
        utkn = []
        for i in range(n):
            v[i] = math.sqrt(max(e, 0)); f = e - 2 * g0 * (hs[(i + 1) % n] - hs[i]) - 2 * T.krok * (T.k * e + T.tarcie)
            if am[i]: f = min(max(cel[i] ** 2, e - 2 * am[i] * T.krok), e + 2 * am[i] * T.krok)
            if f < 4: utkn.append(i); f = 81.
            e = f
    print(f'  prędkość moja {v.min():.1f}…{v.max():.1f}, projektu {T.v.min():.1f}…{T.v.max():.1f}, największa różnica {np.abs(v - T.v).max():.1f} m/s; utknięć (v² < 4, u projektanta zamaskowane progiem 9 m/s): {len(utkn)}, T.stop = {T.stop}', [f's {T.s[q]:.0f} h {P[q, 2]:.0f}' for q in utkn[:1] + utkn[-1:]])
    U, R = T.U, T.R; print(f'  rama: |U| {np.linalg.norm(U, axis=1).min():.4f}…, U·T maks. {np.abs((U * t).sum(1)).max():.4f}, szew U: {np.degrees(np.arccos(np.clip(U[0] @ U[-1], -1, 1))):.3f}°')
    naj = {}
    for nz, o in (('pierwszy', dl / 2 - dl / wag / 2), ('środek', 0.), ('ostatni', -dl / 2 + dl / wag / 2)):
        j = (np.arange(n) + int(round(o / T.krok))) % n; f = K[j] * v[:, None] ** 2 / g0 + np.array([0, 0, 1.]); f = f - (f * t[j]).sum(1, keepdims=True) * t[j]; pi, bo = (f * U[j]).sum(1), (f * R[j]).sum(1); naj[nz] = (pi, bo); a, b, c = pi.argmin(), pi.argmax(), np.abs(bo).argmax()
        print(f'  {nz:9} pion {pi.min():.2f} (s {T.s[a]:.0f}, x {P[a, 0]:.0f} h {P[a, 2]:.0f}) … {pi.max():.2f} (s {T.s[b]:.0f}, x {P[b, 0]:.0f}), bok {np.abs(bo).max():.2f} (s {T.s[c]:.0f}, x {P[c, 0]:.0f} g {P[c, 1]:.0f} h {P[c, 2]:.0f})')
    pi, bo = naj['środek']; tt = np.concatenate([[0], (T.krok / v).cumsum()]); dt = T.krok / v; zr = np.diff(np.append(pi, pi[0])) / dt; print(f'  czas {tt[-1]:.1f} s (podany {T.czas:.1f}); zryw pionowy do {np.abs(zr).max():.1f} g/s przy s {T.s[np.abs(zr).argmax()]:.0f}; nieważkość |pion|<0,25: {dt[np.abs(pi) < .25].sum():.0f} s (pion<0,25: {dt[pi < .25].sum():.0f} s)')
    al = np.gradient(v ** 2 / 2, T.krok); wz = al / g0 + t[:, 2]; print(f'  wzdłuż (odczuwane) {wz.min():.2f}…{wz.max():.2f} g'); m = np.abs(wz) > 1.2
    na = np.abs(T.naped) >= .05; print(f'  bez napędu {1 - na.mean():.0%} drogi, {1 - dt[na].sum() / dt.sum():.0%} czasu')
    # przechył względem pionu tam, gdzie tor ma być zwykły (nie w pętli)
    dol = U[:, 2] < 0; k = np.nonzero(dol)[0]; print('  do góry nogami:', [f's {T.s[q[0]]:.0f}…{T.s[q[-1]]:.0f}' for q in np.split(k, np.nonzero(np.diff(k) > 4)[0] + 1)] if len(k) else 'nigdzie'); return v, t, K, naj


T = F.tor(); przelicz('Golfsztrom', T, F.STREFY, F.DL_SKLADU, 10, 20.)
for nz, q, s, d in (('Sztorm', PK.sztorm(), [('ham', 'st0', 12, 6), ('st0', 'st1', 10, 3), ('wc', 'szczyt', 24, 6)], 130.), ('Latająca Ryba', PK.ryba(), [('ham', 'st0', 11, 9), ('st0', 'st1', 9, 3), ('wc', 'szczyt', 24, 6)], 90.)): przelicz(nz, q, q.strefy, d, 6, 12.)

# dworzec: przesunięcie na perony, zajętość peronów
import types
print('\n■ Dworzec'); TORY = (-69., -23., 23., 69.); s = np.arange(F.s_zn('odjazd') - 60, F.s_zn('odjazd') + 260, 1.); a, c = F.s_zn('peron0'), F.s_zn('odjazd'); L = T.L
import miasto_numpy as M; M.atrapy(); import bryly_kolejki as BK; okno = BK.okno_dworca
for op, s in (('wyjazd', np.arange(c - 100, c + 260, 1.)), ('wjazd', np.arange(L + a - 480, L + a - 60, 1.))):
    v = np.interp(s % L, T.s, T.v); y = 69 * okno(s); y1 = np.gradient(y, s); y2 = np.gradient(y1, s); ab = y2 * v ** 2 / g0; i = np.abs(ab).argmax(); print(f'  {op}: boczne przyspieszenie na rozjeździe skrajnego toru do {np.abs(ab).max():.2f} g przy v {v[i]:.0f} m/s')
ob = F.czas_obiegu(); od = ob / F.SKLADOW; print(f'  składów {F.SKLADOW}, co {od:.1f} s, postój {F.POSTOJ}'); t = np.arange(0, 3 * ob, 1.0); S = np.stack([F.polozenie(t, k) for k in range(F.SKLADOW)]); d0 = (S - a + L / 2) % L - L / 2; w = (d0 > -420 + 130) & (d0 < c - a + 190 - 130)
zle = 0; naj = 1e9
for k in range(F.SKLADOW):
    for l in range(k + 1, F.SKLADOW):
        if k % 4 != l % 4 and not hasattr(F, 'peron'): continue
        m = w[k] & w[l]
        if hasattr(F, 'peron'): m &= F.peron(t, k) == F.peron(t, l)
        q = np.abs((S[k] - S[l] + L / 2) % L - L / 2)[m]
        if len(q) and q.min() < F.DL_SKLADU + 10: zle += int((q < F.DL_SKLADU + 10).sum()); naj = min(naj, q.min()); print(f'  ZDERZENIE na peronie: składy {k} i {l}, odstęp środków {q.min():.0f} m (skład ma {F.DL_SKLADU:.0f} m)')
j = np.sort(S, 0); od_ = np.diff(np.vstack([j, j[:1] + L]), axis=0); print(f'  najmniejszy odstęp kolejnych składów poza dworcem: {od_[(np.vstack([j[:-1], j[-1:]]) > c + 200) & (np.roll(j, -1, 0) < L + a - 500)].min():.0f} m; zderzeń na peronach: {zle}')
