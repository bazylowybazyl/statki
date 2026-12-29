# ROBOTY MIASTA — KONTENER 6,06 × 2,44 × 2,59 m: ten sam, który nosi Dźwigowy, a na budowie sam się otwiera. Składa się z ramy (podłoga, słupy, krótkie ściany) i dwóch boków. Bok to długa
# ściana z połową dachu: dach staje pionowo, składa się na zewnątrz ściany, a potem ściana kładzie się i robi z siebie pomost. Każdy bok jest osobnym modelem z własną fazą, bo przy domu
# jedna ściana musi zostać pionowo. Wnętrze jest puste: okna, balustrady i urządzenia układa budowa. Zamknięty w jednej bryle (`k_zlozony`) ma mech pod sobą i stoi na placach.
import numpy as np
from siatka import A, PI
from sdf import napis, obrot
from kosci import Kosc
from elementy import *

DL, SZ, WY = 6.06, 2.44, 2.59                                            # długość, szerokość, wysokość
PODL = .17                                                               # podłoga wnętrza nad ziemią
ZAW_S = (0, 1.18, PODL)                                                  # zawias ściany przy podłodze
ZAW_D = (0, .045, WY - PODL + .012)                                      # zawias połówki dachu względem zawiasu ściany (na zewnętrznej krawędzi, więc połówka mieści się obok ściany)
XS, XD = 2.895, 2.855                                                    # pół długości ściany i dachu
X_, Y_, Z_ = (1, 0, 0), (0, 1, 0), (0, 0, 1)

