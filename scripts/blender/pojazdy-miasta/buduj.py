# POJAZDY MIASTA — budowa modeli do gry: trzy poziomy, surowy zapis dla `pakuj.mjs` (tam odchudzenie i światło otoczenia).
#   blender -b --factory-startup --python-exit-code 1 --python scripts/blender/pojazdy-miasta/buduj.py -- [model…]
# Wynik: .tmp/pojazdy-miasta/surowe/<model>.bin + <model>.json; potem `node scripts/blender/pojazdy-miasta/pakuj.mjs`.
import sys, json, time
from pathlib import Path
TU = Path(__file__).resolve().parent; sys.path.insert(0, str(TU))
import numpy as np
import scena as B, pojazdy as PJ
from siatka import MATERIALY, SWIATLA, RUCH

O = TU.parents[2] / '.tmp/pojazdy-miasta/surowe'; O.mkdir(parents=True, exist_ok=True)
a = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []; lista = [x for x in a if x in PJ.MODELE] or list(PJ.MODELE)
B.czysto()
for n in lista:
    t0 = time.time(); poz = []; dane = b''; czesci = None; w = None
    for lod in (0, 1, 2):
        sk = PJ.MODELE[n](lod); P, N, D, T = sk.tablice()
        if lod == 0: czesci = sk.czesci; u = P.reshape(-1, 3); w = [u.min(0).round(3).tolist(), u.max(0).round(3).tolist()]
        # numery części według poziomu 0 (nazwa jest kluczem)
        nr = {c['nazwa']: i for i, c in enumerate(czesci)}; mapa = np.array([nr.get(c['nazwa'], 0) for c in sk.czesci]); k = len(P) * 3; cz = D[:, 2].astype(int); cz = mapa[cz & 127] | (cz & 128)
        d = np.repeat(np.stack([D[:, 0], D[:, 1], cz, cz], 1), 3, 0).astype(np.uint8); d[:, 3] = np.round(np.clip(T, 0, 1) * 255).ravel()
        for t in (P.reshape(-1, 3).astype(np.float32), N.reshape(-1, 3).astype(np.float32), d): dane += t.tobytes()
        poz.append(k)
    (O / f'{n}.bin').write_bytes(dane)
    (O / f'{n}.json').write_text(json.dumps(dict(nazwa=n, **PJ.OPIS[n], rogi=poz, pudlo=w, czesci=[dict(c, ruch=RUCH[c['ruch']]) for c in czesci], materialy=MATERIALY, swiatla=SWIATLA), ensure_ascii=False), encoding='utf-8')
    print(n, 'trójkąty', [k // 3 for k in poz], 'czas', round(time.time() - t0, 1), flush=True)
