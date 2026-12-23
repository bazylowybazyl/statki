# Sekcja 1: głowica. Klin z paszczą kruszarki, sześć ramion, taśma z gruzem w środkowym kanale.
from kit import *
from wspolne import *
import dal

KY, KZ = 117.3, -.55            # pochylenie burty górnego kadłuba: y = KY + KZ·z
DL = 125.


def burta(x, z): return (x, KY+KZ*z, z)


def czw(*p):
    """Czworokąt zwrócony na zewnątrz (+y albo w górę)."""
    n = newell(p)
    return list(p) if n[1]+n[2]*.6 > 0 else list(p)[::-1]


def buduj(lod):
    m = Siatka('glowica', lod)
    if lod == 2:
        return dal.glowica(m, _ramiona)
    f = .7
    # ---- wózki
    for s in (1, -1):
        for x, p in ((62, True), (-70, False)):
            with m.uklad((x, s*104, 0), lustro=s < 0):
                wozek(m, p, 96)
    # ---- kadłub dolny i dno kanału taśmy
    with m.grupa('kadlub'):
        m.pudlo(-122, 54, -88, 88, 9, 32, CIEMNY, f)
        m.wyciag('y', [(-122, 32), (44, 32), (44, 44), (-16, 62), (-122, 62)], -17.5, 17.5, CIEMNY, pomin=(0, 'a', 'b'))
        for s in (1, -1):
            with m.uklad(lustro=s < 0):
                _burta(m, f, s)
        # tylna gródź
        m.pudlo(-125, -118, -60, 60, 8, 74, GRAFIT, f, dol=True)
    _paszcza(m, f)
    _tasma(m)
    _mostek(m, f)
    with m.grupa('przegub'):
        mieszek(m, -125, -157, 40, 15, 72, faldy=11)
    _ramiona(m)
    (_osprzet1 if lod else _osprzet)(m)
    return m


def _ramiona(m):
    with m.grupa('ramiona'):
        ust = [('A', 59, 83.5, 62.4, 1.08, 46, 45, 57, -18, -76, 27, 13), ('B', 14, 58, 82.4, 1.3, 56, 56, 62, -8, -66, 32, 6),
               ('C', -21, 37, 86.4, 1.38, 60, 66, 65, 2, -54, 34, -3)]
        for k, (n, x, y, z, sk, L1, L2, a1, a2, a3, D, yaw) in enumerate(ust):
            for s, st, d1, d2 in ((1, 'L', 0, 0), (-1, 'P', (3, -5, 2)[k], (-9, 7, -8)[k])):
                with m.uklad((x, s*y, z), obrz=s*yaw+(2 if s < 0 else 0)):
                    ramie(m, f'ramie_{n}_{st}', sk, L1, L2, a1+d1, a2+d2, a3+d2*.5, 'szpony', D)


