# MAGAZYNY „SKRYTKA” I TAJNY DOK — powtarzalny budynek nabrzeża półświatka: trzy łukowe nawy szczytami do wody, przodem na palach nad wodą.
# Łuk szczytu z kamienia cokołów (jak łuki Klifu), w nim wachlarz brudnego szkła nad bramą; sklepienia z ciemnej blachy z zaciekami rdzy i świetlikami.
# Odmiany różnią się linią dachu i przekrojem:
#   0 podwyższona nawa środkowa z pasem okien i wielką suwnicą · 1 TAJNY DOK: głęboki okap nad wlotem wodnym, brama podniesiona, zielone światło
#   dopiero w głębi nawy · 2 boczna przybudówka techniczna z kominem i kantorem · −1 wszystkie trzy obok siebie (arkusz)
import math
import numpy as np
import elementy as E
import dol_narz as D
from elementy import N, R, K

OPIS = dict(nazwa='Magazyny „Skrytka”', zespol='polswiatek', rola='powtarzalny', teren='brzeg', przod=40.0, promien=190.0, odmiany=3, budzet=12000)      # brzeg biegnie POD budynkiem: przód stoi nad wodą
pi = math.pi
SZ, RN, HS, HL, DLG = 78.0, 37.0, 20.0, 36.0, 180.0        # rozstaw naw, promień łuku, wysokość ściany, strzałka łuku, długość nawy
YL = DLG / 2
BLACHA_D = E._k('blacha sklepień', (.062, .064, .066))
BLACHA_D2 = E._k('blacha sklepień jaśniejsza', (.082, .082, .080))
ZACIEK_R = E._k('zaciek rdzy', (.115, .048, .022))
SZKLO_B = E._k('brudne szkło', (.085, .068, .030))
SZKLO_Z = E._k('brudne szkło zapalone', (.26, .165, .045), .61)
DNO_W = E.Z_WODY - 4.0                                       # dokąd schodzą mury i pale


def luk(xc, r=RN, n=12, hs=HS, hl=HL): a = np.linspace(0, pi, n + 1); return np.stack([xc + r * np.cos(a), hs + hl * r / RN * np.sin(a)], 1)       # (x, z) od +X do −X


