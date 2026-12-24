# Szybki podgląd układu bez Blendera: mapa z góry i kadr gry policzony marszem promieni po mapie wysokości.
#   python kd_podglad.py mapa            → .tmp/blender/tor21/krajobraz-dzielnice/podglad/mapa.png
#   python kd_podglad.py gra 3000 13000  → kadr gry dla okrętu w x = 3000, 13000 m
import sys, time
from pathlib import Path
import numpy as np
TU = Path(__file__).resolve().parent; sys.path[:0] = [str(TU), str(TU.parents[1] / 'wspolne')]
sys.dont_write_bytecode = True
import trasa, przyroda as P, kd_uklad as U, kd_rzezba as R
from przyroda import gladko, probka, poklad, zgiecie
WY = P.REPO / '.tmp/blender/tor21/krajobraz-dzielnice/podglad'


def zapisz(nazwa, a):
    from PIL import Image
    WY.mkdir(parents=True, exist_ok=True); Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8)).save(WY / f'{nazwa}.png'); print(WY / f'{nazwa}.png')


def barwa(k, x, g, h, nx, nz):
    T, las, E, nach, osad = (k.czytaj(q, x, g) for q in ('T', 'las', 'E', 'nach', 'osad')); n = P.szum(x / 60, g / 60, 5) * .12
    c = np.stack([.33 + n, .40 + n, .16 + n * .5], -1)
    mix = lambda a, b, t: a * (1 - t[..., None]) + np.array(b) * t[..., None]
    c = mix(c, (.10, .17, .07), np.clip(las, 0, 1)); sk = gladko(.62, .95, nach); c = mix(c, (.45, .43, .40), sk); c = mix(c, (.92, .94, .97), gladko(1700, 2000, h + 300 * P.szum(x / 500, g / 500, 7)) * gladko(1.7, 1.1, nach))
    c = mix(c, (.08, .17, .25), (T > 0).astype(float)); dom = E < 0; c = np.where(dom[..., None], np.stack([.42 + n * 2.5, .37 + n * 2.4, .31 + n * 2.0], -1), c)
    return c


def slonce(k, x, g):
    e = 14.0; H = lambda a, b: np.where(k.czytaj('T', a, b) > 0, 14.0, k.czytaj('H', a, b)); hx, hg = (H(x + e, g) - H(x - e, g)) / (2 * e), (H(x, g + e) - H(x, g - e)) / (2 * e)
    N = np.stack([-hx, hg, np.ones_like(hx)], -1); N /= np.linalg.norm(N, axis=-1, keepdims=True); return np.clip(N @ np.array([-.635, .16, .756]), 0, 1)


def mapa(k, krok=32):
    o = k.o; x, g = np.meshgrid(np.arange(o['x0'] + 8, o['x1'], krok), np.arange(8, 13000, krok)); s = x.shape; x, g = x.ravel(), g.ravel(); h = k.czytaj('H', x, g)
    c = barwa(k, x, g, h, None, None) * (.35 + .85 * slonce(k, x, g))[:, None]; pok = poklad(zgiecie(k.s0 + x), g); c = np.where((pok > np.maximum(h, 5))[:, None], (.22, .19, .17), c); zapisz('mapa', c.reshape(*s, 3)[::1])


def gra(k, x, szer=960):
    q = trasa.kamera_gry('centrum', x, ciasno=0.0, kadr=trasa.KADR_KANALU); wys = szer * 9 // 16; p = q['przod']; r = np.cross(p, q['gora']); r /= np.linalg.norm(r); u = np.cross(r, p); t = np.tan(np.radians(25))
    i, j = np.meshgrid((np.arange(szer) + .5) / szer * 2 - 1, 1 - (np.arange(wys) + .5) / wys * 2); D = p + r * (i * t * 16 / 9)[..., None] + u * (j * t)[..., None]; D /= np.linalg.norm(D, axis=-1, keepdims=True); D = D.reshape(-1, 3); O = q['oko']
    d = np.full(len(D), 2300.0); zyje = D[:, 1] < -.02; wyn = np.full(len(D), np.nan); o = k.o
    def gora(P_):
        X, G, h = P.ze_sceny(P_); w = (G > 0) & (X > o['x0']) & (X < o['x1']) & (G < o['gl']); H = np.full(len(X), 0.0); H[w] = k.czytaj('H', X[w], G[w]); H = np.where(w & (k.czytaj('T', X, G) > 0), 14.0, H)
        E = U.brzeg(X, G); H = np.where((E < -30) & (G > 0), np.maximum(H, 45 + 70 * np.clip(P.szum(X / 70, G / 70, 3) + .4, 0, 1)), H); return np.where(G > -40, np.maximum(H, poklad(zgiecie(k.s0 + X), np.maximum(G, 0))), -400), h
    while zyje.any() :
        a = np.nonzero(zyje)[0]; P_ = O + D[a] * d[a, None]; H, h = gora(P_); m = h < H; wyn[a[m]] = d[a[m]]; zyje[a[m]] = False; b = a[~m]; d[b] += np.maximum(12, (h - H)[~m] * .35 + d[b] * .0015); zyje[b[d[b] > 60000]] = False
    ok = np.isfinite(wyn); c = np.zeros((len(D), 3)); c[:] = (.02, .02, .04); P_ = O + D[ok] * wyn[ok, None]; X, G, h = P.ze_sceny(P_); w = (X > o['x0']) & (X < o['x1']) & (G > 0) & (G < o['gl'])
    cc = np.where((G < 0)[:, None], (.62, .55, .45), (.30, .26, .22)) * np.ones((len(X), 1)); cc[w] = barwa(k, X[w], G[w], h[w], None, None) * (.35 + .85 * slonce(k, X[w], G[w]))[:, None]; pok = poklad(zgiecie(k.s0 + X), np.maximum(G, 0)); cc[(pok > 5) & (h < pok + 30)] = (.2, .17, .15); c[ok] = cc * (1 - .35 * (1 - np.exp(-wyn[ok] / 40000)))[:, None]
    zapisz(f'gra_{int(x)}', c.reshape(wys, szer, 3))


if __name__ == '__main__':
    import koncepcja
    t = time.time(); k = koncepcja.krajobraz(); k.policz(); print('mapy', round(time.time() - t, 1)); co = sys.argv[1:]
    if not co or 'mapa' in co: mapa(k)
    for a in co:
        if a not in ('mapa', 'gra'): gra(k, float(a))
