# WŁASNE UJĘCIA TRASY (render.py: `widok=<nazwa>` woła `kadr_<nazwa>(arg)`): rozjazd, wiraż i przekrój pasów. Ujęcia „gry” mają ten sam
# wzór ramienia kamery co `trasa.kamera_gry`, tylko w ramie drogi obwodu, więc na łuku kamera kładzie się razem z okrętem.
import math
import numpy as np
import trasa

MIEJSCE = 'czolo_b'


def _droga():
    import wiraz; return wiraz.Droga(MIEJSCE)


def _gra(m, sr, strop=650.0, kadr=None):
    """Oko gry za okrętem w ramie `m`; `sr` — rama w połowie drogi między okiem a okrętem."""
    k = trasa.ramie_kamery(1.0, strop, kadr); a = math.radians(k['kat']); f, u = sr[:3, 0], sr[:3, 2]; przod = f * math.sin(a) - u * math.cos(a); cel = m[:3, 3] + m[:3, 2] * k['nad']
    return dict(miejsce=MIEJSCE, oko=cel - przod * k['d'], cel=cel, przod=przod, gora=u, fov=trasa.FOV_GRY, okret=m)


def x_rozjazdu():
    import obwod; return (obwod.PRZESLO_ROZJAZDU * trasa.KROK) - trasa.MIEJSCA[MIEJSCE] * 1000


def kadr_rozjazd(arg):
    """Kadr gry przed zwrotnicą; `u` — droga okrętu względem rozjazdu [km]."""
    return dict(miejsce=MIEJSCE, **trasa.kamera_gry(MIEJSCE, x_rozjazdu() + float(arg.get('u', -9)) * 1000))


def kadr_wiraz(arg):
    """Kadr gry na obwodzie, `u` km od rozjazdu."""
    d = _droga(); u = float(arg.get('u', 150)) * 1000; r = trasa.ramie_kamery(1.0, 650.0)['d']; return _gra(d.macierz(u), d.macierz(max(0, u - r / 2)))


def kadr_przekroj(arg):
    """Układ pasów od tyłu i z góry: podpisy dokłada `plansza`."""
    x = x_rozjazdu() - 30000; p = lambda a, y, z: trasa.punkt(x + a, y, z + trasa.Z_TUNELU)
    return dict(miejsce=MIEJSCE, **trasa.z_punktu(p(-5200, -1650, 2500), p(3200, -1650, -900), 50, okret=trasa.rama(MIEJSCE, x + 600)))


def kadr_obwod(arg):
    """Cały obwód z góry i z boku: rzut do sprawdzenia kształtu."""
    d = _droga(); return dict(miejsce=MIEJSCE, **trasa.z_punktu(d.macierz(20000)[:3, 3] + np.array((-60000, 25000, 90000.0)), d.macierz(150000)[:3, 3], 50, okret=d.macierz(150000)))
