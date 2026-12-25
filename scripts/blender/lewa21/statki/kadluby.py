# PIĘĆ MAŁYCH STATKÓW CYWILNYCH Terra Novy na parkingi lewej strony ringu (38, 62, 96, 150 i 220 m). Tylko do oglądania, bez fizyki i broni.
# Z kanału widać głównie obrys z góry, więc każdy ma inny: kropla z ogonem, dwa pływaki, sierp, soczewka, długi kadłub pod łukiem.
# detal: 2 pełny (do 4000 trójkątów), 1 średni (do 900), 0 daleki (do 120). Powierzchnie: `bryla.py`, barwy: `barwy_statkow.py`.
# Silniki są zgaszone (statek stoi w łożu). Miejsca dysz i świateł dla statków w ruchu oddaje `ZNAKI` — zbiera je sama budowa.
import numpy as np
from bryla import A, PI, Bufor, Kadlub, Plat, denko, dysza, krzywa, lustro_y, na_ziemi, plaszcz, plytka, szwy
from barwy_statkow import *

K_ = krzywa
ZNAKI = {}                                                                      # (id) → {'dysze': [[x, y, z, promień]…], 'swiatla': [[x, y, z, barwa]…]}
_dysze, _swiatla = [], []


def wybierz(d, *w): return w[2 - d]
def L_(a, b, n): return np.linspace(a, b, n)
def plus(f, o): return lambda x: f(x) + o                                         # granica pasa obok drugiej
def przy(f, o): return lambda x: f(x) + o * (f(x) > 0)                            # listwa przy szybie: znika tam, gdzie szyby nie ma


def na_boku(k, y):
    """Granica pasa prowadzona po odległości od osi: f(x), przy którym góra kadłuba ma bok y(x). Dzięki temu linia malowania nie faluje razem z obrysem."""
    def f(x):
        x = np.asarray(x, float); a, c = np.zeros(x.shape), np.ones(x.shape)
        for _ in range(24): m = (a + c) / 2; w = k.gora(x, m)[..., 1] - k.oy < y(x); a, c = np.where(w, m, a), np.where(w, c, m)
        return (a + c) / 2
    return f


def klapa(b, k, x0, x1, f0, f1, h, obie=True, **q):
    """Właz serwisowy: ta sama barwa co kadłub, ciemna szczelina dookoła."""
    (naburtach if obie else plytka)(b, k, x0, x1, f0, f1, h, LAK_A, brzeg=GRAFIT, **q)


def lampy(b, lewa, tyl=(), r=.18):
    """Światła pozycyjne: czerwone na lewej burcie, zielone na prawej, białe na rufie."""
    x, y, z = lewa
    for s, m, c in ((1, CZERWONE, 'czerwone'), (-1, ZIELONE, 'zielone')): b.skrzynie(A(x, s * y, z), (4 * r, 1.6 * r, 1.2 * r), m); _swiatla.append([x, s * y, z + .6 * r, c])
    for q in tyl: b.skrzynie(A(*q), (.8 * r, 5 * r, 1.4 * r), BIALE); _swiatla.append([*q, 'biale'])


def antena(b, x, y, z, h, gr=.07): b.prety(A(x, y, z), A(x - h * .22, y, z + h), gr, gr, STAL); b.skrzynie(A(x - h * .22, y, z + h), (gr * 3, gr * 3, gr * 3), CZERWONE)


def naburtach(b, k, x0, x1, f0, f1, h, m, **q):
    """Ta sama płytka na obu burtach."""
    for s in (1, -1): plytka(b, k, x0, x1, *sorted((s * f0, s * f1)), h, m, **q)


def zebra(b, k, x0, co, ile, szer, f, h):
    """Żaluzja chłodnicy: rząd listew w poprzek grzbietu (z załamaniem na nim, bo prosta listwa chowałaby się w kadłubie)."""
    for i in range(ile): plytka(b, k, x0 + co * i, x0 + co * i + szer, -f, f, h, GRAFIT, nf=2)


def silnik(b, x, y, z, r, dl, d, n=14, sy=1.0, obie=True):
    """Dysza wystająca z rufy; `obie` — ma bliźniaczkę na drugiej burcie."""
    if d == 2: dysza(b, x, y, z, r, dl, LAK_A, LAK_B, 2, sy=sy, n=n)
    elif d == 1: b.toczenie((x, y, z), [(r, 0), (r * .96, dl)], LAK_A, 8, os='x', sx=sy); b.toczenie((x, y, z), [(0, dl * .2), (r, 0)], CZERN, 8, os='x', sx=sy)
    if d == 2: _dysze.append([x, y, z, r * .70]); y and obie and _dysze.append([x, -y, z, r * .70])


