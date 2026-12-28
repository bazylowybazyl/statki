# ROBOTY MIASTA — SKORUPY: kadłuby maszyn, które nie są humanoidalne (Dźwigowy 20, Budowlany 21). Nie mają głowy, szyi ani obręczy. Kadłub to jedna niska, szeroka
# skorupa z dużych płyt, pod jej okapem biegnie łamany pas czujników i reflektorów, a nogi wyrastają spod niej. Zasada bryły ze wzoru użytkownika (King Crab), bez broni.
# Z góry, z kamery gry, przód pokazują barwna warga i błękitna listwa przy krawędzi, a tył: wentylatory, pasy ostrzegawcze i dwie krótkie anteny.
# Po dwa warianty na maszynę, nogi i narzędzia są wspólne (`mech_dzwigowy.py`, `mech_budowlany.py`). Układ kadłuba jak tam: zero w osi bioder albo obrotnicy, +X przód, +Y lewa.
import numpy as np
from siatka import A, PI, norm
from sdf import (_iz, czesc, gdzie, kapsula, kula, napis, obrot, odsun, polprzestrzen, prostokat, pudelko, roz, suma, symetria, toczenie, walec, wielokat, wkolo, wyciagniecie)
from kosci import Kosc, rama
from elementy import *
import mech_budowlany as MB
import mech_dzwigowy as MD

X0, GY = MD.W['bio']
SXY = lambda f: symetria(symetria(f, 0), 1)
FUGA, GS = .040, .045                                                   # szew między wielkimi płytami (widać go jeszcze z 45 m) i jego głębokość


# ── bryły z obrysu ──

def obrys(P): return [*P, *[(x, -y) for x, y in P[::-1]]]               # z lewej połowy, od przodu do tyłu; przeciwnie do zegara
def boki(L, tyl, przod): return [*L, tyl, *L[::-1], przod]              # wartości na krawędzie takiego obrysu


def _kraw(P):
    P = A(*P); E = np.roll(P, -1, 0) - P; E = E / np.linalg.norm(E, axis=1)[:, None]; N = np.stack([E[:, 1], -E[:, 0]], 1); return P, N, (N * P).sum(1)


def wsun(P, t):
    """Obrys wsunięty do środka o `t` (liczba albo lista na krawędź)."""
    P, N, d = _kraw(P); d = d - np.broadcast_to(t, len(P)); return [tuple(np.linalg.solve(np.stack([N[i - 1], N[i]]), [d[i - 1], d[i]])) for i in range(len(P))]


def sciany(P, pietra, r=.05, inne=()):
    """Bryła o obrysie wypukłego wielokąta: `pietra` [(z0, kąt)] to ściany przez jego krawędzie na wysokości z0; kąt od poziomu: 90 pion, mniej dach w głąb, więcej podcięcie."""
    _, N, d = _kraw(P); pl = []
    for z0, k in pietra:
        k, z0 = np.radians(np.broadcast_to(np.asarray(k, float), len(N))), np.broadcast_to(np.asarray(z0, float), len(N)); pl += [(float(np.sin(t) * n[0]), float(np.sin(t) * n[1]), float(np.cos(t)), float(np.sin(t) * e + np.cos(t) * z)) for t, n, e, z in zip(k, N, d, z0)]
    def f(p):
        o = None
        for a, b, c, e in pl: q = a * p[0] + b * p[1] + c * p[2] - e; o = q if o is None else _iz(o, q, r)
        for g in inne: o = _iz(o, g(p), r)
        return o
    return f


def kopula(z, x0, kx, ky):
    """Lekko wypukły wierzch: wysokość `z` nad `x0`, dalej opada z kwadratem odległości."""
    return lambda p: (p[2] - z + kx * (p[0] - x0) ** 2 + ky * p[1] ** 2) / np.sqrt(1 + (2 * kx * (p[0] - x0)) ** 2 + (2 * ky * p[1]) ** 2)


def nad(z): return lambda p: z - p[2]                                    # wszystko nad wysokością z
def pod(z): return lambda p: p[2] - z


def glebia(P, nr):
    """Odległość w głąb od wybranych krawędzi obrysu (najmniejsza)."""
    _, N, d = _kraw(P); return lambda p: np.minimum.reduce([float(d[i]) - float(N[i, 0]) * p[0] - float(N[i, 1]) * p[1] for i in nr])


def wycinek(P, *granice, kier=1):
    """Odcinki obrysu w obszarze {nx·x + ny·y ≤ d}, z prawej na lewą, patrząc w stronę `kier`."""
    W, Q = [], [A(*q) for q in P]
    for a, b in zip(Q, Q[1:] + Q[:1]):
        t0, t1 = 0.0, 1.0
        for nx, ny, d in granice:
            fa, fb = nx * a[0] + ny * a[1] - d, nx * b[0] + ny * b[1] - d
            if fa > 0 and fb > 0: t1 = -1
            elif fa > 0: t0 = max(t0, fa / (fa - fb))
            elif fb > 0: t1 = min(t1, fa / (fa - fb))
        if (t1 - t0) * np.linalg.norm(b - a) > .20: W.append((a + (b - a) * t0, a + (b - a) * t1))
    return sorted(W, key=lambda s: np.arctan2(*(kier * (s[0] + s[1]))[::-1]))


# ── osprzęt skorupy ──

def farbaZ(K, S, tekst, wys, x, y, obr=0.0, mat='farba', naciag=1.0):
    """Napis na wierzchu: przy `obr` 0 czyta się go od tyłu maszyny, −90 z jej lewej strony, 90 z prawej. `naciag`: ile razy wyższy na skosie."""
    if K.lod > 1: return
    g, sz = napis(tekst, wys); t = np.radians(obr); c, s = np.cos(t), np.sin(t); q, _ = szczyt(K, S, x, y); h = max(.0045, wys / 60); gr = max(.007, h * [1.5, 3.2][K.lod])
    K.bryla(lambda p: np.maximum(g((p[0] - x) * s - (p[1] - y) * c, ((p[0] - x) * c + (p[1] - y) * s) / naciag), np.abs(S(p)) - gr), mat, h, R=max(sz, wys * naciag) * .58 + .05, c=tuple(q), chowa=False)


