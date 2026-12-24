# Szybkie kadry gry na palmę bez Blendera, dzień i noc, dziś i po zmianie (ok. pół minuty na układ).
#   python podglad_palmy.py [stary] [po_rampie 6_km_dalej …]
import sys, math, time
from pathlib import Path
import numpy as np
from PIL import Image
TU = Path(__file__).resolve().parent; sys.dont_write_bytecode = True; sys.path[:0] = [str(TU), str(TU.parent / 'miasto-rozrywki'), str(TU.parents[1] / 'wspolne')]
import uklad as U, trasa, przyroda as P
import plan2d
from plan2d import KAT, mix
STARY = 'stary' in sys.argv; W, HH = 1600, 900
K = None
if not STARY:
    import ksztalt as K; K.wstaw()
    for a in sys.argv:
        if a.startswith('spad='): K.SPAD = float(a[5:])
        if a.startswith('wyg='): K.WYGIECIE = float(a[4:])
def lornetka(x):
    """Oko kamery gry, ale samo pole wokół palmy (szerokość 24°)."""
    k = gra(x); c = P.na_scene(U.PALMA[0], U.PALMA[1], 230.0); d = c - k['oko']; k['przod'] = d / np.linalg.norm(d); k['fov'] = 15.0; return k


gra = lambda x: trasa.kamera_gry('centrum', x, ciasno=0.0, kadr=trasa.KADR_KANALU)
KADRY = {'l_1': lambda: lornetka(1500.), 'l_7': lambda: lornetka(7500.), 'l_12': lambda: lornetka(12000.), 'po_rampie': lambda: gra(1500.), '6_km_dalej': lambda: gra(7500.), '12_km': lambda: gra(12000.), 'z_gory': lambda: P.kadr((6700, -5300, 11200), (11900, 3000, 0), 50), 'laguna': lambda: P.kadr((7600, 4300, 1250), (15800, 4950, 230), 50),
         'z_boku': lambda: P.kadr((19300, -200, 1500), (15900, 5300, 200), 48), 'miedzy': lambda: P.kadr((12500, 3300, 420), (16200, 5200, 200), 55)}


def scena(x0, x1, g0, g1, kr, bez=None):
    x, g = np.arange(x0, x1, kr), np.arange(g0, g1, kr); X, G = np.meshgrid(x, g); L, H = U.lad(X, G), U.wysokosc(X, G); ob = U.obszar(X, G); s0 = trasa.KM_KORONY * 1000; pk = np.minimum(P.poklad(np.broadcast_to(P.zgiecie(s0 + x), X.shape), G), 8200); H = np.where(ob, np.maximum(H, pk), pk + 60)
    d = np.maximum(-L, 0); w = mix(np.full((*X.shape, 3), (.30, .74, .68)), (.05, .50, .55), np.clip(d / 60, 0, 1)); w = mix(w, (.02, .24, .38), np.clip((d - 60) / 220, 0, 1)); w = mix(w, (.01, .13, .27), np.clip((d - 280) / 500, 0, 1)); C = np.zeros((*X.shape, 3)); C[:] = (.09, .18, .06); E = np.zeros(C.shape); s = U.piasek(X, G); C[L < s] = (.86, .76, .56); wod = L <= 0; C[wod] = w[wod]; E[wod] = w[wod] * np.clip(1.1 - d[wod] / 420, .08, 1)[:, None]
    if K: plan2d.palma(K, X, G, C, E)
    else: C[U.palma_lad(X, G) > 0] = (.80, .77, .68); b = (U.w_palmie(X, G) > 0) & (L <= 0); C[b] = (.25, .80, .78); E[b] = (.25, .80, .78)
    z = U.zapad(X, G) > 0; C[z] = (.35, .22, .16); C[~ob] = (.25, .22, .2); C[(G < 0) & ~z] = (.6, .55, .45); H[(G < 0) & ~z] = -420; H[G < -620] = -2280; H[G < -3700] = -300
    dol = np.minimum.reduce([H, np.roll(H, 1, 0), np.roll(H, -1, 0), np.roll(H, 1, 1), np.roll(H, -1, 1)]); gx, gy = np.gradient(H, kr); S = np.clip(.95 + .25 * np.clip(gx, -2, 2) - .35 * np.clip(gy, -2, 2), .35, 1.35)[..., None]; q = np.ones(X.shape, bool)
    if bez: q = ~((X > bez[0]) & (X < bez[1]) & (G > bez[2]) & (G < bez[3]))
    p, c, e = [np.stack([X[q], G[q], H[q]], 1)], [(C * S)[q]], [E[q]]
    for j in range(1, 60):
        m = (H - dol > j * kr) & q
        if not m.any(): break
        z = H[m] - j * kr; o = (z % 26) / 26; jas = np.where(o > .55, 1.05, .42)[:, None]; mur = (C[m].min(1) > .2)[:, None] | (K is not None and False); p.append(np.stack([X[m], G[m], z], 1)); wall = np.where((C[m].max(1) > .22)[:, None] & (H[m] > 30)[:, None] & (U.w_palmie(X[m], G[m]) > 0)[:, None] & ~((C[m][:, 2:] > .9)), (.78, .75, .67), C[m]); c.append(wall * jas); e.append(np.where((o < .55)[:, None] & (wall.min(1) > .5)[:, None], (.55, .33, .12), 0) * 1.0)
    return np.concatenate(p), np.concatenate(c), np.concatenate(e), kr


