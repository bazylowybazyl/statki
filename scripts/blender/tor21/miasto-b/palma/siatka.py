# PALMA · zbieracz siatek w czystym numpy. Osie modelu: +X wzdłuż, +Y w głąb (g), +Z góra; na zewnątrz lica patrzy −Y.
# Każda powierzchnia dostaje normalną wprost, a kolejność narożników wynika z normalnej, więc żadna ściana nie wychodzi tyłem.
import math
import numpy as np

# ── Paleta (barwy liniowe + kod powierzchni) ── jak w projekcie palmy i we wspólnym stylu
BIEL, JASNY, KREM = (.80, .77, .70, 0.), (.80, .77, .70, 0.), (.58, .53, .43, 0.)
PIASEK, PIASKOWIEC, SPOD = (.78, .66, .47, 0.), (.50, .385, .255, 0.), (.30, .285, .26, 0.)
DREWNO, MOSIADZ, KAMIEN = (.235, .135, .068, 0.), (.40, .25, .08, .17), (.43, .40, .345, 0.)
OKNA = (.02, .03, .04, .35)
ZIELEN, ZWIS, OGROD, TRAWA = (.060, .125, .030, 0.), (.055, .135, .030, 0.), (.050, .118, .026, 0.), (.075, .150, .036, 0.)
KWIATY = ((.55, .10, .16, 0.), (.62, .30, .06, 0.), (.48, .16, .42, 0.))
TON, SKALA = (.045, .300, .330, 0.), (.36, .34, .30, 0.)
WODA, WODA_C = (.050, .400, .420, .52), (.020, .270, .330, .52)
LINIA, CIEPLE, CIEPLE2 = (1.0, .57, .22, .81), (1.0, .56, .20, .81), (.50, .27, .09, .81)
TKANINY = ((.72, .68, .60, 0.), (.62, .13, .065, 0.), (.045, .30, .33, 0.), (.66, .40, .10, 0.))


def los(*z): return np.random.default_rng([2024, *map(int, z)])
def barwa(c, k): return (c[0] * k, c[1] * k, c[2] * k, c[3])
def jedn(v): v = np.asarray(v, float); return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-12)