def pas_czujnikow(K, odc, z0, z1, pola, podc=12.0, linia=True):
    """Łamany pas pod okapem na odcinkach `odc`; `pola`: na odcinek napis, każda litera to pole: s szyba, o szyba z zespołem soczewek, l reflektor, t światło tylne.
    Szyby patrzą lekko w dół i słabo świecą od środka, żeby pas nie ginął w cieniu okapu."""
    h, c, s, l = z1 - z0, np.cos(np.radians(podc)), np.sin(np.radians(podc)), K.lod; n = [36, 16, 8][l]
    def soczewka(x, y, q):
        with K.sk.wstaw((x, y, .012)): K.sk.obrotowa([(q * 1.14, -.01), (q * 1.14, .022), (q * 1.02, .034), (q * .88, .034), (q * .84, .010)], n, ['szczotka', 'chrom', 'chrom', 'czern'], kat=30); K.sk.obrotowa([(q * .84, .006), (q * .60, .022), (q * .30, .034), (0, .037)], n, 'polysk', kat=60); K.sk.obrotowa([(q * .46, .029), (q * .30, .0345), (0, .038)], n, 'ekran', sw='znak', ton=.9, kat=60)
    for (a, b), Q in zip(odc, pola):
        if not Q: continue                                               # odcinek bez pasa (za boczną osłoną)
        e = b - a; L = np.linalg.norm(e); e = e / L; m = (a + b) / 2; w = L / len(Q)
        with K.sk.wstaw((m[0], m[1], (z0 + z1) / 2), rama((e[1] * c, -e[0] * c, -s), Z)):
            for i, r in enumerate(Q):
                x = (i - (len(Q) - 1) / 2) * w; K.sk.pudlo((x, 0, -.05), (w + .01, h + .05, .10), 'kompozyt', 0)
                if r in 'so': K.sk.pudlo((x, -.008, .004), (w - .035, h * .84, .018), 'ekran', .005 if l < 2 else 0, 'znak', .085)
                if r == 'o' and l < 2: q = min(h * .27, w * .24); soczewka(x - w * .17, -.014, q); soczewka(x + w * .20, h * .13, q * .52); soczewka(x + w * .20, -h * .20, q * .52)
                if r == 'l':
                    K.sk.pudlo((x, -.008, .004), (w - .035, h * .84, .018), 'chrom', .005 if l < 2 else 0)
                    for j in (-1, 1): K.sk.pudlo((x + j * w * .235, -.010, .016), (w * .40, h * .62, .016), 'klosz', .006 if l < 2 else 0, 'dzienne', .75); K.sk.pudlo((x + j * w * .235, -.010, .0248), (w * .32, h * .42, .003), 'klosz', 0, 'glowne', 1.0)
                if r == 't': K.sk.pudlo((x, 0, .006), (w * .84, h * .56, .018), 'kloszTyl', .004 if l < 2 else 0, 'tylne', 1.0)
                if linia and r != 't': K.sk.pudlo((x, h / 2 - .026, .010), (w - .05, .024, .020), 'ekran', .003 if l < 2 else 0, 'znak', 1.0)
                if l < 2 and i: K.sk.pudlo((x - w / 2, 0, .012), (.046, h + .05, .050), 'pancerz', .010)
            for i in (-1, 1): K.sk.pudlo((i * (L / 2 - .012), 0, .012), (.060, h + .05, .056), 'pancerz', .010 if l < 2 else 0)


def zaluzja(K, S, x, y, a, b, n, dziury):
    """Okno wlotu wpuszczone w płytę, `n` pochylonych listew w poprzek; `a` wzdłuż maszyny, `b` w poprzek. Dopisuje okno do `dziury`."""
    q, nn = szczyt(K, S, x, y); Rm = rama(nn, X); dziury.append(gdzie(pudelko((b, a, .16), .035), q, Rm))
    with K.sk.wstaw(q, Rm):
        K.sk.pudlo((0, 0, -.036), (b - .02, a - .02, .016), 'czern', 0)
        for i in range(n if K.lod < 2 else 0):
            with K.sk.wstaw((0, (i - (n - 1) / 2) * (a - .05) / n, -.017), obrot(X, 26)): K.sk.pudlo((0, 0, 0), (b - .05, (a - .05) / n * .70, .010), 'pancerzSzary', .003)


def listwa(K, S, odc, w=.055, przerwa=.10, sw='znak', mat='ekran'):
    """Świecąca listwa na wierzchu skorupy przy krawędzi: przód widać z góry także wtedy, gdy okap zasłania pas czujników."""
    for a, b in odc:
        e = (b - a) / np.linalg.norm(b - a); a, b = a + e * przerwa, b - e * przerwa; p, n = szczyt(K, S, *a); q, _ = szczyt(K, S, *b); L = np.linalg.norm(q - p); x = (q - p) / L; n = norm(n - (n @ x) * x)
        with K.sk.wstaw((p + q) / 2, np.stack([x, np.cross(n, x), n], 1)): K.sk.pudlo((0, 0, .004), (L + .05, w + .05, .030), 'czern', .008 if K.lod < 2 else 0); K.sk.pudlo((0, 0, .014), (L, w, .026), mat, .006 if K.lod < 2 else 0, sw, 1.0)


def kaptur(K, S, x, y, w=(.42, .40, .115), n_=4):
    """Kaptur wlotu powietrza na płycie: niski klin, szczeliny patrzą w przód."""
    q, n = szczyt(K, S, x, y); Rm = rama(n, X); a, b, h = w; f = czesc(pudelko((a, b, h * 2), .018), scieta((0, -.34, .94), (0, b * .16, h)), scieta((0, .80, .60), (0, b * .5, h * .35)), r=.012); k = a * .82 / n_
    dz = [lambda p: np.maximum(np.maximum(np.abs((p[0] + 50 * k + (k / 2 if n_ % 2 else 0)) % k - k / 2) - k * .29, np.abs(p[0]) - a * .41), b * .16 - p[1])] if K.lod < 2 else []
    K.bryla(gdzie(roz(f, *dz, r=.004 if K.lod == 0 else 0), q, Rm), 'pancerz', .0095, R=.36, c=tuple(q)); K.bryla(gdzie(odsun(f, -.026), q, Rm), 'czern', .0140, R=.36, c=tuple(q))


