"""Kadłub: jasne błotniki pancerza od rufy po ostrza dziobu, stalowy pokład między nimi, dziobnica i dno."""
import numpy as np

import warsztat as W
from galerie import galeria
from pn_blachy import BL
from pn_linie import (B1, B2, B3, B4, D1, D2, D3, D4, KROK, P0, P1, RDZEN, RDZEN_V, XB, bark, blotnik, burta_d, kil, poklad, przesun, spod_b, spod_k)
from powierzchnie import Pow, listwa, loft, pas, plyta, podklad, poszycie

BLACHY = dict(dl=(28, 54), skos=.55, h=(1.0, 1.6), **BL)
ODCINKI = ((-196, -62), (-6, 58), (168, 262))               # odcinki ciemnego pasa z oknami; reszta pasa jest pancerna
PASY = ((-236, -220, 'pas'), (-213, -207, 'pas'))           # granatowe pasy Terra Novy na biodrach


def grot(x, dl):
    """Krawędź warstwy pancerza: łagodny szpic ku dziobowi, najdalej na grzbiecie błotnika."""
    return lambda v: x + dl * (1 - np.abs(np.clip((np.asarray(v, float) - .26) / np.where(np.asarray(v) < .26, .26, .74), -1, 1)) ** 1.35)


RZ = [0, .30, .64, 1]
RUFA = -254.0


