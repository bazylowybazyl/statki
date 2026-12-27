"""Miasta i pola Marsa z wysokości MOLA i ziarna 11.

  .tmp/venv-planety/Scripts/python -I scripts/planety/tabele-marsa.py [--sprawdz]

Wejście to sam pomiar MOLA po przeliczeniu na siatkę 8192 × 4096,
z północą w pierwszym wierszu i 0° E pośrodku (mars.wczytaj_mola).
Tak jak w mars.py o założeniu miasta decyduje bliskość wody lub żyzna gleba.
Zachowujemy kolejność kandydatów i losowań, także przy wyznaczaniu pól.
"""
import argparse
import math
import sys
from pathlib import Path

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
import numpy as np  # noqa: E402
from scipy import ndimage as ndi  # noqa: E402
from mars import P, R_MARSA_KM  # noqa: E402
from wspolne import KATALOG_DANYCH, KATALOG_REPO, fbm3, kierunki, pasy, rozmyj_kula, smoothstep  # noqa: E402

W, H = 8192, 4096
KROK = 2 * math.pi * R_MARSA_KM / W
SZER = np.linspace(90, -90, H, dtype=np.float32)[:, None]


def zbiorniki(z):
    """Ocean i cieplejsze kratery o głębokości ponad 900 m i powierzchni co najmniej 900 km²."""
    ocean = z < P['poziom_morza']
    rozmiar = int(60 / KROK) | 1
    misy = ndi.grey_closing(z, size=(rozmiar, rozmiar), mode=('nearest', 'wrap'))
    misy -= z
    jeziora = (misy > 900) & (z < 0) & (np.abs(SZER) < 40) & ~ocean
    del misy
    for a, b in pasy(H, 128):
        miejsca = jeziora[a:b]
        if miejsca.any():
            xyz = [v[miejsca] for v in kierunki(W, H, a, b)]
            miejsca[miejsca] = fbm3(*xyz, 5, 3, 17) > 0.56
    numery, _ = ndi.label(ndi.binary_opening(jeziora))
    duze = np.bincount(numery.ravel()) >= (30 / KROK) ** 2
    duze[0] = False
    return ocean | duze[numery]


def kandydaci(z):
    woda = zbiorniki(z)
    # Same indeksy najbliższego zbiornika. Odległość i pozostałe liczby liczymy
    # pasami, żeby nie trzymać kilku dodatkowych siatek 8192 × 4096 naraz.
    y, x = ndi.distance_transform_edt(~woda, return_distances=False, return_indices=True)
    tlo = rozmyj_kula(z, 70 / KROK)
    miejsca = np.zeros((H, W), bool)
    for a, b in pasy(H, 128):
        szer = np.abs(SZER[a:b])
        if szer.min() >= 55:
            continue
        dx = x[a:b] - np.arange(W, dtype=np.int32)
        dy = y[a:b] - np.arange(a, b, dtype=np.int32)[:, None]
        km = np.sqrt(dx * dx + dy * dy).astype(np.float32) * KROK
        lad = ~woda[a:b] & (szer < 55)
        brzeg = (km < 220) & lad
        miejsca[a:b] = brzeg
        wilg = np.exp(-km / 650) * 0.75 + np.exp(-km / 120) * 0.35
        cieplo = smoothstep(58, 18, szer)
        wys = smoothstep(2500, -2500, z[a:b])
        spad = smoothstep(500, 150, np.abs(z[a:b] - tlo[a:b]))
        v = (wilg * 0.7 + cieplo * 0.35) * wys * (0.55 + 0.45 * spad) * cieplo
        # Szum jest w [0, 1]. Liczymy go tylko tam, gdzie może zmienić decyzję.
        kto = lad & ~brzeg & (v * 1.4 + 0.09 > 0.54999)
        if kto.any():
            xyz = [p[kto] for p in kierunki(W, H, a, b)]
            duzy = fbm3(*xyz, 7, 5, P['ziarno'])
            maly = fbm3(*xyz, 34, 4, P['ziarno'] + 3)
            miejsca[a:b][kto] = v[kto] * (0.6 + 0.8 * duzy) + (maly - 0.5) * 0.18 > 0.55
    return np.argwhere(miejsca)


def miasta(kand):
    rng = np.random.Generator(np.random.PCG64(P['ziarno']))
    wybrane = []
    for k in rng.choice(len(kand), size=P['miasta'] * 6, replace=False):
        j, i = kand[k]
        lat = 90 - (j + 0.5) / H * 180
        lon = (i + 0.5) / W * 360 - 180
        if any(math.hypot((lon - a) * math.cos(math.radians(lat)), lat - b) < 7 for a, b, _ in wybrane):
            continue
        wybrane.append((lon, lat, rng.uniform(0.35, 1)))
        if len(wybrane) == P['miasta']:
            break
    if len(wybrane) != P['miasta']:
        raise ValueError(f'Za mało miast na Marsie ({len(wybrane)})')
    return [(lon, lat, 18 + 40 * b, b, rng.uniform(0, math.pi), rng.uniform(6, 10)) for lon, lat, b in wybrane]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--pomiar', type=Path, default=Path(KATALOG_DANYCH) / 'mola' / 'mola_8192.npy')
    parser.add_argument('--sprawdz', action='store_true', help='Porównaj z tabelą w grze bez zapisu.')
    args = parser.parse_args()
    z = np.load(args.pomiar, mmap_mode='r')
    if z.shape != (H, W) or z.dtype != np.float32:
        raise ValueError('Potrzebny pomiar wysokości MOLA 8192 × 4096 w metrach, float32')
    kand = kandydaci(z)
    tabela = miasta(kand)
    tekst = """// Mars w trakcie terraformacji. Plik generuje scripts/planety/tabele-marsa.py z pomiaru MOLA i ziarna 11.
// [długość E (°), szerokość N (°), promień (km), wielkość, obrót pól od wschodu ku północy (rad), odstęp pól (km)]
export const MIASTA = [
"""
    tekst += ',\n'.join('  [' + ', '.join(str(round(float(x), 6)) for x in row) + ']' for row in tabela)
    tekst += '\n];\n'
    sciezka = Path(KATALOG_REPO) / 'src' / 'data' / 'marsOsady.js'
    if args.sprawdz:
        if sciezka.read_text(encoding='utf-8') != tekst:
            raise SystemExit('Tabela miast różni się od wyniku generatora')
    else:
        sciezka.write_text(tekst, encoding='utf-8', newline='\n')
    print(f'{len(kand)} miejsc, {len(tabela)} miast na Marsie')


if __name__ == '__main__':
    main()
