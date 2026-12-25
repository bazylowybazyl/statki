# KLOCKI LEWEJ STRONY: powłoki prowadzone po krzywej, łuki, litery, łoża. Bufor i osie jak w zestawie dworca (`dworzec21/siatka.py`): x wzdłuż ringu,
# g = bok od osi kanału (rośnie ku kosmosowi), z od płaszczyzny gry, metry. Normalne sprawdza się tu samo (`na_zewnatrz`), więc kolejność punktów jest dowolna.
import functools
import numpy as np
from barwy_lewa import *
from siatka import A, PI, Bufor, _norm

L, POL = 946.0, 473.0
Z0 = -842.0                                  # pokład
ZEBRO = L / 8                                # podział modułu: żebra hali, pola kei, rytm lamp


def bufor(f):
    @functools.lru_cache(None)
    def g(*a, **k):
        b = Bufor(); f(b, *a, **k); return b
    return g


def na_zewnatrz(P, srodek):
    """Siatka punktów (u, v, 3) z normalną du × dv skierowaną od `srodek` (punkt albo (u, 3)); gdy trzeba, odwraca u."""
    n = np.cross(P[1:, :-1] - P[:-1, 1:], P[1:, 1:] - P[:-1, :-1]); c = (P[:-1, :-1] + P[1:, 1:]) / 2; s = np.asarray(srodek, float)
    if s.ndim > 1: s = ((s[:-1] + s[1:]) / 2)[:, None]
    return P if np.sum(n * (c - s)) > 0 else P[::-1]


def powloka(b, C, U, V, sek, m, gladko=False, czapki=False, zamknij=False):
    """Bryła o przekroju `sek` [(v, u)…] prowadzona po punktach C (n, 3); U, V — osie przekroju w punktach. `sek` może mieć kształt (n, k, 2).
    `gladko='wzdluz'` — cieniowanie gładkie wzdłuż krzywej, ostre krawędzie przekroju."""
    C = np.asarray(C, float).reshape(-1, 3); U, V = np.asarray(U, float), np.asarray(V, float); n = len(C); U, V = np.broadcast_to(U, (n, 3)), np.broadcast_to(V, (n, 3)); s = np.asarray(sek, float); s = np.broadcast_to(s, (n, *s.shape[-2:]))
    P = C[:, None] + s[..., :1] * V[:, None] + s[..., 1:] * U[:, None]; k = P.shape[1]; ms = np.asarray(m if np.ndim(m) else [m] * k, int)
    Z = np.concatenate([P, P[:, :1]], 1); n_ = np.cross(Z[1:, :-1] - Z[:-1, 1:], Z[1:, 1:] - Z[:-1, :-1]); c = (Z[:-1, :-1] + Z[1:, 1:]) / 2; sr = P.mean(1); d = np.sum(n_ * (c - (sr[:-1] + sr[1:])[:, None] / 2))
    Q = P if d > 0 else P[::-1]; mm = ms[None].repeat(n - (0 if zamknij else 1), 0)
    if gladko == 'wzdluz': [b.siec(np.stack([Q[:, i], Q[:, (i + 1) % k]], 1), int(ms[i]), True, zwin_u=zamknij) for i in range(k)]
    else: b.siec(Q, mm, gladko, zwin_u=zamknij, zwin_v=True)
    if czapki and not zamknij:
        for i, z in ((0, -1), (n - 1, 1)):
            W = P[i]; q = np.cross(W[1] - W[0], W[2] - W[1]); t = C[min(i + 1, n - 1)] - C[max(i - 1, 0)]; b.wielokat(W if np.dot(np.sum(np.cross(W - W[0], np.roll(W, -1, 0) - W[0]), 0), t) * z > 0 else W[::-1], int(ms[0]))


def plaszcz(b, P, m, srodek, gladko=True):
    """Otwarta powłoka (u, v, 3) zwrócona od punktu `srodek`."""
    P = np.asarray(P, float); b.siec(na_zewnatrz(P, srodek), m, gladko)


def lico(b, pts, x0, x1, m, srodek):
    """Otwarty przekrój (g, z) wyciągnięty wzdłuż x, zwrócony od punktu `srodek` = (g, z) we wnętrzu bryły; m — materiał na każdy odcinek."""
    p = np.asarray(pts, float); P = np.stack([np.column_stack([np.full(len(p), x), p]) for x in (x0, x1)]); plaszcz(b, P, np.asarray(m if np.ndim(m) else [m] * (len(p) - 1), int)[None], A((x0 + x1) / 2, *srodek), False)


