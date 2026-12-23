# WIRAŻ · bryły: przęsła szyny obwodu (łuk nad planetą i zjazd do miasta A). Część jest prosta jak każde przęsło (X od −946 do 946, zero na osi
# lotu), a wzdłuż drogi gnie ją `wiraz.py` w Blenderze i shader w grze.
#
# Konstrukcja „Struny” dla łuku: siła odśrodkowa pcha w podłogę szyny, więc ciężar niesie kil pod nią, a z niego po obu stronach
# wyrastają żebra. Nad okrętem jest pusto: tam przez cały łuk wisi planeta.
import math
import numpy as np
import warsztat as w
import siatki as R
import szyny
from siatki import K, V3
from barwy import *

L = szyny.L


# ── Części ──
def szyna():
    szyny._glowna(szyny.CEWKI_ODKRYTE); szyny.okna_brzucha(); szyny.wozek(-512, 420, -502, 30); return R.czesc('Wiraż · szyna', 'przeslo', szyny=True)


ZE_YZ = ((120, -800), (620, -1010), (1120, -900), (1520, -610), (1790, -200), (1930, 260), (1960, 700), (1900, 1080))
ZE_X = (-160, -130, -70, 0, 90, 200, 320, 440)
ZE_CI = (880, 560, 430, 390, 350, 280, 180, 24)
ZE_GR = (120, 100, 92, 92, 82, 62, 38, 6)


def zebro_geom(n):
    C = np.stack([np.array(ZE_X, float), *np.array(ZE_YZ, float).T], 1); t = np.linspace(0, 1, n + 1); s = np.linspace(0, 1, len(ZE_CI)); return R.krzywa(C, n), R.wart(s, ZE_CI, t), R.wart(s, ZE_GR, t)


def zebra(n=34):
    """Para żeber i kil: przęsło konstrukcji łuku. Po czubkach i pod kilem biegną ciągłe linie światła."""
    import o_struna as S
    C0, ci, gr = zebro_geom(n)
    for zn in (1, -1):
        C = C0 * (1, zn, 1); T, U, N = R.osie(C)
        if N[n // 2] @ V3(0, -zn, .4) < 0: N = -N
        def barwa(i, j, zn=zn):
            t = i / n
            if j in (0, 8): return K(MOS, .9) if t > .12 else K(GLEBIA)
            if j == 4: return K(NITKA) if t > .10 else K(CIEMNY)
            if j in (3, 5): return K(GRA)
            if j in (1, 2, 6, 7): return K(PORC, 1.0) if t > .28 else K(RAMIE, 1.1)
            if j == 11 and .25 < t < .8: return K(w.glazing)
            return K(KOSC, .8) if t > .28 else K(GLEBIA, 1.3)
        R.loft(C, U, N, lambda i: np.stack([S.OSTRZE_U * ci[i], S.OSTRZE_V * gr[i]], 1), barwa, kat=16)
        cz = C[-1]
        for dz, r, m in ((0, 7.0, GRA), (6, 5.0, NITKA)):                  # listwa po czubkach
            a = 2 * math.pi * (np.arange(6) + .5) / 6; R.siec(np.array([[(x, cz[1] + r * math.cos(q), cz[2] - 14 + dz + r * math.sin(q)) for q in a] for x in np.linspace(-946, 946, 5)]), K(m), zv=True, kat=70, odwroc=True)
        for k in range(9):                                                   # odciągi od żebra do krawędzi szyny
            q = k / 8; i = int((.46 + .5 * q) * n); d = V3(-240 - 560 * q, zn * (470 if zn > 0 else 430), -590); R.rura([d, C[i] - U[i] * ci[i] * .47], 3.6, SAT, 5, (False, False))
    P = np.array(((-150, -1080), (-60, -1250), (60, -1250), (150, -1080), (70, -930), (-70, -930)), float); R.wyciag(P, [GLEBIA, K(NITKA), GLEBIA, TYT, GRA, TYT], -946, 946)       # kil: ciągła belka pod szyną
    for x in (-700, -230, 240, 710): R.pudlo(x, 0, -940, 90, 120, 260, GLEBIA, 10)
    return R.czesc('Wiraż · żebra', 'przeslo')


# ── Umowa z eksportem ──
def odmiana(i, ile):
    """Klucz konstrukcji `i`-tego z `ile` przęseł łuku (szyna stoi na każdym). None — sama szyna: iglica zwrotnicy i zejście się z pasem powrotnym."""
    return None if i < 22 or i >= ile - 43 else 'zebra'


ODMIANY = {'zebra': zebra}
