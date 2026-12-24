# BRYŁY WSTĘPNE wszystkich budynków miasta rozrywki: gest, proporcje i wymiary z docs/nowa-gra/STYL-miasto-rozrywki.md, 1–6 tys. trójkątów.
# Do czego służą: plansza sylwetek (studio: sylwetki=1), sąsiedzi w studiu (sasiedzi=miasto), punkt wyjścia dla zespołów i miejsce na planie miasta.
# To NIE są modele końcowe. Układ jak w elementy.py: +Y lico ku wodzie, z = 0 bulwar, metry.
import math
import types
import numpy as np
import elementy as E
from elementy import N, R, K, V3, plat

pi = math.pi
rad = math.radians


# ── Pomoc ──
def pietra(fn, z0, z1, krok=28.0, wy=4.0, m=E.BIEL, szkl=.58, zamk=True, okna=E.SZKLO, linia=E.CICHA):
    """Uproszczone warstwy: szkło, linia, okap; `fn(t)` → plan."""
    n = max(1, round((z1 - z0) / krok)); h = (z1 - z0) / n
    for i in range(n):
        p = fn((i + .5) / n); z = z0 + i * h; E.profil(p, [(0, z, okna), (0, z + szkl * h, linia), (wy, z + szkl * h, m), (wy, z + h, m), (0, z + h, None)], zamk); E.pokrywa(p, z + h, E.POSADZKA)


def pasiak(S, gr, srodek, jasne=E.BIEL, okna=E.SZKLO, tyl=E.MUSZLA, co=2, brzeg=E.CIEPLA, stopa=0, czubek=1):
    """Zamieszkany żagiel: od strony `srodek` pasy szkła i okapów wzdłuż u, z tyłu gładki płatek, na brzegach linia światła."""
    S = np.asarray(S, float); n = E.normalne_siatki(S); c = np.asarray(srodek, float); n = -n if ((S - c) * n).sum() < 0 else n; g = np.broadcast_to(np.asarray(gr, float), S.shape[1])[None, :, None]; T = S - n * g; nv = S.shape[1]
    plat(S, tyl, ('od', tuple(c)), 40); plat(T, lambda i, j: K(jasne if j % co == 0 or j < stopa or j >= nv - 1 - czubek else okna), ('do', tuple(c)), 40)
    for e, k in ((0, 1), (-1, -2)):
        ku = tuple((S[e] - S[k]).mean(0)); f = lambda t: S[e] * (1 - t) + T[e] * t; plat(np.stack([f(0), f(.30), f(.62), f(1)], 0), lambda i, j: K((tyl, brzeg, jasne)[i]), ku, 20)
    plat(np.stack([S[:, -1], T[:, -1]], 1), tyl, tuple((S[:, -1] - S[:, -2]).mean(0)), 20); plat(np.stack([S[:, 0], T[:, 0]], 1), tyl, tuple((S[:, 0] - S[:, 1]).mean(0)), 20); return T


def siat(nu, nv): return np.meshgrid(np.linspace(0, 1, nu), np.linspace(0, 1, nv), indexing='ij')


# ═══ KASYNA ═══
def wachlarz():
    """Dziewięć smukłych, ostro zakończonych liści z jednego zawiasu, odgiętych na zewnątrz jak pióropusz; środkowy najwyższy i najbliżej wody."""
    ile = 9; E.warstwa(E.elipsa(262, 176, 40, 0, 20, 2.6), 0, 26, wysun=8, swiatlo=E.CIEPLA); pietra(lambda t: E.elipsa(214 - 44 * t, 138 - 26 * t, 40, 0, 10, 2.6), 26, 141, 23); nv = 66; v = np.linspace(0, 1, nv) ** .92
    for i in range(ile):
        k = i - (ile - 1) / 2; L = 1385 - 58 * abs(k) ** 1.42; U, V = np.meshgrid(np.linspace(0, 1, 9), v, indexing='ij'); th = rad(k * 5.4) + rad(k * 2.1) * V ** 1.6; w_ = 22 + 100 * R.wart((0, .22, .50, .70, .86, 1), (0, .50, .95, .92, .52, 0), V) - 21 * V ** 8; a = (U - .5) * w_; d = 60 + L * V
        x, z = a * np.cos(th) + d * np.sin(th), 60 + d * np.cos(th) - a * np.sin(th) - 60 * np.cos(th); y = 24 - 24 * abs(k) - 26 * (U - .5) ** 2 * 4 * np.sin(pi * V) + 70 * V ** 2.4; T = pasiak(np.stack([x, y, z + 60], 2), 26 - 18 * v, (0, 900, 700), brzeg=E.CIEPLA if k else E.KORAL, stopa=5, co=3, czubek=9)
        for e in (0, -1): R.rura((T[e] + (0, 1.5, 0))[24::3], 2.8, E.CIEPLA if k else E.KORAL, 4, (False, False))      # linia gestu: obrys pióra, tylko górne dwie trzecie
    E.wejscie(0, 196, 0, 90, 110, 104, 84, akcent=E.KORAL, jezyk=40); E.pas_ekranu('Wachlarz, pas nad wejściem', E.elipsa(196, 125, 30, 0, 10, 2.6, 0, 18, 162), 95, 119, wysun=5, plansza='cekiny')


def lodzik():
    """Muszla łodzika stojąca w wodzie: płaska spirala, komory rysują pasy, paszcza na poziomie wody jest wjazdem dla łodzi."""
    n, m = 116, 20; a = np.linspace(-5.0 * pi, 0, n); r = 262 * 3.05 ** (a / (2 * pi)); al = -pi / 2 - rad(4) - a; C = np.array((-20.0, 0, 322.0)); e = np.stack([np.cos(al), 0 * al, np.sin(al)], 1); ph = np.arange(m) * 2 * pi / m; rs = r * .44 * (1 + .20 * np.exp(a * 5))
    P = C + (e * r[:, None])[:, None] + e[:, None] * rs[:, None, None] * np.cos(ph)[None, :, None] + np.array((0, 1.0, 0)) * (rs * .80)[:, None, None] * np.sin(ph)[None, :, None]; bok = np.abs(np.sin(ph + pi / m))
    for i in range(n - 1): kom = i % 6; plat(P[i:i + 2], lambda u, v: K(E.ZLOTO if kom == 0 else E.SZKLO if bok[v] > .5 and kom in (2, 3, 4) else E.MUSZLA), ('od', tuple(C + e[i] * r[i])), 40, zv=True)
    g = P[-1]; c = g.mean(0); T = P[-4].mean(0) + (P[-4] - P[-4].mean(0)) * .82; q = c + (g - c) * .93; kier = P[-1].mean(0) - P[-3].mean(0); plat(np.stack([g, q], 0), E.KORAL, tuple(kier), 20, zv=True); plat(np.stack([q, T], 0), E.SALA2, ('do', tuple(c)), 40, zv=True); R.wachlarz(T, K(E.SALA), False)
    E.warstwa(E.elipsa(215, 118, 40, 95, 10, 2.3), -4, 15, wysun=6, swiatlo=E.CIEPLA); E.warstwa(E.elipsa(150, 104, 40, 120, 4, 2.3), 11, 14, wysun=5); E.basen(E.elipsa(70, 24, 24, 150, 96), 11)


