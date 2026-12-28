# -*- coding: utf-8 -*-
"""ARCHITEKTURA KLASYCZNA, którą ogląda się z pięciu metrów: gzymsy i ramy ciągnięte z profilu, bryły z fazą, kolumny z kanelami i kapitelem,
tralki, okna z obramieniem i frontonem, blacha na rąbek, kandelabry, żarówki w oprawach.

Zasada wygładzania: normalna w narożu profilu to średnia ważona długością sąsiednich odcinków. Łuk wychodzi więc gładki, a płaska ściana przy
wąskiej fazie zostaje płaska i dostaje miękką krawędź. Każda powierzchnia niesie metry faktury (`met`): u wzdłuż biegu, v po profilu.

`dok`: 2 z bliska, 1 z ulicy, 0 z daleka. Funkcje same upraszczają się przy mniejszym, więc obrys budynku jest na każdym poziomie ten sam.
"""
import math
import numpy as np
from siatka import A, PI, jedn, normalna, odsun, zaokr


class Rama:
    """Płaszczyzna rysunku: początek c, kierunek lica n. Punkt (x, y) i wysunięcie d → świat; x w prawo, gdy patrzy się na lico."""
    def __init__(r, c=(0, 0, 0), n=(0, 0, 1), gora=None):
        r.n = jedn(A(*n)); g = A(*gora) if gora is not None else A(0, 1, 0) if abs(r.n[2]) > .9 else A(0, 0, 1); r.r = jedn(np.cross(g, r.n)); r.u = np.cross(r.n, r.r); r.c = A(*c)

    def pkt(r, Q, d=0.0): Q = np.asarray(Q, float); return r.c + Q[..., :1] * r.r + Q[..., 1:2] * r.u + np.asarray(d, float)[..., None] * r.n

    def wek(r, a, b): a = np.asarray(a, float); return a[..., :1] * r.r + a[..., 1:2] * r.u + np.asarray(b, float)[..., None] * r.n


PLAN = Rama()
TOL = [0.0]                                                   # o ile metrów profil może odbiec od wzoru; ustawia `poziom`


def poziom(dok):
    """Dokładność profili dla poziomu szczegółu: z bliska 1 cm, z ulicy 2,5 cm, z daleka 14 cm, czyli zawsze około piksela."""
    TOL[0] = .010 if dok > 1 else .025 if dok else .14


def uprosc(prof):
    """Profil bez punktów, których nie widać przy bieżącej dokładności (Douglas–Peucker); odcinek bierze materiał najdłuższej części."""
    if TOL[0] <= 0 or len(prof) < 3: return prof
    Q = np.array([p[:2] for p in prof], float); zost = {0, len(Q) - 1}; stos = [(0, len(Q) - 1)]
    while stos:
        a, b = stos.pop()
        if b - a < 2: continue
        d = Q[b] - Q[a]; L = np.linalg.norm(d); W = Q[a + 1:b] - Q[a]; e = np.abs(W[:, 0] * d[1] - W[:, 1] * d[0]) / L if L > 1e-9 else np.linalg.norm(W, axis=1); t = W @ d / max(L * L, 1e-12); e = np.where((t < 0) | (t > 1), np.maximum(e, np.minimum(np.linalg.norm(W, axis=1), np.linalg.norm(W - d, axis=1))), e); k = int(np.argmax(e))
        if e[k] > TOL[0]: zost.add(a + 1 + k); stos += [(a, a + 1 + k), (a + 1 + k, b)]
    for i, p in enumerate(prof[:-1]):                                           # linia światła zostaje zawsze, choć leży w płaszczyźnie sąsiadów
        if len(p) > 2 and str(p[2]).startswith(('linia', 'obrys', 'zarow')): zost |= {i, i + 1}
    ix = sorted(zost); dl = np.linalg.norm(np.diff(Q, axis=0), axis=1); wy = []
    for a, b in zip(ix, ix[1:]):
        m = {}
        for i in range(a, b): k = prof[i][2] if len(prof[i]) > 2 else 0; m[k] = m.get(k, 0) + dl[i]
        n = max(m, key=lambda k: (k is not None, m[k])); wy.append((*Q[a], n) if n != 0 else tuple(Q[a]))
    return wy + [tuple(Q[ix[-1]])]


def przed(dok):
    """O ile metrów wstęga świateł wychodzi przed ścianę. Z daleka profil traci wgłębienia (`uprosc`), więc bez tego chowałaby się za licem."""
    return 0.0 if dok else .14


def zlacza(n, dl, zamk, kat=42.0):
    """Normalne początku i końca każdego odcinka. Podobne odcinki pod małym kątem uśredniają się, krótka faza bierze normalną długiego sąsiada."""
    n = np.asarray(n, float); S, E = n.copy(), n.copy(); m = len(n)
    for a in range(m if zamk else m - 1):
        b = (a + 1) % m; c = float(n[a] @ n[b]); r = min(dl[a], dl[b]) / max(dl[a], dl[b], 1e-9)
        if c > 1 - 1e-9: continue
        if c > math.cos(math.radians(kat)) or (r < .34 and c > .12): E[a] = S[b] = jedn(n[a] * dl[a] ** 3 + n[b] * dl[b] ** 3)
    return S, E


def _profil(prof):
    D, Z = np.array([p[0] for p in prof], float), np.array([p[1] for p in prof], float); dd, dz = np.diff(D), np.diff(Z); L = np.maximum(np.hypot(dd, dz), 1e-9); return D, Z, np.stack([dz, -dd], 1) / L[:, None], L


def wyciag(S, P, prof, mat=None, rama=PLAN, zamk=True, konce=(False, False), kat=42.0, v0=0.0):
    """Profil [(wysunięcie, wysokość, materiał odcinka | None)…] ciągnięty wzdłuż obrysu P (przeciwnie do zegara, na zewnątrz po prawej).
    Profil idzie od dołu do góry po zewnętrznej stronie; materiał None liczy się do wygładzania, ale ściany nie daje."""
    prof = uprosc(prof)
    P = np.asarray(P, float); k = [i for i in range(len(P)) if zamk or i == 0 or np.linalg.norm(P[i] - P[i - 1]) > 1e-6]; P = P[[i for i in k if not zamk or np.linalg.norm(P[i] - P[i - 1]) > 1e-6]]; m = len(P)
    T = (np.roll(P, -1, 0) - P) if zamk else np.diff(P, axis=0); dl = np.linalg.norm(T, axis=1); T = T / dl[:, None]; ns = np.stack([T[:, 1], -T[:, 0]], 1); NS, NE = zlacza(ns, dl, zamk, kat)
    if zamk: n1, n2 = np.roll(ns, 1, 0), ns
    else: n1, n2 = np.vstack([ns[:1], ns]), np.vstack([ns, ns[-1:]])
    M = jedn(n1 + n2); M = M / np.maximum((M * n2).sum(1, keepdims=True), .35); D, Z, pn, L = _profil(prof); PS, PE = zlacza(pn, L, False, kat); s = np.r_[0, np.cumsum(dl)]; v = v0 + np.r_[0, np.cumsum(L)]; G = [rama.pkt(P + M * d, np.full(m, z)) for d, z in zip(D, Z)]
    for j in range(len(L)):
        mt = prof[j][2] if len(prof[j]) > 2 else mat
        if mt is None or L[j] < 1e-7: continue
        gr = S.grupa()
        for i in range(len(dl)):
            i2 = (i + 1) % m; S.lico([G[j][i], G[j][i2], G[j + 1][i2], G[j + 1][i]], mt, grupa=gr, met=[(s[i], v[j]), (s[i + 1], v[j]), (s[i + 1], v[j + 1]), (s[i], v[j + 1])],
                                     nor=[rama.wek(q[i] * p[j][0], p[j][1]) for q, p in ((NS, PS), (NE, PS), (NE, PE), (NS, PE))])
    for e, (i, t) in enumerate(((0, -T[0]), (m - 1, T[-1]))):
        if konce[e] and not zamk: S.grupa(); S.lico([g[i] for g in G], next(p[2] if len(p) > 2 and p[2] else mat for p in prof if len(p) < 3 or p[2] or mat), kier=tuple(rama.wek(t, 0.0)))


def trzon(S, x, y, P, skale, m, kat=42.0):
    """Słup o przekroju P (zamkniętym, wokół zera), skalowany do osi: skale = [(wysokość, skala)…]. Kanele nie nachodzą na siebie jak przy odsuwaniu."""
    P = np.asarray(P, float); T = np.roll(P, -1, 0) - P; dl = np.linalg.norm(T, axis=1); T = T / dl[:, None]; NS, NE = zlacza(np.stack([T[:, 1], -T[:, 0]], 1), dl, True, kat); s = np.r_[0, np.cumsum(dl)]; n = len(P); gr = S.grupa()
    for (z0, a), (z1, b) in zip(skale, skale[1:]):
        nz = (a - b) * np.linalg.norm(P, axis=1).max() / (z1 - z0)
        for i in range(n): j = (i + 1) % n; S.lico([(x + P[i][0] * a, y + P[i][1] * a, z0), (x + P[j][0] * a, y + P[j][1] * a, z0), (x + P[j][0] * b, y + P[j][1] * b, z1), (x + P[i][0] * b, y + P[i][1] * b, z1)], m, grupa=gr, nor=[(*NS[i], nz), (*NE[i], nz), (*NE[i], nz), (*NS[i], nz)], met=[(s[i], z0), (s[i + 1], z0), (s[i + 1], z1), (s[i], z1)])


