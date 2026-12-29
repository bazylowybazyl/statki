# -*- coding: utf-8 -*-
# BIURA TERRA NOVY: modele do gry. Bryły zatwierdzone na planszy sylwetek (`bryly.py`), tu z prawdziwym szkłem i wnętrzem.
# Rzuty to całe komórki strefy (k · 26 − 0,3 m), a chodnik sięga granicy działki, więc sąsiednie działki stykają się bez luk.
# Układ: środek rzutu w (0, 0), front −Y, +Z góra. Każda funkcja buduje oba poziomy szczegółu (`b.dal` — bryła daleka).
import math
from wnetrza import *          # noqa: F401,F403
from wnetrza import Biuro, GORA, DOL, odsuniety, DESKA, DESKA2, WYKLAD, WYKLAD2, LASTRYKO, LASTRYKO2, SCIANA, SUFIT, DACH
from skorupa import BIEL as BIELA, RAMA, prostokat, owal, odsun, gesto, _strona, wstega, okap
from rysik import *          # noqa: F401,F403

PI = math.pi
BRUK, BRUK2 = (1.0, .95, .85), (.80, .74, .64)


# ================================================================ wspólne klocki
class Model(Biuro):
    def lampa(self, x, y, z, moc, r2=1.0, strefa=0):
        """W bryle dalekiej nie ma mebli, ludzi ani pasów światła, więc lampy świecą o 15% mocniej: przy oddalaniu kamery budynek nie przygasa."""
        super().lampa(x, y, z, moc * (1.15 if self.dal else 1.0), r2, strefa)

    def plat(self, pts, mat, na, **kw):
        """Ściana dowolnej roli odwrócona w stronę `na`."""
        nx = ny = nz = 0.0; n = len(pts)
        for i in range(n): a, b = pts[i], pts[(i + 1) % n]; nx += (a[1] - b[1]) * (a[2] + b[2]); ny += (a[2] - b[2]) * (a[0] + b[0]); nz += (a[0] - b[0]) * (a[1] + b[1])
        self.S.wielokat(pts if nx * na[0] + ny * na[1] + nz * na[2] >= 0 else pts[::-1], mat, **kw)

    def dzialka(self, dl, gl):
        self.S.prost(-dl / 2, dl / 2, -gl / 2, gl / 2, 0, .14, 'nawierzchnia', barwa=BRUK)

    def bruk(self, x0, x1, y0, y1, k=BRUK2):
        if not self.dal: self.S.pg(x0, x1, y0, y1, .17, 'nawierzchnia', barwa=k)

    def okna(self, x, y0, y1, z0, z1, prawa, slup=1.6):
        """Malowane okno biura w białej ścianie bocznej (rola 23)."""
        with self.S.lokal(1 + ((57 << 14) | (int(abs(x) * 40 + z0 * 13 + abs(y0) * 7) & 16383))): (self.S.pp if prawa else self.S.pl)(y0, y1, z0, z1, x + (.04 if prawa else -.04), 'okno-biuro', par=(y1 - y0, z1 - z0, float(max(1, round((y1 - y0) / slup)))), los=(.2, .3, .5), barwa=RAMA)

    def wejscie(self, x, y, sz=4.0, h=3.5, wy=3.0):
        """Drzwi z białym okapem; lico do ulicy (−Y)."""
        with self.S.lokal(0): self.S.pf(x - sz / 2, x + sz / 2, .16, h, y - .06, 'drzwi', par=(sz, h - .16, float(round(sz))), barwa=RAMA)
        a, b = x - sz / 2 - 1.6, x + sz / 2 + 1.6; P = prostokat(a, b, y - wy, y - .1, 1.2, 1 if self.dal else 4); z = h + .15; n = len(P)
        for i in range(n): p, q = P[i], P[(i + 1) % n]; self.S.wielokat(((*p, z), (*q, z), (*q, z + .34), (*p, z + .34)), 'okladzina', barwa=BIELA)
        self.S.wielokat([(*p, z + .34) for p in P], 'okladzina', barwa=BIELA); self.f([(*p, z) for p in P], CIEPLE, na=DOL, moc=.16, dzien=.4); self.lampa(x, y - wy / 2, z - .3, 3.0, .8, 1)
        for px in (a + .5, b - .5): self.S.prost(px - .07, px + .07, y - wy + .4, y - wy + .54, .14, z, 'okladzina', bez='dg', barwa=BIELA)

    def balustrada(self, P, z, zamknieta=False, h=1.0):
        """Szklana balustrada z jasną poręczą wzdłuż łamanej (2D); widoczna z obu stron."""
        for p, q in zip(P, P[1:] + (P[:1] if zamknieta else [])):
            self.scianka(p, q, z, z + h, SZKLO); self.scianka(q, p, z, z + h, SZKLO)
            if self.dal: continue
            dx, dy = q[0] - p[0], q[1] - p[1]; l = math.sqrt(dx * dx + dy * dy) or 1; n = (dy / l * .06, -dx / l * .06); self.f(((p[0] + n[0], p[1] + n[1], z + h), (q[0] + n[0], q[1] + n[1], z + h), (q[0] - n[0], q[1] - n[1], z + h), (p[0] - n[0], p[1] - n[1], z + h)), BIEL, na=GORA)

    # ---------------------------------------------------------------- dachy
    def taras(self, x0, x1, y0, y1, z, los, stoly=4, pergola=True):
        """Taras z desek: stoliki pod parasolami, pergola z kanapami, donice przy brzegu."""
        self.deski(x0, x1, y0, y1, z + .03); w, g = x1 - x0, y1 - y0; self.balustrada([(x0, y0), (x1, y0), (x1, y1), (x0, y1)], z + .03, True); B = (KORAL, MIOD, MORSKI, KORAL)
        yp = y1 - g * .34
        if pergola:
            a, b, c, d = x0 + .9, x1 - .9, yp, y1 - .7; h = 2.6
            for px in (a, b):
                for py in (c, d): self.prost(px - .07, px + .07, py - .07, py + .07, z, z + h, BIEL, bez='dg')
            for py in (c, d): self.prost(a - .3, b + .3, py - .08, py + .08, z + h, z + h + .2, BIEL, bez='' if not self.dal else 'd')
            n = 5 if self.dal else max(6, int((b - a) / .85))
            for i in range(n): px = a + (b - a) * (i + .5) / n; self.f(((px - .14, c - .4, z + h + .22), (px + .14, c - .4, z + h + .22), (px + .14, d + .3, z + h + .22), (px - .14, d + .3, z + h + .22)), BIEL, na=GORA)
            m = (c + d) / 2; self.kanapa(a + 1.2, m, z + .03, 0.0, MORSKI, min(3.0, d - c - .4), los.pod('k1'), 2); self.kanapa(b - 1.2, m, z + .03, PI, KORAL, min(3.0, d - c - .4), los.pod('k2'), 1); self.lampa((a + b) / 2, m, z + 2.2, 2.4, .6, 1)
            if not self.dal: self.prost((a + b) / 2 - .6, (a + b) / 2 + .6, m - .5, m + .5, z, z + .42, DREWNO)
        kol = int(w / 5.0) if w > 16 else 2 if w > 8 else 1; stoly = kol * max(1, int((yp - y0 - 1.6) / 3.8)) if w > 16 else stoly          # szeroki taras: stoliki na całej długości
        for i in range(stoly):
            rz = (stoly + kol - 1) // kol; px = x0 + w * ((i % kol) + .5) / kol + los.u(-.3, .3); py = y0 + 1.7 + (yp - y0 - 2.6) * ((i // kol) + .5) / rz; self.stolik(px, py, z + .03, los.pod('s', i), B[i % 4], los.wybor((1, 2, 2, 3)))
        for i in range(max(1, int(w / 4.4))):          # girlandy od pergoli do balustrady
            px = x0 + w * (i + .5) / max(1, int(w / 4.4)); self.girlanda([(px, yp - .3), (px, y0 + .25)], z + 2.95, slupki=[(px, y0 + .2)] + ([] if pergola else [(px, yp)]))
        for i in range(max(2, int(w / 4.2))): n = max(2, int(w / 4.2)); self.donica(x0 + w * (i + .5) / n, y0 + .45, z, los.pod('d', i), 1.9, .6, 0.0, .55, (None, KORAL, None, ROZ)[i % 4])
        for i in range(2): l = los.pod('o', i); self.osoba(x0 + w * l.u(.15, .85), y0 + 1.1 + l.u(0, .3), z + .03, -PI / 2 + l.u(-.5, .5), l)

    def ogrod(self, x0, x1, y0, y1, z, los, drzew=4, H=5.4):
        """Ogród na dachu: trawnik w białym murku, kręta ścieżka, drzewa liściaste, kwitnące krzewy, ławki i ludzie."""
        P = prostokat(x0, x1, y0, y1, 0 if self.dal else 1.3, 3); self.trawnik(P, z); zt = z + (.46 if self.dal else .36); W, G = x1 - x0, y1 - y0;          # trawa bryły dalekiej leży równo z murkiem
        dlugi = W > 1.25 * G; dl, sz = (W, G) if dlugi else (G, W); f = los.u(0, 6)
        fala = lambda t: .5 + .20 * math.sin(t * 4.4 * max(1.0, dl / 17) + f); M = lambda t, s: (x0 + .3 + (W - .6) * t, y0 + G * s) if dlugi else (x0 + W * s, y0 + .3 + (G - .6) * t); n = max(4, int(dl / 5)) if self.dal else max(9, int(dl / 1.9)); T = [i / n for i in range(n + 1)]; h = .75 / sz; ogr = lambda s, m: max(m / sz, min(1 - m / sz, s)); lz = self.lekkie; drzew = max(drzew, int(W * G / (48 if lz >= 1 else 56)))
        for a, b in zip(T, T[1:]): self.f([(*M(a, fala(a) - h), zt + .03), (*M(b, fala(b) - h), zt + .03), (*M(b, fala(b) + h), zt + .03), (*M(a, fala(a) + h), zt + .03)], LASTRYKO, na=GORA)
        st = []
        for i in range(drzew):
            l = los.pod('drz', i); t = (i + .5) / drzew + l.u(-.05, .05) * min(1, 4 / drzew); s = 1 if i % 2 else -1; R = l.u(1.7, 2.2); q = M(t, ogr(fala(t) + s * (R * .72 + .9 + l.u(0, .5) * max(0, sz * .5 - 4)) / sz, 1.2)); st.append((*q, R)); self.drzewo(*q, zt, H * l.u(.85, 1.15), R, l)
        m = max(3, int(W * G / 60)) if self.dal else max(8, int(W * G / (14 if lz >= 1 else 25)))
        for i in range(m):
            l = los.pod('krz', i); t = (i + .5) / m; s = -1 if i % 2 else 1; q = M(t, ogr(fala(t) + s * l.u(1.3, max(1.4, sz * .42)) / sz, .8))
            if any((q[0] - a) ** 2 + (q[1] - c) ** 2 < .5 for a, c, _ in st): continue
            self.krzew(*q, zt - .03, l.u(.55, .8), l.u(.6, .95), l, lisci=11, kwiat=(KORAL, ROZ, MIOD, (.80, .74, .62), None)[i % 5])
        k = max(2, int(dl / 9))
        for i in range(k):
            t = (i + .3) / k; s = 1 if i % 2 else -1; q = M(t, fala(t) + s * 1.05 / sz); kat = (-PI / 2 * s) if dlugi else (PI if s > 0 else 0.0); wx, wy = (.9, .22) if dlugi else (.22, .9); (None if self.dal else self.prost(q[0] - wx, q[0] + wx, q[1] - wy, q[1] + wy, zt, zt + .44, DREWNO)); self.osoba(*q, zt + .02, kat, los.pod('l', i), siedzi=True)
        for i in range(max(3, int(dl / 6))): l = los.pod('sp', i); t = l.u(.08, .92); q = M(t, fala(t) + l.u(-.3, .3) / sz); self.osoba(*q, zt + .03, l.wybor((0.0, PI) if dlugi else (PI / 2, -PI / 2)) + l.u(-.4, .4), l, idzie=True)
        for i in range(max(3, int(dl / 5.2))): t = (i + .5) / max(3, int(dl / 5.2)); s = 1 if any(q % 2 == 0 and abs(t - (q + .3) / k) * dl < 1.5 for q in range(k)) else -1; self.kinkiet(*M(t, fala(t) + s * .95 / sz), zt)          # słupek po drugiej stronie ścieżki niż ławka

    def slonce(self, x0, x1, y0, y1, z, los):
        """Dach techniczny: rzędy paneli słonecznych, centrala w białej osłonie i świetlik."""
        self.f(((x0, y0, z + .02), (x1, y0, z + .02), (x1, y1, z + .02), (x0, y1, z + .02)), DACH, na=GORA); w, g = x1 - x0, y1 - y0; self.panele(x0 + .5, x1 - .5, y0 + .5, y0 + g * .60, z, 2.3)
        a, b, c, d = x0 + w * .08, x0 + w * .50, y1 - g * .29, y1 - .8; self.S.prost(a, b, c, d, z, z + 1.7, 'okladzina', barwa=BIELA, mg='dach');
        if not self.dal:
            self.S.pf(a + .4, b - .4, z + .35, z + 1.35, c - .03, 'urzadzenia', par=(2.0, 0.0, 0.0), barwa=(.5, .51, .52)); n = max(1, int((b - a) / 2.0))
            for i in range(n): cx, cy = a + (b - a) * (i + .5) / n, (c + d) / 2; self.S.prost(cx - .7, cx + .7, cy - .7, cy + .7, z + 1.7, z + 2.05, 'grafit', bez='dg'); self.S.pg(cx - .7, cx + .7, cy - .7, cy + .7, z + 2.05, 'urzadzenia', par=(3.0, 0.0, 0.0), barwa=(.6, .61, .62))
        self.swietlik(x0 + w * .77, y1 - g * .19, z, min(1.9, w * .16))

    def swietlik(self, x, y, z, R):
        """Okrągły świetlik: biały kołnierz, pod szkłem jasna studnia światła."""
        n = 8 if self.dal else 16; K = owal(x, y, R, R, n); I = owal(x, y, R - .22, R - .22, n)
        for i in range(n):
            j = (i + 1) % n; self.S.wielokat(((*K[i], z), (*K[j], z), (*K[j], z + .5), (*K[i], z + .5)), 'okladzina', barwa=BIELA); self.S.wielokat(((*K[i], z + .5), (*K[j], z + .5), (*I[j], z + .5), (*I[i], z + .5)), 'okladzina', barwa=BIELA)
        self.f([(*p, z + .06) for p in I], miesz(JASNE, BIEL, .4), na=GORA, moc=.10, dzien=.7)
        if not self.dal:
            for a, k in ((.4, DREWNO), (2.6, KORAL), (4.5, MORSKI)): self.tarcza(x + R * .42 * math.cos(a), y + R * .42 * math.sin(a), R * .20, z + .10, 6, k, moc=.10, dzien=.6)
        self.S.wielokat([(*p, z + .46) for p in I], 'szyba', um=[(.5 + .5 * (p[0] - x) / R, .5 + .5 * (p[1] - y) / R) for p in I], par=(2 * R, 2 * R, 2.0), los=(.1, .1, .5), barwa=(1, 1, 1))

    # ---------------------------------------------------------------- otoczenie
    def szpaler(self, pkt, los, H=6.0, R=2.0):
        for i, (x, y) in enumerate(pkt):
            n = 4 if self.dal else 10; self.walec(x, y, 1.0, .14, .55, n, BIEL, czapka=ZIEMIA); self.drzewo(x, y, .5, H * los.pod(i).u(.9, 1.12), R, los.pod('d', i))

    def rabata(self, x0, x1, y0, y1, los, drzew=1, H=6.0, R=1.9, z=.14, kwiat=(KORAL, ROZ, (.80, .74, .62), MIOD, None)):
        """Podłużna rabata w białym murku: trawa, kwitnące krzewy i drzewa liściaste."""
        P = prostokat(x0, x1, y0, y1, 0 if self.dal else min(.7, (y1 - y0) * .45, (x1 - x0) * .45), 2); self.trawnik(P, z, .38); zt = z + .28; w, g = x1 - x0, y1 - y0; wzd = w >= g; dl = max(w, g); m = (max(1, int(dl / 4.5)) if self.dal else max(2, int(dl / 1.45))); ym, xm = (y0 + y1) / 2, (x0 + x1) / 2
        for i in range(drzew): t = (i + .5) / drzew; self.drzewo(x0 + w * t if wzd else xm, ym if wzd else y0 + g * t, zt, H * los.pod('h', i).u(.88, 1.14), R, los.pod('d', i))
        for i in range(m):
            t = (i + .5) / m; l = los.pod('k', i); o = l.u(-.14, .14) * min(w, g); r = min(.62, min(w, g) * .42) * l.u(.85, 1.15); self.krzew(x0 + w * t if wzd else xm + o, ym + o if wzd else y0 + g * t, zt - .03, r * (1.5 if self.dal else 1), l.u(.45, .8), l, lisci=9, kwiat=kwiat[i % len(kwiat)])

    def lawka(self, x, y, kat=0.0, dl=2.0):
        with self.S.obrot(kat, x, y, .14):
            self.prost(-dl / 2, dl / 2, -.24, .24, .34, .46, DREWNO, bez='d'); (None if self.dal else [self.prost(s * dl * .36 - .05, s * dl * .36 + .05, -.2, .2, 0, .34, BIEL, bez='dg') for s in (-1, 1)])

    def rowery(self, x, y, n, los, kat=0.0):
        """Stojak z hulajnogami i rowerami: rama, koła i siodło z cienkich brył."""
        if self.dal: return
        with self.S.obrot(kat, x, y, .14):
            for i in range(n):
                l = los.pod(i); k = l.wybor((KORAL, MORSKI, MIOD, BIEL)); px = i * .62; self.prost(px - .03, px + .03, -.55, .55, .34, .42, k, bez=''); self.prost(px - .03, px + .03, .42, .50, .42, 1.0, k, bez='d'); self.prost(px - .20, px + .20, .40, .46, .98, 1.04, GRAFIT, bez='d'); self.prost(px - .07, px + .07, -.38, -.10, .74, .82, GRAFIT, bez='d'); self.prost(px - .02, px + .02, -.28, -.22, .42, .74, GRAFIT, bez='dg')
                for q in (-.52, .52):
                    for d in (-1, 1): self.f([(px + d * .03, q + .30 * math.cos(TAU * j / 8), .30 + .30 * math.sin(TAU * j / 8)) for j in range(8)], GRAFIT, na=(d, 0, 0))

    def slupki(self, pkt):
        for x, y in pkt: self.kinkiet(x, y, .14, .95, 1.7)


