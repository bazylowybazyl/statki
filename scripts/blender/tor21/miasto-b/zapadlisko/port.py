# ZAPADLISKO · dno: nabrzeże pod dolnym murem, cztery pirsy, Targ Zero, żurawie, barki, stare frachtowce i wrak „Fortuna” z domami na grzbiecie.
import math
import numpy as np
import miejsca as M
from detal import *
from siatka import S, PI, barwa, bezier, gladko, jedn, los, mieszaj, obrot, odsun, okrag, owal, prostokat

U = M.U
LITERY = dict(A='01110 10001 10001 11111 10001 10001 10001', C='01111 10000 10000 10000 10000 10000 01111', D='11110 10001 10001 10001 10001 10001 11110', E='11111 10000 10000 11110 10000 10000 11111', F='11111 10000 10000 11110 10000 10000 10000', G='01111 10000 10000 10011 10001 10001 01111', I='111 010 010 010 010 010 111',
              K='10001 10010 10100 11000 10100 10010 10001', L='10000 10000 10000 10000 10000 10000 11111', Ł='01000 01000 01010 01100 11000 01000 01111', N='10001 11001 11001 10101 10011 10011 10001', O='01110 10001 10001 10001 10001 10001 01110', R='11110 10001 10001 11110 10100 10010 10001', S='01111 10000 10000 01110 00001 00001 11110', T='11111 00100 00100 00100 00100 00100 00100', U='10001 10001 10001 10001 10001 10001 01110', Z='11111 00001 00010 00100 01000 10000 11111', P='11110 10001 10001 11110 10000 10000 10000', M='10001 11011 10101 10101 10001 10001 10001', B='11110 10001 10001 11110 10001 10001 11110', W='10001 10001 10001 10101 10101 11011 10001', Y='10001 10001 01010 00100 00100 00100 00100', J='00111 00010 00010 00010 00010 10010 01100', H='10001 10001 10001 11111 10001 10001 10001')
LITERY[' '] = '000 000 000 000 000 000 000'


def napis(s, tekst, x, y, z, wys, kol, gr=1.2, kat=0.0):
    """Litery z pasków na ścianie zwróconej w −Y, czytane z tej strony. Plan jest lewoskrętny, więc wiersz biegnie w −X. (x, y, z) — środek napisu."""
    k = wys / 7; W, u = [], 0.0
    for c in tekst:
        r = LITERY[c].split()
        for j, w in enumerate(r):
            i = 0
            while i < len(w):
                if w[i] == '1': e = i; i += len(w[i:]) - len(w[i:].lstrip('1')); W.append((u + (e + i) / 2 * k, (6 - j) * k, (i - e) * k))
                else: i += 1
        u += (len(r[0]) + 1.2) * k
    W = np.array(W); W[:, 0] = (u - 1.2 * k) / 2 - W[:, 0]; c, q = math.cos(kat), math.sin(kat); s.pudla(np.column_stack([x + W[:, 0] * c, y + W[:, 0] * q, z - wys / 2 + W[:, 1]]), np.column_stack([W[:, 2], np.full(len(W), gr), np.full(len(W), k * .97)]), kol, kol, kat, kol); return s


