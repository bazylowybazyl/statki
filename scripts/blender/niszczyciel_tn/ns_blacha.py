"""Poszycie małego okrętu: te same płyty co na Aquili, cieńsze i krótsze, z drobnym osprzętem dopasowanym do krzywizny."""
import numpy as np

import warsztat as W
from powierzchnie import _siatka, dlugosc_wiersza, emituj_np, liczba, listwa, plat, plyta, podklad, stale
from warsztat import los

DL, SZEW, H, F, KROK, D, POD = (20, 44), .55, (.6, 1.05), .2, 6.5, 1.0, -.7


def blacha(S, uL, uR, vA, vB, h=.8, mat='kosc', f=F, d=D, szew=SZEW, krok=KROK, brzeg=(0, 0, 0, 0)):
    return plyta(S, uL, uR, vA, vB, h, f, d, mat, szew, krok, brzeg)


def spod_plyt(S, u=None, v=None, mat='szew', h=POD, nu=None, nv=6):
    """Ciągła ciemna powierzchnia pod płytami."""
    if W.POZIOM > 1:
        return
    u = u or S.u
    v = v or S.v
    L = dlugosc_wiersza(S, .5 * (v[0] + v[1]), *u)[1][-1]
    podklad(S, mat, h, nu or max(6, int(L / 5)), nv, u, v)


def poszycie(S, rzedy, u=None, dl=DL, skos=.55, szew=SZEW, h=H, f=F, mat='kosc', detal=.25, krok=KROK, brzeg_v=(1, 1), brzeg_u=(1, 1),
             pasy=(), pusty=None, ukos_konca=(0, 0), d=D, pod='szew', pod_nv=6, odcienie=True, ramki=0.0, nity=False):
    """Rzędy płyt wzdłuż opływu; znaczenie argumentów jak w warsztacie Aquili (`powierzchnie.poszycie`)."""
    u0, u1 = u or S.u
    if W.POZIOM > 1:
        g = sorted({u0, u1, *(q for p in pasy for q in p[:2] if u0 < q < u1)})
        for a, b in zip(g, g[1:]):
            barwa = [mat] + [m for p0, p1, m in pasy if p0 <= .5 * (a + b) <= p1]
            plat(S, (a, b), (rzedy[0], rzedy[-1]), barwa[-1], .5 * sum(h))
        return
    if pod:
        stale_v = [r for r in (rzedy[0], rzedy[-1]) if not callable(r)]
        spod_plyt(S, (u0, u1), tuple(stale_v) if len(stale_v) == 2 else None, pod, nv=pod_nv)
    rz = [stale(r) for r in rzedy]
    for r in range(len(rz) - 1):
        vA, vB = rz[r], rz[r + 1]
        vs = lambda x, a=vA, b=vB: .5 * (a(x) + b(x))
        tu, ts = dlugosc_wiersza(S, vs, u0, u1)
        L = ts[-1]
        ciecia, x = [0.0], los.uniform(*dl) * los.uniform(.35, 1)
        while x < L - dl[0] * .55:
            ciecia.append(x)
            x += los.uniform(*dl)
        ciecia.append(L)
        ostre = [float(np.interp(q, tu, ts)) for p0, p1, _ in pasy for q in (p0, p1) if u0 < q < u1]
        if ostre:                                   # granica malowania wypada na prostym szwie
            ciecia = sorted([c for c in ciecia if c in (0.0, L) or min(abs(c - o) for o in ostre) > dl[0] * .4] + ostre)
        uc = np.interp(ciecia, ts, tu)
        przes = []
        for i, q in enumerate(uc):
            szer = np.linalg.norm(S.p(q, vB(np.array(q))) - S.p(q, vA(np.array(q))))
            e = (u1 - u0) * 1e-3
            tempo = np.linalg.norm(S.p(q + e, vs(np.array(q + e))) - S.p(q - e, vs(np.array(q - e)))) / (2 * e)
            k = 0 if ciecia[i] in ostre else skos
            k = ukos_konca[0] if i == 0 else ukos_konca[1] if i == len(uc) - 1 else k
            przes.append(k * szer / max(tempo, 1e-6))
        for i in range(len(uc) - 1):
            a, b, pa, pb = uc[i], uc[i + 1], przes[i], przes[i + 1]
            uL = lambda t, a=a, pa=pa: a + pa * (.5 - t)
            uR = lambda t, b=b, pb=pb: b + pb * (.5 - t)
            m, mv = .5 * (a + b), float(vs(np.array(.5 * (a + b))))
            if pusty and pusty(m, mv):
                continue
            barwa = [mat] + [pm for p0, p1, pm in pasy if p0 <= m <= p1]
            barwa, g = barwa[-1], los.uniform(*h)
            w = plyta(S, uL, uR, vA, vB, g, f, d, W.odcien(barwa) if odcienie else barwa, szew, krok,
                      (brzeg_u[0] if i == 0 else 0, brzeg_u[1] if i == len(uc) - 2 else 0,
                       brzeg_v[0] if r == 0 else 0, brzeg_v[1] if r == len(rz) - 2 else 0))
            if not w or not (detal or ramki):
                continue
            q = los.random()
            if q < detal + ramki and wolne(S, uL, uR, vA, vB):
                (osprzet if q < detal else ramka)(S, uL, uR, vA, vB, g, *w[:2], barwa)
            if nity:
                nituj(S, uL, uR, vA, vB, g, *w[:2])


