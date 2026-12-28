# -*- coding: utf-8 -*-
"""KASYNO „ŁODZIK”: muszla łodzika położona na boku, z góry widać spiralę. Paszcza muszli to wejście od ulicy, a w środku spirali
obraca się koło ruletki. Pomysł z Palma Nova (`tor21/koncepcje/rozrywka-budynki/kasyna/lodzik.py`), przerysowany na ludzką skalę.
Podgląd i eksport: `buduj.py kasyno-lodzik`.
"""
import math
import numpy as np
import czesci as C
from czesci import Z0, zam
from siatka import A, PI, Siatka, jedn, krzywa, obrot, odsun, owal, z_wys, zaokr

DZ = (78.0, 52.0)
SR = A(-8.0, 3.8, 0)                                  # środek spirali
PRZYROST, RM, F0 = 2.75, 19.8, -.32                   # przyrost promienia na obrót, promień osi przy paszczy, kierunek paszczy [rad]
KR, SKZ = .455, .92                                   # promień rury względem promienia osi, spłaszczenie w pionie
A0, KOM = -2.55 * PI, 56                              # początek spirali, liczba komór (żebro i szkło)
FI = np.array([-43, -22, 4, 32, 60, 88, 114, 146, 184, 223.0])      # przekrój: 0 — na zewnątrz, 90 — w górę
SZYBY = (1, 2, 3, 5)                                  # pola przekroju ze szkłem

r = lambda a: RM * PRZYROST ** (a / (2 * PI))
rs = lambda a: r(a) * KR * (1 + .16 * math.exp(4 * a))
e = lambda a: A(math.cos(F0 - a), math.sin(F0 - a), 0)


def prz(a, fi, sk=1.0, dr=0.0):
    """Przekrój rury w kącie a: punkty dla kątów fi [°]; sk — skala, dr — metry na zewnątrz (liczba albo tablica)."""
    q = rs(a) * sk + np.asarray(dr, float); f = np.radians(np.asarray(fi, float)); P = SR + (0, 0, rs(a) * .62 + Z0) + e(a) * r(a) + e(a) * (q * np.cos(f))[:, None] + A(0, 0, 1) * (q * SKZ * np.sin(f))[:, None]
    P[:, 2] = np.maximum(P[:, 2], Z0 - .02); return P


def muszla(B, lod):
    S = B.cz(lod); n = KOM if not lod else KOM // 2; a = np.linspace(A0, 0, n + 1); od = tuple(SR + (0, 0, 3)); fi = FI if not lod else FI[[0, 2, 4, 5, 6, 8, 9]]
    for i in range(n):
        a0, da = a[i], a[i + 1] - a[i]; prg = (n - i) % (8 if not lod else 4) == 0; hb = (.75 if prg else .42) * min(1, r(a0) / 12); m = 'mosiadz' if prg else 'okladzina'; sr = tuple(SR + e(a0) * r(a0) + (0, 0, rs(a0) * .5))
        if lod:
            S.plat([prz(a0, fi, 1, hb), prz(a0 + da * .4, fi, 1, hb)], m, od=sr); S.plat([prz(a0 + da * .4, fi, 1, hb), prz(a0 + da, fi, 1, hb)], lambda p, j: None if j in (1, 3) else 'okladzina', od=sr); S.plat([prz(a0 + da * .4, fi, 1, hb), prz(a0 + da, fi, 1, hb)], lambda p, j: 'okno' if j in (1, 3) else None, od=sr, tafle=True); continue
        k = [prz(a0, fi, 1, 0), prz(a0 + da * .035, fi, 1, hb), prz(a0 + da * .34, fi, 1, hb), prz(a0 + da * .375, fi, 1, 0)]; S.plat(k, m, od=sr, gl=True)
        w0, w1 = prz(a0 + da * .375, fi, 1, 0), prz(a0 + da, fi, 1, 0); szk = lambda j: j in SZYBY and a0 > -2.2 * PI and (j != 5 or a0 > -1.75 * PI); S.plat([w0, w1], lambda p, j: None if szk(j) else 'okladzina', od=sr); S.plat([w0, w1], lambda p, j: 'okno' if szk(j) else None, od=sr, tafle=True)
        if prg: S.plat([prz(a0 + da * .15, FI[1:8], 1, hb + .04), prz(a0 + da * .22, FI[1:8], 1, hb + .04)], 'obrys', od=sr, gl=False)
    # szew spirali: linia światła na styku zwojów, od oka do paszczy
    if not lod: t = np.linspace(-2 * PI, -.35, 44); S.rura(np.array([prz(q, [150], 1, .55)[0] for q in t]), .10, 'obrys', 4)


