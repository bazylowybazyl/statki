# Kadry miasta rozrywki z nową palmą (albo dzisiejszą: stary=1). Skrypt i parametry z miasto-rozrywki/zdjecia.py, wynik w .tmp/miasto-rozrywki/atrakcje/palma/.
#   bash r.sh kadry=z_gory,po_rampie noc=z_gory szer=1920 probki=96 [stary=1]
import sys
from pathlib import Path
TU = Path(__file__).resolve().parent; M_ = TU.parent / 'miasto-rozrywki'; STARY = 'stary=1' in sys.argv; sys.dont_write_bytecode = True
t = (M_ / 'zdjecia.py').read_text(encoding='utf-8')
def zmien(a, b):
    global t; assert t.count(a) == 1, a; t = t.replace(a, b)
zmien("TU = Path(__file__).resolve().parent;", f"TU = Path({str(M_)!r});")
zmien("sys.path[:0] = [str(TU), str(WSP)]", f"sys.path[:0] = {[str(M_)] if STARY else [str(TU), str(M_)]!r} + [str(WSP)]")
zmien("WY = baza.WYNIKI.parents[1] / 'miasto-rozrywki/projekt' / ('kadry' if SZER >= 1600 else 'proby')", f"WY = baza.WYNIKI.parents[1] / 'miasto-rozrywki/atrakcje/palma' / {'dzis' if STARY else 'nowa'!r} / ('kadry' if SZER >= 1600 else 'proby')")
zmien("import koncepcja as K; import wzory", ("" if STARY else "import nowa; nowa.wlacz(); ") + f"import koncepcja as K; import wzory; import importlib.util as iu; sp = iu.spec_from_file_location('kadry_palmy', {str(TU / 'kadry_palmy.py')!r}); kp = iu.module_from_spec(sp); sp.loader.exec_module(kp); kp.kadry(K.KADRY, K._gra, K._z)")
exec(compile(t, str(M_ / 'zdjecia.py'), 'exec'))
