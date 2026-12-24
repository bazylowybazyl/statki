# CZOŁO „BRAMA” · wszystkie wymiary w jednym miejscu. Metry, wysokości bezwzględne (Z jak w planie ringu, oś pasów bocznych −3600),
# X = 0 na krawędzi miasta, miasto po stronie x > 0, tor po stronie x < 0. To samo czoło w odbiciu osi X posłuży miastu, z którego się
# wylatuje, dlatego nazwy miejsc tu nie występują.
#
# KRAWĘDZIE są dwie i różnią się przekrojem miasta: B (przęsło 858, tor na −3600 wpada w środkowy portal) i A (przęsło 160: okręt wyjeżdża
# łukiem na wysokości 0, środkowy portal zamykają wrota, bok od kosmosu przyjmuje kręgosłup Grzbietu). Zmierzone na siatce miasta gry;
# nad dużą Ziemią i nad Planetą 21 krawędź A różni się o najwyżej 12 m. Wybiera ją `baza.KRAWEDZ_CZOLA` albo miejsce „koniec_a”.
import math
import numpy as np
import baza

KRAWEDZ = getattr(baza, 'KRAWEDZ_CZOLA', None) or ('A' if baza.S.miejsce == 'koniec_a' else 'B')
NA_A = KRAWEDZ == 'A'

Z_PASOW = -3600.0
# ── Przekrój miasta na krawędzi (kadłub z planu ringu, taras i ściana z nawierzchni) ──
KADLUB = ((-20500, -4100), (-21690, -2900), (-22100, -2050), (-22100, -842), (-6050, -842), (-1950, -842), (-1950, -2700), (1950, -2700), (1950, -842), (10600, -842), (11200, -1090), (11480, -1090), (11800, -1360), (11800, -2540),
          (10400, -3900), (8230, -3900), (7020, -4350), (-3100, -4350), (-5000, -5540), (-12920, -5540), (-18200, -4610))
Y_KIL = 12200.0                                      # kratownica stępki przemysłowej wystaje za burtę od Y 9784, Z −4105…−999
TARAS = -419.0                                       # grunt miasta od strony planety (Y od −2160 do −11000)
# Zagięcie tarasu i nawis dachu: wewnętrzny brzeg ściany od gruntu do czubka nawisu (y, z)
SCIANA_WEWN = ((-11000, -419), (-11560, -344), (-12060, -160), (-12550, 164), (-12860, 488), (-13100, 844), (-13290, 1258), (-13376, 1618), (-13411, 1951), (-13449, 3123), (-13494, 4474), (-13547, 6053), (-13591, 7403), (-13605, 7850), (-13100, 8160), (-10992, 8175), (-10790, 8250))
SCIANA_ZEWN = ((-10790, 8560), (-10860, 8640), (-21960, 8640), (-22100, 8600), (-22100, -842))
# Głowice na końcach półek: obrysy (y, z) od ściany dołem ku czubkowi i górą z powrotem, `P_…` — przesunięcie ich sterczyn (y, z) względem krawędzi B
NAWIS = ((-11080, 8178), (-10938, 8178), (-10738, 8245), (-10736, 8606), (-10832, 8648), (-11080, 8648)); P_NAWIS = (0, 0)
POLKA_G = ((-13530, 5462), (-13413, 5482), (-13218, 5536), (-13030, 5558), (-12835, 5573), (-12785, 5628), (-12784, 5815), (-12805, 5850), (-13355, 5908), (-13540, 5988)); P_POLKI_G = (0, 0)
POLKA_D = ((-12880, 408), (-12847, 450), (-12731, 605), (-12649, 684), (-12567, 755), (-12544, 803), (-12594, 890), (-12606, 902), (-12627, 902), (-12922, 751), (-13070, 738)); P_POLKI_D = (0, 0)
DY_ZAGIECIA = 0.0                                    # o ile bliżej kanału stoi pionowa ściana tarasu: za nią idą arkady i ogrody zagięcia
if NA_A:
    SCIANA_WEWN = ((-11000, -419), (-11560, -340), (-12060, -152), (-12550, 186), (-12865, 512), (-13060, 810), (-13246, 1240), (-13330, 1600), (-13366, 1981), (-13368, 3153), (-13371, 4326), (-13378, 5700), (-13386, 7257), (-13390, 7880), (-12880, 8196), (-10594, 8209), (-10380, 8286))
    SCIANA_ZEWN = ((-10380, 8600), (-10450, 8682), (-21960, 8682), (-22100, 8636), (-22100, -842))
    NAWIS = ((-10670, 8212), (-10527, 8212), (-10327, 8280), (-10325, 8648), (-10422, 8690), (-10670, 8690)); P_NAWIS = (411, 40)
    POLKA_G = ((-13385, 5490), (-13262, 5528), (-13142, 5582), (-13006, 5599), (-12868, 5609), (-12817, 5655), (-12811, 5846), (-12811, 5889), (-12833, 5917), (-13238, 5998), (-13385, 6096)); P_POLKI_G = (-27, 30)
    POLKA_D = ((-12930, 520), (-12893, 545), (-12803, 658), (-12735, 714), (-12677, 762), (-12645, 806), (-12685, 888), (-12700, 902), (-12725, 900), (-12957, 795), (-13070, 800)); P_POLKI_D = (-100, 0)
    DY_ZAGIECIA = 230.0
