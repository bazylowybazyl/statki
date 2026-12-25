# RURY JEDNEGO TORU (946 m): zjazd z portalu i tunel boczny PORTU. Jeden przekrój i jeden kołnierz na styku, cztery wnętrza:
#   rura-a       siedem żeber na kawałek, proste lamele                rura-b       lamele falują, trzy żebra
# Świeci tylko środkowe żebro, raz na 946 m: gęstszy rytm światła przy 14 km/s migałby w takt klatek.
#   rura-port    pod stocznią R01: bruzda z rurami mediów i kładką     rura-arkada  od strony kanału okna na nawę rampy powrotu
#   rura-port-grodz  gródź przejścia poprzecznego w obu ścianach       rura-port-szafy  szafy rozdzielni, puste pole z drzwiami, tarcze świateł
#   rura-b-przejscie jak `rura-b`, z drzwiami do przejścia i znakiem drogi ucieczki      (która stoi gdzie, mówi odmiana z układu)
#   rura-kolejki mała rura jednego pasa (±250), druga odmiana kończy się wrotami śluzy
# Osie: zero na osi szyny, h prostopadle; część gnie się razem z szyną, więc wszystko długie ma podział co 118 m.
import numpy as np
import rura_obrys as RO
from narz_lewa import *
from obudowa import Obudowa

X = POL / 2                                          # pół kawałka: 473 m
U_LAM = (0.0, .155, .305, .43, .60, .735, .885, 1.0)      # granice lameli po obwodzie: 0 cokół, ok. .5 naroże, 1 klucz
FALA = (0, .012, -.014, 0, 0, .020, -.016, 0)        # o ile granica przesuwa się w środku kawałka
def _zwis(u): return 4 + 13 * np.clip(np.abs(np.asarray(u) - .52) / .16 - .5, 0, 1)      # w narożu 4 m, na ścianie i w kluczu do 17
OB = Obudowa(RO.polowa(120)[2:], U_LAM, _zwis, fala=FALA)
BARWY = (KOSC, PORC, KOSC, PORC, STROP_L, STROP_L, STROP_L)
SWIATLA = {1: MOS, 4: CIEPLO, 6: DZIEN_L}
na_obrysie = OB.pkt
def lamele(xs, s, fala=0.0, od_u=0, swiatla=SWIATLA): OB.lamele(xs, s, BARWY, swiatla, fala, od=od_u, koniec=False)


def klucz(xs, m=DZIEN_L):
    """Świetlik w kluczu: spokojna wstęga dzienna między mosiężnymi listwami."""
    for s in (1, -1): pr = [(0, 744, m), (s * 21, 744, GRA), (s * 21, 738, MOS), (s * 27, 736, GRA), (s * 27, 746, GRA)]; profil_x(pr, xs, (0, -s * .02, -1), 10)


def zebro(x, sz=26.0, h=30.0, m=ZLOTO):
    """Żebro na całym obwodzie nad posadzką; w narożu cieńsze, żeby nie weszło w skrajnię."""
    for s in (1, -1): OB.zebro(x, sz, h, m, s)


