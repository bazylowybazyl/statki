# PRZĘSŁO „STRUNY”. Jeden przekrój klingi w trzech wielkościach: tępy, ciężki obuch zwrócony do kosmosu (tam pcha siła
# odśrodkowa), ostrze do planety. Z obucha co przęsło wyrasta płetwa: przechodzi pod pasem zewnętrznym i podnosi się jak maszt.
# Od niej do szyny oporowej biegną naciągi (belka podprężona: płetwa ściskana, naciągi rozciągane), a po jej czubkach ciągła
# cięciwa, która niesie prąd i naciąg całego toru. Osie: y — od osi kanału, z — od osi lotu.
import math
import numpy as np
import warsztat as w
import rzezba as R
from rzezba import K, V3

L = 1892.0
KOSC, PORC, TYT, GRA, MOS, SAT = w.bone, w.porcelain, w.titan, w.graphite, w.brass, w.champagne
SZKLO = w.szklo_ogrodu                                # ciemne, polerowane wstawki: odbijają planetę i Słońce
CIEMNY = w.nowy_kolor('Struna • cień', (.018, .024, .031))
GLEBIA = w.nowy_kolor('Struna • głębia', (.045, .058, .072))
POKLAD = w.nowy_kolor('Struna • pokład', (.105, .128, .150))
NITKA = w.nowy_kolor('Struna • nitka', (1.0, .56, .20), .81)
JALOWY = w.nowy_kolor('Struna • cewka jałowa', (.012, .10, .135), 1.0)
RAMIE = w.nowy_kolor('Struna • ramię', (.29, .285, .262))         # wsporniki ciemniejsze od pasów: z daleka nie zlewają się z nimi w biały dywan
OKNO = w.nowy_kolor('Struna • okno', (1.0, .66, .34), .61)
LAMPKA = w.nowy_kolor('Struna • światło czubka', (.45, .90, 1.0), .85)

Y_WEWN, Y_ZEWN = -1550.0, 1550.0
CEWKI = {}                                           # nazwa → (y środka, z dna szczeliny, szerokość) — po nich biegnie fala


# ── Przekroje ──
# Bryłę niosą płaskie fasety i ostre załamania, nie obłości: jasna skóra tylko z wierzchu, spód ciemny, więc klinga wygląda na
# cienką. Szkło na poziomych polach to polerowana czerń, w której odbija się planeta. Na samym ostrzu biegnie mosiężna krawędź.
def _biel(n, z, ton=.03): return R.panele(PORC, n, ton, 1.3, w.graphite, z)
def _spod(n, z): return R.panele(GLEBIA, n, .22, 2.0, CIEMNY, z)


def galeria(y, z, dy, dz, ile, wys=8.4, plyta=2.6):
    """Galeria obsługi w obuchu: przeszklone kondygnacje między wysuniętymi stropami. (dy, dz) — bieg ściany w dół."""
    d = V3(dy, dz) / math.hypot(dy, dz); n = V3(-d[1], d[0]); n = n if n[0] > 0 else -n; p = V3(y, z); wyn = []
    for i in range(ile):
        a, b = p + d * i * (wys + plyta), p + d * (i * (wys + plyta) + wys)
        wyn += [(*(a - n * 5), 0, w.glazing), (*(b - n * 5), 0, KOSC), (*b, 0, KOSC), (*(b + d * plyta), 0, GRA)]
    return wyn


