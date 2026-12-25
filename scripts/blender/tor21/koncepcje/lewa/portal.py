# PORTAL ZJAZDU: brama z porcelany i mosiądzu na końcu wykopu. Lico stoi w płaszczyźnie, w której kończy się otwór w pokładzie. Nad pokładem trzy koncentryczne
# pierścienie: przy otworze ościeżnica z głębokim kanałem złotego światła, dalej gładka opaska, a na skraju gruba porcelanowa obręcz, wysunięta ku nadlatującym
# o 142 m. Korona sięga 684 m nad pokład, więc łuk widać z kanału z kilku kilometrów. W kluczu opaski leży ekran (cel i czas jazdy). Pod pokładem gardziel,
# która z szerokości rowu przechodzi w przekrój rury. Z tyłu maszynownia wrót: czerpnie, zbiorniki, drabiny.
# Odmiany: `stromy` (31,6° w licu) i `dlugi` (21,8°). Osie: x = 0 w środku 240 m modułu (lico −120), y = 0 na osi szyny, z bezwzględne.
# Gardziel sięga pod pokładem dalej niż 240 m: rura zaczyna się w płaszczyźnie prostopadłej do szyny, więc jej strop jest 420 m za portalem.
import numpy as np
import miary_lewa as M
import rura_obrys as RO
from narz_lewa import *
from wykopy import SCIANA, KRAWEDZ, _dno

Z = M.POKLAD
TYL, LUK = 236.0, 372.0                              # głębokość części nad pokładem i wysokość łuku otworu nad pokładem
SKORUPA, CZASZA = 166.0, 150.0                       # tylna ściana kaptura (za nią maszynownia) i głębokość, na której łuk otworu schodzi pod pokład
PODEST, PODEST_X = 76.0, 208.0                       # podest maszynowni: wysokość i krawędź od lica; przykrywa strop gardzieli, który tam jest jeszcze nad pokładem
def _strop_min(x): return np.maximum(0, 140.0 - .66 * x)      # najniższy strop nad pokładem x m za licem: skrajnia 650 m nad osią stromego zjazdu i 12 m zapasu
ZEW_Y, ZEW_Z = 748.0, 684.0                          # obrys nad pokładem: wierzch −158
KL = 11                                              # klińców obręczy na ćwiartkę
EKRAN_Y, EKRAN_Z = 330.0, (-383.0, -269.0)           # pół szerokości ekranu i jego wysokość
KART = 360.0                                         # pół szerokości pola z ekranem


def _luk(f, y, z, wyk=2.0): return np.column_stack([y * np.maximum(np.cos(f), 0) ** (2 / wyk), Z + z * np.maximum(np.sin(f), 0) ** (2 / wyk)])
def _wew(f): return _luk(f, KRAWEDZ, LUK)
def _zew(f): return _luk(f, ZEW_Y, ZEW_Z, 2.5)
def _obie(P): L = P[::-1][1:].copy(); L[:, 0] *= -1; return np.concatenate([P, L])


def _rowno(n):
    """Kąty ćwiartki co równą drogę po środku łuku: klińce mają wszędzie tę samą szerokość."""
    f = np.linspace(0, math.pi / 2, 400); q = (_wew(f) + _zew(f)) / 2; d = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(q, axis=0), axis=1))]); return np.interp(np.linspace(0, d[-1], n), d, f)


def _fi():
    """Kąty 0…π z wąskimi spoinami między klińcami i znacznik spoiny na każdym odcinku."""
    k = _rowno(KL + 1); f, sp = [], []
    for a, b in zip(k, k[1:]): f += [a, a + .0045, a + (b - a) * .27, a + (b - a) * .51, a + (b - a) * .76]; sp += [True] + [False] * 4
    f = np.array(f + [k[-1]]); return np.concatenate([f, math.pi - f[::-1][1:]]), sp + sp[::-1]


