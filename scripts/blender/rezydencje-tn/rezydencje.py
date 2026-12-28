# -*- coding: utf-8 -*-
"""REZYDENCJE PATRYCJUSZY (Terra Nova): bryły wstępne czterech kierunków, każdy na trzech rzutach zwykłych domów.

Rzut (działka się nie powiększa, ogród, basen i lądowisko są w środku): S 29,2 × 23,2 m (8 osób), M 49,2 × 23,2 m (24), L 77,7 × 77,7 m (45).
Układ jak w biurach: środek rzutu w początku, front −Y, metry. Pod z = 0 idą własne mury tarasowe (na płaskim gruncie ich nie widać).
"""
import math
import os
import sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'biura-miasta'))
from skorupa import *   # noqa: E402,F401,F403
from skorupa import PI, TAU, BIEL, BIEL2, RAMA, CIEPLE, ZIMNE, POSADZKA, FASADA  # noqa: E402

ZLOTY = (1.02, 0.66, 0.24)          # matowe złoto kopuł (okładzina; rola `zloto` świeciłaby nocą całą kopułą)
KAMIEN = (0.96, 0.88, 0.76)
WODA = (0.10, 0.62, 0.72)
RZUTY = {'S': (29.2, 23.2, 8), 'M': (49.2, 23.2, 24), 'L': (77.7, 77.7, 45)}
SPIS = {   # klucz: (nazwa, opis)
    'willa': ('Willa z basenem', 'niskie białe tarasy nad długim basenem, dużo ogrodu, lądowisko na dachu'),
    'palac': ('Pałac', 'symetria, kolumny i złote kopuły, dziedziniec z fontanną'),
    'tarasy': ('Wiszące ogrody', 'apartamenty schodzące tarasami, na każdym drzewa i woda'),
    'dyski': ('Dyski', 'domy na smukłych nogach nad ogrodem, spięte mostkami'),
}


# ------------------------------------------------------------------------------------------------ wspólne: światła, działka, mury
def cieplo(los, m, udzial=0.75):
    """Losy m okien rezydencji: ciepłe światło całej tafli (r1 > 0,5), część pokoi ciemna."""
    return [(0.9, los.u(0.02, 0.45) if los.szansa(udzial) else 0.8, los.u(0.0, 0.35)) for _ in range(m)]


