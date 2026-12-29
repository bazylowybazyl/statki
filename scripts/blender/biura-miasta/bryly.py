# -*- coding: utf-8 -*-
"""BIURA TERRA NOVY: bryły wstępne (plansza sylwetek), poziomy zabudowy 1–4. Każda funkcja dokłada budowlę do siatki S.

Układ: środek rzutu w początku, front −Y, metry. Rzuty z umowy tn-1: przy ulicy (L + 5,2) × 23,2, w środku strefy k komórek po 26 m − 0,3.
"""
import math
from skorupa import *   # noqa: F401,F403
from skorupa import PI, TAU, BIEL, BIEL2, RAMA, CIEPLE, ZIMNE, POSADZKA, FASADA, _strona

SPIS = {   # klucz: (poziom, nazwa, front × głąb działki [m], opis dla użytkownika)
    'pracownie': (1, 'Pracownie', (49.2, 23.2), 'biała wstęga składa się w trzy pracownie, na najniższej jest ogród'),
    'patio': (1, 'Biuro z patio', (37.2, 23.2), 'płaski biały dach z otworem, przez który rośnie drzewo'),
    'pierscien': (1, 'Pierścień', (51.7, 51.7), 'okrągłe biuro z ogrodem w środku'),
    'rama': (2, 'Rama', (49.2, 23.2), 'jedna wielka tafla szkła w białej ramie, lądowisko i ogród na dachu'),
    'atrium': (2, 'Atrium', (65.2, 23.2), 'dwa biurowce spięte szklanym holem na całą wysokość'),
    'ogrod': (2, 'Ogród w szkle', (37.2, 23.2), 'szklany blok z ogrodami wyciętymi w bryle'),
    'dziedziniec': (2, 'Dziedziniec', (77.7, 77.7), 'kwartał biur wokół placu pod szklaną kopułą'),
    'soczewka': (3, 'Soczewka', (51.7, 51.7), 'wieża o rzucie soczewki, ze szczytem ściętym na skos'),
    'petla': (3, 'Pętla', (51.7, 51.7), 'dach cokołu podnosi się i obiega całą wieżę'),
    'wiazka': (3, 'Wiązka', (51.7, 51.7), 'trzy okrągłe wieże zrośnięte bokami, każda innej wysokości'),
    'korona': (4, 'Korona', (155.7, 155.7), 'trzy wieże spięte wiszącym pierścieniem z ogrodem'),
    'brama': (4, 'Brama', (155.7, 103.7), 'dwie wieże i most jako jedna wygięta bryła, na górze park'),
}


def promienie(P, cx, cy, n, faza=0.0):
    """n punktów obrysu P widzianych ze środka (cx, cy) co równy kąt (pierścień dachu z otworem)."""
    W = []
    for i in range(n):
        a = faza + TAU * i / n; dx, dy = math.cos(a), math.sin(a); t = 0.0
        for (ax, ay), (bx, by) in zip(P, P[1:] + P[:1]):
            ex, ey = bx - ax, by - ay; m = dx * ey - dy * ex
            if abs(m) < 1e-9: continue
            s = ((ax - cx) * ey - (ay - cy) * ex) / m; u = ((ax - cx) * dy - (ay - cy) * dx) / m
            if s > 0 and -1e-6 <= u <= 1 + 1e-6: t = max(t, s)
        W.append((cx + dx * t, cy + dy * t))
    return W


def dach_z_otworem(S, P, Q, z0, z1):
    pas(S, P, z0, z1, 'okladzina', barwa=BIEL); pas(S, Q, z0, z1, 'okladzina', do_srodka=True, barwa=BIEL)
    pierscien(S, P, Q, z1, 'okladzina', barwa=BIEL); pierscien(S, P, Q, z0, 'okladzina', dol=True, barwa=BIEL)
    pas(S, odsun(P, 0.03), z0 + 0.18, z0 + 0.36, 'zloto')


def okna_boku(S, x, y0, y1, z0, hs, los, prawa=True, pas_h=0.9, sz=1.5, zmax=1e9):
    """Pas okien w białej ścianie bocznej; powyżej zmax (zaokrąglenie wstęgi) okien nie ma."""
    sw = swiatla(los, len(hs), ('bok', prawa)); z = z0
    for k, h in enumerate(hs):
        if z + h - 0.5 > zmax: break
        l = (0.2, 0.2 if sw[k] > 0.4 else 0.8, los.pod('b', k, prawa).u())
        (S.pp if prawa else S.pl)(y0, y1, z + pas_h, z + h - 0.5, x + (0.03 if prawa else -0.03), FASADA, par=(y1 - y0, h - pas_h - 0.5, max(2, int((y1 - y0) / sz))), los=l, barwa=RAMA); z += h


