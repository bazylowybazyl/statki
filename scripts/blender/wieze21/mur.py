# ELEMENTY MURU: lico i dolne żebra lewego brzegu w mieście przy starcie. Zastępują dawny kil (`r01-burta.py`) i mają jego układ: okap, rury, pilastry,
# ramy Y. X wzdłuż muru (0 w środku modułu), Y = 0 na licu albo na krawędzi pokładu (tabela w umowie, punkt 5.2), z bezwzględne, + ku kosmosowi.
# Moduły stoją w rzędzie co 946 m: rury, gzymsy i linie światła dochodzą do X = ±473 na tych samych wysokościach we wszystkich odmianach.
import numpy as np
from pomoc import *
from siatka import _norm

L, POL = 946.0, 473.0
# lewy profil kadłuba dla trzech szerokości (umowa, punkt 2.2)
PROFILE = [(10600, [(10600, -842), (11200, -1090), (11480, -1090), (11800, -1360), (11800, -1740), (11800, -1760), (11800, -2540), (10400, -3900), (8230, -3900), (7020, -4350)]),
           (8900, [(8900, -842), (9500, -1090), (9780, -1090), (10100, -1360), (10100, -1740), (10100, -1760), (10100, -2540), (8700, -3900), (7700, -3900), (7020, -4350)]),
           (5500, [(5500, -842), (5690, -960), (5760, -960), (5900, -1360), (5900, -1740), (5900, -1760), (5900, -2540), (5700, -3900), (5630, -4125), (5560, -4350)])]


def profil(W):
    (Wa, a), (Wb, b) = (PROFILE[0], PROFILE[1]) if W >= 8900 else (PROFILE[1], PROFILE[2]); f = (W - Wb) / (Wa - Wb); return np.array(b, float) + (np.array(a, float) - np.array(b, float)) * f


# ── Lico: okap, pilastry, maszyny i rury ──
def przekroj(b, pts, x0, x1, m):
    """Otwarty przekrój [(y, z)…] prowadzony wzdłuż muru; kolejność od góry w dół po stronie zewnętrznej."""
    p = np.asarray(pts, float); ms = m if np.ndim(m) else [m] * (len(p) - 1); b.kw([[(x1, *p[i + 1]), (x0, *p[i + 1]), (x0, *p[i]), (x1, *p[i])] for i in range(len(p) - 1)], ms)


def okap(b, waski, odm, det):
    """Osłona skosu: taras z porcelanowych płyt nad maszynami, z mosiężną krawędzią, włazami i czerpniami."""
    G0 = [(-392, -836), (-206, -946), (-128, -958), (74, -1046)] if waski else [(-840, -1000), (-60, -1030), (74, -1056)]; zk = G0[-1][1]; lic = [(96, zk - 12), (96, zk - 40), (60, zk - 56), (6, zk - 56)]
    if det == 0: przekroj(b, G0 + [(96, zk - 40)], -POL, POL, [PLYTA] * (len(G0) - 1) + [PORCELANA]); return
    if det == 1: przekroj(b, G0 + lic, -POL, POL, [PLYTA] * (len(G0) - 1) + [MOSIADZ, PORCELANA_J, MASZYNA, MASZYNA]); return
    for i in range(4):
        x0 = -POL + i * 236.5; przekroj(b, G0, x0 + 1.6, x0 + 234.9, [PLYTA, PLYTA, PLYTA][:len(G0) - 1])
    d = [(y, z - 5) for y, z in G0]; przekroj(b, d, -POL, POL, PLYTA_C); przekroj(b, G0[-1:] + lic, -POL, POL, [MOSIADZ, PORCELANA_J, MASZYNA, LAMPA_S]); przekroj(b, [(97, zk - 15), (97, zk - 21)], -POL, POL, MOSIADZ)
    zt = lambda y: np.interp(y, [q[0] for q in G0], [q[1] for q in G0]); nach = lambda y: (zt(y + 1) - zt(y - 1)) / 2
    def plytka(x, y, w, h, gr, m, m2=None):
        z = lambda q: zt(q) + gr; o = [(x - w, y - h), (x + w, y - h), (x + w, y + h), (x - w, y + h)]; g = [(u, v, z(v)) for u, v in o]; b.kw([g], m if m2 is None else m2); b.kw([[(*o[k], zt(o[k][1]) - 4), (*o[(k + 1) % 4], zt(o[(k + 1) % 4][1]) - 4), g[(k + 1) % 4], g[k]] for k in range(4)], m)
    for x, y, w, h, m, m2 in ([(-300, -310, 44, 62, MOSIADZ, PORCELANA_J), (118, -300, 58, 46, MASZYNA_J, TECH_C), (330, -30, 30, 26, MOSIADZ, PORCELANA_J), (-118, -40, 46, 24, MASZYNA_J, TECH_C)] if waski else [(-150, -490, 60, 70, MOSIADZ, PORCELANA_J), (-300, -270, 64, 50, MASZYNA_J, TECH_C), (62, -540, 40, 40, MOSIADZ, PORCELANA_J), (168, -400, 58, 92, MASZYNA_J, TECH_C), (320, -100, 34, 26, MOSIADZ, PORCELANA_J), (-340, -104, 44, 24, MASZYNA_J, TECH_C), (330, -250, 44, 44, MOSIADZ, PORCELANA_J)]):
        x = -x if odm else x; plytka(x, y, w, h, 7, m, m2)
        if m2 == TECH_C: [plytka(x, y + h * f, w * .84, h * .10, 11, GRAFIT) for f in (-.6, -.2, .2, .6)]
        else: plytka(x, y - h * .62, w * .3, h * .07, 10, LAMPA)
    x = (np.arange(8) - 3.5) * 118.25; b.skrzynie(np.column_stack([x, 0 * x + 58, 0 * x + zt(58) - 3]), (5, 5, 16), PORCELANA_J, 'z- z+'); b.skrzynie(np.column_stack([x, 0 * x + 58, 0 * x + zt(58) + 13]), (6, 6, 5), LAMPA, 'z-')      # słupki krawędzi
    b.kw([[(POL, 58, zt(58) + 8), (-POL, 58, zt(58) + 8), (-POL, 58, zt(58) + 10.5), (POL, 58, zt(58) + 10.5)], [(-POL, 58, zt(58) + 8), (POL, 58, zt(58) + 8), (POL, 58, zt(58) + 10.5), (-POL, 58, zt(58) + 10.5)]], MOSIADZ_C)