def _burta(m, f, strona):
    lod = m.lod
    pas_burtowy(m, -122, (102, 0, -.2), {3: PASY, 4: ZOLTY, 9: ZOLTY, 14: PASY, 15: ZOLTY})
    # przednia masa: wysoki blok barkowy z klinem ku paszczy, tył niższy i cofnięty
    m.wyciag('y', [(-50, 46), (64, 46), (34, 82), (-38, 82), (-50, 68)], 17.5, (KY, 0, KZ), GRAFIT, 1.2, pomin=(0,))
    m.pudlo(-118, -46, 17.5, 68, 46, 74, GRAFIT, 1.)
    # wieża barku pod ramieniem A
    m.sciety(36, 81, 68, 99, 46, 62, 4, 3, GRAFIT, 1., maty={3: ZOLTY}, sx2=2)
    W = lambda x, z: (x+(z-46)*(.125 if x < 60 else -.25), 99-(z-46)*.1875, z)
    m.plyta(czw(W(62, 47.4), W(79.6, 47.4), W(79.6, 60.8), W(68, 60.8)), .9, ZOLTY, .45)
    # podstawa ramienia C
    m.sciety(-38, -4, 20, 54, 82, 86, 1.5, 1.5, GRAFIT, .6)
    # szczęka boczna
    szcz = [(52, 5), (112, 1.5), (126, 7), (121, 19), (103, 41), (82, 56), (52, 56)]
    m.wyciag('y', szcz, 75, (87.5, .02, 0), GRAFIT, 1.2, maty={'a': CIEMNY, 3: ZOLTY})
    # bark: nadstawiona płyta pancerna z żółtym czołem, znak rozpoznawczy sylwetki
    bark = [(-30, 52), (44, 52), (54, 58.5), (36, 79), (-14, 79)]
    m.wyciag('y', bark, (KY-3, 0, KZ), (KY+3.2, 0, KZ), GRAFIT, .9, pomin=('a',))
    # czoło klina: wielkie płyty
    P = lambda x, y: (x, y, 82-(x-34)*1.2)
    m.plyty(czw(P(35, 19), P(35, 70), P(62.5, 79), P(62.5, 19)), [0, .36, .72, 1], [0, .3, .62, 1],
            lambda i, j: [[ZOLTY, PASY, GRAFIT], [GRAFIT, GRAFIT, GRAFIT], [GRAFIT, ZOLTY, GRAFIT]][j][i], 1.1, .7, .45)
    # płyty barku: żółty klin z pasami ukośnymi jak na wzorze
    B = lambda x, zz, d=3.2: (x, KY+d+KZ*zz, zz)
    uk = [(-26, 53.4, -13, 77.6, GRAFIT), (-9.5, 53.4, -8, 77.6, GRAFIT), (12, 53.4, -.8, 77.6, PASY), (22, 53.4, 9.2, 77.6, ZOLTY)]
    for i, (x0, z0, x1, z1, k) in enumerate(uk):
        n0, n1 = (uk[i+1][0], uk[i+1][2]) if i < 3 else (42.5, 34.5)
        q = [B(x0+.4, z0), B(n0-.4, z0), B(n1-.4, z1), B(x1+.4, z1)]
        if i == 3:
            q = [B(x0+.4, z0), B(n0-.4, z0), B(51, 58.8), B(n1-.2, z1), B(x1+.4, z1)]
        if not (lod and k == GRAFIT):
            m.plyta(czw(*q), 1.1, k, .5)
    if lod == 0:
        for x, zz in ((-22, 56), (-13, 74), (39, 56), (30, 74), (6, 56), (-3, 74)):
            m.nit(B(x, zz, 4.2), (0, 1, .55), .8, .6)
        # żebra i kratka chłodzenia za barkiem
        for x in (-44, -36):
            m.belka_zb(burta(x-1, 47.5), burta(x+(3 if x < -40 else 0), 80 if x > -40 else 73), 2.2, 3.4, 1.6, 2., GRAFIT, .35)
        q = [burta(-42.6, 49), burta(-37.4, 49), burta(-36.6, 72), burta(-41, 72)]
        m.zaluzja(czw(*q), 14, gl=.7)
    # tył: ściana maszynowni z wnękami i żebrami
    xs = [-117+69*t for t in m.podzial(7, .25)]
    for i, (a, b) in enumerate(zip(xs, xs[1:])):
        if lod:
            break
        if i % 3 == 1:
            m.zaluzja(czw((a+.8, 68, 50), (b-.8, 68, 50), (b-.8, 68, 70), (a+.8, 68, 70)), 12, gl=.8, rama=GRAFIT)
        else:
            m.plyta(czw((a+.2, 68, 60.4), (b-.2, 68, 60.4), (b-.2, 68, 73), (a+.2, 68, 73)), .6, GRAFIT, .35)
            m.plyta(czw((a+.2, 68, 47), (b-.2, 68, 47), (b-.2, 68, 60), (a+.2, 68, 60)), .8, ZOLTY if i == 3 else GRAFIT, .35)
        m.belka((b, 69, 46.5), (b, 69, 73.4), 1.2, 1.8, GRAFIT, .3)
    # szczęka: pancerz i łożyska walców
    m.plyta(czw((70, 89.2, 9), (106, 89.9, 7), (112, 90, 17), (97, 89.7, 34), (84, 89.4, 34)), 1.2, GRAFIT, .6)
    m.plyta(czw((76, 89.2, 38), (91.5, 89.4, 42), (80, 89.2, 53), (68, 88.9, 53)), .9, ZOLTY, .5)
    m.plyta(czw((108, 89.8, 4.4), (122, 90, 7.6), (118, 90, 16.5), (114.5, 89.9, 15.5)), 1., PASY, .4)
    if lod == 0:
        m.plyta(czw((54, 88.7, 38), (74.6, 89.1, 38), (66.6, 88.9, 53), (54, 88.7, 53)), .9, GRAFIT, .5)
        m.plyta(czw((56, 88.7, 8), (68, 89, 8), (82, 89.2, 35), (56, 88.7, 35)), .7, GRAFIT, .5)
        for x, zz in ((58, 11), (58, 32), (76, 32), (100, 10), (80, 13)):
            m.nit((x, 90.4, zz), (0, 1, 0), .9, .7)
        for t in range(6):
            x = 84+t*6.2
            zz = 56-(x-82)*.715
            m.belka_zb((x, 82, zz-1.5), (x+4.5, 82, zz+4.2), 6, 4.5, 3, 1.2, STAL, .4)