class Siatka:
    def __init__(self): self.P, self.N, self.C = [], [], []

    @property
    def ile(self): return sum(len(p) for p in self.P)

    def trojkaty(self, T, c, n):
        """T (m, 3, 3); n: (3,), (m, 3) albo (m, 3, 3) — kierunek na zewnątrz. Zdegenerowane odpadają."""
        T = np.array(T, float).reshape(-1, 3, 3); m = len(T); n = np.asarray(n, float); n = np.broadcast_to(n if n.ndim != 2 else n[:, None], (m, 3, 3)).copy(); c = np.asarray(c, float); c = np.broadcast_to(c if c.ndim != 2 else c[:, None], (m, 3, 4)).copy()
        g = np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]); d = np.linalg.norm(g, axis=1); b = np.max(np.linalg.norm(T - np.roll(T, 1, 1), axis=2), axis=1); ok = d > 1e-3 * np.maximum(b, .02) * .1 + 1e-5
        zle = (g * n.sum(1)).sum(1) < 0; T[zle], n[zle], c[zle] = T[zle][:, ::-1], n[zle][:, ::-1], c[zle][:, ::-1]
        if ok.any(): self.P.append(T[ok]); self.N.append(jedn(n[ok])); self.C.append(c[ok])

    def czworokaty(self, Q, c, n):
        """Q (m, 4, 3) po obwodzie."""
        Q = np.asarray(Q, float).reshape(-1, 4, 3); m = len(Q); n = np.asarray(n, float); n = np.broadcast_to(n if n.ndim != 2 else n[:, None], (m, 4, 3)); c = np.asarray(c, float); c = np.broadcast_to(c if c.ndim != 2 else c[:, None], (m, 4, 4))
        for i in ((0, 1, 2), (0, 2, 3)): self.trojkaty(Q[:, i], c[:, i], n[:, i])

    def pasmo(self, A, B, c, NA, NB=None):
        """Wstęga między łamanymi A i B (n × 3) z normalnymi na brzegach; c: barwa albo (n − 1, 4)."""
        A, B = np.asarray(A, float), np.asarray(B, float); NA = np.broadcast_to(np.asarray(NA, float), A.shape); NB = NA if NB is None else np.broadcast_to(np.asarray(NB, float), B.shape)
        c = np.asarray(c, float); c = np.broadcast_to(c if c.ndim < 2 else c, (len(A) - 1, 4)); self.czworokaty(np.stack([A[:-1], A[1:], B[1:], B[:-1]], 1), c, np.stack([NA[:-1], NA[1:], NB[1:], NB[:-1]], 1))

    def tafla(self, A, B, ca, cb):
        """Poziome pasmo z przejściem barwy od brzegu A do brzegu B (woda: płycizna → głębia)."""
        A, B = np.asarray(A, float), np.asarray(B, float); n = len(A) - 1; self.czworokaty(np.stack([A[:-1], A[1:], B[1:], B[:-1]], 1), np.broadcast_to(np.array([ca, ca, cb, cb], float), (n, 4, 4)), (0, 0, 1))

    def wielokat(self, P, c, n):
        """Wypukły wielokąt (wachlarz)."""
        P = np.asarray(P, float); self.trojkaty([[P[0], P[i], P[i + 1]] for i in range(1, len(P) - 1)], c, n)

    def pudla(self, S, W, c, kat=0.0, bez='d', wierzch=None):
        """Wiele pudeł: S (n × 3) środek spodu, W (n × 3) wymiary, kat — obrót osi X; `bez` — pomijane ściany z „dglpt” (dół, góra, −x, +x: l p; −y: t, +y: y)."""
        S = np.asarray(S, float).reshape(-1, 3); n = len(S); W = np.broadcast_to(np.asarray(W, float), (n, 3)); k = np.broadcast_to(np.asarray(kat, float), (n,)); ex = np.stack([np.cos(k), np.sin(k), 0 * k], 1); ey = np.stack([-np.sin(k), np.cos(k), 0 * k], 1); ez = np.array([0, 0, 1.])
        r = lambda a, b, z: S + ex * (a * W[:, :1] / 2) + ey * (b * W[:, 1:2] / 2) + ez * (z * W[:, 2:]); c = np.asarray(c, float)
        for zn, q, no in (('p', ((1, -1, 0), (1, 1, 0), (1, 1, 1), (1, -1, 1)), ex), ('l', ((-1, -1, 0), (-1, 1, 0), (-1, 1, 1), (-1, -1, 1)), -ex), ('y', ((-1, 1, 0), (1, 1, 0), (1, 1, 1), (-1, 1, 1)), ey), ('t', ((-1, -1, 0), (1, -1, 0), (1, -1, 1), (-1, -1, 1)), -ey), ('g', ((-1, -1, 1), (1, -1, 1), (1, 1, 1), (-1, 1, 1)), np.broadcast_to(ez, (n, 3))), ('d', ((-1, -1, 0), (1, -1, 0), (1, 1, 0), (-1, 1, 0)), np.broadcast_to(-ez, (n, 3)))):
            if zn not in bez: self.czworokaty(np.stack([r(*w) for w in q], 1), wierzch if zn == 'g' and wierzch is not None else c, no)

    def toczona(self, s, prof, n=10, a=1.0, b=1.0, kat=0.0, od=0.0, do=2 * math.pi):
        """Bryła obrotowa: prof [(promień, z, barwa pasma do następnego)]."""
        pelna = do - od > 6.28; f = np.linspace(od, do, n + 1); u, v = a * np.cos(f), b * np.sin(f); k, q = math.cos(kat), math.sin(kat); K = np.stack([u * k - v * q, u * q + v * k], 1); kn = np.stack([np.cos(f) / a, np.sin(f) / b], 1); kn = jedn(np.stack([kn[:, 0] * k - kn[:, 1] * q, kn[:, 0] * q + kn[:, 1] * k], 1)); s = np.asarray(s, float)
        for (r0, z0, c), (r1, z1, *_) in zip(prof, prof[1:]):
            if c is None: continue
            no = np.column_stack([kn * (z1 - z0), np.full(n + 1, r0 - r1)]); A, B = (np.column_stack([K * r + s[:2], np.full(n + 1, z + s[2])]) for r, z in ((r0, z0), (r1, z1))); self.pasmo(A, B, c, jedn(no))

    def rura(self, S, r, c, n=6, konce=False):
        """Rura po łamanej S; r — promień albo tablica."""
        S = np.asarray(S, float); T = jedn(np.gradient(S, axis=0)); h = np.array([0, 0, 1.]); U = np.cross(T, h); U = np.where(np.linalg.norm(U, axis=1, keepdims=True) > .05, U, np.array([1., 0, 0])); U = jedn(U); W = np.cross(U, T); f = np.linspace(0, 2 * math.pi, n + 1); r = np.broadcast_to(np.asarray(r, float), (len(S),))
        K = np.cos(f)[None, :, None] * U[:, None] + np.sin(f)[None, :, None] * W[:, None]; R = S[:, None] + r[:, None, None] * K
        for i in range(n): self.pasmo(R[:, i], R[:, i + 1], c, K[:, i], K[:, i + 1])
        if konce:
            for e, z in ((0, -1), (-1, 1)): self.wielokat(R[e, :-1], c, T[e] * z)

    def dodaj(self, s, kat=0.0, t=(0, 0, 0), skala=1.0):
        k, q = math.cos(kat), math.sin(kat); M = np.array([[k, q, 0], [-q, k, 0], [0, 0, 1.]])
        for p, n, c in zip(s.P, s.N, s.C): self.P.append(p * skala @ M + np.asarray(t, float)); self.N.append(n @ M); self.C.append(c)

    def przesun(self, t): self.P = [p + np.asarray(t, float) for p in self.P]; return self

    def wynik(self):
        if not self.P: return dict(poz=np.zeros((0, 3), np.float32), nor=np.zeros((0, 3), np.float32), kol=np.zeros((0, 4), np.float32), uv=None)
        k = np.concatenate(self.C).reshape(-1, 4); k = np.clip(k, 0, 1)
        return dict(poz=np.concatenate(self.P).reshape(-1, 3).astype(np.float32), nor=np.concatenate(self.N).reshape(-1, 3).astype(np.float32), kol=k.astype(np.float32), uv=None)


