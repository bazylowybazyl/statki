# MIASTO B · Koło Fortuny: obręcz, siodła, dom zdawczy gondoli, kołyska dolnego łuku, gondole.
# Układ lokalny obręczy: x — oś obrotu (kierunek osi miasta), y — w poprzek ku ścianie, z — góra, zero w środku Koła. Egzemplarz obrócony o U.OS.
from kolo_narzedzia import *
import uklad as U

R, HS = U.KOLO['r'], U.KOLO['h']
R_GOND = R - 232.0                                  # droga gondoli
H_ZMIANY = -110.0                                   # tu, w domu zdawczym, kabina mieszkalna ustępuje towarowej
GONDOLE_PARAMI = False                              # True, gdy zestaw chowa egzemplarze `obreg` poza zakresem `powyzej` / `ponizej`
FI_ZMIANY = math.asin((H_ZMIANY - HS) / R_GOND)


def pk(fi, r, u): fi, r, u = np.broadcast_arrays(np.asarray(fi, float), np.asarray(r, float), np.asarray(u, float)); return np.stack([u, r * np.cos(fi), r * np.sin(fi)], -1)


# Połowa przekroju: (promień względem obręczy, odległość od płaszczyzny Koła, barwa u góry, barwa dolnego łuku) — barwa pasma do następnego punktu.
_P = lambda k: barwa(PORC, k)
PROFIL = ((115, 0, OKNA, SMOLA), (115, 30, ZLOTO, RDZA2), (108, 36, POSADZKA, RDZA2), (108, 56, PORC, RDZA), (114, 58, PORC, RDZA), (114, 66, PORC, RDZA), (112, 97, PORC, RDZA), (107.5, 104.5, CIEPLE, barwa(POMAR, .55)), (103, 110, PORC, RDZA), (93, 122, OKNA, RDZA2), (81, 128, PORC, RDZA), (77, 131, ZLOTO, RDZA2), (69, 131, ZLOTO, RDZA2), (66, 119, GRAFIT, None),
          (-50, 119, ZLOTO, RDZA2), (-53, 131, ZLOTO, RDZA2), (-60, 131, PORC, RDZA), (-66, 129, OKNA, RDZA2), (-78, 124.5, PORC, RDZA), (-86, 119, PORC, RDZA), (-101, 94, PORC, RDZA), (-102, 58, CIEPLE, barwa(POMAR, .60)), (-93, 53, GRAFIT, SMOLA), (-88, 50, GRAFIT, SMOLA), (-88, 0, None, None))
PROFIL1 = tuple(PROFIL[i] for i in (0, 1, 3, 6, 7, 8, 9, 10, 11, 13, 14, 16, 17, 18, 20, 21, 22, 24))
PROFIL2 = ((113, 0, KREM, SMOLA), (112, 98, PORC, RDZA), (107.5, 104.5, CIEPLE, barwa(POMAR, .55)), (103, 110, PORC, RDZA), (69, 131, GRAFIT, None), (-53, 131, PORC, RDZA), (-101, 92, PORC, RDZA), (-101, 58, CIEPLE, barwa(POMAR, .6)), (-91, 53, GRAFIT, SMOLA), (-91, 0, None, None))
NEON = los(7).random(288)


def na_dole(fi): return HS + R * np.sin(fi) < -50


def zgaszony(fi):
    """Pola dawnego ekranu na dolnym łuku: ciemne, a między nimi pojedyncze neony (te same co w projekcie)."""
    q = NEON[np.floor((np.asarray(fi) % TAU) / TAU * 288 + 1e-6).astype(int) % 288]; return np.where((q > .90)[..., None], (.62, .034, .235, .81), np.where((q > .80)[..., None], (.55, .19, .034, .81), SMOLA))


def podzial(krok):
    """Kąty odcinków dalszych poziomów: co najwyżej `krok` stopni, a na dolnym łuku dokładnie na brzegach neonów, żeby żaden nie zniknął."""
    k = np.arange(288); d = na_dole((k + .5) * TAU / 288); r = np.where(d, (NEON > .80).astype(int) + (NEON > .90), -1); b = [i * 1.25 for i in range(288) if r[i] != r[i - 1]]; W = []
    for a, c in zip(b, b[1:] + [b[0] + 360]): n = max(1, math.ceil((c - a) / krok - 1e-6)); W += [a + (c - a) * i / n for i in range(n)]
    return np.radians(np.array(W))


