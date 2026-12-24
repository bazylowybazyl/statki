# KLUB „STĘPKA” W STARYM DOKU — dominanta półświatka. Jeden gest: dziób dawnego okrętu sterczy z betonowego doku pod kątem 40°.
# Poszycie między wręgami zdjęto, więc widać wnętrze: POZIOME stropy klubu przecinają skośne wręgi (ta sama warstwa co w hotelach, tylko w cudzym
# kadłubie). Pokład otwarty ku nadlatującemu graczowi (−X): stropy wychodzą na niego kaskadą tarasów. Jedna linia magenty biegnie po burcie do dziobu.
import math
import numpy as np
import elementy as E
import dol_narz as D
from elementy import N, R, K

OPIS = dict(nazwa='Klub „Stępka”', zespol='polswiatek', rola='dominanta', teren='brzeg', przod=150.0, promien=300.0, odmiany=1, budzet=60000)
pi = math.pi
FARBA = E._k('stara farba burty', (.17, .165, .15))
FARBA_J = E._k('farba wyblakła', (.25, .235, .205))
DENNA = E._k('farba denna', (.19, .060, .030))
ZACIEK_B = E._k('burta z zaciekami', (.15, .095, .060))
KF = np.array((0, .05, .25, .6, 1.0)); FF = np.array((0, .42, .90, 1.03, 1.0))            # szerokość wręgi w funkcji wysokości


class Kadlub:
    def __init__(s, dlugosc=330.0, kat=40.0):
        s.L = dlugosc; a = math.radians(kat); s.d = np.array((math.cos(a), 0, math.sin(a))); s.u = np.array((-math.sin(a), 0, math.cos(a))); s.O = np.array((-150.0, 0, -8.0)); s.sa, s.ca = math.sin(a), math.cos(a); s.od, s.do = .18, .66      # pokład otwarty od–do

    def kil(s, t): return 80 * np.clip((np.asarray(t, float) - .42) / .58, 0, 1) ** 2.0
    def pok(s, t): return 70 + 16 * np.clip(t, 0, 1) ** 2
    def br(s, t): return 45 * (1 - np.clip(t, 0, 1) ** 2.4) ** .9 + 1.2

    def sek(s, t, k, bok=1.0, wy=0.0):
        """Punkt poszycia: t wzdłuż kadłuba (0 dok, 1 dziób), k od stępki (0) do krawędzi pokładu (1), bok ±1; `wy` — metry na zewnątrz."""
        t, k = np.broadcast_arrays(np.asarray(t, float), np.asarray(k, float)); tt = np.clip(t, 0, 1); kl, pk = s.kil(tt), s.pok(tt); h = kl + (pk - kl) * k; y = bok * s.br(tt) * np.interp(k, KF, FF); dl = s.L * t + 28 * tt * k
        P = s.O + s.d * dl[..., None] + s.u * h[..., None] + np.array((0, 1.0, 0)) * y[..., None]
        if np.any(wy): c = s.O + s.d * dl[..., None] + s.u * ((kl + pk) / 2)[..., None]; n = P - c; n /= np.maximum(np.linalg.norm(n, axis=-1, keepdims=True), 1e-9); P = P + n * wy
        return P

    def strop(s, z, n=160):
        """Przekrój kadłuba płaszczyzną poziomą z: punkty (x, y ≥ 0) od krawędzi pokładu w stronę stępki oraz t tej krawędzi."""
        t = np.linspace(-.12, 1, n); tt = np.clip(t, 0, 1); kl, pk = s.kil(tt), s.pok(tt); k = (z - s.O[2] - s.L * t * s.sa - kl * s.ca) / (28 * tt * s.sa + (pk - kl) * s.ca); ok = (k > .035) & (k <= 1.0)
        if ok.sum() < 3: return None, 0
        P = s.sek(t[ok], k[ok]); return P[:, :2], float(t[ok][0])


