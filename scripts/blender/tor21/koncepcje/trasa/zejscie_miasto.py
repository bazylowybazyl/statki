# ZEJŚCIE Z MIASTA A — przedmieście widziane z góry. Miasto Grzbietu wspina się ku miastu A kaskadą tarasów: pod nim rośnie cokół
# (30 pięter na kondygnację), więc zagęszcza się w górę, a nie na szerokość. Na tarasach stoją odmiany Grzbietu i las pod szklanym liściem.
# Dno (kręgosłup, aleja, zielona aleja, kładka) jest tym samym przekrojem co na przęsłach 192–238.
import szyny
import o_grzbiet_podstawa as P
import o_grzbiet_miasto as M
import o_grzbiet_przystan as Port
from o_grzbiet_narz import *
import zejscie_plan as Z                             # po gwieździe: narzędzia Grzbietu mają pod `Z` moduł zieleni
from zejscie_plan import POKLAD, KOND

Y_L, Y_T = 2182.0, 2870.0                            # lico cokołu od toru i ściana od kosmosu
EKRAN_Z = (-132.0, -20.0)                            # pas ekranu pod krawędzią tarasu, względem ulicy
tafla_ekranu = w.nowy_kolor('Zejście • ekran zgaszony', (.006, .008, .011))
trawa_j = w.nowy_kolor('Zejście • łąka', (.135, .225, .060))
sciana_c = w.nowy_kolor('Zejście • ściana w cieniu', (.40, .395, .365))


# ── Dno ──
def dno(wregi, tani, opis):
    """Kręgosłup Grzbietu, aleja pod szkłem, zielona aleja i kładka: przekrój na styku ten sam co w o_grzbiet, więc nosi jego nazwę otoczenia."""
    P.kregoslup(); P.aleja(np.random.default_rng(210)); wregi(); (zielona_tania if tani else P.zielona_aleja)(np.random.default_rng(211)); P.kladka(); return R.czesc(f'Zejście · dno pod {opis}', 'wyroznione', otoczenie='grzbiet')


def zielona_tania(rng):
    """Zielona aleja z tym samym przekrojem i rzadszą konstrukcją: tu schowana pod uniesioną klingą."""
    y, r, z = P.ZA_Y, P.ZA_R, P.ZA_Z; A = lambda m, n, s: arkusze(m, n, s, .06)
    ciag([(y - r - 8, z + 8), (y - r - 3, z + 13), (y - r + 1, z + 13), (y - r + 1, z), (y + r - 1, z), (y + r - 1, z + 13), (y + r + 3, z + 13), (y + r + 8, z + 8), (y + r + 5, z - 8), (y + r - 8, z - 34), (y + 14, z - 56), (y - 14, z - 56), (y - r + 8, z - 34), (y - r - 5, z - 8)],
         [porcelana, porcelana, perla, ziemia, perla, porcelana, porcelana, A(porcelana, 8, 51), A(satyna, 8, 52), A(tytan, 5, 53), tytan, A(tytan, 5, 54), A(satyna, 8, 55), A(porcelana, 8, 56)])
    pudla([(X0, X1, y + s * (r + 6.2) - .7, y + s * (r + 6.2) + .7, z - 6.4, z - 4.4) for s in (-1, 1)], polmrok, 'pt'); x = np.arange(-900, 930, 50.0); n = len(x)
    for s in (-1, 1): drzewa(x + rng.uniform(-12, 12, n), y + s * 18 + rng.uniform(-6, 6, n), z - 1, rng.uniform(14, 20, n), rng.uniform(20, 44, n), rng, 'gesta', None, .06)
    p = ostroluk(y, z + 12, r, 52, 8, 1.1); xs = X0 + 189.2 * (np.arange(10) + .5); zebra(p, xs, 7, 4.5, porcelana); szyby_luku(p, np.concatenate([[X0], xs, [X1]]), (y, z)); pudla([(X0, X1, y - 1.4, y + 1.4, z + 63, z + 66)], mosiadz, 'dpt'); pudla([(X0, X1, y - .8, y + .8, z + .4, z + 2)], listwa, 'dpt')
    for a, b in ((-452, 452), (494, 946), (-946, -494)):                      # cięgno pod łodzią, jak w `zielona_aleja`: na styku przęseł najniższy punkt
        q = np.linspace(a, b, 13 if b - a > 500 else 8); u = q / 452 if b - a > 500 else (946 - np.abs(q)) / 452; rura(np.stack([q, np.full(len(q), y), z - 60 - 58 * (1 - u ** 2)], 1), 2.6, mosiadz, 4)


# ── Cokół kaskady ──
# Ściana ma trzy rzędy form: co 420 m w pionie ogród na całą długość przęsła, co 236,5 m porcelanowe żebro w osi żeber kręgosłupa, a między
# nimi przęsła okien, wykusze i wiszące ogrody. Pod samym tarasem biegnie fryz: od toru pas haseł, od kosmosu galeria.
FRYZ, PIETRA, LOG = 146.0, 420.0, 96.0               # wysokość fryzu, odstęp ogrodów, wysokość ogrodu w ścianie
GLEB = {-1: 46.0, 1: 40.0}                           # głębokość ogrodu: od toru i od kosmosu
FIN = X0 + 118.25 + 236.5 * np.arange(8)


def podzial(k):
    """Bryły ściany od góry: [(dół, góra) przęsła okien, …] i [dół ogrodu, …]. Najniższa część dochodzi do ulicy Grzbietu."""
    t = POKLAD + k * KOND - FRYZ; ciala, ogrody = [], []
    while t - POKLAD > PIETRA - 60: ogrody.append(t - LOG); ciala.append((max(POKLAD + 24, t - PIETRA), t - LOG)); t -= PIETRA
    if t - POKLAD > 40: ciala.append((POKLAD + 24, t))
    return ciala, ogrody


