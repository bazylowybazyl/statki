# PORT NA GÓRNEJ KRAWĘDZI: kadłub i kanał z umowy kształtu (KONTRAKT-ksztalt-lewej-strony.md, tabela 2.2) i moduły z gry. Ten projekt go nie zmienia, tylko się do niego przykłada.
import json
import numpy as np
from bryly import Bufor
from miara import KROK
from tworzywa import *

PROFIL = [((-6.4, -.842), STAL), ((-1.95, -.842), PORC), ((-1.54, -.79), PORC_C), ((-1.54, -2.7), GRAFIT), ((1.54, -2.7), PORC_C), ((1.54, -.79), PORC), ((1.95, -.842), STAL), ((5.4, -.842), STAL), ((10.6, -.842), PORC), ((11.2, -1.09), PORC), ((11.48, -1.09), STAL), ((11.8, -1.36), PORC),
          ((11.8, -1.72), CIEPLA), ((11.8, -1.78), GRANAT), ((11.8, -2.54), GRANAT), ((10.4, -3.9), PORC_C), ((8.23, -3.9), GRANAT), ((7.02, -4.35), GRAFIT), ((-6.4, -4.35), PORC_C)]


def kadlub(X):
    """Profil wzdłuż ringu; X: droga s [km] przekrojów (dowolnie gęsto). Punkty w osiach ringu."""
    B = Bufor(); p = np.array([q for q, _ in PROFIL]); m = [q for _, q in PROFIL]; p = np.vstack([p, p[:1]]); B.siec(np.array([np.column_stack([np.full(len(p), x), p]) for x in X]), m)
    for y in (-1.6, 1.6, -6.2, 5.5): B.siec(np.array([[(x, y - .035, -.78), (x, y + .035, -.78)] for x in X]), CIEPLA)
    for y in (-1.535, 1.535): B.siec(np.array([[(x, y, -1.02), (x, y, -1.16)] for x in X]), LAMPA)
    return B


# ── Miasto przy starcie: wyspy tarasu (src/game/ringStocznia/wyspy21.js) i budowle kanału wyjęte z gry (tor21/wspolne/eksport_bazy.mjs, miejsce koniec_a) ──
WYSPY = [(-60, 26, [(-28.6, 31, 11.9), (1, 23, 16)]), (26, 83, [(33, 6.4, 18.7), (55.7, 21.7, 13.1)]), (83, 121, [(98.2, 13.4, 7.25)]), (121, 170, [(142.3, 20.3, 14.8)]), (170, 202, [(185.6, 12.9, 8.35)]), (202, 258, [(221.5, 17.7, 9.6), (237.2, 19.7, 18.9)]), (258, 300, [(279.8, 20.1, 13.1)])]


def glebia(s):
    g = 0.0
    for a, b, w in WYSPY:
        if a <= s < b: g = max(max(0.0, h * (1 - ((s - q) / p) ** 2)) for q, p, h in w)
    return min(18.4, g + (.8 * np.sin(s * .55) + .45 * np.sin(s * 1.3 + 1)) * min(1, g / 5)) if g > .3 else 0.0


def wyspy():
    B = Bufor(); X = np.arange(-60, 300.1, .4); G = np.array([glebia(x) for x in X]); od = None
    for i in range(len(X) + 1):
        jest = i < len(X) and G[i] > .4
        if jest and od is None: od = i
        if not jest and od is not None:
            x, g = X[od:i], G[od:i]
            if len(x) > 2:
                P = lambda b, z: np.column_stack([x, b, np.full(len(x), z)]); b0, b1 = np.full(len(x), -2.2), -2.2 - g; w = np.minimum(.55, g * .3); q = np.stack([P(b0, -.62), P(b1 + w, -.62)], 1); B.siec(q, 0, q[..., :2]); B.siec(np.stack([P(b1 + w, -.62), P(b1 + w, -.45), P(b1 + .05, -.45), P(b1 - .25, -.70), P(b1 - .30, -1.25), P(b1 - .22, -1.36), P(b1 + .3, -2.7), P(b1 + 1.4, -4.3)], 1), [1, 1, 1, 1, 2, 1, 3])
            od = None
    return B


def budowle(katalog, promien=6025.0):
    """Budowle kanału i doki z eksportu gry, każda jako jedna siatka na rodzaj: (nazwa, punkty w osiach ringu, normalne, barwy, trójkąty)."""
    O = json.loads((katalog / 'miejsca/koniec_a/opis.json').read_text(encoding='utf-8')); D = (katalog / 'miejsca/koniec_a/dane.bin').read_bytes(); M = json.loads((katalog / 'wspolne/modele.json').read_text(encoding='utf-8'))['modele']; W = (katalog / 'wspolne/modele.bin').read_bytes(); s0 = O['s0'] / 1000
    for n, q in O['partie'].items():
        if n not in M or n.split('-')[0] not in ('Portal', 'Przelot', 'Odprawa', 'Hala', 'Pylon', 'Pasaz', 'Pochylnia', 'Chlodnia', 'Zasilanie', 'Warsztat', 'Korona', 'Kil'): continue
        A = np.frombuffer(D, '<f4', q['ile'], q['od']).reshape(-1, 16).astype(float); m = M[n]; pole = lambda k, i: np.frombuffer(W, '<f4', m[k]['ile'], m[k]['od']).reshape(-1, i).astype(float); P, N, C = pole('poz', 3), pole('nor', 3), pole('kol', 4); I = np.frombuffer(W, '<u4', m['idx']['ile'], m['idx']['od']).reshape(-1, 3); wy = []
        for a in A:
            c, z = a[4], a[5]; S = np.column_stack([a[0] + P[:, 0] * c - P[:, 1] * z, a[1] + P[:, 0] * z + P[:, 1] * c, a[2] + P[:, 2]]) / 1000; r = np.hypot(S[:, 0], S[:, 1] + promien); wy.append(np.column_stack([s0 + np.arctan2(S[:, 0], S[:, 1] + promien) * promien, r - promien, S[:, 2]]))
        yield n, np.vstack(wy), np.tile(N, (len(A), 1)), np.tile(C, (len(A), 1)), np.vstack([I + i * len(P) for i in range(len(A))])