def wir():
    """Wstęga zwinięta w sprężynę dookoła pustego środka: w dole arena, w górze bar w chmurze jachtów. Widowisko wypełnia środek."""
    n = 170; t = np.linspace(0, 1, n); a = rad(200) + t * 3.6 * 2 * pi; r = R.wart((0, .2, .55, .8, .90, 1), (262, 205, 150, 172, 226, 230), t); z = 46 + 850 * np.minimum(t / .90, 1) ** .95; b = R.wart((0, .5, 1), (62, 44, 54), t); h = R.wart((0, .5, 1), (40, 32, 26), t); 
    e = np.stack([np.cos(a), np.sin(a), 0 * a], 1); up = np.array((0, 0, 1.0)); c = e * r[:, None] + up * z[:, None]; sek = [(.5, -.5, E.CIEPLA), (.56, -.30, E.SZKLO), (.56, .10, E.BIEL), (.60, .5, E.BIEL), (.5, .62, E.DREWNO), (-.5, .5, E.ZLOTO), (-.5, .30, E.SZKLO), (-.42, -.5, E.SPOD)]
    P = np.stack([c + e * (b * p)[:, None] + up * (h * q)[:, None] for p, q, _ in sek], 1); plat(P, lambda i, j: K(sek[j][2]), ('od', (0, 0, 450)), 20, zv=True)
    for i in range(8):                                                       # słupy skręcone w przeciwną stronę
        s = np.linspace(0, 1, 22); f = i * pi / 4 - s * 1.5; q = R.wart((0, .2, .55, .8, 1), (238, 182, 128, 150, 212), s); R.rura(np.stack([q * np.cos(f), q * np.sin(f), 20 + 862 * s], 1), R.wart((0, 1), (6.5, 3.0), s), E.MUSZLA, 5, (False, False))
    E.warstwa(E.elipsa(292, 270, 48), 0, 26, wysun=8, swiatlo=E.CIEPLA); pietra(lambda t: E.elipsa(262 + 14 * t, 242 + 14 * t, 48), 26, 78, 26); q = E.elipsa(1, 1, 48)
    plat(np.stack([np.column_stack([q * (f * 255, f * 236), np.full(48, h)]) for f, h in ((1, 84), (.80, 60), (.60, 42), (.44, 34), (.40, 33.5))], 1), lambda i, j: K((E.KAMIEN, E.TKANINA[4], E.KAMIEN, E.CIEPLA)[j]), (0, 0, 1), 5, zu=True); E.pokrywa(q * (102, 94), 33.5, E.FIOLET); E.wejscie(0, 292, 0, 90, 70, 56, 60, akcent=E.FIOLET)


# ═══ HOTELE I WILLE ═══
def perla():
    import hotel_perla as H; B = H.Bryla(560.0)
    for s in (1, -1): E.platek(B.platek(s, 14, 18), 9.0, srodek=(0, 20, B.z_sali), zebra=7, zebro=(6, 5), okna=1, od_v=.12, do_v=.88)
    n = 10
    for i in range(n): z = 56 + i * 26.6; p = B.lico(z + 13, .92, n=14, faza=i * .4); E.profil(p, [(0, z, E.SZKLO), (0, z + 15, E.CICHA), (5, z + 15, E.BIEL), (5, z + 26.6, E.BIEL), (0, z + 26.6, None)], False); E.pokrywa(p, z + 26.6, E.POSADZKA)
    E.pokrywa(B.krag(B.z_sali), B.z_sali + .5, E.DREWNO); R.toczenie((0, 22, B.z_sali + 74), (0, 0, 1), [(-44, 8, E.SALA), (-20, 40, E.ZLOTO), (-17, 41.5, E.SALA), (17, 41.5, E.ZLOTO), (20, 40, E.SALA), (45, 2, E.SALA)], E.SALA, 14); pietra(lambda t: E.elipsa(212 - 26 * t, 150 - 22 * t, 40, 0, 12, 2.5), 0, 56, 18.6)
    for s in (1, -1): A = E.elipsa(98, 70, 24, s * 148, 134, 2.2, s * -.32); E.warstwa(A, 0, 13); E.basen(E.elipsa(62, 30, 20, s * 156, 146, 2, s * -.32), 13)