def poszycie(B):
    """Wręgi co 12 m, poszycie tylko na dnie, przy doku, na dziobie i w pasie przy pokładzie; reszta burt otwarta."""
    nf = 30; ts = np.linspace(-.07, 1, nf); kb = np.array((0, .05, .25, .44, .63, .82, 1.0)); g = D.los(17); Q, C, QO, NO, TO = [], [], [], [], []; PL = g.random((2, nf // 3 + 2, 4)) < .64      # płaty starego poszycia: 3 wręgi × 2 pasy
    for bok in (1, -1):
        G = np.stack([B.sek(ts, k, bok) for k in kb], 1)                                       # [wręga, pas, 3]
        for i in range(nf - 1):
            t = (ts[i] + ts[i + 1]) / 2
            for j in range(len(kb) - 1):
                dno = j < 2; pelne = dno or j == len(kb) - 2 or t < .10 or t > B.do + .06 or PL[int(bok > 0), i // 3, j // 2] or g.random() < (.06 if B.od - .06 < t < B.do else .6)
                if not pelne: continue
                Q.append([G[i, j], G[i + 1, j], G[i + 1, j + 1], G[i, j + 1]]); r = g.random(); C.append(K(DENNA if dno and r < .85 else E.RDZA if r > .84 else ZACIEK_B if r > .72 else FARBA_J if r > .50 else FARBA))
                if not dno and g.random() < .5: c = (G[i, j] + G[i + 1, j] + G[i + 1, j + 1] + G[i, j + 1]) / 4; QO.append(c); NO.append((0, bok, .2)); TO.append(B.d)
    Q = np.array(Q); c = Q.mean(1); os_ = B.O + B.d * ((c - B.O) @ B.d)[:, None] + B.u * 34; E.czworokaty(Q, np.array(C), c - os_); kier = c - os_; kier /= np.linalg.norm(kier, axis=1, keepdims=True); E.czworokaty(Q - kier[:, None] * .35, E.SPOD, -kier)      # poszycie od środka: przez otwarty pokład widać je z góry
    D.okna_luzem(np.array(QO), np.array(NO), np.array(TO), szer=1.7, wys=1.7, ziarno=5)
    # wręgi: pas blachy wokół całego przekroju
    kk = np.concatenate([kb[::-1], kb[1:]]); bb = np.concatenate([np.ones(len(kb)), -np.ones(len(kb) - 1)])
    for i, t in enumerate(ts):
        if t > .97: continue
        a0, a1 = B.sek(t - .0025, kk, bb, -.4), B.sek(t + .0025, kk, bb, -.4); b0, b1 = B.sek(t - .0025, kk, bb, 2.3), B.sek(t + .0025, kk, bb, 2.3); m = (E.RDZA, E.BLACHA, FARBA)[i % 3]
        E.plat(np.stack([a0, b0, b1, a1], 1), m, ('od', tuple(B.sek(t, .5, 0.0))), 25)
        if B.od < t < B.do + .03: R.rura([B.sek(t, 1.0, 1), B.sek(t, 1.0, -1)], 1.0, E.RDZA, 4, (False, False))               # belka pokładu nad otwartą ładownią
    # stewa dziobowa i zamknięty pokład dziobu i rufy
    tt = np.linspace(-.07, 1, 22); R.rura(B.sek(tt, 0.0, 0.0, 0.0) - B.u * 1.6, np.linspace(3.4, 1.8, 22), DENNA, 5, (True, True)); tt = np.linspace(.86, 1.0, 5); R.rura(B.sek(tt, np.linspace(.0, 1.0, 5), 0.0, 1.2), 2.0, E.RDZA, 5, (False, True))      # stępka na całej długości i stewa dziobowa
    for bok in (1, -1):                                                      # kotwica w kluzie, wyblakły numer na dziobie, znaki zanurzenia
        kl = B.sek(.90, .74, bok, 2.6); n_ = np.array((0, bok * 1.0, 0)); E.czworokaty([[kl + B.d * a + B.u * b for a, b in ((-3, -3), (3, -3), (3, 3), (-3, 3))]], E.CIEMNE, n_); kt = kl + n_ * 1.2
        R.rura([kt, kt - B.u * 15], .7, E.CIEMNE, 4, (False, False)); R.rura([kt - B.u * 3 - B.d * 4, kt - B.u * 3 + B.d * 4], .5, E.CIEMNE, 4, (True, True)); R.rura([kt - B.u * 11 - B.d * 6, kt - B.u * 15.5, kt - B.u * 11 + B.d * 6], (.5, 1.0, .5), E.CIEMNE, 4, (True, True))
        o = B.sek(.86 if bok > 0 else .76, .36, bok, 2.9); D.cyfry('47', o, -B.d * bok, B.u, 17.0, None, n_)
        for q in np.arange(.08, .30, .035): pp = B.sek(.78, q, bok, 2.9); E.czworokaty([[pp, pp + B.d * 2.2, pp + B.d * 2.2 + B.u * .7, pp + B.u * .7]], D.FARBA_W, n_)
    for a, b in ((-.07, B.od), (B.do + .03, 1.0)):
        t = np.linspace(a, b, 8); E.plat(np.stack([B.sek(t, 1.0, 1), B.sek(t, 1.0, 0.0) + B.u * 2.5, B.sek(t, 1.0, -1)], 1), lambda i, j: K((FARBA, FARBA_J, FARBA, E.DREWNO)[(i * 2 + j) % 4]), tuple(B.u), 30)
    # jedna linia magenty na każdej burcie, od doku do dziobu
    t = np.linspace(0.0, .995, 30)
    for bok in (1, -1): p = B.sek(t, .93, bok, 2.7); q = B.sek(t, .93 - 4.2 / (B.pok(t) - B.kil(t) + 1e-6), bok, 2.7); E.plat(np.stack([q, p], 1), E.MAGENTA, (0, bok, 0), 30)
    E.lampion(B.sek(1.0, 1.0, 0.0) + B.u * 3 + B.d * 2, 2.2, E.CZERWONE)


def wnetrze(B):
    """Poziome stropy klubu w skośnym kadłubie, przegroda światła w osi i kaskada tarasów na otwartym pokładzie."""
    # przegroda w płaszczyźnie symetrii: świecące tło widoczne między wręgami z obu stron
    t = np.linspace(-.07, .93, 34); hh = np.linspace(.06, .93, 6); S = np.stack([B.sek(t, k, 0.0) for k in hh], 1); g = D.los(23); kol = np.array([[K((E.SALA2, E.SALA2, E.SALA, E.SALA2, E.SALA2)[g.integers(0, 5)]) for _ in range(5)] for _ in range(33)])
    for bok in (1, -1): E.plat(S + (0, bok * .3, 0), lambda i, j: kol[i, j], (0, bok, 0), 5)
    g = D.los(31); nr = 0
    for z in np.arange(12.0, 250.0, 7.0):
        P, tk = B.strop(z)
        if P is None or P[:, 1].max() < 9: continue
        P = P[::3] if len(P) > 14 else P; pol = np.concatenate([P, (P * (1, -1))[::-1]]); otw = B.od + .02 < tk < B.do; nr += 1
        E.pokrywa(pol, z, E.DREWNO if otw else E.POSADZKA); E.pokrywa(pol, z - 1.0, E.SPOD, True); sw = E.CIEPLA if nr % 5 == 0 else E.CICHA
        for bok in (1, -1): q = P * (1, bok); q = q if bok < 0 else q[::-1]; N.tasma(q, z - 1.0, q, z - .45, sw, False, 1.0); N.tasma(q, z - .45, q, z + .15, E.BETON_J, False, 1.0)
        if not otw: continue
        # taras: czoło stropu wychodzi na pokład; balustrada ze światłem, ludzie, parasole, co czwarty ma wąski basen z przelewem
        x0, y0 = P[0]; y0 -= 1.5; cz = np.array([(x0, -y0), (x0, y0)]); N.tasma(cz[::-1], z - 1.0, cz[::-1], z - .45, E.CIEPLA, False, 1.0); N.tasma(cz[::-1], z - .45, cz[::-1], z + .15, E.BIEL, False, 1.0); E.balustrada(cz[::-1] + (.3, 0), z + .15, 1.15, swiatlo=False)
        if nr % 4 == 1: E.basen(np.array([(x0 + .2, -y0 * .55), (x0 + 3.6, -y0 * .55), (x0 + 3.6, y0 * .55), (x0 + .2, y0 * .55)]), z + .15, .5, przelew=(-1, 0)); il = 10
        else: il = 22; q = np.column_stack([np.full(5, x0 + 4.6), np.linspace(-y0 * .8, y0 * .8, 5) + g.uniform(-3, 3, 5), np.full(5, z + .15)]); E.parasole(q[g.random(5) < .7], 2.1, 2.5, (0, 1, 4), nr)
        E.ludzie(np.column_stack([g.uniform(x0 + 1.2, x0 + 7.5, il), g.uniform(-y0 * .95, y0 * .95, il), np.full(il, z + .15)]), nr)
        for s in (-.6, 0, .6): E.lampion((x0 + 2.2, s * y0, z + 3.3), .55, n=4); R.rura([(x0 + 2.2, s * y0, z + .15), (x0 + 2.2, s * y0, z + 2.9)], .08, E.CIEMNE, 3, (False, False))
        E.czworokaty([[(x0 + .6, -y0, z + .19), (x0 + 1.5, -y0, z + .19), (x0 + 1.5, y0, z + .19), (x0 + .6, y0, z + .19)]], E.CIEPLA, (0, 0, 1))
        if nr % 3 == 0: E.palma_w_donicy([(x0 + 5.5, s * (y0 - 4), z + .15) for s in (1, -1)], (6, 9), nr, 1.2)
    # nadbudówka na dziobie: stary mostek, dziś loża; stoi krzywo razem z pokładem
    c = B.sek(.82, 1.0, 0.0); a, w_, h = 9.0, 15.0, 10.0; f = lambda p, q, r: c + B.d * p * a + np.array((0, 1.0, 0)) * q * w_ + B.u * r * h; V = [f(p, q, r) for r in (0, 1) for p, q in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    R.dodaj(np.array(V), [(0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7), (4, 5, 6, 7)], K(FARBA_J), None, 20)
    for (p0, q0), (p1, q1) in (((-1, -1), (-1, 1)), ((-1, 1), (1, 1)), ((1, -1), (-1, -1))): n = np.cross(f(p1, q1, 0) - f(p0, q0, 0), B.u); n /= np.linalg.norm(n); E.czworokaty([[f(p0 * .9, q0 * .9, .58) + n * .3, f(p1 * .9, q1 * .9, .58) + n * .3, f(p1 * .9, q1 * .9, .84) + n * .3, f(p0 * .9, q0 * .9, .84) + n * .3]], E.SALA, n)
    E.lampa(tuple(B.sek(.55, .5, 0.0) + (0, 0, 20)), (-.5, 0, -1), 2.2, (60, 40), (1.0, .12, .42)); E.lampa(tuple(B.sek(.40, 1.0, 0.0) + (-46, 0, 34)), (.55, 0, -1), 3.2, (110, 60), (1.0, .58, .30))      # ciepłe światło na kaskadzie tarasów


def dok(B, teren):
    """Betonowy dok: nabrzeże 9 m nad bulwarem z arkadami barów na zewnątrz, w środku schody doku i czarna woda; kadłub podparty zastrzałami."""
    g_ = D.los(77); X0, X1, Y = -215.0, 215.0, 98.0; zew = np.array([(X0, -Y), (X1, -Y), (X1, Y), (X0, Y)]); wew = np.array([(X0 + 62, -Y + 26), (X1 - 24, -Y + 26), (X1 - 24, Y - 26), (X0 + 62, Y - 26)]); h = 9.0
    zg = np.concatenate([np.linspace(zew[i], zew[(i + 1) % 4], 9, endpoint=False) for i in range(4)])
    E.profil(zg, [(0, 0, E.SZKLO), (0, h * .56, E.SPOD), (2.2, h * .56, D.ZAPLECZE), (3.0, h * .56, E.BETON_J), (3.8, h * .66, E.BETON_J), (3.8, h + 1.2, E.BETON_J), (3.0, h + 1.2, E.BETON_J), (3.0, h, None)], True, 25)
    N.tasma(E.odsun(zew, 3.0, True), h, wew, h, E.BETON, True, 1.0); N.pilastry(zg, 0, h * .56, 12.0, 1.2, 2.4, E.BETON_J, True)
    E.profil(wew, [(0, h, E.BETON_J), (0, 5.6, E.BETON), (-5, 5.6, E.BETON_J), (-5, 2.6, E.BETON), (-10, 2.6, E.BETON_J), (-10, .4, None)], True, 20)
    w2 = E.odsun(wew, -10, True); E.pokrywa(w2, 1.1, D.WODA_D); E.profil(w2, [(.1, 1.5, E.CIEPLA), (.1, 1.1, None)], True)
    # dno doku to główna atrakcja: pływająca scena pod uniesionym dziobem, łodzie gości, publiczność na stopniach doku; kadłub od spodu w czerwonej łunie
    sx, sy = 96.0, 0.0; N.obrotowa(sx, sy, [(1.1, 27.0, E.MAGENTA), (1.7, 27.0, E.BLACHA), (2.5, 26.0, E.DREWNO), (2.5, 9.0, E.SALA), (2.5, 0.0, None)], 20); a = g_.uniform(0, 6.28, 110); r = g_.uniform(9, 25, 110); E.ludzie(np.column_stack([sx + r * np.cos(a), sy + r * np.sin(a), np.full(110, 2.5)]), 21)
    for k in range(4): q = k * pi / 2 + .5; R.rura([(sx + 24 * math.cos(q), sy + 24 * math.sin(q), 2.5), (sx + 24 * math.cos(q), sy + 24 * math.sin(q), 13.0)], .3, E.BLACHA, 3, (False, False)); E.lampion((sx + 24 * math.cos(q), sy + 24 * math.sin(q), 13.6), 1.0, E.MAGENTA, 4)
    for x, y, dl, kk, zi in ((150, 34, 30, 2.6, 2), (158, -30, 24, .4, 4), (40, 44, 26, 3.3, 5), (30, -46, 34, .2, 7), (-60, 38, 22, 2.9, 8)): E.jacht(x, y, dl, kk, zi, 1.1)
    E.pomost([(sx + 27, 0), (X1 - 36, 0)], 4.0, 2.2, 14.0, E.CIEPLA)
    for bok in (1, -1):
        for yy, zz, il in ((Y - 28.5, 5.6, 70), (Y - 33.5, 2.6, 80)): D.tlum(X0 + 80, X1 - 30, bok * yy - 1.6, bok * yy + 1.6, zz + .05, il, int(yy) + bok)
    E.lampa((sx - 6, 0, 5.0), (-.25, 0, 1), 9.0, (90, 60), (1.0, .07, .16)); E.lampa((sx, 0, 30.0), (0, 0, -1), 1.6, (50, 50), (1.0, .52, .30))
    # zastrzały i sznury żarówek między nabrzeżem a burtami
    for i, t in enumerate((.12, .26, .40)):
        for bok in (1, -1):
            p = B.sek(t, .40, bok, 3.0); yb_ = bok * (Y - 31)                                                        # łoże dokowe: rozkraczona rama z betonu i siodło obejmujące kadłub
            for dx in (-26.0, 22.0): R.rura([(p[0] + dx, yb_, 2.0), p + (dx * .12, bok * 2.5, -1.0)], (5.6, 3.4), E.BETON_J, 4, (False, False))
            R.rura([B.sek(t - .03, .12, bok, 3.4), B.sek(t - .01, .34, bok, 3.4), B.sek(t + .01, .52, bok, 3.4)], 3.0, E.RDZA, 4, (True, True)); N.pudla([(p[0] - 34, p[0] + 30, min(yb_, yb_ - bok * 9), max(yb_, yb_ - bok * 9), 1.0, 7.0)], E.BETON, 'd')
            if bok > 0: R.rura([B.sek(t - .03, .12, 1, 3.4), B.sek(t - .03, .0, 0, 4.4), B.sek(t - .03, .12, -1, 3.4)], 3.0, E.RDZA, 4, (False, False))
            if True: D.kabel((p[0] + 6, bok * (Y - 14), h + 9), B.sek(t + .06, .9, bok, 3.0), .10, .15, lampki=9, ziarno=i)
    for bok in (1, -1):
        for x in (-80, 0, 80, 160): R.rura([(x, bok * (Y - 14), h), (x, bok * (Y - 14), h + 9.5)], .35, E.BLACHA, 4, (False, False)); E.lampion((x, bok * (Y - 14), h + 10), .9, n=5)
    # budynek wejścia przy rufie: trzy zużyte warstwy, portal z bulwaru w magencie
    pl = lambda rx, ry, f: E.faluj(E.elipsa(rx, ry, 36, -172, 0, 2.8), 1.6, 5, f); kw = dict(m=E.BETON_J, posadzka=E.BETON)
    E.warstwa(pl(60, 84, 0), h, 13, wysun=4.5, szklo=.58, swiatlo=E.CICHA, **kw); E.warstwa(pl(50, 70, 1), h + 13, 13, wysun=4, swiatlo=D.ZAPLECZE, **kw); E.warstwa(pl(40, 56, 2), h + 26, 12, wysun=4, swiatlo=E.CICHA, **kw)
    E.wejscie(-172, Y + 3.5, 0, 90, 30, 25, 40, akcent=E.MAGENTA, jezyk=12, m=E.BETON_J); E.dobudowki(np.array([(-226, -70), (-226, 60)]), h + 1, h + 20, 12, 8, (4, 8), (7, 14), (3.5, 7), .7, 400.0)
    D.zbiornik(-196, -30, h + 38, 5, 9); D.zbiornik(-200, 24, h + 38, 3.4, 7, E.BLACHA); E.ogrod(E.elipsa(9, 30, 12, -214, 0), h + 26, 4, 7.0, (6, 11)); E.ogrod(E.elipsa(30, 9, 12, -172, 68), h + 13, 5, 7.0, (6, 11))
    g = D.los(41); D.tlum(-206, -140, Y + 4, Y + 46, .1, 70, 3); P = np.array([(-172 + s * 6, Y + 6 + i * 5, .1) for i in range(9) for s in (-1, 1)]); E.ludzie(P, 5)
    for bok in (1, -1): D.tlum(X0 + 80, X1 - 6, bok * (Y - 22) - 5, bok * (Y - 22) + 5, h + .05, 60, 7 + bok)
    for i in range(9): E.stragan(-96 + i * 34, Y - 9, h, pi, 50 + i, 7.0)
    E.schody(-70, 0, Y + 3.2, Y + 20, 0, h, 7, E.BETON_J); E.schody(120, 190, Y + 3.2, Y + 20, 0, h, 7, E.BETON_J)
    # stary żuraw dokowy po stronie miasta
    x, y = 150.0, -(Y - 13); N.pudla([(x - 5 + i * 8.6, x - 3.6 + i * 8.6, y - 5 + j * 8.6, y - 3.6 + j * 8.6, h, h + 62) for i in (0, 1) for j in (0, 1)], E.RDZA, 'd'); N.pudlo(x - 7, x + 7, y - 7, y + 7, h + 62, h + 70, E.BLACHA)
    for zz in np.arange(h + 8, h + 60, 9): N.pudla([(x - 5, x + 5, y - 5.2, y - 4.6, zz, zz + .7), (x - 5, x + 5, y + 4.6, y + 5.2, zz, zz + .7), (x - 5.2, x - 4.6, y - 5, y + 5, zz, zz + .7), (x + 4.6, x + 5.2, y - 5, y + 5, zz, zz + .7)], E.RDZA)
    R.rura([(x + 20, y, h + 68), (x - 74, y + 20, h + 96)], (2.4, 1.0), E.RDZA, 4, (True, True)); R.rura([(x, y, h + 84), (x - 74, y + 20, h + 96)], .25, E.CIEMNE, 3, (False, False)); R.rura([(x, y, h + 70), (x, y, h + 84)], 1.0, E.RDZA, 4, (False, False)); E.lampion((x, y, h + 85), 1.4, E.CZERWONE); E.czworokaty([[(x - 7.1, y - 6, h + 64), (x - 7.1, y + 6, h + 64), (x - 7.1, y + 6, h + 68), (x - 7.1, y - 6, h + 68)]], E.SALA2, (-1, 0, 0))
    D.kaluze(X0, X1, Y + 4, Y + 40, 0, 12, 3); E.neon([(-110, Y + 3.4, h * .56 + .6), (X1 - 10, Y + 3.4, h * .56 + .6)], E.MAGENTA, .45)
    if teren in ('taras', 'brzeg', 'stok'): pr = float(OPIS['przod']); E.schody(-60, 20, pr - 2, pr + 16, -6, 0, 8, E.BETON_J); E.pomost([(-20, pr + 10), (-20, pr + 60), (20, pr + 84)], 5.0, swiatlo=E.CICHA); E.jacht(-40, pr + 48, 44, 1.57, 3); E.jacht(34, pr + 96, 30, .3, 6)
    E.lampa((-172, Y + 24, 20), (0, .4, -1), 1.0, (30, 12), (1.0, .16, .42))


def zbuduj(teren='brzeg', dlugosc=330.0, kat=40.0, **_):
    B = Kadlub(float(dlugosc), float(kat)); wyn = []
    poszycie(B); wyn.append(E.czesc('Stępka · kadłub')); wnetrze(B); wyn.append(E.czesc('Stępka · stropy i tarasy')); dok(B, teren); wyn.append(E.czesc('Stępka · dok'))
    return wyn + E.zamknij_ekrany()
