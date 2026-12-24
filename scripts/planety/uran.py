# -*- coding: utf-8 -*-
"""Mapa Urana gry (2026-12-23), składana jak mapa Saturna (`saturn.py`).

  • JASNOŚĆ I BARWA PASÓW: mapy Hubble'a programu OPAL (A. Simon, NASA GSFC; MAST HLSP doi:10.17909/T9G593, dane publiczne),
    filtry F657N, F547M i F467M jako czerwień, zieleń i błękit, F845M dla drobnych pasów, lata 2021–2024. Dziś widać z Ziemi
    półkulę północną i równik do ok. 20° S. Mocniejszy jest tylko kontrast: naprawdę pasy różnią się o kilka procent.
  • PÓŁKULA POŁUDNIOWA jest od lat 2010. niewidoczna: jasny kołnierz 45° S i pasy wokół bieguna są za Voyagerem 2 (1986)
    i Hubble'em sprzed równonocy (2007), nie z OPAL.
  • DETAL: przepływ z profilu wiatru (`src/data/uranAtmosfera.js`), smugi, pole drobnych chmur czapy (Sromovsky 2015), fala
    girlandowa i ciemna wstęga przy równiku.
  • OBIEKTY w miejscach z tych samych danych: jasne chmury metanu zmierzone na mapach OPAL, ciemne plamy, „Berg”.

Wynik: `uranus_hf_color.jpg` i `uranus_hf_chmury.jpg` w `public/assets/planety/solar/uranus/`. Druga mapa to krycie białych chmur
metanu: te same chmury co na mapie barwnej i cienkie pasma między nimi. Czyta ją tylko lot w chmurach (piętro `wysokie` profilu
`src/game/olbrzymy/profile/uran.js`), kula ma je namalowane. Układ map (kolumna 0 = u 0, wiersz 0 = biegun płn., szerokość
planetocentryczna liniowo). Szum liczy się z kierunku na kuli, więc nie ma szwu na południku zerowym ani na biegunach.

Dane (raz, `.tmp/uran-dane/`, poza repo): `<rok>_<filtr>.fits`, np. 2023a_f547m.fits z
  https://archive.stsci.edu/hlsps/opal/cycle31/uranus/hlsp_opal_hst_wfc3-uvis_uranus-2023a_f547m_v1_globalmap.fits
  (2021a: cycle29, 2022a: cycle30, 2024a: cycle32; filtry f467m f547m f657n f845m)

  .tmp/venv-planety/Scripts/python -I scripts/planety/uran.py [--szer 2048] [--do-gry]      (gra: --szer 8192 --do-gry, potem --szer 4096 --chmury)
"""
import argparse
import math
import os
import sys
import time
from multiprocessing import Pool

import numpy as np
from scipy import ndimage

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from wspolne import KATALOG_REPO, fbm3, kolor, lin_do_srgb, pasy, podglad, smoothstep, wczytaj_json_z_js, zapisz_rgb  # noqa: E402

DANE = os.path.join(KATALOG_REPO, '.tmp', 'uran-dane')
WYJSCIE = os.path.join(KATALOG_REPO, 'public', 'assets', 'planety', 'solar', 'uranus', 'uranus_hf_color.jpg')
PODGLAD = os.path.join(KATALOG_REPO, '.tmp', 'planety', 'uran')
UA = wczytaj_json_z_js(os.path.join(KATALOG_REPO, 'src', 'data', 'uranAtmosfera.js'), 'URAN_ATM')
D2R = math.pi / 180.0
FLAT2 = (UA['radiusPolarKm'] / UA['radiusEqKm']) ** 2
LATA = ('2021a', '2022a', '2023a', '2024a')
KROK = 0.1
SIATKA = np.arange(-90 + KROK / 2, 90, KROK)

# Barwa średnia planety (sRGB): blady niebiesko-zielony (Irwin i in. 2024, barwa odtworzona z widm), ciemniejszy i bardziej nasycony,
# niż ma wyjść na ekranie, bo tonemapping gry jasne barwy bieli.
BAZA = kolor('#74b4bd')
# Ile prawdziwego kontrastu kanału trafia do mapy: czerwień ma go naprawdę ±25%, zieleń i błękit po kilka procent.
MOC_KANALU = np.array([1.15, 1.7, 1.0])