# ── Statki ──
def _kadlub_frachtowca(s, lod, L_, W_, H_, ziarno, stan, los_, bieg=None):
    """Frachtowiec w proporcjach modeli gry: dziób-klin, mostek, kratownica z ładownią 4 × 2, pięć ram, blok silników. `stan` 0 — sprawny, 1 — wrak."""
    kx, ky, kz = L_ / 1728, W_ / 337, H_ / 379; bi = ((.30, .27, .235, 0.), (.36, .26, .215, 0.))[stan]; ci, rd, sz = (.075, .07, .066, 0.), RDZA, (.15, .135, .12, 0.); P = lambda x, y, z: (x * kx, y * ky, z * kz)
    def pud(x, y, z, a, b, c, k, w=None, d=None): s.pudlo(x * kx, y * ky, z * kz, a * kx, b * ky, c * kz, k, w, d)
    pud(-20, 0, -26, 1190, 110, 60, ci, ci, ci); [pud(-20, y, z, 1190, 14, 12, sz, sz, sz) for y in (-150, 150) for z in (-100, -8, 84)] if lod == 0 else None
    pud(-20, 0, -118, 1190, 210, 18, ci, sz, ci)
    n = (22, 11, 1)[lod]; dx = 1130 / n; x0 = -575
    if lod == 2: pud(-20, 0, -100, 1150, 300, 196, mieszaj(barwa(bi, .72), rd, .25 * stan), bi, ci)
    else:
        for a in range(n):                                                                     # ładownia: kontenery, puste kratownice, a we wraku mieszkania
            for iy, y in enumerate((-114, -38, 38, 114)):
                for iz, z in enumerate((-98, -4)):
                    x = x0 + (a + .5) * dx; q = los_.random(); skraj = iy in (0, 3)
                    if stan and q < (.34 if skraj else .16) or not stan and q < .12: continue
                    if not skraj and iz == 0: continue
                    k = mieszaj(barwa(bi, los_.uniform(.55, 1.1)), rd, los_.uniform(0, .45) * stan) if q > .38 else mieszaj(rd, bi, los_.uniform(.1, .5)) if stan else (.20, .17, .14, 0.); zapad = los_.uniform(-14, 4) if stan and q > .8 else 0
                    pud(x, y, z + zapad, dx * .93, 70, 88, k, barwa(k, 1.05), SPOD)
                    if lod == 0 and iz == 1:                                                     # klapy, żebra i dziury w dachu kontenera
                        for u in (-1, 1):
                            for v in (-1, 1):
                                if los_.random() < .22 * stan: pud(x + u * dx * .23, y + v * 17, z + zapad + 82, dx * .38, 28, 6.4, SMOLA, (.33, .15, .055, .61) if los_.random() < .45 else SMOLA)
                                else: pud(x + u * dx * .23, y + v * 17, z + zapad + 88, dx * .41, 31, 2.6, barwa(k, los_.uniform(.8, 1.1)), mieszaj(barwa(k, los_.uniform(.75, 1.15)), rd, los_.uniform(0, .35) * stan))
                    if stan and lod == 0 and skraj and los_.random() < .75:                       # okna i drzwi wycięte w burcie kontenera
                        st = -1 if iy == 0 else 1
                        for u in range(int(los_.integers(2, 5))): c = barwa((SALA, CICHA, (.95, .60, .16, .61))[int(los_.integers(0, 3))], los_.uniform(.5, 1.0)); xx = x + los_.uniform(-.36, .36) * dx; zz = z + zapad + 14 + 26 * int(los_.integers(0, 3)); w, h = los_.uniform(5, 11), los_.uniform(6, 12); yy = (y + st * 35.6) * ky; f = [(xx * kx - w / 2, yy, zz * kz), (xx * kx + w / 2, yy, zz * kz), (xx * kx + w / 2, yy, zz * kz + h), (xx * kx - w / 2, yy, zz * kz + h)]; s.cz([f if st < 0 else f[::-1]], c)
    ob = np.array([(-168, -92), (-128, -131), (128, -131), (168, -92), (168, 66), (124, 108), (-124, 108), (-168, 66)]); wn = ob * (.86, .84)
    for j, x in enumerate((-585, -330, -75, 180, 435)):                                        # ramy w poprzek kadłuba
        if lod == 2 and j % 2: continue
        if stan and j == 1 and lod < 2: r = range(1, 7)
        else: r = range(8)
        for i in r:
            a, b = ob[i], ob[(i + 1) % 8]; c, d = wn[i], wn[(i + 1) % 8]; k = barwa(bi, los_.uniform(.9, 1.12)); F = lambda p, x_: P(x_, p[0], p[1]); g = 25
            s.cz([[F(a, x + g), F(a, x - g), F(b, x - g), F(b, x + g)]], k)
            if lod == 2: continue
            s.cz([[F(a, x + g), F(b, x + g), F(d, x + g), F(c, x + g)]], barwa(k, .85)); s.cz([[F(a, x - g), F(b, x - g), F(d, x - g), F(c, x - g)][::-1]], barwa(k, .85))
            if lod == 0: s.cz([[F(c, x + g), F(c, x - g), F(d, x - g), F(d, x + g)]], barwa(k, .5))
    A = np.array([(-150, -110), (150, -110), (168, -30), (168, 40), (120, 104), (-120, 104), (-168, 40), (-168, -30)]); B_ = np.array([(-118, -92), (118, -92), (128, -40), (120, 6), (84, 44), (-84, 44), (-120, 6), (-128, -40)]); C = np.array([(-46, -62), (46, -62), (52, -46), (46, -28), (34, -18), (-34, -18), (-46, -28), (-52, -46)])
    def poszycie(q, v, nu, nv):                                                                 # blachy dziobu: siatka płyt o różnym odcieniu, co kilka szczelina światła
        a, b = np.linspace(0, 1, nu + 1), np.linspace(0, 1, nv + 1); G = (q[0] + (q[3] - q[0]) * a[:, None])[:, None] * (1 - b)[None, :, None] + (q[1] + (q[2] - q[1]) * a[:, None])[:, None] * b[None, :, None]; k = np.array([barwa(bi, v * (los_.uniform(.84, 1.10) if nu > 1 else 1)) for _ in range(nu * nv)]); s.cz(np.stack([G[:-1, :-1], G[:-1, 1:], G[1:, 1:], G[1:, :-1]], 2).reshape(-1, 4, 3), k)
    def zebro(Y): c = Y.mean(0); R = c + (Y - c) * 1.012; s.rura(R[np.arange(9) % 8], 3.4 * ky, barwa(bi, .7), 4)
    for (x, p), (x2, q) in zip(((560, A), (690, A * (1, .96)), (790, B_)), ((690, A * (1, .96)), (790, B_), (868, C))): X = np.column_stack([np.full(8, x * kx), p[:, 0] * ky, p[:, 1] * kz]); Y = np.column_stack([np.full(8, x2 * kx), q[:, 0] * ky, q[:, 1] * kz]); Qd = np.stack([X, np.roll(X, -1, 0), np.roll(Y, -1, 0), Y], 1); v8 = np.array((.45, .9, 1.0, 1.05, 1.1, 1.05, 1.0, .9)); nu, nv = ((5, 4) if stan else (3, 2)) if lod == 0 else (1, 1); [poszycie(Qd[i], v8[i], nu, nv) for i in range(8)]; zebro(Y) if lod == 0 and x2 < 860 else None
    X = np.column_stack([np.full(8, 868 * kx), C[:, 0] * ky, C[:, 1] * kz]); s.tr([(X[0], X[i], X[i + 1]) for i in range(1, 7)], SMOLA); X = np.column_stack([np.full(8, 560 * kx), A[:, 0] * ky, A[:, 1] * kz]); s.tr([(X[0], X[i + 1], X[i]) for i in range(1, 7)], ci)
    pud(620, 0, 100, 130, 200, 34, bi); pud(610, 0, 134, 104, 160, 40, barwa(bi, 1.05)); pud(618, 0, 174, 96, 176, 14, CIEMNE, CIEMNE, CIEMNE); pud(612, 0, 188, 104, 164, 22, bi)
    if lod < 2: q = 618 + 49; s.cz([[P(q, -84, 176), P(q, 84, 176), P(q, 84, 187), P(q, -84, 187)]], (.35, .75, .85, .81) if not stan else MAGENTA)
    pud(-660, 0, -120, 130, 300, 232, bi, barwa(bi, 1.05), ci); pud(-655, 0, 112, 80, 170, 26, barwa(bi, .9))
    for y, z in (((-96, 58), (0, 58), (96, 58), (-96, -56), (0, -56), (96, -56)) if lod < 2 else ((-70, 0), (70, 0))):
        m = (12, 7, 4)[lod]; Q = []
        for x, r in (((-724, 40), (-745, 47), (-800, 46), (-857, 34), (-850, 28), (-770, 30)) if lod < 2 else ((-724, 42), (-857, 38))): f = np.arange(m) * 2 * PI / m; r = r * (1.6 if lod == 2 else 1); Q.append(np.column_stack([np.full(m, x * kx), y * ky + r * ky * np.cos(f), z * kz + r * ky * np.sin(f)]))
        s.plat(np.stack(Q), (.10, .095, .09, 0.) if not stan else (.13, .085, .06, 0.), m > 6, True, zamk_v=True); f = Q[-1]; s.tr([(f[0], f[i], f[i + 1]) for i in range(1, m - 1)], (.30, .13, .05, .61) if stan else (.03, .10, .14, .61))
        if lod == 0 and stan: s.rura(Q[2][np.arange(m + 1) % m], 2.2, RDZA2, 5); s.rura(Q[1][np.arange(m + 1) % m], 2.2, RDZA2, 5)
    if lod == 0:                                                                                # płyty, włazy i rury na bloku silników i dziobie
        for _ in range(60): x, y = los_.uniform(-715, -606), los_.uniform(-140, 140); pud(x, y, 112, los_.uniform(8, 26), los_.uniform(8, 30), los_.uniform(1.5, 5), mieszaj(barwa(bi, los_.uniform(.6, 1.1)), rd, los_.uniform(0, .6) * stan))
        for _ in range(26): x = los_.uniform(-712, -606); st = los_.choice((-1, 1)); pud(x, st * 151, los_.uniform(-105, 70), los_.uniform(10, 34), 3, los_.uniform(10, 30), mieszaj(barwa(bi, los_.uniform(.6, 1.1)), rd, los_.uniform(0, .6) * stan))
        for y in (-128, 128): s.rura([P(-600, y, 120), P(-660, y, 128), P(-716, y * .9, 118), P(-728, y * .8, 60)], 5 * ky, barwa(rd, .8), 7)
    return s


