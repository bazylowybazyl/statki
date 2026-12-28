# -*- coding: utf-8 -*-
"""ODRZUCONE przez użytkownika 2026-12-28 („nie kojarza sie z kasynami”), zostaje do wglądu; gra go nie używa.

KASYNO „WIR” (luksusowe): wstęga galerii zwinięta w sprężynę dookoła pustego środka. U góry zamyka się w pierścień z basenem, na dole jest
okrągła sala gier widoczna z powietrza, a w środku krążą cztery świetlne kolory kart. Pomysł z Palma Nova (`…/kasyna/wir.py`), sześć razy mniejszy.
Podgląd i eksport: `buduj.py kasyno-luksusowe`.
"""
import math
import numpy as np
import czesci as C
from czesci import Z0
from hotel_luksusowy import gladko
from hotel_miejski import donica_na
from siatka import A, PI, jedn, obrot, odsun, owal, z_wys, zaokr

DZ = (130.0, 104.0); CY = 9.0; H = 146.0              # działka, oś wiru (y), wysokość
HW, PB = 8.0, 5.2                                     # wstęga: wysokość (dwa piętra) i pół szerokości
OBR, KAT0, ZS = 3.25, -PI * .62, 17.0                 # obrotów, kąt początku, wysokość początku
ZR = H - 9.5                                          # spód pierścienia
TARASY = ((41.0, 5.6), (36.5, 5.3), (32.0, 5.3))      # promień i wysokość pięter cokołu
RA = 25.5                                             # brzeg sali gier
SR = (0, CY, 0)

prom = lambda t: gladko(t, (0, .2, .52, .8, 1), (30.5, 28.5, 22.0, 25.0, 31.5))
zet = lambda t: ZS + (ZR - HW - .6 - ZS) * np.where(t < .82, t, t - (t - .82) ** 2 / .36) / (1 - .18 ** 2 / .36)


def wstega(n):
    """Oś wstęgi: (kąt, promień, wysokość spodu, wersor na zewnątrz)."""
    t = np.linspace(0, 1, n); a = KAT0 + t * OBR * 2 * PI; return t, a, prom(t), zet(t), np.stack([np.cos(a), np.sin(a), 0 * a], 1)


def pkt(W, p, m, q):
    """Punkty przekroju: p −1…1 w poprzek (1 — na zewnątrz), m metrów dalej, q nad spodem."""
    _, a, r, z, e = W; d = r + PB * p + m; return np.stack([d * e[:, 0], CY + d * e[:, 1], z + q], 1)


