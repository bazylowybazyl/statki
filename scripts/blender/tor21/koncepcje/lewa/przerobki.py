# PRZERÓBKI ISTNIEJĄCYCH CZĘŚCI pod tor główny, który przechodzi pod miastem A i pod Bramą na odkryty tor. Dzisiejsze części zostają w zestawie bez
# zmian; nowe mają własne nazwy, a `lewa.zamiany` i `lewa.zejscie` w tor21.json mówią, co czym zastąpić, gdy tunel działa.
#   tunel-tn-klapa           przęsło 153: otwór w stropie, którym platformy kolejki przy Bramie wyjeżdżają z toru głównego do kanału
#   szyb-boczny(-koniec)     obudowa szybu pasa +1550 (przęsła 157–159), który stoi w nawie tunelu; koniec z wrotami
#   zejscie-…-tn             przęsła 176–186: podpory opadającej szyny rozstawione na boki, bo dzisiejsze stoją w skrajni toru głównego
#   iglica-ramie             ramię obrotowe, które trzyma podniesioną iglicę; złożone leży wzdłuż toru
#   brama-srodek-otwarta     środek Bramy z otwartym portalem na −3600
#   platforma-aquila, -pancernik   gotowe platformy w zwykłym kierunku jazdy
import numpy as np
import tunel_tn as T
import struna_muszla as SM
from narz_lewa import *
from pylony import pylon_zejscia, ramie                                       # noqa: F401


# ── Strop z klapą ──
KLAPA = (-386.0, 814.0, 620.0)                       # x od, do i połowa szerokości otworu w układzie przęsła 153 (droga platform: `kolejkaToru.js`, os())
def wytnij_strop(q, x0, x1, y, h=560.0):
    """Usuwa z części wszystko wyżej niż `h` w prostokącie otworu, z równym cięciem na brzegach."""
    T3 = q[0].reshape(-1, 3, 3); m = (T3[:, :, 2].min(1) > h) & (T3[:, :, 0].max(1) > x0) & (T3[:, :, 0].min(1) < x1) & (T3[:, :, 1].max(1) > -y) & (T3[:, :, 1].min(1) < y); b = lambda k: tuple(None if t is None else t.reshape(-1, 3, t.shape[1])[k].reshape(-1, t.shape[1]) for t in q)
    zost, s = [b(~m)], b(m); zost.append(tnij(s, (1, 0, 0), x0)); s = tnij(s, (-1, 0, 0), -x0); zost.append(tnij(s, (-1, 0, 0), -x1)); s = tnij(s, (1, 0, 0), x1); zost += [tnij(s, (0, 1, 0), -y), tnij(s, (0, -1, 0), -y)]; return sklej([z for z in zost if len(z[0])])


def tunel_klapa():
    ws = T.peron(); x0, x1, y = KLAPA; ws['bryla'] = wytnij_strop(ws['bryla'], x0, x1, y); g = 893.0      # góra: spód dna kanału (−2705)
    # obramienie: porcelanowa rama ze złotą wstęgą, wyżej ściany krótkiego szybu; naroża ścięte
    c = 90.0; ob = lambda d: np.array([(x0 + d + c, -y + d), (x1 - d - c, -y + d), (x1 - d, -y + d + c), (x1 - d, y - d - c), (x1 - d - c, y - d), (x0 + d + c, y - d), (x0 + d, y - d - c), (x0 + d, -y + d + c)])
    pr = [(-76, 806, KOSC), (-76, 728, MOS), (-66, 720, PORC), (-16, 716, PORC), (-4, 722, MOS), (0, 728, GRA), (0, 736, ZLOTO), (0, 750, GRA), (0, 756, KOSC), (0, g - 26, MOS), (0, g - 20, PORC), (0, g, PORC)]; P = np.stack([np.column_stack([ob(d), np.full(8, h)]) for d, h, _ in pr], 1); s = np.array(((x0 + x1) / 2, 0.0, 700.0))
    siec_ku(P, lambda i, j: pr[j][2], lambda q: np.where((q[:, 2:3] < 730) & (q[:, 2:3] > 700), (0, 0, -1.0), np.column_stack([s[0] - q[:, 0], -q[:, 1], 0 * q[:, 0]]) * np.where(q[:, 2:3] < 806 * 1.0, np.where((np.abs(q[:, 1:2]) > y + 60) | (q[:, 0:1] < x0 - 60) | (q[:, 0:1] > x1 + 60), -1.0, 1.0), 1.0) / 500), zu=True, kat=20)
    for zx in (1, -1):                                                       # narożne lampy ostrzegawcze
        for zy in (1, -1): x_, y_ = (x1 if zx > 0 else x0) - zx * 40, zy * (y - 40); kostka(x_ - 13, x_ + 13, y_ - 13, y_ + 13, 706, 716, BURSZTYN, 0, True)
    ws['bryla'] = sklej([ws['bryla'], zbierz_bufor('rama klapy')]); return ws


