# POLE ŚCIANY WYRWY (946 m): cokół, trzy schodkowe kondygnacje peronów i gzyms z ekranem albo loggią. Lico ku kanałowi (−g).
# Budynek dzieli się na `sciana` (bryła, widoczna z daleka) i `meble` (lampy, ławki, kioski, schody — tylko przy oku).
import numpy as np
from siatka import A, PI, Bufor
from barwy import *
from drobne import *
from wymiary import AR, FILARY, L, OSIE, PER, W

P2 = L / 2
LUK = 94.0                      # połowa światła arkady
BALKON = 58.0                   # podłoga galerii nad peronem
K = W.kondygnacje


ZAKRES = [-P2, P2]              # odcinek x budowanego pola; końcówki dworca (`koniec.py`) zawężają go i gną
DZIEL = [1]                      # podział długich listew wzdłuż x


def przytnij(x, a): return max(x - a, ZAKRES[0]), min(x + a, ZAKRES[1])


def styki(x):
    """Ściany boczne do pominięcia na styku pól."""
    return ('x- ' if x < ZAKRES[0] + 1 else '') + ('x+' if x > ZAKRES[1] - 1 else '')


def wpolu(x): x = np.asarray(x, float); return x[(x > ZAKRES[0]) & (x < ZAKRES[1])]
def osie(): return [c for c in OSIE if ZAKRES[0] < c < ZAKRES[1]]
def filary(): return [x for x in FILARY if ZAKRES[0] - 1 < x < ZAKRES[1] + 1]


def prof(b, pts, m, x0=None, x1=None, **k):
    """Listwa przez całe pole (otwarty przekrój), z podziałem `DZIEL`."""
    b.profil(pts, ZAKRES[0] if x0 is None else x0, ZAKRES[1] if x1 is None else x1, m, zamkniety=False, dziel=DZIEL[0], **k)


def tyl(i): return 1452.0 if i == 0 else W.tyl - 4.0


def pasy_g(i):
    """Podział pokładu w głąb: [(rodzaj, g0, g1)] dla kondygnacji i."""
    g = K[i].lico; t = tyl(i); r = [('chodnik', g + 2.2, g + 9), ('tor', g + 9, g + 33), ('peron', g + 33, g + 96), ('tor', g + 96, g + 120)]
    if t - g > 230: return r + [('peron', g + 120, g + 162), ('tor', g + 162, g + 186), ('peron', g + 186, t)]
    return r + [('peron', g + 120, t)]


