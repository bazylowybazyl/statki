# POJAZDY MIASTA — nadwozie jako powierzchnia na PIERŚCIENIACH LINII (próg, próg górny, bark, pas okien, rynna, dach).
# Każda linia obiega połowę pojazdu: od środka przodu (t = 0) przez naroże (t = 1), bok (t = 1…2) i naroże tyłu do
# środka tyłu (t = 3). W pionie v liczy linie od dołu: v = 4 to grzbiet linii 4, v = 4,25…4,75 to płaski pas między
# liniami 4 i 5, okolice liczby całkowitej to zaokrąglenie załamania o promieniu `r`. Z jednego opisu wychodzą wszystkie
# poziomy szczegółu: gęstość próbek jest sprawą `Poszycie`, kształt i podział na lakier, szkło i światła się nie zmienia.
import numpy as np
from siatka import A, norm


def krzywa(p):
    """Funkcja x → wartość: stała albo gładka krzywa przez punkty (PCHIP, bez przestrzeleń)."""
    if callable(p): return p
    if np.isscalar(p): return lambda x: np.full(np.shape(x), float(p))
    q = np.array(sorted(p), float); X, Y = q[:, 0], q[:, 1]
    if len(X) == 1: return lambda x: np.full(np.shape(x), Y[0])
    h = np.diff(X); d = np.diff(Y) / h; m = np.zeros(len(X)); m[0], m[-1] = d[0], d[-1]
    for i in range(1, len(X) - 1):
        if d[i - 1] * d[i] > 0:
            w1, w2 = 2 * h[i] + h[i - 1], h[i] + 2 * h[i - 1]; m[i] = (w1 + w2) / (w1 / d[i - 1] + w2 / d[i])
    def f(x):
        x = np.asarray(x, float); i = np.clip(np.searchsorted(X, x) - 1, 0, len(X) - 2); H = h[i]; u = np.clip((x - X[i]) / H, 0, 1)
        return (1 + 2 * u) * (1 - u) ** 2 * Y[i] + u * (1 - u) ** 2 * H * m[i] + u * u * (3 - 2 * u) * Y[i + 1] + u * u * (u - 1) * H * m[i + 1]
    return f


class Linia:
    """Jedna linia nadwozia. `z`, `w` (pół szerokości): liczba albo punkty [(x, wartość)…]; `przod`, `tyl`: skrajne x na osi;
    `np`, `nt`: naroża (kąt ściętego naroża, ile ścięte 0…1, ostrość 2…20); `xs`: [(x nadwozia, x na tej linii)…] dla
    linii kabiny (słupki stoją pionowo albo pochylone); `r`: promień załamania w przekroju, `b`: wybrzuszenie pasa nad linią."""
    def __init__(s, z, w, przod, tyl, np_=(45, 0, 5), nt=(45, 0, 5), xs=None, r=.03, b=0.0, os=False):
        s.z, s.w, s.przod, s.tyl, s.np, s.nt, s.xs, s.r, s.b, s.os = krzywa(z), krzywa(w), przod, tyl, np_, nt, xs, r, b, os