def paszcza(B, lod):
    """Wejście: warga ze złotem i koralową linią, wnętrze z ciepłym światłem, schody z dywanem, w głębi wachlarz szkła z drzwiami, żyrandol."""
    S = B.cz(lod); T = np.cross(e(0), (0, 0, 1)); T = T if T[1] < 0 else -T; nf = 15 if lod else 31; f = np.linspace(-43, 223, nf); os_ = SR + e(0) * r(0); w = rs(0)
    L = [prz(-.02, f, 1, .55), prz(0, f, 1, 1.05) + T * .5, prz(0, f, 1, 1.05) + T * 1.15, prz(0, f, 1, .35) + T * 1.5, prz(0, f, 1, .05) + T * 1.4, prz(0, f, .965) + T * 1.0, prz(0, f, .90) + T * .9]
    S.plat(L, lambda i, j: ('okladzina', 'okladzina', 'mosiadz', None, 'okladzina', 'mosiadz')[i], kier=tuple(T)); S.plat([L[3], L[4]], 'neon-koral', kier=tuple(T), uv='pas')
    ag = np.linspace(0, -.62, 3 if lod else 6); W = [prz(a, f, .90 - .10 * (a / -.62)) + (T * .9 if k == 0 else 0) for k, a in enumerate(ag)]; do = tuple(os_ + (0, 0, w * .7) - T * 4); S.plat(W, lambda i, j: ('wnetrze-cieple-3', 'wnetrze-cieple-2', 'wnetrze-cieple-2', 'wnetrze-cieple', 'wnetrze-cieple')[min(i * (2 if lod else 1), 4)], do=do)
    if not lod:
        for a in ag[1:-1]: S.plat([prz(a, f, .885 - .10 * (a / -.62)), prz(a - .025, f, .885 - .10 * (a / -.62))], 'mosiadz', do=do, gl=False)
    # głąb: wachlarz szkła na złotych żebrach
    Bk = W[-1]; c = SR + e(ag[-1]) * r(ag[-1]) + (0, 0, 1.5); Tb = np.cross(e(ag[-1]), (0, 0, 1)); Tb = Tb if np.dot(Tb, T) > 0 else -Tb; S.lico(np.vstack([Bk]), 'szklo-hali', kier=tuple(Tb))
    if not lod:
        for k in range(3, nf - 3, 3): S.belka(c + Tb * .12, Bk[k] + Tb * .12, .22, .22, 'mosiadz')
        eb = e(ag[-1])
        for x in (-2.7, 0, 2.7): q = c + eb * x + Tb * .25; S.lico([q - eb * 1.15 + (0, 0, -.1), q + eb * 1.15 + (0, 0, -.1), q + eb * 1.15 + (0, 0, 2.7), q - eb * 1.15 + (0, 0, 2.7)], 'drzwi', kier=tuple(Tb), uv=True)
    # schody i dywan: od ulicy w głąb muszli
    nst = 1 if lod else 6; ast = np.linspace(-.02, -.40, nst + 1)
    for k in range(nst):
        z = Z0 + 1.38 * (k + 1) / nst; p0, p1 = ast[k], (ast[k + 1] if k < nst - 1 else -.62); hw = lambda a: rs(a) * .74
        P = lambda a, u, zz: SR + e(a) * (r(a) + hw(a) * u) + (0, 0, zz) + (T * .9 if a > -.03 else 0)
        S.lico([P(p0, -1, Z0), P(p0, 1, Z0), P(p0, 1, z), P(p0, -1, z)], 'schody-cieple', kier=tuple(T)); S.lico([P(p0, -1, z), P(p0, 1, z), P(p1, 1, z), P(p1, -1, z)], 'schody-cieple', kier=(0, 0, 1))
        S.lico([P(p0, -.30, z + .045), P(p0, .30, z + .045), P(p1, .30, z + .045), P(p1, -.30, z + .045)], 'dywan-sw', kier=(0, 0, 1)); q0 = Z0 + 1.38 * k / nst; S.lico([P(p0, -.30, q0) + T * .04, P(p0, .30, q0) + T * .04, P(p0, .30, z + .045) + T * .04, P(p0, -.30, z + .045) + T * .04], 'dywan-sw', kier=tuple(T))
    b0 = os_ + T * .9; hw = rs(0) * .74 * .30; S.lico([b0 - e(0) * hw + (0, 0, Z0 + .02), b0 + e(0) * hw + (0, 0, Z0 + .02), b0 + e(0) * hw + T * 7.2 + (0, 0, Z0 + .02), b0 - e(0) * hw + T * 7.2 + (0, 0, Z0 + .02)], 'dywan-sw', kier=(0, 0, 1))
    if lod: return
    for s in (1, -1):
        for k in range(4): q = b0 + e(0) * s * (hw + .35) + T * (.8 + 1.9 * k); S.obrotowa(q[0], q[1], [(.16, Z0, 'mosiadz'), (.05, Z0 + .12, 'mosiadz'), (.05, Z0 + 1.0, 'mosiadz'), (0, Z0 + 1.12)], 5)
    # żyrandol: trzy piętra kropli
    zc = os_ - T * 3.2 + (0, 0, w * 1.02)
    for k, (ile, rr, dz) in enumerate(((10, 2.3, 0), (7, 1.5, -1.1), (4, .75, -2.1))):
        for i in range(ile): q = zc + e(0) * rr * math.cos(2 * PI * i / ile + k) + T * rr * math.sin(2 * PI * i / ile + k) + (0, 0, dz); S.obrotowa(q[0], q[1], [(0, q[2] - .34, 'lampa'), (.17, q[2], 'lampa'), (0, q[2] + .22)], 4, gl=False)
    S.rura([zc + (0, 0, .2), zc + (0, 0, rs(0) * .45)], .06, 'mosiadz', 4); B.punkt('M_wejscie', b0 + T * 8, T)