def zagiel():
    """Grot i fok na wspólnym maszcie wygiętym w łuk; między nimi szczelina, przez którą widać niebo; jachty przepływają pod bomem."""
    H = 1080.0; mx = lambda t: 70 - 190 * t ** 1.7; my = lambda t: -30 + 70 * t ** 1.5; U, V = siat(12, 44); W_ = 330 * (1 - V) ** .72 + 16; x = mx(V) - 34 - U * W_; y = my(V) - 100 * np.sin(pi * np.clip(U * .92, 0, 1)) * (1 - V) ** .5 - 34 * U; pasiak(np.stack([x, y, 40 + (H - 40) * V], 2), 38 - 26 * np.linspace(0, 1, 44), (-60, 1200, 500), stopa=2)
    U, V = siat(11, 36); W_ = 250 * (1 - V) ** .78 + 12; hh = 820.0; t = (70 + (hh - 70) * V) / H; x = mx(t) + 30 + 26 * (1 - V) + U * W_; y = my(t) + 26 - 70 * np.sin(pi * np.clip(U * .95, 0, 1)) * (1 - V) ** .5 + 74 * U; pasiak(np.stack([x, y, 70 + (hh - 70) * V + 44 * U * (1 - V)], 2), 32 - 22 * np.linspace(0, 1, 36), (160, 1200, 400), stopa=2)
    s = np.linspace(0, 1.08, 26); R.rura(np.stack([mx(s), my(s), H * s], 1), R.wart((0, .5, 1.08), (15, 11, 2.5), s), E.BIEL, 10, (False, True)); R.rura(np.stack([mx(s[::5]) + 1, my(s[::5]) + 12, H * s[::5]], 1), 2.2, E.CIEPLA, 4, (False, False))
    for f, d in ((.24, 60), (.45, 52), (.63, 44)): x0, y0, z = mx(f), my(f), H * f; N.pudlo(x0 - 46, x0 + 44 + d * .4, y0 - 34, y0 + 26, z - 14, z, E.BIEL); E.basen(np.array([(x0 - 34, y0 + 2), (x0 + 30, y0 + 2), (x0 + 30, y0 + 20), (x0 - 34, y0 + 20)]), z)
    E.warstwa(E.elipsa(270, 120, 44, -60, -10, 2.4), -4, 24, wysun=8, swiatlo=E.CIEPLA); E.warstwa(E.elipsa(225, 96, 44, -70, -16, 2.4), 20, 22, wysun=6); E.taras_z_basenem(E.elipsa(120, 40, 30, 60, 60, 2.4), 20, E.elipsa(70, 16, 24, 66, 66, 2.4), 3, 10, 20); E.wejscie(-120, 104, 0, 90, 44, 36, 40)


def kaskada():
    """Hotel tarasowy: dwie dłonie tarasów rosną z jednej podstawy i rozchylają się; doliną między nimi woda spada z basenu do laguny."""
    for s, H in ((1, 460.0), (-1, 372.0)):
        n = round(H / 23)
        for i in range(n):
            t = i / (n - 1); z = i * 23.0; cx = s * (196 + 96 * t ** 1.5); w_ = 158 * (1 - t) ** .85 + 60; y0 = 96 - 150 * t; p = E.faluj(E.elipsa(w_, 96 - 34 * t, 34, cx, y0, 2.5, s * .20 * t), 5, 3, i * .5); gl_ = i % 4 == 3
            E.profil(p, [(0, z, E.SZKLO), (0, z + 12.5, E.CIEPLA if gl_ else E.CICHA), (6, z + 12.5, E.BIEL), (6, z + 23, E.BIEL), (0, z + 23, None)], True); E.pokrywa(p, z + 23, E.TRAWA if gl_ else E.POSADZKA)
            if i % 3 == 1 and t < .9: E.basen(E.elipsa(w_ * .30, 7, 18, cx + s * w_ * .1, y0 + 84 - 34 * t, 2.4, s * .2 * t), z + 23, 1.2, przelew=(0, 1))
    for i in range(9): z = 207 - i * 23; w_ = 26 + 7 * math.sin(i * 1.7) + i * 2; y1 = 40 + i * 15; E.czworokaty([[(-w_, y1, z - 23), (w_, y1, z - 23), (w_, y1, z + .6), (-w_, y1, z + .6)]], E.PRZELEW, (0, 1, 0)); N.pudlo(-w_ - 9, w_ + 9, -60, y1 - .3, z - 23, z, E.KAMIEN, 'd'); E.czworokaty([[(-w_, y1 - 16, z + .6), (w_, y1 - 16, z + .6), (w_, y1, z + .6), (-w_, y1, z + .6)]], E.BASEN, (0, 0, 1))
    N.pudlo(-120, 120, -30, 34, 205, 211, E.BIEL); E.basen(np.array([(-100, 6), (100, 6), (100, 28), (-100, 28)]), 211, 2, przelew=(0, 1)); E.basen(E.elipsa(96, 34, 32, 0, 212, 2.2), .2, 2.0)


def fala_wieza(x, y, H, r=50.0, faza=0.0, skret=1.6):
    """Apartamentowiec: falujące stropy, fala wędruje po obwodzie, więc bryła wygląda na skręconą. Na dachu basen."""
    q = lambda t: E.elipsa(r, r * .78, 26, x, y, 2.2, faza + t * skret) if t > .97 else E.faluj(E.elipsa(r * (1 - .16 * t), r * .78 * (1 - .16 * t), 26, x, y, 2.2, faza), 6.5, 2, faza + t * skret * 4); pietra(q, 0, H, 17.5, 4.5); N.walec(x, y, H, H + r * .30, r * .30, E.SZKLO, 10, gora=E.BIEL); E.basen(E.elipsa(r * .55, r * .18, 18, x, y + r * .40), H, 1.5)


def fala():
    for x, H, r, f in ((-270, 420, 48, 0), (-90, 640, 56, 1.1), (100, 520, 50, 2.3), (270, 290, 44, 3.4)): fala_wieza(x, 0, H, r, f)


def willa(x, y, kat=0.0, odm=0):
    """Willa na liściu palmy: dach-liść na dwóch kondygnacjach szkła, basen przelewowy, pomost i jacht."""
    d, s = ((46, 30), (38, 34), (54, 26))[odm % 3]
    with N.obrot_z(x, y, 0, kat):
        N.pudlo(-d * .62, d * .62, -s * .6, s * .9, -5, .6, E.PIASKOWIEC); p = E.elipsa(d * .40, s * .34, 20, 0, -2, 3.0); E.warstwa(p, .6, 4.6, .74, 2.6, swiatlo=E.CIEPLA, parapet=1.0); q = E.elipsa(d * .30, s * .26, 16, -3, -3, 3.0); E.N.tasma(q, 5.2, q, 9.0, E.SZKLO, True, 1.0)
        U, V = siat(9, 9); u, v = U * 2 - 1, V * 2 - 1; Q = np.stack([u * d * .52, (v * s * .46) * (1 - .55 * u ** 2) - 2, 9.6 + 3.8 * u * (1 if odm % 2 else -1) + 2.6 * (1 - v ** 2) + 2.4 * u ** 2], 2); plat(Q, E.MUSZLA, (0, 0, 1), 60); plat(Q - (0, 0, .8), E.DREWNO, (0, 0, -1), 60)
        for a, z_ in ((0, 1), (-1, -1)): plat(np.stack([Q[:, a], Q[:, a] - (0, 0, .8)], 1), E.BIEL, (0, z_, 0), 60)
        E.basen(np.array([(-d * .34, s * .42), (d * .34, s * .42), (d * .34, s * .74), (-d * .34, s * .74)]), .6, .7, przelew=(0, 1)); E.lezaki([(q_, s * .36, .6) for q_ in (-9, -6, 5, 8)], 1.57); E.palmy([(-d * .52, s * .5, .5), (d * .54, s * .2, .5), (d * .5, -s * .4, .5), (-d * .5, -s * .35, .5)], (8, 13), int(abs(x) + 9), .6)
        E.pomost([(d * .5, s * .9), (d * .5, s * .9 + 26)], 2.4); E.jacht(d * .5 - 7, s * .9 + 14, 22, 1.57, int(abs(x)))