def _tylna_polowa(P, os_x=-90.0, kat=.075, opad=20.0):
    """Złamany kręgosłup: część za pęknięciem opada rufą i jest lekko przekręcona."""
    m = P[:, 0] < os_x; Q = P.copy(); d = P[m] - (os_x, 0, 0); c, q = math.cos(kat), math.sin(kat); d = np.column_stack([d[:, 0] * c - d[:, 2] * -q * -1, d[:, 1], d[:, 2] * c + d[:, 0] * q]); w = .06; d = np.column_stack([d[:, 0], d[:, 1] * math.cos(w) - d[:, 2] * math.sin(w), d[:, 1] * math.sin(w) + d[:, 2] * math.cos(w)]); Q[m] = d + (os_x - 16, 9, -opad); return Q


def _rdza(P, N, C, Lu):
    """Zacieki i łaty rdzy na dużych płaszczyznach wraku."""
    m = C[:, 3] < .3; p = P[m]; b = np.abs(N[m, 2]) < .6; u = p[:, 0] + p[:, 1] * .7; n = U.fbm(u / 60, (p[:, 2] + p[:, 1]) / 90, 3, 4); z = U.fbm(u / 16, p[:, 2] / 240, 2, 8); w = np.clip(gladko(.50, .72, n) * .75 + np.where(b, gladko(.55, .8, z) * .6, 0), 0, .85)[:, None]; C = C.copy(); C[m, :3] = C[m, :3] * (.72 + .5 * U.fbm(u / 130, p[:, 1] / 130, 2, 6))[:, None] * (1 - w) + np.array(RDZA[:3]) * (.55 + .5 * n)[:, None] * w; return C, Lu


