# -*- coding: utf-8 -*-
"""KASYNO NA ROGU (małe): biała kamienica, której zaokrąglony narożnik jest jednym wielkim szyldem. Nad wejściem daszek z żarówek, wyżej karminowe
lamele i bębny automatu, na dachu obracający się żeton. Gracz patrzy głównie z góry, więc dach żyje: parkiet w kształcie koła ruletki pod
girlandami, bar, stoliki. Od tyłu te same kolory kart w złocie. Użytkownik przyjął projekt 2026-12-28.

`dok` 2 z kilku metrów, 1 z ulicy, 0 z daleka. Podgląd i eksport: `buduj.py kasyno-male`.
"""
import math
import numpy as np
import auta
import czesci as C
import kasyna_czesci as K
import kasyna_wnetrza as W
import klasyka as X
import liscie
import postacie as L
import taras as T
from czesci import Z0
from siatka import A, PI, jedn, odsun, owal, z_wys, zaokr

DZ = (78.0, 52.0); CN, RN = (20.0, -6.5), 15.0                # działka, środek i promień narożnika
XW, YS, YN, XE = -20.0, -21.5, 17.0, 35.0                     # ściany: zachód, front, tył, wschód
XA, YB = -5.0, 5.25                                           # początek i koniec szyldu na froncie i na boku
ZT, ZD, ZG, ZP = .30, 5.4, 17.6, 18.4                         # posadzka, spód daszku, dach, wierzch attyki
SC, SG, SP, SD, ZL = 'kamien', 'kamien-4', 'kamien-2', 'kamien-3', 'zloto-okucia'; CZ = 'karmin-ciche'
SR = XA * -1 + CN[0] + RN * PI / 4                            # oś narożnika: tyle metrów szyldu od jego początku
WNEKA = 4.2                                                   # o tyle szyby sali są cofnięte pod daszek


def tor(dok, kon=0.0):
    """Lico szyldu: prosta frontu, łuk narożnika, prosta boku. Punkty od lewej, na zewnątrz po prawej."""
    n = 32 if dok > 1 else 18 if dok else 7; a = np.linspace(-PI / 2, 0, n + 1); return np.vstack([[(XA - kon, YS)], np.stack([CN[0] + RN * np.cos(a), CN[1] + RN * np.sin(a)], 1), [(XE, YB + kon)]])


class Droga:
    """Położenie wzdłuż szyldu: `p(d, w)` — punkt po d metrach, wsunięty w głąb o w; `kat` — obrót przedmiotu frontem na ulicę."""
    def __init__(d, P): d.P = np.asarray(P, float); d.s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(d.P, axis=0), axis=1))]; d.dl = float(d.s[-1])

    def p(d, s, w=0.0): q = lambda v: np.array([np.interp(v, d.s, d.P[:, i]) for i in (0, 1)]); t = jedn(q(min(s + .4, d.dl)) - q(max(s - .4, 0))); n = np.array((t[1], -t[0])); return q(s) - n * w, n

    def kat(d, s): n = d.p(s)[1]; return math.degrees(math.atan2(n[1], n[0])) + 90

    def probki(d, krok, w=0.0): m = max(2, int(round(d.dl / krok))); return np.array([d.p(s, w)[0] for s in np.linspace(0, d.dl, m + 1)])


def rzad(S, P, z, odstep, r, dok, wys, faza=0):
    """Żarówki na pionowej listwie wzdłuż otwartej łamanej: z bliska bańki, dalej wstęga świateł."""
    if dok > 1: D = Droga(P); return X.rzad_zarowek(S, z_wys(D.probki(.5), z), _na_zew, odstep, r, faza, False, 2, ZL, 11 if z < 8 else 10)
    P = P if dok else odsun(P, X.przed(dok), False); S.plat([z_wys(P, z - wys / 2), z_wys(P, z + wys / 2)], 'zarowki', od=(8, 0, z), uv='pas'); return faza


def _na_zew(c):
    """Kierunek na ulicę w punkcie szyldu: front, łuk narożnika albo bok."""
    return (0, -1, 0) if c[0] < CN[0] else (1, 0, 0) if c[1] > CN[1] else (c[0] - CN[0], c[1] - CN[1], 0)


# ------------------------------------------------------------------------------------------------ szyld