def podloga(xs, dno=RO.DNO):
    """Posadzka: wąski pas tafli przy klindze, dalej matowa droga wozów, turkusowa linia przy cokole; na skosie cokołu porcelanowe płyty, oprawa i jedna żaluzja."""
    for s in (1, -1):
        pr = [(470 if s < 0 else 490, dno, TAFLA), (556, dno, MOS), (559, dno, KAMIEN), (724, dno, MOS), (728, dno + .4, TURKUS), (733, dno + .4, GRA), (738, dno, TYT), (800, dno, GRA), (836, dno + 6, PORC), (1030, -534, MOS), (1036, -528, POKLAD), (1052, -520, POKLAD), (1108, -520, KOSC), (float(na_obrysie(0.0)[0][0]), -455, KOSC)]
        profil_x([(s * y, h, m) for y, h, m in pr], xs, lambda q: np.stack([0 * q[:, 0], -.6 * q[:, 1], 0 * q[:, 0] + 700], 1), 20)
        F = Lico((0, s * 836, dno + 6), (1, 0, 0), (0, s * 194, 150), (0, -s * 150, 194)); n = 8
        for i in range(n):
            x = -X + (i + .5) * 2 * X / n
            if i % 4 == 1: F.kostka(x - 8, x + 8, 20, 60, 0, 4, KOSC, 1); F.kostka(x - 5, x + 5, 22, 46, 4, 4.6, w.soft); F.kostka(x - 10, x + 10, 64, 67, 0, 9, MOS, 1)
            elif i % 4 == 3: F.kostka(x - 42, x + 42, 66, 150, 0, 3, KOSC, 2); [F.kostka(x - 36, x + 36, 72 + k * 13, 80 + k * 13, 3, 6, TECHN_J, 1) for k in range(6)]
            else: F.kostka(x - 52, x + 52, 62, 154, 0, 2.6, PORC if i % 2 else KOSC, 3); F.kostka(x - 52, x + 52, 156, 159, 0, 3.4, MOS)
        for x in np.arange(-X + 59.125, X, 118.25): pole_z(x - 26, x + 26, s * 638, s * 643, dno + .5, FARBA)      # oś drogi wozów
        for y, h in ((1070, 8), (1086, 7)): rura_x(s * y, -520 + h, h - 1, MOS if h == 8 else TYT, xs, 5)
        for h in (1.2, 2.3): R.dodaj([(-X, s * 1034, -528 + h), (X, s * 1034, -528 + h), (X, s * 1034, -528 + h + .4), (-X, s * 1034, -528 + h + .4)][::-s], [(0, 1, 2, 3)], K(SAT))


