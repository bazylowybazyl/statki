# MOSTY I DWORCE: droga i kolej, które łączą dzielnice nad parkami. Most wantowy nad fiordem (dalej tunel w masywie), arkadowa
# estakada przez równinę i pod wyżyną, dworce wtopione we front na obu końcach. Modele z warsztatu Terra Novy, instancje w kolekcji „Przyroda”.
import math
import numpy as np
import przyroda as P
import kd_uklad as U
from przyroda import na_scene

G_TRASY = 640.0                                      # odległość trasy od krawędzi kanału
POMOST = 58.0                                        # wysokość jezdni nad tarasem
PRZESLO = 1100.0                                     # rozpiętość między pylonami
ESTAKADA = 240.0


def _pomost(w, dl, szer=46):
    """Pomost: skrzynka, dwie jezdnie, środkiem tor kolei, listwy światła wzdłuż krawędzi."""
    w.block(0, 0, -9, dl, szer * .62, 5, w.graphite); w.block(0, 0, -4, dl, szer, 4, w.bone, 0, 1.2); w.block(0, 0, 0, dl, 9, 1.2, w.steel)
    for s in (-1, 1): w.block(0, s * 14, 0, dl, 15, .5, w.void); w.block(0, s * (szer / 2 - .7), 0, dl, 1.4, 2.6, w.porcelain); w.block(0, s * (szer / 2 + .1), 1.0, dl, .7, .9, w.strip); w.block(0, s * 5.1, 1.2, dl, .6, .5, w.strip)


def _pylon(w):
    """Pylon-kamerton: dwie nogi schodzą się w iglicę z mosiężnym pierścieniem; wanty w dwóch wachlarzach."""
    h0, h1, h2 = -POMOST - 12, 180, 372
    for s in (-1, 1):
        pkt = [(0, s * 46, h0), (0, s * 40, 0), (0, s * 27, 95), (0, s * 11, h1), (0, s * 8, h2)]
        for i, (a, b) in enumerate(zip(pkt, pkt[1:])): w.beam(a, b, 26 - 4 * i, w.porcelain, 16 - 2 * i, 6); w.beam((a[0], a[1] + s * (8.2 - i), a[2]), (b[0], b[1] + s * (7.4 - i), b[2]), 2.6, w.strip)
        w.block(0, s * 46, h0 - 4, 74, 34, 16, w.bone, 12, 2)
    for z, d in ((-16, 78), (h1 - 6, 24), (h1 + 60, 20), (h1 + 120, 18)): w.block(0, 0, z, 15, d, 9, w.champagne, 0, 1)
    w.block(0, 0, h2 - 8, 22, 30, 22, w.brass, 4, 3); w.drum(0, 0, h2 + 14, 5, 46, w.champagne, 8, 1.2); w.block(0, 0, h2 + 2, 24, 32, 3, w.strip)
    for s in (-1, 1):
        for zn in (-1, 1):
            for i in range(10): x = zn * (62 + i * 47.5); w.beam((zn * 3, s * 9, h1 + 34 + i * 15), (x, s * 21.5, 1), 1.5, w.champagne, 1.5, 4)


def _przeslo_mostu(w): _pomost(w, PRZESLO); _pylon(w); return w.czesc('Most fiordu · przęsło')


def _estakada(w):
    """Moduł 240 m: cztery smukłe łuki na filarach, nad nimi pomost."""
    _pomost(w, ESTAKADA, 40); n = 4; L = ESTAKADA / n
    for i in range(n):
        x = -ESTAKADA / 2 + (i + .5) * L; w.block(x - L / 2, 0, -POMOST - 4, 9, 26, POMOST - 6, w.bone, 2.5); w.block(x - L / 2, 0, -22, 12, 32, 9, w.champagne, 3, 1)
        for s in (-1, 1):
            t = np.linspace(0, math.pi, 9); q = [(x - math.cos(a) * (L / 2 - 4), s * 12, -34 + 24 * math.sin(a)) for a in t]
            for a, b in zip(q, q[1:]): w.beam(a, b, 4.2, w.porcelain, 5.0, 4)
            for a in q[1:-1]: w.beam(a, (a[0], a[1], -8), 1.6, w.bone)
    return w.czesc('Estakada parkowa')


def _dworzec(w):
    """Dworzec na końcu trasy: łuk hali nad aleją, w który wchodzi pomost."""
    for i in range(6):
        x = -150 + i * 60; t = np.linspace(0, math.pi, 13); q = [(x, math.cos(a) * 74, -POMOST + 4 + math.sin(a) * 150) for a in t]
        for a, b in zip(q, q[1:]): w.beam(a, b, 15, w.porcelain, 12, 6)
        for a, b in zip(q[2:-2], q[3:-2]): w.beam((a[0], a[1] * .93, a[2] * .95), (b[0], b[1] * .93, b[2] * .95), 3, w.strip)
    t = np.linspace(.12, math.pi - .12, 13)
    for a, b in zip(t, t[1:]):
        p = [(-150, math.cos(a) * 71, -POMOST + 4 + math.sin(a) * 146), (150, math.cos(a) * 71, -POMOST + 4 + math.sin(a) * 146), (150, math.cos(b) * 71, -POMOST + 4 + math.sin(b) * 146), (-150, math.cos(b) * 71, -POMOST + 4 + math.sin(b) * 146)]
        w.tafla(p, w.galeria, (0, math.cos((a + b) / 2), math.sin((a + b) / 2)))
    w.block(0, 0, -POMOST, 330, 168, 26, w.bone, 14, 3); w.block(0, 0, -POMOST + 26, 320, 150, 26, w.glazing, 10, 0); w.block(0, 0, -POMOST + 52, 326, 156, 4, w.champagne, 12, 1); w.block(0, 0, -4, 318, 44, 4, w.bone)
    for s in (-1, 1): w.block(0, s * 60, -POMOST + 57, 300, 2.2, 1.4, w.strip)
    return w.czesc('Dworzec parkowy')


