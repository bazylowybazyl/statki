# SZKICOWNIK: obraz modułów dworca w samym numpy (bez Blendera i karty), do sprawdzania bryły, kadru i skali, gdy kolejka renderów stoi.
# Rysuje punktami: każdy czworokąt dostaje tyle próbek, ile pikseli zajmuje, a bufor głębi wybiera najbliższą. Słońce z mapą cienia tą samą
# metodą, światło nieba, świecące kody. Pamięć ok. 1 GB, czas 10–40 s.
#   python scripts/blender/dworzec21/szkic.py gra [szer=1400] [x=0]        kadry w `KADRY` na dole; wynik .tmp/dworzec21/szkic/<kadr>.png
import sys
import time
from pathlib import Path
import numpy as np
from PIL import Image
sys.path.insert(0, str(Path(__file__).resolve().parent))
import barwy

T = barwy.tabela()
SLONCE = np.array([-.52, -.42, .74]); SLONCE /= np.linalg.norm(SLONCE)


class Scena:
    def __init__(self): self.p, self.m = [], []

    def dodaj(self, bufor, miejsca, strona=1):
        """miejsca [(x, y, z[, obrót])…] w układzie ringu; strona jak w `Bufor.gotowe`."""
        P, _, M = bufor.tablice(); P = P.astype(np.float32)
        if strona < 0: P = P[:, ::-1] * np.array([1, -1, 1], np.float32)
        for x, y, z, *k in miejsca:
            c, s = (np.cos(k[0]), np.sin(k[0])) if k else (1.0, 0.0); self.p.append((P @ np.array([[c, s, 0], [-s, c, 0], [0, 0, 1]], np.float32)) + np.array([x, y, z], np.float32)); self.m.append(M.astype(np.uint8))

    def gotowe(self, najdluzszy=70.0):
        P, M = np.concatenate(self.p), np.concatenate(self.m)
        for _ in range(9):                                                      # długie listwy dzielone wzdłuż dłuższego boku
            a, b = np.linalg.norm(P[:, 1] - P[:, 0], axis=1), np.linalg.norm(P[:, 3] - P[:, 0], axis=1); a = np.maximum(a, np.linalg.norm(P[:, 2] - P[:, 3], axis=1)); b = np.maximum(b, np.linalg.norm(P[:, 2] - P[:, 1], axis=1)); d = np.maximum(a, b) > najdluzszy
            if not d.any(): break
            Q, q, w = P[d], M[d], (a >= b)[d]; r = np.where(w[:, None], [0, 1, 2, 3], [1, 2, 3, 0]); Q = np.take_along_axis(Q, r[:, :, None], 1); e, f = (Q[:, 0] + Q[:, 1]) / 2, (Q[:, 2] + Q[:, 3]) / 2
            P = np.concatenate([P[~d], np.stack([Q[:, 0], e, f, Q[:, 3]], 1), np.stack([e, Q[:, 1], Q[:, 2], f], 1)]); M = np.concatenate([M[~d], q, q])
        return P, M


def punkty(P, U, W, H, gest, porcja=3_000_000, los=np.random.default_rng(1)):
    """Próbki czworokątów o rogach w ekranie U (n, 4, 2) [px]: → kolejne porcje (numer ściany, u, v)."""
    a = np.abs(np.cross(U[:, 2] - U[:, 0], U[:, 3] - U[:, 1]) if False else (U[:, 2, 0] - U[:, 0, 0]) * (U[:, 3, 1] - U[:, 1, 1]) - (U[:, 2, 1] - U[:, 0, 1]) * (U[:, 3, 0] - U[:, 1, 0])) / 2
    obw = np.max(np.abs(U - np.roll(U, 1, 1)).max(2), 1); n = np.minimum(np.ceil(a * gest + obw * 1.2 + .6), 4e5).astype(np.int64); s = np.cumsum(n); i = 0
    while i < len(n):
        j = max(i + 1, int(np.searchsorted(s, (s[i - 1] if i else 0) + porcja))); k = np.repeat(np.arange(i, j), n[i:j]); yield k, los.random(len(k), np.float32), los.random(len(k), np.float32); i = j


