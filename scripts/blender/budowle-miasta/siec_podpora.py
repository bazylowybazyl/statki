# -*- coding: utf-8 -*-
"""PODPORA RUROCIĄGU (`tn-bo-siec-podpora`), część sieci między dzielnicami: `tn_siec.py`.

  blender --factory-startup -b --python scripts/blender/budowle-miasta/siec_podpora.py -- <katalog oddania>
"""
import os
import sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from tn_budowla import Budowla, zapisz  # noqa: E402
import tn_siec  # noqa: E402

B = Budowla('34', 'siec-podpora', 'Podpora rurociągu', (1.0, 4.0), 3.0, (260, 50, 6000), podstawa=False)
for lod in (0, 1):
    tn_siec.podpora(B, lod)
zapisz(B, sys.argv[sys.argv.index('--') + 1])
