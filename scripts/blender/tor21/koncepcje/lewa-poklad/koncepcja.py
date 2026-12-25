# LEWA STRONA RINGU · obrazy pokładu na scenie ringu (render.py … koncepcja=lewa-poklad). Modele i złożenie: scripts/blender/lewa21/.
import sys
from pathlib import Path
KAT = Path(__file__).resolve().parents[3] / 'lewa21'
if str(KAT) not in sys.path: sys.path.insert(0, str(KAT))
import zlozenie

MIEJSCA = ('port',)
def zbuduj(miejsce, baza): zlozenie.zbuduj(miejsce, baza)