def poklad(b, i, x0=None, x1=None, pasy=None, detal=True, lico=True):
    """Płyta kondygnacji z rynnami torów, prowadnicą i świecącą krawędzią peronu."""
    k = K[i]; z, g = k.z, k.lico; s = W.plyta; h = z + PER; x0 = ZAKRES[0] if x0 is None else x0; x1 = ZAKRES[1] if x1 is None else x1
    if lico:
        prof(b, [(g + 60, z - s), (g + 14, z - s), (g + 9, z - s + 5), (g + 9, z - s + 9)], [KAMIEN_C, KAMIEN_J, KAMIEN_J], x0, x1)
        prof(b, [(g + 9, z - s + 9), (g + 9, z - s + 11.5)], LAMPA, x0, x1)
        prof(b, [(g + 9, z - s + 11.5), (g + 5, z - s + 14), (g + 5, z - 22), (g + 1, z - 18), (g + 1, z - 7), (g - 2.5, z - 4), (g - 2.5, h), (g, h + .3), (g, h + 1.5)], [KAMIEN_J, KAMIEN, KAMIEN_J, GRANAT, KAMIEN_J, KAMIEN_J, KAMIEN_J, KAMIEN_J], x0, x1)
        prof(b, [(g, h + 1.5), (g + 1.1, h + 1.7), (g + 2.2, h + 1.5), (g + 2.2, h)], [MOSIADZ, MOSIADZ, KAMIEN_J], x0, x1)
        prof(b, [(g - 2.62, z + .2), (g - 2.62, z + 1.2)], CYJAN, x0, x1)
    for r, a, c in (pasy or pasy_g(i)):
        if r != 'tor': prof(b, [(a, h), (c, h)], POSADZKA, x0, x1); continue
        prof(b, [(a, h), (a, z), (c, z), (c, h)], [KAMIEN_C, TOROWISKO, KAMIEN_C], x0, x1); m = (a + c) / 2
        prof(b, [(m - 3.4, z), (m - 2.6, z + 1.9), (m + 2.6, z + 1.9), (m + 3.4, z)], [STAL, GRAFIT, STAL], x0, x1)
        for q in (m - 4.4, m + 4.0): prof(b, [(q, z + .06), (q + .4, z + .06)], CYJAN, x0, x1)
        for q, d in ((a, -1), (c, 1)):                                        # krawędź peronu: świecąca listwa i ciemny pas
            p = sorted((q + d * .25, q + d * .75)); prof(b, [(p[0], h + .03), (p[1], h + .03)], LAMPA, x0, x1)
            p = sorted((q + d * 1.0, q + d * 2.6)); prof(b, [(p[0], h + .02), (p[1], h + .02)], POSADZKA_C, x0, x1)
    if detal:                                                                  # marmurowe pasy zewnętrznego peronu
        a, c = g + 38, W.kondygnacje[i].slupy - 6
        for q in (a, c - 1.2): prof(b, [(q, h + .02), (q + 1.2, h + .02)], POSADZKA_C, x0, x1)
        x = np.arange(np.ceil(x0 / 23.65) * 23.65, x1 - 1, 23.65); q = np.array([[-.6, a, 0], [.6, a, 0], [.6, c, 0], [-.6, c, 0]])
        b.kw(q[None] + np.column_stack([x, 0 * x, 0 * x + h + .02])[:, None], POSADZKA_C)


def filar(b, x, i, detal=True):
    """Pilaster między arkadami: płycina z granatowej emalii, mosiężne żebra, pionowa lampa, głowica."""
    k = K[i]; g, z, zs = k.slupy, k.z + PER, k.strop; a = przytnij(x, 17); st = styki(x)
    b.pudlo(*przytnij(x, 20), g - 9, g, z, z + 9, COKOL, 'z- g+ ' + st); b.pudlo(*przytnij(x, 18.5), g - 7.5, g, z + 9, z + 13, KAMIEN_J, 'z- g+ ' + st)
    b.pudlo(*a, g - 6, g, z + 13, zs - 62, KAMIEN, 'z- g+ ' + st)
    q = przytnij(x, 11); b.kw([[(q[0], g - 6.1, z + 72), (q[1], g - 6.1, z + 72), (q[1], g - 6.1, zs - 76), (q[0], g - 6.1, zs - 76)]], GRANAT)
    zb = [x + d for d in (-7.5, -2.5, 2.5, 7.5) if ZAKRES[0] <= x + d <= ZAKRES[1]]
    b.skrzynie([(u, g - 7.0, z + 72) for u in zb], (1.5, 1.9, zs - 76 - z - 72), MOSIADZ, 'z- g+')
    b.pudlo(*przytnij(x, 12.6), g - 8.2, g - 6, z + 68, z + 72, MOSIADZ, 'g+ ' + st); b.pudlo(*przytnij(x, 12.6), g - 8.2, g - 6, zs - 76, zs - 72, MOSIADZ, 'g+ ' + st)
    for d in (-14.2, 14.2):
        if ZAKRES[0] < x + d < ZAKRES[1]: b.pudlo(x + d - .8, x + d + .8, g - 7.1, g - 6, z + 84, zs - 90, LAMPA, 'g+')
    for j, (w, d, m) in enumerate(((18.5, 8.5, KAMIEN_J), (21, 11, KAMIEN_J), (23.5, 14, KAMIEN_J))): b.pudlo(*przytnij(x, w), g - d, g, zs - 62 + 5 * j, zs - 57 + 5 * j, m, 'g+ ' + st)
    b.pudlo(*przytnij(x, 21), g - 11, g, zs - 47, zs - 8, KAMIEN, 'g+ z- ' + st)
    if detal and st == '':
        b.toczenie((x, g - 11, zs - 28), [(9.5, 0), (9.5, 1.6), (7.6, 2.2), (7.6, 1.0), (0, 1.0)], [MOSIADZ, MOSIADZ, MOSIADZ, GRANAT], 16, 'g'); gwiazda(b, x, g - 12.2, zs - 28, 6.0)


