# -*- coding: utf-8 -*-
"""Złoto nocą: szerokość ściany w UV modułu. Moduł liczy ją dla eksportu i podglądu, a uruchomiony sprawdza pliki gry:

  python scripts/blender/budowle-miasta/zloto_wymiar.py [model albo ścieżka bez .glb…]      (bez Blendera, sekunda na model)

Strona przygasza złoto do 0,35 m / wymiar ściany, a wymiar bierze z pochodnej UV modułu, które pakuje do zakresu 0…1 (`upakuj` w
`budowleTn.js`). Współrzędne spoza zakresu obcinają się i ściana świeci plamami (moneta banku, ząbki na osłonach portu), więc szerokość
liczy się dla całej spójnej płaszczyzny, a UV każdego trójkąta mieści się w 0…1.
"""
import glob
import json
import os
import struct
import sys
import numpy as np
REPO = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', '..'))
TN2 = os.path.join(REPO, 'dema', 'budynki-miasta', 'tn2')
ZLOTO, LINIA, TYP = 3, 0.35, {5120: 'i1', 5121: 'u1', 5122: 'i2', 5123: 'u2', 5125: 'u4', 5126: 'f4'}


def szerokosci(P, czesc=None):
    """Szerokość [m] płaszczyzny, w której leży każdy trójkąt (P: n × 3 × 3, `czesc` — numer ruchu). Sąsiedzi przez wspólną krawędź o tej
    samej normalnej to jedna płaszczyzna; z jej pola i obwodu wychodzi krótszy bok prostokąta, szerokość pierścienia albo średnica koła.
    Najmniej tyle, ile ma jej najszerszy trójkąt, żeby cała świeciła jednakowo (linie zwężające się ku końcowi)."""
    n = len(P)
    czesc = np.zeros(n) if czesc is None else czesc
    N = np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0]).astype(float)
    pole = np.linalg.norm(N, axis=1)
    N /= np.maximum(pole, 1e-12)[:, None]
    Q = np.round(P * 500).astype(np.int64)                                 # 2 mm
    kto = list(range(n))

    def korzen(i):
        while kto[i] != i:
            kto[i] = kto[kto[i]]
            i = kto[i]
        return i
    kraw = {}
    for i in range(n):
        for k in range(3):
            a, b = tuple(Q[i, k]), tuple(Q[i, (k + 1) % 3])
            if a != b:
                kraw.setdefault((min(a, b), max(a, b)), []).append(i)
    for l in kraw.values():
        for i in range(len(l)):
            for j in l[i + 1:]:
                if czesc[l[i]] == czesc[j] and N[l[i]] @ N[j] > 0.9995:
                    kto[korzen(l[i])] = korzen(j)
    g = np.array([korzen(i) for i in range(n)])
    A, O = np.zeros(n), np.zeros(n)
    np.add.at(A, g, pole / 2)
    for (a, b), l in kraw.items():
        r = [g[i] for i in l]
        for q in set(r):
            if r.count(q) == 1:
                O[q] += np.linalg.norm(np.subtract(a, b)) / 500
    q = np.maximum(O * O / np.maximum(16 * A, 1e-12), 1.0)
    r = 2 * q - 1 + 2 * np.sqrt(q * q - q)                                 # stosunek boków prostokąta o tym polu i obwodzie
    w = 4 * A / np.maximum(O, 1e-9) * (r + 1) / (2 * r)
    np.maximum.at(w, g, pole / np.maximum(np.linalg.norm(np.roll(P, -1, 1) - P, axis=2).max(1), 1e-9))
    return w[g]