def antena(K, p, dl=.86, poch=36.0, mat='pancerzSzary'):
    """Krótka płetwa pochylona do tyłu na cokole."""
    x, y, z = p; c, s = np.sin(np.radians(poch)), np.cos(np.radians(poch)); K.bryla(czesc(pudelko((.34, .17, .26), .02, (x, y, z + .05)), scieta((.62, 0, .78), (x + .10, 0, z + .16)), r=.012), 'pancerz', .0095, R=.4, c=(x, y, z + .1))
    K.bryla(bok([(x + .09, z + .08), (x - .12, z + .08), (x - .10 - dl * c, z + .06 + dl * s), (x - .01 - dl * c, z + .12 + dl * s), (x + .09 - dl * .30 * c, z + .14 + dl * .30 * s)], .070, y, .008, .016), mat, .0090, R=dl * .85, c=(x - dl * c / 2, y, z + .1 + dl * s / 2))
    if K.lod < 2: K.sk.pudlo((x - .055 - dl * c, y, z + .115 + dl * s), (.09, .05, .05), 'kloszTyl', .008, 'nawL', 1.0)


def beben(K, c, r, dl, os=X, zwoje=16, tarcza_='barwny'):
    """Bęben wciągarki: zwoje liny między dwiema tarczami."""
    n = [56, 22, 10][K.lod]; m = zwoje * [6, 2, 0][K.lod] or 1; t = np.linspace(-.5, .5, m + 1); f = [(r * (1 - .045 * (1 - np.cos(2 * PI * (q + .5) * zwoje))) if K.lod < 2 else r, q * dl) for q in t]; R_ = r * 1.24; g = .045
    with K.sk.wstaw(c, rama(os, Z)): K.sk.obrotowa([(0, -dl / 2 - g), (R_, -dl / 2 - g), (R_, -dl / 2), (r * .95, -dl / 2), *f, (r * .95, dl / 2), (R_, dl / 2), (R_, dl / 2 + g), (0, dl / 2 + g)], n, [tarcza_] * 3 + ['szczotka'] * (m + 2) + [tarcza_] * 3, kat=60 if K.lod < 2 else 30)


def wiatrak(K, S, x, y, r, dziury, lopat=9):
    """Wentylator w okrągłym gnieździe na wierzchu; dopisuje gniazdo do `dziury`."""
    q, n = szczyt(K, S, x, y); Rm = rama(n, X); dziury.append(gdzie(walec(r * 1.14, .20, .01), q, Rm)); wentylator(K, q + n * .006, n, r, lopat, X)
    if K.lod == 2: K.sk.walec(tuple(q - n * .02), r, .03, 10, 'czern')


def wydech(K, p, kier, r=.09, dl=.42):
    """Rura wydechu ucięta prosto, z ciemnym wnętrzem i kołnierzem u wylotu."""
    with K.sk.wstaw(p, rama(kier, X)): K.sk.obrotowa([(r * 1.3, -.08), (r * 1.3, .05), (r, .06), (r, dl - .11), (r * 1.2, dl - .10), (r * 1.2, dl), (r * 1.02, dl + .012), (r * 1.02, dl - .18), (0, dl - .18)], [30, 12, 7][K.lod], ['szczotka'] * 6 + ['czern'] * 2, kat=30)


def uchwyty(K, S, punkty, wys=.10, r=.016):
    """Niska poręcz na płycie po punktach (x, y): miara człowieka, która nie psuje linii skorupy."""
    if K.lod == 2: return
    Q = [szczyt(K, S, *p) for p in punkty]; P = [Q[0][0], *[q + n * wys for q, n in Q], Q[-1][0]]; K.sk.rura(np.array(P), r, [10, 6][K.lod], 'zloto')
    for q, n in Q[1:-1]: K.sk.rura(np.array([q, q + n * wys]), r, [10, 6][K.lod], 'zloto')


# ── Dźwigowy ──

KIE = SXY(suma(walec(.475, .90, .02, (X0, GY, 0), 'y'), pudelko((1.02, .90, .9), .06, (X0, GY, -.52)), r=.02))      # miejsce na biodro
OTW = SXY(walec(.355, .5, .012, (X0, GY + .52, 0), 'y'))                 # otwór, w którym widać pokrywę biodra


def _barki(K, zg, zb, barwa=.16):
    """Cztery barki: blok nad biodrem i dwie okrągłe łapy, które trzymają jego oś. `zg`: góra bloku, `zb`: spód, `barwa`: szerokość barwnego skosu od zewnątrz."""
    l = K.lod; B = czesc(pudelko((1.36, 1.16, zg - zb), .06, (X0, GY + .02, (zg + zb) / 2)), scieta((.60, 0, .80), (X0 + .67, 0, zg - .24)), scieta((0, .60, .80), (0, GY + .60, zg - .26)), scieta((.70, .70, 0), (X0 + .67, GY + .34, 0)), scieta((.80, 0, -.60), (X0 + .67, 0, zb + .10)), r=.035)
    G = SXY(suma(B, tarcza([(X0, 0), (X0, zg - .56)], .50, .53, .15, GY + .525, .03), tarcza([(X0, 0), (X0, zg - .56)], .50, .53, .12, GY - .51, .02), r=.03)); dz = [KIE, OTW]
    if l == 0: dz += [SXY(plaska((.60, 0, .80), .60 * (X0 + .67) + .80 * (zg - .24) - (barwa or .16), SM)), SXY(plaska((1, 0, 0), X0 - .28))]; sruby(K, G, [q for zn in ('y+', 'y-') for s in (-1, 1) for t in np.radians([205, 245, 295, 335]) for q in rzad(zn, s * (X0 + .43 * np.cos(t)), .43 * np.sin(t), s * (X0 + .43 * np.cos(t)), .43 * np.sin(t), 1)], .020)
    barw = (lambda p: .60 * (X0 + .67) + .80 * (zg - .24) - barwa - .60 * np.abs(p[0]) - .80 * p[2]) if barwa else None
    f = plytyM(K, G, roz(odsun(G, -GM), odsun(KIE, -.012), odsun(OTW, .006), r=.012), dz, barwne=barw, R=3.2, h=.0125, hr=.024)
    for s in (-1, 1):
        for zn in (-1, 1):
            K.sk.walec((s * X0, zn * GY - .44, 0), .20, .88, [28, 12, 6][l], 'szczotka', 'y', .01)
            if s > 0: reflektor(K, (X0 + .685, zn * (GY + .02), (zg + zb) / 2 - .06), (1, 0, -.22), .44, .13, ile=2)
            else: K.sk.pudlo((-X0 - .685, zn * (GY + .02), (zg + zb) / 2 - .06), (.04, .40, .11), 'kloszTyl', .008 if l < 2 else 0, 'tylne', 1.0)
    return G


