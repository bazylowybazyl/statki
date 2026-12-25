# OBUDOWA TUNELU Z LAMELI: jeden sposób na skorupę rury, tunelu pod miastem i komory. Obrys (y, h) dzieli się na długie lamele; każda zachodzi na następną,
# a w uskoku biegnie wstęga światła albo ciemna fuga z mosiądzem. Żebra idą po tym samym obrysie.
import numpy as np
from narz_lewa import *


class Obudowa:
    """`P` — gęsty obrys od dołu ściany do końca (punkty y, h), `granice` — udziały długości 0…1, `zwis(u)` — ile najwyżej lamela wisi nad obrysem [m],
    `srodek` — punkt (y, h), ku któremu patrzy skorupa."""
    def __init__(s, P, granice, zwis, srodek=(0.0, 40.0), fala=None, okres=946.0):
        s.P = np.asarray(P, float); s.d = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(s.P, axis=0), axis=1))]); s.dl = s.d[-1]; s.d = s.d / s.dl; s.N = obrys_n(s.P, srodek)
        s.g, s.zw, s.sr, s.f, s.okres = granice, zwis, srodek, fala or [0.0] * len(granice), okres

    def pkt(s, u):
        f = lambda T: np.stack([np.interp(u, s.d, T[:, k]) for k in (0, 1)], -1); n = f(s.N); return f(s.P), n / np.maximum(np.linalg.norm(n, axis=-1, keepdims=True), 1e-9)

    def u_dla(s, y=None, h=None):
        """Udział długości najbliższy podanemu y albo h (pierwsze przecięcie)."""
        k, w_ = (0, y) if y is not None else (1, h); v = s.P[:, k] - w_; i = np.nonzero(v[:-1] * v[1:] <= 0)[0][0]; return float(s.d[i] + (s.d[i + 1] - s.d[i]) * abs(v[i]) / max(abs(v[i]) + abs(v[i + 1]), 1e-9))

    def _ku(s, zn): return lambda q: np.stack([0 * q[:, 0], zn * s.sr[0] - q[:, 1], s.sr[1] - q[:, 2]], 1)

    def lamele(s, xs, zn, barwy, swiatla, fala=0.0, n=5, od=0, do=None, prog=2.0, koniec=True):
        """Lamele `od`…`do`; `swiatla` = {numer granicy: barwa}. zn = −1 odbija na stronę planety."""
        xs = np.asarray(xs, float); f = fala * (.5 + .5 * np.cos(2 * math.pi * xs / s.okres)); g = [np.full(len(xs), a) + b * f for a, b in zip(s.g, s.f)]; do = len(s.g) - 1 if do is None else do
        def pkt(u, h): p, no = s.pkt(u); q = p + no * h[..., None]; q[..., 0] *= zn; return q
        for k in range(od, do):
            u = np.linspace(0, 1, (n[k] if isinstance(n, (list, tuple)) else n) + 1); U = g[k][:, None] * (1 - u) + g[k + 1][:, None] * u; w0, w1 = s.zw(g[k + 1]), 0 * g[k] + prog; H = w1[:, None] * (1 - u) + w0[:, None] * u
            siec_ku(np.concatenate([np.broadcast_to(xs[:, None, None], (*U.shape, 1)), pkt(U, H)], 2), barwy[k % len(barwy)], s._ku(zn), kat=40)
            if k == do - 1 and not koniec: continue
            a, b = pkt(g[k + 1], w0), pkt(g[k + 1], 0 * w0 + prog); t = np.array((0, .16, .84, 1)); Q = np.stack([np.column_stack([xs, a + (b - a) * q]) for q in t], 1); m = (MOS, swiatla.get(k + 1, GRA), GRA); du = pkt(g[k + 1] + .004, w0) - pkt(g[k + 1] - .004, w0); kier = np.concatenate([[0.0], du.mean(0)]); siec_ku(Q, lambda i, j: m[j], kier, kat=20)

    def zebro(s, x, sz, h, m, zn=1, od=0.0, do=1.0, n=24, prof=None, barwa=(KOSC, PORC, MOS), dodatek=4.0):
        """Żebro o połowie szerokości `sz` i wysokości najwyżej `h` (nad narożem tyle, ile pozwala skrajnia), z nitką światła `m` w grzbiecie."""
        u = np.linspace(od, do, n + 1); p, no = s.pkt(u); g = np.minimum(h, s.zw(u) + dodatek); K_, P_, M_ = barwa
        pr = prof or [(-sz, 0, K_), (-sz, .55, P_), (-sz * .45, .92, M_), (-sz * .30, 1, m), (sz * .30, 1, M_), (sz * .45, .92, P_), (sz, .55, K_), (sz, 0, K_)]
        Q = lambda k: (p + no * (g * k)[:, None]) * (zn, 1); P = np.stack([np.column_stack([np.full(len(p), x + dx), Q(k)]) for dx, k, _ in pr], 1); N3 = np.column_stack([0 * u, no * (zn, 1)]); sr = np.column_stack([np.full(len(p), x), p * (zn, 1)])
        siec_ku(P, lambda i, j: pr[j][2], lambda q: np.stack([(q[:, 0] - x) * 2, *(np.repeat(((N3[1:] + N3[:-1]) / 2)[:, None], len(pr) - 1, 1).reshape(-1, 3)[:, 1:] * 60).T], 1), kat=24)
        return sr
