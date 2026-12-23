# ULICE PRZY ZIELENI: żadna ulica nie kończy się równym cięciem na trawie ani na gołym gruncie. Zieleń i nowe wieże wycinają z planu
# odcinki; to, co z ulicy zostało, cofa się do najbliższego skrzyżowania, a aleja kończy się rondem z drzewami.
import numpy as np
import przyroda as P
from przyroda import gladko

R_RONDA, R_WYSPY = 46.0, 27.0


def _wezly(Q, d=1.6):
    """Numer węzła każdego punktu: końce odcinków bliżej niż ok. 0,8 m to jedno miejsce."""
    et = np.arange(len(Q))
    klucze = [np.unique(np.floor(Q / d + p).astype(np.int64) @ np.array([1, 1 << 32]), return_inverse=True)[1].ravel() for p in ((0, 0), (.5, 0), (0, .5), (.5, .5))]
    while True:
        stare = et
        for k in klucze: m = np.full(k.max() + 1, len(Q)); np.minimum.at(m, k, et); et = m[k]
        if (et == stare).all(): return np.unique(et, return_inverse=True)[1].ravel()


class Siec:
    """Ulice planu w układzie krajobrazu. `zost` — które odcinki stoją po odjęciu zieleni i cofnięciu do skrzyżowań."""

    def __init__(self, k):
        import baza
        a = baza.S.opis['siatki']['Ulice']; V = baza.S.plik.tab(a['poz'], 3).reshape(-1, 4, 3).astype(float); self.szer = baza.S.plik.tab(a['droga'], 4).reshape(-1, 4, 4)[:, 0, 1] * 2
        self.s, self.t, h = P._plan(V); self.nisko = h < 60; self.k = k
        # Wierzchołki odcinka idą po obwodzie: 0–1 i 3–2 to krawężniki, 0–3 i 1–2 końce.
        self.A, self.B = (np.stack([(self.s[:, i] + self.s[:, j]) / 2, (self.t[:, i] + self.t[:, j]) / 2], 1) for i, j in ((0, 3), (1, 2)))
        n = len(V); w = _wezly(np.concatenate([self.A, self.B])); self.a, self.b, self.nw = w[:n], w[n:], w.max() + 1; self.dl = np.hypot(*(self.B - self.A).T); self.ronda = []
        self.zielen = (k.maska(self.s, self.t) & self.nisko).any(1); self.zost = self.przytnij(~self.zielen); self.cofniete = ~self.zielen & ~self.zost
        self.plik, self.V, self.h = baza.S.plik, V, h.mean(1); self._ustaw_ronda()

    def przytnij(self, jest):
        """Cofa ucięte końce do skrzyżowań. Ślepe ulice z planu gry zostają."""
        jest = jest.copy(); brak = np.zeros(self.nw, bool); brak[self.a[~jest]] = brak[self.b[~jest]] = True
        while True:
            st = np.bincount(self.a[jest], minlength=self.nw) + np.bincount(self.b[jest], minlength=self.nw); wolny = brak & (st == 1); z = jest & (wolny[self.a] | wolny[self.b])
            if not z.any(): return jest
            jest &= ~z; brak[self.a[z]] = brak[self.b[z]] = True

    def po_wiezach(self):
        """Wąskie uliczki pod nowymi wieżami znikają, a ich resztki cofają się do skrzyżowań. Szerokie ulice są przed wieżami zastrzeżone."""
        hit = np.zeros(len(self.V), bool)
        for x0, y0, d, z in P.MIASTO.zajete:
            i, j = ((self.V[..., 0] - x0) / d).astype(int), ((self.V[..., 1] - y0) / d).astype(int); m = (i >= 0) & (j >= 0) & (i < z.shape[1]) & (j < z.shape[0]) & self.nisko; hit |= (m & z[np.clip(j, 0, z.shape[0] - 1), np.clip(i, 0, z.shape[1] - 1)]).any(1)
        z = self.przytnij(self.zost & ~(hit & (self.szer < 20))); P.log(f'uliczki pod wieżami: {int((self.zost & ~z).sum())} odcinków'); self.zost = z

    def rogi(self, m, zapas=0.0):
        """Cztery rogi odcinków `m` poszerzonych o `zapas` → s, t (n × 4) po obwodzie."""
        A, B = self.A[m], self.B[m]; e = (B - A) / np.maximum(1e-6, self.dl[m])[:, None]; n = np.stack([-e[:, 1], e[:, 0]], 1) * (self.szer[m] / 2 + zapas)[:, None]; q = np.stack([A - n, B - n, B + n, A + n], 1); return q[..., 0], q[..., 1]

    def raster(self, m, x0, nx, ny, d, zapas=0.0):
        """Komórki d × d zajęte przez odcinki `m`."""
        Z = np.zeros((ny, nx), bool); m = np.nonzero(m & self.nisko.all(1) & (self.A[:, 0] > x0 - 300) & (self.A[:, 0] < x0 + nx * d + 300) & (self.A[:, 1] < ny * d + 300))[0]
        if not len(m): return Z
        s, t = self.rogi(m, zapas)
        for a in np.linspace(0, 1, int(self.dl[m].max() / d * 1.3) + 2):
            for b in np.linspace(0, 1, int((self.szer[m].max() + 2 * zapas) / d * 1.3) + 2):
                c = ((1 - a) * (1 - b), a * (1 - b), a * b, (1 - a) * b); i, j = (((sum(e[:, q] * c[q] for q in range(4)) - o) / d).astype(int) for e, o in ((s, x0), (t, 0))); w = (i >= 0) & (j >= 0) & (i < nx) & (j < ny); Z[j[w], i[w]] = True
        return Z

    # ── Ronda na końcach alei ──
    def _ustaw_ronda(self):
        """Rondo stoi na skrzyżowaniu, do którego cofnęła się aleja (szerokość 42 m)."""
        al = (self.szer > 40) & self.nisko.all(1); licz = lambda m: np.bincount(self.a[m], minlength=self.nw) + np.bincount(self.b[m], minlength=self.nw); W = np.zeros((self.nw, 2)); W[self.a], W[self.b] = self.A, self.B
        o = self.k.o; m = (licz(al & self.zost) == 1) & (licz(al) > 1) & (W[:, 0] > o['x0'] + 200) & (W[:, 0] < o['x1'] - 200) & (W[:, 1] < 8600)
        for q in np.nonzero(m)[0]:
            i = np.nonzero(self.zost & ((self.a == q) | (self.b == q)))[0]; ram = [(np.arctan2(*(np.where(self.a[j] == q, self.B[j], self.A[j]) - W[q])[::-1]), self.szer[j] / 2) for j in i]
            self.ronda.append(dict(x=float(W[q, 0]), g=float(W[q, 1]), h=float(self.h[i].max()) + .25, ramiona=ram))
        P.log('ronda na końcach alei:', len(self.ronda), [(round(r['x']), round(r['g'])) for r in self.ronda])

    def odl_ronda(self, s, t):
        """Odległość od brzegu najbliższego ronda [m], ujemna w środku."""
        w = np.full(np.shape(s), 1e6)
        for r in self.ronda: w = np.minimum(w, np.hypot(np.asarray(s, float) - r['x'], np.asarray(t, float) - r['g']) - R_RONDA)
        return w

    def zbuduj_ronda(self, zb, kol, los):
        import baza, bpy
        if not self.ronda: return
        w = P._Wstegi(); Q, A, M = [], [], []; n = 96; f = np.linspace(0, 2 * np.pi, n + 1); sr = (f[1:] + f[:-1]) / 2; pol = (R_RONDA - R_WYSPY) / 2; trawa, bruk = (.052, .092, .024, 1), (.45, .43, .39, 1)
        for r in self.ronda:
            wjazd = np.zeros(n, bool)                                     # u wylotu ulicy jezdnia bez krawężnika
            for kat, p in r['ramiona']: wjazd |= np.abs((sr - kat + np.pi) % (2 * np.pi) - np.pi) < np.arcsin(p * .86 / R_RONDA)
            for v0, v1 in ((-1, 0), (0, 1)):
                r0, r1 = (R_WYSPY + (v + 1) * pol for v in (v0, v1)); X = r['x'] + np.stack([r0 * np.cos(f[:-1]), r0 * np.cos(f[1:]), r1 * np.cos(f[1:]), r1 * np.cos(f[:-1])], 1); G = r['g'] + np.stack([r0 * np.sin(f[:-1]), r0 * np.sin(f[1:]), r1 * np.sin(f[1:]), r1 * np.sin(f[:-1])], 1)
                Q.append(P.na_scene(X, G, np.full(X.shape, r['h'])).reshape(-1, 3)); A.append(np.tile([[v0, pol, 3, 0], [v0, pol, 3, 0], [v1, pol, 3, 0], [v1, pol, 3, 0]], (n, 1)).astype(np.float32)); m = np.stack([f[:-1], f[1:], f[1:], f[:-1]], 1) * 36; M.append(np.stack([m, np.repeat(np.where(wjazd & (v1 > 0), 0.0, 1000.0)[:, None], 4, 1), m * 0], -1).reshape(-1, 3))
            kolo = lambda ra, ha, barwa: w.siatka(r['x'] + np.cos(f)[:, None] * np.array(ra), r['g'] + np.sin(f)[:, None] * np.array(ra), np.broadcast_to(np.array(ha, float) + r['h'], (n + 1, len(ra))), barwa)
            kolo((R_RONDA, R_RONDA + 3.5), (0, -2.6), bruk); kolo((R_WYSPY + .2, R_WYSPY, R_WYSPY - 1.4), (0, .55, .6), bruk); kolo((R_WYSPY - 1.4, 17, 8, 0), (.6, 1.3, 2.0, 2.2), trawa); kolo((R_WYSPY - 1.4, R_WYSPY - 1.9), (.75, .78), (1.0, .56, .22, 2.2)); kolo((11.5, 9), (2.05, 2.2), (.50, .34, .08, 1))
            for ile, ra, gt, sk, hh in ((12, 20.5, ('buk', 2), .8, 1.0), (4, 4.5, ('dab', 1), 1.15, 2.1)):
                a = np.arange(ile) / ile * 2 * np.pi + .2; zb.dodaj(('drzewo', *gt, 0), P.na_scene(r['x'] + ra * np.cos(a), r['g'] + ra * np.sin(a), np.full(ile, r['h'] + hh)), los.uniform(0, 6.28, ile), los.uniform(.9, 1.1, ile) * sk, np.stack([los.random(ile), np.zeros(ile), np.zeros(ile)], 1)); zb.drzew += ile
        q = np.concatenate(Q); v = np.arange(len(q)).reshape(-1, 4); F = np.concatenate([v[:, [0, 2, 1]], v[:, [0, 3, 2]]])
        kol.objects.link(bpy.data.objects.new('Ronda', baza.siatka('Ronda', q, F.ravel(), [('droga', 'FLOAT_COLOR', np.concatenate(A)), ('metry', 'FLOAT_VECTOR', np.concatenate(M))], baza.M.drogi(baza.WSPOLNE)))); w.wstaw('Ronda · wyspy', kol)

    # ── Drzewa i ścieżki ──
    def _na_jezdni(self, s, t, d=2.0):
        """Czy punkt leży na jezdni albo bliżej niż ok. 3 m od niej."""
        s, t = np.asarray(s, float), np.asarray(t, float); x0 = s.min() - 20; nx, ny = int((s.max() - x0) / d) + 9, int(t.max() / d) + 9
        return self.raster(self.zost & (self.s[:, 0] > x0 - 200) & (self.s[:, 0] < s.max() + 200), x0, nx, ny, d, .5)[(t / d).astype(int).clip(0, ny - 1), ((s - x0) / d).astype(int)]

    def szpalery(self, oko, zb, los):
        """Drzewa po obu stronach alei (co 14 m, do 9 km) i ulic zbiorczych (co 21 m, do 4,5 km), poza jezdnią, z przerwą na skrzyżowania."""
        o = self.V.mean(1); odl = np.linalg.norm(o - oko.oko, axis=1); Q = []
        for sz, co, zas in ((42, 14.0, 9000), (26, 21.0, 4500)):
            m = np.nonzero(self.zost & self.nisko.all(1) & (np.abs(self.szer - sz) < 1) & (odl < zas))[0]
            if not len(m): continue
            V = self.V[m]; dl = self.dl[m]; ile = np.maximum(1, np.round(dl / co).astype(int)); nr = np.repeat(np.arange(len(m)), ile); u = ((np.concatenate([np.arange(q) for q in ile]) + .5) / ile[nr])[:, None]
            bok = V[:, 3] - V[:, 0]; bok /= np.linalg.norm(bok, axis=1, keepdims=True)
            for i, j, zn in ((0, 1, -1), (3, 2, 1)): Q.append(V[nr, i] * (1 - u) + V[nr, j] * u + bok[nr] * zn * 4.0)
        if not Q: return
        Q = np.concatenate(Q); s, t, _ = P._plan(Q); m = (los.random(len(Q)) < .9) & ~self._na_jezdni(s, t) & (self.odl_ronda(s, t) > 5); Q = Q[m]; gt = np.where(los.random(len(Q)) < .6, 'buk', 'dab')
        for z in ('buk', 'dab'): i = gt == z; zb.dodaj(('drzewo', z, 2, 0), Q[i], los.uniform(0, 6.28, i.sum()), los.uniform(.75, 1.0, i.sum()), np.stack([los.random(i.sum()), np.zeros(i.sum()), np.zeros(i.sum())], 1)); zb.drzew += int(i.sum())
        P.log('szpalery ulic:', len(Q), 'odrzucone, bo na jezdni przecznicy albo przy rondzie:', int((~m).sum()))

    def deptaki(self, oko, zb, kol, los, zasieg=7000.0):
        """Dawna jezdnia między skrzyżowaniem i zielenią to deptak w parku, ze szpalerem po obu stronach."""
        w = P._Wstegi(); k = self.k; m = np.nonzero(self.cofniete & (self.szer > 20) & self.nisko.all(1) & (self.A[:, 1] < 8600) & (np.linalg.norm(self.V.mean(1) - oko.oko, axis=1) < zasieg) & (self.dl > 6))[0]; km = 0.0
        for q in m:
            u = np.linspace(0, 1, max(3, int(self.dl[q] / 9) + 1))[:, None]; L = self.A[q] * (1 - u) + self.B[q] * u; dobre = (k.czytaj('H', L[:, 0], L[:, 1]) > .3) & (self.odl_ronda(L[:, 0], L[:, 1]) > -2) & (k.czytaj('T', L[:, 0], L[:, 1]) < -10)
            if not dobre.all(): continue
            w.wstega(k, L, 9.0, (.44, .42, .37, 1), 1.3, 8); km += self.dl[q] / 1000; e = (self.B[q] - self.A[q]) / self.dl[q]; S = np.concatenate([L[::2] + np.array([-e[1], e[0]]) * z * 9.5 for z in (-1, 1)]); S = S[~self._na_jezdni(S[:, 0], S[:, 1]) & (self.odl_ronda(S[:, 0], S[:, 1]) > 5)]; ile = len(S)
            if not ile: continue
            zb.dodaj(('drzewo', 'buk', 2, 0), P.na_scene(S[:, 0], S[:, 1], k.wysokosc(S[:, 0], S[:, 1], 8)), los.uniform(0, 6.28, ile), los.uniform(.8, 1.05, ile), np.stack([los.random(ile), np.zeros(ile), np.zeros(ile)], 1)); zb.drzew += ile
        w.wstaw('Deptaki', kol); P.log(f'deptaki w miejscu cofniętych ulic: {km:.1f} km')


