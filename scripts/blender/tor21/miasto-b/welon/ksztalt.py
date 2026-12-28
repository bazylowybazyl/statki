# ŹRÓDŁO WELONU „LIRA” · kształt w czystym numpy (gra i Blender biorą te same funkcje).
#
# Woda wraca z dna miasta rurami pod pokładem. Dwie pompy-muszle za granią wzgórz wyrzucają ją w ramiona: kanał otwarty ku miastu, a w nim słup wody,
# który pchają obręcze z wirnikami. Ramiona schylają się nad grań i trzymają sierpową misę, z jej wargi spada Welon. Rogi nad misą są puste.
#
# Osie lokalne: +X w bok, +Y w głąb (od widza), +Z góra; zero nad stopą Welonu w planie, wysokości jak w planie. `zn` −1 / 1: ramię lewe / prawe.
import math
from functools import lru_cache
import numpy as np
from bryly import *  # noqa: F401,F403
from bryly import CICHA, GRAFIT, GRANAT, KREM, LAMPA, LINIA, MIEDZ, PI, PORC, PORC_C, STAL, WODA, ZLOTO, Siatka, droga, gl, jedn, krzywa, obrecz, przekroj, ramy, skora

WARGA = 5050.0                       # wysokość wargi misy
SR, R_WIR, ZC, YC = 780.0, 250.0, 1900.0, 1800.0      # pompa: odległość od osi, promień wirnika, wysokość i głębokość osi
A0, A1 = 74.0, 215.0                 # połowa szerokości kanału na początku i na końcu muszli
XR = SR + R_WIR + A1 + 12            # tu woda wychodzi z muszli pionowo w ramię
RAMIE = ((XR, YC, ZC), (XR + 6, 1782, 2330), (1212, 1640, 2880), (1050, 1320, 3480), (815, 920, 4080), (606, 560, 4590), (492, 318, 4950), (456, 160, 5230), (478, 28, 5480), (556, -78, 5720), (668, -146, 5920), (790, -176, 6060))
KAT = -34.0                          # obrót całości: przodem do okrętu, który nadlatuje kanałem (oś palmy)


def _poziom(p, a, b, c): return (a, b, c)[p]


@lru_cache(None)
def tor():
    """Oś kanału: obrót w muszli i ramię aż po czubek rogu. → (P (n, 3), s, a, ilość punktów muszli)"""
    f = np.linspace(-2 * PI, 0, 73); a = A0 + (A1 - A0) * (f / (2 * PI) + 1) ** 1.05; r = R_WIR + 12 + a; M = np.stack([SR + r * np.cos(f), np.full(len(f), YC), ZC + r * np.sin(f)], 1); R = krzywa(RAMIE, 121); P = np.concatenate([M[:-1], R]); s = droga(P); n = len(M) - 1
    z = R[:, 2]; ar = np.interp(z, [ZC, 2300, 2900, 3500, 4100, 4600, 5000, 5250, 5500, 5750, 5930, 6060], [A1, 213, 199, 176, 150, 128, 109, 92, 70, 44, 22, 1.5])
    return P, s, np.concatenate([a[:-1], ar]), n


def _wez(q):
    P, s, a, _ = tor(); return np.stack([np.interp(q, s, P[:, k]) for k in range(3)], 1), np.interp(q, s, a)


def s_na(h):
    """Droga na osi ramienia, na której ma ono wysokość h."""
    P, s, _, n = tor(); return float(np.interp(h, P[n:, 2], s[n:]))


def _przod(P):
    """Kanał patrzy na miasto, a w ramieniu lekko ku Welonowi."""
    k = gl(ZC + 200, 3600, P[:, 2]); return np.stack([-.42 * k, np.full(len(P), -1.0), -.10 * k], 1)


def _odcienie(n, m, co, ziarno):
    """Płyty porcelany: każda ma trochę inny ton."""
    g = np.random.default_rng([77, ziarno]); i, j = np.arange(n) // co, np.arange(m) // 3; t = 1 + g.uniform(-.045, .035, (i[-1] + 1, j[-1] + 1))[i][:, j]; c = np.array(PORC); C = np.tile(c, (n, m, 1)); C[..., :3] *= t[..., None]; return C


def _grzbiet(f):
    """Głębokość przekroju: łuk, który na plecach zbiega się w łagodną krawędź (ta sama kreska co żebra ringu)."""
    w = -np.cos(f); return np.sign(w) * np.abs(w) ** .84 * (1 + .25 * np.exp(-(f / .42) ** 2 * 1.0) * (w < 0))


