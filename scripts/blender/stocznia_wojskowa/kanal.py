# KANAŁ I TŁO: istniejąca aleja 3 km z portu, stacja szybkiej kolei z gry, dalsze pasy portu z gry i sylwetka miasta wojskowego.
import numpy as np
import warsztat                                                     # noqa: F401
import port
from bryly import Bufor, krzywa, norm, styczne, zaokr, gladko, PI
from miara import KROK
from miary import *
from scena import belka, walec, superelipsa, wyciag, tarcza
import modele
from tworzywa_w import *

Y0, Y1 = -9.6, 7.1                                         # odcinek, na którym bok od kosmosu należy do stoczni


def koryto(B, x0, x1):
    """Kanał i pokład od strony miasta: profil portu do b = 1,95, po stronie stoczni zamyka go grzbiet."""
    p = [((-6.4, WIERZCH_PORTU), POSADZKA), ((-1.95, WIERZCH_PORTU), PANC), ((-1.54, -.79), PANC_C), ((-1.54, DNO_KANALU), POSADZKA), ((1.54, DNO_KANALU), PANC_C), ((1.54, -.79), PANC), ((1.95, WIERZCH_PORTU), PANC), ((1.96, -.70), PANC)]; X = np.linspace(x0, x1, 40); B.siec(np.array([[(x, *q) for q, _ in p] for x in X]), [m for _, m in p][:-1], odwroc=True); B.siec([[(x, *q) for q in ((-6.4, WIERZCH_PORTU), (-6.4, -4.35), (4, -4.35))] for x in (x0, x1)], [PANC, GRANAT_D])


def sciany(B, sc, x0, x1):
    """Ściany kanału: pilastry co 236 m z rytmu portu, między nimi ciepłe światło od dołu, u góry warga ze złotą linią, niżej turkus ruchu cywilnego."""
    for s in (-1, 1):
        for x in np.arange(x0, x1, .2365):
            n = 11; q = np.array([(1.60, -.76), (1.46, -.84), (1.475, -1.15), (1.49, -1.70), (1.45, -2.30), (1.36, -2.66), (1.34, -2.72)]); q = krzywa(q, n); C = np.column_stack([np.full(n, x), s * q[:, 0], q[:, 1]]); X = np.tile([1.0, 0, 0], (n, 1)); T_ = styczne(C); V = np.cross(X, T_); V = V * np.sign(V[:, 1:2] * -s); B.ksztalt(C, X, V, zaokr([(-.030, -.06), (.030, -.06), (.020, .03), (-.020, .03)], .01, 2)[0], PANC, (PANC, PANC)); B.pudlo((x + .085, min(s * 1.50, s * 1.535), -2.50), (x + .155, max(s * 1.50, s * 1.535), -2.47), LAMPA)
            B.pudlo((x + .06, min(s * 1.51, s * 1.538), -1.02), (x + .176, max(s * 1.51, s * 1.538), -1.005), ROBOCZA)
        wr = zaokr([(1.40, -.86), (1.38, -.80), (1.42, -.72), (1.62, -.66), (1.96, -.70), (1.96, -.86)], [.02, .03, .05, .05, .02, 0], 4)[0]; B.siec(np.array([[(x, s * b, z) for b, z in wr] for x in np.linspace(x0, x1, 30)]), PANC, odwroc=s > 0); B.siec([[(x, s * 1.3835, -.808), (x, s * 1.3835, -.790)] for x in (x0, x1)], ZLOTA_LINIA); B.siec([[(x, s * 1.455, -1.92), (x, s * 1.455, -1.895)] for x in (x0, x1)], TURKUS_LINIA); belka(B, (x0, s * 1.47, -1.90), (x1, s * 1.47, -1.90), .05, .06, GRANAT_D)
    B.siec([[(x, -.016, DNO_KANALU + .006), (x, .016, DNO_KANALU + .006)] for x in np.linspace(x0, x1, 30)], ZLOTA_LINIA)
    for b in (-1.0, 1.0): B.siec([[(x, b - .007, DNO_KANALU + .006), (x, b + .007, DNO_KANALU + .006)] for x in np.linspace(x0, x1, 30)], TURKUS_LINIA)
    for x in np.arange(x0 + .5, x1, .9): B.siec([[(x + a, b, DNO_KANALU + .004) for b in (-1.3, 1.3)] for a in (-.006, .006)], CICHA)


