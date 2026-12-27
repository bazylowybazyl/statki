# -*- coding: utf-8 -*-
"""Rzeźba Marsa z pomiaru MOLA i 127 miejsc z poziomami jezior.

  .tmp/venv-planety/Scripts/python -I scripts/planety/mars-rzezba.py [--sprawdz]

Wejście to .tmp/planety-dane/mola/mola_8192.npy (wysokości MOLA w metrach, układ
mars.wczytaj_mola). Wyjście to public/assets/planety/solar/mars/mars_rzezba.bin
(gzip). Opcja --sprawdz porównuje każdy bajt po rozpakowaniu bez zapisu pliku.

  1. Uint16 LE, 2048 × 1024 — lustra jezior [m nad oceanem], 0 = brak,
  2. bajty młodsze i 3. bajty starsze drugich różnic współczynników krzywej
     sklejanej 8192 × 4096. Wiersz 0 na południu, kolumna 0 przy 180° W.

Krzywa sklejana przechodząca przez pomiar ma ciągłą krzywiznę. Gra składa
16 współczynników wokół punktu (rzezbaPomiaru.js). Zapis co 8 m, powyżej
22 km co 16 m, mieści się dokładnie w half float z przesunięciem BIAS.
Głębię oceanu poniżej −120 m niesie zgrubna siatka mars_lot.bin.
"""
import argparse
import gzip
from pathlib import Path

import numpy as np
from scipy import ndimage as ndi

ROOT = Path(__file__).resolve().parents[2]
PLIK = ROOT / 'public/assets/planety/solar/mars/mars_rzezba.bin'
W, H, W0, H0 = 8192, 4096, 2048, 1024
MORZE, DNO, BIAS = -3900.0, -120.0, 6000
SPADEK_WPLYWU = 200  # m na skraju jeziora, jak w rzezbaPomiaru.js

# Niecki świata gry. Każdy wpis to jeden punkt dna (kolumna i wiersz MOLA
# po odwróceniu na południe) i poziom wody nad oceanem w metrach. Ułamki
# zachowują brzeg na płytkich półkach przed zaokrągleniem do metra w fizyce.
# Kolejność rozstrzyga pierwszeństwo, gdy dwa jeziora mają bliskie brzegi.
NIECKI = [
    (2705, 1940, 3734), (2451, 1900, 730), (2396, 2014, 3810), (5572, 2824, 1700),
    (2121, 1943, 3824), (2040, 1900, 3879), (5487, 2819, 2069.05), (534, 1723, 3836),
    (5616, 1543, 2974), (2273, 2030, 3064), (1020, 2940, 2703), (463, 1947, 1129),
    (593, 1787, 3383), (5153, 2957, 1982), (5098, 1255, 3802), (2981, 1213, 3795),
    (6717, 2045, 3872), (6260, 2016, 3861), (4121, 1834, 2576.75), (4056, 2587, 1516),
    (6364, 2116, 3146.95), (3849, 2604, 1425), (5390, 1402, 1490), (4859, 2524, 2638),
    (5392, 2000, 3879.05), (6455, 2130, 2256.95), (2613, 1738, 1329), (5809, 1724, 3880),
    (5461, 1542, 3240), (4724, 2318, 3280), (4011, 1870, 2726), (3000, 1279, 3855),
    (4776, 2075, 3877.75), (467, 1865, 2061), (3647, 2200, 182.25), (5607, 1425, 1437),
    (5042, 1209, 3811), (4381, 2807, 1585.05), (3258, 1428, 3791), (2829, 2888, 1659),
    (3199, 2012, 2522), (3280, 1984, 2546.9), (3773, 2583, 1296), (5582, 1499, 3297),
    (6430, 2244, 1926), (7809, 1286, 3844.1), (4634, 2311, 2134.95), (3036, 1199, 3875),
    (3612, 2311, 1706), (5796, 2609, 3805), (7407, 1342, 3875), (3113, 2021, 2702),
    (4216, 2641, 1125), (4068, 2680, 1194), (3272, 1353, 2927.95), (2875, 2845, 989),
    (5493, 1414, 1856), (3919, 2649, 1034), (5650, 1457, 2151), (5621, 1478, 2683),
    (4177, 1774, 2920), (4084, 1852, 2652), (7295, 1315, 3883), (3438, 2236, 915.6),
    (6485, 2326, 1837), (4956, 2540, 2845.51), (586, 1735, 3875), (4746, 2106, 3361.2),
    (5213, 1342, 3270.8), (3285, 1406, 2755), (5815, 2566, 3195), (5769, 1698, 3729),
    (4375, 2843, 1088), (4141, 2668, 1150), (4215, 1930, 2654), (3090, 1206, 3830),
    (5602, 1607, 3012), (6362, 2169, 2613), (4678, 2380, 2867), (4022, 2761, 1057),
    (7269, 1227, 3898), (3090, 2209, 1990.75), (5520, 2788, 2482), (5326, 2892, 3341),
    (5518, 1621, 3860), (4293, 2791, 1269), (4428, 2877, 450), (4372, 1963, 2908),
    (5770, 2631, 3897), (5349, 2891, 2950), (387, 1878, 1357), (3046, 1262, 3873),
    (6440, 2284, 2744), (4778, 1969, 3878), (4152, 1882, 2400), (6333, 2064, 3873),
    (5588, 1532, 3041), (4917, 2481, 2714), (3235, 2143, 1380.75), (3533, 2277, 177.8),
    (4079, 2802, 1033), (4065, 1758, 2408), (3971, 1784, 2137), (7943, 1373, 3890.9),
    (3968, 2764, 783), (4233, 2667, 1148), (3046, 1180, 3681), (3033, 1353, 3843),
    (7043, 1197, 3795), (3110, 2148, 2378), (3997, 2766, 778), (5256, 2913, 2381),
    (6431, 2082, 2607), (6522, 2136, 2500), (5831, 1676, 3893.2), (5948, 2100, 3687.1),
    (5927, 2109, 3740), (5906, 2098, 3745), (6392, 2058, 3253), (6290, 2108, 3568),
    (5786, 2557, 3324), (2500, 1741, 829.9), (5517, 1509, 3658.2), (5573, 1450, 2038),
    (6378, 2152, 1928), (6497, 2306, 2338), (3237, 1928, 1235),
]


