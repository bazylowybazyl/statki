# WIELKA KOLEJKA · lej w lagunie parku (morze spływa po ścianach, ze środka wylatuje tor) z rurą pod nim oraz tunel za Kurtyną.
# Lej: osie planu, zero w środku lustra (LEJ['s'], h = 0). Tunel: osie planu, zero w punkcie toru przy Kurtynie.
import math
import numpy as np
import projekt as J
from ksztalty import *

F, U = J.F, J.U; R0, R1, GLEB = U.LEJ['r'], 66.0, 190.0; C0 = np.array([*U.LEJ['s'], 0.])


def _srodek(h):
    s = np.linspace(F.s_zn('lej') - 400, F.s_zn('lej') + 200, 600); P = F.ramka(s)[0]; i = int(np.argmin(np.abs(P[:, 2] - h))); return P[i], float(s[i])


def _rura_toru(b, a0, a1, r, ile, n, kol, pierscien, co, dh=-8.0, swiatlo=.7):
    """Obudowa tunelu widziana od środka: ciemne kręgi, co kilka pierścień światła w stalowej ramie, na końcu ciemność."""
    s = np.linspace(a0, a1, ile); P, T, R, U_ = F.ramka(s); f = np.linspace(0, 2 * PI, n, endpoint=False); K = lambda i, q: P[i] + U_[i] * dh + np.outer(np.cos(f), R[i]) * q + np.outer(np.sin(f), U_[i]) * q; G = np.stack([K(i, r) for i in range(ile)]); kk = np.empty((ile - 1, n, 4)); kk[:] = kol
    kk[co // 2::co] = ciemniej(pierscien, swiatlo); kk[co // 2 + 1::co] = STAL; b.plat(G, kk, v=True, zn=P + U_ * dh + np.array([0, 0, 0.]), gladko=True)
    for t in range(len(b.n) - 1, -1, -1): b.n[t] = -b.n[t]; g = np.cross(b.p[t][:, 1] - b.p[t][:, 0], b.p[t][:, 2] - b.p[t][:, 0]); z = (g * b.n[t].sum(1)).sum(1) < 0; b.p[t][z] = b.p[t][z][:, ::-1]; b.n[t][z] = b.n[t][z][:, ::-1]; b.k[t][z] = b.k[t][z][:, ::-1]; break      # patrzy do środka
    return P, T, K


def lej(p=0):
    b = Zbior(); n = (60, 24, 12)[p]; f = np.linspace(0, 2 * PI, n, endpoint=False); W = []; h = []; m = (11, 6, 3)[p]; tt = np.linspace(0, 1, m)
    for t in tt: z = 13.0 - GLEB * t ** 1.25; c, _ = _srodek(z - 10 * t); r = R1 + (R0 - R1) * (1 - t) ** 1.9; W.append(np.column_stack([c[0] + r * np.cos(f), c[1] + r * np.sin(f), np.full(n, z)]))
    W = np.stack(W); c0 = _srodek(14.0)[0] * (1, 1, 0); obr = lambda r, z: np.column_stack([c0[0] + r * np.cos(f), c0[1] + r * np.sin(f), np.full(n, z)])
    pr = [(R0 + 17, 10.0, PORC), (R0 + 17, 13.2, PORC), (R0 + 14.5, 14.7, TURKUS), (R0 + 10.5, 15.0, PORC), (R0 + 4.0, 14.8, PORC), (R0 + 1.0, 13.0, None)]
    for (r0, z0, k), (r1, z1, _) in zip(pr, pr[1:]): b.plat(np.stack([obr(r0, z0), obr(r1, z1)]), k, v=True, zn=np.stack([c0 + (0, 0, -40)] * 2) if z1 > 13.1 else None, gladko=False)
    j = np.arange(n); sm = (np.sin(j * 1.7 * 60 / n) + np.sin(j * .73 * 60 / n + 2) + np.sin(j * 2.9 * 60 / n)) / 3; kol = np.empty((m - 1, n, 4)); sr = np.stack([np.array([*w.mean(0)[:2], w[0, 2] + 60]) for w in W])
    for i in range(m - 1): t = (tt[i] + tt[i + 1]) / 2; c = np.array((.12, .44, .48)) * (1 - t) + np.array((.012, .075, .105)) * t; piana = c * .45 + np.array((.50, .62, .64)) * .55 * (1 - .7 * t); kol[i, :, :3] = np.where((sm > .12)[:, None], piana, c) if p < 2 else c + (piana - c) * .40; kol[i, :, 3] = .88      # z daleka strugi zlewają się w średnią
    b.plat(W, kol, v=True, zn=sr); k = len(b.n) - 1; b.n[k] = -b.n[k]; g = np.cross(b.p[k][:, 1] - b.p[k][:, 0], b.p[k][:, 2] - b.p[k][:, 0]); z = (g * b.n[k].sum(1)).sum(1) < 0
    for q in (b.p, b.n, b.k, b.q): q[k][z] = q[k][z][:, ::-1]
    if p == 0:
        for i in range(10):                                                       # żebra muszli rozcinają spływającą wodę
            a = i * n // 10; A = W[:, a]; do = jedn(np.array([*W[:, a].mean(0)[:2], 0]) * -1 + np.array([*W.mean((0, 1))[:2], 0])); w = np.linspace(2.2, 5.5, m); b.zebro([*(A - do * .8 + (0, 0, -.5)), *(A + do * w[:, None] + (0, 0, 2.0))[::-1]], 2.0, PORC)
    if p < 2:
        for t in (.5, .93): i = int(round(t * (m - 1))); S = np.vstack([W[i], W[i, :1]]); b.rura(S * 1.0 + (np.array([*W[i].mean(0)[:2], S[0, 2]]) - S) * .02, 2.0, TURKUS, 4 if p == 0 else 3, (False, False))
    b2 = Zbior(); P, T, K = _rura_toru(b2, _srodek(-150)[1], F.s_zn('lej') - 900, 64.0, (31, 9, 3)[p], (24, 10, 6)[p], SMOLA, TURKUS, 5); b2.denko(K(-1, 64.0), (.004, .006, .008, 0.), jedn(P[0] - P[-1])); b.wstaw(b2); return Zbior().wstaw(b, None, -C0)


def tunel(p=0):
    s0 = F.s_zn('kurtyna'); b = Zbior(); P, T, K = _rura_toru(b, s0 + 60, s0 + 760, 57.0, (36, 10, 3)[p], (22, 10, 6)[p], GRAFIT, (1.0, .045, .38, .81), 6, swiatlo=.8); b.denko(K(-1, 57.0), (.004, .006, .008, 0.), jedn(P[0] - P[-1])); return Zbior().wstaw(b, None, -miejsce_tunelu())


def miejsce_tunelu(): return np.round(F.ramka(F.s_zn('kurtyna'))[0], 3)


if __name__ == '__main__': print('lej', [lej(p).ile for p in range(3)], 'tunel', [tunel(p).ile for p in range(3)])
