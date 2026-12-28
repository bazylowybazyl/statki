# -*- coding: utf-8 -*-
# BIURA TERRA NOVY, poziom 4: Korona (trzy wieże do 240 m i wiszący pierścień z parkiem) i Brama (186 m, przęsło z parkiem nad
# ogrodem zimowym). Oba stoją na niskiej szklanej podstawie z ogrodami, basenem i lądowiskami na dachu.
#
# Szerokość 117 m bierze się z dróg osiedla (`docs/miasto/DROGI-OSIEDLI.md`): budynek zajmuje całe miejsce między dwoma wjazdami
# w głąb strefy, a tam zostaje najczęściej 119 albo 131 m.
#
# Budynki są kilka razy większe od poprzednich, więc drzewa mają mniej liści, a meble stoją głównie tam, gdzie sięga wzrok:
# na dolnych piętrach (od ulicy) i na najwyższych (kamera patrzy z góry).
from modele3 import *          # noqa: F401,F403
from modele3 import ogrod_elewacji, basen_dachu, bryla_soczewki, zaludnij
from modele2 import hol
from pietra import Wysoki, SALA_JASNA, SALA_CIEMNA, PODLOGI, AKCENTY
from modele import lamana
from skorupa import soczewka, obroc, gesto, pierscien

HS = (6.4, 5.2); ZP = .14 + sum(HS)          # piętra podstawy i wysokość jej dachu


# ================================================================ podstawa na cały kwartał
def podstawa(b, X, Y, r, los, przerwa=10.2):
    """Szklane piętra dookoła, od frontu i od tyłu wysokie wejście w białym łuku. Zwraca wysokość dachu i szerokość wejścia."""
    S = b.S; P = gesto(prostokat(-X, X, -Y, Y, r, 2 if b.dal else 4), 10.6 if b.dal else 5.3); n = len(P); wol = lambda k, x, y: abs(x) < przerwa and abs(abs(y) - Y) < .3
    w = max(abs(p[0]) for i, p in enumerate(P) if any(wol(0, (p[0] + q[0]) / 2, (p[1] + q[1]) / 2) for q in (P[i - 1], P[(i + 1) % n])))
    b.pietra(P, .14, HS, pas_h=.5, glab=5.8, bialy=True, wysuw=.8, wolne=wol, sal=2, klucz='podstawa', zloto=(1,), gest=lambda k: .75); b.attyka(odsuniety(P, .8), ZP, .9, .7); h = ZP
    for tyl in (False, True):
        with b.pod_katem(PI if tyl else 0.0):
            l = los.pod('wejscie', tyl); z1 = h - .4; hol(b, -w, w, -Y + 1.2, -Y + 11.0, .2, z1, l.pod('hol'), 3, tyl=False); b.szyby(-w, w, .16, z1, -Y + 1.2, krok=w * 2 / 5, slup=2.0)
            b.f(((-w, -Y, h - .02), (w, -Y, h - .02), (w, -Y + 1.2, h - .02), (-w, -Y + 1.2, h - .02)), CIEPLE, na=DOL, moc=.16, dzien=.4); [b.f(((s * w, -Y - .1, .2), (s * w, -Y + 11, .2), (s * w, -Y + 11, z1), (s * w, -Y - .1, z1)), miesz(BIEL, MORSKI, .2), na=(-s, 0, 0)) for s in (-1, 1)]
            wstega(S, lamana([(-w - 1.0, .14), (-w - 1.0, h + 1.7), (w + 1.0, h + 1.7), (w + 1.0, .14)], [0, 5.5, 5.5, 0], 2 if b.dal else 8), -Y - 3.0, -Y + .9, 1.15); b.wejscie(0, -Y + 1.2, 7.0, 4.2, 4.0); [b.lampa(x, -Y - .6, h - 1.2, 11.0, 2.0, 1) for x in (-5, 5)]
    return ZP, w


