# PASY OD PLANETY: mały pas z naprzeciwka obok dzisiejszego (Y −2200), wielki pas z naprzeciwka (−3550, ten sam przekrój co pas
# główny) i mały pas dolny z lotem (−5150, 1450 m niżej). Szyny mają tę samą siatkę co reszta trasy, tylko przesuniętą. Niesie je
# konstrukcja podwieszona POD szynami, inna w każdym otoczeniu (rodziny niżej); nic nie wystaje ponad szyny wyżej niż cienkie czubki
# wręg, więc planeta zostaje odkryta. Umowa jak w modułach otoczeń: `odmiana(n)` → klucz, `ODMIANY[klucz]()` → część albo lista części.
#
#   Struna (240–396, 510–745)   ten plik: „wachlarz” — wręga od brzucha pasa głównego dołem pod wszystkimi pasami do czubka za wielką
#                               szyną, hak dolnego pasa, cięciwa po czubkach; co piąte przęsło (n % 5 == 2, razem z „uchem igły”) węzeł
#   Akwedukt, pas fabryczny, Grzbiet, zejście, kotwice, portale: `powrot_<rodzina>.py`, wczytywane dopiero, gdy stoją w miejscu
#
# Skrajnie (kontrola ich jeszcze nie zna): wielki pas |ΔY| ≤ 1000, Z −450…+700; małe |ΔY| ≤ 300, Z −250…+300 od własnej osi.
import math
import numpy as np
import warsztat as w
import siatki as R
import szyny
import obwod
import powrot_narz as N
from siatki import K, V3
from barwy import *

Y_DUZY, Y_MALY, Y_DOLNY, Z_DOLNY = obwod.Y_POWROTU, obwod.Y_MALY, obwod.Y_DOLNY, obwod.Z_DOLNY
L, X0, X1 = szyny.L, szyny.X0, szyny.X1
Y_KRANIEC = -5600.0                                  # dalej od toru konstrukcja nie sięga
CO_ILE = 5


class przesun:
    """Wszystko, co wpadnie do buforów w środku `with`, staje `dy`, `dz` dalej."""
    def __init__(s, dy, dz=0.0): s.d = V3(0, dy, dz)
    def __enter__(s): R.z_warsztatu(); s.n = len(R.B.v)
    def __exit__(s, *_):
        R.z_warsztatu()
        for q in R.B.v[s.n:]: q += s.d


def _mala(y, cewek, z=0.0):
    """Lekka klinga małego pasa (przekrój pasa wewnętrznego) na osi `y`."""
    with przesun(y - szyny.Y_WEWN, z): szyny._wyciag(szyny.profil_wewn()); szyny.cewki('W', cewek, szyny.GLOWA['W'])


def szyny_powrotu(cewek=szyny.CEWKI_ODKRYTE):
    """Przęsło szyn od planety: wielka klinga i dwie małe."""
    with przesun(Y_DUZY): szyny._glowna(cewek); szyny.okna_brzucha(); szyny.wozek(120, 420, -502, 30)
    _mala(Y_MALY, cewek); _mala(Y_DOLNY, cewek, Z_DOLNY)
    return R.czesc('Trasa · szyny powrotu', 'przeslo', szyny=True)


def szyny_do_kurtyny(n, cewek=szyny.CEWKI_ODKRYTE):
    """Szyny przęsła z portalem (856, 161): ten sam przekrój, ucięte na kurtynie światła. Dla innych przęseł → `szyny_powrotu`."""
    x0, x1 = zasieg_szyn(n); cz = (x1 - x0) / L; ile = max(1, round(cewek * cz))
    def mala(y, z=0.0):
        with przesun(y - szyny.Y_WEWN, z): szyny._wyciag(szyny.profil_wewn(), x0, x1); szyny.cewki('W', ile, szyny.GLOWA['W'], x0, x1)
    with przesun(Y_DUZY): szyny._glowna(ile, None, x0, x1, cz)
    mala(Y_MALY); mala(Y_DOLNY, Z_DOLNY)
    return R.czesc(f'Trasa · szyny powrotu do kurtyny {n}', 'przeslo', szyny=True)


