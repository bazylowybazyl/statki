# STUDNIA „STRUNY”: powieki muszli rozchylone na poziomy miasta. Wielkie okno z przezroczystych tafli w ramie obu powiek, za nim
# owalne atrium: trzynaście tarasów z białymi balustradami, ogrody, elewacje w prawdziwej skali (piętro 3,5 m, okno 4,5 m), kładki
# z drzewami i windy. Światło pada z góry, z pokładu miasta. Forma z koncepcji „Struna”; osie jak w struna_muszla.py.
import math
import numpy as np
import warsztat as w
import siatki as R
from siatki import K, V3
from barwy import *
import zielen as Z
from struna_muszla import A, H, Z0, P, L, Y_LAM, POL_OKA, GORNA, DOLNA, DZIEN, CIEPLA, luk, powieka, granice

SZYBA = w.nowy_kolor('Struna • szyb windy', (.022, .040, .055))
ZIEL, TRAWA = w.foliage, w.lawn
TARAS, PIETRO = 119.0, 3.5                           # taras co 34 piętra
OTW = 24.0                                           # szyba leży tyle metrów za licem muszli


# ── Okno w powiekach ──
def brzegi(xs):
    """Górna i dolna krawędź oka, w metrach po szerokości muszli."""
    y, _ = granice(xs); p = powieka(xs); return y[4] - GORNA * p, y[4] + DOLNA * p


def _na_muszli(x, y, d):
    """Punkt strony planety: d metrów od muszli do środka tunelu (ujemne — za nią)."""
    q, no = luk(y); return np.stack([np.broadcast_to(x, np.shape(y)).astype(float), -(q[..., 0] + no[..., 0] * d), q[..., 1] + no[..., 1] * d], -1)


def rama_oka():
    """Dwie grube, białe powieki: od środka tunelu ceramika, w ościeżu wstęga światła, z tyłu gniazdo szyby."""
    xo = np.linspace(-POL_OKA - 30, POL_OKA + 30, 41); g, d = brzegi(xo)
    for yy, mm, s in ((g, DZIEN, 1), (d, CIEPLA, -1)):
        pr = np.stack([_na_muszli(xo, yy + s * a, h) for a, h in ((-3, 48), (0, 54), (3, 52), (4, 46), (4, 30), (2, 26), (2, -34))], 1)
        R.siec(pr, lambda i, j: K((PORC, PORC, GRA, mm, GRA, PORC)[j]), kat=30, odwroc=s < 0)
        R.siec(pr[:, 2:7], lambda i, j: K((GRA, mm, GRA, PORC)[j]), kat=30, odwroc=s > 0)      # wstęga, jej rowek i gniazdo szyby także od tyłu: z toru widać je w szparze nad brzegiem powieki


def okno():
    """Szklana ściana oka ma dwa stopnie: pionowe pasma tafli i cienka biała półka na wysokości oka kamery (nad osią 575 m), więc
    z toru widać ją tylko jako linię. W taflach leżących w linii muszli, oglądanych pod kątem kilku stopni, odbijałyby się same
    wstęgi; przez pionowe widać miasto."""
    xs = np.concatenate([[-POL_OKA + 24], np.linspace(-POL_OKA + 110, POL_OKA - 110, 13), [POL_OKA - 24]]); g, d = brzegi(xs); g, d = g + 6, d - 6
    yk = np.linspace(g[7], d[7], 200); zk = luk(yk)[0][:, 1]; T = np.concatenate([[0], np.interp([-575.0], -zk, np.linspace(0, 1, 200)), [1]])
    pu = lambda x, y, dy=0.0, dz=0.0: np.stack([x, -(luk(y)[0][:, 0] + dy), luk(y)[0][:, 1] + dz], 1); m = len(T)
    Y = [g + (d - g) * t for t in T]
    for j in range(m - 1):
        q0, q1 = pu(xs, Y[j]), pu(xs, Y[j + 1]); dol, gora = q1.copy(), q1.copy(); gora[:, 2] = q0[:, 2]; dol[:, 2] += 2                # pionowe pasmo w linii dolnego brzegu stopnia
        for i in range(len(xs) - 1):
            p = [dol[i], dol[i + 1], gora[i + 1], gora[i]]
            if max(p[3][2] - p[0][2], p[2][2] - p[1][2]) > 5: R.tafla(p, w.szyba_b, V3(0, 1, 0))
        # półka: spód i nosek w linii muszli; nad wysokim pasmem niesie rząd słupków
        c0 = q0 + V3(0, 0, -1.5); c1 = gora + V3(0, -5, -1.5)
        R.siec(np.stack([c1, c0, c0 + V3(0, 3, 1), c0 + V3(0, 3, 3.6), c0 + V3(0, 0, 4.4), c1 + V3(0, 0, 4.4)], 1), lambda i, k: K((PORC, PORC, MOS if j % 2 else PORC, PORC, PORC)[k], .92 if k == 0 else 1.0), kat=20, odwroc=True)
        for i in range(1, len(xs) - 1, 2):
            if gora[i][2] - dol[i][2] > 40: R.rura([dol[i] + V3(0, 3, -4), gora[i] + V3(0, 3, 0)], 2.0, PORC, 4, (False, False), 20)


