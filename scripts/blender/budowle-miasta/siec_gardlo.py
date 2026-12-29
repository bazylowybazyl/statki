# -*- coding: utf-8 -*-
"""WEJŚCIE RUR POD ZIEMIĘ (`tn-bo-siec-gardlo`), część sieci między dzielnicami: `tn_siec.py`.

  blender --factory-startup -b --python scripts/blender/budowle-miasta/siec_gardlo.py -- <katalog oddania>
"""
import os
import sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from tn_budowla import Budowla, zapisz  # noqa: E402
import tn_siec  # noqa: E402

B = Budowla('37', 'siec-gardlo', 'Wejście rur pod ziemię', (6.0, 5.0), 4.0, (420, 90, 8000), podstawa=False)
for lod in (0, 1):
    tn_siec.gardlo(B, lod)
zapisz(B, sys.argv[sys.argv.index('--') + 1])
