# SIATKI Z PRZEKROJÓW. Wszystkie formy ringu powstają z jednego przepisu: przekrój prowadzony po krzywej, z miękkimi narożami i współrzędnymi w km.
# Bufor zbiera siatki (s, b, z) albo gotowe punkty sceny; `obiekt` robi z nich mesh Blendera z materiałem na ścianę i ostrymi krawędziami z kąta.
import numpy as np

PI = np.pi


def norm(v): v = np.asarray(v, float); return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-12)
def gladko(a, b, x): t = np.clip((np.asarray(x, float) - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)


def krzywa(P, n, zamknieta=False, pot=.5):
    """Krzywa Catmulla-Roma przez punkty P, próbkowana równo po długości (n punktów)."""
    P = np.asarray(P, float)
    Q = np.vstack([P[-1:], P, P[:2]]) if zamknieta else np.vstack([2 * P[:1] - P[1:2], P, 2 * P[-1:] - P[-2:-1]])
    wy = []
    for i in range(1, len(Q) - 2):
        p0, p1, p2, p3 = Q[i - 1:i + 3]; t0 = 0.0; t1 = t0 + np.linalg.norm(p1 - p0) ** pot; t2 = t1 + np.linalg.norm(p2 - p1) ** pot; t3 = t2 + np.linalg.norm(p3 - p2) ** pot
        t = np.linspace(t1, t2, 48, endpoint=False)[:, None]
        a1 = (t1 - t) / (t1 - t0) * p0 + (t - t0) / (t1 - t0) * p1; a2 = (t2 - t) / (t2 - t1) * p1 + (t - t1) / (t2 - t1) * p2; a3 = (t3 - t) / (t3 - t2) * p2 + (t - t2) / (t3 - t2) * p3
        b1 = (t2 - t) / (t2 - t0) * a1 + (t - t0) / (t2 - t0) * a2; b2 = (t3 - t) / (t3 - t1) * a2 + (t - t1) / (t3 - t1) * a3
        wy.append((t2 - t) / (t2 - t1) * b1 + (t - t1) / (t2 - t1) * b2)
    wy = np.vstack(wy + [P[:1] if zamknieta else P[-1:]]); return rowno(wy, n)


def rowno(P, n):
    d = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]); t = np.linspace(0, d[-1], n) if np.ndim(n) == 0 else np.asarray(n) * d[-1]
    return np.stack([np.interp(t, d, P[:, k]) for k in range(P.shape[1])], -1)


def styczne(P, zamknieta=False):
    if zamknieta: return norm(np.roll(P[:-1], -1, 0)[np.r_[0:len(P) - 1, 0]] - np.roll(P[:-1], 1, 0)[np.r_[0:len(P) - 1, 0]])
    return norm(np.gradient(P, axis=0))


def zaokr(pts, r, n=3):
    """Zamknięty wielokąt z zaokrąglonymi narożami. r: liczba albo lista na naroże. Zwraca punkty i numer boku, który się od nich zaczyna."""
    p = np.asarray(pts, float); m = len(p); r = np.broadcast_to(r, m); wy, bok = [], []
    for i in range(m):
        a, b, c = p[i - 1], p[i], p[(i + 1) % m]; u, v = a - b, c - b; lu, lv = np.linalg.norm(u), np.linalg.norm(v); q = min(r[i], lu * .48, lv * .48)
        if q <= 1e-6: wy.append(b[None]); bok += [i]; continue
        t = np.linspace(0, 1, n + 1)[:, None]; k0, k1 = b + u / lu * q, b + v / lv * q; wy.append((1 - t) ** 2 * k0 + 2 * t * (1 - t) * b + t * t * k1); bok += [i] * (n + 1)
    return np.vstack(wy), np.array(bok)


