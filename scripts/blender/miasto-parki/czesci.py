# PARKI — modele architektury (`tn-bo-park-<nazwa>`). Każda funkcja (lod) → Siatka; lod 1 to osobno złożona prosta bryła.
# Front −Y, początek na gruncie pośrodku, lewa i prawa strona lustrzane (układ parku odbija projekt, modelu odbić nie może).
# Trawnik leży 15 cm nad zerem modelu, plac 24 cm, więc cokoły i posadzki zaczynają się wyżej, a stopy sięgają 0,6 m pod grunt.
import math
import numpy as np
from siatka import A, PI, Siatka, krzywa, norm, obrot

T2 = 2 * PI
los = lambda z: np.random.default_rng(z)
kr = lambda r, n, a0=0.0, ry=None: np.stack([r * np.cos(a0 + T2 * np.arange(n) / n), (ry or r) * np.sin(a0 + T2 * np.arange(n) / n)], 1)


def luk3(a, b, h, n):
    """Parabola w pionie między punktami a i b, wysoka na h ponad cięciwę."""
    t = np.linspace(0, 1, n)[:, None]; P = A(*a) * (1 - t) + A(*b) * t; P[:, 2] += 4 * h * (t * (1 - t))[:, 0]; return P


def odsun(o, d):
    """Obrys (przeciwnie do zegara) odsunięty na zewnątrz o d."""
    o = np.asarray(o, float); t = norm(np.roll(o, -1, 0) - np.roll(o, 1, 0)); return o + d * np.stack([t[:, 1], -t[:, 0]], 1)


def lawa(s, r, a0, a1, h, n, szer=.5, mat='drewno'):
    """Ława po łuku: siedzisko na wąskiej nodze, pod spodem linia światła."""
    f = np.linspace(a0, a1, n); P = np.stack([r * np.cos(f), r * np.sin(f), np.full(n, h)], 1); w = szer / 2
    s.przekroj(P, [(-w, -.10), (w, -.10), (w, 0), (-w, 0)], mat, konce=True)
    if s.lod == 0: s.przekroj(P, [(-w * .45, -h + .2), (w * .45, -h + .2), (w * .45, -.10), (-w * .45, -.10)], ['gladka2', 'gladka2', None, 'gladka2'], konce=True)


