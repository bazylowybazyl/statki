# GRZBIET: pancerny wał między basenem a kanałem. Od basenu nabrzeże pod okapem, w nim kolejno: magazyny amunicji za grodziami, obsługa Aquili, dok remontowy pancernika, warsztat wież.
import numpy as np
import warsztat                                                     # noqa: F401
from bryly import Bufor, krzywa, norm, styczne, zaokr, gladko, PI
from miary import *
from scena import belka, walec, superelipsa, wyciag, tarcza, barierka, lico
import okrety
import sprzet
from tworzywa_w import *

NAB, STROP, TYL = -.40, .30, 3.42                            # wierzch nabrzeża, spód okapu, ściana w głębi
DACH = np.array([(1.95, -.842), (2.00, -.45), (2.22, .02), (2.62, .40), (3.20, .64), (3.80, .70), (4.22, .64), (4.44, .52), (4.48, .40), (4.40, .315), (4.24, STROP), (3.42, STROP)])
NABRZEZE = np.array([(3.42, NAB), (4.36, NAB), (4.50, NAB - .05), (4.55, NAB - .15), (4.50, NAB - .27), (4.42, NAB - .36), (4.455, NAB - .46), (4.455, DNO)])      # ściana stoi tuż za krawędzią otworu w pokładzie (b 4,44)
MAG, REM, WIE = (-5.75, -3.95), (-.72, .70), (.95, 4.0)    # odcinki x: magazyny, remont, wieże
KONIEC = lambda b: BRAMA[0] - 1.11 + (4.30 - np.asarray(b, float))        # koniec grzbietu przy przesmyku biegnie skosem równolegle do drogi


def _pas(B, pr, mat, x0, x1, n, zam=None):
    """Profil (b, z) wzdłuż x; koniec x1 może zależeć od b."""
    p = np.asarray(pr, float); a = np.full(len(p), x0) if np.isscalar(x0) else x0(p[:, 0]); c = np.full(len(p), x1) if np.isscalar(x1) else x1(p[:, 0]); t = np.linspace(0, 1, n)[:, None]; X = a * (1 - t) + c * t; P = np.stack([X, np.broadcast_to(p[:, 0], X.shape), np.broadcast_to(p[:, 1], X.shape)], -1); B.siec(P, mat, odwroc=True); return P


koniec_dolu = lambda d: float(d[-1][0] + d[-1][1] - 1.95)              # czoło leży na płaszczyźnie skosu, także w narożniku pod kanałem


def skorupa(B, x0, x1, lewy=False, prawy=False):
    """Okap z dachem, ściana w głębi i nabrzeże. lewy / prawy: ten koniec jest skosem przesmyku i dostaje pancerne czoło."""
    S, bok = zaokr(DACH, [.02, .10, .20, .25, .25, .2, .12, .05, .04, .03, .02, 0], 4); md = np.array([PANC, PANC, GRANAT_D, GRANAT_D, PANC, PANC, PANC, PANC, PANC, PANC_C, GRAFIT_D, GRAFIT_D])[bok][:-1]; g = _pas(B, S, md, x0, x1, 60); N, bk = zaokr(NABRZEZE, [0, .03, .05, .06, .06, .05, .06, 0], 4); mn = np.array([POSADZKA_S, PANC, PANC, PANC, PANC, GRANAT_D, SCIANA, SCIANA])[bk][:-1]; d = _pas(B, N, mn, x0, x1, 60); _pas(B, [(TYL, STROP), (TYL, NAB)], SCIANA, x0, x1, 12)
    for b, z, h, m in ((4.482, .410, .010, ZLOTA_LINIA), (4.553, NAB - .158, .014, TURKUS_LINIA)): _pas(B, [(b, z), (b, z + h)], m, x0, x1, 4)
    for i, k in ((0, lewy), (-1, prawy)):
        if k: lico(B, np.vstack([g[i][:-1], [g[i][-1]], d[i], [[koniec_dolu(d[i]), 1.95, DNO]]]), PANC)


