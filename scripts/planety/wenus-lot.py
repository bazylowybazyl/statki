# -*- coding: utf-8 -*-
"""Mapa zwartej pokrywy chmur Wenus do lotu w prawdziwej skali.

  .tmp/venv-planety/Scripts/python -I scripts/planety/wenus-lot.py

Wejście: `venus_atmosphere.jpg` z dawnych map gry (wielkie pasma w kształcie litery Y).
Wyjście: `public/assets/planety/solar/venus/venus_lot_clouds.jpg`, 4096 × 2048, kolumna 0 = 180° W.

Jedna mapa służy dwóm obrazom: powłoce chmur na globie i marszowi przez pokrywę z bliska (`oslonaTSL.js`), więc jasne i ciemne
pasma są w obu w tym samym miejscu. Jasność niesie krycie powłoki i wysokość wierzchu chmur, barwa jest kremowa.
Drobne smugi biegną z wiatrem, czyli wzdłuż równoleżników, i skręcają ku biegunom.
"""
import os
import sys

sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np  # noqa: E402
from PIL import Image  # noqa: E402
from scipy import ndimage as ndi  # noqa: E402
from wspolne import KATALOG_REPO  # noqa: E402

W, H = 4096, 2048
SOLAR = os.path.join(KATALOG_REPO, 'public', 'assets', 'planety', 'solar', 'venus')
TRYB = ('nearest', 'wrap')

z = Image.open(os.path.join(SOLAR, 'venus_atmosphere.jpg')).convert('L').resize((W, H), Image.LANCZOS)
baza = ndi.gaussian_filter(np.asarray(z, np.float32) / 255, 3, mode=TRYB)
baza -= ndi.gaussian_filter(baza, (H / 5, W / 5), mode=TRYB)
baza /= baza.std()

rng = np.random.default_rng(21)
lat = (0.5 - (np.arange(H) + 0.5) / H) * np.pi
y, x = np.mgrid[0:H, 0:W].astype(np.float32)
cos = np.maximum(np.cos(lat), 0.12)[:, None]


def szum(px, wydluzenie):
    """Szum o ziarnie `px` pikseli na równiku, rozciągnięty z wiatrem. Bliżej bieguna szerszy, bo kolumny są tam węższe."""
    n = rng.standard_normal((H, W)).astype(np.float32)
    n = ndi.gaussian_filter(n, (px, px * wydluzenie), mode=TRYB)
    # Zagięcie smug: pasma wznoszą się ku biegunom jak ramiona litery Y, a ich brzegi faluje pole wielkich form.
    skret = np.abs(lat)[:, None] ** 1.5 * 260 * np.sign(lat)[:, None]
    n = ndi.map_coordinates(n, [np.clip(y + 9 * baza, 0, H - 1), (x / 1 + skret + 34 * baza) % W], order=1, mode='grid-wrap')
    return n / n.std()


smugi = 0.62 * szum(9, 7) + 0.42 * szum(3.6, 5) + 0.27 * szum(1.5, 3.2)
# Komórki konwekcji wokół południa słonecznego są drobne i okrągłe, dalej od równika ustępują smugom.
komorki = szum(2.6, 1.1) * np.exp(-(lat / 0.55) ** 2)[:, None]
s = 0.62 * baza + 0.40 * smugi + 0.16 * komorki
jasnosc = 0.71 + 0.20 * np.tanh(s * 0.75)
# Jasne kaptury i ciemniejszy kołnierz wokół biegunów.
b = np.abs(np.degrees(lat))[:, None]
jasnosc += 0.05 * np.clip((b - 72) / 10, 0, 1) - 0.055 * np.exp(-((b - 66) / 6) ** 2)
ciemne = np.clip((0.78 - jasnosc) / 0.26, 0, 1)[..., None]
barwa = np.array([1.0, 0.835, 0.55]) * (1 - ciemne) + np.array([1.0, 0.71, 0.385]) * ciemne
lum = (barwa * np.array([0.299, 0.587, 0.114])).sum(-1, keepdims=True)
# Mapa jest w sRGB, a powłoka czyta jasność liniową.
rgb = np.clip(barwa / lum * jasnosc[..., None], 0, 1)
srgb = np.where(rgb <= 0.0031308, rgb * 12.92, 1.055 * rgb ** (1 / 2.4) - 0.055)
plik = os.path.join(SOLAR, 'venus_lot_clouds.jpg')
Image.fromarray(np.round(srgb * 255).astype(np.uint8)).save(plik, quality=93, subsampling=0)
print(f'{os.path.relpath(plik, KATALOG_REPO)}: {os.path.getsize(plik) / 1e6:.2f} MB, jasność {jasnosc.min():.2f}…{jasnosc.max():.2f}')
