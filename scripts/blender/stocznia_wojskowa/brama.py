# BRAMA DO KANAŁU: pancerny kołnierz w poprzek drogi, w nim rozsunięte grodzie, nad nim sterownia; dalej przesmyk między czołami grzbietu.
# Rama bramy: t wzdłuż drogi (ku kanałowi dodatnie), n w lewo, z w górę.
import numpy as np
import bpy
import warsztat                                                     # noqa: F401
from bryly import Bufor, krzywa, norm, styczne, zaokr, gladko, PI
from miary import *
from scena import belka, walec, superelipsa, wyciag, tarcza
import grzbiet
from tworzywa_w import *

TB = np.array([np.cos(BRAMA_KAT), np.sin(BRAMA_KAT), 0]); NB = np.array([-TB[1], TB[0], 0]); ZB = np.array([0, 0, 1.0]); GB = np.array([*BRAMA, .02])
g = lambda t, n, z: GB + TB * t + NB * n + ZB * z


def kolnierz(B):
    e = superelipsa(1, 1, 96, 3.4); z = lambda A: np.vstack([A, A[:1]]); pier = lambda t, a, h: np.array([g(t, x * a, y * h) for x, y in z(e)]); a, h = BRAMA_SW / 2, BRAMA_WYS / 2
    prof = [(-.10, a + .040, h + .030), (-.19, a + .048, h + .036), (-.245, a + .085, h + .070), (-.250, a + .100, h + .085), (-.255, a + .165, h + .135), (-.20, a + .255, h + .205), (-.10, a + .300, h + .240), (.10, a + .300, h + .240), (.20, a + .255, h + .205), (.255, a + .165, h + .135), (.250, a + .100, h + .085), (.245, a + .085, h + .070), (.19, a + .048, h + .036), (.10, a + .040, h + .030), (-.10, a + .040, h + .030)]
    B.siec(np.stack([pier(*q) for q in prof], 1), [GRAFIT_D, PANC, ZLOTA_LINIA, PANC, PANC, PANC, GRANAT_D, PANC, PANC, PANC, ZLOTA_LINIA, PANC, GRAFIT_D, GRAFIT_D], odwroc=True)
    for k in range(16):                                                                                    # klocki pancerza na obwodzie, grubsze u dołu
        if k in (3, 4): continue                                                                            # tu stoi napis
        f0, f1 = 2 * PI * (k + .14) / 16, 2 * PI * (k + .86) / 16; q = superelipsa(1, 1, 9, 3.4, od=f0, do=f1); R_ = [np.array([g(t, x * (a + da), y * (h + dh)) for x, y in q]) for t, da, dh in ((-.262, .175, .145), (-.215, .268, .216), (-.10, .322, .262), (.10, .322, .262), (.215, .268, .216), (.262, .175, .145))]
        P = np.stack(R_, 1); B.siec(P, GRANAT_D, odwroc=True)
        for i in (0, -1): S = np.vstack([P[i], [g(.2, *(q[i] * [a + .10, h + .08])), g(-.2, *(q[i] * [a + .10, h + .08]))]]); B.wielokat(S, GRANAT_D)
        m = superelipsa(1, 1, 3, 3.4, od=f0, do=f1)[1]; walec(B, g(-.262, m[0] * (a + .20), m[1] * (h + .165)), g(-.232, m[0] * (a + .20), m[1] * (h + .165)), .016, ZLOTO, 14)


