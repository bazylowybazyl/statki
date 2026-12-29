# -*- coding: utf-8 -*-
"""ROZRYWKA MIASTA: części wspólne budowli: plac z murkiem, lampy, tafle szkła i ekrany po łuku, trybuny, boisko, lądowisko.

Budowla (klasa `Budowla`) trzyma siatki części na dwóch poziomach szczegółu. Część stała to 'glowny'; część `ruch_*` ma ruch,
część `im_*` jest widoczna tylko przy wydarzeniach z maski (patrz `WYDARZENIA`).
"""
import math
import numpy as np
from liscie import Zielen
from siatka import A, PI, Siatka, jedn, katy_rowne, krzywa, na_owalu, obrot, odsun, owal, z_wys, zaokr

# Wygląd stadionu: numery 0–3 to pole `wydarzenie` imprez (`src/game/cityBuilder/rozrywkaLiczby.js`), 4 i 5 — zapas; numer = bit maski części.
WYDARZENIA = ('pusty', 'mecz', 'koncert', 'gala', 'tor', 'festyn')
BIT = {n: 1 << i for i, n in enumerate(WYDARZENIA)}
Z0 = 0.12            # wierzch placu


BIEZACA = []             # budowla, której zieleń zbierają `donica` i `kula_zieleni`


class Budowla:
    def __init__(b, nr, nazwa, opis, dzialka, limit, budzet):
        b.nr, b.nazwa, b.opis, b.dzialka, b.limit, b.budzet = nr, nazwa, opis, dzialka, limit, budzet
        b.siatki = {-1: {}, 0: {}, 1: {}}; b.dane = {}; b.punkty = []; b.dodatki = {}; b.swiatla = []; b.zielen = {-1: Zielen(0), 0: Zielen(0), 1: Zielen(1)}; b.lampy = []; BIEZACA[:] = [b]

    def cz(b, lod, nazwa='glowny'):
        """Siatka części na poziomie lod (−1 — z kilku metrów, 0 — z bliska, 1 — z daleka)."""
        return b.siatki[lod].setdefault(nazwa, Siatka(nazwa))

    def ruch(b, nazwa, typ, srodek, os, opis, zakres=0.0, okres=0.0, postoj=0.0, rodzic=None, cien=True, maska=None):
        b.dane[nazwa] = dict(ruch=dict(typ=typ, os=[float(x) for x in os], okres=okres, zakres=zakres, postoj=postoj, cien=cien), srodek=[float(x) for x in srodek], rodzic=rodzic, opis=opis, maska=maska)

    def impreza(b, nazwa, sceny, opis=''):
        """Część widoczna tylko przy podanych wydarzeniach (nazwy z WYDARZENIA)."""
        b.dane[nazwa] = dict(ruch=None, srodek=[0, 0, 0], rodzic=None, opis=opis, maska=sum(BIT[s] for s in ([sceny] if isinstance(sceny, str) else sceny)))

    def lampa(b, x, y, z, moc=1.0, r2=1.0):
        """Lampa wnętrza: oświetla ściany zbudowane przy `S.wn = True`. Moc jest względna, eksport dobiera całość."""
        b.lampy.append([round(float(v), 3) for v in (x, y, z, moc, r2)])

    def punkt(b, nazwa, poz, os=(0, 0, 1), **wl):
        b.punkty.append(dict(nazwa=nazwa, pozycja=[round(float(x), 3) for x in poz], os_z=[round(float(x), 3) for x in jedn(A(*os))], wlasciwosci=wl))


def zam(P):
    return np.concatenate([P, P[:1]])


# ------------------------------------------------------------------------------------------------ plac

