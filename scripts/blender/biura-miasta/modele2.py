# -*- coding: utf-8 -*-
# BIURA TERRA NOVY, poziom 2: Rama, Atrium, Ogród w szkle i Dziedziniec (31–42 m). Dachy i wcięcia z zielenią mówią z góry, że to
# biura; piętra to prawdziwe szkło z pasem sal (`pietra.py`), a hole i atria są umeblowane i oświetlone lampami jak poziom 1.
from pietra import *          # noqa: F401,F403
from pietra import Wysoki, SALA_JASNA, SALA_CIEMNA
from modele import pokoj, lamana, promienie, elipsa


# ================================================================ wspólne: hol, wcięcie z ogrodem, otoczenie
def hol(b, x0, x1, y0, y1, z0, z1, los, drzewa=2, lada=True, tyl=True):
    """Wysoki hol wejściowy: posadzka, lada, kanapy, drzewa w donicach, kule światła i ludzie."""
    nr = b.sala(x0, x1, y0, y1, z0, z1, True, 4.2, 5.4, podloga=(LASTRYKO, LASTRYKO2)); w = x1 - x0; xm = (x0 + x1) / 2; g = y1 - y0
    if lada: b.recepcja(xm, y0 + g * .52, z0, -PI / 2, los.pod('rec'), min(6.0, w * .2)); b.prost(xm - min(5, w * .16), xm + min(5, w * .16), y0 + g * .72, y0 + g * .76, z0, z1 - .02, MORSKI)
    for i in range(max(2, int(w / 10))):
        x = x0 + w * (i + .5) / max(2, int(w / 10))
        if abs(x - xm) < min(6, w * .18): continue
        l = los.pod('k', i); b.tarcza(x, y0 + 2.7, 2.0, z0 + .02, 6 if b.dal else 12, (.60, .25, .12) if i % 2 else (.10, .30, .32)); b.kanapa(x - 1.7, y0 + 2.7, z0, 0.0, (KORAL, MIOD, MORSKI)[i % 3], 2.6, l, 1); b.kanapa(x + 1.7, y0 + 2.7, z0, PI, (MIOD, MORSKI, KORAL)[i % 3], 2.6, l.pod(2), 2)
        if tyl: b.stol(x, y1 - 2.4, z0, 0.0, l.pod('st'), 3.4, 1.2, 6, 3)
    for i in range(drzewa): x = x0 + w * (.12 + .76 * i / max(1, drzewa - 1)); b.walec(x, y0 + 1.6, .8, z0, z0 + .6, 5 if b.dal else 9, BIEL, czapka=ZIEMIA); b.drzewo(x, y0 + 1.6, z0 + .5, min(z1 - z0 - .8, 4.8), 1.35, los.pod('fikus', i))
    for i in range(max(4, int(w / 5))): l = los.pod('o', i); b.osoba(x0 + w * l.u(.06, .94), y0 + g * l.u(.30, .48), z0, l.u(0, TAU), l, idzie=i % 3 > 0)
    for i in range(0 if b.dal else max(3, int(w / 5))): n = max(3, int(w / 5)); b.kula(x0 + w * (i + .5) / n, y0 + g * .34 + .6 * (-1) ** i, z1 - 1.1 - .35 * (i % 3), .26, JASNE, .38, 4)
    return nr


def wneka(b, x0, x1, y0, y1, z0, z1, los, drzew=3, tyl=False, H=None):
    """Wcięty w elewację ogród na dwa piętra: deski, trawnik z drzewami, balustrada, z tyłu szklane sale. Lico w −Y (albo +Y przy `tyl`)."""
    s = -1 if tyl else 1; w = x1 - x0; Y = lambda v: (y0 if s > 0 else y1) + s * v; g = abs(y1 - y0); T = lambda v0, v1: (min(Y(v0), Y(v1)), max(Y(v0), Y(v1)))
    b.f(((x0, y0, z0), (x1, y0, z0), (x1, y1, z0), (x0, y1, z0)), DESKA, na=GORA); b.f(((x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)), BIEL, na=DOL)
    for x, d in ((x0, 1), (x1, -1)): b.f(((x, y0, z0), (x, y1, z0), (x, y1, z1), (x, y0, z1)), miesz(BIEL, MORSKI, .12), na=(d, 0, 0))
    n = max(2, int(round(w / 3.6)))          # tylna ściana wcięcia: szyba i sala
    for i in range(n):
        a, c = x0 + w * i / n, x0 + w * (i + 1) / n; p, q = ((a, Y(g)), (c, Y(g))) if s > 0 else ((c, Y(g)), (a, Y(g))); hp = (z1 - z0) / 2
        for k in range(2): za, zb = z0 + hp * k + .3, z0 + hp * (k + 1); b.szyba(((*p, za), (*q, za), (*q, zb), (*p, zb)), c - a, zb - za, 2); b.pole_sali(p, q, (p[0], p[1] + s * 2.6), (q[0], q[1] + s * 2.6), za, zb - .02, True, los.pod('s', i, k), WYKLAD, meble=k == 0); b.S.wielokat(((*p, za - .3), (*q, za - .3), (*q, za), (*p, za)), 'okladzina', barwa=BIELA)
    a, c = T(1.5, g - 1.2); I = [(x0 + .5, a), (x1 - .5, a), (x1 - .5, c), (x0 + .5, c)]; b.trawnik(I, z0, .4); zt = z0 + .32
    for i in range(drzew): x = x0 + w * (i + .5) / drzew; b.drzewo(x + los.u(-.4, .4), (a + c) / 2 + los.u(-.3, .3), zt, (H or (z1 - z0 - .8)) * los.pod('h', i).u(.85, 1.0), min(1.9, w / drzew * .52, (c - a) * .75), los.pod('d', i))
    for i in range(2 if b.dal else max(3, int(w / 2.2))): l = los.pod('k', i); m = 2 if b.dal else max(3, int(w / 2.2)); b.krzew(x0 + w * (i + .5) / m, (a if i % 2 else c) + (.55 if i % 2 else -.55), zt - .03, l.u(.5, .72), l.u(.5, .85), l, lisci=9, kwiat=(KORAL, None, ROZ, MIOD)[i % 4])
    b.balustrada([(x0 + .1, Y(.18)), (x1 - .1, Y(.18))], z0); [b.osoba(x0 + w * los.u(.1, .9), Y(.85), z0 + .02, los.u(0, TAU), los.pod('o', i)) for i in range(max(2, int(w / 4)))]
    b.girlanda([(x0 + .3, Y(.9)), (x1 - .3, Y(.9))], z1 - .5, 1.5, .35, 1.5); b.lampa((x0 + x1) / 2, (a + c) / 2, z1 - .8, 9.0, 2.0, 1)


