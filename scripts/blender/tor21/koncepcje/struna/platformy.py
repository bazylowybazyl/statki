# PLATFORMY-PŁASZCZKI: jedno ciało bez ramy. Szerokie skrzydła płyną nad szczelinami cewek, grzbiet wznosi się w siodło pod
# kadłubem, a z wysuwnych gniazd w skrzydłach wyrastają trójczłonowe palce, które obejmują burty. Strona kosmosu dostaje
# podwiniętą krawędź („dłoń”) i grubsze palce, bo tam pcha 15 g. Ten sam kształt służy Atlasowi i statkom od 64 do 634 m,
# zmienia się tylko miara `g` (1 = Atlas) i proporcje policzone z kadłuba.
import math
import numpy as np
import warsztat as w
import statki
import rzezba as R
from rzezba import K, V3
import tor

PORC, KOSC, TYT, GRA, MOS, SAT, CIEMNY = tor.PORC, tor.KOSC, tor.TYT, tor.GRA, tor.MOS, tor.SAT, tor.CIEMNY
SZCZELINA = w.nowy_kolor('Struna • szczelina lewitacji', (.07, .46, .58), 1.0)
OBRYS = w.nowy_kolor('Struna • obrys platformy', (.72, .90, 1.0), .85)
ZACISK = w.nowy_kolor('Struna • zacisk', (.10, .80, .95), 1.0)
ZAR = w.nowy_kolor('Struna • skrzela', (1.0, .40, .10), .81)
GUMA = w.void
STAL = w.nowy_kolor('Struna • stal palców', (.135, .152, .172))

# miara g, przód i tył [m], półszerokość, dno, szerokość siodła (część szerokości kadłuba), palce: x jako część długości, wysokość wargi
MIARY = {
    'atlas': dict(g=1.0, przod=905, tyl=-945, pol=436, dno=-448, siodlo=.40, palce=(.55, .29, .03, -.23, -.49), lekkie=(.50, .16, -.16, -.49), warga=150),
    'jacht': dict(g=.34, przod=272, tyl=-292, pol=168, dno=-249, siodlo=.42, palce=(.44, .10, -.28, -.68), lekkie=(.30, -.10, -.62), warga=50),
    'liniowiec': dict(g=.36, przod=316, tyl=-318, pol=172, dno=-249, siodlo=.62, palce=(.72, .38, .02, -.36, -.74), lekkie=(.56, 0, -.60), warga=54),
    'niszczyciel': dict(g=.30, przod=196, tyl=-204, pol=158, dno=-249, siodlo=.34, palce=(.62, .22, -.24, -.70), lekkie=(.46, -.16, -.66), warga=44),
    'fregata': dict(g=.24, przod=150, tyl=-156, pol=132, dno=-249, siodlo=.40, palce=(.54, .04, -.56), lekkie=(.34, -.50), warga=32),
    'kurier': dict(g=.15, przod=104, tyl=-108, pol=112, dno=-249, siodlo=.60, palce=(.46, -.50), lekkie=(.0,), warga=18),
}
UCHWYT = dict(jacht=-168.0, liniowiec=-176.0, niszczyciel=-184.0, fregata=-196.0, kurier=-214.0)


def uchwyt_z(nazwa): return UCHWYT[nazwa]


