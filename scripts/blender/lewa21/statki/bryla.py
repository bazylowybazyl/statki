# BRYŁY MAŁYCH STATKÓW: gładki kadłub z przekrojów, płat ze ścięciwami, dysza, płytki leżące na powierzchni. Czysty numpy, na `Bufor` dworca.
# Układ statku: +x dziób, +y lewa burta, +z góra, metry; z = 0 to spód kadłuba (tym leży w łożu), x = 0 środek długości.
import sys
from pathlib import Path
import numpy as np

DWORZEC = Path(__file__).resolve().parents[2] / 'dworzec21'
if str(DWORZEC) not in sys.path: sys.path.append(str(DWORZEC))
from siatka import A, PI, Bufor, _norm      # noqa: E402,F401


def krzywa(*pkt):
    """Gładka krzywa przez punkty (x, wartość) bez wybrzuszeń między nimi (pochodne Fritscha–Carlsona)."""
    p = np.array(sorted(pkt), float); X, Y = p[:, 0], p[:, 1]
    if len(p) == 1: return lambda x: np.full(np.shape(x), Y[0]) if np.ndim(x) else Y[0]
    h = np.diff(X); d = np.diff(Y) / h; m = np.zeros(len(p)); m[0], m[-1] = d[0], d[-1]
    for i in range(1, len(p) - 1):
        if d[i - 1] * d[i] > 0: a, b = 2 * h[i] + h[i - 1], h[i] + 2 * h[i - 1]; m[i] = (a + b) / (a / d[i - 1] + b / d[i])

    def f(x):
        x = np.clip(np.asarray(x, float), X[0], X[-1]); i = np.clip(np.searchsorted(X, x, 'right') - 1, 0, len(h) - 1); t = (x - X[i]) / h[i]
        return (1 + 2 * t) * (1 - t) ** 2 * Y[i] + t * (1 - t) ** 2 * h[i] * m[i] + t * t * (3 - 2 * t) * Y[i + 1] + t * t * (t - 1) * h[i] * m[i + 1]
    return f


class Kadlub:
    """Kadłub z przekrojów: `w` połowa szerokości, `zc` linia największej szerokości, `zt` grzbiet, `zd` spód; `ng`, `nd` — kwadratowość góry i dołu
    (2 elipsa, 4 zaokrąglony prostokąt), `ps` — jaka część szerokości spodu jest płaska. Każde to krzywa po x. `oy` przesuwa oś w bok."""
    def __init__(s, w, zc, zt, zd, ng=None, nd=None, ps=None, oy=0.0):
        s.w, s.zc, s.zt, s.zd, s.ng, s.nd, s.ps, s.oy = w, zc, zt, zd, ng or krzywa((0, 2.4)), nd or krzywa((0, 2.6)), ps or krzywa((0, 0.0)), oy

    def gora(s, x, f):
        """f od −1 (prawa burta) przez 0 (grzbiet) do 1 (lewa)."""
        x, f = np.broadcast_arrays(np.asarray(x, float), np.asarray(f, float)); a = (1 - np.abs(f)) * PI / 2; c, d = np.cos(a), np.sin(a); n = s.ng(x); r = (np.abs(c) ** n + np.abs(d) ** n) ** (-1 / n)
        return np.stack([x, s.oy + np.sign(f) * s.w(x) * c * r, s.zc(x) + (s.zt(x) - s.zc(x)) * d * r], -1)

    def dol(s, x, f):
        """f od 1 (lewa burta) przez 0 (stępka) do −1 (prawa)."""
        x, f = np.broadcast_arrays(np.asarray(x, float), np.asarray(f, float)); a = (1 - np.abs(f)) * PI / 2; c, d = np.cos(a), np.sin(a); n = s.nd(x); r = (np.abs(c) ** n + np.abs(d) ** n) ** (-1 / n); p = s.ps(x)
        y = np.where(np.abs(f) > .02, p + (1 - p) * c * r, np.abs(f) / .02 * p); return np.stack([x, s.oy + np.sign(f) * s.w(x) * y, s.zc(x) + (s.zd(x) - s.zc(x)) * d * r], -1)

    def normalna(s, x, f, gora=True):
        g = s.gora if gora else s.dol; e = 1e-2; dx = g(np.asarray(x) + e, f) - g(np.asarray(x) - e, f); df = g(x, np.asarray(f) + e) - g(x, np.asarray(f) - e); n = np.cross(dx, df); return _norm(n if gora else -n)


def siatka_x(k, X, F, gora=True, odsun=0.0):
    """Punkty powierzchni kadłuba w węzłach X × F. F może zależeć od x: tablica (len(X), nf)."""
    X = np.asarray(X, float); F = np.asarray(F, float); F = np.broadcast_to(F, (len(X), F.shape[-1])); XX = np.broadcast_to(X[:, None], F.shape); P = (k.gora if gora else k.dol)(XX, F)
    return P + k.normalna(XX, F, gora) * odsun if odsun else P


