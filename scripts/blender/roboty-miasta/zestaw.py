# ROBOTY MIASTA — części wspólne: gładkie powłoki, przeguby, świecąca obręcz, kończyny, ustawianie pozy.
# Siatka, koła i materiały z zestawu pojazdów (`../pojazdy-miasta`), więc roboty rysuje ten sam moduł i ten sam materiał.
# Układ: +X przód, +Y lewa strona, +Z góra, metry, początek na gruncie między stopami. Część w swoim układzie: początek
# w przegubie, kończyna zwisa w dół (−Z), lewa strona jest wzorem, prawa jej odbiciem.
import sys
from pathlib import Path
TU = Path(__file__).resolve().parent; sys.path[:0] = [str(TU.parent / 'pojazdy-miasta')]
import numpy as np
from siatka import A, M, S, PI, Siatka, norm, obrot
from czesci import owal

LUSTRO = np.diag([1.0, -1.0, 1.0])
X, Y, Z = (1, 0, 0), (0, 1, 0), (0, 0, 1)


def gladko(x, y, q):
    """Krzywa przez punkty bez przestrzeleń (Fritsch–Carlson); y może mieć kolumny."""
    x, y, q = np.asarray(x, float), np.asarray(y, float), np.asarray(q, float); h = np.diff(x); d = np.diff(y, axis=0) / h[:, None]; m = np.zeros_like(y)
    m[0], m[-1] = d[0], d[-1]; a, b = d[:-1], d[1:]; w1, w2 = (2 * h[1:] + h[:-1])[:, None], (h[1:] + 2 * h[:-1])[:, None]
    with np.errstate(divide='ignore', invalid='ignore'): m[1:-1] = np.where(a * b > 0, (w1 + w2) / (w1 / a + w2 / b), 0)
    i = np.clip(np.searchsorted(x, q, 'right') - 1, 0, len(h) - 1); t = ((q - x[i]) / h[i])[:, None]; H = h[i][:, None]
    return (2 * t ** 3 - 3 * t ** 2 + 1) * y[i] + (t ** 3 - 2 * t ** 2 + t) * H * m[i] + (-2 * t ** 3 + 3 * t ** 2) * y[i + 1] + (t ** 3 - t ** 2) * H * m[i + 1]


