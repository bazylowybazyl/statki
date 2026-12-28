# -*- coding: utf-8 -*-
# BIURA TERRA NOVY: szklane piętra wysokich budynków (poziomy 2–4). Każde piętro to prawdziwa szyba, a za nią pas sali głęboki
# na kilka metrów: podłoga, sufit, tylna ściana, biurka przy szkle i ludzie. Reszta budynku jest za ścianą i nikt jej nie zobaczy.
#
# Światło: sala jest albo zapalona, albo zgaszona, i ma stałą moc w wierzchołkach (`Rysik.f` z `moc` ≥ 0), bez liczenia lamp, bo
# wieża ma kilkaset sal. Nocą palą się całe piętra albo jeden ciągły odcinek piętra, nigdy rozsypane pojedyncze okna: tak wygląda
# biuro, a nie blok.
import math
from contextlib import contextmanager
from modele import *          # noqa: F401,F403
from modele import Model, BIELA, RAMA, GORA, DOL, PI, prostokat, owal, odsun, gesto, _strona, wstega, SCIANA, SUFIT, DACH, DESKA, DESKA2, WYKLAD, WYKLAD2, LASTRYKO, LASTRYKO2
from wnetrza import EKRAN, PANELE, BLAT, odsuniety
from rysik import *          # noqa: F401,F403

JASNY_DAB, JASNY_DAB2, POPIEL, POPIEL2, MGLA, MGLA2 = (.66, .54, .40), (.62, .50, .37), (.56, .55, .52), (.51, .50, .48), (.50, .56, .57), (.46, .52, .53)          # z góry widać głównie podłogi, więc wysokie budynki mają je jasne
PODLOGI = ((LASTRYKO, LASTRYKO2), (POPIEL, POPIEL2), (JASNY_DAB, JASNY_DAB2), (LASTRYKO, POPIEL), (MGLA, MGLA2)); AKCENTY = (SCIANA, miesz(SCIANA, MORSKI, .34), SCIANA, SCIANA, miesz(SCIANA, KORAL, .26), SCIANA, SCIANA, miesz(SCIANA, MIOD, .30), SCIANA, miesz(SCIANA, GRANAT, .36), SCIANA)          # z daleka wieża ma być biała, nie pstrokata
SALE_BLISKIE = []          # wzór zapalonych sal bryły bliskiej dla dalekiej (`sale_z_bliska`)
# Moc nocna sali (× 5 w materiale) i jej udział za dnia. W dzień sala zapalona i zgaszona mają wyglądać tak samo, inaczej na fasadzie robi się
# mozaika. Zgaszona ma więc ciemniejszą barwę (nocą nie szarzeje od światła miasta), a w dzień duży udział, który to wyrównuje.
SALA_JASNA, SALA_CIEMNA, DZIEN_JASNEJ, DZIEN_CIEMNEJ, CIEMNIEJ = .105, .0035, .50, 40.0, .55
CIEPLO, CHLOD = (1.0, .91, .76), (1.0, .98, .94)          # barwa lamp piętra: większość ciepła, reszta biała


