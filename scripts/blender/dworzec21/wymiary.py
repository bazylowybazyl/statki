# Wymiary dworca wspólne z kodem gry: src/game/dworzec21/wymiary.json
import json
from pathlib import Path
from types import SimpleNamespace as N

REPO = next(p for p in Path(__file__).resolve().parents if (p / '.git').exists())
W = json.loads((REPO / 'src/game/dworzec21/wymiary.json').read_text(encoding='utf-8'), object_hook=lambda d: N(**d))
L = W.pole                   # pole: pół przęsła
AR = W.arkada                # rozstaw arkad, cztery na pole
OSIE = tuple((i - 1.5) * AR for i in range(4))          # osie łuków
FILARY = tuple((i - 2) * AR for i in range(5))          # filary, skrajne na stykach pól
PER = W.skrajnia.wysokoscPeronu
