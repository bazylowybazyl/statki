# POJAZDY MIASTA — części wspólne: koła, gondole z wirnikami, fotele, kokpit, światła, kamery boczne, znaki.
# Każda część ma trzy postacie według `sk.lod`: 0 z bliska, 1 ze średniej odległości, 2 bryła daleka.
import numpy as np
from siatka import A, M, S, norm, obrot, PI, tnij

LUSTRO = np.diag([1.0, -1.0, 1.0])


def kolo(sk, nazwa, c, R, szer, przod=False, styl='platki', osie=1, felga='stal'):
    """Koło po stronie, na którą wskazuje znak c.y. Oś obrotu przez środek; przednie dodatkowo skręcają."""
    c = A(*c); bok = 1 if c[1] >= 0 else -1; w = szer / 2; l = sk.lod
    sk.czesc(nazwa, 'koloPrzod' if przod else 'koloTyl', c, r=round(R, 3))
    with sk.wstaw(c, None if bok > 0 else LUSTRO):
        n = [44, 14, 8][l]; rf = R * .74                                                       # felga
        if l == 2:
            sk.obrotowa([(R, -w), (R, w), (0, w)], n, ['guma', 'grafit'], 'y'); sk.obrotowa([(R * .62, w + .004), (0, w + .004)], 6, felga, 'y'); sk.czesc(); return
        if l == 1:
            sk.obrotowa([(R * .8, -w), (R, -w + .02), (R, w - .02), (R * .95, w), (rf, w - .01)], n, 'guma', 'y')
            sk.obrotowa([(rf, w - .01), (rf * .93, w - .015)], n, 'zloto', 'y'); sk.obrotowa([(rf * .93, w - .02), (0, w - .035)], n, 'grafit', 'y')
            if styl == 'ciezkie': sk.obrotowa([(rf * .92, w - .018), (rf * .36, w + .014), (rf * .27, w + .024), (0, w + .024)], n, ['grafit', 'zloto', 'polysk'], 'y')
            else:
                for i in range(5): _platek(sk, i * 72, 50, rf * .26, rf * .90, w - .012, 2, felga, 0)
            sk.czesc(); return
        # opona z rowkami bieżnika
        b = w - .022
        sk.obrotowa([(R * .72, -w + .02), (R * .80, -w + .002), (R * .93, -w), (R * .985, -w + .012), (R, -b), (R, -b * .42), (R - .010, -b * .40), (R - .010, -b * .30), (R, -b * .28), (R, b * .28), (R - .010, b * .30), (R - .010, b * .40), (R, b * .42), (R, b), (R * .985, w - .012), (R * .93, w), (R * .80, w - .002), (rf, w - .012)], n, 'guma', 'y', kat=50)
        sk.obrotowa([(rf, w - .012), (rf * .985, w - .004), (rf * .935, w - .006), (rf * .925, w - .03)], n, ['stal', 'zloto', 'stal'], 'y')                         # rant ze złotą linią
        if styl == 'ciezkie':
            # koło użytkowe: wypukła osłona aerodynamiczna, szczeliny chłodzące, złoty pierścień wokół piasty
            sk.obrotowa([(rf * .925, w - .03), (rf * .90, w - .016), (rf * .62, w + .006), (rf * .345, w + .016), (rf * .325, w + .028), (rf * .285, w + .028), (rf * .265, w + .018), (rf * .13, w + .024), (0, w + .026)], 40, ['stal', 'grafit', 'grafit', 'zloto', 'zloto', 'zloto', 'polysk', 'polysk'], 'y', kat=40); sk.obrotowa([(R * .72, -w + .02), (0, -w + .03)], 16, 'czern', 'y', odwroc=True)
            for i in range(9): _platek(sk, i * 40, 9, rf * .46, rf * .80, w + .011, 2, 'czern', 0, skret=16)
            sk.czesc(); return
        sk.obrotowa([(rf * .925, w - .03), (rf * .90, w - .10), (rf * .30, w - .115), (0, w - .115)], n, ['grafit', 'czern', 'czern'], 'y')
        sk.obrotowa([(R * .72, -w + .02), (0, -w + .03)], 16, 'czern', 'y', odwroc=True)
        sk.obrotowa([(rf * .66, w - .108), (rf * .66, w - .085), (rf * .36, w - .082)], 28, 'stal', 'y')                                                          # tarcza hamulca
        ile, kat = (5, 56) if styl == 'platki' else (7, 30) if styl == 'ostrza' else (3, 104)
        for i in range(ile): _platek(sk, i * 360 / ile, kat, rf * .22, rf * .918, w - .008, 6, felga, .03, skret=0 if styl == 'pelne' else 14)
        sk.obrotowa([(rf * .245, w - .03), (rf * .235, w - .006), (rf * .15, w + .002), (0, w + .004)], 20, ['grafit', 'grafit', 'zloto'], 'y')
        if styl == 'pelne':
            for i in range(3): _platek(sk, i * 120 + 52, 9, rf * .40, rf * .80, w - .0065, 3, 'zloto', 0)
    sk.czesc()