def _profil(k, y, zn):
    """Goła ściana od ulicy do tarasu: (y, z, materiał do następnego punktu)."""
    o = lambda d: y + zn * d; ciala, ogrody = podzial(k); T = POKLAD + k * KOND; g = GLEB[zn]; p = [(o(0), POKLAD, sciana_c)]
    for z in reversed(ogrody): p += [(o(0), z - 9, porcelana), (o(13), z - 6, porcelana), (o(13), z + 3, perla), (o(9), z + 3, ziemia), (o(-g), z + 8, szyby), (o(-g), z + LOG - 12, cieple), (o(-g + 5), z + LOG - 12, popiel), (o(0), z + LOG - 5, porcelana), (o(6), z + LOG - 3, porcelana), (o(6), z + LOG + 3, perla), (o(0), z + LOG + 5, sciana_c)]
    if zn < 0: p += [(o(0), T + EKRAN_Z[0] - 14, porcelana), (o(8), T + EKRAN_Z[0] - 11, porcelana), (o(8), T + EKRAN_Z[0] - 3, mosiadz), (o(4), T + EKRAN_Z[0], grafit), (o(-1), T + EKRAN_Z[0], grafit), (o(-1), T + EKRAN_Z[1], cieple), (o(6), T + EKRAN_Z[1] + 1, porcelana), (o(10), T - 10, porcelana), (o(10), T, perla)]
    else: p += [(o(0), T - FRYZ, porcelana), (o(9), T - FRYZ + 5, porcelana), (o(9), T - FRYZ + 13, perla), (o(2), T - FRYZ + 15, szyby), (o(2), T - FRYZ + 57, perla), (o(8), T - FRYZ + 58, perla), (o(8), T - FRYZ + 62, perla), (o(2), T - FRYZ + 63, szyby), (o(2), T - FRYZ + 105, cieple), (o(5), T - FRYZ + 107, porcelana), (o(12), T - 26, porcelana), (o(12), T - 2, mosiadz), (o(8), T, perla)]
    return p


def _przeslo_okien(c, sz, z0, z1, y, zn, rodzaj, rng):
    """Jedno pole między żebrami: c — środek, sz — pół szerokości, z0…z1. a: okna w ramie, b: wykusz, c: wiszące ogrody, d: smukłe szyby."""
    q = lambda d0, d1: (min(y + zn * d0, y + zn * d1), max(y + zn * d0, y + zn * d1)); tyl = 'o' if zn > 0 else 'k'; n = int((z1 - z0 - 10) / 3.5); z0 = z1 - 6 - n * 3.5; z1 -= 6
    lico = lambda a, b, d, u, v, m: czw([[(a, y + zn * d, u), (b, y + zn * d, u), (b, y + zn * d, v), (a, y + zn * d, v)][::1 if zn < 0 else -1]], m)
    if rodzaj == 'a':                                                        # wstęgi: pięć pięter okien, trzy piętra porcelany, co trzecia wstęga z balkonem
        lico(c - sz + 8, c + sz - 8, .8, z0, z1, szyby); zs = np.arange(z1 - 31.5, z0 + 8, -31.5); pudla([(c - sz + 5, c + sz - 5, *q(-.5, 4.5 if i % 3 != 2 else 11), z - 5, z + 7) for i, z in enumerate(zs)], np.array([K(perla if i % 3 != 2 else porcelana, .92 + .12 * ((i * 7) % 5) / 5) for i in range(len(zs))]), tyl + 'pt')
        pudla([(c + e - 2.5, c + e + 2.5, *q(-.5, 7), z0, z1) for e in ((-sz / 2 + 2, sz / 2 - 2) if sz > 80 else (0,))], porcelana, tyl + 'dg')
    elif rodzaj == 'p':                                                      # pełna płyta: spokojne miejsce między oknami, w niej dwie wysokie szczeliny ze światłem i rowek co 105 m
        pudla([(c - sz + 16, c + sz - 16, *q(-.5, 6), z0 + 2, z1 - 4)], kosc if sz > 80 else perla, tyl); e_ = (-.30, .30) if sz > 80 else (0,)
        for e in e_: lico(c + e * sz - 9, c + e * sz + 9, 6.6, z0 + 24, z1 - 30, szyby); pudla([(c + e * sz + d - 2.4, c + e * sz + d + 2.4, *q(5, 11), z0 + 18, z1 - 22) for d in (-11.4, 11.4)], porcelana, tyl + 'dg'); pudla([(c + e * sz - 14, c + e * sz + 14, *q(5, 12.5), z1 - 24, z1 - 16)], porcelana, tyl); pudla([(c + e * sz - 9, c + e * sz + 9, *q(6, 8.4), z1 - 30, z1 - 27)], cieple, tyl)
        pudla([(c - sz + 16, c + sz - 16, *q(6, 6.7), z, z + 2.2) for z in np.arange(z1 - 105, z0 + 12, -105.0)], grafit, tyl + 'pt')
    elif rodzaj == 'b':
        w_ = sz * .56; p = [(c - w_, -9), (c - w_, 0), (c - w_ + 16, 17), (c + w_ - 16, 17), (c + w_, 0), (c + w_, -9)]; pl = np.array([(a, y + zn * b) for a, b in p]);      # końce wchodzą w ścianę, więc gzymsy nie mają otwartych boków
        pl = pl if zn < 0 else pl[::-1]; za = z0 + 14; fasada(pl, za, z1 - 12)
        for z in np.arange(z1 - 12, za - 1, -105.0): gzyms(pl, z, 4, 7, porcelana)
        for z in np.arange(z1 - 64.5, za, -105.0): gzyms(pl, z, 2.6, 2, perla)
        pilastry(pl[2:4], za, z1 - 12, 30, 2.4, 3, perla); pl = pl[1:5]; v = [(*q_, za) for q_ in pl] + [(c, y, za - 30)]; dodaj(v, [(1, 0, 4), (2, 1, 4), (3, 2, 4), (0, 1, 2, 3)], kosc, 1.0); v = [(*q_, z1 - 5) for q_ in pl] + [(c, y, z1 + 6)]; dodaj(v, [(0, 1, 4), (1, 2, 4), (2, 3, 4)], porcelana, 1.0)
        for e in (-1, 1): a, b = sorted((c + e * (w_ + 8), c + e * (sz - 8))); lico(a, b, .8, z0, z1, szyby)
    elif rodzaj == 'c':
        lico(c - sz + 8, c + sz - 8, .8, z0, z1, szyby)
        for i, z in enumerate(np.arange(z1 - 72, z0 - 1, -80.0)):
            a, b = c - sz + 12 + 16 * (i % 2), c + sz - 28 + 16 * (i % 2); pudla([(a, b, *q(-.5, 15), z - 5, z + 3)], porcelana, tyl); kwad(*[(u, v, z + 3.2) for u, v in ((a + 2, y + zn * (.8 if zn > 0 else 14)), (b - 2, y + zn * (.8 if zn > 0 else 14)), (b - 2, y + zn * (14 if zn > 0 else .8)), (a + 2, y + zn * (14 if zn > 0 else .8)))], ziemia); szpaler(a, b, y + zn * 8, z + 2, rng, 28, (10.5, 13.5), (15, 34), .94, .1); pudla([(a + 4, b - 4, *q(14.8, 15.6), z - 3.6, z - 1.6)], polmrok, tyl + 'ptdg')
    else:
        for e in (-.62, -.21, .21, .62): lico(c + e * sz - 13, c + e * sz + 13, .8, z0, z1, szyby)
        pudla([(c + e * sz - 3, c + e * sz + 3, *q(-.5, 7), z0 - 4, z1 + 4) for e in (-.84, -.42, 0, .42, .84)], perla, tyl); pudla([(c - sz + 5, c + sz - 5, *q(-.5, 8.5), z, z + 6) for z in np.arange(z1 - 111, z0, -105.0)], porcelana, tyl + 'pt')