# ------------------------------------------------------------------------------------------------ poziom 1
def pracownie(S, los):
    chodnik(S, 48.9, 22.9); latarenki(S, 48.9, 22.9)
    A, B = 5.4, 10.0
    pts = zaokr([(-22, 0.14), (-22, B), (-7.6, B), (-7.6, A), (6.6, A), (6.6, B), (22, B), (22, 0.14)], 1.7, 5)
    wstega(S, pts, -9, 9, 0.65)
    for tyl, y in ((False, -7.6), (True, 7.6)):
        tafla(S, -21.4, 21.4, 0.14, [4.6], y, los.pod('p'), tyl, krok=2.7, pas_h=0.25)
        for x0, x1, k in ((-21.4, -8.2, 1), (7.2, 21.4, 2)): tafla(S, x0, x1, 4.74, [4.7], y, los.pod('g', k), tyl, krok=2.7, pas_h=0.45)
    for s in (-1, 1):          # biała pacha pod załamaniem wstęgi
        os = -7.6 if s < 0 else 6.6; K = [(x, z) for x, z in _strona(pts, 0.33) if abs(x - os) < 2.1 and z < A + 2.2 and (x - os) * -s > -0.5]
        K = sorted(K, key=lambda q: q[1]); W = [(os + s * 0.6, 4.72)] + ([(q[0], q[1]) for q in K] if s < 0 else [(q[0], q[1]) for q in K][::-1])
        W = [(W[0][0], 4.72)] + W[1:]; S.wielokat([(x, -7.66, z) for x, z in W], 'okladzina', barwa=BIEL); S.wielokat([(x, 7.66, z) for x, z in W][::-1], 'okladzina', barwa=BIEL)
    for x0, x1, zt in ((-21.4, -8.2, B - 0.6), (-8.2, 7.2, 4.74), (7.2, 21.4, B - 0.6)):
        k = int(round((x1 - x0) / 2.7))
        for i in range(1, k): x = x0 + (x1 - x0) * i / k; S.prost(x - 0.11, x + 0.11, -8.3, -7.6, 0.14, zt, 'okladzina', bez='dt', barwa=BIEL)
    S.pf(-2.6, 1.6, 0.14, 3.6, -7.64, 'drzwi', par=(4.2, 3.4, 4), barwa=RAMA); okap(S, -4.4, 3.4, -10.4, -7.0, 3.7)
    for x, p in ((-22, False), (22, True)): okna_boku(S, x, -5.5, 5.5, 0.14, [4.6, 4.1], los, p, 1.0, zmax=B - 1.7)
    ogrod(S, prostokat(-6.6, 5.6, -8.2, 8.2, 1.2), A, los.pod('o'), 7, 4.0)
    for x in (-18.2, -11.6): swietlik_okragly(S, x, -2.6, B, 2.5, los); swietlik_okragly(S, x + 1.0, 4.3, B, 1.7, los)
    swietlik_okragly(S, 11.2, 3.0, B, 2.5, los); swietlik_okragly(S, 11.0, -3.6, B, 1.8, los); technika(S, 14.8, 20.6, -5.5, 5.5, B, 1.7)


def patio(S, los):
    chodnik(S, 36.9, 22.9); latarenki(S, 36.9, 22.9); H = 8.9; cx, cy = 4.6, -0.8
    szklo(S, gesto(prostokat(-14.4, 14.4, -7.3, 7.3, 3.4, 5), 2.7), 0.14, [4.6, 4.16], los, 0.4, pokoj=2)
    gzyms(S, prostokat(-14.4, 14.4, -7.3, 7.3, 3.4, 5), 4.5, 4.95, 0.45)
    Z = prostokat(-16, 16, -9, 9, 4.8, 7); P = promienie(Z, cx, cy, 56); Q = owal(cx, cy, 6.6, 4.7, 56); dach_z_otworem(S, P, Q, H, H + 0.75)
    pas(S, owal(cx, cy, 6.5, 4.6, 24), 0.2, H, FASADA, do_srodka=True, los=(0.9, 0.2, 0.3), par=(1.6, 8.0, 1), barwa=RAMA)
    plyta(S, owal(cx, cy, 6.5, 4.6, 24), H - 4.2, 'trawa'); drzewo(S, cx + 0.5, cy, H - 4.2, los, 9.4); drzewo(S, cx - 3.4, cy + 0.6, H - 4.2, los, 6.6); drzewo(S, cx + 3.8, cy - 0.9, H - 4.2, los, 6.2)
    for x, y in ((-14.6, -7.9), (14.6, -7.9), (-14.6, 7.9), (14.6, 7.9), (-5.0, -8.3)): S.walec((x, y, 0.14), (x, y, H), 0.26, 'okladzina', n=8, czapki='', barwa=BIEL)
    S.pf(-8.6, -4.4, 0.14, 3.6, -7.35, 'drzwi', par=(4.2, 3.4, 4), barwa=RAMA)
    for i in range(3): S.prost(-13.6 + i * 3.2, -11.0 + i * 3.2, 1.2, 6.8, H + 0.75, H + 1.0, 'grafit', bez='d', mg='panel-pv', par=(2.6, 5.6, 1))
    swietlik_okragly(S, -10.6, -4.4, H + 0.75, 1.9, los); swietlik_okragly(S, -5.6, -4.6, H + 0.75, 1.4, los)


def pierscien_biur(S, los):
    chodnik(S, 51.7, 51.7, 6.0); hs = [4.8, 4.0, 4.0]; n = 48; R, r = 22.4, 13.2; z = 0.14; O, I = owal(0, 0, R, R, n), owal(0, 0, r, r, n)
    zt = szklo(S, O, z, hs, los, 0.4, pokoj=2); szklo(S, I[::-1], z, hs, los.pod('w'), 0.4, pokoj=2)
    for q in (z + 4.8, z + 8.8): gzyms(S, O, q - 0.2, q + 0.25, 1.15, zloto=False)
    for s, P in ((1, O), (-1, I)):
        zew = odsun(P, 1.7 * s) if s > 0 else owal(0, 0, r - 1.2, r - 1.2, n)
        pas(S, zew, zt, zt + 0.7, 'okladzina', do_srodka=s < 0, barwa=BIEL)
        if s > 0: pas(S, odsun(zew, 0.03), zt + 0.16, zt + 0.34, 'zloto'); A = zew
        else: B = zew
    pierscien(S, A, B, zt + 0.7, 'okladzina', barwa=BIEL); pierscien(S, A, O, zt, 'okladzina', dol=True, barwa=BIEL)
    zd = zt + 0.7; r0, r1 = r + 1.6, R - 1.6
    for i in range(6):
        a0, a1 = TAU * i / 6 + 0.16, TAU * (i + 1) / 6 - 0.16
        if i % 2: S.wycinek(0, 0, r0, r1, a0, a1, zd + 0.3, 'panel-pv', n=6, par=(4.0, r1 - r0, 1)); S.luk_pion(0, 0, r1, a0, a1, zd, zd + 0.3, 'grafit', n=6)
        else: ogrod(S, [(r1 * math.cos(a0 + (a1 - a0) * j / 8), r1 * math.sin(a0 + (a1 - a0) * j / 8)) for j in range(9)] + [(r0 * math.cos(a1 - (a1 - a0) * j / 8), r0 * math.sin(a1 - (a1 - a0) * j / 8)) for j in range(9)], zd, los.pod('d', i), 6, 3.6, sciezka=False)
    plyta(S, owal(0, 0, r - 0.8, r - 0.8, 32), 0.2, 'trawa'); plyta(S, owal(1.5, -1.0, 4.6, 3.6, 24), 0.26, 'nawierzchnia', barwa=POSADZKA)
    l = los.pod('sr')
    for i in range(11): a = TAU * i / 11 + l.u(-0.15, 0.15); q = l.u(7.0, 10.6); drzewo(S, q * math.cos(a), q * math.sin(a), 0.2, l, l.u(5, 8))
    wstega(S, zaokr([(-5.2, 0.14), (-5.2, 6.6), (5.2, 6.6), (5.2, 0.14)], 2.6, 6), -R - 2.6, -R + 2.0, 0.7); S.pf(-4.4, 4.4, 0.14, 5.8, -R - 0.12, 'drzwi', par=(8.8, 5.6, 6), barwa=RAMA)
    for sx in (-1, 1):
        for sy in (-1, 1):
            luk = [(26.0 * math.cos(PI / 4 + 0.38 - 0.76 * j / 8), 26.0 * math.sin(PI / 4 + 0.38 - 0.76 * j / 8)) for j in range(9)]
            rog = [(21.0 + 3.4 * math.cos(PI / 2 * j / 5), 21.0 + 3.4 * math.sin(PI / 2 * j / 5)) for j in range(6)]
            P = obroc(luk + rog, {(1, 1): 0, (-1, 1): PI / 2, (-1, -1): PI, (1, -1): -PI / 2}[(sx, sy)]); ogrod(S, P, 0.14, los.pod('r', sx, sy), 3, 5.0, sciezka=False)


