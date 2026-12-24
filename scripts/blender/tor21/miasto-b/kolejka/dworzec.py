# WIELKA KOLEJKA · dworzec „Muszla”: cztery tory między peronami na wodzie, dach z dziewięciu płatków muszli, kładka nad torami, nabrzeże i promenada
# do terminalu „Manta”. Układ lokalny: u wzdłuż torów (kierunek jazdy), v w bok (+ ku „Mancie”), h nad tarasem; zero w `SRODEK`.
import math
from functools import lru_cache
import numpy as np
import projekt as J
from ksztalty import *

F = J.F; WODA = 14.0; NAB = 22.0                     # lustro laguny, pokład nabrzeża
U0, U1 = -252.0, 238.0                               # zasięg peronów wzdłuż torów
TAFLA = (.10, .17, .19, .50)                         # gładkie szkło balustrad (kod zestawu), bez pokoi za szybą
SUFIT, SUFIT2 = (.62, .33, .125, .61), (.44, .24, .092, .61)


@lru_cache(None)
def rama():
    P0 = F.ramka(F.s_zn('peron0') - 40)[0]; P1 = F.ramka(F.s_zn('odjazd') - 40)[0]; d = P1 - P0; d[2] = 0; d = d / np.linalg.norm(d); return (P0 + P1) / 2 * (1, 1, 0), d, np.array([-d[1], d[0], 0.])


def miejsce(): C, d, _ = rama(); return (float(C[0]), float(C[1]), 0.0, math.degrees(math.atan2(d[1], d[0])))


@lru_cache(None)
def os_toru():
    """Oś trasy w układzie dworca: u → (v, wysokość głów). Perony idą równolegle do torów także na łuku."""
    C, d, p = rama(); s = np.arange(-560, 900, 6.0) + F.s_zn('peron0'); q = F.ramka(s % F.tor().L)[0] - C; return q @ d, q @ p, q[:, 2]


def tor_v(u): U_, V, _ = os_toru(); return np.interp(u, U_, V)
def tor_h(u): U_, _, H = os_toru(); return np.interp(u, U_, H) - 1.95      # poziom pokładu wagonu


def _pas(b, u, v0, h0, v1, h1, kol, zn=None, gladko=False, par=(0, 0)):
    """Wstęga wzdłuż peronu między dwiema liniami (v, h), liczby albo tablice."""
    f = lambda q: np.broadcast_to(np.asarray(q, float), u.shape); P = np.stack([np.column_stack([u, f(v0), f(h0)]), np.column_stack([u, f(v1), f(h1)])], 1); b.plat(P, kol, zn=zn, gladko=gladko, par=par)