# Rodzaje pól wzdłuż przęsła, po jednym napisie na piętro ogrodów od góry. Te same rodzaje stoją po dwa–trzy obok siebie, więc z daleka widać
# wielkie płaszczyzny (kamień, zieleń, szkło), a nie szachownicę.
UKLAD = ('aappbbpa', 'ppcccppd', 'abbaappa', 'dccppaad', 'pabbccpp', 'aadppbba')
def cokol(k, koniec=False):
    """Cokół o `k` kondygnacjach na całe przęsło. `koniec` — ostatni w grupie: ściana czołowa nad niższym tarasem."""
    rng = np.random.default_rng(700 + k); T = POKLAD + k * KOND; x1 = 930.0 if koniec else X1; ciala, ogrody = podzial(k)
    a, b = _profil(k, Y_L, -1), _profil(k, Y_T, 1); obr = a[:-1] + [(*a[-1][:2], lupek)] + [(b[i][0], b[i][1], b[i - 1][2] if i else lupek) for i in range(len(b) - 1, -1, -1)]      # w górę licem, przez taras, w dół ścianą od kosmosu
    ciag([q[:2] for q in obr], [q[2] for q in obr], X0, x1, porcelana, 20)      # oba końce zamknięte: między cokołami różnej wysokości zostaje 16 m szczeliny
    for y, zn in ((Y_L, -1), (Y_T, 1)):
        q = lambda d0, d1: (min(y + zn * d0, y + zn * d1), max(y + zn * d0, y + zn * d1)); tyl = 'o' if zn > 0 else 'k'; wy = 30.0 if zn < 0 else 24.0; gora = T - FRYZ + 2
        # żebra między ogrodami: porcelana z mosiężną nitką w czole i głowicą; w pasie ogrodu zostaje smukły słup, więc ogród biegnie bez przerwy
        for z0, z1 in ciala:
            if z1 - z0 < 180: continue
            z0 = POKLAD + (126 if zn < 0 else 0) if z0 < POKLAD + 30 else z0 + 3; pudla([(c - 12, c + 12, *q(-1, wy), z0, z1 - 8) for c in FIN if c < x1], porcelana, tyl); pudla([(c - 1.4, c + 1.4, *q(wy - 1, wy + 1.4), z0 + 14, z1 - 40) for c in FIN if c < x1], mosiadz, tyl + 'dg'); pudla([(c - 17, c + 17, *q(-1, wy + 5), z1 - 30, z1 - 6) for c in FIN if c < x1], porcelana, tyl)
        pudla([(c - 5, c + 5, *q(-GLEB[zn], 5), z + 3, z + LOG - 3) for z in ogrody for c in FIN if c < x1], perla, 'dg')
        pudla([(a_, b_, *q(-GLEB[zn] - 1, 6), z + 3, z + LOG - 2) for z in ogrody for a_, b_ in ((X0 + 3, X0 + 8), *([(x1 - 8, x1 - 3)] if koniec else []))], perla, 'dg')      # ogród kończy się ścianą, inaczej na końcu tarasu widać przez niego na wylot
        for t, (z0, z1) in enumerate(ciala):
            for i in range(9):
                c = X0 + 236.5 * i; r = UKLAD[(t + (1 if zn > 0 else 0)) % len(UKLAD)][i % 8]
                if i in (0, 8): c, s = (X0 + 53.0, 53.0) if i == 0 else (X1 - 53.0, 53.0); r = 'p' if t % 2 else 'a'      # pole na styku przęseł: po połowie z każdej strony
                else: s = 106.25
                if c + s > x1 + 1: continue
                if z1 - z0 < 110: r = 'a'
                _przeslo_okien(c, s, z0, z1, y, zn, r, rng)
        for z in ogrody:                                                     # ogród w ścianie: dwa rzędy drzew, szyba między żebrami, balustrada, światło stropu
            g = GLEB[zn]; f = y + zn * 7; xs = np.concatenate([[X0], FIN[FIN < x1], [x1]]); czw([[(a_, f, z + 3), (b_, f, z + 3), (b_, f, z + LOG - 3), (a_, f, z + LOG - 3)][::1 if zn < 0 else -1] for a_, b_ in zip(xs, xs[1:])], w.szyba)
            szpaler(X0 + 22, x1 - 22, y - zn * 8, z + 3, rng, 34, (14, 19), (28, 54), .95, .06); szpaler(X0 + 40, x1 - 24, y - zn * (g - 12), z + 6, rng, 62, (17, 22), (46, 76), .9, .03)
            pudla([(c - 1.7, c + 1.7, *q(4.5, 8.5), z + 3, z + LOG - 3) for c in np.setdiff1d(np.round(X0 + 59.125 * np.arange(1, 32), 2), np.round(FIN, 2)) if c < x1], mosiadz, tyl + 'dg'); pudla([(X0, x1, *q(12.6, 13.6), z + 3, z + 5.4)], polmrok, 'dpt' + tyl)
    czw([[(a_, Y_L - 2.4, T + EKRAN_Z[0]), (b_, Y_L - 2.4, T + EKRAN_Z[0]), (b_, Y_L - 2.4, T + EKRAN_Z[1]), (a_, Y_L - 2.4, T + EKRAN_Z[1])] for a_, b_ in zip(np.append(X0, FIN[FIN < x1]), np.append(FIN[FIN < x1], x1))], w.szyba_c)      # przydymiona szyba przed pasem haseł
    # krawędź tarasu od toru: balustrada z linią światła; od kosmosu szpaler
    pudla([(X0, x1, Y_L - 9.6, Y_L - 8.2, T, T + 2.2)], listwa, 'dpt'); szpaler(-930, x1 - 12, Y_T - 2, T, rng, 34, (7, 10), (12, 22), .9)
    if koniec: czolo_grupy(k, rng)
    return R.czesc(f'Zejście · cokół {k}' + (', koniec tarasu' if koniec else ''), 'wyroznione', otoczenie=f'zejście, cokół {k}', graniczna=True)