def spod(pas, y):
    """Spód klingi nowego pasa w punkcie `y` przęsła: (z, normalna na zewnątrz). pas: 'duzy', 'maly', 'dolny'."""
    if pas == 'duzy': return szyny.brzeg('glowna', y - Y_DUZY)
    z, n = szyny.brzeg('wewnetrzna', y - (Y_MALY if pas == 'maly' else Y_DOLNY) + szyny.Y_WEWN); return z + (Z_DOLNY if pas == 'dolny' else 0.0), n


# ── Wachlarz „Struny”: wręga podwieszona pod szynami ──
WY_YZ = ((-40, -748), (-620, -960), (-1400, -1090), (-2200, -1140), (-2950, -1110), (-3600, -1000), (-4200, -800), (-4700, -520), (-5060, -180), (-5260, 230))
WY_X = (150, 120, 60, -10, -70, -130, -200, -290, -390, -500)
WY_CI = (760, 500, 380, 340, 330, 300, 250, 190, 120, 20)
WY_GR = (120, 104, 96, 96, 100, 92, 74, 54, 34, 6)
POD_PASAMI = w.nowy_kolor('Powrót • wręga pod pasami', (.150, .152, .146))      # jak korzeń płetwy Struny: ciemniejsza od kling, w biegu nie robi jasnych łuków w prześwitach
T_JASNE = .60                                        # odtąd wręga wychodzi spod pasów: jasny grzbiet, okna, balkony


def wrega_geom(n):
    C = np.stack([np.array(WY_X, float), *np.array(WY_YZ, float).T], 1); t = np.linspace(0, 1, n + 1); s = np.linspace(0, 1, len(WY_CI))
    return R.krzywa(C, n), R.wart(s, WY_CI, t), R.wart(s, WY_GR, t)


CZUBEK = wrega_geom(400)[0][-1]
ZWIS = 50.0
LINY = ((-5, 0, 4.4, GRA), (5, 0, 4.4, GRA), (0, 4, 3.2, NITKA))


def os_cieciwy(x):
    """Cięciwa po czubkach wręg: (y, z) w punkcie x. Zwis między wręgami, na styku przęseł ta sama wysokość."""
    u = ((np.asarray(x, float) - CZUBEK[0]) / L) % 1; return CZUBEK[1], CZUBEK[2] - 12 - ZWIS * 4 * u * (1 - u)


def cieciwa(siodlo=True):
    """Dwie liny nośne i nitka światła po czubkach; klamry, gondola obsługi i wrzeciono na czubku."""
    X = np.unique(np.concatenate([np.linspace(-946, CZUBEK[0], 9), np.linspace(CZUBEK[0], 946, 15)])); y, z = os_cieciwy(X)
    for dy, dz, r, m in LINY: N.lina(X, y + dy, z + dz, r, m)
    for i in range(10):
        x = -946 + (i + .5) * L / 10
        if abs(x - CZUBEK[0]) > 110: R.pudlo(x, y, float(os_cieciwy(x)[1]) - 5, 8, 21, 8, MOS, 2)
    x = 310.0; zz = float(os_cieciwy(x)[1]); R.pudlo(x, y, zz + 6, 24, 8, 4, GRA, 1); [R.pudlo(x + d, y, zz + 2, 3, 14, 8, MOS, 1) for d in (-8, 8)]; R.pudlo(x, y, zz - 26, 20, 9, 10, PORC, 2.5); R.pudlo(x, y + 4.7, zz - 20, 15, .5, 3.2, w.soft, 0); [R.pudlo(x + d, y, zz - 16, 1.2, 1.2, 20, GRA, 0) for d in (-7, 7)]
    if siodlo: R.toczenie(CZUBEK + V3(-96, 0, -12), (1, 0, 0), [(0, 0, PORC), (0, 6, PORC), (30, 12, PORC), (62, 16.5, PORC), (84, 17.5, GRA), (86, 16, LAMPKA), (93, 16, GRA), (95, 17.5, PORC), (118, 16.5, PORC), (160, 11, PORC), (196, 6, PORC), (196, 0, PORC)], PORC, 12, 30)