# Przekrój od otworu na zewnątrz: (odległość [m] — dodatnia od otworu, ujemna od obrysu; wysunięcie ku nadlatującym; barwa do następnego; czy dzielą go spoiny)
SCIEZNICA = [(0, -70, MOS, 0), (0, 2, MOS, 0), (4, 11, GRA, 0), (8, 11, GRA, 0), (9, -4, ZLOTO, 0), (25, -4, GRA, 0), (26, 13, MOS, 0), (29, 17, PORC, 1), (35, 33, PORC, 1), (46, 42, PORC, 1), (57, 38, PORC, 1), (64, 24, MOS, 0), (66, 20, GRA, 0), (67, 1, ZLOTO, 0), (75, 1, GRA, 0), (76, 22, MOS, 0), (80, 27, KOSC, 1)]
OBRECZ = [(-86, 27, GRA, 0), (-84, 21, GRA, 0), (-80, 21, MOS, 0), (-79, 64, MOS, 0), (-76, 70, PORC, 1), (-72, 104, PORC, 1), (-60, 130, PORC, 1), (-43, 142, PORC, 1), (-25, 136, PORC, 1), (-9, 112, MOS, 0), (-4, 100, MOS, 0), (0, 92, KOSC, 1), (0, 34, MOS, 0), (0, 26, KOSC, 1), (0, -34, KOSC, 0), (-34, -34, KOSC, 0)]
def _w_kluczu(g): w_ = np.clip((np.sin(g) - .62) / .26, 0, 1); return w_ * w_ * (3 - 2 * w_)


def _pkt(o, d, f):
    """Punkt przekroju: `o` m od otworu (ujemne: od obrysu), `d` m ku nadlatującym, kąt `f` (0 od kosmosu, π od planety). W kluczu obręcz jest niższa: z kamery nad
    pokładem zasłaniałaby górę ekranu."""
    f = np.asarray(f, float); g = np.where(f > math.pi / 2, math.pi - f, f); a, b = _wew(g), _zew(g); v = b - a; W_ = np.linalg.norm(v, axis=1, keepdims=True); q = a + v / W_ * (o if o >= 0 and not (o == 0 and d in _ZEWN) else W_ + o); q[:, 0] *= np.where(f > math.pi / 2, -1, 1)
    return np.column_stack([-(d - max(d - 78.0, 0) * .62 * _w_kluczu(g)), q])


_ZEWN = {92, 34, 26, 20, -34}                        # wysunięcia punktów na samym obrysie (odległość 0 liczona od zewnątrz)


def tarcza():
    """Pierścienie nad pokładem, licem ku nadlatującym (−x), i ich stopy."""
    f, sp = _fi(); PR = SCIEZNICA + OBRECZ; P = np.stack([_pkt(o, d, f) for o, d, *_ in PR], 1)
    siec_ku(P, lambda i, j: GRA if sp[i] and PR[j][3] else PR[j][2], (-1, 0, 0), kat=32)
    for s in (1, -1):                                                        # stopa obręczy: cokół z mosiężną opaską, z którego łuk wyrasta
        kostka(-158, 30, s * 652, s * 750, Z, Z + 34, PORC, 10); kostka(-151, 24, s * 657, s * 746, Z + 34, Z + 41, MOS); kostka(-146, 20, s * 662, s * 743, Z + 41, Z + 66, KOSC, 14)
        q = Lico((0, 0, 0), (0, 1, 0), (0, 0, 1), (-1, 0, 0)); a, b = sorted((s * 672, s * 734)); q.kostka(a, b, Z + 11, Z + 19, 158, 159.2, CIEPLO); reflektor((-196, s * 700, Z + 40), (.35, -s * .10, 1), 9000)
        # kinkiety na opasce: plama światła na porcelanie między pierścieniami, zamiast kreski
        for g in (.34, .72):
            c = _pkt(80, 27, [g if s > 0 else math.pi - g])[0]; e = _pkt(-86, 27, [g if s > 0 else math.pi - g])[0]; m_ = (c + e) / 2; L_ = Lico((m_[0], 0, 0), (0, 1, 0), (0, 0, 1), (-1, 0, 0)); kinkiet(L_, m_[1], m_[2] - 14, 3600, sz=9)