def zebro(B, x):
    """Żebro okapu: ten sam łuk co filary dolnej ściany ringu, tylko grubsze i z granatową stopą."""
    n = 23; q = krzywa(np.array([(4.43, STROP + .10), (4.26, STROP - .06), (4.06, .06), (4.00, -.12), (4.12, -.29), (4.40, NAB - .02), (4.52, NAB - .13)]), n); C = np.column_stack([np.full(n, x), q]); T_ = styczne(C); X = np.array([1.0, 0, 0]); V = np.cross(X, T_); V = V * np.sign(-V[:, 1:2] + 1e-9); B.ksztalt(C, np.tile(X, (n, 1)), V, zaokr([(-.060, -.05), (.060, -.05), (.036, .10), (-.036, .10)], .02, 3)[0], PANC, (PANC, PANC)); W_ = C - V * .0515; B.siec(np.stack([W_ - X * .012, W_ + X * .012], 1), GRANAT_D)


def pancerz_dachu(B, x0, x1):
    """Druga warstwa pancerza: granatowe płyty przez cały dach co drugie żebro, grube na 40 m, ze ściętym brzegiem i rzędem sworzni."""
    n = 40; q = krzywa(np.array([(1.97, -.66), (2.02, -.42), (2.24, .04), (2.63, .42), (3.20, .655), (3.80, .715), (4.22, .655), (4.45, .53)]), n); X = np.array([1.0, 0, 0])
    for x in np.arange(x0, x1, .92):
        C = np.column_stack([np.full(n, x), q]); T_ = styczne(C); V = np.cross(X, T_); V = V * np.sign((V * (C - [x, 3.1, -.2])).sum(1))[:, None]; B.ksztalt(C, np.tile(X, (n, 1)), V, [(-.215, -.03), (-.185, .040), (.185, .040), (.215, -.03)], GRANAT_D, (GRANAT_D, GRANAT_D))
        for i in range(3, n - 2, 4):
            for s in (-.150, .150): p = C[i] + X * s + V[i] * .038; walec(B, p, p + V[i] * .010, .013, STAL_D, 10)


def lampy_okapu(B, sc, x0, x1, moc=1.0):
    for x in np.arange(x0 + .12, x1 - .1, .30): B.pudlo((x - .07, 3.98, STROP - .014), (x + .07, 4.03, STROP - .004), LAMPA); B.pudlo((x - .05, 3.60, STROP - .014), (x + .05, 3.63, STROP - .004), ROBOCZA)
    n = max(1, int((x1 - x0) / .9))
    for i in range(n): x = x0 + (i + .5) * (x1 - x0) / n; sc.plama((x, 3.98, STROP - .02), (0, .12, -1), .85 * moc, (x1 - x0) / n * .7, .10, (1.0, .80, .56), 2.7)


