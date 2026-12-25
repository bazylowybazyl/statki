"""Kulista wieża laserowa Terra Novy („Orbis”): kula wpuszczona w kadłub, z krótkim emiterem zamiast luf.

Trzy części, jak każda wieża w grze: gniazdo stoi, jarzmo obraca się w kursie, kula z emiterem dodatkowo się pochyla.
Kula kręci się wokół własnego środka, więc przy żadnym pochyleniu nie wychodzi z gniazda i nie potrzebuje miejsca na lufy.
Początek układu: środek krawędzi gniazda, z na zewnątrz kadłuba, x ku dziobowi. Wymiary w promieniach kuli R.
"""
import math
from contextlib import contextmanager

import numpy as np
from mathutils import Matrix

import warsztat as W
from powierzchnie import Krzywa, Pow, emituj_np, plyta

SRODEK = .42                    # środek kuli nad krawędzią gniazda
WYLOT = 1.34                    # czoło emitera od środka kuli
KOLNIERZ = 1.34                 # promień kołnierza na poszyciu
PAS = math.radians(23)          # pół szerokości ciemnego pasa z emiterem
GLADKO = .09                    # siatka do gry: strzałka łuku gniazda i owiewki [j.]. Większy okręt podnosi obie liczby (`augusta_tn/eksport_gry.py`)
RZAD = 11.0                     # siatka do gry: odstęp pierścieni owiewki [j.]


def sfera(R, z):
    """Kula z biegunami na osi pochylenia (±Y). u: kąt wokół osi, 0 = emiter, dodatni w górę i do tyłu. v: szerokość."""
    def f(u, v):
        c = np.cos(v)
        return np.stack([R * c * np.cos(u), R * np.sin(v), z + R * c * np.sin(u)], -1)
    return Pow(f, -1, (-math.pi, math.pi), (-math.pi / 2, math.pi / 2))


def boki(R, z):
    """Ta sama kula mierzona od burty: u — kąt od osi +Y w poziomie, v — wysokość nad środkiem kuli."""
    def f(u, v):
        c = np.cos(v)
        return np.stack([-R * c * np.sin(u), R * c * np.cos(u), z + R * np.sin(v)], -1)
    return Pow(f, 1, (-math.pi / 2, math.pi / 2), (-math.pi / 2, math.pi / 2))


@contextmanager
def gladko():
    """Gniazdo w siatce do gry ma gęstsze łuki niż reszta kadłuba, bo tuż obok leży gładka kula."""
    stare = W.TOL
    W.TOL = (stare[0], min(stare[1], GLADKO), *stare[2:])
    try:
        yield
    finally:
        W.TOL = stare


def toczona(prof, R, mat, z=0.0, os=(0, 0, 1), n=56):
    """Pierścień wokół osi pionowej (albo innej): profil (wysokość, promień) w promieniach kuli."""
    W.obrot((0, 0, z), os, [(t * R, r * R) for t, r in prof], mat, n, zamknij=False)


# ---------------------------------------------------------------- gniazdo
@gladko()
def kolnierz(R, gl):
    """Podstawa na kadłubie: pancerny kołnierz spływający na poszycie, mosiężna krawędź, w środku świecąca szczelina łożyska."""
    k = Krzywa([(1.34, -.17), (1.335, -.085), (1.27, -.02), (1.18, .022), (1.115, .032)])
    S = Pow(lambda u, v: np.stack([k(v)[..., 0] * np.cos(u) * R, k(v)[..., 0] * np.sin(u) * R, k(v)[..., 1] * R], -1), 1, (0, math.tau), (0, 1))
    W.obrot((0, 0, -gl), (0, 0, 1), [(0, 1.335 * R), (.6, 1.335 * R)], 'szew', 56)
    toczona([(-gl / R, 1.335), (-.175, 1.335), (-.175, 1.32)], R, 'kosc_c')
    toczona([(-.18, 1.325), (-.115, 1.325), (-.04, 1.25), (.01, 1.17), (.015, 1.10)], R, 'szew')
    m = 8 if W.POZIOM < 2 else 0
    for i in range(m):
        plyta(S, math.tau * (i + .5) / m, math.tau * (i + 1.5) / m, 0, 1, .022 * R, .010 * R, .01 * R, 'kosc_j', .030 * R, .16 * R, (0, 0, 1, 1))
    if not m:
        toczona([(-.17, 1.34), (-.01, 1.27), (.055, 1.115)], R, 'kosc_j')
    toczona([(.0, 1.125), (.068, 1.115), (.074, 1.085), (.055, 1.055), (.02, 1.05)], R, 'zloto')
    toczona([(.02, 1.05), (-.05, 1.03)], R, 'grafit')
    toczona([(-.05, 1.03), (-.085, .985)], R, 'rdzen')
    toczona([(-.085, .985), (-.30, .93)], R, 'szew')


