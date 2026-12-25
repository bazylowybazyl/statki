# MIASTO ROZRYWKI · MAŁA ARCHITEKTURA I PALMY Z BLISKA: wszystko, co stoi na promenadach, plażach, placach i alejach Palma Nova w skali człowieka.
# Czysty numpy. Miejsc tu nie ma: liczy je strona z rastra (`src/game/miastoB/zycie.js`), bo linia plaży i granica zależą od planety. Dlatego plik
# nie nazywa się zestaw.py i wspólny eksport go pomija; do gry wypieka go `wypiek.py` obok.
#   czesci() → { id: { poziomy, szklo, ekrany, opis } } jak w umowie zestawu; osie modelu: +X lot, +Y w głąb, +Z góra, przód mebla −Y, pojazdy jadą w +X.
import importlib.util
import math
from pathlib import Path
import numpy as np

_s = importlib.util.spec_from_file_location('lodzie_zestaw', Path(__file__).resolve().parents[1] / 'lodzie/zestaw.py'); LO = importlib.util.module_from_spec(_s); _s.loader.exec_module(LO)
PI = math.pi
BIEL, KREM, PIASKOWIEC, POSADZKA = (.74, .70, .62, 0.), (.60, .53, .42, 0.), (.50, .385, .255, 0.), (.40, .37, .315, .06)
DREWNO, DREWNO_C, ZLOTO, GRAFIT = (.300, .175, .085, 0.), (.17, .095, .046, 0.), (.52, .335, .13, .17), (.035, .040, .048, 0.)
SZYBA, CIEPLA, CICHA, LAMPA, SALA = (.020, .036, .047, .50), (1.0, .58, .23, .81), (.40, .215, .080, .81), (1.0, .74, .46, .85), (.62, .33, .125, .61)
BASEN, WODA, ZIEMIA, KORA = (.045, .52, .58, .52), (.62, .82, .86, .88), (.060, .040, .024, 0.), (.17, .125, .08, 0.)
PLOTNO, KORAL, TURKUS, SZAFRAN, WINO, MORSKA = (.72, .68, .60, 0.), (.70, .15, .07, 0.), (.045, .36, .40, 0.), (.74, .43, .09, 0.), (.33, .055, .12, 0.), (.03, .13, .17, 0.)
LISC, LISC_J, LISC_C, SUCHY = (.048, .118, .017), (.092, .172, .026), (.024, .060, .011), (.150, .100, .040)
KWIATY = ((.72, .07, .10, 0.), (.85, .42, .05, 0.), (.70, .22, .48, 0.), (.80, .76, .68, 0.), (.36, .16, .62, 0.))
L_ = lambda *a: np.random.default_rng([61, *a])


class Bryla(LO.Bryla):
    def plat(self, P, c, na_zewnatrz=None, ostre=False): P = np.asarray(P, float); super().plat(P, np.broadcast_to(np.asarray(c, float), (P.shape[0] - 1, P.shape[1] - 1, 4)), na_zewnatrz, ostre)

    def obrot(self, profil, c=(0, 0), n=12, p=2.0, sx=1.0, sy=1.0, faza=0.0):
        """Bryła obrotowa: [(r, z, barwa do następnego), …]; normalne od osi albo w górę i w dół według profilu."""
        f = np.linspace(0, 2 * PI, n + 1) + faza; k, s = np.cos(f), np.sin(f)
        if p != 2.0: k, s = (np.sign(q) * np.abs(q) ** (2 / p) for q in (k, s))
        for (r0, z0, b), (r1, z1, _) in zip(profil, profil[1:]):
            if b is None: continue
            P = np.stack([np.stack([c[0] + r * k * sx, c[1] + r * s * sy, 0 * f + z], 1) for r, z in ((r0, z0), (r1, z1))], 1); d = np.array([z1 - z0, -(r1 - r0)]); d = d / max(np.hypot(*d), 1e-9); n_ = np.stack([k * d[0], s * d[0], 0 * f + d[1]], 1); A, B, C, D = P[:-1, 0], P[1:, 0], P[1:, 1], P[:-1, 1]; na, nb = n_[:-1], n_[1:]
            T = lambda *w: np.stack(w, 1).reshape(-1, 3); self._dodaj(T(A, B, C, A, C, D), T(na, nb, nb, na, nb, na), b)

    def skrzynia(self, x, y, z, a, b, h, c, gora=None): self.pudlo(x - a / 2, x + a / 2, y - b / 2, y + b / 2, z, z + h, c, gora)

    def kopula(self, x, y, z, rx, ry, h, barwa, los, n=7, m=3):
        """Krzew albo kępa kwiatów: spłaszczona kula z pofalowaną powierzchnią; `barwa(i, j)` na pole."""
        u, v = np.meshgrid(np.linspace(0, 2 * PI, n + 1), np.linspace(0, PI / 2, m + 1), indexing='ij'); g = 1 + los.uniform(-.13, .13, u.shape); g[-1] = g[0]; g[:, -1] = g[0, -1]; P = np.stack([x + rx * g * np.cos(u) * np.cos(v), y + ry * g * np.sin(u) * np.cos(v), z + h * g * np.sin(v)], -1); c = np.array([[barwa(i, j) for j in range(m)] for i in range(n)]); self.plat(P, c, (x, y, z - h))

    def markiza(self, P, c, c2=None, pasy=6, falbana=.28):
        """Napięta płachta 2 × 2 rogów z pasami; widać ją z obu stron, na brzegu od −Y falbana."""
        P = np.asarray(P, float); u = np.linspace(0, 1, pasy + 1)[:, None]; G, D = P[0] * (1 - u) + P[1] * u, P[3] * (1 - u) + P[2] * u
        for i in range(pasy): k = c if i % 2 == 0 or c2 is None else c2; self.sciana([G[i], G[i + 1], D[i + 1], D[i]], k, (0, -.3, 1)); self.sciana([G[i] - (0, 0, .03), G[i + 1] - (0, 0, .03), D[i + 1] - (0, 0, .03), D[i] - (0, 0, .03)], k, (0, 0, -1)); self.sciana([D[i], D[i + 1], D[i + 1] - (0, 0, falbana), D[i] - (0, 0, falbana)], k, (0, -1, 0)); self.sciana([D[i] + (0, .02, 0), D[i + 1] + (0, .02, 0), D[i + 1] - (0, -.02, falbana), D[i] - (0, -.02, falbana)], k, (0, 1, 0))


