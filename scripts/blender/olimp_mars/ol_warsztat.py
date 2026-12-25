"""Nastawy i narzędzia superkapitału Marsa: wielkie płyty, a okna, włazy i światła tej samej wielkości co na pozostałych okrętach floty."""
import math
import sys
from contextlib import contextmanager
from pathlib import Path

import numpy as np
from mathutils import Matrix, Vector

for _k in ('augusta_tn', 'mars'):                            # na końcu ścieżki: moduły o tych samych nazwach zostają z warsztatu Aquili
    sys.path.append(str(Path(__file__).resolve().parent.parent / _k))
import powierzchnie as Po
import warsztat as W
import au_warsztat as Au
from au_warsztat import kwadraty, linia, sciana, wycinek  # noqa: F401 (narzędzia dużego okrętu z Augusty)
from powierzchnie import Krzywa, Pow, emituj_np, jedn, listwa, loft, pas, plyta, podklad, poszycie, rama_na  # noqa: F401
from warsztat import los

BL = dict(dl=(150, 300), szew=2.6, h=(3.0, 5.4), f=1.0, d=3.8, krok=42, skos=.10, podklad_mat=None)
MALOWANE = {'szary', 'szary_c', 'szary_j', 'pancerz', 'pancerz_c', 'pancerz_j', 'jasny', 'jasny_c', 'ciemny', 'ciemny_j', 'srebro'}
W.TOL, W.DROBNE = (0, .6, .8, 4), (0, 0, 3, 18)               # poziomy do gry: dopuszczalne ugięcie i najmniejsza bryła okrętu tej wielkości
W.ODCIENIE.update({'szary': ('szary', 'szary', 'szary_c', 'szary_j'), 'pancerz': ('pancerz', 'pancerz', 'pancerz_c', 'pancerz_j'),
                   'jasny': ('jasny', 'jasny', 'jasny_c'), 'ciemny': ('ciemny', 'ciemny', 'ciemny_j')})


def okna(S, u, v, dx=9.0, a=3.0, b=2.4, gest=.7, h=.3, zimne=.16, grupy=True):
    """Rzędy okien na powierzchni. Z daleka zamiast pojedynczych okien krótkie odcinki światła tej samej łącznej jasności."""
    if W.POZIOM < 2:
        Au.okna(S, u, v, dx, a, b, gest, h, zimne, grupy)
    if W.POZIOM != 2:
        return
    for r in v:
        p = S.p(np.linspace(*u, 9), np.full(9, float(r)))
        L = float(np.linalg.norm(np.diff(p, axis=0), axis=1).sum())
        x = los.uniform(2, 16)
        while x < L - 10:
            d = min(los.uniform(14, 34), L - x - 2)
            t = u[0] + (u[1] - u[0]) * (x + d / 2) / L
            q, n, du, _ = S.ramka(np.array(float(t)), np.array(float(r)))
            with W.uklad(rama_na(q + n * (h + .6), du, n)):
                W.kwadrat(0, 0, 0, d, 1.5, 'okno')
            x += d + los.uniform(12, 44)


DOL = []                                                    # miejsca zajęte przez broń i okna pod okrętem; W.ZAJETE to miejsca na wierzchu


@contextmanager
def pod_spodem():
    """Na czas budowy spodu klapy i kraty omijają dolne stanowiska, a nie te z pokładu nad nimi."""
    gora = W.ZAJETE[:]
    W.ZAJETE[:] = DOL
    yield
    W.ZAJETE[:] = gora


# ---------------------------------------------------------------- osprzęt płyt w stylu floty Marsa
def klapa(x, y, dx, dy, mat, uchwyt=True):
    """Wielka klapa o ściętych rogach w ciemnej szczelinie, na wierzchu druga, mniejsza płyta."""
    c = min(dx, dy) * .20
    W.pud(x, y, -5, .9, dx + 4.6, dy + 4.6, 'szew', 0, c + 1.4)
    W.pud(x, y, -5, 3.0, dx, dy, W.odcien(mat), .9, c)
    if W.POZIOM > 1 or min(dx, dy) < 24:
        return
    W.pud(x, y, 2.8, 4.3, dx - 15, dy - 15, W.odcien(mat), .7, c * .72)
    if uchwyt:
        W.pud(x + dx * .5 - 4.4, y, 2.8, 4.8, 3.4, min(16, dy * .4), 'grafit', .5, .8)
        for k in (-1, 1):
            W.pud(x - dx * .5 + 4.2, y + k * dy * .24, 2.8, 5.0, 4, 6, 'tytan', .5)