def _peron(b, v0, pol, p):
    """Peron wyspowy: łagodnie zwężone końce, dół ze szklaną galerią, krawędź ze światłem, środkiem pas zieleni albo ławek."""
    n = (19, 7, 3)[p]; u = np.linspace(U0, U1, n); kon = np.sqrt(np.clip(1 - np.clip((np.abs(u - (U0 + U1) / 2) - (U1 - U0) / 2 + 26) / 27, 0, 1) ** 2, .05, 1)); w = pol * kon; v, h = tor_v(u) + v0, tor_h(u); dol = np.full(n, 7.0); sr = np.column_stack([u, v, h - 10])
    _pas(b, u, v - w, h, v + w, h, POSADZKA, zn=sr)
    for z in (-1, 1):
        k = v + z * w
        if p < 2: _pas(b, u, k - z * 1.3, h + .05, k - z * .55, h + .05, CIEPLE, zn=sr)                                                     # linia bezpieczeństwa
        _pas(b, u, k, h, k, h - 1.5, PORC, zn=sr); _pas(b, u, k, h - 1.5, k - z * .7, h - 2.6, CIEPLE, zn=sr)
        if p == 0: _pas(b, u, k - z * .7, h - 2.6, k - z * 2.4, h - 3.6, PORC, zn=sr); _pas(b, u, k - z * 2.4, h - 3.6, k - z * 2.4, h - 10.2, SZYBA, zn=sr); _pas(b, u, k - z * 2.4, h - 10.2, k - z * .8, h - 11.6, MOSIADZ, zn=sr); _pas(b, u, k - z * .8, h - 11.6, k - z * .8, dol, PORC, zn=sr)
        else: _pas(b, u, k - z * .7, h - 2.6, k - z * 1.6, dol, tuple(np.array(PORC) * .55 + np.array(SZYBA) * (.45, .45, .45, 0)), zn=sr)
    for i, kier in ((0, -1), (-1, 1)): b.denko([(u[i], v[i] - w[i], h[i]), (u[i], v[i] + w[i], h[i]), (u[i], v[i] + w[i], 7.0), (u[i], v[i] - w[i], 7.0)], PORC, (kier, 0, 0))
    if p: return
    for z in (-1, 1):                                                                         # barierki ze szkła między drzwiami wagonów, po dwie na wagon
        for x in np.arange(U0 + 34, U1 - 40, 13.5):
            for a, c in ((x, x + 8.4),): P = [(e, tor_v(e) + v0 + z * (pol - 2.0), tor_h(e) + q) for e, q in ((a, .1), (c, .1), (c, 1.35), (a, 1.35))]; [b.czworokaty([P], TAFLA, N=np.broadcast_to((0, s, 0.), (1, 4, 3))) for s in (-1, 1)]; b.rura([P[3], P[2]], .11, ZLOTO, 3, (False, False))
    for i, x in enumerate(np.arange(U0 + 40, U1 - 30, 27.0)):
        s = np.array([x, tor_v(x) + v0, tor_h(x)])
        if i % 2: b.pudlo(s + (0, 0, .45), (7.5, 2.3, .9), PORC, sciecie=.7); b.pudlo(s + (0, 0, 1.0), (7.1, 1.9, .25), DREWNO)
        else: _lampa(b, s, 7.5)


def _lampa(b, s, h):
    """Perła na łodydze: światło peronów i promenady."""
    s = np.asarray(s, float); b.rura([s, s + (0, 0, h)], [.30, .16], ZLOTO, 3, (False, False)); b.toczona([(0, h - .1, BIALE), (.74, h + .5, BIALE), (.66, h + 1.15, BIALE), (0, h + 1.65, None)], s, 5, wiek=False)