def czolo_grupy(k, rng):
    """Ściana nad następnym, niższym tarasem: okna między pilastrami, w środku szklany szyb windy, na krawędzi balustrada."""
    T = POKLAD + k * KOND; x = 930.0; z0 = max(POKLAD, T - 4 * KOND); pl = [(x, Y_L + 14), (x, Y_T - 14)]
    for i in range(int((T - z0) / KOND)):
        z = z0 + i * KOND; tasma([(x + .7, p[1]) for p in pl], z, [(x + .7, p[1]) for p in pl], z + KOND - 9, szyby, False, 1.0); gzyms(pl, z + KOND - 9, 7, 8, porcelana); gzyms(pl, z + 33.4, 3, 2.4, perla); gzyms(pl, z + 68.4, 3, 2.4, perla)
        balkony(pl, z, z + KOND - 9, rng, .10, 12, 3, 22)
    pilastry(pl, z0, T - 9, 86, 9, 11, porcelana); pudla([(x - 2, x + 15, 2476, 2576, z0, T + 24)], szyby, 'td'); pudla([(x - 6, x + 15.9, 2470, 2582, T + 24, T + 31)], porcelana, 't'); pudla([(x + 15, x + 15.8, 2476 + 25 * i - 1, 2476 + 25 * i + 1, z0, T + 24) for i in range(1, 4)], porcelana, 'dgt')
    pudla([(x + 7, x + 8.2, Y_L + 8, Y_T - 8, T, T + 2.2)], listwa, 'd')
    pudla([(x - 1, X1, Y_L - 10, Y_T + 8, T - 10, T)], porcelana, 'tg'); kwad((x - 1, Y_L - 10, T), (X1, Y_L - 10, T), (X1, Y_T + 8, T), (x - 1, Y_T + 8, T), lupek)


def ekran(k):
    """Pas haseł pod krawędzią tarasu, 1892 × 112 m na przęsło i bez przerwy przez całą grupę: sam arkusz, obraz da moduł propagandy."""
    T = POKLAD + k * KOND; y, z0, z1 = Y_L + .6, T + EKRAN_Z[0], T + EKRAN_Z[1]; czw([[(X0, y, z0), (X1, y, z0), (X1, y, z1), (X0, y, z1)]], tafla_ekranu)
    o = R.czesc(f'Ekran · taras zejścia {k}', 'wyroznione', otoczenie=f'zejście, ekran {k}', graniczna=True); me = o.data; uv = me.uv_layers.new(name='UVMap')
    for l in me.loops: x, _, z = me.vertices[l.vertex_index].co; uv.uv[l.index].vector = x, 1 - (z - z0) / (z1 - z0)
    return o


