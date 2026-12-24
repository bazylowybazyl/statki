# WIELKA KOLEJKA · pasażerowie w trzech poziomach i fotel-muszla. Ludzie z projektu (`pasazerowie.czlowiek`: gładkie bryły z pola odległości),
# tu bez ścian schowanych pod ubraniem i odchudzeni metodą błędu kwadratowego do 1500 i 170 trójkątów; trzeci poziom to 32 trójkąty z fotelem.
#   python ludzie.py          liczy czternaście sylwetek i zapisuje je w ludzie.npz (ok. minuty na wszystkich rdzeniach)
import heapq
import sys
from concurrent.futures import ProcessPoolExecutor
from functools import lru_cache
from pathlib import Path
import numpy as np
from ksztalty import *

TU = Path(__file__).resolve().parent; PLIK = TU / 'ludzie.npz'; ODMIAN = 14; CELE = (1480, 168)
sys.dont_write_bytecode = True


def spawaj(T, C):
    """Trójkąty (n, 3, 3) → punkty bez powtórzeń, numery, barwa na trójkąt; zdegenerowane wypadają."""
    q = np.round(T.reshape(-1, 3) * 1e5).astype(np.int64); u, ix, od = np.unique(q, axis=0, return_index=True, return_inverse=True); F = od.reshape(-1, 3); ok = (F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 0] != F[:, 2]); return T.reshape(-1, 3)[ix], F[ok], C[ok]


def odchudz(V, F, C, cel):
    """Zwijanie krawędzi od najtańszych (Garland, Heckbert). Barwa zostaje przy trójkącie, granica barw i brzeg siatki kosztują więcej."""
    V = [np.array(v, float) for v in V]; F = [list(map(int, f)) for f in F]; zywe = [True] * len(F); Q = [np.zeros((4, 4)) for _ in V]; przy = [set() for _ in V]; kraw = {}
    def norm(a, b, c): return np.cross(V[b] - V[a], V[c] - V[a])
    for i, f in enumerate(F):
        n = norm(*f); d = np.linalg.norm(n)
        for v in f: przy[v].add(i)
        if d > 1e-14: n = n / d; p = np.append(n, -n @ V[f[0]]); K = np.outer(p, p) * d; [Q[v].__iadd__(K) for v in f]
        for a, b in ((f[0], f[1]), (f[1], f[2]), (f[2], f[0])): kraw.setdefault((min(a, b), max(a, b)), []).append(i)
    for (a, b), l in kraw.items():                                              # brzeg i granica barw: płaszczyzna prostopadła do ściany
        if len(l) == 2 and np.abs(C[l[0]] - C[l[1]]).max() < .02: continue
        for i in l[:2]:
            n = norm(*F[i]); e = V[b] - V[a]; m = np.cross(e, n); d = np.linalg.norm(m)
            if d > 1e-14: m = m / d; p = np.append(m, -m @ V[a]); K = np.outer(p, p) * (e @ e) * (6 if len(l) != 2 else 2.0); Q[a] += K; Q[b] += K
    wer = [0] * len(V)
    def koszt(a, b):
        K = Q[a] + Q[b]; A = K[:3, :3]; kand = [V[a], V[b], (V[a] + V[b]) / 2]
        if abs(np.linalg.det(A)) > 1e-10 * max(1e-12, np.trace(A) ** 3): x = np.linalg.solve(A, -K[:3, 3]); kand.append(x) if np.linalg.norm(x - kand[2]) < 2.5 * np.linalg.norm(V[a] - V[b]) else None
        w = [(float(np.append(x, 1) @ K @ np.append(x, 1)), i) for i, x in enumerate(kand)]; k, i = min(w); return max(k, 0) + 1e-9 * float(((V[a] - V[b]) ** 2).sum()), kand[i]
    H = [];
    def wloz(a, b): k, x = koszt(a, b); heapq.heappush(H, (k, a, b, wer[a], wer[b], tuple(x)))
    for a, b in kraw: wloz(a, b)
    ile = len(F)
    while ile > cel and H:
        k, a, b, wa, wb, x = heapq.heappop(H)
        if wa != wer[a] or wb != wer[b]: continue
        wsp = przy[a] & przy[b]; sa, sb = {v for i in przy[a] for v in F[i]} - {a, b}, {v for i in przy[b] for v in F[i]} - {a, b}
        if len(sa & sb) > len(wsp) or not wsp: continue
        x = np.array(x); zle = False
        for v in (a, b):
            for i in przy[v] - wsp:
                n0 = norm(*F[i]); s = V[v]; V[v] = x; n1 = norm(*F[i]); V[v] = s
                if n0 @ n1 < .15 * np.linalg.norm(n0) * np.linalg.norm(n1): zle = True; break
            if zle: break
        if zle: continue
        V[a] = x; Q[a] = Q[a] + Q[b]
        for i in wsp: zywe[i] = False; ile -= 1; [przy[v].discard(i) for v in F[i]]
        for i in list(przy[b]): F[i][F[i].index(b)] = a; przy[a].add(i)
        przy[b] = set(); wer[a] += 1; wer[b] += 1
        for v in {v for i in przy[a] for v in F[i]} - {a}: wloz(min(a, v), max(a, v))
    z = [i for i, q in enumerate(zywe) if q]; return np.array(V), np.array([F[i] for i in z]), C[z]