def tocz(S, x, y, prof, n, mat=None, a0=0.0, a1=2 * PI, kat=42.0, sx=1.0, sy=1.0, z=0.0):
    """Bryła toczona: profil [(promień, wysokość, materiał)…] od dołu do góry po zewnętrznej stronie; gładka dookoła i na łukach profilu."""
    prof = uprosc(prof); pel = a1 - a0 > 2 * PI - 1e-6; a = a0 + np.arange(n if pel else n + 1) * (a1 - a0) / n; c, q = np.cos(a), np.sin(a); R, Z, pn, L = _profil(prof); PS, PE = zlacza(pn, L, False, kat); v = np.r_[0, np.cumsum(L)]; Rm = max(R.max(), .05)
    for j in range(len(L)):
        mt = prof[j][2] if len(prof[j]) > 2 else mat
        if mt is None or L[j] < 1e-7: continue
        gr = S.grupa(); pl = abs(pn[j][0]) < 1e-6
        for i in range(n):
            k = (i + 1) % len(a); W = [(R[j], i, Z[j], PS[j]), (R[j], k, Z[j], PS[j]), (R[j + 1], k, Z[j + 1], PE[j]), (R[j + 1], i, Z[j + 1], PE[j])]
            S.lico([(x + sx * r * c[t], y + sy * r * q[t], z + h) for r, t, h, _ in W], mt, grupa=gr, nor=[(p[0] * c[t] / sx, p[0] * q[t] / sy, p[1]) for _, t, _, p in W],
                   met=[(r * c[t], r * q[t]) for r, t, _, _ in W] if pl else [((a[i] if t == i else a[i] + (a1 - a0) / n) * Rm, vv) for (_, t, _, _), vv in zip(W, (v[j], v[j], v[j + 1], v[j + 1]))])


# ------------------------------------------------------------------------------------------------ kawałki profili

def luk(d0, z0, d1, z1, wyp=True, n=4):
    """Ćwierćwałek między dwoma punktami profilu: wyp — wypukły (najpierw na zewnątrz), inaczej wklęsły. Bez pierwszego punktu."""
    t = np.linspace(0, PI / 2, n + 1)[1:]; return [(d0 + (d1 - d0) * (math.sin(a) if wyp else 1 - math.cos(a)), z0 + (z1 - z0) * (1 - math.cos(a) if wyp else math.sin(a))) for a in t]


def wal(d, z0, z1, wys, n=8):
    """Półwałek o wysunięciu `wys` między wysokościami z0 i z1. Bez pierwszego punktu."""
    t = np.linspace(0, PI, n + 1)[1:]; return [(d + wys * math.sin(a), (z0 + z1) / 2 - (z1 - z0) / 2 * math.cos(a)) for a in t]


def zmat(prof, m): return [(*p[:2], m) for p in prof]


def blok(S, x0, x1, y0, y1, z0, z1, f=.02, mat='okladzina', gora=True, dol=False, dok=2, kat=0.0, c=(0, 0)):
    """Prostopadłościan ze sfazowanymi krawędziami (pionowe i górne); gora: True = ten sam materiał albo nazwa, dol — zamknięcie od spodu."""
    with S.wstaw((*c, 0), kat):
        g = mat if gora is True else gora
        if dok < 2 or f <= 0: S.skrzynka(x0, x1, y0, y1, z0, z1, mat, gora=g or False, dol=mat if dol else None); return
        f = min(f, (x1 - x0) * .3, (y1 - y0) * .3, (z1 - z0) * .4); P = zaokr(x0, x1, y0, y1, f, 1); prof = ([(-f, z0, mat)] if dol else []) + [(0, z0 + (f if dol else 0), mat), (0, z1 - f, mat if g else None), (-f, z1, None), (-f - .5, z1)]
        if dol: prof = [(-f - .5, z0, None)] + prof
        wyciag(S, P, prof, zamk=True); Q = zaokr(x0 + f, x1 - f, y0 + f, y1 - f, 1e-3, 1); Q = np.array([(x0 + f, y0 + f), (x1 - f, y0 + f), (x1 - f, y1 - f), (x0 + f, y1 - f)])
        W = P + 0.0; M = np.array([p for p in W]); from siatka import odsun as _o; T = _o(P, -f); S.grupa()
        if g: S.lico(np.c_[T, np.full(len(T), z1)], g, kier=(0, 0, 1))
        if dol: S.lico(np.c_[T, np.full(len(T), z0)], mat, kier=(0, 0, -1))


# ------------------------------------------------------------------------------------------------ porządek: kolumny, pilastry, gzymsy, balustrady

def _lisc(S, r0, z0, h, w, wyg, m, dok, kat0):
    """Liść akantu: wąska dolna część przy kielichu, środek z żebrem, czubek odgięty na zewnątrz i w dół."""
    k = 5 if dok > 1.6 else 3; t = np.linspace(0, 1, k + 1); R = r0 + wyg * t ** 2.6; Zz = z0 + h * (t - .22 * np.maximum(t - .72, 0) / .28); W = w * np.array([.60, .94, .84, 1.0, .78, .12]) if k == 5 else w * np.array([.7, 1.0, .8, .2]); c, s = math.cos(kat0), math.sin(kat0); G = []; X = (-1, -.45, 0, .45, 1) if k == 5 else (-1, 0, 1)
    for r, z, b, q in zip(R, Zz, W, t):
        G.append([(r * c - e * b / 2 * s - (.16 * b * abs(e) ** 1.5 - (.05 * b if e == 0 else 0)) * c, r * s + e * b / 2 * c - (.16 * b * abs(e) ** 1.5 - (.05 * b if e == 0 else 0)) * s, z - .05 * h * abs(e) * (1 if q > .1 else 0)) for e in X])
    G = np.array(G); S.plat(G, m, kier=(c, s, .2))


def _slimak(S, c, os, r, dl, m, dok, konce=(-1, 1)):
    """Wolutka: walec ze spiralą na czole, oś pozioma `os`."""
    o = jedn(A(*os)); u = A(0, 0, 1); v = np.cross(u, o); n = 9 if dok > 1.6 else 6; a = np.arange(n) * 2 * PI / n; K = lambda q, d: A(*c) + o * d + (np.cos(a)[:, None] * v + np.sin(a)[:, None] * u) * q; S.plat([K(r, -dl / 2), K(r, dl / 2)], m, od=c, zj=True)
    for e in konce: S.plat([K(r, e * dl / 2), K(r * .52, e * (dl / 2 - .02))], m, kier=tuple(o * e), zj=True); S.lico(K(r * .52, e * (dl / 2 - .02)), m, kier=tuple(o * e))


def kapitel(S, x, y, z0, h, r, m, dok=2, a=None):
    """Kapitel koryncki: kielich, dwa rzędy liści, cztery pary wolut, wklęsła płyta. r — promień trzonu u góry."""
    n = 18 if dok > 1 else 10; a = a or r * 1.62
    with S.wstaw((x, y, 0)):
        tocz(S, 0, 0, [(r, z0, m), *zmat(wal(r, z0, z0 + .10 * h, .06 * r + .02, 4 if dok > 1 else 2), m), (r * .98, z0 + .10 * h, m), (r * 1.02, z0 + .45 * h, m), (r * 1.22, z0 + .74 * h, m), (r * 1.42, z0 + .84 * h)], n)
        if dok:
            for rz, (za, hh, ile, faza) in enumerate(((.08, .40, 7, 0), (.30, .46, 7, .5))):
                for i in range(ile): _lisc(S, r * (1.03 + .03 * rz), z0 + za * h, hh * h, r * .78, r * (.42 + .10 * rz), m, dok if rz else min(dok, 1.5), (i + faza) * 2 * PI / ile)
            for i in range(4): q = PI / 4 + i * PI / 2; p = (a * 1.12 * math.cos(q), a * 1.12 * math.sin(q), z0 + .74 * h); _slimak(S, p, (-math.sin(q), math.cos(q), 0), .115 * h + .02, r * .42, m, dok)
        k = 4 if dok > 1 else 1; P = []
        for i in range(4):
            q0 = -3 * PI / 4 + i * PI / 2; A0, B0 = a * math.sqrt(2) * np.array((math.cos(q0), math.sin(q0))), a * math.sqrt(2) * np.array((math.cos(q0 + PI / 2), math.sin(q0 + PI / 2))); d = jedn(B0 - A0); nn = np.array((d[1], -d[0])); sc = .16 * a
            for j in range(k + 1): t = j / k; P.append(A0 + d * sc + (B0 - A0 - 2 * sc * d) * t - nn * (.20 * a * 4 * t * (1 - t)))
        g = .05 * h; wyciag(S, P, [(-.5, z0 + .84 * h, m), (0, z0 + .84 * h, m), (0, z0 + .90 * h, m), *zmat(luk(0, z0 + .90 * h, g, z0 + .95 * h, False, 3 if dok > 1 else 1), m), (g, z0 + h, m), (-.3, z0 + h)], zamk=True)