RURY = [(118, -1196, 42, 'M'), (100, -1296, 24, 'S'), (96, -1716, 32, 'S'), (96, -1794, 32, 'G'), (92, -1876, 20, 'M'), (110, -2104, 38, 'M'), (106, -2206, 38, 'S'), (112, -2318, 44, 'M')]      # (y, z, promień, materiał)
def _mr(k): return {'M': MOSIADZ, 'S': RURA_S, 'G': MASZYNA_J}[k]


def pas(waski, odm, det):
    b = Bufor(); okap(b, waski, odm, det); zg = -1096 if not waski else -1086
    if det == 0:                                                               # z daleka: granat, rury jako jasne pasy, dwa pilastry z lampami
        przekroj(b, [(20, zg - 6), (20, -2478)], -POL, POL, MASZYNA_D)
        for y, z0, z1, m in ((112, -1238, -1154, RURY_D), (96, -1826, -1684, STAL_D), (104, -2142, -2066, RURY_D), (104, -2244, -2168, STAL_D), (106, -2362, -2274, RURY_D), (150, -2002, -1956, MASZYNY_D), (182, -2470, -2396, MASZYNY_D)): b.kw([[(POL, y, z0), (-POL, y, z0), (-POL, y, z1), (POL, y, z1)]], m)
        for x in (-96, 96): b.pudlo(x - 56, x + 56, 20, 204, -2440, -1004, MASZYNA_J, 'g- z-'); listwa(b, x - 26, x + 26, 206, -1276, 200, OPASKA_D)
        return b
    # tło: okładzina techniczna między półkami
    przekroj(b, [(14, zg), (14, -1360), (14, -1660), (14, -1960), (14, -2060), (14, -2400)], -POL, POL, [MASZYNA_T, TECH_C if False else MASZYNA_T, MASZYNA, MASZYNA_T, MASZYNA_T])
    for y, z, r, k in RURY: rurociag(b, -POL, POL, y, z, r, _mr(k), 8 if det > 1 else 4, () if det < 2 or r < 30 else ([-400, -236, 236, 400] if r > 40 else [-355, 355]), MASZYNA_J if k == 'M' else MOSIADZ)
    # półki
    for y, z0, z1, m in ((150, -2002, -1956, MASZYNA_J), (182, -2456, -2396, MASZYNA_J), (134, -1672, -1648, MASZYNA)): b.pudlo(-POL, POL, 12, y, z0, z1, m, 'g- x- x+', 0)
    listwa(b, -POL, POL, 183.4, -2414, 9, MOSIADZ); listwa(b, -POL, POL, 151.2, -1972, 7, MOSIADZ); przekroj(b, [(182, -2456), (90, -2478), (14, -2478)], -POL, POL, MASZYNA)
    # dwa pilastry z szafkami lamp
    for s in (-1, 1):
        x = s * 96; w = 54
        b.pudlo(x - w, x + w, 14, 190, -2440, zg + 36, MASZYNA, 'g-', 0 if det < 2 else 9); b.pudlo(x - w + 6, x + w - 6, -60 if not waski else -40, 208, zg - 30, -1003 if not waski else -986, MASZYNA_J, 'g-', 0 if det < 2 else 8)
        b.pudlo(x - 36, x + 36, 188, 234, -1392, -1160, PORCELANA_J, 'g-', 0 if det < 2 else 8); listwa(b, x - 13, x + 13, 235.2, -1276, 150, LAMPA if det > 1 else OKNO_W)
        if det < 2: b.pudlo(x - 40, x + 40, 188, 206, -2230, -1560, MASZYNA_J, 'g-'); continue
        tarcza(b, [(x - 18, -1356), (x + 18, -1356), (x + 18, -1196), (x - 18, -1196)], 233, 234.6, MOSIADZ)
        for z, h, m in ((-1500, 62, MOSIADZ), (-1620, 88, MASZYNA_J), (-1780, 120, MASZYNA_J), (-1920, 50, MOSIADZ), (-2085, 150, MASZYNA_J), (-2250, 70, MOSIADZ), (-2360, 56, MASZYNA_J)): b.pudlo(x - 40, x + 40, 188, 204, z - h / 2, z + h / 2, m, 'g- z-') if m != MOSIADZ else [b.pudlo(x - 44, x + 44, 188, 207, z + dz - 5, z + dz + 5, m, 'g- z-') for dz in ((-h * .3, h * .3) if h > 55 else (0,))]
        for z in (-1780, -2085): listwa(b, x - 24, x + 24, 205, z + 30, 6, LAMPA); [listwa(b, x - 28, x + 28, 205, z - 8 - 16 * j, 6, GRAFIT) for j in range(2)]
        b.prety([(x + s * w, 120, z) for z in (-1500, -2060)], [(x + s * (w + 40), 120, z) for z in (-1500, -2060)], 46, 60, MASZYNA_J, gora=(0, 1, 0))
    # pole między pilastrami: odmiana 0 szafy z żaluzjami, odmiana 1 zbiorniki i chłodnice
    for s in (-1, 1):
        if odm == 0:
            for j, (x, w) in enumerate(((212, 44), (312, 48), (418, 50))):
                b.pudlo(s * x - w, s * x + w, 14, 118 + 14 * (j % 2), -1636, -1372, TECH_C if j == 1 else MASZYNA_T, 'g-', 0 if det < 2 else 7)
                if det > 1: y = 119 + 14 * (j % 2); listwa(b, s * x - w * .7, s * x + w * .7, y, -1404, 9, MOSIADZ); [listwa(b, s * x - w * .74, s * x + w * .74, y, -1450 - 22 * q, 8, GRAFIT) for q in range(5)]; listwa(b, s * x - 7, s * x + 7, y, -1602, 12, LAMPA)
            if det > 1: b.skrzynie([(s * q, 40, -1950) for q in (190, 262, 334, 406)], (30, 56, 44), MASZYNA_J, 'g- z-'); b.rura([(s * 250, 96, -1794), (s * 250, 150, -1794), (s * 250, 150, -1660), (s * 250, 96, -1640)], 13, MOSIADZ, 5)
        else:
            x0, x1 = sorted((s * 188, s * 440)); n = 8 if det > 1 else 6; rurociag(b, x0, x1, 104, -1506, 104, PORCELANA_S, n, () if det < 2 else (x0 + 40, x1 - 40), MOSIADZ, sz=.09)
            for x, q in ((x0, -1), (x1, 1)): b.toczenie((0, 104, -1506), [(104, x), (78, x + q * 20), (.05, x + q * 20)][::q], MASZYNA_J, n, 'x', gladko=False, kat=(PI / n, PI / n + 2 * PI))
            if det > 1: j = np.arange(8); b.skrzynie(np.column_stack([s * (184 + 36 * j), 0 * j + 62, 0 * j - 1950]), (9, 96, 66), RURA_S, 'g- z- z+'); listwa(b, x0 + 20, x1 - 20, 209.5, -1506, 5, LAMPA)
    if det > 1:                                                                # wieszaki rur i lampki pod okapem
        x = np.array([-385., -245, 245, 385]); b.skrzynie(np.column_stack([x, 0 * x + 150, 0 * x - 2370]), (16, 40, 300), MASZYNA_J, 'g- z- z+'); listwa(b, -POL, -160, 60, zg - 1.5, 10, LAMPA, 'y-'); listwa(b, 160, POL, 60, zg - 1.5, 10, LAMPA, 'y-')
        for x in (-440, -330, -220, 220, 330, 440): listwa(b, x - 12, x + 12, 183.4, -2438, 7, LAMPA)
    return b


