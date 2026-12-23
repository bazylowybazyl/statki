# MODUŁ DOLINY: krajobraz jednego okresu planu miasta (36,86 km), który styka się sam ze sobą.
# Mapy liczą się raz na płaskim tarasie, potem `Dolina` rozkłada je w okresach na dowolny odcinek ringu. Pasmo jest grzbietem
# o dwóch stokach: gdzie taras zawija się w ścianę, ściana sama ucina tylny stok, a gdzie jest płaski, góry stoją wolno.
# Dzięki temu jeden moduł pasuje do każdego zagięcia tarasu.
# x — metry planu (jak w miejscu „centrum”: plan ma tam tę samą fazę), g — metry od krawędzi tarasu przy kanale, h — nad tarasem.
import math
import numpy as np
import przyroda as P
from przyroda import fbm, gladko, probka, rozmyj, szum
from trasa import OKRES

WERSJA_MODULU = 8                                    # zmiana wzorów w tym pliku = nowy numer
SZEW = 10000.0                                       # x szwu: niska przełęcz między pasmami, sam las i łąki
OKO_NAD_TARASEM = 1635.0 + 419.0                     # kamera gry w otwartym kanale
ZAPAS, PRZEJSCIE = 1600.0, 500.0                     # liczony zapas za szwem i połowa szerokości przejścia między końcami
KM = 1000.0


def okr(dx):
    """Różnica położeń w obrębie okresu, −P/2…P/2."""
    return (np.asarray(dx, float) + OKRES / 2) % OKRES - OKRES / 2


def _okresowa(punkty, gladz=0.0):
    """Gładka krzywa okresowa przez punkty (km, wartość) → funkcja x [m]."""
    q = np.array(sorted((a * KM % OKRES, b) for a, b in punkty), float); xs, ys = q.T
    X = np.arange(-20, OKRES / 100 + 20) * 100.0; Y = np.interp(X, np.r_[xs - OKRES, xs, xs + OKRES], np.r_[ys, ys, ys])
    r = max(1, int(gladz / 100)); Y = rozmyj(np.r_[Y, Y, Y][None], r)[0][len(Y):2 * len(Y)] if gladz else Y
    return lambda x: np.interp(np.asarray(x, float) % OKRES, X, Y)


# ── Szkielet z planu miasta: dwie aleje wzdłuż ringu (osie jezdni odczytane z planu) ──
ALEJA_1 = _okresowa([(0, 3730), (2, 3770), (3.3, 3700), (4.2, 3930), (5.2, 4200), (6.6, 4160), (8, 4100), (10, 3930), (11.8, 4100), (12.7, 4000), (13.5, 3720), (15.7, 3540),
                     (17.8, 3750), (18.5, 3820), (20.3, 3640), (21.8, 3820), (23, 3970), (24.7, 4250), (27, 3950), (28.4, 4060), (30.2, 3980), (31.5, 3900), (33.3, 3480), (35.2, 3720)], 200)
ALEJA_2 = _okresowa([(0, 6620), (2, 6600), (4.8, 6780), (6.3, 7000), (8.5, 6560), (11, 6490), (12.7, 6500), (14.8, 6150), (17.8, 6520), (19.3, 6700), (21.3, 6540), (23.2, 6940),
                     (26.5, 6730), (27.9, 6420), (29.5, 6600), (31.9, 6330), (34, 6200), (36.3, 6680)], 200)
# Rzeczy, których zieleń nie może ruszyć: wielkie gmachy przy kanale (x, t, połowy) i dwa okrągłe osiedla pasa (elipsy).
GMACHY = [(x, (a + b) / 2, 875.0, (b - a) / 2 + 25) for x, a, b in ((1936.0, 529, 1304), (4736.0, 260, 1019), (7326.0, 459, 1234), (12385.0, 311, 1070), (18339.0, 299, 1074), (21029.0, 454, 1213),
                                                                (24061.0, 294, 1021), (29403.0, 341, 1100), (36160.0, 276, 1003))]
OSIEDLA = [(11450.0, 2620.0, 1250.0, 1560.0), (16150.0, 2080.0, 1330.0, 1470.0)]


