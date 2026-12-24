# APARTAMENTOWIEC „FALA” — powtarzalna wieża mieszkalna, tło dla dominant. Jeden gest: skręcony słup falujących stropów.
# Owalny strop obraca się z wysokością o ok. 100°, a okap każdej warstwy wystaje falą 2–11 m, która wędruje po obwodzie: sylwetka
# zwęża się i rozszerza zależnie od strony, z której się patrzy. Skręt pokazują z daleka dwie białe płetwy na końcach owalu; niosą koronę nad basenem na dachu.
# Ogrody w podcięciach na różnych poziomach zależnie od odmiany. Bez linii gestu.
import math
import numpy as np
import elementy as E
import hotele_wspolne as H
from elementy import N, R, K

OPIS = dict(nazwa='Apartamentowiec „Fala”', zespol='hotele', rola='powtarzalny', teren='taras', przod=170.0, promien=150.0, odmiany=4, budzet=12000)
# wysokość, promień trzonu, obrót planu, kierunek skrętu, fal na obwodzie, mnożnik skrętu, poziomy ogrodów (ułamek wysokości), przechył korony
ODMIANY = ((290.0, 43.0, .0, 1, 2, 1.0, (.5,), .5), (420.0, 47.0, 1.1, -1, 2, 1.5, (.34,), -.8), (520.0, 50.0, 2.3, 1, 3, .75, (.66,), 1.0), (640.0, 55.0, .5, -1, 2, 1.2, (.3, .7), -.4))
Z_COKOLU = 17.0