# ── Rama Y ──
def rama(det):
    """Kamienna rama w kształcie Y: ramiona z pasami światła, trzon z lampą, stopa zachodząca pod lico."""
    b = Bufor(); Y1 = 352
    P = [(-106, -2700), (-130, -2130), (-672, -1246), (-675, -1130), (-648, -1100), (-508, -1100), (-484, -1114), (0, -1905), (484, -1114), (508, -1100), (648, -1100), (675, -1130), (672, -1246), (130, -2130), (106, -2700)]
    if det == 0: P = [(-110, -2790), (-130, -2130), (-675, -1240), (-675, -1100), (-500, -1100), (0, -1905), (500, -1100), (675, -1100), (675, -1240), (130, -2130), (110, -2790)]
    tarcza(b, P, 60 if det else 120, Y1, PORCELANA, PORCELANA, faza={2: 24, 1: 24, 0: 0}[det], m_faza=PORCELANA_J)
    T = lambda s, u, v, y: A(s * (-130 + (-592 + 130) * u + v * .85), y, -2010 + (-1185 + 2010) * u + v * .52)      # oś ramienia: u od rozwidlenia do końca
    os = lambda s, u: A(s * (70 + 512 * u), Y1, -2060 + 905 * u) if s > 0 else A(-(70 + 512 * u), Y1, -2060 + 905 * u)
    for s in (-1, 1):
        a, c = os(s, .30), os(s, .90); t = (c - a) / np.linalg.norm(c - a); n = A(-t[2], 0, t[0])
        def pasek(u0, u1, w, dy, m): p, q = a + (c - a) * u0 + A(0, dy, 0), a + (c - a) * u1 + A(0, dy, 0); F = [p - n * w, q - n * w, q + n * w, p + n * w]; b.kw([F if np.cross(F[1] - F[0], F[2] - F[1])[1] > 0 else F[::-1]], m)
        if det > 1:
            b.prety([a - t * 14 + A(0, 3, 0)], [c + t * 14 + A(0, 3, 0)], 40, 12, MOSIADZ, gora=(0, 1, 0), konce=True); pasek(0, 1, 12, 9.8, LAMPA)
            for u in (.33, .66): b.prety([a + (c - a) * u - n * 20 + A(0, 8, 0)], [a + (c - a) * u + n * 20 + A(0, 8, 0)], 9, 8, MOSIADZ, gora=(0, 1, 0))
            # okucia końców ramion i zawieszenie do okapu
            x = s * 590; b.pudlo(x - 74, x + 74, 40, Y1 + 14, -1176, -1106, MASZYNA, 'g-', 8); listwa(b, x - 50, x + 50, Y1 + 15.5, -1141, 10, MOSIADZ); b.pudlo(x - 40, x + 40, 10, 90, -1240, -1120, MASZYNA_J, 'g- g+')
            for u, d in ((.05, -1), (1.12, -1)): o = a + (c - a) * u; b.wstaw(wlaz(44, 60, 4, zawias=False), [(o[0], Y1, o[2], 0)])
        else: pasek(0, 1, 16 if det else 22, 1.5, LAMPA if det else OPASKA_D)
    # trzon, lampa, stopa
    if det:
        b.pudlo(-92, 92, Y1 - 60, 398, -2560, -2090, PORCELANA_J, 'g-', 16 if det > 1 else 0); b.pudlo(-46, 46, 396, 399 if det < 2 else 400, -2470, -2190, MOSIADZ, 'g-', 0); listwa(b, -26, 26, 400.8, -2330, 236, LAMPA)
        b.pudlo(-120, 120, -58, Y1 + 24, -2788, -2690, MASZYNA, 'g-', 14 if det > 1 else 0)
    else: listwa(b, -34, 34, Y1 + 1.5, -2330, 240, LAMPA)
    if det > 1:
        listwa(b, -96, 96, Y1 + 25.4, -2738, 12, MOSIADZ); listwa(b, -60, 60, 200, -2789, 40, LAMPA, 'y-'); [b.pudlo(-24, 24, 398, 404, z - 4, z + 4, MOSIADZ, 'g-') for z in (-2390, -2270)]
        for s in (-1, 1):                                                      # drabina na boku trzonu, zastrzały ku licu
            z = np.arange(-2660, -2140, 40.); b.skrzynie(np.column_stack([0 * z + s * 118, 0 * z + 250, z]), (8, 44, 5), MOSIADZ_C, 'z-'); b.prety([(s * 60, 70, -2600)], [(s * 60, -12, -2720)], 60, 40, MASZYNA_J, gora=(1, 0, 0)); b.prety([(s * 330, 70, -1640)], [(s * 330, 0, -1640)], 90, 120, MASZYNA)
            tarcza(b, [(s * 14 + q, w) for q, w in ((-7, -1985), (7, -1985), (7, -1935), (-7, -1935))], Y1, Y1 + 5, MOSIADZ)
        b.wstaw(wlaz(70, 96, 5, zawias=False), [(0, Y1, -2006, 0)])
        zg = -2084; b.pudlo(-104, 104, Y1 - 4, 420, zg - 9, zg, PORCELANA_S, 'g-'); b.kw([[(104, 417, zg + 9), (-104, 417, zg + 9), (-104, 417, zg + 12), (104, 417, zg + 12)], [(-104, 417, zg + 9), (104, 417, zg + 9), (104, 417, zg + 12), (-104, 417, zg + 12)]], MOSIADZ_C); x = np.linspace(-100, 100, 6); b.skrzynie(np.column_stack([x, 0 * x + 417, 0 * x + zg]), (3.5, 3.5, 12), PORCELANA_J, 'z- z+'); listwa(b, -90, 90, 421, zg - 4.5, 4, LAMPA)
        for s in (-1, 1):                                                      # sworznie okuć i płyciny na dolnych bokach ramion
            for dx, dz in ((-62, -1118), (62, -1118), (-62, -1164), (62, -1164)): q = Bufor(); q.toczenie((0, 0, 0), [(7, 0), (6, -6), (.1, -6)], MOSIADZ, 6, 'g', gladko=False); b.wstaw(q, [(s * 590 + dx, Y1 + 13, dz, 0)])
            g0, g1 = A(-130, 0, -2130), A(-672, 0, -1246); t = (g1 - g0) / np.linalg.norm(g1 - g0); n = A(t[2], 0, -t[0]) * (-1 if t[2] < 0 else -1)
            for u0, u1 in ((.08, .34), (.38, .64), (.68, .92)):
                a_, c_ = g0 + (g1 - g0) * u0 + n * 1.5, g0 + (g1 - g0) * u1 + n * 1.5; F = [A(p_[0], y, p_[2]) for p_, y in ((a_, 110), (c_, 110), (c_, 300), (a_, 300))]; k = np.cross(F[1] - F[0], F[2] - F[1]); F = F if np.dot(k, n) > 0 else F[::-1]; F = np.array(F) * A(-s, 1, 1); F = F if s < 0 else F[::-1]; b.kw([F], PORCELANA_C)
    return b


