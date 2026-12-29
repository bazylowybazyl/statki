# -*- coding: utf-8 -*-
"""SŁUP KOŃCOWY, z którego linia schodzi pod ziemię (`tn-bo-siec-slup-koncowy`), część sieci między dzielnicami: `tn_siec.py`.

  blender --factory-startup -b --python scripts/blender/budowle-miasta/siec_slup_koncowy.py -- <katalog oddania>
"""
import os
import sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from tn_budowla import Budowla, zapisz  # noqa: E402
import tn_siec  # noqa: E402

B = Budowla('33', 'siec-slup-koncowy', 'Słup końcowy linii', (12.0, 18.0), 30.0, (1700, 250, 28000), podstawa=False)
for lod in (0, 1):
    tn_siec.slup_mocny(B, lod, kabel=True)
zapisz(B, sys.argv[sys.argv.index('--') + 1])
