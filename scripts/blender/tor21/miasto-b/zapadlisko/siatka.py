# ZAPADLISKO · zbieracz trójkątów w czystym numpy. Narożniki po trzy, metry, osie (x wzdłuż, y w głąb, z w górę); iloczyn (b − a) × (c − a)
# liczony na liczbach wskazuje na zewnątrz (umowa „zestaw.py”). Barwa = (r, g, b, kod powierzchni). `luna` = natężenie światła lamp (r, g, b).
import math
import numpy as np

PI = math.pi
_Z = np.array([0., 0., 1.])


def los(*a): return np.random.default_rng([abs(int(q)) for q in a])
def barwa(c, k): return (c[0] * k, c[1] * k, c[2] * k, c[3])
def mieszaj(a, b, w): return tuple(a[i] * (1 - w) + b[i] * w for i in range(3)) + (a[3],)
def gladko(a, b, x): q = np.clip((np.asarray(x, float) - a) / (b - a), 0, 1); return q * q * (3 - 2 * q)
def jedn(v): v = np.asarray(v, float); return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-12)
def obrot(kat): c, s = math.cos(kat), math.sin(kat); return np.array([[c, -s, 0], [s, c, 0], [0, 0, 1.]])
def okrag(r, n=24, x=0.0, y=0.0, a=1.0, b=1.0, od=0.0): f = np.arange(n) * 2 * PI / n + od; return np.stack([x + a * r * np.cos(f), y + b * r * np.sin(f)], 1)
def prostokat(sx, sy, x=0.0, y=0.0, kat=0.0, faza=0.0):
    """Obrys przeciwnie do ruchu wskazówek zegara; `faza` ścina rogi."""
    a, b, f = sx / 2, sy / 2, min(faza, sx * .49, sy * .49); p = np.array([(-a, -b), (a, -b), (a, b), (-a, b)] if f <= 0 else [(-a + f, -b), (a - f, -b), (a, -b + f), (a, b - f), (a - f, b), (-a + f, b), (-a, b - f), (-a, -b + f)]); c, s = math.cos(kat), math.sin(kat); return p @ np.array([[c, s], [-s, c]]) + (x, y)
def owal(sx, sy, n=20, x=0.0, y=0.0, p=3.2, kat=0.0):
    f = np.arange(n) * 2 * PI / n + PI / n; c, s = np.cos(f), np.sin(f); q = np.stack([sx / 2 * np.sign(c) * np.abs(c) ** (2 / p), sy / 2 * np.sign(s) * np.abs(s) ** (2 / p)], 1); k, w = math.cos(kat), math.sin(kat); return q @ np.array([[k, w], [-w, k]]) + (x, y)
def odsun(P, d):
    """Obrys zamknięty (przeciwny do zegara) odsunięty na zewnątrz o d."""
    P = np.asarray(P, float); a, b = np.roll(P, 1, 0), np.roll(P, -1, 0); n0, n1 = P - a, b - P; n0, n1 = (jedn(np.stack([q[:, 1], -q[:, 0]], 1)) for q in (n0, n1)); m = jedn(n0 + n1); return P + m * (d / np.maximum((m * n0).sum(1), .35))[:, None]
def bezier(a, b, c, n=12): t = np.linspace(0, 1, n)[:, None]; return (1 - t) ** 2 * np.asarray(a, float) + 2 * t * (1 - t) * np.asarray(b, float) + t * t * np.asarray(c, float)


