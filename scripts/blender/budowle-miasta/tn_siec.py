# -*- coding: utf-8 -*-
"""SIEĆ MIĘDZY DZIELNICAMI Terra Novy: słupy linii energetycznej, podpory i urządzenia rurociągu, stacje przy ulicy. Modele `siec-*` budują
krótkie skrypty `siec_*.py`, trasę i ciągłe rury rysuje strona (`trasaPolaczen.js`, `polaczenia3D.js`).

Oś trasy to +X modelu, początek na gruncie na osi trasy. Setki sztuk naraz, więc średni poziom ma kilkaset trójkątów, daleki kilkadziesiąt.
STAN z gry (`scena`): 0 czynna, 1 przeciążona, 2 urwana. Lampki turkusowe, bursztynowe i czerwone to osobne części z maską.
ZŁOTO jest tu ciche: zwykłe nocą świeci i liczy się jako neon, a setki opasek zjadłyby limit świateł miasta.
WYSOKOŚĆ SŁUPA (24–72 m) też idzie ze stanu: głowica jedzie w górę o położenie × 48 m, pierścień w połowie masztu o połowę tego, a ściana masztu
rozciąga się między nimi (`B.rozciaga`).
"""
import math
from mathutils import Matrix, Vector
import tn_elementy as E
from tn_elementy import Rz, T
from tn_ksztalt import POZIOM, RAD, Ksztalt, V, krzywa
from tn_roboty import czlowiek

if POZIOM < 0:
    from tn_blisko import Blisko
    Blisko.blad_rury = 0.003                                # przy zaworach staje się z bliska, a modele są małe

H0, WZROST = 24.0, 48.0                                     # wysokość słupa w modelu i ile może urosnąć
ZG, ZP = 19.0, 0.45                                         # spód głowicy, wierzch stopy
ZS = (ZG + ZP) / 2                                          # pierścień w połowie masztu
PRZEWODY = ((2.6, 22.0), (4.5, 23.1), (6.4, 24.2))          # [odsunięcie od osi, wysokość] po każdej stronie
RAMIE = [(0.0, 18.9), (0.35, 20.2), (1.15, 21.75), (2.6, 23.35), (4.5, 24.7), (7.1, 25.75)]      # oś ramienia (y, z)
SWIATLA = ('lampa-energii', 'lampa-cicha', 'lampa-czerwona')


def stany(B, lod, nazwa, srodek, rysuj, rodzic=None):
    """Trzy bliźniacze lampki, z których widać jedną: `rysuj(S, materiał)`."""
    for k, m in enumerate(SWIATLA):
        S = Ksztalt()
        rysuj(S, m)
        n = 'ruch_%s_%d' % (nazwa, k)
        B.dodaj(lod, n, S)
        if not lod:
            B.ruch(n, 'stoi', srodek, (0, 0, 1), cien=False, maska=1 << k, rodzic=rodzic, opis=('Linia czynna.', 'Linia przeciążona.', 'Linia urwana.')[k])


def _ramie(t):
    """Punkt i kierunek ramienia dla t 0…1."""
    n = len(RAMIE) - 1
    p = lambda u: (krzywa([(i / n, q[0]) for i, q in enumerate(RAMIE)], u), krzywa([(i / n, q[1]) for i, q in enumerate(RAMIE)], u))
    a, b, c = p(max(0, t - 0.01)), p(t), p(min(1, t + 0.01))
    d = math.hypot(c[0] - a[0], c[1] - a[1])
    return b, ((c[0] - a[0]) / d, (c[1] - a[1]) / d)


def _z_ramienia(y):
    """Wysokość osi ramienia nad przewodem odsuniętym o y."""
    a, b = 0.0, 1.0
    for _ in range(30):
        m = (a + b) / 2
        if _ramie(m)[0][0] < y:
            a = m
        else:
            b = m
    return _ramie(a)


def _skrzydlo(S, lod, zn, sila):
    """Ramię: wygięta belka spłaszczona wzdłuż trasy, cieńsza ku końcowi, ze złotą linią po górnej krawędzi."""
    ile, k = (2, 3) if lod else ((5, 5) if S.poziom >= 0 else (26, 20))
    P, L = [], []
    for i in range(ile + 1):
        t = i / ile
        (y, z), (ty, tz) = _ramie(t)
        a, b = sila * (0.30 - 0.19 * t), sila * (0.23 - 0.15 * t)
        e2 = V(0, tz * zn, -ty)                             # w dół i na zewnątrz
        q = V(0, y * zn, z)
        P.append([q + V(1, 0, 0) * a * math.cos(2 * math.pi * (j + 0.5) / k) + e2 * b * math.sin(2 * math.pi * (j + 0.5) / k) for j in range(k)])
        L.append([q - e2 * (b + 0.02) + V(x * (0.05 if not lod else 0.07), 0, 0) for x in ((1, -1) if zn > 0 else (-1, 1))])
    if zn < 0:
        P = [list(reversed(r)) for r in P]
    S.loft(P, 'lakier', kap1='rama')
    S.loft(L[1:] if not lod else L, 'zloto-ciche', zamk=False, gl=False)


def izolator(S, lod, p0, p1, r=0.1):
    """Szklany izolator między dwoma punktami; z bliska klosze i okucia."""
    p0, p1 = Vector(p0), Vector(p1)
    if S.poziom >= 0:
        S.os(p0, p1, r * 0.9, r * 0.9, 5, 'izolator')
        return
    from tn_blisko import uklad
    L = (p1 - p0).length
    n = max(4, round((L - 0.3) / 0.115))
    with uklad(S, p0, os=p1 - p0):
        for z0, z1 in ((0.0, 0.14), (L - 0.14, L)):
            S.toczona([(0, z0), (r * 0.62, z0), (r * 0.62, z1), (0, z1)], 10, 'metal', gl=False)
        prof = [(r * 0.4, 0.12)]
        for i in range(n):
            z, q = 0.15 + (L - 0.3) * i / n, (L - 0.3) / n
            R = r * (1.25 if i % 2 == 0 else 1.0)
            prof += [(r * 0.4, z), (R, z + q * 0.42), (R, z + q * 0.52), (r * 0.4, z + q * 0.8)]
        S.obrot(0, 0, prof + [(r * 0.4, L - 0.12)], 12, 'izolator', b=0, dokladnie=True)


