# POJAZDY MIASTA — składanie modeli. Każda funkcja przyjmuje `lod` (0 z bliska, 1 średnio, 2 daleko) i oddaje `Siatka`.
# Wszystkie poziomy powstają z tych samych linii nadwozia; różnią się gęstością próbek i listą drobnych części.
import numpy as np
from siatka import Siatka, A, M, S, norm, obrot, PI
from karoseria import Poszycie, wneka_kola
from czesci import *
import nadwozia as NW

NAPIS = {}


def napis(t, h, g=1):
    """Napis z kroju pisma Blendera (z pamięcią); bez Blendera pusta tablica."""
    k = (t, h, g)
    if k not in NAPIS:
        try: import scena; NAPIS[k] = scena.napis(t, h, g)
        except ImportError: NAPIS[k] = np.zeros((0, 3, 3))
    return NAPIS[k]


def siec(p, lod, gt=(12, 14, 12), v2=(1, 2, 3.5, 4, 5, 6), v1=None):
    """Podstawowa gęstość linii: gładka z bliska, sama rzeźba średnio, obrys i podział barw daleko."""
    n = p.n
    if lod == 0: a, b, c = gt; v = [k + f for k in range(n.K - 1) for f in (0, .125, .25, .5, .75, .875)]
    elif lod == 1: a, b, c = 5, 5, 5; v = v1 or [k + f for k in range(n.K - 1) for f in (0, .5)][1:]
    else: a, b, c = 2, 2, 2; v = [*v2, n.K - 1]
    p.linie_t(np.linspace(0, 1, a + 1), np.linspace(1, 2, b + 1), np.linspace(2, 3, c + 1)).linie_v(v)
    if lod == 2: p.v.discard(0.0); p.v.add(v2[0])
    return p


def kola4(sk, xp, xt, y, R, w, Rt=None, wt=None, **k):
    for x, q in ((xp, 'P'), (xt, 'T')):
        r, s = (R, w) if q == 'P' else (Rt or R, wt or w)
        for z, b in ((1, 'L'), (-1, 'P')): kolo(sk, f'kolo{q}{b}', (x, y * z, r), r, s, x == xp, **k)


def wanna(sk, nd, x0, x1, z, v=5.0, gr=.05, mat='tapicerka', n=14):
    """Wnętrze poniżej pasa okien: boki drzwi od środka i podłoga między x0 (przód) a x1 (tył)."""
    if sk.lod: return
    t = nd.t_dla_x(np.linspace(x0, x1, n + 1), v); g = nd.S(t, np.full_like(t, v)) - nd.N(t, np.full_like(t, v)) * gr * .4; g[:, 1] = np.maximum(g[:, 1] - gr * .5, 0); d = g.copy(); d[:, 2] = z; d[:, 1] *= .95; s = (g + d) / 2 - A(0, .03, 0); s[:, 2] = np.maximum(g[:, 2] - .22, z + .02)
    od = sk.znak()
    for a, b, m in ((g, s, 'skora' if mat == 'tapicerka' else mat), (s, d, 'tapicerka')): sk.kw(np.stack([a[1:], a[:-1], b[:-1], b[1:]], 1), m, A(0, -1, .15))
    o = d * A(1, 0, 1); sk.kw(np.stack([d[:-1], d[1:], o[1:], o[:-1]], 1), 'tapicerka', A(0, 0, 1))
    for i, zn in ((0, -1), (-1, 1)): q = np.array([g[i], d[i], o[i], o[i] * A(1, 1, 0) + A(0, 0, g[i][2])]); q = q[::-1] if zn > 0 else q; sk.kw([q], 'tapicerka', A(zn, 0, 0))
    sk.odbij(od)


def czujnik_dachu(sk, nd, x, w=.20, dl=.34, h=.045):
    """Opływowa czapka czujników przy przedniej krawędzi dachu."""
    z = lambda q: float(nd.L[-1].z(q)); ks = [(.5, .15, .05), (.38, .62, .62), (.12, .95, 1.0), (-.15, 1.0, .95), (-.5, .55, .10)]
    if sk.lod == 0: sk.loft([owal((x + dl * a, 0, z(x + dl * a) - .004), w * b, 2 * h * c, 14, 2.6) for a, b, c in ks[::-1]], 'polysk', 60)


def kier(sk, dodaj):
    """Kierunkowskaz: `dodaj(sk)` robi element po lewej (+y); po prawej staje jego odbicie z prawym kierunkowskazem."""
    od = sk.znak(); dodaj(sk); n = len(sk.P); sk.odbij(od)
    for i in range(od, len(sk.P)): sk.D[i][sk.D[i][:, 1] == S['kierL'], 1] = S['kierL'] if i < n else S['kierP']


def przed_kolem(nd, x, R, v):
    """t, w którym listwa na linii v musi się skończyć, żeby nie wejść na otwór przedniego koła."""
    return float(nd.t_dla_x(x + R + .02, v))


def para(sk, f):
    od = sk.znak(); f(sk); sk.odbij(od)


# ═══════════════════════════════════════════════════════════ OSOBOWE NA KOŁACH

def osobowy(lod, nd, c):
    """Wspólna budowa samochodu osobowego z tabeli `c` (opis pól przy modelach niżej)."""
    sk = Siatka(lod); p = siec(Poszycie(nd), lod, v2=(1, 2, 3.5, 4, 5, 5.42, 6)); L0 = lod == 0; D = [float(nd.tx(x)) for x in c['drzwi']]; R, Rt = c['R'], c.get('Rt', c['R']); xp, xt = c['xp'], c['xt']
    dol = c.get('dol', 2); p.maluj(0, 3, 0, dol, 'grafit'); szk = 'szyba' if L0 else 'szybaPelna'; p.maluj(0, 3, 5.0 if lod < 2 else 5.42, 6.0, szk)      # z daleka węższy pas szyb, żeby auto było barwą, a nie ciemną plamą
    if L0:
        p.maluj(0, 3, 5.0, 5.10, 'polysk').maluj(0, 3, 5.90, 6.0, 'polysk')
        for a, b in c['slupki']: p.maluj(a, b, 5.0, 6.0, 'polysk')
        for a, b in c.get('ciemne', ()): p.maluj(a, b, 5.0, 6.0, 'szybaPelna')
    if 'bok' in c and lod < 2: p.maluj(*c['bok'], 5.0, 6.0, 'lakier')
    ram, sr, vd = c['dach']; p.maluj(0, 3, 6.0, 8, c.get('dachDaleko', ram) if lod == 2 else ram)
    if lod < 2 and sr != ram: p.maluj(0, 3, vd, 8, sr)
    if L0 and sr != ram: p.rowek_v(vd, 0, 3, .012, .006)
    a0, a1, aT = c['przod']; b0, b1, bT = c['tyl']
    if L0:
        p.wneka(0, aT, a0, a1, .014, 'polysk', 'grafit', brzeg=.010); p.wneka(bT, 3, b0, b1, .014, 'polysk', 'grafit', brzeg=.010)
        for q in c.get('wloty', ()): p.wneka(*q[:4], q[4], 'czern', 'grafit', brzeg=q[4] * .5)
        q = c['dyfuzor']; p.wneka(*q, .035, 'grafit', 'grafit', brzeg=.02)
    elif lod == 1:
        p.maluj(0, 1.0, 3.0, 4.0, 'polysk').maluj(2.0, 3, 3.0, 4.0, 'polysk'); p.maluj(0, .60, 3.5, 4.0, 'klosz', 'dzienne', .45).maluj(.60, 1.0, 3.5, 4.0, 'klosz', 'glowne', .5); p.maluj(2.2, 3, 3.5, 4.0, 'kloszTyl', 'tylne', .7).maluj(2.0, 2.4, 3.5, 4.0, 'kloszTyl', 'stop', .8)
    else: p.maluj(0, 1.0, 3.5, 4.0, 'klosz', 'glowne', 1).maluj(2.0, 3, 3.5, 4.0, 'kloszTyl', 'stop', .7).maluj(2.5, 3, 3.5, 4.0, 'kloszTyl', 'tylne', 1)
    for f in c.get('maluj', ()): p.maluj(*f)
    zapal = lampa(sk, p, nd, *c['kostki']) if L0 else None
    for q in D: p.rowek_t(q, dol + .02, 4.98)
    p.rowek_v(dol + .02, D[0], D[-1]); hv, ht = c.get('maska', (4.30, .96)); p.rowek_v(hv, 0, ht).rowek_t(ht, hv, 4.97); kt = c.get('klapa', 2.30); p.rowek_t(kt, 2.55, b0).rowek_t(kt, b1, 4.97).rowek_v(2.55, kt, 3)
    if L0:
        for x in c['klamki']: q = float(nd.tx(x)); p.wneka(q, q + .16 / abs(nd.xcP - nd.xcT), 3.65, 3.74, .012, 'zloto', 'grafit', brzeg=.006)
        p.linie_x(np.linspace(1.0, -1.0, 9))
    if lod < 2: p.nadkole(xp, R, R + c.get('luz', .045), n=c.get('nn', 2.7), pas=c.get('pasN', .04), seg=[18, 7][lod], wys=0, mat=c.get('matN', 'grafit')).nadkole(xt, Rt, Rt + c.get('luz', .045), n=c.get('nn', 2.7), pas=c.get('pasN', .04), seg=[18, 7][lod], wys=0, mat=c.get('matN', 'grafit'))
    br = p.buduj(sk, rowki=L0); p.spod(sk)
    if lod < 2: wneka_kola(sk, br); rant_nadkola(sk, nd, [(x, r, r + c.get('luz', .045), c.get('nn', 2.7), c.get('pasN', .04) + .006) for x, r in ((xp, R), (xt, Rt))], c.get('matN', 'grafit'))
    kola4(sk, xp, xt, c['yk'], R, c['szer'], Rt, c.get('szerT'), styl=c.get('styl', 'platki'), felga=c.get('felga', 'stal'))
    if lod == 2: return sk
    if 'zloto' in c: wzdluz(nd, sk, *c['zloto'], .014, 'zloto', unies=.002, gr=.006, n=60)
    kamera_boczna(sk, nd.S(A(c['kamera']), A(5.03))[0], c.get('wynK', .15))
    if not L0: return sk
    p.podszewka(sk, 5.0); wanna(sk, nd, *c['wanna'])
    # światła przednie: linia dzienna, matryca kostek, kierunkowskaz w narożu
    v = c['linia']; wzdluz(nd, sk, 0, aT - .08, v, c.get('pasek', .014), 'klosz', 'dzienne', unies=-.012, gr=.008, n=30, ton=1)
    tk = min(aT - .03, przed_kolem(nd, xp, R + c.get('luz', .045) + c.get('pasN', .04), a0 + .18)); kier(sk, lambda s: wzdluz(nd, s, tk - .11, tk, a0 + .18, .022, 'klosz', 'kierL', unies=-.012, gr=.006, n=10, ton=1, odbij=False))
    zapal()
    # tył: linia pozycyjna, stop, kierunkowskaz, cofanie, trzecie światło pod dachem
    v = c['liniaT']; wzdluz(nd, sk, bT + .03, 3, v, .020, 'kloszTyl', 'tylne', unies=-.012, gr=.009, n=30, ton=1)
    vs = c.get('stop', b0 + .24); wzdluz(nd, sk, bT + .08, bT + .60, vs, .034, 'kloszTyl', 'stop', unies=-.012, gr=.007, n=16, ton=1)
    kier(sk, lambda s: wzdluz(nd, s, bT + .025, bT + .18, b0 + .08, .018, 'klosz', 'kierL', unies=-.012, gr=.006, n=8, ton=1, odbij=False))
    wzdluz(nd, sk, bT + .64, bT + .84, vs, .022, 'klosz', 'cofania', unies=-.012, gr=.006, n=8, ton=1); wzdluz(nd, sk, 2.55, 3, 5.985, .018, 'kloszTyl', 'stop', unies=.004, gr=.008, n=12, ton=1)
    if 'akcent' in c: x0, x1, va = c['akcent']; wzdluz(nd, sk, float(nd.tx(x0)), float(nd.tx(x1)), va, .010, 'klosz', 'akcent', unies=-.002, gr=.006, n=24, ton=.5)
    for x, y, z, k in c['fotele']: fotel(sk, x, y, z, k, c.get('szerF', .52), mat=c.get('matF', 'skora'), wys=c.get('wysF', .74))
    kokpit(sk, *c['kokpit'])
    if 'czujnik' in c: czujnik_dachu(sk, nd, *c['czujnik'])
    return sk


def _znaczek(sk, nd, v=3.96, w=.11): P, n, u, g = nd.rama(0, v); sk.pudlo(P + n * .006, (.012, w, .026), 'zloto', .004)