def _spod(K, zs, dlug):
    """Wszystko pod skorupą: skrzynia z korytem na trawersę, prowadnice kolumn, konsole siłowników biodra, lampy w dół i liny. `zs`: spód skorupy, `dlug`: pół długości skrzyni."""
    l = K.lod; TR = roz(pudelko((2 * dlug, 3.06, zs + .42), .05, (0, 0, zs / 2 - .03)), pudelko((8, 2.58, .6), .05, (0, 0, -.33)), r=.03); K.bryla(TR, 'kompozyt', .020, R=dlug + .4, c=(0, 0, .1))
    kon = SXY(suma(pudelko((.40, 1.02, .16), .03, (.95, 1.93, zs - .04)), pudelko((.34, .46, zs + .10), .03, (.95, GY, zs / 2 + .01)), r=.03)); K.bryla(kon, P3, .0125, R=2.7)
    for x in (-.60, .60):
        for y in (-.46, .46): K.sk.obrotowa([(.225, .06), (.225, -.36), (.262, -.39), (.262, -.48), (.240, -.52), (.185, -.52), (.174, -.46)], [36, 14, 7][l], ['pancerz', 'szczotka', ZP, 'szczotka', 'szczotka', 'czern'], c=(x, y, 0), kat=30, odwroc=True)
    for zn in (-1, 1):
        for s in (-1, 1):
            uchaS(K, (s * (X0 - 1.10), zn * GY, -.115), .070, .13, .16, (0, 0, -1)); reflektor(K, (s * 1.28, zn * 1.415, -.245), (0, zn * -.25, -1), .30, .13, X)
            waz(K, [(s * 1.10, zn * 1.60, zs - .12), (s * 1.24, zn * 1.72, -.02), (s * 1.44, zn * 1.82, -.12), (s * 1.62, zn * 1.88, .02)], .030)


def _czolo(K, P, kier, z0, z1, zj, pola, wch=.13, szer=1.45, kat=128, zdol=None, barwne=None, strefy=()):
    """Przód albo tył kadłuba pod okapem: pas czujników między `z0` a `z1` i pod nim żuchwa z płyt do wysokości `zj`, wysunięta przed szyby."""
    J = sciany(wsun(P, wch), [(0, 90), (zj + .12, kat)], .03, (pod(z0), nad(zj if zdol is None else zdol), lambda p: np.abs(p[1]) - szer, lambda p: 1.2 - kier * p[0])); dz = []
    odc = wycinek(wsun(P, wch + .13), (0, 1, szer - .02), (0, -1, szer - .02), (-kier, 0, -1.2), kier=kier)
    if K.lod == 0: dz = [plaska((0, 1, 0), y) for y in sorted({round(float(q[1]), 3) for s in odc for q in s if abs(q[1]) < szer - .1})]
    plytyM(K, J, odsun(J, -GM), dz, barwne=barwne, strefy=strefy, R=2.4, c=(kier * 2.3, 0, 0), h=.0110, hr=.022); pas_czujnikow(K, odc, z0, z1, pola); return J


DZ = dict(
    # A: długa skorupa nakrywa cały kontener i biodra; B: krótka i szeroka siedzi między barkami, a kontener wystaje z przodu i z tyłu
    A=dict(P=obrys([(3.42, .66), (3.02, 1.52), (2.20, 2.20), (1.05, 2.56), (-1.00, 2.56), (-2.10, 2.30), (-2.85, 1.72), (-3.05, 1.10)]), zr=boki([.57, .61, .62, .62, .62, .62, .62], .62, .56), skos=boki([19, 24, 27, 27, 27, 26, 25], 24, 16.5), dol=.50, kop=(1.26, -.35, .020, .045)),
    B=dict(P=obrys([(2.42, 0), (2.12, .98), (1.70, 1.66), (1.10, 2.40), (.58, 2.88), (-.60, 2.88), (-1.05, 2.40), (-1.60, 1.60), (-1.95, .95)])[:-1], zr=[.28, .30, .32, .33, .34, .33, .32, .32, .32, .32, .32, .33, .34, .33, .32, .30, .28], skos=[20.5, 28, 27, 22, 20, 22, 27, 28, 25, 28, 27, 22, 20, 22, 27, 28, 20.5], dol=.20, kop=(1.03, 0, .030, .035)))


