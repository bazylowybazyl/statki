# TERMINAL PROMÓW I JACHTÓW „MANTA” — stąd zaczynają się misje przewozu pasażerów.
# (Plik nie nazywa się manta.py, bo Blender ma wbudowany moduł `manta`.)
# Jeden gest: płat dachu o rozpiętości 1,4 km z wysoko uniesionymi końcami i pionowy statecznik (wieża portu), obwiedzione jedną turkusową linią.
# Spód płata to sufit sali odlotów: żebra, skrzela światła zbiegające się nad bramami, słupy rozgałęzione w konary. Pod płatem pięć bram na statki gry:
# środkowe trzy na jacht (437 × 175 × 112 m), skrajne pod uniesionymi końcami na liniowiec (634 × 107 × 201 m). Między pirsami 218 m.
# Każda brama ma numer na wierzchu płata i na tablicy pod jego krawędzią, prowadnice dokujące, boje podejścia i ruchome rękawy do burt.
# Od lądu: cokół z arkadą przesiadki i placem pod statecznikiem (tył), wstęga odlotów na całą szerokość (przód), poczekalnia-ogród pod szkłem.
# Bulwar przechodzi pod dachem między cokołem a wodą (y od −65 do −20), więc przód = −20.
import math
import numpy as np
import elementy as E
from elementy import N, R, K, plat, czworokaty
import nab

OPIS = dict(nazwa='Terminal „Manta”', zespol='nabrzeze', rola='dominanta', teren='taras', przod=-20.0, promien=780.0, budzet=60000)
pi = math.pi
BRAMA = 240.0                                        # rozstaw osi pirsów
Z0 = 176.0                                           # grzbiet płata w osi


class Plat:
    """Płat dachu w parametrach u (rozpiętość) i v (cięciwa), oba −1…1."""
    def __init__(self, rozp): self.A = rozp / 2

    def __call__(self, u, v):
        au = np.abs(u); yc = -15 - 60 * au ** 2; pol = 265 * (1 - .62 * au ** 1.7)
        z = Z0 + 205 * au ** 2.7 - 10 * np.sin(pi * np.minimum(au / .6, 1)) + 20 * (1 - v * v) * (1 - .6 * au) + 8 * v + 16 * np.exp(-(au / .17) ** 2) * (1 - v) * .5      # grzbiet przy stateczniku
        return self.A * u, yc + pol * v, z, 5 + 17 * (1 - v * v) ** .8 * (1 - .5 * au)

    def uv(self, x, y):
        u = np.clip(np.asarray(x, float) / self.A, -1, 1); au = np.abs(u); return u, np.clip((np.asarray(y, float) + 15 + 60 * au ** 2) / (265 * (1 - .62 * au ** 1.7)), -1, 1)

    def wierzch(self, x, y): return self(*self.uv(x, y))[2]
    def spod(self, x, y): q = self(*self.uv(x, y)); return q[2] - q[3]


def pasmo(D, u, v, szer, m, spod=False, odsun=.5, wys=0.0):
    """Pas na płacie wzdłuż krzywej (u, v) w jego parametrach: na wierzchu albo na spodzie; `wys` > 0 dokłada pod nim żebro tej wysokości."""
    u, v = np.asarray(u, float), np.asarray(v, float); du = szer / 2 / D.A; A, B = D(u - du, v), D(u + du, v); f = lambda q: np.stack([q[0], q[1], q[2] - q[3] - odsun if spod else q[2] + odsun], 1); a, b = f(A), f(B)
    plat(np.stack([a, b], 1), m, (0, 0, -1 if spod else 1), 40)
    if np.any(wys):
        c = (a + b) / 2; h = np.broadcast_to(np.asarray(wys, float), (len(c),))[:, None] * (0, 0, 1)
        for ku in (1, -1): plat(np.stack([c + (ku * .5, 0, .4), c + (ku * .5, 0, 0) - h], 1), E.BIEL, (ku, 0, 0), 40)
        plat(np.stack([c - (.5, 0, 0) - h, c + (.5, 0, 0) - h], 1), m, (0, 0, -1), 40)