# ── Obudowa szybu pasa +1550 ──
SY0, SY1, SG = 1198.0, 1902.0, 664.0                 # obrys obudowy [y od, do, wierzch]: 48 m na zewnątrz ścian szybu
def _przekroj_szybu():
    r = 96.0; a = np.linspace(0, math.pi / 2, 6); return np.concatenate([[(SY1, T.DNO)], np.column_stack([SY1 - r + r * np.cos(a), SG - r + r * np.sin(a)]), np.column_stack([SY0 + r - r * np.sin(a), SG - r + r * np.cos(a)]), [(SY0, T.DNO)]])


def _obudowa(x0, x1):
    Q = _przekroj_szybu(); xs = np.linspace(x0, x1, max(2, round((x1 - x0) / 236.5) + 1)); ku = lambda q: np.stack([0 * q[:, 0], q[:, 1] - 1550, q[:, 2] - 0], 1); siec_ku(wzdluz_x(Q, xs), lambda i, j: KOSC if j in (0, len(Q) - 2) else PORC if (i + j) % 5 else KOSC, ku, kat=30)
    for s, y in ((1, SY1), (-1, SY0)):
        F = bok(y, s); F.kostka(x0, x1, T.DNO, T.DNO + 40, 0, 22, KOSC, 6); F.kostka(x0, x1, T.DNO + 40, T.DNO + 46, 0, 14, MOS); F.kostka(x0, x1, -200, -190, 0, 9, MOS, 2); [kinkiet(F, x, -176, 1500, sz=8) for x in np.arange(x0 + 236.5, x1 - 60, 473.0)]; F.kostka(x0, x1, 330, 340, 0, 9, MOS, 2)
        n = max(1, round((x1 - x0) / 118.25)); r = np.random.default_rng(9 if s > 0 else 10)
        for i in range(n):
            a, b = x0 + (x1 - x0) * i / n, x0 + (x1 - x0) * (i + 1) / n; F.kostka(a + 3, b - 3, T.DNO + 60, -430, 0, 5, K((TECHN_J, KOSC, TECHN)[int(r.integers(3))], .95 + .1 * r.random()), 2); F.kostka(a + 3, b - 3, -424, -206, 0, 5, K((KOSC, TECHN_J, PORC)[int(r.integers(3))], .95 + .1 * r.random()), 2)
            if i % 4 == 2: [F.plyta([(a + 20, h), (b - 20, h), (b - 20, h + 34), (a + 20, h + 34)], 5.6, w.vent) for h in (-400, -352, -304, -256)]
        for yy, h, rr, m in ((24, 380, 13, MOS), (26, 420, 10, TYT)): rura_x(y + s * yy * .6, h, rr, m, (x0, x1), 7)
    for x in np.arange(x0 + 118.25, x1, 473.0):                              # wręgi obudowy
        N = obrys_n(Q, (1550, 0)) * -1; pierscien(Q, x, [(-20, 0, KOSC), (-20, 20, PORC), (-8, 28, MOS), (8, 28, PORC), (20, 20, KOSC), (20, 0, KOSC)], N=N)