class Plaszczka:
    """Kształt ciała: przekrój w każdym x z tych samych punktów, więc gniazda palców, skrzela i światła siedzą na powierzchni."""

    def __init__(s, nazwa, kierunek=1):
        q = MIARY[nazwa]; s.k = statki.kadlub(nazwa, None if nazwa == 'atlas' else UCHWYT[nazwa], kierunek); s.g = q['g']; s.q = q; s.nazwa = nazwa
        s.x1, s.x0, s.zb = q['przod'], q['tyl'], q['dno']; s.kx0, s.kx1 = s.k.lo[0], s.k.hi[0]; g = s.g
        s.szer = max(-s.k.lo[1], s.k.hi[1]); s.S = s.szer * q['siodlo']
        # wysokość siodła: wygładzona dolna obwiednia spodu kadłuba, ku końcom opada w dziób i ogon płaszczki
        xs = np.linspace(s.kx0, s.kx1, 90); h = np.array([v if (v := s.k.spod(x, 0, 7 * g + 4, s.S)) is not None else np.nan for x in xs]); h = np.where(np.isfinite(h), h, np.nanmax(h))
        ok = max(2, int(48 * g / (xs[1] - xs[0])) + 1); h = np.array([h[max(0, i - ok):i + ok + 1].min() for i in range(len(h))]); r = np.ones(2 * ok + 1) / (2 * ok + 1)
        s.hx, s.hz = xs, np.convolve(np.pad(h, ok, 'edge'), r, 'valid') - 9 * g - 1.0
        s.T = 60 * g

    def warunek(s, x):
        """Udział wzdłuż ciała: 1 na środku, 0 na dziobie i ogonie."""
        return (x - s.x0) / (s.x1 - s.x0)

    def pol(s, x, strona=1):
        t = s.warunek(x); p = R.wart((0, .06, .14, .24, .36, .50, .60, .72, .84, .93, .98, 1), (.03, .09, .19, .42, .76, .98, 1.0, .93, .70, .42, .20, .04), t)
        return float(p) * s.q['pol'] * (1 if strona > 0 else .90)

    def siodlo(s, x):
        t = s.warunek(x); e = float(R.wart((0, .10, .22, .37, .74, .90, 1), (0, .06, .42, 1, 1, .30, 0), t)); z0 = s.zb + s.T * float(R.wart((0, .1, .9, 1), (.36, .70, .70, .40), t))
        z = float(np.interp(x, s.hx, s.hz)); return z0 + (z - z0) * e, max(s.S * (.09 + .91 * e ** .8), 4 * s.g)

    def warga(s, x):
        t = s.warunek(x); return s.q['warga'] * float(R.wart((0, .16, .34, .52, .72, .88, 1), (0, .02, .62, 1, .74, .06, 0), t))

    PKT = 34
    def przekroj(s, x):
        """→ punkty (y, z) i nazwy pasów między nimi; obieg w lewo (patrząc od dziobu ku rufie wnętrze po lewej)."""
        g, zb, T = s.g, s.zb, s.T; H, S = s.siodlo(x); Wk, Wp = s.pol(x, 1), s.pol(x, -1); hl = s.warga(x)
        t = s.warunek(x); cien = float(R.wart((0, .06, .2, .8, .94, 1), (.25, .5, 1, 1, .5, .2), t))
        S = min(S, Wp * .55); pk = []
        def bok(W, zn, warga):
            sk = min(1.0, W / (90 * g)); e = zb + T * .34 * cien; dno = [(W * .80, zb, 'dno'), (W * .87, zb, 'szczelina'), (W * .93, zb + 2.5 * g, 'spod')]
            if warga > 3 * g:
                kr = [(W - 1 * g, zb + T * .15 * cien, 'kant'), (W, zb + T * .15 * cien + 3 * g, 'lico'), (W, e, 'lico'), (W - 2.2 * g, e + warga * .50, 'okna'), (W - 2.4 * g, e + warga * .50 + 7.4 * g, 'pasek'), (W - 2.5 * g, e + warga * .50 + 9 * g, 'lico2'), (W - 11 * g, e + warga, 'szczyt'), (W - 21 * g, e + warga - 2 * g, 'wargaw'), (W - 30 * g, e + warga * .40, 'wargaw'), (W - 48 * g, e + 3 * g, 'nitka'), (W - 54 * g, e + 2 * g, 'skrzydlo')]
            else:
                m = max(0.0, warga); kr = [(W - 1 * g * sk, zb + T * .15 * cien, 'kant'), (W, zb + T * .15 * cien + min(3 * g, T * .06), 'lico'), (W, e - 5 * g * sk, 'lico'), (W - 1.3 * g * sk, e - 3 * g * sk + m * .5, 'lico'), (W - 1.4 * g * sk, e - 2.5 * g * sk + m * .52, 'lico'), (W - 1.5 * g * sk, e - 2 * g * sk + m * .54, 'lico2'), (W - 5 * g * sk, e + m, 'szczyt'), (W - 16 * g * sk, e + m, 'wargaw'), (W - 26 * g * sk, e + m * .4 + 1 * g, 'wargaw'), (W - 40 * g * sk, e + 3 * g, 'nitka'), (W - 46 * g * sk, e + 3 * g, 'skrzydlo')]
            ya, za = kr[-1][0], kr[-1][1]; yb, zc = S + 9 * g * sk, max(H - 12 * g, za + 1); lu = []
            for u in (.24, .46, .64, .78, .89): lu.append((ya + (yb - ya) * u, za + (zc - za) * (.16 * u + .84 * u ** 2.9), 'grzbiet' if u > .5 else 'skrzydlo'))
            lu += [(yb, zc, 'kolnierz2'), (S + 3.2 * g * sk, H - 4 * g * (1 if H - zc > 5 * g else .3), 'kolnierz'), (S, H, 'poduszka')]
            return [(zn * y, z, n) for y, z, n in dno + kr + lu]
        a, b = bok(Wk, 1, hl), bok(Wp, -1, 0.0)
        pk = a + [(-b[i][0] * -1, b[i][1], b[i - 1][2] if i else 'dno') for i in range(len(b) - 1, -1, -1)]
        return np.array([p[:2] for p in pk]), [p[2] for p in pk]

    def powierzchnia(s, x, y):
        """Wysokość grzbietu nad punktem (x, y)."""
        p, n = s.przekroj(x); m = len(p) // 2; q = p[5:m] if y >= 0 else p[m:-5]; i = np.argsort(q[:, 0]); return float(np.interp(y, q[i, 0], q[i, 1]))