def wodotrysk(s, r0, R, H, n, hs, z, ziarno, gr=1.0):
    """Fontanna z dyszą pośrodku: korona cienkich strug, niższy wianek, pióropusz wysoki na `hs` i piana tam, gdzie woda wraca do lustra."""
    L = los(ziarno); w = lambda r, a, h: A(r * math.cos(a), r * math.sin(a), h)
    for i in range(n): a = T2 * i / n; s.rura(luk3(w(r0, a, z), w(R * L.uniform(.96, 1.04), a, .27), H * L.uniform(.94, 1.05), 9), np.linspace(.016, .042, 9) * gr, 'piana', 3)
    for i in range(n // 2): a = T2 * (i + .5) / (n // 2); s.rura(luk3(w(r0 * .75, a, z), w(R * .58, a, .27), H * .62, 7), np.linspace(.013, .032, 7) * gr, 'piana', 3)
    for i in range(6): a = T2 * i / 6 + .3; h = hs * L.uniform(.72, 1.0); s.rura(luk3(w(.05, a, z), w(.34 * gr * L.uniform(.6, 1.2), a, z), h, 8), np.array([.030, .034, .036, .034, .028, .022, .018, .012]) * gr, 'piana', 3)
    for i in range(n * 3 // 2):
        a, r = T2 * i / (n * 3 // 2) + L.uniform(-.08, .08), (R if i % 3 else R * .58) * L.uniform(.94, 1.07); q = L.uniform(.09, .19) * gr; p = w(r, a, .285); k = L.uniform(0, T2); o = [p + A(q * math.cos(k + f), q * .7 * math.sin(k + f), 0) for f in np.arange(5) * T2 / 5]; s.tr([(o[0], o[1], o[2]), (o[0], o[2], o[3]), (o[0], o[3], o[4])], 'piana', (0, 0, 1), barwa=(.42, .66, .70))


def struga(s, a, b, h, n=6, r=.05):
    """Łuk wody od dyszy a do lustra b."""
    s.rura(luk3(a, b, h, n), np.linspace(r, r * 1.8, n), 'piana', 3)


# ── brama ──────────────────────────────────────────────────────────────────────────────────────────────────────────
def brama(lod):
    """Dwa smukłe łuki, które rozchodzą się u stóp i schodzą na szczycie; złota krawędź na grzbiecie, światło od spodu."""
    s = Siatka(lod); n = 37 if lod == 0 else 11; ob = [(-1, -.1), (-.62, .75), (0, 1), (.62, .75), (1, -.1), (.45, -1), (-.45, -1)] if lod == 0 else [(-1, 0), (0, 1), (1, 0), (0, -1)]
    for zn in (-1, 1):
        t = np.linspace(-.10, PI + .10, n); w = np.abs(np.cos(t)); P = np.stack([-4.55 * np.cos(t) * (1 - .05 * np.sin(t)), zn * (1.05 * w ** 1.6 + .03), 5.75 * np.sign(np.sin(t)) * np.abs(np.sin(t)) ** .82], 1)
        T = norm(np.gradient(P, axis=0)); B = np.tile(A(0, 1, 0), (n, 1)); N = norm(np.cross(T, B)); N *= np.sign((N * (P - A(0, 0, 1.0))).sum(1))[:, None]; sz = .17 + .30 * w ** 1.3; gr = .15 + .30 * w ** 1.4
        G = np.stack([P + B * (a * sz)[:, None] + N * (b * gr)[:, None] for a, b in ob], 1); s.siec(G, 'gladka', zv=True)
        if lod == 0:
            s.przekroj((P + N * (gr * .99)[:, None])[1:-1], [(-.045, -.02), (.045, -.02), (.045, .035), (-.045, .035)], 'zloto', gora=N[1:-1]); s.przekroj((P - N * (gr * .98)[:, None])[3:-3], [(-.05, -.03), (.05, -.03), (.05, .02), (-.05, .02)], 'linia', gora=N[3:-3])
    for x in (-4.6, 4.6):
        f = T2 * np.arange(20 if lod == 0 else 8) / (20 if lod == 0 else 8); o = np.stack([x + .85 * np.sign(np.cos(f)) * np.abs(np.cos(f)) ** .7, 1.75 * np.sign(np.sin(f)) * np.abs(np.sin(f)) ** .7], 1); s.slup(o, -.6, .42, 'biel', 'gladka', faza=.05 if lod == 0 else 0)
        if lod == 0: s.przekroj(np.column_stack([odsun(o, .03), np.full(len(o), .22)]), [(-.03, -.04), (.03, -.04), (.03, .04), (-.03, .04)], 'zloto', zamknieta=True)
    return s


# ── woda ───────────────────────────────────────────────────────────────────────────────────────────────────────────
def basen(s, o, h_rantu, z_wody, szer, siedzisko=True):
    """Niecka: rant z ławą dookoła, lustro z barwą od brzegu w głąb, linia światła nad wodą."""
    lod = s.lod; zew, wew = odsun(o, szer), np.asarray(o, float); c = wew.mean(0)
    s.pierscien(wew, zew, h_rantu, 'gladka', h=h_rantu + .1, hw=h_rantu - z_wody + .05)
    if lod == 0:
        a, b = odsun(o, szer + .015), odsun(o, szer - .10); s.pierscien(b, a, h_rantu + .015, 'zloto', h=.05)
        q = odsun(o, -.02); s.pierscien(odsun(o, -.09), q, h_rantu - .09, 'liniaT')
    else: s.pierscien(odsun(o, -.22), odsun(o, -.02), z_wody + .06, 'liniaT')          # z daleka nocą widać sam obrys wody
    pier = (1.0, .93, .80, .55, .25) if lod == 0 else (1.0, .7); barwy = A((.06, .32, .31), (.030, .22, .225), (.014, .125, .14), (.009, .080, .095), (.007, .062, .078)) if lod == 0 else A((.03, .20, .20), (.010, .085, .10)); n = len(wew); R = [np.column_stack([c + (wew - c) * q, np.full(n, z_wody)]) for q in pier]
    i = np.arange(n); j = (i + 1) % n; id4 = [0, 1, 2, 0, 2, 3]
    for k in range(len(R) - 1): Q = np.stack([R[k][i], R[k][j], R[k + 1][j], R[k + 1][i]], 1); C = np.stack([np.broadcast_to(barwy[k], (n, 3)), np.broadcast_to(barwy[k], (n, 3)), np.broadcast_to(barwy[k + 1], (n, 3)), np.broadcast_to(barwy[k + 1], (n, 3))], 1); s.kw(Q, 'woda', (0, 0, 1), barwa=C[:, id4].reshape(-1, 3))
    m = A(*c, z_wody); s.tr(np.stack([R[-1][i], R[-1][j], np.broadcast_to(m, (n, 3))], 1), 'woda', (0, 0, 1), barwa=np.broadcast_to(barwy[-1], (n * 3, 3)))


def lilie(s, x, y, r, ile, z, ziarno):
    L = los(ziarno); zaj = []
    for _ in range(ile * 6):
        if len(zaj) >= ile: break
        a, q, w = L.uniform(0, T2), r * math.sqrt(L.uniform()), L.uniform(.30, .62); p = (x + q * math.cos(a), y + q * math.sin(a))
        if all(math.hypot(p[0] - u[0], p[1] - u[1]) > w + u[2] + .05 for u in zaj):
            zaj.append((*p, w)); k = L.uniform(0, T2); o = [(p[0], p[1])] + [(p[0] + w * math.cos(k + f), p[1] + w * math.sin(k + f)) for f in np.linspace(.3, T2 - .3, 8)]
            c = A(.05, .15, .045) * L.uniform(.75, 1.35); P = np.column_stack([o, np.full(9, z + .015)]); s.tr([(P[0], P[i], P[i + 1]) for i in range(1, 8)], 'lisc', (0, 0, 1), barwa=tuple(c))
            if L.uniform() < .3:
                for f in range(5): b = k + f * T2 / 5; d = A(math.cos(b), math.sin(b), 0); e = A(-d[1], d[0], 0) * .07; m = P[0] + (0, 0, .03); s.tr([(m - e, m + e, m + d * .2 + (0, 0, .17)), (m + e, m - e, m + d * .2 + (0, 0, .17))], 'kwiat')


def trzciny(s, x, y, r, ile, z, ziarno):
    L = los(ziarno)
    for _ in range(ile):
        a, q = L.uniform(0, T2), r * math.sqrt(L.uniform()); p = A(x + q * math.cos(a), y + q * math.sin(a), z); h, k = L.uniform(.9, 1.9), L.uniform(0, T2); d = A(math.cos(k), math.sin(k), 0) * .045; w = A(L.uniform(-.3, .3), L.uniform(-.3, .3), h); c = tuple(A(.075, .16, .045) * L.uniform(.8, 1.3))
        s.tr([(p - d, p + d, p + w), (p + d, p - d, p + w)], 'lisc', barwa=c)


def zarys_stawu(rx, prom, n, wygiecie=0.0, k=.42, szer=1.0):
    """Dwa płaty zlane w jeden staw, lustrzane względem osi y, wygięte jak fasola."""
    f = lambda x, y: -math.log(math.exp(-(math.hypot(x - rx, y) - prom) * k) + math.exp(-(math.hypot(x + rx, y) - prom) * k)) / k
    o = []
    for a in T2 * np.arange(n) / n:
        lo, hi = 0.0, 90.0
        for _ in range(40): m = (lo + hi) / 2; lo, hi = (m, hi) if f(m * math.cos(a), m * math.sin(a)) < 0 else (lo, m)
        x, y = lo * math.cos(a), lo * math.sin(a); o.append((x * szer, y + wygiecie * ((x / (rx + prom)) ** 2 - .35)))
    return np.array(o)


def staw(lod):
    s = Siatka(lod); o = zarys_stawu(6.1, 8.7, 72 if lod == 0 else 28, 1.9, szer=1.16); basen(s, o, .50, .27, .62)
    if lod == 0:
        lilie(s, -11.2, 2.6, 3.6, 15, .27, 3); lilie(s, 13.2, -1.8, 2.3, 7, .27, 5); trzciny(s, -14.4, 5.6, 1.5, 40, .2, 7); trzciny(s, 14.2, 5.4, 1.3, 30, .2, 9); trzciny(s, -8.6, -7.4, 1.0, 20, .2, 11)
        with s.wstaw((9.6, 1.6, 0)):        # wodotrysk w prawym płacie
            s.toczona([(1.15, .2, 'gladka'), (1.05, .42, 'gladka'), (.8, .5, 'zloto'), (.72, .5, 'gladka2'), (.0, .46)], 20); wodotrysk(s, .62, 2.6, 1.5, 16, 2.4, .5, 5)
    return s


def staw_duzy(lod, lustro=1):
    """Duży staw z wyspą w lewym płacie; na wyspie staje altana, z brzegu prowadzi mostek (osobne modele). `lustro` −1 — wyspa w prawym,
    dla układu odbitego."""
    s = Siatka(lod); o = zarys_stawu(13.5, 17.0, 110 if lod == 0 else 40, 7.0, .2, 1.1); basen(s, o, .52, .27, .75)
    with s.wstaw((-12.0 * lustro, 1.0, 0)):
        s.toczona([(8.2, .1, 'gladka2'), (7.6, .5, 'gladka'), (7.1, .5, None)], 40 if lod == 0 else 16); s.plyta(kr(7.1, 40 if lod == 0 else 16), .47, 'trawa')
    if lod == 0:
        for x, y, r, i, z in ((-24, 6, 5, 20, 21), (24, -4, 5, 20, 22), (10, -9, 3, 9, 23)): lilie(s, x * lustro, y, r, i, .27, z)
        for x, y, r, i, z in ((-27, 13, 2, 60, 31), (27, 13, 2, 60, 32), (4, 11, 1.6, 40, 33), (-15, -16, 1.6, 40, 34), (19, -15.5, 1.4, 30, 35)): trzciny(s, x * lustro, y, r, i, .2, z)
        with s.wstaw((17 * lustro, 3, 0)):
            s.toczona([(2.1, .2, 'gladka'), (1.9, .5, 'gladka'), (1.5, .6, 'zloto'), (1.4, .6, 'gladka2'), (.0, .5)], 28); wodotrysk(s, 1.2, 5.4, 3.3, 24, 7.2, .6, 9, 1.7)
    return s


def mostek(lod):
    """Kładka wzdłuż osi x, 17 m: łuk z ceramiki, pomost z desek, złota poręcz i światło pod nią."""
    s = Siatka(lod); n = 19 if lod == 0 else 7; t = np.linspace(-1, 1, n); x = 8.6 * t; z = .22 + 1.45 * (1 - t * t) * (1 - .12 * t * t); P = np.stack([x, 0 * x, z], 1); w = 1.3
    gr = .16 + .42 * np.abs(t) ** 1.5
    for a, b, zz0, zz1, m in ((-w - .16, -w, .10, .10, 'gladka'), (w, w + .16, .10, .10, 'gladka')): s.siec(np.stack([np.stack([x, 0 * x + a, z + zz0], 1), np.stack([x, 0 * x + b, z + zz1], 1)], 1), m, odwroc=False, gladko=False)
    s.siec(np.stack([np.stack([x, 0 * x - w, z + .05], 1), np.stack([x, 0 * x + w, z + .05], 1)], 1), 'drewno', gladko=False)
    for zn in (-1, 1): s.siec(np.stack([np.stack([x, 0 * x + zn * w, z + .05], 1), np.stack([x, 0 * x + zn * w, z + .10], 1)], 1), 'gladka', odwroc=zn < 0, gladko=False)
    for zn in (-1, 1):
        y = zn * (w + .16); s.siec(np.stack([np.stack([x, 0 * x + y, z - gr], 1), np.stack([x, 0 * x + y, z + .10], 1)], 1), 'gladka', odwroc=zn > 0, gladko=False)
        y = zn * (w + .06)
        if lod == 0:
            Q = np.stack([x, 0 * x + y, z + 1.02], 1); s.przekroj(Q, [(-.05, -.03), (.05, -.03), (.05, .035), (-.05, .035)], ['linia', 'zloto', 'zloto', 'zloto'], konce=True)
            for i in range(0, n, 2): s.pudlo(x[i], y, z[i] + .05, .07, .05, .96, 'gladka')
            for d in (.35, .66): s.rura(np.stack([x, 0 * x + y, z + d], 1), .014, 'grafit', 3)
        else: [s.siec(np.stack([np.stack([x, 0 * x + y, z + .9], 1), np.stack([x, 0 * x + y, z + 1.05], 1)], 1), 'zloto', odwroc=o_, gladko=False) for o_ in (False, True)]
    s.siec(np.stack([np.stack([x, 0 * x - w - .16, z - gr], 1), np.stack([x, 0 * x + w + .16, z - gr], 1)], 1), 'gladka2', odwroc=True, gladko=False)
    for zn in (-1, 1): s.pudlo(zn * 8.75, 0, -.6, 1.0, 3.3, .83, 'biel', faza=.05)
    return s


def kanal(lod):
    """Długie lustro wody na osi ogrodu: rant, sześć par łuków wody nad taflą, niski próg światła."""
    s = Siatka(lod); w, d, r = 2.3, 9.0, .7; o = []
    for cx, cy, a0 in ((w - r, -d + r, -PI / 2), (w - r, d - r, 0), (-w + r, d - r, PI / 2), (-w + r, -d + r, PI)): o += [(cx + r * math.cos(a), cy + r * math.sin(a)) for a in np.linspace(a0, a0 + PI / 2, 5 if lod == 0 else 2)]
    basen(s, np.array(o), .46, .27, .45)
    if lod == 0:
        for y in np.linspace(-7.2, 7.2, 7):
            for zn in (-1, 1): struga(s, (zn * 2.35, y, .5), (zn * .35, y, .27), 1.0, 6, .035); s.pudlo(zn * 2.42, y, .46, .12, .12, .09, 'zloto')
        lilie(s, 0, -3.6, 1.2, 4, .27, 41); lilie(s, 0, 3.6, 1.2, 4, .27, 42)
    return s


# ── altana, pergola, kawiarnia ─────────────────────────────────────────────────────────────────────────────────────
def altana(lod):
    """Łupina o pięciu płatkach na pięciu nogach, ze świetlikiem w złotej obręczy; w środku ława dookoła."""
    s = Siatka(lod); nu, nv = (50, 7) if lod == 0 else (15, 3); f = T2 * np.arange(nu) / nu; plat = .5 + .5 * np.cos(5 * f); R = 3.75 + 1.05 * plat ** .8; brzeg = 2.72 + .62 * plat ** 1.4; v = np.linspace(0, 1, nv); r0, h0 = .62, 4.35
    r = r0 + (R[:, None] - r0) * v[None]; h = brzeg[:, None] + (h0 - brzeg[:, None]) * (1 - v[None] ** 2.1) ** .9
    G = np.stack([r * np.cos(f)[:, None], r * np.sin(f)[:, None], h], -1); s.siec(G, 'gladka', zu=True, odwroc=True)
    if lod == 0:
        D = G.copy(); D[..., 2] -= .10 + .05 * (1 - v)[None]; s.siec(D, 'gladka2', zu=True)
        s.siec(np.stack([D[:, -1], G[:, -1]], 1), 'zloto', zu=True)
        for i in range(0, nu, 10): s.przekroj(G[i, 1:] + A(0, 0, .02), [(-.035, -.02), (.035, -.02), (.035, .025), (-.035, .025)], 'zloto')
        s.toczona([(.60, 4.12, 'zloto'), (.70, 4.12, 'zloto'), (.70, 4.44, 'zloto'), (.60, 4.44, 'zloto'), (.60, 4.12)], 25); E = .93 * D[:, -1] + .07 * D[:, 0]; E[:, 2] = D[:, -1, 2] + .03; s.przekroj(E, [(-.04, -.05), (.04, -.05), (.04, .02), (-.04, .02)], ['linia', 'linia', None, 'linia'], zamknieta=True)
    else: s.siec(np.stack([G[:, -1] * (.985, .985, 1) - (0, 0, .16), G[:, -1]], 1), 'linia', zu=True)
    for i in range(5):
        a = PI / 5 + T2 * i / 5; c, q = math.cos(a), math.sin(a); n = 6 if lod == 0 else 2; t = np.linspace(0, 1, n); rr = 3.35 + .55 * (2 * t - 1) ** 2 - .47 * t; P = np.stack([rr * c, rr * q, -.4 + 3.36 * t], 1); s.rura(P, .10 + .10 * (2 * t - 1) ** 2, 'gladka', 6 if lod == 0 else 3)
        if lod == 0 and i: lawa(s, 2.75, a + .16, a + T2 / 5 - .16, .66, 6)          # jedno przęsło zostaje wejściem
    return s


def pergola(lod):
    """Pół pierścienia (promień 6,4 m) w dwóch odcinkach: jeden rząd smukłych słupów, żebra wygięte jak fala, listwy na górze."""
    s = Siatka(lod); r1 = 7.35
    for a0, a1 in ((math.radians(14), math.radians(76)), (math.radians(104), math.radians(166))):
        m = 6; F = np.linspace(a0, a1, m)
        for a in F:
            c, q = math.cos(a), math.sin(a); n = 9 if lod == 0 else 4; t = np.linspace(0, 1, n); rr = np.where(t < .55, r1 + .25 * np.sin(PI * t / .55), 0); z = np.where(t < .55, -.5 + 3.35 * t / .55, 0); k = t >= .55; u = (t[k] - .55) / .45; rr[k] = r1 - 2.15 * u ** .9; z[k] = 2.85 + .42 * np.sin(PI * u * .9)
            P = np.stack([rr * c, rr * q, z], 1); s.przekroj(P, [(-.055, -.11), (.055, -.11), (.055, .11), (-.055, .11)], 'gladka', gora=A(-q, c, 0))
        g = np.linspace(a0 - .04, a1 + .04, 13 if lod == 0 else 5)
        for j, (rr, z) in enumerate(((7.0, 3.10), (6.6, 3.24), (6.2, 3.30), (5.8, 3.30), (5.4, 3.22)) if lod == 0 else ((6.8, 3.18), (5.9, 3.30))): s.przekroj(np.stack([rr * np.cos(g), rr * np.sin(g), np.full(len(g), z)], 1), [(-.09, 0), (.09, 0), (.09, .05), (-.09, .05)] if lod == 0 else [(-.3, 0), (.3, 0), (.3, .04), (-.3, .04)], 'drewno', konce=lod == 0)
        if lod == 0:
            s.przekroj(np.stack([r1 * np.cos(g), r1 * np.sin(g), np.full(len(g), 2.93)], 1), [(-.06, -.05), (.06, -.05), (.06, .06), (-.06, .06)], ['linia', 'zloto', 'zloto', 'zloto']); lawa(s, 6.75, a0 + .05, a1 - .05, .68, 9, .46)
        # pnącze na listwach: kępy liści, które przelewają się przez brzeg, z drobnym różowym kwieciem
        L = los(int(a0 * 100)); kepy = [(a0 + (a1 - a0) * (i + .5 + L.uniform(-.3, .3)) / 7, 5.5 + 1.75 * L.uniform(), L.uniform(.55, .95)) for i in range(7)]
        for a, rr, R in kepy:
            c = A(rr * math.cos(a), rr * math.sin(a), 3.30)
            if lod: o = [c + A(R * math.cos(f), R * math.sin(f), .02) for f in np.arange(6) * T2 / 6]; s.tr([(c + (0, 0, .30), o[j], o[(j + 1) % 6]) for j in range(6)], 'lisc', barwa=(.050, .118, .036)); continue
            n = int(88 * R * R) + 22; k = np.arange(n); m8 = np.arange(8) * T2 / 8; r8 = R * L.uniform(.70, .95, 8); o = c + np.stack([r8 * np.cos(m8), r8 * np.sin(m8), np.full(8, .02)], 1); s.tr([(c + (0, 0, .24), o[j], o[(j + 1) % 8]) for j in range(8)], 'lisc', barwa=(.020, .052, .016)); q = np.sqrt((k + .5) / n); f = k * 2.39996; P = c + np.stack([R * q * np.cos(f), R * q * np.sin(f), .30 * (1 - q ** 2) + L.uniform(-.04, .07, n) - .22 * np.maximum(q - .85, 0) / .15], 1); N = norm(np.stack([q * np.cos(f) * .9, q * np.sin(f) * .9, np.ones(n)], 1)); _romby(s, P, N, L, (.016, .046, .014), (.075, .175, .045), .27, 1 - q * .6)
            for i in range(int(11 * R * R) + 3): b, q = i * 2.4 + a * 9, math.sqrt(L.uniform()); _plat(s, c + A(R * q * math.cos(b), R * q * math.sin(b), .36 * (1 - q * q) + .06), norm(A(q * math.cos(b) * .5, q * math.sin(b) * .5, 1)), L.uniform(.055, .10), (.80, .36, .47), L)
    return s


def zaokr(w, d, r, n=5):
    """Prostokąt z zaokrąglonymi rogami: półwymiary w, d."""
    o = []
    for cx, cy, a0 in ((w - r, -d + r, -PI / 2), (w - r, d - r, 0), (-w + r, d - r, PI / 2), (-w + r, -d + r, PI)): o += [(cx + r * math.cos(a), cy + r * math.sin(a)) for a in np.linspace(a0, a0 + PI / 2, n)]
    return np.array(o)


def krzaczki(s, obrys, z, ile, ziarno, kwiaty=.35):
    """Kępki zieleni i kwiatów rozsypane w obrysie wypukłym (donice, ogród na dachu)."""
    o = np.asarray(obrys, float); L = los(ziarno); n = 0; mn, mx = o.min(0), o.max(0); q = np.roll(o, -1, 0)
    for _ in range(ile * 12):
        if n >= ile: break
        p = L.uniform(mn, mx)
        if (((q[:, 0] - o[:, 0]) * (p[1] - o[:, 1]) - (q[:, 1] - o[:, 1]) * (p[0] - o[:, 0])) < .02).any(): continue
        n += 1; r, h = L.uniform(.22, .38), L.uniform(.24, .5); t = L.uniform(.8, 1.3); ciemna, jasna = tuple(A(.016, .045, .013) * t), tuple(A(.080, .180, .045) * t)
        with s.wstaw((0, 0, z - .02)):
            _kopula(s, *p, r * .9, h * .9, L, ciemna, tuple(.6 * A(*jasna)), 5, 2); _liscie(s, *p, r, h, 13, L, ciemna, jasna, .15)
            if L.uniform() < kwiaty:
                c = ((.80, .74, .60), (.78, .34, .46), (.42, .20, .62))[int(L.uniform() * 2.999)]
                for i in range(6): d = norm(A(*L.normal(size=2), 1.1)); _plat(s, A(*p, 0) + d * A(r, r, h) * 1.05, norm(d / A(r, r, h)), .055, c, L)


BARWY_KWIATOW = (((.72, .05, .50), (.34, .10, .72)), ((.10, .55, .70), (.82, .86, .86)), ((.86, .60, .05), (.86, .28, .04)), ((.72, .05, .06), (.86, .36, .50)))
def kwiaty(motyw):
    """Kępa kwiatów o średnicy 1,9 m na rabatę; cztery zestawy barw jak we wzorze gruntu."""
    def f(lod):
        s = Siatka(lod); L = los(60 + motyw); B = BARWY_KWIATOW[motyw]
        for i in range(30 if lod == 0 else 5):
            a, r = i * 2.39996, .92 * math.sqrt((i + .5) / (30 if lod == 0 else 5)); p = A(r * math.cos(a), r * math.sin(a), .16); h = L.uniform(.26, .58) * (1.15 - .4 * r); k = L.uniform(0, T2); c = B[int(L.uniform() > .6)]; z = tuple(A(.045, .12, .035) * L.uniform(.8, 1.5))
            if lod: g = p + (0, 0, .42); o = [p + A(.42 * math.cos(k + f_), .42 * math.sin(k + f_), 0) for f_ in np.arange(3) * T2 / 3]; s.tr([(o[j], o[(j + 1) % 3], g) for j in range(3)], 'kwiat', barwa=tuple(.6 * A(*c) + .4 * A(*z))); continue
            for j in range(3): b = k + j * T2 / 3; d = A(math.cos(b), math.sin(b), 0); e = A(-d[1], d[0], 0) * .055; s.tr([(p - e, p + e, p + d * .17 + (0, 0, h * .8)), (p + e, p - e, p + d * .17 + (0, 0, h * .8))], 'lisc', barwa=z)
            g = p + (0, 0, h); R = L.uniform(.07, .115); o = [g + A(R * math.cos(k + f_), R * math.sin(k + f_), .035) for f_ in np.arange(5) * T2 / 5]; s.tr([(g, o[j], o[(j + 1) % 5]) for j in range(5)], 'kwiat', (0, 0, 1), barwa=c); s.tr([(g + (0, 0, .02), g + (.03, 0, .06), g + (0, .03, .06))], 'miod')
        return s
    f.__doc__ = 'Kępa kwiatów na rabatę, zestaw barw %d.' % motyw; return f


# ── krzewy ─────────────────────────────────────────────────────────────────────────────────────────────────────────
def _kopula(s, x, y, R, H, L, ciemna, jasna, seg, pier):
    """Rdzeń krzewu: gładka, lekko pofałdowana kopuła, żeby spod liści nie prześwitywała ziemia."""
    f = L.uniform(0, T2, 3); K = []
    for j in range(pier + 1):
        th = j / pier * 1.72; a = T2 * (np.arange(seg) + .5 * (j % 2)) / seg; r = R * math.sin(th) * (1 + .09 * np.sin(2 * a + f[0]) + .07 * np.sin(3 * a + f[1]))
        K.append(np.stack([x + r * np.cos(a), y + r * np.sin(a), np.full(seg, H * math.cos(th) * (1 + .05 * math.sin(th * 3 + f[2])))], 1))
    K = np.array(K); N = norm((K - A(x, y, 0)) / A(R, R, H) ** 2 + (0, 0, .02)); w = np.clip(K[..., 2:3] / H, 0, 1); B = A(*ciemna) * (1 - w) + A(*jasna) * w
    i = np.arange(seg); m = (i + 1) % seg; o = [0, 1, 2, 0, 2, 3]
    for j in range(pier):
        q = lambda T: np.stack([T[j][i], T[j + 1][i], T[j + 1][m], T[j][m]], 1)[:, o].reshape(-1, 3)
        s.tr(q(K), 'lisc', q(N), barwa=q(B))


def _liscie(s, x, y, R, H, n, L, ciemna, jasna, dl):
    """Powłoka z liści: romby zagięte wzdłuż nerwu, sterczące na zewnątrz; cieniowane jak kopuła, więc krzew jest miękki."""
    k = np.arange(n); c = 1 - (k + .5) / n * .97; a = k * 2.39996 + L.uniform(0, T2); r = np.sqrt(1 - c * c); D = np.stack([r * np.cos(a), r * np.sin(a), c], 1)
    _romby(s, A(x, y, 0) + D * A(R, R, H) * L.uniform(.90, 1.07, (n, 1)), norm(D / A(R, R, H)), L, ciemna, jasna, dl, D[:, 2] * .75 + .25)


def _romby(s, P, N, L, ciemna, jasna, dl, jasnosc):
    """Liście w punktach P (n, 3) z normalną gałęzi N: romb zagięty wzdłuż nerwu; `jasnosc` 0…1 — od barwy ciemnej do jasnej."""
    n = len(P); los_ = norm(L.normal(size=(n, 3))); S = norm(los_ - N * (los_ * N).sum(1)[:, None]); T_ = norm(S + N * L.uniform(.15, .75, (n, 1)) + (0, 0, .25)); B = norm(np.cross(N, T_)); l = (dl * L.uniform(.75, 1.3, n))[:, None]; w = l * .30
    U = norm(np.cross(T_, B)); U *= np.sign((U * N).sum(1))[:, None]; M = P + T_ * l * .5
    G = np.stack([P, M + B * w + U * l * .07, P + T_ * l, M - B * w + U * l * .07], 1); odw = (np.cross(G[:, 1] - G[:, 0], G[:, 2] - G[:, 0]) * N).sum(1) < 0; G[odw] = G[odw][:, [0, 3, 2, 1]]
    q = np.clip(np.asarray(jasnosc)[:, None], 0, 1) * L.uniform(.55, 1.25, (n, 1)); C = (A(*ciemna) * (1 - np.clip(q, 0, 1)) + A(*jasna) * np.clip(q, 0, 1)) * L.uniform(.8, 1.22, (n, 1)) * (1 + (L.uniform(-.12, .12, (n, 1)) * A(1, 0, -1)))
    NN = norm(N * .8 + U * .35 + (0, 0, .15)); s.kw(G, 'lisc', np.repeat(NN[:, None], 4, 1), barwa=np.repeat(C, 6, 0))


def _kisc(s, p, n, r, barwa, L, seg=6):
    """Kulisty kwiatostan: dwa pierścienie płatków."""
    b = norm(np.cross(n, A(.3, .9, .2))); d = np.cross(n, b); a = T2 * np.arange(seg) / seg + L.uniform(0, T2); g = lambda q, h, f=0: p + (np.cos(a + f)[:, None] * b + np.sin(a + f)[:, None] * d) * q * r + n * h * r
    D, E, S = g(.98, .05), g(.72, .62, T2 / 2 / seg), p + n * r * .98; j = (np.arange(seg) + 1) % seg; X = np.concatenate([np.stack([D, D[j], E], 1), np.stack([D[j], E[j], E], 1), np.stack([E, E[j], np.broadcast_to(S, E.shape)], 1)])
    N = norm(X - p + n * r * .1); s.tr(X, 'kwiat', N, barwa=np.repeat(A(*barwa) * L.uniform(.78, 1.12, (len(X), 1)), 3, 0))


KRZEWY = (   # (opis, [(x, y, R, H)…], liść ciemny, liść jasny, długość liścia, kwiaty)
    ('Tawuły: świeża zieleń z drobnymi białymi kwiatami', [(-.62, .12, .86, 1.12), (.62, .42, .72, .90), (.30, -.62, .64, .66)], (.016, .045, .012), (.105, .215, .045), .24, 'drobne'),
    ('Hortensje: duże kremowe, różowe i niebieskie kule', [(-.55, -.05, .92, 1.0), (.72, .18, .80, .84)], (.014, .042, .016), (.060, .150, .050), .30, 'kule'),
    ('Różaneczniki: ciemny liść, kwiaty w różu i fiolecie', [(.05, .22, 1.02, 1.42), (-.95, -.42, .58, .74), (.92, -.46, .62, .80)], (.010, .030, .014), (.040, .105, .038), .27, 'kiscie'),
    ('Trawy ozdobne ze złotymi pióropuszami i niski krzew', [(.88, -.35, .50, .46)], (.018, .046, .014), (.090, .180, .050), .20, 'trawy'),
    ('Mały okrągły krzew na skwer i między drzewa', [(0, 0, .62, .78)], (.016, .045, .013), (.085, .190, .045), .20, 'drobne'),
)


def krzewy(typ):
    def f(lod):
        s = Siatka(lod); L = los(140 + typ); _, K, ciemna, jasna, dl, kw = KRZEWY[typ]
        for x, y, R, H in K:
            _kopula(s, x, y, R * (.90 if lod == 0 else 1.0), H * (.90 if lod == 0 else 1.0), L, ciemna, tuple(.62 * A(*jasna) + .38 * A(*ciemna)) if lod == 0 else tuple(.8 * A(*jasna) + .2 * A(*ciemna)), 9 if lod == 0 else 7, 3 if lod == 0 else 2)
            if lod == 0: _liscie(s, x, y, R, H, int(150 * R * (R + H) / 2) + 26, L, ciemna, jasna, dl)
            n = int({'drobne': 46, 'kule': 15, 'kiscie': 15, 'trawy': 10}[kw] * R * R * (1 if lod == 0 else .5)) + 3
            for i in range(n):
                c = 1 - (i + .5) / n * (.85 if kw != 'kule' else .72); a = i * 2.39996 + L.uniform(0, 1.2); r = math.sqrt(1 - c * c); d = A(r * math.cos(a), r * math.sin(a), c); p = A(x, y, 0) + d * A(R, R, H) * 1.02; q = norm(d / A(R, R, H))
                if kw in ('drobne', 'trawy'):
                    if lod and i % 2: continue
                    _plat(s, p, q, L.uniform(.045, .085) * (1 if lod == 0 else 2.0), (.80, .76, .66) if kw == 'drobne' else (.62, .30, .50), L)
                else:
                    B = ((.80, .74, .60), (.74, .36, .47), (.30, .38, .74)) if kw == 'kule' else ((.62, .10, .34), (.40, .12, .56), (.78, .34, .54)); b = B[int(L.uniform() * 2.999)]
                    if lod: _plat(s, p, q, .19, b, L)
                    else: _kisc(s, p, q, L.uniform(.13, .19) if kw == 'kule' else L.uniform(.10, .15), b, L, 6 if kw == 'kule' else 5)
        if kw == 'trawy':
            for x, y, h, ile in ((-.62, .22, 1.55, 30), (.42, .52, 1.25, 24), (-.10, -.66, .95, 20)):
                if lod: ile = 7
                for i in range(ile):
                    a = i * 2.39996; u = A(math.cos(a), math.sin(a), 0); e = A(-u[1], u[0], 0) * (.022 if lod == 0 else .07); hh = h * L.uniform(.72, 1.05); w = h * L.uniform(.25, .52); p = A(x, y, 0) + u * L.uniform(.02, .14); z = tuple(A(.085, .155, .045) * L.uniform(.7, 1.35)); m = p + u * w * .38 + (0, 0, hh * .78); g = p + u * w + (0, 0, hh * (.86 if i % 3 else 1.02))
                    for zn in (1, -1): v = e * zn; s.tr([(p - v, p + v, m + v * .8), (p - v, m + v * .8, m - v * .8), (m - v * .8, m + v * .8, g)], 'lisc', norm(u * .5 + (0, 0, .8)), barwa=z)
                    if i % 3 == 0:       # pióropusz
                        t = norm(g - m); k = e / np.linalg.norm(e) * (.05 if lod == 0 else .09); o = g + t * .34 * h
                        for zn in (1, -1): v = k * zn; s.tr([(g - t * .06, g + v + t * .12, o), (g - t * .06, o, g - v + t * .12)], 'kwiat', norm(u * .4 + (0, 0, .9)), barwa=(.74, .56, .30))
        return s
    f.__doc__ = KRZEWY[typ][0] + '.'; return f


def _plat(s, p, n, r, barwa, L):
    """Drobny kwiat albo plama kwiatów z daleka: kwadrat na liściach."""
    b = norm(np.cross(n, L.normal(size=3))); d = np.cross(n, b); o = p + n * .03; s.kw([(o - b * r, o - d * r, o + b * r, o + d * r)] if np.dot(np.cross(b, d), n) > 0 else [(o - b * r, o + d * r, o + b * r, o - d * r)], 'kwiat', tuple(n), barwa=tuple(A(*barwa) * L.uniform(.85, 1.1)))


def parasol(s, x, y, kolor, r=1.35, h=2.5):
    with s.wstaw((x, y, .24)):
        n = 8; o = kr(r, n, PI / 8); s.tr([(A(*o[i], h - .32), A(*o[(i + 1) % n], h - .32), A(0, 0, h)) for i in range(n)], kolor); s.tr([(A(*o[(i + 1) % n], h - .34), A(*o[i], h - .34), A(0, 0, h - .06)) for i in range(n)], 'gladka2'); s.rura([(0, 0, 0), (0, 0, h)], .035, 'gladka', 4); s.toczona([(.42, .70, 'gladka'), (.42, .75, 'gladka'), (0, .75)], 10)
        for i in range(3): a = .6 + T2 * i / 3; s.pudlo(.85 * math.cos(a), .85 * math.sin(a), 0, .36, .36, .45, 'drewno', kat=a)


def kawiarnia(lod):
    """Pawilon pod dachem jak liść: szkło od frontu i z boków, bar w środku tylko światłem, taras z parasolami."""
    s = Siatka(lod); n = 5 if lod == 0 else 2; ob = zaokr(4.9, 2.35, 1.1, n); yb = 1.9
    with s.wstaw((0, yb, 0)):
        s.slup(zaokr(5.4, 2.8, 1.2, n), -.6, .30, 'biel', 'plyty')
        m = len(ob); z0, z1 = .30, 3.35; i = np.arange(m); j = (i + 1) % m
        for k in range(m):
            a, b = ob[k], ob[(k + 1) % m]; L = np.linalg.norm(b - a); tyl = (a[1] + b[1]) / 2 > 1.6
            if L < 1.2 or tyl: s.kw([[(*a, z0), (*b, z0), (*b, z1), (*a, z1)]], 'biel' if tyl else 'gladka'); continue
            c = max(1, round(L / 2.3)); q = [a + (b - a) * u for u in np.linspace(0, 1, c + 1)]
            for u in range(c):
                d = 1.05; drz = abs((a[1] + b[1]) / 2 + 2.35) < .1 and u == c // 2; s.tafla([[(*q[u], z0), (*q[u + 1], z0), (*q[u + 1], z1 - .3), (*q[u], z1 - .3)]], 'drzwi' if drz else 'okno', d)
            s.kw([[(*a, z1 - .3), (*b, z1 - .3), (*b, z1), (*a, z1)]], 'grafit')
        # dach: liść z podgiętym brzegiem, wystaje nad taras
        R = zaokr(7.0, 4.1, 2.6, 9 if lod == 0 else 3); nr = len(R); y0 = -1.15; W = lambda q, z: np.column_stack([R[:, 0] * q, R[:, 1] * q + y0, np.full(nr, z) + .30 * (R[:, 0] * q / 7) ** 2 * (q > .3)])
        s.siec(np.stack([W(1.0, 3.52), W(.97, 3.70), W(.6, 3.86), W(.0, 3.92)], 1), 'gladka', zu=True)
        s.siec(np.stack([W(1.0, 3.52), W(.90, 3.40), W(.0, 3.36)], 1), 'gladka2', zu=True, odwroc=True)
        if lod == 0:
            s.siec(np.stack([W(1.004, 3.50), W(1.004, 3.57)], 1), 'zloto', zu=True); s.przekroj(W(.955, 3.43), [(-.05, -.05), (.05, -.05), (.05, .02), (-.05, .02)], ['linia', 'linia', None, 'linia'], zamknieta=True)
            o = zaokr(3.3, 1.55, 1.2, 6) + (-2.1, -1.0); s.plyta(o, 4.02, 'trawa', h=.35, mat_bok='gladka'); s.pierscien(o, odsun(o, .16), 4.10, 'gladka', h=.4)
            krzaczki(s, o, 4.02, 26, 5)
            for x in (3.0, 5.0): s.pudlo(x, -.9, 3.80 + .010 * x * x, 1.5, 3.0, .16, 'gladka'); s.tafla([[(x - .65, -2.3, 3.97 + .010 * x * x), (x + .65, -2.3, 3.97 + .010 * x * x), (x + .65, .5, 3.97 + .010 * x * x), (x - .65, .5, 3.97 + .010 * x * x)]], 'szkloHali', .7)
            for x in (-6.1, 6.1): s.rura([(x, -4.3, -.4), (x * .985, -4.2, 1.6), (x, -4.05, 3.72)], [.11, .07, .10], 'gladka', 6)
    if lod == 0:
        with s.wstaw((0, yb, 0)):
            for zn in (-1, 1):                 # drewniane lamele na zaokrąglonych narożnikach frontu
                for a in np.linspace(-.05, PI / 2 + .05, 9): f = -PI / 2 + a if zn > 0 else -PI / 2 - a; x, y = zn * 3.8 + 1.16 * math.cos(f), -1.25 + 1.16 * math.sin(f); s.pudlo(x, y, .3, .10, .07, 3.05, 'drewno', kat=f)
            s.pudlo(0, -3.0, -.4, 4.4, .55, .62, 'plyty')
        for x in (-6.4, 6.4): s.pudlo(x, -2.0, .15, .7, 3.4, .55, 'gladka', faza=.06); krzaczki(s, [(x - .25, -3.6), (x + .25, -3.6), (x + .25, -.4), (x - .25, -.4)], .68, 9, 7 + int(x > 0))
        for k, (x, y) in enumerate(((-4.6, -4.1), (-1.7, -3.3), (1.7, -4.3), (4.7, -3.4))): parasol(s, x, y, ('turkus2', 'gladka', 'turkus2', 'gladka')[k])
    return s


def zabawa(lod):
    """Plac zabaw jak rzeźba: dwa białe kamienie do wspinania, wieżyczka z płatkami, trzy zjeżdżalnie, most linowy."""
    s = Siatka(lod); n = 24 if lod == 0 else 10
    def kamien(x, y, r, h, a=1.0):
        with s.wstaw((x, y, 0)):
            pr = [(r * 1.0, -.9, 'gladka'), (r * 1.0, .1, 'gladka')] + [(r * math.cos(t) ** .75, h * math.sin(t), 'gladka') for t in np.linspace(.18, PI / 2 - .32, 5 if lod == 0 else 2)] + [(0, h * .99)]; s.toczona(pr, n, a=a, prog=80)
            if lod == 0:
                for i in range(7): b = .5 + T2 * i / 7; q = .52; s.pudlo(r * a * math.cos(b) * math.cos(q) ** .75, r * math.sin(b) * math.cos(q) ** .75, h * math.sin(q) - .06, .22, .22, .16, ('koral', 'miod', 'turkus2')[i % 3], kat=b)
    kamien(-2.7, .8, 2.7, 2.5, 1.15); kamien(3.6, 1.6, 1.8, 1.6, 1.2)
    with s.wstaw((.6, -.6, 0)):              # wieżyczka
        s.toczona([(.95, 2.25, 'gladka'), (1.15, 2.35, 'gladka'), (1.15, 2.5, 'miod'), (0, 2.5)], n)
        for i in range(4): a = PI / 4 + i * PI / 2; s.rura([(.92 * math.cos(a), .92 * math.sin(a), -.9), (.92 * math.cos(a), .92 * math.sin(a), 4.05)], .06, 'gladka', 5 if lod == 0 else 3)
        if lod == 0: s.toczona([(1.08, 3.05, 'turkus2'), (1.10, 3.05, 'turkus2'), (1.10, 3.2, 'turkus2'), (1.08, 3.2, 'turkus2'), (1.08, 3.05)], n); s.toczona([(1.1, 2.62, 'turkus2'), (1.1, 2.72, 'turkus2'), (1.06, 2.72, 'turkus2'), (1.06, 2.62)], n)
        m = 6; f = T2 * np.arange(m * 4) / (m * 4); R = 1.35 + .35 * np.cos(m * f); G = np.stack([np.stack([R * q * np.cos(f), R * q * np.sin(f), 4.05 + .9 * (1 - q ** 1.7) + .16 * np.cos(m * f) * q], 1) for q in ((1, .7, .35, 0) if lod == 0 else (1, 0))], 1); s.siec(G, 'koral', zu=True); s.siec(G[:, [0, -1]] - A(0, 0, .05), 'gladka2', zu=True, odwroc=True); s.siec(np.stack([G[:, 0] - A(0, 0, .05), G[:, 0]], 1), 'koral', zu=True)
    def zjezdzalnia(P, mat, w=.36):
        s.przekroj(krzywa(P, 14 if lod == 0 else 5), [(-w, .30), (-w * .72, -.10), (w * .72, -.10), (w, .30), (w * .86, .30), (w * .62, .07), (-w * .62, .07), (-w * .86, .30)] if lod == 0 else [(-w, .3), (-w, 0), (w, 0), (w, .3)], mat, gora=(0, 0, 1))
    zjezdzalnia([(1.5, -1.3, 2.45), (2.6, -2.2, 2.0), (3.9, -2.5, 1.2), (4.9, -1.8, .55), (5.4, -.9, .32)], 'turkus2'); zjezdzalnia([(-.1, -1.4, 2.45), (-.6, -2.5, 1.9), (-1.2, -3.6, .8), (-1.5, -4.4, .32)], 'koral'); zjezdzalnia([(-4.2, .1, 2.0), (-5.2, -.8, 1.4), (-5.7, -1.9, .7), (-5.6, -2.9, .32)], 'miod')
    if lod == 0:
        P = luk3((-1.2, .3, 2.35), (-.2, -.2, 2.45), -.12, 6); s.przekroj(P, [(-.4, 0), (.4, 0), (.4, .06), (-.4, .06)], 'drewno')
        for zn in (-.42, .42): s.rura(P + A(-.4 * zn, .9 * zn, .75), .025, 'grafit', 3)
        # siatka linowa między wieżyczką a mniejszym kamieniem
        a0, a1 = A(1.3, .1, 2.6), A(2.7, 1.9, 1.35)
        for u in np.linspace(0, 1, 5): p = a0 + (a1 - a0) * u; s.rura([p, A(p[0] + .7 - .2 * u, p[1] - 1.1, .22)], .018, 'grafit', 3)
        for v in np.linspace(.15, .85, 4): q0, q1 = a0 * (1 - v) + A(2.0, -1.0, .22) * v, a1 * (1 - v) + A(3.2, .8, .22) * v; s.rura([q0, q1], .018, 'grafit', 3)
    return s


def oranzeria(lod):
    """Szklana sklepiona hala 26 × 12 m z białymi żebrami i portalem od frontu; nocą świeci cała."""
    s = Siatka(lod); L, w, hs, h = 12.2, 5.2, 2.6, 6.6; nx = 10; nk = 8 if lod == 0 else 4
    s.slup(zaokr(L + .7, w + .7, .9, 3 if lod == 0 else 2), -.7, .42, 'biel', 'plyty')
    kat = np.linspace(0, PI, nk + 1); pr = [(w, .42)] + [(w * math.cos(a) , hs + (h - hs) * math.sin(a) ** .9) for a in kat] + [(-w, .42)]; X = np.linspace(-L, L, nx + 1)
    for i in range(nx):
        for k in range(len(pr) - 1):
            (y0, z0), (y1, z1) = pr[k], pr[k + 1]; srodek = i in (4, 5) and k == len(pr) - 2
            if srodek: continue
            s.tafla([[(X[i + 1], y0, z0), (X[i], y0, z0), (X[i], y1, z1), (X[i + 1], y1, z1)]], 'szkloHali', 1.25)
    for zn in (-1, 1):                         # ściany szczytowe
        x = zn * L
        for k in range(len(pr) - 1):
            (y0, z0), (y1, z1) = pr[k], pr[k + 1]
            if abs(y0 - y1) < 1e-6: continue
            q = [(x, y0, .42), (x, y1, .42), (x, y1, z1), (x, y0, z0)]; s.tafla([q if zn < 0 else [q[1], q[0], q[3], q[2]]], 'szkloHali', 1.25)
    for i, x in enumerate(X):
        if lod and i % 5: continue
        P = [(x, y * 1.012, z * 1.006 + .02) for y, z in pr]; s.przekroj(P, [(-.10, -.05), (.10, -.05), (.10, .20), (-.10, .20)], ['gladka'] * 4 if i % 5 else ['gladka', 'gladka', 'zloto', 'gladka'], gora=norm(np.array([(0, y, z - 1.5) for x_, y, z in P])))
    s.pudlo(0, 0, h + .02, 2 * L + .3, .9, .28, 'gladka', faza=.05); s.przekroj([(-L, 0, h + .32), (L, 0, h + .32)], [(-.1, 0), (.1, 0), (.1, .07), (-.1, .07)], 'zloto') if lod == 0 else None
    # portal
    xb = X[6]; y = -w; s.pudlo(0, y - 1.1, .30, 2 * xb + .5, 3.0, 3.9, 'gladka', faza=.18); s.tafla([[(-xb + .35, y - 2.62, .42), (xb - .35, y - 2.62, .42), (xb - .35, y - 2.62, 3.5), (-xb + .35, y - 2.62, 3.5)]], 'drzwi', .95); s.pudlo(0, y - 2.75, 3.72, 2 * xb + 1.1, 1.0, .16, 'gladka'); s.pudlo(0, y - 3.262, 3.76, 2 * xb + 1.1, .03, .08, 'zloto')
    if lod == 0:
        for i in range(2): s.pudlo(0, y - 3.2 - .45 * i, -.3, 2 * xb + 1.6 + .8 * i, .6, .72 - .16 * i - .1, 'plyty')
    return s


# ── duży park ──────────────────────────────────────────────────────────────────────────────────────────────────────
def palmiarnia(lod):
    """Trzy szklane kopuły w rzędzie, środkowa najwyższa, na wspólnym cokole."""
    s = Siatka(lod); s.slup(zaokr(21.5, 9.6, 7, 6 if lod == 0 else 3), -.8, .5, 'biel', 'plyty')
    for x, r, h in ((-12.6, 7.6, 8.6), (0, 10.2, 13.5), (12.6, 7.6, 8.6)): kopula(s, x, 0, .5, r, h, 24 if r > 9 else 20, 6 if r > 9 else 5)
    s.pudlo(0, -11.0, .2, 7.2, 4.4, 4.4, 'gladka', faza=.25); s.tafla([[(-2.9, -13.22, .5), (2.9, -13.22, .5), (2.9, -13.22, 3.9), (-2.9, -13.22, 3.9)]], 'drzwi', 1.0); s.pudlo(0, -13.4, 4.2, 8.4, 1.4, .2, 'gladka'); s.pudlo(0, -14.12, 4.26, 8.4, .03, .09, 'zloto')
    return s


def kopula(s, x, y, z, r, h, n, m):
    if s.lod: n, m = n // 2, 4
    hs = h * .22; pr = [(r, 0)] + [(r * math.cos(a) ** .9, hs + (h - hs) * math.sin(a)) for a in np.linspace(0, PI / 2 * .93, m)]; f = T2 * np.arange(n) / n
    with s.wstaw((x, y, z)):
        for k in range(len(pr) - 1):
            (r0, z0), (r1, z1) = pr[k], pr[k + 1]; p = lambda q, w, i: (q * math.cos(f[i % n]), q * math.sin(f[i % n]), w); s.tafla([[p(r0, z0, i), p(r0, z0, i + 1), p(r1, z1, i + 1), p(r1, z1, i)] for i in range(n)], 'szkloHali', 1.5)
        for i in range(0, n, 2 if s.lod == 0 else 4): P = [(q * 1.008 * math.cos(f[i]), q * 1.008 * math.sin(f[i]), w + .03) for q, w in pr]; s.przekroj(P, [(-.09, -.05), (.09, -.05), (.09, .17), (-.09, .17)], 'gladka', gora=norm(np.array(P) * (1, 1, .8)))
        for q, w in pr[1:-1:2] if s.lod == 0 else (): s.przekroj(np.column_stack([kr(q * 1.008, n), np.full(n, w)]), [(-.06, -.05), (.06, -.05), (.06, .09), (-.06, .09)], 'zloto' if w == pr[1][1] else 'gladka', zamknieta=True)
        q, w = pr[-1]; s.toczona([(q * 1.15, w - .15, 'gladka'), (q * 1.15, w + .15, 'zloto'), (q * .9, w + .45, 'gladka'), (0, w + .6)], n)


def amfiteatr(lod):
    """Scena pod muszlą i osiem rzędów siedzeń po łuku; rzędy rosną w stronę tyłu działki."""
    s = Siatka(lod); n = 25 if lod == 0 else 9; a0, a1 = math.radians(22), math.radians(158); yc = -9.0; f = np.linspace(a0, a1, n)
    for k in range(8 if lod == 0 else 4):
        st = 1 if lod == 0 else 2; r = 9.5 + 1.75 * k * st; h = .55 + .52 * k * st; P = np.stack([r * np.cos(f), yc + r * np.sin(f), np.full(n, h)], 1); g = 1.75 * st
        s.przekroj(P, [(-g, 0), (0, 0), (0, -.55 * st - (.3 if k == 0 else 0)), (-g, -.55 * st)][::-1], 'plyty', konce=True)
        if lod == 0: s.przekroj(P + A(0, 0, .16), [(-.55, -.12), (.0, -.12), (.0, 0), (-.55, 0)], 'drewno', konce=True)
    r = 9.5 + 14; h = .55 + .52 * 7; P = np.stack([r * np.cos(f), yc + r * np.sin(f), np.full(n, h)], 1); s.przekroj(P, [(-.5, -h - .8), (0, -h - .8), (0, .9), (-.5, .9)], ['gladka2', 'biel', 'gladka', 'gladka'], konce=True)
    with s.wstaw((0, yc - 2.0, 0)):
        o = kr(6.6, 40 if lod == 0 else 14, 0, 4.6); s.slup(o, -.5, .95, 'gladka', 'drewno')
        m, q = (17, 7) if lod == 0 else (7, 3); U = np.linspace(-.02, PI + .02, m); G = []
        for v in np.linspace(0, 1, q): w = 1 - .62 * v ** 1.6; G.append(np.stack([7.2 * w * np.cos(U), np.full(m, 1.4 - 5.4 * v), .9 + 7.6 * w * np.sin(U) * (1 - .15 * v)], 1))
        G = np.array(G); s.siec(G, 'gladka2'); s.siec(G + A(0, -.05, .14), 'gladka', odwroc=True); s.przekroj(G[0] + A(0, .02, .07), [(-.12, -.09), (.12, -.09), (.12, .10), (-.12, .10)], ['linia', 'zloto', 'zloto', 'gladka'], gora=(0, 1, 0))
    return s


def belweder(lod):
    """Wieża widokowa 17 m: spirala schodów wokół smukłego trzonu, dwa pierścienie tarasów, na szczycie obręcz światła."""
    s = Siatka(lod); n = 24 if lod == 0 else 10; s.toczona([(2.4, -1.2, 'biel'), (2.2, .6, 'biel'), (.95, 1.2, 'gladka'), (.72, 7, 'gladka'), (.85, 13.2, 'gladka'), (2.4, 14.2, 'gladka'), (3.6, 14.5, 'zloto'), (3.6, 14.75, 'plyty'), (0, 14.75)], n)
    m = 72 if lod == 0 else 20; a = np.linspace(0, T2 * 3.0, m); r = 2.35 + .5 * np.sin(np.linspace(0, PI, m)); P = np.stack([r * np.cos(a), r * np.sin(a), .5 + 14.1 * np.linspace(0, 1, m)], 1); s.przekroj(P, [(-.75, -.16), (.75, -.16), (.75, .02), (-.75, .02)], ['gladka2', 'gladka', 'plyty', 'gladka'], gora=(0, 0, 1))
    if lod == 0: s.przekroj(P + np.stack([.68 * np.cos(a), .68 * np.sin(a), 0 * a + 1.0], 1), [(-.04, -.03), (.04, -.03), (.04, .03), (-.04, .03)], ['linia', 'zloto', 'zloto', 'zloto'], gora=(0, 0, 1))
    s.toczona([(3.5, 14.75, 'szklo'), (3.62, 15.8, 'zloto'), (3.54, 15.8, 'szklo'), (3.42, 14.76)], n)
    for i in range(4): b = PI / 4 + i * PI / 2; s.rura([(3.1 * math.cos(b), 3.1 * math.sin(b), 14.7), (2.6 * math.cos(b), 2.6 * math.sin(b), 17.3)], .08, 'gladka', 5 if lod == 0 else 3)
    s.toczona([(3.5, 17.3, 'linia'), (3.7, 17.35, 'gladka'), (3.4, 17.7, 'gladka'), (.5, 18.1, 'zloto'), (0, 18.2)], n); s.toczona([(0, 17.25, 'gladka2'), (3.5, 17.3)][::-1], n) if lod == 0 else None
    return s


MODELE = {'brama': brama, 'staw': staw, 'mostek': mostek, 'altana': altana, 'pergola': pergola, 'kawiarnia': kawiarnia, 'zabawa': zabawa, 'kanal': kanal, 'oranzeria': oranzeria,
          'staw-duzy': staw_duzy, 'staw-duzy-l': lambda lod: staw_duzy(lod, -1), 'palmiarnia': palmiarnia, 'amfiteatr': amfiteatr, 'belweder': belweder, **{'kwiaty-%d' % m: kwiaty(m) for m in range(4)}, **{'krzewy-%d' % m: krzewy(m) for m in range(5)}}
if __name__ == '__main__':
    for n, f in MODELE.items(): print('%-12s' % n, f(0).ile(), f(1).ile())
