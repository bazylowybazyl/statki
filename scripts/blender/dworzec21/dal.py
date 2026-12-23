# DALEKI PLAN (od ok. 7 km od oka): sylwetka, plamy barw i świecące linie, kilkaset trójkątów na pole. Barwy są średnią pełnego modelu.
import numpy as np
import hala as H_
import koniec
import molo as MO
import sciana as S
import taras as TA
import wieza as WI
from siatka import A, PI, Bufor
from barwy import *
from wymiary import AR, FILARY, L, OSIE, PER, W

P2 = L / 2


def pas(b, x0, x1, g0, z0, g1, z1, m, dziel=1): b.profil([(g0, z0), (g1, z1)], x0, x1, m, zamkniety=False, dziel=dziel)


def luk(b, cx, w, z0, zs, h, g, m, n=6):
    t = np.linspace(0, PI, n + 1)[::-1]; P = [(cx - w, g, z0), (cx + w, g, z0)] + [(cx - w * np.cos(k), g, zs + h * np.sin(k)) for k in t]; b.wielokat(np.array(P), m)


def sciana(odmiana='ekran', x0=-P2, x1=P2, dziel=1, tory=True):
    b = Bufor(); p = lambda *a: pas(b, x0, x1, *a, dziel=dziel); os_ = [c for c in OSIE if x0 < c < x1]; fil = [x for x in FILARY if x0 - 1 < x < x1 + 1]
    p(1184, W.dno + 2, 1184, -2392, COKOL); p(1180, -2392, 1180, -2312, MOSIADZ_C); p(1178, -2312, 1168, W.kondygnacje[0].z - W.plyta, KAMIEN_C); p(1176, -2392, 1176, -2386, CYJAN)
    for c in os_: luk(b, c, 66, W.dno + 4, -2470, 66, 1181, GRAFIT, 4); luk(b, c, 34, W.dno + 60, -2600, 20, 1178, CIEPLE, 3)
    for x in fil: a, c = max(x - 30, x0), min(x + 30, x1); b.pudlo(a, c, 1132, 1184, W.dno + 2, -2330, KAMIEN, 'z- g+ z+')
    for i, k in enumerate(W.kondygnacje):
        g, z, s, t = k.lico, k.z, k.slupy, k.strop; h = z + PER
        p(g + 60, z - 46, g + 5, z - 34, KAMIEN_C); p(g + 5, z - 34, g + 1, z - 20, KAMIEN_J); p(g + 1, z - 20, g + 1, z - 6, GRANAT); p(g + 1, z - 6, g - 2.5, h + 1.5, KAMIEN_J); p(g - 4, z - 4, g - 4, z + 1, CYJAN); p(g + 6, z - 36, g + 5, z - 33, LAMPA)
        if tory: p(g - 2.5, h + 1.5, g + 9, h, KAMIEN_J); p(g + 9, h, g + 33, h, TOROWISKO); p(g + 33, h, s + 14, h, POSADZKA)
        else: p(g - 2.5, h + 1.5, g + 14, h, KAMIEN_J); p(g + 14, h, g + 40, h, KORONA); p(g + 40, h, s + 14, h, POSADZKA)
        p(s + 14, h, s + 14, z + S.BALKON - 9, OKNO_C); p(s - 10, z + S.BALKON - 9, s - 10, z + S.BALKON - 1, TABLICA); p(s - 11, z + S.BALKON - 1, s - 11, z + S.BALKON + 2, KAMIEN_J); p(s - 11, z + S.BALKON + 2, s, z + S.BALKON + 2, POSADZKA); p(s, z + S.BALKON, s, t, KAMIEN); p(s - 14, t - 8, s - 14, t, KAMIEN_J)
        for c in os_: luk(b, c, S.LUK, z + S.BALKON, z + 200, S.LUK, s - 3, OKNO_D, 8); luk(b, c, S.LUK * .56, z + 200, z + 200, S.LUK * .56, s - 6, OKNO_C, 5)
        for x in fil:
            a, c = max(x - 17, x0), min(x + 17, x1); b.pudlo(a, c, s - 8, s, h, t - 40, KAMIEN_J, 'z- g+ z+'); b.kw([[(max(x - 9, x0), s - 10, h + 70), (min(x + 9, x1), s - 10, h + 70), (min(x + 9, x1), s - 10, t - 78), (max(x - 9, x0), s - 10, t - 78)]], MOSIADZ_C)
    q = W.gzyms; g = q.lico; p(g + 60, q.z0, g - 4, q.z0 + 4, KAMIEN_C); p(g - 4, q.z0 + 4, g, q.ekran0, KAMIEN); p(g - 7, q.z0 + 7, g - 7, q.z0 + 12, LAMPA)
    if odmiana == 'ekran': p(g + 2, q.ekran0, g + 2, q.ekran1, TABLICA)
    else:
        p(g, q.ekran0, g, q.ekran1, KAMIEN); n = 16
        for c in [-P2 + (i + .5) * L / n for i in range(n)]:
            if x0 < c < x1: luk(b, c, L / n * .38, q.ekran0 + 2, q.ekran0 + 88, L / n * .38, g - 3, OKNO_D, 4)
    p(g, q.ekran1, g, q.ekran1 + 16, KAMIEN_J); p(g, q.ekran1 + 16, g, q.z1 - 40, GRANAT); p(g - 8, q.z1 - 44, g - 18, q.z1 - 24, KAMIEN_J); p(g - 18, q.z1 - 24, g - 24, q.z1 + 1.5, KAMIEN_J); p(g - 11, q.z1 - 41, g - 11, q.z1 - 37, LAMPA); p(g - 24, q.z1 + 1.5, g + 70, q.z1, POSADZKA); S.dno(b, x0, x1, 0) if tory else None; return b