def cialo(s, n):
    """Skorupa płaszczki: przekroje gęściej na dziobie i ogonie."""
    u = (1 - np.cos(np.linspace(0, math.pi, n + 1))) / 2 * .55 + np.linspace(0, 1, n + 1) * .45; xs = s.x0 + u * (s.x1 - s.x0); xs[0] += .01
    szwy = s.x0 + (s.x1 - s.x0) * np.array((.12, .20, .28, .36, .44, .52, .60, .68, .76, .84, .91)); xs = xs[np.abs(xs[:, None] - szwy).min(1) > 4 * s.g]; xs = np.sort(np.concatenate([xs, szwy - .9 * s.g - .2, szwy + .9 * s.g + .2])); n = len(xs) - 1
    pk = [s.przekroj(x) for x in xs]; P = np.array([np.concatenate([np.full((len(p), 1), x), p], 1) for x, (p, _) in zip(xs, pk)]); naz = pk[0][1]
    rnd = np.random.default_rng(3); ton = 1 + .035 * (rnd.random(n) * 2 - 1)
    mat = dict(dno=GRA, szczelina=SZCZELINA, spod=TYT, kant=MOS, lico=PORC, lico2=PORC, okna=w.glazing, pasek=MOS, szczyt=PORC, wargaw=KOSC, nitka=GRA, skrzydlo=PORC, grzbiet=PORC, kolnierz=MOS, kolnierz2=PORC, poduszka=w.glazing)
    srodek = len(naz) // 2 - 1
    def barwa(i, j):
        t = (xs[i] + xs[i + 1]) / 2; a = s.warunek(t); m = mat[naz[j]]
        if np.abs(szwy - t).min() < .1 and naz[j] in ('skrzydlo', 'grzbiet', 'lico', 'lico2', 'szczyt', 'wargaw', 'kolnierz2'): return K(GRA)
        if naz[j] == 'szczelina' and not .07 < a < .93: m = GRA
        if naz[j] == 'nitka' and .05 < a < .96: m = OBRYS if s.nazwa != 'atlas' or a < .9 else GRA
        if j == srodek: m = w.glazing
        if naz[j] in ('grzbiet', 'skrzydlo', 'lico', 'lico2', 'szczyt'): return K(m, ton[i])
        if naz[j] == 'wargaw': return K(m, .92)
        return K(m)
    R.siec(P, barwa, zv=True, kat=30, odwroc=True)
    R.zaslepka(P[0], GRA); R.zaslepka(P[-1], PORC, True)
    return xs


def listwa(s, xs, y_od, szer, m, wys=1.0):
    """Wstawka po powierzchni: pas szerokości `szer` wzdłuż x, na y = y_od(x) (funkcja)."""
    P = []
    for x in xs:
        y = y_od(x); P.append([(x, y - szer / 2, s.powierzchnia(x, y - szer / 2) + wys), (x, y + szer / 2, s.powierzchnia(x, y + szer / 2) + wys)])
    R.siec(np.array(P), K(m), kat=60)