def wolne(S, uL, uR, vA, vB):
    """Czy na płycie nie stoi wieża, napis ani inne zgłoszone miejsce."""
    s, t = np.meshgrid(np.linspace(.08, .92, 5), np.linspace(.1, .9, 3))
    a, b = uL(t), uR(t)
    u = a + (b - a) * s
    p = S.p(u, vA(u) + (vB(u) - vA(u)) * t).reshape(-1, 3)
    return not any(((p[:, 0] - x) ** 2 + (np.abs(p[:, 1]) - y) ** 2 < r * r).any() for x, y, r in W.ZAJETE)


def ramka(S, uL, uR, vA, vB, g, Lu, Lv, mat):
    """Druga skala podziału: cienki rowek dookoła płyty, czasem z poprzeczką i małym włazem w rogu."""
    if Lv < 7 or Lu < 12:
        return
    es, et, w, h = 1.7 / Lu, 1.5 / Lv, .13, g + .09

    def pas_(s0, s1, t0, t1, hh=h, m='szew', f=0.0):
        a = lambda t: uL(t) + (uR(t) - uL(t)) * s0
        b = lambda t: uL(t) + (uR(t) - uL(t)) * s1
        plyta(S, a, b, lambda u: vA(u) + (vB(u) - vA(u)) * t0, lambda u: vA(u) + (vB(u) - vA(u)) * t1, hh, f, .4, m, 0, 3.5, (1, 1, 1, 1))
    a, b = w / Lu, w / Lv
    pas_(es, 1 - es, et - b, et + b)
    pas_(es, 1 - es, 1 - et - b, 1 - et + b)
    pas_(es - a, es + a, et, 1 - et)
    pas_(1 - es - a, 1 - es + a, et, 1 - et)
    r = los.random()
    if r < .55:                                             # poprzeczka dzieli pole nierówno
        s = los.choice((.34, .66))
        pas_(s - a, s + a, et, 1 - et)
        if r < .30:                                         # w mniejszym polu właz
            s0, s1 = (es, s) if s < .5 else (s, 1 - es)
            m0, m1 = s0 + .9 / Lu, s1 - .9 / Lu
            if (m1 - m0) * Lu > 2.2:
                pas_(m0, m1, .5 - min(.26, 1.7 / Lv), .5 + min(.26, 1.7 / Lv), g + .34, W.odcien(mat), .1)
                pas_(m0 + .4 / Lu, m0 + .8 / Lu, .5 - .7 / Lv, .5 + .7 / Lv, g + .5, 'tytan', .05)


def nituj(S, uL, uR, vA, vB, g, Lu, Lv):
    """Śruby w narożnikach płyty."""
    if Lu < 8 or Lv < 5:
        return
    for s in (.85 / Lu, 1 - .85 / Lu):
        for t in (.85 / Lv, 1 - .85 / Lv):
            u = float(uL(t) + (uR(t) - uL(t)) * s)
            a, b = float(vA(np.array(u))), float(vB(np.array(u)))
            P, N, _, _ = S.ramka(np.array(u), np.array(a + (b - a) * t))
            W.obrot(P + N * (g - .1), N, [(0, .30), (.24, .30), (.24, 0)], 'tytan', 6, False, zamknij=False)