def plaska(b, pts, z, m):
    """Wielokąt wypukły na wysokości z, licem w górę; pts [(x, g)…]."""
    p = np.asarray(pts, float); pole = np.sum(p[:, 0] * np.roll(p[:, 1], -1) - np.roll(p[:, 0], -1) * p[:, 1]); p = p if pole > 0 else p[::-1]
    b.wielokat(np.column_stack([p, np.full(len(p), z)]), m)


def pas(b, x0, x1, g0, g1, z, m):
    """Prostokąt na posadzce (licem w górę); x i g mogą być tablicami."""
    x0, x1, g0, g1, z = np.broadcast_arrays(*(np.atleast_1d(np.asarray(v, float)) for v in (x0, x1, g0, g1, z)))
    b.kw(np.stack([np.stack([x0, g0, z], 1), np.stack([x1, g0, z], 1), np.stack([x1, g1, z], 1), np.stack([x0, g1, z], 1)], 1), m)


def tasma(b, S, szer, z, m, w=None, zamknij=False):
    """Pas o szerokości `szer` wzdłuż łamanej S (n, 2) na posadzce. `w` — przesunięcie osi w bok."""
    S = np.asarray(S, float); d = np.roll(S, -1, 0) - np.roll(S, 1, 0) if zamknij else np.gradient(S, axis=0); t = _norm(d); n = np.column_stack([-t[:, 1], t[:, 0]]); z = np.broadcast_to(np.asarray(z, float), len(S)); s = S + n * (w or 0)
    P = np.stack([np.column_stack([s - n * szer / 2, z]), np.column_stack([s + n * szer / 2, z])], 1); b.siec(P, m, zwin_u=zamknij)


def krawez(b, S, szer, z0, z1, m, m_gora=None, zamknij=False, faza=0.0):
    """Murek o przekroju prostokątnym wzdłuż łamanej na posadzce: boki, wierzch, bez spodu."""
    S = np.asarray(S, float); d = np.roll(S, -1, 0) - np.roll(S, 1, 0) if zamknij else np.gradient(S, axis=0); t = _norm(d); n = np.column_stack([-t[:, 1], t[:, 0]]); h = szer / 2; f = faza
    q = lambda k, z: np.column_stack([S + n * k, np.full(len(S), z)])
    kol = [q(-h, z0), q(-h, z1 - f), q(-h + f, z1), q(h - f, z1), q(h, z1 - f), q(h, z0)] if f else [q(-h, z0), q(-h, z1), q(h, z1), q(h, z0)]; mg = m if m_gora is None else m_gora
    b.siec(np.stack(kol, 1), np.array([m, mg, mg, mg, m] if f else [m, mg, m])[None].repeat(len(S) - (0 if zamknij else 1), 0), zwin_u=zamknij)


def oblo(dx, dg, r, n=4):
    """Prostokąt 2dx × 2dg z zaokrąglonymi narożami, przeciwnie do zegara."""
    k = np.linspace(0, PI / 2, n + 1); o = []
    for cx, cg, a in ((dx - r, dg - r, 0), (-dx + r, dg - r, PI / 2), (-dx + r, -dg + r, PI), (dx - r, -dg + r, 1.5 * PI)): o += [(cx + r * np.cos(a + q), cg + r * np.sin(a + q)) for q in k]
    return np.array(o)


def elipsa(a, c, n, kat=(0, 2 * PI), wyk=2.0):
    t = np.linspace(kat[0], kat[1], n + 1); t = t[:-1] if abs(kat[1] - kat[0] - 2 * PI) < 1e-6 else t; q = 2 / wyk
    return np.column_stack([a * np.sign(np.cos(t)) * np.abs(np.cos(t)) ** q, c * np.sign(np.sin(t)) * np.abs(np.sin(t)) ** q])


