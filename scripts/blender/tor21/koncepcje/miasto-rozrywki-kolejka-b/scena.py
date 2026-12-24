# SCENA W BLENDERZE: miasto rozrywki z jego własnych modułów + Golfsztrom + park „Rafa”. Podmiany funkcji układu działają tylko w tym procesie; cudzych plików nie zmienia.
import math
import sys
from pathlib import Path
import numpy as np
TU = Path(__file__).resolve().parent; MR = TU.parent / 'miasto-rozrywki'; WSP = TU.parents[1] / 'wspolne'
for q in (str(WSP), str(MR), str(TU)):
    if q in sys.path: sys.path.remove(q)
    sys.path.insert(0, q)
import uklad as U                                                            # noqa: E402
import golfsztrom as F                                                       # noqa: E402
import park as PK                                                            # noqa: E402

rad = math.radians


def podmien_uklad():
    """Wyspy parku i lej w morzu wchodzą do tych samych funkcji, z których miasto robi grunt, wodę, plaże i rozstawia łodzie."""
    import mapy, teren, bryly_kolejki as BK, bryly_parku as BP
    lad0, wys0, pia0, obs0, pla0 = U.lad, U.wysokosc, U.piasek, U.obszar, teren.plac; c = BK.srodek_krateru()[0]; rk = BK.KRATER['r0'] + 4
    def okno(x, g): return (x > 16500) & (x < 20600) & (g > 500) & (g < 2700)
    def z_parkiem(f0, f):
        def w(x, g):
            x, g = np.broadcast_arrays(np.asarray(x, float), np.asarray(g, float)); v = np.array(f0(x, g), copy=True); m = okno(x, g)
            if m.any(): v = np.atleast_1d(v); m = np.atleast_1d(m); X, G = np.atleast_1d(x), np.atleast_1d(g); v[m] = f(v[m], PK.lad(X[m], G[m]), X[m], G[m]); v = v.reshape(np.shape(x))
            return v
        return w
    U.lad = z_parkiem(lad0, lambda v, L, x, g: np.maximum(v, L)); U.piasek = z_parkiem(pia0, lambda v, L, x, g: np.where(L > -5, 21, v))
    U.wysokosc = z_parkiem(wys0, lambda v, L, x, g: np.where(L > 0, U.H_WODY + 1 + 7 * U.gladko(0, 27, L), v)); U.obszar = lambda x, g: obs0(x, g) & (np.hypot(x - c[0], g - c[1]) > rk)
    teren.plac = lambda x, g: np.maximum(pla0(x, g), (PK.lad(x, g) > 0) & BP.zajete(x, g, 8)).astype(np.float32)
    m = mapy.mapy(); x, g = np.arange(mapy.X0, mapy.X1, mapy.KR), np.arange(mapy.G0, mapy.G1, mapy.KR); i, j = (x > 15600) & (x < 20600), (g > 500) & (g < 2700); X, G = np.meshgrid(x[i], g[j]); L = PK.lad(X, G); L = np.where(np.hypot(X - c[0], G - c[1]) < rk + 60, 2.0, L); k = np.ix_(j, i); m['L'] = m['L'].copy(); m['H'] = m['H'].copy(); m['L'][k] = np.maximum(m['L'][k], L); m['H'][k] = np.where(L > 0, U.H_WODY + 1 + 7 * U.gladko(0, 27, L), m['H'][k])