def wrega(n=46, do=1.0):
    """Wręga: ostrze grzbietem do szyn. Pod pasami ciemna (w biegu nie zlewa się w jasny dywan), od `T_JASNE` jasna, z oknami załogi."""
    C, ci, gr = wrega_geom(400); i = np.round(np.linspace(0, do, n + 1) * 400).astype(int); C, ci, gr = C[i], ci[i], gr[i]
    U, Nn = N.ostrze(C, ci, gr, (.12, 1.1), (T_JASNE / do, .93 / do) if do == 1 else None, GLEBIA, mos_od=.10, jasne_od=T_JASNE / do, ciemny=POD_PASAMI); return C, ci, gr, U, Nn


def stopy(C, bez=()):
    """Słupy od wręgi do brzuchów kling: dwa pod wielką szyną, jeden pod małą z naprzeciwka."""
    for k, (y, pas, szer, wys) in enumerate(((Y_DUZY + 180, 'duzy', 170, 34), (Y_DUZY - 60, 'duzy', 170, 34), (Y_MALY - 6, 'maly', 90, 20))):
        if k in bez: continue
        z, n = spod(pas, y); i = int(np.argmin(np.abs(C[:, 1] - y))); N.stopa(V3(C[i][0], y, C[i][2] + 20), y, z, n, szer, wys)
    y0 = Y_DUZY - 60; i = int(np.argmin(np.abs(C[:, 1] - y0)))                 # pomost obsługi przy cokole pod wielką szyną: skala człowieka
    R.pudlo(C[i][0] + 230, y0, C[i][2] + 44, 300, 26, 4, KOSC, 1); szyny.wozek(C[i][0] + 200, y0, C[i][2] + 48, 12); szyny.wozek(C[i][0] + 300, y0, C[i][2] + 48, 9)
    for k, xx in enumerate((150, 162, 174, 330)): R.pudlo(C[i][0] + xx, y0 + 6, C[i][2] + 48, 10, 5, 5, (MOS, TYT, KOSC)[k % 3], .6)
    R.pudlo(C[i][0] + 230, y0, C[i][2] + 20, 14, 14, 24, GLEBIA, 0)


HAK_YZ = ((-4330, -790), (-4405, -1150), (-4525, -1520), (-4690, -1805), (-4900, -1925), (-5055, -1890), (-5112, -1856))