def obrys_kropli(c, L, krok):
    """Zarys kropli [(ku rufie, w bok)…]: przed kulą łuk koła o promieniu c, za nią łagodny ogon długości L."""
    a = np.linspace(0, math.pi / 2, max(3, int(c * 1.57 / krok)) + 1)
    x = L * np.linspace(0, 1, max(4, int(L / krok)) + 1)[1:]
    pol = [(-c * math.cos(q), c * math.sin(q)) for q in a] + [(t, c * (1 - (t / L) ** 1.45) ** 1.15) for t in x]
    return np.array(pol + [(t, -b) for t, b in pol[-2:0:-1]])


def nakladka(S, u, v, obrys, otwor, h, faza, mat, gl=2.6):
    """Płyta o dowolnym zarysie na poszyciu, z okrągłym otworem pod kołnierzem wieży. Zamknięta bryła, siatka biegnie promieniście.
    Fazę krawędzi ma tylko scena do renderów: w grze rysuje ją shader, a wąski pasek trójkątów wzdłuż krawędzi robił z niej ząbki."""
    _, _, du, dv = S.ramka(np.array(float(u)), np.array(float(v)))
    lu, lv = float(np.linalg.norm(du)), float(np.linalg.norm(dv))
    kier = 1 if du[0] > 0 else -1                       # +1: u rośnie ku dziobowi
    r = np.linalg.norm(obrys, axis=1)
    w = obrys * (otwor / r)[:, None]                    # brzeg otworu w tym samym kierunku
    f = obrys * (1 - (0 if W.POZIOM else faza) / r)[:, None]
    n = max(2, int((r.max() - otwor) / RZAD)) if W.POZIOM < 2 else 2
    pier = [(w, h)] + [(w + (f - w) * (k / n) ** .8, h) for k in range(1, n + 1)] + ([(obrys, h - faza)] if not W.POZIOM else [])
    if W.POZIOM < 2:
        pier += [(obrys, -gl), (w, -gl)]
    V = []
    for q, z in pier:
        p, nr, _, _ = S.ramka(u - kier * q[:, 0] / lu, v + q[:, 1] / lv)
        V.append(p + nr * z)
    m, k, F = len(obrys), len(pier), []
    for i in range(k if W.POZIOM < 2 else k - 1):
        j = (i + 1) % k
        for a in range(m):
            b = (a + 1) % m
            F.append((i * m + a, i * m + b, j * m + b, j * m + a))
    V = np.concatenate(V)
    q = V[list(F[0])]                                   # zwrot ścian: wierzch na zewnątrz kadłuba
    nr = S.ramka(np.array(float(u)), np.array(float(v)))[1]
    if np.dot(np.cross(q[1] - q[0], q[2] - q[1]), nr) < 0:
        F = [tuple(reversed(s)) for s in F]
    emituj_np(V, F, mat)


