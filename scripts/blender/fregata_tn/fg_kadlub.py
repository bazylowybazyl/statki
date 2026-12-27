"""Kadłub: dwa pasy pancerza z dużych płyt od rufy po ostrza dziobu, stalowy pokład między nimi, kanał z wyrzutnią, dno."""
import numpy as np
from mathutils import Matrix

import warsztat as W
from fg_linie import (B1, B2, B4, D1, D2, D3, KROK, P0, P1, REAKTOR, XK, burta, dno, dol, poklad, skos, wierzch, wnetrze)
from fg_poszycie import blachy, okucie, rzad, wneka
from fg_skala import pomniejsz
from powierzchnie import Krzywa, listwa, loft, plyta, podklad

K1 = XK[1]                                      # koniec ostrzy
PASY = (-54.6, -50.8, -49.4, -48.2)             # granatowe pasy Terra Novy na biodrach: cięcia
OKNA = (17.0, 36.0)                             # odcinek ciemnego pasa z oknami; reszta pasa jest pancerna


def uskok_w(t):
    """Przednia krawędź grubszego pancerza na górnej półce: łagodny szpic, najdalej przy załamaniu kadłuba."""
    return 47.0 + 6.5 * np.asarray(t, float) ** 1.3


def uskok_s(t):
    return 53.5 - 8.5 * np.asarray(t, float) ** .8


def uskok_d(t):
    return 45.0 - 5.0 * np.asarray(t, float)


def pancerz_gorny():
    W.nowa('Kadłub', 'Pancerz górny')
    if W.POZIOM < 2:
        podklad(wierzch, 'szew', -.5, 60, 3, (-59.5, K1 - 2))
        podklad(skos, 'szew', -.5, 44, 5, (-9, K1 - 2))
    rzad(wierzch, [-60, *PASY, -35, -20, -5, 12, 30, uskok_w], 0, 1, .80, ukos=-3.0, brzeg=(1, 1, 1, 1),
         barwy=[None, 'pas', None, 'pas'] + [None] * 6)
    rzad(skos, [lambda t: -10.5 - 9.0 * np.asarray(t, float), 1, 14, 29, uskok_s], 0, 1, .80, ukos=3.4, brzeg=(1, 1, 1, 1))
    W.nowa('Kadłub', 'Ostrze')                  # przed uskokiem jedna gładka płyta na ścianę
    rzad(wierzch, [lambda t: uskok_w(t) - 3, K1 - 1.4], 0, 1, .34, brzeg=(1, 1, 1, 1))
    rzad(skos, [lambda t: uskok_s(t) - 3, K1 - 1.4], 0, 1, .34, brzeg=(1, 1, 1, 1))
    W.nowa('Kadłub', 'Okucia pancerza')
    okucie(wierzch, lambda t: uskok_w(t) - .25, .02, .98, .74)
    okucie(skos, lambda t: uskok_s(t) - .25, .02, .98, .74)
    x = np.linspace(-14, K1 - 1.6, 110)
    _, n, _, _ = skos.ramka(x, np.ones(110))
    listwa(B4(x) + n * np.where(x < 45, .55, .2)[:, None], np.interp(x, [-14, 60, K1 - 2], [.6, .55, .35]), .42, 'zloto', n, .1)


def pancerz_dolny():
    W.nowa('Kadłub', 'Pancerz dolny')
    if W.POZIOM < 2:
        podklad(dol, 'szew', -.5, 50, 4, (-26, K1 - 2))
        podklad(dno, 'szew', -.5, 60, 4, (-59.5, K1 - 2))
    rzad(dol, [lambda t: -22.0 - 9.0 * np.asarray(t, float), -10, 3, 16, 30, uskok_d], 0, 1, .70, ukos=-3.0, brzeg=(1, 1, 1, 1))
    rzad(dol, [lambda t: uskok_d(t) - 3, K1 - 1.4], 0, 1, .34, brzeg=(1, 1, 1, 1))
    okucie(dol, lambda t: uskok_d(t) - .25, .02, .98, .64)
    blachy(dno, (0, 1), u=(-59.5, K1 - 1.4), dl=(14, 22), skos=-.3, detal=.45, spod=False, h=(.45, .62), d=.8, krok=2.2,
           gdzie=lambda x, v: x < 34)                # na cienkim ostrzu osprzęt wystawałby poza obrys
    x = np.linspace(-14, K1 - 1.6, 100)
    listwa(D1(x) - (0, 0, .1), np.interp(x, [-14, 60, K1 - 2], [.7, .6, .35]), .45, 'popiel', (0, 0, -1), .1)