def ruletka(B, lod):
    """Oko spirali: bęben ze szkłem, na nim koło ruletki — obraca się powoli, widać je z góry."""
    S = B.cz(lod); x, y = SR[:2]; R = 5.6; z = 8.2; n = 24 if not lod else 12; S.obrotowa(x, y, [(R - .9, 3.0, 'okladzina'), (R - .9, z - 2.6, None), (R - 1.0, z - .7, None), (R + .2, z - .5, 'okladzina'), (R + .45, z, 'okladzina'), (R + .45, z + .35, 'mosiadz'), (R - .05, z + .35, 'mosiadz'), (R - .05, z + .05)], n)
    W0, W1 = owal(R - .95, R - .95, n, 2, x, y), owal(R - .95, R - .95, n, 2, x, y); S.plat([z_wys(W0, z - 2.6), z_wys(W1, z - .6)], 'szklo-hali', od=(x, y, z), zj=True, tafle=True); S.lico(z_wys(owal(R, R, n, 2, x, y), z + .02), 'czern', kier=(0, 0, 1))
    if not lod:
        for i in range(24): a = 2 * PI * i / 24; S.obrotowa(x + (R + .2) * math.cos(a), y + (R + .2) * math.sin(a), [(.13, z + .35, 'lampa-cicha'), (.13, z + .5, 'lampa-cicha'), (0, z + .58)], 4)
    K = B.cz(lod, 'ruch_ruletka'); m = 24 if not lod else 12
    for i in range(m):                                                          # kieszenie na przemian czerwone i czarne, jedna turkusowa
        t = np.linspace(2 * PI * i / m, 2 * PI * (i + 1) / m, 3 if not lod else 2); kl = 'turkus-sw' if i == 0 else ('dywan-sw' if i % 2 else 'czern-sw'); q = lambda rr, zz: np.stack([x + rr * np.cos(t), y + rr * np.sin(t), np.full(len(t), zz)], 1); K.plat([q(R - .15, z + .42), q(R - 1.5, z + .16)], kl, kier=(0, 0, 1), gl=False); K.plat([q(R - 1.5, z + .16), q(R - 2.5, z + .30)], 'mosiadz-sw' if not lod else kl, kier=(0, 0, 1), gl=False)
        if not lod: d = A(math.cos(t[0]), math.sin(t[0]), 0); K.belka(A(x, y, z + .42) + d * (R - .2), A(x, y, z + .28) + d * (R - 1.5), .09, .16, 'mosiadz-sw')
    K.obrotowa(x, y, [(R - 2.5, z + .30, 'drewno-sw'), (1.5, z + .85, 'mosiadz-sw'), (.75, z + 1.3, 'mosiadz-sw'), (.5, z + 2.5, 'mosiadz-sw'), (.95, z + 2.9, 'mosiadz-sw'), (0, z + 3.5)], 8 if lod else 16)
    for i in range(4): d = A(math.cos(i * PI / 2 + .4), math.sin(i * PI / 2 + .4), 0); K.belka(A(x, y, z + 1.75) + d * .4, A(x, y, z + 1.55) + d * 2.1, .16, .16, 'mosiadz-sw'); None if lod else K.obrotowa(x + d[0] * 2.2, y + d[1] * 2.2, [(0, z + 1.25, 'mosiadz-sw'), (.28, z + 1.55, 'mosiadz-sw'), (0, z + 1.85)], 6)
    if lod == 0: B.ruch('ruch_ruletka', 'obrot', (x, y, z), (0, 0, 1), 'Koło ruletki na dachu obraca się powoli dookoła osi.', okres=32, cien=False)


