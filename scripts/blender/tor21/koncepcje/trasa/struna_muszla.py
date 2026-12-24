# TUNEL „STRUNY”: gładka muszla z długich lameli (forma wprost z koncepcji „Struna”). Każda lamela zachodzi na następną, a w
# szczelinie między nimi biegnie wstęga światła, która omywa sąsiednią lamelę. Szerokość lameli oddycha w obrębie segmentu (na
# stykach zawsze ta sama), więc światło płynie. Raz na segment dwie płetwy z otwartego toru zamykają się nad pasem głównym.
# Tu: muszla, żebro, podłoga z postumentami pasów, ściana z galerią i miejsca na ekrany. Studnia: struna_studnia.py.
# Osie: X kierunek lotu, Y od planety, Z od osi lotu (−3600). Szyn tu nie ma: stawia je rdzeń.
import math
import numpy as np
import warsztat as w
import siatki as R
import szyny
from siatki import K, V3
from barwy import *

L = szyny.L
DZIEN = w.nowy_kolor('Struna • wstęga dzienna', (.62, .80, 1.0), .85)
CIEPLA = w.nowy_kolor('Struna • wstęga ciepła', (1.0, .83, .60), .81)
KORONA = w.nowy_kolor('Struna • wstęga główna', (.34, .44, .55), .85)
CHLODNA = w.nowy_kolor('Struna • ceramika stropu', (.60, .63, .64))   # chłodniejsza od porcelany toru, żeby strop nie był beżowy
EKRAN = w.nowy_kolor('Struna • ekran zgaszony', (.006, .008, .011))   # czerń za przydymioną szybą, w linii ściany; obraz da moduł propagandy

A, H, Z0, P = 2800.0, 1075.0, -275.0, 2.7            # półszerokość, wysokość, poziom podstawy i wykładnik muszli
Y_LAM = (0, 420, 880, 1370, 1860, 2320, 2660, 2800)  # granice lameli po szerokości, od klucza do ściany
ODDECH = (0, 46, -52, 58, -50, 34, 0, 0)             # o ile granica przesuwa się w środku segmentu; najniższa stoi, bo pod nią biegnie prosty pas ekranów
ZWIS_L, ZWIS_0 = 48.0, 5.0                           # o ile lamela wisi pod muszlą przy swoim początku i przy końcu
POL_OKA, GORNA, DOLNA = 850.0, 690.0, 880.0          # połowa długości oka i rozchylenie obu powiek [m po szerokości muszli]


def luk(y):
    """Muszla: y ≥ 0 → (y, z) i normalna do środka."""
    y = np.minimum(np.asarray(y, float), A - .01); q = (y / A) ** P; z = Z0 + H * (1 - q) ** (1 / P)
    dz = -H / A * (1 - q) ** (1 / P - 1) * (y / A) ** (P - 1); n = np.stack([dz, -np.ones_like(y)], -1); n /= np.linalg.norm(n, axis=-1, keepdims=True)
    return np.stack([y, z], -1), n


def powieka(xs, pol=POL_OKA):
    return np.where(np.abs(xs) < pol, np.cos(np.clip(xs / pol, -1, 1) * math.pi / 2) ** 1.15, 0.0)


def przejscie_barw(a, b, xs, od, do):
    """Barwa wstęgi zależna od miejsca: z chłodnej w ciepłą między `od` i `do` (tylko przed nawą Akweduktu)."""
    ka, kb = np.array(K(a)), np.array(K(b)); t = np.clip((np.asarray(xs) - od) / (do - od), 0, 1); t = t * t * (3 - 2 * t)
    return lambda i, f=1.0: tuple(np.append(np.minimum((ka[:3] + (kb[:3] - ka[:3]) * t[i]) * f, 1.0), ka[3] if t[i] < .5 else kb[3]))


# ── Lamele i wstęgi ──
def odcinki_rowne(q):
    """Zakresy (od, do) kolejnych równych wartości listy."""
    c = np.concatenate([[0], np.nonzero(np.diff(q))[0] + 1, [len(q)]]); return list(zip(c[:-1], c[1:]))