def magazyny(B, sc):
    """Trzy komory amunicji w osobnych pancernych kołnierzach: okrągłe grodzie grube na 90 m. Jedna odsunięta, w środku stojaki z rakietami."""
    x0, x1 = MAG; bc = 4.02; R_ = .235; zc = (NAB + STROP) / 2 - .02
    B.siec([[(x, bc, z) for z in (NAB, STROP)] for x in (x0, x1)], GRANAT_D, odwroc=True)
    for i in range(3):
        x = x0 + .32 + i * .58; c = np.array([x, bc, zc]); Y = np.array([0, 1.0, 0]); B.toczenie(c, Y, [(R_ + .075, -.02), (R_ + .075, .05), (R_ + .045, .085), (R_ + .012, .085), (R_, .070), (R_, -.45)], [PANC, PANC, PANC, ZLOTO, GRAFIT_D], 64); otw = i == 1
        for a in np.linspace(0, 2 * PI, 12, endpoint=False): q = c + np.array([np.cos(a), 0, np.sin(a)]) * (R_ + .058); walec(B, q + Y * .05, q + Y * .088, .012, STAL_D, 12)
        dr = c + (np.array([.44, .13, 0]) if otw else np.array([0, -.005, 0])); B.toczenie(dr, Y, [(0, -.05), (R_ - .03, -.05), (R_ - .004, -.02), (R_ - .004, .05), (R_ - .03, .075), (.17, .078), (.165, .060), (.07, .060), (.065, .085), (0, .09)], [GRAFIT_D, GRAFIT_D, ZLOTO, STAL_D, PANC, PANC, GRANAT_D, GRANAT_D, ZLOTO, PANC], 64)
        for a in np.linspace(0, 2 * PI, 8, endpoint=False) + .2: u = np.array([np.cos(a), 0, np.sin(a)]); belka(B, dr + u * .062 + Y * .070, dr + u * .200 + Y * .070, .030, .020, STAL_D, (0, 1.0, 0)); walec(B, dr + u * .19 + Y * .06, dr + u * .19 + Y * .092, .016, ZLOTO_S, 12)
        B.toczenie(dr + Y * .0905, Y, [(.030, 0), (.026, .004), (0, .004)], ZIELONA if otw else CZERWONA, 20); B.pudlo((x - .30 + .02, bc + .002, zc + R_ + .10), (x + .26, bc + .012, zc + R_ + .116), CZERWONA if not otw else ZLOTA_LINIA)
        if otw:
            for b in (3.62, 3.76, 3.90):                                                                          # stojaki: rakiety w gniazdach, każda 90 m
                for k in range(7):
                    for j in range(5):
                        dx, dz = (k - 3) * .058, (j - 2) * .072
                        if dx * dx + dz * dz < .19 ** 2: walec(B, (x + dx, b - .05, zc + dz), (x + dx, b + .045, zc + dz), .020, PANC_S, 14, .003, .014, GRANAT_S if (k + j) % 3 else CZERWONA)
            sc.plama((x, 3.97, zc + .20), (0, -.6, -1), .16, .3, .05, (1.0, .80, .55)); B.pudlo((x - .13, 3.94, zc + .196), (x + .13, 3.98, zc + .204), LAMPA); belka(B, (x - .30, bc + .11, zc - R_ - .06), (x + .72, bc + .11, zc - R_ - .06), .10, .035, STAL_D)
            for k in range(3): B.pudlo((x - .14 + k * .10, 4.26, NAB), (x - .07 + k * .10, 4.42, NAB + .02), ZOLTY); [walec(B, (x - .125 + k * .10 + j * .02, 4.27, NAB + .036), (x - .125 + k * .10 + j * .02, 4.41, NAB + .036), .009, PANC_S, 12) for j in range(3)]