def obrecz(S):
    pr = S.p(PROFIL, PROFIL1, PROFIL2); m0 = np.radians(5.0)
    if S.q == 0: mod = np.array([0, .16, 1.25, 2.5, 3.75]); fi = (np.arange(72)[:, None] * 5.0 + mod - .08).ravel(); fuga = np.tile([1, 0, 0, 0, 0], 72) > 0; fi = np.radians(fi)
    else: fi = podzial(S.p(0, 3.5, 10.6)); fuga = np.zeros(len(fi), bool)
    n = len(fi); sr = (fi + np.roll(fi, -1) + (np.roll(fi, -1) < fi) * TAU) / 2; dol = na_dole(sr); L = los(31); ton = 1 + L.uniform(-.045, .045, n) * (S.q == 0); lat = L.random(n)
    pp = list(pr) + [(r, -u, g, d) for r, u, g, d in pr[-2:0:-1]]; m = len(pp); pas = [(q[2], q[3]) for q in pr[:-1]]; pas = pas + pas[::-1]                         # pasma drugiej połowy w odwrotnej kolejności
    R_ = np.stack([pk(fi, R + q[0], q[1]) for q in pp], 1); C = np.zeros((n, m, 4)); zg = zgaszony(sr)
    for j, (g, d) in enumerate(pas):
        d_ = zg if d is None else np.broadcast_to(np.asarray(d, float), (n, 4)); g_ = np.asarray(g, float); c = np.where(dol[:, None], d_, g_)
        if g in (PORC,): c = c * np.column_stack([ton, ton, ton, np.ones(n)]); c = np.where((fuga & ~dol)[:, None], np.array(CIEN_P), c)
        if d is RDZA: c = np.where((dol & (lat > .72))[:, None], np.array(RDZA2), c); c = np.where((dol & fuga)[:, None], np.array(SMOLA), c)
        C[:, j] = c
    S.bryla(R_, C, petla=True)
    if S.q == 2: return
    # Żebra: rytm co 10°, widać go z 6 km; na górze mosiądz, na dole rdza. Obejmują koronę i osobno spód.
    k = np.radians(np.arange(36) * 10 + 5.0)
    for z in (-1, 1):
        for sek in (((117, 60), (118, 98), (108, 110), (95, 126), (82, 134), (70, 135)), ((-54, 135), (-68, 134), (-88, 122), (-105, 95), (-106, 60))):
            sek = sek if S.q == 0 else (sek[0], sek[len(sek) // 2], sek[-1])
            for f in k:
                w = (.0042 if S.q == 0 else .005); c = RDZA2 if na_dole(f) else MOSIADZ
                r = np.stack([np.stack([pk(f - w, R + a, z * u), pk(f + w, R + a, z * u), pk(f + w * .8, R + a * .93 - (3 if a > 0 else -3), z * (u - 9)), pk(f - w * .8, R + a * .93 - (3 if a > 0 else -3), z * (u - 9))]) for a, u in sek]); S.bryla(r, c)
    if S.q: return
    # Szyny gondoli w wewnętrznym rowku i podkłady.
    f = np.arange(180) * TAU / 180
    for z in (-1, 1): S.bryla(np.stack([pk(f, R + a, z * u) for a, u in ((-94, 24), (-94, 34), (-86, 34), (-86, 24))], 1), STAL, petla=True)
    f = np.arange(144) * TAU / 144; S.prety(pk(f, R - 90.5, -48), pk(f, R - 90.5, 48), 1.8, STAL, 4)
    # Podziały ekranu: smukłe pionowe listwy co 10°, w osi żeber.
    for z in (-1, 1): S.prety(pk(k, R - 51, z * 124.6), pk(k, R + 67, z * 124.6), .9, [RDZA2 if na_dole(q) else MOSIADZ for q in k], 4)
    # Dolny łuk obrosły: rury, galeryjki z lampkami, kasetony.
    d0, d1 = PI - math.asin((-80 - HS) / R), TAU + math.asin((-80 - HS) / R); f = np.linspace(d0, d1, 70)
    for z in (-1, 1):
        for a, u, r, c in ((-70, 137, 3.4, RDZA), (-79, 134, 2.4, MORSKA), (88, 134, 3.0, RDZA2)): S.rura(pk(f, R + a, z * u), r, c, 6)
        S.bryla(np.stack([pk(f, R + a, z * u) for a, u in ((-95, 108), (-95, 122), (-93, 122), (-93, 108))], 1), RDZA2)
        L = los(3, z + 1); q = np.sort(L.uniform(d0 + .06, d1 - .06, 46)); S.prety(pk(q, R - 93, z * 121), pk(q, R - 93 + L.uniform(5, 12, 46), z * 121), .8, [(ROZ, POMAR, CYJAN, CIEPLE)[i] for i in L.integers(0, 4, 46)], 4)
        q = np.sort(L.uniform(d0 + .05, d1 - .05, 30))
        for e in q: w, a, b = L.uniform(.004, .012), L.uniform(70, 84), L.uniform(3, 9); S.bryla(np.stack([np.stack([pk(e - w, R + a, z * x), pk(e + w, R + a, z * x), pk(e + w, R + a + 13, z * (x - 4)), pk(e - w, R + a + 13, z * (x - 4))]) for x in (122, 131 + b)]), (RDZA, MORSKA, BETON, RDZA2)[int(L.integers(0, 4))])
    # Korona: donice i zieleń na promenadzie, tam gdzie łuk jest płaski; czerwone światła przeszkodowe.
    q = np.radians(np.arange(52, 128.1, 1.15)); u = np.where(np.arange(len(q)) % 2, 46., 48.)
    for z in (-1, 1): S.pudla(pk(q, R + 107.6, z * u), (6.5, 14, 1.8), PORC, ZIELEN); S.kepy(pk(q, R + 109, z * u), 4.6, ZIELEN, .8, 5)


ZAKRES_EKRANU = (math.asin((-50 - HS) / R), PI - math.asin((-50 - HS) / R))


def ekrany():
    W = []; a, b = ZAKRES_EKRANU; n = 217
    for z, nazwa in ((-1, 'Ekran Koło od przylotu'), (1, 'Ekran Koło od palmy')):
        fi = np.linspace(b, a, n) if z < 0 else np.linspace(a, b, n); W.append((nazwa, arkusz(np.stack([pk(fi, R + r, z * 122.) for r in (-49.5, 8, 65.5)], 1), (np.linspace(-.5, .5, n)) * (b - a) * (R + 8), [0, .5, 1], (z * 1., 0, 0))))
    return W


# ═══ Gondole ═══
def superelipsa(a, b, n, p=2.6, od=0.0): f = np.arange(n) * TAU / n + od; c, s = np.cos(f), np.sin(f); return np.stack([a * np.sign(c) * np.abs(c) ** (2 / p), b * np.sign(s) * np.abs(s) ** (2 / p)], 1)


def gondola(S, towar=False):
    """Kabina 184 × 138 × 142 m, zero w punkcie zawieszenia drogi (55 m nad dnem). Mieszkalna: cztery tarasy z okapami, ogród i basen na dachu, sala widokowa w dnie.
    Towarowa: ta sama bryła w rdzy, zamiast tarasów burty z bramami i kontenery."""
    n = S.p(48, 18, 8); K = superelipsa(1.15, .86, n, 2.15); P0, P1 = (RDZA, RDZA2 if S.q == 0 else (.150, .080, .050, 0.)) if towar else (PORC, PORC2); lin = barwa(CZERWONY, .75) if towar else CIEPLE
    def r(p):
        C = np.repeat(np.array([c for *_, c in p[:-1]], float)[:, None], n, 1)
        S.bryla(np.stack([np.column_stack([K * a, np.full(n, z - 55.)]) for a, z, _ in p]), C, (p[0][2], p[-1][2]))
    if S.q == 1 and towar:
        for i in range(4): k = i * PI / 2 + .4; S.pudla([(1.15 * 80 * math.cos(k), .86 * 80 * math.sin(k), -12)], (9, 32, 27), SMOLA, kat=k)
    if S.q == 2: r([(18, 0, P0), (62, 14, P0), (79, 36, lin), (81, 41, P1 if towar else OKNA), (80, 53, P0), (81, 60, P1 if towar else OKNA), (80, 72, P0), (78, 83, P0), (70, 97, P0), (34, 112, P0), (14, 130, P0), (13, 142, P0)]); return
    p = [(16, 0, KABINA if not towar else P1), (24, 1.5, P1), (44, 7, OKNA if not towar else P0), (60, 13, P0), (70, 22, P1), (78, 33, P0), (80, 36, lin), (81.5, 38, P0)]
    z = 40.0; ile = 4
    for i in range(ile):
        a = 77 - .9 * i ** 1.7
        if S.q == 0: p += [(a, z, OKNA if not towar else P1), (a, z + 7.4, CIEPLE2 if not towar else P1), (a + 4.4, z + 7.8, P0), (a + 5.2, z + 8.8, P0), (a + 4.6, z + 10.8, P0), (a + 3.6, z + 10.8, POSADZKA if not towar else P1), (a + 3.4, z + 9.9, POSADZKA if not towar else P1)]
        else: p += [(a, z, OKNA if not towar else P1), (a, z + 7.6, P0), (a + 5, z + 8.6, P0)]
        z += 10.9 if S.q == 0 else 10.9
    p += [(72, z, P0), (70, z + 3, P0), (66, z + 3.2, ZIELEN if not towar else P1), (50, z + 5, ZIELEN if not towar else P1), (48, z + 6, P0), (40, z + 14, OKNA), (38, z + 20, P0), (30, z + 25, P0), (17, z + 28, ZLOTO if not towar else P1), (15, z + 31, P0), (14, z + 42, lin), (14, z + 45, P0), (12, 142, P0)]; r(p)
    if S.q: return
    # Jarzmo magnetyczne na szczycie: dwie płozy ku szynom obręczy.
    for y in (-1, 1): S.pudla([(0, y * 29, 72)], (56, 9, 13), STAL, GRAFIT, spod=True); S.prety([(-14, 0, 68), (14, 0, 68)], [(-20, y * 29, 76), (20, y * 29, 76)], 2.6, ZLOTO if not towar else RDZA, 6)
    f = np.arange(28) * TAU / 28; e = lambda a, z: np.column_stack([1.15 * a * np.cos(f), .86 * a * np.sin(f), np.full(28, z - 55.)])
    if towar:
        for i in range(0, 28, 1): S.pudla([(*e(80, 44)[i, :2], -10)], (3, 1.6, 41), RDZA2, kat=f[i])
        L = los(4)
        for i in range(4): k = i * PI / 2 + .4; c = np.array([1.15 * 79 * math.cos(k), .86 * 79 * math.sin(k)]); S.pudla([(*c, -12)], (6, 30, 26), SMOLA, kat=k); S.pudla([(*(c * 1.035), 15)], (3, 34, 2.4), barwa(POMAR, .9), kat=k); S.pudla([(*(c * 1.05), -14)], (12, 34, 2.2), BETON, kat=k, spod=True)
        q = np.array([(x, y, 38.) for x in (-44, -16, 16, 44) for y in (-26, 26)]); S.pudla(q, (25, 11, 11), [(RDZA, MORSKA, BETON, (.40, .20, .05, 0))[i] for i in L.integers(0, 4, 8)]); return
    S.kepy(np.column_stack([e(60, 0)[:, 0], e(60, 0)[:, 1], np.full(28, 31.5)]), 5.2, ZIELEN, .8, 9); S.pudla(e(77.5, 43)[:, :3], (.7, 5.5, 41), PORC, kat=np.arctan2(e(1, 0)[:, 1], e(1, 0)[:, 0]))
    S.toczona([(9, 0, PORC), (9, 1.0, (.045, .52, .58, .52))], (52, 0, 30), 18, 1.0, 2.6); S.toczona([(9, 0, PORC), (9, 1.0, (.045, .52, .58, .52))], (-52, 0, 30), 18, 1.0, 2.6)


# ═══ Siodła ═══
OKAP = ((-4.6, 0, OKNA), (-4.6, .60, CIEPLE2), (-.8, .64, PORC), (0, .70, PORC), (-.2, .95, PORC), (-1.3, 1.0, POSADZKA))


def warstwy(S, ob, z0, z1, ile, szklo=OKNA, okap=PORC, swiatlo=CIEPLE2, wysun=4.6, wierzch=POSADZKA, spod=False, zwez=None):
    """Piętra jednego obrysu (wypukłego): szkło cofnięte pod białym okapem. zwez — skala obrysu na (t)."""
    ob = np.asarray(ob, float); c = ob.mean(0); d = ob - c; l = np.linalg.norm(d, axis=1, keepdims=True); h = (z1 - z0) / ile; R_, C = [], []
    prof = OKAP if S.q == 0 else ((-4.0, 0, OKNA), (-4.0, .56, PORC), (0, .66, PORC), (0, .98, POSADZKA))
    for i in range(ile):
        k = 1.0 if zwez is None else float(zwez((i + .5) / ile))
        for o, t, b in prof: b = {id(OKNA): szklo, id(PORC): okap, id(CIEPLE2): swiatlo, id(POSADZKA): wierzch}.get(id(b), b); R_.append(np.column_stack([c + d * k + d / l * (o * wysun / 4.6), np.full(len(ob), z0 + (i + t) * h)])); C.append(b)
    S.bryla(np.stack(R_), np.array(C[:-1], float), (None, wierzch), pokaz=(spod, True))


STOPNIE = ((0, 238, 400, 190, -560, 40), (-16, 230, 340, 170, 40, 130), (-36, 222, 280, 150, 130, 230), (-62, 212, 215, 128, 230, 330), (-92, 200, 150, 104, 330, 430))
def siodlo(S):
    """Jedno siodło: pięć stopni z ogrodami. x — wzdłuż osi obrotu (obręcz po stronie −x), y — od środka Koła na zewnątrz, z = h − 0, zero nad środkiem najniższego stopnia."""
    n = S.p(20, 10, 6)
    for k, (dv, du, sz, gl, h0, h1) in enumerate(STOPNIE):
        x, y = du - 238, dv; ob = superelipsa(gl / 2, sz / 2, n, 4.2, PI / n) + (x, y); ost = k == 4
        if S.q == 2: S.slup(ob, (h0, h0 + .24 * (h1 - h0), h0 + .5 * (h1 - h0), h0 + .74 * (h1 - h0), h1 - 3, h1, h1 + 9), np.array([OKNA, PORC2, OKNA, PORC2, CIEPLE2, PORC]), PORC if ost else ZIELEN, (.99, .99, .99, .99, .99, 1.02, 1.02), (x, y)); continue
        if k == 0:
            warstwy(S, ob, -300, h1, S.p(13, 13), zwez=lambda t: 1.0 - .02 * abs(t - .5)); warstwy(S, superelipsa(gl / 2 - 6, sz / 2 - 8, n, 4.2, PI / n) + (x, y), -560, -300, S.p(5, 5), okap=KREM, swiatlo=barwa(CIEPLE2, 1.0), wysun=3.4)
        else: warstwy(S, ob, h0 + (9 if k else 0), h1, (6, 5, 6, 5, 5)[k], okap=PORC, szklo=OKNA)
        f = superelipsa(gl / 2 + 4, sz / 2 + 5, n, 4.2, PI / n) + (x, y); g = superelipsa(gl / 2 - 1, sz / 2 - 1, n, 4.2, PI / n) + (x, y); S.bryla(np.stack([np.column_stack([g, np.full(n, h1 - .5)]), np.column_stack([f, np.full(n, h1 + 1.5)]), np.column_stack([f, np.full(n, h1 + 4)]), np.column_stack([f, np.full(n, h1 + 10)]), np.column_stack([f - (f - (x, y)) * .025, np.full(n, h1 + 10.6)]), np.column_stack([f - (f - (x, y)) * .025, np.full(n, h1 + 9)])]), np.array([CIEPLE2, CIEPLE, PORC, PORC, PORC]), (None, KREM if ost else ZIELEN), pokaz=(False, True))
    _oprawa_wstegi(S)
    if S.q == 2: return
    # Pawilon na szczycie: talerz widokowy pod mosiężnym daszkiem, jak czapka słupa.
    x, y = STOPNIE[4][1] - 238, STOPNIE[4][0]; S.toczona([(38, 440, OKNA), (38, 452, CIEPLE), (46, 454, PORC), (47, 458, PORC), (30, 463, ZLOTO), (6, 470, ZLOTO), (1, 492, None)], (x, y, 0), S.p(24, 10), 1.0, 1.35)
    # Pilastry na dolnym stopniu i wysokie loggie od strony kanału i ściany.
    for sy in (-1, 1):
        for u in S.p((-62, -21, 21, 62), (-42, 42)): S.pudla([(u, sy * 197, -560)], (9, 12, 596), PORC2, spod=False)
    for v in S.p((-150, -90, -30, 30, 90, 150), (-90, 90)): S.pudla([(94, v, -560)], (10, 10, 596), PORC2)
    if S.q: return
    L = los(21)
    for k, (dv, du, sz, gl, h0, h1) in enumerate(STOPNIE[:4]):                             # ogrody, baseny i pergole na stopniach
        x, y = du - 238, dv; dv1, du1, sz1, gl1 = STOPNIE[k + 1][:4]; P_ = []
        for _ in range(400):
            a, b = L.uniform(-gl / 2 + 7, gl / 2 - 7) + x, L.uniform(-sz / 2 + 8, sz / 2 - 8) + y
            if abs(a - (du1 - 238)) < gl1 / 2 + 6 and abs(b - dv1) < sz1 / 2 + 6 or any(math.hypot(a - p, b - q) < 11 for p, q in P_) or abs(b - y) < 26: continue
            P_.append((a, b))
            if len(P_) > 19: break
        S.kepy(np.column_stack([P_, np.full(len(P_), h1 + 9.)]), L.uniform(4.5, 8.5, len(P_)), ZIELEN, .95, 30 + k)
        a = (gl / 2 + x + du1 - 238 + gl1 / 2) / 2; S.pudla([(a, y, h1 + 8.8)], (max(9, (gl - gl1) / 2 + 2), 42, 1.4), PORC, (.045, .52, .58, .52)); b = (sz / 2 + y + dv1 + sz1 / 2) / 2; S.pudla([(x, b, h1 + 8.8)], (54, max(12, (sz - sz1) / 2 + dv - dv1 - 12), 1.4), PORC, (.045, .52, .58, .52))
    # Portal stacji gondoli po stronie obręczy.
    f = np.linspace(0, PI, 15); O = np.stack([0 * f - 96.5, -60 + 34 * np.cos(f), -80 + 58 * np.sin(f)], 1); S.rura(O, 4.0, ZLOTO, 6); S.bryla(np.stack([np.column_stack([np.full(15, xx), O[:, 1], O[:, 2]]) for xx in (-93, -97)]), KABINA)


# Wstęga ekranu dookoła drugiego stopnia siodła: kasyno widać z kanału, z laguny i z góry. (wysokość dołu, góry, odstęp od ściany)
WSTEGA = (62.0, 118.0, 7.0)


def _obrys_wstegi(n, d, zn=1):
    """Zamknięty obrys w stronę czytania (dla kogoś z zewnątrz od lewej do prawej), szew po stronie obręczy. `zn` −1: siodło lustrzane."""
    dv, du, sz, gl = STOPNIE[1][:4]; a = np.linspace(PI, -PI, n + 1); c, s = np.cos(a), np.sin(a); return np.column_stack([(gl / 2 + d) * np.sign(c) * np.abs(c) ** (2 / 4.2) + du - 238, (sz / 2 + d) * np.sign(s) * np.abs(s) ** (2 / 4.2) + zn * dv])


def _oprawa_wstegi(S):
    """Skrzynia ekranu wpuszczona w stopień: półka, porcelanowe wargi ze złotą listwą, ciemne plecy za szkłem."""
    z0, z1, d = WSTEGA; P = ((-6, z0 - 9, PORC2), (d + 3, z0 - 7, PORC), (d + 4, z0 - 1.5, ZLOTO), (d + 1, z0, SMOLA), (d - 1.2, z0 + .5, SMOLA), (d - 1.2, z1 - .5, SMOLA), (d + 1, z1, ZLOTO), (d + 4, z1 + 1.5, PORC), (d + 3, z1 + 7, CIEPLE2), (-6, z1 + 9, PORC))
    if S.q == 2: P = ((d - 1.2, z0 - 4, SMOLA), (d - 1.2, z1, PORC), (d + 3, z1 + 6, PORC))
    n = S.p(56, 28, 16); S.bryla(np.stack([np.column_stack([_obrys_wstegi(n, o)[:-1][::-1], np.full(n, z)]) for o, z, _ in P]), np.array([q[2] for q in P[:-1]], float), pokaz=(False, False))


def wstega(zn=1):
    """Arkusz wstęgi; siodło lustrzane ma własny, bo odbity napis czytałoby się od tyłu."""
    z0, z1, d = WSTEGA; q = _obrys_wstegi(144, d, zn); u = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(q, axis=0), axis=1))]); o = q - (STOPNIE[1][1] - 238, zn * STOPNIE[1][0])
    return [('Ekran Siodło', arkusz(np.stack([np.column_stack([q, np.full(len(q), h)]) for h in (z0, z1)], 1), u, [0, 1], np.repeat(np.column_stack([o, 0 * q[:, 0]])[:, None], 2, 1)))]


