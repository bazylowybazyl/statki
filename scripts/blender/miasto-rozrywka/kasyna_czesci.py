# -*- coding: utf-8 -*-
"""Części wspólne kasyn: podniebienia z żarówek, żetony, wachlarze kart, kolory karciane, kopuły, fontanny z tańczącymi strumieniami,
automaty za szybą. Napisów nie ma: znakiem kasyna są karty, żetony i kości.
"""
import math
import numpy as np
import czesci as C
from czesci import Z0
from siatka import A, PI, jedn, obrot, odsun, owal, z_wys, zaokr


def znak(rodzaj, n=24):
    """Kolor karciany w kwadracie −1…1: lista obrysów (przeciwnie do zegara, y w górę)."""
    t = np.linspace(0, 2 * PI, n + 1)[:-1]; serce = np.stack([.062 * 16 * np.sin(t) ** 3 * .92, .062 * (13 * np.cos(t) - 5 * np.cos(2 * t) - 2 * np.cos(3 * t) - np.cos(4 * t)) + .12], 1)[::-1]; nozka = np.array([(-.36, -.98), (.36, -.98), (.12, -.62), (.09, -.35), (-.09, -.35), (-.12, -.62)])
    if rodzaj == 'karo': return [np.stack([.74 * np.sin(t) * np.abs(np.sin(t)) ** 1.15, 1.04 * np.cos(t) * np.abs(np.cos(t)) ** 1.15], 1)[::-1]]
    if rodzaj == 'kier': return [serce]
    if rodzaj == 'pik': return [np.stack([serce[:, 0] * .92, -serce[:, 1] * .90 + .20], 1)[::-1], nozka]
    if rodzaj == 'gwiazda': return [np.array([((1.0 if i % 2 == 0 else .42) * math.sin(i * PI / 5), (1.0 if i % 2 == 0 else .42) * math.cos(i * PI / 5)) for i in range(10)])[::-1]]
    u = t[::2]; return [np.stack([x + .42 * np.sin(u), y + .42 * np.cos(u)], 1)[::-1] for x, y in ((-.44, -.12), (.44, -.12), (0, .52))] + [nozka]


CZERWONE = ('kier', 'karo')
KOLORY = ('pik', 'kier', 'trefl', 'karo')


def uklad(c, kier, gora=(0, 0, 1)):
    """Płaszczyzna znaku: środek c, kierunek lica; zwraca funkcję (x, y, wysunięcie) → punkt świata."""
    n = jedn(A(*kier)); r = jedn(np.cross(gora, n)); u = np.cross(n, r); c = A(*c); return lambda Q, d=0.0: c + np.asarray(Q, float)[:, :1] * r + np.asarray(Q, float)[:, 1:2] * u + n * d


def znak_kart(S, w, rodzaj, r, o=(0, 0), kat=0.0, gr=.25, lod=0, obrys=True, mat=None, n=None):
    """Wypukły kolor karciany promienia r w układzie `w`; czerwony żarzy się, czarny ma turkusowy obrys."""
    import klasyka as X; n = n or (46 if 0 < X.TOL[0] < .015 and r >= .7 else 22); cz = rodzaj in CZERWONE or rodzaj == 'gwiazda'; m = mat or ('zloto-sw' if rodzaj == 'gwiazda' else 'karmin' if cz else 'czern'); q, s = math.cos(kat), math.sin(kat); nn = w([(0, 0)], 1)[0] - w([(0, 0)], 0)[0]
    for P in znak(rodzaj, 10 if lod else n):
        P = P * r; P = np.stack([P[:, 0] * q - P[:, 1] * s + o[0], P[:, 0] * s + P[:, 1] * q + o[1]], 1); S.grupa(); S.lico(w(P, gr), m, kier=tuple(nn))
        if lod:                                                                 # z daleka zamiast rurki neonu jasny brzeg pod spodem
            if obrys: c = P.mean(0); S.lico(w(c + (P - c) * (1 + max(.05, r * .045) * 1.7 / max(np.linalg.norm(P - c, axis=1).mean(), .05)), gr * .6), 'linia-koral' if cz else 'linia-turkus', kier=tuple(nn))
            continue
        S.plat([w(P, 0), w(P, gr)], m, od=tuple(w(P, 0).mean(0)), zj=True, gl=False)
        if obrys: S.rura(np.vstack([w(P, gr + .02), w(P[:1], gr + .02)]), max(.05, r * .045), 'linia-koral' if cz else 'linia-turkus', 3)


