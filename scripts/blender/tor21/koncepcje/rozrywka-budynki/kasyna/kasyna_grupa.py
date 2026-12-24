# TRZY KASYNA RAZEM — kadr grupowy do oceny sylwetek z kanału (to nie jest budynek do eksportu).
#   … wspolne_studio.py -- budynek=kasyna_grupa kadr=6km pora=dzien,noc sasiedzi=brak
# Zwykłą zabudowę dookoła stawia sam (studio zna tylko jedno wolne miejsce), dlatego `sasiedzi=brak`.
import importlib
import sys
import numpy as np
from mathutils import Matrix
import elementy as E

OPIS = dict(nazwa='Kasyna miasta rozrywki (grupa)', zespol='kasyna', rola='dominanta', teren='taras', przod=330.0, promien=560.0, odmiany=1, budzet=180000)
MIEJSCA = (('wachlarz', 0.0, 0.0, 'taras', 560.0), ('wir', -1080.0, -178.0, 'taras', 520.0), ('lodzik', 960.0, 880.0, 'woda', 0.0))


def zbuduj(teren='taras', sasiedzi=True, **_):
    wyn = []
    for nazwa, x, y, ter, _ in MIEJSCA:
        ile = len(E.LAMPY); cz = importlib.import_module(nazwa).zbuduj(teren=ter)
        for o in cz: o.data.transform(Matrix.Translation((x, y, 0)))
        E.LAMPY[ile:] = [((p[0] + x, p[1] + y, p[2]), *reszta) for p, *reszta in E.LAMPY[ile:]]; wyn += cz
    S = sys.modules.get('__main__')
    if sasiedzi and hasattr(S, 'sasiedzi_proste') and S.ARG.get('pomiar') != '1':      # zabudowa tła z pominięciem miejsc kasyn
        t = S.Teren('taras', OPIS['przod']); S.sasiedzi_proste(t, 430.0, 3, np.array([(x, y, r) for _, x, y, _, r in MIEJSCA if r]))
    return wyn
