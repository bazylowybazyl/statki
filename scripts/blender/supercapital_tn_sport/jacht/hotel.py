"""Hotel za szkłem nadbudówki: piętra kabin wzdłuż burt, restauracja, salon widokowy i mostek kapitański na szczycie."""
import math

import numpy as np

import warsztat as W
from powierzchnie import jedn, listwa, loft
from rzeczy import FORTEPIAN, LAMPKA, SOFA, Wzor, balustrada, czlowiek, donica, grupa, lada, sofa_luk, stolik
from warsztat import los, nowa, obrot, srodek
from wspolne import S, drogi, kontur, po_drodze, polowa, tasma

GR = -191.0                                 # ściana grodzi przy reaktorze


class Pietro:
    """Obrys piętra na wysokości z: szkło cofnięte o `od` w planie; s — droga od tylnej grodzi do osi na dziobie."""

    def __init__(self, z, od=3.4, zk=None, xm=None):
        x, v = kontur(z if zk is None else zk, 700, GR + 1)
        P = S.p(x, v)[:, :2]
        T = jedn(np.gradient(P, axis=0))
        T[-1] = (0, -1)
        N = np.c_[-T[:, 1], T[:, 0]]                 # na zewnątrz lewej burty
        N *= np.sign((N * (P - (0, 0)))[:, 1:].sum(1, keepdims=True) + 1e-9)
        N[-1] = (1, 0)
        Q = P - N * od
        d = np.minimum.accumulate(Q[::-1, 1])[::-1] if False else Q[:, 1]
        m = (d >= 0) & (Q[:, 0] <= P[-1, 0] - od)
        Q = Q[m]
        if xm is not None:                           # czoło antresoli: łuk zamiast szpica
            w = float(np.interp(xm, Q[:, 0], Q[:, 1]))
            Q = Q[Q[:, 0] < xm]
            t = np.linspace(1, 0, 30)
            Q = np.concatenate([Q, np.c_[xm + 11 * (1 - t ** 2), w * t]])
        else:
            Q = np.concatenate([Q, [[P[-1, 0] - od, 0]]])
        self.z, self.P = z, Q
        self.d = drogi(Q)
        self.L = float(self.d[-1])

    def pkt(self, s, w=0.0):
        """Punkt w głębi w od krawędzi, styczna (ku dziobowi) i kierunek do wnętrza."""
        q, t = po_drodze(self.P, s)
        n = np.c_[t[:, 1], -t[:, 0]]
        return q + n * w, t, n

    def plyta(self, mat='drewno_j', gr=1.5):
        x, y = self.P[:, 0], np.maximum(self.P[:, 1], .02)
        i = np.r_[True, np.diff(np.maximum.accumulate(x)) > 1e-4]
        x, y = x[i], y[i]
        tasma(np.c_[x, y, 0 * x + self.z], np.c_[x, -y, 0 * x + self.z], -gr, 0, mat, False)
        for s in (1, -1):
            Q = np.c_[x, s * y, 0 * x + self.z]
            listwa(Q, .9, 1.1, 'kosc_j', (0, 0, 1), .1, -1.3)
            listwa(np.c_[x, s * np.maximum(y - 1.4, 0), 0 * x + self.z], .7, .4, 'cieplo', (0, 0, 1), .05, -gr - .45)

    def porecz(self, s0=0.0, s1=None):
        for s in (1, -1):
            Q, _, _ = self.pkt(np.linspace(s0, self.L if s1 is None else s1, 60), 1.0)
            Q = Q[Q[:, 1] >= 0]
            balustrada(Q * (1, s), self.z)


def _kabina(nr, sz, gl, wys):
    """Kabina: x wzdłuż burty, y od szyby (0) w głąb (gl), światło z tylnej ściany i lamp."""
    W.pud(-sz / 2, gl / 2, 0, wys, .9, gl, 'kosc_j', 0)
    W.pud(0, gl + .5, 0, wys, sz, 1.0, 'sciana', 0)
    W.pud(0, gl * .5, 0, .18, sz * .72, gl * .62, ('tkanina', 'tkanina_g', 'tkanina_k')[nr % 3], 0)
    a = -sz * .20 if nr % 2 else sz * .20
    W.pud(a, gl - .15, 1.2, wys - 1.6, sz * .46, .4, 'pokoj', 0)
    W.pud(-a * 1.55, gl - .1, 0, 7.4, 4.0, .5, 'drewno', 0)
    W.pud(0, gl * .55, wys - .35, wys - .05, sz * .62, 1.1, 'cieplo', 0)
    with W.uklad(W.przesun(a, gl - 5.6, .15, -math.pi / 2)):
        from rzeczy import _lozko
        _lozko(6.0)
    with W.uklad(W.przesun(-a * 1.1, 4.6, .15, math.pi if nr % 2 else 0)):
        from rzeczy import _kanapa
        _kanapa(5.6)


