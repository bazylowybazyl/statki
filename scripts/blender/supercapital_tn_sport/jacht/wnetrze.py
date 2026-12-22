"""Promenada pod szklanym dachem: dziesięć tarasów schodzących od nadbudówki ku dziobowi, od atrium po dziobowy salon widokowy."""
import math

import numpy as np

import linie as L
import warsztat as W
from powierzchnie import listwa, loft
from rzeczy import FORTEPIAN, KANAPA, LAMPA, LAMPKA, LUNETA, SOFA, balustrada, basen, czlowiek, donica, drzewo, grupa, krzew, lada, lezak, owal, palma, schody, sciezka, sofa_luk, stolik, zywoplot
from warsztat import los, nowa, obrot, pud, srodek
import rzeczy
from wspolne import sciana, sufit, tasma, z_maski

# (x rufowy, x dziobowy, wysokość podłogi, podłoga)
TAR = [(722, 779, -6.5, 'drewno'), (660, 722, 1.0, 'drewno'), (596, 660, 8.5, 'drewno_j'), (530, 596, 16.0, 'drewno_j'), (464, 530, 23.0, 'trawa'),
       (396, 464, 29.5, 'trawa'), (326, 396, 34.5, 'kamien'), (254, 326, 39.0, 'drewno'), (180, 254, 43.5, 'kamien'), (100, 180, 48.5, 'kamien')]
WYB = 8.0                                   # o tyle czoło tarasu wychodzi na osi ku dziobowi
SCH = 8.5                                   # szerokość biegu schodów


def sz(x):
    """Połówka szerokości promenady (lico ściany)."""
    return L.K_SZER(np.asarray(x, float)) - 2.0


def krawedz(x):
    return z_maski(x, L.K_SZER(np.asarray(x, float)))


def czolo_t(x1, y0=-1.0, y1=1.0, n=40, dx=0.0):
    """Łuk czoła tarasu: y w częściach połówki szerokości."""
    w = float(sz(x1))
    t = np.linspace(y0, y1, n)
    return np.c_[x1 + WYB * (1 - t ** 2) + dx, t * w]


def podloga(i):
    x0, x1, z, m = TAR[i]
    w = float(sz(x1))
    if i == 0:
        x = np.linspace(x0 - 2, x1, 24)
        h = sz(x)
    else:
        q = np.linspace(1, 0, 18)[1:]
        x = np.r_[np.linspace(x0 - 2, x1, 24), x1 + WYB * (1 - q ** 2)]
        h = np.r_[sz(x[:24]), np.maximum(w * q, .05)]
    tasma(np.c_[x, h, 0 * x + z], np.c_[x, -h, 0 * x + z], -1.8, 0, m, False)


def czolo(i):
    """Ściana czołowa tarasu i nad niższym poziomem, z jasnym noskiem i ciepłym światłem."""
    x1, z, zd = TAR[i][1], TAR[i][2], TAR[i - 1][2]
    P = czolo_t(x1, -.995, .995)
    sciana(P, zd - .5, z - .1, 1.2, 'kamien_c' if i % 2 else 'drewno')
    Q = np.c_[P, 0 * P[:, 0] + z]
    listwa(Q, 1.8, .8, 'kosc_j', (0, 0, 1), .2, -.6)
    listwa(np.c_[czolo_t(x1, -.98, .98, dx=.5), 0 * P[:, 0] + z], .5, .5, 'cieplo', (0, 0, 1), .05, -1.3)


def schody_t(i, szer=SCH, od_sciany=1.6):
    """Dwa biegi schodów przy ścianach: z tarasu i na niższy."""
    x1, z, zd = TAR[i][1], TAR[i][2], TAR[i - 1][2]
    w = float(sz(x1 + 10)) - od_sciany
    dl = 1.55 * round((z - zd) / .72)
    for s in (-1, 1):
        y0, y1 = s * (w - szer), s * w
        xg = x1 + WYB * (1 - ((w - szer / 2) / float(sz(x1))) ** 2) - .6
        schody(xg, xg + dl, min(y0, y1), max(y0, y1), zd, z)
    return (w - szer - .6) / float(sz(x1))


