# -*- coding: utf-8 -*-
# REZYDENCJE TERRA NOVY: zestaw części. Pokoje z meblami za prawdziwą szybą, białe płyty stropów ze złotą krawędzią, baseny, ogrody,
# cyprysy, fontanny, kolumny i kopuły pałacu oraz własny mur na zbocze.
#
# Podłoga leży na z = 0,12, mur sięga 14 m w dół. Na płaskim gruncie wszystko poniżej z = 0 jest pod ziemią, na stoku widać mur
# i schody od ulicy (uzgodnione z sesją zboczy: pola `podloga` i `wlasnyMur` w katalogu).
import math, os, sys
for _p in ('biura-miasta', 'galerie-miasta'): sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', _p))
from modele2 import *          # noqa: E402,F401,F403
from pietra import Wysoki, POPIEL, POPIEL2, JASNY_DAB, JASNY_DAB2, MGLA, MGLA2          # noqa: E402
from modele import lamana, _strona          # noqa: E402,F401
from skorupa import soczewka, obroc, gesto          # noqa: E402,F401

KAMIEN = (1.10, 1.04, .92); TRAWA = (.10, .225, .042); WODA = (.04, .44, .50); KREMOWY = (.72, .62, .47); PUDROWY = (.62, .40, .33); SZALWIA = (.36, .43, .33); BLEKIT = (.30, .42, .50); MARMUR, MARMUR2 = (.74, .71, .66), (.66, .63, .58)
TKANINY = (KREMOWY, PUDROWY, SZALWIA, BLEKIT, (.66, .62, .55), MIOD)