def pas_ulicy(b, dl, gl, xw, los, wolne=3.4, z=.14):
    """Rabaty z drzewami, ławki i słupki światła wzdłuż frontu, żywopłoty po bokach i z tyłu działki."""
    y = -gl / 2; nr = 0
    for p, q in ((-dl / 2 + .5, xw - wolne), (xw + wolne, dl / 2 - .5)):
        if q - p < 4: continue
        m = max(1, int((q - p) / 8.4)); w = (q - p) / m
        for i in range(m): c = p + w * (i + .5); nr += 1; b.rabata(c - w * .5 + .3, c + w * .5 - 2.0, y + 1.2, y + 2.9, los.pod('r', nr), 1, 6.0, 1.6); (b.rowery(c + w * .5 - 1.6, y + 1.8, 3, los.pod('ro', nr)) if nr % 3 == 1 else b.lawka(c + w * .5 - .9, y + 1.6, PI / 2)); b.kinkiet(c + w * .5 - .15, y + .45, .14, .95)
    m = max(2, int(dl / 10.4))
    for i in range(m): c = -dl / 2 + dl * (i + .5) / m; b.rabata(c - dl / m * .36, c + dl / m * .36, -y - 2.2, -y - .7, los.pod('t', i), 1 if i % 2 == 0 else 0, 5.4, 1.35)


# ================================================================ 4. RAMA
def rzadko(pieter, dol=.80, srodek=.38):
    """Ile sal ma meble: w niskich budynkach wszystkie, w wysokich dolne (z ulicy) i górne (z kamery nad miastem)."""
    return None if pieter < 11 else lambda k: dol if k < 5 or k > pieter - 8 else srodek


def rama(b, dach=('ladowisko', 'taras', 'ogrod'), wciecia=((2, 4, 3.6, 14.6),), wciecia_tyl=((3, 5, -14.6, -3.6),), pieter=6):
    """Jedna wielka tafla szkła w białej ramie: hol, nad nim piętra z wciętymi ogrodami, na dachu lądowisko i park."""
    S, los = b.S, b.los; X, Y0, Y1, yg, yt, g = 23.3, -8.4, 9.2, -7.0, 7.9, 1.15; z0 = 6.5; hs = [3.95] * pieter; H = z0 + sum(hs) + g; r = 5.0; b.dzialka(51.7, 25.7)
    wstega(S, lamana([(-X, .14), (-X, H), (X, H), (X, .14)], [0, r, r, 0], 3 if b.dal else 9), Y0, Y1, g); xi = X - g; m = 6 if b.dal else 12; XS = [-xi, -xi + .9, -xi + 2.2] + [(-X + r) + (2 * (X - r)) * i / (m - 2) for i in range(m - 1)] + [xi - 2.2, xi - .9, xi] if not b.dal else [-xi, -X + r] + [(-X + r) + 2 * (X - r) * i / 5 for i in range(1, 6)] + [xi]
    P = [(x, yg) for x in XS] + [(x, yt) for x in XS[::-1]]; Q = [(x, yg + 5.0) for x in XS] + [(x, yt - 5.0) for x in XS[::-1]]; ri = r - g + .35; szczyt = lambda x, y: H - r + math.sqrt(max(0.0, ri ** 2 - max(0.0, abs(x) - (X - r)) ** 2)) if abs(x) > X - r else H - g + .02
    wol = lambda k, x, y: abs(x) >= xi - .01 or any(p <= k < q and u < x < v for p, q, u, v in (wciecia if y < 0 else wciecia_tyl))
    XSn = sorted(set(round(x, 3) for x in XS) | {v for q in wciecia for v in q[2:]}); XSt = sorted(set(round(x, 3) for x in XS) | {v for q in wciecia_tyl for v in q[2:]}); P = [(x, yg) for x in XSn] + [(x, yt) for x in XSt[::-1]]; Q = [(x, yg + 5.0) for x in XSn] + [(x, yt - 5.0) for x in XSt[::-1]]
    b.pietra(P, z0, hs, pas_h=.42, wnetrze=Q, wolne=wol, scinek=szczyt, sal=2, klucz='rama', gest=rzadko(pieter))
    zk = lambda k: z0 + sum(hs[:k]); [wneka(b, u, v, yg, yg + 5.0, zk(p) + .1, zk(q), los.pod(*(('wn', i) if i else ('wn',))), 3) for i, (p, q, u, v) in enumerate(wciecia)]; [wneka(b, u, v, yt - 5.0, yt, zk(p) + .1, zk(q), los.pod(*(('wt', i) if i else ('wt',))), 3, tyl=True) for i, (p, q, u, v) in enumerate(wciecia_tyl)]
    n = 7 if b.dal else 14
    for i in range(1, n):          # białe łamacze światła przed taflą
        x = -xi + 2 * xi * i / n; zt = szczyt(x, 0) - .1
        G_ = sorted((zk(p), zk(q)) for p, q, u, v in wciecia if u - .2 < x < v + .2); lo_ = [z0] + [q for _, q in G_]; hi_ = [p for p, _ in G_] + [zt]
        for lo, hi in zip(lo_, hi_): S.prost(x - .12, x + .12, Y0 + .25, yg, lo, hi, 'okladzina', bez='dt', barwa=BIELA)
    yh = -4.9; hol(b, -xi + .02, xi - .02, yh, yt - .3, .2, z0 - .35, los.pod('hol'), 4); b.szyby(-xi, xi, .16, z0 - .35, yh, krok=6.4); b.szyby(-xi, xi, .16, z0 - .35, yt - .3, True, krok=6.4)
    b.plat(((-xi, yg, z0), (xi, yg, z0), (xi, yh, z0), (-xi, yh, z0)), 'okladzina', DOL, barwa=BIELA); b.f(((-xi + 1, yg + .7, z0 - .02), (xi - 1, yg + .7, z0 - .02), (xi - 1, yg + 1.0, z0 - .02), (-xi + 1, yg + 1.0, z0 - .02)), CIEPLE, na=DOL, moc=.30, dzien=.4)
    S.prost(-xi, xi, yh, yt - .3, z0 - .36, z0, 'okladzina', bez='dg', barwa=BIELA)
    for i in range(8): b.lampa(-xi + 2 * xi * (i + .5) / 8, yg + .8, z0 - .5, 2.6, 1.0, 1)
    for x in (-15, -7.5, 7.5, 15): b.walec(x, yg + .45, .34, .14, z0, 5 if b.dal else 9, BIEL)
    b.wejscie(0, yh, 6.0, 3.9, 3.8); [b.okna(s * X, -4.2, 5.0, zk(k) + .9, zk(k + 1) - .5, s > 0) for s in (-1, 1) for k in range(pieter - 1)]
    pola = {'ladowisko': lambda u, v, l: b.ladowisko((u + v) / 2, .4, H, min(6.6, (v - u) / 2 - .3), l), 'taras': lambda u, v, l: b.taras(u, v, Y0 + .8, Y1 - .8, H, l, 4), 'ogrod': lambda u, v, l: b.ogrod(u, v, Y0 + .8, Y1 - .8, H, l, 5, 5.2), 'slonce': lambda u, v, l: b.slonce(u, v, Y0 + .8, Y1 - .8, H, l)}
    G = {'ladowisko': 14.0, 'taras': 11.5, 'ogrod': 16.5, 'slonce': 13.0}; suma = sum(G[d] for d in dach); u = -X + 1.6
    for i, d in enumerate(dach): v = u + (2 * X - 3.2) * G[d] / suma; pola[d](u, v - .6, los.pod('dach', i)); u = v
    pas_ulicy(b, 51.7, 25.7, 0, los.pod('ot'))


