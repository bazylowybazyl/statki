# KOLEJKA „PASAT” · wielka kolejka górska przez całe miasto rozrywki Palma Nova. Czysty numpy, bez bpy: kod gry przepisze to do modułu bez grafiki.
# Jedna belka z dwoma torami (tam i z powrotem) biegnie od Manty po „Wachlarz”; na obu końcach pętla nawrotowa ze stacją, w połowie stacja „Park”.
# Razem to jedna gładka krzywa zamknięta: tor wschodni (belka + ROZSTAW), nawrót wokół „Wachlarza”, tor zachodni (belka − ROZSTAW), nawrót przy Mancie.
# Osie jak w uklad.py: x wzdłuż lotu, g od kanału w głąb, h nad tarasem [m].
import math
import sys
from pathlib import Path
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'miasto-rozrywki')); sys.dont_write_bytecode = True
import uklad as U                                                              # noqa: E402

G = 9.81
DS = 5.0                                             # krok próbkowania osi [m]
ROZSTAW = 10.0                                       # oś toru od osi belki [m]
BELKA = dict(szer=38.0, wys=10.0, grzbiet=12.0)      # skrzydło z dwoma torami na grzbiecie; pod spodem linia światła
SKLAD = dict(dl=286.0, wagony=13, dl_wagonu=22.0, szer=14.0, wys=9.0, masa=4.6e6, cda=190.0, miejsc=1560)
OPOR_K = .5 * 1.2 * SKLAD['cda'] / SKLAD['masa']     # opór powietrza: a = K · v²  [1/m]
OPOR_MAG = .002                                      # opór lewitacji, ułamek g
GRANICE = dict(pion=(-1.2, 5.0), bok=1.5)            # przeciążenia pasażera [g]
N_SKLADOW = 16

# ── Plan belki: punkty (x, g), przez które przechodzi oś. Wysokość osobno, jako ciąg szczytów i dolin. ──
PLAN = [(2450, 1050), (2900, 1050), (3600, 1045), (4600, 1000), (5750, 1070), (6950, 1150), (7900, 1380), (8800, 1690), (9909, 1975), (10880, 1820),
        (11900, 1520), (12840, 1170), (13800, 1150), (14700, 1420), (15800, 1900), (16500, 2050), (17350, 2075), (17950, 2030), (18300, 1880),
        (20050, 800), (20800, 735), (21500, 645), (22300, 500), (23300, 520), (24066, 720)]
KIER_KONCA = math.radians(20.0)
KIER_PETLI = math.radians(-30.0)
WJAZD_PETLI = (18700.0, 1640.0)                      # tu, na prostej, zaczyna się pionowa pętla
X_PETLI = WJAZD_PETLI[0]                                    # tu, na prostej, stoi pionowa pętla
WYS = [(2450, 46), (3650, 46), (6100, 1250), (9150, -640), (10500, -560), (14150, 620), (15950, 56), (17350, 54), (18700, 54), (20600, 60), (22450, 850), (23950, 46), (24066, 46)]
PETLA = dict(wys=880.0, zejscie=90.0, ostrosc=.50)   # pionowa pętla: wysokość, przesunięcie w bok między wjazdem a wyjazdem, kształt (1 = czysta klotoida)
NAWROT_W = dict(R=700.0, L=1100.0)                   # pętla nawrotowa wokół „Wachlarza”: promień i odległość środka od końca belki
NAWROT_Z = dict(R=330.0, L=640.0)                    # pętla nawrotowa przy Mancie
STACJE = dict(zachod=dict(nazwa='Stacja „Manta”', czesc='nawrot_z', u=.50, postoj=40.0), park=dict(nazwa='Stacja „Park”', x=17350.0, postoj=40.0), wschod=dict(nazwa='Stacja „Wachlarz”', czesc='nawrot_w', u=.20, postoj=40.0))


def _gladko5(t): t = np.clip(t, 0, 1); return t * t * t * (t * (6 * t - 15) + 10)