def galeria(m):
    """Otwarta galeria nad pasem burtowym: zbiorniki oleju, akumulatory ciśnienia, rurociągi (y 68…92)."""
    lod = m.lod
    n = 20 if lod == 0 else 8
    for x0, x1, y, zz, r in ((-116, -94, 78, 53.4, 6.4), (-54, -38, 80, 51, 4.6)):
        if x1 > -50 and lod:
            continue
        if lod:
            m.walec((x0, y, zz), (x1, y, zz), r, n, STAL)
            continue
        L = x1-x0
        m.obrot((x0, y, zz), (1, 0, 0), [(0, -2.2), (r*.6, -1.7), (r*.92, -.5), (r, 1), (r, L-1), (r*.92, L+.5), (r*.6, L+1.7), (0, L+2.2)], n, STAL)
        for t in (.16, .5, .84):
            m.obrot((x0+L*t, y, zz), (1, 0, 0), [(r*.99, -.9), (r*1.05, -.6), (r*1.05, .6), (r*.99, .9)], n, ZOLTY, [60, 0, 60])
            m.pudlo(x0+L*t-1, x0+L*t+1, y-r*.8, y+r*.8, 46, zz-r*.5, GRAFIT, .2)
        m.rura(zaokraglij([(x0+L*.3, y, zz+r), (x0+L*.3, y, zz+r+3), (x0+L*.3, 68, zz+r+3)], 1.5), .7, 7, STAL)
    # rurociągi zbiorcze wzdłuż ściany
    for zz, y, r, k in ((49, 71, 1.5, STAL), (53.5, 70.6, 1.1, ZOLTY), (57, 70.4, .8, STAL)):
        if lod:
            if r > 1.2:
                m.pret((-92, y, zz), (-42, y, zz), r, k, 3)
            continue
        m.rura(zaokraglij([(-93, 68, zz), (-90, y, zz), (-42, y, zz), (-38, y+4, zz), (-34, y+4, zz)], 2, 3), r, 10, k)
        for x in (-80, -52):
            kolnierz_rury(m, (x, y, zz), (1, 0, 0), r, GRAFIT, 7)
    for i, x in enumerate((-74, -70, -66)):
        if lod:
            m.walec((-74, 88, 46), (-66, 88, 46.1), .1, 3, STAL, konce=(0, 0))
            break
        m.obrot((x, 89, 46), (0, 0, 1), [(1.5, 0), (1.5, 6.5), (1., 7.6), (.4, 8), (0, 8)], 10, [STAL, STAL, GRAFIT, GRAFIT])
        m.obrot((x, 89, 48.4), (0, 0, 1), [(1.5, 0), (1.62, 0), (1.62, .7), (1.5, .7)], 10, ZOLTY)
    agregat(m, -100, 87.5, 46, 13, 8, 5.4, True)


