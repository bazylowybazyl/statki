# PASY OD PLANETY · PORTALE PRZY MIASTACH. Lico Klifu wystaje do 2,9 km przed krawędź miasta B, a łuk i wieża Bramy 2,4 km przed krawędź A, więc
# nowe pasy nie dochodzą do krawędzi: kończą się w cyplu, który wyrasta z czoła miasta. Cypel ma dwa gardła: wielkie (pasy −2200 i −3550, ich
# skrajnie dzieli 50 m, więc to jedna hala) i małe pasa dolnego. Usta stoją 3,84 km przed krawędzią, na styku przęseł; 790 m w głębi gardło
# zamyka kurtyna światła, za którą statki znikają. Za kurtyną cypel zwęża się (żeby nie zjeść wargi portalu pasa −1550) i wchodzi w czoło.
# Cała budowla jest jedną częścią na przęśle 856 (Klif) albo 161 (Brama, odbita w X); sąsiednie przęsła 857 i 160 zostają bez konstrukcji.
# Układ części: X od środka przęsła, usta od strony −X (Klif). Barwy: palety czół (tylko barwy), bryły z `siatki.py`.
import math
import numpy as np
import warsztat as w
import siatki as R
import zielen as Z
import o_grzbiet_narz as G
import powrot as P
import powrot_narz as N
from siatki import K, V3

XP = 2838.0                                          # środek przęsła portalu liczony od krawędzi miasta
F, KU, B_ = XP - 3850.0, XP - 3060.0, XP - 1400.0    # usta, kurtyna, tył (w układzie części)
YK, YK2, YP = -1870.0, -2460.0, -5640.0              # bok od toru przed kurtyną i za nią, bok od planety
Z0, POZIOM = -1940.0, 100.0                          # spód kadłuba miasta, wysokość poziomu
OBRYS = lambda: np.array(((F, YK - 2), (F, -5500), (F + 140, YP), (B_, YP), (B_, YK2), (KU + 200, YK2), (KU + 60, YK), (F + 2, YK)), float)


class Gardlo:
    def __init__(s, yc, hw, zf, zs, rise, a, b): s.yc, s.hw, s.zf, s.zs, s.rise, s.a, s.b = yc, hw, zf, zs, rise, a, b; s.zt = zs + rise
    def pol(s, z):
        """Połowa szerokości otworu na wysokości z (0 poza nim)."""
        if z < s.zf - 1e-6 or z > s.zt + 1e-6: return 0.0
        return s.hw if z <= s.zs else s.hw * max(0.0, 1 - ((z - s.zs) / s.rise) ** (1 / s.b)) ** (1 / s.a)
    def obrys(s, n=20):
        """Otwór w (y, z): od lewego dolnego rogu przez łuk do prawego dolnego, przeciwnie do zegara patrząc w +X… → (m, 2)."""
        u = np.cos(np.linspace(0, math.pi, 2 * n + 1)); luk = [(s.yc + s.hw * q, s.zs + s.rise * (1 - abs(q) ** s.a) ** s.b) for q in u]
        return np.array([(s.yc + s.hw, s.zf)] + luk + [(s.yc - s.hw, s.zf)])


def _rozszerz(Pk, d):
    """Obrys (y, z) odsunięty na zewnątrz o d."""
    Pk = np.asarray(Pk, float); a = np.roll(Pk, 1, 0); b = np.roll(Pk, -1, 0); t = b - a; n = np.stack([t[:, 1], -t[:, 0]], 1); n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)
    if ((Pk + n - Pk.mean(0)) ** 2).sum() < ((Pk - n - Pk.mean(0)) ** 2).sum(): n = -n
    return Pk + n * d


