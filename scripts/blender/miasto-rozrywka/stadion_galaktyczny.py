# -*- coding: utf-8 -*-
"""STADION GALAKTYCZNY: kwiat, który widać z całego miasta. Dwanaście białych działek obejmuje szklany bęben z siedmioma piętrami, a na koronie
leży dwanaście płatków. Gdy trwa impreza, płatki odchylają się jak lilia wodna; bez imprezy składają się w kopułę. Jej środek zamyka
szkło: z czubka każdego płatka wysuwa się klin, a przy otwartym dachu siedzi niewidoczny w grubości płatka.

Każdy płatek jest wycinkiem kopuły, obraca się wokół poziomego zawiasu na brzegu otworu i dlatego zamknięty zawsze pasuje do sąsiadów.
Cztery trybuny mają razem prawie 200 tysięcy miejsc. Podgląd i eksport: `buduj.py stadion-galaktyczny`.
"""
import math
import numpy as np
import czesci as C
import imprezy as I_
from czesci import Z0, zam
from siatka import A, PI, jedn, katy_rowne, na_owalu, obrot, odsun, owal, z_wys, zaokr

DZ = (416.0, 364.0); CY = 2.0
WY = 2.3                                              # wykładnik superelipsy korony i bębna
OTWOR, OKAP, ZO = (132.0, 108.0), (184.0, 160.0), 84.0      # otwór dachu, okap, wysokość korony
OKO = (44.0, 22.0)                                    # owal, na którym kończą się pełne płatki; dalej zamyka szkło wysunięte z ich czubków
KOP, KAT = 34.0, 119.0                                # wyniosłość kopuły, o ile stopni odchyla się płatek
SZK = 0.30                                            # jak głęboko w płatku siedzi szkło [m]
# wypukłość płatka w poprzek: opada o u² · krzywizna. Co drugi jest płytszy i jego brzegi leżą równo na sąsiadach, więc zamknięty dach ma pełne linie światła
POPRZEK = (((0, 1), (1 / 140, 1 / 140)), ((0, .1, .3, .5, .6, .7, .8, 1), (1 / 140, 1 / 168, 1 / 250, 1 / 270, 1 / 230, 1 / 190, 1 / 170, 1 / 170)))
NP = 12
BOISKO, PROG = (105.0, 68.0), (86.0, 62.0, 3.0)
TRYB = ((0.0, 2.0, 32, .88, .42), (24.0, 17.6, 34, .82, .46), (47.0, 35.2, 32, .80, .60), (67.0, 56.4, 30, .80, .72))      # odsunięcie, wysokość, rzędów, głębokość, wznios
BEB = (152.0, 128.0)                                  # bęben przy gruncie
MIEJSC = 0

SR = (0, CY, 0)
ow = lambda P, n, w=WY, t=None: na_owalu(*P, katy_rowne(*P, n, w) if t is None else t, w) + (0, CY)


# ------------------------------------------------------------------------------------------------ płatki

def zawias(k):
    """Zawias płatka k: (środek, kierunek wzdłuż brzegu, kierunek na zewnątrz, czubek pełnego płatka)."""
    q = katy_rowne(*OTWOR, NP, WY)[k % NP]; P = na_owalu(*OTWOR, np.array([q - .01, q, q + .01]), WY); b = np.append(jedn(P[2] - P[0]), 0); return np.append(P[1] + (0, CY), ZO + 2.4), b, np.cross(b, (0, 0, 1)), np.append(na_owalu(*OKO, np.array([q]), 2.0)[0] + (0, CY), 0)


def kalenica(k):
    """Punkt na osi boiska, do którego celuje płatek k. Kliny schodzą się tam na jednej linii; płatki z końców owalu kończą nieco dalej."""
    k %= NP; c, _, _, o = zawias(k); return np.array([c[0] + (o[0] - c[0]) * (c[1] - CY) / (c[1] - o[1]), CY]) if abs(c[1] - CY) > 1 else np.array([np.sign(c[0]) * (abs(kalenica(k + 1)[0]) + 3.5), CY])


class Luk:
    """Łuk koła w pionowej płaszczyźnie płatka: od zawiasu przez czubek do kalenicy. Płatek i szkło leżą na tym samym łuku, więc szkło wsuwa się
    w płatek obrotem wokół środka koła. Co drugi płatek jest wybrzuszony o 1,7 m i leży na sąsiadach."""
    def __init__(l, k):
        l.nr = k
        l.c, l.b, _, l.o = zawias(k); l.P = kalenica(k); a = l.c[:2] - l.P; L = np.linalg.norm(a); l.a = np.append(a / L, 0); l.e = np.cross((0, 0, 1), l.a); l.e = l.e * np.sign(l.e @ l.b); h = KOP; R = (L * L + h * h) / (2 * h); d0, z0 = 0.0, h - R
        if k % 2: s = R - math.sqrt(R * R - (L * L + h * h) / 4) + 1.7; h += .35; C_ = math.hypot(L, h); R = (C_ * C_ / 4 + s * s) / (2 * s); d0, z0 = L / 2 - (R - s) * h / C_, h / 2 - (R - s) * L / C_
        l.R, l.d0, l.z0, l.L = R, d0, z0, L; l.czubek = float((l.o[:2] - l.P) @ l.a[:2]); l.srodek = np.append(l.P, 0) + l.a * d0 + (0, 0, l.c[2] + z0)
    def fi(l, d): return np.arcsin((np.asarray(d, float) - l.d0) / l.R)
    def norm(l, fi): return l.a * np.sin(fi)[..., None] + np.array((0, 0, 1.0)) * np.cos(fi)[..., None]
    def krzywizna(l, fi): return np.interp((fi - l.fi(l.L)) / (l.fi(l.czubek) - l.fi(l.L)), *POPRZEK[l.nr % 2])
    def pkt(l, fi, u, w=0.0, bok=None, krzyw=None):
        """Punkt na łuku przy kącie `fi`, `u` metrów w bok, `w` metrów pod powierzchnią."""
        N = l.norm(fi); return l.srodek + N * l.R + (l.e if bok is None else bok) * np.asarray(u, float)[..., None] - N * (np.asarray(u, float) ** 2 * (l.krzywizna(fi) if krzyw is None else krzyw) + w)[..., None]


