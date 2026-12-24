# MIASTO ROZRYWKI „PALMA NOVA” (tor 21): laguna z palmą na osi wyjazdu z rampy, Wielka Szyba w ścianie kanału, Kaskady na łuku tarasu.
# Szara bryła koncepcji z wodą, piaskiem i barwami stref. Kształt i liczby: uklad.py; budowle: budowle.py; woda, szyba i ląd: morze.py; opis: .tmp/miasto-rozrywki/laguna/PROJEKT.md
#   render.py -- koncepcja=miasto-rozrywki-laguna widok=mrl_wyjazd | mrl_6km | mrl_marina | mrl_z_gory | mrl_promenada | mrl_szyba
import math
import sys
from pathlib import Path
import numpy as np

if str(Path(__file__).parent) not in sys.path: sys.path.insert(0, str(Path(__file__).parent))
MIEJSCA = ('centrum',)


def _gra(x):
    import trasa
    return dict(miejsce='centrum', **trasa.kamera_gry('centrum', x, ciasno=0.0, kadr=trasa.KADR_KANALU))


def kadr_mrl_wyjazd(): return _gra(1500.0)            # 3 s po zjeździe z rampy
def kadr_mrl_6km(): return _gra(7500.0)
def kadr_mrl_marina(): return _gra(12900.0)


def kadr_mrl_z_gory():
    import przyroda
    return przyroda.kadr((3200, -6400, 11800), (10700, 4300, 0), 50)


def kadr_mrl_promenada():
    """Lot 170 m nad Brzegiem Świateł: plaża, kasyna, palma i Pełnia w głębi."""
    import przyroda
    return przyroda.kadr((1650, 1480, 170), (5600, 3900, 95), 58)


def kadr_mrl_szyba():
    """Gracz odwraca kamerę (Alt) i schodzi w kanał: Wielka Szyba i Kurtyna z grotą „Odpływ”."""
    import trasa
    return dict(miejsce='centrum', **trasa.z_punktu(trasa.punkt(-700, 900, -900), trasa.punkt(4200, -1700, -1350), 56, okret=trasa.rama('centrum', 1700.0, -150, -1250.0, 0.0)))


def zbuduj(miejsce, baza):
    if miejsce != 'centrum': return
    import bpy, przyroda as P, uklad as U, budowle as Q, morze as W
    kol = baza._kolekcja('Palma Nova'); baza.wytnij_rampe(); S = U.SZYBA; baza.wytnij(S['x0'], S['x1'], -2760, -1190, -2690, -200, 'Wielka Szyba'); t = W.Teren(); P.usun_zabudowe(t.maska); kam = P._kamera(); oko = P._Oko(kam) if kam else None
    W.lad_i_woda(t, kol); W.szyba(kol); W.tresc_szyby(kol); W.przelewy(kol); W.kaskady(kol)
    # ── Budowle ──
    grupy = {}
    for r, x, g, k, s in U.budowle(): grupy.setdefault(r, []).append((x, g, k, s))
    def stawiaj(nazwa, wzor, L, nad=0.0, dane=None):
        L = np.array(L, float); h = np.maximum(t.h(L[:, 0], L[:, 1]), U.WODA + .5) + nad; o = baza._ukryty('Palma · ' + nazwa, wzor); baza.instancje(nazwa, o, P.na_scene(L[:, 0], L[:, 1], h), P._obroty(-L[:, 2]), np.repeat(L[:, 3:4], 3, 1), dane, kol)
    for r, L in grupy.items(): stawiaj(r, Q.RODZAJE[r]().siatka(r), L)
    wi = U.wille(); stawiaj('Wille', Q.willa().siatka('willa'), np.column_stack([wi, np.ones(len(wi))]))
    b = Q.bungalow().siatka('bungalow'); L = [(x + 62 * (i - 4) * math.sin(-k), g + 62 * (i - 4) * math.cos(k), k, 1) for x, g, k in U.bungalowy() for i in range(9)]; stawiaj('Domki na palach', b, L, -.5)
    # Pole parasoli wzdłuż plaż, pirsy, łodzie, żaglówki.
    par = []
    for linia, od, krok in ((U.ZLOTY_BRZEG, 46, 150), (U.BRZEG_SWIATEL, 20, 170)): q, _, n = U.wzdluz(linia, krok); par += [(*(p + nn * od), math.atan2(-nn[1], -nn[0]), 1) for p, nn in zip(q, n)]
    par = np.array(par); E = t.cz('E', par[:, 0], par[:, 1]); stawiaj('Parasole', Q.parasole().siatka('parasole'), par[(E > 14) & (E < 90)], .2); q = U.PORT; stawiaj('Pirsy', Q.ponton().siatka('ponton'), [(q['x'] - 640 + 320 * i, q['g'] + 130 - 50 * abs(i - 2), math.pi, 1) for i in range(5)], -.5)
    los = np.random.default_rng(12); dl = lambda n, x0, x1, g0, g1: np.column_stack([los.uniform(x0, x1, n), los.uniform(g0, g1, n), los.uniform(0, 6.28, n), los.uniform(.8, 1.7, n)]); A = np.vstack([dl(620, 500, 15000, 200, 8200), dl(260, 15000, 32000, 150, 3300)]); E = t.cz('E', A[:, 0], A[:, 1]); A = A[E < -45]; m = np.arange(len(A)) % 5 < 2; stawiaj('Żaglówki', Q.zaglowka().siatka('zaglowka'), A[m], -.3); stawiaj('Łodzie', Q.lodz().siatka('lodz'), A[~m], -.3)
    ruch(baza, U, P, t, kol); aleja(baza, U, P, t, kol, Q); zielen_i_miasto(baza, U, P, t, kol, Q, oko, stawiaj)
    if oko is not None: swiatla_nocne(baza, U, P, Q, t, kol)