# przykładowe wyposażenie (zestaw `zapas`, nie trafia do gry): (kość, x, y) na podłodze; kolejność to kolejność wydawania
KOL = [-2.45, -1.75, -1.05, -.35, .35, 1.05, 1.75, 2.45]
GRUPY = [(f'{n}{i + 1}', KOL[k + i // 2], .55 if i % 2 == 0 else -.55) for n, k, ile in (('okna', 0, 8), ('balustrady', 4, 4), ('pompa', 6, 2), ('szafa', 7, 2)) for i in range(ile)]
RODZAJE = dict(okna=((.56, 1.00, 1.86), 'Okna'), balustrady=((.52, 1.02, 1.16), 'Balustrady'), pompa=((.62, .98, 1.28), 'Pompa ciepła'), szafa=((.56, .92, 1.52), 'Szafa zasilania'))



# Wszystko poza napisami to zwykłe pudełka i paski: cienka blacha z pola odległości znika na średnim poziomie, a właśnie jego widać z kamery gry.

def _pr(K, m=1.0): return [.010, 0, 0][K.lod] * m                         # faza krawędzi


def _pola(K, c, Rm, U, V, mat):
    """Powierzchnia z linii `U` [(u, z)…] rozciągniętej po miejscach `V`. Światło otoczenia liczy się w wierzchołkach PO uproszczeniu siatki, a brzeg blachy tkwi pod ramą, gdzie jest ciemno: bez wierzchołków
    na środku cała ściana wychodziła czarna (próba w mieście 29.12). Uproszczenie skasowałoby je, bo leżą w płaszczyźnie, dlatego sąsiednie pola mają inny `ton` (0…3 z 255, niewidoczny):
    miejsce, w którym stykają się cztery różne pola, jest dla niego nietykalne."""
    with K.sk.wstaw(c, Rm):
        for t in range(4):
            Q = [[(u0, v0, z0), (u1, v0, z1), (u1, v1, z1), (u0, v1, z0)] for j, (v0, v1) in enumerate(zip(V, V[1:])) for i, ((u0, z0), (u1, z1)) in enumerate(zip(U, U[1:])) if i % 2 + 2 * (j % 2) == t]
            if Q: K.sk.kw(Q, mat, ton=t / 255)


def _brzegi(K, d, br=.12): return [-d / 2, d / 2] if K.lod == 2 else [-d / 2, -d / 2 + br, d / 2 - br, d / 2]


def plyta(K, c, Rm, du, dv, mat):
    """Gładka ściana `du` × `dv` w płaszczyźnie XY kawałka, przodem do +Z, z polami przy brzegach."""
    _pola(K, c, Rm, [(u, 0.0) for u in _brzegi(K, du)], _brzegi(K, dv), mat)


def przetloczenia(K, c, Rm, du, dv, krok, gl, mat='skora'):
    """Blacha trapezowa `du` × `dv` w płaszczyźnie XY kawałka, żebra wzdłuż V, grzbiety w zerze, a dołki `gl` głębiej. Z daleka zwykła płaszczyzna."""
    ile = max(1, round(du / krok)); p = du / ile
    if K.lod == 2: U = [(-du / 2, -gl / 2), (du / 2, -gl / 2)]
    else: U = [(-du / 2, -gl)] + [(-du / 2 + p * (i + u), z) for i in range(ile) for u, z in ((.17, -gl), (.33, 0.0), (.67, 0.0), (.83, -gl))] + [(du / 2, -gl)]
    _pola(K, c, Rm, U, _brzegi(K, dv), mat)


def napisP(K, tekst, wys, c, prawo, gr=.034, mat='farba', kier=1):
    """Napis wytłoczony na ścianie prostopadłej do Y: `kier` 1 czyta się od strony +Y."""
    if K.lod > 1: return
    g, sz = napis(tekst, wys); K.bryla(lambda p: np.maximum(g(-kier * (p[0] - c[0]), p[2] - c[2]), np.abs(p[1] - c[1]) - gr), mat, [max(.005, wys / 48), max(.0052, wys / 80)][K.lod], R=sz * .55 + .1, c=c, chowa=False)


def k_rama(K, wnetrze=True):
    """To, co stoi: podłoga z szynami, cztery słupy z zaczepami i krótkie ściany, z przodu drzwi. W środku pusto. Zero na ziemi pod środkiem."""
    l, a, b, h, s_ = K.lod, DL, SZ, WY, K.sk; f = _pr(K); C = 'kompozyt'
    for x in (-1, 1):
        for y in (-1, 1):
            s_.pudlo((x * (a / 2 - .05), y * (b / 2 - .05), h / 2), (.13, .13, h - .20), C, f)
            for z in (h - .080, .080):
                s_.pudlo((x * (a / 2 - .085), y * (b / 2 - .080), z), (.20, .19, .16), C, f)
                if l < 2: s_.pudlo((x * (a / 2 - .085), y * (b / 2 + .016), z), (.095, .003, .060), 'czern', 0); s_.pudlo((x * (a / 2 + .016), y * (b / 2 - .080), z), (.003, .080, .060), 'czern', 0)
            if l < 2: s_.pudlo((x * (a / 2 - .085), y * (b / 2 - .080), h + .001), (.11, .060, .002), 'czern', 0)
        s_.pudlo((x * (a / 2 - .035), 0, h - .065), (.10, b - .34, .13), C, f); s_.pudlo((x * (a / 2 - .035), 0, .085), (.10, b - .34, .15), C, f)
        # krótka ściana: pudło i przetłoczona blacha na zewnątrz
        s_.pudlo((x * (a / 2 - .070), 0, h / 2), (.035, b - .22, h - .24), 'skora', 0); przetloczenia(K, (x * (a / 2 - .014), 0, h / 2), np.stack([A(0, x, 0), A(0, 0, 1), A(x, 0, 0)], 1), b - .20, h - .26, .26, .032)
        if wnetrze: plyta(K, (x * (a / 2 - .0975), 0, h / 2), np.stack([A(0, -x, 0), A(0, 0, 1), A(-x, 0, 0)], 1), b - .22, h - .24, 'skora')
    for y in (-1, 1):
        s_.pudlo((0, y * (b / 2 - .075), .085), (a - .30, .10, .14), C, f)
        if l < 2: [s_.pudlo((x, y * (b / 2 - .024), .085), (.34, .004, .080), 'czern', 0) for x in (-.92, .92)]
    # podłoga: ciemna mata z rowkami
    s_.pudlo((0, 0, PODL - .035), (a - .16, b - .24, .05), 'grafit', 0)
    if wnetrze: plyta(K, (0, 0, PODL), np.eye(3), a - .16, b - .24, 'grafit')
    if l < 2 and wnetrze:
        # dwie szyny na wózki i uchwyty na pasy
        for y in (-.62, .62):
            s_.pudlo((0, y, PODL + .006), (a - .34, .070, .012), 'szczotka', 0); s_.pudlo((0, y, PODL + .0125), (a - .36, .022, .001), 'czern', 0)
        [s_.pudlo((x, y, PODL + .001), (.14, .10, .002), 'czern', 0) for x in (-2.4, -1.2, 0, 1.2, 2.4) for y in (-.95, .95)]
        # lampy wnętrza na krótkich ścianach
        for x in (-1, 1): s_.pudlo((x * (a / 2 - .110), 0, h - .20), (.03, 1.7, .05), 'klosz', .006 if l == 0 else 0, 'dzienne', 1.0)
    if l < 2:
        # drzwi z przodu: cztery rygle, klamki, szczelina
        s_.pudlo((a / 2 - .012, 0, h / 2), (.010, .018, h - .28), 'czern', 0)
        for y in (-.86, -.34, .34, .86):
            s_.walec((a / 2 + .035, y, .12), .020, h - .24, [14, 6][l], 'szczotka'); s_.pudlo((a / 2 + .055, y - .12 * np.sign(y), h * .45), (.02, .26, .045), 'szczotka', .006 if l == 0 else 0)
            for z in (h - .25, h / 2, .30): s_.pudlo((a / 2 + .030, y, z), (.05, .11, .05), 'szczotka', .006 if l == 0 else 0)


def k_sciana(K, wnetrze=True):
    """Długa ściana: na zewnątrz przetłoczona blacha z napisem, od środka jasny pomost z żółtym brzegiem. Zero w osi zawiasu przy podłodze, stoi w +Z."""
    l, s_ = K.lod, K.sk; H = WY - PODL - .010; f = _pr(K); C = 'kompozyt'
    for z, w in ((H - .065, .13), (.060, .12)): s_.pudlo((0, .003, z), (2 * XS, .074, w), C, f)
    for x in (-1, 1): s_.pudlo((x * (XS - .050), .003, H / 2), (.10, .074, H - .24), C, f)
    przetloczenia(K, (0, .036, H / 2), np.stack([A(-1, 0, 0), A(0, 0, 1), A(0, 1, 0)], 1), 2 * XS - .18, H - .23, .30, .034)
    if wnetrze:
        # od środka: pomost i żółty brzeg
        plyta(K, (0, -.041, H / 2), np.stack([A(1, 0, 0), A(0, 0, 1), A(0, -1, 0)], 1), 2 * XS - .20, H - .20, 'pancerzSzary')
        for z in (.050, H - .050): s_.pudlo((0, -.037, z), (2 * XS, .010, .100), 'barwny', 0)
        for x in (-1, 1): s_.pudlo((x * (XS - .050), -.037, H / 2), (.100, .010, H - .20), 'barwny', 0)
        if l < 2:
            for x in np.arange(-2.07, 2.1, .69): s_.pudlo((x, -.0415, H / 2), (.016, .002, H - .24), 'czern', 0)
            s_.pudlo((0, -.0415, H / 2), (2 * XS - .24, .002, .016), 'czern', 0)
            for x in (-2.41, -1.03, .35, 1.73):
                for z in (.52, H - .52): s_.pudlo((x, -.0425, z), (.22, .003, .15), 'czern', 0); s_.pudlo((x, -.050, z), (.13, .016, .030), 'chrom', .004 if l == 0 else 0)
    if l < 2:
        # zawiasy przy podłodze i u góry
        for x in np.arange(-2.52, 2.6, .72): s_.walec((x - .11, .012, .0), .030, .22, [14, 7][l], 'szczotka', 'x', .004); s_.walec((x - .13, ZAW_D[1], ZAW_D[2]), .021, .26, [12, 6][l], 'szczotka', 'x', .003)
        napisP(K, 'TERRA NOVA', .42, (0, .012, WY - 1.0 - PODL), 1); napisP(K, 'TNLU 214 077 4', .115, (-1.9, .012, WY - .42 - PODL), 1)


def k_dach(K, wnetrze=True):
    """Połówka dachu. Zero w osi zawiasu na górnej krawędzi ściany, leży w stronę −Y; po otwarciu wisi złożona na zewnątrz ściany."""
    l, s_ = K.lod, K.sk; w, g = SZ / 2 + .005 - .004, .070; z = -.012 - g / 2; f = _pr(K); C = 'kompozyt'
    for y, b in ((-.0425, .085), (-w + .035, .070)): s_.pudlo((0, y, z), (2 * XD, b, g), C, f)
    for x in (-1, 1): s_.pudlo((x * (XD - .0425), -w / 2, z), (.085, w - .15, g), C, f)
    przetloczenia(K, (0, -w / 2, z + g / 2 - .005), np.stack([A(1, 0, 0), A(0, 1, 0), A(0, 0, 1)], 1), 2 * XD - .15, w - .14, .30, .022)
    if wnetrze: s_.pudlo((0, -w / 2, z - g / 2 + .020), (2 * XD - .16, w - .14, .012), 'skora', 0); plyta(K, (0, -w / 2, z - g / 2 + .006), np.stack([A(1, 0, 0), A(0, -1, 0), A(0, 0, -1)], 1), 2 * XD - .16, w - .14, 'skora')
    if l < 2:
        for x in np.arange(-2.16, 2.6, .72): s_.walec((x - .13, 0, 0), .021, .26, [12, 6][l], 'chrom', 'x', .003)
        for x in (-1.8, 0, 1.8): s_.pudlo((x, -w + .035, z + g / 2 + .005), (.16, .05, .012), 'szczotka', .004 if l == 0 else 0)
        if wnetrze: s_.pudlo((0, -w * .52, z - g / 2 + .002), (4.6, .05, .018), 'klosz', 0, 'dzienne', .9)


# ── wyposażenie: zero na podłodze pod środkiem grupy ──

def k_stojaki(K):
    """Stojaki na okna, balustrady i urządzenia; zero na ziemi pod środkiem kontenera."""
    l, s_, f = K.lod, K.sk, _pr(K)
    # stojaki: grzebień na okna i balustrady wzdłuż osi, niskie kozły pod urządzenia
    for x, H in [(q, 1.62) for q in (-2.80, -2.10, -1.40, -.70, 0)] + [(q, 1.06) for q in (.70, 1.40)]:
        s_.pudlo((x, 0, PODL + H / 2), (.055, .11, H), 'barwny', f * .7)
        if l < 2: s_.pudlo((x, 0, PODL + .035), (.05, 2.0, .05), 'barwny', f * .7); [s_.pudlo((x, y, PODL + .16), (.055, .05, .28), 'barwny', f * .6) for y in (-.98, .98)]
    for z, x0, x1 in ((.62, -2.83, 1.43), (1.50, -2.83, .03)): s_.pudlo(((x0 + x1) / 2, 0, PODL + z), (x1 - x0, .05, .06), 'grafit', f * .6)
    if l < 2: [s_.pudlo((x + s * .24, y, PODL + .045), (.07, .92, .09), 'barwny', f * .8) for x in (1.75, 2.45) for y in (-.55, .55) for s in (-1, 1)]


def _rama_okna(s_, w, h, t, b, mat, f): [s_.pudlo((0, 0, z), (t, w, b), mat, f) for z in (b / 2, h - b / 2)]; [s_.pudlo((0, y * (w - b) / 2, h / 2), (t, b, h - 2 * b), mat, f) for y in (-1, 1)]


def k_okna(K):
    """Trzy okna w ramach, oparte lekko o stojak, z żółtymi ochraniaczami rogów."""
    l, s_ = K.lod, K.sk; w, h, t = .96, 1.74, .07
    for x in (-.19, 0, .19) if l < 2 else (-.19, .19):
        with s_.wstaw(A(x, 0, .05), obrot(Y_, 4)):
            if l == 2: s_.pudlo((0, 0, h / 2), (t, w, h), 'pancerz', 0); s_.pudlo((0, 0, h / 2), (t + .008, w - .14, h - .14), 'szybaPelna', 0); continue
            _rama_okna(s_, w, h, t, .066, 'pancerz', _pr(K, .8)); s_.pudlo((0, 0, h / 2), (.022, w - .12, h - .12), 'szybaPelna', 0); s_.pudlo((0, 0, h * .62), (.040, w - .12, .035), 'pancerz', 0)
            for y in (-w / 2, w / 2):
                for z in (.05, h - .05): s_.pudlo((0, y * .985, z), (t + .03, .10, .13), 'barwny', _pr(K))
    if l < 2: [s_.pudlo((.02 + z * .07, 0, z), (.50, w + .035, .05), 'pas', _pr(K, .4)) for z in (.55, 1.32)]


def k_balustrady(K):
    """Pięć szklanych przęseł z metalową poręczą."""
    l, s_ = K.lod, K.sk
    for x in np.linspace(-.20, .20, 5 if l < 2 else 2):
        s_.pudlo((x, 0, .56), (.018, .92, .80), 'szybaPelna', 0); s_.pudlo((x, 0, 1.055), (.062, 1.00, .045), 'zloto', _pr(K, .8)); s_.pudlo((x, 0, .10), (.045, 1.00, .07), 'grafit', _pr(K, .6))
        if l < 2: [s_.pudlo((x, y, .58), (.040, .045, .95), 'szczotka', _pr(K, .6)) for y in (-.46, .46)]
    if l < 2: s_.pudlo((0, 0, .72), (.50, 1.03, .05), 'pas', _pr(K, .4))


def _kratka(s_, c, Rm, a, b, ile, f):
    """Wpuszczona kratka `a` × `b`: ciemne tło i jasne listwy."""
    with s_.wstaw(c, Rm): s_.pudlo((0, 0, .001), (a, b, .002), 'czern', 0); [s_.pudlo((0, (i + .5) / ile * b - b / 2, .006), (a, b / ile * .48, .012), 'pancerz', f) for i in range(ile)]


def _boki(a, b): return [((0, b / 2, 0), np.stack([A(-1, 0, 0), A(0, 0, 1), A(0, 1, 0)], 1), 'y'), ((0, -b / 2, 0), np.stack([A(1, 0, 0), A(0, 0, 1), A(0, -1, 0)], 1), 'y'), ((a / 2, 0, 0), np.stack([A(0, 1, 0), A(0, 0, 1), A(1, 0, 0)], 1), 'x'), ((-a / 2, 0, 0), np.stack([A(0, -1, 0), A(0, 0, 1), A(-1, 0, 0)], 1), 'x')]


def k_pompa(K):
    """Pompa ciepła na dach: biała obudowa, u góry duży wentylator, z boków kratki."""
    l, s_ = K.lod, K.sk; a, b, h = .58, .94, 1.16; s_.pudlo((0, 0, .10 + h / 2), (a, b, h), 'pancerz', .040 if l == 0 else .030 if l == 1 else 0); s_.pudlo((0, 0, 1.095), (a + .012, b + .012, .080), 'barwny', .006 if l == 0 else 0)
    for s in (-1, 1): s_.pudlo((s * .20, 0, .05), (.09, b, .10), 'grafit', _pr(K))
    if l == 2: s_.walec((0, 0, .10 + h), .24, .012, 8, 'czern'); return
    n = [40, 18][l]; s_.walec((0, 0, .10 + h - .002), .262, .012, n, 'czern'); wentylator(K, (0, 0, .10 + h + .006), Z_, .235, 7, X_)
    for c, Rm, os in _boki(a, b): _kratka(s_, A(*c) + A(0, 0, .60), Rm, .40 if os == 'y' else .70, .56, [9, 6][l], 0)
    for y, m in ((-.10, 'zloto'), (.10, 'chrom')): s_.rura(np.array([(y, b / 2, .20), (y, b / 2 + .05, .20), (y, b / 2 + .05, .10)]), .028, [12, 6][l], m)


def k_szafa(K):
    """Szafa zasilania z baterią: dwoje drzwi, ekran, błękitna linia i złota klamka."""
    l, s_ = K.lod, K.sk; a, b, h = .54, .90, 1.42; s_.pudlo((0, 0, .08 + h / 2), (a, b, h), 'pancerz', .026 if l == 0 else .020 if l == 1 else 0); s_.pudlo((0, 0, .04), (a - .06, b - .06, .08), 'grafit', 0); s_.pudlo((0, 0, .20), (a + .008, b + .008, .22), 'pancerzSzary', 0)
    s_.pudlo((0, 0, .08 + h + .006), (a * .72, b * .72, .014), 'grafit', 0); s_.pudlo((0, 0, .08 + h + .015), (.30, .10, .006), 'barwny', 0)
    if l == 2: return
    for s in (-1, 1):
        x = s * (a / 2 + .004); s_.pudlo((x, 0, .88), (.004, .012, 1.10), 'czern', 0); s_.pudlo((x, -.22 * s, 1.10), (.012, .26, .20), 'ekran', _pr(K, .4), 'znak', .35); s_.pudlo((x, 0, 1.38), (.012, .78, .022), 'ekran', 0, 'znak', 1.0); s_.pudlo((x + s * .008, .05 * s, .82), (.030, .022, .26), 'zloto', _pr(K, .5))
        c, Rm = (s * a / 2, .22 * s, .62), np.stack([A(0, s, 0), A(0, 0, 1), A(s, 0, 0)], 1); _kratka(s_, c, Rm, .28, .30, [7, 5][l], 0)


def k_zlozony(K):
    """Zamknięty kontener w jednej kości, zero w środku górnej ściany: tak trzyma go Dźwigowy. Bez ładunku i stojaków, bo nic nie widać."""
    for f, c, Rm in ((lambda T: k_rama(T, False), (0, 0, -WY), None), *[(g, A(0, 0, -WY) + obrot(Z_, kat) @ A(*q), obrot(Z_, kat)) for kat in (0, 180) for g, q in ((lambda T: k_sciana(T, False), ZAW_S), (lambda T: k_dach(T, False), A(*ZAW_S) + A(*ZAW_D)))]): wstawka(K, f, tuple(c), 1.0, Rm)


# ── ruch ──

# faza boku: do `PION` połowa dachu staje pionowo, do `ZLOZONY` składa się na ścianę, a dalej ściana się kładzie
PION, ZLOZONY = .25, .50


def poza_boku(f):
    """Lewy bok w fazie `f` 0…1; prawy to ten sam model obrócony o 180° wokół środka kontenera."""
    from ruch_mechow import klucze
    alfa, beta = 90 * klucze((0, 0), (ZLOZONY, 0), (1, 1))(f), klucze((0, 0), (PION, 90), (ZLOZONY, 270), (1, 270))(f); Qs = obrot(X_, -alfa); p = A(*ZAW_S)
    return {'sciana': (p, Qs), 'dach': (p + Qs @ A(*ZAW_D), Qs @ obrot(X_, -beta))}


def ruchy_boku(W): return [('otwiera', 97, 10.0, 2, poza_boku)]


def spoczynek_boku(W):
    """Poza do światła otoczenia: dach odsunięty, żeby ściana go nie zaciemniała."""
    R = poza_boku(0.0); return {'sciana': (*R['sciana'], 1), 'dach': (R['dach'][0] + A(0, 9, 1.5), R['dach'][1], 1)}


def poza_ramy(t): return {'rama': (np.zeros(3), np.eye(3))}
def poza_wyposazenia(f):
    """Stojaki i grupy; w fazie `f` nie ma już pierwszych `f` · 16 grup."""
    R = {'stojaki': (np.zeros(3), np.eye(3))}
    for nr, (n, x, y) in enumerate(GRUPY): R[n] = (A(x, y, PODL), np.eye(3) if y > 0 else obrot(Z_, 180), float(nr >= round(f * 16)))
    return R