SZER = ((0, .12, .30, .50, .70, .86, .95, 1), (60, 63, 62, 54, 41, 27, 17, 7))


def platek(k, n, m):
    """Siatka płatka w pozie zamkniętej: n wierszy od zawiasu do czubka, m kolumn; brzegi opadają jak na kopule. Zwraca (punkty, normalne, kierunki w bok, łuk)."""
    l = Luk(k); f = np.linspace(0, 1, n); fi = l.fi(l.L) + (l.fi(l.czubek) - l.fi(l.L)) * f; w = np.interp(f, *SZER); w = np.convolve(np.pad(w, 1, 'edge'), (.2, .6, .2), 'valid'); g = np.clip(f / .45, 0, 1); g = (g * g * (3 - 2 * g))[:, None]; bok = jedn(l.b * (1 - g) + l.e * g)
    U = w[:, None] / 2 * np.linspace(-1, 1, m)[None]; F_ = np.broadcast_to(fi[:, None], U.shape); return l.pkt(F_, U, 0.0, bok[:, None]), l.norm(fi), bok, l


def pod_platkiem(k, p):
    """Ile metrów w głąb obrysu płatka k (w rzucie) leży punkt p; ujemne: poza nim."""
    l = Luk(k); r = np.asarray(p) - l.P; fi = l.fi(min(r @ l.a[:2], l.L)); f = (fi - l.fi(l.L)) / (l.fi(l.czubek) - l.fi(l.L)); return min(np.interp(f, *SZER) / 2 - abs(r @ l.e[:2]), (r @ l.a[:2]) - l.czubek)


def szpara(i):
    """Jak daleko na zewnątrz owalu, wzdłuż granicy płatków i oraz i + 1, sięga wycięcie między ich czubkami."""
    q = katy_rowne(*OTWOR, NP, WY); q = np.unwrap(np.append(q, q[0] + 2 * PI)); t = (q[i % NP] + q[i % NP + 1]) / 2; E = na_owalu(*OKO, np.array([t]), 2.0)[0] + (0, CY); u = jedn(na_owalu(*OTWOR, np.array([t]), WY)[0] + (0, CY) - E)
    for x in np.arange(0, 40, .25):
        if max(pod_platkiem(i, E + u * x), pod_platkiem(i + 1, E + u * x)) > .4: return E, u, float(x)
    raise ValueError('płatki %d i %d się nie stykają' % (i, i + 1))


