# -*- coding: utf-8 -*-
"""Mapy Neptuna gry (2026-12-23): główne piętro chmur i osobna warstwa wysokich chmur metanu.

Globalnej mapy Neptuna w dobrej jakości nie ma (Voyager 2 sfotografował jedną półkulę w ruchu, Hubble widzi pół stopnia na
piksel), więc mapy są SKŁADANE:
  • PASY: jasność z map Hubble'a programu OPAL (A. Simon, NASA GSFC; MAST HLSP doi:10.17909/T9G593), złożenia
    F467M / F547M / F657N z 2015 i 2018, mediana wiersza. Barwa z palety po szerokości: głęboki błękit zdjęć Voyagera 2
    (PIA01492, PIA00046). Prawdziwa planeta jest bledsza.
  • DETAL: przepływ. Wiry w pasach ścinania profilu wiatru (adwekcja polem bezźródłowym), opływ ciemnych plam po liniach prądu.
  • OBIEKTY z `src/data/neptunAtmosfera.js` (te same dane czyta gra): Wielka Ciemna Plama z chmurami na południowym brzegu
    (wzór: PIA00052), Mała Ciemna Plama z jasnym środkiem, Skuter, długie smugi wzdłuż równoleżników (wzór: PIA00058).
    Gęstość drobnych chmur w szerokości z map OPAL F845M (w tym filtrze widać tylko wysokie chmury).

Wynik w `public/assets/planety/solar/neptune/` (kolumna 0 = 180° W, wiersz 0 = biegun N, szerokość planetocentryczna):
  neptune_hf_color.jpg    główne piętro, sRGB
  neptune_hf_chmury.jpg   krycie wysokich chmur (szary, liniowo); cień i ruch liczy shader (src/3d/lodowyOlbrzym.tsl.js)

Dane (raz, `.tmp/neptun-dane/`, poza repo), adresy: docs/PLANETY-GENERATOR.md § Neptun.
  <venv>/Scripts/python -I scripts/planety/neptun.py [--szer 2048] [--do-gry] [--procesy 6]
"""
import argparse
import math
import os
import sys
import time
from concurrent.futures import ProcessPoolExecutor

import numpy as np
from PIL import Image
from scipy import ndimage

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from wspolne import (KATALOG_REPO, fbm3, kolor, lin_do_srgb, podglad, smoothstep, srgb_do_lin,  # noqa: E402
                     wczytaj_json_z_js, zapisz_rgb)

DANE = os.path.join(KATALOG_REPO, '.tmp', 'neptun-dane')
CEL = os.path.join(KATALOG_REPO, 'public', 'assets', 'planety', 'solar', 'neptune')
PODGLAD = os.path.join(KATALOG_REPO, '.tmp', 'planety', 'neptun')
NA = wczytaj_json_z_js(os.path.join(KATALOG_REPO, 'src', 'data', 'neptunAtmosfera.js'), 'NEPTUN_ATM')
WIRY = {w['id']: w for w in NA['wiry']}
WCP, MCP, SKUTER = WIRY['Wielka Ciemna Plama'], WIRY['Mała Ciemna Plama'], WIRY['Skuter']
D2R = math.pi / 180.0
FLAT2 = (NA['radiusPolarKm'] / NA['radiusEqKm']) ** 2
ZIARNO = 11

# Barwa głównego piętra po szerokości (sRGB): jasne średnie szerokości, ciemny pas 45–68° S, chłodniejszy biegun.
PALETA = [
    (-90, '#2f56b4'), (-80, '#2e54b6'), (-72, '#2a4dac'), (-66, '#2343a0'), (-58, '#1f3c96'), (-50, '#2443a4'),
    (-44, '#2f57c2'), (-36, '#396bd8'), (-26, '#3b70de'), (-14, '#3566d4'), (-4, '#2f5cc8'), (6, '#2e5ac6'),
    (16, '#3464d0'), (26, '#396cd6'), (34, '#3363c8'), (44, '#2a51b0'), (56, '#26499f'), (70, '#2a4ea4'), (90, '#3058b0'),
]