def geometria(teren='taras', odmiana=0, wysokosc=None):
    Hh, r, faza, kier, fal, mn, gdzie, przechyl = ODMIANY[int(odmiana) % 4]; Hh = float(wysokosc or Hh); g = E.los(40 + int(odmiana)); wys = Hh > 300; n = 16 if wys else 20
    ile = round((Hh - Z_COKOLU) / E.WARSTWA); h = (Hh - Z_COKOLU) / ile; ogrody = {int(round(ile * f)) for f in gdzie}; a = np.arange(n) * 2 * math.pi / n; skret = kier * (1.15 + Hh / 900) * mn
    k_ = lambda t: 1 - .12 * t + .05 * math.sin(math.pi * t) - .16 * (max(0, t - .88) / .12) ** 2      # lekkie wybrzuszenie i zamknięcie pod dachem
    plan = lambda t, s=1.0: E.elipsa(r * 1.12 * k_(t) * s, r * .64 * k_(t) * s, n, 0, 0, 2.25, faza + skret * t)       # owal stropu obraca się z wysokością: wieża jest skręcona
    fala_ = lambda i: 2.2 + 8.6 * (.5 + .5 * np.sin(fal * a + faza * 2 - kier * i * .26)) ** 1.6     # wysięg okapu 2,2–10,8 m: grzbiet fali wędruje po obwodzie
    # cokół: dwa płaty z ogrodem na dachu, portal od bulwaru, taras z basenem od wody
    P1 = E.faluj(E.elipsa(r + 30, r + 22, 16 if Hh > 600 else 28, 0, 5, 2.6, faza * .3), 3.0, 5, faza); P2 = E.faluj(E.elipsa(r + 17, r + 11, 18 if Hh > 600 else 24, 0, 2, 2.6, faza * .3), 2.0, 5, faza + 1)
    E.warstwa(P1, -1 if teren == 'taras' else -9, 10 if teren == 'taras' else 18, wysun=3.5, szklo=.62, swiatlo=E.CIEPLA, posadzka=E.DREWNO); E.warstwa(P2, 9, 8, wysun=3.0, szklo=.6, posadzka=E.TRAWA)
    b = np.radians(np.arange(0, 360, 18) + g.uniform(-6, 6, 20)); B0 = plan(0, 1.0); rr = np.maximum(np.interp(np.degrees(b) % 360, np.degrees(np.arctan2(B0[:, 1], B0[:, 0])) % 360, np.hypot(*B0.T), period=360) + 7, r * .8); rr = np.minimum(rr, r + 9); hh = g.uniform(6, 11, 20)
    N.drzewa(rr * np.cos(b), 2 + rr * np.sin(b), np.full(20, Z_COKOLU), hh * .42, hh, g, 'gesta', None, .12, 'oranzeria', .7); E.zwisy(E.odsun(P2, 3.4, True)[::2], Z_COKOLU, (4, 9), 13, .5)
    yb = r + 11; bas = E.elipsa(15, 5.2, 12, 4, yb + 9.5, 2.4); E.basen(bas, 9.1, .8, przelew=(0, 1)); E.lezaki([(x, yb + 2.5, 9.1) for x in (-14, -11, -6, 12, 15, 18)], 1.57); E.parasole([(-12.5, yb + 3.5, 9.1), (14, yb + 3.5, 9.1)], 2.4, 2.6, (0, 2), odmiana)
    E.palma_w_donicy([(-22, yb + 7, 9.1), (25, yb + 6, 9.1)], (7, 10), odmiana + 2, 1.3); H.zycie(E.elipsa(26, 6, 10, 0, yb + 5, 3), 9.2, 10, odmiana + 3, .6)
    E.wejscie(-(r + 30) * .62, (r + 22) * .80 + 5, 0, 122, 15, 13, 12, jezyk=7, n=8); H.zycie(E.elipsa(r + 44, 9, 10, 0, r + 40, 3), .1, 14, odmiana + 5, .6)
    # trzon
    for i in range(ile):
        z = Z_COKOLU + i * h; t = (i + .5) / ile; polka = i % 5 == 4; w = fala_(i)
        if i in ogrody:                                                             # ogród w podcięciu: szkło cofnięte, wysoki strop
            P = plan(t, .68); H.warstwa(P, z, h, wysun=r * .28 * k_(t) + w * .5, szklo=.80, swiatlo=E.CIEPLA, lekka=wys); continue
        P = plan(t); cof = r * .26 * k_(t) if i + 1 in ogrody else 0.0
        kr, z1 = H.warstwa(P, z, h, wysun=w * (1.12 if polka else 1.0), cof=cof, szklo=.64 if polka else .72, swiatlo=E.CIEPLA if polka else E.CICHA, lekka=wys, posadzka=E.TRAWA if i + 1 in ogrody else E.POSADZKA)
        if i + 1 < ile and i + 1 not in ogrody:                                         # ścianki tam, gdzie taras jest głęboki
            Pn = plan((i + 1.5) / ile); wn = fala_(i); f = lambda x, y: float(wn[int(np.argmin(np.hypot(P[:, 0] - x, P[:, 1] - y)))]) - 1.6; pr = 3.6 if wys else 1.6
            H.scianki(Pn, z1, h * .72, lambda x, y: min(f(x, y), 5.5) if f(x, y) > pr else 0, (38.0 if Hh > 600 else 13.5) if wys else 9.0, True)
        if i + 1 in ogrody:                                                         # ogród: drzewa na pierścieniu, zwisy przez krawędź
            Q = np.concatenate([plan(t, .88), (plan(t, .86) + np.roll(plan(t, .86), -1, 0)) / 2]); hh = g.uniform(6, 10.5, len(Q)); N.drzewa(Q[:, 0], Q[:, 1], np.full(len(Q), z1), hh * .42, hh, g, 'gesta', None, .15, 'oranzeria', .8)
            E.zwisy(np.concatenate([kr, kr[:1]])[::2], z1, (5, 12), 12, .6); H.zycie(H.pas(plan(t, .97), plan(t, .78)), z1 + .1, 14, i, .5)
        elif i % 3 == 1 and not wys:
            j = int(np.argmax(w)); c = P[j] + (kr[j] - P[j]) * .55; H.wanna(*c, z1, 1.9, 6); E.ludzie([(*(P[j] + (kr[j] - P[j]) * .25), z1), (*(P[(j + 1) % n] + (kr[(j + 1) % n] - P[(j + 1) % n]) * .5), z1)], i)
    # dwie płetwy na końcach długiej osi owalu: jasna wstęga przez całą wysokość pokazuje skręt z daleka i niesie koronę
    zd = Z_COKOLU + ile * h; ts = np.linspace(0, 1.0, ile // 2 + 2); zz = Z_COKOLU - 7 + (zd + 13 - Z_COKOLU + 7) * ts; tt = np.clip((zz - Z_COKOLU) / (zd - Z_COKOLU), 0, 1); kat = faza + skret * tt; R0 = np.array([r * 1.12 * k_(t) for t in tt]) - 1.0; R1 = R0 + 17.0 - 9.0 * np.clip((zz - zd) / 13, 0, 1) - 6 * np.clip((Z_COKOLU + 20 - zz) / 27, 0, 1)
    for sgn in (1, -1):
        c, s_ = sgn * np.cos(kat), sgn * np.sin(kat); e = np.stack([-s_, c, 0 * c], 1) * .3; A, B_ = np.stack([R0 * c, R0 * s_, zz], 1), np.stack([R1 * c, R1 * s_, zz], 1); m = len(zz) // 2
        E.plat(np.stack([A + e, B_ + e], 0), E.BIEL, tuple(e[m]), 30); E.plat(np.stack([A - e, B_ - e], 0), E.BIEL, tuple(-e[m]), 30); E.plat(np.stack([B_ + e, B_ - e], 0), E.CICHA, (c[m], s_[m], 0), 30)
    # korona: lekki pierścień daszku nad basenem, od spodu turkusowa poświata widoczna z boku
    Po, Pi = plan(1.0, 1.16), plan(1.0, .60); ax = np.array((math.cos(faza + skret + .9), math.sin(faza + skret + .9))); zk = lambda P: zd + 10.5 + przechyl * 5.5 * (P @ ax) / r; O, I = np.column_stack([Po, zk(Po)]), np.column_stack([Pi, zk(Pi) + 1.2]); d = (0, 0, .7)
    E.plat(np.stack([O, I], 1), E.MUSZLA, (0, 0, 1), 30, zu=True); E.plat(np.stack([O - d, I - d], 1), E.BASEN, (0, 0, -1), 30, zu=True); E.plat(np.stack([O, O - d], 1), E.BIEL, ('od', (0, 0, zd)), 30, zu=True); E.plat(np.stack([I, I - d], 1), E.CICHA, ('do', (0, 0, zd)), 30, zu=True)
    # dach: pokład, basen na krawędzi od wody, pawilon pod falą dachu, palmy; wszystko w kole wpisanym w owal
    z = Z_COKOLU + ile * h; D = plan(1.0, .96); E.pokrywa(E.odsun(D, 1.0, True), z + .05, E.DREWNO); rk = r * .60 * k_(1.0)
    bas = np.array([(rk * .92 * math.cos(q), rk * .92 * math.sin(q)) for q in np.radians(np.linspace(28, 152, 8))] + [(rk * .62 * math.cos(q), rk * .46 * math.sin(q)) for q in np.radians(np.linspace(150, 30, 6))]); E.basen(bas, z + .05, .9, przelew=(0, 1))
    N.obrotowa(0, -rk * .30, [(z, rk * .36, E.SZKLO), (z + 4.2, rk * .36, E.SPOD), (z + 4.2, rk * .52, E.CICHA), (z + 4.5, rk * .58, E.BIEL), (z + 5.6, rk * .52, E.BIEL), (z + 6.6, rk * .2, E.BIEL), (z + 6.9, 0.0, None)], 10)
    b = np.radians((200, 340, 180, 0)); E.palma_w_donicy(np.column_stack([rk * .86 * np.cos(b), rk * .86 * np.sin(b), np.full(4, z + .05)]), (6, 9), odmiana, 1.2); Dk = plan(1.0, .80); j = np.argsort(-np.hypot(*Dk.T))[:4]; E.palma_w_donicy(np.column_stack([Dk[j], np.full(4, z + .05)]), (6, 9), odmiana + 1, 1.2)
    E.lezaki([(x, rk * .30, z + .1) for x in np.linspace(-rk * .45, rk * .45, 5)], 1.57); E.parasole([(x, rk * .18, z + .1) for x in (-rk * .34, 0, rk * .34)], 2.3, 2.6, (0, 3), odmiana); H.zycie(E.elipsa(rk * .8, rk * .3, 10, 0, rk * .1, 2), z + .1, 14, odmiana + 9, .5)


def zbuduj(teren='taras', odmiana=0, wysokosc=None):
    geometria(teren, odmiana, wysokosc); return [E.czesc(f'Fala · odmiana {int(odmiana) % 4 + 1}')] + E.zamknij_ekrany()
