# BASEN: posadzka, grobla ze złotą linią (niesie przewody z magazynów do gniazd), ściana warsztatów pochylni, próg od kosmosu i wielka brama.
import numpy as np
import warsztat                                                     # noqa: F401
import klamra
from bryly import Bufor, krzywa, norm, styczne, zaokr, gladko, PI
from miary import *
from scena import belka, walec, superelipsa, wyciag, tarcza
import modele
from tworzywa_w import *

PROFIL_GROBLI = np.array([(-.78, DNO), (-.60, DNO + .05), (-.40, -.98), (-.29, -.70), (-.235, -.60), (-.19, GROBLA), (.19, GROBLA), (.235, -.60), (.28, -.70), (.33, -.98), (.40, DNO + .05), (.48, DNO)])      # lewy stok stromszy: zaraz za nim ściana warsztatów pochylni


def os_drogi(od=0.0, do=99.0, krok=.14):
    """Punkty osi drogi co `krok` z kierunkiem i normalną w bok (w lewo)."""
    d = droga(); d[0, 0] = WYLOT + .16; s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(d, axis=0), axis=1))]); t = np.arange(od, min(do, s[-1]), krok); P = np.column_stack([np.interp(t, s, d[:, k]) for k in (0, 1)]); T_ = norm(np.gradient(P, axis=0)); return t, P, T_, np.column_stack([-T_[:, 1], T_[:, 0]])


def grobla(B, do=19.0):
    """Wał z miękkimi stokami, w planie idzie dokładnie drogą gracza; przy krawędzi kanału zwęża się w ostrze, które wskazuje wylot alei miasta."""
    t, P, T_, N = os_drogi(.0, 60); brzeg = P[:, 1]; k = np.clip((brzeg - 1.90) / 1.5, 0, 1); ok = np.nonzero((brzeg > 1.98))[0]; n = ok[-1] + 1; t, P, N, k = t[:n], P[:n], N[:n], k[:n]; k = np.sqrt(k)
    R_, nad = [], []
    for p, nn, kk, b in zip(P, N, k, P[:, 1]):
        # za bramą stoki znikają i z wału zostaje smukła kładka z zamkniętym spodem
        pr = PROFIL_GROBLI.copy(); q = np.interp(b, [2.6, 3.5], [0, 1]); a = np.abs(pr[:, 0]); pr[:, 0] = np.sign(pr[:, 0]) * np.where(a > .29, .29 - .05 * (1 - q) + (a - .29) * q, a); dol = np.interp(b, [2.0, 2.6, 3.5], [GROBLA - .12, GROBLA - .20, DNO]); pr[:, 0] *= kk; pr[:, 1] = np.maximum(pr[:, 1], dol); R_.append(np.column_stack([p[0] + nn[0] * pr[:, 0], p[1] + nn[1] * pr[:, 0], pr[:, 1]]))
    R_ = np.array(R_); B.siec(R_, [POSADZKA, GRAFIT_D, PANC, PANC, ZLOTO, POSADZKA, ZLOTO, PANC, PANC, GRAFIT_D, POSADZKA])
    j = P[:, 1] < 3.6; B.siec(R_[j][:, [0, -1]], GRANAT_D, odwroc=True); nd = R_[j].mean(1); nd[:, 2] = np.interp(P[j, 1], [1.98, 2.4, 3.5], [GROBLA - .05, GROBLA - .24, GROBLA - .27]); B.siec(np.stack([R_[j][:, 0], nd, R_[j][:, -1]], 1), GRANAT_D)
    q = lambda w, z, i=slice(None): np.column_stack([P[:, 0] + N[:, 0] * w * k, P[:, 1] + N[:, 1] * w * k, np.full(len(P), z)])[i]
    for w, s, z, m in ((0, .010, GROBLA + .004, ZLOTA_LINIA), (-.165, .0035, GROBLA + .004, TURKUS_LINIA), (.165, .0035, GROBLA + .004, TURKUS_LINIA)): B.siec(np.stack([q(w - s, z), q(w + s, z)], 1), m)
    for i in range(9, n - 6, 15):                                                                        # strzałki kierunku na osi, co 2 km
        for zn in (-1, 1): a = q(0, GROBLA + .005)[i]; v, u = np.array([*T_[i], 0]), np.array([*N[i], 0]) * zn; kk = k[i]; B.siec(np.array([[a + v * .10, a + v * .07], [a + u * .075 * kk - v * .01, a + u * .075 * kk - v * .04]]), ZLOTA_LINIA)
    j = np.nonzero(P[:, 0] < 4.1)[0]                                                                      # magistrala po prawym stoku: paliwo, zasilanie, chłodziwo
    for w, z, r, m in ((-.355, -.80, .034, RURA), (-.435, -1.02, .046, RURA), (-.515, -1.22, .026, MIEDZ)):
        C = q(w, z, j); B.rura(C, r, m, 14)
        for i in range(3, len(C) - 2, 6): walec(B, C[i] - [.03, 0, 0], C[i] + [.03, 0, 0], r * 1.35, ZLOTO, 18)
    for i in range(3, len(j) - 2, 6): a, b = q(-.31, -.72)[i], q(-.60, -1.40)[i]; belka(B, a, b, .05, .05, GRANAT_D, (0, .8, .6))