def sprezyna(B, lod):
    S = B.cz(lod); W = wstega(40 if lod else 150); g = lambda p, m, q: pkt(W, p, m, q); od, do = dict(od=(0, CY, H / 2)), dict(do=(0, CY, H / 2)); gora = dict(kier=(0, 0, 1)); dol = dict(kier=(0, 0, -1)); n = len(W[0])
    if lod:
        S.plat([g(1, 0, 0), g(1, 0, 1.2)], 'okladzina', **od); S.plat([g(1, 0, 1.2), g(1, 0, 3.7)], 'okno-pokoj', tafle=True, **od); S.plat([g(1, 0, 3.7), g(1, 0, 5.0)], 'okladzina', **od); S.plat([g(1, 0, 5.0), g(1, 0, 7.4)], 'okno-pokoj', tafle=True, **od); S.plat([g(1, 0, 7.4), g(1, 0, 8.8)], 'okladzina', **od)
        S.plat([g(1, 0, 8.4), g(-1, 0, 8.4)], 'drewno', gl=False, **gora); S.plat([g(-1, 0, 0), g(-1, 0, 8.8)], 'dywan-sw', **do); S.plat([g(1, 0, 0), g(-1, 0, 0)], 'okladzina-2', **dol)
    else:
        for z in (.0, 3.95): S.plat([g(1, -.25, z - .10), g(1, 0, z + .12), g(1, .12, z + 1.15)], lambda i, j: 'obrys' if i == 0 and z == 0 else 'okladzina', **od); S.plat([g(1, .12, z + 1.15), g(1, -1.2, z + 1.15)], 'okladzina', gl=False, **gora); S.plat([g(1, -1.2, z + 1.15), g(1, -1.2, z + 3.72)], 'okno-pokoj', tafle=True, **od); S.plat([g(1, -1.2, z + 3.72), g(1, -.25, z + 3.85)], 'okladzina-2', gl=False, **dol)
        S.plat([g(1, -.25, 7.85), g(1, 0, 8.05), g(1, .12, 9.05)], 'okladzina', **od); S.plat([g(1, .12, 9.05), g(1, -.22, 9.05)], 'mosiadz', gl=False, **gora); S.plat([g(1, -.22, 9.05), g(1, -.22, 8.0)], 'okladzina-2', **do); S.plat([g(1, -.22, 8.0), g(-1, .25, 8.0)], 'drewno', gl=False, **gora); S.plat([g(-1, .25, 8.0), g(-1, .25, 9.05)], 'okladzina-2', **od); S.plat([g(-1, .25, 9.05), g(-1, 0, 9.05)], 'mosiadz', gl=False, **gora)
        # strona środka: czerwona wstęga ze złotymi karo, jak w Palma Nova
        S.plat([g(-1, 0, 9.05), g(-1, 0, 7.5)], 'okladzina', **do); S.plat([g(-1, 0, 7.5), g(-1, .22, 7.3), g(-1, .22, 1.3), g(-1, 0, 1.1)], lambda i, j: 'dywan-sw' if i == 1 else 'mosiadz', gl=False, **do); S.plat([g(-1, 0, 1.1), g(-1, 0, 0)], 'okladzina', **do); S.plat([g(-1, 0, 0), g(1, -.25, -.10)], 'okladzina-2', gl=False, **dol)
        L = g(-1, .16, 4.3); T = np.gradient(L, axis=0)
        for j in range(2, n - 2, 2): t = jedn(T[j]); S.grupa(); S.lico([L[j] - t * .85, L[j] + A(0, 0, 2.15), L[j] + t * .85, L[j] - A(0, 0, 2.15)], 'mosiadz-sw', kier=tuple(-W[4][j]))
        for j in range(4, n - 4, 3):                                            # ścianki między lożami
            for z in (1.15, 5.10): a, b = g(1, -1.2, z)[j], g(1, .05, z)[j]; t = jedn(T[j]) * .07; [S.lico([a + t * k, b + t * k, b + t * k + (0, 0, 1.2), a + t * k + (0, 0, 2.5)], 'okladzina', kier=tuple(t * k)) for k in (-1, 1)]
    for q, m in ((-.05, .20), (9.15, .16)): S.rura(g(1, m, q), .15 if not lod else .22, 'linia-ciepla', 3)
    for i, s in ((0, -1), (-1, 1)):                                             # końce wstęgi
        Q = np.array([g(p, 0, q)[i] for p, q in ((-1, 0), (1, 0), (1, 9.0), (-1, 9.0))]); S.lico(Q, 'okladzina', kier=tuple(s * jedn(np.gradient(W[4], axis=0)[i])))


