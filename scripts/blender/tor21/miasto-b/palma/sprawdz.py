# PALMA · kontrola liczbowa modułów, bez Blendera (ok. minuty):  python sprawdz.py
# Pilnuje: poprawnych tablic i nazw, braku trójkątów zdegenerowanych i odwróconych, budżetu, zgodności sylwetki i barwy poziomów od strony, z której
# moduł widać, ciągłości łańcucha lica (szczeliny na łukach), tego, że z zewnątrz nie widać wnętrza (dziury), i zgodności z projektem.
# Kod wyjścia 1 przy błędzie.
import math
import sys
import time
from pathlib import Path
import numpy as np

sys.dont_write_bytecode = True; sys.stdout.reconfigure(encoding='utf-8'); sys.path.insert(0, str(Path(__file__).resolve().parent))
import zestaw as Z  # noqa: E402
import ksztalt as K  # noqa: E402
import lico  # noqa: E402
from ksztalt import U  # noqa: E402

BLEDY = []
def blad(t): BLEDY.append(t); print('  !!', t)


def trojkaty(s): return s['poz'].reshape(-1, 3, 3).astype(float), s['nor'].reshape(-1, 3, 3).astype(float), s['kol'].reshape(-1, 3, 4).astype(float)


def rzut(T, wart, d, px, ramka=None, przod_dodatni=True):
    """Bufor głębi w rzucie równoległym od strony d. → (najbliższa wartość na piksel, maska, czy widać tył)."""
    d = np.asarray(d, float) / np.linalg.norm(d); r = np.cross((0, 0, 1.0), d); r /= np.linalg.norm(r); g = np.cross(d, r); a, b, c = T[:, 0], T[:, 1], T[:, 2]; n = np.cross(b - a, c - a); pole = np.linalg.norm(n, axis=1) / 2; m = np.max(np.linalg.norm(T - np.roll(T, 1, 1), axis=2), 1)
    ile = np.maximum(np.ceil(2.4 * pole / px ** 2), np.ceil(1.6 * m / px)).astype(int); nr = np.repeat(np.arange(len(T)), ile); j = np.arange(len(nr)) - np.repeat(np.cumsum(ile) - ile, ile); u, v = (j * .7548776662 + .5) % 1, (j * .5698402910 + .5) % 1; z = u + v > 1; u, v = np.where(z, 1 - u, u), np.where(z, 1 - v, v); P = a[nr] + u[:, None] * (b - a)[nr] + v[:, None] * (c - a)[nr]
    x, y, gl = P @ r, P @ g, P @ d; x0, y0, sz, wy = ramka or (x.min() - px, y.min() - px, np.ptp(x) + 2 * px, np.ptp(y) + 2 * px); w, h = int(sz / px) + 1, int(wy / px) + 1; i, k = np.floor((x - x0) / px).astype(int), np.floor((y - y0) / px).astype(int); ok = (i >= 0) & (i < w) & (k >= 0) & (k < h); q = (k * w + i)[ok]; gl, nr = gl[ok], nr[ok]
    o = np.lexsort((gl, q)); q, nr = q[o], nr[o]; ost = np.append(q[1:] != q[:-1], True); W = np.zeros((w * h,) + wart.shape[1:]); M = np.zeros(w * h, bool); W[q[ost]] = wart[nr[ost]]; M[q[ost]] = True; tyl = np.zeros(w * h, bool); tyl[q[ost]] = (n[nr[ost]] @ d) < 0; return W, M, tyl, (x0, y0, sz, wy)


def luminancja(k): b = k.mean(1); return b[:, :3] * np.where(b[:, 3:] > .55, 1.6, 1.0)