def obrzeze(b, X, Y, w, los):
    """Chodnik dookoła: rabaty z drzewami przy krawężniku, ławki i lampy, przerwa przy wejściach."""
    for nr, (kat, dl, gl) in enumerate(((0.0, X, Y), (PI / 2, Y, X), (PI, X, Y), (-PI / 2, Y, X))):
        with b.pod_katem(kat):
            m = max(3, int(dl / 14)); m += m % 2 == 0          # nieparzyście: środkowe pole wypada na wejściu
            for i in range(m):
                c = -dl + 2 * dl * (i + .5) / m; r = dl / m - 2.0
                if nr % 2 == 0 and abs(c) < w + 4: continue
                l = los.pod('rab', nr, i); b.rabata(c - r, c + r, -gl + 1.2, -gl + 2.6, l, 2, 6.0, 1.45, kwiat=(KORAL, None, ROZ, (.80, .74, .62), MIOD)); b.lawka(c + r + 1.0, -gl + 1.9, PI / 2, 1.3); b.kinkiet(c + r + 1.8, -gl + .5, .14, .95); [b.osoba(l.u(c - r, c + r), -gl + l.u(3.1, 4.0), .16, l.wybor((0.0, PI)), l.pod('o', e), idzie=True) for e in range(2)]


def ogrod_zimowy(b, x, y, A, B, z, h, los):
    """Szklana kopuła nad ogrodem: staw ze światłem, ścieżka, drzewa, palmy i ludzie."""
    n = 14 if b.dal else 36; P = owal(x, y, A, B, n); b.attyka(odsuniety(P, .9), z, 1.1, .9, dach=False); O = lambda k: owal(x, y, A * k, B * k, n)
    b.f([(*p, z + .06) for p in P], (.10, .225, .042), na=GORA); W, V = O(.70), O(.56); [b.f(((*W[i], z + .10), (*W[(i + 1) % n], z + .10), (*V[(i + 1) % n], z + .10), (*V[i], z + .10)), LASTRYKO, na=GORA) for i in range(n)]
    s, t = O(.26), O(.30); b.f([(*p, z + .30) for p in s], (.04, .44, .50), na=GORA, moc=.22, dzien=.4, z=1.0); [b.f(((*t[i], z + .34), (*t[(i + 1) % n], z + .34), (*s[(i + 1) % n], z + .34), (*s[i], z + .34)), BIEL, na=GORA) for i in range(n)]; [b.scianka(t[i], t[(i + 1) % n], z, z + .34, BIEL) for i in range(n)]
    for i in range(9): a = TAU * i / 9 + .2; k = .86 if i % 3 else .43; b.drzewo(x + A * k * math.cos(a), y + B * k * math.sin(a), z + .1, min(h * (1 - k * k) - .8, los.pod('h', i).u(5.4, 7.2)) if k > .8 else 6.6, 2.1, los.pod('d', i))
    for i in range(6 if b.dal else 26): l = los.pod('k', i); a = l.u(0, TAU); k = l.wybor((.36, .47, .78, .92)); b.krzew(x + A * k * math.cos(a), y + B * k * math.sin(a), z + .05, l.u(.6, .9), l.u(.7, 1.1), l, lisci=9, kwiat=(KORAL, None, ROZ, MIOD, None)[i % 5])
    for i in range(12): l = los.pod('o', i); a = TAU * i / 12 + l.u(0, .4); b.osoba(x + A * .63 * math.cos(a), y + B * .63 * math.sin(a), z + .12, a + PI / 2 * l.wybor((-1, 1)), l, idzie=i % 3 > 0)
    [b.lampa(x + A * .6 * math.cos(TAU * i / 7), y + B * .6 * math.sin(TAU * i / 7), z + 4.0, 13.0, 3.0, 1) for i in range(7)]; b.lampa(x, y, z + 1.4, 9.0, 2.0, 1); [b.kula(x + A * .55 * math.cos(TAU * i / 8), y + B * .55 * math.sin(TAU * i / 8), z + h * (1 - .55 ** 2) - 1.6, .30, JASNE, .42, 4) for i in range(0 if b.dal else 8)]
    b.kopula(O(1.0), z + 1.0, h, 5)