def obsluga_aquili(B, sc):
    """Nabrzeże Aquili: trzy pary uchwytów z gry w pełnej skali, przewody paliwa, dwa trapy, za nimi zbiorniki i rozdzielnia."""
    xs, b = AQUILA['x'], AQUILA['b']
    import pirs
    for dx in (-.52, .02, .50):
        p = np.array([xs + dx, 4.30, -.040]); y, lo, hi = pirs.brzeg_burty('aquila', dx, .02); X, Y, Z = sprzet.osie((0, 1.0, 0)); sprzet.uchwyt(sc, p, (0, 1.0, 0), max(b - y - 4.30, .16), lo, hi, .55, .60)
        belka(B, p + [0, -.05, .06], p + [0, -.86, .10], .16, .12, GRANAT_D); belka(B, p + [0, -.04, .02], [xs + dx, 4.16, NAB + .02], .12, .10, PANC, (1.0, 0, 0)); belka(B, p + [-.20, -.03, 0], p + [.20, -.03, 0], .06, .07, STAL_D)
    for dx, r in ((-.25, .020), (-.20, .012), (.27, .020), (.32, .012)): y, lo, hi = pirs.brzeg_burty('aquila', dx, .02); e = np.array([xs + dx, b - y + .012, (lo + hi) / 2]); sprzet.waz(B, [(xs + dx, 4.05, NAB + .05), (xs + dx, 4.22, NAB + .30), (xs + dx, (4.30 + e[1]) / 2, NAB + .22), e - [0, .03, .04], e], r, GUMA if r > .015 else MIEDZ_S, 7, 14, 40); walec(B, e - [0, .03, 0], e + [0, .004, 0], r * 1.8, PANC_S, 18, .004, .01, ZLOTO_S)
    for x in np.arange(xs - .95, xs + .95, .27):                                                                      # zbiorniki paliwa w głębi
        walec(B, (x, 3.66, NAB), (x, 3.66, STROP - .10), .105, PANC_S, 36, .010, .03, GRANAT_S); B.toczenie((x, 3.66, NAB + .30), (0, 0, 1), [(.108, -.012), (.108, .012)], ZLOTO_S, 36); B.rura([(x, 3.66, STROP - .10), (x, 3.66, STROP - .05), (x + .135, 3.66, STROP - .05)], .016, RURA, 10)
    for k in range(9): x = xs - .9 + k * .22; B.pudlo((x, 4.10, NAB), (x + .13, 4.24, NAB + .05 + .03 * (k % 3)), (GRANAT_S, PANC_S, ZOLTY)[k % 3])


def dok_remontowy(B, sc):
    """Pancernik w remoncie: część okapu rozsunięta, nad okrętem dwie bramowe suwnice, na rufie zdjęte poszycie, spawanie."""
    x, b = PANCERNIK['x'], PANCERNIK['b']
    for dx in (-.24, .22):
        for zn in (-1, 1): bb = b + zn * .225; belka(B, (x + dx, bb, NAB), (x + dx, bb, .235), .06, .075, PANC_S, (1.0, 0, 0), .045, .05); B.pudlo((x + dx - .07, bb - .035, NAB), (x + dx + .07, bb + .035, NAB + .03), ZOLTY)
        belka(B, (x + dx, b - .27, .245), (x + dx, b + .27, .245), .065, .05, ZOLTY)
    M = okrety.w_gore(x - .24, b + .02, .155, .5, .001 * .72); sc.siatka(okrety.czesc_glb('tnGlowna', silniki=.05), M); [B.rura([(x - .24 + a, b + .02 + c, .23), (x - .24 + a, b + .02 + c, .185)], .0016, STAL_S, 6) for a in (-.018, .018) for c in (-.018, .018)]; B.pudlo((x - .27, b - .02, .205), (x - .21, b + .06, .232), ZOLTY)
    for dx in np.arange(-.28, .29, .14): B.pudlo((x + dx - .018, b - .13, NAB), (x + dx + .018, b + .13, -.085), GRANAT_D); B.pudlo((x + dx - .022, b - .10, -.090), (x + dx + .022, b + .10, -.076), GUMA)
    for zn in (-1, 1):                                                                                                 # pomosty wzdłuż burt, z barierką, na wspornikach ze ściany
        bb = b + zn * .185; B.pudlo((x - .33, bb - .010, -.012), (x + .30, bb + .010, -.008), ZOLTY); B.pudlo((x - .33, bb - .012, -.020), (x + .30, bb + .012, -.014), BIALA_SLABA)
    los = np.random.default_rng(4)
    for k in range(9): q = np.array([x + los.uniform(-.30, .05), b + los.choice([-1, 1]) * los.uniform(.11, .15), los.uniform(-.03, .07)]); iskra(B, sc, q, .0022, .16)