# ------------------------------------------------------------------------------------------------ poziom 2
def rama(S, los):
    chodnik(S, 48.9, 22.9); latarenki(S, 48.9, 22.9); hs = [3.95] * 6; z0 = 6.6; H = z0 + sum(hs) + 1.15
    L = zaokr([(-22, 0.14), (-22, H), (22, H), (22, 0.14)], 5.0, 8); wstega(S, L, -9, 9, 1.15); mk = maska_xz(_strona(L, 0.6))
    for tyl, y in ((False, -7.7), (True, 7.7)): tafla(S, -21.2, 21.2, z0, hs, y, los.pod('t', tyl), tyl, krok=3.0, maska=mk)
    n = 14
    for i in range(1, n):
        x = -20.9 + 41.8 * i / n; w = max(0.0, abs(x) - 17.0); S.prost(x - 0.13, x + 0.13, -8.75, -7.7, z0 + 0.1, H - 1.1 - (3.9 - math.sqrt(max(0.0, 3.9 ** 2 - w ** 2))), 'okladzina', bez='dt', barwa=BIEL)
    tafla(S, -20.9, 20.9, 0.14, [z0 - 0.14], -5.6, los.pod('hol'), krok=3.8, pas_h=0.1, sw=[1.0], hala=True); S.pd(-20.9, 20.9, -7.7, -5.6, z0, 'okladzina', barwa=BIEL); tafla(S, -20.9, 20.9, 0.14, [z0 - 0.14], 7.6, los.pod('holt'), True, krok=3.8, pas_h=0.4, sw=[1.0], hala=True)
    S.pd(-19.5, 19.5, -7.0, -6.3, z0 - 0.03, 'swiatlo', barwa=CIEPLE, par=(1.0, 0.3, 0.0))
    for x in (-14, -7, 7, 14): S.walec((x, -7.3, 0.14), (x, -7.3, z0), 0.4, 'okladzina', n=10, czapki='', barwa=BIEL)
    S.pf(-3.0, 3.0, 0.14, 4.2, -5.66, 'drzwi', par=(6.0, 4.0, 4), barwa=RAMA); okap(S, -6.4, 6.4, -11.0, -6.6, 4.5)
    for x, p in ((-22, False), (22, True)): okna_boku(S, x, -3.6, 3.6, z0, hs, los, p, 0.7, zmax=H - 5.0)
    ladowisko(S, -13.0, 0.0, H, 6.6); ogrod(S, prostokat(2.4, 19.6, -7.4, 7.4, 2.0), H, los.pod('o'), 11, 4.4); technika(S, -4.6, 0.9, -4.5, 4.5, H, 2.4)


def atrium_biur(S, los):
    chodnik(S, 64.9, 22.9); latarenki(S, 64.9, 22.9); hl, hp = [5.9] + [3.85] * 9, [5.9] + [3.85] * 6
    L, P = gesto(prostokat(-30, -7.4, -9, 9, 2.8, 4), 2.6), gesto(prostokat(3.6, 30, -9, 9, 2.8, 4), 3.2); z = 0.14
    zl = szklo(S, L, z, hl, los.pod('l'), 0.45); zp = szklo(S, P, z, hp, los.pod('p'), 0.45)
    zebra(S, L, 6.2, zl, 1, 0.6, 0.26)
    k = z + 5.9
    for h in hp[1:] + [0]: gzyms(S, P, k - 0.28, k + 0.28, 0.7); k += h
    gzyms(S, L, 5.75, 6.3, 0.75, zloto=True)
    za = zl - 5.2; atrium(S, -7.6, 3.8, -7.0, z, za, krok=2.85); atrium(S, -7.6, 3.8, 7.0, z, zp + 1.0, True, krok=2.85)
    for i in range(4):
        a, b = -7.6 + 11.4 * i / 4, -7.6 + 11.4 * (i + 1) / 4
        for y0, y1 in ((-7.0, 0.0), (0.0, 7.0)): S.quad((a, y0, za if y0 < 0 else za + 2.2), (b, y0, za if y0 < 0 else za + 2.2), (b, y1, za + 2.2 if y1 == 0 else za), (a, y1, za + 2.2 if y1 == 0 else za), 'dach-szklany', par=(b - a, 7.0, 1), los=(0.1, 0.1, 0.5), barwa=BIEL)
    S.pp(-7.0, 7.0, zp, za, 3.8, 'szklo-atrium', par=(14.0, za - zp, 5), los=(0.1, 0.1, 0.5), barwa=RAMA)
    for x in (-7.5, 3.7): S.prost(x - 0.2, x + 0.2, -7.3, -6.9, z, za, 'zloto', bez='dt')
    for x in (-4.9, 1.1): S.prost(x - 0.28, x + 0.28, -7.35, -7.0, z + 4.8, za - 1.0, 'okladzina', bez='t', barwa=BIEL)
    S.pf(-5.4, 1.6, z, 4.4, -7.05, 'drzwi', par=(7.0, 4.2, 5), barwa=RAMA); okap(S, -7.8, 4.0, -11.0, -6.8, 4.8)
    attyka(S, L, zl); attyka(S, P, zp); plyta(S, L, zl + 0.05, 'dach', barwa=POSADZKA); plyta(S, P, zp + 0.05, 'dach', barwa=POSADZKA)
    ladowisko(S, -20.6, 0.0, zl, 6.6); technika(S, -12.6, -9.0, -5.5, 5.5, zl, 2.6); ogrod(S, prostokat(6.4, 22.6, -7.2, 7.2, 2.2), zp, los.pod('o'), 11, 4.4); technika(S, 24.2, 28.2, -5.0, 5.0, zp, 2.2)