def _uszy(P):
    """Trójkąty wielokąta prostego (obrys przeciwny do zegara): obcinanie uszu."""
    P = np.asarray(P, float); n = len(P); d = np.roll(P, -1, 0) - P; e = np.roll(d, -1, 0)
    if (d[:, 0] * e[:, 1] - d[:, 1] * e[:, 0] >= -1e-9).all(): return np.array([(0, i, i + 1) for i in range(1, n - 1)])
    k, W = list(range(n)), []
    while len(k) > 3:
        m = len(k); ok = False
        for i in range(m):
            a, b, c = k[i - 1], k[i], k[(i + 1) % m]; A, B, C = P[a], P[b], P[c]; q = (B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0])
            if q <= 1e-9: continue
            r = P[[j for j in k if j not in (a, b, c)]]; f = lambda U, V: (V[0] - U[0]) * (r[:, 1] - U[1]) - (V[1] - U[1]) * (r[:, 0] - U[0])
            if len(r) and ((f(A, B) >= 0) & (f(B, C) >= 0) & (f(C, A) >= 0)).any(): continue
            W.append((a, b, c)); k.pop(i); ok = True; break
        if not ok: k.pop(int(np.argmin([abs((P[k[i]][0] - P[k[i - 1]][0]) * (P[k[(i + 1) % m]][1] - P[k[i - 1]][1]) - (P[k[i]][1] - P[k[i - 1]][1]) * (P[k[(i + 1) % m]][0] - P[k[i - 1]][0])) for i in range(m)])))
    if len(k) == 3 and (P[k[1]][0] - P[k[0]][0]) * (P[k[2]][1] - P[k[0]][1]) - (P[k[1]][1] - P[k[0]][1]) * (P[k[2]][0] - P[k[0]][0]) > 0: W.append(tuple(k))      # prawie prosta reszta potrafi wyjść odwrócona
    return np.array(W)