def hak(C):
    """Hak dolnego pasa: dwa sierpy schodzą z wręgi OBOK skrajni pasa, podchodzą pod klingę od dołu i trzymają ją w kołysce z zaciskami.
    Od planety (z dołu i z pasa dolnego) rysuje je mosiężna krawędź i nitka światła, na łokciu latarnia."""
    i = int(np.argmin(np.abs(C[:, 1] - HAK_YZ[0][0]))); x0 = C[i][0]; yz = np.array(HAK_YZ, float); s = np.linspace(0, 1, len(yz))
    for zn in (-1, 1):
        P = np.column_stack([x0 + zn * R.wart((0, .3, 1), (34, 60, 132), s), yz]); P[0, 2] = C[i][2] - 30
        Q, U, Nn = N.listwa(P, (64, 46, 36, 34, 36, 44, 60), (38, 30, 24, 22, 22, 26, 30), RAMIE, MOS, n=18)
        R.siec(np.stack([Q + U * 0 + Nn * 0 + V3(zn * .52, 0, 0) * np.interp(np.linspace(0, 1, 19), s, (64, 46, 36, 34, 36, 44, 60))[:, None] + d for d in (Nn * -1.4, Nn * 1.4)], 1), K(NITKA), kat=5, odwroc=True)
        R.siec(np.stack([Q + V3(zn * .52, 0, 0) * np.interp(np.linspace(0, 1, 19), s, (64, 46, 36, 34, 36, 44, 60))[:, None] + d for d in (Nn * -1.4, Nn * 1.4)], 1), K(NITKA), kat=5)
    R.rura([V3(x0 - 60, *yz[2]), V3(x0 + 60, *yz[2])], 9, MOS, 6); R.rura([V3(x0 - 118, *yz[4]), V3(x0 + 118, *yz[4])], 8, MOS, 6)      # rozpory sierpów
    N.kula_swiatla(V3(x0, yz[4][0] + 20, yz[4][1] - 26), 7)
    # kołyska: siodło dopasowane do brzucha klingi, z wargami, które obejmują jej krawędzie poniżej skrajni
    P = np.array(((-134, -318), (-138, -338), (-12, -388), (96, -416), (144, -352), (139, -330), (123, -338), (92, -378), (-6, -352), (-117, -316)), float) + (Y_DOLNY, Z_DOLNY)
    R.wyciag(P, [MOS, RAMIE, K(RAMIE, .8), RAMIE, MOS, GRA, GRA, GRA, GRA, GRA], x0 - 170, x0 + 170, konce=RAMIE)
    for yy, zz in ((Y_DOLNY - 139.2, Z_DOLNY - 328), (Y_DOLNY + 145.2, Z_DOLNY - 341)): R.pudlo(x0, yy, zz - 3, 300, 1.2, 6, LAMPKA, 0)
    for xx in (-150, -75, 0, 75, 150): R.pudlo(x0 + xx, Y_DOLNY + 40, Z_DOLNY - 414, 10, 230, 16, GLEBIA, 3, spod=True)
    for zn in (-1, 1): R.rura([V3(x0 + zn * 132, Y_DOLNY + 30, Z_DOLNY - 396), V3(x0 + zn * 132, *yz[-1]) + V3(0, -6, -4)], 14, RAMIE, 6)


def wachlarz():
    C, ci, gr, U, Nn = wrega(); N.detal(C, ci, gr, U, Nn, T_JASNE + .02, .93, grupy=(.30, .72), pieter=5); N.detal(C, ci, gr, U, Nn, .07, T_JASNE - .02, 7, grupy=(.13, .46, .70), pieter=4, winda=False); stopy(C); hak(C); cieciwa()
    return R.czesc('Powrót · wachlarz Struny', 'przeslo')


# ── Węzeł: przęsło wyróżnione, w fazie z „uchem igły” po drugiej stronie toru ──
T_ROZ = .62
def ucho(n=30):
    """Czubek wręgi rozdwojony w oko, przez które przechodzi cięciwa; ostrza schodzą się w cienki szpic 150 m nad nią."""
    C0, ci0, gr0 = wrega_geom(400); i0 = round(T_ROZ * 400); P = np.concatenate([C0[i0::20], [CZUBEK + V3(-45, -50, 150)]]); s = np.linspace(0, 1, len(P)); u = np.linspace(0, 1, n + 1); C1 = R.krzywa(P, n)
    c1 = R.wart(s, np.concatenate([ci0[i0::20][:-1] , [ci0[-40], 18]]), u); g1 = R.wart(s, np.concatenate([gr0[i0::20][:-1], [gr0[-60], 6]]), u)
    ic = int(np.argmin(np.abs(C1[:, 2] - (CZUBEK[2] - 12)))); uc = u[ic]; odch = 215 * np.sin(np.clip(u / uc * .5, 0, .5) * math.pi) ** .9 * np.where(u > uc, np.cos(np.clip((u - uc) / (1 - uc), 0, 1) * math.pi / 2) ** .8, 1)
    odch = np.maximum(odch, c1[0] * .24 * (1 - u / .14)); k = np.clip(u / .22, 0, 1)
    for zn in (-1, 1):
        C = C1.copy(); C[:, 0] += zn * odch; c2 = np.maximum(16, c1[0] * .52 * (1 - k) + c1 * .5 * k); g2 = g1 * (1 + .15 * k)
        U, Nn = N.ostrze(C, c2, g2, (.02, 1.1), (.06, .80), KOSC, odbij=-zn); N.detal(C, c2 * -zn, g2, U, Nn, .05, .62, 5 + zn, grupy=(.35, .80), pieter=4, winda=zn > 0)
    return C1, odch, ic