def krata(x, y, dx, dy):
    """Wywietrznik: ciemne pole w ramie, w nim ukośne lamele."""
    W.pud(x, y, -5, 3.0, dx, dy, 'ciemny', .7, 3)
    W.pud(x, y, 2.8, 3.2, dx - 5, dy - 5, 'szew', 0, 2)
    if W.POZIOM > 1:
        return
    n = max(3, int(dx / 7.5))
    k = (dx - 7) / n
    for i in range(n):
        W.pud(x + (i - (n - 1) / 2) * k, y, 3.0, 5.4, k * .5, dy - 7, 'tytan', .4)


def rowek(x, y, dl):
    """Kanał kablowy: ciemny rowek, w nim rura w trzech obejmach."""
    W.pud(x, y, -5, .5, dl, 8.5, 'szew', 0, 2.4)
    if W.POZIOM > 1:
        return
    W.walec((x - dl * .46, y, 1.6), (x + dl * .46, y, 1.6), 1.9, 'stal', 10)
    for k in (-.36, 0, .36):
        W.pud(x + dl * k, y, 0, 4.4, 5, 9.6, 'pancerz', .6, 1)


def osprzet(a, c, mat):
    """Osprzęt jednej płyty (a, c: połowy wolnego pola): klapy, kraty, kanały kablowe, skrzynki albo ukośne kreski."""
    A, C = 2 * a, 2 * c
    if min(A, C) < 12:
        return
    r = los.random()
    if min(A, C) < 30:
        if r < .5:
            krata(0, 0, min(A * .7, 34), min(C * .8, 18))
        else:
            rowek(0, 0, min(A * .8, 90))
        return
    if r < .30:
        klapa(0, 0, min(A * .86, los.uniform(62, 112)), min(C * .86, los.uniform(40, 72)), mat)
    elif r < .46 and A > 96:
        dx, dy = min(A * .40, 62), min(C * .80, 54)
        for k in (-1, 1):
            klapa(k * (dx * .5 + 5), 0, dx, dy, mat, k > 0)
    elif r < .62:
        k = los.choice((-1, 1))
        krata(k * A * .22, 0, min(A * .32, 44), min(C * .62, 32))
        for i in range(3):
            W.pud(-k * A * .16 + i * 8, C * .06, -4, .5, 3.4, min(C * .4, 20), 'szew', 0)
    elif r < .74:
        rowek(0, C * .24, min(A * .84, 130))
        if A > 80:
            klapa(-A * .18, -C * .20, min(A * .36, 46), min(C * .42, 30), mat)
    elif r < .86:
        for i in range(4):                                   # ukośne kreski, znak rozpoznawczy floty
            W.gran(W.prostokat((i - 1.5) * 11, 0, 4.2, min(C * .5, 26), 0, -.52), -4, .5, 'szew', 0)
    else:
        x = -A * .36
        while x < A * .30:
            d = los.uniform(9, 20)
            W.pud(x + d / 2, los.uniform(-.2, .2) * C, -5, los.uniform(3.4, 7), d, los.uniform(9, min(26, C * .6)), los.choice(('pancerz', 'tytan', 'ciemny')), .9, 2)
            x += d + los.uniform(4, 12)


def _wzor(S, uL, uR, vA, vB, g, Lu, Lv, mat):
    m = .5 * float(uL(.5) + uR(.5))
    with W.uklad(S.macierz(np.array(m), np.array(.5 * float(vA(np.array(m)) + vB(np.array(m)))), g)):
        osprzet(min(Lu * .41, 82), min(Lv * .38, 46), mat)


def _ozdoba(M, a, c, mat):
    with W.uklad(M):
        osprzet(min(a * 1.14, 82), min(c * 1.27, 46), mat)


def _ozdob(b, z, mat):
    """To samo na płaskiej blasze o dowolnym obrysie: największy prostokąt, który się w niej mieści."""
    x0, x1, y0, y1 = W.rozmiar(b)
    cx, cy = sum(p[0] for p in b) / len(b), sum(p[1] for p in b) / len(b)
    q = W._uklad[-1] @ Vector((cx, cy, z))
    if any((q.x - x) ** 2 + (abs(q.y) - y) ** 2 < r * r for x, y, r in W.ZAJETE):
        return
    a, c = (x1 - x0) / 2, (y1 - y0) / 2
    for _ in range(12):
        if all(W.wewnatrz(b, cx + i * a, cy + j * c, 5) for i in (-1, 1) for j in (-1, 1)):
            break
        a, c = a * .84, c * .84
    else:
        return
    with W.uklad(W.przesun(cx, cy, z)):
        osprzet(min(a * .92, 82), min(c * .92, 46), mat)


Po.wzor, Po.ozdoba, W.ozdob = _wzor, _ozdoba, _ozdob         # tylko w tym uruchomieniu; pliki innych okrętów zostają bez zmian