def _platek(b, i, n, dl, p):
    """Płatek muszli: łuk nad torami, z przodu wyższy, karbowany jak muszla. Wierzch z porcelany, spód świeci ciepło między żebrami."""
    u0, u1 = (-1 + 2 * i / n) * dl * .53, (-1 + 2 * (i + 1.24) / n) * dl * .53; sr = 1 - ((i - (n - 1) / 2) / 5.2) ** 2; hh = 84 + 48 * max(sr, 0) ** .9; ww = 141 + 13 * sr; m = (61, 17, 9)[p]; k = (7, 4, 2)[p]; X = np.linspace(-1, 1, m); e = np.linspace(0, 1, k); karb = (2.4, 0, 0)[p]
    def pow_(d):                                                               # dolny brzeg wznosi się po obu stronach stopy: między stopami są łukowe otwory na wodę
        W = []
        for a in e: x = X * (1 - .155 * (abs(a - .32) / .68) ** 1.35); W.append(np.column_stack([u0 + (u1 - u0) * a + 17 * (1 - x * x) * (a - .3), x * ww * (1 - .19 * a) - np.sign(x) * d * .8, 21 + (hh * (1 - .19 * a) + karb * (np.cos(PI * 12 * X) - 1) * (.4 + .6 * a)) * (1 - np.abs(x) ** 2.4) - d]))
        return np.stack(W)
    G, D = pow_(0.0), pow_(2.4 if p < 2 else 3.0); os_ = np.column_stack([np.linspace(u0, u1, k), np.zeros(k), np.full(k, -20.)]); b.plat(G, PORC, zn=os_); _spod(b, D, p, m, k)
    A, B = G[0], D[0]; b.czworokaty(np.stack([A[:-1], A[1:], B[1:], B[:-1]], 1), CIEPLE, od=(u0 + 40, 0, 30)); C, E_ = G[-1], D[-1]; b.czworokaty(np.stack([C[:-1], C[1:], E_[1:], E_[:-1]], 1), PORC, od=(u0 - 40, 0, 30))
    if p == 2: return
    for j, z in ((0, -1), (-1, 1)): b.czworokaty(np.stack([G[:-1, j], G[1:, j], D[1:, j], D[:-1, j]], 1), ZLOTO, od=(0, 0, 40)) if p else b.rura((G[:, j] + D[:, j]) / 2, 1.5, ZLOTO, 4, (True, True))      # obrzeże łuku
    b.rura(G[0] + (-.5, 0, .7), 1.25 if p == 0 else 1.6, ZLOTO, 4 if p == 0 else 3, (False, False)); b.rura(G[-1] + (0, 0, .5), 1.0, ZLOTO, 3, (False, False))
    if p == 0:
        for j in range(5, m - 1, 5): b.rura(G[:, j] + (0, 0, .35), .75, ZLOTO, 3, (False, False))                                       # żebra muszli w bruzdach
    for z, j in ((-1, 0), (1, -1)):                                                            # przypory: płatek schodzi na stopę w wodzie, a między stopami zostaje przejście
        v = z * ww * .955; u_ = u0 + (u1 - u0) * .32; S = np.array([(u_, v * .995, 32), (u_ - 1, v * 1.012, 20), (u_ - 3, v * 1.03, 8), (u_ - 4, v * 1.035, 3)]); b.rura(S, [3.4, 3.9, 5.4, 7.2], PORC, 8 if p == 0 else 4, (False, False), b=1.9, gora=(0, 1., 0))
        if p == 0: b.toczona([(12.5, -2, BETON), (12.5, WODA + .4, TURKUS), (12.5, WODA + 1.7, PORC), (11.6, WODA + 2.4, PORC), (7.2, WODA + 4.0, None)], (u_ - 3.4, v * 1.033, 0), 14, a=1.0, b=.78, wiek=False)