def posadzka(B):
    x0, x1 = BASEN_X; b0, b1 = BASEN_B
    # jedno dno pod wszystkim, 4 m niżej niż stopy grobli i nabrzeża, żeby nigdzie nie została dziura
    for a, c, d, e in ((x0 - 1.7, x1 + .25, B_GRACZA - .5, b1), (x0 - 1.7, x1 + 2.4, 3.2, B_GRACZA - .5)): X = np.linspace(a, c, 14); P = np.array([[(x, d, DNO - .004), (x, e, DNO - .004)] for x in X]); B.siec(P, POSADZKA, P[..., :2], odwroc=True)
    for x in np.arange(x0 + .4, x1 + .3, .9):                                                             # poprzeczne pasy świateł na dnie, przy nabrzeżu i za pochylnią
        for a, c in ((4.42, B_GRACZA - .70),) + (((7.0, b1 - .2),) if x < POCH_X[0] - .1 or x > POCH_X[1] + .1 else ()): B.siec([[(x - .005, b, DNO + .003), (x + .005, b, DNO + .003)] for b in (a, c)], BIALA_SLABA)


def warsztaty_pochylni(B):
    """Ściana pod pochylnią od strony drogi: arkada prefabrykacji. W każdym świetle leży gotowa część kadłuba na samotoku albo stoi prasa."""
    b = POCH_B[0]; x0, x1 = POCH_X[0] + .30, POCH_X[1] - .25; n = 13; d = (x1 - x0) / n; z0, z1 = DNO + .12, POCH_Z - .16
    B.siec([[(x, b + .42, z) for z in (z0, z1)] for x in (x0, x1)], SCIANA); B.siec([[(x, b - .02, z0), (x, b + .42, z0)] for x in (x0, x1)], POSADZKA_S, odwroc=True); B.siec([[(x, b - .02, z1), (x, b + .42, z1)] for x in (x0, x1)], GRAFIT_D)
    for i in range(n + 1):                                                                                 # pilastry wygięte jak filary dolnej ściany ringu
        x = x0 + i * d; C = krzywa(np.array([(b - .035, z1 + .03), (b + .06, z1 - .08), (b + .13, (z0 + z1) / 2), (b + .05, z0 + .08), (b - .07, z0 - .06)]), 15); C = np.column_stack([np.full(15, x), C]); T_ = styczne(C); X = np.array([1.0, 0, 0]); V = np.cross(X, T_); B.ksztalt(C, np.tile(X, (15, 1)), V, zaokr([(-.055, -.05), (.055, -.05), (.035, .09), (-.035, .09)], .02, 3)[0], PANC, (PANC, PANC)); B.siec(np.stack([C + V * .0915 - X * .004, C + V * .0915 + X * .004], 1), ZLOTO)
    for i in range(n):
        x = x0 + (i + .5) * d; B.pudlo((x - d * .30, b + .10, z1 - .012), (x + d * .30, b + .13, z1 - .004), LAMPA if i % 2 else ROBOCZA); t = i % 4
        if t == 0:                                                                                          # stos płyt pancerza na paletach
            for k in range(5): B.pudlo((x - .13, b + .12 + k * .042, z0 + .02), (x + .13, b + .145 + k * .042, z0 + .27 - .03 * (k % 2)), PANC_S if k % 3 else MINIA)
            B.pudlo((x - .15, b + .10, z0), (x + .15, b + .34, z0 + .025), ZOLTY)
        elif t == 1:                                                                                        # prasa: dwie kolumny, suwak, matryca
            for s in (-.11, .11): walec(B, (x + s, b + .22, z0), (x + s, b + .22, z1 - .02), .024, STAL_D, 20, .008, .03, ZLOTO_S)
            B.pudlo((x - .155, b + .14, z1 - .13), (x + .155, b + .30, z1 - .05), GRANAT_D); B.pudlo((x - .12, b + .15, z0 + .17), (x + .12, b + .29, z0 + .25), ZOLTY); B.pudlo((x - .155, b + .13, z0), (x + .155, b + .31, z0 + .07), GRANAT_D); B.pudlo((x - .10, b + .15, z0 + .07), (x + .10, b + .29, z0 + .085), LAMPA); walec(B, (x, b + .22, z0 + .24), (x, b + .22, z1 - .10), .045, STAL_D, 24)
        elif t == 2:                                                                                        # odcinek kadłuba: trzy wręgi z kawałkiem poszycia
            for k in range(3): e = superelipsa(.125, .125, 29, 2.8); e = np.vstack([e, e[:1]]); y = b + .14 + k * .07; P = [np.column_stack([x + e[:, 0] * s, np.full(len(e), yy), z0 + .15 + e[:, 1] * s]) for s, yy in ((1, y), (1, y + .012), (.84, y + .012), (.84, y), (1, y))]; B.siec(np.stack(P, 1), MINIA)
            e = superelipsa(.128, .128, 18, 2.8, od=PI * .9, do=PI * 1.75); B.siec(np.array([[(x + a, y, z0 + .15 + c) for a, c in e] for y in (b + .13, b + .31)]), PANC_S); B.siec(np.array([[(x + a * 1.02, y, z0 + .15 + c * 1.02) for a, c in e] for y in (b + .13, b + .31)]), PANC_S, odwroc=True)
        else:                                                                                               # bęben kabli i transformator
            walec(B, (x - .10, b + .22, z0 + .12), (x + .02, b + .22, z0 + .12), .085, MIEDZ_S, 28, .03, .012, ZOLTY); B.pudlo((x + .06, b + .14, z0), (x + .16, b + .30, z0 + .19), GRANAT_S)
            for k in range(3): walec(B, (x + .11, b + .17 + k * .05, z0 + .19), (x + .11, b + .17 + k * .05, z0 + .25), .012, PANC_S, 12, .006, .008, ZLOTO_S)


