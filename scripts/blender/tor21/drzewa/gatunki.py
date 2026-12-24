# DRZEWA TORU · gatunki: pełne drzewa z tysięcy kartek liści, tylko do wypieku obrazków (wypiek.py). Każde ma wysokość 1, stoi w zerze.
# Sylwetka ma być czytelna przy 10–30 pikselach: korona składa się z osobnych kęp z prześwitami, a nie z jednej bryły.
# Kolejność i nazwy GATUNKI są też w koncepcje/trasa/zielen.py (`GATUNKI`): dopisuj na końcu, numer siedzi w danych miejsc.
import math
import numpy as np

pi = math.pi
KORA, KORA_JASNA, KORA_PALMY = (.115, .085, .062), (.62, .60, .55), (.26, .20, .14)


class Drzewo:
    def __init__(self, ziarno): self.los = np.random.default_rng(ziarno); self.v, self.f, self.c, self.n, self.ile = [], [], [], [], 0

    def dodaj(self, v, f, c, n):
        self.v.append(np.asarray(v, float)); self.f.append(np.asarray(f, int) + self.ile); self.c.append(np.broadcast_to(np.asarray(c, float), (len(v), 3))); self.n.append(np.asarray(n, float)); self.ile += len(v)

    def rura(self, p, r, c, k=7):
        """Pień albo konar wzdłuż łamanej p o promieniach r."""
        p, r = np.asarray(p, float), np.asarray(r, float); d = np.gradient(p, axis=0); d /= np.linalg.norm(d, axis=1, keepdims=True) + 1e-9
        a = np.cross(d, (.31, .95, .05)); a /= np.linalg.norm(a, axis=1, keepdims=True) + 1e-9; b = np.cross(d, a); t = np.arange(k) * 2 * pi / k
        n = a[:, None] * np.cos(t)[None, :, None] + b[:, None] * np.sin(t)[None, :, None]; v = p[:, None] + n * r[:, None, None]; m = len(p)
        f = [(i * k + j, i * k + (j + 1) % k, (i + 1) * k + (j + 1) % k, (i + 1) * k + j) for i in range(m - 1) for j in range(k)]
        self.dodaj(v.reshape(-1, 3), f, np.asarray(c) * self.los.uniform(.8, 1.2, (m * k, 1)), n.reshape(-1, 3))

    def kartki(self, s, n, wielk, c, wydl=1.6, pion=0.0):
        """Liście: czworokąty w punktach s o losowym zwrocie zbliżonym do normalnej n."""
        N = len(s); los = self.los; g = n + los.normal(0, .55, (N, 3)); g /= np.linalg.norm(g, axis=1, keepdims=True) + 1e-9
        u = np.cross(g, los.normal(0, 1, (N, 3)) * (1 - pion) + np.array((0, 0, pion))); u /= np.linalg.norm(u, axis=1, keepdims=True) + 1e-9; w = np.cross(g, u); q = (wielk * los.uniform(.65, 1.35, N))[:, None]
        rog = np.stack([s - u * q - w * q * wydl * .25, s - w * q * wydl, s + u * q - w * q * wydl * .25, s + w * q * wydl], 1).reshape(-1, 3)
        self.dodaj(rog, np.arange(4 * N).reshape(-1, 4), np.repeat(c, 4, 0), np.repeat(n, 4, 0))

    def kepa(self, p, r, ile, wielk, barwa, srodek, wys=.62, spod=.35, pion=0.0):
        """Kępa liści: spłaszczona bryła gęsta na wierzchu, pustawa od spodu. Normalna łączy zwrot od środka kępy i od środka korony."""
        los = self.los; d = los.normal(0, 1, (ile, 3)); d /= np.linalg.norm(d, axis=1, keepdims=True); m = (d[:, 2] > -spod) | (los.random(ile) < .3); d = d[m]
        t = los.random(len(d)) ** .42; s = np.asarray(p) + d * t[:, None] * (r, r, r * wys); o = s - srodek; o /= np.linalg.norm(o, axis=1, keepdims=True) + 1e-9
        n = d * .75 + o * .55 + (0, 0, .12); n /= np.linalg.norm(n, axis=1, keepdims=True)
        c = np.asarray(barwa) * los.uniform(.72, 1.28) * (los.uniform(.72, 1.28, (len(d), 1)) * (.74 + .46 * np.clip(d[:, 2:3], -.3, 1) * t[:, None]))
        self.kartki(s, n, wielk, c, 1.6 + 1.2 * pion, pion)

    def konary(self, pien, kepy, r0, c, od=.25):
        """Od pnia do środków kęp: wygięte konary."""
        P = np.asarray(pien, float)
        for k in kepy:
            t = np.clip(self.los.uniform(od, .8) * k[2] / P[-1, 2], .05, .98) * (len(P) - 1); i = int(t); a = P[i] * (1 - t + i) + P[min(i + 1, len(P) - 1)] * (t - i); m = (a + k) / 2 + (0, 0, .03)
            self.rura([a, m, k], [r0 * .5, r0 * .36, r0 * .14], c, 5)

    def wynik(self): return np.concatenate(self.v), np.concatenate(self.f), np.concatenate(self.c), np.concatenate(self.n)


