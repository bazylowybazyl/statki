# -*- coding: utf-8 -*-
"""ZIELEŃ Z LIŚĆMI na działkach budowli: krzewy i małe drzewa z zestawu parków (`scripts/blender/miasto-parki/zielen_budowli.py`).

Cała zieleń budowli zbiera się tutaj, a `tn_budowla.zapisz` dokłada ją jako jedną część `zielen` na poziom szczegółu. Dostaje
dodatek do limitu trójkątów budowli (`limit`). Liście niosą własne normalne, więc nie przechodzą przez `Siatka.gotowa`.
"""
import math
import os
import sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'miasto-parki'))
from zielen_budowli import MATERIALY, Zielen  # noqa: E402,F401

ZBIOR = {0: Zielen(0), 1: Zielen(1)}
GESCIEJ = int(os.environ.get('TN_POZIOM', '0')) < 0         # poziom „blisko”: ta sama roślina, więcej liści, bo rdzeń prześwituje
PROMIEN = {'niski': 0.8}                                    # reszta rodzajów ok. 1,6 m
KOLEJ = ('hortensja', 'tawula', 'rozanecznik')


def limit(dl, gl):
    """Trójkąty zieleni na działkę [m]: (z bliska, z daleka). 52 × 52 — 1200 / 240, 104 × 104 — 3000 / 570."""
    a = dl * gl / 2704 - 1
    return round(min(4000, 1200 + 600 * a)), round(min(700, 240 + 110 * a))


def krzew(lod, x, y, z, r=1.0, nr=0, rodzaj=None, gestosc=None):
    """Krzew o promieniu `r` [m]; `nr` dobiera rodzaj, obrót i drobną różnicę wielkości, więc kępa nie wygląda jak kopie."""
    rodzaj = rodzaj or (KOLEJ[nr % len(KOLEJ)] if r > 1.35 else 'niski')      # duże krzewy kosztują cztery razy tyle, więc są wyjątkiem
    s = r / PROMIEN.get(rodzaj, 1.6) * (0.94 + 0.12 * ((nr * 7) % 5) / 4)
    ZBIOR[lod].krzew(x, y, z, rodzaj, skala=s, kat=nr * 2.4, gestosc=1.0 if GESCIEJ else gestosc or 0.15)


def drzewko(lod, x, y, z, wys=4.5, rodzaj='kuliste', nr=1, gestosc=0.45):
    """Małe drzewo: kuliste, smukle, parasol."""
    ZBIOR[lod].drzewko(x, y, z, wys, rodzaj=rodzaj, ziarno=nr + 1, gestosc=min(1.0, gestosc * (1.7 if GESCIEJ else 1)))