def klocki(s, pas=3):
    """Poziom daleki: po jednym pudle na pas wysokości, wielkości i barwy jego trójkątów. Mebel ma tam kilka pikseli, a odchudzanie gubiło sylwetkę."""
    P, K = s['poz'].reshape(-1, 3, 3).astype(float), s['kol'].reshape(-1, 3, 4)[:, 0].astype(float); pole = np.linalg.norm(np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0]), axis=1) + 1e-6; z = P[:, :, 2].mean(1); lo, hi = P[..., 2].min(), P[..., 2].max(); b = Bryla(); g = np.linspace(lo, hi + 1e-6, pas + 1)
    for a, c in zip(g, g[1:]):
        m = (z >= a) & (z < c)
        if not m.any(): continue
        w = pole[m] / pole[m].sum(); sr = (P[m].mean(1) * w[:, None]).sum(0); od = np.sqrt((((P[m] - sr) ** 2).mean(1) * w[:, None]).sum(0)) * 1.55; swieci = K[m][:, 3] > .55; us = float(w[swieci].sum()); k = (K[m] * w[:, None])[swieci].sum(0) / us if us > .45 else np.array([*((K[m][:, :3] * np.where(swieci, 1.6, 1)[:, None]) * w[:, None]).sum(0), 0]); k = np.clip(k, 0, 1); b.pudlo(sr[0] - max(od[0], .05), sr[0] + max(od[0], .05), sr[1] - max(od[1], .05), sr[1] + max(od[1], .05), a, c, tuple(k))
    return b.siatka()


def zLampa(s, moc):
    """Ciepłe światło latarni promenady zapisane w wierzchołkach: najmocniejsze na wysokości kloszy, w koronach słabsze. Rzeczy ze światłem w środku liczy eksport."""
    z = s['poz'][:, 2:3].astype(float); k = moc * np.where(z < 7, .75 + .25 * np.clip(z / 5, 0, 1), np.clip(1.25 - z / 28, .5, 1)); return dict(s, luna=(np.array((.30, .19, .095)) * k).astype(np.float32))


def cz(nazwa, b, progi, l1=None, l2=None, szklo=None, lampa=0.0, **o):
    p0 = b.siatka(); p1 = l1.siatka() if l1 is not None else p0; return dict(poziomy=[q if not lampa else zLampa(q, lampa) for q in (p0, p1, l2.siatka() if l2 is not None else klocki(p0))], szklo=szklo, ekrany=[], opis=dict(nazwa=nazwa, progi=progi, otwarte=True, budzet=4000, **o))


# ── Palmy z bliska ──
def palma(i, poziom=0):
    """Palma z pierzastych liści: łukowaty pień w pierścieniach, liście z ogonkiem i dwoma rzędami wąskich listków, pod koroną kilka suchych. Liście to pojedyncze płatki, materiał rysuje je z obu stron."""
    b = Bryla(); H, wyg, ile = ((14.5, .5, 21), (17.0, 1.3, 23), (12.0, 1.9, 18))[i]; g = L_(1, i); n = (8, 5, 3)[poziom]; t = np.linspace(0, 1, n); S = np.stack([wyg * t ** 1.8, .5 * wyg * t ** 2.4, H * t], 1); m = (7, 5, 3)[poziom]; r = .34 - .15 * t + (.10 * (1 - t) ** 6) + (.022 * (np.arange(n) % 2) if not poziom else 0)
    b.rura(S, r, KORA, m); w = S[-1]; b.kopula(*(w - (0, 0, .5)), .42, .42, .9, lambda a, c: (.16, .12, .05, 0.), g, 5, 2) if not poziom else None
    if not poziom:      # orzechy
        for k in range(5): f = 1.3 * k + i; b.kopula(w[0] + .42 * math.cos(f), w[1] + .42 * math.sin(f), w[2] - .72, .17, .17, .26, lambda a, c: (.15, .13, .035, 0.), g, 4, 2)
    ile = (ile, 13, 7)[poziom]; T, N, C = [], [], []
    for j in range(ile):
        f = 2.39996 * j + g.uniform(-.14, .14); zw = .08 + .98 * (j / (ile - 1)) ** 1.1 + g.uniform(-.05, .05); d = np.array([math.cos(f), math.sin(f), 0]); s = np.array([-d[1], d[0], 0]); k = (17, 6, 3)[poziom]; q = np.linspace(.03, 1, k); dl = g.uniform(4.3, 5.5) * (1 - .10 * zw) * H / 14.5 ** .9 * 14.5 ** -.1; P = w + np.outer(q * dl * (1 - .17 * zw * q), d); P[:, 2] += dl * ((.62 - .52 * zw) * q - (.31 + .62 * zw) * q ** 2)
        suchy = not poziom and j >= ile - 1; c = np.array(SUCHY if suchy else LISC) * g.uniform(.85, 1.35); cien = .55 + .45 * np.clip(q * 2.2, 0, 1)      # przy pniu ciemniej
        szer = (1.18, 1.30, 1.45)[poziom] * np.sin(PI * np.clip(q * .92 + .06, 0, 1)) ** .65 * dl / 5; gor = np.array([0, 0, 1.0]) + d * .35
        if not poziom: b.rura(P[::4], .045 * (1.1 - q[::4]), (*np.array(LISC_J) * (1.6 if not suchy else 1.2), 0.), 3)
        for z in (-1, 1):
            K = P + z * s * szer[:, None] + d * (szer * .50)[:, None]; K[:, 2] -= szer * (.18 + .45 * zw); nn = gor + z * s * (.30 + .3 * zw); nn = nn / np.linalg.norm(nn)
            if poziom < 2:
                a, e = P[:-1], P[1:]; T.append(np.stack([a, e * .74 + a * .26, K[:-1]], 1)); kk = c * g.uniform(.80, 1.25, k - 1)[:, None] * cien[:-1, None]; C.append(kk); N.append(np.broadcast_to(nn, (k - 1, 3)))
                if not poziom: mi = (a + e) / 2; T.append(np.stack([mi, mi + (e - a) * .44, (K[1:] + K[:-1]) / 2], 1)); C.append(c * g.uniform(.72, 1.15, k - 1)[:, None] * cien[:-1, None]); N.append(np.broadcast_to(nn, (k - 1, 3)))
                else: T.append(np.stack([e * .74 + a * .26, e, (K[1:] + K[:-1]) / 2], 1)); C.append(kk * .9); N.append(np.broadcast_to(nn, (k - 1, 3)))
            else: T.append(np.stack([P[0], P[1], K[1]], 0)[None]); T.append(np.stack([P[1], P[2], K[1]], 0)[None]); C += [c[None] * .72, c[None] * .85]; N += [nn[None]] * 2
    T, N, C = np.concatenate(T), np.concatenate(N), np.concatenate(C); b._dodaj(T.reshape(-1, 3), np.repeat(N, 3, 0), np.repeat(np.column_stack([C, 0 * C[:, 0]]), 3, 0)); return b


