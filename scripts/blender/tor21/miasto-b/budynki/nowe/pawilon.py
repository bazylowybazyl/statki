# PAWILON-MUSZLA parku „Wielka Rafa” (26 sztuk, do 1,5 tys. trójkątów): siedem żeber dachu nad okrągłym barem, stoły pod parasolami.
import math
import numpy as np
import elementy as E
from elementy import N, R, K

OPIS = dict(nazwa='Pawilon parku', zespol='nabrzeze', rola='powtarzalny', teren='taras', przod=60.0, promien=40.0, odmiany=1, budzet=1500)


def zbuduj(teren='taras', odmiana=0):
    pi = math.pi; n = 15; m = 5; f = np.linspace(-.12 * pi, 1.12 * pi, n); zeb = 1 + .085 * (np.arange(n) % 2); r = np.linspace(.06, 1, m); S = np.stack([np.stack([22 * q * np.cos(f) * zeb, 25 * q * np.sin(f) * zeb - 7, 5.4 + 12.2 * (1 - q ** 2.1) + 1.9 * (np.arange(n) % 2) * q], 1) for q in r], 1)      # muszla: fałda co drugi punkt
    E.plat(S, E.MUSZLA, (0, 0, 1), 12); D = S - (0, 0, .9); E.plat(D, E.SALA2, (0, 0, -1), 12); E.plat(np.stack([S[:, -1], D[:, -1]], 1), E.CIEPLA, ('od', (0, -7, 6)), 20)
    for i in range(1, n, 2): R.rura([(*(S[i, -1, :2] * (.97, .95) + (0, -.3)), .3), S[i, -1] - (0, 0, .5)], .42, E.ZLOTO, 4, (False, False)); R.rura(S[i] + (0, 0, .15), .30, E.ZLOTO, 3, (False, False))
    for e in (0, -1): E.plat(np.stack([S[e], S[e] - (0, 0, .9)], 1), E.CIEPLA, (0, -1, 0), 20)
    N.obrotowa(0, 0, [(-1, 25, E.KAMIEN), (.1, 25, E.CICHA), (.4, 25, E.BIEL), (.55, 25, E.POSADZKA), (.55, 0, None)], 24); N.obrotowa(0, -3, [(.55, 9.0, E.DREWNO), (1.8, 9.0, E.BIEL), (1.8, 7.6, E.SALA), (5.0, 5.0, E.ZLOTO), (5.6, 5.6, E.SALA), (9.0, 3.0, None)], 16)
    a = np.arange(8) * pi / 4 + .39; E.parasole(np.column_stack([20.5 * np.cos(a), 19.5 * np.sin(a) + 1, np.full(8, .5)]), 2.4, 2.7, (0, 1, 2, 3), 4); a = np.arange(16) * pi / 8; N.pudla([(20.5 * math.cos(b) - .5, 20.5 * math.cos(b) + .5, 19.5 * math.sin(b) + .5, 19.5 * math.sin(b) + 1.5, .5, 1.35) for b in a[1::2]], E.BIEL, 'd')
    g = E.los(77); p = g.uniform(0, 2 * pi, 26); q = g.uniform(10, 23, 26); E.ludzie(np.column_stack([q * np.cos(p), q * np.sin(p), np.full(26, .55)]), 8); E.palma_w_donicy([(-21, -9, .5), (21, -9, .5), (0, -23, .5)], (8, 11), 6, 1.3)
    return [E.czesc('Pawilon-muszla')]
