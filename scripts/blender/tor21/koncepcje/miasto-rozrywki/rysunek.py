# MIASTO ROZRYWKI · rysownik bez Blendera: trójkąty kolejki, parku i świateł na gotowych kadrach (z zasłanianiem przez miasto). Tylko numpy i PIL.
#   python rysunek.py 1.5 7.5 …     kilometry przelotu → .tmp/miasto-rozrywki/atrakcje/calosc/robocze/s_<km>.png
import math
import sys
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFont
TU = Path(__file__).resolve().parent; sys.dont_write_bytecode = True; sys.path[:0] = [str(TU), str(TU.parents[1] / 'wspolne')]
import miasto_numpy as M                                                     # noqa: E402
import trasa                                                                 # noqa: E402
import przyroda as PR                                                        # noqa: E402
import mapy                                                                  # noqa: E402
KADRY = M.REPO / '.tmp/miasto-rozrywki/projekt'; WY = M.REPO / '.tmp/miasto-rozrywki/atrakcje/calosc'; WY.mkdir(parents=True, exist_ok=True)
SLONCE = np.array([-.45, -.55, .70]); SLONCE = SLONCE / np.linalg.norm(SLONCE)                # x, g, h: z tyłu od strony kanału, jak w bryle układu


def F(r, gr=False): return ImageFont.truetype('segoeuib.ttf' if gr else 'segoeui.ttf', r)


class Oko:
    def __init__(self, k, W=1920, H=1080):
        f = np.asarray(k['przod'], float); u = np.array([0, 0, 1.]); r = np.cross(f, u); r /= np.linalg.norm(r); self.f, self.r, self.u = f, r, np.cross(r, f); self.o = np.asarray(k['oko'], float); self.W, self.H, self.F = W, H, H / 2 / math.tan(math.radians(k['fov'] / 2)); self.zb = np.full(W * H, 1e9, np.float32); self.k = k; self.opis = np.r_[self.o, f, k['fov'], W, H]

    def rzut(self, P):
        """Punkty planu (x, g, h) → px, py, odległość wzdłuż spojrzenia."""
        x, y, h = P[..., 0].astype(float), -PR.BRZEG - P[..., 1].astype(float), P[..., 2].astype(float); a = x / PR.R_RINGU; d0, d1, d2 = (PR.R_RINGU + y) * np.sin(a) - self.o[0], -2 * PR.R_RINGU * np.sin(a / 2) ** 2 + y * np.cos(a) - self.o[1], PR.POZIOM + h - self.o[2]
        z = d0 * self.f[0] + d1 * self.f[1] + d2 * self.f[2]; zz = np.where(z > 1, z, 1); return self.W / 2 + self.F * (d0 * self.r[0] + d1 * self.r[1] + d2 * self.r[2]) / zz, self.H / 2 - self.F * (d0 * self.u[0] + d1 * self.u[1] + d2 * self.u[2]) / zz, z

    def plamki(self, P, szer, barwa=None, im=None, partia=3_000_000):
        """Punkty jako kwadraty `szer` metrów; wpisuje głębię, a gdy podano obraz, także barwę."""
        for a in range(0, len(P), partia):
            px, py, z = self.rzut(P[a:a + partia]); s = szer if np.isscalar(szer) else szer[a:a + partia]; n = np.clip(np.ceil(s * self.F / np.maximum(z, 1)), 1, 40).astype(int); ok = (z > getattr(self, "blisko", 25)) & (px > -20) & (px < self.W + 20) & (py > -20) & (py < self.H + 20); px, py, z, n = px[ok], py[ok], z[ok], n[ok]; c = None if barwa is None else barwa[a:a + partia][ok]
            for q in np.unique(n):
                m = n == q; o = np.argsort(-z[m]); x0, y0, zz = np.floor(px[m][o] - q / 2 + .5).astype(int), np.floor(py[m][o] - q / 2 + .5).astype(int), z[m][o].astype(np.float32); cc = None if c is None else c[m][o]
                for i in range(q):
                    for j in range(q):
                        X, Y = x0 + i, y0 + j; w = (X >= 0) & (X < self.W) & (Y >= 0) & (Y < self.H); ix = Y[w] * self.W + X[w]; zw = zz[w]; b = zw < self.zb[ix]; ib = ix[b]; self.zb[ib] = zw[b]      # od najdalszych: ostatni zapis = najbliższy
                        if cc is not None: im[ib] = cc[w][b]

    def miasto(self, okret=True):
        """Głębia miasta: grunt z rastra 12 m, budowle z klocków, ściana i nabrzeże kanału. Trzymana na dysku dla każdego kadru."""
        import hashlib
        p = M.ROB / ('glebia-' + hashlib.sha1(self.opis.round(3).tobytes()).hexdigest()[:10] + '.npy')
        if p.exists(): self.zb = np.load(p).astype(np.float32); return
        m = mapy.mapy(); x, g = np.arange(mapy.X0, mapy.X1, mapy.KR), np.arange(mapy.G0, mapy.G1, mapy.KR); H = m['H']; X, G = np.meshgrid(x, g); H = np.where(m['ob'], H, np.where(G < 0, -400, 60)); self.plamki(np.stack([X.ravel(), G.ravel(), H.ravel()], 1).astype(np.float32), 13.5); L = [np.roll(H, q, e) for e in (0, 1) for q in (-1, 1)]; dol = np.minimum.reduce(L)
        for k in range(1, 90):
            w = H - dol > k * 18.0 - 4
            if not w.any(): break
            self.plamki(np.stack([X[w], G[w], H[w] - k * 18.0], 1).astype(np.float32), 18.0)
        self.plamki(M.klocki()['p'], 9.5); np.save(p, np.minimum(self.zb, 6e4).astype(np.float32))