def pas_burtowy():
    """Pas między górnym a dolnym pancerzem: krótki ciemny odcinek z oknami, dalej gładkie płyty z pojedynczą lampką."""
    W.nowa('Systemy', 'Pas burtowy')
    wneka(B4, D1, *OKNA, dl=6.6, gl=2.0, typy=('okna', 'rury', 'okna'), lampa='lampa_c')
    W.nowa('Kadłub', 'Pancerz pasa')
    if W.POZIOM < 2:
        podklad(burta, 'szew', -.5, 20, 2, (-24, OKNA[0] - .6))
        podklad(burta, 'szew', -.5, 26, 2, (OKNA[1] + .6, K1 - 2))
    rzad(burta, [-22, -9, 4, OKNA[0]], 0, 1, .55, ukos=-2.2, brzeg=(1, 1, 1, 1), mat='kosc_j')
    rzad(burta, [OKNA[1], 49, K1 - 1.4], 0, 1, .40, ukos=-1.6, brzeg=(1, 1, 1, 1), mat='kosc_j')
    if W.POZIOM < 2:
        for x in (-1.0, 11.0, 43.5):
            with W.uklad(burta.macierz(np.array(x), np.array(.5), .5)):
                W.pud(0, 0, -.1, .35, 3.4, 1.5, 'grafit_j', .08, .4)
                W.pud(0, 0, .3, .48, 2.3, .55, 'okno', 0)


def kanal():
    """Kanał między ostrzami: ciemne ściany z oknami i rurami, świetlna linia, w głębi czterorurowa wyrzutnia."""
    x1 = K1 - 7.0
    W.nowa('Kadłub', 'Wargi kanału')
    for a, c in ((0, .17), (.83, 1)):
        rzad(wnetrze, [KROK + .4, K1 - 1.4], a, c, .30, d=.7, brzeg=(1, 1, 1, 1), krok=3)
    rzad(wnetrze, [x1, K1 - 1.4], .17, .83, .28, d=.7, brzeg=(1, 1, 1, 1))
    W.nowa('Systemy', 'Ściana kanału')
    x = np.linspace(KROK, K1 - 1, 30)
    G = lambda u: wnetrze.f(np.asarray(u, float), np.full(np.shape(u), .17))
    Dl = lambda u: wnetrze.f(np.asarray(u, float), np.full(np.shape(u), .83))
    wneka(Krzywa(G(x), x), Krzywa(Dl(x), x), KROK + 1.2, x1, zewn=(0, -1, 0), dl=6.8, gl=1.3, cof=.3, typy=('rury', 'okna', 'zebra'), zap=(.2, .2))
    t = np.linspace(KROK + .8, K1 - 2, 50)
    p, n, _, _ = wnetrze.ramka(t, np.full(50, .185))
    listwa(p + n * .1, .34, .34, 'okno_c', n, .04)


def wyrzutnia():
    """Tylna ściana kanału: cztery rury torped w ramie."""
    if W.POZIOM > 1:  # dalekie poziomy biorą całą kasetę z eksportu płyt
        return
    W.nowa('Broń', 'Wyrzutnia torped', (KROK + 5.7, 0, -2.5))
    z1 = float(P0(np.array(KROK))[2])
    b = float(B1(np.array(KROK))[1])
    W.pud(KROK - 1.2, 0, -10.6, z1 - .5, 2.4, 2 * b - .4, 'grafit', .2)
    for s in (-1, 1):
        W.pud(KROK, s * (b - 1.0), -10.2, z1 - 1.0, 1.2, 1.3, 'popiel', .2)
        W.pud(KROK + .5, s * (b - 1.0), -4.5, .5, .5, .5, 'swiatlo', .05)
    W.pud(KROK, 0, z1 - 2.2, z1 - .9, 1.4, 2 * b - 2, 'popiel', .2)
    W.pud(KROK, 0, -10.4, -9.2, 1.4, 2 * b - 2, 'popiel', .2)
    for y in (-2.15, 2.15):
        for q in (-5.4, .4):
            W.obrot((KROK - .5, y, q), (1, 0, 0), [(0, 2.05), (1.2, 2.0), (1.4, 1.75), (5.2, 1.7), (5.4, 1.85), (6.2, 1.85), (6.2, 1.45), (1.5, 1.35)],
                    'dzialo_j', 24, zamknij=False)
            W.obrot((KROK + 1.2, y, q), (1, 0, 0), [(0, 1.36), (.05, 0)], 'szew', 24, zamknij=False)
            W.obrot((KROK + 5.5, y, q), (1, 0, 0), [(0, 1.84), (0, 1.94), (.4, 1.94), (.4, 1.84)], 'zloto', 24, zamknij=False)
            W.obrot((KROK + 1.3, y, q), (1, 0, 0), [(0, 1.15), (1.0, 1.12), (2.2, .72), (2.9, .22)], 'popiel', 20)     # głowica torpedy
            W.obrot((KROK + 4.2, y, q), (1, 0, 0), [(0, .22), (.18, .14)], 'rdzen', 10)
    for y in (-.35, .35):
        W.walec((KROK + .4, y, -9.2), (KROK + .4, y, z1 - 2.2), .22, 'miedz', 8)


