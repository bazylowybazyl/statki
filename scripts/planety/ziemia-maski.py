# -*- coding: utf-8 -*-
"""Maski gruntu Ziemi w skali lotu: gdzie dokładnie biegną drogi i odkrywki, które mapa z orbity maluje pikselem 4,9 km.

  .tmp/venv-planety/Scripts/python -I scripts/planety/ziemia-maski.py [--podglad katalog]

Powtarza z `ziemia.py` te same losowania (ziarno, kolejność) i te same wzory, ale liczy tylko maski, więc wystarcza ok. 1 GB pamięci
i minuta. Położenia porównuje z listami zapisanymi przez `ziemia-lot.py` (`.tmp/ziemia-proba/pola.npz`): różnica to błąd.

Wyjście: `public/assets/planety/solar/earth/earth_lot_maski.bin` (gzip), 4096 × 2048 × 4 B, wiersz 0 = biegun południowy, kolumna 0 = 180° W:
  (nie PNG: przeglądarka mnoży barwę przez kanał A)
  R, G  wektor do najbliższej drogi, wschód i północ: 128 + 127 · d / 14 km (poza zasięgiem 14 km: 255, 255)
  B     odkrywka w górach: 255 · (1 − d), d = 0 w środku, 1 na skraju; 0 poza nią
  A     odkrywka pasowa na dnie: 128 + 127 · cos(faza pasa), 128 poza nią
"""
import argparse
import gzip
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np  # noqa: E402
from PIL import Image  # noqa: E402
from wspolne import *  # noqa: E402,F401,F403
import ziemia  # noqa: E402

R, W0, H0, W, H = ziemia.R_ZIEMI_KM, 8192, 4096, 4096, 2048
ZASIEG = 14.0
P = ziemia.P
PX = 2 * math.pi * R / W0


def lon_lat(j, i):
    return (i + 0.5) / W0 * 360 - 180, 90 - (j + 0.5) / H0 * 180


def zgodne(nowe, zapisane, nazwa):
    a, b = np.array(nowe), np.array(zapisane)
    if a.shape != b.shape or np.abs(a - b).max() > 1e-6:
        raise SystemExit(f'{nazwa}: położenia inne niż na mapie ({a.shape} i {b.shape}). Mapa powstała z innych danych albo ziarna.')


