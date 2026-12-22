"""Dolny kadłub: pas burty z linią charakteru, podcięta dolna połać i spód V."""
import numpy as np

import linie as L
from plyty import ozdob_plyty, poszyj, rysuj
from powierzchnie import podklad
from powloki import GL_LINII, S_DOLNA, V_LINII, odsuniety, przy_torze, rant, szer
from warsztat import nowa, obie


def wanna():
    s = lambda c: (lambda v, c=c, k=46 * min(1, szer(L.S_WAN1, c) / 70): c + k * (1 - np.asarray(v, float)))
    ko = [-600, -430, -262, -96, 72, 240, 408, 566, 716]
    nowa('kadłub', 'Wanna burta')
    podklad(odsuniety(L.S_WAN1, lambda x: -1.6 - np.maximum(GL_LINII(x), 0)), 'szew', 0, 200, 8, (-770, 846), gr=3)
    a = poszyj(L.S_WAN1, [-770] + [s(c) for c in (-585, -372, -150, 72, 285, 480, 660)] + [846], (0, V_LINII), 230, 1.9, brzegi=(.3, .3, 0, 0), pod=None, rysy=.8)
    nowa('kadłub', 'Wanna dolna połać')
    e = poszyj(S_DOLNA, [-770] + [s(c) for c in (-486, -262, -40, 180, 392, 580)] + [846], (V_LINII, 1), 230, 1.9, 'kosc_c', brzegi=(.3, .3, 0, .3), pod=None, rysy=.8)
    rysuj('Linie burty dolnej')
    rant(L.S_WAN1, -742, 770, V_LINII, (90, 260), 3.8, 4.4)
    nowa('kadłub', 'Wanna spód')
    b = poszyj(L.S_WAN2, [-770] + ko + [846], {None: (0, .36, .70, 1), 0: (0, .5, 1), 8: (0, 1), 9: (0, 1)}, 120, 1.6, 'popiel', brzegi=(.3, .3, .3, .3), npod=(200, 10), rysy=.75)
    c = poszyj(L.S_WAN3, [-770] + ko + [846], {None: (0, .5, 1), 8: (0, 1), 9: (0, 1)}, 130, 1.6, 'popiel', brzegi=(.3, .3, .3, .4), npod=(200, 8), rysy=.6)
    rysuj('Linie dna', 'grafit_j')

    nowa('detal', 'Wanna osprzęt')
    stepka = lambda x, y, z: przy_torze(x, y) or abs(y) < 66 and -560 < x < 380
    rufa = lambda x, y, z: przy_torze(x, y) or x < -560
    ozdob_plyty(L.S_WAN1, a, 1, .85, 'kosc_j', -.35, ('panel', 'panel', 'wlaz', 'zaluzja', 'para'), duze=(46, 18))
    ozdob_plyty(S_DOLNA, e, 1, .85, 'kosc_c', -.35, ('panel', 'wlaz', 'zaluzja', 'zaluzja', 'lampki', 'para'), duze=(44, 18))
    ozdob_plyty(L.S_WAN2, b, 1, .62, 'popiel_c', 0, ('panel', 'wlaz', 'zaluzja', 'zaluzja', 'lampki', 'para', 'skrzynki', 'manewrowe'), 6, (40, 22), rufa)
    ozdob_plyty(L.S_WAN3, c, 1, .62, 'popiel_c', 0, ('panel', 'wlaz', 'zaluzja', 'lampki', 'para', 'skrzynki'), 6, (40, 22), lambda x, y, z: stepka(x, y, z) or rufa(x, y, z))


def zbuduj():
    obie(wanna)
