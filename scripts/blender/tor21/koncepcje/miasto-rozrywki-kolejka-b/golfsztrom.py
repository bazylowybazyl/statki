# WIELKA KOLEJKA „GOLFSZTROM”: jedna linia przez całą Palma Nova, opowiedziana z fotela pasażera. Czysty numpy (kod gry przepisze to do modułu bez grafiki).
#   python golfsztrom.py            raport: sceny, prędkości, przeciążenia, przekroczenia
# Krzywa to tor głowy pasażera; szyny leżą 12 m niżej, grzbiet belki 27 m niżej (wymiary w WYM). Osie x, g, h jak w uklad.py.
import json
import math
import sys
from functools import lru_cache
from pathlib import Path
import numpy as np
TU = Path(__file__).resolve().parent; sys.dont_write_bytecode = True; sys.path[:0] = [str(TU), str(TU.parent / 'miasto-rozrywki')]
import uklad as U                                                            # noqa: E402
from tor import Tor, petla_z_morza, gladko, G                                        # noqa: E402

WYM = dict(szyna=-12.0, rozstaw=26.0, grzbiet=-27.0, grzbiet_szer=15.0, grzbiet_wys=17.0, skrajnia_bok=21.0, skrajnia_dol=-38.0, skrajnia_gora=16.0)
SKLAD = dict(wagonow=9, wagon=27.0, przerwa=3.0, szer=27.0, wys=20.0, miejsc=160); DL_SKLADU = SKLAD['wagonow'] * (SKLAD['wagon'] + SKLAD['przerwa']) - SKLAD['przerwa']
rad = math.radians


def lok(s, kurs, Q):
    """Punkty lokalne (wzdłuż kursu, w prawo, w górę) → plan (x, g, h)."""
    c, q = math.cos(rad(kurs)), math.sin(rad(kurs)); Q = np.atleast_2d(np.asarray(Q, float)); return np.stack([s[0] + Q[:, 0] * c - Q[:, 1] * q, s[1] + Q[:, 0] * q + Q[:, 1] * c, s[2] + Q[:, 2]], 1)


KOLO_P = (10320., 1395., 1115.)                      # tu tor przechodzi przez płaszczyznę Koła: szczyt paraboli nieważkości
V_KOLO, KURS_KOLO = 122.0, 7.6


def punkty():
    W = []
    def p(x, g, h, sig=60.0, zn=None): W.append((float(x), float(g), float(h), float(sig), zn))
    def os_(u, v, h, sig=60.0, zn=None): x, g = U.osiowo(u, v); p(x, g, h, sig, zn)
    # 0. Dworzec „Muszla” na wodzie między wyspą Manty a Redą
    d0, kd = (3860., 1960., 36.), 206.0
    for i, (s, zn) in enumerate(((0, 'peron0'), (150, None), (300, 'peron1'), (450, None), (600, 'odjazd'))): p(*lok(d0, kd, [(s, 0, 0)])[0], 5, zn)
    # 1. Wspinaczka i szpilka na 1,95 km
    p(*lok(d0, kd, [(760, 0, 120)])[0], 15, 'wsp'); p(2870, 1480, 760, 30); p(2600, 1330, 1420, 30); p(2375, 1140, 1830, 35, 'gora0'); p(2235, 845, 1945, 30, 'szczyt'); p(2440, 560, 1880, 40)
    # 2. Pierwszy spadek między terminalem a „Łodzikiem” i długi skok nad zaporą
    p(2810, 655, 1120, 60); p(3830, 990, 78, 8, 'dno1'); p(4500, 1010, 122, 30); p(5700, 985, 500, 40, 'garb'); p(6700, 985, 345, 60, 'zapora'); p(8060, 1095, -170, 50, 'siodlo')
    # 3. Skok przez Koło: od siodła do Kurtyny swobodny spadek
    for u in (-9, -5, 0, 5, 10, 14, 17.2): p(*lok(KOLO_P, KURS_KOLO, [(V_KOLO * u, 0, -.5 * 9.81 * u * u)])[0], 30, {-9: 'niewazkosc0', 0: 'kolo', 17.2: 'kurtyna'}.get(u))
    # 4. Za wodą: tunel, półświatek, wyrzut z morza wprost do pętli
    p(13350, 1830, -1200, 80); p(14150, 1960, -1440, 60, 'dno'); p(15050, 1900, -1180, 80)
    kp, s0 = -40.0, (16060., 1640., 0.); X, Z, f0, f1 = petla_z_morza(172., rad(58), 14., 1015., 118.); d = np.concatenate([[0], np.hypot(np.diff(X), np.diff(Z)).cumsum()]); p(*lok(s0, kp, [(-370, 0, -470)])[0], 40)
    for j, q in enumerate(np.linspace(0, d[-1], 17)): p(*lok(s0, kp, [(np.interp(q, d, X), 130 * gladko(.2, .95, q / d[-1]), np.interp(q, d, Z))])[0], 18, {0: 'krater', 8: 'petla', 16: 'petla1'}.get(j))
    # 5. Wyścig nad plażą i promenadą mariny
    p(17000, 930, 92, 18); p(17800, 640, 68, 20, 'plaza'); p(18485, 565, 88, 8, 'brama'); p(19000, 520, 76, 12); p(20000, 430, 262, 25, 'bukszpryt'); p(20950, 400, 70, 12, 'wyrz0'); p(21600, 385, 71, 5); p(22200, 365, 71, 5); p(22800, 325, 74, 5); p(23350, 250, 78, 12, 'wyrz1')
    # 6. Finał: przez szczelinę między liśćmi Wachlarza
    k = rad(-58.); wx, wg = U.WACHLARZ; szcz = (wx + 95 * math.cos(k), wg + 95 * math.sin(k), 1300.)
    for a, h, sg, zn in ((-330, -56, 20, None), (0, 0, 10, 'wachlarz'), (330, -56, 20, None)): p(*lok(szcz, 32., [(a, 0, h)])[0], sg, zn)
    p(26260, 1760, 420, 90)
    # 7. Złoty Brzeg: fale wzdłuż plaż, nawrót wokół atolu i powrót pod wzgórzami
    p(27150, 1860, 92, 25, 'brzeg0'); p(28620, 1430, 640, 60, 'fala'); p(30100, 1080, 92, 25, 'nawrot0'); p(31250, 1080, 420, 60); p(32000, 1560, 730, 60); p(32300, 2400, 860, 50, 'nawrot'); p(31950, 3260, 700, 60); p(31150, 3800, 370, 60); p(30050, 4330, 92, 25, 'nawrot1'); p(28750, 5010, 420, 60); p(27400, 4990, 92, 30); p(26000, 4740, 390, 60); p(24650, 4640, 92, 30); p(23350, 4560, 330, 60)
    # 8. Druga wspinaczka po dżungli i slalom w dół przez osiem basenów palmy
    p(21860, 4470, 150, 20, 'wsp2'); p(20750, 5700, 680, 50); p(19850, 7100, 1090, 40, 'gora2'); p(19250, 7560, 1140, 50, 'szczyt2'); p(18450, 7480, 1000, 60)
    os_(2150, 760, 870, 50, 'slalom0'); os_(1000, -540, 720, 70); os_(-350, 620, 545); os_(-1560, -640, 372); os_(-2680, 640, 236, 40, 'slalom1')
    # 9. Laguna: dwa skoki i lądowanie na wodzie
    p(11600, 4700, 70, 30); p(9800, 5000, 250, 60); p(8200, 4800, 70, 30); p(6700, 4850, 210, 60); p(5450, 4900, 76, 30); p(4620, 4420, 64, 40); p(4240, 3600, 38, 15, 'plusk'); p(4190, 3000, 32, 8); p(4130, 2450, 34, 10); p(4010, 2110, 36, 8)
    return W