def d_korpusA(K):
    l = K.lod; V = DZ['A']; P = V['P']; S0 = sciany(P, [(0, 90), (V['zr'], V['skos'])], .055, (kopula(*V['kop']), nad(V['dol']))); prz, tyl = glebia(P, (15, 0, 14)), glebia(P, (7, 6, 8)); pas = lambda p: np.abs(p[1]) - .56 - .095 * (3.30 - p[0])
    # środkowa płyta leży wyżej od sąsiednich, więc daje cień widoczny z góry
    S = suma(S0, czesc(odsun(S0, .05), lambda p: pas(p) + .05, lambda p: p[0] - 1.22, lambda p: -1.50 - p[0], nad(.8), r=.018)); dz = [lambda p: np.abs(pas(p)) - FUGA / 2, plaska((1, 0, 0), 1.27, FUGA), lambda p: np.maximum(np.abs(p[0] + 1.55) - FUGA / 2, .8 - p[2]), lambda p: np.abs(prz(p) - .36) - FUGA / 2, lambda p: np.abs(tyl(p) - .30) - FUGA / 2]
    for zn in (-1, 1): wiatrak(K, S, -2.12, zn * .60, .34, dz); zaluzja(K, S, -1.02, zn * 1.34, .74, .44, 7, dz)
    if l == 0: dz += [klapaS(K, S, 'z+', -1.02, 0, .66, .84), SY(klapaS(K, S, 'z+', .62, 1.50, .56, .42))]; sruby(K, S, [q for zn in (-1, 1) for q in rzad('z+', 1.10, zn * .56, -1.40, zn * .80, 7) + rzad('z+', 1.45, zn * .92, 1.45, zn * 1.70, 4) + rzad('z+', -1.75, zn * 1.25, -1.75, zn * 1.95, 4)], .021)
    paski = lambda p: np.maximum(tyl(p) - .30, np.abs((p[1] + p[0] + 40) % .40 - .20) * .7071 - .071)
    plytyM(K, S, odsun(S, -GS), dz, strefy=[('grafit', paski)], barwne=lambda p: np.minimum(prz(p) - .36, tyl(p) - .30), R=3.7, c=(0, 0, .9), h=.0130, hr=.028)
    farbaZ(K, S, '20', .86, .28, 0); [farbaZ(K, S, 'TERRA NOVA', .30, -.14, zn * 2.05, -90 * zn, naciag=1.15) for zn in (-1, 1)]; listwa(K, S, wycinek(wsun(P, .18), (-1, 0, -2.75)))
    [kaptur(K, S, 1.62, zn * .42) for zn in (-1, 1)]; [antena(K, szczyt(K, S, -2.62, zn * .52)[0]) for zn in (-1, 1)]; [uchwyty(K, S, [(1.05, zn * 1.12), (.55, zn * 1.12), (.05, zn * 1.12)]) for zn in (-1, 1)]
    for zn in (-1, 1): q, n = szczyt(K, S, -1.95, zn * 1.62); kogut(K, q, Z, .085)
    # pod okapem: barki, bębny między siłownikami, przód i tył
    _barki(K, .66, .08); _spod(K, V['dol'], 2.75)
    for zn in (-1, 1): beben(K, (0, zn * 2.10, .12), .30, 1.10); K.bryla(SX(suma(pudelko((.16, .62, .62), .03, (.68, zn * 2.06, .20)), pudelko((.14, .40, .30), .03, (.80, zn * 2.06, .10)), r=.02)), 'kompozyt', .0125, R=1.0, c=(0, zn * 2.06, .2))
    J = _czolo(K, P, 1, .18, .50, -.14, ['s', 'sso', 's'], barwne=lambda p: 1.06 - np.abs(p[1]), strefy=[('grafit', lambda p: np.maximum(1.06 - np.abs(p[1]), np.abs((np.abs(p[1]) + p[2] + 40) % .26 - .13) * .7071 - .046))]); farbaM(K, J, 'TERRA NOVA', .115, 'x+', 0, .095)
    _czolo(K, P, -1, .22, .50, -.10, ['t', 'lsl', 't'])


def d_korpusB(K):
    l = K.lod; V = DZ['B']; P = V['P']; S0 = sciany(P, [(0, 90), (V['zr'], V['skos'])], .055, (kopula(*V['kop']), nad(V['dol']))); prz, tyl = glebia(P, (0, 16, 1, 15)), glebia(P, (8, 7, 9)); pas = lambda p: np.abs(p[1]) - .74 - .08 * p[0]
    S = suma(S0, czesc(odsun(S0, .05), lambda p: pas(p) + .05, lambda p: p[0] - .80, lambda p: -.92 - p[0], nad(.6), r=.018)); dz = [lambda p: np.maximum(np.abs(pas(p)) - FUGA / 2, p[0] - .85), lambda p: np.maximum(np.abs(p[1]) - FUGA / 2, .85 - p[0]), plaska((1, 0, 0), .85, FUGA), plaska((1, 0, 0), -.97, FUGA), lambda p: np.abs(prz(p) - .34) - FUGA / 2, SY(plaska((0, 1, 0), 1.98, FUGA))]
    for zn in (-1, 1): wiatrak(K, S, -1.36, zn * .46, .29, dz); zaluzja(K, S, -.02, zn * 1.38, .90, .56, 8, dz)
    if l == 0: dz += [SY(klapaS(K, S, 'z+', 0, 2.38, .62, .44))]; sruby(K, S, [q for zn in (-1, 1) for q in rzad('z+', .66, zn * .68, -.80, zn * .56, 4) + rzad('z+', .70, zn * 1.10, .55, zn * 1.80, 3) + rzad('z+', -.82, zn * 1.05, -.70, zn * 1.80, 3) + rzad('z+', 1.02, zn * .16, 1.86, zn * .16, 4)], .021)
    paski = lambda p: np.maximum(tyl(p) - .26, np.abs((p[1] + p[0] + 40) % .40 - .20) * .7071 - .071)
    plytyM(K, S, odsun(S, -GS), dz, strefy=[('grafit', paski)], barwne=lambda p: np.minimum(prz(p) - .34, tyl(p) - .26), R=3.2, c=(0, 0, .6), h=.0130, hr=.028)
    farbaZ(K, S, '20', .80, -.05, 0); listwa(K, S, wycinek(wsun(P, .17), (-1, 0, -1.62)))
    [kaptur(K, S, 1.12, zn * .62) for zn in (-1, 1)]; [antena(K, szczyt(K, S, -1.60, zn * .92)[0]) for zn in (-1, 1)]
    _barki(K, .62, .08, None); _spod(K, V['dol'], 1.75)
    # zasobniki na barkach: osłona bębna z oknem na linę, z każdego schodzi lina do rogu chwytnicy
    luk = [(-.52, 0), (.52, 0), (.50, .14), (.37, .30), (.15, .38), (-.15, .38), (-.37, .30), (-.50, .14)]
    for s in (-1, 1):
        for zn in (-1, 1):
            c = A(s * (X0 + .02), zn * (GY + .05), .58); f = roz(bok(luk, 1.04, 0, .03, .035), lambda p: np.maximum(prostokat(.50, .60, .06)(p[0], p[1]), .10 - p[2]), lambda p: np.maximum(np.abs(p[1]) - .40, np.sqrt(p[0] ** 2 + (p[2] - .08) ** 2) - .29), r=.014); F = gdzie(f, c); ram = lambda p, c=c: np.maximum(prostokat(.72, .82, .09)(p[0] - c[0], p[1] - c[1]), c[2] + .12 - p[2])
            plytyM(K, F, None, [plaska((0, 1, 0), c[1] + q, SM) for q in (-.46, .46)] if l == 0 else [], barwne=ram, R=.9, c=tuple(c + A(0, 0, .2)), h=.0110); beben(K, tuple(c + A(0, 0, .09)), .215, .66, Y, 9, 'szczotka'); K.sk.walec((s * 2.22, zn * 1.43 - .05, -.02), .15, .10, [30, 14, 7][l], 'szczotka', 'y', .012)
            if l < 2: K.sk.rura(np.array([(s * 2.36, zn * 1.43, .0), (s * 2.70, zn * 1.12, -.86)]), .024, [10, 5][l], 'szczotka')
            if zn == s: q, _ = szczyt(K, F, float(c[0]), float(c[1]) + zn * .46); kogut(K, q, Z, .075)
    J = _czolo(K, P, 1, -.11, .20, -.41, ['s', 'ss', 'so', 's'], barwne=lambda p: 1.10 - np.abs(p[1]), strefy=[('grafit', lambda p: np.maximum(1.10 - np.abs(p[1]), np.abs((np.abs(p[1]) + p[2] + 40) % .26 - .13) * .7071 - .046))]); [farbaM(K, J, s, .105, 'x+', y, -.20) for s, y in (('TERRA', -.25), ('NOVA', .23))]      # szew żuchwy zostaje między słowami
    _czolo(K, P, -1, -.07, .20, -.36, ['t', 'lsl', 't'])


