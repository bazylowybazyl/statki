# RZEŹBA PARKÓW: podklasa `przyroda.Krajobraz` z własnym obrysem przyrody, wodą i polem wypiętrzania.
# Erozja, piargi, potoki, materiały i sadzenie lasu zostają z zestawu; tu jest tylko to, co opisuje układ (`kd_uklad`).
import math
from pathlib import Path
import numpy as np
import przyroda as P
import trasa
import kd_uklad as U
from przyroda import gladko, fbm, szum, poklad, zgiecie, rozmyj, probka

P.PAMIEC = P.REPO / '.tmp/blender/tor21/krajobraz-dzielnice/pamiec'


def _punkty_pola(pkt, u, g, r=1500.0):
    """Gładkie pole z wartości w punktach (u, g, wartość)."""
    q = [((u - a) ** 2 + (g - b) ** 2) / (2 * r * r) for a, b, _ in pkt]; m = np.minimum.reduce(q); s = w = 0.0      # względem najbliższego punktu: daleko od wszystkich rządzi najbliższy, nie średnia
    for e, (_, _, v) in zip(q, pkt): k = np.exp(m - e); s = s + k * v; w = w + k
    return s / w


# Docelowa wysokość masywów [m] w układzie parku; zero = dolina.
MASYWY = {
    'fiord': [(-3900, 1500, 0), (-3400, 2700, 700), (-2500, 2550, 1150), (-1800, 3000, 1550), (-3100, 3900, 1500), (-1500, 3900, 650), (-2500, 3800, 1100), (-2400, 4900, 2350), (-1000, 5000, 2000), (-3600, 5600, 1500),
              (-1500, 6900, 2950), (-300, 6400, 1900), (100, 7700, 2700), (-3500, 7300, 1800), (1500, 8100, 2750), (2700, 7100, 2450), (3700, 6400, 1500),
              (900, 1450, 700), (1750, 1700, 1950), (2600, 1650, 1750), (3500, 2000, 800), (1350, 2650, 500), (2300, 2800, 750), (3200, 2900, 1100), (1700, 3800, 2050), (2700, 3900, 2400), (3600, 4400, 1300), (2500, 5300, 2000), (2100, 6200, 2150),
              (0, 9300, 2400), (-3000, 9300, 1900), (3000, 9300, 2000)],
    'rownina': [(-3900, 4500, 0), (-3600, 7000, 700), (-2400, 7600, 1700), (-1200, 6600, 900), (-600, 8300, 2500), (900, 7000, 1700), (1500, 8600, 2700), (2400, 6300, 1500), (3300, 7300, 2100), (3700, 4300, 700), (3300, 5600, 1100), (0, 5000, 0), (0, 2500, 0), (-3000, 2500, 0), (2500, 2500, 0), (1500, 5300, 300), (3600, 2000, 0), (0, 10500, 1800), (-3000, 10500, 1300), (3000, 10500, 1700)],
    'wyzyna': [(-3900, 2000, 0), (0, 4500, 0), (-3000, 5000, 0), (3000, 5000, 0), (0, 2000, 0), (3900, 2000, 0), (-2600, 6900, 700), (-1500, 8000, 2100), (300, 7300, 1300), (900, 8600, 2700), (2500, 7600, 1900), (3600, 7200, 900), (-3700, 8000, 900), (0, 10200, 2100), (-2800, 10000, 1500), (2900, 10200, 1700), (0, 12300, 0), (-3000, 12300, 0), (3000, 12300, 0)],
}
SZCZYT = 3000.0