def profil_glowny(dno=None):
    """Klinga pasa głównego: ostrze y −452, obuch y +524. `dno` — w tunelu brzuch jest ścięty i leży na podłodze."""
    CEWKI['L'] = (-229.0, -506.0, 44.0); CEWKI['P'] = (252.0, -516.0, 78.0); S = w.glazing
    gora = [(-452, -601, 0, MOS), (-446, -594, 0, _biel(12, 5)), (-352, -515, 0, GRA), (-349, -517, 0, GRA), (-344, -508, 0, _biel(12, 15)), (-262, -473, 0, MOS), (-256, -471, 0, GRA),
            (-251, -506, 0, CIEMNY), (-207, -506, 0, GRA), (-202, -471, 0, MOS), (-197, -470, 0, S), (-176, -469, 0, TYT), (-168, -469, 0, S), (-104, -466, 0, MOS), (-101, -466, 0, S), (-74, -466, 0, TYT),
            (-62, -471, 0, CIEMNY), (-44, -524, 0, GLEBIA), (44, -524, 0, CIEMNY), (62, -471, 0, TYT), (74, -466, 0, S), (101, -466, 0, MOS), (104, -466, 0, S), (176, -469, 0, TYT), (184, -469, 0, S),
            (205, -470, 0, MOS), (210, -471, 0, GRA), (213, -516, 0, CIEMNY), (291, -516, 0, GRA), (294, -471, 0, MOS), (300, -470, 0, _biel(12, 16)), (352, -473, 0, GRA)]
    if dno is not None:
        return R.obrys(gora + [(354, -476, 0, GRA), (358, -474, 0, _biel(12, 6)), (470, -520, 0, MOS), (474, -524, 0, GRA), (500, dno, 0, GRA), (-490, dno, 0, GRA)])
    return R.obrys(gora + [(354, -476, 0, NITKA), (360, -477, 0, GRA), (362, -474, 0, _biel(12, 6)), (446, -510, 0, _biel(12, 17)), (484.6, -573, 0, GRA), (483, -578, 0, GRA), (489, -580, 0, _biel(12, 29)), (508, -612, 0, MOS), (510, -616, 0, GRA)] + galeria(511, -620, 12, -60, 5)
                   + [(524, -678, 0, GRA), (527, -682, 0, _biel(12, 18)), (520, -716, 0, _spod(12, 7)), (462, -806, 0, _spod(12, 8)), (330, -846, 120, _spod(12, 9)), (120, -770, 200, _spod(12, 10)), (-120, -676, 200, _spod(12, 11))])


def profil_wewn():
    """Lekka struna od strony planety: 240 m szerokości, jedna szczelina."""
    y = Y_WEWN; CEWKI['W'] = (y, -297.0, 42.0)
    return R.obrys([(y - 118, -322, 0, MOS), (y - 114, -317, 0, _biel(10, 8)), (y - 66, -277, 0, GRA), (y - 64, -278, 0, GRA), (y - 60, -273, 0, _biel(10, 18)), (y - 28, -264, 0, MOS), (y - 24, -263, 0, GRA), (y - 21, -297, 0, CIEMNY),
                    (y + 21, -297, 0, GRA), (y + 24, -263, 0, MOS), (y + 28, -264, 0, w.glazing), (y + 60, -266, 0, MOS), (y + 63, -266, 0, _biel(10, 19)), (y + 112, -302, 0, GRA), (y + 109, -306, 0, NITKA), (y + 110, -311, 0, GRA), (y + 116, -312, 0, _biel(10, 20)),
                    (y + 122, -338, 0, _spod(8, 9)), (y + 92, -386, 0, _spod(8, 21)), (y - 6, -360, 90, _spod(8, 22))])


