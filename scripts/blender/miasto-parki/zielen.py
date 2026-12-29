# PARKI — małe drzewa do donic, pasaży i na dachy: siatka w umowie tn-1 (rola `zielen` i `meble`), w tej samej technice co krzewy parku
# (`_liscie` w `czesci.py`): ciemny gładki rdzeń korony i powłoka z liści cieniowanych jak korona. Czysty numpy, do importu:
#
#   sys.path.insert(0, 'scripts/blender/miasto-parki'); from siatka import Siatka; from zielen import drzewko
#   s = Siatka(lod); drzewko(s, 0, 0, 4.5, ziarno=3, rodzaj='kuliste')
#
# LOD bierze z `s.lod`. Normalne liści są WŁASNE (kierunek korony zmieszany z liściem) i idą do pliku jako NORMAL: nie licz ich od nowa w eksporcie,
# inaczej korona rozpadnie się na płaskie romby. Trójkąty: `python scripts/blender/miasto-parki/zielen.py`.
import math
import numpy as np
from siatka import A, Siatka, norm
import czesci as CZ
T2 = 2 * math.pi

#: (liść ciemny, liść jasny) — te same barwy co krzewy parku
BARWY = {'swieza': ((.016, .045, .012), (.100, .205, .045)), 'ciemna': ((.012, .036, .013), (.060, .140, .042)), 'oliwka': ((.026, .042, .018), (.120, .165, .062))}
#: (wysokość pnia bez korony, [(x, y, z, R poziomo, R pionowo)…]) w ułamkach wysokości drzewa
KORONY = {
    'kuliste': (.40, [(.00, .00, .72, .27, .27), (.15, .08, .60, .19, .16), (-.14, .11, .63, .19, .17), (.02, -.16, .60, .18, .16)]),
    'smukle': (.20, [(.00, .00, .42, .15, .24), (.02, -.02, .62, .13, .22), (-.01, .02, .82, .09, .18)]),
    'parasol': (.58, [(.00, .00, .86, .30, .13), (.22, .06, .78, .20, .10), (-.18, .14, .79, .21, .10), (-.05, -.22, .77, .20, .10)]),
}


def _jajo(s, c, R, H, L, ciemna, jasna, seg, pier):
    """Zamknięty rdzeń korony: elipsoida, więc od spodu też nie widać dziury."""
    a = T2 * np.arange(seg) / seg; f = L.uniform(0, T2, 2); G = []
    for j in range(pier + 1): th = math.pi * j / pier; r = R * math.sin(th) * (1 + .08 * np.sin(2 * a + f[0]) + .06 * np.sin(3 * a + f[1])); G.append(np.stack([c[0] + r * np.cos(a + .5 * (j % 2) * T2 / seg), c[1] + r * np.sin(a + .5 * (j % 2) * T2 / seg), np.full(seg, c[2] + H * math.cos(th))], 1))
    G = np.array(G); N = norm((G - c) / A(R, R, H) ** 2 + 1e-9); w = np.clip((G[..., 2:3] - c[2]) / H * .5 + .5, 0, 1); B = A(*ciemna) * (1 - w) + (.55 * A(*jasna) + .45 * A(*ciemna)) * w; i = np.arange(seg); m = (i + 1) % seg; o = [0, 1, 2, 0, 2, 3]
    for j in range(pier): q = lambda T: np.stack([T[j][i], T[j + 1][i], T[j + 1][m], T[j][m]], 1)[:, o].reshape(-1, 3); s.tr(q(G), 'lisc', q(N), barwa=q(B))