def powloka(b, k, X, F, M, gora=True):
    """Gładka powierzchnia: M — materiał, tablica (nx − 1, nf − 1) albo funkcja (środek x, środek f)."""
    P = siatka_x(k, X, F, gora); FF = np.broadcast_to(np.asarray(F, float), P.shape[:2]); X = np.asarray(X, float)
    if callable(M): xm = (X[:-1] + X[1:]) / 2; fm = (FF[:-1, :-1] + FF[1:, :-1] + FF[1:, 1:] + FF[:-1, 1:]) / 4; M = np.array([[M(x, f, j) for j, f in enumerate(w)] for x, w in zip(xm, fm)], int)
    b.siec(P, M, True)


def plaszcz(b, k, X, granice, mat, gora=True):
    """Cała góra (albo dół) kadłuba w pasach symetrycznych: `granice` rosną od grzbietu (stępki) 0 do burty 1, każda to liczba albo funkcja x;
    mat(x, j) — materiał pasa j licząc od grzbietu. Granice mogą się poruszać wzdłuż x, stąd miękkie linie malowania."""
    X = np.asarray(X, float); G = np.column_stack([np.broadcast_to(g(X) if callable(g) else g, X.shape) for g in granice]); G = np.maximum.accumulate(G, 1); n = G.shape[1] - 1; F = np.concatenate([-G[:, :0:-1], G], 1); j = np.concatenate([np.arange(n)[::-1], np.arange(n)])
    if not gora: F = -F
    if gora: k.rufa_g = F[0]
    else: k.rufa_d = F[0]
    xm = (X[:-1] + X[1:]) / 2; powloka(b, k, X, F, np.array([[mat(x, q) for q in j] for x in xm], int), gora)


def szwy(X, miejsca, szer):
    """Stacje X z dołożonymi wąskimi spoinami: → (stacje, funkcja czy środek x leży w spoinie)."""
    X = np.asarray(X, float); M = np.asarray(miejsca, float); X = X[np.all(np.abs(X[:, None] - M[None]) > szer * 1.5, 1)] if len(M) else X
    Y = np.unique(np.concatenate([X, M - szer / 2, M + szer / 2])); return Y, (lambda x: bool(len(M)) and np.abs(M - x).min() < szer / 2)


def denko(b, k, x, m, wsun=0.0):
    """Zamknięcie rufy w pierwszej stacji kadłuba, wsunięte o `wsun` do środka z rantem. Obrys bierze punkty z obu płaszczy, więc między nimi a denkiem nie ma szpar."""
    g, d = k.rufa_g, getattr(k, 'rufa_d', np.zeros(0)); o = np.concatenate([k.gora(np.full(len(g), x), g), k.dol(np.full(len(d), x), d)[1:-1]]); o = o[np.linalg.norm(o - R_(o), axis=1) > 1e-4]; q = o.copy()
    if wsun: q = o + (o.mean(0) - o) * .10; q[:, 0] += wsun; b.kw(np.stack([o, R_(o), R_(q), q], 1), m)
    b.tr(np.stack([np.broadcast_to(q.mean(0), q.shape), q, R_(q)], 1), m)


def plytka(b, k, x0, x1, f0, f1, h, m, gora=True, nx=1, nf=1, brzeg=None, wciecie=.0):
    """Płytka leżąca na kadłubie: wierzch `h` nad powierzchnią (ujemne: wgłębiona ramka) i boki. `wciecie` — zwężenie wierzchu względem podstawy."""
    X, F = np.linspace(x0, x1, nx + 1), np.linspace(f0, f1, nf + 1); d = siatka_x(k, X, F, gora, 0.0); dx, df = (x1 - x0) * wciecie, (f1 - f0) * wciecie; g = siatka_x(k, np.linspace(x0 + dx, x1 - dx, nx + 1), np.linspace(f0 + df, f1 - df, nf + 1), gora, h); b.siec(g, m, nx * nf > 1)
    kr = lambda q: np.concatenate([q[0, :-1], q[:-1, -1], q[-1, :0:-1], q[:0:-1, 0]]); a, c = kr(d), kr(g); b.kw(np.stack([R_(a), a, c, R_(c)], 1), m if brzeg is None else brzeg)


def R_(a): return np.roll(a, -1, 0)