def profil_zewn():
    """Cięższa klinga od strony kosmosu; jej obuch to szyna oporowa, w której kotwią się naciągi."""
    y = Y_ZEWN; CEWKI['Z'] = (y, -298.0, 46.0); S = w.glazing
    return R.obrys([(y - 134, -330, 0, MOS), (y - 130, -325, 0, _biel(10, 10)), (y - 78, -280, 0, GRA), (y - 76, -281, 0, GRA), (y - 72, -276, 0, _biel(10, 23)), (y - 31, -265, 0, MOS), (y - 26, -264, 0, GRA), (y - 23, -298, 0, CIEMNY),
                    (y + 23, -298, 0, GRA), (y + 26, -264, 0, MOS), (y + 31, -265, 0, _biel(10, 24)), (y + 92, -270, 0, MOS), (y + 96, -271, 0, S), (y + 150, -286, 0, TYT), (y + 160, -289, 0, S), (y + 252, -300, 0, GRA), (y + 290, -296, 0, CIEMNY),
                    (y + 299, -268, 0, NITKA), (y + 302, -259, 0, CIEMNY), (y + 304, -252, 0, _biel(12, 11)), (y + 312.5, -220, 0, GRA), (y + 316, -217, 0, GRA), (y + 314.6, -212, 0, _biel(12, 30)), (y + 338, -124, 0, _biel(12, 25)), (y + 352, -112, 0, MOS), (y + 358, -112, 0, _biel(12, 26)), (y + 392, -166, 0, _biel(12, 27)), (y + 414, -262, 0, GRA)]
                   + galeria(y + 415, -266, 4, -60, 4) + [(y + 420, -314, 0, GRA), (y + 424, -318, 0, _biel(12, 28)), (y + 418, -352, 0, _spod(8, 12)), (y + 352, -432, 0, _spod(8, 13)), (y + 200, -428, 60, _spod(8, 14)), (y + 40, -372, 100, _spod(8, 15))])


# ── Wnętrze szczelin: cewki, prąd, pomosty ──
def cewki(nazwa, n, wys, rzedy=(-1, 1)):
    """Szczelina silnika liniowego: na dnie szyna prądowa (tli się, dopóki nie nadjedzie platforma), nad nią pary uzwojeń
    w miedzianych jarzmach, co szósta para z mosiężnym mostkiem."""
    y, z, sz = CEWKI[nazwa]; k = L / n
    R.dodaj([(-946, y - sz * .07, z + 1.2), (946, y - sz * .07, z + 1.2), (946, y + sz * .07, z + 1.2), (-946, y + sz * .07, z + 1.2)], [(0, 1, 2, 3)], K(JALOWY))
    v, f, c = [], [], []; a, b = k * .37, sz * .155
    for i in range(n):
        x = -946 + (i + .5) * k
        for s in rzedy:
            yy = y + s * sz * .325; o = len(v); h = wys
            v += [(x - a, yy - b, z), (x + a, yy - b, z), (x + a, yy + b, z), (x - a, yy + b, z), (x - a * .8, yy - b * .7, z + h), (x + a * .8, yy - b * .7, z + h), (x + a * .8, yy + b * .7, z + h), (x - a * .8, yy + b * .7, z + h)]
            f += [(o, o + 1, o + 5, o + 4), (o + 1, o + 2, o + 6, o + 5), (o + 2, o + 3, o + 7, o + 6), (o + 3, o, o + 4, o + 7), (o + 4, o + 5, o + 6, o + 7)]; c += [K(GRA)] * 4 + [K(w.patina, 1.5) if i % 6 else K(MOS, .8)]
    R.dodaj(v, f, c, None, 20)


def rowek_glowny():
    """Środkowy rów klingi: dwa przewody nadprzewodzące, między nimi jedna ciągła nitka światła — „struna” pasa głównego."""
    a = np.linspace(0, 2 * math.pi, 9)[:-1]
    for y in (-25, 25): R.wyciag(np.stack([y + 9 * np.cos(a), -510 + 9 * np.sin(a)], 1), [TYT] * 8, kat=60)
    R.wyciag(*R.obrys([(-6, -522, 0, GRA), (6, -522, 0, GRA), (3.4, -494, 0, NITKA), (-3.4, -494, 0, GRA)]))
    for i in range(24):
        x = -946 + (i + .5) * L / 24; R.pudlo(x, 0, -524, 6, 86, 18, GRA, 3, False)
        for y in (-25, 25): R.pudlo(x, y, -506, 9, 22, 7, MOS if i % 4 == 0 else GRA, 2, False)


