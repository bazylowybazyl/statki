# MAPY PLANETY 21 DLA BAZY TORU (zwykły Python z numpy i Pillow, raz na wypiek):
#   python scripts/blender/tor21/wspolne/mapy_planety.py
# Wejście: wypiek generatora gry dla Planety 21 (ziarno 21, terran) w .tmp/blender/tor21/baza/planeta21, zrobiony przez
#   node scripts/webgpu/planeta-wypal.mjs --nazwa terran-21 --styl terran --ziarno 21 --mapa 8192 --rzeki 2048 --out …
# Wyjście obok: tor-dzien.png (sRGB; lądy z mapy gry z cieniowaniem rzeźby, przeciągnięte pod wodę),
# tor-dane.png (R chmury, G poziom względem morza, B lód morski), wiersz 0 = północ. Barwę wody liczy shader z głębokości.
import gzip
from pathlib import Path
import os
import numpy as np
from PIL import Image

Image.MAX_IMAGE_PIXELS = None
REPO = next(p for p in Path(__file__).resolve().parents if (p / '.git').exists())
KAT = REPO / os.environ.get('TOR21_DANE', '.tmp/blender/tor21/baza') / 'planeta21'
W, H = 8192, 4096


def ss(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def rozmyj(a, r):
    for os in (0, 1):
        n = 2 * r + 1
        b = np.concatenate([a.take(range(-r - 1, 0), os, mode='wrap'), a, a.take(range(r), os, mode='wrap')], os)
        c = np.cumsum(b, os, dtype=np.float64)
        a = ((np.take(c, range(n, n + a.shape[os]), os) - np.take(c, range(a.shape[os]), os)) / n).astype(np.float32)
    return a


bajty = np.frombuffer(gzip.decompress((KAT / 'height.i16.bin').read_bytes()), np.uint8)
n = W * H
roznice = (bajty[:n].astype(np.uint16) | (bajty[n:2 * n].astype(np.uint16) << 8)).reshape(H, W)
wys = np.cumsum(roznice, 1, dtype=np.uint16).astype(np.int16).astype(np.float32) * 0.0005
print('wysokosc km', wys.min(), wys.max())
dzien = (np.asarray(Image.open(KAT / 'day.webp').convert('RGB'), np.float32) / 255) ** 2.2
chmury = np.asarray(Image.open(KAT / 'clouds.webp').convert('L'), np.float32) / 255
gx = np.roll(wys, -1, 1) - np.roll(wys, 1, 1)
gy = np.roll(wys, -1, 0) - np.roll(wys, 1, 0)                      # wiersz 0 = południe
rzezba = np.clip(1 + 0.55 * np.tanh(-gx * 0.9 + gy * 0.6), 0.45, 1.5)
szary = dzien.mean(2, keepdims=True)
lad = (szary * .30 + dzien * .70) * np.array([.92, 1.0, .98]) * rzezba[..., None] * .86
# Barwa lądu przeciągnięta w głąb morza (i odwrotnie lód morski): linię brzegu rysuje dopiero shader z wysokości i szumu,
# inaczej z 350 km (piksel mapy = 4 km) brzeg jest rozmytą smugą.
czy_lad = (wys > .015).astype(np.float32)[..., None]
suma, waga = lad * czy_lad, czy_lad.copy()
barwa = suma.copy(); maska = czy_lad > 0
for r in (1, 2, 4, 8, 16, 32):
    n1 = np.concatenate([rozmyj(suma[..., i], r)[..., None] for i in range(3)], 2); w1 = rozmyj(waga[..., 0], r)[..., None]
    nowe = (~maska) & (w1 > .02)
    barwa = np.where(nowe, n1 / np.maximum(w1, 1e-4), barwa); maska |= nowe
barwa = np.where(maska, barwa, np.array([.10, .11, .06]))
lod = ss(.62, .8, szary[..., 0]) * (wys <= .015)                    # lód morski: kanał B
Image.fromarray((np.clip(barwa, 0, 1) ** (1 / 2.2) * 255 + .5).astype(np.uint8)[::-1]).save(KAT / 'tor-dzien.png', compress_level=3)
# G: poziom t = ±√(|h| / 4 km), 0,5 = brzeg.
poz = .5 + .5 * np.sign(wys) * np.sqrt(np.minimum(np.abs(wys), 4) / 4)
dane = np.stack([chmury, poz, lod], 2)
Image.fromarray((np.clip(dane, 0, 1) * 255 + .5).astype(np.uint8)[::-1]).save(KAT / 'tor-dane.png', compress_level=3)
print('gotowe', KAT)
