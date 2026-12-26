# -*- coding: utf-8 -*-
"""Położenia zakładów, osiedli i dróg Wenus z wysokości Magellana oraz ziarna 31.

  .tmp/venv-planety/Scripts/python -I scripts/planety/tabele-wenus.py

Wejście to wyłącznie .tmp/planety-dane/wenus/dem_2048.npz. Z wenus.py bierzemy
plan i sieć. Zachowujemy też kolejność losowania wymiarów i obrotów z generuj(),
żeby w tych samych miejscach znalazły się hale, zwały i osiedla przy drogach.
"""
import math
import sys
from importlib import import_module
from pathlib import Path

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
import numpy as np  # noqa: E402
import infrastruktura as inf  # noqa: E402
import wenus  # noqa: E402
from wspolne import KATALOG_DANYCH, kierunek_z_lonlat  # noqa: E402

tabele = import_module('tabele-regolitu')
R = wenus.R_WENUS_KM


def obok(lon, lat, kat, km):
    """Odwrotność układu wschód–północ w infrastruktura.okno."""
    szer = lat + math.degrees(km * math.sin(kat) / R)
    dl = math.degrees(km * math.cos(kat) / (R * math.cos(math.radians(szer))))
    return (lon + dl + 180) % 360 - 180, szer


def zaklady(pl, siec, rng):
    amunicja = [(*miejsce, rng.uniform(0, math.pi), rng.uniform(6, 9)) for miejsce in pl['amunicja']]

    # Przed obrotem pierwszej odkrywki wenus.py losuje trzy parametry na drogę
    # oraz jasność i barwę każdej lampy. Same lampy liczą teraz reguły w grze.
    for droga, klasa, _ in siec:
        punkty, _ = inf.probkuj(droga, (19, 14, 11, 8)[klasa], R)
        if len(punkty) >= 2:
            rng.random(3 + 2 * (len(punkty) - 1))

    odkrywki = []
    for lon, lat, r, krysztal in pl['kopalnie']:
        kat = rng.uniform(0, math.pi)
        ksztalt = rng.integers(3, 7) if krysztal else rng.uniform(1, 1.45)
        odkrywki.append((lon, lat, r, krysztal, kat, ksztalt))
        if not krysztal:
            # Kąt, odległość i promień każdego jęzora odpadów flotacji.
            rng.random(3 * (1 + rng.integers(0, 2)))

    huty, zuzel = [], []
    for lon, lat, elektronika in pl['huby']:
        b = 0.3 + 0.7 * rng.random() ** 1.5
        r = 60 + 90 * b if elektronika else 40 + 60 * b
        kat = rng.uniform(0, math.pi)
        odstep = rng.uniform(7, 11) if elektronika else rng.uniform(5, 8)
        huty.append((lon, lat, elektronika, r, kat, odstep))
        if elektronika:
            n = int(70 + 90 * b)
            lampy = n + n // 2
        else:
            strona = rng.uniform(0, 2 * math.pi)
            for _ in range(rng.integers(3, 7)):
                a = strona + rng.normal(0, 0.75)
                miejsce = obok(lon, lat, a, r * rng.uniform(0.8, 1.6))
                zuzel.append((*miejsce, r * rng.uniform(0.18, 0.5), a + rng.uniform(-1.2, 1.2), rng.uniform(1.2, 2)))
            lampy = int(6 + 10 * b) + int(15 + 20 * b)
        rng.random(3 * lampy)  # dwa losy rozrzutu i jeden jasności

    osiedla = []
    wezly = np.array([kierunek_z_lonlat(lo, la) for lo, la, _ in pl['huby']])
    for droga, klasa, _ in siec:
        if klasa < 1:
            continue
        krok = rng.uniform(220, 520) * (1 if klasa >= 2 else 1.8)
        punkty, _ = inf.probkuj(droga, krok, R)
        for p in punkty[1:]:
            if np.max(wezly @ p) > math.cos(170 / R) or rng.random() < 0.3:
                continue
            x, y, z = inf.rozrzut(p, 1, 60, rng, R)[0]
            r = rng.uniform(14, 32)
            osiedla.append((math.degrees(math.atan2(y, x)), math.degrees(math.asin(z)), r))
            rng.random(3 * int(14 + r * 1.8) + 1)  # lampy osiedla i światło w środku
    return huty, odkrywki, amunicja, zuzel, osiedla


def main():
    dem = Path(KATALOG_DANYCH) / 'wenus' / f'dem_{wenus.A_W}.npz'
    if not dem.is_file():
        raise FileNotFoundError(dem)
    rng = np.random.default_rng(wenus.P['ziarno'])
    pl = wenus.plan(rng, print)
    siec, _ = wenus.siec_tras(pl, print)
    huty, odkrywki, amunicja, zuzel, osiedla = zaklady(pl, siec, rng)
    trasy = [(klasa, tabele.uprosc(droga, R)) for droga, klasa, _ in siec if len(droga) > 1]
    print(f'Zwały żużlu {len(zuzel)}, osiedla {len(osiedla)}, wyrzutnie {len(pl["wyrzutnie"])}, '
          f'odcinki tras {sum(len(p) - 1 for _, p in trasy)}')
    tabele.zapisz('wenusPrzemysl.js', '// Przemysł Wenus. Plik generuje `scripts/planety/tabele-wenus.py`. '
                  'Położenia w stopniach, odległości w km, obroty w radianach od wschodu ku północy.\n', [
        tabele.tablica('HUTY', huty, 'Węzły sieci [długość wsch., szerokość, 0 = huta / 1 = elektronika, promień, obrót, odstęp hal].', 4),
        tabele.tablica('ODKRYWKI', odkrywki, 'Kopalnie [długość, szerokość, promień, 0 = ruda / 1 = kryształ, obrót, wydłużenie misy albo liczba rowów kryształu].', 4),
        tabele.tablica('AMUNICJA', amunicja, 'Zakłady amunicyjne [długość, szerokość, promień, obrót, odstęp bunkrów].', 4),
        tabele.tablica('ZUZEL', zuzel, 'Zwały przy hutach [długość, szerokość, promień, obrót, wydłużenie].', 4),
        tabele.tablica('OSIEDLA', osiedla, 'Osiedla wzdłuż tras [długość, szerokość, promień].'),
        tabele.tablica('WYRZUTNIE', pl['wyrzutnie'], 'Wyrzutnie masy [indeks w HUTY, azymut od wschodu ku północy w stopniach, długość toru]. Tor zaczyna się 110 km od węzła.'),
        tabele.trasy_js(trasy, 'Trasy [klasa 0…3 (3 = magistrala), łamana w setnych stopnia, pierwszy punkt i kolejne przyrosty].')
    ])


if __name__ == '__main__':
    main()
