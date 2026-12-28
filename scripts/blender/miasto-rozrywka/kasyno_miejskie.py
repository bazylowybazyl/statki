# -*- coding: utf-8 -*-
"""KASYNO MIEJSKIE Z KOPUŁĄ: witrażowa kopuła od fioletu przez szafir do lazuru w złotej kracie, na niej obracająca się latarnia z kartami.
Od ulicy pawilony po łuku z arkadami i salą gry za szkłem, pośrodku łukowy portal w rzędach żarówek, z lewej wieża ze ściętym szczytem
w kształcie żetonu i lądowiskiem, z prawej pawilon automatów ze złotą kulą. Użytkownik przyjął projekt 2026-12-28.

`dok` 2 z kilku metrów, 1 z ulicy, 0 z daleka; ten sam opis buduje wszystkie trzy poziomy. Podgląd i eksport: `buduj.py kasyno-miejskie`.
"""
import math
import numpy as np
import auta
import czesci as C
import fontanny as F
import kasyna_czesci as K
import kasyna_wnetrza as W
import klasyka as X
import liscie
import postacie as L
import taras as T
from czesci import Z0
from siatka import A, PI, jedn, odsun, owal, z_wys, zaokr

DZ = (104.0, 104.0); CX, CY = 0.0, 14.0                       # działka i środek kopuły
RB, ZB = 26.0, 14.5                                           # bęben: promień i wysokość gzymsu
RA, RS, RW = 39.4, 36.4, 27.3                                 # łuk pawilonów: lico arkad, szyba sali, tylna ściana sali
ZT, ZA, ZL = .42, 7.6, 11.5                                   # posadzka podcienia, wierzch arkad, dach
NAWA = math.radians(12.0); NAWY = [math.radians(-90 + s * (18 + 12 * k)) for k in range(5) for s in (-1, 1)]      # kąty osi arkad
WL, WP = (-39.0, 1.0), (37.0, -15.0)                          # wieża i pawilon automatów
YB = CY - RA - 3.2                                            # lico portalu
SC, SG, SP, SD, ZL_, CZER = 'kamien', 'kamien-4', 'kamien-2', 'kamien-3', 'zloto-okucia', 'karmin-ciche'


def pol(a, r): return (CX + r * math.cos(a), CY + r * math.sin(a))


def sektor(r, z, n, a0=-PI * .9, a1=-PI * .1): a = np.linspace(a0, a1, n + 1); return np.stack([CX + r * np.cos(a), CY + r * np.sin(a), 0 * a + z], 1)


def rama(a, r): return X.Rama((*pol(a, r), 0), (math.cos(a), math.sin(a), 0))


def pas_zarowek(S, P, kier, odstep, r, dok, faza=0, zamk=False, wys=.34, od=None, banki=False):
    """Rząd żarówek po łamanej: z bliska prawdziwe bańki, z ulicy i z daleka świecąca wstęga w tym samym miejscu (P — punkty 3D na ścianie pionowej)."""
    if dok > 1 and banki: return X.rzad_zarowek(S, P, kier, odstep, r, faza, zamk, dok)
    P = np.asarray(P, float); P = P if dok else P + X.przed(dok) * jedn(np.array([kier(q) if callable(kier) else kier for q in P], float)); S.plat([P - (0, 0, wys / 2), P + (0, 0, wys / 2)], 'zarowki', od=od or (CX, CY, 5), zj=zamk, uv='pas'); return faza


def kolumna_deco(S, x, y, z0, z1, r, dok, m='marmur', kan=16):
    """Kolumna w stylu art déco: schodkowa baza, trzon w szerokich kanelach, złota głowica z trzech kielichów."""
    n = 16 if dok > 1 else 10 if dok else 6; h = z1 - z0
    X.tocz(S, x, y, [(r * 1.5, z0, m), (r * 1.5, z0 + r * .5, m), (r * 1.28, z0 + r * .56, m), (r * 1.28, z0 + r * .95, ZL_), (r * 1.08, z0 + r * 1.02, ZL_), (r * 1.08, z0 + r * 1.2, m), (r, z0 + r * 1.25)], n)
    zg = z1 - r * 2.6; X.tocz(S, x, y, [(r * .95, zg, ZL_), (r * 1.12, zg + r * .25, ZL_), (r * 1.0, zg + r * .45, ZL_), (r * 1.12, zg + r * .75, ZL_), (r * 1.42, zg + r * 1.35, ZL_), (r * 1.25, zg + r * 1.45, ZL_), (r * 1.7, zg + r * 2.2, ZL_), (r * 1.7, zg + r * 2.35, m), (r * 1.85, zg + r * 2.4, m), (r * 1.85, z1)], n); S.lico(z_wys(owal(r * 1.85, r * 1.85, n, 2, x, y), z1), m, kier=(0, 0, 1))
    if dok > 1:
        k = 5; P = np.array([(r * (1 - .10 * math.sin(PI * j / (k - 1))) * math.cos((i + .5 - .44 * math.cos(PI * j / (k - 1))) * 2 * PI / kan), r * (1 - .10 * math.sin(PI * j / (k - 1))) * math.sin((i + .5 - .44 * math.cos(PI * j / (k - 1))) * 2 * PI / kan)) for i in range(kan) for j in range(k)]); X.trzon(S, x, y, P, [(z0 + r * 1.2, 1.0), (zg + .02, .95)], m, 40)
    else: X.tocz(S, x, y, [(r, z0 + r * 1.2, m), (r * .95, zg)], n)


# ------------------------------------------------------------------------------------------------ kopuła

def czasza(u, v):
    """Punkt i normalna czaszy w siatce kraty: u = kąt + 1,25 f, v = kąt − 1,25 f, f — wysokość 0…1."""
    f = np.clip((u - v) / 2.5, 0.0, .84); t = (u + v) / 2; R = 6.0 + (RB - 6.6) * np.maximum(1 - f ** 2.05, 0) ** (1 / 2.05); d = 1e-4; f2 = np.clip(f + d, 0, .9); R2 = 6.0 + (RB - 6.6) * np.maximum(1 - f2 ** 2.05, 0) ** (1 / 2.05); dr, dz = R2 - R, 20.0 * (f2 - f); n = jedn(np.stack([dz * np.cos(t), dz * np.sin(t), -dr], -1)); return np.stack([CX + R * np.cos(t), CY + R * np.sin(t), ZB + 20.0 * f], -1), n