def nawa(xc, g, nr, odm, dok, hs=HS):
    """Jedna nawa: sklepienie z ciemnej blachy z zaciekami, żebra łuków, świetlik w kalenicy i trzy świetliki połaci, szczyt ku wodzie (+Y) i ku miastu (−Y)."""
    L0 = luk(xc, hs=hs); q = np.concatenate([[(xc + RN, DNO_W)], L0, [(xc - RN, DNO_W)]]); ys = np.linspace(-YL, YL, 7); S = np.stack([np.stack([q[:, 0], np.full(len(q), y), q[:, 1]], 1) for y in ys], 1); n = len(q) - 1
    zac = g.random(6) < .45; kol = [[K(E.BETON_J if not 0 < i < n - 1 else ZACIEK_R if (i in (1, 2, n - 3, n - 2) and zac[j]) or g.random() < .04 else BLACHA_D2 if g.random() < .22 else BLACHA_D) for j in range(6)] for i in range(n)]
    E.plat(S, lambda i, j: kol[i][j], ('od', (xc, 0, 0)), 40)
    for y in ys[1:-1]: L = luk(xc, RN + .5, 10, hs); R.rura(np.column_stack([L[:, 0], np.full(len(L), y), L[:, 1] + .4]), .7, E.RDZA if g.random() < .5 else BLACHA_D2, 4, (False, False))
    zt = hs + HL; N.pudla([(xc - 3.2, xc + 3.2, -YL + 12, YL - 12, zt - .6, zt + 2.6)], BLACHA_D2, 'd'); E.czworokaty([[(xc + s * 3.25, -YL + 14, zt + .5), (xc + s * 3.25, YL - 14, zt + .5), (xc + s * 3.25, YL - 14, zt + 2.1), (xc + s * 3.25, -YL + 14, zt + 2.1)] for s in (1, -1)], SZKLO_B, np.array([(1, 0, 0), (-1, 0, 0)]))
    for k in range(3):                                                       # świetliki połaci: skośne ramy ze szkłem, jeden się świeci
        s = 1 if (k + nr) % 2 else -1; a0 = pi / 2 - s * .62; y = -YL + 34 + k * 52 + g.uniform(-6, 6); c = np.array((xc + RN * math.cos(a0), y, hs + HL * math.sin(a0))); t = np.array((-RN * math.sin(a0), 0, HL * math.cos(a0))); t /= np.linalg.norm(t); nn = np.array((t[2], 0, -t[0])) * (1 if t[2] * s > 0 else -1); nn = nn if nn[2] > 0 else -nn; u = np.array((0, 1.0, 0))
        Q = [c + nn * .9 + t * a + u * b for a, b in ((-4, -7), (4, -7), (4, 7), (-4, 7))]; E.czworokaty([Q], SZKLO_Z if k == (nr + odm) % 3 else SZKLO_B, nn); R.rura(Q + Q[:1], .28, E.RDZA, 3, (False, False))
    for k in range(2): x, y = xc + g.uniform(-20, 20), g.uniform(-YL + 20, YL - 20); z = hs + HL * math.sqrt(max(0, 1 - ((x - xc) / RN) ** 2)) - .5; E.skrzynki([(x, y, z)], [(3.4, 3.4, 2.6)], E.BLACHA)
    if hs > HS + 1:                                                          # podwyższona nawa: pas okien nad sąsiednimi dachami
        for s in (1, -1): E.czworokaty([[(xc + s * (RN + .15), -YL + 6 + i * 14, HS + 3.5), (xc + s * (RN + .15), -YL + 16 + i * 14, HS + 3.5), (xc + s * (RN + .15), -YL + 16 + i * 14, hs - 1.5), (xc + s * (RN + .15), -YL + 6 + i * 14, hs - 1.5)] for i in range(12)], np.array([K(SZKLO_Z if g.random() < .16 else SZKLO_B) for _ in range(12)]), (s, 0, 0))
    szczyt(xc, YL, 1, g, nr, odm, dok, hs); szczyt(xc, -YL, -1, g, nr, odm, False, hs)