def _platek(sk, kat, luk, r0, r1, y, n, mat, gr, skret=8):
    """Płat felgi: wycinek pierścienia lekko skręcony w stronę jazdy, z boczną ścianką grubości `gr`."""
    ro = np.linspace(r0, r1, 4 if gr else 2); th = np.linspace(-.5, .5, n + 1)
    def pt(i, j, dy=0.0):
        r = ro[i]; f = (i / (len(ro) - 1)); a = np.radians(kat + th[j] * luk * (.78 + .22 * f) + skret * (f - .5)); return A(np.sin(a) * r, y - .014 * (1 - f) ** 2 - dy, np.cos(a) * r)
    P = np.array([[pt(i, j) for j in range(n + 1)] for i in range(len(ro))])
    q = np.stack([P[:-1, :-1], P[1:, :-1], P[1:, 1:], P[:-1, 1:]], 2).reshape(-1, 4, 3)
    if np.cross(q[0][2] - q[0][0], q[0][3] - q[0][1])[1] < 0: q = q[:, ::-1]
    sk.kw(q, mat, A(0, 1, 0))
    if not gr: return
    ob = [P[i, 0] for i in range(len(ro))] + [P[-1, j] for j in range(1, n + 1)] + [P[i, -1] for i in range(len(ro) - 2, -1, -1)] + [P[0, j] for j in range(n - 1, 0, -1)]; ob = np.array(ob); d = ob - A(0, gr, 0); o2, d2 = np.roll(ob, -1, 0), np.roll(d, -1, 0)
    q = np.stack([ob, d, d2, o2], 1); sr = ob.mean(0)
    if (np.cross(q[0][2] - q[0][0], q[0][3] - q[0][1]) @ (q[0].mean(0) - sr)) < 0: q = q[:, ::-1]
    sk.kw(q, 'grafit')