def plac(S, dl, gl, lod, murek=1.2, otwory=(), slupki=15.0, pod=None, oczko=13.0):
    """Płyta działki z murkiem po bokach i z tyłu. otwory: przedziały x frontu bez murka; bez otworów front jest otwarty. Płyta jest
    kratą co `oczko` m, bo światło otoczenia siedzi w wierzchołkach; pod(x, y) — pole pod budowlą, którego nie widać (bez płyty)."""
    hx, hy = dl / 2 - .15, gl / 2 - .15; DZIALKA[:] = hx - .05, hy - .05; S.grupa(); nx, ny = (1, 1) if lod else (max(1, round(dl / oczko)), max(1, round(gl / oczko))); X, Y = np.linspace(-hx, hx, nx + 1), np.linspace(-hy, hy, ny + 1)
    for i in range(nx):
        for j in range(ny):
            Q = [(X[i], Y[j]), (X[i + 1], Y[j]), (X[i + 1], Y[j + 1]), (X[i], Y[j + 1])]
            if pod is None or lod or not all(pod(*q) for q in Q): S.lico([(*q, Z0) for q in Q], 'nawierzchnia', kier=(0, 0, 1))
    for a, b, k in (((-hx, -hy), (hx, -hy), (0, -1, 0)), ((hx, -hy), (hx, hy), (1, 0, 0)), ((hx, hy), (-hx, hy), (0, 1, 0)), ((-hx, hy), (-hx, -hy), (-1, 0, 0))): S.lico([(*a, 0), (*b, 0), (*b, Z0), (*a, Z0)], 'beton', kier=k)
    if not murek: return
    g = .7; odc = []
    kon = [-hx] + [v for a, b in otwory for v in (a, b)] + [hx]
    front = [(kon[i], kon[i + 1]) for i in range(0, len(kon), 2)] if otwory else []
    for x0, x1 in front: odc.append((A(x0, -hy + g / 2), A(x1, -hy + g / 2)))
    odc += [(A(hx - g / 2, -hy), A(hx - g / 2, hy)), (A(hx, hy - g / 2), A(-hx, hy - g / 2)), (A(-hx + g / 2, hy), A(-hx + g / 2, -hy))]
    for a, b in odc:
        S.belka((*a, Z0 + murek / 2 - .02), (*b, Z0 + murek / 2 - .02), g, murek, 'okladzina-3', kap=True, gora='okladzina')
        if lod: continue
        L = np.linalg.norm(b - a); n = max(1, int(round(L / slupki)))
        for i in range(n + 1): p = a + (b - a) * i / n; t = jedn(b - a); p = p + t * (.5 if i == 0 else -.5 if i == n else 0); S.skrzynka(p[0] - .5, p[0] + .5, p[1] - .5, p[1] + .5, Z0, Z0 + murek + .3, 'okladzina'); S.skrzynka(p[0] - .28, p[0] + .28, p[1] - .28, p[1] + .28, Z0 + murek + .3, Z0 + murek + .5, 'lampa-cicha')


def lampa(B, S, x, y, lod, h=6.0, kat=0.0, wys=1.6, plama=7.0, z=Z0):
    """Latarnia: smukły słup, ramię w stronę `kat`, oprawa od spodu, krąg światła na placu."""
    c, s = math.cos(math.radians(kat)), math.sin(math.radians(kat)); S.rura([(x, y, z), (x, y, z + h)], (.13, .08), 'rama', 3 if lod else 5)
    e = (x + c * wys, y + s * wys, z + h + .1); S.belka((x - c * .2, y - s * .2, z + h + .05), e, .34, .14, 'okladzina'); [S.lico([(x + c * a - s * b, y + s * a + c * b, z + h + zz) for b, zz in ((-.17, .0), (.17, .0), (.17, .15), (-.17, .15))], 'okladzina', kier=(c * k_, s * k_, 0)) for a, k_ in ((-.2, -1), (wys, 1))] if not lod else None; S.lico([(x + c * a - s * b, y + s * a + c * b, z + h - .03) for a, b in ((.3, -.13), (wys, -.13), (wys, .13), (.3, .13))], 'lampa', kier=(0, 0, -1))
    if plama: krag_swiatla(S, x + c * wys * .6, y + s * wys * .6, plama * (.8 if lod else 1), z)
    B.swiatla.append((x + c * wys * .7, y + s * wys * .7, z + h - .3, 1.0))


DZIALKA = [1e9, 1e9]   # pół boku działki: plamy światła nie wychodzą poza nią (ustawia `plac`)


