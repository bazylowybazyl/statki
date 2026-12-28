# BRYŁY MIASTA WOJSKOWEGO: tarasy kwartałów, wielkie wieże, hale, sekcje okrętów, składy, koszary. Wymiary w metrach, siatka wychodzi w kilometrach.
# Wieże powtarzają sylwetki biur przyjętych przez użytkownika (soczewka, wiązka, korona, pętla, brama), z prawdziwymi piętrami: warstwa 14 m to cztery piętra.
import numpy as np
import warsztat_m                                                  # noqa: F401
from bryly import Bufor, krzywa, norm

(BIEL, SZKLO, FASADA, TECHNIKA, ZLOTO, TURKUS, CIEPLA, GRANAT, GRAFIT, STAL, MINIA, ZOLTY, OGROD, POSADZKA, CEGLA, KREDA, MIOD, PETROL, CZERWONA, ROBOCZA, BRAMA, BIEL_C, BLACHA, BETON, SKORUPA, WODA, KAMIEN, KOPULA, SLAD, JEZDNIA, JEZDNIA_B, SCIANA_T, SCIANA_C, SZKLO_T, WITRYNA, ZLOTO_C, FAS_BIURA, FAS_DOMY, FAS_SKLEPY, ZIELONA, SCIANA_P) = range(41)
PI = np.pi


def tworzywa():
    import tworzywa_m as T
    return [T.biel(), T.szklo_pieter(), T.fasada_wiezy(), T.fasada('technika', True), T.swiecace('złota linia', (1.0, .68, .30), 1.7), T.swiecace('turkus', (.10, .74, .86), 1.7), T.swiecace('ciepła listwa', (1.0, .76, .48), .9), T.lakier('granat', (.050, .082, .150), .42, .2, (24, 12)), T.lakier('grafit', (.060, .066, .080), .5, .2, (18, 9)), T.lakier('stal', (.22, .235, .255), .42, .5, (20, 8)),
            T.lakier('minia', (.33, .125, .062), .6, .1, (16, 8), .4), T.lakier('żółty', (.72, .40, .06), .45, .1, (14, 7)), T.lakier('ogród', (.035, .070, .022), .95, 0, (9, 5), .8, .16), T.lakier('posadzka', (.27, .275, .285), .7, 0, (60, 30), .30, .20), T.lakier('kontener cegła', (.36, .115, .060), .5, .1, (54, 28)), T.lakier('kontener kreda', (.62, .60, .54), .5, .1, (54, 28)), T.lakier('kontener miód', (.60, .34, .075), .5, .1, (54, 28)), T.lakier('kontener petrol', (.040, .17, .19), .5, .1, (54, 28)),
            T.swiecace('czerwona', (1.0, .05, .02), 3.5), T.swiecace('robocza', (.84, .93, 1.0), 4.0), T.swiecace('wnętrze bramy', (1.0, .84, .62), .34), T.biel('biel w cieniu', (.44, .42, .385)), T.lakier('blacha dachu', (.33, .335, .345), .5, .2, (36, 9), .3, .02), T.lakier('beton', (.36, .355, .34), .85, 0, (30, 15), .3, .04), T.skorupa(), T.woda(), T.kamien(), T.kopula(), T.swiecace('ślad napędu', (.72, .86, 1.0), 2.6), T.jezdnia(), T.jezdnia('jezdnia towarowa', T.ZIMNE, .8), T.lakier('okładzina', T.OKLADZINA, .45, 0, (32, 22), .10, .075), T.lakier('okładzina w cieniu', T.OKLADZINA2, .55, 0, (16, 11), .12, .05), T.szklo_t(), T.witryna(), T.lakier('złoto', (.80, .56, .25), .35, .7, (20, 20), .1, .35), T.fasada('fasada biur', False, (.48, .86), .5), T.fasada('fasada mieszkań', False, (.42, .46), .25), T.fasada('fasada sklepów', False, (.55, .66), 1.0), T.swiecace('zielona', (.05, 1.0, .35), 2.4), T.okladzina_paneli()]


def lp(p):
    """Obrys zamknięty (N × 2) → punkty, normalne na zewnątrz z poprawką naroża, droga po obrysie [m]."""
    p = np.asarray(p, float); e = np.roll(p, -1, 0) - p; l = np.maximum(np.linalg.norm(e, axis=1), 1e-6); n = np.stack([e[:, 1], -e[:, 0]], -1) / l[:, None]; a = np.roll(n, 1, 0); m = a + n; m /= np.maximum(np.linalg.norm(m, axis=1, keepdims=True), 1e-6); m /= np.maximum((m * n).sum(1, keepdims=True), .45); u = np.r_[0, np.cumsum(l)]
    z = lambda q: np.vstack([q, q[:1]]); return z(p), z(m), u


