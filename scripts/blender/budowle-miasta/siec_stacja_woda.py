# -*- coding: utf-8 -*-
"""STACJA RUROCIĄGU przy ulicy (`tn-bo-siec-stacja-woda`), część sieci między dzielnicami: `tn_siec.py`.

  blender --factory-startup -b --python scripts/blender/budowle-miasta/siec_stacja_woda.py -- <katalog oddania>
"""
import os
import sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from tn_budowla import Budowla, zapisz  # noqa: E402
import tn_siec  # noqa: E402

B = Budowla('40', 'siec-stacja-woda', 'Stacja rurociągu', (7.0, 6.0), 5.0, (1300, 290, 30000), podstawa=False)
for lod in (0, 1):
    tn_siec.stacja_woda(B, lod)
zapisz(B, sys.argv[sys.argv.index('--') + 1])