def drzewko(s, x, y, wys, ziarno=1, rodzaj='kuliste', barwa='swieza', gestosc=1.0):
    """Drzewo o wysokości `wys` [m] z pniem w (x, y, 0). `rodzaj`: kuliste, smukle, parasol; `barwa`: swieza, ciemna, oliwka; `gestosc` — ile liści (przy mniejszej rosną, żeby korona była pełna)."""
    L = CZ.los(900 + ziarno); ciemna, jasna = BARWY[barwa]; zp, kule = KORONY[rodzaj]; kat = L.uniform(0, T2); c, q = math.cos(kat), math.sin(kat)
    with s.wstaw((x, y, 0)):
        gr = .016 * wys ** 1.05; p = np.array([(0, 0, -.05), (.012 * wys, .006 * wys, zp * wys * .5), (0, 0, zp * wys), (0, 0, (zp + .16) * wys)]); kora = (.105, .078, .055)
        _pien(s, p if s.lod == 0 else p[[0, 3]], (A(1.25, 1, .85, .5) if s.lod == 0 else A(1.15, .6)) * gr, kora, 6 if s.lod == 0 else 3)
        for i, (dx, dy, z, R, H) in enumerate(kule):
            if s.lod and i > (1 if rodzaj != 'smukle' else 2): continue
            k = A((dx * c - dy * q) * wys, (dx * q + dy * c) * wys, z * wys); R, H = R * wys * L.uniform(.93, 1.07), H * wys * L.uniform(.93, 1.07)
            if s.lod: k = k * A(.8, .8, 1); _jajo(s, k, R * .92, H * .92, L, tuple(1.3 * A(*ciemna)), tuple(.75 * A(*jasna)), 6, 3); _powloka(s, k, R * .94, H * .92, max(7, int(66 * R / wys)), L, ciemna, jasna, .20 + .115 * wys); continue
            if i: _pien(s, np.array([(0, 0, (zp + .02) * wys), k * A(.75, .75, 1)]), A(.5, .3) * gr, kora, 3)
            _jajo(s, k, R * .66, H * .66, L, tuple(.7 * A(*ciemna)), tuple(1.4 * A(*ciemna)), 6, 3); _powloka(s, k, R, H, int((44 + 62 * math.sqrt(R * (R + H))) * gestosc), L, ciemna, jasna, (.20 + .052 * wys) * min(1.5, gestosc ** -.5))


def _powloka(s, k, R, H, n, L, ciemna, jasna, dl):
    """Liście w grubej warstwie pod powierzchnią korony: głębsze ciemniejsze, więc korona ma cień w środku, a nie gładką skórę."""
    j = np.arange(n); z = 1 - 2 * (j + .5) / n * .95; a = j * 2.39996 + L.uniform(0, T2); r = np.sqrt(1 - z * z); D = np.stack([r * np.cos(a), r * np.sin(a), z], 1); q = L.uniform(.66, 1.08, n)
    CZ._romby(s, k + D * A(R, R, H) * q[:, None], norm(D / A(R, R, H)), L, ciemna, jasna, dl, (D[:, 2] * .38 + .62) * np.clip((q - .55) / .42, .25, 1))


def _pien(s, P, r, barwa, n):
    P, r = np.asarray(P, float), np.asarray(r, float); f = T2 * np.arange(n) / n
    for i in range(len(P) - 1):
        t = norm(P[i + 1] - P[i]); a = norm(np.cross(t, A(1, 0, 0) if abs(t[0]) < .9 else A(0, 1, 0))); b = np.cross(t, a); K = np.cos(f)[:, None] * a + np.sin(f)[:, None] * b; g, h = P[i] + K * r[i], P[i + 1] + K * r[i + 1]; j = (np.arange(n) + 1) % n
        s.kw(np.stack([g, g[j], h[j], h], 1), 'drewno', np.stack([K, K[j], K[j], K], 1), barwa=barwa)


def w_donicy(typ):
    """Drzewko na plac (0 — okrągła korona, 1 — smukłe): biała donica, u okrągłej drewniane siedzisko dookoła, kwiaty u stóp i lampki w koronie."""
    def f(lod):
        s = Siatka(lod); L = CZ.los(700 + typ); R, H, wys = ((1.28, .54, 4.7), (.66, .72, 4.4))[typ]; n = (26, 18)[typ] if lod == 0 else 9; kr = CZ.kr; b = ((.80, .30, .42), (.86, .80, .70))[typ]
        s.toczona([(R * .80, -.5, 'grafit'), (R * .80, .10, 'linia'), (R * .82, .14, 'gladka'), (R, H * .74, 'zloto'), (R * 1.01, H * .74 + .035, 'gladka'), (R * 1.02, H)], n)
        s.pierscien(kr(R * .74, n), kr(R * (1.12 if typ == 0 else 1.05), n), H + .05, 'drewno' if typ == 0 else 'gladka', h=.07, hw=.12); s.slup(kr(R * .76, n), H - .12, H - .04, 'lisc', 'lisc')
        if lod == 0:
            j = np.arange(int(90 * R)); a = j * 2.39996; r = R * .70 * np.sqrt((j + .5) / len(j)); P = np.stack([r * np.cos(a), r * np.sin(a), H - .02 + .16 * (1 - (r / R) ** 2)], 1); CZ._romby(s, P, norm(np.stack([np.cos(a) * .5, np.sin(a) * .5, 0 * a + 1], 1)), L, *BARWY['ciemna'], .15, L.uniform(.4, 1, len(j)))
            for i in range(int(17 * R)): a, r = i * 2.39996 + .5, R * .66 * math.sqrt((i + .5) / int(17 * R)); CZ._kisc(s, A(r * math.cos(a), r * math.sin(a), H + .14), A(0, 0, 1.), L.uniform(.06, .10), tuple(A(*b) * L.uniform(.8, 1.1)), L, 5)
        with s.wstaw((0, 0, H - .1)):
            drzewko(s, 0, 0, wys, ziarno=11 + typ, rodzaj=('kuliste', 'smukle')[typ], barwa=('swieza', 'ciemna')[typ], gestosc=.9); (z0, Rk, Hk) = ((.68, .38, .27), (.56, .15, .38))[typ]; ile = 18 if lod == 0 else 4
            for i in range(ile):               # lampki: ośmiościany na powierzchni korony
                z = .85 - 1.45 * (i + .5) / ile; a = i * 2.39996; q = math.sqrt(1 - z * z); p = A(Rk * q * math.cos(a), Rk * q * math.sin(a), z0 + Hk * z) * wys; r = .055 if lod == 0 else .10; O = r * A((1, 0, 0), (0, 1, 0), (-1, 0, 0), (0, -1, 0)); g, d = p + (0, 0, r), p - (0, 0, r)
                s.tr([t for k in range(4) for t in ((p + O[k], p + O[(k + 1) % 4], g), (p + O[(k + 1) % 4], p + O[k], d))], 'lampa')
        return s
    return f