KABINY = [Wzor(_kabina, i, 25.0, 18.0, 11.4) for i in range(4)]
SWIATLA = ('pokoj', 'pokoj', 'pokoj', 'pokoj_s', 'pokoj_s', 'pokoj_c')


def kabiny(p, s0, s1, gl=18.0, zapelnij=.5):
    """Rząd kabin wzdłuż szyby od drogi s0 do s1, na obu burtach."""
    n = int((s1 - s0) / 25.0)
    for i in range(n):
        q, t, m = p.pkt(np.array([s0 + 25.0 * (i + .5)]), .6)
        for s in (1, -1):
            k = math.atan2(s * t[0, 1], t[0, 0])
            sw = los.choice(SWIATLA)
            # na lewej burcie głąb kabiny to −y: obrót o pół obrotu względem prawej
            KABINY[los.randrange(4)](q[0, 0], s * q[0, 1], p.z, k + (math.pi if s > 0 else 0), 1, {'pokoj': sw, 'cieplo': 'cieplo' if sw != 'pokoj_c' else 'okno_c'})
            if los.random() < zapelnij:
                w = los.uniform(2.0, 7.0)
                r = q[0] + m[0] * w + t[0] * los.uniform(-7, 7)
                czlowiek(r[0], s * r[1], p.z + .15, math.atan2(-m[0, 1] * s, -m[0, 0]) + los.uniform(-.7, .7))
    # ściana zamykająca korytarz za kabinami
    q, _, _ = p.pkt(np.linspace(s0, s0 + 25.0 * n, 30), gl + 6.5)
    q[:, 1] = np.maximum(q[:, 1], 2)
    for s in (1, -1):
        listwa(np.c_[q[:, 0], s * q[:, 1], 0 * q[:, 0] + p.z], .8, 11.2, 'sciana', (0, 0, 1), 0)
        listwa(np.c_[q[:, 0], s * (q[:, 1] + 1.0), 0 * q[:, 0] + p.z], .6, .5, 'cieplo', (0, 0, 1), .05, 10.4)


def grodz():
    """Tylna ściana nadbudówki między piętrami a przedziałem reaktora."""
    nowa('wnętrza', 'Gródź hotelu')
    z = np.linspace(52, 162, 40)
    y = np.array([polowa(GR, q)[0] for q in z]) - 1.0
    i = y > 1
    z, y = z[i], y[i]
    Q = np.concatenate([np.c_[0 * z, y, z], np.c_[0 * z, -y, z][::-1]])
    loft(np.stack([Q + (GR, 0, 0), Q + (GR + 1.6, 0, 0)]), 'sciana', False)


def pietro_1():
    """Wejście z atrium i dwa piętra kabin; środkiem szeroki hol."""
    nowa('wnętrza', 'Hotel piętro 1')
    p = Pietro(58.5, 3.4, None, 88.0)
    p.plyta('kamien')
    kabiny(p, 4, p.L - 92)
    for x in np.arange(-160, 90, 28.0):
        for s in (1, -1):
            LAMPKA(x, s * 14, p.z)
            if los.random() < .5:
                SOFA(x + 14, s * 17, p.z, -s * math.pi / 2)
    for _ in range(16):
        czlowiek(los.uniform(-150, 84), los.uniform(-22, 22), p.z, los.choice((0, math.pi)), 'idzie')
    p.porecz(p.L - 66)
    nowa('wnętrza', 'Hotel piętro 2')
    p = Pietro(71.7, 3.4, None, 62.0)
    p.plyta('drewno_j')
    kabiny(p, 4, p.L - 78)
    p.porecz(p.L - 60)
    for _ in range(10):
        czlowiek(los.uniform(-10, 58), los.uniform(-30, 30), p.z)


