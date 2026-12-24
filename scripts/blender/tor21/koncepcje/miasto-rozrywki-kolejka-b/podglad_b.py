# PODGLĄD DOWOLNEGO KADRU BEZ BLENDERA: miasto z klocków, kolejka i park z trójkątów.   python podglad_b.py nazwa [nazwa …]   (nazwy z scena.KADRY)
import sys, time
import numpy as np
from PIL import Image
import szybki as SZ, rysunek as RY, miasto_numpy as M, mapy, uklad as U
import scena as S, bryly_kolejki as K, bryly_parku as BP, golfsztrom as F, park as PK
sys.stdout.reconfigure(encoding='utf-8')
def grunt():
    m = mapy.mapy(); x, g = np.arange(mapy.X0, mapy.X1, mapy.KR), np.arange(mapy.G0, mapy.G1, mapy.KR); X, G = np.meshgrid(x, g); L, H = m['L'], m['H']; C = np.zeros((*X.shape, 3), np.float32); d = np.clip(-L / 420, 0, 1)[..., None]; C[:] = (.07, .15, .04); C = np.where((L > 0)[..., None] & (L < m['S'])[..., None], np.array((.80, .69, .5)), C); C = np.where((L <= 0)[..., None], np.array((.10, .52, .52)) * (1 - d) + np.array((.01, .12, .25)) * d, C); z = U.zapad(X, G) > 0; C = np.where(z[..., None], np.where((H < -2000)[..., None], np.array((.01, .02, .03)), np.array((.28, .20, .13))), C); C = np.where(~m['ob'][..., None], np.array((.3, .26, .2)), C); H = np.where(m['ob'], H, np.where(G < 0, -400, 60)); return np.stack([X.ravel(), G.ravel(), H.ravel()], 1).astype(np.float32), C.reshape(-1, 3).astype(np.float32)
if __name__ == '__main__':
    P0, C0 = grunt(); kl = M.klocki(); c = (kl['c'][:, :3] / 255.) ** 2; e = kl['c'][:, 3] > 200; C1 = (c * np.where(e, 1.3, .8)[:, None]).astype(np.float32); KD = S.KADRY(); W, H = 960, 540; pam = {}
    st = [SZ.trojkaty(q()) for q in (K.struny, K.kolumny, K.maszty, *K.DODATKI, BP.siatka_wysp, SZ.pawilony, SZ.drzewa, S.zaulek)]
    for n in sys.argv[1:]:
        t0 = time.time(); f, t, tp = KD[n]; k = f(); o = RY.Oko(k, W, H); im = np.zeros((W * H, 3), np.float32); o.plamki(P0, 13.0, C0, im); o.plamki(kl['p'], 9.0, C1, im); o.blisko = k.get("blisko", 25); s, SS = K.skladow_w_ruchu(t, 1, 0); L = [*st, SZ.trojkaty(s), *([SZ.trojkaty(K.wnetrza_bliskie(float(SS[0]), 0, 1, S.MIEJSCE_KAMERY))] if n.startswith('fotel') else []), SZ.trojkaty(K.belka_golfsztromu(SS)), SZ.trojkaty(K.tor_w_tunelu(SS)), *[SZ.trojkaty(q) for _, q in BP.wszystko(tp, True)]]
        for T, C in L:
            P, nr, sz = RY.probki(np.asarray(T, float), o)
            if len(P): o.plamki(P, np.maximum(sz, .05), RY.cieniuj(np.asarray(T, float), np.asarray(C, float))[nr].astype(np.float32), im)
        niebo = o.zb > 1e8; c = RY.tonuj(im).reshape(H, W, 3); c[niebo.reshape(H, W)] = (.02, .025, .05); Image.fromarray((c * 255).astype(np.uint8)).save(M.ROB / f'pod_{n}.png'); print(n, round(time.time() - t0, 1), flush=True)