def iskra(B, sc, q, r=.004, moc=.4):
    """Łuk spawalniczy: maleńka kula żaru, światło obok i garść rozprysków."""
    q = np.asarray(q, float); B.toczenie(q - [0, 0, r], (0, 0, 1), [(0, 0), (r, r), (0, 2 * r)], LUK, 8); sc.punkt(q + (sc.oko - q) / np.linalg.norm(sc.oko - q) * r * 4, moc, r * 1.5)


def warsztat_wiez(B, sc):
    """Kule działowe na stojakach: trzy duże dla Augusty (średnica 170 m) i cztery mniejsze, nad nimi suwnica z kulą w drodze na pochylnię."""
    x0, x1 = WIE; J3 = .003
    for i, (x, k) in enumerate(((x0 + .25, 27.69 / 36.18 * J3), (x0 + .72, 27.69 / 36.18 * J3), (x0 + 1.15, .0013), (x0 + 1.42, .0013), (x0 + 2.35, 27.69 / 36.18 * J3), (x0 + 2.78, .0013), (x0 + 3.05, .0013))):
        r = 34 * k; M = okrety.w_gore(x, 4.00, NAB + .055 + r * .95, .3 * i, k); sc.siatka(okrety.czesc_glb('tnGlowna', silniki=.05), M); B.toczenie((x, 4.00, NAB), (0, 0, 1), [(r * 1.5, 0), (r * 1.5, .012), (r * 1.30, .030), (r * 1.22, .055 + r * 1.05), (r * 1.06, .055 + r * 1.05), (r * 1.04, .06)], [ZOLTY, GRAFIT_D, GRANAT_D, ZOLTY, STAL_D], 40)
    z = STROP - .055
    for b in (3.78, 4.32): belka(B, (x0, b, z), (x1 - .2, b, z), .045, .06, STAL_D); B.pudlo((x0, b - .025, z - .045), (x1 - .2, b + .025, z - .033), ZLOTO)
    xm = x0 + 1.88; belka(B, (xm - .06, 3.68, z - .05), (xm - .06, 4.46, z - .05), .05, .07, ZOLTY); belka(B, (xm + .06, 3.68, z - .05), (xm + .06, 4.46, z - .05), .05, .07, ZOLTY); B.pudlo((xm - .11, 4.10, z - .09), (xm + .11, 4.30, z - .02), GRAFIT_D); k = 27.69 / 36.18 * J3; M = okrety.w_gore(xm, 4.20, -.10, .8, k); sc.siatka(okrety.czesc_glb('tnGlowna', silniki=.05), M)
    for a in (-.045, .045):
        for c in (-.045, .045): B.rura([(xm + a, 4.20 + c, z - .08), (xm + a, 4.20 + c, .055)], .0045, STAL_S, 6)
    B.pudlo((xm - .07, 4.13, .035), (xm + .07, 4.27, .075), ZOLTY)