def wieza():
    b = Bufor()
    for i, (hw, g0, z0, z1, c) in enumerate(WI.BLOKI):
        o = WI.obrys(hw, g0, WI.T, c); b.slup([(o, z0), (o, z1)], KAMIEN, dol=False); WI.obrecz(b, hw, g0, c, z1 - 24, 24, 9, KAMIEN_J); a, u = (.46, 58) if i else (.46, 300); b.kw([[(-hw * a, g0 - 3, z0 + u), (hw * a, g0 - 3, z0 + u), (hw * a, g0 - 3, z1 - 66), (-hw * a, g0 - 3, z1 - 66)]], MOSIADZ_C)
        for s in (-1, 1):
            for gc, w, zd, zs, h in WI.przejazdy(i)[:2]: P = [(s * (hw + 2), gc - w, zd), (s * (hw + 2), gc + w, zd), (s * (hw + 2), gc + w * .6, zs + h), (s * (hw + 2), gc - w * .6, zs + h)]; b.kw([P if s > 0 else P[::-1]], GRAFIT)
    Q = WI.STO; o = WI.obrys(Q['hw'], Q['g0'], WI.T, Q['c']); b.slup([(o, Q['z0'] - 20), (o, Q['z1'])], KAMIEN); WI.obrecz(b, Q['hw'], Q['g0'], Q['c'], Q['z1'] - 14, 16, 12, KAMIEN_J); r = WI.ZEGAR['r']
    for s in (-1, 1):
        k = s * PI / 4; m = A(s * (Q['hw'] - Q['c'] / 2), Q['g0'] + Q['c'] / 2); n = A(np.sin(k), -np.cos(k)); p = m + n * 34; q = Bufor(); q.toczenie((0, 0, 0), [(r * 1.34, -40), (r * 1.34, 5), (r * 1.17, 5)], [KAMIEN, KAMIEN_J], 14, 'g'); q.toczenie((0, 0, 0), [(r * 1.17, 6), (r * 1.0, 6)], MOSIADZ, 14, 'g'); t = np.arange(14) * PI / 7; q.wielokat(np.column_stack([r * np.cos(t), 0 * t - 7, r * np.sin(t)]), TARCZA); b.wstaw(q, [(p[0], p[1], WI.ZEGAR['z'], k)])
    z = Q['z1'] + 2
    for hw, h, m in ((92, 40, KAMIEN), (72, 62, MOSIADZ_C), (53, 48, GRANAT), (35, 42, MOSIADZ_C), (20, 40, LAMPA), (14, 60, GRANAT)): o = [(-hw, 1398 - hw), (hw, 1398 - hw), (hw, 1398 + hw), (-hw, 1398 + hw)]; o1 = [(x * .3, 1398 + (g - 1398) * .3) for x, g in o] if m == GRANAT and hw == 14 else o; b.slup([(o, z), (o1, z + h)], m, dol=False); z += h
    return b