def dalej(B, sc, zasieg):
    """Port poza stocznią: kadłub z projektu ringu i pasy, ramy, baszty z gry."""
    from miary import S0
    for a, c in ((-zasieg, Y0), (Y1, zasieg)):
        b = port.kadlub(np.linspace(a, c, 80)); b.F[4], b.M[4] = b.F[4][:0], b.M[4][:0]                     # bez ciepłej linii na środku pokładu: przy stoczni złota linia znaczy drogę
        sc.dodaj('port za stocznią', b); k0, k1 = int(np.ceil(a / KROK)), int(np.floor(c / KROK))
        for k in range(k0, k1):
            x = (k + .5) * KROK; M = np.eye(4); M[:3, :3] *= .001
            for q in (-.25, .25): M[:3, 3] = (x + q * KROK, 11.8, 0); sc.z_gry('pas-szeroki', M.copy())
            M[:3, 3] = (x, 11.8, 0); sc.z_gry('rama', M.copy())
    for k in range(int(Y0 / KROK), int(Y1 / KROK) + 1): M = np.eye(4); M[:3, :3] *= .001; M[:3, 3] = (k * KROK, 11.80, -.25); sc.z_gry('rama', M)


def stacja(sc):
    """Stacja szybkiej kolei: hale i czoła z gry na pokładzie za bramą, przed nimi pas wsiadania z turkusową linią."""
    M = np.eye(4); M[:3, :3] *= .001; L = .946
    for k in range(4): M[:3, 3] = (STACJA + (k - 1.5) * L, 0, 0); sc.z_gry('hala', M.copy())
    M[:3, 3] = (STACJA - 2 * L - .02, 0, 0); sc.z_gry('hala-czolo', M.copy()); Q = M.copy(); Q[:3, :3] = np.diag([-1.0, 1.0, 1.0]) * .001; Q[:3, 3] = (STACJA + 2 * L + .02, 0, 0); sc.z_gry('hala-czolo', Q)
    B = Bufor(); x0, x1 = STACJA - 1.6, STACJA + 3.2; B.siec([[(x, 1.96, WIERZCH_PORTU + .004), (x, 4.15, WIERZCH_PORTU + .004)] for x in np.linspace(x0, x1, 12)], POSADZKA, odwroc=True)
    for b in (2.35, 3.85): B.siec([[(x, b - .012, WIERZCH_PORTU + .007), (x, b + .012, WIERZCH_PORTU + .007)] for x in (x0, x1)], TURKUS_LINIA)
    for k in range(7): x = x0 + .5 + k * .66; [B.siec(np.array([[(x + .10, 3.1, WIERZCH_PORTU + .008), (x + .05, 3.1, WIERZCH_PORTU + .008)], [(x, 3.1 + s * .16, WIERZCH_PORTU + .008), (x - .05, 3.1 + s * .16, WIERZCH_PORTU + .008)]]), TURKUS_LINIA) for s in (-1, 1)]
    for x in np.arange(STACJA - 1.4, STACJA + 3.0, 1.1):                                                    # niskie maszty przy pasie, każdy z dwiema oprawami
        walec(B, (x, 2.12, WIERZCH_PORTU), (x, 2.12, -.42), .020, PANC, 12, r1=.010); belka(B, (x, 2.08, -.425), (x, 2.34, -.415), .022, .016, GRAFIT_D); B.pudlo((x - .012, 2.20, -.434), (x + .012, 2.34, -.428), ROBOCZA); sc.plama((x, 2.30, -.44), (0, .55, -1), .42, .10, .10, (1.0, .90, .74), 2.7)
    sc.dodaj('pas wsiadania', B)
    import brama
    brama.napis(sc, 'SZYBKA KOLEJ', (STACJA, 4.12, -.30), (1, 0, 0), (0, 0, 1), .16, ZLOTA_LINIA, .004); T_ = Bufor(); T_.pudlo((STACJA - .78, 4.126, -.39), (STACJA + .78, 4.150, -.20), GRANAT_D); T_.pudlo((STACJA - .80, 4.122, -.402), (STACJA + .80, 4.154, -.390), ZLOTO); sc.dodaj('tablica stacji', T_)          # pełna tablica: od tyłu napis nie prześwituje lustrzanie
    for dx, n in ((-1.3, 'statek-150'), (.4, 'statek-96'), (1.7, 'statek-220')): M = np.eye(4); M[:3, :3] *= .001; M[:3, 3] = (STACJA + dx, 3.0, WIERZCH_PORTU + .07); sc.z_gry(n, M)