def szyld(B, S, dok):
    """Daszek z podniebieniem z żarówek, lamele, bębny automatu w złotej ramie, górna listwa świateł."""
    P = tor(dok); o = lambda d: odsun(P, d, False); od = dict(od=(8, 0, 9)); k = dict(zamk=False, konce=(True, True))
    X.wyciag(S, P, [(-.2, ZD, SG), (.92, ZD, ZL), (1.05, ZD + .05, ZL), (1.05, ZD + .16, 'posadzka-2'), (.98, ZD + .18, 'posadzka-2'), (.98, ZD + .88, ZL), (1.05, ZD + .90, ZL), (1.05, ZD + 1.02, ZL), (.80, ZD + 1.10, ZL), (.2, ZD + 1.12)], **k); f = rzad(S, o(1.0), ZD + .53, .76, .19, dok, .66)
    X.wyciag(S, P, [(.2, 16.42, ZL), (.80, 16.46, ZL), (1.05, 16.54, ZL), (1.05, 16.66, 'posadzka-2'), (.98, 16.68, 'posadzka-2'), (.98, 17.38, ZL), (1.05, 17.40, ZL), (1.05, 17.52, SG), *X.zmat(X.luk(1.05, 17.52, 1.45, 17.86, True, 4 if dok > 1 else 1), SG), (1.50, 17.88, SG), (1.50, 18.14, ZL), (1.42, 18.20, SG), (1.30, ZP, SG), (.45, ZP, SG), (.45, ZG)], **k); rzad(S, o(1.0), 17.03, .84, .19, dok, .66, f)
    # podniebienie
    S.plat([z_wys(o(.92), ZD), z_wys(o(-WNEKA), ZD - .12)], SG if dok else 'zarowki', kier=(0, 0, -1), gl=False, uv=None if dok else 'pas'); RZ = (-.35, .85, 2.05, 3.25); zr = lambda w: ZD - .02 - .028 * (w + .9)
    if dok == 1: [S.plat([z_wys(o(-w + .31), zr(w)), z_wys(o(-w - .31), zr(w))], 'zarowki', kier=(0, 0, -1), gl=False, uv='pas') for w in RZ]      # te same cztery rzędy, które z bliska są bańkami
    if dok > 1:
        for i, w in enumerate(RZ): X.rzad_zarowek(S, z_wys(Droga(P).probki(.8, w), zr(w)), (0, 0, -1), .74, .16, i * 7, False, 2, ZL, 9)
        for w in (.25, 1.45, 2.65): D = Droga(P).probki(1.4, w); S.rura(z_wys(D, ZD - .03 - .028 * w), .04, ZL, 5)
    # lamele: półwałki w dwóch czerwieniach
    D = Droga(P); m = int(round(D.dl / .62)); kk = 5 if dok > 1 else 3 if dok else 1; s = np.linspace(0, D.dl, m * kk + 1) if dok else np.linspace(0, D.dl, 13); w = (.26 + .44 * np.abs(np.sin(PI * m * s / D.dl)) ** (.75 if dok > 1 else 1.0)) if dok else np.full(13, .5); R = np.array([D.p(a, -b)[0] for a, b in zip(s, w)]); e0, e1 = .155 * D.dl, .845 * D.dl; ekr = (s[:-1] + s[1:]) / 2; wsr = (ekr > e0) & (ekr < e1)
    rowek = (lambda j: j % kk in (0, kk - 1)) if dok else (lambda j: False); lam = lambda j: 'karmin-2' if rowek(j) else CZ; S.plat([z_wys(R, ZD + 1.05), z_wys(R, 10.35)], lambda i, j: lam(j), **od); S.plat([z_wys(R, 10.35), z_wys(R, 16.5)], lambda i, j: None if wsr[j] else lam(j), **od)
    # bębny
    De = Droga(odsun(tor(2), .95, False)); e2, e3 = De.dl * .155, De.dl * .845; se = np.linspace(e2, e3, 29); E = lambda q_: np.array([De.p(a, .95 - q_)[0] for a in se])      # podział liczony po ekranie, nie po ścianie; na każdym poziomie ten sam, bo ze środka ekranu bierze się los znaków
    C.ekran_luk(S, E(.86), 10.72, 16.08, (.75, -.75, 0), 'bebny', False)
    for za, zb, g in ((10.28, 10.74, 1), (16.06, 16.50, -1)): X.wyciag(S, E(0), [(.2, za, ZL), (1.02, za + .02, ZL), (1.10, za + .10, ZL), (1.10, zb - .10, ZL), (1.02, zb - .02, ZL), (.2, zb)], **k)
    if dok:
        ile = int(np.clip((e3 - e2) / 5.36 * 1.15 + .5, 3, 24))                   # przegrody tam, gdzie materiał dzieli ekran na bębny (`bebny` w `stadionTn.js`)
        for i in range(ile + 1): a = e2 + (e3 - e2) * i / ile; p, n = De.p(a, .95); b = .30 if i in (0, ile) else .13; r = X.Rama((*p, 0), (*n, 0)); X.wyciag(S, [(-b, 10.5), (b, 10.5), (b, 16.3), (-b, 16.3)], [(0, .3, ZL), (0, 1.02, ZL), (-.06, 1.08, ZL), (-.10, 1.08)], rama=r, zamk=True); S.lico(r.pkt([(-b + .08, 10.6), (b - .08, 10.6), (b - .08, 16.2), (-b + .08, 16.2)], np.full(4, 1.08)), ZL, kier=(*n, 0))
        [X.rzad_zarowek(S, z_wys(E(1.10), zz), _na_zew, .72, .10, i * 9, False, dok, ZL, 10) for i, zz in enumerate((10.51, 16.28))]
    for p, n in ((P[0], (-1, 0, 0)), (P[-1], (0, 1, 0))): c = p + np.array((0, -.70) if n[0] else (.70, 0)); S.lico([(*p, ZD), (*c, ZD), (*c, 18.2), (*p, 18.2)], CZ, kier=n)
    # słupy w pasy
    for i in range(-6, 4):                                                      # wejście wypada między słupami, w osi narożnika
        x, y = D.p(SR + 5.75 * (i + .5), .34)[0]; n = 16 if dok > 1 else 12 if dok else 6; pr = [(1.0, Z0, 'posadzka-2'), (1.0, .62, 'posadzka-2'), (.88, .74, ZL), (.88, .92, ZL), (.72, 1.0, CZ)]
        for j in range(4): pr += [(.72, 1.0 + .95 * (j + .82), ZL), (.76, 1.0 + .95 * (j + .84), ZL), (.76, 1.0 + .95 * (j + .98), ZL), (.72, 1.0 + .95 * (j + 1), 'posadzka-2' if j % 2 == 0 else CZ)]
        X.tocz(S, x, y, pr + [(.72, 4.86, ZL), (.98, 5.10, ZL), (1.02, 5.22, ZL), (1.02, ZD)], n)


def pionowy(B, S, dok, lod):
    """Pionowy szyld przy początku frontu: cztery kolory kart w neonie, krawędzie w żarówkach."""
    xs, y0, y1, z0, z1 = XA, -21.7, -25.7, 6.6, 27.4; P = zaokr(xs - .62, xs + .62, y1, y0, .22, 4 if dok > 1 else 1); X.wyciag(S, P, [(-.3, z0 - .25, ZL), (.06, z0 - .15, ZL), (.06, z0 + .1, CZ), (0, z0 + .12, CZ), (0, z1 - .12, ZL), (.06, z1 - .1, ZL), (.06, z1 + .15, ZL), (-.2, z1 + .5, ZL), (-.5, z1 + .55)], zamk=True); S.lico(z_wys(odsun(P, -.5), z1 + .54), ZL, kier=(0, 0, 1)); S.lico(z_wys(odsun(P, -.25), z0 - .24), ZL, kier=(0, 0, -1))
    for e in (-1, 1):
        for yy in (y1 + .50, y0 - .50):
            if dok > 1: X.rzad_zarowek(S, [(xs + e * .62, yy, z0 + .4), (xs + e * .62, yy, z1 - .4)], (e, 0, 0), .74, .14, 0, False, 2, ZL, 10)
            else: S.plat([[(xs + e * (.64 + X.przed(dok)), yy - .24, z0 + .2), (xs + e * (.64 + X.przed(dok)), yy - .24, z1 - .2)], [(xs + e * (.64 + X.przed(dok)), yy + .24, z0 + .2), (xs + e * (.64 + X.przed(dok)), yy + .24, z1 - .2)]], 'zarowki', kier=(e, 0, 0), uv=np.array([[(0, 0), (1, 0)], [(0, 1), (1, 1)]]))
        for i, r in enumerate(K.KOLORY): K.znak_kart(S, K.uklad((xs + e * .62, (y0 + y1) / 2, 24.2 - 4.85 * i), (e, 0, 0)), r, 1.22, gr=.16 if dok else .36, lod=1 if dok == 0 else 0)
    if dok > 1: X.rzad_zarowek(S, [(xs, y1, z0 + .4), (xs, y1, z1 - .4)], (0, -1, 0), .74, .16, 0, False, 2, ZL, 10)
    else: S.plat([[(xs - .4, y1 - .02 - X.przed(dok), z0 + .2), (xs - .4, y1 - .02 - X.przed(dok), z1 - .2)], [(xs + .4, y1 - .02 - X.przed(dok), z0 + .2), (xs + .4, y1 - .02 - X.przed(dok), z1 - .2)]], 'zarowki', kier=(0, -1, 0), uv=np.array([[(0, 0), (1, 0)], [(0, 1), (1, 1)]]))
    [S.belka((xs, -21.4, z), (xs, -21.9, z), .5, .5, ZL) for z in (8.4, 12.6, 16.8)] if dok else None; X.tocz(S, xs, (y0 + y1) / 2, [(.5, 27.9, ZL), (.25, 28.2, ZL), (.55, 28.7, ZL), (.55, 29.1, ZL), (.2, 29.6, ZL), (0, 31.0)], 16 if dok > 1 else 6)


