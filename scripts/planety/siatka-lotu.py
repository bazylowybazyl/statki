# -*- coding: utf-8 -*-
"""Wysokości ciał bez cieczy do lotu (Merkury, Luna, Wenus). Jeden skrypt i jeden układ pliku.

  .tmp/venv-planety/Scripts/python -I scripts/planety/siatka-lotu.py [--cialo merkury luna wenus]

Wejście (domena publiczna, skąd pobrać: `docs/PLANETY-GENERATOR.md`):
  merkury   MESSENGER USGS DEM Global 665 m v2, przesunięty o 0,13° tak jak w `merkury.py`, żeby rzeźba leżała pod mapą barwy
  luna      LRO LOLA 16 px/° (1,9 km), ta sama siatka co mapa barwy LROC
  wenus     Magellan Global Topography 4641 m v2 (`dem_8192.npz` z `wenus.py`), kolumna 0 = 180° W jak mapa barwy.
            Ok. 8% luk zalepia ta sama piramida rozmyć co w mapie, a ziarno wysokościomierza (kilkadziesiąt metrów
            z oczka na oczko, fałszywe zbocza na równinach) zdejmuje filtr dopasowany do miejscowej nierówności

Wyjście: `public/assets/planety/solar/…/<ciało>_lot.bin` (gzip), po rozpakowaniu kolejno:

  1. Uint8, 2048 × 1024: nachylenie terenu w komórce, `255 · √(n / 0,5)`, gdzie n to średnia kwadratowa tangensa zbocza,
  2. bajty młodsze i 3. bajty starsze współczynników krzywej sklejanej (8192 × 4096), kod jak w `mars_rzezba.bin`.

Wiersz 0 leży przy biegunie południowym, kolumna 0 przy 180° W. Wysokość liczymy od `ZERO`, czyli od okolic
najniższego punktu ciała. Morza nie ma, więc zero nie jest lustrem, tylko początkiem skali (`CIALA_LOTU`
w `src/game/planeta21/uklad.js` ma promień do tego samego miejsca).

WSPÓŁCZYNNIKI, nie wysokości: patrz `mars-rzezba.py`. NACHYLENIE jest pomiarem na odcinku ok. 2 km. Od niego zależy
siła rzeźby, której pomiar nie niesie (`src/game/planeta21/regolit.js`).
"""
import argparse
import gzip
import math
import os
import sys
import time

sys.dont_write_bytecode = True  # `__pycache__` tego katalogu jest w gicie
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np  # noqa: E402
from scipy import ndimage as ndi  # noqa: E402
from wspolne import KATALOG_DANYCH, KATALOG_REPO  # noqa: E402

W, H, RAZY, BIAS = 8192, 4096, 4, 6000
NACHYLENIE_MAX = 0.5
SOLAR = os.path.join(KATALOG_REPO, 'public', 'assets', 'planety', 'solar')


def merkury():
    from merkury import wczytaj_dem
    return wczytaj_dem(W, H)


