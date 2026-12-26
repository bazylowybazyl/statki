# -*- coding: utf-8 -*-
"""Równiny lawy Luny i Merkurego z samego pomiaru wysokości (reguły bez map, `src/3d/planetaReguly/regolit.js`).

  .tmp/venv-planety/Scripts/python -I scripts/planety/morza-lawy.py [--cialo luna merkury] [--ocena]

Lawa zalała niecki do pewnego poziomu, więc morze to miejsce niższe niż ten poziom. Skrypt bierze z tabeli niżej przybliżone położenia mórz, szuka w nich
gładkiego gruntu w pomiarze (`<ciało>_lot.bin`) i zapisuje gładkie pole poziomu zalania. Brzeg morza rysuje dopiero reguła, porównując ten poziom z wysokością
punktu: idzie po stokach, omija góry i ma ostrość pomiaru. Żadna barwa nie jest tu czytana. `--ocena` porównuje wynik z dawną mapą, ale niczego z niej nie bierze.

Wyjście `<ciało>_cechy.bin` (gzip), 1024 × 512, wiersz 0 = biegun południowy, kolumna 0 = 180° W, po 4 bajty na komórkę:
  0–1  poziom zalania [m nad zerem pliku lotu], młodszy i starszy bajt
  2    waga morza 0…255 (0 = tu lawy nie ma, choćby było nisko)
  3    nierówność okolicy: √σ · 8, σ [m] to odchylenie od terenu wygładzonego do 18 km
"""
import argparse, gzip, math, os, sys, time
sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np  # noqa: E402
from scipy import ndimage as ndi  # noqa: E402
from wspolne import KATALOG_REPO  # noqa: E402

W, H, ZW, ZH = 2048, 1024, 8192, 4096
SOLAR = os.path.join(KATALOG_REPO, 'public', 'assets', 'planety', 'solar')
# (długość, szerokość, półosie [°], zapas nad gładkim dnem [m][, ile razy większa nierówność jeszcze uchodzi za gładką]). Duże morza mają grzbiety do 300 m, małe niecki są płaskie,
# ale okno pomiaru nierówności obejmuje już ich ściany, dlatego potrzebują luźniejszego progu.
LUNA = [(-24, 7, 27, 17, 170), (-57, 18, 21, 30, 200), (-48, -8, 17, 17, 200), (-16, 34, 21, 17, 260), (0, 57, 42, 6, 90), (18, 27, 12.5, 11, 260), (31, 8, 18, 15, 280, 1.4), (59, 17, 11, 8.5, 300), (51, -5, 12, 16, 260),
        (34.5, -15, 8, 7.5, 200), (-15, -20, 13, 12, 260), (-39, -24, 8.5, 8.5, 200), (-24, -10, 9, 8, 200), (4, 13, 7, 5.5, 230, 1.6), (-30, 7, 10, 10, 200), (0, 2, 7.5, 3.6, 40), (-9, 11, 7, 6, 300, 1.8), (-10, 4, 5, 5, 130, 1.3),
        (81, 57, 6, 5, 60, 1.6), (87, -2, 7, 8, 160), (86, 13, 9, 7, 250, 1.8), (68, 7, 6, 5, 250, 1.8), (65, 1, 4, 4, 150), (68, 22, 4, 5, 150), (93, -40, 17, 14, 0, 1.5), (-93.5, -19.5, 6, 6, 120), (148, 27, 6.5, 7, 260, 2.2), (164, -34, 7, 6, 120, 1.8),
        (129, -20.5, 3.4, 3.6, 260, 4), (-68, -5.5, 3.4, 3.6, 160, 2.5), (-9.3, 51.5, 3, 1.7, 160, 4), (-58, 52, 12, 6, 160), (38, 38, 13, 8, 160), (-30, -33, 9, 5, 150), (-152, -36, 8, 8, 60), (179, -38, 5, 4, 60), (173, -17, 2.5, 2.5, 120, 3), (-45, -41, 6, 5, 60), (-58, 34, 14, 10, 200), (-34, 45, 12, 6, 200)]
# Merkury: gładkie równiny północne, Caloris z obrzeżem i wnętrza wielkich basenów.
MERKURY = [(60, 70, 80, 13, 300), (-60, 72, 60, 11, 300), (20, 60, 40, 12, 260), (168, 31, 26, 26, 500), (140, 45, 25, 14, 260), (-165, 45, 18, 14, 260), (150, 5, 18, 14, 220), (88, -33, 9, 8, 300), (-124, -21, 8, 7, 300), (-164, -16, 6, 5, 250),
           (57.5, 27.6, 4, 4, 400), (119, 27, 3.5, 3.5, 400), (30, -13, 14, 8, 200), (-95, 15, 14, 12, 200), (-20, 30, 14, 12, 220), (-140, -32, 12, 9, 200)]
CIALA = dict(luna=('moons', 'luna', 1737.4, LUNA, 90), merkury=('mercury', 'mercury', 2439.4, MERKURY, 110))


def wysokosci(plik):
    b = np.frombuffer(gzip.open(plik).read(), np.uint8)
    n, N = 2048 * 1024, ZW * ZH
    k = (b[n:n + N].astype(np.int32) | b[n + N:].astype(np.int32) << 8).reshape(ZH, ZW)
    return 8 * np.cumsum(np.cumsum(np.where(k & 1, -((k + 1) >> 1), k >> 1), 0, dtype=np.int32), 1, dtype=np.int32).astype(np.float32)