def pas(B, L, prof, mats, v0=0.0, uoff=0.0, odwroc=False):
    """Profil [(wysunięcie, wysokość)…] prowadzony po obrysie L = lp(p). UV: droga i wysokość od `v0`."""
    p, n, u = L; pr = np.asarray(prof, float); P = np.concatenate([p[:, None] + n[:, None] * pr[None, :, :1], np.broadcast_to(pr[None, :, 1:], (len(p), len(pr), 1))], -1); uv = np.stack(np.broadcast_arrays((u + uoff)[:, None], pr[None, :, 1] - v0), -1); B.siec(P * .001, mats, uv * .001, odwroc)


def pokrywa(B, p, h, mat):
    """Dach z obrysu (także lekko wklęsłego)."""
    from mathutils import Vector
    from mathutils.geometry import tessellate_polygon
    p = np.asarray(p, float); T = np.array(tessellate_polygon([[Vector((*q, 0)) for q in p]]), int).reshape(-1, 3); P = np.column_stack([p, np.full(len(p), h)]); a = p[T]; zle = (a[:, 1, 0] - a[:, 0, 0]) * (a[:, 2, 1] - a[:, 0, 1]) - (a[:, 1, 1] - a[:, 0, 1]) * (a[:, 2, 0] - a[:, 0, 0]) < 0; T[zle] = T[zle][:, ::-1]
    B.P.append(P * .001); B.UV.append(p * .001); B.F.append(np.column_stack([T, T[:, 2]]) + B.n); B.M.append(np.full(len(T), mat)); B.n += len(P)


def warstwy(B, L, h0, h1, v0=0.0, uoff=0.0, wysun=3.0, biel=BIEL, szklo=SZKLO, linia=5, ogrod=None, los=None):
    """Bliska ściana: co 14 m biały okap nad cofniętą szybą, pod co `linia`-tym okapem ciepła listwa. Ogrody w donicach na okapach."""
    n = max(1, round((h1 - h0) / 14)); d = (h1 - h0) / n
    for i in range(n):
        a = h0 + i * d; o = a + d - 3.4; swiatlo = linia and (i + 1) % linia == 0
        pas(B, L, [(-4.5, a), (-4.5, o)], szklo, v0, uoff); pas(B, L, [(-4.5, o), (wysun - 1.2, o), (wysun, o + .8), (wysun, a + d - .9), (wysun - .5, a + d), (-4.5, a + d)], [biel if not swiatlo else CIEPLA, biel, biel, biel, biel], v0, uoff)
        if ogrod and los is not None: ogrody(B, L, a + d, wysun - 3.2, los, ogrod)


def ogrody(B, L, h, od, los, gesto, szer=2.6, wys=2.2):
    """Żywopłot i krzewy na krawędzi okapu, w odcinkach 30–120 m."""
    p, n, u = L; t = los.uniform(0, 60)
    while t < u[-1] - 20:
        dl = los.uniform(24, 110)
        if los.random() < gesto:
            s = np.linspace(t, min(u[-1], t + dl), max(2, int(dl / 14) + 1)); q = np.stack([np.interp(s, u, p[:, k]) for k in (0, 1)], -1); m = np.stack([np.interp(s, u, n[:, k]) for k in (0, 1)], -1); w = wys * (1 + .5 * np.sin(s * .9) * np.sin(s * .37)); f = lambda o, hh: np.column_stack([q + m * o, np.full(len(s), h) + hh]); B.siec(np.stack([f(od, 0 * w), f(od + .2, w), f(od - szer, w * .9), f(od - szer, 0 * w)], 1) * .001, OGROD)
        t += dl + los.uniform(4, 40)


def prostokat(a, b, r, n=6):
    """Zaokrąglony prostokąt o półbokach a, b, obieg przeciwny do zegara."""
    r = min(r, a * .98, b * .98); t = np.linspace(0, PI / 2, n + 1); return np.vstack([np.column_stack([sx * (a - r) + r * np.cos(t + k), sy * (b - r) + r * np.sin(t + k)]) for k, sx, sy in ((0, 1, 1), (PI / 2, -1, 1), (PI, -1, -1), (3 * PI / 2, 1, -1))])


def soczewka_obrys(a, b, n=30):
    """Dwa łuki spotykające się w ostrych końcach na osi x."""
    t = np.linspace(-1, 1, n); y = b * (1 - np.abs(t) ** 2.2); g = np.column_stack([a * t, -y]); d = np.column_stack([a * t[::-1], y[::-1]]); return np.vstack([g[:-1], d[:-1]])


def _obroc(p, k, x=0.0, y=0.0): c, s = np.cos(k), np.sin(k); return np.column_stack([p[:, 0] * c - p[:, 1] * s + x, p[:, 0] * s + p[:, 1] * c + y])


