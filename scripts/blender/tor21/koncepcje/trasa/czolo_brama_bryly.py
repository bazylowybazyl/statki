# CZOŁO „BRAMA” · barwy i narzędzia. Czoło ma kilkanaście kilometrów wysokości i jest oglądane od frontu, więc prawie wszystko rysuje się
# na płaszczyznach ścian (`Lico`: u w poziomie, v w pionie, w — przed ścianę) i przeciąga profilem wzdłuż łuków. `Lico` pochodzi ze
# struna_bryly.py (własna kopia, bo tamten plik należy do kotwic), reszta jest tylko tutaj.
# Zwrot ścian: gra rysuje jedną stronę ściany. `siec_ku` ustawia go sam według kierunku, w który powierzchnia ma patrzeć, a bryły zamknięte
# (`Lico.kostka`, `slup`, `graniastoslup`) mają go z konstrukcji.
import math
import numpy as np
import warsztat as w
import siatki as R
import zielen
from siatki import K, V3

PORC, KOSC, TYT, GRA, MOS, SZKLO = w.porcelain, w.bone, w.titan, w.graphite, w.brass, w.glazing
# Kamień i mosiądz Akweduktu (te same wartości co „AW • …”): brama ma wyglądać na dalszy ciąg akweduktu, który w nią wrasta.
MARMUR = w.nowy_kolor('Brama • marmur', (.645, .585, .485))
MARMUR2 = w.nowy_kolor('Brama • marmur w klińcach', (.545, .492, .405))
KAMIEN = w.nowy_kolor('Brama • kamień', (.445, .405, .338))
TRAWERTYN = w.nowy_kolor('Brama • trawertyn', (.305, .275, .228))
LUPEK = w.nowy_kolor('Brama • łupek', (.092, .106, .124))
CIEN = w.nowy_kolor('Brama • wnęka', (.030, .037, .046))
GLEBIA = w.nowy_kolor('Brama • głębia uskoków', (.040, .056, .076))       # chłodna, ciemna wnęka bez okien: przerywa jednolity brąz pięter
POSADZKA = w.nowy_kolor('Brama • posadzka tarasów', (.215, .205, .185), .06)
MIEDZ = w.nowy_kolor('Brama • miedź dachów', (.062, .118, .116))
MIEDZ2 = w.nowy_kolor('Brama • miedź ciemna', (.040, .078, .080))          # spatynowane hełmy wież: chłodny akcent nad ciepłym kamieniem
ZAR = w.nowy_kolor('Brama • linia światła', (1.0, .56, .20), .81)
ZAR2 = w.nowy_kolor('Brama • linia światła cicha', (.46, .235, .075), .81)
JASNE = w.nowy_kolor('Brama • iluminacja portali', (1.0, .78, .50), .81)
WNETRZE = w.nowy_kolor('Brama • wnętrze', (.95, .50, .19), .61)
DZIENNE = w.nowy_kolor('Brama • światło dzienne', (.60, .74, .90), .85)
PRAD = w.nowy_kolor('Brama • prąd ringu', (.055, .40, .55), 1.0)            # energia z koryta Akweduktu płynie dalej łękami bramy
POZYCYJNE = w.nowy_kolor('Brama • światło pozycyjne', (1.0, .10, .03), .81)
TRAWA = w.nowy_kolor('Brama • trawa', (.070, .125, .040))
LISCIE = tuple(w.nowy_kolor(f'Brama • korony drzew {i}', b) for i, b in enumerate(((.026, .058, .026), (.040, .078, .030), (.070, .098, .034))))
WODA = w.nowy_kolor('Brama • woda', (.012, .085, .11))
EKRAN = w.nowy_kolor('Brama • ekran zgaszony', (.006, .008, .011))


# ── Siatki ze zwrotem według kierunku ──
def siec_ku(P, barwa, ku, zu=False, zv=False, kat=30.0):
    """Siatka punktów P[u, v, 3] ze ścianami zwróconymi średnio ku `ku`. `barwa`: materiał, albo funkcja (u, v) → materiał."""
    P = np.asarray(P, float); Q = np.concatenate([P, P[:1]], 0) if zu else P; Q = np.concatenate([Q, Q[:, :1]], 1) if zv else Q
    n = np.cross(Q[1:, 1:] - Q[:-1, :-1], Q[:-1, 1:] - Q[1:, :-1]).reshape(-1, 3).sum(0)
    R.siec(P, (lambda i, j: K(barwa(i, j))) if callable(barwa) else K(barwa), zu=zu, zv=zv, kat=kat, odwroc=float(n @ np.asarray(ku, float)) < 0)