def ogrod_w_szkle(S, los):
    chodnik(S, 36.9, 22.9); latarenki(S, 36.9, 22.9); hs = [5.9] + [3.85] * 9; P = gesto(prostokat(-16, 16, -9, 9, 5.2, 6), 2.7); z = 0.14
    zk = [z + sum(hs[:k]) for k in range(len(hs) + 1)]
    W = [(3, 5, True), (6, 8, False)]          # wycięcia: piętra od–do, strona
    def bez(k, x, y): return any(a <= k < b and ((x > 0.5) if p else (x < -0.5)) and y < 1.5 for a, b, p in W)
    zt = szklo(S, P, z, hs, los, 0.45, bez=bez, pokoj=2)
    for a, b, p in W:
        gzyms(S, P, zk[a] - 0.3, zk[a] + 0.3, 0.35, zloto=True); gzyms(S, P, zk[b] - 0.15, zk[b] + 0.45, 0.35); plyta(S, P, zk[a] + 0.06, 'nawierzchnia', barwa=POSADZKA); plyta(S, P, zk[b] - 0.1, 'okladzina', dol=True, barwa=BIEL)
        x0, x1 = (0.4, 16.0) if p else (-16.0, -0.4); tafla(S, x0, x1, zk[a], [zk[b] - zk[a]], 1.6, los.pod('w', a), krok=3.0, pas_h=0.1, sw=[1.0], hala=True)
        for f, x in ((S.pp, 0.42 if p else -0.38), (S.pl, 0.38 if p else -0.42)): f(-8.9, 1.6, zk[a], zk[b], x, FASADA, par=(10.5, zk[b] - zk[a], 4), los=(0.9, 0.2, 0.3), barwa=RAMA)
        s = 1 if p else -1; Q = [(s * 1.4, -8.2), (s * 11.0, -8.2), (s * 14.2, -5.6), (s * 15.2, -3.0), (s * 15.2, 0.6), (s * 1.4, 0.6)]; ogrod(S, Q if p else Q[::-1], zk[a] + 0.1, los.pod('oz', a), 7, 5.6, sciezka=False)
        for x in (5.0, 11.0): S.walec((s * x, -8.3, zk[a]), (s * x, -8.3, zk[b]), 0.3, 'okladzina', n=8, czapki='', barwa=BIEL)
        S.pd(min(x0, x1) + 2, max(x0, x1) - 3, -5.0, -4.2, zk[b] - 0.13, 'swiatlo', barwa=CIEPLE, par=(0.9, 0.2, 0.0))
    gzyms(S, P, 5.75, 6.3, 0.75, zloto=True); S.pf(-3.4, 3.4, z, 4.4, -9.05, 'drzwi', par=(6.8, 4.2, 5), barwa=RAMA); okap(S, -5.8, 5.8, -11.2, -8.6, 4.7)
    attyka(S, P, zt); plyta(S, P, zt + 0.05, 'dach', barwa=POSADZKA); ogrod(S, prostokat(-13.6, 3.6, -7.0, 7.0, 3.6, 5), zt, los.pod('o'), 10, 4.4); technika(S, 5.4, 13.0, -4.6, 5.6, zt, 2.6)