def skrzela(s, n=18):
    """Chłodnice: trzy długie, soczewkowate szczeliny na boku grzbietu, w głębi żarzą się wymienniki, nad każdą daszek."""
    g = s.g; dl = s.x1 - s.x0
    for zn in (-1, 1):
        for q, xa, xb, h in ((.60, .33, .60, 9), (.70, .31, .63, 11), (.80, .32, .60, 9)):
            u = np.linspace(0, 1, n + 1); xs = s.x0 + dl * (xa + (xb - xa) * u); P, D = [], []
            for x, k in zip(xs, u):
                (H, S), W = s.siodlo(x), s.pol(x, zn); y = S + (W - 50 * g - S) * (1 - q); hh = h * g * math.sin(math.pi * min(max(k, .015), .985)) ** .55 / max(.25, math.hypot(1, (s.powierzchnia(x, zn * (y - 2 * g)) - s.powierzchnia(x, zn * (y + 2 * g))) / (4 * g)))
                f = lambda yy, o: (x, zn * (yy + o * .5), s.powierzchnia(x, zn * yy) + o)
                P.append([f(y - hh, .7 * g), f(y - hh * .25, .5 * g), f(y + hh * .45, .5 * g), f(y + hh, .7 * g)]); D.append([f(y - hh * 1.25, .2 * g), f(y - hh * 1.05, 5.5 * g * math.sin(math.pi * k) ** .5 + .3 * g), f(y - hh * .1, 6.5 * g * math.sin(math.pi * k) ** .5 + .8 * g)])
            R.siec(np.array(P), lambda i, j: K((CIEMNY, ZAR, CIEMNY)[j], 1 if j != 1 else .55), kat=30); R.siec(np.array(D), K(PORC), kat=30)


def czlon(a, b, ca, cb, ga, gb, m_zew, zn, wyg=0.0, n=6, m_wew=GRA):
    """Człon palca od przegubu do przegubu: porcelanowa łupina z zewnątrz, ciemny spód, ścięte krawędzie, lekko wygięty."""
    t = np.concatenate([[0, .05, .075], np.linspace(.075, .925, n - 1)[1:-1], [.925, .95, 1]])[:, None]; n = len(t) - 1; a, b = V3(*a), V3(*b); d = (b - a) / np.linalg.norm(b - a); bok = np.cross(V3(1, 0, 0), d) * zn; bok = bok if bok[1] * zn > 0 or abs(bok[1]) < 1e-3 else -bok
    C = a + (b - a) * t + bok * wyg * np.sin(t * math.pi); T, U, N = R.osie(C); N = np.where((N @ bok)[:, None] < 0, -N, N); s = t[:, 0]; c, g = ca + (cb - ca) * s, ga + (gb - ga) * s
    u = np.array((-.40, -.5, -.5, -.41, -.385, -.33, -.045, -.022, .022, .045, .33, .385, .41, .5, .5, .40)); v = np.array((-.5, -.28, .10, .26, .26, .5, .5, .44, .44, .5, .5, .26, .26, .10, -.28, -.5))
    def barwa(i, j):
        if j == 7: return K(ZACISK) if wyg > 0 and 1 < i < n - 2 else K(GRA)
        if i in (1, n - 2) and j in (4, 5, 9, 10): return K(MOS, .85)
        if j in (4, 5, 9, 10): return K(m_zew)                               # płyta pancerza i jej fazy
        return K(GRA) if j in (3, 6, 8, 11, 15) else K(STAL) if j in (1, 2, 12, 13) else K(m_wew)
    R.loft(C, U, N, lambda i: np.stack([u * c[i], v * g[i]], 1), barwa, kat=25)
    for q in (.5,):                                                          # szew łupiny
        i = int(q * n); a_, b_ = C[i] - U[i] * c[i] * .33 + N[i] * (g[i] * .5 + .25), C[i] + U[i] * c[i] * .33 + N[i] * (g[i] * .5 + .25); e = T[i] * max(.5, g[i] * .02); R.dodaj([a_ - e, b_ - e, b_ + e, a_ + e], [(0, 1, 2, 3)], K(GRA))
    return C


