# PIRS PATROLOWY: pięć gniazd w rzędzie, między nimi opływowe palce, nad nimi łuki z lampami, z tyłu wspólny pancerny kaptur. Pod gniazdami hangary myśliwców.
# Układ gniazda: u wzdłuż (0 = płaszczyzna wylotu, w głąb ujemne), w od osi gniazda ku kosmosowi, z. Kilometry.
import numpy as np
import warsztat                                                     # noqa: F401
from bryly import Bufor, krzywa, norm, styczne, zaokr, gladko, PI
from miary import *
from scena import belka, walec, superelipsa, wyciag, tarcza, barierka, lico
import modele
import okrety
import sprzet
from tworzywa_w import *

POL = SKOK_GNIAZD / 2
D0, D1 = -.045, .026                                       # wierzch galerii dolnej i górnej
GAL = .112                                                 # krawędź galerii od osi gniazda


def _wierzch(u):
    """Wierzch palca: od czubka przy wylocie rośnie ku kapturowi."""
    return np.interp(u, [-.62, -.42, -.25, -.08, .04, .105], [.235, .150, .128, .112, .070, -.01])


def _polowa(u):
    """Połowa grubości palca na poziomie galerii."""
    return np.interp(u, [-.62, -.05, .03, .075, .105], [.080, .080, .062, .034, .004])


def palec(otwarty=False):
    """Palec między gniazdami, oś w w = 0. Zamknięty ma w środku wnęki sprzętu; otwarty (skrajny, od Słońca) to galerie na kolumnach."""
    B = Bufor(); U = np.concatenate([np.linspace(-.62, -.05, 12), np.linspace(-.04, .105, 16)]); dol = -.110
    if not otwarty:
        R_ = []
        for u in U:
            h, t = _pol(u), _polowa(u); p = [(-t, dol), (-t, D1 + .005), (-t, h - .030), (-t * .72, h - .006), (0, h), (t * .72, h - .006), (t, h - .030), (t, D1 + .005), (t, dol)]; R_.append([(u, w, z) for w, z in p])
        R_ = np.array(R_); B.siec(R_, [SCIANA, PANC_S, PANC_S, PANC_S, PANC_S, PANC_S, PANC_S, SCIANA])
        for zn in (-1, 1):                                                                              # złota linia pod gzymsem, od kaptura po czubek
            L = np.array([(u, zn * (_polowa(u) + .0006), _pol(u) - .034) for u in U]); B.siec(np.stack([L, L + [0, 0, .0045]], 1), ZLOTA_LINIA)
    else:
        for z0, z1, m in ((dol, D0 - .010, PANC_S), (D1 + .036, .1, PANC_S)):
            R_ = []
            for u in U: t = _polowa(u) * (1 if z0 == dol else .52); h = z1 if z0 == dol else max(_pol(u), z0 + .012); R_.append([(u, w, z) for w, z in ((-t, z0), (-t, h - .012), (-t * .7, h), (t * .7, h), (t, h - .012), (t, z0), (-t, z0))])
            B.siec(np.array(R_), m)
        L = np.array([(u, -(_polowa(u) * .52 + .0006), max(_pol(u), D1 + .05) - .022) for u in U]); B.siec(np.stack([L, L + [0, 0, .0045]], 1), ZLOTA_LINIA); B.siec(np.stack([L * [1, -1, 1], L * [1, -1, 1] + [0, 0, .0045]], 1), ZLOTA_LINIA)
        for u in np.arange(-.565, .02, .094):                                                              # kolumny: soczewki ustawione krawędzią do Słońca (45°)
            t = np.linspace(0, 2 * PI, 25)[:-1]; e = np.column_stack([np.cos(t) * .0225, np.sin(t) * .0070]); c = np.sqrt(.5); O = np.array([[c, -c], [-c, -c]]); z = np.array([D0 - .012, D0 + .012, (D0 + D1) / 2 + .015, D1 + .022, D1 + .040]); k = np.array([1.5, 1.05, .92, 1.05, 1.5]); C = np.column_stack([np.full(5, u), 0 * z, z]); B.ksztalt(C, np.tile([1.0, 0, 0], (5, 1)), np.tile([0, 1.0, 0], (5, 1)), (e @ O.T)[None] * k[:, None, None], PANC_S); walec(B, (u, 0, D0 + .004), (u, 0, D0 + .007), .0235, ZLOTO_S, 24)
    return B


_pol = _wierzch