# ── Atrium ──
N = 26
A0, B0, YC = 940.0, 645.0, -2225.0
FI = np.linspace(math.radians(180 - 50), math.radians(360 + 50), N + 1)


def _obw(a, b, z):
    """Obrys tarasu na wysokości z: owal przycięty do segmentu, do ściany od planety i do zewnętrznej strony muszli."""
    q = max(0.0, min(1.0, (z - 12 - Z0) / H)); ys = A * (1 - q ** P) ** (1 / P) if z > Z0 else A
    return np.stack([np.clip(a * np.cos(FI), -944, 944), np.clip(YC + b * np.sin(FI), -2893.0, -min(ys + 60, 2850.0) if z < 812 else 0.0)], 1)


def _z3(p, h): return np.concatenate([p, np.full((len(p), 1), float(h))], 1)


def _elewacja(p, z0, z1, nr):
    """Ściana mieszkań między tarasami: szkło w siatce 4,5 × 3,5 m (materiał fasady), co dziesięć pięter gzyms, między polami filary."""
    R.siec(np.stack([_z3(p, z0), _z3(p, z1)], 1), K(w.glazing), kat=1, odwroc=True)
    n = np.stack([-(np.roll(p, -1, 0) - np.roll(p, 1, 0))[:, 1], (np.roll(p, -1, 0) - np.roll(p, 1, 0))[:, 0]], 1); n[0] = n[1]; n[-1] = n[-2]; n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-6)
    s = np.array((0.0, YC)) - p; n *= np.where((n * s).sum(1, keepdims=True) < 0, -1, 1)                                         # ku środkowi atrium
    d = np.diff(p, axis=0); tyl = np.nonzero(d[:, 0] < -.1 * np.linalg.norm(d, axis=1))[0]      # ściana, która zawija się ku torowi: przez okno widać ją od zewnątrz
    for g in np.split(tyl, np.nonzero(np.diff(tyl) > 1)[0] + 1) if len(tyl) else (): q = p[g[0]:g[-1] + 2]; R.siec(np.stack([_z3(q, z0), _z3(q, z1)], 1), K(w.glazing), kat=1); [R.siec(np.stack([_z3(q + n[g[0]:g[-1] + 2] * 6, h - 3.0), _z3(q + n[g[0]:g[-1] + 2] * 6, h + 3.4)], 1), K(KOSC), kat=1) for h in np.arange(z0 + 10 * PIETRO, z1 - 6, 10 * PIETRO)]
    for h in np.arange(z0 + 10 * PIETRO, z1 - 6, 10 * PIETRO): R.siec(np.stack([_z3(p, h - 3.0), _z3(p + n * 6, h - 3.0), _z3(p + n * 6, h + 3.4), _z3(p, h + 3.4)], 1), lambda i, j: K((KOSC, KOSC, w.slab)[j], (.45, 1.0, 1.0)[j]), kat=30, odwroc=True)
    for i in range(1 + nr % 2, len(p) - 1, 2):
        if abs(p[i][0]) > 930: continue                                      # przy samym styku przęseł nic nie wystaje
        t = np.array((n[i][1], -n[i][0])); q = [p[i] - t * 6, p[i] - t * 6 + n[i] * 7, p[i] + t * 6 + n[i] * 7, p[i] + t * 6]; R.siec(np.stack([_z3(np.array(q), z0), _z3(np.array(q), z1)], 1), K(KOSC, .9), kat=20, odwroc=True)


def _drzewo(x, y, z, r, los):
    b = los.uniform(.8, 1.25); Z.drzewa(x, y, z, r, r * 2.3, 'taras')
    with Z.bryly(): R.toczenie((x, y, z), (0, 0, 1), [(0, r * .22, ZIEL), (r * .5, r * .95, ZIEL), (r * 1.25, r * .8, TRAWA), (r * 1.95, 0, TRAWA)], K(ZIEL, b), 5)