def dziedziniec(S, los):
    chodnik(S, 77.7, 77.7, 5.0); latarenki(S, 77.7, 77.7, 13); hs = [6.0] + [3.9] * 5; z = 0.14; P = gesto(prostokat(-36, 36, -36, 36, 9.5, 7), 3.2); zt = szklo(S, P, z, hs, los, 0.45); k = z + 6.0
    for h in hs[1:]: gzyms(S, P, k - 0.28, k + 0.28, 0.7, zloto=k < 8); k += h
    n = 64; Z = prostokat(-36, 36, -36, 36, 9.5, 8); J = prostokat(-19.5, 19.5, -19.5, 19.5, 9.0, 8); f = PI / n
    A, B = promienie(odsun(Z, 0.7), 0, 0, n, f), promienie(J, 0, 0, n, f); pas(S, A, zt, zt + 0.9, 'okladzina', barwa=BIEL); pas(S, odsun(A, 0.03), zt + 0.2, zt + 0.42, 'zloto'); pierscien(S, A, B, zt + 0.9, 'dach', barwa=POSADZKA); pierscien(S, A, promienie(Z, 0, 0, n, f), zt, 'okladzina', dol=True, barwa=BIEL)
    C = promienie(odsun(J, 1.3), 0, 0, n, f); pas(S, C, zt + 0.9, zt + 2.2, 'okladzina', barwa=BIEL); pierscien(S, C, B, zt + 2.2, 'okladzina', barwa=BIEL); kopula(S, B, zt + 2.0, 9.5, 7); zd = zt + 0.9
    for i in range(0, n, 8):          # białe żebra kopuły
        x, y = B[i]
        for j in range(7): s0, s1 = 1 - j / 7, 1 - (j + 1) / 7; S.pret((x * s0, y * s0, zt + 2.1 + 9.5 * (1 - s0 ** 2)), (x * s1, y * s1, zt + 2.1 + 9.5 * (1 - s1 ** 2)), 0.22, 'okladzina', barwa=BIEL)
    ogrod(S, prostokat(-31.5, -5.0, -33.5, -23.0, 3.0), zd, los.pod('o1'), 14, 4.6); ogrod(S, prostokat(5.0, 31.5, -33.5, -23.0, 3.0), zd, los.pod('o2'), 14, 4.6); ladowisko(S, 28.2, 27.6, zd, 6.6); ladowisko(S, 28.2, 11.0, zd, 6.6)
    ogrod(S, prostokat(-33.5, -23.0, -20.0, 14.0, 3.0), zd, los.pod('o3'), 14, 4.6); ogrod(S, prostokat(23.0, 33.5, -20.0, 1.0, 3.0), zd, los.pod('o4'), 9, 4.6); technika(S, -33.0, -24.0, 18.0, 31.0, zd, 3.0); technika(S, -20.0, -4.0, 24.5, 32.0, zd, 2.6)
    for i in range(6): S.prost(0.0 + i * 3.2, 2.7 + i * 3.2, 24.5, 32.0, zd + 0.3, zd + 0.6, 'grafit', bez='d', mg='panel-pv', par=(2.7, 7.5, 1))
    portal(S, 0, -36, 21, 18.2, 1.2, 6.5, 2.4)


# ------------------------------------------------------------------------------------------------ poziom 3: wieże na wspólnym cokole
def cokol(S, los, dl=51.7, gl=46.8, hs=(5.8, 4.2, 4.2), konce=(False, False)):
    """Wspólny cokół: szklany parter i dwa piętra w białych pasach na całą szerokość działki (sąsiedzi tworzą jedną pierzeję)."""
    S.prost(-dl / 2, dl / 2, -25.85, 25.85, 0.0, 0.14, 'nawierzchnia', bez='d', barwa=(1.0, 0.96, 0.87)); latarenki(S, dl, 51.7, 13)
    P = gesto(prostokat(-dl / 2, dl / 2, -gl / 2, gl / 2, 0), 3.7); z = szklo(S, P, 0.14, hs, los.pod('cokol'), 0.4); k = 0.14 + hs[0]
    for h in hs[1:]: gzyms(S, [(-dl / 2, -gl / 2), (dl / 2, -gl / 2), (dl / 2, gl / 2), (-dl / 2, gl / 2)], k - 0.35, k + 0.35, 0.8, zloto=k < 8); k += h
    plyta(S, P, z + 0.02, 'nawierzchnia', barwa=POSADZKA); return z


def soczewka_wieza(S, los, n=31):
    z = cokol(S, los); attyka(S, prostokat(-25.85, 25.85, -23.4, 23.4, 0), z, 0.9, 0.5); portal(S, 0, -23.4, 15, 12.4)
    P0 = obroc(soczewka(42, 21, 14), 0, 0, 2); H = z + n * 3.9; g = lambda x, y: H - (x + 21) / 42 * 20
    szklo(S, P0, z, [3.9] * n, los, 0.4, gora=g, pokoj=2); zebra(S, P0, z + 0.2, H, 1, 0.4, 0.2, gora=g)
    m = 14
    for i in range(m):          # świecący szczyt: skośny szklany dach
        a, b = P0[i], P0[i + 1]; c, d = P0[(2 * m - i - 1) % (2 * m)], P0[(2 * m - i) % (2 * m)]
        S.quad((*a, g(*a)), (*b, g(*b)), (*c, g(*c)), (*d, g(*d)), 'dach-szklany', par=(3.0, max(0.5, math.dist(b, c)), max(1, int(math.dist(b, c) / 3))), los=(0.1, 0.1, 0.5), barwa=BIEL)
    krawedz_skosu(S, P0, g)
    for s in (-1, 1):
        x = s * 21; zt = g(x, 2) + 5.5; S.prost(min(x - s * 1.4, x + s * 1.5), max(x - s * 1.4, x + s * 1.5), 0.9, 3.1, z, zt, 'okladzina', barwa=BIEL); S.prost(x + s * 1.5 - 0.05, x + s * 1.5 + 0.05, 1.7, 2.3, z, zt, 'zloto')
        lampa(S, x - 0.3, x + 0.3, 1.7, 2.3, zt, zt + 0.7, ZIMNE, 1.6, 0.2)
    wolne = lambda x, y: ((x / 23) ** 2 + ((y - 2) / 13) ** 2) < 1; ogrod(S, prostokat(-24, 24, -21.5, -11.5, 2.5), z, los.pod('a'), 15, 5.0, wolne=wolne); ogrod(S, prostokat(-24, 24, 13.5, 21.5, 2.5), z, los.pod('b'), 14, 5.0, wolne=wolne, sciezka=False)


