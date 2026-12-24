# WARSZTAT ŚCIAN dla kotwic i przejścia w tunelu. `Lico` to płaszczyzna ściany z własnymi osiami: u w poziomie, v w pionie, w — przed
# ścianę. Wszystkie wymiary podaje się po ścianie, więc ten sam rysunek stoi na dowolnym boku budowli, także w lustrze.
#   plyta(obrys, w, m, otwory)     płaskie pole z otworami          pas(petla, profil)   gzyms, archiwolta, opaska wzdłuż linii
#   oscieze(petla, w0, w1, m)      ściany otworu                    kostka(…)            bryła na ścianie z fazą
#   okna(u0, u1, v0, v1, w)        szkło w siatce 4,5 × 3,5 m       pole(…)              wnęka z ramą, w środku szkło albo krata
import math
import numpy as np
import warsztat as w
import siatki as R
import zielen as Z
from siatki import K, V3
from barwy import *


def odsun(P, d, domkniety=True):
    """Łamana odsunięta o d w lewo od biegu (dla obrysu przeciwnie do zegara: do środka)."""
    P = np.asarray(P, float); q = np.roll(P, -1, 0) - P; dl = np.linalg.norm(q, axis=1); q = q / np.maximum(dl, 1e-9)[:, None]
    if not domkniety: q[-1] = q[-2]
    a = np.roll(q, 1, 0)
    if not domkniety: a[0] = q[0]
    n0, n1 = np.stack([-a[:, 1], a[:, 0]], 1), np.stack([-q[:, 1], q[:, 0]], 1); s = n0 + n1; return P + s / np.maximum((s * s).sum(1), .5)[:, None] * 2 * np.asarray(d, float).reshape(-1, 1)


def czapka(q, m, kier):
    """Zamknięcie wypukłego końca bryły wachlarzem, licem w stronę `kier`."""
    q = np.asarray(q, float); n = sum(np.cross(q[i] - q[0], q[i + 1] - q[0]) for i in range(1, len(q) - 1)); q = q if n @ kier > 0 else q[::-1]
    R.dodaj(q, [(0, i, i + 1, -1) for i in range(1, len(q) - 1)], K(m), None, 1)


def luk_elipsy(cu, cv, ru, rv, a0=0.0, a1=180.0, n=24):
    """Punkty łuku od kąta a0 do a1 [°], 0 — w stronę +u, 90 — w górę."""
    a = np.radians(np.linspace(a0, a1, n + 1)); return np.stack([cu + ru * np.cos(a), cv + rv * np.sin(a)], 1)


def brama_obrys(u0, u1, v0, vs, rv, n=22):
    """Otwór: pionowe boki od v0 do vs, wyżej pół elipsy o wysokości rv. Bieg przeciwny do zegara."""
    return np.concatenate([[(u0, v0), (u1, v0)], luk_elipsy((u0 + u1) / 2, vs, (u1 - u0) / 2, rv, 0, 180, n)])