def pietro_2():
    """Restauracja za panoramiczną szybą, nad nią antresola z kabinami i barem."""
    nowa('wnętrza', 'Restauracja panoramiczna')
    p = Pietro(91.6, 5.5, 97.0)
    p.plyta('drewno')
    for x in np.arange(24, 186, 12.5):
        w = float(np.interp(x, p.P[:, 0], p.P[:, 1]))
        for y in np.arange(-60, 61, 12.0):
            if abs(y) + 5.2 < w and not (x < 74 and abs(y) < 17):
                stolik(x + los.uniform(-.7, .7), y + los.uniform(-.7, .7), p.z, los.choice((2, 3, 4)), .74, True, 'tkanina_k')
    a = np.linspace(-1.5, 1.5, 20)
    lada(np.c_[50 + np.cos(a) * 16, np.sin(a) * 13], p.z, stolki=-1)
    obrot((46, 0, p.z), (0, 0, 1), [(0, 6), (11, 6), (11.4, 6.6), (12.4, 6.6)], 'drewno', 24)
    for h in (3, 5.5, 8):
        obrot((46, 0, p.z + h), (0, 0, 1), [(0, 6.4), (.8, 6.4)], 'cieplo', 24)
    kabiny(p, 6, p.L - 170, 18.0, .4)
    nowa('wnętrza', 'Antresola')
    p = Pietro(104.4, 9.5, None, 40.0)
    p.plyta('drewno_j')
    kabiny(p, 4, p.L - 70, 18.0, .5)
    p.porecz(p.L - 64)
    for x, y in ((38, 0), (30, 16), (30, -16), (18, 30), (18, -30)):
        SOFA(x, y, p.z, math.pi + math.atan2(-y, -20) * .0, 1)
        if los.random() < .8:
            czlowiek(x + .4, y, p.z - .1, math.pi, 'siedzi')
    for _ in range(4):
        grupa(los.uniform(0, 40), los.uniform(-34, 34), p.z, 2)


def pietro_3():
    """Salon widokowy pod dachem i mostek kapitański na antresoli nad nim."""
    nowa('wnętrza', 'Salon widokowy')
    p = Pietro(121.0, 5.5, 126.0)
    p.plyta('drewno')
    for i, a in enumerate((-.95, 0, .95)):
        sofa_luk(30, 0, p.z, 22, a - .36, a + .36, ('tkanina', 'tkanina_g', 'tkanina')[i], .7, -1)
    FORTEPIAN(4, 0, p.z, math.pi, 1.15)
    czlowiek(4 - 8.1, 0, p.z + .4, 0, 'siedzi')
    for x, y in ((46, 10), (46, -10), (54, 0), (36, 28), (36, -28), (18, 38), (18, -38)):
        stolik(x, y, p.z, 3, .8)
    for x, y in ((12, 26), (12, -26), (-14, 32), (-14, -32)):
        donica(x, y, p.z, 2.6)
    for _ in range(5):
        grupa(los.uniform(-6, 40), los.uniform(-24, 24), p.z, los.randint(2, 3))
    kabiny(p, 6, p.L - 122, 18.0, .4)
    nowa('wnętrza', 'Mostek kapitański')
    p = Pietro(133.6, 7.5, None, -44.0)
    p.plyta('antracyt_j')
    p.porecz(p.L - 40)
    # stanowiska: dwa rzędy pulpitów z błękitnymi ekranami, fotel kapitana, mapa nieba
    for x, ys in ((-42, (-12, 0, 12)), (-56, (-24, -9, 9, 24))):
        for y in ys:
            with W.uklad(W.przesun(x, y, p.z)):
                W.gran(W.prostokat(0, 0, 2.6, 8.5, .4), 0, 3.2, 'antracyt', .2)
                W.belka((-.9, 0, 3.4), (1.0, 0, 4.3), 7.8, .3, 'holo')
            czlowiek(x - 3.2, y, p.z, 0, 'siedzi' if los.random() < .6 else 'stoi')
    obrot((-76, 0, p.z), (0, 0, 1), [(0, 6), (3.0, 6.4), (3.3, 6.0)], 'antracyt', 28)
    obrot((-76, 0, p.z + 3.3), (0, 0, 1), [(0, 5.4), (.2, 5.4)], 'holo', 28)
    W.czasza((-76, 0, p.z + 3.6), 4.2, 4.0, 'holo', 20, 5)
    for a in (.4, 2.0, 4.2):
        czlowiek(-76 + math.cos(a) * 9, math.sin(a) * 9, p.z, a + math.pi)
    kabiny(p, 4, p.L - 84, 18.0, .2)


def zbuduj():
    with srodek():
        grodz()
        pietro_1()
        pietro_2()
        pietro_3()