def sciany(P, mat, lico=(0, 0, 1)):
    """Jedna płaska ściana z punktów 3D, zwrócona mniej więcej ku `lico`."""
    P = [tuple(p) for p in P]
    n = W.normalna([Vector(p) for p in P])
    if n.dot(Vector(lico)) < 0:
        P = P[::-1]
    emituj_np(np.array(P, float), [tuple(range(len(P)))], mat, False)


def polac(p, lico, cel=110, mat='szary', h=(3.0, 5.0), detal=.45, szew=2.4, gr=9, os=(1, 0, 0), najm=None, podklad_='szew'):
    """Płaska ściana z blach (dowolny skos). Z daleka to jeden wielokąt."""
    P = [Vector(q) for q in p]
    n = W.normalna(P)
    if n.dot(Vector(lico)) < 0:
        P, n = P[::-1], -n
    if W.POZIOM > 1:
        emituj_np(np.array([tuple(q + n * (.5 * sum(h))) for q in P]), [tuple(range(len(P)))], mat, False)
        return None
    return W.polac([tuple(q) for q in P], cel, mat, h, szew, -.8, gr, detal, os=os, podklad=podklad_, najm=najm)


def pole(a, b, c, d, lico):
    """Płaska czworokątna ściana jako powierzchnia: u wzdłuż a → b, v od dołu do góry."""
    a, b, c, d = (np.array(q, float) for q in (a, b, c, d))
    f = lambda u, v: (a + (b - a) * u[..., None]) * (1 - v[..., None]) + (d + (c - d) * u[..., None]) * v[..., None]
    n = np.cross(b - a, d - a)
    return Pow(f, 1 if np.dot(n, lico) > 0 else -1)


def bryla(dol, gora, mat, f=1.2):
    """Bryła między dwoma wielokątami 3D o tej samej liczbie boków, z fazą krawędzi wierzchu przy renderach."""
    A, B = np.array(dol, float), np.array(gora, float)
    if W.POZIOM and W.drobne(*(np.ptp(np.concatenate([A, B]), 0) + .01)):
        return
    P = [A, B]
    if not W.POZIOM and f:
        c = B.mean(0)
        r = np.linalg.norm(B - c, axis=1, keepdims=True)
        n = B - A
        n = n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-6)
        P = [A, B - n * f, B + (c - B) / np.maximum(r, 1e-6) * f]
    loft(np.array(P), mat, False)


def lampki(M, n=4, mat='led', a=5.2, odstep=8.4, b=2.6):
    """Znak floty Marsa: rząd czerwonych albo białych świateł w ciemnej oprawie."""
    if W.POZIOM > 2:
        return
    with W.uklad(M):
        if W.POZIOM > 1:
            W.kwadrat(0, 0, 3, n * odstep * .8, b, mat)
            return
        W.pud(0, 0, -.6, 2.4, n * odstep + 7, b + 8, 'grafit', .6, 2.4)
        for i in range(n):
            x = (i - (n - 1) / 2) * odstep
            if W.POZIOM:
                W.kwadrat(x, 0, 2.7, a, b, mat)
            else:
                W.pud(x, 0, 2.2, 3.4, a, b, mat, 0)


def zaluzja(M, dx, dy, n=None):
    """Duży wywietrznik: ciemne pole w ramie, w nim lamele w poprzek."""
    if W.POZIOM > 1:
        with W.uklad(M):
            W.pud(0, 0, -1, 4, dx, dy, 'ciemny', 0)
        return
    with W.uklad(M):
        W.pud(0, 0, -1, 4.2, dx, dy, 'tytan', .8, min(dx, dy) * .12)
        W.pud(0, 0, 4.0, 4.4, dx - 7, dy - 7, 'szew', 0, min(dx, dy) * .08)
        n = n or max(4, int(dx / 9))
        k = (dx - 9) / n
        for i in range(n):
            W.pud((i - (n - 1) / 2) * k, 0, 4.2, 7.4, k * .46, dy - 9, 'stal', .5)


def na(S, u, v, h=0.0, kat=0.0):
    """Układ na powierzchni: x wzdłuż okrętu, z na zewnątrz."""
    return S.macierz(np.array(float(u)), np.array(float(v)), h, kat)


# ---------------------------------------------------------------- malowanie w poprzek okrętu
def _tnij(P, q, c):
    """Cięcie wielokąta P (n x 3) prostą q = c, gdzie q to wartość współrzędnej malowania w wierzchołkach. → (poniżej, powyżej)."""
    A, B, qa, qb = [], [], [], []
    n = len(P)
    for i in range(n):
        j = (i + 1) % n
        if q[i] <= c:
            A.append(P[i]); qa.append(q[i])
        if q[i] >= c:
            B.append(P[i]); qb.append(q[i])
        if (q[i] < c < q[j]) or (q[j] < c < q[i]):
            t = (c - q[i]) / (q[j] - q[i])
            x = P[i] + (P[j] - P[i]) * t
            A.append(x); qa.append(c); B.append(x); qb.append(c)
    return (A, qa), (B, qb)