def gondola(sk, nazwa, c, R, h, lopaty=9, kier=1, pancerz='lakier', warga='ceramika', pierscien='zloto', wychyl=1.0, cien=1.09):
    """Wirnik w kanale: cienka ściana o profilu skrzydła z ostrą krawędzią spływu, dziewięć łopat, silnik na trzech cienkich wspornikach
    POD wirnikiem i wąski świecący wieniec przy wylocie. `wychyl`: jaka część kąta pochylenia z danych egzemplarza przechodzi na tę gondolę."""
    c = A(*c); l = sk.lod; n = [44, 14, 8][l]
    sk.czesc(nazwa, 'gondola', c, wychyl=wychyl, r=round(R, 3), cien=cien)
    with sk.wstaw(c):
        if l == 2:
            sk.obrotowa([(R * 1.0, -h * .58), (R * 1.10, -h * .05), (R * 1.08, h * .46)], n, pancerz); sk.obrotowa([(R * 1.08, h * .46), (R * .90, h * .40)], n, warga)
            sk.obrotowa([(R * .90, h * .40), (0, h * .1)], n, 'grafit', sw='naped', ton=.20); sk.obrotowa([(R, -h * .58), (0, -h * .42)], n, 'grafit', sw='naped', ton=.45, odwroc=True); sk.czesc(); return
        pr = [(R * .998, -h * .60), (R * 1.006, -h * .615), (R * 1.045, -h * .36), (R * 1.078, -h * .05), (R * 1.092, h * .16), (R * 1.088, h * .34), (R * 1.068, h * .46), (R * 1.034, h * .50), (R * 1.004, h * .455), (R * .985, h * .32), (R * .985, -h * .30), (R * .998, -h * .60)]
        mt = ['stal', 'grafit', pancerz, pancerz, pancerz, pierscien or pancerz, warga, warga, 'grafit', 'grafit', 'czern']; sw = [0] * 10 + ['naped']; tn = [0] * 10 + [1.0]
        if l == 1: pr = [pr[i] for i in (1, 3, 5, 7, 9, 10, 0, 1)]; mt = [pancerz, pancerz, warga, 'grafit', 'grafit', 'czern', 'stal']; sw = [0, 0, 0, 0, 0, 'naped', 0]; tn = [0, 0, 0, 0, 0, 1.0, 0]
        sk.obrotowa(pr, n, mt, sw=sw, ton=tn, kat=48)
        if l == 0: sk.obrotowa([(R * 1.0605, -h * .215), (R * 1.0632, -h * .185)], n, 'czern', kat=10)                  # podział ściany kanału
        # silnik i trzy cienkie wsporniki pod wirnikiem
        rp = R * .20; k = [20, 8][l]
        sk.obrotowa([(0, -h * .52), (rp * .55, -h * .46), (rp, -h * .24), (rp, h * .02)], k, 'grafit', kat=50)
        for i in range(3):
            with sk.wstaw(R=obrot((0, 0, 1), i * 120 + 30)):
                z0, z1 = -h * .46, -h * .20; q = lambda y, g: [(rp * .9, y * g, z0), (R * .99, y * g, z0), (R * .99, y * g * 1.6, z1), (rp * .9, y * g * 1.6, z1)]
                sk.kw([q(1, .0055)[::-1], q(-1, .0055), [(rp * .9, -.009, z1), (R * .99, -.009, z1), (R * .99, .009, z1), (rp * .9, .009, z1)]], 'grafit')
        # wieniec jonowy: wąski pierścień przy ścianie kanału, widoczny z góry za łopatami i od spodu
        z = -h * .36; m = [44, 14][l]; ro = [rp * .62, R * .80, R * .93, R * .985]; tn = [0.0, .015, .14, 1.0]
        for i in range(3): sk.obrotowa([(ro[i + 1], z), (ro[i], z)], m, 'czern', sw='naped', ton=[(tn[i + 1], tn[i])]); sk.obrotowa([(ro[i + 1], z - .004), (ro[i], z - .004)], m, 'czern', sw='naped', ton=[(tn[i + 1], tn[i])], odwroc=True)
    sk.czesc(nazwa + 'W', 'wirnik', c, wychyl=wychyl, kier=kier, r=round(R, 3))
    with sk.wstaw(c):
        sk.obrotowa([(rp, h * .02), (rp * 1.03, h * .10), (rp * .88, h * .23), (rp * .48, h * .34), (0, h * .38)], k, ['grafit', 'zloto', 'grafit', 'grafit'], kat=60)
        st = 4 if l == 0 else 2; ro = np.linspace(rp * .92, R * .968, st + 1); ile = lopaty if l == 0 else 5
        for i in range(ile):
            with sk.wstaw(R=obrot((0, 0, 1), i * 360 / ile)):
                prz = []
                for r in ro:
                    f = (r - ro[0]) / (ro[-1] - ro[0]); cw = R * (.16 + .13 * np.sin(PI * min(f * .85 + .12, 1))); a = np.radians(54 - 34 * f) * kier; g = .016 * (1 - .65 * f); sl = -.13 * R * f * f * kier
                    e = lambda u, v: A(r, sl + u * np.cos(a) - v * np.sin(a), h * .10 + u * np.sin(a) + v * np.cos(a))
                    prz.append([e(-cw / 2, 0), e(0, -g), e(cw / 2, 0), e(0, g)])
                sk.loft(prz, 'lopata', kat=70)
        # rozpędzony wirnik: krążek ze smugami zastępuje łopaty, gdy rośnie ciąg (krycie liczy materiał)
        for od in (False, True): sk.obrotowa([(R * .972, h * .115), (rp * 1.0, h * .115)], [36, 12][l], 'smuga', odwroc=od)
    sk.czesc()


def plat(sk, c, R, obrys, gr, mat, koniec=None, mat_konca='pas', gladz=3):
    """Płat z otworem na kanał wirnika: wierzch i spód od pierścienia o promieniu R do zaokrąglonego obrysu (x, y) lewej strony, obie strony.
    `gladz`: ile razy ściąć naroża obrysu, `koniec`: od którego y końcówka ma drugi materiał. Zwraca punkty obrysu (x, y)."""
    l = sk.lod; c = A(*c); O = np.array(obrys, float)
    if (np.roll(O[:, 0], -1) * O[:, 1] - O[:, 0] * np.roll(O[:, 1], -1)).sum() > 0: O = O[::-1]          # przeciwnie do zegara
    for _ in range(min(gladz, [3, 2, 1][l])): q = np.roll(O, -1, 0); O = np.stack([O * .78 + q * .22, O * .22 + q * .78], 1).reshape(-1, 2)
    q = np.roll(O, -1, 0); O = np.concatenate([a + (b - a) * np.linspace(0, 1, 16, endpoint=False)[:, None] for a, b in zip(O, q)])      # gęsto, bo prosta krawędź nie jest liniowa w kącie
    kt = np.unwrap(np.arctan2(O[:, 1] - c[1], O[:, 0] - c[0])); r = np.hypot(O[:, 0] - c[0], O[:, 1] - c[1]); i = np.argsort(kt % (2 * PI)); kt, r = (kt % (2 * PI))[i], r[i]
    n = [64, 22, 12][l]; th = np.linspace(0, 2 * PI, n, endpoint=False); rz = 1 / np.interp(th, np.r_[kt[-1] - 2 * PI, kt, kt[0] + 2 * PI], np.r_[1 / r[-1], 1 / r, 1 / r[0]]); rz = np.maximum(rz, R * 1.03)
    f = [np.array([0, .3, .6, .84, .96, 1.0]), np.array([0, .6, 1.0]), np.array([0, 1.0])][l]; g = lambda q: gr / 2 * np.sqrt(np.maximum(1 - q ** 2.4, 0)) * .92 + .006
    ring = lambda q, zn: np.stack([c[0] + np.cos(th) * (R + (rz - R) * q), c[1] + np.sin(th) * (R + (rz - R) * q), np.full(n, c[2] + zn * g(q))], 1)
    prz = [ring(q, 1) for q in f] + [ring(q, -1) for q in f[::-1]]; od = sk.znak(); sk.loft(prz, mat, 40, (False, False))
    P, N = sk.P[-1], sk.N[-1]; w = np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0]); gora = P[:, :, 2].mean(1) > c[2] + gr * .2
    if (w[gora, 2]).sum() < 0: sk.P[-1] = P[:, ::-1]; sk.N[-1] = -N[:, ::-1]
    if koniec is not None:
        d = sk.D[-1][0].copy(); sk.P[-1], sk.N[-1], sk.T[-1] = tnij(sk.P[-1], sk.N[-1], sk.T[-1], 1, koniec); sk.D[-1] = np.repeat(d[None], len(sk.P[-1]), 0); sk.D[-1][sk.P[-1][:, :, 1].mean(1) > koniec, 0] = M[mat_konca]
    sk.odbij(od); return np.stack([c[0] + np.cos(th) * rz, c[1] + np.sin(th) * rz], 1)