def ruch(baza, U, P, t, kol):
    """Jachty 437 m przy pirsach i na wodzie, liniowce przy dworcu, jeden jacht schodzi przez śluzę, promy nad laguną."""
    import statki, bpy
    j, l = statki.wczytaj('jacht', daleko=True), statki.wczytaj('liniowiec'); q = U.PORT; J, L = [], []
    for i in range(5):
        for n, dg in enumerate((-370, 80, 430)):
            if (i, n) not in ((0, 2), (3, 0), (4, 2)): J.append((q['x'] - 640 + 320 * i + 128, q['g'] + 130 - 50 * abs(i - 2) + dg, math.pi / 2, U.WODA + 26))
    J += [(10900, 640, 2.2, U.WODA + 26), (8100, 900, .35, U.WODA + 26), (13400, 3000, 1.2, U.WODA + 26), (4700, 700, .5, U.WODA + 26), (18600, 1700, .1, U.WODA + 26), (11700, -120, 1.57, U.WODA + 60), (11640, -900, 1.75, 330), (24500, 1500, 3.0, U.WODA + 26)]
    for s in (-1, 1): L += [(*np.array(U.os_kanalu(560 + d)) + np.array((-U.SINK, U.COSK)) * s * 455, U.KAT, U.WODA + 62) for d in (-120, 240)]
    L += [(6300, 1500, .47, 560), (2900, 700, .47, 400), (16800, 900, .2, 760), (13200, 6900, 2.6, 900)]
    for nazwa, w, X in (('Jachty', j, J), ('Liniowce', l, L)):
        X = np.array(X, float)
        o = bpy.data.objects.new('Palma · ' + nazwa, w.data); baza._kolekcja('Wzory').objects.link(o); baza.instancje(nazwa, o, P.na_scene(X[:, 0], X[:, 1], X[:, 3]), P._obroty(-X[:, 2]), None, None, kol)