def lamana(pts, R, n):
    """Łamana (x, z) z wierzchołkami zaokrąglonymi osobnymi promieniami."""
    W = [pts[0]]
    for i in range(1, len(pts) - 1):
        A, B, C = pts[i - 1], pts[i], pts[i + 1]; r = R[i]; u = (A[0] - B[0], A[1] - B[1]); v = (C[0] - B[0], C[1] - B[1]); lu, lv = math.hypot(*u), math.hypot(*v); u = (u[0] / lu, u[1] / lu); v = (v[0] / lv, v[1] / lv); r = min(r, lu * .49, lv * .49); S = (B[0] + (u[0] + v[0]) * r, B[1] + (u[1] + v[1]) * r); a0 = math.atan2(-v[1], -v[0]); a1 = math.atan2(-u[1], -u[0]); d = (a1 - a0 + PI) % (2 * PI) - PI
        W += [(S[0] + r * math.cos(a0 + d * k / n), S[1] + r * math.sin(a0 + d * k / n)) for k in range(n + 1)]
    return W + [pts[-1]]


# ================================================================ 1. PRACOWNIE
def pracownie(b, segm, wejscie_w=1):
    """Biała wstęga złożona w pracownie różnej wysokości. `segm`: (długość, 'H' dwa piętra albo 'L' jedno, dach, parter, piętro)."""
    S, los = b.S, b.los; Y0, Y1, yg, yt = -8.4, 9.2, -7.0, 7.9; A, B, g = 5.5, 10.1, .65; zp, zs = .2, A - g; XM = 23.3; b.dzialka(51.7, 25.7)
    k = 2 * XM / sum(s[0] for s in segm); X = [-XM]; [X.append(X[-1] + s[0] * k) for s in segm]; top = [B if s[1] == 'H' else A for s in segm]
    pts, R = [(-XM, .14), (-XM, top[0])], [0, 1.7]
    for i in range(1, len(segm)):
        if top[i] == top[i - 1]: continue
        w_dol = top[i] < top[i - 1]; pts += [(X[i], top[i - 1]), (X[i], top[i])]; R += [1.7, .7] if w_dol else [.7, 1.7]
    pts += [(XM, top[-1]), (XM, .14)]; R += [1.7, 0]; L = lamana(pts, R, 2 if b.dal else 5); wstega(S, L, Y0, Y1, g)
    for i in range(1, len(pts) - 1):          # biała pacha w załamaniu, gdzie wstęga skręca do wnętrza
        if R[i] != .7: continue
        u = (pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); s = 1 if u[1] < 0 else -1; xc, zc = pts[i][0] - s * g, pts[i][1] - g; r = .7 + g; cx, cz = pts[i][0] + s * .7, pts[i][1] + .7; m = 2 if b.dal else 5
        luk = [(cx - s * r * math.cos(PI / 2 * j / m), cz - r * math.sin(PI / 2 * j / m)) for j in range(m + 1)]
        for y, d in ((yg - .03, -1), (yt + .03, 1)): b.plat([(xc, y, zc)] + [(p, y, q) for p, q in luk], 'okladzina', (0, d, 0), barwa=BIELA)
    n = len(segm)
    for i, (dl, h, dach, parter, pietro) in enumerate(segm):
        l = los.pod('s', i); x0, x1 = X[i], X[i + 1]; xa = x0 + (g if i == 0 or top[i - 1] < top[i] else .07); xb = x1 - (g if i == n - 1 or top[i + 1] < top[i] else .07); pa, pb = x0 + (g if i == 0 else .07), x1 - (g if i == n - 1 else .07)
        pokoj(b, parter, pa, pb, yg, yt, zp, zs - .01, l.pod('p')); b.szyby(pa, pb, zp - .04, zs, yg); b.szyby(pa, pb, zp - .04, zs, yt, True)
        if i: b.sciana((x0, yg + .1), (x0, yt - .1), zp, zs - .01)
        if h == 'H':
            S.prost(xa - .05, xb + .05, yg - .42, yt + .42, zs, zs + .42, 'okladzina', barwa=BIELA, bez='lp' + ('' if b.dal else ''))
            pokoj(b, pietro, xa, xb, yg, yt, zs + .43, B - g - .01, l.pod('g')); b.szyby(xa, xb, zs + .42, B - g, yg); b.szyby(xa, xb, zs + .42, B - g, yt, True)
        # okna w białych ścianach: szczyty budynku i ściana nad niższym dachem
        for prawa, xx, wolny in ((False, x0, i == 0), (True, x1, i == n - 1)):
            if wolny: b.okna(xx, -4.6, 5.4, 1.1, 3.9, prawa)
            if h == 'H' and (wolny or (top[i + 1] if prawa else top[i - 1]) < top[i]): b.okna(xx, -4.6, 5.4, A + (.75 if wolny else 1.0), B - 1.9, prawa)
        m = .55; dx0 = x0 + (m if i == 0 or top[i - 1] <= top[i] else .25); dx1 = x1 - (m if i == n - 1 or top[i + 1] <= top[i] else .25); zd = top[i]; pola = ((dach, 1.0),) if isinstance(dach, str) else dach; u = dx0          # dach dzielony wzdłuż: (rodzaj, udział)…
        for q, (rodz, ud) in enumerate(pola): v = u + (dx1 - dx0) * ud; {'taras': b.taras, 'ogrod': b.ogrod, 'slonce': b.slonce}[rodz](u, v - (.5 if q < len(pola) - 1 else 0), Y0 + .6, Y1 - .6, zd, l.pod('dach', q) if q else l.pod('dach')); u = v
        if i == wejscie_w: xw = (x0 + x1) / 2; b.wejscie(xw, yg, 4.2, 3.5, 3.6); b.bruk(xw - 2.6, xw + 2.6, -12.85, Y0)
    l = los.pod('otoczenie'); xw = (X[wejscie_w] + X[wejscie_w + 1]) / 2          # pas przy ulicy, boki i tył działki
    wolne = [(-25.3, xw - 3.4), (xw + 3.4, 25.3)]; nr = 0
    for p, q in wolne:
        m = max(1, int((q - p) / 8.2)); w = (q - p) / m
        for i in range(m):
            c = p + w * (i + .5); nr += 1; b.rabata(c - w * .5 + .4, c + w * .5 - 2.2, -12.0, -10.3, l.pod('r', nr), 1, 5.6, 1.6); (b.rowery(c + w * .5 - 1.75, -11.0, 3, l.pod('ro', nr)) if nr % 3 == 1 else b.lawka(c + w * .5 - .9, -11.2, PI / 2)); b.kinkiet(c + w * .5 - .15, -12.35, .14, .95, 1.7)
    for s in (-1, 1): b.rabata(min(s * 24.3, s * 25.5), max(s * 24.3, s * 25.5), -8.6, 8.6, l.pod('bok', s), 0, kwiat=(None, (.80, .74, .62), None, ROZ))
    for i, x in enumerate((-19.6, -9.8, 0, 9.8, 19.6)): b.rabata(x - 3.4, x + 3.4, 10.7, 12.1, l.pod('t', i), 1 if i % 2 == 0 else 0, 5.2, 1.4); (None if i == 4 else b.lawka(x + 4.9, 11.4))