def skrzynia(sk, x0, x1, z0, z1, b, mat, faza=.08, kola=(), mat_wn='czern', gleb=.42):
    """Zabudowa ciężarówki z wycięciami na koła: x0 przód, x1 tył, b pół szerokości; `kola`: (x, z, promień wycięcia)."""
    l = sk.lod; f = faza if l < 2 else 0
    if l == 2 or not kola: sk.pudlo(((x0 + x1) / 2, 0, (z0 + z1) / 2), (x0 - x1, 2 * b, z1 - z0), mat, f); return
    X = {x0 - f, x1 + f}; seg = [14, 6][l]
    for xk, zk, r in kola: X.update((xk + r * np.cos(np.linspace(0, PI, seg + 1))).round(5).tolist()); X.update((xk + r + 1e-3, xk - r - 1e-3))
    X = np.array(sorted(X)); d = np.full(len(X), z0)
    for xk, zk, r in kola: m = np.abs(X - xk) <= r + 1e-6; d[m] = np.maximum(d[m], zk + r * np.maximum(1 - np.abs((X[m] - xk) / r) ** 2.7, 0) ** (1 / 2.7))
    od = sk.znak(); n = len(X) - 1; o = np.ones(n + 1); P = lambda y, z: np.stack([X, y * o, z * o], 1); lo, hi = P(b, d), P(b, z1 - f)
    sk.kw(np.stack([lo[1:], lo[:-1], hi[:-1], hi[1:]], 1), mat, A(0, 1, 0)); g = P(b - f, z1); sk.kw(np.stack([hi[1:], hi[:-1], g[:-1], g[1:]], 1), mat, A([0, 1, 0], [0, 1, 0], [0, 0, 1], [0, 0, 1])[None])
    e = P(0, z1); sk.kw([[g[-1], g[0], e[0], e[-1]]], mat, A(0, 0, 1)); w = P(b - gleb, d); m = np.maximum(d[1:], d[:-1]) > z0 + 1e-6
    q = np.stack([lo[:-1], lo[1:], w[1:], w[:-1]], 1)[m]; sk.kw(q, mat_wn); [sk.kw([[(xk + r, b - gleb, z0), (xk - r, b - gleb, z0), (xk - r, b - gleb, zk + r), (xk + r, b - gleb, zk + r)]], mat_wn, A(0, 1, 0)) for xk, zk, r in kola]
    for x, zn in ((x0, 1), (x1, -1)):
        q = [(x, 0, z0), (x, b - f, z0), (x, b - f, z1 - f), (x, 0, z1 - f)]; sk.kw([q if zn > 0 else q[::-1]], mat, A(zn, 0, 0)); u = x - zn * f
        q, nn = [(u, b, z0), (u, b, z1 - f), (x, b - f, z1 - f), (x, b - f, z0)], [(0, 1, 0), (0, 1, 0), (zn, 0, 0), (zn, 0, 0)]; sk.kw([q if zn > 0 else q[::-1]], mat, [nn if zn > 0 else nn[::-1]])
        q, nn = [(x, 0, z1 - f), (x, b - f, z1 - f), (u, b - f, z1), (u, 0, z1)], [(zn, 0, 0), (zn, 0, 0), (0, 0, 1), (0, 0, 1)]; sk.kw([q if zn > 0 else q[::-1]], mat, [nn if zn > 0 else nn[::-1]]); q = [(u, b, z1 - f), (u, b - f, z1), (x, b - f, z1 - f)]; sk.tr([q if zn > 0 else q[::-1]], mat)
    sk.kw([[(x0, 0, z0), (x1, 0, z0), (x1, b - f, z0), (x0, b - f, z0)]], 'czern', A(0, 0, -1)); sk.odbij(od)


