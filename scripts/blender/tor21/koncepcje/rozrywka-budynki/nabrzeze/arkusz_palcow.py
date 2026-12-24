# ARKUSZ ODMIAN PALCA MARINY: trzy odmiany obok siebie przy jednym nabrzeżu (obraz do oceny części powtarzalnej).
#   … wspolne_studio.py -- budynek=arkusz_palcow "moj=arkusz:-60,620,260:10,105,0:52" pora=dzien,noc
from mathutils import Matrix
import elementy as E
import nab
import palec_mariny

OPIS = dict(nazwa='Palec mariny · trzy odmiany', zespol='nabrzeze', rola='powtarzalny', teren='taras', przod=0.0, promien=60.0, budzet=12000)


def zbuduj(teren='taras'):
    wyn = []
    for x, odm in ((-270.0, 0), (0.0, 1), (190.0, 2)):
        nab.PRZES[:] = [x, 0.0]; o = palec_mariny.zbuduj(teren, odm)[0]; o.data.transform(Matrix.Translation((x, 0, 0))); wyn.append(o)
    nab.PRZES[:] = [0.0, 0.0]; nab.tlum(nab.prostokat(-420, 420, -40, -4), 220, .1, 401); E.palma_w_donicy([(x, -8, 0) for x in range(-400, 401, 40)], (8, 11), 402)
    return wyn + [E.czesc('Arkusz · nabrzeże')]