def glowica(B, lod, mocny=False):
    S = Ksztalt()
    G, sila = V(0, 0, ZG), 1.3 if mocny else 1.0
    n = 8
    if lod:
        S.toczona([(0.34, ZG), (0.05, 28.0)], 4, 'lakier')
    else:
        r = 0.44 if mocny else 0.36
        S.toczona([(r, ZG - 0.25), (r + 0.09, ZG - 0.15), (r + 0.09, ZG + 0.2), (r, ZG + 0.3), (r * 0.8, ZG + 1.2)] if S.poziom < 0 else [(r + 0.07, ZG - 0.2), (r + 0.07, ZG + 0.2), (r * 0.85, ZG + 0.9)], n, 'lakier',
                  maty=['zloto-ciche', 'zloto-ciche', 'zloto-ciche', 'lakier'] if S.poziom < 0 else ['zloto-ciche', 'lakier'])
        S.toczona([(0.17, ZG + 1.0), (0.13, 24.6), (0.10, 24.62), (0.045, 27.95), (0, 28.0)] if S.poziom < 0 else [(0.17, ZG + 0.8), (0.05, 28.0)], 6 if S.poziom < 0 else 5, 'rama')
        # ściąg między ramionami: przechodzi przez iglicę
        y = 4.1
        z = _z_ramienia(y)[0][1]
        k = 16 if S.poziom < 0 else 4
        S.rura([V(0, y * u, z + 0.55 * (1 - u * u)) for u in (2 * i / k - 1 for i in range(k + 1))], 0.055, n=3, mat='rama')
        if S.poziom < 0:
            S.toczona([(0.0, z + 0.35), (0.2, z + 0.42), (0.2, z + 0.68), (0.0, z + 0.75)], 6, 'zloto-ciche')
    for zn in (-1, 1):
        _skrzydlo(S, lod, zn, sila)
        if lod:
            continue
        for y, z in PRZEWODY:
            (ya, za), (ty, tz) = _z_ramienia(y)
            gora = za - sila * 0.12
            if mocny:                                       # podwójny izolator trzyma przewód na załamaniu
                S.belka(V(-0.62, y * zn, gora - 0.02), V(0.62, y * zn, gora - 0.02), 0.13, 0.11, 'rama', kap=True)
                for x in (-0.55, 0.55):
                    izolator(S, lod, (x, y * zn, gora - 0.08), (x * 0.18, y * zn, z + 0.1), 0.085)
            else:
                izolator(S, lod, (0, y * zn, gora), (0, y * zn, z + 0.09), 0.09)
            # uchwyt przewodu
            S.skrzynka(-0.24, 0.24, y * zn - 0.05, y * zn + 0.05, z - 0.07, z + 0.1, 'metal', spod='metal' if S.poziom < 0 else None)
    B.dodaj(lod, 'ruch_glowica', S)
    if not lod:
        B.ruch('ruch_glowica', 'stan-przesuw', G, (0, 0, 1), zakres=WZROST, cien=True, opis='Głowica: wysokość słupa podaje gra (24–72 m).')
        B.punkt('M_lampa_ostrz_1', (0, 0, 27.95), czesc='ruch_glowica', skala=0.4)
        for i, (y, z) in enumerate([(y * zn, z) for zn in (-1, 1) for y, z in PRZEWODY]):
            B.punkt('M_przewod_%d' % (i + 1), (0, y, z), czesc='ruch_glowica')

    def konce(S, m):
        for zn in (-1, 1):
            (y, z), (ty, tz) = _ramie(1.0)
            a, d = V(0, y * zn, z), V(0, ty * zn, tz)
            S.os(a - d * 0.02, a + d * (0.34 if not lod else 0.45), (0.105 if not lod else 0.14) * sila, 0.05 if not lod else 0.02, 4 if not lod else 3, m, kap1=m if S.poziom < 0 else None)
    stany(B, lod, 'konce', G, konce, rodzic='ruch_glowica')


def _wspolne_ruchy(B, lod, obejma):
    """Pierścień w połowie masztu, który jedzie o połowę drogi głowicy."""
    P = Ksztalt()
    obejma(P)
    B.dodaj(lod, 'ruch_polowa', P)
    if not lod:
        B.ruch('ruch_polowa', 'stan-przesuw', (0, 0, ZS), (0, 0, 1), zakres=WZROST / 2, cien=True, opis='Połowa masztu.')
    B.rozciaga('maszt', [(ZP + 1.0, None), (ZS + 1.0, 'ruch_polowa'), (99.0, 'ruch_glowica')])


def _stopa(S, lod, x=0.0, r=0.62, dol=3.6):
    """Betonowa stopa z kołnierzem, w ziemi na tyle głęboko, żeby stała na zboczu."""
    S.M = T(x, 0)
    if lod:
        S.toczona([(r + 0.85, -dol), (r + 0.6, 0.42), (0, 0.42)], 5, 'beton')
    else:
        b = S.poziom < 0
        S.toczona([(r + 0.95, -dol), (r + 0.95, 0.24), (r + 0.78, 0.4), (r + 0.3, 0.4)] if b else [(r + 0.95, -dol), (r + 0.9, 0.36), (r + 0.2, 0.42)], 10, 'beton')
        S.toczona([(r + 0.32, 0.38), (r + 0.32, 0.5), (r + 0.02, 0.52), (r + 0.02, 0.8)] if b else [(r + 0.3, 0.38), (r + 0.02, 0.7)], 8, 'rama')
    S.M = None
    if S.poziom < 0:
        import tn_detal as D
        S.M = T(x, 0)
        D.sruby(S, D.wianek(r + 0.2, 16, 0.5), 0.045, 0.05)
        S.M = None


def _opaska(S, r, z0, z1, mat, n):
    """Pas dookoła masztu: z bliska ze skosami, dalej sam walec."""
    if S.poziom < 0:
        S.toczona([(r, z0 - 0.02), (r + 0.05, z0 + 0.02), (r + 0.05, z1 - 0.02), (r, z1 + 0.02)], n, mat)
    else:
        S.toczona([(r + 0.055, z0), (r + 0.055, z1)], n, mat)


def slup(B, lod):
    """Słup przelotowy: jeden zwężany maszt."""
    S = Ksztalt()
    _stopa(S, lod)
    if not lod:                                             # drzwiczki rozdzielnicy od strony −X
        S.skrzynka(-0.72, -0.5, -0.34, 0.34, 0.95, 2.5, 'lakier-2', boki=dict(E=None))
        S.skrzynka(-0.745, -0.72, -0.27, 0.27, 1.05, 2.4, 'rama', boki=dict(E=None))
    B.dodaj(lod, B.nazwa, S)
    n = 4 if lod else 10
    W = Ksztalt()
    W.toczona([(0.62, ZP), (0.47, ZS), (0.33, ZG)], n, 'lakier', gl=True)
    B.dodaj(lod, 'maszt', W)
    _wspolne_ruchy(B, lod, lambda P: _opaska(P, 0.47, ZS - 0.16, ZS + 0.16, 'zloto-ciche', n))
    stany(B, lod, 'stan', (0, 0, 3.4), lambda S, m: _opaska(S, 0.605, 3.24, 3.54, m, n))
    glowica(B, lod)


