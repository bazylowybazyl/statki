# -*- coding: utf-8 -*-
"""STACJA LINII ENERGETYCZNEJ przy ulicy (`tn-bo-siec-stacja-prad`), część sieci między dzielnicami: `tn_siec.py`.

  blender --factory-startup -b --python scripts/blender/budowle-miasta/siec_stacja_prad.py -- <katalog oddania>
"""
import os
import sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from tn_budowla import Budowla, zapisz  # noqa: E402
import tn_siec  # noqa: E402

B = Budowla('39', 'siec-stacja-prad', 'Stacja linii energetycznej', (7.0, 6.0), 5.0, (1300, 160, 26000), podstawa=False)
for lod in (0, 1):
    tn_siec.stacja_prad(B, lod)
zapisz(B, sys.argv[sys.argv.index('--') + 1])