def pole(b, rodz, x0, x1, y0, y1, z, los, *r):
    """Jedno pole programu dachu."""
    if rodz == 'ogrod': b.ogrod(x0, x1, y0, y1, z, los, *(r or (4, 5.8)))
    elif rodz == 'taras': b.taras(x0, x1, y0, y1, z, los, *(r or (6, True)))
    elif rodz == 'basen': basen_dachu(b, x0, x1, y0, y1, z, los)
    elif rodz == 'slonce': b.slonce(x0, x1, y0, y1, z, los)
    elif rodz == 'ladowisko': b.ladowisko((x0 + x1) / 2, (y0 + y1) / 2, z, min(x1 - x0, y1 - y0) / 2, los)


# ================================================================ 11. KORONA
def w_luku(b, rodz, r0, r1, a0, a1, z, los):
    """Pole na dachu wiszącego pierścienia: ogród ze ścieżką, taras pod parasolami albo basen."""
    n = 5 if b.dal else 14; A = [a0 + (a1 - a0) * i / n for i in range(n + 1)]; Q = lambda r, a: (r * math.cos(a), r * math.sin(a)); L = lambda p, q, zz, k, **kw: [b.f(((*Q(p, A[i]), zz), (*Q(p, A[i + 1]), zz), (*Q(q, A[i + 1]), zz), (*Q(q, A[i]), zz)), k[i % len(k)], na=GORA, **kw) for i in range(n)]; rm = (r0 + r1) / 2; dl = rm * (a1 - a0)
    if rodz == 'ogrod':
        b.trawnik([Q(r1, a) for a in A] + [Q(r0, a) for a in A[::-1]], z, .4); f = los.u(0, 6); R = lambda a: rm + (r1 - r0) * .20 * math.sin((a - a0) / (a1 - a0) * 8 + f); zt = z + .34
        [b.f(((*Q(R(A[i]) - .8, A[i]), zt), (*Q(R(A[i + 1]) - .8, A[i + 1]), zt), (*Q(R(A[i + 1]) + .8, A[i + 1]), zt), (*Q(R(A[i]) + .8, A[i]), zt)), LASTRYKO, na=GORA) for i in range(n)]
        for i in range(max(6, int(dl / 4.6))): l = los.pod('d', i); a = a0 + (a1 - a0) * (i + .5) / max(6, int(dl / 4.6)); s = 1 if i % 2 else -1; b.drzewo(*Q(max(r0 + 1.8, min(r1 - 1.8, R(a) + s * l.u(3.0, 4.6))), a), zt, l.u(5.0, 6.6), 2.0, l)
        for i in range(5 if b.dal else 22): l = los.pod('k', i); a = l.u(a0 + .03, a1 - .03); s = l.wybor((-1, 1)); b.krzew(*Q(max(r0 + .9, min(r1 - .9, R(a) + s * l.u(1.4, 5.0))), a), zt - .03, l.u(.6, .9), l.u(.7, 1.0), l, lisci=9, kwiat=(KORAL, None, ROZ, MIOD, None)[i % 5])
        for i in range(7): l = los.pod('o', i); a = l.u(a0 + .05, a1 - .05); b.osoba(*Q(R(a), a), zt + .02, a + PI / 2 * l.wybor((-1, 1)), l, idzie=True)
        for i in range(4): a = a0 + (a1 - a0) * (i + .5) / 4; b.kinkiet(*Q(R(a) + 1.3, a), z + .3, .9, 4.0)
    else:
        L(r0, r1, z + .03, (DESKA, DESKA2)); w = 0.0
        if rodz == 'basen':
            p, q = r0 + 4.2, r1 - 2.4; d = .05; B = [a0 + d + (a1 - a0 - 2 * d) * i / n for i in range(n + 1)]; b.f([(*Q(q, a), z + .26) for a in B] + [(*Q(p, a), z + .26) for a in B[::-1]], (.04, .44, .50), na=GORA, moc=.22, dzien=.4, z=1.0)
            for u, v in ((q, q + .45), (p - .45, p)): [b.f(((*Q(u, B[i]), z + .30), (*Q(v, B[i]), z + .30), (*Q(v, B[i + 1]), z + .30), (*Q(u, B[i + 1]), z + .30)), BIEL, na=GORA) for i in range(n)]
            for r, od in ((q + .45, 1), (p - .45, -1)): [b.scianka(*((Q(r, B[i]), Q(r, B[i + 1])) if od > 0 else (Q(r, B[i + 1]), Q(r, B[i]))), z, z + .30, BIEL) for i in range(n)]
            [b.lampa(*Q((p + q) / 2, a0 + (a1 - a0) * (i + .5) / 3), z + 1.4, 7.0, 2.0, 1) for i in range(3)]; w = p - r0
        m = max(3, int(dl / 5.0))
        for i in range(m):
            l = los.pod('s', i); a = a0 + (a1 - a0) * (i + .5) / m; b.stolik(*Q(r0 + 2.2, a), z + .04, l, (KORAL, MIOD, MORSKI)[i % 3], 2)
            if rodz == 'taras': b.stolik(*Q(r1 - 2.6, a + .02), z + .04, l.pod(2), (MORSKI, KORAL, MIOD)[i % 3], 2); (b.donica(*Q(rm, a), z + .03, l.pod('do'), 2.4, .9, a + PI / 2, .6, KORAL) if i % 2 else None)
        for r in (r0 + .6, r1 - .6): b.girlanda([Q(r, a) for a in A[::2 if not b.dal else 1]], z + 2.7, 2.6, .3, 1.3)


