# Podzespoły wspólne: wózek gąsienicowy, ramię hydrauliczne, wentylator, walec zębaty, mieszek, komin.
from kit import *

PODZIAL_PRZEW = (2, 3, 2, 1, 1, 2, 4, 3, 1, 1, 2, 3)   # podział przewodu ramienia między punktami prowadzenia (gęściej w łokciu)
SKOK_OGNIWA = 3.2   # m, długość ogniwa gąsienicy; obwód pasa to całkowita liczba ogniw


def petla_gasienicy(x0, x1, zd, r, zk, zg=None, n=9):
    """Obrys pasa w (x, z): spód zd, koła krańcowe o promieniu r na wysokości zk, zwężenie spodu."""
    a = r*1.15
    pts = [(x0+a, zd), (x1-a, zd)]
    for i in range(n+1):
        f = math.radians(-62+152*i/n)
        pts.append((x1-r+r*math.cos(f), zk+r*math.sin(f)))
    for i in range(n+1):
        f = math.radians(90+152*i/n)
        pts.append((x0+r+r*math.cos(f), zk+r*math.sin(f)))
    return pts


def pas_gasienicy(m, pts, y0, y1, gr, skok=SKOK_OGNIWA, krok=16.):
    """Pas z grubością: bieżnia i oba boki w materiale GASIENICA, u wzdłuż pasa (całkowita liczba ogniw)."""
    p2 = []
    k = len(pts)
    for i in range(k):
        a, b = pts[i], pts[(i+1) % k]
        d = math.dist(a, b)
        n = max(1, round(d/krok)) if m.lod == 0 else 1
        p2 += [(a[0]+(b[0]-a[0])*j/n, a[1]+(b[1]-a[1])*j/n) for j in range(n)]
    k = len(p2)
    L = sum(math.dist(p2[i], p2[(i+1) % k]) for i in range(k))
    sk = max(1, round(L/skok))*skok/L
    # normalne gładkie na łukach
    nor = []
    for i in range(k):
        a, b = p2[i-1], p2[(i+1) % k]
        d = math.dist(a, b) or 1
        nor.append(((b[1]-a[1])/d, -(b[0]-a[0])/d))
    u, A = 0., []
    for i in range(k+1):
        x, z = p2[i % k]
        n = nor[i % k]
        w = (x-n[0]*gr, z-n[1]*gr)
        nn = (n[0], 0., n[1])
        A.append([m._wierz((x, y1, z), nn, GASIENICA, 0, (u, y1-y0), None), m._wierz((x, y0, z), nn, GASIENICA, 0, (u, 0.), None),
                  m._wierz((x, y1, z), (0., 1., 0.), GASIENICA, 0, (u, y1-y0), None),
                  m._wierz((w[0], y1, w[1]), (0., 1., 0.), GASIENICA, 0, (u, y1-y0+gr), None),
                  m._wierz((x, y0, z), (0., -1., 0.), GASIENICA, 0, (u, 0.), None),
                  m._wierz((w[0], y0, w[1]), (0., -1., 0.), GASIENICA, 0, (u, -gr), None)])
        if i < k:
            u += math.dist(p2[i], p2[(i+1) % k])*sk
    for a, b in zip(A, A[1:]):
        for i, j in ((1, 0), (2, 3), (5, 4)):
            if m.lod and i != 1:
                if i == 5:
                    continue
            m._troj(a[i], b[j], b[i])
            m._troj(a[i], a[j], b[j])
    return p2


def gasienica_mala(m, x0, x1, y0, y1, zk, r, kola, strona, skok=.8):
    """Gąsienica robota: pas od z = 0, koła nośne i krańcowe od strony zewnętrznej (strona = ±1)."""
    pts = petla_gasienicy(x0, x1, 0., r, zk, n=6 if m.lod == 0 else 2)
    gr = r*.24
    pas_gasienicy(m, pts, y0, y1, gr, skok, 3.5)
    yz, s = (y1, 1) if strona > 0 else (y0, -1)
    w = wciecie([(x, 0, z) for x, z in pts], (0, -1, 0), gr*.95)
    q = [(p[0], yz-s*r*.22, p[2]) for p in w]
    m.wielokat(q[::-1] if s > 0 else q, CIEMNY)
    if m.lod:
        return
    for i in range(kola):
        x = x0+r*2.2+(x1-x0-r*4.4)*i/max(1, kola-1)
        m.obrot((x, yz-s*r*.25, gr+r*.42), (0, s, 0), [(r*.42, 0), (r*.42, r*.2), (r*.16, r*.1), (0, r*.24)], 9, [STAL, GRAFIT, STAL], [60, 0, 0])
    for x in (x0+r, x1-r):
        m.obrot((x, yz-s*r*.25, zk), (0, s, 0), [(r*.7, 0), (r*.7, r*.22), (r*.4, r*.16), (r*.34, r*.4), (0, r*.42)], 12, [STAL, GRAFIT, ZOLTY, ZOLTY], [60, 0, 0, 0])


