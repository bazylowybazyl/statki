# -*- coding: utf-8 -*-
# Spis modeli z tego zestawu: biura (poziomy 1-4) i rezydencje. Nazwa -> (funkcja, argumenty, rzut, klasa, wysokosci pieter, pieter,
# giety po luku, budzet trojkatow z bliska i z daleka).
import os, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'rezydencje-tn'))
from pietra import Wysoki          # noqa: E402,F401
from modele import MODELE as _P1          # noqa: E402
from modele2 import MODELE2          # noqa: E402
from modele3 import MODELE3          # noqa: E402
from modele4 import MODELE4          # noqa: E402
from modele_rez import REZYDENCJE          # noqa: E402
from ogrody import POSIADLOSCI          # noqa: E402

MODELE = {**_P1, **MODELE2, **MODELE3, **MODELE4, **REZYDENCJE, **POSIADLOSCI}