def zdawka(S):
    """Dom zdawczy między siodłami: rękaw 210 m wzdłuż drogi gondoli. Z góry wjeżdża kabina mieszkalna, dołem wyjeżdża towarowa. Zero w punkcie drogi na h −110;
    y na zewnątrz Koła. Droga biegnie tu 22° od pionu."""
    m = S.p(24, 10, 8); a0 = FI_ZMIANY; f = np.linspace(a0 - .073, a0 + .073, S.p(9, 9, 5)); P0 = np.array([0, R_GOND * math.cos(a0), R_GOND * math.sin(a0)]); K = superelipsa(101, 84, m, 3.4, PI / m)
    def r(e, d): C = pk(e, R_GOND, 0.0) - P0; n_ = np.array([0, math.cos(e), math.sin(e)]); return C + np.outer(K[:, 0] * (1 + d / 101), n_) + np.outer(K[:, 1] * (1 + d / 84), [1., 0, 0])
    zew = np.stack([r(e, 9 - 5 * ((e - a0) / .073) ** 2 * 1.0) for e in f]); wew = np.stack([r(e, -1) for e in (f[-1], (f[-1] + f[-2]) / 2, (f[0] + f[1]) / 2, f[0])])                                        # rękaw: ściana zewnętrzna, wargi i wnętrze jednym zamkniętym torusem
    R_ = np.concatenate([zew, r(f[-1] + .004, 7)[None], r(f[-1] + .006, 2)[None], wew, r(f[0] - .006, 2)[None], r(f[0] - .004, 7)[None]]); k = len(f); C = [OKNA if 1 <= i < k - 2 and i % 2 else PORC for i in range(k - 1)] + [PORC, CIEPLE, CIEPLE, KABINA, SMOLA, barwa(POMAR, .9), barwa(POMAR, .9), RDZA, RDZA]; S.bryla(R_, np.array(C[:len(R_)], float), petla=True)
    if S.q == 2: return
    for i in range(1, k - 1): S.bryla(np.stack([r(f[i] - .0022, 7), r(f[i] - .0022, 13), r(f[i] + .0022, 13), r(f[i] + .0022, 7)]), PORC if f[i] > a0 - .02 else RDZA, petla=True)
    for x in (-1, 1):                                                                      # pomosty do siodeł
        for z in (-46, 0, 46): y = 78 + z * .32; S.pudla([(x * 118, y, z - 5)], (62, 22, 10), PORC2 if z >= 0 else RDZA2, KREM, spod=True); S.pudla([(x * 118, y - 11.4, z + 1)], (60, .8, 1.4), CIEPLE)