def _paszcza(m, f):
    lod = m.lod
    with m.grupa('paszcza'):
        # okap nad gardzielą z pasem ostrzegawczym
        m.wyciag('y', [(40, 47), (61, 41), (66, 41.5), (67, 46), (61, 55), (40, 61)], -75, 75, GRAFIT, .8, pomin=(5,), maty={2: PASY, 3: PASY if lod else GRAFIT})
        # ściana gardzieli
        m.wielokat([(54, -75, 4), (54, 75, 4), (54, 75, 47), (54, -75, 47)], CIEMNY)
        # rynna z taśmą i zębami
        m.wyciag('y', [(54, -1), (118, -1.5), (127, 2.2), (120, 3.4), (54, 3)], -74.8, 74.8, GRAFIT, .5, pomin=(0,))
        m.tasma([(121, 0, 4.2), (106, 0, 4.4), (78, 0, 4.4), (56, 0, 17)], 146, wypukl=1.6, krok=5)
        # walce
        r, z = 9.3, 3.7
        for i, (x, zz) in enumerate(((93, 17.2), (72.5, 33.6))):
            # dodatni obrót wciąga gruz między walce: dolny górą ku gardzieli, górny przeciwnie
            walec_zebaty(m, f'walec_{i+1}', (x, (73.6, -73.6)[i], zz), (x, (-73.6, 73.6)[i], zz), r, z, 27, 9, .3*i, .9)
        if lod == 0:
            for i in range(15):
                y = -70+10*i
                m.belka_zb((116, y, 2.4), (128, y, 2.6), 4.8, 4.2, 4, 3.4, ZOLTY if i % 2 else GRAFIT, .4)
                m.belka_zb((127, y, 2.6), (134.5, y, 1.4), 3.6, 3.2, 1.6, .7, STAL)
            # grzebienie zdzierające między walcami
            for i in range(26):
                y = -73.6+147.2*(i+1)/27
                m.belka_zb((55, y, 44), (64.5, y, 40.5), 1.3, 5, 1., 1.6, STAL, 0)
                m.belka_zb((60, y, 5), (80.5, y, 9), 1.3, 4, 1., 1.5, GRAFIT, 0)
            for i in range(8):
                y = -65+130*i/7
                m.lampa((68.2, y, 50.5), (1, 0, -.75), 1.5)
            # przegrody okapu
            for i in range(13):
                y = -72+12*i
                m.wyciag('y', [(42, 60.6), (61.5, 54.8), (62.5, 56.2), (43, 63)], y-.5, y+.5, GRAFIT, .15)
            for i in range(12):
                a, b = -71.2+12*i, -60.8+12*i
                m.plyta([(60.4, a, 55.2), (60.4, b, 55.2), (43, b, 60.1), (43, a, 60.1)], .5, ZOLTY if i in (1, 10) else GRAFIT, .3)
        elif lod == 1:
            for y0, y1 in ((-59, -49), (49, 59)):
                m.plyta([(60.4, y0, 55.2), (60.4, y1, 55.2), (43, y1, 60.1), (43, y0, 60.1)], .6, ZOLTY)
            for y in range(-65, 66, 10):
                m.belka_zb((117, y, 2.6), (133, y, 1.4), 4.6, 4.2, 2, .8, ZOLTY if y % 20 else GRAFIT, konce=False)
        # łożyska i silniki walców na zewnątrz szczęk
        for s in (1, -1):
            for x, zz in ((93, 17.2), (72.5, 33.6)):
                m.tarcza_osi((x, s*90.2, zz), (0, s, 0), 8.2 if lod == 0 else 7.6, 2.6, 18, STAL, GRAFIT, 6)


def _tasma(m):
    lod = m.lod
    with m.grupa('tasma'):
        m.tasma([(46, 0, 46.4), (-16, 0, 64.8), (-124, 0, 64.8)], 24, wypukl=1.7, krok=6)
        if lod:
            if lod == 1:
                for s in (-1, 1):
                    m.belka((44, s*13.4, 46.4), (-16, s*13.4, 65.4), 1.6, 3, ZOLTY, konce=False)
                    m.belka((-16, s*13.4, 65.4), (-118, s*13.4, 65.4), 1.6, 3, ZOLTY, konce=False)
                for x in (24, -86, -104):
                    m.pudlo(x-3, x+3, -21, 21, 84 if x > 0 else 76, 88 if x > 0 else 80, ZOLTY, dol=True)
            return
        for s in (-1, 1):
            m.belka((46, s*13.2, 45.6), (-16, s*13.2, 64.4), 1.2, 3.2, ZOLTY, .25)
            m.belka((-16, s*13.2, 64.4), (-120, s*13.2, 64.4), 1.2, 3.2, ZOLTY, .25)
            for i in range(24):
                x = 40-i*6.8
                z = 46.4+(46-x)*.2968 if x > -16 else 64.8
                if i % 2:
                    m.belka((x, s*13.6, z-.6), (x, s*17.4, z-2.6), .9, 1.4, GRAFIT, konce=False)
                m.pret((x, s*12.4, z-.9), (x, s*14.7, z-.9), .8, STAL, 6)
        # bramy nad kanałem
        for x, z, k in ((24, 82.4, ZOLTY), (-86, 74.4, ZOLTY), (-104, 74.4, GRAFIT)):
            for s in (-1, 1):
                m.sciety(x-3, x+3, s*20.5-3, s*20.5+3, z, z+3.4, .6, .6, GRAFIT, .3)
                m.belka((x, s*20.5, z+3), (x, s*17, z+7.4), 2.6, 3, k, .3)
            m.pudlo(x-2.2, x+2.2, -18, 18, z+6.2, z+9.4, k, .45, dol=True)
            m.plyta([(x+2.2, -7, z+6.8), (x+2.2, 7, z+6.8), (x+2.2, 7, z+8.8), (x+2.2, -7, z+8.8)], .25, PASY, .15)
            for y in (-10, 10):
                m.lampa((x+2.8, y, z+5.6), (.6, 0, -1), 1.1)
            m.rura([(x-1.4, -18, z+9.9), (x-1.4, 18, z+9.9)], .35, 5, CIEMNY)


