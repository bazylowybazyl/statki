# EKSPORT MAŁYCH STATKÓW, krok 1 z 2: kadłuby → surowe narożniki w .tmp/lewa21/statki-surowe (sam numpy, kilka sekund).
#   python scripts/blender/lewa21/statki/eksport.py        potem: node scripts/blender/lewa21/statki/eksport.mjs
# Format czyta `czytajSurowe` z scripts/tor21-gry.mjs. Osie: +x dziób, +y lewa burta, +z góra, metry; spód kadłuba na z = 0, środek długości na x = 0.
import json
import sys
from pathlib import Path
import numpy as np
TU = Path(__file__).resolve().parent
sys.dont_write_bytecode = True
sys.path.insert(0, str(TU))
import barwy_statkow as B                                                      # noqa: E402
import kadluby                                                                 # noqa: E402

REPO = next(p for p in TU.parents if (p / '.git').exists()); WY = REPO / '.tmp/lewa21/statki-surowe'; T = B.tabela()


def narozniki(b):
    P, N, M = b.tablice(); tr = np.all(P[:, 2] == P[:, 3], axis=1); i = np.flatnonzero(~tr); K = lambda X: np.concatenate([X[:, [0, 1, 2]], X[i][:, [0, 2, 3]]]).reshape(-1, X.shape[-1])
    return K(P), K(N), K(np.repeat(T[M][:, None], 4, 1))


def main():
    WY.mkdir(parents=True, exist_ok=True); lakiery = [dict(nazwa=n, a=list(a), b=list(b)) for n, a, b in B.LAKIERY]
    for n, f in kadluby.WSZYSTKIE.items():
        dane, warstwy, od, ile = [], {}, 0, []
        for d in (2, 1, 0):
            b = f(d); ile.append(kadluby.ile(b)); assert ile[-1] <= kadluby.BUDZET[d], f'{n}: poziom {2 - d} ma {ile[-1]} trójkątów'
            q = narozniki(b); pola = {}
            for litera, t in zip('pnc', q): t = np.asarray(t, '<f4'); pola[litera] = [od, t.shape[1]]; dane.append(t.tobytes()); od += len(dane[-1])
            warstwy[f'poziom{2 - d}'] = dict(narozniki=len(q[0]), pola=pola)
        (WY / f'{n}.bin').write_bytes(b''.join(dane)); (WY / f'{n}.json').write_text(json.dumps(dict(id=n, dl=float(n.split('-')[1]), warstwy=warstwy, **kadluby.ZNAKI[n]), ensure_ascii=False), encoding='utf-8'); print(n, ' / '.join(map(str, ile)))
    (WY / 'lakiery.lista').write_text(json.dumps(lakiery, ensure_ascii=False), encoding='utf-8')


main()
