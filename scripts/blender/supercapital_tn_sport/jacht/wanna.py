"""Dolny kadłub jachtu: poszycie jak na okręcie, ale podkład płyt nie wchodzi w pokład łodziowy ani w przystań."""
import numpy as np

import linie as L
from plyty import ozdob_plyty, poszyj, rysuj
from powloki import S_DOLNA, V_LINII, przy_torze, rant, szer
from warsztat import nowa, obie
from wspolne import skorupa


def wanna():
    s = lambda c: (lambda v, c=c, k=46 * min(1, szer(L.S_WAN1, c) / 70): c + k * (1 - np.asarray(v, float)))
    ko = [-600, -430, -262, -96, 72, 240, 408, 566, 716]
    nowa('kadłub', 'Wanna burta')
    skorupa(L.S_WAN1, -770, 846, .012, V_LINII, 'szew', -1.4, 1.6, 200, 5)
    skorupa(S_DOLNA, -770, 846, V_LINII, 1, 'szew', -1.4, 2.2, 200, 5)
    a = poszyj(L.S_WAN1, [-770] + [s(c) for c in (-585, -372, -150, 72, 285, 480, 660)] + [846], (0, V_LINII), 230, 1.9, brzegi=(.3, .3, 0, 0), pod=None, rysy=.5)
    nowa('kadłub', 'Wanna dolna połać')
    e = poszyj(S_DOLNA, [-770] + [s(c) for c in (-486, -262, -40, 180, 392, 580)] + [846], (V_LINII, 1), 230, 1.9, 'kosc_c', brzegi=(.3, .3, 0, .3), pod=None, rysy=.5)
    rysuj('Linie burty dolnej')
    rant(L.S_WAN1, -742, 770, V_LINII, (90, 260), 3.8, 4.4)
    nowa('kadłub', 'Wanna spód')
    b = poszyj(L.S_WAN2, [-770] + ko + [846], {None: (0, .36, .70, 1), 0: (0, .5, 1), 8: (0, 1), 9: (0, 1)}, 150, 1.6, 'popiel', brzegi=(.3, .3, .3, .3), npod=(200, 10), rysy=.5)
    c = poszyj(L.S_WAN3, [-770] + ko + [846], {None: (0, .5, 1), 8: (0, 1), 9: (0, 1)}, 160, 1.6, 'popiel', brzegi=(.3, .3, .3, .4), npod=(200, 8), rysy=.4)
    rysuj('Linie dna', 'grafit_j')
    nowa('detal', 'Wanna osprzęt')
    stepka = lambda x, y, z: przy_torze(x, y) or abs(y) < 66 and -560 < x < 380
    rufa = lambda x, y, z: przy_torze(x, y) or x < -560
    ozdob_plyty(L.S_WAN1, a, 1, .45, 'kosc_j', -.35, ('wlaz', 'para', 'lampki'), duze=(46, 18))
    ozdob_plyty(S_DOLNA, e, 1, .60, 'kosc_c', -.35, ('panel', 'wlaz', 'zaluzja', 'lampki', 'para'), duze=(44, 18))
    ozdob_plyty(L.S_WAN2, b, 1, .50, 'popiel_c', 0, ('panel', 'wlaz', 'zaluzja', 'lampki', 'para', 'manewrowe'), 6, (40, 22), rufa)
    ozdob_plyty(L.S_WAN3, c, 1, .50, 'popiel_c', 0, ('panel', 'wlaz', 'zaluzja', 'lampki', 'para'), 6, (40, 22), lambda x, y, z: stepka(x, y, z) or rufa(x, y, z))


def zbuduj():
    obie(wanna)