def zeton(S, c, r, gr, kier, rodzaj, lod=0, kolor='karmin', n=None):
    """Żeton: brzeg z białymi wstawkami, pierścień żarówek, w środku kolor karciany; dwustronny."""
    n = n or (16 if lod else 40); w = uklad(c, kier); K = lambda q: np.stack([q * np.cos(np.arange(n) * 2 * PI / n), q * np.sin(np.arange(n) * 2 * PI / n)], 1); wst = lambda i, j: 'biel-sw' if (j * 8 // n) % 2 else kolor
    S.plat([w(K(r), -gr / 2), w(K(r), gr / 2)], wst, od=tuple(A(*c)), zj=True, gl=False)
    for e in (1, -1):
        nn = tuple(jedn(A(*kier)) * e); S.plat([w(K(r), e * gr / 2), w(K(r * .84), e * gr / 2)], wst, kier=nn, zj=True, gl=False); S.plat([w(K(r * .84), e * gr / 2), w(K(r * .74), e * (gr / 2 + .02))], 'zarowki', kier=nn, zj=True, uv='pas'); S.plat([w(K(r * .74), e * gr / 2), w(K(r * .70), e * (gr / 2 + .06))], 'zloto-sw', kier=nn, zj=True, gl=False); S.lico(w(K(r * .70), e * gr / 2), 'biel-sw', kier=nn); w2 = uklad(A(*c) + A(*nn) * gr / 2, nn); znak_kart(S, w2, rodzaj, r * .50, gr=.22, lod=lod)


def wachlarz_kart(S, c, h, kier, karty, lod=0, rozwarcie=17.0, tyl=True):
    """Karty w dłoni: białe, zaokrąglone, złoty rant, kolor na środku i w rogach; c — punkt trzymania."""
    n = len(karty); wd = h * .68
    for i, k in enumerate(karty):
        a = math.radians((n - 1) / 2 * rozwarcie - i * rozwarcie); q, s = math.cos(a), math.sin(a); w0 = uklad(A(*c) + jedn(A(*kier)) * (.30 * i), kier); w = lambda Q, d=0.0, q=q, s=s, w0=w0: w0(np.stack([np.asarray(Q)[:, 0] * q - (np.asarray(Q)[:, 1] + h * .5) * s, np.asarray(Q)[:, 0] * s + (np.asarray(Q)[:, 1] + h * .5) * q], 1), d); P = zaokr(-wd / 2, wd / 2, -h / 2, h / 2, h * .09, 1 if lod else 3); nn = tuple(jedn(A(*kier)))
        S.grupa(); S.lico(w(P, .24), 'biel-sw', kier=nn); S.plat([w(P, 0), w(P, .24)], 'zloto-sw', od=tuple(w(P, .1).mean(0)), zj=True, gl=False)
        if tyl: S.lico(w(P, 0), 'karmin', kier=tuple(-A(*nn)))
        ost = i == n - 1; znak_kart(S, w, k, h * (.21 if ost else .125), o=(0, 0) if ost else (-wd * .27, h * .27), gr=.36, lod=lod, obrys=False)      # spod następnej karty wystaje lewy górny róg
        if ost and not lod: [znak_kart(S, w, k, h * .062, o=(e * wd * .36, e * h * .39), kat=0 if e < 0 else PI, gr=.32, lod=1, obrys=False) for e in (-1, 1)]


def podniebienie(S, zew, wew, z, rzedow, zj=True, kier=(0, 0, -1)):
    """Spód daszku pokryty żarówkami: pierścienie między dwoma obrysami o tej samej liczbie punktów (wysokość liczba albo para)."""
    zew, wew = np.asarray(zew, float), np.asarray(wew, float); za, zb = z if isinstance(z, tuple) else (z, z)
    for i in range(rzedow): a, b = i / rzedow, (i + 1) / rzedow; S.plat([z_wys(zew + (wew - zew) * a, za + (zb - za) * a), z_wys(zew + (wew - zew) * b, za + (zb - za) * b)], 'zarowki', kier=kier, zj=zj, uv='pas')


def kopula(S, x, y, z, r, h, n, m, pola, zebra=0, wyk=2.0, mat_z='zloto-sw', kwadrat=0.0, r1=0.0):
    """Kopuła: m rzędów po n pól, `pola(i, j)` — materiał; zebra — co ile pól złote żebro; kwadrat > 0 — obrys zaokrąglonego kwadratu; r1 — promień u szczytu."""
    f = np.linspace(0, 1, m + 1); R = r1 + (r - r1) * np.maximum(1 - f ** wyk, 0) ** (1 / wyk); Zz = z + h * f; o = lambda q: owal(q, q, n, 2 + kwadrat, x, y); G = [z_wys(o(max(q, .02)), w) for q, w in zip(R, Zz)]; S.plat(G, pola, od=(x, y, z), zj=True)
    if zebra:
        for j in range(0, n, zebra):
            L = np.array([g[j] for g in G[:-1]] + [G[-1][j]]); t = jedn(np.append(L[0][:2] - (x, y), 0)); b = np.cross((0, 0, 1), t); w = np.linspace(.30, .10, len(L))[:, None] * r / 14; c = jedn(np.stack([L[:, 0] - x, L[:, 1] - y, (L[:, 2] - z) * r / h + .01], 1)) * (.02 * r + .06); S.plat([L - b * w, L + c, L + b * w], mat_z, od=(x, y, z), gl=False)


def balustrada(S, P, z, h=1.05, m='fasada-2', zj=False, slupki=0):
    """Pełna balustrada z poręczą po łamanej 2D."""
    P = np.asarray(P, float); k = dict(od=(*P.mean(0), z), zj=zj); I = odsun(P, -.28, zj); S.plat([z_wys(P, z), z_wys(P, z + h)], m, gl=False, **k); S.plat([z_wys(P, z + h), z_wys(I, z + h)], m, kier=(0, 0, 1), zj=zj, gl=False); S.plat([z_wys(I, z + h), z_wys(I, z)], m, do=(*P.mean(0), z + 5), zj=zj, gl=False)


def automaty(S, x, y, z, ile, kat, odstep=1.15):
    """Rząd automatów do gry: ciemna szafka, kolorowe bębny, gość na stołku co drugi."""
    with S.wstaw((x, y, z), kat):
        L = (ile - 1) * odstep; S.lico([(-L / 2 - .5, -.36, 1.02), (L / 2 + .5, -.36, 1.02), (L / 2 + .5, -.20, 1.72), (-L / 2 - .5, -.20, 1.72)], 'bebny', kier=(0, -1, .3), uv=True); S.skrzynka(-L / 2 - .55, L / 2 + .55, -.34, .34, 0, 1.0, 'czern'); S.skrzynka(-L / 2 - .55, L / 2 + .55, -.18, .34, 1.0, 2.05, 'czern', gora='zloto-sw')
        for i in range(ile):
            xx = -L / 2 + i * odstep
            if i % 2 == 0: S.obrotowa(xx, -.95, [(.20, 0, ('biel-sw', 'mosiadz-sw', 'koral-sw', 'turkus-sw')[i % 4]), (.24, 1.0, ('biel-sw', 'mosiadz-sw', 'koral-sw', 'turkus-sw')[i % 4]), (.08, 1.15, 'skora-sw'), (.12, 1.34, 'skora-sw'), (0, 1.5)], 4)
            else: S.obrotowa(xx, -.95, [(.05, 0, 'mosiadz'), (.05, .7, 'mosiadz'), (.21, .72, 'karmin'), (.21, .82, 'karmin'), (0, .82)], 5, gl=False)


def strumienie(B, S0, nazwa, punkty, h, okres, r=.16, lod=0, z=Z0 + .4):
    """Grupa strumieni fontanny: smukłe stożki, które razem opadają pod lustro wody i wystrzelają w górę."""
    Q = B.cz(lod, nazwa)
    for i, (x, y) in enumerate(punkty): hh = h * (1.0 if i % 2 == 0 else .86); Q.obrotowa(x, y, [(r * 1.5, z - .1, 'strumien'), (r, z + hh * .55, 'strumien'), (r * 1.7, z + hh * .93, 'strumien'), (0, z + hh)], 4 if lod else 6)
    if lod == 0: B.ruch(nazwa, 'przesuw', (0, 0, z), (0, 0, -1), 'Strumienie fontanny opadają i wystrzelają na zmianę z pozostałymi.', zakres=round(h * .90, 2), okres=okres, postoj=.08, cien=False)


def auto(S, x, y, kat, m='czern', dl=5.2, z=Z0 + .02):
    """Limuzyna albo taksówka przy wejściu: niska bryła, ciemne szyby, światła."""
    with S.wstaw((x, y, z), kat):
        P = zaokr(-dl / 2, dl / 2, -.95, .95, .45, 2); S.plat([z_wys(P, .28), z_wys(P, .78), z_wys(odsun(P, -.10), .90)], m, od=(0, 0, .5), zj=True); S.lico(z_wys(odsun(P, -.10), .90), m, kier=(0, 0, 1)); K = zaokr(-dl * .28, dl * .24, -.80, .80, .3, 2); S.plat([z_wys(K, .88), z_wys(odsun(K, -.22), 1.38)], 'szklo', od=(0, 0, 1), zj=True); S.lico(z_wys(odsun(K, -.22), 1.38), m, kier=(0, 0, 1))
        for e in (-1, 1): S.lico([(dl / 2 + .01, e * .62 - .18, .52), (dl / 2 + .01, e * .62 + .18, .52), (dl / 2 + .01, e * .62 + .18, .66), (dl / 2 + .01, e * .62 - .18, .66)], 'lampa', kier=(1, 0, 0)); S.lico([(-dl / 2 - .01, e * .62 - .2, .55), (-dl / 2 - .01, e * .62 + .2, .55), (-dl / 2 - .01, e * .62 + .2, .66), (-dl / 2 - .01, e * .62 - .2, .66)], 'linia-koral', kier=(-1, 0, 0))


def modul(B, nazwa, x, y, dl, gl, z=Z0):
    """Miejsce na przyszłą rozbudowę: pusty prostokąt na działce albo dachu."""
    B.punkt('M_modul_' + nazwa, (x, y, z), (0, -1, 0), szerokosc=float(dl), glebokosc=float(gl))


def propozycja(B, f):
    """Model na planszę: oba poziomy szczegółu są takie same (daleki powstanie dopiero po wyborze). `f(lod)` buduje całość."""
    f(0); z, p = B.zielen[0], list(B.punkty); B.zielen[0] = type(z)(0); f(1); B.zielen = {0: z, 1: z}; B.punkty = p; return B