def wozek(m, przod=False, L=96.):
    """Wózek gąsienicowy w pancernej osłonie. Lokalnie: x ±L/2, y od -13 (strona kadłuba) do +15, z od -2,5 do 27."""
    h = L/2
    pts = petla_gasienicy(-h, h, -2.5, 9.6, 9.2, n=13 if m.lod == 0 else 5)
    with m.grupa('gasienice'):
        pas_gasienicy(m, pts, -9., 10.2, 3.1)
        # ciemna ściana wnętrza pasa
        w = wciecie([(x, 0, z) for x, z in pts], (0, -1, 0), 2.9) if m.lod == 0 else [(x, 0, z) for x, z in pts]
        m.wielokat([(p[0], 6.6 if m.lod == 0 else 8.6, p[2]) for p in w][::-1], CIEMNY)
        # koła: gwiazda napędowa, napinające, nośne
        n = 8
        for i in range(n):
            x = -h+19+(L-38)*i/(n-1)
            if m.lod:
                if i % 2 == 0:
                    m.obrot((x, 9.2, 4.7), (0, 1, 0), [(4., 0), (0, .9)], 6, [STAL])
                continue
            m.obrot((x, 6.4, 4.7), (0, 1, 0), [(4.2, .8), (4.2, 3.1), (3.3, 3.2), (2.9, 2.2), (1.5, 2.2), (1.2, 3.6), (0, 3.6)], 16,
                    [CIEMNY, STAL, GRAFIT, GRAFIT, STAL, STAL], [0, 60, 0, 0, 0, 0])
        for x in (-h+9.6, h-9.6):
            if m.lod:
                m.obrot((x, 9.2, 9.2), (0, 1, 0), [(5.6, 0), (5.6, 1.2), (0, 1.2)], 8, [STAL, GRAFIT])
                continue
            nap = x < 0
            m.obrot((x, 6, 9.2), (0, 1, 0), [(6.2, .8), (6.2, 3.4), (4.8, 3.6), (2.8, 2.2), (2.4, 5.), (0, 5.2)], 20,
                    [STAL, GRAFIT, GRAFIT, ZOLTY, STAL], [60, 40, 0, 0, 0])
            for i in range(12 if nap else 6):
                a = 2*PI*i/(12 if nap else 6)
                c, s = math.cos(a), math.sin(a)
                if nap:
                    q = [(x+c*5.9-s*1.2, 9.2, 9.2+s*5.9+c*1.2), (x+c*5.9+s*1.2, 9.2, 9.2+s*5.9-c*1.2), (x+c*7.4, 9.2, 9.2+s*7.4)]
                    m.wielokat(q if newell(q)[1] > 0 else q[::-1], STAL, 60)
    with m.grupa('oslony'):
        f = .5
        # górny pancerz z opuszczonymi błotnikami
        prof = [(-h-3, 9), (-h+1.5, 9), (-h+4.5, 17), (-h+10, 20.2), (h-10, 20.2), (h-4.5, 17), (h-1.5, 9), (h+3, 9), (h+1, 19), (h-9, 27), (-h+9, 27), (-h-1, 19)]
        m.wyciag('y', prof, -11, 12.4, GRAFIT, f)
        for s in (-1, 1):
            X = lambda z: s*(h+3-(z-9)*.2)
            q = [(X(10), -8, 10), (X(10), 9.4, 10), (X(17.4), 9.4, 17.4), (X(17.4), -8, 17.4)]
            m.plyta(q if newell(q)[0]*s > 0 else q[::-1], .7, PASY, .35)
        # fartuch burtowy: płyty na zawiasach, każda o innym dolnym brzegu
        if m.lod == 1:
            m.wielokat([(h-6, 13.2, 11), (-h+6, 13.2, 11), (-h+6, 13.2, 24), (h-6, 13.2, 24)], CIEMNY)
            xs = [-h+19+(L-38)*i/6 for i in range(7)]
            for i in range(6):
                a, b, zd = xs[i]+.5, xs[i+1]-.5, 9.6 if i % 3 == 2 else 6.4
                m.wielokat([(b, 14.6, zd+1), (b-2.4, 14.6, zd), (a+2.4, 14.6, zd), (a, 14.6, zd+1), (a, 14.6, 25), (b, 14.6, 25)], GRAFIT)
            for x in (-h+12, h-12):
                s = 1 if x > 0 else -1
                q = [(x-7, 14.8, 12.), (x+7, 14.8, 12.), (x+3*(1 if s < 0 else 1.6)-1, 14.8, 24), (x-7, 14.8, 24)]
                m.wielokat(q if newell(q)[1] > 0 else q[::-1], ZOLTY)
        else:
            n = 8
            xs = [-h+5+(L-10)*t for t in m.podzial(n, .25)]
            for i in range(n):
                a, b = xs[i]+.25, xs[i+1]-.25
                kr = i in (0, n-1)
                zd = 12.5 if kr else (6.4 if i % 3 else 9.6)
                c = 2.6
                if i == 0:
                    pr = [(a, 15), (b-c, zd-2), (b, zd-2+c*.7), (b, 24.8), (a+3, 24.8), (a, 21.5)]
                elif i == n-1:
                    pr = [(a, zd-2+c*.7), (a+c, zd-2), (b, 15), (b, 21.5), (b-3, 24.8), (a, 24.8)]
                else:
                    pr = [(a, zd+c*.7), (a+c, zd), (b-c, zd), (b, zd+c*.7), (b, 24.8), (a, 24.8)]
                mat = ZOLTY if kr else GRAFIT
                m.wyciag('y', pr, 12.7, 14.6, mat, .38, pomin=('a',))
                # wewnętrzna płyta i zawiasy
                if not kr and i % 2:
                    q = [(a+1.6, 14.6, 23.2), (a+1.6, 14.6, zd+4.6), (b-1.6, 14.6, zd+4.6), (b-1.6, 14.6, 23.2)]
                    m.plyta(q if newell(q)[1] > 0 else q[::-1], .35, mat, .3)
                m.pudlo((a+b)/2-2.4, (a+b)/2+2.4, 14.2, 15.6, 23.7, 25.9, STAL if not kr else GRAFIT)
                if i % 2 == 0 and not kr:
                    for x in (a+1.6, b-1.6):
                        for z in (21.6, zd+3.6):
                            m.nit((x, 14.6, z), (0, 1, 0), .5, .35)
            # dach osłony: klapy, zbiornik, kable
            for x, d in ((-14, 14), (7, 12), (22, 8)):
                m.sciety(x-d/2, x+d/2, -7.6, 5, 27, 28.1, .5, .5, GRAFIT, .18)
                m.pudlo(x-.35, x+.35, -7, 4.4, 28.1, 28.6, STAL)
            m.porecz([(-h+10, 11.6, 27), (h-10, 11.6, 27)], krok=7)
            m.rura([(-h+13, 8.8, 27.7), (-2, 8.8, 27.7), (0, 7, 27.7), (0, -9, 28.4), (0, -13, 30), (0, -14, 34)], .5, 5, CIEMNY)
            m.rura([(-h+13, 7.4, 27.5), (h-13, 7.4, 27.5)], .32, 5, STAL)
            for x in (-20, 0, 20):
                m.pudlo(x-.5, x+.5, 6.6, 9.6, 27, 28.4, GRAFIT)
    with m.grupa('zawieszenie'):
        # czop główny i siłowniki nośne do kadłuba
        if m.lod:
            m.belka((0, -12, 17), (0, -24, 20), 16, 9, GRAFIT, konce=False)
            for x in (-28, 28):
                m.pret((x, 0, 26), (x, -1, 36), 2.2, STAL, 5)
        else:
            m.belka_zb((0, -10, 17), (0, -25, 20), 22, 11, 14, 9, GRAFIT, .6)
            m.obrot((0, -11.2, 17), (0, -1, 0), [(9, 0), (9, 2), (6, 2.4), (6, 3.6), (0, 3.6)], 18, [GRAFIT, STAL, STAL, GRAFIT], [0, 60, 0, 0])
            for x in (-28, 28):
                m.pudlo(x-3.4, x+3.4, -4.6, 3, 27, 28.6, GRAFIT, .4)
                m.obrot((x, -.8, 28.4), (0, 0, 1), [(2.7, 0), (2.7, 3.2), (1.75, 3.8), (1.75, 9)], 14, [GRAFIT, GRAFIT, STAL], [0, 60, 0])
                m.rura([(x+3, 0, 28.8), (x+4.6, -1, 29.8), (x+5, -2.6, 32), (x+4, -5, 36)], .34, 4, CIEMNY)


def _powloka(m, prof_g, prof_d, szer, x0, x1, mat, f):
    """Segment osłony wysięgnika między x0 a x1: góra i dół z łamanych profili, bok płaski."""
    def z(prof, x):
        for (a, za), (b, zb) in zip(prof, prof[1:]):
            if x <= b:
                return za+(zb-za)*(x-a)/(b-a)
        return prof[-1][1]
    zal = [x for x, _ in prof_g if x0+.4 < x < x1-.4]
    zd = [x for x, _ in prof_d if x0+.4 < x < x1-.4]
    p = [(x, z(prof_d, x)) for x in [x0]+zd+[x1]]+[(x, z(prof_g, x)) for x in [x1]+zal[::-1]+[x0]]
    m.wyciag('y', p, -szer, szer, mat, f)
    return p


def os_podnoszaca(m):
    """Oś pozioma w bieżącym układzie, wokół której dodatni kąt podnosi +X; w lustrze też (dlatego liczona ze świata)."""
    prz = m.swiat((1, 0, 0), True)
    return tuple(np.linalg.solve(m.M[m.stos[-1]][:3, :3], np.array((prz[1], -prz[0], 0.))))


