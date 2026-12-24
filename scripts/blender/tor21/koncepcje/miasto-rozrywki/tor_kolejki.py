# MIASTO ROZRYWKI · silnik toru kolejki górskiej, czysty numpy. Z punktów prowadzących powstaje zamknięta krzywa gładka w czasie jazdy, z energii prędkość,
# z krzywizny przeciążenia, z przeciążeń przechylenie. Służy wielkiej kolejce (kolejka.py) i kolejkom parku (park.py).
# Osie: x wzdłuż lotu, g od kanału w głąb, h nad tarasem [m]. Krzywa = tor głowy pasażera („oś serca”), belka leży niżej.
import math
import numpy as np

G = 9.81


def gladko(a, b, x): q = np.clip((np.asarray(x, float) - a) / (b - a), 0, 1); return q * q * q * (q * (q * 6 - 15) + 10)


def pasmowe(A, B, b=6, zaklad=96):
    """Rozwiązanie okresowego układu pasmowego (pół pasma ≤ b): rozwinięty z zakładem na obu końcach, blokami b × b. Dużo szybsze niż pełny rozkład."""
    N = len(A); m = (N + 2 * zaklad + b - 1) // b; k = (np.arange(m * b) - zaklad) % N; K = k.reshape(m, b); E, F, X = [None] * m, [None] * m, [None] * m; B = B.reshape(N, -1)
    for i in range(m):
        D, R = A[np.ix_(K[i], K[i])].copy(), B[K[i]].copy()
        if i: L = A[np.ix_(K[i], K[i - 1])]; D -= L @ E[i - 1]; R -= L @ F[i - 1]
        I = np.linalg.inv(D); E[i] = I @ A[np.ix_(K[i], K[(i + 1) % m])] if i < m - 1 else None; F[i] = I @ R
    X[-1] = F[-1]
    for i in range(m - 2, -1, -1): X[i] = F[i] - E[i] @ X[i + 1]
    W = np.empty_like(B); X = np.concatenate(X)[zaklad:zaklad + N]; W[:] = X; return W


def splajn(t, P, T):
    """Okresowy splajn sześcienny przez P (n × 3) w chwilach t (rosnące, okres T) → funkcja (t, pochodna 0 … 2)."""
    n = len(t); d = np.diff(np.append(t, t[0] + T)); A = np.zeros((n, n)); i = np.arange(n); A[i, i] = 2 * (np.roll(d, 1) + d); A[i, (i - 1) % n] = np.roll(d, 1); A[i, (i + 1) % n] = d
    q = (np.roll(P, -1, 0) - P) / d[:, None]; M = pasmowe(A, 6 * (q - np.roll(q, 1, 0)), 4); P1, M1 = np.roll(P, -1, 0), np.roll(M, -1, 0)
    def f(u, k=0):
        u = np.mod(np.asarray(u, float) - t[0], T) + t[0]; j = np.clip(np.searchsorted(t, u, 'right') - 1, 0, n - 1); a = (u - t[j])[:, None]; e = d[j][:, None]; b = e - a
        if k == 0: return (M[j] * b ** 3 + M1[j] * a ** 3) / (6 * e) + (P[j] / e - M[j] * e / 6) * b + (P1[j] / e - M1[j] * e / 6) * a
        if k == 1: return (-M[j] * b ** 2 + M1[j] * a ** 2) / (2 * e) - (P[j] / e - M[j] * e / 6) + (P1[j] / e - M1[j] * e / 6)
        return (M[j] * b + M1[j] * a) / e
    return f


def luk_g(v2, h, th0, th1, f, ds=5.0, kl=1.0):
    """Łuk pionowy o stałym odczuwanym przeciążeniu f [g] od pochylenia th0 do th1 [rad] → (wzdłuż, wysokość), energia bez strat; v2 — kwadrat prędkości na wysokości h."""
    x, z, t = [0.0], [h], th0
    while t < th1 and len(x) < 3000: w = v2 - 2 * G * (z[-1] - h); t += max(1e-4, f - math.cos(t)) * G / w * ds; x.append(x[-1] + math.cos(t) * ds); z.append(z[-1] + math.sin(t) * ds)
    return np.array(x), np.array(z)