def _mostek(m, f):
    """Blok sterowania z pasem bursztynowych czujników: „głowa” maszyny nad kanałem taśmy."""
    lod = m.lod
    with m.grupa('mostek'):
        x0 = -79.
        m.wyciag('y', [(x0, 80), (-44, 80), (-41, 87), (-47, 96), (-60, 103), (x0+4, 103), (x0, 97)], (-66, 0, .4), (66, 0, -.4), GRAFIT, .9, pomin=(0,) if lod else (),
                 maty={3: ZOLTY} if lod else None)
        # pas czujników
        zz = lambda x: 87+(-41-x)*1.5
        def czolo(y0, y1, x1, x2):
            q = [(x1, y0, zz(x1)), (x1, y1, zz(x1)), (x2, y1, zz(x2)), (x2, y0, zz(x2))]
            return q if newell(q)[0] > 0 else q[::-1]
        if lod == 1:
            m.plyta(czolo(-27, 27, -41.8, -43.6), .5, CZUJNIK)
        else:
            m.plyta(czolo(-29.5, 29.5, -41.3, -44.6), .6, CIEMNY, .3)
            for i in range(11):
                y = -27+54*i/10
                m.plyta([dod(p, (.55, 0, .36)) for p in czolo(y-2, y+2, -42., -43.6)], .3, CZUJNIK, .2)
            m.wyciag('y', [(-43.8, 91), (-38.2, 89.5), (-37.8, 91), (-46, 96.5)], -28.5, 28.5, ZOLTY, .4)
        d = .55 if lod == 0 else .7
        N = lambda x, y: (x, y, 96+(-47-x)*.538)
        for i, (a, b) in enumerate(((-26, -13), (-12, 12), (13, 26))):
            m.plyta([N(-48, a), N(-48, b), N(-59, b), N(-59, a)], d, (ZOLTY, GRAFIT, ZOLTY)[i], .35)
        # maszt radaru
        if lod == 1:
            m.pret((-68, 0, 103), (-68, 0, 132), 1.2, ZOLTY, 3)
            m.obrot((-68, 0, 114), (0, 0, 1), [(5, 0), (5, 2.4), (0, 2.4)], 6, GRAFIT)
            return
        for s in (-1, 1):
            q = lambda x, z: (x, s*(66-.4*z), z)
            for a, b, za, zb, k in ((-77, -66, 82, 94, GRAFIT), (-65, -52, 82, 97, ZOLTY), (-51, -46, 82, 90, GRAFIT)):
                w = [q(a, za), q(b, za), q(b, zb), q(a, zb)]
                m.plyta(w if newell(w)[1]*s > 0 else w[::-1], .5, k, .35)
        # tył bloku: wrota serwisowe między żaluzjami, żółty pas pod okapem; dach w płytach
        T = lambda y, z: (-79., y, z)
        for y0, y1 in ((-31, -11), (11, 31)):
            m.zaluzja([T(y1, 83), T(y0, 83), T(y0, 92), T(y1, 92)], 8, gl=.7, rama=GRAFIT)
        m.plyta([T(10, 82), T(-10, 82), T(-10, 95.4), T(10, 95.4)], .8, GRAFIT, .45)
        for y in (-5, 5):
            m.plyta([(-79.8, y+4, 83.4), (-79.8, y-4, 83.4), (-79.8, y-4, 94), (-79.8, y+4, 94)], .35, GRAFIT, .3)
        for y0, y1, k in ((-26, -10.6, GRAFIT), (-10, 10, PASY), (10.6, 26, GRAFIT)):
            q = [(-78.6, y1, 97.7), (-78.6, y0, 97.7), (-75.6, y0, 102.4), (-75.6, y1, 102.4)]
            m.plyta(q if newell(q)[0] < 0 else q[::-1], .5, k, .3)
        for y in (-34, 34):
            m.lampa((-80, y*.88, 94.6), (-1, 0, -.7), 1.2)
        for x0, x1, y0, y1 in ((-74.4, -61, -23.6, -18.6), (-61.8, -60.6, -17, 17), (-74.4, -62.6, 18.8, 23.6), (-74.4, -73.4, -17, 17)):
            m.plyta([(x0, y0, 103), (x1, y0, 103), (x1, y1, 103), (x0, y1, 103)], .4, GRAFIT, .2)
        m.sciety(-73, -63, -5, 5, 103, 106, 1, 1, GRAFIT, .4)
        m.kratownica((-68, 0, 106), (-68, 0, 124), 3.4, 3.4, 6, ZOLTY, .28)
        m.pret((-68, 0, 124), (-68, 0, 137), .3, STAL, 5)
        m.pudlo(-70.5, -65.5, -2.5, 2.5, 124, 125, GRAFIT, .2, dol=True)
        m.obrot((-68, 0, 125), (0, 0, 1), [(1, 0), (1, 1.4), (4.4, 1.8), (4.4, 3.6), (3.6, 4.2), (0, 4.2)], 18, [GRAFIT, GRAFIT, GRAFIT, STAL, GRAFIT], [0, 0, 0, 90, 0])
        for i, (x, y, r) in enumerate(((-66, 15, 3.6), (-69, -14, 4.6))):
            m.pret((x, y, 103), (x, y, 107), .7, GRAFIT, 6)
            m.obrot((x, y, 107.6), (.8, .25*(-1)**i, .5), [(0, 0), (r*.5, .3), (r*.9, 1.3), (r, 2.), (r*.94, 2), (r*.5, .7), (0, .5)], 18, [GRAFIT, GRAFIT, GRAFIT, STAL, CIEMNY, CIEMNY])
        for y in (-24, 24):
            m.pret((-74, y, 100), (-74, y, 116), .22, STAL, 4)
            m.pudlo(-74.4, -73.6, y-.4, y+.4, 116, 116.8, CZUJNIK, dol=True)
        m.porecz([(-61, 25, 101.7), (-75, 25, 101.7), (-75, -25, 101.7), (-61, -25, 101.7)], 1.7, 4)
        for y in (-20, -7, 7, 20):
            m.lampa((-46, y, 98.4), (1, 0, -.4), 1.3)


