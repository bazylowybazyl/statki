# ZAPADLISKO · moduły murów w trzech światłach: „Podszewka” z części Budynki (../budynki/wypiek/podszewka_*.npz) z barwą piętra i światłem jej
# własnych lamp zapisanym w wierzchołkach. 0 — złoto (dwa górne mury), 1 — bursztyn (górna połowa trzeciego), 2 — magenta (reszta do wody).
import numpy as np
from pathlib import Path
from detal import swiec
from miara import odwroc_tyly
from siatka import S

WYPIEK = Path(__file__).resolve().parent.parent / 'budynki/wypiek'
TONY = ('zloty', 'bursztyn', 'neon')
SWIATLO = np.array([(.86, .50, .19), (1.0, .43, .13), (1.0, .13, .42)])                  # lampy piętra
KAMIEN_ = np.array([(.40, .335, .245), (.29, .185, .115), (.135, .115, .125)])          # barwa, ku której schodzi ściana
NEON = np.array([(1.0, .06, .36, .85), (.10, .70, .95, .85), (1.0, .45, .12, .85), (.55, .20, 1.0, .85)])


def gotowe(): return all((WYPIEK / f'podszewka_{i}.npz').exists() for i in range(4))


def _surowy(i, p):
    """Zapis wypieku Budynków → trójkąty umowy (Y zmienia znak, kolejność się odwraca)."""
    with np.load(WYPIEK / f'podszewka_{i}.npz') as z:
        n = f'p{p}'; *lo, sk = z[n + '.o']; f = np.array((1.0, -1.0, 1.0)); P = ((z[n + '.p'].astype(float) * sk + lo).reshape(-1, 3, 3) * f)[:, ::-1]; N = ((z[n + '.n'].astype(float) / 127).reshape(-1, 3, 3) * f)[:, ::-1]; return P, N / np.maximum(np.linalg.norm(N, axis=2, keepdims=True), 1e-6), z[n + '.k'][z[n + '.i'].reshape(-1, 3)[:, ::-1]].astype(float)


def _lampy(P, C, ton):
    """Świecące kawałki pełnego modelu zebrane w komórki 11 m: miejsce, barwa, zasięg plamy."""
    m = C[:, 0, 3] > .55; T = P[m]; k = C[m, 0]; A = np.linalg.norm(np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]), axis=1) / 2 + .15; s = T.mean(1); _, nr = np.unique(np.floor(s / 11).astype(int), axis=0, return_inverse=True); nr = nr.ravel(); n = nr.max() + 1; w = np.bincount(nr, A); q = np.column_stack([np.bincount(nr, A * s[:, a]) / w for a in range(3)]); b = np.column_stack([np.bincount(nr, A * k[:, a]) / w for a in range(3)]); b /= np.maximum(b.max(1, keepdims=True), .05); moc = np.clip(.16 + .055 * np.sqrt(w), .2, .8)
    q[:, 1] -= 2.5; b = b * .35 + SWIATLO[ton] * .65; return np.column_stack([q, b * moc[:, None], np.full(n, 7.5)])


OD_PRZEPASCI = [(a, e) for a, e in ((0, 0), (0, .35), (0, -.35), (.7, .1), (-.7, .1), (.45, .4), (-.45, .4), (.45, -.3), (-.45, -.3))]
def mur(ton, i, lod=0):
    P0, _, C0 = _surowy(i, 0); P, N, C = (P0, _, C0) if lod == 0 else _surowy(i, lod); P, N, C = P.copy(), N.copy(), C.copy(); m = odwroc_tyly(P, N, OD_PRZEPASCI); C[m] = C[m][:, ::-1]; w = np.abs(C[..., 3] - .57) < .004; C[w, 3] = 0; C[w, :3] = np.clip(C[w, :3] * 1.6, .05, .6); k = C[..., 3]; zim = (k > .78) & ((C[..., 2] > C[..., 1] * 1.15) | (C[..., 1] > C[..., 0] * 1.3)); sc = k < .3
    if ton < 2: C[zim] = (*(SWIATLO[ton] * (.85, .8, .7)), .81)
    else:                                                                                       # dół: co trzecia lampa zmienia się w neon
        g = (np.floor(P.mean(1)[:, 0] / 19) * 7 + np.floor(P.mean(1)[:, 2] / 17) * 3).astype(int); m = (k[:, 0] > .78) & (g % 3 == 0); C[m] = NEON[g[m] % 4][:, None]
    jas = C[..., :3].max(-1, keepdims=True); szary = jas - C[..., :3].min(-1, keepdims=True) < .22; w = np.where(szary, (.72, .72, .62)[ton], .25); cel = KAMIEN_[ton] * (.45 + 1.15 * jas); C[..., :3] = np.where(sc[..., None], C[..., :3] * (1 - w) + cel * w, C[..., :3]); s = S(lod); s._p, s._n, s._c, s._l = [P], [N], [np.clip(C, 0, 1)], [np.zeros_like(P)]
    gl = lambda q: np.clip((q[:, 1] + 40) / 70, 0, 1); return swiec(s, _lampy(P0, C0, ton), 4.0, lambda q, n: (((.15, .13, .11)[ton] + (.30, .24, .17)[ton] * gl(q) * np.where(n[:, 2] < -.5, 1.3, 1.0))[:, None] * SWIATLO[ton]))
