"""Biodra: druga warstwa pancerza nad silnikami. Przód odstaje od burty i tworzy skośny wlot, tył osłania beczkę."""
import numpy as np

import warsztat as W
from fg_kadlub import PASY
from fg_linie import RUFA, WARGA, biodro_d, biodro_g, biodro_p, burta, dol, skos
from fg_poszycie import okucie, rzad, wneka
from powierzchnie import Krzywa, listwa, pas, podklad

OKNA = (-46.0, -31.6)                           # odcinek z oknami między górną a dolną warstwą


def _brzeg(S, v):
    return lambda x: S.f(np.asarray(x, float), np.full(np.shape(x), float(v)))


skraj_g = pas(_brzeg(biodro_g, 1), _brzeg(biodro_p, 0), 0, 1, (RUFA, -15.0))        # faza między pochyłą burtą a pasem
skraj_d = pas(_brzeg(biodro_p, 1), _brzeg(biodro_d, 0), 0, 1, (RUFA, -17.0))


def pancerz():
    W.nowa('Kadłub', 'Biodro')
    if W.POZIOM < 2:
        podklad(biodro_g, 'szew', -.5, 26, 8, (RUFA + .6, -15.6))
        podklad(biodro_d, 'szew', -.5, 26, 8, (RUFA + .6, -25.6))
    g, d = WARGA['g'], WARGA['d']
    barwy = [None, 'pas', None, 'pas', None, None]
    rzad(biodro_g, [RUFA, *PASY, -32, lambda t: g(.34 * np.asarray(t))], 0, .34, .62, ukos=1.2, brzeg=(1, 1, 1, 0), barwy=barwy)
    rzad(biodro_g, [RUFA, *PASY, -19.5, lambda t: g(.34 + .66 * np.asarray(t))], .34, 1, .62, ukos=2.6, brzeg=(1, 1, 0, 1), barwy=barwy)
    rzad(skraj_g, [RUFA, -44, -28, -15], 0, 1, .10, d=.7, brzeg=(1, 1, 1, 1), mat='kosc_j', szew=.12)       # węższa niż zwykły szew x 3
    rzad(biodro_d, [RUFA, -45, -32, lambda t: d(np.asarray(t))], 0, 1, .60, ukos=-3.0, brzeg=(1, 1, 1, 1))
    rzad(skraj_d, [RUFA, -44, -28, -17], 0, 1, .10, d=.7, brzeg=(1, 1, 1, 1), mat='kosc_j', szew=.12)
    W.nowa('Kadłub', 'Pas biodra')
    if W.POZIOM < 2:
        podklad(biodro_p, 'szew', -.5, 8, 2, (RUFA + .6, OKNA[0] - .4))
        podklad(biodro_p, 'szew', -.5, 10, 2, (OKNA[1] + .4, -17.6))
    rzad(biodro_p, [RUFA, *PASY, OKNA[0]], 0, 1, .40, ukos=-1.0, brzeg=(1, 1, 1, 1), mat='kosc_j', barwy=barwy[:5])
    rzad(biodro_p, [OKNA[1], WARGA['p']], 0, 1, .40, brzeg=(1, 1, 1, 1), mat='kosc_j')
    W.nowa('Systemy', 'Okna biodra')
    x = np.linspace(OKNA[0] - 1, OKNA[1] + 1, 24)
    wneka(Krzywa(_brzeg(biodro_p, 0)(x), x), Krzywa(_brzeg(biodro_p, 1)(x), x), *OKNA, dl=7.4, gl=1.8, typy=('okna', 'rury'), lampa='lampa_c')
    W.nowa('Kadłub', 'Okucia biodra')
    okucie(biodro_g, lambda t: WARGA['g'](.12 + .88 * t) - .3, .12, 1, .56, .5)
    okucie(biodro_p, lambda t: WARGA['p'](t) - .3, 0, 1, .36, .5)
    okucie(biodro_d, lambda t: WARGA['d'](.62 * t) - .3, 0, .62, .54, .5)
    for S, a, b in ((biodro_g, .02, 1), (biodro_p, 0, 1), (biodro_d, 0, .98)):
        okucie(S, lambda t: RUFA + .3 + 0 * t, a, b, .5 if S is not biodro_p else .34, .55)
    x = np.linspace(RUFA + .2, -15.2, 50)
    p, n, _, _ = skraj_g.ramka(x, np.full(50, .12))
    listwa(p + n * .06, .5, .34, 'zloto', n, .08)


def wlot():
    """Wnętrze wlotu: ciemne gardło na burcie, łopatki wzdłuż opływu i błękitny żar między nimi."""
    W.nowa('Systemy', 'Wlot biodra')
    podklad(skos, 'wnetrze', .12, 14, 6, (-34, -11.0))
    podklad(burta, 'wnetrze', .62, 14, 2, (-34, -16.0))
    podklad(dol, 'wnetrze', .12, 14, 4, (-34, -19.0), (0, .7))
    for S, baza, v, x0 in ((biodro_g, skos, .42, -13.0), (biodro_g, skos, .70, -15.4), (biodro_p, burta, .10, -17.0), (biodro_p, burta, .90, -18.2)):
        x = np.linspace(-31, x0, 12)
        p, n, _, _ = baza.ramka(x, np.full(12, v))
        g = np.linalg.norm(S.f(x, np.full(12, v)) - p, axis=-1)
        listwa(p, .42, np.maximum(g - .5, .2), 'popiel', n, .08)
    for baza, v in ((skos, .30), (skos, .56), (skos, .86), (burta, .5), (dol, .10)):
        x = np.linspace(-31, -20, 10)
        p, n, _, _ = baza.ramka(x, np.full(10, v))
        listwa(p + n * (.7 if baza is burta else .2), 1.3, .3, 'blask', n, .04)


def zbuduj():
    def strona():
        pancerz()
        wlot()
    W.obie(strona)