def kolumna(S, x, y, z0, z1, r, m='marmur', mz='zloto-okucia', dok=2, kanele=18, cokol=True, hg=None):
    """Kolumna koryncka: baza attycka na plincie, trzon z kanelami i lekkim zwężeniem, kapitel."""
    if dok < 2:
        n = 12 if dok else 6; hg = hg or r * 2.3; zt = z1 - hg; a = r * 1.5; tocz(S, x, y, [(r * 1.36, z0, m), (r * 1.36, z0 + r * .5, m), (r * 1.02, z0 + r * .95, m), (r, z0 + (zt - z0) * .4, m), (r * .87, zt, mz), (r * 1.02, zt + hg * .10, mz), (r * .98, zt + hg * .4, mz), (r * 1.42, zt + hg * .82, mz), (r * 1.2, zt + hg * .84)] if dok else [(r * 1.2, z0, m), (r * .9, zt, mz), (r * 1.35, zt + hg * .84)], n); S.skrzynka(x - a, x + a, y - a, y + a, zt + hg * .82, z1, m, gora=False, dol=m if dok else None); return
    hg = hg or r * 2.3; n = 18 if dok > 1 else 14 if dok else 8; zb = z0 + (r * .36 if cokol else 0); hb = r * .62; zt = z1 - hg
    if cokol: blok(S, x - r * 1.42, x + r * 1.42, y - r * 1.42, y + r * 1.42, z0, zb, .018, m, dok=dok)
    w = 4 if dok > 1 else 2; tocz(S, x, y, [(r * 1.20, zb, m), *zmat(wal(r * 1.20, zb, zb + hb * .42, r * .20, w), m), (r * 1.17, zb + hb * .46, m), (r * 1.10, zb + hb * .58, m), (r * 1.15, zb + hb * .66, m), *zmat(wal(r * 1.12, zb + hb * .68, zb + hb * .92, r * .11, w), m), (r * 1.05, zb + hb * .94, m), (r * 1.0, zb + hb * 1.12)], n)
    zd = zb + hb * 1.12; f = lambda t: 1 - .13 * max(t - .3, 0) / .7 * (1 + .25 * math.sin(PI * min(max(t - .3, 0) / .7, 1)))
    if dok > 1 and kanele:
        k = 5; P = []
        for i in range(kanele):
            for j in range(k): t = PI * j / (k - 1); q = (i + .5 - .40 * math.cos(t)) * 2 * PI / kanele; d = r * (1 - .40 * 2 * PI / kanele * .62 * math.sin(t)); P.append((d * math.cos(q), d * math.sin(q)))
        P = np.array(P); tocz(S, x, y, [(r, zd, m), (r, zd + .10), ], n); tocz(S, x, y, [(r * f(1) , zt - .10, m), (r * f(1), zt)], n); trzon(S, x, y, P, [(zd + .10 + (zt - zd - .20) * t, f(t)) for t in (0, .5, 1)], m, 40)
        for zz, e, q in ((zd + .10, 1, 1.0), (zt - .10, -1, f(1))): w0 = np.arange(n) * 2 * PI / n; S.grupa(); S.lico(np.stack([x + r * q * np.cos(w0), y + r * q * np.sin(w0), np.full(n, zz)], 1), m, kier=(0, 0, e))      # półka, na której kończą się kanele
    else: tocz(S, x, y, [(r * f(t), zd + (zt - zd) * t, m) for t in np.linspace(0, 1, 4 if dok else 2)], n)
    kapitel(S, x, y, zt, hg, r * f(1), mz or m, dok, r * 1.45)


def tralka(S, x, y, z, h, r, m, dok=2):
    """Toczona tralka balustrady."""
    if dok < 1.6: S.obrotowa(x, y, [(r * .55, z, m), (r, z + h * .34, m), (r * .45, z + h * .78, m), (r * .6, z + h)] if dok > 1 else [(r * .9, z, m), (r * .6, z + h)], 4, faza=PI / 4); return
    tocz(S, x, y, [(r * .92, 0, m), (r * .62, h * .10, m), (r * 1.0, h * .33, m), (r * .88, h * .46, m), (r * .46, h * .74, m), (r * .92, h * .92, m), (r * .92, h)], 7 if dok > 2 else 6, z=z, kat=60)


def balustrada(S, P, z, h=1.05, m='kamien', dok=2, zamk=False, odstep=.30, slupki=(), gr=.30, szer=.46, tralki=None):
    """Balustrada tralkowa po łamanej: podwalina, tralki, poręcz z profilem i cokoły (`slupki` — numery wierzchołków)."""
    P = np.asarray(P, float); hb, ht = .16, .17; L = P if zamk else P; p2 = gr / 2; z1 = z + h; K = np.vstack([P, P[:1]]) if zamk else P
    if dok < 2:
        q = p2 + .035; (wyciag(S, L, [(p2, z, m), (p2, z + hb, m), (-p2, z + hb, m), (-p2, z)], zamk=zamk) if dok else None); wyciag(S, L, [(q, z1 - ht if dok else z, m), (q, z1, m), (-q, z1, m), (-q, z1 - ht if dok else z)], zamk=zamk)
    else:
        wyciag(S, L, [(p2, z, m), (p2, z + hb - .03, m), (p2 - .03, z + hb, m), (-p2 + .03, z + hb, m), (-p2, z + hb - .03, m), (-p2, z)], zamk=zamk)
        q = p2 + .035; z1 = z + h; wyciag(S, L, [(0, z1 - ht, m), (p2 - .05, z1 - ht, m), *zmat(luk(p2 - .05, z1 - ht, q, z1 - ht * .55, True, 3 if dok > 1 else 1), m), (q, z1 - .035, m), (q - .035, z1, m), (-q + .035, z1, m), (-q, z1 - .035, m), (-q, z1 - ht * .55, m), *zmat([(-d, zz) for d, zz in luk(p2 - .05, z1 - ht, q, z1 - ht * .55, True, 3 if dok > 1 else 1)][::-1], m), (-p2 + .05, z1 - ht, m), (0, z1 - ht)], zamk=zamk)
    sl = set(slupki)
    for i in sl: x, y = P[i]; blok(S, x - szer / 2, x + szer / 2, y - szer / 2, y + szer / 2, z, z1 + .03, .02, m, dok=dok); (blok(S, x - szer / 2 - .05, x + szer / 2 + .05, y - szer / 2 - .05, y + szer / 2 + .05, z1 + .03, z1 + .13, .025, m, dok=dok, dol=True) if dok else None)
    if not dok: return
    td = dok if tralki is None else tralki; od = odstep * (1.12 if td > 1.52 else 1.5 if td > 1 else 2.0)
    if not td:
        for e in (1, -1): Q = [(p2 - .06) * e + 0]; K2 = K; [S.lico([(*(a + n_ * Q[0]), z + hb), (*(b + n_ * Q[0]), z + hb), (*(b + n_ * Q[0]), z1 - ht), (*(a + n_ * Q[0]), z1 - ht)], m, kier=(*(n_ * e), 0)) for a, b in zip(K2, K2[1:]) for n_ in [np.array(((b - a)[1], -(b - a)[0])) / np.linalg.norm(b - a)]]
        return
    for i in range(len(K) - 1):
        a, b = K[i], K[i + 1]; d = np.linalg.norm(b - a); t0 = szer / 2 + .08 if i in sl else .12; t1 = d - (szer / 2 + .08 if (i + 1) % len(P) in sl else .12); ile = max(1, int(round((t1 - t0) / od)))
        if t1 - t0 < .15: continue
        for j in range(ile): c = a + (b - a) / d * (t0 + (t1 - t0) * (j + .5) / ile); tralka(S, c[0], c[1], z + hb, h - hb - ht, .085 if dok > 1 else .075, m, td)


def zabki(S, P, d, z0, z1, gl=.12, szer=.16, odstep=.36, m='kamien', zamk=False, rama=PLAN, nsp=True):
    """Ząbki pod gzymsem: klocki wzdłuż obrysu odsuniętego o d."""
    P = np.asarray(P, float); K = np.vstack([P, P[:1]]) if zamk else P
    for a, b in zip(K, K[1:]):
        L = np.linalg.norm(b - a)
        if L < odstep * 2: continue
        t = (b - a) / L; n = np.array((t[1], -t[0])); ile = int((L - szer) / odstep) + 1; s0 = (L - (ile - 1) * odstep) / 2
        for i in range(ile):
            c = a + t * (s0 + i * odstep); Q = [c - t * szer / 2 + n * d, c + t * szer / 2 + n * d, c + t * szer / 2 + n * (d + gl), c - t * szer / 2 + n * (d + gl)]; g = lambda q, z: rama.pkt(q, z); S.grupa(); S.lico([g(Q[3], z0), g(Q[2], z0), g(Q[2], z1), g(Q[3], z1)], m, kier=tuple(rama.wek(n, 0.0))); S.lico([g(Q[0], z0), g(Q[3], z0), g(Q[3], z1), g(Q[0], z1)], m, kier=tuple(rama.wek(-t, 0.0))); S.lico([g(Q[1], z0), g(Q[2], z0), g(Q[2], z1), g(Q[1], z1)], m, kier=tuple(rama.wek(t, 0.0)))
            if nsp: S.lico([g(q, z0) for q in Q], m, kier=tuple(rama.wek((0, 0), -1.0)))


