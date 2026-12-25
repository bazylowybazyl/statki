"""Rufa: dziesięć silników burtowych i dwa osiowe, między nimi pancerne ostrza, które domykają linie kadłubów."""
import numpy as np
from mathutils import Matrix

import warsztat as W
from au_linie import OSIOWE, SILNIKI, biodro
from au_ostrza import kurs, obrzeze, zbuduj_ostrze
from naped import beczka
from osadzenie import osadz
from powierzchnie import Ostrze


def silnik(o, r, L):
    """Beczka z Aquili w odpowiedniej skali."""
    with W.uklad(Matrix.Translation(o) @ Matrix.Scale(r / 60, 4)):
        beczka((0, 0, 0), 60, L * 60 / r)


def pokrywy():
    w = []
    for i, v in enumerate((.10, .33, .57, .82)):
        s = i / 3
        o = biodro.p(np.array(.76), np.array(v))
        par = dict(o=(o[0], o[1]), kurs=[(0, kurs(biodro, v, .85) % 360), (.45, 180 - 1.5 * s), (1, 178 - 8 * s if i < 3 else 160)], L=(840, 760, 680, 590)[i], szer=150 - 12 * i,
                   wys=(22, 13, 12), udzial=.5, czub=.42, ostrosc=1.6, nos=0, wejscie=.80 if i < 3 else .24)
        b, _ = osadz(biodro, par, 2 if i < 2 else 9 if i < 3 else 24, 1.03, lambda te, z: [(max(.72, te + .12), z - 9 + 6 * s), (1, z - 28 + 15 * s)], [(1, [6, 3, -4, -13][i])], 1.0)
        w.append(b)
    return w


def ogon():
    miedzy = Ostrze((-1640, 585), kurs=[(0, 180), (.5, 180), (1, 177)], L=860, szer=124, wys=(24, 15, 26), z=[(0, 84), (.4, 104), (.7, 88), (1, 44)],
                    prz=[(0, 0), (1, 0)], udzial=.5, czub=.42, ostrosc=1.6, nos=0)
    burtowe = Ostrze((-1660, 842), kurs=[(0, 179), (.35, 176), (1, 167)], L=800, szer=146, wys=(24, 19, 24), z=[(0, -100), (.35, -98), (.7, -92), (1, -56)],
                     prz=[(0, -14), (.5, -12), (1, -6)], udzial=.5, czub=.42, ostrosc=1.6, nos=0, wejscie=.24)
    return [('między silnikami', miedzy), ('burtowe', burtowe)]


def zbuduj():
    C, O = pokrywy(), ogon()

    def burta():
        for i, (o, r, L) in enumerate(SILNIKI):
            W.nowa('Napęd', f'Dysza główna {i + 1}', (o[0] - L, o[1], o[2]))
            silnik(o, r, L)
        for i, b in enumerate(C):
            zbuduj_ostrze(b, i, 'Pióro ogona', .92, 'kosc', (.3, .5), okucie=False)
            obrzeze(b, i, 'Pióro ogona', .45, .88, .5)
        for i, (n, b) in enumerate(O):
            zbuduj_ostrze(b, i, 'Ogon ' + n, .93, 'kosc', (.3, .5), okucie=False)
            obrzeze(b, i, 'Ogon ' + n, .40, .90)
    W.obie(burta)
    with W.srodek():
        for i, (o, r, L) in enumerate(OSIOWE):
            W.nowa('Napęd', f'Dysza osiowa {i + 1}', (o[0] - L, o[1], o[2]))
            silnik(o, r, L)
        b = Ostrze((-1640, 0), kurs=[(0, 180), (1, 180)], L=840, szer=170, wys=(24, 15, 26), z=[(0, 196), (.35, 262), (.7, 252), (1, 206)],
                   prz=[(0, 0), (1, 0)], udzial=.5, czub=.42, ostrosc=1.6, nos=0)
        zbuduj_ostrze(b, 0, 'Ogon na osi', .93, 'kosc', (.3, .5), okucie=False)
        obrzeze(b, 0, 'Ogon na osi', .42, .90)