def mikro_poklad():
    """Drobiazg, który daje skalę, zebrany wzdłuż szczelin: pomosty z poręczą, włazy serwisowe, kraty."""
    for y, z, zn in ((-176, -468.5, 1), (184, -468.5, -1), (Y_ZEWN + 160, -288.5, 1)):
        P = 60
        for yy in (y, y + zn * 5):
            R.dodaj([(-946, yy, z + 2.3), (946, yy, z + 2.3), (946, yy, z + 2.9), (-946, yy, z + 2.9)], [(0, 1, 2, 3)], K(SAT))
        for i in range(P): x = -946 + (i + .5) * L / P; R.dodaj([(x - .5, y, z), (x + .5, y, z), (x + .5, y, z + 2.4), (x - .5, y, z + 2.4)], [(0, 1, 2, 3)], K(SAT))
    for i in range(12):                                                      # długie pokrywy kanałów serwisowych, co drugi arkusz po innej stronie
        x = -946 + (i + .5) * L / 12; y = -138 if i % 2 else 142
        R.pudlo(x, y, -468.2, 96, 13, 2.2, TYT, .8, False); R.pudlo(x, y, -468.2, 92, 9.5, 2.9, CIEMNY, .5, False)
        for d in (-52, 52): R.pudlo(x + d, y, -468.2, 3.4, 9, 3.4, MOS, .5, False)


def mikro_burty():
    """Skrzynki przyłączy przy szczelinach, okna galerii na spodzie i burcie od planety, poręcz i drabinki na szynie oporowej."""
    los = np.random.default_rng(14)
    for i in range(48):
        x = -946 + (i + .5) * L / 48
        for y, zn in ((-192, 1), (199, -1)): R.pudlo(x, y, -470, 9 if i % 4 else 17, 4.6, 3.2 if i % 4 else 4.4, GRA if i % 4 else TYT, .6, False)
    xs = np.linspace(-940, 940, 135)
    R.okna(np.stack([xs, np.full(135, 40.0), np.full(135, -740.6)], 1), (0, -.93, .37), los, 2.6, .5, .42, -.8); R.okna(np.stack([xs, np.full(135, 60.0), np.full(135, -748.0)], 1), (0, -.93, .37), los, 2.6, .5, .42, -.8)
    y, z = Y_ZEWN + 339.5, -124.5
    for h in (3.0, 5.0): R.dodaj([(-946, y, z + h), (946, y, z + h), (946, y, z + h + .7), (-946, y, z + h + .7)], [(0, 1, 2, 3)], K(SAT))
    for i in range(86): x = -946 + (i + .5) * L / 86; R.dodaj([(x - .4, y, z), (x + .4, y, z), (x + .4, y, z + 5.4), (x - .4, y, z + 5.4)], [(0, 1, 2, 3)], K(SAT))


def wozek(x, y, z, dl=34, m=PORC):
    """Wózek obsługi na szynie obucha."""
    R.pudlo(x, y, z, dl, dl * .36, dl * .20, m, dl * .06); R.pudlo(x + dl * .08, y, z + dl * .19, dl * .6, dl * .30, dl * .10, w.soft, dl * .02); R.pudlo(x, y, z + dl * .28, dl * .7, dl * .33, dl * .05, m, dl * .03)


# ── Płetwa, naciągi, cięciwa ──
PL_YZ = ((250, -770), (560, -796), (980, -762), (1380, -640), (1760, -512), (2070, -340), (2330, -70), (2540, 290), (2690, 690), (2790, 1090))
PL_X = (-190, -185, -160, -110, -40, 40, 130, 236, 350, 470)
PL_CI = (1020, 620, 440, 390, 400, 400, 356, 276, 166, 26)
PL_GR = (110, 92, 78, 74, 92, 98, 84, 60, 34, 6)


def pletwa_geom(n, wys=1.0, dx=0.0):
    C = np.stack([np.array(PL_X, float) + dx, *np.array(PL_YZ, float).T], 1)
    if wys != 1.0: C[5:, 2] = -340 + (C[5:, 2] + 340) * wys
    t = np.linspace(0, 1, n + 1); C = R.krzywa(C, n); s = np.linspace(0, 1, len(PL_CI))
    return C, R.wart(s, PL_CI, t), R.wart(s, PL_GR, t)