def fronton():
    """Pole z ekranem w kluczu opaski: płyta wystaje z niej o kilka metrów, wokół ekranu rama, pod nim półka z oprawami, po bokach znak toru. → warstwa ekranu."""
    F = Lico((0, 0, 0), (0, 1, 0), (0, 0, 1), (-1, 0, 0)); (z0, z1), y = EKRAN_Z, EKRAN_Y; g = np.linspace(0, math.pi, 721)
    def brzeg(o, d, n=17): q = _pkt(o, d, g); m = np.interp(np.linspace(KART, -KART, n), q[::-1, 1], q[::-1, 2]); return np.column_stack([np.linspace(KART, -KART, n), m])
    dol, gora = brzeg(82, 27), brzeg(-83, 27); dol[:, 1] = np.minimum(dol[:, 1], z0 - 11); ob = np.concatenate([dol[::-1], gora]); okno = np.array([(-y, z0), (y, z0), (y, z1), (-y, z1)], float); G_ = 39.0
    F.plyta(ob, G_, PORC, [okno]); F.pas(okno, [(-9, G_, MOS), (-9, G_ + 6, PORC), (-3, G_ + 8, MOS), (0, G_ + 6, GRA), (0, G_ - 9, GRA)]); F.oscieze(ob, 20, G_, MOS, True, False)
    for i in range(1, 6): u = -y + i * 2 * y / 6; F.kostka(u - .8, u + .8, z0, z1, G_ - 9, G_ - 7.4, GRA)      # spoiny kaset ekranu
    for s in (1, -1):                                                        # skrzydła opaski po bokach ekranu: strzałki w dół, ku wjazdowi
        c = _pkt(80, 27, [.98 if s > 0 else math.pi - .98])[0]; e = _pkt(-86, 27, [.98 if s > 0 else math.pi - .98])[0]; m_ = (c + e) / 2
        for k in range(3): v0 = m_[2] + 34 - k * 30; F.kreska([(m_[1] - 26, v0 + 13), (m_[1], v0 - 9), (m_[1] + 26, v0 + 13)], 8, 34, TURKUS if k == 1 else MOS, 0)
    # patrzący z lotu ma +y po lewej ręce, więc U rośnie ku planecie (−y)
    x = -(G_ - 8.6); return ekran((x, y, z0), (x, -y, z0), (x, -y, z1), (x, y, z1))


def _drabina(T, u, v0, v1, w_=16.0):
    for d in (-6, 6): T.kostka(u + d - .9, u + d + .9, v0, v1, w_ - 2, w_, SAT)
    for v in np.arange(v0 + 12, v1, 12.0): T.kostka(u - 6, u + 6, v - .7, v + .7, w_ - 1.6, w_ - .4, SAT)
    for v in np.arange(v0 + 60, v1, 96.0): T.kostka(u - 7.5, u + 7.5, v - 2, v + 2, 0, w_, MOS)


def _czerpnia(T, u, v, sz, wys):
    """Czerpnia powietrza maszynowni: głęboka rama i skośne lamele, za nimi cień. Nic, co z pokładu wyglądałoby jak okno."""
    r = 34.0; q = np.concatenate([[(u - sz + r + r * math.cos(a), v - wys + r + r * math.sin(a)) if 0 else (cx + r * math.cos(a), cy + r * math.sin(a)) for a in np.linspace(a0, a0 + math.pi / 2, 5)] for cx, cy, a0 in ((u + sz - r, v - wys + r, -math.pi / 2), (u + sz - r, v + wys - r, 0), (u - sz + r, v + wys - r, math.pi / 2), (u - sz + r, v - wys + r, math.pi))])
    T.pas(q, [(-20, 0, KOSC), (-20, 10, PORC), (-14, 24, PORC), (-5, 30, MOS), (0, 30, GRA), (0, 1, GRA)]); T.plyta(q, 1, GLEBIA); n = 9
    for i in range(n):
        h = v - wys + (i + .5) * 2 * wys / n; b = 2 * wys / n * .46; w1 = sz - (r - math.sqrt(max(0, r * r - max(0, abs(h - v) + b - (wys - r)) ** 2))) - 1; P = T.p(np.array([(u - w1, h - b), (u + w1, h - b), (u + w1, h + b), (u - w1, h + b)]), np.array([26.0, 26.0, 6.0, 6.0])); T._dodaj(P, [(0, 1, 2, 3)], K(TECHN_J, 1.05), 1)
        T.kostka(u - w1, u + w1, h - b - 1.2, h - b + 1.2, 24.5, 27.5, MOS)


