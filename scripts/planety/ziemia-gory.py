# -*- coding: utf-8 -*-
"""Góry Ziemi co 2 km: różnica między pełnym ETOPO 2022 (1 minuta kątowa) a siatką 4,9 km z `earth_rzezba.bin`, tylko w kaflach z prawdziwą rzeźbą.

  .tmp/venv-planety/Scripts/python -I scripts/planety/ziemia-gory.py [--etopo <surface.tif>] [--prog 24]

Same liczby, bez zdjęć. Siatka 20480 × 10240 (1,95 km na południku) podzielona na 512 × 256 kafli po 40 komórek; wiersz 0 = biegun południowy, kolumna 0 = 180° W.
Plik `earth_gory.bin` (gzip): nagłówek 4 × uint32 (liczba kafli, kafli w rzędzie atlasu, bok kafla z zakładką, zapas), potem indeks 512 × 256 × 4 B
(numer kafla + 1 w dwóch bajtach, krok wysokości [0,5 m], 0) i kafle 44 × 44 B: współczynnik krzywej sklejanej + 128. Zakładka: 1 komórka z lewej i z dołu, 3 z prawej i z góry.
Czyta: `src/game/planeta21/goryPomiaru.js`. Dno oceanów (poniżej 900 m pod dawnym morzem) zostaje przy regułach, bo w pomiarze widać tam ślady rejsów statków.
"""
import argparse
import gzip
import time
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np

W, H, W0, H0, KAFEL, BOK, W1, H1 = 20480, 10240, 8192, 4096, 40, 44, 21600, 10800
TW, TH, BIAS, POZIOM = W // KAFEL, H // KAFEL, 6000, 4905.0
root = Path(__file__).resolve().parents[2]


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def wspolczynniki():
    """Współczynniki siatki 4,9 km z pliku gry (ten sam odczyt co `rozpakujRzezbe`)."""
    b = np.frombuffer(gzip.open(root / 'public/assets/planety/solar/earth/earth_rzezba.bin').read(), np.uint8)[2 * 2048 * 1024:]
    n = W0 * H0
    kod = b[:n].astype(np.int32) | b[n:2 * n].astype(np.int32) << 8
    r = np.where(kod & 1, -((kod + 1) >> 1), kod >> 1).reshape(H0, W0)
    return (8 * np.cumsum(np.cumsum(r, 1), 0)).astype(np.float32)


def rzad(ty):
    """Różnica wysokości jednego rzędu kafli z zapasem 8 komórek: (float32 [40 + 16, W + 16], ląd)."""
    from scipy import ndimage as ndi
    e, w = rzad.e, rzad.w
    y = np.arange(ty * KAFEL - 8, (ty + 1) * KAFEL + 8)
    ye, yb = np.clip((y + 0.5) * H1 / H - 0.5, 0, H1 - 1), np.clip((y + 0.5) * H0 / H - 0.5, 0, H0 - 1)
    x = np.arange(-8, W + 8)
    xe, xb = (x + 0.5) * W1 / W - 0.5, (x + 0.5) * W0 / W - 0.5

    def probki(t, ys, xs, szer, filtr):
        a, b = max(0, int(ys[0]) - 12), min(t.shape[0], int(ys[-1]) + 14)
        c = np.pad(t[a:b].astype(np.float32), ((0, 0), (40, 40)), mode='wrap')
        if filtr:
            c = ndi.spline_filter(c, 3, output=np.float32, mode='nearest')
        # Osobno po wierszach i kolumnach: siatka jest prostokątna, więc wystarczą dwie macierze wag.
        def os(v, n):
            i = np.floor(v).astype(int); f = v - i; s = 1 - f
            wagi = np.stack([s ** 3 / 6, (3 * f ** 3 - 6 * f ** 2 + 4) / 6, (3 * s ** 3 - 6 * s ** 2 + 4) / 6, f ** 3 / 6], 1).astype(np.float32)
            return np.clip(i[:, None] + np.arange(-1, 3), 0, n - 1), wagi
        iy, wy = os(ys - a, c.shape[0]); ix, wx = os(xs + 40, c.shape[1])
        d = np.einsum('ijk,ij->ik', c[iy], wy)
        return np.einsum('ijk,jk->ij', d[:, ix], wx)
    wys = probki(e, ye, xe, W1, True)
    roznica = (wys + POZIOM - probki(w, yb, xb, W0, False)) * smooth(-900, -350, wys)
    return ty, roznica.astype(np.float32)