def karo(S, x, y, z, h, w, gr, m='mosiadz-sw', linia='neon-zloto'):
    """Bryła karo (znak kart) w pionie, z linią światła po obrysie z obu stron."""
    P = [(0, -h / 2), (w / 2, 0), (0, h / 2), (-w / 2, 0)]
    for s in (1, -1): [S.lico([(x, y + s * gr, z), (x + a[0], y, z + a[1]), (x + b[0], y, z + b[1])], m, kier=(a[0] + b[0], s * 3, a[1] + b[1])) for a, b in zip(P, P[1:] + P[:1])]
    if linia:
        for a, b in zip(P, P[1:] + P[:1]): S.belka((x + a[0] * 1.13, y, z + a[1] * 1.13), (x + b[0] * 1.13, y, z + b[1] * 1.13), .12, .12, 'obrys')


def otoczenie(B, lod):
    """Podjazd z wyspą i obracającym się karo, basen wzdłuż muszli, taras baru, zaplecze z bramą."""
    S = B.cz(lod); w_spir = lambda x, y: math.hypot(x - SR[0], y - SR[1]) < 13; C.plac(S, *DZ, lod, 1.1, slupki=13.0, oczko=8.7, pod=w_spir); cx, cy = 9.5, -17.6; n = 18 if lod else 40
    O, I = owal(17.0, 7.6, n, 2.3, cx, cy), owal(10.2, 2.9, n, 2.2, cx, cy); O[:, 1] = np.maximum(O[:, 1], -24.9); S.plat([z_wys(I, Z0 + .015), z_wys(O, Z0 + .015)], 'rama', kier=(0, 0, 1), zj=True, gl=False); S.plat([z_wys(odsun(O, -.35), Z0 + .03), z_wys(odsun(O, -.15), Z0 + .03)], 'obrys', kier=(0, 0, 1), zj=True, gl=False) if not lod else None
    for x in (cx - 11.0, cx + 11.0):                                            # wjazd i wyjazd na ulicę
        S.lico([(x - 2.6, -25.85, Z0 + .014), (x + 2.6, -25.85, Z0 + .014), (x + 1.9, -21.6, Z0 + .014), (x - 1.9, -21.6, Z0 + .014)], 'rama', kier=(0, 0, 1))
    S.bryla(I, Z0, Z0 + .45, 'okladzina', gora='woda'); S.obrotowa(cx, cy, [(1.5, Z0 + .3, 'okladzina'), (1.2, Z0 + 1.0, 'okladzina'), (.45, Z0 + 1.6, 'okladzina'), (.32, 7.6, 'mosiadz'), (.5, 7.9)], 6 if lod else 12)
    K = B.cz(lod, 'ruch_karo'); karo(K, cx, cy, 11.4, 6.4, 4.2, .95, linia=not lod)
    if lod == 0: B.ruch('ruch_karo', 'obrot', (cx, cy, 11.4), (0, 0, 1), 'Złote karo nad podjazdem obraca się dookoła pionowej osi.', okres=14, cien=False)
    if not lod:
        for i in range(8): a = 2 * PI * i / 8; S.obrotowa(cx + 6.6 * math.cos(a), cy + 1.75 * math.sin(a), [(.10, Z0 + .4, 'lampa-cicha'), (.10, Z0 + .62, 'lampa-cicha'), (0, Z0 + .7)], 4)
    # basen odbijający muszlę: pas wzdłuż zewnętrznego zwoju od lewej
    t = np.linspace(-1.55 * PI, -.52 * PI, 9 if lod else 22); z1 = np.array([(SR + e(a) * (r(a) + rs(a) + 1.5))[:2] for a in t]); z2 = np.array([(SR + e(a) * (r(a) + rs(a) + 1.5 + 3.4 * math.sin(PI * (a - t[0]) / (t[-1] - t[0])) ** .6))[:2] for a in t]); m = lambda P: np.clip(P, (-37.4, -24.8), (37.4, 24.6)); z1, z2 = m(z1), m(z2)
    S.plat([z_wys(z1, Z0 + .22), z_wys(z2, Z0 + .22)], 'woda', kier=(0, 0, 1), gl=False)
    for P, s in ((z1, 1), (z2, -1)): S.listwa(z_wys(P, Z0), .5, .34, 'okladzina', konce=True)
    # taras baru z parasolami po lewej od podjazdu
    T_ = zaokr(-36.0, -14.5, -24.6, -14.8, 2.4, 2 if lod else 5); S.bryla(T_, Z0, Z0 + .18, 'okladzina-2', gora='drewno')
    C.barek(S, -31.9, -18.6, Z0 + .18, 2.9, 2.0, lod, 'dywan', 'okladzina')
    for i, (x, y) in enumerate(((-25.5, -22.4), (-21.5, -18.6), (-17.2, -22.2), (-25.2, -17.4))):
        S.obrotowa(x, y, [(1.9, 2.45, ('okladzina', 'turkus', 'mosiadz')[i % 3]), (0, 3.1)], 5 if lod else 8, gl=False)
        if not lod: S.obrotowa(x, y, [(1.9, 2.44, 'okladzina-2'), (0, 3.05)], 8, gl=False); S.rura([(x, y, Z0 + .18), (x, y, 2.95)], .06, 'mosiadz', 4); S.obrotowa(x, y, [(.55, .98, 'okladzina'), (.55, 1.04, 'okladzina'), (0, 1.04)], 7); [S.skrzynka(x + 1.1 * math.cos(q) - .25, x + 1.1 * math.cos(q) + .25, y + 1.1 * math.sin(q) - .25, y + 1.1 * math.sin(q) + .25, Z0 + .18, .78, 'dywan') for q in (.4, 2.5, 4.6)]
    if not lod:                                                                 # girlanda lampek nad tarasem
        for (xa, ya), (xb, yb) in (((-28.2, -16.4), (-15.4, -16.0)), ((-28.2, -20.4), (-15.4, -23.8))):
            t = np.linspace(0, 1, 9); G = np.stack([xa + (xb - xa) * t, ya + (yb - ya) * t, 3.5 - 1.6 * t * (1 - t)], 1); S.rura(G, .025, 'rama', 3, gl=False); [S.obrotowa(q[0], q[1], [(0, q[2] - .26, 'lampa-cicha'), (.12, q[2] - .13, 'lampa-cicha'), (0, q[2])], 4, gl=False) for q in G[1:-1]]; S.rura([(xb, yb, Z0), (xb, yb, 3.6)], .06, 'mosiadz', 4)
    for q in ((-12.7, -11.3, -23.6, -15.4), (34.6, 36.0, -20.0, -4.6)): C.donica(S, zaokr(*q, .6, 1 if lod else 2), lod)      # żywopłoty i strzyżone drzewka przy dywanie
    for x, y in ((4.6, -6.9), (16.6, -8.4), (-3.4, -8.2)): C.kula_zieleni(S, x, y, lod, .95, 1.1)
    # zaplecze: brama w tylnym zwoju, urządzenia za murkiem
    x0, y0 = 18.0, 15.2; S.bryla(zaokr(11.5, 27.5, 13.0, 23.6, 1.6, 2 if lod else 4), Z0, 5.2, 'okladzina', gora='dach', gl=True); S.lico([(27.56, 15.6, Z0), (27.56, 21.0, Z0), (27.56, 21.0, 4.3), (27.56, 15.6, 4.3)], 'metal', kier=(1, 0, 0)); S.lico([(28.0, 15.4, Z0 + .03), (31.0, 15.4, Z0 + .03), (31.0, 21.2, Z0 + .03), (28.0, 21.2, Z0 + .03)], 'pasy', kier=(0, 0, 1), uv=True)
    if not lod:
        for x in (14.6, 18.6, 22.6): S.skrzynka(x - 1.3, x + 1.3, 16.0, 20.4, 5.2, 6.5, 'metal'); S.obrotowa(x, 18.2, [(1.0, 6.52, 'rama'), (0, 6.52)], 10)
        B.punkt('M_wjazd_1', (30.5, 18.3, Z0), (1, 0, 0), szerokosc=5.4, wysokosc=4.2)
        for x, y, k in ((-37.2, -10, 0), (-37.2, 12, 0), (-12.5, -25.2, 90), (29.0, -24.8, 110), (36.8, -12, 180), (36.8, 4, 180), (34, 24.6, -110), (0, 24.8, -90), (-24, 24.4, -80)): C.lampa(B, S, x, y, lod, 5.0, k, 1.3, 6.0)
        for i, (x, y) in enumerate(((-13.6, -13.2), (-11.6, -20.6), (30.5, -17.5), (33.5, -9), (34, 9), (-35.6, 20), (-30.5, 23), (4, 23.2))): B.punkt('M_drzewo_%d' % (i + 1), (x, y, Z0))
        for x in (-10.4, 28.6): C.totem(B, S, x, -24.6, 7.0, 0, lod, 'obrys')


def zbuduj():
    B = C.Budowla('33', 'kasyno-lodzik', 'Kasyno „Łodzik”', DZ, 25.0, (14000, 2600))
    for lod in (0, 1): otoczenie(B, lod); muszla(B, lod); paszcza(B, lod); ruletka(B, lod)
    B.dodatki['miejsca'] = dict(goscie=400); return B