# ── Dane w szerokości ─────────────────────────────────────────────────────────
def opal(plik):
    a = np.asarray(Image.open(os.path.join(DANE, plik)).convert('RGB'), dtype=np.float32)
    graf = 90.0 - np.arange(a.shape[0]) * 180.0 / (a.shape[0] - 1)
    latc = np.degrees(np.arctan(np.tan(np.radians(np.clip(graf, -89.9, 89.9))) * FLAT2))
    return a, latc


def profile(siatka):
    """(jasność pasów względem tła, gęstość wysokich chmur 0…1) po szerokości planetocentrycznej."""
    pasy_, chm = [], []
    for rok in ('2015a', '2018a'):
        a, latc = opal(f'opal_{rok}.tif')
        # Czerwony i zielony kanał niosą pasy (metan), niebieski jest prawie płaski. Północ od 35° psuje brzeg tarczy.
        med = np.median(a[..., :2].mean(2), axis=1)
        p = np.interp(siatka, latc[::-1], med[::-1])
        krok = siatka[1] - siatka[0]
        tlo = ndimage.gaussian_filter1d(p, 9 / krok)
        pasy_.append((p / np.maximum(tlo, 1) - 1) * smoothstep(38, 28, siatka))
        b, latc = opal(f'opal_{rok}_845.tif')
        b = b[..., 0]
        chm.append(np.interp(siatka, latc[::-1], (np.percentile(b, 92, axis=1) / np.maximum(np.median(b, axis=1), 1) - 1)[::-1]))
    p, c = np.mean(pasy_, 0), np.max(chm, 0)
    c = ndimage.gaussian_filter1d(np.where(siatka > 48, 0.2, c), 20)
    return np.clip(p, -0.12, 0.12), np.clip(c / np.percentile(c, 97), 0, 1)


def wiatr(lat):
    w = np.asarray(NA['wind'])
    return np.interp((np.clip(lat, -90, 90) + 90) / NA['windStepDeg'], np.arange(len(w)), w)


# ── Szum na kuli i przepływ ───────────────────────────────────────────────────
def kier(lat, lon, a, b):
    """Szum rozciągnięty wzdłuż równoleżników: a razy na promień w długości (bez szwu), b w szerokości."""
    la, lo = lat * D2R, lon * D2R
    cl = np.cos(la)
    return (cl * np.cos(lo) * a).astype(np.float32), (cl * np.sin(lo) * a).astype(np.float32), (la * b).astype(np.float32)


def szum(lat, lon, a, b, okt, z):
    return fbm3(*kier(lat, lon, a, b), 1.0, okt, ZIARNO + z)


def adwekcja(lat, lon, amp, kroki=9):
    """Cofnięcie po polu bezźródłowym: granice pasów zwijają się jak w płynie."""
    la, lo, e = lat.astype(np.float64).copy(), lon.astype(np.float64).copy(), 0.06

    def psi(p, q):
        return szum(p, q, 6.0, 17.0, 3, 3) + 0.3 * szum(p, q, 18.0, 44.0, 2, 8)
    for _ in range(kroki):
        cl = np.maximum(np.cos(la * D2R), 0.1)
        p0 = psi(la, lo)
        dy, dx = (psi(la + e, lo) - p0) / e, (psi(la, lo + e / cl) - p0) / e
        la, lo = np.clip(la + amp * dx, -89.9, 89.9), lo - amp * dy / cl
    return la, lo


def wzgledem(w, lat, lon):
    """Położenie w układzie wiru: X, Y w półosiach (X na wschód), promień eliptyczny."""
    X = ((lon + 180.0 - w['u'] + 180.0) % 360.0 - 180.0) / w['a']
    Y = (lat - w['lat']) / w['b']
    return X.astype(np.float32), Y.astype(np.float32), np.sqrt(X * X + Y * Y).astype(np.float32)