def kopalnie(p, B, A):
    """Odkrywki: te same losowania co `generuj`, po strefach przemysłu."""
    from scipy import ndimage as ndi
    rng = np.random.default_rng(P['ziarno'])
    for k, (_lon, lat, _b) in enumerate(p['huby']):
        if abs(lat) <= 72:
            rng.uniform(size=4 * (1 + (k + 3) % 3))                 # hałdy i osadniki: cztery losy na sztukę
    e = np.load(os.path.join(KATALOG_DANYCH, 'etopo', 'surface_8192.npy'))
    lab, n = ndi.label(e < P['poziom_morza'])
    pola = ndi.sum(np.broadcast_to(ziemia.km2_piksela(W0, H0), e.shape), lab, index=np.arange(1, n + 1))
    woda = np.concatenate([[False], pola >= P['min_morze_km2']])[lab]
    del lab
    rel = np.abs(e - rozmyj_kula(e, max(1.0, 18.0 / PX)))
    kand = np.argwhere(((e < 0) & ~woda & (-e > 2600) & (rel < 180))[::7, ::7]) * 7
    dna = []
    for k in rng.choice(len(kand), size=min(P['kopalnie_dna'], len(kand)), replace=False):
        lon, lat = lon_lat(*kand[k])
        if abs(lat) > 65:
            continue
        Ld, Wd = rng.uniform(180, 650), rng.uniform(80, 260)
        th, okres, postep = rng.uniform(0, math.pi), rng.uniform(14, 26), rng.uniform(0.25, 1.0)
        rows, cols, x, y = ziemia.okno(lon, lat, 0.6 * math.hypot(Ld, Wd) + 10, W, H)
        u, v = x * math.cos(th) + y * math.sin(th), -x * math.sin(th) + y * math.cos(th)
        brz = 8.0 * (ziemia.szum2(x, y, 1 / 30.0, k) - 0.5)
        wn = smoothstep(Ld / 2 + 4, Ld / 2 - 4, np.abs(u) + brz) * smoothstep(Wd / 2 + 4, Wd / 2 - 4, np.abs(v) + brz)
        wyk = wn * smoothstep(postep + 0.01, postep - 0.01, (u + Ld / 2) / Ld)
        sub = A[np.ix_(rows, cols)]
        nowe = np.cos(2 * np.pi * u / okres) * wyk
        A[np.ix_(rows, cols)] = np.where(wyk > 0.02, nowe, sub)
        dna.append((lon, lat))
    zgodne(dna, p['pola_dna'], 'odkrywki dna')

    bed = np.load(os.path.join(KATALOG_DANYCH, 'etopo', 'bed_8192.npy'), mmap_mode='r')
    ko = np.s_[::5, ::5]
    img = np.asarray(Image.open(os.path.join(KATALOG_REPO, 'public/assets/planety/solar/earth/earth_color.jpg')).convert('RGB'))
    lin = wczytaj_probke(img, ko)
    srgb = lin_do_srgb(lin)
    zielen = np.clip((srgb[..., 1] - 0.5 * (srgb[..., 0] + srgb[..., 2])) * 6.0, 0, 1)
    lod, e5 = smoothstep(20.0, 300.0, e[ko] - bed[ko]), e[ko]
    gory = ((e5 > 600) & (rel[ko] > 150) | ((e5 > 100) & (zielen < 0.1) & (luminancja(lin) > 0.18))) & (lod < 0.2)
    kand = np.argwhere(gory) * 5
    odkr = []
    for k in rng.choice(len(kand), size=min(P['kopalnie_gor'], len(kand)), replace=False):
        lon, lat = lon_lat(*kand[k])
        if abs(lat) > 70:
            continue
        r = rng.uniform(12, 55)
        rows, cols, x, y = ziemia.okno(lon, lat, r * 1.4, W, H)
        d = np.sqrt(x * x + (y * rng.uniform(0.7, 1.3)) ** 2) / (r * (0.85 + 0.3 * ziemia.szum2(x, y, 1 / 15.0, k + 5)))
        ziemia.wpisz_max(B, rows, cols, np.clip(1 - d, 0, 1).astype(np.float32))
        odkr.append((lon, lat))
    zgodne(odkr, p['odkrywki'], 'odkrywki gór')


def wczytaj_probke(img, ko):
    """Piksele mapy w tych samych miejscach co `wczytaj_obraz` w pełnej wielkości."""
    if img.shape[:2] != (H0, W0):
        img = np.asarray(Image.fromarray(img).resize((W0, H0), Image.LANCZOS))
    return srgb_do_lin(img[ko].astype(np.float32) / 255)