def miejski(lod=0):
    nd = NW.miejski(); t = lambda x: float(nd.tx(x))
    sk = osobowy(lod, nd, dict(R=.335, xp=1.10, xt=-1.10, yk=.715, szer=.185, drzwi=[.62, -.62], klamki=[-.38], slupki=[(1.0, 1.075), (t(-.62) - .028, t(-.62) + .028)], bok=(1.965, 2.13), dach=('ceramika', 'ceramika', 7.20),
        przod=(3.06, 3.86, 1.02), tyl=(3.05, 3.92, 2.03), wloty=[(0, .62, 2.16, 2.56, .035)], dyfuzor=(2.30, 3, 2.06, 2.46), linia=3.74, liniaT=3.80, kostki=(.58, 3.30, 4, 2), maska=(4.32, .94), zloto=(0, 3, 4.93), kamera=1.12, wynK=.12,
        wanna=(.75, -1.05, .34), akcent=(.60, -.60, 1.72), fotele=[(-.10, .34, .34, 0), (-.10, -.34, .34, 0)], szerF=.48, kokpit=(.72, .93, 1.12, .32), czujnik=(.42, .16, .26, .034), luz=.04, pasN=.035,
        maluj=[(1.0, 2.0, 2.0, 3.0, 'ceramika')]))
    if lod == 0:
        wzdluz(nd, sk, t(.60), t(-.62), 3.0, .010, 'zloto', unies=.001, gr=.005, n=20)
        for q in (.10, .30, .50): wzdluz(nd, sk, 0, .56, 2.22 + q * .55, .010, 'grafit', unies=-.028, gr=.008, n=10)
        _znaczek(sk, nd, 3.98, .09); _tablica(sk, nd, 2.76); sk.pudlo((-.72, 0, .62), (.10, 1.05, .52), 'tapicerka', .04)
    return sk


def _tablica(sk, nd, v, znak=4.12):
    """Tablica rejestracyjna i złoty znak na osi tyłu."""
    P = nd.S(A(3.0), A(v))[0]; n = nd.N(A(3.0), A(v))[0]; g = norm(np.cross(n, A(0, 1, 0))); g = g if g[2] > 0 else -g; Q = np.stack([A(0, -1, 0), g, n], 1)
    with sk.wstaw(P + n * .006, Q): sk.pudlo((0, 0, 0), (.44, .10, .012), 'polysk', .004)
    plaski_napis(sk, napis('TN 4182', .064), P + n * .0135, (0, -1, 0), g, 'klosz', 'tablica', .30)
    P = nd.S(A(3.0), A(znak))[0]; n = nd.N(A(3.0), A(znak))[0]; sk.pudlo(P + n * .004, (.012, .10, .024), 'zloto', .004)


def _zebra(sk, nd, ts, v0, v1, od, do, gr=.012, mat='grafit'):
    """Pionowe żebra dyfuzora osadzone we wnęce zderzaka: od głębokości `od` do `do` względem powierzchni."""
    zn = sk.znak()
    for t in ts:
        P = nd.S(A(t, t), A(v0, v1)); n = norm(nd.N(A(t), A((v0 + v1) / 2))[0] * A(1, 1, 0)); u = A(-n[1], n[0], 0) * gr / 2; a, b = P + n * od, P + n * do
        for q in ([b[0] - u, b[0] + u, b[1] + u, b[1] - u], [b[0] + u, a[0] + u, a[1] + u, b[1] + u], [a[0] - u, b[0] - u, b[1] - u, a[1] - u]):
            f = np.cross(q[1] - q[0], q[2] - q[0]); w = n if q[0] is not None and abs(np.dot(norm(f), n)) > .5 else u * (1 if np.dot((q[0] + q[1]) / 2 - (a[0] + b[0]) / 2, u) > 0 else -1); q = np.array(q); sk.kw([q if np.dot(f, w) > 0 else q[::-1]], mat)
    sk.odbij(zn)


def _pas_auta(sk, nd):
    for v in (2.20, 2.34, 2.48): wzdluz(nd, sk, 0, .74, v, .012, 'grafit', unies=-.036, gr=.010, n=14)
    wzdluz(nd, sk, 0, .78, 2.115, .010, 'zloto', unies=-.004, gr=.008, n=18)
    _zebra(sk, nd, [2.24 + q * .76 for q in (.46, .78)], 2.10, 2.46, -.034, .004); _tablica(sk, nd, 2.98)


def rodzinny(lod=0, policja=False):
    nd = NW.rodzinny(); t = lambda x: float(nd.tx(x)); tB = t(-.36)
    c = dict(R=.37, xp=1.50, xt=-1.50, yk=.822, szer=.235, drzwi=[.80, -.36, -1.36], klamki=[.66, -.50], slupki=[(1.0, 1.072), (tB - .016, tB + .026)], bok=(1.965, 2.12), dach=('lakier', 'dach', 6.95),
        przod=(3.12, 3.80, 1.05), tyl=(3.16, 3.82, 2.02), wloty=[(0, .80, 2.10, 2.62, .045)], dyfuzor=(2.24, 3, 2.06, 2.50), linia=3.665, liniaT=3.66, kostki=(.555, 3.33, 5, 2), zloto=(0, 3, 4.93), kamera=1.10,
        wanna=(.95, -1.55, .36), akcent=(.86, -.98, 1.72), fotele=[(.30, .40, .36, 0), (.30, -.40, .36, 0), (-.78, .40, .36, 0), (-.78, -.40, .36, 0)], kokpit=(1.02, .93, 1.30), czujnik=(.26,))
    if policja:
        c.pop('akcent'); c['dach'] = ('ceramika', 'pas', 6.42); c['dachDaleko'] = 'pas'; c.pop('czujnik'); c['styl'] = 'ostrza'; c['matF'] = 'tapicerka'
        k0, k1 = t(.98), t(-1.05); c['maluj'] = [(k0, k1, 2.0, 2.62, 'pas'), (k0, k1, 2.62, 2.74, 'odblask'), (0, .80, 4.62, 5.0, 'pas'), (2.35, 3, 4.30, 4.75, 'pas')]
    sk = osobowy(lod, nd, c)
    if lod == 0:
        _pas_auta(sk, nd); _znaczek(sk, nd); sk.pudlo((-.15, 0, .50), (1.5, .17, .24), 'tapicerka', .05); sk.pudlo((-.15, 0, .625), (1.2, .10, .012), 'zloto', .004)
    if policja:
        zd = float(nd.L[-1].z(-.22)); belka_sygn(sk, (-.22, 0, zd + .012), 1.12, .26 if lod < 2 else .44, .10 if lod < 2 else .16)
        if lod < 2:
            naklej(nd, sk, napis('POLICJA', .19), .20, .735, 'pas')
            plaski_napis(sk, napis('POLICJA', .27), (-.92, 0, float(nd.L[-1].z(-.92)) + .016), (0, -1, 0), (1, 0, 0), 'ceramika')
        if lod == 0:
            od = sk.znak(); sk.rura([(2.40, .52, .30), (2.52, .52, .34), (2.52, .50, .66), (2.45, .47, .78)], .026, 8, 'grafit'); sk.odbij(od); sk.rura([(2.52, -.50, .60), (2.525, 0, .60), (2.52, .50, .60)], .024, 8, 'grafit'); sk.rura([(2.52, -.52, .38), (2.525, 0, .38), (2.52, .52, .38)], .024, 8, 'grafit')
            para(sk, lambda s: s.pudlo((-1.42, .30, float(nd.L[-1].z(-1.42)) + .03), (.20, .07, .05), 'polysk', .02)); sk.rura([(-1.62, .36, 1.50), (-1.66, .36, 1.78), (-1.74, .36, 2.02)], .006, 5, 'czern')
    return sk


def sportowy(lod=0):
    nd = NW.sportowy(); t = lambda x: float(nd.tx(x))
    sk = osobowy(lod, nd, dict(R=.348, Rt=.366, xp=1.42, xt=-1.38, yk=.865, szer=.255, szerT=.30, styl='ostrza', drzwi=[.70, -.62], klamki=[-.42], slupki=[(1.0, 1.07), (1.985, 2.06)], ciemne=[(2.06, 3)], dach=('polysk', 'polysk', 6.35),
        przod=(3.22, 3.72, 1.0), tyl=(3.10, 3.70, 2.03), wloty=[(0, .66, 2.10, 2.70, .05), (.74, .98, 2.10, 2.80, .05), (t(-.72), t(-.95), 2.35, 3.60, .06)], dyfuzor=(2.16, 3, 2.06, 2.80), linia=3.56, liniaT=3.48, stop=3.26, kostki=(.70, 3.38, 6, 1), maska=(4.40, .92), klapa=2.42, maluj=[(2.30, 3, 4.0 if lod == 2 else 4.5 if lod == 1 else 4.42, 5.0, 'polysk')],
        kamera=1.14, wynK=.17, wanna=(.42, -.72, .22), akcent=(.72, -.86, 1.70), fotele=[(-.42, .33, .17, 0), (-.42, -.33, .17, 0)], szerF=.46, wysF=.66, matF='tapicerka', kokpit=(.36, .72, 1.0, .30), luz=.028, pasN=.028, nn=2.3, matN='lakier'))
    if lod < 2:
        # przedni próg i progi boczne z grafitu, ruchome skrzydło nad tylną linią świateł
        wzdluz(nd, sk, 0, .98, 1.02, .05, 'grafit', unies=.030, gr=.014, n=26); wzdluz(nd, sk, t(.92), t(-.90), 1.05, .05, 'grafit', unies=.030, gr=.014, n=16)
        od = sk.znak(); k = [9, 4][lod]; sk.loft([przekroj((-2.16 - .06 * f * f, .84 * f, .935 - .05 * f ** 3), .26 - .06 * f, .026, n=[12, 6][lod], kat=-9) for f in np.linspace(0, 1, k)], 'lakier', 60, (False, True)); sk.odbij(od); para(sk, lambda s: s.loft([przekroj((-2.12, .52, z), .12, .020, os=(0, 0, 1), n=8) for z in (.80, .93)], 'grafit', 60))
        if lod == 0: wzdluz(nd, sk, 0, .98, 1.02, .008, 'zloto', unies=.044, gr=.004, n=26); wzdluz(nd, sk, .30, 2.02, 4.94, .010, 'zloto', unies=.002, gr=.005, n=50)
    if lod == 0:
        _zebra(sk, nd, [2.18 + q * .8 for q in (.36, .66)], 2.10, 2.74, -.034, .026); _tablica(sk, nd, 2.92)
        for v in (2.24, 2.40, 2.56): wzdluz(nd, sk, 0, .60, v, .010, 'grafit', unies=-.040, gr=.008, n=12)
        para(sk, lambda s: s.walec((-2.33, .16, .46), .042, .05, 18, 'zloto', 'x')); _znaczek(sk, nd, 3.94, .08)
        od = sk.znak(); sk.pudlo((-.30, 0, .46), (.9, .14, .30), 'tapicerka', .05)
    return sk


def limuzyna(lod=0):
    nd = NW.limuzyna(); t = lambda x: float(nd.tx(x)); tB = t(-.50)
    sk = osobowy(lod, nd, dict(R=.385, xp=1.80, xt=-1.72, yk=.832, szer=.245, styl='pelne', felga='ceramika', drzwi=[.62, -.66, -1.36], klamki=[-.48, -.82], slupki=[(1.0, 1.068), (tB - .014, tB + .022)], bok=(1.975, 2.10), ciemne=[(tB + .016, 3)], dach=('dach', 'dach', 6.62),
        przod=(3.05, 3.86, 1.03), tyl=(3.20, 3.80, 2.02), wloty=[(0, .90, 2.10, 2.40, .035)], dyfuzor=(2.20, 3, 2.06, 2.36), linia=3.74, liniaT=3.60, kostki=(.60, 3.30, 7, 1), zloto=(0, 3, 4.92), pasek=.011, kamera=1.10,
        wanna=(.72, -1.95, .32), akcent=(1.16, -1.18, 1.72), fotele=[(.02, .40, .31, 0), (.02, -.40, .31, 0), (-1.38, .42, .31, 0), (-1.38, -.42, .31, 0)], szerF=.56, kokpit=(.80, .885, 1.28), czujnik=(-.18, .16, .28, .034)))
    if lod == 0:
        # osłona chłodnicy: rząd pionowych, podświetlonych piór ze złotą ramą
        wzdluz(nd, sk, 0, .372, 2.94, .235, 'polysk', unies=-.004, gr=.007, n=14)
        for i in range(5): P, n, u, g = nd.rama(i * .078, 2.94); f = lambda s, P=P, n=n: (s.pudlo(P + n * .002, (.010, .030, .19), 'czern', 0), s.pudlo(P + n * .004 + A(0, .020, 0), (.010, .006, .19), 'zloto', 0)); para(sk, f) if i else f(sk)
        wzdluz(nd, sk, 0, .375, 3.40, .012, 'zloto', unies=.004, gr=.010, n=12); wzdluz(nd, sk, 0, .375, 2.48, .012, 'zloto', unies=.004, gr=.010, n=12); wzdluz(nd, sk, t(1.16), t(-1.18), 2.20, .012, 'zloto', unies=.001, gr=.006, n=20); wzdluz(nd, sk, 2.26, 3, 2.42, .010, 'zloto', unies=.001, gr=.006, n=20)
        _znaczek(sk, nd, 3.97, .10); _tablica(sk, nd, 2.80)
        sk.pudlo((-.68, 0, .50), (1.6, .20, .30), 'tapicerka', .06); sk.pudlo((-.68, 0, .655), (1.3, .12, .012), 'zloto', .004); sk.pudlo((-.52, 0, .82), (.05, 1.30, .34), 'tapicerka', .02); wzdluz(nd, sk, 0, 3, 6.42, .010, 'zloto', unies=.001, gr=.005, n=50)
    elif lod == 1: p = nd.S(np.linspace(0, .36, 5), np.full(5, 2.5)); q = nd.S(np.linspace(0, .36, 5), np.full(5, 3.4)); od = sk.znak(); sk.kw(np.stack([p[:-1], p[1:], q[1:], q[:-1]], 1) + A(.012, 0, 0), 'stal', None, 'akcent', .25); sk.odbij(od)
    return sk