# ── Słup narożnika wklęsłego ──
def slup(det):
    b = Bufor(); n = {2: 14, 1: 8, 0: 5}[det]; t = np.linspace(0, PI, n + 1)
    def o(k): return [(-150 * k, -100), (150 * k, -100)] + [(150 * k * np.cos(a), 60 + 250 * k * np.sin(a)) for a in t]
    zz = [(-2786, .80), (-2700, .97), (-2640, 1.0), (-2610, .90), (-1240, .90), (-1210, 1.0), (-1120, 1.0), (-1080, .90), (-1004, .82)] if det > 1 else [(-2786, .85), (-2620, .97), (-1220, .92), (-1004, .92)] if det else [(-2786, .92), (-1004, .92)]
    ms = [MASZYNA, MOSIADZ, PORCELANA_J, PORCELANA, PORCELANA_J, OPASKA_D if False else MASZYNA, MASZYNA_J, PORCELANA_J] if det > 1 else [MASZYNA, PORCELANA, MASZYNA_J] if det else [TRZON_D]
    b.slup([(o(k), z) for z, k in zz], ms)
    if det > 1:
        for i in range(n):                                                     # żłobki: cienkie żebra na trzonie, lampy w opasce
            a = (t[i] + t[i + 1]) / 2; c = A(135 * np.cos(a), 60 + 225 * np.sin(a)); d = _norm(A(np.cos(a) / 135, np.sin(a) / 225)); q = Bufor(); listwa(q, -13, 13, 6.5, -1165, 34, LAMPA); q.pudlo(-9, 9, -6, 9, -2600, -1250, PORCELANA_J, 'g- z- z+'); q.pudlo(-18, 18, -6, 4, -2060, -1800, MASZYNA_J, 'g-') if i % 3 == 1 else None; b.wstaw(q, [(c[0] * 1.0, c[1], 0, np.arctan2(-d[0], d[1]))])
        for zc, h in ((-1595, 125), (-2330, 125)): b.pudlo(-34, 34, 270, 306, zc - h, zc + h, PORCELANA_J, 'g-', 6); tarcza(b, [(-20, zc - h + 22), (20, zc - h + 22), (20, zc + h - 22), (-20, zc + h - 22)], 305, 307, MOSIADZ); listwa(b, -12, 12, 308, zc, 2 * h - 60, LAMPA)
        b.slup([(o(.93), -1996), (o(.95), -1988), (o(.95), -1952), (o(.93), -1944)], [MOSIADZ, MASZYNA, MOSIADZ], dol=False, gora=False)
        for zc in (-1400, -2160, -2500): b.wstaw(wlaz(44, 58, 4), [(58, 268, zc, -.24)])
    else: listwa(b, -20, 20, 296 if det else 292, -1595, 200, LAMPA)
    return b