def wewnatrz(P, T):
    """Czy punkty P leżą w zamkniętej siatce T: parzystość przecięć promienia w górę (dwa lekko skośne kierunki)."""
    gl = np.zeros(len(P))
    for kier in (np.array([.031, .017, 1.0]), np.array([1.0, .023, .041])):
        a, e1, e2 = T[:, 0], T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]; h = np.cross(kier, e2); det = (e1 * h).sum(1); ok = np.abs(det) > 1e-14; a, e1, e2, h, det = a[ok], e1[ok], e2[ok], h[ok], det[ok]; W = np.zeros(len(P), int)
        for i in range(0, len(P), 400): s = P[i:i + 400, None] - a[None]; u = (s * h).sum(-1) / det; q = np.cross(s, e1[None]); v = (q @ kier) / det; t = (q * e2).sum(-1) / det; W[i:i + 400] = ((u >= 0) & (v >= 0) & (u + v <= 1) & (t > 0)).sum(1)
        gl += W % 2
    return gl > 1.5


def czesci_czlowieka(nr, kr):
    """Części z projektu osobno (skóra, spodnie, buty, koszula, ręce, włosy, oczy, usta) → [(T, C)]."""
    import projekt  # noqa: F401  (ścieżka do modułów projektu)
    import pasazerowie as PS
    zebrane = []; stare = PS._zbierz
    def lap(cz, kr_, los):
        for f, (lo, hi), c, g in cz:
            V, F = PS.powierzchnia(f, lo, hi, kr_ * max(g, .22)); 
            if len(F): q = V[F]; s = q.mean(1); C = np.broadcast_to(np.array([*c, 0.]) if not callable(c) else np.column_stack([c(s), np.zeros(len(s))]), (len(q), 4)); zebrane.append((np.concatenate([q[:, [0, 1, 2]], q[:, [0, 2, 3]]]).astype(float), np.concatenate([C, C]).astype(float)))
        return np.zeros((1, 4, 3)), np.zeros((1, 4))
    PS._zbierz = lap
    try: PS.czlowiek(nr, kr)
    finally: PS._zbierz = stare
    return zebrane