class Powloka:
    """Gładka bryła wzdłuż Z z przekrojów (z, szerokość y, głębokość x[, przesunięcie x[, przesunięcie y]]); końce zaokrąglone kopułą `kop`."""
    def __init__(s, P, wyk=2.5, kop=(0, 0)):
        P = sorted([tuple(p) + (0,) * (5 - len(p)) for p in P]); s.z = A(*[p[0] for p in P]); s.w = np.array([p[1:] for p in P], float); s.wyk = wyk; s.kop = kop

    def przekroj(s, z):
        """(szerokość, głębokość, dx, dy) na wysokości z, z kopułami."""
        z = np.atleast_1d(np.asarray(z, float)); q = np.clip(z, s.z[0], s.z[-1]); w = gladko(s.z, s.w, q) if len(s.z) > 1 else np.repeat(s.w, len(z), 0); k = np.ones(len(z))
        if s.kop[0]: d = np.clip((s.z[0] - z) / s.kop[0], 0, 1); k *= np.sqrt(np.maximum(1 - d * d, 0))
        if s.kop[1]: d = np.clip((z - s.z[-1]) / s.kop[1], 0, 1); k *= np.sqrt(np.maximum(1 - d * d, 0))
        w = w.copy(); w[:, :2] *= k[:, None]; return w

    def punkt(s, th, z, unies=0.0):
        """Punkt powierzchni: kąt od przodu (+X) przeciwnie do zegara [rad], wysokość; `unies` w bok od powierzchni."""
        th, z = np.broadcast_arrays(np.asarray(th, float), np.asarray(z, float)); w = s.przekroj(z.ravel()).reshape(z.shape + (4,)); e = 2 / s.wyk; f = lambda v: np.sign(v) * np.abs(v) ** e
        return np.stack([f(np.cos(th)) * (w[..., 1] / 2 + unies) + w[..., 2], f(np.sin(th)) * (w[..., 0] / 2 + unies) + w[..., 3], z], -1)

    def wysokosci(s, lod):
        k, g = [(6, 4), (3, 2), (2, 1)][lod]; q = np.concatenate([np.linspace(a, b, g, endpoint=False) for a, b in zip(s.z[:-1], s.z[1:])] + [[s.z[-1]]]) if len(s.z) > 1 else s.z.copy(); a = np.sin(np.linspace(0, PI / 2, k + 1))[1:]; a[-1] = .9995
        return np.concatenate([(s.z[0] - s.kop[0] * a)[::-1] if s.kop[0] else [], q, s.z[-1] + s.kop[1] * a if s.kop[1] else []])

    def rysuj(s, sk, mat, n=28, kat=45, sw=0, ton=0.0, denka=(True, True)):
        n = max(6, [n, n // 2, n // 3][sk.lod]); th = np.arange(n) * 2 * PI / n + PI / n; z = s.wysokosci(sk.lod); sk.loft([s.punkt(th, np.full(n, q)) for q in z], mat, kat, denka, sw, ton); return s

    def plat(s, sk, t0, t1, z0, z1, mat, unies=.004, sw=0, ton=0.0, zaokr=3.0, n=18, m=8, gr=.010, spod=True):
        """Płat na powierzchni (szyba, panel, światło): kąty w stopniach, naroża zaokrąglone, brzeg zagięty w głąb bryły."""
        n, m = max(3, [n, n // 2, n // 3][sk.lod]), max(2, [m, m // 2, 2][sk.lod]); u, v = np.linspace(-1, 1, n + 1), np.linspace(-1, 1, m + 1); c, h = (t0 + t1) / 2, (t1 - t0) / 2; w = (1 - np.abs(v) ** zaokr * .999) ** (1 / zaokr) if zaokr else np.ones(m + 1)
        # rogi: skracamy rzędy przy krawędziach górnej i dolnej tylko o promień naroża
        dl = (z1 - z0) / 2; szer = np.radians(h) * float(s.przekroj((z0 + z1) / 2)[0][:2].mean()) / 2; w = 1 - (1 - w) * min(1, dl / max(szer, 1e-6)); T = np.radians(c + h * u[None] * w[:, None]); Q = (z0 + z1) / 2 + dl * v
        P = s.punkt(T, np.repeat(Q[:, None], n + 1, 1), unies); q = np.stack([P[:-1, :-1], P[:-1, 1:], P[1:, 1:], P[1:, :-1]], 2).reshape(-1, 4, 3); N = s.normalna(T, np.repeat(Q[:, None], n + 1, 1)); nn = np.stack([N[:-1, :-1], N[:-1, 1:], N[1:, 1:], N[1:, :-1]], 2).reshape(-1, 4, 3); sk.kw(q, mat, nn, sw, ton)
        if not gr or sk.lod == 2: return
        ob = np.concatenate([np.stack([T[0], np.full(n + 1, Q[0])], 1), np.stack([T[1:, -1], Q[1:]], 1), np.stack([T[-1, :-1][::-1], np.full(n, Q[-1])], 1), np.stack([T[1:-1, 0][::-1], Q[1:-1][::-1]], 1)]); a, b = s.punkt(ob[:, 0], ob[:, 1], unies), s.punkt(ob[:, 0], ob[:, 1], unies - gr); a2, b2 = np.roll(a, -1, 0), np.roll(b, -1, 0); sk.kw(np.stack([b, b2, a2, a], 1), mat if spod is True else spod, None, 0)

    def normalna(s, th, z):
        d = 1e-3; a, b = s.punkt(th - d, z), s.punkt(th + d, z); lo, hi = np.maximum(z - d, s.z[0] - s.kop[0] * .999), np.minimum(z + d, s.z[-1] + s.kop[1] * .999); return norm(np.cross(b - a, s.punkt(th, hi) - s.punkt(th, lo)))

    def po_powierzchni(s, sk, th, z, r, mat, sw=0, n=8, unies=0.0, splaszcz=1.0):
        """Listwa po powierzchni: ciąg kątów [stopnie] i wysokości."""
        sk.rura(s.punkt(np.radians(np.asarray(th, float)), np.asarray(z, float), unies), r, [n, 6, 4][sk.lod], mat, sw, splaszcz=splaszcz, ton=1.0 if sw else 0.0)


def obrys(rx, ry, th, wyk=2.0):
    """Zamknięty obrys w planie (elipsa, a dla `wyk` > 2 zaokrąglony prostokąt): punkty i normalne na zewnątrz."""
    f = lambda v: np.sign(v) * np.abs(v) ** (2 / wyk); g = lambda t: np.stack([rx * f(np.cos(t)), ry * f(np.sin(t))], -1); d = g(th + 1e-3) - g(th - 1e-3); return g(th), norm(np.stack([d[..., 1], -d[..., 0]], -1))


def katy_obrysu(rx, ry, n, wyk=2.0):
    """Kąty dające punkty obrysu mniej więcej równo co do kierunku normalnej i długości."""
    if wyk == 2.0: return np.linspace(0, 2 * PI, n + 1)
    t = np.linspace(0, 2 * PI, 4001) + 1e-4; p, e = obrys(rx, ry, t, wyk); dl = np.linalg.norm(np.diff(p, axis=0), axis=1); dk = np.abs(np.diff(np.unwrap(np.arctan2(e[:, 1], e[:, 0])))); c = np.r_[0, np.cumsum(dl / dl.sum() * .25 + dk / dk.sum() * .75)]; return np.interp(np.linspace(0, 1, n + 1), c / c[-1], t)


def obrecz(sk, c, rx, ry, prof, mat, sw=None, ton=None, n=56, kat=40, wyk=2.0):
    """Obręcz po obrysie (rx w przód, ry w bok). `prof`: zamknięty przekrój [(na zewnątrz, w górę)] przeciwnie do zegara, `mat` na odcinek."""
    n = [n, n // 3, 12][sk.lod]; p = np.asarray(prof, float); p = np.concatenate([p, p[:1]]); m = len(p) - 1; d = np.diff(p, axis=0); nn = norm(np.stack([d[:, 1], -d[:, 0]], 1)); nA, nB = nn.copy(), nn.copy(); B, e = obrys(rx, ry, katy_obrysu(rx, ry, n, wyk), wyk)
    for i in range(m):
        if nn[i - 1] @ nn[i] > np.cos(np.radians(kat)): nB[i - 1] = nA[i] = norm(nn[i - 1] + nn[i])
    P = lambda r, z: np.concatenate([B + r * e, np.full((n + 1, 1), z)], 1) + A(*c); Q = lambda q: np.concatenate([q[0] * e, np.full((n + 1, 1), q[1])], 1)
    for j in range(m):
        a, b, u, v = P(*p[j]), P(*p[j + 1]), Q(nA[j]), Q(nB[j]); mj = mat if isinstance(mat, str) else mat[j]
        sk.kw(np.stack([a[:-1], a[1:], b[1:], b[:-1]], 1), mj, np.stack([u[:-1], u[1:], v[1:], v[:-1]], 1), 0 if sw is None else sw[j], 0.0 if ton is None else ton[j])


def plyta(sk, c, rx, ry, warstwy, mat, wyk=7.0, n=48, gora=None, kat=40):
    """Płyta o zaokrąglonym obrysie: `warstwy` [(z, cofnięcie krawędzi)], wierzch może mieć inny materiał."""
    n = [n, 24, 12][sk.lod]; th = katy_obrysu(rx, ry, n, wyk)[:-1]; B, e = obrys(rx, ry, th, wyk); P = [np.concatenate([B - e * c_, np.full((n, 1), z)], 1) + A(*c) for z, c_ in warstwy]; sk.loft(P, mat, kat, (True, gora is None))
    if gora: q = P[-1]; sr = q.mean(0); sk.tr([(sr, q[i], q[(i + 1) % n]) for i in range(n)], gora)


def kula(sk, c, r, mat, n=20, sw=0, ton=0.0, sp=(1, 1, 1)):
    n = [n, 10, 6][sk.lod]; a = np.linspace(-PI / 2, PI / 2, max(4, n // 2) + 1)
    with sk.wstaw(c, np.diag(A(*sp))): sk.obrotowa([(max(0, r * np.cos(q)), r * np.sin(q)) for q in a], n, mat, sw=sw, ton=ton, kat=80)


def przegub(sk, r, szer, kapsel='ceramika', c=(0, 0, 0), zloto=True):
    """Przegub: grafitowy walec w poprzek ze złotym pierścieniem i jasnym kapslem po obu stronach."""
    c = A(*c); n = [24, 12, 8][sk.lod]; w = szer / 2
    if sk.lod == 2: sk.walec(c - A(0, w, 0), r, szer, n, 'grafit', 'y'); return
    p = [(0, w + .007), (r * .60, w + .007), (r * .68, w + .002), (r * .74, w + .002), (r * .80, w), (r * .93, w), (r, w - .007)]; mt = [kapsel, kapsel, 'zloto' if zloto else 'grafit', 'grafit', 'grafit', 'grafit']
    sk.obrotowa([(a, -b) for a, b in p] + p[::-1], n, mt + ['grafit'] + mt[::-1], 'y', c, kat=30)


def opaska(sk, z, r, h, mat='zloto', c=(0, 0), sp=1.0):
    """Cienki pierścień wokół kończyny."""
    n = [24, 12, 0][sk.lod]
    if n:
        with sk.wstaw((c[0], c[1], z), np.diag([sp, 1.0, 1.0])): sk.obrotowa([(r * .8, -h / 2), (r, -h / 2), (r, h / 2), (r * .8, h / 2)], n, mat, kat=20)


# ── kończyny (lewa strona, wymiary mnoży `g`) ──

def ramie(sk, L, g=1.0, mat='ceramika', kaptur=True):
    """Od barku do łokcia; `kaptur`: kula barku."""
    sk.walec((0, 0, -L), .031 * g, L, [12, 8, 6][sk.lod], 'grafit')
    if kaptur: przegub(sk, .058 * g, .105 * g, mat)
    Powloka([(-L * .88, .084 * g, .088 * g), (-L * .60, .108 * g, .114 * g), (-L * .30, .116 * g, .124 * g), (-L * .17, .102 * g, .110 * g)], 2.5, (.010 * g, .020 * g)).rysuj(sk, mat, 22); opaska(sk, -L * .92, .039 * g, .010)


def przedramie(sk, L, g=1.0, mat='ceramika', swiatlo=False):
    przegub(sk, .045 * g, .092 * g, mat); sk.walec((0, 0, -L), .027 * g, L, [12, 8, 6][sk.lod], 'grafit')
    p = Powloka([(-L * .90, .066 * g, .070 * g), (-L * .62, .096 * g, .104 * g), (-L * .32, .112 * g, .122 * g), (-L * .19, .098 * g, .108 * g)], 2.5, (.008 * g, .022 * g)).rysuj(sk, mat, 22); opaska(sk, -L * .94, .034 * g, .010)
    if swiatlo and sk.lod < 2: p.plat(sk, 82, 98, -L * .78, -L * .36, 'ekran', .003, 'znak', 1.0, 3, 4, 8)


def lapa(sk, g=1.0, chwyt=0.0):
    """Chwytak maszyny: szerokie śródręcze i trzy grube, płaskie palce z jasną nakładką, naprzeciw nich jeden szeroki kciuk."""
    sk.pudlo((.0, 0, -.055 * g), (.062 * g, .128 * g, .090 * g), 'grafit', .016 * g); sk.pudlo((-.034 * g, 0, -.052 * g), (.014 * g, .100 * g, .066 * g), 'ceramika', .006 * g)
    def palec(y, x0, zn, w):
        k, p = 4 * zn, [A(x0, y, -.095)]
        for dl, zg in ((.052, .5), (.048, 1.0), (.034, 1.3)): q = np.radians(k + zn * (16 + 54 * chwyt) * zg); p.append(p[-1] + A(np.sin(q), 0, -np.cos(q)) * dl)
        for i in range(3 if sk.lod < 2 else 1):
            a, b = p[i] * g, p[i + 1] * g; d = norm(b - a); s = np.cross((0, 1, 0), d); R = np.stack([s, A(0, 1, 0), d], 1)
            with sk.wstaw((a + b) / 2, R): sk.pudlo((0, 0, 0), (.024 * g, w * g, np.linalg.norm(b - a) * .94), 'ceramika' if i == 1 else 'grafit', .006 * g)
    for y in (-.044, 0, .044): palec(y, .006, 1, .036)
    palec(0, .040, -1 if chwyt < .2 else .15, .070)


def dlon(sk, g=1.0, chwyt=0.0):
    """Dłoń narzędziowa: grafitowe śródręcze, trzy palce i kciuk. `chwyt` 0…1: zgięcie palców."""
    sk.pudlo((.002 * g, 0, -.050 * g), (.046 * g, .082 * g, .080 * g), 'grafit', .013 * g)
    if sk.lod == 2: sk.pudlo((.010 * g, 0, -.125 * g), (.04 * g, .07 * g, .08 * g), 'grafit'); return
    sk.pudlo((-.022 * g, 0, -.048 * g), (.012 * g, .060 * g, .058 * g), 'ceramika', .005 * g)
    for y in (-.029, 0, .029):
        a = 18 + 62 * chwyt; p = [A(.004, y, -.088)]; k = 8
        for dl, zg in ((.042, .45), (.036, 1.0), (.026, 1.35)): k_ = np.radians(k + a * zg); p.append(p[-1] + A(np.sin(k_), 0, -np.cos(k_)) * dl)
        sk.rura(np.array(p) * g, [.0125 * g, .012 * g, .011 * g, .008 * g], [8, 5, 4][sk.lod], 'grafit')
    sk.rura(np.array([(.012, -.036, -.040), (.034, -.058, -.066), (.052 + .01 * chwyt, -.052, -.100), (.062, -.036, -.122)]) * g, [.013 * g, .0125 * g, .0115 * g, .008 * g], [8, 5, 4][sk.lod], 'grafit')


def udo(sk, L, g=1.0, mat='ceramika'):
    kula(sk, (0, 0, 0), .070 * g, 'grafit'); sk.walec((0, 0, -L), .040 * g, L, [12, 8, 6][sk.lod], 'grafit')
    Powloka([(-L * .86, .108 * g, .118 * g), (-L * .58, .138 * g, .150 * g), (-L * .26, .150 * g, .168 * g), (-L * .10, .134 * g, .154 * g)], 2.5, (.012 * g, .030 * g)).rysuj(sk, mat, 24); opaska(sk, -L * .90, .050 * g, .011)


def golen(sk, L, g=1.0, mat='ceramika'):
    przegub(sk, .057 * g, .112 * g, mat); sk.walec((0, 0, -L), .034 * g, L, [12, 8, 6][sk.lod], 'grafit')
    Powloka([(-L * .88, .078 * g, .084 * g, .004 * g), (-L * .62, .096 * g, .108 * g, -.002 * g), (-L * .34, .118 * g, .140 * g, -.010 * g), (-L * .18, .108 * g, .122 * g, -.002 * g)], 2.5, (.010 * g, .026 * g)).rysuj(sk, mat, 24); opaska(sk, -L * .92, .042 * g, .011)


def stopa(sk, h, g=1.0, mat='ceramika', dl=.27, szer=.108):
    """Stopa: kostka na wysokości `h` nad gruntem, jasny wierzch, grafitowa podeszwa z zadartym noskiem."""
    kula(sk, (0, 0, 0), .042 * g, 'grafit'); t, n = dl * .30, [16, 10, 8][sk.lod]; x = np.array([-t, -t * .82, -t * .30, .02, dl * .30, dl * .54, dl * .66, dl * .70]); wy = np.array([.55, .86, 1, 1, 1.04, 1.0, .82, .60]) * szer * g; hh = np.array([.035, .058, .080, .088, .062, .046, .034, .018]) * g; hh = np.minimum(hh, h * .98)
    zp = -h + .020 * g; sk.loft([owal((a, 0, zp + b / 2), w, b, n, 2.8, 'x') for a, w, b in zip(x, wy, hh)], mat, 55); sk.loft([owal((a, 0, -h + .0105 * g + (0 if i < 5 else (i - 4) * .0035 * g)), w * 1.06, .021 * g, n, 4, 'x') for i, (a, w) in enumerate(zip(x * 1.02, wy))], 'grafit', 55)


# ── poza ──

def ustaw(W, K):
    """Miejsca i obroty części. W: wymiary (biodro, by, udo, golen, kostka, talia, bark = (x, y, z), ramie, przed, szyja = (x, z)),
    K: kąty w stopniach. Nogi: (w przód, w bok, zgięcie kolana, stopa palcami w górę), ręce: (w przód, w bok, zgięcie łokcia, do środka)."""
    R = {}; Rm = obrot(Z, K.get('miednica', 0)); pm = A(0, 0, W['biodro']); R['miednica'] = (pm, Rm)
    Rt = Rm @ obrot(Y, K.get('pochyl', 0)) @ obrot(Z, K.get('skret', 0)); pt = pm + Rm @ A(0, 0, W['talia']); R['tulow'] = (pt, Rt); gl = K.get('glowa', (0, 0)); R['glowa'] = (pt + Rt @ A(W['szyja'][0], 0, W['szyja'][1]), Rt @ obrot(Z, gl[1]) @ obrot(Y, gl[0])); dol = 9.0
    for s, zn in (('L', 1), ('P', -1)):
        a, b, zg, wn = K['reka' + s]; q = pt + Rt @ (A(*W['bark']) * A(1, zn, 1)); Q = Rt @ obrot(X, zn * b) @ obrot(Y, -a); R['ramie' + s] = (q, Q); q = q + Q @ A(0, 0, -W['ramie']); Q = Q @ obrot(Z, -zn * wn) @ obrot(Y, -zg); R['przed' + s] = (q, Q); d = K.get('dlon' + s, 0); R['dlon' + s] = (q + Q @ A(0, 0, -W['przed']), Q @ obrot(Y, -d))
        a, b, zg, st = K['noga' + s]; q = pm + Rm @ A(0, zn * W['by'], 0); Q = Rm @ obrot(X, zn * b) @ obrot(Y, -a); R['udo' + s] = (q, Q); q = q + Q @ A(0, 0, -W['udo']); Q = Q @ obrot(Y, zg); R['golen' + s] = (q, Q); q = q + Q @ A(0, 0, -W['golen']); F = Rm @ obrot(Y, -st); R['stopa' + s] = (q, F); dol = min(dol, *[(q + F @ A(x, 0, -W['kostka']))[2] for x in (-.08, .19)])
    return {n: (p - A(0, 0, dol), Q) for n, (p, Q) in R.items()}


POZY = {
    'stoi': dict(pochyl=1, glowa=(2, 0), rekaL=(6, 9, 16, 8), rekaP=(4, 9, 14, 8), nogaL=(3, 4, 5, 0), nogaP=(-1, 4, 3, 0)),
    'idzie': dict(pochyl=4, skret=6, miednica=-4, glowa=(-2, -2), rekaL=(-24, 8, 16, 4), rekaP=(26, 8, 34, 10), nogaL=(27, 1, 7, 15), nogaP=(-19, 1, 27, -30)),
    'spawa': dict(pochyl=15, skret=-8, glowa=(14, -4), rekaL=(38, 10, 48, 22), rekaP=(48, 3, 44, 14), dlonP=8, nogaL=(30, 6, 40, 0), nogaP=(-4, 7, 22, 0)),
    'niesie': dict(pochyl=-3, glowa=(8, 0), rekaL=(30, 5, 60, 14), rekaP=(30, 5, 60, 14), dlonL=-6, dlonP=-6, nogaL=(19, 2, 7, 10), nogaP=(-13, 2, 20, -20))
}


def zloz(sk, W, K, bryly):
    """Rysuje części `bryly` (nazwa bez strony → funkcja) w miejscach pozy; prawa strona to odbicie lewej."""
    R = ustaw(W, K)
    for n, f in bryly.items():
        for s, Q in ((('L', np.eye(3)), ('P', LUSTRO)) if n + 'L' in R else (('', np.eye(3)),)):
            p, O = R[n + s]
            with sk.wstaw(p, O @ Q): f(sk)
    return R


def skrzynka(sk, c, w, R=None):
    """Skrzynka z ładunkiem: jasna, grafitowe krawędzie, złote zapięcie. Nie zasłania światła robotowi, bo bywa ukryta."""
    with sk.wstaw(c, R):
        a, b, h = w; sk.pudlo((0, 0, 0), w, 'skora', .012)
        if sk.lod == 2: return
        for x in (-1, 1):
            for y in (-1, 1): sk.pudlo((x * (a / 2 - .022), y * (b / 2 - .022), 0), (.05, .05, h + .008), 'grafit', .006)
        for z in (-1, 1): sk.pudlo((0, 0, z * (h / 2 - .022)), (a + .006, b + .006, .030), 'grafit', .006)
        for x in (-1, 1): sk.pudlo((x * (a / 2 + .001), 0, h * .10), (.012, .09, .06), 'zloto', .003)