class Parki(P.Krajobraz):
    """Dwa (albo trzy) parki okresu w jednej mapie. `gniazda` — numery parków, które leżą w zasięgu mapy."""

    def __init__(self, x0, x1, gniazda, ziarno=21, krok=16, nazwa='dzielnice', x_gor=None):
        super().__init__(x0, x1, krok=krok, ziarno=ziarno, glebokosc=14336.0, miejsce='centrum', nazwa=nazwa)
        self.o.update(x_gor=float(x0 if x_gor is None else x_gor), poziom=16.0, lesistosc=.10, gory=[dict(x0=x0, x1=x1)], uklad=31, gniazda=list(gniazda), rodzaje={str(n): U.rodzaj(n) for n in gniazda},
                      kotly=[dict(x=U.srodek(n) + U.ALKOWY[U.rodzaj(n)][0][2], prog=500) for n in gniazda], ksztalt=[U.SRODEK_0, U.POL, U.WYBRZUSZENIE, U.PAS, U.BASEN, U.WODA, U.OGROD, U.OCZKO, U.BASENY_OSI, U.FIORD_ZATOKA, U.FIORD_RAMIE, U.ROWNINA_JEZIORO, U.ROWNINA_RZEKA, U.STARORZECZA, U.ROWNINA_PRZYSTAN, U.WYZYNA_JEZIORO, U.KRAWEDZ_WYZYNY, U.ALKOWY, U.DOLINY, U.WODOSPADY, U.TYL_PLASKI, MASYWY, SZCZYT])

    def _droga(self): return trasa.MIEJSCA['centrum'] * 1000

    def _maska_rodzaju(self, X, rodzaj):
        n, u = U.gniazdo(X); m = np.zeros(np.shape(X), bool)
        for k in self.o['gniazda']:
            if self.o['rodzaje'][str(k)] == rodzaj: m |= n == k
        return m, u

    # ── Woda ──
    def _woda(self, X, G):
        """→ (T, L): odległość w głąb od brzegu [m], dodatnia w wodzie; poziom lustra."""
        zi = self.o['ziarno']; E = U.park(X, G); wp = gladko(60, 420, E)
        fala = lambda dl, s, z: s * fbm(X / dl, G / dl, 4, zi + z)
        # Kanał nabrzeżny: w dzielnicach równy, w parkach dziki brzeg od strony tarasu.
        a, b = U.BASEN; T = np.minimum(G - a, b + wp * (60 + fala(420, 150, 80)) - G); L = np.full(X.shape, U.WODA)
        # Park miejski: staw i długie lustro wody w osi.
        _, u = U.gniazdo(X); v = np.abs(u) - U.GNIAZDO / 2; q = np.sqrt((v / U.OCZKO[0]) ** 2 + ((G - U.OGROD['g'] - 90) / U.OCZKO[1]) ** 2) + .16 * fbm(X / 260, G / 260, 3, zi + 88)
        T = np.maximum(T, np.maximum((1 - q) * U.OCZKO[1], np.minimum(U.BASENY_OSI[2] - np.abs(v), np.minimum(G - U.BASENY_OSI[0], U.BASENY_OSI[1] - G))))
        m, u = self._maska_rodzaju(X, 'fiord')
        if m.any():
            z = fala(900, 170, 82) + fala(240, 45, 83)
            t = np.maximum(-U.odl_odcinkow(U.gladka(U.FIORD_ZATOKA), u, G)[0], -U.odl_odcinkow(U.gladka(U.FIORD_RAMIE), u, G)[0]) + z
            T = np.where(m, np.maximum(T, np.minimum(np.minimum(t, G - a), E - 62)), T)
        m, u = self._maska_rodzaju(X, 'rownina')
        if m.any():
            t = -U.odl_odcinkow(U.gladka(U.ROWNINA_JEZIORO), u, G)[0] + fala(600, 120, 84) + fala(170, 30, 85)
            T = np.where(m, np.maximum(T, np.minimum(np.minimum(t, G - a), E - 62)), T)
            t = -U.odl_odcinkow(U.gladka(U.ROWNINA_PRZYSTAN), u, G)[0] + fala(500, 90, 89); T = np.where(m, np.maximum(T, np.minimum(np.minimum(t, G - a), E - 62)), T)
            for s in U.STARORZECZA: T = np.where(m, np.maximum(T, -U.odl_odcinkow(U.gladka(s), u, G)[0] + fala(150, 22, 86)), T)
        m, u = self._maska_rodzaju(X, 'wyzyna')
        if m.any():
            t = -U.odl_odcinkow(U.gladka(U.WYZYNA_JEZIORO), u, G)[0] + fala(700, 140, 90) + fala(190, 34, 91); T = np.where(m, np.maximum(T, np.minimum(np.minimum(t, G - a), E - 62)), T)
        return T, L

    def _rzezba_dodatkowa(self, X, G, h):
        """Leśna wyżyna z urwiskiem i alkowy skalne, z których spadają wodospady."""
        zi = self.o['ziarno']; E = U.park(X, G); m, u = self._maska_rodzaju(X, 'wyzyna')
        if m.any():
            kr = U.KRAWEDZ_WYZYNY + 420 * szum(X / 1500, X * 0 + .3, zi + 320) + 150 * fbm(X / 420, G / 420, 4, zi + 321); w = G - kr; bok = gladko(150, 1500, E) * gladko(12200, 9800, G)
            gora = 560 + 150 * fbm(X / 1700, G / 1700, 4, zi + 323) + 40 * fbm(X / 420, G / 420, 3, zi + 324) + .035 * np.clip(G - 2500, 0, 5000); pol = gladko(-.25, .25, szum(X / 900, X * 0 + .7, zi + 326)); prog = (.45 + .4 * pol) * gladko(0, 130, w) + (.55 - .4 * pol) * gladko(190 + 160 * szum(X / 700, G / 700, zi + 325), 520, w); prog = prog * bok
            h = np.where(m, np.maximum(h, gora * prog + 26 * gladko(-420, 0, w) * gladko(60, 400, E)), h)
        szk = 90 * fbm(X / 420, G / 420, 4, zi + 330) + 30 * fbm(X / 110, G / 110, 3, zi + 331)
        for r in set(self.o['rodzaje'].values()):
            m, u = self._maska_rodzaju(X, r)
            if U.DOLINY[r]:
                D = np.array(U.DOLINY[r], float); od, t = U.odl_odcinkow(D[:, :3], u, G); h = np.where(m, np.minimum(h, np.interp(t * (len(D) - 1), np.arange(len(D)), D[:, 3]) + np.maximum(0, od + .5 * szk) * 1.05), h)
            for a0, b0, a, b, pr, dno, nach in U.ALKOWY[r]: h = np.where(m, np.minimum(h, dno + np.maximum(0, U.odl_odcinkow([(a0, b0), (a, b)], u, G)[0] + szk - pr) * nach), h)
        return h

    def _wodospady(self):
        """Własne potoki układu (x, g, zlewnia) z wodospadem; reszta potoków wynika z erozji."""
        w = []; self.progi = []
        for k in self.o['gniazda']:
            r = U.rodzaj(k); L = U.gladka(U.WODOSPADY[r], 24); x = U.srodek(k) + L[:, 0]; w.append(np.column_stack([x, L[:, 1], np.linspace(.6, 1, len(L)) * U.ZLEWNIA])); a = U.ALKOWY[r][0]
            i = int(np.hypot(L[:, 0] - a[2], L[:, 1] - a[3]).argmin()); self.progi.append((x[i], L[i, 1], x[i], L[i, 1], a[4], 500.0))
        self.progi = np.array(self.progi, float).reshape(-1, 6); return w

    def _rzeki(self):
        w = []
        for k in self.o['gniazda']:
            if self.o['rodzaje'][str(k)] == 'rownina': w.append(dict(p=[(U.srodek(k) + a, b) for a, b in U.ROWNINA_RZEKA], szer=(95, 210), poziom=(46, U.WODA)))
        return w

    def _pole(self, X, G, T): return U.brzeg(X, G)

    def _cel(self, X, G):
        """Docelowa wysokość masywów, wygaszona przy mieście i przy kanale."""
        H = np.zeros(X.shape)
        for r in set(self.o['rodzaje'].values()):
            m, u = self._maska_rodzaju(X, r)
            if m.any(): H = np.where(m, _punkty_pola(MASYWY[r], u, G, 470.0), H)
        return H * (1 + .30 * szum(X / 800, G / 800, self.o['ziarno'] + 13)) * gladko(330, 1000, G)      # przy kanale nisko: pas brzegu zostaje zielony

    # ── Góry: erozja na własnym polu wypiętrzania ──
    def _pasmo(self, d, D):
        o = self.o; los = np.random.default_rng(o['ziarno']); zi = o['ziarno']; h = None; skala = SZCZYT / 60
        nx0, ny0 = self._T.shape[1], self._T.shape[0]
        for r, n in zip([q for q in (128, 64, 32, 16, 8) if q >= d], (150, 80, 40, 14, 6)):
            nx, ny, X, G = self._siatka(r); D = poklad(zgiecie(self.s0 + X[0])[None], G); poza = ~(D < 4500)
            T = probka(self._T, (X - o['x0']) / d - .5, G / d - .5, 1); E = U.park(X, G); cel = self._cel(X, G)
            w = 110 * fbm(X / 900, G / 900, 4, zi + 12)
            wolne = (E > 150) & (G > 330) & (T < -30 + 0 * w) & (cel + w > 120) & ~poza
            wyp = np.clip(cel / SZCZYT, 0, 1.3) ** .9 * gladko(100, 900, E) * np.clip(.75 + .55 * szum(X / 2100, G / 2100, zi + 9), .35, 1.4)
            hs = cel * .62 * gladko(0, 900, E); gs = np.where(poza.any(0), poza.argmax(0), ny) * r; przy = (G > gs[None] - 170) & ~poza & (cel > 300); wolne &= ~przy
            if h is None: h = np.where(wolne, 30 + fbm(X / 900, G / 900, 5, zi + 2) * 30, 0.0)
            else: h = np.where(wolne, P._powieksz(h, ny, nx) + fbm(X / r / 7, G / r / 7, 3, zi + 20) * r * .06, 0)
            h = np.where(przy, hs, h)
            twarda = 1 - .62 * gladko(1500, 300, -T) * gladko(-1e4, -900, T)        # przy fiordzie skała twarda: ściany schodzą do wody stromo

            def twardosc(z, X=X, G=G, tw=twarda):
                q = z + X * .11 + G * .06 + szum(X / 2600, G / 2600, zi + 31) * 240
                return tw * np.exp(.75 * szum(q / 150, q * 0 + .5, zi + 33) + .4 * szum(q / 47, q * 0 + .5, zi + 34) + 1.1 * szum(X / 1300, G / 1300, zi + 35))
            czesci = 4 if r == 128 else 1
            for _ in range(czesci):
                h, A, odb = P.eroduj(h, wyp * skala * (1 if r > 16 else .6), wolne, poza, r, .23, n // czesci, los, {128: 9e4, 64: 5e4, 32: 2e4, 16: 8e3, 8: 3e3}[r], twardosc, {128: 60, 64: 60, 32: 40, 16: 14, 8: 5}[r])
                q = np.quantile(h[wolne], .9992); skala = min(SZCZYT / 60 * 2.4, skala * min(2.5, max(.4, SZCZYT / q)) ** .8)
            if r <= 64:                                          # masywy dostają zamówioną wysokość: gładki mnożnik, kształt po erozji zostaje
                k = max(1, int(300 / r)); mx = rozmyj(np.where(wolne, h, 0) ** 6, k) ** (1 / 6) / .84; wz = np.clip(rozmyj(cel, k) / np.maximum(mx, 80), .45, 2.4); h = np.where(wolne, h * rozmyj(np.where(wolne, wz, rozmyj(wz, k)), k), h)
            if r == max(d, 32): surowe = (A, odb, wolne, r)
            P.log(f'erozja {r} m: {nx} × {ny}, szczyt {h.max():.0f} m')
        ost = np.where(poza.any(0), np.maximum(0, poza.argmax(0) - 1), ny - 1); jj = np.arange(ny)[:, None]
        h = np.where(jj > ost[None], h[ost, np.arange(nx)][None], h); wx, wg = self._wygiecie(X, G)
        h = np.where(wolne, np.minimum(h, rozmyj(h, max(1, 96 / d)) + 70), h)
        i, j = (X + wx - o['x0']) / d - .5, (G + wg) / d - .5
        return np.where(poza, 0, probka(h, i, j)), np.exp(probka(np.log(np.maximum(A, d * d)), i, j, 1)), surowe, (probka(wolne.astype(np.float32), i, j, 1) > .5) & ~poza, poza

    def _wygiecie(self, X, G):
        # Wygięcie mapy gaśnie przy wodzie i mieście, żeby stoki nie weszły na jezioro ani na domy.
        wx, wg = super()._wygiecie(X, G)
        if not hasattr(self, '_T'): return wx * 0, wg * 0
        d = self.o['krok']; T = probka(self._T, (np.asarray(X) - self.o['x0']) / d - .5, np.asarray(G) / d - .5, 1); s = .55 * gladko(80, 900, -T) * gladko(150, 900, U.park(X, G)); return wx * s, wg * s

    # ── Złożenie map (jak `Krajobraz._licz`, z obrysem i wodą układu) ──
    def _licz(self):
        o = self.o; d = o['krok']; zi = o['ziarno']; nx, ny, X, G = self._siatka(d); x0 = o['x0']
        D = poklad(zgiecie(self.s0 + X[0])[None], G); poza = ~(D < 4500)
        T, L = self._woda(X, G); self._T = T.copy(); self.biegi = []; o['rzeki'] = self._rzeki()
        for q in o['rzeki']:
            B = P.krzywa(q['p'], 60); s = np.r_[0, np.cumsum(np.hypot(*np.diff(B, axis=0).T))]; n = P._normalne2(B); sz = q['szer'][0] + (q['szer'][1] - q['szer'][0]) * s / s[-1]
            am = np.minimum(1, np.minimum(s, s[-1] - s) / 700)
            B = B + n * (am * (120 * szum(s / 420, s * 0 + .5, zi + 90) + 50 * szum(s / 170, s * 0 + 3.5, zi + 91)))[:, None]
            B = P.krzywa(np.column_stack([B, sz])[::2], d * .7); s = np.r_[0, np.cumsum(np.hypot(*np.diff(B[:, :2], axis=0).T))]
            lv = q['poziom'][0] + (q['poziom'][1] - q['poziom'][0]) * gladko(0, .92, s / s[-1])
            od, nr = P._odleglosc(B[:, :2], x0, d, ny, nx, 1400); pol = B[:, 2] / 2 * (1 + .22 * szum(s / 240, s * 0 + .5, zi + 93))
            t = np.where(od < 1e8, pol[nr] - od, -1e4) + 7 * fbm(X / 90, G / 90, 2, zi + 94)
            rz = (t > T) & (t > -1.5e3); L = np.where(rz & (T < -5), lv[nr], L); T = np.maximum(T, t); self.biegi.append(np.column_stack([B, lv]))
        self._T = T.copy(); T = np.where(T > -900, rozmyj(T, 1), T); Lg = np.where(T > -700, rozmyj(L, 2), L)
        E = U.brzeg(X, G); Ep = U.park(X, G); wp = gladko(0, 700, Ep)
        # Dno: przy kanale i na bulwarze równo i nisko, w głębi parku pagórki.
        poz = 5.0 + (o['poziom'] - 4) * gladko(20, 130, G) + wp * gladko(300, 1500, G) * (10 + 26 * np.maximum(-.25, fbm(X / 1500, G / 1100, 4, zi + 40)) * gladko(500, 1800, -T))
        grunt = -4 + (poz + 4) * gladko(-16, 70, E) + wp * 2.2 * fbm(X / 260, G / 260, 3, zi + 45)
        grunt += np.maximum(0, rozmyj(L, 12) - o['poziom'] - 1) * gladko(1380, 500, -T) * gladko(-30, 420, E)
        # Erozja liczy się w oknie od `x_gor`: poszerzenie mapy o samą dzielnicę nie zmienia kształtu gór.
        x0_, T_ = o['x0'], self._T; pas = int(round((o['x_gor'] - x0_) / d)); o['x0'], self._T = o['x_gor'], T_[:, pas:]
        try: h, A, surowe, wolne, _ = self._pasmo(d, D); self.potoki = self._potoki(*surowe)
        finally: o['x0'], self._T = x0_, T_
        h, A, wolne = (np.pad(q, ((0, 0), (pas, 0)), constant_values=v) for q, v in ((h, 0.0), (A, d * d), (wolne, False)))
        self.potoki = [p for p in self.potoki if all(np.hypot(p[-1, 0] - q[-1, 0], p[-1, 1] - q[-1, 1]) > 500 for q in self._wodospady())] + self._wodospady(); h = self._rzezba_dodatkowa(X, G, h)
        h, osad = P._piargi(h, poza, d, .5 + fbm(X / 240, G / 240, 4, zi + 50) * .9); H = grunt + h
        for p in self.potoki:                                          # stożki napływowe u wylotu dużych potoków
            u = p[-1]; r = 200 + 380 * min(1, math.sqrt(u[2] / 6e6)); q = np.hypot(X - u[0], G - u[1])
            z_ = float((probka(H, (p[:, 0] - x0) / d - .5, p[:, 1] / d - .5, 1))[np.hypot(p[:, 0] - u[0], p[:, 1] - u[1]) < 1200].min()) - 1.0
            H = np.where((E > 60) & (T < -20), np.maximum(H, np.minimum(grunt + np.maximum(0, (r - q)) * .075, np.maximum(grunt, z_))), H)
        tar = np.zeros(X.shape)
        # Brzeg: na równinie plaże i łąki zalewowe, pod masywem stok wchodzi prosto w wodę.
        stromo = np.clip(rozmyj(np.clip(h / 260, 0, 1), 24 * 16 / d / 2) * 1.8, 0, 1); gl = np.where(T > -60, 26.0, 26.0)
        dno = Lg - np.minimum(np.minimum(gl, Lg - 1.5), np.maximum(0, T) * (.13 + .5 * stromo) + np.maximum(0, T - 50) * .10)
        brz = Lg + .15 + np.clip(-T, 0, 40) * .045 + np.maximum(0, -T - 40) * .015 + 1.6 * gladko(18, 60, -T) - 60 * gladko(260, 640, -T)
        a_, b_ = 40 - 34 * stromo, 480 - 400 * stromo; prz = gladko(420, 160, G); a_, b_ = a_ * (1 - prz) + 8 * prz, b_ * (1 - prz) + 70 * prz
        Hw = np.maximum(H, brz - 45 * (1 - gladko(10, 330, E))); w = gladko(0, 1, (-T - a_) / (b_ - a_)); lad = np.where(T > -700, np.maximum(brz, Lg + .15) * (1 - w) + Hw * w, H)
        lad = lad * gladko(-16, 46, E) + (1 - gladko(-16, 46, E)) * np.minimum(lad, grunt)
        H = np.where(T > 0, dno, lad); H = np.where(poza, 0, H)
        ost = np.where(poza.any(0), np.maximum(0, poza.argmax(0) - 1), ny - 1); jj = np.arange(ny)[:, None]
        for m in (H, osad): m[:] = np.where(jj > ost[None], m[ost, np.arange(nx)][None], m)
        gy, gx = np.gradient(rozmyj(H, 1), d); nach = np.hypot(gx, gy)
        wil = .42 + .11 * np.log10(np.maximum(A, d * d) / (d * d)) * (1 - gladko(.5, 1.2, nach)) + .30 * gladko(-500, -20, T) + .16 * np.clip(-gx, -1, 1) + .22 * fbm(X / 1100, G / 1100, 4, zi + 100)
        plamy = .62 * fbm(X / 1500, G / 1300, 4, zi + 110) + .38 * fbm(X / 330, G / 330, 3, zi + 115); stok = gladko(70, 260, H - o['poziom'])
        granica = 1420 + 330 * szum(X / 1500, G / 1500, zi + 120) + 140 * szum(X / 300, G / 300, zi + 121)
        las = o['lesistosc'] + plamy * (1.45 - .55 * stok) + .62 * stok + .22 * (wil - .5) + .9 * gladko(900, 200, G) * (1 - wp) + .55 * gladko(420, 60, Ep) * gladko(-40, 30, Ep)
        las = gladko(-.02, .20, las) * (1 - gladko(0, 1, (nach - 1.02 - .45 * gladko(1000, 250, H)) / .6)) * gladko(granica + 170, granica - 190, H) * gladko(-14, -40, T) * gladko(10, 60, E) * gladko(14, 40, G)
        las *= 1 - .85 * gladko(6, 26, osad) * gladko(500, 900, H)
        for p in self.parki: las *= gladko(.8, 1.12, np.hypot((X - p['x']) / (p['dl'] / 2), (G - p['g']) / (p['szer'] / 2)))
        self.map = {k: np.asarray(v, np.float32) for k, v in dict(H=H, T=T, L=Lg, E=E, osad=osad, las=las, wil=np.clip(wil, 0, 1), nach=nach, A=np.log10(np.maximum(A, d * d)), tar=tar, pas=wolne).items()}
        self._koryta([False] * (len(self.potoki) - len(o['gniazda'])) + [True] * len(o['gniazda']))

    def _dojscie(self, x, g):
        # Potok nie wychodzi z parku: pas przy mieście jest dla niego zaporą (inaczej wciąłby się pod płytę miasta).
        H = self.map['H']; self.map['H'] = np.where(self.map['E'] < 140, 5000, H).astype(np.float32)
        try: w = super()._dojscie(x, g)
        finally: self.map['H'] = H
        return None if w is None or self.czytaj('E', w[:, 0], w[:, 1]).min() < 130 else w

    # ── Śnieg w fiordzie zaczyna się niżej: materiał czyta wysokość z atrybutu, więc wystarczy ją tam podnieść ──
    def nizszy_snieg(self, baza, o_ile=700.0):
        import bpy
        me = bpy.data.objects['Teren'].data; n = len(me.vertices); q = np.empty(3 * n, np.float32); a = me.attributes['m3'].data; a.foreach_get('vector', q); q = q.reshape(-1, 3)
        V = np.empty(3 * n, np.float32); me.vertices.foreach_get('co', V); x, _, _ = P.ze_sceny(V.reshape(-1, 3).astype(float)); m, u = self._maska_rodzaju(x, 'fiord')
        q[:, 0] += o_ile * m * gladko(900, 1500, q[:, 0]) * gladko(5200, 4400, np.abs(u)); a.foreach_set('vector', q.ravel())