def aleja(baza, U, P, t, kol, Q):
    """Aleja Koralowa: most od dworca do pnia palmy na łukach co 210 m i kolejka z pnia do „Pełni”; białe kreski na wodzie prowadzą wzrok po osi."""
    import bpy
    b = Q.B(); X = lambda s, v=0.0: U.xg(np.asarray(s, float) + U.U_KANAL, v)
    def pas(s0, s1, h, sz, kolr, gr=5):
        s = np.arange(s0, s1 + 1, 105.0); a, c = X(s, -sz / 2), X(s, sz / 2); h = np.broadcast_to(h, len(s)).astype(float); R = np.stack([P.na_scene(*a, h - gr), P.na_scene(*c, h - gr), P.na_scene(*c, h), P.na_scene(*a, h)], 1); b.loft(R, [kolr] * (len(s) - 1), kolr, kolr)
    k = -U.U_KANAL + U.PNIA_OD; pas(1080, k + 200, 42, 46, Q.KOSC, 7); pas(1080, k + 200, 44.5, 7, Q.ZIEL, 2)
    for v in (-23, 23): s = np.arange(1080, k + 200, 105.0); b.belka(P.na_scene(*X(s, v), 45.0), 2.2, Q.LISTWA, 4)
    for s0 in np.arange(1080, k + 100, 210.0):
        f = np.linspace(0, np.pi, 11)
        for v in (-27, 27): b.belka(P.na_scene(*X(s0 + 105 - 105 * np.cos(f), v), 12 + 74 * np.sin(f)), 3.6, Q.BIEL, 5)
    a, g0 = U.WYSPA_FORTUNY[0], U.WYSPA_FORTUNY[1] - U.WYSPA_FORTUNY[3] + 30; q = np.arange(-470, g0 + 60, 75.0); R = np.stack([P.na_scene(a + s * 15, q, h) for s, h in ((1, 32), (-1, 32), (-1, 38), (1, 38))], 1); b.loft(R, Q.KOSC, Q.KOSC, Q.KOSC)          # Most Fortuny: z Grobli na wyspę kasyn
    for s in (-1, 1): b.belka(P.na_scene(a + s * 15, q, 39.5), 2.0, Q.ROZ if s > 0 else Q.LISTWA, 4)
    for q0 in q[:-2:2]: f = np.linspace(0, np.pi, 9); b.belka(P.na_scene(np.full(9, a), q0 + 75 - 75 * np.cos(f), 10 + 52 * np.sin(f)), 3.2, Q.BIEL, 5)
    k2 = -U.U_KANAL + U.PNIA_DO - 200; pas(k2, -U.U_KANAL + U.R_POLK - 330, 64, 11, Q.BIEL, 6); s = np.arange(k2, -U.U_KANAL + U.R_POLK - 330, 105.0); b.belka(P.na_scene(*X(s), 66.0), 1.8, Q.AQUA, 4)
    for q in s[::2]: p = X(q); b.belka(P.na_scene(np.full(2, p[0]), np.full(2, p[1]), np.array([4.0, 60])), 4, Q.BIEL, 6)
    # Molo z desek na Złotym Brzegu i Rozgwiazda dostają swoje pomosty.
    x, g, L = U.MOLO; b.belka(P.na_scene(np.full(9, x), np.linspace(g + 60, g - L, 9), 20.0), 17, Q.DREWNO, 4, .3); kol.objects.link(bpy.data.objects.new('Aleja Koralowa', b.siatka('Aleja Koralowa')))