def hala(kladka=False):
    b = Bufor(); n = 12; t = np.linspace(0, PI, n + 1); X = lambda p, x: np.column_stack([np.full(len(p), x), p]); q = H_.luk(t); b.siec(np.stack([X(q, x) for x in (-P2, P2)], 1)[::-1], DACH_D, True)
    for i in range(8): x = (i - 3.5) * W.hala.zebro; o = H_.luk(t, 5); b.siec(np.stack([X(o, x - 5), X(o, x + 5)], 1)[::-1], KAMIEN_J, True)
    H = W.hala; p = lambda *a: pas(b, -P2, P2, *a); p(H.g0 - 20, H.z, H.g0 - 20, H.wezglowie - 6, KAMIEN_J); p(H.g0 - 20, H.wezglowie - 6, H.g0 + 16, H.wezglowie, KAMIEN_J); p(H.g1 - 16, H.wezglowie, H.g1 + 20, H.wezglowie - 6, KAMIEN_J); p(H.g1 + 20, H.wezglowie - 6, H.g1 + 20, H.z, KAMIEN); p(1452, H.z + .5, H.g0 - 20, H.z + .5, POSADZKA); p(H.g0 - 22, H.wezglowie - 14, H.g0 - 22, H.wezglowie - 9, LAMPA); return b


def hala_czolo():
    b = Bufor(); n = 20; t = np.linspace(0, PI, n + 1); X = lambda p, x: np.column_stack([np.full(len(p), x), p]); H = W.hala
    for x, a, c, m in ((-14, 26, 4, KAMIEN_J), (-15, 4, -4, MOSIADZ), (-14, -4, -16, KAMIEN_J)): b.siec(np.stack([X(H_.luk(t, c), x), X(H_.luk(t, a), x)], 1)[::-1], m)
    o = H_.luk(t, 26); b.siec(np.stack([X(o, -14), X(o, 22)], 1)[::-1], KAMIEN_J, True); p = H_.luk(t, -16); q = np.column_stack([p[:, 0], np.full(n + 1, H.wezglowie)]); b.siec(np.stack([X(q, -4), X(p, -4)], 1)[::-1], OKNO_D); b.pudlo(-10, 14, H.g0, H.g1, H.wezglowie - 12, H.wezglowie, KAMIEN_J); return b


def taras(odmiana='rotunda'):
    b = Bufor(); p = lambda x0, x1, *a: pas(b, x0, x1, *a); p(-P2, P2, W.gzyms.lico - 24, TA.Z0 + .5, TA.G0, TA.Z0 + .5, POSADZKA); p(-P2, P2, TA.GP - 4, TA.Z1, W.taras.g1 + 6, TA.Z1, POSADZKA)
    sch = [(-272, -148), (148, 272)] if odmiana == 'rotunda' else [(-90, 90)]; ogr = [(-P2, -272), (272, P2)] + ([(-148, -118), (118, 148)] if odmiana == 'rotunda' else []) if odmiana == 'rotunda' else [(-P2, -90), (90, P2)]
    for i in range(TA.N):
        g, z = TA.uskok(i); gl = g + TA.BIEG * .34; zt = z + TA.STOPIEN; gk = TA.uskok(i + 1)[0] + TA.BIEG * .34 if i < TA.N - 1 else TA.GP + 20
        for a, c in sch: p(a, c, g, z, g + TA.BIEG, zt, POSADZKA); p(a, c, g + TA.BIEG, zt, g + TA.BIEG + TA.SPOCZNIK, zt, KAMIEN_J)
        for a, c in ogr: p(a, c, gl, z, gl, z + 40, OKNO_D); p(a, c, gl - 2, z + 40, gl - 5, zt + 1, KAMIEN_J); p(a, c, gl - 5, zt + 1, gl + 9, zt, POSADZKA); p(a, c, gl + 9, zt + 7, gk - 14, zt + 7, KORONA); p(a, c, gl + 9, zt, gl + 9, zt + 7, KORONA_J); p(a, c, gk - 14, zt, gk, zt, POSADZKA)
    g, z = W.taras.ekspresG, W.taras.ekspresZ - 1.2; b.profil([(g - 7, z - 6), (g + 7, z - 6), (g + 7, z), (g - 7, z)], -P2, P2, KAMIEN_J, czapki=False)
    if odmiana == 'rotunda':
        pas(b, -118, 118, TA.G0, TA.Z0 + .5, 1884, TA.Z0 + .5, POSADZKA); pas(b, -118, 118, 1884, TA.Z0, 1884, TA.Z1, KAMIEN); luk(b, 0, 60, TA.Z0, TA.Z0 + 120, 60, 1881, OKNO_D, 6); pas(b, -118, 118, 1884, TA.Z1, 1930, TA.Z1, POSADZKA); n, r, g = 14, 88, 1690
        b.toczenie((0, g, TA.Z0), [(r * 1.2, 0), (r * 1.2, 9), (r * .95, 9)], KAMIEN_J, n, gladko=False); b.toczenie((0, g, TA.Z0), [(r * 1.02, 9), (r * 1.02, 58)], OKNO_D, n); b.toczenie((0, g, TA.Z0), [(r * 1.16, 58), (r * 1.16, 70), (r * 1.02, 70), (r * 1.02, 88)], [KAMIEN_J, KAMIEN_J, GRANAT], n); b.toczenie((0, g, TA.Z0), [(r, 88), (r * .86, 122), (r * .5, 150), (0, 162)], [MOSIADZ_C, SZKLO_M, MOSIADZ_C], n)
    return b