# ── Promenada ──
def latarnia():
    b = Bryla(); b.obrot([(.34, 0, GRAFIT), (.34, .28, GRAFIT), (.16, .42, BIEL), (.11, 1.4, BIEL), (.075, 5.9, ZLOTO), (.16, 6.0, ZLOTO), (.20, 6.1, None)], n=6); b.obrot([(.18, 6.08, LAMPA), (.48, 6.35, LAMPA), (.56, 6.66, LAMPA), (.46, 6.98, LAMPA), (.15, 7.18, ZLOTO), (.02, 7.32, None)], n=8); return b


def donica(i):
    """Biała sześciokątna donica z ławką dookoła, w niej krzewy i kwiaty (palma stoi osobno)."""
    b = Bryla(); g = L_(2, i); k = [KWIATY[(i * 2) % 5], KWIATY[(i * 2 + 1) % 5]]; b.obrot([(1.35, 0, CICHA), (1.35, .12, BIEL), (1.62, .62, BIEL), (1.66, .78, ZIEMIA), (0, .74, None)], n=6); b.obrot([(1.66, .40, ZLOTO), (2.20, .40, ZLOTO), (2.20, .50, DREWNO), (1.64, .50, None)], n=6)
    for j in range(6): f = j * PI / 3 + .5; b.kopula(math.cos(f), math.sin(f), .70, .52, .50, .55 + .1 * (j % 2), lambda a, c, j=j: (*np.array(LISC_J if (a + c) % 2 else LISC) * .95, 0.) if (a * 3 + c + j) % 3 else k[j % 2], g, 6, 2)
    return b


def lawka():
    b = Bryla(); [b.skrzynia(x, 0, 0, .14, .62, .44, BIEL) for x in (-1.0, 1.0)]; [b.pudlo(-1.35, 1.35, y - .065, y + .065, .44, .50, DREWNO) for y in (-.24, -.08, .08, .24)]; [b.pudlo(-1.35, 1.35, .33, .37, z, z + .11, DREWNO) for z in (.66, .84)]; [b.pudlo(x - .03, x + .03, .30, .35, .4, .98, ZLOTO) for x in (-1.0, 1.0)]; return b


def rabata(i):
    """Podłużna rabata z krawężnikiem: niskie kępy kwiatów w dwóch barwach i obwódka z zieleni."""
    b = Bryla(); g = L_(3, i); a, c = ((5.2, 1.5), (3.4, 2.2), (2.2, 2.2))[i]; b.obrot([(1, 0, KREM), (1, .20, KREM), (.955, .22, (*np.array(LISC) * .8, 0.)), (0, .22, None)], n=16, sx=a, sy=c, p=2.6); k = (KWIATY[(i * 2) % 5], KWIATY[(i * 2 + 3) % 5])
    for x in np.arange(-a + .7, a - .5, .92):
        for y in np.arange(-c + .55, c - .4, .86):
            if (x / a) ** 2 + (y / c) ** 2 > .74: continue
            srodek = (x / a) ** 2 + (y / c) ** 2 < .30; kk = k[0] if srodek else k[1]; b.kopula(x + g.uniform(-.1, .1), y + g.uniform(-.1, .1), .22, .50, .48, g.uniform(.34, .52) + .16 * srodek, lambda p, q, kk=kk: tuple(np.array(kk) * (1, .92, .84)[(p + q) % 3]) if q else (*np.array(LISC_J) * .9, 0.), g, 5, 2)
    return b


def stragan(i):
    """Kiosk promenady: biała lada na mosiężnym cokole, ciepłe wnętrze, napięta płachta w pasy, na ladzie towar."""
    b = Bryla(); g = L_(4, i); k = (TURKUS, KORAL, SZAFRAN)[i]; b.pudlo(-2.6, 2.6, -1.1, -.55, 0, .12, ZLOTO); b.pudlo(-2.6, 2.6, -1.15, -.5, .12, 1.0, BIEL); b.pudlo(-2.7, 2.7, -1.28, -.42, 1.0, 1.08, DREWNO); b.pudlo(-2.6, 2.6, 1.5, 1.7, 0, 2.7, KREM); b.sciana([(-2.4, 1.48, 1.0), (2.4, 1.48, 1.0), (2.4, 1.48, 2.5), (-2.4, 1.48, 2.5)], SALA, (0, -1, 0)); [b.pudlo(x - .1, x + .1, -.5, 1.6, 0, 2.6, KREM) for x in (-2.55, 2.55)]
    for x in np.linspace(-2.2, 2.2, 8): b.kopula(x, -.85, 1.08, .20, .20, .24, lambda p, q, x=x: ((.78, .30, .05, 0.), (.70, .06, .05, 0.), (.75, .60, .10, 0.), (.20, .42, .08, 0.))[int(g.integers(4))], g, 4, 1)
    b.markiza([(-3.1, 1.9, 3.25), (3.1, 1.9, 3.25), (3.1, -2.5, 2.55), (-3.1, -2.5, 2.55)], k, PLOTNO, 8); [b.rura([(x, -2.3, 0), (x, -2.3, 2.6)], .045, BIEL, 4) for x in (-2.9, 2.9)]; b.pudlo(-2.4, 2.4, -.2, -.12, 2.62, 2.70, CIEPLA); b.pudlo(-1.5, 1.5, 1.72, 1.80, 1.5, 2.3, k); return b


