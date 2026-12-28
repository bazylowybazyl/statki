"""Rów burtowy: ciemna wnęka na całej długości okrętu między górnym a dolnym pancerzem, trzy pokłady maszynowni, okien i rur."""
import numpy as np

import warsztat as W
from galerie import ramy
from ol_linie import BARK, NOS, RAMPA, ROW_D, ROW_G, RUFA, SCIECIE_, TALIA
from ol_warsztat import Krzywa, loft, los, pas, podklad, rama_na
from powierzchnie import plat, rowno

GL = 40.0                                                    # głębokość wnęki
TORPEDY = (BARK + 42, RAMPA - 42)                            # na skosie rów przykrywa policzek z rurami torped (`ol_dziob.py`)
DOKI = ((40.0, 260.0), (322.0, 542.0), (604.0, 824.0))       # trzy doki fregat (`ol_doki.py`) na prostej burcie bloku barkowego
_o = 34.0                                                    # odcinki kończą się przy okuciach załamań, żeby wnęka nie gięła się na narożniku
ODCINKI = ((NOS + _o, 2586.0), (RAMPA + _o, NOS - _o), (DOKI[2][1] + 2, BARK - _o), (SCIECIE_ + _o, DOKI[0][0] - 2), (TALIA + _o, SCIECIE_ - _o), (-800.0, TALIA - _o))


def modul(sz, H, gl, r, lampa=None):
    """Jedno pole wnęki. Układ: x wzdłuż, y w górę, z na zewnątrz, z = 0 to lico pancerza. Rzadkie okna w ciemnych pasach szyb, reszta to maszynownia."""
    h, s = H - 4, sz - 6
    if W.POZIOM > 1:
        W.kwadrat(-sz / 2, 0, -.8, 5, H, 'tytan')
        W.kwadrat(0, 0, -6, s, h * .9, {'okna': 'grafit', 'rury': 'stal', 'sprzet': 'ciemny', 'zebra': 'stal', 'wrota': 'pancerz'}[r])
        if r == 'okna':
            W.kwadrat(0, 0, -5, s * .8, 2.6, 'okno')
        return
    W.pud(-sz / 2, 0, -gl, -1.0, 5, H, 'tytan', .6)
    W.pud(-sz / 2, 0, -1.4, .6, 2.2, H * .74, 'ciemny', .3)
    if r == 'okna':
        W.pud(0, 0, -gl, -7, s, h, 'grafit', 1, 2.4)
        n = max(1, int((h - 8) / 12.5))
        m = int(s / 5.0)
        for j in range(n):
            y = (j - (n - 1) / 2) * 12.5
            W.pud(0, y, -7.4, -6.0, s - 6, 5.2, 'szklo', .2, .8)
            od, ile = los.randrange(m), los.randint(3, 7)
            for k in range(1, m - 1):
                if (k - od) % m < ile and los.random() < .8:
                    W.kwadrat((k + .5) * s / m - s / 2, y, -5.8, 2.9, 2.3, 'okno' if los.random() < .86 else 'okno_c')
    elif r == 'rury':
        n = max(2, int(h / 15))
        W.pud(0, 0, -gl, -gl + 6, s, h, 'szew', 0)
        for j in range(n):
            y, q = (j - (n - 1) / 2) * h / n, min(5.6, h / n * .36)
            W.walec((-s / 2 - 1, y, -10), (s / 2 + 1, y, -10), q, 'rdza' if los.random() < .14 else los.choice(('stal', 'ciemny', 'tytan')), 12)
            for k in (-.3, .22):
                W.walec((s * k - 2, y, -10), (s * k + 2, y, -10), q * 1.32, 'tytan', 12)
    elif r == 'sprzet':
        W.pud(0, 0, -gl, -9, s, h, 'grafit', 1, 3)
        W.pud(s * .06, h * .10, -9.4, -4.6, s * .74, h * .54, 'ciemny', .9, 2.6)
        W.pud(-s * .14, h * .10, -4.9, -2.8, s * .30, h * .30, 'pancerz', .6, 1.6)
        W.pud(s * .24, h * .10, -4.9, -3.4, s * .16, h * .34, 'stal', .5, 1.2)
        W.pud(0, -h * .34, -9.4, -7, s * .7, 3, 'szew', 0)
    elif r == 'wrota':
        W.pud(0, 0, -gl, -9, s, h, 'grafit', 1, 3)
        W.pud(0, -h * .04, -9.4, -5, s * .66, h * .74, 'pancerz', 1.1, 5)
        W.pud(0, -h * .04, -5.2, -4.4, 1.8, h * .66, 'szew', 0)
        for k in (-1, 1):
            W.pud(k * s * .40, 0, -9.4, -4, 5, h * .7, 'tytan', .7, 1.4)
        W.kwadrat(0, h * .37, -8.6, s * .3, 2, 'okno')
    else:
        W.pud(0, 0, -gl, -11, s, h, 'szew', .4)
        m = max(3, int(s / 8.5))
        for k in range(m):
            W.pud((k + .5) * s / m - s / 2, 0, -11.4, -4.0, 3.2, h - 4, 'stal', .5)
    if lampa:
        for k in range(3):
            W.pud(-s / 2 + 6 + 6.6 * k, -h / 2 + 4, -3.6, -1.8, 4, 2.2, lampa, 0)