def klin(k, lod):
    """Szkło w czubku płatka k w pozie wysuniętej: siatka [od kalenicy na zewnątrz, w bok] jako (kąt na łuku, metry w bok) oraz kąt wsunięcia."""
    l = Luk(k); brzegi = []; zakl = np.array((.35, .35, .35) if k % 2 else (.35, 1.9, 2.2)); zakl = zakl if lod else np.insert(zakl, 1, zakl[:2].mean())      # niższe kliny wchodzą głębiej pod wyższe
    for i in (k - 1, k):                                                       # granica z sąsiadem: od kalenicy przez owal pod zakładkę płatków
        R_ = (kalenica(i) + kalenica(i + 1)) / 2 if i % (NP // 2) not in (0, NP // 2 - 1) else kalenica(0 if (i % NP) in (0, NP - 1) else NP // 2); E, u, x = szpara(i); W = [R_, E, E + u * (x + 2.5)]
        if not lod: W.insert(1, (R_ + E) / 2)
        brzegi.append(np.array([((p - l.P) @ l.a[:2], (p - l.P) @ l.e[:2]) for p in W]))
    A_, B_ = sorted(brzegi, key=lambda W: W[-1][1]); A_, B_ = A_ - np.stack([0 * zakl, zakl], 1), B_ + np.stack([0 * zakl, zakl], 1); v = np.linspace(0, 1, 3 if lod else 4)[None, :, None]; D = A_[:, None] * (1 - v) + B_[:, None] * v; return l, l.fi(D[..., 0]), D[..., 1], (l.czubek - D[..., 0].min() + 1.6) / l.R


def platki(B, lod):
    n, m = (5, 3) if lod else (16, 11)
    for k in range(NP):
        nz = 'ruch_platek_%d' % (k + 1); S = B.cz(lod, nz); c, b, out, o = zawias(k); G, N, bok, luk = platek(k, n, m); gr = np.linspace(2.4, .5, n)[:, None, None]; D = G - N[:, None] * gr; M = obrot(b, KAT) if np.dot(obrot(b, KAT) @ (0, 0, 1), out) > 0 else obrot(b, -KAT); znak = 1 if np.dot(obrot(b, KAT) @ (0, 0, 1), out) > 0 else -1; ob = lambda Q: (np.asarray(Q) - c) @ M.T + c; g, d = ob(G), ob(D); na = tuple(M @ N[n // 2])
        S.plat(g, 'lakier', kier=na); S.plat(d, 'lakier', kier=tuple(-A(*na)))
        for j, e in ((0, -1), (-1, 1)): S.plat([d[:, j], g[:, j]], 'mosiadz', kier=tuple(b * e)); S.rura((d[:, j] + g[:, j]) / 2 + b * e * .35, np.linspace(.50, .24, n) if not lod else .6, 'linia-ciepla', 3)
        S.plat([d[-1], g[-1]], 'mosiadz', kier=tuple(M @ jedn(o - c * (1, 1, 0))), gl=False)
        if not lod:                                                             # nerwy: złote od środka kwiatu, delikatne szwy na zewnątrz
            for fr in (-.62, 0, .62):
                w = np.interp(np.linspace(0, 1, n), *SZER) / 2; L = np.array([D[i].mean(0) * 0 + D[i][m // 2] + bok[i] * w[i] * fr * (1 - .25 * i / (n - 1)) - N[i] * ((fr * (1 - .25 * i / (n - 1))) ** 2 * w[i] ** 2 * luk.krzywizna(luk.fi(luk.L) + (luk.fi(luk.czubek) - luk.fi(luk.L)) * i / (n - 1))) for i in range(n - 1)]); h = np.linspace(.62, .22, n - 1)[:, None]; q0, q1, q2 = ob(L - b * h), ob(L - N[:-1] * h * 1.3), ob(L + b * h); S.plat([q0, q1, q2], 'mosiadz' if fr == 0 else 'okladzina-2', kier=tuple(-A(*na)))
            for i in range(2, n - 1, 2): q = np.array([G[i] + N[i] * .05, G[i] + N[i] * .05 + (G[i + 1] - G[i]) * .035]); S.plat(ob(q.reshape(-1, 3)).reshape(q.shape), 'okladzina-3', kier=na, gl=False)
            a = c - (0, 0, 1.6); S.rura([a - b * 24, a + b * 24], 1.9, 'rama', 10, (True, True)); [S.rura([a + b * (x - 1.2), a + b * (x + 1.2)], 2.3, 'mosiadz', 12, (True, True)) for x in (-23, -8, 8, 23)]
            B.ruch(nz, 'stan-obrot', tuple(c), tuple(b), 'Płatek dachu: obraca się na zawiasie i razem z jedenastoma pozostałymi zamyka kopułę.', zakres=round(-znak * KAT, 3))
        else: S.rura([c - (0, 0, 1.6) - b * 24, c - (0, 0, 1.6) + b * 24], 2.0, 'rama', 4)
        # szkło z czubka: przy otwartym dachu siedzi w płatku, przy zamykaniu wysuwa się po łuku i z jedenastoma innymi zamyka owal
        l, fi, U, kat = klin(k, lod); nk = 'ruch_klin_%d' % (k + 1); Q = B.cz(lod, nk); K = ob(l.pkt(fi + kat, U, SZK + (.15 + .10 * abs(U) if lod else 0 * U), krzyw=POPRZEK[k % 2][1][-1])); kg = tuple(M @ l.norm(np.array([fi.mean() + kat]))[0]); Q.plat(K, 'szyba', kier=kg, tafle=True)      # szkło gry rysuje się z obu stron
        if not lod:
            for j, r in ((0, .20), (1, .10), (2, .10), (3, .20)): Q.rura(K[:, j], r, 'mosiadz', 4 if r > .15 else 3)
            for i, r in ((0, .24), (1, .11), (2, .11)): Q.rura(K[i], r, 'mosiadz', 4 if r > .15 else 3)
            for j in (0, 3): Q.rura(K[:3, j] + A(*kg) * .10, .14, 'linia-ciepla', 3)
            B.ruch(nk, 'stan-obrot', tuple(ob(l.srodek)), tuple(M @ l.e), 'Szklany klin: wysuwa się z czubka płatka po łuku i razem z pozostałymi zamyka środek kopuły.', zakres=round(-math.degrees(kat) * np.sign(np.cross((0, 0, 1), l.a) @ l.e), 3), rodzic=nz)


# ------------------------------------------------------------------------------------------------ korona, misa

def korona(B, lod):
    S = B.cz(lod); n = 40 if lod else 144; I, O = ow(OTWOR, n), ow(OKAP, n); K = lambda f: O + (I - O) * f; od, do = dict(od=(0, CY, ZO - 30), zj=True), dict(do=(0, CY, ZO), zj=True)
    prof = ((0, -5.0), (.03, -2.2), (.16, .4), (.55, 1.8), (1, .6)) if not lod else ((0, -5.0), (.10, -.4), (1, .6)); S.plat([z_wys(K(f), ZO + z) for f, z in prof], 'okladzina', kier=(0, 0, 1), zj=True); S.plat([z_wys(K(0), ZO - 6.8), z_wys(K(0), ZO - 5.0)], 'okladzina', **od); S.plat([z_wys(K(.03), ZO - 7.4), z_wys(K(0), ZO - 6.8)], 'linia-ciepla', od=(0, CY, 200), zj=True, gl=False); S.plat([z_wys(K(.03), ZO - 7.4), z_wys(K(.9), ZO - 3.6)], 'okladzina-2', kier=(0, 0, -1), zj=True)
    S.plat([z_wys(K(1), ZO + .6), z_wys(K(1), ZO + 1.0), z_wys(K(1.012), ZO + .6)], 'mosiadz', kier=(0, 0, 1), zj=True, gl=False); S.plat([z_wys(K(1.012), ZO + .6), z_wys(K(1.012), ZO - 2.6)], 'okladzina', **do)
    if not lod:
        for i in range(0, n, 2): P = np.array([(*K(f)[i], ZO + z + .06) for f, z in ((.05, -2.0), (.16, .4), (.55, 1.8), (.80, 1.25))]); t = jedn(P[-1] - P[0]); b = jedn(np.cross((0, 0, 1), t)) * .22; S.grupa(); [S.lico([P[k] - b, P[k + 1] - b, P[k + 1] + b, P[k] + b], 'okladzina-3', kier=(0, 0, 1)) for k in range(3)]
        S.plat([z_wys(K(.30), ZO + 1.0), z_wys(K(.305), ZO + 1.02)], 'obrys', kier=(0, 0, 1), zj=True, gl=False)
    for nz, mt in (('im_listwa_0', 'okladzina-3'), ('im_listwa_1', 'listwa-boiska'), ('im_listwa_2', 'listwa-sceny'), ('im_listwa_3', 'obrys')): Q = B.cz(lod, nz); Q.plat([z_wys(K(1.012), ZO - 3.6), z_wys(K(1.012), ZO - 2.6)], mt, **do, gl=False)
    for nz, mt in (('im_lampy_0', 'okladzina-3'), ('im_lampy_1', 'jupiter')):
        Q = B.cz(lod, nz); T = katy_rowne(*OTWOR, 16, WY, .5)
        for q in T:
            for i in range(1 if lod else 7):
                p = np.append(na_owalu(OTWOR[0] + .6, OTWOR[1] + .6, np.array([q + (0 if lod else (i - 3) * .018)]), WY)[0] + (0, CY), ZO - 4.6); kier = jedn(A(0, CY, 0) - p); u = jedn(np.cross((0, 0, 1), kier)); v = np.cross(kier, u); o = owal(8.0 if lod else 1.05, 1.05, 6 if lod else 8, 2); Q.lico([p + u * a + v * b for a, b in o], mt, kier=tuple(kier))
    if not lod:
        for q in katy_rowne(*OTWOR, 16, WY, .5): S.rura([np.append(na_owalu(OTWOR[0] + 1.3, OTWOR[1] + 1.3, np.array([q + a]), WY)[0] + (0, CY), ZO - 4.6) for a in np.linspace(-.066, .066, 7)], 1.0, 'rama', 6)


def misa(B, lod):
    """Cztery trybuny; między nimi pierścienie lóż i bandy z ekranem; dookoła boiska tor z turkusowymi liniami."""
    global MIEJSC
    S = B.cz(lod); n = 48 if lod else 112; P = ow(PROG[:2], n, PROG[2]); ob = lambda d: odsun(P, d); MIEJSC = 0; L = zam(P); d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(L, axis=0), axis=1))]; d /= d[-1]; U = np.stack([np.stack([d, 0 * d], 1), np.stack([d, 0 * d + 1], 1)])
    for i, (od_, z0, rz, gl, wz) in enumerate(TRYB):
        _, _, ile = C.trybuna(S, ob(od_), z0, rz, gl, wz, CY); MIEJSC += ile * rz; F = ob(od_ - .25); h0 = z0 + C.GLOWA; do = dict(do=(0, CY, z0 + 4), zj=True); zb = .1 if i == 0 else z0 - 1.5
        S.plat([z_wys(F, zb), z_wys(F, z0 - .3)], 'okladzina', **do); L_ = zam(F); S.plat([z_wys(L_, z0 - .3), z_wys(L_, z0 + 1.2)], 'ekran-banda', do=(0, CY, z0), uv=U); S.plat([z_wys(F, z0 + 1.2), z_wys(F, h0 + .06), z_wys(ob(od_ + .06), h0 + .06)], 'okladzina', do=(0, CY, h0 + 20), zj=True, gl=False)
        g = od_ + rz * gl; zt = z0 + rz * wz; nast = TRYB[i + 1] if i < 3 else None; b = ob(g + .4)
        S.plat([z_wys(ob(g), zt + C.GLOWA), z_wys(b, zt + C.GLOWA + .1)], 'okladzina', kier=(0, 0, 1), zj=True, gl=False); zs = (nast[1] - 1.5) if nast else ZO - 5.5; hs = min(3.4, zs - zt - C.GLOWA - .3); S.plat([z_wys(b, zt + C.GLOWA + .1), z_wys(b, zt + C.GLOWA + .1 + hs)], 'okno' if lod or i == 3 else 'witryna', do=(0, CY, zt), zj=True, tafle=True); S.plat([z_wys(b, zt + C.GLOWA + .1 + hs), z_wys(b, zs + .6)], 'wnetrze-cieple', do=(0, CY, zt), zj=True)
        if nast: S.plat([z_wys(ob(nast[0] - .25), zs), z_wys(b, zs + .5)], 'okladzina-2', kier=(0, 0, -1), zj=True, gl=False)
    # tor: dwie turkusowe linie i ciemna nawierzchnia; na widowisko i galę znika pod posadzką imprezy
    T = B.cz(lod, 'im_tor'); a, b = ow((69.5, 45.5), n, 3.0), ow((83.0, 59.0), n, 3.0); T.plat([z_wys(a, .235), z_wys(b, .235)], 'rama', kier=(0, 0, 1), zj=True, gl=False); T.plat([z_wys(b, .2), z_wys(ow((PROG[0] - .3, PROG[1] - .3), n, 3.0), .2)], 'murawa-1', kier=(0, 0, 1), zj=True, gl=False)
    for r in ((69.9, 45.9), (76.2, 52.2), (82.3, 58.3)): T.plat([z_wys(ow(r, n, 3.0), .26), z_wys(ow((r[0] + .4, r[1] + .4), n, 3.0), .26)], 'obrys-turkus', kier=(0, 0, 1), zj=True, gl=False)
    t = katy_rowne(*OTWOR, 8, WY, .5)                                           # osiem ekranów pod brzegiem otworu
    for q in t: w = np.linspace(-.115, .115, 3 if lod else 9); E = na_owalu(OTWOR[0] - 1.5, OTWOR[1] - 1.5, q + w, WY) + (0, CY); e = E[len(E) // 2] - (0, CY); C.ekran_luk(S, E[::-1], ZO - 21.0, ZO - 7.5, (-e[0], -e[1], 0), 'ekran-boisko', not lod, 1.2)


# ------------------------------------------------------------------------------------------------ bęben i działki

def beben(B, lod):
    """Siedem pięter szkła między białymi gzymsami, każde szersze od niższego; od ulicy portal z ekranem."""
    S = B.cz(lod); n = 48 if lod else 120; t = katy_rowne(*BEB, n, WY); obw = lambda d: na_owalu(BEB[0] + d, BEB[1] + d, t, WY) + (0, CY); od = dict(od=(0, CY, 40), zj=True); h = 11.0; wej = lambda j, i: i < 2 and obw(0)[j][1] < CY and abs(obw(0)[j][0]) < 26 and abs(obw(0)[(j + 1) % n][0]) < 26
    for i in range(7):
        z, d = Z0 + h * i, 3.5 * i; W, O = obw(d), obw(d + 2.6 + .8 * (i % 2)); S.plat([z_wys(W, z), z_wys(W, z + h - 2.6)], lambda a, j, i=i: ('szyba' if not lod else 'okno') if wej(j, i) else 'okno', tafle=True, **od)
        if lod: S.plat([z_wys(W, z + h - 2.6), z_wys(O, z + h - 2.0), z_wys(O, z + h), z_wys(obw(d + 3.5), z + h)], 'okladzina', gl=False, **od); continue
        S.plat([z_wys(W, z + h - 2.6), z_wys(O, z + h - 2.2)], 'okladzina-2', kier=(0, 0, -1), zj=True, gl=False); S.plat([z_wys(O, z + h - 2.2), z_wys(O, z + h - 1.95)], 'obrys', gl=False, **od); S.plat([z_wys(O, z + h - 1.95), z_wys(odsun(O, .35), z + h - .9), z_wys(odsun(O, .1), z + h)], 'okladzina', **od); S.plat([z_wys(odsun(O, .34), z + h - .92), z_wys(odsun(O, .36), z + h - .76)], 'mosiadz', gl=False, **od); S.plat([z_wys(odsun(O, .1), z + h), z_wys(obw(d + 3.5), z + h)], 'okladzina', kier=(0, 0, 1), zj=True, gl=False)
    S.plat([z_wys(obw(24.5), Z0 + 77.0), z_wys(obw(27.5), ZO - 6.0)], 'rama', **od)


def dzialki(B, lod):
    """Dwanaście białych łusek od gruntu pod koronę, stoją w przerwach między płatkami; brzegi świecą nocą."""
    S = B.cz(lod); n, m = (5, 3) if lod else (12, 7); v = np.linspace(-1, 1, m)
    for q in katy_rowne(170, 146, NP, WY, .5):
        P = na_owalu(170, 146, np.array([q - .01, q, q + .01]), WY); b = np.append(jedn(P[2] - P[0]), 0); e = np.cross(b, (0, 0, 1)); f = np.linspace(0, 1, n); a = 158 + 45.5 * f ** 1.6; X = np.stack([np.append(na_owalu(r, r - 24, np.array([q]), WY)[0] + (0, CY), Z0 - .1 + 99.0 * g) for r, g in zip(a, f)]); w = 74 * (1 - f ** 2.7) ** .8 * (.70 + .30 * np.sin(PI * np.minimum(f * 1.25, 1))) + .8; T = np.gradient(X, axis=0); N = jedn(np.cross(b, T)); N *= np.sign(N @ e)[:, None]; gr = np.linspace(4.6, .7, n)
        G = X[:, None] + b * (w[:, None, None] / 2 * v[None, :, None]) - N[:, None] * (v[None, :, None] ** 2 * (w[:, None, None] ** 2 / 620)); D = G - N[:, None] * gr[:, None, None]; S.plat(G, 'lakier', kier=tuple(e)); S.plat(D, 'lakier-2', kier=tuple(-e))
        for j, s in ((0, -1), (-1, 1)): S.plat([D[:, j], G[:, j]], 'mosiadz', kier=tuple(b * s)); S.rura((D[:, j] + G[:, j]) / 2 + b * s * .35, .42 if not lod else .6, 'linia-ciepla', 3)
        if lod: continue
        for fr in (-.5, 0, .5): h = np.linspace(.75, .25, n - 1)[:, None]; L = np.array([X[i] + b * w[i] / 2 * fr - N[i] * (fr * fr * w[i] ** 2 / 620) for i in range(n - 1)]); S.plat([L - b * h, L + N[:-1] * h * 1.2, L + b * h], 'okladzina-2', kier=tuple(e))
        c = X[0]; S.bryla(np.array([c[:2] + b[:2] * x + e[:2] * y for x, y in ((-20, -3), (20, -3), (18, 3.4), (-18, 3.4))]), Z0, 1.6, 'okladzina', gora='okladzina')


# ------------------------------------------------------------------------------------------------ wejście i place

def wejscie(B, lod):
    """Główna brama w przerwie między działkami: schody przez całą szerokość, wysoki hol, daszek i ekran od ulicy."""
    S = B.cz(lod); m = 7 if lod else 15; yf = CY - BEB[1]; x = np.linspace(-24, 24, m); L = lambda y, w, z: np.stack([x, y - w * np.cos(x / 24 * PI / 2) ** .8, 0 * x + z], 1)
    for k in range(2 if lod else 6): y = yf - 15.0 + 1.6 * k * (3 if lod else 1); z = Z0 + .16 * (k + 1) * (3 if lod else 1); S.plat([L(y, 5.0, z - .16 * (3 if lod else 1)), L(y, 5.0, z)], 'okladzina-2', kier=(0, -1, 0), gl=False); S.plat([L(y, 5.0, z), L(y + (1.6 if k < 5 and not lod else 14), 5.0 if k < 5 else 0, z)], 'okladzina-2', kier=(0, 0, 1), gl=False)
    zd = 21.5; S.plat([L(yf - 2, 0, zd - 1.4), L(yf - 13.0, 6.0, zd - .6), L(yf - 13.4, 6.2, zd + .5)], lambda i, j: 'okladzina-2' if i == 0 else 'mosiadz', kier=(0, -1, -.5), gl=False); S.plat([L(yf - 13.4, 6.2, zd + .5), L(yf + 4, 0, zd + 1.6)], 'okladzina', kier=(0, 0, 1), gl=False); S.plat([L(yf - 11.6, 5.6, zd - .72), L(yf - 12.3, 5.8, zd - .66)], 'linia-ciepla', kier=(0, 0, -1), gl=False)
    for e in (-1, 1): [S.rura([(e * a, yf - 14.5, Z0), (e * (a - 1.6), yf - 12.5, zd - .7)], (.9, .5), 'mosiadz', 5 if lod else 10) for a in (12.0, 21.5)]
    E = L(yf - 7.0, 4.0, 0)[1:-1, :2]; C.ekran_luk(S, E, zd + 9.0, zd + 25.0, (0, -1, 0), 'ekran-front', not lod, 1.2)
    if lod: return
    z0 = Z0 + .98; yb = yf + 15.0; S.lico([(-26, yf + .4, z0), (26, yf + .4, z0), (26, yb, z0), (-26, yb, z0)], 'drewno-sw', kier=(0, 0, 1)); S.lico([(-26, yb, z0), (26, yb, z0), (26, yb, 19.5), (-26, yb, 19.5)], 'wnetrze-cieple-2', kier=(0, -1, 0)); [S.lico([(e * 26, yf, z0), (e * 26, yb, z0), (e * 26, yb, 19.5), (e * 26, yf, 19.5)], 'wnetrze-cieple-2', kier=(-e, 0, 0)) for e in (-1, 1)]; S.lico([(-26, yf, 19.4), (26, yf, 19.4), (26, yb, 19.4), (-26, yb, 19.4)], 'okladzina-2', kier=(0, 0, -1))
    for xx in np.linspace(-21, 21, 7): [S.lico([(xx - 2, y - .35, 19.3), (xx + 2, y - .35, 19.3), (xx + 2, y + .35, 19.3), (xx - 2, y + .35, 19.3)], 'lampa', kier=(0, 0, -1)) for y in (yf + 4, yf + 10)]; S.lico([(xx - 2.4, yb - .1, z0), (xx + 2.4, yb - .1, z0), (xx + 2.4, yb - .1, z0 + 4.2), (xx - 2.4, yb - .1, z0 + 4.2)], 'drzwi', kier=(0, -1, 0), uv=True); S.belka((xx + 3.5, yf - .1, z0), (xx + 3.5, yf - .1, 18.0), .35, .5, 'mosiadz') if xx < 20 else None
    for i in range(40): q = 2.4 * i; r = .5 + .22 * i; S.obrotowa(r * math.cos(q), yf + 7.0 + .55 * r * math.sin(q), [(0, 10.6 + .11 * i, 'lampa-cicha'), (.22, 10.9 + .11 * i, 'lampa-cicha'), (0, 11.2 + .11 * i)], 4, gl=False)
    [S.bryla(owal(4.0, 1.2, 16, 2.6, xx, yf + 5.0), z0, z0 + 1.15, 'biel-sw', gora='drewno-sw', gl=True) for xx in (-16, 0, 16)]; B.punkt('M_wejscie', (0, yf - 22.0, Z0), (0, -1, 0))


def otoczenie(B, lod):
    """Cztery narożne ogrody z wodą, lądowiskami i kasami; dookoła kwiatu złote łuki w posadzce, boczne bramy techniczne."""
    S = B.cz(lod); C.plac(S, *DZ, lod, 1.2, slupki=26.0, oczko=26.0, pod=lambda x, y: abs(x / 146) ** 2.3 + abs((y - CY) / 122) ** 2.3 < 1); z = Z0 + .015
    for sx in (-1, 1):
        for sy in (-1, 1):
            X, Y = sx * 168.0, CY + sy * 143.0; P = owal(27.0, 21.0, 18 if lod else 44, 2.5, X, Y); J = odsun(P, -.9); S.plat([z_wys(P, Z0), z_wys(P, Z0 + .6), z_wys(J, Z0 + .6)], 'okladzina', od=(X, Y, 0), zj=True, gl=False); S.lico(z_wys(J, Z0 + .5), 'woda', kier=(0, 0, 1))
            if sy < 0:                                                          # od ulicy: rzeźba z trzech złotych łuków i obręcz świateł
                u = np.linspace(0, 1, 7 if lod else 20); [S.rura(np.stack([X + (-13 + 26 * u) * c, Y + (-13 + 26 * u) * d, Z0 + .5 + h * np.sin(PI * u)], 1), np.interp(u, (0, .5, 1), (.25, .7, .25)), 'mosiadz-sw', 3 if lod else 7) for c, d, h in ((1, .2 * sx, 15), (.35, .75 * sx, 11.5), (-.7, .55 * sx, 8.5))]
            else: C.ladowisko(S, X, Y, 9.0, 15.0, lod); S.obrotowa(X, Y, [(5.0, Z0 + .3, 'okladzina'), (3.6, 7.4, 'okladzina')], 8 if lod else 20); S.belka((X - sx * 11, Y - 9.5, 8.6), (X - sx * 24, Y - 24.0, Z0 + .1), 4.0, .4, 'okladzina-2')
            if not lod:
                for i in range(14): q = 2 * PI * i / 14; S.obrotowa(X + 23.5 * math.cos(q), Y + 17.6 * math.sin(q), [(.18, Z0 + .5, 'lampa-cicha'), (.18, Z0 + .85, 'lampa-cicha'), (0, Z0 + 1.0)], 4)
                if sy > 0: B.punkt('M_ladowisko_%d' % (1 if sx > 0 else 2), (X, Y, 9.06), szerokosc=30.0, glebokosc=30.0); [S.obrotowa(X + 14.2 * math.cos(q), Y + 14.2 * math.sin(q), [(.22, 9.0, 'lampa-cicha'), (.22, 9.35, 'lampa-cicha'), (0, 9.5)], 4) for q in np.arange(16) * 2 * PI / 16]
            for q0, q1 in ((.10, .42), (.52, .84)):                             # żywopłoty dookoła wody
                t = np.linspace(q0, q1, 4 if lod else 9) * PI / 2; t = t if sx * sy > 0 else -t; t = t + (0 if sx > 0 else PI); I, O = np.stack([X + 31.0 * np.cos(t), Y + 25.0 * np.sin(t)], 1), np.stack([X + 33.2 * np.cos(t), Y + 27.2 * np.sin(t)], 1); H = np.vstack([O, I[::-1]]) if sx * sy > 0 else np.vstack([I, O[::-1]]); H = np.minimum(np.maximum(H, (-205.6, -179.6)), (205.6, 179.6)); C.donica(S, H, 1, .5, .8)
            for a, bb in ((-37, -8), (-35.0, 14), (12, -31)): C.kula_zieleni(S, X + sx * a, Y - sy * bb * -1 if False else Y + sy * bb, lod, 1.9, 2.0)
        for y in (-166.0, -172.5): C.totem(B, S, sx * (62.0 if y < -170 else 70.0), y, 15.0, 0, lod)
        for k, px in enumerate((86.0, 100.0)):                                  # kasy
            P = owal(5.2, 2.5, 12 if lod else 22, 2.8, sx * px, -168.5 + 2.4 * k); c = (sx * px, -168.5 + 2.4 * k, 1); S.plat([z_wys(P, Z0), z_wys(P, 1.0)], 'okladzina', od=c, zj=True); W = odsun(P, -.12); S.plat([z_wys(W, 1.0), z_wys(W, 2.7)], 'okno', od=c, zj=True, tafle=True); Dk = odsun(P, 1.0); S.plat([z_wys(W, 2.7), z_wys(Dk, 2.9), z_wys(Dk, 3.25), z_wys(odsun(P, .2), 3.5)], lambda i, j: ('obrys', 'okladzina', 'okladzina')[i], od=(*c[:2], 2.6), zj=True, gl=False); S.lico(z_wys(odsun(P, .2), 3.5), 'okladzina', kier=(0, 0, 1))
        # brama techniczna z boku
        S.lico([(sx * 192.0, -181.85, z), (sx * 203.0, -181.85, z), (sx * 203.0, 10.0, z), (sx * 192.0, 10.0, z)] if False else [(sx * 196.5, -20.0, z), (sx * 207.4, -20.0, z), (sx * 207.4, 24.0, z), (sx * 196.5, 24.0, z)], 'rama', kier=(0, 0, 1)); S.skrzynka(*sorted((sx * 158.0, sx * 196.0)), -12.0, 16.0, Z0, 8.4, 'okladzina', gora='dach'); S.lico([(sx * 196.05, -9.0, Z0), (sx * 196.05, 13.0, Z0), (sx * 196.05, 13.0, 7.0), (sx * 196.05, -9.0, 7.0)], 'metal', kier=(sx, 0, 0))
        if not lod: S.lico([(sx * 196.1, -8.0, 7.3), (sx * 196.1, 12.0, 7.3), (sx * 196.1, 12.0, 7.7), (sx * 196.1, -8.0, 7.7)], 'lampa', kier=(sx, 0, 0)); B.punkt('M_wjazd_%d' % (1 if sx > 0 else 2), (sx * 200.0, 2.0, Z0), (sx, 0, 0), szerokosc=22.0, wysokosc=6.9)
    for r in (176.0, 180.5, 185.0):                                             # złote łuki posadzki w narożach
        for q0 in (.20, .20 + PI / 2, .20 + PI, .20 + 1.5 * PI): t = np.linspace(q0, q0 + PI / 2 - .40, 6 if lod else 20); Q = na_owalu(r, r - 24, t, WY) + (0, CY); Q = Q[(np.abs(Q[:, 0]) < 205) & (np.abs(Q[:, 1]) < 179)]; S.listwa(z_wys(Q, Z0), .4, .03, 'mosiadz', konce=False) if len(Q) > 1 else None
    if lod: return
    for x, y, k in [(sx * a, b, c if sx > 0 else 180 - c) for sx in (-1, 1) for a, b, c in ((28, -172, 100), (48, -164, 100), (118, -174, 100), (140, -160, 120), (196, -174, 135), (201, -110, 180), (201, -58, 180), (201, 62, 180), (201, 112, 180), (196, 174, -135), (134, 172, -90), (84, 174, -90), (30, 176, -90))]: C.lampa(B, S, x, y, lod, 9.0, k, 2.2, 11.0)
    for i, (x, y) in enumerate(((-128, -150), (128, -150), (-196, -88), (196, -88), (-196, 88), (196, 88), (-126, 152), (126, 152), (-60, 172), (60, 172))): B.punkt('M_drzewo_%d' % (i + 1), (x, y, Z0))


def zbuduj():
    B = C.Budowla('23', 'stadion-galaktyczny', 'Stadion galaktyczny', DZ, 190.0, (92000, 16000)); I_.zapisz(B); B.impreza('im_tor', ('pusty', 'mecz', 'tor', 'festyn'), 'Tor dookoła boiska.')
    B.impreza('im_listwa_0', 'pusty', 'Zgaszona listwa otworu.'); B.impreza('im_listwa_1', ('mecz', 'tor', 'festyn'), 'Listwa otworu świeci na boisko.'); B.impreza('im_listwa_2', 'koncert', 'Listwa otworu w barwie widowiska.'); B.impreza('im_listwa_3', 'gala', 'Złota listwa gali.'); B.impreza('im_lampy_0', ('pusty', 'koncert', 'gala'), 'Zgaszone lampy boiska.'); B.impreza('im_lampy_1', ('mecz', 'tor', 'festyn'), 'Zapalone lampy boiska.')
    for lod in (0, 1):
        otoczenie(B, lod); beben(B, lod); dzialki(B, lod); misa(B, lod); korona(B, lod); platki(B, lod); wejscie(B, lod); n = 40 if lod else 96
        P = ow((PROG[0] - .3, PROG[1] - .3), n, PROG[2]); M = ow((69.0, 45.0), n, 3.0); I_.murawa(B, lod, CY, *BOISKO, M); I_.widowisko(B, lod, CY, P); I_.gala(B, lod, CY, P, 1.55)
        if not lod: I_.druzyny(B, CY, *BOISKO)
    B.dodatki['dach'] = {'otwarty': 0, 'zamkniety': 1, 'wydarzenia': {'pusty': 1}}; B.dodatki['miejsca'] = dict(trybuny=int(MIEJSC), boisko=list(BOISKO)); return B