def food_truck(i):
    """Food truck 6,4 m: obła buda na kołach, okienko z ladą i ciepłym wnętrzem od promenady (−Y), markiza, na dachu szyld i kominek."""
    b = Bryla(); k, k2 = ((KORAL, PLOTNO), (TURKUS, SZAFRAN), (PLOTNO, WINO))[i]; x = np.array([-2.5, -2.38, -2.0, 1.9, 2.5, 2.9, 3.05]); h = np.array([2.1, 2.45, 2.62, 2.62, 2.35, 1.5, .95]); dol = np.array([.55, .42, .42, .42, .42, .42, .5]); y = 1.12
    for zn in (-1, 1): b.plat(np.stack([np.column_stack([x, 0 * x + zn * y, dol]), np.column_stack([x, 0 * x + zn * y, dol + (h - dol) * .42]), np.column_stack([x, 0 * x + zn * y, h - .12]), np.column_stack([x, 0 * x + zn * (y - .16), h])], 1), np.array([k, k2, k])[None], (0, 0, 1), True)
    b.plat(np.stack([np.column_stack([x, 0 * x - y + .16, h]), np.column_stack([x, 0 * x + y - .16, h])], 1), k2, (0, 0, 0)); b.sciana([(-2.5, -y, .55), (-2.5, y, .55), (-2.5, y, 2.1), (-2.5, -y, 2.1)], k, (-1, 0, 0)); b.sciana([(3.05, -y, .5), (3.05, y, .5), (3.05, y, .95), (3.05, -y, .95)], GRAFIT, (1, 0, 0)); b.sciana([(2.56, -.95, 2.22), (2.56, .95, 2.22), (2.96, .95, 1.42), (2.96, -.95, 1.42)], SZYBA, (1, 0, .5))
    b.sciana([(-1.9, -y - .015, 1.18), (1.2, -y - .015, 1.18), (1.2, -y - .015, 2.12), (-1.9, -y - .015, 2.12)], SALA, (0, -1, 0)); b.pudlo(-2.0, 1.3, -y - .42, -y, 1.08, 1.16, ZLOTO); b.markiza([(-2.1, -y, 2.42), (1.4, -y, 2.42), (1.4, -y - 1.35, 2.12), (-2.1, -y - 1.35, 2.12)], k2, PLOTNO if k2 != PLOTNO else KORAL, 7, .2); b.pudlo(-1.7, 1.0, -.95, -.75, 2.62, 3.32, k); b.sciana([(-1.6, -.965, 2.72), (.9, -.965, 2.72), (.9, -.965, 3.22), (-1.6, -.965, 3.22)], CIEPLA, (0, -1, 0)); b.obrot([(.16, 2.6, GRAFIT), (.16, 3.05, GRAFIT), (.26, 3.08, GRAFIT), (.02, 3.25, None)], (-2.0, .5), 6)
    for xx in (-1.6, 1.95):
        for zn in (-1, 1): f = np.linspace(0, 2 * PI, 9); q = np.column_stack([xx + .40 * np.cos(f), 0 * f + zn * (y + .02), .40 + .40 * np.sin(f)]); b.sciana(q[:-1], GRAFIT, (0, zn, 0)); q2 = np.column_stack([xx + .18 * np.cos(f), 0 * f + zn * (y + .035), .40 + .18 * np.sin(f)]); b.sciana(q2[:-1], BIEL, (0, zn, 0))
    return b


def stolik(i):
    """Stolik kawiarni pod parasolem: okrągły blat, cztery krzesła."""
    b = Bryla(); k = (KORAL, SZAFRAN, TURKUS)[i]; b.obrot([(.34, 0, GRAFIT), (.05, .06, ZLOTO), (.05, .72, BIEL), (.62, .73, BIEL), (.62, .77, BIEL), (0, .78, None)], n=8); b.obrot([(1.75, 2.35, k), (.9, 2.72, k), (.05, 2.95, None)], n=8); b.obrot([(1.75, 2.35, k), (.9, 2.70, k), (.05, 2.92, None)][::-1], n=8); b.rura([(0, 0, .7), (0, 0, 2.95)], .035, BIEL, 4)
    for j in range(4): f = j * PI / 2 + .4; x, y = 1.02 * math.cos(f), 1.02 * math.sin(f); b.skrzynia(x, y, .42, .44, .44, .05, k); [b.pudlo(x + a - .02, x + a + .02, y + c - .02, y + c + .02, 0, .42, ZLOTO) for a in (-.18, .18) for c in (-.18, .18)]; e = np.array((math.cos(f), math.sin(f))); s = np.array((-e[1], e[0])) * .22; o = np.array((x, y)) + e * .21; b.sciana([(*(o - s), .46), (*(o + s), .46), (*(o + s), .92), (*(o - s), .92)], k, (-e[0], -e[1], .1)); b.sciana([(*(o - s + e * .02), .46), (*(o + s + e * .02), .46), (*(o + s + e * .02), .92), (*(o - s + e * .02), .92)], k, (e[0], e[1], .1))
    return b