def przekroj(c, dl, gr, os=(0, 1, 0), n=10, kat=0.0, ostrosc=1.0):
    """Przekrój skrzydła o środku c, cięciwie `dl` wzdłuż +X i grubości `gr`; `kat`: natarcie w stopniach."""
    th = np.linspace(0, 2 * PI, n, endpoint=False); x = np.cos(th) * dl / 2; g = gr / 2 * np.sin(th) * (.62 + .38 * np.cos(th)) ** ostrosc * 1.35
    a = np.radians(kat); u = norm(np.cross(A(*os), A(0, 0, 1))) if abs(os[2]) < .9 else A(1, 0, 0); u = u if u[0] > 0 else -u; w = norm(np.cross(u, A(*os))); w = w if (w[2] > 0 or abs(w[2]) < 1e-6) else -w
    return A(*c) + np.outer(x * np.cos(a) - g * np.sin(a), u) + np.outer(x * np.sin(a) + g * np.cos(a), w)


def owal(c, w, h, n=12, wyk=2.6, os='x', skos=0.0):
    """Przekrój o kształcie zaokrąglonego prostokąta. `os`: do czego jest prostopadły; w: wzdłuż y (dla osi z i x) albo x, h: druga strona."""
    th = np.linspace(0, 2 * PI, n, endpoint=False) + PI / n; e = 2 / wyk; f = lambda v: np.sign(v) * np.abs(v) ** e; a, b = f(np.cos(th)) * w / 2, f(np.sin(th)) * h / 2; o = np.zeros(n)
    return A(*c) + (np.stack([o + skos * b, a, b], 1) if os == 'x' else np.stack([b, a, o], 1)[::-1] if os == 'z' else np.stack([a, o, b], 1)[::-1])


def fotel(sk, x, y, z, kat=0, szer=.52, mat='skora', wys=.74, pochyl=20):
    """Fotel skorupowy: jednolita poduszka w ciemnej łupinie, zagłówek przechodzi z oparcia."""
    if sk.lod: return
    with sk.wstaw((x, y, z), obrot((0, 0, 1), kat)):
        sk.loft([owal((.0, 0, .0), szer * .5, .30, 12, 4, 'z'), owal((.0, 0, .10), szer * .62, .36, 12, 4, 'z')], 'grafit', 50, (False, False))
        for m, d, zz, sz in (('grafit', .0, (.08, .13, .19), 1.0), (mat, .012, (.15, .20, .235), .90)):
            sk.loft([owal((.03, 0, zz[0]), szer * .84 * sz, .44 * sz, 16, 5, 'z'), owal((.03, 0, zz[1]), szer * sz, .52 * sz, 16, 4.4, 'z'), owal((.03 + d, 0, zz[2]), szer * .92 * sz, .46 * sz, 16, 4, 'z')], m, 60, (False, True))
        with sk.wstaw((-.20, 0, .17), obrot((0, 1, 0), -pochyl)):
            H = wys * .80; f = (0, .14, .46, .74, .92, 1.0); w = (.80, .98, 1.0, .90, .74, .58); g = (.10, .13, .115, .10, .085, .05); px = (.0, -.01, .01, .025, .035, .04); drugi = 'tapicerka' if mat != 'tapicerka' else 'grafit'
            sk.loft([owal((px[i] - .035, 0, f[i] * H), szer * w[i], g[i], 16, 5, 'z') for i in range(6)], 'grafit', 60)
            sk.loft([owal((px[i] + .008, 0, .03 + f[i] * (H - .05)), szer * w[i] * .60, g[i] * .92, 14, 4.4, 'z') for i in range(6)], mat, 60)                                  # środek oparcia
            for q in (1, -1): sk.loft([owal((px[i] + .020, q * szer * w[i] * .385, .03 + f[i] * (H - .06)), szer * w[i] * .17, g[i] * 1.12, 10, 3, 'z') for i in range(6)][::1], drugi, 60)     # boczne podparcia
            sk.loft([owal((.012, 0, H + .045), szer * .40, .070, 14, 3.6, 'z'), owal((.028, 0, H + .075), szer * .46, .095, 14, 3.6, 'z'), owal((.036, 0, H + .150), szer * .44, .090, 14, 3.6, 'z'), owal((.036, 0, H + .178), szer * .34, .055, 14, 3.6, 'z')], mat, 60)
            for q in (1, -1): sk.rura([(.0, q * szer * .11, H - .03), (.02, q * szer * .11, H + .07)], .007, 5, 'stal', konce=False)