def kanal(b, p):
    """Muszla pompy i ramię jednym ciągiem: skorupa z porcelany, złota linia na wardze, granatowe wnętrze."""
    s0, s1 = 0.0, s_na(WARGA + 200); sm = tor()[1][72]; q = np.concatenate([np.linspace(s0, sm, _poziom(p, 49, 25, 11))[:-1], np.linspace(sm, s1, _poziom(p, 41, 21, 9))]); n = len(q); P, a = _wez(q); T, F, B = ramy(P, _przod(P)); a = a[:, None]; d = a * 1.12; m = _poziom(p, 17, 9, 6)
    f = np.linspace(-116, 116, m) * PI / 180; u, w = np.sin(f), -np.cos(f); sg = lambda x: np.sign(x) * np.abs(x) ** .84; R = przekroj(P, F, B, a * sg(u), d * _grzbiet(f)); skora(b, R, _odcienie(n - 1, m - 1, _poziom(p, 4, 3, 2), 1), 1, P); u0, w0 = float(sg(u[-1:])[0]), float(_grzbiet(f)[-1])
    if p < 2: skora(b, przekroj(P, F, B, a * np.array([-.035, .035]), d * np.array([-1.262, -1.262])), LINIA if p else ZLOTO, 1, P)
    for z in (-1, 1):
        W = [((u0) * z, w0), ((u0 - .06) * z, w0 + .09), ((u0 - .195) * z, w0 + .09), ((u0 - .275) * z, w0 + .075), ((u0 - .31) * z, w0 - .01), (.58 * z, -.26), (.52 * z, -.58), (0, -.70)]
        kol = (PORC, PORC, LINIA, ZLOTO, GRANAT, GRANAT, GRANAT)
        if p == 2: W, kol = [W[0], W[2], W[4], W[7]], (PORC, LINIA, GRANAT)
        for i, c in enumerate(kol): skora(b, przekroj(P, F, B, a * np.array([W[i][0], W[i + 1][0]]), d * np.array([W[i][1], W[i + 1][1]])), c, 1 if i < 4 and p < 2 or i < 2 else -1, P)
    if p < 2:      # żebra: złote na grzbiecie skorupy co trzecią płytę, na muszli gęściej — jak linie wzrostu
        for x in np.concatenate([np.linspace(60, tor()[1][72] - 40, _poziom(p, 10, 5, 0)), np.arange(tor()[1][72] + 300, s1 - 120, _poziom(p, 620, 1240, 1))]):
            Q, A = _wez(np.array([x - 7, x + 7])); t, h, g = ramy(Q, _przod(Q)); A = A[:, None]; e = f[1:-1]; skora(b, przekroj(Q, h, g, A * 1.02 * sg(np.sin(e)), A * 1.12 * 1.02 * _grzbiet(e)), ZLOTO, 1, Q)
        chlodnice(b, p)
    return b


def chlodnice(b, p):
    """Na burtach ramienia jedna długa listwa chłodnicy silników, od muszli po misę: złoty brzeg, grafit i poprzeczne żebra, przy każdej obręczy zwornik."""
    sg = lambda x: np.sign(x) * np.abs(x) ** .84; s0, s1 = tor()[1][72] + 40, s_na(WARGA - 60)
    def pas(q, zn, j, wys):
        P, a = _wez(q); T, F, B = ramy(P, _przod(P)); t = (q - s0) / (s1 - s0); sz = (13 - 5 * t) * np.sqrt(np.clip(np.minimum(t / .10, (1 - t) / .16), 0, 1)) + .15; f = zn * np.radians(64 + sz[:, None] * np.asarray(j, float)); k = 1 + np.asarray(wys, float) / a[:, None]
        return P[:, None] + B[:, None] * (a[:, None] * sg(np.sin(f)) * k)[..., None] + F[:, None] * (a[:, None] * 1.12 * _grzbiet(f) * k)[..., None], P, T
    for zn in (-1, 1):
        q = s0 + (s1 - s0) * np.linspace(0, 1, _poziom(p, 41, 19, 0)); R, P, _ = pas(q, zn, [-.8, 0, .8], [1.5, 1.9, 1.5]); skora(b, R, GRAFIT, 1, P)
        for z in (-1, 1): R, P, _ = pas(q, zn, [z * 1.12, z * .96, z * .78], [-.5, 5, 1.2]); skora(b, R, ZLOTO, 1, P)
        if p == 0:
            q = np.linspace(s0 + 190, s1 - 260, 58); w = 5.0; A, P, T = pas(q - w, zn, [-.8, .8], [6, 6]); C, *_ = pas(q + w, zn, [-.8, .8], [6, 6]); no = jedn(A[:, 0] + A[:, 1] - 2 * P); b.czworokaty(np.stack([A[:, 0], A[:, 1], C[:, 1], C[:, 0]], 1), STAL, no)
        q = np.array([x for x, _ in stacje()]); w = 13.0; A, P, T = pas(q - w, zn, [-1.0, 0, 1.0], [7, 8, 7]); C, *_ = pas(q + w, zn, [-1.0, 0, 1.0], [7, 8, 7]); no = jedn(A[:, 1] - P)
        for i in (0, 1): b.czworokaty(np.stack([A[:, i], A[:, i + 1], C[:, i + 1], C[:, i]], 1), ZLOTO, no)