class Lico:
    def __init__(self, o, eu, ev, ew=None):
        self.o, self.u, self.v = (np.asarray(q, float) for q in (o, eu, ev)); self.u /= np.linalg.norm(self.u); self.v /= np.linalg.norm(self.v)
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

    def oscieze(self, petla, w0, w1, m, domkniety=True, do_srodka=True, kat=30):
        """Ściana wzdłuż linii od głębokości w0 do w1. m — barwa albo lista barw odcinków; `do_srodka` — widoczna od środka otworu
        (bieg przeciwny do zegara), inaczej od zewnątrz bryły."""
        P = np.asarray(petla, float); n = len(P); k = n if domkniety else n - 1; i = np.arange(k); j = (i + 1) % n; v = np.concatenate([self.p(P, w0), self.p(P, w1)])
        f = np.stack([i, i + n, j + n, j], 1) if (w1 > w0) == do_srodka else np.stack([j, j + n, i + n, i], 1)
        c = K(m) if not isinstance(m, list) else np.array([K(m[q % len(m)]) for q in i]); self._dodaj(v, f, c, kat)

    def pas(self, petla, profil, domkniety=True, kat=24, konce=False, w_prawo=None):
        """Profil [(odsunięcie w lewo od biegu, wysokość nad ścianą, barwa do następnego), …] przeciągnięty wzdłuż linii. Profil idzie od
        prawej do lewej strony biegu; gdy zaczyna i kończy się na tym samym odsunięciu, zwrot podaje `w_prawo` (True — od prawej)."""
        W = [self.p(odsun(petla, d, domkniety), h) for d, h, _ in profil]; P = np.stack(W, 1); a = profil[0][0] < profil[-1][0] if w_prawo is None else w_prawo
        R.siec(P, lambda i, j: K(profil[j][2]), zu=domkniety, kat=kat, odwroc=(not a) != self.lustro)
        if konce and not domkniety:
            for q, k in ((P[0], P[0].mean(0) - P[1].mean(0)), (P[-1], P[-1].mean(0) - P[-2].mean(0))): czapka(q, profil[0][2], k)

    def obrecz(self, petla, w0, w1, h, m, m_sw=None, domkniety=True):
        """Żebro na podniebieniu otworu między głębokościami w0 < w1, wystaje o h do środka; `m_sw` — wstęga światła w jego grzbiecie."""
        s = (w1 - w0) * .3; pr = [(0, w1, m), (h, w1, m)] + ([(h, w1 - s, m_sw), (h, w0 + s, m)] if m_sw else []) + [(h, w0, m), (0, w0, m)]; self.pas(petla, pr, domkniety, 24, False, True)

    def kostka(self, u0, u1, v0, v1, w0, w1, m, faza=0.0, tyl=False):
        g = min(faza, (u1 - u0) * .45, (v1 - v0) * .45, abs(w1 - w0) * .9); war = [(w0, 0), (w1 - g, 0)] + ([(w1, g)] if g else []); v, f = [], []
        for h, q in war: v += [self.p(np.array([a, b]), h)for a, b in ((u0 + q, v0 + q), (u1 - q, v0 + q), (u1 - q, v1 - q), (u0 + q, v1 - q))]
        for i in range(len(war) - 1): f += [(i * 4 + j, i * 4 + (j + 1) % 4, i * 4 + 4 + (j + 1) % 4, i * 4 + 4 + j) for j in range(4)]
        n = len(v); f.append((n - 4, n - 3, n - 2, n - 1))
        if tyl: f.append((3, 2, 1, 0))
        self._dodaj(v, f, K(m))

    def okna(self, u0, u1, v0, v1, w_=.6, m=None):
        """Szkło: na ścianach pionowych materiał sam rysuje lokale 4,5 × 3,5 m."""
        self._dodaj(self.p(np.array([(u0, v0), (u1, v0), (u1, v1), (u0, v1)]), w_), [(0, 1, 2, 3)], K(m or w.glazing), 1)

    def pole(self, u0, u1, v0, v1, gl=5.0, rama=4.0, m=None, m_ramy=None, podz=0, pietra=0, w_=None):
        """Okno w grubej ramie: szkło tuż przed ścianą, rama wystaje o `gl` (albo `w_` = 0, gdy ściana ma w tym miejscu otwór); `podz` —
        słupki co tyle metrów, `pietra` — stropy co tyle metrów."""
        w_ = gl if w_ is None else w_
        q = np.array([(u0, v0), (u1, v0), (u1, v1), (u0, v1)]); mr = m_ramy or KOSC; self.pas(q, [(-rama, min(w_, 0.0), mr), (-rama, w_ + rama * .6, mr), (0, w_ + rama * .6, mr), (0, w_ - gl, mr)][::-1]); self.okna(u0, u1, v0, v1, w_ - gl + .4, m)
        if podz:
            for i in range(1, max(1, round((u1 - u0) / podz))): u = u0 + i * (u1 - u0) / round((u1 - u0) / podz); self.kostka(u - rama * .3, u + rama * .3, v0, v1, w_ - gl, w_ + rama * .2, mr)
        if pietra:
            for i in range(1, max(1, round((v1 - v0) / pietra))): v = v0 + i * (v1 - v0) / round((v1 - v0) / pietra); self.kostka(u0, u1, v - rama * .22, v + rama * .22, w_ - gl, w_ - gl * .35, mr)

    def spoiny(self, u0, u1, v0, v1, du, dv, w_=.4, m=None, gr=.9):
        """Rysunek ciosów: cienkie fugi poziome i pionowe z przesunięciem co drugi rząd."""
        n = max(1, round((v1 - v0) / dv)); k = max(1, round((u1 - u0) / du)); hv, hu = (v1 - v0) / n, (u1 - u0) / k; v, f = [], []
        def q(a, b, c, d): o = len(v); v.extend(self.p(np.array([(a, b), (c, b), (c, d), (a, d)]), w_)); f.append((o, o + 1, o + 2, o + 3))
        for i in range(1, n): q(u0, v0 + i * hv - gr / 2, u1, v0 + i * hv + gr / 2)
        for i in range(n):
            for j in range(1, k + (i % 2)): u = u0 + (j - .5 * (i % 2)) * hu; q(u - gr / 2, v0 + i * hv, u + gr / 2, v0 + (i + 1) * hv)
        if f: self._dodaj(v, f, K(m or GRA), 1)

    def krazek(self, cu, cv, prof, n=36, kat=30):
        """Bryła obrotowa na ścianie: [(promień, wysokość nad ścianą, barwa), …] od brzegu do środka."""
        a = 2 * math.pi * np.arange(n) / n; P = np.array([self.p(np.stack([cu + r * np.cos(a), cv + r * np.sin(a)], 1), h) for r, h, _ in prof]); R.siec(P, lambda i, j: K(prof[i][2]), zv=True, kat=kat, odwroc=not self.lustro)

    def kreska(self, pkt, sz, h, m, w_=0.0, kat=20):
        """Listwa o szerokości sz i wysokości h wzdłuż łamanej na ścianie (litery, promienie godła, żebra)."""
        pkt = np.asarray(pkt, float); self.pas(pkt, [(-sz / 2, w_, m), (-sz / 2, w_ + h, m), (sz / 2, w_ + h, m), (sz / 2, w_, m)], False, kat, True)

    def napis(self, tekst, cu, cv, wys, m, h=None, gr=1.28):
        """Litery z tego samego szablonu co `w.napis`, czytane od przodu ściany także w lustrze (bieg liter odwraca się z osią u)."""
        t = tekst.upper(); s = wys / 10; zn = -1 if self.lustro else 1; adv = 9.0 * s; x = cu - zn * (len(t) - 1) * adv / 2
        for z in t:
            for kr in w.glyph[z]: self.kreska([(x + zn * (a - 3) * s, cv + (b - 5) * s) for a, b in kr], s * gr, h or s * 1.1, m)
            x += zn * adv

    def godlo(self, cu, cv, r, m, tlo, h=1.0, w_=0.0):
        """Znak Terra Novy: tarcza z pierścieniem, promienie i trzy pary skrzydeł (rysunek z `w.znak`)."""
        k = r / 82; g = k * h; self.krazek(cu, cv, [(26 * k, w_, tlo), (26 * k, w_ + 5 * g, tlo), (22 * k, w_ + 6 * g, tlo), (19 * k, w_ + 6 * g, m), (18 * k, w_ + 9 * g, m), (0, w_ + 9 * g, m)], 32)
        for i in range(12):
            a = (i + .5) * math.pi / 6
            if abs(math.sin(a)) < .39: continue
            d = (41 if i % 3 == 0 else 34) * k; self.kreska([(cu + math.cos(a) * 28 * k, cv + math.sin(a) * 28 * k), (cu + math.cos(a) * d, cv + math.sin(a) * d)], 3 * k, 4 * g, m, w_)
        for s in (-1, 1):
            for i in range(3):
                a, b, z = (30 - 2 * i) * k, (82 - i * 13) * k, (10 - i * 11) * k; q = np.array([(a, z), (b - 16 * k, z), (b, z + 12 * k), (a, z + 7 * k)]) * (s, 1) + (cu, cv)
                if s < 0: q = q[::-1]
                self.plyta(q, w_ + 5 * g, m); self.oscieze(q, w_, w_ + 5 * g, m, do_srodka=False)


