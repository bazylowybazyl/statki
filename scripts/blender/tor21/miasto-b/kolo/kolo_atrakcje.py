# MIASTO B · park „Wielka Rafa”: wieża „Liliowiec”, karuzela „Ukwiał”, „Kołyska”, „Sznur Pereł”, Brama Fal, talerze „Perły”, pawilon-muszla.
# Części ruchome są osobno, z zerem na swojej osi: liliowiec_pierscien, ukwial_korona, kolyska_lupina, talerz_muszle (ruch: src/game/miastoB/park.js).
from kolo_narzedzia import *
import uklad as U
import park as K

H0 = K.H_PLACU
WODA_B, WODA_T = (.045, .52, .58, .52), (.02, .30, .38, .52)


def platek(S, st, kier, wys, szer, wych, skret=0.0, zew=PORC, wew=MUSZLA, linia=CIEPLE, gr=5.0, n=22, m=9, nerw=True):
    """Płatek muszli o grubości `gr`: wyrasta z `st`, rozszerza się i wychyla w stronę `kier`. Kształt jak w projekcie. → siatka wewnętrznego lica."""
    t = np.linspace(0, 1, n); v = np.linspace(-1, 1, m); w = szer * np.sin(PI * np.clip(t * .80 + .14, 0, 1)) ** .8 * (1 - .55 * t ** 6); w[-1] *= .25; o = wych * t ** 2.1; h = wys * (t - .06 * t ** 3); d = np.array([math.cos(kier), math.sin(kier)]); P = []
    for k in range(n): a = skret * t[k]; p = np.array([-math.sin(kier + a), math.cos(kier + a)]); cz = .34 * w[k] * v ** 2; P.append(np.column_stack([st[0] + d[0] * (o[k] - cz) + p[0] * v * w[k], st[1] + d[1] * (o[k] - cz) + p[1] * v * w[k], np.full(m, st[2] + h[k]) - .05 * w[k] * v ** 2]))
    P = np.stack(P); a, b = np.gradient(P, axis=0), np.gradient(P, axis=1); N = np.cross(a, b); N /= np.linalg.norm(N, axis=-1, keepdims=True); zn = np.sign((N[..., 0] * d[0] + N[..., 1] * d[1]).sum()); N = N * zn; g = np.broadcast_to((gr * (1 - .6 * t))[:, None], (n, m)); D = S.plat(P, g, wew, zew, linia, N=-N)                         # lico od strony osi, plecy odsunięte ku `kier`
    if S.q == 0:
        for j in (0, -1): S.rura((P[:, j] + D[:, j]) / 2, np.maximum(.34 * gr * (1 - .6 * t), .25), linia, 4, konce=False)
    if nerw and S.q < 2: j = m // 2; S.rura(D[:, j] + N[:, j] * gr * .12, np.linspace(gr * .46, gr * .16, n), ZLOTO, S.p(5, 3), konce=False)
    return P, N