class Bufor:
    def __init__(self): self.P, self.F, self.M, self.UV, self.n = [], [], [], [], 0

    def siec(self, P, mat, uv=None, odwroc=False):
        """Siatka n × m punktów. mat: numer albo tablica na kolumnę (m − 1) lub na oczko (n − 1, m − 1)."""
        P = np.asarray(P, float); n, m = P.shape[:2]; i = np.arange(n * m).reshape(n, m) + self.n
        q = np.stack([i[:-1, :-1], i[1:, :-1], i[1:, 1:], i[:-1, 1:]], -1)
        if odwroc: q = q[..., ::-1]
        if uv is None:
            v = np.concatenate([np.zeros((n, 1)), np.cumsum(np.linalg.norm(np.diff(P, axis=1), axis=-1), 1)], 1); v = np.broadcast_to(v.mean(0), (n, m)) if n > 1 else v
            u = np.concatenate([np.zeros((1, m)), np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=-1), 0)], 0); u = np.broadcast_to(u.mean(1, keepdims=True), (n, m)); uv = np.stack([u, v], -1)
        self.P.append(P.reshape(-1, 3)); self.UV.append(np.asarray(uv, float).reshape(-1, 2)); self.F.append(q.reshape(-1, 4)); self.n += n * m
        self.M.append(np.broadcast_to(np.asarray(mat, int), (n - 1, m - 1)).ravel())

    def wielokat(self, P, mat):
        """Wachlarz od środka: tylko dla kształtów wypukłych i lekko wklęsłych."""
        P = np.asarray(P, float); c = P.mean(0); n = len(P); i = np.arange(n) + self.n; e = P - c; u = norm(e[0]); w = norm(np.cross(e[0], e[n // 3])); v = np.cross(w, u)
        self.P.append(np.vstack([P, c])); self.UV.append(np.column_stack([np.r_[e @ u, 0], np.r_[e @ v, 0]])); j = np.roll(i, -1); self.F.append(np.column_stack([i, j, np.full(n, self.n + n), np.full(n, self.n + n)])); self.M.append(np.full(n, mat)); self.n += n + 1

    def ksztalt(self, C, U, V, S, mat, konce=(None, None), uv0=0.0, odwroc=False):
        """Zamknięty przekrój S (m × 2 albo n × m × 2) prowadzony po C z osiami U, V. mat na odcinek przekroju."""
        C, U, V, S = (np.asarray(q, float) for q in (C, U, V, S)); n = len(C); S = np.broadcast_to(S, (n,) + S.shape[-2:]); S = np.concatenate([S, S[:, :1]], 1)
        P = C[:, None] + U[:, None] * S[..., :1] + V[:, None] * S[..., 1:]
        u = uv0 + np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(C, axis=0), axis=1))]); v = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(S, axis=1), axis=-1).mean(0))])
        self.siec(P, mat, np.stack(np.meshgrid(u, v, indexing='ij'), -1), odwroc)
        for k, i in zip(konce, (0, -1)):
            if k is not None: self.wielokat(P[i, :-1], k)
        return P

    def rura(self, C, r, mat, m=10, U=None):
        C = np.asarray(C, float); T = styczne(C); g = np.array([0, 1.0, 0]) if U is None else np.asarray(U, float); U = norm(np.cross(T, np.broadcast_to(g, T.shape) + T[:, [2, 0, 1]] * 1e-3)); V = np.cross(U, T); a = np.linspace(0, 2 * PI, m, endpoint=False)
        S = np.stack([np.cos(a), np.sin(a)], -1)[None] * np.broadcast_to(np.asarray(r, float), len(C))[:, None, None]; self.ksztalt(C, U, V, S, mat)

    def toczenie(self, C, os, prof, mat, m=48, lo=0.0, hi=2 * PI, ref=None):
        """Profil [(r, h)…] obrócony wokół osi `os` w punkcie C."""
        os = norm(os); p = np.asarray(prof, float); u = norm(np.cross(os, [0, 0, 1.0] if ref is None and abs(os[2]) < .9 else [1.0, 0, 0] if ref is None else ref)); v = np.cross(os, u); a = np.linspace(lo, hi, m + 1)
        P = np.asarray(C, float) + p[None, :, 1:] * os + p[None, :, :1] * (np.cos(a)[:, None, None] * u + np.sin(a)[:, None, None] * v)
        ro = max(p[:, 0].mean(), .05); dl = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]); self.siec(P, mat, np.stack(np.meshgrid(a * ro, dl, indexing='ij'), -1))

    def pudlo(self, a, b, mat, O=None):
        """Prostopadłościan między narożami a i b w osiach (s, b, z)."""
        (x0, y0, z0), (x1, y1, z1) = a, b; q = np.array([[x0, y0], [x1, y0], [x1, y1], [x0, y1]]); self.ksztalt([[0, 0, z0], [0, 0, z1]], [[1, 0, 0]] * 2, [[0, 1, 0]] * 2, q, mat, (mat, mat))

    def przesun(self, f):
        """Przekształca wszystkie punkty funkcją (na przykład z układu ringu do sceny)."""
        self.P = [f(p) for p in self.P]; return self

    def dodaj(self, inny, M=None):
        for P, F, m, uv in zip(inny.P, inny.F, inny.M, inny.UV):
            Q = P if M is None else P @ np.asarray(M)[:3, :3].T + np.asarray(M)[:3, 3]; self.P.append(Q); self.F.append(F - 0 + 0); self.M.append(m); self.UV.append(uv)
        # numery ścian liczą się od początku tamtego bufora
        k = len(inny.F)
        for i in range(k): self.F[-k + i] = self.F[-k + i] + self.n
        self.n += inny.n; return self

    def trojkaty(self): F = np.vstack(self.F); return int(np.sum(np.where(F[:, 2] == F[:, 3], 1, 2)))