# ── Główne piętro (pas wierszy) ───────────────────────────────────────────────
def pas_barwy(arg):
    j0, j1, W, H, siatka, prof, dl, dn = arg
    lat = (90.0 - (np.arange(j0, j1) + 0.5) / H * 180.0)[:, None] * np.ones((1, W))
    lon = np.ones((j1 - j0, 1)) * ((np.arange(W) + 0.5) / W * 360.0 - 180.0)[None, :]
    la, lo = lat + dl, lon + dn
    # Opływ plam: linie prądu wokół elipsy, więc pasy rozstępują się przed plamą i schodzą za nią.
    for w in (WCP, MCP):
        X, Y, r = wzgledem(w, lat, lon)
        zas = smoothstep(3.2, 1.2, r)
        la = la - w['b'] * Y / np.maximum(r * r, 1.0) * zas * 0.85
    la = la + (szum(lat, lon, 2.2, 6.0, 3, 0) - 0.5) * 3.0 * smoothstep(78, 66, np.abs(lat))
    la = np.clip(la, -89.95, 89.95)
    pts = np.array([p[0] for p in PALETA], dtype=np.float64)
    cols = np.stack([kolor(p[1]) for p in PALETA])
    col = np.stack([np.interp(la, pts, cols[:, c]) for c in range(3)], -1).astype(np.float32)
    # Pasy OPAL, drobne pasma i smugi mgły: mały kontrast, bo główne piętro przykrywa gruba mgła.
    m = 1 + 2.4 * np.interp(la, siatka, prof).astype(np.float32)
    m *= 1 + 0.10 * (szum(la, lo, 1.2, 46.0, 3, 21) - 0.5) + 0.16 * (szum(la, lo, 7.0, 130.0, 4, 22) - 0.5)
    m *= 1 + 0.13 * (szum(la, lo, 26.0, 420.0, 3, 23) - 0.5)
    # Komórki konwekcji na granicy ciemnego pasa i wokół plam.
    kom = szum(la, lo, 40.0, 90.0, 4, 24)
    m *= 1 + 0.14 * (kom - 0.5) * (0.35 + np.exp(-((lat + 46) / 7) ** 2) + np.exp(-((lat + 68) / 6) ** 2)).astype(np.float32)
    # Szerokie, spokojne pola jaśniejszej i ciemniejszej mgły, granat i lekki cyjan na przemian.
    pola = (szum(la, lo, 1.6, 9.0, 4, 26) - 0.5) + 0.8 * (szum(la, lo, 0.9, 24.0, 3, 27) - 0.5)
    m *= 1 + 0.42 * pola
    col = col * m[..., None] * np.stack([1 - 0.25 * pola, 1 + 0.40 * pola, 1 - 0.05 * pola], -1)

    # Ciemne plamy: rdzeń bez górnej mgły (głębszy, ciemniejszy widok), spiralne pasma, jasny cienki kołnierz.
    for w, barwa, ile, z in ((WCP, '#14246e', 0.86, 31), (MCP, '#152a78', 0.74, 41)):
        X, Y, r = wzgledem(w, lat, lon)
        blisko = r < 3.4
        if not blisko.any():
            continue
        kat = np.arctan2(Y, X)
        faza = kat + 1.7 * np.log(np.maximum(r, 0.30))       # bez wirka w samym środku: rdzeń obraca się w całości
        sp = fbm3((np.cos(faza) * 1.5).astype(np.float32), (np.sin(faza) * 1.5).astype(np.float32), r * 5.0 + 1.6 * szum(lat, lon, 9.0, 16.0, 3, z + 5), 1.0, 5, ZIARNO + z)
        # Obrys nieregularny: płaty dookoła i drobne zawinięcia pasm na brzegu.
        fal = r * (1 + 0.42 * (fbm3(np.cos(kat) * 1.5, np.sin(kat) * 1.5, r * 0.4, 1.0, 3, ZIARNO + z + 1) - 0.5)
                   + 0.30 * (fbm3((np.cos(faza) * 3.2).astype(np.float32), (np.sin(faza) * 3.2).astype(np.float32), r * 3.0, 1.0, 4, ZIARNO + z + 2) - 0.5))
        srodek = 1 - smoothstep(0.62, 1.06, fal)
        ciemno = ile * srodek * (0.52 + 0.92 * sp)
        # Ogon na zachód od Wielkiej Plamy: porwane strzępy ciemnego wnętrza.
        if w is WCP:
            og = np.exp(-((Y + 0.25 + 0.10 * X) / (0.42 + 0.05 * np.abs(X))) ** 2) * smoothstep(-0.6, -1.1, X) * smoothstep(-3.0, -1.2, X)
            ciemno = np.maximum(ciemno, 0.55 * og * smoothstep(0.30, 0.66, szum(la, lo, 9.0, 60.0, 4, 33)))
        ciemno = np.clip(ciemno, 0, 0.95)[..., None]
        col = col * (1 - ciemno) + kolor(barwa) * ciemno
        kol = np.exp(-((fal - 1.16) / 0.10) ** 2) * (0.35 + 0.9 * sp)
        col = col * (1 + 0.16 * kol)[..., None]
        col = col * (1 + 0.75 * (sp - 0.5) * smoothstep(1.9, 0.5, r))[..., None]
    if blisko.any():     # Mała Plama ma pierścienie wokół jasnego środka
        X, Y, r = wzgledem(MCP, lat, lon)
        rf = r + 0.16 * (szum(lat, lon, 12.0, 26.0, 4, 46) - 0.5)
        col = col * (1 + 0.24 * np.cos(rf * 15.0) * np.exp(-((r - 0.72) / 0.40) ** 2))[..., None]
    return j0, col.astype(np.float32)


