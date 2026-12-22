# -*- coding: utf-8 -*-
"""Drobna rzeźba Marsa do lotu Atlasa: pomiar MOLA w siatce 8192 × 4096 (komórka 2,6 km) i lustra jezior.

  .tmp/venv-planety/Scripts/python -I scripts/planety/mars-rzezba.py

Wejście: `.tmp/planety-dane/mola/mola_8192.npy` (buforuje go `mars.py`) i maska wody z orbity `mars_hf_water.jpg`.
Wyjście: `public/assets/planety/solar/mars/mars_rzezba.bin` (gzip), po rozpakowaniu kolejno:

  1. Uint16 LE, 2048 × 1024 — lustro jeziora [m nad morzem] w komórce siatki `mars_lot.bin`, 0 = brak,
  2. bajty młodsze i 3. bajty starsze współczynników krzywej sklejanej (8192 × 4096).

Układ obu pól jak w `mars_lot.bin`: wiersz 0 przy biegunie południowym, kolumna 0 przy 180° W.

WSPÓŁCZYNNIKI, nie wysokości: sześcienna krzywa sklejana przechodząca przez pomiar ma ciągłą krzywiznę, więc światło
nie pokazuje krawędzi komórek. Filtr wstępny liczymy tutaj, gra składa tylko 16 sąsiadów (`rzezbaPomiaru.js`).
Krok zapisu trafia dokładnie w liczby połówkowe z przesunięciem `BIAS`: 8 m, powyżej 22 km 16 m. Krzywa wygładza go
do nachyleń rzędu 0,1%. Procesor i karta czytają przez to te same wartości.

JEZIORO = zamknięta niecka terenu. Mapa z orbity maluje wodę także na zboczach kraterów, dlatego lustrem jest
wysokość, przy której zalany obszar najlepiej pokrywa się z plamą na mapie i nigdzie nie przelewa się poza nieckę.
Brzeg wynika potem z rzeźby. Głębię oceanu poniżej −120 m niesie zgrubna siatka `mars_lot.bin`.
"""
import gzip
import time
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage as ndi

W, H, W0, H0 = 8192, 4096, 2048, 1024
MORZE, DNO, BIAS = -3900.0, -120.0, 6000
ZAPAS = 40           # komórek wokół plamy jeziora z mapy, w których niecka ma się domknąć
PROG_ZGODNOSCI = 0.2  # mniejsza wspólna część z mapą nie jest już tym samym jeziorem

root = Path(__file__).resolve().parents[2]
folder = root / 'public/assets/planety/solar/mars'
t0 = time.time()
log = lambda m: print(f'[{time.time() - t0:5.1f} s] {m}', flush=True)  # noqa: E731

z = np.load(root / '.tmp/planety-dane/mola/mola_8192.npy')[::-1].astype(np.float32) - MORZE
assert z.shape == (H, W)
Image.MAX_IMAGE_PIXELS = None
with Image.open(folder / 'mars_hf_water.jpg') as obraz:
    mapa = np.asarray(obraz.convert('L'))[::-1] > 127
assert mapa.shape == (H, W)


def niecki(teren, plama):
    """Lustra, przy których niecka jest zamknięta. Od najlepiej odpowiadającego plamie z mapy."""
    wynik = []
    # Przybliżenie od góry, bo wyższe lustro daje większe jezioro.
    for procent in range(98, 10, -4):
        lustro = float(np.percentile(teren[plama], procent))
        if lustro < 60:
            break
        zalane, ile = ndi.label(teren < lustro)
        licznik = np.bincount(zalane[plama], minlength=ile + 1)
        licznik[0] = 0
        obszar = zalane == int(licznik.argmax())
        if not licznik.any() or obszar[0].any() or obszar[-1].any() or obszar[:, 0].any() or obszar[:, -1].any():
            continue
        zgodnosc = (obszar & plama).sum() / (obszar | plama).sum()
        if zgodnosc >= PROG_ZGODNOSCI:
            wynik.append((zgodnosc, round(lustro), obszar))
    return sorted(wynik, key=lambda n: -n[0])