# ── Gzyms: burta na krawędzi pokładu z górną linią światła ──
def gzyms(det):
    b = Bufor(); z = -842
    if det: przekroj(b, [(-3, z + 52), (-3, z + 45), (4, z + 38), (9, z + 38)], -POL, POL, MOSIADZ_C)      # dno rowka, w którym leży linia światła
    if det == 0: przekroj(b, [(-55, z), (-46, z + 40), (-8, z + 50), (20, z + 26), (16, z - 30)][::1], -POL, POL, [PORCELANA_J, PORCELANA_J, PORCELANA_J, PORCELANA_S]); return b
    if det == 1:
        przekroj(b, [(-55, z), (-48, z + 40), (-6, z + 52), (0, z + 48.5), (6.5, z + 42), (20, z + 24), (16, z - 30)], -POL, POL, [PORCELANA_J, PORCELANA_J, MOSIADZ, LINIA_MURU, PORCELANA_J, PORCELANA_S])
    else:
        przekroj(b, [(-55, z), (-55, z + 8), (-49, z + 12), (-46, z + 44), (-38, z + 52), (-8, z + 55), (-2, z + 52), (.5, z + 48), (6.2, z + 42.3), (9, z + 40), (12, z + 34), (20, z + 24), (20, z - 6), (14, z - 30)], -POL, POL, [PORCELANA_J, MOSIADZ, PORCELANA, PORCELANA_J, PORCELANA_J, PORCELANA_J, MOSIADZ, LINIA_MURU, MOSIADZ, PORCELANA_J, PORCELANA_J, TECH, MOSIADZ_C])
    for x in (-354.75, -118.25, 118.25, 354.75):                               # czerwone lampy krawędzi
        k = 8 if det > 1 else 4; zt = z + 53; b.toczenie((x, -24, zt), [(11, -2), (11, 1), (6.5, 3)] if det > 1 else [(9, -2), (6.5, 1)], MOSIADZ, k, gladko=False); b.toczenie((x, -24, zt), [(6.5, 2), (6.5, 7)], CZERWIEN, k, gladko=False); b.toczenie((x, -24, zt), [(8.6, 7), (.1, 8.6)], PORCELANA_J, k, gladko=False)
    if det > 1:
        x = (np.arange(16) - 7.5) * 59.125; b.skrzynie(np.column_stack([x, 0 * x - 52, 0 * x + z]), (7, 10, 46), PORCELANA_J, 'z- g+'); listwa_wew(b, x + 29.56, 40, -50.4, z + 25, 7, TECH); b.kw([[(u - 5, -51, z + 31), (u + 5, -51, z + 31), (u + 5, -50.6, z + 34), (u - 5, -50.6, z + 34)] for u in x + 29.56 if u < POL - 25], LAMPA)
        for x0, w in ((-236.5, 26), (236.5, 26)): b.pudlo(x0 - w, x0 + w, -64 + 9, -44, z, z + 40, MASZYNA_J, 'z- g+', 3)
        x = (np.arange(8) - 3.5) * 118.25; b.skrzynie(np.column_stack([x, 0 * x + 20, 0 * x + z - 4]), (26, 3, 20), MASZYNA_J, 'g- z-')
    return b