def kroksztyny(S, P, d, z1, gl=.62, h=.34, szer=.24, odstep=1.1, m='kamien', zamk=False):
    """Wsporniki pod płytą gzymsu: esowaty bok, zaokrąglony przód."""
    P = np.asarray(P, float); K = np.vstack([P, P[:1]]) if zamk else P; b = np.array([(0, -1.0), (.22, -.95), (.62, -.54), (1.0, -.42), (1.0, 0), (0, 0)]) * (gl, h)
    for a, e in zip(K, K[1:]):
        L = np.linalg.norm(e - a)
        if L < odstep: continue
        t = (e - a) / L; n = np.array((t[1], -t[0])); ile = max(1, int(round(L / odstep)))
        for i in range(ile):
            c = a + t * L * (i + .5) / ile; g = lambda q, s: np.array([(*(c + t * s * szer / 2 + n * (d + u)), z1 + v) for u, v in q]); L0, L1 = g(b, -1), g(b, 1); S.grupa(); S.lico(L0, m, kier=(*-t, 0)); S.lico(L1, m, kier=(*t, 0)); S.plat([L0[:-1], L1[:-1]], m, kier=(*n, -.8))


def gzyms_glowny(d=0.0, z=0.0, h=1.7, w=.95, m='kamien', mz='zloto-okucia', dok=2):
    """Belkowanie: architraw w dwóch pasach, fryz, gzyms. Zwraca (profil, wysokość spodu ząbków, wysokość spodu płyty, wysunięcie płyty)."""
    if not dok: return [(d, z, m), (d + .06, z + h * .30, m), (d + .06, z + h * .70, m), (d + w, z + h * .76, m), (d + w, z + h, m), (d - .2, z + h + .04)], z + h * .6, z + h * .7, w - .12
    k = 4 if dok > 1 else 1; a, b, c = z + h * .15, z + h * .29, z + h * .54; p = [(d, z, m), (d + .05, z, m), (d + .05, a, m), (d + .09, a, m), (d + .09, b - .03, mz), (d + .14, b - .02, mz), (d + .14, b + .02, m), (d + .03, b + .03, m), (d + .03, c, m)]
    if dok: p += [(d + .06, c, mz), (d + .06, c + .05, m), (d + .10, c + .05, m), (d + .10, c + .05 + h * .11, m), *zmat(luk(d + .10, c + .05 + h * .11, d + .24, c + .05 + h * .18, True, k), m)]
    zp = c + .05 + h * .18 if dok else z + h * .74; p += [(d + (.24 if dok else .03), zp, m), (d + w - .12, zp + (.0 if dok else .06), m), (d + w - .12, zp + h * .105, mz), (d + w - .10, zp + h * .115, m), *zmat(luk(d + w - .10, zp + h * .115, d + w, z + h - .05, False, k), m), (d + w, z + h - .02, m), (d + w - .02, z + h, m), (d - .2, z + h + .04)]; return p, c + .05, zp, w - .12


# ------------------------------------------------------------------------------------------------ okna

def rama_luku(w, h, luk_=True, n=14):
    """Obrys otworu okiennego: szerokość w, wysokość h, u góry półkole. Początek w środku progu, od prawego dolnego narożnika w górę i w lewo."""
    if not luk_: return np.array([(w / 2, 0), (w / 2, h), (-w / 2, h), (-w / 2, 0)], float)
    t = np.linspace(0, PI, n + 1); return np.vstack([[(w / 2, 0)], np.stack([w / 2 * np.cos(t), h - w / 2 + w / 2 * np.sin(t)], 1), [(-w / 2, 0)]])


def zgaszone(c, ile, szk='okno-pokoj'):
    """Szkło okna w punkcie `c`: część `ile` okien jest ciemna na każdym poziomie szczegółu, żeby fasada nie świeciła mocniej niż szyldy."""
    v = math.sin(round(c[0], 1) * 12.9898 + round(c[1], 1) * 78.233 + round(c[2], 1) * 37.719) * 43758.5453; return 'okno-zgaszone' if v - math.floor(v) < ile else szk


def okno(S, c, kier, w, h, szk='okno', m='kamien', mr='zloto-okucia', dok=2, luk_=True, front=None, prog=True, szer=.30, gleb=.22, szprosy=(2, 3), klucz=True, zebra=True):
    """Okno pałacowe: tafla cofnięta w murze, obramienie z profilu, próg na wspornikach, zwornik; `front`: 'trojkat' albo 'luk' nad gzymsem okna.
    Szklana tafla zostaje jednym polem z UV 0…1, szprosy i rama z bliska są osobną bryłą."""
    gleb = gleb if dok else 0.0      # z daleka tafla leży w licu, bo ościeża nie ma
    r = Rama(c, kier); nl = 10 if dok > 1 else 8 if dok else 5; O = rama_luku(w, h, luk_, nl); nn = tuple(r.n); T = r.pkt(O, np.full(len(O), -gleb)); S.grupa(); S.lico(T, szk, kier=nn)
    if gleb > .03: S.lico(r.pkt([(-w / 2, 0), (w / 2, 0), (w / 2, 0), (-w / 2, 0)], [0, 0, -gleb, -gleb]), m, kier=tuple(r.u))      # dno wnęki, bez niego nad parapetem prześwituje wnętrze
    if dok < 2:
        g = .10; wyciag(S, O, [(szer, 0, m), (szer, g, m), (0, g, m), (0, -gleb)] if dok else [(szer, g, m), (0, g, m), (0, -gleb)][:2 if not dok else 3], rama=r, zamk=False)
        if not dok: return
        b = w / 2 + szer + .06; P4 = lambda x0, x1, z0, z1, d: (S.lico(r.pkt([(x0, z0), (x1, z0), (x1, z1), (x0, z1)], np.full(4, d)), m, kier=nn), S.lico(np.vstack([r.pkt([(x0, z1), (x1, z1)], [d, d]), r.pkt([(x1, z1), (x0, z1)], [0, 0])]), m, kier=tuple(r.u)), S.lico(np.vstack([r.pkt([(x0, z0), (x1, z0)], [0, 0]), r.pkt([(x1, z0), (x0, z0)], [d, d])]), m, kier=tuple(-r.u)))
        if prog: P4(-b, b, -.16, 0, .24)
        if front:
            z0 = h + szer + .08; e = b + .10; P4(-e, e, z0, z0 + .22, .34); t = np.linspace(0, PI, 7); W = np.array([(e, z0 + .22), (0, z0 + .30 + b * .46), (-e, z0 + .22)]) if front == 'trojkat' else np.stack([e * np.cos(t), z0 + .22 + b * .42 * np.sin(t)], 1); S.lico(r.pkt(W, np.full(len(W), .30)), m, kier=nn); wyciag(S, W, [(0, 0, m), (0, .30)], rama=r, zamk=False)
        return
    p = [(szer, 0, m), (szer, .11, m), (szer * .64, .13, m), (szer * .56, .09, m), (szer * .26, .112, mr), (0, .10, m), (0, -gleb)] if dok > 1 else [(szer, 0, m), (szer, .11, m), (szer * .26, .10, mr), (0, .10, m), (0, -gleb)]
    wyciag(S, O, p, rama=r, zamk=False, konce=(True, True))
    if dok > 1:
        b = .075; wyciag(S, O, [(-b, -gleb + .07, mr), (-b, -gleb, None), (-b - .1, -gleb)][:0] or [(0, -gleb + .07, mr), (-b + .012, -gleb + .07, mr), (-b, -gleb + .058, mr), (-b, -gleb)], rama=r, zamk=False); belka = lambda p0, p1, g: S.belka(tuple(r.pkt([p0], [-gleb + .03])[0]), tuple(r.pkt([p1], [-gleb + .03])[0]), g, .06, mr); hs = h - (w / 2 if luk_ else 0); belka((-w / 2, .05), (w / 2, .05), .10)
        for i in range(1, szprosy[0]): x = -w / 2 + w * i / szprosy[0]; belka((x, 0), (x, h - (.02 if not luk_ else w / 2 - math.sqrt(max(w * w / 4 - x * x, 0)))), .05)
        for i in range(1, szprosy[1] + 1): z = hs * i / szprosy[1]; belka((-w / 2, z), (w / 2, z), .05 if i < szprosy[1] else .08) if z < h - .1 else None
        if luk_:
            for q in (PI / 4, 3 * PI / 4): belka((.0, hs), (w / 2 * math.cos(q), hs + w / 2 * math.sin(q)), .045)
    if prog:
        b = w / 2 + szer + .06
        wyciag(S, [(-b, -.16), (b, -.16), (b, 0), (-b, 0)], [(0, 0, m), (0, .20, m), (-.02, .24, None), (-.40, .24)], rama=r, zamk=True); S.lico(r.pkt([(-b + .02, -.14), (b - .02, -.14), (b - .02, -.02), (-b + .02, -.02)], np.full(4, .24)), m, kier=nn)
        if dok > 2: [wyciag(S, [(e * (w / 2 + szer * .5) - .09, -.48), (e * (w / 2 + szer * .5) + .09, -.48), (e * (w / 2 + szer * .5) + .09, -.16), (e * (w / 2 + szer * .5) - .09, -.16)], [(-.03, 0, m), (-.03, .06, m), (0, .16, m), (-.02, .18, m), (-.09, .18)], rama=r, zamk=True) for e in (-1, 1)]
    if klucz and luk_:
        a, b2, z0, z1 = .13, .20, h - .10, h + szer + .12; Q = [(-a, z0), (a, z0), (b2, z1), (-b2, z1)]; wyciag(S, Q, [(0, 0, m), (0, .20, m), (-.025, .225, None), (-.4, .225)], rama=r, zamk=True); S.lico(r.pkt(np.array([(-a + .02, z0 + .025), (a - .02, z0 + .025), (b2 - .025, z1 - .025), (-b2 + .025, z1 - .025)]), np.full(4, .225)), m, kier=nn)
    if front:
        b, z0 = w / 2 + szer + .10, h + szer + .08; wyciag(S, [(-b, z0), (b, z0), (b, z0 + .14), (-b, z0 + .14)], [(0, 0, m), (0, .15, m)], rama=r, zamk=True); S.lico(r.pkt([(-b, z0), (b, z0), (b, z0 + .14), (-b, z0 + .14)], np.full(4, .15)), m, kier=nn)
        k = 3 if dok > 1 else 1; zg = z0 + .14; e = b + .12; G = [(-.19, 0, m), (-.19, .20, m), *zmat(luk(-.19, .20, -.10, .32, False, k), m), (-.10, .36, mr), (-.03, .38, mr), (0, .41, m), (-.01, .43, m), (-.05, .44, m), (-.05, 0)]
        poz = [(0, 0, m), (0, .20, m), *zmat(luk(0, .20, .09, .32, True, k), m), (.09, .38, m), (.07, .40, m), (0, .40)]; wyciag(S, [(-b, zg - .02), (b, zg - .02)][::1], [(0, 0, None), (.0, .36, None), (0, .36)], rama=r, zamk=False) if False else None
        wyciag(S, [(-e, zg), (e, zg), (e, zg + .10), (-e, zg + .10)], [(0, 0, m), (0, .38, m), (-.02, .40, None), (-.4, .40)], rama=r, zamk=True); S.lico(r.pkt([(-e + .02, zg + .02), (e - .02, zg + .02), (e - .02, zg + .08), (-e + .02, zg + .08)], np.full(4, .40)), m, kier=nn); zg += .10; hs = b * (.44 if front == 'trojkat' else .40)
        W = np.array([(e, zg + .19), (0, zg + .19 + hs), (-e, zg + .19)]) if front == 'trojkat' else np.stack([e * np.cos(np.linspace(0, PI, nl + 1)), zg + .19 * 1 + hs * np.sin(np.linspace(0, PI, nl + 1))], 1)
        wyciag(S, W, [(q[0], q[1], *q[2:]) for q in reversed([(-.05, 0), (-.05, .44, m), (-.01, .43, m), (0, .41, m), (-.03, .38, mr), (-.10, .36, mr), (-.19, .20, m), (-.19, .06, m)])][:0] or [(0, .0, m), (0, .41, m), (-.02, .43, m), (-.06, .43, mr), (-.08, .38, mr), (-.13, .36, m), (-.19, .22, m), (-.19, .10)], rama=r, zamk=False, konce=(True, True)); S.lico(r.pkt(np.vstack([W, [(-e, zg - .01), (e, zg - .01)]]) * (.985, 1) - (0, .04), np.full(len(W) + 2, .11)), m, kier=nn)