def owiewka(S, u, v, R, dl=3.7, h=5.0, czolo=1.56, szczelin=5, rant_h=2.9):
    """Kropla pod kulą: okrągłe czoło współśrodkowe z gniazdem i długi ogon ku rufie, ze szczelinami chłodzenia lasera.
    rant_h: najmniejsza wysokość mosiężnego obrzeża, tyle żeby wystawało ponad płyty poszycia danego okrętu."""
    if W.POZIOM == 3:
        return
    krok = (max(min(2.2, .3 * R), .15 * R), math.sqrt(8 * czolo * R * GLADKO), 14.0, 14.0)[W.POZIOM]
    rant = min(2.3, .11 * R)
    nakladka(S, u, v, obrys_kropli(czolo * R + rant, dl * R + 3 * rant, krok), 1.15 * R, max(rant_h, h * .62), min(.9, .32 * rant_h), 'zloto')
    nakladka(S, u, v, obrys_kropli(czolo * R, dl * R, krok), 1.15 * R, h, min(1.0, .25 * h), 'kosc_j')
    if W.POZIOM < 2:
        _, _, du, dv = S.ramka(np.array(float(u)), np.array(float(v)))
        lu, lv = float(np.linalg.norm(du)), float(np.linalg.norm(dv))
        kier = 1 if du[0] > 0 else -1
        for k in range(szczelin):
            t = (1.62 + .20 * k) * R
            b = .60 * czolo * R * (1 - (t / (dl * R)) ** 1.45) ** 1.15 / lv
            q0, q1 = sorted((u - kier * t / lu, u - kier * (t + .105 * R) / lu))
            plyta(S, q0, q1, v - b, v + b, h + .45, .02, 1.6, 'szew', 0, 8, (1, 1, 1, 1))          # siatka do gry gubi do .28 j. łuku: niżej szczelina tonie


def cokol(R, gl=None):
    """Podstawa kuli na płaskim pokładzie, zamiast kropli: niski pancerny krąg z mosiężnym obrzeżem. Stoi .30 R nad pokładem, gl: ile sięga w dół."""
    k = R / 20
    gl = gl or .45 * R
    W.obrot((0, 0, -gl), (0, 0, 1), [(0, 1.66 * R), (gl - 4.6 * k, 1.65 * R), (gl - 3.8 * k, 1.60 * R)], 'zloto', 64)
    W.obrot((0, 0, -gl), (0, 0, 1), [(0, 1.58 * R), (gl - 3.6 * k, 1.57 * R), (gl - 2.6 * k, 1.51 * R), (gl - 2.4 * k, 1.25 * R)], 'kosc_j', 64)
    kolnierz(R, gl - k)


def stopa(R):
    """Nieruchoma część wieży w grze: ciemna panewka pod kulą."""
    toczona([(-.42, .55), (-.30, .82), (-.06, .97)], R, 'grafit')


# ---------------------------------------------------------------- jarzmo
def jarzmo(R):
    """Dwa niskie policzki, które trzymają kulę za osie. Idą po kuli, więc nie robią z niej skrzynki."""
    z = SRODEK * R
    toczona([(-.02, .93), (.03, 1.035), (.07, 1.035), (.10, .94)], R, 'dzialo')
    S = boki(1.03 * R, z)
    a, dol, top = math.radians(44), math.radians(-27), math.radians(25)
    luk = lambda q, w: (lambda u: dol + (top + w - dol) * np.sqrt(np.clip(1 - (np.asarray(u) / (a + q)) ** 2, 0, 1)) ** .85)
    for s in (0, math.pi):
        with W.uklad(Matrix.Rotation(s, 4, 'Z')):
            plyta(S, -a - .03, a + .03, dol, luk(.031, .035), .036 * R, .012 * R, .05 * R, 'zloto', 0, .12 * R, (1, 1, 1, 1))
            plyta(S, -a + .02, a - .02, dol, luk(-.019, 0), .072 * R, .020 * R, .02 * R, 'kosc', 0, .12 * R, (1, 1, 1, 1))
            for t, r0, r1, m in ((1.10, .185, .185, 'dzialo_j'), (1.135, .145, .145, 'zloto'), (1.16, .105, .085, 'dzialo')):
                W.obrot((0, 0, z), (0, 1, 0), [(.98 * R, r0 * R), (t * R, r0 * R), (t * R + .012 * R, r1 * R * .93), (t * R + .012 * R, 0)], m, 28)