def listwa_wew(b, xs, szer, y, z, w, m):
    """Pola na wewnętrznej ścianie burty (lico ku miastu)."""
    b.kw([[(x - szer / 2, y, z - w), (x + szer / 2, y, z - w), (x + szer / 2, y + .7, z + w), (x - szer / 2, y + .7, z + w)] for x in xs if x < POL - 25], m)


# ── Spód: dolne żebra, rury, dolna linia światła ──
class Dno:
    """Powierzchnia od lica przez skos do spodu. Miejsce na niej: x, odcinek (0 dół lica, 1 skos, 2 spód, 3 dalej w dół na wąskim), droga (0…1 na skosie, metry gdzie indziej), wysokość."""
    def __init__(self, W0, W1=None, dl=L, wzgl=None): self.W0, self.W1, self.dl, self.wzgl = W0, W0 if W1 is None else W1, dl, wzgl
    def p(self, x, odc, d, h=0.0):
        W = self.W0 + (self.W1 - self.W0) * (x / self.dl + .5); P = profil(W); a, c = P[5 + odc], P[6 + odc]; t = _norm(c - a); q = a + (c - a) * d if odc == 1 else (c + t * -d if odc == 0 else a + t * d); n = A(-t[1], t[0]); q = q + n * h; return A(x, q[0] - (W if self.wzgl else 0), q[1])
    # normalna przekroju: idąc od lica w dół i pod spód zewnętrzna strona jest po lewej ręce, więc n = (−tz, ty)