def splajn(P, t0=None, t1=None, krok=1.0):
    """Krzywa sześcienna klasy C2 przez punkty P (n × k), parametr po cięciwach; t0, t1 — kierunki na końcach (bez nich koniec „naturalny”).
    Zwraca punkty co ok. `krok` metrów."""
    P = np.asarray(P, float); n = len(P); h = np.linalg.norm(np.diff(P, axis=0), axis=1); t = np.concatenate([[0], np.cumsum(h)]); A = np.zeros((n, n)); B = np.zeros(P.shape)
    for i in range(1, n - 1): A[i, i - 1], A[i, i], A[i, i + 1] = h[i - 1], 2 * (h[i - 1] + h[i]), h[i]; B[i] = 6 * ((P[i + 1] - P[i]) / h[i] - (P[i] - P[i - 1]) / h[i - 1])
    if t0 is None: A[0, 0] = 1
    else: A[0, 0], A[0, 1] = 2 * h[0], h[0]; B[0] = 6 * ((P[1] - P[0]) / h[0] - np.asarray(t0, float))
    if t1 is None: A[-1, -1] = 1
    else: A[-1, -2], A[-1, -1] = h[-1], 2 * h[-1]; B[-1] = 6 * (np.asarray(t1, float) - (P[-1] - P[-2]) / h[-1])
    M = np.linalg.solve(A, B); q = np.linspace(0, t[-1], int(t[-1] / krok) + 2); i = np.clip(np.searchsorted(t, q, 'right') - 1, 0, n - 2); hh = h[i][:, None]; a = ((t[i + 1] - q) / h[i])[:, None]; b = 1 - a
    return a * P[i] + b * P[i + 1] + ((a ** 3 - a) * M[i] + (b ** 3 - b) * M[i + 1]) * hh ** 2 / 6


def rowno(P, ds=DS):
    """Te same punkty w równych odstępach po długości."""
    d = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]); n = int(round(d[-1] / ds)); s = np.linspace(0, d[-1], n + 1); return np.stack([np.interp(s, d, P[:, k]) for k in range(P.shape[1])], 1)


def petla_pionowa(wys, zejscie, ostrosc, krok=1.0):
    """Pętla w kształcie łzy: krzywizna rośnie od zera na dole do największej na szczycie (klotoida), więc wjazd nie szarpie.
    Zwraca (wzdłuż, w bok, w górę) od punktu wjazdu; kierunek wjazdu i wyjazdu ten sam."""
    u = np.linspace(0, 1, 4001); f = np.sin(math.pi * u) ** ostrosc * _gladko5(u / .12) * _gladko5((1 - u) / .12); psi = np.concatenate([[0], np.cumsum((f[1:] + f[:-1]) / 2)]); psi *= 2 * math.pi / psi[-1]
    a = np.concatenate([[0], np.cumsum(np.cos((psi[1:] + psi[:-1]) / 2))]); z = np.concatenate([[0], np.cumsum(np.sin((psi[1:] + psi[:-1]) / 2))]); sk = wys / z.max(); S = sk * len(u)
    P = np.stack([a * sk, zejscie * _gladko5(u), z * sk], 1); return rowno(P, krok), S


def _belka():
    """Oś belki z dwoma torami, od końca przy Mancie po koniec przy „Wachlarzu”: (punkty co DS, indeksy początku i końca pionowej pętli).
    Plan składa się z dwóch krzywych: do wjazdu w pętlę i od wyjazdu z niej; obie mają tam kierunek pętli."""
    e = np.array([math.cos(KIER_PETLI), math.sin(KIER_PETLI)]); lat = np.array([e[1], -e[0]]); L, _ = petla_pionowa(PETLA['wys'], PETLA['zejscie'], PETLA['ostrosc']); wj = np.array(WJAZD_PETLI); wy = wj + L[-1, 0] * e + L[-1, 1] * lat
    pk = np.array(PLAN, float); A = splajn(np.vstack([pk[pk[:, 0] < wj[0] - 200], wj - 150 * e, wj]), (1, 0), e); B = splajn(np.vstack([wy, wy + 150 * e, pk[pk[:, 0] > wy[0] + 200]]), e, (math.cos(KIER_KONCA), math.sin(KIER_KONCA)))
    pl = np.vstack([A, B]); c = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(pl, axis=0), axis=1))]); c[len(A):] -= c[len(A)] - c[len(A) - 1]
    kx, kh = np.array(WYS, float).T; kc = np.where(kx <= wj[0], np.interp(kx, A[:, 0], c[:len(A)]), np.interp(kx, B[:, 0], c[len(A):])); h = np.full(len(c), kh[0])
    for i in range(len(kc) - 1): m = (c >= kc[i]) & (c <= kc[i + 1]); h[m] = kh[i] + (kh[i + 1] - kh[i]) * _gladko5((c[m] - kc[i]) / max(1e-6, kc[i + 1] - kc[i]))
    P = np.column_stack([pl, h]); i = len(A) - 1; Q = np.column_stack([wj[0] + L[:, 0] * e[0] + L[:, 1] * lat[0], wj[1] + L[:, 0] * e[1] + L[:, 1] * lat[1], P[i, 2] + L[:, 2]])
    A3 = rowno(P[:i + 1]); Qr = rowno(Q); B3 = rowno(P[i + 1:]); return np.concatenate([A3[:-1], Qr[:-1], B3]), len(A3) - 1, len(A3) + len(Qr) - 2


