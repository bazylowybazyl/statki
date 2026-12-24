# WSPÓLNE DLA HOTELI I WILLI: oszczędna warstwa (okap o zmiennym wysięgu, posadzka w profilu), ścianki tarasów po 4 trójkąty,
# życie tarasu. Moduł pomocniczy: nie jest budynkiem (bez OPIS / zbuduj).
import math
import numpy as np
import elementy as E
from elementy import N, R, K

pi = math.pi


def warstwa(P, z0, h=E.WARSTWA, wysun=5.0, cof=0.0, szklo=.56, zamk=True, swiatlo=E.CICHA, m=E.BIEL, parapet=1.2, posadzka=E.POSADZKA, lekka=False, okna=E.SZKLO):
    """Warstwa z okapem jak `E.warstwa`, ale: `wysun` może być tablicą na punkt planu (falujący strop), posadzka tarasu jest
    częścią profilu i sięga `cof` metrów za lico szkła (pod cofniętą warstwę wyżej), `lekka` — okap o prostym czole.
    → (plan krawędzi okapu, wysokość tarasu)."""
    P = np.asarray(P, float); w = np.broadcast_to(np.asarray(wysun, float), (len(P),)).astype(float); c = np.broadcast_to(np.asarray(cof, float), (len(P),)); zs, z1 = z0 + h * szklo, z0 + h; f = z1 - zs
    L = [(0, z0, okna), (0, zs, E.SPOD), (w * .58, zs, swiatlo)]
    L += [(w - np.minimum(1.6, w * .3), zs, m), (w, z1 + parapet, m), (w - 1.1, z1, posadzka)] if lekka else [(w * .84, zs, m), (w, zs + f * .32, m), (w, zs + f * .78, m), (w - .4, z1 + parapet, m), (w - 1.0, z1 + parapet, m), (w - 1.0, z1, posadzka)]
    E.profil(P, L + [(-c - .4, z1, None)], zamk); return E.odsun(P, w, zamk), z1


def scianki(P, z, h, gl, krok=9.0, zamk=False, m=E.BIEL, co=None):
    """Ścianki między tarasami pokojów: dwa lica, 4 trójkąty na sztukę. `gl` — głębokość (liczba albo funkcja x, y → m)."""
    W = N._wzdluz(np.asarray(P, float), krok, zamk)
    if co is not None: W = W[[i for i in range(len(W)) if co(i)]]
    Q, ku = [], []
    for x, y, ux, uy in W:
        g = gl(x, y) if callable(gl) else gl
        if g < 1.2: continue
        for zn in (1, -1):                                                       # dwa lica 8 cm od siebie: nie leżą w jednej płaszczyźnie
            a, b = (x + zn * ux * .04, y + zn * uy * .04), (x + uy * g + zn * ux * .04, y - ux * g + zn * uy * .04); Q.append([(*a, z), (*b, z), (*b, z + h), (*a, z + h)]); ku.append((zn * ux, zn * uy, 0))
    if Q: E.czworokaty(Q, m, np.array(ku))


def luk(P, n):
    """Łamana P przepróbkowana na n + 1 punktów równo wzdłuż długości."""
    P = np.asarray(P, float); d = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(P, axis=0).T))]); s = np.linspace(0, d[-1], n + 1); return np.stack([np.interp(s, d, P[:, 0]), np.interp(s, d, P[:, 1])], 1)


def pas(A, B):
    """Wielokąt między dwiema łamanymi biegnącymi w tę samą stronę."""
    return np.concatenate([np.asarray(A, float), np.asarray(B, float)[::-1]])


def zycie(plan, z, ile=12, ziarno=1, zapas=1.5):
    """Ludzie rozrzuceni po wielokącie."""
    q = E.punkty_w(plan, ile, ziarno, zapas)
    if len(q): E.ludzie(np.column_stack([q, np.full(len(q), z)]), ziarno)