def kolebka(S, pieter=3):
    """Kołyska dolnego łuku na dnie: stary fundament stoczni obrośnięty warsztatami. Zero na dnie."""
    L = los(9, pieter); n = S.p(1, 1, 1)
    for q in range(pieter):
        sx, sy, z = 150 - q * 22, 300 - q * 44, q * 190.0; c = (RDZA2, OKNA, RDZA2, SMOLA)[q]; ob = superelipsa(sx / 2, sy / 2, S.p(20, 12, 8), 6, PI / S.p(20, 12, 8))
        if S.q == 2: S.slup(ob, (z, z + 178, z + 190), np.array([c, RDZA2]), RDZA, (1, .95, .97)); continue
        if q == 1: warstwy(S, ob, z, z + 178, S.p(9, 4), okap=RDZA2, swiatlo=barwa(POMAR, .5), wysun=3.0, wierzch=RDZA)
        else: S.slup(ob, (z, z + 60, z + 66, z + 120, z + 126, z + 178), np.array([c, SMOLA, c, SMOLA, c]), RDZA, (1.0, .985, .97, .965, .955, .95))
        S.slup(ob, (z + 178, z + 181, z + 185, z + 190), np.array([RDZA2, barwa((ROZ, POMAR, ROZ, POMAR)[q], .7), RDZA2]), RDZA, (.96, 1.02, 1.02, 1.0))
        for sg in (-1, 1): yy = np.linspace(-sy / 2 + 24, sy / 2 - 24, S.p(6, 3)); S.prety(np.column_stack([np.full(len(yy), sg * (sx / 2 + 3)), yy, np.full(len(yy), z)]), np.column_stack([np.full(len(yy), sg * (sx / 2 - 2)), yy, np.full(len(yy), z + 178.)]), 4.2, RDZA2, 4)
    if S.q == 2: return
    top = pieter * 190.0; sx, sy = 150 - (pieter - 1) * 22, 300 - (pieter - 1) * 44
    for y in (-sy * .3, 0, sy * .3): S.pudla([(0, y, top)], (sx * .8, 16, 26), STAL, GRAFIT); S.pudla([(0, y, top + 26)], (sx * .5, 10, 9), RDZA2)
    if S.q: return
    for i in range(34):                                                                      # dobudówki z blachy z oknami i szyldami
        q = int(L.integers(0, pieter)); sx, sy = 150 - q * 22, 300 - q * 44; sg = L.choice((-1, 1)); y, z = L.uniform(-sy / 2 + 14, sy / 2 - 14), q * 190 + L.uniform(8, 150); w = L.uniform((8, 14, 9), (17, 30, 19)); c = (RDZA, MORSKA, BETON, (.12, .135, .14, .23))[int(L.integers(0, 4))]; S.pudla([(sg * (sx / 2 + w[0] / 2 - 5), y, z)], w, c, spod=True); S.pudla([(sg * (sx / 2 + w[0] - 4.6), y, z + w[2] * .35)], (1.0, w[1] * .7, 3.2), KABINA if L.random() < .7 else (ROZ, CYJAN)[int(L.integers(0, 2))], spod=True)
    for i in range(10): sg = L.choice((-1, 1)); y = L.uniform(-110, 110); z = L.uniform(60, 180); S.rura(np.array([(sg * 80, y, 0), (sg * 80, y, z), (sg * 77, y + L.uniform(-40, 40), z + 60), (sg * 70, y, z + 190)]), L.uniform(1.5, 3.4), (RDZA, STAL, MORSKA)[i % 3], 6)