# ── Budowlany ──

BU = dict(
    # A: szeroka skorupa z ramieniem po prawej, pas czujników zawija się na lewy bok; B: ramię w osi, skorupa rozcięta na dwa płaty, silnik to garb wzdłuż grzbietu
    A=dict(P=[(1.98, -.35), (1.74, 1.02), (1.32, 1.58), (.55, 1.86), (-1.30, 1.86), (-2.15, 1.58), (-2.65, 1.00), (-2.65, -1.00), (-2.15, -1.58), (-1.30, -1.86), (.10, -1.86), (.98, -1.56), (1.60, -1.02)], zr=[.79, .80, .83, .85, .85, .85, .85, .85, .85, .85, .83, .81, .80], skos=[16, 22, 26, 29, 28, 26, 25, 26, 28, 29, 26, 21, 17], dol=.74, kop=(1.42, -.45, .030, .050), yb=MB.YB),
    B=dict(P=obrys([(1.96, .40), (1.70, 1.12), (1.18, 1.64), (.35, 1.90), (-.45, 1.86), (-1.60, 1.46), (-2.50, .95), (-2.95, .50)]), zr=boki([.79, .81, .83, .84, .84, .84, .84], .84, .79), skos=boki([18, 24, 28, 30, 28, 27, 28], 30, 16), dol=.74, kop=(1.38, .10, .045, .060), yb=0.0))
W_B = {**MB.W, 'maszt': (.80, 0, .84), 'nogaMasztu': (1.24, 0, .12)}


def _koziol(K, YB):
    """Nasada ramienia we wnęce skorupy: dwie blachy, sworzeń i ucha siłowników."""
    l = K.lod; mx, _, mz = MB.W['maszt']; nx, _, nz = MB.W['nogaMasztu']; B = suma(*[bok([(-.10, .20), (1.36, .20), (1.38, .30), (1.12, .52), (mx + .19, mz + .08), (mx + .06, mz + .20), (mx - .10, mz + .20), (mx - .22, mz + .08), (.30, .60), (-.10, .34)], .075, YB + s * .305, .02, .012) for s in (-1, 1)], r=0)
    if l == 0: B = roz(B, wyciagniecie(prostokat(.34, .22, .08, (.44, .62)), 2.0, .01, os='y'), r=.008)
    K.bryla(B, P3, .0100, R=1.1, c=(.6, YB, .5)); K.sk.walec((mx, YB - .37, mz), .085, .74, [30, 12, 7][l], 'szczotka', 'y', .012); K.sk.walec((nx, YB - .46, nz + .0), .055, .92, [22, 10, 6][l], 'szczotka', 'y', .01); K.bryla(suma(*[pudelko((.26, .05, .24), .015, (nx - .02, YB + s, .20)) for s in (-.255, .255, -.425, .425)], r=0), P3, .0095, R=.6, c=(nx, YB, .2))
    if l == 0: [sr(K, (mx + .105 * np.cos(t), YB + s * .345, mz + .105 * np.sin(t)), (0, s, 0), .014) for s in (-1, 1) for t in np.linspace(0, 2 * PI, 6, endpoint=False)]
    wiazka(K, [(.02, YB, .92), (.24, YB, 1.24), (.62, YB, 1.40), (.92, YB, 1.36), (1.14, YB, 1.24)], 4, .058, .024, Y, (.30, .70))


def _kolnierz(K, S0, wneka, yb):
    """Podniesiony kołnierz wokół wnęki, z której wyrasta ramię."""
    d2 = lambda p: np.maximum(np.abs(p[1] - yb) - .50, -.16 - p[0]); K.bryla(roz(czesc(odsun(S0, .050), lambda p: d2(p) - .10, nad(.95), lambda p: p[0] - 1.30, r=.014), wneka, r=.012), P3, .0105, R=1.6, c=(.6, yb, 1.2))


def _misa(K, P, wneka, zj, yb):
    """Dolna część kadłuba na obrotnicy: podcięta skrzynia pod skorupą, cofnięta tak, żeby uda i kolana miały miejsce."""
    M_ = suma(sciany(wsun(P, .42), [(0, 90), (zj, 148)], .04, (pod(.80), nad(.10))), walec(1.02, .30, .03, (0, 0, .16)), r=.03); M_ = roz(M_, wneka, lambda p: np.maximum(np.maximum(1.04 - p[0], np.abs(p[1] - yb) - .50), p[2] - .5), r=.02); K.bryla(M_, 'kompozyt', .018, R=3.1, c=(-.3, 0, .4)); K.sk.obrotowa([(.70, -.02), (.90, -.02), (.92, .0), (.92, .05), (.70, .05)], [80, 30, 12][K.lod], 'szczotka', kat=28)


def _zuchwa(K, P, granice, z0, z1, zj, pola, kier=1, wch=.13, kat=150, barwne=None, strefy=()):
    """Jak `_czolo`, ale na dowolnym wycinku obrysu (płat skorupy obok ramienia)."""
    J = sciany(wsun(P, wch), [(0, 90), (z0 - .10, kat)], .03, (pod(z0), nad(zj), *[lambda p, g=g: g[0] * p[0] + g[1] * p[1] - g[2] for g in granice])); odc = wycinek(wsun(P, wch + .12), *[(a, b, c - .02) for a, b, c in granice], kier=kier); dz = []
    if K.lod == 0:
        for _, b in odc[:-1]: n = norm(A(b[0] + .3, b[1], 0)); dz.append(lambda p, b=b, n=n: np.abs((p[0] - b[0]) * n[1] - (p[1] - b[1]) * n[0]) - SM / 2)      # szew w każdym narożu obrysu
    m = np.mean([s[0] + s[1] for s in odc], 0) / 2; plytyM(K, J, odsun(J, -GM), dz, barwne=barwne, strefy=strefy, R=1.9, c=(float(m[0]) * .8, float(m[1]) * .8, (z0 + zj) / 2), h=.0105, hr=.020); pas_czujnikow(K, odc, z0, z1, pola); return J