# ── Profil z OPAL ──────────────────────────────────────────────────────────────
def wczytaj_fits(sciezka):
    """Mapa FITS (jeden obraz float32, bez astropy)."""
    b = open(sciezka, 'rb').read()
    h, i = {}, 0
    while True:
        k = b[i:i + 80].decode('latin1')
        i += 80
        if k.startswith('END'):
            break
        if k[8:9] == '=':
            h[k[:8].strip()] = k[10:].split('/')[0].strip()
    i = (i + 2879) // 2880 * 2880
    n1, n2 = int(h['NAXIS1']), int(h['NAXIS2'])
    return np.frombuffer(b, dtype='>f4', count=n1 * n2, offset=i).reshape(n2, n1).astype(np.float64)


def profil(filtr, od=-6.0):
    """Mediana wierszy ze wszystkich lat względem średniej planety, w szerokości planetocentrycznej; na południe od `od` NaN."""
    lata = []
    for rok in LATA:
        a = wczytaj_fits(os.path.join(DANE, f'{rok}_{filtr}.fits'))[:, :720]     # wiersz 0 = biegun płn., co 0,5°
        lat = 90.0 - np.arange(a.shape[0]) * 0.5
        latc = np.degrees(np.arctan(np.tan(np.radians(np.clip(lat, -89.99, 89.99))) * FLAT2))
        ok = latc > od
        p = np.interp(SIATKA, latc[ok][::-1], np.median(a[ok], axis=1)[::-1], left=np.nan)
        lata.append(p / np.nanmean(p[SIATKA > 0]))
    return np.nanmean(lata, axis=0)


def gladki(p, sigma):
    return ndimage.gaussian_filter1d(p, sigma / KROK, mode='nearest')


def barwy_pasow():
    """Mnożnik barwy pasów [szerokość, rgb]: OPAL na północ od 6° S (dalej brzeg tarczy psuje jasność), dalej półkula odtworzona."""
    lat = SIATKA
    rgb = np.stack([profil(f) for f in ('f657n', 'f547m', 'f467m')], 1)
    drobne = profil('f845m')
    dane = ~np.isnan(rgb[:, 0])
    i0 = np.argmax(dane)
    for c in range(3):
        rgb[~dane, c] = rgb[i0, c]
    drobne[~dane] = drobne[i0]
    war = 1 + (np.stack([gladki(rgb[:, c], 0.5) for c in range(3)], 1) - 1) * MOC_KANALU
    pasma = np.clip((gladki(drobne, 0.5) / gladki(drobne, 5.0) - 1) * 1.1, -0.12, 0.12)
    # czapa jaśnieje od 44° N, tuż pod nią ciemniejszy kołnierz; w głębi czapy drugi, słaby pierścień i ciepły środek
    b = lambda c, s: np.exp(-((lat - c) / s) ** 2)
    pasma += -0.075 * b(UA['cap']['collar'], 3.4) - 0.045 * b(8.0, 2.6) + 0.03 * b(1.0, 4.0) + 0.022 * b(20.0, 4.5)
    for c in (48.0, 50.4, 52.8):
        pasma += 0.022 * b(c, 0.7)
    pasma += -0.035 * b(79.0, 2.2) + 0.03 * b(86.0, 3.0)
    # południe: jasny kołnierz 45° S, na zewnątrz ciemniej, wokół bieguna współśrodkowe pasy
    pasma += 0.075 * b(-45.0, 3.0) - 0.05 * b(-37.0, 3.5) - 0.03 * b(-24.0, 5.0) - 0.05 * b(-56.0, 5.0) + 0.03 * b(-66.0, 2.6) - 0.03 * b(-74.0, 3.0)
    rng = np.random.default_rng(31)
    syn = gladki(rng.normal(0, 1, len(lat)), 0.45) / gladki(np.ones(len(lat)), 0.45)
    pasma += 0.016 * syn / np.abs(syn).max() * 2
    pld = smoothstep(-34.0, -52.0, lat)
    war = war * (1 + 1.45 * pasma)[:, None]                       # tonemapping spłaszcza też kontrast
    war *= 1 + pld[:, None] * np.array([0.13, 0.03, 0.0])          # czapa płd. też jest mniej turkusowa niż równik
    war *= 1 + smoothstep(36.0, 60.0, lat)[:, None] * np.array([0.13, 0.08, 0.12])
    return war.astype(np.float32)