def kaptur():
    """Nad pokładem za pierścieniami: gładka muszla z dwiema mosiężnymi obręczami i pięcioma żebrami, a za nią maszynownia wrót."""
    f = np.linspace(0, math.pi / 2, 15); c = lambda y, z, e: _obie(_luk(f, y, z, e)); dl = SKORUPA; sk = lambda x: 1 - .20 * (max(x, 0) / dl) ** 1.8; prz = lambda x, h: c(ZEW_Y * (.985 * sk(x) + .015) - 26 + h, ZEW_Z * sk(x) - 26 + h, 2.5)
    st = [(20, 0, KOSC), (30, 6, PORC), (58, 5, MOS), (60, 9, MOS), (66, 9, MOS), (68, 4, PORC), (104, 2, PORC), (128, 0, MOS), (130, 4, MOS), (136, 4, MOS), (138, -1, KOSC), (dl, -6, KOSC)]
    P = np.stack([np.column_stack([np.full(29, x), prz(x, h)]) for x, h, _ in st], 1); siec_ku(P, lambda i_, j: st[j][2], lambda q: np.stack([0 * q[:, 0] + .1, q[:, 1] / 700, (q[:, 2] - Z) / 500], 1), kat=30)
    for k in (4, 9, 14, 19, 24):                                             # żebra od obręczy do tylnej ściany; środkowe niesie światła przeszkodowe
        xs = np.linspace(22, dl + 10, 8); duze = k == 14; h = 34.0 if duze else 27.0; g = 17.0 if duze else 12.0; L_ = np.array([prz(min(x, dl), 0)[k] for x in xs]); T = np.array([prz(min(x, dl), 0)[k + 1] - prz(min(x, dl), 0)[k - 1] for x in xs]); T /= np.linalg.norm(T, axis=1, keepdims=True); N = np.column_stack([-T[:, 1], T[:, 0]]); N *= np.sign((N * (L_ - (0, Z))).sum(1))[:, None]; wys = h * np.interp(xs, (22, 60, dl - 20, dl + 10), (.5, 1, 1, .5))
        def Q(a, b): q = L_ + T * a + N * np.reshape(b, (-1, 1)); return np.column_stack([xs, q[:, 0], np.minimum(q[:, 1], Z + ZEW_Z - .5)])
        siec_ku(np.stack([Q(-g, 0 * wys - 12), Q(-g * .8, wys * .7), Q(-g * .4, wys), Q(g * .4, wys), Q(g * .8, wys * .7), Q(g, 0 * wys - 12)], 1), lambda i, j: (PORC, KOSC, MOS, KOSC, PORC)[j], lambda q: np.stack([0 * q[:, 0], q[:, 1], q[:, 2] - Z], 1), kat=24)
        e = np.array([Q(a, 0 * wys + b)[-1] for a, b in ((-g, -12), (-g * .8, wys[-1] * .7), (-g * .4, wys[-1]), (g * .4, wys[-1]), (g * .8, wys[-1] * .7), (g, -12))]); wielobok(e, KOSC, (1, 0, 0))
        if duze: q = Q(0, wys)[4]; kostka(q[0] - 7, q[0] + 7, -7, 7, q[2] - 4, min(q[2] + 7, Z + ZEW_Z), BURSZTYN, 2)
    P = prz(dl, -6); sr = [(y, z) for y, z in P if z > Z + PODEST - 6]; wielobok([(dl, y, z) for y, z in [(P[0][0] - 1, Z + PODEST - 6), *sr, (P[-1][0] + 1, Z + PODEST - 6)]], KOSC, (1, 0, 0)); [wielobok([(dl, s * 586, Z), (dl, s * (P[0][0] - 1), Z), (dl, s * (P[0][0] - 1), Z + PODEST - 6), (dl, s * 586, Z + PODEST - 6)], KOSC, (1, 0, 0)) for s in (1, -1)];      # niżej jest podest, a pod nim strop gardzieli
    T = Lico((dl, 0, 0), (0, 1, 0), (0, 0, 1), (1, 0, 0))
    # maszynownia stoi na podeście: pod nim strop gardzieli jest jeszcze nad pokładem, bo skrajnia zjazdu schodzi pod płytę dopiero 200 m za licem
    p0 = Z + PODEST; r = 40.0; ob = np.array([(dl - 8, -588), (PODEST_X - r, -588), *[(PODEST_X - r + r * math.sin(a), -588 + r - r * math.cos(a)) for a in np.linspace(0, math.pi / 2, 5)[1:]], *[(PODEST_X - r + r * math.cos(a), 588 - r + r * math.sin(a)) for a in np.linspace(0, math.pi / 2, 5)], (dl - 8, 588)])
    pr = [(0, Z - .5, KOSC), (0, Z + 9, MOS), (-3, Z + 13, PORC), (-3, p0 - 16, MOS), (1, p0 - 11, PORC), (1, p0 - 2, MOS), (-2, p0, KAMIEN_J)]; siec_ku(np.stack([np.column_stack([odsun(ob, -d, False), np.full(len(ob), z)]) for d, z, _ in pr], 1), lambda i_, j: pr[j][2], lambda q: np.column_stack([q[:, 0] - dl, q[:, 1] * .6, 0 * q[:, 0] + 12]), kat=26); wielobok(np.column_stack([odsun(ob, 2, False), np.full(len(ob), p0)]), KAMIEN_J, (0, 0, 1))
    pole_z(PODEST_X - 4, 240, -640, 640, Z + .4, KAMIEN_J); S_ = Lico((PODEST_X - 3, 0, 0), (0, 1, 0), (0, 0, 1), (1, 0, 0))
    for u in np.linspace(-490, 490, 9):
        if abs(u) < 60: continue
        S_.kostka(u - 46, u + 46, Z + 17, p0 - 20, 0, 4, KOSC if round(u) % 2 else PORC, 3)
    for s in (1, -1): zaluzja(S_, s * 300, Z + 41, 60, 17, 4, 3, 6); kinkiet(S_, s * 428, Z + 34, 1200, sz=7)
    for i_ in range(6): kostka(PODEST_X - 6, PODEST_X + 4 * (6 - i_) + 2, -44, 44, Z, Z + (i_ + 1) * PODEST / 7, KOSC)
    # wrota obsługi, czerpnie, przewody ku wrotom, zbiorniki sprężonego gazu na łożach, drabiny; nad nimi galeria
    h1 = Z + 318; T.kostka(-430, 430, h1 - 10, h1, 0, 40, KOSC, 5, True); T.kostka(-430, 430, h1 - 14, h1 - 10, 0, 34, MOS); porecz([(dl + 38, -428), (dl + 38, 428)], h1, 4.0, 22, SAT, False)
    for u in np.linspace(-390, 390, 9): L_ = [(0, h1 - 14), (34, h1 - 14), (12, h1 - 40), (0, h1 - 76)]; R.dodaj([T.p(np.array((u + d, z)), w_) for d in (-6, 6) for w_, z in L_], [(3, 2, 1, 0), (4, 5, 6, 7), (1, 2, 6, 5), (2, 3, 7, 6)], K(PORC), None, 1)
    T.kostka(-88, 88, p0, p0 + 112, 0, 18, PORC, 12); T.kostka(-68, -2, p0 + 1, p0 + 88, 18, 22, TECHN_J, 3); T.kostka(2, 68, p0 + 1, p0 + 88, 18, 22, TECHN_J, 3); T.kostka(-96, 96, p0 + 112, p0 + 119, 0, 34, MOS, 4, True); kinkiet(Lico((dl + 18, 0, 0), (0, 1, 0), (0, 0, 1), (1, 0, 0)), 0, p0 + 99, 1500, dol=True)
    for s in (-1, 1):
        for i in range(3): T.kostka(s * 35 - 24, s * 35 + 24, p0 + 12 + i * 25, p0 + 29 + i * 25, 22, 24, KOSC, 2)
        _czerpnia(T, s * 236, Z + 196, 92, 84); _drabina(T, s * 122, p0, h1); kinkiet(T, s * 366, Z + 196, 3600)
        for d in (-1, 1): u = s * (236 + d * 44); rura_p([T.p(np.array((u, h1 + 2)), 22), T.p(np.array((u, h1 + 62)), 24), T.p(np.array((u * .97, h1 + 106)), 12), T.p(np.array((u * .95, h1 + 126)), -14)], 16, KOSC, 8); rura_p([T.p(np.array((u, h1 + 28)), 22.5), T.p(np.array((u, h1 + 40)), 23)], 19, MOS, 8)
        for z, r_ in ((p0 + 24, 19.0), (p0 + 66, 19.0)): R.toczenie((dl + 22, min(s * 404, s * 556), z), (0, 1, 0), [(0, 0, PORC), (3, r_ * .55, PORC), (12, r_ * .88, PORC), (24, r_, PORC), (46, r_, MOS), (52, r_, PORC), (100, r_, MOS), (106, r_, PORC), (128, r_, PORC), (140, r_ * .88, PORC), (149, r_ * .55, PORC), (152, 0, PORC)], PORC, 12, 34)
        for y_ in (430, 530): kostka(dl + 1, dl + 6, s * (y_ - 5), s * (y_ + 5), p0, p0 + 92, KOSC, 2); [kostka(dl + 6, dl + 38, s * (y_ - 5), s * (y_ + 5), z, z + 5, KOSC, 0, True) for z in (p0 + 2, p0 + 42)]