def pien(D, h, r, krzywy=.02, c=KORA, n=7, gora=.45):
    z = np.linspace(0, h, n); a = np.cumsum(D.los.normal(0, krzywy / n ** .5, (n, 2)), 0); a -= a[0]; p = np.column_stack([a, z]); q = np.linspace(1, gora, n); q[0] = 1.5; D.rura(p, r * q, c); return p


def _rozstaw(D, ile, obrys, min_d):
    """Środki kęp w obrysie korony: obrys(los) losuje punkt, kępy odpychają się na min_d."""
    w = []
    for _ in range(4000):
        p = np.asarray(obrys(D.los))
        if all(np.linalg.norm((p - q) * (1, 1, 1.25)) > min_d for q in w): w.append(p)
        if len(w) >= ile: break
    return np.array(w)


def lisciaste(ziarno, zielen, R, zs, zh, kep, rk, ile, wielk, pnia, r_pnia, kora=KORA, krzywy=.03, min_d=None, wys=.62, dol=-.55, kwiat=None, udzial=0.0):
    """Drzewo liściaste: korona wokół (0, 0, zs) o promieniach R i zh z `kep` kęp promienia ok. rk."""
    D = Drzewo(ziarno); P = pien(D, pnia, r_pnia, krzywy, kora); sr = np.array((0, 0, zs - zh * .25))
    def obrys(los):
        d = los.normal(0, 1, 3); d /= np.linalg.norm(d)
        if d[2] < dol: d[2] = -d[2]
        return np.array((0, 0, zs)) + d * los.uniform(.45, .92) ** .6 * np.array((R - rk * .75, R - rk * .75, zh - rk * wys * .8))
    K = _rozstaw(D, kep, obrys, min_d or rk * 1.02); D.konary(P, K, r_pnia, kora)
    for k in K:
        q = rk * D.los.uniform(.72, 1.25); c = np.asarray(zielen) * D.los.uniform((.80, .86, .75), (1.22, 1.12, 1.1)); n = int(ile * (q / rk) ** 2)
        if kwiat is None or udzial < 1: D.kepa(k, q, int(n * (1 if kwiat is None else 1 - udzial)), wielk, c, sr, wys)
        if kwiat is not None: D.kepa(k + (0, 0, q * .06), q * 1.04, int(n * udzial), wielk * .85, np.asarray(kwiat) * D.los.uniform(.86, 1.1), sr, wys)
    return D.wynik()