STALE, RUCHOME = 'PB ', 'PB ruch '
def _obiekt(b, nazwa, zlacz=.02, kat=50.0):
    """Obiekt w scenie z gładkim cieniowaniem: wierzchołki o tym samym położeniu i barwie są zespolone, krawędzie ostrzejsze niż `kat` zostają ostre."""
    if not (b.q or b.t): return None
    import bpy, baza, przyroda as P
    from siatki import kol
    Q = np.concatenate(b.q) if b.q else np.zeros((0, 4, 3)); T = np.concatenate(b.t) if b.t else np.zeros((0, 3, 3)); c = np.concatenate([np.repeat(np.concatenate(b.c), 4, 0) if b.c else np.zeros((0, 4)), np.repeat(np.concatenate(b.d), 3, 0) if b.d else np.zeros((0, 4))]); v = np.concatenate([Q.reshape(-1, 3), T.reshape(-1, 3)]); n = len(Q); i = np.concatenate([(np.arange(n)[:, None] * 4 + np.array([0, 1, 2, 0, 2, 3])).ravel(), 4 * n + np.arange(3 * len(T))])
    k = np.zeros(len(v), np.uint64)
    for a, m in zip(np.concatenate([np.rint(v / zlacz), np.rint(c * 255)], 1).astype(np.int64).T, (0x9E3779B97F4A7C15, 0xC2B2AE3D27D4EB4F, 0x165667B19E3779F9, 0x27D4EB2F165667C5, 0x85EBCA77C2B2AE63, 0x2545F4914F6CDD1D, 0x9FB21C651E98DF25)): k = (k ^ a.astype(np.uint64)) * np.uint64(m); k ^= k >> np.uint64(29)
    _, ix, inv = np.unique(k, return_index=True, return_inverse=True); f = inv.reshape(-1)[i].reshape(-1, 3); f = f[(f[:, 0] != f[:, 1]) & (f[:, 1] != f[:, 2]) & (f[:, 0] != f[:, 2])]; v = v[ix]; me = baza.siatka(nazwa, P.na_scene(v[:, 0], v[:, 1], v[:, 2]), f.ravel(), [('Color', 'FLOAT_COLOR', c[ix])], baza.material_kodow(), plaskie=False)
    if hasattr(bpy, 'app'): me.shade_smooth(); me.set_sharp_from_angle(angle=rad(kat))
    o = bpy.data.objects.new(nazwa, me); kol().objects.link(o); return o


def postaw_stale(log):
    """Wszystko, co się nie rusza."""
    import baza, bryly_kolejki as BK, bryly_parku as BP, wzory, zapadlisko, teren
    from siatki import instancje
    c, r = BK.srodek_krateru()[0], BK.KRATER['r0'] - 4; e = np.linspace(-1, 1, 8)                          # lej: otwór w płycie tarasu pod morzem
    for a, q in zip(e, e[1:]): w = math.sqrt(1 - min(abs(a), abs(q)) ** 2) if a * q > 0 else 1.0; baza.wytnij(c[0] + a * r, c[0] + q * r, -2160 - c[1] - r * w, -2160 - c[1] + r * w, -900, -396, 'lej w lagunie')
    for n, f in (('struny', BK.struny), ('kolumny', BK.kolumny), ('maszty', BK.maszty), ('dworzec', BK.dworzec), ('kołnierz', BK.kolnierz), ('krater', BK.krater), ('zaułek', zaulek)): _obiekt(f(), STALE + n); log(n)
    for n, f in (('plac', BP.plac_i_mostki), ('brama', BP.brama), ('żebra Fiszbinu', BP.kratownica_fiszbinu), ('Bystrze', BP.bystrze), ('Marlin', BP.tor_marlina)): _obiekt(f(), STALE + n); log(n)
    M_ = BP.miejsca_pawilonow(); instancje(STALE + 'pawilony', BP.pawilon().wzor('pawilon rafy'), M_[:, 0], M_[:, 1], U.wysokosc(M_[:, 0], M_[:, 1]), M_[:, 2])
    # Ludzie, palmy w donicach i stragany: te same odcinki promenady co na bulwarze miasta, wzdłuż alei i wokół placu.
    X, G, H, Q = [], [], [], []; (x0, g0), (x1, g1), s = PK.MOSTKI[0]
    for g in np.arange(g0 + 40, g1 - 20, 60.0): X.append(x0); G.append(g); H.append(PK.H_PLACU + 1.6 + 9 * math.sin(math.pi * (g - g0) / (g1 - g0))); Q.append(math.pi / 2)
    for k in range(21): f = 2 * math.pi * k / 21 + .15; r = 222.0; X.append(PK.SRODEK[0] + r * math.cos(f)); G.append(PK.SRODEK[1] + r * math.sin(f)); H.append(PK.H_PLACU + .3); Q.append(f + math.pi / 2)
    X, G, H, Q = (np.array(q) for q in (X, G, H, Q))
    for i in range(2): m = np.arange(len(X)) % 2 == i; wzory.stawiaj(f'bulwar{i}', X[m], G[m], H[m], Q[m], 1.0, nazwa=f'PB promenada {i}')
    L = np.random.default_rng(11); n = 26000; x, g = L.uniform(16850, 20350, n), L.uniform(720, 2400, n); l = PK.lad(x, g); FT = PK.fiszbin().P; b_ = np.zeros(n, bool)
    for a in range(0, n, 2000): q = slice(a, a + 2000); b_[q] = (np.hypot(x[q, None] - FT[None, ::12, 0], g[q, None] - FT[None, ::12, 1]).min(1) < 30)
    ok = (l > 24) & (U.szum(x / 70, g / 70, 3) < .66) & ~BP.zajete(x, g, 6) & ~b_ & (np.min([np.hypot(x - a, g - c) for a, c, _ in M_], 0) > 36); wzory.sadz(x[ok], g[ok], U.wysokosc(x[ok], g[ok]) - .3, 15, dict(palma=4, daktylowiec=2.5, pinia=1.2, kwitnace=1.4, krzew=2.2, bananowiec=.6), los=L); log(f'drzewa parku: {int(ok.sum())}'); Bz = PK.bystrze(); q = np.nonzero(Bz['s'] < Bz['s'][-1] - 360)[0][::5]; ro = Bz['P'][q, :2] - np.array(PK.PLATY['bystrze'][:2]); ro = ro / np.linalg.norm(ro, axis=1, keepdims=True); wzory.sadz(Bz['P'][q, 0] - ro[:, 0] * 19, Bz['P'][q, 1] - ro[:, 1] * 19, Bz['P'][q, 2] + 4, 10, dict(palma=3, krzew=2, kwitnace=.6), los=L)
    # Bryzgi: lej w morzu, rozcięta Kurtyna, zjazd „Bystrza”, lądowanie na wodzie przed dworcem.
    import przyroda as P
    c = BK.srodek_krateru()[0]; mg = [(P.na_scene(c[0] + 150 * math.cos(f), c[1] + 150 * math.sin(f), 6 - 40 * (i % 3)), 34 + 10 * (i % 2)) for i, f in enumerate(np.linspace(0, 6.1, 15))]; K0 = F.ramka(F.s_zn('kurtyna') - 60)[0]; mg += [(P.na_scene(*(K0 + (dx, dg, 30 + 22 * abs(dx) / 40))), 46) for dx, dg in ((-40, 40), (-10, 10), (30, -30), (0, 60))]; B = PK.bystrze()['P'][-1]; mg += [(P.na_scene(B[0] + a, B[1] + q, 20 + z), r) for a, q, z, r in ((-22, 0, 0, 22), (20, 8, 4, 20), (0, -26, 8, 24), (6, 22, 2, 18))]; zapadlisko.mgla(mg, .34)