# ═══════════════════════════════════════════════════════════ DOSTAWCZE I UŻYTKOWE

def dostawczy(lod=0, karetka=False):
    sk = Siatka(lod); nd = NW.dostawczy(); L0 = lod == 0; t = lambda x: float(nd.tx(x)); p = siec(Poszycie(nd), lod, gt=(12, 16, 10), v2=(1, 2, 3.5, 4, 5, 6, 6.55)); szk = 'szyba' if L0 else 'szybaPelna'; R, xp, xt = .375, 1.85, -1.75
    tS, tD, tE, tR = t(.62), t(.42), t(-.92), t(-2.35); p.maluj(0, 3, 0, 2, 'grafit').maluj(0, tS, 5, 6, szk)
    if L0: p.maluj(0, tS, 5.0, 5.05, 'polysk').maluj(0, tS, 5.94, 6.0, 'polysk').maluj(tS - .018, tS, 5, 6, 'polysk').maluj(1.02, 1.06, 5, 6, 'polysk')
    if not karetka:
        p.maluj(0, 3, 6.0, 8, 'ceramika').maluj(1.35, 2.30, 6.55, 8, 'dach')
        if lod < 2: p.maluj(tS + .03, 3, 5.28, 5.90, 'dach')
    else:
        p.maluj(0, 3, 6.0, 8, 'ceramika').maluj(t(1.30), 3, 3.10, 3.60, 'ogien').maluj(t(1.30), 3, 2.62, 3.10, 'odblask').maluj(2.37, 3, 2.55, 3.62, 'ceramika').maluj(2.37, 3, 2.18, 2.55, 'ogien'); p.maluj(t(-.18), t(-1.78), 5.36, 5.80, 'szybaPelna')
        if lod < 2: p.maluj(0, .9, 4.40, 4.72, 'ogien')
        p.maluj(t(-1.86), 3, 6.0, 8, 'ogien')
    if L0:
        p.wneka(0, 1.04, 3.10, 3.78, .014, 'polysk', 'grafit', brzeg=.010).wneka(0, .86, 2.10, 2.66, .045, 'czern', 'grafit', brzeg=.022); p.wneka(2.268, 2.352, 2.62, 5.72, .012, 'polysk', 'grafit', brzeg=.010).maluj(2.44, 2.925, 4.72, 5.52, 'szybaPelna')
        for q in (t(1.30), tD, tE): p.rowek_t(q, 2.03, 4.98 if q < tS else 5.86)
        p.rowek_t(t(1.30), 2.03, 4.98).rowek_v(2.03, t(1.30), tE).rowek_v(5.86, tD, tE).rowek_t(2.385, 2.2, 5.90).rowek_v(5.90, 2.385, 3).rowek_v(4.30, 0, .98)
        p.wneka(tD + .012, tD + .052, 3.72, 3.84, .012, 'zloto', 'grafit', brzeg=.006).wneka(t(.86), t(.70), 3.72, 3.84, .012, 'zloto', 'grafit', brzeg=.006)
        if not karetka: p.rowek_v(5.31, tE, t(-2.20), .024, .016)
    elif lod == 1: p.maluj(0, 1.0, 3.0, 3.5, 'polysk').maluj(0, .62, 3.5, 4, 'klosz', 'dzienne', .45).maluj(.62, 1.0, 3.5, 4, 'klosz', 'glowne', .5).maluj(2.2, 2.4, 3.0, 4.5, 'kloszTyl', 'stop', .7).maluj(2.2, 2.4, 4.5, 5.5, 'kloszTyl', 'tylne', .8).maluj(2.4, 3, 4.5, 5.5, 'szybaPelna')
    else: p.maluj(0, 1.0, 3.5, 4.0, 'klosz', 'glowne', 1).maluj(2.0, 3, 3.5, 4.0, 'kloszTyl', 'stop', .7)
    zapal = lampa(sk, p, nd, .60, 3.28, 5, 2) if L0 else None
    if lod < 2: p.nadkole(xp, R, R + .05, n=2.7, seg=[18, 7][lod], wys=0).nadkole(xt, R, R + .05, n=2.7, seg=[18, 7][lod], wys=0)
    br = p.buduj(sk, rowki=L0); p.spod(sk); lod < 2 and (wneka_kola(sk, br), rant_nadkola(sk, nd, [(xp, R, R + .05, 2.7, .046), (xt, R, R + .05, 2.7, .046)])); kola4(sk, xp, xt, .855, R, .245, styl='platki' if karetka else 'pelne', felga='stal' if karetka else 'ceramika')
    zd = lambda x: float(nd.L[-1].z(x))
    if karetka:
        belka_sygn(sk, (.32, 0, zd(.32) + .02), 1.35, .28 if lod < 2 else .46, .12 if lod < 2 else .18); belka_sygn(sk, (-2.40, 0, zd(-2.40) + .02), 1.10, .18, .09, luk=0)
        if lod < 2:
            naklej(nd, sk, napis('RATUNEK', .15), -.98, 1.35, 'pas');  G = _gwiazda(.30); naklej(nd, sk, G, .20, 1.72, 'pas'); plaski_napis(sk, _gwiazda(1.10), (-.92, 0, zd(-.92) + .014), (0, -1, 0), (1, 0, 0), 'pas')
    if karetka and lod == 2: sk.kw([[(-1.35, .10, zd(-.92) + .03), (-1.35, -.10, zd(-.92) + .03), (-.49, -.10, zd(-.92) + .03), (-.49, .10, zd(-.92) + .03)], [(-1.02, .42, zd(-.92) + .03), (-1.02, -.42, zd(-.92) + .03), (-.82, -.42, zd(-.92) + .03), (-.82, .42, zd(-.92) + .03)]], 'pas', A(0, 0, 1))
    elif not karetka and lod < 2:
        naklej(nd, sk, napis('KURIER TN', .27), -1.36, 1.86, 'klosz'); naklej(nd, sk, napis('MIEJSKA SIEĆ DOSTAW', .085), -1.36, 1.62, 'zloto')
        if L0: sk.obrotowa([(.46, 0), (.44, .022), (.36, .022), (.35, .010), (0, .010)], 28, ['grafit', 'zloto', 'grafit', 'dach'], c=(-1.55, 0, zd(-1.55) - .004))      # właz dronów
    if lod == 2: return sk
    wzdluz(nd, sk, .52, tS, 4.93, .014, 'zloto', unies=.002, gr=.006, n=30); kamera_boczna(sk, nd.S(A(t(1.42)), A(5.02))[0], .20)
    if not L0: return sk
    p.podszewka(sk, 5.0); wanna(sk, nd, 1.95, .30, .46); _przegroda(sk, nd, .26, 2.2, 7.4)
    wzdluz(nd, sk, 0, .96, 3.62, .018, 'klosz', 'dzienne', unies=-.012, gr=.008, n=30, ton=1); zapal(); tk = przed_kolem(nd, xp, R + .09, 3.26); kier(sk, lambda s: wzdluz(nd, s, tk - .12, tk, 3.26, .024, 'klosz', 'kierL', unies=-.012, gr=.006, n=10, ton=1, odbij=False))
    od = sk.znak(); q = lambda v0, v1, m, sw, tn=1: sk.rura([nd.S(A(2.309), A(v))[0] + A(-.004, .002, 0) for v in np.linspace(v0, v1, 11)], .026, 6, m, sw); q(3.42, 4.62, 'kloszTyl', 'stop'); q(4.70, 5.66, 'kloszTyl', 'tylne'); q(2.78, 3.02, 'klosz', 'cofania'); sk.odbij(od); kier(sk, lambda s: s.rura([nd.S(A(2.309), A(v))[0] + A(-.004, .002, 0) for v in (3.08, 3.2, 3.34)], .026, 6, 'klosz', 'kierL'))
    for i in range(od, len(sk.P)): sk.T[i][:] = 1
    wzdluz(nd, sk, 2.62, 3, 5.95, .022, 'kloszTyl', 'stop', unies=.003, gr=.008, n=10, ton=1); _tyl_furgonu(sk, nd, karetka)
    for v in (2.22, 2.36, 2.50): wzdluz(nd, sk, 0, .80, v, .014, 'grafit', unies=-.036, gr=.010, n=14)
    wzdluz(nd, sk, 0, min(.84, przed_kolem(nd, xp, R + .09, 2.12)), 2.12, .010, 'zloto', unies=-.004, gr=.008, n=18); sk.pudlo((-2.79, 0, .50), (.16, 1.62, .09), 'grafit', .03); sk.pudlo((-2.80, 0, .551), (.11, 1.10, .012), 'stal', .004); P, n, u, g = nd.rama(0, 3.96); sk.pudlo(P + n * .006, (.012, .13, .03), 'zloto', .004)
    for y in (.44, -.44): fotel(sk, .86, y, .55, 0, .54, 'tapicerka')
    kokpit(sk, 1.78, 1.16, 1.56, .46); return sk


def _tyl_furgonu(sk, nd, karetka):
    """Drzwi dwuskrzydłowe: szczelina w osi, zawiasy, uchwyty, tablica; na karetce znak ratownictwa na obu skrzydłach."""
    x = lambda v, t=3.0: nd.S(A(t), A(v))[0]
    sk.rura([x(v) + A(-.002, 0, 0) for v in np.linspace(2.25, 5.88, 14)], .007, 5, 'czern')
    for q in (1, -1):
        P = x(3.92) + A(-.012, q * .085, 0); sk.pudlo(P + A(.004, 0, 0), (.02, .055, .25), 'grafit', .006); sk.pudlo(P + A(-.010, 0, 0), (.022, .026, .20), 'zloto', .006)
        for v in (3.10, 5.10): P = x(v, 2.42); sk.pudlo((P[0] - .006, q * P[1], P[2]), (.03, .075, .045), 'grafit', .008)
    P = x(2.72); sk.pudlo(P + A(-.006, 0, 0), (.014, .46, .105), 'polysk', .004); plaski_napis(sk, napis('TN 112' if karetka else 'TN 2417', .066), P + A(-.0145, 0, 0), (0, -1, 0), (0, 0, 1), 'klosz', 'tablica', .35)
    if karetka: [plaski_napis(sk, _gwiazda(.34), x(3.42) + A(-.014, q * .37, 0), (0, -1, 0), (0, 0, 1), 'pas') for q in (1, -1)]


def _przegroda(sk, nd, x, v0, v1, gr=.025, mat='tapicerka', luz=.045):
    """Ściana w poprzek wnętrza w położeniu x, przycięta do obrysu nadwozia."""
    v = np.linspace(v0, v1, 22); P = nd.S(np.full(22, float(nd.tx(x))), v); y, zz = np.maximum(P[:, 1] - luz, 0), P[:, 2] - luz * (v > 5.9)
    for q in (gr, -gr): F = np.stack([np.stack([np.full(22, x + q), y, zz], 1), np.stack([np.full(22, x + q), -y, zz], 1)], 1); sk.kw(np.stack([F[:-1, 0], F[:-1, 1], F[1:, 1], F[1:, 0]], 1), mat, A(1 if q > 0 else -1, 0, 0))
    for i in (-1, -2):                                # zwrot ścian według normalnych
        P_, N_ = sk.P[i], sk.N[i]; f = np.cross(P_[:, 1] - P_[:, 0], P_[:, 2] - P_[:, 0]); k = (f * N_[:, 0]).sum(-1) < 0; P_[k] = P_[k][:, ::-1]


def _gwiazda(h):
    """Znak ratownictwa: trzy skrzyżowane belki."""
    T = []
    for k in (0, 60, 120):
        a = np.radians(k); c, s = np.cos(a), np.sin(a); q = np.array([(-h * .13, -h / 2, 0), (h * .13, -h / 2, 0), (h * .13, h / 2, 0), (-h * .13, h / 2, 0)]); q = np.stack([q[:, 0] * c - q[:, 1] * s, q[:, 0] * s + q[:, 1] * c, q[:, 2]], 1); T += [q[[0, 1, 2]], q[[0, 2, 3]]]
    return np.array(T)


def karetka(lod=0): return dostawczy(lod, True)