def rog(b, p):
    """Czubek ramienia nad misą: zamknięty, coraz cieńszy, z dwiema liniami światła i lampą na końcu."""
    s0, s1 = s_na(WARGA + 170), tor()[1][-1]; n = _poziom(p, 15, 8, 5); q = np.linspace(s0, s1, n); P, a = _wez(q); T, F, B = ramy(P, _przod(P)); a = a[:, None]; m = _poziom(p, 17, 11, 7); f = np.linspace(0, 2 * PI, m)
    skora(b, przekroj(P, F, B, a * np.sin(f), a * 1.12 * np.cos(f)), PORC, 1, P)
    for z in (-1, 1): skora(b, przekroj(P, F, B, a * np.array([.62, .78]) * z * 1.03, a * 1.12 * np.array([.80, .64]) * 1.03), LINIA, 1, P)
    if p < 2:
        Q, A = _wez(np.linspace(s_na(WARGA + 120), s_na(WARGA + 205), 4)); t, h, g = ramy(Q, _przod(Q)); k = np.array([1.02, 1.055, 1.055, 1.01])[:, None] * A[:, None]; f = np.linspace(0, 2 * PI, m); skora(b, przekroj(Q, h, g, k * np.sin(f), k * 1.12 * np.cos(f)), ZLOTO, 1, Q)
        b.toczona(P[-1], [(0.1, -4, STAL), (5, -2, STAL), (5, 9, LAMPA), (3, 14, LAMPA), (.1, 15, None)], 8)


def stacje():
    """Miejsca obręczy z wirnikami w ramieniu: (droga, promień słupa wody). Pierwsza tuż za muszlą, ostatnia pod misą."""
    return [(q, .40 * float(_wez(np.array([q]))[1][0])) for q in np.linspace(tor()[1][72] + 190, s_na(WARGA - 330), 8)]


def rama_w(q):
    P, a = _wez(np.array([q - 5, q, q + 5])); T, F, B = ramy(P, _przod(P)); return P[1], T[1], F[1], B[1], float(a[1])


def os_wody(q):
    """Słup wody leży w kanale, tuż pod jego otwarciem."""
    P, a = _wez(q); T, F, B = ramy(P, _przod(P)); return P - F * (.16 * a[:, None]), .40 * a


