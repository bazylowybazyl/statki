# WESOŁE MIASTECZKO — tor kolejki górskiej: przebieg, prędkość z energii, przechył z przeciążeń, tablica przejazdu (czysty numpy).
#   python tor.py          raport: długość, prędkości, przeciążenia, odstępy
# Silnik toru jest wspólny z Palma Novą (`tor21/koncepcje/miasto-rozrywki/tor_kolejki.py`), tu tylko punkty w skali miasta na planecie.
# Osie działki: x w prawo, y w głąb (front −y), z góra [m]. Krzywa to głowa pasażera, tor leży `NIZEJ` metrów pod nią.
import math, sys
from pathlib import Path
import numpy as np
TU = Path(__file__).resolve().parent
sys.dont_write_bytecode = True
sys.path.insert(0, str(TU.parent / 'tor21/koncepcje/miasto-rozrywki'))
from tor_kolejki import Tor, G  # noqa: E402

NIZEJ = 1.35
SKLAD = dict(wagonow=6, wagon=2.9, przerwa=0.45)
DL = SKLAD['wagonow'] * (SKLAD['wagon'] + SKLAD['przerwa'])
STACJA = dict(x0=-26.0, x1=18.0, y=14.0, h=7.4)          # tor stacji na filarach: aleja przechodzi pod nim na drugą stronę


def petla(v, szczyt, f0=1.0):
    """Pętla o stałym odczuwanym przeciążeniu f: (droga w bok, wysokość nad wejściem) od poziomu do poziomu. f dobrane do wysokości szczytu."""
    def luk(f, ds=.25):
        x, z, t, X = 0.0, 0.0, 0.0, [(0.0, 0.0)]
        while t < math.pi and len(X) < 4000: w = max(v * v - 2 * G * z, 9.0); t += max(1e-5, f * min(1, .42 + t / .55) - math.cos(t)) * G / w * ds; x += math.cos(t) * ds; z += math.sin(t) * ds; X.append((x, z))
        return np.array(X)
    a, b = 1.5, 12.0
    for _ in range(40): m = (a + b) / 2; a, b = (m, b) if luk(m)[-1, 1] > szczyt else (a, m)
    X = luk(a); Y = X[::-1].copy(); Y[:, 0] = 2 * X[-1, 0] - Y[:, 0]; return np.concatenate([X, Y[1:]]), a


def punkty():
    S = STACJA; y, h = S['y'], S['h']; W = []
    p = lambda x, yy, z, sg=.6, zn=None: W.append((x, yy, z, sg, zn))
    p(-22, y, h, .15, 'st0'); p(-4, y, h, .15, 'st1'); p(14, y, h, .15, 'st2'); p(34, y - 1, h, .4); p(56, y - 1, h, .5); p(76, 9, h, .6); p(90, 20, h + 2, .5, 'wc')
    p(91, 32, 15.5, .4); p(91, 50, 28.5, .4); p(91, 66, 40.5, .4); p(90, 78, 47.5, .6, 'szczyt'); p(84, 90, 49.5, .7); p(72, 95.5, 48.8, .7, 'zrzut')          # wjazd na wschodnim boku, szczyt w rogu
    p(56, 96, 41, .8); p(42, 96, 24, .8); p(28, 95.5, 9.5, .8)                                                                                       # pierwszy spadek wzdłuż tylnego boku
    X, _ = petla(28.8, 27.5); x0, h0 = 17.0, 4.6; ile = len(X)                                                                                         # pętla: bokiem do frontu, przesuwa się w stronę frontu
    p(x0 + 3, 95, h0 + .3, .5, 'pet0')
    for u in np.linspace(.10, .90, 19): q = X[int(u * (ile - 1))]; p(x0 - q[0], 94.5 - 11.5 * (u * u * (3 - 2 * u)), h0 + q[1], .22, 'petla' if abs(u - .5) < 1e-6 else None)
    k = X[-1]; p(x0 - k[0] - 3, 82.5, h0 + .3, .5, 'pet1')
    p(-53, 81, 9.0, .9); p(-70, 76.5, 17, 1.0); p(-84, 65, 22.5, 1.0); p(-92, 48, 21, 1.0); p(-94, 32, 13, 1.0)
    p(-94, 16, 6.0, .8, 'dol2'); p(-92.5, 0, 11.0, .9); p(-91, -14, 17.5, .8, 'garb'); p(-91, -26, 18.0, .8, 'garb2'); p(-90, -44, 11.6, .9); p(-87, -62, 6.6, .8)
    w = lambda z: 7.9 + (z - 5) * .72
    p(-77, -80, w(6.4), .9); p(-60, -86, w(8.0), .9); p(-43, -78, w(9.6), .9); p(-36, -61, w(9.9), .9); p(-43, -45, w(9.0), .9); p(-59, -39, w(7.6), .9); p(-73, -47, w(6.8), .9)   # ślimak nad ogrodem
    p(-76, -61, w(7.0), .9); p(-66, -72, w(7.6), .9); p(-53, -67, w(7.5), .9); p(-50, -50, w(6.8), .9); p(-56, -30, w(5.8), .9); p(-60, -10, w(5.0), .7, 'ham'); p(-55, 6, h, .5); p(-41, y - .5, h, .3)
    return W


