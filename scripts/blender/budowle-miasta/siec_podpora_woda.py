# -*- coding: utf-8 -*-
"""FILAR RUROCIĄGU W WODZIE (`tn-bo-siec-podpora-woda`), część sieci między dzielnicami: `tn_siec.py`.

  blender --factory-startup -b --python scripts/blender/budowle-miasta/siec_podpora_woda.py -- <katalog oddania>
"""
import os
import sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from tn_budowla import Budowla, zapisz  # noqa: E402
import tn_siec  # noqa: E402

B = Budowla('35', 'siec-podpora-woda', 'Filar rurociągu w wodzie', (2.0, 4.0), 3.0, (380, 60, 6000), podstawa=False)
for lod in (0, 1):
    tn_siec.podpora(B, lod, woda=True)
zapisz(B, sys.argv[sys.argv.index('--') + 1])