plamy, _ = ndi.label(mapa, np.ones((3, 3)))
rozmiary = np.bincount(plamy.ravel())
okna = ndi.find_objects(plamy)
kandydaci, otwarte = [], []
for i in np.argsort(-rozmiary[1:]) + 1:
    if rozmiary[i] < 48:
        break
    oy, ox = okna[i - 1]
    if ox.stop - ox.start > W // 3:
        continue                       # ocean
    ys = slice(max(0, oy.start - ZAPAS), min(H, oy.stop + ZAPAS))
    xs = slice(max(0, ox.start - ZAPAS), min(W, ox.stop + ZAPAS))
    plama = plamy[ys, xs] == i
    if np.median(z[ys, xs][plama]) <= 60:
        continue                       # zatoka oceanu
    wynik = niecki(z[ys, xs], plama)
    miejsce = (int(rozmiary[i]), round((ox.start + ox.stop) / 2 / W * 360 - 180, 1),
               round((oy.start + oy.stop) / 2 / H * 180 - 90, 1))
    if wynik:
        kandydaci.append((miejsce, ys, xs, wynik))
    else:
        otwarte.append(miejsce)
log(f'{len(kandydaci)} zamkniętych niecek')

# Komórka zgrubnej siatki niesie jedno lustro. Gra bierze największe z czterech środków komórek wokół punktu, więc dwa
# różne lustra nie mogą się stykać. Mniejsze jezioro dostaje wtedy niższe lustro, a gdy to nie pomaga, znika. Pas jednej
# komórki dookoła jeziora wygasza jego wpływ na suchym brzegu. Między bliskimi jeziorami zostają tam zera.
poziomy = np.zeros((H0, W0), np.uint16)
jeziora = np.zeros((H, W), bool)
zgodnosci, odrzucone, pasy = [], [], []
SPADEK_WPLYWU = 200   # m; o tyle lustro opada na skraju pasa (jak w rzezbaPomiaru.js)


def szersze(maska, komorek):
    # Zawinięcie w długości: pas dookoła jeziora może przejść przez południk 180°.
    m = np.pad(maska, ((0, 0), (komorek, komorek)), mode='wrap')
    return ndi.binary_dilation(m, np.ones((3, 3)), iterations=komorek)[:, komorek:-komorek]