def pompy_ramienia(b, p):
    """Nieruchoma część obręczy: jarzmo wpięte w wargi kanału, cewki z miedzi, chłodzenie i kładka z lampami."""
    if p == 2: return
    for nr, (q, r) in enumerate(stacje()):
        S, T, F, B, a = rama_w(q); O = S - F * .16 * a; n = _poziom(p, 18, 10, 0); obrecz(b, O - T * 44, T, r * 1.24, r * 1.72, 26, ZLOTO, n, GRAFIT, odnies=B); obrecz(b, O + T * 44, T, r * 1.24, r * 1.72, 26, ZLOTO, n, GRAFIT, odnies=B)
        for z in (-1, 1):      # jarzmo: dwa łapy od obręczy do warg
            Q = np.array([O + B * z * r * 1.55 + F * r * .3, O + B * z * a * .86 + F * a * .52, S + B * z * a * .93 + F * a * .40]); b.rura(krzywa(Q, 5), np.linspace(17, 24, 5) * a / 200, PORC, 6)
        k = _poziom(p, 9, 6, 0)
        for i in range(k):      # cewki dookoła, między obręczami
            f = 2 * PI * (i + .5) / k; e = B * math.cos(f) + F * math.sin(f); t = np.cross(T, e); c = O + e * r * 1.48; h, w, g = 27, r * .27, r * .15; V = [c + T * x * h + t * y * w + e * z * g for z in (-1, 1) for y in (-1, 1) for x in (-1, 1)]
            b.czworokaty([[V[4], V[5], V[7], V[6]], [V[0], V[1], V[5], V[4]], [V[2], V[3], V[7], V[6]]], MIEDZ, np.array([e, -t, t]))
        obrecz(b, O - T * 60, T, r * 1.60, r * 1.68, 5, LINIA, n, odnies=B)
        if p == 0:      # kładka obsługi z poręczą i rzędem lamp na wardze kanału
            for z in (-1, 1):
                L = np.linspace(-95, 95, 9)[:, None]; K = S + B * z * (a * .80 - 6) + F * a * .672 + T * L; b.pasmo(K, K + B * z * 13, STAL, F); b.pasmo(K + F * 4.5 + B * z * 13, K + F * 5.2 + B * z * 13, ZLOTO, B * z)
                for i in range(0, 9, 2): c = K[i] + F * 1.6 + B * z * 6; b.czworokaty([[c - T * 2.4 - B * 1.4, c + T * 2.4 - B * 1.4, c + T * 2.4 + B * 1.4, c - T * 2.4 + B * 1.4]], LAMPA, F)


def obudowa_wirnika(b, p):
    """Środek muszli: korona łożyska, tylna ściana ze stojanem i rura ssąca, która wchodzi od spodu."""
    O = np.array([SR, YC, ZC]); e = np.array([0, -1.0, 0]); n = _poziom(p, 48, 24, 14); f = np.linspace(0, 2 * PI, n + 1); K = np.stack([np.cos(f), 0 * f, np.sin(f)], 1)
    obrecz(b, O + e * 98, e, R_WIR - 4, R_WIR + 26, 40, ZLOTO, n, ZLOTO)
    if p < 2: obrecz(b, O + e * 121, e, R_WIR + 4, R_WIR + 13, 6, LINIA, n)
    b.pasmo(O + K * (R_WIR + 6) + e * 100, O + K * (R_WIR + 6) - e * 150, KREM, -K)                                                    # wewnętrzny płaszcz
    b.pasmo(O + K * (R_WIR + 6) - e * 150, O + K * 90 - e * 172, STAL, e); b.pasmo(O + K * 90 - e * 172, O + K * 1 - e * 172, GRANAT, e)
    for h in (70, -120): b.pasmo(O + K * (R_WIR + 3) + e * h, O + K * (R_WIR + 3) + e * (h - 9), LAMPA if p < 2 else LINIA, -K)      # lampy komory
    # stojan: miedziane cewki w wieńcu na tylnej ścianie, widać je między łopatkami
    if p < 2:
        for i in range(_poziom(p, 24, 12, 0)):
            g = 2 * PI * i / _poziom(p, 24, 12, 1); x = np.array([math.cos(g), 0, math.sin(g)]); t = np.cross(e, x); c = O + x * 202 - e * 138; V = [c + x * i_ * 34 + t * j * (17 if p == 0 else 34) + e * k * 14 for k in (-1, 1) for j in (-1, 1) for i_ in (-1, 1)]
            b.czworokaty([[V[4], V[5], V[7], V[6]], [V[1], V[3], V[7], V[5]], [V[0], V[4], V[6], V[2]], [V[0], V[1], V[5], V[4]], [V[2], V[6], V[7], V[3]]], MIEDZ, np.array([e, x, -x, -t, t]))
    # plecy pompy: silnik w porcelanowej misie z żebrami chłodnicy
    prof = [(R_WIR + 40, -60, PORC), (R_WIR + 10, 60, PORC), (R_WIR - 40, 130, ZLOTO), (R_WIR - 52, 146, PORC), (150, 214, GRAFIT), (128, 226, STAL), (60, 244, STAL), (.5, 248, None)]
    for (r0, h0, c), (r1, h1, _) in zip(prof, prof[1:]): b.pasmo(O + K * r0 - e * (h0 + 60), O + K * r1 - e * (h1 + 60), c, jedn(K * (h1 - h0) - e * (r0 - r1)))
    if p == 0:
        for i in range(24): g = 2 * PI * i / 24; x = np.array([math.cos(g), 0, math.sin(g)]); t = np.cross(e, x); A = O + x * (R_WIR + 2) - e * 128; C = O + x * 156 - e * 268; b.czworokaty([[A + t * 5, C + t * 5, C - e * 16 + t * 5, A - e * 16 + t * 5], [A - t * 5, C - t * 5, C - e * 16 - t * 5, A - e * 16 - t * 5], [A - e * 16 + t * 5, C - e * 16 + t * 5, C - e * 16 - t * 5, A - e * 16 - t * 5]], GRAFIT, np.array([t, -t, -e]))