def kolumna(ziarno, zielen, R, ile, wielk, dol=.06, strzepy=.35, ostrosc=.8):
    """Topola włoska i cyprys: smukła korona ze strzępami pnącymi się w górę."""
    D = Drzewo(ziarno); pien(D, .5, R * .16, .004)
    for k in range(ile):
        z = dol + (1 - dol) * (k + .5) / ile; t = (z - dol) / (1 - dol); q = R * min(1, (t / .16) ** .6) * max(.05, 1 - t ** 2.2) ** ostrosc; a = D.los.uniform(0, 2 * pi); o = q * D.los.uniform(.25, .75); rk = max(.022, q * D.los.uniform(.42, .42 + strzepy))
        D.kepa((o * math.cos(a), o * math.sin(a), min(z, 1 - rk * 1.7)), rk, 190, wielk, np.asarray(zielen) * D.los.uniform(.72, 1.25), (0, 0, z - .1), 1.9, .8, .92)
    return D.wynik()


def swierk(ziarno, zielen, R):
    D = Drzewo(ziarno); pien(D, .97, .017, .004, gora=.12); z = .10
    while z < .95:
        q = R * (1 - (z - .06) / .95) ** .85; n = max(4, int(q * 46)); a0 = D.los.uniform(0, 7)
        for i in range(n):
            a = a0 + (i + D.los.uniform(-.25, .25)) * 2 * pi / n; dl = q * D.los.uniform(.74, 1.14); t = D.los.random(int(60 + 720 * dl)) ** .7; bok = (D.los.random(len(t)) - .5) * .42 * dl * (1.1 - t)
            s = np.column_stack([np.cos(a) * t * dl - np.sin(a) * bok, np.sin(a) * t * dl + np.cos(a) * bok, z - .30 * dl * t + .10 * dl * t ** 3 + D.los.normal(0, .004, len(t))])
            nn = np.column_stack([np.cos(a) * np.full(len(t), .55), np.sin(a) * np.full(len(t), .55), np.full(len(t), .75)]); D.kartki(s, nn, .010, np.asarray(zielen) * D.los.uniform(.75, 1.2) * (.62 + .62 * t[:, None]), 1.9)
        z += .034 + .045 * (1 - z)
    D.kepa((0, 0, .955), .016, 90, .009, zielen, (0, 0, .9), 2.4, .9); return D.wynik()


def pioropusz(D, p, az, wznios, dl, opad, szer, barwa, listkow=46, gr=.012):
    """Liść palmy: oś łukiem w dół i dwa rzędy listków."""
    t = np.linspace(0, 1, listkow); r = dl * (t * math.cos(wznios) + .0); z = dl * (t * math.sin(wznios) - opad * t ** 2.1); os = np.column_stack([r * math.cos(az), r * math.sin(az), z]) + p; bok = np.array((-math.sin(az), math.cos(az), 0)); st = np.gradient(os, axis=0); st /= np.linalg.norm(st, axis=1, keepdims=True)
    for s in (-1, 1):
        L = szer * np.sin(np.clip(t * 1.02 + .10, 0, 1) * pi) ** .6 * D.los.uniform(.8, 1.15, listkow); k = os + bok * s * L[:, None] + st * (L * .55)[:, None] - np.array((0, 0, 1)) * (L * .55)[:, None]
        v = np.stack([os - st * gr * .5, os + st * gr * .5, k + st * gr * .2, k - st * gr * .2], 1).reshape(-1, 3); n = np.repeat(np.cross(st, bok * s) * s * -1 + (0, 0, .35), 4, 0); n[:, 2] = np.abs(n[:, 2]); n += np.repeat((os - p) / dl * .6, 4, 0); n /= np.linalg.norm(n, axis=1, keepdims=True)
        D.dodaj(v, np.arange(len(v)).reshape(-1, 4), np.repeat(np.asarray(barwa) * D.los.uniform(.8, 1.2) * (.68 + .5 * t[:, None]), 4, 0), n)