def bufor_glebi(P, rzut, W, H, gest=2.2):
    """→ (numer najbliższej ściany albo −1, głębia) w pikselach; rzut(P) → (x, y, głębia > 0) rogów, NaN poza kadrem."""
    U = rzut(P.reshape(-1, 3)).reshape(-1, 4, 3); ok = np.isfinite(U).all((1, 2)); lo, hi = U[..., :2].min(1), U[..., :2].max(1); ok &= (hi[:, 0] > 0) & (lo[:, 0] < W) & (hi[:, 1] > 0) & (lo[:, 1] < H); nr = np.flatnonzero(ok); U = U[nr]
    klucz = np.full(W * H, np.iinfo(np.uint64).max, np.uint64)
    for k, u, v in punkty(None, U[..., :2], W, H, gest):
        q = U[k]; u, v = u[:, None], v[:, None]; r = (q[:, 0] * (1 - u) + q[:, 1] * u) * (1 - v) + (q[:, 3] * (1 - u) + q[:, 2] * u) * v; x, y = r[:, 0].astype(np.int32), r[:, 1].astype(np.int32); w = (x >= 0) & (x < W) & (y >= 0) & (y < H) & (r[:, 2] > 0)
        np.minimum.at(klucz, y[w] * W + x[w], (np.minimum(r[w, 2] * 64, 2 ** 31 - 1).astype(np.uint64) << np.uint64(32)) | nr[k[w]].astype(np.uint64))
    jest = klucz != np.iinfo(np.uint64).max; return np.where(jest, (klucz & np.uint64(0xffffffff)).astype(np.int64), -1), np.where(jest, (klucz >> np.uint64(32)).astype(np.float64) / 64, np.inf)


