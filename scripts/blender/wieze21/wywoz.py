# WIEŻE I MUR DO GRY, krok 1 z 2: generatory → surowe narożniki w .tmp/wieze21/surowe (sam numpy, bez Blendera; kilka sekund).
#   python scripts/blender/wieze21/wywoz.py [id …]        potem: node scripts/wieze21-gry.mjs [id …]
# Format czyta `czytajSurowe` z scripts/tor21-gry.mjs: <id>.json (warstwy, pola) i <id>.bin (Float32). Warstwy: poziom0…2 bryły, linie0…2 wąskie pasy światła
# (gra nie daje im zejść poniżej piksela), a tylko do wypieku: swiatlo0 (linia na krawędzi muru, którą w grze rysuje obraz muru) i oslona0 (to, co zawsze stoi obok: kula, kadłub).
import json
import sys
from pathlib import Path
import numpy as np
TU = Path(__file__).resolve().parent; REPO = next(p for p in TU.parents if (p / '.git').exists())
sys.path.insert(0, str(TU)); sys.dont_write_bytecode = True
import barwy_wiez as B
import baszta
import czesci
import mur
import eksport as E                                                            # wspólne kroki zestawu dworca: narożniki, podział długich ścian
from siatka import Bufor

WY = REPO / '.tmp/wieze21/surowe'
CIENKIE = (6.0, 14.0, 62.0)                                                    # pas światła węższy niż tyle metrów idzie do linii (progi 3 / 16 / 335 km)
DZIEL = {'baszta': (330.0, 30.0), 'baszta-mur': (520.0, 30.0), 'pas': (480.0, 34.0), 'rama': (420.0, 60.0), 'spod': (480.0, 60.0), 'gzyms': (240.0, 20.0)}      # najdłuższy i najwęższy bok ściany dzielonej pod zacienienie


def linia(P, M):
    """Czworokąty → narożniki siatki linii: normalna od osi pasa do krawędzi, U = pół szerokości / 8 m."""
    e = [np.linalg.norm(P[:, (k + 1) % 4] - P[:, k], axis=1) for k in range(4)]; obr = (e[0] + e[2]) < (e[1] + e[3]); Q = np.where(obr[:, None, None], np.roll(P, -1, 1), P)
    H = np.stack([Q[:, 0] - Q[:, 3], Q[:, 1] - Q[:, 2], Q[:, 2] - Q[:, 1], Q[:, 3] - Q[:, 0]], 1) / 2; h = np.linalg.norm(H, axis=2, keepdims=True); return E.narozniki(Q, H / np.maximum(h, 1e-6), M, np.concatenate([h / 8, 0 * h], 2))


def oslona(id_):
    """Bryły, które w grze zawsze stoją obok: kule w gniazdach baszt, kadłub i mur za elementami. Rzucają zacienienie w wypieku, w pliku ich nie ma."""
    b = Bufor()
    if id_.startswith('baszta'):
        T = baszta.RODZAJE[id_[7:]]; zg = T['pod'] + T['h']; t = np.linspace(-np.pi / 2, np.pi / 2, 9); K = [((0, 0, z), T['R']) for z in (zg, 2 * T['zs'] - zg)] + ([((0, T['sciana'][1], T['zs']), T['sciana'][0])] if T['sciana'] else [])
        for c, R in K: b.toczenie(c, np.column_stack([np.maximum(R * np.cos(t), .01), R * np.sin(t)]), B.ZEBRO_C, 16)
    elif id_ == 'rama': b.kw([[(1600, 100, -2500), (-1600, 100, -2500), (-1600, 100, -1100), (1600, 100, -1100)], [(1600, 40, -1040), (-1600, 40, -1040), (-1600, -900, -1000), (1600, -900, -1000)]], B.MASZYNA)
    elif id_ == 'slup': b.kw([[(700, 260, -2500), (0, 0, -2500), (0, 0, -1000), (700, 260, -1000)], [(0, 0, -2500), (-700, 260, -2500), (-700, 260, -1000), (0, 0, -1000)]], B.MASZYNA)
    elif id_ == 'gzyms': b.kw([[(-1500, -900, -842), (1500, -900, -842), (1500, 0, -842), (-1500, 0, -842)]], B.PLYTA)
    return b


def warstwy(b, poziom):
    P, N, M = b.tablice(); T = B.tabela(); w = {}; tr = np.all(P[:, 2] == P[:, 3], axis=1); z = M == B.LINIA_MURU
    if z.any() and poziom == 0: w['swiatlo0'] = E.narozniki(P[z], N[z], M[z])
    P, N, M, tr = P[~z], N[~z], M[~z], tr[~z]; kod = T[M, 3]; e = [np.linalg.norm(P[:, (k + 1) % 4] - P[:, k], axis=1) for k in range(4)]; a, c = (e[0] + e[2]) / 2, (e[1] + e[3]) / 2; sz, dl = np.minimum(a, c), np.maximum(a, c)
    cz = (kod > .55) & ~tr & (sz < CIENKIE[poziom]) & (dl > sz * 3)
    if cz.any(): w[f'linie{poziom}'] = linia(P[cz], M[cz])
    return P[~cz], N[~cz], M[~cz], w


def zapisz(id_, odm=None):
    zestaw, f, _ = czesci.SPIS[id_]; E.T = B.tabela(); W = {}
    for i, d in enumerate((2, 1, 0)):
        b = f(d, odm or 0)
        if not b.ile(): continue
        P, N, M, w = warstwy(b, i); W.update(w)
        if i == 0 and (k := DZIEL.get(id_) or DZIEL.get(id_.split('-')[0])): P, N, M = E.podziel(P, N, M, *k)
        W[f'poziom{i}'] = E.narozniki(P, N, M)
    o = oslona(id_)
    if o.ile(): W['oslona0'] = E.narozniki(*o.tablice())
    dane, opis, o = [], {}, 0
    for k, q in W.items():
        pola = {}
        for litera, t in zip(('p', 'n', 'c', 'uv'), q): t = np.asarray(t, '<f4'); pola[litera] = [o, t.shape[1]]; dane.append(t.tobytes()); o += len(dane[-1])
        opis[k] = dict(narozniki=len(q[0]), pola=pola)
    n = id_ if odm is None else f'{id_}~{odm}'; WY.mkdir(parents=True, exist_ok=True); (WY / f'{n}.bin').write_bytes(b''.join(dane)); (WY / f'{n}.json').write_text(json.dumps(dict(id=n, zestaw=zestaw, warstwy=opis)), encoding='utf-8')
    print(f'{n:16s} ' + '  '.join(f'{k} {v["narozniki"] // 3}' for k, v in opis.items()), flush=True)


if __name__ == '__main__':
    for id_, (_, _, odmian) in czesci.SPIS.items():
        if len(sys.argv) > 1 and not any(id_.startswith(k) for k in sys.argv[1:]): continue
        for o in range(odmian): zapisz(id_, o if o else None)
