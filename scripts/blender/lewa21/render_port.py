# RENDER POKŁADU NA PRAWDZIWYM ODCINKU RINGU: miejsce „port” (stacja PORT, przęsła −8…−6) dopisane do wspólnej sceny toru 21.
#   blender -b --factory-startup --python-exit-code 1 --python scripts/blender/lewa21/render_port.py -- widok=gra x=2400 nazwa=… szer=1280 probki=24
# Dane miejsca robi `eksport_bazy.mjs` (miejsce „port”), układ i modele innych części `dane_obrazow.mjs`; polecenia w CZYTAJ.md. Katalog danych w TOR21_DANE.
import os
import runpy
import sys
from pathlib import Path
WSP = Path(__file__).resolve().parents[1] / 'tor21/wspolne'
sys.path.insert(0, str(WSP)); sys.dont_write_bytecode = True
import trasa
trasa.MIEJSCA['port'] = -8 * trasa.KROK / 1000
if not any(a.startswith('koncepcja=') for a in sys.argv): sys.argv.append('koncepcja=lewa-poklad')
sys.path.insert(0, str(WSP.parent / 'koncepcje/lewa-poklad'))
import baza                                                                    # noc: samo światło lamp, planety i nieba
if os.environ.get('LEWA_NOC') == '1':
    stare = baza.planeta.slonce
    def slonce(kol, kier, promien, moc=baza.planeta.SLONCE_MOC): return stare(kol, kier, promien, moc * (.004 if moc > .5 else .05))
    baza.planeta.slonce = slonce
runpy.run_path(str(WSP / 'render.py'), run_name='__main__')
arg = dict(a.split('=', 1) for a in sys.argv[sys.argv.index('--') + 1:])
if 'nazwa' in arg:
    k = baza.WYNIKI / arg['koncepcja' if 'koncepcja' in arg else 0] if 'koncepcja' in arg else baza.WYNIKI / 'lewa-poklad'
    for r in ('.png', '.json'): os.replace(k / (arg.get('widok', 'gra') + r), k / (arg['nazwa'] + r))