def gwiazda(b, x, g, z, r, m=MOSIADZ, n=8):
    """Ośmioramienna gwiazda Terra Novy: płaski relief."""
    k = np.arange(2 * n) * PI / n; q = np.where(np.arange(2 * n) % 2, r * .42, r * np.where(np.arange(2 * n) % 4, .72, 1.0)); P = np.column_stack([x + q * np.sin(k), 0 * k + g, z + q * np.cos(k)])
    c = np.broadcast_to(A(x, g - r * .18, z), P.shape); b.tr(np.stack([P, c, np.roll(P, -1, 0)], 1)[:, ::-1], m)


def arkada(b, i, detal=2):
    """Ściana arkad z witrażami, galeria nad peronem, kolumny pod nią i tablica odjazdów na całej długości."""
    k = K[i]; g, z, zs = k.slupy, k.z + PER, k.strop; zb = k.z + BALKON; zl = k.z + 200
    b.sciana_z_lukami(*ZAKRES, z, zs, g, g + 14, [(c, LUK, zl, LUK) for c in osie()], KAMIEN, KAMIEN_J, n=20 if detal > 1 else 10)
    for c in osie():
        b.archiwolta(c, LUK, zl, LUK, g, KAMIEN_J, 9, 4.5, 20 if detal > 1 else 10, dol=zb)
        if detal > 1: b.archiwolta(c, LUK - 2.2, zl, LUK - 2.2, g + 3, MOSIADZ, 2.6, 5.5, 20, dol=zb)
        b.pudlo(c - 7, c + 7, g - 9, g, zl + LUK - 6, zl + LUK + 24, KAMIEN_J, 'g+', faza=2.0); gwiazda(b, c, g - 9.2, zl + LUK + 9, 6.5)
        b.witraz(c, LUK, zl, LUK, zb, g + 9, GALERIA, MOSIADZ_C, piony=11 if detal > 1 else 5, poziomy=(zb + 12, zb + 48, zb + 86) if detal > 1 else (zb + 48,), gr=1.7, gl=2.4, wachlarz=13 if detal > 1 else 7, pierscienie=(.62, .86) if detal > 1 else (.62,), n=20 if detal > 1 else 10)
        if detal > 1:
            for s in (-1, 1): b.prety(A(c + s * LUK * .333, g + 6.6, zb), A(c + s * LUK * .333, g + 6.6, zl), 4.2, 4.2, MOSIADZ)
            for s in (-1, 1): medalion(b, c + s * (LUK + 6), g, zl + LUK - 2)
    for x in filary(): filar(b, x, i, detal > 1)
    # galeria i tablica
    prof(b, [(g + 14, zb - 9), (g - 6, zb - 9), (g - 10, zb - 8)], [KAMIEN_C, KAMIEN_J])
    prof(b, [(g - 10, zb - 8), (g - 10, zb - 1)], TABLICA)
    prof(b, [(g - 10, zb - 1), (g - 12, zb - .4), (g - 12, zb + .5), (g - 10.5, zb + .5), (g + 14, zb + .5)], [KAMIEN_J, MOSIADZ, KAMIEN_J, POSADZKA])
    prof(b, [(g - 11.2, zb + .5), (g - 11.2, zb + 1.6)], KAMIEN_J); prof(b, [(g - 11.2, zb + 1.6), (g - 10.6, zb + 1.75), (g - 10.6, zb + .5)], [MOSIADZ, KAMIEN_J])
    kol = [c + d for c in osie() for d in (-70, -46, 46, 70)]
    for x in kol: kolumna(b, x, g + 1, z, zb - 9 - z, 2.3, 10 if detal > 1 else 6)
    # gzyms kondygnacji pod następną płytą
    prof(b, [(g, zs - 8), (g - 14, zs - 6), (g - 14, zs), (g + 14, zs)][:3], [KAMIEN_J, KAMIEN_J])