def slup_mocny(B, lod, kabel=False):
    """Słup na załamaniu: dwie nogi zbiegające się pod głowicą. `kabel` — linia schodzi w ziemię od strony +X."""
    S, RX = Ksztalt(), 2.0
    n = 4 if lod else 8
    for x in (-RX, RX):
        _stopa(S, lod, x, 0.46)
    if not lod:
        S.skrzynka(-RX, RX, -0.42, 0.42, -1.0, 0.22, 'beton', gora='beton', f=0.0)
    B.dodaj(lod, B.nazwa, S)
    W = Ksztalt()
    kolo = lambda x, z, r: [V(x + r * math.cos(2 * math.pi * (j + 0.5) / m), r * math.sin(2 * math.pi * (j + 0.5) / m), z) for j in range(m)]
    m = n if W.poziom >= 0 else 24
    for zn in (-1, 1):
        W.loft([kolo(zn * RX, ZP, 0.44), kolo(zn * (RX * 0.5 + 0.13), ZS, 0.36), kolo(zn * 0.26, ZG, 0.27)], 'lakier')
    B.dodaj(lod, 'maszt', W)

    def obejma(P):
        x = RX * 0.5 + 0.13
        P.belka(V(-x, 0, ZS), V(x, 0, ZS), 0.3, 0.42, 'rama')
        if not lod:
            for zn in (-1, 1):
                P.M = T(zn * x, 0)
                _opaska(P, 0.37, ZS - 0.2, ZS + 0.2, 'zloto-ciche', n)
            P.M = None
    _wspolne_ruchy(B, lod, obejma)

    def pierscienie(S, m_):
        for zn in (-1, 1):
            S.M = T(zn * (RX - 0.24), 0)
            _opaska(S, 0.45, 3.24, 3.54, m_, n)
        S.M = None
    stany(B, lod, 'stan', (0, 0, 3.4), pierscienie)
    glowica(B, lod, mocny=True)
    if kabel:
        _kabel(B, lod, RX)


def _kabel(B, lod, RX):
    """Zejście pod ziemię: głowice kablowe na poprzeczce pod ramionami, sześć kabli wzdłuż nogi i betonowa komora od strony +X."""
    x0 = RX + 1.0
    K = Ksztalt()
    K.skrzynka(x0, x0 + 2.4, -1.35, 1.35, -3.0, 1.15, 'okladzina-2', gora='rama', f=0.0 if lod else 0.16)
    if not lod:
        K.skrzynka(x0 + 0.3, x0 + 2.1, -1.0, 1.0, 1.15, 1.23, 'metal')
        K.skrzynka(x0 - 0.02, x0 + 2.42, -1.37, 1.37, 0.86, 0.94, 'zloto-ciche', boki=dict(N='zloto-ciche'))
        for k in range(3):
            K.skrzynka(x0 + 0.35 + k * 0.62, x0 + 0.8 + k * 0.62, -1.38, -1.33, 0.2, 0.72, 'rama', boki=dict(N=None))
        for y in (-0.55, -0.33, -0.11, 0.11, 0.33, 0.55):   # kable wchodzą do komory łukiem
            K.rura([V(RX - 0.12, y, 1.5), V(RX + 0.05, y, 1.02), V(RX + 0.45, y, 0.8), V(x0 + 0.15, y, 0.78)], 0.065, n=5, mat='rama')
    B.dodaj(lod, 'komora', K)
    # kable rozciągają się z nogą: dół stoi, środek i góra jadą
    L = Ksztalt()
    if lod:
        for y0, d in ((-0.6, 0.0), (0.6, -0.04)):           # pas ma dwie strony, inaczej z drugiej strony słupa znika
            L.loft([[V(x + d, y, z) for y in (y0, -y0)] for x, z in ((RX - 0.1 + 0.42, ZP + 0.6), (RX * 0.5 + 0.13 + 0.4, ZS), (0.6, ZG))], 'rama', zamk=False)
    else:
        for y in (-0.55, -0.33, -0.11, 0.11, 0.33, 0.55):
            m = 5 if L.poziom >= 0 else 10
            kr = lambda x, z: [V(x + 0.065 * math.cos(2 * math.pi * j / m), y + 0.065 * math.sin(2 * math.pi * j / m), z) for j in range(m)]
            L.loft([kr(RX - 0.12, ZP + 0.95), kr(RX * 0.5 + 0.13 + 0.42, ZS), kr(0.62, ZG)], 'rama')
    B.dodaj(lod, 'kable', L)
    B.rozciaga('kable', [(ZP + 1.4, None), (ZS + 1.0, 'ruch_polowa'), (99.0, 'ruch_glowica')])
    if lod:
        return
    U = Ksztalt()                                           # poprzeczka z głowicami kablowymi, jedzie z głowicą
    U.belka(V(0.62, -2.9, ZG + 0.35), V(0.62, 2.9, ZG + 0.35), 0.24, 0.2, 'rama', kap=True)
    U.belka(V(0.1, 0, ZG + 0.35), V(0.62, 0, ZG + 0.35), 0.4, 0.2, 'rama')
    for i, (y, z) in enumerate(PRZEWODY):
        for zn in (-1, 1):
            yk = zn * (0.75 + 0.95 * i)
            izolator(U, lod, (0.62, yk, ZG + 0.45), (0.62, yk, ZG + 1.55), 0.1)
            a, c, ile = V(0.62, yk, ZG + 1.55), V(0.05, y * zn, z - 0.05), 14 if U.poziom < 0 else 3
            zwis = lambda u: a.lerp(c, u) + V(0.35 * math.sin(math.pi * u), 0, 0.5 * math.sin(math.pi * u) * (1 - u) - 0.55 * math.sin(math.pi * u) * u)
            U.rura([zwis(q / ile) for q in range(ile + 1)], 0.035, n=3, mat='rama')
            U.rura([V(0.62, zn * 0.55 if i == 2 else zn * (0.11 + 0.22 * i), ZG - 0.02), V(0.62, yk * 0.6, ZG + 0.12), V(0.62, yk, ZG + 0.24)], 0.06, n=5, mat='rama')
    B.dodaj(0, 'ruch_glowica_kable', U)
    B.ruch('ruch_glowica_kable', 'stoi', (0, 0, ZG), (0, 0, 1), rodzic='ruch_glowica', cien=True, opis='Głowice kablowe jadą z głowicą słupa.')