def ramie(m, nazwa, s, L1, L2, a1, a2, a3, szczeki='szpony', dl_szp=22., przewody=4, kol=ZOLTY, ladunek=None):
    """Ramię hydrauliczne: 4 ogniwa (obrotnica, wysięgnik, ramię, chwytak). Początek w środku wieńca na pokładzie,
    +X w stronę pracy. s: grubość, a1…a3: kąty ogniw względem poziomu. Dodatni kąt osi 2–4 podnosi."""
    c1, s1 = math.cos(math.radians(a1)), math.sin(math.radians(a1))
    c2, s2 = math.cos(math.radians(a2)), math.sin(math.radians(a2))
    c3, s3 = math.cos(math.radians(a3)), math.sin(math.radians(a3))
    P1 = (0., 0., 9.5*s)
    P2 = (P1[0]+L1*c1, 0., P1[2]+L1*s1)
    P3 = (P2[0]+L2*c2, 0., P2[2]+L2*s2)
    osl = os_podnoszaca(m)
    cz = m.czesc(nazwa, 'ramie', [((0, 0, 0), (0, 0, 1)), (P1, osl), (P2, osl), (P3, osl)])

    def w1(x, y, z): return (P1[0]+x*c1-z*s1, y, P1[2]+x*s1+z*c1)
    def w2(x, y, z): return (P2[0]+x*c2-z*s2, y, P2[2]+x*s2+z*c2)
    def w3(x, y, z): return (P3[0]+x*c3-z*s3, y, P3[2]+x*s3+z*c3)
    lod = m.lod
    m.cz = cz
    if lod == 2:
        m.og = 2
        m.belka_zb(P1, P2, 8*s, 10*s, 7*s, 7*s, kol, konce=False)
        m.og = 3
        m.belka_zb(w2(-5*s, 0, 1*s), P3, 7*s, 9*s, 5*s, 5*s, kol, konce=False, maty={2: GRAFIT})
        m.og = 4
        m.belka_zb(P3, w3(dl_szp, 0, 0), 9*s, 8*s, 1, 1, GRAFIT, konce=False)
        m.cz = m.og = 0
        return cz
    f = .32*max(.7, s) if s > .5 else .1*s/.25
    # ---- wieniec
    m.og = 0
    if lod:
        m.obrot((0, 0, -.2), (0, 0, 1), [(10*s, 0), (9*s, 3*s), (0, 3*s)], 8, [GRAFIT, STAL])
    else:
        m.obrot((0, 0, -.3), (0, 0, 1), [(11*s, 0), (11*s, .9*s), (10.6*s, 1.3*s), (9.7*s, 1.3*s), (9.4*s, 2.6*s), (8*s, 2.6*s)], 30,
                [GRAFIT, GRAFIT, PASY, STAL, CIEMNY], [0, 127, 0, 0, 0])
    m.og = 1
    if lod:
        m.pudlo(-8*s, 5.5*s, -6*s, 6*s, 2.8*s, 10*s, GRAFIT)
    else:
        m.obrot((0, 0, 0), (0, 0, 1), [(9*s, 2.5*s), (9*s, 4*s-f), (9*s-f, 4*s), (0, 4*s)], 30, [GRAFIT, GRAFIT, GRAFIT], [0, 127, 0])
        for y in (-1, 1):
            m.wyciag('y', [(-5.5*s, 4*s), (5.8*s, 4*s), (4.4*s, 9*s), (2.6*s, 12.6*s), (-2.6*s, 12.6*s), (-4.6*s, 9*s)], y*4.6*s, y*6.4*s, kol, f)
            m.tarcza_osi((0, y*6.4*s, 9.5*s), (0, y, 0), 3.3*s, 1.1*s, 20, STAL, GRAFIT, 0)
            m.pudlo(-9.2*s, -5.6*s, y*3.2*s-2.*s, y*3.2*s+2.*s, 4*s, 8.4*s, GRAFIT, f)
            for i in range(4):
                m.pudlo(-9.6*s, -9.1*s, y*3.2*s-1.6*s, y*3.2*s+1.6*s, (4.6+i*.9)*s, (5.1+i*.9)*s, CIEMNY)
        m.walec((-7.4*s, 0, 4*s), (-7.4*s, 0, 7.6*s), 1.25*s, 14, STAL, faza=f*.6)
    # ---- wysięgnik
    m.og = 2
    G1 = [(-3.2*s, 3.2*s), (4*s, 5.2*s), (L1*.36, 6.8*s), (L1*.62, 5.4*s), (L1-4*s, 3.6*s), (L1+2.6*s, 2.8*s)]
    D1 = [(-3.2*s, -2.6*s), (6*s, -3.6*s), (L1*.4, -3.4*s), (L1-4*s, -3.*s), (L1+2.6*s, -2.6*s)]
    kat = dict(obry=a1)
    with m.uklad(P1, **kat):
        if lod:
            _powloka(m, [G1[0], G1[2], G1[-1]], [D1[0], D1[-1]], 4.3*s, -3*s, L1-3*s, kol, 0)
            for y in (-1, 1):
                q = [(L1*.35, y*4.55*s, -1.6*s), (L1*.6, y*4.55*s, -1.4*s), (L1*.6, y*4.55*s, 2.3*s), (L1*.35, y*4.55*s, 2.6*s)]
                m.wielokat(q if newell(q)[1]*y > 0 else q[::-1], GRAFIT)
            m.pudlo(L1*.1, L1*.9, -2.6*s, 2.6*s, 5.6*s, 7.8*s, CIEMNY)
            m.obrot((L1, -5.8*s, 0), (0, 1, 0), [(0, 0), (5.*s, 0), (5.*s, 11.6*s), (0, 11.6*s)], 9, [GRAFIT, GRAFIT, GRAFIT])
        else:
            # rdzeń, żółte osłony z przerwami, ciemne pokrywy, piasty
            m.wyciag('y', [(-2.6*s, -2.*s), (L1*.4, -2.6*s), (L1+2*s, -2*s), (L1+2*s, 2.2*s), (L1*.36, 5.8*s), (-2.6*s, 2.6*s)], -3.5*s, 3.5*s, GRAFIT, f, pomin=(5,))
            c = [2.2*s, L1*.3, L1*.33, L1*.62, L1*.65, L1-4.4*s]
            for i in range(3):
                x0, x1 = c[2*i], c[2*i+1]
                _powloka(m, G1, D1, (4.4-.25*i)*s, x0, x1, kol, f*1.3)
                b = (4.4-.25*i)*s
                for y in (-1, 1):
                    zz = (1.2-.3*i)*s
                    q = [(x0+1.2*s, y*b, zz-2.1*s), (x1-2.*s, y*b, zz-1.8*s), (x1-1.*s, y*b, zz+.6*s), (x1-2.2*s, y*b, zz+1.9*s), (x0+1.2*s, y*b, zz+2.2*s)]
                    if i == 1:
                        m.plyta(q if newell(q)[1]*y > 0 else q[::-1], .4*s, GRAFIT, .3*s)
                        for t in (.12, .88):
                            m.nit((x0+(x1-x0)*t, y*(b+.4*s), zz), (0, y, 0), .42*s, .3*s)
                    else:
                        m.plyta(q if newell(q)[1]*y > 0 else q[::-1], .35*s, kol, .3*s)
                m.pudlo(x0+1.5*s, x1-1.5*s, -1.4*s, 1.4*s, (G1[1][1] if i == 0 else 5.2*s)-.6*s, (6.6 if i < 2 else 5.6)*s, GRAFIT, f*.7) if i != 1 else None
            for y in (-1, 1):
                m.wyciag('y', [(L1-7*s, -2.8*s), (L1+1*s, -4.*s), (L1+4*s, -1.6*s), (L1+4*s, 1.8*s), (L1+1*s, 4.2*s), (L1-7*s, 3.*s)], y*3.7*s, y*5.3*s, GRAFIT, f)
                m.tarcza_osi((L1, y*5.3*s, 0), (0, y, 0), 3.8*s, 1.5*s, 22, STAL, GRAFIT, 8)
    # ---- ramię
    m.og = 3
    G2 = [(-6*s, 4.6*s), (-1*s, 4.8*s), (L2*.3, 4.6*s), (L2-3*s, 2.6*s), (L2+2*s, 2.2*s)]
    D2 = [(-6*s, 1.4*s), (-1*s, -3.*s), (L2*.35, -3.*s), (L2-3*s, -2.1*s), (L2+2*s, -2.*s)]
    with m.uklad(P2, obry=a2):
        if lod:
            _powloka(m, [G2[0], G2[2], G2[-1]], [D2[0], D2[1], D2[-1]], 3.5*s, -6*s, L2-1*s, kol, 0)
            m.belka((-1*s, 0, 7.4*s), (L2-1*s, 0, 4.*s), 4.4*s, 2.4*s, CIEMNY)
            for x in (L2*.355, L2*.695):      # ciemne szpary między osłonami
                m.belka((x-.5*s, 0, .8*s), (x+.5*s, 0, .8*s), 7.4*s, 7.6*s, GRAFIT)
        else:
            m.wyciag('y', [(-5*s, 1.8*s), (-1*s, -2.4*s), (L2*.35, -2.4*s), (L2+1.8*s, -1.7*s), (L2+1.8*s, 1.8*s), (L2*.3, 3.9*s), (-5*s, 3.9*s)], -2.9*s, 2.9*s, GRAFIT, f)
            c = [3.*s, L2*.34, L2*.37, L2*.68, L2*.71, L2-3.4*s]
            for i in range(3):
                x0, x1 = c[2*i], c[2*i+1]
                b = (3.7-.3*i)*s
                _powloka(m, G2, D2, b, x0, x1, kol if i != 1 else (GRAFIT if s < .9 else kol), f*1.2)
                for y in (-1, 1):
                    zz = (.9-.4*i)*s
                    q = [(x0+1.*s, y*b, zz-1.7*s), (x1-1.8*s, y*b, zz-1.5*s), (x1-.9*s, y*b, zz+.9*s), (x0+1.*s, y*b, zz+1.7*s)]
                    m.plyta(q if newell(q)[1]*y > 0 else q[::-1], .32*s, GRAFIT if i == 0 else kol, .25*s)
            for y in (-1, 1):
                m.wyciag('y', [(-7*s, 2.2*s), (-2.4*s, -3.2*s), (2.6*s, -3.2*s), (5*s, -.5*s), (4*s, 3.8*s), (-5*s, 6*s), (-7*s, 5*s)], y*2.9*s, y*3.65*s, kol, f*.8)
                m.tarcza_osi((L2, y*3.*s, 0), (0, y, 0), 2.6*s, 1.*s, 18, STAL, GRAFIT, 0)
    # ---- siłowniki między ogniwami
    if lod:
        m.silownik((6.5*s, 0, 4*s), w1(L1*.46, 0, -3.4*s), 1.9*s, (1, 2))
        m.silownik(w1(L1*.36, 0, 7.8*s), w2(-6*s, 0, 5*s), 1.7*s, (2, 3))
    else:
        for y in (-1, 1):
            m.og = 1
            m.pudlo(5.*s, 8.*s, (y*2.3-1.4)*s, (y*2.3+1.4)*s, 3.6*s, 6.*s, GRAFIT, f*.7)
            m.silownik((6.6*s, y*2.3*s, 5.2*s), w1(L1*.46, y*2.3*s, -3.6*s), 1.25*s, (1, 2), .5, n=14)
            m.silownik(w1(L1*.3, y*2.1*s, 8.2*s), w2(-6*s, y*2.1*s, 5.2*s), 1.1*s, (2, 3), .55, n=14)
        m.silownik(w2(L2*.28, 0, 5.8*s), w3(1.2*s, 0, 3.8*s), 1.05*s, (3, 4), .55, n=12)
    # ---- chwytak
    m.og = 4
    with m.uklad(P3, obry=a3):
        _chwytak(m, szczeki, s, dl_szp, f, kol)
        if ladunek and lod < 2:
            ladunek(m)
    # ---- przewody: pierścienie przy przegubach dzielą się między ogniwa
    if lod == 0 and przewody:
        for i in range(przewody):
            y = (i-(przewody-1)/2)*1.3*s
            r = (.44 if i % 2 else .58)*s
            wy = (.4*(i % 2)+.1)*s
            pk = [((-7*s, y, 7.2*s), 1), ((-9.*s, y*1.1, 9.8*s+wy*.5), 1), (w1(-1*s, y*1.1, 9.5*s+wy), 2), (w1(6*s, y, 7.6*s+wy), 2),
                  (w1(L1*.34, y, 8.2*s+wy), 2), (w1(L1*.66, y, 7.4*s+wy), 2), (w1(L1-6*s, y*1.1, 8.6*s+wy*2), 2),
                  (w2(-4*s, y*1.15, 11.*s+wy*2), 3), (w2(5*s, y*1.1, 7.4*s+wy), 3), (w2(L2*.34, y*.9, 5.6*s+wy), 3),
                  (w2(L2*.7, y*.8, 5.*s+wy), 3), (w2(L2-2*s, y*.7, 6.*s+wy), 3), (w3(2.4*s, y*.55, 3.*s), 4)]
            q, seg = splajn([p for p, _ in pk], PODZIAL_PRZEW)
            og = [pk[a][1] if j == 0 or seg[j-1] != a else pk[min(a+1, len(pk)-1)][1] for j, a in enumerate(seg)]
            og[-1] = 4
            m.og = 1
            m.rura(q, r, 7, CIEMNY, og=og)
        for x, wsp in ((L1*.34, w1), (L1*.62, w1), (L2*.36, w2), (L2*.68, w2)):
            m.og = 2 if wsp is w1 else 3
            z = (7.7 if x == L1*.34 else 6.9) if wsp is w1 else (5.1 if x < L2/2 else 4.4)
            b = 3.4*s if wsp is w1 else 2.5*s
            m.belka(wsp(x, -b, (z+1.6)*s), wsp(x, b, (z+1.6)*s), 1.*s, .5*s, GRAFIT)
            for y in (-1, 1):
                m.belka(wsp(x, y*b, (z-1.6)*s), wsp(x, y*b, (z+1.8)*s), .5*s, 1.*s, GRAFIT)
        # lampy robocze pod łokciem i na ramieniu
        m.og = 3
        for y in (-1, 1):
            m.lampa(w2(5*s, y*4.4*s, -1.*s), ode(w3(10*s, 0, 0), w2(5*s, 0, 0)), .8*s)
    m.cz = m.og = 0
    return cz