def mur(S, r, x0, x1, z0, z1, otwory, m='kamien', dok=2, d=0.0):
    """Ściana z prawdziwymi otworami; otwory: [(środek x, próg z, szerokość, wysokość, czy łuk)…] od lewej. r — płaszczyzna ściany."""
    nn = tuple(r.n); q = lambda P: S.lico(r.pkt(P, np.full(len(P), d)), m, kier=nn); S.grupa(); x = x0
    for xc, zp, w, h, luk_ in sorted(otwory):
        a, b = xc - w / 2, xc + w / 2
        if a - x > 1e-4: q([(x, z0), (a, z0), (a, z1), (x, z1)])
        if zp - z0 > 1e-4: q([(a, z0), (b, z0), (b, zp), (a, zp)])
        O = rama_luku(w, h, luk_, 12 if dok > 1 else 8 if dok else 5)[1:-1] + (xc, zp)
        for A0, B0 in zip(O, O[1:]):
            if z1 - max(A0[1], B0[1]) > 1e-4: q([tuple(B0), tuple(A0), (A0[0], z1), (B0[0], z1)])
        x = b
    if x1 - x > 1e-4: q([(x, z0), (x1, z0), (x1, z1), (x, z1)])


def boniowanie(S, r, x0, x1, z0, z1, rzad=.84, m='kamien', dok=2, gr=.10, spoina=.035, przewiaz=0.0):
    """Pas ciosów na filarze: każdy rząd to osobny kamień ze ściętymi krawędziami. r — płaszczyzna ściany (`Rama`), x wzdłuż, z w górę."""
    if dok < 2: Q = [(x0, z0), (x1, z0), (x1, z1), (x0, z1)]; wyciag(S, Q, [(0, 0, m), (0, gr, m), (-.1, gr)], rama=r, zamk=True) if dok else None; S.lico(r.pkt(Q, np.full(4, gr if dok else .02)), m, kier=tuple(r.n)); return
    n = max(1, int(round((z1 - z0) / rzad))); h = (z1 - z0) / n
    for i in range(n):
        e = przewiaz * (1 if i % 2 else -1); a, b, c, d = x0 - max(e, 0) * 0 + (przewiaz if e < 0 else 0), x1 - (przewiaz if e < 0 else 0), z0 + i * h + spoina / 2, z0 + (i + 1) * h - spoina / 2; f = .035; Q = [(a, c), (b, c), (b, d), (a, d)]; wyciag(S, Q, [(0, 0, m), (0, gr - f, m), (-f, gr, None), (-f - .4, gr)], rama=r, zamk=True); S.lico(r.pkt([(a + f, c + f), (b - f, c + f), (b - f, d - f), (a + f, d - f)], np.full(4, gr)), m, kier=tuple(r.n))


def pilaster(S, r, x, z0, z1, w=.80, gr=.20, m='kamien', mz='zloto-okucia', dok=2):
    """Pilaster: baza, trzon z zagłębioną płyciną, spłaszczony kapitel z liśćmi i wolutami."""
    hb, hk = .42, .95; Q = lambda b, a0, a1: [(x - b, a0), (x + b, a0), (x + b, a1), (x - b, a1)]; w2 = w / 2; nn = tuple(r.n)
    pudlo = lambda b, a0, a1, g, f=.02: (wyciag(S, Q(b, a0, a1), [(0, 0, m), (0, g - f, m), (-f, g, None), (-f - .4, g)] if dok > 1 else [(0, 0, m), (0, g, m), (-.1, g)][:2] + [(0, g)], rama=r, zamk=True), S.lico(r.pkt([(x - b + (f if dok > 1 else 0), a0 + (f if dok > 1 else 0)), (x + b - (f if dok > 1 else 0), a0 + (f if dok > 1 else 0)), (x + b - (f if dok > 1 else 0), a1 - (f if dok > 1 else 0)), (x - b + (f if dok > 1 else 0), a1 - (f if dok > 1 else 0))], np.full(4, g)), m, kier=nn))
    if dok < 2:
        def pud(b, a0, a1, g, mt, gora=True): S.lico(r.pkt([(x - b, a0), (x + b, a0), (x + b, a1), (x - b, a1)], np.full(4, g)), mt, kier=nn); [S.lico(np.vstack([r.pkt([(x + e * b, a0), (x + e * b, a1)], [0, 0]), r.pkt([(x + e * b, a1), (x + e * b, a0)], [g, g])]), mt, kier=tuple(r.r * e)) for e in (-1, 1)]; (S.lico(np.vstack([r.pkt([(x - b, a1), (x + b, a1)], [g, g]), r.pkt([(x + b, a1), (x - b, a1)], [0, 0])]), mt, kier=tuple(r.u)) if gora else None)
        if not dok: pud(w2, z0, z1, gr, m, False); return
        pud(w2 + .08, z0, z0 + hb, gr + .06, m); pud(w2, z0 + hb, z1 - hk, gr, m, False); pud(w2 + .05, z1 - hk, z1 - .16, gr + .08, mz, False); pud(w2 + .16, z1 - .16, z1, gr + .16, m, False); return
    pudlo(w2 + .10, z0, z0 + hb * .5, gr + .10); pudlo(w2 + .05, z0 + hb * .5, z0 + hb, gr + .05); a0, a1 = z0 + hb, z1 - hk
    if dok < 2: pudlo(w2, a0, a1, gr)
    else:
        b = .13; I = [(x - w2 + b, a0 + .30), (x + w2 - b, a0 + .30), (x + w2 - b, a1 - .22), (x - w2 + b, a1 - .22)]; O = Q(w2, a0, a1); wyciag(S, O, [(0, 0, m), (0, gr - .02, m), (-.02, gr, None), (-.4, gr)], rama=r, zamk=True); o2 = np.array(Q(w2 - .02, a0 + .02, a1 - .02)); I = np.array(I); S.plat([r.pkt(o2, np.full(4, gr)), r.pkt(I, np.full(4, gr)), r.pkt(I, np.full(4, gr - .0)) + 0, r.pkt(I + [(.03, .03), (-.03, .03), (-.03, -.03), (.03, -.03)], np.full(4, gr - .045))], m, kier=nn, zj=True, gl=False); S.lico(r.pkt(I + [(.03, .03), (-.03, .03), (-.03, -.03), (.03, -.03)], np.full(4, gr - .045)), m, kier=nn)
    z = z1 - hk; pudlo(w2 - .03, z, z1 - .16, gr - .02); pudlo(w2 + .16, z1 - .15, z1, gr + .16); pudlo(w2 + .02, z - .01, z + .07, gr + .03)
    for rz, (za, hh, X) in enumerate(((.07, .36, (-.22, .22)), (.26, .42, (-.38, 0, .38)))):
        for q in X:
            k = 4 if dok > 1 else 3; t = np.linspace(0, 1, k + 1); b = w * .19 * np.array([.62, .95, 1.0, .86, .58, .14])[np.round(t * 5).astype(int)]; zz = z + za * hk / .95 + hh * (t - .2 * np.maximum(t - .72, 0) / .28); g = gr - .01 + .03 * rz + .17 * t ** 2.6; G = np.array([r.pkt([(x + q * w + e * bb, h_) for e in (-1, 0, 1)], [gg - .012 * abs(e) for e in (-1, 0, 1)]) for bb, h_, gg in zip(b, zz, g)]); S.plat(G, mz, kier=nn)
    for e in (-1, 1): c = r.pkt([(x + e * (w2 + .05), z1 - .30)], [gr + .08])[0]; _slimak(S, tuple(c), tuple(r.n), .12, .22, mz, min(dok, 1.5), (1,))


