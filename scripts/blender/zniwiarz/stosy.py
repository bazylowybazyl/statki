# Stosy za rampą: rząd wiązek wlewków i rząd kostek betonu, rzut 44 × 18 m, bez podstawy.
# z = 0 to grunt; dolna warstwa schodzi 1,5 m niżej, żeby stos nie wisiał nad nierównym terenem.
from kit import *

KOL = (-16.5, -5.5, 5.5, 16.5)
WARSTWY_BETONU = ((2, 2, 2, 2), (2, 2, 1, 2), (2, 2, 2, 2), (1, 2, 1, 1))     # kolumna: narożniki (−x−y, +x−y, −x+y, +x+y)
WARSTWY_STALI = (5, 4, 5, 3)
HB, HS = 3.3, 1.22


def buduj(lod):
    m = Siatka('stosy', lod)
    los = random.Random(8)
    if lod == 2:
        m.pudlo(-22, 11, .6, 9, -1.5, 2*HB-.2, BETON)
        m.pudlo(11.4, 22, .6, 9, -1.5, HB+.6, BETON)
        m.pudlo(-22, 11, -9, -.6, -1.5, 4.7*HS, WLEWEK)
        m.pudlo(11.4, 22, -9, -.6, -1.5, 3*HS+.3, WLEWEK)
        return m
    for x, war, ns in zip(KOL, WARSTWY_BETONU, WARSTWY_STALI):
        # kostki 2 × 2
        for i, n in enumerate(war):
            cx, cy = x+(-2.6, 2.6)[i % 2], 4.8+(-2.05, 2.05)[i//2]
            if lod:
                m.pudlo(cx-2.45, cx+2.45, cy-1.95, cy+1.95, -1.5, HB*n, BETON)
                continue
            for k in range(n):
                dx, dy = los.uniform(-.12, .12), los.uniform(-.1, .1)
                with m.uklad((cx+dx, cy+dy, 0), obrz=los.uniform(-1.2, 1.2)):
                    m.pudlo(-2.4, 2.4, -1.9, 1.9, HB*k if k else -1.5, HB*(k+1)-.06, BETON, .16 if k == n-1 else 0)
                    # uchwyt montażowy na wierzchu
                    if k == n-1:
                        m.pudlo(-.5, .5, -.13, .13, HB*(k+1)-.06, HB*(k+1)+.18, STAL)
        # wiązka wlewków: warstwy na przekładkach, opasane taśmą
        if lod:
            m.pudlo(x-5, x+5, -8.9, -.7, -1.5, HS*ns, WLEWEK)
            continue
        for k in range(ns):
            z0, z1 = (HS*k if k else -1.5), HS*(k+1)-.16
            for j in range(5):
                y = -8.04+1.62*j
                d = los.uniform(-.14, .14)
                m.pudlo(x-4.9+d, x+4.9+d, y-.74, y+.74, z0, z1, WLEWEK, .11 if k == ns-1 else 0)
            if k:
                for u in (-3.4, 3.4):
                    m.pudlo(x+u-.22, x+u+.22, -8.8, -.8, HS*k-.16, HS*k, CIEMNY)
        for u in (-2., 2.):
            z = HS*ns-.16
            m.pudlo(x+u-.1, x+u+.1, -8.86, -.72, z, z+.05, CIEMNY)
            for y in (-8.82, -.78):
                m.pudlo(x+u-.1, x+u+.1, y-.05, y+.05, 0, z+.05, CIEMNY)
    return m
