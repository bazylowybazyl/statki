# Najdalszy poziom (LOD2) trzech sekcji Żniwiarza: własne bryły po kilka ścian, razem do 900 trójkątów.
# Barwy i sylwetka jak w LOD1; ramiona mają te same numery części i ogniw, więc ruszają się tak samo.
from kit import *
from wspolne import *


def _wozki(m, xs, L):
    h = L/2
    for s in (1, -1):
        for x in xs:
            with m.uklad((x, s*104, 0), lustro=s < 0):
                m.wyciag('y', [(-h+6, -2.5), (h-6, -2.5), (h-1, 23), (-h+1, 23)], -10, 14, GRAFIT, pomin=(0, 'a'), maty={1: GASIENICA, 3: GASIENICA})
                m.wielokat([(h-1.2, -8, 13), (h-1.2, 10, 13), (h-.2, 10, 20), (h-.2, -8, 20)], PASY)


def _pas(m, x0, x1, zolte):
    """Pas burtowy obu stron: spód ukośny, bok, wierzch; żółte pola na boku."""
    for s in (1, -1):
        with m.uklad(lustro=s < 0):
            m.wyciag('x', [(88, 30), (100, 35), (100, 45), (62, 46)], x0, x1, GRAFIT, pomin=(3, 'a', 'b'))
            for a, b in zolte:
                m.wielokat([(b, 100.8, 35.4), (a, 100.8, 35.4), (a, 100.8, 42.6), (b, 100.8, 42.6)], ZOLTY)


def _kolnierz(m, x0, x1):
    m.pudlo(x0, x1, -62, 62, 10, 88, GRAFIT, pomin=(3,))
    m.wielokat([(x1+.2, -47, 10), (x1+.2, 47, 10), (x1+.2, 47, 79), (x1+.2, -47, 79)], CIEMNY)


def glowica(m, ramiona):
    from glowica import KY, KZ
    _wozki(m, (62, -70), 96)
    m.pudlo(-122, 54, -88, 88, 9, 32, CIEMNY, pomin=(2, 1))
    _pas(m, -122, 95, ((-68, -44), (54, 90)))
    for s in (1, -1):
        with m.uklad(lustro=s < 0):
            m.wyciag('y', [(-50, 46), (64, 46), (34, 82), (-38, 82), (-50, 68)], 17.5, (KY, 0, KZ), GRAFIT, pomin=(0, 4))
            m.wielokat([(37.5, 20, 80), (60, 20, 53), (60, 58, 53), (37.5, 58, 80)], ZOLTY)
            m.pudlo(-120, -46, 17.5, 68, 46, 74, GRAFIT, pomin=(1,))
            m.sciety(36, 81, 68, 99, 46, 62, 4, 3, GRAFIT, maty={3: ZOLTY}, sx2=2)
            m.wyciag('y', [(52, 5), (124, 3), (103, 41), (60, 56)], 75, (87.5, .02, 0), GRAFIT, pomin=(0, 3), maty={'a': CIEMNY})
            m.wielokat([(82, 89.8, 53.5), (104, 90.2, 38), (118, 90.6, 12), (108, 90.3, 12), (94, 90, 36), (74, 89.6, 50)][::1], ZOLTY)
            q = [(x, KY+3.6+KZ*z, z) for x, z in ((46, 52), (0, 52), (-10, 80), (34, 80))]
            m.wielokat(q, ZOLTY)
    m.wielokat([(40, -75, 61), (61, -75, 55), (61, 75, 55), (40, 75, 61)], GRAFIT)
    m.wielokat([(61, -75, 55), (66, -75, 41), (66, 75, 41), (61, 75, 55)], PASY)
    m.wielokat([(54, -75, 4), (54, 75, 4), (54, 75, 47), (54, -75, 47)], CIEMNY)
    m.tasma([(127, 0, 3), (54, 0, 4)], 150)
    m.tasma([(46, 0, 47), (-16, 0, 66), (-122, 0, 66)], 34)
    for i, (x, z) in enumerate(((93, 17.2), (72.5, 33.6))):
        walec_zebaty(m, f'walec_{i+1}', (x, (73.6, -73.6)[i], z), (x, (-73.6, 73.6)[i], z), 9.3, 3.7, 0, 0)
    m.sciety(-79, -42, -34, 34, 80, 103, 14, 9, GRAFIT, sx2=2)
    mieszek(m, -125, -157, 40, 15, 72)
    ramiona(m)
    return m