def spod(D, moduly, det, waski=False, kon=False):
    """`moduly` — ile modułów 946 m obejmuje element; `kon` — koniec na wąskim murze: spód ma tam tylko 236 m szerokości."""
    b = Bufor(); H = D.dl / 2; odc = [(-H + i * D.dl / (moduly * {2: 4, 1: 2, 0: 1}[det])) for i in range(moduly * {2: 4, 1: 2, 0: 1}[det] + 1)]; p = D.p; Z = lambda x: -1 if x < 0 else 1
    def czworo(P, m): P = np.asarray(P, float); b.kw([P], m)
    def plat(x0, x1, o0, d0, o1, d1, h, m, bok=True):                          # płyta na powierzchni: wierzch i krawędzie; idzie od (o0, d0) w górze do (o1, d1) niżej
        q = [p(x1, o1, d1, h), p(x0, o1, d1, h), p(x0, o0, d0, h), p(x1, o0, d0, h)]; g = [p(x1, o1, d1, -6), p(x0, o1, d1, -6), p(x0, o0, d0, -6), p(x1, o0, d0, -6)]; czworo(q, m)
        if bok: [czworo([g[k], g[(k + 1) % 4], q[(k + 1) % 4], q[k]], m) for k in range(4)]
    def zebro(x, w, droga, m, m_bok):                                          # żebro poprzeczne: droga [(odcinek, d, wysokość)…]
        P = np.array([[p(x + u * w, o, d, hh) for o, d, h in droga for hh in (h,)] for u in (-1, 1)]); Q = np.array([[p(x + u * w, o, d, -8) for o, d, h in droga] for u in (-1, 1)]); b.siec(P, m); b.siec(np.stack([Q[0], P[0]]), m_bok); b.siec(np.stack([P[1], Q[1]]), m_bok); czworo([Q[1, 0], P[1, 0], P[0, 0], Q[0, 0]][::1], m_bok); czworo([Q[0, -1], P[0, -1], P[1, -1], Q[1, -1]], m_bok)
    def wzdluz(o, d, h, r, m, n=6): b.rura([p(x, o, d, h) for x in odc], r, m, n)
    def pasek(o, d, h, w, m): [czworo([p(x1, o, d + w, h), p(x0, o, d + w, h), p(x0, o, d - w, h), p(x1, o, d - w, h)], m) for x0, x1 in zip(odc[:-1], odc[1:])]
    def wzdl_skosu(x, d0, d1, r, m): b.rura([p(x, 1, d, h) for d, h in ((d0, 20), (d0 + .02, 30), (d1, 30))], r, m, 5)
    ds = 1951 if not waski else 1375; k = 1 / ds; ost = 190 if waski or kon else 226                       # ułamek skosu na metr
    def linia(w=4.0):                                                          # dolna linia światła: 8 m przed krawędzią, pod kątem w dół i ku kosmosowi
        for x0, x1 in zip(odc[:-1], odc[1:]):
            q = []
            for x in (x1, x0): a, c = p(x, 1, 1.0, 8), p(x, 2, 0, 8); s = (a + c) / 2; t = _norm(c - a); q.append((s, t))
            czworo([q[0][0] + q[0][1] * w, q[1][0] + q[1][1] * w, q[1][0] - q[1][1] * w, q[0][0] - q[0][1] * w], LINIA_MURU)
    if det == 0:
        for x0, x1 in zip(odc[:-1], odc[1:]):
            plat(x0, x1, 0, 0, 1, .10, 40, MASZYNY_D, False); plat(x0, x1, 1, .10, 1, .97, 16, SPOD_D, False); plat(x0, x1, 2, 6, 2, ost, 14, MASZYNY_D, False); plat(x0, x1, 1, .595, 1, .665, 52, RURY_D, False); plat(x0, x1, 1, .19, 1, .25, 52, STAL_D, False); s_ = (x1 - x0) / 4
            for i in range(4): x = x0 + (i + .5) * s_; w = 15 if i % 2 else 36; plat(x - w, x + w, 1, .11 if i % 2 else .04, 1, .92, 62 if i % 2 else 90, RURY_D if i % 2 else PORCELANA_S, False)
        linia(); return b
    for i, (x0, x1) in enumerate(zip(odc[:-1], odc[1:])):                       # okładzina: trzy rzędy płyt na skosie, jeden pod spodem
        e = 3 if det > 1 else 0
        for j, (d0, d1, h, m) in enumerate(((.115, .40, 14, MASZYNA_T), (.405, .70, 10, MASZYNA), (.705, .955, 14, MASZYNA_T)) if det > 1 else ((.115, .95, 14, MASZYNA_T),)): plat(x0 + e, x1 - e, 1, d0, 1, d1, h, m if (i + j) % 3 or det < 2 else MASZYNA_J, det > 1)
        plat(x0 + e, x1 - e, 2, 14, 2, ost, 12, MASZYNA_T if i % 2 else MASZYNA, det > 1)
        plat(x0, x1, 0, 36, 1, .10, 46, MASZYNA_J, False); czworo([p(x1, 0, 36, 46), p(x0, 0, 36, 46), p(x0, 0, 36, -6), p(x1, 0, 36, -6)], MASZYNA); czworo([p(x1, 1, .10, -6), p(x0, 1, .10, -6), p(x0, 1, .10, 46), p(x1, 1, .10, 46)], MASZYNA)      # listwa pod licem
    pasek(1, .055, 47.5, 7 * k, MOSIADZ)
    # żebra: szerokie granatowe co 473 m, między nimi mosiężne
    sr = [(-D.dl / 2 + (i + .5) * D.dl / (moduly * 4)) for i in range(moduly * 4)]
    for i, x in enumerate(sr):
        if i % 2 == 0: zebro(x, 34, [(1, .02, 96), (1, .10, 118), (1, .90, 84), (2, 40, 60), (2, ost * .96, 22)] if det > 1 else [(1, .04, 110), (1, .92, 90), (2, ost * .9, 24)], PORCELANA_S, MASZYNA)
        elif det > 1: zebro(x, 13, [(1, .11, 30), (1, .14, 58), (1, .88, 50), (1, .93, 20)], MOSIADZ, MOSIADZ_C)
        else: zebro(x, 14, [(1, .12, 54), (1, .92, 40)], MOSIADZ, MOSIADZ_C)
    for d, h, r, m in ((.20, 44, 20, 'S'), (.245, 40, 13, 'M'), (.60, 40, 22, 'M'), (.655, 40, 16, 'S')) if det > 1 else ((.22, 40, 22, 'S'), (.62, 40, 24, 'M')): wzdluz(1, d, h, r, _mr(m), 6 if det > 1 else 3)
    if det > 1:
        pg = .455                                                              # pomost obsługi wzdłuż muru: podest, poręcz, lampy pod spodem
        for x0, x1 in zip(odc[:-1], odc[1:]):
            q = lambda x, dy, dz: p(x, 1, pg, 10) + A(0, dy, dz); czworo([q(x0, -6, 0), q(x1, -6, 0), q(x1, 44, 0), q(x0, 44, 0)], PLYTA_S); czworo([q(x1, 44, -9), q(x0, 44, -9), q(x0, 44, 0), q(x1, 44, 0)], PORCELANA_J); czworo([q(x0, 44, -9), q(x1, 44, -9), q(x1, -6, -20), q(x0, -6, -20)], MASZYNA_J)
            for w_ in ((x1, x0), (x0, x1)): czworo([q(w_[0], 42, 10), q(w_[1], 42, 10), q(w_[1], 42, 12.5), q(w_[0], 42, 12.5)], MOSIADZ_C)
        for i, x in enumerate(np.linspace(-H, H, moduly * 16, endpoint=False) + H / (moduly * 16)):
            o = p(x, 1, pg, 10); b.skrzynie([o + A(0, 42, 0)], (3, 3, 12), PORCELANA_J, 'z- z+')
            if i % 2: b.kw([[o + A(8, 26, -14.5), o + A(-8, 26, -14.5), o + A(-8, 14, -17), o + A(8, 14, -17)][::-1]], LAMPA)
    # krawędź: osłona linii światła
    if det > 1:
        pasek(1, 1 - 26 * k, 17, 9 * k, MOSIADZ); [czworo([p(x1, 1, 1 - 5 * k, 17), p(x0, 1, 1 - 5 * k, 17), p(x0, 1, 1 - 17 * k, 17), p(x1, 1, 1 - 17 * k, 17)], PORCELANA_J) for x0, x1 in zip(odc[:-1], odc[1:])]; pasek(2, 24, 14, 5, MOSIADZ)
        for i, x in enumerate(sr):
            u = 59 * (D.dl / (moduly * 946))
            for s in (-1, 1): plat(x + s * u - 9, x + s * u + 9, 2, ost * .52, 2, ost * .52 + 9, 15, LAMPA, False)        # lampki spodu
            if i % 2: plat(x + u - 26, x + u + 26, 1, .49, 1, .49 + 56 * k, 20, MOSIADZ); plat(x + u - 21, x + u + 21, 1, .49 + 5 * k, 1, .49 + 51 * k, 23, PORCELANA_S, False)
            else: plat(x + u - 30, x + u + 30, 1, .80, 1, .80 + 40 * k, 24, MASZYNA_J); [plat(x + u - 25, x + u + 25, 1, .80 + (6 + 9 * j) * k, 1, .80 + (10 + 9 * j) * k, 26, GRAFIT, False) for j in range(4)]
            if i % 2 == 0: [plat(x + u * .55 + 9 * j - 3, x + u * .55 + 9 * j + 3, 1, .715, 1, .775, 34, RURA_S) for j in range(6)]      # chłodnica z żeber
            else: [wzdl_skosu(x - u * .62 + 26 * j, .12, .45, 9, m_) for j, m_ in ((0, MOSIADZ), (1, RURA_S))]
            plat(x - u - 12, x - u + 12, 1, .33, 1, .33 + 10 * k, 17, LAMPA, False); plat(x + (34 if i % 2 == 0 else 13) + 4, x + (34 if i % 2 == 0 else 13) + 16, 0, 22, 0, 8, 48, LAMPA, False)
    linia()
    if waski or kon:                                                           # wąski mur: dolna warga poniżej krawędzi, aż do dna kadłuba
        for x0, x1 in zip(odc[:-1], odc[1:]):
            if kon and x0 < 0: continue
            if det > 1: plat(x0 + 3, x1 - 3, 3, 4, 3, 218, 12, MASZYNA)
            else: plat(x0, x1, 3, 4, 3, 218, 12, MASZYNA, False)
        if not kon:
            y0, z0 = p(0, 3, 226, 14)[1:]; przekroj(b, [(y0 + 16, z0 + 26), (y0 + 16, z0 - 30), (y0 - 6, z0 - 60), (p(0, 3, 236, 0)[1] - 50, z0 - 60)] if det > 1 else [(y0 + 16, z0 + 26), (y0 + 4, z0 - 60), (y0 - 60, z0 - 60)], -H, H, [MASZYNA_J, MOSIADZ, MASZYNA] if det > 1 else [MASZYNA_J, MASZYNA])
            if det > 1: [b.pudlo(x - 20, x + 20, p(0, 3, 120, 0)[1], p(0, 3, 120, 0)[1] + 62, z0 - 40, z0 + 150, PORCELANA_S, 'g-', 5) for x in sr[::2]]
    return b


def element(id_, det, odm=0):
    if id_ == 'gzyms': return gzyms(det)
    if id_ in ('pas-szeroki', 'pas-waski'): return pas(id_ == 'pas-waski', odm, det)
    if id_ == 'rama': return rama(det)
    if id_ == 'slup': return slup(det)
    if id_ == 'spod-szeroki': return spod(Dno(8900, wzgl=True), 1, det)
    if id_ == 'spod-waski': return spod(Dno(5500, wzgl=True), 1, det, waski=True)
    if id_ == 'spod-skos-a': return spod(Dno(10600, 8900), 1, det)
    if id_ == 'spod-skos-b': return spod(Dno(8900, 5500, 1892), 2, det, kon=True)
    raise KeyError(id_)


ELEMENTY = {'gzyms': 1, 'pas-szeroki': 2, 'pas-waski': 2, 'rama': 1, 'slup': 1, 'spod-szeroki': 1, 'spod-waski': 1, 'spod-skos-a': 1, 'spod-skos-b': 1}      # id → ile odmian
if __name__ == '__main__':
    for i, n in ELEMENTY.items():
        for o in range(n): print(i, o, [element(i, d, o).trojkaty() for d in (2, 1, 0)])