def autobus(lod=0):
    sk = Siatka(lod); nd = NW.autobus(); L0 = lod == 0; t = lambda x: float(nd.tx(x)); R, xp, xt = .48, 3.45, -3.35; szk = 'szyba' if L0 else 'szybaPelna'; brz = []; drz = [(5.12, 4.22), (.72, -.72), (-4.30, -5.10)]
    for prawa in (False, True):
        p = Poszycie(nd); siec(p, lod, gt=(10, 26, 10), v2=(1, 2, 3.5, 4, 5, 6, 7.5), v1=[1, 2, 3, 3.5, 4, 5, 6, 6.5, 7, 7.5, 8]); p.maluj(0, 3, 0, 2, 'grafit').maluj(0, 3, 4.0, 5.0, 'zloto').maluj(0, 3, 5.0, 6.0, szk).maluj(0, 3, 6.0, 9, 'ceramika').maluj(1.12, 1.95, 7.5, 9, 'dach')
        if lod == 2: p.maluj(0, 1.0, 3.5, 4.0, 'klosz', 'glowne', 1).maluj(2.0, 3, 3.5, 4.0, 'kloszTyl', 'stop', .7)
        if lod == 1: p.maluj(0, .55, 3.5, 4.0, 'klosz', 'dzienne', .45).maluj(.55, .95, 3.5, 4.0, 'klosz', 'glowne', .5).maluj(2.0, 3, 3.5, 4.0, 'kloszTyl', 'tylne', .7).maluj(2.1, 2.5, 3.0, 3.5, 'kloszTyl', 'stop', .8)
        if L0:
            p.maluj(0, 3, 5.0, 5.04, 'polysk').maluj(0, 3, 5.95, 6.0, 'polysk').maluj(0, .86, 5.74, 6.0, 'polysk').maluj(2.25, 3, 5.0, 6.0, 'polysk').maluj(.93, .97, 5, 6, 'polysk')
            for x in (2.95, 1.55, -1.55, -2.95): a = t(x); p.maluj(a - .006, a + .006, 5, 6, 'polysk')
            p.wneka(.05, .92, 3.10, 3.72, .016, 'polysk', 'grafit', brzeg=.012).wneka(0, .80, 2.12, 2.72, .05, 'czern', 'grafit', brzeg=.024).wneka(2.08, 3, 3.10, 3.76, .014, 'polysk', 'grafit', brzeg=.012).wneka(2.30, 3, 2.12, 2.80, .04, 'czern', 'grafit', brzeg=.02)
            p.rowek_v(6.62, 0, 3, .014, .008); [p.rowek_t(t(x), 2.03, 3.98) for x in (2.6, -2.5)]
        if prawa and lod < 2:
            for a, b in drz:
                ta, tb = t(a), t(b); tm = (ta + tb) / 2; p.maluj(ta, tb, 2.0, 6.0, 'polysk'); e = .008
                for q0, q1 in ((ta + e, tm - e / 2), (tm + e / 2, tb - e)): p.maluj(q0, q1, 2.35 if L0 else 2.5, 5.90 if L0 else 6.0, szk)
                if L0: p.rowek_t(ta, 2.02, 5.98).rowek_t(tb, 2.02, 5.98).rowek_t(tm, 2.02, 5.98).rowek_v(5.98, ta, tb)
        if lod < 2: p.nadkole(xp, R, R + .06, n=3.2, pas=.05, seg=[18, 7][lod], wys=0).nadkole(xt, R, R + .06, n=3.2, pas=.05, seg=[18, 7][lod], wys=0)
        brz = p.buduj(sk, rowki=L0, odbij=False, prawa=prawa)
        if L0:
            n = len(sk.P); p.podszewka(sk, 5.0); q = (len(sk.P) - n) // 2
            for i in range(q): j = n if prawa else len(sk.P) - 1; [x.pop(j) for x in (sk.P, sk.N, sk.D, sk.T)]                         # podszewka tylko własnej strony
    p.spod(sk); lod < 2 and (wneka_kola(sk, brz, gleb=.42), rant_nadkola(sk, nd, [(xp, R, R + .06, 3.2, .056), (xt, R, R + .06, 3.2, .056)]))
    kola4(sk, xp, xt, 1.075, R, .30, styl='pelne', felga='ceramika')
    if lod < 2:
        P, n, u, g = nd.rama(0, 5.84); q = P + A(.035, 0, .02); sk.pudlo(q - A(.05, 0, 0), (.09, 1.62, .27), 'polysk', .02 if L0 else 0); plaski_napis(sk, napis('12  CENTRUM', .15), q + A(.0, 0, 0), (0, 1, 0), (0, 0, 1), 'ekran', 'tablica', 1.0); P, n, u, g = nd.rama(3, 5.70); q = P + A(-.012, .62, 0); sk.pudlo(q + A(.02, 0, 0), (.05, .52, .30), 'polysk', .01 if L0 else 0); plaski_napis(sk, napis('12', .20), q - A(.008, 0, 0), (0, -1, 0), (0, 0, 1), 'ekran', 'tablica', 1.0); naklej(nd, sk, napis('TERRA NOVA', .20), 1.55, .80, 'zloto', strony=(1,)); naklej(nd, sk, napis('TERRA NOVA', .20), 1.65, .80, 'zloto', strony=(-1,)); naklej(nd, sk, napis('SIEĆ MIEJSKA', .09), 1.55, .60, 'grafit')
        for x, d in ((3.1, 1.5), (-3.4, 2.0)): sk.pudlo((x, 0, 3.17), (d, 1.5, .20), 'ceramika', .07 if L0 else 0, bez='z'); sk.pudlo((x, 0, 3.275), (d * .8, 1.2, .012), 'grafit', 0, bez='z')
    if lod == 2: return sk
    kamera_boczna(sk, nd.S(A(.97), A(5.70))[0], .26)
    if not L0: return sk
    # wnętrze: podłoga, ściany pod oknami, siedzenia, poręcze, listwy światła
    wanna(sk, nd, 5.60, -5.70, .42, gr=.04, n=22); od = sk.znak()
    for y in (.62, -.62): sk.pudlo((-.2, y, 2.60), (9.8, .10, .03), 'ekran', 0, 'wnetrze', 1.0, bez='Z')
    for i, x in enumerate((2.55, 1.75, -1.30, -2.10, -2.90, -3.70)):
        for y in (.78, .34, -.78, -.34):
            if i == 0 and y < 0: continue
            z = .42 if i < 3 else .62; sk.pudlo((x, y, z + .42), (.44, .41, .09), 'skora', .03); sk.pudlo((x - .22, y, z + .80), (.08, .41, .70), 'skora', .03); sk.pudlo((x - .04, y, z + .19), (.10, .30, .38), 'grafit', .01)
    sk.pudlo((-3.1, 0, .52), (2.7, 2.2, .20), 'tapicerka', .02)
    for x, y in ((3.9, -.55), (1.0, -.60), (-.95, -.60), (.05, .62), (2.2, .10), (-2.5, .10)): sk.rura([(x, y, .45), (x, y, 2.66)], .018, 6, 'zloto', konce=False)
    fotel(sk, 4.75, .62, .60, 0, .56, 'tapicerka'); sk.pudlo((5.25, .55, .92), (.30, 1.05, .16), 'tapicerka', .05); sk.pudlo((5.09, .55, 1.0), (.012, .90, .03), 'ekran', 0, 'pulpit', 1); sk.pudlo((4.25, .62, 1.15), (.05, 1.15, 1.4), 'tapicerka', .02)
    # światła
    P, n, u, g = nd.rama(.62, 3.30); para(sk, lambda s: kostki(s, P - n * .010, n, u, g, 5, 2, .05, .042, .066)); wzdluz(nd, sk, .08, .90, 3.62, .020, 'klosz', 'dzienne', unies=-.012, gr=.008, n=26, ton=1); kier(sk, lambda s: wzdluz(nd, s, .80, .90, 3.30, .06, 'klosz', 'kierL', unies=-.012, gr=.006, n=8, ton=1, odbij=False))
    wzdluz(nd, sk, 2.10, 3, 3.62, .024, 'kloszTyl', 'tylne', unies=-.010, gr=.009, n=26, ton=1); wzdluz(nd, sk, 2.12, 2.42, 3.32, .07, 'kloszTyl', 'stop', unies=-.010, gr=.007, n=12, ton=1); kier(sk, lambda s: wzdluz(nd, s, 2.46, 2.58, 3.32, .07, 'klosz', 'kierL', unies=-.010, gr=.007, n=6, ton=1, odbij=False)); wzdluz(nd, sk, 2.62, 2.72, 3.32, .05, 'klosz', 'cofania', unies=-.010, gr=.007, n=6, ton=1); wzdluz(nd, sk, 2.6, 3, 6.02, .03, 'kloszTyl', 'stop', unies=.003, gr=.01, n=8, ton=1)
    wzdluz(nd, sk, t(2.7), t(-2.6), 1.72, .014, 'klosz', 'akcent', unies=-.002, gr=.006, n=20, ton=1)
    for v in (2.26, 2.42, 2.58): wzdluz(nd, sk, 0, .74, v, .016, 'grafit', unies=-.040, gr=.012, n=14)
    wzdluz(nd, sk, 0, .78, 2.13, .012, 'zloto', unies=-.004, gr=.008, n=16); od = sk.znak()
    for a, b in drz: P0, P1 = nd.S(A(t(a), t(b)), A(6.03, 6.03)); c = (P0 + P1) / 2 * A(1, -1, 1); sk.pudlo(c + A(0, -.02, .01), (abs(a - b), .035, .03), 'klosz', 0, 'akcent', 1)
    return sk


def _naczepa(sk, x0, x1, z, szer=2.5):
    """Rama z osprzętem między kabiną a końcem pojazdu."""
    l = sk.lod; sk.pudlo(((x0 + x1) / 2, 0, z - .16), (x0 - x1, .92, .30), 'grafit', .03 if l == 0 else 0)
    if l == 2: return
    para(sk, lambda s: s.pudlo(((x0 + x1) / 2, .40, z - .16), (x0 - x1 + .02, .10, .34), 'stal', .02 if l == 0 else 0))


def _osie_ciezarowki(sk, osie, R=.52):
    for i, x in enumerate(osie):
        for z, b in ((1, 'L'), (-1, 'P')):
            pr = i == 0; kolo(sk, f'os{i}{b}', (x, (1.045 if pr else .985) * z, R), R, .34 if pr else .46, pr, 'ciezkie', felga='stal')


def _kabina(sk, x0, d=0.0, mat='lakier', dach='ceramika', vd=6.55):
    """Kabina ciężarówki w położeniu x0 (oś przednia)."""
    lod = sk.lod; L0 = lod == 0; nd = NW.kabina(d); t = lambda x: float(nd.tx(x)); szk = 'szyba' if L0 else 'szybaPelna'
    with sk.wstaw((x0, 0, 0)):
        p = siec(Poszycie(nd, mat), lod, gt=(12, 10, 5), v2=(1, 2, 3.5, 4, 5, 6, 7), v1=[1, 2, 2.5, 3, 4, 5, 5.5, 6, 6.5, 7, 8]); tO = t(-.62); p.maluj(0, 3, 0, 2, 'grafit').maluj(0, tO, 5, 6, szk).maluj(0, 3, (6.0 if vd < 6.5 else 7.0) if lod == 2 else vd, 9, dach)
        if d: p.maluj(t(-.78), t(-.55 - d), 5, 6, szk)
        if L0:
            p.maluj(0, tO, 5.0, 5.04, 'polysk').maluj(0, tO, 5.95, 6.0, 'polysk').maluj(1.0, 1.07, 5, 6, 'polysk').maluj(tO - .03, tO, 5, 6, 'polysk'); p.wneka(0, 1.0, 2.62, 3.42, .016, 'polysk', 'grafit', brzeg=.012).wneka(0, .74, 2.08, 2.52, .06, 'czern', 'grafit', brzeg=.028).wneka(0, .80, 6.12, 6.42, .02, 'polysk', 'grafit', brzeg=.014)
            if d: p.maluj(t(-.78), t(-.55 - d), 5.0, 5.04, 'polysk').maluj(t(-.78), t(-.55 - d), 5.95, 6, 'polysk')
            for q in (t(.60), tO - .004) + ((t(-.80), t(-.60 - d)) if d else ()): p.rowek_t(q, 2.6, 5.98 if q > t(.1) else 4.98)
            p.wneka(t(-.34), t(-.52), 3.30, 3.40, .014, 'zloto', 'grafit', brzeg=.006)
        elif lod == 1: p.maluj(0, 1.0, 2.5, 3.0, 'polysk').maluj(.45, 1.0, 2.5, 3.0, 'klosz', 'glowne', .8).maluj(0, .8, 6.0, 6.5, 'polysk')
        else: p.maluj(0, 1.0, 2.0, 3.5, 'klosz', 'glowne', .7)
        zapal = lampa(sk, p, nd, .62, 2.90, 5, 2, .056, .046, .072) if L0 else None
        if lod < 2: p.nadkole(0, .52, .60, n=2.8, pas=.05, seg=[18, 7][lod], wys=0)
        br = p.buduj(sk, rowki=L0); p.spod(sk); lod < 2 and (wneka_kola(sk, br, gleb=.44), rant_nadkola(sk, nd, [(0, .52, .60, 2.8, .056)]))
        if lod == 2: return nd
        kamera_boczna(sk, nd.S(A(t(.62)), A(5.75))[0], .30); wzdluz(nd, sk, .30, tO if not d else t(-.55 - d), 4.96, .016, 'zloto', unies=.002, gr=.006, n=30)
        if not L0: return nd
        p.podszewka(sk, 5.0); wanna(sk, nd, .95, -.90 - d, 1.0); wzdluz(nd, sk, 0, .96, 3.30, .020, 'klosz', 'dzienne', unies=-.012, gr=.008, n=30, ton=1); zapal(); kier(sk, lambda s: wzdluz(nd, s, .86, .98, 2.90, .07, 'klosz', 'kierL', unies=-.012, gr=.006, n=8, ton=1, odbij=False))
        for q in (.12, .36, .60): P, n, u, g = nd.rama(q, 6.28); para(sk, lambda s, P=P, n=n, u=u, g=g: kostki(s, P - n * .014, n, u, g, 1, 1, .10, .035, .1, sw='dzienne'))
        for v in (2.18, 2.30, 2.42): wzdluz(nd, sk, 0, .68, v, .020, 'grafit', unies=-.048, gr=.014, n=14)
        wzdluz(nd, sk, 0, .74, 2.05, .014, 'zloto', unies=.0, gr=.008, n=16); P, n, u, g = nd.rama(0, 3.62); sk.pudlo(P + n * .008, (.014, .26, .05), 'zloto', .006)
        for y in (.52, -.52): fotel(sk, .05, y, 1.16, 0, .58, 'tapicerka')
        if d:
            for y in (.72, .24, -.24, -.72): fotel(sk, -1.45, y, 1.10, 0, .44, 'tapicerka')
        kokpit(sk, .86, 1.66, 1.86, .50)
        para(sk, lambda s: (s.pudlo((.98, 1.18, .50), (.40, .14, .05), 'stal', .01), s.pudlo((-.86, 1.15, .52), (.34, .16, .05), 'stal', .01)))
    return nd