def krag_swiatla(S, x, y, r, z=Z0):
    """Kwadrat plamy światła tuż nad nawierzchnią, przycięty do działki; UV = położenie w pełnym kwadracie (gaśnie ku brzegowi w materiale)."""
    hx, hy = DZIALKA; x0, x1, y0, y1 = max(x - r, -hx), min(x + r, hx), max(y - r, -hy), min(y + r, hy); f = lambda a, b: ((a - x + r) / (2 * r), (b - y + r) / (2 * r)); Q = ((x0, y0), (x1, y0), (x1, y1), (x0, y1))
    if x1 > x0 and y1 > y0: S.grupa(); S.lico([(*q, z + .012) for q in Q], 'plama', kier=(0, 0, 1), uv=[f(*q) for q in Q])


def totem(B, S, x, y, h, kat, lod, mat='linia-turkus'):
    """Pylon świetlny: biała płetwa z linią światła."""
    with S.wstaw((x, y, Z0), kat):
        P = [(-.55, 0), (.55, 0), (.55, h * .8), (.1, h), (-.55, h * .92)]; F = lambda yy: [(a, yy, b) for a, b in P]
        S.grupa(); S.lico(F(-.2), 'okladzina', kier=(0, -1, 0)); S.lico(F(.2), 'okladzina', kier=(0, 1, 0)); S.plat([F(-.2), F(.2)], 'okladzina', od=(0, 0, h / 2), zj=True, gl=False)
        for yy, k in ((-.24, -1), (.24, 1)): S.lico([(-.1, yy, .8), (.1, yy, .8), (.1, yy, h * .86), (-.1, yy, h * .86)], mat, kier=(0, k, 0))


# ------------------------------------------------------------------------------------------------ trybuny i boisko

def barek(S, x, y, z, a, b, lod, stolki='turkus', dach='okladzina', wyk=2.4):
    """Otwarty bar pod daszkiem: lada dookoła, w środku trzon z oświetlonymi półkami, stołki na zewnątrz."""
    n = 8 if lod else 20; sr = (x, y, z + 1); L = owal(a, b, n, wyk, x, y); D = owal(a + 1.0, b + 1.0, n, wyk, x, y)
    S.plat([z_wys(L, z), z_wys(L, z + 1.08)], 'okladzina', od=sr, zj=True); S.plat([z_wys(D, z + 2.75), z_wys(odsun(D, .06), z + 2.95), z_wys(odsun(D, -.12), z + 3.1)], dach, od=(x, y, z + 2.9), zj=True); S.lico(z_wys(odsun(D, -.12), z + 3.1), dach, kier=(0, 0, 1))
    T = owal(a * .40, b * .40, 6 if lod else 12, wyk, x, y); S.plat([z_wys(T, z), z_wys(T, z + 2.75)], 'drewno-sw', od=sr, zj=True)
    if lod: S.lico(z_wys(L, z + 1.08), 'drewno', kier=(0, 0, 1)); return
    S.plat([z_wys(odsun(L, .10), z + 1.08), z_wys(odsun(L, .10), z + 1.16)], 'drewno', od=sr, zj=True, gl=False); S.plat([z_wys(odsun(L, .10), z + 1.16), z_wys(odsun(L, -.48), z + 1.16)], 'drewno', kier=(0, 0, 1), zj=True, gl=False); S.plat([z_wys(odsun(L, -.48), z + 1.16), z_wys(odsun(L, -.48), z)], 'wnetrze-cieple-3', do=sr, zj=True); S.lico(z_wys(odsun(L, -.48), z + .03), 'drewno-sw', kier=(0, 0, 1))
    for h in (1.25, 1.75, 2.25): S.plat([z_wys(odsun(T, .16), z + h), z_wys(odsun(T, .16), z + h + .07)], 'linia-ciepla' if h > 2 else 'mosiadz', od=sr, zj=True, gl=False)
    S.lico(z_wys(D, z + 2.75), 'wnetrze-cieple', kier=(0, 0, -1))
    for q in range(0, n, 5): S.belka((*odsun(L, -.2)[q], z + 1.1), (*odsun(L, -.2)[q], z + 2.76), .09, .09, 'mosiadz')
    Q = odsun(L, .55)
    for q in range(1, n, 2): S.obrotowa(*Q[q], [(.05, z, 'mosiadz'), (.05, z + .72, 'mosiadz'), (.21, z + .74, stolki), (.21, z + .84, stolki), (0, z + .84)], 6, gl=False)