def grodzie(B):
    """Cztery pary skrzydeł z pancerza warstwowego, cofnięte w kołnierz: widać krawędzie z ryglami i światłami."""
    a, h = BRAMA_SW / 2, BRAMA_WYS / 2; e = superelipsa(a + .055, h + .045, 41, 3.4, od=-PI / 2 * .93, do=PI / 2 * .93)
    for i, t in enumerate((-.075, -.027, .021, .069)):
        for s in (-1, 1):
            w = np.clip(a - .020 - .022 * i, 0, 9); kr = np.column_stack([np.full(len(e), w), e[:, 1] * .985]); F = lambda q, tt: np.array([g(tt, s * x, y) for x, y in q]); m = (GRANAT_D, PANC_S, GRANAT_D, PANC_S)[i]; B.siec(np.stack([F(e, t - .018), F(kr, t - .018), F(kr, t + .018), F(e, t + .018)], 1), [m, STAL_D, m], odwroc=s < 0)
            for zz in np.linspace(-.8, .8, 7): c = g(t, s * (w - .004), zz * h); walec(B, c - NB * s * .001, c + NB * s * .035, .0085, ZLOTO_S, 12)
            B.siec([[g(t - .004, s * (w - .001), z), g(t + .004, s * (w - .001), z)] for z in (-h * .8, h * .8)], CZERWONA if i == 0 else BIALA_SLABA)


def sterownia_bramy(B):
    """Dyspozytornia na szczycie kołnierza: jedna wydłużona bryła, okna tylko w szczelinie pod okapem, patrzy w obie strony."""
    n = 40; X = np.linspace(-1, 1, n); k = np.sqrt(np.clip(1 - np.abs(X) ** 3, 0, 1)); pr = np.array([(-.13, 0), (-.165, .035), (-.150, .050), (-.170, .092), (-.195, .100), (-.180, .122), (-.09, .150), (.09, .150), (.180, .122), (.195, .100), (.170, .092), (.150, .050), (.165, .035), (.13, 0)]); z0 = BRAMA_WYS / 2 + .235
    P = np.array([[g(t * (.35 + .65 * kk), x * .36, z0 + z * (.35 + .65 * kk)) for t, z in pr] for x, kk in zip(X, k)]); B.siec(P, [PANC_S, ZLOTO_S, STEROWNIA, PANC_S, PANC_S, PANC_S, PANC_S, PANC_S, PANC_S, PANC_S, STEROWNIA, ZLOTO_S, PANC_S]); walec(B, g(0, .12, z0 + .14), g(0, .12, z0 + .36), .008, STAL_S, 10, r1=.003); B.toczenie(g(0, .12, z0 + .36), ZB, [(0, -.008), (.008, 0), (0, .008)], CZERWONA, 10); walec(B, g(0, -.12, z0 + .14), g(0, -.12, z0 + .20), .020, GRAFIT_S, 14); B.toczenie(g(0, -.12, z0 + .23), norm(-TB + ZB * .4), [(.005, -.03), (.055, 0), (.062, .02), (.052, .012), (.01, -.01)], PANC_S, 26)


def przesmyk(B, sc):
    """Ściany przesmyku: łukowe filary z lampą, między nimi szyny grodzi i rurociągi; próg pod kołnierzem niesie groblę dalej ku kanałowi."""
    p = PRZESMYK / 2
    for s in (-1,):
        for t in np.arange(-1.30, 2.0, .36):
            if abs(t) < .30 or (s > 0 and abs(t) > .1): continue
            b = (GB + TB * t + NB * s * p)[1]
            if not 2.0 < b < 4.45: continue
            n = 19; q = krzywa(np.array([(p + .02, .60), (p - .05, .42), (p - .015, .10), (p - .01, -.20), (p - .06, -.42), (p - .10, -.55), (p - .10, -.62)]), n); C = np.array([g(t, s * w, z) for w, z in q]); T_ = styczne(C); X = np.tile(TB, (n, 1)); V = np.cross(T_, X); V = V * np.sign((V * NB * s).sum(1))[:, None] * -1; B.ksztalt(C, X, V, zaokr([(-.052, -.08), (.052, -.08), (.034, .035), (-.034, .035)], .015, 3)[0], PANC, (PANC, PANC)); W_ = C + V * .0365; B.siec(np.stack([W_ - X * .005, W_ + X * .005], 1), ZLOTA_LINIA)
        for z, r, m in ((-.30, .030, RURA), (-.37, .018, MIEDZ), (.30, .022, RURA)):
            C = np.array([g(t, s * (p - .012), z) for t in np.linspace(-1.2, 2.0, 24) if 2.05 < (GB + TB * t + NB * s * p)[1] < 4.35]); B.rura(C, r, m, 12); [walec(B, q - TB * .03, q + TB * .03, r * 1.45, GRANAT_D, 18) for q in (C[0], C[-1])]
        sc.plama(g(-.55, s * (p - .10), .45), NB * -s * .5 - ZB, .55, .9, .06, (1.0, .80, .56), 2.6); sc.plama(g(.75, s * (p - .10), .45), NB * -s * .5 - ZB, .55, .9, .06, (1.0, .80, .56), 2.6)
    for t0, t1 in ((-.24, .24),): B.siec(np.array([[g(t, n, z) for t, z in ((t0, -.80), (t0, -.555), (t1, -.555), (t1, -.80))] for n in (-p, p)]), GRANAT_D)