def petla_wieza(S, los, n=25):
    z = cokol(S, los); portal(S, 0, -23.4, 15, 12.4); hs = [3.9] * n; H = z + sum(hs) + 1.4
    wstega(S, zaokr([(-25.85, z + 1.4), (-15.6, z + 1.4), (-15.6, H), (15.6, H), (15.6, z + 1.4), (25.85, z + 1.4)], 8.5, 10), -7.5, 11.5, 1.4); mk = maska_xz(_strona(zaokr([(-15.6, z), (-15.6, H), (15.6, H), (15.6, z)], 8.5, 10), 0.8))
    for tyl, y in ((False, -6.3), (True, 10.3)):
        for x0, x1, c in ((-14.8, -2.2, 0), (2.2, 14.8, 1)): tafla(S, x0, x1, z, hs, y, los.pod('t', c), tyl, krok=3.0, pas_h=0.45, sw=swiatla(los, n, c), maska=mk)
        atrium(S, -2.2, 2.2, y - (0.0 if tyl else 0.5), z, H - 1.3, tyl, krok=2.2)
    for x in (-2.2, 2.2): S.prost(x - 0.22, x + 0.22, -7.3, -6.2, z, H - 1.3, 'okladzina', bez='dt', barwa=BIEL)
    for q in range(1, 5): S.prost(-14.3, 14.3, -6.9, -6.3, z + q * 19.5 - 0.35, z + q * 19.5 + 0.35, 'okladzina', bez='t', barwa=BIEL)
    for x, p in ((-15.6, False), (15.6, True)): okna_boku(S, x, -2.4, 6.4, z + 3 * 3.9, hs[3:-1], los, p, 0.7, zmax=H - 8.5)
    ladowisko(S, 0.0, 2.0, H, 8.4, 1.2); attyka(S, prostokat(-25.85, 25.85, -23.4, 23.4, 0), z, 0.9, 0.5)
    ogrod(S, prostokat(-24, 24, -21.5, -9.5, 2.5), z, los.pod('a'), 20, 5.0); ogrod(S, prostokat(-24, 24, 13.5, 21.5, 2.5), z, los.pod('b'), 14, 5.0, sciezka=False)


def wiazka_wieza(S, los):
    z = cokol(S, los); portal(S, 0, -23.4, 15, 12.4); attyka(S, prostokat(-25.85, 25.85, -23.4, 23.4, 0), z, 0.9, 0.5)
    for i, (x, y, R, n, d) in enumerate(((-8.6, 6.0, 10.4, 36, 'l'), (9.6, 5.2, 9.4, 29, 'o'), (1.4, -8.6, 8.8, 21, 'o'))):
        P = owal(x, y, R, R, 24); zt = szklo(S, P, z, [3.9] * n, los.pod('w', i), 0.4); zebra(S, P, z + 0.2, zt + 0.4, 1, 0.5, 0.26)
        gzyms(S, P, zt - 0.1, zt + 2.0, 0.75, zloto=True); pas(S, owal(x, y, R - 0.3, R - 0.3, 24), zt, zt + 2.0, 'okladzina', do_srodka=True, barwa=BIEL); plyta(S, P, zt + 0.3, 'dach', barwa=POSADZKA)
        for q in range(9, n - 2, 9): gzyms(S, P, z + q * 3.9 - 0.4, z + q * 3.9 + 0.4, 0.8)
        if d == 'l': ladowisko(S, x, y, zt + 0.3, 7.4, 1.9)
        else: ogrod(S, owal(x, y, R - 1.4, R - 1.4, 20), zt + 0.3, los.pod('o', i), 9, 4.6)
    ogrod(S, prostokat(-24, -10.5, -21.5, -7.0, 2.5), z, los.pod('a'), 9, 5.0, sciezka=False); ogrod(S, prostokat(13.0, 24, -21.5, -6.5, 2.5), z, los.pod('b'), 8, 5.0, sciezka=False); ogrod(S, prostokat(-24, 24, 17.8, 21.8, 1.8), z, los.pod('c'), 9, 4.6, sciezka=False)