def _gardziel(prof, n=34):
    """Punkty A (lico) i B (początek rury) dla kolejnych miejsc obrysu, od posadzki od kosmosu przez klucz do posadzki od planety; x od szczytu."""
    b = prof.wykop[1]; dno = float(_dno(prof)(b)); xs = b + .5
    zf = float(prof.punkt(prof.x_dla(b, dno), dno)[1]); f = np.linspace(0, math.pi / 2, 20)
    sciana = np.column_stack([np.full(12, SCIANA), np.linspace(zf, Z - 30, 12)]); A = np.concatenate([sciana, [(KRAWEDZ, Z - 30), (KRAWEDZ, Z - 1)], _luk(f, KRAWEDZ, LUK)[1:]])
    Q = RO.polowa(80)[2:]; d = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(Q, axis=0), axis=1))]); d /= d[-1]; k = float(np.interp(1.0, Q[:, 0] * 0 + np.arange(len(Q)) / len(Q), d)); nar = float(d[np.argmin(np.abs(Q[:, 0] - 1040) + (Q[:, 1] < 300) * 9e9)])
    u = np.concatenate([np.linspace(0, nar * .9, 12), [nar * .95, nar], np.linspace(nar, 1, len(f))[1:]]); y, h = np.interp(u, d, Q[:, 0]), np.interp(u, d, Q[:, 1])
    xb, zb = prof.punkt(b + M.DL_PORTALU, h); s = prof.x_dla(np.full(len(h), xs + 1.5), h); xl, zl = prof.punkt(s, h); przed = xb < xs + 1.5; xb, zb = np.where(przed, xl, xb), np.where(przed, zl, zb)
    A3 = np.column_stack([np.full(len(A), xs), A]); B3 = np.column_stack([xb, y, zb]); L_ = lambda P: np.concatenate([P, (P[::-1][1:] * (1, -1, 1))]); return L_(A3), L_(B3), b


