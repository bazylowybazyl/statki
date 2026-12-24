# WILLA „LIŚĆ” — powtarzalna willa na liściu palmy laguny. Jeden gest: dach jak wygięty liść, którego czubek unosi się nad basenem.
# Pod liściem dwie kondygnacje szkła na tarasie z piaskowca, basen przelewa się ku wodzie, obok pomost z jachtem. Trzy odmiany z jednego
# przepisu (kierunek i liczba liści, kształt domu) i lustro. Budżet 2–3 tys. trójkątów, bo stoi ich kilkaset.
import math
import numpy as np
import elementy as E
import hotele_wspolne as H
from elementy import N, R, K, plat

OPIS = dict(nazwa='Willa „Liść”', zespol='hotele', rola='powtarzalny', teren='brzeg', przod=21.5, promien=40.0, odmiany=3, budzet=3000)
# taras (rx, ry), dom dolny (x, y, rx, ry), dom górny (x, y, rx, ry), liście [(początek, koniec, pół szerokości, z nasady, wznios czubka, przechył)]
ODMIANY = (
    dict(taras=(25.0, 20.5), dol=(-6, -7, 13.0, 7.4), gora=(-9, -9.5, 8.4, 5.0), liscie=[((-16, -22), (13, 23), 13.5, 10.3, 8.6, 1.5)], basen=(40, 138)),
    dict(taras=(27.0, 19.0), dol=(-2, -8, 16.0, 6.6), gora=(5, -9.5, 8.6, 4.8), liscie=[((-3, -17), (-28, 13), 8.6, 10.2, 5.2, 1.3), ((-1, -17), (25, 11), 8.0, 10.5, 4.2, -1.3)], basen=(30, 120)),
    dict(taras=(24.0, 21.5), dol=(-4, -8, 12.0, 8.0), gora=(-7, -11, 7.6, 5.0), liscie=[((-19, -19), (10, 15), 11.5, 10.8, 2.0, .9, 1.0)], basen=(48, 146)),
)


def lisc(A, B, pol, z0, wznios, przechyl, zwin=0.0, nu=7, nv=12):
    """Dach-liść: nerw od nasady A do czubka B, brzegi opadają, czubek unosi się. Wierzch z porcelany, spód z drewna, kant świeci słabo."""
    A, B = np.asarray(A, float), np.asarray(B, float); L = np.linalg.norm(B - A); t = (B - A) / L; b = np.array((t[1], -t[0])); v = np.linspace(0, 1, nv); u = np.linspace(-1, 1, nu)
    hw = pol * np.sin(math.pi * v ** .62) ** .85 * (1 - .30 * v) + .18; os_ = A[None] + t[None] * (L * v)[:, None] + b[None] * (L * .07 * np.sin(math.pi * v))[:, None]; zr = z0 + 1.3 * np.sin(math.pi * v) + (wznios + 2.2) * v ** 2.5
    if zwin: k = np.clip((v - .52) / .48, 0, 1); zr = zr + zwin * 9.5 * k ** 2; os_ = os_ - t[None] * (zwin * L * .30 * k ** 2.6)[:, None]
    P = np.stack([np.concatenate([os_ + b[None] * (hw * q)[:, None], (zr - (hw / pol) ** 1.2 * 3.3 * abs(q) ** 1.5 + przechyl * q * 1.5 * (v - .35))[:, None]], 1) for q in u], 0)
    plat(P, E.MUSZLA, (0, 0, 1), 50); D = P - (0, 0, .55); plat(D, E.DREWNO, (0, 0, -1), 50)
    for e, zn in ((0, -1), (-1, 1)): plat(np.stack([P[e], D[e]], 1), E.CICHA, (*(b * zn), 0), 50)
    R.rura(np.column_stack([os_, zr + .4]), np.linspace(.95, .22, nv), E.ZLOTO, 4, (False, True)); d = (0, 0, .14); s = nu // 2                # mosiężny nerw i żyłki: widać je z góry
    for j in range(2, nv - 2, 2):
        for q in (range(s, 0, -1), range(s, nu - 1)):
            Q = [P[i, j + (abs(i - s) > 1)] for i in q] + [P[q[-1] + (1 if q[-1] >= s else -1), j + 1]]; E.czworokaty([[a + d, b + d, b + d + (*t * .55, 0), a + d + (*t * .55, 0)] for a, b in zip(Q, Q[1:])], E.ZLOTO, (0, 0, 1))
    E.plat(np.stack([D[s] + (D[s - 1] - D[s]) * .3, D[s] + (D[s + 1] - D[s]) * .3], 0) - (0, 0, .08), E.CIEPLA, (0, 0, -1), 50); return os_, zr      # ciepłe światło pod okapem