def ruch(sc, x0, x1, ile=26):
    """Ruch cywilny pod poziomem gry, przy ścianach: w stronę portu prawą stroną, z powrotem lewą."""
    los = np.random.default_rng(77)
    for i in range(ile):
        s = 1 if i % 2 else -1; n = ('statek-38', 'statek-62', 'statek-96', 'statek-150', 'statek-220')[los.integers(5)]; M = np.eye(4); k = -1.0 if s > 0 else 1.0; M[:3, :3] = np.diag([k, k, 1.0]) * .001; M[:3, 3] = (los.uniform(x0, x1), s * los.uniform(.70, 1.18), los.uniform(-1.75, -1.25)); sc.z_gry(n, M)


def miasto(B, x0, x1, gest=1.0):
    """Sylwetka miasta wojskowego po stronie Ziemi: koszary w długich rzędach, schrony pod kopułami, sztab. Tło, nie projekt."""
    los = np.random.default_rng(5); e = superelipsa(1, 1, 24, 4.0)
    def blok(x, b, w, d, h, k=.86, m=ZIEMIA_MIASTO): Z = [(1, 0), (1, h * .82), (k, h), (k * .8, h * 1.02)]; P = np.array([np.column_stack([x + e[:, 0] * w * q, b + e[:, 1] * d * q, np.full(24, WIERZCH_PORTU + z)]) for q, z in Z]); P = np.concatenate([P, P[:, :1]], 1); B.siec(P, [m] * 24); B.wielokat(P[-1, :-1], GRANAT_D)
    for x in np.arange(x0, x1, .78):
        if los.random() > gest: continue
        t = int(x / 4.7) % 3
        if t == 0:
            for b in (-2.5, -3.2, -3.9, -4.6, -5.3): blok(x + .36, b, .31, .12, .14 + .05 * los.random())
        elif t == 1:
            for b in (-2.7, -3.8, -4.9): r = .30 + .06 * los.random(); B.toczenie((x + .39, b, WIERZCH_PORTU), (0, 0, 1), [(r * 1.12, 0), (r * 1.10, .05), (r, .07), (r * .92, .18), (r * .62, .30), (0, .35)], [GRANAT_D, ZLOTO, PANC, PANC, PANC], 40)
        else:
            for b in (-2.6, -3.5, -4.4, -5.3): blok(x + los.uniform(.2, .5), b, .14 + .1 * los.random(), .16, .25 + .55 * los.random() ** 2, .7)
    for b in (-2.08, -5.95): B.siec([[(x, b - .012, WIERZCH_PORTU + .006), (x, b + .012, WIERZCH_PORTU + .006)] for x in np.linspace(x0, x1, 20)], CICHA)                   # aleje miasta
    for x, b, h in ((13.6, -4.3, 1.55), (-3.0, -4.6, 1.25), (27.5, -3.9, 1.1)):
        if x0 < x < x1: q = krzywa(np.array([(.42, .30, 0), (.30, .22, h * .3), (.20, .15, h * .65), (.24, .18, h * .86), (.10, .08, h)]), 24); P = np.array([np.column_stack([x + e[:, 0] * a, b + e[:, 1] * w, np.full(24, WIERZCH_PORTU + z)]) for a, w, z in q]); B.siec(np.concatenate([P, P[:, :1]], 1), PANC); B.siec([[(x + e[i % 24, 0] * .243, b + e[i % 24, 1] * .183, WIERZCH_PORTU + h * k) for i in range(25)] for k in (.845, .872)], STEROWNIA)


def stos_plyt(B, x, b, z, w, d, ile, nr=0):
    """Płyty pancerza leżą jedna na drugiej na palecie, przełożone belkami; zawiesia czekają na rogach."""
    B.pudlo((x - w, b - d, z), (x + w, b + d, z + .022), GRAFIT_D)
    for k in range(ile):
        q = z + .030 + k * .036; dx, db = .012 * ((k * 7 + nr) % 3 - 1), .010 * ((k * 5 + nr) % 3 - 1); o = superelipsa(w * .94, d * .92, 32, 9); wyciag(B, o, ((x + dx, b + db, q), (1.0, 0, 0), (0, 1.0, 0)), ((x + dx, b + db, q + .024), (1.0, 0, 0), (0, 1.0, 0)), MINIA if (k + nr) % 4 == 3 else PANC_S, (GRAFIT_D, MINIA if (k + nr) % 4 == 3 else PANC_S))
        for s_ in (-.6, .6): B.pudlo((x + w * s_ - .012, b - d * .9, q + .024), (x + w * s_ + .012, b + d * .9, q + .036), GRAFIT_D)
    for sx in (-1, 1):
        for sb in (-1, 1): B.pudlo((x + sx * w - .014, b + sb * d - .014, z), (x + sx * w + .014, b + sb * d + .014, z + .05 + ile * .036), ZOLTY)