class Wieza:
    """Budowa wieży z obrysów na wysokości: `obrysy(h)` → lista obrysów. Bliska ma okapy z siatki, daleka te same warstwy rysuje tworzywo."""
    def __init__(self, B, blisko, los): self.B, self.blisko, self.los = B, blisko, los
    def trzon(self, f, h0, h1, linia=5, ogrod=.10, dach=True, skok=None, skorupa=None):
        """`skorupa` (od, do): część obrysu (0…1), którą zamiast okien kryje gładka porcelana ze złotą krawędzią."""
        B = self.B; n = max(1, round((h1 - h0) / 14)); d = (h1 - h0) / n; off = self.los.uniform(0, 5000)
        if skorupa: self._skorupa(f, h0, h1, skorupa, off)
        if self.blisko:
            self._pilastry(f, h0, h1)
            for i in range(n):
                a = h0 + i * d; L = lp(f(a + d / 2)); warstwy(B, L, a, a + d, 0, off, 3.0, BIEL, SZKLO, 1 if (i + 1) % (linia * 2) == 0 else 0, ogrod if (i + 1) % linia == 0 else ogrod * .25, self.los)
                if i == n - 1 and dach: pokrywa(B, f(a + d / 2), a + d - .2, BETON)
            return
        m = max(1, round((h1 - h0) / (skok or 70)))
        for i in range(m):
            a, b = h0 + (h1 - h0) * i / m, h0 + (h1 - h0) * (i + 1) / m; p, q = lp(f(a)), lp(f(b))
            if len(p[0]) != len(q[0]): q = p
            P = np.stack([np.column_stack([p[0], np.full(len(p[0]), a)]), np.column_stack([q[0], np.full(len(q[0]), b)])], 1); uv = np.stack([np.stack([p[2] + off, np.full(len(p[0]), a)], -1), np.stack([p[2] + off, np.full(len(p[0]), b)], -1)], 1); B.siec(P * .001, FASADA, uv * .001)
        if dach: pokrywa(B, f(h1), h1, BETON)
    def _pilastry(self, f, h0, h1, co=63.0):
        """Pionowe białe żebra co ok. 63 m: porządkują pasy okien i mówią, jak wysoki jest budynek."""
        H = np.linspace(h0, h1, max(2, round((h1 - h0) / 140) + 1)); L = [lp(f(h)) for h in H]; n = max(3, round(L[0][2][-1] / co))
        for i in range(n):
            t = i / n; q = [np.array([np.interp(t * u[-1], u, p[:, k]) for k in (0, 1)] + [np.interp(t * u[-1], u, m[:, k]) for k in (0, 1)]) for p, m, u in L]; q = np.array(q); s = np.column_stack([-q[:, 3], q[:, 2]]); P = lambda o, b: np.column_stack([q[:, :2] + q[:, 2:] * o + s * b, H]); self.B.siec(np.stack([P(2, 1.6), P(6.5, 1.6), P(6.5, -1.6), P(2, -1.6)], 1)[::-1] * .001, BIEL)
    def _skorupa(self, f, h0, h1, zakres, off):
        n = max(2, round((h1 - h0) / 70)); H = np.linspace(h0, h1, n + 1); kol = []
        for h in H: p, m, u = lp(f(h)); N = len(p) - 1; i = np.arange(int(round(zakres[0] * N)), int(round(zakres[1] * N)) + 1) % N; kol.append((np.column_stack([p[i] + m[i] * 9, np.full(len(i), h)]), np.column_stack([p[i] + m[i] * 1, np.full(len(i), h)]), np.r_[0, np.cumsum(np.hypot(*np.diff(p[i], axis=0).T))]))
        P = np.stack([q[0] for q in kol], 1); U = np.stack([np.column_stack([q[2] + off, np.full(len(q[2]), h)]) for q, h in zip(kol, H)], 1); self.B.siec(P * .001, SKORUPA, U * .001)
        for k in (0, -1): z = np.stack([np.stack([q[1][k] for q in kol]), np.stack([q[0][k] for q in kol])], 1); self.B.siec((z if k == 0 else z[:, ::-1]) * .001, BIEL); self.linia(np.stack([q[0][k] for q in kol]) + (0, 0, 0), 2.4 + (h1 - h0) / 1600)
        z = np.stack([kol[-1][0], kol[-1][1]], 1); self.B.siec(z * .001, BIEL)
    def zebro(self, P, r0, r1, mat=BIEL, m=8): P = krzywa(P, 14) if len(P) > 2 else np.asarray(P, float); self.B.rura(P * .001, np.linspace(r0, r1, len(P)) * .001, mat, m)
    def linia(self, P, r=3.0, mat=ZLOTO): P = np.asarray(P, float); self.B.rura(P * .001, r * (1 if self.blisko else 2.2) * .001, mat, 5)