def prog(B):
    """Krawędź od kosmosu: ściana basenu tuż przed końcem otworu w pokładzie i pancerna warga na licu ringu, w niej schowane grodzie."""
    x0, x1 = -7.70, 6.42; B.siec([[(x, 10.50, z) for z in (DNO - .01, -1.12, -.80)] for x in np.linspace(x0, x1, 30)], [GRANAT_D, PANC]); p = zaokr([(10.50, -.86), (10.49, -.78), (10.62, -.745), (10.84, -.775), (10.98, -.95), (11.05, -1.10), (10.60, -1.10)], [0, .03, .06, .06, .05, 0, 0], 4)[0]
    B.siec(np.array([[(x, b, z) for b, z in p] for x in np.linspace(x0, x1, 40)]), PANC, odwroc=True); B.siec([[(x, 10.486, -.862), (x, 10.486, -.842)] for x in (x0, x1)], ZLOTA_LINIA)
    for x in np.arange(x0 + .4, x1, 1.05): B.siec([[(x + a, 10.494, z) for z in (DNO + .05, -.90)] for a in (.035, -.035)], GRAFIT_D); B.siec([[(x + a, 10.490, z) for z in (DNO + .10, -.95)] for a in (.006, -.006)], CICHA)


def filar_bramy(sc, x, zn):
    """Filar wielkiej bramy: opancerzona wieża z gry (kula na górze i taka sama na dole) wtopiona w kieszeń, w której stoją rozsunięte grodzie."""
    B = Bufor(); b0, b1 = 10.55, 11.75; e = zaokr([(-.42, b0), (.42, b0), (.46, b1 - .25), (.20, b1), (-.20, b1), (-.46, b1 - .25)], [.10, .10, .16, .14, .14, .16], 5)[0]; n = 14; Z = np.linspace(DNO - .3, 1.02, n); k = np.interp(Z, [DNO, -.4, .5, .9, 1.02], [1.12, 1.0, .92, .86, .70]); c = np.array([0, (b0 + b1) / 2]); P = np.array([np.column_stack([x + e[:, 0] * kk, c[1] + (e[:, 1] - c[1]) * kk, np.full(len(e), z)]) for z, kk in zip(Z, k)]); P = np.concatenate([P, P[:, :1]], 1); B.siec(P, PANC); B.wielokat(P[-1, :-1], GRAFIT_D)
    for z in (-.95, -.35, .25, .80): kk = np.interp(z, Z, k) * 1.012; Q = np.array([np.column_stack([x + e[:, 0] * kk, c[1] + (e[:, 1] - c[1]) * kk, np.full(len(e), z + d)]) for d in (-.045, .045)]); B.siec(np.concatenate([Q, Q[:, :1]], 1), GRANAT_D); Q = Q * [1, 1, 1]; Q[..., 0] = x + (Q[..., 0] - x) * 1.004; Q[..., 1] = c[1] + (Q[..., 1] - c[1]) * 1.004; Q[0, :, 2], Q[1, :, 2] = z - .006, z + .006; B.siec(np.concatenate([Q, Q[:, :1]], 1), ZLOTO)
    for i in range(4):                                                                                      # grodzie: cztery pancerne skrzydła w wachlarzu, wysunięte z kieszeni o krok
        xx = x + zn * (.40 + .13 * (4 - i)); bb = b0 + .22 + i * .19; B.pudlo((min(x, xx), bb - .07, DNO - .02), (max(x, xx), bb + .07, .86 - i * .04), (GRANAT_D, GRAFIT_D, GRANAT_D, GRAFIT_D)[i]); B.pudlo((xx - .010, bb - .073, DNO), (xx + .010, bb + .073, .84 - i * .04), STAL_D); [B.pudlo((xx - .012, bb + q - .006, DNO), (xx + .012, bb + q + .006, .845 - i * .04), ZLOTO) for q in (-.055, .055)]; B.siec([[(xx + zn * .009, bb - .02, z), (xx + zn * .009, bb + .02, z)] for z in (DNO + .1, .78 - i * .04)], CZERWONA if i == 0 else CICHA)
    sc.dodaj('filar wielkiej bramy', B)