def burta():
    W.nowa('Kadłub', 'Błotnik')
    poszycie(blotnik, RZ, u=(RUFA + 8, 60), detal=.35, brzeg_v=(1, 1), brzeg_u=(0, 0), pasy=PASY, **BLACHY)
    ruf = grot(RUFA, -17)                                   # tylna krawędź: ten sam łagodny szpic, ku silnikom
    for a, b in zip(RZ, RZ[1:]):
        plyta(blotnik, lambda t, a=a, b=b: ruf(a + (b - a) * np.asarray(t)), RUFA + 8, a, b, 1.4, .35, 2.2, 'kosc', .8, 7, (1, 0, int(a == 0), int(b == 1)))
    v = np.linspace(0, 1, 40)
    p, n, _, _ = blotnik.ramka(ruf(v), v)
    listwa(p + n * .2, 2.0, 1.9, 'zloto', n, .3)
    W.nowa('Kadłub', 'Ostrze')
    poszycie(blotnik, RZ, u=(225, 344), detal=0, brzeg_v=(1, 1), brzeg_u=(0, 1), **{**BLACHY, 'dl': (46, 80)})
    W.nowa('Kadłub', 'Bark')
    S2 = bark
    for (a, b) in zip(RZ, RZ[1:]):
        k = lambda t, a=a, b=b: grot(256, 30)(a + (b - a) * np.asarray(t))
        g = np.linspace(60, 256, 5)
        g[1:-1] += W.los.uniform(-9, 9)
        for i, (p, q) in enumerate(zip(g, g[1:])):
            sk = lambda t, x, i=i: x - (10 * (np.asarray(t) - .5) if x > 60 else 0)
            R = k if i == 3 else (lambda t, q=q: sk(t, q))
            plyta(S2, lambda t, p=p: sk(t, p), R, a, b, 1.6, .35, 2.2, W.odcien('kosc'), .8, 9, (0, 0, int(a == 0), int(b == 1)))
    podklad(S2, 'szew', -1.2, 40, 8, (58, 262))
    v = np.linspace(0, 1, 40)
    p, n, _, _ = S2.ramka(grot(256, 30)(v), v)
    listwa(p + n * .4, 2.0, 1.9, 'zloto', n, .3)
    W.nowa('Kadłub', 'Krawędź błotnika')
    x = np.linspace(RUFA - 1, 344, 160)
    _, n, _, _ = blotnik.ramka(x, np.zeros(160))
    s = np.interp(x, [-255, -236, 250, 351], [2.4, 5.0, 4.4, 1.2])
    listwa(B1(x) + n * .3 + (0, 1, 0) * (s * .25)[:, None], s, np.interp(x, [-255, 260, 351], [3.0, 3.0, 1.2]), 'kosc_j', n, .7)
    listwa(B1(x) + (0, -.6, -2.6), 1.0, 1.2, 'okno_c', (0, -1, 0), .1)
    _, n, _, _ = blotnik.ramka(x, np.ones(160))
    listwa(B4(x) + n * .5, np.interp(x, [-268, 200, 351], [2.6, 2.6, 1.0]), 1.8, 'zloto', n, .3)
    W.nowa('Kadłub', 'Dolny pancerz')
    spod = {**BLACHY, 'dl': (30, 58), 'skos': -.4}
    poszycie(spod_b, [0, 1], u=(-262, 344), detal=.2, brzeg_v=(1, 1), pasy=PASY, **spod)
    poszycie(spod_k, [0, 1], u=(-262, KROK), detal=.2, pasy=PASY, **spod)
    W.nowa('Kadłub', 'Stępka')
    poszycie(kil, [0, .55, 1], u=(-262, 286), detal=.3, brzeg_v=(1, 0), **spod)
    listwa(D1(x) - (0, 0, .4), np.interp(x, [-268, 200, 351], [2.2, 2.2, 1.0]), 1.4, 'popiel', (0, 0, -1), .3)
    lam = 'lampa_z' if W._strona[-1] < 0 else 'lampa_c'
    W.nowa('Systemy', 'Pas burtowy')
    for a, b in ODCINKI:
        galeria(B4, D1, a, b, dl=17, gl=7, lampa=lam, typy=['okna', 'rury', 'okna', 'zebra', 'okna', 'sprzet'])
    W.nowa('Kadłub', 'Pancerz pasa')
    S = pas(B4, D1, 1.2, 1, XB)
    for a, b in ((-262, ODCINKI[0][0]), *((p[1], q[0]) for p, q in zip(ODCINKI, ODCINKI[1:])), (ODCINKI[-1][1], 344)):
        podklad(S, 'szew', -1.2, 24, 2, (a - 1.5, b + 1.5))
        g = np.linspace(a, b, max(2, round((b - a) / 30)) + 1)
        for i, (p, q) in enumerate(zip(g, g[1:])):
            sk = lambda t, x: x - 9 * (np.asarray(t) - .5)
            plyta(S, lambda t, p=p: sk(t, p), lambda t, q=q: sk(t, q), 0, 1, 1.7, .4, 2.0, W.odcien('kosc_j'), .8, 8, (0, 0, 1, 1))
            if i % 2 == 0 and q < 300:
                with W.uklad(S.macierz(.5 * (p + q), .5, 1.7)):
                    W.pud(0, 0, 0, .7, 9, 4.6, 'grafit_j', .2, 1.2)
                    W.pud(0, 0, .6, .9, 7, 1.4, 'okno', 0)
    W.nowa('Systemy', 'Wnętrze ostrza')
    galeria(przesun(B1, 0, -4), D2, KROK + 2, 318, zewn=(0, -1, 0), dl=17, gl=6, typy=['okna', 'zebra', 'okna', 'rury'])
    W.nowa('Kadłub', 'Czubek ostrza')                       # nakładka z progiem: obejmuje końce płyt ze wszystkich stron
    P = []
    for q, r in ((337, .2), (338.5, 4.4), (344, 3.8), (351, 2.6)):
        g = np.array([k(np.array(float(q))) for k in (B1, B2, B3, B4, D1, D2)])
        c = g.mean(0)
        P.append(g + (g - c) * (0, 1, 1) / np.maximum(np.linalg.norm((g - c)[:, 1:], axis=1), 1e-3)[:, None] * r)
    c = P[-1].mean(0)
    P.append(c + (P[-1] - c) * .1 + (17, -1.4, -2.0))
    loft(np.array(P), 'kosc_j', False)
    loft(np.array([P[1] - (.8, 0, 0), P[1] + (P[1] - P[1].mean(0)) * .035 - (.8, 0, 0), P[1] + (P[1] - P[1].mean(0)) * .035 + (1.0, 0, 0), P[1] + (1.0, 0, 0)]), 'zloto', False)
    W.nowa('Kadłub', 'Wręga rufowa')
    g = np.array([k(np.array(-261.5)) for k in (B4, D1, D2, D3, D4)])
    t = np.r_[0, np.cumsum(np.linalg.norm(np.diff(g, axis=0), axis=1))]
    s = np.linspace(0, t[-1], 26)
    p = np.stack([np.interp(s, t, g[:, j]) for j in range(3)], 1)
    d = p * (0, 1, 1)
    listwa(p - d / np.linalg.norm(d, axis=1)[:, None] * 1.4, 4.4, 3.4, 'kosc_j', d, .6)