def pole(p, m, ku, kat=1.0):
    """Jeden płaski wielokąt wypukły licem ku `ku`."""
    p = np.asarray(p, float); n = sum(np.cross(p[i] - p[0], p[i + 1] - p[0]) for i in range(1, len(p) - 1)); p = p if n @ np.asarray(ku, float) > 0 else p[::-1]
    R.dodaj(p, [(0, i, i + 1, i + 2 if i + 2 < len(p) else -1) for i in range(1, len(p) - 1, 2)], K(m), None, kat)


def wielokat(p, m, ku):
    """Płaski wielokąt dowolny, także wklęsły, licem ku `ku`."""
    from mathutils import Vector
    from mathutils.geometry import tessellate_polygon
    p = np.asarray(p, float); f = []
    for a, b, c in tessellate_polygon([[Vector(q) for q in p]]):
        n = np.cross(p[b] - p[a], p[c] - p[a])
        if np.linalg.norm(n) > 1e-6: f.append((a, b, c, -1) if n @ np.asarray(ku, float) > 0 else (c, b, a, -1))
    if f: R.dodaj(p, f, K(m), None, 1)


def listwa_y(pr, y0, y1, ku=(-1, 0, 0), kat=24.0):
    """Gzyms, belka albo taras wzdłuż czoła: profil [(x, z, barwa do następnego), …] przeciągnięty od y0 do y1."""
    siec_ku([[(x, y, z) for x, z, _ in pr] for y in (y0, y1)], lambda i, j: pr[j][2], ku, kat=kat)


def zaslep_y(pr, y, m, kier, x_tyl=None):
    """Zamknięcie końca gzymsu z `listwa_y` w płaszczyźnie y, licem w stronę `kier` po Y; `x_tyl` — dokąd sięga bryła za profilem."""
    p = [(x, y, z) for x, z, _ in pr]; p += [] if x_tyl is None else [(x_tyl, y, pr[-1][1]), (x_tyl, y, pr[0][1])]; wielokat(p, m, (0, kier, 0))


def graniastoslup(p, z0, z1, m, gora=None, dol=None, kat=20.0):
    """Bryła o rzucie `p` (x, y), przeciwnym do zegara, od z0 do z1; `gora` / `dol` — barwa zamknięć."""
    slup([(p, z0), (p, z1)], m, gora, dol, kat)


def slup(war, m, gora=None, dol=None, kat=20.0):
    """Bryła z warstw [(rzut, z), …] (rzuty z tą samą liczbą punktów, przeciwne do zegara). `m`: materiał albo funkcja (warstwa, bok)."""
    P = np.array([[(x, y, z) for x, y in p] for p, z in war], float); R.siec(P, (lambda i, j: K(m(i, j))) if callable(m) else K(m), zv=True, kat=kat, odwroc=True)
    if gora is not None: wielokat(P[-1], gora, (0, 0, 1))
    if dol is not None: wielokat(P[0], dol, (0, 0, -1))


def odsun(P, d, domkniety=True):
    """Łamana odsunięta o d w lewo od biegu (dla obrysu przeciwnie do zegara: do środka)."""
    P = np.asarray(P, float); q = np.roll(P, -1, 0) - P; dl = np.linalg.norm(q, axis=1); q = q / np.maximum(dl, 1e-9)[:, None]
    if not domkniety: q[-1] = q[-2]
    a = np.roll(q, 1, 0)
    if not domkniety: a[0] = q[0]
    n0, n1 = np.stack([-a[:, 1], a[:, 0]], 1), np.stack([-q[:, 1], q[:, 0]], 1); s = n0 + n1; return P + s / np.maximum((s * s).sum(1), .5)[:, None] * 2 * np.asarray(d, float).reshape(-1, 1)