# ═══ „Liliowiec” ═══
def liliowiec(S):
    """Wieża swobodnego spadku 900 m: trzy skręcone żebra, u góry korona dziesięciu płatków w dwóch rzędach. Pierścień z ludźmi osobno."""
    L = K.LILIOWIEC; H = L['h']; h = np.linspace(H0, H - 60, S.p(48, 16, 6)); q = (h - H0) / (H - 60 - H0); n = S.p(8, 4, 3)
    for i in range(3):
        f = i * TAU / 3 + q * 2.4; r = 24 + 26 * (1 - q) ** 3; k = np.stack([np.cos(f), np.sin(f), 0 * f], 1); L_ = np.column_stack([r * np.cos(f), r * np.sin(f), h]); S.rura(L_, (6.2 - 2.4 * q) * S.p(1, 1, 1.15), PORC, n); (S.rura(L_ + k * (6.0 - 2.2 * q)[:, None], S.p(1.4, 1.6), CIEPLE, S.p(4, 3)) if S.q < 2 else None)
    S.rura(np.column_stack([0 * h, 0 * h, h])[[0, -1]], 8.5, GRAFIT, S.p(12, 6, 4))
    if S.q < 2:
        for z in np.arange(H0 + 40, H - 160, S.p(23., 46.)): u = (z - H0) / (H - 60 - H0); f = np.arange(3) * TAU / 3 + u * 2.4; r = 24 + 26 * (1 - u) ** 3; S.rura(np.column_stack([r * np.cos(f), r * np.sin(f), 0 * f + z]), 1.5, ZLOTO, S.p(5, 3), petla=True)
    if S.q == 0:                                                                          # szyny pierścienia i trzon windy z oknami
        a = np.arange(3) * TAU / 3 + PI / 3; S.prety(np.column_stack([8.8 * np.cos(a), 8.8 * np.sin(a), 0 * a + H0 + 12]), np.column_stack([8.8 * np.cos(a), 8.8 * np.sin(a), 0 * a + H - 70]), 1.0, STAL, 4); z = np.arange(H0 + 60, H - 170, 46.); S.prety(np.column_stack([0 * z, 0 * z, z]), np.column_stack([0 * z, 0 * z, z + 5]), 9.2, KABINA, 12)
    for k, (ile, wys, wych, sz, d) in enumerate(((10, 150, 104, 30, 0), (10, 112, 60, 22, .314))):
        for i in range(ile if S.q < 2 or k == 0 else 0): f = i * TAU / ile + d; platek(S, (22 * math.cos(f), 22 * math.sin(f), H - 128 + 14 * k), f, wys, sz, wych, 0, PORC, (.62, .30, .20, 0) if k else MUSZLA, KORAL_S if k else CIEPLE, 3.2, S.p(13, 6, 4), S.p(7, 3, 3), nerw=S.q == 0)
    S.toczona([(10, H - 172, PORC), (30, H - 150, PORC), (38, H - 134, OKNA), (40, H - 122, KABINA), (40, H - 112, ZLOTO), (34, H - 104, PORC), (24, H - 96, KREM), (13, H - 88, KABINA), (12, H - 60, KABINA), (8, H - 20, KABINA), (4.5, H + 10, ZLOTO), (3, H + 26, ZLOTO), (.5, H + 60, None)] if S.q < 2 else [(12, H - 170, PORC), (39, H - 122, KABINA), (16, H - 90, KABINA), (.5, H + 60, None)], (0, 0, 0), S.p(36, 14, 6), wiek=False)
    S.toczona([(62, H0 - 6, KREM), (62, H0 + 5, PORC), (58, H0 + 8, CIEPLE), (57, H0 + 9, WODA_B), (30, H0 + 8.4, PORC), (30, H0 + 11, PORC), (27, H0 + 12, KREM), (12, H0 + 14, None)] if S.q < 2 else [(62, H0 - 4, PORC), (58, H0 + 8, CIEPLE), (56, H0 + 9, WODA_B), (10, H0 + 14, None)], (0, 0, 0), S.p(48, 20, 8), wiek=False)
    if S.q: return
    for i in range(3):                                                                     # wejścia: trzy mostki przez wodę z bramkami
        a = i * TAU / 3 + .5; k = np.array([math.cos(a), math.sin(a)]); S.pudla([(*(k * 45), H0 + 8)], (40, 9, 2.4), PORC, DREWNO_P, kat=a, spod=True); f = np.linspace(0, PI, 9); e = np.array([-k[1], k[0]]); S.rura(np.column_stack([np.outer(np.full(9, 63.), k) + np.outer(6.5 * np.cos(f), e), H0 + 6 + 13 * np.sin(f)]), 1.0, ZLOTO, 5)


def liliowiec_pierscien(S):
    r = K.LILIOWIEC['pierscien']; S.toczona([(r - 9, -5, GRAFIT), (r + 8, -5, PORC), (r + 12, -1, KORAL_S), (r + 12, 2, PORC), (r + 5, 2.5, KORAL), (r + 4, 8, PORC), (r - 6, 9, PORC), (r - 9, 2, GRAFIT), (r - 9, -5, None)] if S.q < 2 else [(r - 9, -5, PORC), (r + 8, -5, PORC), (r + 12, -1, KORAL_S), (r + 12, 2, KORAL), (r + 4, 8, PORC), (r - 6, 9, GRAFIT), (r - 9, -5, None)], (0, 0, 0), S.p(64, 28, 12), wiek=False)
    if S.q: return
    f = np.arange(70) * TAU / 70; L = los(2); p = lambda a, z: np.column_stack([(r + a) * np.cos(f), (r + a) * np.sin(f), 0 * f + z]); ub = np.array(UBRANIA, float)[L.integers(0, 6, 70)]; S.pudla(p(5.6, 2.4), (.7, 3.0, 5.2), KORAL, kat=f); S.pudla(p(7.4, 2.6), (1.6, 1.7, 1.9), ub, kat=f); S.pudla(p(7.3, 4.6), (1.1, 1.0, 1.3), SKORA, kat=f); S.rura(p(9.6, 4.6), .35, ZLOTO, 4, petla=True)
    a = np.arange(3) * TAU / 3 + PI / 3; S.prety(np.column_stack([10 * np.cos(a), 10 * np.sin(a), 0 * a + 2]), np.column_stack([(r - 7) * np.cos(a), (r - 7) * np.sin(a), 0 * a + 3]), 2.0, STAL, 5)