def gondola(b, x0, x1, oy, oz, r, d, splaszcz=1.0, dl_dyszy=None, n=None):
    """Gondola silnika: dysza na rufie, płaszcz z pasem, zaokrąglona głowica w mosiężnej obręczy (wlotu nie ma, bo w próżni nie ma czego wciągać)."""
    dl = x1 - x0; n = n if n and d == 2 else wybierz(d, 14, 10, 4); q = dl_dyszy or .30 * dl; g = min(.16 * dl, r * 1.1) / dl; m, m2 = LAK_A, LAK_B
    if d == 2:
        silnik(b, x0, oy, oz, r, q, 2, n, splaszcz); pr = [(r * .97, q * .55), (r * 1.02, dl * .42), (r, dl * .58), (r * .99, dl * .595), (r * .96, dl * (.985 - g)), (r * .95, dl * (1 - g)), (r * .74, dl * (1 - .38 * g)), (r * .36, dl * (1 - .07 * g)), (0, dl)]; ms = [m, m2, MOSIADZ, m, MOSIADZ, m, m, m]
    elif d == 1: pr = [(r * .92, 0), (r, q * .30), (r * 1.02, dl * .42), (r, dl * .60), (r * .95, dl * (1 - g)), (r * .62, dl * (1 - .25 * g)), (0, dl)]; ms = [GRAFIT, m, m2, m, m, m]; b.toczenie((x0, oy, oz), [(r * .1, q * .3), (r * .92, 0)], CZERN, n, os='x', sx=splaszcz)
    else: pr = [(r * 1.1, 0), (r, dl * .84), (0, dl)]; ms = [m, m]; b.toczenie((x0, oy, oz), [(0, .05), (r * 1.1, 0)], CZERN, n, os='x', sx=splaszcz)
    b.toczenie((x0, oy, oz), pr, ms, n, os='x', sx=splaszcz)


PROFIL = {2: ((1, .12), (.72, .80), (.34, 1.0), (.08, .55), (0, 0)), 1: ((1, .10), (.45, 1.0), (0, 0)), 0: ((1, 0), (.4, 1.0), (0, 0))}


def plat(b, S, d, m, gestosc=0, prof=None, spod=GRAFIT, natarcie=MOSIADZ, splyw=None, koniec=None):
    """Płat z cięciw `S`. m(i, n) — materiał wierzchu w przęśle i z n; pełny model ma mosiężne natarcie i osobny spód."""
    pr = prof or PROFIL[d]; p = Plat(S, gestosc); n, j2 = len(p.S) - 1, 2 * (len(pr) - 1); h = j2 // 2
    def mat(i, j): return natarcie if d == 2 and j in (h - 1, h) else spod if j < h else splyw if d == 2 and splyw is not None and j == j2 - 1 else m(i, n)
    p.rysuj(b, mat, pr, koniec=koniec); return p


# ── 38 m: KROPLA ── łódź rodzinna: szeroki przeszklony przód, ogon zwężony do belki, silniki na krótkich ramionach. Obrys odwrotny niż u reszty
def statek_38(d=2):
    b = Bufor(); k = Kadlub(K_((-19, .75), (-14, 1.25), (-8, 2.5), (-1, 4.1), (6, 4.75), (12, 4.2), (16.2, 2.75), (18.4, 1.1), (19, .1)), K_((-19, 3.6), (0, 3.0), (19, 3.3)),
        K_((-19, 4.5), (-12, 5.3), (-5, 6.5), (2, 7.55), (8, 7.45), (13, 6.4), (17, 4.7), (19, 3.4)), K_((-19, 2.7), (-10, 1.1), (-2, .05), (6, 0), (13, .75), (17.6, 2.3), (19, 3.2)),
        K_((-19, 2.2), (0, 2.35), (12, 2.25), (19, 2.0)), K_((0, 2.4)), K_((-19, 0), (-4, .34), (8, .34), (19, 0)))
    brzeg = K_((-19, .60), (0, .66), (4, .74), (12, .84), (19, .86))                 # dolna krawędź szyby, za kabiną ta sama linia prowadzi pas malowania
    X, sz = szwy(wybierz(d, [-19, -16, -13, -10.4, -8, -5.6, -3.2, -1, .8, 2.2, 3.4, 4.8, 7.8, 9.4, 12.2, 13.6, 15.8, 16.6, 17.4, 18, 18.5, 18.85, 19], [-19, -13, -8, -3, .8, 3.4, 6, 9, 12, 14.6, 16.8, 18.3, 19], [-19, -5, 3.4, 12, 19]), [-8.9, 6.3, 10.9, 14.9] if d == 2 else [], .20)
    def mat(x, j):
        if .8 < x < 3.4: return LAK_B                                              # kołnierz za szybą
        if x > 3.4: return MOSIADZ if j < 7 and sz(x) else (MOSIADZ, SZYBA, SZYBA, SZYBA, SZYBA, CIEPLE, SZYBA, LAK_A)[j]
        return GRAFIT if sz(x) else (LAK_A, LAK_A, LAK_A, LAK_A, LAK_A, LAK_B, LAK_B, LAK_A)[j]
    if d == 2:
        plaszcz(b, k, X, [0, .028, .20, .37, .54, plus(brzeg, -.085), plus(brzeg, -.055), brzeg, 1], mat); plaszcz(b, k, X, [0, .22, .45, .70, .93, 1], lambda x, j: (GRAFIT, GRAFIT, LAK_A, LAK_A, MOSIADZ)[j], False); denko(b, k, -19, GRAFIT, .25)
        naburtach(b, k, 4.4, 7.0, .86, .985, .05, LAK_B, brzeg=MOSIADZ, nx=2, nf=2); klapa(b, k, -7.8, -5.4, .16, .46, .07, wciecie=.05, nx=2, nf=3); naburtach(b, k, 15.4, 17.2, .90, .98, .05, BIALE, brzeg=GRAFIT); zebra(b, k, -12.9, .6, 5, .3, .26, .12)
    elif d == 1: plaszcz(b, k, X, [0, .30, .56, plus(brzeg, -.07), brzeg, 1], lambda x, j: LAK_B if .8 < x < 3.4 else (SZYBA, SZYBA, SZYBA, CIEPLE, LAK_A)[j] if x > 3.4 else LAK_B if j == 3 else LAK_A); plaszcz(b, k, X, [0, .5, 1], lambda x, j: (GRAFIT, LAK_A)[j], False); denko(b, k, -19, GRAFIT)
    else: plaszcz(b, k, [-19, .8, 3.4, 13, 19], [0, .8, 1], lambda x, j: LAK_B if .8 < x < 3.4 else SZYBA if j == 0 and x > 3 else LAK_A); plaszcz(b, k, [-19, .8, 3.4, 13, 19], [0, 1], lambda x, j: LAK_A, False); denko(b, k, -19, LAK_B)
    od = len(b.p); S = [(2.0, 4.4, -.2, -9.4, 1.5), (4.6, 5.0, -1.6, -9.4, 1.15), (7.2, 5.0, -3.0, -9.8, .95), (8.8, 4.7, -3.6, -10.2, .9)]
    plat(b, S if d == 2 else [S[0], S[-1]], d, lambda i, n: LAK_A, wybierz(d, 6, 0, 0), splyw=LAK_B); gondola(b, -14.4, 1.6, 9.1, 4.35, 1.75, d, dl_dyszy=4.6, n=20)
    if d == 2: b.skrzynie(A(-3.4, 10.9, 4.3), (2.4, .08, .16), CYJAN)
    lustro_y(b, od)
    if d == 2: b.toczenie((-19.2, 0, 3.6), [(0, .14), (.66, .14), (.74, .02), (.92, 0), (1.14, .06), (1.24, .30), (1.24, 1.25), (1.17, 1.4), (.55, 1.4)], [GRAFIT, CYJAN, MOSIADZ, GRAFIT, MOSIADZ, LAK_B, MOSIADZ, GRAFIT], 18, os='x')      # śluza rufowa, tędy wsiada załoga; płaskie czoło kołnierza daje równy styk z kadłubem
    if d == 2: lampy(b, (-9.8, 10.95, 4.35), [(-19.05, 0, 3.6)], .13); antena(b, -3.6, 0, 6.65, 1.7, .05)
    return b