def sylwetka(nr):
    cz = czesci_czlowieka(nr, .019); wyn = []
    czyste = []
    for i, (T, C) in enumerate(cz):                                              # ściana, której środek (4 mm nad powierzchnią) siedzi w innej części, jest niewidoczna
        s = T.mean(1); n = jedn(np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0])); g = np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]); obj = (T[:, 0] * g).sum() / 6; n = n if obj > 0 else -n; T = T if obj > 0 else T[:, ::-1]; ukryte = np.zeros(len(T), bool)
        for j, (T2, _) in enumerate(cz):
            if j != i: lo, hi = T2.min((0, 1)), T2.max((0, 1)); m = ((s > lo) & (s < hi)).all(1) & ~ukryte; ukryte[m] = wewnatrz(s[m] + n[m] * .004, T2) if m.any() else False
        T, C = T[~ukryte], C[~ukryte]
        if len(T): czyste.append((T, C))
    pola = [np.linalg.norm(np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]), axis=1).sum() / 2 for T, _ in czyste]
    for k, cel in enumerate(CELE):
        W = []; waga = np.array(pola) ** (.72 if k == 0 else .85); waga = waga * (waga > 0); mal = np.array(pola) < (.0009 if k == 0 else .012); waga[mal] = 0; reszta = cel - (sum(14 for m in mal if m) if k == 0 else 0)
        for (T, C), w, m in zip(czyste, waga, mal):
            if m and k: continue
            V, F, C2 = spawaj(T, C); V, F, C2 = odchudz(V, F, C2, 14 if m else max(8, int(round(reszta * w / waga.sum())))); W.append((V, F, C2))
        poz, nor, kol = [], [], []
        for V, F, C2 in W:
            t = V[F]; g = np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0]); N = np.zeros_like(V); [np.add.at(N, F[:, q], g) for q in range(3)]; N = jedn(N); pl = jedn(g)[:, None]; nn = N[F]; nn = np.where(((nn * pl).sum(-1) < .35)[..., None], pl, nn); poz.append(t); nor.append(nn); kol.append(np.repeat(C2[:, None], 3, 1))
        wyn.append(dict(poz=np.concatenate(poz).reshape(-1, 3), nor=np.concatenate(nor).reshape(-1, 3), kol=np.concatenate(kol).reshape(-1, 4)))
    return wyn


def daleki(nr, s):
    """31 trójkątów (tył cienkich blach dokłada `_domknij`): tułów, nogi, głowa, dwie ręce i oparcie fotela; miejsca i barwy zmierzone na pełnej sylwetce."""
    p, k = s['poz'].reshape(-1, 3, 3), s['kol'][::3, :3]; c = p.mean(1); A = np.linalg.norm(np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0]), axis=1); b = Zbior(); sr = lambda m, d=(.4, .3, .25): tuple((k[m] * A[m, None]).sum(0) / A[m].sum()) + (0.,) if m.any() and A[m].sum() > 1e-6 else (*d, 0.)
    gl = (c[:, 2] > -.55) & (np.abs(c[:, 1]) < .13); gz = c[gl][:, 2].min() if gl.any() else -.5; glx = c[gl][:, 0]; tul = (c[:, 2] < -.60) & (c[:, 2] > -1.05) & (np.abs(c[:, 1]) < .2); gora = (c[:, 2] > -.30).any() and np.abs(c[c[:, 2] > -.35][:, 1]).max(initial=0) > .15; x = np.median(c[tul][:, 0])
    kt, kg, kw = sr(tul), sr(gl & (c[:, 0] > np.median(glx))), sr(gl & (c[:, 0] < np.median(glx))); O = np.array([(-.14, 0), (.13, .19), (.13, -.19)]) * 1.12; d, g = np.column_stack([O * (1.1, .95) + (x, 0), np.full(3, -1.22)]), np.column_stack([O + (x + .02, 0), np.full(3, -.60)]); b.czworokaty(np.stack([d, np.roll(d, -1, 0), np.roll(g, -1, 0), g], 1), kt, od=(x, 0, -.9)); kn = sr((c[:, 2] < -1.12) & (c[:, 0] > .1))
    b.czworokaty([[(x + .05, -.19, -1.08), (.42, -.19, -1.07), (.42, .19, -1.07), (x + .05, .19, -1.08)], [(.42, -.19, -1.07), (.44, -.17, -1.66), (.44, .17, -1.66), (.42, .19, -1.07)]], kn, od=(.1, 0, -1.6))
    f = np.array([PI, PI / 3, -PI / 3]); D = np.column_stack([np.median(glx) + .115 * np.cos(f), .105 * np.sin(f), np.full(3, -.56)]); G = D * (1, 1, 0) + (0, 0, -.27); s0 = (np.median(glx), 0, -.42); b.czworokaty(np.stack([D, np.roll(D, -1, 0), np.roll(G, -1, 0), G], 1), [kw, kg, kw], od=s0); b.dodaj([G], [[(0, 0, 1.)] * 3], kw)
    for z in (-1, 1):
        r = (c[:, 1] * z > .13) & (c[:, 2] > -1.0) & (c[:, 0] < .45); konc = np.array([.03, z * .24, -.02]) if gora else np.array([.30, z * .19, -.93]); lok = np.array([-.11, z * .25, -.50]) if gora else np.array([-.03, z * .26, -.90]); a0 = np.array([-.13, z * .20, -.66]); kr = sr((c[:, 1] * z > .16) & (c[:, 2] > -.45)) if gora else sr(r & (c[:, 0] > .1)); os_ = jedn(konc - a0); u = jedn(np.cross(os_, (0, 1., .2))); v = np.cross(os_, u); W = lambda q, h: np.stack([q + h * (u * np.cos(e) + v * np.sin(e)) for e in f]); R0, R1 = W(a0 * .7 + lok * .3, .058), W(konc, .036); b.czworokaty(np.stack([R0, np.roll(R0, -1, 0), np.roll(R1, -1, 0), R1], 1), kr, od=(a0 + konc) / 2)
    F = [(-.40, -.30, -1.36), (-.40, .30, -1.36), (-.46, .27, -.58), (-.46, -.27, -.58)]; b.czworokaty([F], PORC, N=np.broadcast_to((-1., 0, .1), (1, 4, 3))); return b.siatka()