def lezaki(typ):
    """Na trawnik: 0 — okrągły podest z trzema materacami, 1 — dwa leżaki pod parasolem, 2 — hamak między łukami. Stopa sięga pod grunt, więc stoją i na stoku."""
    def f(lod):
        s = Siatka(lod); d = lod == 0; kr = CZ.kr
        if typ == 0:
            n = 30 if d else 10; s.toczona([(1.52, -.5, 'grafit'), (1.52, .22, 'linia'), (1.55, .26, 'gladka'), (1.72, .40, 'gladka'), (1.68, .48)], n); s.slup(kr(1.68, n), .40, .48, 'gladka', 'drewno')
            for i, m in enumerate(('turkus2', 'koral', 'miod')):
                with s.wstaw((0, 0, .48), .5 + i * T2 / 3): s.pudlo(1.0, 0, 0, 1.12, .66, .13, m, faza=.05); d and s.pudlo(1.40, 0, .13, .26, .52, .11, 'gladka', faza=.05)
            if d: s.toczona([(.24, .48, 'gladka'), (.10, .52, 'gladka'), (.10, .74, 'zloto'), (.30, .78, 'gladka'), (.30, .81, 'gladka'), (0, .815)], 14)
        elif typ == 1:
            s.slup(CZ.zaokr(1.75, 1.25, .8, 5 if d else 2), -.5, .30, 'biel', 'drewno')
            for x, m in ((-.78, 'turkus2'), (.78, 'turkus2')):
                y = np.array([-.98, -.25, .30, .62, .92]) if d else np.array([-.98, .30, .92]); z = np.array([.50, .46, .52, .70, .98]) if d else np.array([.50, .52, .98]); P = np.stack([0 * y + x, y, z], 1); s.przekroj(P, [(-.31, -.04), (.31, -.04), (.31, .03), (-.31, .03)], 'gladka', gora=(0, 0, 1), konce=True)
                if d: s.przekroj(P + (0, 0, .07), [(-.26, -.035), (.26, -.035), (.26, .045), (-.26, .045)], m, gora=(0, 0, 1), konce=True); [s.pudlo(x + u, v, .28, .06, .06, .2, 'gladka') for u in (-.22, .22) for v in (-.7, .3)]
            n = 10; o = kr(1.62, n, math.pi / n); h = 2.65; s.tr([(A(*o[i], h - .38), A(*o[(i + 1) % n], h - .38), A(0, 0, h)) for i in range(0, n, 2)], 'koral'); s.tr([(A(*o[i], h - .38), A(*o[(i + 1) % n], h - .38), A(0, 0, h)) for i in range(1, n, 2)], 'gladka')
            s.tr([(A(*o[(i + 1) % n], h - .40), A(*o[i], h - .40), A(0, 0, h - .08)) for i in range(n)], 'gladka2'); s.rura([(0, 0, .28), (0, 0, h)], .035, 'gladka', 5 if d else 3)
        else:
            for zn in (-1, 1): s.rura([(zn * 1.35, 0, -.5), (zn * 1.72, 0, .45), (zn * 1.80, 0, 1.15), (zn * 1.52, 0, 1.80)], [.11, .09, .075, .05], 'gladka', 7 if d else 3, czapki=True, gora=(0, 1, 0))
            m, q = (13, 3) if d else (5, 2); U = np.linspace(0, 1, m)
            for k, mat in enumerate(('turkus2', 'gladka', 'turkus2')):
                G = np.array([[(-1.5 + 3 * u, (.50 * math.sin(math.pi * u) ** .6 + .02) * (-1 + (k + v) / 1.5), 1.70 - 1.02 * math.sin(math.pi * u) ** .8 + .16 * abs(-1 + (k + v) / 1.5) ** 2 * math.sin(math.pi * u)) for v in np.linspace(0, 1, q)] for u in U]); s.siec(G, mat); s.siec(G - (0, 0, .02), mat, odwroc=True)
            if d: s.pudlo(.95, 0, 1.06, .36, .46, .13, 'koral', faza=.05)
        return s
    return f