# ================================================================ pokoje
def pokoj(b, rodzaj, x0, x1, y0, y1, z0, z1, los):
    """Sala w budynku o prostych ścianach. rodzaj: open | modele | hol | narady; z dopiskiem `-noc` nocą zgaszona."""
    noc = rodzaj.endswith('-noc'); rodzaj = rodzaj.split('-')[0]; w = x1 - x0; xm = (x0 + x1) / 2; ton = {'open': (WYKLAD, WYKLAD2), 'modele': (LASTRYKO, LASTRYKO2), 'hol': (LASTRYKO, LASTRYKO2), 'narady': (DESKA, DESKA2)}[rodzaj]
    nr = b.sala(x0, x1, y0, y1, z0, z1, not noc, podloga=ton, moc=3.0 if z1 - z0 > 4.3 else 2.5); pal = not noc; zaj = .66 if pal else .28
    def trzon(a, c, k=SCIANA): b.prost(a, c, -.2, 2.3, z0, z1 - .02, k); (None if b.dal else (b.regal(a + .3, c - .3, -.56, z0, los.pod('r1'), d=-1), b.regal(a + .3, c - .3, 2.64, z0, los.pod('r2'), d=1)))
    if rodzaj == 'open':
        n = max(1, int((w - .6) / 4.1)); trzon(xm - min(2.6, w * .2), xm + min(2.6, w * .2), (MORSKI, KORAL, SCIANA)[los.i(0, 2)])
        for i in range(n):
            x = x0 + w * (i + .5) / n
            for j, y in enumerate((y0 + 2.3, y1 - 2.4)): b.wyspa(x + los.u(-.15, .15), y, z0, 0.0, los.pod('w', i, j), 2, zaj, pal)
        for i, (x, y) in enumerate(((x0 + .7, y0 + .75), (x1 - .7, y1 - .75), (x1 - .7, 1.0))): b.donica(x, y, z0, los.pod('d', i), .7, .7, 0.0, .5)
        if pal: [b.osoba(x0 + w * los.u(.1, .9), los.wybor((-2.4, 3.9)) + los.u(-.3, .3), z0, los.u(0, TAU), los.pod('o', i), idzie=True) for i in range(max(1, n - 1))]
    elif rodzaj == 'modele':          # modelarnia: białe makiety miast na wielkich stołach
        n = max(1, int(w / 6.4))
        for i in range(n):
            x = x0 + w * (i + .5) / n; y = y0 + 3.1; b.prost(x - 1.9, x + 1.9, y - 1.15, y + 1.15, .0 + z0, z0 + .8, DREWNO, gora=(.70, .72, .66)); l = los.pod('m', i)
            for q in range(5 if b.dal else 16): u, v = l.u(-1.6, 1.6), l.u(-.9, .9); a = l.u(.10, .22); b.prost(x + u - a, x + u + a, y + v - a, y + v + a, z0 + .8, z0 + .86 + l.u(.08, .62) * (1.6 if q % 5 == 0 else .8), BIEL if q % 6 else MIOD)
            for q, (u, v, k) in enumerate(((-1.0, -1.65, PI / 2), (.6, -1.7, PI / 2), (2.35, .2, PI), (-.3, 1.65, -PI / 2))):
                if l.szansa(.8 if pal else .25): b.osoba(x + u, y + v, z0, k + l.u(-.3, .3), l.pod('o', q))
        trzon(xm - min(3.0, w * .22), xm + min(3.0, w * .22))
        for i in range(n): b.stol(x0 + w * (i + .5) / n, y1 - 2.2, z0, 0.0, los.pod('st', i), 3.4, 1.2, 6, 3 if pal else 0, BLAT)
    elif rodzaj == 'hol':
        b.recepcja(xm + w * .18, y0 + 5.4, z0, -PI / 2, los.pod('rec'), min(4.4, w * .34)); b.f(((xm + w * .18 - 3.0, y0 + 8.4, z0), (xm + w * .18 + 3.0, y0 + 8.4, z0), (xm + w * .18 + 3.0, y0 + 8.4, z1 - .02), (xm + w * .18 - 3.0, y0 + 8.4, z1 - .02)), MORSKI, na=(0, -1, 0)); b.prost(xm + w * .18 - 3.0, xm + w * .18 + 3.0, y0 + 8.42, y0 + 8.7, z0, z1 - .02, SCIANA, bez='df')
        for i, (x, kat, k) in enumerate(((x0 + 1.5, 0.0, KORAL), (x0 + 5.2, PI, MIOD))): b.kanapa(x, y0 + 2.1, z0, kat, k, 2.6, los.pod('k', i), 1 + i)
        b.tarcza(x0 + 3.35, y0 + 2.1, 1.9, z0 + .02, 6 if b.dal else 12, (.60, .25, .12)); (None if b.dal else b.walec(x0 + 3.35, y0 + 2.1, .5, z0, z0 + .4, 8, DREWNO, czapka=DREWNO)); b.drzewo(x1 - 1.5, y0 + 1.6, z0 + .5, 3.6, 1.15, los.pod('fikus')); b.walec(x1 - 1.5, y0 + 1.6, .55, z0, z0 + .55, 5 if b.dal else 9, BIEL, czapka=ZIEMIA)
        for i in range(5): l = los.pod('o', i); b.osoba(xm + l.u(-.36, .3) * w, y0 + l.u(3.2, 4.4), z0, l.u(0, TAU), l, idzie=i % 2 == 0)
        b.stol(xm, y1 - 2.2, z0, 0.0, los.pod('st'), 3.6, 1.2, 6, 3, DREWNO)
        for i in range(0 if b.dal else 5): b.kula(xm + (i - 2) * w * .13, y0 + 3.4 + .5 * (-1) ** i, z1 - .9 - .25 * (i % 3), .22, JASNE, .36 if pal else 0.0, 4)
    else:          # narady: długi stół przy szybie, kuchnia z wyspą, kanapy
        b.stol(xm - w * .18, y0 + 2.4, z0, 0.0, los.pod('st'), min(5.4, w * .46), 1.5, 10, 7 if pal else 0); x = xm + w * .30; b.prost(x - 1.3, x + 1.3, y0 + 1.6, y0 + 2.5, z0, z0 + 1.0, MORSKI, gora=BIEL); [b.osoba(x - .7 + .8 * i, y0 + 3.0, z0, -PI / 2, los.pod('ku', i)) for i in range(2 if pal else 0)]
        trzon(xm - min(3.2, w * .24), xm + min(3.2, w * .24), MIOD); n = max(1, int((w - 1) / 4.4))
        for i in range(n): b.wyspa(x0 + w * (i + .5) / n, y1 - 2.4, z0, 0.0, los.pod('w', i), 2, zaj, pal)
    return nr