def kopula_glowna(B, S, dok, lod):
    n = 96 if dok > 1 else 64 if dok else 28; O = lambda r, m=n: owal(r, r, m, 2, CX, CY); D = math.radians(15.0)
    # bęben od tyłu: piętnaście pól z wysokimi oknami między pilastrami
    w = 2 * RB * math.tan(D / 2)
    for k in range(-1, 14):
        a = k * D; r = rama(a, RB); X.mur(S, r, -w / 2, w / 2, 1.0, 9.6, [(0, 2.3, 2.8, 5.9, True)], SC, min(dok, 1)); X.okno(S, tuple(r.pkt([(0, 2.3)], [0.0])[0]), r.n, 2.8, 5.9, X.zgaszone(tuple(r.pkt([(0, 2.3)], [0.0])[0]), 0.45), SG, dok=min(dok, 1), szprosy=(3, 3), szer=.28)
        if dok: [X.pilaster(S, r, e * (w / 2 - .42), 1.0, 9.6, .72, .22, SG, ZL_, min(dok, 1)) for e in (-1, 1)]
    PB = np.array([pol(D * (k - .5), RB / math.cos(D / 2)) for k in range(-1, 15)]); X.wyciag(S, PB, [(.35, Z0, SD), (.35, .62, SD), (.20, .86, SD), (.02, .92, SD), (0, 1.0)], zamk=False)
    X.wyciag(S, O(RB), [(.02, 9.6, SG), (.30, 9.66, SG), (.30, 9.95, ZL_), (.42, 10.02, SG), (.42, 11.30, SG), (.52, 11.38, ZL_), (.52, 11.50, 'karmin-ciche'), (.46, 11.52, 'karmin-ciche'), (.46, 12.66, ZL_), (.52, 12.68, ZL_), (.52, 12.80, SG), *X.zmat(X.luk(.52, 12.80, 1.15, 13.30, True, 5 if dok > 1 else 2), SG), (1.25, 13.34, SG), (1.25, 13.72, ZL_), (1.15, 13.80, SG), (.40, 14.10, SG), (.10, 14.42, ZL_), (-.45, ZB + .06)], zamk=True)
    pas_zarowek(S, z_wys(O(RB + .47), 12.08), lambda q: (q[0] - CX, q[1] - CY, 0), .95, .15, dok, zamk=True, wys=.72)
    # czasza: wypukłe szybki witraża, barwa zmienia się zygzakiem co rząd rombów
    if True:
        g = 4 if dok > 1 else 2 if dok else 1; q = np.linspace(0, 1, g + 1); los = np.random.default_rng(21); rz = ('fiolet', 'fiolet', 'szafir', 'szafir', 'szafir', 'lazur', 'lazur', ZL_, ZL_)
        for i in range(24):
            for m in range(9):
                u0, v0 = (i + m) * D - D / 2, i * D - D / 2; U, V = np.meshgrid(u0 + q * D, v0 + q * D, indexing='ij'); P, N = czasza(U, V); f = (U - V) / 2.5; b = .17 * (1 - (2 * q[:, None] - 1) ** 2) * (1 - (2 * q[None] - 1) ** 2); P = P + N * b[..., None] * ((f >= 0) & (f <= .84))[..., None]; mt = rz[m]; mt = mt if mt == ZL_ or los.uniform() < .58 else mt + '-2'; gr = S.grupa(); da, dc = (np.gradient(b, q, axis=k)[..., None] for k in (0, 1)); Tu, Tv = np.gradient(P - N * b[..., None], q, axis=0), np.gradient(P - N * b[..., None], q, axis=1); Np = jedn(np.cross(Tu + N * da, Tv + N * dc)); Np = Np * np.where((Np * N).sum(-1, keepdims=True) < 0, -1, 1); Np = np.where(np.isfinite(Np).all(-1, keepdims=True) & (np.linalg.norm(Np, axis=-1, keepdims=True) > .5), Np, N)
                for a in range(g):
                    for c in range(g):
                        if f[a + 1, c] <= 1e-6 or f[a, c + 1] >= .84 - 1e-6: continue
                        S.lico([P[a, c], P[a + 1, c], P[a + 1, c + 1], P[a, c + 1]], mt, nor=[Np[a, c], Np[a + 1, c], Np[a + 1, c + 1], Np[a, c + 1]], grupa=gr)
        f = np.linspace(0, .84, 12 if dok > 1 else 9)
    if dok:
        for i in range(24):
            for e in (-1, 1): t = (i - .5) * D; P, N = czasza(t + f * (1.25 + e * 1.25), t - f * (1.25 - e * 1.25)); S.rura(P + N * .07, .13 if dok > 1 else .15, ZL_, 5 if dok > 1 else 3, gl=dok > 1)
        for m in range(1, 7):                                                    # żarówka na każdym skrzyżowaniu kraty
            for i in range(24): u, v = (i + m) * D - D / 2, i * D - D / 2; P, N = czasza(np.array(u), np.array(v)); X.zarowka(S, tuple(P + N * .16), tuple(N), .15 if dok > 1 else .19, i * 3 + m * 2, ZL_, dok, 5)
        czepiec(S, dok)
    else:                                                                       # z daleka krata to płaskie paski na krawędziach rombów, czepiec to gładki stożek
        for i in range(24):
            for m in range(8):
                u0, v0 = (i + m) * D - D / 2, i * D - D / 2
                for (ua, va), (ub, vb) in (((u0, v0), (u0 + D, v0)), ((u0, v0 + D), (u0, v0))):
                    P, N = czasza(np.array((ua, ub)), np.array((va, vb))); f = np.clip((np.array((ua, ub)) - np.array((va, vb))) / 2.5, -1, 1)
                    if f.max() > 1e-6: b = jedn(np.cross(P[1] - P[0], N.mean(0))) * .15 if np.linalg.norm(P[1] - P[0]) > .1 else None; (S.lico([P[0] + N[0] * .12 - b, P[1] + N[1] * .12 - b, P[1] + N[1] * .12 + b, P[0] + N[0] * .12 + b], ZL_, kier=tuple(N.mean(0))) if b is not None else None)
        R, Zz, N = krzywa(np.array((.83, .93, 1.0))); X.tocz(S, CX, CY, [(R[0] + .4, Zz[0] - .2, CZER), (R[0] + .4, Zz[0] + .6, ZL_), (R[1], Zz[1], ZL_), (R[2], Zz[2])], 24); a = np.arange(24) * PI / 12; pas_zarowek(S, z_wys(np.stack([CX + (R[0] + .42) * np.cos(a), CY + (R[0] + .42) * np.sin(a)], 1), Zz[0] + .30), lambda c: (c[0] - CX, c[1] - CY, 0), .95, .15, 0, zamk=True, wys=.46)
        for q in a: c, s = math.cos(q), math.sin(q); L_ = np.stack([CX + (R + N[:, 0] * .30) * c, CY + (R + N[:, 0] * .30) * s, Zz + N[:, 1] * .30], 1); b = np.array((-s, c, 0)) * .075; S.plat([L_ - b, L_ + b], 'obrys', kier=(c * .4, s * .4, 1), gl=False)
    latarnia(B, S, dok, lod)


def krzywa(f):
    """Promień i wysokość czaszy oraz normalna (w przekroju) dla f 0…1."""
    R = lambda q: 6.0 + (RB - 6.6) * np.maximum(1 - q ** 2.05, 0) ** (1 / 2.05); f = np.asarray(f, float); d = 1e-3; a, b = np.clip(f - d, 0, 1), np.clip(f + d, 0, 1); n = jedn(np.stack([20.0 * (b - a), R(a) - R(b)], -1)); return R(f), ZB + 20.0 * f, n


def czepiec(S, dok):
    """Złoty czepiec nad kratą: dwadzieścia cztery wypukłe płatki, między nimi wałki z linią światła, na dole wieniec żarówek."""
    D = math.radians(15.0); k, g = (9, 5) if dok > 1 else (5, 2); f = .825 + .175 * np.linspace(0, 1, k) ** .8; R, Zz, N = krzywa(f); q = np.linspace(0, 1, g + 1)
    for i in range(24):
        t = (i + q) * D; w = (.30 * np.sin(PI * q))[None] * np.minimum(1, (R[:, None] - 6.0) / 6.0 + .15); G = np.stack([CX + (R[:, None] + N[:, :1] * w) * np.cos(t)[None], CY + (R[:, None] + N[:, :1] * w) * np.sin(t)[None], Zz[:, None] + N[:, 1:] * w], -1); S.plat([G[j] for j in range(k)], ZL_, od=(CX, CY, ZB)); a = i * D; L_ = np.stack([CX + R * math.cos(a), CY + R * math.sin(a), Zz], 1); Nr = np.stack([N[:, 0] * math.cos(a), N[:, 0] * math.sin(a), N[:, 1]], 1); S.rura(L_ + Nr * .06, .15, ZL_, 6 if dok > 1 else 3, gl=dok > 1); b = np.array((-math.sin(a), math.cos(a), 0)) * (.045 if dok > 1 else .07); S.plat([L_ + Nr * .235 - b, L_ + Nr * .235 + b], 'obrys', kier=(math.cos(a) * .4, math.sin(a) * .4, 1), gl=False)
    n = 96 if dok > 1 else 48; a = np.arange(n) * 2 * PI / n; r, z, m = krzywa(.84); O = np.stack([CX + r * np.cos(a), CY + r * np.sin(a)], 1); X.wyciag(S, O, [(.05, z - .30, ZL_), (.45, z - .22, ZL_), (.55, z - .05, 'karmin-ciche'), (.55, z + .50, ZL_), (.45, z + .62, ZL_), (-.35, z + .60)], zamk=True); pas_zarowek(S, z_wys(odsun(O, .57), z + .22), lambda c: (c[0] - CX, c[1] - CY, 0), .95, .15, dok, zamk=True, wys=.46)


def latarnia(B, S, dok, lod):
    """Szczyt: okrągła galeryjka z arkadami, daszek z żarówkami, mała kopuła i na maszcie obracający się graniastosłup z czterech kart."""
    z = ZB + 19.4; n = 48 if dok > 1 else 32 if dok else 12; O = lambda r: owal(r, r, n, 2, CX, CY); X.tocz(S, CX, CY, [(7.5, -1.9, ZL_), (7.5, -.5, ZL_), (7.2, -.2, ZL_), (7.2, .15, SG), (6.7, .30, SG), (6.7, .55, SG), (6.3, .60)], n, z=z); ap, w = 5.4, 2 * 5.4 * math.tan(PI / 8); z0, z1 = z + .55, z + 5.4
    S.lico(z_wys(O(6.4), z + .56), SP, kier=(0, 0, 1)); X.tocz(S, CX, CY, [(3.0, .55, 'schody-cieple'), (3.0, 5.4)], 20 if dok > 1 else 10 if dok else 6, z=z)
    for i in range(8):
        a = i * PI / 4; r = X.Rama((CX + ap * math.cos(a), CY + ap * math.sin(a), 0), (math.cos(a), math.sin(a), 0)); X.mur(S, r, -w / 2, w / 2, z0, z1, [(0, z0, 3.0, 4.3, True)], CZER if dok else SG, dok)
        if dok: X.wyciag(S, X.rama_luku(3.0, 4.3, True, 14 if dok > 1 else 6) + (0, z0), [(.30, 0, ZL_), (.30, .10, ZL_), (.20, .16, SG), (0, .10, SG), (0, -.55)], rama=r, zamk=False); b = a + PI / 8; kolumna_deco(S, CX + 5.95 * math.cos(b), CY + 5.95 * math.sin(b), z0, z1, .27, min(dok, 1), 'marmur')
    X.wyciag(S, O(5.6), [(.1, z + 5.35, SG), (.6, z + 5.45, SG), (1.7, z + 6.0, ZL_), (1.85, z + 6.05, 'karmin-ciche'), (1.85, z + 6.95, ZL_), (1.95, z + 7.0, ZL_), (1.95, z + 7.2, SG), (1.2, z + 7.55)], zamk=True); pas_zarowek(S, z_wys(O(7.47), z + 6.5), lambda q: (q[0] - CX, q[1] - CY, 0), .80, .16, dok, zamk=True, wys=.72)
    prof = X.krzywa_kopuly(6.8, 4.7, 10 if dok > 1 else 8 if dok else 4, .7, 2.0); X.kopula(S, CX, CY, z + 7.5, prof, n, 'lazur-cichy', ZL_, 8, 0, dok, 0.0, .24); X.tocz(S, CX, CY, [(.95, 12.1, ZL_), (.95, 12.35, ZL_), (.45, 12.6, ZL_), (.30, 13.0, ZL_), (.26, 13.4)], 16 if dok > 1 else 6, z=z); S.rura([(CX, CY, z + 13.0), (CX, CY, z + 13.9)], .22, ZL_, 8)
    Q = B.cz(lod, 'ruch_latarnia'); zc = z + 17.2; ka = zaokr(-1.85, 1.85, -3.05, 3.05, .38, 5 if dok > 1 else 2 if dok else 1)
    for i, rodzaj in enumerate(K.KOLORY):
        t = i * PI / 2; R = X.Rama((CX + 1.95 * math.cos(t), CY + 1.95 * math.sin(t), zc), (math.cos(t), math.sin(t), 0)); X.wyciag(Q, ka, [(0, -.12, ZL_), (.05, .0, ZL_), (.05, .08, ZL_), (-.02, .10, 'biel-sw'), (-.10, .10)], rama=R, zamk=True); Q.grupa(); Q.lico(R.pkt(odsun(ka, -.09), np.full(len(ka), .10)), 'biel-sw', kier=tuple(R.n)); mz = 'karmin' if rodzaj in ('kier', 'karo') else 'czern'; X.znak(Q, X.Rama(tuple(R.pkt([(0, 0)], [.10])[0]), tuple(R.n)), rodzaj, 1.25, .16, mz, dok)
        if dok: [X.znak(Q, X.Rama(tuple(R.pkt([(e * 1.38, e2 * 2.42)], [.10])[0]), tuple(R.n)), rodzaj, .30, .05, mz, 1) for e, e2 in ((-1, 1), (1, -1))]
    for e in (-1, 1): X.wyciag(Q, [(CX - 2, CY - 2), (CX + 2, CY - 2), (CX + 2, CY + 2), (CX - 2, CY + 2)], [(-.3, zc + e * 3.25 - .12, ZL_), (.05, zc + e * 3.25 - .10, ZL_), (.05, zc + e * 3.25 + .10, ZL_), (-.3, zc + e * 3.25 + .12)], zamk=True); Q.lico([(CX + a * 1.8, CY + b * 1.8, zc + e * 3.37) for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))], ZL_, kier=(0, 0, e))
    for a, b in ((1.9, 1.9), (-1.9, 1.9), (-1.9, -1.9), (1.9, -1.9)): Q.rura([(CX + a, CY + b, zc - 3.2), (CX + a, CY + b, zc + 3.2)], .13, 'linia-ciepla', 8 if dok > 1 else 4)
    X.tocz(Q, CX, CY, [(1.5, 3.35, ZL_), (.6, 4.0, ZL_), (.35, 4.3, ZL_), (.45, 4.6, ZL_), (.12, 5.0, ZL_), (0, 6.6)], 16 if dok > 1 else 6, z=zc)
    if lod == 0: B.ruch('ruch_latarnia', 'obrot', (CX, CY, zc), (0, 0, 1), 'Latarnia z czterema kartami na szczycie kopuły obraca się.', okres=18, cien=False); B.punkt('M_lampa_ostrz_1', (CX, CY, zc + 6.6))