WRAK = dict(x=9840., g=190., h=M.POKLAD + 44, kurs=.22, przechyl=.27, pochyl=-.030)
def wrak(lod=0):
    """„Fortuna”: 1,7 km, na burcie, złamana za śródokręciem. Mieszkania w kontenerach ładowni, na grzbiecie miasteczko z kładkami, u wody pływające pomosty."""
    L = los(1, 7, 8); s = S(lod); _kadlub_frachtowca(s, lod, 1728, 337, 379, 5, 1, L); l = []
    if lod == 0: s.rozdrob(76)
    if lod < 2: s.przemaluj(_rdza)
    if lod == 0:
        for x in np.arange(-560, 520, 27.0):                                                   # odsłonięte wręgi w burtach i na grzbiecie
            if L.random() < .5: y = 158 * (1 if L.random() < .5 else -1); s.pudlo(x, y, -100, 5, 7, 196, RDZA2, RDZA)
        for j in range(26): x = L.uniform(-560, 520); a = L.uniform(10, 34); s.pudlo(x, L.choice((-1, 1)) * L.uniform(40, 130), 90, a, L.uniform(8, 26), 2.2, barwa(RDZA, L.uniform(.6, 1.2)), kat=L.uniform(-.4, .4))
    T = S(lod)                                                                                  # miasteczko na grzbiecie
    n = (150, 72, 5)[lod]; tory = (-118., 40., -40., 84., -80., 118.); sil = (18, 0, 0)[lod]
    for j in range(sil): kontener(T, L.uniform(-712, -612), L.uniform(-125, 125), 138 if abs(L.uniform(-1, 1)) < .5 else 112, L.uniform(14, 24), L.uniform(12, 20), L.uniform(7, 14), KONTENERY[int(L.integers(0, 7))], L.uniform(-.2, .2), int(L.integers(0, 999)), .8, (CICHA, SALA, barwa(MAGENTA, .6)))
    for j in range(n):
        x = -545 + (j + .5) * 1060 / n + L.uniform(-4, 4); y = tory[j % 6] + L.uniform(-6, 6); h = L.uniform(7, 12); p = 1 + int(L.random() < .62) + int(L.random() < .40) + int(L.random() < .22); w = L.uniform(15, 27) * (1 if lod == 0 else 1.3); g = L.uniform(13, 22) * (1 if lod == 0 else 1.2)
        if min(abs(x - q) for q in (-585, -330, -75, 180, 435)) < 30: continue
        if lod == 2: T.pudlo(-440 + j * 220, 0, 86, 150, 190, 24, KONTENERY[j], RDZA2); continue
        for q in range(p): kontener(T, x + L.uniform(-3, 3), y + L.uniform(-3, 3), 85 + q * h, w * (1 - .12 * q), g * (1 - .10 * q), h, KONTENERY[int(L.integers(0, 7))], L.uniform(-.12, .12), int(L.integers(0, 9999)), .7, (CICHA, SALA, SALA, barwa(MAGENTA, .6)), lod)
        l.append((x, y * .72, 85 + p * h + 6, 1.1, .50, .20, 17.0))
    if lod == 0:
        for x in np.arange(-540, 500, 38.0): T.pudlo(x, 0, 84, 1.1, 1.1, 21, RDZA2); T.pudlo(x, 0, 104, 3, 3, 2, LAMPA, dol=LAMPA); kabel(T, (x, 0, 104), (x + 38, 0, 104), .07, .3, CIEMNE, 6, (1.0, .50, .20, .81) if int(x) % 3 else MAGENTA, 6.2); kabel(T, (x, 0, 103), (x + L.uniform(-20, 20), L.choice((-1, 1)) * 96, 100), .06, .25, CIEMNE, 4)
        T.pudlo(-20, 0, 85.2, 1080, 13, .6, BLACHA, (.16, .105, .07, .06)); [T.toczona([(6, 85, RDZA), (6.4, 100, RDZA2), (.3, 103, None)], (x, y, 0), 10) for x, y in ((-470, 40), (-190, -36), (95, 38), (330, -34))]
        for x0, x1, y in ((-470, -300, 118), (-40, 130, -118), (250, 400, 118)): schody_boczne(T, (x0 + x1) / 2, y + (52 if y > 0 else -52), -100, 84, 60, 4, 0 if y > 0 else PI, RDZA, 6, LAMPA)
        z = np.linspace(0, 1, 9); T.rura(np.column_stack([-90 - 60 * z, -70 + 30 * z, 86 + 40 * np.sin(z * 3)]), 3, RDZA, 6); T.toczona([(9, 84, BETON_J), (8, 118, OKNA), (8, 134, RDZA), (14, 138, MAGENTA), (14, 141, RDZA), (3, 150, RDZA2), (.5, 176, None)], (505, -60, 0), 14)      # bar w starym kominie
    if lod < 2:                                                                                 # neon na grzbiecie: cały na przedniej połowie, czytelny z kanału i od miasta
        T.pudlo(80, 0, 117, 312, 3.2, 56, SMOLA, RDZA2, SMOLA); T.pudla([(80 + q, 0, 84) for q in (-140, -70, 0, 70, 140)], [(3.4, 3.4, 34)], RDZA2)
        for e in ((-1, 1) if lod == 0 else (-1,)): napis(T, 'FORTUNA', 80, e * 2.8, 145, 44, MAGENTA if lod == 0 else barwa(MAGENTA, .8), 1.6, 0 if e < 0 else PI)
    napis(s, 'FORTUNA', 330, -170.5, 8, 62, (.62, .57, .50, 0.), 1.5) if lod == 0 else None
    s.dodaj(T); s.odksztalc(_tylna_polowa); g = np.array([(505, -60, 150, 1.2, .1, .5, 30), (-20, -20, 130, 1.4, .10, .55, 60)] + [(-110, y, z, 1.3, .55, .20, 40) for y in (-70, 70) for z in (-40, 40)], float); swiec(s, np.array(l + g.tolist()) if len(l) else g, 4.0, lambda P, N: (np.array([[.075, .040, .030]]) + (np.where(N[:, 2] > .6, .10, .02))[:, None] * np.array((1.0, .52, .24))))
    a, b = WRAK['przechyl'], WRAK['pochyl']; Rx = np.array([[1, 0, 0], [0, math.cos(a), -math.sin(a)], [0, math.sin(a), math.cos(a)]]); Ry = np.array([[math.cos(b), 0, math.sin(b)], [0, 1, 0], [-math.sin(b), 0, math.cos(b)]]); w = S(lod).dodaj(s, (0, 0, 0), M=Ry @ Rx); dz = float(np.percentile(w.tab()[0][..., 2], 1)) if lod else 0
    # Pływające pomosty dookoła, światło odbite od wody na spodzie burt
    if lod < 2:
        q = S(lod)
        for x, y, dl, k in ((-420, -235, 260, .05), (-60, -250, 300, -.04), (330, -230, 240, .08), (60, 225, 380, 0.0), (-520, 200, 200, -.1)):
            z = M.POKLAD - WRAK['h'] - 3; q.pudlo(x, y, z - 6, dl, 20, 7, BETON_J, (.13, .10, .075, .06), kat=k)
            if lod == 0:
                c, si = math.cos(k), math.sin(k)
                for u in np.arange(-dl / 2 + 14, dl / 2 - 8, 30): kontener(q, x + u * c + 3 * si, y + u * si - 3 * c, z + 1, L.uniform(10, 17), 9, L.uniform(5, 9), KONTENERY[int(L.integers(0, 7))], k, int(L.integers(0, 999)), .8, (CICHA, SALA, barwa(MAGENTA, .7)))
                q.pudla([(x + u * c, y + u * si + 8, z + 1) for u in np.arange(-dl / 2 + 5, dl / 2, 26)], [(.8, .8, 6)], RDZA); q.pudla([(x + u * c, y + u * si + 8, z + 7) for u in np.arange(-dl / 2 + 5, dl / 2, 26)], [(2.2, 2.2, 1.6)], LAMPA, dol=LAMPA)
        swiec(q, [], tlo=lambda P, N: np.where(N[:, 2] > .5, .75, .30)[:, None] * AMBER); w.dodaj(q)
    return w