def pierscien(B, lod):
    """Ostatni obrót to poziomy pierścień: dwa piętra lóż, na nim basen dookoła, bar i lądowisko."""
    S = B.cz(lod); n = 28 if lod else 72; r0, r1 = 25.0, 38.0; K = lambda r, z: z_wys(owal(r, r, n, 2, 0, CY), z); od, do = dict(od=(0, CY, ZR), zj=True), dict(do=(0, CY, ZR), zj=True); gora = dict(kier=(0, 0, 1), zj=True, gl=False); z = ZR
    S.plat([K(r0 + 1.2, z), K(r1 - 1.6, z)], 'okladzina-2', kier=(0, 0, -1), zj=True, gl=False); S.plat([K(r1 - 1.6, z), K(r1 - .3, z + .5), K(r1, z + 1.5)], 'okladzina', **od); S.plat([K(r1 - (.0 if lod else 1.2), z + 1.5), K(r1 - (0 if lod else 1.2), z + 4.1)], 'okno-pokoj', tafle=True, **od); S.plat([K(r1 - .2, z + 4.2), K(r1 + .3, z + 4.5), K(r1 + .5, z + 5.8)], 'okladzina', **od); S.plat([K(r1 - .8, z + 5.8), K(r1 - .8, z + 7.9)], 'okno-pokoj', tafle=True, **od); S.plat([K(r1 - .1, z + 7.9), K(r1 + .5, z + 8.3), K(r1 + .6, z + 9.4)], 'okladzina', **od)
    if not lod: S.plat([K(r1, z + 1.5), K(r1 - 1.2, z + 1.5)], 'okladzina', **gora); S.plat([K(r1 - 1.2, z + 4.1), K(r1 - .2, z + 4.2)], 'okladzina-2', kier=(0, 0, -1), zj=True, gl=False); S.plat([K(r1 + .5, z + 5.8), K(r1 - .8, z + 5.8)], 'okladzina', **gora); S.plat([K(r1 - .8, z + 7.9), K(r1 - .1, z + 7.9)], 'okladzina-2', kier=(0, 0, -1), zj=True, gl=False)
    zd = z + 8.6; S.plat([K(r1 + .6, z + 9.4), K(r1 + .1, z + 9.4)], 'mosiadz', **gora); S.plat([K(r1 + .1, z + 9.4), K(r1 + .1, zd)], 'okladzina-2', **do); S.plat([K(r1 + .1, zd), K(34.6, zd)], 'drewno', **gora); S.plat([K(34.6, zd), K(34.6, zd + .4), K(34.1, zd + .4)], 'okladzina', **od); S.plat([K(34.1, zd + .28), K(28.9, zd + .28)], 'woda', **gora); S.plat([K(28.9, zd + .4), K(28.4, zd + .4), K(28.4, zd)], 'okladzina', do=(0, CY, zd), zj=True); S.plat([K(28.4, zd), K(r0 + .3, zd)], 'drewno', **gora)
    S.plat([K(r0 + .3, zd), K(r0 + .3, z + 9.4)], 'okladzina-2', **od); S.plat([K(r0 + .3, z + 9.4), K(r0, z + 9.4)], 'mosiadz', **gora); S.plat([K(r0, z + 9.4), K(r0, z + 7.8)], 'okladzina', **do); S.plat([K(r0, z + 7.8), K(r0, z + 1.2)], 'dywan-sw', **do); S.plat([K(r0, z + 1.2), K(r0 + 1.2, z)], 'okladzina', **do)
    for q, r in ((z + .30, r1 - .35), (z + 9.5, r1 + .62)): L = K(r + .15, q); S.rura(np.vstack([L, L[:1]]), .17 if not lod else .24, 'linia-ciepla', 3)
    t = -PI * .20; xl, yl = 49.0 * math.cos(t), CY + 49.0 * math.sin(t); zl = z + 6.0; C.ladowisko(S, xl, yl, zl, 7.5, lod); a = A(36.0 * math.cos(t), CY + 36.0 * math.sin(t), z + 2.6); S.rura([a, (a + A(xl, yl, zl - 2.4)) / 2 + A(0, 0, -.8), A(xl, yl, zl - 2.4)], (2.2, 1.9, 2.4), 'okladzina', 5 if lod else 10)
    if lod: return
    B.punkt('M_ladowisko_1', (xl, yl, zl + .06), szerokosc=15.0, glebokosc=15.0); S.belka((37.4 * math.cos(t), CY + 37.4 * math.sin(t), zd), (42.6 * math.cos(t), CY + 42.6 * math.sin(t), zl), 2.0, .25, 'okladzina-2')
    for i in range(12): q = 2 * PI * i / 12; S.obrotowa(xl + 7.1 * math.cos(q), yl + 7.1 * math.sin(q), [(.15, zl, 'lampa-cicha'), (.15, zl + .22, 'lampa-cicha'), (0, zl + .32)], 4)
    for i in range(42): q = 2 * PI * i / 42; L = [(r * math.cos(q + s * w), CY + r * math.sin(q + s * w), z + zz) for r, zz, s, w in ((r0 + .12, 4.5, -1, .034), (r0 + .12, 6.9, 0, 0), (r0 + .12, 4.5, 1, .034), (r0 + .12, 2.1, 0, 0))]; S.lico(np.array(L) - (0, 0, 0), 'mosiadz-sw', kier=(-math.cos(q), -math.sin(q), 0)) if False else S.lico([(x - .2 * math.cos(q), y - .2 * math.sin(q), h) for x, y, h in L], 'mosiadz-sw', kier=(-math.cos(q), -math.sin(q), 0))
    for i in range(14):                                                         # leżaki, parasole i bary między basenem a balustradą
        q = 2 * PI * (i + .5) / 14; x, y = 36.2 * math.cos(q), CY + 36.2 * math.sin(q)
        if abs((q - (t % (2 * PI)) + PI) % (2 * PI) - PI) < .25: continue
        S.obrotowa(x, y, [(1.35, zd + 2.3, ('dywan', 'okladzina', 'mosiadz')[i % 3]), (0, zd + 2.8)], 8, gl=False); S.rura([(x, y, zd), (x, y, zd + 2.7)], .05, 'mosiadz', 4)
    for q in (.9, 2.7, 4.3): C.barek(S, 26.9 * math.cos(q), CY + 26.9 * math.sin(q), zd, .8, .8, lod, 'dywan', wyk=2.0)
    B.punkt('M_lampa_ostrz_1', (r1 * math.cos(2.4), CY + r1 * math.sin(2.4), z + 9.6))


