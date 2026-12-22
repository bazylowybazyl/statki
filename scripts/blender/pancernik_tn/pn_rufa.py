"""Rufa: trzy wielkie beczki silników pod biodrami."""
import warsztat as W
from naped import beczka
from pn_linie import SILNIKI


def silnik(i, o, r, L):
    W.nowa('Napęd', f'Dysza główna {i + 1}', (o[0] - L, o[1], o[2]))
    beczka(o, r, L)
    W.nowa('Systemy', f'Kołnierz dyszy {i + 1}')
    x, y, z = o
    W.obrot((x - 34, y, z), (-1, 0, 0), [(0, r * 1.08), (6, r * 1.12), (9, r * 1.09), (9, r * .98)], 'popiel_c', 40, zamknij=False)


def zbuduj():
    with W.srodek():
        silnik(0, *SILNIKI[0])
    W.obie(lambda: silnik(1, *SILNIKI[1]))
