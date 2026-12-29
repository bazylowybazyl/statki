# -*- coding: utf-8 -*-
"""ODRZUCONE przez użytkownika 2026-12-28 („nie kojarza sie z kasynami”), zostaje do wglądu; gra go nie używa.

KASYNO „WACHLARZ” (miejskie): siedem liści rozłożonych jak karty w dłoni, na każdym kolor karciany, pod nimi trzy piętra jak żetony.
W fontannie na podjeździe kręci się kostka do gry. Pomysł z Palma Nova (`tor21/koncepcje/rozrywka-budynki/kasyna`), skala zwykłego miasta.
Podgląd i eksport: `buduj.py kasyno-miejskie`.
"""
import math
import numpy as np
import czesci as C
from czesci import Z0
from hotel_miejski import donica_na
from siatka import A, PI, jedn, obrot, odsun, owal, z_wys, zaokr

DZ = (104.0, 104.0); H = 118.0; CY = 14.0             # działka, wysokość, oś wachlarza (y)
ZH = 19.0                                             # wysokość trzpienia, z którego wychodzą liście
HP = 3.9
PIETRA = ((46.0, 33.0, 6.4), (38.0, 26.5, 5.8), (28.0, 19.0, 5.6))      # żetony: półosie i wysokość
SR = (0, CY, 0)


# ------------------------------------------------------------------------------------------------ liście

def lisc(k):
    """Liść k (−3…3): funkcje wysokości → (lewy brzeg, prawy brzeg, y osi, grubość) oraz kształt na końcu."""
    TW, WW = (0, .15, .32, .5, .7, .86, 1), (3.4, 8.8, 11.4, 9.8, 7.4, 4.8, .5); L = (H - ZH) - 5.2 * abs(k) ** 1.45; v = np.linspace(0, 1, 90); th = np.radians(k * 8.4) + np.radians(k * 4.2) * v ** 1.6; d = 5.0 + (L - 5) * v; s = v * v * (3 - 2 * v) * 0 + v; w = np.interp(s, TW, WW); w = np.convolve(np.pad(w, 6, 'edge'), np.ones(13) / 13, 'valid'); w[-1] = .3
    cx, cz = d * np.sin(th), ZH + d * np.cos(th); yo = 1.9 * abs(k) - 4.8 * v ** 2.2 - 1.0; gr = np.interp(v, (0, .3, .75, 1), (5.2, 5.0, 2.8, .5)); brz = [(cx + e * w / 2 * np.cos(th), np.maximum.accumulate(cz - e * w / 2 * np.sin(th))) for e in (-1, 1)]
    zt = min(brz[0][1][-1], brz[1][1][-1]) - .02; f = lambda z: (float(np.interp(z, brz[0][1], brz[0][0])), float(np.interp(z, brz[1][1], brz[1][0])), CY + float(np.interp(z, cz, yo)), float(np.interp(z, cz, gr))); return f, max(brz[0][1][0], brz[1][1][0]) + .05, zt, (cx, cz, th, v)


def plaster(f, z, u, strona, d=0.0):
    """Przekrój liścia na wysokości z: punkty dla u −1…1, od strony −1 (ulica) albo +1 (tył), d metrów przed ścianą."""
    a, b, y, g = f(z); return np.stack([a + (b - a) * (u + 1) / 2, y + strona * (g / 2 * (.30 + .70 * (1 - u * u) ** .7) + d), np.full(len(u), z)], 1)