def uv_zlota(P, czesc=None):
    """UV modułu trójkątów złota: (n × 3 × 2, które ustawić). Węższe niż `LINIA` zostają bez UV i świecą pełną mocą."""
    E = np.roll(P, -1, 1) - P
    dl = np.linalg.norm(E, axis=2)
    k, n = dl.argmax(1), np.arange(len(P))
    L = np.maximum(dl[n, k], 1e-9)
    nor = np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0])
    pole = np.linalg.norm(nor, axis=1)
    e1 = E[n, k] / L[:, None]
    e2 = np.cross(nor / np.maximum(pole, 1e-12)[:, None], e1)
    w = np.maximum(szerokosci(P, czesc), 1e-6)                             # nie mniej niż wysokość trójkąta, więc `b / w` mieści się w 0…1
    a, b = np.einsum('ijk,ik->ij', P, e1), np.einsum('ijk,ik->ij', P, e2)
    a, b = a - a.min(1, keepdims=True), b - b.min(1, keepdims=True)
    return np.stack([a / np.maximum(L, w)[:, None], b / w[:, None]], 2), w > LINIA


def moc(P, uv):
    """Moc złota jak w `materialTn.js`: 0,35 / krótszy z kierunków UV [m na jednostkę], w granicach 0,1…1; bez UV pełna."""
    uv = np.clip(uv, 0, 1)
    e, d = P[:, 1:] - P[:, :1], uv[:, 1:] - uv[:, :1]
    wyz = d[:, 0, 0] * d[:, 1, 1] - d[:, 0, 1] * d[:, 1, 0]
    z = np.where(np.abs(wyz) < 1e-9, np.inf, wyz)[:, None]
    ku = (e[:, 0] * d[:, 1, 1:2] - e[:, 1] * d[:, 0, 1:2]) / z
    kv = (e[:, 1] * d[:, 0, 0:1] - e[:, 0] * d[:, 1, 0:1]) / z
    return np.clip(LINIA / np.maximum(np.minimum(np.linalg.norm(ku, axis=1), np.linalg.norm(kv, axis=1)), 1e-3), 0.1, 1.0)


def wczytaj(plik):
    """GLB modelu → {nazwa siatki: (atrybuty, trójkąty)}."""
    b = open(plik, 'rb').read()
    n = struct.unpack_from('<I', b, 12)[0]
    J, bin_ = json.loads(b[20:20 + n]), 20 + n + 8

    def tab(i):
        a = J['accessors'][i]
        v = J['bufferViews'][a['bufferView']]
        k = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}[a['type']]
        t = np.dtype('<' + TYP[a['componentType']])
        od, krok = bin_ + v.get('byteOffset', 0) + a.get('byteOffset', 0), v.get('byteStride') or t.itemsize * k
        return np.ndarray((a['count'], k), t, b, od, (krok, t.itemsize)).astype(np.float64)
    return {m['name']: ({k: tab(i) for k, i in m['primitives'][0]['attributes'].items()}, tab(m['primitives'][0]['indices'])[:, 0].astype(int).reshape(-1, 3)) for m in J['meshes']}


def sprawdz(model):
    zle = []
    for A, F in wczytaj((model if '/' in model else os.path.join(TN2, model)) + '.glb').values():
        zl = F[np.round(A['_ROLA'][F[:, 0], 0]) % 32 == ZLOTO]
        if not len(zl):
            zle.append((0, 0))
            continue
        P, uv = A['POSITION'][zl], A['TEXCOORD_1'][zl]
        w = szerokosci(P, A['_RUCH'][zl[:, 0], 0] if '_RUCH' in A else None)
        ma, szer = np.clip(LINIA / np.maximum(w, 1e-3), 0.1, 1.0), w > LINIA * 1.03
        zle.append((int((szer & (np.abs(moc(P, uv) - ma) > 0.05)).sum()), int(szer.sum())))
    print('%-32s %s' % (model, '   '.join('%d z %d źle' % q for q in zle)))
    return sum(q[0] for q in zle)


if __name__ == '__main__':
    modele = sys.argv[1:] or sorted(os.path.basename(p)[:-5] for p in glob.glob(os.path.join(TN2, 'tn-bo-*.json')) if json.load(open(p, encoding='utf-8')).get('uv1_v') == 'w-gore')
    sys.exit(1 if sum(sprawdz(m) for m in modele) else 0)