def frachtowiec(i, lod=0):
    """Stary frachtowiec przy pirsie: 0 — 512 m, 1 — 302 m. Nurt wody na 0, zanurzenie 40%."""
    L = los(33, i); s = S(lod); d = ((512, 78, 108), (302, 68, 94))[i]; _kadlub_frachtowca(s, lod, *d, 3, 0, L)
    if lod == 0:
        for j in range(16): kontener(s, L.uniform(-d[0] * .3, d[0] * .27), L.uniform(-d[1] * .3, d[1] * .3), d[2] * .285, L.uniform(9, 14), 5, 5, KONTENERY[int(L.integers(0, 7))], L.choice((0, 0, PI / 2)), j, .3)
        s.pudla([(x, y, d[2] * .285) for x in np.linspace(-d[0] * .32, d[0] * .28, 7) for y in (-d[1] * .36, d[1] * .36)], [(.6, .6, 7)], RDZA2); s.pudla([(x, y, d[2] * .285 + 7) for x in np.linspace(-d[0] * .32, d[0] * .28, 7) for y in (-d[1] * .36, d[1] * .36)], [(1.8, 1.8, 1.2)], LAMPA, dol=LAMPA)
    return swiec(s, [], tlo=lambda P, N: (np.where(N[:, 2] > .6, .30, .10) + .25 * np.exp(-np.maximum(P[:, 2] + 6, 0) / 16) * (np.abs(N[:, 1]) > .4))[:, None] * np.array((1.0, .52, .24)))


def barka(i, lod=0):
    """Barka portowa: 0 — z kontenerami, 1 — zbiornikowiec z budką, 2 — dom na wodzie. Lustro na 0."""
    L = los(55, i); s = S(lod); n = (14, 8, 4)[lod]; x = np.linspace(-1, 1, n); dl, sz = 74, 22; k = ((.16, .075, .04, 0.), (.06, .11, .12, 0.), (.13, .10, .07, 0.))[i]
    o = np.concatenate([np.stack([x * dl / 2, -sz / 2 * (1 - np.abs(x) ** 5 * .55)], 1), np.stack([x * dl / 2, sz / 2 * (1 - np.abs(x) ** 5 * .55)], 1)[::-1]]); s.slup(o * .94, -3, 1, barwa(k, .5), False); s.pasmo(np.column_stack([o * .94, np.full(len(o), 1.0)]), np.column_stack([o, np.full(len(o), 4.2)]), k, True, 40); s.denko(o, 4.2, (.14, .10, .07, .06))
    if lod == 2: s.pudlo(-4, 0, 4.2, 48, 15, (11, 7, 11)[i], KONTENERY[i * 2], barwa(CICHA, .5) if i == 2 else RDZA2); return swiec(s, [], tlo=lambda P, N: np.full((len(P), 1), .5) * AMBER)
    if lod == 0: s.pasmo(np.column_stack([odsun(o, .1), np.full(len(o), 3.2)]), np.column_stack([odsun(o, .1), np.full(len(o), 3.8)]), (.42, .30, .035, 0.))
    if i == 0:
        for a in range(4):
            for b in (-1, 1): [kontener(s, -26 + a * 13.5, b * 4.6, 4.2 + q * 5.2, 12.4, 7.4, 5.0, KONTENERY[int(L.integers(0, 7))], 0, a * 3 + q, .12, (CICHA, SALA), lod) for q in range(1 + int(L.random() < .6))]
    if i == 1: [s.rura([(-32, y, 8), (18, y, 8)], 3.4, RDZA if y < 0 else BLACHA, (10, 6)[lod], True) for y in (-5, 5)]
    if i == 2:
        for a in range(5): kontener(s, -24 + a * 11, L.uniform(-2, 2), 4.2, 10.4, 12, L.uniform(5, 6.5), KONTENERY[int(L.integers(0, 7))], 0, a, .9, (CICHA, SALA, barwa(MAGENTA, .6)), lod); kontener(s, -24 + a * 11, 0, 10.5, 8, 9, 5, KONTENERY[int(L.integers(0, 7))], .1, a + 9, .8, (CICHA, SALA), lod) if a % 2 else None
    s.pudlo(29, 0, 4.2, 9, 11, 6, (.40, .37, .31, 0.), RDZA2); s.pudlo(29.5, 0, 10.2, 8, 9, 3.2, (.70, .38, .14, .61), RDZA2); s.pudlo(34.5, 0, 4.2, .6, .6, 15, RDZA); s.pudlo(34.5, 0, 19, 1.6, 1.6, 1.4, CZERWONE, dol=CZERWONE)
    if lod == 0: s.pudla([(x_, y, 4.2) for x_ in (-34, -12, 12) for y in (-9.5, 9.5)], [(.4, .4, 5)], RDZA2); s.pudla([(x_, y, 9) for x_ in (-34, -12, 12) for y in (-9.5, 9.5)], [(1.4, 1.4, 1)], LAMPA, dol=LAMPA)
    return swiec(s, [], tlo=lambda P, N: (np.where(N[:, 2] > .6, .7, .35))[:, None] * AMBER)