@bufor
def _medalion(b):
    b.toczenie((0, 0, 0), [(8.4, 0), (8.4, 1.5), (6.8, 2.2), (6.4, .8), (0, .8)], [KAMIEN_J, MOSIADZ, MOSIADZ, GRANAT], 16, 'g'); gwiazda(b, 0, -1.0, 0, 5.4)


def medalion(b, x, g, z): b.wstaw(_medalion(), [(x, g, z)])


def kolumna(b, x, g, z, h, r, n=10):
    b.toczenie((x, g, z), [(r * 1.5, 0), (r * 1.5, r * .5), (r * 1.15, r * .9)], KAMIEN_J, n, gladko=False)
    b.toczenie((x, g, z), [(r, r * .9), (r * .86, h - r * 2.6)], KAMIEN, n)
    b.toczenie((x, g, z), [(r * .95, h - r * 2.6), (r * 1.0, h - r * 2.2), (r * 1.5, h - r * .9)], MOSIADZ, n); b.pudlo(x - r * 1.6, x + r * 1.6, g - r * 1.6, g + r * 1.6, z + h - r * .9, z + h, KAMIEN_J, 'z+')


def wnetrze(b, i, detal=2):
    """Hala za arkadami: strop z kasetonami i oprawami, tylna ściana z witrynami i tablicą, galeria."""
    k = K[i]; g, z, zs = k.slupy, k.z + PER, k.strop; t = tyl(i); zb = k.z + BALKON
    prof(b, [(t, zs), (g + 14, zs)], KAMIEN_C)
    x = wpolu(-P2 + AR / 8 + np.arange(16) * AR / 4); b.skrzynie(np.column_stack([x, 0 * x + (g + 14 + t) / 2, 0 * x + zs - 9]), (6, t - g - 14, 9), KAMIEN, 'z+ g- g+')
    for q in ((g + 28, t - 40) if t - g > 120 else (g + 28,)): prof(b, [(q + 1.6, zs - 9.2), (q - 1.6, zs - 9.2)], BIALE)
    # tylna ściana: witryny w parterze, pilastry, świecąca tablica przez całą długość, wyżej nisze
    prof(b, [(t, z), (t, z + 1.2)], COKOL); prof(b, [(t, z + 1.2), (t, z + 9)], CIEPLE)
    prof(b, [(t, z + 9), (t - 3.5, z + 10), (t - 3.5, z + 13), (t, z + 14), (t, zb - 14)], [KAMIEN_J, GRANAT, KAMIEN_J, KAMIEN])
    prof(b, [(t - .1, zb - 14), (t - .1, zb - 2)], TABLICA); prof(b, [(t, zb - 2), (t - 9, zb - 1), (t - 9, zb + .5), (t, zb + .5)], [KAMIEN_J, KAMIEN_J, POSADZKA])
    prof(b, [(t, zb + .5), (t, zb + 9)], CIEPLE); prof(b, [(t, zb + 9), (t - 2, zb + 10), (t - 2, zb + 13), (t, zb + 14), (t, zs)], [KAMIEN_J, KAMIEN_J, KAMIEN_J, KAMIEN])
    if detal > 1:
        x = wpolu(-P2 + AR / 16 + np.arange(32) * AR / 8); b.skrzynie(np.column_stack([x, 0 * x + t - 1.5, 0 * x + z]), (4, 3, zs - z - 9), KAMIEN, 'z- z+ g+')
        x = wpolu(-P2 + np.arange(160) * L / 160 + L / 320); b.skrzynie(np.column_stack([x, 0 * x + t - .4, 0 * x + z + 1.2]), (.5, .8, 7.8), MOSIADZ_C, 'z- z+ g+')
        for s in (z + 15, zb + 15): prof(b, [(t - 2.2, s), (t - 2.2, s + .8)], LAMPA)