# ═══ „Ukwiał” ═══
def ukwial(S):
    """Trzon karuzeli Ø 80 m u stóp; korona z łańcuchami osobno."""
    H = K.UKWIAL['h']; S.toczona([(43, H0 - 6, KREM), (43, H0 + 1.6, CIEPLE), (42, H0 + 2.6, PORC), (30, H0 + 7, PORC), (21, H0 + 18, PORC), (14, H0 + 42, PORC), (11, H0 + 72, PORC), (9.4, H0 + 130, PORC), (8.8, H - 44, CIEPLE), (9.4, H - 38, PORC), (12, H - 30, ZLOTO), (12.6, H - 26, ZLOTO), (8, H - 24, PORC), (6, H + 20, None)] if S.q < 2 else [(43, H0 - 4, PORC), (42, H0 + 2.6, PORC), (21, H0 + 18, PORC), (12, H0 + 60, PORC), (9.4, H0 + 130, PORC), (9, H - 24, PORC)], (0, 0, 0), S.p(36, 14, 6), wiek=False)
    if S.q == 2: return
    for i in range(6): f = i * PI / 3; S.rura(np.array([(r * math.cos(f), r * math.sin(f), z) for r, z in ((31, H0 + 7.6), (22, H0 + 18.5), (15, H0 + 42), (11.8, H0 + 72), (10.2, H0 + 130), (9.6, H - 46))]), 1.0, CIEPLE, S.p(4, 3))
    if S.q: return
    f = np.arange(60) * TAU / 60; S.prety(np.column_stack([72 * np.cos(f), 72 * np.sin(f), 0 * f + H0]), np.column_stack([72 * np.cos(f), 72 * np.sin(f), 0 * f + H0 + 2.4]), .35, ZLOTO, 4); S.rura(np.column_stack([72 * np.cos(f), 72 * np.sin(f), 0 * f + H0 + 2.3]), .3, CIEPLE, 4, petla=True)
    a = np.arange(6) * TAU / 6 + .5; S.kepy(np.column_stack([36 * np.cos(a), 36 * np.sin(a), 0 * a + H0 + 4]), 4.4, ZIELEN, 1, 3)