def zuraw(lod=0):
    """Żuraw portowy 128 m: portal na czterech nogach, kratowa wieża, wysięgnik z przeciwwagą i ładunkiem na linie (−Y nad wodę)."""
    s = S(lod); z = (.44, .255, .032, 0.); H = 118.0
    if lod == 2: s.pudlo(0, 0, 0, 12, 12, H, z); s.pudlo(0, -34, H, 7, 150, 9, z); return swiec(s, [], tlo=lambda P, N: np.full((len(P), 1), .12) * AMBER)
    for x in (-1, 1):
        for y in (-1, 1): pasek(s, [(x * 11, y * 11, 0)], [(x * 5, y * 5, 26)], 2.6, z); s.pudlo(x * 11, y * 11, 0, 5, 5, 2.4, BETON_J)
    s.pudlo(0, 0, 25, 14, 14, 3.4, z, barwa(z, .8), barwa(z, .6)); hs = np.linspace(28, H, (13, 3)[lod])
    for x in (-1, 1):
        for y in (-1, 1): s.pudlo(x * 4.2, y * 4.2, 28, 1.3, 1.3, H - 28, z, False)
    if lod == 0:
        for a, b in zip(hs, hs[1:]):
            for q in range(4): f = q * PI / 2; R = obrot(f)[:2, :2]; p = R @ (4.2, 4.2); r = R @ (-4.2, 4.2); pasek(s, [(*p, a)], [(*r, b)], .55, z); pasek(s, [(*p, b)], [(*r, b)], .55, z)
    s.pudlo(0, 0, H, 13, 13, 4, z, barwa(z, .8), barwa(z, .5)); s.pudlo(6, -8, H + 4, 6, 7, 6, (.60, .33, .13, .61), z, z); s.pudlo(0, 30, H + 5, 9, 16, 9, BETON_J, RDZA2, SPOD)      # kabina i przeciwwaga
    A = np.array([0, 38, H + 12.]); B = np.array([0, -92, H + 20.])
    for x in (-3, 3): pasek(s, [A + (x, 0, 0)], [B + (x, 0, 0)], 1.2, z)
    pasek(s, [A + (0, 0, 6)], [B + (0, 0, 2.5)], 1.2, z); pasek(s, [(0, 0, H + 4)], [(0, 0, H + 34)], 2.4, z); [pasek(s, [(0, 0, H + 34)], [p], .4, CIEMNE) for p in (A, B * (1, 1, 1), (0, -50, H + 19))]
    if lod == 0: t = np.linspace(0, 1, 17)[:, None]; P = A + (B - A) * t; pasek(s, P[:-1] + (3, 0, 0), P[1:] * (1, 1, 1) + (-3, 0, 0), .45, z); pasek(s, P[:-1:2] + (0, 0, 5), P[1::2] + (3, 0, 0), .45, z); pasek(s, P[1::2] + (-3, 0, 0), P[2::2] + (0, 0, 5), .45, z)
    s.pudlo(0, -70, 52, .5, .5, H - 34, CIEMNE, False); kontener(s, 0, -70, 44, 13, 6, 6, KONTENERY[3], .5, 4, 0, lod=1); s.pudlo(0, 0, H + 34, 2.6, 2.6, 2.6, CZERWONE, CZERWONE, CZERWONE); s.pudlo(0, -92, H + 20, 2.4, 2.4, 2.2, CZERWONE, CZERWONE, CZERWONE); s.pudlo(0, -40, H + 12, 5, 3, 1.4, LAMPA, LAMPA, LAMPA)
    return swiec(s, [(0, -40, H + 10, 1, .6, .3, 60)], 4.0, lambda P, N: (.55 * np.exp(-P[:, 2:] / 22) + .10) * AMBER)


# ── Nabrzeża ──
def _poklad(s, ob, lod, krawedz_l, z=M.POKLAD, dol=M.U.H_DNA - 4, kol=(.135, .105, .08, .06), burta=RDZA2):
    """Betonowy pokład na obrysie: burta do dna, odbojnice, świetlna krawędź."""
    P = lambda o, h: np.column_stack([o, np.full(len(o), h)]); s.pasmo(P(ob, dol), P(ob, z - 3.4), burta); s.pasmo(P(odsun(ob, .7), z - 3.4), P(odsun(ob, .7), z - .3), barwa(BETON_J, .8)); s.pasmo(P(odsun(ob, .7), z - .3), P(ob, z), BETON_J); s.pasmo(P(ob, z - 3.4), P(odsun(ob, .7), z - 3.4), SMOLA)
    if lod < 2: w = odsun(ob, -2.6); s.pasmo(P(w, z), P(w, z + 1.6), krawedz_l); s.pasmo(P(w, z + 1.6), P(odsun(ob, -4.2), z + 1.6), barwa(krawedz_l, .9)); w2 = odsun(ob, -4.2); s.pasmo(P(w2, z)[::-1], P(w2, z + 1.6)[::-1], barwa(krawedz_l, .6))
    return s


def _krata(s, x0, x1, y0, y1, z, dx, kol, ziarno, M_=None):
    """Podłoga z oczek, żeby plamy lamp miały wierzchołki."""
    nx, ny = max(2, round((x1 - x0) / dx) + 1), max(2, round((y1 - y0) / dx) + 1); X, Y = np.meshgrid(np.linspace(x0, x1, nx), np.linspace(y0, y1, ny)); L = los(ziarno); k = np.tile(np.array(kol), (ny - 1, nx - 1, 1)); k[..., :3] *= L.uniform(.78, 1.2, (ny - 1, nx - 1, 1)); s.plat(np.stack([X, Y, np.full(X.shape, z)], -1), k, False); return s