def osprzet(S, uL, uR, vA, vB, g, Lu, Lv, mat):
    """Jeden element na płycie: nakładka, żaluzja, para włazów, listwy albo rowki. Reszta zostaje spokojna."""
    if Lv < 5.5 or Lu < 11:
        return

    def pole(s0, s1, t0, t1, h, m, f=.12, d=.5):
        a = lambda t: uL(t) + (uR(t) - uL(t)) * s0
        b = lambda t: uL(t) + (uR(t) - uL(t)) * s1
        plyta(S, a, b, lambda u: vA(u) + (vB(u) - vA(u)) * t0, lambda u: vA(u) + (vB(u) - vA(u)) * t1, h, f, d, m, 0, 6.0, (1, 1, 1, 1))
    r = los.random()
    es, et = min(.28, 3.2 / Lu), min(.28, 2.0 / Lv)
    if r < .34:                                             # nakładka z rowkiem i zatrzaskami
        s1 = es + (1 - 2 * es) * los.uniform(.5, 1)
        pole(es, s1, et, 1 - et, g + .42, W.odcien(mat))
        pole(es + 1.4 / Lu, s1 - 1.4 / Lu, .5 - .22 / Lv, .5 + .22 / Lv, g + .46, 'szew', 0)
        for s in (es + 1.6 / Lu, s1 - 1.6 / Lu):
            pole(s - .7 / Lu, s + .7 / Lu, et + .7 / Lv, et + 1.6 / Lv, g + .72, 'tytan', .1)
    elif r < .54:                                           # żaluzja w poprzek opływu
        k = int(max(3, min(7, Lu * .45 / 2.1)))
        q = k * 2.1 / Lu
        t = min(.34, 3.2 / Lv)
        pole(.5 - q / 2 - .7 / Lu, .5 + q / 2 + .7 / Lu, .5 - t, .5 + t, g + .18, 'tytan', .08)
        for i in range(k):
            s = .5 - q / 2 + (i + .5) * q / k
            pole(s - .5 / Lu, s + .5 / Lu, .5 - t * .82, .5 + t * .82, g + .22, 'szew', 0)
            pole(s + .42 / Lu, s + .86 / Lu, .5 - t * .82, .5 + t * .82, g + .55, 'stal', .08)
    elif r < .70:                                           # para włazów
        for i in (-1, 1):
            s, w, t = .5 + i * min(.18, 4.2 / Lu), min(.14, 3.0 / Lu), min(.30, 2.4 / Lv)
            pole(s - w, s + w, .5 - t, .5 + t, g + .3, 'tytan', .1)
            pole(s - w * .80, s + w * .80, .5 - t * .78, .5 + t * .78, g + .58, W.odcien(mat), .12)
    elif r < .86:                                           # listwy wzdłuż opływu
        for i, t in enumerate((.36, .64) if Lv > 8 else (.5,)):
            pole(es + .05 * i, 1 - es - .12 * (1 - i), t - .55 / Lv, t + .55 / Lv, g + .5, 'popiel' if i else mat, .12)
    else:                                                   # dwa cienkie rowki
        pole(es, 1 - es, .32 - .16 / Lv, .32 + .16 / Lv, g + .04, 'szew', 0)
        pole(es, .62, .70 - .16 / Lv, .70 + .16 / Lv, g + .04, 'szew', 0)


def uskok(S, u0, kraw, vA, vB, h=1.9, d=2.0, mat='kosc', e=.45, brzeg=(1, 0, 0, 0), rant=.35):
    """Ostatnia płyta grubszego pancerza: od u0 do prostej, skośnej krawędzi kraw(t) z cienką mosiężną listwą (półszerokość e w j. u)."""
    if W.POZIOM > 1:
        q = lambda a, b, hh, m: plat(S, (a, b), (vA, vB), m, hh)
        k = float(kraw(np.array(.5)))
        q(min(u0, k), max(u0, k), h, mat)
        return
    przod = float(kraw(np.array(.5))) > u0
    A, B = (u0, kraw) if przod else (kraw, u0)
    plyta(S, A, B, vA, vB, h, .3, d, mat, SZEW, 5.0, brzeg if przod else (brzeg[1], brzeg[0], *brzeg[2:]))
    plyta(S, lambda t: kraw(t) - e, lambda t: kraw(t) + e, vA, vB, h + rant, .2, d, 'zloto', .1, 5.0, (0, 0, *brzeg[2:]))


KROPLA = liczba([(0, .02), (.05, .42), (.14, .72), (.26, .92), (.40, 1), (.58, .87), (.78, .50), (1, .02)])