def stacja(C1, odch, ic):
    """Dławik w oku: cięciwa wchodzi w niego z obu stron, ramiona trzymają go między ostrzami, pod nim dwa przeszklone pokłady."""
    xc, hx = C1[ic][0], odch[ic]; y, z = CZUBEK[1], float(os_cieciwy(xc)[1])
    R.toczenie((xc - 150, y, z), (1, 0, 0), [(0, 8, GRA), (14, 18, MOS), (18, 19, PORC), (64, 36, PORC), (92, 40, MOS), (95, 40, GRA), (97, 34, LAMPKA), (112, 34, GRA), (114, 42, PORC), (138, 43, GRA), (140, 37, LAMPKA), (160, 37, GRA),
                                             (162, 43, PORC), (186, 42, GRA), (188, 34, LAMPKA), (203, 34, GRA), (205, 40, MOS), (208, 40, PORC), (236, 36, PORC), (282, 19, MOS), (286, 18, GRA), (300, 8, GRA)], PORC, 20, 28)
    for zn in (-1, 1):
        a, b = V3(xc + zn * 44, y, z), V3(xc + zn * (hx + 8), C1[ic][1] + 2, z)
        for d in (-19, 19): R.rura([a + V3(0, 0, d), (a + b) / 2 + V3(0, 0, d * .7), b + V3(0, 0, d * .5)], 5, SAT, 6)
    for q in (.34, .50):
        k = int(q * ic / .78); a = odch[k] - 5; yy, zz = C1[k][1], C1[k][2]; h = 10.0
        R.pudlo(C1[k][0], yy, zz - h / 2 - 3, a * 2, 40, 3, PORC, 0); R.pudlo(C1[k][0], yy, zz - h / 2, a * 2, 32, h, w.glazing, 0); R.pudlo(C1[k][0], yy, zz + h / 2, a * 2, 42, 4, PORC, 2); R.pudlo(C1[k][0], yy + 21.4, zz + h / 2 + 1, a * 1.96, 1.8, 1.6, w.strip, 0)
    R.toczenie(C1[-1] + V3(0, 0, -8), (-.05, -.10, 1), [(0, 8, GRA), (24, 6.5, MOS), (27, 5, LAMPKA), (42, 4, GRA), (44, 2, GRA), (110, .7, GRA)], GRA, 8)


