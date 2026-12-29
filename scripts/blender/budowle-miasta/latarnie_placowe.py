# -*- coding: utf-8 -*-
"""Maszty z białym pudełkiem w modelach domów, sklepów i fabryk → latarnia placowa w rodzinie mebli ulicy (`meble_ulicy.py`).

  python scripts/blender/budowle-miasta/latarnie_placowe.py <katalog wyjścia> [nazwa…]        — wynik obok, plików gry nie rusza
  python scripts/blender/budowle-miasta/latarnie_placowe.py podmien <katalog wyjścia>        — sprawdzone pliki do `tn2` (tylko te, których nikt nie zmienił)

Generator stawiał maszt funkcją `maszt` w `gb/tn.py`: słup 14 × 14 cm, na nim pudełko 32 × 32 × 40 cm i daszek. Skrypt znajduje je w gotowym
pliku gry po wymiarach, wycina i wstawia ośmioboczny słup, szklany walec i okrągłą czapkę. Reszta siatki, role, numery okien i zacienienie
zostają co do bajtu. Wersję z bliska (`dom_blisko.py`, funkcja `maszt`) rysuje ten sam kształt z detalem.
"""
import glob
import hashlib
import json
import math
import os
import re
import struct
import sys
import time
import numpy as np
REPO = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', '..'))
TN2 = os.path.join(REPO, 'dema', 'budynki-miasta', 'tn2')
SKAD = os.environ.get('SKAD', TN2)                           # inne źródło modeli, gdy podmiana idzie drugi raz z kopii
TYP = {5120: np.int8, 5121: np.uint8, 5122: np.int16, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}
ILE = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}
GRAFIT, MEBLE, SWIATLO = 2, 9, 11
LAKIER = (0.90, 0.80, 0.665)                                 # `lakier` z `budowle_osobne_tn.py`
SZKLO_H, SZKLO_R, CZAPKA_R = 0.30, 0.085, 0.172             # walec światła i czapka; ta sama miara co w `dom_blisko.maszt`
MOC = 1.4                                                    # walec jest mniejszy niż pudełko, więc świeci mocniej


def czytaj(plik):
    b = open(plik, 'rb').read()
    n = struct.unpack('<I', b[12:16])[0]
    J, baza = json.loads(b[20:20 + n]), 28 + n
    T = []
    for a in J['accessors']:
        v = J['bufferViews'][a['bufferView']]
        t, k = TYP[a['componentType']], ILE[a['type']]
        od, krok = baza + v.get('byteOffset', 0) + a.get('byteOffset', 0), v.get('byteStride') or k * t().itemsize
        T.append(np.ndarray((a['count'], k), t, b, od, (krok, t().itemsize)).copy())
    return J, T


def zapisz(plik, J, T):
    """Plik z tych samych tablic, każda w swoim widoku bufora."""
    widoki, bin_ = [], b''
    for a, t in zip(J['accessors'], T):
        d = t.tobytes()
        stary = J['bufferViews'][a['bufferView']]
        widoki.append({'buffer': 0, 'byteOffset': len(bin_), 'byteLength': len(d), **({'target': stary['target']} if 'target' in stary else {})})
        bin_ += d + b'\0' * (-len(d) % 4)
        a.update(bufferView=len(widoki) - 1, count=len(t))
        a.pop('byteOffset', None)
        if 'min' in a:
            a['min'], a['max'] = [float(x) for x in t.min(0)], [float(x) for x in t.max(0)]
    J['bufferViews'], J['buffers'] = widoki, [{'byteLength': len(bin_)}]
    j = json.dumps(J, separators=(',', ':')).encode()
    j += b' ' * (-len(j) % 4)
    os.makedirs(os.path.dirname(os.path.abspath(plik)), exist_ok=True)
    open(plik, 'wb').write(struct.pack('<III', 0x46546C67, 2, 28 + len(j) + len(bin_)) + struct.pack('<II', len(j), 0x4E4F534A) + j + struct.pack('<II', len(bin_), 0x004E4942) + bin_)


# dawne pudełka: (bok, wysokość pudełka, pół boku słupa, pół boku daszka, wysokość daszka) i co stawiamy zamiast nich
RODZAJE = {'wysoka': (.32, .40, .07, .20, .07), 'niska': (.20, .15, .09, .10, .0)}