def portal(pal, ostry, Z1, nazwa):
    """Cypel czoła miasta z dwoma gardłami. `pal` — barwy czoła, `ostry` — łuki ostre (Brama) albo koszowe (Klif), `Z1` — wierzch."""
    los = np.random.default_rng(8); a, b = (1.15, .62) if ostry else (2.0, .5)
    duze = Gardlo(-3240.0, 1360.0, -880.0, 620.0, 700.0 if ostry else 400.0, a, b); male = Gardlo(P.Y_DOLNY, 322.0, -1934.0, -1150.0, 330.0 if ostry else 160.0, a, b); gardla = (duze, male)
    O = OBRYS(); n = len(O); poziomy = np.arange(Z0, Z1 + 1, POZIOM)
    def pasy(i):
        """Pasy jednego poziomu: (z od, z do, barwa, wysunięcie)."""
        z = poziomy[i]; biel = pal['biel'] if i % 3 == 0 else pal['biel2']; return [(z, z + 46, biel, 0.0), (z + 46, z + 54, pal['biel'], 16.0), (z + 54, z + POZIOM, w.glazing if i % 3 else pal['szklo'], -6.0)]
    it = int((duze.zt + 60 - Z0) // POZIOM) + 1; cof = lambda i: 55.0 * max(0, i - it + 1)      # powyżej wielkiego gardła poziomy cofają się tarasami, jak półki czoła
    # ── boki i tył: pasy dookoła obrysu (bez czoła z otworami); tarasy dookoła całego obrysu ──
    for i in range(len(poziomy) - 1):
        Oi = G.odsun(O, -cof(i), True) if cof(i) else O; caly = i >= it
        if cof(i) > cof(i - 1): Op = G.odsun(O, -cof(i - 1), True) if cof(i - 1) else O; G.tasma(Op, poziomy[i], Oi, poziomy[i], pal['trawa'] if (i - it) % 2 == 0 else pal['posadzka'], True)
        for za, zb, m, wy in pasy(i):
            Q = G.odsun(Oi, wy, True) if wy else Oi; G.tasma(Q if caly else Q[1:], za, Q if caly else Q[1:], zb, m, caly)
            if wy > 0: G.tasma(Q if caly else Q[1:], zb, Oi if caly else Oi[1:], zb, pal['biel'], caly); G.tasma(Oi if caly else Oi[1:], za, Q if caly else Q[1:], za, pal['spod'], caly)
            if not caly: G.tasma(np.array([Q[-1], Q[0]]), za, np.array([Q[-1], Q[0]]), zb, m)
    O1 = G.odsun(O, -cof(len(poziomy) - 2), True)                              # obrys najwyższego tarasu
    # ── czoło: te same pasy, przerwane w otworach gardeł ──
    ciecia = sorted({float(q) for i in range(len(poziomy) - 1) for za, zb, _, _ in pasy(i) for q in (za, zb)} | {g_ for g in gardla for g_ in (g.zf, g.zs, g.zt, *np.linspace(g.zs, g.zt, 14))})
    def barwa_z(z): i = min(len(poziomy) - 2, int((z - Z0) // POZIOM)); return next((m, wy) for za, zb, m, wy in pasy(i) if za - 1e-6 <= z < zb + 1e-6)
    for za, zb in zip(ciecia, ciecia[1:]):
        if zb - za < 1e-6 or zb > poziomy[it] + 1e-6: continue
        m, wy = barwa_z((za + zb) / 2); x = F - max(wy, 0); brzegi = lambda z: [YK - 2] + [q for g in gardla for q in (g.yc + g.pol(z), g.yc - g.pol(z))] + [-5500.0]; A, Bz = brzegi(za), brzegi(zb)
        for k in range(0, len(A), 2):
            if abs(A[k] - A[k + 1]) < 1e-6 and abs(Bz[k] - Bz[k + 1]) < 1e-6: continue
            R.dodaj([(x, A[k], za), (x, A[k + 1], za), (x, Bz[k + 1], zb), (x, Bz[k], zb)], [(0, 1, 2, 3)], K(m), None, 1)
    R.dodaj([(q[0], q[1], Z0) for q in O[::-1]], [tuple(range(n)), ] if n <= 4 else [(0, i, i + 1, -1) for i in range(1, n - 1)], K(pal['spod']), None, 1)       # spód
    # ── gardła: warga, ściany z wstęgami światła, kurtyna ──
    for g, szer in ((duze, 120.0), (male, 60.0)):
        Pk = g.obrys(); m = len(Pk); pier = lambda x, d: np.column_stack([np.full(m, x), _rozszerz(Pk, d)]) if d else np.column_stack([np.full(m, x), Pk])
        W = np.stack([pier(F - 2, szer), pier(F - 46, szer * .78), pier(F - 60, szer * .3), pier(F - 46, 0), pier(F + 40, -2)], 1); W[..., 1] = np.minimum(W[..., 1], -1853.5); R.siec(W, lambda i, j: K((pal['biel'], pal['biel'], pal['blask'], pal['blask'])[j]), zu=True, kat=40, odwroc=not N._na_zewnatrz(W))
        xs = np.linspace(F + 40, KU, 9); S = np.stack([pier(x, -2) for x in xs], 1); od = N._na_zewnatrz(S)
        R.siec(S, lambda i, j: K(pal['gardlo'], ((.55, .8)[j % 2] + .5 * j / 8) * .22), zu=True, kat=40, odwroc=od)
        for k in range(3, m - 2, 4 if g is duze else 6):                      # wstęgi światła biegną w głąb: zbiegają się na kurtynie
            q = Pk[k]; c = Pk.mean(0); d = (c - q) / np.linalg.norm(c - q) * 3.0; t = np.array((-(Pk[k + 1] - Pk[k - 1])[0], -(Pk[k + 1] - Pk[k - 1])[1])); t = t / np.linalg.norm(t) * (9 if g is duze else 5)
            v = [(F + 44, *(q + d - t)), (F + 44, *(q + d + t)), (KU - 2, *(q + d + t * .4)), (KU - 2, *(q + d - t * .4))]; nn = np.cross(np.subtract(v[1], v[0]), np.subtract(v[3], v[0])); R.dodaj(v if nn[1:] @ d > 0 else v[::-1], [(0, 1, 2, 3)], K(pal['prowadzenie'] if (k // 4) % 2 else pal['linia']), None, 1)
        kur = np.column_stack([np.full(m, KU), Pk]); R.zaslepka(kur, K(N.KURTYNA, .38), False); nn = None
        for k in range(1, 12 if g is duze else 4):                            # struny kurtyny: pionowe pasma światła tuż przed nią
            y = g.yc - g.hw + 2 * g.hw * k / (12 if g is duze else 4); zt = g.zs + g.rise * (1 - abs((y - g.yc) / g.hw) ** g.a) ** g.b; R.dodaj([(KU - 1, y + 5, g.zf), (KU - 1, y - 5, g.zf), (KU - 1, y - 5, zt), (KU - 1, y + 5, zt)], [(0, 1, 2, 3)], K(pal['dzien']), None, 1)
    # ── filary czoła i boku od toru: kamienne przypory ze szczeliną światła i sterczyną ──
    def filar(x, y, dx, dy, z1, kier):
        R.pudlo(x, y, Z0, dx, dy, z1 - Z0, pal['kamien'], 12, spod=False); R.pudlo(x + kier[0] * (dx / 2 + .5), y + kier[1] * (dy / 2 + .5), Z0 + 60, 6 if kier[1] else 1, 1 if kier[1] else 6, z1 - Z0 - 160, pal['linia'], 0)
        h = 260.0 if ostry else 90.0; R.toczenie(V3(x, y, z1 - 2), (0, 0, 1), [(0, min(dx, dy) * .42, pal['biel']), (h * .12, min(dx, dy) * .30, pal['biel']), (h * .16, min(dx, dy) * .34, pal['metal']), (h * .2, min(dx, dy) * .22, pal['pozycyjne']), (h * .26, min(dx, dy) * .2, pal['biel']), (h, .8, pal['biel'])], pal['biel'], 8)
    for y in (-1866.5, -4705.0, -5560.0): filar(F - 14, y, 60, 25 if y > -1900 else 150, poziomy[it] + 60, (-1, 0))
    for x in np.linspace(F + 400, B_ - 200, 5): filar(x, YP - 14, 110, 60, poziomy[it] + 40, (0, -1))
    # ── wnęki w polach nad gardłami: sale Klifu albo rozety Bramy ──
    for y, r in ((duze.yc - 1010, 150.0), (duze.yc + 1010, 150.0), (male.yc, 120.0)):
        z = (duze.zt - 60 if y > -4600 else male.zt + 380); c = V3(F - 6, y, z)
        if ostry:
            R.toczenie(c, (-1, 0, 0), [(0, r + 26, pal['biel']), (22, r + 18, pal['metal']), (24, r, pal['dzien']), (10, r - 8, pal['dzien']), (10, r * .34, pal['metal']), (20, r * .28, pal['linia']), (20, 0, pal['linia'])], pal['biel'], 24, 30)
            for i in range(12): q = 2 * math.pi * i / 12; d = V3(0, math.cos(q), math.sin(q)); R.rura([c + V3(-12, 0, 0) + d * r * .34, c + V3(-12, 0, 0) + d * (r - 6)], 4, pal['metal'], 4, (False, False))
        else:
            s = Gardlo(y, r * 1.5, z - r, z - r * .1, r * 1.1, 2.0, .5); Pk = s.obrys(8); m = len(Pk); pier = lambda x, d: np.column_stack([np.full(m, x), _rozszerz(Pk, d) if d else Pk]); W = np.stack([pier(F - 2, 30), pier(F - 22, 22), pier(F - 22, 0), pier(F + 60, -10)], 1)
            R.siec(W, lambda i, j: K((pal['biel'], pal['linia'], pal['blask'])[j]), zu=True, kat=40, odwroc=not N._na_zewnatrz(W)); R.zaslepka(np.column_stack([np.full(m, F + 60), _rozszerz(Pk, -10)]), pal['wnetrze'], False)
    # ── wierzch: taras z gajem, balustrada, światła krawędzi ──
    R.dodaj([(q[0], q[1], Z1) for q in O1], [(0, i, i + 1, -1) for i in range(1, n - 1)], K(pal['trawa']), None, 1)
    Q = G.odsun(O1, -26, True); G.tasma(O1, Z1, O1, Z1 + 14, pal['biel'], True); G.tasma(O1, Z1 + 14, Q, Z1 + 14, pal['biel'], True); G.tasma(Q, Z1 + 14, Q, Z1, pal['biel2'], True); G.tasma(G.odsun(O1, 1.2, True), Z1 + 6, G.odsun(O1, 1.2, True), Z1 + 9, pal['linia'], True)
    rng = np.random.default_rng(12); c = cof(len(poziomy) - 2) + 60
    G.gaj(F + c, KU - c + 200, -5500 + c, -2000 - c, Z1 + 1, rng, 64, (26, 58), kwiaty=.05, grunt=None, gestosc=.8, mix='park', maska=lambda x, y: np.abs(y + 3240) > 200)
    G.gaj(KU + 260, B_ - c, YP + c, YK2 - c, Z1 + 1, rng, 90, (30, 70), kwiaty=.03, grunt=None, gestosc=.55, mix='park')
    for k in range(it, len(poziomy) - 1):                                    # szpalery na tarasach od czoła
        if cof(k) > cof(k - 1): ys = np.arange(-5420 + cof(k), -1980 - cof(k), 70.0); ys = ys[rng.random(len(ys)) < .8]; G.drzewa(F + (cof(k - 1) + cof(k)) / 2 + rng.uniform(-6, 6, len(ys)), ys, poziomy[k] + .5, rng.uniform(18, 25, len(ys)), rng.uniform(30, 52, len(ys)), rng, 'gesta', None, .06, 'aleja')
    R.pudlo((F + KU) / 2 + 100, -3240, Z1, KU - F - 2 * c + 200, 240, 3, pal['posadzka'], 0); R.pudlo((F + KU) / 2 + 100, -3240, Z1 + 3, KU - F - 2 * c + 140, 8, 2, pal['linia'], 0)        # aleja nad osią wielkiego gardła
    for xx in (F + c + 80, KU - c + 240): G.walec(xx, -3240, Z1 + 3, Z1 + 40, 46, pal['biel'], 16); G.walec(xx, -3240, Z1 + 40, Z1 + 64, 30, w.glazing, 14); G.walec(xx, -3240, Z1 + 64, Z1 + 72, 38, pal['metal'], 16)
    return R.czesc(nazwa, 'czolo')


def klif():
    import czolo_klif_bryly as C
    pal = dict(biel=C.BIEL, biel2=C.BIEL2, kamien=C.KAMIEN, szklo=C.SZKLO_C, spod=C.SPOD, blask=C.GARDLO, gardlo=C.GARDLO, linia=C.CIEPLA, prowadzenie=C.CYJAN, dzien=C.DZIEN, wnetrze=C.BLASK, trawa=C.TRAWA, posadzka=C.CHODNIK, metal=w.brass, pozycyjne=C.CZERW)
    return portal(pal, False, 1560.0, 'Powrót · portal Klifu')


def brama():
    import czolo_brama_bryly as C
    pal = dict(biel=C.MARMUR, biel2=C.MARMUR2, kamien=C.KAMIEN, szklo=C.GLEBIA, spod=C.TRAWERTYN, blask=C.JASNE, gardlo=C.JASNE, linia=C.ZAR, prowadzenie=C.PRAD, dzien=C.DZIENNE, wnetrze=C.WNETRZE, trawa=C.TRAWA, posadzka=C.POSADZKA, metal=w.brass, pozycyjne=C.POZYCYJNE)
    return _odbity(pal)


def _odbity(pal):
    """Portal Bramy: to samo w odbiciu X (usta od strony +X), łuki ostre, rozety i wysokie sterczyny."""
    R.z_warsztatu(); n0 = len(R.B.v); czesc = R.czesc; R.czesc = lambda *a, **k: None
    try: portal(pal, True, 1860.0, '')
    finally: R.czesc = czesc
    for i in range(n0, len(R.B.v)):
        R.B.v[i] = R.B.v[i] * (-1, 1, 1); f = R.B.f[i]; tr = f[:, 3] < 0; R.B.f[i] = np.where(tr[:, None], f[:, [2, 1, 0, 3]], f[:, ::-1])
        R.B.c[i] = np.where(tr[:, None, None], R.B.c[i][:, [2, 1, 0, 3]], R.B.c[i][:, ::-1]); nn = R.B.n[i] * (-1, 1, 1); R.B.n[i] = np.where(tr[:, None, None], nn[:, [2, 1, 0, 3]], nn[:, ::-1])
    return R.czesc('Powrót · portal Bramy', 'czolo')


PRZESLA = {856: 'portal_klif', 161: 'portal_brama', 857: None, 160: None}
def odmiana(n): return PRZESLA[n]
ODMIANY = {'portal_klif': klif, 'portal_brama': brama}
