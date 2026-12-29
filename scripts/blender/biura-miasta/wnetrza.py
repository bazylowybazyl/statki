# -*- coding: utf-8 -*-
# BIURA TERRA NOVY: wnętrza i dachy modeli do gry. Szkło jest prawdziwą szybą (rola `szyba` umowy tn-1), a za nim stoją biurka
# z ekranami, ludzie, salki i lampy. Światło nocą liczy się z lamp, które się palą (`rysik.doswietl`), więc biuro ma ciemne
# i jasne sale zamiast malowanych okien. Przepis powierzchni, ludzi i zieleni: `scripts/blender/galerie-miasta/rysik.py`.
import math, os, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'galerie-miasta'))
from rysik import *          # noqa: E402,F401,F403
from rysik import Rysik, TAU, mnoz, miesz          # noqa: E402

GORA, DOL = (0, 0, 1), (0, 0, -1)
SCIANA = (.74, .69, .60); SUFIT = (.66, .63, .57); DESKA, DESKA2 = (.56, .36, .19), (.47, .29, .145); WYKLAD, WYKLAD2 = (.27, .33, .36), (.23, .285, .32); LASTRYKO, LASTRYKO2 = (.66, .61, .52), (.59, .54, .455)
BLAT = (.80, .74, .63); EKRAN = (.30, .62, .95); PANELE = ((.05, .40, .38), (.72, .20, .08), (.76, .40, .06), (.10, .20, .38), (.42, .15, .34))
DACH = (.70, .67, .60)