def start(plik):
    import tifffile
    with tifffile.TiffFile(plik) as tf:
        rzad.e = tf.pages[0].asarray()[::-1]
    rzad.w = wspolczynniki()


if __name__ == '__main__':
    ap = argparse.ArgumentParser()
    ap.add_argument('--etopo', default=str(root / '.tmp/planety-dane/etopo/surface.tif'))
    ap.add_argument('--prog', type=float, default=24.0)
    ap.add_argument('--procesy', type=int, default=4)
    A = ap.parse_args()
    t0 = time.time()
    from scipy import ndimage as ndi
    d = np.zeros((H, W), np.float32)
    with ProcessPoolExecutor(A.procesy, initializer=start, initargs=(A.etopo,)) as p:
        for ty, r in p.map(rzad, range(TH), chunksize=8):
            d[ty * KAFEL:(ty + 1) * KAFEL] = r[8:-8, 8:-8]
    print(f'[{time.time() - t0:.0f} s] różnice', flush=True)
    kw = (d * d).reshape(TH, KAFEL, TW, KAFEL).mean((1, 3)) ** 0.5
    for prog in (12, 16, 20, 24, 30, 40):
        print(prog, 'm:', int((kw > prog).sum()), 'kafli')
    czynne = kw > A.prog
    czynne[:6] = czynne[-6:] = False                   # przy biegunach komórki są węższe niż pomiar
    # Różnica gaśnie przed brzegiem obszaru, żeby na granicy z pustym kaflem nie było progu.
    waga = np.repeat(np.repeat(czynne, KAFEL, 0), KAFEL, 1).astype(np.float32)
    waga = smooth(0, 1, np.clip(ndi.uniform_filter(waga, 17, mode=('nearest', 'wrap')) * 2 - 1, 0, 1)).astype(np.float32)
    d *= waga
    d = ndi.spline_filter1d(ndi.spline_filter1d(d, 3, axis=1, output=np.float32, mode='grid-wrap'), 3, axis=0, output=np.float32, mode='nearest')
    print(f'[{time.time() - t0:.0f} s] współczynniki', flush=True)
    szer = np.pad(d, ((1, 3), (0, 0)), mode='edge')
    szer = np.concatenate([szer[:, -1:], szer, szer[:, :3]], 1)
    indeks, kafle, nr = np.zeros((TH, TW, 4), np.uint8), [], 0
    for ty, tx in np.argwhere(czynne):
        k = szer[ty * KAFEL:ty * KAFEL + BOK, tx * KAFEL:tx * KAFEL + BOK]
        krok = int(np.clip(np.ceil(np.abs(k).max() / 127 * 2), 1, 255))
        nr += 1
        indeks[ty, tx] = nr & 255, nr >> 8, krok, 0
        kafle.append((np.clip(np.round(k / (krok * 0.5)), -127, 127) + 128).astype(np.uint8))
    w_rzedzie = 16384 // BOK if nr > 34000 else 8192 // BOK
    naglowek = np.array([nr, w_rzedzie, BOK, 0], np.uint32).tobytes()
    surowe = naglowek + indeks.tobytes() + np.stack(kafle).tobytes()
    cel = root / 'public/assets/planety/solar/earth/earth_gory.bin'
    with open(cel, 'wb') as f:
        f.write(gzip.compress(surowe, 9, mtime=0))
    print(f'[{time.time() - t0:.0f} s] {nr} kafli, {len(surowe) / 1e6:.1f} MB na karcie, plik {cel.stat().st_size / 1e6:.1f} MB')