def wiszacy_pierscien(b, zr, r0, r1, w_wiezy, luki, los):
    """Trzy piętra biur zawieszone między wieżami, na dachu park. `w_wiezy(x, y, zapas)` — czy punkt leży w wieży."""
    S = b.S; n = 30 if b.dal else 60; O, I = owal(0, 0, r1, r1, n), owal(0, 0, r0, r0, n); hp = 3.9; zp = zr + 1.5; zd = zp + 3 * hp
    for K, Q, kl in ((O, owal(0, 0, r1 - 4.8, r1 - 4.8, n), 'pz'), (I[::-1], owal(0, 0, r0 + 4.8, r0 + 4.8, n)[::-1], 'pw')): b.pietra(K, zp, [hp] * 3, pas_h=.42, wnetrze=Q, sal=2, klucz=kl, wolne=lambda k, x, y: w_wiezy(x, y, .2), gest=lambda k: .8)
    for za, zb, wy in ((zr, zp + .1, 1.3), (zd, zd + 1.5, 1.6)):          # białe obręcze pod i nad oknami
        E, F = owal(0, 0, r1 + wy, r1 + wy, n), owal(0, 0, r0 - wy, r0 - wy, n); G, J = owal(0, 0, r1 - .4, r1 - .4, n), owal(0, 0, r0 + .4, r0 + .4, n)
        for i in range(n):
            j = (i + 1) % n
            for U, V, s in ((E, G, 1), (F, J, -1)):
                if w_wiezy(*U[i], .5) and w_wiezy(*U[j], .5): continue
                p, q, u, v = (U[i], U[j], V[i], V[j]) if s > 0 else (U[j], U[i], V[j], V[i]); S.wielokat(((*p, za), (*q, za), (*q, zb), (*p, zb)), 'okladzina', barwa=BIELA); S.wielokat(((*p, zb), (*q, zb), (*v, zb), (*u, zb)), 'okladzina', barwa=BIELA)
                if za > zr: S.wielokat(((*v, za + .9), (*u, za + .9), (*u, zb), (*v, zb)), 'okladzina', barwa=BIELA); (None if b.dal else [S.wielokat(((*(c * (1 + s * .03 / math.hypot(*p)) for c in p), za + .55), (*(c * (1 + s * .03 / math.hypot(*q)) for c in q), za + .55), (*(c * (1 + s * .03 / math.hypot(*q)) for c in q), za + .85), (*(c * (1 + s * .03 / math.hypot(*p)) for c in p), za + .85)), 'zloto')])
    pierscien(S, owal(0, 0, r1 + .1, r1 + .1, n), owal(0, 0, r0 - .1, r0 - .1, n), zd + .9, 'dach', barwa=(1.32, 1.28, 1.18)); pierscien(S, owal(0, 0, r1 + 1.2, r1 + 1.2, n), owal(0, 0, r0 - 1.2, r0 - 1.2, n), zr, 'okladzina', dol=True, barwa=BIELA)
    if not b.dal: A, B = owal(0, 0, 42.4, 42.4, n), owal(0, 0, 40.8, 40.8, n); [b.f(((*A[i], zr - .04), (*A[(i + 1) % n], zr - .04), (*B[(i + 1) % n], zr - .04), (*B[i], zr - .04)), CIEPLE, na=DOL, moc=.34, dzien=.3) for i in range(n) if not w_wiezy(*A[i], .2)]
    for i, (rodz, a0, a1) in enumerate(luki): w_luku(b, rodz, r0 + 1.2, r1 - 1.2, a0, a1, zd + .9, los.pod('luk', i))


