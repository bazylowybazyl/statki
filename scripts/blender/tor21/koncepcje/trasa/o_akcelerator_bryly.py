# BRYŁY PASA FABRYCZNEGO: kopia narzędzi z koncepcji „Akcelerator” (tamta zostaje nietknięta). To, czego nie ma warsztat; wszystko dopisuje do bufora `warsztat` (V, F, M), w metrach.
#   Luk        — bryły wzdłuż krzywej w przekroju YZ (jarzmo C, ramię chwytaka): współrzędne (t wzdłuż, d w głąb, x)
#   uzwojenie  — zwoje miedzi owinięte wokół ramienia Luku
#   rura, rura_x, szyna_x, toczone, loft — przewody, szyny prądowe, izolatory, kadłuby platform
#   uklad      — przekształcenie wszystkiego, co powstało w bloku `with`
import math
import warsztat as w

# ── Barwy: biel osłon w trzech tonach, tytan, miedź uzwojeń i mosiądz okuć (kod 0,17), światło ──
BIEL = w.nowy_kolor('AK · osłona biała', (.77, .755, .715))
BIEL_C = w.nowy_kolor('AK · osłona chłodna', (.58, .61, .63))
KOSC = w.nowy_kolor('AK · osłona kość', (.70, .63, .52))
BIEL_G = w.nowy_kolor('AK · biel gładka', (.75, .735, .70), .06)          # rury i zbiorniki: bez podziału na płyty
POPIEL = w.nowy_kolor('AK · popiel', (.335, .355, .37))
TYTAN = w.nowy_kolor('AK · tytan', (.145, .165, .185))
GRAFIT = w.nowy_kolor('AK · grafit', (.045, .055, .066))
CZERN = w.nowy_kolor('AK · szczelina', (.012, .016, .021))
STAL = w.nowy_kolor('AK · stal szyny', (.44, .48, .51))
MIEDZ = w.nowy_kolor('AK · miedź', (.70, .245, .100), .17)
MIEDZ_C = w.nowy_kolor('AK · miedź w cieniu', (.46, .165, .070), .17)
MOSIADZ = w.nowy_kolor('AK · mosiądz', (.80, .56, .24), .17)
MIEDZ_J = w.nowy_kolor('AK · miedź jasna', (.76, .30, .135), .17)
OKNA = w.glazing
CIEPLE, LISTWA, OPRAWA = w.soft, w.strip, w.polar
BIALE = w.nowy_kolor('AK · biel lamp', (.98, .93, .84), .85)
CZERWONE = w.nowy_kolor('AK · pozycyjne', (1.0, .05, .02), .81)
BURSZTYN = w.nowy_kolor('AK · bursztyn', (1.0, .40, .05), .81)
# Pole w czterech poziomach (kod 1,0 = cyjan świecący); fala dobiera poziom do odległości od platformy.
POLE = [w.nowy_kolor(f'AK · pole {i}', c, 1.0) for i, c in enumerate(((.13, .70, .86), (.055, .40, .52), (.018, .175, .24), (.006, .065, .095)))]


class uklad:
    """Wszystko, co warsztat doda w bloku `with`, przechodzi przez f(x, y, z) → (x, y, z)."""
    def __init__(self, f): self.f = f
    def __enter__(self): self.od = len(w.V)
    def __exit__(self, *_): w.V[self.od:] = [self.f(*p) for p in w.V[self.od:]]


# ── Zwrot ścian ──
def odwroc(f):
    """Te same ściany z przeciwnym zwrotem. Pierwszy wierzchołek zostaje, więc podział na trójkąty się nie zmienia."""
    return [(q[0], *q[:0:-1]) for q in f]


def na_zewnatrz(v, f):
    """Ściany bryły zwrócone na zewnątrz niezależnie od kierunku obiegu profilu (znak objętości względem środka): gra rysuje jedną
    stronę ściany. Działa też dla prostej rury bez denek."""
    n = len(v); s = [sum(p[k] for p in v) / n for k in range(3)]; obj = 0.0
    for q in f:
        a = _wek(s, v[q[0]])
        for i in range(1, len(q) - 1): obj += _skal(a, _krzyz(_wek(s, v[q[i]]), _wek(s, v[q[i + 1]])))
    return odwroc(f) if obj < 0 else f