def drogi(p):
    """Wektor [km] do najbliższej drogi: (H, W, 2) wschód i północ."""
    from scipy.sparse.csgraph import minimum_spanning_tree
    from scipy.spatial import cKDTree
    wezly = [(lo, la) for lo, la, _ in p['huby'] if abs(la) < 72] + [tuple(a) for a in p['pola_dna'][::2]] + [tuple(a) for a in p['odkrywki'][::3]]
    xyz = np.array([kierunek_z_lonlat(lo, la) for lo, la in wezly])
    kat = np.arccos(np.clip(xyz @ xyz.T, -1, 1))
    mst = minimum_spanning_tree(kat).toarray()
    krawedzie = set((a, b) for a, b in zip(*np.nonzero(mst)) if kat[a, b] < 1600.0 / R)
    for a in range(len(wezly)):
        for b in np.argsort(kat[a])[1:3]:
            if kat[a, b] < 1100.0 / R:
                krawedzie.add((min(a, b), max(a, b)))
    linie = []
    for a, b in krawedzie:
        om = kat[a, b]
        if om < 1e-4 or om > 3500.0 / R:
            continue
        t, A, B = np.linspace(0, 1, int(om * R / 0.4) + 2), xyz[a], xyz[b]
        pts = (np.sin((1 - t) * om)[:, None] * A + np.sin(t * om)[:, None] * B) / math.sin(om)
        wob = (np.sin(t * om * R / 140.0 + a) * 0.6 + np.sin(t * om * R / 57.0 + b) * 0.3) * 12.0 / R
        prost = np.cross(A, B)
        prost /= np.linalg.norm(prost) + 1e-9
        pts = pts + prost[None, :] * (wob * np.sin(np.pi * t))[:, None]
        linie.append((pts / np.linalg.norm(pts, axis=1, keepdims=True)).astype(np.float64))
    drzewo, pkt = cKDTree(np.concatenate(linie)), np.concatenate(linie)
    wynik = np.full((H, W, 2), 99.0, np.float32)
    for j0 in range(0, H, 128):
        lat = np.pi / 2 - (np.arange(j0, min(H, j0 + 128)) + 0.5) / H * np.pi
        lon = (np.arange(W) + 0.5) / W * 2 * np.pi - np.pi
        cl, sl, co, so = np.cos(lat)[:, None], np.sin(lat)[:, None], np.cos(lon)[None], np.sin(lon)[None]
        q = np.stack([cl * co, cl * so, np.broadcast_to(sl, (len(lat), W))], -1)
        d, i = drzewo.query(q.reshape(-1, 3), distance_upper_bound=ZASIEG / R, workers=2)
        jest = np.isfinite(d).reshape(len(lat), W)
        v = (pkt[np.minimum(i, len(pkt) - 1)].reshape(q.shape) - q) * R
        wsch = -v[..., 0] * so + v[..., 1] * co
        pln = -v[..., 0] * sl * co - v[..., 1] * sl * so + v[..., 2] * cl
        wynik[j0:j0 + len(lat)] = np.where(jest[..., None], np.stack([wsch, pln], -1), 99.0)
    return wynik, len(linie)


if __name__ == '__main__':
    ap = argparse.ArgumentParser()
    ap.add_argument('--podglad')
    a = ap.parse_args()
    p = np.load(os.path.join(KATALOG_REPO, '.tmp', 'ziemia-proba', 'pola.npz'))
    p = {k: p[k] for k in ('huby', 'pola_dna', 'odkrywki', 'droga')}
    B, A = np.zeros((H, W), np.float32), np.zeros((H, W), np.float32)
    kopalnie(p, B, A)
    d, ile = drogi(p)
    dal = np.sqrt((d ** 2).sum(-1))
    # Droga na mapie ma szerokość piksela: obie sieci muszą leżeć w tym samym miejscu.
    blisko = (dal < 3.0).reshape(1024, 2, 2048, 2).mean((1, 3))
    print('zgodność dróg z mapą:', round(float(np.corrcoef(blisko.ravel(), p['droga'].ravel())[0, 1]), 3), 'odcinków', ile)
    rgba = np.zeros((H, W, 4), np.uint8)
    rgba[..., :2] = np.where((dal > ZASIEG)[..., None], 255, np.round(128 + 127 * np.clip(d / ZASIEG, -1, 1)))
    rgba[..., 2] = np.round(255 * B)
    rgba[..., 3] = np.round(128 + 127 * A)
    cel = os.path.join(KATALOG_REPO, 'public', 'assets', 'planety', 'solar', 'earth', 'earth_lot_maski.bin')
    with open(cel, 'wb') as f:
        f.write(gzip.compress(rgba[::-1].tobytes(), compresslevel=9, mtime=0))
    print('zapis', round(os.path.getsize(cel) / 1e6, 2), 'MB')
    if a.podglad:
        os.makedirs(a.podglad, exist_ok=True)
        Image.fromarray(np.stack([np.where(dal < 3, 255, 0), 255 * B, 128 + 127 * A], -1).astype(np.uint8)[::2, ::2]).save(os.path.join(a.podglad, 'maski.png'))