def rozstaw():
    s = U.KOLO['s']; W = dict(kolo=[(s[0], s[1], HS, U.OS, 1, 0)]); w = lambda u, v: tuple(map(float, U.osiowo(u, v, s))); R0 = math.sqrt(R ** 2 - HS ** 2)
    W['siodlo'] = [(*w(238, R0), 0., U.OS, 1, 0), (*w(-238, -R0), 0., U.OS + 180, 1, 1)]; W['siodlo_l'] = [(*w(238, -R0), 0., U.OS, 1, 0), (*w(-238, R0), 0., U.OS + 180, 1, 1)]
    v = R_GOND * math.cos(FI_ZMIANY); W['zdawka'] = [(*w(0, v), H_ZMIANY, U.OS, 1, 0), (*w(0, -v), H_ZMIANY, U.OS + 180, 1, 1)]
    W['kolebka'] = [(*w(z * 226, y), U.H_DNA, U.OS + (0 if z > 0 else 180), 1, i) for i, (z, y) in enumerate(((-1, -480), (1, -480), (-1, 480), (1, 480)))]; W['kolebka_s'] = [(*w(z * 226, 0), U.H_DNA, U.OS + (0 if z > 0 else 180), 1, 0) for z in (-1, 1)]
    f = np.arange(32) * TAU / 32 + .05; q = np.array([(*w(0, R_GOND * math.cos(a)), HS + R_GOND * math.sin(a), U.OS + 90, 1, i) for i, a in enumerate(f)]); g = q[:, 2] > H_ZMIANY; W['gondola'] = q if GONDOLE_PARAMI else q[g]; W['gondola_towar'] = q.copy() if GONDOLE_PARAMI else q[~g]; return W


