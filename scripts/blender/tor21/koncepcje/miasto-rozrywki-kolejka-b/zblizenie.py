# Zbliżenie bez Blendera na jednolitym tle: python zblizenie.py nazwa x,g,h x,g,h fov [park|kolejka|wszystko] [t]
import sys
import numpy as np
from PIL import Image
import szybki as S, rysunek as RY, przyroda as P, bryly_parku as BP, bryly_kolejki as K, golfsztrom as F, miasto_numpy as M
v = lambda s: tuple(float(q) for q in s.split(',')); n, a, b, f = sys.argv[1:5]; co = sys.argv[5] if len(sys.argv) > 5 else 'park'; t = float(sys.argv[6]) if len(sys.argv) > 6 else 12.0; L = []
if co != 'kolejka': L += [S.trojkaty(q) for _, q in BP.wszystko(t, True)] + [S.trojkaty(q()) for q in (BP.siatka_wysp, S.pawilony, S.drzewa)]
if co != 'park': skl = F.polozenie(t, np.arange(F.SKLADOW)); s, _ = K.skladow_w_ruchu(t, True); L += [S.trojkaty(q) for q in (K.belka_golfsztromu(skl), K.struny(), K.kolumny(), K.maszty(), s, *[q() for q in getattr(K, 'DODATKI', [])])]
k = P.kadr(v(a), v(b), float(f)); im = np.zeros((1080, 1920, 3), np.uint8); o = RY.Oko(k); h = np.array(k['przod'])[2]; im[:] = (22, 96, 140); im[: int(np.clip(540 + o.F * np.tan(np.arcsin(h)), 0, 1080))] = (14, 18, 30)
RY.naloz(Image.fromarray(im), k, L, okluzja=co == 'miasto').save(M.ROB / f'z_{n}.png')