def plan(x0, x1, y0, y1, sc=0.0):
    """Prostokątny rzut ze ściętymi narożami, przeciwny do zegara."""
    if sc <= 0: return np.array([(x0, y0), (x1, y0), (x1, y1), (x0, y1)], float)
    return np.array([(x0 + sc, y0), (x1 - sc, y0), (x1, y0 + sc), (x1, y1 - sc), (x1 - sc, y1), (x0 + sc, y1), (x0, y1 - sc), (x0, y0 + sc)], float)


def kolo(x, y, r, n=12, faza=.5):
    a = 2 * math.pi * (np.arange(n) + faza) / n; return np.stack([x + r * np.cos(a), y + r * np.sin(a)], 1)


def luk_elipsy(cu, cv, ru, rv, a0=0.0, a1=180.0, n=24):
    a = np.radians(np.linspace(a0, a1, n + 1)); return np.stack([cu + ru * np.cos(a), cv + rv * np.sin(a)], 1)


def nisza(u0, u1, v0, vs, rv, n=10):
    """Otwór: pionowe boki od v0 do vs, wyżej pół elipsy o wysokości rv. Obrys przeciwny do zegara; [1:] + [:1] to linia bez progu."""
    return np.concatenate([[(u0, v0), (u1, v0)], luk_elipsy((u0 + u1) / 2, vs, (u1 - u0) / 2, rv, 0, 180, n)])


def ostroluk(u0, u1, v0, vs, n=6, k=1.0):
    """Otwór z ostrym łukiem: dwa łuki o promieniu k × szerokość."""
    s = u1 - u0; r = k * s; h = math.sqrt(r * r - (r - s / 2) ** 2); a = np.linspace(0, math.atan2(h, r - s / 2), n + 1)
    p = [(u1 - r + r * math.cos(t), vs + r * math.sin(t)) for t in a]; q = [(u0 + r - r * math.cos(t), vs + r * math.sin(t)) for t in a[::-1][1:]]
    return np.array([(u0, v0), (u1, v0), *p, *q], float)


def otwarta(q): return np.concatenate([q[1:], q[:1]])       # obrys otworu jako linia od progu do progu


