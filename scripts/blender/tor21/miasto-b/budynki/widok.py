# BUDYNKI MIASTA B · szybkie oglądanie siatek bez karty: bufor głębi z punktów na trójkątach (czysty numpy).
# Służy trzem rzeczom: wykryciu ścian odwróconych tyłem (w grze rysuje się jedna strona), porównaniu sylwetki i barwy poziomów, kontroli zestawu.
import math
import numpy as np


def punkty(T, krok, najw=60):
    """Punkty na trójkątach T (m, 3, 3) gęściej niż co `krok` → (punkty, numer trójkąta)."""
    a, b, c = T[:, 0], T[:, 1], T[:, 2]; pole = np.linalg.norm(np.cross(b - a, c - a), axis=1) / 2; m = np.maximum(np.linalg.norm(b - a, axis=1), np.maximum(np.linalg.norm(c - a, axis=1), np.linalg.norm(c - b, axis=1))); kr = 2 * pole / np.maximum(m, 1e-9)
    # długie wąskie trójkąty: liczba podziałów osobno wzdłuż i w poprzek, inaczej poręcze zjadają większość punktów
    ile = np.maximum(1, np.ceil(2.2 * pole / krok ** 2)).astype(int); P, N = [], []; phi, psi = .7548776662466927, .5698402909980532
    dlugie = np.ceil(m / krok).astype(int); ile = np.minimum(np.maximum(ile, np.where(kr < krok, dlugie, 1)), 200000); nr = np.repeat(np.arange(len(T)), ile); j = np.arange(len(nr)) - np.repeat(np.cumsum(ile) - ile, ile)
    u, v = (j * phi + .5) % 1, (j * psi + .5) % 1; z = u + v > 1; u, v = np.where(z, 1 - u, u), np.where(z, 1 - v, v); return a[nr] + u[:, None] * (b - a)[nr] + v[:, None] * (c - a)[nr], nr


def kierunki(n=60, dol=-.35):
    """Kierunki od budynku ku oku, równo po sferze powyżej z = dol."""
    i = np.arange(n) + .5; z = dol + (1 - dol) * i / n * .985; f = i * 2.399963; r = np.sqrt(1 - z * z); return np.stack([r * np.cos(f), r * np.sin(f), z], 1)


def osie(d):
    r = np.cross((0, 0, 1.0), d); r = r / np.linalg.norm(r) if np.linalg.norm(r) > 1e-6 else np.array((1.0, 0, 0)); return r, np.cross(d, r)


def glebia(P, d, px):
    """Rzut równoległy: → (numer piksela, bliskość oka, liczba pikseli, szerokość)."""
    r, g = osie(d); x, y = P @ r, P @ g; x, y = np.floor((x - x.min()) / px).astype(np.int64), np.floor((y - y.min()) / px).astype(np.int64); w = int(x.max()) + 1; return y * w + x, P @ d, w * (int(y.max()) + 1), w


def widocznosc(T, krok=2.2, ile=60, dol=-.35, tylko=None):
    """Ile razy trójkąt widać od lica i od tyłu. → (lico, tył, ile punktów ma trójkąt)."""
    P, nr = punkty(T, krok); n = np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]); n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12); L, B = np.zeros(len(T)), np.zeros(len(T)); px = krok * 1.7
    for d in kierunki(ile, dol):
        i, z, m, _ = glebia(P, d, px); s = (n @ d)[nr]; li = s > .02; ty = s < -.10; zl = np.full(m, -1e18); np.maximum.at(zl, i[li], z[li]); za = np.maximum(zl, -1e17); np.maximum.at(za, i[ty], z[ty])
        # tył liczy się tylko wtedy, gdy w tym samym pikselu i u sąsiadów nic licem nie leży bliżej (zapas na pochylenie ściany w pikselu)
        q = np.nonzero(ty)[0]; tol = px * 1.2 * np.sqrt(np.maximum(1 - s[q] ** 2, 0)) / np.maximum(-s[q], .1) + .6; b = (z[q] >= za[i[q]] - tol) & (zl[i[q]] < z[q] - .0) & (np.maximum.reduce([zl[np.clip(i[q] + o, 0, m - 1)] for o in (-1, 1)]) < z[q] + 6)
        np.add.at(B, nr[q[b]], 1); q = np.nonzero(li)[0]; tol = px * 1.2 * np.sqrt(np.maximum(1 - s[q] ** 2, 0)) / np.maximum(s[q], .1) + .6; f = z[q] >= za[i[q]] - tol; np.add.at(L, nr[q[f]], 1)
    return L, B, np.bincount(nr, minlength=len(T))


def udzial_tylu(T, krok=2.5, ile=24, dol=-.2, kier=None):
    """Jaka część obrazu budynku to ściany widziane od tyłu, średnio po kierunkach i w najgorszym."""
    P, nr = punkty(T, krok); n = np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]); n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12); px = krok * 1.7; W = []
    for d in kierunki(ile, dol) if kier is None else kier:
        i, z, m, _ = glebia(P, d, px); s = (n @ d)[nr]; li, ty = s >= 0, s < -.05; a, b = np.full(m, -1e18), np.full(m, -1e18); np.maximum.at(a, i[li], z[li]); np.maximum.at(b, i[ty], z[ty]); W.append(float((b > a + px * 2 + .6).sum() / max(1, (np.maximum(a, b) > -1e17).sum())))
    return float(np.mean(W)), float(np.max(W))


def obraz(T, kol, d, px, krok=None, ramka=None):
    """Barwa i maska w rzucie równoległym (do porównania poziomów). `ramka` = (x0, y0, szer, wys) w metrach rzutu, wspólna dla poziomów."""
    P, nr = punkty(T, krok or px * .55); r, g = osie(d); x, y = P @ r, P @ g; x0, y0, sz, wy = ramka; w, h = int(math.ceil(sz / px)), int(math.ceil(wy / px)); i = np.floor((x - x0) / px).astype(int), np.floor((y - y0) / px).astype(int); n = np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]); ok = (i[0] >= 0) & (i[0] < w) & (i[1] >= 0) & (i[1] < h) & ((n @ d)[nr] > 0)
    k = (i[1] * w + i[0])[ok]; z = (P @ d)[ok]; nr = nr[ok]; za = np.full(w * h, -1e18); np.maximum.at(za, k, z); f = z >= za[k] - .02; W = np.zeros((h * w, kol.shape[1])); W[k[f]] = kol[nr[f]]; return W.reshape(h, w, -1), (za > -1e17).reshape(h, w)


def ramka(T, d, zapas=5.0):
    r, g = osie(d); P = T.reshape(-1, 3); x, y = P @ r, P @ g; return x.min() - zapas, y.min() - zapas, np.ptp(x) + 2 * zapas, np.ptp(y) + 2 * zapas
