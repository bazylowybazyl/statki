# FALA ŚWIATŁA. Świecą NIERUCHOME cewki toru, a jasność każdej zależy tylko od odległości od najbliższej platformy (`jasnosc`).
# W grze to jeden wzór w shaderze szyn: jasność = maska cewki × jasnosc(x − x_platformy), a przy dużej prędkości maska uśredniona
# wzdłuż toru. Tutaj: siatka świateł położona na cewkach, stojąca w ich podziałce.
#   zwykły kadr   osobne głowy cewek, każda o jednej jasności,
#   ped=1         cewki uciekają pod platformą o 250 m, więc w tym czasie zlewają się w gładką smugę: te same światła
#                 rozciągnięte na całą podziałkę, przygaszone o przerwy. Smuga jedzie z platformą i zostaje ostra na brzegach.
import math
import numpy as np
import siatki as R
import szyny
from siatki import K
from barwy import FALA

MOC = {'atlas': dict(tyl=1500.0, przod=1900.0, pelna=.62), 'mala': dict(tyl=640.0, przod=820.0, pelna=.95)}
CIEN = 2.9                                           # do ilu zasięgów rysować: dalej światło ginie w kolorze cewek
KOLOR, BIEL = np.array(K(FALA)[:3]), np.array((.80, .93, 1.0))


def jasnosc(dx, polowa, rodzaj='atlas', przeciw=False):
    """Jasność cewki 0…1 w odległości `dx` od środka platformy (dodatnia = przed nią w kierunku lotu); `polowa` — pół długości
    platformy. Pełna pod nią, potem gładko gaśnie, przed nią dalej niż za nią (pole wyprzedza ciąg). `przeciw` — pas pod prąd:
    platforma mija kamerę z 58 km/s, więc światło rozciąga się o drogę z migawki."""
    q = MOC[rodzaj]; dx = np.asarray(dx, float); d = np.maximum(np.abs(dx) - polowa * .82, 0); z = np.where(dx > 0, q['przod'], q['tyl']) + (180.0 if przeciw else 0)
    u = d / z; ogon = np.clip((CIEN - u) / .9, 0, 1); return np.exp(-(u ** 1.25) * 1.15) * ogon * ogon * (3 - 2 * ogon)


def _barwa(f, mnoznik):
    """Barwa świecącej powierzchni: ciemna woda → cyjan → prawie biel pod samą platformą."""
    f = np.asarray(f, float)[..., None]; b = np.clip((f - .62) / .38, 0, 1) ** 1.4 * .45; return (KOLOR * (1 - b) + BIEL * b) * f * mnoznik


def zasieg(polowa, rodzaj):
    """(od, do) światła względem środka platformy."""
    q = MOC[rodzaj]; return -polowa * .82 - q['tyl'] * CIEN, polowa * .82 + q['przod'] * CIEN


def swiatlo(szczeliny, dlugosc, nazwa, rodzaj='atlas', cewek=szyny.CEWKI_ODKRYTE, ped=False, od=-1e9, do=1e9, przeciw=False):
    """Siatka świateł jednej platformy (układ przęsła: X od jej środka, Y od osi kanału, Z od osi pasów). `cewek` — ile par na
    przęśle ma ten tor; siatkę trzeba postawić na środku cewki: `siatka_x`. `od`, `do` — koniec toru względem platformy."""
    k = szyny.L / cewek; p = dlugosc / 2; a, b = zasieg(p, rodzaj); a, b = max(a, od), min(b, do); n = np.arange(math.ceil(a / k - .5), math.floor(b / k + .5) + 1)
    if len(n) < 2: return None
    x = n * k; f = jasnosc(x, p, rodzaj, przeciw); brz = jasnosc((n[:, None] + np.array((-.5, .5))) * k, p, rodzaj, przeciw)
    moc = MOC[rodzaj]['pelna']
    def pas(y0, z0, y1, z1, m0, m1, pol, przerwy):
        """Świecące prostokąty wzdłuż toru: na każdej cewce osobny (`pol` — pół jej długości) albo ciąg bez przerw."""
        if przerwy and not ped: X, F = np.stack([x - pol, x + pol], 1), np.stack([f, f], 1); m = 1.0
        else: X, F = (n[:, None] + np.array((-.5, .5))) * k, brz; m = 2 * pol / k if przerwy else 1.0
        o = np.arange(len(n)) * 4; v = np.empty((len(n), 4, 3)); v[:, :, 0] = X[:, (0, 1, 1, 0)]; v[:, :2, 1:] = (y0, z0); v[:, 2:, 1:] = (y1, z1)
        c = np.ones((len(n), 4, 4)); c[:, 0, :3] = _barwa(F[:, 0], m0 * m * moc); c[:, 1, :3] = _barwa(F[:, 1], m0 * m * moc); c[:, 2, :3] = _barwa(F[:, 1], m1 * m * moc); c[:, 3, :3] = _barwa(F[:, 0], m1 * m * moc)
        R.dodaj(v.reshape(-1, 3), np.stack([o, o + 1, o + 2, o + 3], 1), c)
    for s in szczeliny:
        y, z, sz = szyny.CEWKI[s]; h = szyny.GLOWA[s] + .9; g = sz * .155 * .7; dol = z + 1.9
        pas(y - sz * .10, dol, y + sz * .10, dol, 1.25, 1.25, 0, False)                                                   # szyna prądowa na dnie: ciągła
        pas(y - sz * .165, dol, y - sz * .10, dol, .25, .8, 0, False); pas(y + sz * .10, dol, y + sz * .165, dol, .8, .25, 0, False)
        for zn in (-1, 1):
            c = y + zn * sz * .325; pas(c - g, z + h, c + g, z + h, 1.15, 1.15, k * .37 * .8, True)                         # głowy uzwojeń
            sc = lambda u: c - zn * (sz * .155 * u + .3); pas(sc(.97), z + 2, sc(.73), z + h - 2, .5, .95, k * .37 * .85, True)           # ich ścianki od strony szyny: widać je z boku
            q = szyny.WARGI[s]; yw, zw = (q[0], q[1]) if zn < 0 else (q[2], q[3]); w_ = 2.2 if s in 'LP' else 3.0
            pas(yw - w_, zw + 1.1, yw + w_, zw + 1.1, .9, .9, 0, False); pas(yw - zn * w_, zw + 1.1, yw - zn * w_, zw - 5, .9, .5, 0, False)      # brzeg szczeliny: widać go także z daleka, pod małym kątem
    o = R.czesc(nazwa); return o


def siatka_x(baza, x, cewek):
    """Środek cewki najbliższej punktowi x (droga po łuku w miejscu)."""
    s0 = baza.MIEJSCA[baza.S.miejsce] * 1000; k = szyny.L / cewek; sr = (math.floor((s0 + x) / baza.KROK) + .5) * baza.KROK - s0
    return sr + (round((x - sr) / k - .5) + .5) * k