def probki(T, oko, gest=.75, naj=3.0e6):
    """Punkty na trójkątach gęsto jak piksele obrazu → (P, numer trójkąta, bok plamki [m])."""
    s = T.mean(1); px, py, z = oko.rzut(s); r = np.linalg.norm(T - s[:, None], axis=2).max(1); ok = (z > min(20, getattr(oko, "blisko", 25))) & (px > -80 - r * oko.F / np.maximum(z, 20)) & (px < oko.W + 80 + r * oko.F / np.maximum(z, 20)) & (py > -80 - r * oko.F / np.maximum(z, 20)) & (py < oko.H + 80 + r * oko.F / np.maximum(z, 20)); nr = np.nonzero(ok)[0]; T = T[ok]; z = np.maximum(z[ok] - r[ok] * .7, min(25, getattr(oko, "blisko", 25) * 2)); a, b, c = T[:, 0], T[:, 1], T[:, 2]; dl = np.maximum(np.linalg.norm(b - a, axis=1), np.maximum(np.linalg.norm(c - a, axis=1), np.linalg.norm(c - b, axis=1))); n = np.clip(np.ceil(dl * oko.F / z / gest), 1, 500).astype(int); O, N, S = [], [], []
    for k in np.unique(n):
        q = np.nonzero(n == k)[0]; i, j = np.meshgrid(np.arange(k), np.arange(k)); w = i + j < k; u, v = (i[w] + 1 / 3) / k, (j[w] + 1 / 3) / k; A, B, C = a[q], b[q], c[q]; O.append((A[:, None] + u[None, :, None] * (B - A)[:, None] + v[None, :, None] * (C - A)[:, None]).reshape(-1, 3)); N.append(np.repeat(nr[q], len(u))); S.append(np.repeat(dl[q] / k * .9, len(u)))
    return (np.concatenate(O), np.concatenate(N), np.concatenate(S)) if O else (np.zeros((0, 3)), np.zeros(0, int), np.zeros(0))


def cieniuj(T, C, noc=False):
    """Barwa trójkąta: światło Słońca z obu stron ściany, wypełnienie z góry, kody świecące bez cienia. Wynik liniowy."""
    n = np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]); n /= np.linalg.norm(n, axis=1, keepdims=True) + 1e-9; d = np.abs(n @ SLONCE) * .9 + .1; g = .5 + .5 * np.abs(n[:, 2]); sw = (.95 * d + .32 * g) if not noc else (.045 + .05 * g); w = C[:, :3] * sw[:, None]; k = C[:, 3]; e = k > .78; w[e] = C[e, :3] * (1.35 if not noc else 1.7); m = (k > .55) & (k < .7); w[m] = C[m, :3] * (.9 if not noc else .75); o = (k > .3) & (k < .4); w[o] = np.array((.05, .07, .09)) * sw[o, None] * 3 + np.array((.30, .17, .07)) * (.15 if not noc else .5); return w


def tonuj(c): c = np.maximum(c, 0); c = np.clip(c * (2.51 * c + .03) / (c * (2.43 * c + .59) + .14), 0, 1); return np.where(c <= .0031308, c * 12.92, 1.055 * np.maximum(c, 1e-9) ** .41666 - .055)


