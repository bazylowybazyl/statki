# „WIELKI PRĄD” · szybkie kadry gry bez Blendera: miasto z uklad.py (jak miasto-rozrywki/podglad.py, ale z prawdziwym Zapadliskiem), a na nim tor, podpory,
# składy, wyspy parku, kolejki i atrakcje jako chmura punktów. Ta sama kamera co gra (trasa.kamera_gry, kadr kanału).
#   python podglad_c.py [x_okretu …] [t=120]      → .tmp/miasto-rozrywki/atrakcje/kolejka-c/gra-XX.png i gra-przelot.png
import math
import sys
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFont

TU = Path(__file__).resolve().parent; sys.dont_write_bytecode = True; sys.path[:0] = [str(TU), str(TU.parent / 'miasto-rozrywki'), str(TU.parents[1] / 'wspolne')]; sys.stdout.reconfigure(encoding='utf-8')
import kolejka as K                                                          # noqa: E402
import park as PK                                                            # noqa: E402
import uklad as U                                                            # noqa: E402
import trasa                                                                 # noqa: E402
import przyroda as P                                                         # noqa: E402
WY = TU.parents[4] / '.tmp/miasto-rozrywki/atrakcje/kolejka-c'; WY.mkdir(parents=True, exist_ok=True)
KR = 30.0
WYS = dict(manta=(500, 200, 60), lodzik=(230, 120, 540), perla=(190, 170, 560), wir=(200, 200, 910), zagiel=(230, 110, 1100), cien=(55, 55, 760), meduza=(200, 200, 340), bukszpryt=(200, 120, 120), wachlarz=(380, 90, 1450), grzywacz=(230, 180, 390), stepka=(200, 90, 270))