def _osprzet(m):
    """Detal pokładów (tylko LOD0)."""
    for s in (1, -1):
        with m.uklad(lustro=s < 0), m.grupa('osprzet'):
            # pokład tylny: wentylatory, agregaty, zbiorniki oleju
            for i, x in enumerate((-105, -83)):
                wentylator(m, f'wentylator_{"LP"[s < 0]}{i+1}', (x, 55, 74), (0, 0, 1), 10, 3.6)
            for x, dx, k in ((-111, 10, 0), (-98, 12, 1), (-84, 11, 0)):
                agregat(m, x, 32, 74, dx, 13, 7+2*k, k)
            m.rura(zaokraglij([(-116, 41.6, 76), (-60, 41.6, 76), (-54, 41.6, 84), (-38, 41.6, 84)], 2.5), 1.1, 12, STAL)
            m.rura(zaokraglij([(-116, 45.4, 75.4), (-70, 45.4, 75.4), (-62, 45.4, 75.4), (-49, 45.4, 78), (-40, 50, 83), (-34, 56, 83)], 2.5), .7, 7, CIEMNY)
            for x in (-110, -100, -90, -80):
                m.pudlo(x-.6, x+.6, 40, 46.6, 74, 75.2, GRAFIT)
            for x0, x1, y0, y1, z0, z1 in ((-117.4, -114.6, 39.6, 47, 74, 78.6), (-39, -35, 39.6, 44, 82, 87), (-35.6, -32.4, 54, 65.8, 82, 84.4), (-41.6, -38.4, 49, 55.4, 82, 84.4), (2.6, 5.4, 56.6, 62.4, 82, 85)):
                m.pudlo(x0, x1, y0, y1, z0, z1, GRAFIT, .25)
            # górny pokład: zbiorniki hydrauliki, zawory, kable do ramion
            galeria(m)
            for k in range(4):
                m.rura(zaokraglij([(-33, 60+k*1.5, 83), (-24+k*.6, 60+k*1.5, 82.8), (-14+k*1.3, 56+k*1.2, 82.8), (-6+k*.8, 56+k, 82.8), (4, 58+k, 83.4)], 2, 3), .5, 6, CIEMNY)
                m.rura(zaokraglij([(-40, 50+k*1.3, 82.8), (-34, 50+k*1.3, 82.8), (-30, 47+k, 86.6), (-27, 44+k, 87)], 2, 3), .5, 6, CIEMNY)
            # klapy na pokładzie
            for a, b, c, d in ((-2, 8, 20, 32), (10, 24, 20, 32), (26, 33, 20, 44), (-2, 3, 36, 47)):
                m.plyta([(a, c, 82), (b, c, 82), (b, d, 82), (a, d, 82)], .45, GRAFIT, .25)
            m.plyty([(-117.5, 18.5, 74), (-70.5, 18.5, 74), (-70.5, 25, 74), (-117.5, 25, 74)], [0, .2, .4, .6, .8, 1], [0, 1], POMOST, .3, .3, .12)
            m.plyty([(-117.5, 63, 74), (-51, 63, 74), (-51, 67.6, 74), (-117.5, 67.6, 74)], m.podzial(6), [0, 1], POMOST, .3, .3, .12)
            # chodnik burtowy z barierką
            m.plyty([(-121, 93, 46), (32, 93, 46), (32, 98, 46), (-121, 98, 46)][::1], m.podzial(18, .1), [0, 1], POMOST, .25, .2, .1)
            m.porecz([(-121, 97, 46.2), (34, 97, 46.2)], 1.8, 6)
            m.porecz([(-117.4, 67.4, 74), (-51, 67.4, 74)], 1.8, 5)
            m.porecz([(-37, 71.6, 82), (-3, 71.6, 82)], 1.8, 5)
            m.porecz([(-117.4, 18.2, 74), (-80, 18.2, 74)], 1.8, 5)
            m.porecz([(-2, 18.2, 82), (32, 18.2, 82)], 1.8, 5)
            # schody z chodnika na dach maszynowni
            m.schody((-60, 82, 46), (-82, 82, 62), 2.6, (0, 1, 0))
            m.pudlo(-89, -82, 78, 86, 61.2, 62, POMOST, dol=True)
            m.porecz([(-82, 85.8, 62), (-89, 85.8, 62), (-89, 78.4, 62)], 1.7, 3)
            m.belka((-88, 85, 61.2), (-88, 85, 46), .8, .8, GRAFIT)
            m.belka((-83, 85, 61.2), (-83, 85, 46), .8, .8, GRAFIT)
            m.schody((-82, 79.5, 62), (-66, 72, 74), 2.6, (.42, .9, 0))
            m.pudlo(-66, -58, 67, 74, 73.2, 74, POMOST, dol=True)
            m.drabina((-34, 92.6, 46), (-34, 72.8, 82), (1, 0, 0))
            # przewody hydrauliczne spływające po czole klina i siłowniki szczęki
            for k in range(5):
                y = 72+k*1.4
                m.rura(splajn([(22, y-6, 82.6), (32, y-4, 84), (40, y, 78), (48, y+1.5, 67), (52, y+2, 63.2), (55, y+3, 63)], 3)[0], .6, 7, CIEMNY)
            m.silownik((46, 71.5, 64), (82, 76, 53), 1.7, (None, None), .55)
            m.silownik((44, 24, 71.5), (57, 24, 58), 1.4, (None, None), .6)
            m.silownik((44, 48, 71.5), (57, 48, 58), 1.4, (None, None), .6)
            for y in (24, 48):
                m.pudlo(41, 47, y-2.4, y+2.4, 68, 73.5, GRAFIT, .4)
            # dach bloku barkowego: płyty między podstawami ramion, kanał kablowy, skrzynki zaworów
            for q0, q1, q2, q3, k in ((-37, -5, 55.4, 60, GRAFIT), (-4, 2, 56, 66, GRAFIT), (24.5, 33, 45, 70, GRAFIT), (-37, -26, 61, 70, GRAFIT), (2, 13, 34, 42, GRAFIT)):
                m.plyta([(q0, q2, 82), (q1, q2, 82), (q1, q3, 82), (q0, q3, 82)], .55, k, .3)
            for x in (-34, -29, -9, -4):
                m.sciety(x-1.8, x+1.8, 66.4, 69.6, 82, 84.2, .3, .3, ZOLTY if x == -9 else GRAFIT, .2)
                m.obrot((x, 68, 84.2), (0, 0, 1), [(.8, 0), (.8, .7), (0, .7)], 8, STAL)
            # tylny dach: płyty wokół wentylatorów
            m.plyty([(-117.4, 25.6, 74), (-70, 25.6, 74), (-70, 39.4, 74), (-117.4, 39.4, 74)], m.podzial(6), [0, 1], GRAFIT, .35, .4, .2)
            m.plyty([(-69, 18.6, 74), (-51.6, 18.6, 74), (-51.6, 62.4, 74), (-69, 62.4, 74)], [0, .5, 1], m.podzial(5), GRAFIT, .45, .4, .25)
            # tylna gródź: płyty i światła cofania
            for y0, y1, k in ((41.5, 50, ZOLTY), (50.6, 59.6, GRAFIT)):
                for z0, z1 in ((10, 30), (31, 52), (53, 73)):
                    m.plyta([(-125, y1, z0), (-125, y0, z0), (-125, y0, z1), (-125, y1, z1)], .7, k if z0 == 53 else GRAFIT, .4)
            for zz in (48, 60):
                m.lampa((-126.4, 62.4, zz), (-1, .2, -.3), 1.2)
            m.plyta([(-118, 67.4, 47.5), (-118, 20, 47.5), (-118, 20, 73), (-118, 67.4, 73)], .1, GRAFIT, .1)
            # burta pasa: skrzynki, odboje i uchwyty
            for x in range(-112, 96, 26):
                m.pudlo(x-1.6, x+1.6, 99.6, 101.6, 43.2, 45, STAL, .2, dol=True)
                m.pudlo(x+9, x+11.4, 97, 99.6, 46, 47.4, GRAFIT, .15)
            # lampy na wieży barku i masztach
            m.lampa((81.5, 76, 58), (1, .1, -.6), 1.6)
            m.lampa((81.5, 92, 58), (1, .3, -.6), 1.6)
            for x in (-110, -60, 0):
                m.lampa((x, 97.6, 52), (0, 1, -.9), 1.3, slup=6)
            # wydechy
            for x in (-72.5, -76.5):
                m.obrot((x+18, 60, 74), (0, 0, 1), [(1.5, 0), (1.5, 12), (1.9, 12.4), (1.9, 14.5), (1.5, 14.5), (1.4, 12), (0, 12)], 12, [STAL, STAL, GRAFIT, GRAFIT, CIEMNY, CIEMNY], [0, 60, 0, 90, 0, 0])
            # zaczepy, śruby i uchwyty na wieży barku
            m.plyta([(44, 98.1, 49), (73, 98.1, 49), (71, 96.6, 58), (46, 96.6, 58)][::-1], .7, GRAFIT, .4)
            for x in (48, 55, 62, 69):
                m.nit((x, 98.2, 53.4), (0, 1, .16), .9, .6)
            # wsporniki między pasem burtowym a dolnym kadłubem
            for x in (-118, -20, -8, 4):
                m.belka_zb((x, 87, 14), (x, 93, 31), 3, 4, 3, 8, GRAFIT, .4)