def huta(m):
    from huta import ZP
    _wozki(m, (75, -75), 96)
    m.pudlo(-136, 110, -88, 88, 9, 32, CIEMNY, pomin=(1, 2, 3))
    m.wielokat([(-110, -90, ZP), (110, -90, ZP), (110, 90, ZP), (-110, 90, ZP)], GRAFIT)
    _pas(m, -137, 137, ((-112, -84), (16, 46), (96, 112)))
    for s in (1, -1):
        with m.uklad(lustro=s < 0):
            for a, b, h, k in ((92, 124, 62, ZOLTY), (-136, -92, 60, GRAFIT)):
                m.wielokat([(b, 97.6, ZP), (a, 97.6, ZP), (a, 94.6, h), (b, 94.6, h)], k)
                m.wielokat([(a, 90, ZP), (b, 90, ZP), (b, 94.6, h), (a, 94.6, h)], GRAFIT)
    _kolnierz(m, 109, 140)
    m.sciety(80, 109, -36, 36, ZP, 104, 3, 13, GRAFIT, sx2=6)
    m.wielokat([(82.6, 16, 90), (82.6, -16, 90), (85.6, -14, 103), (85.6, 14, 103)][::1], ZOLTY)
    # piece ze stopem
    for x, y, R, zg, n in ((48, 0, 23, 68, 8), (52, 47, 11.5, 62, 4), (52, -47, 11.5, 62, 4)):
        m.obrot((x, y, ZP), (0, 0, 1), [(R*1.05, 0), (R*1.05, zg-ZP)], n, GRAFIT if n > 4 else CIEMNY)
        m.wielokat([(x+R*1.05*math.cos(2*PI*i/n), y+R*1.05*math.sin(2*PI*i/n), zg) for i in range(n)], STOP)
    # suwnica z kadzią
    for s in (1, -1):
        m.belka((-4, s*68, ZP), (-4, s*68, 111), 7, 16, ZOLTY, konce=False)
    m.pudlo(-15, 7, -74, 74, 110, 119, ZOLTY, dol=True)
    with m.uklad((-4, 0, 92), obry=52):
        m.obrot((0, 0, -14), (0, 0, 1), [(9.5, 0), (13, 24)], 5, STAL)
        m.wielokat([(13*math.cos(2*PI*i/5), 13*math.sin(2*PI*i/5), 10) for i in range(5)], STOP)
    m.pret((-22, 0, 90), (-25, 0, 57), 2.2, STOP)
    # koryto i wlewnice
    m.pudlo(-31, -16, -44, 44, ZP, 57.6, GRAFIT, maty={2: STOP}, pomin=(1,))
    for a, b, k in ((-82, -31, ZAR), (-106, -82, WLEWEK)):
        for s in (1, -1):
            m.wielokat([(a, s*24-15, 53.4), (b, s*24-15, 53.4), (b, s*24+15, 53.4), (a, s*24+15, 53.4)], k)
    # silosy, filtry, chłodnice, maszt
    for x in (13, -23):
        m.obrot((x, 80, ZP), (0, 0, 1), [(9, 0), (9, 38), (0, 41)], 5, STAL)
    m.pudlo(-39, 35, -89, -74, ZP, 80, GRAFIT, pomin=(0,))
    for s, a in ((1, -42), (-1, -64)):
        with m.uklad(lustro=s < 0):
            m.wielokat([(a, 97, 49), (-106, 97, 49), (-106, 83, 70), (a, 83, 70)], STAL)
    m.pret((98, -56, 88), (98, -56, 146), 2.8, ZOLTY)
    # tył z kominami
    m.sciety(-136, -106, -62, 62, 32, 81, 8, 14, GRAFIT, sx2=4)
    m.wielokat([(-105, -42, ZP), (-105, 42, ZP), (-109, 42, 66), (-109, -42, 66)], CIEMNY)
    mieszek(m, -136, -172, 40, 15, 72)
    for y, z, r in ((0, 148, 6), (33, 132, 4.8), (-33, 132, 4.8)):
        m.pret((-120, y, 76), (-120, y, z), r, GRAFIT, 4)
    return m


def rampa(m, ramiona):
    from rampa import ZP, XG, XD, ZD
    _wozki(m, (56, -40), 88)
    m.wyciag('y', [(XD+34, 9), (76, 9), (76, 32), (XG-18, 32)], -88, 88, CIEMNY, pomin=(0, 1, 2))
    m.wielokat([(XG, -62, ZP), (76, -62, ZP), (76, 62, ZP), (XG, 62, ZP)], GRAFIT)
    _pas(m, -86, 102, ((-70, -44), (52, 66)))
    for s in (1, -1):
        with m.uklad(lustro=s < 0):
            m.wielokat([(-86, 62, 30), (-86, 100, 35), (-86, 100, 45), (-86, 62, 46)][::-1], GRAFIT)
            m.wielokat([(102, 97.6, ZP), (52, 97.6, ZP), (58, 94.6, 62), (102, 94.6, 62)], ZOLTY)
            m.wielokat([(52, 90, ZP), (102, 90, ZP), (102, 94.6, 62), (58, 94.6, 62)], GRAFIT)
            m.wyciag('y', [(XD-1, .2), (XG+22, ZP-6), (XG+22, ZP+11), (XG+2, ZP+11), (XD-1, 7.5)], 49, 56, ZOLTY, pomin=(0, 1, 4))
            m.sciety(-52, -20, 66, 98, 46, 57, 2.5, 2.5, GRAFIT, maty={4: ZOLTY})
    _kolnierz(m, 74, 105)
    for a, b, k in ((-47, -29, BETON), (-29, 29, WLEWEK), (29, 47, BETON)):
        m.wielokat([(XG, a, ZP+3), (XG, b, ZP+3), (XD, b, ZD+3), (XD, a, ZD+3)], k)
        m.wielokat([(20, a, ZP+3), (20, b, ZP+3), (XG, b, ZP+3), (XG, a, ZP+3)], k)
    m.pudlo(XG+3, XG+13, -57, 57, ZP+21, ZP+29, ZOLTY, dol=True)
    ob = [(46+37*math.cos(2*PI*(i+.5)/8), 37*math.sin(2*PI*(i+.5)/8)) for i in range(8)]
    m.wielokat([(x, y, 77) for x, y in ob], GRAFIT)
    m.obrot((46, 0, 73), (0, 0, 1), [(37, 0), (37, 4)], 8, ZOLTY, faza0=.5)
    ramiona(m)
    return m