# ── Płaszczyzna ściany ──
class Lico:
    def __init__(self, o, eu, ev, ew=None):
        self.o, self.u, self.v = (np.asarray(q, float) for q in (o, eu, ev)); self.u = self.u / np.linalg.norm(self.u); self.v = self.v / np.linalg.norm(self.v)
        self.w = np.cross(self.u, self.v) if ew is None else np.asarray(ew, float) / np.linalg.norm(ew); self.lustro = float(np.cross(self.u, self.v) @ self.w) < 0

    def p(self, uv, w_=0.0):
        uv = np.asarray(uv, float); return self.o + uv[..., :1] * self.u + uv[..., 1:2] * self.v + np.asarray(w_, float)[..., None] * self.w

    def _dodaj(self, v, f, c, kat=30):
        f = np.asarray(f, int)
        if self.lustro: f = np.where(f[:, 3:] < 0, np.concatenate([f[:, 2::-1], f[:, 3:]], 1), f[:, ::-1])
        R.dodaj(v, f, c, None, kat)

    def plyta(self, obrys, w_, m, otwory=()):
        """Pole ściany z otworami, licem na zewnątrz (+w)."""
        from mathutils import Vector
        from mathutils.geometry import tessellate_polygon
        petle = [np.asarray(q, float) for q in (obrys, *otwory)]; P = np.concatenate(petle); t = np.array(tessellate_polygon([[Vector((*q, 0)) for q in r] for r in petle]))
        if not len(t): return
        a, b, c = P[t[:, 0]], P[t[:, 1]], P[t[:, 2]]; zle = (b[:, 0] - a[:, 0]) * (c[:, 1] - a[:, 1]) - (b[:, 1] - a[:, 1]) * (c[:, 0] - a[:, 0]) < 0; t[zle] = t[zle][:, ::-1]
        self._dodaj(self.p(P, w_), np.concatenate([t, np.full((len(t), 1), -1)], 1), K(m), 1)

    def prostokat(self, u0, u1, v0, v1, w_, m):
        self._dodaj(self.p(np.array([(u0, v0), (u1, v0), (u1, v1), (u0, v1)]), w_), [(0, 1, 2, 3)], K(m), 1)

    def okna(self, u0, u1, v0, v1, w_=.6, m=None): self.prostokat(u0, u1, v0, v1, w_, m or SZKLO)

    def oscieze(self, petla, w0, w1, m, domkniety=True, do_srodka=True, kat=30):
        """Ściana wzdłuż linii od głębokości w0 do w1; `do_srodka` — widoczna od środka otworu (bieg przeciwny do zegara)."""
        P = np.asarray(petla, float); n = len(P); k = n if domkniety else n - 1; i = np.arange(k); j = (i + 1) % n; v = np.concatenate([self.p(P, w0), self.p(P, w1)])
        f = np.stack([i, i + n, j + n, j], 1) if (w1 > w0) == do_srodka else np.stack([j, j + n, i + n, i], 1)
        c = K(m) if not isinstance(m, list) else np.array([K(m[q % len(m)]) for q in i]); self._dodaj(v, f, c, kat)

    def pas(self, petla, profil, domkniety=True, kat=24, konce=False, w_prawo=None):
        """Profil [(odsunięcie w lewo od biegu, wysokość nad ścianą, barwa do następnego), …] przeciągnięty wzdłuż linii. Barwa może być
        parą: co drugi odcinek linii w drugiej barwie (klińce łuku). Profil zaczynający i kończący się na tym samym odsunięciu podaje
        zwrot przez `w_prawo`."""
        W = [self.p(odsun(petla, d, domkniety), h) for d, h, _ in profil]; P = np.stack(W, 1); a = profil[0][0] < profil[-1][0] if w_prawo is None else w_prawo
        R.siec(P, lambda i, j: K(profil[j][2][i % 2] if isinstance(profil[j][2], tuple) else profil[j][2]), zu=domkniety, kat=kat, odwroc=(not a) != self.lustro)
        if konce and not domkniety:
            for q, k in ((P[0], P[0].mean(0) - P[1].mean(0)), (P[-1], P[-1].mean(0) - P[-2].mean(0))): wielokat(q, konce if not isinstance(konce, bool) else profil[0][2], k)

    def kostka(self, u0, u1, v0, v1, w0, w1, m, faza=0.0, tyl=False, m1=None, bez=''):
        """Bryła na ścianie z fazą; `m1` — inna barwa lica; `bez` — boki pominięte, bo dotyka ich sąsiednia bryła: d(ół), p(rawy), g(óra), l(ewy)."""
        g = min(faza, (u1 - u0) * .45, (v1 - v0) * .45, abs(w1 - w0) * .9); war = [(w0, 0), (w1 - g, 0)] + ([(w1, g)] if g else []); v, f = [], []
        for h, q in war: v += [self.p(np.array([a, b]), h) for a, b in ((u0 + q, v0 + q), (u1 - q, v0 + q), (u1 - q, v1 - q), (u0 + q, v1 - q))]
        for i in range(len(war) - 1): f += [(i * 4 + j, i * 4 + (j + 1) % 4, i * 4 + 4 + (j + 1) % 4, i * 4 + 4 + j) for j in range(4) if i or 'dpgl'[j] not in bez]
        n = len(v); f.append((n - 4, n - 3, n - 2, n - 1)); c = [K(m)] * (len(f) - 1) + [K(m1 or m)]
        if tyl: f.append((3, 2, 1, 0)); c.append(K(m))
        self._dodaj(v, f, np.array(c))

    def polka(self, u0, u1, v0, v1, w0, w1, m):
        """Strop między żebrami: lico, wierzch i spód bez końców, których nie widać (6 trójkątów zamiast 10)."""
        q = lambda a, b, h: self.p(np.array([a, b]), h); self._dodaj([q(u0, v0, w0), q(u1, v0, w0), q(u1, v0, w1), q(u0, v0, w1), q(u1, v1, w1), q(u0, v1, w1), q(u1, v1, w0), q(u0, v1, w0)], [(0, 1, 2, 3), (3, 2, 4, 5), (5, 4, 6, 7)], K(m), 1)

    def slupek(self, u0, u1, v0, v1, w0, w1, m):
        """Filarek między stropami: lico i dwa boki, bez końców."""
        q = lambda a, b, h: self.p(np.array([a, b]), h); self._dodaj([q(u0, v0, w0), q(u0, v0, w1), q(u0, v1, w1), q(u0, v1, w0), q(u1, v0, w1), q(u1, v1, w1), q(u1, v0, w0), q(u1, v1, w0)], [(0, 1, 2, 3), (1, 4, 5, 2), (4, 6, 7, 5)], K(m), 1)

    def krazek(self, cu, cv, prof, n=36, kat=30):
        """Bryła obrotowa na ścianie: [(promień, wysokość nad ścianą, barwa), …] od brzegu do środka."""
        a = 2 * math.pi * np.arange(n) / n; P = np.array([self.p(np.stack([cu + r * np.cos(a), cv + r * np.sin(a)], 1), h) for r, h, _ in prof]); R.siec(P, lambda i, j: K(prof[i][2]), zv=True, kat=kat, odwroc=not self.lustro)

    def kreska(self, pkt, sz, h, m, w_=0.0, kat=20):
        """Listwa o szerokości sz i wysokości h wzdłuż łamanej na ścianie."""
        pkt = np.asarray(pkt, float); self.pas(pkt, [(-sz / 2, w_, m), (-sz / 2, w_ + h, m), (sz / 2, w_ + h, m), (sz / 2, w_, m)], False, kat, True)

    def spoiny(self, u0, u1, v0, v1, du, dv, w_=.4, m=None, gr=5.0):
        """Rysunek ciosów: ciemne fugi poziome i pionowe z przesunięciem co drugi rząd."""
        n = max(1, round((v1 - v0) / dv)); k = max(1, round((u1 - u0) / du)); hv, hu = (v1 - v0) / n, (u1 - u0) / k; v, f = [], []
        def q(a, b, c, d): o = len(v); v.extend(self.p(np.array([(a, b), (c, b), (c, d), (a, d)]), w_)); f.append((o, o + 1, o + 2, o + 3))
        for i in range(1, n): q(u0, v0 + i * hv - gr / 2, u1, v0 + i * hv + gr / 2)
        for i in range(n):
            for j in range(1, k + (i % 2)): u = u0 + (j - .5 * (i % 2)) * hu; q(u - gr / 2, v0 + i * hv, u + gr / 2, v0 + (i + 1) * hv)
        if f: self._dodaj(v, f, K(m or TRAWERTYN), 1)

    def pietra(self, u0, u1, v0, v1, w_, co=70.0, gr=12.0, wys=16.0, m=None, slupy=0, m_okna=None):
        """Przeszklona ściana z ganków: szyba na `w_`, co `co` metrów wystający strop, `slupy` pionowych filarków. Okna 4,5 × 3,5 m rysuje materiał."""
        self.okna(u0, u1, v0, v1, w_, m_okna); n = max(1, round((v1 - v0) / co))
        for i in range(1, n): v = v0 + i * (v1 - v0) / n; self.polka(u0, u1, v - gr / 2, v + gr / 2, w_, wys, m or KAMIEN)
        for i in range(1, slupy + 1): u = u0 + i * (u1 - u0) / (slupy + 1); self.slupek(u - gr * .6, u + gr * .6, v0, v1, w_, wys * 1.4, m or KAMIEN)

    def okno_w_ramie(self, q, rama, wyst, m, m2=None, swiatlo=None, szyba=None):
        """Okno o obrysie `q` (z progiem) na pełnej ścianie: gruba profilowana rama, w jej wnętrzu nitka światła, szyba tuż przed ścianą."""
        self.pas(q, [(-rama, 0, m), (-rama, wyst * .7, m), (-rama * .7, wyst, m), (-rama * .3, wyst, m2 or m), (-rama * .16, wyst * .7, m), (0, wyst * .6, swiatlo or m), (0, 1.2, m)]); self.plyta(q, 1.2, szyba or SZKLO)

    def godlo(self, cu, cv, r, m, tlo, h=1.0, w_=0.0):
        """Znak Terra Novy: tarcza z pierścieniem, promienie i trzy pary skrzydeł (rysunek z `w.znak`)."""
        k = r / 82; g = k * h; self.krazek(cu, cv, [(26 * k, w_, tlo), (26 * k, w_ + 5 * g, tlo), (22 * k, w_ + 6 * g, tlo), (19 * k, w_ + 6 * g, m), (18 * k, w_ + 9 * g, m), (0, w_ + 9 * g, m)], 24)
        for i in range(12):
            a = (i + .5) * math.pi / 6
            if abs(math.sin(a)) < .39: continue
            d = (41 if i % 3 == 0 else 34) * k; self.kreska([(cu + math.cos(a) * 28 * k, cv + math.sin(a) * 28 * k), (cu + math.cos(a) * d, cv + math.sin(a) * d)], 3 * k, 4 * g, m, w_)
        for s in (-1, 1):
            for i in range(3):
                a, b, z = (30 - 2 * i) * k, (82 - i * 13) * k, (10 - i * 11) * k; q = np.array([(a, z), (b - 16 * k, z), (b, z + 12 * k), (a, z + 7 * k)]) * (s, 1) + (cu, cv)
                if s < 0: q = q[::-1]
                self.plyta(q, w_ + 5 * g, m); self.oscieze(q, w_, w_ + 5 * g, m, do_srodka=False)