def wieza(sc, x, b, z=0.0, k=.62, obie=True):
    """Bateria obrony ringu: baszta z gry z wielką kulą na górze i identyczną na dole (szczyt modelu −0,586, dół −4,156)."""
    los = np.random.default_rng(int(abs(x) * 100) + 3); M = np.eye(4); M[:3, :3] = np.eye(3) * .001 * k; q = lambda h: z + (h + .586) * k
    M[:3, 3] = (x, b, z + .586 * k); sc.z_gry('baszta-rog', M.copy())
    for h, zn in ((-.33, 1), (-4.412, -1)):
        a, e = los.uniform(-70, 70) * PI / 180, los.uniform(4, 26) * PI / 180; Rz = np.array([[np.cos(a), np.sin(a), 0], [-np.sin(a), np.cos(a), 0], [0, 0, 1]]); Rx = np.array([[1, 0, 0], [0, np.cos(e), -np.sin(e)], [0, np.sin(e), np.cos(e)]]); G = np.diag([1.0, 1.0, 1.0]) if zn > 0 else np.diag([-1.0, 1.0, -1.0]); A = np.eye(4); A[:3, 3] = (x, b, q(h)); A[:3, :3] = G @ Rz @ Rx * .001 * k; sc.z_gry('kula-wielka', A); A = A.copy(); A[:3, :3] = G @ Rz * .001 * k; sc.z_gry('jarzmo-wielkie', A)