# ── Las pod szklanym liściem ──
LX, LY, LYS, LH = 908.0, 2528.0, 326.0, 196.0         # pół długości, środek, pół szerokości i wysokość sklepienia
def _obrys(n, sk=1.0, e=3.4):
    a = np.linspace(0, 2 * pi, n, endpoint=False); c, s = np.cos(a), np.sin(a); return np.stack([LX * sk * np.sign(c) * np.abs(c) ** (2 / e), LY + LYS * sk * np.sign(s) * np.abs(s) ** (2 / e)], 1)


def _promien(x, y, e=3.4): return (np.abs(np.asarray(x) / LX) ** e + np.abs((np.asarray(y) - LY) / LYS) ** e) ** (1 / e)
def _sklep(x, y): r = np.clip(_promien(x, y, 2.6), 0, 1); return LH * np.sqrt(np.maximum(0, 1 - r ** 2.3))


def las(rng):
    """Dolina z jeziorem i świerkowym zboczem, nad nią jedno sklepienie z żebrami jak nerwy liścia."""
    M.plac(rng, 14); z0 = POKLAD + 28; pl = _obrys(56); fasada(pl, POKLAD, z0, True); gzyms(pl, z0 - 6, 7, 8, porcelana, True); pilastry(pl, POKLAD, z0 - 5, 60, 4, 3, perla, True); q = odsun(pl, 7.4, True); tasma(q, z0 - 5, q, z0 - 3, cieple, True); plyta(odsun(pl, 1, True), z0 + .6, bruk)
    # teren: zbocza przy brzegach, jezioro w meandrze, przełom między wzgórzami
    os_ = lambda x: LY + 74 * np.sin(np.asarray(x) * .0052 + .6); sz = lambda x: 62 + 40 * np.sin(np.asarray(x) * .0083 + 2.0)
    def grunt(x, y):
        d = np.abs(y - os_(x)) - sz(x); br = np.clip((1 - _promien(x, y)) * 5.0, 0, 1); return np.clip(d / 90, -.12, 1.0) * br * (52 + 34 * np.sin(x * .011 + 1.3) * np.cos(y * .013)) + 3
    gx, gy = np.meshgrid(np.linspace(-1, 1, 46), np.linspace(-1, 1, 17), indexing='ij'); X, Y = gx * LX * .985, LY + gy * LYS * .97; r = _promien(X, Y); s = np.where(r > .975, .975 / np.maximum(r, 1e-6), 1); X, Y = X * s, LY + (Y - LY) * s; G = grunt(X, Y)
    R.siec(np.stack([X, Y, z0 + G], 2), lambda i, j: K(trawa_j if G[i, j] < 13 else trawa if G[i, j] < 24 else ziemia), kat=60)
    x = np.linspace(-LX * .84, LX * .84, 40); czw([[(a, os_(a) - sz(a) - 6, z0 + 1.6), (b, os_(b) - sz(b) - 6, z0 + 1.6), (b, os_(b) + sz(b) + 6, z0 + 1.6), (a, os_(a) + sz(a) + 6, z0 + 1.6)] for a, b in zip(x, x[1:])], woda)
    N = 1150; x, y = rng.uniform(-LX, LX, N), rng.uniform(LY - LYS, LY + LYS, N); g = grunt(x, y); ok = (_promien(x, y) < .955) & (g > 9) & (_sklep(x, y) > g + 22); x, y, g = x[ok], y[ok], g[ok]; ig = (g > 34) & (rng.random(len(x)) < .55); n = len(x); hmax = _sklep(x, y) - g - 3
    drzewa(x[~ig], y[~ig], z0 + g[~ig] - 2, rng.uniform(12, 20, n)[~ig], np.minimum(rng.uniform(20, 44, n), hmax)[~ig], rng, 'gesta', None, .04); drzewa(x[ig], y[ig], z0 + g[ig] - 2, rng.uniform(9, 14, n)[ig], np.minimum(rng.uniform(30, 56, n), hmax)[ig], rng, 'iglasta', None, 0)
    # wille nad wodą, promenada z latarniami, wyspa z pawilonem
    for i, a in enumerate(np.linspace(-640, 640, 9)):
        zn = 1 if i % 2 else -1; y = float(os_(a) + zn * (sz(a) + 26)); g = float(grunt(a, y)); c = 20 + 7 * (i % 3); q = [(a - c, y - 11), (a + c, y - 11), (a + c, y + 11), (a - c, y + 11)]; dom(q, z0 + g - 3, 3 + i % 3, rng, gz=99, balk=0, wy=4)
    a = np.linspace(-LX * .80, LX * .80, 34)
    for zn in (-1, 1): p = np.column_stack([a, os_(a) + zn * (sz(a) + 8)]); czw([[(*u, z0 + 3.6), (*v, z0 + 3.6), (v[0], v[1] + zn * 5, z0 + 3.6), (u[0], u[1] + zn * 5, z0 + 3.6)][::zn] for u, v in zip(p, p[1:])], bruk); kiosk = p[2::4]; pudla([(u[0] - 1.2, u[0] + 1.2, u[1] - 1.2, u[1] + 1.2, z0 + 3.6, z0 + 9) for u in kiosk], listwa, 'd')
    walec(60, float(os_(60)), z0, z0 + 5, 30, trawa_j, 16); drzewa(60 + 18 * np.cos(np.arange(6)), os_(60) + 18 * np.sin(np.arange(6)), z0 + 4, 9, 24, rng, 'pelna'); walec(60, float(os_(60)), z0 + 5, z0 + 15.5, 9, szyby, 10); walec(60, float(os_(60)), z0 + 15.5, z0 + 18, 13, porcelana, 14, 3)
    # sklepienie: południki co 113 m, co trzeci porcelanowy, podłużnice zbiegają się na szczytach jak nerwy
    nx, ny = 24, 10; u, v = np.sin(np.linspace(-pi / 2, pi / 2, nx + 1)), np.sin(np.linspace(-pi / 2, pi / 2, ny + 1)); U, V = np.meshgrid(u, v, indexing='ij'); e = 3.4; r = np.maximum((np.abs(U) ** e + np.abs(V) ** e) ** (1 / e), 1e-6); m = np.maximum(np.abs(U), np.abs(V)); sk = np.where(r > 0, m / r, 1)
    X, Y = U * sk * LX, LY + V * sk * LYS; t = np.clip(m, 0, 1); S = np.stack([X, Y, z0 + 2 + LH * np.sqrt(np.maximum(0, 1 - t ** 2.2))], 2); Q = []
    for i in range(nx):
        for j in range(ny): Q.append([S[i, j], S[i + 1, j], S[i + 1, j + 1], S[i, j + 1]])
    czw(Q, w.szyba)
    for i in range(1, nx):
        gl = i % 4 == 0; R.rura(S[i] + (0, 0, 1.5 if gl else .6), 6.0 if gl else 2.3, porcelana if gl else mosiadz, 6 if gl else 4, (False, False))
    for j in range(1, ny): sr = j == ny // 2; R.rura(S[:, j] + (0, 0, 3 if sr else .4), 8.5 if sr else 1.9, porcelana if sr else mosiadz, 6 if sr else 4, (False, False))
    p = S[:, ny // 2]; czw([[a + (0, -2.2, -7), b + (0, -2.2, -7), b + (0, 2.2, -7), a + (0, 2.2, -7)][::-1] for a, b in zip(p[1:-1], p[2:-1])], listwa)
    # narożniki działki: małe domy i gaje, żeby z góry nie było pustej płyty
    for sx in (-1, 1):
        for sy in (-1, 1): a, b = sorted((sx * 926, sx * 856)); c, d = sorted((LY + sy * 330, LY + sy * 296)); gaj(a, b, c, d, POKLAD + .5, rng, 17, (12, 26), kwiaty=.08)


# ── Pod torem i od planety ──
WISZACE = {'A': (-300, 330, 3), 'B': (-330, 170, 3), 'C': (-120, 400, 2), 'L': (-260, 300, 2), 'D': None, 'S': None}
BELWEDER = {'B': 560.0, 'D': -300.0, 'L': 640.0}


def dodatki(litera, luk=None):
    """Ogród wiszący między wręgami i kopuła widokowa od planety, w tych samych miejscach co w Grzbiecie. `luk` — wysokość osi wręgi, gdy
    ma inny kształt niż na płaskim torze."""
    q, b = WISZACE[litera], BELWEDER.get(litera)
    if not q and b is None: return None
    stary = M.z_wregi
    try:
        if luk: M.z_wregi = luk
        if q: M.ogrod_wiszacy(np.random.default_rng(40 + ord(litera)), *q)
    finally: M.z_wregi = stary
    if b is not None: P.belweder(b, np.random.default_rng(50 + ord(litera)))
    return R.czesc(f'Zejście · ogród i belweder, {ODMIANY[litera][0]}' + (', pod sierpami' if luk else ''), 'wyroznione', otoczenie='zejście, dodatki')


# ── Odmiany na tarasie ──
def pierscien_na_tarasie(rng):
    """Pierścień mocy z Grzbietu (ta sama forma, napis i godło), a zamiast baterii i radiatorów dwa ogrody: taras ma być zielony z góry,
    a przęsło z cokołem i sierpami mieści się w budżecie."""
    pi_, O, TK = np.pi, M._obwod, M._krazki; M.plac(rng, 14); cy, cz = M.P_Y, M.P_Z
    O([(372, -78), (486, -88), (502, -50), (502, 50), (486, 88), (372, 78)], grafit, n=72); O([(350, -52), (358, -62), (376, -70), (376, 70), (358, 62), (350, 52)], mosiadz, n=72)
    O([(347, -27), (352, -30), (352, 30), (347, 27)], listwa, n=72); O([(345, -4), (349, -4), (349, 4), (345, 4)], perla, n=48)
    for s in (-1, 1): O([(362, s * 92), (366, s * 98), (384, s * 98), (388, s * 92), (384, s * 70), (362, s * 70)], mosiadz, n=72); O([(390, s * 84), (396, s * 84), (396, s * 92), (390, s * 92)], listwa, n=72)
    for i in range(80): a = i * 2 * pi_ / 80; m = grafit if i % 5 else perla; O([(340, -48), (352, -53), (352, -33), (342, -31)], m, a, a + .026, 1); O([(342, 31), (352, 33), (352, 53), (340, 48)], m, a, a + .026, 1)
    for i in range(24):
        a0, a1 = (i + .03) * pi_ / 12, (i + .97) * pi_ / 12; m = porcelana if i % 6 else perla
        O([(400, -98), (404, -101), (430, -104), (430, -98), (468, -101), (468, -108), (480, -109), (496, -98), (513, -72), (514, 0), (513, 72), (496, 98), (480, 109), (468, 108), (468, 101), (430, 98), (430, 104), (404, 101), (400, 98), (400, 0)], [m, m, perla, szyby, perla, m, m, m, m, m, m, m, m, perla, szyby, perla, m, m, grafit, grafit], a0, a1, 3, 26)
        for q in a0 + (a1 - a0) * (np.arange(4) + .5) / 4: O([(429, -99), (469, -102), (469, -107), (429, -104)], m, q - .004, q + .004, 1); O([(429, 99), (469, 102), (469, 107), (429, 104)], m, q - .004, q + .004, 1)
        for s in (-1, 1): O([(472, s * 108), (476, s * 108.4), (476, s * 109.8), (472, s * 109.6)], mosiadz, a0, a1, 3)
        if i not in (5, 6) and i % 3 == 0: TK(416, 102, 11, 5, satyna, [(i + .5) * pi_ / 12], 12); TK(416, 107, 6.5, 2, listwa, [(i + .5) * pi_ / 12], 8)
    for i in range(8):
        a = i * pi_ / 4 + pi_ / 8; da = .040; O([(390, -112), (486, -119), (508, -106), (524, -80), (524, 80), (508, 106), (486, 119), (390, 112), (390, 90), (390, -90)], satyna, a - da, a + da, 2)
        for s in (-1, 1): O([(388, s * 104), (396, s * 104), (396, s * 114), (388, s * 114)], cieple, a - da * .6, a + da * .6, 1)
    a0, a1, n = 1.06, 2.38, 18; kt = np.linspace(a0, a1, n + 1); ps = np.array([(512, -68), (532, -58), (553, 0), (532, 58), (512, 68)]); N = 90; a = a0 + .02 + (a1 - a0 - .04) * (np.arange(N) % 30 + .5 + rng.uniform(-.3, .3, N)) / 30; xx = np.array((-36, 0, 36))[np.arange(N) // 30] + rng.uniform(-6, 6, N); Q = M._na_pierscieniu(512.0, a, xx); drzewa(Q[:, 0], Q[:, 1], Q[:, 2] - 2, rng.uniform(11, 16, N), rng.uniform(18, 32, N), rng, 'gesta', None, .06)
    for q, s in zip(kt, kt[1:]):
        for (ra, xa), (rb, xb) in zip(ps, ps[1:]): czw([[M._na_pierscieniu(ra, q, xa), M._na_pierscieniu(rb, q, xb), M._na_pierscieniu(rb, s, xb), M._na_pierscieniu(ra, s, xa)][::-1]], w.szyba)
    for i, q in enumerate(kt): rura(M._na_pierscieniu(ps[:, 0], q, ps[:, 1]), 4.6 if i % 3 == 0 else 2.0, porcelana if i % 3 == 0 else mosiadz, 6 if i % 3 == 0 else 4)
    for s in (-1, 1): O([(510, s * 64), (521, s * 66), (521, s * 74), (508, s * 76)], porcelana, a0 - .03, a1 + .03, 20)
    O([(511, -66), (513, -66), (513, 66), (511, 66)], ziemia, a0, a1, 18)
    # stopy z bramą, hala między nimi, żyły do kroksztynu
    obr = [(cy - 404, POKLAD), (cy - 404, 146), (cy - 388, 196), (cy - 316, 318), (cy - 292, 330), (cy - 218, 330), (cy - 200, 316), (cy - 150, 236), (cy - 128, 224), (cy + 128, 224), (cy + 150, 236), (cy + 200, 316), (cy + 218, 330), (cy + 292, 330), (cy + 316, 318), (cy + 440, 196), (cy + 476, 146), (cy + 476, POKLAD)]; brama = ostroluk(2080, 82, 58, 74, 12)
    for s in (-1, 1):
        tarcza(obr, [brama], s * 118 - 15, s * 118 + 15, porcelana, porcelana); wstega(brama, s * 133 - 1, s * 133 + 1, 5, listwa) if s < 0 else None; x = s * 134.8
        for yy in (cy - 262, cy + 262): u = 1 if yy > cy else -1; ciag([(yy - u * 40, 118), (yy + u * 74, 118), (yy + u * 74, 176), (yy + u * 22, 262), (yy - u * 18, 268), (yy - u * 40, 238)], satyna, s * 133 - 1, s * 133 + 1.6, satyna)
        pudla([(x - .8, x + .8, cy - 148, cy + 148, 157.5, 185.5)], szyby); pudla([(x - 2, x + 2, cy - 152, cy + 152, z, z + 3) for z in (154.5, 185.5)], perla)
    pudla([(-103, 103, cy - 130, cy + 130, POKLAD, 216)], szyby, 'd'); pudla([(-103, 103, cy - 136, cy + 136, 216, 224)], perla)
    for i in range(6): x = -62.5 + i * 25; rura(R.krzywa([(x, cy - 318, 262), (x, 2160, 196), (x, 2080, 189), (x, 2006, 180), (x, 1978, 122), (x, 1973, 70)], 12), 7.6, miedz if i % 2 else mosiadz, 6)
    pudla([(s * 92 - 6, s * 92 + 6, 1972, 2176, POKLAD, 206) for s in (-1, 1)], porcelana, 'd')
    # po obu stronach: dom z ogrodem na dachu, dalej park z oczkiem wody i pawilonami pod drzewami
    for s in (-1, 1):
        c = s * 300.0; zd = dom([(c - 140, 2226), (c - 120, 2206), (c + 120, 2206), (c + 140, 2226), (c + 140, 2560), (c - 140, 2560)], POKLAD, 30, rng, pil=41, wy=4, gz=10, balk=.06); gaj(c - 128, c + 128, 2216, 2546, zd, rng, 31, (14, 34), kwiaty=.05)
        a, b = sorted((s * 470, s * 912)); kwad((a, 2206, POKLAD + .5), (b, 2206, POKLAD + .5), (b, 2858, POKLAD + .5), (a, 2858, POKLAD + .5), trawa); sr = (a + b) / 2; walec(sr, 2520, POKLAD, POKLAD + 1.4, 104, woda, 24); obrotowa(sr, 2520, [(POKLAD + 1.4, 110, bruk), (POKLAD + 2.2, 110, bruk), (POKLAD + 2.2, 103, None)], 24)
        gaj(a + 6, b - 6, 2212, 2852, POKLAD + .5, rng, 33, (18, 42), maska=lambda x, y, sr=sr: (np.hypot(x - sr, y - 2520) > 126) & (np.abs(x - sr) > 16), kwiaty=.06, grunt=None); kwad((sr - 9, 2206, POKLAD + .9), (sr + 9, 2206, POKLAD + .9), (sr + 9, 2408, POKLAD + .9), (sr - 9, 2408, POKLAD + .9), bruk); rotunda_mala(sr, 2520, 34, rng); gaj(*sorted((s * 150, s * 458)), 2590, 2856, POKLAD + .5, rng, 34, (18, 40), kwiaty=.05)
    def po_luku(P): a = pi_ / 2 - P[:, 0] / 417.0; r = 417.0 + P[:, 2]; return np.stack([-104.2 - P[:, 1], cy + r * np.cos(a), cz + r * np.sin(a)], 1)
    with zmien(po_luku): w.napis('TERRA NOVA', 0, 0, 0, 20.5, godlo)
    with zmien(lambda Q: np.stack([-Q[:, 1] - 112, Q[:, 0] + cy, Q[:, 2]], 1)): w.znak(0, 0, cz + 440, 66, godlo)
    wspornik_pierscienia()


def rotunda_mala(x, y, r, rng):
    """Pawilon na wyspie: szklana kopuła na cokole."""
    obrotowa(x, y, [(POKLAD, r + 8, porcelana), (POKLAD + 6, r + 8, bruk), (POKLAD + 6, r, szyby), (POKLAD + 16.5, r, porcelana), (POKLAD + 16.5, r + 3, porcelana), (POKLAD + 19, r + 3, perla), (POKLAD + 19, r - 2, None)], 18); P.kopula_szklana(x, y, POKLAD + 19, r - 2, 22, 12, 3, 2.2, False)


def wspornik_pierscienia():
    """Pierścień mocy wychodzi 200 m przed ulicę: na podniesionym tarasie niesie go kroksztyn na ścianie cokołu, w nim kończą się żyły."""
    p = [(1966, 92), (1966, 6), (1978, -20), (2060, -170), (2140, -300), (2186, -345), (2186, POKLAD), (1992, POKLAD), (1992, 92)]; ciag(p, [porcelana, perla, kosc, tytan, tytan, perla, lupek, perla, porcelana], -148, 148, porcelana)
    pudla([(s * 150 - 6, s * 150 + 6, 1964, 2184, -8, 96) for s in (-1, 1)], satyna); pudla([(-140, 140, 1964.6, 1966.5, -2, 2)], listwa, 'k'); pudla([(x - 3, x + 3, 1963.5, 1967, 8, 88) for x in np.linspace(-126, 126, 10)], perla, 'k')


ODMIANY = {'A': ('oranżerie', 1, M.oranzerie), 'B': ('tarasy', 2, M.tarasy), 'C': ('przystań', 3, Port.przystan), 'D': ('wieże', 4, M.wieze), 'S': ('pierścień mocy', 5, pierscien_na_tarasie), 'L': ('las', 6, las)}


def wieze_z_gory(rng):
    """Wieże Grzbietu mają gzymsy powyżej 760 m zamknięte tylko od spodu, bo z toru patrzy się na nie z dołu. Tu Atlas przelatuje obok korony,
    więc każdy taki gzyms dostaje jeszcze wierzch."""
    stara, ost = M.tasma, [0.0]
    def tasma_z_wierzchem(p, z0, q, z1, m, *a, **k):
        stara(p, z0, q, z1, m, *a, **k)
        if np.isscalar(z0) and z0 == z1 and z0 > 700 and ost[0] > z0: stara(q, ost[0], p, ost[0], m, *a, **k)
        ost[0] = z1
    try: M.tasma = tasma_z_wierzchem; M.wieze(rng)
    finally: M.tasma = stara


def czolo_kregoslupa():
    """Zamyka początek kręgosłupa i alei pod krawędzią miasta A: z pasów bocznych, jeszcze w kadłubie, widać by było pustą skrzynię."""
    ciag([q[:2] for q in P.profil_kregoslupa()], porcelana, X0, X0 + 7, porcelana); p = ostroluk(P.AL_Y, P.AL_Z, P.AL_R, P.AL_H, 10); L = [[(X0 + o, *b), (X0 + o, *a), (X0 + o, a[0], p[0][1]), (X0 + o, b[0], p[0][1])][::k] for a, b in zip(p, p[1:]) for o, k in ((.4, 1), (6.0, -1))]; czw(L, porcelana); return R.czesc('Zejście · początek kręgosłupa', 'wyroznione', otoczenie='zejście, początek', graniczna=True)


def miasto(litera, na_cokole=True):
    """Odmiana miasta bez podstawy, do postawienia na dowolnym tarasie. Krawężnik ulicy biegnie na całe przęsło."""
    nazwa, ziarno, f = ODMIANY[litera]; rng = np.random.default_rng(ziarno)
    if litera == 'S' and not na_cokole: M.pierscien(rng)
    elif litera == 'D': wieze_z_gory(rng)
    else: f(rng)
    pudla([(X0, X1, 2183.6, 2185, POKLAD, POKLAD + 2.4)], polmrok, 'dpt'); return R.czesc(f'Zejście · {nazwa}' + ('' if na_cokole else ' na dnie'), 'wyroznione', otoczenie=f'zejście, miasto {litera}', graniczna=True)