def przod(x):
    """Ściana czołowa na x: u = Y, v = Z, licem ku nadlatującemu graczowi (−X)."""
    return Lico((x, 0, 0), (0, 1, 0), (0, 0, 1), (-1, 0, 0))


def tyl(x): return Lico((x, 0, 0), (0, 1, 0), (0, 0, 1), (1, 0, 0))


def bok(y, kier): return Lico((0, y, 0), (1, 0, 0), (0, 0, 1), (0, kier, 0))      # ściana wzdłuż toru: u = X, v = Z


def posadzka(z): return Lico((0, 0, z), (1, 0, 0), (0, 1, 0))                      # u = X, v = Y, licem do góry


def trzon(p0, z0, p1, z1, m, f=None, gora=None, kat=20):
    """Bryła między rzutami p0 (na z0) i p1 (na z1). Dla każdej ściany woła f(Lico, u0, u1, wysokość, numer): u od środka ściany."""
    n = len(p0); P = np.stack([np.concatenate([p0, np.full((n, 1), z0)], 1), np.concatenate([p1, np.full((n, 1), z1)], 1)], 1)
    R.siec(P, K(m), zu=True, kat=kat)
    if gora is not None: wielokat(P[:, 1], gora, (0, 0, 1))
    if f:
        for i in range(n):
            a, b, c, d = P[i, 0], P[(i + 1) % n, 0], P[i, 1], P[(i + 1) % n, 1]; sr, sg = (a + b) / 2, (c + d) / 2; u = (b - a) / np.linalg.norm(b - a); v = sg - sr; v = v - (v @ u) * u; h = np.linalg.norm(v); szer = min(np.linalg.norm(b - a), np.linalg.norm(d - c)) / 2
            f(Lico(sr, u, v / h), -szer, szer, h, i)