def _hak(m, y, gr, s, D, z, mat, f, rozw=1.):
    """Zakrzywiona szczęka z grubej blachy; z = ±1: górna albo dolna. Czubek zagięty ku środkowi."""
    zew = [(2.5, 3.6), (.30*D/s, 8.6*rozw), (.58*D/s, 9.6*rozw), (.84*D/s, 7.*rozw), (1.0*D/s, 1.6)]
    wew = [(.93*D/s, 2.4), (.78*D/s, 4.2*rozw), (.56*D/s, 5.*rozw), (.32*D/s, 3.4*rozw), (4., .4)]
    if m.lod:
        zew, wew = [zew[0], zew[2], zew[4]], [wew[2], wew[4]]
    p = [(x*s, z*q*s) for x, q in zew+wew]
    m.wyciag('y', p, y-gr/2, y+gr/2, mat, f)
    return zew


def _szczeka(m, s, D, z, ys, gr, f, rozw=1.):
    for y in ys:
        zew = _hak(m, y*s, gr*s, s, D, z, GRAFIT, f, rozw)
        if m.lod == 0:
            # żółta nakładka na grzbiecie i stalowy kieł
            a, b, c = [(x*s, z*(q-.5)*s) for x, q in zew[:3]]
            p = [(a[0]+1.2*s, a[1]+z*.9*s), b, (c[0]-.6*s, c[1]), (c[0]-1.4*s, c[1]+z*1.5*s), (b[0]-.2*s, b[1]+z*1.5*s), (a[0]+1.*s, a[1]+z*2.2*s)]
            m.wyciag('y', p, (y-gr*.68)*s, (y+gr*.68)*s, ZOLTY, f, pomin=(0, 1))
            m.belka_zb((.86*D, y*s, z*5.*rozw*s), (1.06*D, y*s, z*.6*s), gr*1.25*s, 2.6*s, gr*.5*s, .5*s, STAL)
    y0, y1 = min(ys)*s, max(ys)*s
    if m.lod == 0 and y1 > y0:
        for x, q in ((.36, 6.4), (.66, 7.2)):
            m.pret((x*D, y0, z*q*rozw*s), (x*D, y1, z*q*rozw*s), .8*s, STAL, 8)