def zaplecze(B, sc):
    """Zachodni pokład za pirsem: zbiorniki paliwa w pancernych gniazdach i rurociągi. Wschodni za basenem: plac gotowych sekcji."""
    for i in range(4):
        for j in range(3):
            x, b, r = -9.0 - i * .92, 7.35 + j * 1.15, .36; c = np.array([x, b, WIERZCH_PORTU]); B.toczenie(c, (0, 0, 1), [(r * 1.28, 0), (r * 1.28, .06), (r * 1.10, .12), (r * 1.02, .12)], [GRANAT_D, PANC, GRAFIT_D], 48); t = np.linspace(0, PI / 2, 12); B.toczenie(c, (0, 0, 1), [(r, .10), (r, .42)] + [(r * np.cos(a), .42 + r * .8 * np.sin(a)) for a in t[1:]], PANC, 56)
            for z in (.18, .40): B.toczenie(c + [0, 0, z], (0, 0, 1), [(r * 1.02, -.014), (r * 1.02, .014)], ZLOTO, 56)
            B.rura([c + [r, 0, .10], c + [r + .10, 0, .06], c + [r + .10, .57, .06]], .030, RURA, 10)
    for b in (7.92, 9.07): C = np.array([(x, b, WIERZCH_PORTU + .06) for x in np.linspace(-12.2, -7.7, 20)]); B.rura(C, .045, RURA, 14); [walec(B, q - [.03, 0, 0], q + [.03, 0, 0], .062, ZLOTO, 16) for q in C[2::3]]
    for k in range(3):                                                                                                     # gotowe pierścienie kadłuba czekające na pochylnię
        x = 8.5 + k * .66; e = superelipsa(.62, .42, 57, 2.6); e = np.vstack([e, e[:1]])
        for d in (-.12, 0, .12): P = [np.column_stack([np.full(len(e), x + d + q), 9.45 + e[:, 0] * s, -.38 + e[:, 1] * s]) for s, q in ((1, -.012), (1, .012), (.93, .012), (.93, -.012), (1, -.012))]; B.siec(np.stack(P, 1), MINIA)
        for od, do in ((.05, .75), (.95, 1.35)): w = superelipsa(.626, .426, 26, 2.6, od=od * PI, do=do * PI); P = np.array([[(x + d, 9.45 + a * s, -.38 + c * s) for a, c in w] for d, s in ((-.17, 1), (.17, 1), (.17, .985), (-.17, .985), (-.17, 1))]); B.siec(P, PANC)
        B.pudlo((x - .14, 9.10, WIERZCH_PORTU), (x + .14, 9.80, WIERZCH_PORTU + .05), ZOLTY)
    # palety z płytami pancerza bliżej stacji: pierścienie nie mogą tu stać, bo na wprost gniazda wyglądałyby jak brama
    for i in range(5):
        for j in range(2): stos_plyt(B, 8.25 + i * .78, 6.35 + j * .78, WIERZCH_PORTU, .27, .25, 4 + (i * 3 + j * 2) % 5, i + j)
    # opaski krawędzi basenu na obu końcach
    for x, zn, b0 in ((-7.62, 1, 6.75), (6.30, -1, 5.0)): p = zaokr([(0, -.86), (zn * .02, -.80), (zn * .12, -.80), (zn * .17, -.90), (zn * .12, -1.05), (0, -1.12), (0, DNO)], [0, .02, .04, .05, .04, .02, 0], 3)[0]; B.siec(np.array([[(x + a, b, z) for a, z in p] for b in (b0, 11.3)]), PANC, odwroc=zn < 0); B.siec([[(x + zn * .171, b, z) for b in (b0, 11.3)] for z in (-.905, -.890)], ZLOTA_LINIA)
    for a, c, d, e_ in ((-13.4, -7.62, 4.30, 11.4), (6.30, 7.2, 4.4, 11.4)): B.siec([[(x, d, WIERZCH_PORTU + .003), (x, e_, WIERZCH_PORTU + .003)] for x in np.linspace(a, c, 12)], POSADZKA, odwroc=True)


def zbuduj(sc, det=2, zasieg=60, od=Y0, do=30.0):
    B = Bufor(); koryto(B, Y0, Y1); sc.dodaj('koryto kanału', B); B = Bufor(); sciany(B, sc, od, do); sc.dodaj('ściany kanału', B); dalej(None, sc, zasieg); stacja(sc); ruch(sc, -4, 34); B = Bufor(); miasto(B, -16, 44); sc.dodaj('sylwetka miasta', B); B = Bufor(); zaplecze(B, sc); sc.dodaj('zaplecze', B)