def _nawrot(koniec, os, lat, R, L, h):
    """Pętla nawrotowa w kształcie łzy: z punktu `koniec` + ROZSTAW·lat wokół koła o promieniu R i wraca w `koniec` − ROZSTAW·lat. `os` — kierunek od końca belki."""
    c = koniec + L * os; a = math.pi - math.acos(R / L); f = np.linspace(a, -a, 15); p0 = koniec + ROZSTAW * lat; p1 = koniec - ROZSTAW * lat
    K = [p0, p0 + 70 * os] + [c + R * (math.cos(q) * os + math.sin(q) * lat) for q in f] + [p1 + 70 * os, p1]; pl = splajn(np.array(K), os, -os); return rowno(np.column_stack([pl, np.full(len(pl), h)]))


def _rama(P, zamknieta=False):
    """Styczna i wektor krzywizny dT/ds w punktach łamanej o równym kroku."""
    T = np.gradient(P, axis=0); T /= np.linalg.norm(T, axis=1, keepdims=True); K = np.gradient(T, axis=0) / DS; return T, K


def _wygladz(a, sigma):
    n = int(3 * sigma / DS); w = np.exp(-.5 * (np.arange(-n, n + 1) * DS / sigma) ** 2); w /= w.sum(); return np.stack([np.convolve(np.pad(a[:, k], n, 'edge'), w, 'valid') for k in range(a.shape[1])], 1)


def _jazda(h_sr, strefy, postoje, v0=0.0):
    """Prędkość wzdłuż obiegu z energii: grawitacja na średniej wysokości całego składu, opór powietrza i lewitacji, a w strefach napędu magnetycznego
    v² zmienia się liniowo do zadanej prędkości na końcu strefy. Zwraca (v, przyspieszenie styczne, siła napędu na kilogram, czas)."""
    n = len(h_sr); v2 = np.zeros(n); v2[0] = v0 * v0; lsm = np.zeros(n); cel = {a: (b, w) for a, b, w in strefy}; koniec, w_k, a_net = -1, 0, 0.0
    for i in range(n - 1):
        bierny = -G * (h_sr[i + 1] - h_sr[i]) / DS - OPOR_K * v2[i] - OPOR_MAG * G
        if i in cel: koniec, w_k = cel[i]; a_net = (w_k * w_k - v2[i]) / (2 * DS * (koniec - i))
        if i < koniec: v2[i + 1] = v2[i] + 2 * DS * a_net; lsm[i] = a_net - bierny
        else: v2[i + 1] = v2[i] + 2 * DS * bierny
        if v2[i + 1] < 1.0 and i + 1 not in postoje and not (i < koniec) and i < n - 3: raise ValueError(f'skład staje w punkcie {i + 1} (wysokość {h_sr[i + 1]:.0f} m)')
        v2[i + 1] = max(v2[i + 1], 0.0)
    v = np.sqrt(v2); a = np.gradient(v2, DS) / 2; vs = np.maximum((v[1:] + v[:-1]) / 2, 2.0); t = np.concatenate([[0], np.cumsum(DS / vs)])
    for i, T_ in sorted(postoje.items()): t[i + 1:] += T_
    return v, a, lsm, t