def przegub(p, r, dl):
    """Przegub w osi X: ciemny, żebrowany bęben między dwoma porcelanowymi policzkami, w środku mosiężny sworzeń."""
    n = 20 if r > 8 else 12; x = V3(*p) - V3(dl / 2, 0, 0); po = dl * .15
    R.toczenie(x, (1, 0, 0), [(r * .04, 0, GRA), (r * .04, r * .24, MOS), (r * .04, r * .29, GRA), (r * .04, r * .70, MOS), (r * .04, r * .76, GRA), (0, r * .80, STAL), (0, r * .97, PORC), (r * .08, r * 1.04, PORC),
                              (po - r * .05, r * 1.04, PORC), (po, r * .98, GRA), (po, r * .82, TYT), (dl * .30, r * .82, GRA), (dl * .32, r * .74, GRA), (dl * .37, r * .74, TYT), (dl * .39, r * .82, TYT), (dl * .61, r * .82, GRA), (dl * .63, r * .74, GRA), (dl * .68, r * .74, TYT), (dl * .70, r * .82, TYT),
                              (dl - po, r * .82, GRA), (dl - po, r * .98, PORC), (dl - po + r * .05, r * 1.04, PORC), (dl - r * .08, r * 1.04, PORC), (dl, r * .97, STAL), (dl, r * .80, GRA), (dl - r * .04, r * .76, MOS), (dl - r * .04, r * .70, GRA), (dl - r * .04, r * .29, MOS), (dl - r * .04, r * .24, GRA), (dl - r * .04, 0, GRA)], TYT, n, 28)


def silownik(a, b, r):
    a, b = V3(*a), V3(*b); d = np.linalg.norm(b - a)
    R.toczenie(a, b - a, [(0, r * .6, GRA), (d * .04, r, TYT), (d * .52, r, MOS), (d * .54, r * 1.18, MOS), (d * .58, r * 1.18, GRA), (d * .60, r * .56, SAT), (d, r * .56, GRA)], TYT, 10, 40)