def fontanna(i):
    """Fontanna: dwie niecki z ławką na obrzeżu, pierścień strumieni; większa ma w środku złotą muszlę."""
    b = Bryla(); R = (5.2, 9.5)[i]; n = (18, 26)[i]; b.obrot([(R, 0, CICHA), (R, .10, BIEL), (R, .55, POSADZKA), (R - .75, .55, BIEL), (R - .80, .32, BASEN), (0, .32, None)], n=n)
    if i: b.obrot([(3.0, .3, BIEL), (2.4, 1.5, BIEL), (3.6, 1.95, ZLOTO), (3.55, 2.1, BASEN), (0, 2.02, None)], n=16); b.obrot([(.5, 2.0, BIEL), (.35, 3.2, ZLOTO), (1.25, 3.5, ZLOTO), (1.2, 3.62, BASEN), (0, 3.58, None)], n=12)
    else: b.obrot([(1.1, .3, BIEL), (.55, 1.1, BIEL), (1.5, 1.4, ZLOTO), (1.46, 1.5, BASEN), (0, 1.46, None)], n=12)
    ile, r0, wys = ((10, R - 1.3, 2.0), (16, R - 1.8, 3.4))[i]
    for j in range(ile):      # łuki wody ku środkowi
        f = 2 * PI * j / ile; t = np.linspace(0, 1, 7); r = r0 * (1 - .62 * t); z = .35 + 4 * wys * t * (1 - t) + (1.2 + .5 * i) * t; b.rura(np.stack([r * math.cos(f), r * math.sin(f), z], 1), .055 + .07 * t, WODA, 4)
    b.rura([(0, 0, (1.5, 3.6)[i]), (0, 0, (3.6, 7.4)[i])], (.16, .05), WODA, 5); b.obrot([((1.46, 3.55)[i], (1.45, 2.05)[i], WODA), ((1.62, 3.85)[i], .34, None)], n=16); return b


# ── Plaża ──
def namiot(i):
    """Bar plażowy pod strzechą albo biały namiot z trzema szczytami."""
    b = Bryla(); g = L_(6, i)
    if i == 0:
        b.obrot([(4.6, 0, DREWNO), (4.6, .35, DREWNO), (0, .35, None)], n=16); b.obrot([(3.0, .35, KREM), (3.0, 1.35, DREWNO_C), (3.35, 1.36, DREWNO_C), (3.35, 1.46, DREWNO_C), (2.3, 1.46, SALA), (2.3, .4, None)], n=16); b.obrot([(1.2, .35, SALA), (1.2, 3.6, None)], n=10); f = np.arange(8) * PI / 4; [b.rura([(4.3 * math.cos(a), 4.3 * math.sin(a), .3), (4.3 * math.cos(a), 4.3 * math.sin(a), 3.4)], .09, DREWNO_C, 5) for a in f]
        b.obrot([(6.9, 2.85, PIASKOWIEC), (5.2, 3.75, (.44, .33, .21, 0.)), (2.6, 5.0, PIASKOWIEC), (.5, 6.4, (.44, .33, .21, 0.)), (0, 6.7, None)], n=20); b.obrot([(0, 6.3, DREWNO_C), (2.6, 4.75, DREWNO_C), (6.85, 2.8, CICHA), (6.9, 2.85, None)], n=20)
        for a in f + .39: b.skrzynia(3.95 * math.cos(a), 3.95 * math.sin(a), .35, .36, .36, .74, DREWNO)
        for a in f: b.obrot([(.02, 3.05, LAMPA), (.13, 3.16, LAMPA), (.02, 3.3, None)], (4.0 * math.cos(a), 4.0 * math.sin(a)), 5)
        return b
    n = 9; u = np.linspace(-1, 1, 19); v = np.linspace(-1, 1, n); U, V = np.meshgrid(u, v, indexing='ij'); sz = np.maximum.reduce([np.clip(1 - np.hypot((U - c) * 3.0, V * 1.05), 0, 1) for c in (-.62, 0, .62)]); Z = 2.7 + 3.6 * sz ** 1.35 - .55 * np.abs(U) ** 6 * 0; P = np.stack([U * 9.5, V * 4.6 * (1 - .10 * np.abs(np.cos(U * 1.5 * PI))), Z - .35 * (np.abs(V) > .99)], -1); k = np.empty((18, n - 1, 4)); k[:] = PLOTNO; k[::3] = (.62, .22, .13, 0.); b.plat(P, k, (0, 0, -50)); b.plat(P - (0, 0, .05), k, (0, 0, 90))
    for x in (-9.3, -3.1, 3.1, 9.3): [b.rura([(x, y, 0), (x, y, 2.7)], .07, BIEL, 5) for y in (-4.4, 4.4)]
    for c in (-.62, 0, .62): b.rura([(c * 9.5, 0, 0), (c * 9.5, 0, 6.6)], .09, ZLOTO, 5); b.sciana([(c * 9.5, 0, 6.55), (c * 9.5 + 1.1, .05, 6.4), (c * 9.5, 0, 6.2)], KORAL, (0, -1, 0)); b.sciana([(c * 9.5, .02, 6.55), (c * 9.5 + 1.1, .07, 6.4), (c * 9.5, .02, 6.2)], KORAL, (0, 1, 0))
    b.pudlo(-9, 9, -4.0, 4.0, 0, .22, DREWNO); [b.skrzynia(x, y, .22, 1.7, .8, .72, BIEL, DREWNO) for x in (-6, -2, 2, 6) for y in (-1.8, 1.8)]; [b.skrzynia(x, y + z * .85, .22, 1.7, .32, .45, KORAL) for x in (-6, -2, 2, 6) for y in (-1.8, 1.8) for z in (-1, 1)]; b.pudlo(-8.6, 8.6, 3.7, 3.8, 2.45, 2.55, CIEPLA); return b


def wieza_ratownika():
    b = Bryla(); [b.rura([(x * 1.25, y * 1.25, 0), (x * .85, y * .85, 2.6)], .09, BIEL, 4) for x in (-1, 1) for y in (-1, 1)]; b.pudlo(-1.35, 1.35, -1.5, 1.35, 2.6, 2.75, DREWNO); b.pudlo(-1.1, 1.1, -.5, 1.1, 2.75, 4.5, KORAL); b.sciana([(-.95, -.515, 3.4), (.95, -.515, 3.4), (.95, -.515, 4.3), (-.95, -.515, 4.3)], SZYBA, (0, -1, 0)); b.pudlo(-1.5, 1.5, -1.6, 1.4, 4.5, 4.62, BIEL); b.rura([(.9, .8, 4.6), (.9, .8, 6.6)], .035, BIEL, 4); b.sciana([(.9, .8, 6.55), (2.0, .85, 6.35), (.9, .8, 6.1)], SZAFRAN, (0, -1, 0)); b.sciana([(.9, .82, 6.55), (2.0, .87, 6.35), (.9, .82, 6.1)], SZAFRAN, (0, 1, 0))
    for k in range(6): b.pudlo(-.45, .45, -1.75 - .34 * (6 - k), -1.6 - .34 * (6 - k) + .12, .42 * k + .2, .42 * k + .27, DREWNO)
    [b.rura([(x, -3.9, .1), (x, -1.5, 2.7)], .05, BIEL, 4) for x in (-.48, .48)]; return b


