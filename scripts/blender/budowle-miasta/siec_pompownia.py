# -*- coding: utf-8 -*-
"""PRZEPOMPOWNIA NA TRASIE RUR (`tn-bo-siec-pompownia`), część sieci między dzielnicami: `tn_siec.py`.

  blender --factory-startup -b --python scripts/blender/budowle-miasta/siec_pompownia.py -- <katalog oddania>
"""
import os
import sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from tn_budowla import Budowla, zapisz  # noqa: E402
import tn_siec  # noqa: E402

B = Budowla('38', 'siec-pompownia', 'Przepompownia na trasie rur', (14.0, 9.0), 8.0, (2200, 320, 40000), podstawa=False)
for lod in (0, 1):
    tn_siec.pompownia(B, lod)
zapisz(B, sys.argv[sys.argv.index('--') + 1])