# ================================================================ 5. ATRIUM
def kurtyna(b, x0, x1, z0, z1, y, tyl=False, co=7.8):
    """Wysoka szklana ściana atrium dzielona białymi ryglami co dwa piętra (jedna tafla na 80 m wygląda jak błękitna płyta)."""
    m = max(1, int(round((z1 - z0) / co))); d = 1 if tyl else -1
    for i in range(m):
        a, c = z0 + (z1 - z0) * i / m, z0 + (z1 - z0) * (i + 1) / m; b.szyby(x0, x1, a, c - (.18 if i < m - 1 else 0), y, tyl, krok=5.3, slup=1.8)
        if i < m - 1: b.S.prost(x0, x1, min(y, y + d * .16), max(y, y + d * .16), c - .18, c, 'okladzina', bez='lp' + ('f' if tyl else 't'), barwa=BIELA)


def atrium(b, lewa=9, prawa=6, lustro=False, dach=('ladowisko', 'ogrod')):
    """Dwa biurowce spięte szklanym holem na całą wysokość: w środku drzewa, kładki z ludźmi, windy i kule światła."""
    S, los = b.S, b.los; s = -1 if lustro else 1; b.dzialka(77.7, 25.7); y0, y1 = -8.6, 8.8; hp = 3.9; zc = 5.9; XL, XP, a, c = -36.4, 36.4, -8.4, 7.4; zl, zp = zc + lewa * hp, zc + prawa * hp
    def bryla_(x0, x1, pieter, klucz, bialy, kon):          # kon: który bok styka się z atrium (tam bez zaokrąglenia)
        r = 3.4; n = 2 if b.dal else 5; P = []
        for cx, cy, k0, zao in ((x1 - r, y0 + r, -PI / 2, kon != 1), (x1 - r, y1 - r, 0.0, kon != 1), (x0 + r, y1 - r, PI / 2, kon != -1), (x0 + r, y0 + r, PI, kon != -1)):
            if zao: P += [(cx + r * math.cos(k0 + PI / 2 * i / n), cy + r * math.sin(k0 + PI / 2 * i / n)) for i in range(n + 1)]
            else: P.append((x1 if cx > (x0 + x1) / 2 else x0, y0 if k0 in (-PI / 2, PI) else y1))
        G_ = gesto(P, 7.4 if b.dal else 3.7); xa = x1 if kon == 1 else x0; styk = lambda k, x, y: abs(x - xa) < .05
        zt = b.pietra(G_, zc, [hp] * pieter, 4.8, .45, bialy, .55 if bialy else 0.0, wolne=styk, sal=2, klucz=klucz, zloto=(0,), gest=rzadko(lewa, .56, .24)); return G_, zt
    GL, zl = bryla_(XL, a, lewa, 'lewa', False, 1); GP, zp = bryla_(c, XP, prawa, 'prawa', True, -1); b.zebra(GL, zc, zl + .3, 1, .5, .24)
    # partery obu biurowców i hol w środku mają jedną posadzkę
    pokoj(b, 'open', XL + 1.6, a, y0 + 1.5, y1 - 1.5, .2, zc - .3, los.pod('pl')); pokoj(b, 'narady', c, XP - 1.6, y0 + 1.5, y1 - 1.5, .2, zc - .3, los.pod('pp'))
    for x0, x1 in ((XL + 1.6, a), (c, XP - 1.6)):
        b.szyby(x0, x1, .16, zc - .3, y0 + 1.5); b.szyby(x0, x1, .16, zc - .3, y1 - 1.5, True)
        for x in [x0 + (x1 - x0) * i / 3 for i in range(4)]: [b.walec(x, y, .32, .14, zc, 5 if b.dal else 8, BIEL) for y in (y0 + .8, y1 - .8)]
    b.szyby_boku(y0 + 1.5, y1 - 1.5, .16, zc - .3, XL + 1.6, False); b.szyby_boku(y0 + 1.5, y1 - 1.5, .16, zc - .3, XP - 1.6, True)
    for G_, mz in ((GL, 0), (GP, 0)): S.wielokat([(*p, zc) for p in G_[::-1]], 'okladzina', barwa=BIELA)
    za = zl - 3.4; ya, yb = y0 + 1.0, y1 - 1.0; w = c - a; nr = b.sala(a, c, ya, yb, .2, za, True, 5.0, 0.01, sufit=False, podloga=(LASTRYKO, LASTRYKO2)); l = los.pod('atrium')          # wnętrze atrium
    for k in range(lewa + 1):          # ściany atrium: jasne sale za szkłem, piętro po piętrze
        for x, wys, d in ((a, zl, 1), (c, zp, -1)):
            z = zc + hp * k
            if z + hp > wys + .1: continue          # piętra nad szklanym dachem atrium też mają ścianę
            p, q = ((x, ya), (x, yb)) if d < 0 else ((x, yb), (x, ya)); ile = 1 if b.dal else 3
            for i in range(ile):
                u, v = ya + (yb - ya) * i / ile, ya + (yb - ya) * (i + 1) / ile; e, f_ = ((x, v), (x, u)) if d > 0 else ((x, u), (x, v)); e, f_ = f_, e; pal = l.pod('s', k, d, i).szansa(.7); b.szyba(((*e, z + .4), (*f_, z + .4), (*f_, z + hp), (*e, z + hp)) if d > 0 else ((*e, z + .4), (*f_, z + .4), (*f_, z + hp), (*e, z + hp)), v - u, hp - .4, 3); b.pole_sali(e, f_, (e[0] - d * 2.8, e[1]), (f_[0] - d * 2.8, f_[1]), z + .4, z + hp - .02, pal, l.pod('p', k, d, i), WYKLAD, meble=lewa < 11 or (k < 6 or k > lewa - 7) and i != 1)
            b.f(((x + d * .02, ya, z), (x + d * .02, yb, z), (x + d * .02, yb, z + .4), (x + d * .02, ya, z + .4)), BIEL, na=(d, 0, 0))
    for x, wys, d in ((a, zl, 1), (c, zp, -1)): [b.plat(((x, u, zc), (x, v, zc), (x, v, wys), (x, u, wys)), 'okladzina', (d, 0, 0), barwa=BIELA) for u, v in ((y0, ya), (yb, y1))]          # paski między fasadą a szkłem atrium
    kurtyna(b, a, c, .16, za, ya); kurtyna(b, a, c, .16, za, yb, True)
    for i in range(2 if b.dal else 3):          # spadzisty szklany dach
        u, v = a + w * i / (2 if b.dal else 3), a + w * (i + 1) / (2 if b.dal else 3); ym = (ya + yb) / 2; b.szyba(((u, ya, za), (v, ya, za), (v, ym, za + 2.2), (u, ym, za + 2.2)), v - u, 8.0, 2); b.szyba(((v, yb, za), (u, yb, za), (u, ym, za + 2.2), (v, ym, za + 2.2)), v - u, 8.0, 2)
    m = max(1, int(round((za - zp - 1) / 3.9))) if za > zp + 1 else 0          # bok atrium nad niższym budynkiem
    for i in range(m): u, v = zp + 1 + (za - zp - 1) * i / m, zp + 1 + (za - zp - 1) * (i + 1) / m; b.szyba(((c, ya, u), (c, yb, u), (c, yb, v - .18), (c, ya, v - .18)), yb - ya, v - u - .18, 8); S.prost(c, c + .16, ya, yb, v - .18, v, 'okladzina', bez='lft', barwa=BIELA)
    for q in range(1, 2 + lewa // 2):          # kładki przez atrium, na przemian z przodu i z tyłu
        z = zc + hp * (2 * q - 1); y = ya + (yb - ya) * (.62 if q % 2 else .30)
        if z > min(zl, zp) - 2: break
        b.f(((a, y - 1.1, z), (c, y - 1.1, z), (c, y + 1.1, z), (a, y + 1.1, z)), JASNY, na=GORA); b.f(((a, y - 1.1, z - .3), (c, y - 1.1, z - .3), (c, y + 1.1, z - .3), (a, y + 1.1, z - .3)), BIEL, na=DOL); [b.scianka(p, r, z - .3, z, BIEL) for p, r in (((a, y - 1.1), (c, y - 1.1)), ((c, y + 1.1), (a, y + 1.1)))]; b.balustrada([(a, y - 1.05), (c, y - 1.05)], z); b.balustrada([(a, y + 1.05), (c, y + 1.05)], z)
        for i in range(3): b.osoba(a + w * l.u(.1, .9), y + l.u(-.5, .5), z, PI * l.i(0, 1) + l.u(-.3, .3), l.pod('kl', q, i), idzie=True)
    for i, x in enumerate((a + 2.4, c - 2.4)):          # drzewa atrium i windy
        b.walec(x, ya + 3.2, 1.5, .2, .8, 7 if b.dal else 14, BIEL, czapka=ZIEMIA); b.drzewo(x, ya + 3.2, .7, 11.5 - 2 * i, 2.5, l.pod('d', i)); b.prost(x - .9, x + .9, yb - 2.0, yb - .4, .2, za - 3 if i == 0 else min(za - 3, zp), miesz(BIEL, MORSKI, .35)); zk = 4 + (za - 12) * (.3 + .5 * i); b.prost(x - .8, x + .8, yb - 2.5, yb - 2.02, zk, zk + 2.4, JASNE, moc=.22, dzien=.6, bez='')
    [b.zielona_sciana(a + 4.6, c - 4.6, yb - 1.0 if d < 0 else yb - .62, .2, min(zl, zp + 6) - 4, l.pod('ziel', d), d) for d in (-1, 1)]; b.recepcja((a + c) / 2, ya + 7.6, .2, -PI / 2, l.pod('rec'), 5.0)
    for i in range(7): b.osoba(a + w * l.u(.12, .88), ya + l.u(4.2, 6.6), .2, l.u(0, TAU), l.pod('o', i), idzie=i % 3 > 0)
    for i in range(6 if b.dal else max(14, int(za / 3))): z = 8 + (za - 12) * ((i * .382) % 1.0); x, y = a + w * (.2 + .6 * ((i * .618) % 1.0)), ya + (yb - ya) * (.25 + .5 * ((i * .27) % 1.0)); b.kula(x, y, z, .34, JASNE, .40, 4)
    for i in range(int((za - 3) / 4)): b.lampa((a + c) / 2 + (-1) ** i * 2, (ya + yb) / 2, 4 + 4 * i, 11.0, 2.0, nr)
    for x in (a, c): S.prost(x - .22, x + .22, ya - .45, ya + .05, .14, za + .3 if x == a else max(zp, za) + .3, 'okladzina', bez='dt', barwa=BIELA); (None if b.dal else S.pf(x - .06, x + .06, 1, za, ya - .47, 'zloto'))
    b.wejscie((a + c) / 2, ya, 6.4, 4.2, 3.6)
    for G_, zt, x0, x1, d in ((GL, zl, XL, a, dach[0]), (GP, zp, c, XP, dach[1])):
        b.attyka(G_, zt, .8); u, v, dl = x0 + 1.6, x1 - 1.4, los.pod('dach', d)
        if d == 'ladowisko': b.ladowisko(u + 6.6, .1, zt, 6.4, dl); b.taras(u + 14.0, v, y0 + 1.6, y1 - 1.6, zt, dl.pod('t'), 4)
        else: b.ogrod(u, u + (v - u) * .62, y0 + 1.4, y1 - 1.4, zt, dl.pod('o'), 5, 5.2); b.taras(u + (v - u) * .62 + .6, v, y0 + 1.6, y1 - 1.6, zt, dl.pod('t'), 3)
    pas_ulicy(b, 77.7, 25.7, (a + c) / 2, los.pod('ot'))


# ================================================================ 6. OGRÓD W SZKLE
def ogrod_w_szkle(b, wciecia=((2, 4, 1, -1), (5, 7, -1, -1), (6, 8, 1, 1)), pieter=9, dach='ogrod'):
    """Smukły szklany blok z ogrodami wyciętymi w narożnikach. Wcięcie: (piętro od, do, strona x, strona y)."""
    S, los = b.S, b.los; b.dzialka(25.7, 25.7); A = 10.3; zc = 5.9; hp = 3.9; e = 1.2; hs = [hp] * pieter; r = 3.0; k = 1 if b.dal else 5; c0 = -.6; b.lekkie = 1.0 if pieter < 11 else .7
    P = gesto(prostokat(-A, A, -A + c0, A + c0, r, k), 7.6 if b.dal else 3.45); wol = lambda q, x, y: any(a <= q < d and x * sx > e - .2 and (y - c0) * sy > e - .2 for a, d, sx, sy in wciecia)
    # punkty podziału na osiach wcięć, żeby ściana kończyła się dokładnie przy ogrodzie
    P2 = []; n = len(P)
    for i in range(n):
        p, q = P[i], P[(i + 1) % n]; P2.append(p); T_ = sorted((v - p[ax]) / (q[ax] - p[ax]) for ax, v in ((0, e), (0, -e), (1, c0 + e), (1, c0 - e)) if (p[ax] - v) * (q[ax] - v) < -1e-6 and abs(p[1 - ax] - q[1 - ax]) < 1e-6); P2 += [(p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t) for t in T_]
    P = [p for i, p in enumerate(P2) if math.dist(p, P2[i - 1]) > .05]; zt = b.pietra(P, zc, hs, 4.4, .45, True, .5, wolne=wol, sal=2, klucz='blok', zloto=(0,), gest=rzadko(pieter, .56, .22)); zk = lambda q: zc + hp * q
    for i, (a, d, sx, sy) in enumerate(wciecia):          # ogród w narożniku: podłoga, sufit, dwie szklane ściany sal, drzewa
        l = los.pod('w', i); z0, z1 = zk(a) + .45, zk(d); xi, yi = sx * e, c0 + sy * e; K = [p for p in P if p[0] * sx > e - .03 and (p[1] - c0) * sy > e - .03]; K.sort(key=lambda p: math.atan2((p[1] - c0) * sy, p[0] * sx)); O = [(xi, yi)] + K; O = O if sx * sy > 0 else O[::-1]
        b.f([(*p, z0) for p in O], DESKA, na=GORA); b.f([(*p, z1) for p in O], BIEL, na=DOL); E = odsuniety(O, .5); [S.wielokat(((*E[j], z0 - .45), (*E[(j + 1) % len(E)], z0 - .45), (*E[(j + 1) % len(E)], z0 + .02), (*E[j], z0 + .02)), 'okladzina', barwa=BIELA) for j in range(len(E))]; [S.wielokat(((*E[j], z0 + .02), (*E[(j + 1) % len(E)], z0 + .02), (*O[(j + 1) % len(E)], z0 + .02), (*O[j], z0 + .02)), 'okladzina', barwa=BIELA) for j in range(len(E))]
        kx, ky = sx * (A - .05), c0 + sy * (A - .05)
        for p, q in (((xi, yi), (kx, yi)), ((xi, yi), (xi, ky))):
            nn = (0, sy) if p[1] == q[1] else (sx, 0); p, q = (p, q) if (q[1] - p[1]) * nn[0] - (q[0] - p[0]) * nn[1] > 0 else (q, p); m = 1 if b.dal else 2
            for j in range(m):
                g = lambda t: (p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t); u, v = g(j / m), g((j + 1) / m)
                for h in range(d - a): za = zk(a + h) + .45; b.szyba(((*u, za), (*v, za), (*v, za + hp - .45), (*u, za + hp - .45)), math.dist(u, v), hp - .45, 3); b.pole_sali(u, v, (u[0] - nn[0] * 3.0, u[1] - nn[1] * 3.0), (v[0] - nn[0] * 3.0, v[1] - nn[1] * 3.0), za, za + hp - .48, True, l.pod(j, h, nn[0]), WYKLAD, meble=pieter < 11 or h == 0); (None if h == 0 else b.f(((*u, za - .45), (*v, za - .45), (*v, za), (*u, za)), BIEL, na=(nn[0], nn[1], 0)))
        s0, s1 = e + 1.2, A - 1.6; xs = sorted((sx * s0, sx * s1)); ys = sorted((c0 + sy * s0, c0 + sy * s1)); b.trawnik(prostokat(*xs, *ys, 0 if b.dal else 1.4, 3), z0, .4)
        for j, (u, v, R) in enumerate(((.35, .35, 1.8), (.72, .66, 1.9))): tx, ty = sx * (s0 + (s1 - s0) * u), c0 + sy * (s0 + (s1 - s0) * v); b.drzewo(tx, ty, z0 + .3, (z1 - z0 - .7) * l.pod('h', j).u(.86, 1.0), min(R, 12.6 - abs(tx), 12.6 - abs(ty)), l.pod('d', j))          # korona nie wychodzi za działkę
        for j in range(1 if b.dal else 5): b.krzew(sx * l.u(s0 + .5, s1 - .4), c0 + sy * l.u(s0 + .5, s1 - .4), z0 + .29, l.u(.5, .72), l.u(.5, .85), l.pod('k', j), lisci=9, kwiat=(KORAL, None, ROZ, MIOD)[j % 4])
        B = [p for p in O if p != (xi, yi)]; b.balustrada([(p[0] - .2 * sx, p[1] - .2 * sy) for p in B], z0); [b.osoba(sx * (A - 1.1), c0 + sy * l.u(e + 1, A - 3), z0, l.u(0, TAU), l.pod('o', j)) for j in range(2)]; b.osoba(sx * l.u(e + 1, A - 3), c0 + sy * (A - 1.1), z0, l.u(0, TAU), l.pod('o2')); b.lampa(sx * (A + e) / 2, c0 + sy * (A + e) / 2, z1 - .8, 9.0, 2.0, 1); b.girlanda([(sx * (e + .5), c0 + sy * (A - .8)), (sx * (A - .8), c0 + sy * (e + .5))], z1 - .5, 1.5, .4, 1.4)
    B = A - 1.5; hol(b, -B, B, -B + c0, B + c0, .2, zc - .3, los.pod('hol'), 2, tyl=False)
    for p, q in ((-B, B),): b.szyby(p, q, .16, zc - .3, -B + c0); b.szyby(p, q, .16, zc - .3, B + c0, True); b.szyby_boku(-B + c0, B + c0, .16, zc - .3, B, True); b.szyby_boku(-B + c0, B + c0, .16, zc - .3, -B, False)
    S.wielokat([(*p, zc) for p in P[::-1]], 'okladzina', barwa=BIELA); [b.walec(sx * (A - 1.0), c0 + sy * (A - 1.0), .32, .14, zc, 5 if b.dal else 8, BIEL) for sx in (-1, 1) for sy in (-1, 1)]; b.wejscie(0, -B + c0, 5.0, 3.8, 2.6); b.attyka(P, zt, .8)
    if dach == 'ogrod': b.ogrod(-A + 1.3, 2.2, -A + c0 + 1.4, A + c0 - 1.4, zt, los.pod('do'), 4, 5.0); b.taras(3.0, A - 1.3, -A + c0 + 1.6, A + c0 - 1.6, zt, los.pod('dt'), 3)
    else: b.ladowisko(-2.6, c0 - 2.0, zt, 6.4, los.pod('dl')); b.taras(4.6, A - 1.2, -A + c0 + 1.6, A + c0 - 1.6, zt, los.pod('dt'), 3, False); b.ogrod(-A + 1.4, 3.6, c0 + 5.0, A + c0 - 1.3, zt, los.pod('do'), 2, 4.4)
    l = los.pod('ot'); [b.rabata(x - 2.6, x + 2.6, -12.4, -11.1, l.pod('r', i), 0) for i, x in enumerate((-9.4, 9.4))]; [b.kinkiet(x, -12.4, .14, .95) for x in (-4.6, 4.6)]
    for s in (-1, 1): b.rabata(min(s * 11.6, s * 12.6), max(s * 11.6, s * 12.6), -9.5, 9.0, l.pod('b', s), 0, kwiat=(None, (.8, .74, .62), None))
    [b.rabata(x - 3.4, x + 3.4, 10.75, 12.35, l.pod('t', i), 1, 5.0, 1.1) for i, x in enumerate((-8.0, 0, 8.0))]


# ================================================================ 7. DZIEDZINIEC
def dziedziniec(b, dach=('ogrod', 'taras', 'ladowiska', 'slonce'), pieter=5):
    """Kwartał biur wokół placu pod szklaną kopułą; na dachu dookoła kopuły cztery różne ogrody i tarasy."""
    S, los = b.S, b.los; b.dzialka(77.7, 77.7); A, J = 35.6, 19.5; zc = 6.0; hp = 3.9; hs = [hp] * pieter; kr = 3 if b.dal else 7; P = gesto(prostokat(-A, A, -A, A, 9.5, kr), 7.6 if b.dal else 3.8); zt = zc + hp * pieter; yb = 9.0
    brama_ = lambda k, x, y: k < 2 and y < -A + .5 and abs(x) < yb          # wejście: wycięty na dwa piętra portal
    P2 = [];
    for p, q in zip(P, P[1:] + P[:1]):
        P2.append(p)
        for v in (-yb, yb):
            if (p[0] - v) * (q[0] - v) < -1e-6 and abs(p[1] - q[1]) < 1e-6 and p[1] < 0: P2.append((v, p[1]))
    P = sorted_ring(P2); n = 20 if b.dal else 40; K = promienie(prostokat(-J, J, -J, J, 9.0, 6), 0, 0, [TAU * (i + .5) / n - PI / 2 for i in range(n)])          # dziedziniec: szklane galerie pięter
    b.pietra(P, zc, hs, 5.2, .5, True, .7, wolne=brama_, sal=3, klucz='zew', zloto=(0, pieter - 1), dziura=K)
    for k in range(pieter + 1):
        z = zc + hp * (k - 1) if k else .2; h = hp if k else zc - .2
        for i in range(n):
            j = (i + 1) % n; p, q = K[j], K[i]; mx, my = (p[0] + q[0]) / 2, (p[1] + q[1]) / 2; d = math.sqrt(mx * mx + my * my); out = lambda v, t: (v[0] * (1 + t / d), v[1] * (1 + t / d)); l = los.pod('dz', k, 2 * i if b.dal else i); prz = k < 1 and my < 0 and abs(mx) < yb - 1
            if prz: continue
            if k: S.wielokat(((*out(p, -1.4), z), (*out(q, -1.4), z), (*out(q, -1.4), z + .45), (*out(p, -1.4), z + .45)), 'okladzina', barwa=BIELA); b.f(((*out(p, -1.4), z + .45), (*out(q, -1.4), z + .45), (*q, z + .45), (*p, z + .45)), JASNY, na=GORA); b.f(((*out(p, -1.4), z), (*out(q, -1.4), z), (*q, z), (*p, z)), BIEL, na=DOL); b.balustrada([out(p, -1.35), out(q, -1.35)], z + .45)
            b.szyba(((*p, z + .45), (*q, z + .45), (*q, z + h), (*p, z + h)), math.dist(p, q), h - .45, 2); b.pole_sali(p, q, out(p, 3.2), out(q, 3.2), z + .45, z + h - .02, l.szansa(.72), l, (WYKLAD, DESKA, LASTRYKO)[k % 3], meble=i % 2 == 0)
            if k and l.szansa(.16): x, y = out(((p[0] + q[0]) / 2, (p[1] + q[1]) / 2), -.7); b.osoba(x, y, z + .46, l.u(0, TAU), l.pod('g'), idzie=True)
    # plac pod kopułą: posadzka, fontanna, drzewa, stoliki
    nr = 100 + len(b.sale); b.sale.append(lambda Q: (np.abs(Q[:, 0]) < J) & (np.abs(Q[:, 1]) < J) & (Q[:, 2] > .1) & (Q[:, 2] < zt + 8)); l = los.pod('plac')
    b.f([(*p, .2) for p in K], KREM, na=GORA); b.obrecz(0, 0, 7.4, 9.2, .22, 14 if b.dal else 36, JASNY); b.obrecz(0, 0, 13.2, 14.4, .22, 14 if b.dal else 36, KREM2); b.obrecz(0, 0, 14.4, 14.7, .23, 14 if b.dal else 36, ZLOTO)
    m = 12 if b.dal else 26; b.walec(0, 0, 4.4, .2, .7, m, BIEL); b.obrecz(0, 0, 3.9, 4.4, .7, m, JASNY); b.tarcza(0, 0, 3.9, .56, m, (.04, .40, .44), moc=.20, dzien=.35); b.walec(0, 0, .3, .5, 6.5, 5, ZLOTO, r1=.12); b.planeta_(0, 0, 8.2, 1.9)
    for i in range(8): a = TAU * (i + .5) / 8; x, y = 11.2 * math.cos(a), 11.2 * math.sin(a); b.walec(x, y, 1.25, .2, .75, 6 if b.dal else 12, BIEL, czapka=ZIEMIA); b.drzewo(x, y, .7, l.pod('h', i).u(7.0, 9.4), 2.3, l.pod('d', i)); b.krzew(x + .5, y, .7, .6, .5, l.pod('kr', i), lisci=8, kwiat=(KORAL, ROZ, MIOD)[i % 3])
    for i in range(10): a = TAU * i / 10 + .15; b.stolik(16.3 * math.cos(a), 16.3 * math.sin(a), .22, l.pod('s', i), (KORAL, MORSKI, MIOD, None)[i % 4], l.pod('so', i).wybor((1, 2, 3)))
    for i in range(34): a, r = l.pod('a', i).u(0, TAU), l.pod('r', i).u(5.2, 15.4); b.osoba(r * math.cos(a), r * math.sin(a), .22, l.u(0, TAU), l.pod('o', i), idzie=i % 4 > 0)
    for i in range(12): a = TAU * i / 12; b.lampa(13 * math.cos(a), 13 * math.sin(a), zt - 4, 26.0, 3.0, nr); b.lampa(6 * math.cos(a), 6 * math.sin(a), 5.5, 3.4, 1.0, nr); b.kula(9.5 * math.cos(a), 9.5 * math.sin(a), zt - 5 - 2.2 * (i % 3), .42, JASNE, .42, 4)
    # przejście z ulicy na plac, parter i dach
    for s in (-1, 1): b.f(((s * yb, -A, .2), (s * yb, -J - .5, .2), (s * yb, -J - .5, zc + 2 * hp), (s * yb, -A, zc + 2 * hp)), miesz(BIEL, MORSKI, .25), na=(-s, 0, 0), moc=.11, dzien=.5)
    b.f(((-yb, -A - .5, .2), (yb, -A - .5, .2), (yb, -J + 1, .2), (-yb, -J + 1, .2)), JASNY, na=GORA, moc=.10, dzien=.5); b.f(((-yb, -A - .6, zc + 2 * hp), (yb, -A - .6, zc + 2 * hp), (yb, -J - .5, zc + 2 * hp), (-yb, -J - .5, zc + 2 * hp)), BIEL, na=DOL, moc=.12, dzien=.5); b.f(((-yb, -J - 3.4, zc), (yb, -J - 3.4, zc), (yb, -J - 3.4, zc + 2 * hp), (-yb, -J - 3.4, zc + 2 * hp)), KREM, na=(0, -1, 0), moc=.10, dzien=.5)
    wstega(S, lamana([(-yb - 1.0, .14), (-yb - 1.0, zc + 2 * hp + 1.0), (yb + 1.0, zc + 2 * hp + 1.0), (yb + 1.0, .14)], [0, 5, 5, 0], 2 if b.dal else 8), -A - 2.4, -A + 1.2, 1.1); [b.osoba(l.u(-6, 6), l.u(-A, -J - 2), .22, PI / 2 * l.wybor((-1, 1)), l.pod('we', i), idzie=True) for i in range(8)]
    R = gesto(prostokat(-A + 1.7, A - 1.7, -A + 1.7, A - 1.7, 8.0, kr), 9.0 if b.dal else 5.2); m = len(R)
    for i in range(m):
        p, q = R[i], R[(i + 1) % m]
        if p[1] < -A + 2 and q[1] < -A + 2 and abs((p[0] + q[0]) / 2) < yb: continue
        d_ = math.sqrt(((p[0] + q[0]) / 2) ** 2 + ((p[1] + q[1]) / 2) ** 2); o_ = lambda v: (v[0] * (1 - 4.8 / d_), v[1] * (1 - 4.8 / d_)); b.szyba(((*p, .16), (*q, .16), (*q, zc), (*p, zc)), math.dist(p, q), zc - .16, 3); b.pole_sali(p, q, o_(p), o_(q), .2, zc - .02, los.pod('pa', i).szansa(.8), los.pod('pm', i), LASTRYKO)
    S.wielokat([(*p, zc) for p in P[::-1]], 'okladzina', barwa=BIELA) if False else None; zd = zt + .8; F = odsuniety(P, .7); KZ = promienie(prostokat(-J - 1.2, J + 1.2, -J - 1.2, J + 1.2, 9.6, 6), 0, 0, [TAU * (i + .5) / n - PI / 2 for i in range(n)]); Z = promienie(F, 0, 0, [TAU * (i + .5) / n - PI / 2 for i in range(n)])
    for i in range(len(F)): j = (i + 1) % len(F); S.wielokat(((*F[i], zt), (*F[j], zt), (*F[j], zd), (*F[i], zd)), 'okladzina', barwa=BIELA); E = odsuniety(P, .73); S.wielokat(((*E[i], zt + .33), (*E[j], zt + .33), (*E[j], zt + .49), (*E[i], zt + .49)), 'zloto'); S.wielokat(((*F[j], zt), (*F[i], zt), (*P[i], zt), (*P[j], zt)), 'okladzina', barwa=BIELA)
    dach_z_dziura(b, F, KZ, zd)
    for i in range(n): j = (i + 1) % n; S.wielokat(((*KZ[i], zd), (*KZ[j], zd), (*KZ[j], zd + 1.2), (*KZ[i], zd + 1.2)), 'okladzina', barwa=BIELA); S.wielokat(((*KZ[i], zd + 1.2), (*KZ[j], zd + 1.2), (*K[j], zd + 1.2), (*K[i], zd + 1.2)), 'okladzina', barwa=BIELA); b.f(((*K[j], zt - .3), (*K[i], zt - .3), (*K[i], zd + 1.2), (*K[j], zd + 1.2)), CIEPLE, na=(-K[i][0], -K[i][1], 0), moc=.14, dzien=.4)
    b.kopula(K, zd + 1.15, 8.6, 5); u, v = J + 2.6, A - 1.4          # cztery boki dachu
    boki = ((-v + 1.5, v - 1.5, -v, -u), (u, v, -u + 1.0, u - 1.0), (-v + 1.5, v - 1.5, u, v), (-v, -u, -u + 1.0, u - 1.0))
    for i, ((x0, x1, y0, y1), d) in enumerate(zip(boki, dach)):
        l = los.pod('dach', i); wz = x1 - x0 > y1 - y0
        if d == 'ogrod': (b.ogrod(x0, (x0 + x1) / 2 - 5, y0, y1, zd, l, 5, 5.6), b.ogrod((x0 + x1) / 2 + 5, x1, y0, y1, zd, l.pod(2), 5, 5.6), b.taras((x0 + x1) / 2 - 4.4, (x0 + x1) / 2 + 4.4, y0 + .4, y1 - .4, zd, l.pod(3), 4, False)) if wz else b.ogrod(x0, x1, y0, y1, zd, l, 7, 5.6)
        elif d == 'taras': b.taras(x0, x1, y0, y1, zd, l, 8)
        elif d == 'ladowiska': r = min(y1 - y0, 13) / 2 - .2; [b.ladowisko(x0 + r + 1 + q * (2 * r + 1.4), (y0 + y1) / 2, zd, r, l.pod(q), q != 1) for q in range(3)]; b.ogrod(x0 + 3 * (2 * r + 1.6), x1, y0, y1, zd, l.pod('o'), 4, 5.2)
        else: b.panele(x0 + .4, x1 - .4, y0 + .6, y1 - .6, zd, 2.5)
    # otoczenie działki
    l = los.pod('ot'); nr_ = 0
    for s in (-1, 1):
        for i in range(3): x = s * (15.5 + i * 7.6); nr_ += 1; b.rabata(min(x - 2.9, x + 2.9), max(x - 2.9, x + 2.9), -38.4, -36.9, l.pod('f', s, i), 1, 5.6, 1.02) if abs(x) < 34 else None
        for q in range(4): y = -27 + q * 18; b.rabata(min(s * 36.9, s * 38.4), max(s * 36.9, s * 38.4), y - 7.4, y + 7.4, l.pod('b', s, q), 2, 5.4, 1.02)
        for sy in (-1, 1): KK = [(s * x, sy * y) for x, y in ((38.3, 31.0), (38.3, 38.3), (31.0, 38.3), (34.2, 34.2))]; b.trawnik(KK if s * sy > 0 else KK[::-1], .14, .32); b.drzewo(s * 36.6, sy * 36.6, .3, 7.4, 1.6, l.pod('n', s, sy))
    [b.rabata(-27 + q * 18 - 7.4, -27 + q * 18 + 7.4, 36.9, 38.4, l.pod('t', q), 2, 5.4, 1.02) for q in range(4)]; [b.kinkiet(x, -38.3, .14, .95) for x in (-24, -11.5, 11.5, 24)]


def sorted_ring(P):
    """Obrys bez powtórzeń, z zachowaną kolejnością."""
    W = []
    for p in P:
        if not W or math.dist(p, W[-1]) > .05: W.append(p)
    if math.dist(W[0], W[-1]) < .05: W.pop()
    # wierzchołki wstawione na boku mogą być poza kolejnością: sortowanie po kącie (obrys jest gwiaździsty względem środka)
    return sorted(W, key=lambda p: (math.atan2(p[1], p[0]) + PI / 2 + 1e-9) % TAU)


def dach_z_dziura(b, F, K, z):
    """Płaski dach między obrysem F i otworem K (oba gwiaździste względem środka)."""
    kat = lambda p: (math.atan2(p[1], p[0]) + PI / 2) % TAU; A = sorted([(kat(p), p, 0) for p in F] + [(kat(p), p, 1) for p in K]); pf, pk = max(F, key=kat), max(K, key=kat)
    for _, p, t in A + A[:1]:
        q = (pf, p, pk) if t == 0 else (pk, pf, p); (None if min(math.dist(q[0], q[1]), math.dist(q[1], q[2]), math.dist(q[0], q[2])) < 1e-6 else b.plat([(*v, z) for v in q], 'dach', GORA, barwa=(1.32, 1.28, 1.18)))
        if t == 0: pf = p
        else: pk = p


def _planeta(b, x, y, z, R):
    """Kula Ziemi ze złotym pierścieniem, znak Terra Novy (jak w galeriach handlowych)."""
    import wnetrze
    wnetrze.Pasaz.planeta(b, x, y, z, R)


Wysoki.planeta_ = _planeta; import wnetrze as _w; Wysoki.LADY = _w.Pasaz.LADY          # noqa: E402,E702

MODELE2 = {
    'tn-br-52x26-n-z1': (rama, dict(), (51.7, 25.7), 'n', (6.5, 3.95), 7, True, (26000, 4200)),
    'tn-br-52x26-n-z2': (rama, dict(dach=('ogrod', 'slonce', 'taras'), wciecia=((1, 3, -14.6, -3.6),), wciecia_tyl=((2, 4, 3.6, 14.6),)), (51.7, 25.7), 'n', (6.5, 3.95), 7, True, (26000, 4200)),
    'tn-br-52x26-n-z3': (rama, dict(pieter=8, dach=('taras', 'ogrod', 'ladowisko'), wciecia=((1, 3, 3.6, 14.6), (5, 7, -14.6, -3.6)), wciecia_tyl=((2, 4, -14.6, -3.6), (5, 7, 3.6, 14.6))), (51.7, 25.7), 'n', (6.5, 3.95), 9, True, (28000, 4600)),
    'tn-ba-78x26-n-z3': (atrium, dict(lewa=8, prawa=7, dach=('ogrod', 'ogrod')), (77.7, 25.7), 'n', (5.9, 3.9), 9, True, (51000, 7000)),
    'tn-bg-26x26-n-z3': (ogrod_w_szkle, dict(wciecia=((1, 3, 1, 1), (4, 7, 1, -1), (7, 9, -1, 1)), pieter=10, dach='ogrod'), (25.7, 25.7), 'n', (5.9, 3.9), 11, True, (31000, 5600)),
    'tn-ba-78x26-n-z1': (atrium, dict(), (77.7, 25.7), 'n', (5.9, 3.9), 10, True, (51000, 7000)),
    'tn-ba-78x26-n-z2': (atrium, dict(lewa=7, prawa=5, dach=('ogrod', 'ladowisko')), (77.7, 25.7), 'n', (5.9, 3.9), 8, True, (51000, 7000)),
    'tn-bg-26x26-n-z1': (ogrod_w_szkle, dict(), (25.7, 25.7), 'n', (5.9, 3.9), 10, True, (29000, 5200)),
    'tn-bg-26x26-n-z2': (ogrod_w_szkle, dict(wciecia=((1, 3, -1, -1), (4, 6, 1, -1), (5, 7, -1, 1)), pieter=8, dach='ladowisko'), (25.7, 25.7), 'n', (5.9, 3.9), 9, True, (29000, 5200)),
    # wysokie wersje na poziomy 3 i 4: pierwszy rząd przy ulicy ma tylko 25,7 m głębokości, wieże stoją za nim
    'tn-br-52x26-h-z1': (rama, dict(pieter=17, wciecia=((3, 5, 3.6, 14.6), (8, 10, -14.6, -3.6), (13, 15, 3.6, 14.6)), wciecia_tyl=((4, 6, -14.6, -3.6), (10, 12, 3.6, 14.6))), (51.7, 25.7), 'h', (6.5, 3.95), 18, True, (40000, 6800)),
    'tn-br-52x26-h-z2': (rama, dict(pieter=23, dach=('ogrod', 'ladowisko', 'taras'), wciecia=((2, 4, -14.6, -3.6), (7, 9, 3.6, 14.6), (13, 15, -14.6, -3.6), (19, 21, 3.6, 14.6)), wciecia_tyl=((5, 7, 3.6, 14.6), (12, 14, -14.6, -3.6), (17, 19, 3.6, 14.6))), (51.7, 25.7), 'h', (6.5, 3.95), 24, True, (47000, 8200)),
    'tn-ba-78x26-h-z1': (atrium, dict(lewa=19, prawa=13), (77.7, 25.7), 'h', (5.9, 3.9), 20, True, (66000, 10000)),
    'tn-ba-78x26-h-z2': (atrium, dict(lewa=23, prawa=12, dach=('ogrod', 'ladowisko')), (77.7, 25.7), 'h', (5.9, 3.9), 24, True, (67000, 10500)),
    'tn-bg-26x26-h-z1': (ogrod_w_szkle, dict(pieter=21, wciecia=((2, 4, 1, -1), (5, 8, -1, -1), (9, 11, 1, 1), (12, 15, 1, -1), (16, 18, -1, 1), (17, 20, 1, 1))), (25.7, 25.7), 'h', (5.9, 3.9), 22, True, (40000, 6400)),
    'tn-bg-26x26-h-z2': (ogrod_w_szkle, dict(pieter=26, dach='ladowisko', wciecia=((1, 3, -1, -1), (4, 7, 1, -1), (8, 10, -1, 1), (11, 14, -1, -1), (15, 17, 1, 1), (18, 21, 1, -1), (22, 24, -1, -1))), (25.7, 25.7), 'h', (5.9, 3.9), 27, True, (49000, 8700)),
    'tn-bd-78x78-n-z1': (dziedziniec, dict(), (77.7, 77.7), 'n', (6.0, 3.9), 6, False, (70000, 10000)),
    'tn-bd-78x78-n-z2': (dziedziniec, dict(dach=('taras', 'ogrod', 'ogrod', 'slonce'), pieter=4), (77.7, 77.7), 'n', (6.0, 3.9), 5, False, (70000, 10000)),
}