def czubek():
    """Jasna nakładka na końcu ostrza z cienką złotą obręczą."""
    W.nowa('Kadłub', 'Czubek ostrza')
    P = []
    for q, r in ((K1 - 2.8, .35), (K1 - 2.1, .95), (K1 - .2, .80)):
        g = np.array([k(np.array(q)) for k in (B1, B2, B4, D1, D2, D3)])
        c = g.mean(0)
        P.append(g + (g - c) * (0, 1, 1) / np.maximum(np.linalg.norm((g - c)[:, 1:], axis=1), 1e-3)[:, None] * r)
    c = P[-1].mean(0)
    P.append(c + (P[-1] - c) * .10 + (4.6, -.35, -.5))
    loft(np.array(P), 'kosc_j', False)
    m = P[1].mean(0)
    k = P[1] + (P[1] - m) * .045
    loft(np.array([P[1] - (.25, 0, 0), k - (.25, 0, 0), k + (.35, 0, 0), P[1] + (.35, 0, 0)]), 'zloto', False)


def pokl():
    a, b = REAKTOR
    W.nowa('Pokład', 'Pokład')
    w = dict(mat='popiel', dl=(9, 16), skos=0, h=(.30, .42), f=.08, d=.5, brzeg_v=(0, 1))
    blachy(poklad, (0, .5, 1), u=(-60, a - .4), detal=.4, **w)
    blachy(poklad, (0, .5, 1), u=(b + .4, KROK), detal=.4, **w)
    W.nowa('Pokład', 'Krawędź pokładu')
    x = np.linspace(-60, K1 - 1.5, 130)
    listwa(B1(x) + (0, .42, .35), np.interp(x, [-60, 40, K1 - 2], [1.05, 1.0, .5]), np.interp(x, [-60, 60, K1 - 2], [.75, .7, .4]), 'kosc_j', (0, 0, 1), .16)
    x = np.linspace(-59.5, KROK - .3, 90)
    listwa(B1(x) - (0, .02, .55), .28, .34, 'okno_c', (0, -1, 0), .04)
    g, p = B1(x), P1(x)                         # rynna między pokładem a pancerzem
    loft(np.stack([p - (0, .4, .1), g + (0, .5, -.2), g + (0, .5, -2.4), p - (0, .4, 2.4)], 1), 'grafit', False)


def zaluzje():
    """Wyloty ciepła w pokrywie nad silnikiem: rama, ciemne dno z błękitnym żarem i skośne lamele."""
    if W.POZIOM > 2:
        return
    W.nowa('Kadłub', 'Żaluzje silnika')
    a, b, v0, v1 = -46.4, -35.0, .17, .85
    uk = lambda x: (lambda t: x - 2.6 * (np.asarray(t, float) - .5))
    plyta(wierzch, uk(a), uk(b), v0, v1, 1.12, .16, .9, 'popiel', 0, 2, (1, 1, 1, 1))
    plyta(wierzch, uk(a + .7), uk(b - .7), v0 + .05, v1 - .05, 1.18, .02, .3, 'szew', 0, 2, (1, 1, 1, 1))
    n = 6
    for i in range(n):
        x = a + .9 + (b - a - 1.8) * (i + .5) / n
        plyta(wierzch, uk(x - .62), uk(x - .38), v0 + .08, v1 - .08, 1.24, .02, .2, 'rdzen', 0, 2, (1, 1, 1, 1))
        plyta(wierzch, uk(x - .1), uk(x + .72), v0 + .05, v1 - .05, 1.62, .14, .6, 'kosc_c', 0, 2, (1, 1, 1, 1))