def maluj(pasy, skos, dzialy=('Kadłub',), wybor=None, barwa='czerwien'):
    """Czerwone pasy na gotowych płytach, jak lakier: wszystko, co ma farbę pancerza i leży w pasie x + skos * |y| z przedziałów `pasy`.
    wybor(srodki) zwraca maskę ścian, których malowanie dotyczy."""
    gr = sorted(q for p in pasy for q in p)
    for c in W.CZESCI:
        if c.dzial not in dzialy or not c.b:
            continue
        V = np.concatenate(c.v)
        q = V[:, 0] + skos * np.abs(V[:, 1])
        if q.max() < gr[0] or q.min() > gr[-1]:
            continue
        I, B = np.concatenate(c.i), np.concatenate(c.b)
        G, UV = np.concatenate(c.g), np.concatenate(c.uv)
        maty = [m for m, n in c.m for _ in range(n)]
        pocz = np.r_[0, np.cumsum(B)[:-1]]
        qmin, qmax = np.minimum.reduceat(q[I], pocz), np.maximum.reduceat(q[I], pocz)
        sr = np.add.reduceat(V[I], pocz) / B[:, None]
        cel = (qmax > gr[0]) & (qmin < gr[-1]) & np.array([m in MALOWANE for m in maty])
        if wybor is not None:
            cel &= wybor(sr)
        if not cel.any():
            continue
        nV, nU, nI, nB, nM, nG, k = [V], [UV], [], [], [], [], len(V)
        for f in range(len(B)):
            idx = I[pocz[f]:pocz[f] + B[f]]
            if not cel[f]:
                nI.append(idx); nB.append(B[f]); nM.append(maty[f]); nG.append(G[f])
                continue
            kaw = [(list(V[idx]), list(q[idx]))]
            for g in gr:
                w = []
                for P, qq in kaw:
                    if min(qq) < g < max(qq):
                        w += [x for x in _tnij(P, qq, g) if len(x[0]) > 2]
                    else:
                        w.append((P, qq))
                kaw = w
            for P, qq in kaw:
                m = .5 * (min(qq) + max(qq))
                czer = any(a < m < b for a, b in pasy)
                nV.append(np.array(P)); nU.append(np.full((len(P), 2), -999.0))
                nI.append(np.arange(k, k + len(P))); k += len(P)
                nB.append(len(P)); nM.append(barwa if czer else maty[f]); nG.append(G[f] if len(kaw) == 1 else False)
        c.v, c.uv, c.n = [np.concatenate(nV)], [np.concatenate(nU)], k
        c.i, c.b, c.g = [np.concatenate(nI).astype(np.int32)], [np.array(nB, np.int32)], [np.array(nG, bool)]
        c.m = []
        for m in nM:
            if c.m and c.m[-1][0] == m:
                c.m[-1] = (m, c.m[-1][1] + 1)
            else:
                c.m.append((m, 1))


# ---------------------------------------------------------------- bryły z generatora floty Marsa
def z_floty(budowa, skala, srodek=(0, 0, 0), najm=0.0):
    """Bryły zbudowane modułami floty (`scripts/blender/mars/`), przeskalowane do jednostek gry i gotowe do wstawiania. → [(nazwa, V, F, farba)].
    `najm`: drobiazgi mniejsze od tej liczby (główki śrub) odpadają, bo na tym okręcie ich nie widać."""
    import stocznia
    stare = stocznia.sekcje[:]
    stocznia.sekcje.clear()
    try:
        budowa()
        czesci = [(n, b) for _, n, _, L in stocznia.sekcje for b in L]
    finally:
        stocznia.sekcje[:] = stare
    w = []
    for n, (vs, fs, m, _) in czesci:
        V = (np.array([tuple(p) for p in vs], float) - srodek) * skala
        if np.ptp(V, 0).max() < najm:
            continue
        c = V.mean(0)
        vol = sum(float(np.dot(V[f[0]] - c, np.cross(V[a] - c, V[b] - c))) for f in fs for a, b in zip(f[1:-1], f[2:]))
        w.append((n, V, [tuple(f) if vol >= 0 else tuple(reversed(f)) for f in fs], m))
    return w


def wstaw(czesci):
    """Bryły z `z_floty` w bieżącym układzie."""
    for _, V, F, m in czesci:
        if W.POZIOM and W.drobne(*(np.ptp(V, 0) + .01)):
            continue
        W.emituj(V, F, m)