def okna(S, P, z, h, los, szpros=1.6, pokoj=2, do_srodka=False):
    """Szklana ściana po obrysie na jedną kondygnację."""
    n = len(P); L = cieplo(los.pod('okna', round(z, 1)), n // pokoj + 1)
    for i in range(n):
        (ax, ay), (bx, by) = P[i], P[(i + 1) % n]; W = math.hypot(bx - ax, by - ay); q = ((ax, ay, z), (bx, by, z), (bx, by, z + h), (ax, ay, z + h))
        S.wielokat(q[::-1] if do_srodka else q, FASADA, par=(W, h, max(1, int(round(W / szpros)))), los=L[i // pokoj], barwa=RAMA)


SCHODY = dict(szer=1.3, stopien=0.18, krok=0.32, ile=44)          # bieg wzdłuż muru; schodzi pod ziemię, więc pasuje do każdego nachylenia


def dzialka(S, los, dl, gl, brama=0.0, szer=4.0, mur=0.75, grunt='trawa', biegi=None, dol=12.0):
    """Ogród w białym murku ze złotą krawędzią i żywopłotem, brama od ulicy (środek x = brama), pod nim własny mur tarasowy ze schodami.

    Wszystko poniżej z = 0 na płaskim gruncie znika pod ziemią. biegi: strony, w które schodzą schody (domyślnie w dłuższą)."""
    a, b = dl / 2 - 0.15, gl / 2 - 0.15; Q = SCHODY; dls = Q['ile'] * Q['krok']; biegi = biegi or ((1,) if brama <= 0 else (-1,)); zakr = []
    for k in biegi: x0 = brama + k * szer / 2; x1 = x0 + k * min(dls, (a - 0.6) - k * x0); zakr.append((min(x0, x1), max(x0, x1), k))
    def przod(x): return -b + (Q['szer'] if any(p < x < q for p, q, _k in zakr) else 0.0)          # lico muru: nad schodami cofnięte
    gr = sorted({-a, a, brama - szer / 2, brama + szer / 2} | {v for p, q, _k in zakr for v in (p, q)}); odc = [(p, q, przod((p + q) / 2)) for p, q in zip(gr, gr[1:]) if q - p > 0.05]
    for x0, x1, y0 in odc:
        S.pg(x0, x1, y0, b, 0.10, grunt); S.prost(x0, x1, y0, b, -dol, 0.0, 'okladzina', bez='dgtlp', barwa=KAMIEN)
        if abs((x0 + x1) / 2 - brama) < szer / 2: continue
        S.prost(x0, x1, y0, y0 + 0.4, 0.0, mur, 'okladzina', barwa=BIEL); S.prost(x0 - 0.02, x1 + 0.02, y0 - 0.02, y0 + 0.42, mur - 0.16, mur - 0.06, 'zloto', bez='dg'); S.prost(x0 + (0.6 if abs(x0 - brama) < szer else 0), x1 - (0.6 if abs(x1 - brama) < szer else 0), y0 + 0.4, y0 + 1.2, 0.1, 1.35, 'zywoplot')
    for x0, x1, y0, y1 in ((-a, a, b - 0.4, b), (-a, -a + 0.4, -b, b), (a - 0.4, a, -b, b)): S.prost(x0, x1, y0, y1, 0.0, mur, 'okladzina', barwa=BIEL); S.prost(x0 - 0.02, x1 + 0.02, y0 - 0.02, y1 + 0.02, mur - 0.16, mur - 0.06, 'zloto', bez='dg')
    for x0, x1, y0, y1 in ((-a + 0.4, a - 0.4, b - 1.2, b - 0.4), (-a + 0.4, -a + 1.2, -b + 1.2, b - 1.2), (a - 1.2, a - 0.4, -b + 1.2, b - 1.2)): S.prost(x0, x1, y0, y1, 0.1, 1.35, 'zywoplot')
    S.prost(-a, a, -b, b, -dol, 0.0, 'okladzina', bez='dgf', barwa=KAMIEN)
    for s in (-1, 1): x = brama + s * szer / 2; S.prost(x - 0.35, x + 0.35, -b, -b + 0.7, 0.0, 2.3, 'okladzina', barwa=BIEL); lampa(S, x - 0.22, x + 0.22, -b + 0.12, -b + 0.56, 2.3, 2.75, CIEPLE, 1.2, 0.1)
    for p, q, k in zakr:          # schody wzdłuż muru z balustradą
        n = int((q - p) / Q['krok']); x = p if k > 0 else q
        for i in range(n): zz = -Q['stopien'] * (i + 1); x0, x1 = x + k * i * Q['krok'], x + k * (i + 1) * Q['krok']; S.prost(min(x0, x1), max(x0, x1), -b + 0.2, -b + Q['szer'], -dol, zz, 'nawierzchnia', bez='dt', barwa=POSADZKA); S.prost(min(x0, x1), max(x0, x1), -b, -b + 0.2, -dol, zz + 1.0, 'okladzina', bez='d', barwa=BIEL)
        S.pl(-b, -b + Q['szer'], -dol, mur, q, 'okladzina', barwa=KAMIEN); S.pp(-b, -b + Q['szer'], -dol, mur, p, 'okladzina', barwa=KAMIEN)          # czoła wnęki
    def filar(x, y, nx, ny):
        w, d = 0.45, 0.32; tx, ty = -ny, nx; P = [(x - tx * w, y - ty * w), (x + tx * w, y + ty * w), (x + tx * w + nx * d, y + ty * w + ny * d), (x - tx * w + nx * d, y - ty * w + ny * d)]
        pole = sum(P[i][0] * P[(i + 1) % 4][1] - P[(i + 1) % 4][0] * P[i][1] for i in range(4)); bryla(S, P if pole > 0 else P[::-1], -dol, -0.02, barwa=BIEL)
    l = los.pod('mury')
    for bok, L, f in (('f', 2 * a, lambda t: (-a + t, przod(-a + t), 0, -1)), ('l', 2 * b, lambda t: (-a, b - t, -1, 0)), ('p', 2 * b, lambda t: (a, -b + t, 1, 0))):
        n = max(2, int(round(L / 5.2)))
        for i in range(n + 1):
            x, y, nx, ny = f(L * i / n)
            if bok == 'f' and abs(x - brama) < szer / 2 + 0.3 or (bok == 'f' and y > -b + 0.1): continue          # nad schodami mur gładki
            filar(x, y, nx, ny)
        for i in range(n):          # pnącza zwisające z krawędzi
            x, y, nx, ny = f(L * (i + 0.5) / n)
            if l.szansa(0.5) or (bok == 'f' and y > -b + 0.1): continue
            for k in range(3): S.blob((x + nx * 0.3 + (ny != 0) * l.u(-1.6, 1.6), y + ny * 0.3 + (nx != 0) * l.u(-1.6, 1.6), -0.25 - k * l.u(0.5, 1.0)), l.u(0.5, 0.95), 'lisc', l, sp=(1.0, 1.0, 1.0))


def basen(S, P, z, rant=0.45, obrzeze=(1.05, 1.0, 0.92)):
    """Basen w jasnym obrzeżu; woda świeci nocą turkusem, duże lustro słabiej (inaczej laguna była białą plamą)."""
    I = odsun(P, -rant); pole = abs(sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(I, I[1:] + I[:1]))) / 2; moc = 0.12 * min(1.0, math.sqrt(45.0 / max(1.0, pole))); pas(S, P, z, z + 0.28, 'okladzina', barwa=obrzeze); pierscien(S, P, I, z + 0.28, 'okladzina', barwa=obrzeze); plyta(S, I, z + 0.20, 'swiatlo', barwa=WODA, par=(moc, min(1.0, 0.065 / moc), 1.0))


def cyprys(S, x, y, z, los, h=6.0):
    k = h * los.u(0.88, 1.12); S.walec((x, y, z), (x, y, z + k * 0.2), 0.12, 'drewno', n=5, czapki=''); S.blob((x, y, z + k * 0.56), k * 0.15, 'lisc', los, sp=(1.0, 1.0, 3.1), szum=0.10, barwa=(0.8, 1.0, 0.9))


def krzewy(S, x0, x1, y0, y1, z, los, n):
    for _ in range(n): r = los.u(0.45, 0.85); S.blob((los.u(x0, x1), los.u(y0, y1), z + r * 0.6), r, 'lisc', los, barwa=los.wybor([(1, 1, 1), (1.6, 0.9, 1.1), (1.3, 1.2, 0.6)]))


def elipsoida(S, c, r, mat, nu=14, nv=7, od=-90.0, kat=0.0, **kw):
    """Elipsoida (od szerokości `od` stopni w górę), obrócona o kat wokół pionu."""
    a0 = math.radians(od); K = [a0 + (PI / 2 - a0) * j / nv for j in range(nv + 1)]; co, si = math.cos(kat), math.sin(kat)
    def p(i, j): x, y = r[0] * math.cos(K[j]) * math.cos(TAU * i / nu), r[1] * math.cos(K[j]) * math.sin(TAU * i / nu); return (c[0] + x * co - y * si, c[1] + x * si + y * co, c[2] + r[2] * math.sin(K[j]))
    for j in range(nv):
        for i in range(nu): S.wielokat((p(i, j), p(i + 1, j), p(i + 1, j + 1), p(i, j + 1)) if j < nv - 1 else (p(i, j), p(i + 1, j), p(0, nv)), mat, gladki=True, **kw)


def auto(S, x, y, z, kat=0.0, barwa=(0.95, 0.93, 0.90)):
    """Latający samochód: gładki kadłub, ciemna kabina, cztery owalne napędy, złoty pas."""
    with S.obrot(kat, x, y, z):
        elipsoida(S, (0, 0, 0.75), (2.9, 1.15, 0.62), 'okladzina', barwa=barwa); elipsoida(S, (-0.25, 0, 1.02), (1.55, 0.86, 0.62), 'szklo-ciemne', od=0.0)
        for sx in (-1, 1):
            for sy in (-1, 1): bryla(S, owal(sx * 1.75, sy * 1.35, 0.72, 0.46, 12), 0.45, 0.72, 'grafit', barwa=(1, 1, 1))
        lampa(S, 2.72, 2.86, -0.5, 0.5, 0.66, 0.80, ZIMNE, 1.2, 0.2); lampa(S, -2.86, -2.72, -0.6, 0.6, 0.66, 0.80, (1.0, 0.25, 0.12), 0.8, 0.1)


def plac_aut(S, x, y, z, R, los, stopa=0.4, ile=1):
    """Lądowisko z zaparkowanym autem (albo dwoma)."""
    ladowisko(S, x, y, z, R, stopa); zz = z + stopa + 0.13; b = los.wybor([(0.95, 0.93, 0.90), (0.10, 0.16, 0.26), (0.62, 0.10, 0.10), (0.85, 0.62, 0.25)])
    if ile == 1: auto(S, x + R * 0.08, y, zz, los.u(0.3, 1.0), b)
    else: auto(S, x - R * 0.38, y + R * 0.15, zz, 1.2, b); auto(S, x + R * 0.38, y - R * 0.15, zz, 1.2, (0.95, 0.93, 0.90))


def lezaki(S, x0, x1, y, z, n):
    for i in range(n):
        x = x0 + (x1 - x0) * (i + 0.5) / n; S.prost(x - 0.38, x + 0.38, y - 0.95, y + 0.95, z, z + 0.32, 'meble', barwa=(1.0, 0.97, 0.90)); S.prost(x - 0.38, x + 0.38, y + 0.45, y + 0.95, z + 0.32, z + 0.62, 'meble', bez='d', barwa=(1.0, 0.97, 0.90))


def parasol(S, x, y, z, R=1.5, barwa=(1.05, 1.0, 0.92)): S.walec((x, y, z), (x, y, z + 2.4), 0.06, 'grafit', n=6, czapki=''); S.walec((x, y, z + 2.2), (x, y, z + 2.9), R, 'meble', n=10, r1=0.0, czapki='', gladki=False, barwa=barwa)


def fontanna(S, x, y, z, R):
    basen(S, owal(x, y, R, R, 28), z, 0.35); S.walec((x, y, z), (x, y, z + 1.5), 0.28, 'okladzina', n=10, czapki='', barwa=BIEL); bryla(S, owal(x, y, R * 0.36, R * 0.36, 18), z + 1.3, z + 1.55, 'okladzina'); plyta(S, owal(x, y, R * 0.30, R * 0.30, 18), z + 1.57, 'swiatlo', barwa=WODA, par=(0.13, 0.5, 1.0))
    S.walec((x, y, z + 1.55), (x, y, z + 2.9), 0.16, 'swiatlo', n=8, r1=0.03, czapki='', barwa=(0.75, 0.93, 1.0), par=(0.12, 0.5, 1.0))


def droga(S, P, z=0.13): plyta(S, P, z, 'nawierzchnia', barwa=POSADZKA)


def deska(S, P, z=0.16): bryla(S, P, z - 0.08, z, 'drewno', barwa=(2.0, 1.75, 1.5))


# ------------------------------------------------------------------------------------------------ 1. willa z basenem
def tafla_domu(S, x0, x1, y0, y1, z, h, los, okap=1.2, r=1.2, pelne='t', cof=0.5, nad=True):
    """Kondygnacja willi: szkło między dwiema cienkimi białymi płytami; `pelne` — ściany z okładziny (f, t, l, p). Zwraca z góry dachu."""
    P = prostokat(x0, x1, y0, y1, r, 4); bryla(S, odsun(P, 0.5), z, z + 0.28, spod=True); okna(S, gesto(odsun(P, -cof), 2.6), z + 0.28, h - 0.70, los, pokoj=3)
    if 't' in pelne: S.prost(x0 + r, x1 - r, y1 - 0.45, y1 - 0.02, z + 0.28, z + h - 0.4, 'okladzina', bez='dg', barwa=BIEL)
    if 'l' in pelne: S.prost(x0 + 0.02, x0 + 0.45, y0 + r, y1 - r, z + 0.28, z + h - 0.4, 'okladzina', bez='dg', barwa=BIEL)
    if 'p' in pelne: S.prost(x1 - 0.45, x1 - 0.02, y0 + r, y1 - r, z + 0.28, z + h - 0.4, 'okladzina', bez='dg', barwa=BIEL)
    D = odsun(P, okap); bryla(S, D, z + h - 0.42, z + h, spod=True); pas(S, odsun(D, 0.03), z + h - 0.30, z + h - 0.12, 'zloto')
    plyta(S, odsun(D, -0.8), z + h - 0.44, 'swiatlo', dol=True, barwa=CIEPLE, par=(0.25, 0.2, 0.0)); return z + h


def willa_s(S, los):
    dzialka(S, los, 29.2, 23.2, -8.2, 3.4); droga(S, prostokat(-9.4, -7.0, -11.3, 2.0, 0.2)); deska(S, prostokat(-2.6, 13.0, -9.6, 2.6, 0.6)); basen(S, prostokat(-0.6, 12.0, -8.6, -4.0, 1.0), 0.12)
    z1 = tafla_domu(S, -12.2, 4.8, 2.0, 9.8, 0.12, 3.7, los.pod('a'), pelne='tl'); z2 = tafla_domu(S, -4.4, 12.0, 3.0, 9.6, z1 - 0.1, 3.5, los.pod('b'), 1.3, pelne='tp')
    for x in (7.4, 12.2): S.prost(x - 0.18, x + 0.18, 3.2, 9.4, 0.1, z1, 'okladzina', bez='dg', barwa=BIEL)
    plac_aut(S, 6.2, 6.3, z2, 4.1, los); ogrod(S, prostokat(-12.6, -6.4, 2.4, 9.6, 1.4), z1, los.pod('o'), 5, 3.4, sciezka=False); lezaki(S, 1.0, 10.0, -1.6, 0.16, 5); parasol(S, 5.6, -0.4, 0.16)
    for i, y in enumerate((-9.2, -6.0, -2.8, 0.4)): cyprys(S, -12.0, y, 0.1, los, 5.6)
    drzewo(S, -5.0, -8.6, 0.1, los, 6.2); drzewo(S, -5.4, -3.6, 0.1, los, 5.2); krzewy(S, -11, -4.2, -10, 1, 0.1, los, 7)


def willa_m(S, los):
    dzialka(S, los, 49.2, 23.2, -17.0, 4.0); droga(S, prostokat(-18.4, -15.6, -11.3, 1.2, 0.2)); deska(S, prostokat(-13.0, 18.0, -9.9, 1.4, 0.8)); basen(S, prostokat(-10.6, 14.6, -8.6, -4.2, 1.6), 0.12)
    a = tafla_domu(S, -22.4, -4.6, 1.4, 9.8, 0.12, 3.7, los.pod('a'), pelne='tl'); a2 = tafla_domu(S, -19.6, -7.6, 2.8, 9.6, a - 0.1, 3.4, los.pod('a2'), 1.1, pelne='t')
    c = tafla_domu(S, 6.4, 22.4, 0.8, 9.8, 0.12, 3.7, los.pod('c'), pelne='tp'); c2 = tafla_domu(S, 10.6, 22.0, 2.4, 9.6, c - 0.1, 3.4, los.pod('c2'), 1.1, pelne='tp')
    b = 0.12
    for k in range(3): b = tafla_domu(S, -7.4 + 0.5 * k, 9.4 - 0.5 * k, 2.4 + 0.5 * k, 9.9, b - (0.1 if k else 0), 3.7, los.pod('b', k), 1.2, 2.6, pelne='t')
    plac_aut(S, 1.0, 6.4, b, 4.7, los, 0.5); ogrod(S, prostokat(-20.0, -10.2, 3.0, 9.4, 1.4), a2, los.pod('o'), 6, 3.4, sciezka=False); basen(S, prostokat(12.4, 20.4, 4.0, 8.4, 1.0), c2)
    lezaki(S, -9.0, 4.0, -2.6, 0.16, 7); parasol(S, -4.0, -1.0, 0.16); parasol(S, 9.0, -2.4, 0.16); lezaki(S, 7.0, 13.0, -2.8, 0.16, 3)
    for y in (-9.4, -6.0, -2.6): cyprys(S, -22.2, y, 0.1, los, 6.2); cyprys(S, 22.2, y, 0.1, los, 6.2)
    for x, y in ((-20.2, -8.0), (-14.2, -9.6), (19.6, -8.8), (20.0, -3.4)): drzewo(S, x, y, 0.1, los, 6.0)
    krzewy(S, -21, -14, -10, 0, 0.1, los, 8); krzewy(S, 18.4, 22, -10, 0, 0.1, los, 7)


def laguna(S, x, y, a, b, z, n=40, fal=0.16, faza=0.6):
    P = [(x + a * math.cos(t) * (1 + fal * math.sin(2 * t + faza) + 0.07 * math.sin(3 * t)), y + b * math.sin(t) * (1 + fal * math.sin(2 * t + faza) + 0.07 * math.sin(3 * t))) for t in (TAU * i / n for i in range(n))]; basen(S, P, z, 0.6); return P


def kort(S, x, y, dl=23.8, sz=11.0, z=0.12):
    S.pg(x - dl / 2 - 2.4, x + dl / 2 + 2.4, y - sz / 2 - 1.6, y + sz / 2 + 1.6, z, 'dach', barwa=(0.22, 0.44, 0.40)); S.pg(x - dl / 2, x + dl / 2, y - sz / 2, y + sz / 2, z + 0.02, 'dach', barwa=(0.20, 0.42, 0.72)); w = 0.14
    for x0, x1, y0, y1 in ((-dl / 2, dl / 2, -sz / 2, -sz / 2 + w), (-dl / 2, dl / 2, sz / 2 - w, sz / 2), (-dl / 2, -dl / 2 + w, -sz / 2, sz / 2), (dl / 2 - w, dl / 2, -sz / 2, sz / 2), (-6.4, 6.4, -w / 2, w / 2), (-6.4 - w, -6.4, -4.1, 4.1), (6.4, 6.4 + w, -4.1, 4.1), (-dl / 2, dl / 2, -4.1 - w, -4.1), (-dl / 2, dl / 2, 4.1, 4.1 + w)): S.pg(x + x0, x + x1, y + y0, y + y1, z + 0.04, 'okladzina', barwa=(1.2, 1.2, 1.15))
    S.prost(x - 0.05, x + 0.05, y - sz / 2 - 0.6, y + sz / 2 + 0.6, z, z + 1.0, 'grafit')


def willa_l(S, los):
    dzialka(S, los, 77.7, 77.7, 0.0, 6.0); droga(S, prostokat(-2.4, 2.4, -38.4, -20.0, 0.3)); P = laguna(S, 0, -6.5, 17.0, 10.5, 0.12); droga(S, owal(0, -6.5, 21.5, 14.6, 40), 0.115)
    deska(S, prostokat(-19, 19, 5.4, 13.4, 1.0)); b = 0.12
    for k in range(3): b = tafla_domu(S, -11.0 + 0.8 * k, 11.0 - 0.8 * k, 13.0 + 1.2 * k, 29.0, b - (0.1 if k else 0), 3.9, los.pod('b', k), 1.6, 3.4, pelne='t')
    plac_aut(S, 0, 21.8, b, 6.2, los, 0.6, 2)
    for s in (-1, 1):
        x0, x1 = (s * 10.0, s * 33.0) if s > 0 else (-33.0, -10.0); a = tafla_domu(S, x0, x1, 15.4, 27.4, 0.12, 3.8, los.pod('w', s), pelne='t'); q0, q1 = (s * 16.0, s * 32.0) if s > 0 else (-32.0, -16.0); a2 = tafla_domu(S, q0, q1, 17.4, 27.0, a - 0.1, 3.5, los.pod('w2', s), 1.2, pelne='t')
        (ogrod(S, prostokat(q0 + 1, q1 - 1, 18.6, 26.0, 1.6), a2, los.pod('o', s), 8, 3.8, sciezka=False) if s < 0 else basen(S, prostokat(q0 + 2.6, q1 - 2.6, 19.6, 25.0, 1.2), a2))
        for j, y in enumerate((-9.0, 3.0)): g = tafla_domu(S, *((26.4, 36.4) if s > 0 else (-36.4, -26.4)), y - 4.2, y + 4.4, 0.12, 3.6, los.pod('g', s, j), 1.0, pelne='tp' if s > 0 else 'tl'); ogrod(S, prostokat(*((27.4, 35.4) if s > 0 else (-35.4, -27.4)), y - 3.2, y + 3.4, 1.0), g, los.pod('go', s, j), 4, 3.0, sciezka=False)
    kort(S, -21.0, -27.6); plac_aut(S, 23.5, -27.6, 0.12, 6.6, los.pod('p2'), 0.4, 2); droga(S, prostokat(2.4, 17.5, -28.9, -26.3, 0.3)); lezaki(S, -14, -3, 8.4, 0.16, 6); lezaki(S, 4, 15, 8.4, 0.16, 6); parasol(S, -9, 10.2, 0.16); parasol(S, 9, 10.2, 0.16)
    for y in range(-36, -19, 4): cyprys(S, -4.6, y, 0.1, los, 7.4); cyprys(S, 4.6, y, 0.1, los, 7.4)
    l = los.pod('drz')
    for x, y in ((-36, -36), (-29, -36.4), (-36, -18), (-12, -19), (12, -19.4), (35.5, -36), (35.6, -20), (31.5, -17.4), (-23.0, 8.8), (23.0, 8.8), (-36, 12), (36, 12), (-36, 33), (-24, 34.4), (-12, 34.6), (0, 34.4), (12, 34.6), (24, 34.4), (36, 33), (-22.6, -14.5), (22.6, -14.5), (14.5, -35.6), (30, -36)): drzewo(S, x, y, 0.1, l, l.u(6, 8.4))
    krzewy(S, -37, -24, -18, 10, 0.1, l, 14); krzewy(S, 24, 37, -18, 10, 0.1, l, 14); krzewy(S, -36, 36, 31, 36.5, 0.1, l, 16)


# ------------------------------------------------------------------------------------------------ 2. pałac
def skrzydlo(S, x0, x1, y0, y1, z, n, los, h=4.1, r=0.6, krok=3.0, dach=True, strony='flp'):
    """Skrzydło pałacu: biały mur z wysokimi oknami, gzymsy, balustrada ze złotą krawędzią. Zwraca z dachu."""
    P = prostokat(x0, x1, y0, y1, r, 3); H = z + n * h; pas(S, P, z, H, 'okladzina', barwa=BIEL); l = los.pod('sk', round(x0, 1), round(y0, 1))
    for k in range(n):
        zk = z + k * h; za, zb = zk + 0.75, zk + h - 0.75
        for bok, L, f in (('f', x1 - x0, lambda t: (S.pf, x0 + t, y0 - 0.03)), ('l', y1 - y0, lambda t: (S.pl, y0 + t, x0 - 0.03)), ('p', y1 - y0, lambda t: (S.pp, y0 + t, x1 + 0.03)), ('t', x1 - x0, lambda t: (S.pt, x0 + t, y1 + 0.03))):
            if bok not in strony: continue
            m = max(1, int((L - 1.2) / krok)); s = (L - 1.2) / m
            for i in range(m): g, c, w = f(0.6 + s * (i + 0.5)); g(c - 0.72, c + 0.72, za, zb, w, FASADA, par=(1.44, zb - za, 2), los=cieplo(l, 1, 0.8)[0], barwa=(0.55, 0.42, 0.20))
        gzyms(S, P, zk + h - 0.32, zk + h, 0.35, zloto=False)
    if dach: attyka(S, odsun(P, 0.1), H, 0.75, 0.3); plyta(S, P, H + 0.04, 'dach', barwa=POSADZKA)
    return H


def kolumnada(S, x0, x1, y, z, h, n, gl=1.7):
    S.prost(x0 - 0.7, x1 + 0.7, y - 0.8, y + gl, z, z + 0.4, 'okladzina', barwa=BIEL)
    for i in range(n): x = x0 + (x1 - x0) * i / (n - 1); S.walec((x, y, z + 0.4), (x, y, z + h - 0.7), 0.36, 'okladzina', n=10, r1=0.30, czapki='', barwa=BIEL); S.prost(x - 0.5, x + 0.5, y - 0.5, y + 0.5, z + h - 0.75, z + h - 0.55, 'zloto')
    S.prost(x0 - 0.8, x1 + 0.8, y - 0.7, y + gl, z + h - 0.55, z + h + 0.35, 'okladzina', bez='', barwa=BIEL); S.prost(x0 - 0.84, x1 + 0.84, y - 0.74, y + gl, z + h + 0.02, z + h + 0.16, 'zloto', bez='dgt'); S.pd(x0, x1, y - 0.5, y + gl, z + h - 0.57, 'swiatlo', barwa=CIEPLE, par=(0.5, 0.25, 0.0))


def toczona(S, cx, cy, prof, mat, n=28, gladki=True, **kw):
    """Bryła obrotowa z profilu [(r, z)] liczonego od dołu po zewnętrznej stronie."""
    for (r0, z0), (r1, z1) in zip(prof, prof[1:]):
        for i in range(n):
            a, b = TAU * i / n, TAU * (i + 1) / n; q = []
            q += [(cx + r0 * math.cos(a), cy + r0 * math.sin(a), z0)] + ([(cx + r0 * math.cos(b), cy + r0 * math.sin(b), z0)] if r0 > 1e-3 else []) + [(cx + r1 * math.cos(b), cy + r1 * math.sin(b), z1)] + ([(cx + r1 * math.cos(a), cy + r1 * math.sin(a), z1)] if r1 > 1e-3 else [])
            S.wielokat(q, mat, gladki=gladki, **kw)


def zlota_kopula(S, x, y, z, R, los, beben=2.4):
    """Bęben z oknami, złota kopuła z białymi żebrami, latarnia na szczycie."""
    n = 24; bryla(S, owal(x, y, R + 0.35, R + 0.35, n), z, z + 0.35); pas(S, owal(x, y, R, R, n), z + 0.35, z + beben, 'okladzina', barwa=BIEL)
    P = owal(x, y, R + 0.03, R + 0.03, n)
    for i in range(0, n, 2): (ax, ay), (bx, by) = P[i], P[(i + 1) % n]; S.wielokat(((ax, ay, z + 0.7), (bx, by, z + 0.7), (bx, by, z + beben - 0.35), (ax, ay, z + beben - 0.35)), FASADA, par=(1.0, beben - 1.05, 1), los=(0.9, 0.2, 0.1), barwa=RAMA)
    zb = z + beben; bryla(S, owal(x, y, R + 0.45, R + 0.45, n), zb, zb + 0.4, spod=True); f = [(R * math.cos(PI / 2 * j / 8), zb + 0.4 + R * 0.92 * math.sin(PI / 2 * j / 8)) for j in range(8)] + [(0.0, zb + 0.4 + R * 0.92)]; toczona(S, x, y, f, 'okladzina', n, barwa=ZLOTY)
    for i in range(8):
        a = TAU * i / 8
        for (r0, z0), (r1, z1) in zip(f, f[1:]): S.pret((x + (r0 + 0.04) * math.cos(a), y + (r0 + 0.04) * math.sin(a), z0), (x + (r1 + 0.04) * math.cos(a), y + (r1 + 0.04) * math.sin(a), z1), 0.09, 'okladzina', barwa=BIEL); S.pret((x + (r0 + 0.17) * math.cos(a), y + (r0 + 0.17) * math.sin(a), z0 + 0.05), (x + (r1 + 0.17) * math.cos(a), y + (r1 + 0.17) * math.sin(a), z1 + 0.05), 0.035, 'zloto')          # nocą kopułę rysują złote linie
    zt = zb + 0.4 + R * 0.92 - 0.1; S.walec((x, y, zt), (x, y, zt + 1.1), R * 0.16, 'okladzina', n=8, barwa=BIEL); S.walec((x, y, zt + 1.1), (x, y, zt + 2.6), 0.14, 'zloto', n=6, r1=0.02, czapki=''); return zt + 2.6


def parter(S, x0, x1, y0, y1, z, los, kwiaty=True):
    """Ogród formalny: żywopłot na obwodzie i na krzyż, w polach kwiaty."""
    S.pg(x0, x1, y0, y1, z + 0.02, 'nawierzchnia', barwa=(1.25, 1.12, 0.92)); m = 0.42; cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
    for a, b, c, d in ((x0, cx - 0.8, y0, y0 + m), (cx + 0.8, x1, y0, y0 + m), (x0, cx - 0.8, y1 - m, y1), (cx + 0.8, x1, y1 - m, y1), (x0, x0 + m, y0, cy - 0.8), (x0, x0 + m, cy + 0.8, y1), (x1 - m, x1, y0, cy - 0.8), (x1 - m, x1, cy + 0.8, y1)):
        if b - a > 0.2 and d - c > 0.2: S.prost(a, b, c, d, z, z + 0.75, 'zywoplot')
    for sx in (-1, 1):
        for sy in (-1, 1):
            px, py = cx + sx * (x1 - x0) / 4, cy + sy * (y1 - y0) / 4; w, h = (x1 - x0) / 4 - 1.0, (y1 - y0) / 4 - 0.9
            if w > 0.4 and h > 0.3: S.prost(px - w, px + w, py - h, py + h, z, z + 0.4, 'zywoplot', mg='lisc', barwa=los.wybor([(1.8, 0.7, 0.9), (1.7, 1.3, 0.5), (1.2, 0.9, 1.7)]))


def palac_s(S, los):
    dzialka(S, los, 29.2, 23.2, 0.0, 4.2, mur=0.9, biegi=(-1, 1)); droga(S, prostokat(-6.4, 6.4, -10.0, 3.0, 0.2)); droga(S, prostokat(-1.9, 1.9, -11.4, -9.9)); H = skrzydlo(S, -13.0, 13.0, 3.6, 10.3, 0.12, 2, los); L = skrzydlo(S, -13.0, -6.4, -6.2, 3.6, 0.12, 1, los, 4.4); R = skrzydlo(S, 6.4, 13.0, -6.2, 3.6, 0.12, 1, los, 4.4)
    kolumnada(S, -5.0, 5.0, 2.0, 0.12, 8.0, 6); zlota_kopula(S, 0, 6.9, H, 3.1, los, 2.0); plac_aut(S, 9.7, -1.3, R + 0.05, 3.15, los, 0.35); basen(S, prostokat(-12.0, -7.4, -5.0, 2.4, 0.7), L + 0.05)
    fontanna(S, 0, -3.4, 0.13, 2.5); S.pf(-1.4, 1.4, 0.5, 4.2, 3.52, 'drzwi', par=(2.8, 3.7, 2), barwa=RAMA)
    for s in (-1, 1):
        x0, x1 = (3.0, 12.6) if s > 0 else (-12.6, -3.0); parter(S, x0, x1, -10.0, -7.0, 0.12, los)
        for x in (3.6, 8.0, 12.4): cyprys(S, s * x, -6.7 if x < 5 else -10.4, 0.1, los, 5.4)
        cyprys(S, s * 5.6, 0.6, 0.1, los, 5.0)


def palac_m(S, los):
    dzialka(S, los, 49.2, 23.2, 0.0, 5.0, mur=0.9, biegi=(-1, 1)); droga(S, prostokat(-14.6, 14.6, -10.0, 3.0, 0.2)); droga(S, prostokat(-2.2, 2.2, -11.4, -9.9)); H = skrzydlo(S, -22.8, 22.8, 4.2, 10.4, 0.12, 2, los); C = skrzydlo(S, -6.6, 6.6, 2.4, 10.5, 0.12, 3, los)
    L = skrzydlo(S, -22.8, -14.8, -8.0, 4.2, 0.12, 2, los); R = skrzydlo(S, 14.8, 22.8, -8.0, 4.2, 0.12, 2, los); kolumnada(S, -5.6, 5.6, 0.9, 0.12, 8.2, 7, 1.6); zlota_kopula(S, 0, 6.6, C, 3.7, los, 2.4)
    plac_aut(S, 18.8, -1.9, R + 0.05, 3.7, los, 0.4); basen(S, prostokat(-21.4, -16.2, -6.4, 2.6, 1.0), L + 0.05); S.pf(-1.6, 1.6, 0.5, 4.6, 2.32, 'drzwi', par=(3.2, 4.1, 3), barwa=RAMA)
    basen(S, prostokat(-8.4, 8.4, -5.6, -2.2, 1.6), 0.13); fontanna(S, 0, -3.9, 0.13, 1.5)
    for s in (-1, 1):
        x0, x1 = (3.4, 14.0) if s > 0 else (-14.0, -3.4); parter(S, x0, x1, -10.2, -7.2, 0.12, los)
        for x in (4.0, 8.8, 13.6): cyprys(S, s * x, -10.6, 0.1, los, 5.8)
        for y in (-5.4, -1.4): cyprys(S, s * 12.6, y, 0.1, los, 6.2)
        for x in (17, 21): cyprys(S, s * x, -9.9, 0.1, los, 5.4)


def palac_l(S, los):
    dzialka(S, los, 77.7, 77.7, 0.0, 7.0, mur=1.0, biegi=(-1, 1)); droga(S, prostokat(-4.0, 4.0, -38.4, -14.0, 0.3)); w = 10.0; X, Y0, Y1 = 32.0, -12.0, 33.0
    skrzydlo(S, -X, X, Y1 - w, Y1, 0.12, 2, los, strony='flpt'); skrzydlo(S, -X, X, Y0, Y0 + w, 0.12, 2, los, strony='flpt'); HL = skrzydlo(S, -X, -X + w, Y0 + w, Y1 - w, 0.12, 2, los); skrzydlo(S, X - w, X, Y0 + w, Y1 - w, 0.12, 2, los)
    C = skrzydlo(S, -8.6, 8.6, Y0 - 3.0, Y0 + w + 1.0, 0.12, 3, los, 4.3); zlota_kopula(S, 0, Y0 + 4.2, C, 5.6, los, 3.2); kolumnada(S, -7.4, 7.4, Y0 - 5.0, 0.12, 9.0, 8, 2.2); S.pf(-2.2, 2.2, 0.5, 5.4, Y0 - 3.08, 'drzwi', par=(4.4, 4.9, 4), barwa=RAMA)
    T = skrzydlo(S, -8.0, 8.0, Y1 - w - 1.0, Y1 + 1.0, 0.12, 3, los, 4.3); plac_aut(S, 0, Y1 - w / 2, T + 0.05, 5.2, los, 0.5, 2)
    for sx in (-1, 1):
        for sy, y in ((-1, Y0 + 1.6), (1, Y1 - 1.6)):          # narożne pawilony z kopułami
            x = sx * (X - 1.6); P = owal(x, y, 5.4, 5.4, 20); n = 3
            for k in range(n): zz = 0.12 + k * 4.1; pas(S, P, zz, zz + 0.7, 'okladzina', barwa=BIEL); okna(S, odsun(P, -0.15), zz + 0.7, 2.7, los.pod('n', sx, sy, k), 1.6, 1); pas(S, P, zz + 3.4, zz + 4.1, 'okladzina', barwa=BIEL); gzyms(S, P, zz + 3.85, zz + 4.15, 0.4, zloto=k == n - 1)
            for i in range(0, 20, 2): S.walec((*P[i], 0.12), (*P[i], 12.3), 0.28, 'okladzina', n=6, czapki='', barwa=BIEL)
            plyta(S, P, 12.45, 'dach', barwa=POSADZKA); zlota_kopula(S, x, y, 12.45, 3.9, los.pod('k', sx, sy), 1.9)
    fontanna(S, 0, 10.5, 0.13, 5.0); droga(S, owal(0, 10.5, 7.4, 7.4, 32), 0.125)
    for a in range(4): c, s = math.cos(a * PI / 2), math.sin(a * PI / 2); L = 20.5 if a % 2 == 0 else 11.4; droga(S, obroc(prostokat(6.6, L, -1.5, 1.5), a * PI / 2, 0, 10.5), 0.12)
    for sx in (-1, 1):
        for y0, y1 in ((-1.0, 8.0), (13.0, 22.0)): parter(S, *((8.4, 20.6) if sx > 0 else (-20.6, -8.4)), y0, y1, 0.12, los)
        basen(S, prostokat(*((9.0, 33.0) if sx > 0 else (-33.0, -9.0)), -25.0, -19.4, 1.8), 0.13); parter(S, *((7.0, 20.0) if sx > 0 else (-20.0, -7.0)), -36.0, -27.4, 0.12, los); parter(S, *((22.0, 35.0) if sx > 0 else (-35.0, -22.0)), -36.0, -27.4, 0.12, los)
        for y in range(-36, -17, 4): cyprys(S, sx * 5.4, y, 0.1, los, 7.6)
        for y in range(-22, 34, 5): cyprys(S, sx * 36.0, y, 0.1, los, 7.0)
    for x in range(-30, 31, 6): drzewo(S, x, 36.0, 0.1, los, 5.4)


# ------------------------------------------------------------------------------------------------ 3. wiszące ogrody
def taras_zielony(S, P, z, los, skok, h=0.55):
    """Zielony brzeg tarasu: donica wzdłuż przedniej krawędzi, krzewy i drzewka."""
    n = len(P); N = normalne(P)
    for i in range(n):
        x, y = P[i]; nx, ny = N[i]
        if ny > 0.35: continue
        qx, qy = x - nx * 0.75, y - ny * 0.75; r = los.u(0.5, 0.85)
        if los.szansa(skok): drzewo(S, qx, qy, z + h, los, los.u(3.0, 4.2))
        else: S.blob((qx, qy, z + h + r * 0.35), r, 'lisc', los, barwa=los.wybor([(1, 1, 1), (1.2, 1.1, 0.6), (1.5, 0.8, 1.0), (0.8, 1.0, 0.9)]))
        if los.szansa(0.6): S.blob((x + nx * 0.12, y + ny * 0.12, z - los.u(0.1, 0.7)), los.u(0.4, 0.7), 'lisc', los)


def kaskada(S, los, X, Y0, Y1, n, sx, sy, r, h, z=0.12, wneka=2.1, krok=2.6):
    """Piętra cofane od frontu i z boków; każde z białą płytą, szkłem w głębi i zielonym brzegiem. Zwraca (z dachu, obrys dachu)."""
    for k in range(n):
        P = prostokat(-X + sx * k, X - sx * k, Y0 + sy * k, Y1, r, 6); G = gesto(P, krok); zk = z + k * h
        W = prostokat(-X + sx * k + 1.2, X - sx * k - 1.2, Y0 + sy * k + wneka, Y1 - 0.3, max(1.0, r - 1.0), 5); okna(S, gesto(W, 2.8), zk, h - 0.6, los.pod('k', k), pokoj=2)
        bryla(S, P, zk + h - 0.6, zk + h, spod=True, gora='dach', bgora=POSADZKA); pas(S, odsun(P, 0.03), zk + h - 0.44, zk + h - 0.24, 'zloto')
        for i in range(0, len(G), 4):
            x, y = odsun(G, -0.7)[i]
            if y < Y1 - 2: S.walec((x, y, zk), (x, y, zk + h - 0.6), 0.24, 'okladzina', n=8, czapki='', barwa=BIEL)
        zt = zk + h; I = odsun(P, -1.35)
        if k < n: pas(S, odsun(P, -0.12), zt, zt + 0.55, 'okladzina', barwa=BIEL); pierscien(S, odsun(P, -0.12), I, zt + 0.55, 'trawa'); pas(S, I, zt, zt + 0.55, 'okladzina', do_srodka=True, barwa=BIEL)
        taras_zielony(S, gesto(P, 1.5), zt, los.pod('z', k), 0.20 if k < n - 1 else 0.12)
    return zt, P


def tarasy_s(S, los):
    dzialka(S, los, 29.2, 23.2, -7.0, 3.6); droga(S, prostokat(-8.2, -5.8, -11.3, -5.0, 0.2)); z, P = kaskada(S, los, 12.6, -8.0, 10.2, 4, 0.7, 2.35, 4.2, 3.5)
    plac_aut(S, -4.6, 4.8, z, 4.0, los, 0.4); deska(S, prostokat(0.4, 8.8, 0.8, 9.0, 1.2), z + 0.04); basen(S, prostokat(2.2, 8.0, 1.8, 7.6, 1.2), z); basen(S, prostokat(1.0, 9.4, -5.4, -3.9, 0.5), 0.12 + 3.5); basen(S, prostokat(-8.8, -1.2, -3.0, -1.5, 0.5), 0.12 + 7.0); lezaki(S, -8, -2, -4.4, 3.65, 3)
    for x in (-12.4, -10.6, -3.6, -1.2, 9.4, 12.0): drzewo(S, x, -9.8, 0.1, los, 4.6)


def tarasy_m(S, los):
    dzialka(S, los, 49.2, 23.2, 0.0, 4.4); droga(S, prostokat(-1.6, 1.6, -11.3, -6.0, 0.2)); z, P = kaskada(S, los, 22.6, -8.4, 10.3, 6, 1.75, 1.55, 5.0, 3.5, krok=3.0)
    plac_aut(S, -7.4, 5.0, z, 4.6, los, 0.5); deska(S, prostokat(-1.6, 12.0, 1.0, 9.2, 1.4), z + 0.04); basen(S, prostokat(1.6, 11.2, 1.9, 7.2, 1.6), z); parasol(S, -0.2, 7.6, z); parasol(S, -0.2, 3.0, z)
    for k, x0, x1 in ((1, 6.0, 17.0), (2, -15.4, -5.6), (3, 3.0, 12.4), (4, -11.0, -3.0)): basen(S, prostokat(x0, x1, -8.4 + 1.55 * k - 0.15 + 1.45 - 1.55, -8.4 + 1.55 * k + 1.2, 0.35), 0.12 + 3.5 * k - 0.05, 0.25)
    for x in (-22, -18.5, -14, -9.5, -5, 16.5, 19, 21.6): drzewo(S, x, -9.9, 0.1, los, 4.8)


def tarasy_l(S, los, n=6, h=3.5):
    dzialka(S, los, 77.7, 77.7, 0.0, 6.4); C = (0.0, 0.0); z0 = 0.12; RO = 36.6; m = 40
    def luk(r, a0, a1, k=m): return [(r * math.cos(a0 + (a1 - a0) * i / k), r * math.sin(a0 + (a1 - a0) * i / k)) for i in range(k + 1)]
    for k in range(n):
        a0, a1 = math.radians(-34 + 9.5 * k), math.radians(214 - 9.5 * k); ri, ro = 17.6 + 2.75 * k, RO - 0.35 * k; zk = z0 + k * h; IN, OU = luk(ri, a0, a1), luk(ro, a0, a1); P = OU + IN[::-1]
        da = 0.045; IW, OW = luk(ri + 2.2, a0 + da, a1 - da), luk(ro - 0.5, a0 + da, a1 - da); okna(S, OW + IW[::-1], zk, h - 0.6, los.pod('k', k), 2.0, 2)
        bryla(S, P, zk + h - 0.6, zk + h, gora='dach', bgora=POSADZKA, spod=True); Q = OU + IN[::-1]; pas(S, odsun(Q, 0.03), zk + h - 0.44, zk + h - 0.24, 'zloto'); zt = zk + h
        I2 = luk(ri + 1.2, a0, a1)          # donica przy wewnętrznej krawędzi
        for i in range(m): S.wielokat(((*IN[i], zt + 0.5), (*I2[i], zt + 0.5), (*I2[i + 1], zt + 0.5), (*IN[i + 1], zt + 0.5)), 'trawa'); S.wielokat(((*IN[i + 1], zt), (*IN[i], zt), (*IN[i], zt + 0.5), (*IN[i + 1], zt + 0.5)), 'okladzina', barwa=BIEL); S.wielokat(((*I2[i], zt), (*I2[i + 1], zt), (*I2[i + 1], zt + 0.5), (*I2[i], zt + 0.5)), 'okladzina', barwa=BIEL)
        l = los.pod('z', k); ile = int(ri * (a1 - a0) / 1.7)
        for i in range(ile):
            t = a0 + (a1 - a0) * (i + 0.5) / ile; q = ri + 0.6
            if l.szansa(0.22): drzewo(S, q * math.cos(t), q * math.sin(t), zt + 0.45, l, l.u(3.4, 4.8))
            else: r = l.u(0.55, 0.95); S.blob((q * math.cos(t), q * math.sin(t), zt + 0.55 + r * 0.3), r, 'lisc', l, barwa=l.wybor([(1, 1, 1), (1.2, 1.1, 0.6), (1.5, 0.8, 1.0)]))
            if l.szansa(0.5): S.blob(((ri - 0.1) * math.cos(t), (ri - 0.1) * math.sin(t), zt - l.u(0.1, 0.8)), l.u(0.4, 0.75), 'lisc', l)
        if k in (1, 3): t = math.radians(38 if k == 1 else 138); W = luk(ri + 2.1, t - 0.22, t + 0.22, 8) + luk(ri + 1.35, t + 0.22, t - 0.22, 8); basen(S, W, zt, 0.12)
    zt = z0 + n * h
    for a in (62, 118): ogrod(S, obroc(prostokat(-5.4, 5.4, -1.7, 1.7, 1.4), math.radians(a - 90), 33.0 * math.cos(math.radians(a)), 33.0 * math.sin(math.radians(a))), zt, los.pod('g', a), 7, 4.4, sciezka=False)
    plac_aut(S, 0, 31.0, zt, 4.4, los.pod('gora'), 0.5)
    basen(S, owal(0, 0, 13.6, 13.6, 44), 0.12, 0.7); plac_aut(S, 0, 0, 0.12, 5.6, los, 0.6, 2); droga(S, prostokat(-1.5, 1.5, -38.4, -5.2, 0.2), 0.42); S.prost(-1.7, 1.7, -14.0, -5.0, 0.12, 0.40, 'okladzina', barwa=BIEL)
    l = los.pod('par')
    for s in (-1, 1):
        ogrod(S, owal(s * 19, -29.5, 12.5, 6.4, 26), 0.1, l.pod(s), 15, 6.6); basen(S, owal(s * 31.5, -18.6, 4.6, 3.2, 24), 0.12)
        for y in range(-36, -15, 4): cyprys(S, s * 3.8, y, 0.1, l, 7.0)
        for x, y in ((35, -36), (36, -27), (35.8, 33), (28, 36), (35.6, -10)): drzewo(S, s * x, y, 0.1, l, l.u(6, 8))


# ------------------------------------------------------------------------------------------------ 4. dyski
def dysk(S, x, y, z, R, los, pietra=1, dach='ogrod', nr=0):
    """Dom w kształcie dysku na smukłej nodze: biały spód, pas szkła dookoła, na dachu ogród, basen albo lądowisko. Zwraca z dachu."""
    l = los.pod('dysk', nr); n = 40; toczona(S, x, y, [(2.3, 0.1), (1.35, 1.6), (1.15, z * 0.55), (1.7, z)], 'okladzina', 18, barwa=BIEL)
    for i in range(3): a = -PI / 2 + (i - 1) * 0.5; S.pret((x + 1.45 * math.cos(a), y + 1.45 * math.sin(a), 0.4), (x + 1.45 * math.cos(a), y + 1.45 * math.sin(a), z - 0.1), 0.06, 'zloto')
    toczona(S, x, y, [(0.0, z - 0.05), (1.7, z - 0.05), (R * 0.55, z + 0.35), (R * 0.88, z + 1.05), (R + 0.25, z + 1.7), (R + 0.25, z + 2.05), (R - 1.5, z + 2.05)], 'okladzina', n, barwa=BIEL); toczona(S, x, y, [(R * 0.62, z + 0.40), (R * 0.70, z + 0.56)], 'swiatlo', n, barwa=CIEPLE, par=(0.6, 0.2, 0.0)); zz = z + 2.05
    for k in range(pietra):
        P = gesto(owal(x, y, R - 1.4, R - 1.4, 26), 3.0); okna(S, P, zz, 3.0, l.pod('o', k), 1.6, 2); zz += 3.0
        toczona(S, x, y, [(R - 1.4, zz), (R + 0.35, zz + 0.12), (R + 0.5, zz + 0.36), (R + 0.35, zz + 0.62), (0.0, zz + 0.62)], 'okladzina', n, barwa=BIEL); toczona(S, x, y, [(R + 0.53, zz + 0.28), (R + 0.53, zz + 0.44)], 'zloto', n); zz += 0.62
    if dach == 'ladowisko': plac_aut(S, x, y, zz, min(R - 0.8, 6.0), l, 0.4, 2 if R > 7 else 1)
    else:
        a = l.u(0.2, 0.9); q = R - 1.1
        if dach in ('basen', 'ogrod'):
            f = 0.62 if dach == 'basen' else 0.40; K = 16; A = [(x + q * math.cos(a + PI * 2 * f * i / K), y + q * math.sin(a + PI * 2 * f * i / K)) for i in range(K + 1)]; B = [(x + q * 0.52 * math.cos(a + PI * 2 * f * (K - i) / K), y + q * 0.52 * math.sin(a + PI * 2 * f * (K - i) / K)) for i in range(K + 1)]; basen(S, A + B, zz, 0.3)
            b0 = a + PI * 2 * f + 0.16; b1 = a + TAU - 0.16; A = [(x + q * math.cos(b0 + (b1 - b0) * i / K), y + q * math.sin(b0 + (b1 - b0) * i / K)) for i in range(K + 1)]; B = [(x + q * 0.45 * math.cos(b1 - (b1 - b0) * i / K), y + q * 0.45 * math.sin(b1 - (b1 - b0) * i / K)) for i in range(K + 1)]; ogrod(S, A + B, zz, l.pod('g'), int(R * 0.9), 3.8, sciezka=False)
            deska_z = zz + 0.05; plyta(S, owal(x, y, q * 0.42, q * 0.42, 20), deska_z, 'drewno', barwa=(2.0, 1.75, 1.5)); parasol(S, x, y, deska_z, 1.5)
    return zz


def tarcza_aut(S, x, y, z, R, los, nr=0, ile=1):
    """Lądowisko na nodze: płaska tarcza."""
    toczona(S, x, y, [(1.5, 0.1), (0.8, 1.4), (0.7, z * 0.6), (1.2, z)], 'okladzina', 16, barwa=BIEL); toczona(S, x, y, [(0.0, z), (1.2, z), (R * 0.8, z + 0.3), (R + 0.2, z + 0.75), (R + 0.2, z + 0.95), (0.0, z + 0.95)], 'okladzina', 32, barwa=BIEL); plac_aut(S, x, y, z + 0.95, R - 0.3, los.pod('t', nr), 0.25, ile)


def mostek(S, a, b, szer=1.5, luk=0.5):
    """Smukły mostek między dyskami (punkty (x, y, z)), lekko wygięty w górę, ze złotą poręczą."""
    n = 10; dx, dy = b[0] - a[0], b[1] - a[1]; L = math.hypot(dx, dy); tx, ty = -dy / L * szer / 2, dx / L * szer / 2; p = [(a[0] + dx * i / n, a[1] + dy * i / n, a[2] + (b[2] - a[2]) * i / n + luk * math.sin(PI * i / n)) for i in range(n + 1)]
    for (x0, y0, z0), (x1, y1, z1) in zip(p, p[1:]):
        g = ((x0 - tx, y0 - ty, z0), (x1 - tx, y1 - ty, z1), (x1 + tx, y1 + ty, z1), (x0 + tx, y0 + ty, z0)); S.wielokat(g if tx * dy - ty * dx < 0 else g[::-1], 'okladzina', barwa=BIEL); d = tuple((x, y, z - 0.35) for x, y, z in g); S.wielokat(d[::-1] if tx * dy - ty * dx < 0 else d, 'okladzina', barwa=BIEL)
        for s in (-1, 1):
            q = ((x0 + s * tx, y0 + s * ty, z0 - 0.35), (x1 + s * tx, y1 + s * ty, z1 - 0.35), (x1 + s * tx, y1 + s * ty, z1), (x0 + s * tx, y0 + s * ty, z0)); S.wielokat(q, 'okladzina', barwa=BIEL); S.wielokat(q[::-1], 'okladzina', barwa=BIEL); S.pret((x0 + s * tx, y0 + s * ty, z0 + 0.95), (x1 + s * tx, y1 + s * ty, z1 + 0.95), 0.05, 'zloto')


def dyski_s(S, los):
    dzialka(S, los, 29.2, 23.2, 8.6, 3.6); laguna(S, -3.2, -2.6, 8.0, 5.0, 0.12, 30); droga(S, prostokat(7.6, 9.6, -11.3, 4.0, 0.2)); droga(S, prostokat(-1.0, 9.6, 3.0, 5.0, 0.2))
    z = dysk(S, -3.4, 1.4, 6.0, 9.0, los, 1, 'basen', 0); tarcza_aut(S, 9.4, -4.6, 5.4, 4.6, los); mostek(S, (4.6, -0.9, 8.1), (6.0, -2.4, 6.4), 1.4, 0.2)
    for x, y in ((-12.6, -9.4), (-8.0, -9.6), (-12.8, 9.0), (9.6, 9.2), (12.6, 6.4), (12.6, 1.4), (3.0, -9.8), (5.4, 9.8)): drzewo(S, x, y, 0.1, los, los.u(4.6, 6.0))
    krzewy(S, -12, 5, -10, -7.6, 0.1, los, 8); krzewy(S, 2, 12, 7, 10, 0.1, los, 5)


def dyski_m(S, los):
    dzialka(S, los, 49.2, 23.2, 0.0, 4.0); laguna(S, -9.0, -3.4, 9.5, 4.8, 0.12, 34); laguna(S, 12.0, -4.6, 7.0, 4.0, 0.12, 30, faza=2.0); droga(S, prostokat(-1.2, 1.2, -11.3, 3.0, 0.2)); droga(S, prostokat(-14.0, 18.0, 5.6, 7.6, 0.2))
    dysk(S, -13.6, 1.2, 9.0, 9.4, los, 2, 'basen', 0); dysk(S, 5.2, 2.4, 5.0, 8.2, los, 1, 'ogrod', 1); dysk(S, 17.6, -1.4, 10.6, 5.8, los, 1, 'ogrod', 2); tarcza_aut(S, -1.6, -6.4, 4.0, 4.5, los)
    mostek(S, (-5.6, 1.8, 11.2), (-2.2, 2.2, 7.1), 1.4, 0.4); mostek(S, (11.0, 0.0, 10.7), (12.6, -0.6, 12.7), 1.4, 0.1); mostek(S, (0.6, -2.6, 5.2), (2.2, -4.4, 5.1), 1.3, 0.1)
    for x, y in ((-22.6, -9.6), (-17.6, -9.8), (-22.8, 9.4), (-5.0, 9.8), (22.6, 9.2), (22.8, -9.6), (12.0, 9.8), (6.6, -9.8), (22.6, 4.0)): drzewo(S, x, y, 0.1, los, los.u(5, 6.6))
    krzewy(S, -22, -4, -10.2, -8, 0.1, los, 9); krzewy(S, 4, 22, 7, 10, 0.1, los, 9)


def dyski_l(S, los):
    dzialka(S, los, 77.7, 77.7, 0.0, 6.0); laguna(S, 0, -4, 24.0, 17.0, 0.12, 48, 0.10); droga(S, prostokat(-1.8, 1.8, -38.4, -20.0, 0.3)); droga(S, [(29.0 * math.cos(TAU * i / 40), 2 + 27.0 * math.sin(TAU * i / 40)) for i in range(40)], 0.112); S.wycinek(0, 0, 0, 0.1, 0, 0.1, 0.1, 'trawa')
    ogrod(S, owal(0, 3, 6.0, 5.0, 24), 0.12, los.pod('w'), 6, 5.0, sciezka=False); dysk(S, 0, 3.0, 13.0, 14.0, los, 2, 'basen', 0); zc = 15.2
    for i, (a, q, R, z, p, d) in enumerate(((158, 27.0, 9.0, 8.0, 1, 'ogrod'), (22, 27.0, 9.0, 8.0, 1, 'ogrod'), (90, 26.5, 9.2, 6.0, 1, 'basen'), (214, 25.5, 8.2, 5.0, 1, 'basen'), (326, 25.5, 8.2, 5.0, 1, 'ogrod'))):
        t = math.radians(a); x, y = q * math.cos(t), 3.0 + q * math.sin(t); dysk(S, x, y, z, R, los, p, d, i + 1); c, s = math.cos(t), math.sin(t); mostek(S, (13.6 * c, 3 + 13.6 * s, zc), ((q - R + 0.4) * c, 3 + (q - R + 0.4) * s, z + 2.15), 1.7, 0.5)
    tarcza_aut(S, -13.0, -27.5, 5.0, 6.2, los, 1, 2); tarcza_aut(S, 13.0, -27.5, 5.0, 6.2, los, 2, 2); l = los.pod('par')
    for s in (-1, 1):
        for y in range(-36, -21, 4): cyprys(S, s * 4.2, y, 0.1, l, 7.0)
        for x, y in ((35.6, -36), (29, -36.4), (22, -36), (36, -27), (28, -26), (36, 10), (36, 24), (35, 36), (24, 36), (13, 36.4), (16, 21), (32, -16)): drzewo(S, s * x, y, 0.1, l, l.u(6, 8.4))
        krzewy(S, *((22, 37) if s > 0 else (-37, -22)), -36, -20, 0.1, l, 12); krzewy(S, *((12, 36) if s > 0 else (-36, -12)), 26, 36, 0.1, l, 10)


BUDUJ = {('willa', 'S'): willa_s, ('willa', 'M'): willa_m, ('willa', 'L'): willa_l, ('palac', 'S'): palac_s, ('palac', 'M'): palac_m, ('palac', 'L'): palac_l,
         ('tarasy', 'S'): tarasy_s, ('tarasy', 'M'): tarasy_m, ('tarasy', 'L'): tarasy_l, ('dyski', 'S'): dyski_s, ('dyski', 'M'): dyski_m, ('dyski', 'L'): dyski_l}


def buduj(S, kier, rz, los): BUDUJ[kier, rz](S, los)