def _splot(P, w, gr, ksz, wyg, n=14):
    """Płat o zaokrąglonym przekroju wzdłuż linii P (x, z), jak `pasazerowie._splot`."""
    P = np.asarray(P, float); T = jedn(np.gradient(P, axis=0)); N = np.stack([-T[:, 1], T[:, 0]], 1); N *= np.sign(N[:, :1] + N[:, 1:] * .4 + 1e-9); f = np.linspace(0, 2 * PI, n, endpoint=False) + PI / n; cy, cn = np.sign(np.cos(f)) * np.abs(np.cos(f)) ** ksz, np.sign(np.sin(f)) * np.abs(np.sin(f)) ** ksz
    return np.stack([np.column_stack([P[i, 0] + N[i, 0] * h, w[i] * cy, P[i, 1] + N[i, 1] * h]) for i in range(len(P)) for h in [gr[i] * cn + wyg[i] * np.abs(cy) ** 2.6]])


def fotel(poziom=0):
    """Fotel-muszla: porcelanowa skorupa z mosiężnym rantem, skórzane poduszki, z tyłu linia światła; oparcie kończy się na barkach, więc widać głowy."""
    b = Zbior(); skora = (.47, .052, .030, 0.)
    if poziom == 1:
        F = np.array([(.42, -1.36), (-.24, -1.37), (-.40, -.98), (-.43, -.585)]); w = np.array([.29, .31, .31, .26])
        for g, kol, zn in ((.05, skora, 1), (-.02, PORC, -1)): T = jedn(np.gradient(F, axis=0)); N = np.stack([-T[:, 1], T[:, 0]], 1); N *= np.sign(N[:, :1] + N[:, 1:] * .4 + 1e-9); Q = F + N * g; P = np.stack([np.column_stack([Q[:, 0], z * w, Q[:, 1]]) for z in (-1, 1)], 1); b.czworokaty(np.stack([P[:-1, 0], P[:-1, 1], P[1:, 1], P[1:, 0]], 1), kol, N=np.repeat(np.stack([np.column_stack([N[:-1, 0], 0 * N[:-1, 0], N[:-1, 1]]) * zn] * 4, 1), 1, 0))
        N0 = jedn(np.stack([-np.gradient(F, axis=0)[:, 1], np.gradient(F, axis=0)[:, 0]], 1)); N0 *= np.sign(N0[:, :1] + N0[:, 1:] * .4 + 1e-9); A, C = F + N0 * .05, F - N0 * .02; pk = lambda q, i, z: (q[i, 0], z * w[i], q[i, 1])      # boki i wierzch skorupy
        for z in (-1, 1): b.czworokaty([[pk(A, i, z), pk(A, i + 1, z), pk(C, i + 1, z), pk(C, i, z)] for i in range(3)], PORC, N=np.broadcast_to((0, z, 0.), (3, 4, 3)))
        for i, n_ in ((0, (1., 0, 0)), (3, (0, 0, 1.))): b.czworokaty([[pk(A, i, -1), pk(A, i, 1), pk(C, i, 1), pk(C, i, -1)]], PORC, N=np.broadcast_to(n_, (1, 4, 3)))
        o = np.array([(.09, 0), (-.045, .078), (-.045, -.078)]); D, G = np.column_stack([o + (-.02, 0), np.full(3, -1.70)]), np.column_stack([o + (-.02, 0), np.full(3, -1.39)]); b.czworokaty(np.stack([D, np.roll(D, -1, 0), np.roll(G, -1, 0), G], 1), PORC, od=(-.02, 0, -1.5)); b.czworokaty([[(-.425, -.02, -1.05), (-.425, .02, -1.05), (-.452, .02, -.68), (-.452, -.02, -.68)]], (1.0, .50, .20, .81), N=np.broadcast_to((-1., 0, 0), (1, 4, 3))); return b
    L = np.array([(.44, -1.335), (.20, -1.378), (-.08, -1.397), (-.26, -1.352), (-.345, -1.20), (-.385, -.98), (-.412, -.80), (-.425, -.66), (-.428, -.575)]); t0 = np.linspace(0, 1, 9); t = np.array([0, .05, .20, .36, .46, .60, .78, .92, .97, 1.0]); O = np.stack([np.interp(t, t0, L[:, k]) for k in range(2)], 1); 
    w = .315 - .045 * np.clip((t - .62) / .38, 0, 1) ** 2; kon = np.sqrt(np.clip(1 - np.clip((t - .93) / .07, 0, 1) ** 2, .06, 1)) * np.sqrt(np.clip(1 - np.clip((.05 - t) / .05, 0, 1) ** 2, .12, 1)); wyg = .085 * np.sin(PI * np.clip(t * 1.02, 0, 1)) ** .6; S = _splot(O, w * kon, .026 * kon + .004, .62, wyg, 12); b.plat(S, PORC, v=True, zn=np.column_stack([O[:, 0], 0 * t, O[:, 1]]))
    for j in (0, 5): b.rura(S[1:-1, j], .012, ZLOTO, 3, (False, False))
    for a, c, sz, gr, il in ((.05, .40, .240, .046, 3), (.47, .93, .230, .040, 3)):
        n = 2 * il + 1; q = np.linspace(a, c, n); O2 = np.stack([np.interp(q, t, O[:, k]) for k in range(2)], 1); e = np.where(np.isin(np.arange(n), (0, n - 1)), .80, 1.0); szew = np.where(np.arange(n) % 2 == 0, .62, 1.0); T = jedn(np.gradient(O2, axis=0)); N = np.stack([-T[:, 1], T[:, 0]], 1); N *= np.sign(N[:, :1] + N[:, 1:] * .4 + 1e-9); P = _splot(O2 + N * .038, sz * e, gr * szew, .70, np.interp(q, t, wyg) * .62, 8); b.plat(P, skora, v=True, zn=np.column_stack([O2[:, 0], 0 * q, O2[:, 1]])); b.denko(P[0], skora, P[0].mean(0) - P[1].mean(0)); b.denko(P[-1], skora, P[-1].mean(0) - P[-2].mean(0))
    y = np.linspace(-.165, .165, 5); b.rura(np.column_stack([-.415 + .5 * y ** 2, y, 0 * y - .505]), [.020, .036, .038, .036, .020], skora, 6); [b.czworokaty([[(-.428, z * .085 - .012, -.60), (-.428, z * .085 + .012, -.60), (-.418, z * .085 + .012, -.52), (-.418, z * .085 - .012, -.52)]], ZLOTO, N=np.broadcast_to((-1., 0, 0), (1, 4, 3))) for z in (-1, 1)]
    k = np.arange(4, 8); T = jedn(np.gradient(O, axis=0)); N = np.stack([-T[:, 1], T[:, 0]], 1); N *= np.sign(N[:, :1] + N[:, 1:] * .4 + 1e-9); R = O[k] - N[k] * .034; b.czworokaty([[(R[i][0], -.009, R[i][1]), (R[i][0], .009, R[i][1]), (R[i + 1][0], .009, R[i + 1][1]), (R[i + 1][0], -.009, R[i + 1][1])] for i in range(3)], (1.0, .50, .20, .81), N=np.broadcast_to((-1., 0, 0), (3, 4, 3)))
    b.toczona([(.165, -1.70, GRAFIT), (.160, -1.672, GRAFIT), (.062, -1.63, PORC), (.075, -1.45, PORC), (.150, -1.385, None)], (-.02, 0, 0), 10, wiek=False); return b