# Przekrój ostrza: płaski grzbiet, fazy do ostrych krawędzi, w grzbiecie rowek z nitką światła. Numery pól niżej w `BARWY`.
OSTRZE_U = np.array((-.50, -.485, -.30, -.175, -.165, -.145, -.135, .30, .485, .50, .27, .05, -.02, -.28))
OSTRZE_V = np.array((.00, .06, .46, .50, .42, .42, .50, .46, .06, .00, -.50, -.50, -.50, -.50))
FAZA_N, FAZA_S, GRZBIET = (1,), (7,), (2, 6)          # natarcie, spływ, grzbiet; 0 i 8 — mosiężna krawędź, 3–5 rowek, 9–13 spód


def ostrze(C, ci, gr, swiatlo, okna, spod=GLEBIA, odbij=1, kat=16, wierzch=PORC):
    """Ostrze wzdłuż krzywej: grzbiet do toru. `swiatlo`, `okna` — zakresy (od, do) wzdłuż krzywej 0…1."""
    n = len(C) - 1; T, U, N = R.osie(C)
    if N[n // 2] @ V3(0, -1, 1) < 0: N = -N
    rnd = np.random.default_rng(5); ton = 1 + .035 * (rnd.random(n) * 2 - 1)
    def barwa(i, j):
        t = i / n
        if j in (0, 8): return K(MOS, .9)
        if j == 4: return K(NITKA) if swiatlo and swiatlo[0] < t < swiatlo[1] else K(CIEMNY)
        if j in (3, 5): return K(GRA)
        if j == 1: return K(wierzch, 1.05 * ton[i])
        if j == 7: return K(KOSC if wierzch is PORC else wierzch, ton[i])
        if j in GRZBIET: return K(wierzch, ton[i])
        if j == 11 and okna and okna[0] < t < okna[1]: return K(w.glazing)
        if j in (9, 13): return K(spod, 1.5)
        return K(KOSC, .82) if spod is KOSC else K(spod)
    R.loft(C, U, N, lambda i: np.stack([OSTRZE_U * ci[i] * odbij, OSTRZE_V * gr[i]], 1), barwa, kat=kat)
    return U, N


T_ROZ = .43                                          # w tym miejscu krzywej ramiona korzenia schodzą się w jedną płetwę


def korzen(wys=1.0, n=22):
    """Nasada płetwy: dwa ostrza od brzucha klingi, które schodzą się pod pasem zewnętrznym; w oku między nimi widać niebo."""
    t = np.linspace(0, 1, 101) * T_ROZ; C0, _, gr0 = pletwa_geom(400, wys); s = np.linspace(0, T_ROZ + .02, n + 1); C1 = np.stack([np.interp(s, np.linspace(0, 1, 401), C0[:, i]) for i in range(3)], 1); gr = np.interp(s, np.linspace(0, 1, 401), gr0)
    for zn in (-1, 1):
        C = C1.copy(); od = R.wart((0, .10, .22, .34, T_ROZ, 1), (262, 206, 170, 132, 100, 100), s); ci = R.wart((0, .10, .22, .34, T_ROZ, 1), (360, 270, 206, 186, 199, 199), s); C[:, 0] += zn * od
        ostrze(C, ci, gr * .94, None, None, GLEBIA, odbij=-zn, wierzch=RAMIE)


def detal_pletwy(C, ci, gr, U, N, od=.06, do=.62, ziarno=3, kier=1):
    """Skala na płetwie: szwy arkuszy co ok. 100 m i kondygnacje mieszkalne załogi — rzędy pojedynczych okien w poprzek lica."""
    los = np.random.default_rng(ziarno); n = len(C) - 1; dl = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(C, axis=0), axis=1))])
    pkt = lambda s, u, h: np.array([np.interp(s, dl, (C[:, i] + U[:, i] * u * ci + N[:, i] * (.5 * gr + h))) for i in range(3)])
    for s in np.arange(70.0, dl[-1] - 60, 104.0):
        for a, b in ((-.292, -.18), (-.13, .292)): p = [pkt(s + e, u, .7) for e, u in ((-.8, a), (-.8, b), (.8, b), (.8, a))]; R.dodaj(p, [(0, 1, 2, 3)], K(CIEMNY))
    for grupa in (od + (do - od) * .52, od + (do - od) * .95):               # dwa pokłady załogi po sześć kondygnacji; okna w ciemnych pasach, żeby w Słońcu nie wyglądały jak rdza
        for r in range(6):
            s = grupa * dl[-1] + r * 10.0; c = float(np.interp(s, dl, ci)); i = min(n - 1, int(np.searchsorted(dl, s))); T = (C[i + 1] - C[i]) / np.linalg.norm(C[i + 1] - C[i]); a, b = -.112, (.285, .285, .27, .285, .24, .27)[r]; ile = int((b - a) * abs(c) / 7.0)
            if ile < 3: continue
            R.dodaj([pkt(s - 2.4, a, .7), pkt(s - 2.4, b, .7), pkt(s + 2.4, b, .7), pkt(s + 2.4, a, .7)], [(0, 1, 2, 3)], K(CIEMNY))
            R.okna(np.array([pkt(s, u, 1.1) for u in np.linspace(a + .008, b - .004, ile + 1)]), T, los, 2.6, .62, .72, .3 * kier, OKNO)


