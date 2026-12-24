# PRZYRODA TARASU MIASTA (tor 21): góry z erozją, doliny, rzeki, jeziora, lasy, parki i miasto, które im ustępuje.
# Opis użycia: PRZYRODA.md obok. Przykład: koncepcje/proba-przyroda/koncepcja.py.
#   import przyroda
#   k = przyroda.Krajobraz(-14000, 24000);  k.dolina(…); k.gory(…); k.rzeka(…); k.jezioro(…); k.postaw(baza)
# Układ krajobrazu: x — metry po łuku od początku miejsca (jak w `baza`), g — metry w poziomie od krawędzi tarasu przy
# kanale (y = −2160 − g; na płaskiej części to samo co t planu), h — metry w pionie nad płaską częścią tarasu.
# Bez zmian w plikach bazy: usuwanie zabudowy owija `baza._zbierz` i `baza._wstaw_siatke` w tym procesie.
import hashlib
import heapq
import json
import math
import os
import sys
import time
from pathlib import Path
import numpy as np

TU = Path(__file__).resolve().parent
if str(TU) not in sys.path: sys.path.insert(0, str(TU))
import trasa
from trasa import R_RINGU

REPO = TU.parents[3]
PAMIEC = REPO / '.tmp/blender/tor21/przyroda/pamiec'
WERSJA = 39                                          # zmiana wzorów map = nowy numer (unieważnia pamięć na dysku)
BRZEG, POZIOM, ZALOM, LUK, SZER_TARASU = 2160.0, -419.0, 8800.0, 3770.0, 18432.0
OBWOD = 37856191.47575701
ZIELEN_NAD_WODA = 420.0                              # tyle metrów łąki i lasu ma każdy brzeg, zanim zacznie się miasto
T0 = time.time()


def log(*a): print(f'[przyroda {time.time() - T0:6.1f} s]', *a, flush=True)


# ═══ Szum i próbkowanie map ═══════════════════════════════════════════════════════════════════════════════════════════
_TABLICE = {}


def szum(x, y, z=0):
    """Szum gradientowy 2D, ok. −1…1. `z` — ziarno."""
    if z not in _TABLICE:
        r = np.random.default_rng(z + 917); a = r.random(2048) * 2 * np.pi
        _TABLICE[z] = (r.permutation(2048).astype(np.int32), np.cos(a).astype(np.float32), np.sin(a).astype(np.float32))
    p, gx, gy = _TABLICE[z]
    x, y = np.asarray(x, np.float64), np.asarray(y, np.float64)
    xf, yf = np.floor(x), np.floor(y)
    fx, fy = (x - xf).astype(np.float32), (y - yf).astype(np.float32)
    ix, iy = xf.astype(np.int64) & 2047, yf.astype(np.int64) & 2047
    u = fx * fx * fx * (fx * (fx * 6 - 15) + 10); v = fy * fy * fy * (fy * (fy * 6 - 15) + 10)
    a, b = p[ix], p[(ix + 1) & 2047]; iy1 = (iy + 1) & 2047

    def g(q, j, dx, dy):
        h = p[(q + j) & 2047]
        return gx[h] * dx + gy[h] * dy
    n0 = g(a, iy, fx, fy); n0 = n0 + (g(b, iy, fx - 1, fy) - n0) * u
    n1 = g(a, iy1, fx, fy - 1); n1 = n1 + (g(b, iy1, fx - 1, fy - 1) - n1) * u
    return (n0 + (n1 - n0) * v) * 1.45


def fbm(x, y, okt=5, z=0, zanik=.5):
    s, a, n = 0.0, 1.0, 0.0
    for i in range(okt):
        f = 2.03 ** i
        s = s + a * szum(x * f + i * 17.3, y * f - i * 9.1, z + i); n += a; a *= zanik
    return s / n


def gladko(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def probka(a, x, y, sposob=3):
    """Mapa `a` w ułamkowych numerach komórek (x — kolumna, y — wiersz): sześcienna (3) albo liniowa (1)."""
    ny, nx = a.shape; q = a.ravel()
    xf, yf = np.floor(x), np.floor(y); fx, fy = (x - xf).astype(np.float32), (y - yf).astype(np.float32)
    xi, yi = xf.astype(np.int64), yf.astype(np.int64)
    if sposob == 1:
        w = lambda t: (1 - t, t); o = 0
    else:
        w = lambda t: (-.5 * t + t * t - .5 * t ** 3, 1 - 2.5 * t * t + 1.5 * t ** 3, .5 * t + 2 * t * t - 1.5 * t ** 3, -.5 * t * t + .5 * t ** 3); o = 1
    wx, wy = w(fx), w(fy); s = 0.0
    for j in range(len(wy)):
        r = np.clip(yi + j - o, 0, ny - 1) * nx; t = 0.0
        for i in range(len(wx)): t = t + wx[i] * q[r + np.clip(xi + i - o, 0, nx - 1)]
        s = s + wy[j] * t
    return s


def _powieksz(a, ny, nx):
    y = (np.arange(ny) + .5) * a.shape[0] / ny - .5; x = (np.arange(nx) + .5) * a.shape[1] / nx - .5
    return probka(a, np.broadcast_to(x[None], (ny, nx)), np.broadcast_to(y[:, None], (ny, nx)))


def rozmyj(a, r):
    """Rozmycie pudełkowe w trzech przebiegach (≈ Gauss o promieniu r komórek)."""
    r = max(1, int(r))
    for _ in range(3):
        for os_ in (0, 1):
            b = np.pad(a, [(r + 1, r) if q == os_ else (0, 0) for q in range(2)], 'edge').cumsum(os_, dtype=np.float64)
            n = a.shape[os_]
            a = (np.take(b, np.arange(2 * r + 1, 2 * r + 1 + n), os_) - np.take(b, np.arange(n), os_)) / (2 * r + 1)
    return a


# ═══ Taras: zgięcie i przekrój (src/game/ringStocznia/dzielnice21.js) ═════════════════════════════════════════════════
def zgiecie(s):
    """`zgiecie21` z gry dla drogi s [m] po całym ringu."""
    n = round(OBWOD / 146000); zesp = OBWOD / n
    s = np.asarray(s, float); odc = np.rint(s / zesp).astype(np.int64); w = np.zeros(s.shape)
    x = np.abs(s - odc * zesp)
    for o in np.unique(odc):
        nr = int(o % n); m = ((nr ^ (nr >> 5)) * 0x9e3779b1) & 0xffffffff
        pocz, spad = 5700 + (m & 8191), 24300 + ((m >> 14) & 16383)
        wys = 1 if nr == 0 or m % 5 < 3 else .49 if m % 5 == 3 else 0
        q = odc == o; w[q] = wys * (1 - gladko(0, 1, (x[q] - pocz) / spad))
    return w


def poklad(f, g):
    """Wysokość pokładu tarasu [m nad płaską częścią] w odległości poziomej g od krawędzi; nieskończoność za ścianą."""
    f, g = np.broadcast_arrays(np.asarray(f, float), np.asarray(g, float))
    u = np.maximum(g - ZALOM, 0); k = np.maximum(f, 1e-6) * (np.pi / 2 / LUK); fi = np.minimum(f, .9999) * np.pi / 2
    na_luku = u * k < np.sin(fi)
    z = np.where(na_luku, (1 - np.sqrt(np.maximum(0, 1 - (u * k) ** 2))) / k, (1 - np.cos(fi)) / k + (u - np.sin(fi) / k) * np.tan(fi))
    return np.where(z > 20000, np.inf, z)


def przekroj(f, t, h=0.0):
    """Rozwinięcie tarasu t i wysokość h nad pokładem → (g, wysokość nad płaską częścią); `przekrojMiasta21` z gry."""
    f, t, h = np.broadcast_arrays(*(np.asarray(q, float) for q in (f, t, h))); m = np.maximum(t - ZALOM, 0); k = np.maximum(f, 1e-6) * (np.pi / 2 / LUK); d = np.minimum(m, LUK); c, s = np.cos(d * k), np.sin(d * k)
    return np.where(m > 0, ZALOM + s / k + (m - d) * c - h * s, t), np.where(m > 0, (1 - c) / k + (m - d) * s, 0) + h * c


def do_planu(x, y, z, f):
    """Punkt miejsca (x, y w układzie sceny, z) → (s po łuku, t rozwinięcia, h nad pokładem). t > 18432 — dach tarasu."""
    s = R_RINGU * np.arctan2(x, R_RINGU + y); bok = np.hypot(x, y + R_RINGU) - R_RINGU
    k = np.maximum(f, 1e-6) * (np.pi / 2 / LUK); fi = f * np.pi / 2; yl = -BRZEG - ZALOM
    kat = np.clip(np.arctan2(-(bok - yl), 1 / k - (z - POZIOM)), 0, fi)
    na_luku = (kat < fi) & (bok < yl)
    ty, tz = yl - np.sin(fi) / k, POZIOM + (1 - np.cos(fi)) / k              # koniec łuku; dalej płaszczyzna o kącie fi
    d = -(bok - ty) * np.cos(fi) + (z - tz) * np.sin(fi)
    t = np.where(bok >= yl, -BRZEG - bok, np.where(na_luku, ZALOM + kat / k, ZALOM + LUK + d))
    h = np.where(bok >= yl, z - POZIOM, np.where(na_luku, 1 / k - np.hypot(bok - yl, 1 / k - (z - POZIOM)),
                                                 (bok - ty) * np.sin(fi) + (z - tz) * np.cos(fi)))
    # Dach: nad górną krawędzią ściany. Dalej t rośnie z odległością od okapu.
    zk = tz + (SZER_TARASU - ZALOM - LUK) * np.sin(fi); dach = z > zk + 60 * f + 40
    return s, np.where(dach, SZER_TARASU + 1 + np.maximum(0, -bok - 10000), t), np.where(dach, z - zk - 844 * (.14 + .86 * f), h)


def na_scene(x, g, h):
    """(x, g, h) krajobrazu → współrzędne sceny, z krzywizną ringu. Liczby i tablice można mieszać."""
    x, g, h = np.broadcast_arrays(*(np.asarray(q, float) for q in (x, g, h))); a = x / R_RINGU; y = -BRZEG - g
    return np.stack([(R_RINGU + y) * np.sin(a), -2 * R_RINGU * np.sin(a / 2) ** 2 + y * np.cos(a), POZIOM + h], -1)


def ze_sceny(p):
    """Współrzędne sceny → (x, g, h) krajobrazu."""
    x, y, z = p[..., 0], p[..., 1], p[..., 2]
    return R_RINGU * np.arctan2(x, R_RINGU + y), -BRZEG - (np.hypot(x, y + R_RINGU) - R_RINGU), z - POZIOM


# ═══ Erozja: sieć rzeczna, wcinanie potoków, osuwiska, piargi ═════════════════════════════════════════════════════════
_SASIAD = [(-1, -1), (-1, 0), (-1, 1), (0, -1), (0, 1), (1, -1), (1, 0), (1, 1)]


def _odbiorcy(h, wolne, d, los):
    """Dokąd spływa woda z komórki: najstromszy z 8 sąsiadów, skos z losową wagą (Rho8) — bez rzek co 45°."""
    ny, nx = h.shape; q = np.full((ny + 2, nx + 2), np.inf, np.float32); q[1:-1, 1:-1] = h
    naj = np.zeros((ny, nx), np.float32); k = np.full((ny, nx), 8, np.int8)
    for i, (a, b) in enumerate(_SASIAD):
        s = (h - q[1 + a:1 + a + ny, 1 + b:1 + b + nx]) / d
        if a and b: s = s / (2 - los.random((ny, nx), np.float32))
        m = s > naj; naj[m] = s[m]; k[m] = i
    k[~wolne] = 8; k = k.ravel()
    skok = np.array([a * nx + b for a, b in _SASIAD] + [0], np.int64)
    dl = np.array([math.hypot(a, b) * d for a, b in _SASIAD] + [1], np.float32)
    return np.arange(ny * nx, dtype=np.int64) + skok[k], dl[k]


def _kolejnosc(odb):
    """Komórki pogrupowane według liczby kroków do ujścia (skakanie po wskaźnikach, bez rekurencji)."""
    poz = (odb != np.arange(len(odb))).astype(np.int32); p = odb.copy()
    while True:
        d = poz[p]
        if not d.any(): break
        poz = poz + d; p = p[p]
    o = np.argsort(poz, kind='stable')
    return o, np.searchsorted(poz[o], np.arange(poz.max() + 2))


def _sasiedzi(h, poza):
    q = np.full((h.shape[0] + 2, h.shape[1] + 2), np.nan); q[1:-1, 1:-1] = np.where(poza, np.nan, h)
    for a, b in _SASIAD: yield q[1 + a:q.shape[0] - 1 + a, 1 + b:q.shape[1] - 1 + b], math.hypot(a, b)


def _osuwiska(h, wolne, poza, d, n, kat):
    """Stok stromszy niż `kat` (tangens) osuwa się w dół."""
    for _ in range(n):
        mx = np.zeros_like(h)
        for s, l in _sasiedzi(h, poza): mx = np.fmax(mx, h - s - kat * d * l)
        h = h - np.where(wolne, mx * .5, 0)
    return h


def _pelzanie(h, wolne, poza, d, sila):
    """Powolne pełzanie gruntu (rozmycie) — zaokrągla grzbiety i dna."""
    w = 0.0
    for s, l in _sasiedzi(h, poza):
        if l == 1: w = w + np.where(np.isnan(s), 0, s - h)
    return h + np.where(wolne, np.minimum(.2, sila / d / d) * w, 0)


def eroduj(h, wypietrz, wolne, poza, d, kdt, n, los, prog=6e4, twardosc=None, pelz=60.0):
    """Wypiętrzanie i wcinanie potoków (schemat niejawny Brauna i Willetta, n = 1, m = ½) z osuwiskami.
    `wypietrz` — metry na krok; `prog` — zlewnia [m²], od której potok naprawdę wcina się w skałę."""
    ny, nx = h.shape; opad = np.where(poza, 0, d * d).astype(np.float64).ravel(); u = np.where(wolne, wypietrz, 0).ravel()
    A = opad; odb = None
    for _ in range(n):
        odb, dl = _odbiorcy(np.where(poza, np.inf, h).astype(np.float32), wolne, d, los)
        o, gr = _kolejnosc(odb); A = opad.copy()
        for l in range(len(gr) - 2, 0, -1):
            i = o[gr[l]:gr[l + 1]]; np.add.at(A, odb[i], A[i])
        F = kdt * np.sqrt(A) / dl * (A / (A + prog))
        # Skarpa nie bywa stromsza, niż pozwala skała: niżej ~31°, wyżej ~58°, twarda ławica trzyma ścianę ponad 60°.
        kat = .62 + 1.02 * gladko(250, 1800, h)
        if twardosc is not None: t = twardosc(h); F = F * t.ravel(); kat = kat * np.clip(t, .4, 2.6) ** -.42
        limit = kat.ravel() * dl; z = h.ravel() + u
        for l in range(1, len(gr) - 1):
            i = o[gr[l]:gr[l + 1]]; f = F[i]; r = z[odb[i]]; z[i] = np.minimum((z[i] + f * r) / (1 + f), r + limit[i])
        h = z.reshape(ny, nx)
        h = _osuwiska(h, wolne, poza, d, 1, kat * 1.06)
        # Niżej grunt i las zaokrąglają grzbiety, wyżej zostaje ostra skała.
        h = _pelzanie(h, wolne, poza, d, pelz * (1.6 + 5 * (1 - gladko(250, 1700, h))))
    return h, A.reshape(ny, nx), odb


def _piargi(h, poza, d, los_mapa, n=18, los=np.random.default_rng(4)):
    """Stożki piargowe: od podnóża ścian schodzą stoki o stałym kącie ~34°. → (nowa wysokość, grubość osypiska)."""
    nad = np.full(h.shape, -np.inf); pod = np.full(h.shape, -np.inf)
    for s, l in _sasiedzi(h, poza):
        nad = np.fmax(nad, (s - h) / (d * l)); pod = np.fmax(pod, (h - s) / (d * l))
    zrodlo = (nad > 1.55) & (pod < 1.1)
    T = np.where(zrodlo, h + 44 * np.clip(los_mapa * 2.4 - 1.15, -.2, 1), -np.inf)
    for _ in range(n):
        N = T.copy()
        for s, l in _sasiedzi(T, poza): N = np.fmax(N, s - .67 * d * l * los.uniform(.75, 1.45, h.shape))
        T = N
    osad = np.where(poza, 0, np.maximum(0, T - h)); osad[~np.isfinite(osad)] = 0
    osad = rozmyj(np.minimum(osad, 60), 1)
    return h + osad, osad


def _odleglosc(P, x0, d, ny, nx, zasieg):
    """Odległość komórek mapy od łamanej P (x, g) i numer najbliższego punktu; dalej niż `zasieg` — 1e9."""
    D = np.full((ny, nx), 1e9); N = np.zeros((ny, nx), np.int32); r = int(zasieg / d) + 1
    for k, (x, g) in enumerate(P):
        i, j = (x - x0) / d - .5, g / d - .5; a, b, c, e = max(0, int(i) - r), min(nx, int(i) + r + 2), max(0, int(j) - r), min(ny, int(j) + r + 2)
        if a >= b or c >= e: continue
        q = np.hypot((np.arange(a, b) - i)[None] * d, (np.arange(c, e) - j)[:, None] * d)
        m = q < D[c:e, a:b]; D[c:e, a:b][m] = q[m]; N[c:e, a:b][m] = k
    return D, N


def krzywa(P, krok):
    """Gładka krzywa (Catmull–Rom) przez punkty, próbkowana co ~krok metrów. Kolumny dodatkowe idą razem."""
    P = np.asarray(P, float)
    if len(P) == 2: P = np.array([P[0], (P[0] + P[1]) / 2, P[1]])
    Q = np.vstack([2 * P[0] - P[1], P, 2 * P[-1] - P[-2]]); w = []
    for i in range(1, len(Q) - 2):
        n = max(2, int(np.linalg.norm(Q[i + 1, :2] - Q[i, :2]) / krok)); t = np.arange(n)[:, None] / n
        a, b, c, e = Q[i - 1:i + 3]
        w.append(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - e) * t ** 2 + (3 * b - a - 3 * c + e) * t ** 3))
    return np.vstack([*w, P[-1:]])


def _normalne2(P):
    t = np.gradient(P[:, :2], axis=0); t /= np.maximum(1e-9, np.linalg.norm(t, axis=1, keepdims=True))
    return np.stack([-t[:, 1], t[:, 0]], 1)