def _domknij(s):
    """Uproszczona powłoka ma prześwity: trójkąty, które z któregoś kierunku widać od tyłu, dostają drugą stronę."""
    from kontrola import KIER, BIAS
    T = s['poz'].reshape(-1, 3, 3).astype(float); g = np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]); lo, hi = s['poz'].min(0), s['poz'].max(0); r = float(np.linalg.norm(hi - lo)) / 2; n = 70; tyl = np.zeros(len(T), bool)
    for k in KIER[:5]:
        u = jedn(np.cross(k, (0, 0, 1.) if abs(k[2]) < .9 else (1., 0, 0))); w = np.cross(u, k); P = T - (lo + hi) / 2; X, Y, Z = ((P @ a) / r * n / 2 + n / 2 for a in (u, w, k)); gl = np.full((n, n), -1e9); ob = np.full((n, n), -1)
        for t in range(len(T)):
            x0, x1, y0, y1 = int(max(0, X[t].min())), int(min(n - 1, X[t].max() + 1)), int(max(0, Y[t].min())), int(min(n - 1, Y[t].max() + 1)); x, y = np.meshgrid(np.arange(x0, x1 + 1) + .5, np.arange(y0, y1 + 1) + .5); pole = (X[t, 1] - X[t, 0]) * (Y[t, 2] - Y[t, 0]) - (Y[t, 1] - Y[t, 0]) * (X[t, 2] - X[t, 0])
            if abs(pole) < 1e-9: continue
            a = ((x - X[t, 0]) * (Y[t, 2] - Y[t, 0]) - (y - Y[t, 0]) * (X[t, 2] - X[t, 0])) / pole; c = ((X[t, 1] - X[t, 0]) * (y - Y[t, 0]) - (Y[t, 1] - Y[t, 0]) * (x - X[t, 0])) / pole; h = Z[t, 0] + a * (Z[t, 1] - Z[t, 0]) + c * (Z[t, 2] - Z[t, 0]) - (BIAS * n if g[t] @ k < 0 else 0); m = (a >= 0) & (c >= 0) & (a + c <= 1) & (h > gl[y0:y1 + 1, x0:x1 + 1]); gl[y0:y1 + 1, x0:x1 + 1][m] = h[m]; ob[y0:y1 + 1, x0:x1 + 1][m] = t
        i, ile = np.unique(ob[ob >= 0], return_counts=True); tyl[i[(g[i] @ k < 0) & (ile > 1)]] = True
    m = np.repeat(tyl, 3); q = lambda a, zn=1: np.concatenate([a, zn * a[m].reshape(-1, 3, a.shape[1])[:, ::-1].reshape(-1, a.shape[1])]).astype(np.float32); return dict(s, poz=q(s['poz']), nor=q(s['nor'], -1), kol=q(s['kol']), **({'par': q(s['par'])} if s.get('par') is not None else {}))