def maszty(P, F, rola, rodzaj):
    """[(x, y, z stopy, z pudełka, trójkąty do wycięcia, wzorce wierzchołków słupa i lampy)]; P z osią Z w górę. Środek pudełka leży pół boku
    za jego ścianą (zwrot trójkąta mówi, gdzie jest zewnątrz), więc znajdują się też lampy obrócone i przecięte płaszczyzną gięcia."""
    bok, hp, ps, pd, hd = RODZAJE[rodzaj]
    T, rt = P[F], rola[F[:, 0]]
    mn, mx = T.min(1), T.max(1)
    d = mx - mn
    s = np.flatnonzero((rt == SWIATLO) & (abs(d[:, 2] - hp) < .004) & (abs(np.hypot(d[:, 0], d[:, 1]) - bok) < .004))
    if not len(s):
        return []
    n = np.cross(T[s, 1] - T[s, 0], T[s, 2] - T[s, 0])
    n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)
    Q = (mn[s] + mx[s]) / 2 - n * bok / 2
    blisko = (np.abs(Q[:, None] - Q[None]) < .008).all(2)
    wyn, uzyte = [], np.zeros(len(s), bool)
    for i in np.argsort(-blisko.sum(1), kind='stable'):
        L = np.flatnonzero(blisko[i] & ~uzyte)
        if len(L) < 2:
            continue
        c, z0 = Q[L].mean(0), Q[L, 2].mean() - hp / 2
        kat = math.atan2(n[L[0], 1], n[L[0], 0])
        X, Y = T[:, :, 0] - c[0], T[:, :, 1] - c[1]
        w = np.maximum(np.abs(X * math.cos(kat) + Y * math.sin(kat)), np.abs(Y * math.cos(kat) - X * math.sin(kat))).max(1)
        slup = np.flatnonzero((rt == GRAFIT) & (w < ps + .0015) & (abs(mx[:, 2] - z0) < .005))
        if not len(slup):
            continue
        zb = mn[slup, 2].min()
        gora = np.flatnonzero(((rt == GRAFIT) | (rt == SWIATLO)) & (w < pd + .0025) & (mn[:, 2] > z0 - .005) & (mx[:, 2] < z0 + hp + hd + .008))
        dol = np.flatnonzero((rt == GRAFIT) & (w < ps + .0015) & (mn[:, 2] > zb - .005) & (mx[:, 2] < z0 + .005))
        uzyte[L] = True
        wyn.append((c[0], c[1], zb, z0, np.union1d(gora, dol), F[slup[0], 0], F[s[L[0]], 0]))
    return wyn


