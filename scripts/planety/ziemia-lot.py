# -*- coding: utf-8 -*-
"""Ziemia w prawdziwej skali na silniku Planety 21: mapy orbity BEZ gryzu i siatka lotu z ETOPO 2022.

  .tmp/venv-planety/Scripts/python -I scripts/planety/ziemia-lot.py --szer 8192            # mapy + siatka
  .tmp/venv-planety/Scripts/python -I scripts/planety/ziemia-lot.py --tylko-siatka          # sama siatka z zapisanych pól
  .tmp/venv-planety/Scripts/python -I scripts/planety/ziemia-lot.py --tylko-brzegi          # linia brzegowa z gotowych map

Mapy maluje `ziemia.py` — ten sam wygląd „zajechanej” Ziemi co w grze. Gryz nie jest tu wypiekany: jego kształt, brzeg
i spaleniznę liczą na żywo `src/game/planeta21/ziemiaGryz.js` i materiały, więc wielkość dziury zmienia się bez nowych
map. Pliki gry `earth_hf_*.jpg` zostają nietknięte.

Wyjście: `public/assets/planety/solar/earth/earth_lot_{color,night,normal,water,clouds}.jpg` i `earth_lot.bin` (gzip):
2048 × 1024 komórek, wiersz 0 = biegun południowy, kolumna 0 = 180° W,
  Int16  wysokość komórki [m] nad lustrem szczątkowych mórz (−4800 m n.p.m.),
  Uint8  odchylenie wysokości w komórce = min(255, 4 · √σ[m]),
  Uint8  lód (Grenlandia, Antarktyda) 0…255,
  Uint8  sól 0…255,
  Uint8  dawny poziom: 0 = ląd sprzed katastrofy, 1…255 = głębokość dawnego dna / 40 m,
  Uint8  zabudowa: 0…127 ruiny metropolii i zakłady, 128…255 odkrywki,
"""
import argparse
import gzip
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np  # noqa: E402
from PIL import Image  # noqa: E402
from wspolne import *  # noqa: E402,F401,F403
import gryz  # noqa: E402
import ziemia  # noqa: E402

ROBOCZY = os.path.join(KATALOG_REPO, '.tmp', 'ziemia-proba')
CEL = os.path.join(KATALOG_REPO, 'public', 'assets', 'planety', 'solar', 'earth')
SW, SH = 2048, 1024
MORZE = ziemia.P['poziom_morza']


def mapy(W):
    """Pełny przebieg generatora z gryzem zastąpionym przez pusty krok; po drodze zapis pól potrzebnych siatce."""
    H = W // 2
    pola = {}

    def bez_gryzu(_bite, kol, noc, W, H, _r):
        lokalne = sys._getframe(1).f_locals          # pola liczone w generuj(): strefy, odkrywki, sól, lód, woda
        for nazwa in ('huby', 'pola_dna', 'odkrywki', 'droga', 'woda', 'lod', 'sol', 'wys_dod', 'e'):
            pola[nazwa] = np.array(lokalne[nazwa])
        return kol, noc, np.zeros((H, W), bool), np.ones((H, W), np.float32)

    gryz.wypiecz, stare = bez_gryzu, gryz.wypiecz
    wyj = os.path.join(ROBOCZY, f'mapy-{W}')
    os.makedirs(wyj, exist_ok=True)
    try:
        ziemia.generuj(W, H, wyj, os.path.join(ROBOCZY, 'podglad'))
    finally:
        gryz.wypiecz = stare
    zmniejsz = W // SW
    small = {}
    for nazwa in ('droga', 'woda', 'lod', 'sol', 'wys_dod'):
        a = pola[nazwa].astype(np.float32)
        small[nazwa] = a.reshape(SH, zmniejsz, SW, zmniejsz).mean(axis=(1, 3))
    np.savez_compressed(os.path.join(ROBOCZY, 'pola.npz'), huby=pola['huby'], pola_dna=pola['pola_dna'],
                        odkrywki=pola['odkrywki'], **small)
    if W == 8192:
        for nazwa in ('color', 'night', 'normal', 'water', 'clouds'):
            with open(os.path.join(wyj, f'earth_hf_{nazwa}.jpg'), 'rb') as f:
                dane = f.read()
            with open(os.path.join(CEL, f'earth_lot_{nazwa}.jpg'), 'wb') as f:
                f.write(dane)