class Dom(Wysoki):
    # ================================================================ płyty i ściany
    def plyta(self, P, z0, z1, zloto=True, gora='okladzina', spod=.07, bgora=None):
        """Biała płyta stropu po obrysie: boki, wierzch, świecący od dołu spód i złota linia."""
        n = len(P)
        for i in range(n): p, q = P[i], P[(i + 1) % n]; self.S.wielokat(((*p, z0), (*q, z0), (*q, z1), (*p, z1)), 'okladzina', barwa=BIELA)
        self.S.wielokat([(*p, z1) for p in P], gora, barwa=bgora or BIELA)
        if spod is not None: self.f([(*p, z0) for p in P], CIEPLE, na=DOL, moc=spod, dzien=.55)
        if zloto and not self.dal: E = odsuniety(P, .025); m = (z0 + z1) / 2; [self.S.wielokat(((*E[i], m - .05), (*E[(i + 1) % n], m - .05), (*E[(i + 1) % n], m + .06), (*E[i], m + .06)), 'zloto') for i in range(n)]

    def kondygnacja(self, x0, x1, y0, y1, z, h, los, pokoje, okap=1.1, r=1.2, pelne='t', cof=.45, zloto=True):
        """Piętro willi: cienka podłoga, szkło dookoła, pokoje na całą głębokość i strop z okapem. `pelne` — białe ściany bez okien
        (f, t, l, p); `pokoje` — [(rodzaj, x od, x do)]. Zwraca wysokość dachu."""
        P = prostokat(x0, x1, y0, y1, r, 1 if self.dal else 4); self.plyta(odsuniety(P, .35), z, z + .24, False, spod=None if z < 1 else .07); a, c = z + .24, z + h - .40; G = gesto(prostokat(x0 + cof, x1 - cof, y0 + cof, y1 - cof, max(.35, r - cof), 1 if self.dal else 3), 5.4 if self.dal else 2.7); n = len(G)
        for i in range(n):
            p, q = G[i], G[(i + 1) % n]; mx, my = (p[0] + q[0]) / 2, (p[1] + q[1]) / 2; W = math.dist(p, q); bok = 'f' if my < y0 + cof + .02 else 't' if my > y1 - cof - .02 else 'l' if mx < x0 + cof + .02 else 'p' if mx > x1 - cof - .02 else '-'
            if bok in pelne or (bok == '-' and 't' in pelne and my > (y0 + y1) / 2): self.S.wielokat(((*p, a), (*q, a), (*q, c), (*p, c)), 'okladzina', barwa=BIELA)          # zaokrąglony tylny narożnik też pełny
            else: self.szyba(((*p, a), (*q, a), (*q, c), (*p, c)), W, c - a, max(1, round(W / 1.5)))
        for i, (rodz, u, v) in enumerate(pokoje): self.pokoj_domu(rodz, u, v, y0 + cof + .08, y1 - cof - .06, a, c, los.pod('pok', i), lewa=i > 0)
        if 't' in pelne: self.tyl_domu(x1 - cof - .7, x0 + cof + .7, y1 - cof, a, c, los.pod('tyl'), z < 1)
        for s, x in ((-1, x0 + cof), (1, x1 - cof)):
            if 'lp'[s > 0] in pelne: self.okna_muru(*((x, y1 - cof - .8), (x, y0 + cof + .8))[::1 if s < 0 else -1], a + .95, c - .55, los.pod('bok', s), 3.0, 1.6, False)
        self.plyta(odsuniety(P, okap), z + h - .40, z + h, zloto); return z + h

    def tyl_domu(self, xa, xb, y, z0, z1, los, parter=False):
        """Ściana od podwórza (lico w +Y, od xa do xb): szerokie okna, na parterze tylne drzwi pod daszkiem i dwie donice."""
        self.okna_muru((xa, y), (xb, y), z0 + .95, z1 - .50, los, 3.6, 2.3, False)
        if parter:
            x = xa + (xb - xa) * .5; m = max(1, int((abs(xb - xa) - .8) / 3.6)); x += (1.8 if m % 2 else 0) * (-1 if xb < xa else 1)          # między oknami
            with self.S.lokal(0): self.S.wielokat(((x + .5, y + .05, z0), (x - .5, y + .05, z0), (x - .5, y + .05, z0 + 2.25), (x + .5, y + .05, z0 + 2.25)), 'drzwi', par=(1.0, 2.25, 1.0), barwa=RAMA)
            self.prost(x - .9, x + .9, y, y + .85, z0 + 2.45, z0 + 2.6, BIEL, bez=''); self.lampa(x, y + .5, z0 + 2.3, 2.4, .5, 1); [self.donica(x + d * 1.25, y + .62, .12, los.pod('do', d), .9, .5, 0.0, .5, KORAL) for d in (-1, 1)]

    def owal_domu(self, cx, cy, A, B, z, h, los, pokoje, n, okap=1.0):
        """Piętro o rzucie owalu: szkło od frontu i po bokach, z tyłu biała ściana."""
        P = owal(cx, cy, A, B, n); self.plyta(odsuniety(P, .30), z, z + .24, False, spod=None if z < 1 else .07); a, c = z + .24, z + h - .40; G = owal(cx, cy, A - .45, B - .45, n); e = lambda x: (B - .6) * math.sqrt(max(0.0, 1 - ((x - cx) / (A - .5)) ** 2))
        for i in range(n):
            p, q = G[i], G[(i + 1) % n]; W = math.dist(p, q)
            if (p[1] + q[1]) / 2 > cy + B * .52:
                self.S.wielokat(((*p, a), (*q, a), (*q, c), (*p, c)), 'okladzina', barwa=BIELA)
                if W > 1.1 and i % 3: self.okna_muru(p, q, a + .95, c - .50, los.pod('ot', i), 9.0, W * .74, False)
            else: self.szyba(((*p, a), (*q, a), (*q, c), (*p, c)), W, c - a, 1)
        for i, (rodz, u, v) in enumerate(pokoje): g = min(e(u), e(v)); self.pokoj_domu(rodz, u, v, cy - g, cy + min(g, B * .50), a, c, los.pod('pok', i), lewa=i > 0)
        self.plyta(odsuniety(P, okap), z + h - .40, z + h); return z + h

    def w_owalu(self, cx, cy, A, B, cx2, cy2, A2, B2, z, los):
        """Ogród na dachu dolnego owalu, w miejscu odsłoniętym przez mniejsze piętro, i balustrada od frontu."""
        xs = cx2 - A2 - .5; n = 10 if self.dal else 26; T = [PI - math.acos(max(-1, min(1, (cx - xs) / A))) + 2 * math.acos(max(-1, min(1, (cx - xs) / A))) * i / n for i in range(n + 1)]; P = [(cx + (A - .4) * math.cos(a), cy + (B - .4) * math.sin(a)) for a in T]; self.trawnik(P, z, .42); x0 = min(p[0] for p in P)
        [self.drzewo(x0 + (xs - x0) * u, cy + v, z + .3, los.pod('h', i).u(3.8, 4.8), 1.5, los.pod('d', i)) for i, (u, v) in enumerate(((.45, -1.9), (.62, 1.8), (.82, -.2)))]; [self.krzew(x0 + (xs - x0) * los.u(.35, .92), cy + los.u(-2.8, 2.8), z + .28, .5, .7, los.pod('k', i), lisci=9, kwiat=(KORAL, None, ROZ, MIOD)[i % 4]) for i in range(2 if self.dal else 7)]
        F = [p for p in owal(cx, cy, A + .5, B + .5, 16 if self.dal else 40) if p[1] < cy - .5 and p[0] > xs - .4]; F.sort(key=lambda p: p[0]); self.balustrada(F, z); self.osoba(xs + .8, cy - B + .9, z + .03, -PI / 2, los.pod('o'))

    def pawilon(self, x, y, R, z, pieter, h, los, n):
        """Okrągły pawilon pałacu: szkło między kolumnami, za nim salony. Zwraca wysokość dachu."""
        K, Q = owal(x, y, R, R, n), owal(x, y, R - 2.7, R - 2.7, n)
        for k in range(pieter):
            za = z + k * h; pal = los.pod('pal', k).szansa(.8) or k == 0; t = los.pod('t', k).wybor(TKANINY)
            for i in range(n):
                j = (i + 1) % n; l = los.pod(k, i); O = odsuniety(K, .25); self.pas_stropu(O[i], O[j], K[i], K[j], za - .12 if k else za, za + .72, True, .25, False); self.szyba(((*K[i], za + .72), (*K[j], za + .72), (*K[j], za + h - .12), (*K[i], za + h - .12)), math.dist(K[i], K[j]), h - .84, 1); self.pole_sali(K[i], K[j], Q[i], Q[j], za + .72, za + h - .14, pal, l, MARMUR if (i + k) % 2 else MARMUR2, meble=False, sciana=miesz(SCIANA, t, .4))
                if i % 4 == 0 and not self.dal: a = TAU * (i + .5) / n; r = R - 1.35; m = dict(z=2.0); self.kanapa(x + r * math.cos(a), y + r * math.sin(a), za + .72, a + PI, t, 1.5, l.pod('s'), 1 if pal else 0); self.lampa(x + r * math.cos(a), y + r * math.sin(a), za + h - .7, 2.6 if pal else 0.0, .8, 1)
                if i % 4 == 2: a = TAU * (i + .5) / n; self.osoba(x + (R - 1.0) * math.cos(a), y + (R - 1.0) * math.sin(a), za + .74, a + l.u(-1, 1), l.pod('o'))
        H = z + pieter * h; [self.S.walec((*K[i], z), (*K[i], H), .24, 'okladzina', n=4 if self.dal else 7, czapki='', barwa=BIELA) for i in range(0, n, 2)]; self.plyta(owal(x, y, R + .7, R + .7, n), H - .1, H + .5, gora='dach', bgora=(1.32, 1.28, 1.18)); return H + .5

    def sala_palacowa(self, x0, x1, y0, y1, z0, z1, los):
        """Wielka sala wejściowa: marmurowa szachownica, dywan do schodów, dwa rzędy kolumn, żyrandol i obrazy w złotych ramach."""
        w, xm = x1 - x0, (x0 + x1) / 2; self.sala(x0, x1, y0, y1, z0, z1, True, 4.0, 7.5, podloga=(MARMUR, MARMUR2)); self.scianka((x0, y1), (x1, y1), z0, z1, SCIANA); self.f(((x0 + .02, y0, z0), (x0 + .02, y1, z0), (x0 + .02, y1, z1), (x0 + .02, y0, z1)), SCIANA, na=(1, 0, 0)); self.f(((x1 - .02, y0, z0), (x1 - .02, y1, z0), (x1 - .02, y1, z1), (x1 - .02, y0, z1)), SCIANA, na=(-1, 0, 0))
        self.f(((xm - 1.3, y0 + .3, z0 + .02), (xm + 1.3, y0 + .3, z0 + .02), (xm + 1.3, y1 - 3.4, z0 + .02), (xm - 1.3, y1 - 3.4, z0 + .02)), (.50, .05, .06), na=GORA); m = 4 if self.dal else 10
        for i in range(m): h = 3.2 * (i + 1) / m; self.prost(xm - 2.2, xm + 2.2, y1 - 3.4 + 3.0 * i / m, y1 - 3.4 + 3.0 * (i + 1) / m, z0 + 3.2 * i / m, z0 + h, MARMUR, bez='dtlp' if not self.dal else 'dt'); (self.f(((xm - 1.1, y1 - 3.4 + 3.0 * i / m, z0 + h + .01), (xm + 1.1, y1 - 3.4 + 3.0 * i / m, z0 + h + .01), (xm + 1.1, y1 - 3.4 + 3.0 * (i + 1) / m, z0 + h + .01), (xm - 1.1, y1 - 3.4 + 3.0 * (i + 1) / m, z0 + h + .01)), (.50, .05, .06), na=GORA) if not self.dal else None)
        for s in (-1, 1):
            for i in range(3): self.walec(xm + s * w * .32, y0 + 1.6 + (y1 - y0 - 4.2) * i / 2, .34, z0, z1, 5 if self.dal else 10, MARMUR)
            self.rzezba(xm + s * (w * .5 - 1.3), y0 + 1.8, z0, los.pod('rz', s), 1.5); self.f(((xm + s * w * .33 - 1.1, y1 - .05, z0 + 1.6), (xm + s * w * .33 + 1.1, y1 - .05, z0 + 1.6), (xm + s * w * .33 + 1.1, y1 - .05, z0 + 5.0), (xm + s * w * .33 - 1.1, y1 - .05, z0 + 5.0)), ZLOTO, na=(0, -1, 0), moc=.10); self.f(((xm + s * w * .33 - .9, y1 - .06, z0 + 1.8), (xm + s * w * .33 + .9, y1 - .06, z0 + 1.8), (xm + s * w * .33 + .9, y1 - .06, z0 + 4.8), (xm + s * w * .33 - .9, y1 - .06, z0 + 4.8)), (GRANAT, KORAL)[s > 0], na=(0, -1, 0), moc=.12)
        self.f(((xm - 1.6, y1 - .05, z0 + 4.4), (xm + 1.6, y1 - .05, z0 + 4.4), (xm + 1.6, y1 - .05, z1 - .7), (xm - 1.6, y1 - .05, z1 - .7)), ZLOTO, na=(0, -1, 0), moc=.14); yc = (y0 + y1) / 2 - 1.2          # żyrandol
        for r, h, m in ((1.5, 1.5, 12), (.9, 1.0, 8), (.4, .6, 4)): [self.dal or self.kula(xm + r * math.cos(TAU * i / m), yc + r * math.sin(TAU * i / m), z1 - h, .15, CIEPLE, .55, 4) for i in range(m)]; self.obrecz(xm, yc, r - .06, r + .06, z1 - h - .16, 8 if self.dal else 16, ZLOTO)
        [self.osoba(x0 + w * l.u(.12, .88), y0 + (y1 - y0) * l.u(.12, .55), z0 + .02, l.u(0, TAU), l, idzie=i % 2 == 0) for i, l in enumerate(los.pod('o', q) for q in range(9))]

    # ================================================================ pokoje
    def pokoj_domu(self, rodz, x0, x1, y0, y1, z0, z1, los, lewa=False):
        """Pokój na całą głębokość domu: front ma od strony y0."""
        w, g, xm, ym = x1 - x0, y1 - y0, (x0 + x1) / 2, (y0 + y1) / 2; PODL = {'kuchnia': (MARMUR, MARMUR2), 'spa': (MGLA, MGLA2), 'hol': (MARMUR, MARMUR2), 'garaz': (POPIEL, POPIEL2), 'galeria': (MARMUR, MARMUR2), 'sypialnia': (JASNY_DAB, JASNY_DAB2)}; pal = rodz in ('salon', 'hol', 'bar', 'galeria', 'jadalnia', 'spa') or los.szansa(.72)
        self.sala(x0, x1, y0, y1, z0 + .01, z1, pal, 4.6, 2.7, podloga=PODL.get(rodz, (DESKA, DESKA2))); z = z0 + .02; t = los.wybor(TKANINY); sc = {'spa': miesz(SCIANA, MORSKI, .4), 'biblioteka': DREWNO, 'kuchnia': SCIANA, 'galeria': BIEL}.get(rodz, miesz(SCIANA, t, .35)); self.scianka((x0, y1), (x1, y1), z0, z1, sc)
        if lewa: self.sciana((x0, y0 + .5), (x0, y1), z0, z1)
        O = lambda i, x, y, **k: self.osoba(x, y, z, los.pod('ok', i).u(0, TAU), los.pod('o', i), **k); obraz = lambda x, sz, wy, k, k2: self.dal or [self.f(((x - sz / 2, y1 - .05, z + .95), (x + sz / 2, y1 - .05, z + .95), (x + sz / 2, y1 - .05, z + .95 + wy), (x - sz / 2, y1 - .05, z + .95 + wy)), k, na=(0, -1, 0), moc=.10 if pal else 0.0, dzien=.8), self.f(((x - sz * .22, y1 - .06, z + 1.1), (x + sz * .30, y1 - .06, z + 1.1), (x + sz * .30, y1 - .06, z + .95 + wy * .7), (x - sz * .22, y1 - .06, z + .95 + wy * .7)), k2, na=(0, -1, 0), moc=.10 if pal else 0.0, dzien=.8)]
        dywan = lambda x, y, a, b, k: self.dal or self.f(((x - a, y - b, z + .012), (x + a, y - b, z + .012), (x + a, y + b, z + .012), (x - a, y + b, z + .012)), k, na=GORA)
        def roslina(x, y, H=1.7): self.walec(x, y, .30, z, z + .46, 4 if self.dal else 7, BIEL, czapka=ZIEMIA); self.krzew(x, y, z + .42, .62, H * .75, los.pod('ro', round(x, 1)), lisci=10)
        def kula(x, y, dz=.8): self.dal or self.kula(x, y, z1 - dz, .20, JASNE, .40 if pal else 0.0, 4)
        if rodz == 'salon':
            dywan(xm, ym - .1, min(2.5, w * .4), 1.5, miesz(KREMOWY, t, .3)); self.kanapa(xm - 1.7, ym, z, 0.0, t, 2.5, los.pod('k1'), 2); self.kanapa(xm + 1.7, ym, z, PI, los.wybor(TKANINY), 2.5, los.pod('k2'), 1); self.prost(xm - .55, xm + .55, ym - .6, ym + .6, z, z + .36, DREWNO); self.prost(xm - 1.3, xm + 1.3, y1 - .30, y1 - .04, z, z + 1.0, GRAFIT)
            self.f(((xm - .9, y1 - .31, z + .30), (xm + .9, y1 - .31, z + .30), (xm + .9, y1 - .31, z + .52), (xm - .9, y1 - .31, z + .52)), KORAL, na=(0, -1, 0), moc=.55 if pal else 0.0, dzien=.6); obraz(xm, 2.0, 1.1, KREMOWY, los.wybor((KORAL, MORSKI, MIOD))); roslina(x1 - .7, y0 + .8); kula(xm, ym); O(1, x0 + w * .16, y0 + 1.0)
            if w > 8: self.prost(x0 + .8, x0 + 2.5, ym - .75, ym + .75, z + .55, z + 1.0, GRAFIT, gora=(.10, .10, .11)); self.osoba(x0 + 1.6, ym - 1.25, z, PI / 2, los.pod('pian'), siedzi=True)          # fortepian
        elif rodz == 'jadalnia': self.stol(xm, ym, z, 0.0, los.pod('st'), min(4.4, w - 1.6), 1.25, 8, 5); [kula(xm + d, ym, 1.0) for d in (-1.1, 0, 1.1)]; self.prost(xm - 1.6, xm + 1.6, y1 - .5, y1 - .05, z, z + .82, BIEL, gora=DREWNO); obraz(xm, 2.6, 1.0, t, KREMOWY); roslina(x0 + .7, y1 - .8, 2.0)
        elif rodz == 'kuchnia':
            self.prost(x0 + .3, x1 - .3, y1 - .68, y1 - .05, z, z + .92, BIEL, gora=GRAFIT); self.prost(x0 + .3, x1 - .3, y1 - .42, y1 - .05, z + 1.55, z + 2.35, DREWNO, bez=''); self.f(((x0 + .3, y1 - .07, z + .95), (x1 - .3, y1 - .07, z + .95), (x1 - .3, y1 - .07, z + 1.5), (x0 + .3, y1 - .07, z + 1.5)), JASNE, na=(0, -1, 0), moc=.24 if pal else 0.0, dzien=.6)
            m = min(1.7, w * .3); self.prost(xm - m, xm + m, ym - .75, ym + .30, z, z + .95, BIEL, gora=MARMUR); [self.krzeslo(xm + d * m * .6, ym - 1.15, z + .22, PI / 2, KORAL) for d in (-1, 0, 1)] if not self.dal else None; O(1, xm - .5, ym + .9); O(2, xm + .7, ym - 1.2, siedzi=True); kula(xm - .8, ym - .2, 1.0); kula(xm + .8, ym - .2, 1.0)
        elif rodz == 'sypialnia':
            self.prost(xm - 1.0, xm + 1.0, y1 - 2.5, y1 - .30, z + .10, z + .52, BIEL); self.f(((xm - 1.02, y1 - 2.52, z + .54), (xm + 1.02, y1 - 2.52, z + .54), (xm + 1.02, y1 - 1.25, z + .54), (xm - 1.02, y1 - 1.25, z + .54)), t, na=GORA); self.prost(xm - 1.7, xm + 1.7, y1 - .28, y1 - .06, z, z + 1.35, mnoz(t, .8)); dywan(xm, y1 - 2.6, 1.7, 1.2, KREMOWY)
            if not self.dal: [self.prost(xm + d * .5 - .36, xm + d * .5 + .36, y1 - .85, y1 - .42, z + .52, z + .68, BIEL) for d in (-1, 1)]
            for d in (-1, 1): self.prost(xm + d * 1.4 - .24, xm + d * 1.4 + .24, y1 - .75, y1 - .3, z, z + .5, DREWNO); (self.kula(xm + d * 1.4, y1 - .52, z + .78, .15, CIEPLE, .45 if pal else 0.0, 4) if not self.dal else None)
            self.zaslony(x0, x1, y0 + .22, z, z1 - .04, miesz(BIEL, t, .25)); self.kanapa(x0 + .9, y0 + 1.2, z, .5, los.wybor(TKANINY), 1.1, los.pod('fot'), 1 if pal else 0)
        elif rodz == 'gabinet': self.regal(x0 + .3, x1 - .3, y1 - .06, z, los.pod('reg')); self.prost(xm - 1.0, xm + 1.0, ym - .45, ym + .35, z + .70, z + .78, DREWNO); self.osoba(xm, ym + .85, z, -PI / 2, los.pod('szef'), siedzi=True); (self.ekran(xm, ym, z + .84, PI / 2, .7, .42, pal) if not self.dal else None); self.kula(x1 - .7, y0 + .9, z + .95, .34, ZLOTO, .02, 6); kula(xm, ym)
        elif rodz == 'spa': P = prostokat(xm - min(2.2, w * .32), xm + min(2.2, w * .32), ym - 1.0, ym + 1.3, 0 if self.dal else .5, 3); self.woda(P, z); self.lezak(x0 + .7, y0 + 1.6, z, PI / 2, BIEL, los.pod('l1'), True); self.lezak(x1 - .7, y0 + 1.6, z, PI / 2, BIEL, los.pod('l2')); roslina(x1 - .6, y1 - .8, 2.2); roslina(x0 + .6, y1 - .8, 2.2)
        elif rodz == 'galeria':
            for i in range(max(2, int(w / 2.6))): x = x0 + w * (i + .5) / max(2, int(w / 2.6)); self.rzezba(x, ym + (.5 if i % 2 else -.3), z, los.pod('rz', i), .8); obraz(x, 1.3, 1.3, (KORAL, MORSKI, MIOD, GRANAT)[i % 4], (KREMOWY, BIEL)[i % 2])
            O(1, xm + .9, y0 + 1.2); O(2, xm - 1.1, y0 + 1.5)
        elif rodz == 'biblioteka': self.regal(x0 + .2, x1 - .2, y1 - .06, z, los.pod('reg'), min(2.7, z1 - z - .1)); dywan(xm, ym - .2, 1.6, 1.3, PUDROWY); self.kanapa(xm - 1.1, ym - .2, z, .3, DREWNO, 1.2, los.pod('f1'), 1); self.kanapa(xm + 1.1, ym - .2, z, PI - .3, SZALWIA, 1.2, los.pod('f2'), 1); kula(xm, ym - .2, .9)
        elif rodz == 'bar': self.prost(xm - 1.7, xm + 1.7, ym - .3, ym + .25, z, z + 1.08, GRAFIT, gora=ZLOTO); self.f(((xm - 1.6, y1 - .07, z + .9), (xm + 1.6, y1 - .07, z + .9), (xm + 1.6, y1 - .07, z + 2.2), (xm - 1.6, y1 - .07, z + 2.2)), CIEPLE, na=(0, -1, 0), moc=.30, dzien=.5); self.osoba(xm, ym + .9, z, -PI / 2, los.pod('bm')); [self.osoba(xm + d * .8, ym - .8, z + .15, PI / 2, los.pod('g', d), siedzi=True) for d in (-1, 1)]
        elif rodz == 'garaz':
            ile = max(1, int(w / 3.2)); [self.auto(x0 + w * (i + .5) / ile, ym + .4, z + .10, -PI / 2, (KORAL, BIEL, MORSKI, GRANAT, MIOD)[los.pod('a', i).i(0, 4)]) for i in range(ile)]
        elif rodz == 'hol': self.rzezba(x0 + w * .2, y1 - 1.3, z, los.pod('rz'), 1.0); dywan(xm, ym - .4, 1.1, g * .38, PUDROWY); roslina(x1 - .7, y1 - .8, 2.2); O(1, xm, ym); [kula(xm + dx, ym + dy, dz) for dx, dy, dz in ((0, 0, .7), (.5, .4, 1.1), (-.5, .3, 1.4))]

    def zaslony(self, x0, x1, y, z0, z1, k):
        """Zasłony po bokach okna: pionowe fałdy, dwie strony 6 cm od siebie (w jednym miejscu eksporter wyciąłby połowę)."""
        n = 1 if self.dal else 3; sz = min(.85, (x1 - x0) * .16)
        for a in (x0 + .12, x1 - .12 - sz):
            for i in range(n): u, v = a + sz * i / n, a + sz * (i + 1) / n; c = mnoz(k, 1.0 if i % 2 else .86); self.scianka((u, y - .03), (v, y - .03), z0, z1, c); self.scianka((v, y + .03), (u, y + .03), z0, z1, c)

    # ================================================================ ogród
    def woda(self, P, z, rant=.40, h=.22, moc=.22):
        """Basen: biały rant i podświetlona woda (obrys przeciwnie do zegara)."""
        n = len(P); O = odsuniety(P, rant)
        for i in range(n): j = (i + 1) % n; self.f(((*O[i], z + h), (*O[j], z + h), (*P[j], z + h), (*P[i], z + h)), BIEL, na=GORA); self.scianka(O[i], O[j], z, z + h, BIEL)
        self.f([(*p, z + h * .7) for p in P], WODA, na=GORA, moc=moc, dzien=.4, z=1.0); x0, x1, y0, y1 = min(p[0] for p in P), max(p[0] for p in P), min(p[1] for p in P), max(p[1] for p in P); m = max(1, int(max(x1 - x0, y1 - y0) / 8))
        for i in range(m): t = (i + .5) / m; self.lampa(x0 + (x1 - x0) * (t if x1 - x0 >= y1 - y0 else .5), y0 + (y1 - y0) * (.5 if x1 - x0 >= y1 - y0 else t), z + 1.3, 6.0, 2.0, 1)

    def obramowanie(self, P, z, szer=1.0, rant=.40, k=MARMUR):
        """Kamienny pas dookoła basenu. Nie kładź pod basen pełnej płyty: jej zasłonięte trójkąty eksporter wytnie razem z widocznym brzegiem."""
        n = len(P); A, B = odsuniety(P, rant - .03), odsuniety(P, rant + szer); [self.f(((*A[i], z), (*B[i], z), (*B[(i + 1) % n], z), (*A[(i + 1) % n], z)), k, na=GORA) for i in range(n)]

    def lezak(self, x, y, z, kat, k, los, osoba=False):
        with self.S.obrot(kat, x, y, z):
            self.prost(-.95, .55, -.33, .33, .10, .30, k); self.f(((.55, -.33, .30), (.55, .33, .30), (1.05, .33, .74), (1.05, -.33, .74)), k, na=(-1, 0, 1)); self.f(((.55, -.33, .28), (.55, .33, .28), (1.05, .33, .72), (1.05, -.33, .72)), mnoz(k, .8), na=(1, 0, -1))
            if osoba: self.osoba(.25, 0, .02, PI, los, siedzi=True)

    def parasol(self, x, y, z, k, R=1.5):
        n = 6 if self.dal else 9; A = self.kolo(x, y, R, z + 2.25, n); [self.f((A[i], A[(i + 1) % n], (x, y, z + 2.85)), k if i % 2 else BIEL, na=GORA) for i in range(n)]
        if not self.dal: self.walec(x, y, .04, z, z + 2.8, 3, BIEL); [self.f((A[i], A[(i + 1) % n], (x, y, z + 2.7)), mnoz(k if i % 2 else BIEL, .8), na=DOL) for i in range(n)]

    def cyprys(self, x, y, z, H, los, R=None):
        """Smukły cyprys: ciemny wrzecionowaty rdzeń i drobne liście wzdłuż pnia."""
        R = R or H * .13; f = los.u(0, TAU); c, j = (.022, .078, .018), (.10, .26, .055); n = 5 if self.dal else 7; K = [(R * q, z + H * h) for q, h in ((.62, .06), (1.0, .28), (.80, .58), (.42, .82))]; N = lambda p: self._jedn((p[0] - x, p[1] - y, R * .35)); W = [[(x + r * math.cos(f + TAU * (i + .5 * (q % 2)) / n), y + r * math.sin(f + TAU * (i + .5 * (q % 2)) / n), h) for i in range(n)] for q, (r, h) in enumerate(K)]; self.walec(x, y, R * .25, z, z + H * .08, 4, (.20, .135, .085))
        for q in range(len(W) - 1):
            for i in range(n): v = (W[q][i], W[q][(i + 1) % n], W[q + 1][(i + 1) % n], W[q + 1][i]); self.lisc(v, [N(p) for p in v], miesz(c, j, (.10 + .22 * q) * los.u(.7, 1.3)))
        for i in range(n): v = (W[-1][i], W[-1][(i + 1) % n], (x, y, z + H)); self.lisc(v, [N(p) for p in v], miesz(c, j, .8))
        m = 0 if self.dal else int(H * 9)          # drobne łuski w barwie pnia korony, bez jasnych kolców
        for i in range(m):
            t = (i + .5) / m; a = i * 2.39996 + f; r = R * (1.02 - abs(t - .3) ** 1.5 * 1.1); p = (x + r * math.cos(a), y + r * math.sin(a), z + H * (.08 + .84 * t)); d = (math.cos(a), math.sin(a)); s = (-d[1] * .15, d[0] * .15); nn = N(p); v = ((p[0] - s[0], p[1] - s[1], p[2]), (p[0] + s[0], p[1] + s[1], p[2]), (p[0] + d[0] * .09, p[1] + d[1] * .09, p[2] + .34)); self.lisc(v, [nn] * 3, mnoz(miesz(c, j, .16 + .55 * t), los.u(.88, 1.16)))

    def zywoplot(self, x0, x1, y0, y1, z, h, los):
        """Strzyżony żywopłot: zielone pudło w dwóch tonach z drobnymi liśćmi na wierzchu."""
        w, g = x1 - x0, y1 - y0; wz = w >= g; dl = max(w, g); n = 1 if self.dal else max(1, int(dl / 2.4)); c, j = (.026, .092, .020), (.075, .205, .042)
        for i in range(n):
            a, b = i / n, (i + 1) / n; X0, X1, Y0, Y1 = (x0 + w * a, x0 + w * b, y0, y1) if wz else (x0, x1, y0 + g * a, y0 + g * b); k = miesz(c, j, los.u(.25, .55))
            for v, nn in ((((X0, Y0, z), (X1, Y0, z), (X1, Y0, z + h), (X0, Y0, z + h)), (0, -.8, .6)), (((X1, Y1, z), (X0, Y1, z), (X0, Y1, z + h), (X1, Y1, z + h)), (0, .8, .6)), (((X0, Y0, z + h), (X1, Y0, z + h), (X1, Y1, z + h), (X0, Y1, z + h)), (0, 0, 1)), (((X1, Y0, z), (X1, Y1, z), (X1, Y1, z + h), (X1, Y0, z + h)), (.8, 0, .6)), (((X0, Y1, z), (X0, Y0, z), (X0, Y0, z + h), (X0, Y1, z + h)), (-.8, 0, .6))):
                if (nn[0] and wz and 0 < i < n - 1) or (nn[1] and not wz and 0 < i < n - 1): continue
                self.lisc(v, [nn] * 4, k if nn[2] < 1 else mnoz(k, 1.35))
        for i in range(0 if self.dal else int(dl * 1.6)): px, py = los.u(x0, x1), los.u(y0, y1); a = los.u(0, TAU); r = .20; self.lisc(((px + r * math.cos(a), py + r * math.sin(a), z + h - .02), (px + r * math.cos(a + 2.2), py + r * math.sin(a + 2.2), z + h), (px, py, z + h + los.u(.10, .24))), [(0, 0, 1)] * 3, miesz(c, j, los.u(.7, 1.2)), dwie=True)

    def kwiatek(self, x, y, z, k, los):
        """Kwiat z trzech płatków, widoczny z góry."""
        a = los.u(0, TAU); r = los.u(.17, .24); h = z + los.u(.16, .30); P = [(x + r * math.cos(a + TAU * i / 3), y + r * math.sin(a + TAU * i / 3), h) for i in range(3)]; self.lisc(P, [(0, 0, 1)] * 3, mnoz(k, los.u(.85, 1.15)))

    def pnacze(self, x, y, z, dl, los, sz=.9):
        """Pnącze na murze od strony ulicy: gęste u góry, rzadkie na dole."""
        for i in range(int(dl * 9)):
            t = (i + .5) / (dl * 9); px, pz = x + los.u(-sz, sz) * (1 - t * .75), z - dl * t ** 1.3; r = los.u(.16, .30); a = los.u(0, TAU); P = [(px + r * math.cos(a + TAU * q / 4), y - .03 - (.10 if q % 2 else .02), pz + r * .8 * math.sin(a + TAU * q / 4)) for q in range(4)]; self.lisc(P if math.sin(TAU / 4) > 0 else P[::-1], [(0, -1, .35)] * 4, mnoz(miesz(LISC_C, LISC_J, los.u(.25, .9)), los.u(.85, 1.2)) if los.szansa(.93) else ROZ)

    def rzezba(self, x, y, z, los, s=1.0):
        """Złota albo marmurowa rzeźba na cokole."""
        k = ZLOTO if los.szansa(.6) else MARMUR; self.prost(x - .32 * s, x + .32 * s, y - .32 * s, y + .32 * s, z, z + .8 * s, BIEL); n = 4 if self.dal else 8; z = z + .8 * s
        if los.szansa(.5): self.walec(x, y, .20 * s, z, z + .5 * s, n, k, r1=.12 * s); self.walec(x, y, .13 * s, z + .5 * s, z + 1.25 * s, n, k, r1=.26 * s); self.kula(x, y, z + 1.5 * s, .20 * s, k, .03, 6, dzien=.9)
        else: [self.obrecz(x, y, .1 * s, .42 * s, z + .1, n, k)] if self.dal else [self.S.pret((x + .42 * s * math.cos(TAU * i / 9), y + .10 * s * math.sin(TAU * i / 9 * 2), z + (.62 + .5 * math.sin(TAU * i / 9)) * s), (x + .42 * s * math.cos(TAU * (i + 1) / 9), y + .10 * s * math.sin(TAU * (i + 1) / 9 * 2), z + (.62 + .5 * math.sin(TAU * (i + 1) / 9)) * s), .07 * s, 'zloto') for i in range(9)]

    def fontanna(self, x, y, z, R, los):
        """Okrągła fontanna: misa ze światłem, środkowa czara i smugi wody."""
        n = 10 if self.dal else 26; self.woda(owal(x, y, R, R, n), z, .45, .42); self.walec(x, y, R * .16, z, z + 1.3, 6 if self.dal else 12, MARMUR, r1=R * .10); self.walec(x, y, R * .12, z + 1.3, z + 1.62, 6 if self.dal else 14, MARMUR, r1=R * .34, czapka=WODA); self.walec(x, y, .14, z + 1.6, z + 2.5, 5, ZLOTO, r1=.05)
        for i in range(0 if self.dal else 14):
            a = TAU * i / 14; c, s = math.cos(a), math.sin(a); K = [(R * (.30 + .44 * t), z + .35 + 2.0 * (1 - (2 * t - .55) ** 2 / 2.2)) for t in (0, .35, .7, 1)]
            for (r0, h0), (r1, h1) in zip(K, K[1:]): self.f(((x + r0 * c - .05 * s, y + r0 * s + .05 * c, h0), (x + r0 * c + .05 * s, y + r0 * s - .05 * c, h0), (x + r1 * c + .05 * s, y + r1 * s - .05 * c, h1), (x + r1 * c - .05 * s, y + r1 * s + .05 * c, h1)), (.70, .86, .92), na=(c, s, 1), moc=.12, dzien=.7)

    def sciezka(self, P, sz=1.6, k=LASTRYKO, z=.15):
        """Ścieżka wzdłuż łamanej."""
        if getattr(self, 'bez_sciezki', False): self.bez_sciezki = False; return          # dom gościnny nie ma bramy, do której prowadzi pierwsza ścieżka
        for p, q in zip(P, P[1:]): dx, dy = q[0] - p[0], q[1] - p[1]; l = math.hypot(dx, dy) or 1; nx, ny = -dy / l * sz / 2, dx / l * sz / 2; self.f(((p[0] - nx, p[1] - ny, z), (q[0] - nx, q[1] - ny, z), (q[0] + nx, q[1] + ny, z), (p[0] + nx, p[1] + ny, z)), k, na=GORA)

    def ognisko(self, x, y, z, los, R=1.9):
        """Palenisko z okrągłą ławą i gośćmi."""
        n = 8 if self.dal else 18; self.obrecz(x, y, 0.0 if self.dal else .1, R + .7, z + .03, n, MARMUR); self.walec(x, y, .55, z, z + .42, 6 if self.dal else 10, GRAFIT); self.tarcza(x, y, .42, z + .44, 6, KORAL, moc=.60, dzien=.7); (self.obrecz(x, y, R - .25, R + .25, z + .45, n, KREMOWY) if not self.dal else None); self.lampa(x, y, z + .9, 5.0, .8, 1)
        [self.osoba(x + R * math.cos(a), y + R * math.sin(a), z + .06, a + PI, los.pod('og', i), siedzi=True) for i, a in enumerate((.4, 1.3, 2.6, 4.0, 5.1))]

    # ================================================================ działka na zboczu
    def posesja(self, dl, gl, brama, szer, los, kier=1, dol=14.0, trawa=True, stopni=52, zywo='flpt'):
        """Ogród w białym murku ze złotą krawędzią. Pod nim biały mur z przyporami, w murze schody od bramy wzdłuż ulicy."""
        W = getattr(self, 'posesja_calosc', None)          # `ogrody.py`: dom stoi w części działki, a mur obejmuje całą; dom gościnny muru nie ma
        if W == 'gosc': self.bez_sciezki = True; return
        if W:
            self.posesja_calosc = None
            with self.pod_katem(0.0, -W[2], -W[3]): self.posesja(W[0], W[1], brama + W[2], szer, los, kier, dol, trawa, stopni, zywo)
            self.posesja_calosc = W; return
        S = self.S; a, b = dl / 2 - .1, gl / 2 - .1; sk = 1.35; dls = min(stopni * .32, a - .8 - kier * (brama + kier * szer / 2)); u0 = brama + kier * szer / 2; u1 = u0 + kier * dls; s0, s1 = min(u0, u1), max(u0, u1); K = dict(barwa=KAMIEN); m = .72
        for x0, x1, yf in ((-a, s0, -b), (s0, s1, -b + sk), (s1, a, -b)):          # front muru: nad schodami cofnięty
            if x1 - x0 < .05: continue
            S.pf(x0, x1, -dol, .12, yf, 'okladzina', **K); (self.f(((x0, yf, .12), (x1, yf, .12), (x1, b, .12), (x0, b, .12)), TRAWA, na=GORA) if trawa else S.pg(x0, x1, yf, b, .12, 'nawierzchnia', barwa=(1.02, .98, .90)))
        S.pp(-b, -b + sk, -dol, .12, s0, 'okladzina', **K) if s0 > -a + .1 else None; S.pl(-b, -b + sk, -dol, .12, s1, 'okladzina', **K) if s1 < a - .1 else None; S.pl(-b, b, -dol, .12, -a, 'okladzina', **K); S.pp(-b, b, -dol, .12, a, 'okladzina', **K); S.pt(-a, a, -dol, .12, b, 'okladzina', **K)
        for x in [-a + 2 * a * i / max(2, round(a / 3)) for i in range(max(2, round(a / 3)) + 1)]:          # przypory
            if s0 - .5 < x < s1 + .5: continue
            x = max(-a + .3, min(a - .3, x)); S.prost(x - .28, x + .28, -b - .0, -b + .12, -dol, -.25, 'okladzina', bez='dt', barwa=BIELA)
        for i in range(0 if self.dal else max(3, int(dl / 9))):          # pnącza zwisające z muru od ulicy
            x = -a + 2 * a * (i + .5) / max(3, int(dl / 9)) + los.pod('pn', i).u(-1.2, 1.2); (None if s0 - 1.2 < x < s1 + 1.2 or abs(x - brama) < szer / 2 + 1.2 else self.pnacze(x, -b - .04, .62, los.pod('pd', i).u(2.6, 6.5), los.pod('pn', i)))
        def murek(x0, x1, y0, y1): S.prost(x0, x1, y0, y1, .1, m, 'okladzina', bez='d', barwa=BIELA); (S.prost(x0 - .015, x1 + .015, y0 - .015, y1 + .015, m - .20, m - .11, 'zloto', bez='dg') if not self.dal else None)
        g0, g1 = brama - szer / 2, brama + szer / 2
        for x0, x1, yf in ((-a, min(g0, s0), -b), (s0, s1, -b + sk), (max(g1, s1), a, -b)):
            if x1 - x0 < .3: continue
            murek(x0, x1, yf, yf + .32); ('f' in zywo and self.zywoplot(x0 + .1, x1 - .1, yf + .34, yf + .98, .12, 1.15, los.pod('zf', round(x0))))
        murek(-a, -a + .32, -b, b); murek(a - .32, a, -b, b); murek(-a, a, b - .32, b); ('l' in zywo and self.zywoplot(-a + .34, -a + .98, -b + 1.6, b - .4, .12, 1.15, los.pod('zl'))); ('p' in zywo and self.zywoplot(a - .98, a - .34, -b + 1.6, b - .4, .12, 1.15, los.pod('zp'))); ('t' in zywo and self.zywoplot(-a + 1.0, a - 1.0, b - .98, b - .34, .12, 1.3, los.pod('zt')))
        for s in (-1, 1):          # słupy bramy z lampami i furtka
            x = brama + s * (szer / 2 + .32); S.prost(x - .32, x + .32, -b, -b + .64, .1, 2.35, 'okladzina', bez='d', barwa=BIELA); S.prost(x - .36, x + .36, -b - .0, -b + .68, 2.02, 2.14, 'zloto', bez='d'); self.kula(x, -b + .32, 2.66, .26, CIEPLE, .50, 6); self.lampa(x, -b + .3, 2.7, 4.0, .8, 1)
            if not self.dal: x0, x1 = (g0, brama - .06) if s < 0 else (brama + .06, g1); [S.prost(x0 + (x1 - x0) * (i + .5) / 6 - .03, x0 + (x1 - x0) * (i + .5) / 6 + .03, -b + .30, -b + .36, .2, 1.45 + .25 * math.sin(PI * (i + .5) / 6), 'zloto', bez='dg') for i in range(6)]; S.prost(x0, x1, -b + .29, -b + .37, .55, .63, 'zloto', bez='')
        n = int(dls / .32); y0, y1 = -b, -b + sk - .02          # schody wzdłuż muru, z białą balustradą od ulicy
        if self.dal: S.wielokat([(u0, y0, .12), (u1, y0, .12 - n * .18), (u1, y1, .12 - n * .18), (u0, y1, .12)][::1 if kier > 0 else -1], 'nawierzchnia', barwa=(1.02, .98, .90))
        else:
            for i in range(n):
                p, q = u0 + kier * i * .32, u0 + kier * (i + 1) * .32; z = .12 - (i + 1) * .18; S.pg(min(p, q), max(p, q), y0, y1, z, 'nawierzchnia', barwa=(1.02, .98, .90)); (S.pp if kier > 0 else S.pl)(y0, y1, z, z + .18, p, 'okladzina', barwa=BIELA)
        q = [(u0, .12 + .95), (u1, .12 + .95 - n * .18), (u1, .12 - n * .18 - .3), (u0, -.18)]; q = q if kier > 0 else [q[1], q[0], q[3], q[2]]; S.wielokat([(x, y0, z) for x, z in q[::-1]], 'okladzina', barwa=BIELA); S.wielokat([(x, y0 + .14, z) for x, z in q], 'okladzina', barwa=BIELA); w = [q[0], q[1]]; S.wielokat(((w[0][0], y0, w[0][1]), (w[1][0], y0, w[1][1]), (w[1][0], y0 + .14, w[1][1]), (w[0][0], y0 + .14, w[0][1])), 'okladzina', barwa=BIELA)

    # ================================================================ pałac
    def kolumna(self, x, y, z0, z1, r=.38):
        n = 5 if self.dal else 10; self.S.walec((x, y, z0 + .35), (x, y, z1 - .45), r, 'okladzina', n=n, r1=r * .84, czapki='', barwa=BIELA); self.S.prost(x - r * 1.45, x + r * 1.45, y - r * 1.45, y + r * 1.45, z0, z0 + .35, 'okladzina', bez='d', barwa=BIELA); self.S.prost(x - r * 1.4, x + r * 1.4, y - r * 1.4, y + r * 1.4, z1 - .45, z1 - .16, 'zloto', bez='g')

    def okna_muru(self, a, b, z0, z1, los, co=3.0, sz=1.5, zlote=True):
        """Rząd wysokich okien w ścianie a → b (lico po prawej), każde w złotej opasce."""
        L = math.dist(a, b); m = max(1, int((L - .8) / co)); ux, uy = (b[0] - a[0]) / L, (b[1] - a[1]) / L; nx, ny = uy, -ux
        for i in range(m):
            c = L * (i + .5) / m; P = lambda u, d: (a[0] + ux * u + nx * d, a[1] + uy * u + ny * d); p, q = P(c - sz / 2, .04), P(c + sz / 2, .04)
            with self.S.lokal(1 + ((61 << 14) | (int(abs(p[0]) * 40 + z0 * 13 + abs(p[1]) * 7) & 16383))): self.S.wielokat(((*p, z0), (*q, z0), (*q, z1), (*p, z1)), 'okno', par=(sz, z1 - z0, 2.0), los=(.9 if los.szansa(.75) else .1, los.u(.05, .45), .3), barwa=RAMA)
            if zlote and not self.dal: r, s = P(c - sz / 2 - .16, .03), P(c + sz / 2 + .16, .03); self.S.wielokat(((*r, z1), (*s, z1), (*s, z1 + .16), (*r, z1 + .16)), 'zloto'); self.S.wielokat(((*r, z0 - .14), (*s, z0 - .14), (*s, z0), (*r, z0)), 'okladzina', barwa=BIELA)

    def pilastry(self, a, b, z0, z1, co=3.0):
        """Płaskie filary między oknami ze złotymi głowicami (podział jak w `okna_muru`)."""
        L = math.dist(a, b); m = max(1, int((L - .8) / co)); ux, uy = (b[0] - a[0]) / L, (b[1] - a[1]) / L; nx, ny = uy, -ux
        for i in range(m + 1):
            c = max(.24, min(L - .24, L * i / m)); P = lambda u, d: (a[0] + ux * u + nx * d, a[1] + uy * u + ny * d); r, s, t, q = P(c - .22, 0), P(c - .22, .17), P(c + .22, .17), P(c + .22, 0)
            for u, v in ((r, s), (s, t), (t, q)) if not self.dal else ((s, t),): self.S.wielokat(((*u, z0), (*v, z0), (*v, z1), (*u, z1)), 'okladzina', barwa=BIELA)
            if not self.dal: e, f_ = P(c - .27, .20), P(c + .27, .20); self.S.wielokat(((*e, z1 - .62), (*f_, z1 - .62), (*f_, z1 - .30), (*e, z1 - .30)), 'zloto')

    def straznicy(self, a, b, z, ile, los, s=1.3):
        """Rząd rzeźb na krawędzi dachu."""
        for i in range(ile): t = (i + .5) / ile; self.rzezba(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, z, los.pod('st', i), s)

    def skrzydlo(self, x0, x1, y0, y1, z, pieter, h, los, strony='ftlp', attyka=True):
        """Skrzydło pałacu: biały mur z wysokimi oknami, gzymsy i attyka ze złotą linią. Zwraca wysokość dachu."""
        P = [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]; H = z + pieter * h; E = {'f': (P[0], P[1]), 'p': (P[1], P[2]), 't': (P[2], P[3]), 'l': (P[3], P[0])}
        for bok, (a, b) in E.items():
            if bok not in strony: continue
            self.S.wielokat(((*a, z), (*b, z), (*b, H), (*a, H)), 'okladzina', barwa=BIELA); [self.okna_muru(a, b, z + k * h + .55, z + (k + 1) * h - .75, los.pod(bok, k)) for k in range(pieter)]; self.pilastry(a, b, z, H - .1)
        for k in range(1, pieter): O = odsuniety(P, .22); zk = z + k * h; [self.S.wielokat(((*O[i], zk - .12), (*O[(i + 1) % 4], zk - .12), (*O[(i + 1) % 4], zk + .14), (*O[i], zk + .14)), 'okladzina', barwa=BIELA) for i in range(4)]; [self.S.wielokat(((*O[i], zk + .14), (*O[(i + 1) % 4], zk + .14), (*P[(i + 1) % 4], zk + .14), (*P[i], zk + .14)), 'okladzina', barwa=BIELA) for i in range(4)]
        self.attyka(odsuniety(P, .30), H, .85, .45) if attyka else self.S.wielokat([(*p, H) for p in P], 'dach', barwa=(1.32, 1.28, 1.18)); return H

    def zlota_kopula(self, x, y, z, R, los, beben=2.4, szklana=False):
        """Bęben z oknami, złota kopuła z białymi żebrami i latarnia."""
        n = 12 if self.dal else 24; B = owal(x, y, R, R, n); self.plyta(owal(x, y, R + .4, R + .4, n), z, z + .35, False, spod=None)
        for i in range(n):
            p, q = B[i], B[(i + 1) % n]; self.S.wielokat(((*p, z + .35), (*q, z + .35), (*q, z + beben), (*p, z + beben)), 'okladzina', barwa=BIELA)
            if i % 2 == 0 and not self.dal: E = odsuniety([p, q, (x, y)], .03); self.f(((*E[0], z + .7), (*E[1], z + .7), (*E[1], z + beben - .35), (*E[0], z + beben - .35)), CIEPLE, na=(p[0] - x, p[1] - y, 0), moc=.24, dzien=.5)
        zb = z + beben; self.plyta(owal(x, y, R + .5, R + .5, n), zb, zb + .38); K = [(R * math.cos(PI / 2 * j / 6), zb + .38 + R * .94 * math.sin(PI / 2 * j / 6)) for j in range(0, 6, 2 if self.dal else 1)]; T = (x, y, zb + .38 + R * .94)
        o = (x, y, zb); zl = lambda h: dict(od=o, moc=.030 + .085 * (1 - min(1.0, (h - zb) / R)) ** 1.6, dzien=.25)          # nocą kopułę podświetla od dołu bęben
        for (r0, z0), (r1, z1) in zip(K, K[1:]):
            for i in range(n): a, b = TAU * i / n, TAU * (i + 1) / n; self.f(((x + r0 * math.cos(a), y + r0 * math.sin(a), z0), (x + r0 * math.cos(b), y + r0 * math.sin(b), z0), (x + r1 * math.cos(b), y + r1 * math.sin(b), z1), (x + r1 * math.cos(a), y + r1 * math.sin(a), z1)), (.72, .46, .15), **zl((z0 + z1) / 2))
        r, h = K[-1]; [self.f(((x + r * math.cos(TAU * i / n), y + r * math.sin(TAU * i / n), h), (x + r * math.cos(TAU * (i + 1) / n), y + r * math.sin(TAU * (i + 1) / n), h), T), (.72, .46, .15), **zl(T[2])) for i in range(n)]
        if not self.dal: [self.S.pret((x + (r0 + .05) * math.cos(a), y + (r0 + .05) * math.sin(a), z0), (x + (r1 + .05) * math.cos(a), y + (r1 + .05) * math.sin(a), z1), .10, 'okladzina', barwa=BIELA) for a in (TAU * i / 8 for i in range(8)) for (r0, z0), (r1, z1) in zip(K, K[1:])]
        zt = T[2] - .12; self.walec(x, y, R * .16, zt, zt + 1.0, 5 if self.dal else 10, BIEL, czapka=ZLOTO); self.kula(x, y, zt + 1.35, .30, CIEPLE, .42, 6); self.S.walec((x, y, zt + 1.5), (x, y, zt + 2.9), .09, 'zloto', n=5, r1=.01, czapki=''); self.lampa(x, y, zt + 1.6, 4.0, 1.0, 1); return zt + 2.9

    def parter(self, x0, x1, y0, y1, z, los):
        """Ogród formalny: strzyżone żywopłoty na krzyż, w polach kwiaty, pośrodku rzeźba."""
        self.f(((x0, y0, z + .02), (x1, y0, z + .02), (x1, y1, z + .02), (x0, y1, z + .02)), (.62, .50, .36), na=GORA); m = .45; cx, cy = (x0 + x1) / 2, (y0 + y1) / 2; d = .85
        for a, b, c, e in ((x0, cx - d, y0, y0 + m), (cx + d, x1, y0, y0 + m), (x0, cx - d, y1 - m, y1), (cx + d, x1, y1 - m, y1), (x0, x0 + m, y0 + m, cy - d), (x0, x0 + m, cy + d, y1 - m), (x1 - m, x1, y0 + m, cy - d), (x1 - m, x1, cy + d, y1 - m)):
            if b - a > .3 and e - c > .3: self.zywoplot(a, b, c, e, z, .62, los.pod('z', round(a * 3), round(c * 3)))
        for i, (sx, sy) in enumerate(((-1, -1), (1, -1), (1, 1), (-1, 1))):
            px, py = cx + sx * ((x1 - x0) / 4 + .1), cy + sy * ((y1 - y0) / 4 + .1); w, g = (x1 - x0) / 4 - 1.0, (y1 - y0) / 4 - .9; k = (KORAL, MIOD, ROZ, (.80, .74, .62))[(i + los.i(0, 3)) % 4]
            if w < .4 or g < .3: continue
            self.f(((px - w, py - g, z + .22), (px + w, py - g, z + .22), (px + w, py + g, z + .22), (px - w, py + g, z + .22)), miesz(LISC_J, k, .30), na=GORA); [self.scianka(p, q, z, z + .22, BIEL) for p, q in (((px - w, py - g), (px + w, py - g)), ((px + w, py - g), (px + w, py + g)), ((px + w, py + g), (px - w, py + g)), ((px - w, py + g), (px - w, py - g)))]
            for q in range(2 if self.dal else max(5, int(w * g * 3.0))): l = los.pod('k', i, q); self.krzew(px + l.u(-w + .2, w - .2), py + l.u(-g + .2, g - .2), z + .18, .42, .55, l, lisci=5, kwiat=k)
            if not self.dal:          # rzędy kwiatów
                nx, ny = max(3, int(w * 2 / .62)), max(2, int(g * 2 / .62)); [self.kwiatek(px - w + 2 * w * (u + .5) / nx, py - g + 2 * g * (v + .5) / ny, z + .22, k if (u + v) % 3 else BIEL, los.pod('q', i, u, v)) for u in range(nx) for v in range(ny)]
        self.rzezba(cx, cy, z + .02, los.pod('rz'), 1.0)