def palma(ziarno, zielen, hp, r_pnia, lisci, dl, szer, krzywy, wznios=(-.55, 1.35), kora=KORA_PALMY, opad=(.35, .62)):
    D = Drzewo(ziarno); P = pien(D, hp, r_pnia, krzywy, kora, 9, .72); g = P[-1]
    D.kepa(g + (0, 0, .012), r_pnia * 1.7, 60, .012, np.asarray(zielen) * .8, g, 1.5, .9)
    for i in range(lisci):
        t = (i + .5) / lisci; w = wznios[0] + (wznios[1] - wznios[0]) * t ** .8; pioropusz(D, g, i * 2.39996 + D.los.uniform(-.2, .2), w, dl * D.los.uniform(.85, 1.1) * (1 - .18 * t), D.los.uniform(*opad), szer, np.asarray(zielen) * (.74 + .5 * t), 52)
    return D.wynik()


def bananowiec(ziarno, zielen):
    """Kępa wielkich liści: bananowce, strelicje, paprocie u stóp palmiarni."""
    D = Drzewo(ziarno)
    for i in range(24):
        a = i * 2.4; p = np.array((math.cos(a), math.sin(a), 0)) * D.los.uniform(0, .16); w = D.los.uniform(.75, 1.4); dl = D.los.uniform(.62, .98); t = np.linspace(0, 1, 12); r = dl * t * math.cos(w); z = dl * (t * math.sin(w) - .42 * t ** 2.6); az = a + D.los.uniform(-.5, .5)
        os = np.column_stack([r * math.cos(az), r * math.sin(az), np.maximum(z, .02)]) + p; bok = np.array((-math.sin(az), math.cos(az), 0)); sz = .105 * np.sin(np.clip((t - .22) / .78, 0, 1) * pi) ** .55 + .008; c = np.asarray(zielen) * D.los.uniform(.72, 1.3)
        for s in (-1, 1):
            v = np.concatenate([os, os + bok * s * sz[:, None] - np.array((0, 0, 1)) * (sz * .45)[:, None]]); f = [(j, j + 1, 13 + j, 12 + j) for j in range(11)]; st = np.gradient(os, axis=0); n = np.cross(st, bok); n *= np.sign(n[:, 2:3] + 1e-6); n /= np.linalg.norm(n, axis=1, keepdims=True); n2 = n + bok * s * .5 + (os - (0, 0, .2)) * .5; n2 /= np.linalg.norm(n2, axis=1, keepdims=True)
            D.dodaj(v, f, np.concatenate([c * (1.25 + 0 * t[:, None]), c * (.75 + .3 * t[:, None])]), np.concatenate([n2, n2]))
    return D.wynik()


def krzew(ziarno, zielen, R=.72):
    D = Drzewo(ziarno)
    for i in range(17):
        a = i * 2.39996; q = R * math.sqrt((i + .3) / 17) * .78; rk = D.los.uniform(.20, .33); z = (.68 - .50 * (q / R) ** 2) * D.los.uniform(.75, 1.1); D.kepa((q * math.cos(a), q * math.sin(a), max(z, .16)), rk, 330, .030, np.asarray(zielen) * D.los.uniform((.72, .8, .7), (1.3, 1.2, 1.1)), (0, 0, 0), .85, .6)
    return D.wynik()