def gladka(p, n=8):
    """Łamana przez te same punkty bez załamań (Catmull-Rom)."""
    q = np.vstack([2 * p[0] - p[1], p, 2 * p[-1] - p[-2]])
    t = (np.arange(n) / n)[:, None]
    o = [0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t ** 2 + (3 * b - a - 3 * c + d) * t ** 3)
         for a, b, c, d in zip(q[:-3], q[1:-2], q[2:-1], q[3:])]
    return np.vstack([*o, p[-1:]])


# ── Wysokie chmury (pas wierszy) ──────────────────────────────────────────────
def wstega(lat, lon, punkty, szer, moc, z, dl_nici=0.9, gestosc=4.5, prog=0.0):
    """Chmura z włókien wzdłuż łamanej [(u, szerokość)…]. `szer` to półszerokość [°]; końce i brzegi rwą się na nici."""
    p = gladka(np.array(punkty, dtype=np.float64))
    c0 = math.cos(p[:, 1].mean() * D2R)
    x = ((lon + 180.0 - p[0, 0] + 180.0) % 360.0 - 180.0) * c0
    y = lat
    px, py = ((p[:, 0] - p[0, 0] + 180.0) % 360.0 - 180.0) * c0, p[:, 1]
    out = np.zeros(lat.shape, dtype=np.float32)
    m = (y > py.min() - 3 * szer) & (y < py.max() + 3 * szer) & (x > px.min() - 3 * szer) & (x < px.max() + 3 * szer)
    if not m.any():
        return out
    xx, yy = x[m], y[m]
    naj, ds, dd = np.full(xx.shape, 1e9), np.zeros(xx.shape), np.zeros(xx.shape)
    dlug = np.hypot(np.diff(px), np.diff(py))
    s0 = np.concatenate([[0], np.cumsum(dlug)])
    for i, L in enumerate(dlug):
        tx, ty = (px[i + 1] - px[i]) / L, (py[i + 1] - py[i]) / L
        t = np.clip((xx - px[i]) * tx + (yy - py[i]) * ty, 0, L)
        ex, ey = xx - px[i] - t * tx, yy - py[i] - t * ty
        d = np.hypot(ex, ey)
        bl = d < naj
        naj = np.where(bl, d, naj)
        ds, dd = np.where(bl, s0[i] + t, ds), np.where(bl, ey * tx - ex * ty, dd)
    S = s0[-1]
    f = np.float32
    zd = fbm3((ds * 0.16).astype(f), np.full(ds.shape, z * 1.7, f), np.zeros(ds.shape, f), 1.0, 3, z)
    # Chmura faluje w dużej i małej skali, więc włókna nie są równoległe.
    zw = fbm3((xx * 0.55 / szer ** 0.5).astype(f), (yy * 0.9 / szer ** 0.5).astype(f), np.full(ds.shape, z * 0.9, f), 1.0, 4, z + 5)
    d = dd / szer + (zd - 0.5) * 1.6 + (zw - 0.5) * 1.5
    k = np.clip(ds / S, 0, 1)
    k = np.clip(k + (zw - 0.5) * 0.28, 0, 1)
    gest = fbm3((ds * 0.55 / dl_nici).astype(f), (d * 0.8).astype(f), np.full(ds.shape, z * 2.3, f), 1.0, 4, z + 6)
    env = np.exp(-(d * 1.05) ** 2) * smoothstep(0.0, 0.42, k) * smoothstep(1.0, 0.50, k) * smoothstep(0.22, 0.60, gest + 0.35 * prog)
    # Włókna: długie wzdłuż chmury, cienkie w poprzek, lekko skośne. Trzy skale, od wiązek po pojedyncze nici.
    sx, sy = (ds / dl_nici).astype(f), (dd / szer * gestosc + ds * 0.10 + (zw - 0.5) * 5.0).astype(f)
    wiaz = fbm3(sx * 0.22, sy * 0.55, np.full(sx.shape, 3.1, f), 1.0, 3, z + 1)
    nic = fbm3(sx * 0.45, sy * 1.9, np.full(sx.shape, 7.7, f), 1.0, 4, z + 2)
    drob = fbm3(sx * 1.3, sy * 6.0, np.full(sx.shape, 1.3, f), 1.0, 3, z + 3)
    wl = 0.42 * wiaz + 0.38 * nic + 0.20 * drob
    rdzen = np.clip(env * 1.25 + prog, 0, 1)
    wl = smoothstep(0.66 - 0.34 * rdzen, 0.90 - 0.22 * rdzen, wl)
    gruba = wl * (0.20 + 0.95 * env) * smoothstep(0.02, 0.40, env)
    # Półprzezroczysty welon dookoła włókien, szerszy od nich i bez ostrego brzegu.
    welon = 0.30 * np.exp(-(d * 0.72) ** 2) * smoothstep(0.0, 0.30, k) * smoothstep(1.0, 0.62, k) * smoothstep(0.30, 0.72, 0.5 * gest + 0.5 * wiaz)
    out[m] = (moc * np.clip(1 - (1 - np.clip(gruba, 0, 1)) * (1 - welon), 0, 1)).astype(np.float32)
    return out