def przystan(C):
    """Przystań obsługi podwieszona nad wręgą w prześwicie między małym a wielkim pasem: soczewka z pasem okien, lądowisko z wózkami, dwa pylony.
    Jedna na pięć przęseł, więc prześwit na planetę zostaje otwarty."""
    yc = -2672.0; i = int(np.argmin(np.abs(C[:, 1] - yc))); xc, zc = C[i][0], C[i][2] + 150
    R.toczenie((xc - 200, yc, zc), (1, 0, 0), [(0, 0, PORC), (0, 10, PORC), (40, 38, PORC), (110, 58, KOSC), (114, 60, GRA), (116, 56, w.glazing), (284, 56, GRA), (286, 60, KOSC), (290, 58, PORC), (360, 38, MOS), (364, 36, PORC), (400, 10, PORC), (400, 0, PORC)], PORC, 20, 28)
    los = np.random.default_rng(11)
    for a in (40, 62, 118, 140):                                               # rzędy okien na szklanym pasie, od góry (widzi je kamera z toru)
        q = math.radians(a); xs = np.linspace(xc - 80, xc + 80, 36); R.okna(np.stack([xs, np.full(36, yc + 56.6 * math.cos(q)), np.full(36, zc + 56.6 * math.sin(q))], 1), (0, -math.sin(q), math.cos(q)), los, 2.6, .7, .8, -.3, OKNO)
    for xx in (-200, 200): R.toczenie((xc + xx - 3, yc, zc), (1, 0, 0), [(0, 61, LAMPKA), (6, 61, LAMPKA)], LAMPKA, 20, 28)
    for xx in (-120, 120): N.listwa([V3(xc + xx, yc, C[i][2] + 30), V3(xc + xx * .8, yc, zc - 50)], (60, 40), (22, 16), RAMIE, MOS)
    R.pudlo(xc, yc - 150, zc - 34, 360, 150, 6, KOSC, 2); R.pudlo(xc, yc - 150, zc - 60, 300, 90, 26, GLEBIA, 6); R.pudlo(xc, yc - 223, zc - 28, 350, 2, 2, w.strip, 0)      # lądowisko od planety
    for xx, dl in ((-120, 16), (-60, 12), (40, 22), (130, 12)): szyny.wozek(xc + xx, yc - 150, zc - 28, dl)
    for xx in (-150, 150): R.rura([V3(xc + xx, yc - 190, zc - 40), V3(xc + xx * .5, yc - 120, C[i][2] + 30)], 7, RAMIE, 6)
    for xx in (-160, 0, 160): N.kula_swiatla(V3(xc + xx, yc - 218, zc - 24), 2.4, NITKA)


def wezel():
    C, ci, gr, U, Nn = wrega(32, T_ROZ + .012); N.detal(C, ci, gr, U, Nn, .11, .93, 7, grupy=(.13, .46, .70), pieter=4, winda=False); C1, odch, ic = ucho(); stacja(C1, odch, ic); stopy(C); hak(C); przystan(C); cieciwa(siodlo=False)
    return R.czesc('Powrót · węzeł Struny', 'wyroznione')


# ── Umowa z eksportem (jak w modułach otoczeń) ──
RODZINY = ((160, 161, 'powrot_portal'), (162, 238, 'powrot_grzbiet'), (239, 239, 'powrot_kotwica'), (397, 397, 'powrot_kotwica'), (398, 508, 'powrot_fabryka'), (509, 509, 'powrot_kotwica'), (746, 746, 'powrot_kotwica'), (747, 855, 'powrot_akwedukt'), (856, 857, 'powrot_portal'))      # (od, do, moduł): poza nimi Struna


def _rodzina(n):
    import importlib
    for a, b, m in RODZINY:
        if a <= n <= b: return importlib.import_module(m)


def zasieg_szyn(n):
    """Gdzie na przęśle `n` leżą szyny nowych pasów: (x od, x do) w układzie przęsła albo None, gdy ich nie ma (za kurtyną portalu).
    Portale stoją na 856 (Klif) i 161 (Brama); kurtyna jest 3060 m przed krawędzią miasta."""
    if n in (857, 160) or not 160 <= n <= 857: return None
    return (X0, -222.0) if n == 856 else (222.0, X1) if n == 161 else (X0, X1)


def odmiana(n):
    """Klucz konstrukcji pasów od planety na przęśle `n` (160–857); None — same szyny."""
    if m := _rodzina(n): return m.odmiana(n)
    return 'wezel' if n % CO_ILE == 2 else 'struna'


class _Odmiany(dict):
    """Odmiany rodzin dochodzą dopiero, gdy ktoś o nie zapyta: moduł rodziny wczytuje się tylko tam, gdzie stoi."""
    def __missing__(s, k):
        import importlib
        for _, _, m in RODZINY:
            q = importlib.import_module(m).ODMIANY
            if k in q: s.update(q); return q[k]
        raise KeyError(k)


ODMIANY = _Odmiany(struna=wachlarz, wezel=wezel)