def wanna(x, y, z, r=2.4, n=8):
    """Jacuzzi: krążek wody z białym brzegiem (3 n trójkątów)."""
    N.obrotowa(x, y, [(z, r + .5, E.BIEL), (z + .5, r + .5, E.BIEL), (z + .5, r, E.BASEN), (z + .42, 0.0, None)], n)


def zamknij(wyn, nazwa):
    """Zamyka część tylko wtedy, gdy budynek buduje się sam (w zestawie wszystko idzie do jednej części)."""
    if wyn is not None: wyn.append(E.czesc(nazwa))


# ── Woda spadająca, światło kształtu ──
PIANA = E._k('piana', (.80, .86, .86))                                   # biała, bez własnego światła: nocą oświetlają ją baseny obok
STRUGA = E._k('struga wodospadu', (.34, .56, .60), .61)
STRZECHA = E._k('strzecha', (.27, .165, .075))
STRZECHA_J = E._k('strzecha jasna', (.40, .26, .12))
TON = E._k('toń nocna', (.030, .40, .46), .61)                           # poświata w lagunie pod domkiem


def kurtyna(x0, x1, y, zg, zd, g, komorka=7.0, udzial=.78, wyrzut=3.2, piana=True):
    """Wodospad z osobnych strug zamiast jednej płyty: struga wygina się na zewnątrz (+Y), u dołu bieleje, między strugami widać mokry
    kamień. Pod każdą język piany na lustrze niższego basenu. 6 trójkątów na strugę."""
    m = max(1, int(round((x1 - x0) / komorka))); xs = np.linspace(x0, x1, m + 1); Qs, Qp, Qf = [], [], []
    for a, b in zip(xs[:-1], xs[1:]):
        if g.random() > udzial: continue
        s = (b - a) * g.uniform(.0, .2); a, b = a + s, b - s * g.uniform(0, 1); zm = zd + (zg - zd) * g.uniform(.34, .58); ym, yd = y + wyrzut * .3, y + wyrzut
        (Qp if g.random() < .35 else Qs).append([(a, y, zg), (b, y, zg), (b, ym, zm), (a, ym, zm)]); Qp.append([(a, ym, zm), (b, ym, zm), (b + .9, yd, zd), (a - .9, yd, zd)])
        if piana: d = g.uniform(3, 8); Qf.append([(a - 1.6, y + .3, zd + .25), (b + 1.6, y + .3, zd + .25), (b + 2.6, yd + d, zd + .25), (a - 2.6, yd + d, zd + .25)])
    if Qs: E.czworokaty(Qs, STRUGA, (0, 1, .3))
    if Qp: E.czworokaty(Qp, PIANA, (0, 1, .3))
    if Qf: E.czworokaty(Qf, PIANA, (0, 0, 1))


SKALA = E._k('skała progów', (.155, .140, .118))                          # mokry, ciemny kamień: na nim widać białą wodę
SKALA_J = E._k('skała progów jasna', (.27, .245, .20))