def wneka(Qg, Qd, u0, u1, zewn=(0, 1, 0), dl=62.0, gl=GL, pokl=46.0, typy=('zebra', 'sprzet', 'okna', 'rury', 'sprzet', 'wrota', 'zebra', 'sprzet', 'okna'), lampa='led'):
    """Kilkupokładowa wnęka między krzywymi Qg i Qd. Pokład ma około `pokl` jednostek, więc przy dziobie zostaje jeden."""
    v = np.linspace(u0, u1, 60)
    mid = Krzywa(.5 * (Qg(v) + Qd(v)), v)
    uu, _, _, k = rowno(mid, dl, u0, u1)
    c, x, y, z, H = ramy(Qg, Qd, uu, zewn)
    cc, _, yy, zz, HH = ramy(Qg, Qd, v, zewn)
    A, B = Krzywa(cc + yy * (HH / 2 + 2)[:, None] - zz * gl, v), Krzywa(cc - yy * (HH / 2 + 2)[:, None] - zz * gl, v)
    S = pas(A, B, 0, 1, (u0, u1))
    _, N, _, _ = S.ramka(np.array(.5 * (u0 + u1)), np.array(.5))
    if np.dot(N, zz[30]) < 0:
        S.znak = -1
    podklad(S, 'grafit' if W.POZIOM == 3 else 'wnetrze', 0, 60, 1)
    if W.POZIOM == 3:
        plat(S, S.u, (.485, .515), 'okno' if zewn[1] > 0 else 'led', 4)
        return
    nr = los.randrange(len(typy))
    for i in range(len(uu)):
        if H[i] < 14:
            continue
        n = max(1, int(round(H[i] / pokl)))
        h = H[i] / n
        for j in range(n):
            t = typy[(nr + i * 3 + j * 5 + (i // 4)) % len(typy)]
            P = c[i] + y[i] * ((j - (n - 1) / 2) * h)
            with W.uklad(rama_na(P, x[i], z[i])):
                modul(k, h, gl, t, lampa if i % 4 == 1 and j == n - 1 else ('swiatlo' if i % 4 == 3 and j == 0 else None))
                if j and W.POZIOM < 2:                       # pomost między pokładami
                    W.pud(0, -h / 2, -gl, -2.0, k + .5, 3.4, 'tytan', .4)
        if i % 4 == 0 and W.POZIOM < 2:                       # co cztery przęsła gruby wspornik, zlicowany z pancerzem
            with W.uklad(rama_na(c[i] - x[i] * (k / 2), x[i], z[i])):
                W.pud(0, 0, -gl, 5, 15, H[i] + 2, 'pancerz', 1.2)
                W.pud(0, 0, 4.8, 7.4, 7, H[i] * .72, 'ciemny', .6)


def rygiel(x, sz, mat='jasny'):
    """Pancerny rygiel w poprzek rowu: przedłuża wręgę z górnego pancerza na dolny."""
    from ol_blotnik import bark
    from ol_dno import dol
    W.nowa('Kadłub', f'Rygiel {int(x)}')
    Q = []
    for dx, r in (((-sz / 2, 22), (sz / 2, 22)) if W.POZIOM else ((-sz / 2, 11), (-sz / 2 + 7, 22), (sz / 2 - 7, 22), (sz / 2, 11))):  # siatka do gry bez faz
        u = np.array(x + dx)
        pg, ng, _, _ = bark.ramka(u, np.array(.86))
        pd, nd, _, _ = dol.ramka(u, np.array(.09))
        G, D = ROW_G(u), ROW_D(u)
        Q.append([pg - ng * 6, pg + ng * (r + 1), G + (0, r + 11, 8), D + (0, r + 11, -8), pd + nd * (r + 1), pd - nd * 6, D + (0, -24, 0), G + (0, -24, 0)])
    loft(np.array(Q), mat, False)
    if W.POZIOM > 1:
        return
    c = .5 * (ROW_G(np.array(x)) + ROW_D(np.array(x)))
    h = float(ROW_G(np.array(x))[2] - ROW_D(np.array(x))[2])
    T = ROW_G(np.array(x + 20.)) - ROW_G(np.array(x - 20.))
    with W.uklad(rama_na(c + (0, 33, 0), (T[0], T[1], 0), (0, 1, 0))):
        W.pud(0, 0, -2, 4, sz - 26, h * .78, 'pancerz', 1.2, 6)
        W.pud(0, h * .10, 3.6, 4.4, sz - 42, h * .38, 'szew', 0, 3)
        for k in range(max(2, int(h * .36 / 9))):
            W.pud(0, h * .10 - h * .16 + k * 9, 4.2, 6.4, sz - 46, 4.4, 'stal', 0)
        for k in range(3):
            W.pud((k - 1) * 10, -h * .24, 3.8, 5.4, 6.4, 4, 'led', 0)


def rdzen():
    """Ciemna ściana za wnęką i pod płytami: przez szczeliny nie widać drugiej strony okrętu. Przy dokach cofa się za ich tylną ścianę."""
    x = np.linspace(RUFA + 10, 2600.0, 160)                  # przed głębokim czołem dziobu
    gl = GL + 8 + np.interp(x, [DOKI[0][0] - 20, DOKI[0][0] - 2, DOKI[2][1] + 2, DOKI[2][1] + 20], [0, 210, 210, 0])
    d = np.stack([0 * x, gl, 0 * x], -1)
    podklad(pas(Krzywa(ROW_G(x) - d + (0, 0, 14), x), Krzywa(ROW_D(x) - d - (0, 0, 14), x), 0, 1, (x[0], x[-1])), 'wnetrze', 0, 160, 1)


def zbuduj():
    def strona():
        for i, (a, b) in enumerate(ODCINKI):
            W.nowa('Systemy', f'Rów burtowy {i + 1}')
            wneka(ROW_G, ROW_D, a, b)
        W.nowa('Systemy', 'Rdzeń burty')
        rdzen()
        from ol_blotnik import WREGI
        for x in WREGI:
            rygiel(x, 78)
        for (_, a), (b, _) in zip(DOKI, DOKI[1:]):           # słupy między dokami
            rygiel(.5 * (a + b), b - a - 2, 'pancerz')
    W.obie(strona)