def luk_bramy(B):
    """Łuk wielkiej bramy: dwa pasy ringu (przekrój klamry) nad światłem 2,9 km, w środku tor zasilania."""
    x0, a, h = WIELKA_X, WIELKA_SW / 2 + .30, WIELKA_WYS / 2; n = 90; t = np.linspace(PI, 0, n); C = np.column_stack([x0 + a * np.sign(np.cos(t)) * np.abs(np.cos(t)) ** .72, 0 * t, .55 + (h - .15) * np.sin(t) ** .72]); pts = np.array([p for p, _ in klamra.PRZEKROJ], float); kol = np.array([{PORC_G: PANC, PORC: PANC, PORC_C: PANC_C, ZLOTO: ZLOTO, GRAFIT: GRAFIT_D, CIEPLA: ZLOTA_LINIA}[m] for _, m in klamra.PRZEKROJ]); S, bok = zaokr(pts, klamra.R_NAROZA, 3)
    for b in (10.98, 11.52):
        C[:, 1] = b; T_ = styczne(C); U = np.tile([0, 1.0, 0], (n, 1)) * (1 if b < 11.2 else -1); V = np.cross(T_, U); V = V * np.sign((V * (C - [x0, b, .1])).sum(1))[:, None]; B.ksztalt(C, U, V, np.stack([S[None, :, 0] * .20 + 0 * t[:, None], S[None, :, 1] * (.20 + .10 * np.abs(np.cos(t[:, None])))], -1), kol[bok])
    for i in range(8, n - 7, 7): belka(B, (C[i, 0], 11.0, C[i, 2] + .10), (C[i, 0], 11.5, C[i, 2] + .10), .07, .05, GRANAT_D)


def czolo_pochylni(B, sc):
    """Zachodnie czoło pochylni, twarzą do gniazd: numer stanowiska i pięć wnęk z windami części."""
    x, (b0, b1) = POCH_X[0], POCH_B; z0, z1 = DNO + .14, POCH_Z - .20
    for i in range(6):
        b = b0 + .62 + i * .66; ob = superelipsa(.24, (z1 - z0) / 2, 40, 5); c = (z0 + z1) / 2; wyciag(B, ob * 1.12, ((x - .035, b, c), (0, 1.0, 0), (0, 0, 1.0)), ((x + .02, b, c), (0, 1.0, 0), (0, 0, 1.0)), PANC); wyciag(B, ob * 1.12, ((x - .035, b, c), (0, 1.0, 0), (0, 0, 1.0)), ((x - .045, b, c), (0, .93, 0), (0, 0, .93)), ZLOTO); wyciag(B, ob * 1.04, ((x - .045, b, c), (0, 1.0, 0), (0, 0, 1.0)), ((x - .044, b, c), (0, .96, 0), (0, 0, .96)), PANC); B.wielokat(np.array([(x - .0445, b + p, c + q) for p, q in ob]), GRAFIT_D)
        for k in range(4): B.pudlo((x - .052, b - .20, z0 + .08 + k * .125), (x - .046, b + .20, z0 + .09 + k * .125), STAL_D)
        B.pudlo((x - .11, b - .15, z0 + .05 + .13 * (i * 2 % 4)), (x - .05, b + .15, z0 + .09 + .13 * (i * 2 % 4)), ZOLTY); B.pudlo((x - .10, b - .11, z0 + .09 + .13 * (i * 2 % 4)), (x - .055, b + .11, z0 + .19 + .13 * (i * 2 % 4)), (PANC_S, MINIA, GRANAT_S)[i % 3]); B.pudlo((x - .05, b - .16, z1 - .035), (x - .046, b + .16, z1 - .022), ROBOCZA)