def owiewka(S, u, v, a, b, h, cof=.18, mat='kosc_j'):
    """Kroplowa owiewka pod wieżą: gładka kopuła wtopiona w poszycie, z mosiężną obręczą. a: pół długości, b: pół szerokości."""
    if W.POZIOM == 3:
        return
    _, _, du, dv = S.ramka(np.array(float(u)), np.array(float(v)))
    lu, lv = float(np.linalg.norm(du)), float(np.linalg.norm(dv))
    kier = 1 if du[0] > 0 else -1
    ns, nt = ((30, 14), (18, 8), (8, 4))[W.POZIOM]
    s = .5 - .5 * np.cos(np.linspace(0, np.pi, ns + 1))
    t = np.sin(np.linspace(-np.pi / 2, np.pi / 2, nt + 1))
    s, t = np.meshgrid(s, t, indexing='ij')

    def punkty(s, t, roz=0.0):
        A, B = (a + 1.4 * roz) / lu, (b + roz) / lv
        c = u - kier * a / lu * cof
        P, N, _, _ = S.ramka(c + kier * A * (1 - 2 * s), v + B * KROPLA(s) * t)
        return P, N
    P, N = punkty(s, t)
    e = np.minimum(1, s / .20) ** .55 * np.minimum(1, (1 - s) / .62) ** .8
    H = .9 + h * (1 - np.abs(t) ** 2.6) * e
    G = P + N * H[..., None]
    D = P - N * 1.4
    n = G[..., 0].size
    F = _siatka(ns + 1, nt + 1, _znak(G, N))
    o = [i * (nt + 1) for i in range(ns + 1)] + [ns * (nt + 1) + j for j in range(1, nt + 1)]
    o += [i * (nt + 1) + nt for i in range(ns - 1, -1, -1)] + [j for j in range(nt - 1, 0, -1)]
    zn = _znak(G, N)
    dol = D.reshape(-1, 3)[o]
    m = len(o)
    for i in range(m):
        j = (i + 1) % m
        F.append((o[j], o[i], n + i, n + j) if zn > 0 else (o[i], o[j], n + j, n + i))
    F.append(tuple(n + i for i in (range(m - 1, -1, -1) if zn > 0 else range(m))))
    emituj_np(np.concatenate([G.reshape(-1, 3), dol]), F, mat)
    if W.POZIOM < 2:
        k = np.linspace(0, 1, 25 if W.POZIOM else 40)
        ss = .5 - .5 * np.cos(k * np.pi)
        for strona in (1, -1):
            P, N = punkty(ss, 0 * ss + strona, .35)
            listwa(P - N * .3, 1.0, 1.75, 'zloto', N, .15)


def _znak(G, N):
    """Zwrot siatki G (n x m) względem kierunku na zewnątrz N."""
    i, j = G.shape[0] // 2, G.shape[1] // 2
    k = np.cross(G[i + 1, j] - G[i - 1, j], G[i, j + 1] - G[i, j - 1])
    return 1 if np.dot(k, N[i, j]) > 0 else -1


def drobnica(S, u, v, n, h=.7):
    """Osprzęt stalowego pokładu: skrzynki, włazy, odpowietrzniki i krótkie rurki w losowych miejscach pola u x v."""
    if W.POZIOM > 1:
        return
    zaj = []
    for _ in range(n * 4):
        if len(zaj) >= n:
            break
        a, b = los.uniform(*u), los.uniform(*v)
        M = S.macierz(np.array(a), np.array(b), h)
        p = M.translation
        r = los.uniform(1.0, 2.1)
        if any((p.x - x) ** 2 + (abs(p.y) - y) ** 2 < (q + r) ** 2 for x, y, q in W.ZAJETE) or any((p.x - x) ** 2 + (p.y - y) ** 2 < (q + r + .4) ** 2 for x, y, q in zaj):
            continue
        zaj.append((p.x, p.y, r))
        t = los.random()
        with W.uklad(M):
            if t < .40:                                     # skrzynka z pokrywą
                dx, dy, dz = r * los.uniform(1.0, 1.7), r * los.uniform(.7, 1.2), los.uniform(.6, 1.5)
                W.pud(0, 0, -.4, dz, dx, dy, los.choice(('popiel', 'tytan', 'grafit_j')), .12, .2)
                W.pud(0, 0, dz - .05, dz + .22, dx * .72, dy * .66, los.choice(('stal', 'popiel_c')), .06)
            elif t < .62:                                   # okrągły właz
                W.obrot((0, 0, -.3), (0, 0, 1), [(0, r * .62), (.7, r * .62), (.85, r * .5)], 'tytan', 14)
                W.pud(0, 0, .5, .72, r * .8, .26, 'grafit', .03)
            elif t < .82:                                   # odpowietrznik z żaluzją
                W.pud(0, 0, -.3, .55, r * 1.5, r * 1.1, 'tytan', .1, .15)
                for i in range(4):
                    W.pud((i - 1.5) * r * .32, 0, .5, .85, r * .12, r * .85, 'stal', .03)
            else:                                           # rurka z kolankami
                W.rura([(-r, 0, -.4), (-r, 0, .6), (r, 0, .6), (r, 0, -.4)], .24, los.choice(('miedz', 'stal')), 6)