# ------------------------------------------------------------------------------------------------ parter i wnętrze

def parter(B, S, dok, lod):
    """Cofnięte szyby sali gry pod daszkiem, w narożniku obrotowe drzwi; za szkłem automaty, stoły, bar i goście."""
    P = tor(dok); G = odsun(P, -WNEKA, False); D = Droga(G); sd = XA * -1 + CN[0] + (RN - WNEKA) * PI / 4; na, nb = round((sd - 1.4) / 2.15), round((D.dl - sd - 1.4) / 2.15); m = na + nb + 1; sr = na; V = np.array([D.p(s)[0] for s in (*np.linspace(0, sd - 1.4, na + 1), *np.linspace(sd + 1.4, D.dl, nb + 1))]); z0, z1, z2 = .70, 4.25, 5.12
    if not dok: S.plat([z_wys(G, ZT), z_wys(G, ZD - .1)], 'szklo-hali', od=(8, 0, 3), tafle=True); S.plat([z_wys(odsun(P, .76, False), ZT), z_wys(G, ZT)], SG, kier=(0, 0, 1), gl=False); return
    for j in range(m):
        a, b = V[j], V[j + 1]; t = jedn(b - a); n = np.array((t[1], -t[0])); r = X.Rama((*((a + b) / 2), 0), (*n, 0)); h = np.linalg.norm(b - a) / 2; g = lambda q0, q1, s_=.11: S.belka(tuple(r.pkt([q0], [.02])[0]), tuple(r.pkt([q1], [.02])[0]), s_, .10, ZL)
        if j == sr: drzwi(B, S, (a + b) / 2, n, h, dok, lod); S.grupa(); S.lico(r.pkt([(-h, z1 + .06), (h, z1 + .06), (h, z2), (-h, z2)], np.zeros(4)), 'szyba', kier=(*n, 0)); g((-h, z1), (h, z1), .14); g((-h, ZT), (-h, z2), .16); g((h, ZT), (h, z2), .16); continue
        for za, zb in ((z0 + .05, z1 - .04), (z1 + .06, z2)): S.grupa(); S.lico(r.pkt([(-h + .05, za), (h - .05, za), (h - .05, zb), (-h + .05, zb)], np.zeros(4)), 'szyba', kier=(*n, 0))
        S.lico(r.pkt([(-h, ZT), (h, ZT), (h, z0), (-h, z0)], np.full(4, .05)), 'mahon', kier=(*n, 0)); g((-h, ZT), (-h, z2)); g((-h, z0), (h, z0), .10); g((-h, z1), (h, z1), .10); g((-h, z2), (h, z2), .14)
    for p, q, n in ((P[0], G[0], (1, 0, 0)), (P[-1], G[-1], (0, -1, 0))): S.lico([(*p, Z0), (*q, Z0), (*q, ZD), (*p, ZD)], SC, kier=n)
    Gn = odsun(P, -WNEKA + .05, False); S.plat([z_wys(Gn, z2 - .10), z_wys(Gn, ZD - .10)], SG, od=(8, 0, 5), gl=False)      # nadproże: zakrywa szparę między szybą, sufitem sali i podniebieniem
    # posadzka podcienia, stopień
    X.wyciag(S, P, [(.75, Z0, 'marmur'), (.75, ZT, 'marmur'), (.70, ZT)], zamk=False, konce=(True, True)); S.plat([z_wys(odsun(P, .76, False), ZT), z_wys(G, ZT)], SG, kier=(0, 0, 1), gl=False)
    if dok > 1: [S.plat([z_wys(odsun(P, -w, False), ZT + .006), z_wys(odsun(P, -w - .30, False), ZT + .006)], m_, kier=(0, 0, 1), gl=False) for w, m_ in ((1.0, SD), (3.0, SD))]
    # wnętrze
    S.wn = True; gl = 11.0; naroz = lambda Q: np.stack([np.minimum(Q[:, 0], XE - WNEKA - gl), np.maximum(Q[:, 1], YS + WNEKA + gl)], 1); Wn = naroz(odsun(P, -WNEKA - gl, False)); z = ZT + .03; zs = 5.05; k = 1 if dok < 2 else 6; q = np.linspace(0, 1, k + 1)
    if dok > 1: n_ = 40; Vg, Vw = np.array([D.p(s)[0] for s in np.linspace(0, D.dl, n_ + 1)]), naroz(np.array([D.p(s, gl)[0] for s in np.linspace(0, D.dl, n_ + 1)])); [S.lico([(*(Vg[i + a] * (1 - q[j + b]) + Vw[i + a] * q[j + b]), z) for a, b in ((0, 0), (1, 0), (1, 1), (0, 1))], ('posadzka', 'posadzka-3')[(i + j) % 2], kier=(0, 0, 1)) for i in range(n_) for j in range(k)]
    else: S.plat([z_wys(G, z), z_wys(Wn, z)], 'posadzka', kier=(0, 0, 1), gl=False)
    S.plat([z_wys(Wn, z), z_wys(Wn, zs)], 'aksamit', do=(40, -30, 3)); S.plat([z_wys(G, zs), z_wys(Wn, zs)], SG, kier=(0, 0, -1), gl=False); [S.lico([(*a, z), (*b, z), (*b, zs), (*a, zs)], 'aksamit', kier=n) for a, b, n in ((G[0], Wn[0], (1, 0, 0)), (G[-1], Wn[-1], (0, -1, 0)))]
    X.wyciag(S, Wn, [(0, z, 'mahon'), (.06, z + 1.3, 'mahon'), (.12, z + 1.42, ZL), (0, z + 1.46)], zamk=False); bl = dok > 1; Dd = Droga(P); pp = lambda s, w: tuple(Dd.p(s, WNEKA + w)[0]); kt = Dd.kat; L_ = Dd.dl
    for i in range(17):                                                         # automaty przy szybie i w drugim rzędzie
        s = 2.4 + 1.18 * i
        if s < .40 * L_: W.automat(S, *pp(s, 2.1), z, kt(s), i, dok, i * 2 + 1 if i % 3 == 1 and (bl or i % 2) else None)
        if s < .34 * L_: W.automat(S, *pp(s, 5.4), z, kt(s), i + 1, 1, i + 4 if bl and i % 3 == 0 else None)
    for i in range(6): s = L_ - 2.0 - 1.18 * i; W.automat(S, *pp(s, 2.1), z, kt(s), i + 2, dok, i * 3 + 2 if i % 3 == 1 else None)
    s = SR; W.ruletka(B, S, *pp(s, 6.6), z, kt(s) + 4, dok, (1, 4, 7, 9) if bl else (1, 4)); s = .47 * L_; W.stolik(B, S, *pp(s, 4.0), z, kt(s) + 180, dok, (2, 5) if bl else (2,)); s = .74 * L_; W.stolik(B, S, *pp(s, 4.8), z, kt(s) + 170, 1, (3, 6) if bl else ()); s = .30 * L_; W.lada(B, S, *pp(s, 9.6), z, kt(s), 7.0, dok, (3, 6, 10, 13) if bl else (3,), True); s = .86 * L_; W.lada(B, S, *pp(s, 8.6), z, kt(s), 4.0, 1, (15, 4) if bl else (), False)
    for s, w in ((.12, 3.8), (.30, 5.6), (.47, 3.6), (.61, 3.6), (.86, 4.6)): W.zyrandol(B, S, *pp(s * L_, w), zs - .75, .95, dok if s in (.47, .61) else min(dok, 1), 8, .7, lampa=dok == 1)
    if bl: [L.osoba(S, *pp(s * L_, w), z, k_, nr, poza, nr % 4, nr, 1) for s, w, k_, nr, poza in ((.605, 2.2, 140, 6, 'idzie'), (.655, 3.0, -60, 1, 'rozmowa'), (.668, 3.4, 120, 11, 'rozmowa'), (.42, 3.6, 30, 8, 'idzie'))]
    S.wn = False


