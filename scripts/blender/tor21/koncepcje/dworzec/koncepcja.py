# DWORZEC NA RINGU · obrazy koncepcji na wspólnej scenie toru 21 (render.py … koncepcja=dworzec widok=…). Modele: scripts/blender/dworzec21/.
import sys
from pathlib import Path
KAT = Path(__file__).resolve().parents[3] / 'dworzec21'
if str(KAT) not in sys.path: sys.path.insert(0, str(KAT))
import obraz

MIEJSCA = ('koniec_a', 'centrum')
def zbuduj(miejsce, baza): obraz.zbuduj(miejsce, baza)
