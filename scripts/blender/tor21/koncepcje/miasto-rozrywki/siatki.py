# MIASTO ROZRYWKI · zbieracz brył i wspólne kształty. Dwa układy: „plan” (x, g, h) dla rzeczy jedynych i lokalny (X wzdłuż, Y ku kanałowi,
# Z w górę) dla rzeczy powtarzanych. Barwa ściany = (r, g, b, kod powierzchni z CZYTAJ.md).
import math
import numpy as np
import baza
import przyroda as P

# ── Paleta ── góra: porcelana, złoto, ciepłe światło; dół: rdza, mokry beton, neon
PORC, KREM, PIASK = (.74, .70, .62, 0.), (.58, .53, .43, 0.), (.66, .56, .40, 0.)
ZLOTO, MOSIADZ, GRAFIT, STAL = (.52, .335, .13, 0.), (.40, .25, .08, 0.), (.060, .070, .085, 0.), (.21, .24, .27, 0.)
BETON, RDZA, RDZA2, SMOLA, MORSKA = (.155, .150, .142, 0.), (.235, .098, .048, 0.), (.135, .070, .042, 0.), (.022, .024, .028, 0.), (.050, .125, .130, 0.)
OKNA = (.02, .03, .04, .35)
ZIELEN, BASEN = (.060, .125, .030, 0.), (.050, .400, .420, 0.)
CIEPLE, CIEPLE2, KABINA = (1.0, .56, .20, .81), (.50, .27, .09, .81), (.98, .60, .29, .61)
CYJAN, CYJAN2 = (.06, .62, .85, .85), (.03, .26, .36, .85)
ROZ, FIOLET, ZIELONY, CZERWONY, POMAR = (1.0, .045, .38, .81), (.42, .09, 1.0, .81), (.20, .95, .12, .81), (1.0, .045, .03, .81), (1.0, .26, .03, .81)
NEONY = (ROZ, CYJAN, POMAR, ZIELONY, FIOLET, CZERWONY)
EKR = ((.010, .045, .075, .81), (.016, .085, .115, .81), (.010, .045, .075, .81), (.34, .19, .045, .81), (.016, .085, .115, .81), (.26, .22, .16, .81))      # ekrany: nocny granat z morskim i złotem, bez tęczy


def ciag(n, ziarno, lo=5, hi=11):
    """Barwy długiego ekranu: spokojne odcinki po kilka–kilkanaście pól, między nimi wąska ciemna szczelina."""
    L = np.random.default_rng(ziarno); w, i, p = [], 0, -1
    while len(w) < n:
        k = int(L.choice(len(EKR), p=(.24, .30, .16, .10, .14, .06))); k = 1 if k == p else k; p = k; w += [EKR[k]] * int(L.integers(lo, hi) * (.5 if k in (3, 5) else 1)) + [(.03, .035, .045, 0.)]
    return np.array(w[:n])


def barwa(c, k): return (c[0] * k, c[1] * k, c[2] * k, c[3])