def szczyt(xc, y, s, g, nr, odm, dok, hs=HS):
    """Szczyt nawy: kamienna rama łuku, ściana cofnięta o 1,6 m, brama, nad nią wachlarz brudnego szkła w cienkich szprosach; zapalone 1–2 pola."""
    przod = s > 0; ku = (0, s, 0); Lz, Lw = luk(xc, RN, 12, hs), luk(xc, RN - 3.4, 12, hs, HL - 3.4 * HL / RN); P3 = lambda L, yy: np.column_stack([L[:, 0], np.full(len(L), yy), L[:, 1]]); m = E.KAMIEN if przod else E.BETON_J; yw = y - s * 1.6; z0 = DNO_W if przod else 0.0
    rama_z = np.concatenate([[(xc + RN, y, z0)], P3(Lz, y), [(xc - RN, y, z0)]]); rama_w = np.concatenate([[(xc + RN - 3.4, y, z0)], P3(Lw, y), [(xc - RN + 3.4, y, z0)]]); gl = rama_w + (0, yw - y, 0)
    E.plat(np.stack([rama_z, rama_w], 1), m, ku, 5); E.plat(np.stack([rama_w, gl], 1), E.PIASKOWIEC if przod else E.BETON, ('do', (xc, y, hs)), 30)
    bw, bh = (24.0, 19.0) if przod else (9.0, 7.0); x0, x1 = xc - RN + 3.4, xc + RN - 3.4; hb = hs + 3.0
    Q = [[(x0, yw, z0), (xc - bw, yw, z0), (xc - bw, yw, hb), (x0, yw, hb)], [(xc + bw, yw, z0), (x1, yw, z0), (x1, yw, hb), (xc + bw, yw, hb)], [(xc - bw, yw, bh), (xc + bw, yw, bh), (xc + bw, yw, hb), (xc - bw, yw, hb)]]
    if przod and not dok: Q.append([(xc - bw, yw, z0), (xc + bw, yw, z0), (xc + bw, yw, 0), (xc - bw, yw, 0)])                                           # mur pod progiem bramy
    E.czworokaty(Q, E.BETON_J, ku)
    c = np.array((xc, yw, hb)); W = P3(Lw, yw); W = W[W[:, 2] >= hb - .01]; W = np.concatenate([[(x1 - .0, yw, hb)], W, [(x0, yw, hb)]]) if len(W) else W; T, C = [], []; ile = (len(W) - 1) * 2; zap = set(g.choice(ile, 2 if przod else 1, replace=False).tolist()) if przod or g.random() < .5 else set()
    for i in range(len(W) - 1):
        a, b = W[i], W[i + 1]; a2, b2 = c + (a - c) * .30, c + (b - c) * .30; am, bm = c + (a - c) * .66, c + (b - c) * .66
        for k, (q0, q1, q2, q3) in enumerate(((a2, am, bm, b2), (am, a, b, bm))): T.append([q0, q1, q2, q3]); C.append(K(SZKLO_Z if i * 2 + k in zap else (SZKLO_B, SZKLO_B, E.SZKLO_C, D.ZACIEK)[g.integers(0, 4)]))
    E.czworokaty(np.array(T), np.array(C), ku); E.czworokaty([[c, c + (a - c) * .30, c + (b - c) * .30, c] for a, b in zip(W[:-1], W[1:])], E.BETON_J, ku)
    for f in (.30, .66): R.rura(np.array([c + (q - c) * f + (0, s * .2, 0) for q in W]), .2, E.CIEMNE, 3, (False, False))
    for i in range(len(W)): R.rura([c + (W[i] - c) * .30 + (0, s * .2, 0), W[i] + (0, s * .2, 0)], .17, E.CIEMNE, 3, (False, False))                    # cienkie szprosy wachlarza
    if przod: D.cyfry(str((nr + 1 + odm * 3) % 10 or 7), c + (-3.2, .25, 1.2), (1, 0, 0), (0, 0, 1), 8.6)                                              # wyblakły numer nawy na tarczy nad bramą
    # brama
    if not przod: E.czworokaty([[(xc - bw, yw + s * .1, 0), (xc + bw, yw + s * .1, 0), (xc + bw, yw + s * .1, bh), (xc - bw, yw + s * .1, bh)]], D.BRAMA, ku); return
    otw = 1.0 if dok else (.34 if nr == (odm + 1) % 3 else 0.0); zb = bh * otw; yb = yw - .8
    if otw < 1: E.czworokaty([[(xc - bw, yw + .15, zb), (xc + bw, yw + .15, zb), (xc + bw, yw + .15, bh), (xc - bw, yw + .15, bh)]], D.BRAMA, ku); E.czworokaty([[(xc - bw, yw + .22, zb + k * 3.1 + .2), (xc + bw, yw + .22, zb + k * 3.1 + .2), (xc + bw, yw + .22, zb + k * 3.1 + .55), (xc - bw, yw + .22, zb + k * 3.1 + .55)] for k in range(int((bh - zb) / 3.1))], E.BLACHA, ku)
    else: N.pudla([(xc - bw, xc + bw, yw - .5, yw + .1, bh - 4.5, bh)], D.BRAMA, 'd')
    if otw > 0:                                                              # widać wnętrze: przy doku kanał z wodą, burty z odbojnicami, kładki i jacht w głębi
        gl_ = 56.0 if dok else 24.0; zd = DNO_W if dok else .05; zs = max(zb, 12)
        E.czworokaty([[(xc - bw, yb - gl_, zd), (xc + bw, yb - gl_, zd), (xc + bw, yb - gl_, zs), (xc - bw, yb - gl_, zs)]], E.BETON if dok else E.SALA2, ku); E.czworokaty([[(xc + k * bw, yb - gl_, zd), (xc + k * bw, yb, zd), (xc + k * bw, yb, zs), (xc + k * bw, yb - gl_, zs)] for k in (1, -1)], E.BETON, np.array([(-1, 0, 0), (1, 0, 0)]))
        E.czworokaty([[(xc - bw, yb - gl_, zs), (xc + bw, yb - gl_, zs), (xc + bw, yb, zs), (xc - bw, yb, zs)]], E.SPOD, (0, 0, -1))
        if dok:
            E.czworokaty([[(xc - bw, yb - gl_, E.Z_WODY + .2), (xc + bw, yb - gl_, E.Z_WODY + .2), (xc + bw, y + 1, E.Z_WODY + .2), (xc - bw, y + 1, E.Z_WODY + .2)]], D.WODA_C, (0, 0, 1))
            for k in (1, -1):                                                # boczne kładki nad wodą, odbojnice, sprzęt przeładunkowy
                xa, xb = xc + k * (bw - 7), xc + k * bw; N.pudla([(min(xa, xb), max(xa, xb), yb - gl_, yb, -1.0, .2)], E.BETON_J, 'd'); E.czworokaty([[(xa, yb - gl_, -.9), (xa, yb, -.9), (xa, yb, -.3), (xa, yb - gl_, -.3)]], D.PAS_Z, (-k, 0, 0))
                N.pudla([(xa - .5 * k - .5, xa - .5 * k + .5, yy - 1.2, yy + 1.2, E.Z_WODY - .5, -.6) for yy in np.arange(yb - gl_ + 6, yb, 9.0)], E.CIEMNE, 'd'); E.skrzynki([(xc + k * (bw - 3.4), yb - 12 - i * 9, .2) for i in range(4)], [(4.2, 3.0, 2.4)], (E.TKANINA[2], E.BLACHA)[k > 0])
            N.pudla([(xc - bw, xc + bw, yb - 31, yb - 28, 14.0, 15.6)], E.RDZA, ''); N.pudla([(xc - 2, xc + 2, yb - 31.5, yb - 27.5, 10.5, 14.0)], E.BLACHA, ''); R.rura([(xc, yb - 29.5, 10.5), (xc, yb - 29.5, 5.5)], .12, E.CIEMNE, 3, (False, False))      # suwnica pomostowa z hakiem nad jachtem
            E.jacht(xc + 2, yb - 30, 44, pi / 2, 5); E.ludzie(np.array([(xc - bw + 2 + (i % 2) * 2.4, yb - 16 - i * 5, .2) for i in range(7)]), 4)
            E.neon([(xc - bw + .6, yb - 40, 11.0), (xc + bw - .6, yb - 40, 11.0)], E.ABSYNT, .4); E.lampa((xc, yb - 34, 13), (0, .1, -1), .45, (30, 30), (.45, 1.0, .45))      # zieleń dopiero w głębi nawy
        else: E.czworokaty([[(xc - bw, yb - gl_, zd), (xc + bw, yb - gl_, zd), (xc + bw, yb, zd), (xc - bw, yb, zd)]], E.BETON, (0, 0, 1)); E.skrzynki([(xc + k * 6, yb - 8 - abs(k) * 2, .05) for k in (-2, -1, 0, 1.5)], [(5, 3.2, 2.8)], E.TKANINA[2]); D.tlum(xc - bw + 2, xc + bw - 2, yb - 5, yb, .05, 5, nr)
    # pas ostrzegawczy na nadprożu i dwie lampy po bokach bramy
    E.czworokaty([[(xc - bw, yw + .2, bh), (xc + bw, yw + .2, bh), (xc + bw, yw + .2, bh + 1.1), (xc - bw, yw + .2, bh + 1.1)]], D.PAS_Z, ku)
    for k in (1, -1): E.lampion((xc + k * (bw + 2.6), y + .8, bh - 3), .8, n=5); N.pudla([(xc + k * (bw + 2.6) - .3, xc + k * (bw + 2.6) + .3, y - .2, y + .9, bh - 2.2, bh - 1.6)], E.BLACHA)