def sciany():
    """Ściany boczne promenady: drewniana okładzina, świecący gzyms, drzwi i witryny tam, gdzie ściana jest wysoka."""
    for i, (x0, x1, z, _) in enumerate(TAR):
        x = np.linspace(x0 - 1, min(x1 + 1, 780), 26)
        for s in (1, -1):
            P = np.c_[x, s * sz(x)]
            sciana(P if s > 0 else P, z - 1, krawedz(x) + 1.0, 1.3 * s, ('drewno', 'sciana', 'drewno_j')[i % 3])
            G = np.c_[x, s * (sz(x) - .35), krawedz(x) - .5]
            listwa(G, .6, .55, 'cieplo', (0, 0, 1), .05)
        # witryny
        for q in np.arange(x0 + 6, x1 - 8, 9.0):
            h = float(krawedz(np.array(q))) - z
            if h < 7.2:
                continue
            t = (float(sz(q + 1)) - float(sz(q - 1))) / 2
            for s in (1, -1):
                with W.uklad(W.przesun(q, s * (float(sz(q)) - .1), z, s * math.atan(t) + (math.pi if s > 0 else 0))):
                    W.pud(0, .15, 0, 6.4, 5.6, .5, 'chrom', .05)
                    W.pud(0, .35, .3, 6.1, 5.0, .4, los.choice(('pokoj', 'pokoj', 'pokoj_s', 'pokoj_c')), 0)
                    W.pud(0, .5, .3, 6.1, .25, .5, 'chrom', 0)


# ------------------------------------------------------------------ zawartość tarasów
def t_dziob(x0, x1, z):
    """Salon dziobowy: kanapy wzdłuż ścian, stolik, luneta i goście przy samej szybie."""
    for s in (1, -1):
        x = np.linspace(733, 764, 14)
        y = s * (sz(x) - 1.9)
        Q = np.stack([np.c_[x, y + s * d, 0 * x + z + h] for d, h in ((-1.4, .3), (-1.4, 1.8), (.6, 1.8), (.8, 3.4), (1.5, 3.4), (1.6, .3))], 1)
        loft(Q, 'tkanina', False)
        for q in np.arange(736, 762, 3.2):
            if los.random() < .5:
                czlowiek(q, s * (float(sz(q)) - 2.6), z - .1, -s * math.pi / 2 + los.uniform(-.2, .6) * s, 'siedzi')
    stolik(747, 0, z, 0)
    LUNETA(757, -2.4, z, .15)
    for x, y, k in ((768, 1.4, 0), (767, -1.8, .2), (759, 2.0, -.1), (753.6, -2.6, .1), (739, -4.0, .3), (738, 2.2, .1)):
        czlowiek(x, y, z, k)
    for s in (1, -1):
        donica(727, s * 13.5, z, 2.4, 'palma')
    lada(np.c_[727 - 3.0 * np.linspace(-1, 1, 11) ** 2, np.linspace(-1, 1, 11) * 7.5], z, stolki=-1)


def t_bar(x0, x1, z):
    """Bar w kształcie podkowy, sofy pod ścianami."""
    a = np.linspace(-2.25, 2.25, 26)
    lada(np.c_[694 + np.cos(a) * 9.5, np.sin(a) * 8.0], z, stolki=-1)
    obrot((693, 0, z), (0, 0, 1), [(0, 3.4), (8.4, 3.0), (8.8, 3.6), (9.4, 3.4)], 'drewno_j', 20)
    for h in (2.6, 4.6, 6.6):
        obrot((693, 0, z + h), (0, 0, 1), [(0, 3.35), (1.0, 3.3)], 'cieplo', 20)
        obrot((693, 0, z + h - .25), (0, 0, 1), [(0, 4.1), (.25, 4.1)], 'chrom', 20)
    for k in (.4, -.9, 2.4):
        czlowiek(693 + math.cos(k) * 6.0, math.sin(k) * 5.4, z, k)
    for x, s in ((676, 1), (676, -1), (712, 1), (712, -1)):
        w = float(sz(x))
        SOFA(x, s * (w - 3.0), z, -s * math.pi / 2, 1, {'tkanina_k': 'ubior_e'})
        for d in (-3, 0, 3):
            if los.random() < .6:
                czlowiek(x + d, s * (w - 3.2), z - .1, -s * math.pi / 2, 'siedzi')
        stolik(x, s * (w - 8.4), z, 0)
    for _ in range(4):
        grupa(los.uniform(706, 718), los.uniform(-13, 13), z, los.randint(2, 3))
    for s in (1, -1):
        donica(664.5, s * 9, z, 2.6, 'palma')