# ------------------------------------------------------------------------------------------------ poziom 4: MEGA
def korona(S, los, wys=(238.0, 206.0, 178.0)):
    chodnik(S, 155.7, 155.7, 10.0); latarenki(S, 155.7, 155.7, 15); hs = [6.4, 5.2]; Z = prostokat(-73, 73, -73, 73, 30, 12); P = gesto(Z, 4.0); z = szklo(S, P, 0.14, hs, los.pod('c'), 0.4)
    gzyms(S, P, 6.1, 6.9, 0.9, zloto=True); attyka(S, P, z, 1.1, 0.7); plyta(S, P, z + 0.03, 'nawierzchnia', barwa=POSADZKA); portal(S, 0, -73, 24, 13.6, 1.3, 6.5, 3.0); R = 41.0
    kopula(S, owal(0, 0, 25, 25, 40), z + 1.0, 15, 8); bryla(S, owal(0, 0, 26.2, 26.2, 40), z, z + 1.1)
    for i in range(10):
        a = TAU * i / 10
        for j in range(8): s0, s1 = 1 - j / 8, 1 - (j + 1) / 8; S.pret((25 * s0 * math.cos(a), 25 * s0 * math.sin(a), z + 1.1 + 15 * (1 - s0 * s0)), (25 * s1 * math.cos(a), 25 * s1 * math.sin(a), z + 1.1 + 15 * (1 - s1 * s1)), 0.3, 'okladzina', barwa=BIEL)
    wieze = []
    for i, (kat, H) in enumerate(zip((PI / 2 + 0.32, PI + PI / 6 + 0.32, -PI / 6 + 0.32), wys)):
        cx, cy = R * math.cos(kat), R * math.sin(kat); T = obroc(soczewka(50, 25, 14), kat + PI / 2, cx, cy); ux, uy = math.cos(kat), math.sin(kat); tx, ty = -uy, ux
        g = lambda x, y, H=H, cx=cx, cy=cy, tx=tx, ty=ty, ux=ux, uy=uy: H - 14 + ((x - cx) * tx + (y - cy) * ty) / 25 * 14 + ((x - cx) * ux + (y - cy) * uy) * 0.35
        n = int((H + 6 - z) / 4.0) + 1; szklo(S, T, z, [4.0] * n, los.pod('w', i), 0.4, gora=g, pokoj=2); zebra(S, T, z + 0.2, H + 8, 1, 0.5, 0.26, gora=g); m = 14; wieze.append((cx, cy, kat))
        for q in range(m):
            a, b = T[q], T[q + 1]; c, d = T[(2 * m - q - 1) % (2 * m)], T[(2 * m - q) % (2 * m)]; S.quad((*a, g(*a)), (*b, g(*b)), (*c, g(*c)), (*d, g(*d)), 'dach-szklany', par=(3.6, max(0.5, math.dist(b, c)), max(1, int(math.dist(b, c) / 3))), los=(0.1, 0.1, 0.5), barwa=BIEL)
        krawedz_skosu(S, T, g, 2.0, 0.7)
        for q in (0, m):
            x, y = T[q]; s = 1 if q else -1; zt = g(x, y) + 7
            with S.obrot(kat + PI / 2, x, y, 0): S.prost(-1.7, 1.7, -1.3, 1.3, z, zt, 'okladzina', barwa=BIEL); S.prost(*((1.68, 1.8) if s > 0 else (-1.8, -1.68)), -0.4, 0.4, z, zt, 'zloto'); lampa(S, -0.4, 0.4, -0.4, 0.4, zt, zt + 0.9, ZIMNE, 1.8, 0.2)
    zr, n = 112.0, 72; O, I = owal(0, 0, 49.5, 49.5, n), owal(0, 0, 33.5, 33.5, n)          # wiszący pierścień: trzy piętra biur i park na dachu
    bryla_p = lambda za, zb, wy: (pas(S, odsun(O, wy), za, zb, 'okladzina', barwa=BIEL), pas(S, owal(0, 0, 33.5 - wy, 33.5 - wy, n), za, zb, 'okladzina', do_srodka=True, barwa=BIEL), pierscien(S, odsun(O, wy), owal(0, 0, 33.5 - wy, 33.5 - wy, n), zb, 'okladzina', barwa=BIEL), pierscien(S, odsun(O, wy), owal(0, 0, 33.5 - wy, 33.5 - wy, n), za, 'okladzina', dol=True, barwa=BIEL))
    bryla_p(zr, zr + 1.6, 1.4); q = szklo(S, O, zr + 1.6, [4.0] * 3, los.pod('p'), 0.4, sw=[1, 1, 1]); szklo(S, I[::-1], zr + 1.6, [4.0] * 3, los.pod('pw'), 0.4, sw=[1, 1, 1]); bryla_p(q, q + 1.6, 1.8)
    pas(S, odsun(O, 1.84), q + 0.5, q + 0.95, 'zloto'); pierscien_swiatla(S, owal(0, 0, 45, 45, n), owal(0, 0, 43, 43, n), zr - 0.04)
    for i, (cx, cy, kat) in enumerate(wieze):
        a0, a1 = kat + 0.62, kat + TAU / 3 - 0.62; k = 12
        ogrod(S, [(48.5 * math.cos(a0 + (a1 - a0) * j / k), 48.5 * math.sin(a0 + (a1 - a0) * j / k)) for j in range(k + 1)] + [(34.5 * math.cos(a1 - (a1 - a0) * j / k), 34.5 * math.sin(a1 - (a1 - a0) * j / k)) for j in range(k + 1)], q + 1.6, los.pod('pg', i), 22, 6.0, sciezka=False)
    # cokół: pawilony, ogrody, woda i szpalery między wieżami
    pawilon(S, -68, -34, -67, -50, z, los.pod('p1'), 2); pawilon(S, 34, 66, -67, -52, z, los.pod('p2'), 3, dach='swietliki'); pawilon(S, -69, -55, 24, 62, z, los.pod('p3'), 3); pawilon(S, 56, 69, 30, 60, z, los.pod('p4'), 2, dach='swietliki'); pawilon(S, 26, 50, 55, 68, z, los.pod('p5'), 2)
    ogrod(S, prostokat(-29, -13, -68, -56, 3), z, los.pod('g1'), 9, 6.0); ogrod(S, prostokat(13, 29, -68, -56, 3), z, los.pod('g2'), 9, 6.0); ogrod(S, owal(0, 45, 13, 9, 24), z, los.pod('g3'), 9, 6.0); ogrod(S, owal(-44, 47, 9, 14, 24), z, los.pod('g4'), 12, 6.0)
    ogrod(S, prostokat(58, 69, -40, 12, 4), z, los.pod('g5'), 18, 6.0, sciezka=False); ogrod(S, prostokat(-69, -61, -38, 12, 3.5), z, los.pod('g6'), 14, 6.0, sciezka=False); ladowisko(S, 6.0, 62.5, z, 7.6); ladowisko(S, -12.0, 62.5, z, 7.6)
    woda(S, prostokat(-9, 9, -52, -41, 4), z); woda(S, owal(45, 34, 7, 10, 24), z)
    szpaler(S, [(33 * math.cos(TAU * i / 26), 33 * math.sin(TAU * i / 26)) for i in range(26) if min(abs((TAU * i / 26 - w[2] + PI) % TAU - PI) for w in wieze) > 0.55], z, los.pod('s'), 5.4)


