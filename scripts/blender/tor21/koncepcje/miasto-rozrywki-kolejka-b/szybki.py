# Szybkie kadry: python szybki.py 1.5 7.5 …  (kilometr przelotu) → .tmp/…/kolejka-b/robocze/s_<km>.png
import sys, time
import numpy as np
import rysunek as RY
import miasto_numpy as M
M.atrapy()
import bryly_kolejki as K, golfsztrom as F, bryly_parku as BP, park as PK
import math
def pawilony():
    w = BP.pawilon(); b = K.Bryla()
    for x, g, k in BP.miejsca_pawilonow(): c, s = math.cos(k), math.sin(k); b.dodaj(w, [[c, -s, 0], [s, c, 0], [0, 0, 1]], (x, g, BP.H0))
    return b
def drzewa():
    b = K.Bryla(); x, g = BP.drzewa_preview(); [b.toczona([(5.5, 4, (.05, .11, .03, 0)), (6.5, 9, (.07, .15, .04, 0)), (.5, 15, None)], (a, c, 20), 5, wiek=False) for a, c in zip(x, g)]; return b
def trojkaty(b):
    Q = np.concatenate(b.q) if b.q else np.zeros((0, 4, 3)); c = np.concatenate(b.c) if b.c else np.zeros((0, 4)); T = np.concatenate([Q[:, [0, 1, 2]], Q[:, [0, 2, 3]]]); C = np.concatenate([c, c])
    if b.t: T = np.concatenate([T, np.concatenate(b.t)]); C = np.concatenate([C, np.concatenate(b.d)])
    return T, C
if __name__ == '__main__':
    sys.stdout.reconfigure(encoding='utf-8'); t0 = time.time(); kms = [float(q) for q in sys.argv[1:]] or [0., 1.5, 3., 7.5, 12., 16., 20.5, 27.]
    st = [trojkaty(q()) for q in (K.struny, K.kolumny, K.maszty, *K.DODATKI, BP.siatka_wysp, pawilony, drzewa)] + [trojkaty(q) for n, q in BP.wszystko()]; [print(n, q.ile) for n, q in BP.wszystko()]; print('bryły', round(time.time() - t0, 1), sum(len(q[0]) for q in st))
    for km in kms:
        t = km * 2.0; skl = F.polozenie(t, np.arange(F.SKLADOW)); b = K.belka_golfsztromu(skl); s, _ = K.skladow_w_ruchu(t); im = RY.naloz(RY.tlo(km), RY.kadr_gry(km * 1000), [trojkaty(b), *st, trojkaty(s)]); im.save(M.ROB / f's_{km}.png'); print(km, round(time.time() - t0, 1), 's', flush=True)
