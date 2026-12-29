# -*- coding: utf-8 -*-
"""Numery okien poziomu z daleka (LOD1) przepisane z poziomu z ulicy (LOD0): python klucze_dali.py <plik.glb>…

Od numeru tafli zależy, czy okno świeci nocą, a od klucza (ułamek w roli) odcień szkła. Oba liczą się ze środka tafli, a z daleka
okno leży w licu ściany, nie we wnęce, więc przy oddalaniu kamery zapalałyby się inne okna. Podmienia same liczby w gotowym pliku gry.
"""
import json
import os
import struct
import sys
import numpy as np

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'budowle-miasta'))
from klucze_tafli import ILE, TYP, tafle

PALETA = ('okladzina', 'wneka', 'grafit', 'zloto', 'okno', 'okno-klatka', 'dach', 'nawierzchnia', 'urzadzenia', 'meble', 'panel-pv', 'swiatlo', 'szklo', 'drzwi', 'swietlik',
          'zielen', 'ekran', 'szyld', 'neon-cyjan', 'neon-magenta', 'neon-koral', 'neon-zloto', 'witryna', 'okno-biuro', 'zar', 'para', 'lampa-ostrz', 'tasma', 'szklo-hali')
ROLE = [PALETA.index(k) for k in ('okno', 'okno-biuro', 'szklo-hali')]
DALEKO = 1.3                                                # m między środkami tafli: wnęka ma 22 cm, a łuk z daleka ma mniej punktów, więc środek leży niżej


def przepisz(plik):
    """Zwraca (ile tafli LOD1 dostało numer z LOD0, ile ich jest)."""
    wzor = tafle(plik, ROLE, 'lod0')
    b = bytearray(open(plik, 'rb').read())
    n = struct.unpack('<I', b[12:16])[0]
    j = json.loads(b[20:20 + n])

    def widok(i):
        a = j['accessors'][i]
        v = j['bufferViews'][a['bufferView']]
        t, k = TYP[a['componentType']], ILE[a['type']]
        return np.ndarray((a['count'], k), t, b, 28 + n + v.get('byteOffset', 0) + a.get('byteOffset', 0), (v.get('byteStride') or k * t().itemsize, t().itemsize))
    kl = list(wzor)
    if not kl:
        return 0, 0
    S, Rl = np.array([wzor[k][0] for k in kl]), np.array([k[0] for k in kl])
    ile = razem = 0
    for p in j['meshes'][next(q['mesh'] for q in j['nodes'] if q['name'] == 'lod1')]['primitives']:
        A = p['attributes']
        P, R, F = widok(A['POSITION']).astype(np.float64), widok(A['_ROLA']), widok(p['indices']).astype(np.int64).ravel()
        P = np.stack([P[:, 0], -P[:, 2], P[:, 1]], 1)
        rola = np.round(R[:, 0]).astype(int)
        for r, nr in {(int(rola[i]), float(R[i, 1])) for i in np.flatnonzero(np.isin(rola % 32, ROLE))}:
            w = np.flatnonzero((rola == r) & (R[:, 1] == nr))
            c = P[F[np.isin(F, w)]].mean(0)
            d = np.linalg.norm(S - c, axis=1) + (Rl != r % 32) * 1e6
            i = int(d.argmin())
            razem += 1
            if d[i] < DALEKO:
                R[w, 1], R[w, 0] = kl[i][1], r + wzor[kl[i]][1]
                ile += 1
    open(plik, 'wb').write(b)
    return ile, razem


if __name__ == '__main__':
    sys.stdout.reconfigure(encoding='utf-8')
    for f in sys.argv[1:]:
        print('%s: numery okien z poziomu z ulicy ma %d z %d tafli z daleka' % ((os.path.basename(f),) + przepisz(f)))