def _portal(w):
    """Portal tunelu w skale: kamienny kołnierz i jasny wlot."""
    t = np.linspace(-.15, math.pi + .15, 15)
    for r, g, m, dx in ((40, 15, w.bone, 0), (31, 6, w.champagne, -8), (27, 2.6, w.strip, -11)):
        q = [(dx, math.cos(a) * r, -14 + math.sin(a) * r) for a in t]
        for a, b in zip(q, q[1:]): w.beam(a, b, g * 1.7, m, g, 6)
    w.block(16, 0, -24, 60, 116, 90, w.bone, 16, 6); w.block(-14.6, 0, -9, 1, 46, 30, w.soft)
    return w.czesc('Portal tunelu')


def _pociag(w):
    for i in range(9): x = (i - 4) * 47; w.block(x, 0, 1.6, 45, 5.4, 6.4, w.porcelain, 1.6, 1.2); w.block(x, 0, 3.6, 43, 5.6, 2.2, w.soft)
    return w.czesc('Pociąg parkowy')


def _lodz(w):
    w.hull([(-11, -2.6), (4, -3.0), (13, 0), (4, 3.0), (-11, 2.6)], [(0, .8, .8, 0, 0), (2.4, 1, 1, 0, 0)], w.porcelain); w.block(-3, 0, 2.4, 9, 3.6, 2.2, w.glazing, .8)
    w.beam((1.5, 0, 2), (1.5, 0, 31), .5, w.champagne); o = len(w.V); w.V.extend([(.9, .1, 5), (-10, 1.6, 5.6), (1.1, .1, 30), (2.2, .1, 5), (12, 1.2, 4), (1.9, .1, 27)]); w.F.extend([(o, o + 1, o + 2), (o + 3, o + 4, o + 5)]); w.M.extend([w.porcelain] * 2)
    return w.czesc('Żaglówka')


class Trasa:
    """Położenia: gdzie most, gdzie tunel, gdzie dworce. Liczone przed zabudową, bo dworce zajmują miejsce we froncie."""
    def __init__(self, k):
        self.k = k; self.dworce, self.mosty, self.estakady, self.portale, self.pociagi = [], [], [], [], []; G = G_TRASY
        for n in k.o['gniazda']:
            pol = float(U.polowa(G)); a, b = U.srodek(n) - pol, U.srodek(n) + pol; self.dworce += [(a - 150, 0.0), (b + 150, math.pi)]; x = np.arange(a, b, 8.0); h = k.wysokosc(x, np.full(len(x), G), 8)
            if U.rodzaj(n) == 'fiord':
                skala = np.nonzero(h > POMOST + 34)[0]; wl, wy = float(x[skala[0]]), float(x[skala[-1]]); m = max(3, round((wl - a) / PRZESLO)); self.mosty.append((a, wl, m)); self.portale += [(wl, 0.0), (wy, math.pi)]; self._dodaj_estakade(wy, b); self.pociagi += [a + 1500, a + 3300]
            else: self._dodaj_estakade(a, b); self.pociagi += [a + 2100, a + 5200, a + 6900]

    def _dodaj_estakade(self, a, b):
        m = max(1, round((b - a) / ESTAKADA)); self.estakady += [(a + (i + .5) * (b - a) / m, (b - a) / m / ESTAKADA) for i in range(m)]

    def zajmuje(self, x, g):
        """Rzut dworców (z zapasem), w którym front zostawia miejsce."""
        m = np.zeros(np.shape(x), bool)
        for a, _ in self.dworce: m |= (np.abs(x - a) < 185) & (np.abs(g - G_TRASY) < 100)
        return m

    def postaw(self, baza, los):
        import warsztat as w
        kol = baza._kolekcja('Przyroda'); G = G_TRASY
        def wstaw(wzor, lista):                                          # lista: (x, g, h, obrót, skala x)
            if not lista: return
            q = np.array(lista, float); baza._kolekcja('Wzory').objects.link(wzor); a = q[:, 3] - q[:, 0] / P.R_RINGU; ob = np.stack([np.cos(a / 2), a * 0, a * 0, np.sin(a / 2)], 1)
            baza.instancje(wzor.name + ' · krajobraz', wzor, na_scene(q[:, 0], q[:, 1], q[:, 2]), ob, np.stack([q[:, 4], np.ones(len(q)), np.ones(len(q))], 1), None, kol)
        wstaw(_przeslo_mostu(w), [(a + (i + .5) * (b - a) / m, G, POMOST, 0, (b - a) / m / PRZESLO) for a, b, m in self.mosty for i in range(m)])
        wstaw(_estakada(w), [(x, G, POMOST, 0, s) for x, s in self.estakady]); wstaw(_dworzec(w), [(x, G, POMOST, o, 1) for x, o in self.dworce]); wstaw(_portal(w), [(x, G, POMOST, o, 1) for x, o in self.portale]); wstaw(_pociag(w), [(x, G, POMOST, 0, 1) for x in self.pociagi])
        # Żaglówki na jeziorach.
        L = []
        for n in self.k.o['gniazda']:
            x, g = U.srodek(n) + los.uniform(-4000, 4100, 900), los.uniform(170, 3600, 900); T = self.k.czytaj('T', x, g); i = np.nonzero((T > 45) & (np.abs(g - G) > 60))[0][:55]; L += [(x[j], g[j], U.WODA - .5, los.uniform(-.9, .9) + (np.pi if los.random() < .4 else 0), 1.0) for j in i]
        wstaw(_lodz(w), L)
