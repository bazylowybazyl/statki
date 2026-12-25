# Ujęcia lewej strony: `gra` — kamera gry za okrętem nad kanałem (x okrętu w układzie miejsca „port”: 0 = początek stacji, km −15,14), reszta — z pokładu.
import baza
from trasa import KADR_KANALU, kamera_gry, punkt, rama, z_punktu

MIEJSCE = 'port'
def _gra(x, **k): return dict(miejsce=MIEJSCE, **kamera_gry(MIEJSCE, x, ciasno=0.0, kadr=k.pop('kadr', KADR_KANALU), z=0.0, **k))
def kadr_gra(arg): return _gra(float(arg.get('x', 2400)))
def kadr_z(arg):
    """Dowolne ujęcie: oko=x,y,z cel=x,y,z fov= (z od płaszczyzny gry), okret=x albo brak."""
    o, c = ([float(v) for v in arg[k].split(',')] for k in ('oko', 'cel')); x = arg.get('okret', 'brak')
    return dict(miejsce=MIEJSCE, okret=None if x == 'brak' else rama(MIEJSCE, float(x), 0.0, 0.0), **z_punktu(punkt(*o), punkt(*c), float(arg.get('fov', 45))))