def lamela(xs, ya, yb, zn, m, od=ZWIS_L, do=ZWIS_0, n=5, nr=1):
    """Lamela między granicami ya(x) i yb(x): przy kluczu wisi niżej (`od`), przy ścianie dochodzi do muszli (`do`)."""
    P_ = []
    for i, x in enumerate(xs):
        y = np.linspace(ya[i], yb[i], n + 1); p, no = luk(y); q = p + no * np.linspace(od, do, n + 1)[:, None]; P_.append(np.concatenate([np.full((n + 1, 1), x), q], 1))
    P_ = np.array(P_); P_[:, :, 1] *= zn; k = max(1, (len(xs) - 1) // 4); rnd = np.random.default_rng(nr); ton = 1 + .03 * (rnd.random(64) * 2 - 1)
    zaw = np.where((yb < ya)[:-1] & (yb < ya)[1:], -1, 1)        # przy oku studni lamela zawija się pod siebie: tam ściany mają odwrotny bieg
    for od_, do_ in odcinki_rowne(zaw): R.siec(P_[od_:do_ + 1], lambda i, j: K(m, ton[((i + od_) // k) % 64]), kat=50, odwroc=(zn > 0) == (zaw[od_] > 0))
    for i in range(1, len(xs) - 1, 2 if len(xs) < 30 else 5):               # styk arkuszy: wąska ciemna fuga
        s = P_[i] + V3(0, 0, -.8) - V3(0, .8, 0) * np.sign(P_[i][:, 1:2]); R.siec(np.stack([s - V3(1.6, 0, 0), s + V3(1.6, 0, 0)], 1), K(GRA), kat=60, odwroc=(zn < 0) == (yb[i] >= ya[i]))
    return P_


def prog(xs, y, zn, m, a=ZWIS_0, b=ZWIS_L, tyl=None):
    """Uskok między lamelami: od brzegu poprzedniej (a) do wiszącej niżej następnej (b); to jest wstęga światła. `tyl` — przekroje, w których
    następnej lameli nie ma (brzeg oka): tam wstęgę widać też od tyłu."""
    if len(xs) < 2: return
    p, no = luk(y); X = np.asarray(xs)[:, None]; q0, q1 = np.concatenate([X, p + no * a], 1), np.concatenate([X, p + no * b], 1); t = .52
    P_ = np.stack([q0, q0 + (q1 - q0) * t, q0 + (q1 - q0) * .90, q1], 1); P_[:, :, 1] *= zn; sw = m if callable(m) else (lambda i: K(m))
    R.siec(P_, lambda i, j: K(GRA) if j == 0 else sw(i) if j == 1 else K(MOS), kat=30, odwroc=zn > 0)
    if tyl is not None and np.any(tyl): i0, i1 = np.nonzero(tyl)[0][[0, -1]]; i0, i1 = max(i0 - 1, 0), min(i1 + 2, len(xs)); R.siec(P_[i0:i1], lambda i, j: K(GRA) if j == 0 else sw(i + i0) if j == 1 else K(MOS), kat=30, odwroc=zn < 0)


def granice(xs, oddech=1.0):
    """Granice lameli wzdłuż segmentu; `oddech` — liczba albo wartość na każdy przekrój (przed bramą falowanie zamiera)."""
    f = .5 + .5 * np.cos(2 * math.pi * xs / L)                               # 0 na stykach, 1 w środku
    return [np.full(len(xs), float(a)) + o * f * oddech for a, o in zip(Y_LAM, ODDECH)], f


def swietlik(xs, f, m=KORONA):
    """Klucz: szeroka, spokojna wstęga dzienna z żaluzjami wzdłuż toru, najszersza w środku segmentu."""
    ws = 26 + 46 * f; p, _ = luk(ws); zs = np.full(len(xs), Z0 + H + 8.0); sw = m if callable(m) else (lambda i, q=1.0: K(m, q))
    for zn in (-1, 1):
        P_ = np.stack([np.stack([xs, zn * ws * q, zs], 1) for q in (0, .22, .5, .78, .97)] + [np.stack([xs, zn * ws, p[:, 1] - 32], 1), np.stack([xs, zn * (ws + 6.5), p[:, 1] - 38], 1)], 1)
        R.siec(P_, lambda i, j: sw(i, (1.5, 1.15, .72, .34)[j]) if j < 4 else K((GRA, MOS)[j - 4]), kat=30, odwroc=zn > 0)
        for q in (.16, .48, .80):
            c = np.stack([xs, zn * ws * q, zs], 1); R.siec(np.stack([c + V3(0, 0, -2), c + V3(0, 0, -30), c + V3(0, 2.4, -30), c + V3(0, 2.4, -2)], 1), K(SAT), kat=30, odwroc=True)
    return ws


def muszla(oko=False, xs=None, oddech=1.0, zimna=DZIEN, ciepla=CIEPLA, korona=KORONA):
    """Cały strop i ściany segmentu. `oko` — powieki od strony planety rozchylone na studnię."""
    if xs is None: xs = np.linspace(-946, 946, 37 if oko else 17)
    y, f = granice(xs, oddech); ws = swietlik(xs, f * oddech, korona)
    for zn in (-1, 1):
        ot = oko and zn < 0
        if oko and not ot: xs = np.linspace(xs[0], xs[-1], 17); y, f = granice(xs); ws = 26 + 46 * f      # strona kosmosu bez oka: rzadszy podział
        for k in range(7):
            ya = y[k] if k else ws + 6; yb = y[k + 1].copy(); m = CHLODNA if k < 3 else PORC if k % 2 == 0 else KOSC; ya2 = ya.copy()
            if ot and k == 3: yb = yb - GORNA * powieka(xs)
            if ot and k == 4: ya2 = ya + DOLNA * powieka(xs); yb = np.maximum(yb, ya2 + 50)
            if ot and k == 5: ya2 = np.maximum(ya, y[4] + DOLNA * powieka(xs) + 50)
            lamela(xs, ya2, yb, zn, m, 38 if k == 0 else ZWIS_L, ZWIS_0, 3 if k > 4 else 5, k + 1)
            if k < 6 and not (ot and k in (3, 4)): prog(xs, y[k + 1], zn, zimna if k < 3 else ciepla, tyl=y[4] - GORNA * powieka(xs) < y[3] + 1 if ot and k == 2 else None)
            if ot and k == 4: prog(xs, yb, zn, ciepla, tyl=yb > y[6] - 1)
            if ot and k == 3:                                                # poza okiem zwykły uskok; ramę oka daje struna_studnia
                w_ = np.abs(xs) >= POL_OKA - 20
                for zak in (xs < 0, xs > 0): prog(xs[w_ & zak], y[4][w_ & zak], zn, ciepla)
    sciana(xs[0], xs[-1])


# ── Ściana pod muszlą, miejsce na ekrany ──
def wzdluz(pkt, zn, x0, x1, kat, od_osi=False):
    """Profil strony kosmosu [(y, z, promień, materiał), …] wyciągnięty wzdłuż toru; zn = −1 stawia jego odbicie od strony planety, z
    odwróconym biegiem, żeby ściany po obu stronach były zwrócone do wnętrza tunelu (gra rysuje tylko przód ściany). `od_osi` — profil
    zapisany od osi toru ku ścianie (podłoga), a nie z góry w dół."""
    Q, M = R.obrys([(zn * a, b, r, m) for a, b, r, m in pkt], domkniety=False)
    if (zn < 0) != od_osi: Q, M = Q[::-1], M[::-1]
    R.wyciag(Q, M, x0, x1, domkniety=False, kat=kat)


PIETRO = 3.5


def sciana(x0=-946.0, x1=946.0):
    """Galeria obsługi (cztery poziomy po trzy piętra), pod nią linia światła, cokół i pomost z poręczą."""
    y, z = 2770.0, Z0 - 8; wys, plyta = 3 * PIETRO, 2.0
    g = [(2795, Z0 + 2, 0, GRA)]
    for i in range(4): a = z - i * (wys + plyta); g += [(y + 5, a, 0, w.glazing), (y + 5, a - wys, 0, KOSC), (y, a - wys, 0, KOSC), (y, a - wys - plyta, 0, GRA)]
    g += [(2766, Z0 - 60, 0, CIEPLA), (2760, Z0 - 68, 0, GRA), (2752, Z0 - 70, 0, KOSC), (2738, Z0 - 71, 0, MOS), (2736, Z0 - 74, 0, PORC), (2700, Z0 - 176, 0, PORC), (2560, Z0 - 262, 0, GRA)]
    n = max(2, round(80 * (x1 - x0) / L))
    for zn in (-1, 1):
        wzdluz(g, zn, x0, x1, 20); lico = lambda q: q if zn > 0 else q[::-1]
        yy, zz = zn * 2740.0, Z0 - 70.5                                      # pomost obsługi: poręcz 1,2 m na słupkach, z oddali jedna cienka linia
        for h in (.55, 1.2): R.dodaj(lico([(x0, yy, zz + h - .12), (x1, yy, zz + h - .12), (x1, yy, zz + h + .12), (x0, yy, zz + h + .12)]), [(0, 1, 2, 3)], K(SAT))
        X = np.linspace(x0, x1, n + 1)[:-1] + (x1 - x0) / n / 2
        for x in X: R.dodaj(lico([(x - .15, yy, zz), (x + .15, yy, zz), (x + .15, yy, zz + 1.2), (x - .15, yy, zz + 1.2)]), [(0, 1, 2, 3)], K(SAT))


def lico_sciany():
    """Najniższe, prawie pionowe pole ostatniej lameli: (punkt dolny, punkt górny) w (y, z) i normalna do środka tunelu."""
    y = np.linspace(Y_LAM[6], Y_LAM[7], 4); p, no = luk(y); q = p + no * np.linspace(ZWIS_L, ZWIS_0, 4)[:, None]; a, b = q[3], q[2]; d = (b - a) / np.linalg.norm(b - a)
    return a, b, np.array((-d[1], d[0]))


EKRAN_OD, EKRAN_DO = 142.0, 244.0                    # wysokość pasa ekranów na licu ściany, od jej dołu [m]


def _na_licu(zn, h, s):
    """Punkt lica ściany: h metrów po ścianie od dołu, s metrów przed nią (do środka tunelu) → (y, z)."""
    a, b, n = lico_sciany(); q = a + (b - a) / np.linalg.norm(b - a) * h + n * s; return zn * q[0], q[1]


def rama_ekranow(x0=-946.0, x1=946.0, strony=(-1, 1)):
    """Oprawa pasa ekranów wpuszczona w ścianę: ceramiczna opaska, mosiężna krawędź, ciemna wnęka. Sam ekran to osobna część."""
    for zn in strony:
        for h, s in ((EKRAN_OD, -1), (EKRAN_DO, 1)):
            pr = [(*_na_licu(zn, h + s * d, g), 0, m) for d, g, m in ((13, .3, PORC), (9, 4.5, PORC), (2.2, 4.5, MOS), (.6, 3.4, GRA), (0, .4, GRA))]
            if (zn < 0) == (s > 0): pr = pr[::-1]; pr = [(a[0], a[1], 0, b[3]) for a, b in zip(pr, pr[1:] + pr[-1:])]
            Q, M = R.obrys(pr, domkniety=False); R.wyciag(Q, M, x0, x1, domkniety=False, kat=20)


def szyby_ekranow(x0=-946.0, x1=946.0, strony=(-1, 1), pol=8):
    """Przydymione szyby przed pasem ekranów i metrowe słupki na ich stykach: `pol` równych pól. Należą do ściany tunelu, nie do ekranu."""
    d = (x1 - x0) / pol
    for zn in strony:
        c, e = _na_licu(zn, EKRAN_OD, 3.0), _na_licu(zn, EKRAN_DO, 3.0); n = np.subtract(_na_licu(zn, 0, 1), _na_licu(zn, 0, 0)); a1, b1 = _na_licu(zn, EKRAN_OD, 3.6), _na_licu(zn, EKRAN_DO, 3.6)
        for i in range(pol):
            p, q = x0 + i * d, x0 + (i + 1) * d; R.tafla([(p, *c), (q, *c), (q, *e), (p, *e)], w.szyba_c, (0, *n))
            if i: R.tafla([(p - .5, *a1), (p + .5, *a1), (p + .5, *b1), (p - .5, *b1)], GRA, (0, *n))


def ekrany(nazwa, x0=-946.0, x1=946.0, strony=(-1, 1), rodzaj='tunel'):
    """Powierzchnie na propagandę według kontraktu („Powierzchnie na ekrany”): po jednej stronie jeden jednostronny arkusz na całą długość,
    licem do wnętrza, 3 m za krawędzią ramy; osobna część na stronę, o nazwie od „Ekran”. UV: U w metrach w stronę czytania (od kosmosu
    patrzący ma +X po prawej, od planety −X), 0 w środku przęsła; V = 0 na dole i 1 na górze, w Blenderze zapisane jako 1 − v."""
    czesci = []
    for zn in strony:
        a, b = _na_licu(zn, EKRAN_OD, 1.4), _na_licu(zn, EKRAN_DO, 1.4); R.tafla([(x0, *a), (x1, *a), (x1, *b), (x0, *b)], EKRAN, (0, -zn, 0))
        o = R.czesc(f"{nazwa}, od {'kosmosu' if zn > 0 else 'planety'}", rodzaj, ekran=True); me = o.data; uv = me.uv_layers.new(name='UVMap').uv
        for q in me.loops: x, _, z = me.vertices[q.vertex_index].co; uv[q.index].vector = zn * x, 1 - (z - a[1]) / (b[1] - a[1])
        czesci.append(o)
    return czesci


# ── Żebro ──
def zebro(n=34):
    """Płetwa z otwartego toru, zamknięta w łuk: z podłogi po ścianie do klucza, wychylona w stronę jazdy. Jej krawędzie idą nad
    najniższym brzegiem lameli, więc mosiężna listwa nie chowa się w muszli; w dół sięga tylko fartuch."""
    for zn in (-1, 1):
        t = np.linspace(0, 1, n + 1); kat = np.linspace(0, math.pi / 2, 24); y = np.minimum(2794 * np.cos(kat) ** .62, 2794); y[-1] = 0; q, _ = luk(np.maximum(y, 84)); q = np.concatenate([[(2640, Z0 - 236), (2724, Z0 - 130), (2768, Z0 - 40)], q[1:-1]]); pp = R.krzywa(q, n)
        T2 = np.gradient(pp, axis=0); T2 /= np.linalg.norm(T2, axis=1, keepdims=True); no = np.stack([-T2[:, 1], T2[:, 0]], 1); no *= np.where(no[:, :1] * -1 + no[:, 1:] * -.4 < 0, -1, 1)
        g = R.wart((0, 1090, 1500, 2100, 2800), (20, 23, 34, 46, 58), pp[:, 0]); d = np.maximum(R.wart((0, .06, .14, 1), (22, 40, ZWIS_L + 4, ZWIS_L + 4), t), 0) + .30 * g
        C = np.stack([-420 + 860 * t ** 1.2, zn * (pp + no * d[:, None])[:, 0], (pp + no * d[:, None])[:, 1]], 1); ci = R.wart((0, .16, .4, .75, 1), (560, 400, 250, 140, 44), t); T, U, N = R.osie(C)
        sr = np.stack([np.zeros(n + 1), zn * no[:, 0], no[:, 1]], 1); N = np.where(((N * sr).sum(1) < 0)[:, None], -N, N)
        u = np.array((-.5, -.47, -.22, -.05, .05, .22, .47, .5, .5, -.5)); v = np.array((-.3, -.1, .5, .5, .5, .5, -.1, -.3, 0, 0))
        def prz(i): q_ = np.stack([u * ci[i], v * g[i]], 1); q_[8:, 1] = -(d[i] + 6); return q_
        R.loft(C, U, N, prz, lambda i, j: K(MOS) if j in (0, 6) else K(CIEPLA if .02 < i / n < .97 else GRA, .8) if j == 3 else K(KOSC, .62) if j in (7, 9) else K(GRA) if j == 8 else K(PORC), kat=16)


def drobiazgi(x0=-946.0, x1=946.0, xk=None):
    """Skala człowieka w gładkiej muszli: na cokole kraty wentylacji i drzwi do galerii, pod
    ekranami włazy serwisowe. Wszystko drobne albo ciągłe, więc w pędzie znika. `xk` — dokąd sięga ściana z ekranami. Strop zostaje
    czysty: nic nie przecina wstęg światła."""
    import struna_bryly as B
    xk = x1 if xk is None else xk
    for zn in (-1, 1):
        v = np.array((36.0, 102.0)); v /= np.linalg.norm(v); F = B.Lico((0, zn * 2700, Z0 - 176), (1, 0, 0), (0, zn * v[0], v[1]), (0, -zn * v[1], v[0]))      # pochyły cokół pod galerią
        for i in range(16):
            x = -946 + (i + .5) * L / 16
            if x > x1: break
            if i % 4 == 1: F.kostka(x - 7, x + 7, 30, 62, 0, 2.6, KOSC, .8); F.kostka(x - 4.2, x + 4.2, 32, 44, 2.6, 3.0, w.soft); F.kostka(x - 9, x + 9, 64, 66, 0, 5, MOS, .6)
            else: F.kostka(x - 34, x + 34, 40, 66, 0, 1.4, TYT, .5); F.plyta([(x - 32, 42), (x + 32, 42), (x + 32, 64), (x - 32, 64)], 1.9, w.vent)
        for h in (22.0, 25.0): F.kostka(x0, x1, h, h + .8, 0, 1.6, SAT)     # rury instalacji wzdłuż cokołu
        a, b, n = lico_sciany(); d = (b - a) / np.linalg.norm(b - a); G = B.Lico((0, zn * a[0], a[1]), (1, 0, 0), (0, zn * d[0], d[1]), (0, zn * n[0], n[1]))
        for i in range(8):
            x = -946 + (i + .5) * L / 8 + 30
            if x > xk - 60: break
            G.kostka(x - 5, x + 5, 96, 106, .3, 1.8, KOSC, .8); G.kostka(x - 1.2, x + 1.2, 99.5, 101.5, 1.8, 2.6, MOS)


# ── Podłoga ──
def _tasma(x0=-946.0, x1=946.0):
    """Dwie niecki między pasami i dwie na zewnątrz: ciemna tafla, w której odbijają się wstęgi, i linia światła na dnie. Pasy boczne
    leżą na postumentach: ich ściany wchodzą 10–20 m w spód klingi, a pod samą krawędzią klingi biegnie ciepła linia."""
    S = w.glazing
    return (
        (1, [(505, -646, 0, GRA), (520, -652, 0, CIEPLA), (529, -655, 0, GRA), (540, -660, 0, PORC), (600, -676, 0, MOS), (604, -677, 0, S), (880, -690, 0, TYT), (888, -690, 0, S), (1180, -676, 0, S), (1290, -612, 0, MOS), (1294, -609, 0, PORC), (1330, -567, 0, GRA), (1334, -562, 0, KOSC), (1366, -522, 0, GRA), (1370, -517, 0, PORC), (1400, -480, 0, PORC), (1424, -420, 0, MOS), (1428, -416, 0, GRA), (1436, -392, 0, CIEPLA), (1437, -384, 0, GRA), (1441, -322, 0, GRA)]),
        (1, [(1922, -384, 0, GRA), (1926, -446, 0, CIEPLA), (1927, -454, 0, GRA), (1938, -462, 0, MOS), (1942, -464, 0, PORC), (1992, -486, 0, PORC), (2026, -518, 0, GRA), (2030, -522, 0, KOSC), (2070, -562, 0, PORC), (2130, -608, 0, MOS), (2134, -610, 0, S), (2500, -618, 0, MOS), (2504, -616, 0, PORC), (2560, Z0 - 262, 0, PORC)]),
        (-1, [(474, -644, 0, GRA), (510, -652, 0, CIEPLA), (519, -655, 0, GRA), (530, -660, 0, PORC), (590, -676, 0, MOS), (594, -677, 0, S), (880, -690, 0, TYT), (888, -690, 0, S), (1190, -676, 0, S), (1300, -612, 0, MOS), (1304, -609, 0, PORC), (1336, -567, 0, GRA), (1340, -562, 0, KOSC), (1368, -522, 0, GRA), (1372, -517, 0, PORC), (1400, -480, 0, PORC), (1424, -420, 0, MOS), (1428, -416, 0, GRA), (1438, -396, 0, CIEPLA), (1439, -388, 0, GRA), (1446, -326, 0, GRA)]),
        (-1, [(1636, -310, 0, GRA), (1640, -376, 0, CIEPLA), (1641, -384, 0, GRA), (1652, -394, 0, MOS), (1656, -397, 0, PORC), (1704, -470, 0, PORC), (1736, -516, 0, GRA), (1740, -520, 0, KOSC), (1780, -570, 0, PORC), (1850, -622, 0, MOS), (1854, -624, 0, S), (2500, -632, 0, MOS), (2504, -630, 0, PORC), (2560, Z0 - 262, 0, PORC)]))


def podloga(x0=-946.0, x1=946.0, pojazdy=True):
    for zn, q in _tasma(): wzdluz(q, zn, x0, x1, 26, True)
    if not pojazdy: return
    for zn, y, z in ((1, 2330, -615), (-1, 2200, -628)):                     # droga serwisowa: osie jezdni i pojazdy obsługi
        for d in (-19, 19): R.dodaj([(x0, zn * y + d - .5, z + .6), (x1, zn * y + d - .5, z + .6), (x1, zn * y + d + .5, z + .6), (x0, zn * y + d + .5, z + .6)], [(0, 1, 2, 3)], K(SAT))
        for x, dl in ((-690, 24), (-610, 16), (150, 30), (196, 14), (704, 20)): szyny.wozek(x + (120 if zn < 0 else 0), zn * y - zn * 9, z, dl)
        for i in range(12):                                                  # pokrywy kanałów pod taflą i włazy przy krawężniku
            x = x0 + (i + .5) * (x1 - x0) / 12; R.pudlo(x, zn * (y + 118), z - 1, 60, 16, 2.4, TYT, .8, False); R.pudlo(x + 44, zn * (y + 118), z - 1, 8, 8, 3.4, MOS, .8, False)