def sciana_nabrzeza(B, sc):
    """Mur nabrzeża od lustra basenu po okap: pilastry jak filary ringu, między nimi rozdzielnie, pompy i rury zasilające okręty przy kei. Bez okien, świecą tylko lampy galerii obsługi."""
    b = 4.455; z0, z1 = DNO + .02, NAB - .47; X = np.arange(-7.30, 3.6, .62)
    for i, x in enumerate(X):
        C = krzywa(np.array([(b - .005, z1 + .03), (b + .06, z1 - .10), (b + .085, (z0 + z1) / 2), (b + .06, z0 + .12), (b + .13, z0 - .02)]), 15); C = np.column_stack([np.full(15, x), C]); T_ = styczne(C); U = np.array([1.0, 0, 0]); V = np.cross(U, T_); V = V * np.sign(V[:, 1:2] + 1e-9); B.ksztalt(C, np.tile(U, (15, 1)), V, zaokr([(-.050, -.06), (.050, -.06), (.030, .05), (-.030, .05)], .015, 3)[0], PANC, (PANC, PANC)); B.siec(np.stack([C + V * .0515 - U * .004, C + V * .0515 + U * .004], 1), ZLOTO)
        if i == len(X) - 1: break
        x0, x1 = x + .075, x + .545; w = (x0 + x1) / 2; t = i % 4; zg = (z0 + z1) / 2 + .06
        B.pudlo((x0, b, zg - .012), (x1, b + .075, zg), GRAFIT_D); B.pudlo((x0 + .01, b + .066, zg - .020), (x1 - .01, b + .072, zg - .013), ROBOCZA); B.siec([[(u, b + .076, zg - .012), (u, b + .076, zg - .002)] for u in (x0, x1)], ZLOTO); sc.plama((w, b + .069, zg - .024), (0, .25, -1), .55, .40, .006, (1.0, .90, .74), 2.8)
        if t == 0:                                                                                                                       # trzy pompy z kolektorem
            for k in range(3): u = x0 + .09 + k * .145; walec(B, (u, b + .055, z0), (u, b + .055, z0 + .15), .045, GRANAT_D, 22, .008, .02, ZLOTO_S); walec(B, (u, b + .055, z0 + .15), (u, b + .055, z0 + .20), .026, STAL_D, 18); B.rura([(u, b + .055, z0 + .19), (u, b + .055, z0 + .245), (u, b + .03, z0 + .275)], .013, RURA, 12)
            B.rura([(x0, b + .03, z0 + .28), (x1, b + .03, z0 + .28)], .022, RURA, 14)
        elif t == 1:                                                                                                                     # rozdzielnia: szafy różnej wysokości z miedzianymi szynami
            for k in range(6): u = x0 + .035 + k * .075; h = .20 + .05 * ((k * 5 + i) % 3); B.pudlo((u, b, z0), (u + .062, b + .060, z0 + h), (GRANAT_D, GRAFIT_D, STAL_D)[(k + i) % 3]); B.pudlo((u + .010, b + .060, z0 + h * .72), (u + .052, b + .063, z0 + h * .78), TURKUS if k % 3 == 0 else ZOLTY)
            for k in range(3): B.pudlo((x0, b + .010 + k * .016, z0 + .335), (x1, b + .018 + k * .016, z0 + .343), MIEDZ_S)
        elif t == 2:                                                                                                                     # bębny węży paliwowych
            for k in range(2): u = x0 + .125 + k * .22; walec(B, (u, b + .010, z0 + .16), (u, b + .078, z0 + .16), .086, GUMA, 30, .018, .010, ZOLTY); walec(B, (u, b + .078, z0 + .16), (u, b + .088, z0 + .16), .030, ZLOTO_S, 20); B.pudlo((u - .10, b, z0), (u + .10, b + .070, z0 + .055), GRANAT_D); B.rura([(u + .086, b + .045, z0 + .16), (u + .092, b + .050, z0 + .06), (u + .110, b + .075, z0 + .012)], .009, GUMA, 10)
        else:                                                                                                                            # zbiorniki ciśnieniowe na leżąco
            for k in range(2): h = z0 + .085 + k * .135; walec(B, (x0 + .03, b + .062, h), (x1 - .03, b + .062, h), .056, PANC_S if k else STAL_D, 24, .006, .014, ZLOTO_S)
            for u in (x0 + .10, x1 - .10): B.pudlo((u - .010, b, z0), (u + .010, b + .11, z0 + .29), GRANAT_D)
        for k, (h, r, m) in enumerate(((zg + .10, .020, RURA), (zg + .155, .014, MIEDZ_S), (zg + .20, .026, RURA))): B.rura([(x0 - .02, b + .028, h), (x1 + .02, b + .028, h)], r, m, 12); [walec(B, (u - .008, b + .028, h), (u + .008, b + .028, h), r * 1.4, ZLOTO_S, 14) for u in (x0 + .11, x1 - .11)]