STREFY = [('ham', 'st0', 4.0, 4.5), ('st0', 'st2', 4.0, 2.0), ('st2', 'wc', 6.0, 1.5), ('wc', 'zrzut', 6.5, 2.0), ('garb', 'garb2', 12.5, 9.0)]


def zbuduj(**k):
    q = dict(dl_skladu=DL, opor=1.1e-4, tarcie=.12, zryw=16.0, dt=.12, n_iter=26, v_pocz=6.0, ds=.6, v_geo=10.0, wygladz=1.7, petle=()); q.update(k)
    return Tor(punkty(), STREFY, **q)


def przejazd(T, dt=.1, postoj=16.0):
    """Tablica przejazdu co `dt` sekund: droga czoła składu na torze. Prędkość z energii (opór jak w torze), wyciąg i hamulce ze stref, postój na stacji."""
    n = len(T.P); D = T.krok; m = max(1, int(DL / D)) | 1; h = T.P[:, 2]; hh = np.concatenate([h[-m:], h, h[:m]]); hs = np.convolve(hh, np.ones(m) / m, 'same')[m:m + n]; dh = np.roll(hs, -1) - hs
    cel, am = np.zeros(n), np.zeros(n); stan = [('ham', 'st1', 2.2, 5.5), ('st1', 'st2', 5.0, 1.6), ('st2', 'wc', 6.0, 1.6), ('wc', 'szczyt', 5.5, 2.0), ('szczyt', 'zrzut', 4.0, 1.2), ('garb', 'garb2', 12.5, 9.0)]
    for a, b, v, q in stan: j = T.zakres(a, b); cel[j], am[j] = v, q
    i0 = T.i('st1'); e = .16; v = np.empty(n)
    for obieg in range(2):
        for k in range(n):
            i = (i0 + k) % n; v[i] = math.sqrt(e); e1 = e - 2 * G * dh[i] - 2 * D * (T.k * e + T.tarcie)
            if am[i]: e1 = min(max(cel[i] ** 2, e - 2 * am[i] * D), e + 2 * am[i] * D)
            e = max(e1, .16)
        e = .16
    t = np.concatenate([[0], np.cumsum(D / np.maximum(v[(i0 + np.arange(n)) % n], .4))]); obieg = t[-1] + postoj; N = int(round(obieg / dt)); czas = np.arange(N) * obieg / N
    s = np.where(czas < postoj, 0.0, np.interp(czas - postoj, t, np.arange(n + 1) * D)); return dict(obieg=obieg, s=(T.s[i0] + s) % T.L, v=v, N=N)


