# TOR GŁÓWNY POD MIASTEM TERRA NOVY (przęsła 30–159): od strony planety ta sama muszla „Struny” co pod Palma Nova, od strony kosmosu sklepienie jest
# podniesione i prostokątne, bo tędy przez pierwsze przęsła za każdą komorą szyna ze zjazdu przesuwa się z boku na oś (skrajnia do 2650 m od osi,
# 700 m w górę). Dlatego też posadzka od osi do 2670 m jest płaska, a urządzenia stoją dalej, we wnękach głębokich do 3050 m. Każda wnęka ma trzy pola (`POLA_`),
# a odmiana przęsła to inny ich zestaw:
#   rozdzielnia  zasobniki prądu cewek, szafy, puste pole z drzwiami   serwis    bocznica z wozami obsługi, dwa warsztaty, przejście
#   przejscie    bez tablic: gródź przejścia poprzecznego, szafy, pompy, a nad     peron     peron ewakuacyjny: windy, kapsuły, schody
#                torem brama sygnałowa                                 klapa     przęsło 153: otwór w stropie, którym wyjeżdżają platformy kolejki
#   pomost       osobna część: peron techniczny na pustym pasie między torem a ścianą, tylko tam, gdzie szyna leży już na osi
# W osi stropu idzie prosta belka lamp; zamyka styk obu połówek sklepienia. Na ścianach po jednej tablicy na przęsło, między nimi porcelana.
# Osie: x wzdłuż toru, y od osi, h od osi toru (−3600). Okien nie ma: ściany są techniczne.
import numpy as np
import struna_muszla as SM
from narz_lewa import *
from obudowa import Obudowa

DNO, SC, NAD, STROP = -690.0, 2690.0, 120.0, 792.0   # posadzka, lico ściany, spód nadproża wnęk, strop
TYL, FILARY, SWIECI = 3050.0, (-709.5, -236.5, 236.5, 709.5), 236.5      # przy 30 km/s świeci jeden filar na przęsło, inaczej lampy migają w takt klatek
R0 = 130.0                                           # promień naroża; skrajnia pierwszego przęsła za komorą sięga (2680, 700) i mieści się pod nim


def obrys_k(n=20):
    """Strona kosmosu: od nadproża wnęk w górę ściany, narożem na strop, do klucza."""
    a = np.linspace(0, math.pi / 2, n); luk = np.column_stack([SC - R0 + R0 * np.cos(a), STROP - R0 + R0 * np.sin(a)]); return np.concatenate([[(SC, NAD + 60)], np.column_stack([np.full(6, SC), np.linspace(240, STROP - R0 - 20, 6)]), luk, np.column_stack([np.linspace(SC - R0 - 60, 0, 30), np.full(30, STROP)])])


_dl = Obudowa(obrys_k(), [0, 1], lambda u: 0 * u, (0, 0))
_u = lambda y=None, h=None: _dl.u_dla(y, h)
GR = [0.0, _u(h=400.0), _u(h=STROP - R0 - 10), _u(y=SC - R0 - 10), _u(y=1880.0), _u(y=1290.0), _u(y=690.0), _u(y=78.0)]
_NAR = ((GR[2] + GR[3]) / 2, (GR[3] - GR[2]) / 2)
def _zwis(u): t = np.clip((np.abs(np.asarray(u) - _NAR[0]) - _NAR[1] * 1.6) / .10, 0, 1); return 4 + np.where(np.asarray(u) > _NAR[0], 42, 9) * t
OB = Obudowa(obrys_k(), GR, _zwis, (0.0, 0.0), fala=[0, 0, 0, 0, .012, -.014, .010, 0], okres=1892.0)
BARWY = (PORC, KOSC, PORC, SM.CHLODNA, STROP_L, SM.CHLODNA, SM.CHLODNA)


# ── Belka lamp w osi stropu ──
POL_BELKI = 96.0
def klucz_toru(x0=-POL, x1=POL):
    """Porcelanowa belka z jedną wstęgą światła dziennego: zachodzi na lamele obu połówek stropu, więc w osi nie ma szczeliny. Obejmy co 473 m."""
    pr = [(-POL_BELKI, 788, GRA), (-POL_BELKI, 742, MOS), (-POL_BELKI + 5, 735, PORC), (-44, 720, MOS), (-38, 717, GRA), (-32, 717, GRA), (-31, 723, DZIEN_L), (31, 723, GRA), (32, 717, GRA), (38, 717, MOS), (44, 720, PORC), (POL_BELKI - 5, 735, MOS), (POL_BELKI, 742, GRA), (POL_BELKI, 788, GRA)]
    profil_x(pr, np.linspace(x0, x1, 9), lambda q: np.stack([0 * q[:, 0], np.where(np.abs(q[:, 1]) > POL_BELKI - 2, q[:, 1], 0), 0 * q[:, 0] - 40], 1), 25)
    for x in np.arange(x0 + 236.5, x1, 473.0):
        ob = np.array([(-POL_BELKI - 9, 780), (-POL_BELKI - 9, 738), (-46, 713), (46, 713), (POL_BELKI + 9, 738), (POL_BELKI + 9, 780)]); siec_ku(np.stack([np.column_stack([np.full(6, x + d), ob]) for d in (-13, 13)], 1), KOSC, (0, 0, -1), kat=20)
        for d in (-13, 13): wielobok(np.column_stack([np.full(6, x + d), ob]), PORC, (d, 0, 0))


# ── Strona planety: muszla Struny ──
def muszla_planety(xs, zn=-1):
    y, f = SM.granice(xs)
    for k in range(7):
        SM.lamela(xs, y[k] if k else 0 * xs + POL_BELKI - 24, y[k + 1], zn, SM.CHLODNA if k < 3 else PORC if k % 2 == 0 else KOSC, 38 if k == 0 else SM.ZWIS_L, SM.ZWIS_0, 3 if k > 4 else 5, k + 1)
        if k < 6: SM.prog(xs, y[k + 1], zn, SM.DZIEN if k < 3 else SM.CIEPLA)