# ------------------------------------------------------------------------------------------------ rurociąg
# osie i promienie jak w `trasaPolaczen.js`: woda po prawej ręce trasy, ścieki po lewej, oś 1,35 m nad gruntem
WODA, SCIEK, OS_RUR = (-0.775, 0.6), (0.775, 0.492), 1.35


def _luk(y, r, a0, a1, n):
    """Punkty łuku dookoła osi rury (oś X): [(y, z)] dla kątów a0 → a1 [°], 0 — ku +Y, 90 — w górę."""
    return [(y + r * math.cos((a0 + (a1 - a0) * i / n) * RAD), r * math.sin((a0 + (a1 - a0) * i / n) * RAD)) for i in range(n + 1)]


def _obrecz(S, y, r, g, x0, x1, mat, n):
    """Pełna obręcz na rurze: od promienia r wystaje o g."""
    S.M = (S.M or Matrix.Identity(4)) @ T(0, y) @ Matrix.Rotation(90 * RAD, 4, 'Y')
    S.toczona([(r, x0), (r + g, x0), (r + g, x1), (r, x1)] if S.poziom < 0 else [(r, x0), (r + g, x0 + 0.01), (r + g, x1 - 0.01), (r, x1)], n, mat, gl=False)
    S.M = None


def _belka_siodel(S, lod):
    """Poprzeczka pod rurami z siodłami i złotymi opaskami. Początek układu na osi rur."""
    S.skrzynka(-0.17, 0.17, -1.6, 1.52, -0.98, -0.72, 'rama', f=0.0 if S.poziom >= 0 else 0.12, spod='rama')
    if lod:
        return
    b = S.poziom < 0
    for y, r in (WODA, SCIEK):
        n = 14 if b else 4
        P = _luk(y, r + 0.075, 205, 335, n)
        D = [(y + (r + 0.075) * 0.92, -0.73), (y - (r + 0.075) * 0.92, -0.73)]
        S.loft([[V(x, *q) for q in P + D] for x in (0.15, -0.15)], 'metal', kap0='metal', kap1='metal', gl=False)
        _obrecz(S, y, r + 0.004, 0.03, -0.075, 0.075, 'zloto-ciche', 26 if b else 9)
        if b:
            import tn_detal as D_
            for zn in (-1, 1):                              # łby śrub ściągających opaskę
                S.M = T(0, y + zn * (r + 0.09), -0.2)
                D_.sruby(S, [(-0.05, 0, 0.0), (0.05, 0, 0.0)], 0.028, 0.03)
                S.M = None


def podpora(B, lod, woda=False):
    """Podpora rur: jedna łukowata płetwa (w wodzie okrągły filar) i poprzeczka z siodłami. Początek na osi rur, dół głęboko w gruncie."""
    S = Ksztalt()
    _belka_siodel(S, lod)
    b = S.poziom < 0
    if woda:
        n = 5 if lod else (40 if b else 10)
        # eksport wycina niskie ściany patrzące w dół, więc głowica rozszerza się stromo: płaska znikała i belka wisiała nad filarem
        S.toczona([(0.62, -14.0), (0.62, -2.9), (0.5, -2.2), (0.42, -1.42), (0.58, -1.08), (0.58, -0.98), (0.0, -0.93)] if not lod else [(0.6, -14.0), (0.45, -1.0), (0.0, -0.93)], n, 'beton')
        if not lod:
            S.toczona([(0.625, -3.7), (0.66, -3.68), (0.66, -3.42), (0.625, -3.4)], n, 'rama')
            _obrecz_z(S, 0.5, -2.2, 'zloto-ciche', n)
    else:
        def rz(z):                                          # przekrój płetwy: soczewka 0,34 × szerokość rosnąca ku poprzeczce
            u = max(0.0, min(1.0, (z + 2.6) / 1.65))
            h, k = 0.42 + 0.62 * u * u * (3 - 2 * u), 0.17 - 0.03 * u
            m = 4 if lod else (26 if b else 8)
            return [V(k * math.sin(2 * math.pi * j / m) * (1 if m > 4 else 1.1), -0.04 - h * math.cos(2 * math.pi * j / m), z) for j in range(m)]
        zs = (-9.0, -1.0) if lod else ((-9.0, -2.6, -2.2, -1.75, -1.35, -0.97) if not b else [-9.0] + [-2.6 + 1.63 * i / 16 for i in range(17)])
        S.loft([rz(z) for z in zs], 'lakier')
        if not lod:
            S.loft([[p * 1.0 + V(0, 0, 0) for p in [V(q.x * 1.12, -0.04 + (q.y + 0.04) * 1.05, z) for q in rz(-2.62)]] for z in (-2.72, -2.6)], 'zloto-ciche', gl=False)
    B.dodaj(lod, B.nazwa, S)


def _obrecz_z(S, r, z, mat, n):
    S.toczona([(r + 0.03, z - 0.09), (r + 0.055, z - 0.07), (r + 0.055, z + 0.05), (r - 0.06, z + 0.07)], n, mat)      # góra zachodzi pod filar, bo ten zwęża się ku górze