# ------------------------------------------------------------------------------------------------ dach, kopuła, drobiazgi

def rabki(S, linie, m='patyna', w=.05, h=.07):
    """Rąbki stojące blachy: niskie grzbiety po łamanych; linie: [(punkty, normalne)…]."""
    for P, N in linie:
        P, N = np.asarray(P, float), np.asarray(N, float); T = jedn(np.gradient(P, axis=0)); B = jedn(np.cross(T, N)); S.plat([P - B * w, P + N * h, P + B * w], m, kier=tuple(N.mean(0)))


def zarowka(S, c, kier, r, faza, m='mosiadz', dok=2, q=None):
    """Żarówka: mosiężna miseczka i bańka. `faza` = numer w biegu światła (materiał gasi co trzecią), `q` — ile boków, gdy podchodzi się blisko."""
    n = jedn(A(*kier)); u = jedn(np.cross(n, (0, 0, 1) if abs(n[2]) < .9 else (1, 0, 0))); R = np.stack([u, np.cross(n, u), n], 1); q = (q or 7) if dok > 1 else 4
    with S.wstaw(tuple(c), R=R):
        if dok > 1: tocz(S, 0, 0, [(r * 1.55, 0, m), (r * .95, r * .50)], q)      # z ulicy sama bańka: miseczka ma tam piksel
        a = np.array([0, .30, 1.0]) * PI / 2 if dok > 1 and q > 5 else np.linspace(0, PI / 2, 2); prof = [(r * math.cos(t), r * .45 + r * 1.0 * math.sin(t)) for t in a]; k = np.arange(q) * 2 * PI / q; gr = S.grupa(); uvb = lambda p: ((faza % 60 + .5 + .24 * p[0] / r) / 60, .5 + .24 * p[1] / r)      # środek bańki biały, brzeg ciepły: materiał liczy to z odległości od środka pola
        for (r0, z0), (r1, z1) in zip(prof, prof[1:]):
            for i in range(q): j = (i + 1) % q; W = [(r0 * math.cos(k[i]), r0 * math.sin(k[i]), z0), (r0 * math.cos(k[j]), r0 * math.sin(k[j]), z0), (r1 * math.cos(k[j]), r1 * math.sin(k[j]), z1), (r1 * math.cos(k[i]), r1 * math.sin(k[i]), z1)]; S.lico(W, 'zarowka', grupa=gr, uv=[uvb(p) for p in W], nor=[(p[0], p[1], p[2] - r * .45) for p in W])


def rzad_zarowek(S, P, kier, odstep, r, faza0=0, zamk=False, dok=2, m='mosiadz', q=None):
    """Żarówki co `odstep` wzdłuż łamanej 3D; `kier` — kierunek świecenia albo funkcja punktu. Zwraca następny numer w biegu."""
    P = np.asarray(P, float); K = np.vstack([P, P[:1]]) if zamk else P; d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(K, axis=0), axis=1))]; ile = max(1, int(round(d[-1] / odstep)))
    for i in range(ile): t = (i + .5) / ile * d[-1]; c = np.array([np.interp(t, d, K[:, a]) for a in range(3)]); zarowka(S, c, kier(c) if callable(kier) else kier, r, faza0 + i, m, dok, q)
    return faza0 + ile


def kula(S, c, r, m, n=20, k=10, sz=1.0):
    """Kula albo elipsoida obrotowa."""
    t = np.linspace(-PI / 2, PI / 2, k + 1); tocz(S, c[0], c[1], [(r * math.cos(a), c[2] + r * sz * math.sin(a), m) for a in t], n)


# ------------------------------------------------------------------------------------------------ dachy

def krzywa_kopuly(r, h, n, r1=0.0, wyk=2.0, cebula=0.0):
    """Profil kopuły [(promień, wysokość)…] od gzymsu do latarni; cebula > 0 wybrzusza dół. Punkty co równy kąt, bo przy szczycie profil biegnie prawie poziomo."""
    f = np.sin(np.linspace(0, PI / 2, n + 1)); R = r1 + (r - r1) * np.maximum(1 - f ** wyk, 0) ** (1 / wyk); R = R * (1 + cebula * np.sin(PI * np.minimum(f * 1.55, 1)) ** 1.3); return np.stack([R, h * f], 1)