def drzwi(B, S, c, n, h, dok, lod):
    """Obrotowe drzwi: szklany walec w złotych obręczach, w środku kręci się krzyż czterech skrzydeł."""
    x, y = c; m = 28 if dok > 1 else 12; a = math.atan2(n[1], n[0]); r = 1.05; t = np.linspace(0, 2 * PI, m + 1); O = np.stack([x + r * np.cos(t), y + r * np.sin(t)], 1)[:-1]
    for za, zb in ((ZT, ZT + .14), (3.0, 3.3)): X.wyciag(S, O, [(-.06, za, ZL), (.08, za, ZL), (.08, zb, ZL), (-.06, zb, ZL), (-.2, zb)], zamk=True)
    S.lico(z_wys(O, 3.29), ZL, kier=(0, 0, 1)); b = np.linspace(.62, PI - .62, 7 if dok > 1 else 4)
    for e in (-1, 1): q = a + PI / 2 * e + (b - PI / 2); L_ = np.stack([x + r * np.cos(q), y + r * np.sin(q)], 1); [(S.grupa(), S.lico([(*u, ZT + .14), (*v, ZT + .14), (*v, 3.0), (*u, 3.0)], 'szyba', kier=(*((u + v) / 2 - c), 0))) for u, v in zip(L_, L_[1:])]; [S.rura([(*L_[i], ZT + .1), (*L_[i], 3.02)], .035, ZL, 6) for i in (0, -1)]
    Q = B.cz(lod, 'ruch_drzwi')
    for i in range(4): q = a + PI / 4 + i * PI / 2; d = np.array((math.cos(q), math.sin(q))); p1 = c + d * (r - .06); f = lambda u, v, s_=.05: S_belka(Q, u, v, s_); [f((*c, zz), (*p1, zz)) for zz in (ZT + .2, 1.45, 2.94)]; f((*p1, ZT + .17), (*p1, 2.96))
    X.tocz(Q, x, y, [(.06, ZT + .14, ZL), (.06, 3.0)], 8)
    if lod == 0: B.ruch('ruch_drzwi', 'obrot', (x, y, ZT), (0, 0, 1), 'Obrotowe drzwi kręcą się powoli.', okres=9, cien=False)
    k = float(np.linalg.norm(n)); e = np.array((-n[1], n[0])) / k; [S.lico([(*(c + e * s * r), ZT), (*(c + e * s * h), ZT), (*(c + e * s * h), 4.2), (*(c + e * s * r), 4.2)] - np.array((*(np.array(n) / k * .05 * (g < 0)), 0)), 'mahon', kier=(n[0] * g, n[1] * g, 0)) for s in (-1, 1) for g in (1, -1) if h > r]


def S_belka(Q, u, v, s): Q.belka(tuple(u), tuple(v), s, s, ZL)


# ------------------------------------------------------------------------------------------------ reszta kamienicy

TARCZE = (1, 4, 8, 11)                                          # osie tylnej ściany (z trzynastu) z wielkimi znakami kart