# ── Przepływ ───────────────────────────────────────────────────────────────────
def wiatr(lat):
    w = np.asarray(UA['wind'], dtype=np.float64)
    return np.interp((np.clip(lat, -90, 90) + 90) / UA['windStepDeg'], np.arange(len(w)), w)


def scinanie(lat):
    g = np.linspace(-90, 90, 3601)
    s = ndimage.gaussian_filter1d(np.abs(np.gradient(wiatr(g), g)), 20)
    return np.interp(lat, g, s / s.max()).astype(np.float32)


def kier(lat, lon, a, b):
    la, lo = lat * D2R, lon * D2R
    cl = np.cos(la)
    return (cl * np.cos(lo) * a).astype(np.float32), (cl * np.sin(lo) * a).astype(np.float32), (np.sin(la) * b).astype(np.float32)


def kier3(lat, lon, a):
    """Kierunek na kuli × a: szum jednakowy we wszystkich kierunkach."""
    return kier(lat, lon, a, a)


def psi(lat, lon, z):
    return fbm3(*kier(lat, lon, 5.0, 13.0), 1.0, 3, z) + 0.10 * fbm3(*kier(lat, lon, 16.0, 34.0), 1.0, 2, z + 5)


def przesuniecia(Wc, ziarno):
    """Położenie źródłowe po cofnięciu wzdłuż pola bezźródłowego: włókna zwijają się jak w płynie."""
    Hc = Wc // 2
    la0 = (90.0 - (np.arange(Hc) + 0.5) / Hc * 180.0)[:, None] * np.ones((1, Wc))
    lo0 = np.ones((Hc, 1)) * ((np.arange(Wc) + 0.5) / Wc * 360.0)[None, :]
    amp = (0.22 + 0.75 * scinanie(la0)) * smoothstep(84.0, 70.0, np.abs(la0))
    la, lo, e = la0.copy(), lo0.copy(), 0.06
    for _ in range(8):
        cl = np.maximum(np.cos(la * D2R), 0.1)
        p0 = psi(la, lo, ziarno)
        dy = (psi(la + e, lo, ziarno) - p0) / e
        dx = (psi(la, lo + e / cl, ziarno) - p0) / e
        la = np.clip(la + amp * dx, -89.9, 89.9)
        lo = lo - amp * dy / cl
    return (la - la0).astype(np.float32), ((lo - lo0 + 180) % 360 - 180).astype(np.float32)


def powieksz(a, W, H, j0, j1):
    """Dwuliniowo z zawinięciem w długości, tylko wiersze [j0, j1)."""
    Hc, Wc = a.shape
    y = (np.arange(j0, j1) + 0.5) / H * Hc - 0.5
    x = (np.arange(W) + 0.5) / W * Wc - 0.5
    pad = np.concatenate([a[:, -1:], a, a[:, :1]], axis=1)
    return ndimage.map_coordinates(pad, np.meshgrid(np.clip(y, 0, Hc - 1), x + 1, indexing='ij'), order=1, mode='nearest').astype(np.float32)


def _start(d):
    globals().update(d)