def _os_donicy(P):
    """Punkty wzdłuż środka donicy i jej szerokość: zaokrąglony prostokąt albo wstęga (dwa brzegi, drugi od końca)."""
    P = np.asarray(P, float); Q = np.roll(P, -1, 0); pole = abs(np.sum(P[:, 0] * Q[:, 1] - P[:, 1] * Q[:, 0])) / 2; k = Q - P; zakret = k[:, 0] * np.roll(k, -1, 0)[:, 1] - k[:, 1] * np.roll(k, -1, 0)[:, 0]
    if (zakret > -1e-3).all() or (zakret < 1e-3).all():
        c = (P.max(0) + P.min(0)) / 2; _, _, V = np.linalg.svd(P - P.mean(0)); u = V[0]; L = np.ptp((P - c) @ u); w = np.ptp((P - c) @ V[1]); return np.array([c - u * max(L / 2 - w * .45, 0), c + u * max(L / 2 - w * .45, 0)]), w
    n = len(P) // 2; M = (P[:n] + P[::-1][:n]) / 2; L = np.linalg.norm(np.diff(M, axis=0), axis=1).sum(); return M, pole / max(L, .1)


def donica(S, P, lod, h=.45, zy=.75, m='zywoplot', skrzynia='okladzina-2', z=Z0):
    """Niska donica po obrysie P z krzewami parkowymi (liście, kwiaty co kilka); z daleka zielona bryła."""
    P = np.asarray(P, float); c = (*P.mean(0), z)
    if lod: S.plat([z_wys(P, z), z_wys(P, z + h + zy)], 'lisc-1', od=c, zj=True, gl=False); S.lico(z_wys(P, z + h + zy), 'lisc-2', kier=(0, 0, 1)); return
    W = odsun(P, -.14); S.plat([z_wys(P, z), z_wys(P, z + h), z_wys(W, z + h)], skrzynia, od=c, zj=True, gl=False); S.lico(z_wys(W, z + h - .05), 'lisc-1', kier=(0, 0, 1)); M, w = _os_donicy(P); d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(M, axis=0), axis=1))]; krok = max(1.15, w * 1.22); ile = max(1, int(round(d[-1] / krok)) + 1); g = np.random.default_rng(int(abs(c[0] * 7 + c[1] * 13)) + 5); Z = BIEZACA[0].zielen[0]
    for i, t in enumerate(np.linspace(0, d[-1], ile)):
        x, y = np.interp(t, d, M[:, 0]), np.interp(t, d, M[:, 1]); r = 'niski' if w < 1.7 else ('tawula', 'hortensja', 'rozanecznik')[i % 3]; Z.krzew(x, y, z + h - .12, r, float(w * (.72 if r == 'niski' else .42) * g.uniform(.92, 1.12)), float(g.uniform(0, 6.28)), .35 if r == 'niski' else .25)


def rabata(S, P, lod, krzewy=8, drzewa=(), rodzaje=('hortensja', 'tawula', 'rozanecznik'), z=Z0, wys=6.0):
    """Trawnik w kamiennym obrzeżu z kwitnącymi krzewami przy brzegu i drzewami w podanych punktach."""
    P = np.asarray(P, float); c = P.mean(0); W = odsun(P, -.35); S.plat([z_wys(P, z), z_wys(P, z + .28), z_wys(W, z + .28)], 'okladzina-2', od=(*c, z), zj=True, gl=False); S.lico(z_wys(W, z + .24), 'murawa-1', kier=(0, 0, 1)); Z = BIEZACA[0].zielen[1 if lod else 0]; K = odsun(P, -2.0); d = np.r_[0, np.cumsum(np.linalg.norm(np.roll(K, -1, 0) - K, axis=1))]; K = np.vstack([K, K[:1]]); g = np.random.default_rng(int(abs(c[0] * 5 + c[1] * 11)) + 3)
    for i in range(krzewy): t = (i + .5) / krzewy * d[-1]; Z.krzew(float(np.interp(t, d, K[:, 0])), float(np.interp(t, d, K[:, 1])), z + .2, rodzaje[i % len(rodzaje)], float(g.uniform(.72, .98)), float(g.uniform(0, 6.28)), .3)
    for i, (x, y) in enumerate(drzewa): Z.drzewko(x, y, z + .2, float(wys * g.uniform(.9, 1.12)), ('kuliste', 'smukle')[i % 2], ziarno=int(abs(x * 3 + y * 5)) % 40, gestosc=.9)