def pletwa(n=36):
    korzen(); C, ci, gr = pletwa_geom(400); s = np.concatenate([[T_ROZ - .035], np.linspace(T_ROZ, 1, n)]); i = np.round(s * 400).astype(int); C, ci, gr = C[i], ci[i], gr[i]; ci[0] *= .2
    U, N = ostrze(C, ci, gr, (.06, 1.1), (.18, .70), KOSC)
    detal_pletwy(C, ci, gr, U, N)
    return C, ci, gr, U, N


def kotew(d, kier, r):
    """Zakotwienie naciągu: gniazdo, mosiężna nakrętka, tłumik drgań."""
    R.toczenie(d - V3(0, 0, 3), kier, [(0, r * 2.3, GRA), (r * 3, r * 2.3, GRA), (r * 3.2, r * 1.9, MOS), (r * 5, r * 1.9, MOS), (r * 5.2, r * 1.5, GRA), (r * 13, r * 1.05, GRA)], GRA, 8)


def naciagi(C, ci, U, ile=14):
    """Harfa: od krawędzi natarcia płetwy w dół do szyny oporowej, i podwójny odciąg do przodu."""
    n = len(C) - 1; y0, z0 = Y_ZEWN + 355, -112
    for k in range(ile):
        q = k / (ile - 1); s = (.235 + .745 * q ** .94) * n; i = int(s); f = s - i; g = (C[i] - U[i] * ci[i] * .485) * (1 - f) + (C[i + 1] - U[i + 1] * ci[i + 1] * .485) * f if i < n else C[n]
        d = V3(-262 - 650 * q, y0, z0); R.rura([d, g], 3.7, SAT, 5, (False, False)); kotew(d, g - d, 4)
    g = C[-3] + U[-3] * ci[-3] * .4
    for s in (-1, 1):
        d = V3(905, y0 + s * 8, z0); R.rura([d, g + V3(0, s * 2.5, 0)], 4.6, SAT, 6, (False, False)); kotew(d, g - d, 5)