# ── 62 m: DWA PŁYWAKI ── łódź wycieczkowa: dwa smukłe kadłuby z napędem, między nimi przeszklony salon zawieszony na łukach
def statek_62(d=2):
    b = Bufor(); Y = 12.2
    s = Kadlub(K_((-15, 2.6), (-8, 4.9), (4, 5.9), (13, 5.0), (19, 2.9), (22, .3)), K_((-15, 7.2), (6, 6.7), (22, 6.5)), K_((-15, 9.0), (-6, 10.9), (4, 11.4), (13, 10.3), (19, 8.3), (22, 6.65)), K_((-15, 5.6), (-4, 4.1), (12, 4.2), (22, 6.3)), K_((-15, 2.6), (4, 2.7), (22, 2.2)), K_((0, 2.4)))
    X, sz = szwy(wybierz(d, [-15, -12, -9, -6, -3, 0, 4.5, 7, 12, 14.5, 18.4, 20.4, 21.5, 22], [-15, -9, -4, 1, 6, 11, 15, 19, 22], [-15, 4, 22]), [-7.7, 2.3, 9.7, 16.9] if d == 2 else [], .18); dach = K_((-15, .60), (-9, .60), (2, .44), (9, .26), (22, .26))
    if d == 2:
        plaszcz(b, s, X, [0, .15, .20, dach, plus(dach, .03), .66, .72, .84, .90, 1], lambda x, j: LAK_A if x < -7.8 else MOSIADZ if sz(x) else (SZYBA, MOSIADZ, LAK_A if x < 9.6 else SZYBA, MOSIADZ if x < 9.6 else SZYBA, SZYBA, CIEPLE, SZYBA, MOSIADZ, LAK_A)[j])
        plaszcz(b, s, X, [0, .5, 1], lambda x, j: (GRAFIT, LAK_A)[j], False); denko(b, s, -15, LAK_A, .35); b.skrzynie(A(-15.05, 0, 6.9), (.3, 2.6, .5), CIEPLE)
    elif d == 1: plaszcz(b, s, X, [0, .20, dach, .66, .73, .87, 1], lambda x, j: LAK_A if x < -9 else (SZYBA, LAK_A if x < 9 else SZYBA, SZYBA, CIEPLE, SZYBA, LAK_A)[j]); plaszcz(b, s, X, [0, 1], lambda x, j: LAK_A, False); denko(b, s, -15, LAK_A)
    else: plaszcz(b, s, X, [0, 1], lambda x, j: SZYBA if x > 0 else LAK_A); plaszcz(b, s, X, [0, 1], lambda x, j: LAK_A, False); denko(b, s, -15, LAK_A)
    # pływak lewej burty, potem odbicie
    od = len(b.p); p = Kadlub(K_((-27, 2.0), (-18, 2.9), (0, 3.05), (16, 2.35), (27, .9), (31, .08)), K_((-27, 3.1), (0, 3.0), (31, 3.5)), K_((-27, 5.6), (-10, 6.3), (6, 6.2), (20, 5.1), (31, 3.65)), K_((-27, .6), (-14, 0), (10, 0), (22, .8), (31, 3.35)), K_((0, 2.3)), K_((0, 2.6)), K_((-27, .3), (10, .3), (31, 0)), oy=Y)
    X, sz = szwy(wybierz(d, [-27, -23.5, -16, -12, -4, 0, 5, 13, 17, 20, 26, 29.4, 31], [-27, -16, 0, 14, 24, 31], [-27, 6, 31]), [-19, -8, 9.5, 23] if d == 2 else [], .16); a, c = K_((-27, .42), (-6, .40), (14, .62), (31, .70)), K_((-27, .74), (0, .66), (18, .76), (31, .84))
    plaszcz(b, p, X, wybierz(d, [0, a, c, 1], [0, a, c, 1], [0, 1]), wybierz(d, lambda x, j: GRAFIT if sz(x) else (LAK_A, LAK_B, LAK_A)[j], lambda x, j: (LAK_A, LAK_B, LAK_A)[j], lambda x, j: LAK_A))
    plaszcz(b, p, X, wybierz(d, [0, .45, .9, 1], [0, 1], [0, 1]), wybierz(d, lambda x, j: (GRAFIT, LAK_A, MOSIADZ)[j], lambda x, j: GRAFIT, lambda x, j: GRAFIT), False)
    if d == 2:
        denko(b, p, -27, GRAFIT, .5); silnik(b, -30.6, Y, 3.1, 2.15, 5.0, 2); zebra(b, p, -24.6, .62, 5, .32, .24, .26); klapa(b, p, -17.8, -14.4, -.34, .34, .06, False, nf=4, wciecie=.04)
        plytka(b, p, 14.2, 19.4, -.26, .26, .05, SZYBA, nx=2, nf=4, wciecie=.035, brzeg=MOSIADZ); plytka(b, p, -3.0, 5.6, .84, .89, .05, CIEPLE, brzeg=MOSIADZ); plytka(b, p, 26.4, 28.2, .80, .96, .05, BIALE, brzeg=GRAFIT); plytka(b, p, 26.4, 28.2, -.96, -.80, .05, BIALE, brzeg=GRAFIT)
        b.skrzynie(A(-1.0, Y - 3.05, 3.2), (7.0, .10, .22), CYJAN); plat(b, [(Y + .6, 5.6, -19.5, -27.0, .5), (Y + 1.5, 8.6, -24.0, -29.0, .3), (Y + 1.9, 10.4, -26.6, -30.2, .14)], 2, lambda i, n: LAK_B if i else LAK_A, prof=((1, .2), (.5, 1), (.1, .6), (0, 0)), spod=LAK_B, koniec=MOSIADZ)
    elif d == 1: gondola(b, -30.6, -26, Y, 3.1, 2.15, 1); plat(b, [(Y + .6, 5.6, -19.5, -27, .5), (Y + 1.9, 10.4, -26.6, -30.2, .14)], 1, lambda i, n: LAK_B, spod=LAK_B)
    else: denko(b, p, -27, GRAFIT); b.toczenie((-30.6, Y, 3.1), [(2.2, 0), (2.0, 3.9)], LAK_A, 4, os='x'); b.toczenie((-30.6, Y, 3.1), [(0, .05), (2.2, 0)], CZERN, 4, os='x')
    for x0, c0, c1, m in ((9.5, 5.4, 4.2, LAK_A), (-9.5, 7.6, 5.6, LAK_B)):       # łuki nośne
        S = [(3.2, 8.0, x0 + c0 / 2, x0 - c0 / 2, 1.5), (6.4, 9.3, x0 + c0 / 2 - .3, x0 - c0 / 2 - .3, 1.15), (9.6, 8.7, x0 + c1 / 2 - .8, x0 - c1 / 2 - .8, 1.05), (Y, 5.4, x0 + c1 / 2 - 1.2, x0 - c1 / 2 - 1.2, 1.3)]
        plat(b, S if d else [(3.6, 9.0, *S[1][2:]), S[3]], d, lambda i, n: m, wybierz(d, 7, 4, 0), spod=m, prof=None if d else ((1, 0), (0, 0)))
    lustro_y(b, od)
    if d == 2: lampy(b, (-26, Y + 2.3, 3.1), [(-15.1, 0, 8.1)], .2); antena(b, -10.4, 0, 9.9, 2.6, .08); b.toczenie((-9.0, 0, 10.4), [(.9, 0), (.9, .2), (.55, .62), (0, .78)], [MOSIADZ, PORCELANA, PORCELANA], 10)
    return b