# ── Podstawowe ──
def pudlo(x0, x1, y0, y1, z0, z1, m, faza=0):
    """Prostopadłościan od–do; faza ścina górne krawędzie. Na pełną długość przęsła bez czół: na styku i tak ich nie widać, a przy kotwicy migotałyby z przegrodą."""
    if x0 <= -946 and x1 >= 946 and not faza: return graniastoslup([(y0, z0), (y1, z0), (y1, z1), (y0, z1)], x0, x1, m)
    w.block((x0 + x1) / 2, (y0 + y1) / 2, z0, x1 - x0, y1 - y0, z1 - z0, m, 0, faza)


def pasek(x0, x1, y, z, sz, wys, m):
    pudlo(x0, x1, y - sz / 2, y + sz / 2, z, z + wys, m)


def graniastoslup(profil, x0, x1, m, faza=0):
    """Wypukły wielokąt (y, z) wyciągnięty wzdłuż X; faza cofa czoła do środka."""
    n = len(profil); sy, sz = sum(p[0] for p in profil) / n, sum(p[1] for p in profil) / n
    r = max(math.hypot(y - sy, z - sz) for y, z in profil)
    war = [(x0, 1), (x1, 1)] if not faza else [(x0, 1 - faza / r), (x0 + faza, 1), (x1 - faza, 1), (x1, 1 - faza / r)]
    v = [(x, sy + (y - sy) * k, sz + (z - sz) * k) for x, k in war for y, z in profil]
    f = [tuple(range(n)), tuple(range(len(v) - 1, len(v) - n - 1, -1))] if x0 > -946 or x1 < 946 else []
    f += [(j * n + i, j * n + n + i, j * n + n + (i + 1) % n, j * n + (i + 1) % n) for j in range(len(war) - 1) for i in range(n)]
    w.emit(v, na_zewnatrz(v, f), m)


def rura_x(y, z, r, x0, x1, m, n=16, ry=None):
    k = [(y + (ry or r) * math.cos(2 * math.pi * (i + .5) / n), z + r * math.sin(2 * math.pi * (i + .5) / n)) for i in range(n)]
    graniastoslup(k, x0, x1, m)


def _wek(a, b): return tuple(q - p for p, q in zip(a, b))
def _norm(a):
    d = math.sqrt(sum(q * q for q in a)) or 1; return tuple(q / d for q in a)
def _krzyz(a, b): return (a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0])
def _skal(a, b): return sum(p * q for p, q in zip(a, b))