# ── Rzeczy na tarasach ──
def zywoplot(b, P, szer, h, c=ZIELEN, ziarno=0, z=None):
    """Falujący żywopłot po łamanej P (n × 3): przekrój trapezu o losowej wysokości."""
    P = np.asarray(P, float); g = los(5, ziarno, len(P)); T = jedn(np.gradient(P, axis=0) * (1, 1, 0)); B = np.stack([-T[:, 1], T[:, 0], 0 * T[:, 0]], 1); hh = (h * g.uniform(.7, 1.25, len(P)))[:, None] * (0, 0, 1.); s = szer / 2; e = g.uniform(.75, 1.2, len(P))[:, None]
    A0, A1, C1, C0 = P - B * s * e, P - B * s * .62 * e + hh, P + B * s * .62 * e + hh, P + B * s * e; c2 = barwa(c, 1.28); b.pasmo(A0, A1, c, -B + (0, 0, .5)); b.pasmo(A1, C1, c2, (0, 0, 1)); b.pasmo(C1, C0, c, B + (0, 0, .5))
    for i, z in ((0, -1), (-1, 1)): b.czworokaty([[A0[i], A1[i], C1[i], C0[i]]], c, T[i] * z)


def parasol(b, p, r=2.6, h=3.0, c=TKANINY[0], n=6):
    f = np.linspace(0, 2 * math.pi, n + 1); p = np.asarray(p, float); K = np.column_stack([p[0] + r * np.cos(f), p[1] + r * np.sin(f), np.full(n + 1, p[2] + h * .80)]); s = p + (0, 0, h); no = np.column_stack([np.cos(f), np.sin(f), np.full(n + 1, 2.2)])
    b.trojkaty([[K[i], K[i + 1], s] for i in range(n)], c, no[:-1]); b.trojkaty([[K[i], K[i + 1], s] for i in range(0, n)], barwa(c, .55), -no[:-1])


def basen(b, x0, x1, y0, y1, z, brzeg=1.0, c=WODA, n=0.0):
    """Basen prostokątny ze ściętymi rogami: biały brzeg i lustro; z — posadzka."""
    f = min(n or 1.6, (x1 - x0) / 3, (y1 - y0) / 3)
    def ob(d): a, e, q, w, k = x0 - d, x1 + d, y0 - d, y1 + d, f + d * .4; return np.array([(a + k, q), (e - k, q), (e, q + k), (e, w - k), (e - k, w), (a + k, w), (a, w - k), (a, q + k), (a + k, q)])
    W, Z = ob(0), ob(brzeg); p = lambda o, h: np.column_stack([o, np.full(len(o), z + h)]); T = jedn(np.gradient(Z, axis=0)); N = np.column_stack([T[:, 1], -T[:, 0], 0 * T[:, 0]]); b.pasmo(p(Z, 0), p(Z, .55), BIEL, N); b.pasmo(p(Z, .55), p(W, .55), BIEL, (0, 0, 1)); b.wielokat(p(W, .42)[:-1], c, (0, 0, 1))
