# -*- coding: utf-8 -*-
"""ARMATURA RUROCIĄGU: mieszki i zawór (`tn-bo-siec-armatura`), część sieci między dzielnicami: `tn_siec.py`.

  blender --factory-startup -b --python scripts/blender/budowle-miasta/siec_armatura.py -- <katalog oddania>
"""
import os
import sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from tn_budowla import Budowla, zapisz  # noqa: E402
import tn_siec  # noqa: E402

B = Budowla('36', 'siec-armatura', 'Mieszki i zawór rurociągu', (4.0, 4.0), 4.0, (900, 110, 26000), podstawa=False)
for lod in (0, 1):
    tn_siec.armatura(B, lod)
zapisz(B, sys.argv[sys.argv.index('--') + 1])