PIRSY = [(U.ZAPAD['x'] - 1150, 150., 620.), (U.ZAPAD['x'] + 868, -48., 660.), (U.ZAPAD['x'] + 880, 545., 460.), (U.ZAPAD['x'] - 620, 640., 460.)]
def pirs(i, lod=0):
    """Pirs 110 m szerokości: droga środkiem, magazyny, stosy kontenerów, lampy i pachoły. Układ lokalny: +Y wzdłuż pirsu, zero na pokładzie."""
    dl = PIRSY[i][2]; s = S(lod); L = los(71, i); ob = prostokat(110, dl, faza=8); _poklad(s, ob, lod, (CIEPLA, POMARANCZ, CIEPLA, MAGENTA)[i], 0.0, -36.0); _krata(s, -50.5, 50.5, -dl / 2 + 5, dl / 2 - 5, .05, (13, 50, 110)[lod], (.150, .115, .088, .06), 9 + i); l = []
    for y in np.arange(-dl / 2 + 24, dl / 2 - 10, 44.0):
        for x in (-46, 46, 0):
            l.append((x, y + (22 if x == 0 else 0), 15, 1.05, .52, .20, 17))
            if lod == 0: s.pudlo(x, y + (22 if x == 0 else 0), 0, .8, .8, 14, RDZA2, False); s.pudlo(x, y + (22 if x == 0 else 0), 13.6, 5, 1.6, 1.4, LAMPA, RDZA2, LAMPA)
    for y in np.arange(-dl / 2 + 40, dl / 2 - 30, 62.0):
        if L.random() < .30:                                                                   # magazyn z łukowym dachem
            x = L.choice((-24, 24)); w, g, h = 34, 46, 13; s.pudlo(x, y, 0, w, g, h, BLACHA, False); t = np.linspace(0, PI, (9, 5, 3)[lod]); A, B = (np.column_stack([x + w / 2 * np.cos(t), np.full(len(t), y + e * g / 2), h + 8 * np.sin(t)]) for e in (-1, 1)); s.plat(np.stack([A, B]), RDZA, True, odwroc=True); [s.tr([(np.array([x, y + e * g / 2, h]), *((Q[j], Q[j + 1]) if e < 0 else (Q[j + 1], Q[j]))) for j in range(len(t) - 1)], BLACHA) for e, Q in ((-1, A), (1, B))]
            if lod < 2: s.cz([[(x - 9, y - g / 2 - .2, 0), (x + 9, y - g / 2 - .2, 0), (x + 9, y - g / 2 - .2, 9), (x - 9, y - g / 2 - .2, 9)]], (.80, .46, .18, .61))
        else:
            for j in range((9, 5, 1)[lod]): kontener(s, L.uniform(-34, 34), y + L.uniform(-24, 24), 0 if j < 6 else 5.4, 13, 5.6, 5.4, KONTENERY[int(L.integers(0, 7))], L.choice((0, PI / 2)), j + 3, .10, lod=max(lod, 1) if j % 3 else lod)
    if lod == 0: s.pudla([(x, y, 0) for y in np.arange(-dl / 2 + 10, dl / 2, 32) for x in (-49, 49)], [(2.2, 2.2, 2.4)], (.42, .30, .035, 0.)); [s.rura([(x, y, -4), (x, y, -.5)], 2.4, SMOLA, 6) for y in np.arange(-dl / 2 + 16, dl / 2, 48) for x in (-57, 57)]
    return swiec(s, np.array(l), 4.0 if lod == 0 else 6.0, lambda P, N: np.where(N[:, 2] > .5, .16, .12)[:, None] * AMBER)


TARG = (U.ZAPAD['x'] + 260, -640.0, 1580.0, 500.0)
def targ(lod=0):
    """Targ Zero: pływający plac 1580 × 500 m. Środkiem świetlna aleja, bramy na końcach, dookoła bursztynowa krawędź i schody do wody. Namioty „Sieć” stawia zestaw.py."""
    s = S(lod); dx, dy = TARG[2:]; ob = prostokat(dx, dy, faza=26); _poklad(s, ob, lod, POMARANCZ, 0.0, -34.0); l = []; _krata(s, -dx / 2 + 6, dx / 2 - 6, -dy / 2 + 6, -13, .05, (14, 60, 200)[lod], (.170, .118, .078, .06), 3); _krata(s, -dx / 2 + 6, dx / 2 - 6, 13, dy / 2 - 6, .05, (14, 60, 200)[lod], (.170, .118, .078, .06), 4)
    n = (66, 12, 2)[lod]; x = np.linspace(-dx / 2 + 20, dx / 2 - 20, n + 1); k = np.array([barwa((1.0, .62, .27, .81), .95 if i % 2 else .55) for i in range(n)]) if lod == 0 else np.array([barwa((1.0, .62, .27, .81), .75)] * n)
    s.cz(np.stack([np.column_stack([x[:-1], np.full(n, -11.0), np.full(n, .9)]), np.column_stack([x[1:], np.full(n, -11.0), np.full(n, .9)]), np.column_stack([x[1:], np.full(n, 11.0), np.full(n, .9)]), np.column_stack([x[:-1], np.full(n, 11.0), np.full(n, .9)])], 1), k); [s.pudlo(0, z * 12.2, 0, dx - 38, 2.4, 1.1, ZLOTO if lod == 0 else RDZA2) for z in (-1, 1)]
    for a in np.arange(-dx / 2 + 60, dx / 2 - 30, 52.0):
        for y in (-240, -28, 28, 240): l.append((a, y, 13, 1.1, .5, .17, 17))
        if lod == 0:
            [s.pudlo(a, y, 0, .8, .8, 15, RDZA2, False) or s.pudlo(a, y, 14, 2.8, 2.8, 2, (1.0, .55, .20, .85), RDZA2, LAMPA) for y in (-240, -28, 28, 240)]; kabel(s, (a, -28, 15), (a, 28, 15), .10, .25, CIEMNE, 7, LAMPA if int(a) % 3 else MAGENTA, 6)
    for z in (-1, 1):                                                                           # bramy: łuk z neonem i napisem
        x = z * (dx / 2 - 46); t = np.linspace(0, PI, (17, 9, 5)[lod]); Q = np.column_stack([np.full(len(t), x), 34 * np.cos(t), 40 * np.sin(t) ** .8]); s.rura(Q, 3.4, RDZA, (8, 5, 3)[lod]); s.rura(Q + (z * 3.6, 0, 0), 1.1, MAGENTA, (5, 3, 3)[lod]) if lod < 2 else None
        if lod < 2: s.pudlo(x, 0, 39, 3.2, 146, 23, SMOLA, RDZA2, SMOLA); [napis(s, 'TARG ZERO', x + e * 2.6, 0, 50.5, 17, MAGENTA, 1.2, e * PI / 2) for e in ((-1, 1) if lod == 0 else (-1,))]      # czytelne z obu stron: gracz leci kanałem w +x
    if lod == 0:
        for y in (-1, 1):
            for a in (-560, -190, 190, 560): [s.pudlo(a, y * (dy / 2 + 3 + j * 3.2), -34, 44, 3.4, 32 - j * 2.6, BETON_J, (.20, .15, .105, .06)) for j in range(4)]        # schody do wody
        L = los(21); s.pudla([(q, w, 0) for q, w in zip(L.uniform(-740, 740, 120), L.choice((-1, 1), 120) * np.where(L.random(120) < .5, L.uniform(19, 34, 120), L.uniform(226, 240, 120)))], np.column_stack([L.uniform(2, 5, 120), L.uniform(2, 4, 120), L.uniform(1.2, 3.2, 120)]), [KONTENERY[int(q)] for q in L.integers(0, 7, 120)])
    return swiec(s, np.array(l), 4.0 if lod == 0 else 6.0, lambda P, N: np.where(N[:, 2] > .5, .22, .15)[:, None] * AMBER)