def molo():
    b = Bufor(); p = lambda *a: pas(b, -P2, P2, *a); z1 = MO.ZP; p(MO.G0 - 8, -700, MO.G0 - 8, z1, KAMIEN); p(MO.G0 - 8, z1, MO.G1 + 8, z1, POSADZKA); p(MO.G0 - 11, -640, MO.G0 - 11, -626, CIEPLE); q = Bufor(); pas(q, -P2, P2, -MO.G1, MO.ZB, -MO.G1, z1, KAMIEN)
    for i in range(8): luk(q, -P2 + (i + .5) * L / 8, L / 8 * .36, MO.ZB, MO.ZB + 200, L / 8 * .36, -MO.G1 - 3, OKNO_D, 4)
    b.wstaw(q, [(0, 0, 0, PI)])
    for x in (-236.495, 236.495):
        b.pudlo(x - 21, x + 21, MO.G1, MO.KONIEC + 30, z1 - 20, z1, KAMIEN_J, 'g-'); b.pudlo(x - 9, x + 9, MO.G1, MO.KONIEC - 40, z1, z1 + 10, SZKLO_M, 'z- g-')
        for s in (-1, 1): b.pudlo(x + s * 22 - 1, x + s * 22 + 1, MO.G1, MO.KONIEC, z1 - 5, z1 - 2, CYJAN, 'g- g+')
        for g in np.arange(MO.G1 + 130, MO.KONIEC, 215.0):
            b.pudlo(x - 13, x + 13, g - 10, g + 10, MO.ZB, z1 - 60, KAMIEN, 'z- z+')
            for s in (-1, 1): b.prety(A(x, g, z1 - 125), A(x, g + s * 98, z1 - 20), 14, 11, KAMIEN_J)
        b.pudlo(x - 8, x + 8, MO.KONIEC - 8, MO.KONIEC + 8, z1, z1 + 60, KAMIEN_J, 'z-'); b.pudlo(x - 7, x + 7, MO.KONIEC - 7, MO.KONIEC + 7, z1 + 60, z1 + 80, GRANAT, 'z-')
    return b


def koniec_():
    """Zawinięcie dalekiej ściany: każdy poziom gięty osobno, jak w pełnym modelu."""
    b = sciana('loggia', dziel=8, tory=False); wyn = Bufor(); gr = [(-1e9, W.kondygnacje[0].z - 46.5, 1132.0, koniec.DL[0] + 14)] + [(k.z - 46.5, (W.kondygnacje[i + 1].z - 46.5 if i < 2 else W.gzyms.z0 - .5), k.lico, koniec.DL[i]) for i, k in enumerate(W.kondygnacje)] + [(W.gzyms.z0 - .5, 1e9, W.gzyms.lico - 24, koniec.DL[3])]; P, N, M = b.tablice(); zs = P[..., 2].max(1)
    for z0, z1, g0, dl in gr: w = (zs > z0) & (zs <= z1); q = Bufor(); q.p, q.n, q.m = [P[w]], [N[w]], [M[w]]; koniec.zegnij(q, 0, dl, g0); wyn.p += q.p; wyn.n += q.n; wyn.m += q.m
    S.dno(wyn, 0, L, 0); return wyn


if __name__ == '__main__':
    from sprawdz import raport
    for n, f in dict(ekran=sciana, loggia=lambda: sciana('loggia'), wieza=wieza, hala=hala, czolo=hala_czolo, rotunda=taras, ogrody=lambda: taras('ogrody'), molo=molo, koniec=koniec_).items(): raport(n, f())