def kokpit(sk, x, z, szer, gl=.36, wolant=True, strona=1):
    """Niska deska idąca łukiem za podstawą szyby: ciemna, z jasną listwą i cienkim ekranem na całą szerokość; wolant na wysięgniku."""
    if sk.lod: return
    Y = np.linspace(1, -1, 9); w = szer / 2; luk = lambda q: -.20 * abs(q) ** 2.2; d = gl * .5
    sk.loft([[A(x + luk(q) + a, q * w, z + b) for a, b in ((-d, -.17), (d * .9, -.17), (d, -.05), (d * .55, .0), (-d * .35, .012), (-d * .88, -.012), (-d * 1.04, -.055), (-d * 1.02, -.10))] for q in Y], 'czern', 50)
    sk.rura([(x + luk(q) - d * 1.05, q * w * .97, z - .085) for q in Y], .010, 6, 'zloto', konce=False)
    E = [(x + luk(q) - d * .62, q * w * .80) for q in np.linspace(1, -1, 13)]; g = .055
    for i in range(12): (x0, y0), (x1, y1) = E[i], E[i + 1]; sk.kw([[(x0, y0, z + .012), (x1, y1, z + .012), (x1 + .02, y1, z + g), (x0 + .02, y0, z + g)][::-1]], 'ekran', None, 'pulpit', .5); sk.kw([[(x0 + .008, y0, z + .012), (x1 + .008, y1, z + .012), (x1 + .028, y1, z + g), (x0 + .028, y0, z + g)]], 'czern')
    if wolant:
        y = strona * szer * .25
        with sk.wstaw((x + luk(.5) - d - .14, y, z + .0), obrot((0, 1, 0), 24)):
            sk.rura([(0, -.17, -.045), (0, -.185, .03), (0, -.15, .085)], .014, 6, 'skora'); sk.rura([(0, .17, -.045), (0, .185, .03), (0, .15, .085)], .014, 6, 'skora'); sk.pudlo((0, 0, 0), (.03, .33, .05), 'grafit', .012); sk.rura([(0, 0, 0), (.22, 0, -.05)], .025, 6, 'grafit')


def rant_nadkola(sk, nd, kola, mat='grafit', wys=.012):
    """Obramowanie nadkola: listwa równej szerokości po gładkim łuku, od progu do progu, niezależna od podziału blachy."""
    l = sk.lod
    if l == 2: return
    od = sk.znak()
    for x, z, R, n, pas in kola:
        m = [30, 9][l]; th = np.linspace(0, PI, m + 1); lk = lambda r: np.stack([x + r * np.sign(np.cos(th)) * np.abs(np.cos(th)) ** (2 / n), z + r * np.sin(th) ** (2 / n)], 1)
        zd = max(.16, float(nd.S(A(float(nd.t_dla_x(x + R, 2.0))), A(1.6))[0][2])); W = []
        for r in (R + pas, R + pas * .45, R):
            q = lk(r); q = np.concatenate([[(q[0, 0], zd)], [(q[0, 0], (zd + z) / 2)], q, [(q[-1, 0], (zd + z) / 2)], [(q[-1, 0], zd)]]); y = []
            for a, b in q:
                v = 2.5
                for _ in range(3): t = float(nd.t_dla_x(a, round(v, 2))); v = nd.v_dla_z(t, b)
                y.append(nd.S(A(t), A(v))[0][1])
            y = np.array(y)
            for _ in range(3): y[1:-1] = (y[:-2] + 2 * y[1:-1] + y[2:]) / 4
            W.append(np.stack([q[:, 0], y, q[:, 1]], 1))
        a, b, c = W; prz = np.stack([a + A(0, .001, 0), b + A(0, wys, 0), c + A(0, wys * .8, 0), c - A(0, .05, 0)], 1); sk.loft(prz, mat, 50, (False, False), zamkniete=False)
        P, N = sk.P[-1], sk.N[-1]
        if np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0])[:, 1].sum() < 0: sk.P[-1] = P[:, ::-1]; sk.N[-1] = -N[:, ::-1]
    sk.odbij(od)


def kamera_boczna(sk, P, wyn=.15):
    """Kamera zamiast lusterka na cienkim piórze, obie strony. P: miejsce mocowania na lewym boku."""
    P = A(*P)
    if sk.lod == 2: return
    od = sk.znak()
    if sk.lod == 1: sk.pudlo(P + A(-.03, wyn * .55, .045), (.17, wyn, .045), 'polysk'); sk.odbij(od); return
    sk.loft([przekroj(P + A(.01, -.02, .0), .17, .020, n=12), przekroj(P + A(-.015, wyn * .45, .038), .115, .016, n=12), przekroj(P + A(-.03, wyn * .92, .058), .13, .020, n=12)], 'polysk', 60)
    q = P + A(-.03, wyn, .062); ks = [(.105, .10), (.09, .48), (.05, .86), (-.01, 1.0), (-.07, .94), (-.10, .80)]
    sk.loft([owal(q + A(x, 0, 0), .062 * k, .050 * k, 14, 2.5) for x, k in ks[::-1]], 'lakier', 60, (False, True))
    sk.loft([owal(q + A(-.10, 0, 0), .050, .040, 14, 2.5), owal(q + A(-.094, 0, 0), .040, .030, 14, 2.5)], 'polysk', 40, (False, True)); sk.odbij(od)