KORONA_OGRODY = (((7, 3, 3, 4), (20, 3, 13, 4), (34, 3, 2, 4), (43, 3, 14, 4)), ((5, 3, 12, 4), (18, 3, 4, 4), (36, 3, 13, 4)), ((9, 3, 2, 4), (17, 3, 14, 4), (32, 3, 4, 4)))
KORONA_DACH = (('ogrod', -51, -14, -70, -53, 7, 6.2), ('basen', 14, 51, -70, -55), ('ogrod', 14, 51, -52, -40, 5, 6.0), ('taras', -51, -12, 55, 70, 9, True), ('ogrod', 13, 51, 51, 70, 7, 6.2), ('ladowisko', 34, 50, 29, 45), ('slonce', -51, -43, -6, 24),
               ('ogrod', -51, -40, 34, 52, 3, 6.0), ('taras', 40, 51, -37, -19, 3, True))


def korona(b, pieter=(57, 49, 42), lustro=1, luki=('ogrod', 'basen', 'taras')):
    """Trzy wieże-soczewki w wieńcu; ich skośne szczyty rosną dookoła jak korona. W połowie spina je pierścień z parkiem na dachu."""
    S, los = b.S, b.los; b.lekkie = .6; b.dzialka(117.0, 155.0); z, w = podstawa(b, 54.0, 73.0, 12.0, los.pod('podstawa')); obrzeze(b, 58.5, 77.5, w, los.pod('obrzeze')); R = 41.0; wieze = []; sg = lustro; ox = -3.0 * sg
    for i, (k0, pt) in enumerate(zip((PI / 2, PI + PI / 6, -PI / 6), pieter)):
        kat = k0 + .32 if sg > 0 else PI - k0 - .32; cx, cy = ox + R * math.cos(kat), R * math.sin(kat); wieze.append((cx, cy, kat))
        with b.pod_katem(kat + PI / 2, cx, cy): bryla_soczewki(b, los.pod('w', i), z, pt, KORONA_OGRODY[i], sg, 50.0, 25.0, 0.0, 10, 28.0, 7, 2, lambda k, pt=pt: .44 if k < 5 or k > pt - 14 else .13, 'w%d' % i, 5.0)
    Rs = (25 * 25 + 12.5 * 12.5) / 25.0
    def w_wiezy(x, y, zapas=0.0, na=False):
        for cx, cy, kat in wieze:
            dx, dy = x - cx, y - cy; u = -dx * math.sin(kat) + dy * math.cos(kat); v = dx * math.cos(kat) + dy * math.sin(kat); q = min(25.0, abs(u))
            if abs(u) < 25 - zapas * 2 and abs(v) < math.sqrt(Rs * Rs - q * q) - (Rs - 12.5) - zapas: return True
        return False
    ksz = sorted((k % TAU for _, _, k in wieze)); L = [(q, a + .66, (ksz[(i + 1) % 3] + (TAU if i == 2 else 0)) - .66) for i, (a, q) in enumerate(zip(ksz, luki))]; 
    with b.pod_katem(0.0, ox): wiszacy_pierscien(b, 112.0, 33.5, 49.5, lambda x, y, zapas=0.0: w_wiezy(x + ox, y, zapas), L, los.pod('pierscien')); ogrod_zimowy(b, 0, 0, 24.0, 24.0, z, 15.0, los.pod('kopula'))
    D = [q if sg > 0 else (q[0], -q[2], -q[1], *q[3:]) for q in KORONA_DACH]
    for i, q in enumerate(D): pole(b, *q[:5], z, los.pod('dach', i), *q[5:])
    zaludnij(b, -51, 51, -70, 70, z, [q[1:5] for q in D] + [lambda x, y, r: math.hypot(x - ox, y) < 25.6 + r, lambda x, y, r: any(w_wiezy(x + (r + .8) * math.cos(TAU * i / 8), y + (r + .8) * math.sin(TAU * i / 8)) for i in range(8)) or w_wiezy(x, y)], los.pod('wypelnienie'), 24)