def gzyms(p, z, wys, wysun, m, m2=None, swiatlo=None):
    """Gzyms dookoła rzutu p: pod okapem opcjonalna wstęga światła."""
    q = lambda d: odsun(p, -d); z3 = lambda r, h: np.concatenate([r, np.full((len(r), 1), h)], 1); W = [(0, 0, m), (wysun * .3, 0, swiatlo or m), (wysun * .45, wys * .25, m), (wysun, wys * .45, m2 or m), (wysun, wys * .85, m), (wysun * .8, wys, m), (0, wys, m)]
    R.siec(np.stack([z3(q(d), z + h) for d, h, _ in W], 1), lambda i, j: K(W[j][2]), zu=True, kat=25)


# ── Zieleń, barierki ──
def gaj(x0, x1, y0, y1, z, ile, r, los, pien=False):
    """Kępy drzew: niskie, nieregularne bryły o 21 trójkątach. Z odległości kamery gry kępa 25–60 m to jeden czytelny punkt zieleni."""
    n = 6; a = 2 * math.pi * np.arange(n) / n; v, f, c, m = [], [], [], []
    for _ in range(ile):
        x, y, q = los.uniform(x0, x1), los.uniform(y0, y1), r * los.uniform(.6, 1.3); h = q * los.uniform(.9, 1.5); o = len(v); fi = los.uniform(0, 1); kk = np.array(K(LISCIE[los.integers(3)])) * (*[los.uniform(.8, 1.25)] * 3, 1); m.append((x, y, z, q, h, kk[0], kk[1], kk[2]))
        for rr, hh in ((.86, .02), (1.0, .42), (.52, .90)): v += [(x + q * rr * los.uniform(.66, 1.22) * math.cos(t + fi), y + q * rr * los.uniform(.66, 1.22) * math.sin(t + fi), z + h * (hh + los.uniform(-.10, .10) * (hh > .1))) for t in a]
        for k in (0, n): f += [(o + k + i, o + k + (i + 1) % n, o + k + n + (i + 1) % n, o + k + n + i) for i in range(n)]
        f += [(o + 2 * n, o + 2 * n + 1, o + 2 * n + 2, o + 2 * n + 3), (o + 2 * n, o + 2 * n + 3, o + 2 * n + 4, o + 2 * n + 5)]; c += [kk] * (2 * n + 2)
    if not f: return
    with zielen.bryly(): R.dodaj(v, f, np.array(c), None, 82)                 # wygładzone: korona, nie kryształ
    _drzewa(np.array(m), x0, x1, y0, y1, los)