def rysuj(sc, oko, cel, fov=50.0, szer=1400, prop=9 / 16, plik='szkic', nadprobka=2, swiatlo=1.0, szyby=False):
    t0 = time.time(); P, M = sc.gotowe(); kod = T[M, 3]
    if not szyby: d = (np.abs(kod - .4725) > .0021); P, M, kod = P[d], M[d], kod[d]
    W, H = szer * nadprobka, round(szer * prop) * nadprobka; oko, cel = np.array(oko, float), np.array(cel, float); f = (cel - oko) / np.linalg.norm(cel - oko); r = np.cross(f, [0, 0, 1]); r /= np.linalg.norm(r); g = np.cross(r, f); sk = H / 2 / np.tan(np.radians(fov / 2))
    def kamera(q):
        d = q - oko; z = d @ f; zz = np.where(z > 2.0, z, np.nan); return np.stack([W / 2 + (d @ r) / zz * sk, H / 2 - (d @ g) / zz * sk, zz], 1)
    n = np.cross(P[:, 2] - P[:, 0], P[:, 3] - P[:, 1]); n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9); przod = np.einsum('ij,ij->i', n, oko - P.mean(1)) > 0; P, M, n, kod = P[przod], M[przod], n[przod], kod[przod]
    F, Z = bufor_glebi(P, kamera, W, H); jest = F >= 0; y, x = np.divmod(np.flatnonzero(jest), W); z = Z[jest]; X = oko + f * z[:, None] + r * ((x + .5 - W / 2) / sk * z)[:, None] - g * ((y + .5 - H / 2) / sk * z)[:, None]; F = F[jest]; N = n[F]
    # cień Słońca: ta sama metoda z góry, w zasięgu widocznych punktów
    P2, _ = sc.gotowe(140.0); a = np.cross(SLONCE, [0, 1, 0]); a /= np.linalg.norm(a); b = np.cross(SLONCE, a); lim = np.percentile(z, 90); bl = X[z <= lim]; ca, cb = bl @ a, bl @ b; S = 3000; a0, b0 = ca.min() - 20, cb.min() - 20; kr = max(np.ptp(ca), np.ptp(cb)) / S * 1.03 + 1e-3; h0 = (P2.reshape(-1, 3) @ SLONCE).max() + 10
    slon = lambda q: np.stack([(q @ a - a0) / kr, (q @ b - b0) / kr, h0 - q @ SLONCE], 1); _, C = bufor_glebi(P2, slon, S, S, 1.4); q = slon(X + N * (kr * 1.5 + .4)); i, j = q[:, 0].astype(int), q[:, 1].astype(int); w = (i >= 0) & (i < S) & (j >= 0) & (j < S); cien = np.ones(len(X)); cien[w] = q[w, 2] < C[j[w] * S + i[w]] + kr * 2.5
    nl = np.maximum(N @ SLONCE, 0) * cien; k = T[M[F]]; E = nl[:, None] * np.array([1.25, 1.17, 1.05]) * swiatlo + (.20 + .10 * N[:, 2:] ) * np.array([.72, .86, 1.0]) + .16 * np.array([1.0, .66, .36]); kol = k[:, :3] * E; sw = k[:, 3] > .55; kol[sw] = k[sw, :3] * np.where(k[sw, 3:] > .77, 1.5, .75)
    O = np.zeros((H * W, 3)) + np.array([.012, .018, .032]); O[jest] = kol; O = O.reshape(H, W, 3).reshape(H // nadprobka, nadprobka, W // nadprobka, nadprobka, 3).mean((1, 3)); O = np.clip(O * (2.51 * O + .03) / (O * (2.43 * O + .59) + .14), 0, 1) ** (1 / 2.2)
    kat = Path(__file__).resolve().parents[3] / '.tmp/dworzec21/szkic'; kat.mkdir(parents=True, exist_ok=True); Image.fromarray((O * 255).astype(np.uint8)).save(kat / f'{plik}.png'); print(f'{plik}: {len(P)} ścian, {time.time() - t0:.1f} s')


def calosc(n=8, detal=2, strony=(1, -1), pociagi=True):
    """Odcinek dworca o n polach, środek w x = 0, oba brzegi."""
    import hala, molo, pociag, sciana, taras, wieza
    from functools import lru_cache
    from wymiary import L, W
    s = Scena(); b = lru_cache(None)(lambda f, *a: f(*a))
    for i in range(n):
        x = (i - (n - 1) / 2) * L; d = detal if x < 2.2 * L else 1
        for st in strony: s.dodaj(b(sciana.sciana, 'loggia' if i % 3 == 1 else 'ekran', d), [(x, 0, 0)], st)
        if 1 in strony: s.dodaj(b(hala.hala, d, i % 3 == 0), [(x, 0, 0)]); s.dodaj(b(molo.molo, d), [(x, 0, 0)])
        if -1 in strony: s.dodaj(b(taras.taras, 'rotunda' if i % 2 == 0 else 'ogrody', d), [(x, 0, 0)], -1)
        if i % 2 == 0:
            for st in strony: s.dodaj(b(wieza.wieza, d), [(x - L / 2, 0, 0)], st)
    if pociagi:
        r = np.random.default_rng(7); cz, cl, wg = pociag.czlo(1), pociag.czlo(1).lustro(), pociag.wagon(1); K = W.kondygnacje; tory = [(st * (K[i].lico + d), K[i].z) for st in strony for i in range(3) for d in ((21, 108, 174) if i < 2 else (21, 108))] + ([(g, W.hala.z) for g in W.hala.tory] if 1 in strony else [])
        for y, z in tory:
            x = -n * L / 2 + r.uniform(300, 1500)
            while x < n * L / 2 - 500:
                for rodz, dx, ob in pociag.sklad(): s.dodaj(wg if rodz == 'wagon' else cz if ob == 0 else cl, [(x + dx, y, z + 2.2)])
                x += r.uniform(1500, 3200)
    s.dodaj(dno(n), [(0, 0, 0)]); return s


def dno(n):
    from siatka import Bufor
    from wymiary import L
    b = Bufor(); b.pudlo(-n * L / 2, n * L / 2, -1185, 1185, -2705, -2620, barwy.GRAFIT); return b


KADRY = {
    'gra': (lambda: calosc(9), (-3388, 0, 1635), (0, 0, 266), 50),
    'gra2': (lambda: calosc(9), (-3388 - 900, 300, 900), (0, 500, -500), 50),
    'kosmos': (lambda: calosc(5, strony=(1,)), (-1900, -100, 500), (300, 1500, -900), 50),
    'miasto': (lambda: calosc(5, strony=(-1,)), (-1900, 100, 500), (300, -1500, -900), 50),
}
if __name__ == '__main__':
    q = [a for a in sys.argv[1:] if '=' not in a]; o = dict(a.split('=') for a in sys.argv[1:] if '=' in a)
    for k in q: f, oko, cel, fov = KADRY[k]; rysuj(f(), oko, cel, fov, int(o.get('szer', 1400)), plik=k, szyby=o.get('szyby') == '1')