def wirnik(p):
    """Wirnik pompy (obraca się): piasta, czternaście zagiętych łopatek i wieniec magnesów. Zero w osi, obrót dookoła Y, przód −Y."""
    b = Siatka(); e = np.array([0, -1.0, 0]); n = _poziom(p, 40, 20, 12); k = _poziom(p, 14, 14, 9); obrecz(b, (0, -52, 0), e, R_WIR - 30, R_WIR - 10, 84, ZLOTO, n, ZLOTO)
    for (r0, h0, c), (r1, h1, _) in zip(*(lambda q: (q, q[1:]))([(74, -70, STAL), (74, 40, ZLOTO), (66, 58, PORC), (46, 92, PORC), (20, 112, ZLOTO), (.5, 118, None)])):
        f = np.linspace(0, 2 * PI, _poziom(p, 24, 12, 8) + 1); K = np.stack([np.cos(f), 0 * f, np.sin(f)], 1); b.pasmo(K * r0 + e * h0, K * r1 + e * h1, c, jedn(K * (h1 - h0) + e * (r0 - r1)))
    for i in range(k):
        t = np.linspace(0, 1, _poziom(p, 7, 4, 2)); r = 70 + (R_WIR - 96) * t; f = 2 * PI * i / k + .62 * t ** 1.2; K = np.stack([np.cos(f), 0 * f, np.sin(f)], 1); G = np.stack([-np.sin(f), 0 * f, np.cos(f)], 1); sk = (.55 - .25 * t)[:, None]; w = (52 + 30 * t)[:, None]; S = K * r[:, None] + e * 34; A, C = S + (e + G * sk) * w, S - (e + G * sk) * w; no = jedn(np.cross(A[-1] - C[0], K)); g = 3.4 * no
        b.pasmo(A + g, C + g, PORC, no); b.pasmo(A - g, C - g, PORC_C, -no); b.pasmo(A + g, A - g, ZLOTO, e)
    if p == 0:
        for i in range(28): f = 2 * PI * i / 28; K = np.array([math.cos(f), 0, math.sin(f)]); t = np.cross(e, K); c = K * (R_WIR - 32) + e * 52; b.czworokaty([[c + t * x + e * y for x, y in ((-9, -30), (9, -30), (9, 30), (-9, 30))]], GRAFIT if i % 2 else MIEDZ, -K)
    return b


def lopatki(p):
    """Wirnik obręczowy w ramieniu (obraca się): wieniec z magnesami, które widać między cewkami, i siedem łopatek w wodzie. Promień słupa wody = 100, oś Z."""
    b = Siatka(); obrecz(b, (0, 0, 0), (0, 0, 1.), 108, 122, 34, ZLOTO, _poziom(p, 20, 14, 8), ZLOTO)
    if p == 2: return b
    if p == 0:
        for i in range(16): f = 2 * PI * i / 16; K = np.array([math.cos(f), math.sin(f), 0]); t = np.array([-K[1], K[0], 0]); b.czworokaty([[K * 123.5 + t * x + np.array([0, 0, y]) for x, y in ((-13, -14), (13, -14), (13, 14), (-13, 14))]], STAL if i % 2 else GRAFIT, K)
    for i in range(7):
        t = np.linspace(0, 1, _poziom(p, 4, 2, 2)); f = 2 * PI * i / 7 + .5 * t; r = 109 - 62 * t; K = np.stack([np.cos(f), np.sin(f), 0 * f], 1); G = np.stack([-np.sin(f), np.cos(f), 0 * f], 1); D = (np.array([0, 0, 1.]) + G * .8) * (15 - 5 * t)[:, None]; S = K * r[:, None]; no = jedn(np.cross(S[-1] - S[0], D[0])); b.pasmo(S + D, S - D, ZLOTO, no); b.pasmo(S + D, S - D, ZLOTO, -no)
    return b