def geometria(teren='brzeg', odmiana=0, lustro=False, pomost=None, ziarno=1, ogrod=True):
    o = ODMIANY[int(odmiana) % 3]; s = -1.0 if lustro else 1.0; X = lambda x, y: (s * x, y); g = E.los(70 + int(odmiana), ziarno); rx, ry = o['taras']; woda = teren in ('brzeg', 'woda'); pomost = woda if pomost is None else pomost
    # taras z piaskowca z białą koroną
    T = E.elipsa(rx, ry, 20, 0, 0, 3.2); E.profil(T, [(0, -9 if woda else -1, E.PIASKOWIEC), (0, .15, E.BIEL), (.5, .15, E.BIEL), (.5, .75, E.BIEL), (0, .75, None)], True); E.pokrywa(T, .6, E.POSADZKA)
    # dom: dolna kondygnacja z okapem-tarasem, górna cofnięta
    x, y, a, b = o['dol']; G = E.elipsa(a, b, 14, s * x, y, 3.0); H.warstwa(G, .6, 4.5, wysun=2.3, szklo=.80, swiatlo=E.CIEPLA, lekka=True, parapet=1.0, posadzka=E.DREWNO, cof=4)
    x2, y2, a2, b2 = o['gora']; U = E.elipsa(a2, b2, 12, s * x2, y2, 3.0); E.profil(U, [(0, 5.1, E.SZKLO), (0, 8.5, E.SPOD), (1.3, 8.5, E.CICHA), (1.7, 8.6, E.BIEL), (1.7, 9.1, E.BIEL), (0, 9.1, None)], True); E.pokrywa(E.odsun(U, 1.7, True), 9.1, E.MUSZLA)
    E.ludzie([(s * (x + a * .5), y + b + 1.0, 5.1), (s * (x - a * .3), y + b + 1.2, 5.1)], odmiana + 1); E.lezaki([(s * (x + a * .1), y + b + .9, 5.1)], 1.57)
    xo, yo = s * (x + a * .15), y + b + .25; N.pudlo(xo - 5.2, xo + 5.2, yo - .2, yo + .5, .6, 4.5, E.BIEL, 'd'); E.czworokaty([[(xo - 4.8, yo + .55, .9), (xo + 4.8, yo + .55, .9), (xo + 4.8, yo + .55, 4.2), (xo - 4.8, yo + .55, 4.2)]], E.SALA, (0, 1, 0)); N.pudla([(xo + d - .14, xo + d + .14, yo + .5, yo + .8, .6, 4.5) for d in (-2.4, 0, 2.4)], E.BIEL, 'dg')      # salon otwarty na basen
    E.pokrywa(E.elipsa(rx - 1.5, ry - 1.5, 12, 0, 0, 3.2, 0, 200, 340), .64, E.TRAWA)
    if ogrod:                                                                    # własny ogród od lądu i po bokach: rząd willi nie stoi na gołym piasku
        Og = E.elipsa(rx + 9.5, ry + 7.5, 16, 0, -2, 2.6, 0, 158, 382); E.profil(Og, [(0, -1.5, E.PIASKOWIEC), (0, .5, None)], False); E.pokrywa(Og, .45, E.TRAWA); q = E.elipsa(rx + 7.5, ry + 5.5, 13, 0, -2, 2.6, 0, 166, 374)[[0, 1, 2, 3, 4, 5, 8, 9, 10, 11, 12, 13]]
        hh = g.uniform(2.4, 3.8, len(q)); N.drzewa(q[:, 0], q[:, 1], np.full(len(q), .45), hh * .8, hh, g, 'gesta', None, .5, 'krzewy', .0); q = E.elipsa(rx + 4.5, ry + 3.5, 6, 0, -2, 2.6, 0, 176, 364)[[0, 1, 5, 6]]; E.palmy(np.column_stack([q, np.full(len(q), .45)]), (9, 14), int(odmiana) + 11 + ziarno, .6)
    # liście i ich podpory
    for i, (A, B, pol, z0, wz, prz, *zw) in enumerate(o['liscie']):
        os_, zr = lisc(X(*A), X(*B), pol, z0, wz, prz * s, *zw)
        R.rura([(*os_[0], zr[0] - .3), (*(os_[0] + (os_[0] - os_[1]) * .7), zr[0] * .45), (*(os_[0] + (os_[0] - os_[1]) * .9), .0)], [.45, .6, .8], E.BIEL, 4, (False, False))      # ogonek liścia schodzi do ziemi
        for j in ((5, 6) if i == 0 else (5,)): p = os_[j]; N.pudlo(p[0] - .22, p[0] + .22, p[1] - .22, p[1] + .22, .6 if abs(p[0] - s * x) > a or abs(p[1] - y) > b else 5.1, zr[j] - .6, E.BIEL, 'dg')
    # basen na krawędzi od wody, pokład, leżaki
    a0, a1 = o['basen']; q = np.radians(np.linspace(a0, a1, 9)); zew = np.stack([s * (rx - 1.1) * np.sign(np.cos(q)) * np.abs(np.cos(q)) ** .625, (ry - 1.1) * np.abs(np.sin(q)) ** .625], 1); wew = np.stack([zew[::2, 0] * .80, zew[::2, 1] - 6.2 - 2.0 * np.sin(np.linspace(0, math.pi, 5))], 1)
    bas = H.pas(zew, wew); E.basen(bas, .62, .6, przelew=(0, 1)); c = wew.mean(0); E.pokrywa(np.array([(c[0] - 11, c[1] - 5.2), (c[0] + 11, c[1] - 5.2), (c[0] + 12, c[1] + .6), (c[0] - 12, c[1] + .6)]), .66, E.DREWNO)
    E.lezaki([(c[0] + d, c[1] - 2.2, .7) for d in (-8, -5.6, 4.5, 7)], 1.57); E.parasole([(c[0] - 6.8, c[1] - 3.4, .7), (c[0] + 5.8, c[1] - 3.4, .7)], 2.2, 2.5, (0, (1, 2, 3)[int(odmiana) % 3]), odmiana); E.ludzie([(c[0] + 1, c[1] - 2.5, .7), (c[0] - 2.5, c[1] - 3.6, .7), (c[0] + 9.5, c[1] - 1.2, .7)], odmiana)
    E.lampion((s * (x + a + 3.0), y + b + 3.5, 2.2), .8, n=5); N.pudlo(s * (x + a + 3.0) - .12, s * (x + a + 3.0) + .12, y + b + 3.38, y + b + 3.62, .6, 1.6, E.ZLOTO, 'dg')
    # ogród: palmy i krzewy na obrzeżu, furtka od strony lądu
    pa = np.array([X(-rx * .80, ry * .42), X(rx * .84, ry * .30), X(rx * .74, -ry * .62), X(-rx * .70, -ry * .66), X(-rx * .2, -ry * .88)]); E.palmy(np.column_stack([pa, np.full(len(pa), .6)]), (8, 13), int(odmiana) + 7 + int(lustro), .7)
    kr = np.array([X(rx * .5, -ry * .8), X(-rx * .86, -ry * .2), X(rx * .9, -ry * .1), X(-rx * .5, -ry * .82)]); hh = g.uniform(2.2, 3.6, 4); N.drzewa(kr[:, 0], kr[:, 1], np.full(4, .6), hh * .7, hh, g, 'gesta', None, .5, 'krzewy', .0)
    N.pudlo(s * 2 - 2.6, s * 2 + 2.6, -ry - 2.2, -ry + .8, -1, .62, E.PIASKOWIEC, 'd'); N.pudla([(s * 2 + d - .35, s * 2 + d + .35, -ry - .2, -ry + .5, .6, 3.4) for d in (-2.4, 2.4)], E.BIEL, 'd'); N.pudlo(s * 2 - 3.2, s * 2 + 3.2, -ry - .5, -ry + .8, 3.4, 3.9, E.BIEL)
    # zejście do wody: schody, pomost, jacht
    if woda:
        xs = s * rx * .62; yk = ry * .74; E.schody(xs - 2.4, xs + 2.4, yk, yk + 5.5, -1.5, .6, 4)
        if pomost: E.pomost([(xs, yk + 5.5), (xs, yk + 30)], 2.6, krok=8.0); E.jacht(xs + s * 5.6, yk + 19, (22, 26, 19)[int(odmiana) % 3], 1.57, int(odmiana) + 3 + ziarno, zagle=int(odmiana) % 3 == 2)
    else: E.schody(s * rx * .62 - 2.4, s * rx * .62 + 2.4, ry * .74, ry * .74 + 3, -.1, .6, 2)


def zbuduj(teren='brzeg', odmiana=0, lustro=False, pomost=None):
    geometria(teren, odmiana, bool(lustro), pomost); return [E.czesc(f'Liść · odmiana {int(odmiana) % 3 + 1}' + (' L' if lustro else ''))] + E.zamknij_ekrany()