def palec(s, x, zn, sila):
    """Palec: gniazdo w skrzydle, dwa przeguby i szczęka przyłożona do najszerszego miejsca burty."""
    g = s.g * sila; k = s.k; dx, dz = 44 * g, 21 * g
    naj = None
    for z in np.arange(k.lo[2] + (k.hi[2] - k.lo[2]) * .10, k.lo[2] + (k.hi[2] - k.lo[2]) * (.40 if s.nazwa != 'jacht' else .55), 3 * s.g + 1):
        y = k.burta(x, z, zn, dx, dz)
        if y is not None and (naj is None or abs(y) > abs(naj[0]) + .8): naj = (y, z)
    if naj is None: return
    q = k.szczeka(x, naj[1], zn, dx, dz, 26 * s.g)
    if q is None: return
    x, yk, nach, _ = q; zk = naj[1]; yk = abs(yk) + .5; W = s.pol(x, zn); gr = 1.0
    naj_y = max(abs(k.burta(x, z, zn, dx * 1.3, 8 * g) or 0) for z in np.arange(k.lo[2], zk + 40 * g, 6 * g)); y1 = min(naj_y + 78 * g, s.q['pol'] * 1.02 - 26 * g); y0 = min(W - 84 * s.g, y1 - 4 * g)
    y0 = max(y0, W * .45); z0 = s.powierzchnia(x, zn * y0); y2 = min(naj_y + 52 * g, y1 - 6 * g); z2 = zk + 20 * g; z1 = z0 + (z2 - z0) * .52
    A, P1, P2 = (x, zn * y0, z0 - 10 * g), (x, zn * y1, z1), (x, zn * y2, z2)
    # gniazdo: ciemna kieszeń z prowadnicami, po których palec wysuwa się spod poszycia
    ya, yb = y0 - 38 * g, min(y0 + 40 * g, W - 34 * s.g); ks = lambda xx, yy, h: (xx, zn * yy, s.powierzchnia(xx, zn * yy) + h)
    for sz, br, m, h in ((106, 3, MOS, .5), (101, 0, CIEMNY, .9)):
        R.siec(np.array([[ks(x + e * sz * g / 2, y, h * g + .15) for e in (-1, 0, 1)] for y in np.linspace(ya - br * g, yb + br * g, 14)]), K(m), kat=60)
    for e in (-1, 1): R.rura([ks(x + e * 42 * g, y, 3 * g) for y in np.linspace(ya + 4 * g, yb - 3 * g, 9)], 2.6 * g, SAT, 6)
    R.pudlo(x, zn * y0, z0 - 8 * g, 92 * g, 54 * g, 24 * g, GRA, 7 * g); R.pudlo(x, zn * y0, z0 + 15 * g, 84 * g, 46 * g, 3 * g, MOS, 1 * g)
    czlon(A, P1, 80 * g, 66 * g, 46 * g, 35 * g, PORC, zn, 13 * g, 8); czlon(P1, P2, 64 * g, 52 * g, 33 * g, 26 * g, PORC, zn, 7 * g, 6)
    przegub(P1, 21.5 * g, 76 * g); przegub(P2, 17.5 * g, 62 * g)
    for e in (-24, 24): silownik((x + e * g, zn * (y0 - 33 * g), s.powierzchnia(x, zn * (y0 - 33 * g)) + 5 * g), (x + e * g, zn * (y1 - 24 * g), z1 - 10 * g), 7 * g)
    # ostatni człon i szczęka
    c, si = math.cos(math.atan(nach)), math.sin(math.atan(nach)); od = len(R.B.v)
    def obr(p): X, Y = p[0] - x, p[1] - zn * yk; return (x + X * c - Y * si, zn * yk + X * si + Y * c, p[2])
    czlon(P2, (x, zn * (yk + 12 * g), zk + 1 * g), 46 * g, 58 * g, 25 * g, 20 * g, PORC, zn, 0, 3)
    for y, gl, sx, sz, m in ((0, 3.5, 1.0, 1.0, GUMA), (3.5, 2.0, .97, .94, ZACISK), (5.5, 8.5, 1.0, 1.0, STAL), (14, 4.5, .74, .66, PORC)):
        v = [obr((x + ex * dx * sx, zn * (yk + y + q * gl * 1), zk + ez * dz * sz)) if m is GUMA or y < 1 else obr((x + ex * dx * sx, zn * (yk + (y + q * gl) * g), zk + ez * dz * sz)) for q in (0, 1) for ex, ez in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
        if y < 1: v = [obr((x + ex * dx, zn * (yk + q * 3.6 * g), zk + ez * dz)) for q in (0, 1) for ex, ez in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
        R.dodaj(v, [(0, 1, 2, 3), (7, 6, 5, 4), (0, 4, 5, 1), (1, 5, 6, 2), (2, 6, 7, 3), (3, 7, 4, 0)], K(m), None, 20)


def siodlo(s, ile):
    """Poduszki pod kadłubem: żebra z gumy na mosiężnych listwach, każda dochodzi do spodu w swoim miejscu."""
    g = s.g; xa, xb = s.kx0 + (s.kx1 - s.kx0) * .16, s.kx0 + (s.kx1 - s.kx0) * .84
    for i in range(ile):
        x = xa + (xb - xa) * i / (ile - 1); H, S = s.siodlo(x); dx = 13 * g
        for y0, y1 in ((-.92, -.16), (.16, .92)):
            y, dy = S * (y0 + y1) / 2, S * (y1 - y0) / 2; q = s.k.spod(x, y, dx, dy)
            if q is None: continue
            z = q - .5; zd = H - 3 * g
            if z - zd > 70 * g or z <= zd: continue
            R.pudlo(x, y, zd, dx * 2.3, dy * 2, max(1.0, (z - zd) * .45), TYT, 2 * g); R.pudlo(x, y, zd + (z - zd) * .42, dx * 1.9, dy * 1.9, (z - zd) * .58, GUMA, 1.6 * g)


def okienka(s, zn, q, xa, xb, ile, los, wys=2.1):
    """Rząd okien załogi na boku grzbietu: ciemny pas i pojedyncze ciepłe okna, część zgaszona."""
    g = s.g; xs = s.x0 + (s.x1 - s.x0) * np.linspace(xa, xb, ile * 2 + 1); P = []
    for x in xs:
        (H, S), W = s.siodlo(x), s.pol(x, zn); y = S + (W - 50 * g - S) * (1 - q); f = lambda yy, o: V3(x, zn * yy, s.powierzchnia(x, zn * yy) + o); d = f(y + 1, 0) - f(y - 1, 0); d /= np.linalg.norm(d); c = f(y, 0); n = np.cross(V3(1, 0, 0), d); n = n if n[2] > 0 else -n
        P.append([c - d * wys * 1.1 + n * .35, c + d * wys * 1.1 + n * .35, c - d * wys * .62 + n * .6, c + d * wys * .62 + n * .6])
    P = np.array(P); R.siec(P[:, :2], K(CIEMNY), kat=60); v, f, c = [], [], []
    for i in range(1, len(P) - 1, 2):
        if los.random() < .22: continue
        o = len(v); d = (P[i + 1] - P[i]) * .62; v += [P[i, 2], P[i, 2] + d[2], P[i, 3] + d[3], P[i, 3]]; f.append((o, o + 1, o + 2, o + 3)); c.append(K(tor.OKNO, los.choice((.45, .8, 1.0))))
    R.dodaj(v, f, c)


def arkusze(s, ile, los):
    """Pojedyncze arkusze poszycia o odrobinę innym tonie; siedzą na powierzchni i łamią duże gładkie pola bez dokładania brył."""
    g = s.g; dl = s.x1 - s.x0
    for _ in range(ile):
        zn = los.choice((-1, 1)); t = los.uniform(.26, .86); q = los.uniform(.05, .95); b, h = los.uniform(34, 130) * g, los.uniform(10, 34) * g; x = s.x0 + dl * t; (H, S), W = s.siodlo(x), s.pol(x, zn); yb = W - 54 * g; y = S + 12 * g + (yb - S - 24 * g) * q
        if y - h / 2 < S + 10 * g or y + h / 2 > yb - 3 * g: continue
        f = lambda e, d: (x + e * b / 2, zn * (y + d * h / 2), s.powierzchnia(x + e * b / 2, zn * (y + d * h / 2)) + .3 * g + .1)
        R.siec(np.array([[f(a, c) for c in np.linspace(-1, 1, 4)] for a in np.linspace(-1, 1, 5)]), K(PORC, los.choice((.80, .87, .93, 1.05))), kat=60)


def swiatla(s):
    """Oszklony grzbiet to sterownia i salony: stropy co dwie kondygnacje. Do tego poręcze, wąskie reflektory w krawędzi natarcia."""
    g = s.g; duza = s.nazwa == 'atlas'; krok = 7.0 if duza else max(3.5, 9 * g)
    for x0, x1, zn in ((s.x0 + .62 * (s.x1 - s.x0), s.x1, 1), (s.x0, s.x0 + .36 * (s.x1 - s.x0), -1)):
        xs = np.linspace(x0, x1, 260); hz = np.array([s.siodlo(x)[0] for x in xs]); hz = hz if zn < 0 else hz[::-1]; xx = xs if zn < 0 else xs[::-1]
        for z in np.arange(s.zb + 62 * g, hz.max() - 22 * g, krok if zn > 0 else krok * 2):
            k = int(np.argmax(hz > z)); x = xx[k]; S = s.siodlo(x)[1] - 1.5 * g; e = zn * (1.6 * g + .3); R.dodaj([(x, -S, z - .5), (x, S, z - .5), (x + e, S, z), (x + e, -S, z), (x - e, S, z + .9), (x - e, -S, z + .9)], [(0, 1, 2, 3), (3, 2, 4, 5)], K(SAT, .8), None, 20)
    for zn in (-1, 1):                                                       # reflektory
        xs = np.linspace(s.x1 - .085 * (s.x1 - s.x0), s.x1 - .035 * (s.x1 - s.x0), 7); R.siec(np.array([[(x + .8 * g, zn * (s.pol(x, zn) + .8 * g), s.zb + s.T * .24 * f) for f in (1, 1.28)] for x in xs]), K(w.polar), kat=60)
    los = np.random.default_rng(8); arkusze(s, 190 if duza else 70, los)
    for zn in (-1, 1) if s.nazwa != 'kurier' else ():
        for q, xa, xb in (((.90, .44, .845), (.80, .635, .855), (.70, .815, .872), (.60, .825, .880)) if duza else ((.88, .46, .84), (.72, .66, .86))): okienka(s, zn, q, xa, xb, int((xb - xa) * (s.x1 - s.x0) / 7.2), los, 2.1 if duza else 1.4)
    if not duza: return
    xs = np.linspace(s.x0 + .36 * (s.x1 - s.x0), s.x0 + .82 * (s.x1 - s.x0), 111); P = []                                             # poręcz na szczycie „dłoni”
    for x in xs: W, e = s.pol(x), s.zb + s.T * .34 + s.warga(x); P.append((x, W - 13 * g, e))
    P = np.array(P); R.siec(np.stack([P + V3(0, 0, 2.7), P + V3(0, 0, 3.2)], 1), K(SAT)); R.siec(np.stack([P + V3(0, 0, 1.5), P + V3(0, 0, 1.8)], 1), K(SAT))
    for p in P: R.dodaj([p - V3(.3, 0, 0), p + V3(.3, 0, 0), p + V3(.3, 0, 3), p + V3(-.3, 0, 3)], [(0, 1, 2, 3)], K(SAT))
    R.z_warsztatu(); w.napis('TERRA NOVA', 330, 0, s.zb + s.T * .34 + 27, 25, w.brass); w.napis('21', -150, 0, s.zb + s.T * .34 + 40, 48, w.brass)
    v = w.V; dl = lambda x: s.pol(x)
    for i, (x, y, zz) in enumerate(v): v[i] = (x, dl(x) - 2.0 * (zz - s.zb - s.T * .34) / 75 + 1.6 + max(y, -4) * .3, zz)
    R.z_warsztatu(20)


def platforma(nazwa, kierunek=1):
    s = Plaszczka(nazwa, kierunek); duza = nazwa == 'atlas'; g = s.g; xs = cialo(s, 84 if duza else 56)
    # mosiężna linia i rowek wzdłuż skrzydeł, równolegle do krawędzi: podkreślają obrys także z daleka
    xl = np.linspace(s.x0 + .16 * (s.x1 - s.x0), s.x0 + .84 * (s.x1 - s.x0), 40 if duza else 26)
    for zn in (-1, 1):
        listwa(s, xl, lambda x: zn * (s.siodlo(x)[1] + (s.pol(x, zn) - s.siodlo(x)[1]) * .60), 5 * g, MOS, .5 * g); listwa(s, xl, lambda x: zn * (s.siodlo(x)[1] + (s.pol(x, zn) - s.siodlo(x)[1]) * .60 + 6 * g), 6 * g, GRA, .4 * g)
    skrzela(s, 18 if duza else 12); siodlo(s, 13 if duza else 9); swiatla(s)
    dl = s.kx1 - s.kx0; sr = (s.kx0 + s.kx1) / 2
    for f in s.q['palce']: palec(s, sr + f * dl / 2, 1, 1.0)
    for f in s.q['lekkie']: palec(s, sr + f * dl / 2, -1, .78)
    kto = f"Struna · płaszczka {nazwa}" + ('' if kierunek > 0 else ' pod prąd')
    return R.czesc(kto, 'platforma', rozmiar='duza' if duza else 'mala')


# ── Fala w cewkach ──
def fala(szczeliny, dl, zasieg, nazwa, kolor=(.13, .64, .82), dy=0.0):
    """Światło w szczelinach cewek wokół platformy: pełne pod nią, dalej coraz rzadsze grzbiety fali, gasnące z odległością.
    Leci razem z platformą, więc nie migocze."""
    duza = zasieg > 500; xs = np.arange(-dl / 2 - zasieg * 3.2, dl / 2 + zasieg * 3.6 + 1, 26.0 if duza else 13.0)
    d = np.maximum(np.where(xs > 0, xs - dl / 2, -xs - dl / 2), 0); zas = np.where(xs > 0, zasieg * 1.12, zasieg * .9); m = np.clip(d / zas * 1.6, 0, 1); lam = 236.5 if duza else 94.6
    f = np.exp(-d / zas) * (1 - m * .88 + m * .88 * (.5 + .5 * np.cos(2 * math.pi * d / lam)) ** 2.5) * (1 - np.clip((d / zas - 2.6) / .6, 0, 1)); bial = np.clip(1 - d / (zas * .22), 0, 1) * .35
    kol = np.stack([(kolor[0] + (.80 - kolor[0]) * bial) * f, (kolor[1] + (.9 - kolor[1]) * bial) * f, (kolor[2] + (1 - kolor[2]) * bial) * f], 1); i = np.arange(len(xs) - 1)
    for n in szczeliny:
        y, z, sz = tor.CEWKI[n]
        wys = {'L': 20, 'P': 24}.get(n, 17) + 1.0                            # dno szczeliny i dwie szyny na głowach uzwojeń, widoczne także z boku
        for a, b, ma, mb, h in ((-.49, -.17, .16, .42, 1.8), (-.17, -.06, .42, 1, 1.8), (-.06, .06, 1, 1, 1.8), (.06, .17, 1, .42, 1.8), (.17, .49, .42, .16, 1.8), (-.37, -.28, .8, .8, wys), (.28, .37, .8, .8, wys)):
            P = np.array([[(x, y + dy + a * sz, z + h), (x, y + dy + b * sz, z + h)] for x in xs]); c = np.ones((len(i), 4, 4)); c[:, 0, :3], c[:, 1, :3], c[:, 2, :3], c[:, 3, :3] = kol[i] * ma, kol[i + 1] * ma, kol[i + 1] * mb, kol[i] * mb
            R.dodaj(P.reshape(-1, 3), np.stack([i * 2, i * 2 + 2, i * 2 + 3, i * 2 + 1], 1), c)
    return R.czesc(nazwa)
