# ŹRÓDŁO WELONU · narzędzia brył w czystym numpy: krzywe, ramy wzdłuż krzywej i skóry z przekrojów. Osie planu (x lot, g w głąb, h góra).
import math
import sys
from pathlib import Path
import numpy as np

sys.path.append(str(Path(__file__).resolve().parents[1] / 'palma'))
from siatka import Siatka, jedn  # noqa: E402,F401

PI = math.pi
# Paleta: barwa liniowa i kod powierzchni wspólnego materiału miasta (0,17 mosiądz, 0,52 lustro wody, 0,81 linia światła)
PORC, PORC_C, KREM = (.80, .77, .70, 0.), (.60, .575, .52, 0.), (.58, .53, .43, 0.)
GRANAT, GRAFIT, STAL = (.020, .028, .046, 0.), (.055, .057, .062, 0.), (.17, .175, .185, 0.)
ZLOTO, MIEDZ = (.46, .29, .09, .17), (.40, .165, .065, .17)
LINIA, CICHA, LAMPA, TURKUS = (1.0, .57, .22, .81), (.50, .27, .09, .81), (1.0, .74, .44, .99), (.10, .62, .62, .81)
WODA = (.035, .33, .37, .52)


def krzywa(P, n, gestosc=40):
    """Gładka krzywa przez punkty P (Catmull–Rom), n punktów co równą drogę."""
    P = np.asarray(P, float); Q = np.concatenate([2 * P[:1] - P[1:2], P, 2 * P[-1:] - P[-2:-1]]); t = np.linspace(0, 1, gestosc, endpoint=False)[:, None]; W = []
    for i in range(len(P) - 1): a, b, c, d = Q[i:i + 4]; W.append(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t ** 2 + (3 * b - 3 * c + d - a) * t ** 3))
    W = np.concatenate([*W, P[-1:]]); return rowno(W, n)


def rowno(W, n):
    s = droga(W); q = np.linspace(0, s[-1], n) if np.isscalar(n) else np.asarray(n, float); return np.stack([np.interp(q, s, W[:, k]) for k in range(W.shape[1])], 1)


def droga(P): return np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P[:, :3], axis=0), axis=1))])
def gl(a, b, x): t = np.clip((np.asarray(x, float) - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)


def ramy(P, przod):
    """Rama wzdłuż krzywej: T kierunek, F przód (rzut `przod` prostopadły do T), B w bok (T × F)."""
    T = jedn(np.gradient(P, axis=0)); F = np.broadcast_to(np.asarray(przod, float), P.shape); F = jedn(F - (F * T).sum(1, keepdims=True) * T); return T, F, np.cross(T, F)


def skora(b, R, c, na=1, srodek=None):
    """Powierzchnia R (n, m, 3) z gładkimi normalnymi. `na` 1: na zewnątrz od `srodek` (n, 3), −1: do niego. `c` — barwa albo (n − 1, m − 1, 4)."""
    R = np.asarray(R, float); n, m = R.shape[:2]; U = np.gradient(R, axis=0); V = np.gradient(R, axis=1); N = np.cross(U, V); S = R.mean(1) if srodek is None else np.asarray(srodek, float); z = np.sign((N * (R - S[:, None])).sum((1, 2)).sum()) or 1; N = jedn(N) * z * na
    q = lambda A: np.stack([A[:-1, :-1], A[1:, :-1], A[1:, 1:], A[:-1, 1:]], 2).reshape(-1, 4, A.shape[-1]); C = np.asarray(c, float); C = np.broadcast_to(C, (n - 1, m - 1, 4)).reshape(-1, 4) if C.ndim != 3 or C.shape[2] == 4 else C
    b.czworokaty(q(R), C, q(N))


def przekroj(P, F, B, u, d): return P[:, None] + B[:, None] * np.asarray(u, float)[..., None] + F[:, None] * np.asarray(d, float)[..., None]


def obrecz(b, S, os, r0, r1, dl, c, n=20, c_boku=None, od=0.0, do=2 * PI, odnies=None):
    """Pierścień dookoła osi `os` w S: promienie r0 (wewnątrz) i r1, długość dl. Przekrój ośmiokąta spłaszczonego do czterech ścian ze ścięciem."""
    os = jedn(os); x = np.cross(os, (0, 0, 1.) if abs(os[2]) < .9 else (1., 0, 0)) if odnies is None else np.asarray(odnies, float) - os * np.dot(odnies, os); x = jedn(x); y = np.cross(os, x); f = np.linspace(od, do, n + 1); K = np.cos(f)[:, None] * x + np.sin(f)[:, None] * y; q = min((r1 - r0) * .28, dl * .28)
    prof = [(r0, -dl / 2, c_boku), (r1 - q, -dl / 2, c), (r1, -dl / 2 + q, c), (r1, dl / 2 - q, c), (r1 - q, dl / 2, c_boku), (r0, dl / 2, None)]
    for (ra, ha, k), (rb, hb, _) in zip(prof, prof[1:]):
        k = c if k is None else k; no = jedn(K * (hb - ha) + os * (ra - rb)); b.pasmo(S + K * ra + os * ha, S + K * rb + os * hb, k, no)
    no = -K; b.pasmo(S + K * r0 - os * dl / 2, S + K * r0 + os * dl / 2, c_boku or c, no)