def stopa(b, p):
    """Korzeń pompy: rozlany u dołu pień, który u góry rozchodzi się w kołyskę pod muszlą, i dwie rury ssące z pokładu do osi wirnika."""
    n, m = _poziom(p, 15, 8, 5), _poziom(p, 25, 13, 9); t = np.linspace(0, 1, n); f = np.linspace(0, 2 * PI, m); z = -20 + 1330 * t; rx = 215 + 330 * (1 - t) ** 3.2 + 150 * gl(.45, 1, t) ** 1.6; ry = 190 + 330 * (1 - t) ** 3.2 - 40 * gl(.6, 1, t); O = np.stack([SR + 60 * (1 - t) ** 2, YC + 190 * (1 - t) ** 1.5 + 20, z], 1)
    R = O[:, None] + np.stack([rx[:, None] * np.cos(f), ry[:, None] * np.sin(f), np.zeros((n, m))], 2); skora(b, R, _odcienie(n - 1, m - 1, 2, 4), 1, O)
    # kołyska: dwa rogi obejmujące muszlę z przodu i z tyłu
    for y, sz in ((-205, 1.0), (215, 1.0)):
        k = np.linspace(-1, 1, _poziom(p, 25, 13, 7)); g = -PI / 2 + k * 1.22; r = R_WIR + 12 + 2 * (A0 + (A1 - A0) * (g / (2 * PI) + 1)) + 26; C = np.stack([SR + r * np.cos(g), np.full(len(k), YC + y), ZC + r * np.sin(g)], 1); a = (74 * (1 - np.abs(k) ** 2.4) + 3)[:, None]; T, F, B = ramy(C, (0, np.sign(y), 0)); h = np.linspace(0, 2 * PI, _poziom(p, 11, 7, 5)); skora(b, przekroj(C, F, B, a * np.cos(h) * .8, a * np.sin(h) * .55), PORC, 1, C)
        if p < 2: skora(b, przekroj(C, F, B, a * np.array([-.19, .19]) * .8, a * np.array([.60, .60])), LINIA, 1, C)
    if p < 2:
        for h, r in ((210, 1.0), (640, 1.0)):
            i = np.interp(h, z, np.arange(n)); g = lambda A: np.interp(i, np.arange(n), A); c = np.array([g(O[:, 0]), g(O[:, 1]), h]); K = np.stack([g(rx) * 1.012 * np.cos(f), g(ry) * 1.012 * np.sin(f), 0 * f], 1); b.pasmo(c + K, c + K + (0, 0, 17), ZLOTO, jedn(K))
    for x in (-150, 150):      # rury ssące po plecach pnia
        C = krzywa([(SR + x * 2.2, YC + 760, -10), (SR + x * 1.9, YC + 610, 170), (SR + x * 1.35, YC + 440, 700), (SR + x * 1.1, YC + 440, 1330), (SR + x * .8, YC + 420, 1720), (SR + x * .3, YC + 280, ZC)], _poziom(p, 19, 10, 5)); b.rura(C, 62, GRANAT, _poziom(p, 12, 8, 5))
        if p < 2:
            T = jedn(np.gradient(C, axis=0))
            for i in range(1, len(C) - 2, _poziom(p, 2, 3, 1)): obrecz(b, C[i], T[i], 60, 74, 26, ZLOTO, _poziom(p, 8, 6, 6))
    if p == 0: _sterownia(b)


def _sterownia(b):
    """Jedyne okna: mała sterownia z tarasem na boku pnia, z widokiem na wirnik, i winda wzdłuż pnia."""
    S = np.array([SR - 300, YC - 60, 960.0]); b.toczona(S, [(10, -70, PORC), (58, -30, PORC), (74, 0, ZLOTO), (76, 4, PORC), (60, 5, (.02, .03, .04, .35)), (60, 15, PORC), (70, 16, PORC), (70, 19, (.02, .03, .04, .35)), (56, 19, (.02, .03, .04, .35)), (52, 30, PORC), (60, 32, PORC), (38, 42, PORC), (4, 47, None)], 28); b.toczona(S, [(73.4, 4, ZLOTO), (73.4, 5.2, None)], 28)
    for i in range(12): f = 2 * PI * i / 12; c = S + (67 * math.cos(f), 67 * math.sin(f), 4.3); b.czworokaty([[c + (x, y, 0) for x, y in ((-1.6, -1.6), (1.6, -1.6), (1.6, 1.6), (-1.6, 1.6))]], LAMPA, (0, 0, 1))