def _chwytak(m, rodzaj, s, D, f, kol):
    """Końcówka robocza w układzie chwytaka: +X w stronę pracy."""
    if rodzaj == 'szpony':
        if m.lod == 1:
            m.belka_zb((-1.5*s, 0, 0), (6*s, 0, 0), 6*s, 6*s, 9*s, 7*s, GRAFIT, konce=False)
            _szczeka(m, s, D, 1, (-3.1, 3.1), 2.4, f)
            for y in (-1, 1):      # żółte grzbiety szczęk i piasty
                m.belka((3.4*s, y*3.1*s, 5.6*s), (.56*D, y*3.1*s, 10.2*s), 2.8*s, 1.6*s, ZOLTY)
                m.pudlo(.8*s, 6.6*s, y*4.1*s-1.*s, y*4.1*s+1.*s, -3.4*s, 3.8*s, ZOLTY, dol=True)
            _szczeka(m, s, D, -1, (0,), 3., f)
            return
        m.wyciag('y', [(-2.4*s, -1.8*s), (2*s, -3.2*s), (5*s, -3.6*s), (5*s, 3.6*s), (2*s, 4.2*s), (-2.4*s, 2*s)], -2.6*s, 2.6*s, GRAFIT, f)
        for y in (-1, 1):
            m.wyciag('y', [(1.2*s, -2.6*s), (6.4*s, -4*s), (7.6*s, 0), (6.4*s, 4.4*s), (1.2*s, 3.8*s)], y*3.*s, y*4.9*s, kol, f)
            m.tarcza_osi((4.2*s, y*4.9*s, 0), (0, y, 0), 2.3*s, .9*s, 16, STAL, GRAFIT, 0)
        _szczeka(m, s, D, 1, (-3.1, 3.1), 1.7, f)
        _szczeka(m, s, D, -1, (-1.2, 1.2), 1.7, f, .92)
        for y in (-1, 1):
            m.silownik((1.*s, y*1.3*s, 5.2*s), (D*.46, y*2.1*s, 9.6*s), .75*s, (None, None), .5, n=10)
        m.silownik((1.*s, 0, -4.4*s), (D*.44, 0, -8.6*s), .75*s, (None, None), .5, n=10)
        # nóż do prętów zbrojeniowych między szczękami
        m.wyciag('y', [(6*s, -1.8*s), (D*.46, -2.6*s), (D*.55, -.3*s), (D*.44, .3*s), (D*.5, 1.8*s), (6*s, 1.8*s)], -.6*s, .6*s, STAL, .2*s)
    elif rodzaj == 'widly':
        # chwytak do wiązek wlewków: rama i pary palców
        if m.lod == 1:
            m.belka((-1*s, 0, 0), (7*s, 0, 0), 5*s, 5*s, GRAFIT)
            m.pudlo(6*s, 9*s, -9*s, 9*s, -2*s, 2*s, kol, dol=True)
            for y in (-1, 1):
                m.belka((8*s, y*8*s, 0), (D, y*7*s, 0), 1.6*s, 6*s, GRAFIT, konce=False)
            return
        m.wyciag('y', [(-2.2*s, -1.8*s), (4*s, -2.6*s), (7*s, -2.6*s), (7*s, 2.6*s), (4*s, 2.6*s), (-2.2*s, 2*s)], -2.4*s, 2.4*s, GRAFIT, f)
        m.obrot((6.6*s, 0, 0), (1, 0, 0), [(3.6*s, 0), (3.6*s, 1.4*s-f), (3.6*s-f, 1.4*s), (0, 1.4*s)], 18, [STAL, STAL, STAL], [0, 127, 0])
        m.pudlo(7.8*s, 10.6*s, -10*s, 10*s, -1.9*s, 1.9*s, kol, f, dol=True)
        for y in (-1, 1):
            m.plyta([(10.6*s, y*3*s-2*s, -1.2*s), (10.6*s, y*3*s+2*s, -1.2*s), (10.6*s, y*3*s+2*s, 1.2*s), (10.6*s, y*3*s-2*s, 1.2*s)], .3*s, PASY, .2*s)
            for z in (-1, 1):
                g = [(9.2*s, y*8.4*s, z*3.*s), (D*.62, y*9.2*s, z*3.4*s), (D*.9, y*8.8*s, z*3.2*s), (D, y*6.6*s, z*3.*s)]
                for i in range(3):
                    m.belka_zb(g[i], g[i+1], 1.5*s, 2.6*s, 1.3*s, (2.4 if i < 2 else 1.2)*s, GRAFIT if i else kol, f*.7)
                m.pudlo(8*s, 10.4*s, y*8.4*s-1.2*s, y*8.4*s+1.2*s, z*3*s-1.5*s, z*3*s+1.5*s, GRAFIT, f*.7, dol=True)
            m.silownik((9*s, y*3.4*s, 0), (D*.6, y*8.6*s, 0), .55*s, (None, None), .55, n=8)
    elif rodzaj == 'szczypce':
        # prosty chwytak robotów: dwie szczęki
        if m.lod == 1:
            m.belka((-1*s, 0, 0), (6*s, 0, 0), 5*s, 5*s, GRAFIT)
            for z in (-1, 1):
                m.belka_zb((5*s, 0, z*2.4*s), (D, 0, z*1.6*s), 5.*s, 3.6*s, 3*s, 1.4*s, GRAFIT, konce=False)
            return
        m.wyciag('y', [(-2.2*s, -1.8*s), (3*s, -3*s), (6.4*s, -3.4*s), (6.4*s, 3.4*s), (3*s, 3.4*s), (-2.2*s, 2*s)], -2.4*s, 2.4*s, GRAFIT, f)
        m.obrot((6*s, 0, 0), (1, 0, 0), [(3.8*s, 0), (3.8*s, 1.6*s), (0, 1.6*s)], 12, [STAL, GRAFIT], [0, 0])
        for z in (-1, 1):
            for y in (-1, 1):
                g = [(6.6*s, y*1.9*s, z*2.6*s), (D*.55, y*2.1*s, z*6.2*s), (D*.84, y*2*s, z*5.*s), (D, y*1.9*s, z*1.2*s)]
                for i in range(3):
                    m.belka_zb(g[i], g[i+1], (1.7-.2*i)*s, (3-.4*i)*s, (1.5-.2*i)*s, (2.6-.7*i)*s, kol if i == 0 else GRAFIT, 0)
            m.belka((D*.7, -2*s, z*5.6*s), (D*.7, 2*s, z*5.6*s), 1.1*s, 1.1*s, STAL)


def wentylator(m, nazwa, p, os, r, wys=2.4, lop=8, mat=GRAFIT, obr=ZOLTY):
    """Wentylator w obudowie z wirującymi łopatami (część 'wirnik') i kratą z prętów."""
    os = jed(os)
    cz = m.czesc(nazwa, 'wirnik', [(dod(p, raz(os, wys*.4)), os)])
    if m.lod == 1:
        m.obrot(p, os, [(r*1.14, 0), (r*1.08, wys), (r, wys), (r, wys*.35), (0, wys*.35)], 10, [mat, obr, CIEMNY, CIEMNY])
        ls = 4
    else:
        m.obrot(p, os, [(r*1.2, 0), (r*1.2, wys*.34), (r*1.1, wys*.4), (r*1.1, wys), (r, wys), (r, wys*.05), (0, wys*.05)], 28,
                [mat, mat, mat, obr, CIEMNY, CIEMNY], [0, 127, 0, 40, 0, 0])
        ls = lop
    s, t = uklad_osi(os)
    with m.ogniwo(cz, 1):
        if m.lod == 0:
            m.obrot(p, os, [(r*.2, wys*.12), (r*.2, wys*.62), (r*.12, wys*.76), (0, wys*.76)], 12, [STAL, STAL, STAL], [0, 60, 0])
        for i in range(ls):
            a = 2*PI*i/ls
            u = dod(raz(s, math.cos(a)), raz(t, math.sin(a)))
            v = krz(os, u)
            w = r*(.24 if m.lod == 0 else .42)
            q = [dod(p, dod(raz(u, r*.18), dod(raz(v, -w*.5), raz(os, wys*.62)))), dod(p, dod(raz(u, r*.95), dod(raz(v, -w*.62), raz(os, wys*.5)))),
                 dod(p, dod(raz(u, r*.95), dod(raz(v, w*.62), raz(os, wys*.3)))), dod(p, dod(raz(u, r*.18), dod(raz(v, w*.4), raz(os, wys*.2))))]
            m.wielokat(q, STAL)
    if m.lod == 0:
        for i in range(5):
            y = (i-2)*r*.38
            d = math.sqrt(max(0, r*r-y*y))
            for a, b in ((s, t), (t, s)) if i == 2 else ((s, t),):
                m.pret(dod(p, dod(raz(a, -d), dod(raz(b, y), raz(os, wys*.97)))), dod(p, dod(raz(a, d), dod(raz(b, y), raz(os, wys*.97)))), r*.022+.05, GRAFIT)
    return cz