def _swiatla_tylne(sk, x, y, z, w=.42, h=.12):
    l = sk.lod
    if l == 2: para(sk, lambda s: s.kw([[(x, y - w / 2, z - h / 2), (x, y - w / 2, z + h / 2), (x, y + w / 2, z + h / 2), (x, y + w / 2, z - h / 2)]], 'kloszTyl', None, 'stop', .8)); return
    para(sk, lambda s: (s.pudlo((x + .02, y, z), (.05, w + .04, h + .04), 'polysk', .01 if l == 0 else 0), s.pudlo((x - .008, y + w * .16, z), (.02, w * .58, h * .8), 'kloszTyl', 0, 'stop', 1), s.pudlo((x - .010, y, z + h * .48), (.02, w, .018), 'kloszTyl', 0, 'tylne', 1), s.pudlo((x - .008, y - w * .40, z), (.02, w * .14, h * .8), 'klosz', 0, 'cofania', 1)))
    kier(sk, lambda s: s.pudlo((x - .008, y - w * .23, z), (.02, w * .16, h * .8), 'klosz', 0, 'kierL', 1))


def ciezarowka(lod=0):
    """Ciężarówka strefy przemysłowej z wymiennym modułem ładunkowym."""
    sk = Siatka(lod); L0 = lod == 0; _kabina(sk, 3.55); _osie_ciezarowki(sk, (3.55, -2.55, -3.85)); _naczepa(sk, 2.5, -5.05, 1.16)
    x0, x1, z0, z1, b = 2.10, -5.10, 1.20, 3.60, 1.25; c, w = ((x0 + x1) / 2, 0, (z0 + z1) / 2), (x0 - x1, 2 * b, z1 - z0); sk.pudlo(c, w, 'ceramika', .09 if L0 else .06, bez='')
    if lod == 2: sk.pudlo((c[0], 0, z0 + .30), (w[0] + .02, w[1] + .02, .34), 'lakier', 0, bez='zZ'); sk.pudlo((-1.36, 0, .76), (7.3, 2.44, .78), 'lakier'); _swiatla_tylne(sk, x1 - .06, .95, .98); return sk
    # moduł: pas barwy, żebra, naroża z zaczepami, rygle, wrota
    sk.pudlo((c[0], 0, z0 + .34), (w[0] + .012, w[1] + .012, .42), 'lakier', 0, bez='zZ'); sk.pudlo((c[0], 0, z0 + .575), (w[0] + .016, w[1] + .016, .018), 'zloto', 0, bez='zZ')
    n = 17 if L0 else 9; xs = np.linspace(x0 - .42, x1 + .42, n)
    sk.naklejka = True; para(sk, lambda s: [s.pudlo((x, b + .008, z0 + 1.45), (.055, .030, 1.55), 'ceramika', .008 if L0 else 0, bez='y') for x in xs if abs(x - c[0]) > 1.62]); sk.naklejka = False      # przetłoczenia nie rzucają światła otoczenia na ścianę
    for x in (x0 - .06, x1 + .06): para(sk, lambda s, x=x: [s.pudlo((x, b - .055, z), (.17, .15, .16), 'grafit', .02 if L0 else 0) for z in (z0 + .05, z1 - .05)])
    # owiewka: dach kabiny przechodzi w krawędź modułu, szczelina za kabiną zakryta skrzydłami
    pf = lambda x, z, b0: [A(x, q * b0 * k, z - d) for q, k, d in ((1, 1, .22), (1, .93, .05), (1, .60, 0), (-1, .60, 0), (-1, .93, .05), (-1, 1, .22))]; sk.loft([pf(*q) for q in ((2.16, 3.60, 1.19), (2.38, 3.50, 1.13), (2.60, 3.36, 1.06), (2.80, 3.19, .99), (2.96, 3.00, .92))], 'ceramika', 50, (False, False))
    para(sk, lambda s: s.pudlo((2.30, 1.14, 2.12), (.36, .05, 2.05), 'grafit', .015 if L0 else 0))
    T = napis('TN CARGO', .42); od = sk.znak()
    for q in (1, -1): plaski_napis(sk, T, (c[0], q * (b + .006), z0 + 1.62), (-q, 0, 0), (0, 0, 1), 'lakier')
    plaski_napis(sk, napis('TN 07', .55), (-1.5, 0, z1 + .006), (0, -1, 0), (1, 0, 0), 'lakier'); sk.naklejka = True; sk.pudlo((x1 - .012, 0, (z0 + z1) / 2 + .2), (.02, .02, 1.9), 'czern', 0); sk.naklejka = False
    _swiatla_tylne(sk, x1 - .06, .92, .98)
    # osłony boczne między osiami, zbiorniki energii, błotniki
    KO = [(-2.55, .52, .60), (-3.85, .52, .60)]; skrzynia(sk, 2.30, -5.02, .36, 1.15, 1.225, 'lakier', .06, KO)
    para(sk, lambda s: [(s.pudlo(((a + e) / 2, 1.229, .45), (a - e, .012, .17), 'grafit', 0), s.pudlo(((a + e) / 2, 1.231, .542), (a - e, .014, .014), 'zloto', 0)) for a, e in ((2.24, -1.94), (-4.46, -4.96))]); para(sk, lambda s: s.pudlo((.15, 1.237, .44), (3.9, .010, .018), 'klosz', 0, 'akcent', 1))
    sk.naklejka = True      # rama kontenera: słupy w narożach i górne belki, między nimi złota linia
    for x in (x0 - .055, x1 + .055): para(sk, lambda s, x=x: s.pudlo((x, b - .045, (z0 + z1) / 2), (.13, .13, z1 - z0 - .28), 'grafit', .02 if L0 else 0))
    para(sk, lambda s: (s.pudlo((c[0], b - .02, z1 - .05), (w[0] - .30, .07, .09), 'grafit', .015 if L0 else 0), s.pudlo((c[0], b + .006, z1 - .115), (w[0] - .30, .012, .014), 'zloto', 0))); sk.naklejka = False
    if not L0: return sk
    sk.naklejka = True; para(sk, lambda s: [s.rura([(x1 - .02, y, z0 + .16), (x1 - .02, y, z1 - .16)], .022, 8, 'stal') for y in (.38, .86)]); para(sk, lambda s: [s.pudlo((x1 - .035, y, z0 + .95), (.03, .20, .035), 'zloto', .008) for y in (.38, .86)]); sk.naklejka = False
    sk.pudlo((x1 - .02, 0, .60), (.14, 2.3, .14), 'grafit', .03); [sk.pudlo((x1 - .095, y, .60), (.012, .34, .09), 'odblask', 0) for y in (-.7, 0, .7)]
    sk.pudlo((2.32, 0, 1.75), (.30, 1.5, 1.0), 'grafit', .05); [sk.rura([(2.42, y, 1.5), (2.34, y * .8, 1.36), (2.22, y * .7, 1.5)], .02, 6, 'czern') for y in (-.3, 0, .3)]
    return sk


# podwozie pod kontener: gdzie leży jego środek i jak wysoko jest rama [m]; te same liczby zna Dźwigowy (`RAMA` w `ruch_mechow.py`)
KONT_X, KONT_Z = -1.00, .85


def kontenerowiec(lod=0):
    """Ciężarówka z niską ramą pod kontener 6,06 m: z przodu ta sama kabina, dalej płaskie podwozie z czterema zaczepami i małe koła pod spodem, żeby kontener stał nisko i mech mógł go zdjąć z góry."""
    sk = Siatka(lod); L0 = lod == 0; _kabina(sk, 3.55); _osie_ciezarowki(sk, (3.55,)); R = .36      # środek trzech tylnych osi wypada tam, gdzie w zwykłej ciężarówce, więc jedzie po tym samym torze
    for i, x in enumerate((-2.30, -3.20, -4.10)):
        for q, b in ((1, 'L'), (-1, 'P')): kolo(sk, f'os{i + 1}{b}', (x, 1.02 * q, R), R, .40, False, 'ciezkie', felga='stal')
    zk, x0, x1 = KONT_Z, 2.20, -5.04; pr = .02 if L0 else 0
    # rama: dwie podłużnice, poprzeczki, z tyłu belka świateł; nad kołami płaskie błotniki
    para(sk, lambda s: s.pudlo(((x0 + x1) / 2, .47, zk - .20), (x0 - x1, .16, .28), 'grafit', pr, bez=''))
    for x in ([2.06, 1.3, .5, -.3, -1.1, -1.75, -2.75, -3.65, -4.9] if lod < 2 else [1.9, -4.9]): sk.pudlo((x, 0, zk - .17), (.14, 2.30, .16), 'grafit', pr)
    para(sk, lambda s: (s.pudlo((-3.20, 1.02, zk - .055), (2.74, .50, .030), 'polysk', .008 if L0 else 0), s.pudlo((-3.20, 1.262, zk - .10), (2.74, .016, .12), 'lakier', 0)))
    para(sk, lambda s: (s.pudlo((.62, 1.13, .52), (2.80, .24, .46), 'lakier', .05 if L0 else 0), s.pudlo((.62, 1.254, .60), (2.6, .012, .014), 'zloto', 0), s.pudlo((.62, 1.254, .44), (2.4, .010, .018), 'klosz', 0, 'akcent', 1)))
    # zaczepy pod narożami kontenera i skośne prowadnice, które go naprowadzają
    for x in (KONT_X + 2.94, KONT_X - 2.94):
        sk.pudlo((x, 0, zk - .07), (.24, 2.36, .13), 'ceramika', pr)
        for y in (1.13, -1.13):
            if lod < 2: sk.walec((x, y, zk - .01), .055, .075, [16, 8][lod], 'stal')
            sk.pudlo((x, y * 1.115, zk + .02), (.22, .045, .20), 'odblask', .008 if L0 else 0)
    # ściana za kabiną: chroni ją przed ładunkiem, w niej zbiornik energii i przewody
    sk.pudlo((x0 + .06, 0, 1.42), (.14, 2.34, 1.22), 'ceramika', .04 if L0 else 0); sk.pudlo((x0 - .016, 0, 1.42), (.012, 1.9, .9), 'polysk', 0); sk.pudlo((x0 - .024, 0, 1.92), (.010, 2.1, .020), 'zloto', 0)
    if lod < 2:
        T = napis('TN', .42); plaski_napis(sk, T, (x0 - .026, 0, 1.34), (0, -1, 0), (0, 0, 1), 'ceramika'); [sk.pudlo((x0 - .024, y, 1.42), (.012, .05, .86), 'odblask', 0) for y in (-.98, .98)]
        sk.pudlo((x1 - .03, 0, .62), (.10, 2.36, .18), 'grafit', pr); [sk.pudlo((x1 - .084, y, .62), (.010, .34, .09), 'odblask', 0) for y in (-.62, 0, .62)]
        for y in (-.30, .30): sk.rura([(2.14, y, 1.00), (2.02, y * .9, .78), (1.78, y * .8, .72)], .022, 8 if L0 else 5, 'czern')
        para(sk, lambda s: [s.pudlo((x, 1.262, .33), (.05, .012, .05), 'klosz', 0, 'akcent', 1) for x in (-2.0, 2.0)])
    _swiatla_tylne(sk, x1 - .06, .92, .62); return sk