def zaulek():
    """„Zaułek Pod Falą”: sala półświatka w korpusie ringu, przez którą tunel przebiega przez cztery sekundy. Domy z kontenerów na półkach po obu stronach, w dole czarna woda."""
    import zapadlisko
    import bryly_kolejki as BK
    from bryly_toru import Bryla, CIEPLE, ROZ, POMAR, CYJAN, FIOLET, barwa
    from siatki import instancje, SMOLA, RDZA, RDZA2, BETON
    b = Bryla(); d = F.s_zn('dno'); s, P, T, R, U_ = BK.probki(d - 520, d + 420, 20.0); poz = np.stack([-T[:, 1], T[:, 0], 0 * s], 1); poz /= np.linalg.norm(poz, axis=1, keepdims=True); z = np.array([0, 0, 1.]); W = lambda a, h: P + poz * a + z * h
    for (a0, h0), (a1, h1), c in (((-190, -70), (190, -70), (.010, .022, .030, 0)), ((190, -70), (215, 10), SMOLA), ((215, 10), (170, 110), RDZA2), ((170, 110), (0, 150), SMOLA), ((0, 150), (-170, 110), SMOLA), ((-170, 110), (-215, 10), RDZA2), ((-215, 10), (-190, -70), SMOLA)): b.pasmo(W(a0, h0), W(a1, h1), c, False)
    obr = np.array([(-190, -70), (190, -70), (215, 10), (170, 110), (0, 150), (-170, 110), (-215, 10), (-190, -70)], float); dl = np.concatenate([[0], np.linalg.norm(np.diff(obr, axis=0), axis=1).cumsum()]); m = np.linspace(0, dl[-1], 65); ob = np.stack([np.interp(m, dl, obr[:, i]) for i in (0, 1)], 1); f = np.arctan2(ob[:, 1] + 6, ob[:, 0])
    for j in (0, -1):                                                                        # ściany szczytowe z wlotem tunelu
        A = P[j] + np.outer(ob[:, 0], poz[j]) + np.outer(ob[:, 1], z); B = P[j] + np.outer(66 * np.cos(f), R[j]) + np.outer(66 * np.sin(f), U_[j]) - U_[j] * 8; b.pasmo(A, B, BETON, False); b.rura(B, 3.2, (POMAR, CYJAN)[j], 5)
    for q in (-1, 1): b.pasmo(W(q * 62, -46), W(q * 200, -46), BETON, False); b.pasmo(W(q * 62, -46), W(q * 62, -52), barwa(ROZ if q > 0 else POMAR, 1.0), False); b.pasmo(W(q * 200, 60), W(q * 150, 60), RDZA2, False); b.pasmo(W(q * 150, 60), W(q * 150, 55), barwa(CYJAN if q > 0 else ROZ, .9), False)
    for i in range(2, len(s) - 2, 5): b.rura([W(-150, 57)[i], W(0, 64)[i], W(150, 57)[i]], 1.6, RDZA, 6); b.rura(np.stack([W(a, 60 - 16 * (1 - (a / 150) ** 2) - 3)[i] for a in np.linspace(-150, 150, 13)]), .55, (CIEPLE, barwa(FIOLET, .9), barwa(ROZ, .9))[i % 3], 4)
    L = np.random.default_rng(3); WZ = [zapadlisko.skupisko(i) for i in range(4)]; X, G, H, Q, V = [], [], [], [], []
    for j in range(2, len(s) - 3, 5):
        for q in (-1, 1):
            for a, h, sk in ((118, -46, 1.0), (172, 60, .55)): p = W(q * (a + L.uniform(-6, 10)), h)[j]; X.append(p[0]); G.append(p[1]); H.append(p[2]); k = math.atan2(T[j, 1], T[j, 0]) + (math.pi if q < 0 else 0); Q.append(k); V.append(sk * L.uniform(.85, 1.15))
    X, G, H, Q, V = (np.array(e) for e in (X, G, H, Q, V))
    for i in range(4): m = np.arange(len(X)) % 4 == i; instancje(f'PB zaułek {i}', WZ[i], X[m], G[m], H[m], Q[m], V[m])
    for i in range(6, len(s) - 4, 9): p = P[i]; zapadlisko._lampa(p[0], p[1], p[2] + 100, 1.6, (120, 60), ((1.0, .34, .42), (1.0, .55, .22), (.45, .55, 1.0))[i % 3])
    return b


