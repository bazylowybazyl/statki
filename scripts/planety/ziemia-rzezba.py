# -*- coding: utf-8 -*-
"""Drobne wysokości Ziemi: ETOPO 2022 w siatce 8192 × 4096 (komórka 4,9 km). Same liczby, bez barw i bez zdjęć.

  .tmp/venv-planety/Scripts/python -I scripts/planety/ziemia-rzezba.py

Wejście: `.tmp/planety-dane/etopo/surface_8192.npy` (buforuje go `ziemia.py`). Wyjście: `earth_rzezba.bin` (gzip) w układzie
`mars_rzezba.bin`: puste lustra jezior, potem współczynniki krzywej sklejanej (opis: `mars-rzezba.py`, odczyt: `rzezbaPomiaru.js`).
Zero to lustro szczątkowych mórz (−4800 m n.p.m.), wiersz 0 przy biegunie południowym, kolumna 0 przy 180° W, jak w `earth_lot.bin`.
"""
import gzip
import time
from pathlib import Path

import numpy as np
from scipy import ndimage as ndi

W, H, W0, H0 = 8192, 4096, 2048, 1024
MORZE, DNO, BIAS = -4800.0, -120.0, 6000
MIN_MORZE_KM2, POGORZE = 60000.0, 105.0        # te same co w `ziemia.py` i `ziemiaDane.js`
root = Path(__file__).resolve().parents[2]
t0 = time.time()
log = lambda m: print(f'[{time.time() - t0:5.1f} s] {m}', flush=True)  # noqa: E731


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


e = np.load(root / '.tmp/planety-dane/etopo/surface_8192.npy')[::-1].astype(np.float32)
assert e.shape == (H, W)
# Dno mórz ma w pomiarze ślady rejsów: proste rysy szerokie na jedną komórkę. Drobną rzeźbę dna dają reguły.
gladkie = ndi.gaussian_filter(ndi.median_filter(e, 3, mode='nearest'), 1.1, mode=('nearest', 'wrap'))
e += (gladkie - e) * smooth(900, 2600, -e)
lat = (np.arange(H) + 0.5) / H * np.pi - np.pi / 2
km2 = ((2 * np.pi * 6371 / W) * (np.pi * 6371 / H) * np.cos(lat))[:, None]
lab, n = ndi.label(e < MORZE)
pola = ndi.sum(np.broadcast_to(km2, e.shape), lab, index=np.arange(1, n + 1))
morze = np.concatenate([[False], pola >= MIN_MORZE_KM2])[lab]
z = e - MORZE
# Płytkie baseny poza szczątkowymi morzami wyschły do solnisk kilka metrów nad lustrem (jak w `ziemia-lot.py`).
suche = (z < 14) & ~morze
z = np.where(suche, 14 + 0.004 * np.clip(z + 1500, 0, None), z)
z = np.where(morze & (z > -8), -8, z)
z += POGORZE * smooth(0, 30, z)
log(f'morza {100 * (morze * km2).sum() / km2.sum() / W:.1f}% kuli, solniska {100 * (suche * km2).sum() / km2.sum() / W:.1f}%, {z.min():.0f}…{z.max():.0f} m')

z = np.maximum(z, DNO)
z[0], z[-1] = z[0].mean(), z[-1].mean()        # południki spotykają się w jednym punkcie
wsp = ndi.spline_filter1d(ndi.spline_filter1d(z.astype(np.float64), 3, axis=1, mode='grid-wrap'), 3, axis=0, mode='nearest')
# Przy ścianie rowu krzywa schodzi pod zakres tabeli gry (daneKarty.js): pojedyncze komórki.
log(f'pod zakresem tabeli: {int((wsp < -1024).sum())} komórek')
v = np.maximum(np.round((wsp - BIAS) / 8) * 8 + BIAS, -1024).astype(np.int64)
assert np.abs(v - BIAS).max() < 16384 and (v % 8 == 0).all() and v.min() >= -1024
v = (v // 8).astype(np.int32)
r = v.copy()
r[:, 1:] -= v[:, :-1]
r[1:] -= r[:-1].copy()
assert np.array_equal(np.cumsum(np.cumsum(r, 0), 1), v)
kod = np.where(r < 0, -2 * r - 1, 2 * r).astype(np.uint32)
assert kod.max() < 65536
dane = np.zeros((H0, W0), '<u2').tobytes() + (kod & 255).astype(np.uint8).tobytes() + (kod >> 8).astype(np.uint8).tobytes()
wynik = gzip.compress(dane, compresslevel=6, mtime=0)
(root / 'public/assets/planety/solar/earth/earth_rzezba.bin').write_bytes(wynik)
log(f'{len(wynik) / 1e6:.2f} MB, po rozpakowaniu {len(dane) / 1e6:.1f} MB')