def t_jacuzzi(x0, x1, z):
    """Niższy basen: kaskada z górnego basenu i dwa okrągłe jacuzzi, dookoła leżaki."""
    basen(owal(613, 0, 8.6, 15, 40, 3.2), z, 1.2)
    for s in (1, -1):
        basen(owal(637, s * 11.0, 5.4, 5.4, 28), z, 1.5)
        for k in range(3):
            a = k * 2.1 + los.uniform(0, 1)
            czlowiek(637 + math.cos(a) * 4.0, s * 11 + math.sin(a) * 4.0, z - 2.4, a + math.pi, 'siedzi')
        for i, x in enumerate(np.arange(606, 632, 5.0)):
            lezak(x, s * (float(sz(x)) - 5.4), z, -s * math.pi / 2 * .92)
        LAMPA(626, s * 21, z)
    for i, y in enumerate((-4.4, 0, 4.4)):
        lezak(652, y, z, 0, .8, 'tkanina')
    czlowiek(612, 4, z - 3.6, 2.0)
    czlowiek(615, -7, z - 3.6, 1.0)
    grupa(644, 0, z, 2)
    for s in (1, -1):
        donica(655, s * 13, z, 2.4, 'palma')


def t_basen(x0, x1, z):
    """Główny basen: dwadzieścia metrów wody, przez krawędź od dziobu spływa kaskada do niższego."""
    P = owal(571, 0, 26, 14.5, 56, 4.0)
    basen(P, z, 1.0)
    # kaskada
    y = np.linspace(-9, 9, 12)
    w = float(sz(x1))
    xk = x1 + WYB * (1 - (y / w) ** 2) + 1.1
    zd = TAR[2][2]
    Q = np.stack([np.c_[xk, y, 0 * y + zd + .8], np.c_[xk + .55, y, 0 * y + zd + .8], np.c_[xk + .55, y, 0 * y + z + 1.0], np.c_[xk, y, 0 * y + z + 1.0]], 1)
    loft(Q, 'woda', False)
    pud(599.8, 0, z - .1, z + .75, 8.0, 18.4, 'woda', 0)
    for x, yy in ((556, -5), (563, 6), (580, 2), (586, -8), (571, -1)):
        czlowiek(x, yy, z - 5.0, None)
    for s in (1, -1):
        for x in np.arange(543, 590, 5.0):
            lezak(x, s * (float(sz(x)) - 5.6), z, -s * math.pi / 2 * .96)
        for x in (548, 566, 584):
            w = float(sz(x))
            LAMPA(x + 2.5, s * (w - 11.2), z)
        for _ in range(4):
            q = los.uniform(540, 588)
            czlowiek(q, s * (float(sz(q)) - los.uniform(11.5, 14.5)), z, None, 'idzie')
        donica(538, s * 11, z, 3.0, 'palma')
        donica(536, s * 21, z, 3.0, 'palma')
        donica(541.5, s * 4, z, 2.0)