class Rzezba(P.Krajobraz):
    """Mapy modułu na płaskim tarasie, z zapasem za szwem."""

    def policz(self):
        stare = P.zgiecie
        P.zgiecie = lambda s: np.zeros(np.shape(np.asarray(s, float)))          # płaski taras: rzeźba nie zależy od ściany
        try: return super().policz()
        finally: P.zgiecie = stare

    def _droga(self): return 0.0

    def _potoki(self, A, odb, wolne, d, ile=14): return super()._potoki(A, odb, wolne, d, 26)

    def _pole(self, X, G, T):
        z = self.o['ziarno']; w1, w2 = fbm(X / 2300, G / 2300, 4, z + 60, .55), fbm(X / 2300 + 41, G / 2300, 4, z + 61, .55); w3 = fbm(X / 380, G / 380, 3, z + 62)
        q = self.o['uklad']; wolno = _okresowa(q['wolny'], 700)(X)               # 1: granica biegnie aleją, 0: swobodnie, głębiej w dolinie
        # H przechodzi przez zero ok. 78 m w głąb pola, a jezdnia alei ma 25 m od osi: stąd −18.
        przod = (ALEJA_1(X) - 18) * wolno + (_okresowa(q['przod'], 900)(X) + 420 * w1 + 60 * w3) * (1 - wolno)
        tyl = ALEJA_2(X) + 18
        E = np.minimum(G - przod, tyl - G)                                      # dno doliny: od alei do alei, przez cały okres
        jez = 1500 * ((G - 9000) / 3000) ** 2 - 250                            # końce pasma zwężają się w języki
        for p in self.o['gory']:
            e = np.minimum(np.minimum(X - p['x0'] + 900 * w1 - jez, p['x1'] - X + 900 * w2 - jez), np.minimum(G - przod, self._tyl(X, G) + 260 - G))
            E = np.maximum(E, e)
        for k in q['kliny']:
            t = np.clip(G / 3800, 0, 1); e = k['kanal'] / 2 + (k['dolina'] - k['kanal']) / 2 * t ** k.get('wyk', 1.4) - np.abs(okr(X - k['x'] - k.get('skos', 0) * (G - 2000)) + 520 * w1 * k.get('f', 1) + 70 * w3)
            E = np.maximum(E, np.minimum(e, np.minimum(G - k.get('od', 40), przod + 700 - G)))
        for p in self.o['pola']:
            if p['typ'] == 'park':
                r = (np.abs(okr(X - p['x']) / p['a']) ** 3 + np.abs((G - p['g']) / p['b']) ** 3) ** (1 / 3); E = np.maximum(E, (1 - r) * min(p['a'], p['b']))
        for x, g, a, b in GMACHY: E = np.minimum(E, 60 + np.maximum(np.abs(okr(X - x)) - a, np.abs(G - g) - b))
        for x, g, a, b in OSIEDLA: E = np.minimum(E, 60 + (np.hypot(okr(X - x) / a, (G - g) / b) - 1) * min(a, b))
        e = T + 330.0; return np.maximum(E, e)

    def _tyl(self, X, G):
        z = self.o['ziarno']; return self.o['uklad']['tyl'] + 330 * szum(X / 3900, X * 0 + 5.1, z + 13) + 160 * szum(X / 1500, G / 2600, z + 14)

    def _pasmo(self, d, D):
        """Erozja grzbietu o dwóch stokach (wzór: `Krajobraz._pasmo`): podnóże od miasta z rzeźby doliny, tylne przy ścianie."""
        o = self.o; los = np.random.default_rng(o['ziarno']); h = None; zi = o['ziarno']; szczyt = max(p['szczyt'] for p in o['gory']); skala = szczyt / 60
        rozmiary = [r for r in (128, 64, 32, 16, 8) if r >= d]
        for r, n in zip(rozmiary, (160, 90, 40, 14, 6)):
            nx, ny, X, G = self._siatka(r); wyp = np.zeros(X.shape); wolne = np.zeros(X.shape, bool); poza = np.zeros(X.shape, bool); tyl = self._tyl(X, G)
            for p in o['gory']:
                stopa = np.interp(X / KM, *np.array(p['stopa'], float).T); profil = np.interp(X / KM, *np.array(p['profil'], float).T)
                st = stopa + 380 * szum(X / 4300, X * 0 + .3, zi + 3) + 620 * szum(X / 1500, G / 2600, zi + 4)
                wz = gladko(p['x0'], p['x0'] + p['zejscie'], X + 500 * szum(G / 1500, X / 4000, zi + 15)) * gladko(p['x1'], p['x1'] - p['zejscie'], X + 500 * szum(G / 1500, X / 4000 + 9, zi + 16))
                moc = profil * np.clip(1 + .30 * szum(X / 3100, G / 9000 + .7, zi + 9) + .62 * szum(X / 2300, G / 1900, zi + 17) + .30 * szum(X / 950, G / 950, zi + 18), .22, 1.75)      # osobne szczyty i ramiona przed granią
                u = np.minimum(gladko(0, p['podnoze'], G - st), gladko(0, p['podnoze'] * .8, tyl - G)) ** 1.1 * wz * moc
                wyp = np.maximum(wyp, u); wolne |= (G > st) & (G < tyl) & (wz > .002)
            if h is None: h = np.where(wolne, 30 + fbm(X / 900, G / 900, 5, zi + 2) * 30, 0.0)
            else: h = np.where(wolne, P._powieksz(h, ny, nx) + fbm(X / r / 7, G / r / 7, 3, zi + 20) * r * .06, 0)

            def twardosc(z, X=X, G=G):
                w = z + X * .11 + G * .06 + szum(X / 2600, G / 2600, zi + 31) * 240
                return np.exp(.75 * szum(w / 150, w * 0 + .5, zi + 33) + .4 * szum(w / 47, w * 0 + .5, zi + 34) + 1.1 * szum(X / 1300, G / 1300, zi + 35))
            czesci = 4 if r == 128 else 1
            for _ in range(czesci):
                h, A, odb = P.eroduj(h, wyp * skala * (1 if r > 16 else .6), wolne, poza, r, .23, n // czesci, los, {128: 9e4, 64: 5e4, 32: 2e4, 16: 8e3, 8: 3e3}[r],
                                     twardosc if r <= 64 else None, {128: 60, 64: 60, 32: 40, 16: 14, 8: 5}[r])
                q = np.quantile(h[wolne], .9992); skala = min(szczyt / 60 * 9, skala * min(2.5, max(.4, szczyt / q)) ** .8)
                if r != 128: h = np.where(wolne, h * min(1, szczyt / q), h)
            if r == max(d, 32): surowe = (A, odb, wolne, r)
            P.log(f'moduł: erozja {r} m: {nx} × {ny}, szczyt {h.max():.0f} m')
        # Dwustronny grzbiet jest węższy od pasma opartego o ścianę: brakującą wysokość dostaje sama skała, dolne stoki zostają łagodne.
        q = np.quantile(h[wolne], .9992); s = min(1.6, max(1.0, szczyt / q)); h = h * (1 + (s - 1) * gladko(150, 1300, h)); P.log(f'moduł: grań {q:.0f} m, skała × {s:.2f}')
        wx, wg = self._wygiecie(X, G); h = np.where(wolne, np.minimum(h, rozmyj(h, max(1, 96 / d)) + 70), h)
        i, j = (X + wx - o['x0']) / d - .5, (G + wg) / d - .5
        return probka(h, i, j), np.exp(probka(np.log(np.maximum(A, d * d)), i, j, 1)), surowe, probka(wolne.astype(np.float32), i, j, 1) > .5, poza