def oswietlenie(sc):
    """Lampy ze szponów na pochylnię, spod nabrzeża na dno basenu i z masztów na pokład paliwowy. Każda stoi przy świecącej oprawie z modelu."""
    for x in SZPONY: sc.plama((x, 8.4, 1.72), (0, .05, -1), 9.0, .10, 1.6, (1.0, .93, .83), 2.6); sc.plama((x, 6.7, 1.25), (-.2, .55, -1), 3.0, .10, .3, (1.0, .93, .83), 2.0)
    for x in np.arange(BASEN_X[0] + .5, 4.5, 1.1): sc.plama((x, 4.30, -.80), (0, .55, -1), 6.0, .5, .05, (1.0, .86, .66), 2.6); sc.plama((x, POCH_B[0] - .12, -.82), (0, -.30, -1), 4.0, .5, .05, (1.0, .84, .62), 2.6) if POCH_X[0] < x < POCH_X[1] else None
    for b in np.arange(5.5, 10.4, .8): sc.plama((6.12, b, -.92), (-.9, 0, -1), 1.7, .5, .05, (1.0, .86, .66), 2.6); sc.plama((-7.44, b, -.92), (.9, 0, -1), 1.0, .5, .05, (1.0, .86, .66), 2.6)      # złote pasy obu końców basenu
    for x, b in MASZTY: sc.plama((x, b, .55), (0, 0, -1), 6.0, .10, .10, (1.0, .90, .74), 2.8)
    for x, b in MASZTY[-3:-1]: sc.plama((x - .09, b, .56), (-.95, 0, -.45), 16.0, .12, .12, (1.0, .90, .74), 1.9)                 # reflektory w głąb wschodniej części basenu


def maszty(B):
    for x, b in MASZTY:
        walec(B, (x, b, WIERZCH_PORTU), (x, b, .60), .030, PANC, 14, r1=.014)
        for a in range(4): q = np.array([np.cos(a * PI / 2 + .78), np.sin(a * PI / 2 + .78), 0]) * .09; belka(B, (x, b, .575), np.array([x, b, .575]) + q, .016, .016, GRAFIT_D); B.pudlo(np.array([x, b, .555]) + q - [.03, .03, .004], np.array([x, b, .555]) + q + [.03, .03, .010], ROBOCZA)


def zbuduj(sc, det=2):
    for n, f in (('posadzka basenu', posadzka), ('grobla', grobla), ('warsztaty pochylni', warsztaty_pochylni), ('próg od kosmosu', prog), ('łuk wielkiej bramy', luk_bramy), ('maszty', maszty)): B = Bufor(); f(B); sc.dodaj(n, B)
    B = Bufor(); czolo_pochylni(B, sc); sc.dodaj('czoło pochylni', B); oswietlenie(sc)
    import brama
    brama.napis(sc, 'POCHYLNIA 1', (POCH_X[0] + .012, 9.05, POCH_Z - .085), (0, -1, 0), (0, 0, 1), .115, ZLOTO, .010)
    for x in BATERIE: wieza(sc, x, 11.93, -.586, 1.0)
    for zn in (-1, 1): filar_bramy(sc, WIELKA_X + zn * (WIELKA_SW / 2 + .42), -zn)
