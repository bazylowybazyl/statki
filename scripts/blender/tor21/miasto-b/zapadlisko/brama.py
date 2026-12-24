# ZAPADLISKO · Brama Drugiego Dna: nisko sklepiona paszcza 1500 × 480 m w najniższym murze i początek jaskini portowej (2,6 km pod palmę):
# żebra ze światłem, dwa nabrzeża z domami spiętrzonymi po ścianach, sznury lamp nad czarną wodą, w głębi łuna dalszego miasta.
# Układ lokalny budowy: u — w głąb wzdłuż osi miasta, v — w poprzek, h — wysokość; `na_plan` kładzie to w planie.
import math
import numpy as np
import miejsca as M
from detal import *
from port import napis, _kadlub_frachtowca
from siatka import S, PI, barwa, gladko, jedn, los, mieszaj

U = M.U
A0 = math.radians(57); P0 = np.array(U.punkt_zapadu(M.PIETRA[3][0] + .02, A0)); H0 = U.H_DNA + 4
ROZ, ROZ2 = (1.0, .045, .38, .81), (.62, .05, .26, .81)
WNETRZE = True                                       # sklepienie patrzy do środka
KURS0 = float(np.arctan2(*M.normalna(A0)[::-1])); KURS1 = math.radians(U.OS)      # wlot stoi prosto w murze, dalej jaskinia skręca łagodnie w oś miasta, pod palmę
_u = np.linspace(-800, 3200, 2001); _k = KURS0 + (KURS1 - KURS0) * gladko(80, 1300, _u); _c = np.concatenate([[[0, 0]], np.cumsum(np.stack([np.cos(_k), np.sin(_k)], 1)[:-1] * 2.0, 0)]); _c = P0 + _c - _c[400]
def z_planu(x, g): d0, d1 = np.asarray(x) - P0[0], np.asarray(g) - P0[1]; c, q = math.cos(KURS0), math.sin(KURS0); return d0 * c + d1 * q, d1 * c - d0 * q      # dokładne przy murze, gdzie oś jest jeszcze prosta
_t = np.linspace(.2, 1.9, 1200); _uw, _vw = z_planu(*M.pkt(M.PIETRA[3][0] - .0015, _t)); _uw, _vw = _uw[np.argsort(_vw)], np.sort(_vw)
def u_muru(v): return np.interp(v, _vw, _uw)
PRZOD = float(u_muru(0.0)) - 14; DL = 2400.0        # portal leży na licu muru: Kurtyna spada tuż przed jego lewą stopą
def na_plan(P):
    """(u, v, h) → plan. Przy portalu u biegnie razem z krzywizną muru, dalej wzdłuż osi jaskini."""
    u = P[:, 0] + (u_muru(P[:, 1]) - u_muru(0.0)) * (1 - gladko(0, 900, P[:, 0] - PRZOD)); k = np.interp(u, _u, _k); return np.column_stack([np.interp(u, _u, _c[:, 0]) - np.sin(k) * P[:, 1], np.interp(u, _u, _c[:, 1]) + np.cos(k) * P[:, 1], P[:, 2]])
def otwor(v, zapas=0.0):
    """Wysokość sklepienia na licu muru w miejscu v; poza otworem poziom dna."""
    return H0 + (480 + zapas) * np.maximum(1 - (np.asarray(v, float) / (750 + zapas)) ** 2, 0) ** .35


def _zwez(u): return 1 - np.maximum(np.asarray(u, float) - 60, 0) / 330 * .040      # za murem jaskinia powoli się zwęża
def _luk(u, n, sk=None, dr=0.0, t0=0.0, t1=PI):
    k = _zwez(u) if sk is None else sk; t = np.linspace(t0, t1, n); return np.column_stack([np.full(n, u), (750 * k + dr) * np.cos(t), H0 + (480 * k + dr) * np.sin(t) ** .7])


