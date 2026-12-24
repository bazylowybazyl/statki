# Kontrola nowej palmy bez Blendera: skrajnia kanału, redy, budowle, trasy, prześwity, płaskie lustra, liczby.   python kontrola.py
import sys, math
from pathlib import Path
import numpy as np
TU = Path(__file__).resolve().parent; sys.dont_write_bytecode = True; sys.path[:0] = [str(TU), str(TU.parent / 'miasto-rozrywki'), str(TU.parents[1] / 'wspolne')]; sys.stdout.reconfigure(encoding='utf-8')
import uklad as U
stare = {n: getattr(U, n) for n in ('lad', 'wysokosc', 'morze', 'w_palmie')}
import przyroda as P, trasa
KR = 20.0; x, g = np.arange(6000, 30500, KR), np.arange(-1000, 11300, KR); X, G = np.meshgrid(x, g); H0, L0, W0 = stare['wysokosc'](X, G), stare['lad'](X, G), stare['w_palmie'](X, G)
import ksztalt as K; K.wstaw()
H1, L1 = U.wysokosc(X, G), U.lad(X, G); p = U.palma_lad(X, G); u, v = U.w_osi(X, G); r = np.hypot(u, v); zm = np.abs(H1 - H0) > 2
print('zmieniony grunt: x', X[zm].min(), '…', X[zm].max(), ' g', G[zm].min(), '…', G[zm].max(), ' (pas gracza kończy się na g = −1060)'); print('palma: g', G[p > 0].min(), '…', G[p > 0].max(), ' wierzch', H1[p > 0].max(), ' średnica', 2 * (K.R_FALOCHRONU + K.SZER_FALOCHRONU))
s0 = trasa.KM_KORONY * 1000; pk = P.poklad(np.broadcast_to(P.zgiecie(s0 + x), X.shape), G); m = (K.w_palmie(X, G) > 0); print('pokład ringu pod zatoką palmy: najwyżej', round(float(pk[m].max()), 1), 'm (lustro 14)')
for (a, b), c, d in U.REDY: e = ((X - a) / c) ** 2 + ((G - b) / d) ** 2 < 1; print('reda', (a, b), 'ląd nowy', int((L1[e] > 0).sum()), 'zmiana', int(zm[e].sum()), 'komórek')
for n, a, b, *_ in U.JEDYNE:
    if n == 'zagiel': continue
    e = np.hypot(X - a, G - b) < 330; print(f'{n:9} zmieniony grunt w promieniu 330 m: {int(zm[e].sum())}', end=';  ')
print('\nZapadlisko i zapora:', int((zm & (U.zapad(X, G) > -U.ZAPORA)).sum()), 'zmienionych komórek')
def h(a, b): return float(U.wysokosc(np.array([a]), np.array([b]))[0])
T = dict(prom_na_szczyt=((*U.PRZYSTAN, 170), (*U.osiowo(2300, 0), 900), 260), perla_pien=((*U.PERLA, 160), (*U.osiowo(-2700, 0), 180), 420), jacht_wsch=((21800, 2600, 300), (19900, 3000, 250), 0), jacht_falochron=((19900, 3000, 250), (16900, 2100, 250), 0), jacht_wir=((16900, 2100, 250), (14600, 2500, 250), 0), jacht_pien=((14600, 2500, 250), (13300, 3300, 250), 0))
for n, (a, b, luk) in T.items(): t = np.linspace(0, 1, 200); a, b = np.array(a, float), np.array(b, float); q = a + (b - a) * t[:, None]; q[:, 2] += 4 * t * (1 - t) * luk; print(f'{n}: najmniejszy zapas nad gruntem {float((q[:, 2] - U.wysokosc(q[:, 0], q[:, 1])).min()):.0f} m')
uu, vv = np.meshgrid(np.arange(-2350, 3150, 12.0), np.arange(-2900, 2900, 12.0)); o = K.opisz(uu, vv); wod = (o['brzeg'] <= 0) & (np.hypot(uu, vv) < 2850); print('lustra zatok [km²] poziom 0…8:', [round(float((wod & (o['woda'] == k)).sum() * 144e-6), 2) for k in range(9)]); print('liście z plażą', round(float(((o['brzeg'] > 0) & (uu > -2300)).sum() * 144e-6), 2), 'km²; baseny liści', round(float((K.nerw(o) > 0).sum() * 144e-6), 2), 'km²')
print('długości liści', [round(K.dlugosc(i)) for i in range(8)], ' szerokość lądu przy pniu / najszersza / przy czubku', [(round(2 * (K.szer(i, 0) + K.PLAZA)), round(2 * float(K.szer(i, np.linspace(0, K.dlugosc(i), 50)).max() + K.PLAZA)), round(2 * float(K.szer(i, K.dlugosc(i) * .94) + K.PLAZA))) for i in range(8)])
for i in range(7): A, B = K.os_uv(i)[0], K.os_uv(i + 1)[0]; w = [round(float(np.hypot(*(A[int(43 * t)] - B[int(43 * t)])) - K.szer(i, t * K.dlugosc(i)) - K.szer(i + 1, t * K.dlugosc(i + 1)) - 2 * K.PLAZA)) for t in (.15, .4, .7, .95)]; print(f'woda między liśćmi {i} i {i + 1}: {w} m')
print('koniec tarasów, udział długości', [round(float(K.progi(i + 1)[0]), 2) for i in range(8)], ' suma progów', 2 * sum(range(1, 9)))