def siatkowka():
    b = Bryla(); [b.rura([(0, y, 0), (0, y, 2.55)], .06, SZAFRAN, 5) for y in (-4.7, 4.7)]
    for z in (1.5, 1.72, 1.94, 2.16, 2.38): b.pudlo(-.012, .012, -4.7, 4.7, z, z + (.03 if z < 2.3 else .08), PLOTNO)
    for x0, x1, y0, y1 in ((-8, 8, -4.05, -3.95), (-8, 8, 3.95, 4.05), (-8.05, -7.95, -4, 4), (7.95, 8.05, -4, 4)): b.sciana([(x0, y0, .03), (x1, y0, .03), (x1, y1, .03), (x0, y1, .03)], TURKUS, (0, 0, 1))
    b.kopula(2.2, .6, 3.2, .16, .16, .16, lambda p, q: PLOTNO, L_(9), 6, 2); return b


# ── Ogrody i aleje ──
def altana():
    b = Bryla(); b.obrot([(4.0, 0, KREM), (4.0, .4, POSADZKA), (0, .4, None)], n=8); f = np.arange(8) * PI / 4 + PI / 8; [b.obrot([(.20, .4, BIEL), (.15, .7, BIEL), (.13, 3.2, ZLOTO), (.22, 3.4, None)], (3.4 * math.cos(a), 3.4 * math.sin(a)), 6) for a in f]
    b.obrot([(3.1, 3.4, BIEL), (4.1, 3.4, BIEL), (4.1, 3.75, BIEL), (3.0, 4.6, KREM), (1.4, 5.4, KREM), (.35, 5.7, ZLOTO), (.25, 6.3, ZLOTO), (0, 6.6, None)], n=8, faza=PI / 8); b.obrot([(0, 5.2, SALA), (3.1, 3.42, None)], n=8, faza=PI / 8)
    for a in f[:-1:2]: s = np.array([-math.sin(a + PI / 8), math.cos(a + PI / 8)]) * 1.05; c = np.array([math.cos(a + PI / 8), math.sin(a + PI / 8)]) * 2.75; b.sciana([(*(c - s), .85), (*(c + s), .85), (*(c * .84 + s), .85), (*(c * .84 - s), .85)], DREWNO, (0, 0, 1))
    return b


def maszt(i):
    """Maszt z wysokim proporcem przy alei i na placu."""
    b = Bryla(); k = (TURKUS, KORAL, SZAFRAN)[i]; b.obrot([(.30, 0, GRAFIT), (.30, .2, BIEL), (.10, .5, BIEL), (.06, 9.0, ZLOTO), (.14, 9.1, ZLOTO), (0, 9.4, None)], n=6); u, v = np.meshgrid(np.linspace(0, 1, 5), np.linspace(0, 1, 7), indexing='ij'); P = np.stack([.08 + 1.25 * u * (1 - .10 * v), .16 * np.sin(u * 4 + v * 5) * u, 8.8 - 4.9 * v - .22 * u * np.sin(v * 6)], -1); c = np.empty((4, 6, 4)); c[:] = k; c[:, 2:4] = PLOTNO; b.plat(P, c, (0, 90, 0)); b.plat(P + (0, .012, 0), c, (0, -90, 0)); return b


def zywoplot(i):
    """Strzyżony żywopłot 6 m albo kula na niskim pniu."""
    b = Bryla(); g = L_(11, i); k = lambda a, c: (*np.array((LISC, LISC_J, LISC_C)[int(g.integers(3))]) * .9, 0.)
    if i: b.rura([(0, 0, 0), (0, 0, .8)], .07, KORA, 4); b.kopula(0, 0, 1.25, .75, .75, .75, k, g, 9, 3); P = np.array([(.75 * math.cos(a), .75 * math.sin(a), 1.25) for a in np.linspace(0, 2 * PI, 10)]); b.plat(np.stack([P, P * (.35, .35, 1) - (0, 0, .62)], 1), (*np.array(LISC_C), 0.), (0, 0, 1.4)); return b
    n = 9; x = np.linspace(-3, 3, n); w = g.uniform(-.06, .06, (n, 4)); R = np.stack([np.stack([x, 0 * x + y + w[:, j], 0 * x + z + w[:, (j + 1) % 4] * (z > .5)], 1) for j, (y, z) in enumerate(((-.45, 0), (-.42, 1.05), (.42, 1.05), (.45, 0)))], 1); c = np.array([[k(a, e) for e in range(3)] for a in range(n - 1)]); b.plat(R, c, (0, 0, 0)); [b.sciana(R[e], (*LISC, 0.), (s, 0, 0)) for e, s in ((0, -1), (-1, 1))]; return b


# ── Pojazdy ──
def _kolo(b, x, y, r, sz, zn): f = np.linspace(0, 2 * PI, 11); A = np.column_stack([x + r * np.cos(f), 0 * f + y, r + r * np.sin(f)]); b.plat(np.stack([A, A - (0, zn * sz, 0)], 1), GRAFIT, (x, y - zn * sz / 2, r)); b.sciana(A[:-1], GRAFIT, (0, zn, 0)); q = (A - (x, 0, r)) * (.55, 1, .55) + (x, zn * .012, r); b.sciana(q[:-1], BIEL, (0, zn, 0))
def _osoba(b, x, y, z, k, g):
    """Pasażer na siedzeniu: tułów, głowa, włosy."""
    s = ((.42, .26, .17, 0.), (.20, .115, .070, 0.), (.52, .34, .24, 0.))[int(g.integers(3))]; b.obrot([(.15, z, k), (.21, z + .28, k), (.17, z + .52, k), (.05, z + .58, None)], (x, y), 6, sx=.72); b.obrot([(.05, z + .56, s), (.10, z + .68, s), (.10, z + .80, ((.03, .02, .015, 0.), (.22, .13, .05, 0.), (.35, .30, .25, 0.))[int(g.integers(3))]), (.02, z + .88, None)], (x, y), 6)


