# PASY OD PLANETY · AKWEDUKT (przęsła 747–857): kamienny łęk w osi styku przęseł, przedłużenie łęku nośnego Akweduktu. Zaczyna się w opasce
# pasa jachtów, schodzi pod małym i wielkim pasem i kończy wiszącym filarem, z którego konsola trzyma pas dolny. Między łękami pusto:
# planeta zostaje odkryta. Co cztery przęsła (razem z rozetą Akweduktu) pod wielką szyną wisi rozeta od planety.
# Barwy z `akwedukt_bryly.py` (tylko paleta), bryły z `siatki.py`.
import math
import numpy as np
import warsztat as w
import siatki as R
import szyny
import akwedukt_bryly as A
import powrot as P
import powrot_narz as N
from siatki import K, V3

S = 946.0
LEK = np.array(A.bezier((-1500, -410), (-2250, -1520), (-3950, -1520), (-4770, -470), 40))      # oś łęku (y, z)
def z_leku(y): return float(np.interp(-y, -LEK[:, 0], LEK[:, 1]))


def pol(zn, lista):
    """Bryła przy styku: lista [(profil (y, z) zamknięty, grubość od styku, barwy)] → wyciągnięta od X = zn·946 do środka przęsła."""
    for pr, gr, m in lista: R.wyciag(np.asarray(pr, float), m if isinstance(m, list) else [m] * len(pr), *sorted((zn * S, zn * (S - gr))), konce=m[0] if isinstance(m, list) else m)


