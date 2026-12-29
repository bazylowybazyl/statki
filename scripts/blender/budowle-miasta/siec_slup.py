# -*- coding: utf-8 -*-
"""SŁUP PRZELOTOWY linii energetycznej (`tn-bo-siec-slup`), część sieci między dzielnicami: `tn_siec.py`.

  blender --factory-startup -b --python scripts/blender/budowle-miasta/siec_slup.py -- <katalog oddania>
"""
import os
import sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from tn_budowla import Budowla, zapisz  # noqa: E402
import tn_siec  # noqa: E402

B = Budowla('31', 'siec-slup', 'Słup linii energetycznej', (6.0, 18.0), 30.0, (700, 170, 14000), podstawa=False)
for lod in (0, 1):
    tn_siec.slup(B, lod)
zapisz(B, sys.argv[sys.argv.index('--') + 1])