# ── Ściany prostopadłe do osi i bryły z kondygnacji ──
def czolo(x, kier):
    """Ściana w poprzek toru: u = Y, v = Z, licem w stronę `kier` (+1 — ku +X, −1 — ku −X)."""
    return Lico((x, 0, 0), (0, 1, 0), (0, 0, 1), (kier, 0, 0))


def bok(y, kier, dz=0.0):
    """Ściana wzdłuż toru: u = X, v w górę, licem w stronę `kier` po Y; `dz` — o ile Y zmienia się na metr wysokości (pochylenie)."""
    v = V3(0, dz, 1); v /= np.linalg.norm(v); return Lico((0, y, 0), (1, 0, 0), v, V3(0, kier, -kier * dz))


def bryla_x(obrys, x0, x1, m, m_bok=None, otwory=(), m2=None, przod=True):
    """Przekrój (y, z), przeciwny do zegara, wyciągnięty od x0 do x1: oba lica (`przod` = False — bez lica na x0), boki i ściany otworów."""
    if przod: czolo(x0, -1).plyta(obrys, 0, m, otwory)
    czolo(x1, 1).plyta(obrys, 0, m2 or m, otwory); L = czolo(0, 1); L.oscieze(obrys, x0, x1, m_bok or m, do_srodka=False)
    for o in otwory: L.oscieze(o, x0, x1, m_bok or m)