def kamienica(B, S, dok, lod):
    """Białe ściany w stylu art déco: osie okien między lizenami ze złotą głowicą, witryny na dole, od tyłu wielkie znaki kart."""
    sc = [((-12.5, YS), (0, -1), 7.5, 4, dok), ((XE, (YB + YN) / 2), (1, 0), (YN - YB) / 2, 3, dok), (((XW + XE) / 2, YN), (0, 1), (XE - XW) / 2, 13, dok), ((XW, (YS + YN) / 2), (-1, 0), (YN - YS) / 2, 9, dok)]
    for (x, y), n, h, osi, d in sc:
        r = X.Rama((x, y, 0), (*n, 0)); dx = 2 * h / osi; osie = [-h + dx * (i + .5) for i in range(osi)]; tyl = n == (0, 1); w = min(2.3, dx - 1.5); p = lambda u, z: tuple(r.pkt([(u, z)], [0.0])[0])
        X.mur(S, r, -h, h, .9, ZD, [(u, 1.25, min(3.0, dx - 1.1), 3.3, False) for u in osie], SC, d)
        for i, u in enumerate(osie): X.okno(S, p(u, 1.25), r.n, min(3.0, dx - 1.1), 3.3, X.zgaszone(p(u, 1.25), 0.35), SG, dok=d, luk_=False, prog=False, szer=.20, szprosy=(3, 1))
        for zz in (5.95, 9.75, 13.55):                                          # na tyłach cztery okna środkowego piętra ustępują tarczom z kolorami kart
            ok = [u for i, u in enumerate(osie) if not (tyl and zz == 9.75 and i in TARCZE)]; X.mur(S, r, -h, h, zz - .55 if zz < 6 else zz - .3, zz + 3.5, [(u, zz + .45, w, 2.5, False) for u in ok], SC, d); [X.okno(S, p(u, zz + .45), r.n, w, 2.5, X.zgaszone(p(u, zz + .45), 0.6), SG, dok=d, luk_=False, szer=.18, szprosy=(2, 2)) for u in ok]
        if dok:
            for i in range(osi + 1):                                             # lizeny między osiami
                u = -h + dx * i + (.36 if i == 0 else -.36 if i == osi else 0); X.wyciag(S, [(u - .34, 5.9), (u + .34, 5.9), (u + .34, 16.6), (u - .34, 16.6)], [(0, 0, SG), (0, .30, SG), (-.08, .38, None), (-.2, .38)], rama=r, zamk=True); S.lico(r.pkt([(u - .26, 5.98), (u + .26, 5.98), (u + .26, 16.52), (u - .26, 16.52)], np.full(4, .38)), SG, kier=(*n, 0)); [X.wyciag(S, [(u - .42, a), (u + .42, a), (u + .42, b), (u - .42, b)], [(0, 0, ZL), (0, .46, ZL), (-.04, .50, None), (-.3, .50)], rama=r, zamk=True) for a, b in ((16.0, 16.55), (5.9, 6.3))]; [S.lico(r.pkt([(u - .38, a + .04), (u + .38, a + .04), (u + .38, b - .04), (u - .38, b - .04)], np.full(4, .50)), ZL, kier=(*n, 0)) for a, b in ((16.0, 16.55), (5.9, 6.3))]
    X.sciana_cienia(S, [(XE, YB), (XE, YN), (XW, YN), (XW, YS), (XA, YS)], .2, ZP - .8); X.sciana_cienia(S, tor(0), ZD + .4, ZG - .3)
    OB = np.array([(XE, YB), (XE, YN), (XW, YN), (XW, YS), (XA, YS)]); k = dict(zamk=False, konce=(True, True)); X.wyciag(S, OB, [(.25, Z0, SD), (.25, .70, SD), (.12, .86, SD), (0, .92)], **k)
    X.wyciag(S, OB, [(0, 5.30, SG), (.5, 5.38, ZL), (.55, 5.42, SG), (.55, 5.74, SG), (.45, 5.80, SG), (0, 5.88)], **k); X.wyciag(S, OB, [(0, 17.05, SG), (.10, 17.06, SG), (.10, 17.30, ZL), (.16, 17.34, SG), *X.zmat(X.luk(.16, 17.34, .62, 17.72, True, 4 if dok > 1 else 1), SG), (.68, 17.74, SG), (.68, 18.06, SG), (.60, 18.14, SG), (.45, ZP, SG), (-.40, ZP, SG), (-.40, ZG)], **k)
    [S.lico(X.Rama((x, y, 0), (*n, 0)).pkt([(-h, 5.24), (h, 5.24), (h, 5.30), (-h, 5.30)], np.full(4, .05)), 'obrys', kier=(*n, 0)) for (x, y), n, h, *_ in sc]
    # tył: cztery kolory kart w złotych tarczach, drzwi dostaw z daszkiem
    for i, rodz in enumerate(K.KOLORY):
        u = XW + (XE - XW) * (TARCZE[i] + .5) / 13; r = X.Rama((u, YN + .40, 11.4), (0, 1, 0)); O = owal(2.05, 2.05, 48 if dok > 1 else 20 if dok else 9, 2); X.wyciag(S, O, [(.25, -.4, ZL), (.25, .25, ZL), (.12, .36, ZL), (0, .30, 'posadzka-2'), (-.10, .20)], rama=r, zamk=True); S.grupa(); S.lico(r.pkt(O, np.full(len(O), .20)), CZ, kier=(0, 1, 0)); X.znak(S, X.Rama((u, YN + .60, 11.4), (0, 1, 0)), rodz, 1.25, .18, ZL, dok)
        if dok > 1: q = owal(2.17, 2.17, 24, 2); X.rzad_zarowek(S, r.pkt(q, np.full(24, .33)), (0, 1, 0), .56, .10, i * 5, True, 2, ZL, 9)
        elif dok: S.plat([r.pkt(owal(1.98, 1.98, 20, 2), np.full(20, .31)), r.pkt(owal(2.24, 2.24, 20, 2), np.full(20, .33))], 'zarowki', kier=(0, 1, 0), zj=True, uv='pas')


# ------------------------------------------------------------------------------------------------ dach