def armatura(B, lod):
    """Nakładka na prosty odcinek, 3 m: mieszki, które biorą wydłużenie rur, i zawór odcinający z napędem i kołem. Początek na osi rur."""
    S = Ksztalt()
    b = S.poziom < 0
    for y, r in (WODA, SCIEK):
        if lod:
            _obrecz(S, y, r, 0.12, -1.4, -0.3, 'metal', 6)
            continue
        n = 36 if b else 10
        X = Matrix.Rotation(90 * RAD, 4, 'Y')
        for x in (-1.42, -0.3):                             # kołnierze
            _obrecz(S, y, r, 0.17, x - 0.045, x + 0.045, 'rama', n)
        S.M = T(0, y) @ X
        ile = 9 if b else 4                                 # fale mieszka
        prof = [(r + 0.02, -1.37)]
        for i in range(ile):
            x, q = -1.36 + 1.0 * i / ile, 1.0 / ile
            prof += [(r + 0.03, x + 0.04), (r + 0.11, x + q * 0.45), (r + 0.11, x + q * 0.6), (r + 0.03, x + q * 0.95)] if b else [(r + 0.03, x + 0.03), (r + 0.11, x + q * 0.5)]
        if b:
            S.obrot(0, 0, prof + [(r + 0.02, -0.35)], n, 'metal', b=0, dokladnie=True)
        else:
            S.toczona(prof + [(r + 0.02, -0.35)], n, 'metal')
        S.M = None
        for k in range(6 if b else 3):                      # ściągi
            a = (k * (60 if b else 120) + 30) * RAD
            p = V(0, y + (r + 0.13) * math.cos(a), (r + 0.13) * math.sin(a))
            S.rura([p + V(-1.52, 0, 0), p + V(-0.2, 0, 0)], 0.022 if b else 0.03, n=3, mat='rama')
            if b:
                for x in (-1.5, -0.24):
                    S.os(p + V(x, 0, 0), p + V(x + 0.04, 0, 0), 0.042, 0.042, 6, 'metal', kap0='metal', kap1='metal')
    # zawór na rurze z wodą: beczułkowaty korpus, kolumna, napęd i koło ręczne
    y, r = WODA
    n = 6 if lod else (40 if b else 10)
    S.M = T(0, y) @ Matrix.Rotation(90 * RAD, 4, 'Y')
    k = 18 if b else 4
    S.toczona([(r + 0.015 + 0.2 * math.sin(math.pi * i / k) ** 0.75, 0.22 + 0.96 * i / k) for i in range(k + 1)] if not lod else [(r + 0.14, 0.3), (r + 0.14, 1.1)], n, 'lakier')
    S.M = T(0.7, y)
    if lod:
        S.toczona([(0.16, r), (0.2, r + 0.95), (0, r + 0.95)], 4, 'rama')
    else:
        m = 18 if b else 7
        S.toczona([(0.3, r + 0.12), (0.3, r + 0.24), (0.17, r + 0.27), (0.17, r + 0.55), (0.26, r + 0.58), (0.26, r + 0.9), (0.2, r + 0.97), (0, r + 0.97)] if b else [(0.28, r + 0.12), (0.17, r + 0.28), (0.17, r + 0.56), (0.26, r + 0.58), (0.24, r + 0.95), (0, r + 0.96)], m, 'rama')
        S.M = None
        S.rura([V(0.7 + 0.27 * math.cos(2 * math.pi * k / (24 if b else 8)), y - 0.55, r + 0.74 + 0.27 * math.sin(2 * math.pi * k / (24 if b else 8))) for k in range((24 if b else 8) + 1)], 0.028, n=4, mat='zloto-ciche')
        S.belka(V(0.7, y - 0.24, r + 0.74), V(0.7, y - 0.57, r + 0.74), 0.06, 0.06, 'metal', kap=True)
        for a in (0, 90):
            S.belka(V(0.7 - 0.26 * math.cos(a * RAD), y - 0.55, r + 0.74 - 0.26 * math.sin(a * RAD)), V(0.7 + 0.26 * math.cos(a * RAD), y - 0.55, r + 0.74 + 0.26 * math.sin(a * RAD)), 0.03, 0.03, 'zloto-ciche')
        # odpowietrznik na rurze ze ściekami
        ys, rs = SCIEK
        S.M = T(0.7, ys)
        S.toczona([(0.13, rs - 0.03), (0.13, rs + 0.16), (0.2, rs + 0.2), (0.2, rs + 0.42), (0.1, rs + 0.52), (0, rs + 0.53)] if b else [(0.13, rs - 0.03), (0.19, rs + 0.2), (0.14, rs + 0.5), (0, rs + 0.52)], m, 'metal')
    S.M = None
    B.dodaj(lod, B.nazwa, S)
    stany(B, lod, 'stan', (0.7, y, r + 1.0), lambda S, m_: _lampka(S, lod, 0.7, y, r + 0.97, m_))


def _lampka(S, lod, x, y, z, m, q=1.0):
    """Kapsuła lampki stanu."""
    S.M = T(x, y, z)
    if S.poziom < 0:
        S.toczona([(0.105 * q, 0.0), (0.105 * q, 0.14 * q), (0.075 * q, 0.2 * q), (0, 0.225 * q)], 14, m)
    else:
        S.toczona([(0.11 * q, 0.0), (0.09 * q, 0.19 * q), (0, 0.22 * q)] if not lod else [(0.16 * q, 0.0), (0, 0.28 * q)], 5 if not lod else 3, m)
    S.M = None


def _os_zejscia(x):
    """Wysokość osi rur nad gruntem przy zejściu pod ziemię: ten sam wzór co `zejdz` w `trasaPolaczen.js` (x ≤ 0, koniec odcinka w zerze)."""
    t = max(0.0, 1 + x / 7.0)
    return OS_RUR + (-1.6 - OS_RUR) * t * t * (3 - 2 * t)