obnizone = 0
for miejsce, ys, xs, wynik in kandydaci:
    for nr, (zgodnosc, lustro, obszar) in enumerate(wynik):
        y, x = np.nonzero(obszar)
        dotkniete = np.zeros((H0, W0), bool)
        dotkniete[(y + ys.start) // 4, (x + xs.start) // 4] = True
        obok = poziomy[szersze(dotkniete, 1)]
        if not ((obok > 0) & (obok != lustro)).any():
            break
    else:
        odrzucone.append(miejsce)
        continue
    obnizone += nr > 0
    poziomy[dotkniete] = lustro
    jeziora[ys, xs] |= obszar
    zgodnosci.append(zgodnosc)
    pasy.append((lustro, szersze(dotkniete, 1) & ~dotkniete))
for lustro, pas in pasy:
    # Komórka pasa nie może dotykać innego lustra, także z pasa sąsiada.
    for y, x in zip(*np.nonzero(pas & (poziomy == 0))):
        obok = poziomy[max(0, y - 1):y + 2][:, [(x - 1) % W0, x, (x + 1) % W0]]
        if ((obok == 0) | (obok == lustro)).all():
            poziomy[y, x] = lustro

# Osobne zagłębienia w zasięgu lustra zostałyby zalane i ucięte prostą krawędzią. Podnosimy je nad wodę.
y0 = np.clip((np.arange(H) - 1.5) / 4, 0, H0 - 1)
x0 = (np.arange(W) - 1.5) / 4
iy, ix = np.floor(y0).astype(int), np.floor(x0).astype(int)
fy, fx = (y0 - iy)[:, None], (x0 - ix)[None]
rogi = [poziomy[np.minimum(iy + b, H0 - 1)][:, (ix + a) % W0] for b in (0, 1) for a in (0, 1)]
wplyw = sum((r > 0) * wx * wy for r, wx, wy in zip(rogi, (1 - fx, fx, 1 - fx, fx), (1 - fy, 1 - fy, fy, fy)))
lustra = np.maximum.reduce(rogi).astype(np.float32)
# Komórka, w której leży punkt, ma w interpolacji co najmniej ćwierć wagi. W jeziorze lustro jest więc pełne.
t = np.clip(wplyw / 0.25, 0, 1)
lustra -= (SPADEK_WPLYWU * (1 - t * t * (3 - 2 * t))).astype(np.float32)
assert (z[jeziora] < lustra[jeziora] + 0.5).all(), 'jezioro poza zasięgiem swojego lustra'
niskie = (wplyw > 0) & ~jeziora & (z < lustra + 6)
z[niskie] = lustra[niskie] + 6
log(f'{len(pasy)} jezior ({obnizone} z niższym lustrem), zgodność z mapą: mediana {np.median(zgodnosci):.2f}, '
    f'najmniejsza {min(zgodnosci):.2f}; {int(niskie.sum())} komórek podniesionych nad wodę')
log(f'bez zamkniętej niecki: {otwarte[:12]}')
log(f'za blisko większego: {odrzucone[:12]}')

z = np.maximum(z, DNO)
z[0], z[-1] = z[0].mean(), z[-1].mean()     # południki spotykają się w jednym punkcie
wsp = ndi.spline_filter1d(z.astype(np.float64), 3, axis=1, mode='grid-wrap')
wsp = ndi.spline_filter1d(wsp, 3, axis=0, mode='nearest')
odl = np.abs(wsp - BIAS)
krok = np.where(odl < 16384, 8, 16)
q = (np.round((wsp - BIAS) / krok) * krok).astype(np.int64) + BIAS
polowki = (q - BIAS).astype(np.float16)
assert np.array_equal(polowki.astype(np.int64), q - BIAS), 'zapis nie mieści się w liczbach połówkowych'
assert (q % 8 == 0).all()

# Sprawdzenie odczytu w środkach komórek: wagi krzywej 1/6, 4/6, 1/6 w obu osiach.
obraz = q.astype(np.float64)
for os_ in (0, 1):
    obraz = ndi.convolve1d(obraz, [1 / 6, 4 / 6, 1 / 6], axis=os_, mode='nearest' if os_ == 0 else 'wrap')
blad = np.abs(obraz - z)
log(f'odczyt: błąd średni {blad.mean():.2f} m, największy {blad.max():.1f} m, zakres {z.min():.0f}…{z.max():.0f} m')

# Różnica względem płaszczyzny z trzech sąsiadów. Po stronie gry to dwie sumy narastające.
v = (q // 8).astype(np.int32)
r = v.copy()
r[:, 1:] -= v[:, :-1]
r[1:] -= r[:-1].copy()
assert np.array_equal(np.cumsum(np.cumsum(r, 0), 1), v)
kod = np.where(r < 0, -2 * r - 1, 2 * r).astype(np.uint32)
assert kod.max() < 65536
dane = poziomy.astype('<u2').tobytes() + (kod & 255).astype(np.uint8).tobytes() + (kod >> 8).astype(np.uint8).tobytes()
wynik = gzip.compress(dane, compresslevel=9, mtime=0)
(folder / 'mars_rzezba.bin').write_bytes(wynik)
log(f'{len(wynik) / 1e6:.2f} MB, po rozpakowaniu {len(dane) / 1e6:.1f} MB')
