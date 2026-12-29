# ROBOTY MIASTA — PIERŚCIEŃ Z PRZEWODEM: bęben na plecach. Robot idzie od szafki przy ulicy do wejścia, przewód odwija się za nim, a ręce ma wolne. Dwie kości więcej: `stelaz` jedzie
# razem z tułowiem, `beben` kręci się z przebytą drogą. Widać je tylko wtedy, gdy strona o to poprosi (bit `SW.beben`), więc chód i praca to te same ruchy co zawsze.
import numpy as np
from siatka import A, PI
from sdf import (gdzie, odsun, prostokat, pudelko, roz, suma, symetria, walec, wkolo)
from kosci import Kosc, rama
from elementy import *

OS_B = (-.462, 0, .215)                                                  # oś bębna względem początku tułowia
R_T, R_Z, SZ_B = .235, .196, .300                                        # tarcza, zwoje, odstęp tarcz
ZEJSCIE = (-.700, 0, .060)                                               # tu przewód schodzi z prowadnicy (względem tułowia)
OBROT_NA_CYKL = {'idzie': 480, 'niesie': 420}                            # stopnie na dwa kroki; bęben ma sześć takich samych pól, więc pętla nie skacze


def b_stelaz(K):
    """Rama na plecaku: dwa ramiona do osi bębna, poprzeczka, uchwyt i prowadnica przewodu z rolką."""
    l = K.lod; ox, _, oz = OS_B; B = lambda f: symetria(f, 1)
    F = B(suma(tarcza([(-.186, .330), (ox, oz)], .026, .040, .016, SZ_B / 2 + .052), tarcza([(-.186, .175), (ox, oz)], .022, .034, .016, SZ_B / 2 + .052), r=.010)); K.bryla(F, 'pancerzSzary', [.0022, .0045, .012][l], R=.36, c=(-.32, 0, .24))
    K.bryla(suma(pudelko((.022, .180, .220), .010, (-.196, 0, .262)), B(pudelko((.020, .130, .030), .006, (-.192, .130, .330))), B(pudelko((.020, .130, .026), .006, (-.192, .130, .175))), r=.006), 'kompozyt', [.0022, .0045, .012][l], R=.26, c=(-.196, 0, .26))
    n = [28, 12, 6][l]; K.sk.walec((ox, -SZ_B / 2 - .078, oz), .014, SZ_B + .156, n, 'chrom', 'y', .002)
    for s in (-1, 1): K.sk.obrotowa([(0, -.012), (.032, -.012), (.036, -.006), (.036, .006), (.030, .012), (0, .012)], n, ['barwny'] * 5, os='y', c=(ox, s * (SZ_B / 2 + .070), oz), kat=30)
    # prowadnica: dwa pręty w dół i w tył, na końcu rolka, spod której schodzi przewód
    zx, _, zz = ZEJSCIE
    if l < 2:
        for s in (-1, 1): K.rura([(ox, s * (SZ_B / 2 + .044), oz - .02), (ox - .06, s * (SZ_B / 2 + .040), oz - .15), (zx + .05, s * .070, zz - .01), (zx + .012, s * .040, zz + .012)], .008, 'szczotka', 12)
        K.sk.walec((zx + .012, -.044, zz + .024), .020, .088, n, 'kompozyt', 'y', .002)
        K.rura([(ox - .150, .02, oz - .126), (ox - .190, .012, oz - .150), (zx + .020, 0, zz + .010), (zx - .010, 0, zz - .020), (zx - .020, 0, zz - .060)], .011, 'barwny', 12)


def b_beben(K):
    """Bęben: dwie białe tarcze z sześcioma otworami, barwne obręcze i zwoje przewodu w tej samej barwie. Zero w osi, oś wzdłuż Y."""
    l = K.lod; n = [64, 26, 12][l]; r = .0115; ile = int(SZ_B / (2 * r)); m = ile * [6, 2, 0][l] or 1; t = np.linspace(-.5, .5, m + 1)
    f = [(R_Z - (r * .55 * (.5 - .5 * np.cos(2 * PI * (q + .5) * ile)) if l < 2 else 0), q * (SZ_B - .006)) for q in t]; K.sk.obrotowa([(R_Z - .02, -SZ_B / 2 + .003), *f, (R_Z - .02, SZ_B / 2 - .003)], n, 'barwny', os='y', kat=60 if l < 2 else 30)
    T = walec(R_T, .013, .003, (0, 0, 0), 'y'); w = wkolo_y(.150, .048, 6) if l < 2 else None
    for s in (-1, 1):
        c = (0, s * SZ_B / 2, 0); G = gdzie(roz(T, w, r=.003) if w else T, c); K.bryla(G, 'pancerz', [.0022, .0048, .014][l], R=.27, c=c)
        K.sk.obrotowa([(R_T - .016, -.010), (R_T + .004, -.010), (R_T + .007, 0), (R_T + .004, .010), (R_T - .016, .010)], n, 'barwny', os='y', c=c, kat=40)
        K.sk.obrotowa([(0, -.018), (.040, -.018), (.046, -.012), (.046, .012), (.040, .018), (0, .018)], [28, 12, 6][l], ['szczotka'] * 5, os='y', c=c, kat=30)


def wkolo_y(rr, r, ile):
    """Walce w poprzek osi Y, rozstawione w kole."""
    P = [(rr * np.cos(2 * PI * i / ile), rr * np.sin(2 * PI * i / ile)) for i in range(ile)]; return lambda p: np.minimum.reduce([np.sqrt((p[0] - x) ** 2 + (p[2] - z) ** 2) - r for x, z in P])


def do_pozy(R, ruch, faza):
    """Dokłada obie kości do pozy Pierścienia."""
    from sdf import obrot
    p, Q = R['tulow'][:2]; R['stelaz'] = (p, Q); R['beben'] = (p + Q @ A(*OS_B), Q @ obrot((0, 1, 0), OBROT_NA_CYKL.get(ruch, 0) * faza)); return R