def auto(i):
    """Kabriolet elektryczny 4,3 m: obła wanna karoserii z chromowaną listwą, cztery fotele, szyba, światła; w środku pasażerowie."""
    b = Bryla(); g = L_(12, i); k = (KORAL, TURKUS, (.62, .58, .50, 0.))[i]; x = np.array([-2.12, -1.95, -1.45, -.6, .55, 1.35, 1.9, 2.14]); sz = np.array([.62, .80, .88, .90, .90, .86, .72, .50]); gora = np.array([.74, .86, .90, .84, .86, .80, .68, .56]); sp = 0 * x + .26; sp[[0, -1]] = .40
    for z in (-1, 1): b.plat(np.stack([np.column_stack([x, z * sz * .90, sp]), np.column_stack([x, z * sz, .50 + 0 * x]), np.column_stack([x, z * sz * .985, .56 + 0 * x]), np.column_stack([x, z * sz * .90, gora])], 1), np.array([k, ZLOTO, k])[None], (0, 0, .5))
    G = np.column_stack([x, sz * .90, gora]); m = np.array([1, 1, 0, 0, 0, 1, 1], bool); [b.plat(np.stack([G[j:j + 2], G[j:j + 2] * (1, -1, 1)], 1), k if m[j] else GRAFIT, (0, 0, -9)) if m[j] else None for j in range(7)]; b.pudlo(-1.45, 1.30, -.76, .76, .30, .42, DREWNO_C); b.sciana([(-1.45, -.79, .42), (-1.45, .79, .42), (-1.45, .79, .9), (-1.45, -.79, .9)], DREWNO_C, (1, 0, 0)); b.sciana([(1.33, -.77, .42), (1.33, .77, .42), (1.33, .77, .8), (1.33, -.77, .8)], GRAFIT, (-1, 0, 0))
    for zn, sx in ((-1, 0), (1, 0)): b.plat(np.stack([np.column_stack([x[2:6], zn * sz[2:6] * .86, gora[2:6]]), np.column_stack([x[2:6], zn * sz[2:6] * .84, .42 + 0 * x[2:6]])], 1), DREWNO_C, (0, zn * 9, .6))
    for xx in (-.95, .15): [(b.pudlo(xx - .25, xx + .28, y - .29, y + .29, .42, .62, PLOTNO), b.pudlo(xx - .36, xx - .22, y - .29, y + .29, .42, 1.12, PLOTNO)) for y in (-.38, .38)]
    b.sciana([(.92, -.74, .84), (.92, .74, .84), (.62, .66, 1.36), (.62, -.66, 1.36)], SZYBA, (1, 0, .5)); b.sciana([(.90, -.74, .84), (.90, .74, .84), (.60, .66, 1.36), (.60, -.66, 1.36)], SZYBA, (-1, 0, -.5)); [b.pudlo(2.02, 2.13, y - .13, y + .13, .56, .66, LAMPA) for y in (-.40, .40)]; [b.pudlo(-2.13, -2.05, y - .16, y + .16, .60, .68, (1.0, .06, .03, .81)) for y in (-.5, .5)]
    [_kolo(b, xx, zn * .84, .33, .2, zn) for xx in (-1.3, 1.32) for zn in (-1, 1)]; _osoba(b, .10, -.38, .62, KWIATY[i], g); _osoba(b, .10, .38, .62, PLOTNO, g); (_osoba(b, -1.0, .38, .62, KWIATY[i + 1], g) if i != 1 else None); return b


def meleks():
    """Wózek promenady: dwie ławki, daszek w pasy, bagaż."""
    b = Bryla(); g = L_(13); b.pudlo(-1.35, 1.35, -.62, .62, .28, .50, BIEL); b.plat(np.array([[(1.35, y, .50), (1.55, y * .9, .62), (1.35, y, 1.05), (1.15, y, 1.05)] for y in (-.6, .6)]), BIEL, (0, 0, .4)); [(b.pudlo(xx, xx + .55, -.58, .58, .50, .78, TURKUS), b.pudlo(xx - .10, xx + .02, -.58, .58, .50, 1.28, TURKUS)) for xx in (-.05, -.95)]
    for x in (-1.2, .95): [b.rura([(x, y, .5), (x * .97, y, 2.05)], .03, ZLOTO, 4) for y in (-.58, .58)]
    b.markiza([(-1.45, .78, 2.08), (1.25, .78, 2.08), (1.25, -.78, 2.08), (-1.45, -.78, 2.08)], PLOTNO, TURKUS, 6, .14); [_kolo(b, xx, zn * .60, .24, .16, zn) for xx in (-.95, 1.0) for zn in (-1, 1)]; _osoba(b, .25, -.28, .78, BIEL, g); _osoba(b, -.65, .25, .78, KORAL, g); _osoba(b, -.65, -.25, .78, SZAFRAN, g); b.pudlo(1.52, 1.58, -.35, .35, .66, .74, LAMPA); return b