def sciana(B, zn, otwarta, pelna=True):
    """Bok gniazda po stronie zn: dwie galerie, w środku wnęka szyn i szaf, nad górną galerią okładzina."""
    w0 = GN_SZER / 2; u0, u1 = -.60, .045; q = lambda a, b, m: B.pudlo((a[0], min(zn * a[1], zn * b[1]), a[2]), (b[0], max(zn * a[1], zn * b[1]), b[2]), m)
    for z, m in ((D0, GRANAT_S), (D1, PANC_S)):                                                             # płyty galerii z zaokrąglonym czołem
        U = np.linspace(u0, u1, 16); kr = GAL + .0 + .030 * gladko(-.02, .045, U); g = .0075; pr = []
        for u, k in zip(U, kr): pr.append([(u, zn * w, zz) for w, zz in ((w0 + .055, z - g), (k + .004, z - g), (k, z - g * .5), (k + .0006, z - .0004), (k + .0022, z), (w0 + .055, z))])
        B.siec(np.array(pr), [GRAFIT_S, m, m, m, POSADZKA_S], odwroc=zn > 0); L = np.array([(u, zn * (k - .0003), z - g * .62) for u, k in zip(U, kr)]); B.siec(np.stack([L, L + [0, 0, .0016]], 1), TURKUS_LINIA if z == D0 else BIALA_SLABA)
        if pelna: barierka(B, np.array([(u, zn * (k + .0028), z) for u, k in zip(U, kr)]), r=.00005, skok=.0026)
    for u in np.arange(u0 + .03, u1 - .02, .0235):                                                           # lampy pod galeriami i pod gzymsem
        q((u, w0 - .012, D1 - .0084), (u + .012, w0 - .009, D1 - .0076), BIALA_SLABA); q((u, w0 + .01, D0 - .0084), (u + .012, w0 + .013, D0 - .0076), BIALA_SLABA)
    if not otwarta:
        gl = w0 + .046; B.siec([[(u, zn * gl, D0), (u, zn * gl, D1 - .007)] for u in (u0, u1 - .03)], SCIANA)
        los = np.random.default_rng(5 if zn > 0 else 9)
        for i, u in enumerate(np.arange(u0 + .02, u1 - .05, .047)):                                          # we wnęce: szafy zasilania, bębny przewodów, windy amunicji, zbiorniki
            t = los.integers(0, 4); a = w0 + .024
            if t == 0:
                for k in range(3): q((u + k * .0105, a, D0), (u + .0088 + k * .0105, a + .012, D0 + .030), GRANAT_M); q((u + .001 + k * .0105, a - .0004, D0 + .021), (u + .0078 + k * .0105, a, D0 + .0225), TURKUS_LINIA)
            elif t == 1:
                for k in range(2): c = np.array([u + .009 + k * .019, zn * (a + .006), D0 + .015]); walec(B, c - [0, .006, 0], c + [0, .006, 0], .0085, GUMA, 24, .0022, .0012, ZOLTY); q((c[0] - .010, a, D0), (c[0] + .010, a + .013, D0 + .004), GRAFIT_M)
            elif t == 2: q((u, a + .004, D0), (u + .030, a + .016, D0 + .040), PANC_S); q((u + .003, a + .0032, D0 + .002), (u + .027, a + .004, D0 + .030), GRAFIT_M); q((u + .003, a + .0026, D0 + .0305), (u + .027, a + .004, D0 + .0325), ZOLTY_M); q((u + .0142, a + .0028, D0 + .002), (u + .0158, a + .004, D0 + .030), ZOLTY); q((u + .008, a + .0025, D0 + .035), (u + .022, a + .004, D0 + .037), CZERWONA)
            else:
                for k in range(3): walec(B, (u + .005 + k * .0105, zn * (a + .008), D0 + .002), (u + .005 + k * .0105, zn * (a + .008), D0 + .034), .0044, PANC_M, 18, .0005, .0016, ZLOTO_S); B.rura([[u + .005 + k * .0105, zn * (a + .008), D0 + .034], [u + .005 + k * .0105, zn * (a + .012), D1 - .008]], .0011, MIEDZ_S, 8)
        for z, r, m in ((D1 - .013, .0034, RURA), (D1 - .021, .0018, MIEDZ_S)): B.rura([[u0, zn * (w0 + .032), z], [u1 - .03, zn * (w0 + .032), z]], r, m, 12)
    # okładzina nad galerią górną: pochylone granatowe płyty, między nimi pancerne pilastry
    if not otwarta:
        for i, u in enumerate(np.arange(u0 + .004, u1 - .04, .047)):
            P = np.array([[(u + a, zn * (w0 - .0005), D1 + .004), (u + a, zn * (w0 - .003), D1 + .030), (u + a, zn * (w0 - .001), D1 + .050)] for a in (.004, .043)]); B.siec(P, GRANAT_S, odwroc=zn < 0); q((u - .004, w0 - .008, D1), (u + .004, w0 + .002, D1 + .062), PANC_S); q((u - .0008, w0 - .0086, D1 + .010), (u + .0008, w0 - .008, D1 + .050), BIALA_SLABA)