def _drzewa(m, x0, x1, y0, y1, los):
    """Prawdziwe drzewa w miejscu kęp: kępa o promieniu 25–60 m to grupa kilku drzew po 12–34 m, a mała (do 16 m) — jedno. Grupa nie
    wychodzi poza pas sadzenia, więc korony nie wiszą za krawędzią donicy."""
    x, y, z, r, h = m[:, :5].T; ile = np.clip(np.round((r / 13.0) ** 1.3), 1, 6).astype(int); k = np.repeat(np.arange(len(m)), ile); n = len(k); rng = np.random.default_rng(int(abs(x[0] * 7 + y[0] * 3 + z[0])) % 99991); a = rng.uniform(0, 2 * math.pi, n); d = np.where(ile[k] > 1, r[k] * .8 * np.sqrt(rng.random(n)), 0)
    px, py = np.clip(x[k] + d * np.cos(a), min(x0, x1), max(x0, x1)), np.clip(y[k] + d * np.sin(a), min(y0, y1), max(y0, y1)); rr = np.clip(r[k] * np.where(ile[k] > 1, rng.uniform(.30, .46, n), .72), 6, 16); hh = np.clip(rr * rng.uniform(1.7, 2.8, n), 13, 36)
    zielen.drzewa(px, py, z[k], rr, hh, 'taras', None, .7)


def szpaler(p, z, krok, r, los):
    """Rząd drzew wzdłuż łamanej (x, y)."""
    p = np.asarray(p, float); d = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))])
    for s in np.arange(krok / 2, d[-1], krok): x, y = np.interp(s, d, p[:, 0]), np.interp(s, d, p[:, 1]); gaj(x, x + .1, y, y + .1, z, 1, r, los)


def bluszcz(L, u0, u1, v, dl, w_, los, krok=34.0):
    """Zieleń zwisająca z krawędzi balkonu na płaszczyźnie `w_` ściany `L`: zwężające się pasma o bardzo nierównej długości, przeplatane."""
    n = max(1, round((u1 - u0) / krok * 1.5)); d = (u1 - u0) / n; v_, f, c = [], [], []
    for i in range(n):
        a = u0 + (i + los.uniform(-.2, .2)) * d; g = dl * (.14 + .86 * los.random() ** 2.4); o = len(v_); b = a + d * los.uniform(1.0, 1.5); m = (a + b) / 2 + d * los.uniform(-.25, .25); s = d * los.uniform(.10, .26)
        v_ += [*L.p(np.array([(max(u0, a), v), (min(u1, b), v), (m + s, v - g), (m - s, v - g * .93)]), w_ + i % 3)]; f.append((o + 3, o + 2, o + 1, o)); c.append(np.array(K(LISCIE[los.integers(3)])) * (*[los.uniform(.7, 1.15)] * 3, 1))
    if not f: return
    with zielen.bryly(): L._dodaj(v_, f, np.array(c), 1)
    # pnącza gry wiszą przed ścianą; na krótkich i wąskich krawędziach wystarcza jeden rząd
    q = L.p(np.array([(u0, v), (u1, v)], float), w_ + 3); zielen.zwisy(q[:, :2], float(q[0, 2]), (min(14, dl * .3), min(44, dl * .75)), krok=min(26, max(14, dl * .22)))