def pnie(B, lod):
    """Cztery pnie z windami, skręcone w przeciwną stronę niż wstęga."""
    S = B.cz(lod); n = 9 if lod else 26; t = np.linspace(0, 1, n); z = 14.0 + (ZR + 1.0 - 14.0) * t; r = gladko(t, (0, .5, 1), (34.0, 28.0, 31.5))
    for k in range(4):
        a = KAT0 + .5 + k * PI / 2 - 1.15 * t; P = np.stack([r * np.cos(a), CY + r * np.sin(a), z], 1); S.rura(P, np.interp(t, (0, .1, .9, 1), (2.4, 1.55, 1.55, 2.4)), 'okladzina', 5 if lod else 10); e = np.stack([np.cos(a), np.sin(a), 0 * a], 1); S.rura(P + e * np.interp(t, (0, .1, .9, 1), (2.4, 1.55, 1.55, 2.4))[:, None], .16 if not lod else .24, 'obrys-turkus', 3)


def ksztalt(rodzaj, n):
    """Kolor karciany w kwadracie −1…1: lista obrysów."""
    t = np.linspace(0, 2 * PI, n + 1)[:-1]; serce = np.stack([.062 * 16 * np.sin(t) ** 3 * .92, .062 * (13 * np.cos(t) - 5 * np.cos(2 * t) - 2 * np.cos(3 * t) - np.cos(4 * t)) + .12], 1); nozka = np.array([(-.09, -.35), (-.12, -.62), (-.36, -.98), (.36, -.98), (.12, -.62), (.09, -.35)])
    if rodzaj == 'karo': return [np.stack([.74 * np.sin(t) * np.abs(np.sin(t)) ** 1.15, 1.04 * np.cos(t) * np.abs(np.cos(t)) ** 1.15], 1)]
    if rodzaj == 'kier': return [serce]
    if rodzaj == 'pik': return [serce * (.92, -.90) + (0, .20), nozka]
    return [np.stack([x + .42 * np.sin(t[::2]), y + .42 * np.cos(t[::2])], 1) for x, y in ((-.44, -.12), (.44, -.12), (0, .52))] + [nozka]


def widowisko(B, lod):
    """W pustym środku krążą cztery świetlne kolory kart."""
    Q = B.cz(lod, 'ruch_karty'); zc = 66.0; r = 9.6; k_ = 6.0
    for i, nz in enumerate(('kier', 'pik', 'karo', 'trefl')):
        a = i * PI / 2; e, f = A(math.cos(a), math.sin(a), 0), A(-math.sin(a), math.cos(a), 0); c = A(0, CY, zc + (3.0 if i % 2 else -3.0)) + e * r; m = 'linia-koral' if i % 2 == 0 else 'linia-turkus'
        for P in ksztalt(nz, 12 if lod else 28):
            for skala, rr in ((1.0, .24),) if lod else ((1.0, .22), (.80, .10)):
                o = P.mean(0); L = [c + f * x * k_ + A(0, 0, y * k_) for x, y in (P - o) * skala + o]; Q.rura(np.array(L + L[:1]), rr, m, 3)
    if lod == 0: B.ruch('ruch_karty', 'obrot', (0, CY, zc), (0, 0, 1), 'Cztery świetlne kolory kart krążą w środku wiru.', okres=36, cien=False)