def atrium():
    los = np.random.default_rng(4); poz = np.arange(-215.0, 1400.0, TARAS)
    for i, z in enumerate(poz):
        ogr = i % 3 == 1; cof = 70 + 26 * ogr; zw = max(0, 4 - i); a, b = A0 - zw * 36, B0 - zw * 26; p0, p1 = _obw(a, b, z), _obw(a + cof, b + cof, z); k = lambda t: p0 + (p1 - p0) * t
        # taras: spód, wstęga światła pod krawędzią, biała balustrada z mosiężnym pochwytem, posadzka
        R.siec(np.stack([_z3(p1, z), _z3(k(.14), z), _z3(k(.02), z + 4), _z3(p0, z + 5), _z3(p0, z + 16.5), _z3(k(.04), z + 16.5), _z3(k(.05), z + 13), _z3(p1, z + 13)], 1), lambda q, j: K((KOSC, CIEPLA, PORC, PORC, MOS, PORC, w.slab)[j]), kat=26, odwroc=True)
        _elewacja(p1, z + 13, z + TARAS, i)
        if ogr:                                                              # ogrody na szerszych tarasach: trawa, żywopłot, szpaler
            R.siec(np.stack([_z3(k(.10), z + 14), _z3(k(.60), z + 14)], 1), K(TRAWA), kat=60, odwroc=True)
            R.siec(np.stack([_z3(k(.10), z + 14), _z3(k(.11), z + 18), _z3(k(.16), z + 18.5), _z3(k(.18), z + 14)], 1), K(ZIEL), kat=60, odwroc=True)
        for q in np.arange(1.2, N - 1, .9 if ogr else 2.9) if z < 900 else ():
            j = int(q); f = q - j; c = (k(.16 + .4 * los.random() if ogr else .16)); x, y = c[j] * (1 - f) + c[j + 1] * f
            if abs(x) < 915: _drzewo(x, y, z + 13, los.uniform(7, 12) if ogr else los.uniform(5, 7), los)
    for j in (10, 13, 16):                                                   # windy w szklanych szybach, na tylnej ścianie
        p = _obw(A0 - 10, B0 - 10, 150)[j]
        R.toczenie((*p, 150), (0, 0, 1), [(0, 13, SZYBA), (1250, 13, SZYBA)], SZYBA, 8, 50)
        for d in (-13.5, 13.5): R.pudlo(p[0] + d, p[1] + 3, 150, 2.4, 2.4, 1250, PORC, 0, False)
        for z in los.uniform(180, 1200, 4): R.toczenie((*p, z), (0, 0, 1), [(0, 14.5, w.strip), (10.5, 14.5, w.strip)], w.strip, 8)
    for z, j in ((poz[3], 8), (poz[5], 17), (poz[7], 10)):                  # kładki przez atrium, z drzewami
        p, q = _obw(A0, B0, z)[j], _obw(A0, B0, z)[N - j + (4 if j < 13 else -4)]; m = (p + q) / 2 + np.array((0, 120.0)); s = np.linspace(0, 1, 13)[:, None]; g = (1 - s) ** 2 * p + 2 * s * (1 - s) * m + s ** 2 * q
        R.siec(np.array([[(x, y - 12, z + 5), (x, y + 12, z + 5), (x, y + 15, z + 12), (x, y + 15, z + 16.5), (x, y + 13.5, z + 16.5), (x, y + 13, z + 13), (x, y - 13, z + 13), (x, y - 13.5, z + 16.5), (x, y - 15, z + 16.5), (x, y - 15, z + 12)] for x, y in g]), lambda i, j_: K((KOSC, PORC, PORC, MOS, PORC, w.slab, PORC, MOS, PORC, PORC)[j_]), zv=True, kat=30, odwroc=p[0] < q[0])
        for x, y in g[1:-1]: _drzewo(x, y + (4 if x > 0 else -4), z + 13, los.uniform(4.5, 6), los)
    # świetlik pokładu miasta: jasny strop studni, żeby nad ostatnim tarasem nie było ciemnej dziury
    p = _obw(A0 + 60, B0 + 60, 1396); R.siec(np.stack([_z3(p, 1396), _z3(p * .5 + np.array((0, YC)) * .5, 1408), _z3(p * 0 + np.array((0, YC)), 1410)], 1), lambda i, j: K(KOSC if j == 0 else DZIEN, 1.0 if j == 0 else .8), kat=60, odwroc=True)


def studnia():
    rama_oka(); okno(); atrium()