class Dolina(P.Krajobraz):
    """Moduły rozłożone w okresach na odcinku x0…x1. `odmiany` — lista rzeźb; w okresie nr n stoi odmiany[wzor[n % len]]."""

    def __init__(self, x0, x1, odmiany, kolej=(0,), nazwa='dolina'):
        r = odmiany[0]; super().__init__(x0, x1, krok=r.o['krok'], ziarno=r.o['ziarno'], glebokosc=r.o['gl'], nazwa=nazwa)
        self.odmiany, self.kolej = odmiany, kolej
        for q in ('poziom', 'lesistosc', 'gory', 'tarasy'): self.o[q] = r.o[q]

    def _ktora(self, n): return self.odmiany[self.kolej[int(n) % len(self.kolej)]]

    def policz(self):
        if self.map: return self
        import baza
        self.miejsce = baza.S.miejsce; self.s0 = self._droga(); d = self.o['krok']; x0, x1 = self.o['x0'], self.o['x1']
        nx, ny = int(round((x1 - x0) / d)), int(round(self.o['gl'] / d)); x = x0 + (np.arange(nx) + .5) * d; nr = np.floor((x - SZEW) / OKRES).astype(int); u = x - nr * OKRES
        for r in self.odmiany: r.policz()
        mapy = {}; w = PRZEJSCIE
        for nz in self.odmiany[0].map:
            if nz == 'wkl': continue
            M = np.zeros((ny, nx), np.float32)
            for n in np.unique(nr):
                k = np.nonzero(nr == n)[0]; R = self._ktora(n); wez = lambda R, xx: self._wiersze(R, nz, xx)
                V = wez(R, u[k]); a = u[k] - SZEW; b = SZEW + OKRES - u[k]
                q = np.nonzero(a < w)[0]
                if len(q): t = gladko(-w, w, a[q]); V[:, q] = V[:, q] * t + wez(self._ktora(n - 1), u[k][q] + OKRES) * (1 - t)
                q = np.nonzero(b < w)[0]
                if len(q): t = gladko(-w, w, b[q]); V[:, q] = V[:, q] * t + wez(self._ktora(n + 1), u[k][q] - OKRES) * (1 - t)
                M[:, k] = V
            mapy[nz] = M
        self.map = mapy; self.potoki, self.biegi, pr = [], [], []; self.parki, self.o['jeziora'], self.o['rzeki'], self.o['kotly'] = [], [], [], []
        for n in range(int(np.floor((x0 - SZEW) / OKRES)), int(np.floor((x1 - SZEW) / OKRES)) + 1):
            R = self._ktora(n); dx = n * OKRES; w_zas = lambda q, m=1500: x0 + 60 < q + dx < x1 - 60
            for p in R.potoki:
                if p[:, 0].min() + dx > x0 + 100 and p[:, 0].max() + dx < x1 - 100: self.potoki.append(p + (dx, 0, 0, 0))
            pr += [np.asarray(p) + (dx, 0, dx, 0, 0, 0) for p in R.progi if w_zas(p[0])]
            self.parki += [dict(p, x=p['x'] + dx) for p in R.parki if x0 + 1500 < p['x'] + dx < x1 - 1500]
            self.o['jeziora'] += [dict(j, x=j['x'] + dx, nr=i, okres=n) for i, j in enumerate(R.o['jeziora'])]
            self.o['kotly'] += [dict(q, x=q['x'] + dx) for q in R.o['kotly'] if w_zas(q['x'])]
        self.progi = np.array(pr, float).reshape(-1, 6); self.map['miejski'] = np.zeros_like(mapy['E'])
        P.log(f'dolina: okresy {nr.min()}…{nr.max()}, mapa {nx} × {ny}'); return self._wkleslosc()

    def _wiersze(self, R, nz, xx):
        d = self.o['krok']; m = R.map[nz]; i = (xx - R.o['x0']) / d - .5; a = np.floor(i).astype(int); f = (i - a).astype(np.float32); kol = lambda j: m[:, np.clip(j, 0, m.shape[1] - 1)]
        if nz != 'H': return kol(a) * (1 - f) + kol(a + 1) * f
        w = (-.5 * f + f * f - .5 * f ** 3, 1 - 2.5 * f * f + 1.5 * f ** 3, .5 * f + 2 * f * f - 1.5 * f ** 3, -.5 * f * f + .5 * f ** 3); return sum(kol(a - 1 + k) * w[k] for k in range(4))

    def granica(self, x):
        """g, na którym zaczyna się dolina (brzeg miasta), po osi klina też liczony jak dla sąsiedniej zabudowy."""
        if not hasattr(self, '_gr'): q = self.odmiany[0].o['uklad']; self._gr = _okresowa(q['wolny'], 700), _okresowa(q['przod'], 900)
        wolno = self._gr[0](x); return (ALEJA_1(x) + 60) * wolno + (self._gr[1](x) + 78) * (1 - wolno)

    def sufit(self, x, g):
        """Najwyższa wieża w tym miejscu [m nad tarasem], żeby z kadru gry było widać wodę: prosta od oka do brzegu doliny, a przed klinem
        łagodny spadek (oko patrzy ukośnie do przodu, więc z tyłu za klinem miasto może stać wysoką ścianą)."""
        x, g = np.broadcast_arrays(np.asarray(x, float), np.asarray(g, float)); f = np.maximum(self.granica(x), g + 1); lim = OKO_NAD_TARASEM * (1 - (P.BRZEG + g) / (P.BRZEG + f))
        for q in self.odmiany[0].o['uklad']['kliny']:
            t = np.clip(g / 3800, 0, 1); pol = q['kanal'] / 2 + (q['dolina'] - q['kanal']) / 2 * t ** q.get('wyk', 1.4); dx = okr(x - q['x'] - q.get('skos', 0) * (g - 2000))
            lim = np.minimum(lim, np.where(dx < 0, 130 + .27 * np.maximum(0, -dx - pol), 260 + 1.1 * np.maximum(0, dx - pol)))
        return lim

    def maska(self, s, t, zapas=0.0):
        """Miasto ustępuje tylko dolinie, górom i klinom. Parki na pustych płytach (`miasto.wypelnij_puste`) nic nie usuwają."""
        if 'H0' not in self.map: return super().maska(s, t, zapas)
        H = self.map['H']; self.map['H'] = self.map['H0']
        try: return super().maska(s, t, zapas)
        finally: self.map['H'] = H

    def _w_parku(self, X, G): return np.maximum(super()._w_parku(X, G), self.czytaj('miejski', X.ravel(), G.ravel()).reshape(X.shape))