class Biuro(Rysik):
    def __init__(self, S, los, daleka=False):
        super().__init__(S, los, daleka); self.sale = []; self.osob = 0

    # ---------------------------------------------------------------- sale i światło
    def sala(self, x0, x1, y0, y1, z0, z1, pali=True, krok=3.4, moc=2.6, sufit=True, obrys=None, podloga=None, osw=None):
        """Sala biurowa: podłoga w dwóch tonach, sufit z listwami świetlnymi, lampy tylko gdy `pali`. Zwraca numer strefy światła."""
        m = .04; nr = 100 + len(self.sale); self.sale.append(lambda P: (P[:, 0] > x0 - m) & (P[:, 0] < x1 + m) & (P[:, 1] > y0 - m) & (P[:, 1] < y1 + m) & (P[:, 2] > z0 - m) & (P[:, 2] < z1 + m)); k0, k1 = podloga or (DESKA, DESKA2); n = 1 if self.dal else max(1, int(round((x1 - x0) / 2.4)))
        if obrys: self.f([(*p, z0) for p in obrys], k0, na=GORA)
        else:
            for i in range(n): a, b = x0 + (x1 - x0) * i / n, x0 + (x1 - x0) * (i + 1) / n; self.f(((a, y0, z0), (b, y0, z0), (b, y1, z0), (a, y1, z0)), k0 if i % 2 else k1, na=GORA)
        if sufit: self.f([(*p, z1) for p in (obrys or ((x0, y0), (x1, y0), (x1, y1), (x0, y1)))], SUFIT, na=DOL)
        nx, ny = max(1, int(round((x1 - x0) / krok))), max(1, int(round((y1 - y0) / 4.2)))
        for i in range(nx):
            for j in range(ny):
                x, y = x0 + (x1 - x0) * (i + .5) / nx, y0 + (y1 - y0) * (j + .5) / ny
                if osw and not osw(x, y): continue
                if not self.dal: self.f(((x - .10, y - 1.1, z1 - .04), (x + .10, y - 1.1, z1 - .04), (x + .10, y + 1.1, z1 - .04), (x - .10, y + 1.1, z1 - .04)), JASNE, na=DOL, moc=.34 if pali else 0.0, dzien=.4)
                if pali: self.lampa(x, y, z1 - .3, moc, .6, nr)
        return nr

    def pole(self, P, strefa):
        """Lampa sali świeci w swojej sali, z małym wyciekiem przez szyby; lampy ogólne (0, 1) wszędzie na zewnątrz."""
        if strefa >= 100: return self.sale[strefa - 100](P).astype(float)
        W = np.ones(len(P))
        for s in self.sale: W[s(P)] = 0.0
        return W

    # ---------------------------------------------------------------- szyby
    def szyba(self, q, W, H, n=1, um=None):
        """Tafla prawdziwego szkła: ramy i słupki rysuje materiał z wymiarów (`par`)."""
        self.S.wielokat(q, 'szyba', par=(W, H, float(n)), los=(.1, .1, .5), barwa=(1, 1, 1), **({'um': um} if um else {}))

    def szyby(self, x0, x1, z0, z1, y, tyl=False, krok=5.4, slup=1.8):
        """Szklana ściana wzdłuż x; `tyl` — licem do tyłu."""
        n = 1 if self.dal else max(1, int(round((x1 - x0) / krok)))
        for i in range(n):
            a, b = x0 + (x1 - x0) * i / n, x0 + (x1 - x0) * (i + 1) / n; q = ((b, y, z0), (a, y, z0), (a, y, z1), (b, y, z1)) if tyl else ((a, y, z0), (b, y, z0), (b, y, z1), (a, y, z1)); self.szyba(q, b - a, z1 - z0, max(1, round((b - a) / slup)))

    def szyby_boku(self, y0, y1, z0, z1, x, prawa=True, slup=1.8):
        q = ((x, y0, z0), (x, y1, z0), (x, y1, z1), (x, y0, z1)); self.szyba(q if prawa else (q[1], q[0], q[3], q[2]), y1 - y0, z1 - z0, max(1, round((y1 - y0) / slup)))

    # ---------------------------------------------------------------- wyposażenie
    def osoba(self, x, y, z, kat, los, **kw):
        if self.dal and self.lekkie < 1: return          # przy największych budynkach człowiek z daleka ma mniej niż piksel
        self.osob += 1
        if self.dal and self.osob % 2: return
        self.czlowiek(x, y, z, kat, los, **kw)

    def ekran(self, x, y, z, kat, sz=.62, wy=.36, pali=True):
        c, s = math.cos(kat), math.sin(kat); p, q = (x - s * sz / 2, y + c * sz / 2), (x + s * sz / 2, y - c * sz / 2)
        self.f(((*p, z), (*q, z), (*q, z + wy), (*p, z + wy)), EKRAN, na=(c, s, 0), moc=.16 if pali else .0, dzien=.8); self.f(((*p, z - .02), (*q, z - .02), (*q, z + wy + .02), (*p, z + wy + .02)), GRAFIT, na=(-c, -s, 0))

    def wyspa(self, x, y, z, kat, los, par=2, zajete=.62, pali=True):
        """Wyspa biurek: dwa rzędy po `par` stanowisk twarzą do siebie, między nimi kolorowy panel."""
        with self.S.obrot(kat, x, y, z):
            L = par * 1.55; pan = los.wybor(PANELE)
            if self.dal:
                self.prost(-L / 2, L / 2, -.78, .78, .35, .76, BLAT); self.f(((-L / 2, 0, .76), (L / 2, 0, .76), (L / 2, 0, 1.15), (-L / 2, 0, 1.15)), pan, na=(0, -1, 0)); self.f(((-L / 2, 0, .76), (L / 2, 0, .76), (L / 2, 0, 1.15), (-L / 2, 0, 1.15)), pan, na=(0, 1, 0))
                for i in range(par):
                    if los.szansa(zajete): self.osoba((i + .5) * 1.55 - L / 2, 1.05 * (-1) ** i, 0, 0, los.pod(i), siedzi=True)
                return
            self.prost(-L / 2, L / 2, -.78, .78, .68, .75, BLAT); [self.prost(sx * L / 2 - .04, sx * L / 2 + .04, -.72, .72, 0, .68, BIEL, bez='dg') for sx in (-1, 1)]
            [self.f(((-L / 2, d * .02, .76), (L / 2, d * .02, .76), (L / 2, d * .02, 1.12), (-L / 2, d * .02, 1.12)), pan, na=(0, d, 0)) for d in (-1, 1)]
            for i in range(par):
                for d in (-1, 1):
                    l = los.pod(i, d); px = (i + .5) * 1.55 - L / 2 + l.u(-.08, .08); siedzi = l.szansa(zajete); self.ekran(px, d * .26, .82, d * math.pi / 2, pali=pali and (siedzi or l.szansa(.3)))
                    if siedzi: self.osoba(px, d * 1.12, 0, -d * math.pi / 2, l, siedzi=True)
                    self.krzeslo(px + l.u(-.1, .1), d * (1.18 if siedzi else 1.02), 0, -d * math.pi / 2, l.wybor((GRAFIT, GRAFIT, pan)))
                    if l.szansa(.3): self.prost(px + .45, px + .66, d * .5 - .14, d * .5 + .14, .75, .78 + .12 * l.u(), l.wybor((BIEL, KORAL, MIOD, MORSKI)), bez='d')

    def krzeslo(self, x, y, z, kat, k=GRAFIT):
        with self.S.obrot(kat, x, y, z): self.prost(-.22, .22, -.22, .22, .36, .46, k, bez='dflt'); [self.f(((-.22, -.21, .46), (-.22, .21, .46), (-.27, .21, .94), (-.27, -.21, .94)), k, na=(d, 0, 0)) for d in (-1, 1)]

    def stol(self, x, y, z, kat, los, dl=3.2, sz=1.3, krzesel=6, osob=4, k=DREWNO):
        """Stół narad z krzesłami, ludźmi i laptopami."""
        with self.S.obrot(kat, x, y, z):
            self.prost(-dl / 2, dl / 2, -sz / 2, sz / 2, .68, .76, k)
            if not self.dal: self.prost(-dl * .3, dl * .3, -.12, .12, 0, .68, GRAFIT, bez='dg')
            m = krzesel // 2; kto = los.tasuj(range(krzesel))[:osob]
            for i in range(krzesel):
                d = 1 if i >= m else -1; px = ((i % m) + .5) / m * (dl - .3) - (dl - .3) / 2; l = los.pod('k', i)
                if i in kto: self.osoba(px, d * (sz / 2 + .32), 0, -d * math.pi / 2, l, siedzi=True)
                if self.dal: continue
                self.krzeslo(px, d * (sz / 2 + .40), 0, -d * math.pi / 2, GRAFIT if i % 3 else KORAL)
                if i in kto and i % 2: self.f(((px - .17, d * .28 - .12, .775), (px + .17, d * .28 - .12, .775), (px + .17, d * .28 + .12, .775), (px - .17, d * .28 + .12, .775)), EKRAN, na=GORA, moc=.12, dzien=.7)

    def kanapa(self, x, y, z, kat, k, dl=2.2, los=None, osob=0):
        with self.S.obrot(kat, x, y, z):
            self.prost(-.40, .42, -dl / 2, dl / 2, .10, .44, k)
            if not self.dal: self.prost(-.58, -.40, -dl / 2, dl / 2, .10, .86, mnoz(k, .85)); [self.prost(-.40, .36, s * dl / 2 - .1, s * dl / 2 + .1, .44, .62, mnoz(k, .85)) for s in (-1, 1)]
            for i in range(osob): self.osoba(.02, (i + .5) / osob * (dl - .5) - (dl - .5) / 2, .02, los.u(-.3, .3), los.pod('k', i), siedzi=True)

    def recepcja(self, x, y, z, kat, los, dl=4.0):
        with self.S.obrot(kat, x, y, z):
            self.prost(-.35, .35, -dl / 2, dl / 2, 0, 1.08, BIEL, gora=DREWNO); self.f(((.36, -dl / 2, .15), (.36, dl / 2, .15), (.36, dl / 2, .24), (.36, -dl / 2, .24)), CIEPLE, na=(1, 0, 0), moc=.28, dzien=.4)
            if not self.dal: self.ekran(-.1, -dl * .22, 1.1, math.pi, .5, .3); self.ekran(-.1, dl * .22, 1.1, math.pi, .5, .3)
            for i, s in enumerate((-1, 1)): self.osoba(-.85, s * dl * .22, 0, 0.0, los.pod('r', i))

    def sciana(self, a, b, z0, z1, k=SCIANA, gr=.14):
        """Ścianka działowa od a do b (2D) z grubością."""
        dx, dy = b[0] - a[0], b[1] - a[1]; l = math.sqrt(dx * dx + dy * dy); n = (dy / l * gr / 2, -dx / l * gr / 2); p = lambda q, s: (q[0] + n[0] * s, q[1] + n[1] * s); self.scianka(p(a, 1), p(b, 1), z0, z1, k); self.scianka(p(b, -1), p(a, -1), z0, z1, k)
        if not self.dal: self.scianka(p(b, 1), p(b, -1), z0, z1, k); self.scianka(p(a, -1), p(a, 1), z0, z1, k)

    def regal(self, x0, x1, y, z, los, h=2.2, d=1):
        """Regał z segregatorami przy ścianie, licem w stronę d (±1) osi y."""
        self.prost(x0, x1, min(y, y - d * .34), max(y, y - d * .34), z, z + h, DREWNO)
        if self.dal: return
        n = max(2, int((x1 - x0) / .62))
        for j in range(4):
            for i in range(n):
                a = x0 + (x1 - x0) * i / n; self.f(((a + .05, y + d * .01, z + .12 + j * .52), (a + .52, y + d * .01, z + .12 + j * .52), (a + .52, y + d * .01, z + .12 + j * .52 + los.u(.22, .38)), (a + .05, y + d * .01, z + .12 + j * .52 + .30)), los.wybor((KORAL, MIOD, MORSKI, BIEL, GRANAT, BIEL, SLIWKA)), na=(0, d, 0))

    # ---------------------------------------------------------------- dachy i tarasy
    def deski(self, x0, x1, y0, y1, z, k0=DESKA, k1=DESKA2, krok=1.2):
        n = 1 if self.dal else max(1, int(round((x1 - x0) / krok)))
        for i in range(n): a, b = x0 + (x1 - x0) * i / n, x0 + (x1 - x0) * (i + 1) / n; self.f(((a, y0, z), (b, y0, z), (b, y1, z), (a, y1, z)), k0 if i % 2 else k1, na=GORA)

    def donica(self, x, y, z, los, dl=1.7, sz=.6, kat=0.0, h=.5, kwiat=None):
        with self.S.obrot(kat, x, y, z):
            self.prost(-dl / 2, dl / 2, -sz / 2, sz / 2, 0, h, BIEL, gora=ZIEMIA); n = 1 if self.dal else max(1, int(dl / .85))
            for i in range(n): self.krzew(((i + .5) / n - .5) * dl, 0, h - .04, min(.62, sz * .8) if not self.dal else dl * .4, .5 + .3 * los.u(), los.pod('k', i), lisci=9, kwiat=kwiat)

    def trawnik(self, P, z, h=.45, murek=BIEL, trawa=(.10, .225, .042)):
        """Zielony dach w białym murku: obrys przeciwnie do zegara."""
        n = len(P); I = odsuniety(P, -.28)
        for i in range(n):
            j = (i + 1) % n; self.scianka(P[i], P[j], z, z + h, murek)
            if not self.dal: self.f(((*P[i], z + h), (*P[j], z + h), (*I[j], z + h), (*I[i], z + h)), murek, na=GORA)
        self.f([(*p, z + h - (.0 if self.dal else .10)) for p in (P if self.dal else I)], trawa, na=GORA); return I

    def stolik(self, x, y, z, los, k=None, osob=2):
        """Stolik na tarasie: goście, laptop, parasol w pasy."""
        f = los.u(0, TAU)
        if not self.dal: self.tarcza(x, y, .48, z + .74, 7, BLAT); self.walec(x, y, .05, z, z + .74, 3, GRAFIT)
        for i in range(max(2, osob)):
            a = f + TAU * i / max(2, osob); px, py = x + .86 * math.cos(a), y + .86 * math.sin(a)
            if not self.dal: self.krzeslo(px, py, z, a + math.pi, BIEL)
            if i < osob: self.osoba(px, py, z + .02, a + math.pi, los.pod('g', i), siedzi=True)
        if k:
            n = 6 if self.dal else 8; A = self.kolo(x, y, 1.4, z + 2.3, n, f); s = (x, y, z + 2.9)
            for i in range(n):
                self.f((A[i], A[(i + 1) % n], s), k if i % 2 else (.80, .76, .68), na=GORA)
                if not self.dal: self.f((A[i], A[(i + 1) % n], (x, y, z + 2.72)), mnoz(k if i % 2 else (.80, .76, .68), .8), na=DOL)
            if not self.dal: self.walec(x, y, .035, z, z + 2.7, 3, BIEL)
        self.lampa(x, y, z + 1.9, 2.0, .5, 1)

    def panele(self, x0, x1, y0, y1, z, krok=2.3, pochyl=.55, kat=0.0, sx=0.0, sy=0.0):
        """Rzędy pochylonych paneli słonecznych na dachu."""
        n = max(1, int((y1 - y0) / krok))
        with self.S.obrot(kat, sx, sy, 0):
            for i in range(n):
                y = y0 + (y1 - y0) * i / n; b = y + krok * .74; self.S.wielokat(((x0, y, z + .18), (x1, y, z + .18), (x1, b, z + .18 + pochyl), (x0, b, z + .18 + pochyl)), 'panel-pv', par=(x1 - x0, krok * .84, float(max(1, round((x1 - x0) / 1.1)))), barwa=(1, 1, 1))
                self.S.pt(x0, x1, z, z + .18 + pochyl, b, 'grafit', barwa=(1, 1, 1))

    def zarowka(self, x, y, z, r=.13):
        """Mała ciepła żarówka: ostrosłup w dół i w górę, z daleka tylko górna połowa."""
        A = self.kolo(x, y, r * (1.5 if self.dal else 1), z, 4)
        for i in range(4):
            self.f((A[i], A[(i + 1) % 4], (x, y, z + r * 1.4)), CIEPLE, od=(x, y, z), moc=.52, dzien=.25)
            if not self.dal: self.f((A[i], A[(i + 1) % 4], (x, y, z - r * 1.2)), CIEPLE, od=(x, y, z), moc=.52, dzien=.25)

    def girlanda(self, P, z, co=1.35, zwis=.45, moc=1.0, slupki=None):
        """Sznur żarówek wzdłuż łamanej (2D) na wysokości z, z lekkim zwisem; pod nim ciepłe światło na desce i ludziach."""
        co = co * (2 if self.dal else 1)
        for p, q in zip(P, P[1:]):
            dx, dy = q[0] - p[0], q[1] - p[1]; l = math.sqrt(dx * dx + dy * dy); n = max(1, int(round(l / co)))
            for i in range(n):
                t = (i + .5) / n; x, y, h = p[0] + dx * t, p[1] + dy * t, z - zwis * 4 * t * (1 - t); self.zarowka(x, y, h)
                if self.dal or i % 2 == 0: self.lampa(x, y, h - .1, moc * 2 * (1 if self.dal else 1), .5, 1)
        for x, y in slupki or ():
            if not self.dal: self.prost(x - .045, x + .045, y - .045, y + .045, z - 2.9, z + .1, BIEL, bez='dg')

    def kinkiet(self, x, y, z, h=.8, moc=2.4):
        """Słupek świetlny ogrodu i tarasu."""
        if not self.dal: self.prost(x - .06, x + .06, y - .06, y + .06, z, z + h - .16, GRAFIT, bez='dg')
        self.prost(x - .09, x + .09, y - .09, y + .09, z + h - .16, z + h, JASNE, moc=.34, dzien=.35); self.lampa(x, y, z + h, moc, .4, 1)


def odsuniety(P, d):
    """Obrys przesunięty o d na zewnątrz (ujemne: do środka)."""
    W = []; n = len(P)
    for i in range(n):
        (ax, ay), (bx, by), (cx, cy) = P[i - 1], P[i], P[(i + 1) % n]; u, v = (bx - ax, by - ay), (cx - bx, cy - by); lu, lv = math.hypot(*u) or 1, math.hypot(*v) or 1; x, y = u[1] / lu + v[1] / lv, -u[0] / lu - v[0] / lv; l = math.hypot(x, y) or 1; m = min(1.6, 2 / max(.6, l)); W.append((bx + x / l * m * d, by + y / l * m * d))
    return W