def przyczolek(B):
    """Drugi brzeg bramy: samotny pancerny filar wtopiony w kołnierz. Za nim pokład jest otwarty, więc stację kolei widać zaraz po wylocie."""
    e = zaokr([(-.50, -.20), (.50, -.20), (.42, .62), (.12, .86), (-.12, .86), (-.42, .62)], [.10, .10, .22, .14, .14, .22], 6)[0]; Z = np.array([-1.5, -.842, -.70, -.30, .20, .52, .64, .68]); k = np.array([1.10, 1.10, 1.02, .97, .95, .92, .84, .66]); c = np.array([0, .30]); P = np.array([[g(t_, .66 + n, z - .02) for t_, n in c + (e - c) * kk] for z, kk in zip(Z, k)]); P = np.concatenate([P, P[:, :1]], 1); B.siec(P, PANC); B.wielokat(P[-1, :-1], GRAFIT_D)
    for z in (-.42, .02, .40):
        kk = np.interp(z, Z, k)
        for d, s, m in ((.05, 1.014, GRANAT_D), (.007, 1.022, ZLOTO)): Q = np.array([[g(t_, .66 + n, z + q - .02) for t_, n in c + (e - c) * kk * s] for q in (-d, d)]); B.siec(np.concatenate([Q, Q[:, :1]], 1), m)


def napis(sc, tekst, C, U, V, h, mat, gr=.004, czcionka='bahnschrift.ttf', srodek=True):
    """Znak wojskowy: wypukłe litery na pancerzu."""
    c = bpy.data.curves.new('napis', 'FONT'); c.body = tekst; c.font = bpy.data.fonts.load('C:/Windows/Fonts/' + czcionka, check_existing=True); c.size = h; c.extrude = gr; c.align_x = 'CENTER' if srodek else 'LEFT'; c.align_y = 'CENTER'; c.space_character = 1.12; o = bpy.data.objects.new('napis', c); U, V = norm(np.asarray(U, float)), norm(np.asarray(V, float)); M = np.eye(4); M[:3, 0], M[:3, 1], M[:3, 2], M[:3, 3] = U, V, np.cross(U, V), C; o.matrix_world = sc.macierz(M); c.materials.append(sc.mat[mat]); sc.kol.objects.link(o); return o


def zbuduj(sc, det=2):
    B = Bufor(); przyczolek(B); sc.dodaj('przyczółek bramy', B)
    for n, f in (('kołnierz bramy', kolnierz), ('grodzie bramy', grodzie), ('sterownia bramy', sterownia_bramy)): B = Bufor(); f(B); sc.dodaj(n, B)
    B = Bufor(); przesmyk(B, sc); sc.dodaj('przesmyk', B)
    napis(sc, 'KANAŁ', g(-.234, 0, BRAMA_WYS / 2 + .168), -NB, TB * .055 + ZB * .070, .072, ZLOTA_LINIA, .004)
    p = GB + NB * .98; import_basen().wieza(sc, p[0], p[1], .74, .34); p = GB - NB * 1.10; import_basen().wieza(sc, p[0], p[1], .74, .34)
    for s in (-1, 1): sc.plama(g(-.62, s * .55, .72), g(-.2, s * .30, .35) - g(-.62, s * .55, .72), .5, .10, .10, (1.0, .93, .84), 1.2)


def import_basen(): import basen; return basen