def kostki(sk, P, n, u, g, ile=4, rzedy=1, a=.034, b=.028, krok=.046, mat='klosz', sw='glowne', gl=.0):
    """Matryca kostek świetlnych: P pierwsza kostka, n na zewnątrz, u wzdłuż, g w górę; `gl`: wpuszczenie w głąb oprawy."""
    Q = np.stack([norm(A(*u)), norm(A(*g)), norm(np.cross(u, g))], 1); Q[:, 2] *= np.sign(Q[:, 2] @ A(*n)) or 1
    if np.linalg.det(Q) < 0: Q[:, 0] *= -1
    for i in range(ile):
        for j in range(rzedy):
            with sk.wstaw(A(*P) - norm(A(*n)) * gl + norm(A(*u)) * krok * i + norm(A(*g)) * krok * .82 * j, Q):
                if sk.lod: sk.kw([[(-a / 2, -b / 2, .004), (a / 2, -b / 2, .004), (a / 2, b / 2, .004), (-a / 2, b / 2, .004)]], mat, None, sw, 1.0); continue
                sk.pudlo((0, 0, 0), (a + .008, b + .008, .010), 'stal', .002, bez='z'); sk.pudlo((0, 0, .004), (a, b, .012), mat, .004, sw, 1.0, bez='z')


def lampa(sk, p, nd, t0, v0, ile, rzedy, a=.034, b=.028, krok=.046, gl=.034):
    """Reflektor w jednej oprawie: wnęka w pasie przodu, w niej matryca, na wierzchu przyciemniony klosz w licu nadwozia.
    Zwraca funkcję do wywołania po zbudowaniu nadwozia (wnęka musi powstać wcześniej)."""
    st, sv = nd.skala(t0 + ile * krok * .5 / nd.skala(t0, v0)[0], v0); z = .022; T0, T1 = t0 - (a / 2 + z) / st, t0 + ((ile - 1) * krok + a / 2 + z) / st; V0, V1 = v0 - (b / 2 + z) / sv, v0 + ((rzedy - 1) * krok * .82 + b / 2 + z) / sv
    p.wneka(T0, T1, V0, V1, gl, 'czern', 'stal', brzeg=.006)
    def po():
        P, n, u, g = nd.rama(t0, v0); od = sk.znak()
        for i in range(ile): q, n1, u1, g1 = nd.rama(t0 + i * krok / st, v0); kostki(sk, q, n1, u1, g1, 1, rzedy, a, b, krok, gl=gl - .010)
        m = 6; T = np.linspace(T0 + .006 / st, T1 - .006 / st, m + 1); lo, hi = np.full(m + 1, V0 + .006 / sv), np.full(m + 1, V1 - .006 / sv); A0, B0, NA, NB = nd.S(T, lo) - nd.N(T, lo) * .013, nd.S(T, hi) - nd.N(T, hi) * .013, nd.N(T, lo), nd.N(T, hi)
        sk.kw(np.stack([A0[:-1], A0[1:], B0[1:], B0[:-1]], 1), 'szyba', np.stack([NA[:-1], NA[1:], NB[1:], NB[:-1]], 1)); sk.odbij(od)
    return po


def belka_sygn(sk, c, szer, gl=.22, h=.085, barwy=('sygA', 'sygB'), luk=.05, mat='polysk'):
    """Belka sygnałowa na dachu: segmenty na przemian, w dzień czytelna barwą klosza."""
    c = A(*c); l = sk.lod
    if l == 2: sk.pudlo(c + A(0, szer * .25, h / 2), (gl, szer * .5, h), 'ekran', 0, barwy[0], 1.0); sk.pudlo(c + A(0, -szer * .25, h / 2), (gl, szer * .5, h), 'ekran', 0, barwy[1], 1.0); return
    od = sk.znak(); m = [6, 2][l]; dz = szer / 2 / (m + .5)
    x = lambda y: -luk * (abs(y) / (szer / 2)) ** 2 * 2
    for i in range(m + 1):
        y0, y1 = max(0, (i - .5) * dz), (i + .5) * dz; ym = (y0 + y1) / 2
        if i == 0: sk.pudlo(c + A(x(0), dz * .25, h * .5), (gl * .8, dz * .5, h * .8), mat, 0, bez='y'); continue
        k = barwy[0]
        sk.pudlo(c + A(x(ym), ym, h * .5), (gl, (y1 - y0) * .90, h), 'ekran' if k != 'brak' else mat, h * .28 if l == 0 else 0, 0 if k == 'brak' else k, 1.0)
    sk.pudlo(c + A(-luk * .5, szer * .25, .008), (gl * 1.15, szer * .5 + .02, .02), 'grafit', 0)
    i = len(sk.P); sk.odbij(od)
    # prawa strona świeci drugą barwą
    for q in range(i, len(sk.P)): D = sk.D[q]; D[D[:, 1] == S[barwy[0]], 1] = S[barwy[1]]