def skrzela():
    """Cztery ukośne szczeliny chłodnic za barkiem, jak w błotniku wyścigówki."""
    W.nowa('Kadłub', 'Skrzela barku')
    for i in range(4):
        x = 66 + 11.5 * i
        sk = lambda t, x=x: x + 13 * (np.asarray(t) - .5)
        v0, v1 = .665 + .012 * i, .925 - .022 * i
        plyta(bark, lambda t: sk(t) - 3.6, lambda t: sk(t) + 3.6, v0 - .012, v1 + .012, 2.6, .3, 1.5, 'popiel', 0, 6, (1, 1, 1, 1))
        plyta(bark, lambda t: sk(t) - 2.5, lambda t: sk(t) + 2.5, v0, v1, 2.8, .05, 1.0, 'szew', 0, 6, (1, 1, 1, 1))
        plyta(bark, lambda t: sk(t) - .4, lambda t: sk(t) + .5, v0 + .015, v1 - .015, 2.95, .05, 1.0, 'rdzen', 0, 6, (1, 1, 1, 1))
        plyta(bark, lambda t: sk(t) + .9, lambda t: sk(t) + 2.6, v0, v1, 4.4, .3, 1.0, 'kosc_c', 0, 6, (1, 1, 1, 1))


def kotwica():
    """Kotwica patentowa w kluzie na burcie dziobnicy."""
    W.nowa('Kadłub', 'Kotwica')
    x, v = 236.0, .30
    plyta(burta_d, x - 8.5, x + 7.5, v - .17, v + .24, 2.0, .3, 1.5, 'popiel', 0, 5, (1, 1, 1, 1))
    plyta(burta_d, x - 7, x + 6, v - .14, v + .21, 2.15, .05, 1.5, 'szew', 0, 5, (1, 1, 1, 1))
    M = burta_d.macierz(np.array(x - .5), np.array(v + .02), 2.2)
    with W.uklad(M):                                        # lokalnie: x ku dziobowi, z od burty; w dół to -y albo +y zależnie od burty
        g = -1 if np.array(M)[2, 1] > 0 else 1
        W.belka((0, -g * 5.5, .9), (0, g * 5.0, .9), 1.7, 1.5, 'stal', (0, 0, 1))
        W.belka((-4.6, g * 2.4, .9), (0, g * 5.6, .9), 1.8, 1.7, 'stal', (0, 0, 1))
        W.belka((4.6, g * 2.4, .9), (0, g * 5.6, .9), 1.8, 1.7, 'stal', (0, 0, 1))
        W.walec((0, -g * 5.6, .2), (0, -g * 5.6, 2.2), 1.5, 'tytan', 12)


def dziobnica():
    W.nowa('Kadłub', 'Burta dziobnicy')
    poszycie(burta_d, [0, .42, 1], u=(KROK - 6, 286), detal=.25, brzeg_v=(1, 1), brzeg_u=(1, 1), **{**BLACHY, 'dl': (26, 52)})
    x = np.linspace(-262, 287, 150)
    W.nowa('Pokład', 'Krawędź pokładu')
    q = x > 150
    _, n, _, _ = poklad.ramka(x[q], np.ones(int(q.sum())))
    listwa(P1(x[q]) + (0, 0, .3), np.interp(x[q], [150, 200, 287], [2.0, 3.0, 1.8]), 2.4, 'kosc_j', n, .5)
    W.nowa('Systemy', 'Rynna pokładu')
    x = np.linspace(-262, KROK + 6, 90)
    a, b = P1(x) - (0, 0, .5), B1(x) - (0, 0, 1.0)
    loft(np.stack([a - (0, 2, 2), b - (0, 0, 9), b, b - (0, 1.2, 0), a - (0, -.6, 2.4), a - (0, 2, 0)], 1), 'grafit', False)
    # krok: ściana między dziobnicą a ostrzem
    W.nowa('Systemy', 'Krok ostrza')
    x = KROK
    a, b, c, d = P1(np.array(x)), B1(np.array(x)), D2(np.array(x)), D3(np.array(x))
    P = np.array([a - (0, 1, 1), b - (0, 0, 1), c, d])
    loft(np.stack([P + (3, 0, 0), P - (5, 0, 0)]), 'grafit', False)