_WSTAW = {}
def podlacz(siec):
    """Siatka „Ulice” bierze odcinki z `siec.zost`, a nie z samej maski zieleni. `baza._wstaw_siatke` sprzed `przyroda` musi być zapamiętane w `zapamietaj`."""
    import baza
    _WSTAW['siec'] = siec
    if 'przyroda' in _WSTAW: return
    _WSTAW['przyroda'] = baza._wstaw_siatke

    def wstaw(nazwa, a, plik):
        s = _WSTAW['siec']
        if nazwa != 'Ulice' or s.plik is not baza.S.plik: return _WSTAW['przyroda'](nazwa, a, plik)
        baza._zbierz(baza.S.plik, baza.S.opis['partie']); idx = plik.tab(a['idx']).reshape(-1, 3).astype(np.int64); return _WSTAW['baza'](nazwa, a, P._Podmiana(plik, a['idx'], idx[s.zost[idx[:, 0] // 4]].astype(np.uint32).ravel()))
    baza._wstaw_siatke = wstaw


def zapamietaj():
    import baza
    if 'baza' not in _WSTAW: assert not getattr(baza, '_przyroda', False), 'ulice.zapamietaj() przed pierwszym przyroda.usun_zabudowe'; _WSTAW['baza'] = baza._wstaw_siatke
