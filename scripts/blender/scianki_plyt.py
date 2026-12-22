"""Ścianki boczne płyt okrętu: nowy podział na trójkąty tam, gdzie stary tnie płytę w poprzek.

python scripts/blender/scianki_plyt.py <plik-plyty.glb> [--wynik inny.glb]
Wersja bez modelu źródłowego. Gdy jest model sprzed cięcia, użyj `scripts/scianki-plyt.mjs`: poprawia też pokrywy na wnękach i dziury.

Eksport zamyka przeciętą płytę jednym wielokątem na całym brzegu cięcia. Brzeg biegnie po załamanej linii, więc wielokąt nie jest
płaski, a zwykły podział łączy jego odległe rogi: klin przechodzi przez blachę i wystaje z gładkiego poszycia. Tutaj taki wielokąt
dostaje podział o najmniejszym polu (idzie wzdłuż ścianki) i normalne z własnych trójkątów. Punkty, liczba trójkątów, nazwy
i farby zostają, więc `plyty.json` i szkielet pasują do pliku bez liczenia od nowa.
"""
import argparse
import json
from pathlib import Path

import numpy as np

TYP = {5120: 'i1', 5121: 'u1', 5122: 'i2', 5123: 'u2', 5125: 'u4', 5126: 'f4'}
ILE = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}
KAT = np.cos(np.radians(35))        # trójkąt odchylony od swojego wielokąta o więcej — wielokąt do podziału od nowa


def czytaj(plik):
    b = Path(plik).read_bytes()
    n = int.from_bytes(b[12:16], 'little')
    js, dane = json.loads(b[20:20 + n]), b[28 + n:]
    tab = []
    for a in js['accessors']:
        v = js['bufferViews'][a['bufferView']]
        t = np.dtype('<' + TYP[a['componentType']])
        k = ILE[a['type']]
        tab.append(np.ndarray((a['count'], k), t, dane, v.get('byteOffset', 0) + a.get('byteOffset', 0),
                              (v.get('byteStride') or t.itemsize * k, t.itemsize)).copy())
    return js, tab


def zapisz(plik, js, tab):
    """Jeden bufor, po jednym widoku na tablicę (tak zapisuje Blender)."""
    dane, widoki = bytearray(), []
    for a, t in zip(js['accessors'], tab):
        cel = js['bufferViews'][a['bufferView']].get('target')
        b = t.tobytes()
        widoki.append({'buffer': 0, 'byteOffset': len(dane), 'byteLength': len(b), **({'target': cel} if cel else {})})
        dane += b + b'\0' * (-len(b) % 4)
        a['bufferView'], a['count'] = len(widoki) - 1, len(t)
        a.pop('byteOffset', None)
        if 'min' in a:
            a['min'], a['max'] = t.min(0).tolist(), t.max(0).tolist()
    js['bufferViews'], js['buffers'] = widoki, [{'byteLength': len(dane)}]
    t = json.dumps(js, ensure_ascii=False, separators=(',', ':')).encode('utf8')
    t += b' ' * (-len(t) % 4)
    Path(plik).write_bytes(b'glTF' + (2).to_bytes(4, 'little') + (28 + len(t) + len(dane)).to_bytes(4, 'little') +
                           len(t).to_bytes(4, 'little') + b'JSON' + t + len(dane).to_bytes(4, 'little') + b'BIN\0' + bytes(dane))


def wielokaty(I, plaskie):
    """Trójkąty o jednej normalnej, połączone krawędziami = jeden wielokąt eksportu."""
    krawedz = {}
    for t in np.flatnonzero(plaskie):
        for q in range(3):
            krawedz[I[t, q], I[t, (q + 1) % 3]] = t
    grupa = {}
    for t in np.flatnonzero(plaskie):
        if t in grupa:
            continue
        stos = [t]
        grupa[t] = t
        while stos:
            u = stos.pop()
            for q in range(3):
                s = krawedz.get((I[u, (q + 1) % 3], I[u, q]))
                if s is not None and s not in grupa:
                    grupa[s] = t
                    stos.append(s)
    wynik = {}
    for t, g in grupa.items():
        wynik.setdefault(g, []).append(t)
    return [np.array(sorted(g)) for g in wynik.values()]


def brzeg(I):
    """Obwód wielokąta z jego trójkątów (obrót wokół punktu — obwód może przejść przez ten sam punkt dwa razy)."""
    nast = {(t[q], t[(q + 1) % 3]): t[(q + 2) % 3] for t in I.tolist() for q in range(3)}
    wolne = [k for k in nast if k[::-1] not in nast]
    if len(nast) != 3 * len(I) or len(wolne) != len(I) + 2:
        return None                                         # otwór w środku albo ściana złożona dwa razy
    a, b = start = wolne[0]
    obwod = []
    while len(obwod) <= len(wolne):
        obwod.append(a)
        c = nast[a, b]
        while (c, b) in nast:
            c = nast[c, b]
        a, b = b, c
        if (a, b) == start:
            return np.array(obwod) if len(obwod) == len(wolne) else None
    return None