def cokol_wiezy(w, r, h=126, stopni=3):
    """Podstawa: trzy szerokie stopnie z ogrodami."""
    for i in range(stopni): R = r * (1.62 - .22 * i); f = lambda _, R=R: prostokat(R, R, R * .55, 10); w.trzon(f, i * h / stopni, (i + 1) * h / stopni, 3, .5)


def wieza(rodzaj, h, r, blisko, ziarno=1):
    """Wieża w osiach własnych (0, 0, 0 u podstawy). → Bufor."""
    B = Bufor(); los = np.random.default_rng(ziarno); w = Wieza(B, blisko, los); hc = 126.0; f_ = 2.6 + h / 900
    if rodzaj != 'brama': cokol_wiezy(w, r)
    if rodzaj in ('soczewka',):
        skret = los.uniform(.25, .5); a0, b0 = r * 1.18, r * .50; sk = lambda t: 1 - .30 * t ** 1.8; ciecie = lambda t: a0 * sk(t) * np.clip((1.10 - t) / .30, -1, 1) * 1.0
        def f(hh): t = (hh - hc) / (h - hc); p = soczewka_obrys(a0 * sk(t), b0 * sk(t)); p[:, 0] = np.minimum(p[:, 0], max(ciecie(t), -a0 * .55)); return _obroc(p, skret * t)
        w.trzon(f, hc, h * .97, skorupa=(.52, .98)); T = np.linspace(0, 1.0, 26); lew = [(*_obroc(np.array([[-(a0 * sk(t) + 9), 0]]), skret * t)[0], hc + (h * 1.05 - hc) * t) for t in T]; w.zebro(lew, r * .060, r * .016); w.linia([(x * 1.012, y * 1.012, z) for x, y, z in lew], f_)
        pr = [(*_obroc(np.array([[max(ciecie(t), -a0 * .55) + 9, 0]]), skret * t)[0], hc + (h - hc) * t) for t in T[:25]]; w.zebro(pr, r * .050, r * .016); w.linia([(x * 1.012, y * 1.012, z) for x, y, z in pr], f_ * .8)
    elif rodzaj == 'wiazka':
        n = 6; wys = np.sort(los.uniform(.52, .94, n))[::-1]; wys = wys[[0, 3, 1, 5, 2, 4]]
        for i in range(n + 1):
            k = i * 2 * PI / n + .3; R = r * (.40 if i == n else .36); H = h if i == n else h * wys[i]; x, y = (0, 0) if i == n else (np.cos(k) * r * .74, np.sin(k) * r * .74); kolo = prostokat(R, R, R, 9); f = lambda hh, x=x, y=y, H=H, kolo=kolo: kolo * (1 - .16 * max(0, (hh - H * .82) / (H * .18)) ** 2) + (x, y)
            s0 = i / n * .55 + .08; w.trzon(f, hc, H - 60, skorupa=(s0, s0 + .34)); q = prostokat(R * .74, R * .74, R * .74, 9) + (x, y); w.trzon(lambda _, q=q: q, H - 60, H, 1, .7); w.linia(np.column_stack([kolo * .90 + (x, y), np.full(len(kolo), H - 57)])[np.r_[0:len(kolo), 0]], f_)
        for t in (.30, .52, .70):
            if t * h > h * wys.min() * 1.25 and t > .6: continue
            q = prostokat(r * 1.16, r * 1.16, r * 1.16, 14); L = lp(q); a = hc + t * h * .9; pas(B, L, [(-r * .34, a + 16), (-r * .34, a), (-6, a - 8), (0, a), (0, a + 16), (-3, a + 18)], [BIEL, BIEL, CIEPLA, SZKLO, BIEL], 0); pas(B, L, [(-3, a + 18), (-r * .34, a + 18)], OGROD); w.linia(np.column_stack([q * 1.004, np.full(len(q), a + 18)])[np.r_[0:len(q), 0]], f_)
    elif rodzaj == 'korona':
        wys = (1.0, .84, .70)
        for i in range(3):
            k = i * 2 * PI / 3 + .5; H = h * wys[i]; cx, cy = np.cos(k) * r * .60, np.sin(k) * r * .60; a0, b0 = r * .60, r * .27; sk = lambda t: 1 + .10 * np.sin(PI * min(t * 1.1, 1)) - .34 * t ** 2.4
            def f(hh, H=H, k=k, cx=cx, cy=cy): t = (hh - hc) / (H - hc); p = soczewka_obrys(a0 * sk(t), b0 * sk(t)); p[:, 0] = np.minimum(p[:, 0], a0 * np.clip((1.08 - t) / .22, -.45, 1.0) * sk(t)); return _obroc(p, k + PI / 2, cx * (1 - .16 * t), cy * (1 - .16 * t))
            w.trzon(f, hc, H * .975, skorupa=(.03, .47)); T = np.linspace(0, 1, 24)
            for zn, top in ((-1, 1.045), (1, .97)):
                P = []
                for t in T: s = sk(t) * a0; x = -(s + 10) if zn < 0 else min(s, a0 * np.clip((1.08 - t) / .22, -.45, 1.0) * sk(t)) + 10; P.append((*_obroc(np.array([[x, 0.0]]), k + PI / 2, cx * (1 - .16 * t), cy * (1 - .16 * t))[0], hc + (H * top - hc) * t))
                w.zebro(P, r * .050, r * .014); P = np.array(P); e = norm(np.column_stack([P[:, :2] - (cx, cy), 0 * P[:, 0]])); w.linia(P + e * r * .046, f_ * 1.15)
        for t in (.30, .56):
            q = prostokat(r * 1.02, r * 1.02, r * 1.02, 16); L = lp(q); a = h * t; pas(B, L, [(-r * .30, a + 22), (-r * .30, a + 2), (-10, a - 14), (0, a), (0, a + 22), (-4, a + 26)], [SZKLO, BIEL, CIEPLA, SZKLO, BIEL], 0); pas(B, L, [(-4, a + 26), (-r * .30, a + 26)], OGROD); w.linia(np.column_stack([q * 1.005, np.full(len(q), a + 26)])[np.r_[0:len(q), 0]], f_ * 1.2)
        w.zebro([(0, 0, hc), (0, 0, h * .60)], r * .09, r * .07); w.linia([(0, 0, h * .60), (0, 0, h * .74)], 7, TURKUS)
    elif rodzaj == 'petla':
        a, b = r * 1.05, r * .40; zd = h * .80; ha = h * .16; hb = h * .74; sl = a * .30
        szer = lambda hh: a * np.sqrt(max(.10, 1 - max(0, (hh - zd) / (h * 1.03 - zd)) ** 2))
        cale = lambda hh: prostokat(szer(hh), b, b * .55, 5); w.trzon(cale, hc, ha)
        for zn in (-1, 1): w.trzon(lambda hh, zn=zn: prostokat((szer(hh) - sl) / 2, b, b * .45, 5) + (zn * (szer(hh) + sl) / 2, 0), ha, hb, 5, .10, False)
        w.trzon(cale, hb, h); kr = [(zn * (a + 6) * 1.0, 0, z) for zn, z in ((-1, hc), (-1, zd * .5), (-1, zd))] + [(-(szer(z) + 6), 0, z) for z in np.linspace(zd, h, 9)[1:]]
        for zn in (1, -1): w.linia([(x * zn, y, z) for x, y, z in kr], f_)
        w.linia([(-szer(h), 0, h + 8), (szer(h), 0, h + 8)], f_)
        for y in (-b, b): w.linia(krzywa(np.array([(-sl, y, ha), (-sl, y, hb - sl), (0, y, hb + sl * .1), (sl, y, hb - sl), (sl, y, ha)]), 30), f_ * .7, CIEPLA)
    elif rodzaj == 'taras':
        n = 9; hh = np.linspace(hc, h, n + 1)
        for i in range(n): s = 1.42 * (1 - (i / n) ** 1.25 * .80); q = _obroc(prostokat(r * s, r * s * .72, r * .30, 7), .05 * i, r * .10 * i / n, 0); w.trzon(lambda _, q=q: q, hh[i], hh[i + 1], 3, .85); w.linia(np.column_stack([q * 1.002, np.full(len(q), hh[i + 1] + 1)])[np.r_[0:len(q), 0]], f_ * .6, CIEPLA)
    elif rodzaj == 'brama': _brama(w, h, blisko, los)
    return B