def _dobierz(fun, cel, a, b):
    """Bisekcja: fun malejąca w argumencie (większe przeciążenie = niższy łuk)."""
    for _ in range(40): m = (a + b) / 2; a, b = (m, b) if fun(m) > cel else (a, m)
    return (a + b) / 2


def petla_z_morza(v, th0, h0, szczyt, h1):
    """Pętla, w którą tor wchodzi już pochylony (th0 [rad] na wysokości h0): przeciążenie wspinania dobrane do wysokości szczytu, zejścia do wysokości h1 → (wzdłuż, h, f_góra, f_dół)."""
    f0 = _dobierz(lambda f: luk_g(v * v, h0, th0, math.pi, f)[1][-1], szczyt, 1.2, 12); x, z = luk_g(v * v, h0, th0, math.pi, f0); w = v * v - 2 * G * (z[-1] - h0); f1 = _dobierz(lambda f: z[-1] - luk_g(w, z[-1], math.pi, 2 * math.pi, f)[1][-1], z[-1] - h1, 1.2, 12); q, r = luk_g(w, z[-1], math.pi, 2 * math.pi, f1); return np.append(x, x[-1] + q[1:]), np.append(z, r[1:]), f0, f1


class Tor:
    """punkty: [(x, g, h, luz σ [m], znacznik)], strefy: [(od, do, prędkość docelowa, największe przyspieszenie [m/s²])] między znacznikami."""

    def __init__(self, punkty, strefy, dl_skladu=260.0, opor=1.0e-5, tarcie=.05, zryw=4.0, dt=.5, obrot=(), petle=(), n_iter=40, v_pocz=20.0, ds=5.0, swobodne=(), v_geo=55.0, wygladz=16.0):
        self.W = np.array([p[:3] for p in punkty], float); self.sig = np.array([p[3] for p in punkty], float); self.zn = {p[4]: i for i, p in enumerate(punkty) if len(p) > 4 and p[4]}; self.strefy, self.dl, self.k, self.tarcie, self.v0 = strefy, dl_skladu, opor, tarcie, v_pocz; self.ds0 = ds
        W = self.W; d = np.linalg.norm(np.roll(W, -1, 0) - W, axis=1); s = np.concatenate([[0], d.cumsum()]); self.L = s[-1]; self.sw = s[:-1]; P = np.concatenate([W, W[:1]]); self.wygl = wygladz; self.ds0 = max(ds, 12.0 * min(1, v_geo / 55)); q = np.linspace(0, self.L, int(self.L / self.ds0) + 1)[:-1]; C = np.stack([np.interp(q, s, P[:, i]) for i in range(3)], 1); self._krzywa(C)
        for it in range(n_iter):
            if it == n_iter - 3: self.ds0 = ds
            v = self._srednia(np.maximum(self._predkosc(), v_geo), max(3, int(min(260, 4.7 * v_geo) / self.krok)) | 1); t = np.concatenate([[0], (self.krok / v).cumsum()]); T = t[-1]; N = min(int(T / dt), 1700); D = T / N; tw = np.interp(self.sw, np.append(self.s, self.L), t); A = np.zeros((N, N)); B = np.zeros((N, 3)); w3 = np.full(N, D / D ** 6 / zryw ** 2); i = np.arange(N); ko = np.array([-1., 3., -3., 1.])
            for a in range(4):
                for b in range(4): np.add.at(A, ((i + a) % N, (i + b) % N), w3 * ko[a] * ko[b])
            u = tw / D; j = np.floor(u).astype(int); f = u - j; wa = np.stack([-f * (1 - f) ** 2 / 2, (2 - 5 * f ** 2 + 3 * f ** 3) / 2, f * (1 + 4 * f - 3 * f ** 2) / 2, -f ** 2 * (1 - f) / 2], 1); w = 1 / self.sig ** 2
            for a in range(4):
                np.add.at(B, (j + a - 1) % N, (w * wa[:, a])[:, None] * W)
                for b in range(4): np.add.at(A, ((j + a - 1) % N, (j + b - 1) % N), w * wa[:, a] * wa[:, b])
            # Człon prędkości: krzywa ma być przebyta z prędkością z energii; bez niego ciasne miejsca wydłużają się bez końca.
            sr = np.interp((i + .5) * D, t, np.append(self.s, self.L)); V_ = self._w_punkcie(sr + 4) - self._w_punkcie(sr - 4); V_ *= (np.interp((i + .5) * D, t, np.append(v, v[0])) / np.linalg.norm(V_, axis=1))[:, None]; ww = D / (.30 * v.mean()) ** 2 / D ** 2; j1 = (i + 1) % N; A[i, i] += ww; A[j1, j1] += ww; A[i, j1] -= ww; A[j1, i] -= ww; np.add.at(B, j1, ww * D * V_); np.add.at(B, i, -ww * D * V_)
            Q = pasmowe(A, B); sp = splajn(i * D, Q, T); q = np.arange(0, T, self.ds0 / v.mean() * .8); self._krzywa(sp(q), np.interp(tw, q, np.arange(len(q))))
        self.odchyl = np.linalg.norm(self._w_punkcie(self.sw) - W, axis=1); self._przeciazenia(obrot, petle, swobodne)

    def _krzywa(self, C, gdzie=None):
        """Punkty co równy odcinek i nowe położenia punktów prowadzących na krzywej (po kolei, bez przeskoków)."""
        d = np.linalg.norm(np.roll(C, -1, 0) - C, axis=1); s = np.concatenate([[0], d.cumsum()]); L = s[-1]; self.L0 = getattr(self, 'L0', L)
        if L > 1.7 * self.L0: raise ValueError(f'tor ucieka: {L:.0f} m zamiast {self.L0:.0f}; łuk za ciasny dla prędkości')
        n = int(L / self.ds0); self.krok = L / n; self.s = np.arange(n) * self.krok; P = np.concatenate([C, C[:1]]); self.P = np.stack([np.interp(self.s, s, P[:, i]) for i in range(3)], 1); st = self.sw * L / self.L if gdzie is None else np.interp(gdzie, np.arange(len(s)), s); self.L = L; ok = 150.0; nowe = []
        for q, w in zip(st, self.W): j = np.arange(int((q - ok) / self.krok), int((q + ok) / self.krok)); r = ((self.P[j % n] - w) ** 2).sum(1) + ((j * self.krok - q) * .35) ** 2; nowe.append(j[np.argmin(r)] * self.krok)
        k = round(nowe[0] / self.krok) - 4; self.P = np.roll(self.P, -k, 0); ck = .4 * np.concatenate([[0], np.linalg.norm(np.diff(self.W, axis=0), axis=1).cumsum()]); self.sw = np.maximum.accumulate(np.array(nowe) - k * self.krok - ck) + ck      # szew tuż przed pierwszym punktem, żeby nie dryfował

    def _w_punkcie(self, s): i = np.asarray(s, float) / self.krok; j = np.floor(i).astype(int); f = (i - j)[:, None]; n = len(self.P); return self.P[j % n] * (1 - f) + self.P[(j + 1) % n] * f

    def _predkosc(self):
        n, h = len(self.P), self.P[:, 2]; m = max(1, int(self.dl / self.krok)) | 1; hh = np.concatenate([h[-m:], h, h[:m]]); hs = np.convolve(hh, np.ones(m) / m, 'same')[m:m + n]; dh = np.roll(hs, -1) - hs; cel = np.zeros(n); am = np.zeros(n)      # środek masy całego składu
        for a, b, v, q in self.strefy:
            ia, ib = (int(self.sw[self.zn[z]] / self.krok) for z in (a, b)); j = np.arange(ia, ib if ib > ia else ib + n) % n; cel[j], am[j] = v, q
        v = np.empty(n); e = self.v0 ** 2; self.naped = np.zeros(n); D = self.krok; dhl, cl, al = dh.tolist(), cel.tolist(), am.tolist(); moc = [0.0] * n; vl = [0.0] * n; k, c = self.k, self.tarcie
        self.stop = 0
        for obieg in range(2):
            for i in range(n):
                vl[i] = math.sqrt(e); f = e - 2 * G * dhl[i] - 2 * D * (k * e + c)
                if al[i]: q = min(max(cl[i] ** 2, e - 2 * al[i] * D), e + 2 * al[i] * D); moc[i] = (q - f) / (2 * D); f = q
                e = max(f, 81.0); self.stop += f < 81.0
        self.naped = np.array(moc); v = np.array(vl); self.v = v; return v

    def _przeciazenia(self, obrot, petle, swobodne):
        n = len(self.P); v = self._predkosc(); t = np.concatenate([[0], (self.krok / v).cumsum()]); self.czas, self.t = t[-1], t[:-1]; F = np.fft.rfftfreq(n, self.krok); X = np.fft.rfft(self.P, axis=0); fil = np.exp(-(F * 2 * math.pi * self.wygl) ** 2 / 2)[:, None]; X = X * fil; self.P = np.fft.irfft(X, n, axis=0); T = np.fft.irfft(X * (2j * math.pi * F)[:, None], n, axis=0); K = np.fft.irfft(X * ((2j * math.pi * F) ** 2)[:, None], n, axis=0); T /= np.linalg.norm(T, axis=1, keepdims=True); K -= (K * T).sum(1, keepdims=True) * T; self.T, self.K = T, K
        a = K * v[:, None] ** 2 / G; z = np.array([0, 0, 1.]) - T[:, 2:] * T; f = a + z; self.f = f; zl = np.linalg.norm(z, axis=1); ust = np.zeros(n, bool)          # f: odczuwane [g], prostopadle do toru
        for x, y in petle: i0, i1 = (int(self.sw[self.zn[q]] / self.krok) for q in (x, y)); ust[np.arange(i0, i1 if i1 > i0 else i1 + n) % n] = True
        az = (a * z).sum(1) / np.maximum(zl, .05) ** 2; ah = np.linalg.norm(a - (az * np.maximum(zl, .05) ** 2 / np.maximum(zl, .05) ** 2)[:, None] * z, axis=1); c = np.where(ust, 1.0, 1 + (np.clip(.85 - az, 1.0, 4.0) - 1) * (1 - gladko(.45, 1.25, ah))); m = max(3, int(7.5 * self.wygl / self.krok)) | 1; c = self._srednia(c, m); q = int(self.dl * .46 / self.krok); fc = K * ((v ** 2 + np.roll(v, q) ** 2 + np.roll(v, -q) ** 2) / 3 / G)[:, None] + c[:, None] * z      # przechył dobrany pod cały skład, nie tylko pod środkowy wagon
        # Rama najmniejszego skrętu, potem kąt przechyłu wygładzony w czasie.
        U = np.empty((n, 3)); u = z[0] / zl[0]
        for i in range(n): u = u - (u @ T[i]) * T[i]; u = u / math.sqrt(u @ u); U[i] = u
        V = np.cross(T, U); ro = np.arctan2((fc * V).sum(1), (fc * U).sum(1)); sila = np.linalg.norm(fc, axis=1); dobre = sila > .35; ro = np.interp(np.arange(n), np.nonzero(dobre)[0], np.unwrap(ro[dobre])); koniec = math.atan2(U[0] @ np.cross(T[-1], U[-1]), U[0] @ U[-1]); N = 1600 if n > 4000 else 800; q = np.linspace(0, self.czas, N, endpoint=False); D = self.czas / N; r = np.interp(q, self.t, ro); w = np.interp(q, self.t, np.clip(sila, .15, 2.5)); 
        # domknięcie: po okrążeniu rama najmniejszego skrętu wraca obrócona o `koniec`, kąt przechyłu musi to zdjąć
        sk = ro[-1] - ro[0]; cel = koniec + 2 * math.pi * round((sk - koniec) / (2 * math.pi)); lin = q / self.czas * cel; r = r - lin; A = np.zeros((N, N)); i = np.arange(N); ko = np.array([1., -2., 1.]); mu = (1.1 ** 4) / D ** 4 * .12 * min(1, (self.wygl / 16)) ** 2
        for x in range(3):
            for y in range(3): np.add.at(A, ((i + x) % N, (i + y) % N), mu * ko[x] * ko[y])
        A[i, i] += w; r = pasmowe(A, w * r)[:, 0] + lin; ro = np.interp(self.t, np.append(q, self.czas), np.append(r, r[0] + cel))
        for x, y, ile in obrot: s0, s1 = self.sw[self.zn[x]], self.sw[self.zn[y]]; ro = ro + ile * 2 * math.pi * gladko(s0, s1, self.s)
        self.U = U * np.cos(ro)[:, None] + V * np.sin(ro)[:, None]; self.R = np.cross(self.T, self.U); self.pion, self.bok = (f * self.U).sum(1), (f * self.R).sum(1); self.wzdluz = np.gradient(v, self.krok) * v / G + T[:, 2]; self.obr = np.gradient(np.degrees(np.unwrap(ro)), self.krok) * v
        self.pochyl, self.kurs = np.degrees(np.arcsin(np.clip(T[:, 2], -1, 1))), np.degrees(np.arctan2(T[:, 1], T[:, 0])); poz = np.stack([-T[:, 1], T[:, 0], 0 * v], 1); self.przechyl = np.degrees(np.arctan2(-(self.U * poz).sum(1), self.U[:, 2]))

    @staticmethod
    def _srednia(a, m): h = m // 2; return np.convolve(np.concatenate([a[-h:], a, a[:h]]), np.ones(m) / m, 'valid')
    def i(self, znak): return int(self.sw[self.zn[znak]] / self.krok) % len(self.P)
    def zakres(self, a, b): i, j = self.i(a), self.i(b); return np.arange(i, j if j > i else j + len(self.P)) % len(self.P)

    def raport(self, co=()):
        print(f'długość {self.L / 1000:.2f} km, przejazd {self.czas:.0f} s, v {self.v.min():.0f}…{self.v.max():.0f} (śr. {self.L / self.czas:.0f}) m/s, h {self.P[:, 2].min():.0f}…{self.P[:, 2].max():.0f}, pion {self.pion.min():.2f}…{self.pion.max():.2f} g, bok {np.abs(self.bok).max():.2f} g, obrót {np.abs(self.obr).max():.0f} °/s, wzdłuż {self.wzdluz.min():.2f}…{self.wzdluz.max():.2f} g, R min {1 / np.linalg.norm(self.K, axis=1).max():.0f} m')
        for a, i in self.zn.items():
            j = self.i(a); print(f'  {a:14} s {self.sw[i] / 1000:6.2f} km  t {self.t[j]:5.0f} s  x {self.P[j, 0]:7.0f} g {self.P[j, 1]:6.0f} h {self.P[j, 2]:6.0f}  odch {self.odchyl[i]:4.0f}  v {self.v[j]:4.0f}  kurs {self.kurs[j]:5.0f}  poch {self.pochyl[j]:4.0f}  przech {self.przechyl[j]:5.0f}  f {self.pion[j]:5.2f}  bok {self.bok[j]:5.2f}')
        for nazwa, m in (('pion > 5', self.pion > 5), ('pion < -1.2', self.pion < -1.2), ('bok > 1.5', np.abs(self.bok) > 1.5)):
            k = np.nonzero(m)[0]
            if len(k): c = np.split(k, np.nonzero(np.diff(k) > 40)[0] + 1); print('  ZA DUŻO', nazwa, [f's {self.s[q[0]] / 1000:.2f}–{self.s[q[-1]] / 1000:.2f} x {self.P[q[0], 0]:.0f} g {self.P[q[0], 1]:.0f} h {self.P[q[0], 2]:.0f} pion {self.pion[q].min():.1f}…{self.pion[q].max():.1f} bok {np.abs(self.bok[q]).max():.1f}' for q in c])