def kula_zieleni(S, x, y, lod, r=.85, h=1.0, m='zywoplot-2', z=Z0):
    """Drzewko z liśćmi w okrągłej donicy."""
    wys = h + 2 * r + .5; k = float(wys) / 3.2
    if lod: S.obrotowa(x, y, [(.5 * k, z, 'okladzina-2'), (.6 * k, z + .5, 'okladzina-2')], 5); BIEZACA[0].zielen[1].drzewko(x, y, z + .4, wys, 'kuliste', ziarno=int(abs(x * 3 + y * 5)) % 40); return
    S.obrotowa(x, y, [(.62 * k, z, 'okladzina-2'), (.72 * k, z + .52, 'okladzina-2'), (.60 * k, z + .52, 'lisc-1'), (0, z + .46)], 10); BIEZACA[0].zielen[0].drzewko(x, y, z + .42, wys, ('kuliste', 'smukle', 'kuliste')[int(abs(x + y * 2)) % 3], ziarno=int(abs(x * 3 + y * 5)) % 40, gestosc=.75)


GLOWA, GLOWA_PLYTY = 1.5, 1.75      # pole widowni leży tyle nad stopniami i nad płytą (nad głowami); te same liczby ma `stadionTn.js`
SEKTOR = 24           # miejsc w sektorze razem ze schodami (materiał rysuje schody na dwóch pierwszych)


def trybuna(S, P, z0, rzedy, gleb, wznios, cy, mat='trybuna', nr0=0.0):
    """Pas trybun wzdłuż obrysu wewnętrznego P (zamknięty, przeciwnie do zegara). UV: u — numer miejsca, v — numer rzędu."""
    I, O = zam(P), zam(odsun(P, rzedy * gleb)); M = (I + O) / 2; L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(M, axis=0), axis=1))] / .5; ile = round(L[-1] / SEKTOR) * SEKTOR; L = L / L[-1] * ile; m = len(I)
    U = np.stack([np.stack([L, np.zeros(m) + nr0], 1), np.stack([L, np.full(m, float(rzedy)) + nr0], 1)]); S.plat([z_wys(I, z0 + GLOWA), z_wys(O, z0 + GLOWA + rzedy * wznios)], mat, do=(0, cy, z0 + 90), uv=U); return I, O, ile


def boisko(S, dl, sz, cy, obrys, lod, pasy=12, sw='', z=.16, dz=.03):
    """Murawa z pasami koszenia i liniami. sw='-sw': wersja oświetlona (świeci nocą światłem masztów)."""
    S.grupa(); S.lico(z_wys(obrys, z), 'murawa-2' + sw, kier=(0, 0, 1)); w = .22 if not lod else .4; X, Y = dl / 2, sz / 2; l = 'linia' + sw
    for i in range(1, pasy, 2): x0, x1 = -X + dl * i / pasy, -X + dl * (i + 1) / pasy; S.lico([(x0, cy - Y, z + dz), (x1, cy - Y, z + dz), (x1, cy + Y, z + dz), (x0, cy + Y, z + dz)], 'murawa-1' + sw, kier=(0, 0, 1))
    zl = z + 2 * dz
    def pr(x0, x1, y0, y1): S.lico([(x0, cy + y0, zl), (x1, cy + y0, zl), (x1, cy + y1, zl), (x0, cy + y1, zl)], l, kier=(0, 0, 1))
    pr(-X, X, -Y, -Y + w); pr(-X, X, Y - w, Y); pr(-X, -X + w, -Y + w, Y - w); pr(X - w, X, -Y + w, Y - w); pr(-w / 2, w / 2, -Y + w, Y - w)
    for s in (1, -1):
        for d, q in ((16.5, 20.15),) if lod else ((16.5, 20.15), (5.5, 9.15)): a, b = sorted((s * (X - w), s * (X - d))); pr(a, b, -q, -q + w); pr(a, b, q - w, q); k = s * (X - d); pr(min(k, k + s * w), max(k, k + s * w), -q + w, q - w)
        if not lod:
            c = s * (X - 11); f = math.acos(5.5 / 9.15); t = np.linspace(-f, f, 9); a = np.stack([c - s * 9.15 * np.cos(t), cy + 9.15 * np.sin(t)], 1); b = np.stack([c - s * (9.15 - w) * np.cos(t), cy + (9.15 - w) * np.sin(t)], 1); S.plat([z_wys(a, zl), z_wys(b, zl)], l, kier=(0, 0, 1), gl=False)
            S.lico(z_wys(owal(.3, .3, 6, 2, c, cy), zl), l, kier=(0, 0, 1))
    n = 20 if lod else 36; S.plat([z_wys(owal(9.15 - w, 9.15 - w, n, 2, 0, cy), zl), z_wys(owal(9.15, 9.15, n, 2, 0, cy), zl)], l, kier=(0, 0, 1), gl=False, zj=True)