# Napęd magnetyczny i hamulce: (od, do, prędkość docelowa, największe przyspieszenie [m/s²]). Poza nimi skład jedzie sam z siebie.
STREFY = [('plusk', 'peron0', 14, 7.0), ('peron0', 'odjazd', 14, 3.0), ('odjazd', 'gora0', 72, 9.0), ('gora0', 'szczyt', 66, 4.0), ('wyrz0', 'wyrz1', 200, 9.0), ('wsp2', 'gora2', 76, 7.0)]


@lru_cache(None)
def tor(n_iter=30): return Tor(punkty(), STREFY, DL_SKLADU, petle=(('krater', 'petla1'),), n_iter=n_iter)


def ramka(s):
    """Rama toru w metrach drogi s (liczba albo tablica): położenie, kierunek jazdy, w prawo, w górę."""
    T = tor(); a = np.asarray(s, float) / T.krok; i = np.floor(a).astype(int); f = (a - i)[..., None]; n = len(T.P); W = []
    for q in (T.P, T.T, T.R, T.U): v = q[i % n] * (1 - f) + q[(i + 1) % n] * f; W.append(v if q is T.P else v / np.linalg.norm(v, axis=-1, keepdims=True))
    return tuple(W)


def s_zn(z): T = tor(); return float(T.sw[T.zn[z]])


# ── Ruch: składy jadą jeden za drugim w równych odstępach czasu; na dworcu każdy stoi POSTOJ s przy jednym z czterech peronów ──
SKLADOW, POSTOJ = 24, 90.0
def czas_obiegu(): return tor().czas + POSTOJ
def polozenie(t, nr=0):
    """Droga s środka składu nr w chwili t [s] (okresowo). Postój liczy się na peronie 1."""
    T = tor(); ob = czas_obiegu(); u = (np.asarray(t, float) + nr * ob / SKLADOW) % ob; t0 = float(np.interp(s_zn('peron1'), T.s, T.t)); j = np.where(u < t0, u, np.where(u < t0 + POSTOJ, t0, u - POSTOJ)); return np.interp(j, np.append(T.t, T.czas), np.append(T.s, T.L))


if __name__ == '__main__':
    sys.stdout.reconfigure(encoding='utf-8'); T = tor(int(sys.argv[1]) if len(sys.argv) > 1 else 30); T.raport()
    np.savez(TU.parents[4] / '.tmp/miasto-rozrywki/atrakcje/kolejka-b/robocze/tor.npz', **{k: getattr(T, k) for k in ('P', 'v', 'U', 'T', 'R', 's', 't', 'pion', 'bok', 'wzdluz')})
