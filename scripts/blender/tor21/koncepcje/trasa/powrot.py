# PASY OD PLANETY: mały pas z naprzeciwka obok dzisiejszego (Y −2200), wielki pas z naprzeciwka (−3550, ten sam przekrój co pas
# główny) i mały pas dolny z lotem (−5150, 1450 m niżej). Szyny mają tę samą siatkę co reszta trasy, tylko przesuniętą. Niesie je
# „wachlarz”: wręgi podwieszone pod szynami, które zaczynają się w brzuchu pasa głównego, przechodzą dołem pod wszystkimi pasami i
# kończą się czubkiem za wielką szyną. Nic nie wystaje ponad szyny, więc planeta zostaje odkryta. Na czubkach biegnie druga cięciwa.
import math
import numpy as np
import warsztat as w
import siatki as R
import szyny
import obwod
from siatki import K, V3
from barwy import *

Y_DUZY, Y_MALY, Y_DOLNY, Z_DOLNY = obwod.Y_POWROTU, obwod.Y_MALY, obwod.Y_DOLNY, obwod.Z_DOLNY
L, X0, X1 = szyny.L, szyny.X0, szyny.X1


class przesun:
    """Wszystko, co wpadnie do buforów w środku `with`, staje `dy`, `dz` dalej."""
    def __init__(s, dy, dz=0.0): s.d = V3(0, dy, dz)
    def __enter__(s): R.z_warsztatu(); s.n = len(R.B.v)
    def __exit__(s, *_):
        R.z_warsztatu()
        for q in R.B.v[s.n:]: q += s.d


def _mala(y, cewek, z=0.0):
    """Lekka klinga małego pasa (przekrój pasa wewnętrznego) na osi `y`."""
    with przesun(y - szyny.Y_WEWN, z): szyny._wyciag(szyny.profil_wewn()); szyny.cewki('W', cewek, szyny.GLOWA['W'])


def szyny_powrotu(cewek=szyny.CEWKI_ODKRYTE):
    """Przęsło szyn od planety: wielka klinga i dwie małe."""
    with przesun(Y_DUZY): szyny._glowna(cewek); szyny.okna_brzucha(); szyny.wozek(120, 420, -502, 30)
    _mala(Y_MALY, cewek); _mala(Y_DOLNY, cewek, Z_DOLNY)
    return R.czesc('Trasa · szyny powrotu', 'przeslo', szyny=True)


# ── Wachlarz „Struny”: wręga podwieszona pod szynami ──
WY_YZ = ((-60, -760), (-620, -960), (-1400, -1090), (-2200, -1140), (-2950, -1110), (-3600, -1000), (-4200, -800), (-4700, -520), (-5060, -180), (-5260, 230))
WY_X = (150, 120, 60, -10, -70, -130, -200, -290, -390, -500)
WY_CI = (760, 500, 380, 340, 330, 300, 250, 190, 120, 20)
WY_GR = (120, 104, 96, 96, 100, 92, 74, 54, 34, 6)


def wrega_geom(n):
    C = np.stack([np.array(WY_X, float), *np.array(WY_YZ, float).T], 1); t = np.linspace(0, 1, n + 1); s = np.linspace(0, 1, len(WY_CI))
    return R.krzywa(C, n), R.wart(s, WY_CI, t), R.wart(s, WY_GR, t)


CZUBEK = wrega_geom(400)[0][-1]


def stopa(y, z, C, wys=26, szer=120):
    """Słup od wręgi do brzucha klingi: krótkie ostrze na sztorc, wchodzi 10 m w poszycie."""
    i = int(np.argmin(np.abs(C[:, 1] - y))); a = V3(C[i][0], y, C[i][2] + 20); b = V3(C[i][0] - 10, y, z + 10); t = np.linspace(0, 1, 9)[:, None]; P = a + (b - a) * t
    ci = R.wart((0, .5, 1), (szer * 1.5, szer * .72, szer * 1.25), t[:, 0]); gr = R.wart((0, .5, 1), (wys * 1.6, wys, wys * 1.5), t[:, 0]); U = np.tile(V3(1, 0, 0), (9, 1)); N = np.tile(V3(0, 1, 0), (9, 1))
    R.loft(P, U, N, lambda k: np.array(((-.5, 0), (-.2, .5), (.2, .5), (.5, 0), (.2, -.5), (-.2, -.5))) * (ci[k], gr[k]), RAMIE, 30)