def lisc():
    for i in range(5): willa(-150 + i * 75, 0, .0, i)


def krople():
    """Domki na wodzie: dwanaście kropli na palach wzdłuż wygiętego pomostu."""
    a = np.linspace(rad(205), rad(335), 24); P = np.stack([150 * np.cos(a), 110 * np.sin(a) + 100], 1); E.pomost(P, 4.0); E.pomost([P[12], (0, -60)], 4.0)
    for i in range(12):
        j = 1 + i * 2 - (i > 6); f = math.atan2(P[j, 1] - 100, P[j, 0]); s = 1 if i % 2 else -1; c = P[j] + s * 15 * np.array((math.cos(f), math.sin(f))); N.obrotowa(*c, [(-1.6, 7.6, E.DREWNO), (-1.2, 7.6, E.DREWNO), (-1.2, 5.4, E.SZKLO), (1.9, 5.9, E.CIEPLA), (2.0, 7.0, E.MUSZLA), (4.2, 6.2, E.MUSZLA), (7.0, 3.6, E.MUSZLA), (9.4, 1.4, E.MUSZLA), (11.6, .3, None)], 12)
        q = c + s * 9.0 * np.array((math.cos(f), math.sin(f))); E.basen(E.elipsa(2.6, 1.7, 10, *q), -1.3, .4)


# ═══ NABRZEŻE ═══
def manta():
    """Terminal: jeden płat dachu o rozpiętości 1,4 km z uniesionymi końcami, pod nim pięć bram dla promów, z tyłu pionowy statecznik z wieżą portu."""
    U, V = siat(37, 11); u, v = U * 2 - 1, V * 2 - 1; L = 700 * u; gl_ = 250 * (1 - .72 * np.abs(u) ** 1.6); z = 176 + 120 * np.abs(u) ** 2.4 + 46 * (1 - v ** 2) * (1 - np.abs(u)) + 26 * np.cos(u * 2 * pi) * (1 - np.abs(u)) + 18 * v; Q = np.stack([L, 30 + gl_ * v - 90 * np.abs(u) ** 2, z], 2); plat(Q, E.MUSZLA, (0, 0, 1), 60)
    plat(Q - np.stack([0 * z, 0 * z, 10 + 14 * (1 - v ** 2)], 2), lambda i, j: K(E.CIEPLA if j == 8 else E.SPOD if i % 6 else E.BIEL), (0, 0, -1), 60)
    for a, k in ((-1, 1), (0, -1)): plat(np.stack([Q[:, a], Q[:, a] - (0, 0, 10)], 1), E.TURKUS if a else E.BIEL, (0, k, 0), 60)
    for i in range(6): x = (i - 2.5) * 200; h = float(np.interp(x, L[:, 5], z[:, 5])) - 22; R.rura([(x, 150, -6), (x * .99, 110, h * .62), (x * .96, 60, h)], (17, 13, 26), E.BIEL, 8, (False, False)); R.rura([(x, -120, 0), (x * .99, -90, h * .6), (x * .96, -50, h)], (17, 13, 26), E.BIEL, 8, (False, False))
    pietra(lambda t: E.elipsa(560 - 60 * t, 74, 44, 0, -60, 5), 0, 92, 23); E.pas_ekranu('Manta, pas odlotów', np.array([(520, 17), (-520, 17)]), 62, 84, wysun=6, plansza='fala', moc=.5)
    U, V = siat(8, 26); S = np.stack([(U - .5) * (128 * (1 - V) ** .7 + 9) + 92 * V ** 1.7, -150 - 70 * V ** 1.3 + 14 * np.sin(pi * U), 60 + 560 * V], 2); pasiak(S, 26 - 16 * np.linspace(0, 1, 26), (0, 900, 300), stopa=3); N.obrotowa(40, -186, [(424, 14, E.CIEPLA), (432, 46, E.SZKLO), (450, 52, E.BIEL), (458, 34, E.BIEL), (464, 0, None)], 20)
    for i in range(5): x = (i - 2) * 200; E.pomost([(x - 86, 96), (x - 86, 330)], 14, -1.0, 40, E.TURKUS)


def bukszpryt():
    """Klub mariny: długi wspornik wyniesiony nad wodę, na jego końcu basen; na nim trzy muszle dachu, po bokach palce z jachtami. To wspornik, nie statek."""
    n = 26; t = np.linspace(0, 1, n); y = -130 + 330 * t; b = 58 * (1 - t ** 2.6) + 2; g = 34 + 84 * t ** 2.2; d = g - (30 * (1 - t) ** .8 + 7); d = np.where(t < .30, 0, d * R.wart((0, .3, .55, 1), (0, .0, .55, 1), t)); L = np.stack([np.stack([b, y, g], 1), np.stack([b * .92, y - 4, g - 3], 1), np.stack([b * .55, y - 12 * t, np.minimum(d + 9, g - 4)], 1), np.stack([0 * b, y - 22 * t, d], 1)], 1)
    for s in (1, -1): plat(L * (s, 1, 1), lambda i, j: K((E.CIEPLA, E.BIEL if i % 3 else E.SZKLO, E.MUSZLA)[j]), (s, 0, -.2), 50)
    pk = np.concatenate([L[::-1, 0, :2] * (-1, 1), L[:, 0, :2]]); plat(np.stack([L[:, 0], L[:, 0] * (-1, 1, 1)], 1), E.DREWNO, (0, 0, 1), 60); E.basen(np.array([(-15, 120), (15, 120), (9, 168), (-9, 168)]), 92, 1.2, przelew=(0, 1)); pietra(lambda q: E.elipsa(42 - 10 * q, 52 - 14 * q, 24, 0, -74, 3), 34, 76, 14)
    for i, (y0, h, r) in enumerate(((-6, 78, 40), (-46, 112, 50), (-92, 150, 58))):      # trzy muszle dachu, każda wyżej za poprzednią, otwarte ku wodzie
        U, V = siat(11, 9); f = (U - .5) * pi * .92; S = np.stack([r * np.sin(f) * (1 - V ** 2.2 * .92), y0 - 46 * V + 34 * np.cos(f) * (1 - V) - 20, 34 + h * V ** .75 * np.cos(f * .55)], 2); E.platek(S[::1], 3.0, srodek=(0, y0 + 60, 40), zew=E.MUSZLA, wew=E.MACICA)
    for s in (1, -1):
        E.pomost([(s * 70, 20), (s * 330, 60)], 8, -1.2, 26)
        for i in range(5): x = s * (110 + i * 48); E.pomost([(x, 28 + abs(x) * .14), (x, 128)], 4, -1.2, 26); E.jacht(x + 14, 86, 62 + 9 * (i % 3), 1.57, i + 7 * (s > 0), zagle=i % 2 == 1)