ZWIS = 64.0
def cieciwa(C, wezel=None):
    """Cięciwa po czubkach płetw: dwie ciemne liny nośne, a między nimi świecący rdzeń nadprzewodnika. Zwis między płetwami,
    na styku przęseł ta sama wysokość. `wezel` — bez siodła (w uchu igły cięciwa przechodzi przez stację)."""
    x0, y0, z0 = C[-1] + V3(0, 0, -14); u = lambda x: ((x - x0) / L) % 1 if abs((x - x0) % L) > 1e-6 else 0.0
    for xs in (np.linspace(-946, x0, 15), np.linspace(x0, 946, 8)):
        for dy, dz, r, m, k in ((-7, 0, 5.2, GRA, 6), (7, 0, 5.2, GRA, 6), (0, 4, 3.6, NITKA, 6)):
            a = 2 * math.pi * (np.arange(k) + .5) / k; P = np.array([[(x, y0 + dy + r * math.cos(q), z0 + dz - ZWIS * 4 * u(x) * (1 - u(x)) + r * math.sin(q)) for q in a] for x in xs]); R.siec(P, K(m), zv=True, kat=70, odwroc=True)
    for i in range(12):                                                      # klamry spinające liny
        x = -946 + (i + .5) * L / 12; z = z0 - ZWIS * 4 * u(x) * (1 - u(x)); R.pudlo(x, y0, z - 6, 9, 27, 9, MOS, 2)
    if wezel is None:                                                        # siodło: smukłe wrzeciono na czubku, z jednym pierścieniem światła
        R.toczenie(C[-1] + V3(-96, 0, -14), (1, 0, 0), [(0, 7, PORC), (30, 14, PORC), (62, 18.5, PORC), (84, 19.5, GRA), (86, 18, LAMPKA), (93, 18, GRA), (95, 19.5, PORC), (118, 18.5, PORC), (160, 13, PORC), (196, 7, PORC)], PORC, 14, 30)


# ── Wspornik pasa wewnętrznego ──
WS_YZ = ((-70, -716), (-420, -742), (-820, -700), (-1180, -556), (-1420, -434), (-1560, -374))