def cokol(b, detal=2):
    """Spód ściany od dna kanału: skarpowe przypory, nisze techniczne z rurami i światłem."""
    z0, z1, g = W.dno + 2, K[0].z - W.plyta, 1188.0; tl = 1236.0
    b.sciana_z_lukami(*ZAKRES, z0, z1, g, tl, [(c, 66, -2470, 66) for c in osie()], COKOL, KAMIEN_C, n=14 if detal > 1 else 8)
    prof(b, [(tl, z0), (tl, z1)], GRAFIT)
    for c in osie():
        b.archiwolta(c, 66, -2470, 66, g, KAMIEN, 9, 5, 14 if detal > 1 else 8, dol=z0); b.archiwolta(c, 63, -2470, 63, g + 8, LAMPA, 1.6, 1.0, 14 if detal > 1 else 8, dol=-2560)
        b.pudlo(c - 40, c + 40, tl - 16, tl, z0, -2560, GRAFIT, 'z- g+'); b.pudlo(c - 34, c + 34, tl - 16.4, tl - 16, -2612, -2576, CIEPLE, 'z- g+ x- x+')
        if detal > 1:
            for d in (-20, 0, 20): b.toczenie((c + d, tl - 24, -2560), [(6.5, 0), (6.5, 62), (3, 70)], [MOSIADZ_C, STAL], 10)
    for x in filary():
        a, c = przytnij(x, 34), przytnij(x, 26); st = styki(x); o = [(-1, 1132, 1168), (1, 1132, 1168)]
        P = np.array([[(a[0], 1130, z0), (a[1], 1130, z0), (a[1], g, z0), (a[0], g, z0)], [(a[0], 1130, -2560), (a[1], 1130, -2560), (a[1], g, -2560), (a[0], g, -2560)], [(c[0], 1166, -2330), (c[1], 1166, -2330), (c[1], g, -2330), (c[0], g, -2330)], [(c[0], 1166, z1), (c[1], 1166, z1), (c[1], g, z1), (c[0], g, z1)]], float)
        b.siec(P.transpose(1, 0, 2), np.array([KAMIEN_C, KAMIEN, KAMIEN])[None].repeat(4, 0), zwin_u=True)
        b.pudlo(*przytnij(x, 36), 1127, g, -2566, -2554, KAMIEN_J, 'g+ ' + st); b.pudlo(*przytnij(x, 5), 1129, 1131, -2690, -2580, LAMPA, 'z- g+ ' + st)
    for zz, r, m in ((-2352, 9, MOSIADZ), (-2378, 7, STAL), (-2320, 6, MOSIADZ_C)): b.rura(np.column_stack([np.linspace(*ZAKRES, DZIEL[0] + 1), np.full(DZIEL[0] + 1, g - 11.0), np.full(DZIEL[0] + 1, float(zz))]), r, m, 8)
    prof(b, [(g - 14, -2390), (g - 14, -2388)], CYJAN)