def poswiata(im, w, sila=.55):
    """Blask świecących części: rozmyta kopia dodana do obrazu."""
    from PIL import ImageFilter
    j = Image.fromarray((np.clip(w, 0, 1) * 255).astype(np.uint8)); s = np.zeros_like(w)
    for r, q in ((2, .5), (6, .35), (16, .25)): s += np.asarray(j.filter(ImageFilter.GaussianBlur(r)), np.float32) / 255 * q
    return np.clip(im + s * sila, 0, 1)


def naloz(tlo, k, bryly, noc=False, ss=2, okluzja=True):
    """tlo: obraz PIL kadru; k: kamera; bryly: [(trójkąty planu, barwy na trójkąt)] → obraz PIL z narysowaną kolejką."""
    W, H = tlo.size; o1 = Oko(k, W, H); o2 = Oko(k, W * ss, H * ss); im = np.zeros((o2.W * o2.H, 3), np.float32)
    if okluzja: o1.miasto(); z = o1.zb.reshape(H, W); o2.zb = (np.repeat(np.repeat(z, ss, 0), ss, 1) + 22).ravel().copy()
    st = o2.zb.copy()
    for T, C in bryly:
        for a in range(0, len(T), 60000):
            t = np.asarray(T[a:a + 60000], float); P, n, s = probki(t, o2)
            if len(P): kol = cieniuj(t, np.asarray(C[a:a + 60000], float), noc); o2.plamki(P, np.maximum(s, .1), kol[n].astype(np.float32), im)
    m = (o2.zb < st).reshape(o2.H, o2.W); c = tonuj(im).reshape(o2.H, o2.W, 3); sw = np.where((im.max(1) > .85).reshape(o2.H, o2.W)[..., None] & m[..., None], c, 0); zm = lambda q: q.reshape(H, ss, W, ss, -1).mean((1, 3)); al = zm(m.astype(np.float32)); kr = zm(c * m[..., None]); t = np.asarray(tlo.convert('RGB'), np.float32) / 255; w = t * (1 - al) + kr; return Image.fromarray((poswiata(w, zm(sw)) * 255).astype(np.uint8))


def kadr_gry(x, **k): return trasa.kamera_gry('centrum', x, ciasno=0.0, kadr=trasa.KADR_KANALU, **k)


PALMA_K = M.REPO / '.tmp/miasto-rozrywki/atrakcje/palma/nowa/kadry'
TLA = {0.: 'proby/przelot_00.png', 1.5: 'kadry/po_rampie.png', 3.: 'proby/przelot_03.png', 6.: 'proby/przelot_06.png', 7.5: 'kadry/6_km_dalej.png', 9.: 'proby/przelot_09.png', 12.: 'proby/przelot_12.png', 16.: 'proby/przelot_16.png', 20.5: 'kadry/wybrzeze.png', 21.: 'proby/przelot_21.png', 27.: 'proby/przelot_27.png'}
def tlo(km):
    im = Image.open(PALMA_K / TLA[km].split('/')[1] if (PALMA_K / TLA[km].split('/')[1]).exists() else KADRY / TLA[km]).convert('RGB'); return im if im.width == 1920 else im.resize((1920, 1080), Image.LANCZOS)


def trojkaty(b):
    """Trójkąty (n × 3 × 3) i barwy (n × 4) z Bryły."""
    Q = np.concatenate(b.q) if b.q else np.zeros((0, 4, 3)); c = np.concatenate(b.c) if b.c else np.zeros((0, 4)); T = np.concatenate([Q[:, [0, 1, 2]], Q[:, [0, 2, 3]]]); C = np.concatenate([c, c])
    if b.t: T = np.concatenate([T, np.concatenate(b.t)]); C = np.concatenate([C, np.concatenate(b.d)])
    return T, C


def main():
    import time
    M.atrapy(); import bryly_kolejki as BK, kolejka as F
    try: import bryly_parku as BP
    except ImportError: BP = None
    sys.stdout.reconfigure(encoding='utf-8'); t0 = time.time(); kms = [float(q) for q in sys.argv[1:]] or [0., 1.5, 3., 7.5, 12., 16., 20.5, 27.]; st = [trojkaty(q()) for q in (BK.maszty, BK.dworzec, BK.krater)] + ([trojkaty(q) for _, q in BP.wszystko(podglad=True)] if BP else [])
    for km in kms: t = km * 2.0; s, S = BK.skladow_w_ruchu(t); im = naloz(tlo(km), kadr_gry(km * 1000), [trojkaty(BK.belka_kolejki(S)), *st, trojkaty(s)]); im.save(M.ROB / f's_{km}.png'); print(km, round(time.time() - t0, 1), 's', flush=True)


if __name__ == '__main__': main()