# ================================================================ 12. BRAMA
BRAMA_DACH = (('ogrod', -51, -14, -43, -22, 7, 6.2), ('ogrod', 14, 51, -43, -22, 7, 6.2), ('basen', -28, 0, 27, 43), ('taras', 3, 28, 27, 43, 6, True), ('ogrod', 31, 51, 22, 43, 5, 6.2), ('ogrod', -51, -31, 22, 43, 5, 6.2))


def brama(b, przeslo=('ogrod', 'ladowiska', 'ogrod'), lustro=1):
    """Biały łuk na cały kwartał: dwie nogi po trzydzieści pięter i przęsło biur z parkiem na dachu. Pod łukiem stoi ogród zimowy."""
    S, los = b.S, b.los; b.lekkie = .6; b.dzialka(117.0, 103.7); z, w = podstawa(b, 54.0, 47.0, 12.0, los.pod('podstawa')); obrzeze(b, 58.5, 51.85, w, los.pod('obrzeze')); hp = 3.9; nl, nk, nb = 31, 4, 9; N = nl + nk + nb; sg = lustro
    y0, y1, ob, ib, XO, XI, RO, RI = -17.5, 17.5, 2.4, 1.8, 52.0, 25.0, 24.0, 15.6; zi = z + (nl + nk) * hp - 1.5; H = z + N * hp + ob; zc, zo = zi - RI, H - RO
    wstega(S, lamana([(-XO, z), (-XO, H), (XO, H), (XO, z)], [0, RO, RO, 0], 4 if b.dal else 14), y0 - 1.6, y1 + 1.6, ob); wstega(S, lamana([(XI, z), (XI, zi), (-XI, zi), (-XI, z)], [0, RI, RI, 0], 3 if b.dal else 10), y0 - 1.6, y1 + 1.6, ib)
    lewy = lambda q: -XO + ob - .8 if q <= zo else -XO + RO - math.sqrt(max(0.0, (RO - ob + .8) ** 2 - (q - zo) ** 2)); prawy = lambda q: -XI - ib + .8 if q <= zc else -XI + RI - math.sqrt(max(0.0, (RI + ib - .8) ** 2 - (q - zc) ** 2)); d = 2 if b.dal else 1
    G = [-50.4 + 24.4 * i / 6 for i in range(0, 7, d)]; G = G + [-26 + 52 * i / 12 for i in range(d, 12, d)] + [-x for x in G[::-1]]; windy = (-36.17, 36.17)          # szyb wind w czwartym polu nogi
    noc = {q: b.noc_pieter(N, 5, 'noga%d' % q) for q in (-1, 0, 1)}; og = [(6, 3, -50.4, -38.2, -1), (15, 3, 38.2, 50.4, -1), (24, 3, -50.4, -38.2, -1), (9, 3, 38.2, 50.4, 1), (19, 3, -50.4, -38.2, 1), (nl + nk + 1, 3, -13.0, 13.0, -1), (nl + nk + 3, 3, -13.0, 13.0, 1)]; og = [(k, h, *sorted((sg * p, sg * q)), s) for k, h, p, q, s in og]
    ktora = lambda x: -1 if x < -XI else 1 if x > XI else 0
    for k in range(N):
        za, zb = z + k * hp, z + (k + 1) * hp; most = k >= nl + nk; T = [(lewy(za), -lewy(za), lewy(zb), -lewy(zb))] if most else [(lewy(za), prawy(za), lewy(zb), prawy(zb)), (-prawy(za), -lewy(za), -prawy(zb), -lewy(zb))]; ton = PODLOGI[los.pod('ton', k // 3).i(0, len(PODLOGI) - 1)][k % 2]; cie = los.pod('cieplo', k).szansa(.68)
        for la, ra, lb, rb in T:
            if b.dal: u_, v_ = max(la, lb), min(ra, rb); [b.f(((u_, y, zb - .02), (v_, y, zb - .02), (v_, y - s * 5.4, zb - .02), (u_, y - s * 5.4, zb - .02)), SUFIT, na=DOL, moc=0.0) for y, s in ((y0, -1), (y1, 1))]          # sufit rzuca cień
            E = [(la, lb)] + [(x, x) for x in G if max(la, lb) + 1.0 < x < min(ra, rb) - 1.0] + [(ra, rb)]
            for i, ((p0, q0), (p1, q1)) in enumerate(zip(E, E[1:])):
                xm = (max(p0, q0) + min(p1, q1)) / 2; nr = ktora(xm)
                for y, s in ((y0, -1), (y1, 1)):
                    l = los.pod('pole', k, round(xm), s)
                    if any(a <= k < a + h and s == t and c - .3 < xm < e + .3 for a, h, c, e, t in og): continue
                    W = ((p0, za + .42), (p1, za + .42), (q1, zb), (q0, zb)) if s < 0 else ((p1, za + .42), (p0, za + .42), (q0, zb), (q1, zb)); b.pas_stropu((W[0][0], y), (W[1][0], y), (W[0][0], y), (W[1][0], y), za, za + .42, True, 0.0, False)
                    a_, b_ = min(p0, q0), max(p1, q1); u = lambda x: (x - a_) / (b_ - a_) if s < 0 else (b_ - x) / (b_ - a_); b.szyba([(x, y, h) for x, h in W], b_ - a_, hp - .42, max(1, round((b_ - a_) / 1.6)), um=[(u(x), 0 if j < 2 else 1) for j, (x, _) in enumerate(W)])
                    x_, w_ = max(p0, q0), min(p1, q1)
                    if w_ - x_ < 1.0: continue
                    c, e = ((x_, y), (w_, y)) if s < 0 else ((w_, y), (x_, y)); g = 5.4 * -s; pal = noc[nr][k][int((xm + XO) / 5) % 5]
                    if not most and any(abs(xm - v) < 1.6 for v in windy) and nr and not b.dal:          # szyb wind: jasna wnęka przez całą nogę
                        b.f(((*c, za + .42), (*e, za + .42), (e[0], e[1] + g * .5, za + .42), (c[0], c[1] + g * .5, za + .42)), JASNY, na=GORA, moc=.10, dzien=.7); b.f(((c[0], c[1] + g * .5, za), (e[0], e[1] + g * .5, za), (e[0], e[1] + g * .5, zb), (c[0], c[1] + g * .5, zb)), miesz(BIEL, MORSKI, .35), na=(0, s, 0), moc=.12, dzien=.7); xx = (x_ + w_) / 2
                        [b.f(((xx + q - .07, y + g * .47, za), (xx + q + .07, y + g * .47, za), (xx + q + .07, y + g * .47, zb), (xx + q - .07, y + g * .47, zb)), JASNE, na=(0, s, 0), moc=.34, dzien=.3) for q in (-1.5, 1.5)]
                        if (k * 7 + (s > 0) * 3) % 11 == 0: b.prost(xx - 1.05, xx + 1.05, min(y + g * .2, y + g * .44), max(y + g * .2, y + g * .44), za + .5, za + 2.9, JASNE, moc=.24, dzien=.6, bez='')
                        continue
                    b.pole_sali(c, e, (c[0], c[1] + g), (e[0], e[1] + g), za + .42, zb - .02, pal, l, ton, meble=l.pod('m').u() < (.62 if k < 5 or k > nl + nk else .30), sciana=AKCENTY[los.pod('sc', k, int(xm // 14)).i(0, len(AKCENTY) - 1)], cieplo=cie)
    if b.dal:          # szyby wind w bryle dalekiej: pola fasady są tu szersze, więc jasny pas biegnie jednym kawałkiem przez całą nogę
        for v in windy:
            for y, s in ((y0, -1), (y1, 1)):
                pas = lambda x0_, x1_, wgl, bar, moc, dz: b.f(((x0_, y - s * wgl, z + .42), (x1_, y - s * wgl, z + .42), (x1_, y - s * wgl, z + (nl + nk) * hp), (x0_, y - s * wgl, z + (nl + nk) * hp)), bar, na=(0, s, 0), moc=moc, dzien=dz)
                pas(v - 1.95, v + 1.95, 2.7, miesz(BIEL, MORSKI, .35), .12, .7); [pas(v + q - .09, v + q + .09, 2.5, JASNE, .34, .3) for q in (-1.5, 1.5)]
    for i, (k, h, p, q, s) in enumerate(og):
        X_ = [x for x in G if p - .3 <= x <= q + .3]; X_ = X_ if len(X_) > 1 else [p, q]; X_ = X_ if s < 0 else X_[::-1]; y = y0 if s < 0 else y1; ogrod_elewacji(b, [(x, y) for x in X_], [(x, y - s * 5.2) for x in X_], 0, len(X_) - 1, z + k * hp + .45, z + (k + h) * hp, los.pod('og', i), h, drzew=max(2, int((q - p) / 4.6)))
    for k in range(2, nl):          # boki nóg: długie okna w białej ścianie
        for x, pr in ((-XO, False), (XO, True), (-XI, True), (XI, False)):
            if k < 4 and abs(x) == XI: continue
            [b.okna(x, c - 6.2, c + 6.2, z + k * hp + 1.3, z + k * hp + 3.3, pr, 1.8) for c in (-8.4, 8.4)]
    for s in (-1, 1):          # środkiem boku: od drogi pionowy ogród, od strony ogrodu zimowego linia światła
        with b.pod_katem(PI / 2 * s, s * (XO + .32), 0.0): b.zielona_sciana(-1.7, 1.7, 0.0, z + 3, zo - 2, los.pod('pion', s), -1)
        x = s * (XI - .05); b.f(((x, -.22, z + 4), (x, .22, z + 4), (x, .22, zc - 1), (x, -.22, zc - 1)), JASNE, na=(-s, 0, 0), moc=.34, dzien=.3)
    for i, rodz in enumerate(przeslo):          # park na przęśle
        x0, x1 = ((-27.5, -10.5), (-9.0, 9.0), (10.5, 27.5))[i]; l = los.pod('gora', i)
        if rodz == 'ladowiska': [b.ladowisko(0, s * 9.0, H, 8.0, l.pod(s)) for s in (-1, 1)]
        elif rodz == 'basen': basen_dachu(b, x0, x1, -17.5, 1.0, H, l); b.taras(x0, x1, 3.0, 17.5, H, l.pod('t'), 6, True)
        else: b.ogrod(x0, x1, -17.5, 17.5, H, l, 8, 6.2)
    if not b.dal:
        for i in range(9): x = -14 + 3.5 * i; b.f(((x - .5, -13, zi - .04), (x + .5, -13, zi - .04), (x + .5, 13, zi - .04), (x - .5, 13, zi - .04)), CIEPLE, na=DOL, moc=.34, dzien=.3)
    ogrod_zimowy(b, 0, 0, 19.0, 16.0, z, 11.0, los.pod('kopula')); D = [q if sg > 0 else (q[0], -q[2], -q[1], *q[3:]) for q in BRAMA_DACH]
    for i, q in enumerate(D): pole(b, *q[:5], z, los.pod('dach', i), *q[5:])
    zaludnij(b, -51, 51, -44, 44, z, [q[1:5] for q in D] + [(-XO - 1, -XI + 1, -19.6, 19.6), (XI - 1, XO + 1, -19.6, 19.6), lambda x, y, r: (x / (20.4 + r)) ** 2 + (y / (17.4 + r)) ** 2 < 1], los.pod('wypelnienie'), 16)


MODELE4 = {
    'tn-bn-117x155-w-z1': (korona, dict(), (117.0, 155.0), 'w', (6.4, 3.9), 59, False, (138000, 26000)),
    'tn-bn-117x155-w-z2': (korona, dict(pieter=(51, 57, 44), lustro=-1, luki=('taras', 'ogrod', 'basen')), (117.0, 155.0), 'w', (6.4, 3.9), 59, False, (138000, 26000)),
    'tn-bx-117x104-w-z1': (brama, dict(), (117.0, 103.7), 'w', (6.4, 3.9), 46, False, (105000, 16000)),
    'tn-bx-117x104-w-z2': (brama, dict(przeslo=('ogrod', 'basen', 'ogrod'), lustro=-1), (117.0, 103.7), 'w', (6.4, 3.9), 46, False, (105000, 16000)),
}