def gzyms(b, odmiana='ekran', detal=2):
    """Zwieńczenie ściany: pas ekranu 148 m w mosiężnej ramie albo loggia z kawiarniami, fryz z konsolami, gzyms i balustrada korony."""
    q = W.gzyms; g = q.lico; e0, e1 = q.ekran0, q.ekran1; zk = q.z1
    prof(b, [(g + 60, q.z0), (g - 2, q.z0), (g - 6, q.z0 + 5), (g - 6, q.z0 + 16), (g, q.z0 + 20), (g, e0)], [KAMIEN_C, KAMIEN_J, KAMIEN_J, KAMIEN_J, KAMIEN])
    prof(b, [(g - 6.2, q.z0 + 8), (g - 6.2, q.z0 + 11)], LAMPA)
    prof(b, [(g, e1), (g, e1 + 8), (g - 3, e1 + 10), (g - 3, e1 + 14), (g, e1 + 16), (g, zk - 46)], [KAMIEN, KAMIEN_J, KAMIEN_J, KAMIEN_J, GRANAT])
    prof(b, [(g, zk - 46), (g - 8, zk - 42), (g - 8, zk - 34), (g - 18, zk - 28), (g - 18, zk - 20), (g - 24, zk - 14), (g - 24, zk + 1.4)], [KAMIEN_J] * 6)
    prof(b, [(g - 24, zk + 1.4), (g - 23, zk + 1.7), (g - 22, zk + 1.4), (g - 22, zk)], [MOSIADZ, MOSIADZ, KAMIEN_J])
    prof(b, [(g - 8.2, zk - 40), (g - 8.2, zk - 37)], LAMPA)
    x = wpolu(-P2 + (np.arange(32) + .5) * L / 32)
    if detal: konsole(b, x, g, zk - 46, 34, 9)
    x = wpolu(-P2 + np.arange(1, 32) * L / 32)
    if detal > 1:
        for u in x: gwiazda(b, u, g - .3, (e1 + 16 + zk - 46) / 2, 9.0)
    if odmiana == 'ekran':
        r = 3.2; prof(b, [(g, e0), (g + r, e0 + 3), ], MOSIADZ); prof(b, [(g + r, e0 + 3), (g + r, e1 - 3)], TABLICA); prof(b, [(g + r, e1 - 3), (g, e1)], MOSIADZ)
    else: loggia(b, g, e0, e1, detal)


def konsole(b, x, g, z, wys, szer):
    """Rząd wsporników pod gzymsem (esownice z trzech pudeł)."""
    x = np.asarray(x, float)
    for d, a, h in ((16, 0, 10), (11, -10, 10), (6, -22, 12)): b.skrzynie(np.column_stack([x, 0 * x + g - d / 2, 0 * x + z + a]), (szer, d, h), KAMIEN_J, 'z+ g+')


def loggia(b, g, e0, e1, detal=2):
    """Szesnaście łuków kawiarni i poczekalni z tarasem zamiast ekranu."""
    n = 16; a = L / n; xs = wpolu(-P2 + (np.arange(n) + .5) * a); w = a * .38; zl = e0 + 88; t = g + 46
    b.sciana_z_lukami(*ZAKRES, e0, e1, g, g + 9, [(x, w, zl, w) for x in xs], KAMIEN, KAMIEN_J, n=10 if detal > 1 else 6)
    prof(b, [(t, e0 + 2), (t, e0 + 26)], CIEPLE); prof(b, [(t, e0 + 26), (t, e1)], KAMIEN_C)
    prof(b, [(g + 9, e0 + 2), (t, e0 + 2)], POSADZKA); prof(b, [(t, e1), (g + 9, e1)], KAMIEN_C); prof(b, [(t - .2, e0 + 58), (t - .2, e0 + 61)], LAMPA)
    prof(b, [(g, e0), (g - 7, e0 + 1), (g - 7, e0 + 3.6), (g - 6.4, e0 + 3.6), (g - 6.4, e0 + 2), (g + 9, e0 + 2)], [KAMIEN_J, KAMIEN_J, MOSIADZ, KAMIEN_J, POSADZKA])
    for x in xs:
        if detal: b.archiwolta(x, w, zl, w, g, KAMIEN_J, 3.4, 2.4, 10 if detal > 1 else 6, dol=e0 + 2)
        if detal > 1: b.witraz(x, w, zl, w, e0 + 34, g + 6, GALERIA, MOSIADZ_C, piony=3, poziomy=(), gr=.9, gl=1.4, wachlarz=5, pierscienie=(.6,), n=10)
    x = wpolu(-P2 + np.arange(1, n) * a)
    if detal > 1: b.skrzynie(np.column_stack([x, 0 * x + g - 1.2, 0 * x + e0 + 30]), (1.6, 2.4, 52), LAMPA, 'z- z+ g+')


