# -*- coding: utf-8 -*-
"""SŁUP NA ZAŁAMANIU linii energetycznej (`tn-bo-siec-slup-mocny`), część sieci między dzielnicami: `tn_siec.py`.

  blender --factory-startup -b --python scripts/blender/budowle-miasta/siec_slup_mocny.py -- <katalog oddania>
"""
import os
import sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from tn_budowla import Budowla, zapisz  # noqa: E402
import tn_siec  # noqa: E402

B = Budowla('32', 'siec-slup-mocny', 'Słup na załamaniu linii', (8.0, 18.0), 30.0, (1050, 230, 20000), podstawa=False)
for lod in (0, 1):
    tn_siec.slup_mocny(B, lod)
zapisz(B, sys.argv[sys.argv.index('--') + 1])