def lampa_slup(b, x, g, z, h, m=KLOSZ, gr=1.6, n=4):
    """Smukły słup światła: mosiężna stopa, zwężany trzon i świecąca opaska w górnej ćwierci, zamknięta mosiężną czapką."""
    b.toczenie((x, g, z), [(gr * 1.5, 0), (gr * 1.5, h * .035), (gr * .74, h * .06), (gr * .56, h * .70)], [MOSIADZ, MOSIADZ, KAMIEN_J], n, gladko=False); b.toczenie((x, g, z), [(gr * .66, h * .70), (gr * .66, h * .955), (gr * .84, h * .955), (.05, h)], [m, MOSIADZ, MOSIADZ], n, gladko=False)


def oprawa(b, x, g, z, m=LAMPA, dl=7.0, szer=4.0, wys=2.8, kat=0.0):
    """Oprawa w posadzce: fazowana obudowa z kołnierzem, światło wychodzi szczeliną spod osłony na obie strony."""
    q = Bufor(); r = lambda k, d: np.array([(-dl / 2 * k - d, -szer / 2 * k - d), (dl / 2 * k + d, -szer / 2 * k - d), (dl / 2 * k + d, szer / 2 * k + d), (-dl / 2 * k - d, szer / 2 * k + d)])
    q.slup([(r(1, .9), 0), (r(1, .9), wys * .16), (r(1, 0), wys * .30)], [MOSIADZ, MOSIADZ], dol=False, gora=False); q.slup([(r(1, -.25), wys * .28), (r(1, -.25), wys * .62)], m, dol=False, gora=False); q.slup([(r(1, .2), wys * .62), (r(.72, 0), wys)], KAMIEN_J, dol=False); b.wstaw(q, [(x, g, z, kat)])


def szewron(b, X, Y, w, h, gr, m):
    """Strzałka z dwóch pasów: `X`, `Y` przeliczają (u, v) rysunku na punkt; ostrze ku +u, `w` pół wysokości, `h` wysunięcie, `gr` grubość."""
    for s in (-1, 1):
        Q = np.array([[(0, s * w), (gr, s * w), (h + gr, 0), (h, 0)]], float)[:, :: 1 if s > 0 else -1]; P = X + Q[..., :1] * Y[0] + Q[..., 1:] * Y[1]; n = np.cross(P[0, 1] - P[0, 0], P[0, 2] - P[0, 1]); b.kw(P if np.dot(n, np.cross(Y[0], Y[1])) > 0 else P[:, ::-1], m)


def spoczynek(b, x, g0, g1, z0, z1, znak, ku=1, wierszy=4, w_dol=False):
    """Stan spoczynkowy ekranu w płaszczyźnie x = const (lico ku `znak`·x): ciemne pole, linie rozkładu i strzałka drogi. Widać go, dopóki gra nie położy
    treści na siatce `ekrany`. `ku` — strona g, w którą pokazuje strzałka; `w_dol` — strzałka w dół (zejście)."""
    F = [(x, g0, z0), (x, g1, z0), (x, g1, z1), (x, g0, z1)]; b.kw([F if znak > 0 else F[::-1]], EKRAN_T); H, W = z1 - z0, g1 - g0; e = x + znak * .5; c = (z0 + z1) / 2; k = min(H * .34, W * .16)
    N = A(znak, 0, 0); g = g1 - k * 1.7 if ku > 0 else g0 + k * 1.7; os = A(0, 0, -1.0) if w_dol else A(0, ku, 0.0); bok = np.cross(N, os)
    for i in range(2 if w_dol or wierszy < 2 else 3): szewron(b, A(e, g, c) + os * k * ((i - (.5 if w_dol or wierszy < 2 else 1)) * .78 - .5), (os, bok), k * (.72 if w_dol else .95), k * .62, k * .30, EKRAN_L)
    a0, a1 = sorted((g1 - k * 3.6 if ku > 0 else g0 + k * 3.6, g0 + W * .05 if ku > 0 else g1 - W * .05)); L_ = a1 - a0
    for i in range(wierszy):                                                   # wiersz: godzina, nazwa, tor
        z = z1 - H * (i + .82) / (wierszy + .64); t = H / wierszy * .16
        for u0, u1, m in ((0, .13, LITERY), (.18, .62 - .09 * (i % 3), EKRAN_L), (.88, 1, EKRAN_L)):
            p, q = (a0 + L_ * u0, a0 + L_ * u1) if znak > 0 else (a1 - L_ * u1, a1 - L_ * u0); F = [(e, p, z - t), (e, q, z - t), (e, q, z + t), (e, p, z + t)]; b.kw([F if znak > 0 else F[::-1]], m)