class Wysoki(Model):
    # ---------------------------------------------------------------- część budynku pod kątem
    @contextmanager
    def pod_katem(self, kat, x=0.0, y=0.0):
        """Układ obrócony o `kat` wokół (x, y): ściany, lampy, sale i normalne liści idą razem."""
        st = self.obr; k0 = math.atan2(st[1], st[0]) if st else 0.0; self.obr = (math.cos(k0 + kat), math.sin(k0 + kat)); ns, nl = len(self.sale), len(self.lampy); c, s = math.cos(kat), math.sin(kat)
        try:
            with self.S.obrot(kat, x, y, 0.0): yield
        finally:
            self.obr = st
            for i in range(nl, len(self.lampy)): u, v, *r = self.lampy[i]; self.lampy[i] = (x + c * u - s * v, y + s * u + c * v, *r)
            for i in range(ns, len(self.sale)):
                def w(P, f=self.sale[i]): Q = P.copy(); dx, dy = P[:, 0] - x, P[:, 1] - y; Q[:, 0] = c * dx + s * dy; Q[:, 1] = -s * dx + c * dy; return f(Q)
                self.sale[i] = w

    # ---------------------------------------------------------------- które sale się palą
    def noc_pieter(self, pieter, pol, klucz='noc', najmniej=.42):
        """Dla każdego piętra lista `pol` wartości: całe piętro, jeden ciągły odcinek albo ciemno z jedną zapaloną salą."""
        l = self.los.pod(klucz); W = []
        for k in range(pieter):
            r = l.u(); a, w = l.u(), l.u(.3, .65); jeden = l.i(0, pol - 1) if l.szansa(.4) else -1
            W.append([(r < .34) or (r < .70 and ((i + .5) / pol - a) % 1.0 < w) or (r >= .70 and i == jeden) for i in range(pol)])
        for k in l.tasuj(range(pieter)):          # budynek nie gaśnie w całości
            if sum(map(sum, W)) >= najmniej * pieter * pol: break
            W[k] = [True] * pol
        return W

    def sale_z_bliska(self, klucz, P, z0, pieter, sal, noc):
        """Numer sali każdej ściany i wzór zapalonych pięter. Bryła daleka ma mniej ścian, więc bierze salę z najbliższej ściany bryły bliskiej
        (budowanej tuż przed nią): przy zmianie poziomu szczegółów te same okna świecą i ściany mają te same kolory."""
        n = len(P); S = [((P[i][0] + P[(i + 1) % n][0]) / 2, (P[i][1] + P[(i + 1) % n][1]) / 2) for i in range(n)]
        if self.dal:
            W = [w for w in SALE_BLISKIE if w['klucz'] == klucz and w['pieter'] == pieter]
            if W: w = min(W, key=lambda w: math.dist(w['srodek'], (sum(p[0] for p in S) / n, sum(p[1] for p in S) / n)) + abs(w['z0'] - z0)); return [w['sala'][min(range(len(w['S'])), key=lambda j: math.dist(w['S'][j], p))] for p in S], w['noc']
        m = max(1, int(math.ceil(n / sal))); noc = noc or self.noc_pieter(pieter, m, ('noc', klucz)); sala = [i // sal for i in range(n)]
        if not self.dal: SALE_BLISKIE.append(dict(klucz=klucz, pieter=pieter, z0=z0, srodek=(sum(p[0] for p in S) / n, sum(p[1] for p in S) / n), S=S, sala=sala, noc=noc))
        return sala, noc

    # ---------------------------------------------------------------- jedno pole piętra
    def pole_sali(self, a, b, c, d, z0, z1, pal, los, ton, meble=True, sciana=None, glab=None, cieplo=True):
        """Sala między szybą a → b i tylną ścianą c → d (c za a, d za b), lico po prawej stronie kierunku a → b. W bryle dalekiej jest jaśniejsza,
        bo nie ma pasów światła pod sufitem ani mebli."""
        m = SALA_JASNA * los.u(.80, 1.12) * (1.22 if self.dal else 1.0) if pal else SALA_CIEMNA; kw = dict(moc=m, dzien=DZIEN_JASNEJ if pal else DZIEN_CIEMNEJ); n = (b[1] - a[1], -(b[0] - a[0])); l = math.sqrt(n[0] ** 2 + n[1] ** 2) or 1; n = (n[0] / l, n[1] / l)
        k = sciana or los.wybor(AKCENTY); C = CIEPLO if cieplo else CHLOD; C = C if pal else mnoz(C, CIEMNIEJ); ton, k, suf = (tuple(p * q for p, q in zip(v, C)) for v in (ton, k, SUFIT)); self.f(((*a, z0), (*b, z0), (*d, z0), (*c, z0)), ton, na=GORA, **kw); self.f(((*c, z0), (*d, z0), (*d, z1), (*c, z1)), k, na=(n[0], n[1], 0), **kw)
        if not self.dal: self.f(((*a, z1), (*b, z1), (*d, z1), (*c, z1)), suf, na=DOL, **kw)          # w bryle dalekiej sufit całego piętra kładzie `pietra`
        W = math.dist(a, b); dz = math.dist(a, c); kw = kw if pal else dict(moc=SALA_CIEMNA, dzien=15.0)          # meble zgaszonej sali mają zwykłą barwę
        if not meble or self.dal or W < 2.0: return
        t = ((b[0] - a[0]) / W, (b[1] - a[1]) / W); kat = math.atan2(t[1], t[0]); P = lambda u, v: (a[0] + t[0] * u - n[0] * v, a[1] + t[1] * u - n[1] * v)
        # pas światła pod sufitem: z ulicy widać, że sala pracuje
        q0, q1, q2, q3 = P(W * .12, dz * .34), P(W * .88, dz * .34), P(W * .88, dz * .42), P(W * .12, dz * .42); self.f(((*q0, z1 - .03), (*q1, z1 - .03), (*q2, z1 - .03), (*q3, z1 - .03)), JASNE, na=DOL, moc=.30 if pal else 0.0, dzien=.5)
        if los.szansa(.86):
            ile = max(1, int(W / 3.3)); [self.biurko(*P(W * (i + .5) / ile, min(1.7, dz * .42)), z0, kat, los.pod('b', i), kw, pal) for i in range(ile)]
        elif dz > 3.2: x, y = P(W * .5, dz * .45); self.prosty_stol(x, y, z0, kat, los, kw, pal)
        if pal and los.szansa(.5): self.stojacy(*P(W * los.u(.15, .85), dz * los.u(.55, .78)), z0, los.u(0, TAU), los.pod('st'), kw)

    def f_(self, pts, barwa, kw, **q): self.f(pts, barwa, **{**kw, **q})

    def biurko(self, x, y, z, kat, los, kw, pal):
        """Lekkie stanowisko: blat, kolorowy panel, dwa ekrany i ludzie; razem 30–60 trójkątów."""
        with self.S.obrot(kat, x, y, z):
            L = 1.45; self.f_(((-L, -.72, .74), (L, -.72, .74), (L, .72, .74), (-L, .72, .74)), BLAT, kw, na=GORA); self.f_(((-L, -.72, .42), (L, -.72, .42), (L, -.72, .74), (-L, -.72, .74)), mnoz(BLAT, .8), kw, na=(0, -1, 0)); pan = los.wybor(PANELE); [self.f_(((-L, d * .02, .74), (L, d * .02, .74), (L, d * .02, 1.14), (-L, d * .02, 1.14)), pan, kw, na=(0, d, 0)) for d in (-1, 1)]
            for i in (-1, 1): self.f(((i * .72 - .32, .24, .84), (i * .72 + .32, .24, .84), (i * .72 + .32, .24, 1.22), (i * .72 - .32, .24, 1.22)), EKRAN, na=(0, 1, 0), moc=.15 if pal else 0.0, dzien=.8); self.f_(((i * .72 - .32, -.24, .84), (i * .72 + .32, -.24, .84), (i * .72 + .32, -.24, 1.22), (i * .72 - .32, -.24, 1.22)), GRAFIT, kw, na=(0, -1, 0))
            for i, d in ((-1, -1), (1, -1), (-1, 1), (1, 1)):
                if los.szansa((.52 if pal else .06) * (1 if d < 0 else .8)): self.siedzacy(i * .72, d * 1.08, .02, -d * PI / 2, los.pod(i, d), kw)

    def prosty_stol(self, x, y, z, kat, los, kw, pal):
        with self.S.obrot(kat, x, y, z):
            L = 1.7; self.f_(((-L, -.6, .74), (L, -.6, .74), (L, .6, .74), (-L, .6, .74)), DREWNO, kw, na=GORA); self.f_(((-L, -.6, .5), (L, -.6, .5), (L, -.6, .74), (-L, -.6, .74)), mnoz(DREWNO, .8), kw, na=(0, -1, 0))
            for i in range(6):
                d = -1 if i < 3 else 1
                if los.szansa(.7 if pal else .1): self.siedzacy((i % 3 - 1) * 1.05, d * .95, .02, -d * PI / 2, los.pod(i), kw)

    def siedzacy(self, x, y, z, kat, los, kw):
        """Uproszczona osoba przy biurku: tułów ze skosem barków i głowa (16 trójkątów)."""
        self.osob += 1; kur = mnoz(los.wybor(KURTKI), los.u(.85, 1.2)); sk = los.wybor(SKORA); wl = los.wybor(WLOSY)
        with self.S.obrot(kat, x, y, z):
            D, G = self.kolo(0, 0, .17, .42, 4, PI / 4), self.kolo(0, 0, .27, .98, 4, PI / 4); s = (0, 0, 1.12); o = (0, 0, .7)
            for i in range(4): j = (i + 1) % 4; self.f_((D[i], D[j], G[j], G[i]), kur, kw, od=o); self.f_((G[i], G[j], s), mnoz(kur, 1.1), kw, od=o)
            A = self.kolo(0, 0, .12, 1.22, 4, PI / 4)
            for i in range(4): self.f_((A[i], A[(i + 1) % 4], (0, 0, 1.38)), wl, kw, od=(0, 0, 1.2)); (self.f_((A[i], A[(i + 1) % 4], (0, 0, 1.06)), sk, kw, od=(0, 0, 1.2)) if i in (0, 3) else None)

    def stojacy(self, x, y, z, kat, los, kw):
        self.osob += 1; kur = mnoz(los.wybor(KURTKI), los.u(.85, 1.2)); spo = los.wybor(SPODNIE); wl = los.wybor(WLOSY); sk = los.wybor(SKORA)
        with self.S.obrot(kat, x, y, z):
            N, D, G = self.kolo(0, 0, .13, .0, 3), self.kolo(0, 0, .18, .86, 3), self.kolo(0, 0, .27, 1.42, 3); o = (0, 0, 1.0); s = (0, 0, 1.56)
            for i in range(3): j = (i + 1) % 3; self.f_((N[i], N[j], D[j], D[i]), spo, kw, od=o); self.f_((D[i], D[j], G[j], G[i]), kur, kw, od=o); self.f_((G[i], G[j], s), kur, kw, od=o)
            A = self.kolo(0, 0, .12, 1.64, 4, PI / 4); [self.f_((A[i], A[(i + 1) % 4], (0, 0, 1.80)), wl, kw, od=(0, 0, 1.6)) for i in range(4)]; [self.f_((A[i], A[(i + 1) % 4], (0, 0, 1.48)), sk, kw, od=(0, 0, 1.6)) for i in (0, 3)]

    # ---------------------------------------------------------------- piętra po obrysie
    def pietra(self, P, z0, hs, glab=4.6, pas_h=.45, bialy=False, wysuw=0.0, noc=None, wolne=None, scinek=None, sal=3, klucz='p', slup=1.7, wnetrze=None, zloto=(), gest=None, dziura=None):
        """Szklane piętra po zamkniętym obrysie P (przeciwnie do zegara). `sal` — ile boków obrysu ma jedna sala; `bialy` — biały pas
        stropu wysunięty o `wysuw`; `wolne(k, x, y)` — tu ściany nie ma (wcięcie, atrium); `scinek(x, y)` — wysokość skośnego szczytu.
        `wnetrze` — obrys tylnych ścian sal, `gest(k)` — jaka część sal piętra ma meble (wysoko nikt ich nie zobaczy);
        `dziura` — obrys dziedzińca, który sufity bryły dalekiej mają omijać. Zwraca wysokość góry."""
        n = len(P); Q = wnetrze or odsuniety(P, -glab); sala, noc = self.sale_z_bliska(klucz, P, z0, len(hs), sal, noc); z = z0; E = odsuniety(P, wysuw) if wysuw else P; los = self.los.pod('pietra', klucz)
        for k, h in enumerate(hs):
            za, zb = z + pas_h, z + h; ton = PODLOGI[los.pod('ton', k // 3).i(0, len(PODLOGI) - 1)]; cie = los.pod('cieplo', k).szansa(.68); pelne = 0
            for i in range(n):
                j = (i + 1) % n; a, b, c, d = P[i], P[j], Q[i], Q[j]; mx, my = (a[0] + b[0]) / 2, (a[1] + b[1]) / 2
                if wolne and wolne(k, mx, my): continue
                ta, tb = (scinek(*a), scinek(*b)) if scinek else (1e9, 1e9)
                if max(ta, tb) <= z + .05: continue
                self.pas_stropu(E[i], E[j], a, b, z, za, bialy, wysuw, k in zloto, min(ta, tb))
                if max(ta, tb) <= za + .05: continue
                s = sala[i]; l = los.pod(k, s); la = los.pod(k, i); pal = noc[k][s % len(noc[k])]; zc = min(zb, (ta + tb) / 2) if scinek else zb
                q = [(*a, za), (*b, za), (*b, min(zb, tb)), (*a, min(zb, ta))]; W = math.dist(a, b); self.szyba(q, W, zb - za, max(1, round(W / slup)), um=[(0, 0), (1, 0), (1, (min(zb, tb) - za) / (zb - za)), (0, (min(zb, ta) - za) / (zb - za))])
                pelne += 1
                if zc - za > 1.2: self.pole_sali(a, b, c, d, za, zc - .02, pal, la, ton[k % 2], meble=zc - za > 2.0 and (gest is None or la.pod('m').u() < gest(k)), sciana=AKCENTY[l.i(0, len(AKCENTY) - 1)], cieplo=cie)
                if (i + 1) % sal == 0 and zc - za > 1.2 and not self.dal: g = lambda p, q_, t: (p[0] + (q_[0] - p[0]) * t, p[1] + (q_[1] - p[1]) * t); u, v = g(b, d, .06), d; M = SALA_JASNA if pal else SALA_CIEMNA; [self.f(((*u, za), (*v, za), (*v, zc - .02), (*u, zc - .02)), SCIANA if pal else mnoz(SCIANA, CIEMNIEJ), na=(sg * (a[0] - b[0]), sg * (a[1] - b[1]), 0), moc=M, dzien=DZIEN_JASNEJ if pal else DZIEN_CIEMNEJ) for sg in (1, -1)]
            if self.dal:          # sufit rzuca cień na piętro (mapa cienia rysuje spody): bez niego z daleka słońce zalewa wszystkie sale
                if dziura: self.plyta_z_dziura(P, dziura, zb - .02, SUFIT)
                elif pelne == n and not scinek: self.f([(*p, zb - .02) for p in P], SUFIT, na=DOL, moc=0.0)
                else:
                    for i in range(n):
                        a, b, c, d = P[i], P[(i + 1) % n], Q[i], Q[(i + 1) % n]
                        if (wolne and wolne(k, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2)) or (scinek and min(scinek(*a), scinek(*b)) < zb): continue
                        self.f(((*a, zb - .02), (*b, zb - .02), (*d, zb - .02), (*c, zb - .02)), SUFIT, na=DOL, moc=0.0)
            z += h
        return z

    def plyta_z_dziura(self, F, K, z, barwa):
        """Spód stropu między obrysem F i dziedzińcem K (oba gwiaździste względem środka)."""
        kat = lambda p: math.atan2(p[1], p[0]) % TAU; A = sorted([(kat(p), p, 0) for p in F] + [(kat(p), p, 1) for p in K]); pf, pk = max(F, key=kat), max(K, key=kat)
        for _, p, t in A + A[:1]:
            q = (pf, p, pk) if t == 0 else (pk, pf, p)
            if min(math.dist(q[0], q[1]), math.dist(q[1], q[2]), math.dist(q[0], q[2])) > 1e-6: self.f([(*v, z) for v in q], barwa, na=DOL, moc=0.0)
            if t == 0: pf = p
            else: pk = p

    def pas_stropu(self, e, f, a, b, z0, z1, bialy, wysuw, zloto, szczyt=1e9):
        z1 = min(z1, szczyt)
        if z1 - z0 < .06: return
        S = self.S; mat, bar = ('okladzina', BIELA) if bialy else ('grafit', (1.0, 1.05, 1.1)); S.wielokat(((*e, z0), (*f, z0), (*f, z1), (*e, z1)), mat, barwa=bar)
        if wysuw: S.wielokat(((*e, z1), (*f, z1), (*b, z1), (*a, z1)), mat, barwa=bar)
        if wysuw and not self.dal: S.wielokat(((*f, z0), (*e, z0), (*a, z0), (*b, z0)), mat, barwa=bar)
        if zloto and not self.dal: E = odsuniety([e, f, b, a], .03); S.wielokat(((*E[0], z0 + .19), (*E[1], z0 + .19), (*E[1], z0 + .28), (*E[0], z0 + .28)), 'zloto')

    def zebra(self, P, z0, z1, co=1, wy=.45, sz=.22, gora=None):
        """Białe pionowe żebra na wierzchołkach obrysu; w bryle dalekiej co drugie, jako jedna ściana."""
        N = odsuniety(P, 1.0); co = co * (2 if self.dal else 1)
        for i in range(0, len(P), co):
            (x, y), (nx, ny) = P[i], (N[i][0] - P[i][0], N[i][1] - P[i][1]); l = math.sqrt(nx * nx + ny * ny) or 1; nx /= l; ny /= l; tx, ty = -ny * sz / 2, nx * sz / 2; zt = min(z1, gora(x, y) - .1) if gora else z1
            if zt - z0 < 1: continue
            a, b = (x - tx, y - ty), (x + tx, y + ty); c, d = (b[0] + nx * wy, b[1] + ny * wy), (a[0] + nx * wy, a[1] + ny * wy)
            for p, q in ((a, d), (d, c), (c, b)): self.S.wielokat(((*p, z0), (*q, z0), (*q, zt), (*p, zt)), 'okladzina', barwa=BIELA)

    def attyka(self, P, z, h=.9, t=.5, dach=True, zloto=True):
        """Biała krawędź dachu; `dach` — jasna płyta w środku."""
        I = odsuniety(P, -t); n = len(P)
        for i in range(n):
            j = (i + 1) % n; self.S.wielokat(((*P[i], z), (*P[j], z), (*P[j], z + h), (*P[i], z + h)), 'okladzina', barwa=BIELA); self.S.wielokat(((*P[i], z + h), (*P[j], z + h), (*I[j], z + h), (*I[i], z + h)), 'okladzina', barwa=BIELA)
            self.S.wielokat(((*I[j], z), (*I[i], z), (*I[i], z + h), (*I[j], z + h)), 'okladzina', barwa=BIELA)
            if zloto: E = odsuniety(P, .03); self.S.wielokat(((*E[i], z + h * .40), (*E[j], z + h * .40), (*E[j], z + h * .60), (*E[i], z + h * .60)), 'zloto')
        if dach: self.S.wielokat([(*p, z) for p in P], 'dach', barwa=(1.32, 1.28, 1.18))
        return I

    # ---------------------------------------------------------------- dachy i wcięcia wysokich budynków
    def ladowisko(self, x, y, z, R, los, auto=True):
        """Okrągłe lądowisko aut latających: jasna tarcza, złoty krąg, światła na obwodzie i zaparkowany wóz."""
        n = 12 if self.dal else 28; self.walec(x, y, R, z, z + .5, n, GRAFIT); self.tarcza(x, y, R - .1, z + .5, n, (.60, .58, .52)); self.obrecz(x, y, R * .60, R * .69, z + .54, n, ZLOTO, moc=.12, dzien=.3); self.obrecz(x, y, R - .55, R - .25, z + .54, n, CYJAN, moc=.20, dzien=.3)
        if not self.dal: self.tarcza(x, y, R * .16, z + .54, 10, GRAFIT)
        for i in range(4 if self.dal else 8): a = TAU * i / (4 if self.dal else 8); self.prost(x + (R - .2) * math.cos(a) - .13, x + (R - .2) * math.cos(a) + .13, y + (R - .2) * math.sin(a) - .13, y + (R - .2) * math.sin(a) + .13, z + .5, z + .78, (.75, .92, 1.0), moc=.40, dzien=.2)
        self.lampa(x, y, z + 3.0, 5.0, 2.0, 1)
        if auto: self.auto(x + R * .1, y - R * .1, z + .56, los.u(0, TAU), los.wybor((KORAL, BIEL, MORSKI, MIOD, GRANAT)))

    def auto(self, x, y, z, kat, k):
        """Latające auto na postoju."""
        with self.S.obrot(kat, x, y, z):
            O = lambda zz, d, s=1.0: [(px * s, py * (1 - d), zz) for px, py in ((2.3, -.42), (2.3, .42), (1.55, .94), (-1.8, 1.0), (-2.3, .72), (-2.3, -.72), (-1.8, -1.0), (1.55, -.94))]; C = lambda a, b, h, zz: [(a, -h, zz), (a, h, zz), (b, h, zz), (b, -h, zz)]
            if self.dal: self.bryla(O(.1, .1), O(.8, .1), k, k); return
            self.bryla(O(.14, .22, .9), O(.38, 0), GRAFIT); self.bryla(O(.38, 0), O(.72, .10, .97), k, k); self.bryla(C(1.05, -1.45, .74, .72), C(.25, -1.0, .54, 1.2), (.03, .09, .11), k); [self.prost(-2.0, -.9, s * 1.02 - .13, s * 1.02 + .13, .18, .46, GRAFIT, bez='') for s in (-1, 1)]

    def zielona_sciana(self, x0, x1, y, z0, z1, los, d=-1):
        """Pionowy ogród: pola roślin w wielu odcieniach na białej płycie, między nimi pionowe linie światła. `d` — strona lica (±1 osi y)."""
        w = x1 - x0; kol = max(2, int(round(w / 1.7))); wier = max(3, int(round((z1 - z0) / (4.5 if self.dal else 2.3)))); self.prost(x0 - .15, x1 + .15, min(y, y - d * .35), max(y, y - d * .35), z0, z1 + .3, BIEL, moc=.05)
        for i in range(kol):
            for j in range(wier):
                l = los.pod(i, j); a, b = x0 + w * i / kol + .08, x0 + w * (i + 1) / kol - .08; c, e = z0 + (z1 - z0) * j / wier, z0 + (z1 - z0) * (j + 1) / wier; self.f(((a, y + d * .03, c), (b, y + d * .03, c), (b, y + d * .03, e), (a, y + d * .03, e)), mnoz(miesz(LISC_C, LISC_J, l.u(.15, .8)), l.u(.85, 1.15)), na=(0, d, 0), moc=.13, dzien=.5)
                for q in range(0 if self.dal else 3): px, pz = l.u(a + .2, b - .2), l.u(c + .3, e - .2); r = l.u(.28, .5); g = l.u(0, TAU); self.lisc(((px, y + d * .05, pz), (px + r * math.cos(g), y + d * .30, pz + r * .5 * math.sin(g) - .12), (px + r * .4, y + d * .42, pz - r * 1.1), (px - r * .7, y + d * .22, pz - r * .5)), [(0, d, .3)] * 4, (KORAL, ROZ, MIOD)[q] if l.szansa(.10) else miesz(LISC_C, LISC_J, l.u(.4, 1)), dwie=True)
        for i in range(kol + 1): x = x0 + w * i / kol; self.f(((x - .05, y + d * .05, z0), (x + .05, y + d * .05, z0), (x + .05, y + d * .05, z1), (x - .05, y + d * .05, z1)), JASNE, na=(0, d, 0), moc=.30, dzien=.3)


    def portal(self, x, y, sz=12.0, h=10.0, g=.9, r=4.0, wy=2.0):
        """Wejście: biały łuk przed licem, w nim szkło, drzwi i okap."""
        L = lamana([(x - sz / 2, .14), (x - sz / 2, h), (x + sz / 2, h), (x + sz / 2, .14)], [0, r, r, 0], 2 if self.dal else 7); wstega(self.S, L, y - wy, y + .6, g); self.wejscie(x, y - .35, min(6.0, sz * .5), 3.8, wy + 1.2)

    def kopula(self, P, z, h, pier=5, wyk=2.0):
        """Szklana kopuła nad obrysem P (siatka prawdziwych tafli) z białymi żebrami."""
        cx, cy = sum(p[0] for p in P) / len(P), sum(p[1] for p in P) / len(P); n = len(P); pier = 3 if self.dal else pier; F = lambda i, s: (cx + (P[i % n][0] - cx) * s, cy + (P[i % n][1] - cy) * s, z + h * (1 - s ** wyk))
        for j in range(pier):
            s0, s1 = 1 - j / pier, 1 - (j + 1) / pier
            for i in range(n):
                q = (F(i, s0), F(i + 1, s0), F(i + 1, s1), F(i, s1)) if j < pier - 1 else (F(i, s0), F(i + 1, s0), (cx, cy, z + h)); self.szyba(q, math.dist(q[0], q[1]), math.dist(q[1], q[2]), 1, um=None if len(q) == 4 else ((0, 0), (1, 0), (.5, 1)))
        co = max(1, n // 8)
        for i in range(0, n, co):
            for j in range(pier):
                s0, s1 = 1 - j / pier, 1 - (j + 1) / pier; a, b = F(i, s0), F(i, s1); self.S.pret((a[0], a[1], a[2] + .08), (b[0], b[1], b[2] + .08), .16, 'okladzina', barwa=BIELA)