def t_ogrod(x0, x1, z):
    """Ogród: trawnik, wijąca się ścieżka, wysokie drzewa i ławki."""
    x = np.linspace(x0 + 7, x1 + 7, 60)
    f = lambda q: 13 * np.sin((q - x0) / (x1 - x0) * math.pi * 1.6 + .4)
    sciezka(np.c_[x, f(x)], z, 5.0)
    a = np.linspace(0, math.tau, 40)
    for s in (1, -1):
        w = float(sz(x1 + 2)) - 6
        sciezka(np.c_[np.linspace(x0 + 4, x1 + 2, 20), s * (sz(np.linspace(x0 + 4, x1 + 2, 20)) - 5.8)], z, 5.0)
    return f


def t_ogrod_1(x0, x1, z):
    f = t_ogrod(x0, x1, z)
    for x, y, sk in ((474, 14, 1.0), (489, -22, 1.15), (503, 19, .95), (518, -15, 1.05), (480, -6, .9), (510, 30, 1.05), (497, 33, .85), (473, -30, 1.0), (521, 8, .8), (507, -31, .9)):
        if abs(y - f(x)) > 4.6:
            drzewo(x, y, z, sk)
    for x, y in ((486, 27), (514, -26), (470, 26), (499, -12), (524, 21)):
        for _ in range(4):
            krzew(x + los.uniform(-3, 3), y + los.uniform(-3, 3), z, 1.0, True)
    for x, s in ((478, 1), (496, 1), (512, 1), (486, -1), (505, -1)):
        q = s * (float(sz(x)) - 5.8)
        KANAPA(x, q - s * 4.6, z, s * math.pi / 2, .8, {'tkanina': 'drewno_j', 'tkanina_g': 'drewno_j', 'tkanina_k': 'drewno_j'})
        if los.random() < .8:
            czlowiek(x + 1, q - s * 4.4, z - .2, s * math.pi / 2, 'siedzi')
    for k in range(8):
        q = los.uniform(x0 + 6, x1 - 2)
        czlowiek(q, float(f(q)) + los.uniform(-1.4, 1.4), z + .2, los.choice((0, math.pi)), 'idzie')
    for q in (470, 488, 506, 524):
        LAMPKA(q, float(f(q)) + 3.6, z)


def t_ogrod_2(x0, x1, z):
    """Ogród wodny: staw z kamieniami, altana, palmy."""
    f = t_ogrod(x0, x1, z)
    basen(owal(428, -20, 17, 9.5, 40, 2.0, .25), z, .7, 'kamien_c', 1.4)
    for k in range(7):
        a = k * .9
        obrot((428 + math.cos(a) * 9 * (k % 3), -20 + math.sin(a) * 5 * (k % 3) * .7, z), (0, 0, 1), [(0, 1.5), (.75, 1.4), (.85, 1.1)], ('zielen_j', 'kamien_c')[k % 2], 9)
    # altana
    for k in range(8):
        a = math.tau * k / 8
        W.walec((433 + math.cos(a) * 8, 25 + math.sin(a) * 8, z), (433 + math.cos(a) * 8, 25 + math.sin(a) * 8, z + 10), .35, 'kosc_j', 8)
    obrot((433, 25, z + 10), (0, 0, 1), [(0, 9), (.8, 9), (.8, 6.6), (0, 6.6), (0, 9)], 'kosc_j', 32)
    obrot((433, 25, z), (0, 0, 1), [(0, 9.4), (.35, 9.4)], 'drewno', 32)
    sofa_luk(433, 25, z + .35, 6.0, .6, 5.0, 'tkanina', .6)
    for x, y, sk in ((405, 13, 1), (412, -34, 1.1), (452, -36, 1.0), (455, 10, 1.05), (404, -8, .9), (449, 38, 1.0), (412, 35, 1.1), (444, -6, .85), (403, 40, .9), (460, -20, .85)):
        if abs(y - f(x)) > 4.4:
            (palma if los.random() < .65 else drzewo)(x, y, z, sk)
    for x, y in ((410, 22), (446, -30), (418, 40), (456, 26), (408, -20), (436, -33)):
        for _ in range(4):
            krzew(x + los.uniform(-3, 3), y + los.uniform(-2.5, 2.5), z, .95, True)
    for k in range(9):
        q = los.uniform(x0 + 6, x1 - 2)
        czlowiek(q, float(f(q)) + los.uniform(-1.4, 1.4), z + .2, los.choice((0, math.pi)), 'idzie')
    for q in (404, 422, 440, 458):
        LAMPKA(q, float(f(q)) - 3.6, z)