def karta(S, rodzaj, c, kat, r, strona, lod):
    """Kolor karciany na czubku liścia: wypukły znak, nocą obrysowany światłem."""
    t = np.linspace(0, 2 * PI, 9 if lod else 25 if rodzaj in ('kier', 'pik') else 17)[:-1]
    if rodzaj == 'karo': P = np.array([(.74 * math.sin(q) * abs(math.sin(q)) ** 1.15, 1.04 * math.cos(q) * abs(math.cos(q)) ** 1.15) for q in t])
    elif rodzaj == 'kier': P = np.stack([.062 * 16 * np.sin(t) ** 3 * .92, .062 * (13 * np.cos(t) - 5 * np.cos(2 * t) - 2 * np.cos(3 * t) - np.cos(4 * t)) + .12], 1)
    elif rodzaj == 'pik':
        q = np.stack([.062 * 16 * np.sin(t) ** 3 * .84, -.056 * (13 * np.cos(t) - 5 * np.cos(2 * t) - 2 * np.cos(3 * t) - np.cos(4 * t)) + .12], 1); P = q
    else: P = None
    czerw = rodzaj in ('karo', 'kier'); m, sw = ('dywan-sw', 'linia-koral') if czerw else ('czern', 'linia-turkus'); M = obrot((0, 1, 0), math.degrees(kat)); w3 = lambda Q, d: np.stack([Q[:, 0] * r, np.full(len(Q), strona * d), Q[:, 1] * r], 1) @ M.T + c

    def znak(Q):
        F, T = w3(Q, .30), w3(Q, -.35); S.grupa(); S.lico(F, m, kier=(0, strona, 0))
        if not lod: S.plat([T, F], m, od=tuple(c), zj=True, gl=False)
        if not lod: K = w3(np.vstack([Q, Q[:1]]) * 1.0, .34); S.rura(K, .13, sw, 3)
    if rodzaj == 'trefl':
        for x, y in ((-.44, -.12), (.44, -.12), (0, .52)): znak(np.stack([x + .42 * np.sin(t), y + .42 * np.cos(t)], 1))
    else: znak(P)
    if rodzaj in ('pik', 'trefl'): znak(np.array([(-.09, .05), (.09, .05), (.12, -.62), (.36, -.98), (-.36, -.98), (-.12, -.62)])[::-1])


KOLORY = ('trefl', 'karo', 'pik', 'kier', 'trefl', 'karo', 'pik')


def wachlarz(B, lod):
    S = B.cz(lod); m = 3 if lod else 6; u = np.linspace(-1, 1, m)
    for k in (-3, -2, -1, 0, 1, 2, 3):
        f, z0, z1, (cx, cz, th, v) = lisc(k); od = (float(cx[40]), CY + 2, float(cz[40])); ile = int((z1 - z0) * .60 / HP); zs = z0 + 5.0 + HP * np.arange(ile + 1); zk = np.concatenate([np.linspace(z0, zs[0], 2 if lod else 3), zs[1:], np.linspace(zs[-1], z1, 4 if lod else 9)[1:]])
        for e in (-1, 1):
            kier = (0, e, 0); S.plat([plaster(f, z, u, e) for z in zk[:2 if lod else 3]], 'okladzina', kier=kier); gora = [z for z in zk if z >= zs[-1] - 1e-6]; S.plat([plaster(f, z, u, e) for z in gora], 'okladzina', kier=kier)
            for i in range(ile):
                z = zs[i]; a, b = plaster(f, z, u, e, .7), plaster(f, z + 1.15, u, e, .7)
                if lod: S.plat([a, b, plaster(f, z + 1.15, u, e)], 'okladzina', od=od, gl=False); S.plat([plaster(f, z + 1.15, u, e), plaster(f, z + HP, u, e)], 'okno-pokoj', kier=kier, tafle=True); S.plat([plaster(f, z + HP, u, e), plaster(f, z + HP, u, e, .7)], 'okladzina-2', kier=(0, 0, -1), gl=False); continue
                S.plat([plaster(f, z - .15, u, e, .52), a, b], 'okladzina', kier=kier); S.plat([b, plaster(f, z + 1.15, u, e)], 'mosiadz' if i % 3 == 0 else 'okladzina', kier=(0, 0, 1), gl=False); S.plat([plaster(f, z + 1.15, u, e), plaster(f, z + HP - .15, u, e)], 'okno-pokoj', kier=kier, tafle=True); S.plat([plaster(f, z + HP - .15, u, e), plaster(f, z + HP - .15, u, e, .52)], 'okladzina-2', kier=(0, 0, -1), gl=False)
        # złote kanty z linią światła: rysują liść z każdej strony
        zb = zk[::4] if lod else zk; zb = np.unique(np.append(zb, z1))
        for j, e in ((0, -1), (-1, 1)):
            L = np.array([plaster(f, z, u, -1)[j] for z in zb]); T = np.array([plaster(f, z, u, 1)[j] for z in zb]); S.plat([L, T], 'mosiadz', kier=(e, 0, 0)); S.rura((L + T) / 2 + (e * .12, 0, 0), .17 if not lod else .24, 'linia-ciepla', 3 if lod else 4)
        a = np.searchsorted(v, .815); c = A(cx[a], 0, cz[a]); r = 2.55 - .12 * abs(k)
        for e in (-1, 1): y = plaster(f, float(cz[a]), np.array([0.0]), e)[0, 1]; karta(S, KOLORY[k + 3], c + (0, y, 0), th[a], r, e, lod)
        if k == 0 and not lod: B.punkt('M_lampa_ostrz_1', (float(cx[-1]), f(z1)[2], z1))