def straz(lod=0):
    """Wóz gaśniczy: kabina załogowa, zabudowa z żaluzjami, działko wodne na dachu, drabina."""
    sk = Siatka(lod); L0 = lod == 0; _kabina(sk, 2.95, .95, vd=6.05); _osie_ciezarowki(sk, (2.95, -2.35)); _naczepa(sk, 1.0, -4.0, 1.10)
    x0, x1, z0, z1, b = .92, -4.15, .74, 2.92, 1.24; c, w = ((x0 + x1) / 2, 0, (z0 + z1) / 2), (x0 - x1, 2 * b, z1 - z0); skrzynia(sk, x0, x1, z0, z1, b, 'lakier', .08, [(-2.35, .52, .66)]); belka_sygn(sk, (3.02, 0, 3.06), 1.7, .28, .14)
    [sk.pudlo(((a + e) / 2, 0, z0 + .16), (a - e, w[1] + .014, .16), 'odblask', 0, bez='zZ' + k) for a, e, k in ((x0 + .007, -1.70, 'x'), (-3.0, x1 - .007, 'X'))]; [sk.pudlo(((a + e) / 2, 0, z0 + .255), (a - e + .002, w[1] + .018, .018), 'zloto', 0, bez='zZ' + k) for a, e, k in ((x0 + .008, -1.70, 'x'), (-3.0, x1 - .008, 'X'))] if lod < 2 else None; sk.pudlo((c[0], 0, z1 - .28), (w[0] + .014, w[1] + .014, .20), 'ceramika', 0, bez='zZ')
    if lod == 2: _swiatla_tylne(sk, x1 - .02, .95, .92); sk.pudlo((-2.3, .45, z1 + .12), (3.4, .5, .12), 'stal', 0); return sk
    # wnęki kół tylnych i żaluzje schowków
    od = sk.znak()
    for xc, d in ((.22, 1.16), (-1.05, 1.16), (-3.55, 1.0)):
        def zal(s, xc=xc, d=d):
            s.pudlo((xc, b + .004, 1.74), (d, .018, 1.40), 'grafit', .004 if L0 else 0); s.pudlo((xc, b + .010, 1.74), (d - .05, .018, 1.35), 'dach', .005 if L0 else 0)
            if L0: s.pudlo((xc, b + .0205, 1.62), (d - .05, .005, .010), 'czern', 0, bez='y')
            s.pudlo((xc, b + .0215, 2.355), (d - .17, .007, .016), 'klosz', 0, 'akcent', 1, bez='y')
            if L0: s.pudlo((xc, b + .026, 1.115), (.34, .016, .026), 'zloto', .005)
        para(sk, zal)
    T = napis('STRAŻ', .34); [plaski_napis(sk, T, (-2.35, q * (b + .012), 1.92), (-q, 0, 0), (0, 0, 1), 'ceramika') for q in (1, -1)]; [plaski_napis(sk, napis('112', .17), (1.19, q * 1.262, 1.30), (-q, 0, 0), (0, 0, 1), 'ceramika') for q in (1, -1)]
    _swiatla_tylne(sk, x1 - .02, .92, .94); belka_sygn(sk, (-3.95, 0, z1 + .01), 1.6, .18, .10, luk=0)
    # dach: działko wodne, drabina, węże
    # działko to osobna część: `wychyl` = 1 mówi, że kąt obrotu bierze z pola `wychyl` egzemplarza, a nie ze skrętu kół
    r = [18, 8][lod]; sk.walec((-.25, 0, z1), .34, .10, r, 'grafit', faza=.02); sk.czesc('dzialko', 'skret', (-.25, 0, z1), wychyl=1); sk.walec((-.25, 0, z1 + .10), .13, .22, r, 'stal', faza=.02)
    if L0: [sk.loft([owal((x, q * .165, z1 + .36), w_, h_, 14, 3.2) for x, w_, h_ in ((-.72, .05, .18), (-.60, .09, .34), (-.10, .10, .38), (.16, .05, .20))], 'grafit', 50) for q in (1, -1)]
    with sk.wstaw((-.25, 0, z1 + .40), obrot((0, 1, 0), -14)): sk.obrotowa([(0, -.42), (.12, -.38), (.13, -.10), (.085, .10), (.07, .95), (.10, 1.02), (.10, 1.16), (.07, 1.16), (.06, 1.0)], r, ['grafit', 'ogien', 'ogien', 'stal', 'zloto', 'zloto', 'zloto', 'czern'], 'x')
    sk.czesc()
    for y in (.38, .82): sk.pudlo((-2.45, y, z1 + .16), (3.2, .055, .09), 'stal', .01 if L0 else 0)
    for y in (.30, .90): sk.pudlo((-2.45, y, z1 + .10), (3.5, .05, .20), 'grafit', .02 if L0 else 0)      # koryto drabiny
    for x in np.linspace(-3.9, -1.0, 11 if L0 else 5): sk.pudlo((x, .60, z1 + .16), (.045, .42, .045), 'stal', 0)
    plaski_napis(sk, napis('112', .56), (-1.45, -.42, z1 + .006), (0, -1, 0), (1, 0, 0), 'ceramika')
    if not L0: return sk
    para(sk, lambda s: s.rura([(x, b - .05, z1 + .14) for x in np.linspace(.75, -4.0, 8)], .020, 6, 'zloto')); para(sk, lambda s: [s.rura([(x, b - .05, z1), (x, b - .05, z1 + .14)], .016, 6, 'zloto') for x in (.7, -.9, -2.4, -3.9)])
    sk.pudlo((-2.62, -.60, z1 + .15), (.86, .62, .30), 'grafit', .10); sk.pudlo((-2.62, -.60, z1 + .302), (.52, .30, .010), 'polysk', .004); sk.pudlo((-2.185, -.60, z1 + .14), (.012, .34, .12), 'ogien', .004); sk.pudlo((-2.62, -.60, z1 + .075), (.872, .632, .012), 'zloto', 0, bez='zZ')      # zwijadło w obudowie
    sk.pudlo((x1 - .008, 0, 1.76), (.02, 1.84, 1.52), 'grafit', .006); sk.pudlo((x1 - .016, 0, 1.76), (.02, 1.76, 1.45), 'dach', .006); [sk.pudlo((x1 - .0275, 0, 1.44 + i * .48), (.005, 1.74, .010), 'czern', 0, bez='X') for i in range(2)]; sk.pudlo((x1 - .032, 0, 1.075), (.016, .46, .028), 'zloto', .005); sk.pudlo((x1 - .0285, 0, 2.43), (.007, 1.5, .018), 'klosz', 0, 'akcent', 1); sk.pudlo((x1 - .10, 0, .62), (.24, 2.4, .10), 'grafit', .03); [sk.pudlo((x1 - .225, y, .62), (.012, .5, .07), 'odblask', 0) for y in (-.8, 0, .8)]
    para(sk, lambda s: s.rura([(x1 - .06, 1.06, .9), (x1 - .06, 1.06, 2.5)], .02, 6, 'zloto')); return sk


def policja(lod=0): return rodzinny(lod, True)


# ═══════════════════════════════════════════════════════════ LATAJĄCE

def gondole(sk, lista, h=.34, uchwyt=True, **k):
    """Pary gondoli: (nazwa, x, y, z, promień, udział wychylenia). Wirniki po bokach kręcą się przeciwnie."""
    for i, (n, x, y, z, R, w) in enumerate(lista):
        for q, b in ((1, 'L'), (-1, 'P')):
            hh = h * (R / .6) ** .5; gondola(sk, n + b, (x, y * q, z), R, hh, kier=q * (1 if i % 2 else -1), wychyl=w, **k)
            if sk.lod < 2 and uchwyt: sk.czesc(n + b); yw = y - R * 1.05 - .055; sk.walec(A(x, q * yw - (.05 if q > 0 else .11), z), .075 if R > .6 else .06, .16, 16 if sk.lod == 0 else 6, 'grafit', 'y', .012); sk.czesc()


def wysiegnik(sk, P0, P1, c0, c1, g0, g1, mat='lakier', luk=.05, n=7):
    """Skrzydełko od kadłuba do gondoli, obie strony; cięciwa i grubość maleją gładko ku końcowi."""
    n = [n, 4, 2][sk.lod]; f = np.linspace(0, 1, n); m = lambda a, b, q: a + (b - a) * (1 - (1 - q) ** 1.8)
    od = sk.znak(); prz = [przekroj(A(*P0) * (1 - q) + A(*P1) * q + A(0, 0, luk * np.sin(q * PI)), m(c0, c1, q), m(g0, g1, q), n=[16, 8, 4][sk.lod]) for q in f]; sk.loft(prz, mat, 50, (False, True))
    if sk.lod == 0:                        # złota linia natarcia i obudowa węzła mocowania na końcu ramienia
        sk.rura([q[np.argmax(q[:, 0])] + A(.004, 0, .004) for q in prz[2:]], .008, 6, 'zloto', konce=False); P = A(*P1); sk.loft([owal(P + A(x, .02, 0), w, h, 14, 2.6) for x, w, h in ((-c1 * .62, .06, .05), (-c1 * .45, .13, .15), (0, .15, .20), (c1 * .45, .13, .15), (c1 * .62, .06, .05))], 'grafit', 60)
    sk.odbij(od)


def _dziob(p, lod):
    """Światła dziobu na dalszych poziomach: pas dzienny na krawędzi, pod nim reflektory."""
    p.maluj(0, .8, 3.0, 3.5 if lod == 1 else 5.0, 'klosz', 'dzienne', .7 if lod == 1 else .30).maluj(2.25, 3, 3.0, 3.5 if lod == 1 else 5.0, 'kloszTyl', 'tylne', .7 if lod == 1 else .35)
    return p.maluj(.25, .7, 2.5 if lod == 1 else 2.0, 3.0, 'klosz', 'glowne', .7 if lod == 1 else .4)


def swiatla_pozycyjne(sk, x, y, z, R):
    """Czerwone z lewej, zielone z prawej, na zewnętrznym brzegu tylnych gondoli."""
    for q, sw in ((1, 'nawL'), (-1, 'nawP')):
        c = A(x, q * (y + R * 1.09), z + .03)
        if sk.lod: sk.pudlo(c, [(.18, .06, .06), (.34, .16, .14)][sk.lod - 1], 'klosz', 0, sw, 1); continue
        sk.loft([owal(c + A(d, q * .006, 0), .05 * k, .045 * k, 10, 2.4) for d, k in ((-.13, .2), (-.08, .8), (.02, 1.0), (.10, .7), (.14, .2))], 'klosz', 60, sw=sw, ton=1.0)


def plozy(sk, x0, x1, y, z, h=.12, nd=None):
    """Płozy na dwóch parach podpór z amortyzatorem."""
    od = sk.znak()
    if sk.lod < 2:
        for f in (.30, .74): x = x0 + (x1 - x0) * f; sk.loft([przekroj((x, y, z + .04), .16, .045, os=(0, -.35, 1), n=[10, 6][sk.lod]), przekroj((x + .05, y - .13, z + .30), .26, .07, os=(0, -.35, 1), n=[10, 6][sk.lod])], 'grafit', 60)
    m, d = (x0 + x1) / 2, (x0 - x1) / 2; sk.loft([owal((m + d * a, y, z + q), w, g * h / .12, [12, 6, 4][sk.lod], 2.4) for a, q, w, g in ((-1, .10, .02, .03), (-.82, .055, .06, .10), (0, .035, .075, .12), (.82, .055, .06, .10), (1, .10, .02, .03))], 'stal', 50); sk.odbij(od)


def ster(sk, P0, P1, c0, c1, gr=.055, mat='lakier', os=None):
    k = [8, 4, 2][sk.lod]; P0, P1 = A(*P0), A(*P1); o = norm(P1 - P0) if os is None else os
    od = sk.znak(); sk.loft([przekroj(P0 * (1 - f) + P1 * f, c0 + (c1 - c0) * f, gr * (1 - .55 * f), os=o, n=[14, 8, 4][sk.lod]) for f in np.linspace(0, 1, k)], mat, 50, (False, True))
    if sk.lod == 0: a, b = P0 - A(c0 / 2, 0, 0), P1 - A(c1 / 2, 0, 0); sk.rura([a * (1 - f) + b * f for f in (.12, .5, .95)], .011, 6, 'kloszTyl', 'tylne'); [T.__setitem__(slice(None), 1) for T in sk.T[-3:]]
    sk.odbij(od)