def jeziora(z):
    poziomy = np.zeros((H0, W0), '<u2')
    woda = np.zeros((H, W), bool)
    pasy = []
    # Wszystkie niecki mieszczą się w oknie i są daleko od szwu 180°.
    r = 160
    for x, y, poziom in NIECKI:
        okno = z[y-r:y+r+1, x-r:x+r+1] - MORZE
        if okno.shape != (2*r+1, 2*r+1) or okno[r, r] >= poziom:
            raise ValueError(f'Nieprawidłowy punkt dna przy {x}, {y}')
        # Zalewamy tylko tę nieckę, do której należy punkt. Przez styk
        # narożników woda się nie przelewa (domyślne cztery kierunki).
        obszary, _ = ndi.label(okno < poziom)
        a, b = np.nonzero(obszary == obszary[r, r])
        if min(a.min(), b.min()) == 0 or max(a.max(), b.max()) == 2*r:
            raise ValueError(f'Niecka przy {x}, {y} nie domyka się')
        a += y - r
        b += x - r
        woda[a, b] = True
        lustro = round(poziom)
        komorki = set(zip(a // 4, b // 4))
        obok = {(j+dy, i+dx) for j, i in komorki for dy in (-1, 0, 1) for dx in (-1, 0, 1)}
        if any(poziomy[j, i] not in (0, lustro) for j, i in obok):
            raise ValueError(f'Styk różnych luster przy {x}, {y}')
        poziomy[a // 4, b // 4] = lustro
        pasy.append((lustro, sorted(obok - komorki)))

    # Wokół lustra pas jednej komórki wygasza wpływ jeziora na suchym brzegu.
    # Silnik bierze maksimum czterech sąsiadów, więc pomiędzy pasami zostają zera.
    for lustro, pas in pasy:
        for j, i in pas:
            otoczenie = poziomy[j-1:j+2, i-1:i+2]
            if ((otoczenie == 0) | (otoczenie == lustro)).all():
                poziomy[j, i] = lustro
    return poziomy, woda


def wysokosci(z, poziomy, woda):
    """Filtr wstępny krzywej sklejanej. Całą planetę trzymamy w jednej tablicy float64."""
    wsp = np.empty((H, W), np.float64)
    x = (np.arange(W) - 1.5) / 4
    ix = np.floor(x).astype(int)
    fx = (x - ix)[None, :]
    for start in range(0, H, 64):
        pas = slice(start, start + 64)
        h = z[pas] - MORZE
        y = np.clip((np.arange(pas.start, pas.stop) - 1.5) / 4, 0, H0 - 1)
        iy = np.floor(y).astype(int)
        fy = (y - iy)[:, None]
        rogi = [poziomy[np.minimum(iy + b, H0 - 1)[:, None], (ix + a) % W0] for b in (0, 1) for a in (0, 1)]
        wplyw = sum((r > 0) * wx * wy for r, wx, wy in zip(rogi, (1 - fx, fx, 1 - fx, fx), (1 - fy, 1 - fy, fy, fy)))
        lustra = np.maximum.reduce(rogi).astype(np.float32)
        t = np.clip(wplyw / 0.25, 0, 1)
        lustra -= (SPADEK_WPLYWU * (1 - t*t*(3 - 2*t))).astype(np.float32)
        # Zagłębienia oddzielone wałem zostają suche także po interpolacji lustra.
        niskie = (wplyw > 0) & ~woda[pas] & (h < lustra + 6)
        h[niskie] = lustra[niskie] + 6
        np.maximum(h, DNO, out=h)
        if pas.start == 0:
            h[0] = h[0].mean()
        if pas.stop == H:
            h[-1] = h[-1].mean()
        ndi.spline_filter1d(h, 3, axis=1, mode='grid-wrap', output=wsp[pas])
    # Drugi kierunek filtra potrzebuje całego południka.
    ndi.spline_filter1d(wsp, 3, axis=0, mode='nearest', output=wsp)
    return wsp


def zakoduj(wsp):
    dane = np.empty((2, H, W), np.uint8)
    poprzedni = np.zeros(W, np.int32)
    for start in range(0, H, 64):
        pas = slice(start, start + 64)
        h = wsp[pas] - BIAS
        krok = np.where(np.abs(h) < 16384, 8, 16)
        q = (np.round(h / krok) * krok).astype(np.int32)
        if not np.array_equal(q.astype(np.float16), q):
            raise ValueError('Współczynnik poza zakresem zapisu połówkowego')
        # Różnica względem płaszczyzny z trzech sąsiadów. Gra odwraca ją dwiema sumami.
        v = (q + BIAS) // 8
        r = v.copy()
        r[:, 1:] -= v[:, :-1]
        r[1:] -= r[:-1].copy()
        nastepny = v[-1].copy()
        nastepny[1:] -= v[-1, :-1]
        r[0] -= poprzedni
        poprzedni = nastepny
        kod = np.where(r < 0, -2*r - 1, 2*r)
        if kod.max() >= 65536:
            raise ValueError('Różnica nie mieści się w dwóch bajtach')
        dane[0, pas] = kod & 255
        dane[1, pas] = kod >> 8
    return dane


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--pomiar', type=Path, default=ROOT / '.tmp/planety-dane/mola/mola_8192.npy')
    parser.add_argument('--sprawdz', action='store_true', help='Porównaj z plikiem gry bez zapisu.')
    args = parser.parse_args()
    z = np.load(args.pomiar, mmap_mode='r')
    if z.shape != (H, W) or z.dtype != np.float32:
        raise ValueError('Potrzebny pomiar wysokości MOLA 8192 × 4096 w metrach, float32')
    z = z[::-1]
    poziomy, woda = jeziora(z)
    dane = zakoduj(wysokosci(z, poziomy, woda))
    if args.sprawdz:
        with gzip.open(PLIK, 'rb') as plik:
            for opis, czesc in (('lustra', poziomy), ('młodsze bajty', dane[0]), ('starsze bajty', dane[1])):
                if plik.read(czesc.nbytes) != czesc.tobytes():
                    raise SystemExit(f'Różnica w danych fizyki ({opis})')
            if plik.read(1):
                raise SystemExit('Dane poza końcem siatki')
        print(f'{len(NIECKI)} jezior, {poziomy.nbytes + dane.nbytes} bajtów zgodnych z plikiem gry')
    else:
        wynik = gzip.compress(poziomy.tobytes() + dane.tobytes(), compresslevel=9, mtime=0)
        PLIK.write_bytes(wynik)
        print(f'{len(NIECKI)} jezior, {len(wynik)} B')


if __name__ == '__main__':
    main()