def obiekt(nazwa, B, materialy, kat=32.0, gladkie=True):
    """Bufor → obiekt Blendera. Punkty o tym samym miejscu są zespawane, krawędzie ostrzejsze niż `kat` zostają ostre."""
    import bpy
    P, F, M, UV = np.vstack(B.P), np.vstack(B.F), np.concatenate(B.M), np.vstack(B.UV)
    skala = max(np.abs(P).max(), 1.0); k = np.round(P / (2e-7 * skala + 2e-6)).astype(np.int64); _, pierw, odw = np.unique(k, axis=0, return_index=True, return_inverse=True); odw = odw.ravel()
    G = odw[F]; dl = np.full(len(F), 4); tr = F[:, 2] == F[:, 3]; dl[tr] = 3
    zle = (G[:, 0] == G[:, 1]) | (G[:, 1] == G[:, 2]) | (~tr & ((G[:, 2] == G[:, 3]) | (G[:, 3] == G[:, 0]))) | (tr & (G[:, 2] == G[:, 0])); zlozone = zle & ~tr
    # czworokąt ze zlepionym bokiem zostaje trójkątem
    F2, G2 = F.copy(), G.copy()
    for a, b in ((0, 1), (1, 2), (3, 0)):
        w = zlozone & (G[:, a] == G[:, b]); por = [q for q in range(4) if q != b]; F2[w, :3] = F[w][:, por]; G2[w, :3] = G[w][:, por]; dl[w] = 3
    w = zlozone & (G[:, 2] == G[:, 3]); dl[w] = 3
    ok = (G2[:, 0] != G2[:, 1]) & (G2[:, 1] != G2[:, 2]) & (G2[:, 2] != G2[:, 0]); F2, G2, M, dl = F2[ok], G2[ok], M[ok], dl[ok]
    maska = np.arange(4)[None] < dl[:, None]; petle, uvp = G2[maska], F2[maska]
    me = bpy.data.meshes.new(nazwa); me.vertices.add(len(pierw)); me.vertices.foreach_set('co', P[pierw].astype('f4').ravel()); me.loops.add(len(petle)); me.loops.foreach_set('vertex_index', petle.astype('i4')); me.polygons.add(len(dl)); me.polygons.foreach_set('loop_start', np.concatenate([[0], np.cumsum(dl)[:-1]]).astype('i4'))
    uvl = me.uv_layers.new(name='km'); uvl.data.foreach_set('uv', UV[uvp].astype('f4').ravel())
    uzyte = np.unique(M); nr = np.zeros(max(uzyte) + 1, int); nr[uzyte] = np.arange(len(uzyte)); me.polygons.foreach_set('material_index', nr[M].astype('i4'))
    for m in uzyte: me.materials.append(materialy[m])
    me.update(calc_edges=True); me.validate(clean_customdata=False)
    if gladkie:
        me.polygons.foreach_set('use_smooth', np.ones(len(me.polygons), bool)); me.set_sharp_from_angle(angle=np.radians(kat))
    return bpy.data.objects.new(nazwa, me)