def _przeciwwaga(K, x0, x1, b, z0, z1):
    """Ciężki stalowy blok pod tylnym okapem, z pasami ostrzegawczymi i światłami."""
    l = K.lod; P0 = czesc(pudelko((x1 - x0, 2 * b, z1 - z0), .07, ((x0 + x1) / 2, 0, (z0 + z1) / 2)), SY(scieta((-.70, .70, 0), (x0, b - .34, 0))), scieta((-.70, 0, -.70), (x0, 0, z0 + .26)), r=.035); dp = [lambda p: np.maximum(np.abs(np.abs(p[1]) - b * .52) - SM / 2, p[0] - x0 - .30)] if l == 0 else []
    paski = lambda p: np.maximum(zebra('x-', 0, z0 + .40, 2 * b - .72, .26, .120)(p), p[0] - x0 - .3); sruby(K, P0, rzad('x-', -b * .40, z1 - .12, b * .40, z1 - .12, 3), .024); plytyM(K, P0, odsun(P0, -GM), dp, mat=P3, barwne=paski, R=b + .6, c=((x0 + x1) / 2, 0, (z0 + z1) / 2), h=.0110, hr=.022)
    for zn in (-1, 1): K.sk.pudlo((x0 - .008, zn * (b - .46), z1 - .16), (.03, .22, .10), 'kloszTyl', .008, 'tylne', 1.0); ucho(K, (x0, zn * b * .30, z0 + .38), (-1, 0, 0), .055)


def _fartuch(K, zn, x0, x1, y, z0, z1, numer):
    """Boczna osłona wisząca pod okapem między nogami: opuszcza bryłę niżej i niesie stopnie, klapę i numer."""
    s = 'y+' if zn > 0 else 'y-'; m, w = (x0 + x1) / 2, x1 - x0; F = czesc(pudelko((w, .20, z1 - z0), .035, (m, zn * y, (z0 + z1) / 2)), scieta((0, zn * .97, -.24), (0, zn * (y + .10), z1 - .12)), scieta((.80, 0, -.60), (x1, 0, z0 + .24)), scieta((-.80, 0, -.60), (x0, 0, z0 + .24)), r=.022); dz = []
    if K.lod == 0: dz = [plaska((0, 0, 1), z0 + .13), klapaS(K, F, s, m - w * .22, (z0 + z1) / 2 + .04, .44, .32)]
    plytyM(K, F, odsun(F, -GM), dz, barwne=pod(z0 + .13), R=w * .75, c=(m, zn * y, (z0 + z1) / 2), h=.0100, hr=.020); farbaM(K, F, numer, .26, s, m + w * .22, (z0 + z1) / 2 + .05); szczeble(K, (m, zn * (y + .04), z0 + .02), (0, zn, 0), 2, .20, .36, .13, .014)
    # za osłoną zbiornik hydrauliki z wężem, żeby pod okapem nie ziała dziura
    zbiornik(K, (x0 - 1.06, zn * (y - .14), .52), (x0 - .10, zn * (y - .14), .52), .165, 'szczotka'); waz(K, [(x0 - .16, zn * (y - .16), .60), (x0 + .02, zn * (y - .20), .66), (x0 + .20, zn * (y - .30), .58)], .026)


def b_nadwozieA(K):
    l = K.lod; V = BU['A']; P = V['P']; yb = V['yb']; wn = lambda p: np.maximum(np.maximum(np.abs(p[1] - yb) - .50, -.16 - p[0]), .24 - p[2]); prz, tyl = glebia(P, (0, 1, 12, 11)), glebia(P, (6, 5, 7)); S0 = sciany(P, [(0, 90), (V['zr'], V['skos'])], .050, (kopula(*V['kop']), nad(V['dol'])))
    # garb silnika z tyłu
    H = sciany(obrys([(-.72, 1.00), (-1.00, 1.20), (-2.00, 1.12), (-2.30, .78)]), [(0, 90), (1.24, boki([60, 64, 58], 52, 40))], .045, (kopula(1.84, -1.4, .03, .05), nad(.9))); srod = lambda p: np.abs(p[1] - .62) - .52
    S = suma(S0, czesc(odsun(S0, .045), srod, lambda p: p[0] - 1.18, lambda p: -.42 - p[0], nad(1.0), r=.016), r=0); dz = [wn, lambda p: np.abs(srod(p) - .05) - FUGA / 2, plaska((1, 0, 0), 1.22, FUGA), lambda p: np.maximum(np.abs(p[0] + .46) - FUGA / 2, 1.0 - p[2]), lambda p: np.abs(prz(p) - .32) - FUGA / 2]
    if l == 0: dz += [klapaS(K, S, 'z+', -.12, 1.46, .46, .32)]; sruby(K, S, rzad('z+', 1.05, .20, -.30, .20, 5) + rzad('z+', 1.05, 1.04, -.30, 1.04, 5) + rzad('z+', .10, -1.10, -.60, -1.10, 3), .019)
    paski = lambda p: np.maximum(tyl(p) - .26, np.abs((p[1] + p[0] + 40) % .36 - .18) * .7071 - .064)
    plytyM(K, S, roz(odsun(S, -GS), odsun(wn, .03), r=.01), dz, strefy=[('kompozyt', lambda p: np.maximum(np.abs(p[1] - yb) - .53, -.19 - p[0])), ('grafit', paski)], barwne=lambda p: np.minimum(prz(p) - .32, tyl(p) - .26), R=2.8, c=(-.4, 0, 1.05), h=.0120, hr=.024)
    _kolnierz(K, S0, wn, yb); dh = [SY(kratka('y+', -1.50, 1.56, .86, .30, .080, .042)), lambda p: np.maximum(np.abs(p[1]) - FUGA / 2, p[0] + 1.02)]
    for zn in (-1, 1): wiatrak(K, H, -1.62, zn * .50, .32, dh)
    if l == 0: dh += [kratka('x+', 0, 1.50, 1.30, .30, .080, .042)]; sruby(K, H, [q for zn in (-1, 1) for q in rzad('z+', -1.08, zn * .24, -1.08, zn * .84, 3) + rzad('z+', -2.06, zn * .24, -2.06, zn * .70, 2)], .019)
    plytyM(K, H, odsun(H, -GS), dh, barwne=lambda p: np.maximum(-1.20 - p[0], 1.40 - p[2]), R=1.8, c=(-1.5, 0, 1.4), h=.0110, hr=.024)
    farbaZ(K, S, '21', .62, .42, .62); listwa(K, S, wycinek(wsun(P, .16), (-1, 0, -1.02), (0, -1, -.10)) + wycinek(wsun(P, .16), (-1, 0, -.86), (0, 1, -1.04)), .05); kaptur(K, S, 1.42, .62, (.40, .34, .10))
    for zn in (-1, 1): antena(K, szczyt(K, S, -2.32, zn * .98)[0], .74); wydech(K, (-2.04, zn * .80, 1.46), (-.30, 0, .95), .105, .40)
    q, _ = szczyt(K, S, -.72, 1.44); kogut(K, q, Z, .075); q, _ = szczyt(K, S, -.72, -1.44); kogut(K, q, Z, .075); uchwyty(K, S, [(.72, 1.40), (.42, 1.46), (.12, 1.50)])
    _koziol(K, yb); _misa(K, P, wn, .40, yb); _przeciwwaga(K, -2.80, -1.86, 1.36, -.12, .74)
    _zuchwa(K, P, [(0, -1, -.07), (-1, 0, .10)], .46, .74, .24, ['lso', 's', 'l', 's'], barwne=lambda p: np.maximum(1.12 - p[1], .5 - p[0])); _zuchwa(K, P, [(0, 1, -.99), (-1, 0, .10)], .46, .74, .24, ['s', 'l', 's'], barwne=lambda p: np.maximum(1.12 + p[1], .5 - p[0]))
    [_fartuch(K, zn, -.66, .62, 1.50, .06, .78, '21') for zn in (-1, 1)]