def zbuduj():
    W.obie(burta)
    W.obie(skrzela)
    W.obie(dziobnica)
    W.obie(kotwica)

    def pokl():
        W.nowa('Pokład', 'Pokład')
        w = {**BLACHY, 'dl': (26, 52), 'detal': .4, 'mat': 'popiel_c'}
        poszycie(poklad, [0, .42, 1], u=(-262, RDZEN[0]), brzeg_v=(0, 1), brzeg_u=(1, 1), **w)
        poszycie(poklad, [RDZEN_V, 1], u=RDZEN, brzeg_v=(1, 1), brzeg_u=(0, 0), podklad_mat=None, **w)
        podklad(Pow(poklad.f, poklad.znak, poklad.u, (RDZEN_V, 1)), 'szew', -1.2, 8, 3, RDZEN)
        poszycie(poklad, [0, .42, 1], u=(RDZEN[1], 222), brzeg_v=(0, 1), brzeg_u=(1, 0), **w)
        poszycie(poklad, [0, 1], u=(222, 286), brzeg_v=(0, 1), brzeg_u=(0, 1), **{**w, 'detal': 0, 'dl': (20, 30)})
    W.obie(pokl)
    with W.srodek():
        W.nowa('Kadłub', 'Pawęż')                           # tylna krawędź pokładu nad silnikami
        v = np.linspace(-1, 1, 41)
        p = poklad.p(np.full(41, -261.0), np.abs(v)) * np.c_[np.ones(41), np.sign(v) + (v == 0), np.ones(41)]
        listwa(p - (0, 0, 2.2), 5.0, 4.4, 'kosc_j', (0, 0, 1), .9)
        listwa(p - (2.6, 0, .4), 1.0, 1.4, 'zloto', (0, 0, 1), .2)
        for y in np.linspace(-54, 54, 9):
            z = float(np.interp(y, p[:, 1], p[:, 2]))
            W.pud(-263.4, y, z - .6, z + .6, .7, 4.0, 'okno', 0)
        W.nowa('Kadłub', 'Listwa stępki')
        x = np.linspace(-256, 284, 90)
        listwa(D4(x) + (0, 0, .6), np.interp(x, [-256, -200, 240, 284], [2, 4, 3, 1.6]), 2.4, 'zloto', (0, 0, -1), .4)
        W.nowa('Kadłub', 'Stewa')
        P = []
        for q, r in ((280, .2), (281.5, 2.6), (289, 2.4), (295.5, 1.9)):
            g = np.array([k(np.array(float(q))) for k in (P0, P1, D3, D4)])
            c = np.array([q, 0, .5 * (g[0][2] + g[-1][2])])
            g = g + (g - c) * (0, 1, 1) / np.maximum(np.linalg.norm((g - c)[:, 1:], axis=1), 1e-3)[:, None] * r
            P.append(np.concatenate([g, g[-2:0:-1] * (1, -1, 1)]))
        c = P[-1].mean(0)
        P.append(c + (P[-1] - c) * .12 + (10, 0, -1.8))
        loft(np.array(P), 'kosc_j', False)
        z = np.array([p[:, 2] for p in P[1:]])
        x = np.array([p[0, 0] for p in P[1:]])
        for j in (0, 3):                                    # mosiężna stewa: wąska listwa na grzbiecie i pod spodem
            listwa(np.c_[x, 0 * x, z[:, j]], np.linspace(3.0, 1.2, len(x)), 1.4, 'zloto', (0, 0, 1 if j == 0 else -1), .3)
        W.nowa('Systemy', 'Ściana rufowa')
        P = []
        for q, r in ((-262, 5.0), (-270, 5.0)):
            g = np.array([k(np.array(float(q))) for k in (P0, P1, B1, B4, D1, D2, D3, D4)])
            c = np.array([q, 0, 0])
            d = (g - c) * (0, 1, 1)
            g = g - d / np.maximum(np.linalg.norm(d, axis=1), 1e-3)[:, None] * r
            P.append(np.concatenate([g, g[-2:0:-1] * (1, -1, 1)]))
        loft(np.array(P), 'grafit', False)