def w_plamie(w, *xy):
    return [(w['u'] + x * w['a'], w['lat'] + y * w['b']) for x, y in xy]


def lista_wsteg():
    """Chmury przy obiektach: ułożenie z PIA00052 (Wielka Plama) i PIA01142 (Mała Plama, Skuter)."""
    P, M, S = WCP, MCP, SKUTER
    out = [
        # jasny wał na południowym brzegu, z ogonem na zachód i drugą nitką poniżej
        (w_plamie(P, (-1.25, -1.30), (-0.80, -1.12), (-0.35, -0.98), (0.10, -0.92), (0.55, -0.80)), 1.9, 1.0, 101, 1.6, 5.0, 0.35),
        (w_plamie(P, (-0.95, -1.22), (-0.45, -1.08), (0.05, -1.02), (0.45, -0.98)), 1.1, 1.0, 104, 1.3, 4.0, 0.5),
        (w_plamie(P, (-0.55, -1.58), (-0.05, -1.48), (0.55, -1.42), (1.10, -1.38)), 0.45, 0.8, 108, 1.6, 3.0, 0.1),
        # hak przez zachodni brzeg do środka
        (w_plamie(P, (-1.12, -0.12), (-0.98, -0.34), (-0.78, -0.58), (-0.48, -0.78), (-0.20, -0.88)), 0.50, 1.0, 112, 1.0, 3.0, 0.4),
        # strzępy nad północno-zachodnim brzegiem
        (w_plamie(P, (-1.02, 0.52), (-0.72, 0.66), (-0.36, 0.78)), 0.7, 0.85, 116, 1.0, 3.5, 0.1),
        (w_plamie(P, (-1.45, 0.06), (-1.20, 0.14), (-0.98, 0.20)), 0.5, 0.9, 120, 0.9, 3.0, 0.2),
        (w_plamie(P, (-0.50, 0.10), (-0.20, 0.20), (0.10, 0.28)), 1.1, 0.34, 124, 1.0, 4.5, -0.05),
        # szeroka blada wstęga od wschodniego brzegu, schodzi ku południu na 40° długości
        (w_plamie(P, (0.72, 0.42), (1.30, 0.46), (2.10, 0.34), (2.90, 0.10), (3.70, -0.22)), 1.6, 0.8, 128, 3.2, 6.0, 0.05),
        (w_plamie(P, (0.80, 0.10), (1.50, 0.12), (2.30, -0.04), (3.00, -0.30)), 0.9, 0.65, 132, 2.8, 4.5, 0.0),
        # Mała Plama: chmury wzniesione nad środkiem
        (w_plamie(M, (-0.24, 0.02), (0.0, 0.05), (0.24, -0.02)), 0.62, 1.0, 140, 0.8, 2.2, 0.7),
        (w_plamie(M, (-0.16, -0.16), (0.06, -0.12), (0.30, -0.18)), 0.45, 0.9, 144, 0.7, 2.2, 0.4),
        # Skuter: zwarta trójkątna chmura z kilku smug
        (w_plamie(S, (-0.70, -0.45), (0.0, -0.30), (0.75, -0.25)), 0.75, 1.0, 150, 1.1, 3.0, 0.6),
        (w_plamie(S, (-0.50, 0.25), (0.05, 0.20), (0.50, 0.10)), 0.55, 1.0, 154, 1.0, 2.6, 0.6),
        (w_plamie(S, (-1.10, -0.90), (-0.40, -0.70), (0.40, -0.60)), 0.35, 0.9, 158, 1.0, 2.2, 0.3),
    ]
    # Każda długa smuga to wiązka kilku cienkich pasm o różnych końcach.
    for i, (u, la, dl, sz, moc, kat) in enumerate(NA['smugi']):
        los = np.random.default_rng(900 + i)
        t, c = math.tan(kat * D2R), math.cos(la * D2R)
        for q in range(4):
            dq, uq = dl * los.uniform(0.45, 1.0), u + dl * los.uniform(-0.28, 0.28)
            lq = la + sz * (q - 1.5) * 0.75 + (uq - u) * c * t
            pts = [(uq + dq * k, lq + dq * k * c * t + 0.35 * sz * math.sin(4.0 * k + i + 0.6 * q)) for k in (-0.5, -0.25, 0, 0.25, 0.5)]
            out.append((pts, sz * los.uniform(0.22, 0.5), moc * los.uniform(0.55, 1.0), 200 + 31 * i + 5 * q, 3.2, 3.0, 0.0))
    return out