def ciek(k, punkty, jeziora, szer, poziom):
    """Rzeka przez łańcuch jezior, z biegiem wody: osobny odcinek od jeziora do jeziora, każdy z poziomu wyższego lustra na niższe.
    Jedna `rzeka` przez kilka jezior podnosi wodę przed każdym następnym z powrotem do poziomu źródła. `jeziora` — numery punktów
    leżących w jeziorach i ich lustra {numer: poziom}; ostatni punkt leży w jeziorze. Koniec odcinka dostaje poziom zaniżony, bo tak
    `przyroda._licz` schodzi do lustra dokładnie na brzegu, bez progu u ujścia. Jeziora muszą być dodane w kolejności biegu wody."""
    n = len(punkty); st = sorted({0, n - 1, *jeziora}); lustro = {0: poziom, **jeziora}; w = lambda i: szer[0] + (szer[1] - szer[0]) * i / (n - 1)
    for a, b in zip(st, st[1:]): assert lustro[b] <= lustro[a]; k.rzeka(punkty[a:b + 1], szer=(w(a), w(b)), poziom=(lustro[a], lustro[b] - 40))


# ═══ Układ „Dolina”: jedna rzeźba okresu ══════════════════════════════════════════════════════════════════════════════
def rzezba(ziarno=21, nazwa='dolina-a', **zmiany):
    k = Rzezba(SZEW - ZAPAS, SZEW - ZAPAS + 2504 * 16, ziarno=ziarno, glebokosc=13312.0, miejsce='centrum', nazwa=nazwa); o = k.o
    o['poziom'] = 18.0; o['lesistosc'] = .17; o['wersja'] = WERSJA_MODULU
    o['uklad'] = dict(tyl=11800.0,
        wolny=[(11.5, 0), (12.9, 1), (23.6, 1), (24.4, 1), (37.0, 1), (38.2, 0), (46.8, 0)],
        przod=[(11.5, 5000), (24, 4300), (37.5, 4300), (39.5, 5100), (43, 5000), (46.8, 5250)],
        # Klin: szerokość przy kanale mieści się między gmachami, za nimi rozszerza się tym szybciej, im mniejszy wykładnik `wyk`.
        kliny=[dict(x=40210, kanal=640, dolina=2100, wyk=.85), dict(x=46260, kanal=1250, dolina=2300, skos=.05), dict(x=13960, kanal=900, dolina=1450, skos=-.10, f=.4, wyk=.8),
               dict(x=19700, kanal=620, dolina=2600, f=.7, wyk=.8), dict(x=26350, kanal=1500, dolina=2900, wyk=1.2), dict(x=32250, kanal=1900, dolina=2600, f=.6)])
    o['gory'] += [
        dict(x0=11040.0, x1=25600.0, szczyt=3150.0, zejscie=2100.0, podnoze=2700.0, stopa=[(11, 6200), (15.5, 6050), (18.5, 6400), (20.5, 6150), (25.6, 6500)],
             profil=[(11, .7), (12.8, .72), (14.6, .78), (16.4, 1.0), (18.3, .82), (20.4, 1.0), (22.4, .78), (23.6, .72), (25.6, .6)]),
        dict(x0=30400.0, x1=46000.0, szczyt=3150.0, zejscie=2100.0, podnoze=2700.0, stopa=[(30.4, 6500), (33.5, 6150), (37.5, 5900), (41.5, 6200), (46, 6300)],
             profil=[(30.4, .55), (33, .72), (35, .9), (36.9, 1.12), (38.6, 1.05), (40.3, .72), (42, .95), (44.2, .74), (46, .6)])]
    k.kociol(20300, promien=850, prog=600); k.kociol(39500, promien=900, prog=600)
    jez = lambda x, g, dl, szer, poziom, kat, linia=1.0, **q: (k.jezioro(x, g, dl=dl, szer=szer, poziom=poziom, kat=kat, linia=linia), o['jeziora'][-1].update(q))
    # Kolejność jezior to bieg wody: oba cieki zaczynają się przy szwie, na przełęczy, i spływają do jeziora z odnogą.
    jez(11750, 5700, 2900, 980, 46, 3); jez(15300, 4950, 3500, 1150, 36, 2); jez(20350, 4930, 4500, 1500, 30, 3, bulwar=1); jez(27550, 5230, 3000, 1500, 22, -6, bulwar=1)
    jez(45500, 5880, 900, 420, 46, -4, .6); jez(41600, 5620, 3500, 1080, 28, 3); jez(33900, 4880, 4900, 1450, 14, -2); jez(32250, 2560, 4200, 1000, 14, 90, .5, odnoga=1)
    ciek(k, [(12300, 5700), (13500, 5200), (14300, 4950), (15300, 4950), (17400, 5450), (20300, 4950), (23400, 5500), (25700, 4950), (27550, 5250), (29900, 5150), (31600, 4950), (33000, 4900)], {3: 36, 5: 30, 8: 22, 11: 14}, (64, 150), 46)
    ciek(k, [(45500, 5880), (44400, 5550), (43000, 5700), (41600, 5620), (39600, 5400), (37900, 5250), (36300, 4800), (34700, 4880)], {3: 28, 7: 14}, (64, 130), 46)
    for x, g, dl, sz in ((40210, 980, 620, 1150), (46260, 1050, 1150, 1300), (14180, 1000, 880, 1250), (19700, 950, 600, 1100), (26350, 1080, 1400, 1450)): k.park(x, g, dl=dl, szer=sz)
    return k