def cokol(B, lod):
    """Trzy tarasy; w środku okrągła sala gier otwarta ku górze: stopnie z lożami, stoły, złota rozeta."""
    S = B.cz(lod); n = 32 if lod else 96; K = lambda r, z: z_wys(owal(r, r, n, 2, 0, CY), z); z = Z0; wej = lambda j, r: abs(r * math.cos(2 * PI * (j + .5) / n)) < 9.5 and math.sin(2 * PI * (j + .5) / n) < 0
    for i, (r, h) in enumerate(TARASY):
        zr = z + h; rw = r - 2.3; S.plat([K(rw, z), K(rw, zr - 2.0)], lambda q, j: ('szyba' if not lod else 'okno') if i == 0 and wej(j, rw) else 'okno', od=(0, CY, 5), zj=True, tafle=True); rn = TARASY[i + 1][0] - 2.4 if i < 2 else RA + 1.0
        if lod: S.plat([K(rw, zr - 2.0), K(r, zr - 1.5), K(r + .2, zr + .5)], lambda q, j: 'okladzina-2' if q == 0 else 'okladzina', od=(0, CY, zr - 1), zj=True); S.plat([K(r + .2, zr + .5), K(rn, zr + .5)], 'drewno', kier=(0, 0, 1), zj=True, gl=False); z = zr + .5; continue
        S.plat([K(rw, zr - 2.0), K(r - .4, zr - 1.8)], 'okladzina-2', kier=(0, 0, -1), zj=True, gl=False); S.plat([K(r - .4, zr - 1.8), K(r - .1, zr - 1.6)], 'obrys', od=(0, CY, 5), zj=True, gl=False); S.plat([K(r - .1, zr - 1.6), K(r + .15, zr - .8), K(r + .2, zr + .85)], 'okladzina', od=(0, CY, 5), zj=True); S.plat([K(r + .19, zr - .78), K(r + .22, zr - .66)], 'mosiadz', od=(0, CY, 5), zj=True, gl=False)
        S.plat([K(r + .2, zr + .85), K(r - .1, zr + .85)], 'mosiadz', kier=(0, 0, 1), zj=True, gl=False); S.plat([K(r - .1, zr + .85), K(r - .1, zr)], 'okladzina-2', do=(0, CY, zr + 3), zj=True); S.plat([K(r - .1, zr), K(rn, zr)], 'drewno', kier=(0, 0, 1), zj=True, gl=False); z = zr
    # sala gier: kaskada stopni w głąb; barwy z Palma Nova — karmin i złoto
    n = 32 if lod else 64; zt = z + (.6 if not lod else .1); S.plat([K(RA + 1.0, z), K(RA + 1.0, zt), K(RA, zt)], 'okladzina', do=(0, CY, zt + 9), zj=True, gl=False); st = 3 if lod else 6; rr = np.linspace(RA, 13.0, st + 1); zz = np.linspace(zt, 2.2, st + 1)
    for k in range(st): S.plat([K(rr[k], zz[k]), K(rr[k], zz[k + 1])], 'wnetrze-cieple', do=(0, CY, zz[k + 1]), zj=True); S.plat([K(rr[k], zz[k + 1]), K(rr[k + 1], zz[k + 1])], 'dywan-gali', kier=(0, 0, 1), zj=True, gl=False); None if lod else S.plat([K(rr[k + 1] + .30, zz[k + 1] + .03), K(rr[k + 1] + .06, zz[k + 1] + .03)], 'obrys', kier=(0, 0, 1), zj=True, gl=False)
    S.lico(K(13.0, 2.2), 'czern', kier=(0, 0, 1)); [S.plat([K(a, 2.23), K(a + .22, 2.23)], 'obrys', kier=(0, 0, 1), zj=True, gl=False) for a in ((11.6,) if lod else (11.6, 7.6, 3.4))]
    if lod: return
    for i in range(16):                                                         # rozeta posadzki
        a = 2 * PI * i / 16; u = np.linspace(0, 1, 6); [S.listwa(np.stack([(3.6 + 8.0 * u) * np.cos(a + s * u * .6), CY + (3.6 + 8.0 * u) * np.sin(a + s * u * .6), 0 * u + 2.2], 1), .14, .022, 'obrys', konce=False) for s in (1, -1)]
    g = np.random.default_rng(11)
    for k in range(1, st, 2):                                                   # stoły do gry i goście na stopniach
        r = (rr[k] + rr[k + 1]) / 2 + .2; ile = int(r * .82); zs = zz[k + 1]
        for i in range(ile):
            a = 2 * PI * i / ile + k; x, y = r * math.cos(a), CY + r * math.sin(a); S.bryla(owal(.95, .62, 9, 2.4, x, y), zs + .35, zs + .82, 'mosiadz-sw', gora=('turkus-sw', 'koral-sw')[(i + k) % 2])
            for q in np.arange(3) * 2 * PI / 3 + g.uniform(0, 2.0): m_ = ('czern-sw', 'biel-sw', 'mosiadz-sw', 'koral-sw')[int(g.integers(0, 4))]; S.obrotowa(x + 1.25 * math.cos(q), y + 1.0 * math.sin(q), [(.22, zs, m_), (.25, zs + 1.2, m_), (.08, zs + 1.4, 'skora-sw'), (.12, zs + 1.6, 'skora-sw'), (0, zs + 1.76)], 4)
    S.bryla(owal(2.6, 2.6, 24, 2, 0, CY), 2.2, 2.9, 'mosiadz-sw', gora='biel-sw', gl=True)
    z1, z2 = Z0 + TARASY[0][1], Z0 + TARASY[0][1] + TARASY[1][1]                 # życie na tarasach
    for i in range(18):
        a = 2 * PI * (i + .5) / 18
        if abs((a - 1.5 * PI + PI) % (2 * PI) - PI) < .34: continue
        x, y = 37.6 * math.cos(a), CY + 37.6 * math.sin(a)
        if i % 3 == 0: q = np.linspace(a - .10, a + .10, 5); donica_na(S, np.vstack([np.stack([38.4 * np.cos(q), CY + 38.4 * np.sin(q)], 1), np.stack([37.0 * np.cos(q[::-1]), CY + 37.0 * np.sin(q[::-1])], 1)]), z1)
        else: S.obrotowa(x, y, [(1.5, z1 + 2.3, ('dywan', 'okladzina', 'turkus')[i % 3]), (0, z1 + 2.85)], 8, gl=False); S.rura([(x, y, z1), (x, y, z1 + 2.75)], .05, 'mosiadz', 4); S.obrotowa(x, y, [(.5, z1 + .75, 'okladzina'), (0, z1 + .75)], 7)
    for i in range(12): a = 2 * PI * i / 12 + .1; q = np.linspace(a - .13, a + .13, 5); donica_na(S, np.vstack([np.stack([33.9 * np.cos(q), CY + 33.9 * np.sin(q)], 1), np.stack([32.6 * np.cos(q[::-1]), CY + 32.6 * np.sin(q[::-1])], 1)]), z2)