def dno(b, x0=None, x1=None, detal=2):
    """Płyta dna kanału od osi do ściany: te same płyty, pasy i znaki co `PasDna` ringu (`r01-orbita.py`), więc droga biegnie przez dworzec bez zmiany."""
    x0, x1 = -P2 if x0 is None else x0, P2 if x1 is None else x1; q = lambda a, c, g0, g1, zz, m: b.kw([[(a, g0, zz), (c, g0, zz), (c, g1, zz), (a, g1, zz)]], m); n = max(1, round((x1 - x0) / L)); w = (x1 - x0) / n; q(x0, x1, 0, 1186, -2631, DNO_T)
    for i in range(n):
        X = lambda v: x0 + (i + .5) * w - v * w / L                                 # model ringu ma x w drugą stronę
        for a, c, jasna in ((-469, -4, 0), (4, 469, 1)):
            for g0, g1 in ((11, 373), (422, 634), (676.5, 1107.5)): q(*sorted((X(a), X(c))), g0, g1, -2619, DNO_J if jasna and g0 > 600 else DNO)
            for g0, g1 in ((388.5, 397.5), (647.5, 656.5), (1112.5, 1121.5)) if detal else (): q(*sorted((X(a - 1.5), X(c + 1.5))), g0, g1, -2625, DNO_J)
        if detal:
            for k in range(7): q(*sorted((X(-384.5 + 43 * k), X(-360.5 + 43 * k))), 378, 408, -2621, DNO_Z)
            q(*sorted((X(-325.5), X(-147.5))), 653.5, 664.5, -2618, LAMPA); q(*sorted((X(-129), X(-116))), 653.5, 664.5, -2618, LAMPA)
            for a in (-99, -69): q(*sorted((X(a), X(a + 13))), 653.5, 664.5, -2618, MOSIADZ)
            q(*sorted((X(-428.5), X(-220.5))), 520.5, 535.5, -2615, DNO_T); q(*sorted((X(44.5), X(252.5))), 184.5, 199.5, -2615, DNO_T)
        for k in range(8 if detal else 0): u = x0 + (i + (k + .5) / 8) * w; q(u - w * .035, u + w * .035, 1140, 1146, -2618, CYJAN)


def sciana(odmiana='ekran', detal=2):
    b = Bufor(); cokol(b, detal); dno(b, detal=detal)
    for i in range(3): poklad(b, i, detal=detal > 1); arkada(b, i, detal); wnetrze(b, i, detal)
    gzyms(b, odmiana, detal); return b


def meble(ziarno=1):
    """Wyposażenie peronów: kandelabry, ławki, drzewa, kioski, schody na galerię, zegary."""
    b = Bufor(); r = np.random.default_rng(ziarno)
    for i in range(3):
        k = K[i]; h = k.z + PER; m = k.lico + 50; g = k.slupy
        b.wstaw(latarnia(13, 4), [(-P2 + (j + .5) * AR / 6, m, h) for j in range(24)])
        b.wstaw(lawka(9), [(-P2 + (j + .5) * AR / 6 + d, m + 6, h) for j in range(24) for d in (-13, 13)])
        for j in range(16): b.wstaw(donica(2.6, 7.5, j % 3), [(-P2 + (j + .5) * AR / 4 + 9, m - 8, h)])
        for j, c in enumerate(OSIE):
            b.wstaw(kiosk(16, 6), [(c + (30 if j % 2 else -30), g + 9, h)]); s = 1 if (i + j) % 2 else -1
            schody_ruchome(b, c - s * 52, c + s * 43, g - 18, h, k.z + BALKON + .5); b.pudlo(min(c + s * 43, c + s * 54), max(c + s * 43, c + s * 54), g - 24, g - 11, k.z + BALKON - .6, k.z + BALKON + .5, KAMIEN_J)
        b.wstaw(zegar_peronowy(2.4, 10), [(-AR, m, h), (AR, m, h)])
    return b


if __name__ == '__main__':
    for o in ('ekran', 'loggia'):
        for d in (2, 1, 0): print(o, d, sciana(o, d).trojkaty())
    print('meble', meble().trojkaty())