def _miasto():
    x = np.arange(-4000., 47000, KR); g = np.arange(-4000., 14000, KR); X, G = np.meshgrid(x, g); ob = U.obszar(X, G); z = U.zapad(X, G) > 0; H = np.where(ob, U.wysokosc(X, G), 0); L = np.where(ob, U.lad(X, G), 500); f = P.zgiecie(trasa.KM_KORONY * 1000 + x)
    pk = np.minimum(P.poklad(np.broadcast_to(f, X.shape), G), 8200); H = np.where(z, H, np.maximum(H, pk)); m = ~ob & (G > 0); H[m] = pk[m] + 90 * ((X[m] // 60 + G[m] // 60) % 2); H[(G < 0) & ~z] = -420; H[G < -620] = -2280; H[G < -3700] = -300; b = np.zeros(X.shape)
    for n, a, c, k, s in U.JEDYNE:
        if n == 'stepka': continue
        w = WYS[n]; mm = (np.abs(X - a) < w[0]) & (np.abs(G - c) < w[1]); H[mm] += w[2]; b[mm] = 1
    C = np.zeros((*X.shape, 3)); C[:] = (.12, .2, .08); s = np.where(ob, U.piasek(X, G), 0); C[(L > 0) & (L < s)] = (.9, .8, .6); w = L <= 0; d = np.clip(-L / 300, 0, 1)[..., None]; d = np.where((U.w_palmie(X, G) > 0)[..., None], np.minimum(d, .12), d)
    C = np.where(w[..., None], (1 - d) * np.array([.2, .72, .70]) + d * np.array([.03, .25, .36]), C); q = U.zapad_q(X, G)
    for (q0, h1), c in zip(U.PIETRA, ((.62, .48, .30), (.45, .28, .17), (.30, .15, .17), (.05, .07, .10))): C[z & (q < q0)] = c
    C[(U.palma_lad(X, G) > 0)] = (.85, .80, .62); C[~ob] = (.35, .3, .26); C[(G < 0) & ~z] = (.6, .55, .45); C[G < -620] = (.15, .16, .2); C[G < -3700] = (.4, .33, .2); C[b > 0] = (.95, .75, .4)
    # wyspy parku
    Lp = PK.lad(X, G); wp = Lp > 0; H[wp] = PK.H_PARKU; C[wp] = (.86, .80, .64); C[wp & (Lp > 30)] = (.20, .36, .14); C[wp & (Lp > 30) & (((X // 60) + (G // 60)) % 3 == 0)] = (.80, .74, .60)
    gx, gy = np.gradient(H, KR); C = C * np.clip(.80 - .25 * gx - .35 * gy, .25, 1.4)[..., None]
    dol = np.minimum.reduce([H, np.roll(H, 1, 0), np.roll(H, -1, 0), np.roll(H, 1, 1), np.roll(H, -1, 1)]); Pp, Bb = [np.stack([X.ravel(), G.ravel(), H.ravel()], 1)], [C.reshape(-1, 3)]
    for k in range(1, 60):
        m = H - dol > k * 45.0 - 10
        if not m.any(): break
        Pp.append(np.stack([X[m], G[m], H[m] - k * 45.0], 1)); Bb.append(C[m] * (.80 if k % 3 else .62))
    q = U.KOLO; fi, r = (v.ravel() for v in np.meshgrid(np.linspace(0, 2 * math.pi, 900), np.linspace(q['r'] - 100, q['r'] + 100, 9))); xx, gg = U.osiowo(0 * fi, r * np.cos(fi), q['s']); Pp.append(np.stack([xx, gg, q['h'] + r * np.sin(fi)], 1)); Bb.append(np.tile((1, .8, .35), (len(fi), 1)))
    uu, vv = (v.ravel() for v in np.meshgrid(np.arange(-2750, 1950, 12.0), np.linspace(-80, 80, 9))); xx, gg = U.osiowo(uu, vv, q['s']); Pp += [np.stack([xx, gg, 0 * uu + h_], 1) for h_ in (30., 70., 110.)]; Bb += [np.tile((.8, .85, .9), (len(uu), 1))] * 3
    Pp, Bb = np.concatenate(Pp), np.concatenate(Bb); return Pp, Bb, np.full(len(Pp), KR)


def _moje(t):
    """Punkty kolejki i parku: (położenia, barwy, rozmiar punktu [m])."""
    Pp, Bb, Rr = [], [], []
    def daj(p, c, r): p = np.asarray(p, float).reshape(-1, 3); Pp.append(p); Bb.append(np.broadcast_to(np.asarray(c, float), p.shape)); Rr.append(np.full(len(p), float(r)))
    T = K.tor(); bok = np.cross(T['T'], T['gora'])
    for o, c in ((-13, (1.25, 1.0, .55)), (0, (.93, .90, .84)), (13, (1.25, 1.0, .55))): daj(T['P'] + bok * o - T['gora'] * 6, c, 15)                # belka z liniami światła na kantach
    for q in K.podpory():
        a, b = q['glowa'] - np.array([0, 0, 14.]), q['stopa']; n = max(2, int(np.linalg.norm(a - b) / 10)); u = np.linspace(0, 1, n)[:, None]
        if q['rodzaj'] == 'maszt':
            for zn in (-1, 1): sr = b + (a - b) * u + zn * np.array([1., 0, 0]) * (26 + .09 * (a[2] - b[2])) * (np.sin(math.pi * u ** .8) * .5 + (1 - u) * .6); daj(sr, (.9, .88, .82), 13)
        else: daj(b + (a - b) * u, (.85, .7, .45), 16)
    s0, PP, TT, GG = K.sklady(t)
    for w, g_ in zip(PP, GG): w2 = np.concatenate([w + (w[0] - w[1]) * f for f in (-.33, 0, .33)]); daj(w2 + np.repeat(g_, 3, 0)[:len(w2)] * 0 + np.array([0, 0, 9.]), (1.6, .25, .15), 22); daj(w2 + np.array([0, 0, 17.]), (1.5, 1.5, 1.4), 12)
    # kolejki parku
    BAR = dict(kratownica=(.96, .95, .92), podwieszana=(1.2, .55, .75), katapulta=(1.3, .62, .2), wodna=(.45, 1.1, 1.2)); SK = PK.sklady_parku(t)
    for q in PK.kolejki():
        Q = q['P']; daj(Q, BAR[q['rodzaj']], q['belka']); gr = K.grunt(Q[:, 0], Q[:, 1]); krok = 7 if q['rodzaj'] == 'kratownica' else 30
        for i in range(0, len(Q), krok):
            if q['rodzaj'] == 'wodna' or Q[i, 2] - gr[i] < 14: continue
            n = max(2, int((Q[i, 2] - gr[i]) / 9)); kol = np.stack([np.full(n, Q[i, 0]), np.full(n, Q[i, 1]), np.linspace(gr[i], Q[i, 2] - 6, n)], 1); daj(kol, (.9, .9, .88) if q['rodzaj'] == 'kratownica' else (.8, .78, .72), 7 if q['rodzaj'] == 'kratownica' else 9)
        if q['rodzaj'] == 'kratownica':
            for w in range(40, 380, 45): m = Q[:, 2] > w + 10; daj(np.column_stack([Q[m, :2], np.full(m.sum(), w)]), (.86, .86, .84), 5)
        daj(SK[q['nazwa']] + np.array([0, 0, 8.]), (1.6, .3, .2), 20)
    for a in PK.atrakcje():
        x, g, w = a['x'], a['g'], a['wys']; z = np.linspace(PK.H_PARKU, w, max(4, int(w / 9)))
        if a['rodzaj'] == 'wieza_spadku': daj(np.stack([x + 26 * np.sin(z / w * 2.2), 0 * z + g, z], 1), (.95, .93, .88), 20); f = np.linspace(0, 6.28, 30); daj(np.stack([x + 40 * np.cos(f), g + 40 * np.sin(f), 0 * f + 150 + (t * 9) % 400], 1), (1.5, 1.1, .4), 12)
        if a['rodzaj'] == 'karuzela': daj(np.stack([0 * z + x, 0 * z + g, z * .9], 1), (.95, .93, .88), 22); f = np.linspace(0, 6.28, 70) + t / 17 * 6.28; daj(np.stack([x + 95 * np.cos(f), g + 95 * np.sin(f), 0 * f + w * .91], 1), (.95, .9, .8), 16); daj(np.stack([x + 205 * np.cos(f), g + 205 * np.sin(f), 0 * f + w * .62], 1), (1.5, .9, .35), 12)
        if a['rodzaj'] == 'kolyska':
            k = a['os']; f = np.linspace(0, math.pi, 60); d = np.array([math.cos(k), math.sin(k)])
            for zn in (-1, 1): n_ = np.array([-d[1], d[0]]) * zn * 40; daj(np.stack([x + d[0] * 150 * np.cos(f) + n_[0], g + d[1] * 150 * np.cos(f) + n_[1], PK.H_PARKU + (w - 24) * np.sin(f)], 1), (.95, .93, .88), 16)
            wy = math.radians(a['wychyl']) * math.sin(t * .55); u = np.linspace(0, 1, 30); daj(np.stack([x + d[0] * a['ramie'] * u * math.sin(wy), g + d[1] * a['ramie'] * u * math.sin(wy), w - 30 - a['ramie'] * u * math.cos(wy)], 1), (1.4, .9, .4), 14)
        if a['rodzaj'] == 'perly':
            daj(np.stack([x + 30 * np.sin(z / w * 3), 0 * z + g, z], 1), (.8, .8, .8), 4)
            for i in range(a['kul']): zz = 160 + i * (w - 200) / (a['kul'] - 1); f, e = (v.ravel() for v in np.meshgrid(np.linspace(0, 6.28, 12), np.linspace(-1.3, 1.3, 7))); r = 34 - i * 2.2; daj(np.stack([x + 30 * math.sin(zz / w * 3) + r * np.cos(f) * np.cos(e), g + r * np.sin(f) * np.cos(e), zz + r * np.sin(e)], 1), (1.5, 1.35, 1.0), 14)
        if a['rodzaj'] == 'brama':
            for zn in (-1, 1): u = np.linspace(0, 1, 40); daj(np.stack([x + zn * (60 + 70 * u ** 1.6), 0 * u + g, PK.H_PARKU + w * np.sin(u * 1.45)], 1), (.97, .95, .9), 24)
        if a['rodzaj'] == 'stacja': f, u = (v.ravel() for v in np.meshgrid(np.linspace(-1, 1, 44), np.linspace(-1, 1, 12))); daj(np.stack([x + 260 * f, g + 75 * u, PK.H_PARKU + 22 + 30 * (1 - f * f) * (1 - .5 * u * u)], 1), (.95, .93, .88), 16)
        if a['rodzaj'] == 'kopiec': f, u = (v.ravel() for v in np.meshgrid(np.linspace(0, 6.28, 60), np.linspace(0, 1, 16))); daj(np.stack([x + (150 - 120 * u) * np.cos(f), g + (150 - 120 * u) * np.sin(f), PK.H_PARKU + 150 * u ** .8], 1), (.9, .86, .74), 16)
    x = np.linspace(*[q[1] for q in PK.MOST], 40); daj(np.stack([0 * x + PK.MOST[0][0], x, 0 * x + 26], 1), (.9, .86, .74), 30)
    return np.concatenate(Pp), np.concatenate(Bb), np.concatenate(Rr)


_M = None
def kadr(k, t=120.0, W=1920, HH=1080):
    global _M
    if _M is None: _M = _miasto()
    a, b = _M, _moje(t); PP, BB, RR = (np.concatenate([u, v]).astype(np.float32) for u, v in zip(a, b))
    f_, u = np.array(k['przod']), np.array([0, 0, 1.]); r = np.cross(f_, u); r /= np.linalg.norm(r); u = np.cross(r, f_); o = np.array(k['oko']); y = -2160 - PP[:, 1] - PP[:, 0] ** 2 / (2 * trasa.R_RINGU); d = np.stack([PP[:, 0] - o[0], y - o[1], PP[:, 2] - 419 - o[2]], 1); F = HH / 2 / math.tan(math.radians(k['fov'] / 2)); z_ = d @ f_
    m = z_ > 300; px, py = W / 2 + F * (d[m] @ r) / z_[m], HH / 2 - F * (d[m] @ u) / z_[m]; z_, c = z_[m], BB[m]; n = np.clip(np.ceil(RR[m] * 1.15 * F / z_), 1, 26).astype(int); ok = (px > -26) & (px < W) & (py > -26) & (py < HH); px, py, z_, c, n = px[ok], py[ok], z_[ok], c[ok], n[ok]
    im = np.zeros((HH * W, 3), np.float32); zb = np.full(HH * W, 1e9, np.float32)
    for s in np.unique(n)[::-1]:
        q = n == s; x0, y0 = np.floor(px[q] - s / 2 + .5).astype(int), np.floor(py[q] - s / 2 + .5).astype(int); zz, cc = z_[q], c[q]; o_ = np.argsort(-zz); x0, y0, zz, cc = x0[o_], y0[o_], zz[o_], cc[o_]
        for i in range(s):
            for j in range(s): X_, Y_ = x0 + i, y0 + j; w_ = (X_ >= 0) & (X_ < W) & (Y_ >= 0) & (Y_ < HH); ix = Y_[w_] * W + X_[w_]; zt = np.full(HH * W, 1e9, np.float32); ct = np.zeros((HH * W, 3), np.float32); zt[ix] = zz[w_]; ct[ix] = cc[w_]; b_ = zt < zb; zb[b_] = zt[b_]; im[b_] = ct[b_]
    return Image.fromarray((np.clip(im.reshape(HH, W, 3), 0, 1) ** .6 * 255).astype('u1'))


def wlasny(oko, cel, fov, t=120.0, **k): return kadr(P.kadr(oko, cel, fov), t, **k)


if __name__ == '__main__':
    arg = dict(a.split('=') for a in sys.argv[1:] if '=' in a); t = float(arg.get('t', 120)); xs = [float(q) for q in sys.argv[1:] if '=' not in q] or [0., 3000., 6000., 9000., 12000., 16000., 21000., 27000.]
    F = ImageFont.truetype('C:/Windows/Fonts/seguisb.ttf', 34); obr = []
    for q in xs:
        im = kadr(trasa.kamera_gry('centrum', q, ciasno=0.0, kadr=trasa.KADR_KANALU), t); ImageDraw.Draw(im).text((24, 16), f'kadr gry · okręt w x = {q / 1000:.0f} km · t = {t:.0f} s', (255, 255, 255), F, stroke_width=3, stroke_fill=(0, 0, 0)); im.save(WY / f'gra-{int(q / 1000):02d}.png'); obr.append(im); print('kadr', q, flush=True)
    ark = Image.new('RGB', (1920, 540 * -(-len(obr) // 2)))
    for i, q in enumerate(obr): ark.paste(q.resize((960, 540), Image.LANCZOS), (960 * (i % 2), 540 * (i // 2)))
    ark.save(WY / 'gra-przelot.png')