class Nadwozie:
    def __init__(s, linie, xcP, xcT, defo=()):
        s.L, s.xcP, s.xcT, s.defo = linie, xcP, xcT, list(defo); s.K = len(linie)
        for l in linie: l.g = krzywa(l.xs or [(xcP, xcP), (xcT, xcT)])
        # linie liczone raz do gęstej tablicy po t; dalej tylko odczyt wielomianem 3. stopnia
        s._h, s._t0 = .001, -.1; tt = s._t0 + s._h * np.arange(3202); s._tab = np.stack([s._linia(k, tt) for k in range(s.K)])

    def linie(s, t):
        """Punkty wszystkich linii (K, n, 3) dla tablicy t."""
        q = (np.asarray(t, float) - s._t0) / s._h; i = np.clip(np.floor(q).astype(int), 1, s._tab.shape[1] - 3); u = (q - i)[None, :, None]; T = s._tab
        a, b, c, d = T[:, i - 1], T[:, i], T[:, i + 1], T[:, i + 2]
        return b + .5 * u * (c - a + u * (2 * a - 5 * b + 4 * c - d + u * (3 * (b - c) + d - a)))

    def linia(s, k, t): return s.linie(np.ravel(t))[k].reshape(np.shape(t) + (3,))

    # ── linie ──
    def tx(s, x): return 1 + (np.asarray(x, float) - s.xcP) / (s.xcT - s.xcP)
    def xt(s, t): return s.xcP + (np.asarray(t, float) - 1) * (s.xcT - s.xcP)

    def _linia(s, k, t):
        """Punkty linii k dla tablicy t (poza 0…3 odbicie przez oś)."""
        L = s.L[k]; t = np.asarray(t, float); zn = np.where((t < 0) | (t > 3), -1.0, 1.0)
        t = np.where(t < 0, -t, np.where(t > 3, 6 - t, t))
        g = L.g; cP, cT = float(g(s.xcP)), float(g(s.xcT))
        if L.os:
            x = np.where(t <= 1, L.przod, np.where(t >= 2, L.tyl, L.przod + (t - 1) * (L.tyl - L.przod)))
            return np.stack([x, np.zeros_like(x), L.z(x)], -1)
        def rog(fi, d0, d1, n):
            """Promień z (c, 0) pod kątem fi do obrysu z trzech gładko spojonych prostych: czoło, bok, ścięcie naroża."""
            kat, faza, p = np.radians(n[0]), n[1], n[2]
            dc = (np.cos(kat) * d0 + np.sin(kat) * d1) * (1 - faza)
            c0, c1, c2 = np.maximum(np.cos(fi), 0) / d0, np.maximum(np.sin(fi), 0) / d1, np.maximum(np.cos(fi - kat), 0) / dc
            return (c0 ** p + c1 ** p + (c2 ** p if faza > 0 else 0)) ** (-1 / p)
        wP, wT = float(L.w(cP)), float(L.w(cT)); hp = np.pi / 2
        rP, rT = rog(np.clip(t, 0, 1) * hp, L.przod - cP, wP, L.np), rog(np.clip(3 - t, 0, 1) * hp, cT - L.tyl, wT, L.nt)
        kP, kT = rog(A(hp), L.przod - cP, wP, L.np)[0] / wP, rog(A(hp), cT - L.tyl, wT, L.nt)[0] / wT
        xb = g(s.xt(np.clip(t, 1, 2))); gl = lambda u: (lambda q: q * q * (3 - 2 * q))(np.clip(u, 0, 1)); dl = max(.25 * (cP - cT), .05)
        # przy narożach szerokość wchodzi w obrys czoła bez załamania (pochodna w(x) schodzi tam do zera)
        def lagodz(u): return np.where(u < 1, 2 * u * u - u ** 3, u)
        xw = cP - dl * lagodz(np.maximum((cP - xb) / dl, 0)); xw = cT + dl * lagodz(np.maximum((xw - cT) / dl, 0))
        yb = L.w(xw) * (1 - (1 - kP) * (1 - gl((cP - xb) / dl))) * (1 - (1 - kT) * (1 - gl((xb - cT) / dl)))
        x = np.where(t < 1, cP + rP * np.cos(np.clip(t, 0, 1) * hp), np.where(t > 2, cT - rT * np.cos(np.clip(3 - t, 0, 1) * hp), xb))
        y = np.where(t < 1, rP * np.sin(np.clip(t, 0, 1) * hp), np.where(t > 2, rT * np.sin(np.clip(3 - t, 0, 1) * hp), yb))
        return np.stack([x, y * zn, L.z(x)], -1)

    # ── powierzchnia ──
    def _S0(s, t, v):
        t, v = np.broadcast_arrays(np.asarray(t, float), np.asarray(v, float)); sh = t.shape; t, v = t.ravel(), np.clip(v.ravel(), 0, s.K - 1)
        tu, iu = np.unique(t, return_inverse=True); iu = iu.ravel(); P = s.linie(tu)[:, iu]; n = len(t); I = np.arange(n)
        dl = np.linalg.norm(P[1:] - P[:-1], axis=-1) + 1e-9
        r = A(*[L.r for L in s.L])[:, None]
        # ile odcinka zabiera zaokrąglenie z dołu i z góry
        ad = np.concatenate([np.minimum(r[1:] / dl, .45), np.full((1, n), .1)]); ad = np.concatenate([np.full((1, n), .1), ad[:-1]])      # w stronę linii niższej
        ag = np.concatenate([np.minimum(r[:-1] / dl, .45), np.full((1, n), .1)])                                                     # w stronę linii wyższej
        ag[0] = .1
        k = np.minimum(np.floor(v).astype(int), s.K - 2); f = v - k
        out = np.empty((n, 3))
        m = f <= .25                                                       # zaokrąglenie dolnej linii pasa, druga połowa
        def luk(K, u):                                                     # u 0…1 przez całe załamanie linii K
            Kd, Kg = np.maximum(K - 1, 0), np.minimum(K + 1, s.K - 1); a = P[K, I] + (P[Kd, I] - P[K, I]) * ad[K, I][:, None]; c = P[K, I] + (P[Kg, I] - P[K, I]) * ag[K, I][:, None]
            u = u[:, None]; q = (1 - u) ** 2 * a + 2 * u * (1 - u) * P[K, I] + u * u * c
            dol, gora = (K == 0)[:, None], (K == s.K - 1)[:, None]
            q = np.where(dol, P[K, I] + (c - P[K, I]) * np.clip(2 * u - 1, 0, 1), q); return np.where(gora, a + (P[K, I] - a) * np.clip(2 * u, 0, 1), q)
        g = f >= .75
        q1, q2 = luk(k, .5 + np.clip(f, 0, .25) * 2), luk(k + 1, np.clip(f - .75, 0, .25) * 2)
        a = P[k, I] + (P[k + 1, I] - P[k, I]) * ag[k, I][:, None]; c = P[k + 1, I] + (P[k, I] - P[k + 1, I]) * ad[k + 1, I][:, None]
        u = np.clip((f - .25) / .5, 0, 1); q3 = a + (c - a) * u[:, None]
        b = A(*[L.b for L in s.L])[k]
        if np.any(b):
            e = 1e-3; G = (s.linie(tu + e) - s.linie(tu - e))[:, iu]; w = norm(np.cross(G[k, I] + G[k + 1, I], P[k + 1, I] - P[k, I])); q3 = q3 + w * (b * 16 * u * u * (1 - u) ** 2)[:, None]
        out = np.where(m[:, None], q1, np.where(g[:, None], q2, q3))
        return out.reshape(sh + (3,))

    def _n(s, S, t, v):
        e, ev = 2e-3, 4e-3; v = np.clip(v, ev, s.K - 1 - ev)
        n = np.cross(S(t + e, v) - S(t - e, v), S(t, v + ev) - S(t, v - ev)); d = np.linalg.norm(n, axis=-1, keepdims=True)
        return np.where(d < 1e-12, A(0, 0, 1), n / np.maximum(d, 1e-12))

    def S(s, t, v):
        t, v = np.broadcast_arrays(np.asarray(t, float), np.asarray(v, float)); P = s._S0(t, v)
        if s.defo:
            N = s._n(s._S0, t, v); P = P + N * sum(f(P, N) for f in s.defo)[..., None]
        return P

    def N(s, t, v):
        t, v = np.broadcast_arrays(np.asarray(t, float), np.asarray(v, float)); n = s._n(s.S, t, v)
        os = (np.abs(t) < 1e-6) | (np.abs(t - 3) < 1e-6); n = np.where(os[..., None], n * A(1, 0, 1), n)
        return norm(n)

    def skala(s, t, v):
        """Metry na jednostkę t i v w punkcie."""
        e = 1e-3; t, v = A(t), A(np.clip(v, .01, s.K - 1.01))
        return np.linalg.norm(s.S(t + e, v) - s.S(t - e, v)) / (2 * e), np.linalg.norm(s.S(t, v + e) - s.S(t, v - e)) / (2 * e)

    def t_dla_x(s, x, v=2.0):
        """t, przy którym powierzchnia na wysokości linii v ma dane x (nadkola wchodzą też na naroża)."""
        if not hasattr(s, '_tx'): s._tx = {}
        if v not in s._tx: T = np.linspace(.02, 2.98, 1800); X = s.S(T, np.full_like(T, v))[:, 0]; s._tx[v] = (np.maximum.accumulate(-X), T)
        X, T = s._tx[v]; return np.interp(-np.asarray(x, float), X, T)

    def v_dla_z(s, t, z, v0=0.0, v1=None):
        """v, przy którym powierzchnia w kolumnie t ma wysokość z (szukane od dołu)."""
        V = np.linspace(v0, s.K - 1 if v1 is None else v1, 240); Z = s.S(np.full_like(V, t), V)[:, 2]
        i = np.argmax(Z >= z); return V[-1] if Z.max() < z else (V[0] if i == 0 else V[i - 1] + (V[i] - V[i - 1]) * (z - Z[i - 1]) / max(Z[i] - Z[i - 1], 1e-9))

    def rama(s, t, v):
        """Układ na powierzchni: punkt, normalna, w tył wzdłuż linii, w górę."""
        P, n = s.S(A(t), A(v))[0], s.N(A(t), A(v))[0]; e = 1e-3
        u = norm(s.S(A(t + e), A(v))[0] - s.S(A(t - e), A(v))[0]); return P, n, u, norm(np.cross(n, u))