def wlazy():
    """Kilka włazów i kratek na pancerzu, każdy na środku swojej płyty. Reszta blach zostaje gładka."""
    if W.POZIOM > 1:
        return
    W.nowa('Kadłub', 'Włazy pancerza')
    for S, x, v, h, k, f in ((skos, 7.6, .50, .80, .34, lambda: W.wlaz(21, 14, 'kosc')), (wierzch, -13.4, .52, .80, .30, lambda: W.wlaz(18, 9.5, 'kosc')),
                             (skos, 21.6, .52, .80, .32, lambda: W.kratka(17, 11)), (dol, 9.4, .50, .70, .34, lambda: W.kratka(20, 10)),
                             (dol, 23.0, .50, .70, .34, lambda: W.wlaz(18, 13, 'kosc'))):
        with pomniejsz(k, S.macierz(np.array(x), np.array(v), h)):
            f()


def osprzet_pokladu():
    """Drobiazgi okrętowe na pokładzie: pachoły i skrzynki przy pancerzu."""
    if W.POZIOM > 1:
        return
    W.nowa('Pokład', 'Osprzęt pokładu')
    z = lambda x, y: float(poklad.p(np.array(x), np.array(y / float(P1(np.array(x))[1])))[2]) + .36
    for x, y in ((46.4, 4.3), (18.6, 5.9), (-57.0, 5.4)):     # pachoły parami
        with W.uklad(W.przesun(x, y, z(x, y))):
            W.pud(0, 0, -.1, .22, 2.4, .95, 'stal', .06, .2)
            for q in (-.62, .62):
                W.obrot((q, 0, .1), (0, 0, 1), [(0, .30), (.62, .28), (.7, .42), (.86, .42), (.92, .34)], 'grafit_j', 14)
    for x, y, dx, dy, h in ((-3.6, 5.7, 3.6, 1.7, .95), (22.4, 6.1, 2.2, 1.0, .7), (-39.6, 6.4, 2.4, 1.2, .9)):
        W.pud(x, y, z(x, y) - .1, z(x, y) + h, dx, dy, W.odcien('popiel'), .14, .22)
        W.pud(x, y, z(x, y) + h - .05, z(x, y) + h + .1, dx * .55, dy * .4, 'tytan', .04)


def kabestan():
    """Na osi: kabestan przed falochronem i właz na rufie."""
    if W.POZIOM > 1:
        return
    W.nowa('Pokład', 'Kabestan i właz')
    z = float(P0(np.array(43.4))[2]) + .34
    W.obrot((43.4, 0, z - .1), (0, 0, 1), [(0, 1.15), (.25, 1.15), (.4, .72), (1.0, .60), (1.15, .92), (1.4, .92), (1.55, .6)], 'grafit_j', 24)
    W.obrot((43.4, 0, z + .45), (0, 0, 1), [(0, .78), (.4, .72)], 'miedz', 24, zamknij=False)
    with pomniejsz(.20, Matrix.Translation((-56.6, 0, float(P0(np.array(-56.6))[2]) + .34))):
        W.wlaz(20, 16, 'popiel')


def stepka():
    W.nowa('Kadłub', 'Stępka')
    x = np.linspace(-59.5, KROK - .5, 60)
    y, z = D3(x)[:, 1] - .1, D3(x)[:, 2]
    k = np.interp(x, [-59.5, -50, 38, KROK], [.4, .75, .75, .3])
    loft(np.stack([np.c_[x, -y, z + .4], np.c_[x, y, z + .4], np.c_[x, y, z - .1], np.c_[x, y - 1.1, z - k], np.c_[x, 1.1 - y, z - k], np.c_[x, -y, z - .1]], 1),
         'popiel', False)
    if W.POZIOM > 1:
        return
    listwa(np.c_[x[4:-6], 0 * x[4:-6], z[4:-6] - k[4:-6]], .5, .3, 'zloto', (0, 0, -1), .08)


def zbuduj():
    def strona():
        pancerz_gorny()
        pancerz_dolny()
        pas_burtowy()
        kanal()
        czubek()
        pokl()
        zaluzje()
        wlazy()
        osprzet_pokladu()
    W.obie(strona)
    with W.srodek():
        wyrzutnia()
        stepka()
        kabestan()
        W.nowa('Pokład', 'Falochron')           # niski próg na końcu pokładu
        b = float(B1(np.array(KROK))[1]) - .6
        z = float(P0(np.array(KROK))[2])
        t = np.linspace(-1, 1, 21)
        listwa(np.c_[KROK - 3.4 + 2.8 * (1 - np.abs(t) ** 1.4), t * b, z + .55 - .35 * np.abs(t) + .22 * (1 - np.abs(t))], .6, 1.0, 'kosc_j', (0, 0, 1), .14)