def bezier(p0, p1, p2, p3, n):
    t = np.linspace(0, 1, n + 1)[:, None]; p0, p1, p2, p3 = (np.asarray(q, float) for q in (p0, p1, p2, p3)); return (1 - t) ** 3 * p0 + 3 * t * (1 - t) ** 2 * p1 + 3 * t * t * (1 - t) * p2 + t ** 3 * p3


def barierka(p, z, h=9.0, gr=2.2, m=None):
    """Poręcz krawędzi tarasu jako jeden pas przezroczystości nie wymaga: dwie belki, z daleka cienka jasna nitka."""
    p = np.asarray(p, float)
    for a, b in zip(p, p[1:]):
        n = np.array((b[1] - a[1], a[0] - b[0])); n = n / max(np.linalg.norm(n), 1e-9) * gr / 2
        for g in (h * .5, h):                                                # dwa boki i wierzch: końce i spód dwumetrowej belki nie są znikąd widoczne
            d, e = z + g - gr / 2, z + g + gr / 2; P = [(*(a - n), d), (*(a - n), e), (*(a + n), e), (*(a + n), d), (*(b - n), d), (*(b - n), e), (*(b + n), e), (*(b + n), d)]
            siec_ku([P[:4], P[4:]], m or MOS, (0, 0, 1), kat=1)


def wozek(x, y, z, dl, wzdluz_y=True, m=None):
    """Pojazd obsługi na gzymsie albo tarasie: niskie nadwozie, świecąca kabina, światło z przodu. `dl` — długość."""
    a, b = (dl * .20, dl * .5) if wzdluz_y else (dl * .5, dl * .20); q = lambda k: plan(x - a * k, x + a * k, y - b * k, y + b * k); slup([(q(1), z + dl * .04), (q(1), z + dl * .16), (q(.86), z + dl * .22)], m or PORC, m or PORC); slup([(q(.70), z + dl * .22), (q(.62), z + dl * .33)], WNETRZE, m or PORC)
    d = (0, b * 1.01) if wzdluz_y else (a * 1.01, 0); slup([(plan(x + d[0] - dl * .06, x + d[0] + dl * .06, y + d[1] - dl * .06, y + d[1] + dl * .06), z + dl * .07), (plan(x + d[0] - dl * .06, x + d[0] + dl * .06, y + d[1] - dl * .06, y + d[1] + dl * .06), z + dl * .12)], JASNE)


# ── Lustro w osi Y ──
class odbicie:
    """Wszystko, co dodano w bloku `with odbicie(-1):`, przechodzi na drugą stronę osi lotu, ze zwrotem ścian; `odbicie(1)` nic nie zmienia."""
    def __init__(self, s): self.s = s
    def __enter__(self): R.z_warsztatu(); self.n = len(R.B.v); return self
    def __exit__(self, *_):
        R.z_warsztatu()
        if self.s > 0: return
        B = R.B
        for i in range(self.n, len(B.v)):
            v = B.v[i].copy(); v[:, 1] *= -1; B.v[i] = v; f, c, n = B.f[i], B.c[i], B.n[i].copy(); t = f[:, 3] < 0; n[..., 1] *= -1; ff, cc, nn = f.copy(), c.copy(), n.copy()
            for m, kol in ((~t, [3, 2, 1, 0]), (t, [2, 1, 0, 3])): ff[m], cc[m], nn[m] = f[m][:, kol], c[m][:, kol], n[m][:, kol]
            B.f[i], B.c[i], B.n[i] = ff, cc, nn


class licznik:
    """Ile trójkątów dołożył każdy krok budowy (budżet czoła: 400 tys.)."""
    def __init__(self, nazwa): self.nazwa, self.n = nazwa, R.trojkaty(); self.w = []
    def __call__(self, co): R.z_warsztatu(); t = R.trojkaty(); self.w.append(f'{co} {t - self.n}'); self.n = t
    def koniec(self): print(f'    {self.nazwa}: ' + ', '.join(self.w), flush=True)