def gardlo(B, lod):
    """Wejście rur pod ziemię: niski biały klin, w który rury wchodzą przez kołnierze. Początek na gruncie w końcu odcinka, +X w stronę ziemi."""
    S = Ksztalt()
    b = S.poziom < 0
    x0, x1, w = -4.1, 0.5, 2.0
    z0 = _os_zejscia(x0)
    kat = math.atan2(_os_zejscia(x0 + 0.05) - _os_zejscia(x0 - 0.05), 0.1)
    # bok klina (x, z): czoło w poprzek rur, miękki grzbiet, koniec tuż nad ziemią
    T_ = V(math.cos(kat), 0, math.sin(kat))
    G = V(x0, 0, z0) + V(-T_.z, 0, T_.x) * 1.02
    D = V(x0, 0, z0) - V(-T_.z, 0, T_.x) * 1.6
    ile = 14 if b else 4
    grzbiet = [(G.x, G.z)] + [(G.x + (x1 - G.x) * (i / ile), G.z + (0.16 - G.z) * (lambda u: u * u * (3 - 2 * u))(i / ile)) for i in range(1, ile + 1)] if not lod else [(G.x, G.z), (x1, 0.16)]
    P = [(D.x, D.z)] + grzbiet + [(x1, -2.6), (D.x, -2.6)]
    lew, pra = [V(x, w, z) for x, z in P], [V(x, -w, z) for x, z in P]
    S.grupa()
    S.f(list(reversed(pra)), 'okladzina')
    S.grupa()
    S.f(lew, 'okladzina')
    n = len(P)
    for i in range(n - 1):
        m = 'okladzina-2' if i == 0 else ('lakier' if i <= len(grzbiet) - 1 else 'okladzina')
        if i == 0 or i == 1:
            S.grupa()
        S.f([pra[i], pra[i + 1], lew[i + 1], lew[i]], m, gl=1 <= i <= len(grzbiet) - 1)
    if not lod:
        for zn in (-1, 1):                                  # złota krawędź grzbietu
            K = [V(x, zn * (w + 0.012), z - 0.13) for x, z in grzbiet]
            for a, c in zip(K, K[1:]):
                S.grupa()
                q = [a, c, c + V(0, 0, 0.09), a + V(0, 0, 0.09)]
                S.f(q if zn < 0 else list(reversed(q)), 'zloto-ciche')
        # właz na grzbiecie
        i = max(1, len(grzbiet) // 2)
        a, c = V(grzbiet[i - 1][0], 0, grzbiet[i - 1][1]), V(grzbiet[min(i + (3 if b else 1), len(grzbiet) - 1)][0], 0, grzbiet[min(i + (3 if b else 1), len(grzbiet) - 1)][1])
        u = (c - a).normalized()
        S.M = Matrix.Translation(a.lerp(c, 0.5) + V(-u.z, 0, u.x) * 0.02) @ Matrix((u, V(0, 1, 0), V(-u.z, 0, u.x))).transposed().to_4x4()
        S.skrzynka(-0.5, 0.5, -0.55, 0.55, 0.0, 0.07, 'rama', f=0.0)
        S.skrzynka(-0.1, 0.1, 0.4, 0.46, 0.07, 0.12, 'zloto-ciche')
        S.M = None
    for y, r in (WODA, SCIEK):                              # kołnierze na wejściu rur
        a = V(x0, y, z0)
        S.os(a - T_ * 0.24, a + T_ * 0.1, r + 0.16, r + 0.16, 6 if lod else (40 if b else 12), 'rama', kap0='rama')
        if not lod:
            S.os(a - T_ * 0.3, a - T_ * 0.23, r + 0.07, r + 0.07, 40 if b else 12, 'zloto-ciche', kap0='zloto-ciche')
    B.dodaj(lod, B.nazwa, S)

    def listwa(S, m):
        a = V(G.x + 0.02, 0, G.z - 0.03)
        S.rura([a + V(0, -1.5, 0), a + V(0, 1.5, 0)], 0.075 if not lod else 0.11, n=3 if lod else 6, mat=m, kap0=m, kap1=m)
    stany(B, lod, 'stan', (G.x, 0, G.z), listwa)


def _pompa(S, B, x, y, z, nr):
    """Zestaw pompowy na ciemnej ramie: ślimak, wirujące sprzęgło i żebrowany silnik, oś wzdłuż Y."""
    b = S.poziom < 0
    n = 24 if b else 8
    S.skrzynka(x - 0.36, x + 0.36, y - 0.72, y + 0.72, z, z + 0.2, 'rama')
    S.M = T(x, y, z + 0.62) @ Matrix.Rotation(90 * RAD, 4, 'X')      # +Z układu patrzy ku −Y, w stronę szyby
    S.toczona([(0.0, 0.62), (0.16, 0.6), (0.2, 0.5), (0.4, 0.44), (0.43, 0.3), (0.4, 0.16), (0.1, 0.12)][::-1], n, 'metal')
    S.toczona([(0.0, -0.66), (0.24, -0.62), (0.28, -0.55), (0.28, -0.12), (0.2, -0.08), (0.0, -0.08)][::1], n, 'lakier')
    S.M = None
    if b:
        for k in range(12):                                 # żebra silnika
            a = (k * 30 + 15) * RAD
            S.belka(V(x + 0.3 * math.cos(a), y + 0.14, z + 0.62 + 0.3 * math.sin(a)), V(x + 0.3 * math.cos(a), y + 0.54, z + 0.62 + 0.3 * math.sin(a)), 0.025, 0.06, 'lakier-2')
    S.rura([V(x, y - 0.3, z + 1.0), V(x, y - 0.3, z + 2.76)], 0.13, n=n, mat='metal')      # tłoczenie pod strop
    W = Ksztalt()                                           # sprzęgło
    W.wn = True
    W.M = T(x, y - 0.02, z + 0.62) @ Matrix.Rotation(90 * RAD, 4, 'X')
    W.toczona([(0.06, -0.1), (0.15, -0.08), (0.15, 0.1), (0.06, 0.12)], 6, 'zloto-ciche', gl=False)
    B.dodaj(0, 'ruch_sprzeglo_%d' % nr, W)
    B.ruch('ruch_sprzeglo_%d' % nr, 'obrot', (x, y - 0.02, z + 0.62), (0, 1, 0), okres=0.8 + 0.1 * nr, cien=False, opis='Sprzęgło pompy wiruje.')


def pompownia(B, lod):
    """Przepompownia na trasie rur: przeszklony pawilon, w środku dwie pompy z wirującymi sprzęgłami. Rury przechodzą przez oba szczyty."""
    S = Ksztalt()
    b = S.poziom < 0
    x0, x1, y0, y1, h = -6.0, 6.0, -3.3, 3.3, 4.6
    ob = E.budynek(S, lod, x0, x1, y0, y1, h, z0=0.1, r=1.1, f=0.45, attyka=0.3, mat='lakier')
    if not lod:                                             # ława pod zbocze
        E.pas_sciany(S, ob, -3.0, 0.42, 0.12, 'rama', zamk=True, spod=False)
        E.pas_sciany(S, ob, h - 1.02, h - 0.9, 0.07, 'zloto', zamk=True)
    else:
        S.skrzynka(x0 - 0.1, x1 + 0.1, y0 - 0.1, y1 + 0.1, -3.0, 0.4, 'rama', gora='brak')
    # front: prawdziwe szkło, za nim jasna sala; ściana budynku stoi przed nim, więc sala wystaje przed fasadę jako gablota
    gx0, gx1, yg = -4.6, 2.6, y0 - 1.75
    if lod:
        S.skrzynka(gx0, gx1, yg, y0, 0.1, 3.3, 'lakier', gora='dach', boki=dict(N=None))
        E.okna(S, 1, (gx0 + 0.15, yg), (gx1 - 0.15, yg), 0.5, 3.0, 1, 'szklo-hali')
    else:
        S.skrzynka(gx0 - 0.1, gx1 + 0.1, yg - 0.08, y0, 3.12, 3.36, 'lakier', gora='dach', spod='okladzina-2', boki=dict(N=None))
        S.skrzynka(gx0 - 0.1, gx1 + 0.1, yg - 0.05, y0, -2.0, 0.34, 'rama', gora='rama', boki=dict(N=None))
        m = 4
        for i in range(m):
            a, c = gx0 + (gx1 - gx0) * i / m, gx0 + (gx1 - gx0) * (i + 1) / m
            S.tafla([V(a + 0.06, yg, 0.36), V(c - 0.06, yg, 0.36), V(c - 0.06, yg, 3.1), V(a + 0.06, yg, 3.1)], 'szyba')
        for i in range(m + 1):
            x = gx0 + (gx1 - gx0) * i / m
            S.belka(V(x, yg, 0.34), V(x, yg, 3.12), 0.1, 0.1, 'rama')
        for x, zn in ((gx0, -1), (gx1, 1)):
            q = [V(x, yg, 0.36), V(x, y0, 0.36), V(x, y0, 3.1), V(x, yg, 3.1)]
            S.tafla(q if zn > 0 else [q[1], q[0], q[3], q[2]], 'szyba')
        for x in (gx0 + 1.2, gx0 + 3.6, gx1 - 1.2):
            B.lampa(x, yg + 0.8, 2.95, moc=0.9)
        S.wn = True
        S.f([V(gx0, y0 - 0.02, 0.34), V(gx1, y0 - 0.02, 0.34), V(gx1, y0 - 0.02, 3.12), V(gx0, y0 - 0.02, 3.12)], 'okladzina')
        S.f([V(gx0, yg, 0.345), V(gx1, yg, 0.345), V(gx1, y0, 0.345), V(gx0, y0, 0.345)], 'okladzina-3')
        S.skrzynka(-0.75, 1.75, y0 - 0.12, y0 - 0.03, 1.35, 2.65, 'rama')      # schemat trasy na ścianie
        S.skrzynka(-0.65, 1.65, y0 - 0.15, y0 - 0.12, 1.45, 2.55, 'ladunek', boki=dict(N=None))
        S.skrzynka(-0.1, 1.1, y0 - 0.95, y0 - 0.5, 0.34, 1.25, 'lakier', gora='lampa-energii')      # pulpit
        for k, x in enumerate((-3.95, -2.25)):
            _pompa(S, B, x, (yg + y0) / 2 + 0.05, 0.345, k + 1)
        czlowiek(S, T(0.5, y0 - 1.25, 0.345) @ Rz(176), 3)
        czlowiek(S, T(-3.05, yg + 0.42, 0.345) @ Rz(200), 6)
        S.wn = False
        E.portal(S, B, 0, T(4.4, y0 - 0.85, 0), glebia=1.05, w=0.95, zg=2.35, z=0.1, wejscie='M_wejscie')
    for x, zn in ((x0, -1), (x1, 1)):                       # tuleje, w które wchodzą rury
        for y, r in (WODA, SCIEK):
            a = V(x, y, OS_RUR)
            S.os(a + V(zn * 0.24, 0, 0), a - V(zn * 0.1, 0, 0), r + 0.16, r + 0.16, 6 if lod else (40 if b else 12), 'rama', kap0='rama')
            if not lod:
                S.os(a + V(zn * 0.3, 0, 0), a + V(zn * 0.23, 0, 0), r + 0.07, r + 0.07, 40 if b else 12, 'zloto', kap0='zloto')
    if not lod:
        for i in range(3):
            x = -4.0 + 2.3 * i
            S.tafla([V(x, 0.2, h + 0.12), V(x + 2.05, 0.2, h + 0.12), V(x + 2.05, 2.3, h + 0.62), V(x, 2.3, h + 0.62)], 'solar')
            S.skrzynka(x, x + 2.05, 2.26, 2.32, h - 0.3, h + 0.6, 'rama')
    else:
        S.tafla([V(-4.0, 0.2, h + 0.15), V(2.65, 0.2, h + 0.15), V(2.65, 2.3, h + 0.6), V(-4.0, 2.3, h + 0.6)], 'solar')
    E.wentylator(S, B, lod, 1, 4.0, 1.2, h - 0.3, 0.8, 0.5, okres=2.6)
    B.dodaj(lod, B.nazwa, S)

    def linia(S, m):                                        # linia światła po krawędzi dachu
        if lod:
            E.pas_sciany(S, E.obly(x0, x1, y0, y1, 1.1, 1), h - 0.8, h - 0.62, 0.06, m, zamk=True, spod=False)
        else:
            E.pas_sciany(S, E.obly(x0, x1, y0, y1, 1.1, 3), h - 0.78, h - 0.66, 0.035, m, zamk=True, spod=False)
    stany(B, lod, 'stan', (0, 0, h - 0.7), linia)


def _plyta_stacji(S, lod, dl=6.5, gl=5.0):
    """Mała działka stacji przy ulicy: płyta głęboko w gruncie i niska ścianka z tyłu."""
    b = S.poziom < 0
    S.skrzynka(-dl / 2, dl / 2, -gl / 2, gl / 2, -3.0, 0.28, 'okladzina-2', gora='nawierzchnia', f=0.0 if S.poziom >= 0 else 0.12)
    if lod:
        S.skrzynka(-dl / 2, dl / 2, gl / 2 - 0.3, gl / 2, 0.28, 2.5, 'lakier')
        return
    ob = [(dl / 2 - 0.12, -0.6), (dl / 2 - 0.12, gl / 2 - 0.9), (dl / 2 - 0.9, gl / 2 - 0.12), (-dl / 2 + 0.9, gl / 2 - 0.12), (-dl / 2 + 0.12, gl / 2 - 0.9), (-dl / 2 + 0.12, -0.6)]
    if b:
        r, P = 0.78, [ob[0]]
        for cx, a0 in ((dl / 2 - 0.9, 0), (-dl / 2 + 0.9, 90)):
            P += [(cx + r * math.cos((a0 + 90 * i / 14) * RAD), gl / 2 - 0.9 + r * math.sin((a0 + 90 * i / 14) * RAD)) for i in range(15)]
        ob = P + [ob[-1]]
    S.pas(ob, 0.28, 2.3, -0.26, 0.0, 'lakier', konce=True)
    E.pas_sciany(S, ob, 2.02, 2.12, 0.03, 'zloto-ciche')
    S.pas(ob, 2.3, 2.4, -0.3, 0.04, 'rama', konce=True)
    # wewnętrzna strona ścianki
    S.pas(list(reversed(ob)), 0.28, 2.3, 0.0, 0.262, 'okladzina-2', konce=False)


def _slupek_stanu(B, S, lod, x, y):
    """Smukły słupek z lampką stanu przy ulicy."""
    S.M = T(x, y)
    if lod:
        S.toczona([(0.11, 0.28), (0.07, 3.0)], 3, 'rama')
    else:
        b = S.poziom < 0
        S.toczona([(0.2, 0.27), (0.2, 0.36), (0.1, 0.4), (0.07, 3.0), (0.12, 3.02), (0.12, 3.1), (0, 3.1)] if b else [(0.16, 0.27), (0.09, 0.42), (0.07, 3.05)], 14 if b else 6, 'rama')
    S.M = None
    stany(B, lod, 'stan', (x, y, 3.1), lambda Q, m: _lampka(Q, lod, x, y, 3.08, m, 1.25))


def stacja_prad(B, lod):
    """Podłączenie linii do sieci miasta: transformator, szafa rozdzielcza i słupek ze stanem linii."""
    S = Ksztalt()
    b = S.poziom < 0
    _plyta_stacji(S, lod)
    szczyty = E.transformator(S, lod, -1.35, 0.55, 90, 0.62)
    if lod:
        S.skrzynka(0.9, 2.7, 0.7, 1.75, 0.28, 2.1, 'rama', gora='lakier')
    else:
        S.skrzynka(0.85, 2.75, 0.62, 1.78, 0.28, 0.42, 'rama')
        S.skrzynka(0.9, 2.7, 0.7, 1.75, 0.42, 2.15, 'lakier', gora='rama', f=0.0 if not b else 0.12)
        for k in range(3):                                  # drzwi szafy z żaluzją i uchwytem
            x = 0.96 + k * 0.58
            S.skrzynka(x, x + 0.52, 0.66, 0.7, 0.5, 2.05, 'okladzina-2', boki=dict(N=None))
            S.skrzynka(x + 0.08, x + 0.44, 0.64, 0.66, 1.55, 1.9, 'rama', boki=dict(N=None))
            S.skrzynka(x + 0.42, x + 0.46, 0.62, 0.66, 1.05, 1.35, 'zloto-ciche', boki=dict(N=None))
        for q, y in zip(szczyty, (-0.1, 0.05, 0.2)):        # kable z transformatora do szafy
            a, c = V(*q), V(0.92, 1.1 + y, 2.12)
            ile = 14 if b else 3
            S.rura([a.lerp(c, u) + V(0, 0, -0.45 * math.sin(math.pi * u)) for u in (i / ile for i in range(ile + 1))], 0.035, n=3, mat='rama')
        if b:
            import tn_detal as D
            D.studzienka(S, 1.9, -1.4, 0.285, 0.38)
    _slupek_stanu(B, S, lod, 2.75, -1.9)
    B.dodaj(lod, B.nazwa, S)
    if not lod:
        B.punkt('M_wejscie', (0.0, -2.6, 0.28), (0, -1, 0))


def stacja_woda(B, lod):
    """Podłączenie rur do sieci miasta: obie rury wychodzą z ziemi, przechodzą przez zawory i liczniki i wracają pod ulicę."""
    S = Ksztalt()
    b = S.poziom < 0
    _plyta_stacji(S, lod)
    for x, r, mat, zn in ((-1.7, 0.36, 'metal', 1), (0.1, 0.3, 'sciek', 1)):
        P = [V(x, 1.35, 0.1), V(x, 1.35, 1.35), V(x, -1.25, 1.35), V(x, -1.25, 0.1)]
        E.rurociag(S, lod, P, r, 10, kolana=0.75, kolnierze=False, mat=mat)
        for y in (1.35, -1.25):                             # kołnierze przy płycie
            S.M = T(x, y)
            S.toczona([(r + 0.12, 0.27), (r + 0.12, 0.42), (r, 0.44)] if not lod else [(r + 0.14, 0.28), (r + 0.14, 0.44), (r, 0.44)], 5 if lod else (30 if b else 10), 'rama')
            S.M = None
        S.M = T(x, 0.05, 1.35) @ Matrix.Rotation(-90 * RAD, 4, 'X')      # licznik: gruby bęben ze złotym pasem
        n = 6 if lod else (36 if b else 10)
        S.toczona([(r, -0.62), (r + 0.14, -0.52), (r + 0.14, 0.52), (r, 0.62)], n, 'lakier')
        if not lod:
            S.toczona([(r + 0.14, -0.09), (r + 0.165, -0.07), (r + 0.165, 0.07), (r + 0.14, 0.09)], n, 'zloto-ciche')
        S.M = None
        if lod:
            continue
        # koło zaworu nad rurą
        z = 1.35 + r
        S.M = T(x, -0.78)
        S.toczona([(0.12, z - 0.04), (0.12, z + 0.3), (0.05, z + 0.32), (0.05, z + 0.52)], 12 if b else 5, 'rama')
        S.M = None
        k = 24 if b else 8
        S.rura([V(x + 0.24 * math.cos(2 * math.pi * i / k), -0.78 + 0.24 * math.sin(2 * math.pi * i / k), z + 0.5) for i in range(k + 1)], 0.026, n=4, mat='zloto-ciche')
        for a in (0, 90):
            S.belka(V(x - 0.23 * math.cos(a * RAD), -0.78 - 0.23 * math.sin(a * RAD), z + 0.5), V(x + 0.23 * math.cos(a * RAD), -0.78 + 0.23 * math.sin(a * RAD), z + 0.5), 0.028, 0.028, 'zloto-ciche')
    if lod:
        S.skrzynka(1.4, 2.7, 0.9, 1.75, 0.28, 1.95, 'rama', gora='lakier')
    else:
        S.skrzynka(1.35, 2.75, 0.84, 1.8, 0.28, 0.4, 'rama')
        S.skrzynka(1.4, 2.7, 0.9, 1.75, 0.4, 1.95, 'lakier', gora='rama', f=0.0 if not b else 0.12)
        for k in range(2):
            x = 1.46 + k * 0.62
            S.skrzynka(x, x + 0.56, 0.86, 0.9, 0.48, 1.85, 'okladzina-2', boki=dict(N=None))
            S.skrzynka(x + 0.08, x + 0.48, 0.84, 0.86, 1.4, 1.72, 'rama', boki=dict(N=None))
        if b:
            import tn_detal as D
            D.studzienka(S, 1.9, -1.4, 0.285, 0.38)
    _slupek_stanu(B, S, lod, 2.75, -1.9)
    B.dodaj(lod, B.nazwa, S)
    if not lod:
        B.punkt('M_wejscie', (0.0, -2.6, 0.28), (0, -1, 0))