def luna():
    import tifffile
    with tifffile.TiffFile(os.path.join(KATALOG_DANYCH, 'luna', 'ldem_16.tif')) as tf:
        z = tf.pages[0].asarray().astype(np.float64) * 1000.0
    sh, sw = z.shape
    # Za biegunem leży ta sama szerokość po drugiej stronie globu.
    zapas = 16
    za = np.roll(z, sw // 2, axis=1)
    z = np.concatenate([za[:zapas][::-1], z, za[-zapas:][::-1]])
    y = (np.arange(H) + 0.5) * sh / H - 0.5 + zapas
    x = (np.arange(W) + 0.5) * sw / W - 0.5
    wsp = ndi.spline_filter1d(z, 3, axis=1, mode='grid-wrap')
    wsp = ndi.spline_filter1d(wsp, 3, axis=0, mode='mirror')
    out = np.empty((H, W), np.float32)
    for j0 in range(0, H, 256):
        yy, xx = np.meshgrid(y[j0:j0 + 256], x, indexing='ij')
        out[j0:j0 + 256] = ndi.map_coordinates(wsp, [yy, xx], order=3, mode='grid-wrap', prefilter=False)
    return out


def wenus():
    from wenus import wczytaj_dem
    e, brak = wczytaj_dem(W, H)
    # Pojedyncze oczka wystrzelone o kilometr to błędy odbicia radaru, nie szczyty.
    mediana = ndi.median_filter(e, 3, mode='nearest')
    bledne = np.abs(e - mediana) > 900
    e = np.where(bledne, mediana, e)
    # Odchylenie od gładkiego terenu: na równinie to szum pomiaru, w górach prawdziwa rzeźba.
    tryb = ('nearest', 'wrap')
    gladki = ndi.gaussian_filter(e, 1.3, mode=tryb)
    moc = ndi.gaussian_filter((e - gladki) ** 2, 4.0, mode=tryb)
    szum = float(np.percentile(moc[H // 6:-H // 6], 20))
    waga = np.clip(1 - 1.6 * szum / np.maximum(moc, 1e-3), 0, 1)
    waga = np.where(brak, 0, waga)
    print(f'  luki {brak.mean() * 100:.1f}%, błędne odbicia {int(bledne.sum())}, ziarno równin {math.sqrt(szum):.0f} m, bez filtra zostaje {(waga > 0.8).mean() * 100:.0f}% globu')
    return (gladki + waga * (e - gladki)).astype(np.float32)


# zero [m względem kuli odniesienia], promień kuli odniesienia [m], plik wyniku
CIALA = dict(
    merkury=(merkury, -5400, 2439400, ('mercury', 'mercury_lot.bin')),
    luna=(luna, -9000, 1737400, ('moons', 'luna_lot.bin')),
    wenus=(wenus, -3000, 6051000, ('venus', 'venus_lot.bin')),
)


def nachylenie(z, R):
    """Średnia kwadratowa tangensa zbocza w komórce 4 × 4, na odcinku dwóch oczek (ok. 2–3 km)."""
    lat = (np.arange(H) + 0.5) / H * math.pi - math.pi / 2
    pion, poziom = math.pi * R / H, 2 * math.pi * R / W * np.maximum(np.cos(lat), 0.02)[:, None]
    # Przy biegunie oczka w długości są gęste, więc nachylenie liczymy z odcinka o tej samej długości w metrach.
    gx = np.empty_like(z)
    for j in range(H):
        k = min(W // 4, max(1, int(round(pion / float(poziom[j, 0])))))
        gx[j] = (np.roll(z[j], -k) - np.roll(z[j], k)) / (2 * k * poziom[j, 0])
    gy = np.gradient(z, pion, axis=0)
    kw = (gx * gx + gy * gy).reshape(H // RAZY, RAZY, W // RAZY, RAZY).mean(axis=(1, 3))
    # Przejście między równiną a górami jest łagodne, bez schodków komórek.
    kw = ndi.gaussian_filter(kw, 1.1, mode=('nearest', 'wrap'))
    return np.sqrt(kw)


def koduj(z):
    """Krzywa sklejana przez pomiar i jej kod: jak na końcu `mars-rzezba.py`."""
    wsp = ndi.spline_filter1d(z.astype(np.float64), 3, axis=1, mode='grid-wrap')
    wsp = ndi.spline_filter1d(wsp, 3, axis=0, mode='nearest')
    q = (np.round((wsp - BIAS) / 8) * 8).astype(np.int64) + BIAS
    assert np.abs(q - BIAS).max() < 16384, 'poza zakresem z krokiem 8 m'
    assert np.array_equal((q - BIAS).astype(np.float16).astype(np.int64), q - BIAS)
    obraz = q.astype(np.float64)
    for os_, tryb in ((0, 'nearest'), (1, 'wrap')):
        obraz = ndi.convolve1d(obraz, [1 / 6, 4 / 6, 1 / 6], axis=os_, mode=tryb)
    blad = np.abs(obraz - z)
    v = (q // 8).astype(np.int32)
    r = v.copy()
    r[:, 1:] -= v[:, :-1]
    r[1:] -= r[:-1].copy()
    assert np.array_equal(np.cumsum(np.cumsum(r, 0), 1), v)
    kod = np.where(r < 0, -2 * r - 1, 2 * r).astype(np.uint32)
    assert kod.max() < 65536
    return (kod & 255).astype(np.uint8), (kod >> 8).astype(np.uint8), blad


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--cialo', nargs='+', default=list(CIALA), choices=list(CIALA))
    for nazwa in ap.parse_args().cialo:
        t0 = time.time()
        wczytaj, zero, R, sciezka = CIALA[nazwa]
        z = wczytaj()[::-1].astype(np.float32) - zero
        assert z.shape == (H, W) and np.isfinite(z).all()
        z[0], z[-1] = z[0].mean(), z[-1].mean()          # południki spotykają się w jednym punkcie
        n = nachylenie(z, R)
        lo, hi, blad = koduj(z)
        szorst = np.clip(np.round(255 * np.sqrt(n / NACHYLENIE_MAX)), 0, 255).astype(np.uint8)
        dane = szorst.tobytes() + lo.tobytes() + hi.tobytes()
        plik = os.path.join(SOLAR, *sciezka)
        with open(plik, 'wb') as f:
            wynik = gzip.compress(dane, compresslevel=9, mtime=0)
            f.write(wynik)
        i, j = np.unravel_index(z.argmin(), z.shape), np.unravel_index(z.argmax(), z.shape)
        gdzie = lambda k: f'{k[1] / W * 360 - 180:.1f}° E {k[0] / H * 180 - 90:.1f}° N'  # noqa: E731
        print(f'{nazwa}: wysokość {z.min():.0f} m ({gdzie(i)}) … {z.max():.0f} m ({gdzie(j)}), średnia {z.mean():.0f} m')
        print(f'  odczyt: błąd średni {blad.mean():.2f} m, największy {blad.max():.1f} m')
        print('  nachylenie [°], centyle 5/25/50/75/95:', np.round(np.degrees(np.arctan(np.percentile(n, [5, 25, 50, 75, 95]))), 2))
        print(f'  {os.path.relpath(plik, KATALOG_REPO)}: {len(wynik) / 1e6:.2f} MB, {time.time() - t0:.0f} s', flush=True)


if __name__ == '__main__':
    main()