def czesci():
    r = dict(rodzaj='obreg', srodek=(float(U.KOLO['s'][0]), float(U.KOLO['s'][1]), HS), kat=U.OS + 90, promien=R_GOND, okres=2400.0)
    W = dict(kolo=czesc(obrecz, dict(nazwa='Koło Fortuny', budzet=90000, jedyny=True, progi=(3500, 13000, 90000)), ekrany=ekrany()), siodlo=czesc(siodlo, dict(nazwa='Siodło Koła', budzet=14000, progi=(4000, 11500, 90000)), ekrany=wstega()), zdawka=czesc(zdawka, dict(nazwa='Dom zdawczy gondoli', budzet=6000, progi=(3000, 10000, 90000))),
             kolebka=czesc(kolebka, dict(nazwa='Kołyska dolnego łuku', budzet=6000, progi=(3000, 11000, 90000))), kolebka_s=czesc(kolebka, dict(nazwa='Kołyska dolnego łuku, środek', budzet=6000, progi=(3000, 11000, 90000)), pieter=4),
             gondola=czesc(gondola, dict(nazwa='Gondola', budzet=6000, progi=(1700, 12000, 90000), ruch=dict(r, powyzej=H_ZMIANY))), gondola_towar=czesc(gondola, dict(nazwa='Gondola towarowa', budzet=6000, progi=(2600, 12000, 90000), ruch=dict(r, ponizej=H_ZMIANY)), towar=True))
    def lustro(q): return None if q is None else dict(poz=(q['poz'] * (1, -1, 1))[_odw(len(q['poz']))].astype(np.float32), nor=(q['nor'] * (1, -1, 1))[_odw(len(q['poz']))].astype(np.float32), kol=q['kol'][_odw(len(q['poz']))], uv=None)
    W['siodlo_l'] = dict(poziomy=[lustro(q) for q in W['siodlo']['poziomy']], szklo=None, ekrany=[dict(nazwa=n, siatka=q) for n, q in wstega(-1)], opis=dict(nazwa='Siodło Koła, lustro', budzet=14000, progi=(4000, 11500, 90000))); return W


def _odw(n): return np.arange(n).reshape(-1, 3)[:, ::-1].ravel()