def okap_doku(xc, g):
    """Głęboki okap nad wlotem wodnym: przedłużenie sklepienia o 34 m nad wodę na czterech słupach; spod niego nie widać, co wpływa do nawy."""
    a = np.linspace(pi * .14, pi * .86, 9); r = RN + 1.5; ys = np.array((YL - .5, YL + 12, YL + 24, YL + 34.0)); S = np.stack([np.stack([xc + r * np.cos(a), np.full(9, y), HS - 1.5 - k * .9 + HL * np.sin(a)], 1) for k, y in enumerate(ys)], 1)
    E.plat(S, lambda i, j: K(ZACIEK_R if i in (0, 7) and j % 2 else BLACHA_D), (0, 0, 1), 40); E.plat(S - (0, 0, .5), E.SPOD, (0, 0, -1), 40); R.rura(S[:, -1] + (0, .2, -.2), .8, E.RDZA, 4, (False, False)); R.rura(S[:, 1] + (0, 0, -.3), .55, E.RDZA, 4, (False, False))
    for s in (0, -1):
        for y in (ys[1], ys[3] - 1): p = np.array((S[s, 0, 0], y, np.interp(y, ys, S[s, :, 2]))); R.rura([(p[0], p[1], DNO_W), p], 1.1, E.BETON_J, 5, (False, False)); R.rura([(p[0], p[1], 9.0), (p[0], YL, 16.0)], .5, E.RDZA, 3, (False, False))
    E.czworokaty([[(xc - 20, ys[3] + .9, S[4, -1, 2] - 5.5), (xc + 20, ys[3] + .9, S[4, -1, 2] - 5.5), (xc + 20, ys[3] + .9, S[4, -1, 2] - 1.2), (xc - 20, ys[3] + .9, S[4, -1, 2] - 1.2)]], BLACHA_D2, (0, 1, 0)); E.czworokaty([[(xc - 20, ys[3] + .8, S[4, -1, 2] - 5.5), (xc + 20, ys[3] + .8, S[4, -1, 2] - 5.5), (xc + 20, ys[3] + .8, S[4, -1, 2] - 1.2), (xc - 20, ys[3] + .8, S[4, -1, 2] - 1.2)]], E.SPOD, (0, -1, 0))      # fartuch z blachy na czole okapu