def zwis(ziarno, zielen):
    """Pnącza przewieszone przez krawędź: pasma różnej długości, u góry gęsta poduszka. Punkt zaczepienia to góra (wysokość 1)."""
    D = Drzewo(ziarno)
    for i in range(15): D.kepa((-.62 + i * .0886, D.los.uniform(-.05, .05), .90), .105, 190, .028, np.asarray(zielen) * D.los.uniform(.85, 1.25), (0, 0, .6), .9, .8)
    for i in range(34):
        x = -.66 + 1.32 * D.los.random(); dl = D.los.uniform(.18, .90) * (1 - .35 * abs(x)); m = int(26 + 190 * dl); t = D.los.random(m) ** .85; sz = .055 * (1 - t * .75); s = np.column_stack([x + D.los.normal(0, 1, m) * sz + .03 * np.sin(t * 5 + i), D.los.normal(0, .035, m), .9 - dl * t]); n = np.column_stack([(s[:, 0] - x) * 9, np.sign(D.los.random(m) - .5) * .9, np.full(m, .45)]); n /= np.linalg.norm(n, axis=1, keepdims=True)
        D.kartki(s, n, .024, np.asarray(zielen) * D.los.uniform(.75, 1.25) * (1.1 - .35 * t[:, None]) * D.los.uniform(.8, 1.2, (m, 1)), 1.4, .6)
    return D.wynik()


def paproc_drzewiasta(ziarno, zielen):
    D = Drzewo(ziarno); P = pien(D, .56, .030, .05, KORA, 7, .9)
    for i in range(22): t = (i + .5) / 22; pioropusz(D, P[-1], i * 2.39996, -.15 + 1.35 * t, .52 * D.los.uniform(.85, 1.1), D.los.uniform(.45, .75), .095, np.asarray(zielen) * (.75 + .5 * t), 40, .013)
    return D.wynik()


Z0, Z_CIEMNA, Z_JASNA, Z_ZIMNA = (.100, .190, .042), (.045, .100, .036), (.170, .270, .058), (.060, .135, .070)
RODZAJE = [                                            # (nazwa, funkcja budująca)
    ('platan', lambda: lisciaste(3, Z0, .47, .585, .40, 30, .152, 560, .0120, .60, .030, dol=-.85, wys=.92, min_d=.150)),
    ('lipa', lambda: lisciaste(8, (.115, .205, .044), .34, .545, .45, 32, .125, 520, .0112, .70, .024, dol=-.95, wys=.95)),
    ('brzoza', lambda: lisciaste(21, Z_JASNA, .25, .61, .40, 30, .080, 190, .0095, .92, .012, KORA_JASNA, .035, .080, 1.30, -.95)),
    ('topola', lambda: kolumna(5, (.090, .175, .045), .125, 46, .0090)),
    ('cyprys', lambda: kolumna(11, Z_CIEMNA, .088, 52, .0075, .03, .15, .62)),
    ('swierk', lambda: swierk(4, (.046, .105, .050), .245)),
    ('pinia', lambda: lisciaste(17, (.062, .135, .040), .47, .80, .19, 26, .125, 560, .0110, .72, .024, (.21, .125, .080), .07, .105, .62, -.25)),
    ('wisnia', lambda: lisciaste(29, (.20, .26, .08), .53, .57, .42, 36, .135, 470, .0115, .50, .026, KORA, .07, None, .85, -.8, (.80, .72, .70), .93)),
    ('kwitnace', lambda: lisciaste(35, Z0, .42, .56, .43, 34, .128, 470, .0115, .55, .024, KORA, .04, None, .92, -.9, (.78, .72, .66), .62)),
    ('palma', lambda: palma(7, (.105, .205, .050), .74, .013, 19, .34, .062, .045, (-.75, 1.25), KORA_PALMY, (.45, .72))),
    ('daktylowiec', lambda: palma(13, (.098, .165, .066), .46, .034, 40, .47, .070, .03, (-.85, 1.45), KORA_PALMY, (.24, .48))),
    ('bananowiec', lambda: bananowiec(6, (.105, .215, .046))),
    ('krzew', lambda: krzew(2, (.092, .180, .042))),
    ('zwis', lambda: zwis(9, (.090, .185, .044))),
    ('dab', lambda: lisciaste(44, (.082, .150, .036), .51, .555, .42, 27, .185, 620, .0125, .52, .038, KORA, .06, .18, .90, -.75)),
    ('paproc', lambda: paproc_drzewiasta(19, (.110, .225, .055))),
]