def zywoplot(lod):
    """Strzyżony żywopłot w białej donicy, 4 m wzdłuż x: ciemny prostopadłościan pod powłoką z liści, wierzch jaśniejszy od boków."""
    s = Siatka(lod); L = CZ.los(77); d = lod == 0; s.pudlo(0, 0, -.45, 4.0, .92, .90, 'gladka', faza=.05)
    if d: s.pudlo(0, 0, .29, 4.02, .94, .035, 'zloto')
    X, Y, z0, z1 = 1.86, .34, .40, 1.10; ciemna, jasna = BARWY['swieza']; bok, gora = tuple(1.1 * A(*ciemna)), tuple(.35 * A(*jasna) + .65 * A(*ciemna)) if d else tuple(.75 * A(*jasna))
    for n, r in (((0, -1, 0), (X, Y)), ((0, 1, 0), (X, Y)), ((1, 0, 0), (Y, X)), ((-1, 0, 0), (Y, X))):
        n = A(*n); t = np.cross((0, 0, 1), n); s.kw([[t * -r[0] + n * r[1] + (0, 0, z0), t * r[0] + n * r[1] + (0, 0, z0), t * r[0] + n * r[1] + (0, 0, z1), t * -r[0] + n * r[1] + (0, 0, z1)]], 'lisc', tuple(n), barwa=bok)
    s.kw([[(-X, -Y, z1), (X, -Y, z1), (X, Y, z1), (-X, Y, z1)]], 'lisc', (0, 0, 1), barwa=gora)
    ile = ((84, 62, 62, 9, 9) if d else (12, 6, 6, 0, 0)); dl = .19 if d else .42                    # liście: wierzch, front, tył, boki
    for k, n in enumerate(((0, 0, 1), (0, -1, 0), (0, 1, 0), (1, 0, 0), (-1, 0, 0))):
        m = ile[k]
        if not m: continue
        n = A(*n); u, v = (np.arange(m) + .5) / m * 2 - 1, np.mod(np.arange(m) * .6180340, 1) * 2 - 1; P = np.empty((m, 3))
        if k == 0: P[:] = np.stack([u * X, v * Y, 0 * u + z1], 1)
        elif k < 3: P[:] = np.stack([u * X, 0 * u + n[1] * Y, (z0 + z1) / 2 + v * (z1 - z0) / 2], 1)
        else: P[:] = np.stack([0 * u + n[0] * X, v * Y, (z0 + z1) / 2 + u * (z1 - z0) / 2], 1)
        CZ._romby(s, P + n * L.uniform(-.03, .05, (m, 1)), np.tile(n, (m, 1)), L, ciemna, jasna, dl, np.clip((P[:, 2] - z0) / (z1 - z0), 0, 1) * .6 + (.4 if k == 0 else .12))
    return s


MODELE = {'zywoplot': zywoplot, **{'drzewko-%d' % t: w_donicy(t) for t in range(2)}, **{'lezaki-%d' % t: lezaki(t) for t in range(3)}}


if __name__ == '__main__':
    for rodzaj in KORONY:
        for wys in (3.0, 4.5, 6.0):
            w = []
            for lod in (0, 1): s = Siatka(lod); drzewko(s, 0, 0, wys, rodzaj=rodzaj); w.append(s.ile())
            print(f'{rodzaj:8s} {wys} m: LOD0 {w[0]}, LOD1 {w[1]} trójkątów')
    for n, f in MODELE.items(): print('%-12s' % n, f(0).ile(), f(1).ile())