def suwnica(x, y0, h=44.0, roz=40.0, wysieg=64.0):
    """Suwnica bramowa na nabrzeżu: cztery nogi, kratowa belka, kabina z oknem, wysięgnik daleko nad wodę, hak i czerwone światło."""
    yb = y0 + 2.0; gl = 11.0; N.pudla([(x - roz / 2 + k * (roz - 1.8), x - roz / 2 + 1.8 + k * (roz - 1.8), yy, yy + 1.6, 0, h) for k in (0, 1) for yy in (yb, yb + gl - 1.6)], E.RDZA, 'd'); N.pudla([(x - roz / 2 - 2, x + roz / 2 + 2, yb - .6, yb + gl + .6, h, h + 4.2)], E.BLACHA)
    for k in (0, 1):
        xx = x - roz / 2 + .9 + k * (roz - 1.8)
        for z in np.arange(8.0, h - 4, 9.0): R.rura([(xx, yb + .8, z), (xx, yb + gl - .8, z + 9)], .28, E.RDZA, 3, (False, False))
    for z in (h * .45,): N.pudla([(x - roz / 2, x + roz / 2, yb + .2, yb + 1.2, z, z + 1.2), (x - roz / 2, x + roz / 2, yb + gl - 1.2, yb + gl - .2, z, z + 1.2)], E.RDZA)
    a = np.array((x - 6, yb + gl * .5, h + 4.2)); b = np.array((x + 6, yb + wysieg, h + 22.0)); R.rura([a, b], (2.4, .8), E.RDZA, 4, (True, True)); R.rura([a + (0, -3, 16), b], .22, E.CIEMNE, 3, (False, False)); R.rura([a, a + (0, -3, 16)], 1.1, E.RDZA, 4, (False, False)); R.rura([a + (0, -3, 16), a + (0, -gl, 0)], .22, E.CIEMNE, 3, (False, False))
    hk = a + (b - a) * .86; R.rura([hk, (hk[0], hk[1], 9.0)], .14, E.CIEMNE, 3, (False, False)); E.skrzynki([(hk[0], hk[1], 5.2)], [(6.1, 2.5, 2.6)], E.RDZA); N.pudla([(x + roz / 2 - 9, x + roz / 2 - 1, yb + gl + .6, yb + gl + 5, h - 4, h + 1)], E.BLACHA)
    E.czworokaty([[(x + roz / 2 - 8.4, yb + gl + 5.05, h - 2.6), (x + roz / 2 - 1.6, yb + gl + 5.05, h - 2.6), (x + roz / 2 - 1.6, yb + gl + 5.05, h - .2), (x + roz / 2 - 8.4, yb + gl + 5.05, h - .2)]], E.SALA2, (0, 1, 0)); E.lampion(a + (0, -3, 16.8), 1.0, E.CZERWONE, 4); E.lampion(b + (0, 0, .9), .7, E.CZERWONE, 4)


