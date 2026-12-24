# Szybki podgląd kompozycji bez Blendera: kadr gry z mapy wysokości (promienie po siatce). python podglad.py [x_okretu …]
import sys, math
from pathlib import Path
import numpy as np
from PIL import Image
sys.path[:0] = [str(Path(__file__).parent), str(Path(__file__).parents[2] / 'wspolne')]; sys.dont_write_bytecode = True
import uklad as U, trasa, przyroda as P
KAT = Path(__file__).resolve().parents[5] / '.tmp/miasto-rozrywki/polswiatek'
KR = 20.0; X0, G0, G1 = -4000.0, -4000.0, 12400.0
x = np.arange(X0, 60000, KR); g = np.arange(G0, G1, KR); X, G = np.meshgrid(x, g)
H = U.wysokosc(X, G); L = U.lad(X, G); s0 = trasa.KM_KORONY * 1000; f = P.zgiecie(s0 + x)
pk = np.minimum(P.poklad(np.broadcast_to(f, X.shape), G), 8200); H = np.maximum(H, pk)
z = U.zapad(X, G) > 0; H[(G < 0) & ~z] = -420; H[G < -620] = -2280; H[(G < -620 - 3080)] = -300
b = np.zeros(X.shape)                                                       # bryły zastępcze: hotele, przystań, Arka
def slup(p, r, h): m = np.hypot(X - p[0], G - p[1]) < r; H[m] = np.maximum(H[m], h); b[m] = 1
for a, c, h in U.KIELICHY: slup((a, c), 60, h); slup((a, c), 60, h)
for q in U.HOTELE_ZAGLE: slup(q[:2], 90, 750)
slup(U.PRZYSTAN, 420, 40); slup(U.osiowo(2900, 190), 110, 900); slup(U.osiowo(2900, -190), 110, 900)
C = np.zeros((*X.shape, 3)); C[:] = (.12, .2, .08); s = U.piasek(X, G); C[(L > 0) & (L < s)] = (.9, .8, .6); w = L <= 0; d = np.clip(-L / 260, 0, 1)[..., None]
C = np.where(w[..., None], (1 - d) * np.array([.2, .72, .70]) + d * np.array([.03, .25, .36]), C); C[z] = (.35, .22, .16); C[pk > 60] = (.35, .3, .26); C[(G < 0) & ~z] = (.6, .55, .45); C[G < -620] = (.15, .16, .2); C[G < -3700] = (.4, .33, .2); C[b > 0] = (.9, .7, .4)
gx, gy = np.gradient(H, KR); C = C * np.clip(.75 - .25 * gx - .35 * gy, .25, 1.4)[..., None]


def kadr(k, W=960, HH=540):
    f_, u = np.array(k['przod']), np.array([0, 0, 1.]); r = np.cross(f_, u); r /= np.linalg.norm(r); u = np.cross(r, f_); t = math.tan(math.radians(k['fov'] / 2))
    a, c = np.meshgrid((np.arange(W) + .5) / HH * 2 - W / HH, 1 - (np.arange(HH) + .5) / HH * 2); d = f_ + a[..., None] * r * t + c[..., None] * u * t; o = np.array(k['oko'])
    im = np.zeros((HH, W, 3)); zyje = np.ones((HH, W), bool); s = 600.0
    for n in range(520):
        p = o + d * s; xs, gs, hs = p[..., 0], -2160 - (p[..., 1] + p[..., 0] ** 2 / (2 * trasa.R_RINGU)), p[..., 2] + 419
        # Koło
        i, j = ((xs - X0) / KR).astype(int), ((gs - G0) / KR).astype(int); ok = zyje & (i >= 0) & (j >= 0) & (i < X.shape[1]) & (j < X.shape[0]); jj, ii = np.clip(j, 0, X.shape[0] - 1), np.clip(i, 0, X.shape[1] - 1)
        tr = ok & (hs < H[jj, ii]); im[tr] = C[jj, ii][tr]; zyje &= ~tr
        q = U.KOLO; uu, vv = U.w_osi(xs, gs, q['s']); ro = np.hypot(vv, hs - q['h']); tr = zyje & (np.abs(uu) < max(110, s * .012)) & (np.abs(ro - q['r']) < 115); im[tr] = (1, .8, .35); zyje &= ~tr
        s *= 1.0085 if s > 4000 else 1.012
    return Image.fromarray((np.clip(im, 0, 1) ** .6 * 255).astype('u1'))


if __name__ == '__main__':
    xs = [float(q) for q in sys.argv[1:]] or [1500., 7500., 15500.]
    K = [kadr(trasa.kamera_gry('centrum', q, ciasno=0.0, kadr=trasa.KADR_KANALU)) for q in xs]; im = Image.new('RGB', (960, 540 * len(K)))
    for i, q in enumerate(K): im.paste(q, (0, 540 * i))
    im.save(KAT / '_podglad.png')