def ukwial_korona(S):
    """Korona z 72 muszlami na łańcuchach, rozchylona jak w biegu (Ø 388 m). Zero na osi, z = 0 na wysokości korony."""
    Q = K.UKWIAL; a = K.ukwial_kat(); f = np.arange(S.p(48, 24, 12)) * TAU / S.p(48, 24, 12); n = len(f); pas = np.where((np.arange(n) // S.p(2, 1, 1) % 2 == 0)[:, None], np.array(KORAL), np.array(PORC)); pr = [(13, -22, PORC), (20, -14, KREM), (62, 0, PORC), (66, 3, CIEPLE), (66, 7, PORC), (60, 10, None), (42, 19, None), (24, 30, PORC), (12, 40, ZLOTO), (6, 52, ZLOTO), (1, 78, None)] if S.q < 2 else [(14, -20, PORC), (65, 2, CIEPLE), (65, 7, None), (20, 32, ZLOTO), (1, 78, None)]
    R_ = np.stack([np.column_stack([r * np.cos(f), r * np.sin(f), 0 * f + z]) for r, z, _ in pr]); C = np.stack([pas if c is None else np.tile(c, (n, 1)) for _, _, c in pr[:-1]]); S.bryla(R_, C)
    i = np.arange(72); f = i * TAU / 72; k = np.column_stack([np.cos(f), np.sin(f), 0 * f]); r1 = Q['promien'] - (i % 2) * 9 - 1.5; d = Q['lancuch'] * (1 - .22 * (i % 2)); A = k * r1[:, None] + (0, 0, 1.0); B = A + (k * math.sin(a) + np.array([0, 0, -math.cos(a)])) * d[:, None]; os_ = (B - A) / d[:, None]; bok = np.cross(os_, k); m = i % S.p(1, 1, 2) == 0
    for z in ((-1, 1) if S.q == 0 else (0,)): S.prety((A + bok * z * 1.6)[m], (B - os_ * 3 + bok * z * 1.6)[m], S.p(.24, .42, .9), PORC2, 3)
    kol = np.array([(KORAL, PORC, MIOD)[j % 3] for j in i], float); pf = [(.5, 3.2, PORC), (3.4, 1.4, None), (4.6, -1.2, BIALE), (4.7, -2.0, KREM), (3.0, -4.0, KREM), (.4, -4.6, None)] if S.q == 0 else [(.5, 3, None), (4.7 * S.p(1, 1.05, 1.7), -1.5, BIALE), (.5, -4.5, None)]
    e1 = bok; e2 = np.cross(os_, e1); w = np.arange(S.p(9, 3, 3)) * TAU / S.p(9, 3, 3)                                   # muszla przechyla się razem z łańcuchem
    for j in np.nonzero(m)[0]: S.bryla(np.stack([B[j] - os_[j] * z + r * (np.outer(np.cos(w), e1[j]) + np.outer(np.sin(w), e2[j])) for r, z, _ in pf]), np.array([kol[j] if c is None else c for *_, c in pf[:-1]], float))
    if S.q == 2: return
    q = np.arange(S.p(12, 6)) * TAU / S.p(12, 6)
    for g in q: S.rura(np.array([(12 * math.cos(g), 12 * math.sin(g), -34), (38 * math.cos(g), 38 * math.sin(g), -14), (61 * math.cos(g), 61 * math.sin(g), -1.6)]), [1.4, 1.2, .9], ZLOTO, S.p(5, 3))
    q = np.arange(S.p(24, 12)) * TAU / S.p(24, 12) + .06; S.prety(np.column_stack([21 * np.cos(q), 21 * np.sin(q), 0 * q - 14.4]), np.column_stack([61 * np.cos(q), 61 * np.sin(q), 0 * q - 1.1]), S.p(.6, .9), [KORAL_S if j % 2 else CIEPLE for j in range(len(q))], S.p(4, 3))
    if S.q == 0: q = np.arange(48) * TAU / 48; S.pudla(np.column_stack([67 * np.cos(q), 67 * np.sin(q), 0 * q + 3.6]), (1.6, 1.6, 1.8), BIALE, kat=q, spod=True)


# ═══ „Kołyska” ═══
def kolyska(S):
    """Cztery wygięte nogi i oś na h 300; zero na gruncie pod osią, x wzdłuż ruchu łupiny."""
    h = K.KOLYSKA['os'] - 0.0; e = np.linspace(0, 1, S.p(15, 9, 5)); n = S.p(9, 5, 3)
    for z in (-1, 1):
        for y in (-1, 1):
            L_ = np.column_stack([y * 118 * e ** 1.5, 34 * z + z * 10 * e, h - e * (h - H0)]); S.rura(L_, 4.2 + 3.2 * e, PORC, n)
            if S.q < 2: S.rura(L_ + np.outer(4.2 + 3.2 * e, [0, z, 0]), S.p(1.0, 1.2), KORAL_S, S.p(4, 3)); S.toczona([(13, H0 - 8, KREM), (13, H0 + 3, PORC), (12, H0 + 5, CIEPLE), (7.5, H0 + 12, None)], (L_[-1][0], L_[-1][1], 0), S.p(18, 8), wiek=False)
        if S.q < 2: S.prety([(-118 * .45, 34 * z + z * 6, h - .59 * (h - H0))], [(118 * .45, 34 * z + z * 6, h - .59 * (h - H0))], 2.0, PORC2, S.p(6, 3))
        if S.q < 2: f = np.arange(S.p(18, 8)) * TAU / S.p(18, 8); S.bryla(np.stack([np.column_stack([r * np.cos(f), 0 * f + z * y, h + r * np.sin(f)]) for r, y in ((9, 29.5), (10, 30.5), (10, 38), (7, 40), (3, 41.5))]), np.array([ZLOTO, PORC, ZLOTO, ZLOTO], float), (ZLOTO, ZLOTO))
    S.prety([(0, -41, h)], [(0, 41, h)], S.p(5.4, 5.4, 6), ZLOTO, S.p(12, 6, 3))
    S.slup(np.array([(-92, -26), (92, -26), (92, 26), (-92, 26)]), (H0 - 4, H0 + 1.4, H0 + 2.0), np.array([PORC, CIEPLE]), POSADZKA)
    if S.q: return
    f = np.linspace(0, PI, 9)
    for x in (-86, 86): S.rura(np.column_stack([0 * f + x, 12 * np.cos(f), H0 + 2 + 16 * np.sin(f)]), 1.2, ZLOTO, 5)


def kolyska_lupina(S):
    """Łupina 230 m na promieniu 232 m; zero na osi, w spoczynku wisi pod nią. Osobno dwie pary cięgien."""
    Q = K.KOLYSKA; R = Q['promien']; hw = Q['dl'] / 2 / R; m = S.p(29, 11, 6); F_ = np.linspace(-hw, hw, m); u = np.linspace(-1, 1, m); sz = 17 * np.sqrt(np.clip(1 - np.abs(u) ** 3.2, .015, 1)); wz = 20 * np.abs(u) ** 2.4; w = lambda f, r, y: np.stack([r * np.sin(f), y + 0 * f, -r * np.cos(f)], -1)
    LAWKI = (.42, .27, .22, 0.); pr = [(0, R + 8, PORC), (.55, R + 6, PORC), (.92, R, KORAL), (1.0, R - 6, BIALE), (.99, R - 7, PORC), (.96, R - 8, PORC), (.88, R - 7.5, KREM), (.84, R - 1, KREM if S.q == 0 else LAWKI), (0, R - (0 if S.q == 0 else 3), None)] if S.q < 2 else [(0, R + 8, PORC), (.92, R, KORAL), (1, R - 7, PORC), (.84, R - 5, LAWKI), (0, R - 3, None)]; pr = pr[:-1] + [(-y, r, c) for y, r, c in [(*a[:2], b[2]) for a, b in zip(pr[-1:0:-1], pr[-2::-1])]]
    S.bryla(np.stack([w(F_, r - wz * (.0 if r > R - 2 else .55), y * sz) for y, r, _ in pr], 1), np.broadcast_to(np.array([q[2] for q in pr], float), (m - 1, len(pr), 4)), (KORAL, KORAL))
    for z in (-1, 1):
        for f in (-hw * .62, hw * .62): S.rura(np.stack([np.array([0, z * 20, 0.]), w(np.array(f), R - 7, np.array(z * 13.))]), S.p(1.6, 1.8, 2.4), PORC, S.p(8, 4, 3), konce=False)
    if S.q: return
    for z in (-1, 1): S.prety([w(np.array(-hw * .62), R * .5, np.array(z * 16.5))], [w(np.array(hw * .62), R * .5, np.array(z * 16.5))], 1.0, ZLOTO, 6)
    L = los(4); f = np.linspace(-hw * .82, hw * .82, 30); wez = .74 * np.sqrt(np.clip(1 - np.abs(f / hw) ** 3.2, 0, 1))                                          # rzędy twarzą do środka: siedziska i ludzie
    for y in (-11, -5.5, 0, 5.5, 11):
        c = np.array(UBRANIA, float)[L.integers(0, 6, 30)]; y = y * wez / .74; S.prety(w(f, R - 1, y), w(f, R - 4.4, y), 1.25, c, 4, denka=True); S.prety(w(f, R - 4.4, y), w(f, R - 6.2, y), .8, SKORA, 4, denka=True)
    for q, s in zip(f[::2], wez[::2] / .74 * 13.0): S.prety([w(np.array(q + .009), R - 2, np.array(-s))], [w(np.array(q + .009), R - 2, np.array(s))], 1.1, KORAL, 4, denka=True)
    S.toczona([(9, -8, ZLOTO), (9, 8, None)], (0, 0, 0), 14) if False else None


# ═══ „Sznur Pereł” ═══
def sznur(S):
    """Siedem kul widokowych na wygiętym maszcie 760 m; zero w stopie masztu na lustrze (z = h)."""
    Q = K.SZNUR; u = np.linspace(0, 1, S.p(32, 13, 6)); P = K.sznur_punkt(u); c = P[0].copy(); c[2] = 0; P = P - c; S.rura(P, (8.5 - 6.2 * u ** .8) * S.p(1, 1, 1.1), PORC, S.p(12, 6, 3)); _st = [(38, 6, BETON), (38, 17, PORC), (36, 19, TURKUS), (36, 21.5, PORC), (24, 27, PORC), (17, 42, PORC), (15, 60, None)] if S.q < 2 else [(38, 6, PORC), (36, 20, TURKUS), (15, 60, None)]; S.toczona(_st, (0, 0, 0), S.p(26, 12, 6), wiek=False)
    S.toczona([(58, 8, PORC), (58, 17, TURKUS), (56, 19, PORC), (55, 19.4, POSADZKA), (36, 20, None)] if S.q < 2 else [(58, 8, PORC), (56, 18, TURKUS), (36, 20, None)], (0, 0, 0), S.p(44, 18, 8), wiek=False)
    for i in range(Q['kul']):
        f = .24 + .76 * i / (Q['kul'] - 1); p = K.sznur_punkt(f) - c; r = 33 - 2.6 * i; e = np.linspace(-PI / 2, PI / 2, 15); pas = [PORC, PORC, KABINA, OKNA, KABINA, KABINA, OKNA, OKNA, KABINA, KABINA, OKNA, KABINA, PORC, ZLOTO, ZLOTO]; j = S.p(tuple(range(15)), (0, 2, 3, 4, 6, 8, 10, 11, 12, 14), (0, 2, 4, 6, 8, 12, 14)); e = e[list(j)]; pas = [pas[q] for q in j]
        S.toczona([(max(r * math.cos(q), .3), r * math.sin(q), pas[j]) for j, q in enumerate(e)], tuple(p), S.p(24, 9, 5), wiek=False)
        if S.q == 2: continue
        g = np.arange(S.p(32, 12)) * TAU / S.p(32, 12); S.toczona([(r - 2, -1.6, PORC), (r + 5.5, -1.2, CIEPLE), (r + 6, .4, PORC), (r + 5.4, 1.4, POSADZKA), (r - 2, 1.4, None)], tuple(p), S.p(32, 12), wiek=False)                       # pokład widokowy dookoła kuli
        if S.q == 0: S.rura(np.column_stack([p[0] + (r + 5.4) * np.cos(g), p[1] + (r + 5.4) * np.sin(g), 0 * g + p[2] + 3.4]), .3, ZLOTO, 4, petla=True); a = np.arange(12) * TAU / 12; [S.rura(np.stack([p + (r + .4) * np.array([math.cos(q) * math.cos(b), math.cos(q) * math.sin(b), math.sin(q)]) for q in (-.9, -.45, 0, .45, .9)]), .55, PORC, 4, konce=False) for b in a]
    a = np.array(U.biegun_parku(K.R0 + 150, -79.0)); d = np.array([c[0], c[1]]) - a; l = float(np.linalg.norm(d)); d /= l; k = math.atan2(d[1], d[0]); s = a - c[:2] + d * (l - 50 - 20) / 2                                     # kładka z wyspy
    S.pudla([(s[0], s[1], 18.6)], (l - 30, 18, 2.4), PORC, POSADZKA, kat=k, spod=True)
    if S.q < 2:
        p = np.array([-d[1], d[0]])
        for z in (-1, 1): S.pudla([(*(s + p * z * 8.6), 21)], (l - 30, .8, 1.5), CIEPLE, kat=k)
        for q in np.arange(-l / 2 + 40, l / 2 - 20, 60): S.pudla([(*(s + d * q), 4)], (5, 11, 15), PORC2, kat=k)


# ═══ Brama Fal ═══
MUSZLE = ((-1, 250, 50), (1, 190, 41))
def _st(z): return np.array([z * 68.0, 0.0, H0 + 2])


def brama(S):
    """Dwie połówki muszli po bokach alei; wnętrza są ekranami i patrzą na plażę oraz kanał. Zero w osi alei."""
    for z, wys, s in MUSZLE:
        x = z * 68; S.toczona([(56, H0 - 10, KREM), (56, H0 - 1, PORC), (55, H0 + 1.6, CIEPLE), (54, H0 + 2.6, PORC), (52, H0 + 4, POSADZKA), (30, H0 + 5, KREM)], (x, 0, 0), S.p(44, 18, 8)) if S.q < 2 else S.toczona([(56, H0 - 8, PORC), (54, H0 + 3, KREM)], (x, 0, 0), 8)
        platek(S, _st(z), math.radians(90 - z * 47), wys, s, 62, z * .16, PORC, GRAFIT, CIEPLE, 6.0, S.p(44, 14, 6), S.p(17, 7, 3))
        for i, (w, q) in enumerate(((.55, 24), (.36, 40))): platek(S, (x + z * q * .9, 14 + 10 * i, H0 + 2), math.radians(90 - z * (62 + 14 * i)), wys * w, s * .62, 44, z * .16, PORC, MACICA, CIEPLE, 4.0, S.p(24, 9, 5), S.p(11, 5, 3))
        if S.q: continue
        # Żebra na plecach muszli, zbiegają się ku stopie; donice i ławki na cokole.
        P, N = _lico(z, wys, s, 25, 9)
        for j in (1, 2, 3, 5, 6, 7): S.rura(P[1:-1, j] + N[1:-1, j] * (6.0 * (1 - .6 * np.linspace(0, 1, 25)[1:-1]) + .4)[:, None], np.linspace(1.5, .5, 23), PORC2, 4, konce=False)
        a = np.linspace(0, TAU, 9)[:-1] + .2; S.kepy(np.column_stack([x + 45 * np.cos(a), 45 * np.sin(a), 0 * a + H0 + 4.4]), 4.6, ZIELEN, 1.0, 5 + z); S.pudla(np.column_stack([x + 49.5 * np.cos(a + .39), 49.5 * np.sin(a + .39), 0 * a + H0 + 4]), (2.2, 9, 1.5), DREWNO_P, kat=a + .39)
    if S.q == 2: return
    f = np.linspace(-.05, PI + .05, S.p(25, 9))                                              # niski złoty łuk bramek między muszlami
    for y, r in ((-6, 1.5), (6, 1.5)): S.rura(np.column_stack([26 * np.cos(f), 0 * f + y, H0 + 1 + 17 * np.sin(f)]), r, ZLOTO, S.p(6, 3))
    if S.q == 0: S.prety(np.column_stack([26 * np.cos(f[1:-1:2]), 0 * f[1:-1:2] - 6, H0 + 1 + 17 * np.sin(f[1:-1:2])]), np.column_stack([26 * np.cos(f[1:-1:2]), 0 * f[1:-1:2] + 6, H0 + 1 + 17 * np.sin(f[1:-1:2])]), .7, CIEPLE, 4, denka=True); S.pudla([(x, 0, H0 + .4) for x in (-15, -9, -3, 3, 9, 15)], (.9, 9, 2.6), PORC, CYJAN)


MACICA = (.60, .50, .455, 0.)
def _lico(z, wys, s, n, m, wych=62, skret=None):
    S = Siatka(2); return platek(S, _st(z), math.radians(90 - z * 47), wys, s, wych, z * .16, n=n, m=m, nerw=False)


def ekrany_bramy():
    W = []
    for z, wys, s in MUSZLE:
        P, N = _lico(z, wys, s, 45, 17); P = P[1:-1, 1:-1] - N[1:-1, 1:-1] * .5; t = np.linspace(0, 1, 45)[1:-1]; Q = np.swapaxes(P, 0, 1); kier = math.radians(90 - z * 47); p = np.array([-math.sin(kier), math.cos(kier)]); na = -np.array([math.cos(kier), math.sin(kier), 0.]); v = np.linspace(-1, 1, 17)[1:-1]
        prawo = np.array([-na[1], na[0]]) * -1.0                                              # patrzy się przeciwnie do normalnej; w planie prawo = (−d_g, d_x) dla kierunku patrzenia d
        k = np.array([-(-na[1]), (-na[0])]); 
        if p @ k < 0: Q = Q[::-1]
        W.append((f'Ekran Brama Fal {"wyższa" if z < 0 else "niższa"}', arkusz(Q, v * s, t, na)))
    return W


# ═══ „Perły” i pawilon ═══
def talerz(S):
    """Talerz Ø 92 m dla dzieci (skala 0,78–1): brzeg z ławką i światłem, płytka woda, perła pośrodku."""
    r = 46.0; S.toczona([(r + 8, -6, KREM), (r + 8, 2, PORC), (r + 7.4, 3.2, PORC), (r + 5, 3.4, CIEPLE), (r + 4.4, 4.0, WODA_T), (r * .30, 4.0, PORC), (r * .29, 6.4, PORC), (r * .26, 8, PORC)] if S.q < 2 else [(r + 8, -4, PORC), (r + 8, 2, PORC), (r + 5, 3.4, CIEPLE), (r + 4, 4, WODA_T), (r * .28, 6, PORC)], (0, 0, 0), S.p(56, 22, 9))
    e = np.linspace(.05, PI - .05, S.p(11, 6, 4)); S.toczona([(r * .22 * math.sin(q), 9 + r * .22 * (1 - math.cos(q)), (.95, .82, .68, .61)) for q in e], (0, 0, 0), S.p(22, 9, 5), wiek=False)
    if S.q: return
    f = np.arange(20) * TAU / 20; S.prety(np.column_stack([(r + 7) * np.cos(f), (r + 7) * np.sin(f), 0 * f + 3]), np.column_stack([(r + 7) * np.cos(f), (r + 7) * np.sin(f), 0 * f + 7.5]), .4, PORC, 4); S.rura(np.column_stack([(r + 7) * np.cos(f), (r + 7) * np.sin(f), 0 * f + 7.6]), .45, BIALE, 4, petla=True)


def talerz_muszle(S):
    """Dziewięć muszelek z oparciami-płatkami, krąży razem dookoła perły."""
    r = 46.0
    for i in range(9):
        f = i * TAU / 9; c = (r * .68 * math.cos(f), r * .68 * math.sin(f), 5.0); k = (KORAL, PORC, MIOD)[i % 3]; S.toczona([(r * .05, -1.4, PORC), (r * .16, 1.5, k), (r * .185, 6, BIALE), (r * .18, 6.6, KREM), (r * .13, 3, KREM)] if S.q < 2 else [(r * .1, -1, k), (r * .185, 6, BIALE), (r * .1, 5, KREM)], c, S.p(14, 7, 4)); platek(S, (c[0] + r * .12 * math.cos(f), c[1] + r * .12 * math.sin(f), c[2] + 4), f, r * .30, r * .15, r * .05, 0, k, k, CIEPLE2, 1.0, S.p(8, 4, 3), S.p(5, 3, 2), nerw=False)
        if S.q == 0: L = los(i, 5); a = np.arange(4) * TAU / 4 + .5; q = np.column_stack([c[0] + r * .10 * np.cos(a), c[1] + r * .10 * np.sin(a), 0 * a + c[2] + 3]); S.pudla(q, (1.5, 1.5, 2.2), np.array(UBRANIA, float)[L.integers(0, 6, 4)]); S.pudla(q + (0, 0, 2.3), (1, 1, 1.2), SKORA)


def pawilon(S):
    """Pawilon-muszla Ø 48 m: siedem żeber, pod dachem jasne wnętrze z ladą, przed nim stoliki. Lico ku +Y."""
    n = S.p(15, 7, 5); m = S.p(6, 4, 3); f = np.linspace(-.12 * PI, 1.12 * PI, n * 2 - 1); r = np.linspace(.04, 1, m); k = np.arange(len(f)) % 2; P = np.stack([np.stack([22 * q * np.cos(f) * (1 + .07 * k), 24 * q * np.sin(f) * (1 + .07 * k) - 6, 5.5 + 11 * (1 - q ** 2.2) + 1.6 * k * q], 1) for q in r]); S.plat(P, 1.0, PORC, KABINA, CIEPLE, N=np.broadcast_to([0, 0, 1.], P.shape))
    S.slup(okrag(24, S.p(28, 12, 6)), (-2, .5), PORC2, POSADZKA); S.slup(okrag(14, S.p(16, 8, 5)) + (0, -3), (0, 5.8), KABINA)
    if S.q == 2: return
    for a in np.linspace(.05, PI - .05, S.p(7, 5)): S.rura(np.array([(19 * math.cos(a), 21 * math.sin(a) - 6, 0), (20 * math.cos(a), 22 * math.sin(a) - 6, 6.2)]), .5, ZLOTO, S.p(5, 3), konce=False)
    if S.q: return
    for i in range(10): a = i * .63; S.toczona([(.18, .4, PORC), (.18, 2.5, (KORAL, PORC, TURK, MIOD)[i % 4]), (2.1, 2.5, (KORAL, PORC, TURK, MIOD)[i % 4]), (.2, 3.5, None)], (20.6 * math.cos(a), 20.6 * math.sin(a), 0), 6, wiek=False)
    S.rura(np.array([(0, -6, 16.4), (0, -6, 20), (0, -6, 23)]), [1.0, .5, .1], ZLOTO, 5)


TURK = (.045, .30, .33, 0.)


def rozstaw():
    import kolo_ruch as RU
    from bryly_parku_miejsca import pawilony
    L, Q, Z, N = K.LILIOWIEC, K.UKWIAL, K.KOLYSKA, K.SZNUR; s0 = K.sznur_punkt(0.0); W = dict(liliowiec=[(L['x'], L['g'], 0, 0, 1, 0)], ukwial=[(Q['x'], Q['g'], 0, 0, 1, 0)], kolyska=[(Z['x'], Z['g'], 0, Z['kurs'], 1, 0)], sznur=[(s0[0], s0[1], 0, 0, 1, 0)], brama_fal=[(K.X_BRAMY, K.G_BRAMY, 0, 0, 1, 0)], talerz=[(x, g, H0, 0, r / 46.0, i) for i, (x, g, r) in enumerate(K.PERLY)], pawilon_parku=pawilony())
    for k in ('liliowiec_pierscien', 'ukwial_korona', 'kolyska_lupina', 'talerz_muszle'): W[k] = RU.miejsca(k, 0.0)
    return W


def czesci():
    r = lambda id: dict(rodzaj='modul', modul='src/game/miastoB/park.js', id=id); o = lambda n, b, **k: dict(nazwa=n, budzet=b, **k)
    return dict(liliowiec=czesc(liliowiec, o('Wieża „Liliowiec”', 40000, jedyny=True, progi=(2800, 9000, 90000))), liliowiec_pierscien=czesc(liliowiec_pierscien, o('Pierścień „Liliowca”', 6000, progi=(1300, 7000, 90000), ruch=r('liliowiec_pierscien'))), ukwial=czesc(ukwial, o('Karuzela „Ukwiał”: trzon', 6000, progi=(1400, 7000, 90000))), ukwial_korona=czesc(ukwial_korona, o('Karuzela „Ukwiał”: korona', 14000, progi=(1600, 7000, 90000), ruch=r('ukwial_korona'))),
                kolyska=czesc(kolyska, o('„Kołyska”: nogi', 6000, progi=(2400, 9000, 90000))), kolyska_lupina=czesc(kolyska_lupina, o('„Kołyska”: łupina', 9000, progi=(1600, 7000, 90000), ruch=r('kolyska_lupina'))), sznur=czesc(sznur, o('„Sznur Pereł”', 15000, progi=(2400, 9000, 90000))), brama_fal=czesc(brama, o('Brama Fal', 40000, jedyny=True, progi=(2000, 8000, 90000)), ekrany=ekrany_bramy()), talerz=czesc(talerz, o('Talerz „Perły”', 3000, progi=(1300, 5000, 90000))), talerz_muszle=czesc(talerz_muszle, o('Talerz „Perły”: muszle', 5000, progi=(1300, 5000, 90000), ruch=r('talerz_muszle'))), pawilon_parku=czesc(pawilon, o('Pawilon parku', 1500, progi=(1100, 4000, 90000))))