def kolejka(i):
    """Kolejka alejowa na gumowych kołach: 0 — lokomotywka z mosiężnym kominem, 1 — otwarty wagonik z ławkami, daszkiem w pasy i pasażerami."""
    b = Bryla(); g = L_(14, i)
    if i == 0:
        b.pudlo(-2.4, 2.3, -.85, .85, .42, .70, GRAFIT); b.pudlo(-2.4, 2.3, -.95, .95, .70, .78, ZLOTO); f = np.linspace(-.5 * PI, 1.5 * PI, 15); [b.plat(np.stack([np.column_stack([0 * f + x0, .62 * np.cos(f), 1.40 + .62 * np.sin(f)]), np.column_stack([0 * f + x1, .62 * np.cos(f), 1.40 + .62 * np.sin(f)])], 1), k, (x0, 0, 1.4)) for x0, x1, k in ((-.3, 1.0, TURKUS), (1.0, 1.12, ZLOTO), (1.12, 2.1, TURKUS))]; q = np.column_stack([0 * f + 2.1, .62 * np.cos(f), 1.40 + .62 * np.sin(f)]); b.sciana(q[:-1], MORSKA, (1, 0, 0)); b.obrot([(.16, 1.95, ZLOTO), (.14, 2.6, ZLOTO), (.27, 2.95, ZLOTO), (.10, 2.95, None)], (1.65, 0), 8); b.obrot([(.24, 1.96, ZLOTO), (.22, 2.2, ZLOTO), (.02, 2.35, None)], (.6, 0), 8); b.obrot([(.0, 1.28, LAMPA), (.2, 1.30, LAMPA), (.2, 1.5, LAMPA), (0, 1.52, None)], (2.12, 0), 8)
        b.pudlo(-2.3, -.3, -.9, .9, .78, 1.55, TURKUS); [b.pudlo(x - .06, x + .06, y - .06, y + .06, 1.55, 2.55, BIEL) for x in (-2.2, -.4) for y in (-.82, .82)]; b.pudlo(-2.55, -.1, -1.05, 1.05, 2.55, 2.66, BIEL); b.pudlo(-2.45, -.2, -.95, .95, 2.66, 2.74, KORAL); _osoba(b, -1.3, 0, 1.45, MORSKA, g); [_kolo(b, x, zn * .92, r, .18, zn) for x, r in ((-1.6, .52), (.5, .38), (1.6, .38)) for zn in (-1, 1)]; [b.pudlo(2.3, 2.42, y - .13, y + .13, .72, .92, LAMPA) for y in (-.6, .6)]; return b
    b.pudlo(-2.6, 2.6, -.95, .95, .40, .56, GRAFIT); b.pudlo(-2.6, 2.6, -1.0, 1.0, .56, .64, ZLOTO); [b.pudlo(x0, x1, -.95, .95, .64, 1.12, k) for x0, x1, k in ((-2.6, -2.5, KORAL), (2.5, 2.6, KORAL))]
    for y in (-.98, .98): b.pudlo(-2.6, 2.6, y - .03, y + .03, .64, .98, KORAL if i == 1 else SZAFRAN)
    for x in (-1.75, -.55, .65, 1.85): b.pudlo(x - .22, x + .22, -.88, .88, .64, 1.02, DREWNO); b.pudlo(x - .28, x - .20, -.88, .88, 1.02, 1.55, DREWNO); [_osoba(b, x, y, 1.02, (*KWIATY, PLOTNO, TURKUS, MORSKA)[int(g.integers(8))], g) for y in (-.58, 0, .58) if g.random() < .82]
    [b.pudlo(x - .035, x + .035, y - .035, y + .035, .64, 2.35, BIEL) for x in (-2.5, 0, 2.5) for y in (-.93, .93)]; b.markiza([(-2.8, 1.12, 2.38), (2.8, 1.12, 2.38), (2.8, -1.12, 2.38), (-2.8, -1.12, 2.38)], PLOTNO, KORAL if i == 1 else SZAFRAN, 10, .22); b.pudlo(-2.7, 2.7, -.04, .04, 2.22, 2.28, CIEPLA); [_kolo(b, x, zn * .92, .30, .16, zn) for x in (-1.7, 1.7) for zn in (-1, 1)]; b.rura([(2.6, 0, .5), (3.3, 0, .5)], .05, GRAFIT, 4); return b


def czesci():
    w = {}
    for i in range(3): w[f'palma_{i}'] = cz(f'Palma z bliska {i + 1}', palma(i), (95, 300, 700), palma(i, 1), palma(i, 2), ao=True, lampa=.85)
    w['latarnia_b'] = cz('Latarnia promenady', latarnia(), (90, 420, 2600))
    for i in range(3): w[f'donica_{i}'] = cz('Donica z ławką', donica(i), (80, 300, 1100), lampa=1.0); w[f'rabata_{i}'] = cz('Rabata', rabata(i), (80, 340, 1500), lampa=1.0); w[f'stragan_b{i}'] = cz('Kiosk', stragan(i), (120, 460, 1900)); w[f'food_truck_{i}'] = cz('Food truck', food_truck(i), (130, 500, 2000)); w[f'stolik_{i}'] = cz('Stolik kawiarni', stolik(i), (90, 300, 1100), lampa=1.0); w[f'maszt_{i}'] = cz('Maszt z proporcem', maszt(i), (110, 460, 1800), lampa=1.0); w[f'auto_b{i}'] = cz('Kabriolet', auto(i), (90, 320, 1400), lampa=1.0)
    w['lawka'] = cz('Ławka', lawka(), (70, 240, 600), lampa=1.0); w['fontanna_0'] = cz('Fontanna', fontanna(0), (170, 700, 3200)); w['fontanna_1'] = cz('Fontanna z muszlą', fontanna(1), (240, 1000, 5000)); w['namiot_0'] = cz('Bar plażowy', namiot(0), (190, 800, 4200)); w['namiot_1'] = cz('Namiot', namiot(1), (190, 800, 4200)); w['ratownik'] = cz('Wieża ratownika', wieza_ratownika(), (120, 480, 1800), lampa=1.0); w['siatkowka'] = cz('Boisko do siatkówki', siatkowka(), (110, 380, 1200), lampa=1.0)
    w['altana'] = cz('Altana', altana(), (150, 600, 2600)); w['zywoplot_0'] = cz('Żywopłot', zywoplot(0), (80, 320, 1300), lampa=1.0); w['zywoplot_1'] = cz('Kula z zieleni', zywoplot(1), (80, 300, 1200), lampa=1.0); w['meleks'] = cz('Wózek promenady', meleks(), (80, 300, 1200), lampa=1.0); w['kolejka_0'] = cz('Kolejka alejowa: lokomotywka', kolejka(0), (110, 380, 1800), lampa=1.0); w['kolejka_1'] = cz('Kolejka alejowa: wagonik koralowy', kolejka(1), (110, 380, 1800), lampa=1.0); w['kolejka_2'] = cz('Kolejka alejowa: wagonik żółty', kolejka(2), (110, 380, 1800), lampa=1.0); return w
