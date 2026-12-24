# MIASTO NA GRANICY PARKÓW: aleja wzdłuż całej granicy, fronty wież, kwartały przy kanale, nabrzeża, mosty, szpalery i gęstsze wnętrze dzielnic.
# Budynki to modele z gry (`Wieza-*`, `Pierzeja-*`) wstawiane tą samą drogą, co zagęszczenie z zestawu przyrody.
import math
import numpy as np
import przyroda as P
import trasa
import kd_uklad as U
from przyroda import gladko, fbm, szum, na_scene, poklad, zgiecie, _Wstegi, _normalne2

WYS_WIEZ = (569, 244, 407, 666, 282, 464, 569, 407, 244, 282, 666, 464)
WYS_PIERZEI = (82, 123, 107, 116, 204, 169)
CIEPLE = (1.0, .58, .24)


def _za_miastem(x, n):
    """Udział drogi przez dzielnicę n: 0 przy parku, z którego się wylatuje, 1 przy następnym."""
    return np.clip((x - U.srodek(n) - U.POL) / (U.GNIAZDO - 2 * U.POL), 0, 1)


def wysokosc_zabudowy(x, g, n):
    """Panorama dzielnicy: najwyższy grzebień stoi nad parkiem, który gracz mija (front widać w Słońcu, nad wodą), a miasto schodzi
    stopniami ku następnemu parkowi, żeby z kanału było go widać ponad dachami. Drugi szczyt otacza park miejski."""
    v = _za_miastem(x, n); h = 700 * gladko(.42, 0, v) + 300 + 60 * gladko(.55, 1, v)
    h = h + 380 * gladko(900, 120, -U.ogrod(x, g)); h = h * (1 - .38 * gladko(1500, 500, g) * gladko(.05, .2, v)); c = U.cien_ogrodu(x, g); return h * (1 - c) + 130 * c