def trzpien(B, lod):
    """Złoty trzpień wachlarza na dachu: szkło w środku, dookoła obracające się koło z lampkami."""
    S = B.cz(lod); n = 12 if lod else 28; S.obrotowa(0, CY, [(9.4, ZH - 1.2, 'okladzina'), (9.8, ZH - .3, 'mosiadz'), (9.4, ZH + .1, 'okladzina'), (6.6, ZH + .1)], n); K = owal(6.6, 6.6, n, 2, 0, CY); S.plat([z_wys(K, ZH + .1), z_wys(K, ZH + 3.6)], 'okno', od=(0, CY, ZH), zj=True, tafle=True); S.obrotowa(0, CY, [(6.6, ZH + 3.6, 'okladzina'), (7.6, ZH + 3.9, 'mosiadz'), (7.2, ZH + 4.5, 'okladzina'), (5.0, ZH + 6.2, 'okladzina'), (0, ZH + 6.8)], n)
    Q = B.cz(lod, 'ruch_kolo'); m = 24
    for i in range(m):
        t0, t1 = 2 * PI * i / m, 2 * PI * (i + 1) / m; q = lambda r, t: (r * math.cos(t), CY + r * math.sin(t)); mt = 'turkus' if i == 0 else 'dywan' if i % 2 else 'czern'
        Q.lico([(*q(10.4, t0), ZH + .35), (*q(10.4, t1), ZH + .35), (*q(13.6, t1), ZH - .25), (*q(13.6, t0), ZH - .25)], mt, kier=(0, 0, 1))
        if not lod: Q.lico([(*q(10.3, t0 - .012), ZH + .42), (*q(10.3, t0 + .012), ZH + .42), (*q(13.7, t0 + .010), ZH - .18), (*q(13.7, t0 - .010), ZH - .18)], 'mosiadz', kier=(0, 0, 1)); Q.obrotowa(*q(14.2, t0), [(.17, ZH - .1, 'lampa-cicha'), (.17, ZH + .14, 'lampa-cicha'), (0, ZH + .24)], 4)
    for a, b, za, zb in ((13.6, 14.7, ZH - .25, ZH - .1), (9.9, 10.4, ZH + .4, ZH + .35)): K, L = owal(a, a, n * 2, 2, 0, CY), owal(b, b, n * 2, 2, 0, CY); Q.plat([z_wys(K, za), z_wys(L, zb)], 'mosiadz', kier=(0, 0, 1), zj=True, gl=False)
    L = owal(14.7, 14.7, n * 2, 2, 0, CY); Q.plat([z_wys(L, ZH - .9), z_wys(L, ZH - .1)], 'okladzina', od=(0, CY, ZH), zj=True)
    if lod == 0: B.ruch('ruch_kolo', 'obrot', (0, CY, ZH), (0, 0, 1), 'Koło ruletki dookoła trzpienia obraca się powoli.', okres=48, cien=False)


