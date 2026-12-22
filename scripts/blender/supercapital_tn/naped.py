"""Silniki beczkowe Terra Novy: dwa wielkie w osi, dwa pod biodrami."""
import math

import numpy as np

import warsztat as W

SILNIKI = [((-676, 67, 0), 60, 190), ((-664, 173, -15), 45, 160)]     # (początek osi, promień, długość)


def beczka(o, r, L):
    x, y, z = o
    os = (-1, 0, 0)
    if W.POZIOM > 1:                                # z daleka: płaszcz, złota obręcz, wylot i tarcza żaru
        W.obrot(o, os, [(0, r * .86), (L * .34, r * 1.04), (L * .66, r * 1.02), (L * .9, r * .96)], 'silnik', 48, zamknij=False)
        W.obrot((x - L * .9, y, z), os, [(0, r * .96), (L * .1, r * .92), (L * .1, r * .78)], 'zloto', 48, zamknij=False)
        W.obrot((x - L, y, z), os, [(0, r * .78), (-L * .28, r * .62)], 'grafit_j', 48, zamknij=False)
        W.obrot((x - L * .72, y, z), os, [(0, 0), (0, r * .62)], 'zar', 48, zamknij=False)
        return
    W.obrot(o, os, [(0, r * .80), (8, r * .93), (L * .34, r), (L * .66, r * .985), (L * .90, r * .93), (L, r * .88)],
            'silnik', 48, zamknij=False)
    for k, (t, w, d) in enumerate([(.10, 9, 3.4), (.27, 7, 3.0), (.44, 7, 3.0), (.61, 7, 3.0), (.78, 7, 3.0), (.945, 12, 3.6)]):
        q = np.interp(t, [0, .34, .66, .9, 1], [.86, 1, .985, .93, .88]) * r
        W.obrot((x - L * t + w / 2, y, z), os, [(0, q - 1), (0, q + d - 1), (1, q + d), (w - 1, q + d), (w, q + d - 1), (w, q - 1)],
                'stal' if k < 5 else 'zloto', 48, zamknij=False)
    # wylot
    W.obrot((x - L, y, z), os, [(0, r * .88), (2.5, r * .86), (2.5, r * .77), (-L * .10, r * .70), (-L * .30, r * .60)], 'grafit_j', 48,
            zamknij=False)
    W.obrot((x - L * .72, y, z), os, [(0, 0), (0, r * .62)], 'zar', 48, zamknij=False)
    W.obrot((x - L * .73, y, z), os, [(0, r * .30), (r * .18, r * .26), (r * .5, 0)], 'grafit', 32, zamknij=False)
    W.obrot((x - L * .74, y, z), os, [(0, r * .45), (2, r * .46), (2, r * .50), (0, r * .51)], 'zar_j', 48, zamknij=False)
    for i in range(24):
        a = math.tau * i / 24
        c, s = math.cos(a), math.sin(a)
        W.belka((x - L * .72, y + c * r * .64, z + s * r * .64), (x - L * .985, y + c * r * .775, z + s * r * .775), 2.4, 3.6, 'stal',
                (0, c, s))
    for i in range(16):
        a = math.tau * (i + .5) / 16
        c, s = math.cos(a), math.sin(a)
        W.belka((x - L * .12, y + c * (r * .985), z + s * (r * .985)), (x - L * .93, y + c * r * .95, z + s * r * .95), 3.4, 2.6, 'stal',
                (0, c, s))


def zbuduj():
    def burta():
        for i, (o, r, L) in enumerate(SILNIKI):
            W.nowa('Napęd', f'Dysza główna {i + 1}', (o[0] - L, o[1], o[2]))
            beczka(o, r, L)
    W.obie(burta)