def rama(T, s):
    a = np.asarray(s, float) / T.krok; i = np.floor(a).astype(int); f = (a - i)[..., None]; n = len(T.P); W = []
    for q in (T.P, T.T, T.R, T.U): v = q[i % n] * (1 - f) + q[(i + 1) % n] * f; W.append(v if q is T.P else v / np.linalg.norm(v, axis=-1, keepdims=True))
    return W


def rysuj(T, plik):
    """Rzut z góry, od frontu, z boku i wykres przeciążeń (kontrola kształtu)."""
    from PIL import Image, ImageDraw
    im = Image.new('RGB', (1500, 1000), 'white'); d = ImageDraw.Draw(im); P = T.P; b = lambda v: (int(255 * min(1, v / 18)), 60, int(255 * max(0, 1 - v / 30)))
    def widok(ox, oy, u, w, sk):
        for i in range(len(P)): x, y = ox + u[i] * sk, oy - w[i] * sk; d.ellipse([x - 1.5, y - 1.5, x + 1.5, y + 1.5], fill=b(T.v[i]))
    for g in range(-104, 105, 26): d.line([380 + g * 3.5, 370 - 104 * 3.5, 380 + g * 3.5, 370 + 104 * 3.5], fill=(225,) * 3); d.line([380 - 104 * 3.5, 370 - g * 3.5, 380 + 104 * 3.5, 370 - g * 3.5], fill=(225,) * 3)
    widok(380, 370, P[:, 0], P[:, 1], 3.5)
    for i in range(0, len(P), 6): q = P[i] - T.U[i] * 3; d.line([380 + P[i, 0] * 3.5, 370 - P[i, 1] * 3.5, 380 + q[0] * 3.5, 370 - q[1] * 3.5], fill=(0, 0, 0))
    widok(380, 970, P[:, 0], P[:, 2], 3.5); widok(1130, 300, P[:, 1], P[:, 2], 3.5)
    for k, (w, c) in enumerate(((T.pion, 'red'), (T.bok, 'green'), (T.v / 10, 'blue'), (P[:, 2] / 10, 'gray'))): d.line([(790 + s * .78, 800 - q * 45) for s, q in zip(T.s, w)], fill=c, width=2)
    for g in range(-2, 7): d.line([790, 800 - g * 45, 1480, 800 - g * 45], fill=(210,) * 3); d.text((770, 794 - g * 45), str(g), fill='black')
    im.save(plik)


def zapisz_js(T, J):
    """Przebieg toru dla gry: `parkiTor.js` (oś toru co ok. 4 m, do rozstawiania alejek i drzew)."""
    n = int(round(T.L / 4)); P, K, R, U = rama(T, np.arange(n) * T.L / n); S = P - U * NIZEJ; plik = TU.parents[2] / 'src/game/cityBuilder/parkiTor.js'
    plik.write_text('// Wesołe miasteczko — przebieg toru kolejki górskiej. Plik zapisuje `python scripts/blender/miasto-parki/tor.py --js`, nie poprawiaj ręcznie.\n'
        '// [x, y, z] osi szyn w układzie działki [m], co ok. 4 m; długość toru [m], czas okrążenia z postojem [s].\n'
        f'export const TOR_KOLEJKI = Object.freeze({{ dlugosc: {T.L:.1f}, obieg: {J["obieg"]:.1f}, os: Object.freeze([\n  ' + ', '.join(f'[{x:.1f}, {y:.1f}, {z:.1f}]' for x, y, z in S) + '\n]) });\n', encoding='utf-8', newline='\n'); print('zapisane', plik.name, n, 'punktów')


if __name__ == '__main__':
    T = zbuduj(); T.raport(); J = przejazd(T); print(f"przejazd z postojem {J['obieg']:.1f} s, v stacja…{J['v'].max():.1f}, najwolniej poza stacją {np.sort(J['v'])[:5].round(1)}")
    if '--js' in sys.argv: zapisz_js(T, J)
    elif len(sys.argv) > 1: rysuj(T, sys.argv[1])
