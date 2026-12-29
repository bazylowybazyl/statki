# -*- coding: utf-8 -*-
# OGRODY REZYDENCJI: posesja zawsze wypełnia całą działkę. Dom z `modele_rez.py` stoi w jednej części, a resztę zajmuje ogród:
# kort do padla, oranżeria, staw, sad wiśniowy, pergola ze stołem, szachy, altana, kanał z fontannami, a na najdłuższej działce dom gościnny.
# Mur, brama i schody obejmują całą działkę (`posesja_calosc`), więc po bokach nie zostaje goły pas gruntu.
from modele_rez import *          # noqa: F401,F403
from modele_rez import dom_z, willa_s, willa_m, palac

Z = .12; KORT, LINIA, SIATKA, ZWIR = (.030, .115, .250), (.80, .80, .76), (.10, .12, .13), (.50, .46, .38)
WISNIA = dict(ciemna=(.38, .12, .18), jasna=(.80, .47, .55)); GLAZY = ((.46, .45, .42), (.38, .37, .35), (.55, .53, .49)); KWIATY = (KORAL, None, ROZ, MIOD, None, (.80, .74, .62))


# ================================================================ części ogrodu
def drzewa(b, pkt, los, H=5.6, R=1.9, wisnie=()):
    """Drzewa w podanych miejscach; numery z `wisnie` kwitną na różowo i są niższe."""
    for i, (x, y) in enumerate(pkt): l = los.pod('dr', i); w = i in wisnie; b.drzewo(x, y, Z, (H * .82 if w else H) * l.u(.9, 1.12), R * (.92 if w else 1) * l.u(.94, 1.06), l, **(WISNIA if w else {}))


def krzewy(b, pkt, los): [b.krzew(x, y, Z - .02, .78, 1.0, los.pod('kr', i), kwiat=KWIATY[i % 6]) for i, (x, y) in enumerate(pkt)]
def swiatla(b, pkt): [b.kinkiet(x, y, Z, .85, 4.0) for x, y in pkt]
def goscie(b, pkt, los): [b.osoba(x, y, Z + .04, k, los.pod('gosc', i), idzie=i % 3 != 2) for i, (x, y, k) in enumerate(pkt)]
def cyprysy(b, pkt, los, H=6.0): [b.cyprys(x, y, Z, H * los.pod('ch', i).u(.92, 1.06), los.pod('cy', i)) for i, (x, y) in enumerate(pkt)]


def kort(b, x, y, los, kat=0.0):
    """Kort do padla 10 × 20 m: niebieska nawierzchnia, siatka, szklane ściany na końcach, cztery maszty ze światłem i gracze."""
    with b.pod_katem(kat, x, y):
        S = b.S; g = .10 if b.dal else .045; b.obramowanie(prostokat(-5, 5, -10, 10), Z + .03, .42, .03, MARMUR2); b.f(((-5, -10, Z + .04), (5, -10, Z + .04), (5, 10, Z + .04), (-5, 10, Z + .04)), KORT, na=GORA)
        for x0, x1, y0, y1 in ((-4.95, 4.95, -6.95 - g, -6.95 + g), (-4.95, 4.95, 6.95 - g, 6.95 + g), (-g, g, -6.85, 6.85)): b.f(((x0, y0, Z + .055), (x1, y0, Z + .055), (x1, y1, Z + .055), (x0, y1, Z + .055)), LINIA, na=GORA)
        for d in (-1, 1): p, q = ((-5, .02 * d), (5, .02 * d))[::-d]; b.scianka(p, q, Z + .10, Z + .88, SIATKA); b.scianka(p, q, Z + .88, Z + .95, LINIA)
        for s in (-1, 1):          # szkło: końce i załamane boki
            for i in range(1 if b.dal else 5):
                n = 1 if b.dal else 5; u, v = -5 + 10 * i / n, -5 + 10 * (i + 1) / n; u, v = (u, v) if s < 0 else (v, u); b.szyba(((u, 10 * s, Z + .04), (v, 10 * s, Z + .04), (v, 10 * s, Z + 3.0), (u, 10 * s, Z + 3.0)), abs(v - u), 2.96, 1)
            for t in (-1, 1):
                for y0, y1, h in ((10, 8, 3.0), (8, 6, 2.0)): p, q = (t * y0, t * y1)[::-s * t]; b.szyba(((5 * s, p, Z + .04), (5 * s, q, Z + .04), (5 * s, q, Z + h), (5 * s, p, Z + h)), 2.0, h - .04, 1)
                if not b.dal: [S.prost(5 * s - .05, 5 * s + .05, t * w - .05, t * w + .05, Z, Z + 3.9, 'grafit') for w in (9.95, 8.0)]; S.prost(5 * s - .04, 5 * s + .04, *sorted((t * 8, t * 10)), Z + 3.82, Z + 3.9, 'grafit', bez='')
            if not b.dal: S.prost(-5, 5, 10 * s - .04, 10 * s + .04, Z + 3.82, Z + 3.9, 'grafit', bez=''); [S.prost(w - .04, w + .04, 10 * s - .04, 10 * s + .04, Z + 3.0, Z + 3.82, 'grafit', bez='dg') for w in (-2.5, 0, 2.5)]
            for t in (-1, 1): S.walec((5.28 * s, 3.4 * t, Z), (5.28 * s, 3.4 * t, Z + 5.2), .06, 'grafit', n=4 if b.dal else 6, czapki=''); b.prost(5.28 * s - .16, 5.28 * s + .16, 3.4 * t - .30, 3.4 * t + .30, Z + 5.2, Z + 5.32, BIEL, bez=''); b.f(((5.28 * s - .14, 3.4 * t - .27, Z + 5.19), (5.28 * s + .14, 3.4 * t - .27, Z + 5.19), (5.28 * s + .14, 3.4 * t + .27, Z + 5.19), (5.28 * s - .14, 3.4 * t + .27, Z + 5.19)), JASNE, na=DOL, moc=.5, dzien=.3); b.lampa(3.9 * s, 3.4 * t, Z + 5.0, 13.0, 2.0, 1)
        for i, (u, v) in enumerate(((-2.4, -5.2), (2.2, -8.2), (-2.0, 7.6), (2.6, 4.4))): b.osoba(u, v, Z + .05, PI / 2 if v < 0 else -PI / 2, los.pod('gr', i), idzie=i % 2 == 0)