def lotny(lod=0):
    sk = Siatka(lod); nd = NW.lotny(); p = siec(Poszycie(nd), lod, gt=(14, 16, 12), v2=(0, 1, 2, 3, 5, 6)); L0 = lod == 0
    p.maluj(0, 3, 0, 2, 'grafit'); szk = 'szyba' if L0 else 'szybaPelna'; p.maluj(0, 3, 5, 6, szk).maluj(0, 3, 6, 8, 'dach' if lod == 2 else 'ceramika')
    if lod == 1: p.maluj(0, 3, 6.5, 8, 'dach')
    if lod < 2: p.maluj(0, 3, 4.25, 5.0, 'polysk').maluj(1.70, 3, 5, 6, 'polysk')
    if L0:
        p.maluj(0, 3, 5.0, 5.06, 'polysk').maluj(0, 3, 5.95, 6.0, 'polysk').maluj(1.30, 1.345, 5.0, 6.0, 'polysk'); p.maluj(0, 3, 6.45, 8, 'dach').rowek_v(6.45, 0, 3, .012, .006)
        p.rowek_t(1.04, 2.55, 4.24).rowek_t(1.32, 2.55, 4.24).rowek_v(2.55, 1.04, 1.32).rowek_t(1.72, 2.05, 4.24); p.wneka(1.07, 1.115, 3.40, 3.50, .012, 'zloto', 'grafit', brzeg=.006)
        p.wneka(0, .82, 2.72, 3.42, .012, 'polysk', 'grafit', brzeg=.008); p.wneka(1.46, 1.64, 2.45, 2.85, .035, 'czern', 'grafit', brzeg=.018)
    else: _dziob(p, lod)
    p.buduj(sk, rowki=L0); p.spod(sk, 'grafit')
    gondole(sk, [('przod', 1.30, 1.50, .66, .50, 1.0), ('tyl', -1.22, 1.80, .92, .72, 1.0)]); wysiegnik(sk, (1.05, .50, .56), (1.30, 1.00, .66), 1.20, .48, .26, .15); wysiegnik(sk, (-.86, .40, .78), (-1.22, 1.07, .92), 1.75, .72, .33, .18)
    ster(sk, (-2.50, .06, .84), (-3.02, .62, 1.52), .78, .32, os=(0, .64, .77))
    if lod == 2: return sk
    wzdluz(nd, sk, 0, 2.40, 4.18, .013, 'zloto', unies=.002, gr=.006, n=60); plozy(sk, 1.05, -1.05, .40, -.10); swiatla_pozycyjne(sk, -1.22, 1.80, .92, .72)
    if not L0: return sk
    p.podszewka(sk, 5.0); wanna(sk, nd, 1.05, -1.35, .32, v=4.9); wzdluz(nd, sk, 0, .78, 3.18, .016, 'klosz', 'dzienne', unies=-.010, gr=.009, n=30, ton=1); P, n, u, g = nd.rama(.42, 2.89); para(sk, lambda s: kostki(s, P - n * .008, n, u, g, 5, 1)); wzdluz(nd, sk, 1.12, 1.62, 1.55, .014, 'klosz', 'akcent', unies=.0, gr=.006, n=24, ton=1)
    for x, y in ((.46, .30), (.46, -.30), (-.52, .27), (-.52, -.27)): fotel(sk, x, y, .30, 0, .46, wys=.70)
    kokpit(sk, 1.16, .76, .70, .30); czujnik_dachu(sk, nd, .48, .15, .28, .035); sk.walec((-2.62, 0, .93), .022, .05, 10, 'klosz', sw='strob', ton=1); return sk


def aerotaxi(lod=0):
    sk = Siatka(lod); nd = NW.taksowka_lotna(); p = siec(Poszycie(nd), lod, gt=(14, 16, 12), v2=(0, 1, 2, 3, 5, 6)); L0 = lod == 0; t = lambda x: float(nd.tx(x)); szk = 'szyba' if L0 else 'szybaPelna'
    p.maluj(0, 3, 0, 2, 'grafit').maluj(0, 3, 2, 3, 'ceramika').maluj(0, 3, 5, 6, szk).maluj(0, 3, 6, 8, 'lakier'); tA, tB = t(.62), t(-.72)
    if lod < 2: p.maluj(0, 3, 4.0, 5.0, 'polysk')
    if L0:
        p.maluj(0, 3, 5.0, 5.05, 'polysk').maluj(0, 3, 5.95, 6.0, 'polysk').maluj(tA - .012, tA + .012, 5, 6, 'polysk').maluj(tB - .012, tB + .012, 5, 6, 'polysk').maluj(2.0, 2.05, 5, 6, 'polysk'); p.maluj(0, 3, 6.0, 6.36, 'ceramika').rowek_v(6.36, 0, 3, .012, .006)
        p.rowek_t(tA, 2.05, 3.98).rowek_t(tB, 2.05, 3.98).rowek_v(2.05, tA, tB); p.wneka(tB - .055, tB - .010, 3.30, 3.42, .012, 'zloto', 'grafit', brzeg=.006); p.wneka(0, .84, 2.72, 3.42, .012, 'polysk', 'grafit', brzeg=.008).wneka(2.2, 3, 2.26, 2.80, .012, 'polysk', 'grafit', brzeg=.008)
        # szachownica taksówki wzdłuż boku
        for i in range(14):
            a = tA + .02 + (tB - tA - .10) * i / 14; b = tA + .02 + (tB - tA - .10) * (i + 1) / 14; p.maluj(a, b, 2.86 if i % 2 else 2.96, 2.96 if i % 2 else 3.06, 'czern')
    else: _dziob(p, lod)
    p.buduj(sk, rowki=L0); p.spod(sk, 'grafit'); gondole(sk, [('przod', 1.62, 1.78, .98, .64, 1.0), ('tyl', -1.66, 1.84, 1.18, .66, 1.0)], pancerz='ceramika', warga='lakier')
    wysiegnik(sk, (1.02, .80, .56), (1.60, 1.14, .97), 1.45, .60, .30, .20, 'ceramika', luk=.0); wysiegnik(sk, (-1.02, .74, .60), (-1.63, 1.18, 1.17), 1.55, .64, .32, .21, 'ceramika', luk=.0)
    # znak dachowy
    zd = float(nd.L[-1].z(-.35)); sk.pudlo((-.35, 0, zd + .085), (.26, .92, .16) if lod < 2 else (.60, 1.0, .16), 'ekran', .035 if L0 else 0, 'tablica', .16 if lod < 2 else .75)
    if lod < 2: [plaski_napis(sk, napis('TAXI', .115), (-.35 + q * .134, 0, zd + .085), (0, q, 0), (0, 0, 1), 'klosz', 'tablica', 1) for q in (1, -1)]
    if lod == 2: return sk
    naklej(nd, sk, napis('TAXI', .15), -.05, .52, 'czern'); plozy(sk, 1.15, -1.25, .52, -.08, .14); swiatla_pozycyjne(sk, -1.66, 1.84, 1.18, .66); wzdluz(nd, sk, 0, 3, 3.96, .013, 'zloto', unies=.002, gr=.006, n=60)
    if not L0: return sk
    p.podszewka(sk, 5.0); wanna(sk, nd, 1.35, -1.55, .30, v=4.95); wzdluz(nd, sk, 0, .80, 3.18, .016, 'klosz', 'dzienne', unies=-.010, gr=.009, n=30, ton=1); P, n, u, g = nd.rama(.46, 2.89); para(sk, lambda s: kostki(s, P - n * .008, n, u, g, 5, 1)); wzdluz(nd, sk, 2.24, 3, 2.66, .018, 'kloszTyl', 'tylne', unies=-.010, gr=.008, n=26, ton=1); wzdluz(nd, sk, 2.28, 2.62, 2.42, .024, 'kloszTyl', 'stop', unies=-.010, gr=.007, n=12, ton=1); kier(sk, lambda s: wzdluz(nd, s, .62, .81, 2.90, .018, 'klosz', 'kierL', unies=-.010, gr=.006, n=8, ton=1, odbij=False))
    wzdluz(nd, sk, .9, 2.1, 1.5, .014, 'klosz', 'akcent', unies=.0, gr=.006, n=24, ton=1)
    for x, y, r in ((.62, .36, 0), (.62, -.36, 0), (-.86, .38, 0), (-.86, -.38, 0)): fotel(sk, x, y, .30, r, .54, wys=.78)
    kokpit(sk, 1.36, .80, 1.10, .28, wolant=False); sk.pudlo((-.12, 0, .52), (.30, .30, .44), 'tapicerka', .05); sk.pudlo((-.12, 0, .745), (.34, .34, .012), 'zloto', .004); sk.walec((-2.10, 0, 1.0), .022, .05, 10, 'klosz', sw='strob', ton=1); return sk


def kurier(lod=0):
    """Dron towarowy: grzbiet nośny z sześcioma gondolami, bezzałogowa głowica i podwieszony moduł."""
    sk = Siatka(lod); L0 = lod == 0; nd = NW.kurier_glowica(); f = .03 if L0 else 0; hx = 2.05
    with sk.wstaw((hx, 0, 0)):
        p = siec(Poszycie(nd), lod, gt=(14, 6, 4), v2=(0, 1, 2, 3, 5, 6)); p.maluj(0, 3, 0, 2, 'grafit').maluj(0, 3, 6, 8, 'ceramika').maluj(0, 1.75, 5, 6, 'szybaPelna')
        if L0: p.maluj(0, 3, 4, 5, 'polysk').wneka(0, .82, 2.70, 3.46, .012, 'polysk', 'grafit', brzeg=.008).rowek_t(1.2, 2.2, 3.98)
        else: _dziob(p, lod)
        p.buduj(sk, rowki=L0); p.spod(sk, 'grafit')
        if L0: wzdluz(nd, sk, 0, .78, 3.20, .016, 'klosz', 'dzienne', unies=-.010, gr=.009, n=26, ton=1); P, n, u, g = nd.rama(.42, 2.89); para(sk, lambda s: kostki(s, P - n * .008, n, u, g, 4, 1)); wzdluz(nd, sk, 0, 1.9, 3.95, .013, 'zloto', unies=.002, gr=.006, n=40); sk.obrotowa([(.085, -.06), (.085, .04), (.06, .075), (0, .085)], 18, ['grafit', 'polysk', 'polysk'], c=(hx * 0 + .95, 0, 1.12), odwroc=False)
    # grzbiet: dwie belki i pokrywa
    para(sk, lambda s: s.pudlo((-1.05, .30, 1.72), (4.30, .16, .30), 'stal', f)); sk.pudlo((-1.05, 0, 1.80), (4.25, .50, .22), 'grafit', f); sk.pudlo((-1.05, 0, 1.925), (3.9, .30, .035), 'ceramika', .01 if L0 else 0)
    G = [('przod', 1.72, 1.66, 1.80, .66, 1.0), ('srod', -.62, 1.76, 1.86, .66, 1.0), ('tyl', -2.96, 1.66, 1.92, .66, 1.0)]; gondole(sk, G)
    for _, x, y, z, R, _w in G:                     # belka skrzynkowa: szeroka nasada w kołnierzu grzbietu, złota krawędź
        y1 = y - R * 1.045; n = [16, 6, 4][lod]; w = lambda q, a, b: a + (b - a) * q
        para(sk, lambda s: s.loft([owal((x, .30 + (y1 - .30) * q, 1.76 + (z - 1.76) * q), w(q, .56, .30), w(q, .23, .15), n, 5, 'y') for q in ((0, .35, .7, 1.0) if lod < 2 else (0, 1.0))], 'ceramika', 50, (False, False)))
        if L0: para(sk, lambda s: (s.loft([owal((x, yy, 1.765), .64, .29, 16, 5, 'y') for yy in (.36, .46)], 'grafit', 30), s.loft([owal((x, y1 + yy, z), .37, .21, 16, 5, 'y') for yy in (-.05, .03)], 'grafit', 30), s.rura([(x + w(q, .285, .155), .47 + (y1 - .53) * q, 1.76 + (z - 1.76) * q) for q in (0, .5, 1.0)], .009, 6, 'zloto', konce=False)))
    # moduł ładunkowy
    c, w = (-1.05, 0, .92), (3.70, 1.72, 1.16); sk.pudlo(c, w, 'lakier', .10 if L0 else .06 if lod == 1 else 0); sk.pudlo((-1.05, 0, 1.55), (3.0, .9, .12), 'grafit', f)
    para(sk, lambda s: s.pudlo((-1.05, .20, 1.945), (3.4, [.022, .03, .07][lod], .012), 'klosz', 0, 'dzienne', [.7, .6, .5][lod]))
    if lod == 2: return sk
    [plaski_napis(sk, napis('KURIER TN', .25), (-1.79, q * .625, 1.506), (-q, 0, 0), (0, -q, 0), 'ceramika') for q in (1, -1)]
    sk.pudlo((c[0], 0, .56), (w[0] + .012, w[1] + .012, .10), 'ceramika', 0, bez='zZ'); sk.pudlo((c[0], 0, .625), (w[0] + .014, w[1] + .014, .014), 'zloto', 0, bez='zZ'); [plaski_napis(sk, napis('TN', .50), (x_, q * .872, 1.02), (-q, 0, 0), (0, 0, 1), 'ceramika') for q in (1, -1) for x_ in (-1.78, .32)]; plaski_napis(sk, napis('KURIER TN', .20), (-2.927, 0, 1.18), (0, -1, 0), (0, 0, 1), 'klosz') if L0 else None
    [sk.pudlo((x, 0, 1.60), (.26, 1.80, .11), 'grafit', .03 if L0 else 0) for x in (.45, -2.55)]; para(sk, lambda s: [(s.pudlo((x, .885, 1.42), (.20, .055, .36), 'grafit', .015 if L0 else 0), s.pudlo((x, .918, 1.31), (.11, .020, .10), 'zloto', .008 if L0 else 0)) for x in (.45, -2.55)]); swiatla_pozycyjne(sk, -2.96, 1.66, 1.92, .66)
    para(sk, lambda s: s.pudlo((-3.215, .22, 1.74), (.03, .24, .07), 'kloszTyl', 0, 'tylne', 1)); para(sk, lambda s: s.pudlo((-3.215, .30, 1.64), (.03, .12, .06), 'kloszTyl', 0, 'stop', 1))
    if not L0: return sk
    para(sk, lambda s: [s.pudlo((x, .858, .98), (.05, .030, .66), 'lakier', .008) for x in (-.44, -.67, -.90)]); para(sk, lambda s: [s.pudlo((x, .83, z), (.16, .10, .14), 'grafit', .02) for x in (.74, -2.84) for z in (.38, 1.46)])
    para(sk, lambda s: s.rura([(.9, .30, 1.60), (-.6, .33, 1.565), (-2.9, .30, 1.60)], .022, 6, 'czern')); plozy(sk, .55, -2.65, .62, .21, .12); sk.pudlo((-2.915, 0, .95), (.02, .012, .9), 'czern'); sk.walec((-3.0, 0, 1.94), .022, .05, 10, 'klosz', sw='strob', ton=1)
    sk.pudlo((-2.906, 0, .93), (.02, 1.36, .84), 'grafit', .006); sk.pudlo((-2.914, 0, .93), (.02, 1.28, .77), 'dach', .006); sk.pudlo((-2.928, 0, .60), (.018, .40, .03), 'zloto', .006); para(sk, lambda s: s.pudlo((-2.926, .59, .93), (.012, .03, .62), 'kloszTyl', 0, 'tylne', 1)); return sk