def oko():
    """Koło bez piasty: sama obręcz, gondole jadą w środku obręczy; stoi okrakiem nad końcem mola."""
    r = 312.0; zc = 338.0; n = 96; a = np.arange(n) * 2 * pi / n; e = np.stack([np.cos(a), 0 * a, np.sin(a)], 1); C = np.array((0, 0, zc)); sek = [(15, 11, E.BIEL), (15, -11, E.CIEPLA), (-3, -15, E.ZLOTO), (-10, -9, E.TURKUS), (-10, 9, E.ZLOTO), (-3, 15, E.CIEPLA)]
    P = np.stack([C + e * (r + p) + np.array((0, q, 0)) for p, q, _ in sek], 1); plat(P, lambda i, j: K(sek[j][2]), ('od', tuple(C)), 20, zu=True, zv=True)
    for i in range(40): f = i * pi / 20 + .04; N.toczenie(C + np.array((math.cos(f), 0, math.sin(f))) * (r - 24), (0, 1, 0), [(-8, 3, E.SALA), (-5, 8.5, E.SZKLO_C), (5, 8.5, E.SALA), (8, 3, E.SALA)], E.SALA, 8)
    for s in (1, -1):
        for q in (1, -1): R.rura([(s * 250, q * 74, -8), (s * 215, q * 40, 80), (s * 236, q * 16, 142)], (13, 10, 7), E.BIEL, 8, (False, False))
    E.pomost([(0, -640), (0, 240)], 46, -.5, 40, E.TURKUS); pietra(lambda t: E.elipsa(120 - 16 * t, 56, 32, 0, 0, 3), 0, 26, 13); E.markiza([(-60, -300, 34), (60, -300, 20), (60, -200, 34), (-60, -200, 20)], E.TKANINA[0])


def grzywacz():
    """Opera: jedna załamująca się fala. Patrząc z kanału widać przekrój grzywacza; w jego wnętrzu widownia, a podniebienie fali jest ekranem."""
    pr = np.array([(258, 0), (276, 90), (262, 200), (206, 300), (110, 362), (0, 380), (-96, 352), (-158, 288), (-176, 232)], float); q = R.krzywa(np.column_stack([pr, 0 * pr[:, 0]]), 34)[:, :2]; V = np.linspace(-1, 1, 15); S = np.empty((35, 15, 3))
    for j, v in enumerate(V): k = 1 - .30 * abs(v) ** 2.2 - .10 * v; S[:, j] = np.stack([(q[:, 0] - 60) * k + 60 - 34 * v, 30 + 185 * v + 26 * (q[:, 1] / 380) ** 2, q[:, 1] * k], 1)
    T, _ = E.platek(S.transpose(1, 0, 2)[:, :], 26, srodek=(20, 40, 150), zew=E.MUSZLA, wew=E.MACICA, swiatlo=E.CIEPLA, zebra=9, zebro=(7, 6), od_v=.02, do_v=.96)
    E.ekran_z_siatki('Grzywacz, podniebienie', (T + (np.array((20, 40, 150)) - T) * .012)[::1, 10:31], 'fala', .55)
    for i in range(7): f = i / 6; p = E.elipsa(236 - 150 * f, 150 - 88 * f, 32, -10 + 60 * f, 44, 2.6); E.profil(p, [(0, i * 9, E.KAMIEN if i % 2 else E.SZKLO), (0, i * 9 + 7, E.CICHA), (2, i * 9 + 7, E.BIEL), (2, i * 9 + 9, E.BIEL), (0, i * 9 + 9, None)], True); E.pokrywa(p, i * 9 + 9, E.TKANINA[1] if i > 1 else E.POSADZKA)


def meduza():
    """Aquapark: przezroczysty dzwon na smukłym trzonie, z jego brzegu spływają kręte zjeżdżalnie do basenów."""
    n = 48; a = np.arange(n) * 2 * pi / n; fal = lambda k: 1 + k * np.cos(a * 12); P = np.array([np.stack([rr * f * np.cos(a), rr * f * np.sin(a), z + dz * np.cos(a * 12)], 1) for rr, z, k, dz in ((2, 344, 0, 0), (62, 334, 0, 0), (112, 306, .005, 0), (140, 266, .015, 0), (150, 226, .03, -3), (146, 206, .05, -8)) for f in (fal(k),)])
    plat(P, lambda i, j: K(E.w.galeria if i in (1, 2, 3) else E.BIEL), ('od', (0, 0, 220)), 30, zv=True); plat(np.stack([P[-1], P[-1] * (.93, .93, 1) + (0, 0, 4)], 0), E.TURKUS, (0, 0, -1), 30, zv=True)
    for i in range(0, n, 4): N.rura(P[:, i] * (1.004, 1.004, 1), 1.6, E.BIEL, 4)
    pietra(lambda t: E.elipsa(17 + 26 * t ** 3, 17 + 26 * t ** 3, 20), 0, 214, 21); E.warstwa(E.elipsa(104, 104, 32), 214, 12, wysun=5, swiatlo=E.TURKUS)
    for i in range(12):
        s = np.linspace(0, 1, 40); f = i * pi / 6 + s * (2.2 + .8 * (i % 3)) * (1 if i % 2 else -1); r = 142 + 46 * s ** 1.4 + (20 + 7 * (i % 4)) * np.sin(s * pi * (3 + i % 3)) * s; R.rura(np.stack([r * np.cos(f), r * np.sin(f), 214 * (1 - s) ** 1.15 + 5], 1), 4.0, (E.TKANINA[2], E.TKANINA[1], E.TKANINA[3], E.BIEL)[i % 4], 6, (False, False))
    E.warstwa(E.elipsa(236, 226, 48), 0, 5, .3, 3, swiatlo=E.CIEPLA)
    for i in range(6): f = i * pi / 3 + .3; E.basen(E.faluj(E.elipsa(58, 30, 24, 172 * math.cos(f), 172 * math.sin(f), 2, f + pi / 2), 4, 3, i), 5, 1.4)