def dach(D, bramy):
    nu, nv = 85, 15; U, V = np.meshgrid(np.linspace(-1, 1, nu), np.linspace(-1, 1, nv), indexing='ij'); x, y, z, g = D(U, V); T = np.stack([x, y, z], 2); S = np.stack([x, y, z - g], 2)
    # wierzch: porcelana w arkuszach i białe żebra co 115 m; świetliki to szczeliny skrzelowe, po sześć na skrzydło, wygięte ku końcom
    plat(T, lambda i, j: K(E.BIEL if i % 7 == 0 or j in (0, 13) else E.MUSZLA, 1 - .05 * ((i // 7 + j // 5) % 2)), (0, 0, 1), 50)
    for i in range(7, nu - 1, 7): p = T[i]; plat(np.stack([p - (2.2, 0, .3), p + (0, 0, 2.6), p + (2.2, 0, -.3)], 0), E.BIEL, (0, 0, 1), 20)
    vs = np.linspace(-.72, .30, 13)
    for sg in (1, -1):
        for k in range(6): u0 = .115 + .098 * k; uu = sg * (u0 + .075 * (vs + .72) ** 1.6); m = np.linspace(.75, 1, 13) * (1 - .08 * k); pasmo(D, uu, vs * (1 - .05 * k), 11.0 * (1 - .07 * k), E.SALA2, False, .45); pasmo(D, uu - sg * 7.5 / D.A, vs * (1 - .05 * k), 1.6, E.BIEL, False, 1.1)
    # spód: sufit sali odlotów. Perłowe pola, głębokie białe żebra z linią światła, nad każdą bramą pięć skrzeli światła zbiegających się ku wodzie
    xb = (np.arange(bramy) - (bramy - 1) / 2) * BRAMA
    plat(S, lambda i, j: K(E.BIEL if j in (0, 13) else E.MACICA, 1 - .07 * ((i // 7 + j // 4) % 2)), (0, 0, -1), 50)
    vz = np.linspace(-.94, .94, 15)
    for i in range(0, nu, 7): uu = np.full(15, U[i, 0]); pasmo(D, uu, vz, 2.4, E.CIEPLA, True, .3, 7.0 * (1 - vz ** 2) ** .7 + 1.2)
    vg = np.linspace(-.80, .90, 12)
    for xg in xb:
        for k in (-2, -1, 0, 1, 2): pasmo(D, (xg + k * 46.0 * (1 - .52 * (vg + .8) / 1.7)) / D.A, vg, 3.4, E.CIEPLA if k else E.TURKUS, True, .35, 2.4)
    # krawędzie: z przodu i na końcach turkusowa linia gestu (5 m), z tyłu cicha
    kr = lambda a, b, m, ku: plat(np.stack([a, b], 1), m, ku, 60)
    kr(T[:, -1], S[:, -1], E.TURKUS, (0, 1, .2)); kr(T[:, 0], S[:, 0], E.CICHA, (0, -1, 0)); kr(T[0], S[0], E.TURKUS, (-1, 0, 0)); kr(T[-1], S[-1], E.TURKUS, (1, 0, 0))
    plat(np.stack([S[:, -1], S[:, -1] + (0, -1.6, -.9), S[:, -1] + (0, -3.4, 0)], 1), E.ZLOTO, (0, 1, -1), 30)                       # mosiężna listwa pod linią
    # numery bram: na wierzchu płata (ciemne pole, cyfra 70 m, czytana z kanału) i na tablicy pod krawędzią nad osią bramy (podejście od wody)
    for k, xg in enumerate(xb):
        u, _ = D.uv(xg, 0); yg = float(D(u, np.array(.62))[1]); nr = str(bramy - k)                                                     # od wody czyta się 1…5 od lewej
        with N.zmien(lambda P, xg=xg, yg=yg: np.column_stack([P[:, 0] + xg, P[:, 1] + yg, P[:, 2] + D.wierzch(P[:, 0] + xg, P[:, 1] + yg)])):
            rr = np.linspace(0, 1, 6)[:, None, None]; q = E.elipsa(40, 52, 24, 0, 0, 4.0); q = np.concatenate([q, q[:1]]); plat(np.concatenate([q[None] * rr, np.full((6, 25, 1), .5)], 2), E.CIEMNE, (0, 0, 1), 60); N.tasma(E.odsun(q[:-1], 1.6, True), .3, q[:-1], .9, E.ZLOTO, True); E.w.napis(nr, 0, 0, 1.3, 70, E.TURKUS, deck=True, gr=1.5)
        ye = float(D(u, np.array(1.0))[1]) - 7; zs = float(D.spod(xg, ye)); N.pudla([(xg - 21, xg + 21, ye - 2.4, ye, zs - 40, zs - 6)], E.CIEMNE, ''); N.pudla([(xg - 22.5, xg + 22.5, ye - 2.6, ye + .3, zs - 41.5, zs - 40), (xg - 22.5, xg + 22.5, ye - 2.6, ye + .3, zs - 6, zs - 4.5)], E.ZLOTO, '')
        N.pudla([(xg + q - .6, xg + q + .6, ye - 1.8, ye - .6, zs - 6, zs + 1) for q in (-16, 16)], E.BIEL, 'dg'); E.w.napis(nr, xg, ye + .1, zs - 23, 27, E.TURKUS, gr=1.5)


def slupy(D, bramy):
    """Słupy na osiach pirsów: pień rozgałęzia się w cztery konary, które podchodzą pod płat (drzewo, nie walec). Przedni stoi na pirsie,
    tylny na skraju bulwaru przed cokołem; w rozwidleniu pierścień światła."""
    for x in (np.arange(bramy + 1) - bramy / 2) * BRAMA:
        u, _ = D.uv(x, 0); yf = float(D(u, np.array(.52))[1])
        for y0, y1 in ((yf, yf - 34), (-58.0, -96.0)):
            hs = float(D.spod(x * .985, y1)); zr = hs * .54; w = np.array((x * .99, y0 + (y1 - y0) * .5, zr)); p = R.krzywa([(x, y0, -6), (x * .997, y0 + (y1 - y0) * .2, zr * .5), w], 6); R.rura(p, R.wart((0, .5, 1), (12.5, 8.5, 8.0), np.linspace(0, 1, 7)), E.BIEL, 10, (False, False))
            R.toczenie(w, (0, 0, 1), [(-2.2, 8.4, E.BIEL), (-1.0, 9.6, E.CIEPLA), (1.0, 9.6, E.BIEL), (2.2, 8.2, None)], E.BIEL, 10)
            for dx, dy in ((-50, -34), (50, -34), (-50, 40), (50, 40)):
                q = np.array((x * .985 + dx, y1 + dy)); zq = float(D.spod(*q)) + 1.0; k = np.array((*q, zq)); sr = w + (k - w) * (.5, .5, .62); R.rura(R.krzywa([w, sr, k], 5), [6.4, 5.4, 4.5, 3.8, 3.3, 3.6], E.BIEL, 6, (False, False))


def statecznik(H):
    """Wieża portu: z przodu piętra z okapami, z tyłu gładka porcelana z żebrami, górna trzecia część bez okien. Na krawędziach szczelina światła."""
    os = lambda t: (96 * t ** 1.7, -262 - 60 * t ** 1.3); a = lambda t: 70 * (1 - t) ** .75 + 5; b = lambda t: 23 * (1 - t) ** .6 + 3
    def luk(t, a0, a1, n, k=1.0): x, y = os(t); return nab.luk(a(t) * k, b(t) * k, a0, a1, n, x, y, 2.3)
    z0, t1 = 42.0, .655; z1 = z0 + round((H * t1 - z0) / E.WARSTWA) * E.WARSTWA; t1 = z1 / H
    E.warstwy(lambda t, i: luk((z0 + (z1 - z0) * t) / H, 4, 176, 11, .93), z0, z1, zamk=False, wysun=3.6)
    nv = 30; v = np.linspace(0, 1, nv); S = np.stack([np.column_stack([luk(q, 180, 360, 12), np.full(13, H * q)]) for q in v], 1)                 # tył: cała wysokość
    n = E.normalne_siatki(S); n = -n if ((S - (0, 300, 300)) * n).sum() < 0 else n; plat(S, lambda i, j: K(E.TURKUS if i in (0, 11) else E.MUSZLA), (0, -1, 0), 40); E.zebra_platka(S, n, 5, (5.0, 3.4), E.BIEL, .08, .66, 1)
    vg = np.linspace(t1, 1, 13); G = np.stack([np.column_stack([luk(q, 0, 180, 12), np.full(13, H * q)]) for q in vg], 1)                         # przód górą: sala kontroli i gładki czubek
    plat(G, lambda i, j: K(E.TURKUS if i in (0, 11) else E.SALA if j == 0 else E.MACICA), (0, 1, 0), 40)
    x, y = os(1.0); R.wachlarz(np.column_stack([nab.luk(a(1), b(1), 0, 359.9, 12, x, y, 2.3)[:12], np.full(12, H)]), K(E.BIEL))


def cokol(bramy):
    """Dwie kondygnacje na całą długość: hala odpraw z portalami na osiach bram, wyżej wstęga odlotów, z tyłu arkada przesiadki."""
    cy = -165.0; P1 = E.elipsa(575, 100, 72, 0, cy, 5.0); e2 = lambda a0, a1, n: nab.luk(567, 92, a0, a1, n, 0, cy, 5.0); P2 = E.elipsa(567, 92, 72, 0, cy, 5.0)
    E.warstwa(P1, 0, 22, szklo=.70, wysun=6.0, swiatlo=E.CIEPLA)
    F = e2(53, 127, 30); B = e2(127, 413, 58); E.pas_ekranu('Manta, wstęga odlotów', F, 25.5, 38.5, plansza='odloty', moc=.75)
    N.tasma(B, 22, B, 41, E.MUSZLA); N.tasma(F, 22, F, 24.1, E.MUSZLA); N.tasma(F, 39.9, F, 41, E.MUSZLA)
    N.pilastry(B, 22, 41, 22.0, 3.0, 2.0, E.BIEL); W = N._wzdluz(B, 22.0, False); Q = []
    for x, y, ux, uy in W: c = np.array((x + ux * 11 + uy * .25, y + uy * 11 - ux * .25)); d = np.array((ux, uy)) * 3.2; Q.append([(*(c - d), 25), (*(c + d), 25), (*(c + d), 38), (*(c - d), 38)])
    czworokaty(Q, E.SZKLO, np.array([(uy, -ux, 0) for _, _, ux, uy in W]))
    E.profil(P2, [(0, 41, E.SPOD), (2.4, 41, E.CIEPLA), (3.5, 41, E.BIEL), (4.6, 42.2, E.BIEL), (4.6, 44.2, E.BIEL), (4.1, 46.2, E.BIEL), (3.5, 46.2, E.BIEL), (3.5, 45, None)], True); E.pokrywa(E.odsun(P2, 3.5, True), 45, E.POSADZKA)
    yf = lambda x: cy + 100 * (1 - min(abs(x) / 575, .999) ** 5) ** .2
    for x in (np.arange(bramy) - (bramy - 1) / 2) * BRAMA: E.wejscie(x, yf(x) + 8.0, 0, 90, 34, 21.5, 34, akcent=E.CIEPLA, jezyk=13)
    for x in (-470, -330, -190, 190, 330, 470): E.wejscie(x, 2 * cy - yf(x) - 8.0, 0, -90, 46, 21.5, 38, jezyk=0)                                 # przesiadka: arkada od strony miasta
    g = E.los(41)
    for s in (1, -1):                                                        # markizy kawiarni między portalami
        for x in (60, 180, 300, 420): x = s * x; y = yf(x) + 7; E.markiza([(x - 16, y, 10), (x + 16, y, 7.5), (x + 16, y + 13, 10), (x - 16, y + 13, 7.5)], E.TKANINA[(0, 2, 0, 3)[int(abs(x)) // 120 % 4]], maszty=False)
    nab.tlum(nab.prostokat(-560, 560, -64, -22), 360, .1, 5); nab.tlum(nab.prostokat(-520, 520, -300, -268), 160, .1, 6)
    plac()


def plac():
    """Plac przesiadkowy u stóp statecznika, od strony miasta: posadzka w pierścieniach, fontanna, portal wieży pod muszlą, dwie kaskady
    ogrodów, którymi wchodzi się na dach cokołu do poczekalni-ogrodu, markizy przystanków, palmy i ludzie."""
    c = (40.0, -345.0); P = nab.luk(210, 92, 180, 360, 40, c[0], -268.0); E.pokrywa(np.concatenate([P, [(250, -268), (-170, -268)]]), .06, E.POSADZKA)
    for r_, m in ((.86, E.BIEL), (.60, E.BIEL), (.34, E.ZLOTO)): q = nab.luk(210 * r_, 92 * r_, 184, 356, 36, c[0], -268.0); N.tasma(q, .1, E.odsun(q, 1.6, False), .1, m)
    E.basen(E.elipsa(26, 17, 24, *c, 2.2), .1, 1.4); N.obrotowa(*c, [(.1, 5.0, E.BIEL), (1.6, 4.2, E.PRZELEW), (5.2, 1.2, E.PRZELEW), (9.5, .5, E.BIEL), (9.6, 0, None)], 10); E.lampion((*c, 10.4), 1.3, E.TURKUS, 6)
    E.wejscie(40, -292, 0, -90, 46, 34, 30, akcent=E.TURKUS, jezyk=20)
    for s, x0 in ((-1, -40.0), (1, 122.0)):                                  # kaskady: trzy tarasy ogrodu co 15 m i schody w ich osi
        for i, zt in enumerate((45.0, 30.0, 15.0, 0.0)):
            a, b = sorted((x0 + s * 6, x0 + s * (150 - i * 16))); y1 = -264.0 - i * 19; q = nab.prostokat(a, b, y1 - 19, y1); xs_ = x0 + s * 26
            if zt: E.profil(q, [(0, 0, E.PIASKOWIEC), (0, zt - 1.6, E.CICHA), (0, zt - 1.0, E.BIEL), (.8, zt - .6, E.BIEL), (.8, zt + 1.1, E.BIEL), (.2, zt + 1.1, E.BIEL), (.2, zt, None)], True); E.pokrywa(q, zt, E.POSADZKA); E.ogrod(nab.prostokat(*sorted((xs_ + s * 12, x0 + s * (146 - i * 16))), y1 - 17, y1 - 2), zt - .2, 30 + i + s, 8.5, (6, 12))
            if i: N.pudla([(xs_ - 8, xs_ + 8, y1 - 19 + j * 3.8, y1 - 19 + (j + 1) * 3.8, zt, zt + (j + 1) * 3.0) for j in range(5)], E.PIASKOWIEC, 'd')
    for i, x in enumerate((-120, -60, 150, 215)): E.markiza([(x - 12, -372, 8.5), (x + 12, -372, 6.5), (x + 12, -350, 8.5), (x - 12, -350, 6.5)], E.TKANINA[(0, 2, 0, 3)[i]], .08, 3, True, .3); nab.lawki([(x, -361, .1)], 0.0, E.TKANINA[2], 9.0)
    q = np.radians(np.arange(190, 351, 10.0)); E.palma_w_donicy(np.column_stack([c[0] + 192 * np.cos(q), -268 + 84 * np.sin(q), 0 * q]), (9, 13), 37, 1.8); nab.tlum(np.concatenate([nab.luk(200, 86, 182, 358, 30, c[0], -268.0), [(c[0], -270)]]), 250, .12, 38, 2.0)
    E.lampa((40, -350, 60), (0, .25, -1), 1.3, (220, 90), (1.0, .68, .42))


def poczekalnia():
    """Ogród pod szkłem na dachu cokołu: prawdziwa szyba, białe żebra co 36 m, w środku woda, palmy, bary i ludzie."""
    cy, ry, z, hh, L = -162.0, 54.0, 45.0, 50.0, 468.0; a = np.linspace(0, pi, 13); ys, zs = cy + ry * np.cos(a), z + hh * np.sin(a) ** .85; xs = np.linspace(-L, L, 27)
    P = np.stack([np.stack([np.full(13, x), ys, zs], 1) for x in xs], 0); R.siec(P, K(E.w.galeria), kat=1.0, odwroc=True)
    for x in xs: q = np.stack([np.full(13, x), cy + (ry + 1.5) * np.cos(a), z + (hh + 1.5) * np.sin(a) ** .85], 1); plat(np.stack([q - (1.3, 0, 0), q + (0, 0, .0) + np.stack([0 * a, np.cos(a), np.sin(a)], 1) * 1.4, q + (1.3, 0, 0)], 0), E.BIEL, (0, 0, 1), 20)
    R.rura([(-L, cy, z + hh + 1.6), (L, cy, z + hh + 1.6)], 1.5, E.ZLOTO, 5, (False, False))
    for s in (1, -1):                                                        # szczyty: szklany wachlarz w białym łuku
        q = np.stack([np.full(13, s * L), ys, zs], 1); N.denko(q, E.w.galeria, (s, 0, 0))
    N.pudla([(-L, L, cy - ry - 1.5, cy - ry + 1.5, z, z + 1.6), (-L, L, cy + ry - 1.5, cy + ry + 1.5, z, z + 1.6)], E.BIEL, 'd')
    # wnętrze
    E.pokrywa(nab.prostokat(-L, L, cy - ry + 1.5, cy + ry - 1.5), z + .15, E.DREWNO); E.basen(nab.prostokat(-L + 40, L - 40, cy - 5, cy + 5), z + .15, 1.0)
    g = E.los(43)
    for y0, y1 in ((cy - ry + 6, cy - ry + 22), (cy + ry - 22, cy + ry - 6)):
        for x0 in np.arange(-L + 14, L - 60, 78.0): E.ogrod(nab.prostokat(x0, x0 + 50, y0, y1), z + .1, int(x0 + y0), 9.0, (7, 14), podszyt=.8)
        N.kioski(-L + 70, L - 10, (y0 + y1) / 2 - 3, (y0 + y1) / 2 + 3, z + .2, g, 0)
    for x0 in np.arange(-L + 70, L - 20, 78.0):
        for y in (cy - ry + 14, cy + ry - 14): N.pudla([(x0 - 5, x0 + 5, y - 4, y + 4, z + .2, z + 4.2)], E.SALA, 'd'); N.pudla([(x0 - 6.5, x0 + 6.5, y - 5.5, y + 5.5, z + 4.2, z + 5.0)], E.BIEL, 'd')
    q = np.array([(x, y, z + .2) for x in np.arange(-L + 30, L - 20, 26.0) for y in (cy - 14, cy + 14)]); nab.lawki(q, 0.0, E.TKANINA[2]); nab.tlum(nab.prostokat(-L + 6, L - 6, cy - 30, cy + 30), 330, z + .25, 44, .5)
    for x in (-230, 230): E.lampa((x, cy, z + hh - 6), (0, 0, -1), 2.2, (400, 46), (1.0, .66, .38))


def pirsy(D, bramy, statki):
    """Pirsy z rękawami, światła końców, małe przystanie i statki w bramach."""
    xs = (np.arange(bramy + 1) - bramy / 2) * BRAMA; g = E.los(47)
    for i, x in enumerate(xs):
        nab.pirs(x, -20, 330, 22.0, linia=E.TURKUS if i in (0, bramy) else E.CICHA); nab.rekaw(x, -64, 286, 21.0); nab.latarnia(x, 322, 0, 18)
        N.obrotowa(x, 300, [(0, 9, E.CICHA), (.5, 9, E.SZKLO), (7, 9, E.BIEL), (8.2, 11.5, E.BIEL), (9, 10.5, E.POSADZKA), (9, 0, None)], 12)                    # pawilon końca pirsu
        E.palma_w_donicy([(x + s * 7.5, y, 0) for y in (20, 70, 170, 230) for s in (1, -1)], (7, 10), i)
        nab.tlum(nab.prostokat(x - 9, x + 9, -16, 318), 46, .1, 50 + i, .4)
    E.schody(-70, 70, -20, -2, E.Z_WODY - 2, 0, 6)
    for i, xg in enumerate((np.arange(bramy) - (bramy - 1) / 2) * BRAMA):                # statki: skrajne bramy liniowce, środkowa mała przystań
        skraj = i in (0, bramy - 1); srodek = i == bramy // 2; lewy, prawy = xg - BRAMA / 2 + 11, xg + BRAMA / 2 - 11
        E.lampa((xg, 120, float(D.spod(xg, 120)) - 5), (0, 0, -1), 1.6, (150, 150), (1.0, .70, .44))
        if srodek:
            for s, x0 in ((1, lewy), (-1, prawy)):
                for k, y in enumerate((40, 120, 200, 280)):
                    E.pomost([(x0, y), (x0 + s * 52, y)], 4.0, -1.2, 13); nab.jacht(x0 + s * 30, y + 16, float((44, 58, 36, 50)[(k + (s > 0)) % 4]), 0 if s > 0 else pi, 100 + k + 9 * (s > 0), zagle=(k + (s > 0)) % 3 == 0)
            if statki:
                for x0, y, k in ((xg - 24, 70, -90), (xg + 26, 190, 90), (xg - 20, 300, -90)): nab.statek('kurier', x0, y, k, 14)
            continue
        nazwa, pol, y0 = ('liniowiec', 53.5, 322.0) if skraj else ('jacht', 87.6, 228.0)
        if statki: nab.statek(nazwa, xg, y0 + (90 if i == bramy - 2 else 0), -90, 9.0)
        for y in ((60, 150, 250) if skraj else (70, 170)):                   # ruchome rękawy: rotunda przy pirsie, dwa człony teleskopu, kołnierz przy burcie
            for s, x0 in ((1, lewy), (-1, prawy)):
                if i == bramy - 2 and y > 100: continue
                xa, xb_ = x0 - s * 7.5, xg - s * pol; xm = xa + (xb_ - xa) * .55; N.obrotowa(xa, y, [(19.5, 4.6, E.CICHA), (20.2, 4.6, E.SZKLO_C), (22.0, 4.6, E.SALA2), (24.6, 4.6, E.BIEL), (25.4, 6.0, E.BIEL), (26.0, 5.2, E.BIEL), (26.4, 0, None)], 10); R.rura([(xa, y, 0), (xa, y, 19.5)], 1.1, E.BIEL, 6, (False, False))
                N.pudla([(min(xa, xm), max(xa, xm), y - 2.4, y + 2.4, 21.2, 25.4)], E.SZKLO_C, 'dg'); N.pudla([(min(xa, xm), max(xa, xm), y - 2.8, y + 2.8, 25.4, 26.0), (min(xa, xm), max(xa, xm), y - 2.6, y + 2.6, 20.6, 21.2)], E.BIEL)
                N.pudla([(min(xm, xb_ + s * 3), max(xm, xb_ + s * 3), y - 1.9, y + 1.9, 21.5, 25.0)], E.SALA2, 'dg'); N.pudla([(min(xm, xb_ + s * 3), max(xm, xb_ + s * 3), y - 2.2, y + 2.2, 25.0, 25.5), (min(xm, xb_ + s * 3), max(xm, xb_ + s * 3), y - 2.1, y + 2.1, 21.0, 21.5)], E.BIEL)
                N.pudla([(min(xb_, xb_ + s * 3), max(xb_, xb_ + s * 3), y - 3.0, y + 3.0, 20.4, 26.2)], E.CIEMNE, 'dg'); R.rura([(xm, y, E.Z_WODY - 5), (xm, y, 20.6)], .7, E.BIEL, 5, (False, False)); E.lampion((xm, y, 27.0), .9, E.TURKUS, 4)
        y1 = 310.0 if skraj else 290.0                                       # prowadnice dokujące: belka z linią świateł po obu stronach bramy i boje podejścia
        for s, x0 in ((1, lewy), (-1, prawy)):
            xp = x0 + s * 4.0; N.pudla([(xp - 1.0, xp + 1.0, 24, y1, 9.0, 11.2)], E.BIEL, ''); czworokaty([[(xp + s * 1.05, 24, 9.5), (xp + s * 1.05, y1, 9.5), (xp + s * 1.05, y1, 10.7), (xp + s * 1.05, 24, 10.7)]], E.TURKUS, (s, 0, 0))
            N.pudla([(min(x0, xp), max(x0, xp) , yy - .8, yy + .8, 8.2, 9.6) for yy in np.arange(40, y1, 50.0)], E.BIEL, ''); R.rura([(xp, y1, E.Z_WODY - 5), (xp, y1, 15)], 1.5, E.BIEL, 6, (False, False)); E.lampion((xp, y1, 17), 2.0, E.TURKUS, 6)
            for yy in np.arange(400.0, 660.0, 85.0): R.rura([(xp, yy, E.Z_WODY - 3), (xp, yy, E.Z_WODY + 3.5)], .9, E.BIEL, 4, (False, False)); E.lampion((xp, yy, E.Z_WODY + 5.2), 1.7, E.TURKUS, 4)


def zbuduj(teren='taras', rozpietosc=1400.0, wysokosc=625.0, bramy=5, statki=True):
    D = Plat(float(rozpietosc)); bramy = int(bramy); wyn = []; nab.plansze()
    nab.otoczenie([(x, -150, 150) for x in range(-600, 601, 150)] + [(x, 150, 200) for x in range(-600, 601, 200)] + [(x, 470, 150) for x in (-480, -240, 240, 480)] + [(-480, 620, 80), (480, 620, 80)])
    dach(D, bramy); slupy(D, bramy); wyn.append(E.czesc('Manta · płat dachu'))
    statecznik(float(wysokosc)); wyn.append(E.czesc('Manta · statecznik'))
    cokol(bramy); poczekalnia(); wyn.append(E.czesc('Manta · cokół i poczekalnia'))
    pirsy(D, bramy, statki not in (0, False, '0')); wyn.append(E.czesc('Manta · pirsy'))
    return wyn + E.zamknij_ekrany()