def _brama(w, h, blisko, los):
    """Brama nad aleją: światło 3,2 km na 1,6 km, w nogach i przęśle biura, pod łukiem złota linia dla okrętów."""
    B = w.B; zew, wewn, b = 2060.0, 1600.0, 230.0; h_in, r_in, h_out = h - 520, 620.0, h - 900
    rama_ = lambda y, L, r, m: w.zebro(L, r, r, m, 10)
    x_in = lambda hh: wewn - r_in + r_in * np.sqrt(max(0, 1 - max(0, (hh - (h_in - r_in)) / r_in) ** 2)); x_out = lambda hh: zew - (0 if hh < h_out else (1 - np.sqrt(max(.0, 1 - ((hh - h_out) / (h * 1.012 - h_out)) ** 2))) * 900)
    for zn in (-1, 1):
        f = lambda hh, zn=zn: prostokat((x_out(hh) - x_in(hh)) / 2 * (1 + .30 * np.exp(-hh / 160)), b * (1 + .45 * np.exp(-hh / 160)), 90, 5) + (zn * (x_out(hh) + x_in(hh)) / 2, 0); w.trzon(f, 0, h_in, 5, .16, False)
    w.trzon(lambda hh: prostokat(x_out(hh), b, 90, 5), h_in, h, 5, .16)
    H = np.r_[np.linspace(60, h_in - r_in, 6), h_in - r_in + r_in * np.sin(np.linspace(0, PI / 2, 12))[1:]]
    for y in (-b - 5, b + 5):
        L = [(-(x_in(q) + 0), y, q) for q in H]; L += [(-x, yy, z) for x, yy, z in L[::-1]]; w.linia(L, 9)
        Z = np.linspace(60, h, 26); G = [(-(x_out(q) + 4), y, q) for q in Z]; G += [(-x, yy, z) for x, yy, z in G[::-1]]; w.linia(G, 6); w.B.rura(np.array(G) * (.992, 1, .992) * .001, .030, BIEL, 10); w.B.rura(np.array([(x * 1.012, yy, z + 14) for x, yy, z in L]) * .001, .022, BIEL, 10)
    # spód łuku: jasna wstęga z lampami, żeby światło miało krawędź
    P = np.array([(x_in(q), q) for q in H]); P = np.vstack([P * (-1, 1), (P[::-1])]); B.siec(np.stack([np.column_stack([P[:, 0], np.full(len(P), y), P[:, 1] - 2]) for y in (-b, b)], 1) * .001, BIEL_C)
    for y in (-b * .55, 0, b * .55): w.linia(np.column_stack([P[:, 0] * .997, np.full(len(P), y), P[:, 1] - 8]), 3.5, CIEPLA)