def bryla_y(obrys, y0, y1, m, m_bok=None):
    """Przekrój (x, z), przeciwny do zegara, wyciągnięty od y0 do y1."""
    bok(y0, -1).plyta(obrys, 0, m); bok(y1, 1).plyta(obrys, 0, m); L = bok(0, -1); L.oscieze(obrys, -y1, -y0, m_bok or m, do_srodka=False)


def plan(x0, x1, y0, y1, sc=0.0):
    """Rzut ze ściętymi narożami, przeciwny do zegara."""
    if sc <= 0: return np.array([(x0, y0), (x1, y0), (x1, y1), (x0, y1)], float)
    return np.array([(x0 + sc, y0), (x1 - sc, y0), (x1, y0 + sc), (x1, y1 - sc), (x1 - sc, y1), (x0 + sc, y1), (x0, y1 - sc), (x0, y0 + sc)], float)


def trzon(p0, z0, p1, z1, m, f=None, gora=None, kat=20):
    """Bryła między rzutami p0 (na z0) i p1 (na z1). Dla każdej ściany woła f(Lico, u0, u1, wysokość, numer): u od środka ściany."""
    n = len(p0); P = np.stack([np.concatenate([p0, np.full((n, 1), z0)], 1), np.concatenate([p1, np.full((n, 1), z1)], 1)], 1)
    R.siec(P, K(m), zu=True, kat=kat)
    if gora is not None: czapka(P[:, 1], gora, V3(0, 0, 1))
    if f:
        for i in range(n):
            a, b, c, d = P[i, 0], P[(i + 1) % n, 0], P[i, 1], P[(i + 1) % n, 1]; sr, sg = (a + b) / 2, (c + d) / 2; u = (b - a) / np.linalg.norm(b - a); v = sg - sr; v = v - (v @ u) * u; h = np.linalg.norm(v); szer = min(np.linalg.norm(b - a), np.linalg.norm(d - c)) / 2
            f(Lico(sr, u, v / h), -szer, szer, h, i)