def main():
    t0 = time.time(); C, R = Z.czesci(), Z.rozstaw(); print(f'{len(C)} modeli, {sum(map(len, R.values()))} sztuk, budowa {time.time() - t0:.0f} s')
    # ── Tablice, zwroty, budżet ──
    for id_, c in C.items():
        n = [len(s['poz']) // 3 for s in c['poziomy']]
        if id_ not in R: blad(f'{id_}: bez miejsca')
        if n[0] > c['opis']['budzet']: blad(f'{id_}: {n[0]} trójkątów, budżet {c["opis"]["budzet"]}')
        if n[1] > max(.34 * n[0], 420) or n[2] > n[1]: blad(f'{id_}: poziomy {n}')
        for p, s in enumerate(c['poziomy']):
            T, N, K_ = trojkaty(s); g = np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]); pole = np.linalg.norm(g, axis=1)
            if not all(np.isfinite(s[q]).all() for q in ('poz', 'nor', 'kol')): blad(f'{id_}/{p}: NaN')
            if (pole < 1e-4).any(): blad(f'{id_}/{p}: {int((pole < 1e-4).sum())} zdegenerowanych')
            if ((g * N.sum(1)).sum(1) < 0).any(): blad(f'{id_}/{p}: nawinięcie niezgodne z normalną')
            if s['kol'].min() < 0 or s['kol'].max() > 1: blad(f'{id_}/{p}: barwa poza 0…1')
            if np.isin(np.round(s['kol'][:, 3], 3), (.28, .70)).any(): blad(f'{id_}/{p}: zajęty kod powierzchni')
    # ── Poziomy: ta sama sylwetka i barwa od strony, z której moduł widać ──
    from collections import defaultdict
    wyn = defaultdict(list)
    for id_, c in C.items():
        rodz = id_.split('_')[0]; otw = rodz in ('lico', 'wodne'); kier = [(-.3, -.9, .35), (.15, -.9, .35), (.3, -.7, .6)] if otw else [(-.5, -.75, .45), (.6, -.4, .7), (.3, .8, .6)]; px = {'lico': 1.6, 'falochron': 2.0}.get(rodz, 4.0)
        for p in (1, 2):
            io, ba = [], []
            for d in kier:
                T, _, k = trojkaty(c['poziomy'][0]); W0, M0, _, ram = rzut(T, luminancja(k), d, px); T, _, k = trojkaty(c['poziomy'][p]); W1, M1, _, _ = rzut(T, luminancja(k), d, px, ram); io.append((M0 & M1).sum() / max(1, (M0 | M1).sum())); ba.append(W1[M1].mean(0) / np.maximum(W0[M0].mean(0), 1e-3))
            wyn[rodz, p].append((np.mean(io), np.mean(ba), id_))
            # Wyspa to głównie cienkie ścieżki, żywopłoty i mostki.
            if np.mean(io) < ((.70, .60) if rodz == 'wyspa' else (.86, .74))[p - 1]: blad(f'{id_}: sylwetka poziomu {p} zgadza się w {np.mean(io):.0%}')
            if not .66 < np.mean(ba) < 1.42: blad(f'{id_}: jasność poziomu {p} × {np.mean(ba):.2f}')
    print('  ' + '; '.join(f'{i} p{p} {a:.0%} × {b:.2f}' for (r, p), w in wyn.items() if r == 'lico' for a, b, i in w))
    for (r, p), w in sorted(wyn.items()): print(f'  {r:10} poziom {p}: sylwetka {min(q[0] for q in w):.0%}…{max(q[0] for q in w):.0%}, jasność × {min(q[1] for q in w):.2f}…{max(q[1] for q in w):.2f}')
    # ── Styki lica: przekroje sąsiadów w miejscu łączenia ──
    kr = {'lico_naroze': 1 / K.R_NAROZA, 'lico_czolo': 0.0}; dl = {'lico_naroze': K.R_NAROZA * math.pi / 2}; luk = lico.Luk(); konce = []
    for id_, x, g, h, o, sx, _ in K.lico():
        if id_ == 'lico_filar': continue
        m = luk if id_ == 'wodne_schody' else lico.Prosta(dl.get(id_, K.MODUL), kr.get(id_, lico.KRZYWIZNA)); a = math.radians(o); L = m.dl / 2
        for zn in (-1, 1):
            P = np.array([m(np.float64(zn * L), np.float64(v)) for v in (0.0, 46.0)]) * (sx, 1); konce.append((np.column_stack([x + P[:, 0] * math.cos(a) - P[:, 1] * math.sin(a), g + P[:, 0] * math.sin(a) + P[:, 1] * math.cos(a)]), h))
    A = np.array([k[0] for k in konce]); H = np.array([k[1] for k in konce]); D = np.linalg.norm(A[:, None, 0] - A[None, :, 0], axis=2) + 1e6 * (np.abs(H[:, None] - H[None]) > .1) + 1e6 * np.eye(len(A)); j = D.argmin(1); d0 = D.min(1); sas = d0 < 2.5; stopa = np.linalg.norm(A[np.arange(len(A)), 1] - A[j, 1], axis=1)
    print(f'  styki lica: {int(sas.sum()) // 2}, największe rozejście linii {d0[sas].max():.2f} m, stopy {stopa[sas].max():.2f} m (zakładka {2 * lico.ZAKL:.1f} m); wolnych końców {int((~sas).sum())}')
    if stopa[sas].max() > 4.0: blad('lico: szczelina na styku modułów')
    # Wolny koniec wolno mieć tylko w pniu, przy przyczółku albo pod wodą wyższej zatoki (za progiem).
    F = np.array([m[1:3] for m in K.lico() if m[0] == 'lico_filar']); S = np.concatenate([K.xy(p['l'], s) for p in K.progi() for s in (1, -1)]); u, v = U.w_osi(A[:, 0, 0], A[:, 0, 1]); przy = np.minimum(np.linalg.norm(A[:, None, 0] - F[None], axis=2).min(1), np.linalg.norm(A[:, None, 0] - S[None], axis=2).min(1)); zle = ~sas & (przy > 48) & (np.abs(v) > K.PIEN + 8)
    if zle.any(): blad(f'{int(zle.sum())} wolnych końców lica: {np.round(A[zle, 0][:6]).tolist()} h {H[zle][:6].tolist()}')
    # ── Dziury: cała palma z góry i z boków, czy z zewnątrz widać tył jakiejś ściany ──
    TT = []
    for id_, c in C.items():
        T = trojkaty(c['poziomy'][1])[0]
        for w in R[id_]: a = math.radians(w[3]); s = np.array([w[4], w[4] * (w[6] if len(w) > 6 else 1), w[4] * (w[7] if len(w) > 7 else 1)]); Q = T * s; TT.append(np.stack([w[0] + Q[..., 0] * math.cos(a) - Q[..., 1] * math.sin(a), w[1] + Q[..., 0] * math.sin(a) + Q[..., 1] * math.cos(a), w[2] + Q[..., 2]], -1))
    kr = 8.0; X, G = np.meshgrid(np.arange(U.PALMA[0] - 3300, U.PALMA[0] + 3300, kr), np.arange(U.PALMA[1] - 3300, U.PALMA[1] + 3300, kr)); u, v = U.w_osi(X, G); o = U.opisz(u, v); wod = (o['brzeg'] < U.PLAZA + 6) | (np.hypot(u, v) > 2700); H = np.where(wod, U.h_basenu(np.where(np.hypot(u, v) < 2700, o['woda'], 0)), U.H_PLAZY - .5); wys = ~wod & (o['wierzch'] > 0) | (np.abs(v) < 160) & (u < -1900); H = np.where(wys, np.nan, H)      # lustra i niski grunt części „morze”
    i = np.arange(X.size).reshape(X.shape); f = np.concatenate([np.stack([i[:-1, :-1], i[:-1, 1:], i[1:, 1:]], -1).reshape(-1, 3), np.stack([i[:-1, :-1], i[1:, 1:], i[1:, :-1]], -1).reshape(-1, 3)]); P = np.column_stack([X.ravel(), G.ravel(), H.ravel()])[f]; P = P[np.isfinite(P).all((1, 2))]; P[..., 2] = P[..., 2].max(1, keepdims=True);      # komórka na koronie progu należy do wyższego lustra
    T = np.concatenate(TT); T = np.concatenate([T[T[..., 2].max(1) > 13.5], P])
    for d in ((-.3, -.8, .55), (.7, -.5, .5), (.5, .7, .5), (-.8, .3, .5), (0.01, 0, 1)):
        n = np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]); W, M, tyl, ram = rzut(T, T.mean(1), d, 6.0); u = tyl.sum() / M.sum(); w, h = int(ram[2] / 6) + 1, int(ram[3] / 6) + 1; t = tyl[:w * h].reshape(h, w); zb = t[1:-1, 1:-1] & t[:-2, 1:-1] & t[2:, 1:-1] & t[1:-1, :-2] & t[1:-1, 2:]; print(f'  widok {d}: tył ściany widać w {u:.2%} pikseli, plamy ≥ 18 m: {int(zb.sum())}')
        if zb.sum(): i = np.argwhere(zb)[:: max(1, int(zb.sum()) // 6)][:6]; print('    np.', [np.round(W[(a + 1) * w + b + 1]).tolist() for a, b in i])
        if u > .006: blad(f'widok {d}: za dużo ścian tyłem')
    if len(K.wille()) != 986 or len(K.posesje()) != 16: blad('liczba willi albo posesji')
    n = {k: np.array([len(s['poz']) // 3 for s in c['poziomy']]) for k, c in C.items()}; razem = sum(n[k] * len(R[k]) for k in n); print('  cała palma na jednym poziomie:', razem.tolist())
    if razem[1] > 300000: blad('poziom 1 całej palmy ponad 300 tys.')
    print(f'{"BŁĘDY: " + str(len(BLEDY)) if BLEDY else "bez błędów"}, {time.time() - t0:.0f} s'); return 1 if BLEDY else 0


if __name__ == '__main__': sys.exit(main())