# ═══ PÓŁŚWIATEK ═══
def podszewka(x0=0.0, odm=0):
    """Dolne miasto: moduł 236,5 m pod bulwarem. Trzy poziomy arkad, dobudówki, kładki, neony, na dnie mokry zaułek i kanał."""
    d = 236.5; g = E.los(31, odm); z0 = -132.0; N.pudla([(x0 - d / 2, x0 + d / 2, -70, 0, -13, -.2)], E.BETON_J, 'g'); E.czworokaty([[(x0 - d / 2, -58, z0), (x0 + d / 2, -58, z0), (x0 + d / 2, -58, -13), (x0 - d / 2, -58, -13)]], E.BETON, (0, 1, 0)); E.czworokaty([[(x0 - d / 2, -70, z0), (x0 + d / 2, -70, z0), (x0 + d / 2, 60, z0), (x0 - d / 2, 60, z0)]], E.BETON, (0, 0, 1))
    N.pudla([(x0 - d / 2, x0 + d / 2, -58, -58 + b, z, z + 3) for z, b in ((-92, 34), (-53, 22))], E.BETON_J)
    for i in range(6): x = x0 - d / 2 + d * (i + .5) / 6; R.rura([(x, -8, z0), (x, -8, -40), (x, -14, -13)], (4.5, 4.5, 11), E.BETON_J, 8, (False, False))
    for z, b in ((z0, -58), (-89, -58), (-50, -58)): E.dobudowki(np.array([(x0 + d / 2 - 4, b), (x0 - d / 2 + 4, b)]), z + 2, z + 26, 26, int(abs(z)) + odm, (6, 18), (8, 22), (5, 12), .7)
    for z, m in ((-92, E.MAGENTA), (-53, (E.FIOLET, E.ABSYNT)[odm % 2])): neon = np.array([(x0 - d * .4, -23 if z < -60 else -35, z + 1.5), (x0 + d * (.1 + .25 * g.random()), -23 if z < -60 else -35, z + 1.5)]); E.neon(neon, m, .8)
    E.rury(np.array([(x0 - d / 2, -30, -20), (x0 + d / 2, -30, -20)]), 2.4, 4, 6, kier=(0, 1, -.1)); N.pudlo(x0 - 3, x0 + 3, -36, 40, -53, -51, E.BLACHA)


def podszewki():
    for i in range(3): podszewka((i - 1) * 236.5, i)