def patrol(lod=0):
    """Patrol: krótka, szeroka kabina obserwacyjna, wirniki wbudowane w skrzydła, ogon z dwoma wentylatorami, belka jak na radiowozie."""
    sk = Siatka(lod); nd = NW.patrol(); p = siec(Poszycie(nd), lod, gt=(16, 14, 10), v2=(0, 1, 2, 3, 5, 6)); L0 = lod == 0; t = lambda x: float(nd.tx(x)); szk = 'szyba' if L0 else 'szybaPelna'; tA, tB, tC = t(.92), t(-.42), t(-1.02)
    p.maluj(0, 3, 0, 2, 'grafit').maluj(0, 3, 5, 6, szk).maluj(0, 3, 6, 8, 'pas').maluj(tC, 3, 2.0, 4.0, 'pas').maluj(tC + .06, 3, 5, 6, 'pas')
    if lod < 2: p.maluj(0, 3, 4.30, 5.0, 'polysk').maluj(.10, .74, 1.30, 2.0, szk)
    if L0:
        p.maluj(0, 3, 6.0, 6.34, 'ceramika').rowek_v(6.34, 0, 3, .012, .006); p.maluj(0, 3, 5.0, 5.08, 'polysk').maluj(0, 3, 5.93, 6.0, 'polysk').maluj(tA - .012, tA + .012, 5, 6, 'polysk').maluj(tB - .014, tB + .010, 5, 6, 'polysk')
        p.rowek_t(tA, 2.2, 4.28).rowek_t(tB, 2.2, 4.28).rowek_v(2.2, tA, tB).rowek_t(tC, 2.0, 4.28); p.wneka(tB - .060, tB - .016, 3.45, 3.60, .012, 'zloto', 'grafit', brzeg=.006)
        p.maluj(.08, .10, 1.28, 2.0, 'polysk').maluj(.74, .77, 1.28, 2.0, 'polysk').maluj(.08, .77, 1.25, 1.30, 'polysk'); p.wneka(.0, .84, 2.80, 3.40, .012, 'polysk', 'grafit', brzeg=.008).wneka(2.20, 3, 2.24, 2.86, .012, 'polysk', 'grafit', brzeg=.008)
    else: _dziob(p, lod)
    p.buduj(sk, rowki=L0); p.spod(sk, 'grafit')
    S1, R1, S2, R2 = A(-.30, 2.06, .84), .86, A(-2.88, .47, 1.00), .345
    ob = plat(sk, S1, R1 * 1.05, [(1.30, .50), (1.22, 1.25), (1.02, 2.05), (.52, 3.00), (.02, 3.42), (-.74, 3.44), (-1.26, 2.80), (-1.52, 2.0), (-1.74, 1.15), (-1.80, .50)], .30, 'lakier', koniec=3.02)
    plat(sk, S2, R2 * 1.05, [(-2.00, -.09), (-2.04, .62), (-2.62, 1.00), (-3.34, 1.05), (-3.42, .90), (-3.40, -.09)], .17, 'lakier', gladz=1)
    sk.loft([owal((x, 0, z_), w_, h_, [16, 8, 4][lod], 2.8) for x, z_, w_, h_ in ((-2.05, 1.03, .40, .20), (-2.60, 1.02, .30, .20), (-3.20, 1.00, .22, .17), (-3.62, .99, .10, .10))], 'lakier', 50)      # belka ogonowa między wentylatorami
    gondole(sk, [('skrzydlo', *S1, R1, 0)], h=.33, uchwyt=False, pancerz='grafit', cien=1.42); gondole(sk, [('ogon', *S2, R2, 0)], h=.26, uchwyt=False, pancerz='grafit', cien=1.35)
    ster(sk, (-2.88, .93, 1.02), (-3.30, 1.06, 1.64), .74, .38, mat='pas', os=(0, .2, .98)); ster(sk, (-.50, 3.36, .84), (-.92, 3.50, 1.20), .60, .32, mat='pas', os=(0, .36, .93))
    # światła krawędzi natarcia skrzydeł
    q = ob[(ob[:, 0] > .30) & (ob[:, 1] > 1.22) & (ob[:, 1] < 3.0)]; q = q[np.argsort(q[:, 1])]
    if len(q) > 1: para(sk, lambda s: (s.rura([(a + .016, b + .008, S1[2]) for a, b in q], [.015, .018, .03][lod], [6, 4, 3][lod], 'klosz', 'dzienne', konce=False), s.T[-1].__setitem__(slice(None), 1)))
    zd = lambda x: float(nd.L[-1].z(x)); belka_sygn(sk, (.10, 0, zd(.10) + .012), 1.10, .24 if lod < 2 else .46, .10 if lod < 2 else .18); swiatla_pozycyjne(sk, -.36, 3.44, .81, 0)
    para(sk, lambda s: s.pudlo((-.36, 3.16, S1[2] + [.137, .133, .10][lod]), [(.62, .05, .012), (.66, .08, .012), (1.0, .34, .02)][lod], 'czern', 0, 'naped', [1.0, .8, .6][lod]))      # błękitny znak patrolu na końcach skrzydeł
    if lod == 2: return sk
    plaski_napis(sk, napis('TN 4', .34), (-.60, 0, zd(-.60) + .014), (0, -1, 0), (1, 0, 0), 'ceramika'); [plaski_napis(sk, napis('POLICJA', .27), (.88, q * 1.62, S1[2] + .152), (0, -1, 0), (1, 0, 0), 'pas') for q in (1, -1)]
    naklej(nd, sk, napis('PATROL', .19), -1.40, .74, 'ceramika'); plozy(sk, 1.00, -1.40, .46, -.07, .14)
    # głowica obserwacyjna pod nosem: kula z trzema obiektywami w obejmie
    k = [22, 10][lod]; sk.walec((1.38, 0, .17), .13, .10, k, 'grafit', faza=.02); th = np.linspace(-90, 90, [11, 6][lod]); c = A(1.38, 0, .07); sk.obrotowa([(.15 * np.cos(np.radians(a)), .15 * np.sin(np.radians(a))) for a in th], k, 'polysk', c=c, kat=80)
    if not L0: return sk
    for dy, dz, r in ((0, -.03, .058), (.075, .035, .032), (-.075, .035, .032)): n = norm(A(.80, dy * 5, -.30 + dz * 4)); sk.walec(c + n * .125, r, .034, 16, 'stal', 'x', .004); sk.walec(c + n * .125 + A(.030, 0, 0), r * .78, .008, 16, 'klosz' if r > .05 else 'ekran', 'x', 0, 'glowne' if r > .05 else 0, 1 if r > .05 else 0)
    p.podszewka(sk, 5.0); wanna(sk, nd, 1.15, -.60, .30, v=4.95); wzdluz(nd, sk, 0, .80, 3.24, .014, 'klosz', 'dzienne', unies=-.010, gr=.009, n=28, ton=1); P, n, u, g = nd.rama(.40, 2.97); para(sk, lambda s: kostki(s, P - n * .008, n, u, g, 5, 1))
    wzdluz(nd, sk, 2.24, 3, 2.72, .018, 'kloszTyl', 'tylne', unies=-.010, gr=.008, n=22, ton=1); wzdluz(nd, sk, 2.28, 2.66, 2.46, .026, 'kloszTyl', 'stop', unies=-.010, gr=.007, n=12, ton=1); kier(sk, lambda s: wzdluz(nd, s, .64, .82, 2.96, .020, 'klosz', 'kierL', unies=-.010, gr=.006, n=8, ton=1, odbij=False)); wzdluz(nd, sk, 0, 3, 4.16, .012, 'zloto', unies=.002, gr=.006, n=60)
    for y in (.36, -.36): fotel(sk, .30, y, .32, 0, .52, 'tapicerka', .78)
    kokpit(sk, 1.10, .86, 1.12, .28); czujnik_dachu(sk, nd, .56, .15, .26, .032); sk.walec((-3.40, 0, 1.055), .022, .05, 10, 'klosz', sw='strob', ton=1); sk.rura([(-1.55, .22, 1.40), (-1.62, .22, 1.66), (-1.72, .22, 1.98)], .006, 5, 'czern'); return sk


MODELE = dict(miejski=miejski, rodzinny=rodzinny, sportowy=sportowy, limuzyna=limuzyna, dostawczy=dostawczy, autobus=autobus, ciezarowka=ciezarowka, kontenerowiec=kontenerowiec, policja=policja, karetka=karetka, straz=straz, lotny=lotny, aerotaxi=aerotaxi, kurier=kurier, patrol=patrol)
# `kabina`: kształt cienia liczonego na jezdni — (wysokość dołu nadwozia, długość i szerokość kabiny jako część całości, jej przesunięcie [m]).
_o = lambda tytul, rodzaj, kategoria, **k: dict(tytul=tytul, rodzaj=rodzaj, kategoria=kategoria, **k)
OPIS = dict(
    miejski=_o('Miejski', 'jezdzacy', 'osobowy', kabina=[.60, .66, .74, -.18]), rodzinny=_o('Rodzinny', 'jezdzacy', 'osobowy', kabina=[.60, .56, .68, -.45]), sportowy=_o('Sportowy', 'jezdzacy', 'osobowy', kabina=[.68, .36, .46, -.55]), limuzyna=_o('Limuzyna', 'jezdzacy', 'osobowy', kabina=[.61, .46, .64, -.50]),
    dostawczy=_o('Dostawczy', 'jezdzacy', 'uzytkowy', kabina=[.48, .80, .88, -.45]), autobus=_o('Autobus', 'jezdzacy', 'uzytkowy', kabina=[.90, .96, .92, -.1]), ciezarowka=_o('Ciężarówka', 'jezdzacy', 'uzytkowy', kabina=[.80, .72, .98, -1.45]), kontenerowiec=_o('Ciężarówka pod kontener', 'jezdzacy', 'uzytkowy', kabina=[.20, .10, .92, 3.60]),
    policja=_o('Policja', 'jezdzacy', 'sluzbowy', sluzba=True, kabina=[.58, .56, .68, -.45]), karetka=_o('Karetka', 'jezdzacy', 'sluzbowy', sluzba=True, kabina=[.46, .80, .88, -.45]), straz=_o('Straż pożarna', 'jezdzacy', 'sluzbowy', sluzba=True, kabina=[.88, .94, .96, 0]),
    lotny=_o('Osobowy latający', 'latajacy', 'osobowy', szerCienia=.80, kabina=[.6, .5, .8, -.2]), aerotaxi=_o('Taksówka powietrzna', 'latajacy', 'uzytkowy', szerCienia=.95, kabina=[.6, .6, .8, -.2]), kurier=_o('Dron towarowy', 'latajacy', 'uzytkowy', szerCienia=.90, kabina=[.8, .8, .9, -.4]), patrol=_o('Patrol powietrzny', 'latajacy', 'sluzbowy', sluzba=True, szerCienia=.85, kabina=[.6, .5, .8, -.4]),
)