def wejscie(B, lod):
    """Od ulicy: szeroki daszek w kształcie wstęgi, schody, dywan i podjazd."""
    S = B.cz(lod); y0 = CY - TARASY[0][0]; m = 7 if lod else 21; x = np.linspace(-15.0, 15.0, m); w = np.cos(x / 15.0 * PI / 2) ** .7; T, F = np.stack([x, np.full(m, y0 + 2.6), 6.0 + 0 * x], 1), np.stack([x * 1.02, y0 - 1.0 - 8.6 * w, 6.2 + 2.1 * w], 1); d = A(0, 0, .45); S.plat([T, (T + F) / 2 + (0, 0, .5), F], 'okladzina', kier=(0, 0, 1)); S.plat([T - d, (T + F) / 2 + (0, 0, .5) - d, F - d], 'okladzina-2', kier=(0, 0, -1)); S.plat([F - d, F], 'mosiadz', kier=(0, -1, 0)); S.rura(F + (0, -.12, -.22), .15, 'linia-koral', 3 if lod else 4)
    for e in (-1, 1): S.rura([(e * 9.4, y0 - 5.6, Z0), (e * 9.0, y0 - 5.8, 7.5)], (.36, .2), 'mosiadz', 4 if lod else 8)
    px, py = 0.0, -39.6; z = Z0 + .015; n = 20 if lod else 44; O, I = owal(27.0, 9.6, n, 2.3, px, py), owal(20.0, 3.6, n, 2.2, px, py); O[:, 1] = np.maximum(O[:, 1], -50.4); S.plat([z_wys(I, z), z_wys(O, z)], 'rama', kier=(0, 0, 1), zj=True, gl=False); J = odsun(I, -.35); S.plat([z_wys(I, Z0), z_wys(I, Z0 + .5), z_wys(J, Z0 + .5)], 'okladzina', od=(px, py, 0), zj=True, gl=False); S.lico(z_wys(J, Z0 + .42), 'woda', kier=(0, 0, 1))
    for xx in (-19.0, 19.0): S.lico([(xx - 2.8, -51.85, z - .001), (xx + 2.8, -51.85, z - .001), (xx + 2.2, -46.8, z - .001), (xx - 2.2, -46.8, z - .001)], 'rama', kier=(0, 0, 1))
    u = np.linspace(0, 1, 9 if lod else 27); a = u * 4.2 * PI; [S.rura(np.stack([px + sx + (1.9 - 1.0 * u) * np.cos(a + f), py + (1.5 - .7 * u) * np.sin(a + f), Z0 + .5 + 6.2 * u], 1), np.interp(u, (0, .5, 1), (.10, .22, .05)), 'mosiadz-sw', 3 if lod else 4) for sx in ((0,) if lod else (0, -11.5, 11.5)) for f in ((0,) if lod else (0, PI))]
    if lod: return
    S.plat([z_wys(odsun(O, -.40), z + .015), z_wys(odsun(O, -.18), z + .015)], 'obrys', kier=(0, 0, 1), zj=True, gl=False); S.lico([(-2.6, y0 - 8.8, Z0 + .03), (2.6, y0 - 8.8, Z0 + .03), (2.6, y0 + 2.4, Z0 + .03), (-2.6, y0 + 2.4, Z0 + .03)], 'dywan-sw', kier=(0, 0, 1)); B.punkt('M_wejscie', (0, y0 - 8.6, Z0), (0, -1, 0))
    for e in (-1, 1): C.krag_swiatla(S, e * 7.0, y0 - 4.6, 4.0, Z0 + .012); [S.obrotowa(e * 3.3, y0 - 1.0 - 2.4 * q, [(.26, Z0, 'mosiadz'), (.05, Z0 + .10, 'mosiadz'), (.05, Z0 + 1.0, 'mosiadz'), (.11, Z0 + 1.05, 'mosiadz'), (0, Z0 + 1.2)], 6) for q in range(4)]
    q = np.linspace(-9.0, 9.0, 9); L = lambda r, zz: np.stack([q, CY - np.sqrt(r * r - q * q), 0 * q + zz], 1); S.plat([L(38.4, Z0 + .1), L(31.0, Z0 + .1)], 'drewno-sw', kier=(0, 0, 1), gl=False); S.plat([L(31.0, Z0 + .1), L(31.0, 3.7)], 'wnetrze-cieple-2', kier=(0, -1, 0)); S.plat([L(38.4, 3.66), L(31.0, 3.66)], 'okladzina-2', kier=(0, 0, -1), gl=False); [S.lico([(xx - 1.1, CY - 35.0, 3.62), (xx + 1.1, CY - 35.0, 3.62), (xx + 1.1, CY - 34.5, 3.62), (xx - 1.1, CY - 34.5, 3.62)], 'lampa', kier=(0, 0, -1)) for xx in (-6, -2, 2, 6)]
    for i in range(10): t = 2 * PI * i / 10; S.obrotowa(px + 16.4 * math.cos(t), py + 2.3 * math.sin(t), [(.12, Z0 + .4, 'lampa-cicha'), (.12, Z0 + .62, 'lampa-cicha'), (0, Z0 + .72)], 4)