# ═══ Krajobraz: opis miejsca → mapy wysokości, wody, lasu ═════════════════════════════════════════════════════════════
class Krajobraz:
    """Opis przyrody jednego miejsca. Kolejność wywołań nie ma znaczenia; mapy liczą się raz i zostają na dysku."""

    def __init__(self, x0, x1, krok=16, ziarno=21, glebokosc=11968.0, miejsce=None, nazwa='krajobraz'):
        self.o = dict(x0=float(x0), x1=float(x1), krok=float(krok), ziarno=int(ziarno), gl=float(glebokosc), pola=[], gory=[], rzeki=[],
                      jeziora=[], kotly=[], tarasy=[], laki=[], poziom=26.0, lesistosc=.10)
        self.miejsce, self.nazwa, self.parki, self.bulwary, self.map = miejsce, nazwa, [], [], None
        self.s0 = None; self.mosty = []

    # ── Opis ──
    def dolina(self, x0, x1, g0=2700, g1=99999, falowanie=1.0):
        """Zasięg przyrody: pas od g0 do g1 (domyślnie po ścianę) między x0 i x1. Brzeg jest nieregularny i schodzi do zera."""
        self.o['pola'].append(dict(typ='pas', x0=x0, x1=x1, g0=g0, g1=g1, f=falowanie)); return self

    def klin(self, x, szer_przy_dolinie=1500, szer_przy_kanale=800, g0=650, g1=3400, skos=0.0):
        """Klin zieleni w poprzek pasa miasta, od doliny ku kanałowi. `skos` — przesunięcie x na metr g."""
        self.o['pola'].append(dict(typ='klin', x=x, a=szer_przy_kanale / 2, b=szer_przy_dolinie / 2, g0=g0, g1=g1, skos=skos, f=.55)); return self

    def polana(self, x, g, dl=600, szer=400):
        """Otwarta łąka bez drzew."""
        self.o['laki'].append((x, g, dl / 2, szer / 2)); return self

    def gory(self, x0, x1, szczyt=3300, stopa=5700, zejscie=4500, podnoze=3000):
        """Pasmo oparte o ścianę: `szczyt` [m nad tarasem], `stopa` — g podnóża, `zejscie` — długość wygaszania na końcach."""
        self.o['gory'].append(dict(x0=x0, x1=x1, szczyt=szczyt, stopa=stopa, zejscie=zejscie, podnoze=podnoze)); return self

    def rzeka(self, punkty, szer=(60, 150), poziom=(34, 26), zakola=1.0):
        """Rzeka przez punkty (x, g) z biegiem wody. Zakola dochodzą same; w jeziorze bierze jego poziom."""
        self.o['rzeki'].append(dict(p=[list(map(float, q)) for q in punkty], szer=list(szer), poziom=list(poziom), z=zakola)); return self

    def jezioro(self, x, g, dl=3000, szer=1100, poziom=None, kat=0.0, glebokosc=26.0, linia=1.0):
        """Jezioro o nieregularnym brzegu; `kat` w stopniach, `linia` — siła zatok i półwyspów."""
        self.o['jeziora'].append(dict(x=x, g=g, a=dl / 2, b=szer / 2, poziom=self.o['poziom'] if poziom is None else poziom, kat=kat, gl=glebokosc, l=linia)); return self

    def kociol(self, x, promien=1000, prog=720, nachylenie=2.9):
        """Kocioł polodowcowy w czole pasma przy najbliższym dużym potoku: skalny amfiteatr, z progu na wysokości `prog` spada wodospad."""
        self.o['kotly'].append(dict(x=x, r=promien, n=nachylenie, prog=prog)); return self

    def tarasy(self, x0, x1, h0=40, h1=300, stopien=34, szer=1.0):
        """Tarasy zabudowy na dolnych stokach między h0 i h1: płaskie półki co `stopien` metrów, wsporniki i domy na nich."""
        self.o['tarasy'].append(dict(x0=x0, x1=x1, h0=h0, h1=h1, st=stopien)); return self

    def park(self, x, g, dl=900, szer=600, kat=0.0, staw=True):
        """Park miejski: alejki, staw, szpalery, pawilony. Leży na polu przyrody (dolina, klin) albo tworzy własne."""
        self.parki.append(dict(x=x, g=g, dl=dl, szer=szer, kat=kat, staw=staw))
        self.o['pola'].append(dict(typ='park', x=x, g=g, a=dl / 2 + 60, b=szer / 2 + 60, kat=kat, f=.35))
        if staw: self.jezioro(x + .13 * dl, g + .10 * szer, dl * .36, szer * .30, poziom='park', kat=kat + 8, glebokosc=4.0, linia=.55); self.o['jeziora'][-1]['brzeg'] = .5
        return self

    def bulwar(self, x0, x1, jezioro=0, strona=-1):
        """Bulwar nad jeziorem: nabrzeże, promenada, światła i szpaler po stronie miasta (−1) między x0 i x1."""
        self.bulwary.append(dict(x0=x0, x1=x1, j=jezioro, strona=strona)); return self

    # ── Mapy ──
    def _wkleslosc(self):
        """Żleby (dodatnie) i żebra (ujemne) w skali ok. 100 m: śnieg i cień w żlebach, jasny grzbiet."""
        H = self.map['H']; self.map['wkl'] = np.clip((rozmyj(H, max(1, 72 / self.o['krok'])) - H) / 42, -1, 1).astype(np.float32); return self

    def _siatka(self, d):
        o = self.o; nx, ny = int(round((o['x1'] - o['x0']) / d)), int(round(o['gl'] / d))
        return nx, ny, *np.meshgrid(o['x0'] + (np.arange(nx) + .5) * d, (np.arange(ny) + .5) * d)

    def _droga(self):
        import baza
        return baza.MIEJSCA[self.miejsce or baza.S.miejsce] * 1000

    def _konce(self, p):
        """Końce doliny albo pasma: (x, czy się zwęża). Koniec doprowadzony do krawędzi miasta (x = 0) idzie pełną szerokością."""
        zn = {'koniec_a': -1, 'czolo_b': 1}.get(self.miejsce, 0); return (p['x0'], not (zn == 1 and p['x0'] <= 0)), (p['x1'], not (zn == -1 and p['x1'] >= 0))

    def _wygas(self, p, X):
        """Wygaszanie pasma na końcach (0…1); na krawędzi miasta grań idzie pełną wysokością."""
        (a, zl), (b, zp) = self._konce(p); return (gladko(0, 1, (X - a) / p['zejscie']) if zl else 1.0) * (gladko(0, 1, (b - X) / p['zejscie']) if zp else 1.0)

    def _pole(self, X, G, T):
        """Odległość do brzegu przyrody [m], dodatnia w środku."""
        z = self.o['ziarno']; xr, gr = (X * .8 + G * .6) / 2300, (G * .8 - X * .6) / 2300; w1, w2 = fbm(xr, gr, 5, z + 60, .58), fbm(xr + 41, gr, 5, z + 61, .58)
        E = np.full(X.shape, -1e4)
        for p in self.o['pola']:
            x, g = X + w1 * 760 * p['f'], G + w2 * 760 * p['f']
            if p['typ'] == 'pas':
                jez = 2600 * ((g - 6800) / 4000) ** 2; (a, zl), (b, zp) = self._konce(p)      # końce doliny w mieście zwężają się w języki
                e = np.minimum(np.minimum(x - jez - a if zl else 1e5, b - x - jez if zp else 1e5), np.minimum(g - p['g0'], p['g1'] - g))
            elif p['typ'] == 'klin':
                t = np.clip((g - p['g0']) / (p['g1'] - p['g0']), 0, 1)
                e = np.minimum(p['a'] + (p['b'] - p['a']) * t ** 1.5 - np.abs(x - p['x'] - p['skos'] * (g - p['g1'])), np.minimum(g - p['g0'], p['g1'] + 900 - g))
            else:
                a = math.radians(p['kat']); u, v = (x - p['x']) * math.cos(a) + (g - p['g']) * math.sin(a), (g - p['g']) * math.cos(a) - (x - p['x']) * math.sin(a)
                q = (np.abs(u / p['a']) ** 3 + np.abs(v / p['b']) ** 3) ** (1 / 3); e = (1 - q) * min(p['a'], p['b'])
            # suma gładka: pola schodzą się bez kantu
            E = np.maximum(E, e) + 60 * np.maximum(0, 1 - np.abs(E - e) / 240) ** 2
        E = E + 90 * fbm(xr * 6, gr * 6, 3, z + 62)                    # wyspy i zatoki zieleni na styku z miastem
        # Woda sama niesie swój brzeg: do ok. 420 m od lustra jest zieleń, także tam, gdzie dolina się zwęża albo jej nie ma.
        e = T + ZIELEN_NAD_WODA; return np.maximum(E, e) + 60 * np.maximum(0, 1 - np.abs(E - e) / 240) ** 2

    def _pasmo(self, d, D):
        """Erozja pasma od siatki 128 m do `krok` metrów."""
        o = self.o; los = np.random.default_rng(o['ziarno']); h = None; zi = o['ziarno']
        szczyt = max(p['szczyt'] for p in o['gory']); skala = szczyt / 60; rozmiary = [r for r in (128, 64, 32, 16, 8) if r >= d]
        for r, n in zip(rozmiary, (160, 90, 40, 14, 6)):
            nx, ny, X, G = self._siatka(r)
            D = poklad(zgiecie(self.s0 + X[0])[None], G); poza = ~(D < 4500)
            wyp = np.zeros(X.shape); wolne = np.zeros(X.shape, bool)
            for p in o['gory']:
                st = p['stopa'] - 350 + 900 * szum(X / 5200, X * 0 + .3, zi + 3) + 520 * szum(X / 1900, G / 2600, zi + 4)
                wz = self._wygas(p, X)
                moc = np.clip(.38 + 1.25 * np.clip(.5 + szum(X / 4300, G / 9000 + .7, zi + 9) * 1.0, 0, 1.15), 0, 1.7) * p['szczyt'] / szczyt
                u = gladko(0, p['podnoze'], G - st) ** 1.15 * wz * moc
                wyp = np.maximum(wyp, u); wolne |= (G > st) & (wz > .002)
            # Pas przy ścianie trzyma stałą wysokość (≈ jedna trzecia szczytu): grań staje w Słońcu przed ścianą, a nie w cieniu dachu.
            gs = np.where(poza.any(0), poza.argmax(0), ny) * r; przy = (G > gs[None] - 170) & ~poza; wolne &= ~poza & ~przy
            hs = 0.0
            for p in o['gory']: hs = np.maximum(hs, self._wygas(p, X) * p['szczyt'] * (.30 + .14 * szum(X / 2300, X * 0 + .8, zi + 12)))
            if h is None: h = np.where(wolne, 30 + fbm(X / 900, G / 900, 5, zi + 2) * 30, 0.0)
            else: h = np.where(wolne, _powieksz(h, ny, nx) + fbm(X / r / 7, G / r / 7, 3, zi + 20) * r * .06, 0)
            h = np.where(przy, hs, h)

            def twardosc(z, X=X, G=G):
                w = z + X * .11 + G * .06 + szum(X / 2600, G / 2600, zi + 31) * 240
                return np.exp(.75 * szum(w / 150, w * 0 + .5, zi + 33) + .4 * szum(w / 47, w * 0 + .5, zi + 34) + 1.1 * szum(X / 1300, G / 1300, zi + 35))
            czesci = 4 if r == 128 else 1
            for _ in range(czesci):
                h, A, odb = eroduj(h, wyp * skala * (1 if r > 16 else .6), wolne, poza, r, .23, n // czesci, los,
                                   {128: 9e4, 64: 5e4, 32: 2e4, 16: 8e3, 8: 3e3}[r], twardosc if r <= 64 else None, {128: 60, 64: 60, 32: 40, 16: 14, 8: 5}[r])
                q = np.quantile(h[wolne], .9992); skala = min(szczyt / 60 * 2.4, skala * min(2.5, max(.4, szczyt / q)) ** .8)
                if r != 128: h = np.where(wolne, h * min(1, szczyt / q), h)
            if r == max(d, 32): surowe = (A, odb, wolne, r)               # sieć potoków z poziomu 32 m: drobniejszy ma jeszcze lokalne zagłębienia
            log(f'erozja {r} m: {nx} × {ny}, szczyt {h.max():.0f} m')
        # Woda na siatce lubi kierunki co 45°: gładkie wygięcie mapy (bez zakładek) zamienia proste grzbiety w kręte.
        ost = np.where(poza.any(0), np.maximum(0, poza.argmax(0) - 1), ny - 1); jj = np.arange(ny)[:, None]
        h = np.where(jj > ost[None], h[ost, np.arange(nx)][None], h); wx, wg = self._wygiecie(X, G)
        h = np.where(wolne, np.minimum(h, rozmyj(h, max(1, 96 / d)) + 70), h)            # bez iglic
        i, j = (X + wx - o['x0']) / d - .5, (G + wg) / d - .5
        return np.where(poza, 0, probka(h, i, j)), np.exp(probka(np.log(np.maximum(A, d * d)), i, j, 1)), surowe, (probka(wolne.astype(np.float32), i, j, 1) > .5) & ~poza, poza

    def _wygiecie(self, X, G):
        z = self.o['ziarno']; w = lambda k: 330 * szum(X / 3100 + k, G / 3100, z + 300) + 150 * szum(X / 1150, G / 1150 + k, z + 301) + 34 * szum(X / 330 + k, G / 330, z + 302)
        return w(.3), w(57.7)

    def _potoki(self, A, odb, wolne, d, ile=14):
        """Główne potoki pasma: od ujścia w górę po największej zlewni. → lista tablic (x, g, zlewnia) z biegiem wody."""
        ny, nx = A.shape; a = A.ravel(); w = wolne.ravel(); self._zrodla = []
        ujscia = np.nonzero(w & ~w[odb] & (a > 6e5) & (np.arange(nx * ny) // nx * d < 8300))[0]; ujscia = ujscia[np.argsort(-a[ujscia])]
        dzieci = np.argsort(odb, kind='stable'); pocz = np.searchsorted(odb[dzieci], np.arange(nx * ny + 1)); wyn, zajete = [], []
        for u in ujscia:
            x, g = u % nx, u // nx
            if any(abs(x - q) * d < 700 for q in zajete): continue
            zajete.append(x); lista = [u]; i = u
            while True:
                c = dzieci[pocz[i]:pocz[i + 1]]; c = c[c != i]
                if not len(c): break
                j = c[np.argmax(a[c])]
                if a[j] < 4e3: break
                lista.append(j); i = j
            n = np.array(lista[::-1]); gora = int((a[n] < 5e4).sum())            # ile punktów to odcinek pod samą grań (biorą go tylko kotły)
            P = np.stack([self.o['x0'] + (n % nx + .5) * d, (n // nx + .5) * d, a[n]], 1); Q = P[:, :2].copy()
            for _ in range(7): wx, wg = self._wygiecie(P[:, 0], P[:, 1]); P[:, 0], P[:, 1] = Q[:, 0] - wx, Q[:, 1] - wg
            wyn.append(P[gora:]); self._zrodla.append(P)
            if len(wyn) >= ile: break
        return wyn

    def policz(self):
        """Mapy krajobrazu z pamięci na dysku albo od nowa."""
        if self.map: return self
        self.s0 = self._droga()
        if not self.miejsce: import baza; self.miejsce = baza.S.miejsce
        for j in self.o['jeziora']: j['poziom'] = self.o['poziom'] + 7 if j['poziom'] == 'park' else j['poziom']
        klucz = hashlib.sha1(json.dumps([WERSJA, self.o, self.s0], sort_keys=True).encode()).hexdigest()[:16]
        plik = PAMIEC / f'{self.nazwa}-{klucz}.npz'
        if plik.exists():
            q = np.load(plik); self.map = {k: q[k] for k in q.files}
            self.potoki = [self.map.pop(f'potok{i}') for i in range(int(self.map.pop('potokow')))]
            self.progi = self.map.pop('progi'); self.biegi = [self.map.pop(f'bieg{i}') for i in range(len(self.o['rzeki']))]
            log('mapy z pamięci', plik.name); return self._wkleslosc()
        self._licz()
        PAMIEC.mkdir(parents=True, exist_ok=True)
        tmp = PAMIEC / f'{klucz}.{os.getpid()}.npz'
        np.savez(tmp, **self.map, progi=self.progi, potokow=len(self.potoki), **{f'potok{i}': p for i, p in enumerate(self.potoki)},
                 **{f'bieg{i}': p for i, p in enumerate(self.biegi)})
        os.replace(tmp, plik); log('mapy policzone', plik.name)
        return self._wkleslosc()

    def _licz(self):
        o = self.o; d = o['krok']; zi = o['ziarno']; nx, ny, X, G = self._siatka(d); x0 = o['x0']
        D = poklad(zgiecie(self.s0 + X[0])[None], G); poza = ~(D < 4500)
        # Dno doliny: od płaskiej płyty miasta łagodnie w górę, dalej pagórki i terasy rzeczne.
        L0 = o['poziom']
        # Woda: odległość w głąb od brzegu (dodatnia w wodzie) i poziom lustra.
        T = np.full(X.shape, -1e4); L = np.full(X.shape, L0); jez = []
        lv_ = {id(j): j['poziom'] for j in o['jeziora']}
        for j in o['jeziora']:
            a = math.radians(j['kat']); w = min(j['a'], j['b']); q = 1 / max(200, w * .9)
            xr, gr = (X * .78 + G * .63) * q, (G * .78 - X * .63) * q; u0, v0 = X - j['x'] + j['l'] * w * .52 * fbm(xr, gr, 5, zi + 80), G - j['g'] + j['l'] * w * .52 * fbm(xr + 31, gr, 5, zi + 81)
            u, v = u0 * math.cos(a) + v0 * math.sin(a), v0 * math.cos(a) - u0 * math.sin(a)
            q = np.sqrt((u / j['a']) ** 2 + (v / j['b']) ** 2); e = (1 - q) * w * 1.05
            e = np.where(e < 0, (1 - q) * q / np.maximum(1e-9, np.hypot(u / j['a'] ** 2, v / j['b'] ** 2)), e); jez.append(e)      # na lądzie prawdziwe metry, też za końcami wydłużonego jeziora
            e = np.where(e < 0, e / j.get('brzeg', 1.0), e); L = np.where(e > np.maximum(T, -260), lv_[id(j)], L); T = np.maximum(T, e)
        self.biegi = []
        for q in o['rzeki']:
            P = krzywa(q['p'], 60); s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]; n = _normalne2(P); u = s / s[-1]
            sz = q['szer'][0] + (q['szer'][1] - q['szer'][0]) * u
            amp = q['z'] * np.minimum(1, np.minimum(s, s[-1] - s) / 900) * sz * 3.1
            P = P + n * (amp * (np.sin(s / (sz * 1.75) + 1.6 * szum(s / 2100, s * 0 + .5, zi + 90)) * (.72 + .5 * szum(s / 1700, s * 0 + 7.5, zi + 91)) + .5 * szum(s / 620, s * 0 + 3.5, zi + 92)))[:, None]
            P = krzywa(np.column_stack([P, sz])[::2], d * .7); s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P[:, :2], axis=0), axis=1))]
            lv = q['poziom'][0] + (q['poziom'][1] - q['poziom'][0]) * s / s[-1]
            for j, e in zip(o['jeziora'], jez):                           # w jeziorze i tuż przed nim: jego poziom
                w = probka(e, (P[:, 0] - x0) / d - .5, P[:, 1] / d - .5, 1) > -30
                if w.any():
                    a, b = np.nonzero(w)[0][[0, -1]]; lv[a:b + 1] = j['poziom']
                    if a: lv[:a] = np.maximum(lv[:a], np.interp(s[:a], [max(0, s[a] - 4000), s[a]], [lv[0], j['poziom']]))
                    if b + 1 < len(lv): lv[b:] = np.interp(s[b:], [s[b], s[-1]], [j['poziom'], min(j['poziom'], q['poziom'][1])])
            od, nr = _odleglosc(P[:, :2], x0, d, ny, nx, 1400); pol = P[:, 2] / 2 * (1 + .22 * szum(s / 240, s * 0 + .5, zi + 93))
            t = np.where(od < 1e8, pol[nr] - od, -1e4); t = t + 7 * fbm(X / 90, G / 90, 2, zi + 94) * (t > -400)
            rz = t > np.maximum(T, -1.5e3); L = np.where(rz & (T < -5), lv[nr], L); T = np.maximum(T, t); self.biegi.append(np.column_stack([P, lv]))
        T = np.where(T > -900, rozmyj(T, 1), T); Lg = np.where(T > -700, rozmyj(L, 2), L)
        E = self._pole(X, G, T)
        grunt = -4 + (L0 + 9) * gladko(-30, 420, E) + gladko(260, 1100, E) * (8 + 13 * fbm(X / 1300, G / 1000, 4, zi + 40)) + gladko(60, 300, E) * 2.2 * fbm(X / 260, G / 260, 3, zi + 45)
        # Dno doliny idzie za poziomem wody: bez tego wysoko położona rzeka płynęłaby po grobli, a potoki tonęły w rowach.
        grunt += np.maximum(0, rozmyj(L, 12) - L0 - 1) * gladko(1380, 500, -T) * gladko(-30, 420, E)
        osad = np.zeros(X.shape); A = np.full(X.shape, d * d); self.potoki = []; wolne = np.zeros(X.shape, bool)
        if o['gory']:
            h, A, surowe, wolne, poza = self._pasmo(d, D)
            self.potoki = self._potoki(*surowe)
        else: h = np.zeros(X.shape)
        # Kocioł i żłób po lodowcu: płaskie dno i strome ściany wcięte w pasmo wzdłuż potoku; potok spada z progu.
        self.progi, kotl = [], []
        for k in o['kotly']:
            # Próg potrzebuje potoku, który zaczyna się dość wysoko: ślad idzie tu pod samą grań.
            wys = lambda p: probka(h, (p[:, 0] - x0) / d - .5, p[:, 1] / d - .5, 1); kand = [q for q in range(len(self.potoki)) if len(self._zrodla[q]) > 20 and q not in kotl]
            if not kand: continue
            ocena = lambda q: math.log(self._zrodla[q][-1, 2]) - abs(self._zrodla[q][-1, 0] - k['x']) / 1500

            def wytnij(q, cz):
                """Kocioł na potoku q; `cz` — jaką część zamówionego progu brać za początek ściany (niżej = głębiej w dolinę) → (bieg, numer progu, numer dna, ściana, odległość, wysokość progu, czy potok zaczyna się nad progiem)."""
                p = self._zrodla[q]; hp = wys(p); a = int(hp.argmax()); p, hp = p[a:], np.minimum.accumulate(hp[a:]); i = int(np.nonzero(hp > min(k['prog'], hp[0] * .8) * cz)[0][-1]); dr = np.r_[0, np.cumsum(np.hypot(*np.diff(p[:, :2], axis=0).T))]
                c = min(len(p) - 1, int(np.searchsorted(dr, dr[i] + k['r'] * .95))); os_ = p[c:, :2][::max(1, int(40 / d))]
                od, nr = _odleglosc(os_, x0, d, ny, nx, 3400); W_ = (np.linspace(1, .62, len(os_)) * k['r'])[nr]; R = np.minimum(od, 1e5) + szk
                sciana = np.linspace(46, 4, len(os_))[nr] + np.maximum(0, R - W_ * .45) * .14 + np.maximum(0, R - W_) * k['n']
                # Prawdziwy próg to górna krawędź wcięcia na biegu potoku; potok ma się zaczynać kawałek nad nią.
                w_ = probka(np.where(od < 1e8, h - sciana, 0), (p[:, 0] - x0) / d - .5, p[:, 1] / d - .5, 1) > 12; i = int(w_.argmax()) if w_.any() else i
                return p, i, c, sciana, od, hp[i], i >= 5 and hp[i] > .8 * k['prog']
            szk = 190 * fbm(X / 560, G / 560, 4, zi + 70) + 45 * fbm(X / 130, G / 130, 3, zi + 71); naj = None
            dx = lambda q: abs(self._zrodla[q][-1, 0] - k['x']); kolej = [q for a, b in ((0, 3000), (3000, 4500)) for q in sorted((q for q in kand if a <= dx(q) < b), key=ocena, reverse=True)] or sorted(kand, key=dx)[:2]
            for nr_, cz in ((q, cz) for q in kolej for cz in (1, .75, .55, .4)):
                if wys(self._zrodla[nr_]).max() < .8 * k['prog'] and naj: continue
                w = (nr_, *wytnij(nr_, cz)); moc = lambda w: w[6] * min(1, w[2] / 5); naj = w if naj is None or w[7] or moc(w) > moc(naj) else naj
                if w[7]: break
            nr_, p, i, c, sciana, od, prog, _ = naj; h = np.where(od < 1e8, np.minimum(h, sciana), h); self.progi.append((p[i, 0], p[i, 1], p[c, 0], p[c, 1], k['r'], prog)); kotl.append(nr_)
            self.potoki[nr_] = p[min(max(0, i - 8), max(0, len(p) - len(self.potoki[nr_]))):]
        self.progi = np.array(self.progi, float).reshape(-1, 6)
        if o['gory']: h, osad = _piargi(h, poza, d, .5 + fbm(X / 240, G / 240, 4, zi + 50) * .9)
        H = grunt + h
        # Stożki napływowe u wylotu dużych potoków: szeroki wachlarz o spadku ~4°.
        for p in self.potoki:
            u = p[-1]; r = 260 + 480 * min(1, math.sqrt(u[2] / 6e6)); q = np.hypot(X - u[0], G - u[1])
            z_ = float((probka(H, (p[:, 0] - x0) / d - .5, p[:, 1] / d - .5, 1))[np.hypot(p[:, 0] - u[0], p[:, 1] - u[1]) < 1200].min()) - 1.0      # stożek nie wyższy od potoku, który go usypał: inaczej zagrodziłby mu drogę
            stozek = np.minimum(grunt + np.maximum(0, (r - q)) * .075, np.maximum(grunt, z_)); H = np.where(E > 0, np.maximum(H, stozek), H)
        # Tarasy zabudowy.
        tar = np.zeros(X.shape)
        for q in o['tarasy']:
            m = gladko(q['x0'] - 200, q['x0'] + 200, X) * gladko(q['x1'] + 200, q['x1'] - 200, X) * gladko(q['h0'] - 25, q['h0'] + 15, H) * gladko(q['h1'] + 40, q['h1'] - 20, H)
            H = H * (1 - m) + rozmyj(H, 5) * m; f = H / q['st']; s = np.floor(f) + gladko(.70, .98, f - np.floor(f)); H = H * (1 - m) + s * q['st'] * m; tar = np.maximum(tar, m)
        # Koryto i brzegi: dno w głąb, plaża, łąki zalewowe, dopiero dalej zwykły grunt.
        gl = np.full(X.shape, 26.0)
        for j, e in zip(o['jeziora'], jez): gl = np.where(e > -60, j['gl'], gl)
        if o['rzeki']: gl = np.where((T > -60) & (np.max(jez, 0) < -30 if jez else True), 6.5, gl)
        dno = Lg - np.minimum(np.minimum(gl, Lg - 1.5), np.maximum(0, T) * .13 + np.maximum(0, T - 50) * .10)
        brzeg = Lg + .15 + np.clip(-T, 0, 40) * .045 + np.maximum(0, -T - 40) * .015 + 1.6 * gladko(18, 60, -T) - 60 * gladko(260, 640, -T)
        Hw = np.maximum(H, brzeg - 45 * (1 - gladko(10, 330, E))); w = gladko(40, 480, -T); lad = np.where(T > -700, np.maximum(brzeg, Lg + .15) * (1 - w) + Hw * w, H)
        H = np.where(T > 0, dno, lad)
        H = np.where(poza, 0, H)
        # Za ścianą kopia ostatniego dobrego wiersza: siatka dochodzi do ściany bez szczeliny.
        ost = np.where(poza.any(0), np.maximum(0, poza.argmax(0) - 1), ny - 1); jj = np.arange(ny)[:, None]
        for m in (H, osad): m[:] = np.where(jj > ost[None], m[ost, np.arange(nx)][None], m)
        gy, gx = np.gradient(rozmyj(H, 1), d); nach = np.hypot(gx, gy)
        # Wilgoć: zbieganie wody, bliskość lustra, cień stoków odwróconych od Słońca (w kadrach miejsca świeci od −x).
        wil = .42 + .11 * np.log10(np.maximum(A, d * d) / (d * d)) * (1 - gladko(.5, 1.2, nach)) + .30 * gladko(-500, -20, T) + .16 * np.clip(-gx, -1, 1) + .22 * fbm(X / 1100, G / 1100, 4, zi + 100)
        # Las: na stokach zwarty do górnej granicy, w dolinie płaty i łąki; polany, bez skał, wody, brzegów miasta i tarasów.
        plamy = .62 * fbm(X / 1500, G / 1300, 4, zi + 110) + .38 * fbm(X / 330, G / 330, 3, zi + 115)
        stok = gladko(70, 260, H - L0); granica = 1520 + 330 * szum(X / 1500, G / 1500, zi + 120) + 140 * szum(X / 300, G / 300, zi + 121)
        las = o['lesistosc'] + plamy * (1.45 - .55 * stok) + .62 * stok + .22 * (wil - .5)
        las = gladko(-.02, .20, las) * gladko(1.30, .84, nach) * gladko(granica + 170, granica - 190, H) * gladko(-14, -46, T) * gladko(50, 170, E) * (1 - tar)
        las *= 1 - .85 * gladko(6, 26, osad) * gladko(500, 900, H)
        for x, g, a, b in o['laki']: las *= gladko(.75, 1.15, np.hypot((X - x) / a, (G - g) / b) + .25 * fbm(X / 200, G / 200, 3, zi + 130))
        for p in self.parki: las *= gladko(.8, 1.12, np.hypot((X - p['x']) / (p['dl'] / 2), (G - p['g']) / (p['szer'] / 2)))
        self.map = dict(H=H, T=T, L=Lg, E=E, osad=osad, las=las, wil=np.clip(wil, 0, 1), nach=nach, A=np.log10(np.maximum(A, d * d)), tar=tar, pas=wolne.astype(np.float32))
        self.map = {k: v.astype(np.float32) for k, v in self.map.items()}
        self._koryta([q in kotl for q in range(len(self.potoki))])

    def _dojscie(self, x, g):
        """Droga potoku od ujścia z gór do najbliższej wody: najkrótsza, która prawie nie idzie pod górę (Dijkstra na mapie) —
        potok omija garby, zamiast ciąć przez nie wąwóz. → punkty (x, g) albo None, gdy w zasięgu 3,5 km nie ma wody."""
        d = self.o['krok']; H, T = self.map['H'], self.map['T']; ny, nx = H.shape; r = int(3500 / d); i0, j0 = int(np.clip((x - self.o['x0']) / d, 0, nx - 1)), int(np.clip(g / d, 0, ny - 1))
        a, b = max(0, i0 - r), max(0, j0 - r); h, t = H[b:j0 + r, a:i0 + r], T[b:j0 + r, a:i0 + r]; my, mx = h.shape
        jj, ii = np.mgrid[0:my, 0:mx]; opor = (1 + 1.1 * (szum((ii + a) / 13.0, (jj + b) / 13.0, 151) + .5 * szum((ii + a) / 5.0, (jj + b) / 5.0, 152) + .9)).clip(.35).ravel().tolist()      # nierówny grunt: droga się wije
        h = h.ravel().tolist(); t = t.ravel().tolist(); start = (j0 - b) * mx + i0 - a; koszt = {start: 0.0}; skad = {}; kol = [(0.0, start)]; gotowe = set(); kon = None
        while kol:
            c, k = heapq.heappop(kol)
            if k in gotowe: continue
            gotowe.add(k)
            if t[k] > 10: kon = k; break
            q, w = divmod(k, mx)
            for u, v in _SASIAD:
                if not (0 <= q + u < my and 0 <= w + v < mx): continue
                n = k + u * mx + v; e = c + d * (1.4142 if u and v else 1) * opor[n] + 60 * max(0.0, h[n] - h[k])
                if e < koszt.get(n, 1e18): koszt[n] = e; skad[n] = k; heapq.heappush(kol, (e, n))
        if kon is None: return None
        w = [kon]
        while w[-1] != start: w.append(skad[w[-1]])
        w = np.array(w[::-1]); return np.stack([self.o['x0'] + (w % mx + a + .5) * d, (w // mx + b + .5) * d], 1)

    def _koryta(self, z_kotla):
        """Potoki po ostatecznym terenie: wygładzony bieg, przedłużony po dnie doliny do najbliższej wody, wysokość tylko w dół.
        Potok z kotła zostaje także bez wody w dolinie: wsiąka w żwir u podnóża (inaczej znikałby wodospad)."""
        wyn = []; zi_ = self.o['ziarno']
        for p, wazny in zip(self.potoki, z_kotla):
            q = p[::3] if len(p) > 9 else p; wsiaka = False
            if len(q) < 4: continue
            x, g = p[-1, :2]
            if self.czytaj('T', x, g) < 0:
                w = self._dojscie(x, g)
                if w is not None and len(w) > 8: w = w[4::5]; q = np.vstack([q, np.column_stack([w, np.full(len(w), p[-1, 2])])])
                elif w is None and wazny: wsiaka = True
                elif w is None: continue
            q = krzywa(q, 10)
            for _ in range(10): q[1:-1] = (q[:-2] + 2 * q[1:-1] + q[2:]) / 4
            # Na łagodnym gruncie potok zakola: łuki dłuższe i szersze przy większej wodzie, na stoku biegnie prosto w dół.
            s = np.r_[0, np.cumsum(np.hypot(*np.diff(q[:, :2], axis=0).T))]; sz = np.minimum(34, 3.5 + 9 * np.sqrt(q[:, 2] / 2e6)); lag = rozmyj(gladko(.22, .07, self.czytaj('nach', q[:, 0], q[:, 1]))[None], 6)[0] * gladko(0, 90, s) * gladko(0, 120, s[-1] - s); a = float(p[-1, 0]) % 71
            q[:, :2] += _normalne2(q) * (lag * sz * (1.7 * np.sin(s / (sz * 1.9) + 2.2 * szum(s / 210, s * 0 + a, zi_ + 95)) * (.75 + .6 * szum(s / 330, s * 0 + a + 9, zi_ + 96)) + 1.5 * szum(s / 75, s * 0 + a, zi_ + 97)))[:, None]; q = krzywa(q[::2], 7)
            r = self.wysokosc(q[:, 0], q[:, 1], 12, potoki=False); h = np.minimum.accumulate(r)
            # W dolinie zagłębienie przed progiem terenu potok zasypuje żwirem, zamiast przecinać próg wąwozem (koryto do 5 m pod gruntem).
            strome = np.nonzero(self.czytaj('nach', q[:, 0], q[:, 1]) > .45)[0]; a = int(strome[-1]) + 1 if len(strome) else 0
            if a < len(q) - 3:
                h[a:] = np.minimum(np.maximum(h[a:], np.maximum.accumulate(r[a:][::-1])[::-1] - 5), h[a - 1] if a else 1e9); nas = np.maximum(0, h[a:] - r[a:])
                if nas.max() > .5:
                    d = self.o['krok']; H = self.map['H']; od, nr = _odleglosc(q[a:, :2], self.o['x0'], d, *H.shape, 320); H += (nas[nr] * gladko(300, 24, od)).astype(H.dtype)
            for _ in range(8): h[1:-1] = np.minimum(h[1:-1], (h[:-2] + 2 * h[1:-1] + h[2:]) / 4)
            s = np.r_[0, np.cumsum(np.hypot(*np.diff(q[:, :2], axis=0).T))]; sz = np.minimum(34, 3.5 + 9 * np.sqrt(q[:, 2] / 2e6)) * (1 + .45 * szum(s / 38, s * 0 + a, zi_ + 98))
            if wsiaka: sz = np.maximum(.3, sz * gladko(0, 60, len(q) - 1 - np.arange(len(q))))
            wyn.append(np.column_stack([q[:, :2], sz, h]).astype(np.float64))      # x, g, szerokość, dno
        self.potoki = wyn

    def _opisz_kotly(self):
        """W logu wysokość progu i wodospadu każdego kotła; ostrzeżenie, gdy wyszło mniej, niż zamówiono."""
        if len(self.progi) < len(self.o['kotly']): log('UWAGA: kocioł bez potoku — pasmo jest za krótkie albo za niskie, wodospadu nie będzie')
        for x, g, _, _, r, prog in self.progi:
            spad, gdzie = 0.0, x
            for p in self.potoki:
                m = (np.hypot(p[:, 0] - x, p[:, 1] - g) < r + 300) & (p[:, 3] < prog + 5)
                if not m.any() or np.hypot(p[:, 0] - x, p[:, 1] - g).min() > 80: continue
                dno, s = p[m, 3], np.r_[0, np.cumsum(np.hypot(*np.diff(p[m, :2], axis=0).T))]; st = -np.gradient(dno, np.maximum(s, np.arange(len(s)) * 1e-3)) > 1.0; w = np.maximum(0, -np.diff(dno))[st[1:]].sum(); spad = max(spad, float(w))
            zam = min((q['prog'] for q in self.o['kotly']), key=lambda q: abs(q - prog)); log(f'kocioł zamówiony przy x = {min((q["x"] for q in self.o["kotly"]), key=lambda q: abs(q - x)):.0f}, stoi przy x = {x:.0f}, g = {g:.0f}: próg na {prog:.0f} m, wodospad ok. {spad:.0f} m')
            if prog < .7 * zam or spad < .4 * zam: log(f'UWAGA: zamówiony próg {zam:.0f} m. Podnieś `szczyt` pasma, przesuń kocioł w x albo obniż `prog`.')

    # ── Odczyt ──
    def czytaj(self, nazwa, x, g, sposob=1):
        d = self.o['krok']; w = probka(self.map[nazwa], np.atleast_1d(np.asarray(x, float) - self.o['x0']) / d - .5, np.atleast_1d(np.asarray(g, float)) / d - .5, sposob)
        return w if np.ndim(x) else float(w[0])

    def wysokosc(self, x, g, krok=2.0, potoki=True):
        """Grunt [m nad tarasem] w dowolnych punktach: mapa po erozji i rzeźba drobniejsza od jej komórki (≥ 3 kroki siatki)."""
        x, g = np.asarray(x, float), np.asarray(g, float); d = self.o['krok']; zi = self.o['ziarno']
        i, j = (x - self.o['x0']) / d - .5, g / d - .5
        h = probka(self.map['H'], i, j); n = probka(self.map['nach'], i, j, 1); osad = probka(self.map['osad'], i, j, 1); E = probka(self.map['E'], i, j, 1); T = probka(self.map['T'], i, j, 1)
        skala = gladko(.58, 1.05, n) * (1 - .8 * gladko(3, 14, osad)) * gladko(60, 200, h)
        # Warstwy skalne: ławice twardsze tworzą progi, między nimi półki.
        if krok < 24:
            ws = h + x * .11 + g * .06 + 240 * szum(x / 2600, g / 2600, zi + 31) + 46 * szum(x / 700, g / 700, zi + 200) + 14 * szum(x / 150, g / 150, zi + 201)
            for P, si in ((118.0, .20), (37.0, .17)):
                if P > 3 * krok:
                    f = ws / P; f = f - np.floor(f); h = h + skala * si * P * (gladko(.30, .78, f) - f)
        for dl, am in ((310, 34.0), (134, 20.0), (61, 12.0), (27, 5.5), (12, 2.2)):
            if dl > 3 * krok: h = h + skala * am * (1 - 2 * np.abs(szum(x / dl, g / dl, zi + 210 + int(dl))) - .35)
        miekko = (1 - skala) * gladko(20, 160, E) * gladko(4, 40, -T)
        for dl, am in ((230, 3.2), (75, 1.6), (24, .5), (9, .16)):
            if dl > 3 * krok: h = h + miekko * am * szum(x / dl, g / dl, zi + 220 + int(dl))
        if potoki and krok <= 8 and len(self.potoki):
            for p in self.potoki: h = _wetnij(h, x, g, p, krok)
        return h

    def _koniec_g(self): return math.ceil(self.o['gl'] / KAFEL) * KAFEL      # dotąd sięgają narysowane kafle terenu (za mapą wartości z jej brzegu)

    def lustro(self, x, g): return self.czytaj('L', x, g, 3)

    def nad_pokladem(self, x, g):
        """O ile grunt wystaje nad pokład tarasu (ujemne — grunt pod nim, widać miasto)."""
        x, g = np.asarray(x, float), np.asarray(g, float)
        h = probka(self.map['H'], (x - self.o['x0']) / self.o['krok'] - .5, g / self.o['krok'] - .5, 1)
        w = h - poklad(zgiecie(self.s0 + x), g)
        return np.where((x < self.o['x0']) | (x > self.o['x1']) | (g < 0) | (g > self._koniec_g()), -1e4, w)

    def pas_brzegu(self, s, t, od=50, do=1000):
        """Maska (s, t): pas miasta w odległości od…do metrów od brzegu zieleni — tam pasuje `zagesc`."""
        s, t = np.asarray(s, float), np.asarray(t, float); E = self.czytaj('E', np.ravel(s), np.ravel(t)).reshape(np.shape(s))
        return (E < -od) & (E > -do) & (s > self.o['x0']) & (s < self.o['x1']) & (t < ZALOM)

    def maska(self, s, t, zapas=0.0):
        """Maska miasta w układzie planu (s = x miejsca, t rozwinięcia): prawda tam, gdzie leży przyroda."""
        s, t = np.asarray(s, float), np.asarray(t, float); f = zgiecie(self.s0 + s); u = np.clip(t - ZALOM, 0, None); k = np.maximum(f, 1e-6) * (np.pi / 2 / LUK); fi = np.minimum(u, LUK) * k
        g = np.where(u > 0, ZALOM + np.sin(fi) / k + np.maximum(0, u - LUK) * np.cos(fi), t)
        return (self.nad_pokladem(s, g) > -zapas * .07) & (t < SZER_TARASU)


def _wetnij(h, x, g, p, krok):
    """Koryto potoku w gruncie: płaskie dno (nie węższe, niż rysuje siatka o tym kroku) i brzegi, które dochodzą do powierzchni —
    płytki rów ma skarpę ~22°, dopiero głęboki robi się wąwozem."""
    ks = h.shape; xr, gr = x.ravel(), g.ravel(); w = 70
    kand = np.nonzero((xr > p[:, 0].min() - w) & (xr < p[:, 0].max() + w) & (gr > p[:, 1].min() - w) & (gr < p[:, 1].max() + w))[0]
    if not len(kand): return h
    # Kosze 64 m: tylko punkty blisko biegu.
    kosz = lambda a, b: np.floor(a / 64).astype(np.int64) * 100003 + np.floor(b / 64).astype(np.int64)
    zaj = np.unique(np.concatenate([kosz(p[:, 0] + a, p[:, 1] + b) for a in (-64, 0, 64) for b in (-64, 0, 64)]))
    kand = kand[np.isin(kosz(xr[kand], gr[kand]), zaj)]
    if not len(kand): return h
    h = h.copy().ravel(); q = p[::2]
    for a in range(0, len(kand), 20000):
        i = kand[a:a + 20000]; blisko = (q[:, 0] > xr[i].min() - 70) & (q[:, 0] < xr[i].max() + 70) & (q[:, 1] > gr[i].min() - 70) & (q[:, 1] < gr[i].max() + 70)
        r = q[blisko]
        if not len(r): continue
        o = (xr[i, None] - r[None, :, 0]) ** 2 + (gr[i, None] - r[None, :, 1]) ** 2; k = np.nonzero(blisko)[0][o.argmin(1)]; od = np.full(len(i), 1e9); sz, dno = np.zeros(len(i)), np.zeros(len(i))
        for a_, b_ in ((np.maximum(k - 1, 0), k), (k, np.minimum(k + 1, len(q) - 1))):      # odległość od biegu, nie od jego punktów: koryto bez garbów co 20 m
            A, B = q[a_], q[b_]; v = B[:, :2] - A[:, :2]; u = np.clip(((xr[i] - A[:, 0]) * v[:, 0] + (gr[i] - A[:, 1]) * v[:, 1]) / np.maximum(1e-9, (v ** 2).sum(1)), 0, 1); C = A + (B - A) * u[:, None]
            e = np.hypot(xr[i] - C[:, 0], gr[i] - C[:, 1]); m = e < od; od[m] = e[m]; sz[m] = C[m, 2]; dno[m] = C[m, 3]
        pol = np.maximum(sz * .5, 1.6 * krok); gl = .9 + .15 * krok; u = np.maximum(0, od - pol); h[i] = np.minimum(h[i], np.where(od < 64, dno - gl + gl * np.minimum(od / pol, 1) ** 4 + .40 * u + .010 * u * u + .05 * np.maximum(0, u - 36) ** 2, np.inf))
    return h.reshape(ks)


# ═══ Oko: co widać i jak drobno trzeba to zbudować ════════════════════════════════════════════════════════════════════
class _Oko:
    def __init__(self, k, wys=1080):
        self.oko = np.asarray(k['oko'], float); p = np.asarray(k['przod'], float); p = p / np.linalg.norm(p)
        r = np.cross(p, k['gora']); r /= np.linalg.norm(r); self.R = np.stack([r, np.cross(r, p), p]); self.t = math.tan(math.radians(k['fov']) / 2)
        self.piksel = 2 * self.t / wys

    def odl(self, P): return np.linalg.norm(P - self.oko, axis=-1)

    def widac(self, P, r):
        """Kule o promieniu r przecinają kadr (z zapasem)."""
        q = (P - self.oko) @ self.R.T; z = np.maximum(q[..., 2], 1); m = r * 1.35 + 40
        return (q[..., 2] > -m) & (np.abs(q[..., 0]) < z * self.t * 16 / 9 + m) & (np.abs(q[..., 1]) < z * self.t + m)


# ═══ Krawędź miasta (koniec_a, czolo_b): przyroda kończy się równo w x = 0, jak kadłub i ulice bazy ═══════════════════
def _strona():
    """−1: miasto po x < 0 (koniec_a), 1: po x > 0 (czolo_b), 0: bez krawędzi."""
    import baza
    return baza.S.krawedz


def _za_krawedzia(P, r=0.0):
    """Punkty sceny, których obrys o promieniu r przecina krawędź albo leży za nią."""
    zn = _strona(); return P[..., 0] * zn < r if zn else np.zeros(np.shape(P)[:-1], bool)


def _utnij(P, F, A):
    """Siatka (wierzchołki sceny, trójkąty, atrybuty) ucięta w płaszczyźnie x = 0."""
    import baza
    zn = _strona(); P = np.asarray(P, float); F = np.asarray(F)
    if not zn or not len(F) or (P[:, 0] * zn).min() >= 0: return P, F, A
    F, (P, *A) = baza._przytnij(P, F.astype(np.int64), P[:, 0] * zn, A); return P, F, A


def _pod_poklad(k, P, F, A, szer=900.0):
    """Przy krawędzi grunt schowany pod pokładem wystawałby z otwartego przekroju kadłuba: ucięty tuż pod powierzchnią."""
    import baza
    x, g, h = ze_sceny(np.asarray(P, float)); odl = np.where(np.abs(x) < szer, h - poklad(zgiecie(k.s0 + x), g) + 1.0, 1.0)
    if not len(F) or odl.min() >= 0: return P, F, A
    F, (P, *A) = baza._przytnij(P, F.astype(np.int64), np.clip(odl, -1e4, 1e4), A); return P, F, A


def _sciana_przekroju(k):
    """Pionowa ściana na krawędzi: od gruntu (w korycie od lustra) do pokładu. → (wierzchołki, trójkąty, m1 = (głębokość
    pod gruntem, woda, metry nad pokładem)). Góra leży dokładnie na narysowanej siatce terenu."""
    g = np.arange(1.0, k._koniec_g() - 16, 2.0); x = np.zeros(len(g)); H = k._na_siatce(x, g); pok = poklad(zgiecie(np.array([k.s0])), g); T = k.czytaj('T', x, g); L = np.where(T > -26, k.lustro(x, g), -1e4)
    woda = np.maximum(L, H); jest = (H > pok + .05) & np.isfinite(pok) & (H > -1.2); dol = np.where(jest, pok - .3, H); dol = np.where(np.isfinite(dol), dol, H)
    P, F, A, n = [], [], [], 0
    for gora, spod, w in ((H, dol, 0.0), (woda, H, 1.0)):
        ok = jest & (gora > spod + .05); ok = ok[:-1] | ok[1:]; i = np.nonzero(ok)[0]
        if not len(i): continue
        m = len(g); P.append(np.concatenate([na_scene(x, g, gora), na_scene(x, g, spod)])); A.append(np.stack([np.r_[H - gora, H - spod], np.full(2 * m, w), np.r_[gora - pok, spod - pok]], 1)); A[-1][~np.isfinite(A[-1])] = 0
        F.append(np.concatenate([np.stack([i, i + m, i + m + 1], 1), np.stack([i, i + m + 1, i + 1], 1)]) + n); n += 2 * m
    return (np.concatenate(P), np.concatenate(F), np.concatenate(A)) if P else None


# ═══ Teren i woda: siatki zagęszczone ku kamerze ══════════════════════════════════════════════════════════════════════
KAFEL = 512
POZIOMY = (2, 4, 8, 16, 32)


def _kafle(k, oko):
    """Środki kafli i krok siatki każdego: ok. 1,6 piksela w kadrze, poza kadrem rzadko (tylko cień i odbicie)."""
    o = k.o; d = o['krok']; n = int(KAFEL / d); H = k.map['H']; ny, nx = H.shape; my, mx = -(-ny // n), -(-nx // n); H = np.pad(H, ((0, my * n - ny), (0, mx * n - nx)), 'edge')      # niepełny kafel na końcu mapy też jest rysowany
    b = lambda a, f: f(f(a.reshape(my, n, mx, n), 3), 1)
    hi, lo = b(H, np.max), b(H, np.min)
    cx, cg = np.meshgrid(o['x0'] + (np.arange(mx) + .5) * KAFEL, (np.arange(my) + .5) * KAFEL)
    pok = poklad(zgiecie(k.s0 + cx), cg - KAFEL / 2)
    m = (hi > -1) & (hi > pok - 40); zn = _strona()
    if zn: m &= cx * zn > -KAFEL / 2
    k._kroki = np.full((my, mx), 32); cx, cg, hi, lo = cx[m], cg[m], hi[m], lo[m]
    if oko is None: return cx, cg, np.full(len(cx), 32)
    P = na_scene(cx, cg, (hi + lo) / 2); r = np.hypot(KAFEL * .72, (hi - lo) / 2)
    w = np.maximum(oko.odl(P) - r * .8, 30) * oko.piksel * 1.6; w = np.where(oko.widac(P, r), w, 32)
    s = np.clip(2.0 ** np.ceil(np.log2(w) - .35), POZIOMY[0], POZIOMY[-1]).astype(int); k._kroki[m] = s
    return cx, cg, s


def _na_siatce(k, x, g):
    """Wysokość na trójkątach narysowanej siatki terenu: drzewa i ściana przekroju stoją na tym, co widać, także tam,
    gdzie kafel ma krok 32 m."""
    x, g = np.asarray(x, float), np.asarray(g, float); x0 = k.o['x0']; my, mx = k._kroki.shape; h = np.empty(x.shape)
    kr = k._kroki[np.clip(g // KAFEL, 0, my - 1).astype(int), np.clip((x - x0) // KAFEL, 0, mx - 1).astype(int)]
    for s in np.unique(kr):
        m = kr == s; xm, gm = (x[m] - x0) / s, g[m] / s; i, j = np.floor(xm), np.floor(gm); fx, fg = xm - i, gm - j; i, j = x0 + i * s, j * s; dol = fx + fg <= 1
        a, b = k.wysokosc(i + s, np.maximum(j, 1), int(s)), k.wysokosc(i, j + s, int(s)); c = k.wysokosc(np.where(dol, i, i + s), np.maximum(np.where(dol, j, j + s), 1), int(s))
        u, v = np.where(dol, fx, 1 - fg), np.where(dol, fg, 1 - fx); h[m] = c + (a - c) * u + (b - c) * v
    return h


Krajobraz._na_siatce = _na_siatce


def _siatki_terenu(k, oko):
    """→ (teren, woda): słowniki tablic wierzchołków, trójkątów, normalnych i atrybutów."""
    cx, cg, kr = _kafle(k, oko); T, WODA = [], []; nt = nw = 0
    for s in POZIOMY:
        i = np.nonzero(kr == s)[0]; n = KAFEL // s
        for a in range(0, len(i), max(1, 600000 // (n + 3) ** 2)):
            q = i[a:a + max(1, 600000 // (n + 3) ** 2)]; e = (np.arange(n + 3) - 1) * s - KAFEL / 2
            X, G = np.broadcast_arrays(cx[q, None, None] + e[None, None, :], cg[q, None, None] + e[None, :, None]); G = np.maximum(G, 1)
            H = k.wysokosc(X, G, s); hx, hg = np.gradient(H, s, axis=2), np.gradient(H, s, axis=1)
            N = np.stack([-hx, hg, np.ones_like(H)], -1); N /= np.linalg.norm(N, axis=-1, keepdims=True)
            # Pierścień wokół kafla to fartuch: opuszczony brzeg zasłania szczeliny między poziomami.
            z = np.clip(np.arange(n + 3), 1, n + 1); X, G, H, N = (t[:, z][:, :, z] for t in (X, G, H, N)); far = np.ones((n + 3, n + 3), bool); far[1:-1, 1:-1] = False
            Hf = H - far[None] * (2.2 * s)
            war = lambda nz, sp=1: k.czytaj(nz, X, G, sp)
            t, las, osad, wil, tar, E, wkl = war('T'), war('las'), war('osad'), war('wil'), war('tar'), war('E'), war('wkl')
            pokl = poklad(zgiecie(k.s0 + X), G); dobre = (H > -1.2) & (H > pokl - 60 - 2 * s) & ((E > -200) | (k.nad_pokladem(X, G) > -3))      # to samo, co usuwa `maska`: bez dziur
            L = np.where(t > -120, k.lustro(X, G), H + 100); park = k._w_parku(X, G)
            v = np.arange((n + 3) ** 2).reshape(n + 3, n + 3); f = np.stack([v[1:, :-1], v[:-1, 1:], v[:-1, :-1], v[1:, :-1], v[1:, 1:], v[:-1, 1:]], -1).reshape(-1, 3)

            def dodaj(cel, Hs, dob, nor, atr, poc):
                D = dob.reshape(len(q), -1); fi = f[None] + (np.arange(len(q)) * (n + 3) ** 2)[:, None, None]; fi = fi.reshape(-1, 3)
                fi = fi[D.ravel()[fi].any(1)]
                if not len(fi): return poc
                uz = np.zeros(D.size, bool); uz[fi.ravel()] = True; nr = np.cumsum(uz) - 1
                P = na_scene(X, G, Hs).reshape(-1, 3)[uz]
                cel.append((P, nr[fi] + poc, None if nor is None else nor.reshape(-1, 3)[uz], [a_.reshape(-1, a_.shape[-1])[uz] for a_ in atr])); return poc + len(P)
            nt = dodaj(T, Hf, dobre, N, [np.stack([wil, osad / 90, las], -1), np.stack([np.clip(t, -200, 200) / 200, tar, park], -1), np.stack([Hf, H - L, wkl], -1)], nt)
            nw = dodaj(WODA, np.where(t > -120, L, H), (t > -26) & ~far[None] & (H < L + 6), None, [np.stack([np.clip(L - H, -3, 60), np.clip(t, -200, 400), np.zeros_like(H)], -1)], nw)

    def zloz(c):
        if not c: return None
        return dict(P=np.concatenate([a[0] for a in c]), F=np.concatenate([a[1] for a in c]), N=None if c[0][2] is None else np.concatenate([a[2] for a in c]),
                    A=[np.concatenate([a[3][j] for a in c]) for j in range(len(c[0][3]))])
    return zloz(T), zloz(WODA)


def _dziury(k, P, F, d=32.0):
    """Miejsca, z których `maska` usuwa miasto, a narysowany teren (po cięciu na krawędzi) ich nie przykrywa → (hektary, opis).
    Liczone z trójkątów siatki w rzucie, w oczkach 32 m: niezależnie od wzorów, z których teren powstał."""
    o = k.o; x, g, _ = ze_sceny(np.asarray(P, float)); x, g = x[F], g[F]; nx, ny = int((o['x1'] - o['x0']) / d), int(k._koniec_g() / d)
    pole = np.abs((x[:, 1] - x[:, 0]) * (g[:, 2] - g[:, 0]) - (x[:, 2] - x[:, 0]) * (g[:, 1] - g[:, 0])) / 2
    i, j = np.floor((x.mean(1) - o['x0']) / d).astype(int), np.floor(g.mean(1) / d).astype(int); m = (i >= 0) & (j >= 0) & (i < nx) & (j < ny)
    ma = np.bincount(j[m] * nx + i[m], pole[m], nx * ny).reshape(ny, nx) / d ** 2
    X, G = np.meshgrid(o['x0'] + (np.arange(nx * 4) + .5) * d / 4, (np.arange(ny * 4) + .5) * d / 4); zn = _strona(); brak = np.zeros((ny, nx))
    for a in range(0, ny * 4, 256):                                      # pasami: mapa bywa duża
        q = (k.nad_pokladem(X[a:a + 256], G[a:a + 256]) > 0) & ((X[a:a + 256] * zn > 0) if zn else True); brak[a // 4:a // 4 + q.shape[0] // 4] = q.reshape(q.shape[0] // 4, 4, nx, 4).mean((1, 3))
    brak = np.maximum(0, brak - ma); brak[brak < .5] = 0; jj, ii = np.nonzero(brak)
    if not len(ii): return 0.0, ''
    return float(brak.sum() * d * d / 1e4), f"x {o['x0'] + ii.min() * d:.0f}…{o['x0'] + (ii.max() + 1) * d:.0f}, g {jj.min() * d:.0f}…{(jj.max() + 1) * d:.0f}"


def _w_parku(self, X, G):
    w = np.zeros(X.shape)
    for p in self.parki:
        a = math.radians(p['kat']); u, v = (X - p['x']) * math.cos(a) + (G - p['g']) * math.sin(a), (G - p['g']) * math.cos(a) - (X - p['x']) * math.sin(a)
        w = np.maximum(w, gladko(1.05, .92, (np.abs(u / (p['dl'] / 2)) ** 3 + np.abs(v / (p['szer'] / 2)) ** 3) ** (1 / 3)))
    return w


Krajobraz._w_parku = _w_parku


# ═══ Materiały (Cycles) ═══════════════════════════════════════════════════════════════════════════════════════════════
def _bump(g, wys, sila, normalna=None):
    n = g.wezel('ShaderNodeBump'); n.inputs['Strength'].default_value = 1.0; n.inputs['Distance'].default_value = 1.0
    g.wloz(n.inputs['Height'], wys * sila)
    if normalna is not None: g.wloz(n.inputs['Normal'], normalna)
    from wezly import W
    return W(g, n.outputs[0], 'v')


def _zamglenie(m, g):
    """Powietrze nad tarasem: z odległością barwa przyrody błękitnieje (tylko dla oka). Objętości Cycles tu nie ma:
    długa droga promienia zalewała planetę jednolitym błękitem."""
    wy = next(n for n in m.node_tree.nodes if n.type == 'OUTPUT_MATERIAL'); stary = wy.inputs[0].links[0].from_socket; e, mx, lp = g.wezel('ShaderNodeEmission'), g.wezel('ShaderNodeMixShader'), g.wezel('ShaderNodeLightPath')
    from wezly import W
    g.wloz(e.inputs[0], (.135, .195, .285)); od = _odleglosc_oka(g); hs = 1500.0
    # Droga w powietrzu, które rzednie z wysokością (skala 1,5 km): z orbity i z grani widać ostro, wzdłuż doliny — przez mgiełkę.
    q = g.ku_oku().z * od * (1 / hs); q = g.max(g.abs(q), .02) * (g.step(0.0, q) * 2 - 1); gest = g.exp(g.max(g.swiat().z - POZIOM, 0) * (-1 / hs)) * (1 - g.exp(-g.max(q, -4.0))) / g.max(q, -4.0)
    g.wloz(mx.inputs[0], (1 - g.exp(od * gest * (-1 / 34000))) * W(g, lp.outputs['Is Camera Ray'], 'f') * .85)
    l = m.node_tree.links.new; l(stary, mx.inputs[1]); l(e.outputs[0], mx.inputs[2]); l(mx.outputs[0], wy.inputs[0]); m.cycles.emission_sampling = 'NONE'; return m


def _odleglosc_oka(g):
    from wezly import W
    return W(g, g.wezel('ShaderNodeCameraData').outputs['View Distance'], 'f')


def _wyjscie(m, g, barwa, szorst=.9, odbicie=.2, normalna=None, emisja=None):
    import materialy as M
    M.zakoncz(m, g, barwa, emisja, szorst, 0.0, odbicie)
    if normalna is not None: g.wloz(next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED').inputs['Normal'], normalna)
    return m


def material_terenu():
    """Łąka, dno lasu, skała warstwowa, piarg, śnieg, plaża i mury tarasów — z wysokości, nachylenia i wilgoci."""
    import materialy as M
    m, g = M.material('Przyroda · teren')
    if g is None: return m
    a, b, c = g.atrybut('m1'), g.atrybut('m2'), g.atrybut('m3'); p = g.swiat(); wil, osad, las = a.x, a.y, a.z; t, tar, park = b.x * 200.0, b.y, b.z; h, nadw = c.x, c.y
    oko = _odleglosc_oka(g); blisko = 1 - g.smooth(1200, 5200, oko); srednio = 1 - g.smooth(7000, 26000, oko)
    n1, n2, n3, n4 = g.szum(p, 1 / 900, 5, .6), g.szum(p + (311., 70., 5.), 1 / 170, 5, .62), g.szum(p, 1 / 26, 4, .6), g.szum(p, 1 / 3.1, 3, .6)
    k1, k2, k3, k4 = (g.smooth(.30, .70, n) for n in (n1, n2, n3, n4))
    nz = g.normalna().z; stromo = 1 - nz + (n2 - .5) * .10 + (n3 - .5) * .07
    # Łąki: soczyste przy wodzie i w zagłębieniach, płowe na suchych stokach i hali powyżej lasu.
    mokro = g.clamp(wil + (n1 - .5) * .9 + (n2 - .5) * .35)
    laka = g.mix(g.mix((.150, .135, .052), (.086, .108, .030), g.smooth(.25, .60, mokro)), (.040, .078, .017), g.smooth(.55, .95, mokro))
    laka = g.mix(laka, (.135, .120, .058), g.smooth(1250, 1900, h + (n1 - .5) * 500) * .75) * (.50 + k2 * .36 + k3 * .30 + k4 * .22)
    laka = g.mix(laka, (.034, .050, .017), g.smooth(.56, .70, n3 * .55 + n2 * .45) * .55); laka = g.mix(laka, (.165, .140, .070), g.smooth(.60, .72, g.szum(p + (90., 0, 0), 1 / 95, 5, .65)) * .45)
    laka = g.mix(laka, (.050, .088, .022) * (1 + .16 * g.step(.5, g.fract((p.x + p.y * .4) * (1 / 14)))), park * .85)
    sciolka = g.mix((.018, .026, .010), (.040, .034, .016), n3); laka = g.mix(laka, sciolka, g.smooth(.25, .75, las) * .85)
    # Skała: ławice jasne i ciemne wzdłuż upadu warstw, zacieki w dół ściany, ciemniejsze żleby.
    w = h + p.x * .11 - p.y * .06 + (g.szum(p, 1 / 1900, 4, .55) - .5) * 900 + (n2 - .5) * 60
    law = g.szum(g.vec(0, 0, w), 1 / 58, 4, .62); law2 = g.szum(g.vec(3.0, 0, w), 1 / 9, 3, .6)
    zac = g.szum(g.vec(p.x * (1 / 14), p.y * (1 / 14), p.z * (1 / 210)), 1.0, 4, .55) * .55 + g.szum(g.vec(p.x * (1 / 85), p.y * (1 / 85), p.z * (1 / 900) + 4.0), 1.0, 4, .6) * .45
    # Prowincje skalne po kilka kilometrów: chłodny granit, ciepły wapień, ciemny łupek; zacieki tylko na części ścian.
    prow = g.szum(p + (900., 0., 0.), 1 / 3300, 3, .5); prow2 = g.szum(p + (0., 700., 0.), 1 / 2100, 3, .55); zleb = g.smooth(.05, .75, c.z); zebro = g.smooth(.05, .7, -c.z)
    granit = g.mix((.128, .130, .138), (.262, .260, .258), g.smooth(.28, .72, law)); wapien = g.mix((.178, .146, .108), (.345, .300, .232), g.smooth(.30, .66, law)); lupek = g.mix((.070, .072, .080), (.170, .158, .150), g.smooth(.34, .70, law))
    skala = g.mix(g.mix(granit, wapien, g.smooth(.47, .60, prow + (n2 - .5) * .14)), lupek, g.smooth(.54, .66, prow2 + (n2 - .5) * .16) * .85); skala = g.mix(skala, (.235, .142, .086), g.smooth(.57, .70, g.szum(g.vec(9.0, 0, w), 1 / 130, 2, .5)) * .42)
    scieka = g.smooth(.38, .62, g.szum(p + (0., 0., 400.), 1 / 1250, 3, .55)); skala = skala * (.56 + law2 * .20 * srednio + g.mix(.36, g.smooth(.36, .64, zac) * .62, scieka * .85 + .10)) * (.62 + g.smooth(.34, .66, g.szum(g.vec(p.x, p.y, p.z * .38), 1 / 74, 6, .72)) * .55) * (.62 + k1 * .20 + k2 * .34 + k3 * .10) * (1 - zleb * .42) * (1 + zebro * .24)
    skala = g.mix(skala, laka * .8, g.smooth(.47, .62, n2 * .6 + n3 * .4) * (1 - g.smooth(.34, .52, stromo)) * (1 - g.smooth(1300, 2300, h)) * .9)
    piarg = g.mix((.205, .188, .166), (.335, .308, .270), n4 * .6 + n2 * .4) * (.80 + n3 * .35)
    grunt = g.mix(laka, piarg, g.smooth(.06, .28, osad + (n2 - .5) * .22) * (.45 + .55 * g.smooth(350, 900, h)))
    r = g.smooth(.245, .365, stromo + g.smooth(1100, 2300, h) * .10) * g.smooth(26, 60, h + (n2 - .5) * 30); kolor = g.mix(grunt, skala, r)
    # Tarasy: podpory z kamienia, półki zielone.
    kolor = g.mix(kolor, g.mix(g.mix((.20, .182, .155), (.125, .112, .094), k3) * (.72 + .32 * g.step(.12, g.fract(h * (1 / 6.8)))), (.026, .046, .014) * (.6 + k4 * .7), g.smooth(.42, .56, n3 * .55 + n2 * .45)), g.step(.35, tar) * g.smooth(.10, .20, 1 - nz))
    # Brzeg: mokry muł, żwir, piasek z trawą.
    brzeg = g.mix((.115, .098, .072), g.mix((.29, .25, .185), (.21, .195, .165), k2), g.smooth(.15, 1.5, nadw)); kolor = g.mix(kolor, brzeg, (1 - g.smooth(3, 20, -t + (n2 - .5) * 44)) * (1 - g.smooth(2.5, 6.0, nadw)))
    kolor = g.mix(kolor, (.050, .056, .036), g.step(nadw, .05) * g.step(-60, t))
    # Śnieg: powyżej ~1900 m płaty, w żlebach pół kilometra niżej, wyżej niemal wszędzie poza pionem i wywianymi żebrami.
    sn = g.smooth(1640, 1980, h + (n1 - .5) * 620 + (n2 - .5) * 400 + c.z * 520 - g.smooth(.25, .6, stromo) * 380) * (1 - g.smooth(.37, .52, stromo + (n3 - .5) * .14 + (zac - .5) * .20 - g.smooth(1900, 2900, h) * .11 - c.z * .13))
    kolor = g.mix(kolor, (.80, .83, .88), sn)
    bw = (g.szum(p, 1 / 30, 5, .62) * 7.0 + zac * 5.0 + law2 * 2.0) * r * srednio + g.szum(p, 1 / 5, 4, .6) * (1.4 * r + .35) * blisko
    return _zamglenie(_wyjscie(m, g, kolor, g.mix(.95, .55, sn), .18, _bump(g, bw * (1 - sn * .75), 1.0)), g)


def material_wody():
    """Odbicie nieba i planety z falą, pod spodem barwa zależna od głębi (dno widać tylko przy brzegu)."""
    import materialy as M
    from wezly import W
    m, g = M.material('Przyroda · woda')
    if g is None: return m
    a = g.atrybut('m1'); gl = g.max(a.x, 0); biel = a.z; p = g.swiat(); oko = _odleglosc_oka(g); t = m.node_tree
    fala = g.szum(p, 1 / 14, 3, .55) * .55 * (1 - g.smooth(900, 4500, oko)) + g.szum(g.vec(p.x, p.y * 1.7, 0), 1 / 3.2, 3, .6) * .10 * (1 - g.smooth(200, 1300, oko))
    podmuch = g.smooth(.42, .66, g.szum(p + (50., 0, 0), 1 / 620, 4, .6))
    N = _bump(g, fala, .55 + 0.0)
    prz = g.vec(g.exp(gl * -.55), g.exp(gl * -.24), g.exp(gl * -.20)) * (.93, .96, .96)
    tr, di, gs, ad, mx, mx2 = (g.wezel(n) for n in ('ShaderNodeBsdfTransparent', 'ShaderNodeBsdfDiffuse', 'ShaderNodeBsdfAnisotropic', 'ShaderNodeAddShader', 'ShaderNodeMixShader', 'ShaderNodeMixShader'))
    fr = g.wezel('ShaderNodeFresnel'); fr.inputs[0].default_value = 1.333; g.wloz(fr.inputs['Normal'], N); F = W(g, fr.outputs[0], 'f')
    g.wloz(tr.inputs[0], prz); g.wloz(di.inputs[0], g.mix((.050, .082, .058), (.011, .031, .035), g.smooth(1, 12, gl)) * (1 - g.exp(gl * -.34))); g.wloz(di.inputs['Normal'], N)
    g.wloz(gs.inputs[0], (1., 1., 1.)); g.wloz(gs.inputs['Roughness'], .03 + podmuch * .10 + g.smooth(3000, 20000, oko) * .10); g.wloz(gs.inputs['Normal'], N)
    l = t.links.new; l(tr.outputs[0], ad.inputs[0]); l(di.outputs[0], ad.inputs[1]); g.wloz(mx.inputs[0], g.clamp(F * 1.05)); l(ad.outputs[0], mx.inputs[1]); l(gs.outputs[0], mx.inputs[2])
    pi = g.wezel('ShaderNodeBsdfDiffuse'); g.wloz(pi.inputs[0], (.78, .82, .84)); g.wloz(mx2.inputs[0], g.clamp(biel)); l(mx.outputs[0], mx2.inputs[1]); l(pi.outputs[0], mx2.inputs[2])
    l(mx2.outputs[0], g.wezel('ShaderNodeOutputMaterial').inputs[0])
    return _zamglenie(m, g)


def material_potoku():
    """Potok i wodospad: `m1` = (w poprzek −1…1, droga [m], biel piany 0…1)."""
    import materialy as M
    m, g = M.material('Przyroda · potok')
    if g is None: return m
    a = g.atrybut('m1'); p = g.swiat(); smug = g.szum(g.vec(a.x * 9.0, a.y * (1 / 46), 0), 1.0, 5, .65); drob = g.szum(g.vec(a.x * 30.0, a.y * (1 / 17), 4.0), 1.0, 3, .6)
    pian = g.clamp(a.z * (.35 + smug * 1.5) - .12); kolor = g.mix((.030, .055, .052), (.80, .84, .88), pian)
    brzeg = g.abs(a.x) + (smug - .5) * .9 + (drob - .5) * .35; dziura = g.smooth(.72, .98, brzeg) * g.step(.05, a.z)
    # Łacha żwiru poza wodą (|w poprzek| > 1): mokra przy brzegu, dalej jasna, poszarpany skraj wchodzi w trawę.
    lad = g.smooth(.98, 1.03, g.abs(a.x)); q = g.swiat(); zwir = g.mix((.060, .055, .044), g.mix((.200, .182, .148), (.112, .104, .088), g.smooth(.35, .65, g.szum(q, 1 / 1.7, 3, .6))), g.smooth(1.0, 1.14, g.abs(a.x)))
    skraj = g.step(1.16, g.abs(a.x) + (g.szum(q, 1 / 9, 4, .65) - .5) * .75); kolor = g.mix(kolor, zwir, lad); pian = pian * (1 - lad)
    M.zakoncz(m, g, kolor, kolor * pian * .05, g.mix(g.mix(.12, .7, pian), .92, lad), 0.0, .5, przezr=g.mix(dziura, skraj, lad))
    return m


def material_wodospadu(mokra):
    """Strugi wodospadu albo mokra skała za nimi; `m1` z `_wodospad`. Woda ma rysunek wzdłuż spadku i prześwity, nie jest równą bielą."""
    import materialy as M
    m, g = M.material('Przyroda · mokra skała' if mokra else 'Przyroda · wodospad')
    if g is None: return m
    a = g.atrybut('m1'); nr = g.floor(a.z * .5); sila = a.z - nr * 2.0; u = a.x; s = a.y; r = nr * 7.31
    if mokra:
        pl = g.szum(g.vec(u * 1.4 + r, s * (1 / 130), 0), 1.0, 4, .6); przezr = 1 - g.clamp((1 - g.smooth(.25, 1.0, g.abs(u) + (pl - .5) * .9)) * sila * .82)
        return M.zakoncz(m, g, (.038, .040, .042), None, .32, 0.0, .5, przezr=przezr)
    nitki = g.szum(g.vec(u * 2.6 + r, s * (1 / 95), r), 1.0, 5, .66); klab = g.szum(g.vec(u * 1.3 + r, s * (1 / 24), r + 5.0), 1.0, 4, .62); drob = g.szum(g.vec(u * 5.0 + r, s * (1 / 7), r), 1.0, 2, .6)
    gest = g.clamp((nitki - .5) * 2.4 + (klab - .5) * 1.5 + sila * 1.25 - .10) * (1 - g.smooth(.45, 1.0, g.abs(u) + (klab - .5) * .7)) * g.smooth(.03, .2, sila)
    kolor = g.mix((.34, .40, .45), (.84, .87, .89), g.smooth(.30, .72, nitki * .5 + klab * .35 + drob * .2))
    return M.zakoncz(m, g, kolor, None, .6, 0.0, .2, przezr=1 - g.clamp(gest))


def material_przekroju():
    """Ściana gruntu na krawędzi miasta: próchnica, glina z otoczakami, skała warstwowa tej samej barwy co góry, na dole
    ceramiczna wanna pokładu. `m1` = (głębokość pod gruntem, woda, metry nad pokładem)."""
    import materialy as M
    m, g = M.material('Przyroda · przekrój')
    if g is None: return m
    a = g.atrybut('m1'); p = g.swiat(); h = p.z - POZIOM; n1, n2, n3 = g.szum(p, 1 / 420, 4, .6), g.szum(p, 1 / 46, 4, .6), g.szum(p, 1 / 7, 4, .62); gl = a.x + (n2 - .5) * 5.0 + (n3 - .5) * 1.6
    uskok = (g.step(.52, g.szum(g.vec(p.y * (1 / 900) + h * (1 / 5200), 0, 7.0), 1.0, 2, .5)) - .5) * 190; w = h - p.y * .10 + (g.szum(p, 1 / 2600, 3, .5) - .5) * 900 + (n2 - .5) * 12 + uskok; duze = g.szum(g.vec(6.0, 0, w), 1 / 210, 3, .55); law, law2 = g.szum(g.vec(0, 0, w), 1 / 40, 4, .65), g.szum(g.vec(3.0, 0, w), 1 / 7, 3, .6); spek = g.szum(g.vec(p.y * (1 / 120), 0, h * (1 / 22)), 1.0, 5, .62)
    skala = g.mix(g.mix((.060, .058, .060), (.215, .176, .128), g.smooth(.40, .52, duze)), (.185, .098, .056), g.smooth(.57, .62, duze) * .8); skala = skala * (.45 + g.smooth(.32, .68, law) * .62 + law2 * .18 + n3 * .20) * (1 - .55 * g.smooth(.60, .68, spek))
    glina = g.mix((.128, .092, .058), (.205, .162, .112), n3) * (.75 + n2 * .5); kolor = g.mix(glina, skala, g.smooth(9, 17, gl)); kolor = g.mix((.030, .023, .015), kolor, g.smooth(1.2, 3.4, gl))
    wanna = 1 - g.step(7.0, a.z); kolor = g.mix(kolor, g.mix((.40, .385, .35), (.16, .16, .165), g.step(5.6, a.z)), wanna); kolor = g.mix(kolor, (.010, .034, .040), a.y)
    return _zamglenie(_wyjscie(m, g, kolor, g.mix(g.mix(.92, .45, wanna), .08, a.y), .3, _bump(g, (law2 * 1.6 + n3 * 1.5 + spek * 3.0) * (1 - wanna) * (1 - a.y), 1.0), g.vec(1.0, .56, .22) * wanna * (1 - g.step(.4, g.abs(a.z - 6.3))) * 1.4), g)


def material_roslin():
    """Liście i kora z atrybutu `Color` (barwa, alfa: 1 liść, 0 kora); odcień egzemplarza w `dane` (los, jesień, —)."""
    import materialy as M
    from wezly import W
    m, g = M.material('Przyroda · rośliny')
    if g is None: return m
    k, li = g.barwa('Color'); d = g.atrybut('dane', egzemplarz=True); p = g.swiat(); los = d.x
    plat = g.szum(p, 1 / 420, 3, .6); ton = g.mix((.70, .84, .86), (1.14, 1.06, .92), g.fract(los * 7.13) * .62 + plat * .55 - .08)
    c = g.mix(k, k * ton * (.80 + .42 * g.fract(los * 3.7)), li); t = m.node_tree
    di, tl, mx = g.wezel('ShaderNodeBsdfDiffuse'), g.wezel('ShaderNodeBsdfTranslucent'), g.wezel('ShaderNodeMixShader')
    g.wloz(di.inputs[0], c); g.wloz(tl.inputs[0], c * (1.06, 1.12, .66)); g.wloz(mx.inputs[0], li * .40)
    t.links.new(di.outputs[0], mx.inputs[1]); t.links.new(tl.outputs[0], mx.inputs[2]); t.links.new(mx.outputs[0], g.wezel('ShaderNodeOutputMaterial').inputs[0])
    return _zamglenie(m, g)


def material_barwny(nazwa='Przyroda · alejki', szorst=.85):
    """Alejki, nabrzeża, donice: barwa z atrybutu `Color`, alfa > 1 — świeci."""
    import materialy as M
    m, g = M.material(nazwa)
    if g is None: return m
    k, al = g.barwa('Color'); p = g.swiat(); z = g.szum(p, 1 / 2.3, 3, .6)
    return M.zakoncz(m, g, k * (.82 + z * .36), k * g.max(al - 1, 0) * 6.0, szorst, 0.0, .25)


# ═══ Rośliny ══════════════════════════════════════════════════════════════════════════════════════════════════════════
GATUNKI = dict(dab=('dab', 3), buk=('buk', 4), brzoza=('brzoza', 3), topola=('topola', 2), swierk=('swierk', 3), sosna=('sosna', 3), krzew=('krzew', 3))
# Barwa liścia, nie korony: koronę ściemniają dopiero cienie między płatkami.
_LISC = dict(dab=(.120, .172, .046), buk=(.108, .182, .048), brzoza=(.190, .235, .070), topola=(.140, .200, .060), swierk=(.066, .112, .062), sosna=(.098, .142, .070), krzew=(.128, .170, .052))
_glb = None


def _czytaj_glb():
    """Drzewa z dema propy-miasta (30 brył, trzy poziomy): wierzchołki w układzie Blendera i numer materiału."""
    global _glb
    if _glb is not None: return _glb
    b = (REPO / 'dema/propy-miasta/modele/drzewa-neon.glb').read_bytes(); n = int.from_bytes(b[12:16], 'little'); j = json.loads(b[20:20 + n]); dane = b[28 + n:]
    typ = {5126: '<f4', 5123: '<u2', 5125: '<u4', 5121: 'u1'}; ile = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}

    def tab(i):
        a = j['accessors'][i]; v = j['bufferViews'][a['bufferView']]; od = v.get('byteOffset', 0) + a.get('byteOffset', 0); k = ile[a['type']]; t = np.dtype(typ[a['componentType']])
        kr = v.get('byteStride', 0) or k * t.itemsize
        return np.ndarray((a['count'], k), t, dane, od, (kr, t.itemsize)).copy()
    _glb = {}
    for nd in j['nodes']:
        if 'mesh' not in nd or not nd['name'].startswith('drzewo__'): continue
        P, F, M_, o = [], [], [], 0
        for q in j['meshes'][nd['mesh']]['primitives']:
            p = tab(q['attributes']['POSITION']); c = tab(q['attributes']['COLOR_0']); P.append(np.stack([p[:, 0], -p[:, 2], p[:, 1]], 1)); M_.append(np.rint(c[:, 1] / 65535 * 15).astype(int))
            F.append(tab(q['indices']).reshape(-1, 3).astype(np.int64) + o); o += len(p)
        _, gat, lod = nd['name'].split('__'); _glb[gat, lod] = (np.concatenate(P).astype(float), np.concatenate(F), np.concatenate(M_))
    return _glb


class _Bryla:
    """Zbiera trójkąty rośliny: pozycje, barwy (alfa 1 = liść) i miękkie normalne korony."""
    def __init__(self): self.P, self.F, self.C, self.N, self.n = [], [], [], [], 0

    def dodaj(self, P, F, C, N):
        P = np.asarray(P, float); self.P.append(P); self.F.append(np.asarray(F) + self.n); self.C.append(np.broadcast_to(C, (len(P), 4))); self.N.append(np.broadcast_to(N, (len(P), 3))); self.n += len(P)

    def tablice(self): return tuple(np.concatenate(a) for a in (self.P, self.F, self.C, self.N))


def _roslina(gatunek, wariant, poziom, los):
    """Drzewo z pniem z modelu i koroną z drobnych liści (kępek igieł) rozsianych po bryle korony. Bez tekstur z alfą:
    liście to prawdziwe płatki, więc las nie kosztuje setek przezroczystych odbić. `poziom` 0 — z bliska, 1 — kępa, 2 — daleki las."""
    P, F, M_ = _czytaj_glb()[f'{gatunek}-{wariant}', 'lod0' if poziom == 0 else 'lod1' if poziom == 1 else 'lod2']; lisc = M_[F[:, 0]] >= 4
    b = _Bryla(); iglak = gatunek in ('swierk', 'sosna'); wys = P[:, 2].max(); bar = np.array(_LISC[gatunek])
    pien = F[~lisc]
    if len(pien) and poziom < 2:
        kora = (.20, .19, .17) if gatunek == 'brzoza' else (.085, .056, .038) if gatunek == 'sosna' else (.060, .048, .038)
        N = P - np.array([P[pien].mean((0, 1))[0], P[pien].mean((0, 1))[1], 0]); N[:, 2] = 0; N /= np.maximum(1e-6, np.linalg.norm(N, axis=1, keepdims=True)); b.dodaj(P, pien, (*kora, 0), N)
    K = F[lisc]; A, B, C = P[K[:, 0]], P[K[:, 1]], P[K[:, 2]]; n = np.cross(B - A, C - A); pole = np.linalg.norm(n, axis=1); n = n / np.maximum(pole, 1e-9)[:, None]
    sr = np.array([*np.average((A + B + C)[:, :2] / 3, 0, pole), 0]); zk = np.concatenate([A, B, C])[:, 2]; dol, gora = zk.min(), zk.max()
    def norm(X):
        q = X - sr - np.array([0, 0, dol + (gora - dol) * (.25 if iglak else .42)]); q = q * (1, 1, .55 if iglak else .85); q /= np.maximum(1e-6, np.linalg.norm(q, axis=1, keepdims=True)); q[:, 2] += .25; return q / np.linalg.norm(q, axis=1, keepdims=True)
    # Ciemne wnętrze korony: nie widać na wylot, a płatki na wierzchu dają prześwity i cień.
    s = .80 if poziom == 0 else .88 if poziom == 1 else .97; Q = P.copy(); Q[:, :2] = sr[:2] + (Q[:, :2] - sr[:2]) * s; Q[:, 2] = dol + (Q[:, 2] - dol) * (s + .04); u = np.unique(K); nr = np.zeros(len(P), int); nr[u] = np.arange(len(u))
    b.dodaj(Q[u], nr[K], (*(bar * (.40 if poziom < 2 else .66)), 1), norm(Q[u]))
    ile = {0: 2300, 1: 300, 2: 64}[poziom]; r = {0: .33, 1: .74, 2: 1.30}[poziom]
    if gatunek == 'krzew': ile, r = ile // 3, r * .6
    if iglak: ile = int(ile * 1.15)
    t = los.choice(len(K), ile, p=pole / pole.sum()); w = los.random((ile, 2)); w = np.where(w.sum(1, keepdims=True) > 1, 1 - w, w)
    c = A[t] + (B - A)[t] * w[:, :1] + (C - A)[t] * w[:, 1:]; na = n[t]; wn = norm(c); na = np.where((na * wn).sum(1, keepdims=True) < 0, -na, na)
    c = c + na * (los.normal(0, .28, (ile, 1)) * r + (.05 if poziom else .0))
    if iglak:                                                            # kępki igieł: wydłużone, na zewnątrz i w dół
        k = c - sr; k[:, 2] = 0; k /= np.maximum(1e-6, np.linalg.norm(k, axis=1, keepdims=True)); k[:, 2] = -.55 if gatunek == 'swierk' else .15; k += los.normal(0, .22, (ile, 3)); k /= np.linalg.norm(k, axis=1, keepdims=True)
        bok = np.cross(k, (0, 0, 1.0)); bok /= np.maximum(1e-6, np.linalg.norm(bok, axis=1, keepdims=True)); u_, v_ = k * (r * 1.75), bok * (r * .62)
    else:
        q = na + los.normal(0, .55, (ile, 3)); q /= np.linalg.norm(q, axis=1, keepdims=True); u_ = np.cross(q, los.normal(size=(ile, 3))); u_ /= np.linalg.norm(u_, axis=1, keepdims=True); v_ = np.cross(q, u_) * r; u_ = u_ * r
    u_, v_ = u_ * los.uniform(.65, 1.3, (ile, 1)), v_ * los.uniform(.65, 1.3, (ile, 1))
    X = np.stack([c - u_, c - v_ * .8, c + u_, c + v_ * .8], 1).reshape(-1, 3); o = np.arange(ile)[:, None] * 4
    ton = (.62 + .60 * np.clip((c[:, 2] - dol) / (gora - dol), 0, 1) ** .8) * los.uniform(.72, 1.30, ile); K_ = bar * ton[:, None]; K_[:, 0] *= los.uniform(.85, 1.25, ile)
    b.dodaj(X, np.concatenate([o + (0, 1, 2), o + (0, 2, 3)]), np.repeat(np.column_stack([K_, np.ones(ile)]), 4, 0), np.repeat(wn, 4, 0))
    return b.tablice()


def _siatka_roslin(nazwa, tab):
    import baza
    P, F, C, _ = tab
    me = baza.siatka(nazwa, P, F.ravel(), [('Color', 'FLOAT_COLOR', C)], material_roslin())
    return me


_WZORY = {}
def _jest_wzor(k):
    """Wzór z pamięci, o ile należy do otwartej sceny (kontrola czyści plik przed każdym miejscem)."""
    try: return k in _WZORY and bool(_WZORY[k].name)
    except ReferenceError: del _WZORY[k]; return False


def wzor_drzewa(gatunek, wariant=1, poziom=0):
    """Obiekt-wzór jednego drzewa do `baza.instancje`."""
    import baza
    k = (gatunek, wariant, poziom)
    if not _jest_wzor(k): _WZORY[k] = baza._ukryty('Przyroda · ' + '-'.join(map(str, k)), _siatka_roslin('roślina', _roslina(gatunek, wariant, poziom, np.random.default_rng(abs(hash(gatunek)) % 1000 * 0 + sum(map(ord, gatunek)) * 10 + wariant))))
    return _WZORY[k]


SKLADY = dict(lisciasty=(('dab', 4), ('buk', 4), ('brzoza', 1), ('topola', .5)), mieszany=(('swierk', 3), ('buk', 2.5), ('sosna', 1.5), ('brzoza', 1), ('dab', 1)),
              iglasty=(('swierk', 7), ('sosna', 1.6)), rzadki=(('brzoza', 2), ('dab', 2), ('krzew', 5), ('sosna', 1)), gorny=(('swierk', 5), ('krzew', 5)))


def wzor_kepy(sklad, spad, wariant, promien, odstep, poziom):
    """Kępa drzew na stoku o nachyleniu `spad` [°] opadającym ku +X; drzewa stoją pionowo."""
    import baza
    k = ('kepa', sklad, spad, wariant, promien, poziom)
    if _jest_wzor(k): return _WZORY[k]
    los = np.random.default_rng(sum(map(ord, sklad)) * 100 + spad * 10 + wariant); gat = SKLADY[sklad]; wagi = np.array([w for _, w in gat], float); wagi /= wagi.sum(); gestosc = .55 if sklad in ('rzadki', 'gorny') else 1
    P = []
    for _ in range(4000):                                                # rozrzut Poissona: nic nie rośnie w rzędach
        q = los.uniform(-promien, promien, 2)
        if np.hypot(*q) < promien * (.93 + .1 * math.sin(3 * math.atan2(*q) + wariant)) and all(np.hypot(*(q - r)) > odstep * .72 for r in P): P.append(q)
    b = _Bryla()
    for q in P:
        if los.random() > gestosc: continue
        g = gat[los.choice(len(gat), p=wagi)][0]; X, F, C, N = _roslina(g, los.integers(1, GATUNKI[g][1] + 1), poziom, los); a = los.uniform(0, 2 * np.pi); R = np.array([[math.cos(a), -math.sin(a), 0], [math.sin(a), math.cos(a), 0], [0, 0, 1]])
        s = los.uniform(.72, 1.22) * (.62 if sklad == 'gorny' else 1) * np.array([1, 1, los.uniform(.9, 1.15)]); C = C.copy(); C[:, :3] *= los.uniform(.72, 1.28); C[:, 0] *= los.uniform(.85, 1.3)
        b.dodaj(X * s @ R.T + (q[0], q[1], -q[0] * math.tan(math.radians(spad)) - .4), F, C, N @ R.T)
    _WZORY[k] = baza._ukryty('Przyroda · ' + '-'.join(map(str, k)), _siatka_roslin('kępa', b.tablice()))
    return _WZORY[k]


def _obroty(kat):
    q = np.zeros((len(kat), 4), np.float32); q[:, 0], q[:, 3] = np.cos(kat / 2), np.sin(kat / 2); return q


class _Las:
    """Zbiera drzewa i kępy z całego miejsca, na końcu wstawia instancje pogrupowane według wzoru."""
    def __init__(self): self.g = {}; self.drzew = 0

    def dodaj(self, klucz, P, kat, skala, dane): self.g.setdefault(klucz, []).append((P, kat, skala, dane))

    def poza_budynkami(self, w):
        """Usuwa drzewa, których pień wypadł w rzucie budynku stojącego na tym samym gruncie (raster 3 m)."""
        import baza
        kl = [q for q in self.g if q[0] == 'drzewo']; P = [p[0] for q in kl for p in self.g[q]]
        if not P: return
        P = np.concatenate(P); x0, y0 = P[:, 0].min() - 9, P[:, 1].min() - 9; d = 3.0; nx, ny = int((P[:, 0].max() - x0) / d) + 4, int((P[:, 1].max() - y0) / d) + 4; Z = np.full((ny, nx), -1e6, np.float32)
        for n, r in w.items():
            if not n.startswith(('TN2-', 'Wieza', 'Pierzeja', 'Pawilon', 'Arkadia')) or not len(r): continue
            r = r[(r[:, 0] > x0 - 300) & (r[:, 0] < x0 + nx * d + 300) & (r[:, 1] > y0 - 300) & (r[:, 1] < y0 + ny * d + 300) & (np.abs(r[:, 10]) > .9 * np.linalg.norm(r[:, 8:11], axis=1))]
            if not len(r): continue
            R = _rzut(n, r)[0]; A, U, V = R[:, 0], R[:, 3] - R[:, 0], R[:, 8] - R[:, 0]; nu, nv = (int(np.linalg.norm(q, axis=1).max() / 2.2) + 2 for q in (U, V)); u, v = (q.ravel() for q in np.meshgrid(np.linspace(0, 1, nu), np.linspace(0, 1, nv)))
            for a in range(0, len(r), 4000):
                Q = A[a:a + 4000, None] + U[a:a + 4000, None] * u[None, :, None] + V[a:a + 4000, None] * v[None, :, None]; i, j = ((Q[..., 0] - x0) / d).astype(int), ((Q[..., 1] - y0) / d).astype(int); m = (i >= 0) & (j >= 0) & (i < nx) & (j < ny); Z[j[m], i[m]] = Q[..., 2][m]
        ile = 0
        for q in kl:
            for n, (p, *reszta) in enumerate(self.g[q]):
                m = np.abs(Z[((p[:, 1] - y0) / d).astype(int), ((p[:, 0] - x0) / d).astype(int)] - p[:, 2]) > 45; ile += int((~m).sum()); self.g[q][n] = (p[m], *(t[m] for t in reszta))
        self.drzew -= ile

    def wstaw(self, kol):
        import baza
        for k, c in self.g.items():
            P, a, s, d = (np.concatenate([q[i] for q in c]) for i in range(4))
            if not len(P): continue
            w = wzor_drzewa(*k[1:]) if k[0] == 'drzewo' else wzor_kepy(*k[1:])
            if _strona():                                                # nic nie przecina krawędzi miasta: ani korona, ani cała kępa
                V = np.empty(3 * len(w.data.vertices), np.float32); w.data.vertices.foreach_get('co', V); r = np.hypot(*V.reshape(-1, 3)[:, :2].T).max(); q = ~_za_krawedzia(P, r * (s if s.ndim == 1 else s.max(1)))
                P, a, s, d = P[q], a[q], s[q], d[q]
                if not len(P): continue
            baza.instancje('Las · ' + '-'.join(map(str, k)), w, P, _obroty(a), np.repeat(s[:, None], 3, 1) if s.ndim == 1 else s, d, kol)


def _sadz_las(k, oko, zb, los, blisko=1500, srednio=5200):
    """Las według mapy gęstości: z bliska pojedyncze drzewa, dalej kępy po ~9 i po ~35 drzew."""
    o = k.o; zi = o['ziarno']; liczba = 0
    st = o['tarasy'][0]['st'] if o['tarasy'] else 34
    skarpa = lambda x, g: .5 * (k.czytaj('tar', x, g) > .5) * (np.abs((k.czytaj('H', x, g) / st) % 1 - .62) < .16)      # zieleń u szczytu murów tarasów
    las_ = lambda x, g: skarpa(x, g) + np.maximum(k.czytaj('las', x, g), .013 * (k.czytaj('E', x, g) > 90) * (k.czytaj('T', x, g) < -14) * (k.czytaj('nach', x, g) < .8) * (k.czytaj('H', x, g) < 1500))      # samotne drzewa i krzewy na łąkach
    for poziom, odst, r0, r1 in ((0, 7.0, 0, blisko), (1, 19.5, blisko, srednio), (2, 40.0, srednio, 1e9)):
        nx, ng = int((o['x1'] - o['x0']) / odst), int(o['gl'] / (odst * .866)); d = o['krok']
        # Najpierw kafle 256 m w zasięgu poziomu i w kadrze (poza kadrem las tylko dla cienia i odbić: rzadziej).
        kx, kg = np.meshgrid(np.arange(o['x0'] + 128, o['x1'], 256), np.arange(128, o['gl'], 256)); kx, kg = kx.ravel(), kg.ravel(); jest = las_(kx, kg) + sum(las_(kx + a, kg + b) for a in (-100, 100) for b in (-100, 100)) + (k.czytaj('tar', kx, kg) > .2) > .012
        kx, kg = kx[jest], kg[jest]; Pk = na_scene(kx, kg, k.czytaj('H', kx, kg)); od = oko.odl(Pk); m = (od > r0 - 260) & (od < r1 + 260); wid = oko.widac(Pk, 330)
        m &= wid | (od < 900) if poziom < 2 else wid | (np.arange(len(kx)) % 2 == 0); kx, kg = kx[m], kg[m]
        if not len(kx): continue
        n = int(256 / odst) + 1; ii, jj = np.meshgrid(np.arange(n), np.arange(int(256 / (odst * .866)) + 1)); ii, jj = ii.ravel(), jj.ravel()
        x = (kx[:, None] - 128 + (ii + .5 * (jj % 2))[None] * odst).ravel(); g = (kg[:, None] - 128 + jj[None] * odst * .866).ravel(); x = x + los.uniform(-.62, .62, len(x)) * odst; g = g + los.uniform(-.62, .62, len(x)) * odst
        # Dalekie kępy omijają same domy i mury tarasów (tar > 0,7), nie całe dno doliny, gdzie mapa ma 0,1–0,5.
        q = las_(x, g) if poziom < 2 else las_(x, g) * (k.czytaj('tar', x, g) < .6); m = los.random(len(x)) < np.where(q < .02, q, q ** 1.15); x, g, q = x[m], g[m], q[m]
        h = k._na_siatce(x, g); P = na_scene(x, g, h); od = oko.odl(P) * los.uniform(.93, 1.07, len(x)); m = (od >= r0) & (od < r1); x, g, q, h, P = x[m], g[m], q[m], h[m], P[m]
        # Gatunek z wysokości i wilgoci, w płatach.
        plat = fbm(x / 520, g / 520, 3, zi + 140); wil = k.czytaj('wil', x, g); ig = gladko(140, 760, h + 950 * plat - 260 * (wil - .5)); w = los.random(len(x)); a = los.uniform(0, 2 * np.pi, len(x)); s = los.uniform(.78, 1.22, len(x)) * (1 - .32 * gladko(1000, 1650, h)); dane = np.stack([los.random(len(x)), wil, np.zeros(len(x))], 1)
        if poziom == 0:
            brzeg = q < .75; gat = np.where(w < ig, np.where(los.random(len(x)) < .82, 'swierk', 'sosna'), np.where(brzeg & (los.random(len(x)) < .45), 'krzew', np.where(plat + .5 * (wil - .5) > .12, 'buk', np.where(los.random(len(x)) < .72, 'dab', 'brzoza'))))
            for gt, (_, nw) in GATUNKI.items():
                for v in range(1, nw + 1):
                    i = np.nonzero((gat == gt) & (np.arange(len(x)) % nw == v - 1))[0]
                    if len(i): zb.dodaj(('drzewo', gt, v, 0), P[i] - (0, 0, .25), a[i], s[i] * (1.15 if gt != 'krzew' else 1.3), dane[i])
            liczba += len(x); continue
        e = 14.0; hx, hg = (k.czytaj('H', x + e, g) - k.czytaj('H', x - e, g)) / (2 * e), (k.czytaj('H', x, g + e) - k.czytaj('H', x, g - e)) / (2 * e); nach = np.degrees(np.arctan(np.hypot(hx, hg)))
        opad = np.arctan2(hg, -hx)                                        # w osiach sceny (y = −g): kierunek w dół stoku
        kl = np.array([0, 13, 25, 36]); spad = kl[np.abs(nach[:, None] - kl[None]).argmin(1)]; a = np.where(spad == 0, a, opad)
        skl = np.where((q < .5) & (h < 900), 'rzadki', np.where(h > 1430 + 200 * plat, 'gorny', np.where(ig > .72, 'iglasty', np.where(ig > .3, 'mieszany', 'lisciasty')))); wer = los.integers(0, 3, len(x)); pr = (14.0, 6.6) if poziom == 1 else (27.0, 7.6)
        for sk in np.unique(skl):
            for sp in kl:
                for v in range(3):
                    i = np.nonzero((skl == sk) & (spad == sp) & (wer == v))[0]
                    if len(i): zb.dodaj(('kepa', str(sk), int(sp), v, *pr, poziom), P[i], a[i], s[i], dane[i])
        liczba += len(x) * (9 if poziom == 1 else 30)
    zb.drzew += liczba


# ═══ Miasto ustępuje: usuwanie i zagęszczanie zabudowy ════════════════════════════════════════════════════════════════
# Baza wstawia miasto dopiero w `baza.zastosuj()`. Tu, w tym procesie, owinięte są `baza._zbierz` i `baza._wstaw_siatke`:
# zapisy budynków i odcinki ulic przechodzą przez filtry. Pliki bazy zostają bez zmian (stały hak: PRZYRODA.md, „Haki”).
class _Miasto:
    def __init__(self): self.maski, self.zageszczenia, self.dodatki, self.po, self.bilans, self.zajete, self.gotowe, self.plik = [], [], [], [], {}, [], None, None


MIASTO = _Miasto()


def _swieze():
    """Stan miasta należy do jednego miejsca: `baza.przygotuj` wczytuje nowy plik, więc maski poprzedniego odpadają."""
    import baza
    p = getattr(baza.S, 'plik', None)
    if MIASTO.plik is not p: MIASTO.__init__(); MIASTO.plik = p
    return MIASTO


_ODCINEK = {'Ulice': 4, 'Estakady': 48, 'Świetliki': 28}


def _plan(P):
    import baza
    x = R_RINGU * np.arctan2(P[..., 0], R_RINGU + P[..., 1]); f = zgiecie(baza.MIEJSCA[baza.S.miejsce] * 1000 + x)
    return do_planu(P[..., 0], P[..., 1], P[..., 2], f)


def _rzut(nazwa, r):
    """Dwanaście punktów rzutu każdego budynku (n × 12 × 3) i jego powierzchnia oraz wysokość [m]."""
    import baza
    w = baza.modele().tab(baza.modele().o['modele'][nazwa]['poz'], 3); lo, hi = w.min(0), w.max(0); poz, _, sk, _ = baza._rozklad(baza._rodzina(nazwa)[0], r)
    X = r[:, 4:7] / np.linalg.norm(r[:, 4:7], axis=1, keepdims=True); Z = r[:, 8:11] / np.linalg.norm(r[:, 8:11], axis=1, keepdims=True); Y = np.cross(Z, X)
    u, v = np.meshgrid(np.linspace(lo[0], hi[0], 4), np.linspace(lo[1], hi[1], 3)); u, v = u.ravel(), v.ravel()
    P = poz[:, None] + (u[None] * sk[:, :1])[..., None] * X[:, None] + (v[None] * sk[:, 1:2])[..., None] * Y[:, None]
    wys = r[:, 7] if nazwa.startswith('TN2-') else hi[2] * sk[:, 2]
    return P, (hi[0] - lo[0]) * (hi[1] - lo[1]) * sk[:, 0] * sk[:, 1], np.maximum(wys, 3)


def _do_usuniecia(nazwa, r):
    P, _, _ = _rzut(nazwa, r); zle = np.zeros(len(r), bool); s, t, h = _plan(P)
    for m in MIASTO.maski: zle |= (m(s, t) & (h < 5000)).any(1)
    return zle


def _w_brylach(poz, bryly):
    """Maska punktów, które stoją w obrysie usuniętych budowli wyżej niż 3 m nad ich podstawą: tarasy, dach, wiszące ogrody
    (ta sama zasada co `baza._na_zniklych`). `bryly` — (punkty, osie, dół, góra) z `baza._bryly`. Budowli bywa sto tysięcy,
    a punktów kilkaset, więc pętla idzie po punktach i bierze tylko budowle o bliskim x."""
    P, O, lo, hi = bryly; kol = np.argsort(P[:, 0]); P, O, lo, hi = P[kol], O[kol], lo[kol], hi[kol]; m = np.zeros(len(poz), bool)
    if not len(P): return m
    r = float(np.hypot(*np.maximum(np.abs(lo[:, :2]), np.abs(hi[:, :2])).T).max()) + 2; A, B = np.searchsorted(P[:, 0], poz[:, 0] - r), np.searchsorted(P[:, 0], poz[:, 0] + r)
    for i, (a, b) in enumerate(zip(A, B)):
        l = np.einsum('nij,nj->ni', O[a:b], poz[i] - P[a:b]); m[i] = (((l[:, :2] > lo[a:b, :2] - 1) & (l[:, :2] < hi[a:b, :2] + 1)).all(1) & (l[:, 2] > 3) & (l[:, 2] < hi[a:b, 2] + 30)).any()
    return m


def _z_dachow(w, usuniete):
    """Co stało na usuniętych budowlach, znika razem z nimi: drzewa, zieleńce, latarnie, pawilony i szkło tych samych ogrodów.
    `usuniete` — {nazwa: zapisy}. Pawilon zdjęty z dachu zabiera to, co stało na nim. Oddaje liczbę zdjętych rzeczy."""
    import baza
    def bryly(q): return tuple(np.concatenate(k) for k in zip(*(baza._bryly(n, r) for n, r in q.items())))
    nowe = {n: r for n, r in usuniete.items() if len(r)}; ile = 0
    for n in [n for n in w if n.endswith('-Szklo') and len(w[n]) and len(usuniete.get(n[:-6], ()))]:
        p = usuniete[n[:-6]][:, :3]; z = np.array([(np.abs(p - q).max(1) < .5).any() for q in w[n][:, :3]]); ile += int(z.sum()); w[n] = w[n][~z]
    while nowe:
        B = bryly(nowe); nowe = {}
        for n in list(w):
            rodz = baza._rodzina(n)[0]
            if rodz == 'sztywne' or not len(w[n]): continue
            poz = np.asarray(baza._rozklad(rodz, w[n])[0] if rodz in ('dom', 'budynek') else w[n][:, :3], float); wys = np.nonzero(_plan(poz)[2] > 3)[0]      # co stoi na gruncie, zostaje
            z = np.zeros(len(poz), bool); z[wys] = _w_brylach(poz[wys], B)
            if not z.any(): continue
            if rodz in ('dom', 'budynek'): nowe[n] = w[n][z]
            ile += int(z.sum()); w[n] = w[n][~z]
    return ile


def _mieszkania(nazwa, r):
    """Powierzchnia użytkowa [m²]: rzut × kondygnacje po 3,5 m × 0,62 (budynki nie wypełniają obrysu)."""
    if not len(r) or not (nazwa.startswith(('TN2-', 'Wieza', 'Pierzeja'))): return 0.0
    _, p, w = _rzut(nazwa, r); return float((p * w).sum() / 3.5 * .62)


class _Podmiana:
    """Plik bazy z podmienioną tablicą trójkątów."""
    def __init__(self, plik, opis, idx): self.p, self.a, self.i = plik, opis, idx
    def tab(self, a, k=1): return self.i if a is self.a else self.p.tab(a, k)


def _zainstaluj():
    import baza
    if getattr(baza, '_przyroda', False): return
    baza._przyroda = True; zbierz, wstaw = baza._zbierz, baza._wstaw_siatke

    def zbierz2(plik, partie):
        _swieze(); calosc = partie is baza.S.opis['partie']
        if calosc and MIASTO.gotowe is not None: return MIASTO.gotowe
        w = zbierz(plik, partie)
        if not MIASTO.maski: return w
        b = MIASTO.bilans; usuniete = {}
        for n in list(w):
            if baza._rodzina(n)[0] == 'sztywne': continue
            z = _do_usuniecia(n, w[n])
            if baza._rodzina(n)[0] in ('dom', 'budynek'): usuniete[n] = w[n][z]
            b['usuniete'] = b.get('usuniete', 0) + _mieszkania(n, w[n][z]); b['budynkow'] = b.get('budynkow', 0) + int(z.sum()); w[n] = w[n][~z]
        if calosc:
            log('z dachów i tarasów usuniętych budowli zdjęto rzeczy:', _z_dachow(w, usuniete)); MIASTO.gotowe = w
            for q in MIASTO.zageszczenia: _zagesc(w, q)
            for f in MIASTO.dodatki:
                for n, r in f().items(): b['dodane'] = b.get('dodane', 0) + _mieszkania(n, r); w[n] = np.concatenate([w[n], r.astype(np.float32)]) if n in w else r.astype(np.float32)
            for f in MIASTO.po: f(w)
            log('miasto ustąpiło:', bilans())
        return w

    def wstaw2(nazwa, a, plik):
        if nazwa in _ODCINEK and _swieze().maski:
            zbierz2(baza.S.plik, baza.S.opis['partie'])                  # najpierw budynki: nowe wieże zajmują też odcinki ulic
            V = plik.tab(a['poz'], 3); s, t, h = _plan(V.astype(float)); zle = np.zeros(len(s), bool)
            for m in MIASTO.maski: zle |= m(s, t) & (h < 60)
            for x0, y0, d, z in MIASTO.zajete:
                i, j = ((V[:, 0] - x0) / d).astype(int), ((V[:, 1] - y0) / d).astype(int); m = (i >= 0) & (j >= 0) & (i < z.shape[1]) & (j < z.shape[0]) & (h < 60); zle |= m & z[np.clip(j, 0, z.shape[0] - 1), np.clip(i, 0, z.shape[1] - 1)]
            n = _ODCINEK[nazwa]; odc = zle[:len(s) // n * n].reshape(-1, n).any(1); idx = plik.tab(a['idx']).reshape(-1, 3).astype(np.int64)
            zost = ~odc[np.minimum(idx[:, 0] // n, len(odc) - 1)]; plik = _Podmiana(plik, a['idx'], idx[zost].astype(np.uint32).ravel())
            if not zost.any(): return None
        return wstaw(nazwa, a, plik)
    baza._zbierz, baza._wstaw_siatke = zbierz2, wstaw2


def usun_zabudowe(maska):
    """Usuwa z miejsca budynki (całe — wystarczy, że maska zahacza o rzut), ulice z ich światłami, zieleńce i latarnie.
    `maska(s, t)`: s — x miejsca po łuku [m], t — rozwinięcie tarasu [m] (0 krawędź przy kanale … 18432), tablice numpy."""
    _swieze().maski.append(maska); _zainstaluj()


def zagesc(maska, gestosc=1.0, wysokosc=(1.0, 1.25), udzial_wiez=.8, wymiana=.9, ziarno=5):
    """Wyższa i gęstsza zabudowa w masce (s, t): wieże i pierzeje z modeli gry stają na działkach domów, w osiach ulic;
    `wymiana` — jaka część pozostałych domów zmienia się na najwyższe modele o tym samym rzucie (działka i ulice bez zmian)."""
    _swieze().zageszczenia.append(dict(m=maska, g=gestosc, h=wysokosc, u=udzial_wiez, z=ziarno, w=wymiana)); _zainstaluj()


def bilans():
    """Powierzchnia mieszkalna: usunięta i dodana [mln m²]."""
    b = _swieze().bilans; return dict(budynkow_usunietych=b.get('budynkow', 0), usuniete_mln_m2=round(b.get('usuniete', 0) / 1e6, 2), dodane_mln_m2=round(b.get('dodane', 0) / 1e6, 2), nowych_wiez=b.get('nowych', 0), domow_wyzszych=b.get('wyzszych', 0))


def _zagesc(w, q):
    import baza
    los = np.random.default_rng(q['z']); dom = [n for n in w if n.startswith('TN2-')]; D = np.concatenate([w[n] for n in dom]); s, t, h = _plan(D[:, :3].astype(float)); D, s, t = (a[q['m'](s, t) & (h < 400)] for a in (D, s, t))
    if not len(D): return
    # Raster 10 m w osiach sceny: ulice i stojące już wieże zajmują miejsce.
    d = 10.0; x0, y0 = D[:, 0].min() - 400, D[:, 1].min() - 400; nx, ny = int((D[:, 0].max() + 400 - x0) / d) + 1, int((D[:, 1].max() + 400 - y0) / d) + 1; zaj = np.zeros((ny, nx), np.uint8)

    def znacz(P, v):
        i, j = ((P[..., 0] - x0) / d).astype(int), ((P[..., 1] - y0) / d).astype(int); m = (i >= 0) & (j >= 0) & (i < nx) & (j < ny); zaj[j[m], i[m]] = np.maximum(zaj[j[m], i[m]], v)
    if 'Ulice' in baza.S.opis['siatki']:
        V = baza.S.plik.tab(baza.S.opis['siatki']['Ulice']['poz'], 3); V = V[:len(V) // 4 * 4].reshape(-1, 4, 3); V = V[(V[:, 0, 0] > x0) & (V[:, 0, 0] < x0 + nx * d) & (V[:, 0, 2] < POZIOM + 60)]
        for a in np.linspace(0, 1, 9):
            for b in (0, .5, 1): znacz((V[:, 0] * (1 - a) + V[:, 1] * a) * (1 - b) + (V[:, 2] * (1 - a) + V[:, 3] * a) * b, 1); znacz((V[:, 0] * (1 - a) + V[:, 2] * a) * (1 - b) + (V[:, 1] * (1 - a) + V[:, 3] * a) * b, 1)
    for n in w:
        if n.startswith(('Wieza', 'Pierzeja', 'Pawilon', 'Skwer', 'Arkadia')): znacz(_rzut(n, w[n])[0], 2)
    wzory = [f'Wieza-{i}' for i in range(12)] + [f'Pierzeja-{i}' for i in range(6)]; wzory = [n for n in wzory if n in baza.modele().o['modele']]; wym = {}
    for n in wzory: p = baza.modele().tab(baza.modele().o['modele'][n]['poz'], 3); wym[n] = p.min(0), p.max(0)
    wagi = np.array([wym[n][1][2] for n in wzory[:12]]) ** 1.5; wagi /= wagi.sum()
    nowe = {}; kol = los.permutation(len(D))[:int(min(len(D), 9000) * q['g'])]; ile = 0
    for i in kol:
        r = D[i]; n = wzory[los.choice(12, p=wagi)] if los.random() < q['u'] else wzory[12 + los.integers(0, len(wzory) - 12)]; lo, hi = wym[n]; X = r[4:6] / np.linalg.norm(r[4:6]); Y = np.array([-X[1], X[0]])
        u, v = np.meshgrid(np.arange(lo[0] + 6, hi[0], 9.5), np.arange(lo[1] + 6, hi[1], 9.5)); P = r[:2] + u[..., None] * X + v[..., None] * Y; a, b = ((P[..., 0] - x0) / d).astype(int), ((P[..., 1] - y0) / d).astype(int)
        if a.min() < 0 or b.min() < 0 or a.max() >= nx or b.max() >= ny or (zaj[b, a] > 1).any() or (zaj[b, a] == 1).mean() > .24: continue
        z = np.stack([P[..., 0], P[..., 1], np.full(P.shape[:2], r[2])], -1); ss, tt, _ = _plan(z.astype(float))
        if not q['m'](ss, tt).all() or _za_krawedzia(z.astype(float), 4.0).any(): continue      # wieża na krawędzi zniknęłaby razem z działką
        zaj[b, a] = 3; e = r.copy(); e[3], e[7], e[11] = los.uniform(*q['h']) * (1 if n[0] == 'W' else 1.25), 1, 1; nowe.setdefault(n, []).append(e); ile += 1
    b = MIASTO.bilans; b['nowych'] = b.get('nowych', 0) + ile; MIASTO.zajete.append((x0, y0, d, zaj == 3))
    for n in dom:                                                        # domy pod nową wieżą znikają w całości
        P = _rzut(n, w[n])[0]; i, j = ((P[..., 0] - x0) / d).astype(int), ((P[..., 1] - y0) / d).astype(int); m = (i >= 0) & (j >= 0) & (i < nx) & (j < ny); z = (m & (zaj[np.clip(j, 0, ny - 1), np.clip(i, 0, nx - 1)] == 3)).any(1)
        b['usuniete'] = b.get('usuniete', 0) + _mieszkania(n, w[n][z]); w[n] = w[n][~z]
    # Reszta domów pasa rośnie: ten sam rzut, najwyższy model gry, który się w nim mieści.
    pm = baza.modele(); W_ = {}
    for n in pm.o['modele']:
        if n.startswith('TN2-') and n[4:].isdigit(): v = pm.tab(pm.o['modele'][n]['poz'], 3); W_[n] = (*(v.max(0) - v.min(0)), v[:, 2].max())
    for n in dom:
        if n not in W_: continue
        a, c, _, h0 = W_[n]; kand = sorted((m for m, e in W_.items() if .72 * a <= e[0] <= a + 3.5 and .72 * c <= e[1] <= c + 3 and e[3] > h0 * 1.25), key=lambda m: -W_[m][3])[:4]
        if not kand or not len(w[n]): continue
        s, t, h = _plan(w[n][:, :3].astype(float)); m = q['m'](s, t) & (h < 400) & (los.random(len(s)) < q['w'])
        if not m.any(): continue
        r = w[n][m].copy(); b['usuniete'] = b.get('usuniete', 0) + _mieszkania(n, r); w[n] = w[n][~m]; ktory = los.integers(0, len(kand), len(r)); b['wyzszych'] = b.get('wyzszych', 0) + len(r)
        for i, m_ in enumerate(kand):
            e = r[ktory == i].copy()
            if len(e): e[:, 3], e[:, 7] = int(m_[4:]), W_[m_][3]; b['dodane'] = b.get('dodane', 0) + _mieszkania(m_, e); w[m_] = np.concatenate([w[m_], e]) if m_ in w else e
    for n, r in nowe.items(): r = np.array(r, np.float32); b['dodane'] = b.get('dodane', 0) + _mieszkania(n, r); w[n] = np.concatenate([w[n], r]) if n in w else r


# ═══ Potoki, parki, bulwary, tarasy, ogrody na dachach ════════════════════════════════════════════════════════════════
class _Wstegi:
    """Wstęgi (alejki, nabrzeża, światła) w jednej siatce z barwą wierzchołka; alfa > 1 świeci."""
    def __init__(self): self.P, self.F, self.C, self.n = [], [], [], 0

    def siatka(self, X, G, H, C):                                       # tablice n × m
        n, m = H.shape; v = np.arange(n * m).reshape(n, m) + self.n
        a, b, c, d = v[:-1, :-1], v[1:, :-1], v[1:, 1:], v[:-1, 1:]; self.F.append(np.concatenate([np.stack([a, b, c], -1).reshape(-1, 3), np.stack([a, c, d], -1).reshape(-1, 3)]))
        self.P.append(na_scene(X, G, H).reshape(-1, 3)); self.C.append(np.broadcast_to(C, (n, m, 4)).reshape(-1, 4)); self.n += n * m

    def wstega(self, k, P, szer, C, nad=.35, krok=2):
        n = _normalne2(P); e = np.array([-.5, 0, .5]) * szer; X, G = P[:, 0, None] + n[:, 0, None] * e, P[:, 1, None] + n[:, 1, None] * e
        self.siatka(X, G, k.wysokosc(X, G, krok) + nad, C)

    def wstaw(self, nazwa, kol):
        import baza, bpy
        if not self.n: return
        P, F, (C,) = _utnij(np.concatenate(self.P), np.concatenate(self.F), [np.concatenate(self.C)])
        if len(F): kol.objects.link(bpy.data.objects.new(nazwa, baza.siatka(nazwa, P, F.ravel(), [('Color', 'FLOAT_COLOR', C)], material_barwny(), plaskie=True)))


def _wodospad(x, g, dno, st, szer, los):
    """Wodospad z osobnych strug: przy progu zbiegają się w jedną, niżej rozchodzą, gubią i zaczynają od nowa na półkach. Pod nimi
    mokra, ciemna skała, przed nimi rzadka zasłona wody. → [(X, G, H, m1, mokra)], m1 = (w poprzek −1…1, droga [m], siła + 2 · numer)."""
    s = np.r_[0, np.cumsum(np.sqrt(np.diff(x) ** 2 + np.diff(g) ** 2 + np.diff(dno) ** 2))]; q = np.arange(0, s[-1], 7.0); x, g, dno, sx, sg = (np.interp(q, s, a) for a in (x, g, dno, st[:, 0], st[:, 1])); u = q / max(q[-1], 1)
    bok = np.stack([-sg, sx], 1); W = szer * (.38 + .62 * gladko(0, .45, u)); wyn = []; nr = int(los.integers(0, 500))

    def pas(srodek, polowa, przod, sila, mokra=False):
        nonlocal nr
        e = np.array([-1, 0, 1.0]); o = srodek[:, None] + polowa[:, None] * e; p = przod + 1.5 * (1 - e ** 2); nr += 1
        wyn.append((x[:, None] + bok[:, :1] * o + sx[:, None] * p, g[:, None] + bok[:, 1:] * o + sg[:, None] * p, np.repeat(dno[:, None], 3, 1), np.stack(np.broadcast_arrays(e[None], q[:, None], np.clip(sila * np.ones(len(q)), 0, 1)[:, None] + 2.0 * nr), -1), mokra))
    pas(W * .15 * szum(q / 160, q * 0 + .5, 70), W * 1.75, .8, gladko(0, .06, u) * .9, True)
    pas(W * .1 * szum(q / 190, q * 0 + .5, 71), W * .80, 3.0, .34 * gladko(.02, .3, u) + .08)
    for i in range(7):
        a = i * 13.7; sr = (i - 3) / 3 * .62 * gladko(-.05, .5, u) + .30 * szum(q / 120 + a, q * 0 + .5, 72) * gladko(0, .15, u) + .12 * szum(q / 34 + a, q * 0 + .5, 73)
        zywa = 1.0 if i == 3 else gladko(-.18, .22, szum(q / 210 + a, q * 0 + .5, 74) + .12) * gladko(.02, .12, u); pas(sr * W, W * (.11 + .10 * u) * (1.5 if i == 3 else 1) * (1 + .5 * szum(q / 60 + a, q * 0 + .5, 75)), 5.0 + 1.3 * (i % 3), .95 * zywa)
    return wyn


def _wstaw_potoki(k, oko, kol):
    import baza, bpy
    P_, F_, A_, n = [], [], [], 0; mgly = []; spad = {False: [], True: []}; los = np.random.default_rng(k.o['ziarno'] + 77)
    for p in k.potoki:
        x, g, sz, dno = p.T; s = np.r_[0, np.cumsum(np.hypot(np.diff(x), np.diff(g)))]; nr = _normalne2(p); sp = np.gradient(dno, np.maximum(s, np.arange(len(s)) * 1e-3)); sp = np.maximum(0, -sp); sp = rozmyj(sp[None], 1)[0]
        st = np.stack([nr[:, 1], -nr[:, 0]], 1)
        pro = gladko(.9, 1.8, sp); sz = np.maximum(sz * (1 + .9 * pro), 1.1 * oko.piksel * oko.odl(na_scene(x, g, dno)) * (pro > .3)); wys = 4.5 * pro; los_ = szum(s / 30, s * 0 + .5, 88)[:, None]
        lacha = ((1 - gladko(.25, .6, sp)) * (oko.piksel * oko.odl(na_scene(x, g, dno)) < 3))[:, None]; e0 = np.array([-1.4, -1.0, -.5, 0, .5, 1.0, 1.4]); e = np.broadcast_to(np.array([-1, -1, -.5, 0, .5, 1, 1.0]), (len(x), 7)).copy()
        for q, zn in ((0, -1), (6, 1)): e[:, q] = zn * (1 + lacha[:, 0] * (.75 + .9 * np.maximum(0, zn * los_[:, 0])))      # żwir przy brzegu, szerszy raz z jednej, raz z drugiej strony
        X = x[:, None] + nr[:, :1] * e * sz[:, None] * .5 + st[:, :1] * wys[:, None]; G = g[:, None] + nr[:, 1:] * e * sz[:, None] * .5 + st[:, 1:] * wys[:, None]
        kaf = k._kroki[np.clip(G // KAFEL, 0, k._kroki.shape[0] - 1).astype(int), np.clip((X - k.o['x0']) // KAFEL, 0, k._kroki.shape[1] - 1).astype(int)]; H = k._na_siatce(X, G) + .35 + .02 * kaf
        blisko = kaf.max(1) <= 8; H = np.where(blisko[:, None] & (np.abs(e) <= 1), dno[:, None] - .25, H); H = np.where(pro[:, None] > .2, np.maximum(H, dno[:, None] + .5), H)
        i = np.nonzero(pro > .35)[0]
        for c in np.split(i, np.nonzero(np.diff(i) > 4)[0] + 1):         # każdy spadek ponad 60 m to osobny wodospad
            if len(c) < 4 or dno[c[0]] - dno[c[-1]] < 60: continue
            c = np.arange(max(0, c[0] - 1), min(len(x), c[-1] + 2)); spadek = dno[c[0]] - dno[c[-1]]; szr = max(float(np.median(p[c, 2])) * (1.1 + .9 * min(1, spadek / 600)), 1.6 * oko.piksel * float(oko.odl(na_scene(x[c], g[c], dno[c])).min())); wysc = np.maximum(H[c].max(1), dno[c])
            for a_ in _wodospad(x[c], g[c], wysc, st[c], szr, los): spad[a_[4]].append(a_)
        bial = np.clip(gladko(.03, .30, sp) * .75, 0, 1) * (1 - .8 * pro); m = len(x); v = np.arange(m * 7).reshape(m, 7) + n; a, b, c, d = v[:-1, :-1], v[1:, :-1], v[1:, 1:], v[:-1, 1:]
        P_.append(na_scene(X, G, H).reshape(-1, 3)); F_.append(np.concatenate([np.stack([a, b, c], -1).reshape(-1, 3), np.stack([a, c, d], -1).reshape(-1, 3)])); A_.append(np.stack(np.broadcast_arrays(e0[None], s[:, None], bial[:, None]), -1).reshape(-1, 3)); n += m * 7
        i = np.nonzero(pro > .5)[0]
        if len(i) and dno[i[0]] - dno[i[-1]] > 120 and any(np.hypot(p[:, 0] - q[0], p[:, 1] - q[1]).min() < 60 for q in k.progi): j = i[np.argmin(np.abs(dno[i] - 90))]; mgly.append((x[j], g[j], dno[j], dno[i[0]] - dno[j]))

    def wloz(nazwa, P, F, A, mat):
        P, F, (A,) = _utnij(P, F, [A])
        if len(F): kol.objects.link(bpy.data.objects.new(nazwa, baza.siatka(nazwa, P, F.ravel(), [('m1', 'FLOAT_VECTOR', A)], mat, plaskie=False)))
    if n: wloz('Potoki', np.concatenate(P_), np.concatenate(F_), np.concatenate(A_), material_potoku())
    for mokra, l in spad.items():
        if not l: continue
        P_, F_, A_, n = [], [], [], 0
        for X, G, H, a_, _ in l:
            v = np.arange(X.size).reshape(X.shape) + n; F_.append(np.concatenate([np.stack([v[:-1, :-1], v[1:, :-1], v[1:, 1:]], -1).reshape(-1, 3), np.stack([v[:-1, :-1], v[1:, 1:], v[:-1, 1:]], -1).reshape(-1, 3)])); P_.append(na_scene(X, G, H).reshape(-1, 3)); A_.append(a_.reshape(-1, 3)); n += X.size
        wloz('Wodospad · mokra skała' if mokra else 'Wodospad', np.concatenate(P_), np.concatenate(F_), np.concatenate(A_), material_wodospadu(mokra))
    return [q for q in mgly if not _za_krawedzia(na_scene(*q[:3]), 220.0)]


def _wstaw_parki(k, zb, kol, los):
    """Alejki, szpalery, polany kwiatowe i pawilony każdego parku."""
    w = _Wstegi(); zwir, plyta, kwiat = (.40, .36, .29, 1), (.42, .41, .39, 1), ((.42, .10, .12), (.48, .34, .08), (.30, .14, .42), (.50, .46, .42)); paw = []
    for p in k.parki:
        a = math.radians(p['kat']); R = lambda u, v: np.stack([p['x'] + np.asarray(u) * math.cos(a) - np.asarray(v) * math.sin(a), p['g'] + np.asarray(u) * math.sin(a) + np.asarray(v) * math.cos(a)], -1); A, B = p['dl'] / 2, p['szer'] / 2
        t = np.linspace(0, 2 * np.pi, 260); sie = [(R(A * .84 * np.sign(np.cos(t)) * np.abs(np.cos(t)) ** .72, B * .84 * np.sign(np.sin(t)) * np.abs(np.sin(t)) ** .72), 9, zwir, 1)]
        for i, (u0, v0, u1, v1, q, dr) in enumerate(((-A * .97, -B * .1, A * .97, B * .12, 14, 1), (-A * .25, -B * .97, -A * .1, B * .97, 14, 1), (-A * .8, B * .7, A * .2, -B * .84, 5, 0), (A * .83, B * .5, -A * .1, -B * .2, 5, 0), (-A * .83, -B * .5, A * .4, B * .83, 5, 0))):
            s = np.linspace(0, 1, 90); wy = (0 if dr else .10) * min(A, B) * np.sin(s * 9 + i * 2); sie.append((R(u0 + (u1 - u0) * s + wy, v0 + (v1 - v0) * s + wy), q, plyta if dr else zwir, dr))
        for P, sz, bar, dr in sie:
            P = krzywa(P, 4); sucho = k.czytaj('T', P[:, 0], P[:, 1]) < -6
            for c in np.split(np.arange(len(P)), np.nonzero(np.diff(sucho.astype(int)))[0] + 1):
                if len(c) > 3 and sucho[c[0]]: w.wstega(k, P[c], sz, bar)
            if dr:                                                       # szpaler po obu stronach głównych alei
                n = _normalne2(P); i = np.arange(2, len(P) - 2, 3); i = i[sucho[i]]
                for st in (-1, 1):
                    Q = P[i, :2] + n[i] * st * (sz / 2 + 4.5) + los.normal(0, .35, (len(i), 2)); h = k.wysokosc(Q[:, 0], Q[:, 1], 2); gt = ('topola', 1) if sz > 10 else ('buk', 2)
                    zb.dodaj(('drzewo', *gt, 0), na_scene(Q[:, 0], Q[:, 1], h - .2), los.uniform(0, 6.28, len(i)), los.uniform(.92, 1.08, len(i)) * .95, np.stack([los.random(len(i)), np.zeros(len(i)), np.zeros(len(i))], 1)); zb.drzew += len(i)
        for _ in range(int(p['dl'] * p['szer'] / 16000)):                 # gaje i rabaty
            u, v = los.uniform(-.8, .8, 2) * (A, B); c = R(u, v)
            if k.czytaj('T', *c) > -40: continue
            if los.random() < .62:
                n = int(los.integers(8, 30)); Q = c + los.normal(0, 20, (n, 2)); h = k.wysokosc(Q[:, 0], Q[:, 1], 2); gt = ('dab', 'buk', 'brzoza', 'sosna')[los.integers(0, 4)]; m = k.czytaj('T', Q[:, 0], Q[:, 1]) < -5
                zb.dodaj(('drzewo', gt, int(los.integers(1, 4)), 0), na_scene(Q[:, 0], Q[:, 1], h - .2)[m], los.uniform(0, 6.28, n)[m], los.uniform(.8, 1.35, n)[m], np.stack([los.random(n), np.zeros(n), np.zeros(n)], 1)[m]); zb.drzew += int(m.sum())
            else:
                f = np.linspace(0, 2 * np.pi, 25); r = np.array([0, .5, 1])[None] * los.uniform(9, 22) * (1 + .2 * np.sin(3 * f + u))[:, None]; X, G = c[0] + r * np.cos(f)[:, None] * 1.5, c[1] + r * np.sin(f)[:, None]
                w.siatka(X, G, k.wysokosc(X, G, 2) + .5, (*kwiat[los.integers(0, 4)], 1))
        for u, v in ((-.55, .52), (.62, -.55), (-.5, -.6)):
            c = R(u * A, v * B)
            if k.czytaj('T', *c) < -70: paw.append((c, a + los.integers(0, 4) * np.pi / 2))
    w.wstaw('Parki · alejki', kol)
    if paw:
        def f():
            r = np.zeros((len(paw), 16), np.float32); c = np.array([q[0] for q in paw]); a = np.array([q[1] for q in paw]); r[:, :3] = na_scene(c[:, 0], c[:, 1], k.wysokosc(c[:, 0], c[:, 1], 4) - .5); r[:, 4], r[:, 5], r[:, 10] = np.cos(a), np.sin(a), 1; r[:, 3], r[:, 7], r[:, 11] = .42, .42, .42; return {f'Pawilon-{i}': r[i::3] for i in range(3) if len(r[i::3])}
        MIASTO.dodatki.append(f)


def _wstaw_bulwary(k, zb, kol, los):
    """Bulwar po miejskiej stronie jeziora: mur nabrzeża, promenada na dwóch poziomach, ciepła listwa świateł, szpaler."""
    w = _Wstegi(); d = k.o['krok']; kamien, plyta, dol = (.34, .32, .29, 1), (.45, .43, .39, 1), (.38, .36, .33, 1)
    for b in k.bulwary:
        j = k.o['jeziora'][b['j']]; x = np.arange(b['x0'], b['x1'], 24.0); g = np.arange(max(d, j['g'] - 2.2 * j['b']), j['g'] + 2.2 * j['b'], 6.0) if b['strona'] < 0 else np.arange(j['g'] + 2.2 * j['b'], j['g'] - 2.2 * j['b'], -6.0)
        T = k.czytaj('T', np.repeat(x, len(g)), np.tile(g, len(x))).reshape(len(x), -1) > 4; ma = T.any(1); br = g[T.argmax(1)]; x, br = x[ma], br[ma]
        if len(x) < 8: continue
        br = rozmyj(np.minimum.reduce([np.roll(br, i) for i in (-1, 0, 1)])[None], 3)[0]; P = krzywa(np.stack([x, br], 1), 6); n = _normalne2(P) * -b['strona']; n = n * np.sign((n[:, 1] * -b['strona']).mean() or 1)
        L = j['poziom']; prof = ((10, L - 5, kamien), (10, L + 1.6, kamien), (9, L + 1.7, dol), (0, L + 1.7, dol), (-.2, L + 5.2, kamien), (-1, L + 5.3, plyta), (-23, L + 5.4, plyta), (-24, L + 4.0, kamien), (-46, L + 1.0, kamien))
        for (o0, h0, _), (o1, h1, c) in zip(prof, prof[1:]):
            e = np.array([o0, o1], float); X, G = P[:, 0, None] + n[:, 0, None] * e, P[:, 1, None] + n[:, 1, None] * e; w.siatka(X, G, np.broadcast_to(np.array([h0, h1], float), X.shape), c)
        for o0, h0, moc in ((.15, L + 4.7, 2.2), (9.6, L + 1.95, 1.7), (-23.4, L + 5.75, 1.6)):
            e = np.array([o0 - .22, o0 + .22]); X, G = P[:, 0, None] + n[:, 0, None] * e, P[:, 1, None] + n[:, 1, None] * e; w.siatka(X, G, np.full(X.shape, h0), (1.0, .56, .22, moc))
        for o0, co, gt in ((-19, 2, ('buk', 2)), (-31, 3, ('dab', 2)), (-40, 3, ('buk', 1))):
            i = np.arange(1, len(P) - 1, co); Q = P[i, :2] + n[i] * o0 + los.normal(0, .5, (len(i), 2)); sucho = k.czytaj('T', Q[:, 0], Q[:, 1]) < 0; i, Q = i[sucho], Q[sucho]; h = np.full(len(i), L + 5.3) if o0 > -24 else np.full(len(i), L + 2.6); zb.dodaj(('drzewo', *gt, 0), na_scene(Q[:, 0], Q[:, 1], h), los.uniform(0, 6.28, len(i)), los.uniform(.8, 1.1, len(i)), np.stack([los.random(len(i)), np.zeros(len(i)), np.zeros(len(i))], 1)); zb.drzew += len(i)
    w.wstaw('Bulwary', kol)


def _zachodza(a, b):
    """Dwa prostokąty w rzucie (środek, osie jednostkowe, połowy) mają część wspólną (rozdzielająca oś)."""
    d = b[0] - a[0]
    for os_ in (*a[1], *b[1]):
        if abs(d @ os_) > sum(q[2][i] * abs(q[1][i] @ os_) for q in (a, b) for i in (0, 1)): return False
    return True


def _domy_na_tarasach(k, prog=5.0):
    """Zabudowa półek: pierzeje wzdłuż poziomic. Dom staje tylko tam, gdzie grunt pod nim różni się o mniej niż `prog` metrów, na
    cokole od najniższego punktu gruntu (`k._cokoly`), i nie nachodzi na sąsiada."""
    if getattr(k, '_domy', None) is not None: return k._domy
    k._domy, k._cokoly = {}, []
    if not k.o['tarasy']: return {}
    import baza
    los = np.random.default_rng(k.o['ziarno'] + 8); d = k.o['krok']; gl = rozmyj(k.map['H'].astype(float), 7); gg, gx = np.gradient(gl, d); w = {}; siatka = {}; pm = baza.modele(); wym = []
    for u in range(6): V = pm.tab(pm.o['modele'][f'Pierzeja-{u}']['poz'], 3); wym.append((*V.min(0)[:2], *V.max(0)[:2]))
    wym = np.array(wym, float)
    for q in k.o['tarasy']:
        x, g = np.meshgrid(np.arange(q['x0'], q['x1'], 24.0), np.arange(200, k.o['gl'] - 200, 16.0)); x, g = x.ravel() + los.uniform(-11, 11, x.size), g.ravel() + los.uniform(-7, 7, x.size)
        m = (k.czytaj('tar', x, g) > .7) & (k.czytaj('T', x, g) < -90); x, g = x[m], g[m]
        i, j = np.clip(((x - k.o['x0']) / d).astype(int), 0, gl.shape[1] - 1), np.clip((g / d).astype(int), 0, gl.shape[0] - 1); dx, dy = gx[j, i], -gg[j, i]; n = np.maximum(1e-6, np.hypot(dx, dy)); X = np.stack([-dy / n, dx / n], 1); Y = np.stack([-X[:, 1], X[:, 0]], 1)
        v = los.integers(0, 6, len(x)); sk = np.stack([los.uniform(.55, .85, len(x)), los.uniform(.45, .62, len(x))], 1); wys = los.uniform(.22, .46, len(x)); P = na_scene(x, g, 0.0)
        lo, hi = wym[v, :2] * sk - 2.5, wym[v, 2:] * sk + 2.5; u_, v_ = (e.ravel() for e in np.meshgrid(np.linspace(0, 1, 6), np.linspace(0, 1, 4)))
        N = P[:, None, :2] + (lo[:, :1] + (hi - lo)[:, :1] * u_)[..., None] * X[:, None] + (lo[:, 1:] + (hi - lo)[:, 1:] * v_)[..., None] * Y[:, None]
        nx, ng, _ = ze_sceny(np.concatenate([N, np.zeros((*N.shape[:2], 1))], -1)); H = k.wysokosc(nx, ng, 2); mn, mx = H.min(1), H.max(1); dobre = (mx - mn < prog) & (k.czytaj('T', nx.ravel(), ng.ravel()).reshape(nx.shape).max(1) < -40) & ~_za_krawedzia(np.concatenate([N, np.zeros((*N.shape[:2], 1))], -1), 3.0).any(1)
        kol = np.nonzero(dobre)[0]; kol = kol[np.argsort((mx - mn)[kol] + los.uniform(0, 3, len(kol)))]
        for a in kol:                                                    # najpierw najrówniejsze działki; odstęp między cokołami 7 m
            sr = P[a, :2] + X[a] * (lo[a, 0] + hi[a, 0]) / 2 + Y[a] * (lo[a, 1] + hi[a, 1]) / 2; pr = (sr, (X[a], Y[a]), ((hi[a] - lo[a]) / 2 + 3.5)); kl = (int(sr[0] // 110), int(sr[1] // 110))
            if any(_zachodza(pr, b) for ii in (-1, 0, 1) for jj in (-1, 0, 1) for b in siatka.get((kl[0] + ii, kl[1] + jj), ())): continue
            siatka.setdefault(kl, []).append(pr); r = np.zeros(16, np.float32); gora = mx[a] + .3; r[:3] = P[a, 0], P[a, 1], POZIOM + gora; r[4:6], r[10] = X[a], 1; r[3], r[7], r[11] = wys[a], sk[a, 0], sk[a, 1]; w.setdefault(f'Pierzeja-{v[a]}', []).append(r)
            k._cokoly.append((N[a][[0, 5, 23, 18]], POZIOM + mn[a] - 2.5, POZIOM + gora))
    k._domy = {n: np.array(r, np.float32) for n, r in w.items()}; return k._domy


def _wstaw_cokoly(k, kol):
    """Kamienne cokoły domów na tarasach: ściana do gruntu, jasny taras z gzymsem."""
    _domy_na_tarasach(k); w = _Wstegi()
    if not k._cokoly: return
    R = np.array([q[0] for q in k._cokoly]); z0, z1 = (np.array([q[i] for q in k._cokoly]) for i in (1, 2)); sr = R.mean(1, keepdims=True); n = len(R)
    ks = [(R, z0, z1 - .9, (.27, .245, .205, 1)), (sr + (R - sr) * 1.0 + (R - sr) / np.linalg.norm(R - sr, axis=2, keepdims=True) * .9, z1 - .9, z1, (.30, .285, .25, 1))]
    for C, a, b, kolor in ks:
        V = np.concatenate([np.dstack([C, np.repeat(a[:, None], 4, 1)]), np.dstack([C, np.repeat(b[:, None], 4, 1)])], 1); f = np.array([t_ for i in range(4) for j in [(i + 1) % 4] for t_ in ((i, j, 4 + j), (i, 4 + j, 4 + i))] + [(4, 5, 6), (4, 6, 7), (0, 2, 1), (0, 3, 2)])
        w.P.append(V.reshape(-1, 3)); w.F.append((f[None] + np.arange(n)[:, None, None] * 8).reshape(-1, 3) + w.n); w.C.append(np.broadcast_to(kolor, (n * 8, 4))); w.n += n * 8
    w.wstaw('Tarasy · cokoły', kol)


# ═══ Pasaż techniczny na ścianie: galeria tam, gdzie wchodzi w zbocze ════════════════════════════════════════════════
_PASAZ = np.array([(-226, 0, -12), (-160, .42, 0), (-146, .68, 0), (-138, 1, -29), (-123, 1, -12), (-101, 1, 16), (-69, 1, 21), (45, 1, 21), (58, 1, 26), (80, 1, 26), (101, 1, 6), (155, .24, 0), (167, .235, 0), (239, 0, -12)], float)      # nawierzchnia21.js


def _pasaz(s, dt, q, dz):
    """Punkty przekroju dolnego pasażu (`pasmo21`, nr 0) w drodze s po ringu → (g, wysokość nad płaską częścią)."""
    a = 2 * np.pi * s / (OBWOD / round(OBWOD / 36864)); t, h, w = 11023 + 284 * np.sin(a * 2) + 99 * np.cos(a * 5 + .82), 383 + 52 * np.sin(a * 4 + .16) + 22 * np.cos(a * 7), .68 + .092 * np.sin(a * 4)
    f = zgiecie(s); return przekroj(f[:, None], t[:, None] + dt * w[:, None], (q * h[:, None] + dz + 11) * np.clip((f - .095) * 3.2, 0, 1)[:, None] - 11)


def _wstaw_galerie(k, kol):
    """Galeria ochronna z portalami na każdym odcinku, na którym zbocze przykrywa pasaż tylko częściowo."""
    if not k.o['gory']: return
    x = np.arange(k.o['x0'] + 200, k.o['x1'] - 200, 40.0); s = k.s0 + x; g, h = _pasaz(s, *_PASAZ[1:-1].T); H = k.czytaj('H', np.repeat(x, g.shape[1]), np.clip(g, 1, k.o['gl'] - 1).ravel()).reshape(g.shape); kryte = ((H > h + 4) & np.isfinite(h)).mean(1); f = zgiecie(s)
    i = np.nonzero((kryte > .02) & (kryte < .98) & (f > .25))[0]
    if not len(i): return
    odc = [(x[c[0]], x[c[-1]]) for c in np.split(i, np.nonzero(np.diff(i) > 700 / 40)[0] + 1)]; w = _Wstegi(); beton, zebro, jasny = (.36, .345, .315, 1), (.47, .455, .42, 1), (1.0, .60, .27, 1.55)
    zewn = np.array([(-262, 0, -14), (-214, .40, 12), (-188, .80, 14), (-170, 1, 18), (-138, 1, 58), (-90, 1, 78), (-20, 1, 86), (60, 1, 82), (112, 1, 58), (150, .80, 30), (196, .36, 26), (276, 0, -14)], float); wn = np.array([(-232, 0, -13), (-176, .42, 4), (-158, .70, 6), (-150, 1, -4), (-126, 1, 30), (-84, 1, 46), (-20, 1, 50), (56, 1, 48), (92, 1, 36), (122, .78, 14), (172, .27, 8), (246, 0, -13)], float)

    def plaszcz(xs, a, kolor):                                       # wstęga między przekrojami a[i] w miejscach xs[i]
        G, Z = zip(*(_pasaz(np.array([k.s0 + u]), *p.T) for u, p in zip(xs, a))); w.siatka(np.repeat(np.array(xs)[:, None], len(a[0]), 1), np.concatenate(G), np.concatenate(Z), kolor)
    for a, b in odc:
        a, b = a - 130, b + 130; xs = np.linspace(a, b, max(2, int((b - a) / 60) + 1)); plaszcz(xs, [zewn] * len(xs), beton); plaszcz(xs, [wn] * len(xs), (.20, .195, .185, 1)); wiekszy = zewn * (1.045, 1, 1) + (0, 0, 13)
        for u in np.arange(a, b + 1, max(90, (b - a) / max(1, round((b - a) / 120)))): plaszcz((u - 9, u - 9, u + 9, u + 9), [zewn, wiekszy, wiekszy, zewn], zebro)
        for u, zn in ((a, -1), (b, 1)):                                  # czoło portalu: gruby kołnierz i ciepła listwa wokół wlotu
            kol_ = zewn * (1.10, 1, 1) + (0, 0, 30); plaszcz((u - 34 * zn, u - 34 * zn, u + 22 * zn, u + 22 * zn, u + 14 * zn, u - 30 * zn), [zewn, kol_, kol_, wn + (zewn - wn) * .30, wn, wn], zebro)
            li = wn + (zewn - wn) * .30; plaszcz((u + 23 * zn, u + 23 * zn), [li, wn + (zewn - wn) * .52], jasny)
    w.wstaw('Pasaż · galerie', kol); log('galerie pasażu:', [(int(a), int(b)) for a, b in odc])


_DACHY = {}
def _dach(nazwa):
    """Miejsca na drzewa na płaskich dachach modelu: (x, y, z) w układzie wzoru."""
    if nazwa in _DACHY: return _DACHY[nazwa]
    import baza
    from mathutils.bvhtree import BVHTree
    p = baza.modele(); m = p.o['modele'][nazwa]; V = p.tab(m['poz'], 3); F = p.tab(m['idx']).reshape(-1, 3); T = BVHTree.FromPolygons(V.tolist(), F.tolist()); lo, hi = V.min(0), V.max(0); w = []
    for x in np.arange(lo[0] + 4, hi[0] - 3, 8.5):
        for y in np.arange(lo[1] + 4, hi[1] - 3, 8.5):
            z = [T.ray_cast((x + a, y + b, hi[2] + 5), (0, 0, -1)) for a, b in ((0, 0), (3, 0), (-3, 0), (0, 3), (0, -3))]
            if all(q[0] is not None and q[1].z > .9 for q in z) and max(q[0].z for q in z) - min(q[0].z for q in z) < .8 and z[0][0].z > 12: w.append((x, y, z[0][0].z))
    _DACHY[nazwa] = np.array(w, float).reshape(-1, 3); return _DACHY[nazwa]


def _ogrody(k, zb, zasieg, udzial, los):
    def f(w):
        import baza
        if baza.S.krawedz: w = baza._uprzatnij_krawedz(dict(w))          # budowla, która zniknie na krawędzi, nie zostawia ogrodu w powietrzu
        for n in [q for q in w if q.startswith(('Wieza', 'Pierzeja'))]:
            r = w[n]; x, g, _ = ze_sceny(r[:, :3].astype(float)); E = np.where((x > k.o['x0']) & (x < k.o['x1']), k.czytaj('E', x, g), -1e4); r = r[(E > -zasieg) & (los.random(len(r)) < udzial)]; D = _dach(n)
            if not len(r) or not len(D): continue
            poz, _, sk, _ = baza._rozklad('budynek', r); X = r[:, 4:7] / np.linalg.norm(r[:, 4:7], axis=1, keepdims=True); Z = r[:, 8:11] / np.linalg.norm(r[:, 8:11], axis=1, keepdims=True); Y = np.cross(Z, X)
            Q = poz[:, None] + (D[None, :, :1] * sk[:, None, :1]) * X[:, None] + (D[None, :, 1:2] * sk[:, None, 1:2]) * Y[:, None] + (D[None, :, 2:] * sk[:, None, 2:]) * Z[:, None]; Q = Q.reshape(-1, 3); Q = Q[los.random(len(Q)) < .72]; m = len(Q)
            gt = np.array(['krzew', 'brzoza', 'buk', 'sosna'])[los.choice(4, m, p=(.5, .2, .2, .1))]
            for t in np.unique(gt): i = gt == t; zb.dodaj(('drzewo', str(t), 1 + len(n) % 2, 0), Q[i], los.uniform(0, 6.28, i.sum()), los.uniform(.55, .85, i.sum()) * (2.0 if t == 'krzew' else .8), np.stack([los.random(i.sum()), np.zeros(i.sum()), np.zeros(i.sum())], 1)); zb.drzew += int(i.sum())
    return f


# ═══ Mgła wodna pod wodospadem ════════════════════════════════════════════════════════════════════════════════════════
def _mgla_wodna(kol, mgly):
    """Obłok z miękkich łupin (przezroczystość z kąta patrzenia), bez objętości w Cycles."""
    import baza, bpy, materialy as M
    from wezly import W
    m, g = M.material('Przyroda · mgła wodna')
    if g is not None:
        lw = g.wezel('ShaderNodeLayerWeight'); lw.inputs[0].default_value = .5; srod = 1 - W(g, lw.outputs['Facing'], 'f'); p = g.swiat(); di, tr, mx = (g.wezel(n) for n in ('ShaderNodeBsdfDiffuse', 'ShaderNodeBsdfTransparent', 'ShaderNodeMixShader'))
        g.wloz(di.inputs[0], (.80, .84, .88)); g.wloz(mx.inputs[0], g.pow(srod, 2.2) * .30 * g.smooth(.30, .62, g.szum(p, 1 / 38, 4, .6))); l = m.node_tree.links.new; l(tr.outputs[0], mx.inputs[1]); l(di.outputs[0], mx.inputs[2]); l(mx.outputs[0], g.wezel('ShaderNodeOutputMaterial').inputs[0])
    los = np.random.default_rng(3); a, b = np.meshgrid(np.linspace(0, 2 * np.pi, 25), np.linspace(0, np.pi, 13)); K = np.stack([np.sin(b) * np.cos(a), np.sin(b) * np.sin(a), np.cos(b)], -1).reshape(-1, 3); v = np.arange(13 * 25).reshape(13, 25)
    F = np.concatenate([np.stack([v[:-1, :-1], v[1:, :-1], v[1:, 1:]], -1).reshape(-1, 3), np.stack([v[:-1, :-1], v[1:, 1:], v[:-1, 1:]], -1).reshape(-1, 3)]); P_, F_ = [], []
    for x, g_, h, spadek in mgly:
        R = min(85, spadek * .16); c = na_scene(x, g_ - R * .4, h + R * .15)
        for i in range(9): r = R * los.uniform(.45, 1); P_.append(K * (r * 1.25, r, r * .9) + c + los.normal(0, .42, 3) * (R, R, R * .5) + (0, 0, R * .3)); F_.append(F + i * len(K) + sum(map(len, P_[:-1 - i])))
    o = bpy.data.objects.new('Mgła wodna', baza.siatka('Mgła wodna', np.concatenate(P_), np.concatenate(F_).ravel(), (), m, plaskie=False)); kol.objects.link(o); o.visible_shadow = False


# ═══ Złożenie ═════════════════════════════════════════════════════════════════════════════════════════════════════════
_KONCEPCJA = {}


def _plik_koncepcji():
    a = dict(q.split('=', 1) for q in sys.argv[sys.argv.index('--') + 1:] if '=' in q) if '--' in sys.argv else {}
    return TU.parent / 'koncepcje' / a.get('koncepcja', 'brak') / 'koncepcja.py'


def _kadry_koncepcji():
    """Funkcje `kadr_<nazwa>()` z koncepcja.py renderowanej koncepcji."""
    p = _plik_koncepcji()
    if p not in _KONCEPCJA:
        _KONCEPCJA[p] = {}
        if p.exists() and 'def kadr_' in p.read_text(encoding='utf-8'):
            import importlib.util
            if str(p.parent) not in sys.path: sys.path.insert(0, str(p.parent))
            s = importlib.util.spec_from_file_location('kadry_koncepcji', p); m = importlib.util.module_from_spec(s)
            try: s.loader.exec_module(m)
            except AttributeError as e: raise RuntimeError(f'{p}: {e}') from e          # inaczej `getattr` w render.py połknąłby błąd
            _KONCEPCJA[p] = {n: f for n, f in vars(m).items() if n.startswith('kadr_') and callable(f)}
    return _KONCEPCJA[p]


def __getattr__(nazwa):
    """render.py szuka `kadr_<nazwa>()` w tym module, więc kadr z koncepcja.py projektanta znajduje się tędy, bez zmiany wspólnych plików."""
    if nazwa.startswith('kadr_'):
        f = _kadry_koncepcji().get(nazwa)
        if f: return f
        log(f'widoku „{nazwa[5:]}” nie ma w zestawie: dopisz `def {nazwa}():` w {_plik_koncepcji()} (wzór: PRZYRODA.md, „Kadry”)')
    raise AttributeError(f'module {__name__!r} has no attribute {nazwa!r}')


def __dir__(): return sorted({*globals(), *_kadry_koncepcji()})


def _kamera():
    """Kadr, który liczy właśnie render.py (od niego zależy szczegółowość); None w kontroli, która obrazu nie robi."""
    import baza
    g = sys.modules['__main__']
    if hasattr(g, 'znajdz_kadr') and hasattr(g, 'WIDOK'):
        k = g.znajdz_kadr(g.WIDOK); gotowy = globals().get('kadr_' + g.WIDOK)
        if gotowy and 'kadr_' + g.WIDOK in _kadry_koncepcji() and np.allclose(np.array(k['oko'], float), gotowy()['oko']): raise RuntimeError(f'Koncepcja ma własny kadr_{g.WIDOK}, ale tę nazwę zajmuje gotowy kadr z przyroda.py. Nazwij go inaczej.')
        return k
    return baza.widok(baza.S.zywe) if baza.S.zywe in baza.WIDOKI + tuple(baza.WIDOKI_DODATKOWE) else None


def postaw(self, baza, las=True, ogrody=.35, usun=True):
    """Buduje krajobraz w scenie bazy i usuwa spod niego miasto. Wołaj w `zbuduj` koncepcji (raz na miejsce)."""
    import bpy
    self.miejsce = baza.S.miejsce; self.policz(); kol = baza._kolekcja('Przyroda'); los = np.random.default_rng(self.o['ziarno'] + 1)
    self._opisz_kotly(); k = _kamera(); oko = _Oko(k) if k else None
    if usun: usun_zabudowe(self.maska)
    T, WODA = _siatki_terenu(self, oko)
    for S_ in (T, WODA):
        if S_ and _strona():
            atr = S_['A'] + ([S_['N']] if S_['N'] is not None else []); S_['P'], S_['F'], atr = _pod_poklad(self, *_utnij(S_['P'], S_['F'], atr)); S_['A'] = atr[:len(S_['A'])]
            if S_['N'] is not None: S_['N'] = atr[-1]
    log(f'teren {len(T["F"]) / 1e6:.2f} mln trójkątów' + (f', woda {len(WODA["F"]) / 1e6:.2f} mln' if WODA else ''))
    ha, gdzie = _dziury(self, T['P'], T['F']) if usun else (0.0, ''); log(f'miasto usunięte bez terenu: {ha:.2f} ha {gdzie}')
    if ha > 1: raise RuntimeError(f'Dziura w krajobrazie: {ha:.1f} ha po usuniętym mieście nie ma terenu ({gdzie})')
    me = baza.siatka('Teren', T['P'], T['F'].ravel(), [('m1', 'FLOAT_VECTOR', T['A'][0]), ('m2', 'FLOAT_VECTOR', T['A'][1]), ('m3', 'FLOAT_VECTOR', T['A'][2]), ('custom_normal', 'FLOAT_VECTOR', T['N'])], material_terenu(), plaskie=False)
    kol.objects.link(bpy.data.objects.new('Teren', me))
    sc = _sciana_przekroju(self) if _strona() and self.o['x0'] < 0 < self.o['x1'] else None
    if sc: kol.objects.link(bpy.data.objects.new('Przekrój gruntu', baza.siatka('Przekrój gruntu', sc[0], sc[1].ravel(), [('m1', 'FLOAT_VECTOR', sc[2])], material_przekroju())))
    if WODA and len(WODA['F']): kol.objects.link(bpy.data.objects.new('Woda', baza.siatka('Woda', WODA['P'], WODA['F'].ravel(), [('m1', 'FLOAT_VECTOR', WODA['A'][0])], material_wody(), plaskie=False)))
    if oko is None: return self                                          # kontrola: sam teren, bez kadru
    mgly = _wstaw_potoki(self, oko, kol); zb = _Las()
    _wstaw_parki(self, zb, kol, los); _wstaw_bulwary(self, zb, kol, los); MIASTO.dodatki.append(lambda: _domy_na_tarasach(self))
    if las and not os.environ.get('PRZYRODA_BEZ_LASU'): _sadz_las(self, oko, zb, los)
    MIASTO.po.append(lambda w: zb.poza_budynkami(w))
    if ogrody: MIASTO.po.append(_ogrody(self, zb, 1100, ogrody, los))
    _wstaw_cokoly(self, kol); _wstaw_galerie(self, kol)
    MIASTO.po.append(lambda w: (zb.wstaw(kol), log(f'drzew: ok. {zb.drzew}')))      # po miescie: razem z ogrodami na dachach
    if mgly: _mgla_wodna(kol, mgly)
    return self


Krajobraz.postaw = postaw


# ═══ Własne kadry (render.py: widok=dolina, z_kanalu, park, bulwar, tarasy) ═══════════════════════════════════════════
def kadr_dolina(miejsce='centrum', x=8600, g=3900, h=360, cel=(25500, 7600, 900), fov=46):
    """Niski lot nad rzeką: po lewej miasto, po prawej pasmo i ściana, w głębi planeta."""
    return dict(miejsce=miejsce, **trasa.z_punktu(na_scene(x, g, h), na_scene(*cel), fov, okret=trasa.rama(miejsce, trasa.OKRET_WYLOT)))


def kadr_z_kanalu(miejsce='centrum', x=-4200, z=650, cel=(3600, 7400, 1150), fov=50):
    """Oko 650 m nad osią kanału: taras, dolina i góry tak, jak widać je z mostka."""
    return dict(miejsce=miejsce, **trasa.z_punktu(trasa.punkt(x, 0, z), na_scene(*cel), fov, okret=trasa.rama(miejsce, trasa.OKRET_WYLOT)))


def kadr(oko, cel, fov=45, miejsce='centrum'):
    """Dowolny kadr w układzie krajobrazu: oko i cel jako (x, g, h). `widok=<nazwa>` woła stąd `kadr_<nazwa>()`."""
    return dict(miejsce=miejsce, **trasa.z_punktu(na_scene(*oko), na_scene(*cel), fov, okret=trasa.rama(miejsce, trasa.OKRET_WYLOT)))


def kadr_park(): return kadr((-4700, 1050, 300), (-3850, 2350, 20), 48)            # klin zieleni i park w próbie przyrody
def kadr_bulwar(): return kadr((-650, 3560, 62), (1700, 3150, 60), 50)             # jezioro i bulwar po miejskiej stronie
def kadr_tarasy(): return kadr((4300, 4100, 330), (7300, 6500, 330), 46)           # zabudowa na dolnych stokach