# ------------------------------------------------------------------------------------------------ pawilony po łuku

def sala(B, S, dok):
    """Sala gry w łuku za szybami: wspólna posadzka i sufit, w każdej nawie co innego: automaty, ruletka, karty, bar, kasa."""
    S.wn = True; m = 12 if dok < 2 else 24; z, zs = ZT + .03, 6.9; q = lambda a, b, mt, k: S.plat([a, b], mt, kier=k, gl=False)
    if dok > 1: rr = np.linspace(RS - .05, RW, 8); al = np.linspace(-PI * .9, -PI * .1, 73); [S.lico([(*pol(al[i], rr[j]), z), (*pol(al[i + 1], rr[j]), z), (*pol(al[i + 1], rr[j + 1]), z), (*pol(al[i], rr[j + 1]), z)], ('posadzka', 'posadzka-3')[(i + j) % 2], kier=(0, 0, 1)) for i in range(72) for j in range(7)]
    else: q(sektor(RS - .05, z, m), sektor(RW, z, m), 'posadzka', (0, 0, 1))
    S.plat([sektor(RW, z, m), sektor(RW, zs, m)], 'kamien', od=(CX, CY, 3)); h0, h1, zh = -PI / 2 - NAWA, -PI / 2 + NAWA, ZT + 9.95; S.plat([sektor(RW, zs, 4, h0, h1), sektor(RW, zh, 4, h0, h1)], 'kamien', od=(CX, CY, 3)); q(sektor(RS - .05, zh, 4, h0, h1), sektor(RW, zh, 4, h0, h1), 'kamien-4', (0, 0, -1)); [q(sektor(RS - .05, zs, m, *k), sektor(RW, zs, m, *k), 'kamien-4', (0, 0, -1)) for k in ((-PI * .9, h0), (h1, -PI * .1))]
    for a, e in ((h0, 1), (h1, -1)): p0, p1 = pol(a, RS - .05), pol(a, RW); S.lico([(*p0, zs), (*p1, zs), (*p1, zh), (*p0, zh)], 'kamien', kier=(-math.sin(a) * e, math.cos(a) * e, 0))
    for a, e in ((-PI * .9 + .013, 1), (-PI * .1 - .013, -1)) if dok else ():      # ściany na obu końcach sali: boazeria, kamień, złoty znak
        p0, p1 = np.array(pol(a, RS - .05)), np.array(pol(a, RW)); R_ = X.Rama((*((p0 + p1) / 2), 0), (-math.sin(a) * e, math.cos(a) * e, 0)); h = np.linalg.norm(p1 - p0) / 2; pr = lambda x0, x1, z0, z1, d_: R_.pkt([(x0, z0), (x1, z0), (x1, z1), (x0, z1)], np.full(4, d_)); S.lico(pr(-h, h, z, zs, 0), 'kamien', kier=tuple(R_.n)); S.lico(pr(-h, h, z, z + 1.3, .05), 'mahon', kier=tuple(R_.n)); S.lico(pr(-h, h, z + 1.3, z + 1.38, .06), ZL_, kier=tuple(R_.n)); X.znak(S, X.Rama(tuple(R_.pkt([(0, z + 3.7)], [.02])[0]), tuple(R_.n)), 'pik' if e > 0 else 'kier', .95, .12, ZL_, min(dok, 1))
    X.wyciag(S, sektor(RW, 0, m)[:, :2], [(0, z, 'mahon'), (.06, z + 1.2, 'mahon'), (.12, z + 1.3, ZL_), (0, z + 1.34)], zamk=False) if dok else None
    for a in (NAWY if dok else ()):
        r = rama(a, RW); [X.pilaster(S, r, x, z + 1.34, zs, .55, .14, SG, ZL_, 1) for x in (-2.6, 2.6)]; S.grupa(); S.lico(r.pkt(X.rama_luku(3.2, 4.2, True, 8 if dok > 1 else 4) + (0, z + 1.5), np.full(11 if dok > 1 else 7, .03)), 'aksamit', kier=tuple(r.n)); X.znak(S, X.Rama(tuple(r.pkt([(0, z + 3.6)], [.06])[0]), tuple(r.n)), K.KOLORY[NAWY.index(a) % 4], .75, .10, ZL_, 1)
    kat = lambda a: math.degrees(a) + 90; bl = dok > 1; d = dok; gos = lambda *n: n if bl else n[:1]
    for i, a in enumerate(NAWY):
        if not dok: break
        rodz = ('automaty', 'automaty', 'ruletka', 'karty', 'automaty', 'ruletka', 'kasa', 'bar', 'automaty', 'automaty')[i]
        if rodz == 'automaty':
            for j, rr in enumerate((33.6, 30.2)): [W.automat(S, *pol(a + (k - 2) * 1.14 / rr, rr), z, kat(a + (k - 2) * 1.14 / rr), i + j + k, d if j == 0 else 1, (i * 3 + k + j) if ((k + 2 * j + i) % 4 == 0 and bl and j == 0) or (j == 0 and k == 2 and not bl) else None) for k in range(5)]
        elif rodz == 'ruletka': W.ruletka(B, S, *pol(a, 32.6), z, kat(a) + 6, d, gos(1, 4, 7), i); W.stolik(B, S, *pol(a + .075, 29.6), z, kat(a) + 150, 1, gos(2, 5), i)
        elif rodz == 'karty': W.stolik(B, S, *pol(a - .05, 33.2), z, kat(a) + 180, d, gos(2, 5, 8), i); W.stolik(B, S, *pol(a + .06, 30.6), z, kat(a) + 160, 1, gos(3, 6), i)
        elif rodz == 'bar': W.lada(B, S, *pol(a, 29.0), z, kat(a), 5.4, d, gos(3, 6, 10), True); [T.stolik_kawiarniany(S, *pol(a + e * .05, 33.4), z, min(d, 1) if not bl else 2, i + e, False, 2 if bl else 0) for e in (-1, 1)]
        else: W.lada(B, S, *pol(a, 29.0), z, kat(a), 4.4, d, gos(15, 4), False); W.poslupki(S, [pol(a - .05, 32.0), pol(a, 32.4), pol(a + .05, 32.0)], z, d)
        if i % 4 == 0 or not bl: W.zyrandol(B, S, *pol(a, 32.2), zs - .9, .95, d, 8, .8, lampa=d == 1)
        else: S.lico([(*(np.array(pol(a, 32.2)) + .85 * np.array((math.cos(t), math.sin(t)))), zs - .02) for t in np.arange(16) * PI / 8], 'lampa-cicha', kier=(0, 0, -1)); B.lampa(*pol(a, 32.2), zs - .5, 1.0, 2.5) if d == 1 else None
    if dok:                                                                     # hol za portalem: żyrandol, dywan, goście
        W.zyrandol(B, S, 0, CY - 31.4, 8.2, 1.9, d, 10, 1.9, lampa=d == 1); S.lico([(-1.7, CY - RS + .1, z + .012), (1.7, CY - RS + .1, z + .012), (1.7, CY - 28.2, z + .012), (-1.7, CY - 28.2, z + .012)], 'aksamit', kier=(0, 0, 1)); W.lada(B, S, 0, CY - 28.6, z, 0, 4.6, 1, gos(2, 9), True)
        if bl: [L.osoba(S, x, y, z, k, nr, p, nr % 4, nr, 1) for x, y, k, nr, p in ((-.8, CY - 34.6, 80, 6, 'idzie'), (.6, CY - 33.0, -95, 1, 'idzie'), (2.6, CY - 33.8, 200, 11, 'rozmowa'), (1.8, CY - 34.2, 25, 4, 'rozmowa'))]
    S.wn = False