def oranzeria(b, x, y, L, W, los, kat=0.0, h=2.7):
    """Szklarnia: biały cokół, szklane ściany i łukowy szklany dach; w środku palmy, kwitnące krzewy i stół."""
    with b.pod_katem(kat, x, y):
        S = b.S; a, c = L / 2, W / 2; z0, z1 = Z + .55, Z + h; m = 2 if b.dal else max(3, round(L / 2.4)); n = 4 if b.dal else 8; K = [(c * math.cos(PI * j / n), z1 + c * .74 * math.sin(PI * j / n)) for j in range(n + 1)]; w = 1 if b.dal else 3
        for p, q, r, s in ((-a, a, -c, -c + .22), (-a, a, c - .22, c), (-a, -a + .22, -c + .22, c - .22), (a - .22, a, -c + .22, c - .22)): S.prost(p, q, r, s, Z - .02, z0, 'okladzina', bez='d', barwa=BIELA)
        b.f(((-a + .2, -c + .2, Z + .05), (a - .2, -c + .2, Z + .05), (a - .2, c - .2, Z + .05), (-a + .2, c - .2, Z + .05)), LASTRYKO, na=GORA)
        for i in range(m):
            u, v = -a + L * i / m, -a + L * (i + 1) / m; b.szyba(((u, -c + .1, z0), (v, -c + .1, z0), (v, -c + .1, z1), (u, -c + .1, z1)), v - u, z1 - z0, 2); b.szyba(((v, c - .1, z0), (u, c - .1, z0), (u, c - .1, z1), (v, c - .1, z1)), v - u, z1 - z0, 2)
            for (y0, h0), (y1, h1) in zip(K, K[1:]): b.szyba(((v, y0, h0), (u, y0, h0), (u, y1, h1), (v, y1, h1)), v - u, math.dist((y0, h0), (y1, h1)), 2)
        for s in (-1, 1):
            for i in range(w): u, v = -c + .1 + (W - .2) * i / w, -c + .1 + (W - .2) * (i + 1) / w; u, v = (u, v) if s > 0 else (v, u); b.szyba(((a * s - .1 * s, u, z0), (a * s - .1 * s, v, z0), (a * s - .1 * s, v, z1), (a * s - .1 * s, u, z1)), abs(v - u), z1 - z0, 2)
            S.wielokat([(a * s - .1 * s, p, q) for p, q in (K if s > 0 else K[::-1])], 'szyba', par=(W, c * .74, 5.0), los=(.1, .1, .5), barwa=(1, 1, 1))
        if not b.dal: [S.pret((u, y0, h0), (u, y1, h1), .055, 'okladzina', barwa=BIELA) for u in [-a + L * i / m for i in range(m + 1)] for (y0, h0), (y1, h1) in zip(K, K[1:])]; [S.prost(-a, a, s * c - .10, s * c + .10, z1 - .08, z1 + .08, 'okladzina', bez='', barwa=BIELA) for s in (-1, 1)]
        S.prost(-a, a, -.07, .07, K[n // 2][1] - .02, K[n // 2][1] + .12, 'zloto', bez='d')
        for s in (-1, 1):
            b.prost(-a + .6, a - .6, min(s * (c - .5), s * (c - 1.2)), max(s * (c - .5), s * (c - 1.2)), Z + .05, Z + .50, BIEL, gora=ZIEMIA); q = 2 if b.dal else int(L / .95)
            for i in range(q): l = los.pod('kr', s, i); b.krzew(-a + .9 + (L - 1.8) * (i + .5) / q, s * (c - .85), Z + .46, .60 * (1.7 if b.dal else 1), l.u(.6, 1.0), l, lisci=10, kwiat=(KORAL, ROZ, None, MIOD)[(i + (s > 0)) % 4])
        p = max(2, round(L / 4.6)); [b.palma(-a + L * (i + .5) / p, (.9 if i % 2 else -.9) * min(1, c / 4), Z + .05, K[n // 2][1] - Z - 1.0, min(1.9, c * .46), los.pod('pa', i)) for i in range(p)]; b.stol(-a + L / p, 0, Z + .06, 0.0, los.pod('st'), 2.4, 1.0, 6, 5, BIEL); [b.lampa(-a + L * (i + .5) / 3, 0, Z + 3.0, 9.0, 1.6, 1) for i in range(3)]; b.osoba(a - 1.4, .6, Z + .06, PI, los.pod('og'), idzie=True)


def pergola(b, x0, x1, y0, y1, los, osob=8, k=DREWNO):
    """Długi stół pod białą pergolą z pnączem i lampkami."""
    b.deski(x0, x1, y0, y1, Z + .05); h = Z + 2.75; dl = y1 - y0 >= x1 - x0; xm, ym = (x0 + x1) / 2, (y0 + y1) / 2; L = max(x1 - x0, y1 - y0); a, c, d, e = x0 + .5, x1 - .5, y0 + .5, y1 - .5; m = 5 if b.dal else max(6, int(L / .8))
    for i in range(3): t = i / 2; [b.prost(px - .08, px + .08, py - .08, py + .08, Z, h, BIEL, bez='dg') for px, py in (((a, d + (e - d) * t), (c, d + (e - d) * t)) if dl else ((a + (c - a) * t, d), (a + (c - a) * t, e)))]
    for q in ((a, c) if dl else (d, e)): b.prost(*((q - .09, q + .09, y0, y1) if dl else (x0, x1, q - .09, q + .09)), h, h + .2, BIEL, bez='')
    for i in range(m): t = (i + .5) / m; u = (y0 if dl else x0) + L * t; b.prost(*((x0, x1, u - .07, u + .07) if dl else (u - .07, u + .07, y0, y1)), h + .2, h + .34, BIEL, bez='d' if b.dal else '')
    for i in range(3 if b.dal else int(L * 2.2)): l = los.pod('pn', i); t = l.u(.02, .98); s = l.wybor((0, 1)); w = l.u(.05, .95); b.krzew(*((x0 + (x1 - x0) * w, y0 + L * t) if dl else (x0 + L * t, y0 + (y1 - y0) * w)), h + .24, .62 * (1.6 if b.dal else 1), .34, l, lisci=8, kwiat=(ROZ, None, None)[i % 3])
    b.stol(xm, ym, Z + .06, PI / 2 if dl else 0.0, los.pod('st'), L - 2.4, 1.15, osob + 2, osob, k); b.girlanda([(xm, y0 + .4), (xm, y1 - .4)] if dl else [(x0 + .4, ym), (x1 - .4, ym)], h + .1, 1.1, .25, 1.2)


def szachy(b, x, y, los, bok=.8):
    """Szachownica w trawie z figurami do pasa i dwojgiem graczy."""
    A = 4 * bok; n = 4 if b.dal else 8; k = 2 * A / n; b.obramowanie(prostokat(x - A, x + A, y - A, y + A), Z + .03, .45, .03, MARMUR); [b.f(((x - A + k * i, y - A + k * j, Z + .05), (x - A + k * (i + 1), y - A + k * j, Z + .05), (x - A + k * (i + 1), y - A + k * (j + 1), Z + .05), (x - A + k * i, y - A + k * (j + 1), Z + .05)), (.13, .14, .15) if (i + j) % 2 else BIEL, na=GORA) for i in range(n) for j in range(n)]
    for i in range(8):
        for r, f, s in ((0, 1, 0), (1, 0, 0), (6, 0, 1), (7, 1, 1)):
            l = los.pod('f', i, r); ruch = (l.i(1, 2) if l.szansa(.35) else 0) * (1 if s == 0 else -1) if not f else 0
            if (b.dal and i % 2) or l.szansa(.12): continue
            H = (1.0, .82, .90, 1.15, 1.25, .90, .82, 1.0)[i] if f else .62; q, p = x - A + bok * (i + .5), y - A + bok * (r + ruch + .5); c = (BIEL, (.10, .11, .12))[s]; m = 4 if b.dal else 7; b.walec(q, p, .24, Z + .05, Z + .05 + H * .72, m, c, r1=.10); b.walec(q, p, .10, Z + .05 + H * .72, Z + .05 + H, m, c, r1=.17, czapka=c)
    b.osoba(x - .4, y - A - .75, Z + .04, PI / 2, los.pod('g1')); b.osoba(x + .6, y + A + .75, Z + .04, -PI / 2, los.pod('g2')); b.kinkiet(x - A - .3, y - A - .3, Z, .85, 4.0); b.kinkiet(x + A + .3, y + A + .3, Z, .85, 4.0)


def staw(b, x, y, A, B, los, kladka=0.0):
    """Naturalny staw: miękki brzeg w żwirze, głazy, trzciny, lilie i kamienie do przejścia (`kladka` — kierunek w radianach, None — bez)."""
    n = 14 if b.dal else 34; f = los.u(0, TAU); r = lambda t: 1 + .12 * math.sin(2 * t + f) + .07 * math.sin(3 * t + 2 * f); P = [(x + A * r(TAU * i / n) * math.cos(TAU * i / n), y + B * r(TAU * i / n) * math.sin(TAU * i / n)) for i in range(n)]; O = odsuniety(P, .55)
    b.f([(*p, Z + .06) for p in P], WODA, na=GORA, moc=.15, dzien=.4, z=1.0); [b.f(((*O[i], Z + .05), (*O[(i + 1) % n], Z + .05), (*P[(i + 1) % n], Z + .05), (*P[i], Z + .05)), ZWIR, na=GORA) for i in range(n)]; brzeg = lambda t, d: (x + (A * r(t) + d) * math.cos(t), y + (B * r(t) + d) * math.sin(t))
    for i in range(6 if b.dal else 22): l = los.pod('gl', i); t = TAU * i / (6 if b.dal else 22) + l.u(0, .3); px, py = brzeg(t, l.u(.05, .55)); q = l.u(.20, .52); k = l.wybor(GLAZY); b.walec(px, py, q, Z, Z + q * l.u(.6, .95), 5, k, r1=q * .62, czapka=mnoz(k, 1.12), faza=l.u(0, 3))
    for i in range(2 if b.dal else 9): l = los.pod('tr', i); px, py = brzeg(f + .12 * i, l.u(-.35, .35)); b.krzew(px, py, Z, .42, l.u(1.1, 1.6), l, lisci=9)
    for i in range(0 if b.dal else 9): l = los.pod('li', i); t, d = l.u(0, TAU), l.u(.35, .78); px, py = x + A * d * math.cos(t), y + B * d * math.sin(t); b.tarcza(px, py, l.u(.20, .34), Z + .075, 7, (.12, .30, .07)); (b.kwiatek(px, py, Z + .0, l.wybor((ROZ, BIEL)), l) if i % 3 == 0 else None)
    if kladka is not None:
        c, s = math.cos(kladka), math.sin(kladka); L = 1 / math.sqrt((c / A) ** 2 + (s / B) ** 2) * 1.05; m = max(4, int(2 * L / 1.05)); [b.walec(x + c * L * (2 * (i + .5) / m - 1) - s * .18 * (-1) ** i, y + s * L * (2 * (i + .5) / m - 1) + c * .18 * (-1) ** i, .40, Z, Z + .17, 5 if b.dal else 8, MARMUR2, czapka=MARMUR) for i in range(m)]; b.osoba(x + c * L * .15, y + s * L * .15, Z + .18, kladka, los.pod('ko'), idzie=True)
    [b.lampa(*brzeg(TAU * i / 4 + .6, -.6), Z + .9, 5.0, 1.0, 1) for i in range(4)]


def altana(b, x, y, R, los, k=KREMOWY):
    """Okrągła altana willi: biały dach ze złotą linią i trawą na wierzchu, sześć słupów, ława dookoła."""
    n = 12 if b.dal else 26; b.tarcza(x, y, R + .45, Z + .05, n, MARMUR); [b.S.walec((x + R * .92 * math.cos(TAU * i / 6), y + R * .92 * math.sin(TAU * i / 6), Z), (x + R * .92 * math.cos(TAU * i / 6), y + R * .92 * math.sin(TAU * i / 6), Z + 2.7), .08, 'okladzina', n=4 if b.dal else 8, czapki='', barwa=BIELA) for i in range(6)]
    b.plyta(owal(x, y, R + .4, R + .4, n), Z + 2.7, Z + 2.98, True, spod=.15); b.tarcza(x, y, R - .1, Z + 3.0, n, TRAWA); [b.krzew(x + R * .55 * math.cos(q * 2.4), y + R * .55 * math.sin(q * 2.4), Z + 2.98, .55, .6, los.pod('kd', q), lisci=9, kwiat=KWIATY[q]) for q in range(3)]
    a0, a1 = PI * -.32, PI * 1.32; b.obrecz(x, y, R * .52, R * .78, Z + .45, n, k, a0, a1); b.walec(x, y, .42, Z + .05, Z + .52, 6 if b.dal else 10, DREWNO, czapka=JASNY_DAB); m = 8 if b.dal else 18
    for i in range(m): u, v = a0 + (a1 - a0) * i / m, a0 + (a1 - a0) * (i + 1) / m; b.scianka((x + R * .52 * math.cos(v), y + R * .52 * math.sin(v)), (x + R * .52 * math.cos(u), y + R * .52 * math.sin(u)), Z + .05, Z + .45, k)
    [b.osoba(x + R * .64 * math.cos(q), y + R * .64 * math.sin(q), Z + .06, q + PI, los.pod('al', i), siedzi=True) for i, q in enumerate((.1, 1.1, 2.0, 3.6))]; b.lampa(x, y, Z + 2.3, 8.0, 1.0, 1)


def rotunda(b, x, y, R, los):
    """Świątynka pałacowego ogrodu: krąg kolumn pod małą złotą kopułą, w środku rzeźba."""
    n = 12 if b.dal else 24; b.walec(x, y, R + 1.0, Z, Z + .22, n, MARMUR2, czapka=MARMUR); b.walec(x, y, R + .5, Z + .22, Z + .44, n, MARMUR2, czapka=MARMUR); [b.kolumna(x + R * math.cos(TAU * i / 8), y + R * math.sin(TAU * i / 8), Z + .44, Z + 4.4, .24) for i in range(8)]; b.plyta(owal(x, y, R + .55, R + .55, n), Z + 4.4, Z + 5.0, True, spod=.16); b.zlota_kopula(x, y, Z + 5.0, R * .84, los.pod('k'), 1.0); b.rzezba(x, y, Z + .44, los.pod('r'), 1.3); b.lampa(x, y, Z + 3.6, 12.0, 1.6, 1)


def kanal(b, x0, x1, y0, y1, los, fontann=3):
    """Długi basen pałacowego ogrodu w kamiennym obramowaniu, z rzędem fontann."""
    P = prostokat(x0, x1, y0, y1, 0 if b.dal else min(x1 - x0, y1 - y0) * .32, 5); b.obramowanie(P, Z + .04, .9); b.woda(P, Z + .03); wz = x1 - x0 > y1 - y0; [b.fontanna(*((x0 + (x1 - x0) * (i + .5) / fontann, (y0 + y1) / 2) if wz else ((x0 + x1) / 2, y0 + (y1 - y0) * (i + .5) / fontann)), Z + .16, .95, los.pod('f', i)) for i in range(fontann)]


def sad(b, x0, x1, y0, y1, los, co=4.6, H=4.6, R=1.75):
    """Sad w równych rzędach, co drugie drzewo kwitnie."""
    nx, ny = max(1, round((x1 - x0) / co)), max(1, round((y1 - y0) / co)); drzewa(b, [(x0 + (x1 - x0) * (i + .5) / nx, y0 + (y1 - y0) * (j + .5) / ny) for i in range(nx) for j in range(ny)], los, H, R, {i * ny + j for i in range(nx) for j in range(ny) if (i + j) % 2 == 0})


# ================================================================ układ posesji
def posiadlosc(b, dom, odmiana, dl, gl, dx=0.0, dy=0.0, ogrod=None):
    """Dom w części działki (środek w (dx, dy)), mur i brama dookoła całej, ogród w pozostałej części."""
    b = dom_z(b); b.posesja_calosc = (dl, gl, dx, dy)
    with b.pod_katem(0.0, dx, dy): dom(b, odmiana)
    b.posesja_calosc = None; ogrod(b, b.los.pod('ogrod'))


def dom_goscinny(b, dom, odmiana, dx, dy=0.0):
    """Drugi, mniejszy dom na tej samej posesji: bez własnego muru, bramy i ścieżki."""
    b.posesja_calosc = 'gosc'
    with b.pod_katem(0.0, dx, dy): dom(b, odmiana)
    b.posesja_calosc = None


def ogrod_37(b, los, nr):
    """Pas 8 m obok małej willi."""
    if nr == 1:          # pergola z długim stołem i wiśnie od ulicy
        b.sciezka([(9.2, -.4), (14.85, -.4)], 1.5); b.sciezka([(14.1, -1.15), (14.1, 1.2)], 1.5); pergola(b, 10.9, 17.2, 1.2, 9.8, los.pod('per')); drzewa(b, ((12.4, -7.9), (16.0, -4.4), (12.0, -3.4)), los, 5.4, 1.8, (0, 1)); b.lawka(14.6, -8.9); krzewy(b, ((11.0, -9.6), (16.8, -9.2), (16.6, -1.4), (10.6, -5.6), (14.2, -5.8)), los); swiatla(b, ((10.6, .4), (13.6, -6.6))); goscie(b, ((14.4, -.5, 0.0), (15.2, -7.6, 2.0)), los)
    elif nr == 2:          # szachownica, salon pod parasolem i wiśnie z tyłu
        szachy(b, 13.9, -6.0, los.pod('sz'), .76); b.deski(10.9, 17.3, -.6, 4.6, Z + .05); b.kanapa(11.7, 2.0, Z + .06, 0.0, KREMOWY, 3.0, los.pod('k1'), 2); b.kanapa(16.5, 2.0, Z + .06, PI, SZALWIA, 3.0, los.pod('k2'), 2); b.prost(13.4, 14.8, 1.4, 2.6, Z + .05, Z + .45, DREWNO); b.parasol(14.1, 3.6, Z, MIOD, 1.7); drzewa(b, ((12.4, 7.6), (16.1, 7.2)), los, 5.2, 1.8, (0, 1)); krzewy(b, ((14.2, 9.0), (10.9, 5.8), (17.0, 9.6), (14.4, 5.6)), los); swiatla(b, ((10.6, -.9), (17.1, 5.2)))
    else:          # staw z kamieniami do przejścia
        staw(b, -14.2, -3.4, 2.4, 4.6, los.pod('st'), 1.35); b.sciezka([(-8.0, 3.2), (-14.9, 3.2)], 1.5); b.lawka(-15.4, 3.2, PI / 2); drzewa(b, ((-12.4, 7.4), (-16.2, 6.8), (-16.4, -9.2)), los, 5.6, 1.8, (0,)); krzewy(b, ((-11.6, -9.4), (-14.2, 9.4), (-11.0, 4.6), (-13.8, -9.6), (-17.0, 2.0)), los); swiatla(b, ((-11.2, 2.2), (-12.0, -8.4), (-17.0, .9))); goscie(b, ((-11.4, 3.2, PI),), los)


def ogrod_65(b, los, nr):
    """Pas 16 m obok średniej willi."""
    if nr == 1:          # kort do padla i aleja wiśni
        kort(b, 25.7, 0.0, los.pod('ko')); b.sciezka([(18.4, -9.8), (18.4, 9.8)], 1.6); b.sciezka([(15.2, -1.8), (18.4, -1.8)], 1.5); drzewa(b, [(17.0 if i % 2 else 19.6, -8.6 + 4.3 * i) for i in range(5) if i != 2], los, 5.0, 1.45, (0, 1, 2, 3)); b.lawka(19.7, .4, PI / 2); b.lawka(17.0, 1.0, PI / 2); krzewy(b, ((17.0, -8.8), (19.7, -2.4), (17.0, 3.4), (19.7, 8.6)), los); swiatla(b, ((17.3, -6.8), (19.5, 2.4), (17.3, 6.4))); goscie(b, ((18.3, -4.0, 1.4), (18.6, 3.6, -1.6)), los)
    elif nr == 2:          # oranżeria za dwoma kwietnikami
        oranzeria(b, 24.2, 4.6, 13.4, 8.2, los.pod('or')); [b.parter(*q, -9.8, -3.4, Z, los.pod('pa', i)) for i, q in enumerate(((17.3, 23.7), (24.9, 31.3)))]; b.sciezka([(14.8, -1.5), (31.2, -1.5)], 2.0, MARMUR); cyprysy(b, ((16.6, 1.6), (16.6, 5.0), (16.6, 8.4)), los, 5.8); swiatla(b, ((17.4, -2.8), (24.3, -2.8), (31.0, -.3))); goscie(b, ((19.4, -1.4, 0.0), (28.2, -1.7, PI), (24.3, -6.2, 1.5)), los)
    else:          # staw, altana i mały gaj
        staw(b, -24.6, -4.6, 5.2, 3.6, los.pod('st'), .25); altana(b, -23.0, 5.6, 2.6, los.pod('al')); b.sciezka([(-15.0, 3.2), (-18.8, 3.2)], 1.5); b.sciezka([(-18.0, 2.9), (-20.6, 4.5)], 1.5); drzewa(b, ((-29.8, 7.6), (-30.0, 1.6), (-28.2, 4.4), (-18.0, 8.0), (-30.0, -9.2), (-17.6, -7.6)), los, 6.0, 2.0, (2, 3)); krzewy(b, ((-26.8, 9.2), (-19.4, 1.6), (-17.6, -1.2), (-25.4, -9.6), (-21.0, -9.5), (-27.0, .8), (-30.6, -2.6)), los); b.lawka(-19.2, -9.6); swiatla(b, ((-18.2, 2.2), (-26.4, 2.6), (-18.6, -5.4))); goscie(b, ((-16.8, 3.2, PI),), los)


def ogrod_85(b, los, nr):
    """Pas 36 m obok średniej willi: dom gościnny albo ogród sportowy."""
    if nr == 1:          # dom gościnny i wiśniowe przejście z szachami
        dom_goscinny(b, willa_s, 3, 27.7); szachy(b, 10.0, -6.4, los.pod('sz'), .72); b.sciezka([(5.0, -.6), (16.0, -.6)], 1.8, MARMUR); drzewa(b, ((8.4, 3.4), (11.8, 6.0), (8.2, 8.8)), los, 5.2, 1.7, (0, 1, 2)); krzewy(b, ((11.8, 2.0), (7.0, 6.2), (12.0, 9.4), (6.8, -9.4)), los); swiatla(b, ((7.2, .5), (12.8, .5))); goscie(b, ((9.6, -.6, 0.0), (11.0, -.4, PI)), los)
    else:          # kort, oranżeria i kwietniki
        kort(b, -35.7, 0.0, los.pod('ko')); oranzeria(b, -18.8, 4.6, 15.4, 8.2, los.pod('or')); [b.parter(*q, -9.8, -3.4, Z, los.pod('pa', i)) for i, q in enumerate(((-28.4, -20.0), (-18.4, -10.0)))]; b.sciezka([(-29.0, -1.5), (-7.4, -1.5)], 2.0, MARMUR); drzewa(b, ((-28.8, 3.0), (-28.8, 7.8), (-8.6, 3.0)), los, 5.4, 1.7, (0, 1, 2)); cyprysy(b, ((-9.0, 7.0), (-8.6, -5.4), (-8.6, -8.8)), los, 5.6); swiatla(b, ((-28.6, -.2), (-19.2, -2.6), (-10.0, -.2))); goscie(b, ((-25.0, -1.4, 0.0), (-14.6, -1.7, PI), (-19.2, -6.4, 1.5)), los); b.lawka(-29.4, 5.4, PI / 2)


def ogrod_glebi(b, los, nr):
    """Ogród od ulicy, 27 m głębi przed domem."""
    if nr == 1:          # średnia willa: aleja, kanał z fontannami, kwietniki, sad i altana
        b.sciezka([(-17.0, -25.5), (-17.0, 3.4)], 2.6, MARMUR); cyprysy(b, [(s, -23.6 + 4.2 * i) for i in range(6) for s in (-19.4, -14.6)], los, 6.2); [b.parter(*q, -23.2, -16.6, Z, los.pod('pa', i)) for i, q in enumerate(((-12.4, -2.4), (-.8, 9.2)))]; kanal(b, -11.4, 12.4, -13.8, -9.4, los.pod('ka')); sad(b, -12.6, 12.4, -7.0, 1.8, los.pod('sad')); altana(b, 18.2, -18.6, 2.7, los.pod('al')); b.sciezka([(9.6, -14.9), (12.4, -15.4), (15.8, -17.2)], 1.6); drzewa(b, ((-22.2, -21.0), (-22.2, -13.0), (-22.2, -5.0), (21.8, -23.0), (14.4, -23.2), (21.6, -12.6), (17.0, -7.4), (21.8, -2.6)), los, 6.2, 2.0, (1, 6)); krzewy(b, ((-22.4, -17.0), (-22.4, -9.0), (12.4, -20.6), (18.6, -11.6), (22.2, -7.2), (16.0, -2.4), (11.6, -16.0)), los); b.lawka(-2.0, -8.0); b.lawka(5.0, -8.0); swiatla(b, [(-15.5, y) for y in (-24.0, -17.4, -10.6, -4.0)] + [(-1.6, -16.4), (13.6, -14.6), (.6, -2.4)]); goscie(b, ((-17.4, -20.0, 1.5), (-16.6, -9.0, -1.5), (-1.5, -21.0, 1.4), (2.4, -8.6, 0.0), (8.0, -16.0, PI)), los)
    elif nr == 2:          # średnia willa: kort, staw z altaną, wiśnie
        b.sciezka([(-14.0, -25.5), (-14.0, 3.4)], 2.6, MARMUR); kort(b, 17.0, -12.6, los.pod('ko')); staw(b, -1.8, -14.4, 7.4, 5.4, los.pod('st'), .35); altana(b, -1.6, -3.2, 2.6, los.pod('al')); b.sciezka([(-14.0, -4.0), (-4.6, -3.6)], 1.5); b.sciezka([(1.4, -3.2), (11.4, -2.0)], 1.5); b.sciezka([(10.7, -2.7), (10.7, -4.6)], 1.5); drzewa(b, ((-21.8, -22.0), (-18.8, -16.2), (-21.8, -10.2), (-18.6, -4.4), (-9.8, -22.4), (8.2, -22.8), (9.0, -6.4), (-10.6, -7.6), (3.8, .4), (-22.0, .6)), los, 6.0, 2.0, (1, 3, 5, 8)); krzewy(b, ((-20.0, -19.2), (-20.6, -13.2), (-20.6, -7.0), (-11.4, -18.6), (-1.4, -23.0), (9.6, -18.0), (-10.8, -11.2), (6.6, -9.0), (-7.6, .2), (9.0, 1.4)), los); b.lawka(-11.9, -14.4, PI / 2); b.lawka(3.6, -22.8); swiatla(b, [(-12.4, y) for y in (-24.0, -17.4, -10.0, -5.4)] + [(4.6, -7.4), (9.4, -2.6), (-6.4, -21.6)]); goscie(b, ((-14.4, -19.0, 1.5), (-13.6, -7.4, -1.5), (-8.0, -3.8, 0.0), (6.0, -2.4, .4)), los)
    elif nr == 3:          # mała willa: staw, kwietnik i gaj, obok domu pergola
        b.sciezka([(-12.2, -25.5), (-12.2, 3.0)], 2.2); staw(b, 5.0, -13.4, 6.6, 4.8, los.pod('st'), .3); szachy(b, 2.2, -2.8, los.pod('sz'), .74); b.parter(-10.0, -1.6, -23.3, -18.0, Z, los.pod('pa')); drzewa(b, ((-16.0, -22.0), (-16.0, -14.6), (-16.0, -7.2), (6.4, -22.4), (13.8, -20.8), (14.8, -13.0), (14.2, -5.2), (-7.2, -13.2), (-7.0, -5.8), (8.8, -3.2), (-5.4, -.4)), los, 6.0, 2.0, (1, 3, 6, 8)); krzewy(b, ((-16.4, -18.2), (-16.4, -11.0), (-16.4, -3.4), (1.4, -21.8), (10.4, -22.8), (11.6, -7.0), (-2.6, -7.2), (-9.2, -9.6), (10.6, .4)), los); b.lawka(-4.2, -9.8, PI / 2); pergola(b, 10.9, 17.2, 11.4, 21.4, los.pod('per')); b.sciezka([(9.2, 9.8), (14.85, 9.8)], 1.5); b.sciezka([(14.1, 9.05), (14.1, 11.4)], 1.5); drzewa(b, ((12.6, 5.6), (16.0, 3.0)), los.pod('bok'), 5.2, 1.7, (0,)); swiatla(b, [(-10.9, y) for y in (-23.8, -16.4, -9.0, -1.4)] + [(-3.4, -17.6), (11.8, -16.8), (10.6, 9.0)]); goscie(b, ((-12.6, -18.0, 1.5), (-11.8, -5.0, -1.5), (13.0, 9.8, 0.0)), los)
    else:          # duża posiadłość: kort, kanał, kwietniki, oranżeria obok domu
        b.sciezka([(25.0, -25.5), (25.0, 3.0)], 2.6, MARMUR); cyprysy(b, [(s, -23.6 + 4.2 * i) for i in range(6) for s in (22.6, 27.4)], los, 6.2); kort(b, -25.4, -13.0, los.pod('ko')); kanal(b, -12.0, 17.6, -13.8, -9.2, los.pod('ka'), 4); [b.parter(*q, -23.2, -16.6, Z, los.pod('pa', i)) for i, q in enumerate(((-16.4, -5.2), (-3.6, 7.6), (9.2, 20.4)))]; sad(b, -16.6, 20.0, -7.0, 1.8, los.pod('sad')); oranzeria(b, -24.2, 14.6, 15.4, 8.2, los.pod('or'), PI / 2); b.sciezka([(-15.6, 5.0), (-31.0, 5.0)], 1.8, MARMUR); b.ognisko(-24.4, 1.2, Z, los.pod('ogn')); drzewa(b, ((-29.4, 1.0), (-19.0, .8)), los.pod('przy'), 5.4, 1.7, (0, 1)); drzewa(b, ((30.2, -21.0), (30.2, -13.0), (30.2, -5.0), (-17.4, -10.4), (-17.0, -15.6), (-30.4, 8.6), (-30.2, 20.4), (-18.0, 20.6)), los, 5.8, 1.8, (1, 3, 5)); krzewy(b, ((30.4, -17.0), (30.4, -9.0), (19.8, -11.4), (-14.4, -8.2), (-18.2, 8.0), (-18.0, 14.0), (-30.6, 14.6)), los); b.lawka(-3.0, -8.0); b.lawka(8.0, -8.0); swiatla(b, [(23.6, y) for y in (-24.0, -17.4, -10.6, -4.0)] + [(-4.4, -16.2), (8.4, -16.2), (-13.4, -15.4), (-19.4, 4.0), (1.6, -2.4)]); goscie(b, ((24.6, -19.0, 1.5), (25.4, -8.0, -1.5), (-4.4, -20.0, 1.4), (8.4, -20.6, 1.6), (3.0, -8.4, 0.0), (-22.0, 5.0, PI)), los)


def ogrod_palacu(b, los, nr):
    """Boczne ogrody pałacu, po 13 m z każdej strony."""
    for s in (-1, 1):
        l = los.pod(s); q = sorted((s * 39.6, s * 50.2)); x = s * 44.9
        if nr == 1:          # kanał między cyprysami, świątynka i sad z tyłu
            kanal(b, x - 2.6, x + 2.6, -11.0, 19.0, l.pod('ka'), 4); cyprysy(b, [(x + t * 4.7, y) for t in (-1, 1) for y in range(-10, 20, 5)], l, 6.6); b.parter(*q, -36.4, -26.4, Z, l.pod('pa')); rotunda(b, x, -18.6, 2.5, l.pod('ro')); sad(b, q[0], q[1], 22.4, 36.4, l.pod('sad')); b.lawka(x, 21.2); goscie(b, ((x - 3.6, -4.0, 1.5), (x + 3.7, 9.0, -1.5), (x, -24.4, 1.6)), l); swiatla(b, [(x + t * 3.6, y) for t in (-1, 1) for y in (-7.5, 2.5, 12.5)] + [(x, -25.4)]); krzewy(b, ((x - 4.8, -23.6), (x + 4.8, -23.6), (x - 4.8, -14.0), (x + 4.8, -14.0)), l)
        else:          # krajobrazowy: staw, kręta ścieżka, gaj, a od ulicy kwietnik
            b.parter(*q, -36.4, -26.4, Z, l.pod('pa')); staw(b, x + s * .4, -14.6, 4.0, 6.6, l.pod('st'), .3); (kort(b, x, 9.4, l.pod('ko')) if s > 0 else [altana(b, x, 3.4, 2.7, l.pod('al')), staw(b, x - .4, 14.6, 3.4, 5.0, l.pod('st2'), 1.2)]); D = [(x - s * 4.2, -23.6), (x + s * 4.4, -22.6), (x - s * 4.6, -4.8), (x + s * 4.6, -4.6)] + ([] if s > 0 else [(x + 4.4, 7.6), (x - 4.6, 8.4), (x + 4.4, 20.6)]); drzewa(b, D, l, 6.2, 1.9, (1, 2, 4)); sad(b, q[0], q[1], 23.6, 36.4, l.pod('sad')); krzewy(b, ((x - 4.6, -19.6), (x + 4.6, -18.4), (x - 4.8, -9.4), (x + 4.8, -9.0), (x, -24.6), (x, -5.2)), l); b.lawka(x + s * 1.2, -24.0); b.lawka(x, 22.0); swiatla(b, ((x - 4.6, -21.4), (x + 4.6, -12.0), (x - 3.0, -3.6), (x + 3.0, 21.6))); goscie(b, ((x, -6.0, 1.5), (x + 2.0, 22.8, 0.0)), l)


_poz = lambda dom, odm, dl, gl, dx, dy, og, nr: dict(dom=dom, odmiana=odm, dl=dl, gl=gl, dx=dx, dy=dy, ogrod=lambda b, los: og(b, los, nr))
POSIADLOSCI = {
    'tn-rw-37x23-d-z1': (posiadlosc, _poz(willa_s, 1, 37.2, 23.2, -4.0, 0.0, ogrod_37, 1), (37.2, 23.2), 'd', (3.8, 3.6), 2, True, (30000, 5400)),
    'tn-rw-37x23-d-z2': (posiadlosc, _poz(willa_s, 2, 37.2, 23.2, -4.0, 0.0, ogrod_37, 2), (37.2, 23.2), 'd', (3.8, 3.6), 2, True, (30000, 5400)),
    'tn-rw-37x23-d-z3': (posiadlosc, _poz(willa_s, 3, 37.2, 23.2, 4.0, 0.0, ogrod_37, 3), (37.2, 23.2), 'd', (3.8, 3.6), 2, True, (30000, 5400)),
    'tn-rw-65x23-d-z1': (posiadlosc, _poz(willa_m, 1, 65.2, 23.2, -8.0, 0.0, ogrod_65, 1), (65.2, 23.2), 'd', (3.8, 3.6), 3, True, (48000, 8200)),
    'tn-rw-65x23-d-z2': (posiadlosc, _poz(willa_m, 2, 65.2, 23.2, -8.0, 0.0, ogrod_65, 2), (65.2, 23.2), 'd', (3.8, 3.6), 3, True, (48000, 8200)),
    'tn-rw-65x23-d-z3': (posiadlosc, _poz(willa_m, 3, 65.2, 23.2, 8.0, 0.0, ogrod_65, 3), (65.2, 23.2), 'd', (3.8, 3.6), 3, True, (48000, 8200)),
    'tn-rw-85x23-d-z1': (posiadlosc, _poz(willa_m, 1, 85.2, 23.2, -18.0, 0.0, ogrod_85, 1), (85.2, 23.2), 'd', (3.8, 3.6), 3, True, (62000, 10400)),
    'tn-rw-85x23-d-z2': (posiadlosc, _poz(willa_m, 3, 85.2, 23.2, 18.0, 0.0, ogrod_85, 2), (85.2, 23.2), 'd', (3.8, 3.6), 3, True, (62000, 10400)),
    'tn-rw-49x52-d-z1': (posiadlosc, _poz(willa_m, 1, 49.2, 51.7, 0.0, 14.25, ogrod_glebi, 1), (49.2, 51.7), 'd', (3.8, 3.6), 3, True, (66000, 11000)),
    'tn-rw-49x52-d-z2': (posiadlosc, _poz(willa_m, 2, 49.2, 51.7, 0.0, 14.25, ogrod_glebi, 2), (49.2, 51.7), 'd', (3.8, 3.6), 3, True, (66000, 11000)),
    'tn-rw-37x52-d-z1': (posiadlosc, _poz(willa_s, 1, 37.2, 51.7, -4.0, 14.25, ogrod_glebi, 3), (37.2, 51.7), 'd', (3.8, 3.6), 2, True, (50000, 8600)),
    'tn-rw-65x52-d-z1': (posiadlosc, _poz(willa_m, 3, 65.2, 51.7, 8.0, 14.25, ogrod_glebi, 4), (65.2, 51.7), 'd', (3.8, 3.6), 3, True, (78000, 13000)),
    'tn-rp-104x78-n-z1': (posiadlosc, _poz(palac, 1, 103.7, 77.7, 0.0, 0.0, ogrod_palacu, 1), (103.7, 77.7), 'n', (4.1, 4.1), 3, False, (110000, 18000)),
    'tn-rp-104x78-n-z2': (posiadlosc, _poz(palac, 2, 103.7, 77.7, 0.0, 0.0, ogrod_palacu, 2), (103.7, 77.7), 'n', (4.1, 4.1), 3, False, (110000, 18000)),
}