def magazyn(odm):
    g = D.los(700 + odm); a = 1.5 * SZ
    for i in range(3): nawa((i - 1) * SZ, g, i, odm, odm == 1 and i == 1, HS + 12.0 if odm == 0 and i == 1 else HS)
    # kosze między nawami, rury spustowe, mury boczne schodzące do wody, przybudówki od miasta
    for x in (-SZ / 2, SZ / 2): N.pudla([(x - 2, x + 2, -YL, YL, HS - 2, HS + 1.2)], E.BETON_J, 'd'); R.rura([(x, YL + .9, HS), (x, YL + .9, .2)], .7, E.RDZA, 5, (False, False))
    for s in (1, -1): E.dobudowki(np.array([(s * (a + .5), s * (YL - 8)), (s * (a + .5), -s * (YL - 8))]), .1, 10, 9, 40 + odm + s, (4, 8), (7, 16), (3.6, 8), .35, 4000.0); E.rury(np.array([(s * (a + 1.4), -YL + 4, HS - 4), (s * (a + 1.4), YL - 4, HS - 4)]), .9, 2, 2.0, kier=(0, 0, -1), n=5)
    E.dobudowki(np.array([(-a + 6, -YL - .5), (a - 6, -YL - .5)]), .1, 8, 10, 60 + odm, (4, 7), (7, 14), (3.4, 7), .4, 4000.0)
    # nabrzeże na palach; przy tajnym doku przerwane: tam wpływa się pod bramę
    y0, y1 = YL, YL + 16.0; odc = ((-a - 4, -24.0), (24.0, a + 4)) if odm == 1 else ((-a - 4, a + 4),)
    for xa, xb in odc:
        N.pudla([(xa, xb, y0, y1, -1.4, -.05)], E.BETON, 'o'); E.profil(np.array([(xb, y1), (xa, y1)]), [(0, -1.4, E.SPOD), (0, -.8, E.BETON_J), (0, .35, E.BETON_J), (-.8, .35, None)], False)
        N.pudla([(x - .5, x + .5, y1 - .6, y1 + .4, DNO_W, -1.3) for x in np.arange(xa + 3, xb - 2, 13.0)], E.DREWNO, 'dg'); N.pudla([(x - .45, x + .45, y1 + .4, y1 + 1.0, -3.2, -.4) for x in np.arange(xa + 6, xb - 4, 6.5)], E.CIEMNE, 'd')      # pale i odbojnice
        E.skrzynki([(x, y1 - 1.6, .0) for x in np.arange(xa + 6, xb, 26.0)], [(.9, .9, 1.1)], E.CIEMNE)
    if odm == 1:
        for s in (1, -1): E.czworokaty([[(s * 24, y0, -1.4), (s * 24, y1, -1.4), (s * 24, y1, -.05), (s * 24, y0, -.05)]], E.BETON_J, (-s, 0, 0)); E.czworokaty([[(s * 24, y0, -1.2), (s * 24, y1, -1.2), (s * 24, y1, -.5), (s * 24, y0, -.5)]], D.PAS_Z, (-s, 0, 0))
        okap_doku(0.0, g); D.kladka((-24, y1 - 3, 9.0), (24, y1 - 3, 9.0), 2.6, E.RDZA)                                    # podnoszona kładka nad wlotem: stoi w górze
        for s in (1, -1): R.rura([(s * 24.6, y1 - 3, -.05), (s * 24.6, y1 - 3, 9.0)], .5, E.RDZA, 4, (False, False))
    # stosy skrzyń i kontenerów, ludzie, kałuże, lampy
    P = np.column_stack([g.uniform(-a, a, 30), g.uniform(y0 + 2.5, y1 - 4, 30), np.zeros(30), g.uniform(0, 3, 30)]); P = P[(np.abs(((P[:, 0] + SZ * 1.5) % SZ) - SZ / 2) > 26) & ((odm != 1) | (np.abs(P[:, 0]) > 30))]; kol = np.array([K(q) for q in (E.TKANINA[2], E.RDZA, D.PLOTNO, E.BLACHA, E.TKANINA[4])])[g.integers(0, 5, len(P))]; wym = np.column_stack([g.uniform(2.4, 6, len(P)), g.uniform(2.2, 2.6, len(P)), g.uniform(1.6, 2.8, len(P))]); E.skrzynki(P, wym, kol)
    j = g.random(len(P)) < .55; P2 = P[j].copy(); P2[:, 2] = wym[j][:, 2]; P2[:, 3] += g.uniform(-.2, .2, len(P2)); E.skrzynki(P2, wym[j] * (.9, .9, .8), kol[j][::-1])
    D.tlum(-a, a, y0 + 1.5, y1 - 2, .0, 16, 30 + odm); D.kaluze(-a, a, y0 + 3, y1 - 3, -.05, 5, odm + 3, (1.6, 4))
    for x in (-SZ, 0, SZ): R.rura([(x + SZ / 2 - 3, y1 - 1.5, 0), (x + SZ / 2 - 3, y1 - 1.5, 8.5), (x + SZ / 2 - 3, y1 - 4.5, 9.3)], .22, E.BLACHA, 3, (False, False)); E.lampion((x + SZ / 2 - 3, y1 - 4.5, 8.9), .7, n=4)
    # odmiana: suwnica i linia dachu
    if odm == 0:
        suwnica(SZ - 8, y0, 46.0, 40.0, 66.0); D.zbiornik(-a - 9, 40, 0, 4.2, 11); D.barka(-SZ, y1 + 9, 48, 0.0, 3); D.barka(30, y1 + 28, 36, .25, 4); E.pomost([(-a + 4, y1), (-a + 4, y1 + 30)], 4.0, -.6)
    if odm == 1:
        suwnica(-SZ - 6, y0, 34.0, 34.0, 44.0); D.barka(SZ + 4, y1 + 8, 44, pi, 8); E.jacht(-18, y1 + 52, 26, 1.9, 8); D.zbiornik(a + 9, -50, 0, 3.6, 9, E.BLACHA)
    if odm == 2:
        suwnica(-SZ + 10, y0, 38.0, 36.0, 52.0); przybudowka(a, g); D.barka(-20, y1 + 9, 52, 0.0, 9); D.barka(SZ - 4, y1 + 24, 34, 2.9, 10)
        x = SZ / 2; N.pudla([(x - 13, x + 13, YL - 46, YL - 14, HS + 1.2, HS + 12.5)], E.BETON_J, 'd'); E.czworokaty([[(x - 12, YL - 13.9, HS + 5), (x + 12, YL - 13.9, HS + 5), (x + 12, YL - 13.9, HS + 10.5), (x - 12, YL - 13.9, HS + 10.5)]], E.SALA2, (0, 1, 0)); okap = np.array([(x + 13, YL - 14), (x - 13, YL - 14)]); E.profil(okap, [(0, HS + 12.5, E.CICHA), (2.4, HS + 12.9, E.BETON_J), (2.4, HS + 13.8, E.BETON_J), (0, HS + 13.8, None)], False)
        N.pudla([(x - 13, x + 13, YL - 46, YL - 14, HS + 12.5, HS + 13.8)], E.BETON_J, 'dk'); D.schodki((x - 16, YL + 1.6, .05), (x - 2, YL + 1.6, HS + 1.2), 2.4, 12)
    E.lampa((0, y1 + 6, 16), (0, -.7, -1), .7, (2 * a, 8), (1.0, .58, .28))