def rysuj(k, sceny):
    f = np.array(k['przod']); r = np.cross(f, (0, 0, 1.)); r /= np.linalg.norm(r); up = np.cross(r, f); o = np.array(k['oko']); F = HH / 2 / math.tan(math.radians(k['fov'] / 2)); IX, Z_, CD, CN = [], [], [], []
    for p, c, e, kr in sceny:
        y = -2160 - p[:, 1] - p[:, 0] ** 2 / (2 * trasa.R_RINGU); d = np.stack([p[:, 0] - o[0], y - o[1], p[:, 2] - 419 - o[2]], 1); z = d @ f; m = z > 200; d, z, c1, e1 = d[m], z[m], c[m], e[m]; px, py = W / 2 + F * (d @ r) / z, HH / 2 - F * (d @ up) / z; m = (px > -9) & (px < W + 9) & (py > -9) & (py < HH + 9); px, py, z, c1, e1 = px[m], py[m], z[m], c1[m], e1[m]; n = np.clip(np.ceil(kr * 1.2 * F / z), 1, 12).astype(int)
        for s in np.unique(n):
            q = np.nonzero(n == s)[0]; a, b = np.floor(px[q] - s / 2 + .5).astype(int), np.floor(py[q] - s / 2 + .5).astype(int)
            for i in range(s):
                for j in range(s): A, B = a + i, b + j; w = (A >= 0) & (A < W) & (B >= 0) & (B < HH); IX.append((B[w] * W + A[w]).astype(np.int32)); Z_.append(z[q][w].astype(np.float32)); CD.append(c1[q][w].astype(np.float32)); CN.append((e1[q] + c1[q] * .07)[w].astype(np.float32))
    IX, Z_, CD, CN = map(np.concatenate, (IX, Z_, CD, CN)); ko = np.argsort(-Z_); im = np.zeros((2, W * HH, 3), np.float32); im[0][IX[ko]] = CD[ko]; im[1][IX[ko]] = CN[ko]; return [Image.fromarray((np.clip(q.reshape(HH, W, 3), 0, 1) ** .6 * 255).astype('u1')) for q in im]


if __name__ == '__main__':
    t = time.time(); PAL = (12300., 19900., 1700., 9000.); S = [scena(-4000, 40000, -4000, 12000, 36., PAL), scena(*PAL, 9.0)]; print('scena', round(time.time() - t, 1), 's'); lista = [a for a in sys.argv[1:] if a in KADRY] or list(KADRY)
    for n in lista:
        a, b = rysuj(KADRY[n](), S); p = '_stary-' if STARY else '_nowy-'; p += next((a[4:] + '-' for a in sys.argv if a.startswith('wer=')), ''); a.save(KAT / f'{p}{n}.png'); b.save(KAT / f'{p}{n}-noc.png'); print(n, round(time.time() - t, 1), 's', flush=True)