def zebro_planety(zn=-1, n=30, x0=-420.0):
    """Płetwa Struny z podłogi do klucza, wychylona w stronę jazdy (jak `struna_muszla.zebro`, jedna strona)."""
    t = np.linspace(0, 1, n + 1); kat = np.linspace(0, math.pi / 2, 24); y = np.minimum(2794 * np.cos(kat) ** .62, 2794); y[-1] = 0; q, _ = SM.luk(np.maximum(y, 84)); Z0 = SM.Z0; q = np.concatenate([[(2640, Z0 - 236), (2724, Z0 - 130), (2768, Z0 - 40)], q[1:-1]]); pp = R.krzywa(q, n)
    T2 = np.gradient(pp, axis=0); T2 /= np.linalg.norm(T2, axis=1, keepdims=True); no = np.stack([-T2[:, 1], T2[:, 0]], 1); no *= np.where(no[:, :1] * -1 + no[:, 1:] * -.4 < 0, -1, 1)
    g = R.wart((0, 1090, 1500, 2100, 2800), (20, 23, 34, 46, 58), pp[:, 0]); d = np.maximum(R.wart((0, .06, .14, 1), (22, 40, SM.ZWIS_L + 4, SM.ZWIS_L + 4), t), 0) + .30 * g
    C = np.stack([x0 + 860 * t ** 1.2, zn * (pp + no * d[:, None])[:, 0], (pp + no * d[:, None])[:, 1]], 1); ci = R.wart((0, .16, .4, .75, 1), (560, 400, 250, 140, 44), t); T, U, N = R.osie(C); sr = np.stack([np.zeros(n + 1), zn * no[:, 0], no[:, 1]], 1); N = np.where(((N * sr).sum(1) < 0)[:, None], -N, N)
    u = np.array((-.5, -.47, -.22, -.05, .05, .22, .47, .5, .5, -.5)); v = np.array((-.3, -.1, .5, .5, .5, .5, -.1, -.3, 0, 0))
    def prz(i): q_ = np.stack([u * ci[i], v * g[i]], 1); q_[8:, 1] = -(d[i] + 6); return q_
    R.loft(C, U, N, prz, lambda i, j: K(MOS) if j in (0, 6) else K(SM.CIEPLA if .02 < i / n < .97 else GRA, .8) if j == 3 else K(KOSC, .62) if j in (7, 9) else K(GRA) if j == 8 else K(PORC), kat=16)


def cokol_planety(x0=-POL, x1=POL):
    """Ściana pod muszlą od planety: żaluzje chłodzenia między półkami, linia światła, cokół i pomost."""
    y, z = 2770.0, SM.Z0 - 8; g = [(2795, SM.Z0 + 2, 0, GRA)]
    for i in range(3): a = z - i * 17.0; g += [(y + 6, a, 0, w.vent if i % 2 == 0 else TECHN), (y + 6, a - 14, 0, KOSC), (y, a - 14, 0, KOSC), (y, a - 17, 0, GRA)]
    g += [(2766, SM.Z0 - 60, 0, SM.CIEPLA), (2760, SM.Z0 - 68, 0, GRA), (2752, SM.Z0 - 70, 0, KOSC), (2738, SM.Z0 - 71, 0, MOS), (2736, SM.Z0 - 74, 0, PORC), (2700, SM.Z0 - 176, 0, PORC), (2560, SM.Z0 - 262, 0, GRA)]; SM.wzdluz(g, -1, x0, x1, 20)


def tasma_planety(x0=-POL, x1=POL):
    """Niecka i postument pasa −1550 jak w Strunie; szerokie pola posadzki są tu matowe, połysk zostaje w wąskich pasach."""
    for zn, q in SM._tasma():
        if zn > 0: continue
        SM.wzdluz([(a, b, r, KAMIEN_C if m == TAFLA and k + 1 < len(q) and abs(q[k + 1][0] - a) > 150 else m) for k, (a, b, r, m) in enumerate(q)], zn, x0, x1, 26, True)


def lampy_posadzki(xs, y, z, m=CIEPLO_S, dx=7.0, dy=2.2):
    """Rząd małych lamp w posadzce."""
    for x in xs: pole_z(x - dx, x + dx, y - dy, y + dy, z, m)


def podloga(x0=-POL, x1=POL, do=SC - 16):
    """Od kosmosu: przy klindze wąski pas polerowanej tafli, kratka odwodnienia i kanał kablowy, tor wózków obsługi, pas odstawczy z numerami stanowisk,
    droga wozów wzdłuż ściany. Wszystko płaskie, bo za komorą przesuwa się tędy szyna ze zjazdu."""
    tasma_planety(x0, x1); z = DNO + .5
    pr = [(490, DNO, TAFLA), (606, DNO, MOS), (610, DNO, KAMIEN_C), (1180, DNO, KAMIEN), (2300, DNO, KAMIEN_J), (do - 60, DNO, TYT), (do - 34, DNO, KOSC)]; profil_x([*pr, (do, DNO, KOSC)], np.linspace(x0, x1, 5), (0, 0, 1), 5)
    for a, b in np.linspace(x0, x1, 17)[:-1].reshape(-1, 2) if False else [(q, q + (x1 - x0) / 16) for q in np.linspace(x0, x1, 17)[:-1]]: pole_z(a + 4, b - 4, 640, 668, z, w.vent)      # kratka odwodnienia
    for y in (636, 672): pole_z(x0, x1, y - 1.5, y + 1.5, z + .1, MOS)
    for y in (900, 948): pole_z(x0, x1, y - 2.2, y + 2.2, z + .4, SAT)       # tor wózków
    for x in np.arange(x0 + 14.8, x1, 59.125): pole_z(x - 4, x + 4, 886, 962, z, TYT)
    for x, dl in ((-690, 26), (150, 32), (196, 18)): szyny.wozek(x, 924, DNO + 1, dl)
    for y in (1180, 2300): pole_z(x0, x1, y - 3, y + 3, z, FARBA)
    n = max(1, round((x1 - x0) / 473))
    for i in range(n):                                                       # stanowiska odstawcze: naroża, numer, lampy przy linii postoju
        a, b = x0 + i * (x1 - x0) / n, x0 + (i + 1) * (x1 - x0) / n; ramka_z(a + 24, b - 24, 1290, 2190, z, 7, FARBA, 74); malowany(str(i + 1), (a + b) / 2 - 20, 1740, z, 190, FARBA, 1.35); lampy_posadzki((a + 60, a + 90, b - 90, b - 60), 1240, z + .2)
        pole_z(b - 40, b - 34, 1420, 2060, z, FARBA_Z); strzalka_z((a + b) / 2, 2480, z, 70, FARBA_T); strzalka_z((a + b) / 2 + 60, 2480, z, 70, FARBA_T)
    lampy_posadzki(np.arange(x0 + 59.125, x1, 118.25), do - 47, z + .2, TURKUS_S, 12, 3)
    zn, y, z = -1, 2200, -628                                                # wozy obsługi na niecce od planety
    for x, dl in ((-570, 24), (-490, 16), (270, 30), (316, 14)): szyny.wozek(x, zn * y - zn * 9, z, dl)


# ── Strona kosmosu ──
def sciana_kosmosu(xs, x0=-POL, x1=POL, ekran_=True):
    OB.lamele(xs, 1, BARWY, {1: CIEPLO, 3: SM.CIEPLA, 4: DZIEN_L, 5: SM.DZIEN, 6: DZIEN_L}, 1.0, (2, 2, 6, 3, 3, 3, 3), koniec=False)
    # nadproże wnęk: porcelanowa belka z linią światła, która oświetla urządzenia pod spodem
    pr = [(SC + 6, NAD + 64, PORC), (SC - 14, NAD + 56, PORC), (SC - 16, NAD + 14, MOS), (SC - 14, NAD + 6, KOSC), (SC - 2, NAD, GRA), (SC + 14, NAD, CIEPLO_S), (SC + 26, NAD, GRA), (SC + 60, NAD + 4, TECHN), (TYL, NAD + 4, TECHN)]; profil_x(pr, (x0, x1), lambda q: np.stack([0 * q[:, 0], -1.0 * (q[:, 1] < SC), -1.0 * (q[:, 1] > SC - 6)], 1), 15)