def _spod(b, D, p, m, k):
    """Sufit płatka: normalne w dół, na przemian jaśniejsze i ciemniejsze kasety."""
    kol = np.broadcast_to(np.array(SUFIT), (k - 1, m - 1, 4)).copy(); j = np.arange(m - 1) % 5      # bruzda: jasne dno, ciemniejsze żebro na styku
    if p == 0: kol[:, (j == 0) | (j == 4)] = SUFIT2
    kol[..., :3] *= np.linspace(1.12, .70, k - 1)[:, None, None]
    zn = np.column_stack([D[:, m // 2, 0], np.zeros(k), np.full(k, 600.)]); b.plat(D, kol, zn=zn)


def _tacka(b, u, v, r, z0, p=0):
    """Donica z murkiem do siedzenia; drzewo stawia lista `drzewa`."""
    b.toczona([(r, 0, PORC), (r, .9, DREWNO), (r * .82, .95, ZIELEN), (0, 1.05, None)], (u, v, z0), 8, wiek=False)


def _pawilon(b, u, v, z0, r=7.0):
    """Kiosk jak perła w otwartej muszelce: ciepłe wnętrze pod karbowanym dachem."""
    b.toczona([(r, 0, PORC), (r, .9, SZYBA), (r * .97, 1.6, KABINA), (r * .97, 3.3, SZYBA), (r, 3.7, ZLOTO), (r * 1.28, 4.1, PORC), (r * 1.18, 5.0, PORC), (r * .72, 6.9, PORC), (r * .2, 7.7, ZLOTO), (0, 8.8, None)], (u, v, z0), 16, wiek=False)


def _nabrzeze(b, p):
    """Obrys wokół peronów: szeroki pokład przy torach skrajnych (poziom peronu), niżej nabrzeże nad wodą ze stopniami."""
    n = (15, 6, 3)[p]
    for z in (-1, 1):
        u = np.linspace(U0 - 6, U1 + 4, n); v = tor_v(u); h = tor_h(u); a, c = v + z * 83.4, z * np.full(n, 113.0); sr = np.column_stack([u, z * np.full(n, 98.0), h - 9]); _pas(b, u, a, h, c, h, POSADZKA, zn=sr); _pas(b, u, a, h, a, h - 1.5, PORC, zn=sr); _pas(b, u, a, h - 1.5, a + z * .7, h - 2.6, CIEPLE, zn=sr); _pas(b, u, a + z * .7, h - 2.6, a + z * 1.6, 7.0, (.36, .35, .32, 0.), zn=sr)
        # ściana frontowa pokładu: od strony „Manty” z ekranem we wnęce, od strony Redy z arkadami lokali
        if z < 0 or p: _pas(b, u, c, h, c + z * .8, h - 1.4, PORC, zn=sr); _pas(b, u, c + z * .8, h - 1.4, c, h - 1.9, CIEPLE, zn=sr); _pas(b, u, c, h - 1.9, c, NAB, SZYBA if p == 0 else (.20, .16, .12, 0.), zn=sr)
        else: _pas(b, u, c, h, c + .8, h - 1.2, ZLOTO, zn=sr); _pas(b, u, c + .8, h - 1.2, c - .6, h - 1.8, MOSIADZ, zn=sr); _pas(b, u, c - .6, NAB + 1.2, c + .8, NAB + .7, MOSIADZ, zn=sr); _pas(b, u, c + .8, NAB + .7, c + .8, NAB, ZLOTO, zn=sr)
        for i, kier in ((0, -1), (-1, 1)): b.czworokaty([[(u[i], a[i], h[i]), (u[i], c[i], h[i]), (u[i], c[i], 7.0), (u[i], a[i], 7.0)]], PORC, N=np.broadcast_to((kier, 0, 0.), (1, 4, 3)))
        # dolne nabrzeże
        uu = np.linspace(U0 - 40, U1 + 34, n); kr = z * (152 - 26 * np.clip((np.abs(uu - (uu[0] + uu[-1]) / 2) / ((uu[-1] - uu[0]) / 2) - .86) / .14, 0, 1) ** 2); wn = np.full(n, z * 112.0); s2 = np.column_stack([uu, z * np.full(n, 130.0), np.full(n, 6.0)]); _pas(b, uu, wn, NAB, kr, NAB, KREM, zn=s2); _pas(b, uu, kr, NAB, kr + z * .8, NAB - .9, PORC, zn=s2); _pas(b, uu, kr + z * .8, NAB - .9, kr + z * .8, NAB - 3.6, PORC, zn=s2); _pas(b, uu, kr + z * .8, NAB - 3.6, kr + z * .1, NAB - 5.4, TURKUS, zn=s2); _pas(b, uu, kr + z * .1, NAB - 5.4, kr + z * .1, 4.0, BETON, zn=s2); _pas(b, uu, wn, NAB, wn, 4.0, BETON, zn=s2)
        for i, kier in ((0, -1), (-1, 1)): b.czworokaty([[(uu[i], wn[i], NAB), (uu[i], kr[i], NAB), (uu[i], kr[i], 4.0), (uu[i], wn[i], 4.0)]], PORC, N=np.broadcast_to((kier, 0, 0.), (1, 4, 3)))
        if p: continue
        for x in (-170.0, -20.0, 150.0):                                                     # szerokie schody z pokładu na nabrzeże
            H = float(tor_h(x)); m = 9; y = np.linspace(0, 1, m + 1)
            for i in range(m): h0, h1 = H - (H - NAB) * i / m, H - (H - NAB) * (i + 1) / m; q0, q1 = z * (113.0 + 13 * y[i]), z * (113.0 + 13 * y[i + 1]); b.czworokaty([[(x - 13, q0, h1), (x + 13, q0, h1), (x + 13, q1, h1), (x - 13, q1, h1)], [(x - 13, q0, h0), (x + 13, q0, h0), (x + 13, q0, h1), (x - 13, q0, h1)]], [KREM, PORC], N=np.stack([np.broadcast_to((0, 0, 1.), (4, 3)), np.broadcast_to((0, z, 0.), (4, 3))]))
            for s in (-1, 1): b.zebro([(x + s * 13.6, z * 113, H + .9), (x + s * 13.6, z * 126.5, NAB + 1.2), (x + s * 13.6, z * 126.5, NAB), (x + s * 13.6, z * 113, NAB)], 1.2, PORC)
        for i, x in enumerate(np.linspace(U0 + 20, U1 - 24, 12)): _lampa(b, (x, z * 146.5, NAB), 8.5)
        for i, x in enumerate((-215.0, -95.0, 60.0, 205.0)): _pawilon(b, x, z * 99.0, float(tor_h(x)), 7.5 if i % 2 else 6.2)
        for x in np.arange(U0 + 12, U1, 24.0):
            if min(abs(x - q) for q in (-215, -95, 60, 205)) > 14 and min(abs(x - q) for q in (-170, -20, 150)) > 17: _tacka(b, x, z * 104.5, 3.2, float(tor_h(x)))
        for x in np.arange(U0 - 20, U1 + 20, 30.0): b.toczona([(.8, 0, ZLOTO), (.55, .9, ZLOTO), (.95, 1.5, ZLOTO)], (x, z * 150.6 if abs(x) < 215 else z * 135, NAB), 6)
        for x in (-120.0, 100.0): b.pudlo((x, z * 172, 15.6), (9, 42, 1.6), DREWNO); [b.rura([(x + s * 4.0, z * y, 4), (x + s * 4.0, z * y, 17.6)], .7, PORC, 5) for s in (-1, 1) for y in (158, 176, 191)]; b.czworokaty([[(x - 4.6, z * 152, 15.0), (x - 4.6, z * 193, 15.0), (x - 4.6, z * 193, 15.8), (x - 4.6, z * 152, 15.8)], [(x + 4.6, z * 152, 15.0), (x + 4.6, z * 193, 15.0), (x + 4.6, z * 193, 15.8), (x + 4.6, z * 152, 15.8)]], TURKUS, od=(x, z * 172, 15.4))      # przystań łodzi


def _kladka(b, p, x=-22.0):
    """Szklana kładka nad torami, z każdego peronu schody ruchome."""
    H = 47.5; w = 8.0; v = np.linspace(-104, 104, 3 if p else 9); L = lambda y, h: np.column_stack([np.full(len(v), x + y), v, np.full(len(v), h)])
    prof = [(-w, H, PORC), (-w - 1.0, H - 1.2, CIEPLE), (-w - .6, H - 2.4, PORC), (-w * .55, H - 4.6, MOSIADZ), (w * .55, H - 4.6, PORC), (w + .6, H - 2.4, CIEPLE), (w + 1.0, H - 1.2, PORC), (w, H, None)]
    for (y0, h0, k), (y1, h1, _) in zip(prof, prof[1:]): b.plat(np.stack([L(y0, h0), L(y1, h1)], 1), k, zn=np.column_stack([np.full(len(v), x), v, np.full(len(v), H - 1.5)]), gladko=False)
    b.plat(np.stack([L(-w, H), L(w, H)], 1), POSADZKA, zn=(x, 0, -100.), gladko=False)
    if p: return
    for s in (-1, 1): Q = np.stack([L(s * w, H), L(s * w, H + 3.4)], 1); b.plat(Q, TAFLA, zn=(x, 0, H), gladko=False); b.plat(Q - (s * .1, 0, 0), TAFLA, zn=(x + s * 400, 0, H), gladko=False); b.rura(L(s * w, H + 3.5), .3, ZLOTO, 4, (False, False))
    for v0 in (-98.0, -46.0, 0.0, 46.0, 98.0):
        for s in (-1, 1):
            u1 = x + s * 40.0; h1 = float(tor_h(u1)); vv = v0 + (float(tor_v(u1)) if abs(v0) < 90 else 0); A, B = np.array([x + s * 8.6, vv, H - .2]), np.array([u1, vv, h1 + .3]); t = jedn(B - A); g = np.array([-t[2] * s, 0, t[0] * s]); g = g if g[2] > 0 else -g
            for y in (-2.1, 2.1): b.czworokaty([[A + (0, y - 1.7, 0), B + (0, y - 1.7, 0), B + (0, y + 1.7, 0), A + (0, y + 1.7, 0)]], GRAFIT, N=np.broadcast_to(g, (1, 4, 3)))
            for y in (-4.1, 0, 4.1): P = [A + (0, y, 1.3), B + (0, y, 1.3), B + (0, y, -1.4), A + (0, y, -1.4)]; b.czworokaty([P, P], PORC, N=np.stack([np.broadcast_to((0, z, 0.), (4, 3)) for z in (-1, 1)])); b.rura([A + (0, y, 1.35), B + (0, y, 1.35)], .22, CIEPLE, 3, (False, False))
            b.czworokaty([[A + (0, -4.1, -1.4), B + (0, -4.1, -1.4), B + (0, 4.1, -1.4), A + (0, 4.1, -1.4)]], PORC, N=np.broadcast_to(-g, (1, 4, 3)))


@lru_cache(None)
def os_promenady(n=33):
    """Oś promenady do wyspy „Manty”: łagodne S, lekko wysklepione."""
    C, d, p = rama(); K = np.array([3560., 838., 0]) - C; k1 = np.array([K @ d, K @ p, 0]); S = bezier3((62, 150, 0), (40, 430, 0), k1 + (-40, -330, 0), k1, n); l = np.concatenate([[0], np.linalg.norm(np.diff(S, axis=0), axis=1).cumsum()]); S[:, 2] = NAB + 6.5 * np.sin(PI * l / l[-1]); return S, l


def _promenada(b, p):
    S, l = os_promenady(); i = {0: slice(None), 1: slice(None, None, 4), 2: slice(None, None, 8)}[p]; S = S[i]; T = np.gradient(S, axis=0); T[:, 2] = 0; T = jedn(T); O = np.column_stack([-T[:, 1], T[:, 0], 0 * l[i]]); q = lambda v, h: S + O * v + (0, 0, h); sr = S - (0, 0, 2.0)
    prof = [(-17, 0, PORC), (-17.8, -1.0, CIEPLE), (-17.4, -2.3, PORC), (-11, -5.2, MUSZLA), (11, -5.2, PORC), (17.4, -2.3, CIEPLE), (17.8, -1.0, PORC), (17, 0, None)] if p == 0 else [(-17, 0, CIEPLE), (-17.4, -2.3, MUSZLA), (0, -5.0, MUSZLA), (17.4, -2.3, CIEPLE), (17, 0, None)]
    for (v0, h0, k), (v1, h1, _) in zip(prof, prof[1:]): b.plat(np.stack([q(v0, h0), q(v1, h1)], 1), k, zn=sr, gladko=p == 0)
    b.plat(np.stack([q(-17, 0), q(17, 0)], 1), KREM, zn=S - (0, 0, 50.)); 
    if p == 0: [b.plat(np.stack([q(v, .04), q(v + 1.0, .04)], 1), CIEPLE2, zn=S - (0, 0, 50.)) for v in (-7.5, 6.5)]; [b.plat(np.stack([q(v, .03), q(v + 5.4, .03)], 1), POSADZKA, zn=S - (0, 0, 50.)) for v in (-2.7,)]
    for j in range(2, len(S) - 1, 3 if p == 0 else 2):                                          # podpory jak kielich na wodzie
        if p == 2: break
        c = S[j] * (1, 1, 0); h = S[j, 2] - 4.9; b.toczona([(6.5, -4, BETON), (6.5, WODA + .3, TURKUS), (6.5, WODA + 1.2, PORC), (3.0, WODA + 3.0, PORC), (3.4, h - 2.0, PORC), (9.5, h, None)] if p == 0 else [(6.5, 0, PORC), (3.5, WODA + 3, PORC), (8, h, None)], c, 12 if p == 0 else 5, wiek=False)
    if p: return
    for z in (-1, 1):
        A, B = q(z * 16.4, 0), q(z * 16.4, 1.3); b.plat(np.stack([A, B], 1), TAFLA, zn=S, gladko=False); b.plat(np.stack([A, B], 1), TAFLA, zn=S + O * z * 200, gladko=False); b.rura(B, .13, ZLOTO, 3, (False, False))
    for j in range(1, len(S) - 1, 2):                                                          # pergola: cienkie złote łuki z listwą światła, co drugi z ławkami
        f = np.linspace(.04, PI - .04, 12); a = np.stack([S[j] + O[j] * 12.6 * math.cos(e) + T[j] * 2.6 * math.sin(e) + np.array([0, 0, 9.6 * math.sin(e) ** .8]) for e in f]); b.rura(a, .34, ZLOTO, 4, (False, False), faza=PI / 4); m = a[2:-2] + (0, 0, -.42); b.czworokaty(np.stack([m[:-1] - T[j] * .22, m[1:] - T[j] * .22, m[1:] + T[j] * .22, m[:-1] + T[j] * .22], 1), CIEPLE, od=S[j] + (0, 0, 40))
        ax = np.stack([T[j], O[j], (0, 0, 1.)])
        for z in (-1, 1): b.pudlo(S[j] + O[j] * z * 9.6 + T[j] * 9 + (0, 0, .45), (6.5, 1.8, .9), PORC, ax, DREWNO, .5); _lampa(b, S[j] + O[j] * z * 14.6 + T[j] * 1.0, 6.5)
    for j in range(2, len(S) - 1, 2):
        for z in (-1, 1): c = S[j] + O[j] * z * 11.2; _tacka(b, c[0], c[1], 2.6, c[2])


def dworzec(p=0):
    b = Zbior(); n = 9
    for i in range(n): _platek(b, i, n, 599.0, p)
    for v0 in (-46.0, 0.0, 46.0): _peron(b, v0, 9.0, p)
    _nabrzeze(b, p); _promenada(b, p)
    if p < 2: _kladka(b, p)
    return b


def ekran():
    """Pas ekranu we wnęce ściany od strony „Manty”: U rośnie w stronę czytania, V 0 na dole, 1 u góry."""
    b = Zbior(); u = np.linspace(U0 - 4, U1 + 2, 15); h = tor_h(u) - 1.8; P = np.stack([np.column_stack([u, np.full(15, 112.5), np.full(15, NAB + 1.2)]), np.column_stack([u, np.full(15, 112.5), h])], 1); Q = np.stack([P[:-1, 0], P[1:, 0], P[1:, 1], P[:-1, 1]], 1); b.czworokaty(Q, (.016, .085, .115, .81), N=np.broadcast_to((0, 1., 0), (14, 4, 3))); s = b.siatka(); s['uv'] = np.column_stack([s['poz'][:, 0] - u[0], (s['poz'][:, 2] - NAB - 1.2) / (np.interp(s['poz'][:, 0], u, h) - NAB - 1.2)]).astype(np.float32); return s


GATUNKI = ('palma', 'daktylowiec')
def drzewa():
    """(n, 10): x, y, z, wysokość, promień, obrót, numer gatunku, odcień × 3 — palmy w donicach pokładu i promenady."""
    L = np.random.default_rng(17); W = []; dod = lambda x, y, z, h: W.append((x, y, z, h, h * .33, L.uniform(0, 6.28), int(L.random() < .3), 1.0, 1.0, 1.0))
    for z in (-1, 1):
        for x in np.arange(U0 + 12, U1, 24.0):
            if min(abs(x - q) for q in (-215, -95, 60, 205)) > 14 and min(abs(x - q) for q in (-170, -20, 150)) > 17: dod(x, z * 104.5, float(tor_h(x)) + .8, L.uniform(9, 12))
    S, l = os_promenady(); T = np.gradient(S, axis=0); T[:, 2] = 0; T = jedn(T); O = np.column_stack([-T[:, 1], T[:, 0], 0 * l])
    for j in range(2, len(S) - 1, 2):
        for z in (-1, 1): c = S[j] + O[j] * z * 11.2; dod(c[0], c[1], c[2] + .8, L.uniform(10, 14))
    return np.array(W)


if __name__ == '__main__': print([dworzec(p).ile for p in range(3)], len(drzewa()), miejsce())