def _lustro(b, R, ziarno):
    """Lustro wody z falą w normalnych: na gładkiej tafli tej wielkości Słońce robi jedną białą plamę."""
    n, m = R.shape[:2]; g = np.random.default_rng([78, ziarno]); N = np.concatenate([g.normal(0, .075, (n, m, 2)), np.ones((n, m, 1))], 2); q = lambda A: np.stack([A[:-1, :-1], A[1:, :-1], A[1:, 1:], A[:-1, 1:]], 2).reshape(-1, 4, 3); b.czworokaty(q(R), WODA, jedn(q(N)))


def misa(p):
    """Sierpowa misa między ramionami: porcelanowa łódź z turkusowym lustrem. Środek wargi jest niższy i tylko tędy przelewa się woda."""
    b = Siatka(); n = _poziom(p, 53, 25, 13); u = np.linspace(-1, 1, n); x = 462 * u; q = np.sqrt(np.clip(1 - u * u, 0, 1)) ** .8; y0 = 205 * (1 - q) + 0 * u; y1 = 215 + 215 * q; gz = 30 + 215 * q; brzeg = 30 * gl(.52, .80, np.abs(u)) + 95 * gl(.6, 1, np.abs(u)) ** 1.4; Z0 = np.full(n, WARGA)
    pr = lambda t, z, wys=0, m=0.0: np.stack([np.broadcast_to(x[:, None], (n, len(t))), (y0 + 0 * u)[:, None] + (y1 - y0)[:, None] * np.asarray(t, float), Z0[:, None] + gz[:, None] * np.asarray(z, float) + brzeg[:, None] * np.asarray(wys, float) + np.asarray(m, float)], 2); sr = np.stack([x, (y0 + y1) / 2, Z0 - gz * .1], 1)
    m = _poziom(p, 15, 8, 5); f = np.linspace(0, PI, m); t, z = .5 - .53 * np.cos(f), -np.sin(f) ** .75; skora(b, pr(t, z, np.where(np.abs(np.cos(f)) > .98, 1, .6 * np.abs(np.cos(f)))), _odcienie(n - 1, m - 1, 3, 9), 1, sr)
    skora(b, pr([-.03, -.034, -.014, .02, .04], [0] * 5, [1] * 5, [-1, -14, 1, 1, -9]), ZLOTO, 1, sr); skora(b, pr([-.036, -.050], [-.16, -.07], [.9, 1]), LINIA, 1, sr); skora(b, pr([.036, .06, .08], [0, .0, -.3], [1, .6, 0], [-8, -8, 0]), PORC_C, -1, sr)
    t = np.linspace(-.012, .97, _poziom(p, 9, 5, 2)); _lustro(b, pr(t, 0 * t, 0 * t, 0 * t + 4.5), 11); skora(b, pr([.93, .945, .965], [-.2, .0, .24], [1, 1, 1]), PORC, -1, sr); skora(b, pr([.965, 1.0], [.24, .24], [1, 1]), PORC, 1, sr - (0, 0, 900)); skora(b, pr([1.0, 1.02, 1.03], [.24, .15, 0], [1, 1, 1]), PORC, 1, sr); skora(b, pr([.972, .992], [.262, .262], [1, 1]), LINIA, 1, sr - (0, 0, 900))
    if p < 2:      # stępka i żebra pod misą
        skora(b, pr(np.linspace(.40, .60, 3), [-1.0, -1.10, -1.0], [.0, 0, 0]), ZLOTO, 1, sr)
        for i in range(4, n - 4, _poziom(p, 4, 4, 1)):
            w = _poziom(p, 1, 1, 1) * 5.0; f = np.linspace(.12, PI - .12, _poziom(p, 13, 7, 4)); t, z = .5 - .53 * np.cos(f) * 1.02, -np.sin(f) ** .75 * 1.035; A = np.stack([np.full(len(f), x[i]), y0[i] + (y1[i] - y0[i]) * t, WARGA + gz[i] * z + brzeg[i] * .6 * np.abs(np.cos(f))], 1); c = sr[i]; b.pasmo(A - (w, 0, 0), A + (w, 0, 0), ZLOTO, jedn(A - c))
    if p == 0:      # rząd lamp nad lustrem i kładka z poręczą na tylnym brzegu
        for i in range(3, n - 3, 2): c = np.array([x[i], y1[i] - 5, WARGA + gz[i] * .20 + brzeg[i]]); b.czworokaty([[c + (-3, 0, -1.4), c + (3, 0, -1.4), c + (3, 0, 1.4), c + (-3, 0, 1.4)]], LAMPA, (0, -1, 0))
        K = np.stack([x, y1 + 6, WARGA + gz * .10 + brzeg], 1)[3:-3]; b.pasmo(K, K + (0, 14, 0), STAL, (0, 0, 1)); b.pasmo(K + (0, 14, 3.6), K + (0, 14, 4.6), ZLOTO, (0, 1, 0))
    return b