def zielen_i_miasto(baza, U, P, t, kol, Q, oko, stawiaj):
    """Zabudowa placów z modeli gry, wieże za kurortem, palmy przy promenadach, gęsty las w parkach."""
    los = np.random.default_rng(21); X, G = np.meshgrid(np.arange(-5000, 44000, 92.0), np.arange(140, 8700, 78.0)); X, G = X.ravel() + los.uniform(-14, 14, X.size), G.ravel() + los.uniform(-12, 12, G.size); lad = t.cz('lad', X, G); m = (t.cz('W', X, G) > .5) & (t.cz('M', X, G) > .85) & (lad > 400) & (los.random(X.size) < .55) & (t.cz('wn', X, G) > 40); bud = np.array([(b[1], b[2], b[4]) for b in U.budowle()])
    m &= np.min(np.hypot(X[:, None] - bud[None, :, 0], G[:, None] - bud[None, :, 1]), 1) > 250; X, G, lad = X[m], G[m], lad[m]; w = los.random(len(X)); wys = np.clip((lad - 430) / 800, 0, 1); rodz = np.where(w < .03 + .16 * wys, 'W', np.where(w < .60, 'P', 'S')); zapis = {}
    for r, x, g in zip(rodz, X, G):
        n = f'Wieza-{los.integers(0, 12)}' if r == 'W' else f'Pierzeja-{los.integers(0, 6)}' if r == 'P' else f'Pawilon-{los.integers(0, 3)}'; a = np.round(los.uniform(0, 4)) * np.pi / 2 + .47; e = np.zeros(16, np.float32); e[:3] = P.na_scene(x, g, float(t.h(x, g)) - 1); e[3] = {'W': los.uniform(.7, 1.15), 'P': 1.0, 'S': 1.0}[r]; e[4:7] = (math.cos(a), math.sin(a), 0); e[7] = 1; e[8:11] = (0, 0, 1); e[11] = 1; zapis.setdefault(n, []).append(e)
    P._swieze().dodatki.append(lambda: {n: np.array(r, np.float32) for n, r in zapis.items()}); P.log('zabudowa placów:', len(X)); P.zagesc(lambda s, tt: (np.asarray(s) > -5200) & (np.asarray(s) < 26000) & (np.asarray(tt) > 300) & (np.asarray(tt) < 8300) & (P.fbm(np.asarray(s, float) / 2300, np.asarray(tt, float) / 2300, 3, 61) > .30), .16, (1.1, 1.8), .95, .0, 8)          # kilka skupisk wież zamiast lasu igieł
    if oko is None: return
    zb = P._Las(); wzory = [baza._ukryty(f'Palma · drzewo {i}', Q.palma_drzewo(i).siatka(f'palma {i}', P.material_roslin())) for i in range(4)]; miejsca = []
    def szpaler(q, nor, przes): miejsca.append(np.vstack([q + nor * p for p in przes]))
    for linia, prz in ((U.BRZEG_SWIATEL, (46, 62, 78, 96, 120)), (U.ZLOTY_BRZEG, (118, 134, 150, 172, 196))): q, _, n = U.wzdluz(linia, 11.0); szpaler(q, n, prz)
    s = np.arange(U.PNIA_OD, U.PNIA_DO, 12.0)
    for v in (-14, 14, -42, 42, -150, 150): miejsca.append(np.stack(U.xg(s, np.full(len(s), v)), 1))
    for lisc in U.liscie(): q, t_, n = U.wzdluz(lisc, 18.0, 150); q = np.vstack([q + n * v for v in (9, -9, 54, -54, 4, -4)] + [q + t_ * 9 + n * v for v in (12, -12, 58, -58)]); miejsca.append(np.stack(U.xg(q[:, 0], q[:, 1]), 1))
    a = np.radians(np.arange(-150, 150, .24))
    for r in (-104, -86, 40, 62, 88, 106): miejsca.append(np.stack(U.xg((U.R_POLK + r) * np.cos(a), (U.R_POLK + r) * np.sin(a)), 1))
    s = np.arange(1090, 6900, 15.0); most = np.stack(U.os_kanalu(s), 1); x = np.arange(U.SZYBA['x0'] + 10, U.SZYBA['x1'], 14.0); x = x[[not any(a < q < b for a, b, _ in U.PROGI) for q in x]]
    M = np.vstack(miejsca); M = M + los.normal(0, 1.6, M.shape); E = t.cz('E', M[:, 0], M[:, 1]); M = M[E > 9]; h = t.h(M[:, 0], M[:, 1]); M = np.vstack([np.column_stack([M, h]), np.column_stack([most, np.full(len(most), 44.0)]), *[np.column_stack([x, np.full(len(x), -g), np.full(len(x), 28.0)]) for g in (504, 446, 470)]])
    pts = P.na_scene(M[:, 0], M[:, 1], M[:, 2]); od = oko.odl(pts); w = oko.widac(pts, 20) & (od < 17000) & (los.random(len(pts)) < np.clip(5200 / np.maximum(od, 1), .8, 1)); pts, od = pts[w], od[w]; sk = los.uniform(.95, 1.5, len(pts)) * np.clip(od / 4600, 1, 2.0); nr = los.integers(0, 4, len(pts))
    for i in range(4): q = nr == i; baza.instancje(f'Palmy {i}', wzory[i], pts[q], P._obroty(los.uniform(0, 6.28, q.sum())), np.repeat(sk[q][:, None], 3, 1), np.stack([los.random(q.sum()), np.zeros(q.sum()), np.zeros(q.sum())], 1), kol)
    # Las w parkach: kępy.
    X, G = np.meshgrid(np.arange(-5200, 46000, 34.0), np.arange(60, 8780, 30.0)); X, G = X.ravel() + los.uniform(-13, 13, X.size), G.ravel() + los.uniform(-12, 12, G.size); E = t.cz('E', X, G); m = (t.cz('W', X, G) > .5) & (E > t.cz('S', X, G) + 46) & (t.cz('M', X, G) < .16) & (los.random(X.size) < np.clip((t.cz('Z', X, G) - .16) * 2.6, 0, 1)) & (t.cz('P', X, G) < 0); m &= np.min(np.hypot(X[:, None] - bud[None, :, 0], G[:, None] - bud[None, :, 1]) if False else np.full((1, 1), 1e9)) > 0
    X, G = X[m], G[m]; blisko = np.zeros(len(X), bool)
    for bx, bg, s in bud: blisko |= np.hypot(X - bx, G - bg) < 215 * max(.6, s)
    X, G = X[~blisko], G[~blisko]; pts = P.na_scene(X, G, t.h(X, G)); od = oko.odl(pts); w = oko.widac(pts, 60) & (od < 26000); pts, od = pts[w], od[w]; n = len(pts); a, s, wer = los.uniform(0, 6.28, n), los.uniform(.8, 1.25, n), los.integers(0, 3, n); dane = np.stack([los.random(n), np.zeros(n), np.zeros(n)], 1)
    for poz, d0, d1, pr in ((1, 0, 3600, (14.0, 6.6)), (2, 3600, 1e9, (27.0, 7.6))):
        for v in range(3):
            i = (od >= d0) & (od < d1) & (wer == v)
            if i.any(): zb.dodaj(('kepa', 'lisciasty', 0, v, *pr, poz), pts[i], a[i], s[i] * (1.25 if poz == 1 else 1), dane[i])
    P.log('palm:', len(M), 'kęp:', n); P._swieze().po.append(lambda w: zb.wstaw(kol))


def swiatla_nocne(baza, U, P, Q, t, kol): pass


if __name__ == '__main__': print(__doc__)