def walec_zebaty(m, nazwa, p, q, r, zab, rzedy, wrzedzie, faza0=0., skret=.5):
    """Walec kruszarki z zębami w śrubowych rzędach (część 'walec'). Zęby pochylone w stronę dodatniego obrotu wokół osi p → q."""
    os = jed(ode(q, p))
    D = dl(ode(q, p))
    cz = m.czesc(nazwa, 'walec', [(mie(p, q, .5), os)])
    s, t = uklad_osi(os)
    with m.ogniwo(cz, 1):
        if m.lod == 2:
            m.pret(p, q, r+zab*.5, CIEMNY, 6)
            return cz
        if m.lod == 1:
            # gwiaździsty przekrój skręcony wzdłuż osi
            n, k = 9, 5
            for i in range(k):
                a0, a1 = 2*PI*skret*i/k, 2*PI*skret*(i+1)/k
                A, B = [], []
                for j in range(2*n):
                    rr = r+zab*.8 if j % 2 else r
                    for lst, a, h in ((A, a0, D*i/k), (B, a1, D*(i+1)/k)):
                        f = a+PI*j/n
                        lst.append(dod(p, dod(raz(os, h), dod(raz(s, rr*math.cos(f)), raz(t, rr*math.sin(f))))))
                for j in range(2*n):
                    w = [A[j], A[(j+1) % (2*n)], B[(j+1) % (2*n)], B[j]]
                    m.wielokat(w, STAL if (i+j//2) % 2 else CIEMNY)
            return cz
        m.obrot(p, os, [(r*.98, 0), (r*.98, D)], 22, CIEMNY)
        for i in range(rzedy):
            h = D*(i+.5)/rzedy
            dz = D/rzedy
            b = dz*.3
            if i % 4 == 0:
                m.obrot(p, os, [(r*.97, h-b), (r*1.1, h-b*.8), (r*1.1, h+b*.8), (r*.97, h+b)], 22, [STAL, STAL, STAL], [70, 0, 70])
            for j in range(wrzedzie):
                a = 2*PI*(j/wrzedzie+skret*i/rzedy+(i % 2)*.5/wrzedzie)+faza0
                u = dod(raz(s, math.cos(a)), raz(t, math.sin(a)))
                v = krz(os, u)
                c = dod(p, raz(os, h))

                def P(ru, rv, ro): return dod(c, dod(raz(u, ru), dod(raz(v, rv), raz(os, ro))))
                g = zab*.62
                # dłuto: cztery boki zbiegające się w krawędź tnącą
                V = [P(r, -g, -b), P(r, g*.8, -b), P(r, g*.8, b), P(r, -g, b), P(r+zab, g*.9, -b*.55), P(r+zab, g*.9, b*.55)]
                m.bryla(V, [[3, 2, 1, 0], [0, 1, 4], [1, 2, 5, 4], [2, 3, 5], [3, 0, 4, 5]], STAL, 0, pomin=(0,))
        for h, z in ((0, -1), (D, 1)):
            m.obrot(dod(p, raz(os, h)), raz(os, z), [(r*1.12, -1.2), (r*1.12, .4), (r*.5, .4), (r*.42, 1.6), (0, 1.6)], 20, [GRAFIT, GRAFIT, STAL, STAL])
    return cz


def mieszek(m, x0, x1, b, z0, z1, scie=7., faldy=9, wg=1.6):
    """Harmonijkowa osłona przegubu: ośmiokątne pierścienie na przemian większe i mniejsze."""
    if m.lod == 2:
        m.wyciag('x', [(-b, z0), (b, z0), (b, z1), (-b, z1)], x0, x1, CIEMNY, pomin=(0, 'a', 'b'))
        return
    n = faldy if m.lod == 0 else 3
    ring = []
    for i in range(2*n+1):
        d = wg if i % 2 else 0
        c = scie*(1-.0*d)
        B, a, g = b-d, z0+d, z1-d
        x = x0+(x1-x0)*i/(2*n)
        ring.append([(x, -B+c, a), (x, B-c, a), (x, B, a+c), (x, B, g-c), (x, B-c, g), (x, -B+c, g), (x, -B, g-c), (x, -B, a+c)])
    for a, b2 in zip(ring, ring[1:]):
        for j in range(1 if m.lod else 0, 8):
            if m.lod and j == 0:
                continue
            q = [a[j], a[(j+1) % 8], b2[(j+1) % 8], b2[j]]
            n1 = newell(q)
            sr = (0, (q[0][1]+q[1][1])/2, (q[0][2]+q[1][2])/2-(z0+z1)/2)
            m.wielokat(q if il(n1, sr) > 0 else q[::-1], CIEMNY)
    if m.lod == 0:
        # stalowe obręcze na grzbietach fałd
        for i in range(0, 2*n+1, 4):
            r = ring[i]
            for j in range(1, 8):
                m.pret(r[j], r[(j+1) % 8], .28, STAL)


def komin(m, x, y, z0, z1, r0, r1, n=16, pasy=True, zar=False):
    """Komin z kołnierzami, opaską ostrzegawczą i lampką."""
    H = z1-z0
    if m.lod:
        k = 8
        m.obrot((x, y, z0), (0, 0, 1), [(r0+(r1-r0)*t, H*t) for t in (0, .23, .4, .63, .84, 1)], k, [GRAFIT, STAL, GRAFIT, GRAFIT, PASY if pasy else GRAFIT])
        m.obrot((x, y, z1-.1), (0, 0, 1), [(r1, 0), (0, 0)], k, CIEMNY)
        return
    def r(t): return r0+(r1-r0)*t
    pr, mt, st = [(r0*1.3, 0), (r0*1.3, 1.2), (r0*1.05, 1.8)], [GRAFIT, GRAFIT], [0, 127]
    for i in range(1, 5):
        t = i/5
        pr += [(r(t-.17 if i > 1 else .03), H*(t-.17 if i > 1 else .03)), (r(t), H*t-.6), (r(t)*1.1, H*t-.5), (r(t)*1.1, H*t+.5)]
        mt += [STAL, GRAFIT if i % 2 else STAL, STAL, STAL]
        st += [60, 0, 60, 0]
    pr += [(r(.86), H*.86), (r(1), H*.985), (r1*1.14, H*.985), (r1*1.14, H), (r1*.8, H), (r1*.76, H-3), (0, H-3)]
    mt += [GRAFIT, PASY if pasy else GRAFIT, GRAFIT, GRAFIT, STAL, CIEMNY, ZAR if zar else CIEMNY]
    st += [0, 0, 0, 90, 90, 0, 0]
    m.obrot((x, y, z0), (0, 0, 1), pr, n, mt, st)
    m.drabina((x-r0*1.12, y, z0+2), (x-r1*1.2, y, z1-1), (0, 1, 0))
    for i in (2, 4):
        t = i/5
        R = r(t)*1.1+2.2
        m.obrot((x, y, z0+H*t+.5), (0, 0, 1), [(r(t)*1.05, 0), (R, 0), (R, .3)], 10, [POMOST, ZOLTY])
        q = [(x+R*math.cos(2*PI*j/10), y+R*math.sin(2*PI*j/10), z0+H*t+.6) for j in range(10)]
        m.porecz(q, 1.6, 9, zam=True, lekka=True)
    m.pudlo(x+r1*1.14, x+r1*1.14+.7, y-.4, y+.4, z1-1.6, z1-.4, CZUJNIK, dol=True)


def zbiornik(m, x, y, z0, z1, r, mat=STAL, op=ZOLTY, n=20, nogi=3.5, stoz=4.):
    """Silos: stożkowy dół na nogach, kopuła, opaski, właz."""
    if m.lod:
        k, a, b = 10, nogi+stoz, z1-z0-r*.5
        m.obrot((x, y, z0), (0, 0, 1), [(r*.6, 0), (r, a), (r*1.03, a+2), (r, a+2), (r, b-2), (r*1.03, b-.3), (r*.7, b+r*.36), (r*.28, b+r*.5+1.4), (0, b+r*.5+1.4)], k,
                [CIEMNY, op, None, mat, op, mat, mat, GRAFIT])
        return
    H = z1-z0
    a, b = nogi+stoz, H-r*.5
    pr = [(r*.3, nogi*.5), (r*.3, nogi), (r, a), (r*1.05, a+.5), (r*1.05, a+2), (r, a+2.1), (r, (a+b)/2-.5), (r*1.04, (a+b)/2), (r, (a+b)/2+.5), (r, b-2),
          (r*1.05, b-1.9), (r*1.05, b-.3), (r*.7, b+r*.36), (r*.28, b+r*.5), (r*.28, b+r*.5+1.4), (0, b+r*.5+1.4)]
    mt = [GRAFIT, mat, op, op, op, mat, GRAFIT, GRAFIT, mat, op, op, mat, mat, GRAFIT, GRAFIT]
    m.obrot((x, y, z0), (0, 0, 1), pr, n, mt, [0, 0, 60, 0, 60, 0, 40, 40, 0, 60, 0, 0, 0, 0, 0])
    for i in range(6):
        f = 2*PI*(i+.5)/6
        c, s = math.cos(f), math.sin(f)
        m.belka((x+c*r*1.02, y+s*r*1.02, z0), (x+c*r*1.02, y+s*r*1.02, z0+a+1.2), .8, .8, GRAFIT)
        f2 = 2*PI*(i+1.5)/6
        m.pret((x+c*r*1.02, y+s*r*1.02, z0+.4), (x+math.cos(f2)*r*1.02, y+math.sin(f2)*r*1.02, z0+a), .16, STAL)
    m.drabina((x+r*1.12, y, z0), (x+r*1.12, y, z0+b), (0, 1, 0))
    q = [(x+r*.9*math.cos(2*PI*j/10), y+r*.9*math.sin(2*PI*j/10), z0+b+r*.2) for j in range(10)]
    m.porecz(q, 1.6, 9, zam=True, lekka=True)


def kolnierz_rury(m, p, d, r, mat=STAL, n=12):
    """Kołnierz na rurze w punkcie p."""
    if m.lod == 0:
        m.obrot(p, d, [(r*.98, -.6), (r*1.2, -.4), (r*1.2, .4), (r*.98, .6)], n, mat, [0, 60, 0])


def agregat(m, x, y, z, dx, dy, dz, zolty=False):
    """Szafa urządzeń: pudło z żaluzją, klapą i uchwytami; wypełnia pokłady."""
    k = ZOLTY if zolty else GRAFIT
    m.sciety(x-dx/2, x+dx/2, y-dy/2, y+dy/2, z, z+dz, min(dx, dz)*.08, min(dy, dz)*.08, k, .22)
    if m.lod:
        return
    t = .08*min(dy, dz)
    for sgn in (-1, 1):
        Y = y+sgn*(dy/2-t*.35)
        q = [(x-dx*.4, Y, z+dz*.22), (x+dx*.05, Y, z+dz*.22), (x+dx*.05, Y-sgn*t*.5, z+dz*.8), (x-dx*.4, Y-sgn*t*.5, z+dz*.8)]
        m.zaluzja(q if newell(q)[1]*sgn > 0 else [q[1], q[0], q[3], q[2]], 5, STAL if zolty else GRAFIT, gl=.35)
        q = [(x+dx*.12, Y, z+dz*.15), (x+dx*.42, Y, z+dz*.15), (x+dx*.42, Y-sgn*t*.6, z+dz*.82), (x+dx*.12, Y-sgn*t*.6, z+dz*.82)]
        m.plyta(q if newell(q)[1]*sgn > 0 else q[::-1], .25, GRAFIT if zolty else ZOLTY, .15)
    m.pudlo(x-dx*.3, x+dx*.1, y-dy*.25, y+dy*.25, z+dz, z+dz+.5, CIEMNY)
    m.obrot((x+dx*.28, y, z+dz), (0, 0, 1), [(min(dx, dy)*.14, 0), (min(dx, dy)*.14, .9), (0, .9)], 10, [STAL, GRAFIT])


def pas_burtowy(m, x0, x1, kolory, ukos=2.2):
    """Pas nad gąsienicami (y 60…100, z 30…46), jednakowy w trzech sekcjach, z pochylonymi płytami."""
    lod = m.lod
    m.wyciag('x', [(60, 30), (94, 30), (100, 35), (100, 43), (97, 46), (60, 46)], x0, x1, GRAFIT, .7, pomin=(5,))
    b = x1[0]+35*x1[1]+43*x1[2] if isinstance(x1, tuple) else x1
    L = b-x0-3
    n = round(L/12.6)
    xs = [x0+1.5+L*t for t in m.podzial(n, .3)]
    for i, (a, b) in enumerate(zip(xs, xs[1:])):
        k = kolory.get(i, GRAFIT)
        if lod and k == GRAFIT:
            continue
        u0 = ukos if i else 0
        u1 = ukos if i < n-1 else 0
        q = [(a+.2+u0, 100, 35.4), (b-.2+u1, 100, 35.4), (b-.2-u1, 100, 42.6), (a+.2-u0, 100, 42.6)]
        m.plyta(q[::-1] if newell(q)[1] < 0 else q, .8, k, .35)
        if lod == 0 and i % 2:
            q = [(a+.4, 94.4, 30.33), (b-.4, 94.4, 30.33), (b-.4, 99.6, 34.67), (a+.4, 99.6, 34.67)]
            m.plyta(q if newell(q)[1] > 0 else q[::-1], .4, GRAFIT, .25)


def kolnierz_przegubu(m, x0, x1, b, z0, z1, gb, gz, mat=GRAFIT):
    """Obudowa, w którą wchodzi mieszek sąsiedniej sekcji: rama z ciemnym wnętrzem, otwarta w stronę x1."""
    g = 1 if x1 > x0 else -1
    a, c = min(x0, x1), max(x0, x1)
    py = {('a', 'b')[g > 0]: PASY} if m.lod == 0 else None
    for s in (1, -1):
        m.wyciag('x', [(s*b, z0-gz), (s*(b+gb), z0-gz), (s*(b+gb), z1-2), (s*(b+gb-7), z1+gz), (s*b, z1+gz)], a, c, mat, .8, pomin=(0,), maty={4: CIEMNY})
    m.pudlo(a, c, -b, b, z1, z1+gz, mat, .8, dol=True, maty={0: CIEMNY})
    m.wielokat([(a, -b, z0), (c, -b, z0), (c, b, z0), (a, b, z0)], CIEMNY)
    t = a+.3 if g > 0 else c-.3
    q = [(t, -b, z0), (t, b, z0), (t, b, z1), (t, -b, z1)]
    m.wielokat(q if g > 0 else q[::-1], CIEMNY)
    if m.lod == 1:
        zt = z1+gz+.6
        for y0, y1 in ((-b*.95, -b*.5), (b*.5, b*.95)):
            m.wielokat([(a+1.4, y0+3, zt), (a+(c-a)*.36, y0+3, zt), (a+(c-a)*.36, y1-3, zt), (a+1.4, y1-3, zt)], ZOLTY)
        q = [(x1+g*.6, -b, z1+2), (x1+g*.6, b, z1+2), (x1+g*.6, b, z1+gz-2), (x1+g*.6, -b, z1+gz-2)]
        m.wielokat(q if g > 0 else q[::-1], PASY)
        return
    # dach: płyty w trzech rzędach, żaluzje, klapy
    zt = z1+gz
    m.plyty([(a+1, -b, zt), (c-1, -b, zt), (c-1, b, zt), (a+1, b, zt)], [0, .36, .68, 1], [0, .13, .3, .43, .57, .7, .87, 1],
            lambda i, j: ZOLTY if j in (1, 5) and i == 0 else None if j == 3 and i == 1 else GRAFIT, .7, .5, .35)
    u0, u1 = a+1+(c-a-2)*.38, a+1+(c-a-2)*.66
    m.zaluzja([(u0, -b*.13, zt), (u1, -b*.13, zt), (u1, b*.13, zt), (u0, b*.13, zt)], 5, gl=.7, rama=STAL)
    for y in (-b*.65, b*.65):
        m.obrot((c-(c-a)*.17, y, zt+.6), (0, 0, 1), [(2.6, 0), (2.6, .7), (2.1, 1.1), (0, 1.1)], 12, [STAL, STAL, GRAFIT], [0, 90, 0])
    for s in (1, -1):
        yb = s*(b+gb)
        for x0_, x1_, h0, h1, k in ((a+1, (a+c)/2-.3, z0+36, z1-3, GRAFIT), ((a+c)/2+.3, c-1, z0+36, z1-3, GRAFIT)):
            q = [(x0_, yb, h0), (x1_, yb, h0), (x1_, yb, h1), (x0_, yb, h1)]
            m.plyta(q if newell(q)[1]*s > 0 else q[::-1], .8, k, .4)
        m.porecz([(a+1, s*(b+1), zt), (c-1, s*(b+1), zt)], 1.8, 6)
        m.drabina((c-3, yb+s*1.2, z0+36), (c-3, yb+s*1.2, z1-2), (1, 0, 0))
    # pas ostrzegawczy na obrzeżu i światła nad wlotem
    X = x1+g*.02
    for y0, y1, h0, h1 in ((-b-gb+8, b+gb-8, z1+2, z1+gz-2), (b+2.5, b+gb-2.5, z0+4, z1-6), (-b-gb+2.5, -b-2.5, z0+4, z1-6)):
        q = [(X, y0, h0), (X, y1, h0), (X, y1, h1), (X, y0, h1)]
        m.plyta(q if g > 0 else q[::-1], .6, PASY, .3)
    for i in range(4):
        m.lampa((x1+g*1.5, -b*.8+b*1.6*i/3, z1+gz+1.4), (g, 0, -.7), 1.3)


def forma(m, x, y, z, stan, dx=9, dy=11, dz=5.5):
    """Wlewnica na przenośniku: skrzynia z otwartym wierzchem; stan = rodzaj wsadu (STOP, ZAR, WLEWEK)."""
    if m.lod:
        m.pudlo(x-dx/2, x+dx/2, y-dy/2, y+dy/2, z, z+dz, GRAFIT, maty={2: stan})
        return
    g = 1.1
    for s in (-1, 1):
        m.wyciag('y', [(x+s*(dx/2+.5), z), (x+s*dx/2, z+dz), (x+s*(dx/2-g), z+dz), (x+s*(dx/2-g), z)], y-dy/2, y+dy/2, GRAFIT, .22, pomin=(3,))
        m.wyciag('x', [(y+s*dy/2, z), (y+s*dy/2, z+dz), (y+s*(dy/2-g), z+dz), (y+s*(dy/2-g), z)], x-dx/2+g, x+dx/2-g, GRAFIT, pomin=(3, 'a', 'b'))
        m.pudlo(x-1, x+1, y+s*(dy/2+.7)-.7, y+s*(dy/2+.7)+.7, z+dz*.45, z+dz*.8, STAL, dol=True)
        for w in (-1, 1):      # żebra tylko na zewnątrz ścian, nie przez wsad
            m.pudlo(x+s*dx*.28-.5, x+s*dx*.28+.5, y+w*(dy/2+.25)-.3, y+w*(dy/2+.25)+.3, z, z+dz*.9, GRAFIT)
    h = z+dz-(.9 if stan != WLEWEK else .5)
    m.wielokat([(x-dx/2+g, y-dy/2+g, h), (x+dx/2-g, y-dy/2+g, h), (x+dx/2-g, y+dy/2-g, h), (x-dx/2+g, y+dy/2-g, h)], stan)


def wlewek(m, x, y, z, dl_, sz, wy, mat=WLEWEK, kier='x', ostry=False):
    """Pojedynczy wlewek stali albo kostka betonu ze sfazowanymi krawędziami."""
    dx, dy = (dl_, sz) if kier == 'x' else (sz, dl_)
    m.pudlo(x-dx/2, x+dx/2, y-dy/2, y+dy/2, z, z+wy, mat, 0 if ostry else .25 if mat == WLEWEK else .35)


def walki(m, x0, x1, y0, y1, z0, z1, krok, r=.9, n=6):
    """Rolki przenośnika w poprzek osi X między x0 a x1 na wysokości z0…z1 (oś rolki)."""
    if m.lod:
        return
    k = max(1, round(abs(x1-x0)/krok))
    for i in range(k+1):
        t = i/k
        m.pret((x0+(x1-x0)*t, y0, z0+(z1-z0)*t), (x0+(x1-x0)*t, y1, z0+(z1-z0)*t), r, STAL, n)


def radiator(m, p, dx, wys, kat, strona, zeber=12, ramka=ZOLTY):
    """Pochylony blok chłodnicy: żebra w ramie; p = środek dolnej krawędzi, kat od pionu na zewnątrz."""
    a = math.radians(kat)
    c, s = math.cos(a), math.sin(a)
    x, y, z = p
    st = strona

    def P(u, v, w=0.): return (x+u, y+st*(-v*s+w*c), z+v*c+w*s)
    q = [P(-dx/2, 0), P(dx/2, 0), P(dx/2, wys), P(-dx/2, wys)]
    q = q if newell(q)[1]*st > 0 else q[::-1]
    b = 2.2
    V = [P(u, v, w) for w in (-b, 0) for u, v in ((-dx/2, 0), (dx/2, 0), (dx/2, wys), (-dx/2, wys))]
    m.bryla(V, [[0, 1, 2, 3], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]], GRAFIT, .3, maty={1: CIEMNY})
    if m.lod == 1:
        for i in range(6):
            u = -dx/2+dx*(i+.5)/6
            w = [P(u-dx*.05, 1.5, 1.6), P(u+dx*.05, 1.5, 1.6), P(u+dx*.05, wys-1.5, 1.6), P(u-dx*.05, wys-1.5, 1.6)]
            m.wielokat(w if newell(w)[1]*st > 0 else w[::-1], STAL)
        for v in (.6, wys-.6):
            m.pret(P(-dx/2, v, 1.), P(dx/2, v, 1.), 1.7, STAL, 4)
        return
    for i in range(zeber):
        u = -dx/2+1.2+(dx-2.4)*i/(zeber-1)
        m.belka_zb(P(u, 1.6, 1.), P(u, wys-1.6, 1.), .4, 3.4, .4, 2.6, STAL if i % 4 else GRAFIT)
    for v in (.6, wys-.6):
        m.walec(P(-dx/2-.6, v, 1.), P(dx/2+.6, v, 1.), 1.5, 8, STAL)
        for u in (-dx*.3, dx*.3):
            m.belka(P(u-.7, v, 1.), P(u+.7, v, 1.), 3.6, 3.6, ramka)
    for v in (.36, .68):
        m.belka(P(-dx/2, wys*v, 2.7), P(dx/2, wys*v, 2.7), .7, .7, GRAFIT)


def wieza_schodowa(m, x, y, z0, z1, dx=9, dy=5, pietra=None):
    """Klatka schodowa ze stalowych słupów z biegami na zmianę i podestami."""
    n = pietra or max(1, round((z1-z0)/7))
    h = (z1-z0)/n
    if m.lod == 1:
        for i in range(n):
            a, b = (x-dx/2, x+dx/2) if i % 2 == 0 else (x+dx/2, x-dx/2)
            m.belka((a, y, z0+h*i), (b, y, z0+h*(i+1)), dy*.5, .8, ZOLTY, konce=False)
        return
    for sx in (-1, 1):
        for sy in (-1, 1):
            m.pret((x+sx*(dx/2+1.6), y+sy*dy/2, z0), (x+sx*(dx/2+1.6), y+sy*dy/2, z1+1.8), .28, GRAFIT, 4)
    for i in range(n):
        s = 1 if i % 2 == 0 else -1
        yy = y+s*dy/4
        z = z0+h*i
        m.schody((x-s*dx/2, yy, z), (x+s*dx/2, yy, z+h), dy*.42, (0, 1, 0), krok=1.15)
        X = x+s*(dx/2+.8)
        m.pudlo(X-1.2, X+1.2, y-dy/2, y+dy/2, z+h-.4, z+h, POMOST, dol=True)
        m.porecz([(X+s*1.1, y-dy/2, z+h), (X+s*1.1, y+dy/2, z+h)], 1.6, 3)