class Bryla:
    def __init__(self): self.q, self.c, self.t, self.d = [], [], [], []

    def czworokaty(self, Q, c):
        Q = np.asarray(Q, float).reshape(-1, 4, 3); self.q.append(Q); self.c.append(np.broadcast_to(np.asarray(c, float), (len(Q), 4)))

    def trojkaty(self, T, c):
        T = np.asarray(T, float).reshape(-1, 3, 3); self.t.append(T); self.d.append(np.broadcast_to(np.asarray(c, float), (len(T), 4)))

    def pasmo(self, A, B, c, zamkniete=True):
        """Ściana między dwoma obrysami o tej samej liczbie punktów (n × 3)."""
        A, B = np.asarray(A, float), np.asarray(B, float)
        if zamkniete: A1, B1 = np.roll(A, -1, 0), np.roll(B, -1, 0)
        else: A, A1, B, B1 = A[:-1], A[1:], B[:-1], B[1:]
        self.czworokaty(np.stack([A, A1, B1, B], 1), c)

    def denko(self, A, c):
        A = np.asarray(A, float); s = A.mean(0); self.trojkaty(np.stack([A, np.roll(A, -1, 0), np.broadcast_to(s, A.shape)], 1), c)

    def slup(self, obrys, z0, z1, c, wierzch=None, zwez=1.0, os=(0, 0)):
        """Wyciągnięty obrys (n × 2) od z0 do z1; `zwez` — skala góry względem środka `os`."""
        o = np.asarray(obrys, float); g = np.asarray(os) + (o - np.asarray(os)) * zwez
        A, B = np.column_stack([o, np.full(len(o), z0)]), np.column_stack([g, np.full(len(o), z1)]); self.pasmo(A, B, c); self.denko(B, wierzch or c)

    def pudlo(self, x, y, z, sx, sy, sz, c, wierzch=None, kat=0.0, zwez=1.0):
        """Środek x, y; z = spód; pełne wymiary."""
        a = np.array([(-sx, -sy), (sx, -sy), (sx, sy), (-sx, sy)]) / 2; k, s = math.cos(kat), math.sin(kat); a = a @ np.array([[k, s], [-s, k]]) + (x, y)
        self.slup(a, z, z + sz, c, wierzch, zwez, (x, y))

    def pudla(self, S, W, c, wierzch=None, kat=None):
        """Wiele pudeł naraz: S (n × 3) środek spodu, W (n × 3) wymiary, c (n × 4)."""
        S, W = np.asarray(S, float), np.asarray(W, float); n = len(S); k = np.zeros(n) if kat is None else np.asarray(kat, float); c = np.broadcast_to(np.asarray(c, float), (n, 4)); e = np.array([(-.5, -.5), (.5, -.5), (.5, .5), (-.5, .5)])
        a = e[None] * W[:, None, :2]; r = np.stack([a[..., 0] * np.cos(k)[:, None] - a[..., 1] * np.sin(k)[:, None], a[..., 0] * np.sin(k)[:, None] + a[..., 1] * np.cos(k)[:, None]], -1) + S[:, None, :2]
        A = np.concatenate([r, np.broadcast_to(S[:, None, 2:], (n, 4, 1))], 2); B = A + np.array([0, 0, 1.]) * W[:, None, 2:]
        for i in range(4): self.czworokaty(np.stack([A[:, i], A[:, (i + 1) % 4], B[:, (i + 1) % 4], B[:, i]], 1), c)
        self.czworokaty(B, c if wierzch is None else wierzch)

    def toczona(self, prof, s=(0, 0, 0), n=40, a=1.0, b=1.0, kat=0.0, od=0.0, do=2 * math.pi, dno=False, wiek=True):
        """Bryła obrotowa: prof = [(r, z, barwa pasma do następnego punktu), …]; a, b — spłaszczenie w osiach lokalnych."""
        pelna = do - od > 6.28; f = np.linspace(od, do, n, endpoint=not pelna); k, q = math.cos(kat), math.sin(kat); u, v = a * np.cos(f), b * np.sin(f); K = np.stack([u * k - v * q, u * q + v * k], 1); P0 = None
        for i, (r, z, *c) in enumerate(prof):
            R = np.column_stack([K * r + np.asarray(s[:2]), np.full(n, z + s[2])])
            if P0 is not None: self.pasmo(P0, R, c0, pelna)
            elif dno: self.denko(R[::-1], c[0])
            P0, c0 = R, (c[0] if c else None)
        if wiek and prof[-1][0] > .5 and len(prof[-1]) > 2 and prof[-1][2] is not None: self.denko(P0, prof[-1][2])

    def rura(self, S, r, c, n=6, zamknieta=False):
        """Rura po łamanej S (m × 3)."""
        S = np.asarray(S, float); T = np.gradient(S, axis=0); T /= np.linalg.norm(T, axis=1, keepdims=True) + 1e-9; h = np.array([0, 0, 1.]); U = np.cross(T, h); m = np.linalg.norm(U, axis=1, keepdims=True); U = np.where(m > .05, U / np.maximum(m, 1e-9), np.array([1., 0, 0])); W = np.cross(U, T)
        f = np.linspace(0, 2 * math.pi, n, endpoint=False); r = np.broadcast_to(np.asarray(r, float), (len(S),)); R = S[:, None] + r[:, None, None] * (np.cos(f)[None, :, None] * U[:, None] + np.sin(f)[None, :, None] * W[:, None])
        A, B = R[:-1], R[1:]; Q = np.stack([A, np.roll(A, -1, 1), np.roll(B, -1, 1), B], 2).reshape(-1, 4, 3); c = np.asarray(c, float); self.czworokaty(Q, c if c.ndim == 1 else np.repeat(c, n, 0))

    def dodaj(self, b, M=None, t=(0, 0, 0)):
        M = np.eye(3) if M is None else np.asarray(M, float)
        for q, c in zip(b.q, b.c): self.q.append(q @ M.T + t); self.c.append(c)
        for q, c in zip(b.t, b.d): self.t.append(q @ M.T + t); self.d.append(c)

    def siatka(self, nazwa, plan=False, material=None):
        Q = np.concatenate(self.q) if self.q else np.zeros((0, 4, 3)); T = np.concatenate(self.t) if self.t else np.zeros((0, 3, 3)); c = np.concatenate([np.repeat(np.concatenate(self.c), 4, 0) if self.c else np.zeros((0, 4)), np.repeat(np.concatenate(self.d), 3, 0) if self.d else np.zeros((0, 4))])
        v = np.concatenate([Q.reshape(-1, 3), T.reshape(-1, 3)]); n = len(Q); i = (np.arange(n)[:, None] * 4 + np.array([0, 1, 2, 0, 2, 3])).ravel(); j = 4 * n + np.arange(3 * len(T)); s = None
        if plan: v = P.na_scene(v[:, 0], v[:, 1], v[:, 2])
        return baza.siatka(nazwa, v, np.concatenate([i, j]), [('Color', 'FLOAT_COLOR', c)], material or baza.material_kodow())

    def obiekt(self, nazwa, plan=False, material=None):
        """Rzecz jedyna: od razu w scenie."""
        import bpy
        me = self.siatka(nazwa, plan, material); o = bpy.data.objects.new(nazwa, me); kol().objects.link(o); return o

    def wzor(self, nazwa, material=None): return baza._ukryty('PN · ' + nazwa, self.siatka(nazwa, False, material))

    @property
    def ile(self): return 2 * sum(map(len, self.q)) + sum(map(len, self.t))