def latarnia(rodzaj, h, n=6):
    """Trójkąty lampy w jej układzie: (pozycja, normalna, metry, 0 — grafit / 1 — światło / 2 — biały lakier, zacienienie)."""
    if rodzaj == 'wysoka':
        z1, z2 = h + SZKLO_H, h + SZKLO_H + 0.018
        rc, zc = CZAPKA_R, 0.016
        pasy = [((0.118, 0.0), (0.056, 0.05), None, 0, (.62, .72)), ((0.054, 0.05), (0.038, h - 0.02), None, 0, (.80, 1.0)), ((0.038, h - 0.02), (0.092, h), None, 0, (.85, .75)),
                ((SZKLO_R, h), (SZKLO_R, z1), None, 1, (1, 1)), ((SZKLO_R, z1), (rc, z1), (0, -1), 0, (.55, .70)), ((rc, z1), (rc, z2), None, 0, (1, 1))]
    else:                                                    # te same miary co `lampa_niska` w `meble_ulicy.py`
        z1, z2, rc, zc = 0.84, 0.864, 0.0745, 0.010
        pasy = [((0.088, 0.0), (0.0755, 0.045), None, 0, (.60, .72)), ((0.0735, 0.045), (0.0735, 0.70), None, 2, (.80, 1.0)), ((0.0735, 0.70), (0.055, 0.70), (0, 1), 0, (.80, .60)),
                ((0.055, 0.70), (0.055, z1), None, 1, (1, 1)), ((0.055, z1), (rc, z1), (0, -1), 0, (.55, .70)), ((rc, z1), (rc, z2), None, 0, (1, 1))]
    K = [(math.cos(2 * math.pi * i / n), math.sin(2 * math.pi * i / n)) for i in range(n)]
    V, I = [], []
    for (r0, a0), (r1, a1), nn, mat, ao in pasy:
        if nn is None:
            d = np.array((a1 - a0, r0 - r1))
            nn = tuple(d / np.linalg.norm(d))
        dl = math.hypot(r1 - r0, a1 - a0)
        for i in range(n):
            u, v = K[i], K[(i + 1) % n]
            m0, m1 = 2 * math.pi * max(r0, r1) * i / n, 2 * math.pi * max(r0, r1) * (i + 1) / n
            q = [((r0 * u[0], r0 * u[1], a0), u, (m0, 0.0), ao[0]), ((r0 * v[0], r0 * v[1], a0), v, (m1, 0.0), ao[0]), ((r1 * v[0], r1 * v[1], a1), v, (m1, dl), ao[1]), ((r1 * u[0], r1 * u[1], a1), u, (m0, dl), ao[1])]
            b = len(V)
            V += [(p, (k[0] * nn[0], k[1] * nn[0], nn[1]), m, mat, a) for p, k, m, a in q]
            I += [(b, b + 1, b + 2), (b, b + 2, b + 3)]
    b = len(V)                                               # wierzch czapki: płaski stożek
    for i in range(n):
        V.append(((rc * K[i][0], rc * K[i][1], z2), (K[i][0] * 0.12, K[i][1] * 0.12, 0.99), (rc * K[i][0], rc * K[i][1]), 0, 1.0))
    V.append(((0.0, 0.0, z2 + zc), (0.0, 0.0, 1.0), (0.0, 0.0), 0, 1.0))
    I += [(b + i, b + (i + 1) % n, b + n) for i in range(n)]
    return V, np.array(I)


def przerob(plik, wyj):
    J, T = czytaj(plik)
    w = next(x for x in J['nodes'] if x.get('name') == 'lod0')
    p = J['meshes'][w['mesh']]['primitives'][0]
    A = {k: T[i] for k, i in p['attributes'].items()}
    F = T[p['indices']].reshape(-1, 3).astype(np.int64)
    P = np.stack([A['POSITION'][:, 0], -A['POSITION'][:, 2], A['POSITION'][:, 1]], 1).astype(np.float64)
    rola = np.round(A['_ROLA'][:, 0]).astype(int) % 32
    M = [(rodzaj, *m) for rodzaj in RODZAJE for m in maszty(P, F, rola, rodzaj)]
    if not M:
        return [0, 0], len(F), len(F)
    zostaje = np.ones(len(F), bool)
    nowe, idx, ile = {k: [] for k in A}, [], len(P)
    for rodzaj, x, y, zb, z0, won, vs, vl in M:
        zostaje[won] = False
        V, I = latarnia(rodzaj, z0 - zb)
        wz = np.array([vl if v[3] == 1 else vs for v in V])
        biel = np.array([v[3] == 2 for v in V])
        dod = {k: a[wz].copy() for k, a in A.items()}       # barwa, rola, numer i parametry z dawnego słupa i lampy
        poz, nor = np.array([v[0] for v in V]) + (x, y, zb), np.array([v[1] for v in V], float)
        nor /= np.linalg.norm(nor, axis=1, keepdims=True)
        dod['POSITION'] = np.stack([poz[:, 0], poz[:, 2], -poz[:, 1]], 1).astype(A['POSITION'].dtype)
        dod['NORMAL'] = np.stack([nor[:, 0], nor[:, 2], -nor[:, 1]], 1).astype(A['NORMAL'].dtype)
        dod['TEXCOORD_0'] = np.array([v[2] for v in V], A['TEXCOORD_0'].dtype)
        dod['TEXCOORD_1'][:] = 0
        pelna = 1.0 if A['COLOR_0'].dtype == np.float32 else float(np.iinfo(A['COLOR_0'].dtype).max)
        dod['COLOR_0'][:, 3] = np.round(np.array([v[4] for v in V]) * pelna) if pelna > 1 else [v[4] for v in V]
        klosz = np.array([v[3] == 1 for v in V])
        dod['_PAR'][klosz, 0] *= MOC
        dod['_PAR'][klosz, 1:] = 0.22, 0.4                   # w dzień mleczne szkło w barwie lampy, nie sinobiała bryła
        if biel.any():                                       # biały lakier mebli: rola `meble` bez faktury
            dod['_ROLA'][biel], dod['_PAR'][biel] = 0, 0
            dod['_ROLA'][biel, 0] = MEBLE
            dod['COLOR_0'][biel, :3] = np.array(LAKIER) * 0.5 * pelna
        for k in A:
            nowe[k].append(dod[k])
        idx.append(I + ile)
        ile += len(V)
    F = np.concatenate([F[zostaje]] + idx)
    uz = np.unique(F)                                        # wierzchołki dawnych masztów odpadają
    nr = np.full(ile, -1, np.int64)
    nr[uz] = np.arange(len(uz))
    for k, i in p['attributes'].items():
        T[i] = np.concatenate([A[k]] + nowe[k])[uz]
    t = np.uint16 if len(uz) < 65536 else np.uint32
    J['accessors'][p['indices']]['componentType'] = 5123 if t == np.uint16 else 5125
    T[p['indices']] = nr[F].astype(t).reshape(-1, 1)
    zapisz(wyj, J, T)
    return [sum(m[0] == r for m in M) for r in RODZAJE], len(zostaje), len(F)


