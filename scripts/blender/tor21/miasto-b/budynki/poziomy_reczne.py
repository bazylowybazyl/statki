# BUDYNKI MIASTA B · bryły poziomu 2 pisane z tego samego przepisu co budynek. Tylko tam, gdzie automat gubi gest: „Wir” to cienka sprężyna
# na czterech pniach, a powłoka z wokseli albo ją urywa, albo zlepia. → trójkąty (m, 3, 3)
import math
import numpy as np


def _rura(R):
    """Pierścienie przekrojów R[i, j, 3] (obieg zamknięty po j) → trójkąty."""
    a, b = R[:-1], R[1:]; c, d = np.roll(a, -1, 1), np.roll(b, -1, 1); return np.concatenate([np.stack([a, c, d], 2).reshape(-1, 3, 3), np.stack([a, d, b], 2).reshape(-1, 3, 3)])


def wir(S):
    import wir as W
    s = W.Sprezyna(910.0); i = np.linspace(0, len(s.t) - 1, 44).round().astype(int); w = lambda p, q: s.c[i] + s.e[i] * (s.b[i] * p)[:, None] + np.array((0, 0, 1.0)) * q; T = [_rura(np.stack([w(-.72, 0), w(1, 0), w(1, 43), w(-.72, 43)], 1))]
    a = np.arange(33) * 2 * math.pi / 32; e = np.stack([np.cos(a), np.sin(a), 0 * a], 1); r, b, z = s.r[-1], s.b[-1], s.ZR; k = lambda p, q: e * (r + b * p) + np.array((0, 0, z + q)); T.append(_rura(np.stack([k(-1, 0), k(1, 0), k(1, 43), k(-1, 43)], 1)))
    t = np.linspace(0, 1, 9); h = 50 + (s.ZR - 48) * t; rr = np.interp(t, (0, .05, .16, .5, .86, .95, 1), (20, 14, 11.5, 10, 10.5, 13, 19)) * 1.05; q = s.promien(h) - 1.5
    for j in range(4):
        f = j * math.pi / 2 + math.pi / 4 - np.clip((h - 58) / (s.ZR - 57), 0, 1) * .95; o = np.stack([np.cos(f), np.sin(f), 0 * f], 1); st = np.stack([-np.sin(f), np.cos(f), 0 * f], 1); c = o * q[:, None] + np.stack([0 * h, 0 * h, h], 1); T.append(_rura(np.stack([c + (o * math.cos(g) + st * math.sin(g)) * rr[:, None] for g in (0, 1.257, 2.513, 3.770, 5.027)], 1)))
    prof = [(302, -3), (302, 27), (273, 29), (273, 55), (257, 57), (257, 85), (217, 85), (104, 31), (.5, 31)]; g = np.arange(28) * 2 * math.pi / 28      # cokół i misa areny: promienie z `wir.arena`
    T.append(_rura(np.stack([np.stack([r_ * np.cos(g), r_ * .95 * np.sin(g), np.full(28, z_)], 1) for r_, z_ in prof]))); return np.concatenate(T)


def podszewka(S):
    """Mur Zapadliska z daleka: ten sam schodkowy przekrój (trzy arkady, dwa pokłady, nadwieszony bulwar) wyciągnięty na całą długość."""
    P = [(60, -133), (60, -131), (1, -131), (-4, -127), (-4, -103), (3, -98), (3, -88), (-24, -87), (-32, -83), (-32, -56), (-26, -52), (-23, -49), (-23, -42), (-47, -41), (-55, -37), (-52, -19), (-20, -15), (-18, -10), (-18, 1), (-70, 1)]; X = np.linspace(-118.25, 118.25, 13); T = []
    for (y0, z0), (y1, z1) in zip(P, P[1:]):
        xs = X if abs(z1 - z0) > 9 else X[::4]; a = lambda x, y, z: np.stack([x, np.full(len(x), float(y)), np.full(len(x), float(z))], 1); A, B, C, D = a(xs[1:], y0, z0), a(xs[:-1], y0, z0), a(xs[:-1], y1, z1), a(xs[1:], y1, z1); T += [np.stack([A, B, C], 1), np.stack([A, C, D], 1)]
    for s in (-1, 1): c = np.array([(s * 118.25, y, z) for y, z in P]); o = np.array((s * 118.25, -70.0, -133.0)); i = np.arange(len(c) - 1); q = np.stack([np.broadcast_to(o, (len(i), 3)), c[i], c[i + 1]], 1); T.append(q if s > 0 else q[:, ::-1])
    return np.concatenate(T)


RECZNE = {'wir': wir, **{f'podszewka_{i}': podszewka for i in range(4)}}