def kol(): return baza._kolekcja('Miasto rozrywki')


def instancje(nazwa, wzor, x, g, h, kat=0.0, skala=1.0, dane=None, przechyl=None):
    """Egzemplarze w planie. kat — kierunek osi X modelu w planie (x, g); model stoi pionowo, jego +Y patrzy wtedy ku kanałowi dla kat = 0."""
    x, g, h = (np.atleast_1d(np.asarray(q, float)) for q in (x, g, h)); n = max(map(len, (x, g, h))); x, g, h = (np.broadcast_to(q, (n,)) for q in (x, g, h)); k = -(np.broadcast_to(np.asarray(kat, float), (n,)) + 0) - x / P.R_RINGU
    s = np.asarray(skala, float); s = np.broadcast_to(s[:, None] if s.ndim == 1 and len(s) == n else s, (n, 3)); ob = np.zeros((n, 4)); ob[:, 0], ob[:, 3] = np.cos(k / 2), np.sin(k / 2)
    return baza.instancje(nazwa, wzor, P.na_scene(x, g, h), ob, s, dane, kol())


def okrag(r, n=24, a=1.0, b=1.0, od=0.0): f = np.linspace(0, 2 * math.pi, n, endpoint=False) + od; return np.stack([a * r * np.cos(f), b * r * np.sin(f)], 1)