def pawilony(B, S, dok, lod):
    m = 12; w = 2 * RA * math.tan(NAWA / 2); PV = np.array([pol(-PI * .9 + NAWA * k, RA / math.cos(NAWA / 2)) for k in range(m + 1)]); d = dok
    for i, a in enumerate(NAWY):                                                 # arkady
        r = rama(a, RA); X.mur(S, r, -w / 2, w / 2, ZT, ZA, [(0, ZT, 6.0, 6.2, True)], SC, dok); O = X.rama_luku(6.0, 6.2, True, 22 if dok > 1 else 10 if dok else 5) + (0, ZT)
        X.wyciag(S, O, [(.62, 0, SG), (.62, .10, SG), (.54, .16, ZL_), (.48, .16, SG), (.14, .16, ZL_), (.08, .12, SG), (0, .06, SG), (0, -.9)] if dok else [(.5, .06, SG), (0, .06, SG), (0, -.9)], rama=r, zamk=False)
        if not dok: Oa, Ob = (X.rama_luku(6.0 + 2 * q, 6.2 + q, True, 6) + (0, ZT) for q in (.16, .46)); S.plat([r.pkt(Oa, np.full(len(Oa), .20)), r.pkt(Ob, np.full(len(Ob), .20))], 'zarowki', kier=tuple(r.n), uv='pas'); O2 = owal(.85, .85, 6, 2); S.grupa(); S.lico(r.pkt(O2 + (0, 8.62), np.full(6, .30)), 'biel-sw', kier=tuple(r.n)); continue
        X.mur(S, X.Rama(tuple(r.pkt([(0, 0)], [-.9])[0]), tuple(-r.n)), -w / 2 + .1, w / 2 - .1, ZT, ZA, [(0, ZT, 6.0, 6.2, True)], SP, 1); Oz = X.rama_luku(6.62, 6.51, True, 40) + (0, ZT); Oz = Oz[(Oz[:, 1] > ZT + .6)]
        if dok > 1: X.rzad_zarowek(S, r.pkt(Oz, np.full(len(Oz), .15)), tuple(r.n), .74, .105, i * 26, False, dok, ZL_, 9)
        else: Oa, Ob = (X.rama_luku(6.0 + 2 * q, 6.2 + q, True, 10) + (0, ZT) for q in (.18, .44)); S.plat([r.pkt(Oa, np.full(len(Oa), .17)), r.pkt(Ob, np.full(len(Ob), .17))], 'zarowki', kier=tuple(r.n), uv='pas')
        # szyba sali: trzy pola w złotych ramach, cokół z orzecha
        rs = rama(a, RS); ws = 2 * RS * math.tan(NAWA / 2); p = ws / 3
        for j in range(3): x0, x1 = -ws / 2 + p * j + .06, -ws / 2 + p * (j + 1) - .06; [(S.grupa(), S.lico(rs.pkt([(x0, z0), (x1, z0), (x1, z1), (x0, z1)], np.zeros(4)), 'szyba', kier=tuple(rs.n))) for z0, z1 in ((.92, 4.7), (4.82, 6.62))]
        S.lico(rs.pkt([(-ws / 2, ZT), (ws / 2, ZT), (ws / 2, .86), (-ws / 2, .86)], np.full(4, .04)), 'mahon', kier=tuple(rs.n)); S.lico(rs.pkt([(-ws / 2, 6.66), (ws / 2, 6.66), (ws / 2, 7.05), (-ws / 2, 7.05)], np.full(4, .04)), SG, kier=tuple(rs.n)); g = lambda q0, q1, b: S.belka(tuple(rs.pkt([q0], [.02])[0]), tuple(rs.pkt([q1], [.02])[0]), b, .10, ZL_)
        [g((-ws / 2 + p * j, .84), (-ws / 2 + p * j, 6.66), .12) for j in range(4)]; [g((-ws / 2, zz), (ws / 2, zz), .12) for zz in (.88, 4.76, 6.66)]; [g((-ws / 2 + p * (j + .5), 4.8), (-ws / 2 + p * (j + .5), 6.66), .05) for j in range(3)] if dok > 1 else None
        # medalion na czerwonym fryzie
        c = tuple(r.pkt([(0, 8.62)], [.02])[0]); R2 = X.Rama(c, tuple(r.n)); O2 = owal(.80, .80, 18 if dok > 1 else 12, 2); X.wyciag(S, O2, [(.10, 0, ZL_), (.10, .10, ZL_), (0, .14, ZL_), (-.05, .08)], rama=R2, zamk=True); S.grupa(); S.lico(R2.pkt(O2, np.full(len(O2), .07)), 'biel-sw', kier=tuple(r.n)); rodz = K.KOLORY[(i // 2 + i % 2 * 2) % 4]; X.znak(S, X.Rama(tuple(r.pkt([(0, 8.62)], [.09])[0]), tuple(r.n)), rodz, .52, .08, 'karmin' if rodz in ('kier', 'karo') else 'czern', dok)
    for Pv in (PV[:6], PV[7:]): X.wyciag(S, Pv, [(0, ZA, SG), (.12, ZA + .04, SG), (.12, ZA + .22, ZL_), (.02, ZA + .28, 'karmin-ciche'), (.02, 9.52, ZL_), (.14, 9.56, ZL_), (.14, 9.70, 'posadzka-2'), (.10, 9.72, 'posadzka-2'), (.10, 10.34, ZL_), (.16, 10.36, ZL_), (.16, 10.48, SG), *X.zmat(X.luk(.16, 10.48, .72, 10.92, True, 4 if dok > 1 else 1), SG), (.80, 10.94, SG), (.80, 11.22, SG), (.72, 11.28, SG), (.60, 11.34, SG), (-.2, ZL)], zamk=False, konce=(True, True)); pas_zarowek(S, z_wys(odsun(Pv, .12, False), 10.03), lambda q: (q[0] - CX, q[1] - CY, 0), .74, .13, dok, wys=.60, banki=True)
    POL = ((-PI * .9, -PI / 2 - NAWA), (-PI / 2 + NAWA, -PI * .1))               # lewe i prawe skrzydło bez portalu
    # ściana za portalem: domyka wycięty fryz po obu stronach łuku
    x5, y5 = PV[7]; X.mur(S, X.Rama((0, y5, 0), (0, -1, 0)), -x5, x5, ZT, ZL, [(0, ZT, 9.7, 10.25, True)], SC, dok); X.wyciag(S, np.array([PV[5], PV[7]]), [(0, 10.72, SG), *X.zmat(X.luk(.16, 10.72, .72, 10.95, True, 3 if dok > 1 else 1), SG), (.80, 10.96, SG), (.80, 11.22, SG), (.60, 11.34, SG), (-.2, ZL)], zamk=False)
    if dok: [kolumna_deco(S, *pol(-PI * .9 + NAWA * k, RA + .62), ZT, ZA + .02, .44, dok) for k in range(m + 1) if k != 6]
    # podcień: stopnie, posadzka, sufit z rzędem lamp
    X.wyciag(S, PV, [(1.95, Z0, 'marmur'), (1.95, .27, 'marmur'), (1.60, .27, 'marmur'), (1.60, ZT, 'marmur'), (1.55, ZT)], zamk=False, konce=(True, True)); n = 24 if dok > 1 else 12; S.plat([sektor(RA + 1.96, ZT, n), sektor(RS, ZT, n)], SG, kier=(0, 0, 1), gl=False); [S.plat([sektor(RA - .4, 7.05, n, *k), sektor(RS, 7.05, n, *k)], SG, kier=(0, 0, -1), gl=False) for k in POL] if dok else None
    if dok > 1: S.plat([sektor(38.9, ZT + .006, 48), sektor(38.4, ZT + .006, 48)], SD, kier=(0, 0, 1), gl=False); [X.rzad_zarowek(S, sektor(37.7, 7.05, 30, *k), (0, 0, -1), 1.5, .17, 0, False, 2, ZL_) for k in POL]
    elif dok: [S.plat([sektor(38.0, 7.03, n, *k), sektor(37.4, 7.03, n, *k)], 'zarowki', kier=(0, 0, -1), uv='pas') for k in POL]
    if not dok: S.plat([sektor(RS, ZT, 12), sektor(RS, 7.0, 12)], lambda i, j: None if j in (5, 6) else 'szklo-hali', od=(CX, CY, 3), tafle=True)
    # ściany na końcach skrzydeł
    for a, e in ((-PI * .9, -1), (-PI * .1, 1)): p, q = np.array(pol(a, RA + .3)), np.array(pol(a, RB)); nn = (-math.sin(a) * e, math.cos(a) * e, 0); R = X.Rama((*((p + q) / 2), 0), nn); h = np.linalg.norm(p - q) / 2; osie = (-4.2, 0, 4.2); X.mur(S, R, -h, h, Z0, ZL, [(o, 1.6, 2.4, 5.2, True) for o in osie], SC, dok); [X.okno(S, tuple(R.pkt([(o, 1.6)], [0.0])[0]), nn, 2.4, 5.2, X.zgaszone(tuple(R.pkt([(o, 1.6)], [0.0])[0]), 0.4), SG, dok=dok, szer=.26) for o in osie]; S.lico(R.pkt([(-h, 9.6), (h, 9.6), (h, 9.72), (-h, 9.72)], np.full(4, .04)), 'obrys', kier=nn)
    taras(B, S, dok, lod)


def taras(B, S, dok, lod):
    """Dach pawilonów: drewniany pomost, balustrada, stoliki pod parasolami, bar i donice; życie widoczne z góry."""
    m = 12; n = 48 if dok > 1 else 24 if dok else 12; S.plat([sektor(RA + .5, ZL + .01, n), sektor(RB + .3, ZL + .01, n)], 'drewno', kier=(0, 0, 1), gl=False); Pb = np.array([pol(-PI * .9 + NAWA * k, (RA + .25) / math.cos(NAWA / 2)) for k in range(m + 1)]); X.balustrada(S, Pb[:6], ZL, 1.05, SG, dok, slupki=range(6), tralki=1.5 if dok > 1 else None); X.balustrada(S, Pb[7:], ZL, 1.05, SG, dok, slupki=range(6), tralki=1.5 if dok > 1 else None); [X.balustrada(S, np.array([(e * 6.1, Pb[7][1]), (e * Pb[7][0], Pb[7][1])][::e]), ZL, 1.05, SG, dok, slupki=(), tralki=1.5 if dok > 1 else None) for e in (-1, 1)]
    if dok > 1: S.plat([sektor(37.6, ZL + .02, 48), sektor(37.3, ZL + .02, 48)], SG, kier=(0, 0, 1), gl=False); S.plat([sektor(29.0, ZL + .02, 48), sektor(28.7, ZL + .02, 48)], SG, kier=(0, 0, 1), gl=False)
    g = B.zielen[1 if dok == 0 else 0]; br = ('ub-granat', 'karmin-ciche', 'ub-szmaragd')
    for i, a in enumerate(NAWY):
        if i in (8,): continue                                                   # nad ostatnią lewą nawą stoi wieża
        for e, rr in ((-.055, 35.2), (.055, 32.0)):
            if (i, e > 0) in ((0, False), (2, True)) or i in (5, 7) and e < 0: continue                    # tu stoi namiot z barem
            T.stolik_kawiarniany(S, *pol(a + e, rr), ZL + .02, dok if dok < 2 or i in (1, 2, 3, 4) else 1, i * 2 + (e > 0), True, ((2, 0, 1, 0)[(i * 2 + (e > 0)) % 4] if dok > 1 else (i + (e > 0)) % 2), a, br[i % 3])
        if dok:
            x, y = pol(a, 29.6)
            with S.wstaw((x, y, ZL), math.degrees(a) + 90): X.blok(S, -1.5, 1.5, -.45, .45, .01, .60, .03, SP, dok=dok)
            g.krzew(*pol(a, 29.6), ZL + .5, 'tawula', .7, a, .35)
    xb, yb = pol(math.radians(-90 - 24), 32.6); T.namiot(S, xb, yb, ZL + 2.62, 4.1, 2.3, dok)
    if dok:
        C.barek(S, xb, yb, ZL + .02, 2.6, 1.9, 0 if dok > 1 else 1, 'karmin-ciche', SG)
        if dok > 1: S.wn = True; [L.osoba(S, *pol(math.radians(q), rr), ZL + .02, k, nr, p, nr % 4, nr, 1) for q, rr, k, nr, p in ((-120, 37.0, 30, 2, 'rozmowa'), (-118.6, 36.6, 200, 9, 'rozmowa'), (-60, 37.6, -80, 5, 'rozmowa'), (-48, 34.0, 120, 12, 'idzie'), (-75, 36.0, 10, 3, 'idzie'), (-133, 34.0, 60, 7, 'rozmowa'))]; S.wn = False


# ------------------------------------------------------------------------------------------------ portal

def portal(B, S, dok, lod):
    """Wielki łuk w czterech cofniętych pierścieniach z żarówkami, tunel w lazurze, złote drzwi, nad łukiem żeton."""
    r = X.Rama((CX, YB, 0), (0, -1, 0)); wo, ho = 9.2, 10.0; n = 36 if dok > 1 else 16 if dok else 8; O = X.rama_luku(wo, ho, True, n) + (0, ZT); gl = (CY - RS) - YB
    X.wyciag(S, O, [(3.7, -3.6, SC), (3.7, -.08, SG), (3.6, .04, SG), (3.45, .10, ZL_), (3.30, .10, SG), (2.30, .04, SG), (2.25, .10, ZL_), (2.12, .10, ZL_), (2.12, -.8, 'karmin-ciche'), (1.50, -.8, ZL_), (1.42, -.72, ZL_), (1.42, -1.6, SG), (.80, -1.6, ZL_), (.72, -1.52, ZL_), (.72, -2.4, 'lazur'), (.12, -2.4, ZL_), (.0, -2.3, ZL_), (.0, -2.6, 'lazur'), (0, -gl)] if dok else [(3.7, -3.6, SC), (3.7, .04, SG), (2.2, .04, ZL_), (2.1, -.8, 'karmin-ciche'), (1.4, -1.6, SG), (.7, -2.4, 'lazur'), (0, -2.4, 'lazur'), (0, -gl)], rama=r, zamk=False)
    S.plat([r.pkt(X.rama_luku(wo + 7.4, ho + 3.7, True, n) + (0, ZT), np.full(n + 3, -3.58)), r.pkt(X.rama_luku(wo + .3, ho + .15, True, n) + (0, ZT), np.full(n + 3, -3.58))], SC, kier=(0, 1, 0), gl=False)      # plecy łuku nad dachem
    for q, d_, od, rb, fz in ((2.80, .07, .84, .17, 0), (1.80, -.79, .78, .14, 40), (1.10, -1.59, .74, .13, 80), (.42, -2.39, .70, .12, 120)):
        Oq = lambda b: X.rama_luku(wo + 2 * (q + b), ho + q + b, True, n) + (0, ZT)
        if dok > 1: X.rzad_zarowek(S, r.pkt(Oq(0), np.full(n + 3, d_)), (0, -1, 0), od, rb, fz, False, 2, ZL_, 10)
        else: b = rb * 1.7; S.plat([r.pkt(Oq(-b), np.full(n + 3, d_ + .02)), r.pkt(Oq(b), np.full(n + 3, d_ + .02))], 'zarowki', kier=(0, -1, 0), uv='pas')
    if dok:                                                                     # żebra tunelu i drzwi
        for q in (-3.4, -4.5, -5.6): X.wyciag(S, O, [(-.02, q + .16, ZL_), (-.22, q + .14, ZL_), (-.26, q + .0, ZL_), (-.22, q - .14, ZL_), (-.02, q - .16)], rama=r, zamk=False); X.rzad_zarowek(S, r.pkt(X.rama_luku(wo - .5, ho - .25, True, n) + (0, ZT), np.full(n + 3, q + .17)), (0, -1, 0), .86, .11, int(abs(q) * 30), False, dok, ZL_)
        yd = CY - RS + .02; X.okno(S, (0, yd, ZT), (0, -1, 0), wo - .1, ho - .05, 'szyba', ZL_, dok=1, prog=False, szer=.05, gleb=.02, klucz=False); b = lambda p, q, s=.12, t=.12: S.belka((p[0], yd - .02, p[1]), (q[0], yd - .02, q[1]), s, t, ZL_)
        for i in range(-3, 4): x = i * 1.5; b((x, ZT), (x, 5.4 + math.sqrt(max(4.55 ** 2 - x * x, 0)) + .0), .16 if i % 1 == 0 and abs(i) < 3 else .10)
        [b((-4.5, zz), (4.5, zz), .18 if zz < 4 else .10) for zz in (3.55, 5.8)]; b((-4.5, ZT + .16), (4.5, ZT + .16), .30, .06)
        for i in range(6): x = (i - 2.5) * 1.5; e = 1 if i % 2 == 0 else -1; S.rura([(x + e * .55, yd - .12, ZT + .8), (x + e * .55, yd - .12, ZT + 2.1)], .025, ZL_, 8 if dok > 1 else 4, (True, True)) if dok > 1 else None
    # podium portalu, dywan, liny, portierzy
    P = zaokr(-9.4, 9.4, YB - 2.2, CY - RS, 1.2, 6 if dok > 1 else 2 if dok else 1); X.wyciag(S, P, [(.35, Z0, 'marmur'), (.35, .27, 'marmur'), (0, .27, 'marmur'), (0, ZT, 'marmur'), (-.05, ZT)], zamk=True); S.lico(z_wys(P, ZT + .004), SG, kier=(0, 0, 1)); b = 2.0; W2 = [(CY - RS - .1, ZT + .018), (YB - 2.23, ZT + .018), (YB - 2.23, .27 + .018), (YB - 2.58, .27 + .018), (YB - 2.58, Z0 + .035), (-34.75, Z0 + .035)]; S.plat([[(-b, u, v), (b, u, v)] for u, v in W2], 'dywan-czerwony', kier=(0, -.5, 1), gl=False); [S.plat([[(e * (b + .02), u, v + .004), (e * (b + .10), u, v + .004)] for u, v in W2], 'linia-ciepla', kier=(0, -.5, 1), gl=False) for e in (-1, 1)]
    if dok:
        [S.plat([[(e * (b - .16), u, v + .006), (e * (b - .06), u, v + .006)] for u, v in W2], ZL_, kier=(0, -.5, 1), gl=False) for e in (-1, 1)]; [W.poslupki(S, [(e * 2.6, YB - 3.1 - 1.35 * i) for i in range(3)], Z0 + .02, dok) for e in (-1, 1)]; S.wn = True; pz = 1
        for e in (-1, 1): L.osoba(S, e * 2.7, YB - 1.4, ZT, -90 + e * 14, 0, 'rozmowa', 3 if e < 0 else 1, 1, pz, kto=L.PORTIER)
        [L.osoba(S, x, y, zz, k, nr, p, nr % 6, nr, 1) for i, (x, y, zz, k, nr, p) in enumerate(((-.7, YB - 5.0, Z0 + .04, 90, 3, 'idzie'), (.4, YB - 4.8, Z0 + .04, 92, 6, 'idzie'), (-5.6, YB - 1.0, ZT, 40, 11, 'rozmowa'), (-4.8, YB - .5, ZT, 215, 2, 'rozmowa'), (.7, YB + 1.8, ZT, 88, 8, 'idzie'))) if dok > 1 or i in (0, 2)]; S.wn = False
        for e in (-1, 1): X.kandelabr(B, S, e * 8.3, YB - 1.2, ZT, 3.6, dok, 0, cokol=SP)
    # żeton nad łukiem i złoty pas na grzbiecie
    zc = ZT + ho + 3.7 + 2.5; X.blok(S, -1.5, 1.5, YB - .5, YB + .9, ZT + ho + 3.4, ZT + ho + 4.2, .05, SG, dok=dok); K.zeton(S, (CX, YB + .2, zc), 2.7, .8, (0, -1, 0), 'kier', 0 if dok > 1 else 1, 'karmin', 64 if dok > 1 else 24 if dok else 12)
    B.punkt('M_wejscie', (CX, -34.2, Z0), (0, -1, 0)) if lod == 0 else None


# ------------------------------------------------------------------------------------------------ wieża i pawilon automatów

def wieza(B, S, dok, lod):
    """Wieża: szafirowe szkło w dziesięciu polach między żebrami ze światłem, ścięty szczyt jest wielkim żetonem, wyżej lądowisko."""
    x, y = WL; R = 9.0; n = 80 if dok > 1 else 40 if dok else 20; t = np.arange(n) * 2 * PI / n; O = lambda q, m=n: owal(q, q, m, 2, x, y); ht = lambda a: 34.0 + 6.5 * np.cos(a - PI * .75); od = (x, y, 9)
    X.wyciag(S, O(R), [(.45, Z0, SD), (.45, .55, SD), (.30, .75, SD), (.0, .80)], zamk=True)
    for i in range(10):                                                         # parter: łukowe witryny
        a = (i + .5) * PI / 5; r = X.Rama((x + 8.72 * math.cos(a), y + 8.72 * math.sin(a), 0), (math.cos(a), math.sin(a), 0)); w = 2 * 8.72 * math.tan(PI / 10); X.mur(S, r, -w / 2, w / 2, .78, 7.0, [(0, 1.0, 3.6, 5.3, True)], SC, min(dok, 1)); X.okno(S, tuple(r.pkt([(0, 1.0)], [0.0])[0]), r.n, 3.6, 5.3, X.zgaszone(tuple(r.pkt([(0, 1.0)], [0.0])[0]), 0.3), SG, dok=min(dok, 1), szprosy=(4, 2), prog=False, szer=.30)
    X.wyciag(S, O(R), [(-.75, 6.88, SG), (.05, 6.9, SG), (.9, 7.05, ZL_), (1.0, 7.1, 'karmin-ciche'), (1.0, 7.85, ZL_), (1.08, 7.9, ZL_), (1.08, 8.05, SG), (.05, 8.4)], zamk=True); pas_zarowek(S, z_wys(O(R + 1.02), 7.48), lambda q: (q[0] - x, q[1] - y, 0), .75, .14, dok, zamk=True, wys=.60, od=od)
    k = 4 if dok > 1 else 3 if dok else 2; pie = 9; Zg = lambda a, f: 8.3 + (ht(a) - 8.3) * f                  # szkło: kondygnacje zwężają się ku ściętemu szczytowi
    for i in range(10):
        a0, a1 = i * PI / 5 + .034, (i + 1) * PI / 5 - .034; aa = np.linspace(a0, a1, k + 1)
        for j in range(pie): f0, f1 = j / pie, (j + 1) / pie; e = .02 if dok else 0; Q = [[(x + (R - .05) * math.cos(q), y + (R - .05) * math.sin(q), Zg(q, f) + s * e * 4) for q in aa] for f, s in ((f0, 1), (f1, -1))]; S.plat(Q, ('szafir', 'szafir-2', 'szafir', 'lazur-2', 'szafir-2')[(i * 2 + j * 3) % 5], od=(x, y, 20))
        if dok: [S.plat([[(x + (R + q0) * math.cos(q), y + (R + q0) * math.sin(q), Zg(q, j / pie) + h) for q in aa] for q0, h in (((-.05, -.10), (.06, -.07), (.06, .07), (-.05, .10)) if dok > 1 else ((.04, -.10), (.04, .10)))], ZL_, od=(x, y, 20), gl=False) for j in range(1, pie)]
        a = i * PI / 5; c, s = math.cos(a), math.sin(a); tt = np.array((-s, c)); h = float(ht(a)) + .5; b, g = .34, .75; Z = [8.35, h]; r = X.Rama((x + (R - .1) * c, y + (R - .1) * s, 0), (c, s, 0)); X.wyciag(S, [(-b, Z[0]), (b, Z[0]), (b, Z[1]), (-b, Z[1])], [(0, 0, SG), (0, g - .06, SG), (-.06, g, SG), (-.10, g)] if dok > 1 else [(0, 0, SG), (0, g, SG), (-.02, g)], rama=r, zamk=True); S.lico(r.pkt([(-b + .02, Z[0] + .02), (b - .02, Z[0] + .02), (b - .02, Z[1] - .02), (-b + .02, Z[1] - .02)], np.full(4, g - .001)), SG, kier=tuple(r.n)); S.plat([r.pkt([(-.17, Z[0] + .3), (-.17, Z[1] - .2)], np.full(2, g + .02)), r.pkt([(.17, Z[0] + .3), (.17, Z[1] - .2)], np.full(2, g + .02))], 'zarowki', kier=tuple(r.n), uv=np.array([[(0, 0), (1, 0)], [(0, 1), (1, 1)]]))
    # ścięty szczyt: brzeg żetonu z białymi polami, w środku cztery kolory kart
    pl = lambda q, dz=0.0: np.array([(x + q * math.cos(a), y + q * math.sin(a), 34.0 + 6.5 * q / 9.0 * math.cos(a - PI * .75) + dz) for a in t]); wst = lambda i, j: 'biel-sw' if (j * 10 // n) % 2 else 'karmin-ciche'
    S.plat([pl(8.95, -.1), pl(9.55, .35), pl(9.55, .75), pl(9.25, .80)], ZL_, od=(x, y, 30), zj=True, gl=False); S.plat([pl(9.25, .80), pl(6.6, .66)], wst, kier=(0, 0, 1), zj=True, gl=False); S.plat([pl(6.6, .66), pl(6.6, .78), pl(6.1, .78), pl(6.1, .60)], ZL_, kier=(0, 0, 1), zj=True, gl=False); S.lico(pl(6.1, .62), 'karmin-ciche', kier=(0, 0, 1)); nn = jedn(np.array((-6.5 / 9 * math.cos(PI * .75), -6.5 / 9 * math.sin(PI * .75), 1.0)))
    for i, rodz in enumerate(K.KOLORY): a = i * PI / 2 + PI / 4; q = 3.7; c = (x + q * math.cos(a), y + q * math.sin(a), 34.0 + 6.5 * q / 9 * math.cos(a - PI * .75) + .63); X.znak(S, X.Rama(c, tuple(nn), gora=(-.7, .7, 0)), rodz, 1.35, .16, ZL_, min(dok, 1))
    if dok: X.rzad_zarowek(S, pl(8.0, .74)[::2 if dok > 1 else 1], tuple(nn), 1.2, .15, 0, True, dok, ZL_)
    X.tocz(S, x, y, [(1.6, 32.0, SG), (1.3, 36.5, SG), (1.0, 40.0, SG), (.9, 45.4, ZL_), (1.3, 45.8, ZL_), (1.3, 46.2, SG), (2.8, 47.4, SG), (3.0, 47.8)], 28 if dok > 1 else 12 if dok else 6); C.ladowisko(S, x, y, 48.0, 8.0, 1 if dok == 0 else 0, obie=True); B.punkt('M_ladowisko_1', (x, y, 48.06), szerokosc=16.0, glebokosc=16.0) if lod == 0 else None


def pawilon(B, S, dok, lod):
    """Pawilon automatów: przeszklony parter, nad nim bębny na trzech ścianach, baszty w narożach, lazurowa kopuła i złota kula."""
    x, y = WP; w = 9.5; P = np.array([(x - w, y - w), (x + w, y - w), (x + w, y + w), (x - w, y + w)]); od = (x, y, 6); n = 56 if dok > 1 else 28 if dok else 12
    X.wyciag(S, P, [(.35, Z0, SD), (.35, .50, SD), (.0, .62, SG), (-.4, .62)], zamk=True); X.wyciag(S, P, [(0, 6.0, SG), (.9, 6.15, ZL_), (1.0, 6.2, 'karmin-ciche'), (1.0, 6.95, ZL_), (1.08, 7.0, ZL_), (1.08, 7.15, SG), (.05, 7.5, SC), (.05, 13.6, SG), (.25, 13.7, SG), (.25, 13.95, ZL_), (.3, 14.0, 'karmin-ciche'), (.3, 14.75, ZL_), (.4, 14.8, SG), *X.zmat(X.luk(.4, 14.8, 1.0, 15.2, True, 4 if dok > 1 else 1), SG), (1.1, 15.25, SG), (1.1, 15.55, SG), (-1, 15.8)], zamk=True)
    X.sciana_cienia(S, np.vstack([P, P[:1]]), 7.2, 15.4)
    zp = lambda d_, z: z_wys(np.array([q for a, b in zip(odsun(P, d_), np.roll(odsun(P, d_), -1, 0)) for q in np.linspace(a, b, 7)[:-1]]), z); [pas_zarowek(S, zp(d_, z), lambda q: ((q[0] - x) if abs(q[0] - x) > abs(q[1] - y) else 0, (q[1] - y) if abs(q[1] - y) >= abs(q[0] - x) else 0, 0), .80, .14, dok, zamk=True, wys=.60, od=od, banki=z < 10) for d_, z in ((1.02, 6.58), (.32, 14.38))]
    S.wn = True
    if dok: S.lico([(x - w, y - w, .62), (x + w, y - w, .62), (x + w, y + w, .62), (x - w, y + w, .62)], 'posadzka-3', kier=(0, 0, 1)); S.lico([(x - w, y - w, 5.98), (x + w, y - w, 5.98), (x + w, y + w, 5.98), (x - w, y + w, 5.98)], SG, kier=(0, 0, -1)); [S.lico(q, 'aksamit', kier=k) for q, k in (([(x - w, y + w - .6, .6), (x + w, y + w - .6, .6), (x + w, y + w - .6, 6), (x - w, y + w - .6, 6)], (0, -1, 0)), ([(x - 3, y - 1, .6), (x + 3, y - 1, .6), (x + 3, y - 1, 6), (x - 3, y - 1, 6)], (0, -1, 0)), ([(x + 3, y - 1, .6), (x + 3, y + w, .6), (x + 3, y + w, 6), (x + 3, y - 1, 6)], (1, 0, 0)), ([(x - 3, y + w, .6), (x - 3, y - 1, .6), (x - 3, y - 1, 6), (x - 3, y + w, 6)], (-1, 0, 0)))]
    bl = dok > 1
    for i in range(6 if dok else 0): W.automat(S, x - 3.4 + 1.36 * i, y - 4.6, .64, 0, i, dok if bl else 1, i * 2 + 1 if (bl and i % 2 == 0) or i == 2 else None)
    for i in range(5 if dok else 0): W.automat(S, x + 6.0, y - 2.0 + 1.36 * i, .64, 90, i + 2, 1, i + 3 if bl and i % 2 else None); W.automat(S, x - 6.0, y - 2.0 + 1.36 * i, .64, -90, i + 4, 1, i + 5 if bl and i % 2 == 0 else None)
    if dok: W.zyrandol(B, S, x, y - 6.0, 5.0, 1.0, dok, 8, .9, lampa=dok == 1); [B.lampa(*q, 5.4, .8, 3.0) for q in ((x + 6.4, y + 1), (x - 6.4, y + 1), (x, y - 5))] if dok == 1 else None
    S.wn = False
    for kx, ky in ((0, -1), (1, 0), (-1, 0), (0, 1)):                             # ściany: szyba na parterze, bębny na piętrze; od tyłu okna
        r = X.Rama((x + kx * w, y + ky * w, 0), (kx, ky, 0)); s = ky == 1
        if s: X.mur(S, r, -w, w, .6, 6.05, [(q, 1.2, 2.2, 4.0, True) for q in (-4.6, 0, 4.6)], SC, dok); [X.okno(S, tuple(r.pkt([(q, 1.2)], [0.0])[0]), r.n, 2.2, 4.0, X.zgaszone(tuple(r.pkt([(q, 1.2)], [0.0])[0]), 0.4), SG, dok=min(dok, 1)) for q in (-4.6, 0, 4.6)]
        else:
            for j in range(4): a, b = -7.3 + 3.65 * j, -7.3 + 3.65 * (j + 1); S.grupa(); S.lico(r.pkt([(a + .07, .95), (b - .07, .95), (b - .07, 5.75), (a + .07, 5.75)], np.zeros(4)), 'szyba' if dok else 'szklo-hali', kier=(kx, ky, 0))
            if dok: g = lambda q0, q1, bb: S.belka(tuple(r.pkt([q0], [.02])[0]), tuple(r.pkt([q1], [.02])[0]), bb, .10, ZL_); [g((-7.3 + 3.65 * j, .6), (-7.3 + 3.65 * j, 6.0), .14) for j in range(5)]; [g((-7.3, zz), (7.3, zz), .12) for zz in (.88, 4.2, 5.82)]; S.lico(r.pkt([(-7.3, .6), (7.3, .6), (7.3, .9), (-7.3, .9)], np.full(4, .03)), 'mahon', kier=(kx, ky, 0))
        rs = X.Rama((x + kx * (w + .05), y + ky * (w + .05), 0), (kx, ky, 0)); Q = np.array([(-6.0, 8.2), (6.0, 8.2), (6.0, 13.0), (-6.0, 13.0)])
        S.lico(rs.pkt(Q, np.full(4, .12)), 'bebny', kier=(kx, ky, 0), uv=True); X.wyciag(S, Q, [(.62, 0, SG), (.62, .30, ZL_), (.52, .42, ZL_), (.44, .36, 'karmin-ciche'), (.10, .36, ZL_), (.0, .40, ZL_), (0, .12)] if dok else [(.55, 0, ZL_), (.55, .3, ZL_), (0, .3, ZL_), (0, .1)], rama=rs, zamk=True)
        if dok and not s: q = np.vstack([np.linspace(a, b, 9)[:-1] for a, b in zip(Q + np.sign(Q - (0, 10.6)) * .27, np.roll(Q + np.sign(Q - (0, 10.6)) * .27, -1, 0))]); X.rzad_zarowek(S, rs.pkt(q, np.full(len(q), .36)), (kx, ky, 0), .66, .11, 0, True, dok, ZL_)
        if dok: [S.belka(tuple(rs.pkt([(q, 8.2)], [.16])[0]), tuple(rs.pkt([(q, 13.0)], [.16])[0]), .16, .10, ZL_) for q in (-2.0, 2.0)]
    for sx in (-1, 1):                                                          # baszty
        for sy in (-1, 1):
            cx, cy = x + sx * w, y + sy * w; m = 28 if dok > 1 else 16 if dok else 7
            if dok > 1: kan = 20; k = 5; Pk = np.array([(1.95 * (1 - .06 * math.sin(PI * j / (k - 1))) * math.cos((i + .5 - .44 * math.cos(PI * j / (k - 1))) * 2 * PI / kan), 1.95 * (1 - .06 * math.sin(PI * j / (k - 1))) * math.sin((i + .5 - .44 * math.cos(PI * j / (k - 1))) * 2 * PI / kan)) for i in range(kan) for j in range(k)]); X.trzon(S, cx, cy, Pk, [(1.5, 1.0), (14.2, 1.0)], SG, 40)
            else: X.tocz(S, cx, cy, [(1.95, 1.5, SG), (1.95, 14.2)], m)
            X.tocz(S, cx, cy, [(2.45, Z0, SD), (2.45, .7, SD), (2.25, .9, SG), (2.25, 1.35, ZL_), (1.95, 1.55)], m); X.tocz(S, cx, cy, [(1.95, 14.1, ZL_), (2.35, 14.5, ZL_), (2.35, 14.9, 'karmin-ciche'), (2.30, 14.95, 'karmin-ciche'), (2.30, 16.0, ZL_), (2.45, 16.1, ZL_), (2.45, 16.35, 'lazur-cichy'), *X.zmat([(2.1 * math.cos(q), 16.4 + 2.2 * math.sin(q)) for q in np.linspace(.05, 1.35, 7 if dok > 1 else 4)], 'lazur-cichy'), (.34, 18.65, ZL_), (.20, 18.9, ZL_), (.42, 19.3, ZL_), (.20, 19.7, ZL_), (0, 20.6)], m)
            pas_zarowek(S, z_wys(owal(2.32, 2.32, m, 2, cx, cy), 15.48), lambda q, cx=cx, cy=cy: (q[0] - cx, q[1] - cy, 0), .60, .13, dok, zamk=True, wys=.62, od=(cx, cy, 15))
    prof = X.krzywa_kopuly(10.1, 8.0, 14 if dok > 1 else 10 if dok else 4, 1.7, 1.75); X.kopula(S, x, y, 15.75, prof, 44 if dok > 1 else n, 'lazur-cichy', ZL_, 8, 24, dok, 1.4, .30); z = 23.7; X.tocz(S, x, y, [(1.9, -.15, ZL_), (1.95, .15, ZL_), (1.5, .35, SG), (1.1, 1.0, SG), (1.2, 1.2, ZL_), (1.0, 1.45, ZL_)], 32 if dok > 1 else 12 if dok else 6, z=z); zk = z + 4.15; t = np.linspace(-PI / 2 + .32, PI / 2, 15 if dok > 1 else 9 if dok else 5); X.tocz(S, x, y, [(3.0 * math.cos(q), 3.0 * math.sin(q), ZL_) for q in t], n, z=zk); X.tocz(S, x, y, [(2.98, -.42, ZL_), (3.14, -.36, 'karmin-ciche'), (3.14, .36, ZL_), (2.98, .42)], n, z=zk); pas_zarowek(S, z_wys(owal(3.16, 3.16, n, 2, x, y), zk), lambda q: (q[0] - x, q[1] - y, 0), .62, .14, dok, zamk=True, wys=.5, od=(x, y, zk))


# ------------------------------------------------------------------------------------------------ plac

def otoczenie(B, S, dok, lod):
    l = 1 if dok == 0 else 0; C.plac(S, *DZ, l, 0, oczko=6.5 if dok > 1 else 13.0, pod=lambda x, y: math.hypot(x - CX, y - CY) < 23); hx, hy = DZ[0] / 2 - .5, DZ[1] / 2 - .5; z = Z0 + .014
    M = np.array([(hx, -hy), (hx, hy), (-hx, hy), (-hx, -hy)]); X.wyciag(S, M, [(.18, Z0, SP), (.18, Z0 + .72, SG), (.26, Z0 + .76, SG), (.26, Z0 + .86, SG), (0, Z0 + .94, SG), (-.26, Z0 + .86, SG), (-.26, Z0 + .76, SG), (-.18, Z0 + .72, SP), (-.18, Z0)], zamk=False, konce=(True, True))
    if not dok: [X.tocz(S, *(a + (b - a) * i / k), [(0, Z0 + .95, None), (.30, Z0 + 1.35, 'lampa-cicha'), (0, Z0 + 1.80)], 3) for a, b in zip(M, M[1:]) for k in (max(1, round(np.linalg.norm(b - a) / 13)),) for i in range(k + 1)]
    if dok:
        for a, b in zip(M, M[1:]): k = max(1, round(np.linalg.norm(b - a) / 13)); [(X.blok(S, c[0] - .34, c[0] + .34, c[1] - .34, c[1] + .34, Z0, Z0 + 1.15, .03, SG, dok=1), X.kula(S, (c[0], c[1], Z0 + 1.42), .26, 'lampa-cicha', 9 if dok > 1 else 6, 5 if dok > 1 else 3)) for c in (a + (b - a) * i / k for i in range(k + 1))]
    # podjazd: podkowa od ulicy pod dywan i z powrotem, w środku zielona wyspa z dwiema fontannami i klombem w kształcie żetonu
    n = 72 if dok > 1 else 32 if dok else 14; t = np.linspace(0, PI, n + 1); el = lambda a_, b_, y0=-51.95: np.stack([a_ * np.cos(t), y0 + b_ * np.sin(t)], 1); O, I = el(35.5, 17.0), el(28.6, 10.3); S.plat([z_wys(I, z), z_wys(O, z)], 'rama', kier=(0, 0, 1), gl=False)
    kr = [(0, Z0, SP), (0, Z0 + .10, SG), (-.03, Z0 + .13, SG), (-.17, Z0 + .13, SG), (-.20, Z0 + .10, SP), (-.20, Z0)]
    if dok: X.wyciag(S, odsun(O[::-1], .1, False), kr, zamk=False, konce=(True, True)); X.wyciag(S, odsun(I, .1, False), kr, zamk=False, konce=(True, True))
    zt = Z0 + .24; W_ = el(27.7, 8.9, -51.35); C.rabata(S, W_, l, 0); g = B.zielen[1 if l else 0]; [g.krzew(e * x, y, zt - .04, r_, w_, x + e, .3) for e in (-1, 1) for x, y, r_, w_ in ((22.2, -49.4, 'hortensja', .85), (24.6, -49.9, 'tawula', .75), (20.9, -47.2, 'rozanecznik', .8), (5.0, -44.6, 'tawula', .6))]
    [T.zywoplot(S, np.array([(e * 12.4 - 6.4, -50.45), (e * 12.4 + 6.4, -50.45)]), zt, .62, .6) for e in (-1, 1)]
    m = 64 if dok > 1 else 32 if dok else 16; K_ = lambda q, h: z_wys(owal(q, q, m, 2, 0, -46.8), Z0 + h); S.plat([K_(3.55, .2), K_(3.55, .42)], SG, od=(0, -46.8, Z0), zj=True, gl=False); S.plat([K_(3.55, .42), K_(3.38, .43)], 'linia-ciepla', kier=(0, 0, 1), zj=True, gl=False); S.plat([K_(3.38, .43), K_(2.35, .43)], lambda i, j: 'posadzka' if (j * 16 // m) % 2 else 'karmin-ciche', kier=(0, 0, 1), zj=True, gl=False); S.lico(K_(2.35, .42), 'posadzka', kier=(0, 0, 1)); X.znak(S, X.Rama((0, -46.8, Z0 + .43), (0, 0, 1), gora=(0, 1, 0)), 'kier', 1.55, .16, 'karmin-ciche', dok)
    for e, rodz in ((-1, 'pik'), (1, 'trefl')):                                 # kamienne kręgi ze złotym znakiem w posadzce placu
        k_ = lambda q: z_wys(owal(q, q, 40 if dok > 1 else 24 if dok else 12, 2, e * 19.0, -30.4), z + .004); S.plat([k_(2.9), k_(2.72)], ZL_, kier=(0, 0, 1), zj=True, gl=False); S.lico(k_(2.72), 'posadzka-2', kier=(0, 0, 1))
        for p in K.znak(rodz, 40 if dok > 1 else 20 if dok else 12): S.grupa(); S.lico(z_wys(p * 1.75 + (e * 19.0, -30.4), z + .012), ZL_, kier=(0, 0, 1))
    # dwie fontanny po bokach wejścia
    for e in (-1, 1):
        x, y = e * 12.4, -46.7; P = owal(6.8, 2.75, 72 if dok > 1 else 30 if dok else 12, 2.3, x, y); X.wyciag(S, P, [(.36, Z0, 'marmur'), (.36, Z0 + .14, 'marmur'), (.10, Z0 + .20, 'marmur'), (.04, Z0 + .46, 'linia-ciepla'), (.04, Z0 + .50, 'marmur'), *X.zmat(X.wal(.04, Z0 + .50, Z0 + .68, .10, 5 if dok > 1 else 1), 'marmur'), (-.38, Z0 + .70, 'marmur'), (-.44, Z0 + .66, 'marmur'), (-.44, Z0 + .3)], zamk=True); zw = Z0 + .50; F.lustro(S, odsun(P, -.42), zw, pasy=((0, 0), (.8, .6), (1.6, 1.0)))
        k = 10 if dok > 1 else 8
        for i in range(k): q = 2 * PI * (i + .5) / k; c, s = math.cos(q), math.sin(q); p0 = (x + 5.8 * c, y + 1.95 * s, zw); F.struga(S, p0, (x + 1.5 * c, y + .55 * s, zw), 2.7, .045, dok, nr=i + 20 * (e + 1)); F.dysza(S, p0[0], p0[1], zw, dok)
        nz = 'ruch_fontanna_%d' % (1 if e < 0 else 2); Q = B.cz(lod, nz); F.slup(B, Q, x, y, zw, 7.0, .14, dok, nr=(1 if e < 0 else 2) if dok == 1 else None); F.dysza(S, x, y, zw, dok)
        if lod == 0: B.ruch(nz, 'przesuw', (x, y, zw), (0, 0, -1), 'Słup wody rośnie i opada.', zakres=2.8, okres=7 if e < 0 else 8, postoj=.05, cien=False)
    for q in ((-40.5, -29.5, -36.6, -30.6, ((-38.4, -33.6),)), (-50.6, -40.5, 12.0, 26.0, ((-45.5, 15.0), (-46.0, 23.0))), (40.0, 50.4, 6.0, 26.0, ((45.4, 9.4), (45.0, 22.4))), (-50.4, -39.0, -50.6, -44.8, ()), (39.0, 50.4, -50.6, -44.8, ()), (29.5, 40.5, -36.6, -30.6, ((38.4, -33.6),))): P = zaokr(q[0], q[1], q[2], q[3], 1.0, 5 if dok > 1 else 2 if dok else 1); C.rabata(S, P, l, 5, q[4])
    for x, y in ((-11.8, -32.0), (11.8, -32.0), (-25.0, -35.4), (25.0, -35.4), (-49.6, -20.0), (49.8, -29.0)): X.kandelabr(B, S, x, y, Z0, 4.6, dok, 3.0 if abs(x) > 49 or abs(x) == 25 else 4.0)
    for e in (-1, 1): X.kandelabr(B, S, e * 21.2, -44.9, zt, 4.4, dok, 0)
    # reflektory kamiennych ścian: para w każdej rabacie od ulicy (pawilon automatów, wieża z arkadami). Model oddaje miastu tylko 64 źródła, a tu pełno
    # wielkich witraży, więc para musi mieć zasięg ponad 38 m, inaczej wypada z listy i ściany zostają czarne
    for x, y, k in ((34.4, -35.5, -4), (-34.4, -35.4, 8)): [X.reflektor(S, x + q * .82, y, k, dok, Z0 + .24, 1.35, 32) for q in (-1, 1)]
    for x, y, k in ((-40, 49.4, -90), (0, 49.4, -90), (40, 49.4, -90), (50.4, 34, 180)): C.lampa(B, S, x, y, l, 6.0, k, 1.4, 6.6)
    # dziedziniec gospodarczy z miejscami dla gości
    for i in range(11): x = -24.0 + 2.9 * i; S.lico([(x - .06, 43.6, z), (x + .06, 43.6, z), (x + .06, 49.0, z), (x - .06, 49.0, z)], SG, kier=(0, 0, 1))
    auta_ = (((-22.55, 46.2, 90), 'auto-czern'), ((-16.75, 46.2, 90), 'auto-biel'), ((-13.85, 46.2, -90), 'auto-bordo'), ((.65, 46.2, 90), 'auto-czern'), ((-8.4, -37.1, 186.5), 'auto-czern'), ((3.6, -36.7, 177.5), 'auto-biel'), ((24.4, -41.3, 155), 'auto-bordo'))
    [auta.auto(S, *p, model='limuzyna', lakier=m, poziom=3 if not dok else 1 if dok > 1 and j == 5 else 2) for j, (p, m) in enumerate(auta_)]
    if lod == 0: B.punkt('M_wjazd_1', (47.5, 40, Z0), (0, 1, 0), szerokosc=6.0, wysokosc=4.2); K.modul(B, 'tyl', -8.0, 46.3, 40.0, 8.0); K.modul(B, 'wieza_hotelowa', -43.0, 36.0, 15.0, 17.0); K.modul(B, 'ogrod', 45.2, 16.0, 11.0, 20.0)


def zbuduj():
    B = C.Budowla('25', 'kasyno-miejskie', 'Kasyno z kopułą', DZ, 90.0, (92000, 13500))
    for lod, dok in ((0, 1), (1, 0), (-1, 2)):
        z = B.zielen[0]; B.zielen[0] = liscie.Sredna(0) if lod < 0 else liscie.Rzadka(0) if lod == 0 else z; S = B.cz(lod); X.poziom(dok); otoczenie(B, S, dok, lod); kopula_glowna(B, S, dok, lod); sala(B, S, dok) if dok else None; pawilony(B, S, dok, lod); portal(B, S, dok, lod); wieza(B, S, dok, lod); pawilon(B, S, dok, lod)
        if lod < 0: B.zielen[-1], B.zielen[0] = B.zielen[0], z
    B.dodatki['lampy'] = B.lampy; return B
