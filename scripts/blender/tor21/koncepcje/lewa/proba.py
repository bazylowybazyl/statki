# próba bez sceny: liczby trójkątów i obrysy
import sys
from pathlib import Path
sys.dont_write_bytecode = True
TU = Path(__file__).resolve().parent
for k in (TU, TU.parent / 'trasa', TU.parents[1] / 'wspolne'): sys.path.insert(0, str(k))
import bpy
bpy.ops.wm.read_factory_settings(use_empty=True)
import baza
_MAT = bpy.data.materials.new('TN eksport'); baza.material_kodow = lambda swieci=True: _MAT; baza.S.miejsce = 'centrum'
import runpy
for m in sys.argv[sys.argv.index('--') + 1:]: runpy.run_path(str(TU / m), run_name='__main__')