def t_kawiarnia(x0, x1, z):
    """Plac kawiarniany: stoliki pod drzewami w donicach, kiosk."""
    obrot((361, 0, z), (0, 0, 1), [(0, 7.4), (4.2, 7.4), (4.3, 8.0), (4.8, 8.0), (4.8, 5.6), (0, 5.6), (0, 7.4)], 'drewno', 32)
    obrot((361, 0, z + 3.7), (0, 0, 1), [(0, 7.55), (.4, 7.55)], 'cieplo', 32)
    obrot((361, 0, z), (0, 0, 1), [(0, .8), (10, .6)], 'chrom', 12)
    obrot((361, 0, z + 10), (0, 0, 1), [(0, 9.4), (.5, 9.6), (1.2, 8.6), (1.8, 2.0), (1.9, 0)], 'kosc_j', 32)
    obrot((361, 0, z + 9.7), (0, 0, 1), [(0, 8.6), (.3, 8.6)], 'cieplo', 32)
    for a in (.5, 3.4):
        czlowiek(361 + math.cos(a) * 3.6, math.sin(a) * 3.6, z, a)
    for a in np.arange(0, 6.2, .52):
        if los.random() < .6:
            czlowiek(361 + math.cos(a) * 10.2, math.sin(a) * 10.2, z, a + math.pi)
    for x in (336, 349, 374, 388):
        for y in (-39, -27, -15, 15, 27, 39):
            if abs(y) < 20 and 346 < x < 378:
                continue
            if abs(y) + 5.5 > float(sz(x)) - (8 if x > 380 else 0):
                continue
            stolik(x + los.uniform(-1.2, 1.2), y + los.uniform(-1.0, 1.0), z, los.choice((2, 3, 4)), .7)
    for x, y in ((342, 33), (342, -33), (381, 33), (381, -33), (342, 8), (342, -8), (383, 9), (383, -9)):
        donica(x, y, z, 2.7, 'drzewo')
    for _ in range(6):
        q = los.uniform(334, 392)
        czlowiek(q, los.choice((-1, 1)) * (float(sz(q)) - los.uniform(3, 5)), z, los.choice((0, math.pi)), 'idzie')


def t_scena(x0, x1, z):
    """Parkiet z podświetlonymi pierścieniami, fortepian i sofy dookoła."""
    c = 287
    for r, m in ((22, 'kosc_j'), (21, 'lakier'), (15.4, 'cieplo'), (14.9, 'lakier'), (9.0, 'okno_c'), (8.6, 'lakier')):
        obrot((c, 0, z), (0, 0, 1), [(0, r), (.25 + (22 - r) * .012, r)], m, 56)
    FORTEPIAN(c, -1.5, z + .5, .7, 1.25)
    czlowiek(c + 8.8 * math.cos(.7), -1.5 + 8.8 * math.sin(.7), z + 1.1, .7 + math.pi, 'siedzi')
    for i in range(16):
        a = i * math.tau / 16 + los.uniform(-.1, .1)
        r = los.uniform(11.5, 18.5)
        czlowiek(c + math.cos(a) * r, math.sin(a) * r, z + .5, a + math.pi + los.uniform(-.9, .9))
    for a in (.75, 2.39, -.75, -2.39):
        sofa_luk(c, 0, z, 28.5, a - .42, a + .42, ('tkanina_g', 'tkanina')[a > 0], .55)
    for a in (1.571, -1.571):
        lada(np.c_[c + np.cos(np.linspace(a - .42, a + .42, 12)) * 41, np.sin(np.linspace(a - .42, a + .42, 12)) * 41], z, stolki=1)
    for x, y in ((262, 34), (262, -34), (313, 34), (313, -34), (262, 14), (262, -14)):
        donica(x, y, z, 2.7, 'palma')
    for a in np.arange(.2, 6.3, .785):
        LAMPKA(c + math.cos(a) * 24.2, math.sin(a) * 24.2, z)