def stepka():
    """Klub w starym doku: z betonowej niecki sterczy dziób dawnego okrętu, między wręgami pali się światło."""
    E.N.pudlo(-215, 215, -95, -70, -14, 16, E.BETON_J); E.N.pudlo(-215, 215, 70, 95, -14, 10, E.BETON_J); E.N.pudlo(170, 215, -70, 70, -14, 16, E.BETON_J); E.czworokaty([[(-215, -70, -12), (170, -70, -12), (170, 70, -12), (-215, 70, -12)]], E.BETON, (0, 0, 1))
    n = 25; t = np.linspace(0, 1, n); al = rad(40); O = np.array((150, 0, 6.0)); d = np.array((-math.cos(al), 0, math.sin(al))); u = np.array((math.sin(al), 0, math.cos(al))); L = 300.0; b = 60 * (1 - t ** 3) + 1.5; g = 58 + 16 * t ** 2; k_ = -66 + 118 * np.clip((t - .42) / .58, 0, 1) ** 2.1; P = []
    for f, k in ((1, 1), (1.04, .62), (.92, .22), (.40, .04), (0, 0), (-.40, .04), (-.92, .22), (-1.04, .62), (-1, 1)): P.append(O + d * (L * t + 26 * t * k)[:, None] + np.array((0, 1.0, 0)) * (b * f)[:, None] + u * (k_ + (g - k_) * k)[:, None])
    P = np.stack(P, 1); plat(P, lambda i, j: K(E.SALA if i % 5 == 2 and j in (0, 7) else E.MAGENTA if i % 5 == 2 and j in (1, 6) else E.CIEMNE if j in (3, 4) else (E.RDZA, E.BLACHA, E.BETON_J, E.BLACHA)[(i // 2 + j) % 4]), ('od', tuple(P.mean((0, 1)))), 20); plat(np.stack([P[:, 0], P[:, -1]], 1), lambda i, j: K(E.DREWNO if i % 5 else E.SALA2), tuple(u), 20)
    for f, w_, h in ((.18, 34, 40), (.36, 26, 26)): c = O + d * L * f + u * 58; E.czworokaty([[c + d * p * 26 + np.array((0, 1.0, 0)) * q * w_ + u * r * h for p, q, r in z] for z in (((-1, -1, 0), (-1, -1, 1), (1, -1, 1), (1, -1, 0)),)], E.SZKLO, (0, -1, 0)); E.czworokaty([[c + d * p * 26 + np.array((0, 1.0, 0)) * w_ + u * r * h for p, r in ((-1, 0), (1, 0), (1, 1), (-1, 1))]], E.SZKLO, (0, 1, 0)); E.czworokaty([[c + d * p * 26 + np.array((0, 1.0, 0)) * q * w_ + u * h for p, q in ((-1, -1), (1, -1), (1, 1), (-1, 1))]], E.BLACHA, tuple(u)); E.czworokaty([[c + d * s * 26 + np.array((0, 1.0, 0)) * q * w_ + u * r * h for q, r in ((-1, 0), (1, 0), (1, 1), (-1, 1))]  for s in (1, -1)], E.SZKLO, np.array([d, -d]))
    for i in range(3): x = 40 - i * 72; N.rura([(x, 88, 10), (x, 46, 60 + i * 44)], 2.0, E.RDZA, 5); N.rura([(x, -88, 16), (x, -46, 60 + i * 44)], 2.0, E.RDZA, 5)
    E.neon([(-206, 96, 6), (60, 96, 6)], E.MAGENTA, .9); E.dobudowki(np.array([(214, 96), (-214, 96)]), -10, 4, 24, 3, (5, 12), (8, 18), (4, 9), .6)


def cien():
    """Wieża bossa: jedyna ciemna bryła w mieście. Wyrasta z dolnego miasta, przebija bulwar i kończy się hakiem; z boku talerz lądowiska."""
    H = 760.0; U, V = siat(4, 40); nv = 40; t = np.linspace(0, 1, nv); z = -280 + (H + 280) * t; tt = np.clip(z / H, 0, 1); cx = 46 * np.sin(tt * pi * .55) - 150 * np.clip(tt - .62, 0, 1) ** 1.8 * 3.2; a = R.wart((-280, 0, 420, 680, 760), (86, 56, 44, 26, 3), z); b = R.wart((-280, 0, 420, 700, 760), (66, 40, 30, 16, 3), z); sek = np.array([(1, -.35), (1, .35), (.35, 1), (-.75, 1), (-1, .55), (-1, -.55), (-.75, -1), (.35, -1)])
    P = np.stack([np.stack([cx + a * p, b * q, z], 1) for p, q in sek], 1); plat(P, lambda i, j: K(E.SZKLO if (z[i] < 0 and i % 2 and j in (2, 3)) or (550 < z[i] < 610) else E.CIEMNE if j % 2 == 0 else E.SZKLO_C), ('od', (0, 0, 240)), 12, zv=True)
    q = P[::2, 1] * .55 + P[::2, 2] * .45; i = z[::2] > 36; R.rura(q[i], 2.6, E.KARMIN, 4, (False, False)); N.obrotowa(142, 6, [(486, 4, E.CIEMNE), (505, 44, E.KARMIN), (507, 54, E.CIEMNE), (512, 54, E.SZKLO_C), (512, 34, E.CIEPLA), (512, 31, E.SZKLO_C), (512, 0, None)], 28); R.rura([(40, 0, 440), (90, 4, 478), (142, 6, 494)], (12, 9, 14), E.CIEMNE, 6, (False, False)); pietra(lambda q: E.elipsa(92 - 20 * q, 66 - 14 * q, 24, 6, 0, 3), 0, 34, 17, okna=E.SZKLO_C, m=E.KAMIEN)


def skrytka(x0=0.0, dok=True):
    """Magazyn: trzy łukowe nawy przy wodzie. Jeden na pięć ma bramę wodną i ukryty dok, w którym stoi jacht."""
    for i in range(3):
        x = x0 + (i - 1) * 78; a = np.linspace(0, pi, 13); p = np.stack([x + 39 * np.cos(a), 20 + 36 * np.sin(a)], 1); q = np.concatenate([[(x + 39, 0)], p, [(x - 39, 0)]]); S = np.stack([np.stack([q[:, 0], np.full(15, y), q[:, 1]], 1) for y in np.linspace(-90, 90, 7)], 1); plat(S, lambda i_, j: K((E.BLACHA, E.BETON_J, E.RDZA)[(i_ * 2 + j * 3 + i) % 3 if (i_ + j) % 4 == 0 else 0]), ('od', (x, 0, 0)), 40)
        for y, k in ((90, 1), (-90, -1)): c = np.concatenate([q, [(x - 39, 0)]]); R.zaslepka(np.stack([q[:, 0], np.full(15, y), q[:, 1]], 1), E.BETON_J, k > 0)
        if i == 1 and dok: N.pudlo(x - 30, x + 30, 90.3, 91, -4, 34, E.SALA2, 't'); E.jacht(x, 96, 52, 1.57, 5); E.neon([(x - 31, 91.5, 36), (x + 31, 91.5, 36)], E.ABSYNT, .7)
        else: N.pudlo(x - 22, x + 22, 90.3, 91, 0, 22, E.BLACHA, 't'); N.pudlo(x - 22, x + 22, 91, 92, 23, 25, E.CICHA)
    E.czworokaty([[(x0 - 120, 90, -.2), (x0 + 120, 90, -.2), (x0 + 120, 104, -.2), (x0 - 120, 104, -.2)]], E.BETON, (0, 0, 1))


def skrytki():
    skrytka(-125, False); skrytka(125, True)


def siec():
    """Targ nocny: sieci rozwieszone między starymi masztami dźwigów, pod nimi setka straganów i lampiony."""
    M_ = [(-70, -60, 74), (70, -60, 92), (-70, 60, 88), (70, 60, 66), (0, 0, 104), (0, -74, 60), (0, 74, 58), (-86, 0, 64), (86, 0, 78)]
    for x, y, h in M_: R.rura([(x, y, 0), (x * .98, y * .98, h)], (2.0, .9), E.RDZA, 5, (False, False)); E.lampion((x * .98, y * .98, h + 1), 2.4, E.CZERWONE)
    for k, (a, b, c, d) in enumerate(((0, 5, 4, 7), (5, 1, 8, 4), (7, 4, 6, 2), (4, 8, 3, 6))): z = lambda i, f: (*M_[i][:2], M_[i][2] * f); E.markiza([z(a, .70), z(b, .96), z(c, .62) if c == 4 else z(c, .80), z(d, .96)], E.TKANINA[(2, 4, 3, 1)[k]], .16, 6, False)
    g = E.los(8); P = g.uniform(-82, 82, (120, 2)); m = np.array([K(q) for q in E.TKANINA + (E.BLACHA,)])[g.integers(0, 6, 120)]; E.skrzynki(np.column_stack([P, np.zeros(120), g.uniform(0, 3, 120)]), np.column_stack([g.uniform(4, 9, 120), g.uniform(3, 6, 120), g.uniform(2.6, 5, 120)]), m)
    for x, y in P[:60]: E.lampion((x, y, 7.5), .9, (E.LAMPA, E.CIEPLA, E.MAGENTA)[int(x) % 3], 5)
    for i in range(6): a = g.uniform(-80, 80, 4); E.neon([(a[0], a[1], 12), ((a[0] + a[2]) / 2, (a[1] + a[3]) / 2, 9), (a[2], a[3], 13)], E.CIEPLA, .3, 3)


BOKIEM = ('bukszpryt',)                              # na planszy sylwetek pokazane z boku, bo gest widać z profilu

# id: (funkcja, nazwa, zespół, rola, wymiary szer × głęb × wys, sylwetka, dół)
LISTA = {
    'wachlarz': (wachlarz, 'Kasyno „Wachlarz”', 'kasyna', 'dominanta', '1030 × 400 × 1500', 'dziewięć ostrych liści z jednego zawiasu, jak pióropusz'),
    'lodzik': (lodzik, 'Kasyno „Łodzik”', 'kasyna', 'dominanta', '500 × 250 × 540', 'spirala muszli łodzika stojąca w wodzie'),
    'wir': (wir, 'Pałac gier „Wir”', 'kasyna', 'dominanta', '600 × 590 × 910', 'wstęga zwinięta w sprężynę wokół pustego środka'),
    'zagiel': (zagiel, 'Hotel „Grot i Fok”', 'hotele', 'dominanta', '720 × 270 × 1170', 'dwa żagle na wygiętym maszcie, między nimi szczelina nieba'),
    'perla': (perla, 'Hotel „Perła”', 'hotele', 'dominanta', '500 × 490 × 560', 'dwa płatki muszli, w rozchyleniu świecąca kula'),
    'kaskada': (kaskada, 'Hotel „Kaskada”', 'hotele', 'dominanta', '840 × 370 × 460', 'dwie otwarte dłonie tarasów, między nimi wodospad'),
    'fala': (fala, 'Apartamentowiec „Fala”', 'hotele', 'powtarzalny', '110 × 90 × 290–640', 'skręcony słup falujących stropów'),
    'lisc': (lisc, 'Willa „Liść”', 'hotele', 'powtarzalny', '54 × 46 × 17', 'dach jak wygięty liść nad basenem'),
    'krople': (krople, 'Domki „Krople”', 'hotele', 'powtarzalny', '290 × 120 × 12', 'łuk pomostu z dwunastoma kroplami'),
    'manta': (manta, 'Terminal „Manta”', 'nabrzeze', 'dominanta', '1400 × 570 × 625', 'jeden płat dachu z uniesionymi końcami i pionowy statecznik'),
    'bukszpryt': (bukszpryt, 'Klub mariny „Bukszpryt”', 'nabrzeze', 'dominanta', '660 × 360 × 185', 'wspornik uniesiony nad wodę i trzy muszle dachu'),
    'oko': (oko, 'Molo z kołem „Oko”', 'nabrzeze', 'dominanta', '650 × 880 × 665', 'sama obręcz bez piasty i szprych'),
    'grzywacz': (grzywacz, 'Opera „Grzywacz”', 'nabrzeze', 'dominanta', '540 × 400 × 390', 'jedna załamująca się fala'),
    'meduza': (meduza, 'Aquapark „Meduza”', 'nabrzeze', 'dominanta', '480 × 460 × 345', 'przezroczysty dzwon i kręte ramiona zjeżdżalni'),
    'cien': (cien, 'Wieża „Cień”', 'polswiatek', 'dominanta', '280 × 130 × 1040', 'ciemny hak z talerzem lądowiska, 280 m korzenia pod bulwarem'),
    'stepka': (stepka, 'Klub „Stępka”', 'polswiatek', 'dominanta', '430 × 200 × 270', 'dziób starego okrętu sterczący z doku'),
    'podszewka': (podszewki, 'Dolne miasto „Podszewka”', 'polswiatek', 'powtarzalny', '236,5 × 130 × 132', 'trzy poziomy arkad pod bulwarem, obrośnięte dobudówkami'),
    'skrytka': (skrytki, 'Magazyny „Skrytka”', 'polswiatek', 'powtarzalny', '234 × 195 × 56', 'trzy łukowe nawy, jedna z bramą wodną'),
    'siec': (siec, 'Targ nocny „Sieć”', 'polswiatek', 'powtarzalny', '175 × 165 × 107', 'sieci rozpięte na masztach nad straganami'),
}


def modul(id_):
    """Bryła jako moduł budynku dla studia (`budynek=bryla:<id>`)."""
    f, nazwa, zesp, rola, _, _ = LISTA[id_]; m = types.SimpleNamespace(); m.OPIS = dict(nazwa=nazwa + ' (bryła wstępna)', zespol=zesp, rola=rola, teren='dol' if id_ == 'podszewka' else 'woda' if id_ in ('lodzik', 'oko', 'krople') else 'taras', przod=260.0, promien=420.0)
    def zbuduj(teren='taras', **_): f(); return [E.czesc('Bryła · ' + nazwa)] + E.zamknij_ekrany()
    m.zbuduj = zbuduj; return m


# Orientacyjny zestaw dla kadru „miasto”: (id, x, metry w głąb lądu od brzegu — ujemne w wodzie, obrót °). Prawdziwy plan robi układ miasta.
ZESTAW = (('wachlarz', 1500, 520, 0), ('zagiel', -1150, -330, 0), ('wir', 2700, 620, 0), ('lodzik', 820, -560, 0), ('perla', -330, 240, 0), ('manta', 4100, 330, 0), ('oko', 2350, -760, 28), ('grzywacz', -2050, 330, 0), ('meduza', -2850, 420, 0), ('kaskada', 460, 1450, 0), ('cien', -1500, 1000, 0),
          ('fala', -700, 900, 0), ('fala', 950, 950, 0), ('fala', 2150, 1300, 0), ('fala', -2500, 1250, 0), ('bukszpryt', -3700, 190, 0))


def zajete(t):
    """Miejsca zestawu (x, y, promień), żeby zwykła zabudowa ich nie zastawiała."""
    return np.array([(x, float(t.linia(x)) - v, 720.0 if id_ == 'manta' else 430.0) for id_, x, v, _ in ZESTAW])


def miasto(t, bez=''):
    wyn = []
    for i, (id_, x, v, kat) in enumerate(ZESTAW):
        if id_ in bez: continue
        y = float(t.linia(x)) - v; z = float(t.ziemia(x, v)) if v > 0 else 0.0
        with N.obrot_z(x, y, z, -rad(kat)): LISTA[id_][0]()
        wyn.append(E.czesc(f'Miasto · {id_} {i}'))
        for e in E.EKRANY: c, s = math.cos(rad(kat)), math.sin(rad(kat)); q = e['v']; e['v'] = np.stack([q[:, 0] * c - q[:, 1] * s + x, q[:, 0] * s + q[:, 1] * c + y, q[:, 2] + z], 1)
        wyn += E.zamknij_ekrany()
    return wyn