def kopula(S, x, y, z, prof, n, m='blacha', mz='zloto-okucia', zebra=8, rabkow=40, dok=2, kwadrat=0.0, zeb=.30, m2=None, linia_='obrys'):
    """Kopuła z blachy: gładka powłoka, rąbki stojące, szerokie złote żebra z wałkiem. prof — `krzywa_kopuly`; kwadrat > 0: plan zaokrąglonego kwadratu."""
    from siatka import owal
    prof = np.asarray(prof, float); e = 2 + kwadrat; jr = owal(1, 1, n, e); G = np.array([[(x + r * p[0], y + r * p[1], z + h) for p in jr] for r, h in prof]); pas = lambda i, j: (m2 if m2 and i >= len(prof) - 2 else m); S.plat(G, pas, od=(x, y, z - 2), zj=True)
    T = np.gradient(prof, axis=0); Np = jedn(np.stack([T[:, 1], -T[:, 0]], 1))
    def linia(t): p = owal(1, 1, 720, e)[int(round(t / (2 * PI) * 720)) % 720]; d = jedn(p); return np.array([(x + r * p[0], y + r * p[1], z + h) for r, h in prof]), np.array([(a * d[0], a * d[1], b) for a, b in Np])
    k = len(prof) if dok > 1 else None
    if dok > 1 and rabkow: rabki(S, [tuple(q[::2] for q in linia(2 * PI * (i + .5) / rabkow)) for i in range(rabkow)], m, .035, .075)
    for i in range(zebra):
        P, N = linia(2 * PI * i / zebra); B = jedn(np.cross(np.gradient(P, axis=0), N)); w = np.linspace(1, .5, len(P))[:, None] * zeb * (1 if dok else 1.3)
        if dok > 1: S.plat([P - B * w, P - B * w * .80 + N * .12, P + N * .245, P + B * w * .80 + N * .12, P + B * w], mz, kier=tuple(N[len(N) // 3]))
        else: S.plat([P - B * w, P + N * .16, P + B * w], mz, kier=tuple(N[len(N) // 3]), gl=False)
        if linia_: q = np.minimum(w, .5 * zeb) * 0 + (.035 if dok > 1 else .06 if dok else .075); g = .255 if dok > 1 else .20 if dok else .30; S.plat([P + N * g - B * q, P + N * g + B * q], linia_, kier=tuple(N[len(N) // 3]), gl=False)      # nocą cienka linia światła rysuje kształt kopuły


def mansarda(S, P, z, h, m='blacha', mz='zloto-okucia', dok=2, cof=(1.1, 3.0), gorny='blacha-2', grzebien=True):
    """Dach mansardowy na obrysie P: wklęsły dolny spad z rąbkami, pas na załamaniu, płaska góra z grzebieniem."""
    from siatka import odsun
    P = np.asarray(P, float); n = 7 if dok > 1 else 4 if dok else 2; t = np.linspace(0, 1, n); d = -cof[0] * (1.55 * t - .55 * t ** 2); zz = z + h * .80 * t; prof = [(a, b, m) for a, b in zip(d, zz)]; zk = z + h * .80
    prof += [(d[-1] + .10, zk, m), (d[-1] + .16, zk + .06, mz), (d[-1] + .16, zk + .20, mz), (d[-1] + .06, zk + .26, m), (-cof[1], z + h)]; wyciag(S, P, prof, zamk=True); R = odsun(P, -cof[1]); S.lico(np.c_[R, np.full(len(R), z + h)], gorny, kier=(0, 0, 1))
    if dok > 1:
        K = np.vstack([P, P[:1]])
        for a, b in zip(K, K[1:]):
            L = np.linalg.norm(b - a); u = (b - a) / L; nn = np.array((u[1], -u[0])); ile = max(1, int(round(L / 1.5))); lin = []
            for i in range(1, ile):
                s = L * i / ile; T_ = np.array([(*(a + u * s + nn * q), w) for q, w in zip(d, zz) if -q < s + .02 and -q < L - s + .02])
                if len(T_) > 1: g = np.gradient(T_, axis=0); N_ = jedn(np.cross((*u, 0), g)); lin.append((T_[::2], N_[::2]) if len(T_) > 5 else (T_, N_))
            rabki(S, lin, m, .03, .06)
    if grzebien and dok:
        R2 = odsun(P, -cof[1] - .15); K = np.vstack([R2, R2[:1]])
        for a, b in zip(K, K[1:]):
            L = np.linalg.norm(b - a); u = (b - a) / L; S.belka((*a, z + h + .10), (*b, z + h + .10), .10, .16, mz); od = 2.3
            for i in range(int(L / od)): c = a + u * (i + .5) * od; (tocz(S, c[0], c[1], [(.045, z + h + .18, mz), (.025, z + h + .42, mz), (.075, z + h + .52, mz), (.02, z + h + .62, mz), (0, z + h + .78)], 4) if dok > 1 else S.obrotowa(c[0], c[1], [(.09, z + h + .18, mz), (0, z + h + .75)], 3))


def lukarna(S, x, y, z, w=1.5, h=2.2, gl=2.2, m='kamien', dok=2, kier=-1):
    """Lukarna: kamienna oprawa z okienkiem, łukowy naczółek, daszek z blachy cofnięty w połać. (x, y) — środek lica przy połaci."""
    s = kier; b = w / 2 + .34; r = Rama((x, y, z), (0, s, 0)); y1 = y - s * gl
    if not dok: S.lico(r.pkt([(-b, 0), (b, 0), (b, h), (0, h + b * .7), (-b, h)], np.zeros(5)), m, kier=(0, s, 0)); S.lico(r.pkt([(-w / 2, .5), (w / 2, .5), (w / 2, h - .2), (-w / 2, h - .2)], np.full(4, .03)), 'okno-pokoj', kier=(0, s, 0)); S.plat([[(x - b, y, z), (x - b, y, z + h), (x, y, z + h + b * .7), (x + b, y, z + h), (x + b, y, z)], [(x - b, y1, z), (x - b, y1, z + h), (x, y1, z + h + b * .7), (x + b, y1, z + h), (x + b, y1, z)]], lambda i, j: m if j in (0, 3) else 'blacha', od=(x, (y + y1) / 2, z), gl=False); return
    S.lico([(x - b, y, z), (x - b, y1, z), (x - b, y1, z + h), (x - b, y, z + h)], m, kier=(-1, 0, 0)); S.lico([(x + b, y, z), (x + b, y1, z), (x + b, y1, z + h), (x + b, y, z + h)], m, kier=(1, 0, 0)); n = 12 if dok > 1 else 6; t = np.linspace(0, PI, n + 1); O = np.vstack([[(b, h)], np.stack([b * np.cos(t), h + b * .55 * np.sin(t)], 1), [(-b, h)]])
    mur(S, r, -b, b, 0, h, [(0, .55, w, h - .75, False)], m, dok); okno(S, (x, y, z + .55), (0, s, 0), w, h - .75, 'okno-pokoj', m, dok=min(dok, 1) if dok < 2 else 2, luk_=False, szer=.20, gleb=.16, szprosy=(2, 2), prog=dok > 1)
    S.lico(r.pkt(O[1:-1], np.zeros(len(O) - 2)), m, kier=(0, s, 0)); wyciag(S, np.stack([(b + .10) * np.cos(t), h + (b * .55 + .10) * np.sin(t)], 1), [(0, -gl, 'blacha'), (0, .12, 'zloto-okucia'), (0, .20, m), (-.06, .23, m), (-.14, .12, m), (-.14, 0)], rama=r, zamk=False)
    if dok > 1: S.obrotowa(x, y + s * .06, [(.0, z + h + .22, 'zloto-okucia'), (.17, z + h + .30, 'zloto-okucia'), (.17, z + h + .40, 'zloto-okucia'), (0, z + h + .48)], 10)


def esownica(S, r, x, y, w, h, gr=.6, bok=1, m='kamien', mt='kamien-2', dok=2):
    """Kamienna esownica przy szczycie: na dole duża spirala na zewnątrz, u góry mała zwinięta przy ścianie. (x, y) — dolny róg przy ścianie, `bok` 1 rysuje w prawo."""
    k = 1 if dok > 1 else .5 if dok else .3; R1, R2 = h * .27, h * .15; C1, C2 = np.array((w - R1, R1)), np.array((R2 * 1.05, h - R2)); sp = lambda C, R, a0, a1, r0, n: np.array([C + (r0 + (R - r0) * t) * np.array((math.cos(a0 + (a1 - a0) * t), math.sin(a0 + (a1 - a0) * t))) for t in np.linspace(0, 1, max(4, int(n * k)))])
    A1 = sp(C1, R1, PI * .5 + 2 * PI * 1.35, PI * .62, R1 * .18, 26); B1 = np.array([C2 + (R2 - (R2 * .80) * t) * np.array((math.cos(-PI * .42 + 2 * PI * 1.2 * t), math.sin(-PI * .42 + 2 * PI * 1.2 * t))) for t in np.linspace(0, 1, max(4, int(20 * k)))])
    p0, p1 = A1[-1], B1[0]; t0, t1 = jedn(A1[-1] - A1[-2]), jedn(B1[1] - B1[0]); L = np.linalg.norm(p1 - p0) * 1.15; q = np.linspace(0, 1, max(4, int(14 * k)))[1:-1, None]; M = (2 * q ** 3 - 3 * q ** 2 + 1) * p0 + (q ** 3 - 2 * q ** 2 + q) * L * t0 + (-2 * q ** 3 + 3 * q ** 2) * p1 + (q ** 3 - q ** 2) * L * t1
    P = np.vstack([A1, M, B1]); T = jedn(np.gradient(P, axis=0)); N = np.stack([-T[:, 1], T[:, 0]], 1); b = h * .032 * np.minimum(1, np.linspace(0, 6, len(P)) + .45)[:, None] * np.minimum(1, np.linspace(6, 0, len(P)) + .45)[:, None]; swiat = lambda Q, d: r.pkt(np.array((x, y)) + Q * (bok, 1), np.full(len(Q), d))
    for s in (-1, 1): [S.lico([swiat(P + N * b * s, gr)[i], swiat(P + N * b * s, gr)[i + 1], swiat(P + N * b * s, 0)[i + 1], swiat(P + N * b * s, 0)[i]], m, kier=tuple(r.wek(((N[i] + N[i + 1]) * s * (bok, 1))[None], np.zeros(1))[0])) for i in range(len(P) - 1)]
    S.plat([swiat(P - N * b, gr), swiat(P + N * b, gr)], m, kier=tuple(r.n), gl=False); F = np.vstack([[(0, 0)], [(C1[0], 0)], sp(C1, R1, -PI / 2, PI * .62, R1, 14), M, [(R2 * 1.2, h - R2 * 1.9)], [(0, h - R2)]]); F = F if bok > 0 else F[::-1]; S.grupa(); S.lico(swiat(F, gr * .55), mt, kier=tuple(r.n))


def oculus(S, c, kier, r=.62, gl=0.0, m='kamien', mz='zloto-okucia', szk='okno-pokoj', dok=2, plaszcz='blacha'):
    """Okrągłe okienko w kamiennej obręczy; gl > 0 — obręcz wystaje z połaci na blaszanej szyi i sięga `gl` metrów w głąb."""
    from siatka import owal
    R = Rama(c, kier); O = owal(r, r, 20 if dok > 1 else 10 if dok else 6, 2); S.grupa(); S.lico(R.pkt(O, np.full(len(O), .03)), szk, kier=tuple(R.n)); wyciag(S, O, ([(.24, -gl, plaszcz)] if gl else []) + [(.24, 0, m), (.24, .10, m), (.10, .15, mz), (0, .10, m), (0, .02)], rama=R, zamk=True)


def wazon(S, x, y, z, h=1.5, m='kamien', dok=2):
    """Kamienna waza na cokole balustrady."""
    r = h * .30; p = [(r * .62, 0, m), (r * .62, h * .05, m), (r * .36, h * .10, m), (r * .28, h * .17, m), (r * .40, h * .22, m), (r * .92, h * .38, m), (r * 1.0, h * .52, m), (r * .88, h * .64, m), (r * .70, h * .70, m), (r * .74, h * .74, m), (r * 1.06, h * .80, m), (r * 1.10, h * .83, m), (r * .84, h * .85, m), (r * .5, h * .92, m), (r * .16, h * .95, 'zloto-okucia'), (r * .22, h * .99, 'zloto-okucia'), (0, h * 1.06)]
    tocz(S, x, y, p, 10 if dok > 1 else 5, z=z) if dok > 1 else S.obrotowa(x, y, [(r * .62, z, m), (r * .30, z + h * .17, m), (r, z + h * .5, m), (r * .74, z + h * .72, m), (r * 1.08, z + h * .82, m), (r * .2, z + h * .95, m), (0, z + h * 1.06)], 7) if dok else S.obrotowa(x, y, [(r * .5, z, m), (r, z + h * .5, m), (0, z + h)], 5)


# ------------------------------------------------------------------------------------------------ plac: schody, kandelabry, znaki

def stopnie(S, P, z0, ile, h, gl, m='marmur', dok=2, zamk=True):
    """Schody dookoła obrysu P (górny stopień): każdy kolejny w dół wystaje o `gl`; nosek zaokrąglony."""
    for i in range(ile):
        d = gl * i; zt = z0 - h * i; g = -gl if i else -.02
        if dok > 1: wyciag(S, P, [(d - .02, zt - h, m), (d - .02, zt - .07, m), *zmat(wal(d - .02, zt - .07, zt, .035, 4), m), (d - .06, zt, m), (d + g - .02, zt)], zamk=zamk, konce=(not zamk, not zamk))
        else: wyciag(S, P, [(d, zt - h, m), (d, zt, m), (d + g, zt)], zamk=zamk, konce=(not zamk, not zamk))


def kandelabr(B, S, x, y, z=.12, h=4.6, dok=2, plama=6.0, ramion=4, m='zloto-okucia', cokol='kamien'):
    """Stylowa latarnia: kamienny cokół, toczony słup, mleczne kule na ramionach i jedna w środku; pod nią krąg światła."""
    import czesci as C
    if plama: C.krag_swiatla(S, x, y, plama, z)
    q = .42; blok(S, x - q, x + q, y - q, y + q, z, z + .16, .02, cokol, dok=dok); blok(S, x - q * .78, x + q * .78, y - q * .78, y + q * .78, z + .16, z + .86, .025, cokol, dok=dok); z += .86; n = 8 if dok > 1 else 5 if dok else 4; B.swiatla.append((x, y, z + h - .6, 1.0))
    if not dok: S.rura([(x, y, z), (x, y, z + h - .5)], .08, m, 3); kula(S, (x, y, z + h - .5), .55, 'lampa-cicha', 5, 3); return
    tocz(S, x, y, [(.27, 0, m), (.27, .05, m), (.14, .20, m), (.18, .42, m), (.08, .70, m), (.095, .80, m), (.060, h * .55, m), (.085, h * .58, m), (.052, h * .62, m), (.050, h - 1.22, m), (.12, h - 1.12, m), (.045, h - .98, m), (.12, h - .42)] if dok > 1 else [(.2, 0, m), (.07, .7, m), (.05, h - .4)], n, z=z)
    ku = lambda cx, cy, cz, r: kula(S, (cx, cy, cz), r, 'lampa-cicha', 10 if dok > 1 else 8 if dok else 4, 5 if dok > 1 else 4 if dok else 2)
    ku(x, y, z + h - .14, .27)
    if dok == 1:
        for i in range(ramion): a = 2 * PI * (i + .5) / ramion; S.belka((x, y, z + h - 1.15), (x + .68 * math.cos(a), y + .68 * math.sin(a), z + h - 1.22), .06, .06, m); ku(x + .68 * math.cos(a), y + .68 * math.sin(a), z + h - 1.02, .20)
    for i in range(ramion if dok > 1 else 0):
        a = 2 * PI * (i + .5) / ramion; c, s = math.cos(a), math.sin(a); t = np.linspace(0, 1, 5); R = .10 + .58 * t; Z = h - 1.12 + .30 * np.sin(PI * t * .95) - .22 * t; S.rura([(x + r * c, y + r * s, z + q_) for r, q_ in zip(R, Z)], .032, m, 3); tocz(S, x + .68 * c, y + .68 * s, [(.03, 0, m), (.11, .08, m), (.05, .11)], 5, z=z + h - 1.32); ku(x + .68 * c, y + .68 * s, z + h - 1.02, .20)


def reflektor(S, x, y, kat=0.0, dok=2, z=.12, szer=1.6, nach=27.0):
    """Reflektor fasady przy ziemi: soczewka patrzy w +Y (obrót `kat`) i `nach` stopni w górę, od ulicy widać ciemny tył oprawy.
    Ściana bierze w grze światło 4,5 m przed sobą, więc reflektor stoi dalej (8–20 m); latarnia świeci tylko w dół i muru nie oświetli."""
    a = math.radians(nach); c, s = math.cos(a), math.sin(a); zc, h, g = .40, .20, .15; Q = lambda d, w: (d * c - w * s, zc + d * s + w * c); hx = szer / 2
    with S.wstaw((x, y, z), kat):
        so = [Q(g + .002, w) for w in (-h + .03, h - .03)]; S.lico([(-hx + .04, *so[0]), (hx - .04, *so[0]), (hx - .04, *so[1]), (-hx + .04, *so[1])], 'reflektor', kier=(0, c, s))
        if not dok: S.lico([(-hx, *Q(-g, -h)), (hx, *Q(-g, -h)), (hx, *Q(-g, h)), (-hx, *Q(-g, h))], 'stal-ciemna', kier=(0, -c, -s)); return
        P = [Q(g, h), Q(g, -h), Q(-g * .35, -h), Q(-g, -h * .45), Q(-g, h * .45), Q(-g * .35, h)] if dok > 1 else [Q(g, h), Q(g, -h), Q(-g, -h), Q(-g, h)]
        for p, q in zip(P[1:], P[2:] + P[:1]): S.lico([(-hx, *p), (hx, *p), (hx, *q), (-hx, *q)], 'stal-ciemna', od=(0, *Q(0, 0)))
        for e in (-1, 1): S.lico([(e * hx, *p) for p in P], 'stal-ciemna', kier=(e, 0, 0))
        if dok < 2: S.skrzynka(-hx * .7, hx * .7, -.10, .10, 0, .24, 'stal-ciemna'); return
        w = .03                                                                # ramka soczewki, daszek, uchwyty i stopa
        for p, q in (((-hx, -h), (hx, -h + w)), ((-hx, h - w), (hx, h))): S.lico([(p[0], *Q(g + .004, p[1])), (q[0], *Q(g + .004, p[1])), (q[0], *Q(g + .004, q[1])), (p[0], *Q(g + .004, q[1]))], 'zloto-okucia', kier=(0, c, s))
        for sg in (1, -1): S.lico([(-hx, *Q(g, h)), (hx, *Q(g, h)), (hx, *Q(g + .16, h + .02)), (-hx, *Q(g + .16, h + .02))], 'stal-ciemna', kier=(0, -s * sg, c * sg))
        for e in (-1, 1): S.skrzynka(*sorted((e * (hx + .015), e * (hx + .055))), -.05, .05, .05, zc + .05, 'zloto-okucia')
        S.skrzynka(-hx - .06, hx + .06, -.12, .12, 0, .06, 'stal-ciemna')


def sciana_cienia(S, P, z0, z1, wglab=1.3, m='kamien-3'):
    """Druga, ukryta ściana w głębi pełnego budynku. Gra rzuca cień tylnymi ścianami i odsuwa go o oczko mapy cienia, więc po ciemnej stronie słońce
    prześwitywało jasną linią przy stopie muru i na parapetach. P — obrys lica przeciwnie do zegara (łamana), nie dawaj jej tam, gdzie szkło pokazuje salę."""
    G = odsun(np.asarray(P, float), -wglab, False)
    for a, b in zip(G, G[1:]):
        if np.linalg.norm(b - a) > .05: S.lico([(*a, z0), (*b, z0), (*b, z1), (*a, z1)], m, kier=(b[1] - a[1], a[0] - b[0], 0))


def znak(S, r, rodzaj, R, gr=.35, m='zloto-okucia', dok=2, mb=None):
    """Kolor karciany jak wypukła odznaka: obły brzeg i lekko wysklepione lico. r — płaszczyzna ze środkiem znaku."""
    import kasyna_czesci as K
    from siatka import odsun
    for P in K.znak(rodzaj, (40 if R >= .9 else 30) if dok > 1 else 20 if dok else 10):
        P = P * R; P = P[[i for i in range(len(P)) if np.linalg.norm(P[i] - P[i - 1]) > 1e-4]]; f = min(gr * .55, R * .12)
        if dok < 2: wyciag(S, P, [(0, 0, mb or m), (0, gr, m), (-.1, gr)][:2], rama=r, zamk=True); S.lico(r.pkt(P, np.full(len(P), gr)), m, kier=tuple(r.n)); continue
        wyciag(S, P, [(0, 0, mb or m), (0, gr - f, m), *zmat(luk(0, gr - f, -f, gr, True, 2), m)][:-1] + [(-f, gr, None), (-f - .3, gr)], rama=r, zamk=True); S.lico(r.pkt(odsun(P, -f), np.full(len(P), gr)), m, kier=tuple(r.n))