class Miasto:
    def __init__(self, k, baza, dzielnice, trasa_=None):
        self.trasa = trasa_; self.k, self.baza, self.dzielnice = k, baza, dzielnice; self.los = np.random.default_rng(77); self.los_d = np.random.default_rng(78); self.w = _Wstegi(); self.las = P._Las(); self.b = {}; self._rzuty = {}; self._linie = {}
        self.ark = self._arkadie()

    # ── Arkadie: wielkie gmachy z gry, które stały w pasie kanału, wracają na nabrzeże w stałych miejscach ──
    def _arkadie(self): return [(U.srodek_dzielnicy(n) + dx, 838.0, 1.0, 0.0) for n in self.dzielnice for dx in (-2450, 2450)]

    def w_arkadii(self, x, g, zapas=0.0):
        m = np.zeros(np.shape(x), bool)
        for a, b, c, s in self.ark:
            u, v = (x - a) * c + (g - b) * s, (g - b) * c - (x - a) * s; m |= (np.abs(u) < 852 + zapas) & (np.abs(v) < 392 + zapas)
        return m

    def arkadie(self):
        for i, (x, g, c, s) in enumerate(self.ark): r = np.zeros(16, np.float32); r[:3] = na_scene(x, g, .4); r[4], r[5], r[10] = c, -s, 1; r[3] = r[7] = r[11] = 1; self.b.setdefault(f'Arkadia-{(2, 1, 0)[i % 3]}', []).append(r)

    def pas(self, x, g):
        """Pas zabudowy z tego układu: front przy zieleni i kwartały nad kanałem."""
        E = U.brzeg(x, g); return (E < 12) & ((E > -U.GLEB_FRONTU) | (g < U.GLEB_KANALU)) & (g > 0) & (g < 8650)

    def maska(self, s, t):
        s, t = np.asarray(s, float), np.asarray(t, float); return self.pas(s, t) & (t < P.ZALOM)

    # ── Budynki ──
    def _raster(self, n):
        """Raster 10 m dzielnicy: odległość od granicy i miejsca zajęte (poza pasem, w Arkadii, pod budynkiem)."""
        self.x0 = U.srodek(n) + U.POL - 1200; nx, ny = int((U.GNIAZDO - 2 * U.POL + 2400) / 10), 900; X, G = np.meshgrid(self.x0 + (np.arange(nx) + .5) * 10, (np.arange(ny) + .5) * 10)
        self.RE = U.brzeg(X, G); self.RZ = ~self.pas(X, G) | self.w_arkadii(X, G, 26) | (self.trasa.zajmuje(X, G) if self.trasa else False)

    def budynek(self, nazwa, x, g, tx, tg, sx=1.0, sy=1.0, sz=1.0, odst=9.0, od_alei=48.0):
        """Stawia model, gdy jego rzut mieści się w pasie i nic tam nie stoi. (tx, tg) — kierunek frontu wzdłuż granicy."""
        kl = (nazwa, round(sx, 2), round(sy, 2))
        if kl not in self._rzuty:
            lo, hi = self._wym(nazwa); u, v = np.meshgrid(np.arange(lo[0] * sx - odst, hi[0] * sx + odst, 10.0), np.arange(lo[1] * sy - odst, hi[1] * sy + odst, 10.0)); self._rzuty[kl] = u.ravel(), v.ravel()
        u, v = self._rzuty[kl]; i, j = ((x + u * tx + v * tg - self.x0) / 10).astype(int), ((g + u * tg - v * tx) / 10).astype(int)
        if i.min() < 0 or j.min() < 0 or i.max() >= self.RE.shape[1] or j.max() >= self.RE.shape[0] or self.RZ[j, i].any() or self.RE[j, i].max() > -od_alei: return False
        self.RZ[j, i] = True; r = np.zeros(16, np.float32); r[:3] = na_scene(x, g, 0.6); r[4], r[5], r[10] = tx, -tg, 1; r[3], r[7], r[11] = sz, sx, sy; self.b.setdefault(nazwa, []).append(r); return True

    def _wym(self, nazwa):
        if not hasattr(self, '_w'): self._w = {}
        if nazwa not in self._w: m = self.baza.modele(); p = m.tab(m.o['modele'][nazwa]['poz'], 3); self._w[nazwa] = p.min(0), p.max(0)
        return self._w[nazwa]

    def wieza(self, x, g, tx, tg, h, **o):
        kand = sorted(range(12), key=lambda i: abs(math.log(WYS_WIEZ[i] / h)) + self.los.uniform(0, .75))[0]; sz = float(np.clip(h / WYS_WIEZ[kand], .55, 1.45)); s = float(self.los.uniform(.92, 1.12) * (1 + .22 * (h > 640))); return self.budynek(f'Wieza-{kand}', x, g, tx, tg, s, s, sz, **o)

    def pierzeja(self, x, g, tx, tg, h, dl=1.0, gl=1.0, **o):
        i = min(range(6), key=lambda i: abs(math.log(WYS_PIERZEI[i] / h)) + self.los.uniform(0, 1.0)); return self.budynek(f'Pierzeja-{i}', x, g, tx, tg, dl, gl, float(np.clip(h / WYS_PIERZEI[i], .55, 1.9)), **o)

    # ── Linie granicy ──
    def linia(self, d, n, krok=16.0):
        """Poziomica granicy w dzielnicy n: od gór przy parku n, bulwarem i wokół parku miejskiego, do gór przy parku n + 1."""
        if (d, n, krok) not in self._linie: self._linie[d, n, krok] = U.poziomica(-d, (U.srodek(n) + float(U.polowa(8600)) + d, 8600.0), 8600.0, krok)
        return self._linie[d, n, krok]

    def fronty(self, n):
        los = self.los
        for d, rodz in ((128, 'wieze'), (112, 'pierzeje'), (236, 'drugi'), (225, 'pierzeje2'), (290, 'tyl')):
            L = self.linia(d, n, 10.0); t = np.gradient(L, axis=0); t /= np.linalg.norm(t, axis=1, keepdims=True); s = np.r_[0, np.cumsum(np.hypot(*np.diff(L, axis=0).T))]; p = 40.0
            while p < s[-1] - 40:
                i = int(np.searchsorted(s, p)); x, g = L[i]; tx, tg = t[i]; h = float(wysokosc_zabudowy(x, g, n)) * los.uniform(.78, 1.16)
                if rodz == 'wieze': self.wieza(x, g, tx, tg, h); p += los.uniform(255, 390)
                elif rodz == 'pierzeje':                                 # między wieżami: niskie domy, tarasowce, wyższe pojedyncze i co kilkaset metrów skwer
                    if los.random() < .13: p += los.uniform(70, 130); continue
                    bok = los.random() < .22; ok = self.pierzeja(x, g, *((-tg, tx) if bok else (tx, tg)), np.clip(h * los.choice((.10, .15, .22, .33), p=(.34, .30, .22, .14)), 55, 300), los.uniform(.75, 1.2), los.uniform(.9, 1.25), odst=4.0); p += (60 if bok else los.uniform(88, 112)) if ok else 9
                elif rodz == 'drugi': self.wieza(x, g, tx, tg, h * .72); p += los.uniform(170, 260)
                elif rodz == 'pierzeje2': p += los.uniform(90, 120) if self.pierzeja(x, g, tx, tg, np.clip(h * los.uniform(.12, .36), 60, 240), los.uniform(.8, 1.15), odst=5.0) else 10
                else: p += los.uniform(90, 120) if self.pierzeja(x, g, tx, tg, np.clip(h * los.uniform(.10, .26), 50, 180), los.uniform(.8, 1.1), odst=5.0) else 10

    def kwartaly(self, n):
        """Kwartały między frontem bulwaru a planem gry: zabudowa obrzeżna z dziedzińcem i wieżą, ulice co 330 m."""
        los = self.los; x0, x1 = U.srodek(n) + U.POL + 200, U.srodek(n + 1) - U.POL - 200
        for x in np.arange(x0, x1, 330.0):
            for g in (850.0, 1115.0):
                h = float(wysokosc_zabudowy(x, g, n)) * los.uniform(.8, 1.15)
                if los.random() < .72: self.wieza(x + los.uniform(-55, 55), g, 1, 0, h * .85)
                for a in (-108, 0, 108):
                    for b in (-92, 92): self.pierzeja(x + a, g + b, 1, 0, np.clip(h * los.uniform(.14, .38), 55, 230), 1.12)
                for a in (-142, 142): self.pierzeja(x + a, g, 0, 1, np.clip(h * los.uniform(.14, .38), 55, 230), 1.1)

    # ── Grunt pasa: aleja, podwórza, ulica tylna ──
    def _barwa(self, x, g):
        """Barwa gruntu w pasie zabudowy: jezdnie, chodniki, dziedzińce z zielenią."""
        E = U.brzeg(x, g); sz = np.array((.150, .143, .130)); ziel = np.array((.040, .076, .020)); asf = np.array((.040, .040, .044)); jasny = np.array((.30, .288, .262))
        nz = fbm(x / 46, g / 46, 3, 401); c = np.where((nz > -.13)[..., None], ziel * (1 + .5 * szum(x / 12, g / 12, 403))[..., None], sz * (1 + .25 * szum(x / 25, g / 25, 402))[..., None])
        ul = lambda a, b, s: np.abs(a - b) < s
        kan = (E < -U.GLEB_FRONTU + 30) & (g < U.GLEB_KANALU); _, u = U.gniazdo(x); fx = (x - 165) % 330
        jezd = ul(-E, 34, 15) | ul(-E, U.GLEB_FRONTU - 14, 9) | (kan & (ul(g, 716, 8) | ul(g, 982, 8) | ul(g, U.GLEB_KANALU - 14, 10) | (np.abs(fx - 165) > 157))); chod = ul(-E, 34, 25) | ul(-E, U.GLEB_FRONTU - 14, 14) | ul(-E, 178, 5)
        c = np.where(chod[..., None], jasny, c); return np.where(jezd[..., None], asf, c)

    def grunt(self, n, oko):
        d0 = 320.0; x0, x1 = U.srodek(n) + U.POL - 300, U.srodek(n + 1) - U.POL + 300
        for kx in np.arange(x0, x1, d0):
            for kg in np.arange(0, 8640, d0):
                q = np.linspace(0, d0, 9); X, G = np.meshgrid(kx + q, kg + q)
                if not self.pas(X, G).any() or (oko and not oko.widac(na_scene(kx + d0 / 2, kg + d0 / 2, 0), 240)): continue
                od = oko.odl(na_scene(kx + d0 / 2, kg + d0 / 2, 0)) if oko else 9e9; kr = 4.0 if od < 2600 else 6.4 if od < 5200 else 10.0 if od < 12000 else 20.0; m = int(d0 / kr) + 1; q = np.linspace(0, d0, m); X, G = np.meshgrid(kx + q, kg + q)
                E = U.brzeg(X, G); ok = (E < 20) & ((E > -U.GLEB_FRONTU - kr) | (G < U.GLEB_KANALU + kr)); C = np.ones((m, m, 4)); C[..., :3] = self._barwa(X, G); v = np.arange(m * m).reshape(m, m); f = np.stack([v[:-1, :-1], v[:-1, 1:], v[1:, 1:], v[1:, :-1]], -1).reshape(-1, 4); f = f[ok.ravel()[f].all(1)]
                if not len(f): continue
                w = self.w; w.P.append(na_scene(X, G, 1.25).reshape(-1, 3)); w.F.append(np.concatenate([f[:, [0, 2, 1]], f[:, [0, 3, 2]]]) + w.n); w.C.append(C.reshape(-1, 4)); w.n += m * m

    def wstega(self, L, szer, h, barwa, moc=1.0, bok=0.0):
        n = _normalne2(L); e = np.array([-.5, .5]) * szer + bok; X, G = L[:, 0, None] + n[:, 0, None] * e, L[:, 1, None] + n[:, 1, None] * e; self.w.siatka(X, G, np.broadcast_to(np.asarray(h, float).reshape(-1, 1) if np.ndim(h) else h, X.shape), (*barwa, moc))

    def drzewa(self, x, g, h, gat=('buk', 2), skala=(.85, 1.15), poziom=None):
        n = len(x)
        if not n: return
        los = self.los_d; od = self._oko.odl(na_scene(x, g, h)) if self._oko else np.full(n, 9e9); dane = np.stack([los.random(n), np.full(n, .5), np.zeros(n)], 1); a, s = los.uniform(0, 6.28, n), los.uniform(*skala, n); Q = na_scene(x, g, h)
        for p, r0, r1 in ((0, 0, 1300), (1, 1300, 4200), (2, 4200, 1e9)):
            m = (od >= r0) & (od < r1)
            if m.any(): self.las.dodaj(('drzewo', *gat, p), Q[m], a[m], s[m] * (1 if p < 2 else 1.15), dane[m])
        self.las.drzew += n

    def aleje(self, n):
        """Aleja graniczna: światła w krawężnikach, szpalery po obu stronach; szpaler ulicy tylnej."""
        los = self.los_d
        for d, moc in ((19.5, 2.1), (48.5, 1.9)): self.wstega(self.linia(d, n), 1.1, 2.0, CIEPLE, moc)
        self.wstega(self.linia(34, n), .8, 1.7, (.9, .85, .7), 1.35)
        for d, kr, gat in ((13, 13, ('buk', 2)), (54, 13, ('dab', 2)), (66, 17, ('buk', 3)), (178, 16, ('brzoza', 1)), (U.GLEB_FRONTU - 30, 17, ('dab', 1))):
            L = self.linia(d, n, kr) + los.normal(0, .5, 2); self.drzewa(L[:, 0], L[:, 1], np.maximum(1.2, self.k.wysokosc(L[:, 0], L[:, 1], 8)) if d < 20 else 1.2, gat)
        # Zieleń dziedzińców: tam, gdzie grunt pasa jest trawnikiem.
        x0, x1 = U.srodek(n) + U.POL - 300, U.srodek(n + 1) - U.POL + 300; x, g = np.meshgrid(np.arange(x0, x1, 15.0), np.arange(400, 8600, 15.0)); x, g = x.ravel() + los.uniform(-6, 6, x.size), g.ravel() + los.uniform(-6, 6, x.size)
        E = U.brzeg(x, g); m = (E < -64) & self.pas(x, g) & (fbm(x / 46, g / 46, 3, 401) > .0); x, g = x[m], g[m]; c = self._barwa(x, g); m = (c[:, 1] > c[:, 0] * 1.4) & ~self.w_arkadii(x, g, -40); x, g = x[m], g[m]; i = los.integers(0, 4, len(x))
        for q, gat in enumerate((('dab', 1), ('buk', 1), ('brzoza', 2), ('sosna', 1))): self.drzewa(x[i == q], g[i == q], 1.2, gat, (.7, 1.1))

    def nabrzeza(self, n):
        """Mur nabrzeża, promenada na dwóch poziomach i szpaler tam, gdzie jezioro parku dochodzi pod front domów."""
        L = U.WODA; k = self.k; Q = self.linia(-62.0, n, 8.0); nr = _normalne2(Q); q = Q + nr * 14; w1 = k.czytaj('T', q[:, 0], q[:, 1]); q = Q - nr * 14
        if (k.czytaj('T', q[:, 0], q[:, 1]) > w1).mean() > .5 or np.mean(U.brzeg(Q[:, 0] + nr[:, 0], Q[:, 1] + nr[:, 1])) < 62: nr = -nr; q = Q + nr * 14; w1 = k.czytaj('T', q[:, 0], q[:, 1])
        i = np.nonzero((w1 > 4) & (Q[:, 1] > U.BASEN[0]))[0]; kamien, plyta, dol = (.34, .32, .29, 1), (.45, .43, .39, 1), (.38, .36, .33, 1)
        for c in np.split(i, np.nonzero(np.diff(i) > 3)[0] + 1):
            if len(c) < 12: continue
            B, N = Q[c], nr[c]; pr = ((10, L - 5, kamien), (10, L + 1.6, kamien), (9, L + 1.7, dol), (0, L + 1.7, dol), (-.2, L + 5.2, kamien), (-1, L + 5.3, plyta), (-30, L + 5.4, plyta), (-31, L + 3.6, kamien), (-52, L - 3.0, kamien))
            for (o0, h0, _), (o1, h1, barwa) in zip(pr, pr[1:]): e = np.array([o0, o1], float); X, G = B[:, 0, None] + N[:, 0, None] * e, B[:, 1, None] + N[:, 1, None] * e; self.w.siatka(X, G, np.broadcast_to(np.array([h0, h1], float), X.shape), barwa)
            for o0, h0, moc in ((.15, L + 4.7, 2.3), (9.6, L + 1.95, 1.8), (-30.4, L + 5.8, 1.7)): e = np.array([o0 - .24, o0 + .24]); X, G = B[:, 0, None] + N[:, 0, None] * e, B[:, 1, None] + N[:, 1, None] * e; self.w.siatka(X, G, np.full(X.shape, h0), (*CIEPLE, moc))
            for o0, co, gat in ((-9, 2, ('buk', 2)), (-24, 2, ('dab', 2)), (-41, 2, ('buk', 1))): R = B[::co] + N[::co] * o0; self.drzewa(R[:, 0], R[:, 1], L + 5.3 if o0 > -30 else L + .4, gat, (.8, 1.1))

    def mosty(self, n):
        """Kładki i mosty drogowe nad kanałem nabrzeżnym."""
        a, b = U.BASEN; L = U.WODA; x0, x1 = U.srodek(n) + U.POL + 350, U.srodek(n + 1) - U.POL - 350; xs = np.linspace(x0, x1, 9)
        for x in xs:
            g = np.linspace(a - 60, b + 60, 25); h = L + 5.4 + 5.0 * np.sin(np.pi * np.clip((g - a + 60) / (b - a + 120), 0, 1)); Q = np.stack([np.full(25, x), g], 1); self.wstega(Q, 24, h, (.40, .385, .35))
            for s in (-1, 1):
                self.wstega(Q, .9, h + 1.4, CIEPLE, 2.2, s * 11.6); X = np.stack([np.full(25, x + s * 12)] * 2, 1); self.w.siatka(X, np.stack([g, g], 1), np.stack([h, h - 3.2 - 5 * np.abs(np.linspace(-1, 1, 25)) ** 2], 1), (.42, .40, .36, 1))

    def szpalery_ulic(self, n, oko, zasieg=11000.0):
        """Drzewa wzdłuż szerszych ulic planu gry (eksport bazy ma je tylko do x = 3,6 km)."""
        S = self.baza.S; a = S.opis['siatki']['Ulice']; V = S.plik.tab(a['poz'], 3)[::1]; V = V[:len(V) // 4 * 4].reshape(-1, 4, 3); D = S.plik.tab(a['droga'], 4)[:len(V) * 4].reshape(-1, 4, 4)[:, 0, 1]
        m = (V[:, 0, 2] < P.POZIOM + 30) & (V[:, 0, 0] > U.srodek(n) + 3000) & (V[:, 0, 0] < U.srodek(n + 1) - 3000) & (D > 5); V, D = V[m].astype(float), D[m]
        if oko is not None: q = oko.odl(V.mean(1)); m = oko.widac(V.mean(1), 120) & (q < np.where(D > 10, zasieg, .7 * zasieg)); V, D = V[m], D[m]
        los = self.los_d; Q = []
        for (i, j, o) in ((0, 1, 1), (3, 2, -1)):
            A, B = V[:, i], V[:, j]; C = (V[:, 3] - V[:, 0]) * o; C = C / np.maximum(1e-6, np.linalg.norm(C, axis=1, keepdims=True)); dl = np.linalg.norm(B - A, axis=1); ile = np.maximum(1, (dl / 21).astype(int)); nr = np.repeat(np.arange(len(V)), ile); t = (np.concatenate([np.arange(q) for q in ile]) + .5) / ile[nr] if len(ile) else np.zeros(0); Q.append(A[nr] + (B - A)[nr] * t[:, None] - C[nr] * 3.4)
        Q = np.concatenate(Q) if Q else np.zeros((0, 3)); x, g, h = P.ze_sceny(Q); m = ~self.pas(x, g) & (U.brzeg(x, g) < -40) & (los.random(len(x)) < .85); x, g, h = x[m], g[m], h[m]; i = los.integers(0, 3, len(x))
        for q, gat in enumerate((('buk', 1), ('dab', 3), ('buk', 4))): self.drzewa(x[i == q], g[i == q], h[i == q], gat, (.7, 1.0))
        return len(x)

    # ── Skwery: każda wolna działka wnętrza dzielnicy dostaje trawnik i drzewa ──
    def skwery(self, w, oko, zasieg=8000.0, d=8.0):
        """Woła się po ostatecznym mieście `w` (nazwa → zapisy). Raster 8 m: budynki i ulice zajmują, reszta zielenieje."""
        if oko is None: return
        baza = self.baza; los = self.los_d; O = P.ze_sceny(oko.oko); x0, x1 = O[0] - zasieg, O[0] + zasieg; nx, ny = int((x1 - x0) / d), int(8700 / d); zaj = np.zeros((ny, nx), bool)

        def znacz(A, U_, V_):                                             # równoległoboki (n × 3): narożnik i dwa boki
            if not len(A): return
            nu, nv = (int(np.linalg.norm(q, axis=1).max() / (d * .7)) + 2 for q in (U_, V_)); u, v = (q.ravel() for q in np.meshgrid(np.linspace(0, 1, nu), np.linspace(0, 1, nv)))
            for a in range(0, len(A), 3000):
                Q = A[a:a + 3000, None] + U_[a:a + 3000, None] * u[None, :, None] + V_[a:a + 3000, None] * v[None, :, None]; x, g, _ = P.ze_sceny(Q); i, j = ((x - x0) / d).astype(int), (g / d).astype(int); q = (i >= 0) & (i < nx) & (j >= 0) & (j < ny); zaj[j[q], i[q]] = True
        for n, r in w.items():
            if not n.startswith(('TN2-', 'Wieza', 'Pierzeja', 'Pawilon', 'Arkadia', 'Skwer')) or not len(r): continue
            r = r[(np.abs(r[:, 0] - oko.oko[0]) < zasieg + 300) & (r[:, 2] < P.POZIOM + 30)]
            if len(r): R = P._rzut(n, r)[0]; znacz(R[:, 0], R[:, 3] - R[:, 0], R[:, 8] - R[:, 0])
        V = baza.S.plik.tab(baza.S.opis['siatki']['Ulice']['poz'], 3); V = V[:len(V) // 4 * 4].reshape(-1, 4, 3).astype(float); V = V[(V[:, 0, 2] < P.POZIOM + 30) & (np.abs(V[:, 0, 0] - oko.oko[0]) < zasieg + 200)]; znacz(V[:, 0], V[:, 1] - V[:, 0], V[:, 3] - V[:, 0])
        X, G = np.meshgrid(x0 + (np.arange(nx) + .5) * d, (np.arange(ny) + .5) * d); dz = np.zeros(nx, bool)
        for n in self.dzielnice: dz |= (X[0] > U.srodek(n)) & (X[0] < U.srodek(n + 1))
        wolne = ~zaj & dz[None] & (G > U.GLEB_KANALU) & (G < 8650) & ~self.pas(X, G) & (U.brzeg(X, G) < 0); wolne &= oko.widac(na_scene(X, G, 0.0), 60) & (oko.odl(na_scene(X, G, 0.0)) < zasieg)
        jj, ii = np.nonzero(wolne)
        if not len(jj): return
        # Trawnik z dróżkami: czworokąt na każde wolne oczko, barwa z tego samego wzoru co dziedzińce frontu.
        xs, gs = X[0, ii], G[jj, 0]; e = d / 2 + .3; A = np.stack([np.stack([xs + a, gs + b], 1) for a, b in ((-e, -e), (e, -e), (e, e), (-e, e))], 1); nz = fbm(xs / 60, gs / 60, 3, 411); sciez = (np.abs(fbm(xs / 140, gs / 140, 2, 412)) < .035)[:, None]
        c = np.array((.036, .070, .018)) * (1 + .45 * szum(xs / 17, gs / 17, 413))[:, None]; c = np.where((nz < -.22)[:, None], np.array((.145, .138, .125)), c); c = np.where(sciez, np.array((.27, .255, .225)), c); C = np.ones((len(xs), 4, 4)); C[..., :3] = c[:, None]
        s = _Wstegi(); f = np.arange(len(xs))[:, None] * 4; s.P.append(na_scene(A[..., 0], A[..., 1], .75).reshape(-1, 3)); s.F.append(np.concatenate([f + (0, 2, 1), f + (0, 3, 2)])); s.C.append(C.reshape(-1, 4)); s.n = 4 * len(xs); s.wstaw('Miasto · skwery', baza._kolekcja('Przyroda'))
        t = (nz > -.18) & ~sciez[:, 0] & (los.random(len(xs)) < .26); x, g = xs[t] + los.uniform(-3, 3, t.sum()), gs[t] + los.uniform(-3, 3, t.sum()); i = los.integers(0, 4, len(x))
        for q, gat in enumerate((('dab', 1), ('buk', 2), ('brzoza', 1), ('buk', 4))): self.drzewa(x[i == q], g[i == q], .7, gat, (.7, 1.15))
        P.log(f'skwery: {len(xs) * d * d / 1e4:.0f} ha w kadrze, drzew {len(x)}')

    # ── Złożenie ──
    def postaw(self, oko):
        """Woła się po `k.postaw`: maski miasta, zagęszczenie, budynki i drzewa z tego układu."""
        self._oko = oko; P.usun_zabudowe(self.maska)
        self.arkadie()
        for n in self.dzielnice:
            self._raster(n); self.fronty(n); self.kwartaly(n); self.grunt(n, oko); self.aleje(n); self.nabrzeza(n); self.mosty(n); P.log(f'dzielnica {n}: szpalery ulic {self.szpalery_ulic(n, oko)}')
        P.log('budynki z układu:', {k: len(v) for k, v in sorted(self.b.items())})
        P.MIASTO.dodatki.append(lambda: {n: np.array(r, np.float32) for n, r in self.b.items()})
        for n in self.dzielnice:                                         # wnętrze dzielnicy: skupiska wież przy zieleni i niższa, zwarta tkanka
            x0, x1 = U.srodek(n) + U.POL, U.srodek(n + 1) - U.POL; dl = (x1 - x0) / 4
            for i, (h, g, u) in enumerate((((.95, 1.35), .8, .75), ((.7, 1.05), .7, .6), ((.55, .85), .7, .5), ((.45, .70), .7, .45))):
                a, b = x0 + i * dl - (900 if i == 0 else 0), x0 + (i + 1) * dl + (900 if i == 3 else 0)
                P.zagesc(lambda s, t, a=a, b=b: (s >= a) & (s < b) & (t < P.ZALOM - 100) & (U.brzeg(s, t) < -U.GLEB_FRONTU - 12) & (t > U.GLEB_KANALU + 8) & (U.cien_ogrodu(s, t) < .5), gestosc=g, wysokosc=h, udzial_wiez=u, wymiana=.92, ziarno=31 + 7 * n + i)
            P.zagesc(lambda s, t, a=x0, b=x1: (s >= a) & (s < b) & (t < P.ZALOM - 100) & (U.brzeg(s, t) < -U.GLEB_FRONTU - 12) & (t > U.GLEB_KANALU + 8) & (U.cien_ogrodu(s, t) >= .5), gestosc=.5, wysokosc=(.32, .5), udzial_wiez=.12, wymiana=.6, ziarno=83 + n)
            P.zagesc(lambda s, t, a=x0 - 900, b=x1 + 900: (s >= a) & (s < b) & (t >= P.ZALOM - 100) & (t < np.where(s > 31000, 17900, 10600)) & (U.brzeg(s, np.minimum(t, 14000)) < -120), gestosc=.6, wysokosc=(.45, .85), udzial_wiez=.45, wymiana=.9, ziarno=59 + n)
        kol = self.baza._kolekcja('Przyroda')
        P.MIASTO.po.append(lambda w: (self.skwery(w, oko), self.las.poza_budynkami(w), self.las.wstaw(kol), P.log(f'drzew miejskich: {self.las.drzew}'))); self.w.wstaw('Miasto · aleje i place', kol)