def lek(zn):
    """Połówka łęku przy styku `zn`: kamienny pas o zmiennej grubości, mosiężna listwa na grzbiecie, fugi klińców."""
    n = len(LEK); t = np.linspace(0, 1, n); gl = R.wart((0, .5, 1), (74, 58, 40), t); sz = R.wart((0, .5, 1), (62, 50, 30), t)
    C = np.column_stack([np.full(n, zn * S), LEK]); T, U, Nn = R.osie(C)
    if Nn[n // 2][2] < 0: Nn = -Nn
    # przekrój: u od styku do lica (ku środkowi przęsła), v od spodu do grzbietu; ścięte krawędzie
    pr = lambda i: np.array(((0, .5), (-.86, .5), (-1, .34), (-1, -.34), (-.80, -.5), (0, -.5))) * (zn * sz[i], gl[i])
    R.loft(C, U, Nn, pr, lambda i, j: K((A.marmur, A.kosc, A.marmur if i % 2 else A.marmur2, A.trawertyn, A.trawertyn, A.lupek)[j]), kat=20)
    for i in range(2, n - 2, 3):                                             # fugi klińców na licu
        a, b = C[i] - U[i] * zn * (sz[i] + .6), Nn[i] * gl[i] * .34; q = T[i] * 1.2; v = [a - b - q, a - b + q, a + b + q, a + b - q]; R.dodaj(v if zn < 0 else v[::-1], [(0, 1, 2, 3)], K(A.lupek))
    q = C + Nn * (gl[:, None] * .5 + 3) - U * zn * sz[:, None] * .4; d = U * zn * 5; Pk = np.stack([q + d, q + d + Nn * 3, q - d + Nn * 3, q - d], 1); R.siec(Pk, K(A.mosiadz), kat=20, odwroc=not N._na_zewnatrz(Pk))


def filar(zn, y, z0, z1, r=34.0, gl=46.0):
    """Słup z głowicą od łęku do brzucha klingi, połówka przy styku."""
    x0, x1 = sorted((zn * S, zn * (S - gl))); xg0, xg1 = sorted((zn * S, zn * (S - gl * 1.45)))
    A.pudlo(x0, x1, y - r, y + r, z0, z1 - 74, A.marmur, dol=False); A.pudlo(xg0, xg1, y - r - 6, y + r + 6, z1 - 80, z1 - 70, A.mosiadz); A.pudlo(xg0, xg1, y - r - 12, y + r + 12, z1 - 70, z1 - 30, A.kosc)
    A.pudlo(x0 - (1.2 if zn > 0 else 0), x1 + (0 if zn > 0 else 1.2), y - 5, y + 5, z0 + 30, z1 - 90, A.kabina2)


def siodlo(zn, pas, y0, y1, gl=132.0, n=9):
    """Kamienny tympanon między łękiem a brzuchem klingi, z mosiężną opaską pod poszyciem i rzędem okien."""
    ys = np.linspace(y0, y1, n); zb = np.array([P.spod(pas, y)[0] for y in ys]); zl = np.array([z_leku(y) for y in ys])
    pol(zn, [(np.concatenate([np.stack([ys, zl + 10], 1), np.stack([ys, zb + 7], 1)[::-1]]), gl, A.marmur), (np.concatenate([np.stack([ys, zb - 13], 1), np.stack([ys, zb + 2], 1)[::-1]]), gl + 8, A.mosiadz)])
    los = np.random.default_rng(int(abs(y0)))
    for dz in (40, 54, 68):
        pts = np.stack([np.full(n * 6, zn * (S - gl - .6)), np.linspace(y0 + 20, y1 - 20, n * 6), np.interp(np.linspace(y0 + 20, y1 - 20, n * 6), ys, zb) - dz], 1); R.okna(pts if zn < 0 else pts[::-1], (0, 0, 1), los, 3.0, .6, .7, .2, A.kabina)


def wisior(zn):
    """Wiszący filar na końcu łęku i konsola pasa dolnego: schodzi obok skrajni pasa i podchodzi pod klingę od dołu."""
    y = -4772.0; x0, x1 = sorted((zn * S, zn * (S - 40)))
    A.pudlo(x0, x1, y - 28, y + 28, -1975, -500, A.marmur, dol=True)
    for z in (-560, -1050, -1540, -1900): A.pudlo(*sorted((zn * S, zn * (S - 47))), y - 34, y + 34, z, z + 14, A.mosiadz)
    A.pudlo(x0 - (1.2 if zn > 0 else 0), x1 + (0 if zn > 0 else 1.2), y - 4, y + 4, -1880, -600, A.zar)
    ys = np.linspace(P.Y_DOLNY - 112, P.Y_DOLNY + 118, 7); zb = np.array([P.spod('dolny', q)[0] for q in ys]); yy = np.concatenate([ys, [y + 28]]); zg = np.concatenate([zb + 8, [-1862]]); zd = np.interp(yy, (P.Y_DOLNY - 112, y + 28), (-1885, -1975))
    pol(zn, [(np.concatenate([np.stack([yy, zd], 1), np.stack([yy, zg], 1)[::-1]]), 40, A.marmur), (np.concatenate([np.stack([ys, zb - 12], 1), np.stack([ys, zb + 2], 1)[::-1]]), 48, A.mosiadz)])
    with A.lustro_x(zn): A.polblok(20, y - 20, y + 20, -500, -470, A.kosc, 6, dol=True); A.polblok(15, y - 15, y + 15, -470, -330, A.marmur, 5, 1.2, y - 1.2, y + 1.2, gora=False); A.polblok(18, y - 18, y + 18, -482, -474, A.czerwien, 5, dol=True)


def przypora(zn):
    """Łęk przyporowy od grzbietu łęku do wiszącego filara i oko w tympanonie pod wielką szyną."""
    B = np.array(A.bezier((-4180, z_leku(-4180) - 20), (-4420, -1380), (-4640, -1560), (-4750, -1600), 14)); n = len(B); C = np.column_stack([np.full(n, zn * S), B]); T, U, Nn = R.osie(C)
    if Nn[n // 2][2] < 0: Nn = -Nn
    R.loft(C, U, Nn, lambda i: np.array(((0, .5), (-1, .5), (-1, -.5), (0, -.5))) * (zn * 30, 34 - 12 * i / n), lambda i, j: K((A.marmur, A.kosc, A.trawertyn, A.lupek)[j]), kat=20)
    c = V3(zn * (S - 133), P.Y_DUZY + 150, (z_leku(P.Y_DUZY + 150) + P.spod('duzy', P.Y_DUZY + 150)[0]) / 2 - 6); r = 58.0
    R.toczenie(c + V3(zn * 9, 0, 0), (-zn, 0, 0), [(0, r + 14, A.kosc), (10, r + 10, A.mosiadz), (12, r, A.prad), (12, r - 7, A.mosiadz), (9, r - 12, A.lapis), (9, 14, A.mosiadz), (14, 8, A.zar0), (14, 0, A.zar0)], A.kosc, 24, 30)


def polowa(zn):
    lek(zn); filar(zn, P.Y_MALY - 4, z_leku(P.Y_MALY) - 10, P.spod('maly', P.Y_MALY - 4)[0] + 8, 26, 38)
    siodlo(zn, 'duzy', P.Y_DUZY - 170, P.Y_DUZY + 470); wisior(zn); przypora(zn)
    pol(zn, [([(-1500, -356), (-1500, -396), (-1520, -400), (-1580, -392), (-1610, -374), (-1610, -352)][::-1], 48, A.mosiadz)])      # łęk wychodzi z opaski pasa jachtów


def rozeta():
    """Rozeta od planety: kamienny pierścień ze szkłem i złotymi szprychami, zawieszony pod wielką szyną w środku przęsła."""
    c = V3(0, P.Y_DUZY + 40, -1120); r = 190.0
    R.toczenie(c - V3(34, 0, 0), (1, 0, 0), [(0, r - 34, A.kosc), (0, r, A.marmur), (14, r + 14, A.marmur2), (54, r + 14, A.marmur), (68, r, A.kosc), (68, r - 34, A.mosiadz), (60, r - 44, A.prad), (8, r - 44, A.mosiadz), (0, r - 34, A.kosc)], A.marmur, 40, 30)
    for x in (c[0] - 20, c[0] + 20):
        k = np.linspace(0, 2 * math.pi, 41)[:-1]; pts = np.stack([np.full(40, x), c[1] + (r - 40) * np.cos(k), c[2] + (r - 40) * np.sin(k)], 1); R.zaslepka(pts, A.lapis, x < c[0])
    for i in range(12):
        a = 2 * math.pi * i / 12; d = V3(0, math.cos(a), math.sin(a)); R.rura([c + d * 46, c + d * (r - 40)], 3.2, A.mosiadz, 5)
    R.toczenie(c - V3(26, 0, 0), (1, 0, 0), [(0, 0, A.mosiadz), (0, 40, A.mosiadz), (8, 48, A.mosiadz), (22, 48, A.zar0), (30, 48, A.mosiadz), (44, 48, A.mosiadz), (52, 40, A.mosiadz), (52, 0, A.mosiadz)], A.mosiadz, 16, 30)
    for yy in (c[1] - 120, c[1] + 120):
        zb = P.spod('duzy', yy)[0]; R.rura([V3(0, yy, zb + 6), V3(0, yy, c[2] + math.sqrt(r * r - 120 * 120))], 9, A.braz, 6); R.pudlo(0, yy, zb - 14, 60, 60, 16, A.mosiadz, 4)
    R.toczenie(c + V3(0, 0, -r - 14), (0, 0, -1), [(0, 10, A.kosc), (10, 14, A.mosiadz), (16, 9, A.czerwien), (26, 8, A.marmur), (120, .8, A.marmur)], A.marmur, 8)


def przeslo():
    for zn in (-1, 1): polowa(zn)
    return R.czesc('Powrót · łęk Akweduktu', 'przeslo')


def z_rozeta():
    for zn in (-1, 1): polowa(zn)
    rozeta(); return R.czesc('Powrót · łęk Akweduktu z rozetą', 'wyroznione')


def odmiana(n): return 'aw_rozeta' if n % 4 == 0 else 'aw'
ODMIANY = {'aw': przeslo, 'aw_rozeta': z_rozeta}