# ── Bryły robocze (układ jak modele tn2: front −Y, środek rzutu w zerze) ──
def _pud(B, x0, x1, y0, y1, z0, z1, mat): B.pudlo((x0 * .001, y0 * .001, z0 * .001), (x1 * .001, y1 * .001, z1 * .001), mat)
def _bel(B, a, b, w, mat, m=4): B.rura(np.array([a, b], float) * .001, w * .5e-3, mat, m)


def hala():
    """Magazyn i hala: długa nawa z białych żeber i granatowych pól, w bokach bramy dla ciężarówek, w czole wielkie wrota."""
    B = Bufor(); a, b, h = 205.0, 92.0, 70.0; t = np.linspace(0, PI, 25); luk = lambda k, o=0.0: np.column_stack([-np.cos(t) * (b * k + o), np.sin(t) ** .72 * (h * k + o)]); n = 9; X = np.linspace(-a, a, n + 1)
    for i in range(n):
        x0, x1 = X[i] + 5, X[i + 1] - 5; q = luk(1.0); m = [GRANAT if i % 3 != 1 else BLACHA] * 24
        if i % 2 == 0: m[11] = m[12] = CIEPLA
        B.siec(np.stack([np.column_stack([np.full(25, x), q]) for x in (x1, x0)]) * .001, m)
    for x in X: q0, q1 = luk(1, -2), luk(1, 6.5); d = 6.0; B.siec(np.stack([np.column_stack([np.full(25, x + s), q]) for s, q in ((d, q0), (d, q1), (-d, q1), (-d, q0))]) * .001, BIEL)
    q = luk(.985)
    for zn in (-1, 1):
        c = np.column_stack([np.full(25, zn * (a - 4)), q]) * .001; B.wielokat(c if zn < 0 else c[::-1], GRAFIT); _pud(B, zn * a - 6, zn * a + 6, -44, 44, 0, 46, BIEL); _pud(B, zn * a - 7.5, zn * a + 7.5, -38, 38, 0, 40, BRAMA)
    for zn in (-1, 1):
        _pud(B, -a, a, zn * b - 12, zn * b + 12, 0, 16, BIEL_C)
        for i in range(16): x = -a + 18 + i * 26; _pud(B, x - 8, x + 8, zn * (b + 12) - 1.5, zn * (b + 12) + 1.5, 1, 10, BRAMA)
        _pud(B, -a, a, zn * (b + 13) - 1.2, zn * (b + 13) + 1.2, 12.5, 13.6, CIEPLA)
    for i in range(6): x = -a + 40 + i * 66; _pud(B, x - 9, x + 9, -10, 10, h * .99, h + 9, STAL); _bel(B, (x, 0, h), (x + 24, 0, h + 4), 5, STAL, 6)
    return B


