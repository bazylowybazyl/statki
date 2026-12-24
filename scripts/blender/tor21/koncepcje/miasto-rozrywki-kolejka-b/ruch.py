# RUCH: składy na nieruchomym wycinku kadru gry, klatki co 0,35 s czasu przejazdu.   python ruch.py <km> x0,y0,x1,y1 [klatek] [t0]   → .tmp/…/kolejka-b/ruch_<km>_km.webp
import sys
import numpy as np
from PIL import Image
import szybki as S, rysunek as RY, bryly_kolejki as K, bryly_parku as BP, golfsztrom as F
km = float(sys.argv[1]); x0, y0, x1, y1 = (int(q) for q in sys.argv[2].split(',')); ile = int(sys.argv[3]) if len(sys.argv) > 3 else 24; t0 = float(sys.argv[4]) if len(sys.argv) > 4 else km * 2; k = RY.kadr_gry(km * 1000); tlo = RY.tlo(km); o = RY.Oko(k, 1920, 1080)
def w_kadrze(T): s = T[0].mean(1); x, y, z = o.rzut(s); m = (z > 10) & (x > x0 - 90) & (x < x1 + 90) & (y > y0 - 90) & (y < y1 + 90); return T[0][m], T[1][m]
st = [w_kadrze(S.trojkaty(q())) for q in (K.struny, K.kolumny, K.maszty, *K.DODATKI, BP.siatka_wysp, S.pawilony, S.drzewa)]; KL = []; jest = [x0, y0, x1, y1]
for i in range(ile):
    t = t0 + i * .35; s, SS = K.skladow_w_ruchu(t, 0); L = st + [w_kadrze(S.trojkaty(q)) for q in (K.belka_golfsztromu(SS), s)] + ([w_kadrze(S.trojkaty(q)) for n, q in BP.wszystko(t)] if km > 9 else []); KL.append(RY.naloz(tlo, k, L, ss=1).crop(jest)); print(i, end=' ', flush=True)
KL[0].save(RY.WY / f'ruch_{str(km).replace(".", "_")}_km.webp', save_all=True, append_images=KL[1:], duration=90, loop=0, quality=82, method=4)
