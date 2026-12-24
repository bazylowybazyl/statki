# SKUPISKO — domy z kontenerów na dolnej półce Zapadliska (cztery odmiany, ok. 60 sztuk). Kontenery stoją jeden na drugim, przesunięte i skręcone,
# pod górnymi podpory. W każdym ktoś mieszka: okno na całe czoło, drzwi na galerię, pranie, zbiornik, antena. Od środka kępy schody
# i jedna jasna uliczka. Porządek światła jak w Podszewce: przeważnie ciepłe okna, co piąte światło jest szyldem w barwie odmiany.
import math
import numpy as np
import elementy as E
import hotele_wspolne as H
from elementy import N, R, K

OPIS = dict(nazwa='Skupisko domów z kontenerów', zespol='polswiatek', rola='powtarzalny', teren='taras', przod=60.0, promien=80.0, odmiany=4, budzet=8000)
pi = math.pi
P_ = lambda n, c: E._k('skupisko ' + n, c)
KOLORY = dict(ochra=P_('ochra', (.27, .165, .060)), morski=P_('morski', (.055, .150, .155)), cegla=P_('cegła', (.24, .085, .050)), szary=P_('szary', (.19, .18, .165)), oliwka=P_('oliwka', (.125, .135, .060)), krem=P_('brudny krem', (.36, .31, .235)))
ODMIANY = (dict(gl=('ochra', 'cegla', 'szary', 'ochra', 'krem'), neon=E.MAGENTA, ziarno=11), dict(gl=('morski', 'szary', 'morski', 'krem', 'cegla'), neon=E.ABSYNT, ziarno=23),
           dict(gl=('cegla', 'ochra', 'oliwka', 'cegla', 'szary'), neon=E.CIEPLA, ziarno=37), dict(gl=('szary', 'morski', 'krem', 'oliwka', 'szary'), neon=E.FIOLET, ziarno=41))


def kontener(x, y, z, dl, a, m, g, neon, pietro):
    """Kontener dl × 9 × 9 m: rama z ciemnych kantów, żłobki, okno na czole i w boku. Ok. 45 trójkątów."""
    s, h = 9.0, 9.0; swiat = g.random()
    with N.obrot_z(x, y, z, a):
        N.pudla([(-dl / 2, dl / 2, -s / 2, s / 2, 0, h)], m, 'd' if pietro == 0 else ''); q = .5
        E.czworokaty([[(-dl / 2, e * (s / 2 + .08), z0), (dl / 2, e * (s / 2 + .08), z0), (dl / 2, e * (s / 2 + .08), z0 + q), (-dl / 2, e * (s / 2 + .08), z0 + q)] for e in (-1, 1) for z0 in (.05, h - .55)], E.BETON_J, np.repeat([(0, -1, 0), (0, 1, 0)], 2, 0))
        for e in (-1, 1):                                                        # czoła: okno na całą szerokość albo drzwi
            los = g.random(); mm = (E.SALA if los < .30 else E.SALA2 if los < .62 else E.SZKLO_C); X = e * (dl / 2 + .07); E.czworokaty([[(X, -3.5, 2.6), (X, 3.5, 2.6), (X, 3.5, 7.2), (X, -3.5, 7.2)]], mm, (e, 0, 0)); E.czworokaty([[(X * 1.0 + e * .05, -.25, 2.6), (X + e * .05, .25, 2.6), (X + e * .05, .25, 7.2), (X + e * .05, -.25, 7.2)]], E.CIEMNE, (e, 0, 0))
        for e in (-1, 1):                                                        # boki: pas okien, żłobki
            n = int(dl / 7); xs = (np.arange(n) + .5) / n * dl - dl / 2; k = g.random(n) < .55; Q = [[(c - 1.9, e * (s / 2 + .09), 3.4), (c + 1.9, e * (s / 2 + .09), 3.4), (c + 1.9, e * (s / 2 + .09), 6.6), (c - 1.9, e * (s / 2 + .09), 6.6)] for c in xs[k]]
            if len(Q): E.czworokaty(Q, E.SALA2 if swiat < .55 else E.SALA if swiat < .72 else E.SZKLO_C, (0, e, 0))
        if g.random() < .30: b = g.uniform(-.3, .3) * dl; E.czworokaty([[(b - 3.2, s / 2 + .3, 7.4), (b + 3.2, s / 2 + .3, 7.4), (b + 3.2, s / 2 + 3.4, 6.0), (b - 3.2, s / 2 + 3.4, 6.0)]], E.TKANINA[int(g.integers(0, 5))], (0, .4, 1)); E.czworokaty([[(b - 3.2, s / 2 + .3, 7.3), (b + 3.2, s / 2 + .3, 7.3), (b + 3.2, s / 2 + 3.4, 5.9), (b - 3.2, s / 2 + 3.4, 5.9)]], E.TKANINA[0], (0, -.4, -1))