def wygladz_brzegi(W=8192):
    """Linia brzegowa szczątkowych mórz z pełnego ETOPO (piksel 1,9 km). Maska generatora jest zerojedynkowa, więc przy
    powiększeniu z niskiej orbity brzeg miał schodki po 5 km. Barwy obu stron zostają z mapy generatora."""
    import tifffile
    from scipy import ndimage as ndi
    H, wej = W // 2, os.path.join(ROBOCZY, f'mapy-{W}')
    barwa = np.asarray(Image.open(os.path.join(wej, 'earth_hf_color.jpg')), np.float32)
    polysk = np.asarray(Image.open(os.path.join(wej, 'earth_hf_water.jpg')).convert('L'), np.float32)
    e = ziemia.wczytaj_etopo('surface', W, H)
    # Dawna linia brzegowa: plaża generatora ma szerokość jednego piksela i z niskiej orbity była kropkowaną ramką.
    skraj = ndi.binary_dilation((e > -90) & (e < 25), iterations=1)
    for c in range(3):
        gladka = ndi.gaussian_filter(ndi.median_filter(barwa[..., c], 3), 0.6, mode=('nearest', 'wrap'))
        barwa[..., c] = np.where(skraj, gladka, barwa[..., c])
    # Śnieg gór ta sama granica co przy gruncie (`siatkaZiemi` w ziemiaDane.js). Bez niego szczyty bielały dopiero
    # z kilku kilometrów. Wysokość to średnia piksela, więc granie wchodzą w śnieg wcześniej, a stoki zostają ciemne.
    szer = np.abs(np.linspace(90, -90, H, dtype=np.float32))[:, None]
    granica = 5400 * (1 - 0.86 * smoothstep(26, 72, szer))
    grzbiet = e - rozmyj_kula(e, 3.0)
    snieg = smoothstep(-200, 950, e + 0.9 * grzbiet - granica) * (e > 0)
    snieg = (0.86 * snieg * (0.72 + 0.28 * smoothstep(-300, 200, grzbiet)))[..., None]
    barwa = barwa * (1 - snieg) + np.array([206, 213, 222], np.float32) * snieg
    lab, n = ndi.label(e < MORZE)
    pola = ndi.sum(np.broadcast_to(ziemia.km2_piksela(W, H), lab.shape), lab, index=np.arange(1, n + 1))
    morze = np.concatenate([[False], pola >= ziemia.P['min_morze_km2']])[lab]
    with tifffile.TiffFile(os.path.join(KATALOG_DANYCH, 'etopo', 'surface.tif')) as tf:
        udzial = przeskaluj(tf.pages[0].asarray() < MORZE, W, H, Image.BOX)
    udzial = np.where(ndi.binary_dilation(morze, iterations=2), udzial, 0)
    udzial = np.clip(rozmyj_kula(udzial, 0.75), 0, 1)
    pas = ndi.binary_dilation(udzial > 0.002, iterations=5) & ~ndi.binary_erosion(udzial > 0.998, iterations=5)
    y, x = np.nonzero(pas)

    def strona(maska):
        """Barwy jednej strony brzegu przeciągnięte na drugą, 2 piksele od krawędzi, żeby nie wziąć zmieszanych."""
        _, (iy, ix) = ndi.distance_transform_edt(~ndi.binary_erosion(maska, iterations=2), return_indices=True)
        a = barwa[iy[y, x], ix[y, x]]
        plat = np.zeros_like(barwa)
        plat[y, x] = a
        waga = rozmyj_kula(pas.astype(np.float32), 1.1)
        return np.stack([rozmyj_kula(plat[..., c], 1.1) for c in range(3)], -1)[y, x] / waga[y, x, None].clip(1e-3)

    f = udzial[y, x, None]
    wynik = barwa.copy()
    nowe = strona(~morze) * (1 - f) + strona(morze) * f
    # Na skraju pasa wracamy do mapy generatora.
    skraj = np.clip(ndi.distance_transform_edt(pas)[y, x, None] / 3, 0, 1)
    wynik[y, x] = barwa[y, x] * (1 - skraj) + nowe * skraj
    zapisz_rgb(os.path.join(CEL, 'earth_lot_color.jpg'), wynik / 255, 92)
    polysk[y, x] = polysk[y, x] * (1 - skraj[:, 0]) + 255 * f[:, 0] * skraj[:, 0]
    zapisz_rgb(os.path.join(CEL, 'earth_lot_water.jpg'), polysk / 255, 92)