def brama(lod=0):
    s = S(lod); L = los(57); n = (45, 21, 11)[lod]; us = np.linspace(PRZOD, PRZOD + DL, (25, 9, 4)[lod]); R = np.stack([_luk(u, n) for u in us]); m = len(us) - 1
    # Sklepienie: ciemny beton w płytach, pasy rur, co kilka pól świeci szczelina
    k = np.empty((m, n - 1, 4)); k[:] = (.050, .045, .044, 0.); k[..., :3] *= L.uniform(.6, 1.5, (m, n - 1, 1)); k[:, ::7] = (*RDZA2[:3], 0.)
    if lod == 0:
        for i in range(m): j = L.integers(2, n - 3, 3); k[i, j] = np.array([barwa((ROZ, POMARANCZ, CIEPLA)[int(q)], L.uniform(.25, .6)) for q in L.integers(0, 3, 3)])
    s.plat(R, k, False, odwroc=WNETRZE)
    # Żebra i linie światła
    for i, u in enumerate(np.arange(PRZOD + 110, PRZOD + DL - 60, (110, 330, 900)[lod])):
        q = _luk(u, (31, 15, 9)[lod], dr=-7); s.rura(q, 9, RDZA2 if i % 3 else BETON_J, (6, 4, 3)[lod]); s.rura(_luk(u + 3, (31, 15, 9)[lod], dr=-17), 2.4 if i % 3 else 4.2, barwa((POMARANCZ, ROZ, CIEPLA)[i % 3], .95 if i % 3 == 0 else .6), (4, 3, 3)[lod])
    # Portal: rdzawy wałek, magentowa krawędź, gzyms z bloków, dwa przyczółki
    a = (61, 27, 13)[lod]; s.rura(_luk(PRZOD, a, 1.0, 14), 27, RDZA, (12, 7, 4)[lod]); s.rura(_luk(PRZOD - 30, a, 1.0, 6), 9.5, ROZ, (8, 5, 3)[lod])
    if lod < 2: s.rura(_luk(PRZOD - 14, a, 1.0, 46), 7, BETON_J, 6); s.rura(_luk(PRZOD - 24, a, 1.0, 46), 2.2, POMARANCZ, 4)
    t = np.linspace(0, PI, a); O = _luk(PRZOD, a, 1.0, 14); O2 = O.copy(); O2[:, 0] += 330 + 40; s.plat(np.stack([_luk(PRZOD, a, 1.0, 40), _luk(PRZOD + 60, a, 1.0, 40)]), (.10, .082, .070, 0.), False, odwroc=True)      # grzbiet przedsionka wystającego przed mur
    if lod == 0:
        for j in range(1, 24):
            f = PI * j / 24; q = _luk(PRZOD, 3, 1.0, 40, f - .03, f + .03); c = q[1]; r = q[2] - q[0]; kat = math.atan2(r[2], r[1]); W = S(0).pudlo(0, 0, -7, 60, 46, 26, (.13, .105, .09, 0.), BETON_J); ca, sa = math.cos(kat), math.sin(kat); Mx = np.array([[1, 0, 0], [0, ca, -sa], [0, sa, ca]]) @ np.diag([1, -1, -1]); s.dodaj(W, c + (4, 0, 0), M=Mx)
        T = S(0); napis(T, 'DRUGIE DNO', 0, 0, 0, 30, ROZ, 2.4); T.pudla([(x, 5, -21) for x in np.linspace(-134, 134, 12)], [(24.6, 2.4, 42)], SMOLA, dol=SMOLA); [T.pudlo(x, 3, 20, 1.6, 1.6, 40, RDZA) for x in (-120, 0, 120)]; s.dodaj(T, (PRZOD - 38, 0, H0 + 480 - 62), M=np.array([[0, 1, 0], [-1, 0, 0], [0, 0, 1.]]))
    for z in (-1, 1):
        for q, (d, w, h) in enumerate(((0, 120, 62), (14, 92, 118), (28, 62, 168))): s.pudlo(PRZOD + 6 + d * .6, z * (806 - q * 6), U.H_DNA - 4, 112 - d * 1.6, w, h + 32, (RDZA2, BETON_J, RDZA)[q], (.13, .10, .08, .06), faza=9)
        if lod < 2: s.pudlo(PRZOD + 14, z * 784, U.H_DNA + 196, 34, 34, 44, BETON_J, RDZA2); s.pudlo(PRZOD + 14, z * 784, U.H_DNA + 240, 24, 24, 12, ROZ, RDZA, ROZ); s.toczona([(15, U.H_DNA + 252, RDZA), (3, U.H_DNA + 276, None)], (PRZOD + 14, z * 784, 0), 8)
    # Nabrzeża i domy: im głębiej, tym gęściej i jaśniej
    l = []; ile = (13, 8, 3)[lod]; p = M.POKLAD; ub = np.linspace(PRZOD + 24, PRZOD + DL - 20, ile + 1)
    for z in (-1, 1):
        for a_, b_ in zip(ub, ub[1:]):
            um = (a_ + b_) / 2; kk = float(_zwez(um)); v0, v1 = z * (750 * kk - 250), z * (750 * kk - 6); x = np.sort([v0, v1]); s.cz([[(a_, x[0], p), (b_, x[0], p), (b_, x[1], p), (a_, x[1], p)]], (.105, .085, .072, .06)); f = np.array([(a_, v0, p), (b_, v0, p), (b_, v0, U.H_DNA - 4), (a_, v0, U.H_DNA - 4)]); s.cz([f if z < 0 else f[::-1]], RDZA2); s.pudlo(um, v0 + z * 4, p, b_ - a_, 3, 1.8, POMARANCZ if int(um) % 3 else ROZ)
            for q in range((4, 2, 1)[lod]):                                                       # stosy domów pod ścianą
                w = (b_ - a_) / (4, 2, 1)[lod]; x = a_ + (q + .5) * w; hw = L.uniform(70, 190) * (1 if q % 2 else .7); dv = 0.0; h = p
                while h < p + hw:
                    dh = L.uniform(13, 24) if lod == 0 else hw * .55; g = L.uniform(44, 74) * (1 - (h - p) / 420); vv = z * (750 * kk * math.sqrt(max(.02, 1 - (max(h + dh - H0, 1) / (480 * kk)) ** 2.86)) - g / 2 - 5); kontener(s, x + L.uniform(-3, 3), vv + L.uniform(-5, 5), h, w * L.uniform(.72, 1.0), g, dh, KONTENERY[int(L.integers(0, 7))], L.uniform(-.05, .05), int(L.integers(0, 9999)), .30, (CICHA, SALA, SALA, barwa(ROZ, .5)), max(lod, 0 if h < p + 80 and um < 1500 else 1)); h += dh
                    if lod: break
            l.append((um, v0 + z * 26, p + 16, *(1.15 * np.array(((1.0, .36, .10), (1.0, .06, .36))[int(L.random() < .4)])), 30))
            l.append((um, v0 + z * 95, p + 26, 1.0, .42, .14, 44))
            if lod == 0: s.pudlo(um, v0 + z * 26, p, .9, .9, 15, RDZA2, False); s.pudlo(um, v0 + z * 26, p + 15, 3.4, 3.4, 2, LAMPA, RDZA2, LAMPA)
            if lod == 0 and L.random() < .55: c = (ROZ, POMARANCZ, (.10, .62, .95, .85), FIOLET)[int(L.integers(0, 4))]; hh = L.uniform(20, 48); s.pudlo(um + 20, v0 + z * 120, p + L.uniform(30, 90), 9, 2.4, hh, barwa(c, .9), c, c)
    if lod == 0:                                                                                # sznury lamp i kładki nad wodą
        for u in np.arange(PRZOD + 130, PRZOD + DL - 200, 260.0): k_ = float(_zwez(u)); kabel(s, (u, -750 * k_ + 160, H0 + 210), (u + L.uniform(-60, 60), 750 * k_ - 160, H0 + 210), .07, .8, CIEMNE, 18, (LAMPA, ROZ, (1.0, .50, .20, .85))[int(u) % 3], 27)
        for u in (430., 1240.): k_ = float(_zwez(u)); w = 750 * k_ - 245; t = np.linspace(-1, 1, 25); S_ = np.column_stack([np.full(25, u), t * w, p + 14 + 34 * (1 - t * t)]); s.plat(np.stack([S_ - (9, 0, 0), S_ + (9, 0, 0)]), BLACHA, False, odwroc=True); s.plat(np.stack([S_ + (-9, 0, -2.5), S_ + (9, 0, -2.5)]), barwa(POMARANCZ, .5), False); [s.plat(np.stack([S_ + (e * 9, 0, -2.5), S_ + (e * 9, 0, 1.5)]), RDZA, False, odwroc=(e > 0) ^ w_) for e in (-1, 1) for w_ in (False, True)]
    # Koniec widocznego odcinka: łuna i sylwety dalszego miasta
    u1 = PRZOD + DL; q = _luk(u1, n); hs = q[:, 2]; W = np.stack([np.column_stack([q[:, 0], q[:, 1], np.full(n, H0 - 4)]), q]); g = np.zeros((2, n, 4)); g[0, :] = (1.0, .42, .12, .61); g[1, :] = (.30, .055, .05, .61); s.plat(W, g, False, odwroc=False)
    for j in range((26, 10, 4)[lod]): v = -560 + j * 1120 / (26, 10, 4)[lod] + L.uniform(-10, 10); h = L.uniform(60, 230) * (1 - (v / 640) ** 2) + 20; s.pudlo(u1 - 14 - 6 * (j % 3), v, H0 - 4, 8, L.uniform(26, 58), h, SMOLA if j % 2 else (.05, .025, .03, 0.), SMOLA)
    s.plat(np.stack([np.column_stack([us, -(750 * _zwez(us) - 246), np.full(len(us), U.H_DNA)]), np.column_stack([us, 750 * _zwez(us) - 246, np.full(len(us), U.H_DNA)])]), (.010, .016, .022, 0.), False)
    woda = M.WODA - .4; s.plat(np.stack([np.column_stack([us[us > 60], -(750 * _zwez(us[us > 60]) - 248), 0 * us[us > 60] + woda]), np.column_stack([us[us > 60], 750 * _zwez(us[us > 60]) - 248, 0 * us[us > 60] + woda])]), (.010, .020, .026, .52), False)      # lustro w jaskini: Morze kończy swoje na murze
    def tlo(P, N):
        u = P[:, 0]; wej = np.exp(-np.maximum(u - PRZOD, 0) / 420); gl = gladko(500, PRZOD + DL, u); d = np.abs(np.abs(P[:, 1]) - 0) / 700; e = (.07 + .17 * wej)[:, None] * np.array((1.0, .10, .34)) + (.10 + .55 * gl)[:, None] * np.array((1.0, .45, .15)); return e * np.where(N[:, 0] < -.5, 1.25, 1)[:, None]
    swiec(s, np.array(l), 4.0 if lod == 0 else 5.0, tlo); return s.odksztalc(na_plan)