def galeria(x, y, z, dl, a, g):
    """Stalowa kładka przed kontenerem z poręczą i praniem."""
    with N.obrot_z(x, y, z, a):
        N.pudla([(-dl / 2, dl / 2, 4.5, 7.3, -.3, 0)], E.BLACHA); A = np.array([(-dl / 2, 7.2), (dl / 2, 7.2)]); N.tasma(A, .9, A, 1.2, E.RDZA, False, 1.0); N.tasma(A[::-1], .9, A[::-1], 1.2, E.RDZA, False, 1.0); N.pilastry(A[::-1], 0, 1.1, 3.0, .16, .1, E.RDZA)
        if g.random() < .6:
            n = int(dl / 3.2); xs = np.linspace(-dl / 2 + 1, dl / 2 - 1, n)
            for i, c in enumerate(xs[g.random(n) < .6]): h = g.uniform(1.2, 2.2); m = E.TKANINA[int(g.integers(0, 5))]; Q = [(c - .8, 7.5, 3.4), (c + .8, 7.5, 3.4), (c + .8, 7.5, 3.4 - h), (c - .8, 7.5, 3.4 - h)]; E.czworokaty([Q], m, (0, 1, 0)); E.czworokaty([[(p, q - .06, r) for p, q, r in Q]], m, (0, -1, 0))