def wysokosci():
    """Średnia i odchylenie wysokości komórek z pełnego ETOPO (1 minuta kątowa, 21600 × 10800)."""
    cache = os.path.join(ROBOCZY, 'etopo-2048.npz')
    if os.path.exists(cache):
        z = np.load(cache)
        return z['srednia'], z['sigma']
    import tifffile
    with tifffile.TiffFile(os.path.join(KATALOG_DANYCH, 'etopo', 'surface.tif')) as tf:
        a = tf.pages[0].asarray().astype(np.float64)
    h, w = a.shape
    wiersz = np.minimum(SH - 1, (np.arange(h) * SH) // h)
    kolumna = np.minimum(SW - 1, (np.arange(w) * SW) // w)
    pw = np.searchsorted(wiersz, np.arange(SH))
    pk = np.searchsorted(kolumna, np.arange(SW))
    n = np.add.reduceat(np.add.reduceat(np.ones_like(a), pw, 0), pk, 1)
    s = np.add.reduceat(np.add.reduceat(a, pw, 0), pk, 1) / n
    s2 = np.add.reduceat(np.add.reduceat(a * a, pw, 0), pk, 1) / n
    sigma = np.sqrt(np.maximum(0, s2 - s * s))
    np.savez(cache, srednia=s.astype(np.float32), sigma=sigma.astype(np.float32))
    return s, sigma


def siatka():
    srednia, sigma = wysokosci()
    p = np.load(os.path.join(ROBOCZY, 'pola.npz'))
    z = srednia - MORZE
    woda = p['woda']
    # Dno szczątkowych mórz zostaje pod lustrem. Płytkie baseny poza nimi wyschły do solnisk kilka metrów
    # nad lustrem — silnik zna jeden poziom morza (0) i zalałby je.
    suche_dno = (z < 14) & (woda < 0.5)
    z = np.where(suche_dno, 14 + 0.004 * (z + 1500).clip(0), z)
    z = np.where((woda >= 0.5) & (z > -8), -8, z)
    sigma = np.where(suche_dno, np.minimum(sigma, 6), sigma)
    sol = np.maximum(p['sol'], suche_dno * 0.9)
    dawne = np.where(srednia < 0, np.clip(np.ceil(-srednia / 40), 1, 255), 0)

    lat = np.pi / 2 - (np.arange(SH) + 0.5) / SH * np.pi
    lon = (np.arange(SW) + 0.5) / SW * 2 * np.pi - np.pi
    cl = np.cos(lat)[:, None]
    kier = np.stack([cl * np.cos(lon), cl * np.sin(lon), np.broadcast_to(np.sin(lat)[:, None], (SH, SW))], -1)
    ruiny = np.zeros((SH, SW), np.float32)
    for lo, la, b in p['huby']:
        if abs(la) > 72:
            continue
        c = kierunek_z_lonlat(lo, la)
        d = np.sqrt(np.maximum(0, 2 - 2 * (kier @ c))) * 6371.0
        r = 40 + 140 * b ** 0.6
        ruiny = np.maximum(ruiny, np.clip(1.15 - d / r, 0, 1))
    # Miasta stały w dolinach i na równinach, nie na ścianach gór.
    ruiny *= 1 - smoothstep(170, 360, sigma)
    kopalnie = np.zeros((SH, SW), np.float32)
    for lo, la in np.concatenate([p['pola_dna'], p['odkrywki']]):
        c = kierunek_z_lonlat(lo, la)
        d = np.sqrt(np.maximum(0, 2 - 2 * (kier @ c))) * 6371.0
        kopalnie = np.maximum(kopalnie, np.clip(1.2 - d / 45.0, 0, 1))
    zabudowa = np.where(kopalnie > np.maximum(ruiny, 0.02), 128 + 127 * kopalnie, 127 * ruiny)

    warstwy = [
        np.round(z).clip(-32768, 32767).astype('<i2'),
        np.round(4 * np.sqrt(sigma)).clip(0, 255).astype('u1'),
        np.round(255 * p['lod'].clip(0, 1)).astype('u1'),
        np.round(255 * sol.clip(0, 1)).astype('u1'),
        dawne.astype('u1'),
        np.round(zabudowa).clip(0, 255).astype('u1'),
    ]
    surowe = b''.join(a[::-1].tobytes() for a in warstwy)          # wiersz 0 = biegun południowy
    wynik = gzip.compress(surowe, compresslevel=9, mtime=0)
    with open(os.path.join(CEL, 'earth_lot.bin'), 'wb') as f:
        f.write(wynik)
    w = np.cos(lat)[:, None] * np.ones(SW)
    print(f'siatka: {z.min():.0f}…{z.max():.0f} m, morze {100 * (w * (z < 0)).sum() / w.sum():.1f}% kuli, '
          f'dawne dno {100 * (w * (dawne > 0)).sum() / w.sum():.1f}%, solniska {100 * (w * (sol > 0.4)).sum() / w.sum():.1f}%, '
          f'{len(p["huby"])} ośrodków, {len(p["pola_dna"]) + len(p["odkrywki"])} odkrywek, {len(wynik) / 1e6:.2f} MB')
    np.savetxt(os.path.join(ROBOCZY, 'huby.txt'), p['huby'], fmt='%.3f')
    np.savetxt(os.path.join(ROBOCZY, 'odkrywki.txt'), p['odkrywki'], fmt='%.3f')
    np.savetxt(os.path.join(ROBOCZY, 'pola_dna.txt'), p['pola_dna'], fmt='%.3f')


if __name__ == '__main__':
    ap = argparse.ArgumentParser()
    ap.add_argument('--szer', type=int, default=8192)
    ap.add_argument('--tylko-siatka', action='store_true')
    ap.add_argument('--tylko-brzegi', action='store_true')
    a = ap.parse_args()
    os.makedirs(ROBOCZY, exist_ok=True)
    if not a.tylko_siatka and not a.tylko_brzegi:
        mapy(a.szer)
    if not a.tylko_siatka and a.szer == 8192:
        wygladz_brzegi()
    if not a.tylko_brzegi:
        siatka()