def postaw_ruch(t, log, t_parku=None, fotel_w=False):
    """Składy, świecące za nimi belki i ruchome części atrakcji w chwili t; poprzednie znikają."""
    import bpy
    import bryly_kolejki as BK, bryly_parku as BP
    for o in [o for o in bpy.data.objects if o.name.startswith(RUCHOME)]: me = o.data; bpy.data.objects.remove(o); (bpy.data.meshes.remove(me) if me.users == 0 else None)
    s, S = BK.skladow_w_ruchu(t, 1, 0); _obiekt(s, RUCHOME + 'składy'); _obiekt(BK.wnetrza_bliskie(float(S[0]), 0, 2, MIEJSCE_KAMERY if fotel_w else None), RUCHOME + 'wnętrza', .003); _obiekt(BK.belka_golfsztromu(S), RUCHOME + 'belka'); _obiekt(BK.tor_w_tunelu(S), RUCHOME + 'belka w tunelu'); tp = 12.0 if t_parku is None else t_parku; b, poz = BP.sklady_parku(tp, True)
    for n, q in (('składy parku', b), ('Fiszbin', BP.tor_fiszbinu(poz['fiszbin'])), ('Płaszczka', BP.tor_plaszczki(poz['plaszczka'])), ('Liliowiec', BP.liliowiec(tp + 40)), ('Ukwiał', BP.ukwial(tp)), ('Kołyska', BP.kolyska(tp)), ('Perły', BP.perly(tp))): _obiekt(q, RUCHOME + n)
    L = F.tor().L; pl, st = F.s_zn('plusk'), F.s_zn('peron0') + L; import zapadlisko, przyroda as P                                     # skład na wodzie ciągnie za sobą dwa pióropusze
    for q in S:
        if pl - 60 < q < pl + 1150:
            mg = []
            for i in range(9):
                p, T, R, _ = F.ramka(q - 60 - i * 34)
                for z in (-1, 1): e = p + R * z * (24 + 7 * i); mg.append((P.na_scene(e[0], e[1], 18 + 34 * math.sin(min(1, (i + 1) / 6) * math.pi * .7)), 20 + 5.5 * i))
            zapadlisko.mgla(mg, .55); o = max((o for o in bpy.data.objects if o.name.startswith('PN mgła')), key=lambda o: o.name); o.name = RUCHOME + 'pióropusz'
    log(f'ruch w chwili {t:.0f} s')


MIEJSCE_KAMERY = (6, 7)                              # rząd od tyłu wagonu i miejsce od lewej: trzeci rząd od przodu, przy przejściu
def czas_dla(s, nr=0):
    """Chwila, w której środek składu nr 0 jest w metrze s."""
    T = F.tor(); t = float(np.interp(s % T.L, T.s, T.t)); return t + (F.POSTOJ if s % T.L > F.s_zn('peron1') else 0)