# ================================================================ 2. BIURO Z PATIO
def promienie(P, cx, cy, katy):
    """Punkty obrysu P widziane ze środka (cx, cy) pod podanymi kątami."""
    W = []
    for a in katy:
        dx, dy = math.cos(a), math.sin(a); t = 0.0
        for (ax, ay), (bx, by) in zip(P, P[1:] + P[:1]):
            ex, ey = bx - ax, by - ay; m = dx * ey - dy * ex
            if abs(m) < 1e-9: continue
            s = ((ax - cx) * ey - (ay - cy) * ex) / m; u = ((ax - cx) * dy - (ay - cy) * dx) / m
            if s > 0 and -1e-6 <= u <= 1 + 1e-6: t = max(t, s)
        W.append((cx + dx * t, cy + dy * t))
    return W


def elipsa(cx, cy, a, c, katy): return [(cx + math.cos(k) / math.sqrt((math.cos(k) / a) ** 2 + (math.sin(k) / c) ** 2), cy + math.sin(k) / math.sqrt((math.cos(k) / a) ** 2 + (math.sin(k) / c) ** 2)) for k in katy]


def patio(b, XM=11.4, otwory=((1.4, -.3, 4.3, 3.7),), dach=('slonce', 'taras'), dl=25.7, noc=(False, True)):
    """Płaski biały dach z okrągłymi otworami, przez które rosną drzewa; pod nim dwa szklane piętra dookoła ogrodu."""
    S, los = b.S, b.los; YM = 10.9; H, zs, g = 8.9, 4.45, .75; b.dzialka(dl, 25.7); k = len(otwory); w = 2 * XM / k
    for q, (ox, oy, a, c) in enumerate(otwory):          # każdy otwór ma swoje pole dachu i pięter; pola stykają się prostą linią
        xl, xr = -XM + w * q, -XM + w * (q + 1); l = los.pod('pole', q); brzeg = lambda d, r: pole_z_rogami(xl + (d if q == 0 else 0), xr - (d if q == k - 1 else 0), -YM + d, YM - d, r, q == 0, q == k - 1, 2 if b.dal else 6); zew, lico = brzeg(0, 4.6), brzeg(1.45, 3.4); P = gesto(zew, 14.0 if b.dal else 3.4); n = len(P); katy = [math.atan2(y - oy, x - ox) for x, y in P]
        Q, T, U = elipsa(ox, oy, a, c, katy), promienie(lico, ox, oy, katy), elipsa(ox, oy, a + .25, c + .25, katy); st = lambda p, r, d: abs(p[0] - (xl if d < 0 else xr)) < .02 and abs(r[0] - (xl if d < 0 else xr)) < .02
        for i in range(n):
            j = (i + 1) % n; styk = (q > 0 and st(P[i], P[j], -1)) or (q < k - 1 and st(P[i], P[j], 1))
            if not styk: S.wielokat(((*P[i], H), (*P[j], H), (*P[j], H + g), (*P[i], H + g)), 'okladzina', barwa=BIELA); LZ = odsun(P, .07 if b.dal else .03); zz = (H + .28, H + .50) if b.dal else (H + .31, H + .46); S.wielokat(((*LZ[i], zz[0]), (*LZ[j], zz[0]), (*LZ[j], zz[1]), (*LZ[i], zz[1])), 'zloto')
            S.wielokat(((*Q[j], H), (*Q[i], H), (*Q[i], H + g), (*Q[j], H + g)), 'okladzina', barwa=BIELA); S.wielokat(((*P[i], H + g), (*P[j], H + g), (*Q[j], H + g), (*Q[i], H + g)), 'okladzina', barwa=BIELA); S.wielokat(((*P[j], H), (*P[i], H), (*Q[i], H), (*Q[j], H)), 'okladzina', barwa=BIELA)
        wew = lambda x, y, m=0.0: ((x - ox) / (a + .25 + m)) ** 2 + ((y - oy) / (c + .25 + m)) ** 2 > 1
        for pi, (za, zb, ton) in enumerate(((.2, zs - .01, (LASTRYKO, LASTRYKO2)), (zs + .41, H - .01, (WYKLAD, WYKLAD2)))):
            pal = not (noc[pi] if q == 0 else noc[1 - pi]); nr = 100 + len(b.sale); b.sale.append(lambda P_, xl=xl, xr=xr, za=za, zb=zb, ox=ox, oy=oy, a=a, c=c: (P_[:, 0] > xl) & (P_[:, 0] < xr) & (np.abs(P_[:, 1]) < YM - 1.3) & (P_[:, 2] > za - .04) & (P_[:, 2] < zb + .04) & (((P_[:, 0] - ox) / (a + .2)) ** 2 + ((P_[:, 1] - oy) / (c + .2)) ** 2 > 1))
            for i in range(n):
                j = (i + 1) % n; b.f(((*T[i], za), (*T[j], za), (*U[j], za), (*U[i], za)), ton[i // 2 % 2], na=GORA); b.f(((*T[i], zb), (*T[j], zb), (*U[j], zb), (*U[i], zb)), SUFIT, na=DOL)
                if not ((q > 0 and st(T[i], T[j], -1)) or (q < k - 1 and st(T[i], T[j], 1))): W = math.dist(T[i], T[j]); b.szyba(((*T[i], za - .04), (*T[j], za - .04), (*T[j], zb), (*T[i], zb)), W, zb - za, max(1, round(W / 1.6)))
                W = math.dist(U[i], U[j]); b.szyba(((*U[j], za - .04), (*U[i], za - .04), (*U[i], zb), (*U[j], zb)), W, zb - za, 1)
                if pi == 0:          # biały strop z wysuniętą krawędzią
                    e = odsun(T, .42)
                    if not ((q > 0 and st(T[i], T[j], -1)) or (q < k - 1 and st(T[i], T[j], 1))): S.wielokat(((*e[i], zs), (*e[j], zs), (*e[j], zs + .4), (*e[i], zs + .4)), 'okladzina', barwa=BIELA); S.wielokat(((*e[i], zs + .4), (*e[j], zs + .4), (*T[j], zs + .4), (*T[i], zs + .4)), 'okladzina', barwa=BIELA); S.wielokat(((*e[j], zs), (*e[i], zs), (*T[i], zs), (*T[j], zs)), 'okladzina', barwa=BIELA)
                    S.wielokat(((*U[j], zs), (*U[i], zs), (*U[i], zs + .4), (*U[j], zs + .4)), 'okladzina', barwa=BIELA)
            for i in range(10):
                an = TAU * (i + .5) / 10; x, y = ox + (a + 2.6) * math.cos(an), oy + (c + 2.6) * math.sin(an)
                if not (xl + .8 < x < xr - .8 and abs(y) < YM - 2.2): continue
                if not b.dal: b.f(((x - .9, y - .1, zb - .04), (x + .9, y - .1, zb - .04), (x + .9, y + .1, zb - .04), (x - .9, y + .1, zb - .04)), JASNE, na=DOL, moc=.34 if pal else 0.0, dzien=.4)
                if pal: b.lampa(x, y, zb - .3, 3.4, .6, nr)
            lp = l.pod('wn', pi); xa, xb = xl + (2.0 if q == 0 else .4), xr - (2.0 if q == k - 1 else .4); m = max(1, int((xb - xa) / 4.4)); zaj = .66 if pal else .25; drzwi_x = (xl + 3.4) if q == 0 else None
            for i in range(m):
                for y in (-YM + 3.7, YM - 3.6):
                    x = xa + (xb - xa) * (i + .5) / m
                    if not wew(x, y, 1.15) or (pi == 0 and y < 0 and drzwi_x is not None and abs(x - drzwi_x) < 3.4): continue
                    b.wyspa(x, y, za, 0.0, lp.pod('w', i, y > 0), 2, zaj, pal)
            for i, x in enumerate((xa + .4, xb - .4)):
                if wew(x, oy, 1.4) and (i == 0 or q == k - 1): b.stol(x + (.5 if i == 0 else -.5), oy + 1.0, za, PI / 2, lp.pod('st', i), 3.0, 1.2, 6, 4 if pal else 0)
            if pi == 0 and q == 0: b.recepcja(drzwi_x + 1.6, -YM + 5.6, za, -PI / 2, lp.pod('rec'), 3.2); [b.osoba(drzwi_x + lp.u(-1.5, 3.0), -YM + lp.u(2.6, 4.2), za, lp.u(0, TAU), lp.pod('o', i), idzie=True) for i in range(3)]
            for i in range(4):
                t = lp.pod('sp', i); an = t.u(0, TAU); x, y = ox + (a + 1.2) * math.cos(an), oy + (c + 1.2) * math.sin(an)
                if xl + .5 < x < xr - .5 and pal: b.osoba(x, y, za, an + PI / 2, t, idzie=True)
        # ogród w otworze
        G = owal(ox, oy, a + .1, c + .1, 10 if b.dal else 24); b.f([(*p, .22) for p in G], (.10, .225, .042), na=GORA); b.f([(*p, .25) for p in owal(ox + a * .18, oy - c * .12, a * .50, c * .44, 7 if b.dal else 14)], LASTRYKO, na=GORA); lo = l.pod('ogrod')
        b.drzewo(ox - a * .16, oy + c * .28, .2, 12.6, 3.0, lo.pod('wielkie')); b.drzewo(ox + a * .58, oy + c * .30, .2, 7.2, 1.7, lo.pod('male')); b.drzewo(ox - a * .55, oy - c * .36, .2, 5.6, 1.5, lo.pod('m2'))
        for i in range(3 if b.dal else 9): an = TAU * i / (3 if b.dal else 9) + .2; b.krzew(ox + a * .84 * math.cos(an), oy + c * .84 * math.sin(an), .2, lo.u(.5, .75), lo.u(.5, .9), lo.pod('k', i), lisci=10, kwiat=(None, KORAL, None, ROZ)[i % 4])
        for i in range(3): b.osoba(ox + a * lo.u(0, .4), oy - c * lo.u(-.1, .4), .25, lo.u(0, TAU), lo.pod('o', i), siedzi=False)
        b.kinkiet(ox + a * .5, oy - c * .62, .22, .9, 4.5); b.kinkiet(ox - a * .3, oy + c * .75, .22, .9, 4.5); b.lampa(ox, oy, 5.0, 12.0, 2.0, 1); b.girlanda([(ox + (a + .15) * math.cos(TAU * i / 12), oy + (c + .15) * math.sin(TAU * i / 12)) for i in range(13)], H - .25, 1.9, .2, .9)
        # dach dookoła otworu
        zd = H + g; ld = l.pod('dach'); r = dach[q % len(dach)] if k > 1 else None; xi0, xi1 = xl + (1.6 if q == 0 else .8), xr - (1.6 if q == k - 1 else .8)
        lewo, prawo = (xi0, ox - a - 1.5), (ox + a + 1.5, xi1); E = elipsa(ox, oy, a + .45, c + .45, [TAU * i / (10 if b.dal else 30) for i in range(10 if b.dal else 30)]); b.balustrada(E, zd, True, .95); m = len(E); E1, E2 = elipsa(ox, oy, a + .75, c + .75, [TAU * i / m for i in range(m)]), elipsa(ox, oy, a + 1.25, c + 1.25, [TAU * i / m for i in range(m)])
        for i in range(m if not b.dal else 0):
            j = (i + 1) % m
            if i % 5 == 4: continue
            b.f(((*E1[i], zd + .45), (*E1[j], zd + .45), (*E2[j], zd + .45), (*E2[i], zd + .45)), DREWNO, na=GORA); b.scianka(E2[i], E2[j], zd + .1, zd + .45, BIEL)
        for i in range(3): an = lo.u(0, TAU); x, y = ox + (a + 1.0) * math.cos(an), oy + (c + 1.0) * math.sin(an); b.osoba(x, y, zd + .06, an, ld.pod('law', i), siedzi=True)
        for s, (u0, u1) in enumerate((lewo, prawo)):
            rodz = r or dach[s]
            if u1 - u0 < 2.6: continue
            if rodz == 'slonce': b.panele(u0, u1, -YM + 2.4, YM - 2.4, zd, 2.5); (b.swietlik((u0 + u1) / 2, YM - 1.9, zd, .9) if u1 - u0 > 3 else None)
            else: b.taras(u0, u1, -YM + 1.9, YM - 1.9, zd, ld.pod('t', s), 3, u1 - u0 > 4.4)
        for s, (v0, v1) in enumerate(((-YM + 1.2, oy - c - 1.7), (oy + c + 1.7, YM - 1.2))):
            u0, u1 = max(lewo[1] + .3, ox - a - 1.2), min(prawo[0] - .3, ox + a + 1.2)
            if v1 - v0 > 2.2: b.ogrod(u0, u1, v0, v1, zd, ld.pod('o', s), 1 + s, 3.4 + .6 * s)
    for x in (-XM + 1.5, XM - 1.5):
        for y in (-YM + 1.2, YM - 1.2): S.walec((x, y, .14), (x, y, H), .20, 'okladzina', n=4 if b.dal else 8, czapki='', barwa=BIELA)
    xd = -XM + 3.4 + 1.45; b.wejscie(xd, -YM + 1.45, 3.6, 3.3, 2.0); b.bruk(xd - 1.9, xd + 1.9, -12.85, -YM + 1.4); l = los.pod('otoczenie')
    m = max(1, int((dl - 8.6) / 5.4)); w = (dl - 8.6) / m; b.slupki([] if b.dal else [(-dl / 2 + 1.2, -12.2)] + [(-dl / 2 + 8.2 + w * (i + 1) - .20, -12.4) for i in range(m) if (m - 1 - i) % 2 == 0])          # w przerwach między rabatami, obok ławek
    for i in range(m): x = -dl / 2 + 8.2 + w * i; b.rabata(x, x + w - 1.6, -12.55, -11.25, l.pod('r', i), 0, kwiat=(KORAL, None, (.80, .74, .62), ROZ)); b.lawka(x + w - .8, -11.9, PI / 2, 1.2)
    for s in (-1, 1): b.rabata(min(s * (dl / 2 - 1.15), s * (dl / 2 - .2)), max(s * (dl / 2 - 1.15), s * (dl / 2 - .2)), -9.6, 9.6, l.pod('bok', s), 0, kwiat=(None, (.80, .74, .62), None))
    m = max(1, int(dl / 8.4)); [b.rabata(-dl / 2 + dl * (i + .08) / m, -dl / 2 + dl * (i + .92) / m, 11.3, 12.6, l.pod('t', i), 0, kwiat=(ROZ, None, MIOD)) for i in range(m)]


def pole_z_rogami(x0, x1, y0, y1, r, lewe, prawe, n):
    """Prostokąt przeciwnie do zegara; zaokrąglone tylko rogi na końcach budynku."""
    P = []
    for cx, cy, a, z in ((x1 - r, y0 + r, -PI / 2, prawe), (x1 - r, y1 - r, 0.0, prawe), (x0 + r, y1 - r, PI / 2, lewe), (x0 + r, y0 + r, PI, lewe)):
        if z: P += [(cx + r * math.cos(a + PI / 2 * i / n), cy + r * math.sin(a + PI / 2 * i / n)) for i in range(n + 1)]
        else: P.append((x1 if cx > (x0 + x1) / 2 else x0, y0 if a in (-PI / 2, PI) else y1))
    return P


# ================================================================ 3. PIERŚCIEŃ
def pierscien(b, dachy=('ogrod', 'slonce', 'taras', 'ogrod', 'slonce', 'taras'), noc=((), (3,), (5,)), faza=0.0):
    """Okrągłe biuro na trzy piętra z ogrodem w środku; od frontu przejście pod budynkiem prosto do ogrodu."""
    S, los = b.S, b.los; b.dzialka(51.7, 51.7); R, r = 23.4, 13.4; hs = (4.6, 4.0, 4.0); g = .42; n = 24 if b.dal else 48; P = lambda q, i, z: (q * math.cos(TAU * i / n - PI / 2), q * math.sin(TAU * i / n - PI / 2), z); brama = 2 if not b.dal else 1; wolne = lambda i: (i % n) < brama or (i % n) >= n - brama; z = .2; zt = []
    quad = lambda a0, a1, i, za, zb, mat, na, **kw: b.plat((P(a0, i, za), P(a0, i + 1, za), P(a1, i + 1, zb), P(a1, i, zb)), mat, na, **kw); kier = lambda i, s=1: (s * math.cos(TAU * (i + .5) / n - PI / 2), s * math.sin(TAU * (i + .5) / n - PI / 2), 0)
    for pi, h in enumerate(hs):
        za, zb = z, z + h - g; pierw = pi == 0; SEK = 6; seks = [0] * SEK
        for s in range(SEK):          # sześć sal na piętrze, część nocą zgaszona
            pal = s not in noc[pi]; a0, a1 = TAU * s / SEK, TAU * (s + 1) / SEK; nr = 100 + len(b.sale); seks[s] = (nr, pal)
            b.sale.append(lambda Q, a0=a0, a1=a1, za=za, zb=zb: (lambda k, q: (k >= a0 - .001) & (k < a1 + .001) & (q > r + .05) & (q < R - .05) & (Q[:, 2] > za - .04) & (Q[:, 2] < zb + .04))((np.arctan2(Q[:, 1], Q[:, 0]) + PI / 2) % TAU, np.sqrt(Q[:, 0] ** 2 + Q[:, 1] ** 2)))
        for i in range(n):
            if pierw and wolne(i):
                b.f((P(r, i, .19), P(r, i + 1, .19), P(R, i + 1, .19), P(R, i, .19)), LASTRYKO, na=GORA); quad(R + .9, r - .6, i, zb, zb, 'okladzina', DOL, barwa=BIELA)
                if not b.dal: b.f((P(r + 4, i, zb - .03), P(r + 4, i + 1, zb - .03), P(r + 5, i + 1, zb - .03), P(r + 5, i, zb - .03)), CIEPLE, na=DOL, moc=.30, dzien=.4)
            else:
                ton = ((LASTRYKO, LASTRYKO2), (DESKA, DESKA2), (WYKLAD, WYKLAD2))[pi]; b.f((P(r, i, za), P(R, i, za), P(R, i + 1, za), P(r, i + 1, za)), ton[i % 2], na=GORA); b.f((P(r, i, zb), P(R, i, zb), P(R, i + 1, zb), P(r, i + 1, zb)), SUFIT, na=DOL); W, V = TAU * R / n, TAU * r / n
                b.szyba((P(R, i, za - .02), P(R, i + 1, za - .02), P(R, i + 1, zb), P(R, i, zb)), W, zb - za, max(1, round(W / 1.6))); b.szyba((P(r, i + 1, za - .02), P(r, i, za - .02), P(r, i, zb), P(r, i + 1, zb)), V, zb - za, max(1, round(V / 1.8)))
            wy, we = (R + .95, r - .65) if pi < 2 else (R + 1.7, r - 1.2); zg = zb + (g if pi < 2 else .95)          # białe stropy; najwyższy jest okapem dachu
            quad(wy, wy, i, zb, zg, 'okladzina', kier(i), barwa=BIELA); quad(we, we, i, zb, zg, 'okladzina', kier(i, -1), barwa=BIELA); quad(wy, R, i, zb, zb, 'okladzina', DOL, barwa=BIELA); quad(r, we, i, zb, zb, 'okladzina', DOL, barwa=BIELA)
            if pi < 2: quad(wy, R, i, zg, zg, 'okladzina', GORA, barwa=BIELA); quad(r, we, i, zg, zg, 'okladzina', GORA, barwa=BIELA)
            else:
                quad(wy, we, i, zg, zg, 'okladzina', GORA, barwa=BIELA); quad(wy + .03, wy + .03, i, zb + .40, zb + .57, 'zloto', kier(i)); b.f((P(we + .16, i, zg + .02), P(we + .42, i, zg + .02), P(we + .42, i + 1, zg + .02), P(we + .16, i + 1, zg + .02)), CIEPLE, na=GORA, moc=.30, dzien=.3); b.f((P(we - .01, i, zb + .1), P(we - .01, i + 1, zb + .1), P(we - .01, i + 1, zb + .3), P(we - .01, i, zb + .3)), CIEPLE, na=kier(i, -1), moc=.34, dzien=.3)
                if i % 4 == 0: x, y, _ = P(we - .6, i, 0); b.lampa(x, y, zb, 3.2, 1.2, 1)
        if pierw:          # ściany przejścia
            for i, s in ((brama, -1), (n - brama, 1)): t = kier(i - .5, 1); b.f((P(r, i, za), P(R, i, za), P(R, i, zb), P(r, i, zb)), miesz(BIEL, MORSKI, .25), na=(s * -t[1], s * t[0], 0))
        l = los.pod('p', pi); m = 14
        for i in range(m):          # wyspy biurek pod zewnętrznym szkłem, stoły od ogrodu
            an = TAU * (i + .5) / m; s = int(an / (TAU / 6)) % 6; nr, pal = seks[s]; kat = an - PI / 2; ls = l.pod('w', i); blisko = min(an, TAU - an)
            if pierw and blisko < .42: continue
            x, y = (R - 2.5) * math.cos(kat), (R - 2.5) * math.sin(kat); b.wyspa(x, y, za, kat + PI / 2, ls, 2, .66 if pal else .22, pal)
            if i % 2 == pi % 2: x, y = (r + 2.2) * math.cos(kat), (r + 2.2) * math.sin(kat); (b.stol(x, y, za, kat + PI / 2, ls.pod('st'), 3.0, 1.2, 6, 4 if pal else 0) if i % 4 < 2 else b.kanapa(x, y, za, kat + PI, (KORAL, MIOD, MORSKI)[i % 3], 2.6, ls.pod('kan'), 1 if pal else 0))
            for q, rr in ((0, R - 5.2), (1, R - 8.2)):
                xx, yy = rr * math.cos(kat + .1), rr * math.sin(kat + .1)
                if pal: b.lampa(xx, yy, zb - .3, 3.2, .7, nr)
                if not b.dal: c_, s_ = math.cos(kat + .1 + PI / 2), math.sin(kat + .1 + PI / 2); b.f(((xx - c_ - s_ * .1, yy - s_ + c_ * .1, zb - .04), (xx + c_ - s_ * .1, yy + s_ + c_ * .1, zb - .04), (xx + c_ + s_ * .1, yy + s_ - c_ * .1, zb - .04), (xx - c_ + s_ * .1, yy - s_ - c_ * .1, zb - .04)), JASNE, na=DOL, moc=.34 if pal else 0.0, dzien=.4)
            if pal and ls.szansa(.8): b.osoba((R - 5.6) * math.cos(kat + .15), (R - 5.6) * math.sin(kat + .15), za, kat + PI / 2 * ls.wybor((-1, 1)), ls.pod('o'), idzie=True)
        for s in range(6):          # ścianki między salami, z kolorem piętra
            if pierw and s == 0: continue
            an = TAU * s / 6 - PI / 2; b.sciana(((r + .3) * math.cos(an), (r + .3) * math.sin(an)), ((R - .3) * math.cos(an), (R - .3) * math.sin(an)), za, zb - .01, (SCIANA, miesz(SCIANA, MORSKI, .5), miesz(SCIANA, KORAL, .5))[pi])
        z += h
    zd = z - g + .95; r0, r1 = r + .3, R + .2; ld = los.pod('dach')
    for s, rodz in enumerate(dachy):          # sześć pól dachu na przemian: ogród, słońce, taras
        a0, a1 = TAU * s / 6 + .05 + faza, TAU * (s + 1) / 6 - .05 + faza; am = (a0 + a1) / 2; l = ld.pod(s); m = 3 if b.dal else 8; A = [a0 + (a1 - a0) * i / m for i in range(m + 1)]; W = lambda q, a, zz: (q * math.cos(a - PI / 2), q * math.sin(a - PI / 2), zz)
        if rodz == 'slonce':
            for u0, u1 in ((r0, r0 + 2.7), (r0 + 3.4, r0 + 6.1), (r0 + 6.8, r1)):
                for p, q in zip(A, A[1:]): b.S.wielokat((W(u0, p, zd + .62), W(u1, p, zd + .2), W(u1, q, zd + .2), W(u0, q, zd + .62)), 'panel-pv', par=((q - p) * u1, u1 - u0, float(max(1, round((q - p) * u1 / 1.1)))), barwa=(1, 1, 1)); b.plat((W(u0, p, zd), W(u0, q, zd), W(u0, q, zd + .62), W(u0, p, zd + .62)), 'grafit', (-math.cos(p - PI / 2), -math.sin(p - PI / 2), 0), barwa=(1, 1, 1))
        elif rodz == 'ogrod':
            K = [W(r1, a, 0)[:2] for a in A] + [W(r0, a, 0)[:2] for a in A[::-1]]; b.trawnik(K, zd); zt_ = zd + .36
            for p, q in zip(A, A[1:]): b.f((W(r0 + 4.0, p, zt_ + .03), W(r0 + 5.5, p, zt_ + .03), W(r0 + 5.5, q, zt_ + .03), W(r0 + 4.0, q, zt_ + .03)), LASTRYKO, na=GORA)
            for i in range(4): x, y, _ = W(r0 + (2.0 if i % 2 else 7.7), a0 + (a1 - a0) * (i + .6) / 4.2, 0); b.drzewo(x, y, zt_, l.pod('d', i).u(4.2, 5.6), l.pod('r', i).u(1.6, 2.0), l.pod('dr', i))
            for i in range(2 if b.dal else 7): x, y, _ = W(r0 + (l.u(.9, 3.2) if i % 2 else l.u(6.5, 9.2)), a0 + (a1 - a0) * l.u(.06, .94), 0); b.krzew(x, y, zt_ - .03, l.u(.5, .8), l.u(.55, .9), l.pod('k', i), lisci=10, kwiat=(KORAL, None, ROZ, (.8, .74, .62), MIOD)[i % 5])
            for i in range(3): x, y, _ = W(r0 + 4.75, a0 + (a1 - a0) * l.u(.1, .9), 0); b.osoba(x, y, zt_ + .03, l.u(0, TAU), l.pod('o', i), idzie=True)
            for t in (.25, .75): x, y, _ = W(r0 + 5.8, a0 + (a1 - a0) * t, 0); b.kinkiet(x, y, zt_)
        else:
            for i, (p, q) in enumerate(zip(A, A[1:])): b.f((W(r0, p, zd + .03), W(r1, p, zd + .03), W(r1, q, zd + .03), W(r0, q, zd + .03)), DESKA if i % 2 else DESKA2, na=GORA)
            b.balustrada([W(r1, a, 0)[:2] for a in A], zd + .03); b.balustrada([W(r0, a, 0)[:2] for a in A], zd + .03)
            for t in (.18, .5, .82): p, q = W(r0 + .3, a0 + (a1 - a0) * t, 0)[:2], W(r1 - .3, a0 + (a1 - a0) * t, 0)[:2]; b.girlanda([p, q], zd + 3.0, slupki=[p, q])
            for i in range(5): x, y, _ = W(r0 + (2.4 if i % 2 else 7.4), a0 + (a1 - a0) * (i + .5) / 5, 0); b.stolik(x, y, zd + .03, l.pod('s', i), (KORAL, MIOD, MORSKI, KORAL, SLIWKA)[i], l.pod('os', i).wybor((1, 2, 2, 3)))
            for t in (.04, .96): x, y, _ = W((r0 + r1) / 2, a0 + (a1 - a0) * t, 0); b.donica(x, y, zd, l.pod('d', t), 5.0, .7, a0 + (a1 - a0) * t - PI / 2, .55, ROZ)
    # ogród w środku: staw, pomost, drzewa, ławki
    lo = los.pod('srodek'); n2 = 12 if b.dal else 32; b.f([(*p, .20) for p in owal(0, 0, r - .7, r - .7, n2)], (.10, .225, .042), na=GORA); b.f([(*p, .24) for p in owal(0, 0, 8.7, 8.7, n2)], LASTRYKO, na=GORA); b.f([(*p, .26) for p in owal(0, 0, 7.1, 7.1, n2)], (.115, .25, .05), na=GORA)
    st = owal(1.6, 1.2, 4.0, 3.0, 9 if b.dal else 20, .3); o = odsuniety(st, .35); [b.f(((*o[i], .36), (*o[(i + 1) % len(o)], .36), (*st[(i + 1) % len(o)], .36), (*st[i], .36)), BIEL, na=GORA) for i in range(len(o))]; [b.scianka(o[i], o[(i + 1) % len(o)], .2, .36, BIEL) for i in range(len(o))]; b.f([(*p, .32) for p in st], (.04, .40, .44), na=GORA, moc=.20, dzien=.35); b.lampa(1.6, 1.2, 1.0, 8.0, 3.0, 1)
    b.girlanda([((r - .9) * math.cos(TAU * i / 18), (r - .9) * math.sin(TAU * i / 18)) for i in range(19)], 4.35, 2.3, .25, 1.3)
    b.prost(-.9, .9, -8.5, 1.2, .26, .46, DESKA); b.bruk(-3.1, 3.1, -25.8, -R - .1); b.f(((-1.6, -r + .5, .25), (1.6, -r + .5, .25), (1.6, -8.4, .25), (-1.6, -8.4, .25)), LASTRYKO, na=GORA)
    for i in range(9): an = TAU * (i + .5) / 9 - PI / 2 + lo.u(-.08, .08); q = (10.9, 5.9)[i % 2]; (None if i in (0, 8) and q > 9 else b.drzewo(q * math.cos(an), q * math.sin(an), .24, lo.u(6.0, 9.0), lo.u(2.0, 2.7), lo.pod('d', i)))
    for i in range(4 if b.dal else 14): an = TAU * i / 14 + .2; q = (10.0, 11.6, 6.4)[i % 3]; b.krzew(q * math.cos(an), q * math.sin(an), .24, lo.u(.55, .9), lo.u(.55, 1.0), lo.pod('k', i), lisci=11, kwiat=(None, KORAL, (.8, .74, .62), ROZ, None)[i % 5])
    for i in range(6): an = TAU * i / 6 + .5; b.osoba(7.9 * math.cos(an), 7.9 * math.sin(an), .25, an + PI / 2, lo.pod('o', i), idzie=True)
    for i in range(5): an = TAU * (i + .5) / 5; x, y = 7.3 * math.cos(an), 7.3 * math.sin(an); (None if b.dal else b.prost(x - .8, x + .8, y - .22, y + .22, .25, .68, DREWNO)); b.kinkiet(9.0 * math.cos(an + .3), 9.0 * math.sin(an + .3), .24, .95, 5.0)
    b.osoba(0, .4, .46, 1.0, lo.pod('pom'))
    # rogi działki: trawnik z drzewem
    for sx in (-1, 1):
        for sy in (-1, 1):
            l = lo.pod('rog', sx, sy); K = [(sx * x, sy * y) for x, y in ((25.4, 14.6), (25.4, 25.4), (14.6, 25.4), (19.4, 19.4))]; K = K if sx * sy > 0 else K[::-1]; b.trawnik(K, .14, .32); b.drzewo(sx * 22.9, sy * 22.9, .3, l.u(7.0, 9.0), l.u(2.2, 2.6), l); [b.krzew(sx * x, sy * y, .32, .75, .85, l.pod('k', i), lisci=11, kwiat=(KORAL, None, ROZ)[i]) for i, (x, y) in enumerate(((24.4, 17.4), (17.4, 24.4), (20.9, 21.0)))]
    b.slupki([(x, -25.2) for x in (-12, -4.2, 4.2, 12)] if not b.dal else [])


# ================================================================ spis modeli
H3, L3 = 15.5, 15.6
MODELE = {
    # nazwa: (funkcja, argumenty, rzut [m], klasa, wysokość piętra 0 / następne, pięter, gięty po łuku, budżet trójkątów z bliska / z daleka)
    'tn-bp-52x26-d-z1': (pracownie, dict(segm=((15.2, 'H', 'taras', 'modele', 'open'), (14.6, 'L', 'ogrod', 'hol', None), (16.8, 'H', 'slonce', 'open', 'narady-noc')), wejscie_w=1), (51.7, 25.7), 'd', (4.65, 4.6), 2, True, (16000, 2900)),
    'tn-bp-52x26-d-z2': (pracownie, dict(segm=((14.6, 'L', 'ogrod', 'open-noc', None), (17.8, 'H', 'taras', 'hol', 'open'), (14.2, 'L', 'ogrod', 'modele', None)), wejscie_w=1), (51.7, 25.7), 'd', (4.65, 4.6), 2, True, (16000, 2900)),
    'tn-bp-52x26-d-z3': (pracownie, dict(segm=((25.0, 'L', (('ogrod', .60), ('taras', .40)), 'hol', None), (21.6, 'H', 'slonce', 'open', 'open-noc')), wejscie_w=0), (51.7, 25.7), 'd', (4.65, 4.6), 2, True, (16000, 2900)),
    'tn-bt-26x26-d-z1': (patio, dict(), (25.7, 25.7), 'd', (4.45, 4.45), 2, True, (13000, 2400)),
    'tn-bt-26x26-d-z2': (patio, dict(otwory=((-1.2, .6, 4.0, 4.0),), dach=('taras', 'slonce'), noc=(True, False)), (25.7, 25.7), 'd', (4.45, 4.45), 2, True, (13000, 2400)),
    'tn-bt-52x26-d-z1': (patio, dict(XM=24.2, otwory=((-12.4, .3, 4.6, 3.9), (11.6, -.6, 5.2, 4.2)), dach=('taras', 'slonce'), dl=51.7, noc=(False, True)), (51.7, 25.7), 'd', (4.45, 4.45), 2, True, (24500, 4100)),
    'tn-bk-52x52-d-z1': (pierscien, dict(), (51.7, 51.7), 'd', (4.6, 4.0), 3, False, (30000, 4300)),
    'tn-bk-52x52-d-z2': (pierscien, dict(dachy=('taras', 'ogrod', 'ogrod', 'slonce', 'ogrod', 'slonce'), noc=((), (4,), (1,))), (51.7, 51.7), 'd', (4.6, 4.0), 3, False, (30000, 4300)),
}