def pas(zakres):
    """Barwa (liniowo) wierszy [j0, j1)."""
    j0, j1 = zakres
    W, H, Z = _W, _H, _Z
    lat = (90.0 - (np.arange(j0, j1) + 0.5) / H * 180.0)[:, None] * np.ones((1, W))
    lon = np.ones((j1 - j0, 1)) * ((np.arange(W) + 0.5) / W * 360.0)[None, :]
    dla, dlo = powieksz(_DLA, W, H, j0, j1), powieksz(_DLO, W, H, j0, j1)
    latw = np.clip(lat + dla, -89.99, 89.99)
    lonw = lon + dlo
    sh = scinanie(lat)

    # fala girlandowa i wstęga przy równiku wyginają pasy
    fw = UA['waves']
    fr = fbm3(*kier(lat, lon, 2.0, 2.0), 1.0, 2, Z + 41)
    faza = fw['count'] * lon * D2R + 5.0 * fr
    girlanda = np.abs(np.sin(faza * 0.5)) * 2 - 1
    latw = latw + fw['amp'] * girlanda * np.exp(-((lat - fw['scallopLat']) / 2.6) ** 2)
    fal = (fbm3(*kier(latw, lonw, 1.8, 6.0), 1.0, 3, Z) - 0.5) * 2
    # granice pasów wyginają się szeroko i miękko; pełne przesunięcie włókien dawało schodki jak poziomice
    latb = np.clip(lat + 0.22 * dla + (latw - lat - dla) + fal * 1.1 * smoothstep(80.0, 66.0, np.abs(lat)), -89.95, 89.95)

    war = np.stack([np.interp(latb, SIATKA, _PASY[:, c]) for c in range(3)], -1).astype(np.float32)
    # smugi wzdłuż równoleżników w położeniu źródłowym i szerokie, ledwo widoczne plamy mgły
    s1 = fbm3(*kier(latw, lonw, 5.0, 85.0), 1.0, 4, Z + 21) - 0.5
    s2 = fbm3(*kier(latw, lonw, 17.0, 300.0), 1.0, 3, Z + 22) - 0.5
    s3 = fbm3(*kier(latw, lonw, 2.6, 9.0), 1.0, 3, Z + 23) - 0.5
    jas = 1 + (0.19 * s1 + 0.10 * s2) * (0.75 + 0.5 * sh) * (1 - 0.75 * smoothstep(46.0, 66.0, np.abs(lat))) + 0.10 * s3
    wst = fw['ribbonLat'] + 0.7 * np.sin(faza + 1.1)
    jas -= 0.05 * np.exp(-((lat - wst) / 0.55) ** 2) * (0.5 + fr)

    # czapa płn.: pole drobnych chmur jak cumulusy (600–700 km, ok. 1,5°), gęstsze ku 60°, i spirala przy biegunie
    cz = smoothstep(52.0, 60.0, lat)
    puch = None
    if cz.max() > 0:
        k2 = fbm3(*kier3(lat, lon, 170.0), 1.0, 4, Z + 52) - 0.5
        k3 = fbm3(*kier(lat, lon, 4.0, 16.0), 1.0, 3, Z + 53)                 # skupiska w łukach wzdłuż równoleżników
        k4 = fbm3(*kier(lat, lon, 11.0, 26.0), 1.0, 2, Z + 55)                # jasność skupiska
        k1 = fbm3(*kier(lat, lon, 30.0, 62.0), 1.0, 2, Z + 51)                # kłęby 600–1500 km
        k5 = fbm3(*kier(lat, lon, 78.0, 150.0), 1.0, 2, Z + 56)               # drobnica
        gdzie = smoothstep(0.44, 0.70, k3)
        duze = smoothstep(0.60, 0.92, k1 + 0.55 * k2 + 0.10 * (gdzie - 0.5))
        male = smoothstep(0.66, 0.95, k5 + 0.45 * k2)
        puch = cz * gdzie * (0.35 + 0.9 * smoothstep(0.35, 0.7, k4)) * (duze + 0.55 * male * (1 - duze)) * smoothstep(3.0, 9.0, 90 - lat)
        jas -= cz * 0.03 * smoothstep(0.5, 0.25, k1)
        ro = 90.0 - lat
        lnr = np.log(np.maximum(ro, 0.3))
        kat = lon * D2R - 1.3 * lnr
        spi = fbm3((np.cos(kat) * 1.8).astype(np.float32), (np.sin(kat) * 1.8).astype(np.float32), (lnr * 5.0).astype(np.float32), 1.0, 4, Z + 54) - 0.5
        jas += 0.16 * spi * smoothstep(22.0, 12.0, ro) * smoothstep(0.2, 2.0, ro)
        jas += 0.05 * np.exp(-((ro - 2.6) / 0.9) ** 2) - 0.06 * np.exp(-(ro / 1.5) ** 2)
    # czapa płd.: współśrodkowe smugi
    cs = smoothstep(-58.0, -70.0, lat)
    if cs.max() > 0:
        jas += cs * 0.10 * (fbm3(*kier(latw, lonw, 4.0, 130.0), 1.0, 3, Z + 61) - 0.5)
    col = _BAZA * war * jas[..., None]
    biel = np.zeros_like(jas)                       # krycie białych chmur (druga mapa)
    if puch is not None:
        biel = np.maximum(biel, 0.8 * np.clip(puch, 0, 1))
        col = col + (_BIEL - col) * (0.50 * np.clip(puch, 0, 1))[..., None]

    # wiry: ciemna plama z jasnym towarzyszem na skraju, „Berg” jasny
    for v in UA['vortices']:
        X = ((lon - v['u'] + 180) % 360 - 180) / v['a']
        Y = (lat - v['lat']) / v['b']
        r = np.sqrt(X * X + Y * Y)
        if r.min() > 2.2:
            continue
        a = np.arctan2(Y, X) + v['sense'] * 2.6 * np.clip(1 - r, 0, 1)
        wl = fbm3((np.cos(a) * r * 2.4).astype(np.float32), (np.sin(a) * r * 2.4).astype(np.float32), (r * 2).astype(np.float32), 1.0, 4, int(v['u']))
        jasny = v['id'] == 'Berg'
        wn = 1 - smoothstep(0.25, 1.15, r)
        if jasny:
            m = np.clip(wn * smoothstep(0.36, 0.72, wl) * 0.75, 0, 1)[..., None]
        else:
            col = col * (1 - np.array([0.30, 0.20, 0.13], dtype=np.float32) * (wn * (0.75 + 0.5 * wl))[..., None])
            strona = 1 if v['lat'] > 25 else -1
            sk = np.exp(-((r - 1.15) / 0.30) ** 2) * smoothstep(-0.1, 0.75, strona * Y / np.maximum(r, 0.2))
            pasmo = fbm3(*kier(latw, lonw, 40.0, 150.0), 1.0, 3, Z + 81)
            m = np.clip(sk * smoothstep(0.28, 0.72, 0.5 * wl + 0.5 * pasmo) * 0.75, 0, 1)[..., None]
        col = col * (1 - m) + _BIEL * m
        biel = np.maximum(biel, m[..., 0])

    # chmury metanu: poszarpane pasma w położeniu cofniętym z wiatrem, z cienkim ogonem
    for c in UA['clouds']:
        X = ((lon + 0.6 * dlo - c['u'] + 180) % 360 - 180) / c['a']
        Y = (lat + 0.6 * dla - c['lat'] - 0.25 * c['b'] * np.sin(X * 1.7)) / c['b']
        ogon = np.where(X > 0, 1.9, 1.0)
        r2 = (X / ogon) ** 2 + (Y * (1 + 0.35 * np.clip(X, 0, 3))) ** 2
        if r2.min() > 7:
            continue
        w1 = fbm3(*kier(latw, lonw, 34.0, 190.0), 1.0, 4, Z + 71)
        w2 = fbm3(*kier(lat, lon, 120.0, 260.0), 1.0, 3, Z + 72)
        m = np.clip(np.exp(-r2 * 0.9) * 1.45 + (w1 - 0.5) * 2.6 + (w2 - 0.5) * 0.9 - 0.55, 0, 1) * np.exp(-r2 * 0.35) + 0.16 * np.exp(-r2 * 0.6)
        m = (np.clip(m * 1.25, 0, 1) ** 1.2 * c['sila'] * 0.85)[..., None]
        col = col * (1 - m) + _BIEL * m
        biel = np.maximum(biel, m[..., 0])
    # cienkie pasma wzdłuż wiatru, skupione w płatach: z orbity niewidoczne, z bliska dają niebu nad pokrywą głębię
    platy = smoothstep(0.42, 0.68, fbm3(*kier(latw, lonw, 4.0, 14.0), 1.0, 3, Z + 91))
    nitki = smoothstep(0.50, 0.74, 0.6 * fbm3(*kier(latw, lonw, 11.0, 150.0), 1.0, 4, Z + 92) + 0.4 * fbm3(*kier(latw, lonw, 40.0, 420.0), 1.0, 3, Z + 93))
    biel = np.maximum(biel, 0.55 * platy * nitki * smoothstep(88.0, 80.0, np.abs(lat)))
    return np.concatenate([np.clip(col, 0, 1), np.clip(biel, 0, 1)[..., None]], -1).astype(np.float32)