def rzezba_b():
    """Odmiana B: ten sam szkielet i te same końce przy szwie, inna sylwetka pasm, inne jeziora. Odnoga wody wchodzi w klin przy x = 26 km."""
    k = rzezba(34, 'dolina-b'); o = k.o; o['jeziora'], o['rzeki'], o['kotly'], o['pola'] = [], [], [], []; k.parki = []
    a, b = o['gory']
    a.update(profil=[(11, .7), (12.8, .74), (14.4, 1.0), (16.2, 1.12), (18.2, .95), (20.2, .72), (22.0, .92), (23.6, .72), (25.6, .55)], stopa=[(11, 6200), (15.5, 6000), (18.5, 6250), (21, 6450), (25.6, 6500)])
    b.update(profil=[(30.4, .5), (33, .8), (34.8, 1.02), (36.6, .8), (38.4, .74), (40.4, .98), (42.4, 1.05), (44.2, .76), (46, .6)], stopa=[(30.4, 6500), (33.5, 6050), (37.5, 6400), (41.5, 6000), (46, 6300)])
    k.kociol(21300, promien=950, prog=600); k.kociol(37200, promien=1100, prog=640)
    jez = lambda x, g, dl, szer, poziom, kat, linia=1.0, **q: (k.jezioro(x, g, dl=dl, szer=szer, poziom=poziom, kat=kat, linia=linia), o['jeziora'][-1].update(q))
    jez(11750, 5700, 2900, 980, 46, 3); jez(17000, 4900, 5200, 1350, 34, 2, bulwar=1); jez(22300, 5350, 2400, 950, 27, -4); jez(45500, 5880, 900, 420, 46, -4, .6); jez(42700, 5750, 2400, 760, 32, 3); jez(35300, 4800, 4300, 1300, 24, 2, bulwar=1); jez(27300, 5150, 3800, 1500, 14, 3); jez(26350, 2700, 4000, 860, 14, 90, .5, odnoga=1)
    ciek(k, [(12300, 5700), (13300, 5250), (14700, 4900), (17000, 4900), (19800, 5300), (22300, 5350), (24600, 5500), (26800, 5150)], {3: 34, 5: 27, 7: 14}, (64, 150), 46)
    ciek(k, [(45500, 5880), (44400, 5600), (42700, 5750), (40300, 5400), (38200, 5250), (35300, 4800), (32300, 5150), (30200, 4900), (27900, 5150)], {2: 32, 5: 24, 8: 14}, (64, 140), 46)
    for x, g, dl, sz in ((40210, 980, 620, 1150), (46260, 1050, 1150, 1300), (14180, 1000, 880, 1250), (19700, 950, 600, 1100), (32250, 1150, 1500, 1500)): k.park(x, g, dl=dl, szer=sz)
    return k