def gardziel(prof):
    """Ściana przejścia: nad pokładem gaśnie w głębi jak czasza, pod pokładem rozszerza się do rury."""
    A, B, b = _gardziel(prof); st = np.array([0, .03, .05, .07, .10, .15, .20, .24, .28, .335, .49, .515, .54, .69, .84, .865, .89, 1.0]); nad = np.maximum(0, A[:, 2] - (Z - 4)); opad = 2 * nad / max(nad.max(), 1); gl = b + CZASZA; pod = b + TYL - 8; czasza = np.clip(nad / 60, 0, 1)
    P = np.zeros((len(A), len(st), 3))
    for j, u in enumerate(st):
        x = A[:, 0] + (B[:, 0] - A[:, 0]) * u; g = np.sqrt(np.clip(1 - ((x - A[:, 0]) / (gl - A[:, 0])) ** 2, 0, 1)); od = np.where(A[:, 2] > Z - 260, gl, b); ku = np.clip((x - od) / np.maximum(B[:, 0] - od, 1), 0, 1); ku = np.where(B[:, 0] - b < 4, u, ku); ku = ku * ku * (3 - 2 * ku)
        baza = np.where(nad > 0, Z - 4 - opad * min(1, u * 6), A[:, 2]); prosto = np.where(nad > 0, np.clip((x - b) / np.maximum(B[:, 0] - b, 1), 0, 1), u)
        # łuk nad pokładem najpierw schodzi czaszą tuż pod płytę pokładu, a dopiero dalej opada ku rurze: od razu na skos strop zwisałby w skrajnię (650 m nad osią szyny)
        prosto = prosto * (1 - czasza) + np.clip((x - pod) / np.maximum(B[:, 0] - pod, 1), 0, 1) * czasza; zz = baza + (B[:, 2] - baza) * prosto + nad * g; low = _strop_min(x - b) * np.clip((KRAWEDZ - np.abs(A[:, 1])) / 40, 0, 1); P[:, j] = np.column_stack([x, A[:, 1] + (B[:, 1] - A[:, 1]) * ku, np.where((nad > 0) & (low > 0), np.maximum(zz, Z + low), zz)])
    # żebra: pasma wysunięte do środka; złote światło mają dwa głębsze, pierwsze jest ciemne, bo tuż przed nim świeci ościeżnica
    c = prof.punkt(b + 350.0, 60.0); sr = np.array((float(c[0]) + 260, 0.0, float(c[1]))); du = np.gradient(P, axis=1); df = np.gradient(P, axis=0); N = np.cross(du, df); N /= np.maximum(np.linalg.norm(N, axis=2, keepdims=True), 1e-9); N *= np.where(((sr - P) * N).sum(2) < 0, -1, 1)[..., None]
    H = np.array([0, 0, 0, 22, 0, 0, 0, 0, 0, 0, 0, 14, 0, 0, 0, 22, 0, 0], float)
    # strop jest żłobkowany: co drugi pas wystaje o 5 m, więc światło pierścieni kładzie się na nim smugami
    n = len(A); lukowe = (np.arange(n) > 14) & (np.arange(n) < n - 15); zl = np.where(lukowe & (np.arange(n) % 2 == 0), 5.0, 0.0); gl_ = np.array([0, 0, 0, 0, .3, .8, .8, .6, .4, .4, 0, 0, .3, 1, 0, 0, 0, 0]); H = H[None] + zl[:, None] * gl_[None]; S = P + N * H[..., None]; ok = S[..., 2] < Z - 6; S = np.where((ok | (H == 0) | (np.abs(S[..., 1]) < KRAWEDZ - 4))[..., None], S, P)
    S[..., 1] = np.where((np.abs(P[..., 1]) > 551) & (nad < 90)[:, None], np.sign(P[..., 1]) * np.maximum(np.abs(S[..., 1]), 551.5), S[..., 1])      # poniżej łuku żebra nie wchodzą w skrajnię ± 550
    m = [MOS, PORC, MOS, PORC, BRAZ, BRAZ, BRAZ, BRAZ, BRAZ, BRAZ, KOSC, ZLOTO, BRAZ, BRAZ, KOSC, ZLOTO, PORC]
    siec_ku(S, lambda i, j: K(BRAZ, 1.35) if m[j] == BRAZ and lukowe[i] and i % 2 else m[j], lambda q: sr - q, kat=30)
    # podniebienie krawędzi pokładu w gardzieli i pierścień lica w rowie, od gzymsu do posadzki
    zf = float(A[0, 2])
    for s in (1, -1):
        F = bok(s * SCIANA, -s); F.kostka(b - 74, b + 1, zf - 30, Z - 30, 0, 26, KOSC, 6); F.kostka(b - 62, b - 10, zf - 30, Z - 30, 26, 44, PORC, 10); F.kostka(b - 44, b - 28, zf - 30, Z - 34, 44, 46, ZLOTO); F.kostka(b - 74, b + 1, Z - 46, Z - 30, 26, 50, MOS, 3)
        for z in np.arange(Z - 260, zf + 60, -240.0): F.kostka(b - 66, b - 6, z, z + 9, 44, 49, MOS, 2)
    return b


def portal(prof):
    tarcza(); e = fronton(); kaptur(); q = zbierz_bufor(f'tarcza {prof.nazwa}'); b = prof.wykop[1]; q = przesun(q, -M.DL_PORTALU / 2); e = przesun(e, -M.DL_PORTALU / 2)
    gardziel(prof); g = przesun(zbierz_bufor(f'gardziel {prof.nazwa}'), -(b + M.DL_PORTALU / 2)); return {'bryla': sklej([q, g]), 'ekran-cel': e}
