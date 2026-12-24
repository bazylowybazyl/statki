# ZAPADLISKO · miara modelu z daleka: maska, średnia barwa w dzień i w nocy z rzutu równoległego, wyrównanie poziomów do pełnego modelu. Czysty numpy.
import math
import numpy as np


def rzut(s, kier, px, okno=None, numery=False):
    """Rzut równoległy przodów: (maska, średnia barwa dzienna i świecąca, tyły bliżej niż przód)."""
    P = s['poz'].astype(float); az, el = kier; d = -np.array([math.sin(az) * math.cos(el), -math.cos(az) * math.cos(el), math.sin(el)]); u = np.array([math.cos(az), math.sin(az), 0]); v = np.cross(d, u); v = v if v[2] > 0 else -v; X = np.stack([P @ u, P @ v, P @ d], 1); lo, hi = okno or (X[:, :2].min(0), X[:, :2].max(0)); h = (hi - lo).max() / px; W, H = (np.ceil((hi - lo) / h).astype(int) + 2); t = X.reshape(-1, 3, 3).copy(); w = np.cross(P.reshape(-1, 3, 3)[:, 1] - P.reshape(-1, 3, 3)[:, 0], P.reshape(-1, 3, 3)[:, 2] - P.reshape(-1, 3, 3)[:, 0]) @ d; t[w >= 0, :, 2] += .4                             # arkusz dwustronny: przy równej głębi liczy się przód
    gl = np.full(W * H, 1e18); kto = np.full(W * H, -1); q = t.copy(); q[..., :2] = (q[..., :2] - lo) / h + 1; e = np.maximum(np.linalg.norm(q[:, 1, :2] - q[:, 0, :2], axis=1), np.maximum(np.linalg.norm(q[:, 2, :2] - q[:, 0, :2], axis=1), np.linalg.norm(q[:, 2, :2] - q[:, 1, :2], axis=1))); n = np.clip(np.ceil(e * 1.45), 1, 900).astype(int)
    for k in np.unique(n):                                                                       # próbki na trójkątach gęściej niż piksel
        m = np.nonzero(n == k)[0]; i, j = np.meshgrid(np.arange(k), np.arange(k)); z = i + j < k; a_, b_ = (i[z] + 1 / 3) / k, (j[z] + 1 / 3) / k
        for c in range(0, len(m), max(1, 400000 // len(a_))):
            r = m[c:c + max(1, 400000 // len(a_))]; Q = q[r]; S = Q[:, None, 0] + a_[None, :, None] * (Q[:, None, 1] - Q[:, None, 0]) + b_[None, :, None] * (Q[:, None, 2] - Q[:, None, 0]); S = S.reshape(-1, 3); nr = np.repeat(r, len(a_)); x, y = S[:, 0].astype(int), S[:, 1].astype(int); ok = (x >= 0) & (y >= 0) & (x < W) & (y < H); ix = (y * W + x)[ok]; z_, nr = S[ok, 2], nr[ok]; o = np.lexsort((-z_, ix)); ix, z_, nr = ix[o], z_[o], nr[o]
            if not len(ix): continue
            ost = np.append(ix[1:] != ix[:-1], True); ix, z_, nr = ix[ost], z_[ost], nr[ost]; b = z_ < gl[ix]; gl[ix[b]] = z_[b]; kto[ix[b]] = nr[b]
    przod = w < 0; m = kto >= 0; pr = np.zeros(len(kto), bool); pr[m] = przod[kto[m]]
    if numery: return kto, pr
    K = s['kol'].reshape(-1, 3, 4).mean(1).astype(float); L = s['luna'].reshape(-1, 3, 3).mean(1).astype(float); kod = K[:, 3]; moc = np.where(kod < .55, 0, np.where(kod < .77, .64, 1.89)); okna = np.abs(kod - .35) < .02; dz = np.where(okna[:, None], (.10, .075, .055), np.where(moc[:, None] > 0, 0, K[:, :3] * .55)); no = np.where(okna[:, None], (.104, .053, .025), np.where(moc[:, None] > 0, K[:, :3] * moc[:, None], K[:, :3] * L)); g = kto[pr]; return pr, dz[g].mean(0) if len(g) else np.zeros(3), no[g].mean(0) if len(g) else np.zeros(3), float((m & ~pr).sum() / max(1, m.sum())), (lo, hi)


KIERUNKI = ((0.0, .35), (1.6, .35), (3.2, .6), (.8, 1.1))
def wyrownaj(s, wzor, px=110, kier=KIERUNKI):
    """Poziom dostaje średnią barwę ścian (dzień) i średnie światło (noc) pełnego modelu; siatka zmieniana na miejscu."""
    ok = [rzut(wzor, q, px) for q in kier]; W = np.array([1.0 * o[0].sum() for o in ok]); W /= W.sum(); sr = lambda R, i: sum(w * r[i] for w, r in zip(W, R)); d0, n0 = sr(ok, 1), sr(ok, 2); kod = s['kol'][:, 3]; pow_ = (kod < .55) & (np.abs(kod - .35) > .02); sw = (kod >= .55) & (kod < .87)
    for krok in range(3):
        R = [rzut(s, q, px, o[4]) for q, o in zip(kier, ok)]; d, n = sr(R, 1), sr(R, 2)
        if krok == 0: s['kol'][pow_, :3] = np.clip(s['kol'][pow_, :3] * np.clip(d0 / np.maximum(d, 1e-3), .55, 1.8), 0, 1).astype(np.float32); continue
        jas = lambda v: float(v @ (.3, .59, .11)); f = np.clip(jas(n0) / max(jas(n), 1e-4), .25, 1.0); s['luna'] *= np.float32(f); s['kol'][sw, :3] *= np.float32(f); brak = np.maximum(n0 - n * f, 0)
        if pow_.any(): s['luna'][pow_] = np.clip(s['luna'][pow_] + brak / np.maximum(s['kol'][pow_, :3].mean(0), .02), 0, 4).astype(np.float32)
    return s


def odwroc_tyly(P, N, kierunki, px=260):
    """Trójkąty (n, 3, 3), które z podanych kierunków widać wyłącznie od tyłu, dostają drugi zwrot. Zwraca maskę odwróconych."""
    n = len(P); s = dict(poz=P.reshape(-1, 3)); przod, tyl = np.zeros(n, int), np.zeros(n, int)
    for q in kierunki: kto, pr = rzut(s, q, px, numery=True); przod += np.bincount(kto[pr], minlength=n); tyl += np.bincount(kto[(kto >= 0) & ~pr], minlength=n)
    m = (tyl > 0) & (przod == 0); P[m] = P[m][:, ::-1]; N[m] = -N[m][:, ::-1]; return m
