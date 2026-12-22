"""Dane lotu w grze po node scripts/planety/mars-siatka21.mjs.

.tmp/venv-planety/Scripts/python -I scripts/planety/mars-lot.py
Wynik to gzip z siatką MOLA oraz poziomami jezior nad morzem w metrach.
Układ obu pól jak w siatce spływu, od południa i od 180° W.
"""
import gzip
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage

root = Path(__file__).resolve().parents[2]
folder = root / 'public/assets/planety/solar/mars'
siatka = (root / '.tmp/planety/mars-21/siatka-2048.bin').read_bytes()
h, w = 1024, 2048
assert len(siatka) == 3 * h * w
z = np.frombuffer(siatka, '<i2', h*w).reshape(h, w) + 3900

# W mars.py część kraterów ma wodę wysoko powyżej poziomu oceanu.
# Każdej zamkniętej niecce przypisujemy wspólną wysokość lustra.
with Image.open(folder / 'mars_hf_water.jpg') as mapa:
    pokrycie = np.asarray(mapa.convert('L'))[::-1].reshape(h, 4, w, 4).mean(axis=(1, 3))
maski, n = ndimage.label(pokrycie > 127, np.ones((3, 3)))
poziomy = np.zeros(n + 1, '<u2')
for i, okno in enumerate(ndimage.find_objects(maski), 1):
    wysokosci = z[okno][maski[okno] == i]
    if wysokosci.size < 3 or np.median(wysokosci) <= 80:
        continue
    poziomy[i] = round(np.median(wysokosci))

wynik = gzip.compress(siatka + poziomy[maski].tobytes(), compresslevel=9, mtime=0)
(folder / 'mars_lot.bin').write_bytes(wynik)
print(f'{np.count_nonzero(poziomy)} jezior, {len(wynik)} B')