# ------------------------------------------------------------------------------------------------ żetony

def zetony(B, lod):
    """Trzy piętra jak żetony: na białym brzegu czerwone wstawki i złote linie, pod nim szkło; na dachach tarasy."""
    S = B.cz(lod); z = Z0; n = 32 if lod else 96
    for i, (a, b, h) in enumerate(PIETRA):
        O = owal(a, b, n, 2.5, 0, CY); W = odsun(O, -2.6); zr = z + h; wej = lambda j: i == 0 and abs(W[j][0]) < 11.5 and abs(W[(j + 1) % n][0]) < 11.5 and W[j][1] < CY
        S.plat([z_wys(W, z), z_wys(W, zr - 2.6)], lambda q, j: ('szyba' if not lod else 'okno') if wej(j) else 'okno', od=SR, zj=True, tafle=True); wst = lambda q, j: 'dywan' if (j % 8 in (0, 1) if lod else j % 12 in (0, 1, 2)) and 1 <= q <= 2 else 'okladzina'
        if lod: S.plat([z_wys(W, zr - 2.6), z_wys(O, zr - 2.0), z_wys(O, zr - .1), z_wys(odsun(O, -.6), zr + .5)], lambda q, j: 'okladzina-2' if q == 0 else 'dywan' if q == 1 and j % 8 in (0, 1) else 'okladzina', od=(0, CY, zr - 1), zj=True, gl=False)
        else:
            S.plat([z_wys(W, zr - 2.6), z_wys(odsun(O, -.35), zr - 2.35)], 'okladzina-2', kier=(0, 0, -1), zj=True); S.plat([z_wys(odsun(O, -.35), zr - 2.35), z_wys(odsun(O, -.1), zr - 2.15)], 'obrys', od=SR, zj=True, gl=False); S.plat([z_wys(odsun(O, -.1), zr - 2.15), z_wys(odsun(O, .15), zr - 1.75), z_wys(odsun(O, .25), zr - .9), z_wys(odsun(O, .15), zr - .1), z_wys(odsun(O, -.1), zr + .3)], wst, od=(0, CY, zr - 1), zj=True)
            for za in (zr - 1.70, zr - .22): S.plat([z_wys(odsun(O, .24), za), z_wys(odsun(O, .26), za + .12)], 'mosiadz', od=SR, zj=True, gl=False)
            S.plat([z_wys(odsun(O, -.1), zr + .3), z_wys(odsun(O, -.5), zr + .3)], 'mosiadz', kier=(0, 0, 1), zj=True, gl=False); S.plat([z_wys(odsun(O, -.5), zr + .3), z_wys(odsun(O, -.5), zr - .45)], 'okladzina-2', do=(0, CY, zr + 9), zj=True)
        zd = zr - .45 if not lod else zr + .5; e0, e1 = (-.5, -3.5) if not lod else (-.6, -3.5); plamka = lambda q, j: 'dywan' if (j % 8 in (0, 1) if lod else j % 12 in (0, 1, 2)) else 'okladzina'     # wierzch żetonu: te same wstawki co na brzegu
        S.plat([z_wys(odsun(O, e0), zd), z_wys(odsun(O, e1), zd)], plamka, kier=(0, 0, 1), zj=True, gl=False); S.lico(z_wys(odsun(O, e1), zd), 'drewno' if i < 2 else 'dach', kier=(0, 0, 1)); z = zr - (.45 if not lod else 0)
        if not lod: S.plat([z_wys(odsun(O, e1 - .02), zd + .02), z_wys(odsun(O, e1 - .26), zd + .02)], 'mosiadz', kier=(0, 0, 1), zj=True, gl=False)
    if lod: return
    z1 = Z0 + PIETRA[0][2] - .45; z2 = z1 + PIETRA[1][2] - .45                    # tarasy: basen i bary na pierwszym, ogród na drugim
    for s in (-1, 1):
        C.barek(S, s * 41.4, CY - 9.0, z1, 1.9, 2.8, lod, 'dywan')
        for x, y in ((41.6, 2.0), (40.6, 9.5), (36.0, 19.5), (29.5, 24.0)): S.obrotowa(s * x, CY + y - 1, [(1.6, z1 + 2.4, ('turkus', 'okladzina', 'mosiadz')[int(x) % 3]), (0, z1 + 2.95)], 8, gl=False); S.rura([(s * x, CY + y - 1, z1), (s * x, CY + y - 1, z1 + 2.85)], .05, 'mosiadz', 4); [S.skrzynka(s * x + c - .35, s * x + c + .35, CY + y - 2.4, CY + y - .6, z1, z1 + .4, 'okladzina') for c in (-.85, .85)]
        t = np.linspace(.12, .80, 9) if s > 0 else PI - np.linspace(.12, .80, 9)
        for za, a, b in ((z2, 33.0, 22.4),):                                    # łukowe żywopłoty drugiego piętra
            for t0, t1 in ((.20, .62), (.80, 1.25), (-.75, -.20)): q = np.linspace(t0, t1, 7); q = q if s > 0 else PI - q[::1]; I, O_ = np.stack([a * np.cos(q), CY + b * np.sin(q)], 1), np.stack([(a + 1.3) * np.cos(q), CY + (b + 1.3) * np.sin(q)], 1); donica_na(S, np.vstack([O_, I[::-1]]) if s > 0 else np.vstack([I, O_[::-1]]) if False else np.vstack([O_[::-1], I]), za)
    for x, y in ((-24, 21.5), (0, 24.5), (24, 21.5)): C.kula_zieleni(S, x, CY + y, lod, .9, 1.1, z=z2)