Q_NABRZEZA = .4535
def nabrzeze(lod=0):
    """Nabrzeże u stóp dolnego muru (180 m szerokości) i ciemne dno pod wodą. Przerwa na wprost Bramy Drugiego Dna."""
    s = S(lod); z = M.POKLAD; l = []; r = Q_NABRZEZA * 3500; n = (190, 60, 18)[lod]; f = np.array([.5045, .497, .488, .48, .472, .4635, Q_NABRZEZA + .002] if lod == 0 else [.5045, .478, Q_NABRZEZA + .002]); a0 = -.21
    import brama as B; t_ = np.linspace(.3, 1.8, 3000); v_ = B.z_planu(*M.pkt(.478, t_))[1]; ga, gb = (float(t_[np.abs(v_ - e).argmin()]) for e in (-846., 846.))      # przerwa między przyczółkami Bramy
    for a, b in ((a0, ga), (gb, PI - a0)):
        m = max(3, round(n * (b - a) / 3.5)); t = np.linspace(a, b, m); x, g = M.pkt(f[:, None], t[None]); L = los(3, m); P = np.stack([x, g, np.full(x.shape, z)], -1); k = np.tile(np.array((.120, .098, .082, .06)), (len(f) - 1, m - 1, 1)); k[..., :3] *= L.uniform(.75, 1.2, (len(f) - 1, m - 1, 1)); s.plat(P, k, False)
        E = np.stack(M.pkt(Q_NABRZEZA, t), 1); N = M.normalna(t); C = lambda d, h: np.column_stack([E + N * d, np.full(m, h)]); s.plat(np.stack([C(7, z), C(4, z)]), BETON_J, False); s.plat(np.stack([C(4, z), C(4, z + 1.8)]), POMARANCZ, False); s.plat(np.stack([C(4, z + 1.8), C(2.4, z + 1.8)]), POMARANCZ, False); s.plat(np.stack([C(2.4, z + 1.8), C(2.4, z)]), barwa(POMARANCZ, .8), False); s.plat(np.stack([C(2.4, z), C(0, z)]), BETON_J, False); s.plat(np.stack([C(0, z), C(0, U.H_DNA - 6)]), RDZA2, False)
        for e, st in ((t[0], -1), (t[-1], 1)): q = np.stack(M.pkt(f[[0, -1]], np.array([e, e])), 1); W = np.array([(*q[0], U.H_DNA), (*q[1], U.H_DNA), (*q[1], z), (*q[0], z)]); T = M.pkt(.48, np.array([e + st * .01])); d = np.array([T[0][0], T[1][0]]) - q.mean(0); w = np.cross(W[1] - W[0], W[2] - W[0])[:2] @ d; s.cz([W if w > 0 else W[::-1]], BETON_J)
        for u in np.arange(a + 30 / r, b - 20 / r, 48 / r): 
            for qq in (.4585, .4795): x_, g_ = M.pkt(qq, u); l.append((float(x_), float(g_), z + 14, *((1.15, .36, .10) if U.szum(np.array([x_ / 210]), np.array([g_ / 210]), 1)[0] > .48 else (1.15, .08, .42)), 18))
            if lod == 0: x_, g_ = M.pkt(.4585, u); s.pudlo(float(x_), float(g_), z, .8, .8, 13, RDZA2, False); s.pudlo(float(x_), float(g_), z + 12.6, 3, 3, 1.6, tuple(np.array(l[-2][3:6]) / 1.15) + (.85,), RDZA2, LAMPA)
        if lod < 2:
            for u in np.arange(a + 70 / r, b - 60 / r, (64 if lod == 0 else 130) / r): q = L.uniform(.4625, .4745); x_, g_ = M.pkt(q, u); kontener(s, float(x_), float(g_), z, L.uniform(12, 26), L.uniform(8, 14), L.uniform(6, 13), KONTENERY[int(L.integers(0, 7))], math.radians(float(M.obrot_na(np.array([u]))[0])) + L.uniform(-.2, .2), int(L.integers(0, 999)), .4, (CICHA, SALA, barwa(MAGENTA, .7)), lod)
    # Dno: ciemne płyty 2175 m pod tarasem, sięga pod nabrzeże i do krawędzi kanału
    e = float(M.a_poczatku(.506)); t = np.linspace(e, PI - e, (60, 30, 12)[lod]); s.denko(np.stack(M.pkt(.506, t), 1), U.H_DNA, (.012, .018, .024, 0.)); swiec(s, np.array(l), 4.0 if lod == 0 else 6.0, lambda P, N: (np.where(P[:, 2] > U.H_DNA + 6, .16, 0)[:, None] * np.array((1.0, .40, .25)))); return s.przytnij(lambda P: P[:, 1] - M.G_CIECIA)