def przybudowka(a, g):
    """Boczna przybudówka techniczna: niska hala z dachem pulpitowym, kotłownia z kominem, zbiorniki i rurociąg na dach nawy."""
    x0, x1 = a + .4, a + 30.0; ya, yb = -YL + 24, YL - 34
    Q = [[(x0, ya, 23.0), (x1, ya, 13.0), (x1, yb, 13.0), (x0, yb, 23.0)]]; E.czworokaty(Q, BLACHA_D, (.3, 0, 1)); E.czworokaty([[(x1, ya, DNO_W), (x1, yb, DNO_W), (x1, yb, 13.0), (x1, ya, 13.0)]], E.BETON_J, (1, 0, 0))
    for y, s in ((ya, -1), (yb, 1)): E.czworokaty([[(x0, y, DNO_W if s > 0 else 0), (x1, y, DNO_W if s > 0 else 0), (x1, y, 13.0), (x0, y, 13.0)]], E.BETON_J, (0, s, 0)); R.dodaj(np.array([(x0, y, 13.0), (x1, y, 13.0), (x0, y, 23.0)]), [(0, 1, 2, -1) if s < 0 else (1, 0, 2, -1)], K(E.BETON_J), None, 5)
    E.czworokaty([[(x1 + .1, ya + 8 + i * 13, 6.5), (x1 + .1, ya + 17 + i * 13, 6.5), (x1 + .1, ya + 17 + i * 13, 10.5), (x1 + .1, ya + 8 + i * 13, 10.5)] for i in range(8)], np.array([K(SZKLO_Z if i in (2, 5) else SZKLO_B) for i in range(8)]), (1, 0, 0))
    N.walec(x1 - 9, yb - 14, 13.0, 78.0, 3.4, E.RDZA, 8, 2.3); N.walec(x1 - 9, yb - 14, 78.0, 80.5, 2.9, E.CIEMNE, 8); E.lampion((x1 - 9, yb - 14, 81.6), .9, E.CZERWONE, 4)                                # komin
    for z in (38.0, 60.0): N.walec(x1 - 9, yb - 14, z, z + 1.4, 3.9 - (z - 13) * .017, BLACHA_D2, 8)
    D.zbiornik(x1 + 8, ya + 20, 0, 5.2, 14); D.zbiornik(x1 + 8, ya + 36, 0, 4.0, 11, E.BLACHA); D.zbiornik(x1 + 7, ya + 50, 0, 3.0, 8)
    E.rury(np.array([(x1 + 8, ya + 20, 15.5), (x1 - 12, ya + 20, 20.0), (a - 10, ya + 20, HS + 26.0)]), 1.1, 2, 2.6, kier=(0, 1, 0), n=5)


def zbuduj(teren='brzeg', odmiana=0, **_):
    odmiana = int(odmiana)
    if odmiana >= 0: magazyn(odmiana % 3); return [E.czesc(f'Skrytka · odmiana {odmiana % 3}')] + E.zamknij_ekrany()
    wyn = []; OPIS['promien'] = 470.0                                       # arkusz: sąsiedzi studia stają dalej
    for i in range(3):
        n0 = len(E.LAMPY)
        with N.obrot_z((i - 1) * 300.0, 0, 0, 0.0): magazyn(i)
        for k in range(n0, len(E.LAMPY)): E.LAMPY[k] = (tuple(np.add(E.LAMPY[k][0], ((i - 1) * 300.0, 0, 0))),) + E.LAMPY[k][1:]
        wyn.append(E.czesc(f'Skrytka · odmiana {i}'))
    return wyn + E.zamknij_ekrany()