def otoczenie(B, lod):
    S = B.cz(lod); C.plac(S, *DZ, lod, 1.1, slupki=13.0, oczko=13.0, pod=lambda x, y: math.hypot(x, y - CY) < 37); z = Z0 + .015
    P = np.array([(-61.0 + 0 * t, 0) for t in range(1)]); t = np.linspace(0, 2 * PI, 14 if lod else 34, endpoint=False); L = np.stack([-53.5 + 7.6 * np.cos(t) + 2.2 * np.sin(t) ** 2, 12.0 + 24.0 * np.sin(t)], 1); L = np.minimum(np.maximum(L, (-62.6, -50)), (-43.6, 50)); S.bryla(L, Z0, Z0 + .5, 'okladzina', gora='woda')      # ogród wodny po lewej
    S.lico([(46.0, -34.0, z), (62.8, -34.0, z), (62.8, 14.0, z), (46.0, 14.0, z)], 'rama', kier=(0, 0, 1)); S.lico([(48.0, -51.85, z - .001), (56.0, -51.85, z - .001), (56.0, -33.9, z - .001), (48.0, -33.9, z - .001)], 'rama', kier=(0, 0, 1))
    S.skrzynka(46.0, 62.6, 24.0, 40.0, Z0, 5.4, 'okladzina', gora='dach'); S.lico([(50.0, 23.95, Z0), (58.6, 23.95, Z0), (58.6, 23.95, 4.4), (50.0, 23.95, 4.4)], 'metal', kier=(0, -1, 0)); S.lico([(50.0, 19.6, Z0 + .03), (58.6, 19.6, Z0 + .03), (58.6, 23.6, Z0 + .03), (50.0, 23.6, Z0 + .03)], 'pasy', kier=(0, 0, 1), uv=True)
    for q in ((-63.4, -62.0, -46.0, -20.0), (-58.0, -36.0, -50.2, -48.8), (62.0, 63.4, -50.0, -37.0), (-40.0, -20.0, 48.9, 50.3), (20.0, 40.0, 48.9, 50.3)): C.donica(S, zaokr(*q, .6, 1 if lod else 2), lod)
    for x, y in ((-34.0, -42.0), (34.0, -42.0), (-42.0, -29.0), (40.5, -28.0), (-50.0, -34.0), (-52.0, 42.0), (-40.0, 42.0), (41.0, 44.0)): C.kula_zieleni(S, x, y, lod, 1.1, 1.3)
    if lod: return
    for k in range(15): y = -33.4 + 3.3 * k; S.lico([(55.6, y - .06, z + .012), (62.4, y - .06, z + .012), (62.4, y + .06, z + .012), (55.6, y + .06, z + .012)], 'okladzina', kier=(0, 0, 1))
    for k in range(0, 14, 2): y = -31.75 + 3.3 * k; S.skrzynka(62.2, 62.6, y - .2, y + .2, Z0, 1.5, 'okladzina'); S.lico([(62.18, y - .13, 1.05), (62.18, y + .13, 1.05), (62.18, y + .13, 1.35), (62.18, y - .13, 1.35)], 'linia-turkus', kier=(-1, 0, 0))
    for x, y in ((49, 28), (54, 28), (59, 28), (49, 35), (54, 35)): S.skrzynka(x - 1.6, x + 1.6, y - 1.6, y + 1.6, 5.4, 6.8, 'metal'); S.obrotowa(x, y, [(1.1, 6.82, 'rama'), (0, 6.82)], 10)
    B.punkt('M_wjazd_1', (54.3, 21.0, Z0), (0, -1, 0), szerokosc=8.0, wysokosc=4.3)
    for i in range(12): q = 2 * PI * i / 12; S.obrotowa(-52.6 + 5.0 * math.cos(q), 12.0 + 19.0 * math.sin(q), [(.12, Z0 + .45, 'lampa-cicha'), (.12, Z0 + .67, 'lampa-cicha'), (0, Z0 + .77)], 4)
    for x, y, k in ((-62.4, -49.4, 45), (-31.0, -37.6, 60), (31.0, -37.6, 120), (45.0, -46.0, 180), (-62.4, 44.0, -30), (-28.0, 50.0, -90), (28.0, 50.0, -90), (44.4, 2.0, 0), (62.6, -36.0, 180)): C.lampa(B, S, x, y, lod, 6.0, k, 1.4, 7.0)
    for x in (-29.0, 29.0): C.totem(B, S, x, -49.4, 9.0, 0, lod, 'linia-koral')
    for i, (x, y) in enumerate(((-56, -44), (-46, -44), (-60, 46), (60, 46), (44, -40), (-44, 48))): B.punkt('M_drzewo_%d' % (i + 1), (x, y, Z0))


def zbuduj():
    B = C.Budowla('29', 'kasyno-wir', 'Kasyno „Wir”', DZ, 160.0, (44000, 6200))
    for lod in (0, 1): otoczenie(B, lod); cokol(B, lod); wejscie(B, lod); pnie(B, lod); sprezyna(B, lod); pierscien(B, lod); widowisko(B, lod)
    B.dodatki['miejsca'] = dict(goscie=3000); return B