TABLICA_K, TABLICA_P = (-669.5, 196.5), (-120.0, 760.0)      # jedna tablica na przęsło po każdej stronie [x od, do]: od planety omija płetwę Struny
def _tablica_ucieczki(F, x, v, gora=34.0):
    """Znak drogi ucieczki: odległość do przejścia w obie strony; mosiądz i światło stanu na porcelanie."""
    F.kostka(x - 92, x + 92, v, v + gora, 9, 13, KOSC, 3); F.kostka(x - 88, x + 88, v + 3, v + gora - 3, 13, 14, GLEBIA)
    for s in (1, -1): F.kreska([(x + s * 62, v + gora * .28), (x + s * 76, v + gora * .5), (x + s * 62, v + gora * .72)], 4, 1.4, TURKUS_S, 14)
    F.kostka(x - 40, x + 40, v + gora * .40, v + gora * .60, 14, 15, TURKUS_S)


def ekran_kosmosu(h0=226.0, h1=328.0, x0=-POL, x1=POL, jest=True):
    """Tablica w licu ściany (jedna na przęsło), w tej samej wysokości co w tunelu pod Palma Nova; dalej porcelanowe pola z numerem toru i znakiem drogi ucieczki.
    Bez tablicy (`jest`) cała długość to porcelana. → warstwa z UV albo None."""
    F = bok(SC, -1); a_, b_ = (max(x0, TABLICA_K[0]), min(x1, TABLICA_K[1])) if jest else (x0, x0)
    for a, b in ((h0 - 13, h0), (h1, h1 + 13)): F.kostka(x0, x1, a, b, -20, 16, PORC, 4)
    if jest: F.kostka(a_, b_, h0 - 2, h0, 0, 18, MOS); F.kostka(a_, b_, h1, h1 + 2, 0, 18, MOS)
    for x in (a_, b_) if jest else (): F.kostka(x - 7, x + 7, h0 - 13, h1 + 13, -20, 21, PORC, 4); F.kostka(x - 1.5, x + 1.5, h0, h1, 21, 22, MOS)
    for i in range(1, 6) if jest else (): x = a_ + (b_ - a_) * i / 6; F.kostka(x - .6, x + .6, h0, h1, 11.4, 12.4, GRA)
    for a, b in ((x0, a_ - 7), (b_ + 7, x1)) if jest else ((x0, x1),):
        if b - a < 20: continue
        F.plyta([(a, h0), (b, h0), (b, h1), (a, h1)], 6, KOSC); n = max(1, round((b - a) / 118.25)); d = (b - a) / n; [F.kostka(a + i * d + 3, a + (i + 1) * d - 3, h0 + 5, h1 - 5, 6, 9, PORC if i % 2 else KOSC, 3) for i in range(n)]
    if x1 - x0 > 1800: F.napis('T1', 330, (h0 + h1) / 2, 62, MOS, 12.5); _tablica_ucieczki(F, 560, h0 + 34); F.napis('T1', -830, (h0 + h1) / 2, 62, MOS, 12.5)
    if not jest: return None
    # od kosmosu patrzący na ścianę ma +x po prawej: U = x (tak samo jak ekrany tunelu)
    y = SC - 11.0; p = np.array([(a_, y, h0), (b_, y, h0), (b_, y, h1), (a_, y, h1)]); kol = [0, 1, 2, 0, 2, 3]; n = np.cross(p[1] - p[0], p[3] - p[0]); kol = kol if n[1] < 0 else kol[::-1]; uv = np.array([(a_, 0), (b_, 0), (b_, 1), (a_, 1)])
    return p[kol].astype(np.float32), np.tile(np.array((0, -1, 0), np.float32), (6, 1)), np.tile(np.array(K(EKRAN), np.float32), (6, 1)), uv[kol].astype(np.float32)


def ekran_planety(x0=-POL, x1=POL, jest=True):
    SM.rama_ekranow(x0, x1, (-1,)); a_, b_ = (max(x0, TABLICA_P[0]), min(x1, TABLICA_P[1])) if jest else (x0, x0); q = lambda h, d: SM._na_licu(-1, h, d); O, D_ = SM.EKRAN_OD, SM.EKRAN_DO; a, b = q(O, 1.4), q(D_, 1.4)
    for c, d in ((x0, a_), (b_, x1)):                                        # poza tablicą ta sama wnęka zamknięta porcelaną
        if d - c < 10: continue
        n = max(1, round((d - c) / 118.25)); g = np.linspace(c, d, n + 1)
        for i in range(n): u0, u1 = g[i] + (2 if i else 0), g[i + 1] - (2 if i < n - 1 else 0); siec_ku(np.array([[(u, *q(O, 3.0)), (u, *q(D_, 3.0))] for u in (u0, u1)]), PORC if i % 2 else KOSC, (0, 1, 0)); siec_ku(np.array([[(u, *q(O, 2.0)), (u, *q(D_, 2.0))] for u in (g[i], g[i + 1])]), GRA, (0, 1, 0))
    for u in (a_, b_) if jest else (): siec_ku(np.array([[(u + d, *q(h, e)) for d, e in ((-7, 0), (-7, 7), (7, 7), (7, 0))] for h in (O - 4, D_ + 4)]), lambda i, j: MOS if j == 1 else PORC, lambda s: np.column_stack([s[:, 0] - u, 0 * s[:, 0] + 3, 0 * s[:, 0]]), kat=10)
    if not jest: return None
    p = np.array([(a_, *a), (b_, *a), (b_, *b), (a_, *b)]); uv = np.array([(-a_, 0), (-b_, 0), (-b_, 1), (-a_, 1)]); n = np.cross(p[1] - p[0], p[3] - p[0]); n /= np.linalg.norm(n); kol = [0, 1, 2, 0, 2, 3]
    if n[1] < 0: kol, n = kol[::-1], -n
    return p[kol].astype(np.float32), np.repeat(n[None], 6, 0).astype(np.float32), np.tile(np.array(K(EKRAN), np.float32), (6, 1)), uv[kol].astype(np.float32)