_PAMIEC = {}
def kolejka():
    """Cała kolejka policzona raz. Słownik:
      belka: os (n × 3), T, bok, gora (ramy z przechyleniem), s — belka z dwoma torami; petla (i0, i1) — indeksy pionowej pętli
      obieg: os (m × 3) — zamknięta oś toru w kolejności jazdy od stacji „Manta”; T, bok, gora; s, v, t, a_st, naped, g_pion, g_bok, g_wzdl, czesc (0 tor wschodni, 1 nawrót „Wachlarz”, 2 tor zachodni, 3 nawrót „Manta”)
      okres — czas pełnego obiegu ze stacjami [s]; stacje — lista (nazwa, indeks w obiegu, punkt)"""
    if _PAMIEC: return _PAMIEC
    S, i0, i1 = _belka(); n = len(S); T, K = _rama(S); z = np.array([0, 0, 1.0])
    lat0 = np.cross(T[0], z); lat0 /= np.linalg.norm(lat0); lat1 = np.cross(T[-1], z); lat1 /= np.linalg.norm(lat1)
    NW = _nawrot(S[-1, :2], T[-1, :2] / np.linalg.norm(T[-1, :2]), lat1[:2], NAWROT_W['R'], NAWROT_W['L'], S[-1, 2]); NZ = _nawrot(S[0, :2], -T[0, :2] / np.linalg.norm(T[0, :2]), -lat0[:2], NAWROT_Z['R'], NAWROT_Z['L'], S[0, 2])
    iz = int(STACJE['zachod']['u'] * len(NZ)); NZa, NZb = NZ[iz:], NZ[:iz + 1]                    # obieg zaczyna się na stacji „Manta”
    czesci = [(3, NZa), (0, S), (1, NW), (2, S[::-1]), (3, NZb)]; O = np.concatenate([c[1][:-1] for c in czesci]); cz = np.concatenate([np.full(len(c[1]) - 1, c[0]) for c in czesci]); m = len(O)
    pocz = np.cumsum([0] + [len(c[1]) - 1 for c in czesci]); TO = np.concatenate([_rama(c[1])[0][:-1] for c in czesci]); KO = np.concatenate([_rama(c[1])[1][:-1] for c in czesci])
    # średnia wysokość składu (okno długości składu), obieg zamknięty
    k = int(SKLAD['dl'] / DS / 2); hp = np.concatenate([O[-k:, 2], O[:, 2], O[:k, 2]]); h_sr = np.convolve(hp, np.ones(2 * k + 1) / (2 * k + 1), 'valid')
    def ix(x, czesc): j = int(np.searchsorted(S[:i0, 0], x)) if x < S[i0, 0] else i1 + int(np.searchsorted(S[i1:, 0], x)); return pocz[1] + j if czesc == 0 else pocz[3] + (n - 1 - j)
    def iu(u, czesc): return pocz[2] + int(u * (len(NW) - 1)) if czesc == 1 else (pocz[4] + int(u * (len(NZ) - 1)) if u < STACJE['zachod']['u'] else int((u - STACJE['zachod']['u']) * (len(NZ) - 1)))
    st_p_w, st_p_z, st_w = ix(STACJE['park']['x'], 0), ix(STACJE['park']['x'], 2), iu(STACJE['wschod']['u'], 1)
    strefy = [(0, iu(.80, 3), V['nawrot_z']), (iu(.80, 3), pocz[1], V['nawrot_z']),                                              # wyjazd ze stacji „Manta” i dojazd do belki
              (ix(2450, 0), ix(4350, 0), V['start_w']),                                                                        # katapulta wschodnia: na Grzbiet
              (ix(16100, 0), st_p_w, 0.0), (st_p_w, ix(18640, 0), V['petla_w']),                                               # hamowanie i start ze stacji „Park”
              (ix(23280, 0), pocz[2], V['nawrot_w']), (pocz[2], st_w, 0.0), (st_w, iu(.42, 1), V['nawrot_w'] + 8), (iu(.42, 1), pocz[3], V['nawrot_w'] + 8),   # wokół „Wachlarza”
              (ix(24066, 2), ix(23230, 2), V['start_z']),                                                                      # katapulta zachodnia: na łuk nad mariną
              (ix(20450, 2), ix(19700, 2), V['petla_z']),                                                                      # dopęd przed pętlą
              (ix(18640, 2), st_p_z, 0.0), (st_p_z, ix(15950, 2), V['bastion_z']),                                             # stacja „Park” w drugą stronę
              (ix(12600, 2), ix(9300, 2), V['dno_z']),                                                                         # dopęd na dnie Zapadliska: bez niego skład nie wejdzie na Grzbiet
              (ix(3700, 2), pocz[4], V['nawrot_z']), (pocz[4], iu(.30, 3), V['nawrot_z']), (iu(.30, 3), m - 1, 0.0)]
    postoje = {st_p_w: STACJE['park']['postoj'], st_w: STACJE['wschod']['postoj'], st_p_z: STACJE['park']['postoj']}
    v, a, lsm, t = _jazda(np.append(h_sr, h_sr[0]), [(int(p), int(q), w) for p, q, w in strefy], postoje); v, a, lsm, t_k = v[:-1], a[:-1], lsm[:-1], t[-1] + STACJE['zachod']['postoj']; t = t[:-1]
    # przechylenie belki: „góra” siedzenia idzie za siłą odczuwaną przy średniej prędkości obu kierunków
    v2b = np.zeros(n); v2b += v[pocz[1]:pocz[1] + n] ** 2 if pocz[1] + n <= m else 0; v2z = v[pocz[3]:pocz[3] + n - 1] ** 2; v2b[1:] += v2z[::-1][:n - 1]; v2b[0] *= 2; v2b /= 2
    def gora(Tk, Kk, v2, U0=z):
        f = v2[:, None] * Kk + G * (z - (Tk @ z)[:, None] * Tk); f -= (f * Tk).sum(1, keepdims=True) * Tk; f = _wygladz(f, 60.0); Uu = np.zeros_like(Tk); u = U0 - (U0 @ Tk[0]) * Tk[0]; u /= np.linalg.norm(u)
        for i in range(len(Tk)):
            u = u - (u @ Tk[i]) * Tk[i]; u /= np.linalg.norm(u); d = np.linalg.norm(f[i])
            if d > .35 * G: q = f[i] / d; q = q if q @ u > 0 else -q; w_ = min(1.0, (d / G - .35) * 2.5); u = u + w_ * (q - u); u /= np.linalg.norm(u)
            Uu[i] = u
        Uu = _wygladz(Uu, 110.0); Uu -= (Uu * Tk).sum(1, keepdims=True) * Tk; return Uu / np.linalg.norm(Uu, axis=1, keepdims=True)
    UB = gora(T, K, v2b); LB = np.cross(T, UB)
    UO = np.zeros_like(O); UO[pocz[1]:pocz[2]] = UB[:-1]; UO[pocz[3]:pocz[4]] = UB[::-1][:-1]
    for p, q in ((pocz[2], pocz[3]), (pocz[4], m), (0, pocz[1])): UO[p:q] = gora(TO[p:q], KO[p:q], v[p:q] ** 2)
    k2 = 12; w2 = np.exp(-.5 * (np.arange(-k2, k2 + 1) / 5.0) ** 2); w2 /= w2.sum(); UO = np.stack([np.convolve(np.concatenate([UO[-k2:, q], UO[:, q], UO[:k2, q]]), w2, 'valid') for q in range(3)], 1)      # styki części: bez skoku przechyłu
    UB = UO[pocz[1]:pocz[1] + n].copy(); UB[:-1] += UO[pocz[3]:pocz[4]][::-1][:n - 1][::1] * 0; UB[1:] += UO[pocz[3]:pocz[4]][::-1]; UB[0] *= 2; UB -= (UB * T).sum(1, keepdims=True) * T; UB /= np.linalg.norm(UB, axis=1, keepdims=True); LB = np.cross(T, UB)
    UO[pocz[1]:pocz[2]] = UB[:-1]; UO[pocz[3]:pocz[4]] = UB[::-1][:-1]; UO -= (UO * TO).sum(1, keepdims=True) * TO; UO /= np.linalg.norm(UO, axis=1, keepdims=True)
    for p_, q_ in ((pocz[2], pocz[3]), (pocz[4], m), (0, pocz[1])):                                                                 # nawroty: rama dochodzi płynnie do ramy belki
        for j in range(14):
            w_ = float(_gladko5(j / 14))
            if p_ > 0: UO[p_ + j] = UO[p_ - 1] * (1 - w_) + UO[p_ + j] * w_
            if q_ < m: UO[q_ - 1 - j] = UO[q_ % m] * (1 - w_) + UO[q_ - 1 - j] * w_
    UO -= (UO * TO).sum(1, keepdims=True) * TO; UO /= np.linalg.norm(UO, axis=1, keepdims=True)
    LO = np.cross(TO, UO); f = (v ** 2)[:, None] * KO + a[:, None] * TO + G * z; gp, gb, gw = (f * UO).sum(1) / G, (f * LO).sum(1) / G, (f * TO).sum(1) / G
    # oś toru: belka ± ROZSTAW w bok (w ramie przechylonej); nawroty są już osią toru
    OT = O.copy(); OT[pocz[1]:pocz[2]] += ROZSTAW * LO[pocz[1]:pocz[2]]; OT[pocz[3]:pocz[4]] += ROZSTAW * LO[pocz[3]:pocz[4]]
    st = [(STACJE['zachod']['nazwa'], 0, OT[0]), (STACJE['park']['nazwa'] + ' (tor wschodni)', st_p_w, OT[st_p_w]), (STACJE['wschod']['nazwa'], st_w, OT[st_w]), (STACJE['park']['nazwa'] + ' (tor zachodni)', st_p_z, OT[st_p_z])]
    _PAMIEC.update(belka=dict(os=S, T=T, bok=LB, gora=UB, s=np.arange(n) * DS, petla=(i0, i1), v_sr=np.sqrt(v2b)), obieg=dict(os=OT, belka=O, T=TO, bok=LO, gora=UO, s=np.arange(m) * DS, v=v, t=t, a_st=a, naped=lsm, g_pion=gp, g_bok=gb, g_wzdl=gw, czesc=cz, pocz=pocz),
                   okres=float(t_k), stacje=st, strefy=[(int(p), int(q), w) for p, q, w in strefy], nawroty=(NW, NZ), dlugosc=m * DS)
    return _PAMIEC