def sekcja():
    """Sekcja kadłuba w kołysce: wręgi w minii, część poszycia już położona, nad nią dwie suwnice z lampami."""
    B = Bufor(); L, sz, wy = 170.0, 74.0, 62.0; zc = 82.0; t = np.linspace(0, 2 * PI, 41); los = np.random.default_rng(3); prz = lambda x, o=0.0: np.column_stack([np.sign(np.cos(t)) * np.abs(np.cos(t)) ** .62 * (sz * (1 - .16 * (x / L) ** 2) + o), np.sign(np.sin(t)) * np.abs(np.sin(t)) ** .78 * (wy + o) + zc]); X = np.linspace(-L, L, 29)
    for x in X: q0, q1 = prz(x, -7), prz(x); B.siec(np.stack([np.column_stack([np.full(41, x + s), q]) for s, q in ((1.6, q0), (1.6, q1), (-1.6, q1), (-1.6, q0))]) * .001, MINIA)
    for k in range(0, 40, 4): P = np.array([np.r_[x, prz(x, -3)[k]] for x in X]); B.rura(P * .001, .0016, MINIA, 4)
    for i in range(28):
        for k in range(0, 40, 2):
            dol = np.sin(t[k + 1]) < .25
            if los.random() < (.92 if dol else .42) * (1.0 if abs(X[i]) < L * .8 else .5): q0, q1 = prz(X[i], 1.5), prz(X[i + 1], 1.5); B.siec(np.stack([np.column_stack([np.full(3, X[i + 1]), q1[k:k + 3]]), np.column_stack([np.full(3, X[i]), q0[k:k + 3]])]) * .001, KREDA if los.random() < .72 else BLACHA)
    for x in np.linspace(-L * .85, L * .85, 7): _pud(B, x - 5, x + 5, -58, 58, 0, 26, GRAFIT); _pud(B, x - 6, x + 6, -72, -56, 0, 60, ZOLTY); _pud(B, x - 6, x + 6, 56, 72, 0, 60, ZOLTY)
    for gx in (-88.0, 74.0):
        for y in (-128.0, 128.0):
            for d in (-15, 15): _bel(B, (gx + d, y, 0), (gx + d * .4, y * .98, 172), 8, BIEL, 6)
            _pud(B, gx - 24, gx + 24, y - 7, y + 7, 0, 9, STAL); _bel(B, (gx - 15, y, 60), (gx + 15, y, 100), 4, BIEL)
        _pud(B, gx - 11, gx + 11, -146, 146, 170, 188, BIEL); _pud(B, gx - 11.6, gx + 11.6, -120, 120, 174, 183, GRANAT); wx = los.uniform(-60, 60); _pud(B, gx - 15, gx + 15, wx - 14, wx + 14, 160, 170, ZOLTY); _bel(B, (gx, wx, 160), (gx, wx, 146), 2.2, STAL)
        for y in np.linspace(-110, 110, 8): _pud(B, gx - 3, gx + 3, y - 2.5, y + 2.5, 167.6, 169.6, ROBOCZA)
        _pud(B, gx - 2, gx + 2, -148, -144, 188, 194, CZERWONA)
    _pud(B, -216, 216, -146, 146, 0, 2, POSADZKA)
    return B


def kopiec():
    """Skład amunicji: ziemny nasyp z betonowym czołem i jednymi wrotami, dookoła wał."""
    B = Bufor(); X, Y = np.meshgrid(np.linspace(-74, 74, 21), np.linspace(-40, 56, 15), indexing='ij'); d = np.maximum(np.abs(X) / 74, np.abs(Y - 8) / 48); Z = 22 * np.clip(1.25 * (1 - d ** 3), 0, 1); B.siec(np.stack([X, Y, Z], -1) * .001, OGROD); _pud(B, -52, 52, -46, -39, 0, 21, BETON); _pud(B, -13, 13, -47.4, -45, 0, 12, GRAFIT); _pud(B, -13, 13, -47.8, -46, 12.4, 13.6, CIEPLA)
    for x in (-60, 60): _pud(B, x - 3, x + 3, -56, -36, 0, 12, BETON)
    for x in (-25, 25): _bel(B, (x, 8, 18), (x, 8, 28), 4, STAL, 6)
    return B