# ── Litery znaku (bryły proste, grubość kreski ok. 1/5 wysokości) ──
def _luk(cx, cz, rx, rz, gr, a0, a1, n):
    t = np.linspace(a0, a1, n + 1); return np.stack([np.column_stack([cx + rx * np.cos(t), cz + rz * np.sin(t)]), np.column_stack([cx + (rx - gr) * np.cos(t), cz + (rz - gr) * np.sin(t)])], 1)


def litera(znak, h=1.0, n=10):
    """→ (szerokość, [pasy (k, 2, 2): brzeg zewnętrzny i wewnętrzny w płaszczyźnie (u, z)])."""
    g, S = .205 * h, []; w = .70 * h
    pr = lambda u0, u1, z0, z1: S.append(np.array([[(u0, z0), (u0, z1)], [(u1, z0), (u1, z1)]], float))
    if znak in 'PR':
        w = .66 * h; r = .30 * h; pr(0, g, 0, h); zs = h - r; pr(g, w - r, h - g, h); pr(g, w - r, h - 2 * r, h - 2 * r + g); S.append(_luk(w - r, zs, r, r, g, -PI / 2, PI / 2, n))
        if znak == 'R': S.append(np.array([[(w - r - .13 * h, h - 2 * r), (w - r + .13 * h, h - 2 * r)], [(w - .24 * h, 0), (w + .03 * h, 0)]], float))
    elif znak == 'O': w = .78 * h; r = w / 2; k = h - 2 * r; S += [_luk(r, r + k, r, r, g, 0, PI, n), _luk(r, r, r, r, g, PI, 2 * PI, n)]; pr(0, g, r, r + k); pr(w - g, w, r, r + k)
    elif znak == 'T': w = .66 * h; pr(0, w, h - g, h); pr(w / 2 - g / 2, w / 2 + g / 2, 0, h - g)
    return w, S


def napis(b, tekst, x, g, z, h, znak, gr, m, m_bok, odstep=.17, n=10, lico=False):
    """Napis z brył licem ku `znak`·x: środek (g, z = dół liter), czytany przez patrzącego na lico. gr — wysunięcie z płaszczyzny x; `lico` — bez boków."""
    L_ = [litera(c, h, n) for c in tekst]; szer = sum(w for w, _ in L_) + odstep * h * (len(L_) - 1); u = -szer / 2; s = znak                # patrzący na lico +x ma +g po prawej, na lico −x po lewej
    for w, pasy in L_:
        for P in pasy:
            Q = lambda x_: np.stack([np.stack([np.full(len(P), x_), g + s * (u + P[:, j, 0]), z + P[:, j, 1]], -1) for j in (0, 1)], 1)
            F, T = Q(x + s * gr), Q(x); n_ = np.cross(F[1, 0] - F[0, 0], F[0, 1] - F[0, 0]); b.siec(F if n_[0] * s > 0 else F[::-1], m)
            if lico: continue
            for j in (0, 1):
                W = np.stack([F[:, j], T[:, j]], 1); nn = np.cross(W[1:, 0] - W[:-1, 1], W[1:, 1] - W[:-1, 0]); c = (W[:-1, 0] + W[1:, 1]) / 2
                ku = c - (F[:-1, 1 - j] + F[1:, 1 - j]) / 2; b.siec(W if np.sum(nn * ku) > 0 else W[::-1], m_bok)
            for i, sas in ((0, 1), (-1, -2)): e = np.stack([F[i], T[i]], 0); nn = np.cross(e[1, 0] - e[0, 0], e[0, 1] - e[0, 0]); b.kw([[e[0, 0], e[1, 0], e[1, 1], e[0, 1]] if np.dot(nn, F[i].mean(0) - F[sas].mean(0)) > 0 else [e[0, 1], e[1, 1], e[1, 0], e[0, 0]]], m_bok)
        u += w + odstep * h
    return szer


def ekran(b, x, g0, g1, z0, z1, znak, m=TABLICA):
    """Prostokąt ekranu licem ku `znak`·x (treść daje gra)."""
    F = [(x, g0, z0), (x, g1, z0), (x, g1, z1), (x, g0, z1)]; b.kw([F if znak > 0 else F[::-1]], m)