def bramka(S, x, cy, s, h=2.44, w=7.32, gl=2.0, z=.2, m='okladzina'):
    """Bramka: biała rama i skośna siatka jako tafla; s — strona boiska (−1 lewa, 1 prawa)."""
    a, b = (x, cy - w / 2, z), (x, cy + w / 2, z); r = .09
    for q in (a, b): S.belka(q, (q[0], q[1], z + h), r * 2, r * 2, m); S.belka((q[0] + s * gl, q[1], z), (q[0] + s * gl * .45, q[1], z + h), r, r, m)
    S.belka((x, cy - w / 2, z + h), (x, cy + w / 2, z + h), r * 2, r * 2, m)


# ------------------------------------------------------------------------------------------------ ekrany, lądowisko, ludzie

def ekran_luk(S, P, z0, z1, kier, mat='ekran', rama=True, grub=.8, dzialy=1):
    """Ekran po łamanej 2D (lico od strony `kier`); jedna tafla 0..1 rozpięta na całej długości, z ramą i tyłem."""
    P = np.asarray(P, float); L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]; L = L / L[-1]; n = jedn(A(*kier)[:2])
    U = np.stack([np.stack([L, 0 * L], 1), np.stack([L, 0 * L + 1], 1)]); S.plat([z_wys(P, z0), z_wys(P, z1)], mat, kier=(*n, 0), uv=U)      # gładko: ekran jest jedną wyspą (konwerter liczy z niej wymiary)
    if not rama: return
    T = P - n * grub; g = .28; Pz = P + n * .06
    S.plat([z_wys(T, z0 - g), z_wys(T, z1 + g)], 'rama', kier=(*-n, 0)); S.plat([z_wys(T, z1 + g), z_wys(Pz, z1 + g), z_wys(Pz, z1)], 'rama', kier=(*n * .3, 1), gl=False); S.plat([z_wys(T, z0 - g), z_wys(Pz, z0 - g), z_wys(Pz, z0)], 'rama', kier=(*n * .3, -1), gl=False)
    for k, q in ((0, 1), (-1, -2)): t = jedn(P[k] - P[q]); S.lico([(*T[k], z0 - g), (*Pz[k], z0 - g), (*Pz[k], z1 + g), (*T[k], z1 + g)], 'rama', kier=(*t, 0))


def ladowisko(S, x, y, z, r, lod, mat='okladzina', linia='linia-turkus', obie=False):
    n = 14 if lod else 28; S.obrotowa(x, y, [(r * .45, z - 1.6, mat), (r, z - .5, mat), (r, z, mat), (r * .96, z, 'rama'), (0, z)], n)
    for a, b in ((r * .82, r * .89),) if lod and not obie else ((r * .82, r * .89), (r * .40, r * .46)): S.plat([z_wys(owal(a, a, n, 2, x, y), z + .06), z_wys(owal(b, b, n, 2, x, y), z + .06)], linia, kier=(0, 0, 1), zj=True, gl=False)


def czlowiek(S, x, y, z, kolor='turkus-sw', h=1.8, kat=0.0, skora='skora-sw', nogi='biel-sw'):
    """Sylwetka z ośmiu ścian: tułów i głowa (zawodnicy, wykonawcy)."""
    with S.wstaw((x, y, z), kat): S.obrotowa(0, 0, [(.13, 0, nogi), (.17, h * .45, kolor), (.23, h * .78, kolor), (.07, h * .84, skora), (.12, h * .92, skora), (0, h)], 5)