class Poszycie:
    """Siatka połowy nadwozia z cechami: malowanie pasów, rowki szczelin, wnęki, otwory, nadkola. Druga połowa to odbicie."""
    def __init__(s, nad, mat='lakier'):
        s.n, s.mat = nad, mat; s.t, s.v = {0.0, 3.0}, {0.0, float(nad.K - 1)}
        s.farby, s.rowki, s.wneki, s.otwory, s.kola = [], [], [], [], []

    def linie_t(s, *t): s.t.update(float(x) for a in t for x in np.ravel(a)); return s
    def linie_x(s, *x): return s.linie_t(*[s.n.tx(np.ravel(a)) for a in x])
    def linie_v(s, *v): s.v.update(float(x) for a in v for x in np.ravel(a)); return s

    def maluj(s, t0, t1, v0, v1, mat, sw=0, ton=0.0, linie=True):
        if linie: s.t.update((float(t0), float(t1))); s.v.update((float(v0), float(v1)))
        s.farby.append((t0, t1, v0, v1, mat, sw, ton)); return s

    def rowek_t(s, t, v0, v1, szer=.009, gl=.012): s.rowki.append(('t', t, v0, v1, szer, gl)); return s
    def rowek_v(s, v, t0, t1, szer=.009, gl=.012): s.rowki.append(('v', v, t0, t1, szer, gl)); return s

    def wneka(s, t0, t1, v0, v1, gl, dno, sciana=None, sw=0, brzeg=None, ton=0.0):
        """Wnęka (gl > 0) albo wypukła płyta (gl < 0). `brzeg`: szerokość skosu ścianki w metrach."""
        s.wneki.append((t0, t1, v0, v1, gl, dno, sciana or dno, sw, abs(gl) * .5 + .002 if brzeg is None else brzeg, ton)); return s

    def dziura(s, t0, t1, v0, v1): s.t.update((float(t0), float(t1))); s.v.update((float(v0), float(v1))); s.otwory.append((t0, t1, v0, v1)); return s

    def nadkole(s, x, z, R, n=2.3, pas=.04, seg=12, wys=.006, mat='grafit'):
        s.kola.append((x, z, R, n, pas, seg, wys, mat)); return s

    def buduj(s, sk, rowki=True, odbij=True, prawa=False):
        """Dodaje nadwozie do siatki `sk`: obie połowy, samą lewą (`odbij=False`) albo samą prawą (`prawa=True`). Zwraca brzegi nadkoli."""
        nd = s.n; T, V, od = set(s.t), set(s.v), sk.znak(); R_ = []; sz_ = {(o, q): sz for o, q, a, b, sz, gl in s.rowki}
        if rowki:
            for o, q, a, b, sz, gl in s.rowki:
                if o == 't':
                    d = sz / 2 / nd.skala(q, (a + b) / 2)[0]; T.update((q - d, q, q + d)); V.update((a, b)); R_.append((o, q, a, b, d, gl))
                else:
                    d = sz / 2 / nd.skala((a + b) / 2, q)[1]; V.update((q - d, q, q + d)); T.update((a, b)); R_.append((o, q, a, b, d, gl))
        W_ = []
        for t0, t1, v0, v1, gl, dno, sc, sw, br, ton in s.wneki:
            st, sv = nd.skala((t0 + t1) / 2, (v0 + v1) / 2); dt, dv = br / st, br / sv
            # na osi pojazdu wnęka przechodzi na drugą połowę bez ścianki
            a0, a1 = (0 if t0 <= 0 else dt), (0 if t1 >= 3 else dt); T.update((t0, t0 + a0, t1 - a1, t1)); V.update((v0, v0 + dv, v1 - dv, v1)); W_.append((t0, t1, v0, v1, a0, a1, dv, gl, dno, sc, sw, ton))
        K_ = []
        for x, z, R, n, pas, seg, wys, mat in s.kola:
            th = np.linspace(0, np.pi, seg + 1); q = x + R * np.cos(th[1:-1]); e = 1e-4
            T.update(nd.t_dla_x(np.concatenate([q, [x + R + e, x + R - 1e-6, x - R + 1e-6, x - R - e, x + R + pas, x - R - pas]])).tolist()); K_.append((x, z, R, n, pas, wys, mat))
        t = s._scal(sorted(T), 1e-7); v = s._scal(sorted(V), 1e-5); xb = nd.S(t, np.full_like(t, min(2.0, nd.K - 1)))[:, 0]; wb = (t >= .15) & (t <= 2.85)
        pasy = np.array(v); n_, m0 = len(t), 0
        VV = np.repeat(pasy[:, None], n_, 1)
        if K_:
            vA, vB = np.zeros(n_), np.zeros(n_)
            for x, z, R, n, pas, wys, mat in K_:
                lk = lambda dx, r: z + r * np.maximum(1 - np.abs(dx / r) ** n, 0) ** (1 / n)
                for i in np.flatnonzero(wb & (np.abs(xb - x) <= R + pas + 1e-6)):
                    dx = xb[i] - x; vB[i] = nd.v_dla_z(t[i], lk(dx, R + pas))
                    if abs(dx) <= R: vA[i] = nd.v_dla_z(t[i], lk(dx, R))
            VV = np.concatenate([vA[None], vB[None], np.maximum(VV, vB[None])]); m0 = 2
        TT = np.repeat(t[None], len(VV), 0)
        # szczelina ma tę samą szerokość w metrach na całej długości, więc jej brzegi idą za miejscową skalą powierzchni
        for o, q0, a, b, d, gl in R_:
            e = 1e-3
            if o == 't':
                i = int(np.argmin(np.abs(t - q0))); sk_ = np.linalg.norm(nd.S(np.full(len(VV), q0 + e), VV[:, i]) - nd.S(np.full(len(VV), q0 - e), VV[:, i]), axis=-1) / (2 * e); dd = sz_[(o, q0)] / 2 / np.maximum(sk_, 1e-3)
                if 0 < i < len(t) - 1: TT[:, i - 1] = q0 - np.minimum(dd, .9 * (q0 - (t[i - 2] if i > 1 else t[i - 1] - 1))); TT[:, i + 1] = q0 + np.minimum(dd, .9 * ((t[i + 2] if i + 2 < len(t) else t[i + 1] + 1) - q0))
            else:
                j = m0 + int(np.argmin(np.abs(pasy - q0))); q1 = np.full(len(t), q0); sk_ = np.linalg.norm(nd.S(t, q1 + e) - nd.S(t, q1 - e), axis=-1) / (2 * e); dd = sz_[(o, q0)] / 2 / np.maximum(sk_, 1e-3)
                if m0 < j < len(VV) - 1: VV[j - 1] = np.maximum(q0 - np.minimum(dd, .9 * (q0 - (pasy[j - m0 - 2] if j - m0 > 1 else 0))), VV[0] if m0 else 0); VV[j + 1] = np.maximum(q0 + np.minimum(dd, .9 * ((pasy[j - m0 + 2] if j - m0 + 2 < len(pasy) else pasy[-1]) - q0)), VV[1] if m0 else 0)
        P, N = nd.S(TT, VV), nd.N(TT, VV)
        P[:, np.abs(t) < 1e-6, 1] = 0; P[:, np.abs(t - 3) < 1e-6, 1] = 0
        D = np.zeros(VV.shape); nm, nn = VV.shape; vc = .5 * (VV[1:] + VV[:-1]); vc = .5 * (vc[:, 1:] + vc[:, :-1]); tc = np.broadcast_to(.5 * (t[1:] + t[:-1]), vc.shape)
        mat = np.full(vc.shape, s.mat, object); sw = np.zeros(vc.shape, object); ton = np.zeros(vc.shape); plaska = np.zeros(vc.shape, bool); jest = np.ones(vc.shape, bool)
        # wiersze pasów rozstrzyga nominalne v (przy nadkolu wiersze są dociśnięte do łuku)
        nom = np.concatenate([np.full(m0, -1.0), pasy]); nc = .5 * (nom[1:] + nom[:-1])[:, None] * np.ones(vc.shape)
        w = lambda a, b, c, d, C=vc: (tc > a) & (tc < b) & (C > c) & (C < d)
        for t0, t1, v0, v1, m, l, tn in s.farby: q = w(t0, t1, v0, v1); mat[q] = m; sw[q] = l; ton[q] = tn
        e = 1e-7
        for t0, t1, v0, v1, a0, a1, dv, gl, dno, sc, l, tn in W_:
            q = w(t0, t1, v0, v1); mat[q] = sc; plaska[q] = True; sw[q] = 0; r = w(t0 + a0 - e, t1 - a1 + e, v0 + dv - e, v1 - dv + e); mat[r] = dno; sw[r] = l; ton[r] = tn; plaska[r] = False
            wt, wv = (t >= t0 + a0 - e) & (t <= t1 - a1 + e), (nom >= v0 + dv - e) & (nom <= v1 - dv + e); D[np.ix_(wv, wt)] = -gl
        for o, q0, a, b, d, gl in R_:
            if o == 't': q = w(q0 - d, q0 + d, a, b); wt, wv = np.abs(t - q0) < 1e-6, (nom >= a - e) & (nom <= b + e)
            else: q = w(a, b, q0 - d, q0 + d); wt, wv = (t >= a - e) & (t <= b + e), np.abs(nom - q0) < 1e-6
            mat[q] = 'czern'; plaska[q] = True; sw[q] = 0; D[np.ix_(wv, wt)] -= gl
        for a, b, c, d in s.otwory: jest &= ~w(a, b, c, d)
        brzegi = []
        if K_:
            x_ = .5 * (xb[1:] + xb[:-1]); mat[0], sw[0] = 'grafit', 0
            for x, z, R, n, pas, wys, mt in K_:
                kol = (np.abs(x_ - x) < R + pas) & (tc[0] > .15) & (tc[0] < 2.85); mat[0, kol] = mt; plaska[0, kol] = False
                kw_ = (np.abs(xb - x) <= R + pas + 1e-6) & wb; D[0, kw_] = wys; D[1, kw_] = wys * .2
                i = np.flatnonzero(wb & (np.abs(xb - x) <= R + 4e-4)); lz = nd.S(np.full(60, t[i[0]]), np.linspace(0, nd.K - 1, 60)); br = []
                for kr, od_ in ((i[0], 1), (i[-1], -1)):
                    vz = np.linspace(min(1.0, nd.v_dla_z(t[kr], z)), nd.v_dla_z(t[kr], z), 5); q = nd.S(np.full(5, t[kr]), vz); br.append(q if od_ > 0 else q[::-1])
                srod = nd.S(t[i[1:-1]], vA[i[1:-1]]); brzegi.append((x, z, R, np.concatenate([br[0], srod, br[1]])))
        P = P + N * D[..., None]
        Q = np.stack([P[:-1, :-1], P[:-1, 1:], P[1:, 1:], P[1:, :-1]], 2); NQ = np.stack([N[:-1, :-1], N[:-1, 1:], N[1:, 1:], N[1:, :-1]], 2)
        pl = norm(np.cross(Q[:, :, 2] - Q[:, :, 0], Q[:, :, 3] - Q[:, :, 1])); NQ = np.where(plaska[..., None, None], pl[:, :, None], NQ)
        for (m, l) in sorted({(a, b) for a, b in zip(mat[jest], sw[jest])}, key=str):      # stała kolejność: ta sama budowa daje te same bajty
            q = jest & (mat == m) & (sw == l); tn = ton[q]
            if m == 'szyba': f = lambda v: np.clip((v - 5.42) / .50, 0, 1) ** 1.6; tn = np.maximum(np.stack([f(VV[:-1, :-1]), f(VV[:-1, 1:]), f(VV[1:, 1:]), f(VV[1:, :-1])], 2), np.where(tc > 1.03, .42, 0)[..., None])[q]      # boczne i tylne szyby ciemniejsze od czołowej
            sk.kw(Q[q], m, NQ[q], l, tn)
        if odbij: sk.odbij(od)
        elif prawa: sk.przerzuc(od)
        s.wynik = dict(t=t, V=VV, P=P, N=N, mat=mat, jest=jest, nom=nom)
        return brzegi

    @staticmethod
    def _scal(x, tol):
        out = [x[0]]
        for a in x[1:]:
            if a - out[-1] > tol: out.append(a)
        return np.array(out)

    # ── części pochodne ──
    def podszewka(s, sk, v0, gr=.03, mat='tapicerka', pomin=('szyba',)):
        """Wewnętrzna strona blachy od pasa okien w górę, bez szyb: przez szybę widać sufit i słupki, nie niebo."""
        w = s.wynik; od = sk.znak(); P = w['P'] - w['N'] * gr; P[:, w['t'] < 1e-6, 1] = 0; P[:, w['t'] > 3 - 1e-6, 1] = 0
        P[..., 1] = np.maximum(P[..., 1], 0)
        Q = np.stack([P[:-1, :-1], P[1:, :-1], P[1:, 1:], P[:-1, 1:]], 2); N = -w['N']; NQ = np.stack([N[:-1, :-1], N[1:, :-1], N[1:, 1:], N[:-1, 1:]], 2)
        q = w['jest'] & (np.minimum(w['V'][:-1, :-1], w['V'][:-1, 1:]) >= v0 - 1e-6) & ~np.isin(w['mat'].astype(str), pomin); sk.kw(Q[q], mat, NQ[q]); sk.odbij(od)

    def spod(s, sk, mat='czern', z=None):
        """Płaskie dno po najniższej linii."""
        nd = s.n; t = np.linspace(0, 3, 25 if sk.lod == 0 else 13 if sk.lod == 1 else 7); p = nd.S(t, np.zeros_like(t)); p[0, 1] = p[-1, 1] = 0; o = p * A(1, 0, 1); od = sk.znak()
        sk.kw(np.stack([p[:-1], o[:-1], o[1:], p[1:]], 1), mat, A(0, 0, -1)); sk.odbij(od)