def podziel(P):
    """Podział wielokąta przestrzennego o najmniejszym polu; długie krawędzie odrobinę droższe (rozstrzyga na płaskim)."""
    n = len(P)
    d = P[:, None] - P[None]
    L = (d * d).sum(2)
    W, K = np.zeros((n, n)), np.zeros((n, n), int)
    for s in range(2, n):
        for i in range(n - s):
            j = i + s
            k = np.arange(i + 1, j)
            c = np.cross(P[k] - P[i], P[j] - P[i])
            w = W[i, k] + W[k, j] + np.sqrt((c * c).sum(1)) / 2 + 1e-4 * (L[i, k] + L[k, j])
            q = w.argmin()
            W[i, j], K[i, j] = w[q], k[q]
    T, stos = [], [(0, n - 1)]
    while stos:
        i, j = stos.pop()
        if j - i < 2:
            continue
        k = K[i, j]
        T.append((i, k, j))
        stos += [(i, k), (k, j)]
    return np.array(T)


def normalne(T):
    g = np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0])
    p = np.linalg.norm(g, axis=1)
    return g / np.maximum(p, 1e-12)[:, None], p / 2


def napraw(P, N, I):
    """Nowe trójkąty prymitywu: (numery punktów źródła, normalne punktów, trójkąty) albo None; liczby: wielokąty, trójkąty,
    pole przed i po, wielokąty bez jednego obwodu (zostają jak były)."""
    P, N, I = P.astype(float), N.astype(float), I.astype(int)
    g, pole = normalne(P[I])
    m = N[I]
    plaskie = (np.abs(m - m[:, :1]) < 1e-3).all((1, 2))
    zle = plaskie & (pole > .01) & ((g * m[:, 0]).sum(1) < KAT * np.linalg.norm(m[:, 0], axis=1))
    stat = np.zeros(5)
    trojkaty, kier, ruszone = [], [], np.zeros(len(I), bool)
    for G in wielokaty(I, plaskie) if zle.any() else []:
        if not zle[G].any():
            continue
        o = brzeg(I[G])
        if o is None:
            stat[4] += 1
            continue
        T = o[podziel(P[o])]
        h, q = normalne(P[T])
        h[q < 1e-4] = N[o[0]]
        ruszone[G] = True
        stat[:4] += 1, len(G), pole[G].sum(), q.sum()
        trojkaty.append(T)
        kier.append(np.repeat(h, 3, 0))
    if not trojkaty:
        return None, stat
    zrodlo = np.concatenate([I[~ruszone], *trojkaty]).ravel()
    kier = np.concatenate([N[I[~ruszone]].reshape(-1, 3), *kier])
    _, pierwszy, nr = np.unique(np.column_stack([zrodlo, np.round(kier, 3) + 0.]), axis=0, return_index=True, return_inverse=True)
    return (zrodlo[pierwszy], kier[pierwszy].astype('f4'), nr.reshape(-1, 3)), stat


def scianki(plik, wynik=None):
    js, tab = czytaj(plik)
    razem = np.zeros(5)
    for siatka in js['meshes']:
        for p in siatka['primitives']:
            a = p['attributes']
            nowe, stat = napraw(tab[a['POSITION']], tab[a['NORMAL']], tab[p['indices']].reshape(-1, 3))
            razem += stat
            if nowe is None:
                continue
            # tablice mogą być wspólne dla kilku siatek — zmieniona siatka dostaje własne (barwy i uv idą za punktem źródła)
            for k, i in [*a.items(), ('indices', p['indices'])]:
                t = nowe[1] if k == 'NORMAL' else nowe[2].reshape(-1, 1).astype('u4') if k == 'indices' else tab[i][nowe[0]]
                js['accessors'].append(dict(js['accessors'][i]))
                if k == 'indices':
                    t = t.astype('u2') if len(nowe[0]) < 65536 else t
                    js['accessors'][-1]['componentType'] = 5123 if t.dtype.itemsize == 2 else 5125
                    p['indices'] = len(tab)
                else:
                    a[k] = len(tab)
                tab.append(t)
    uzyte = sorted({i for s in js['meshes'] for p in s['primitives'] for i in (*p['attributes'].values(), p['indices'])})
    nr = {i: k for k, i in enumerate(uzyte)}
    for s in js['meshes']:
        for p in s['primitives']:
            p['attributes'] = {k: nr[i] for k, i in p['attributes'].items()}
            p['indices'] = nr[p['indices']]
    js['accessors'], tab = [js['accessors'][i] for i in uzyte], [tab[i] for i in uzyte]
    zapisz(wynik or plik, js, tab)
    print(f'{Path(plik).name}: wielokątów {razem[0]:.0f}, trójkątów {razem[1]:.0f}, pole ścianek {razem[2]:.0f} -> {razem[3]:.0f} j.², '
          f'bez jednego obwodu (zostały) {razem[4]:.0f}, wierzchołków {sum(len(tab[p["attributes"]["POSITION"]]) for s in js["meshes"] for p in s["primitives"])}')
    return razem


if __name__ == '__main__':
    a = argparse.ArgumentParser()
    a.add_argument('plik')
    a.add_argument('--wynik')
    a = a.parse_args()
    scianki(a.plik, a.wynik)