def wzdluz(nd, sk, t0, t1, v, szer, mat, sw=0, unies=.004, gr=.012, n=24, ton=0.0, dv=0.0, odbij=True, konce=True):
    """Listwa po powierzchni wzdłuż linii v (liczba albo funkcja t): złota linia, pas świateł, odbojnica."""
    n = max(2, [n, n // 3, n // 6][sk.lod]); t = np.linspace(t0, t1, n + 1); v = np.array([v(q) for q in t]) if callable(v) else np.full(n + 1, float(v)); od = sk.znak()
    P, N = nd.S(t, v), nd.N(t, v); d = np.gradient(P, axis=0); w = norm(np.cross(N, d)); a, b = P + N * (unies + gr) + w * szer / 2, P + N * (unies + gr) - w * szer / 2
    c, e = P - N * .01 + w * (szer / 2 + gr * .3), P - N * .01 - w * (szer / 2 + gr * .3)
    if w[len(w) // 2][2] < 0: a, b, c, e = b, a, e, c
    if t0 <= 0: a[0, 1] = b[0, 1] = c[0, 1] = e[0, 1] = 0
    if t1 >= 3: a[-1, 1] = b[-1, 1] = c[-1, 1] = e[-1, 1] = 0
    sk.kw(np.stack([b[:-1], b[1:], a[1:], a[:-1]], 1), mat, np.stack([N[:-1], N[1:], N[1:], N[:-1]], 1), sw, ton)
    if sk.lod < 2: sk.kw(np.concatenate([np.stack([a[:-1], a[1:], c[1:], c[:-1]], 1), np.stack([e[:-1], e[1:], b[1:], b[:-1]], 1)]), mat, None, sw, ton)
    if konce and sk.lod == 0:
        if t0 > 0: sk.kw([[e[0], b[0], a[0], c[0]]], mat, None, sw, ton)
        if t1 < 3: sk.kw([[c[-1], a[-1], b[-1], e[-1]]], mat, None, sw, ton)
    if odbij: sk.odbij(od)


def naklej(nd, sk, T2, x, z, mat, unies=.004, strony=(1, -1), vr=(1.0, 6.2)):
    """Napis na boku nadwozia, czytelny z obu stron: środek w (x, z) w metrach. T2: trójkąty 2D z `scena.napis`."""
    if sk.lod == 2 or not len(T2): return
    V = np.linspace(vr[0], vr[1], 400); vs = np.interp(z, nd.S(np.full(400, float(nd.tx(x))), V)[:, 2], V)
    for b in strony:
        xx = x - b * T2[..., 0].ravel(); zz = z + T2[..., 1].ravel(); tt = nd.t_dla_x(xx, vs)
        # wysokość → v osobno w kilku kolumnach, między nimi liniowo
        kol = np.linspace(tt.min(), tt.max(), 7); tab = np.array([np.interp(zz, nd.S(np.full(400, k), V)[:, 2], V) for k in kol]); f = np.clip((tt - kol[0]) / max(kol[-1] - kol[0], 1e-9) * 6, 0, 5.999); i = f.astype(int); I = np.arange(len(tt)); vv = tab[i, I] * (1 - f + i) + tab[i + 1, I] * (f - i)
        P = nd.S(tt, vv) + nd.N(tt, vv) * unies; N = nd.N(tt, vv)
        if b < 0: P, N = P * A(1, -1, 1), N * A(1, -1, 1)
        P, N = P.reshape(-1, 3, 3), N.reshape(-1, 3, 3); f = np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0]); q = (f * N[:, 0]).sum(-1) < 0; P[q], N[q] = P[q][:, ::-1], N[q][:, ::-1]; sk.naklejka = True; sk.tr(P, mat, N); sk.naklejka = False


def plaski_napis(sk, T2, c, prawo, gora, mat, sw=0, ton=0.0):
    """Napis na płaszczyźnie: `prawo` i `gora` to kierunki czytania."""
    if sk.lod == 2: return
    r, g = norm(A(*prawo)), norm(A(*gora)); P = A(*c) + T2[..., :1] * r + T2[..., 1:2] * g; sk.naklejka = True; sk.tr(P, mat, np.cross(r, g), sw, ton); sk.naklejka = False