def kolnierz(obudowa=True):
    """Styk z sąsiadem: pierścień zachodzący metr dalej, a z zewnątrz ścianka i obudowa rury (widać ją, gdy kawałek wystaje w komorę).
    Boki obudowy są proste na 1177 m: bruzda pod portem sięga do 1171."""
    P = RO.caly(22); N = obrys_n(P)
    for zn in (-1, 1): pierscien(P[2:-2], zn * X, [(q * zn, h, m) for q, h, m in ((-15, 0, KOSC), (-15, 7, PORC), (-5, 9, MOS), (1, 9, MOS), (1, 0, MOS))][::1], srodek=(0, 40), N=N[2:-2])
    if not obudowa: return
    t = np.linspace(-math.pi / 2, math.pi / 2, 15); Z_ = np.column_stack([1178 * np.maximum(np.cos(t), 0) ** (2 / 7), 40 + 738 * np.sign(np.sin(t)) * np.abs(np.sin(t)) ** (2 / 7)]); Z_ = np.concatenate([[(0, -697), (900, -697), (1090, -664), (1177, -580)], Z_[Z_[:, 1] > -480]]); Z_[:, 0] = np.where((Z_[:, 1] > -590) & (Z_[:, 1] < 470), 1177.0, Z_[:, 0]); Z_ = np.concatenate([Z_, Z_[::-1][1:-1] * (-1, 1)]); xs = np.linspace(-X, X, 5)
    siec_ku(wzdluz_x(Z_, xs), lambda i, j: TECHN if (i + j // 3) % 2 else TYT, lambda q: np.stack([0 * q[:, 0], q[:, 1], q[:, 2] - 40], 1), zv=True, kat=30)
    W = np.concatenate([P, [(-60, -690), (60, -690)]]); k = len(W); a = np.arctan2(W[:, 1] - 40, W[:, 0]); Zi = np.stack([np.interp(a, np.sort(np.arctan2(Z_[:, 1] - 40, Z_[:, 0])), Z_[np.argsort(np.arctan2(Z_[:, 1] - 40, Z_[:, 0]))][:, j], period=2 * math.pi) for j in (0, 1)], 1)
    for zn in (-1, 1): siec_ku(np.stack([np.column_stack([np.full(k, zn * (X + .5)), W]), np.column_stack([np.full(k, zn * (X + .5)), W + (Zi - W) * .5]), np.column_stack([np.full(k, zn * (X + .5)), Zi])], 1), lambda i, j: PORC if j == 0 else MOS, (zn, 0, 0), zu=True, kat=20)


def _xs(n): return np.linspace(-X, X, n + 1)


def rura_a():
    xs = _xs(8); podloga(xs); klucz(xs); [lamele(xs, s) for s in (1, -1)]; zebro(0.0, 34, 34); [zebro(x, 15, 20, MOS) for x in (-354.75, -236.5, -118.25, 118.25, 236.5, 354.75)]; kolnierz(); return zbierz_bufor('rura a')


def rura_b(przejscie=False):
    xs = _xs(16); podloga(_xs(8)); klucz(xs); [lamele(xs, s, 1.0) for s in (1, -1)]; zebro(0.0, 34, 34); [zebro(x, 9, 12, MOS) for x in (-236.5, 236.5)]
    for s in (1, -1):                                                        # na dolnej lameli pola żaluzji i skrzynki sterowania cewek
        for i in range(8):
            x = -X + (i + .5) * 2 * X / 8; p, n = na_obrysie(np.array((.045, .115))); q = p + n * 5; F = Lico((0, s * q[0, 0], q[0, 1]), (1, 0, 0), (0, s * (q[1, 0] - q[0, 0]), q[1, 1] - q[0, 1]), (0, s * n[0, 0], n[0, 1]))
            if i % 2 == (s > 0) and abs(x) > 60 and not (przejscie and abs(x - 118) < 180): F.kostka(x - 34, x + 34, 0, 44, 0, 4, KOSC, 2); [F.kostka(x - 29, x + 29, 5 + k * 9, 11 + k * 9, 4, 7, TECHN_J, 1) for k in range(4)]; F.kostka(x + 40, x + 46, 4, 30, 0, 5, TECHN, 1); F.kostka(x + 41, x + 45, 24, 27, 5, 5.6, BURSZTYN)
        if przejscie:                                                        # drzwi do przejścia poprzecznego i znak drogi ucieczki
            F = bok(s * 1112, -s); F.kostka(56, 180, -500, -286, -10, 14, PORC, 9); F.kostka(70, 166, -498, -308, 14, 17, TECHN_J, 4); F.kostka(116.5, 119.5, -498, -308, 17, 19, MOS); F.kostka(84, 152, -300, -293, 0, 20, BURSZTYN, 2); kinkiet(F, 214, -330, 1300, sz=9); kinkiet(F, 22, -330, 1300, sz=9)
            F.kostka(-150, -10, -330, -288, 0, 8, KOSC, 4); F.kostka(-146, -14, -326, -292, 8, 9, GLEBIA); F.kostka(-104, -56, -313, -305, 9, 10, TURKUS_S); [F.kreska([(-80 + d * 40, -321), (-80 + d * 54, -309), (-80 + d * 40, -297)][::d], 4, 1.2, TURKUS_S, 9) for d in (1, -1)]
    kolnierz(); return zbierz_bufor('rura b')


YT = 1171.0                                          # tył bruzdy w rurze pod portem
def _bruzda(xs, s, y0, h0, y1, h1):
    lamele(xs, s, od_u=3, swiatla={4: CIEPLO, 6: DZIEN_L})
    profil_x([(s * y0, h0, MOS), (s * (y0 + 4), h0 + 8, GLEBIA), (s * YT, h0 + 12, TECHN), (s * YT, h1 - 40, GRA), (s * (YT - 6), h1 - 34, CIEPLO_S), (s * (YT - 40), h1 - 26, GRA), (s * y1, h1 - 26, MOS), (s * y1, h1 + 2, MOS)], xs, lambda q, s=s: np.stack([0 * q[:, 0], 0 * q[:, 0] - s, 0 * q[:, 0]], 1), 15)


def _kladka(s, a, b):
    kostka(a, b, s * 1062, s * YT, -160, -150, POKLAD); kostka(a, b, s * 1058, s * 1064, -164, -148, MOS); xs = (a, b)
    for h in (2, 4, 6): R.dodaj([(a, s * 1061, -148 + h), (b, s * 1061, -148 + h), (b, s * 1061, -147.4 + h), (a, s * 1061, -147.4 + h)][::-s], [(0, 1, 2, 3)], K(SAT))


def _media(s, a, b, h0, h1, zebra=True):
    """Rury mediów stoczni na odcinku a…b: trzy pod kładką, jedna nad nią; wręgi co 236 m, obejmy przy nich."""
    for y, h, r, m in ((1130, -396, 32, PORC), (1138, -318, 22, KOSC), (1144, -258, 15, TYT), (1138, 74, 24, PORC)): rura_x(s * y, h, r, m, np.linspace(a, b, max(2, round((b - a) / 118.25) + 1)), 8); [rura_x(s * y, h, r + 3, MOS, (x - 5, x + 5), 8) for x in np.arange(a + 118.25, b - 10, 236.5)]
    if zebra: [kostka(x - 9, x + 9, s * 1086, s * YT, h0 + 12, h1 - 30, KOSC, 4) for x in np.arange(a + 59.125, b, 236.5)]


def _wezel_grodzi(s, h0, h1, napis, x=236.5):
    """Gródź przejścia poprzecznego w ścianie rury: gruba porcelanowa rama z oprawami po bokach, skrzydła z pasami ostrzegawczymi, podest."""
    F = Lico((x, s * (YT - 34), 0), (1, 0, 0), (0, 0, 1), (0, -s, 0)); t = -150.0; q = np.array([(-86, t), (86, t), (86, 58), (54, 92), (-54, 92), (-86, 58)], float); F.plyta([(-170, h0 + 14), (170, h0 + 14), (170, h1 - 30), (-170, h1 - 30)], 0, PORC, [q]); [F.kostka(*sorted((u, u + zn * 14)), h0 + 14, h1 - 30, -30, 12, KOSC, 4) for u, zn in ((-184, 1), (184, -1))]
    F.pas(q, [(-24, 0, KOSC), (-24, 16, PORC), (-8, 20, MOS), (-3, 18, GRA), (0, 12, GRA), (0, -12, GRA)]); F.plyta(q, -12, TECHN)
    for k in (1, -1):
        a, b = sorted((k * 3, k * 78)); F.kostka(a, b, t + 3, 50, -12, -4, KOSC, 4); [F.kostka(a + 9, b - 9, t + 40 + i * 52, t + 84 + i * 52, -4, 0, TECHN_J, 3) for i in range(3)]; kinkiet(F, k * 128, -40, 1300, sz=9)
        for i in range(3): u = k * (16 + i * 22); F.plyta(np.array([(u - 8, t + 6), (u + 1, t + 6), (u + 9, t + 26), (u, t + 26)]), -3.4, ZOLTY)
    F.kostka(-62, 62, 108, 140, 0, 8, KOSC, 3); F.napis(napis, 0, 124, 22, MOS, 10); F.kostka(-40, 40, 98, 103, 0, 14, BURSZTYN, 2); kostka(x - 184, x + 184, s * 1056, s * (YT - 34), -166, -150, KOSC, 3, True); kostka(x - 184, x + 184, s * 1053, s * 1059, -170, -147, ZOLTY, 1, True)
    F.kostka(-150, -20, h0 + 40, h0 + 150, 0, 6, KOSC, 4); [F.kostka(-140, -30, h0 + 50 + i * 16, h0 + 60 + i * 16, 6, 11, TECHN_J, 1) for i in range(6)]; F.kostka(30, 140, h0 + 40, h0 + 150, 0, 9, TECHN_J, 4); F.kostka(40, 76, h0 + 126, h0 + 134, 9, 10, TURKUS_S)


def _szafa_rury(s, x, wys=168.0, m=TECHN_J, stan=TURKUS_S):
    kostka(x - 30, x + 30, s * 1118, s * YT, -150, -150 + wys, m, 5); F = bok(s * 1117.4, -s); [F.kostka(x - 23, x + 23, -140 + i * 19, -128 + i * 19, 0, 3, TECHN, 1) for i in range(4)]; F.kostka(x - 22, x + 2, -150 + wys - 26, -150 + wys - 19, 0, 1.4, stan)


def rura_port(odmiana=0):
    """Pod stocznią: dolne pasy ścian to otwarta bruzda z rurami mediów i kładką; odmiana 1 ma gródź przejścia, odmiana 2 szafy rozdzielni, puste pole i światła."""
    xs = _xs(8); podloga(xs); klucz(xs); u0, u1 = U_LAM[0], U_LAM[3]; (y0, h0), (y1, h1) = na_obrysie(np.array((u0, u1)))[0]
    for s in (1, -1):
        _bruzda(xs, s, y0, h0, y1, h1); F = bok(s * (YT - .5), -s)
        if odmiana == 0:
            _media(s, -X, X, h0, h1); _kladka(s, -X, X); _szafa_rury(s, 177.4 * s, 120.0)
        elif odmiana == 1:
            for a, b in ((-X, 52), (421, X)): _media(s, a, b, h0, h1); _kladka(s, a, b)
            _wezel_grodzi(s, h0, h1, 'H' if s > 0 else 'A')
        else:
            _kladka(s, -X, X); _media(s, -X, -160, h0, h1); kostka(-168, -150, s * 1080, s * YT, h0 + 12, h1 - 30, PORC, 5)
            if s > 0: [_szafa_rury(s, 20 + i * 68, 214.0 if i % 2 else 176.0, KOSC if i % 2 else TECHN_J, BURSZTYN if i == 3 else TURKUS_S) for i in range(5)]; kostka(-20, 330, s * 1120, s * 1150, 96, 106, KOSC, 2, True); [rura_p([(20 + i * 68, s * 1140, 40), (20 + i * 68, s * 1136, 100)], 5, TYT, 5) for i in range(5)]; kinkiet(F, 420, -60, 900, sz=9)
            else: F.kostka(40, 150, -150, 24, 0, 12, PORC, 6); F.kostka(50, 140, -148, 10, 12, 15, TECHN_J, 3); F.kostka(60, 130, 32, 39, 0, 12, BURSZTYN, 2); kinkiet(F, 210, -30, 1100, sz=9); F.kostka(300, 400, -130, -40, 0, 5, KOSC, 4); [F.kostka(308, 392, -122 + i * 13, -114 + i * 13, 5, 9, TECHN_J, 1) for i in range(6)]
            G_ = czolo(236.5, -1); G_.kostka(s * 1112 - 26, s * 1112 + 26, 150, 246, 0, 12, TYT, 6); [G_.krazek(s * 1112, 176 + i * 22, [(8, 12, MOS), (6.6, 14, m), (0, 14, m)], 10) for i, m in enumerate((ZIELEN, (.05, .045, .03, 0.0), (.06, .008, .006, 0.0)))]
        reflektor((-354.75, s * 1090, -170), (0, s * .6, -1), 420); reflektor((354.75, s * 1090, -170), (0, s * .6, -1), 420)
    zebro(0.0, 34, 34); [zebro(x, 9, 12, MOS) for x in ((-236.5,) if odmiana == 1 else (-236.5, 236.5))]; kolnierz(); return zbierz_bufor(f'rura port {odmiana}')


POLKA = -312.0                                       # 8 m pod tarasem nawy (`styk_nawy.taras`), który zaczyna się tuż dalej
def _polka_za_oknami(xs):
    """Parapet i pas posadzki za oknami, po stronie nawy: niski mur i półka, która łączy rurę z tarasem nawy także tam, gdzie obie drogi już się schodzą."""
    y = -1180.0; profil_x([(-1130, -459.5, KOSC), (y, -459.5, KOSC), (y, POLKA - 44, GRA), (y - 1, POLKA - 36, CIEPLO_S), (y - 1, POLKA - 28, GRA), (y, POLKA - 20, MOS), (y, POLKA - 12, PORC), (y - 5, POLKA, KAMIEN_J), (y - 40, POLKA, KAMIEN), (y - 184, POLKA, KAMIEN)], xs, (0, .6, 1), 15)
    F = bok(y, 1); [F.kostka(x - 48, x + 48, -452, POLKA - 54, 0, 5, TECHN_J if i % 2 else PORC, 3) for i, x in enumerate(np.arange(-X + 59.125, X, 118.25))]
    for x in np.arange(-X + 59.125, X, 118.25): pole_z(x - 11, x + 11, y - 22, y - 17, POLKA + .4, CIEPLO)
    for x in (-354.75, -118.25, 118.25, 354.75): reflektor((x, y - 60, POLKA + 210), (0, .25, -1), 1300)      # światło galerii: bez niego za szkłem byłoby czarno
    porecz([(-X, y - 8), (X, y - 8)], POLKA, 5.0, 24, SAT, False)


def rura_arkada():
    """Od strony kanału cztery wielkie okna na nawę, którą wraca rampa; między nimi pełne filary z żebrem."""
    xs = _xs(8); podloga(xs); klucz(xs); lamele(xs, 1); dl = 2 * X / 4; (y0, h0), (y1, h1) = na_obrysie(np.array((.02, U_LAM[4])))[0]
    lamele(xs, -1, od_u=4); F = Lico((0, -1132, 0), (1, 0, 0), (0, 0, 1), (0, 1, 0)); hs, ht = h0 + 30, 560.0; otw = [brama_obrys(-X + i * dl + 34, -X + (i + 1) * dl - 34, hs, 300.0, ht - 300.0, 16) for i in range(4)]
    F.plyta([(-X, h0 - 6), (X, h0 - 6), (X, 640), (-X, 640)], 0, KOSC, otw); q1 = na_obrysie(np.array((U_LAM[4],)))[0][0]; profil_x([(-1132, 590, MOS), (-1120, 596, CIEPLO), (-1108, 600, PORC), *[(-float(a), float(b) - 3, PORC) for a, b in na_obrysie(np.linspace(OB.u_dla(h=606.0), U_LAM[4], 7))[0]], *[(-float(a), float(b) + 7, PORC) for a, b in na_obrysie(np.array((U_LAM[4] + .025,)))[0]]], xs, (0, 1, -.4), 15)      # ostatni punkt wchodzi za lamelę: na styku nie ma szpary
    profil_x([(-1100, -520.5, KOSC), (-1136, -520.5, KOSC), (-1136, -478, KOSC)], xs, (0, .6, 1), 10); _polka_za_oknami(xs)      # spód ściany z oknami: tam, gdzie w innych rurach zaczyna się dolna lamela
    for q in otw:
        F.pas(np.concatenate([q[1:], q[:1]]), [(-26, 0, PORC), (-26, 12, PORC), (-10, 20, MOS), (-5, 18, ZLOTO), (0, 14, GRA), (0, -44, KOSC)], False, 30); F.plyta(q, -24, w.galeria); u0_, u1_ = q[0, 0], q[1, 0]
        for k in range(1, 4): u = u0_ + (u1_ - u0_) * k / 4; F.kostka(u - 3, u + 3, hs, 300 + 260 * math.sqrt(max(0, 1 - ((u - (u0_ + u1_) / 2) / ((u1_ - u0_) / 2)) ** 2)), -30, -14, MOS, 1)
        for h in (-240, 0, 240): F.kostka(u0_, u1_, h - 3, h + 3, -30, -12, PORC, 1)
        F.kostka(u0_ - 20, u1_ + 20, hs - 26, hs - 4, 0, 26, PORC, 5)
    zebro(0.0, 34, 34); kolnierz(False); return zbierz_bufor('rura arkada')


# ── Poziomy średni i daleki: ta sama skorupa z rzadszego obrysu, linie światła i środkowe żebro; podział wzdłuż toru zostaje, bo rura się gnie ──
def daleka(p, odmiana='b'):
    n, st = ((13, 8), (5, 4))[p - 1]; xs = _xs(st); u = np.linspace(0, 1, n + 1); q, no = na_obrysie(u); q = q + no * 6; m = [KOSC, PORC, STROP_L]
    for s in (1, -1):
        siec_ku(wzdluz_x(q * (s, 1), xs), lambda i, j: TECHN_J if odmiana == 'port' and u[j] < .40 else m[0 if u[j] < .3 else 1 if u[j] < .6 else 2], do_osi(40.0), kat=40)
        profil_x([(s * 480, RO.DNO, TAFLA), (s * 760, RO.DNO, KOSC), (s * 1052, -520, KOSC), (s * q[0, 0], q[0, 1], KOSC)], xs[::1 if p == 1 else 2], lambda w_: np.stack([0 * w_[:, 0], -.6 * w_[:, 1], 0 * w_[:, 0] + 700], 1), 20); pasek_x(xs[::1 if p == 1 else 2], (s * 727, RO.DNO + .8), (s * 734, RO.DNO + .8), TURKUS, (0, 0, 1))
        for ug, mm, sz in ((U_LAM[1], CIEPLO, .0022 * p), (U_LAM[4], CIEPLO, .0022 * p), (U_LAM[6], DZIEN_L, .0018 * p)):      # tyle, ile widać z uskoku w pełnym modelu
            if p == 2 and ug == U_LAM[1]: continue
            a, b = ((v + nn * 14) * (s, 1) for v, nn in (na_obrysie(ug - sz), na_obrysie(ug + sz))); pasek_x(xs[::1 if p == 1 else 2], a, b, mm, (0, -s, -.2))
        if p == 1: OB.zebro(0.0, 34, 34, ZLOTO, s, n=12, prof=[(-34, 0, KOSC), (-12, 1, ZLOTO), (12, 1, KOSC), (34, 0, KOSC)])
        else: OB.zebro(0.0, 34, 34, ZLOTO, s, n=4, prof=[(-14, 1, ZLOTO), (14, 1, ZLOTO)])
    pasek_x(xs[::1 if p == 1 else 2], (-21, 742), (21, 742), DZIEN_L, (0, 0, -1)); return zbierz_bufor(f'rura {odmiana} poziom {p}')


def mala_daleka(p):
    xs = _xs(8 if p == 1 else 4); Q = _maly(3 if p == 1 else 2)
    for s in (1, -1): siec_ku(wzdluz_x(Q * (s, 1), xs), lambda i, j: TAFLA if j == 0 else KOSC if j < 3 else PORC, do_osi(-120.0), kat=30); pasek_yz(xs[::1 if p == 1 else 2], s * (KY - 2), -300, 8, CIEPLO, s)
    pasek_x(xs[::1 if p == 1 else 2], (-10, KG - 1), (10, KG - 1), DZIEN_L, (0, 0, -1)); return zbierz_bufor(f'mała rura poziom {p}')


# ── Rura kolejki ──
KY, KD, KG = 214.0, -388.0, 128.0                    # światło ±214, posadzka i strop [m od osi małej szyny]; liniowiec na platformie ma ±172 i +25
def _maly(n=8):
    a = np.linspace(0, math.pi / 2, n); r = 74.0; return np.array([(118, KD), (KY - 26, KD), (KY, KD + 30), *[(KY - r + r * math.cos(t), KG - r + r * math.sin(t)) for t in a], (0, KG)])


def rura_kolejki(wrota=False):
    xs = _xs(16); Q = _maly(); m = [TAFLA, GRA, KOSC, PORC, PORC, PORC, PORC, STROP_L, STROP_L, STROP_L, STROP_L, STROP_L]
    for s in (1, -1):
        siec_ku(wzdluz_x(Q * (s, 1), xs), lambda i, j: m[j], do_osi(-120.0), kat=30)
        for y, h, a, mm in ((KY - .8, -300, 6, CIEPLO), (KY - .8, -308, 3, MOS), (KY - .8, 0, 3, MOS)): pasek_yz(xs, s * y, h, a, mm, s)
        pasek_x(xs, (s * 176, KD + .5), (s * 181, KD + .5), TURKUS, (0, 0, 1)); rura_x(s * (KY - 10), -352, 8, TYT, xs, 5)
    pasek_x(xs, (-9, KG - .8), (9, KG - .8), DZIEN_L, (0, 0, -1))
    for x in np.linspace(-X, X, 9)[:-1] + X / 8:
        for s in (1, -1): pierscien(Q[2:] * (s, 1), x, [(-8, 0, KOSC), (-8, 8, PORC), (-3, 10, CIEPLO_S), (3, 10, PORC), (8, 8, KOSC), (8, 0, KOSC)], srodek=(0, -120))
    # kołnierz i obudowa: poza rowem widać je w komorze
    Z_ = np.array([(248, KD - 6), (248, 60), (176, KG + 40), (-176, KG + 40), (-248, 60), (-248, KD - 6)], float); siec_ku(wzdluz_x(Z_, np.linspace(-X, X, 9)), lambda i, j: TECHN if (i + j) % 2 else TYT, lambda q: np.stack([0 * q[:, 0], q[:, 1], q[:, 2] + 120], 1), zv=True, kat=30)
    for zn in (-1, 1):
        F = czolo(zn * (X + .4), zn); w_ = np.concatenate([Q[1:], (Q[1:-1] * (-1, 1))[::-1]]); F.plyta(Z_[::-1] if np.cross(Z_[1] - Z_[0], Z_[2] - Z_[1]) < 0 else Z_, 0, PORC, [w_])
    if wrota: _sluza()
    return zbierz_bufor('rura kolejki' + (' z wrotami' if wrota else ''))


def pasek_yz(xs, y, h, g, m, s): siec_ku(np.stack([np.column_stack([xs, 0 * xs + y, 0 * xs + h - g / 2]), np.column_stack([xs, 0 * xs + y, 0 * xs + h + g / 2])], 1), m, (0, -s, 0))


def _sluza():
    """Koniec rury: wrota śluzy z dwóch skrzydeł, nad nimi bursztynowe lampy; za nimi jest już zajezdnia pod portem."""
    x = X - 26; F = czolo(x, -1); F.plyta([(-KY, KD), (KY, KD), (KY, KG), (-KY, KG)], 0, TECHN)
    for s in (1, -1):
        a, b = sorted((s * 6, s * (KY - 22))); F.kostka(a, b, KD + 6, 70, 0, 16, PORC, 5)
        for i in range(4): h = KD + 24 + i * 110; F.kostka(a + 12, b - 12, h, h + 88, 16, 20, TECHN_J, 3); F.plyta([(a + 22, h + 10), (b - 22, h + 10), (b - 22, h + 34), (a + 22, h + 34)], 20.6, w.vent)
        F.kostka(*sorted((s * 1, s * 6)), KD + 6, 70, 4, 18, ZLOTO); F.kostka(*sorted((s * (KY - 20), s * (KY - 4))), KD, 84, 0, 26, KOSC, 6)
        F.kostka(s * 120 - 26, s * 120 + 26, 88, 100, 0, 14, BURSZTYN, 3)
    F.kostka(-KY, KY, 74, 82, 0, 22, MOS, 3)