# Prędkości zadane na końcach stref napędu [m/s]
V = dict(nawrot_z=46.0, start_w=147.0, petla_w=152.0, nawrot_w=62.0, start_z=117.0, petla_z=153.0, bastion_z=124.0, dno_z=208.0)


def sklady(t, n=N_SKLADOW):
    """Położenia składów w chwili t [s]: lista (s w obiegu [m], punkt (x, g, h), styczna, góra, prędkość [m/s]). Składy jadą co okres / n."""
    K = kolejka(); o = K['obieg']; w = []
    for k in range(n):
        tk = (t + k * K['okres'] / n) % K['okres']; i = int(np.clip(np.searchsorted(o['t'], tk, 'right') - 1, 0, len(o['t']) - 1)); j = (i + 1) % len(o['t']); dt = (o['t'][j] if j else K['okres']) - o['t'][i]
        q = 0.0 if dt > 5 or dt <= 0 else min(1.0, (tk - o['t'][i]) / dt); P = o['os'][i] + (o['os'][j] - o['os'][i]) * q; w.append(((i + q) * DS, P, o['T'][i], o['gora'][i], float(o['v'][i]) if dt <= 5 else 0.0))
    return w


def wagony(s_czola):
    """Środki i ramy wagonów składu, którego czoło jest w punkcie s obiegu: (punkty k × 3, styczne, góry)."""
    o = kolejka()['obieg']; m = len(o['s']); i = ((s_czola - (np.arange(SKLAD['wagony']) + .5) * SKLAD['dl_wagonu']) / DS).astype(int) % m; return o['os'][i], o['T'][i], o['gora'][i]