def t_restauracja(x0, x1, z):
    for x in np.arange(190, 250, 11.5):
        for y in np.arange(-48, 49, 12.0):
            if abs(y) + 6 > float(sz(x)) - (9 if x > 236 else 2) or abs(y) < 5:
                continue
            stolik(x + los.uniform(-.8, .8), y + los.uniform(-.8, .8), z, los.choice((3, 4, 4)), .72, True, 'tkanina_g')
    for x in (196, 219, 242):
        for y in (-30, 30, 0):
            donica(x + 5.7, y, z, 2.1, 'krzew')
    for x in (201, 224):
        for s in (1, -1):
            czlowiek(x, s * 24, z, None, 'idzie')


def t_atrium(x0, x1, z):
    """Atrium: recepcje, wielkie schody do hotelu, żyrandol z ciepłych kul."""
    for s in (1, -1):
        lada(np.c_[150 + 7 * np.linspace(-1, 1, 11) ** 2, s * (33 + 11 * np.linspace(-1, 1, 11))], z, stolki=s)
        for x in (112, 134, 156, 174):
            W.walec((x, s * (float(sz(x)) - 16), z), (x, s * (float(sz(x)) - 16), z + 36), 1.3, 'kosc_j', 16)
        SOFA(168, s * 40, z, 0)
        donica(172, s * 24, z, 3.0, 'palma')
    schody(96, 118, -11, 11, z, 58.5, 'kamien')
    los.seed(5)
    for i in range(46):
        a, r = i * 2.4, 1.2 * math.sqrt(i)
        h = 74 + 7 * math.cos(r * .5) + los.uniform(-2, 2)
        obrot((146 + math.cos(a) * r, math.sin(a) * r, h), (0, 0, 1), [(-.8, 0), (-.5, .62), (0, .85), (.5, .62), (.8, 0)], 'cieplo', 8)
        W.walec((146 + math.cos(a) * r, math.sin(a) * r, h), (146 + math.cos(a) * r, math.sin(a) * r, 89), .07, 'chrom', 4)
    for _ in range(9):
        grupa(los.uniform(122, 172), los.uniform(-28, 28), z, los.randint(1, 3))


TRESC = [t_dziob, t_bar, t_jacuzzi, t_basen, t_ogrod_1, t_ogrod_2, t_kawiarnia, t_scena, t_restauracja, t_atrium]
NAZWY = ['salon dziobowy', 'bar', 'jacuzzi', 'basen', 'ogród', 'ogród wodny', 'kawiarnia', 'scena', 'restauracja', 'atrium']


def zbuduj():
    rzeczy.STROP[0] = sufit
    with srodek():
        nowa('wnętrza', 'Promenada ściany')
        sciany()
        for i, (x0, x1, z, _) in enumerate(TAR):
            nowa('wnętrza', 'Promenada ' + NAZWY[i])
            podloga(i)
            if i:
                czolo(i)
                k = schody_t(i)
                if i == 3:                  # przy kaskadzie balustrada zostawia miejsce na wodę
                    for a, b in ((-k, -.30), (.30, k)):
                        balustrada(czolo_t(x1, a, b, 14, -1.4), z)
                else:
                    balustrada(czolo_t(x1, -k, k, 30, -1.4), z)
                if i in (1, 5, 6, 7, 8):
                    P = czolo_t(x1, -k * .96, k * .96, 40, 3.2)
                    zywoplot(P, TAR[i - 1][2], 2.2, 2.6, 1.4, i in (6, 7))
            nowa('wnętrza', 'Wyposażenie ' + NAZWY[i])
            TRESC[i](x0, x1, z)