class S:
    """Zbieracz. Każda metoda oddaje self, więc da się łączyć. `p` — bieżący poziom szczegółów, tylko dla wygody autora modelu."""
    def __init__(self, p=0): self.p, self._p, self._n, self._c, self._l = p, [], [], [], []

    def tr(self, T, kol, N=None, luna=None):
        """Trójkąty (n, 3, 3); barwa na całość, na trójkąt albo na narożnik (n, 3, 4); normalne z nawinięcia albo (n, 3, 3)."""
        T = np.asarray(T, float).reshape(-1, 3, 3)
        if not len(T): return self
        n = len(T); k = np.asarray(kol, float); k = np.broadcast_to(k if k.ndim == 3 else k[:, None] if k.ndim == 2 else k, (n, 3, 4)); w = np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]); d = np.linalg.norm(w, axis=1); ok = d > 1e-4
        N = np.broadcast_to((w / np.maximum(d, 1e-12)[:, None])[:, None], (n, 3, 3)) if N is None else np.asarray(N, float).reshape(-1, 3, 3)
        self._p.append(T[ok]); self._n.append(N[ok]); self._c.append(k[ok].copy()); l = np.zeros((n, 3, 3)) if luna is None else np.broadcast_to(np.asarray(luna, float), (n, 3, 3)); self._l.append(l[ok].copy()); return self

    def cz(self, Q, kol, N=None):
        """Czworokąty (n, 4, 3) nawinięte tak, że normalna wychodzi na zewnątrz. Barwa: na całość, ścianę (n, 4) albo narożnik (n, 4, 4)."""
        Q = np.asarray(Q, float).reshape(-1, 4, 3); k = np.asarray(kol, float); n = len(Q); i, j = [0, 1, 2], [0, 2, 3]; k = np.broadcast_to(k if k.ndim == 3 else k[:, None] if k.ndim == 2 else k, (n, 4, 4)); N = None if N is None else np.asarray(N, float).reshape(-1, 4, 3)
        return self.tr(np.concatenate([Q[:, i], Q[:, j]]), np.concatenate([k[:, i], k[:, j]]), None if N is None else np.concatenate([N[:, i], N[:, j]]))

    def plat(self, P, kol, gladko=True, odwroc=False, zamk_u=False, zamk_v=False, bierz=None):
        """Powierzchnia z siatki punktów (m, k, 3): normalna = d/dv × d/du … po `odwroc` przeciwna. Barwa: jedna, na oczko (m − 1, k − 1, 4) albo na punkt (m, k, 4)."""
        P = np.asarray(P, float); m, k = P.shape[:2]; kol = np.asarray(kol, float); pkt = kol.ndim == 3 and kol.shape[:2] == (m, k); ocz = kol.ndim == 3 and not pkt
        def zw(A):
            if zamk_u: A = np.concatenate([A, A[:1]], 0)
            if zamk_v: A = np.concatenate([A, A[:, :1]], 1)
            return A
        G = None
        if gladko:
            f = lambda A, os, z: (np.roll(A, -1, os) - np.roll(A, 1, os)) if z else np.gradient(A, axis=os); G = jedn(np.cross(f(P, 1, zamk_v), f(P, 0, zamk_u))); G = -G if odwroc else G; G = zw(G)
        K = zw(kol) if pkt else None; P = zw(P); r = lambda A: np.stack([A[:-1, :-1], A[:-1, 1:], A[1:, 1:], A[1:, :-1]], 2).reshape(-1, 4, A.shape[-1]); Q = r(P); N = None if G is None else r(G); c = r(K) if pkt else kol.reshape(-1, 4) if ocz else kol
        if odwroc: Q = Q[:, ::-1]; N = None if N is None else N[:, ::-1]; c = c[:, ::-1] if pkt else c
        if bierz is not None: b = np.asarray(bierz).ravel(); Q = Q[b]; N = None if N is None else N[b]; c = c[b] if np.ndim(c) > 1 else c
        return self.cz(Q, c, N)

    def pasmo(self, A, B, kol, zamk=True, kat=0.0):
        """Ściana między obrysem A (dół) i B (góra), obrys przeciwny do zegara → normalna na zewnątrz. `kat` — do ilu stopni krawędź jest gładka."""
        A, B = np.asarray(A, float), np.asarray(B, float); A1, B1 = np.roll(A, -1, 0), np.roll(B, -1, 0)
        if not zamk: A, A1, B, B1 = A[:-1], A1[:-1], B[:-1], B1[:-1]
        Q = np.stack([A, A1, B1, B], 1); N = None
        if kat:
            w = jedn(np.cross(A1 - A, B - A) + np.cross(A1 - B1, A1 - A) * 0 + 1e-12); po, na = np.roll(w, 1, 0), np.roll(w, -1, 0); c = math.cos(math.radians(kat)); g = lambda q, brzeg: jedn(np.where((((q * w).sum(1) > c) & ~brzeg)[:, None], w + q, w)); n = len(w); b0, b1 = np.zeros(n, bool), np.zeros(n, bool)
            if not zamk: b0[0] = b1[-1] = True
            L, P_ = g(po, b0), g(na, b1); N = np.stack([L, P_, P_, L], 1)
        return self.cz(Q, kol, N)

    def denko(self, obrys, z, kol, dol=False):
        """Pozioma płyta w obrysie (n × 2) przeciwnym do zegara."""
        o = np.asarray(obrys, float); T = _uszy(o); P = np.column_stack([o[:, :2], np.broadcast_to(np.asarray(z, float), (len(o),))]); T = T[:, ::-1] if dol else T; return self.tr(P[T], kol)

    def slup(self, obrys, z0, z1, bok, wierzch=None, dol=None, zwez=1.0, kat=0.0, os=None):
        """Wyciągnięty obrys. `zwez` — skala góry względem środka."""
        o = np.asarray(obrys, float); s = o.mean(0) if os is None else np.asarray(os, float); g = s + (o - s) * zwez; self.pasmo(np.column_stack([o, np.full(len(o), z0)]), np.column_stack([g, np.full(len(o), z1)]), bok, True, kat)
        if wierzch is not False: self.denko(g, z1, bok if wierzch is None else wierzch)
        if dol is not None: self.denko(o, z0, dol, True)
        return self

    def pudlo(self, x, y, z, sx, sy, sz, bok, wierzch=None, dol=None, kat=0.0, faza=0.0, zwez=1.0): return self.slup(prostokat(sx, sy, x, y, kat, faza), z, z + sz, bok, wierzch, dol, zwez, os=(x, y))

    def pudla(self, S_, W, bok, wierzch=None, kat=None, dol=None, bez_boku=()):
        """Wiele pudeł naraz: S_ (n × 3) środek spodu, W (n × 3) wymiary, barwy na pudełko albo wspólne."""
        S_, W = np.atleast_2d(np.asarray(S_, float)), np.atleast_2d(np.asarray(W, float)); n = max(len(S_), len(W)); S_, W = np.broadcast_to(S_, (n, 3)), np.broadcast_to(W, (n, 3)); k = np.broadcast_to(0.0 if kat is None else np.asarray(kat, float), (n,)); f = lambda c: np.broadcast_to(np.asarray(c, float), (n, 4)); e = np.array([(-.5, -.5), (.5, -.5), (.5, .5), (-.5, .5)])
        a = e[None] * W[:, None, :2]; r = np.stack([a[..., 0] * np.cos(k)[:, None] - a[..., 1] * np.sin(k)[:, None], a[..., 0] * np.sin(k)[:, None] + a[..., 1] * np.cos(k)[:, None]], -1) + S_[:, None, :2]; A = np.concatenate([r, np.broadcast_to(S_[:, None, 2:], (n, 4, 1))], 2); B = A + _Z * W[:, None, 2:]
        for i in range(4):
            if i not in bez_boku: self.cz(np.stack([A[:, i], A[:, (i + 1) % 4], B[:, (i + 1) % 4], B[:, i]], 1), f(bok))
        if wierzch is not False: self.cz(B, f(bok if wierzch is None else wierzch))
        if dol is not None: self.cz(A[:, ::-1], f(dol))
        return self

    def toczona(self, prof, s=(0, 0, 0), n=24, a=1.0, b=1.0, kat=0.0, zalam=35.0, dno=None, wiek=None, od=0.0, do=2 * PI):
        """Bryła obrotowa: prof = [(r, z, barwa pasma do następnego punktu)…] od dołu. Krawędzie profilu ostrzejsze niż `zalam` zostają ostre."""
        pr = np.array([(q[0], q[1]) for q in prof], float); pelna = do - od > 6.28; f = np.linspace(od, do, n + 1); k, w = math.cos(kat), math.sin(kat); u, v = a * np.cos(f), b * np.sin(f); K = np.stack([u * k - v * w, u * w + v * k], 1); nu, nv = np.cos(f) / a, np.sin(f) / b; NK = jedn(np.stack([nu * k - nv * w, nu * w + nv * k], 1))
        d = np.diff(pr, axis=0); m = jedn(np.stack([d[:, 1], -d[:, 0]], 1)); c = math.cos(math.radians(zalam)); s = np.asarray(s, float)
        for i in range(len(d)):
            if len(prof[i]) < 3 or prof[i][2] is None: continue
            m0 = jedn(m[i] + m[i - 1]) if i and (m[i] @ m[i - 1]) > c else m[i]; m1 = jedn(m[i] + m[i + 1]) if i + 1 < len(d) and (m[i] @ m[i + 1]) > c else m[i]; R = lambda j: np.column_stack([K * pr[j, 0], np.full(n + 1, pr[j, 1])]) + s; N = lambda q: np.column_stack([NK * q[0], np.full(n + 1, q[1])]); A, B, NA, NB = R(i), R(i + 1), N(m0), N(m1)
            self.cz(np.stack([A[:-1], A[1:], B[1:], B[:-1]], 1), prof[i][2], np.stack([NA[:-1], NA[1:], NB[1:], NB[:-1]], 1))
        if wiek is not None and pr[-1, 0] > 0: self.denko(K[:-1] * pr[-1, 0] + s[:2], pr[-1, 1] + s[2], wiek)
        if dno is not None and pr[0, 0] > 0: self.denko(K[:-1] * pr[0, 0] + s[:2], pr[0, 1] + s[2], dno, True)
        return self

    def rura(self, P, r, kol, n=6, konce=False, zamk=False, splaszcz=1.0, gora=None):
        """Rura po łamanej P (m × 3) o promieniu r (liczba albo na punkt); barwa jedna albo na odcinek (m − 1, 4)."""
        P = np.asarray(P, float); T = jedn(np.roll(P, -1, 0) - np.roll(P, 1, 0)) if zamk else jedn(np.gradient(P, axis=0)); h = np.asarray(_Z if gora is None else gora, float); U = np.cross(T, h); m = np.linalg.norm(U, axis=1, keepdims=True); U = np.where(m > .05, U / np.maximum(m, 1e-9), np.array([1., 0, 0]) - T * T[:, :1]); U = jedn(U); W = np.cross(U, T); f = np.arange(n) * 2 * PI / n; r = np.broadcast_to(np.asarray(r, float), (len(P),))
        K = np.cos(f)[None, :, None] * U[:, None] + splaszcz * np.sin(f)[None, :, None] * W[:, None]; Q = P[:, None] + r[:, None, None] * K; k = np.asarray(kol, float); k = np.broadcast_to(k[:, None], (len(k), n, 4)) if k.ndim == 2 else k; self.plat(Q, k, n > 4, True, zamk, True)
        if konce and not zamk:
            for j, z in ((0, -1), (-1, 1)): q = Q[j]; c = kol if np.ndim(kol) == 1 else kol[j]; t = np.stack([np.broadcast_to(P[j], q.shape), q, np.roll(q, -1, 0)], 1); w = np.cross(t[0, 1] - t[0, 0], t[0, 2] - t[0, 0]) @ T[j]; self.tr(t if w * z > 0 else t[:, ::-1], c)
        return self

    def dodaj(self, q, t=(0, 0, 0), kat=0.0, sk=1.0, lustro=False, M=None):
        """Dokłada inny zbieracz: skala (liczba albo trzy), obrót wokół Z, przesunięcie; `lustro` odbija w X (i poprawia nawinięcie)."""
        for p, n, c, l in zip(q._p, q._n, q._c, q._l): self._wstaw(p, n, c, l, t, kat, sk, lustro, M)
        return self

    def _wstaw(self, p, n, c, l, t, kat, sk, lustro, M=None):
        s = np.broadcast_to(np.asarray(sk, float), (3,)).copy()
        if lustro: s[0] *= -1
        R = obrot(kat) if M is None else np.asarray(M, float); p2 = (p * s) @ R.T + np.asarray(t, float); n2 = jedn((n / s) @ R.T)
        if s.prod() < 0: p2, n2, c, l = p2[:, ::-1], n2[:, ::-1], c[:, ::-1], l[:, ::-1]
        self._p.append(p2); self._n.append(n2); self._c.append(c.copy()); self._l.append(l.copy())

    def wiele(self, q, miejsca):
        """Kopie zbieracza: miejsca (n × 4…5): x, y, z, kąt [rad], skala."""
        for m in np.atleast_2d(miejsca): self.dodaj(q, m[:3], m[3], m[4] if len(m) > 4 else 1.0)
        return self

    def odksztalc(self, f, h=.5):
        """Przesuwa narożniki przez f(P (n, 3)) → (n, 3); normalne przez różnice skończone."""
        P, N, C, L = self.tab(); a = P.reshape(-1, 3); n = N.reshape(-1, 3); u = jedn(np.cross(n, np.where(np.abs(n[:, :1]) < .7, [[1., 0, 0]], [[0, 1., 0]]))); v = np.cross(n, u); p0 = f(a); nu = np.cross(f(a + u * h) - p0, f(a + v * h) - p0); T = p0.reshape(-1, 3, 3); nu = jedn(nu).reshape(-1, 3, 3)
        z = np.einsum('ij,ij->i', np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]), nu.mean(1)) < 0      # drzazga po wygięciu przechodzi na drugą stronę
        T[z] = T[z][:, ::-1]; nu[z] = nu[z][:, ::-1]; C, L = C.copy(), L.copy(); C[z] = C[z][:, ::-1]; L[z] = L[z][:, ::-1]; self._p, self._n, self._c, self._l = [T], [nu], [C], [L]; return self

    def przemaluj(self, f):
        """Barwy i łuna przez f(P, N, C, L) na narożnikach spłaszczonych (n, k) → (C, L)."""
        P, N, C, L = self.tab(); c, l = f(P.reshape(-1, 3), N.reshape(-1, 3), C.reshape(-1, 4), L.reshape(-1, 3)); self._p, self._n, self._c, self._l = [P], [N], [np.asarray(c).reshape(-1, 3, 4)], [np.asarray(l).reshape(-1, 3, 3)]; return self

    def tab(self):
        if not self._p: return np.zeros((0, 3, 3)), np.zeros((0, 3, 3)), np.zeros((0, 3, 4)), np.zeros((0, 3, 3))
        if len(self._p) > 1: self._p, self._n, self._c, self._l = ([np.concatenate(q)] for q in (self._p, self._n, self._c, self._l))
        return self._p[0], self._n[0], self._c[0], self._l[0]

    def rozdrob(self, maks, krokow=5):
        """Dzieli krawędzie dłuższe niż `maks` na pół (sąsiednie trójkąty tak samo, więc bez szczelin). Kody i barwy bez zmian."""
        T = [q.reshape(-1, 3, q.shape[-1]) for q in self.tab()]
        for _ in range(krokow):
            P = T[0]; d = np.stack([np.linalg.norm(P[:, (i + 1) % 3] - P[:, i], axis=1) for i in range(3)], 1); m = d > maks; ile = m.sum(1)
            if not ile.any(): break
            W = [[q[ile == 0]] for q in T]
            for n in (1, 2, 3):
                w = ile == n
                if not w.any(): continue
                k = (np.argmax(m[w] if n == 1 else ~m[w], 1) if n < 3 else np.zeros(w.sum(), int))[:, None] + np.arange(3); k %= 3; r = np.arange(w.sum())[:, None]
                for q, t in enumerate(T):
                    A = t[w][r, k]; a, b, c = A[:, 0], A[:, 1], A[:, 2]; ab, bc, ca = (a + b) / 2, (b + c) / 2, (c + a) / 2
                    W[q] += [np.stack(x, 1) for x in ([(a, ab, c), (ab, b, c)] if n == 1 else [(a, b, bc), (a, bc, ca), (ca, bc, c)] if n == 2 else [(a, ab, ca), (ab, b, bc), (ca, bc, c), (ab, bc, ca)])]
            T = [np.concatenate(q) for q in W]
        self._p, self._n, self._c, self._l = ([q] for q in T); self._n = [jedn(self._n[0])]; return self

    def przytnij(self, f):
        """Zostawia część, gdzie f(P (n, 3)) ≥ 0; trójkąty na granicy są cięte równo. Oddaje nowy zbieracz."""
        P, N, C, L = self.tab(); w = S(self.p)
        if not len(P): return w
        d = np.asarray(f(P.reshape(-1, 3)), float).reshape(-1, 3); ile = (d >= 0).sum(1); a = ile == 3; w._p.append(P[a]); w._n.append(N[a]); w._c.append(C[a]); w._l.append(L[a])
        for ku in (1, 2):
            m = ile == ku
            if not m.any(): continue
            k = np.argmax((d[m] >= 0) if ku == 1 else (d[m] < 0), 1)[:, None] + np.arange(3); k %= 3; r = np.arange(m.sum())[:, None]; D = d[m][r, k]; T = [q[m][r, k] for q in (P, N, C, L)]; u = (D[:, 0] / (D[:, 0] - D[:, 1]))[:, None]; v = (D[:, 0] / (D[:, 0] - D[:, 2]))[:, None]; B = [t[:, 0] + (t[:, 1] - t[:, 0]) * u for t in T]; E = [t[:, 0] + (t[:, 2] - t[:, 0]) * v for t in T]
            B[2][:, 3] = E[2][:, 3] = T[2][:, 0, 3]
            tr = [(0, 'B', 'E')] if ku == 1 else [('B', 1, 2), ('B', 2, 'E')]; g = lambda q, i: B[q] if i == 'B' else E[q] if i == 'E' else T[q][:, i]
            for t in tr: X = [np.stack([g(q, i) for i in t], 1) for q in range(4)]; A = np.linalg.norm(np.cross(X[0][:, 1] - X[0][:, 0], X[0][:, 2] - X[0][:, 0]), axis=1) > 1e-3; w._p.append(X[0][A]); w._n.append(jedn(X[1][A])); w._c.append(X[2][A]); w._l.append(X[3][A])
        return w

    @property
    def ile(self): return sum(map(len, self._p))

    def siatka(self, przesun=(0, 0, 0)):
        """Słownik umowy: poz, nor, kol, uv (brak) i luna."""
        P, N, C, L = self.tab(); return dict(poz=(P - np.asarray(przesun, float)).reshape(-1, 3).astype(np.float32), nor=N.reshape(-1, 3).astype(np.float32), kol=C.reshape(-1, 4).astype(np.float32), uv=None, luna=L.reshape(-1, 3).astype(np.float32))


def wygnij(R):
    """Prosty model (x wzdłuż, y w głąb) na łuk o promieniu R; środek krzywizny leży po stronie −Y (przepaść)."""
    return lambda P: np.column_stack([(R + P[:, 1]) * np.sin(P[:, 0] / R), (R + P[:, 1]) * np.cos(P[:, 0] / R) - R, P[:, 2]])


def tafla(nazwa_albo_kod, Q, U=None):
    """Pojedynczy arkusz (ekran albo szyba): czworokąty (n, 4, 3) i UV (n, 4, 2) → siatka umowy."""
    Q = np.asarray(Q, float).reshape(-1, 4, 3); s = S().cz(Q, nazwa_albo_kod).siatka()
    if U is not None: U = np.asarray(U, float).reshape(-1, 4, 2); s['uv'] = np.concatenate([U[:, [0, 1, 2]], U[:, [0, 2, 3]]]).reshape(-1, 2).astype(np.float32)
    return s