def szyb_boczny(): _obudowa(-POL, POL); return zbierz_bufor('obudowa szybu')


def szyb_koniec():
    """Czoło szybu od strony miasta: x = 0 na końcu szybu; na zewnątrz śluza, od środka te same wrota, przed którymi zaczyna się pas +1550."""
    _obudowa(-90.0, 30.0); Q = _przekroj_szybu(); F = czolo(-90.0, -1); q = Q if np.cross(Q[1] - Q[0], Q[2] - Q[1]) > 0 else Q[::-1]; F.plyta(q, 0, KOSC); F.pas(Q, [(4, 0, PORC), (4, 14, PORC), (44, 20, MOS), (54, 12, ZLOTO), (62, 12, GRA), (66, 0, KOSC)], False, 20)
    for G_, x_ in ((F, None), (czolo(-60.0, 1), 1)):
        for s in (1, -1):
            a, b = sorted((1550 + s * 6, 1550 + s * 226)); G_.kostka(a, b, T.DNO + 10, 340, 0, 16, PORC, 6); [G_.kostka(a + 16, b - 16, T.DNO + 34 + i * 246, T.DNO + 250 + i * 246, 16, 22, TECHN_J, 4) for i in range(4)]; G_.kostka(*sorted((1550 + s * 1, 1550 + s * 6)), T.DNO + 10, 340, 4, 18, ZLOTO)
            G_.kostka(1550 + s * 130 - 40, 1550 + s * 130 + 40, 372, 390, 0, 16, BURSZTYN, 3)
        G_.kostka(1550 - 240, 1550 + 240, 344, 356, 0, 22, MOS, 3)
    D = czolo(-60.0, 1); D.plyta([(1250, T.DNO), (1850, T.DNO), (1850, 606), (1250, 606)], -.5, TECHN); return zbierz_bufor('koniec szybu')


# ── Podpory iglicy rozstawione na boki ──
Y_PYLONU, ZAPAS_RAMIENIA = 1085.0, 18.0
def z_ramienia(H, c, s):
    """Wysokość osi ramienia (od osi pasów) pod klingą na wysokości H: od kosmosu pod obuchem, od planety pod ostrzem."""
    return H + (szyny.brzeg('glowna', 470.0)[0] if s > 0 else szyny.brzeg('glowna', -400.0)[0]) / c - ZAPAS_RAMIENIA


RAMIONA = []                                         # [przęsło, x w przęśle, strona, z od osi pasów, pochylenie szyny] — do opisu
def widelki_rozstawione(x0, x):
    """Zamiast słupa na środku toru dwa pylony obok niego (|y| 1000…1170), z głowicą, w której obraca się ramię iglicy."""
    import zejscie_plan as Z
    from o_grzbiet_podstawa import z_wregi
    H, p = (float(q) for q in Z.h(x0 + x)); c = math.cos(p); n = int(math.floor((x0 + x) / Z.KROK)) + Z.N0
    for s in (1, -1):
        y = s * Y_PYLONU; z0 = z_wregi(y) + 8; zr = z_ramienia(H, c, s); nosi = zr > -440
        if nosi: RAMIONA.append([n, round(x, 1), s, round(zr, 2), round(p, 5)])
        z1 = max(zr + 64, z0 + 70) if nosi else z0 + 70
        pylon_zejscia(x, y, z0, z1, s)
        if nosi: w.drum(x, y, zr - 50, 66, 28, TYT, 14); w.drum(x, y, zr + 24, 66, 26, TYT, 14); kostka(x - 14, x + 14, y - s * 56, y - s * 60, zr + 30, zr + 42, BURSZTYN)