def podpory():
    """Podpory: rzadkie maszty. Lista słowników: rodzaj ('maszt' pojedynczy z wysięgiem, 'osc' dwa ramiona schodzące się nad belką, 'wspornik' ze ściany Zapadliska,
    'kolyska' — maszt trzymający pionową pętlę z zewnątrz, z ramionami `ramiona`), s — miejsce na belce, glowa (x, g, h) pod belką, stopy [(x, g, h), …]."""
    K = kolejka(); b = K['belka']; S, n = b['os'], len(b['os']); i0, i1 = b['petla']; w = []; s_ost = -1e9
    def grunt(x, g): return float(U.wysokosc(np.array([[x]]), np.array([[g]]))[0, 0])
    i = 30
    while i < n - 20:
        x, g, h = S[i]; d = h - grunt(x, g)
        if i0 - 20 < i < i1 + 20: i = i1 + 20; continue
        if 20650 < x < 23750 and min(abs(x - q) for q in U.POMOSTY) < 300: i += 4; continue                   # nie w osi pomostów mariny
        rozstaw = 620.0 if d < 200 else (760.0 if d < 600 else 900.0)
        if i * DS - s_ost < rozstaw: i += 4; continue
        # miejsce stopy: woda i ląd tak, w Zapadlisku tylko na półce (nie nad dnem i nie w rowie Koła)
        zap = float(U.zapad(np.array([[x]]), np.array([[g]]))[0, 0]) > 0; gr = grunt(x, g)
        if zap and gr < -1700: i += 4; continue
        lat = b['bok'][i].copy(); lat[2] = 0; lat /= np.linalg.norm(lat) + 1e-9; glowa = S[i] - b['gora'][i] * BELKA['wys']
        if zap:
            q = float(U.zapad_q(np.array([[x]]), np.array([[g]]))[0, 0]); kat = math.atan2((g - U.ZAPAD['g']) / U.ZAPAD['b'], (x - U.ZAPAD['x']) / U.ZAPAD['a']); qs = min([p for p, _ in U.PIETRA if p > q] or [1.0]); sx, sg = U.punkt_zapadu(qs + .004, kat); odl = math.hypot(sx - x, sg - g)
            hs = [hh for p, hh in U.PIETRA if p == qs]; kraw = U.H_BULWARU if qs == 1.0 else [hh for p, hh in U.PIETRA if p > qs][-1]
            if odl < 520 and kraw > glowa[2] - 420: w.append(dict(rodzaj='wspornik', s=i * DS, glowa=glowa, stopy=[np.array([sx, sg, min(kraw, glowa[2] + 60) - 150.0]), np.array([sx, sg, min(kraw, glowa[2] + 60) - 10.0])])); s_ost = i * DS; i += 4; continue
        if d > 330: r = .16 * d + 40; w.append(dict(rodzaj='osc', s=i * DS, glowa=glowa, stopy=[np.array([x + z_ * r * lat[0], g + z_ * r * lat[1], grunt(x + z_ * r * lat[0], g + z_ * r * lat[1])]) for z_ in (-1, 1)]))
        else: r = 30 + .10 * d; w.append(dict(rodzaj='maszt', s=i * DS, glowa=glowa, stopy=[np.array([x + r * lat[0], g + r * lat[1], grunt(x + r * lat[0], g + r * lat[1])])]))
        s_ost = i * DS; i += 4
    # pętlę trzymają z zewnątrz dwa pochylone maszty w jej płaszczyźnie, jak palce obręcz: bez cięgien przez środek, żeby nie udawała koła widokowego
    P = S[i0:i1]; e = S[i0 + 1] - S[i0 - 1]; e[2] = 0; e /= np.linalg.norm(e); a = (P - P[0]) @ e; H = P[:, 2].max() - P[0, 2]; sr = (a.min() + a.max()) / 2; bok = P[len(P) // 2] - P[0] - ((P[len(P) // 2] - P[0]) @ e) * e; bok[2] = 0
    for z_, kon in ((-1, a.min()), (1, a.max())):
        st = P[0] + bok + e * (kon + z_ * 190); st[2] = grunt(st[0], st[1]); top = P[0] + bok + e * (kon + z_ * 46); top[2] = P[0, 2] + .66 * H; m = (a - sr) * z_ > 0
        ram = [(top if f > .5 else st + (top - st) * (f / .66) * .92, P[m][np.argmin(np.abs(P[m, 2] - P[0, 2] - f * H))]) for f in (.24, .45, .66, .80)]; w.append(dict(rodzaj='kolyska', s=(i0 + i1) / 2 * DS, glowa=top, stopy=[st], ramiona=ram))
    return w


def raport():
    K = kolejka(); o = K['obieg']; b = K['belka']; v = o['v']; ruch = v > 1; L = []
    L.append(f'długość belki z dwoma torami {len(b["os"]) * DS / 1000:.2f} km; pełny obieg (tam, nawrót, z powrotem, nawrót) {K["dlugosc"] / 1000:.2f} km')
    L.append(f'czas obiegu {K["okres"]:.0f} s = {K["okres"] / 60:.1f} min, w tym postoje {sum(q["postoj"] for q in STACJE.values()) + STACJE["park"]["postoj"]:.0f} s; średnio w ruchu {K["dlugosc"] / (K["okres"] - 160):.0f} m/s')
    L.append(f'prędkość największa {v.max():.0f} m/s = {v.max() * 3.6:.0f} km/h; wysokość od {o["os"][:, 2].min():.0f} do {o["os"][:, 2].max():.0f} m')
    L.append(f'przeciążenie w pionie od {o["g_pion"][ruch].min():+.2f} do {o["g_pion"][ruch].max():+.2f} g; w bok do {np.abs(o["g_bok"][ruch]).max():.2f} g; wzdłuż od {o["g_wzdl"][ruch].min():+.2f} do {o["g_wzdl"][ruch].max():+.2f} g')
    o_t = o['t']; st = K['stacje']; L.append(f'czasy: „Manta” → „Park” {o_t[st[1][1]]:.0f} s, „Park” → „Wachlarz” {o_t[st[2][1]] - o_t[st[1][1]] - 40:.0f} s, „Wachlarz” → „Park” {o_t[st[3][1]] - o_t[st[2][1]] - 40:.0f} s, „Park” → „Manta” {K["okres"] - 40 - o_t[st[3][1]] - 40:.0f} s')
    L.append(f'napęd magnetyczny: {(np.abs(o["naped"]) > .2).sum() * DS / 1000:.1f} km toru, największa siła {np.abs(o["naped"]).max() / G:.2f} g; składów {N_SKLADOW}, co {K["okres"] / N_SKLADOW:.0f} s')
    dk = np.abs((np.gradient(o['gora'], axis=0) * o['bok']).sum(1)) / DS * v; i0, i1 = b['petla']; kat = np.degrees(np.arccos(np.clip(np.delete(b['gora'][:, 2], np.s_[i0:i1]), -1, 1))); L.append(f'przechylenie belki poza pętlą do {kat.max():.0f}°; obrót wokół osi do {np.degrees(dk[ruch]).max():.0f} °/s')
    return L


if __name__ == '__main__':
    K = kolejka(); o = K['obieg']; print('\n'.join(raport())); b = K['belka']; i0, i1 = b['petla']
    for nazwa, x in (('start', 3780), ('Grzbiet', 5750), ('dno', 8950), ('Koło', 9909), ('Bastion', 14150), ('łuk mariny', 22300)):
        j = int(np.searchsorted(b['os'][:i0, 0], x)) if x < b['os'][i0, 0] else i1 + int(np.searchsorted(b['os'][i1:, 0], x)); p = o['pocz']; print(f'  {nazwa:12} h {b["os"][j, 2]:6.0f}  na wschód {o["v"][p[1] + j]:5.0f} m/s, na zachód {o["v"][p[3] + len(b["os"]) - 1 - j]:5.0f} m/s')
    j = i0 + int(np.argmax(b['os'][i0:i1, 2])); p = o['pocz']; print(f'  szczyt pętli h {b["os"][j, 2]:.0f}: na wschód {o["v"][p[1] + j]:.0f}, na zachód {o["v"][p[3] + len(b["os"]) - 1 - j]:.0f} m/s; koniec pętli w ({b["os"][i1, 0]:.0f}, {b["os"][i1, 1]:.0f})')
    for nm, c in (('wsch', 0), ('nawrót W', 1), ('zach', 2), ('nawrót Z', 3)):
        m = (o['czesc'] == c) & (o['v'] > 1); i = np.argmax(o['g_pion'] * m); j = np.argmin(np.where(m, o['g_pion'], 9)); k = np.argmax(np.abs(o['g_bok']) * m); print(f'  {nm:9} pion max {o["g_pion"][i]:+.2f} g w x={o["os"][i, 0]:.0f}, min {o["g_pion"][j]:+.2f} g w x={o["os"][j, 0]:.0f}; bok {o["g_bok"][k]:+.2f} g w x={o["os"][k, 0]:.0f}')
    print('podpór', len(podpory()), {r: sum(1 for q in podpory() if q['rodzaj'] == r) for r in ('maszt', 'osc', 'wspornik', 'kolyska')})
