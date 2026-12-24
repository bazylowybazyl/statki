# WIEŻA BOSSA „CIEŃ” — jedyny ciemny budynek miasta rozrywki i jedyny, który pokazuje obie jego strony naraz.
# Jeden gest: ciemne ostrze zakończone hakiem, z boku talerz lądowiska. Te same warstwy co w hotelach (szkło, okap, półka co 70 m), tylko z obsydianu
# i grafitu; świeci jedna karminowa linia w szczelinie lica, piętra bossa pod hakiem i talerz. Pod bulwarem korzeń z betonu schodzi do dolnego miasta.
import math
import numpy as np
import elementy as E
import dol_narz as D
from elementy import N, R, K

OPIS = dict(nazwa='Wieża bossa „Cień”', zespol='polswiatek', rola='dominanta', teren='taras', przod=240.0, promien=260.0, odmiany=1, budzet=60000)
pi = math.pi
OKAP = E._k('okap obsydianowy', (.046, .046, .050))          # okapy ciemniejsze niż grafit: w dzień rysują je żebra, nie poziome pasy
SZKLO_O = E._k('czarne szkło', (.008, .010, .016))            # czarne szkło pasów: bez kodu okien, więc nocą nie zapala się mozaiką


class Ostrze:
    """Przekrój to soczewka: ostre końce w ±X, szerokie lica ku wodzie (+Y) i ku miastu (−Y). Oś pochyla się w +X i od 60% wysokości zawija hakiem w −X."""
    def __init__(s, H): s.H = H; s.zb = H - 210.0; s.zt = H - 250.0            # piętra bossa, talerz

    def os(s, z): t = np.clip(np.asarray(z, float) / s.H, 0, 1); return 62 * np.sin(t * pi * .6) - 1500 * np.clip(t - .6, 0, 1) ** 3
    def a(s, z): return R.wart((-280, 0, .40 * s.H, .68 * s.H, .89 * s.H, .97 * s.H, s.H), (96, 64, 50, 41, 22, 9, 1.2), z)
    def b(s, z): return R.wart((-280, 0, .40 * s.H, .68 * s.H, .92 * s.H, s.H), (74, 46, 36, 29, 13, .9), z)

    def pkt(s, th, z, d=0.0):
        """Punkt przekroju pod kątem th [rad] na wysokości z, odsunięty o d metrów na zewnątrz. → (P[…, 3], normalna, styczna)."""
        th, z = np.broadcast_arrays(np.asarray(th, float), np.asarray(z, float)); f = lambda q: np.stack([s.os(z) + s.a(z) * np.sign(np.cos(q)) * np.abs(np.cos(q)) ** 1.2, s.b(z) * np.sign(np.sin(q)) * np.abs(np.sin(q)) ** .85], -1)
        p = f(th); t = f(th + .02) - f(th - .02); t /= np.maximum(np.linalg.norm(t, axis=-1, keepdims=True), 1e-9); n = np.stack([t[..., 1], -t[..., 0]], -1); p = p + n * np.asarray(d, float)[..., None]; o = np.zeros_like(z)
        return np.concatenate([p, z[..., None]], -1), np.stack([n[..., 0], n[..., 1], o], -1), np.stack([t[..., 0], t[..., 1], o], -1)

    def plan(s, z, d=0.0, n=40): return s.pkt(np.arange(n) * 2 * pi / n, z, d)[0][:, :2]


KATY = np.radians((66, 74, 90, 106, 114, 128, 146, 164, 180, 196, 214, 240, 270, 300, 326, 344, 0, 16, 34, 52))
RODZAJ = 'wsssw' + 'bbbbb' + 'ttttt' + 'bbbbb'                                # kolumna od KATY[i]: w ościeże, s szczelina, b bok z okapami, t tył