def zbuduj(teren='taras', odmiana=0):
    o = ODMIANY[int(odmiana) % 4]; g = E.los(540, o['ziarno']); m = [KOLORY[q] for q in o['gl']]; X = np.array([-43, -22, 0, 22, 43.0]); szczyt = np.array([(3, 6, 8, 5, 3), (5, 8, 5, 7, 4), (2, 5, 7, 9, 5), (6, 4, 6, 8, 3)][int(odmiana) % 4]); zaj = []
    for r, y0 in enumerate((-19.0, 0.0, 19.0)):                                # trzy rzędy; przedni najniższy, w środku uliczka ze schodami
        for i, x0 in enumerate(X):
            n = max(1, int(szczyt[i] * (1.0, .92, .55)[r] + g.uniform(-.8, .8))); a = 0.0
            for k in range(n):
                dl = g.choice([18.0, 21.0, 24.0]); a = g.choice([0, 0, .07, -.09, pi / 2 if k and g.random() < .5 else .05]); x, y = x0 + g.uniform(-3, 3), y0 + g.uniform(-2.2, 2.2); z = k * 9.3; dl = min(dl, 20) if abs(a) > 1 else dl; kontener(x, y, z, dl, a, m[int(g.integers(0, 5))], g, o['neon'], k); zaj.append((x, y, z + 9.3, dl, a, r, k == n - 1))
                if r == 2 and k and abs(a) < 1 and g.random() < .7: galeria(x, y, z, dl, a, g)
                if k and g.random() < .35: xs, ys = x + g.choice([-1, 1]) * (dl / 2 - 1), y + 4; R.rura([(xs, ys, z), (xs, ys, z - 9.3)], .45, E.RDZA, 4, (False, False))
    for x, y, z, dl, a, r, g_ in zaj:                                           # dachy: zbiorniki, centrale, ogródek, antena, parasol
        if not g_: continue
        t = g.integers(0, 5)
        if t == 0: N.obrotowa(x - 3, y, [(z, 2.6, E.RDZA), (z + 5.4, 2.6, E.BLACHA), (z + 6.4, .4, None)], 10); N.pudla([(x - 5.2, x - .8, y - 2.2, y + 2.2, z - .1, z + .3)], E.BLACHA, 'd')
        elif t == 1: N.pudla([(x - 4, x + 1, y - 3, y + 2, z, z + 3.0), (x + 3, x + 6, y - 2, y + 2, z, z + 2.0)], E.BETON_J, 'd'); E.czworokaty([[(x - 3.6, y + 2.06, z + .8), (x + .6, y + 2.06, z + .8), (x + .6, y + 2.06, z + 2.4), (x - 3.6, y + 2.06, z + 2.4)]], E.SALA, (0, 1, 0))
        elif t == 2: E.parasole([(x - 3, y, z), (x + 3, y + 1, z)], 2.6, 2.6, (1, 2, 3), int(x) % 7); E.lezaki([(x - 1, y + 1.5, z), (x + 5, y + 1.5, z)], 1.57); E.ludzie([(x, y, z), (x + 1.5, y + .8, z)], int(y) % 5)
        elif t == 3: R.rura([(x, y, z), (x, y, z + 11)], [.35, .12], E.BLACHA, 4, (False, False)); E.lampion((x, y, z + 11.4), .7, E.CZERWONE, 4); u = np.linspace(0, 2 * pi, 9); E.plat(np.stack([np.column_stack([x + .4 + 0 * u, y + .3 * np.cos(u), z + 5 + .3 * np.sin(u)]), np.column_stack([x + 1.5 + 0 * u, y + 2.0 * np.cos(u), z + 5 + 2.0 * np.sin(u)])], 1), E.BETON_J, (1, 0, 0), 30)
        else: H.daszek([(x - 6, y - 4, z + 4.6), (x + 6, y - 4, z + 3.2), (x + 6, y + 4, z + 4.6), (x - 6, y + 4, z + 3.2)], z, E.TKANINA[int(g.integers(0, 5))], .08, 2, .16, E.BLACHA)
    for i in range(6):                                                          # schody w uliczce: biegi na przemian, od posadzki po siódme piętro
        z0, z1 = i * 9.3, (i + 1) * 9.3; xa, xb = (11, 33) if i % 2 else (33, 11); y = 9.6; Q = [(xa, y - 1.2, z0), (xb, y - 1.2, z1), (xb, y + 1.2, z1), (xa, y + 1.2, z0)]; E.czworokaty([Q], E.BLACHA, (0, 0, 1)); E.czworokaty([[(p, q, r - .35) for p, q, r in Q]], E.CIEMNE, (0, 0, -1)); E.czworokaty([[(xa, y + 1.25, z0 + .9), (xb, y + 1.25, z1 + .9), (xb, y + 1.25, z1 + 1.3), (xa, y + 1.25, z0 + 1.3)]], E.RDZA, (0, 1, 0)); N.pudla([(min(xb, xb + 4 * np.sign(xb - xa)), max(xb, xb + 4 * np.sign(xb - xa)), y - 1.6, y + 1.6, z1 - .3, z1)], E.BLACHA)
    for i in range(7): x, y, z, dl, a, r, _ = zaj[int(g.integers(0, len(zaj)))]; szyld(x, 26.0 if r == 2 else y + 5.2, z - 6 + g.uniform(-2, 2), g, o['neon'] if i % 3 else E.CIEPLA)
    N.pudla([(x, x + 1.1, 27, 28.1, 0, 5) for x in (-50, -25, 0, 25, 48)], E.BLACHA, 'dg'); [E.lampion((x + .5, 27.5, 5.4), .7, E.LAMPA, 4) for x in (-50, -25, 0, 25, 48)]; [E.stragan(x, 33, 0, pi if i % 2 else 0, i, 6.5) for i, x in enumerate((-38, -14, 12, 37))]
    q = np.column_stack([g.uniform(-55, 55, 46), g.uniform(26, 38, 46), np.zeros(46)]); E.ludzie(q, 5)
    P = np.array([(-54, 30), (-54, -30), (54, -30), (54, 30)], float); r = lambda z: [(-52, 25, z), (-20, 26.5, z - 3), (18, 26, z + 2), (52, 25, z - 1)]; R.rura(R.krzywa(np.array(r(18)), 9), .5, E.RDZA, 4, (False, False)); R.rura(R.krzywa(np.array(r(27)), 9), .3, E.BLACHA, 4, (False, False))
    return [E.czesc(f'Skupisko · odmiana {int(odmiana) % 4 + 1}')]


def szyld(x, y, z, g, m):
    """Świecący szyld: pionowy albo poziomy, w ciemnej ramie, widoczny z przodu i z boku."""
    b, h = (1.4, g.uniform(8, 15)) if g.random() < .5 else (g.uniform(4, 7), 2.6); N.pudla([(x - b - .3, x + b + .3, y - .5, y + .5, z - .3, z + h + .3)], E.CIEMNE); E.czworokaty([[(x - b, y + .56, z), (x + b, y + .56, z), (x + b, y + .56, z + h), (x - b, y + .56, z + h)]], m, (0, 1, 0))
