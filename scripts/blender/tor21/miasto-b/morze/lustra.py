# PALMA NOVA W GRZE · MORZE: osiem luster zatok palmy. Brzeg wody z projektu (oczko 13 m, cięcie po progu) zostaje, środek skleja się w prostokąty.
import numpy as np
import uklad as U

OCZKO, U0, NAJ = 13.0, -2300.0, 12


def sklej(V, F):
    """Wierzchołki w planie i trójkąty → (n, 3, 3) trójkąty w planie, wszystkie licem w górę (kolejność w osiach planu: przeciw zegarowi)."""
    T = V[F]; u, v = U.w_osi(T[..., 0], T[..., 1]); s = np.sign(v.mean(1)); s[s == 0] = 1; h = np.rint((T[:, 0, 2] - U.H_WODY) / U.DH).astype(int); a, b = (u - U0) / OCZKO, np.abs(v) / OCZKO
    ra, rb = np.rint(a), np.rint(b); siatka = (np.abs(a - ra).max(1) < .02) & (np.abs(b - rb).max(1) < .02) & (np.ptp(ra, 1) == 1) & (np.ptp(rb, 1) == 1); i, j = ra.min(1).astype(int), rb.min(1).astype(int); W = []; zuzyte = np.zeros(len(T), bool)
    for hh in np.unique(h):
        for z in (-1, 1):
            m = siatka & (h == hh) & (s == z); nr = np.flatnonzero(m); L = np.zeros((520, 260), np.int8); np.add.at(L, (i[nr], j[nr]), 1); pelne = L == 2; zuzyte[nr[pelne[i[nr], j[nr]]]] = True; P = pelne.copy()
            for x, y in np.argwhere(pelne):
                if not P[x, y]: continue
                dx = 1
                while dx < NAJ and P[x + dx, y]: dx += 1
                dy = 1
                while dy < NAJ and P[x:x + dx, y + dy].all(): dy += 1
                P[x:x + dx, y:y + dy] = False; A, B = U0 + OCZKO * np.array([x, x + dx, x + dx, x]), z * OCZKO * np.array([y, y, y + dy, y + dy]); X, G = U.osiowo(A, B); q = np.column_stack([X, G, np.full(4, U.h_basenu(hh))]); W += [q[[0, 1, 2]], q[[0, 2, 3]]]
    W = np.concatenate([np.array(W), T[~zuzyte]]); d1, d2 = W[:, 1, :2] - W[:, 0, :2], W[:, 2, :2] - W[:, 0, :2]; p = d1[:, 0] * d2[:, 1] - d1[:, 1] * d2[:, 0]; W = W[np.abs(p) > .2]; p = p[np.abs(p) > .2]; W[p < 0] = W[p < 0][:, ::-1]; return W


def pole(W): d1, d2 = W[:, 1, :2] - W[:, 0, :2], W[:, 2, :2] - W[:, 0, :2]; return float(np.abs(d1[:, 0] * d2[:, 1] - d1[:, 1] * d2[:, 0]).sum() / 2)