def gzyms(p, z, wys, wysun, m, m2=None, swiatlo=None):
    """Gzyms dookoła rzutu p: pod okapem opcjonalna wstęga światła."""
    q = lambda d: odsun(p, -d); z3 = lambda r, h: np.concatenate([r, np.full((len(r), 1), h)], 1); W = [(0, 0, m), (wysun * .3, 0, swiatlo or m), (wysun * .45, wys * .25, m), (wysun, wys * .45, m2 or m), (wysun, wys * .85, m), (wysun * .8, wys, m), (0, wys, m)]
    R.siec(np.stack([z3(q(d), z + h) for d, h, _ in W], 1), lambda i, j: K(W[j][2]), zu=True, kat=25)


def porecz(p, z, h=1.3, krok=8.0, m=None, domkniety=True):
    """Barierka 1,3 m: dwa pręty i słupki; z daleka ledwie widoczna linia, z bliska daje skalę człowieka."""
    p = np.asarray(p, float); q = np.roll(p, -1, 0) if domkniety else p[1:]; m = m or SAT; v, f = [], []
    def pasek(a, b, c, d): o = len(v); v.extend((a, b, c, d)); f.append((o, o + 1, o + 2, o + 3))
    for a, b in zip(p, q):
        for g in (.6, h): pasek((*a, z + g - .11), (*b, z + g - .11), (*b, z + g + .11), (*a, z + g + .11))
        n = max(1, int(np.linalg.norm(b - a) // krok)); t = (b - a) / max(np.linalg.norm(b - a), 1e-6) * .12
        for i in range(n): c = a + (b - a) * (i + .5) / n; pasek((*(c - t), z), (*(c + t), z), (*(c + t), z + h), (*(c - t), z + h))
    if f: R.dodaj(v, f, K(m), None, 1)


def drzewa(p, z, ile, r, los, m=None, wys=1.9, mix='park'):
    """Szpaler wzdłuż łamanej p (x, y): korony o promieniu ok. r; w grze gatunki z mieszanki `mix`."""
    p = np.asarray(p, float); d = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))])
    for i in range(ile):
        s = d[-1] * (i + .5 + los.uniform(-.25, .25)) / ile; q = r * los.uniform(.75, 1.25); x, y = np.interp(s, d, p[:, 0]), np.interp(s, d, p[:, 1]); b = los.uniform(.7, 1.25)
        Z.drzewa(x, y, z, q, q * wys * 1.25, mix)
        with Z.bryly(): R.toczenie((x, y, z), (0, 0, 1), [(0, q * .16, w.foliage), (q * .55, q * .2, w.foliage), (q * .75, q * .95, w.foliage), (q * 1.35, q * .8, w.foliage), (q * wys, 0, w.foliage)], K(m or w.foliage, b), 6)


def lustro_x():
    """Odbija w osi X wszystko, co jest w buforze: kotwica zwrócona Struną w drugą stronę."""
    from siatki import B
    R.z_warsztatu(); kol4, kol3 = [3, 2, 1, 0], [2, 1, 0, 3]
    for i in range(len(B.v)):
        v = B.v[i].copy(); v[:, 0] *= -1; B.v[i] = v; f, c, n = B.f[i], B.c[i], B.n[i].copy(); t = f[:, 3] < 0; n[..., 0] *= -1; ff, cc, nn = f.copy(), c.copy(), n.copy()
        ff[~t], cc[~t], nn[~t] = f[~t][:, kol4], c[~t][:, kol4], n[~t][:, kol4]; ff[t], cc[t], nn[t] = f[t][:, kol3], c[t][:, kol3], n[t][:, kol3]; B.f[i], B.c[i], B.n[i] = ff, cc, nn