def sterownie(B):
    """Dwie sterownie w krawędzi dachu: nad magazynami (kontrola uzbrojenia) i nad warsztatem wież (dyspozytor suwnic)."""
    for x0, x1 in ((-3.62, -3.10), (.98, 1.34)):
        n = 26; X = np.linspace(x0, x1, n); k = np.sqrt(np.clip(1 - np.abs(np.linspace(-1, 1, n)) ** 3.2, 0, 1)); pr = np.array([(4.10, .640), (4.50, .625), (4.575, .655), (4.555, .672), (4.60, .735), (4.64, .748), (4.62, .775), (4.45, .815), (4.10, .800)]); P = np.array([np.column_stack([np.full(9, x), 4.12 + (pr[:, 0] - 4.12) * kk, .70 + (pr[:, 1] - .70) * (.35 + .65 * kk)]) for x, kk in zip(X, k)]); B.siec(P, [PANC_S, PANC_S, ZLOTO_S, STEROWNIA, PANC_S, PANC_S, PANC_S, PANC_S], odwroc=True)


def dach(B, sc, x0, x1):
    """Na dachu: rurociągi z obejmami, czerpnie i pancerne klapy wyrzutni obrony, nic poza maszynami."""
    for b, z, r in ((2.92, .585, .040), (3.05, .635, .028)): C = np.array([(x, b, z) for x in np.linspace(x0 + .3, x1 - .3, 30)]); B.rura(C, r, RURA, 14); [walec(B, C[i] - [.03, 0, 0], C[i] + [.03, 0, 0], r * 1.35, ZLOTO, 16) for i in range(2, 29, 3)]
    for x in np.arange(x0 + .6, x1 - .6, 1.35):
        for k in range(2):
            for j in range(4): c = np.array([x + j * .13, 3.42 + k * .16, .690]); B.pudlo(c - [.048, .06, .02], c + [.048, .06, .016], GRANAT_D); B.pudlo(c + [-.040, -.004, .016], c + [.040, .004, .018], ZLOTO_S)
        for j in range(6): belka(B, (x + .66 + j * .045, 3.40, .69), (x + .66 + j * .045, 3.72, .695), .014, .05, GRAFIT_D)


def zbuduj(sc, det=2):
    x0 = GRZBIET_X[0]; B = Bufor(); skorupa(B, x0, KONIEC, prawy=True); wyl = [MAG, (REM[0] - .02, REM[1] + .02)]
    for x in np.arange(-9.3, 4.5, .46):
        if any(a - .1 < x < c + .1 for a, c in wyl) or -.0 < 0 and WIE[0] + 1.6 < x < WIE[0] + 2.15: continue
        zebro(B, x)
    lampy_okapu(B, sc, x0, 4.2); sterownie(B); dach(B, sc, x0, 3.7); pancerz_dachu(B, -9.07, 4.5); sc.dodaj('grzbiet', B)
    for n, f in (('magazyny amunicji', magazyny), ('nabrzeże Aquili', obsluga_aquili), ('dok remontowy', dok_remontowy), ('warsztat wież', warsztat_wiez), ('mur nabrzeża', sciana_nabrzeza)): B = Bufor(); f(B, sc); sc.dodaj(n, B)
    sc.okret('aquila', **{k: AQUILA[k] for k in ('x', 'b', 'z', 'kurs')}, silniki=.02); los = {}
    def zdjete(P, nr, nazwy):
        ile = len(nazwy); w = np.maximum(np.bincount(nr, minlength=ile), 1); S = np.column_stack([np.bincount(nr, P[:, k], ile) / w for k in range(3)]); import pochylnia; h = np.array([pochylnia.hash_(n) for n in nazwy]); pl = np.array([n.startswith('plyta__') for n in nazwy]); return ~(pl & (S[:, 0] < 40) & (S[:, 0] > -300) & (h < .55))[nr]
    sc.okret('pancernik', PANCERNIK['x'], PANCERNIK['b'], 0, 0, zdjete, bez_broni=lambda p, r: -300 < p[0] < 0 and r == 'tnglowna')