def magazynek(B, zn):
    """Ściana nad górną galerią gniazda gracza: podręczny magazyn rakiet, pompy chłodziwa i tablice przyłączy, w każdym polu coś innego."""
    w0 = GN_SZER / 2; q = lambda a, b, m: B.pudlo((a[0], min(zn * a[1], zn * b[1]), a[2]), (b[0], max(zn * a[1], zn * b[1]), b[2]), m)
    for i, u in enumerate(np.arange(-.596, .0, .047)):
        t = i % 3; a = w0 - .003
        if t == 0:                                                                                       # rakiety leżą w kołyskach, pięć warstw
            for k in range(5):
                z = D1 + .010 + k * .0085; walec(B, (u + .008, zn * (a - .0045), z), (u + .039, zn * (a - .0045), z), .0032, PANC_M, 16, .0004, .0020, GRANAT_M); walec(B, (u + .0385, zn * (a - .0045), z), (u + .0405, zn * (a - .0045), z), .0026, CZERWONA if k == 2 else ZLOTO_S, 16, r1=.0012)
            for x in (u + .012, u + .034): q((x - .0012, a - .009, D1), (x + .0012, a, D1 + .050), ZOLTY)
        elif t == 1:                                                                                     # pompa: dwa cylindry, kolektor, zawory
            for x in (u + .015, u + .031): walec(B, (x, zn * (a - .006), D1 + .002), (x, zn * (a - .006), D1 + .040), .0052, STAL_M, 22, .0007, .0022, ZLOTO_S); B.rura([[x, zn * (a - .006), D1 + .040], [x, zn * (a - .006), D1 + .047], [u + .043, zn * (a - .004), D1 + .047]], .0014, MIEDZ_S, 8)
            q((u + .007, a - .012, D1), (u + .039, a, D1 + .004), GRAFIT_M); q((u + .0215, a - .0075, D1 + .021), (u + .0245, a - .0068, D1 + .0225), ZIELONA)
        else:                                                                                            # tablica przyłączy pod okapem z lampą
            q((u + .008, a - .004, D1 + .006), (u + .039, a, D1 + .044), GRAFIT_M); q((u + .007, a - .010, D1 + .045), (u + .040, a, D1 + .048), PANC_M); q((u + .010, a - .0085, D1 + .0444), (u + .037, a - .0060, D1 + .0452), ROBOCZA)
            for k in range(6): c = np.array([u + .0125 + (k % 3) * .0105, zn * (a - .004), D1 + .016 + (k // 3) * .015]); walec(B, c, c - [0, zn * .0022, 0], .0036, (ZLOTO_S, STAL_M, MIEDZ_S)[k % 3], 18); walec(B, c, c - [0, zn * .0030, 0], .0020, GUMA, 14)


def posadzka(B):
    """Dno gniazda: rynna z miękkimi pachwinami, w osi złota linia, po bokach turkusowe, przy wylocie rozchyla się w wargę."""
    U = np.concatenate([np.linspace(-.60, -.02, 14), np.linspace(-.01, .085, 14)]); R_ = []
    for u in U:
        k = 1 + .30 * gladko(-.03, .085, u) ** 1.5; d = GN_DNO - .034 * gladko(.02, .085, u) ** 2; g = D0 - .008; pr = [(-.155, g), (-.146, g - .012), (-.128, d + .010), (-.105, d + .001), (-.070, d), (.070, d), (.105, d + .001), (.128, d + .010), (.146, g - .012), (.155, g)]; R_.append([(u, w * k if abs(w) < .12 else w * (1 + (k - 1) * .4), z) for w, z in pr])
    B.siec(np.array(R_), [PANC_S, PANC_S, GRAFIT_S, POSADZKA_S, POSADZKA_S, POSADZKA_S, GRAFIT_S, PANC_S, PANC_S], odwroc=True)
    for w, s, m in ((0, .0013, ZLOTA_LINIA), (-.058, .0007, TURKUS_LINIA), (.058, .0007, TURKUS_LINIA)): z = np.array([GN_DNO - .034 * gladko(.02, .085, u) ** 2 + .0016 for u in U]); B.siec(np.stack([np.column_stack([U, np.full(len(U), w - s), z]), np.column_stack([U, np.full(len(U), w + s), z])], 1), m)
    for u in np.arange(-.56, .02, .036):                                                                       # lampy w posadzce i zaczepy
        for w in (-.040, .040): B.toczenie((u, w, GN_DNO), (0, 0, 1), [(.0022, 0), (.0020, .0006), (.0014, .0007)], ZLOTO_S, 14); B.toczenie((u, w, GN_DNO + .0006), (0, 0, 1), [(.0013, 0), (0, .0001)], ROBOCZA, 10)


def luk(B, u, w_=.0125, h=.017):
    """Łuk nad gniazdem od gzymsu do gzymsu: pancerny grzbiet, od spodu rowek z lampami."""
    n = 41; t = np.linspace(-1, 1, n); y0 = max(_pol(u) - .020, .05); C = np.column_stack([np.full(n, u), t * (GN_SZER / 2 + .034), y0 + (.100 + .02) * (1 - np.abs(t) ** 2.35)]); T_ = styczne(C); X = np.array([1.0, 0, 0]); V = np.cross(X, T_); V = V * np.sign(V[:, 2:]); k = 1 + .9 * np.abs(t) ** 6
    S = [(-1, -.35), (-.8, .5), (-.35, .9), (.35, .9), (.8, .5), (1, -.35), (.62, -1), (.42, -1), (.36, -.55), (-.36, -.55), (-.42, -1), (-.62, -1)]; m = [PANC_S, PANC_S, PANC_S, PANC_S, PANC_S, PANC_CS, ZLOTO_S, GRAFIT_S, GRAFIT_S, GRAFIT_S, ZLOTO_S, PANC_CS]; B.ksztalt(C, np.tile(X, (n, 1)), V, np.array(S)[None] * np.stack([w_ * k, h * .5 * k], -1)[:, None, :], m)
    for i in range(5, n - 5, 3): c = C[i] - V[i] * h * .30; B.siec([[c - T_[i] * .0042 - X * .0032, c - T_[i] * .0042 + X * .0032], [c + T_[i] * .0042 - X * .0032, c + T_[i] * .0042 + X * .0032]], ROBOCZA)


def szyny_luku(B):
    """Dwie szyny pod łukami, wzdłuż gniazda: jeździ po nich wózek zasilania."""
    for w in (-.060, .060):
        z = .112 + .10 * (1 - (abs(w) / .184) ** 2.35) - .016
        belka(B, (-.30, w, z), (-.005, w, z), .0050, .0070, STAL_S); B.siec([[(u, w - .0012, z - .0037), (u, w + .0012, z - .0037)] for u in (-.29, -.01)], BIALA_SLABA)


def czolo(B, i):
    """Czoło pirsu pod gniazdem: warga, wnęka z trzema wylotami hangaru myśliwców, dolna warga. Wspólne dla całego skoku."""
    a, b = -POL, POL; p = [(.085, GN_DNO - .036), (.094, GN_DNO - .046), (.092, GN_DNO - .068), (.070, GN_DNO - .096), (.030, GN_DNO - .118), (-.030, GN_DNO - .132), (-.10, GN_DNO - .136), (-.165, GN_DNO - .15), (-.165, -.62), (-.05, -.635), (.045, -.655), (.085, -.70), (.080, -.76), (.03, -.82), (-.08, -.86), (-.10, DNO)]
    B.siec(np.array([[(u, w, z) for u, z in p] for w in (a, b)]), [PANC, PANC, PANC, PANC, ZLOTO, GRAFIT_D, GRAFIT_D, SCIANA, POSADZKA_S, PANC, PANC, PANC, PANC, GRANAT_D, GRAFIT_D]); B.siec([[(.0935, w, GN_DNO - .056), (.0935, w, GN_DNO - .050)] for w in (a, b)], ZLOTA_LINIA); B.siec([[(.0865, w, -.722), (.0865, w, -.716)] for w in (a, b)], TURKUS_LINIA)
    for k, w in enumerate((-.145, 0, .145)):                                                                       # wyloty hangaru: tunel, ramka, światło w głębi, pas startowy
        ob = superelipsa(.058, .046, 40, 4.5); z = -.435
        for x0, x1, s0, s1, m in ((-.160, -.120, 1.0, 1.0, PANC_S), (-.120, -.118, 1.0, .92, ZLOTO_S), (-.118, -.30, .92, .86, GRAFIT_S)): wyciag(B, ob * s0 if s0 == s1 else ob * s0, ((x0, w, z), (0, 1.0, 0), (0, 0, 1.0)), ((x1, w, z), (0, s1 / s0, 0), (0, 0, s1 / s0)), m)
        B.siec([[(-.29, w - .05, z - .036), (-.29, w + .05, z - .036)], [(.02, w - .04, z - .040), (.02, w + .04, z - .040)]], POSADZKA_S); B.siec([[(u, w - .0010, z - .0385), (u, w + .0010, z - .0385)] for u in (-.28, .015)], ZLOTA_LINIA)
        for u in (-.27, -.22, -.17): B.pudlo((u, w - .030, z + .037), (u + .02, w + .030, z + .0378), ROBOCZA)
        B.pudlo((-.30, w - .06, z - .05), (-.296, w + .06, z + .05), SCIANA)
        belka(B, (-.02, w - .062, z - .070), (-.02, w + .062, z - .070), .11, .05, PANC_CS); 
    for w in (a, b): belka(B, (-.10, w, -.26), (-.10, w, -.62), .13, .050, PANC, (0, 1.0, 0))


def kaptur(B):
    """Tył pirsu: jedna opływowa skorupa nad warsztatami gniazd, od nabrzeża po ostatni palec; w grzbiecie pas sterowni i czerpnie."""
    b0, b1 = B_GNIAZD[-1] - POL - .25, B_GNIAZD[0] + POL + .06; n = 34; t = np.linspace(0, 1, n); b = b0 + (b1 - b0) * t; k = np.sqrt(np.clip(1 - (np.clip((b - b1 + .34) / .34, 0, 1)) ** 2.4, .0, 1)); k = np.maximum(k, .10)
    pr = np.array([(-6.505, .150), (-6.445, .172), (-6.425, .205), (-6.445, .245), (-6.56, .330), (-6.75, .385), (-6.98, .385), (-7.25, .32), (-7.50, .20), (-7.68, .02), (-7.76, -.20), (-7.72, -.42), (-7.60, -.52), (-7.55, DNO)]); m = [ZLOTO, PANC, PANC, PANC, PANC, GRANAT_D, PANC, PANC, PANC, PANC, PANC, GRANAT_D, GRAFIT_D]; S, bok = zaokr(pr, [.0, .012, .016, .02, .05, .06, .06, .08, .08, .06, .05, .04, .02, 0], 4); m = np.array(m + [GRAFIT_D])[bok]
    R_ = []
    for bb, kk in zip(b, k): z = np.where(S[:, 1] > D0, D0 + (S[:, 1] - D0) * kk, S[:, 1]); x = -7.0 + (S[:, 0] + 7.0) * (.82 + .18 * kk); R_.append(np.column_stack([x, np.full(len(S), bb), z]))
    B.siec(np.array(R_), m[:-1]); P = np.array(R_[-1]); B.wielokat(P, PANC); B.siec([[(-6.4265, bb, .203), (-6.4265, bb, .2085)] for bb in (b0, b1 - .33)], ZLOTA_LINIA)
    for bb in np.arange(b0 + .15, b1 - .30, .23):                                                                   # pancerne pasy przez grzbiet, między nimi żaluzje chłodzenia
        q = np.array([(-6.50, .295), (-6.62, .368), (-6.78, .405), (-6.98, .405), (-7.26, .338), (-7.50, .218), (-7.69, .03)]); C = krzywa(np.column_stack([q[:, 0], np.full(7, bb), q[:, 1]]), 26); T_ = styczne(C); Y = np.array([0, 1.0, 0]); V = np.cross(T_, Y); V = V * np.sign(V[:, 2:] + 1e-9); B.ksztalt(C, np.tile(Y, (26, 1)), V, [(-.050, -.03), (-.040, .014), (.040, .014), (.050, -.03)], GRANAT_D, (GRANAT_D, GRANAT_D)); B.siec(np.stack([C + V * .0146 - Y * .004, C + V * .0146 + Y * .004], 1), ZLOTO_S)
        for j in range(5): x = -6.80 - j * .034; B.pudlo((x - .010, bb + .055, .380), (x + .010, bb + .175, .394), GRAFIT_S)
    # trzon pod gniazdami, widoczny z boku od kosmosu
    for x in np.arange(-7.35, -6.2, .23):                                                                            # pancerne pilastry i lampy na czole od kosmosu
        zt = np.interp(x, [-7.55, -6.62, -6.02], [-.50, -.13, -.13]) - .05; belka(B, (x, b1 + .012, DNO), (x, b1 + .012, zt), .070, .050, PANC_S, (0, 1.0, 0)); B.pudlo((x - .004, b1 + .036, DNO + .1), (x + .004, b1 + .040, zt - .06), ZLOTA_LINIA)
    for z in (-1.18, -.86): B.pudlo((-7.52, b1 - .01, z - .035), (-6.08, b1 + .022, z + .035), GRANAT_D)
    zb = zaokr([(-7.55, DNO), (-7.55, -.50), (-6.62, -.115), (-6.02, -.115), (-6.10, DNO)], [.02, .10, .05, .01, .01], 5)[0]; lico(B, np.column_stack([zb[:, 0], np.full(len(zb), b1), zb[:, 1]]), PANC)


def wieza_kontroli(B, x, b):
    """Wieża kontroli ruchu: opływowy trzon wyrasta z kaptura, na górze jeden pas sterowni pod okapem."""
    q = np.array([(-.02, 1.35, .17), (.16, 1.12, .125), (.36, .92, .085), (.56, .90, .075), (.70, 1.15, .105), (.755, 1.55, .150)]); n = 40; C = krzywa(np.column_stack([q[:, 0], q[:, 1] * .20, q[:, 2]]), n); e = superelipsa(1, 1, 48, 2.3); P = np.array([np.column_stack([x + e[:, 0] * a - .10 * gladko(0, .7, z), b + e[:, 1] * w, np.full(48, .30 + z)]) for z, a, w in C]); P = np.concatenate([P, P[:, :1]], 1); B.siec(P, PANC)
    for z0, a0, w0, z1, a1, w1, m in ((.755, .310, .150, .772, .330, .168, ZLOTO_S), (.772, .330, .168, .776, .300, .150, GRAFIT_S), (.776, .285, .140, .812, .310, .158, STEROWNIA_S), (.812, .345, .185, .824, .350, .188, PANC_S), (.824, .350, .188, .850, .250, .120, PANC_S), (.850, .250, .120, .862, .10, .05, PANC_S)):
        A = [np.column_stack([x - .10 + e[:, 0] * a, b + e[:, 1] * w, np.full(48, .30 + z)]) for z, a, w in ((z0, a0, w0), (z1, a1, w1))]; B.siec(np.stack([np.vstack([q, q[:1]]) for q in A]), m)
    B.siec([[(x - .10 + e[i % 48, 0] * .3475, b + e[i % 48, 1] * .1865, .30 + z) for i in range(49)] for z in (.8145, .8185)], ZLOTA_LINIA); walec(B, (x - .1, b, 1.155), (x - .1, b, 1.40), .008, STAL_S, 10, r1=.002); B.toczenie((x - .1, b, 1.40), (0, 0, 1), [(0, -.006), (.006, 0), (0, .006)], CZERWONA, 10)
    for zn in (-1, 1): walec(B, (x + .02, b + zn * .07, 1.15), (x + .02, b + zn * .07, 1.19), .012, GRAFIT_S, 14); B.toczenie((x + .02, b + zn * .07, 1.225), norm(np.array([1.0, zn * .5, .5])), [(.004, -.02), (.034, 0), (.040, .014), (.034, .008), (.006, -.006), (0, -.004)], PANC_S, 24)


def _w_gniezdzie(sc, i, u=0.0, w=0.0, z=0.0): M = np.eye(4); M[:3, 3] = (WYLOT + u, B_GNIAZD[i] + w, z); return M


def brzeg_burty(nazwa, x, pas=.004):
    """Brzeg kadłuba przy x: (połowa szerokości, dół, góra) w km."""
    q, P, N, C, I, M = modele.surowe(nazwa); P = okrety._obr(P) * .001; s = P[np.abs(P[:, 0] - x) < .003]; y = np.abs(s[:, 1]).max(); k = s[np.abs(s[:, 1]) > y - pas]; return y, k[:, 2].min(), k[:, 2].max()


def obsluga_gracza(sc):
    """Velox w uchwytach: dwie pary szczęk, paliwo od rufy, zasilanie z góry, trap dla załogi, podajnik rakiet."""
    b0, x0 = B_GRACZA, X_GRACZA; K, Kh = .17, .125; sz = GN_SZER / 2 + .010; zs = -.010; g = lambda dx, w, z: np.array([x0 + dx, b0 + w, z]); L = .585 * K
    for zn in (-1, 1):
        for z in (zs, .076):
            for k in range(6): X, Y, Z = sprzet.osie((0, -zn, 0)); sprzet.kosc(sc, 'szyna', g(-.26 + k * L, zn * (sz if z == zs else GN_SZER / 2 - .002), z), X, Y, Z, K)
        for dx in (-.040, .047): y, lo, hi = brzeg_burty('velox', dx); sprzet.uchwyt(sc, g(dx, zn * sz, zs), (0, -zn, 0), sz - y, lo, hi, K, Kh)
        if zn < 0: sprzet.ramie(sc, g(.020, zn * (GN_SZER / 2 - .002), .076), (0, -zn, 0), g(-.004, zn * .066, .050), (0, 0, 1.0), K, .16, 5.0, 'palnik')           # od strony Słońca zostaje czysty widok na pochylnię
    B = Bufor()
    y, lo, hi = brzeg_burty('velox', -.066); cel = g(-.066, -(y - .001), (lo + hi) / 2 + .001); q, os, C3 = sprzet.ramie(sc, g(-.100, -sz, zs), (0, 1.0, 0), cel, (0, -1.0, .10), K, .12, 14.0, 'zlacze')      # paliwo
    s = q + os * .017 * .12 + C3 * .058 * .12; sprzet.waz(B, [s, s + [-.010, -.006, .016], g(-.112, -.098, .006), g(-.122, -.128, -.020), g(-.124, -.152, -.026)], .0024, GUMA, 9); sprzet.waz(B, [s + [.002, 0, 0], s + [-.004, -.010, .012], g(-.104, -.100, -.001), g(-.113, -.128, -.024), g(-.115, -.152, -.030)], .0014, MIEDZ_S, 7)
    # zasilanie z szyny pod łukami: wózek z boku osi, żeby nie zasłaniał wylotu, i trzy przewody do gniazda w grzbiecie
    z = .112 + .10 * (1 - (.060 / .184) ** 2.35) - .016; B.pudlo(g(-.052, -.074, z - .013), g(-.024, -.046, z - .005), GRANAT_M); B.pudlo(g(-.047, -.069, z - .028), g(-.029, -.051, z - .013), PANC_M); walec(B, g(-.038, -.060, z - .028), g(-.038, -.060, z - .044), .0045, PANC_M, 20, .0009, .002, ZLOTO_S); walec(B, g(-.038, -.004, .044), g(-.038, -.002, .034), .0046, PANC_M, 24, .0010, .0020, ZLOTO_S)
    for k in (-1, 0, 1): sprzet.waz(B, [g(-.038 + k * .0028, -.060, z - .042), g(-.039 + k * .0040, -.057, z - .085), g(-.038 + k * .0036, -.030, .062), g(-.038 + k * .0022, -.006, .044)], .0006, GUMA, 0, 8, 30)
    # trap: kryty, przesuwny, od galerii górnej do włazu na burcie
    y, lo, hi = brzeg_burty('velox', .012); A, E = g(.016, GAL - .002, D1 + .0002), g(.012, y - .0015, hi + .0005); T_ = norm(E - A); U = norm(np.cross((0, 0, 1.0), T_)); V = np.cross(T_, U); d = np.linalg.norm(E - A)
    for t0, t1, k in ((-.02, .42, 1.0), (.36, .74, .88), (.68, 1.0, .77)):
        w, h = .0021 * k, .0027 * k; P0, P1 = A + T_ * d * t0, A + T_ * d * t1; wyciag(B, [(-w, 0), (w, 0), (w, .0002), (-w, .0002)], (P0, U, V), (P1, U, V), GRAFIT_M, (GRAFIT_M, GRAFIT_M)); wyciag(B, [(-w, h), (-w * .7, h * 1.18), (w * .7, h * 1.18), (w, h)], (P0, U, V), (P1, U, V), PANC_M, (PANC_M, PANC_M))
        for s_ in (-1, 1): wyciag(B, [(s_ * w, .0002), (s_ * w * 1.03, .0011 * k), (s_ * w * .97, .0011 * k)], (P0, U, V), (P1, U, V), PANC_M); wyciag(B, [(s_ * w * .98, .0011 * k), (s_ * w * .98, h), (s_ * w * .96, h)], (P0, U, V), (P1, U, V), SZKLO); wyciag(B, [(s_ * w * .5, h * 1.09), (s_ * w * .4, h * 1.09), (s_ * w * .4, h * 1.10)], (P0, U, V), (P1, U, V), BIALA_SLABA)
        for t in np.linspace(t0, t1, 7): c = A + T_ * d * t; wyciag(B, superelipsa(w * 1.12, h * .66, 20, 5, 0, h * .60), (c - T_ * .0002, U, V), (c + T_ * .0002, U, V), ZLOTO_S if t in (t0, t1) else PANC_M, (GRAFIT_M, GRAFIT_M))
    c = E + V * .0014; wyciag(B, superelipsa(.0030, .0032, 24, 4), (c - T_ * .0016, U, V), (c + T_ * .0012, U, V), GUMA, (GRAFIT_M, GRAFIT_M))
    # podajnik rakiet przy dziobie: taca na wysięgniku, na niej pojemniki, obok suwnica z jednym na hakach
    for k in range(5): walec(B, g(.040 + k * .0042, -.076, D0 + .022), g(.040 + k * .0042, -.062, D0 + .022), .0016, PANC_M, 14, .0002, .0012, GRANAT_M)
    B.pudlo(g(.036, -.118, D0 + .015), g(.062, -.058, D0 + .0195), ZOLTY); belka(B, g(.049, -.150, D0 + .004), g(.049, -.100, D0 + .015), .010, .008, STAL_M)
    sc.dodaj('obsługa gniazda gracza', B, 40)


def znaki(sc):
    """Numer gniazda na posadzce przed dziobem i na ścianie."""
    import brama
    brama.napis(sc, 'N1', (X_GRACZA + .128, B_GRACZA + .030, GN_DNO + .0006), (0, -1, 0), (1, 0, 0), .040, ZOLTY, .0002); brama.napis(sc, 'GNIAZDO N1', (WYLOT - .24, B_GRACZA - GN_SZER / 2 + .0085, D1 + .059), (-1, 0, 0), (0, 0, 1), .0105, PANC_M, .0008)


def zycie(sc):
    """Ludzie i wózki na galeriach gniazda gracza."""
    L, P = [], []; los = np.random.default_rng(12)
    for zn in (-1, 1):
        for z, w0, w1, n in ((D0, GAL + .004, GN_SZER / 2 + .016, 13), (D1, GAL + .004, GN_SZER / 2 - .014, 9)):
            for k in range(n): u = los.uniform(-.40, .02); w = los.uniform(w0, w1); L.append((WYLOT + u, B_GRACZA + zn * w, z, los.uniform(0, 6.28))); 
            for k in range(2): L.append((L[-1][0] + .0012, L[-1][1] + .0006 * zn, z, L[-1][3] + 3.0))
    for u, w, z, kurs, t in ((-.150, .128, D0, PI, 0), (-.105, .130, D0, 0, 1), (-.27, .128, D0, 0, 2), (-.17, -.127, D0, 0, 0), (-.235, -.130, D0, PI, 1), (-.33, -.128, D0, 0, 0), (-.045, -.131, D0, .1, 2), (-.20, .131, D1, 0, 1), (-.21, -.131, D1, PI, 1), (-.02, .133, D0, 0, 0)): P.append((WYLOT + u, B_GRACZA + w, z, kurs, t))
    for k in range(7): L.append((X_GRACZA + .016 + los.uniform(-.004, .02), B_GRACZA + GAL + los.uniform(.003, .012), D1, los.uniform(0, 6)))
    # wachta przy trapie i technicy przy barierce, wózek z rakietami czeka na podajnik
    for dx, w, k in ((-.0290, .1162, -1.4), (-.0302, .1172, -1.1), (-.0225, .1160, -1.9), (.0105, .1150, 0), (.0215, .1152, 3.1), (.0160, .1200, -1.6), (.0130, .1215, -1.2), (-.0060, .1225, .4)): L.append((X_GRACZA + dx, B_GRACZA + w, D1, k))
    P += [(X_GRACZA - .0100, B_GRACZA + .1275, D1, .06, 0), (X_GRACZA + .036, B_GRACZA + .1260, D1, PI, 1)]
    sprzet.ludzie(sc, L); sprzet.pojazdy(sc, P)


def zbuduj(sc, det=2, gracz=True):
    n = ILE_GNIAZD
    for i in range(n):
        wn = i == 0; pelna = det == 2 and wn
        a = Bufor(); sciana(a, 1, wn, pelna); sciana(a, -1, False, pelna); posadzka(a); magazynek(a, -1) if pelna else None
        for u in (-.335, -.225, -.115, -.005): luk(a, u)
        szyny_luku(a); czolo(a, i); a.przesun(lambda p, i=i: p + [WYLOT, B_GNIAZD[i], 0]); sc.dodaj(f'gniazdo N{i + 1}', a)
        sc.postaw('palec', lambda: palec(False), _w_gniezdzie(sc, i, 0, -POL))
    sc.postaw('palec otwarty', lambda: palec(True), _w_gniezdzie(sc, 0, 0, POL)); a = Bufor(); kaptur(a); wieza_kontroli(a, -7.02, 5.02); sc.dodaj('kaptur pirsu', a)
    if gracz: sc.okret('velox', X_GRACZA, B_GRACZA, 0, 0, silniki=.02); obsluga_gracza(sc); zycie(sc)
    znaki(sc)
    for i in range(n):                                                                                             # myśliwce na progach hangarów pod gniazdami
        for k, w in enumerate((-.145, 0, .145)):
            for u, dw in ((-.012, -.020), (-.040, .020))[:1 + (i + k) % 2]: sc.siatka(okrety.czesc_glb('mysliwiec', False), okrety.rama(WYLOT + u, B_GNIAZD[i] + w + dw, -.435 - .034, 0, .001))
    for i, o, dx in ((1, 'niszczyciel', -.02), (3, 'velox', 0), (4, 'niszczyciel', -.03)): sc.okret(o, X_GRACZA + dx, B_GNIAZD[i], 0, 0, silniki=0)
    # światła robocze: przy lampach w łukach, pod galerią i we wnękach
    for i in range(n):
        if det < 2 and i: continue
        k = 1.35 if i == 0 else .8
        for u in (-.335, -.225, -.115, -.005): sc.plama((WYLOT + u, B_GNIAZD[i], .195), (0, 0, -1), 2.0e-3 * k, .02, .12, (1.0, .93, .82), 2.4)
        for zn in (-1, 1):
            if zn > 0 and i == 0: continue
            sc.plama((WYLOT - .22, B_GNIAZD[i] + zn * (GN_SZER / 2 + .016), D1 - .009), (0, -zn * .25, -1), 7e-4 * k, .34, .006, (1.0, .82, .60), 2.8)