def wneka(x0=-POL, x1=POL, filary=FILARY):
    """Pusta wnęka: tylna ściana z panelami, posadzka z krawężnikiem, filary z porcelany, które przechodzą w żebra stropu."""
    B_ = bok(TYL, -1); B_.plyta([(x0, DNO), (x1, DNO), (x1, NAD + 6), (x0, NAD + 6)], 0, GRA); n = max(1, round((x1 - x0) / 118.25)); r = np.random.default_rng(11)
    for i in range(n):
        a, b = x0 + (x1 - x0) * i / n, x0 + (x1 - x0) * (i + 1) / n
        for h0, h1 in ((DNO + 40, -480), (-474, -270), (-250, -60), (-54, NAD - 6)): B_.kostka(a + 2, b - 2, h0, h1, 0, 4, K((TECHN, TECHN_J, KOSC)[int(r.integers(3))], .9 + .2 * r.random()), 2)
    B_.kostka(x0, x1, -268, -252, 0, 10, MOS, 2); kostka(x0, x1, SC - 16, SC + 10, DNO, DNO + 5, KOSC, 2); profil_x([(SC + 10, DNO + 5, POKLAD), (TYL, DNO + 5, POKLAD)], (x0, x1), (0, 0, 1))
    for x in filary:
        kostka(x - 40, x + 40, SC - 4, SC + 92, DNO, DNO + 34, KOSC, 7); kostka(x - 34, x + 34, SC, SC + 84, DNO + 34, DNO + 40, MOS); w.block(x, SC + 40, DNO + 40, 56, 78, NAD - DNO - 40, PORC, 12)
        F = bok(SC + 1, -1); F.kostka(x - 4, x + 4, DNO + 70, NAD - 40, 0, 1.6, ZLOTO if x == SWIECI else BRAZ); F.kostka(x - 9, x - 6, DNO + 60, NAD - 30, 0, 3, MOS); F.kostka(x + 6, x + 9, DNO + 60, NAD - 30, 0, 3, MOS); kostka(x - 44, x + 44, SC - 14, SC + 90, NAD - 26, NAD, KOSC, 6)
        OB.zebro(x, 27 if x == SWIECI else 19, 40 if x == SWIECI else 26, SM.CIEPLA if x == SWIECI else MOS, 1, 0.0, 1.0, 26 if x == SWIECI else 16)
    for x in np.arange(x0 + 236.5, x1, 473.0): reflektor((x, SC + 60, NAD - 12), (0, .35, -1), 1500)      # oprawy pod nadprożem: plama światła na środku pola, przy filarach ciemniej


def szkielet(xs=None, ek=True):
    """Wspólna część wszystkich odmian; → warstwy ekranów."""
    xs = np.linspace(-POL, POL, 17) if xs is None else xs; podloga(); muszla_planety(xs); klucz_toru(); cokol_planety(); zebro_planety(); e = {'ekran-planeta': ekran_planety(jest=ek)}; sciana_kosmosu(xs); e['ekran-kosmos'] = ekran_kosmosu(jest=ek); wneka(); return {k: q for k, q in e.items() if q is not None}