def kontenery():
    """Plac kontenerów K03 (54 × 33 × 28 m) pod suwnicą bramową."""
    B = Bufor(); los = np.random.default_rng(8); K = (CEGLA, KREDA, MIOD, PETROL)
    for i in range(4):
        for j in range(3):
            for k in range(los.integers(0, 3)):
                x, y, z = -84 + i * 56, -48 + j * 36, k * 28.6; m = K[los.integers(4)] if los.random() > .3 else KREDA; _pud(B, x - 26, x + 26, y - 15.4, y + 15.4, z + 1.2, z + 27, m)
                for u in (-26, 26): _pud(B, x + u - 1.6, x + u + 1.6, y - 16.4, y + 16.4, z, z + 28.2, STAL)
    for x in (-112.0, 112.0):
        for y in (-70.0, 70.0): _bel(B, (x, y, 0), (x, y * .96, 74), 5, ZOLTY, 6)
        _pud(B, x - 5, x + 5, -74, 74, 0, 4, STAL)
    for y in (-66, 66): _pud(B, -116, 116, y - 4, y + 4, 72, 80, ZOLTY)
    _pud(B, -22, -10, -72, 72, 80, 87, BIEL); _pud(B, -24, -8, -14, 8, 70, 80, BIEL)
    for y in (-50, 0, 50): _pud(B, -18, -14, y - 2, y + 2, 78.4, 80, ROBOCZA)
    return B


def zbiornik():
    """Kula paliwa na pierścieniu, z pasami, rurami i drabiną lamp."""
    B = Bufor(); R = 84.0; t = np.linspace(-PI / 2, PI / 2, 21); m = [KREDA] * 20
    for i in (9, 10): m[i] = GRANAT
    B.toczenie((0, 0, .090), (0, 0, 1), np.column_stack([np.cos(t) * R, np.sin(t) * R]) * .001, m, 40)
    for z, r in ((90, R + 4), (90 - R * .72, R * .74), (90 + R * .72, R * .74)): k = np.linspace(0, 2 * PI, 41); B.rura(np.column_stack([np.cos(k) * r, np.sin(k) * r, np.full(41, z)]) * .001, .0024, BIEL if z != 90 else CIEPLA, 6)
    for i in range(12): k = i * PI / 6; _bel(B, (np.cos(k) * 92, np.sin(k) * 92, 0), (np.cos(k) * R * .92, np.sin(k) * R * .92, 58), 7, STAL, 6)
    for y in (-14, 0, 14): _bel(B, (0, y, 8), (98, y, 8), 7, GRAFIT, 8)
    _bel(B, (0, 0, 172), (0, 0, 184), 14, STAL, 8); _pud(B, -2, 2, -2, 2, 184, 188, CZERWONA); return B


def koszary():
    """Blok koszar: trzy skrzydła z galeriami dookoła placu apelowego, na środku maszt."""
    B = Bufor(); los = np.random.default_rng(5)
    for x0, x1, y0, y1 in ((-103, 103, 18, 44), (-103, -76, -45, 20), (76, 103, -45, 20)):
        q = prostokat((x1 - x0) / 2, (y1 - y0) / 2, 7, 3) + ((x0 + x1) / 2, (y0 + y1) / 2); warstwy(B, lp(q), 0, 28, 0, los.uniform(0, 900), 2.2, BIEL, SZKLO, 2, None); pokrywa(B, q, 27.8, BLACHA); _pud(B, (x0 + x1) / 2 - 8, (x0 + x1) / 2 + 8, (y0 + y1) / 2 - 5, (y0 + y1) / 2 + 5, 28, 33, STAL)
    _pud(B, -76, 76, -45, 18, 0, .8, POSADZKA); _bel(B, (0, -20, 0), (0, -20, 34), .9, BIEL, 6); _pud(B, -60, 60, -30.6, -30, .8, 1.1, CIEPLA); _pud(B, -60, 60, -8.6, -8, .8, 1.1, CIEPLA); return B


def ladowisko():
    """Płyta postojowa: krąg lamp, złoty znak osi, stanowisko tankowania."""
    B = Bufor(); q = prostokat(128, 128, 40, 6); pas(B, lp(q), [(0, 0), (0, 8), (-3, 9)], [BETON, BIEL]); pokrywa(B, q, 9, POSADZKA); k = np.linspace(0, 2 * PI, 49)
    for r, m, g in ((96, TURKUS, 1.0), (58, CIEPLA, .8)): B.rura(np.column_stack([np.cos(k) * r, np.sin(k) * r, np.full(49, 9.4)]) * .001, g * .001, m, 4)
    _pud(B, 98, 122, -40, 40, 9, 22, GRANAT); _pud(B, 97, 98, -36, 36, 15, 18, BRAMA)
    for x in (-116, 116):
        for y in (-116, 116): _bel(B, (x, y, 9), (x, y, 44), 2.4, BIEL, 6); _pud(B, x - 5, x + 5, y - 3, y + 3, 43, 46, ROBOCZA)
    return B


MW = {'mw-hala': hala, 'mw-sekcja': sekcja, 'mw-kopiec': kopiec, 'mw-kontenery': kontenery, 'mw-zbiornik': zbiornik, 'mw-koszary': koszary, 'mw-ladowisko': ladowisko}