def generuj(W, ziarno=11, procesy=6):
    t0, H = time.time(), W // 2
    dla, dlo = przesuniecia(min(W, 1024), ziarno + 3)
    d = dict(_W=W, _H=H, _Z=ziarno, _DLA=dla, _DLO=dlo, _PASY=barwy_pasow(), _BAZA=BAZA, _BIEL=kolor('#dff1f3'))
    with Pool(procesy, initializer=_start, initargs=(d,)) as p:
        rgb = np.concatenate(p.map(pas, list(pasy(H, max(32, H // 64))), chunksize=1))
    print(f'gotowe {W} × {H} ({time.time() - t0:.0f} s)')
    return rgb


def widok(srgb, os_lat, promien=460):
    """Kula z kamery nad szerokością `os_lat` (rzut równoległy, bez światła), do oceny."""
    H, W = srgb.shape[:2]
    c = (np.arange(promien * 2) + 0.5) / promien - 1
    X, Y = np.meshgrid(c, -c)
    z2 = 1 - X * X - Y * Y
    Zz = np.sqrt(np.maximum(z2, 0))
    s, k = math.sin(os_lat * D2R), math.cos(os_lat * D2R)
    lat = np.arcsin(np.clip(Y * k + Zz * s, -1, 1))
    lon = np.arctan2(X, Zz * k - Y * s)
    out = srgb[np.clip(((0.5 - lat / math.pi) * H).astype(int), 0, H - 1), np.mod(lon / (2 * math.pi) * W + W * 0.6, W).astype(int)].copy()
    out[z2 < 0] = 0
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--szer', type=int, default=2048)
    ap.add_argument('--do-gry', action='store_true', help='zapis do public/assets/planety/solar/uranus/')
    ap.add_argument('--chmury', action='store_true', help='zapis samej mapy krycia białych chmur do gry')
    ap.add_argument('--szer-gry', type=int, default=0, help='szerokość pliku gry (domyślnie jak --szer)')
    ap.add_argument('--ziarno', type=int, default=11)
    args = ap.parse_args()
    mapa = generuj(args.szer, args.ziarno)
    podglad(os.path.join(PODGLAD, 'uran-chmury.png'), mapa[..., 3], 2048)
    if args.chmury:
        zapisz_rgb(WYJSCIE.replace('color', 'chmury'), np.repeat(mapa[..., 3:], 3, axis=2), 90)
        print('zapis chmur, średnie krycie', float(mapa[..., 3].mean()))
        return
    srgb = lin_do_srgb(mapa[..., :3])
    podglad(os.path.join(PODGLAD, f'uran-{args.szer}.png'), srgb, 2048)
    podglad(os.path.join(PODGLAD, 'uran-kule.png'), np.concatenate([widok(srgb, 35), widok(srgb, 90), widok(srgb, -40)], 1), 2760)
    print('szew na południku zerowym:', float(np.abs(srgb[:, 0] - srgb[:, -1]).mean()), 'sąsiednie kolumny:', float(np.abs(srgb[:, 9] - srgb[:, 10]).mean()))
    if args.do_gry:
        # ziarno poniżej progu widzenia zamiast schodków 8 bitów w szerokich przejściach barwy
        zapisz_rgb(WYJSCIE, srgb + np.random.default_rng(1).uniform(-0.5, 0.5, srgb.shape).astype(np.float32) / 255, 92)
        print('zapis', WYJSCIE, os.path.getsize(WYJSCIE) // 1024, 'KB')


if __name__ == '__main__':
    main()