def trzon(B):
    """Powłoka: boki w warstwach (ciemne szkło, grafitowy okap, co piąta półka), tył gładki, w licu szczelina; nad piętrami bossa gładki hak."""
    H = B.H; W = []                                                           # (z, wysunięcie okapu, materiał pasa do następnego wiersza)
    W.append((0.0, 0.0, D.OBSYDIAN)); ile = int((B.zb - 4 - 28) // 14); h = (B.zb - 4 - 28) / ile
    for i in range(ile):
        z = 28 + i * h; f = 3.2 if i % 5 == 4 else .9; W += [(z, 0.0, SZKLO_O), (z + h * .74, 0.0, D.OBSYDIAN), (z + h * .74, f, OKAP), (z + h * (.92 if i % 5 == 4 else .90), f, OKAP), (z + h, f * .55, OKAP)]
    W.append((B.zb - 4, 0.0, D.OBSYDIAN)); hb = 60.0 / 4
    for i in range(4): z = B.zb + i * hb; W += [(z, -2.6, E.SALA if i in (0, 3) else E.SALA2), (z + hb * .72, -2.6, E.CIEPLA if i == 0 else E.SPOD), (z + hb * .72, .6, D.GRAFIT), (z + hb, .6, D.GRAFIT)]
    zs = np.linspace(B.zb + 60, H, 13); W += [(z, 0.0, D.OBSYDIAN) for z in zs]; W.append((H + 1.5, -.9, D.OBSYDIAN))
    z = np.array([q[0] for q in W]); f = np.array([q[1] for q in W]); szcz = 28 + (z > 28) * 0
    d = np.zeros((len(KATY), len(W)))
    for u, r in enumerate(RODZAJ):
        # wiersz dotyczy punktu KATY[u]; szczelina: punkty 1…3 cofnięte, okapy tylko na bokach, piętra bossa cofnięte dookoła
        gl = np.where((z >= 28) & (z <= H - 34), -3.6, 0.0) * np.clip((H - 20 - z) / 30, 0, 1); boss = (z >= B.zb) & (z < B.zb + 60)
        if u in (1, 2, 3): d[u] = np.where(boss, np.minimum(f, 0) - 2.0, gl)
        elif r == 't' or u in (0, 4, 10, 15): d[u] = np.where(boss | (z > H), f, np.minimum(f, 0) * 0)
        else: d[u] = f
    P = np.stack([B.pkt(KATY[u], z, d[u])[0] for u in range(len(KATY))], 0); P[:, -1] = P[:, -1].mean(0)
    def barwa(u, v):
        r, m = RODZAJ[u], W[v][2]; boss = B.zb <= W[v][0] < B.zb + 60
        if u in (1, 2): return K(m if boss else SZKLO_O if 28 <= W[v][0] < H - 40 else D.OBSYDIAN)
        if u in (0, 3): return K(m if boss else D.GRAFIT if 28 <= W[v][0] < H - 40 else D.OBSYDIAN)
        if r == 't' or u in (4, 9, 15, 19): return K(m if boss else D.OBSYDIAN)
        return K(m)
    E.plat(P, barwa, ('od', (20.0, 0.0, H * .45)), 14, zu=True)
    # tył: żebra zbiegające się ku czubkowi i szczeliny okien między nimi
    zr = np.concatenate([np.arange(6.0, B.zb - 8, 26.0), [B.zb - 5]]); zg = np.linspace(B.zb + 62, H - 26, 7)
    for th in np.radians((222, 246, 270, 294, 318)):
        for zz in (zr, zg):
            p, n, t = B.pkt(th, zz); sz = (B.a(zz) / 50 * 2.3)[:, None]; E.plat(np.stack([p - t * sz - n * .5, p - t * sz * .45 + n * 3.0, p + t * sz * .45 + n * 3.0, p + t * sz - n * .5], 1), D.GRAFIT, (0, -1, 0), 20)
    g = D.los(5)
    for th in np.radians((234, 258, 282, 306)):
        p, n, t = B.pkt(th, zr); D.wstazka(p + n * .25, t, 3.2, SZKLO_O, (0, -1, 0)); zz = g.uniform(40, B.zb - 20, 7); p, n, t = B.pkt(th, zz); D.okna_luzem(p + n * .2, n, t, D.WINO, szer=1.5, wys=6.5, ziarno=int(th * 50))
    # rzadkie wąskie szczeliny w ciemnej czerwieni między żebrami: ktoś czuwa (zamiast kraty bursztynowych okien)
    i = g.integers(0, ile, 44); kth = np.concatenate([g.integers(0, 15, 22) * 6.0 + 123, g.integers(0, 15, 22) * 6.0 - 27]); p, n, t = B.pkt(np.radians(kth), 28 + i * h + h * .37); D.okna_luzem(p, n, t, D.WINO, szer=1.3, wys=h * .62, ziarno=3)
    # pionowe szprosy między okapami na bokach: skala piętra
    Q = []; ths = np.radians(np.concatenate([np.arange(120, 211, 6.0), np.arange(-30, 61, 6.0)]))                 # żebra ciągłe od cokołu po piętra bossa, głębsze niż okapy
    for i in range(ile):
        z0 = 28 + i * h; p, n, t = B.pkt(ths, z0); a, b_, c = p - t * .4, p + t * .4, n * (3.6 if i % 5 == 4 else 2.2); up = B.pkt(ths, z0 + h)[0] - p
        for q0, q1 in ((a, a + c), (a + c, b_ + c), (b_ + c, b_)): Q.append(np.stack([q0, q1, q1 + up, q0 + up], 1))
    Q = np.concatenate(Q); nn = np.cross(Q[:, 1] - Q[:, 0], Q[:, 3] - Q[:, 0]); E.czworokaty(Q, D.GRAFIT, nn)
    # żebra na szkle pięter bossa: światło w pionowych polach, nie w mozaice
    thb = np.radians(np.concatenate([np.arange(20, 176, 5.0), np.arange(200, 356, 12.0)])); p, n, t = B.pkt(thb, B.zb, -2.4); up = B.pkt(thb, B.zb + 58, -2.4)[0] - p; a, b_, c = p - t * .3, p + t * .3, n * 1.6
    Q = np.concatenate([np.stack([q0, q1, q1 + up, q0 + up], 1) for q0, q1 in ((a, a + c), (a + c, b_ + c), (b_ + c, b_))]); nn = np.cross(Q[:, 1] - Q[:, 0], Q[:, 3] - Q[:, 0]); E.czworokaty(Q, D.OBSYDIAN, nn)
    # cienka zimna linia na grzbiecie haka: nocą rysuje jego obrys na czarnym niebie
    zl = np.linspace(.50 * H, H - 3, 22); sz = np.clip(B.a(zl) / 24, .35, 1)[:, None] * 1.3
    for th, ku in ((0.0, (1, 0, .3)), (pi, (-1, 0, -.3))):                   # oba ostrza: grzbiet i wewnętrzny łuk, żeby hak czytał się z obu kierunków lotu
        p, n, t = B.pkt(th, zl, .5); k = np.gradient(p, axis=0); k /= np.linalg.norm(k, axis=1, keepdims=True); bok = np.cross(k, n); E.plat(np.stack([p - bok * sz, p + n * .9, p + bok * sz], 1), D.ZIMNA, ku, 60)
    # jedna karminowa linia: w szczelinie lica, od cokołu po zagięcie haka
    zl = np.concatenate([np.arange(30.0, B.zb - 1, 20.0), [B.zb - 5]]); p, n, t = B.pkt(np.radians(79.0), zl, -3.3); D.wstazka(p, t, H / 140, E.KARMIN, (0, 1, 0))
    zl = np.linspace(B.zb + 61, H - 40, 9); p, n, t = B.pkt(np.radians(79.0), zl, -3.3 * np.clip((H - 20 - zl) / 30, 0, 1) + .3); D.wstazka(p, t, H / 140 * np.clip(B.a(zl) / 30, .45, 1)[:, None], E.KARMIN, (0, 1, 0))
    # zieleń zwisa z półek po obu stronach szczeliny, jak na Klifie
    for i in range(4, ile, 5):
        zz = 28 + (i + 1) * h
        for a0, a1 in ((116, 150), (30, 62)): q = B.pkt(np.radians(np.linspace(a0, a1, 5)), zz, 3.0)[0][:, :2]; E.zwisy(q if a0 > 90 else q, zz, (5, 12), 9.0, .8)


def pietra_bossa(B):
    """Taras przed piętrami bossa: wspornik z czarnym basenem na krawędzi, ludzie, dwie palmy."""
    z = B.zb; cx = float(B.os(z)); y0 = float(B.b(z)) - 4; plan = np.concatenate([E.elipsa(27, 23, 16, cx, y0, 2.3, 0, -8, 188)]); N.bryla(plan, z - 3.2, z, D.GRAFIT, None, E.SPOD); q = E.odsun(N._ccw(plan), -.6, True)
    E.profil(N._ccw(plan), [(0, z - 3.2, None), (-.2, z - 3.0, E.CIEPLA), (-2.4, z - 3.0, None)], True)                                   # ciepła obwódka od spodu
    bas = E.elipsa(15, 4.2, 14, cx, y0 + 16.5, 2.6); E.taras_z_basenem(q, z, bas, 41, 4, 16, przelew=(0, 1), posadzka=E.DREWNO); E.lampa((cx, y0 + 8, z + 9), (0, .3, -1), 1.4, (26, 10), (1.0, .55, .28))


def taras_trzonu(B, z, kat, rx, ry, ogrod, ziarno):
    """Kondygnacja specjalna: głęboki wspornik z ogrodem albo czarnym basenem, za nim dwa piętra słabo oświetlonego wnętrza we wnęce."""
    th = math.radians(kat); p, n, t = B.pkt(th, z); c = p + n * (ry - 9); ka = math.atan2(t[1], t[0]); plan = E.elipsa(rx, ry, 18, c[0], c[1], 2.4, ka); N.bryla(plan, z - 3.4, z, D.GRAFIT, None, E.SPOD)
    E.profil(N._ccw(plan), [(0, z - 3.4, None), (-.2, z - 3.2, E.CICHA), (-2.6, z - 3.2, None)], True); q = E.odsun(N._ccw(plan), -.6, True)
    ths = th + np.linspace(-.34, .34, 9) * (60.0 / max(float(B.a(z)), 30)); pw, nw, tw = B.pkt(ths, z + .4, 1.0); gora = B.pkt(ths, z + 9.5, 1.0)[0]; E.plat(np.stack([pw, gora], 1), lambda i, j: K(E.SALA2 if i % 3 else D.OBSYDIAN), tuple(n), 20); E.plat(np.stack([gora, B.pkt(ths, z + 10.6, 3.4)[0]], 1), OKAP, (0, 0, -1), 20)
    if ogrod: E.pokrywa(q, z + .1, E.BETON); E.balustrada(q, z, 1.2, zamk=True, m=D.GRAFIT); o = E.elipsa(rx * .62, ry * .5, 12, c[0] + n[0] * ry * .25, c[1] + n[1] * ry * .25, 2.2, ka); E.ogrod(o, z, ziarno, 6.0, (6, 12)); E.zwisy(E.elipsa(rx, ry, 12, c[0], c[1], 2.4, ka, -30, 210), z, (5, 12), 8.0, .7); D.tlum(c[0] - 8, c[0] + 8, c[1] - 6, c[1] + 6, z + .15, 10, ziarno)
    else: bas = E.elipsa(rx * .55, 4.0, 12, c[0] + n[0] * (ry - 7.5), c[1] + n[1] * (ry - 7.5), 2.6, ka); E.taras_z_basenem(q, z, bas, ziarno, 3, 14, przelew=(float(n[0]), float(n[1])), posadzka=E.DREWNO, barwa=E.BASEN_C)


def talerz(B):
    """Lądowisko: talerz na łabędziej szyi. Od spodu karminowy pierścień, na płycie krąg świateł, ślizgacz i obsługa."""
    z = B.zt; r = 54.0; xt = float(B.os(z) + B.a(z)); cx = xt + 62; cy = 4.0
    N.obrotowa(cx, cy, [(z - 24, 5.0, D.OBSYDIAN), (z - 9, 22, D.OBSYDIAN), (z - 5.2, r - 9, E.KARMIN), (z - 4.4, r - 3.5, D.GRAFIT), (z - 3.0, r, D.GRAFIT), (z + .2, r + 1.2, D.GRAFIT), (z + 1.3, r + .4, D.GRAFIT), (z + 1.3, r - .6, E.CIEPLA), (z, r - .9, E.BETON), (z, r - 10, E.CICHA), (z, r - 11.2, E.BETON), (z, 15, E.CIEPLA), (z, 13.6, E.BETON), (z, 0.0, None)], 32)
    S = np.array([(xt - 14, 0, z - 96), (xt + 6, 1, z - 62), (cx - 22, 3, z - 30), (cx, cy, z - 16)]); t = np.linspace(0, 1, 9)[:, None]; C = (1 - t) ** 3 * S[0] + 3 * (1 - t) ** 2 * t * S[1] + 3 * (1 - t) * t ** 2 * S[2] + t ** 3 * S[3]; R.rura(C, np.linspace(13, 8, 9), D.OBSYDIAN, 8, (False, False), 50)
    R.rura(C + (0, 0, 1.5), np.linspace(13.3, 8.3, 9) * .0 + 1.1, D.GRAFIT, 3, (False, False))
    # kładka do wieży i mały pawilon obsługi przy trzonie
    E.czworokaty([[(xt - 2, cy - 2.4, z + 6.5), (cx - r + 9, cy - 2.4, z + 6.5), (cx - r + 9, cy + 2.4, z + 6.5), (xt - 2, cy + 2.4, z + 6.5)]], SZKLO_O, (0, 0, 1))      # zamknięty rękaw dla pasażerów: z talerza prosto do wieży
    for s in (1, -1): E.czworokaty([[(xt - 2, cy + s * 4.1, z + 3.4), (cx - r + 9, cy + s * 4.1, z + 3.4), (cx - r + 9, cy + s * 2.4, z + 6.5), (xt - 2, cy + s * 2.4, z + 6.5)]], SZKLO_O, (0, s, .5))
    for s in (1, -1): E.czworokaty([[(xt - 2, cy + s * 4.05, z + 1.6), (cx - r + 9, cy + s * 4.05, z + 1.6), (cx - r + 9, cy + s * 4.05, z + 3.4), (xt - 2, cy + s * 4.05, z + 3.4)]], E.SALA2, (0, s, 0))
    for x in np.linspace(xt, cx - r + 9, 6): R.rura([(x, cy - 4.7, z + .2), (x, cy - 2.4, z + 6.5), (x, cy + 2.4, z + 6.5), (x, cy + 4.7, z + .2)], .35, D.GRAFIT, 3, (False, False))
    N.pudla([(cx - r + 7, cx - r + 13, cy - 6, cy + 6, z, z + 7.5)], D.GRAFIT, 'd'); E.czworokaty([[(cx - r + 13.1, cy - 3.5, z + .3), (cx - r + 13.1, cy + 3.5, z + .3), (cx - r + 13.1, cy + 3.5, z + 5.5), (cx - r + 13.1, cy - 3.5, z + 5.5)]], E.SALA, (1, 0, 0))      # śluza na talerzu
    D.kladka((xt - 3, cy, z + .1), (cx - r + 6, cy, z + .1), 7.0, D.GRAFIT, False, E.CICHA); E.balustrada(np.array([(xt - 2, cy + 3.4), (cx - r + 4, cy + 3.4)]), z + .1, 1.2, swiatlo=True, m=D.GRAFIT); E.balustrada(np.array([(cx - r + 4, cy - 3.4), (xt - 2, cy - 3.4)]), z + .1, 1.2, swiatlo=True, m=D.GRAFIT)
    E.jacht(cx + 4, cy - 2, 46, 2.5, 2, z + 3.2); N.pudla([(cx + 4 + s * 9, cx + 4 + s * 9 + 1, cy - 12, cy + 8, z, z + 3.2) for s in (-1, 1)], D.GRAFIT, 'd')
    g = D.los(9); a = g.uniform(0, 6.28, 22); rr = g.uniform(18, 46, 22); E.ludzie(np.column_stack([cx + rr * np.cos(a), cy + rr * np.sin(a), np.full(22, z + .05)]), 8)
    E.skrzynki([(cx + 30 * math.cos(q), cy + 30 * math.sin(q), z) for q in (1.2, 1.5, 4.4)], [(5, 3, 2.6)], E.BLACHA); E.lampa((cx, cy, z + 26), (0, 0, -1), .9, (40, 40), (1.0, .60, .34)); E.lampa((cx - 10, cy, z - 26), (-.5, 0, -1), 1.6, (30, 30), (1.0, .06, .09))


def cokol(B, teren):
    """Trzy ciemne warstwy z ogrodem, portal ku wodzie z ciepłym wnętrzem, dwa czarne lustra wody i straż."""
    pl = lambda rx, ry, y, f=0.0: E.faluj(E.elipsa(rx, ry, 48, 12, y, 2.6), 2.2, 5, f); P1, P2 = pl(124, 90, 4), pl(102, 72, 0, 1.3); kw = dict(m=D.GRAFIT, okna=E.SZKLO_C, posadzka=E.BETON)
    E.warstwa(P1, 0, 14, wysun=5, szklo=.60, swiatlo=E.CICHA, **kw); E.warstwa(P2, 14, 14, wysun=4.4, szklo=.58, swiatlo=E.CIEPLA, **kw)
    g = D.los(3); q = E.odsun(P1, 3.6, True); p, n_, t_ = None, None, None; W = N._wzdluz(E.odsun(P1, .3, True), 11.0, True); W = W[g.random(len(W)) < .5]; D.okna_luzem(np.column_stack([W[:, :2], np.full(len(W), 4.6)]), np.column_stack([W[:, 3], -W[:, 2], 0 * W[:, 0]]), np.column_stack([W[:, 2:], 0 * W[:, 0]]), szer=6.5, wys=3.4, ziarno=4)
    for a0, a1, zi in ((200, 250, 1), (290, 340, 2), (120, 165, 3), (15, 60, 4)): s = np.radians(np.linspace(a0, a1, 9)); o = np.stack([12 + 120 * np.cos(s), 4 + 86 * np.sin(s)], 1); i = np.stack([12 + 105 * np.cos(s), 4 + 74 * np.sin(s)], 1); E.ogrod(np.concatenate([o, i[::-1]]), 14, 70 + zi, 8.5, (6, 12), mix='oranzeria'); E.zwisy(o, 14, (4, 9), 10, .7)
    E.wejscie(12, 99, 0, 90, 30, 30, 44, akcent=E.CIEPLA, jezyk=13, m=D.GRAFIT)
    for s in (1, -1): E.basen(np.array([(12 + s * 26 - 5, 106), (12 + s * 26 + 5, 106), (12 + s * 26 + 5, 166), (12 + s * 26 - 5, 166)]), .1, .8, m=E.BASEN_C); E.palma_w_donicy([(12 + s * 38, y, 0) for y in (112, 136, 160)], (10, 14), 5)
    E.profil(np.array([(-4, 166), (-4, 104)]), [(0, 0, E.CICHA), (0, .35, None)], False); E.profil(np.array([(28, 104), (28, 166)]), [(0, 0, E.CICHA), (0, .35, None)], False)
    P = np.array([(12 + s * 9, 104 + i * 12, .1) for i in range(5) for s in (-1, 1)] + [(12 + g.uniform(-9, 9), g.uniform(102, 186), .1) for _ in range(26)]); E.ludzie(P, 6); E.lampa((12, 116, 22), (0, .4, -1), .9, (26, 12), (1.0, .58, .30))
    if teren == 'dol':                                                        # nad dolnym miastem wejście stoi na wysuniętym pomoście
        pl_ = E.elipsa(52, 96, 24, 12, 96, 3.2, 0, -8, 188); N.bryla(pl_, -4.5, -.05, D.GRAFIT, E.BETON, E.SPOD); E.profil(N._ccw(pl_), [(0, -4.5, None), (-.3, -4.4, E.CIEPLA), (-3.0, -4.4, None)], True); E.balustrada(E.elipsa(51.5, 95.5, 16, 12, 96, 3.2, 0, 12, 168), 0, 1.2, m=D.GRAFIT)
        for s in (1, -1): R.rura([(12 + s * 30, 150, -4), (12 + s * 16, 70, -52)], (2.2, 3.4), D.OBSYDIAN, 6, (False, False))
    if teren in ('taras', 'brzeg', 'stok'): E.schody(-12, 36, 238, 256, -6, 0, 8, D.GRAFIT); E.pomost([(12, 250), (12, 300), (40, 322)], 5.0); E.jacht(-6, 292, 62, 1.57, 2); E.jacht(52, 336, 30, .4, 5)


def korzen(B, glebia=280.0, dno=-132.0):
    """Pod bulwarem ta sama soczewka rozszerza się w dół: beton, galerie z żółtym światłem zaplecza, rury, dobudówki. Karminowa linia schodzi aż do dna."""
    ile = max(1, round(glebia / 28)); h = glebia / ile; g = D.los(11)
    for i in range(ile):
        z1, z0 = -i * h, -(i + 1) * h; q = B.plan(z0 + h * .5, 0.0, 22); okna = E.SZKLO if i % 3 != 2 else E.BETON_J
        E.profil(q, [(0, z0, E.BETON), (0, z0 + h * .10, okna), (0, z0 + h * .52, D.ZAPLECZE if i % 2 else E.SALA2), (1.4, z0 + h * .56, E.SALA2), (6.2, z0 + h * .62, E.BETON), (6.2, z0 + h * .70, E.BETON_J), (0, z0 + h * .70, E.BETON), (0, z1, None)], True, 20)
        o = E.odsun(q, 5.9, True); L = np.concatenate([o, o[:1]]); N.tasma(L, z0 + h * .70, L, z0 + h * .70 + 1.2, E.BLACHA, False, 1.0); Wq = np.concatenate([q, q[:1]])
        E.dobudowki(Wq, z0 + h * .02, z0 + h * .30, 9, 110 + i, (4, 9), (8, 20), (4, h * .26), .8, 400.0); E.dobudowki(L, z0 + h * .70, z0 + h * .74, 5, 160 + i, (3, 6), (6, 13), (3, 5.5), .8, 400.0)
        r = np.column_stack([E.odsun(q, 2.0, True), np.full(len(q), z0 + h * .92)]); r = np.concatenate([r[8:], r[:9]]); E.rury(r[2:14], 1.2, 2, 2.6, n=4)
        if i % 4 == 1: d = E.odsun(q, 6.6, True); j = np.arange(9, 20); E.neon(np.column_stack([d[j], np.full(len(j), z0 + h * .58)]), E.FIOLET if z0 > -140 else E.ABSYNT, .6)
    for th in np.radians((150, 205, 250, 290, 335, 20)): zz = np.array([0.0, -glebia * .5, -glebia]); p = B.pkt(th, zz, 3.2)[0]; R.rura(p, 1.2, (E.RDZA, E.BETON_J, E.BLACHA)[int(th * 7) % 3], 5, (False, False))
    zz = np.linspace(-1.0, -glebia, 6); p = B.pkt(np.radians(79.0), zz, 7.4)[0]; R.rura(p, B.H / 140 / 2, E.KARMIN, 4, (False, False)); R.rura(p - (1.6, 2.2, 0), .8, E.CIEMNE, 4, (False, False))
    for zz in np.arange(-h * .3, -glebia, -h * 2): p = B.pkt(np.radians(79.0), zz, 7.4)[0]; q = B.pkt(np.radians(79.0), zz, 0.0)[0]; R.rura([q, p], .5, E.CIEMNE, 3, (False, False))
    # brama towarowa na poziomie dna dolnego miasta
    # prywatny port bossa na dnie dolnego miasta: wielki cofnięty wlot, ciężka brama podniesiona do połowy, pomost, czarna woda i ślizgacz
    if -glebia < dno < -20:
        y = float(B.b(dno)) + 1.5; x = float(B.os(dno)) - 6; E.wejscie(x, y, dno, 90, 54, 36, 46, akcent=E.KARMIN, jezyk=0, m=E.BETON_J); N.pudla([(x - 25, x + 25, y - 3.4, y - 2.2, dno + 17, dno + 34)], D.BRAMA, ''); E.czworokaty([[(x - 25, y - 2.1, dno + 17), (x + 25, y - 2.1, dno + 17), (x + 25, y - 2.1, dno + 18.2), (x - 25, y - 2.1, dno + 18.2)]], D.PAS_Z, (0, 1, 0))
        for s in (1, -1): N.pudla([(x + s * 31 - 3.5, x + s * 31 + 3.5, y - 2, y + 9, dno, dno + 40)], E.BETON, 'd'); E.lampion((x + s * 31, y + 9.8, dno + 33), 1.1, E.CZERWONE, 5); R.rura([(x + s * 31, y + 3, dno + 40), (x + s * 31, y + 3, -6.0)], 1.6, E.BETON_J, 5, (False, False))      # pion łączy port z górnym wejściem
        bs = np.array([(x - 22, y + 16), (x + 22, y + 16), (x + 22, y + 74), (x - 22, y + 74)]); E.pokrywa(bs, dno + .35, D.WODA_C); E.profil(bs, [(.1, dno + .2, E.CICHA), (.1, dno + .8, E.BETON_J), (1.6, dno + .8, None)], True)
        N.pudla([(x - 3, x + 3, y + 2, y + 52, dno + .2, dno + 1.4)], E.BETON_J, 'd'); E.jacht(x + 11, y + 40, 38, pi / 2, 2, dno + .35); E.jacht(x - 12, y + 52, 24, -pi / 2, 6, dno + .35)
        E.skrzynki([(x + s * 21, y + 7, dno) for s in (-1, 1, 1.25)], [(7, 5, 4.5)], E.BLACHA); D.tlum(x - 3, x + 3, y + 4, y + 50, dno + 1.4, 14, 4); E.ludzie(np.array([(x + s * 5, y + 3 + i * 4, dno + .1) for i in range(3) for s in (-1, 1)]), 6)


def zbuduj(teren='taras', wysokosc=760.0, korzen_=None, glebia=280.0, dno=-132.0, **_):
    B = Ostrze(float(wysokosc)); wyn = []
    trzon(B); taras_trzonu(B, .33 * B.H, 128.0, 30.0, 25.0, True, 51); taras_trzonu(B, .52 * B.H, 54.0, 25.0, 21.0, False, 52); wyn.append(E.czesc('Cień · ostrze')); pietra_bossa(B); talerz(B); wyn.append(E.czesc('Cień · talerz i taras bossa')); cokol(B, teren); wyn.append(E.czesc('Cień · cokół'))
    if korzen_ or (korzen_ is None and teren == 'dol'): korzen(B, float(glebia), float(dno)); wyn.append(E.czesc('Cień · korzeń'))
    return wyn + E.zamknij_ekrany()