def _osprzet1(m):
    """Te same duże urządzenia w uproszczeniu (LOD1)."""
    for s in (1, -1):
        with m.uklad(lustro=s < 0), m.grupa('osprzet'):
            for i, x in enumerate((-105, -83)):
                wentylator(m, f'wentylator_{"LP"[s < 0]}{i+1}', (x, 55, 74), (0, 0, 1), 10, 3.6)
            for x, dx, k in ((-111, 10, 0), (-98, 12, 1), (-84, 11, 0)):
                agregat(m, x, 32, 74, dx, 13, 7+2*k, k)
            m.pret((-116, 43, 76), (-72, 43, 76), 1.1, STAL, 3)
            galeria(m)
            m.wielokat([(-121, 93, 46.4), (32, 93, 46.4), (32, 98, 46.4), (-121, 98, 46.4)], POMOST)
            m.porecz([(-121, 97, 46.2), (34, 97, 46.2)], 1.8)
            m.porecz([(-117.4, 67.4, 74), (-51, 67.4, 74)], 1.8)
            m.pret((44, 71.5, 66), (82, 76, 53), 1.6, STAL, 4)
            for y in (24, 48):
                m.pret((44, y, 71.5), (57, y, 58), 1.4, STAL, 3)
            m.lampa((81.5, 84, 58), (1, .1, -.6), 2.6)
            m.pret((-56.5, 60, 74), (-56.5, 60, 88), 2, GRAFIT, 4)