def zbiornik(p):
    """Sierpowy zbiornik na pokładzie za wzgórzami: tu zbiera się woda, zanim wezmą ją rury obu pomp."""
    b = Siatka(); n = _poziom(p, 41, 21, 9); f = np.linspace(-1.08, 1.08, n); R0, sz = 1180.0, 18 + 330 * np.sqrt(np.clip(1 - (f / 1.08) ** 2, 0, 1)) ** 1.2; O = np.stack([R0 * np.sin(f), YC + 560 + 620 * (np.cos(f) - .47), np.full(n, 0.0)], 1); K = np.stack([np.sin(f), np.cos(f) * .9, 0 * f], 1); K = jedn(K)
    pr = lambda t, z: O[:, None] + K[:, None] * (sz[:, None] * np.asarray(t, float))[..., None] + np.array([0, 0, 1.]) * np.broadcast_to(np.asarray(z, float), (n, len(t)))[..., None]
    skora(b, pr([-1.35, -1.16, -1.06, -1.0], [-10, 60, 112, 120]), PORC, 1, O - (0, 0, 200)); skora(b, pr([-1.0, -.97, -.93], [120, 120, 60]), PORC, 1, O - (0, 0, 200)); t = np.linspace(-.94, .94, _poziom(p, 7, 4, 2)); _lustro(b, pr(t, 0 * t + 84), 12); skora(b, pr([.93, .97, 1.0], [60, 120, 120]), PORC, 1, O - (0, 0, 200)); skora(b, pr([1.0, 1.06, 1.16, 1.35], [120, 112, 60, -10]), PORC, 1, O - (0, 0, 200))
    for t in ((-1.0, -.985), (.985, 1.0)): skora(b, pr(t, [123, 123]), LINIA, 1, O - (0, 0, 900))
    return b


def ramie(p):
    b = Siatka(); kanal(b, p); rog(b, p); pompy_ramienia(b, p); return b


def pompa(p):
    b = Siatka(); obudowa_wirnika(b, p); stopa(b, p); return b


def lustrzane(b):
    """Lewe ramię: odbicie w X. Kolejność narożników poprawia się razem z normalną."""
    w = Siatka()
    for P, N, C in zip(b.P, b.N, b.C): w.P.append(P[:, ::-1] * (-1, 1, 1)); w.N.append(N[:, ::-1] * (-1, 1, 1)); w.C.append(C[:, ::-1])
    return w


# ── Woda (dla `wodospady.js` i zderzeń) ──
STOPA = (18780.0, 10300.0, 1374.9)      # tu Welon uderza w grań od początku istnienia miasta
RZUT, POL = 125.0, 232.0                # ile woda odlatuje od wargi; połowa szerokości przelewu


def obroc(P):
    P = np.asarray(P, float); k = math.radians(KAT); c, s = math.cos(k), math.sin(k); return np.stack([P[..., 0] * c - P[..., 1] * s, P[..., 0] * s + P[..., 1] * c, P[..., 2]], -1)


def zero():
    """Miejsce modelu w planie (x, g): woda ma spaść dokładnie na dzisiejszą stopę."""
    d = obroc(np.array([0, -RZUT, 0.])); return STOPA[0] - d[0], STOPA[1] - d[1]


def slup(zn=1, krok=90.0):
    """Woda w ramieniu: od wylotu wirnika przez muszlę i ramię, na końcu łukiem do misy. → P (n, 3) lokalnie, promień (n)"""
    P, s, a, _ = tor(); L = s_na(WARGA + 70); q = np.linspace(110, L, int(L / krok)); O, r = os_wody(q); K = krzywa([O[-2], O[-1], (430, 170, WARGA + 104), (350, 178, WARGA + 60), (312, 182, WARGA + 2)], 12)[2:]; O = np.concatenate([O, K]); r = np.concatenate([r, np.linspace(r[-1], 30, len(K))]); r[:4] *= np.linspace(.3, 1, 4); O = O * (zn, 1, 1); return O, r