def brama(S, los, H=186.0):
    chodnik(S, 155.7, 103.7, 8.0); latarenki(S, 155.7, 103.7, 15); hs = [6.4, 5.2]; Z = prostokat(-74, 74, -48, 48, 14, 9); P = gesto(Z, 4.0); z = szklo(S, P, 0.14, hs, los.pod('c'), 0.4)
    gzyms(S, P, 6.1, 6.9, 0.9, zloto=True); attyka(S, P, z, 1.1, 0.7); plyta(S, P, z + 0.03, 'nawierzchnia', barwa=POSADZKA); portal(S, 0, -48, 26, 13.6, 1.3, 6.5, 3.0)
    xo, xi, zi, ri, y0, y1 = 62.0, 31.0, H - 38.0, 15.0, -17.5, 17.5; zc = zi - ri; nl = int(round((zc - z) / 3.9)); K = 16
    zew = zaokr([(-xo, zc), (-xo, H), (-xi + ri, H)], 26.0, 16); L = [0.0]
    for a, b in zip(zew, zew[1:]): L.append(L[-1] + math.dist(a, b))
    def na(s):
        s *= L[-1]; i = next((k for k in range(1, len(L)) if L[k] >= s - 1e-9), len(L) - 1); t = (s - L[i - 1]) / max(1e-9, L[i] - L[i - 1]); a, b = zew[i - 1], zew[i]; return (a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t)
    para = [((-xo, z + (zc - z) * i / nl), (-xi, z + (zc - z) * i / nl)) for i in range(nl)] + [(na(i / K), (-xi + ri - ri * math.cos(PI / 2 * i / K), zc + ri * math.sin(PI / 2 * i / K))) for i in range(K)]
    nm = 4; para += [((-xi + ri + (xi - ri) * i / nm, H), (-xi + ri + (xi - ri) * i / nm, zi)) for i in range(nm + 1)]; para += [((-a[0], a[1]), (-b[0], b[1])) for a, b in para[-2::-1]]; M = 9
    for tyl, y in ((False, y0), (True, y1)):
        ile = len(para) - 1; noga = nl + K // 2; sn = [swiatla(los, noga, ('n', tyl, q)) for q in (0, 1)]; sm = swiatla(los, M, ('m', tyl)); wn = [[pokoje(los.pod('pn', tyl, q, i), sn[q][i], 3) for i in range(noga)] for q in (0, 1)]; wm = [pokoje(los.pod('pm', tyl, j), sm[j], (ile - 2 * noga) // 3 + 1) for j in range(M)]
        for i in range(ile):
            (a, b), (c, d) = para[i], para[i + 1]; pion = i < noga or i >= ile - noga
            for j in range(M):
                f = lambda A, B, t: (A[0] + (B[0] - A[0]) * t, y, A[1] + (B[1] - A[1]) * t); s0, s1 = j / M, (j + 1) / M
                lo = (wn[0][i][j // 3] if i < noga else wn[1][ile - 1 - i][j // 3]) if pion else wm[j][(i - noga) // 3]
                # góra tafli (v = 1) ma leżeć pod sufitem: prawa noga idzie w dół, więc kolejność rogów się odwraca
                um = ((0, 0), (1, 0), (1, 1), (0, 1)) if i < noga else (((0, 1), (1, 1), (1, 0), (0, 0)) if pion else ((0, 1), (0, 0), (1, 0), (1, 1)))
                q = (f(a, b, s0), f(a, b, s1), f(c, d, s1), f(c, d, s0)); W, V = (math.dist(q[0], q[1]), math.dist(q[1], q[2])) if pion else (math.dist(q[1], q[2]), math.dist(q[0], q[1]))
                if tyl: q, um = q[::-1], um[::-1]
                S.wielokat(q, FASADA, um=um, par=(W, V, 2), los=lo, barwa=(0.55, 0.55, 0.53))
    wstega(S, [p for p, _ in para], y0 - 1.6, y1 + 1.6, 2.4); wstega(S, [q for _, q in para][::-1], y0 - 1.6, y1 + 1.6, 1.8)
    hsb = [3.9] * (nl - 1)
    for x, p in ((-xo, False), (xo, True)): okna_boku(S, x, -13.5, 13.5, z + 2, hsb, los, p, 0.6, 3.0)
    for x, p in ((-xi, True), (xi, False)): okna_boku(S, x, -13.5, 13.5, z + 8, hsb[2:], los.pod('wn'), p, 0.6, 3.0)
    for i in range(9): x = -14 + 3.5 * i; S.pd(x - 0.5, x + 0.5, -13, 13, zi - 0.04, 'swiatlo', barwa=CIEPLE, par=(0.7, 0.25, 0.0))
    ogrod(S, prostokat(-34, -9, -15, 15, 6, 6), H, los.pod('g1'), 30, 6.5); ogrod(S, prostokat(9, 34, -15, 15, 6, 6), H, los.pod('g2'), 30, 6.5); ladowisko(S, 0, 7.6, H, 7.6); ladowisko(S, 0, -8.4, H, 7.6)
    kopula(S, owal(0, 0, 24, 19, 40), z + 1.0, 15, 8); bryla(S, owal(0, 0, 25, 20, 40), z, z + 1.1)
    for i in range(10):
        a = TAU * i / 10
        for j in range(8): s0, s1 = 1 - j / 8, 1 - (j + 1) / 8; S.pret((24 * s0 * math.cos(a), 19 * s0 * math.sin(a), z + 1.1 + 15 * (1 - s0 * s0)), (24 * s1 * math.cos(a), 19 * s1 * math.sin(a), z + 1.1 + 15 * (1 - s1 * s1)), 0.3, 'okladzina', barwa=BIEL)
    pawilon(S, -70, -40, -44, -30, z, los.pod('p1'), 2); pawilon(S, 40, 70, -44, -30, z, los.pod('p2'), 3, dach='swietliki'); pawilon(S, -70, -44, 30, 44, z, los.pod('p3'), 3, dach='swietliki'); pawilon(S, 20, 48, 31, 44, z, los.pod('p4'), 2)
    for i, (x, y, a, b) in enumerate(((-26, -36, 10, 7), (26, -36, 10, 7), (-18, 36, 20, 7.5), (61, 36, 8, 8))): ogrod(S, owal(x, y, a, b, 28), z, los.pod('co', i), 9, 6.0, sciezka=i != 3)
    woda(S, prostokat(-11, 11, -36, -26, 4), z); ladowisko(S, 7.0, 37.0, z, 6.0); szpaler(S, [(s * 70.0, y) for s in (-1, 1) for y in range(-20, 24, 8)], z, los.pod('s'), 5.4); szpaler(S, [(x, y) for x in range(-24, 25, 12) for y in (-22.5, 23.5) if abs(x) > 11 or y > 0], z, los.pod('s2'), 5.0)


BUDUJ = dict(pracownie=pracownie, patio=patio, pierscien=pierscien_biur, rama=rama, atrium=atrium_biur, ogrod=ogrod_w_szkle, dziedziniec=dziedziniec, soczewka=soczewka_wieza, petla=petla_wieza, wiazka=wiazka_wieza, korona=korona, brama=brama)