# ---------------------------------------------------------------- kula
def kula(R):
    """Kula z płyt: kościane boki, ciemny pas od emitera przez wierzch, mosiężne południki na jego brzegach."""
    z = SRODEK * R
    d = W.POZIOM < 2
    S = sfera(R * .955, z)
    W.obrot((0, 0, z), (0, 1, 0), [(R * .945 * math.sin(q), R * .945 * math.cos(q)) for q in np.linspace(-math.pi / 2, math.pi / 2, 17 if d else 9)],
            'szew', 40 if d else 14, zamknij=False)
    szew, h, krok = .020 * R, .045 * R, .18 * R
    p = lambda a, b, c, e, hh, m, sz=szew, br=(0, 0, 0, 0): plyta(S, math.radians(a), math.radians(b), c, e, hh, .012 * R, .02 * R, m, sz, krok, br)
    # boki: szeroki pas płyt i czapka przy osi, szwy na przemian
    s1, s2, s3 = PAS + .045, math.radians(50), math.radians(74)
    for s in (1, -1):
        w = lambda a, b: (a, b) if s > 0 else (-b, -a)
        for k in range(8):
            p(-180 + 45 * k + 22, -180 + 45 * k + 67, *w(s1, s2), h, ('kosc', 'kosc_j', 'kosc')[k % 3])
        for k in range(6):
            p(-180 + 60 * k, -120 + 60 * k, *w(s2, s3), h * .9, ('kosc_j', 'kosc')[k % 2])
        p(-180, 180, *w(PAS - .008, PAS + .040), h * 1.25, 'zloto', 0, (1, 1, 1, 1))              # mosiężny południk
    # ciemny pas: płyty z tyłu i pod emiterem, żaluzja chłodzenia i świecące szczeliny na wierzchu
    for a, b in ((-122, -80), (-80, -28), (28, 52), (146, 194), (194, 238)):
        p(a, b, -PAS + .02, PAS - .02, h * .75, 'dzialo' if a in (28, 146) else 'grafit_j')
    p(52, 146, -PAS + .02, PAS - .02, h * .35, 'grafit')
    if d:
        for k in range(9):
            a = 57 + 9.6 * k
            p(a, a + 4.8, -PAS * .78, PAS * .78, h * 1.15, 'stal', 0, (1, 1, 1, 1))
    for s in (1, -1):
        q = PAS * .90 * s
        p(38, 140, min(q, q - .028 * s), max(q, q - .028 * s), h * .95, 'rdzen', 0, (1, 1, 1, 1))
    emiter(R, z)


def emiter(R, z):
    """Krótka lufa skupiająca: trzy pancerne pierścienie, między nimi świecące cewki, soczewka głęboko w ciemnym wylocie."""
    n = 48 if W.POZIOM < 2 else 20
    x = lambda prof, m: W.obrot((0, 0, z), (1, 0, 0), [(t * R, r * R) for t, r in prof], m, n, zamknij=False)
    x([(.80, .43), (.96, .43), (.985, .405), (.985, .33)], 'dzialo')
    x([(.975, .385), (1.005, .395), (1.03, .385), (1.03, .30)], 'zloto')
    pierscienie = ((1.045, 1.13, .365, .355, 'kosc_j'), (1.155, 1.225, .342, .332, 'dzialo_j'), (1.25, WYLOT, .318, .292, 'dzialo'))
    for a, b, r0, r1, m in pierscienie:
        x([(a, .27), (a, r0 - .018), (a + .018, r0), (b - .018, r1), (b, r1 - .02)] + ([(b, .27)] if b < WYLOT else [(b, .215)]), m)
    for a, b, r in ((1.02, 1.05, .310), (1.125, 1.16, .295), (1.22, 1.255, .278)):
        x([(a, r), (b, r)], 'rdzen')
    # wylot: ciemne stopnie, cienki pierścień światła, szkło z małym jasnym środkiem
    x([(WYLOT, .215), (1.30, .205), (1.30, .187), (1.20, .183), (1.20, .165), (1.10, .160)], 'szew')
    x([(1.10, .160), (1.095, .137)], 'rdzen')
    k = [(1.075 + .035 * math.cos(q), .137 * math.sin(q)) for q in np.linspace(math.pi / 2, 0, 7)]
    x(k[:-2], 'szklo')
    x(k[4:], 'rdzen_j' if W.POZIOM == 0 else 'rdzen')
    if W.POZIOM < 2:
        for i in range(4):                      # cztery ściągi spinają pierścienie
            a = math.tau * (i + .5) / 4
            c, s = math.cos(a), math.sin(a)
            W.belka((1.0 * R, c * .358 * R, z + s * .358 * R), (1.285 * R, c * .315 * R, z + s * .315 * R), .080 * R, .05 * R, 'grafit_j', (0, c, s))


def wieza(R):
    """Cała wieża w jednym obiekcie, do ujęć Cycles."""
    stopa(R)
    jarzmo(R)
    kula(R)
