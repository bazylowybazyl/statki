# UJĘCIA. Każde: miejsce sceny (s0), oko i kierunek w osiach ringu (s, b, z), pion kadru, kąt pionowy, ekspozycja, co jeszcze stoi w kadrze.
import numpy as np
from miara import *

n = lambda v: np.asarray(v, float) / np.linalg.norm(v)


def za_okretem(P, przod, gora, cofniete=3.7, nad=1.0, schyl=8.7):
    """Kamera platformy ze zrzutów petla/glowny.png i plecy.png: 3,7 km za okrętem, 1 km nad osią, lekko w dół."""
    f, u = n(przod), n(gora); a = np.radians(schyl); return np.asarray(P, float) - f * cofniete + u * nad, f * np.cos(a) - u * np.sin(a), u


def _os(s): return np.array([s, TOR_B, TOR_Z])


KS = KLAMRA_S0
KL = lambda i: KS + i * KLAMRA


def kadr(nazwa):
    if nazwa == 'a':       # 500 km: ring z portem i klamrami
        s = 200.0; return dict(s0=s, oko=(-330, 190, 300), cel=(165, -62, -50), pion=(0, 1, .42), fov=50, eksp=1.1, zasieg=1300, progi=(0, 460), port=620, lon=52, miasto=True)
    if nazwa == 'b':       # 20 000 km od środka Ziemi, jak widoki/caly.png
        d = -.98; s = (KAT_R01 - (KAT_SLONCA + d)) * R; return dict(s0=s, oko=(s, 18600 - R, 7353), srodek=True, pion=(0, 0, 1), fov=50, eksp=1.1, zasieg=0, progi=(0, 0), port=0, lon=-20)
    if nazwa == 'c':       # przelot od kosmosu pod dolną krawędzią
        s = KL(-3); return dict(s0=s, oko=(s - 43, 15.5, -178), cel=(s + 2, -9.0, -148.0), pion=(0, .80, .60), fov=50, eksp=1.05, zasieg=620, progi=(75, 260), port=0, lon=12)
    if nazwa == 'd':       # odnoga przez dolną ścianę od południa: u góry ląd, u dołu plecy, skład w połowie przewrotu
        a = np.radians(40); return dict(s0=S_BRAMY, oko=(S_BRAMY - 21, -12.0, -183), cel=(S_BRAMY + 1.8, .6, -154.0), pion=(0, -1, 0), fov=50, eksp=1.55, zasieg=620, progi=(75, 260), port=0, lon=18, okret=('petla', a), tor='petla', model='aquila', dalej=(-27.0, -3.6, 3.6, 7.2, 46.0))
    if nazwa == 'm':       # zbliżenie na dwie sąsiednie arkady: naciągi z siłownikami i koło zamachowe
        s = KS + 11 * 29.3259; return dict(s0=s, oko=(s - 2.7, .5, -159.4), cel=(s + 1.0, -2.75, -150.0), pion=(0, -1, 0), fov=50, eksp=1.55, zasieg=300, progi=(75, 260), port=0, lon=18)
    if nazwa == 't1':      # stopa klamry z generatorem tarczy z ok. 13 km
        s = KL(1); return dict(s0=s, oko=(s + 21.0, -8.2, -163.2), cel=(s + 10.6, -5.6, -152.0), pion=(0, -1, 0), fov=50, eksp=2.0, zasieg=420, progi=(75, 260), port=0, lon=18)
    if nazwa == 't2':      # głowica na łuku, w dole ląd
        s = KL(1); return dict(s0=s, oko=(s + 7.5, -37.6, -114.6), cel=(s + 4.75, -36.75, -118.9), pion=(0, -1, 0), fov=50, eksp=2.1, zasieg=420, progi=(75, 260), port=0, lon=18)
    if nazwa == 'd2':      # ten sam przewrót z boku, jak petla/luk1.png
        a = np.radians(76); C = np.array([S_BRAMY, ODNOGA_LAD + ODNOGA_R, ODNOGA_Z]); r = np.array([0, -np.cos(a), -np.sin(a)]); przod = np.array([0, np.sin(a), -np.cos(a)]); P = C + r * ODNOGA_R
        return dict(s0=S_BRAMY, oko=P + np.array([-9.5, 0, 0]) + r * 2.3 + przod * -1.0, cel=P - r * 3.6 + przod * -.4, pion=r, fov=50, eksp=.95, zasieg=620, progi=(75, 260), port=0, lon=18, okret=('petla', a), tor='petla')
    if nazwa == 'e':       # plecy z kolei
        s = KS - 75; P = np.array([s, ODNOGA_PLECY, TOR_Z]); o, f, u = za_okretem(P, (1, 0, 0), (0, 1, 0)); return dict(s0=s, oko=o, kier=f, pion=u, fov=50, eksp=.78, zasieg=900, progi=(110, 330), port=420, lon=0, okret=('plecy', s), tor='plecy')
    if nazwa == 'f':       # klamra nad lądem z toru głównego
        s = KL(-26) - 128; P = _os(s); o, f, u = za_okretem(P, (1, 0, 0), (0, -1, 0), 3.7, .72, 3.6); return dict(s0=s, oko=o, kier=f, pion=u, fov=50, eksp=1.8, zasieg=1500, progi=(190, 420), port=420, lon=100, lad=(90, .22, .22), okret=('glowny', s), tor='glowny', tarcza=.8)
    if nazwa == 'g':       # okręt wychodzi przez tarczę, ląd w Słońcu
        s = KL(7) - 66; import tarcza; z = -101.0; b = float(tarcza.profil(np.array([s]), np.array([z]))[0]); return dict(s0=s, oko=(s - 2.15, b - .95, z - 1.25), cel=(s + .30, b + .02, z + .22), pion=(0, -1, 0), fov=50, eksp=1.2, zasieg=700, progi=(130, 420), port=300, lon=70, lad=(110, .22, .22), okret=('tarcza', (s, b, z)), tarcza=1.0)
    raise SystemExit(f'nieznany kadr {nazwa}')