def dach(B, S, dok, lod):
    """Dach: żeton nad narożnikiem, taras z parkietem-ruletką pod girlandami, bar, stoliki, świetlik i urządzenia za parawanem."""
    P = np.vstack([[(XW, YS)], tor(dok), [(XE, YN), (XW, YN)]]); S.lico(z_wys(odsun(P, -.35), ZG), 'dach', kier=(0, 0, 1)); Tr = tor(dok); S.plat([z_wys(odsun(Tr, .46, False), ZG), z_wys(odsun(Tr, -.40, False), ZG)], 'dach', kier=(0, 0, 1), gl=False); g = B.zielen[1 if dok == 0 else 0]; bl = dok > 1; z = ZG + .16
    cx, cy = 21.4, -8.0; n = 56 if bl else 24 if dok else 10; X.tocz(S, cx, cy, [(4.9, ZG, SG), (4.9, ZG + 1.5, CZ), (2.8, ZG + 2.1, ZL), (.7, ZG + 3.2, ZL), (.55, ZG + 4.0)] if not dok else [(5.0, ZG, SP), (5.0, ZG + .35, SG), (4.7, ZG + .42, SG), (4.7, ZG + 1.25, ZL), (4.8, ZG + 1.30, ZL), (4.8, ZG + 1.52, SG), (4.5, ZG + 1.62, CZ), (3.0, ZG + 2.0, ZL), (2.8, ZG + 2.1, ZL), (1.4, ZG + 2.7, ZL), (.75, ZG + 3.4, ZL), (.55, ZG + 4.0)], n)
    if bl: X.rzad_zarowek(S, z_wys(owal(4.72, 4.72, 56, 2, cx, cy), ZG + .84), lambda q: (q[0] - cx, q[1] - cy, 0), .62, .13, 0, True, 2, ZL, 9)
    else: q = 4.73 if dok else 5.08; S.plat([z_wys(owal(q, q, n, 2, cx, cy), ZG + .55), z_wys(owal(q, q, n, 2, cx, cy), ZG + 1.15)], 'zarowki', od=(cx, cy, ZG), zj=True, uv='pas')
    Q = B.cz(lod, 'ruch_zeton'); zz = ZG + 9.4; k_ = (.7, -.7, 0); K.zeton(Q, (cx, cy, zz), 5.6, 1.3, k_, 'pik', lod=1 if dok == 0 else 0, n=80 if bl else 40 if dok else 16)
    if dok: [X.rzad_zarowek(Q, K.uklad(tuple(np.array((cx, cy, zz)) + np.array(jedn(A(*k_))) * e * .68), tuple(np.array(k_) * e))(owal(4.42, 4.42, 48, 2)), tuple(np.array(k_) * e), .58, .13, 0, True, dok, ZL, 9) for e in (-1, 1)]
    if lod == 0: B.ruch('ruch_zeton', 'obrot', (cx, cy, zz), (0, 0, 1), 'Wielki żeton nad narożnikiem obraca się dookoła pionowej osi.', okres=14, cien=False)
    # drewniany taras z parkietem w kształcie koła ruletki
    D = zaokr(-18.6, 13.4, -20.0, 7.0, 2.0, 5 if bl else 2 if dok else 1); X.wyciag(S, D, [(0, ZG, SP), (0, z, SG), (-.25, z)], zamk=True); S.lico(z_wys(odsun(D, -.25), z), 'drewno', kier=(0, 0, 1)); rx, ry = -6.4, -5.6; R0 = 6.6; m = 74 if bl else 37 if dok else 18; O = lambda q, mm=m: owal(q, q, mm, 2, rx, ry)
    X.wyciag(S, O(R0), [(.55, z, ZL), (.50, z + .10, ZL), (.05, z + .12, 'linia-ciepla'), (.0, z + .12, ZL), (-.12, z + .12)], zamk=True); kol = lambda i, j: 'zeton-3s' if j * 37 // m == 0 else ('karmin' if (j * 37 // m if dok else j) % 2 else 'czern-sw'); S.plat([z_wys(O(R0 - .1), z + .12), z_wys(O(4.3), z + .12)], kol, kier=(0, 0, 1), zj=True, gl=False); S.plat([z_wys(O(4.3), z + .125), z_wys(O(4.05), z + .125)], ZL, kier=(0, 0, 1), zj=True, gl=False); S.plat([z_wys(O(4.05), z + .12), z_wys(O(1.9), z + .12)], lambda i, j: ('mahon', 'orzech')[(j * 16 // m) % 2] if dok else 'mahon', kier=(0, 0, 1), zj=True, gl=False); S.lico(z_wys(O(1.9), z + .125), ZL, kier=(0, 0, 1))
    X.tocz(S, rx, ry, [(.62, z + .12, ZL), (.5, z + .3, ZL), (.16, z + .5, ZL), (.10, z + 4.8, ZL), (.30, z + 5.0, ZL), (.12, z + 5.3, 'lampa-cicha'), (.42, z + 5.55, 'lampa-cicha'), (.42, z + 5.95, 'lampa-cicha'), (.12, z + 6.2, ZL), (0, z + 6.8)], 16 if bl else 7 if dok else 5)
    ile = 12
    for i in range(ile):                                                        # słupki i girlandy
        a = 2 * PI * i / ile; p = (rx + 9.6 * math.cos(a), max(min(ry + 9.6 * math.sin(a), 6.4), -19.4))
        if not dok:                                                             # z daleka sama lampka i wstążka światełek
            X.tocz(S, *p, [(0, z + 3.1, None), (.20, z + 3.45, 'lampa-cicha'), (0, z + 3.8)], 3); L_ = np.array([(rx, ry, z + 4.9), ((rx + p[0]) / 2, (ry + p[1]) / 2, z + 3.35), (*p, z + 3.25)]); b = jedn(np.array((ry - p[1], p[0] - rx, 0.0))) * .03; S.plat([L_ - b, L_ + b], 'zarowki', kier=(0, 0, 1), uv='pas'); continue
        X.tocz(S, *p, [(.14, z, ZL), (.12, z + .2, ZL), (.05, z + .3, ZL), (.045, z + 3.2, ZL), (.10, z + 3.3, 'lampa-cicha'), (.16, z + 3.45, 'lampa-cicha'), (.10, z + 3.62, ZL), (0, z + 3.7)], 8 if bl else 4); T.girlanda(S, (rx, ry, z + 4.9), (*p, z + 3.25), .75, .85 if bl else .95, .085, dok, i * 4)
    if dok:
        S.wn = bl; [L.osoba(S, rx + r_ * math.cos(a), ry + r_ * math.sin(a), z + .13, k, nr, poza, nr % 4, nr, 1) for r_, a, k, nr, poza in ((3.0, .4, 200, 2, 'rozmowa'), (3.7, .62, 20, 9, 'rozmowa'), (3.4, 2.2, -40, 5, 'rozmowa'), (2.8, 2.45, 150, 12, 'rozmowa'), (4.6, 4.0, 60, 7, 'idzie'), (3.2, 5.3, 100, 14, 'rozmowa'), (3.9, 5.5, 260, 3, 'rozmowa'))[:7 if bl else 4]]; S.wn = False
        for i, (x, y) in enumerate(((6.6, -17.2), (10.6, -14.6), (6.8, -12.4), (10.8, -9.2), (7.4, -6.6), (10.6, -3.4), (-16.6, -17.6), (-16.4, .6))): T.stolik_kawiarniany(S, x, y, z, dok, i, True, (2, 0, 2, 1)[i % 4] if bl else i % 2, i, (CZ, 'ub-granat', 'ub-szmaragd')[i % 3])
        # bar pod markizą
        bx, by = -6.4, 10.4; S.wn = bl; W.lada(B, S, bx, by, ZG + .02, 0, 11.0, dok if bl else 1, (3, 6, 10, 13, 5, 2) if bl else (3, 6), True); S.wn = False; pas = 15; mk = lambda y, zz: [(bx - 6.0 + 12.0 * i / pas, y, zz) for i in range(pas + 1)]; S.plat([mk(by - 2.1, ZG + 2.55), mk(by - 2.1, ZG + 2.85), mk(by + 1.75, ZG + 3.6), mk(by + 1.75, ZG + 3.45)], lambda i, j: CZ if j % 2 else 'ub-krem', kier=(0, -.5, 1), gl=False); S.lico([(bx - 6, by - 2.1, ZG + 2.7), (bx + 6, by - 2.1, ZG + 2.7), (bx + 6, by + 1.75, ZG + 3.45), (bx - 6, by + 1.75, ZG + 3.45)], 'ub-krem', kier=(0, 0, -1)); [S.rura([(x, y, ZG), (x, y, h_)], .06, ZL, 8 if bl else 4) for x in (bx - 5.8, bx, bx + 5.8) for y, h_ in ((by - 1.95, ZG + 2.6), (by + 1.65, ZG + 3.5))]
        S.lico([(bx - 5.9, by - 2.12, ZG + 2.60), (bx + 5.9, by - 2.12, ZG + 2.60), (bx + 5.9, by - 2.12, ZG + 2.68), (bx - 5.9, by - 2.12, ZG + 2.68)], 'linia-ciepla', kier=(0, -1, 0))
        # szklany świetlik nad salą, wyjście z windą, donice przy attyce
        T.szklany_dach(S, 10.4, 17.4, 4.6, 12.6, ZG, 1.6, dok); X.blok(S, 1.6, 6.8, 9.4, 14.6, ZG, ZG + 3.3, .05, SC, dok=dok); X.wyciag(S, [(1.6, 9.4), (6.8, 9.4), (6.8, 14.6), (1.6, 14.6)], [(0, ZG + 3.1, SG), (.25, ZG + 3.2, SG), (.25, ZG + 3.42, ZL), (.2, ZG + 3.48, SG), (-1, ZG + 3.5)], zamk=True); X.okno(S, (4.2, 9.38, ZG + .05), (0, -1, 0), 2.0, 2.3, 'drzwi', SG, dok=min(dok, 1), luk_=False, prog=False, gleb=-.02, szer=.18)
        for x in (-17.0, -11.8, -1.0, 4.2): X.blok(S, x - 1.7, x + 1.7, -20.9, -20.2, ZG, ZG + .75, .03, SP, dok=dok); [g.krzew(x + u, -20.55, ZG + .7, 'tawula', .62, x + u, .35) for u in (-.75, .75)]
        for y in (-13.0, -7.0): X.blok(S, -19.5, -18.8, y - 1.7, y + 1.7, ZG, ZG + .75, .03, SP, dok=dok); [g.krzew(-19.15, y + u, ZG + .7, 'tawula', .62, y + u, .35) for u in (-.75, .75)]
    else: S.plat([[(-12.4 + 12.0 * i / 15, y, zz) for i in range(16)] for y, zz in ((8.3, ZG + 2.85), (12.15, ZG + 3.6))], lambda i, j: CZ if j % 2 else 'ub-krem', kier=(0, 0, 1), gl=False); T.szklany_dach(S, 10.4, 17.4, 4.6, 12.6, ZG, 1.6, 0); [T.parasol(S, x, y, z, m1=(CZ, 'ub-granat', 'ub-szmaragd')[i % 3], dok=0) for i, (x, y) in enumerate(((6.6, -17.2), (10.6, -14.6), (6.8, -12.4), (10.8, -9.2), (7.4, -6.6), (10.6, -3.4), (-16.6, -17.6), (-16.4, .6)))]
    if not dok:                                                                 # wyjście z windą, lampa nad ladą i krzewy przy attyce
        X.blok(S, 1.5, 6.9, 9.3, 14.7, ZG, ZG + 3.5, .05, SC, dok=0); S.grupa(); S.lico([(3.2, 9.2, ZG + .05), (5.2, 9.2, ZG + .05), (5.2, 9.2, ZG + 2.35), (3.2, 9.2, ZG + 2.35)], 'drzwi', kier=(0, -1, 0)); S.lico([(-12.3, 8.2, ZG + 2.56), (-.5, 8.2, ZG + 2.56), (-.5, 8.2, ZG + 2.70), (-12.3, 8.2, ZG + 2.70)], 'linia-ciepla', kier=(0, -1, 0))
        for x in (-17.0, -11.8, -1.0, 4.2): g.krzew(x, -20.55, ZG + .7, 'tawula', .8, x, .35)
        for y in (-13.0, -7.0): g.krzew(-19.15, y, ZG + .7, 'tawula', .8, y, .35)
    # wentylacja za parawanem z listew
    for x in (21.6, 25.6, 29.6): X.blok(S, x - 1.5, x + 1.5, 8.2, 12.2, ZG + .2, ZG + 1.9, .05, 'metal', dok=dok); (X.tocz(S, x, 10.2, [(1.15, ZG + 1.9, 'metal'), (1.15, ZG + 2.12, 'metal'), (1.0, ZG + 2.14, 'stal-ciemna'), (.95, ZG + 1.96)], 24 if bl else 10), [S.belka((x, 10.2, ZG + 2.0), (x + .95 * math.cos(q), 10.2 + .95 * math.sin(q), ZG + 2.0), .26, .03, 'stal-ciemna') for q in np.arange(6 if bl else 3) * 2 * PI / (6 if bl else 3)]) if dok else None
    if dok: L_ = np.array([(19.0, 14.4), (19.0, 6.4), (32.2, 6.4), (32.2, 14.4)]); X.wyciag(S, L_, [(.05, ZG, SG), (.05, ZG + .3, SG), (-.05, ZG + .3, SG), (-.05, ZG)], zamk=False); [S.belka((*a, ZG + h_), (*b, ZG + h_), .06, .16, SG) for a, b in zip(L_, L_[1:]) for h_ in (np.arange(8) * .26 + .5 if bl else (.7, 1.5, 2.3))]