# ------------------------------------------------------------------------------------------------ wejście, podjazd, plac

def kostka(S, c, a, lod, M):
    """Kostka do gry ze ściętymi krawędziami; oczka po 1–6."""
    f = .80; F = {(0, 0, 1): 1, (0, 0, -1): 6, (1, 0, 0): 2, (-1, 0, 0): 5, (0, 1, 0): 3, (0, -1, 0): 4}; OCZKA = {1: [(0, 0)], 2: [(-.45, -.45), (.45, .45)], 3: [(-.5, -.5), (0, 0), (.5, .5)], 4: [(-.45, -.45), (.45, .45), (-.45, .45), (.45, -.45)], 5: [(-.5, -.5), (.5, .5), (-.5, .5), (.5, -.5), (0, 0)], 6: [(-.45, y) for y in (-.52, 0, .52)] + [(.45, y) for y in (-.52, 0, .52)]}
    w = lambda P: (np.asarray(P, float) * a) @ M.T + c; S.grupa(); oś = {}
    for n in F:
        n_ = A(*n); u = A(n_[1], n_[2], n_[0]); v = np.cross(n_, u); oś[n] = (n_, u, v); S.lico(w([n_ + u * x + v * y for x, y in ((-f, -f), (f, -f), (f, f), (-f, f))]), 'biel-sw', kier=tuple(n_ @ M.T))
        for x, y in OCZKA[F[n]]: q = np.arange(5 if lod else 9) * 2 * PI / (5 if lod else 9); S.lico(w([n_ * 1.012 + u * (x + .155 * math.cos(g)) + v * (y + .155 * math.sin(g)) for g in q]), 'dywan-sw' if F[n] in (1, 4) else 'czern', kier=tuple(n_ @ M.T))
    for sx in (-1, 1):                                                          # ścięte krawędzie i naroża
        for sy in (-1, 1):
            for K in (lambda t: (sx, sy * f, t), ), : pass
            for ax in range(3):
                i, j = (ax + 1) % 3, (ax + 2) % 3; P = []
                for (p, q), t in (((1, f), -f), ((1, f), f), ((f, 1), f), ((f, 1), -f)): X = [0, 0, 0]; X[i], X[j], X[ax] = sx * p, sy * q, t; P.append(X)
                n_ = np.zeros(3); n_[i], n_[j] = sx, sy; S.lico(w(P), 'mosiadz-sw', kier=tuple(n_ @ M.T))
            for sz in (-1, 1): S.lico(w([(sx, sy * f, sz * f), (sx * f, sy, sz * f), (sx * f, sy * f, sz)]), 'mosiadz-sw', kier=tuple(A(sx, sy, sz) @ M.T))


