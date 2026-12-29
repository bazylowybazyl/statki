# -*- coding: utf-8 -*-
# WYKOŃCZENIE MODELU PO EKSPORCIE: lampy w dzień i połysk wody.
#
# LAMPY W DZIEŃ: w ogrodzie, na chodniku i na dachu pod gołym niebem światło lamp ma w dzień prawie zniknąć. Lampa zostawia za dnia 55% światła (`rysik.DZIEN`), bo wnętrze ma być kolorowe także przez szybę. Na białej ścieżce w pełnym słońcu to samo światło
# przepalało obraz: przy bramach willi ścieżka świeciła w dzień jak lampa. Narzędzie zmienia tylko `par.y` wierzchołków roli `swiatlo` oświetlonych lampami:
# im więcej nieba widzą (COLOR_0.a), tym mniej światła zostaje. Wszystko pod stropem i pod szklanym dachem zostaje bez zmian.
#
# WODA dostaje `par.z` = 1. Reszta roli `swiatlo` ma 2, czyli „mat”: trawa, liście, ludzie i tkaniny nie mają błyszczeć jak lakier.
#
# Bez Blendera, około sekundy na model.
#   python scripts/blender/biura-miasta/wykonczenie.py <plik.glb…> [--do <katalog>] [--sprawdz]
# Uruchom po każdym eksporcie biura i rezydencji. Drugie uruchomienie nic nie zmienia.
import json, os, struct, sys
import numpy as np

DZIEN, POD_NIEBEM, NIEBO = .55, .08, (.35, .75)          # udział w dzień: wnętrze, gołe niebo; próg widoczności nieba od–do
SWIATLO, KRATKA, NAD, WODA = 11, .5, .4, (.02, .22, .25)          # rola; oczko mapy dachów [m]; o ile wyżej musi być strop [m]; barwa wody w pliku (przepis × 0,5)
TYPY = {5126: '<f4', 5123: '<u2', 5125: '<u4', 5121: 'u1'}; ILE = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}


def wczytaj(plik):
    b = bytearray(open(plik, 'rb').read()); n = struct.unpack_from('<I', b, 12)[0]
    return b, json.loads(bytes(b[20:20 + n])), 20 + n + 8


def pole(b, j, start, nr):
    """Widok (bez kopii) na dane jednego pola wierzchołków."""
    a = j['accessors'][nr]; v = j['bufferViews'][a['bufferView']]; T = np.dtype(TYPY[a['componentType']]); k = ILE[a['type']]; s = v.get('byteStride') or T.itemsize * k
    return np.ndarray((a['count'], k), T, b, start + v.get('byteOffset', 0) + a.get('byteOffset', 0), (s, T.itemsize))


def dachy(P, I, rola):
    """Najwyższy strop albo szkło nad każdym oczkiem rzutu. Liście, parasole i ludzie (rola `swiatlo`) się nie liczą."""
    T = P[I][rola[I[:, 0]] != SWIATLO]; x, y, z = T[:, :, 0], T[:, :, 2], T[:, :, 1]          # glTF: +Y góra
    pole_ = np.abs((x[:, 1] - x[:, 0]) * (y[:, 2] - y[:, 0]) - (x[:, 2] - x[:, 0]) * (y[:, 1] - y[:, 0])) / 2; T = T[pole_ > .02]; ox, oy = P[:, 0].min() - 1, P[:, 2].min() - 1
    H = np.full((int((P[:, 0].max() - ox) / KRATKA) + 3, int((P[:, 2].max() - oy) / KRATKA) + 3), -1e9)
    for t in T:
        X, Y, Z = (t[:, 0] - ox) / KRATKA, (t[:, 2] - oy) / KRATKA, t[:, 1]; a0, a1, c0, c1 = int(X.min()), int(X.max()) + 1, int(Y.min()), int(Y.max()) + 1; u, v = np.meshgrid(np.arange(a0, a1 + 1), np.arange(c0, c1 + 1), indexing='ij')
        d = (X[1] - X[0]) * (Y[2] - Y[0]) - (X[2] - X[0]) * (Y[1] - Y[0]); s = ((u - X[0]) * (Y[2] - Y[0]) - (X[2] - X[0]) * (v - Y[0])) / d; w = ((X[1] - X[0]) * (v - Y[0]) - (u - X[0]) * (Y[1] - Y[0])) / d; m = (s >= -.02) & (w >= -.02) & (s + w <= 1.02)
        H[u[m], v[m]] = np.maximum(H[u[m], v[m]], (Z[0] + s * (Z[1] - Z[0]) + w * (Z[2] - Z[0]))[m])
    return H, ox, oy


def przelicz(plik, wynik=None):
    b, j, start = wczytaj(plik); opis = []
    for w in j['nodes']:
        if 'mesh' not in w: continue
        for p in j['meshes'][w['mesh']]['primitives']:
            A = p['attributes']; P, Q, R, C = (pole(b, j, start, A[k]) for k in ('POSITION', '_PAR', '_ROLA', 'COLOR_0')); I = pole(b, j, start, p['indices'])[:, 0].astype(np.int64).reshape(-1, 3); rola = np.round(R[:, 0]).astype(int) % 32
            niebo = C[:, 3] / (65535 if C.dtype.itemsize == 2 else 255 if C.dtype.itemsize == 1 else 1.0); moje = np.flatnonzero((rola == SWIATLO) & (np.abs(Q[:, 1] - DZIEN) < 1e-3)); H, ox, oy = dachy(P, I, rola)
            a, c = np.round((P[moje, 0] - ox) / KRATKA).astype(int), np.round((P[moje, 2] - oy) / KRATKA).astype(int); odkryte = np.max([H[a + i, c + k] for i in (0, 1) for k in (0, 1)], 0) < P[moje, 1] + NAD
            t = np.clip((niebo[moje] - NIEBO[0]) / (NIEBO[1] - NIEBO[0]), 0, 1); nowe = np.where(odkryte, DZIEN + (POD_NIEBEM - DZIEN) * t * t * (3 - 2 * t), DZIEN); nowe = np.where(np.abs(nowe - DZIEN) < .002, DZIEN, nowe)
            woda = np.flatnonzero((rola == SWIATLO) & (Q[:, 2] > 1.5) & (np.abs(C[:, :3] / (65535 if C.dtype.itemsize == 2 else 255 if C.dtype.itemsize == 1 else 1.0) - WODA).max(1) < .004)); Q[woda, 2] = 1.0
            opis.append('%s: lampy %d z %d, woda %d' % (w.get('name'), (nowe != DZIEN).sum(), len(moje), len(woda))); Q[moje, 1] = nowe
    if wynik:
        os.makedirs(os.path.dirname(os.path.abspath(wynik)), exist_ok=True); open(wynik + '.tmp', 'wb').write(b); os.replace(wynik + '.tmp', wynik)
    print(os.path.basename(plik), '|', ', '.join(opis), flush=True)


if __name__ == '__main__':
    arg = sys.argv[1:]; do = arg[arg.index('--do') + 1] if '--do' in arg else None; sucho = '--sprawdz' in arg; pliki = [q for q in arg if q.endswith('.glb')]
    for q in pliki: przelicz(q, None if sucho else os.path.join(do, os.path.basename(q)) if do else q)
