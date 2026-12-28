# -*- coding: utf-8 -*-
"""Numery okien poziomu „blisko” przepisane z LOD0 tej samej budowli.

Od numeru tafli (`_rola.y`) zależy, czy okno świeci nocą, a od klucza (ułamek w `_rola.x`, `kluczTafli` w `szkloMiasta.js`) odcień szkła.
Oba liczą się z położenia środka. Gięta albo cofnięta tafla ma środek kilka centymetrów dalej, więc przy zbliżeniu okna by mrugnęły.
Strona zostawia klucz, który jest już w pliku, dlatego wystarczy wpisać tu ten z LOD0.
"""
import json
import math
import struct
import numpy as np

ULAMEK, BLISKO = 0.4, 0.5                                   # m od pudełka tafli: jedna wielka szyba LOD0 bywa z bliska podzielona na kilka
TYP = {5121: np.uint8, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}
ILE = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}


def klucz(x, y, z):
    """Ten sam wzór co `kluczTafli` strony (liczby 32-bitowe)."""
    m = 0xffffffff
    h = 2166136261
    for v in (x, y, z):
        h = ((h ^ (math.floor(v * 20 + 0.5) & m)) * 16777619) & m
        h ^= h >> 13
    h = ((h ^ (h >> 15)) * 0x2c1b3c6d) & m
    return ULAMEK * (((h ^ (h >> 12)) % 1021) + 1) / 1022


def tafle(plik, role, wezel='lod0'):
    """{(rola, numer): (środek, klucz, najmniejszy i największy narożnik)} z gotowego pliku gry."""
    b = open(plik, 'rb').read()
    n = struct.unpack('<I', b[12:16])[0]
    j = json.loads(b[20:20 + n])

    def dane(i):
        a = j['accessors'][i]
        v = j['bufferViews'][a['bufferView']]
        t, k = TYP[a['componentType']], ILE[a['type']]
        return np.ndarray((a['count'], k), t, b, 28 + n + v.get('byteOffset', 0) + a.get('byteOffset', 0), (v.get('byteStride') or k * t().itemsize, t().itemsize))
    w = {}
    for p in j['meshes'][next(q['mesh'] for q in j['nodes'] if q['name'] == wezel)]['primitives']:
        A = p['attributes']
        P, r, uv = dane(A['POSITION']).astype(np.float64), dane(A['_ROLA']), dane(A['TEXCOORD_1']).astype(np.float64)
        P = np.stack([P[:, 0], -P[:, 2], P[:, 1]], 1)
        F = dane(p['indices']).astype(np.int64).reshape(-1, 3)
        for a, c, d in F[np.isin(np.round(r[F[:, 0], 0]).astype(int) % 32, role)]:
            k = (int(round(float(r[a, 0]))) % 32, int(r[a, 1]))
            q = w.setdefault(k, [[], None])
            q[0] += [P[a], P[c], P[d]]
            u1, u2 = uv[c] - uv[a], uv[d] - uv[a]
            wyz = u1[0] * u2[1] - u2[0] * u1[1]
            if q[1] is None and abs(wyz) > 1e-5:
                s, t = ((0.5 - uv[a, 0]) * u2[1] - u2[0] * (0.5 - uv[a, 1])) / wyz, (u1[0] * (0.5 - uv[a, 1]) - (0.5 - uv[a, 0]) * u1[1]) / wyz
                q[1] = klucz(*(P[a] * (1 - s - t) + P[c] * s + P[d] * t))
    return {k: (np.mean(q[0], 0), q[1], np.min(q[0], 0), np.max(q[0], 0)) for k, q in w.items() if q[1] is not None}


def przepisz(D, plik, role):
    """D — narożniki trójkątów eksportera (kolumny 0:3 położenie, 13 rola, 14 numer). Zwraca (ile tafli ma parę, ile wszystkich)."""
    T = tafle(plik, role)
    if not T:
        return 0, 0
    kl = list(T)
    S, R, mn, mx = np.array([T[k][0] for k in kl]), np.array([k[0] for k in kl]), np.array([T[k][2] for k in kl]), np.array([T[k][3] for k in kl])
    s = np.isin(np.round(D[:, 13]).astype(int), role) & (D[:, 14] > 0)
    ile = 0
    nr = np.unique(D[s, 14])
    for n in nr:
        w = np.flatnonzero(s & (D[:, 14] == n))
        rola = int(round(D[w[0], 13]))
        c = D[w, 0:3].mean(0)
        d = np.linalg.norm(S - c, axis=1) + ((R != rola) | (np.linalg.norm(np.maximum(0, np.maximum(mn - c, c - mx)), axis=1) > BLISKO)) * 1e6
        i = int(d.argmin())
        if d[i] < 1e5:
            D[w, 14] = kl[i][1]
            D[w, 13] = rola + T[kl[i]][1]
            ile += 1
    return ile, len(nr)