def rura(pts, r, m, n=8, przekroj=None, konce=True):
    """Przewód wzdłuż łamanej z płynnymi załamaniami. `przekroj` = (szer, wys) daje szynę prostokątną zamiast okrągłej."""
    t = []
    for i in range(len(pts)):
        a = _norm(_wek(pts[max(0, i - 1)], pts[min(len(pts) - 1, i + 1)])) if 0 < i < len(pts) - 1 else _norm(_wek(pts[0], pts[1]) if i == 0 else _wek(pts[-2], pts[-1]))
        t.append(a)
    u = (0, 0, 1) if abs(t[0][2]) < .9 else (0, 1, 0); v, f = [], []
    ks = [(math.cos(2 * math.pi * (i + .5) / n) * r, math.sin(2 * math.pi * (i + .5) / n) * r) for i in range(n)] if not przekroj else [(a * przekroj[0] / 2, b * przekroj[1] / 2) for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    n = len(ks)
    for i, p in enumerate(pts):
        d = _skal(u, t[i]); u = _norm(tuple(a - d * b for a, b in zip(u, t[i]))); s = _krzyz(t[i], u)
        zal = 1.0
        if 0 < i < len(pts) - 1: zal = 1 / max(.5, math.cos(.5 * math.acos(max(-1, min(1, _skal(_norm(_wek(pts[i - 1], p)), _norm(_wek(p, pts[i + 1]))))))))
        v += [tuple(p[q] + s[q] * a * zal + u[q] * b * zal for q in range(3)) for a, b in ks]
    if konce: f += [tuple(range(n - 1, -1, -1)), tuple(range(len(v) - n, len(v)))]
    f += [(j * n + i, j * n + (i + 1) % n, j * n + n + (i + 1) % n, j * n + n + i) for j in range(len(pts) - 1) for i in range(n)]
    w.emit(v, odwroc(f), m)                                                   # przekrój obiega oś w lewo, więc ściany wyżej patrzą do środka


def wygladz(pts, r, k=3):
    """Zaokrągla załamania łamanej promieniem r (k odcinków na łuk)."""
    wyn = [pts[0]]
    for a, b, c in zip(pts, pts[1:], pts[2:]):
        d1, d2 = math.dist(a, b), math.dist(b, c); q = min(r, d1 * .48, d2 * .48)
        p0 = tuple(b[i] + (a[i] - b[i]) * q / d1 for i in range(3)); p1 = tuple(b[i] + (c[i] - b[i]) * q / d2 for i in range(3))
        for j in range(k + 1):
            s = j / k; wyn.append(tuple((1 - s) ** 2 * p0[i] + 2 * s * (1 - s) * b[i] + s * s * p1[i] for i in range(3)))
    return wyn + [pts[-1]]


def toczone(p, os, profil, m, n=10, konce=True):
    """Bryła obrotowa: `profil` = [(droga po osi, promień)], `os` = wektor osi."""
    os = _norm(os); u = _norm(_krzyz(os, (0, 0, 1) if abs(os[2]) < .9 else (0, 1, 0))); s = _krzyz(os, u); v = []
    for d, r in profil:
        v += [tuple(p[q] + os[q] * d + (u[q] * math.cos(a) + s[q] * math.sin(a)) * r for q in range(3)) for a in [2 * math.pi * (i + .5) / n for i in range(n)]]
    f = [tuple(range(n - 1, -1, -1)), tuple(range(len(v) - n, len(v)))] if konce else []
    f += [(j * n + i, j * n + (i + 1) % n, j * n + n + (i + 1) % n, j * n + n + i) for j in range(len(profil) - 1) for i in range(n)]
    obj = sum((b[0] - a[0]) * (a[1] ** 2 + a[1] * b[1] + b[1] ** 2) for a, b in zip(profil, profil[1:]))      # profil od końca osi do początku wywraca bryłę
    w.emit(v, odwroc(f) if obj < 0 else f, m)


def izolator_wn(p, os, dl, r, tarcze=9, n=16):
    """Przepust wysokiego napięcia: szary rdzeń, cienkie ceramiczne talerze naprzemiennie szersze i węższe, okucia z mosiądzu."""
    toczone(p, os, [(0, r * .80), (dl * .05, r * .80), (dl * .05, r * .46), (dl * .95, r * .36), (dl * .95, r * .60), (dl, r * .60)], POPIEL, n)
    o = _norm(os)
    for i in range(tarcze):
        d = dl * (.09 + .84 * i / tarcze); q = r * (1.0 if i % 2 == 0 else .80) * (1 - .18 * i / tarcze)
        toczone(tuple(a + c * d for a, c in zip(p, o)), os, [(0, q * .50), (dl * .012, q), (dl * .022, q), (dl * .050, q * .48)], BIEL, n, False)


def izolator(p, os, dl, r, m=None, zebra=3, n=8):
    """Ceramiczny izolator z żebrami i mosiężnym okuciem."""
    k = [(0, r * .62)]
    for i in range(zebra):
        a = dl * (.08 + .80 * i / zebra); k += [(a, r * .60), (a + dl * .80 / zebra * .55, r)]
    k += [(dl * .90, r * .58), (dl, r * .58)]
    toczone(p, os, k, m or BIEL, n)


def loft(sekcje, m, konce=True):
    """Kadłub z przekrojów: każdy to lista punktów (x, y, z) o tej samej liczbie; czoła mają być wypukłe."""
    n = len(sekcje[0]); v = [p for s in sekcje for p in s]
    f = [tuple(range(n)), tuple(range(len(v) - 1, len(v) - n - 1, -1))] if konce else []
    f += [(j * n + i, j * n + n + i, j * n + n + (i + 1) % n, j * n + (i + 1) % n) for j in range(len(sekcje) - 1) for i in range(n)]
    w.emit(v, na_zewnatrz(v, f), m)


def barierka(x0, x1, y, z, m=None, wys=5.0, krok=24.0, gr=.9):
    """Poręcz pomostu wzdłuż X: dwa pręty i słupki."""
    m = m or STAL
    for h in (.55, 1.0): pudlo(x0, x1, y - gr / 2, y + gr / 2, z + wys * h - gr, z + wys * h, m)
    n = max(1, round((x1 - x0) / krok))
    for i in range(n): x = x0 + (i + .5) * (x1 - x0) / n; pudlo(x - gr / 2, x + gr / 2, y - gr / 2, y + gr / 2, z, z + wys, m)


LEKKI = ((-.5, 0), (-.34, 1), (.34, 1), (.5, 0))         # przekrój zwoju z trzech ścian
OKRAGLY = ((-.5, .25), (-.33, .82), (0, 1.0), (.33, .82), (.5, .25))      # wypukły przewód
TASMA = ((-.5, 1), (.5, 1))                              # sam pasek świecenia


# ── Bryły wzdłuż krzywej w przekroju ──
def _cr(p0, p1, p2, p3, s):
    return tuple(.5 * (2 * b + (c - a) * s + (2 * a - 5 * b + 4 * c - d) * s * s + (3 * b - a - 3 * c + d) * s ** 3) for a, b, c, d in zip(p0, p1, p2, p3))


class Luk:
    """Ramię w przekroju YZ opisane stacjami (y wewn., z wewn., y zewn., z zewn.), wygładzone; t = 0…1 po długości linii środkowej,
    d = 0 na krawędzi wewnętrznej, 1 na zewnętrznej; głębokość można podać parą (d, metry na zewnątrz)."""
    def __init__(self, stacje, gestosc=14):
        s = [stacje[0]] + list(stacje) + [stacje[-1]]; self.tab = []
        for i in range(len(stacje) - 1):
            for j in range(gestosc): self.tab.append(_cr(*s[i:i + 4], j / gestosc))
        self.tab.append(tuple(stacje[-1])); dl = [0.0]
        for a, b in zip(self.tab, self.tab[1:]): dl.append(dl[-1] + math.hypot((a[0] + a[2] - b[0] - b[2]) / 2, (a[1] + a[3] - b[1] - b[3]) / 2))
        self.dl = dl[-1]; self.t = [q / self.dl for q in dl]

    def _st(self, t):
        t = max(0.0, min(1.0, t)); i = 0; lo, hi = 0, len(self.t) - 1
        while hi - lo > 1:
            i = (lo + hi) // 2
            if self.t[i] <= t: lo = i
            else: hi = i
        k = (t - self.t[lo]) / max(1e-9, self.t[hi] - self.t[lo]); a, b = self.tab[lo], self.tab[hi]
        return tuple(p + (q - p) * k for p, q in zip(a, b))

    def p(self, t, d):
        """(y, z); d liczba albo (d, metry)."""
        y0, z0, y1, z1 = self._st(t); d, m = d if isinstance(d, tuple) else (d, 0.0); g = math.hypot(y1 - y0, z1 - z0); k = d + m / g
        return y0 + (y1 - y0) * k, z0 + (z1 - z0) * k

    def grubosc(self, t): a = self._st(t); return math.hypot(a[2] - a[0], a[3] - a[1])

    def styczna(self, t):
        e = .004; a, b = self.p(t - e, .5), self.p(t + e, .5); d = math.dist(a, b) or 1
        return (b[0] - a[0]) / d, (b[1] - a[1]) / d

    def bryla(self, t0, t1, d0, d1, x0, x1, m, n=None, faza=0.0, zwez=None, tyl=True, dol=True):
        """Płyta wygięta po krzywej: od t0 do t1, od głębokości d0 do d1, od x0 do x1. `faza` ścina krawędzie przy czołach
        ±X. `zwez(t)` — mnożnik szerokości X wokół środka. `tyl` = False — nakładka na czole ramienia: bez ściany w x0 tam, gdzie ta tonie w ramieniu
        (gdzie ramię się zwęża, zostaje między nimi szpara, więc ściana jest). `dol` = False — bez ściany od d0, gdy leży ona na innej bryle."""
        n = n or max(1, round((t1 - t0) * self.dl / 170)); xs, dx = (x0 + x1) / 2, abs(x1 - x0) / 2; v, f = [], []
        war = [(-1, 0)] + ([(-1, 1), (1, 1)] if faza else []) + [(1, 0)]       # (strona, czy pełny przekrój)
        def przes(d, m_): return (d[0], d[1] + m_) if isinstance(d, tuple) else (d, m_)
        for i in range(n + 1):
            t = t0 + (t1 - t0) * i / n; k = zwez(t) if zwez else 1.0
            for s, pelny in war:
                q = faza if faza and not pelny else 0
                a, b = self.p(t, przes(d0, q)), self.p(t, przes(d1, -q)); x = xs + s * (dx * k - (faza if pelny else 0))
                v += [(x, *a), (x, *b)]
        L = len(war); S = 2 * L
        for i in range(n):
            o = i * S
            for j in range(L - 1):
                a, b = o + 2 * j, o + 2 * j + 2
                f += ([(a, a + S, b + S, b)] if dol else []) + [(a + 1, b + 1, b + 1 + S, a + 1 + S)]      # wewnętrzna, zewnętrzna
            schowane = not tyl and zwez and min(zwez(t0 + (t1 - t0) * q / n) for q in (i, i + 1)) > .995
            if not (schowane and x0 < x1): f.append((o, o + 1, o + 1 + S, o + S))                       # czoło −X
            if not (schowane and x0 > x1): f.append((o + S - 2, o + S - 2 + S, o + S - 1 + S, o + S - 1))      # czoło +X
        for o, odw in ((0, False), (n * S, True)):
            for j in range(L - 1): q = (o + 2 * j, o + 2 * j + 2, o + 2 * j + 3, o + 2 * j + 1); f.append(q[::-1] if odw else q)
        w.emit(v, na_zewnatrz(v, f), m)                                       # zwrot zależy od tego, w którą stronę biegnie ramię

    def sciezka(self, t0, t1, d, x, n=16):
        return [(x, *self.p(t0 + (t1 - t0) * i / n, d)) for i in range(n + 1)]

    def zwoj(self, t, hx, wew, zew, szer, grub, m, r=None, nr=3, zwez=None, x0=0.0, prof=None, dno=False):
        """Jeden zwój wokół ramienia w punkcie t: pętla w płaszczyźnie (X, głębokość) z zaokrąglonymi rogami i wypukłym grzbietem.
        `wew`, `zew` — odsunięcie od krawędzi ramienia [m]; `dno` — też ściana od strony ramienia, gdy zwój stoi przed nim z odstępem."""
        y0, z0 = self.p(t, (0, -wew)); y1, z1 = self.p(t, (1, zew)); g = math.hypot(y1 - y0, z1 - z0); ny, nz = (y1 - y0) / g, (z1 - z0) / g
        ty, tz = self.styczna(t); hx = hx * (zwez(t) if zwez else 1); r = r or min(hx, g / 2) * .35
        obr = []                                                               # (x, głębokość, kierunek na zewnątrz)
        for cx, cg, a0 in ((hx - r, g - r, 0), (-hx + r, g - r, 90), (-hx + r, r, 180), (hx - r, r, 270)):
            for j in range(nr + 1): a = math.radians(a0 + 90 * j / nr); obr.append((cx, cg, math.cos(a), math.sin(a)))
        prof = prof or ((-.5, 0), (-.5, .55), (-.27, 1), (.27, 1), (.5, .55), (.5, 0)); v, f = [], []
        for cx, cg, a, b in obr:
            for s, h in prof:
                q = r + h * grub; x, gg = cx + a * q, cg + b * q
                v.append((x0 + x, y0 + ny * gg + ty * s * szer, z0 + nz * gg + tz * s * szer))
        k = len(prof); n = len(obr)
        f = [(i * k + j, i * k + j + 1, ((i + 1) % n) * k + j + 1, ((i + 1) % n) * k + j) for i in range(n) for j in range(k - 1)] + ([(i * k + k - 1, i * k, ((i + 1) % n) * k, ((i + 1) % n) * k + k - 1) for i in range(n)] if dno else [])
        w.emit(v, na_zewnatrz(v, f), m)

    def uzwojenie(self, t0, t1, ile, hx, wew, zew, grub, m, wyp=.78, **k):
        """`ile` zwojów równo między t0 i t1; `wyp` — jaką część podziałki zajmuje miedź (reszta to szczeliny, w których świeci pole)."""
        krok = (t1 - t0) / ile
        for i in range(ile): self.zwoj(t0 + (i + .5) * krok, hx, wew, zew, krok * self.dl * wyp, grub, m if i % 3 else MIEDZ_J, **k)


def ku_oku(x0, y0, z0):
    """Napis z warsztatu (lico +Y) obrócony licem ku −X, czyli ku nadlatującemu okrętowi; środek w (x0, y0, z0)."""
    return uklad(lambda x, y, z: (x0 - y, y0 + x, z0 + z))
