# OBRYS RURY JEDNEGO TORU (y, h od osi szyny): wspólny dla rur, gardzieli portalu i wlotów komór. Światło ±1000 × (−450…+700) jest skrajnią, obudowa mieści
# się w ±1180 i −690…+780, więc przekrój to prawie prostokąt z mocno zaokrąglonymi narożami (superelipsa o wykładniku 7).
import numpy as np

A_, B_, H0, WYK = 1146.0, 734.0, 26.0, 7.0           # półszerokość, półwysokość, środek i wykładnik
DNO = -690.0


def polowa(n=30, dno=DNO):
    """Prawa połowa od posadzki do klucza: (n + 4, 2)."""
    t = np.linspace(-.62, np.pi / 2, n); y = A_ * np.maximum(np.cos(t), 0) ** (2 / WYK); h = H0 + B_ * np.sign(np.sin(t)) * np.abs(np.sin(t)) ** (2 / WYK); m = h > -455; P = np.column_stack([y, h])[m]; P[-1, 0] = 0.0
    P = _rowno(P, n); return np.concatenate([[(800.0, dno), (836.0, dno + 6), (1052.0, -520.0)], P])


def _rowno(P, n):
    """Punkty co równą drogę, z zagęszczeniem w narożu (tam, gdzie obrys skręca)."""
    G = []
    for a, b in zip(P, P[1:]): G.append(np.linspace(a, b, 24, endpoint=False))
    G = np.concatenate([*G, P[-1:]]); d = np.linalg.norm(np.diff(G, axis=0), axis=1); T = np.diff(G, axis=0) / np.maximum(d, 1e-9)[:, None]; k = np.concatenate([[0], np.arccos(np.clip((T[1:] * T[:-1]).sum(1), -1, 1))]); w = np.concatenate([[0], np.cumsum(d / 60 + k * 9)])
    return np.stack([np.interp(np.linspace(0, w[-1], n), w, G[:, j]) for j in (0, 1)], 1)


def caly(n=30, dno=DNO):
    """Obie strony jednym ciągiem: od posadzki od kosmosu przez klucz do posadzki od planety."""
    P = polowa(n, dno); L = P[::-1][1:].copy(); L[:, 0] *= -1; return np.concatenate([P, L])


def y_dla(h, n=200):
    P = polowa(n); return float(np.interp(h, P[:, 1], P[:, 0]))


if __name__ == '__main__':
    P = polowa(); print(P.round(0).tolist()); print('naroże skrajni', y_dla(700.0), y_dla(-449.0))