def kurtyna_luk(P, zg, zd, g, krok=3.0, wyrzut=3.0, moc=1.0, piana=True):
    """Wodospad przez wygiętą krawędź P (x, y; zewnętrzna strona po prawej stronie biegu): jedna zasłona, która odrywa się od skały, z barwą
    zapisaną w punktach. Smugi różnej jasności biegną z góry na dół, ku dołowi woda bieleje; miejscami zasłona jest krótsza albo cieńsza
    i widać skałę. U dołu postrzępiony wał piany. 8 trójkątów na `krok`, w grze płynie (kod 0,88)."""
    d = float(np.hypot(*np.diff(np.asarray(P, float), axis=0).T).sum()); m = max(4, int(round(d / krok))); Q = luk(P, m); H = zg - zd; n = m + 1; s = np.arange(n)
    sm = .5 + .5 * np.sin(s * 1.9 + g.uniform(0, 6)) * np.sin(s * .73 + g.uniform(0, 6)); sm = np.clip(sm * .55 + g.uniform(.1, .75, n), .12, 1.1); cz = g.uniform(.35, 1, n); V = [(-.5, 0), (.75, .07), (1.4, .40), (1.0, 1.0)]; W, C = [], []
    for w, t in V:
        o = (w if t < .3 else (.55 + .45 * t) * wyrzut) + (t > .3) * (cz - .6) * 1.4; W.append(np.column_stack([E.odsun(Q, o, False), np.full(n, zg + .12 - H * t)])); j = sm * (1 - .25 * t) + .34 * t; C.append(np.column_stack([np.outer(j, (.40, .60, .64)) * (1 - t) + np.outer(j, (.74, .80, .80)) * t, np.full(n, .88)]) * (moc, moc, moc, 1))
    E.plat_barw(np.stack(W, 1), np.clip(np.stack(C, 1), 0, .95), tuple(np.append((E.odsun(Q, 1.0, False) - Q).mean(0), .4)))
    if piana:
        a, b, c = (np.column_stack([E.odsun(Q, o, False), np.full(n, zd + h)]) for o, h in ((wyrzut * .55, .5), (wyrzut + 1.2, .9), (wyrzut + g.uniform(3.0, 6.5, n), .12))); k = lambda q: np.column_stack([np.outer(.75 + .3 * sm, q), np.zeros(n)]); E.plat_barw(np.stack([a, b, c], 1), np.clip(np.stack([k((.80, .86, .86)), k((.70, .80, .80)), k((.10, .42, .48))], 1), 0, .95), (0, 0, 1))


def daszek(rogi, z, m=None, ugiecie=.08, n=3, r=.16, maszt=None):
    """Płachta na masztach stojących na wysokości z (`E.markiza` stawia maszty zawsze od poziomu zero, więc na dachu przebiłyby dom)."""
    E.markiza(rogi, m, ugiecie, n, False)
    for q in rogi: R.rura([(q[0], q[1], z), (q[0], q[1], q[2] + .6)], r, maszt or E.BIEL, 4, (False, False))


def dwustronny(Q, m, ku):
    """Czworokąt widoczny z obu stron: dwa lica 10 cm od siebie."""
    Q = np.asarray(Q, float); k = np.asarray(ku, float); k = k / np.linalg.norm(k) * .05; E.czworokaty([Q + k], m, tuple(k)); E.czworokaty([Q - k], m, tuple(-k))


def pas_na_platku(S, n, u, od_v, do_v, pol, m, nad=.9, rama=None):
    """Pas wzdłuż v na zewnętrznej stronie płatka S (normalne n) w miejscu u (0…nu−1): atrium, szczelina światła. `pol` — pół szerokości
    u nasady [m], zwęża się z płatkiem. `rama` — barwa listew po bokach."""
    nu, nv = S.shape[:2]; pr = lambda A: A[int(u)] * (1 - (u - int(u))) + A[min(int(u) + 1, nu - 1)] * (u - int(u)); vs = np.arange(int(od_v * (nv - 1)), int(math.ceil(do_v * (nv - 1))) + 1)
    szer = np.linalg.norm(np.diff(S, axis=0), axis=2).sum(0); sk = np.clip(szer / szer.max(), .18, 1)[vs][:, None]; c, k = pr(S)[vs], pr(n)[vs]; t = np.gradient(c, axis=0); b = np.cross(t, k); b /= np.maximum(np.linalg.norm(b, axis=1, keepdims=True), 1e-9); a = pol * sk
    E.plat(np.stack([c - b * a + k * nad, c + b * a + k * nad], 1), m, tuple(k.mean(0)), 20)
    if rama is not None:
        for zn in (1, -1): q = c + zn * b * a; E.plat(np.stack([q - zn * b * .2 - k, q + k * (nad + 2.2), q + zn * b * 1.6 + k * (nad + 2.2), q + zn * b * 1.8 - k], 1), rama, tuple(k.mean(0)), 20)