def wejscie(B, lod):
    """Portal: łuk ze złotym rantem i ekranem, w głębi hol z żyrandolem i stołami; schody, dywan, podjazd z fontanną."""
    S = B.cz(lod); y0 = CY - PIETRA[0][1] - 1.2; m = 9 if lod else 25; u = np.linspace(0, PI, m); lk = lambda a, b, y, dz=0.0: np.stack([a * np.cos(u), np.full(m, float(y)), Z0 + dz + b * np.sin(u) ** .8], 1); K = [lk(10.0, 10.4, y0 + 3.4), lk(10.0, 10.4, y0 - .9), lk(10.6, 11.1, y0 - 1.6), lk(12.2, 12.8, y0 - 1.6), lk(12.9, 13.6, y0 - .9), lk(12.9, 13.6, y0 + 7.0)]
    S.plat(K[:2], 'wnetrze-cieple', do=(0, y0, 3)); S.plat(K[1:5], lambda i, j: ('mosiadz', 'okladzina', 'mosiadz')[i], kier=(0, -1, 0)); S.plat(K[4:], 'okladzina', od=(0, y0 + 3, 2)); S.rura(lk(11.4, 11.95, y0 - 1.72), .20, 'linia-koral', 3 if lod else 4)
    # pole łuku: u góry ekran, na dole szkło z drzwiami
    E = np.array([(x, y0 + 1.4) for x in (np.linspace(-7.4, 7.4, 2 if lod else 5))]); C.ekran_luk(S, E, Z0 + 5.4, Z0 + 9.0, (0, -1, 0), 'ekran-plakat' if False else 'ekran', not lod, .5)
    if not lod:
        S.lico(lk(10.0, 10.4, y0 + 3.4), 'wnetrze-cieple-2', kier=(0, -1, 0)); [S.lico([(x - 1.35, y0 + 3.3, Z0 + .75), (x + 1.35, y0 + 3.3, Z0 + .75), (x + 1.35, y0 + 3.3, Z0 + 4.2), (x - 1.35, y0 + 3.3, Z0 + 4.2)], 'drzwi', kier=(0, -1, 0), uv=True) for x in (-6.0, -3.0, 0, 3.0, 6.0)]
        for i in range(22): q = 2.4 * i; r = .3 + .15 * i; S.obrotowa(r * math.cos(q), y0 + .2 + .30 * r * math.sin(q), [(0, 9.5 - .05 * i, 'lampa-cicha'), (.12, 9.65 - .05 * i, 'lampa-cicha'), (0, 9.8 - .05 * i)], 4, gl=False)
    else: S.lico(lk(10.0, 10.4, y0 + 3.4), 'wnetrze-cieple-2', kier=(0, -1, 0))
    for i in range(1 if lod else 5): d = 5.0 - i; z = Z0 + .13 * (i + 1); P = owal(13.6 - .5 * i, 6.4 - .8 * i, 16 if lod else 34, 2.4, 0, y0 + 1.2); P[:, 1] = np.minimum(P[:, 1], y0 + 3.3); S.bryla(P, z - .13, z, 'okladzina-2', gora='okladzina')
    S.lico([(-2.6, y0 - 13.6, Z0 + .03), (2.6, y0 - 13.6, Z0 + .03), (2.6, y0 - 4.9, Z0 + .03), (-2.6, y0 - 4.9, Z0 + .03)], 'dywan-sw', kier=(0, 0, 1))
    if not lod:
        for i in range(5): S.lico([(-2.6, y0 - 5.2 + .8 * i, Z0 + .13 * (i + 1) + .02), (2.6, y0 - 5.2 + .8 * i, Z0 + .13 * (i + 1) + .02), (2.6, y0 - 4.4 + .8 * i, Z0 + .13 * (i + 1) + .02), (-2.6, y0 - 4.4 + .8 * i, Z0 + .13 * (i + 1) + .02)], 'dywan-sw', kier=(0, 0, 1))
        S.lico([(-2.6, y0 - 1.2, Z0 + .67), (2.6, y0 - 1.2, Z0 + .67), (2.6, y0 + 3.2, Z0 + .67), (-2.6, y0 + 3.2, Z0 + .67)], 'dywan-sw', kier=(0, 0, 1))
        for e in (-1, 1): [S.obrotowa(e * 3.3, y0 - 5.6 - 2.5 * q, [(.26, Z0, 'mosiadz'), (.05, Z0 + .10, 'mosiadz'), (.05, Z0 + 1.0, 'mosiadz'), (.11, Z0 + 1.05, 'mosiadz'), (0, Z0 + 1.2)], 6) for q in range(4)]
        B.punkt('M_wejscie', (0, y0 - 13.0, Z0), (0, -1, 0))
    px, py = 0.0, -37.6; n = 22 if lod else 48; O, I = owal(19.0, 11.4, n, 2.2, px, py), owal(10.6, 4.9, n, 2.1, px, py); O[:, 1] = np.maximum(O[:, 1], -50.4); z = Z0 + .015; S.plat([z_wys(I, z), z_wys(O, z)], 'rama', kier=(0, 0, 1), zj=True, gl=False); J = odsun(I, -.35); S.plat([z_wys(I, Z0), z_wys(I, Z0 + .5), z_wys(J, Z0 + .5)], 'okladzina', od=(px, py, 0), zj=True, gl=False); S.lico(z_wys(J, Z0 + .42), 'woda', kier=(0, 0, 1))
    for x in (-13.2, 13.2): S.lico([(x - 2.8, -51.85, z - .001), (x + 2.8, -51.85, z - .001), (x + 2.2, -45.8, z - .001), (x - 2.2, -45.8, z - .001)], 'rama', kier=(0, 0, 1))
    S.obrotowa(px, py, [(2.2, Z0 + .3, 'okladzina'), (1.7, Z0 + 1.0, 'okladzina'), (.5, Z0 + 1.8, 'mosiadz'), (.3, Z0 + 2.2)], 8 if lod else 16)
    Q = B.cz(lod, 'ruch_kostka'); M = obrot((1, 0, 0), math.degrees(math.atan(1 / math.sqrt(2)))) @ obrot((0, 1, 0), 45.0); a = 2.35; kostka(Q, A(px, py, Z0 + 2.1 + a * 1.62), a, lod, M)
    if lod: return
    B.ruch('ruch_kostka', 'obrot', (px, py, Z0 + 2.0), (0, 0, 1), 'Wielka kostka do gry w fontannie obraca się na narożniku.', okres=20, cien=False); S.plat([z_wys(odsun(O, -.40), z + .015), z_wys(odsun(O, -.18), z + .015)], 'obrys', kier=(0, 0, 1), zj=True, gl=False)
    for i in range(10): q = 2 * PI * i / 10; S.obrotowa(px + 7.6 * math.cos(q), py + 3.0 * math.sin(q), [(.12, Z0 + .4, 'lampa-cicha'), (.12, Z0 + .62, 'lampa-cicha'), (0, Z0 + .72)], 4)