# ── Wnęki ──
def zasobnik(x, y, h0, r=74.0, wys=470.0, warstw=5):
    """Zasobnik prądu: miedziane uzwojenia między porcelanowymi talerzami, w środku turkusowa szczelina, na górze izolator."""
    pr = [(0, 0, KOSC), (0, r * 1.16, KOSC), (26, r * 1.16, MOS), (32, r * 1.04, GRA)]; dh = (wys - 70) / warstw; h = 34.0
    for i in range(warstw): pr += [(h, r * .80, TURKUS if i == warstw // 2 else GRA), (h + 7, r * .80, MIEDZ), (h + 9, r, MIEDZ), (h + dh - 16, r, MIEDZ), (h + dh - 14, r * .86, PORC), (h + dh - 12, r * 1.09, PORC), (h + dh - 3, r * 1.09, PORC), (h + dh - 1, r * .80, GRA)]; h += dh
    pr += [(h, r * .55, PORC), (h + 12, r * .60, PORC), (h + 14, r * .34, PORC), (h + 22, r * .34, PORC), (h + 24, r * .5, PORC), (h + 32, r * .3, MOS), (h + 44, r * .26, MOS), (h + 44, 0, MOS)]
    R.toczenie((x, y, h0), (0, 0, 1), pr, KOSC, 14, 32); return h0 + h + 44


P0 = DNO + 5                                         # posadzka wnęki
def b_zasobniki(c):
    """Pole z parą zasobników prądu i rozdzielnicą między nimi."""
    y = 2868.0
    for dx in (-108.0, 108.0): g = zasobnik(c + dx, y, P0); rura_p([(c + dx, y, g - 4), (c + dx, y, g + 26), (c + dx, y + 40, 40)], 6, MIEDZ)
    kostka(c - 34, c + 34, 2764, 2806, P0, P0 + 96, TECHN_J, 5); F = bok(2763.6, -1); F.plyta([(c - 28, P0 + 12), (c + 28, P0 + 12), (c + 28, P0 + 50), (c - 28, P0 + 50)], .2, w.vent); F.plyta([(c - 26, P0 + 66), (c + 26, P0 + 66), (c + 26, P0 + 76), (c - 26, P0 + 76)], .4, TURKUS_S)


def b_szafy(c, ile=5):
    """Pole szaf sterowania cewkami: rząd szaf na wspólnym cokole, nad nimi korytko kablowe i piony do stropu."""
    F = bok(2835.5, -1); d = 74.0; kostka(c - ile * d / 2 - 6, c + ile * d / 2 + 6, 2830, 2926, P0, P0 + 16, KOSC, 3)
    for i in range(ile):
        x = c + (i - (ile - 1) / 2) * d; wys = 268.0 if i % 3 else 316.0; kostka(x - 33, x + 33, 2836, 2920, P0 + 16, P0 + wys, PORC if i % 2 else TECHN_J, 5); F.kostka(x - 27, x + 27, P0 + 30, P0 + wys - 62, 0, 4, TECHN, 2); [F.plyta([(x - 22, z), (x + 22, z), (x + 22, z + 22), (x - 22, z + 22)], 4.6, w.vent) for z in (P0 + 40, P0 + 70, P0 + 100)]; F.kostka(x - 24, x - 24 + 14 * (1 + i % 3), P0 + wys - 46, P0 + wys - 38, 0, 1.5, TURKUS_S if i != 2 else BURSZTYN); rura_p([(x, 2880, P0 + wys - 4), (x, 2880, P0 + 372), (x, 2930, P0 + 392)], 5, TYT, 5)
    kostka(c - 188, c + 188, 2908, 2966, P0 + 386, P0 + 398, KOSC, 2, True); [kostka(x - 4, x + 4, 2930, 2944, P0 + 398, NAD + 4, KOSC, 1, True) for x in (c - 150, c, c + 150)]; [rura_x(y, P0 + 404, 6, m, (c - 186, c + 186), 5) for y, m in ((2922, MIEDZ), (2937, TYT), (2952, MIEDZ))]


def b_grodz(c, nr='3'):
    """Gródź przejścia poprzecznego do sąsiedniej komory technicznej: łuk w porcelanie, dwa skrzydła, pasy ostrzegawcze, droga wymalowana aż do toru."""
    B_ = bok(TYL - 6, -1); q = brama_obrys(c - 132, c + 132, P0, -330, 130, 12); B_.pas(np.concatenate([q[1:], q[:1]]), [(-46, 0, KOSC), (-46, 40, PORC), (-30, 52, PORC), (-12, 52, MOS), (-6, 48, GRA), (0, 40, GRA), (0, 6, GRA)], False, 26, True); B_.plyta(q, 6, TECHN)
    for s in (1, -1):
        a, b = sorted((c + s * 4, c + s * 122)); B_.kostka(a, b, P0 + 4, -336, 6, 22, KOSC, 6); [B_.kostka(a + 12, b - 12, P0 + 26 + i * 104, P0 + 116 + i * 104, 22, 26, TECHN_J if i % 2 else PORC, 4) for i in range(3)]; B_.kostka(*sorted((c + s * .5, c + s * 4)), P0 + 4, -230, 8, 20, MOS); kinkiet(B_, c + s * 196, -300, 1100)
        for i in range(5): x = c + s * (22 + i * 22); p = np.array([(x - 9, P0 + 6), (x + 1, P0 + 6), (x + 9, P0 + 22), (x - 1, P0 + 22)]); B_.plyta(p, 22.6, ZOLTY)
    B_.kostka(c - 86, c + 86, -176, -122, 0, 12, KOSC, 5); B_.napis('PRZEJSCIE ' + nr, c, -149, 24, MOS, 14); B_.kostka(c - 60, c + 60, -108, -100, 0, 20, BURSZTYN, 3)
    for s in (1, -1): pole_z(c + s * 96 - 3, c + s * 96 + 3, SC + 12, TYL - 8, P0 + .5, FARBA_Z); kostka(c + s * 150 - 9, c + s * 150 + 9, 2790, 2808, P0, P0 + 46, ZOLTY, 4)


def b_pusta(c):
    """Pole prawie puste: drzwi służbowe, ławka, szafka z gaśnicami i drabina na galerię. Cisza między urządzeniami."""
    B_ = bok(TYL - 4, -1); B_.kostka(c - 150, c - 82, P0, P0 + 124, 0, 9, KOSC, 5); B_.kostka(c - 143, c - 89, P0, P0 + 112, 9, 12, TECHN_J, 3); B_.kostka(c - 100, c - 96, P0 + 48, P0 + 66, 12, 17, MOS); kinkiet(B_, c - 116, P0 + 142, 700, sz=9)
    kostka(c + 10, c + 118, 2990, 3022, P0 + 18, P0 + 26, MOS, 3, True); [kostka(x - 5, x + 5, 2996, 3016, P0, P0 + 18, KOSC) for x in (c + 24, c + 104)]; B_.kostka(c + 40, c + 88, P0 + 62, P0 + 118, 0, 12, w.nowy_kolor('Lewa • skrzynka', (.42, .055, .03)), 4)
    for d in (-5, 5): B_.kostka(c + 158 + d - 1, c + 158 + d + 1, P0, NAD - 8, 9, 11, SAT)
    for h in np.arange(P0 + 14, NAD - 10, 16.0): B_.kostka(c + 153, c + 163, h - .8, h + .8, 9.4, 10.6, SAT)
    rura_x(3008, -206, 11, KOSC, (c - 200, c + 200), 7); rura_x(3014, -178, 7, MOS, (c - 200, c + 200), 6)


def b_pompy(c):
    """Pole chłodni cewek: dwie leżące sprężarki w porcelanie z mosiężnymi obręczami i kolektor."""
    for x, dl in ((c - 96, 150), (c + 88, 126)):
        R.toczenie((x - dl / 2, 2872, P0 + 86), (1, 0, 0), [(0, 0, KOSC), (0, 26, KOSC), (8, 44, PORC), (24, 56, MOS), (30, 58, PORC), (dl * .55, 58, MOS), (dl * .55 + 6, 56, PORC), (dl - 20, 54, PORC), (dl - 6, 38, KOSC), (dl, 18, MOS), (dl + 14, 16, MOS), (dl + 14, 0, MOS)], PORC, 16, 34)
        for d in (-dl * .30, dl * .28): pletwa([(2816, P0), (2928, P0), (2908, P0 + 44), (2836, P0 + 44)], x + d, 16, KOSC, KOSC, 4)
        rura_p([(x, 2872, P0 + 138), (x, 2872, P0 + 230), (x, 2940, P0 + 262), (x, 3010, P0 + 262)], 14, KOSC, 8); rura_p([(x, 2872, P0 + 196), (x, 2872, P0 + 206)], 18, MOS, 8)
    rura_x(3012, P0 + 262, 20, KOSC, (c - 200, c + 200), 8); kostka(c - 20, c + 20, 2790, 2822, P0, P0 + 70, TECHN_J, 5); bok(2789.6, -1).plyta([(c - 14, P0 + 44), (c + 14, P0 + 44), (c + 14, P0 + 56), (c - 14, P0 + 56)], .4, TURKUS_S); reflektor((c, 2800, P0 + 330), (0, .5, -1), 700)


def _skraje():
    """Pola na styku przęseł: pół szerokości, więc tylko żaluzja i skrzynka."""
    for x in (-POL, POL): k = 1 if x < 0 else -1; kostka(x, x + k * 120, 2790, 2920, P0, P0 + 210, KOSC, 6); F = bok(2789.5, -1); F.plyta([tuple(q) for q in np.array([(x + k * 14, P0 + 30), (x + k * 106, P0 + 30), (x + k * 106, P0 + 180), (x + k * 14, P0 + 180)])[::k]], .2, w.vent)


def rozdzielnia():
    e = szkielet(); b_zasobniki(-473.0); b_szafy(0.0); b_pusta(473.0)
    for yy, hh, rr in ((2908, 40, 9), (2934, 40, 9), (2960, 40, 9)): rura_x(yy, hh, rr, MIEDZ, (-POL, POL), 6)      # szyny zbiorcze pod stropem wnęki
    for x in np.arange(-POL + 118, POL, 236.5): kostka(x - 8, x + 8, 2896, 2972, 48, NAD + 4, PORC, 2, True); [R.toczenie((x, q, 22), (0, 0, 1), [(0, 13, PORC), (8, 8, PORC), (12, 14, PORC), (20, 8, PORC), (26, 13, PORC)], PORC, 8) for q in (2908, 2934, 2960)]
    _skraje(); porecz([(-POL, SC + 20), (POL, SC + 20)], P0, 3.0, 24, SAT, False); return {'bryla': zbierz_bufor('tunel TN rozdzielnia'), **e}


def brama_sygnalowa(x, y0=-690.0, y1=690.0):
    """Brama sygnałowa pod stropem nad torem głównym: łukowa belka i po obu stronach wstęgi lamp tarcza licem do nadjeżdżających (−x): zielone, bo
    droga jest wolna, zanim platforma ruszy. Wisi powyżej skrajni 700 m."""
    y = np.linspace(y0, y1, 13); d = 712 + 26 * (np.abs(y) / y1) ** 2; g = 0 * y + 776; pletwa([*zip(y, d), *zip(y[::-1], g[::-1])], x, 30, KOSC, PORC, 12); F = czolo(x - 15.4, -1); F.kreska([(a, b + 9) for a, b in zip(y, d)][::-1], 4, 2, MOS)
    for c in (-196.0, 196.0):
        F.kostka(c - 74, c + 74, 716, 772, 0, 12, TYT, 8); F.kostka(c - 70, c + 70, 720, 768, 12, 13, GLEBIA)
        for i, (m1, m0) in enumerate(((ZIELEN, (.01, .05, .02, 0.0)), (w.soft, (.05, .045, .03, 0.0)), (CZERWIEN, (.06, .008, .006, 0.0)))): u = c - 44 + i * 44; m = m1 if i == 0 else m0; F.krazek(u, 744, [(19, 13, KOSC), (19, 17, MOS), (15, 17, GRA), (14, 14, m), (0, 14, m)], 14)


def przejscie():
    e = szkielet(ek=False); b_szafy(-473.0, 4); b_grodz(0.0); b_pompy(473.0); _skraje(); brama_sygnalowa(-354.75); porecz([(-POL, SC + 20), (-130, SC + 20)], P0, 3.0, 24, SAT, False); porecz([(130, SC + 20), (POL, SC + 20)], P0, 3.0, 24, SAT, False); return {'bryla': zbierz_bufor('tunel TN przejście'), **e}


def _wozek_podw(x0, x1, y, h, ile=3):
    kostka(x0, x1, y - 34, y + 34, h + 12, h + 24, TYT, 3, True)
    for i in range(ile): x = x0 + (i + .5) * (x1 - x0) / ile; kostka(x - 15, x + 15, y - 41, y + 41, h + 2, h + 14, GRA, 3)


def woz_sieciowy(x, y, h):
    """Wóz z wysięgnikiem do cewek stropowych."""
    _wozek_podw(x - 110, x + 110, y, h); kostka(x - 104, x - 40, y - 36, y + 36, h + 24, h + 84, PORC, 9); kostka(x - 98, x - 36, y - 30, y + 30, h + 58, h + 76, w.soft, 2); kostka(x - 34, x + 100, y - 34, y + 34, h + 24, h + 40, ZOLTY, 3); w.drum(x + 40, y, h + 40, 26, 14, TYT, 12)
    rura_p([(x + 40, y, h + 50), (x + 6, y, h + 180), (x + 96, y - 10, h + 262)], 9, PORC, 6, (True, True)); kostka(x + 74, x + 118, y - 34, y + 14, h + 262, h + 278, ZOLTY, 3, True); kostka(x - 106, x - 104, y - 26, y + 26, h + 34, h + 40, CIEPLO)


def woz_cysterna(x, y, h):
    _wozek_podw(x - 130, x + 130, y, h, 4); R.toczenie((x - 116, y, h + 64), (1, 0, 0), [(0, 0, PORC), (0, 24, PORC), (12, 36, PORC), (60, 38, MOS), (66, 38, PORC), (160, 38, MOS), (166, 38, PORC), (220, 36, PORC), (232, 24, PORC), (232, 0, PORC)], PORC, 14, 40)
    for dx in (-60, 0, 60): kostka(x + dx - 8, x + dx + 8, y - 12, y + 12, h + 100, h + 110, TYT, 3)
    kostka(x - 128, x - 118, y - 30, y + 30, h + 24, h + 60, TECHN_J, 3)


def woz_inspekcji(x, y, h):
    _wozek_podw(x - 80, x + 80, y, h, 2); st = [(-76, 12, 10), (-60, 24, 26), (-10, 32, 40), (40, 30, 40), (70, 18, 28), (78, 8, 16)]; a = np.linspace(0, math.pi, 9)
    siec_ku([np.column_stack([np.full(9, x + dx), y + b * np.cos(a), h + 24 + c * np.sin(a)]) for dx, b, c in st], lambda i, j: w.soft if 0 < i < 2 and 2 < j < 5 else PORC, lambda q: np.stack([0 * q[:, 0], q[:, 1] - y, q[:, 2] - h - 20], 1), kat=30); kostka(x - 30, x + 34, y - 6, y + 6, h + 63, h + 70, MOS, 2)


def serwis():
    e = szkielet(); p0 = DNO + 5; y = 2872.0
    for d in (-26, 26): kostka(-POL, POL, y + d - 3, y + d + 3, p0, p0 + 4, SAT)      # bocznica
    for x in np.arange(-POL + 30, POL, 59.125): kostka(x - 6, x + 6, y - 44, y + 44, p0 - .5, p0 + 1.4, TYT)
    woz_sieciowy(-480, y, p0 + 4); woz_cysterna(-30, y, p0 + 4); woz_inspekcji(250, y, p0 + 4); woz_inspekcji(720, y, p0 + 4)
    for yy in (2776, 3000): kostka(-POL, POL, yy - 9, yy + 9, 10, 40, ZOLTY, 3, True)      # suwnica nad bocznicą
    kostka(120, 168, 2766, 3010, 40, 66, PORC, 5, True); kostka(128, 160, 2850, 2896, 16, 40, TECHN_J, 4, True); rura_p([(144, 2872, 18), (144, 2872, -300)], 2.4, GRA, 4); kostka(130, 158, 2860, 2884, -322, -298, ZOLTY, 5, True)
    B_ = bok(TYL - 4, -1)
    b_grodz(473.0, '7')
    for c in (-590.0, -118.25):                                              # bramy warsztatów: rama, uchylone skrzydło, światło ze środka
        B_.kostka(c - 104, c + 104, p0, -430, 0, 12, KOSC, 6); B_.kostka(c - 88, c + 88, p0, -446, 12, 13, w.soft); reflektor((c, 2990, -500), (0, -1, -.4), 900); B_.kostka(c - 88, c + 88, -520, -446, 13, 18, TECHN_J, 3); [B_.kostka(c - 88, c + 88, h, h + 4, 18, 19.5, MOS) for h in (-508, -486, -464)]; B_.kostka(c - 60, c + 60, -426, -416, 0, 14, BURSZTYN, 3)
        kostka(c + 60, c + 84, 2976, 3020, p0, p0 + 22, TECHN, 4); kostka(c - 84, c - 52, 2966, 3014, p0, p0 + 34, ZOLTY, 5)
    for x in np.arange(-POL + 59, POL, 236.5): kostka(x - 20, x + 20, 2940, 2964, NAD - 10, NAD + 4, TYT, 2, True); pasek_x((x - 17, x + 17), (2943, NAD - 10.3), (2961, NAD - 10.3), DZIEN_L, (0, 0, -1))
    porecz([(-POL, SC + 20), (POL, SC + 20)], p0, 3.0, 24, SAT, False); return {'bryla': zbierz_bufor('tunel TN serwis'), **e}


def peron():
    e = szkielet(); p0 = DNO + 5; g = -612.0; B_ = bok(TYL - 4, -1); pr = [(2752, p0, KOSC), (2752, g - 14, MOS), (2746, g - 10, PORC), (2746, g - 1, PORC), (2748, g, ZOLTY), (2756, g, POKLAD), (TYL, g, POKLAD)]
    profil_x(pr, (-POL, POL), lambda q: np.stack([0 * q[:, 0], -1.0 * (q[:, 2] < g - .5), 1.0 * (q[:, 2] > g - 12)], 1), 10); [kostka(x - 34, x + 34, 2750.6, 2752.5, p0 + 28, p0 + 33, TURKUS_S) for x in np.arange(-POL + 59.125, POL, 118.25)]
    for i in range(16):                                                      # kapsuły ewakuacyjne: okrągłe włazy z pierścieniem światła
        c = -POL + (i + .5) * L / 16
        if min(abs(c - q) for q in (-473, 0, 473)) < 70: continue
        B_.krazek(c, g + 62, [(46, 0, PORC), (45, 9, PORC), (38, 13, MOS), (36, 12, TURKUS_S if i % 4 == 1 else MOS), (32, 12, GRA), (31, 6, TECHN_J), (12, 7, MOS), (10, 10, MOS), (0, 10, MOS)], 18); B_.kostka(c - 26, c + 26, g + 118, g + 130, 0, 6, KOSC, 2); B_.kostka(c - 20, c + 20, g + 122, g + 126, 6, 6.6, TURKUS)
    for c in (-473.0, 0.0, 473.0):                                           # szyb windy: rama, oświetlona kabina, drzwi
        kostka(c - 58, c + 58, 2962, TYL, g, NAD, KOSC, 8); F = bok(2961.5, -1); F.kostka(c - 40, c + 40, g, g + 66, 0, 4, PORC, 4); F.kostka(c - 30, c - 1, g + 1, g + 56, 4, 5, w.soft); F.kostka(c + 1, c + 30, g + 1, g + 56, 4, 5, w.soft); F.kostka(c - 34, c + 34, g + 70, g + 84, 0, 7, GRA, 2); F.kostka(c - 28, c + 28, g + 74, g + 80, 7, 7.6, TURKUS)
        F.kostka(c - 5, c + 5, g + 110, NAD - 30, 0, 2, CIEPLO_S); F.kostka(c - 12, c - 8, g + 100, NAD - 20, 0, 5, MOS); F.kostka(c + 8, c + 12, g + 100, NAD - 20, 0, 5, MOS)
        n = 8                                                                # schody z peronu na posadzkę tunelu
        for i in range(n): kostka(c + 90, c + 150, 2752 - (i + 1) * 5, 2752 - i * 5, p0, g - (i + 1) * (g - p0) / (n + 1), KOSC)
    for x in np.arange(-POL + 59.125, POL, 118.25): kostka(x - 1.6, x + 1.6, 2796, 2799, g, g + 46, SAT); kostka(x - 14, x + 14, 2792, 2803, g + 46, g + 49, PORC, 1, True); pasek_x((x - 12, x + 12), (2794, g + 45.7), (2801, g + 45.7), CIEPLO, (0, 0, -1))
    porecz([(-POL, 2760), (POL, 2760)], g, 2.6, 24, SAT, False); return {'bryla': zbierz_bufor('tunel TN peron'), **e}


ODMIANY = {'rozdzielnia': rozdzielnia, 'serwis': serwis, 'peron': peron, 'przejscie': przejscie}


# ── Peron techniczny ──
PY0, PY1, PZ = 1215.0, 2520.0, DNO + 74.0            # krawędź od toru, od ściany i wierzch peronu
def _beben(x, y, z, r, sz, m):
    R.toczenie((x, y - sz / 2, z + r), (0, 1, 0), [(0, 0, KOSC), (0, r, KOSC), (5, r, MOS), (7, r * .62, m), (sz - 7, r * .62, m), (sz - 5, r, KOSC), (sz, r, KOSC), (sz, 0, KOSC)], m, 18, 30); [kostka(x + d - 5, x + d + 5, y - sz * .4, y + sz * .4, z, z + 9, TYT) for d in (-r * .5, r * .5)]


def pomost():
    """Peron techniczny (1800 m) na pasie między torem a ścianą: zaplecze utrzymania toru. Od strony toru łukowa krawędź z lampami; na wierzchu tor suwnicy bramowej, zapas
    cewek i kabla na bębnach, transformatory, szafy, stanowisko wozów. Stoi tylko w przęsłach, w których szyna leży na osi, więc zwęża pusty pas posadzki."""
    x0, x1, z = -900.0, 900.0, PZ; r = 120.0; c = lambda cx, cy, a0: [(cx + r * math.cos(a), cy + r * math.sin(a)) for a in np.linspace(a0, a0 + math.pi / 2, 7)]
    P = np.array([*c(x1 - r, PY1 - r, 0), *c(x0 + r, PY1 - r, math.pi / 2), *c(x0 + r, PY0 + r, math.pi), *c(x1 - r, PY0 + r, 1.5 * math.pi)]); pr = [(0, DNO, KOSC), (0, DNO + 10, GRA), (-14, DNO + 14, GRA), (-14, z - 26, MOS), (0, z - 22, PORC), (3, z - 6, MOS), (0, z, MOS), (-9, z + .3, FARBA_Z), (-15, z + .3, KAMIEN_J)]
    siec_ku(np.stack([np.column_stack([odsun(P, -d), np.full(len(P), h)]) for d, h, _ in pr], 1), lambda i, j: pr[j][2], lambda q: np.column_stack([q[:, 0] * .3, q[:, 1] - (PY0 + PY1) / 2, 0 * q[:, 0] + 260]), zu=True, kat=26); wielobok(np.column_stack([odsun(P, 15), np.full(len(P), z + .3)]), KAMIEN_J, (0, 0, 1))
    F = bok(PY0 + 14, -1)
    for x in np.arange(x0 + 160, x1 - 150, 118.25): F.kostka(x - 40, x + 40, DNO + 18, z - 30, 0, 5, TECHN_J if round(x) % 3 else KOSC, 2); F.kostka(x + 54, x + 64, DNO + 26, z - 34, 0, 7, CIEPLO_S, 1)
    for x in (-620.0, -140.0, 340.0, 760.0): reflektor((x, PY0 - 40, DNO + 60), (0, -.6, -.5), 500)
    for x in (x0 + 210, 120.0):                                              # schody na posadzkę
        for i in range(8): kostka(x, x + 60, PY0 - 6 - i * 9, PY0 + 8, DNO, z - (i + 1) * 74 / 9, KOSC, 0)
    porecz([(x0 + 280, PY0 + 10), (110, PY0 + 10)], z, 3.0, 24, SAT, False); porecz([(190, PY0 + 10), (x1 - 130, PY0 + 10)], z, 3.0, 24, SAT, False)
    # suwnica bramowa na dwóch szynach: przenosi cewki z wozów na regał
    for y in (1420.0, 2060.0): kostka(x0 + 130, x1 - 130, y - 5, y + 5, z, z + 5, SAT)
    X_ = -330.0
    for y, s in ((1420.0, -1), (2060.0, 1)):
        for d in (-1, 1): R.rura([(X_ + d * 74, y, z + 20), (X_ + d * 44, y, z + 150), (X_ + d * 26, y, z + 246)], [15, 13, 12], PORC, 8, (False, False)); kostka(X_ + d * 74 - 26, X_ + d * 74 + 26, y - 15, y + 15, z + 4, z + 24, ZOLTY, 4, True)
    t = np.linspace(-1, 1, 9); sp = [(1740 + 372 * q, z + 262 - 26 * (1 - q * q) * 0 - 24 * (q * q) ** 1.5) for q in t]; pletwa([*sp, (2126, z + 262), (2112, z + 292), (1368, z + 292), (1354, z + 262)], X_, 62, PORC, KOSC); [czolo(X_ + s * 31.4, s).kreska([(q[0], q[1] + 9) for q in sp], 4, 1.6, MOS) for s in (1, -1)]
    kostka(X_ - 40, X_ + 40, 1650, 1730, z + 292, z + 322, TECHN_J, 6); kostka(X_ - 26, X_ + 26, 1660, 1720, z + 226, z + 250, ZOLTY, 4, True); [rura_p([(X_ + a, 1690 + b, z + 228), (X_ + a * .7, 1690 + b * .7, z + 150)], 1.8, GRA, 4) for a in (-18, 18) for b in (-14, 14)]; kostka(X_ - 46, X_ + 46, 1650, 1730, z + 118, z + 150, MIEDZ, 7, True); reflektor((X_, 1690, z + 220), (0, 0, -1), 700)
    # regał z zapasowymi cewkami
    for x in (-60.0, 90.0, 240.0): [kostka(x - 6, x + 6, y - 6, y + 6, z, z + 172, KOSC, 1) for y in (1560, 1900)]
    for h in (4, 62, 120): kostka(-66, 246, 1552, 1908, z + h, z + h + 6, KOSC, 0, True); [kostka(x - 48, x + 48, y - 32, y + 32, z + h + 6, z + h + 34, MIEDZ if (k + h) % 3 else TECHN_J, 5) for k, (x, y) in enumerate(((15, 1610), (165, 1610), (15, 1730), (165, 1730), (15, 1850), (165, 1850))) if (k * 7 + h) % 5]
    # bębny kabla, transformatory, wozy przy krawędzi
    for i, (x, y, r_, m) in enumerate(((-700, 1560, 44, TYT), (-600, 1560, 44, MIEDZ), (-700, 1690, 34, TYT), (-610, 1690, 34, TYT))): _beben(x, y, z, r_, 62, m)
    for x in (430.0, 610.0):
        kostka(x - 62, x + 62, 1600, 1780, z, z + 14, KOSC, 4); kostka(x - 52, x + 52, 1612, 1768, z + 14, z + 104, PORC, 8); [kostka(x + s * 52, x + s * 66, 1622 + i * 24, 1636 + i * 24, z + 24, z + 94, TECHN_J, 0, True) for s in (1, -1) for i in range(6)]; [R.toczenie((x, y, z + 104), (0, 0, 1), [(0, 10, PORC), (9, 6, PORC), (13, 11, PORC), (22, 6, PORC), (26, 10, PORC), (38, 4, MOS), (44, 0, MOS)], PORC, 9) for y in (1650, 1690, 1730)]
    pole_z(380, 660, 1560, 1566, z + .8, FARBA_Z); pole_z(380, 660, 1810, 1816, z + .8, FARBA_Z); woz_inspekcji(700, 1320, z); woz_cysterna(-420, 1310, z + 2); woz_sieciowy(560, 1960, z)
    # rząd szaf wzdłuż tylnej krawędzi, przerwany dwoma przejściami; nad nim latarnie
    G_ = bok(2239.6, -1)
    for i, x in enumerate(np.arange(x0 + 170, x1 - 160, 84.0)):
        if i in (5, 6, 13): continue
        hh = 96.0 if i % 4 else 128.0; kostka(x - 36, x + 36, 2240, 2320, z, z + hh, (PORC, TECHN_J, KOSC)[i % 3], 5); G_.plyta([(x - 26, z + 14), (x + 26, z + 14), (x + 26, z + hh - 34), (x - 26, z + hh - 34)], .2, w.vent if i % 2 else TECHN); G_.kostka(x - 24, x - 8, z + hh - 24, z + hh - 18, 0, 1, TURKUS_S if i % 5 else BURSZTYN)
    for x in (-560.0, -90.0, 380.0, 800.0): R.toczenie((x, 2400, z), (0, 0, 1), [(0, 0, KOSC), (0, 12, KOSC), (6, 8, PORC), (120, 5, MOS), (124, 5, PORC)], PORC, 8, 40); rura_p([(x, 2400, z + 122), (x, 2370, z + 142), (x, 2330, z + 146)], [5, 4, 4], PORC, 6); kostka(x - 14, x + 14, 2300, 2338, z + 140, z + 150, PORC, 3, True); pole = [(x - 10, 2304, z + 139.6), (x + 10, 2304, z + 139.6), (x + 10, 2334, z + 139.6), (x - 10, 2334, z + 139.6)]; R.dodaj(pole, [(3, 2, 1, 0)], K(CIEPLO)); reflektor((x, 2318, z + 134), (0, -.25, -1), 1500)
    return zbierz_bufor('peron techniczny')


# ── Koniec tunelu TN przy innym otoczeniu ──
def pelny_obrys():
    """Cały przekrój tunelu TN razem z wnękami, przeciwnie do zegara patrząc wzdłuż +x (y w lewo): do otworów w ścianach komór i Bramy."""
    k = obrys_k(); k = k[::-1]; y = np.linspace(0, 2799.9, 26); m, _ = SM.luk(y); m = m * (-1, 1); return np.concatenate([[(-2560, DNO), (TYL, DNO), (TYL, NAD), (SC, NAD)], k[::-1][1:], m[1:], [(-2795, SM.Z0 - 10), (-2700, SM.Z0 - 176)]])


def zamkniecie():
    """Ściana na granicy z nawą Akweduktu (przekrój ±2660, strop 834): zasłania różnicę przekrojów z obu stron, z porcelanową opaską."""
    zew = np.array([(-2860, DNO - 10), (SC + 90, DNO - 10), (SC + 90, 870), (-2860, 870)], float); t = np.linspace(0, math.pi, 41); W = np.column_stack([2600 * np.sign(np.cos(t)) * np.abs(np.cos(t)) ** (2 / 3.4), -260 + 1000 * np.maximum(np.sin(t), 0) ** (2 / 3.4)]); otw = np.concatenate([[(-2600, DNO - 9), (2600, DNO - 9)], W])
    for zn in (-1, 1): F = czolo(zn * 9.0, zn); F.plyta(zew, 0, KOSC, [otw]); F.pas(W, [(-70, 0, PORC), (-70, 10, PORC), (-22, 18, MOS), (-16, 16, ZLOTO), (-4, 14, MOS), (0, 12, MOS), (0, -9, MOS)] if zn > 0 else [(-70, 0, PORC), (-70, 10, PORC), (-22, 18, MOS), (-16, 16, ZLOTO), (-4, 14, MOS), (0, 12, MOS), (0, -9, MOS)], False, 24)
    return zbierz_bufor('zamknięcie tunelu TN')