skrot = lambda f: hashlib.md5(open(f, 'rb').read()).hexdigest()


def main():
    sys.stdout.reconfigure(encoding='utf-8')
    if sys.argv[1] == 'podmien':
        kat = sys.argv[2]
        spis = json.load(open(os.path.join(kat, 'sumy.json')))
        ok = 0
        for n, (suma, tr, wierz) in spis.items():
            g = os.path.join(TN2, n + '.glb')
            if skrot(g) != suma:
                print('zmieniony przez kogoś, pomijam', n)
                continue
            open(g + '.nowy', 'wb').write(open(os.path.join(kat, n + '.glb'), 'rb').read())
            for _ in range(40):                              # plik bywa akurat czytany przez inną sesję
                try:
                    os.replace(g + '.nowy', g)
                    break
                except PermissionError:
                    time.sleep(0.5)
            j = os.path.join(TN2, n + '.json')
            s = open(j, encoding='utf-8', newline='').read()
            s2 = re.sub(r'("lod0":\s*\{\s*"trojkaty":\s*)\d+(,\s*"wierzcholki":\s*)\d+', lambda m: '%s%d%s%d' % (m.group(1), tr, m.group(2), wierz), s, count=1)
            open(j, 'w', encoding='utf-8', newline='').write(s2)
            ok += 1
        print('podmienione', ok, 'z', len(spis))
        return
    kat, nazwy = sys.argv[1], sys.argv[2:]
    nazwy = nazwy or sorted(os.path.basename(f)[:-4] for f in glob.glob(os.path.join(SKAD, '*.glb')) if not re.search('-blisko|tn-bo-', f))
    spis, razem, przyrost = {}, np.zeros(2, int), 0
    for n in nazwy:
        a, b = os.path.join(SKAD, n + '.glb'), os.path.join(kat, n + '.glb')
        ile, przed, po = przerob(a, b)
        if not sum(ile):
            continue
        J, T = czytaj(b)
        p = J['meshes'][next(x for x in J['nodes'] if x.get('name') == 'lod0')['mesh']]['primitives'][0]
        spis[n] = [skrot(a), po, len(T[p['attributes']['POSITION']])]
        razem += ile
        przyrost += po - przed
        if len(nazwy) < 9:
            print(n, 'wysokich i niskich', ile, 'trójkąty', przed, '→', po)
    json.dump(spis, open(os.path.join(kat, 'sumy.json'), 'w'), indent=0)
    print('wysokich %d, niskich %d w %d modelach, średnio +%.0f trójkątów na model' % (*razem, len(spis), przyrost / max(1, len(spis))))


if __name__ == '__main__':
    main()