@lru_cache(None)
def ludzie():
    """→ [(poziom 0, poziom 1, poziom 2)] czternastu sylwetek z pliku."""
    z = np.load(PLIK); W = []
    for nr in range(ODMIAN):
        s = [dict(poz=z[f'p{nr}_{k}'].astype(np.float32) / 8000, nor=z[f'n{nr}_{k}'].astype(np.float32) / 127, kol=np.column_stack([(z[f'k{nr}_{k}'].astype(np.float32) / 255) ** 2, np.zeros(len(z[f'k{nr}_{k}']), np.float32)]), uv=None) for k in range(2)]; W.append((s[0], _domknij(s[1]), _domknij(daleki(nr, s[0]))))
    return W


if __name__ == '__main__':
    import time
    t = time.time(); wybor = [int(a) for a in sys.argv[1:]] or list(range(ODMIAN)); D = {}
    with ProcessPoolExecutor(6) as pula:
        for nr, w in zip(wybor, pula.map(sylwetka, wybor)):
            for k, s in enumerate(w): D[f'p{nr}_{k}'], D[f'n{nr}_{k}'], D[f'k{nr}_{k}'] = np.round(s['poz'] * 8000).astype(np.int16), np.round(s['nor'] * 127).astype(np.int8), np.round(np.sqrt(np.clip(s['kol'][:, :3], 0, 1)) * 255).astype(np.uint8)
            print(nr, [len(s['poz']) // 3 for s in w], f'{time.time() - t:.0f} s', flush=True)
    if len(wybor) == ODMIAN: np.savez_compressed(PLIK, **D)
    print('fotel', [fotel(p).ile for p in (0, 1)])