def wneka_kola(sk, brzegi, gleb=.30, zawin=.03, mat='czern', seg=None):
    """Zawinięcie brzegu nadkola do środka i ciemna komora koła: brzeg przedłużony w głąb, zamknięty ścianą."""
    od = sk.znak()
    for x, z, R, B in brzegi:
        if sk.lod == 0: C = B - A(0, zawin, 0); sk.kw(np.stack([B[1:], B[:-1], C[:-1], C[1:]], 1), 'grafit', wygladz_luk(C, x, z)); B = C
        if sk.lod and len(B) > 9: B = B[np.unique(np.round(np.linspace(0, len(B) - 1, 9)).astype(int))]
        D = B.copy(); D[:, 1] = B[:, 1].min() - gleb; sk.kw(np.stack([B[1:], B[:-1], D[:-1], D[1:]], 1), mat, wygladz_luk(D, x, z))
        c = A(x, D[0, 1], z); sk.tr(np.stack([np.repeat(c[None], len(D) - 1, 0), D[1:], D[:-1]], 1), mat, A(0, 1, 0))
    sk.odbij(od)


def wygladz_luk(C, x, z):
    """Normalne wnętrza nadkola: ku osi koła."""
    n = norm(A(x, 0, z) * A(1, 0, 1) - C * A(1, 0, 1)); return np.stack([n[1:], n[:-1], n[:-1], n[1:]], 1)