class Plat:
    """Płat (skrzydło, łuk, statecznik) z cięciw: S — [(y, z, x natarcia, x spływu, grubość)…] od nasady do końca. Przekrój soczewkowy, gładki na natarciu."""
    PROF = ((1.0, .10), (.80, .62), (.45, 1.0), (.14, .72), (.0, .0))

    def __init__(s, S, gestosc=0):
        S = np.array(S, float)
        if gestosc:      # wygładzenie wzdłuż rozpiętości
            t = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(S[:, :2], axis=0), axis=1))]); q = np.linspace(0, t[-1], gestosc + 1); S = np.column_stack([krzywa(*zip(t, S[:, i]))(q) for i in range(5)])
        s.S = S; d = np.gradient(S[:, :2], axis=0) if len(S) > 2 else np.repeat(np.diff(S[:, :2], axis=0), 2, 0); d = _norm(d); s.n = np.column_stack([-d[:, 1], d[:, 0]])      # w górę przy płacie idącym w +y

    def punkt(s, i, c, h):
        """Przekrój i, ułamek cięciwy c (0 natarcie, 1 spływ), h w połowach grubości nad cięciwą."""
        y, z, xn, xs, g = s.S[i]; return A(xn + (xs - xn) * c, y + s.n[i, 0] * h * g / 2, z + s.n[i, 1] * h * g / 2)

    def siec(s, prof=None):
        pr = prof or s.PROF; lista = [(c, -h) for c, h in pr] + [(c, h) for c, h in pr[-2::-1]]      # od spływu dołem przez natarcie do spływu górą
        return np.array([[s.punkt(i, c, h) for c, h in lista] for i in range(len(s.S))])

    def rysuj(s, b, M, prof=None, koniec=None, nasada=None):
        """M — materiał: liczba albo funkcja (nr przęsła, nr pasa od spływu dołem, przez natarcie, do spływu górą)."""
        P = s.siec(prof); n = P.shape[1] - 1; m = np.array([[M(i, j) for j in range(n)] for i in range(len(P) - 1)]) if callable(M) else M
        b.siec(P, m, True); te = np.stack([P[:-1, -1], P[1:, -1], P[1:, 0], P[:-1, 0]], 1); b.kw(te, m if np.ndim(m) == 0 else m[:, 0])
        for i, mm, odw in ((-1, koniec, 0), (0, nasada, 1)):
            if mm is not None: w = P[i]; b.wielokat(w if odw else w[::-1], mm)


def dysza(b, x, y, z, r, dl, m_plaszcz, m_pas, detal=2, sy=1.0, sz=1.0, n=None, srodek=True):
    """Silnik wzdłuż x: płaszcz od x + dl (przód) do rufy x, mosiężna obręcz, w środku zgaszona dysza z grotem. Oś w (y, z), promień r."""
    from barwy_statkow import CZERN, GRAFIT, MOSIADZ, STAL
    n = n or (16 if detal > 1 else 8 if detal else 5)
    if detal > 1:
        zewn = [(r * .82, 0), (r * .92, .04 * dl), (r, .21 * dl), (r, .25 * dl), (r * .985, .30 * dl), (r * .97, .55 * dl), (r * .42, .98 * dl)]
        ms = [MOSIADZ, GRAFIT, MOSIADZ, m_pas, m_plaszcz, m_plaszcz]; wewn = [(r * .10, .34 * dl), (r * .62, .30 * dl), (r * .70, .10 * dl), (r * .82, 0)]; mw = [CZERN, CZERN, STAL]
    elif detal: zewn = [(r * .84, 0), (r, .20 * dl), (r * .97, .55 * dl), (r * .42, .98 * dl)]; ms = [GRAFIT, m_pas, m_plaszcz]; wewn = [(r * .05, .2 * dl), (r * .84, 0)]; mw = [CZERN]
    else: zewn = [(r, 0), (r * .9, .6 * dl), (r * .3, dl)]; ms = [GRAFIT, m_plaszcz]; wewn = [(r * .05, .02), (r, 0)]; mw = [CZERN]
    # `toczenie` wzdłuż x: h rośnie ku dziobowi, a zewnętrzna strona jest na zewnątrz przy profilu od rufy do dzioba
    od = len(b.p); b.toczenie((x, y, z), zewn, ms, n, os='x', sx=sy, sg=sz); b.toczenie((x, y, z), wewn, mw, n, os='x', sx=sy, sg=sz)
    if detal > 1 and srodek: b.toczenie((x, y, z), [(0, -.02 * dl), (r * .16, .06 * dl), (r * .20, .16 * dl), (r * .12, .33 * dl)], [MOSIADZ, STAL, GRAFIT], max(6, n // 2), os='x', sx=sy, sg=sz)
    return od


def lustro_y(b, od=0):
    """Dopisuje odbicie na drugą burtę wszystkiego od wpisu `od`."""
    for i in range(od, len(b.p)):
        P, N = b.p[i].copy(), b.n[i].copy(); P[..., 1] *= -1; N[..., 1] *= -1; tr = np.all(P[:, 2] == P[:, 3], axis=1); Q, K = P[:, ::-1].copy(), N[:, ::-1].copy()
        if tr.any(): Q[tr] = P[tr][:, [1, 0, 2, 2]]; K[tr] = N[tr][:, [1, 0, 2, 2]]
        b.p.append(Q); b.n.append(K); b.m.append(b.m[i].copy())


def na_ziemi(b, dl=None):
    """Spód na z = 0, środek długości na x = 0; `dl` — długość do sprawdzenia."""
    P = np.concatenate(b.p); x0, x1, z0 = P[..., 0].min(), P[..., 0].max(), P[..., 2].min(); d = A((x0 + x1) / 2, 0, z0); b.p = [p - d for p in b.p]; b.przesuniecie = d
    if dl is not None and abs(x1 - x0 - dl) > dl * .02: print(f'  UWAGA długość {x1 - x0:.1f} zamiast {dl}')
    return b