# ------------------------------------------------------------------------------------------------ plac

def otoczenie(B, S, dok, lod):
    l = 1 if dok == 0 else 0; C.plac(S, *DZ, l, 0, oczko=6.5 if dok > 1 else 13.0, pod=lambda x, y: -19 < x < 20 and -16 < y < 16); z = Z0 + .014; bl = dok > 1
    S.lico([(-38.6, -25.8, z), (-25.4, -25.8, z), (-25.4, 25.4, z), (-38.6, 25.4, z)], 'rama', kier=(0, 0, 1)); S.lico([(-25.4, 19.6, z), (38.6, 19.6, z), (38.6, 25.4, z), (-25.4, 25.4, z)], 'rama', kier=(0, 0, 1))
    kr = [(0, Z0, SP), (0, Z0 + .10, SG), (-.03, Z0 + .13, SG), (-.17, Z0 + .13, SG), (-.20, Z0 + .10, SP), (-.20, Z0)]; X.wyciag(S, np.array([(-25.2, -25.6), (-25.2, 19.8), (38.4, 19.8)])[::-1], kr, zamk=False, konce=(True, True)) if dok else None
    for i in range(14): y = -16.0 + 2.9 * i; S.lico([(-38.4, y - .06, z + .01), (-33.0, y - .06, z + .01), (-33.0, y + .06, z + .01), (-38.4, y + .06, z + .01)], SG, kier=(0, 0, 1)) if dok else None
    [auta.auto(S, -35.6, -14.55 + 2.9 * i, k, model='limuzyna', lakier=m, poziom=3 if not dok else 1 if bl and i == 1 else 2) for i, k, m in ((0, 0, 'auto-czern'), (1, 180, 'auto-biel'), (3, 0, 'auto-bordo'), (4, 0, 'auto-czern'), (8, 180, 'auto-biel'), (9, 0, 'auto-bordo'), (12, 180, 'auto-czern'))]
    M = np.array([(38.4, 25.5), (-38.5, 25.5), (-38.5, -25.5)]); X.wyciag(S, M, [(.16, Z0, SP), (.16, Z0 + .62, SG), (.24, Z0 + .66, SG), (.24, Z0 + .76, SG), (0, Z0 + .84, SG), (-.24, Z0 + .76, SG), (-.24, Z0 + .66, SG), (-.16, Z0 + .62, SP), (-.16, Z0)], zamk=False, konce=(True, True))
    # czerwony dywan od narożnika na róg działki, liny, portierzy, goście
    a = np.linspace(-PI * .315, -PI * .185, 13 if bl else 6); D = lambda r: np.stack([CN[0] + r * np.cos(a), CN[1] + r * np.sin(a)], 1); g = lambda r, zz: z_wys(np.minimum(np.maximum(D(r), (-38, -25.7)), (38.7, 25)), zz); S.plat([g(12.0, ZT + .012), g(RN + .77, ZT + .012), g(RN + .78, Z0 + .03), g(24.6, Z0 + .03)], 'dywan-czerwony', kier=(0, 0, 1), gl=False); [S.plat([[(CN[0] + r * math.cos(q), CN[1] + r * math.sin(q), zz + .012) for r, zz in ((12.0, ZT), (RN + .77, ZT))] , [(CN[0] + r * math.cos(q + .012 * e), CN[1] + r * math.sin(q + .012 * e), zz + .012) for r, zz in ((12.0, ZT), (RN + .77, ZT))]], 'linia-ciepla', kier=(0, 0, 1)) for q, e in ((a[0], -1), (a[-1], 1))]; [S.lico([(CN[0] + r * math.cos(q + u * .009 * e), CN[1] + r * math.sin(q + u * .009 * e), Z0 + .04) for r, u in ((RN + .85, 0), (22.2, 0), (22.2, 1), (RN + .85, 1))], 'linia-ciepla', kier=(0, 0, 1)) for q, e in ((a[0], -1), (a[-1], 1))]
    if dok:
        for q in (-PI * .325, -PI * .175): W.poslupki(S, [(CN[0] + r * math.cos(q), CN[1] + r * math.sin(q)) for r in (16.6, 18.2, 19.8, 21.4)], Z0 + .02, dok)
        S.wn = True; pz = 1; pp = lambda q, r: (CN[0] + r * math.cos(math.radians(q)), CN[1] + r * math.sin(math.radians(q)))
        for q in (-62, -28): L.osoba(S, *pp(q, 14.6), ZT, -45 + (10 if q > -45 else -10), 0, 'rozmowa', 3, 1, pz, kto=L.PORTIER)
        [L.osoba(S, *pp(q, r), Z0 + .03 if r > 15.8 else ZT + .01, k, nr, poza, nr % 4, nr, 0 if bl and nr in (3, 6) else 1) for q, r, k, nr, poza in ((-47, 18.8, 132, 3, 'idzie'), (-43, 18.6, 134, 6, 'idzie'), (-74, 13.6, 20, 11, 'rozmowa'), (-70, 13.9, 200, 2, 'rozmowa'), (-14, 13.4, 100, 9, 'rozmowa'))[:5 if bl else 2]]; S.wn = False
    for i, (s, r_) in enumerate(((3.0, 4.0), (11.0, 4.0), (19.0, 4.0), (27.0, 3.9), (37.0, 4.1), (47.0, 3.9), (55.0, 4.3))): p = Droga(tor(1)).p(s, -.4)[0]; C.krag_swiatla(S, *p, r_, Z0 + .0005 * i)      # ciepłe światło pod daszkiem; kręgi się nie nakładają, bo górny uciąłby dolny prostą krawędzią
    for q in ((-22.8, -8.6, -25.0, -23.6), (36.6, 38.0, 8.0, 18.0)): C.donica(S, zaokr(*q, .5, 4 if bl else 2), l)
    for x, y in ((-24.0, -10.0), (-24.0, 6.0)): C.kula_zieleni(S, x, y, l, .9, 1.4)
    for x, y, r_ in ((-24.0, -18.0, 3.6), (-24.0, 14.0, 3.6), (36.8, 2.0, 0), (28.6, -24.2, 2.6), (37.6, -15.2, 2.6)): X.kandelabr(B, S, x, y, Z0, 4.2, dok, r_)      # dwie ostatnie stoją po bokach dywanu
    for x, y, k in ((-10.0, 25.0, -90), (18.0, 25.0, -90)): C.lampa(B, S, x, y, l, 5.6, k, 1.3, 5.6)
    if lod == 0: B.punkt('M_wejscie', (33.4, -19.9, Z0), (.7, -.7, 0)); B.punkt('M_wjazd_1', (-29, -25, Z0), (0, -1, 0), szerokosc=6.0, wysokosc=4.0); K.modul(B, 'parking', -32.0, 4.0, 13.0, 40.0); K.modul(B, 'zaplecze', 8.0, 22.4, 56.0, 5.6); K.modul(B, 'dach', 14.0, 9.0, 34.0, 13.0, ZG); B.punkt('M_lampa_ostrz_1', (XA, -23.7, 31.0))


def zbuduj():
    B = C.Budowla('24', 'kasyno-male', 'Kasyno na rogu', DZ, 36.0, (62000, 9000))
    for lod, dok in ((0, 1), (1, 0), (-1, 2)):
        z = B.zielen[0]; B.zielen[0] = liscie.Sredna(0) if lod < 0 else liscie.Rzadka(0) if lod == 0 else z; S = B.cz(lod); X.poziom(dok); otoczenie(B, S, dok, lod); szyld(B, S, dok); pionowy(B, S, dok, lod); parter(B, S, dok, lod); kamienica(B, S, dok, lod); dach(B, S, dok, lod)
        if lod < 0: B.zielen[-1], B.zielen[0] = B.zielen[0], z
    B.dodatki['lampy'] = B.lampy; return B