def wachlarz(n=44):
    import o_struna as S
    C, ci, gr = wrega_geom(n); T, U, N = R.osie(C)
    if N[n // 2][2] < 0: N = -N
    def barwa(i, j):
        t = i / n
        if j in (0, 8): return K(MOS, .9) if t > .1 else K(GLEBIA)
        if j == 4: return K(NITKA) if t > .12 else K(CIEMNY)
        if j in (3, 5): return K(GRA)
        if j in (1, 2, 6, 7): return K(PORC, .92) if t > .55 else K(RAMIE, 1.15)
        return K(GLEBIA, 1.3)
    R.loft(C, U, N, lambda i: np.stack([S.OSTRZE_U * ci[i], S.OSTRZE_V * gr[i]], 1), barwa, kat=16)
    for y, pas, dy in ((Y_DUZY + 180, 'glowna', Y_DUZY), (Y_DUZY - 60, 'glowna', Y_DUZY), (Y_MALY - 6, 'wewnetrzna', Y_MALY - szyny.Y_WEWN), (szyny.Y_WEWN - 6, 'wewnetrzna', 0)):
        z, _ = szyny.brzeg(pas, y - dy); stopa(y, z, C, *((34, 170) if pas == 'glowna' else (20, 90)))
    # wieszak dolnego pasa: dwa cienkie ramiona od łuku w dół, spięte pod szyną
    i = int(np.argmin(np.abs(C[:, 1] + 4300))); g = C[i] - V3(0, 0, 60)
    for x in (-90, 90): R.rura(R.krzywa([g + V3(x * .3, 0, 0), V3(C[i][0] + x, -4700, -1240), V3(C[i][0] + x * 1.6, -5010, -1640), V3(C[i][0] + x * 1.6, Y_DOLNY - 10, Z_DOLNY - 352)], 14), R.wart((0, .5, 1), (30, 17, 24), np.linspace(0, 1, 15)), RAMIE, 8)
    # cięciwa po czubkach: lina nośna i nitka światła, zwis między wręgami
    X = np.unique(np.concatenate([np.linspace(-946, CZUBEK[0], 9), np.linspace(CZUBEK[0], 946, 15)])); u = ((X - CZUBEK[0]) / L) % 1; z = CZUBEK[2] - 12 - 200 * u * (1 - u)
    for dy, dz, r, m in ((-5, 0, 4.4, GRA), (5, 0, 4.4, GRA), (0, 4, 3.2, NITKA)):
        a = 2 * math.pi * (np.arange(6) + .5) / 6; R.siec(np.array([[(x, CZUBEK[1] + dy + r * math.cos(q), h + dz + r * math.sin(q)) for q in a] for x, h in zip(X, z)]), K(m), zv=True, kat=70, odwroc=True)
    R.toczenie(CZUBEK + V3(-80, 0, -12), (1, 0, 0), [(0, 0, PORC), (0, 7, PORC), (60, 17, PORC), (74, 18, GRA), (76, 16, LAMPKA), (84, 16, GRA), (86, 18, PORC), (160, 7, PORC), (160, 0, PORC)], PORC, 12, 30)
    return R.czesc('Powrót · wachlarz Struny', 'przeslo')


# ── Umowa z eksportem (jak w modułach otoczeń) ──
def odmiana(n):
    """Klucz konstrukcji pasów od planety na przęśle `n` (160–857); None — same szyny."""
    return 'struna'


ODMIANY = {'struna': wachlarz}