def wspornik(n=24):
    """Widelec z dwóch ostrzy od brzucha klingi do struny od strony planety; razem z nią zamyka smukłe oko, przez które widać planetę."""
    t = np.linspace(0, 1, n + 1); s = np.linspace(0, 1, 6)
    for zn in (-1, 1):
        x = zn * R.wart((0, .20, .6, 1), (70, 74, 260, 380), t) - 90; yz = R.krzywa(np.array(WS_YZ, float), n); C = np.concatenate([x[:, None], yz], 1)
        T, U, N = R.osie(C); ci = R.wart(s, (300, 150, 92, 70, 78, 150), t); gr = R.wart(s, (72, 54, 38, 28, 24, 18), t)
        if N[n // 2][2] < 0: N = -N
        uu = np.array((-.5, -.47, -.24, .24, .47, .5, .2, -.2)) * zn; vv = np.array((0, .1, .5, .5, .1, 0, -.5, -.5))
        R.loft(C, U, N, lambda i: np.stack([uu * ci[i], vv * gr[i]], 1), lambda i, j: K(MOS, .85) if j in (0, 4) else K(RAMIE) if j < 4 else K(GLEBIA, 1.3), kat=16)


# ── Ucho igły: przęsło wyróżnione ──
def ucho(n=46):
    """Stacja zasilania: płetwa rozdziela się na dwa ostrza, które schodzą się w czubku, a przez powstałe oko przechodzi cięciwa."""
    korzen(1.36); C0, ci, gr = pletwa_geom(400, 1.36); s = np.linspace(T_ROZ - .01, 1, n + 1); i = np.round(s * 400).astype(int); C0, ci, gr = C0[i], ci[i], gr[i]
    u = np.linspace(0, 1, n + 1); odch = 330 * np.sin(np.clip(u, 0, 1) ** .9 * math.pi) ** .85; odch = np.maximum(odch, 100 * (1 - u / .12)); k = np.clip(u / .2, 0, 1)
    for zn in (-1, 1):
        C = C0.copy(); C[:, 0] += zn * odch; c2 = np.maximum(20, 199 * (1 - k) + ci * .42 * k); g2 = gr * (1 + .20 * k) + np.clip((u - .6) / .4, 0, 1) * 10
        U, N = ostrze(C, c2, g2, (.04, 1.1), (.10, .86), KOSC, odbij=-zn); detal_pletwy(C, c2 * -zn, g2, U, N, .06, .80, 5 + zn, -zn)
    return C0, u, odch


def stacja(C, t, odch, Cz):
    """Węzeł w uchu igły: cięciwa wchodzi w dławik, a prąd spływa pięcioma strunami do szyny oporowej."""
    x0, y0, z0 = Cz[-1] + V3(0, 0, -14); i = int(np.argmin(np.abs(C[:, 2] - z0))); xc = C[i][0]; yc = C[i][1]; hx = odch[i]; u = ((xc - x0) / L) % 1; z = z0 - ZWIS * 4 * u * (1 - u); y = y0
    R.toczenie((xc - 210, y, z), (1, 0, 0), [(0, 10, GRA), (18, 24, MOS), (22, 25, PORC), (90, 48, PORC), (128, 54, MOS), (132, 54, GRA), (134, 46, LAMPKA), (154, 46, GRA), (156, 56, PORC), (190, 58, GRA), (192, 50, LAMPKA), (228, 50, GRA),
                                             (230, 58, PORC), (264, 56, GRA), (266, 46, LAMPKA), (286, 46, GRA), (288, 54, MOS), (292, 54, PORC), (330, 48, PORC), (398, 25, MOS), (402, 24, GRA), (420, 10, GRA)], PORC, 24, 28)
    for zn in (-1, 1):                                                       # ramiona dławika do obu ostrzy
        a, b = V3(xc + zn * 60, y, z), V3(xc + zn * (hx + 12), yc - 4, z)
        for d in (-26, 26): R.rura([a + V3(0, 0, d), (a + b) / 2 + V3(0, 0, d * .7), b + V3(0, 0, d * .5)], 6.5, SAT, 6)
    # pokłady stacji: trzy przeszklone kładki między ostrzami, niżej w oku
    for q, dz in ((.27, 0), (.36, 0), (.45, 0)):
        k = int(q * len(t)); a = odch[k] - 6; yy, zz = C[k][1], C[k][2]; h = 11.0
        R.pudlo(C[k][0], yy, zz - h / 2 - 3, a * 2, 44, 3, PORC, 0); R.pudlo(C[k][0], yy, zz - h / 2, a * 2, 36, h, w.glazing, 0); R.pudlo(C[k][0], yy, zz + h / 2, a * 2, 46, 4, PORC, 2)
        R.pudlo(C[k][0], yy - 22.5, zz + h / 2 + 1, a * 1.96, 1.6, 1.6, w.strip, 0)
    for k in range(5):
        dx = (k - 2); R.rura([(xc + dx * 38, y - 20, z - 48), (C[8][0] + dx * 105, Y_ZEWN + 355, -112)], 4.2, NITKA if k % 2 == 0 else SAT, 5, (False, False)); kotew(V3(C[8][0] + dx * 105, Y_ZEWN + 355, -112), V3(0, .5, 1), 5)
    R.toczenie(C[-1] + V3(-2, 0, -10), (.12, .10, 1), [(0, 10, GRA), (30, 8, MOS), (34, 6, LAMPKA), (52, 5, GRA), (54, 2.4, GRA), (150, .8, GRA)], GRA, 8)


def przeslo(wyroznione=False):
    R.wyciag(*profil_glowny(), kat=15); R.wyciag(*profil_wewn(), kat=15); R.wyciag(*profil_zewn(), kat=15)
    cewki('L', 72, 20); cewki('P', 72, 24); cewki('W', 72, 17); cewki('Z', 72, 17); rowek_glowny(); mikro_poklad(); mikro_burty(); wspornik()
    wozek(-512, 420, -502, 30); wozek(388, Y_ZEWN + 355, -112, 24); wozek(210, Y_WEWN + 88, -290, 18)
    if not wyroznione:
        C, ci, gr, U, N = pletwa(); naciagi(C, ci, U); cieciwa(C)
        return R.czesc('Struna · przęsło', 'przeslo')
    C, t, odch = ucho(); Cz, *_ = pletwa_geom(400); cieciwa(Cz, True); stacja(C, t, odch, Cz)
    return R.czesc('Struna · ucho igły', 'wyroznione')