def zebro(pl, t, c0, c1, h, gr):
    """Niska listwa wzdłuż cięciwy na wierzchu płata, w ułamku rozpiętości t."""
    u = t * (len(pl.S) - 1); i = int(u); q = u - i; C = np.linspace(c0, c1, 5); g = lambda c: float(np.interp(c, [x for x, _ in PROFIL[2][::-1]], [y for _, y in PROFIL[2][::-1]]))
    w = np.array([pl.punkt(i, c, g(c)) * (1 - q) + pl.punkt(i + 1, c, g(c)) * q for c in C]); z = A(0, 0, 1); y = A(0, gr / 2, 0); a, n = w - z * h * .3, w + z * h * np.array([.1, 1, 1, 1, .1])[:, None]
    S = lambda p, r: np.stack([p[1:], p[:-1], r[:-1], r[1:]], 1); return np.concatenate([S(a + y, n + y)[:, ::-1], S(a - y, n - y), np.stack([n[1:] - y, n[:-1] - y, n[:-1] + y, n[1:] + y], 1)])


# ── 96 m: SIERP ── jacht dalekodystansowy: długi wąski kadłub i jeden wielki płat w kształcie półksiężyca (chłodnica napędu), końce wybiegają za rufę
def statek_96(d=2):
    b = Bufor(); k = Kadlub(K_((-38, 3.0), (-26, 4.6), (-6, 5.0), (12, 4.3), (28, 2.8), (40, 1.35), (48, .08)), K_((-38, 4.4), (0, 4.0), (48, 4.1)), K_((-38, 7.4), (-24, 9.0), (-8, 10.0), (4, 10.3), (12, 9.6), (24, 7.2), (38, 5.2), (48, 4.2)),
        K_((-38, 1.6), (-22, .2), (0, 0), (20, .5), (36, 2.0), (48, 4.0)), K_((-38, 2.6), (0, 2.1), (20, 2.2), (48, 2)), K_((0, 2.5)), K_((-38, .3), (4, .35), (30, .1), (48, 0)))
    ok = K_((-38, 0), (-20.5, 0), (-18, .14), (-8, .20), (4, .30), (12, .46), (18, .44), (23.6, .14), (24.6, 0), (48, 0)); a0 = K_((-38, .62), (-10, .56), (14, .66), (30, .74), (48, .80)); a1 = K_((-38, .66), (-10, .84), (14, .83), (48, .86)); szkl = lambda x: -20.5 < x < 24.6
    X, sz = szwy(wybierz(d, [-38, -34, -26, -22, -20.5, -19, -16, -10, -6, 1, 9, 11, 15.5, 18.5, 21, 23.2, 24.6, 28, 36, 41, 46, 48], [-38, -28, -20.5, -18, -8, 2, 10, 16, 21, 24.6, 34, 43, 48], [-38, -18, 6, 24, 48]), [-29.5, -13.2, -2.2, 6.2, 12.9, 32.4] if d == 2 else [], .20)
    def mat(x, j):
        if szkl(x) and j < 2: return MOSIADZ if j or sz(x) else SZYBA
        if sz(x) and not szkl(x): return GRAFIT
        return (LAK_A, LAK_A, LAK_A, LAK_B, CIEPLE if -16 < x < 9 else LAK_A, LAK_A)[j]
    if d == 2: plaszcz(b, k, X, [0, ok, przy(ok, .035), a0, a1, plus(a1, .035), 1], mat); plaszcz(b, k, X, [0, .45, .92, 1], lambda x, j: (GRAFIT, LAK_A, MOSIADZ)[j], False); denko(b, k, -38, GRAFIT, .6)
    elif d == 1: plaszcz(b, k, X, [0, przy(ok, -.0), przy(ok, .05), a0, a1, 1], lambda x, j: (SZYBA, MOSIADZ)[j] if j < 2 and szkl(x) else LAK_B if j == 3 else LAK_A); plaszcz(b, k, X, [0, .5, 1], lambda x, j: (GRAFIT, LAK_A)[j], False); denko(b, k, -38, GRAFIT)
    else: plaszcz(b, k, X, [0, K_((-38, .3), (4, .4), (48, .3)), 1], lambda x, j: SZYBA if j == 0 and -18 < x < 24 else LAK_A); plaszcz(b, k, X, [0, 1], lambda x, j: LAK_A, False); [(b.toczenie((x, y, h), [(r, 0), (0, q)], LAK_A, 4, os='x'), b.toczenie((x, y, h), [(0, .05), (r, 0)], CZERN, 4, os='x')) for x, y, h, r, q in ((-41.5, 8.3, 5.7, 2.5, 30), (-41.5, -8.3, 5.7, 2.5, 30), (-43.2, 0, 4.5, 2.8, 12))]
    od = len(b.p); S = [(3.0, 4.6, 14, -25, 2.6), (6.5, 4.75, 5.0, -24.6, 2.1), (11, 4.7, -5.0, -26.0, 1.55), (16, 4.2, -15.5, -30.5, 1.1), (20.5, 3.3, -26.5, -36.8, .75), (23.6, 2.3, -37.5, -43.6, .42), (24.6, 1.6, -47.6, -48.2, .16)]
    pl = plat(b, wybierz(d, S, S[::2], [S[0], S[3], S[6]]), d, lambda i, n: LAK_B if (i in (3, 4) if n > 8 else i == n // 3) or i >= n - 2 and d else LAK_A, wybierz(d, 12, 6, 0), splyw=MOSIADZ, prof=((1, .10), (.90, .30), (.62, .86), (.30, 1.0), (.08, .55), (0, 0)) if d == 2 else None)
    if d: gondola(b, -41.5, -13, 8.3, 5.7, 2.05, d, splaszcz=1.1, dl_dyszy=6.5)
    if d == 2:
        for i in range(6): b.kw(zebro(pl, i * .055 + .32, .22, .78, .34, .30), STAL)          # żebra chłodnicy na wierzchu płata
        plytka(b, k, 7.6, 10.0, .90, .985, .06, CYJAN, brzeg=MOSIADZ)
    lustro_y(b, od); silnik(b, -43.2, 0, 4.5, 2.5, 8.5, d)
    if d == 2:
        klapa(b, k, -26.8, -22.6, .18, .48, .10, wciecie=.05); naburtach(b, k, 26.2, 28.2, .36, .60, .07, GRAFIT, wciecie=.08); naburtach(b, k, 39.5, 43, .88, .985, .07, BIALE, brzeg=GRAFIT); zebra(b, k, -28.6, .8, 5, .4, .11, .22)
        lampy(b, (-41.2, 23.25, 2.15), [(-38.2, 0, 6.6)], .22); antena(b, -21.6, 0, 9.35, 3.4, .10); b.toczenie((-33.4, 0, 7.95), [(1.15, 0), (1.15, .3), (.75, .8), (0, 1.0)], [MOSIADZ, PORCELANA, PORCELANA], 12)
    return b


# ── 150 m: TARCZA ── statek wycieczkowy: okrągły, szeroki przód z galerią widokową wzdłuż całej krawędzi, pośrodku rotunda ogrodu pod szkłem, ku rufie zwężenie
def statek_150(d=2):
    b = Bufor(); k = Kadlub(K_((-68, 14.5), (-52, 20), (-32, 29), (-10, 41), (10, 49.5), (27, 51.5), (43, 47.5), (55, 39.5), (64, 29.5), (70, 19), (73.6, 9.5), (75, 1.2)), K_((-68, 7.4), (0, 7.0), (75, 8.6)),
        K_((-68, 12.6), (-46, 16.8), (-12, 20.6), (16, 21.8), (38, 19.8), (56, 15.8), (68, 12.0), (75, 9.0)), K_((-68, 3.2), (-44, .8), (-10, 0), (30, .2), (56, 2.6), (69, 5.6), (75, 8.2)), K_((-68, 2.0), (-30, 1.55), (20, 1.5), (56, 1.7), (75, 2.0)), K_((-68, 2.2), (0, 1.9), (75, 1.9)), K_((-68, .3), (0, .36), (40, .3), (75, 0)))
    XR, R = 17.0, 21.0; p0, p1 = K_((-68, .40), (-30, .42), (20, .47), (60, .44), (75, .42)), K_((-68, .56), (-30, .56), (20, .585), (60, .57), (75, .56)); g0 = K_((-68, .80), (-30, .865), (20, .885), (60, .84), (75, .74)); ok = K_((-68, 0), (-52, 0), (-49, .055), (-30, .065), (2, .055), (75, .055))
    X, sz = szwy(wybierz(d, [-68, -63, -56, -52, -49.6, -39, -27.5, -15, -4, 6, 14, 28, 34, 46, 52, 60, 64, 68, 71, 73.2, 74.5, 75], [-68, -52, -49, -30, -12, 2, 14, 26, 37, 47, 56, 63, 68, 72, 74.3, 75], [-68, -28, 14, 46, 65, 75]), [-44, -33, -22, -9.5, 21, 40, 56] if d == 2 else [], .5)
    pas = lambda x: -52 < x < 0; gal = lambda x: x > -38
    def mat(x, j):
        if pas(x) and j < 2: return MOSIADZ if j or sz(x) else SZYBA
        if gal(x) and 6 <= j < 9: return MOSIADZ if sz(x) else CIEPLE if j == 7 else SZYBA
        if sz(x) and j in (2, 4, 5): return GRAFIT
        return (LAK_A, LAK_A, LAK_A, LAK_B, LAK_A, LAK_A, LAK_A, LAK_A, LAK_A, MOSIADZ)[j]
    if d == 2: plaszcz(b, k, X, [0, ok, plus(ok, .014), p0, p1, .72, g0, plus(g0, .034), plus(g0, .046), plus(g0, .080), 1], mat); plaszcz(b, k, X, [0, .42, .97, 1], lambda x, j: (GRAFIT, LAK_A, MOSIADZ)[j], False); denko(b, k, -68, GRAFIT, 1.4)
    elif d == 1: plaszcz(b, k, X, [0, ok, p0, p1, g0, plus(g0, .036), plus(g0, .05), plus(g0, .09), 1], lambda x, j: SZYBA if j == 0 and pas(x) or j in (4, 6) and gal(x) else CIEPLE if j == 5 and gal(x) else LAK_B if j == 2 else LAK_A); plaszcz(b, k, X, [0, .5, 1], lambda x, j: (GRAFIT, LAK_A)[j], False); denko(b, k, -68, GRAFIT)
    else: plaszcz(b, k, X, [0, p0, p1, 1], lambda x, j: LAK_B if j == 1 else LAK_A); plaszcz(b, k, X, [0, 1], lambda x, j: LAK_A, False); b.skrzynie(A(-71, 0, 4.4), (8, 28, 6.6), GRAFIT, 'x+')
    # rotunda: mosiężny wieniec, pas światła, szklana czasza z żebrami
    n = wybierz(d, 24, 12, 6); z0 = 17.4
    b.toczenie((XR, 0, z0), wybierz(d, [(R * 1.05, 0), (R * 1.05, 3.4), (R, 4.2), (R * .985, 4.9), (R * .90, 7.0), (R * .72, 9.3), (R * .46, 11.1), (R * .17, 12.0), (R * .15, 12.7), (0, 12.9)], [(R * 1.05, 0), (R * 1.05, 3.4), (R, 4.4), (R * .80, 8.6), (R * .17, 12.0), (0, 12.9)], [(R * 1.05, 0), (0, 12.9)]), wybierz(d, [LAK_B, MOSIADZ, CIEPLE, SZYBA, SZYBA, SZYBA, SZYBA, MOSIADZ, MOSIADZ], [LAK_B, MOSIADZ, SZYBA, SZYBA, MOSIADZ], [SZYBA]), n, os='z')
    if d == 2:
        for i in range(12): a = (i + .5) * PI / 6; q = np.array([(XR + r * R * np.cos(a), r * R * np.sin(a), z0 + z) for r, z in ((.99, 4.9), (.907, 7.05), (.727, 9.36), (.466, 11.17), (.17, 12.1))]); b.prety(q[:-1], q[1:], .34, .30, MOSIADZ)
    od = len(b.p)
    if d: silnik(b, -75, 10.4, 7.6, 3.5, 11, d, 12, 1.1)
    if d == 2:
        for i in range(5): plytka(b, k, -60 + 3.2 * i, -58.1 + 3.2 * i, .60, .78, .35, STAL, wciecie=.05, brzeg=GRAFIT)       # chłodnice na zwężeniu
        klapa(b, k, -64.5, -61.8, .12, .36, .18, False, wciecie=.05); plytka(b, k, 6, 18, .845, .862, .2, CYJAN); klapa(b, k, 47, 53, .11, .29, .06, False, wciecie=.04, nx=3, nf=2); b.skrzynie(A(72.6, 6.2, 9.3), (.9, 2.6, .5), BIALE)
    lustro_y(b, od); silnik(b, -75.2, 0, 8.0, 4.6, 12, d, 14)
    if d == 2: zebra(b, k, -61.8, 1.5, 5, .7, .08, .4); lampy(b, (20, 51.0, 6.6), [(-68.8, 0, 12.4)], .4); antena(b, -55, 0, 14.6, 7, .2)
    return b


# ── 220 m: ARKADA ── statek wyprawowy: długi kadłub z piętrami galerii i szklaną kolebką, a nad rufą wielki łuk z silnikami w stopach
def statek_220(d=2):
    b = Bufor(); k = Kadlub(K_((-96, 8.5), (-78, 13.5), (-40, 16.2), (10, 15.8), (50, 12.6), (80, 8.2), (100, 4.2), (107.5, 1.9), (110, .2)), K_((-96, 11), (0, 9.8), (110, 10.6)), K_((-96, 18.0), (-70, 21.0), (-20, 21.6), (30, 20.6), (64, 18.0), (92, 14.6), (105, 12.4), (110, 10.9)),
        K_((-96, 4.4), (-70, .8), (-20, 0), (40, .3), (80, 3.6), (100, 7.0), (110, 10.3)), K_((-96, 2.8), (-20, 3.0), (50, 2.7), (110, 2.2)), K_((0, 2.6)), K_((-96, .3), (0, .4), (70, .15), (110, 0)))
    s0, s1 = K_((-96, .50), (-40, .48), (40, .54), (90, .56), (110, .60)), K_((-96, .53), (-40, .62), (40, .68), (90, .68), (110, .70)); gal = lambda x: -70 < x < 63
    X, sz = szwy(wybierz(d, [-96, -84, -70, -42, -17, 8, 33, 63, 74, 86, 96, 103, 107.5, 109.4, 110], [-96, -70, -38, -4, 30, 63, 82, 97, 107, 110], [-96, -30, 50, 90, 110]), [-55, -30, -5, 20, 46] if d == 2 else [], .7)
    def mat(x, j):
        if gal(x) and 2 <= j < 5: return MOSIADZ if sz(x) else CIEPLE if j == 3 else SZYBA
        if 86 < x < 107.5 and 2 <= j < 5: return SZYBA                              # sterownia na dziobie
        return GRAFIT if sz(x) and j == 0 else LAK_B if j == 1 else LAK_A
    if d == 2: plaszcz(b, k, X, [0, s0, s1, plus(s1, .045), plus(s1, .062), plus(s1, .115), 1], mat); plaszcz(b, k, X, [0, .45, .93, 1], lambda x, j: (GRAFIT, LAK_A, MOSIADZ)[j], False); denko(b, k, -96, GRAFIT, 1.6)
    elif d == 1: plaszcz(b, k, X, [0, .28, s0, s1, plus(s1, .10), 1], lambda x, j: LAK_B if j == 2 else SZYBA if j == 3 and (gal(x) or 82 < x < 107) else LAK_A); plaszcz(b, k, X, [0, .5, 1], lambda x, j: (GRAFIT, LAK_A)[j], False); denko(b, k, -96, GRAFIT)
    else: plaszcz(b, k, X, [0, 1], lambda x, j: LAK_A); plaszcz(b, k, X, [0, 1], lambda x, j: LAK_A, False); denko(b, k, -96, GRAFIT)
    # nadbudowa: szklana kolebka z mosiężnymi żebrami, z przodu mostek
    q = Kadlub(K_((-64, 5.0), (-50, 9.0), (-10, 10.4), (24, 9.2), (46, 5.6), (58, .6)), K_((-64, 18.2), (-20, 19.0), (30, 18.0), (58, 15.8)) if d else K_((0, 12.5)), K_((-64, 24.0), (-46, 29.8), (-14, 32.0), (18, 29.6), (42, 23.4), (58, 17.6)), K_((-64, 17), (0, 17), (58, 15)), K_((-64, 2.4), (0, 2.5), (58, 2.1)))
    X, sz = szwy(wybierz(d, [-64, -57, -50, -41.5, -32.5, -23.5, -14.5, -5.5, 3.5, 12.5, 21, 25, 32, 40, 48, 54, 58], [-64, -50, -32, -14, 4, 21, 30, 42, 52, 58], [-64, -40, 20, 58]), [-46, -37, -28, -19, -10, -1, 8, 17] if d == 2 else [], .6)
    if d == 2: plaszcz(b, q, X, [0, .42, .455, .60, .70, .725, .86, 1], lambda x, j: (MOSIADZ if sz(x) and j in (0, 3, 4, 5) else (SZYBA, MOSIADZ, LAK_A, SZYBA, CIEPLE, SZYBA, LAK_A)[j]) if -50 < x < 21 else SZYBA if 25 < x < 48 and 3 <= j < 6 else LAK_A); denko(b, q, -64, LAK_A, .8)
    elif d == 1: plaszcz(b, q, X, [0, .24, .44, .60, .86, 1], lambda x, j: SZYBA if j < 2 and -50 < x < 21 or j == 3 and -50 < x < 48 else LAK_A); denko(b, q, -64, LAK_A)
    else: plaszcz(b, q, X, [0, 1], lambda x, j: SZYBA if -45 < x < 25 else LAK_A)
    # łuk nad rufą: od stopy do stopy, pochylony do tyłu; w spodniej stronie biegnie linia światła
    n = wybierz(d, 14, 10, 4); t = L_(0, PI, n + 1); e = np.sin(t) ** .8; S = np.column_stack([-45 * np.sign(np.cos(t)) * np.abs(np.cos(t)) ** .86, 12 + 50 * e, -38 - 20 * e, -74 - 8 * e, 5.0 - 1.8 * e])
    if d == 2:
        pr = ((1, .12), (.94, .28), (.60, .92), (.565, .94), (.25, 1), (.06, .5), (0, 0)); h = len(pr) - 1; Plat(S).rysuj(b, lambda i, j: MOSIADZ if j in (h - 1, h) else CIEPLE if j == 2 and 1 <= i < n - 1 else LAK_A if j < h else GRAFIT if j == 2 * h - 3 and 0 < i < n - 1 else LAK_B if j == 2 * h - 1 or i in (3, n - 4) else LAK_A, pr)
    else: plat(b, S, d, lambda i, n: LAK_B if d and i in (2, n - 3) else LAK_A, spod=LAK_A, prof=None if d else ((1, 0), (0, 0)))
    od = len(b.p); gondola(b, -110, -20, 45, 12, 8.2, d, dl_dyszy=20); S = [(10, 10.5, -30, -80, 4.4), (22, 11.6, -36, -77, 3.4), (34, 12.0, -39, -75, 3.0), (42, 12, -40, -74, 3.2)]
    plat(b, wybierz(d, S, [S[0], S[1], S[3]], [S[0], S[3]]), d, lambda i, n: LAK_B if i == 1 or n == 1 else LAK_A, prof=None if d else ((1, 0), (0, 0)))
    if d == 2: b.skrzynie(A(-42, 53.1, 11.6), (14, .3, .8), CYJAN); plytka(b, k, 72, 79, .90, .97, .25, CIEPLE, brzeg=MOSIADZ); plytka(b, k, -12, 2, .90, .97, .2, CYJAN, brzeg=MOSIADZ); klapa(b, k, -92.5, -89, .30, .60, .25, False, wciecie=.06); plytka(b, k, 66, 71, .16, .44, .3, GRAFIT, wciecie=.08); plytka(b, k, 100, 105, .88, .98, .2, BIALE, brzeg=GRAFIT)
    lustro_y(b, od)
    if d: silnik(b, -106, 0, 11, 6.2, 18, d, 12)
    if d == 2: zebra(b, k, -80.6, 1.9, 6, 1.0, .16, .6); lampy(b, (-72, 53.2, 14), [(-96.6, 0, 17.2)], .5); antena(b, 23, 0, 28.4, 9, .28); b.toczenie((-86.5, 0, 19.2), [(2.6, 0), (2.6, .7), (1.7, 1.9), (0, 2.4)], [MOSIADZ, PORCELANA, PORCELANA], 12); b.skrzynie(A(-68, 0, 63.7), (1.6, 1.6, 1.2), CZERWONE)
    return b


_ROBI = {'statek-38': statek_38, 'statek-62': statek_62, 'statek-96': statek_96, 'statek-150': statek_150, 'statek-220': statek_220}
BUDZET = {2: 4000, 1: 900, 0: 120}
_miejsce = {}


def buduj(n, d=2):
    """Kadłub na swoim miejscu: spód na z = 0, środek długości w x = 0. Wszystkie poziomy biorą przesunięcie z pełnego, inaczej statek skakałby przy zmianie."""
    if n not in _miejsce:
        _dysze.clear(); _swiatla.clear(); b = _ROBI[n](2); na_ziemi(b, float(n.split('-')[1])); p = _miejsce[n] = b.przesuniecie
        v = lambda q: [round(float(x) - float(p[i]), 2) if i < 3 else x if isinstance(x, str) else round(float(x), 2) for i, x in enumerate(q)]; ZNAKI[n] = dict(dysze=[v(q) for q in _dysze], swiatla=[v(q) for q in _swiatla])
    b = _ROBI[n](d); b.p = [q - _miejsce[n] for q in b.p]; return b


def ile(b):
    """Trójkąty, które trafią do gry: czubki brył obrotowych mają ściany bez pola, a te wypadają przy zapisie."""
    P = b.tablice()[0]; pole = lambda i, j, k: np.linalg.norm(np.cross(P[:, j] - P[:, i], P[:, k] - P[:, i]), axis=1) > 1e-6; return int(pole(0, 1, 2).sum() + pole(0, 2, 3).sum())


WSZYSTKIE = {n: (lambda d=2, n=n: buduj(n, d)) for n in _ROBI}
if __name__ == '__main__':
    for n in _ROBI:
        for d in (2, 1, 0): q = buduj(n, d); P = np.concatenate(q.p).reshape(-1, 3); print(n, d, ile(q), 'ZA DUŻO' if ile(q) > BUDZET[d] else '', 'od', P.min(0).round(1), 'do', P.max(0).round(1))