def b_nadwozieB(K):
    l = K.lod; V = BU['B']; P = V['P']; yb = 0.0; wn = lambda p: np.maximum(np.maximum(np.abs(p[1]) - .50, -.16 - p[0]), .24 - p[2]); prz, tyl = glebia(P, (15, 0, 14, 1, 13)), glebia(P, (7, 6, 8)); S0 = sciany(P, [(0, 90), (V['zr'], V['skos'])], .050, (kopula(*V['kop']), nad(V['dol'])))
    # grzbiet silnika od nasady ramienia do ogona, coraz węższy i niższy
    H = sciany(obrys([(-.17, .58), (-.42, .70), (-1.90, .56), (-2.70, .38)]), [(0, 90), (1.10, boki([72, 66, 66], 50, 78))], .040, (scieta((-.17, 0, .985), (-.40, 0, 1.86)), nad(.8))); plat = lambda p: np.abs(np.abs(p[1]) - 1.12) - .38
    S = suma(S0, czesc(odsun(S0, .045), plat, lambda p: p[0] - 1.22, lambda p: -.52 - p[0], nad(.95), r=.016)); dz = [wn, lambda p: np.maximum(np.abs(np.abs(p[1]) - 1.55) - FUGA / 2, -1.2 - p[0]), plaska((1, 0, 0), 1.26, FUGA), plaska((1, 0, 0), -.56, FUGA), lambda p: np.abs(prz(p) - .30) - FUGA / 2, plaska((1, 0, 0), -1.70, FUGA)]
    for zn in (-1, 1): zaluzja(K, S, -1.12, zn * 1.08, .72, .36, 7, dz)
    if l == 0: sruby(K, S, [q for zn in (-1, 1) for q in rzad('z+', 1.10, zn * .84, -.40, zn * .84, 5) + rzad('z+', 1.05, zn * 1.40, -.40, zn * 1.40, 5)], .019)
    paski = lambda p: np.maximum(tyl(p) - .24, np.abs((p[1] + p[0] + 40) % .36 - .18) * .7071 - .064)
    plytyM(K, S, roz(odsun(S, -GS), odsun(wn, .03), r=.01), dz, strefy=[('kompozyt', lambda p: np.maximum(np.abs(p[1]) - .53, -.19 - p[0])), ('grafit', paski)], barwne=lambda p: np.minimum(prz(p) - .30, tyl(p) - .24), R=2.9, c=(-.5, 0, 1.05), h=.0120, hr=.024)
    _kolnierz(K, S0, wn, yb); dh = [SY(kratka('y+', -1.12, 1.44, 1.00, .30, .080, .042))]
    for x, r in ((-.74, .30), (-1.44, .27), (-2.06, .23)): wiatrak(K, H, x, 0, r, dh)
    if l == 0: dh += [plaska((1, 0, 0), -1.08), plaska((1, 0, 0), -1.76)]
    plytyM(K, H, odsun(H, -GS), dh, barwne=lambda p: -.36 - p[0], R=1.9, c=(-1.4, 0, 1.3), h=.0110, hr=.024)
    [farbaZ(K, S, '21', .56, .36, zn * 1.12) for zn in (-1, 1)]; listwa(K, S, [s for zn in (-1, 1) for s in wycinek(wsun(P, .15), (-1, 0, -1.10), (0, zn, -.52))], .05); [kaptur(K, S, 1.42, zn * .86, (.38, .32, .10)) for zn in (-1, 1)]
    for zn in (-1, 1):
        antena(K, szczyt(K, S, -2.44, zn * .62)[0], .74); wydech(K, (-1.62, zn * .74, 1.04), (-.50, zn * .10, .86), .095, .50); q, _ = szczyt(K, S, -.90, zn * 1.52); kogut(K, q, Z, .075)
    _koziol(K, 0.0); _misa(K, P, wn, .40, 0.0); _przeciwwaga(K, -3.06, -2.00, .98, -.10, .74)
    for zn in (-1, 1): _zuchwa(K, P, [(0, -zn, -.53), (-1, 0, .10)], .46, .74, .24, ['ls', 's', 'l'] if zn > 0 else ['', 'l', 's', 'ol'], barwne=lambda p: np.maximum(1.20 - np.abs(p[1]), .5 - p[0])); _fartuch(K, zn, -.62, .60, 1.52, .06, .78, '21')
