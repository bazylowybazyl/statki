# PALMA NOVA: rozmiary hologramów z projektu → tests/helpers/miastoBHologramy.json (porównuje je tests/miastoBHologramy.test.mjs).
#   python scripts/blender/tor21/miasto-b/hologramy/wzorzec.py      po każdej podmianie `koncepcje/miasto-rozrywki/swiatla.py`
import json, sys
from pathlib import Path
import numpy as np
sys.dont_write_bytecode = True
K = Path(__file__).resolve().parents[5]; sys.path.insert(0, str(K / 'scripts/blender/tor21/koncepcje/miasto-rozrywki'))
import swiatla as S, kolejka as F  # noqa: E402

def pudlo(n, co): A = np.concatenate([S.trojkaty_hologramu(n, t, co=co)[0] for t in np.arange(0, 16, 2.0)]); return [round(float(v), 1) for v in (*A.min(0), *A.max(0))] if len(A) else None
if __name__ == '__main__':
    W = {n: dict(haslo=list(q['haslo']), bryla=pudlo(n, 'bryla'), napisy=pudlo(n, 'napisy')) for n, q in S.HOLOGRAMY.items()}; W['szpilka'] = [round(float(v), 1) for v in F.ramka(F.s_zn('szczyt'))[0]]
    cel = K / 'tests/helpers/miastoBHologramy.json'; cel.write_text(json.dumps(W, ensure_ascii=False, indent=1) + '\n', encoding='utf-8', newline='\n'); print(cel)
