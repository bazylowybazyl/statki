"""Dane lotu po mars-siatka21.mjs i mars-rzezba.py.

.tmp/venv-planety/Scripts/python -I scripts/planety/mars-lot.py [--sprawdz]
Wynik to gzip z siatką MOLA oraz poziomami jezior nad morzem w metrach.
Układ obu pól jak w siatce spływu, od południa i od 180° W.
"""
import argparse
import gzip
from pathlib import Path

import numpy as np
from scipy import ndimage

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('--sprawdz', action='store_true', help='Porównaj z plikiem gry bez zapisu.')
args = parser.parse_args()
root = Path(__file__).resolve().parents[2]
folder = root / 'public/assets/planety/solar/mars'
siatka = (root / '.tmp/planety/mars-21/siatka-2048.bin').read_bytes()
h, w = 1024, 2048
assert len(siatka) == 3 * h * w
z = np.frombuffer(siatka, '<i2', h*w).reshape(h, w) + 3900

# Gra odczytuje lustra wprost z drobnej rzeźby. Tylko wariant bez niej
# korzysta z ostatnich 2*w*h bajtów tego pliku. Pomijamy suchy pas wpływu
# wokół akwenu i osobne zagłębienia po drugiej stronie wału.
with gzip.open(folder / 'mars_rzezba.bin', 'rb') as pomiar:
    lustra = np.frombuffer(pomiar.read(2*w*h), '<u2').reshape(h, w)
sasiedzi = np.ones((3, 3))
niecki, n = ndimage.label(lustra > 0, sasiedzi)
poziomy = np.zeros_like(lustra)
for i, okno in enumerate(ndimage.find_objects(niecki), 1):
    mokre = (niecki[okno] == i) & (z[okno] < lustra[okno])
    pola, ile = ndimage.label(mokre, sasiedzi)
    if not ile:
        raise ValueError(f'Niecka {i} bez wody na siatce lotu')
    jezioro = pola == 1 + np.bincount(pola.ravel())[1:].argmax()
    poziomy[okno][jezioro] = lustra[okno][jezioro]

dane = siatka + poziomy.tobytes()
plik = folder / 'mars_lot.bin'
if args.sprawdz:
    if gzip.decompress(plik.read_bytes()) != dane:
        raise SystemExit('Dane siatki lotu różnią się od pliku gry')
    print(f'{n} jezior, {len(dane)} bajtów zgodnych z plikiem gry')
else:
    wynik = gzip.compress(dane, compresslevel=9, mtime=0)
    plik.write_bytes(wynik)
    print(f'{n} jezior, {len(wynik)} B')