def pas_chmur(arg):
    j0, j1, W, H, siatka, gest = arg
    lat = (90.0 - (np.arange(j0, j1) + 0.5) / H * 180.0)[:, None] * np.ones((1, W))
    lon = np.ones((j1 - j0, 1)) * ((np.arange(W) + 0.5) / W * 360.0 - 180.0)[None, :]
    cov = np.zeros(lat.shape, dtype=np.float32)
    g0 = lat[-1, 0], lat[0, 0]
    for pts, sz, moc, z, dn, gs, prog in lista_wsteg():
        ys = [p[1] for p in pts]
        if max(ys) + 3 * sz < g0[0] or min(ys) - 3 * sz > g0[1]:
            continue
        cov = 1 - (1 - cov) * (1 - wstega(lat, lon, pts, sz, moc, z, dn, gs, prog))
    # Rzadkie drobne włókna w szerokościach, w których Hubble widzi wysokie chmury. Nad ciemnymi plamami ich nie ma.
    g = np.interp(lat, siatka, gest).astype(np.float32)
    lw = lat + (szum(lat, lon, 3.0, 5.0, 3, 71) - 0.5) * 3.0
    pola = smoothstep(0.52, 0.76, szum(lw, lon, 2.6, 15.0, 3, 72))
    nici = szum(lw, lon, 7.0, 330.0, 4, 73) * 0.65 + szum(lw, lon, 22.0, 1200.0, 3, 74) * 0.35
    drobne = 0.42 * g * pola * smoothstep(0.50, 0.80, nici)
    for w in (WCP, MCP):
        drobne = drobne * smoothstep(0.9, 1.3, wzgledem(w, lat, lon)[2])
    cov = 1 - (1 - cov) * (1 - drobne * smoothstep(82, 74, np.abs(lat)))
    return j0, cov.astype(np.float32)