def kierunek(v): return np.array([v[0], -v[1], v[2]], float)                 # plan (x, g, h) → scena, lokalnie bez krzywizny
def fotel(s, wagon=0, rzad=None, bok=0.0, pochyl=-8.0, obrot=0.0, fov=72.0):
    """Oczy pasażera: skład ze środkiem w s, wagon liczony od dzioba, `rzad` — metry od środka wagonu, `bok` — metry w prawo, pochylenie i obrót głowy w stopniach (dodatnie: w górę, w prawo)."""
    import przyroda as P, pasazerowie as PS
    rzad = float(PS.rzedy(F.SKLAD['wagon'])[MIEJSCE_KAMERY[0]]) - .10; bok = float(PS.MIEJSCA[MIEJSCE_KAMERY[1]]) + .12
    K = F.SKLAD; q = s + ((K['wagonow'] - 1) / 2 - wagon) * (K['wagon'] + K['przerwa']); p, T, R, Up = F.ramka(q); a, e = rad(obrot), rad(pochyl); d = (T * math.cos(a) + R * math.sin(a)) * math.cos(e) + Up * math.sin(e); g = Up * math.cos(e) - (T * math.cos(a) + R * math.sin(a)) * math.sin(e); o = p + T * rzad + R * bok + Up * .07; k = P.na_scene(*o); return dict(miejsce='centrum', oko=k, cel=k + kierunek(d) * 1000, przod=kierunek(d), gora=kierunek(g), fov=fov, okret=None, blisko=.3)


def z(oko, cel, fov):
    import przyroda; return dict(przyroda.kadr(oko, cel, fov), okret=None)
def gra(x):
    import koncepcja; return koncepcja._gra(x)


def sklad_z_boku(s):
    """Oko tuż obok jadącego składu, przed dziobem."""
    p, T, R, Up = F.ramka(s + 250); return z(tuple(p - R * 62 + Up * 17), tuple(F.ramka(s + 40)[0] + Up * -2), 58)


def KADRY():
    """nazwa → (kamera, chwila ruchu kolejki, chwila parku)."""
    s = F.s_zn; c = czas_dla; L = F.tor().L
    return {
        'kanal_01_po_rampie': (lambda: gra(1500.), c(s('szczyt') + 720), 12), 'kanal_02_kolo': (lambda: gra(6600.), c(s('kolo') + 260), 12), 'kanal_03_park': (lambda: gra(14300.), c(s('petla') + 150), 12), 'kanal_04_wachlarz': (lambda: gra(20500.), c(s('wachlarz') - 700), 12), 'kanal_05_zloty_brzeg': (lambda: gra(27000.), c(s('nawrot') - 500), 12),
        'bliska_01_rafa': (lambda: z((17250, 60, 470), (18800, 1560, 150), 52), c(s('brama') - 330), 12), 'bliska_02_krater': (lambda: z((15540, 540, 430), (16010, 1700, 430), 70), c(s('krater') + 175), 12), 'bliska_03_nieważkość': (lambda: z((9350, -650, 1180), (11350, 1500, 330), 52), c(s('kolo') + 900), 12), 'bliska_04_szpilka': (lambda: z((-250, -760, 700), (3050, 1150, 850), 54), c(s('szczyt') + 900), 12), 'bliska_05_wachlarz': (lambda: z((23650, 1650, 760), (25050, 900, 900), 60), c(s('wachlarz') + 40), 12), 'bliska_06_sklad': (lambda: sklad_z_boku(s('brama') + 500), c(s('brama') + 500), 12),
        'fotel_1_spadek': (lambda: fotel(s('szczyt') + 430, pochyl=5), c(s('szczyt') + 430), 12), 'fotel_2_kolo': (lambda: fotel(s('kolo') + 380, pochyl=-2), c(s('kolo') + 380), 12), 'fotel_3_zaulek': (lambda: fotel(s('dno') - 240, pochyl=1), c(s('dno') - 240), 12), 'fotel_4_petla': (lambda: fotel(s('petla') + 90, pochyl=9), c(s('petla') + 90), 12), 'fotel_5_wachlarz': (lambda: fotel(s('wachlarz') - 310, pochyl=-5), c(s('wachlarz') - 310), 12), 'fotel_6_palma': (lambda: fotel(s('slalom0') + 1300, pochyl=-7), c(s('slalom0') + 1300), 12),
    }