def policz(ciało):
    kat, plik, R, tabela, gladko = CIALA[ciało]
    z = wysokosci(os.path.join(SOLAR, kat, plik + '_lot.bin')).reshape(H, 4, W, 4).mean((1, 3))
    px = math.pi * R / H
    lat, lon = (np.arange(H) + .5) / H * 180 - 90, (np.arange(W) + .5) / W * 360 - 180
    cl = np.maximum(np.cos(np.radians(lat)), 0.08)

    def rozmyj(a, km):                      # wzdłuż równoleżnika więcej komórek, bo są węższe
        b = ndi.gaussian_filter1d(a, km / px, axis=0, mode='nearest')
        for y0 in range(0, H, 32):
            b[y0:y0 + 32] = ndi.gaussian_filter1d(b[y0:y0 + 32], km / px / cl[y0:y0 + 32].mean(), axis=1, mode='wrap', truncate=3)
        return b
    szorst = np.sqrt(rozmyj((z - rozmyj(z, 18)) ** 2, 11))
    XL, YL = np.meshgrid(lon, lat)
    wewn, zapas, suma = np.zeros((H, W), np.float32), np.zeros((H, W), np.float32), np.full((H, W), 1e-6, np.float32)
    luz = np.ones((H, W), np.float32)
    for a, b, rx, ry, m, *l in tabela:
        w0 = np.abs(YL[:, 0] - b) < 1.5 * ry
        dx = ((XL[w0] - a + 540) % 360 - 180) * np.cos(math.radians(min(abs(b), 60))) / math.cos(math.radians(min(abs(b), 60)))
        w = np.clip((1.4 - np.hypot(dx / rx, (YL[w0] - b) / ry)) / 0.4, 0, 1).astype(np.float32)
        wewn[w0] = np.maximum(wewn[w0], w); zapas[w0] += w * m; suma[w0] += w
        if l: luz[w0] = np.where(w > 0, np.maximum(luz[w0], l[0]), luz[w0])
    zapas = zapas / suma
    gl = np.clip((gladko * luz - szorst) / (0.55 * gladko), 0, 1) * wewn
    # Poziom z najbliższej okolicy, a gdzie gładkiego jest mało, z coraz szerszej.
    poz, waga = np.zeros_like(z), np.zeros_like(z)
    for km in (22, 55, 110):
        g = rozmyj(gl, km); p = rozmyj(z * gl, km) / np.maximum(g, 1e-4); ile = np.clip((g - 0.1) / 0.2, 0, 1) * (1 - waga)
        poz += p * ile; waga += ile
    reszta = 1 - waga; poz = np.where(waga > 1e-3, poz / np.maximum(waga, 1e-3), z) + zapas
    # Poziom ma sięgać za brzeg morza, a waga gasnąć na skraju tabeli, więc urwanego brzegu nie widać.
    poz = rozmyj(poz * waga, 14) / np.maximum(rozmyj(waga, 14), 1e-3); m = np.clip(waga * wewn * 1.6, 0, 1)
    return z, poz, m, szorst


def main():
    ap = argparse.ArgumentParser(); ap.add_argument('--cialo', nargs='+', default=list(CIALA), choices=list(CIALA)); ap.add_argument('--ocena', action='store_true')
    a = ap.parse_args()
    for c in a.cialo:
        t0 = time.time(); kat, plik, *_ = CIALA[c]; z, poz, m, szorst = policz(c)
        d = lambda x: x.reshape(H // 2, 2, W // 2, 2).mean((1, 3))  # noqa: E731
        p16 = np.clip(np.round(d(poz)), 0, 65535).astype(np.uint16)
        dane = np.stack([p16 & 255, p16 >> 8, np.round(255 * d(m)), np.clip(np.round(8 * np.sqrt(d(szorst))), 0, 255)], -1).astype(np.uint8)
        wyj = os.path.join(SOLAR, kat, plik + '_cechy.bin')
        with open(wyj, 'wb') as f: f.write(gzip.compress(dane.tobytes(), 9, mtime=0))
        morze = (z < poz) & (m > 0.5)
        print(f'{c}: równiny lawy {100 * np.average(morze.mean(1), weights=np.cos(np.linspace(-np.pi / 2, np.pi / 2, H))):.1f}% kuli, {os.path.getsize(wyj) / 1e6:.2f} MB, {time.time() - t0:.1f} s')
        if a.ocena:
            from PIL import Image
            L = np.asarray(Image.open(os.path.join(KATALOG_REPO, f'.tmp/ml/ref/{c}-color.jpg')).convert('L')).astype(np.float32)[::-1]
            if c == 'luna':
                ciemne = (L < 118) & (np.abs(np.linspace(-90, 90, H))[:, None] < 69)
                print('  zgodność z ciemnymi miejscami dawnej mapy: IoU', round(float((morze & ciemne).sum() / (morze | ciemne).sum()), 3))
            Image.fromarray(np.stack([L * .7 + 80 * morze, L * .7, L * .7], -1)[::-1].clip(0, 255).astype(np.uint8)).save(f'.tmp/ml/{c}-morza.png')


if __name__ == '__main__':
    main()