def generuj(W, H, procesy):
    t0 = time.time()
    siatka = np.arange(-90, 90.01, 0.1)
    prof, gest = profile(siatka)
    print('chmury OPAL po szerokości:', ' '.join(f'{int(s)}:{g:.2f}' for s, g in zip(siatka[::150], gest[::150])))
    wc = 1024
    latc = (90.0 - (np.arange(wc // 2) + 0.5) / (wc // 2) * 180.0)[:, None] * np.ones((1, wc))
    lonc = np.ones((wc // 2, 1)) * ((np.arange(wc) + 0.5) / wc * 360.0 - 180.0)[None, :]
    g = np.linspace(-90, 90, 1801)
    sc = np.abs(np.gradient(wiatr(g), g))
    amp = (0.35 + 1.1 * np.interp(latc, g, sc / sc.max())) * smoothstep(80, 68, np.abs(latc))
    pamiec = os.path.join(PODGLAD, f'przeplyw-{ZIARNO}.npz')      # przepływ nie zależy od obiektów ani palety
    if os.path.exists(pamiec):
        la, lo = (np.load(pamiec)[k] for k in ('la', 'lo'))
    else:
        la, lo = adwekcja(latc, lonc, amp)
        os.makedirs(PODGLAD, exist_ok=True)
        np.savez(pamiec, la=la, lo=lo)

    def pelna(a):
        a = np.pad(a.astype(np.float32), ((2, 2), (2, 2)), mode='wrap')
        a[:2], a[-2:] = a[2], a[-3]
        y = (np.arange(H) + 0.5) * (wc // 2) / H - 0.5 + 2
        x = (np.arange(W) + 0.5) * wc / W - 0.5 + 2
        return a, y, x
    pl, y, x = pelna(la - latc)
    pn, _, _ = pelna(((lo - lonc) + 180) % 360 - 180)
    print(f'przepływ ({time.time() - t0:.0f} s)')
    krok = 64
    z1, z2 = [], []
    for j0 in range(0, H, krok):
        j1 = min(H, j0 + krok)
        wsp = np.meshgrid(y[j0:j1], x, indexing='ij')
        z1.append((j0, j1, W, H, siatka, prof, ndimage.map_coordinates(pl, wsp, order=3), ndimage.map_coordinates(pn, wsp, order=3)))
        z2.append((j0, j1, W, H, siatka, gest))
    rgb, cov = np.zeros((H, W, 3), np.float32), np.zeros((H, W), np.float32)
    with ProcessPoolExecutor(procesy) as ex:
        for j0, c in ex.map(pas_barwy, z1):
            rgb[j0:j0 + len(c)] = c
        print(f'barwa ({time.time() - t0:.0f} s)')
        for j0, c in ex.map(pas_chmur, z2):
            cov[j0:j0 + len(c)] = c
    print(f'chmury ({time.time() - t0:.0f} s), pokrycie {cov.mean():.3f}')
    return np.clip(rgb, 0, 1), cov


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--szer', type=int, default=2048)
    ap.add_argument('--do-gry', action='store_true')
    ap.add_argument('--procesy', type=int, default=6)
    a = ap.parse_args()
    W, H = a.szer, a.szer // 2
    rgb, cov = generuj(W, H, a.procesy)
    os.makedirs(PODGLAD, exist_ok=True)
    cel = CEL if a.do_gry else PODGLAD
    os.makedirs(cel, exist_ok=True)
    zapisz_rgb(os.path.join(cel, 'neptune_hf_color.jpg'), lin_do_srgb(rgb), 93)
    zapisz_rgb(os.path.join(cel, 'neptune_hf_chmury.jpg'), cov, 92)
    # Podgląd złożenia: chmury z cieniem przesuniętym ku wschodowi, jak je złoży shader.
    cien = np.roll(ndimage.gaussian_filter(cov, W / 4096), max(1, W // 700), axis=1)
    z = rgb * (1 - 0.45 * cien)[..., None]
    z = z * (1 - cov[..., None]) + kolor('#eef4ff') * cov[..., None]
    z = lin_do_srgb(z)
    podglad(os.path.join(PODGLAD, 'zlozenie.png'), z, 2048)
    for n, w, m in (('wcp', WCP, 2.6), ('mcp', MCP, 3.2), ('skuter', SKUTER, 4)):
        i0, i1 = [int((w['u'] + s * w['a'] * m) / 360 * W) for s in (-1, 1)]
        d = (i1 - i0) * 0.55 / 2
        jc = (90 - w['lat']) / 180 * H
        podglad(os.path.join(PODGLAD, f'{n}.png'), z[int(jc - d):int(jc + d), max(0, i0):i1], min(1400, i1 - max(0, i0)))


if __name__ == '__main__':
    main()
