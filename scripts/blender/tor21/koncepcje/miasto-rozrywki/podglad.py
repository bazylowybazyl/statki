# Szybki podgląd kompozycji bez Blendera (kilka sekund): kadry gry i mapa z tych samych funkcji co bryła.
#   python podglad.py [x_okretu …]            kadr gry spod okrętu w tych miejscach, domyślnie cały przelot
import sys, math
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw
sys.path[:0] = [str(Path(__file__).parent), str(Path(__file__).parents[2] / 'wspolne')]; sys.dont_write_bytecode = True
import uklad as U, trasa, przyroda as P
KAT = Path(__file__).resolve().parents[5] / '.tmp/miasto-rozrywki/projekt'; KAT.mkdir(parents=True, exist_ok=True)
KR = 30.0; X0, G0, G1 = -4000.0, -4000.0, 14000.0
x = np.arange(X0, 47000, KR); g = np.arange(G0, G1, KR); X, G = np.meshgrid(x, g); ob = U.obszar(X, G)
H = np.where(ob, U.wysokosc(X, G), 0); L = np.where(ob, U.lad(X, G), 500); s0 = trasa.KM_KORONY * 1000; f = P.zgiecie(s0 + x)
pk = np.minimum(P.poklad(np.broadcast_to(f, X.shape), G), 8200); H = np.maximum(H, pk); z = U.zapad(X, G) > 0
H[~ob & (G > 0)] = pk[~ob & (G > 0)] + 90 * ((X[~ob & (G > 0)] // 60 + G[~ob & (G > 0)] // 60) % 2)
H[(G < 0) & ~z] = -420; H[(G < -620)] = -2280; H[(G < -620 - 3080)] = -300; b = np.zeros(X.shape)
WYS = dict(manta=(500, 200, 60), lodzik=(230, 120, 540), perla=(190, 170, 560), wir=(200, 200, 910), zagiel=(230, 110, 1100), cien=(55, 55, 760), meduza=(200, 200, 340), bukszpryt=(200, 120, 120), wachlarz=(380, 90, 1450), grzywacz=(230, 180, 390), stepka=(200, 90, 270))
for n, a, c, k, s in U.JEDYNE:
    w = WYS[n]; m = (np.abs(X - a) < w[0]) & (np.abs(G - c) < w[1]); H[m] += w[2]; b[m] = 1
C = np.zeros((*X.shape, 3)); C[:] = (.12, .2, .08); s = np.where(ob, U.piasek(X, G), 0); C[(L > 0) & (L < s)] = (.9, .8, .6); w = L <= 0; d = np.clip(-L / 300, 0, 1)[..., None]; d = np.where((U.w_palmie(X, G) > 0)[..., None], np.minimum(d, .12), d)
C = np.where(w[..., None], (1 - d) * np.array([.2, .72, .70]) + d * np.array([.03, .25, .36]), C); C[z] = (.35, .22, .16); C[(U.palma_lad(X, G) > 0)] = (.85, .80, .62); C[~ob] = (.35, .3, .26); C[(G < 0) & ~z] = (.6, .55, .45); C[G < -620] = (.15, .16, .2); C[G < -3700] = (.4, .33, .2); C[b > 0] = (.95, .75, .4)
sz = z & (U.zapad_q(X, G) > .985) & (np.arctan2((G - U.ZAPAD['g']) / U.ZAPAD['b'], (X - U.ZAPAD['x']) / U.ZAPAD['a']) > U.SZYBA[0]) & (np.arctan2((G - U.ZAPAD['g']) / U.ZAPAD['b'], (X - U.ZAPAD['x']) / U.ZAPAD['a']) < U.SZYBA[1]); C[sz] = (.1, .75, .8)
gx, gy = np.gradient(H, KR); C = C * np.clip(.80 - .25 * gx - .35 * gy, .25, 1.4)[..., None]


def _punkty():
    """Chmura punktów sceny: środki komórek, próbki pionowych ścian, Koło i most."""
    dol = np.minimum.reduce([H, np.roll(H, 1, 0), np.roll(H, -1, 0), np.roll(H, 1, 1), np.roll(H, -1, 1)]); P_, B_ = [np.stack([X.ravel(), G.ravel(), H.ravel()], 1)], [C.reshape(-1, 3)]
    for k in range(1, 60):
        m = H - dol > k * 45.0 - 10
        if not m.any(): break
        P_.append(np.stack([X[m], G[m], H[m] - k * 45.0], 1)); B_.append(C[m] * (.80 if k % 3 else .62))
    q = U.KOLO; fi, r = (v.ravel() for v in np.meshgrid(np.linspace(0, 2 * math.pi, 900), np.linspace(q['r'] - 100, q['r'] + 100, 9))); xx, gg = U.osiowo(0 * fi, r * np.cos(fi), q['s']); P_.append(np.stack([xx, gg, q['h'] + r * np.sin(fi)], 1)); B_.append(np.tile((1, .8, .35), (len(fi), 1)))
    uu, vv = (v.ravel() for v in np.meshgrid(np.arange(-2750, 1950, 12.0), np.linspace(-80, 80, 9))); xx, gg = U.osiowo(uu, vv, q['s']); P_ += [np.stack([xx, gg, 0 * uu + h_], 1) for h_ in (30., 70., 110.)]; B_ += [np.tile((.8, .85, .9), (len(uu), 1))] * 3
    return np.concatenate(P_).astype(np.float32), np.concatenate(B_).astype(np.float32)


def kadr(k, W=960, HH=540):
    global _PB
    try: PP, BB = _PB
    except NameError: _PB = _punkty(); PP, BB = _PB
    f_, u = np.array(k['przod']), np.array([0, 0, 1.]); r = np.cross(f_, u); r /= np.linalg.norm(r); u = np.cross(r, f_); o = np.array(k['oko']); y = -2160 - PP[:, 1] - PP[:, 0] ** 2 / (2 * trasa.R_RINGU); d = np.stack([PP[:, 0] - o[0], y - o[1], PP[:, 2] - 419 - o[2]], 1); F = HH / 2 / math.tan(math.radians(k['fov'] / 2)); z_ = d @ f_
    m = z_ > 300; px, py = W / 2 + F * (d[m] @ r) / z_[m], HH / 2 - F * (d[m] @ u) / z_[m]; z_, c = z_[m], BB[m]; n = np.clip(np.ceil(KR * 1.15 * F / z_), 1, 14).astype(int); ok = (px > -14) & (px < W) & (py > -14) & (py < HH); px, py, z_, c, n = px[ok], py[ok], z_[ok], c[ok], n[ok]
    im = np.zeros((HH * W, 3), np.float32); zb = np.full(HH * W, 1e9, np.float32)
    for s in np.unique(n)[::-1]:
        q = n == s; x0, y0 = np.floor(px[q] - s / 2 + .5).astype(int), np.floor(py[q] - s / 2 + .5).astype(int); zz, cc = z_[q], c[q]; o_ = np.argsort(-zz); x0, y0, zz, cc = x0[o_], y0[o_], zz[o_], cc[o_]
        for i in range(s):
            for j in range(s): X_, Y_ = x0 + i, y0 + j; w_ = (X_ >= 0) & (X_ < W) & (Y_ >= 0) & (Y_ < HH); ix = Y_[w_] * W + X_[w_]; zt = np.full(HH * W, 1e9, np.float32); ct = np.zeros((HH * W, 3), np.float32); zt[ix] = zz[w_]; ct[ix] = cc[w_]; b_ = zt < zb; zb[b_] = zt[b_]; im[b_] = ct[b_]
    return Image.fromarray((np.clip(im.reshape(HH, W, 3), 0, 1) ** .6 * 255).astype('u1'))


if __name__ == '__main__':
    xs = [float(q) for q in sys.argv[1:]] or [0., 1500., 3000., 6000., 7500., 9000., 12000., 16000., 21000., 27000.]
    K = [kadr(trasa.kamera_gry('centrum', q, ciasno=0.0, kadr=trasa.KADR_KANALU)) for q in xs]; im = Image.new('RGB', (1920, 540 * -(-len(K) // 2)))
    for i, q in enumerate(K): im.paste(q, (960 * (i % 2), 540 * (i // 2))); ImageDraw.Draw(im).text((960 * (i % 2) + 12, 540 * (i // 2) + 10), f'x = {xs[i] / 1000:.1f} km', (255, 255, 255))
    im.save(KAT / '_przelot.png'); a = Image.fromarray((np.clip(C[(g >= -4000) & (g < 12000)][:, :1450], 0, 1) ** .6 * 255).astype('u1')); a.save(KAT / '_mapa.png')