# ── Kanał miasta ──
KANAL = 1540.0; DNO_KANALU = -2700.0; Z_PYLONU = 1165.0     # pylony ścian kanału sięgają do |Y| = 1180
# ── Portale ──
X_PORTALU = -900.0                                   # lico bloku trzech portali
Y_GL, Z_GL, STRZALKA = 1006.0, -2896.0, 330.0        # pas główny: połowa światła, nasada łuku, strzałka
Y_BO, R_BO, Z_BO = 1550.0, 303.0, -3298.0            # pasy boczne: oś, promień łuku = połowa światła, nasada
PODLOGA = -4286.0                                    # posadzka przejazdu, jak pod klingą w tunelu
MUSZLA = (2800.0, 1075.0, -275.0, 2.7)                 # przekrój tunelu za portalami: półszerokość, wysokość, podstawa od osi pasów, wykładnik
Z_BLOKU = -1900.0                                    # wierzch bloku portali: wiszący ogród, za nim dno kanału
# ── Wielki łuk: siedem uskoków ──
ZS = 2050.0                                          # nasada łuku
PROMIENIE = (1950.0, 2180.0, 2410.0, 2640.0, 2960.0, 3190.0, 3420.0, 3650.0)
LICA = (-250.0, -600.0, -950.0, -1300.0, -1650.0, -2000.0, -2350.0)      # x lica uskoku między promieniem j a j + 1
Z_STOP = -6250.0                                     # spód filarów bramy (dolna arkada Akweduktu kończy się na −5992)
EKRAN_LUKU = 3                                       # w tym, szerszym uskoku biegnie łukowy pas haseł
def pas_uskoku(j): return (PROMIENIE[j] + (34 if j == EKRAN_LUKU else 66), PROMIENIE[j + 1] - (34 if j == EKRAN_LUKU else 62))      # okna albo ekran między żebrami
# ── Rozeta ──
R_ROZ, Z_ROZ, X_ROZ = 1130.0, 2840.0, -150.0
LUK_KANALU = (860.0, 760.0)                          # łuk pod rozetą: nasada i strzałka; wolny prześwit kanału do Z = 1600
# ── Wieże bramy ──
Y_WIEZY, S_WIEZY = 4475.0, 825.0                     # oś i połowa szerokości: |Y| od 3650 do 5300
# ── Ściana boczna: przęsła po 1000 m ──
PRZESLO = 1000.0
Y_SCIANY = 5300.0
PRZESEL_KOSMOS, PRZESEL_PLANETA = 6, 16              # środki co 1000 m od ±5800
Y_NAROZA_K, Y_NAROZA_P = 11300.0, -21300.0           # dalej wieże narożne
GZ0, GZ1, GZ2, GZ3 = -3950.0, -2650.0, -1950.0, -419.0      # gzymsy poziomów
EKRAN_SCIANY = (-2492.0, -2098.0)                    # pas haseł na ścianie: 394 m wysokości, od kosmosu 6000 m długości
KIL_K = ((3650, -5900), (5300, -5560), (8300, -5250), (10400, -4450), (11360, -4010), (12300, -2900))      # dolna krawędź ściany od kosmosu
KIL_P = ((-3650, -5900), (-5300, -5640), (-13000, -5640), (-18300, -4720), (-20600, -4220), (-21360, -4010), (-22160, -2500))      # do wież narożnych poniżej GZ0: wyżej wręgi wchodziłyby w podłogę arkady
# ── Przypory ──
PRZYPORY = ((8300.0, 1250.0), (11300.0, 150.0))      # |Y| i wierzch filarów, na które schodzą łuki; od planety drugi stoi u stóp zagięcia tarasu
S_PRZYPORY = 215.0                                   # połowa szerokości filara
X_LUKOW = (-1700.0, -1020.0, -340.0)                 # trzy rzędy łuków w głąb


def kil(y):
    """Dolna krawędź ściany bocznej w odległości y od osi."""
    t = KIL_K if y > 0 else KIL_P[::-1]; return float(np.interp(y, [q[0] for q in t], [q[1] for q in t]))


def luk(r, n=40, zd=Z_STOP, zs=ZS, z_nog=()):
    """Linia bramy o połowie rozpiętości r: prawa noga od zd, łuk, lewa noga; bieg przeciwny do zegara patrząc od miasta (u = Y rosnąco).
    `z_nog` — dodatkowe poziomy na nogach."""
    a = np.linspace(0, math.pi, n + 1); z = [zd, *z_nog]; return np.array([(r, q) for q in z] + [(r * math.cos(t), zs + r * math.sin(t)) for t in a] + [(-r, q) for q in z[::-1]])