def otoczenie(B, lod):
    S = B.cz(lod); C.plac(S, *DZ, lod, 1.1, slupki=13.0, oczko=13.0, pod=lambda x, y: abs(x / 42) ** 2.5 + abs((y - CY) / 29) ** 2.5 < 1)
    for q in ((-50.4, -48.9, -46.0, -20.0), (48.9, 50.4, -46.0, -20.0), (24.0, 44.0, -50.2, -48.8), (-44.0, -24.0, -50.2, -48.8)): C.donica(S, zaokr(*q, .6, 1 if lod else 2), lod)
    for x, y in ((25.0, -41.0), (-25.0, -41.0), (30.0, -28.0), (-30.0, -28.0), (17.5, -24.2), (-17.5, -24.2), (41.0, -33.0), (-41.0, -33.0)): C.kula_zieleni(S, x, y, lod, 1.1, 1.3)
    for s in (-1, 1):                                                           # wyspy z żetonami: stos kolorowych krążków jako siedziska
        for i, (x, y, k) in enumerate(((36.0, -40.0, 3), (39.4, -42.4, 5), (33.2, -44.0, 2))):
            for q in range(k if not lod else 1): S.obrotowa(s * x, y, [(1.5, Z0 + (.34 * q if not lod else 0), ('dywan', 'turkus', 'okladzina', 'mosiadz', 'czern')[(q + i) % 5]), (1.5, Z0 + (.34 * q + .30 if not lod else .34 * k), 'okladzina'), (0, Z0 + (.34 * q + .30 if not lod else .34 * k), 'okladzina')], 8 if lod else 14, gl=False)
    xl, yl = 40.6, 42.4; C.ladowisko(S, xl, yl, 7.4, 8.0, lod); S.obrotowa(xl, yl, [(3.2, Z0, 'okladzina'), (2.4, 6.0, 'okladzina')], 7 if lod else 16)
    S.skrzynka(-20.0, 8.0, 44.6, 50.4, Z0, 5.0, 'okladzina', gora='dach'); S.lico([(-20.05, 45.6, Z0), (-20.05, 49.8, Z0), (-20.05, 49.8, 4.2), (-20.05, 45.6, 4.2)], 'metal', kier=(-1, 0, 0)); S.lico([(-23.0, 45.4, Z0 + .03), (-20.2, 45.4, Z0 + .03), (-20.2, 50.0, Z0 + .03), (-23.0, 50.0, Z0 + .03)], 'pasy', kier=(0, 0, 1), uv=True)
    if lod: return
    B.punkt('M_ladowisko_1', (xl, yl, 7.46), szerokosc=16.0, glebokosc=16.0); B.punkt('M_wjazd_1', (-22.5, 47.7, Z0), (-1, 0, 0), szerokosc=4.6, wysokosc=4.1); S.belka((xl - 6.4, yl - 5.0, 7.1), (xl - 12.0, yl - 12.6, Z0 + PIETRA[0][2] - .3), 2.0, .25, 'okladzina-2')
    for i in range(12): q = 2 * PI * i / 12; S.obrotowa(xl + 7.6 * math.cos(q), yl + 7.6 * math.sin(q), [(.15, 7.4, 'lampa-cicha'), (.15, 7.62, 'lampa-cicha'), (0, 7.72)], 4)
    for x in (-15.0, -11, -7, 4): S.skrzynka(x - 1.4, x + 1.4, 46.0, 49.2, 5.0, 6.4, 'metal'); S.obrotowa(x, 47.6, [(1.1, 6.42, 'rama'), (0, 6.42)], 10)
    for x, y, k in ((-49.6, -48.6, 45), (49.6, -48.6, 135), (-22.6, -33.0, 0), (22.6, -33.0, 180), (-49.6, -10, 0), (49.6, -10, 180), (-49.6, 34, 0), (49.6, 26, 180), (-34, 49.6, -90)): C.lampa(B, S, x, y, lod, 6.0, k, 1.4, 7.0)
    for x in (-21.4, 21.4): C.totem(B, S, x, -49.4, 9.0, 0, lod, 'linia-koral')
    for i, (x, y) in enumerate(((-46, -34), (46, -34), (-32, -47), (32, -47), (-46, 44), (24, 47))): B.punkt('M_drzewo_%d' % (i + 1), (x, y, Z0))


def zbuduj():
    B = C.Budowla('25', 'kasyno-wachlarz', 'Kasyno „Wachlarz”', DZ, 130.0, (34500, 6000))
    for lod in (0, 1): otoczenie(B, lod); zetony(B, lod); trzpien(B, lod); wachlarz(B, lod); wejscie(B, lod)
    B.dodatki['miejsca'] = dict(goscie=1500); return B
