# ZEJŚCIE Z MIASTA A — konstrukcja, która niesie opadającą klingę główną: co 946 m jedna wygięta belka.
#   sierp     od miasta do ok. 34. kilometra: wyrasta z kręgosłupa Grzbietu przed frontem miasta, idzie pionowo w górę, wygina się nad pasem
#             zewnętrznym i podkłada dłoń pod klingę. Cała masa stoi od kosmosu, bo tam pcha 15 g; od planety nie ma nic.
#   widełki   niżej łuk nie mieści się już nad pasem zewnętrznym, więc klinga stoi na wręgach, tych samych co na płaskim torze.
#   ściąg     galeria wzdłuż sierpów na wysokości barku: usztywnia je i rysuje obok klingi drugą długą linię.
# Układ: X przęsła, Y od planety, Z od osi pasów bocznych (−3600). Dłoń wchodzi w klingę 8–12 m.
import szyny
from o_grzbiet_narz import *
import zejscie_plan as Z                             # po gwieździe: narzędzia Grzbietu mają pod `Z` moduł zieleni
from o_grzbiet_podstawa import POKLAD, OS_WREGI, _kosc, slup, BOK, OKNA_BOKU, WIERZCH
from zejscie_plan import ZEBRA, BRZUCH

kosc_z = w.nowy_kolor('Zejście • kość', (.50, .485, .435))               # sierpy: jaśniejsze od wręg, ciemniejsze od kling
kosc_c = w.nowy_kolor('Zejście • kość w cieniu', (.33, .325, .30))
Y_STOPY = 2085.0


def _belly(y): return szyny.brzeg('glowna', y)[0]                         # spód klingi względem osi lotu


# ── Sierp ──
def os_sierpu(x, n=34):
    """Oś belki (y, z) od stopy na kręgosłupie do czubka pod klingą i jej udział wzdłuż: 0 stopa … 1 bark przy klindze … 1,2 czubek."""
    H, p = (float(q) for q in Z.h(x)); c = math.cos(p); z1 = H + _belly(330) / c - 42; z0 = max(200.0, z1 - 2350.0); e = 2 / (2.05 + .9 * np.clip((2300 - H) / 900, 0, 1)); t = np.linspace(0, pi / 2, n)
    luk = np.stack([400 + (Y_STOPY - 400) * np.cos(t) ** e, z0 + (z1 - z0) * np.sin(t) ** e], 1); pion = np.array([(Y_STOPY, 150.0), (Y_STOPY, (150 + z0) / 2)]) if z0 > 260 else np.array([(Y_STOPY, 150.0)])
    dlon = np.array([(y, H + _belly(y) / c - g) for y, g in ((250, 39), (120, 33), (0, 26), (-90, 18), (-150, 11))]); P = np.concatenate([pion, luk, dlon]); d = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]); k = len(pion) + len(luk) - 1
    return P, np.where(np.arange(len(P)) <= k, d / d[k], 1 + .2 * (d - d[k]) / (d[-1] - d[k]))


def z_na_sierpie(x, y):
    """Wysokość osi sierpa w odległości y od osi toru."""
    P, u = os_sierpu(x, 60); m = u <= 1; return float(np.interp(-y, -P[m][::-1, 0][::-1], P[m][:, 1]))


def sierp(x0, x):
    """Jeden sierp w płaszczyźnie x (układ przęsła), `x0` — środek przęsła w miejscu."""
    P, u = os_sierpu(x0 + x); gr = R.wart((0, .10, .35, .62, .86, 1.0, 1.08, 1.2), (188, 158, 132, 140, 128, 104, 74, 16), u); sz = R.wart((0, .10, .4, .8, 1.0, 1.2), (92, 74, 60, 54, 50, 26), u)
    ton = 1 + .06 * (np.random.default_rng(int(abs(x0 + x)) % 9973).random(len(P)) - .5)      # arkusze poszycia: każdy człon odrobinę inny
    def barwa(i, j):
        if j == 3: return K(kosc_z, 1.10 * ton[i])
        if j in WIERZCH: return K(kosc_z, ton[i])
        if j in BOK: return K(kosc_c, 1.12 * ton[i])
        return K(kosc_c, .95 * ton[i]) if j in OKNA_BOKU else K(mosiadz, .8) if j == 8 else K(tytan)
    _kosc(x, P, gr, sz, barwa, 20)
    T = np.gradient(P, axis=0); T /= np.linalg.norm(T, axis=1, keepdims=True); N = np.stack([T[:, 1], -T[:, 0]], 1); N *= np.where(N[:, :1] * 1 + N[:, 1:] > 0, 1, -1)      # normalna ku kosmosowi i w górę
    # grzbiet: dwie mosiężne szyny wózka obsługi i między nimi linia światła, widać ją z góry na całej długości
    m = (u > .045) & (u < 1.06); Q = P[m] + N[m] * (gr[m] * .5)[:, None]; n = len(Q); X = lambda dx, o: np.column_stack([np.full(n, x + dx), Q + N[m] * o])
    for a, b, o, q in ((-13, -10, 2.2, mosiadz), (10, 13, 2.2, mosiadz), (-1.6, 1.6, 1.2, polmrok)): R.siec(np.stack([X(a, -.5), X(a, o), X(b, o), X(b, -.5)]), K(q), kat=20, odwroc=True)
    for s in (-1, 1):                                                        # ciepła krawędź po wewnętrznej stronie łuku: z niej czyta się cały sierp, gdy słońce jest z tyłu
        a = P[m] - N[m] * (gr[m] * .335)[:, None]; b = P[m] - N[m] * (gr[m] * .335 - 3.4)[:, None]; f = x + s * (sz[m] * .5 + .5); q = np.stack([np.column_stack([f, a]), np.column_stack([f, b])], 1); R.siec(q, K(polmrok), odwroc=s > 0)
    d = int(m.sum() * (.52 + .3 * ((x0 + x) / 700 % 1))); c_ = Q[d]; t_ = T[m][d]; e_ = N[m][d]; v = [V3(x + a, *(c_ + t_ * b + e_ * h)) for h in (2.4, 13) for a, b in ((-11, -17), (11, -17), (11, 17), (-11, 17))]; dodaj(v, [(0, 1, 2, 3), (7, 6, 5, 4), (4, 5, 1, 0), (5, 6, 2, 1), (6, 7, 3, 2), (7, 4, 0, 3)], porcelana); v = [V3(x + a, *(c_ + t_ * b + e_ * h)) for h in (7, 10.6) for a, b in ((-11.6, -17.6), (11.6, -17.6), (11.6, 17.6), (-11.6, 17.6))]; dodaj(v, [(4, 5, 1, 0), (5, 6, 2, 1), (6, 7, 3, 2), (7, 4, 0, 3)], cieple)      # wózek windy na grzbiecie
    # galeria załogi: przeszklona wstęga biegnie bokiem wzdłuż całego łuku, w porcelanowych szynach, przerwana co kilka członów
    s_ = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]); dl = float(np.interp(.95, u, s_)); d = np.arange(300.0, dl, 47.0); w_d = lambda q: np.stack([np.interp(q, s_, P[:, 0]), np.interp(q, s_, P[:, 1])], 1); n_d = lambda q: np.stack([np.interp(q, s_, N[:, 0]), np.interp(q, s_, N[:, 1])], 1)
    a = np.array([q for i, q in enumerate(d) if i % 5 != 4]); b = a + 47.0; k = np.array([i % 5 != 3 for i, q in enumerate(d) if i % 5 != 4]); b = np.where(k, b, b - 6)
    for s in (-1, 1):
        for v0, v1, o, m_ in ((-15.0, 10.0, .9, szyby), (-17.6, -15.0, 2.4, porcelana), (10.0, 13.0, 2.4, porcelana)):
            Q = np.stack([np.column_stack([np.full(len(q), x + s * (np.interp(q, s_, sz) / 2 + o)), w_d(q) + n_d(q) * v]) for q, v in ((a, v0), (b, v0), (b, v1), (a, v1))], 1); czw(Q[:, ::-1] if s > 0 else Q, m_)
    for uu in (.30, .55, .78):                                               # obejmy z mosiądzu: podział długiej belki na człony
        i = int(np.searchsorted(u, uu)); C = P[i - 1:i + 1]; C = np.array([C.mean(0) - (C[1] - C[0]) / np.linalg.norm(C[1] - C[0]) * 9, C.mean(0) + (C[1] - C[0]) / np.linalg.norm(C[1] - C[0]) * 9]); _kosc(x, C, np.full(2, np.interp(uu, u, gr) + 9), np.full(2, np.interp(uu, u, sz) + 8), lambda i, j: K(mosiadz), 20)
    dlon(x0, x); stopa(x)


def dlon(x0, x):
    """Widełki pod klingą. Ząb od kosmosu odrywa się od grzbietu sierpa i podpiera obuch, zostawiając prześwit; drugi siedzi pod środkiem brzucha."""
    H, p = (float(q) for q in Z.h(x0 + x)); c = math.cos(p); P, u = os_sierpu(x0 + x); m = u > .3; wg = lambda y: float(np.interp(-y, -P[m][:, 0], P[m][:, 1])); zt = H + _belly(478) / c
    C = R.krzywa([(1190, wg(1190) + 6), (1020, wg(1020) + 46), (840, min(wg(840) + 88, zt - 62)), (670, zt - 27), (560, zt - 9), (470, zt + 9)], 14); t = np.linspace(0, 1, 15)
    _kosc(x, C, R.wart((0, .15, .5, .85, 1), (14, 40, 48, 58, 104), t), R.wart((0, .15, .5, 1), (30, 40, 38, 60), t), lambda i, j: K(kosc_z, 1.06) if j in WIERZCH else K(mosiadz, .8) if j == 8 else K(kosc_c, 1.1), 20)
    slup(x, (300, wg(300) + 20), (300, H + _belly(300) / c + 11), 90, 170, 40, 66, kosc_z); slup(x, (120, wg(120) + 6), (120, H + _belly(120) / c + 11), 56, 110, 34, 56, kosc_z)


def stopa(x):
    """Stopa sierpa na kręgosłupie: blok z bramą, przez którą przechodzi aleja pod szkłem."""
    obr = [(1986, POKLAD), (1986, 176), (1996, 226), (2010, 262), (2172, 262), (2180, 226), (2180, POKLAD)]
    tarcza(obr, [ostroluk(2080, 82, 60, 78, 10)], x - 47, x + 47, kosc_z, porcelana)
    for s in (-1, 1): wstega(ostroluk(2080, 82, 60, 78, 10), x + s * 47.6 - 1, x + s * 47.6 + 1, 5, mosiadz)
    pudla([(x - 52, x + 52, 1982, 2183, 226, 234)], mosiadz)


OS_DOLNA = R.krzywa([(2150, -740), (1920, -672), (1660, -634), (1400, -650), (1120, -694), (820, -742), (540, -768), (300, -770), (90, -752), (-120, -718), (-330, -680), (-620, -632), (-960, -590), (-1240, -506), (-1420, -420), (-1568, -346)], 26)
def z_dolnej(y): return float(np.interp(-y, -OS_DOLNA[:, 0], OS_DOLNA[:, 1]))


def wregi_dolne():
    """Wręga płaskiego toru bez kołyski: pod uniesioną klingą główną niesie tylko pas zewnętrzny, wewnętrzny i zieloną aleję."""
    C = OS_DOLNA; q = -C[:, 0]
    gr = R.wart((-2150, -1900, -1640, -1400, -1100, -540, 0, 460, 760, 1000, 1240, 1440, 1564), (190, 124, 88, 72, 64, 58, 50, 40, 32, 24, 14, 9, 10), q); sz = R.wart((-2150, -1640, -800, 220, 620, 1000, 1240, 1480, 1564), (74, 52, 40, 30, 24, 17, 13, 13, 34), q); luk = lambda y: float(np.interp(-y, q, C[:, 1]))
    def barwa(i, j):
        y = C[i][0]
        if j in WIERZCH: return K(popiel, 1.3 if y > -500 else 1.0 if y > -1000 else .6)
        return K(tytan, 1.3) if j in BOK + OKNA_BOKU else K(satyna, .55) if j == 8 else K(grafit)
    for x in ZEBRA:
        _kosc(x, C, gr, sz, barwa)
        slup(x, (1500, luk(1500) + 14), (1604, szyny.brzeg('zewnetrzna', 1604)[0] + 9), 62, 128, 40, 84, tytan); slup(x, (1790, luk(1790) + 30), (1884, szyny.brzeg('zewnetrzna', 1884)[0] + 9), 84, 120, 48, 92, tytan)
        for y0, y1 in ((902, 944), (1038, 996)): slup(x, (y0, luk(y0) + 18), (y1, -586), 20, 26, 26, 40, perla)


# ── Widełki na wrędze ──
def widelki(x0, x):
    """Słup, który wyrasta z wręgi i rozchodzi się w dwa zęby pod klingą. Im niżej klinga, tym krótszy; przy przęśle 192 zostaje sama kołyska."""
    H, p = (float(q) for q in Z.h(x0 + x)); c = math.cos(p); C = OS_WREGI; q = -C[:, 0]; luk = lambda y: float(np.interp(-y, q, C[:, 1]))
    if H < 320:                                                              # kołyska jak w `wregi`, wydłużona o wysokość klingi
        yk = 506.0 if H < 30 else 455.0; gora = [(y, H + _belly(y) / c + 10) for y in np.linspace(-96, yk, 17)]; dol = [(y, luk(y)) for y in np.linspace(520, -110, 12)]; w0 = min(150.0, H * .7); k_ = np.array((.2, .4, .6, .8))      # wyżej pas w talii zwęża się jak w słupach z zębami
        prawo = [(yk + (520 - yk) * k - w0 * sin(pi * k), gora[-1][1] + (luk(520) - gora[-1][1]) * k) for k in k_]; lewo = [(-110 + 14 * k + w0 * .8 * sin(pi * k), luk(-110) + (gora[0][1] - luk(-110)) * k) for k in k_]
        tarcza(gora + (prawo if H > 30 else []) + dol + (lewo if H > 30 else []), [], x - 15, x + 15, tytan, perla); return
    z0, z1 = luk(330) + 10, H; a = z0 + (z1 + BRZUCH - z0) * .56; S = R.krzywa([(330, z0 - 30), (322, z0 + (a - z0) * .3), (286, z0 + (a - z0) * .7), (250, a + 24)], 8); k = np.linspace(0, 1, 9)
    kol = lambda i, j: K(kosc_z, .9) if j in WIERZCH else K(mosiadz, .8) if j == 8 else K(kosc_c, 1.1)
    _kosc(x, S, R.wart((0, .4, 1), (190, 112, 128), k), R.wart((0, .4, 1), (66, 46, 52), k), kol)
    for y1, wy in ((452, 60), (52, -46)):                                    # dwa zęby: jeden pod obuch, drugi pod brzuch od planety
        zt = H + _belly(y1) / c; Q = R.krzywa([(252, a - 34), (250 + (y1 - 250) * .30 + wy * .5, a + (zt - a) * .30), (250 + (y1 - 250) * .78 + wy * .5, a + (zt - a) * .72), (y1, zt + 10)], 10); t = np.linspace(0, 1, 11); _kosc(x, Q, R.wart((0, .5, 1), (96, 62, 150), t), R.wart((0, .5, 1), (48, 38, 60), t), kol)
    tarcza([(y, H + _belly(y) / c + 9) for y in np.linspace(-90, 500, 13)] + [(500, H + _belly(500) / c - 34), (330, H + _belly(330) / c - 24), (120, H + _belly(120) / c - 28), (-90, H + _belly(-90) / c - 6)], [], x - 17, x + 17, kosc_z, porcelana)      # siodło łączy zęby pod klingą


# ── Ściąg ──
Y_SC = 1948.0
def z_sciagu(x): return z_na_sierpie(x, Y_SC)


def sciag(x0, od=-946.0, do=946.0):
    """Galeria usztywniająca wzdłuż sierpów: porcelanowe koryto ze szkłem i rurami zasilania, opada równolegle do klingi."""
    xs = np.linspace(od, do, 9); zz = np.array([z_sciagu(x0 + x) for x in xs]); P = np.array([(-26, -30), (-34, -18), (-34, 2), (-30, 4), (-30, 21), (-34, 23), (-30, 34), (22, 34), (30, 22), (30, -20), (18, -30)], float); kol = [porcelana, porcelana, mosiadz, szyby, porcelana, porcelana, perla, porcelana, porcelana, tytan, tytan]
    W = np.array([[(x, Y_SC + a, z + b) for a, b in P] for x, z in zip(xs, zz)]); R.siec(W, lambda i, j: K(kol[j]), zv=True, kat=25)
    if do < 946: R.zaslepka(W[-1], porcelana, True)
    for a, b, r, m in ((-12, -40, 7, mosiadz), (8, -40, 7, miedz)): R.rura(np.stack([xs, np.full(9, Y_SC + a), zz + b], 1), r, m, 6, (False, do < 946))
    czw([[(xs[i], Y_SC - 34.6, zz[i] - 9), (xs[i + 1], Y_SC - 34.6, zz[i + 1] - 9), (xs[i + 1], Y_SC - 34.6, zz[i + 1] - 6), (xs[i], Y_SC - 34.6, zz[i] - 6)] for i in range(8)], polmrok)


# ── Most z tarasu miasta na sierp ──
def most(x0, x, zt):
    """Oszklony pomost z krawędzi tarasu (y 2182, wysokość ulicy zt) na grzbiet sierpa."""
    P, u = os_sierpu(x0 + x, 60); i = int(np.argmax(P[:, 1] > zt - 24)); yr = float(np.interp(zt - 24, P[max(0, i - 1):i + 1, 1], P[max(0, i - 1):i + 1, 0])) if 0 < i < len(P) else 0
    ya, yb = yr + 20, 2184.0
    if yb - ya < 120: return
    t = np.linspace(0, 1, 9); luk = 26 * 4 * t * (1 - t); y = ya + (yb - ya) * t; spod = np.interp(t, (0, .5, 1), (-34, -20, -44)); B = np.array([[(x + dx, a, zt + dz + (l if gora else 0) + (0 if gora else s_)) for dx, dz, gora in ((-14, 0, 1), (-17, 2, 1), (-17, -6, 1), (-9, 0, 0), (9, 0, 0), (17, -6, 1), (17, 2, 1), (14, 0, 1))] for a, l, s_ in zip(y, luk, spod)])
    kol = [porcelana, porcelana, kosc_z, tytan, kosc_z, porcelana, porcelana, bruk]; R.siec(B, lambda i, j: K(kol[j]), zv=True, kat=25, odwroc=False)
    a = np.linspace(0, pi, 6); S = np.array([[(x + 14 * cos(q), b, zt + l + 1 + 15 * sin(q)) for q in a] for b, l in zip(y, luk)]); Q = [(S[i, j], S[i, j + 1], S[i + 1, j + 1], S[i + 1, j]) for i in range(8) for j in range(5)]; Q = [q if np.cross(q[1] - q[0], q[3] - q[0]) @ (q[0] + q[2] - 2 * V3(x, (q[0][1] + q[2][1]) / 2, zt)) > 0 else q[::-1] for q in Q]; czw(Q, w.szyba)
    for i in range(9): R.rura(S[i], 1.6 if i % 4 else 3.4, mosiadz if i % 4 else porcelana, 4, (False, False))
    R.rura(np.stack([np.full(9, x), y, zt + luk + 14.6], 1), .9, listwa, 4)


def estakada(n):
    """Konstrukcja jednego przęsła: część z żebrami (wewnątrz przęsła) i — gdzie stoją sierpy — część ze ściągiem na całą długość."""
    x0 = Z.srodek(n); luki = Z.sierp(x0); wyn = []
    for x in ZEBRA:
        if luki: sierp(x0, x)
        else: widelki(x0, x)
    if luki and Z.kondygnacje(n) >= 4: most(x0, ZEBRA[0], POKLAD + Z.taras(n))
    wyn.append(R.czesc(f'Zejście · {"sierpy" if luki else "widełki"} {n}', 'wyroznione', otoczenie='zejście, żebra'))
    if luki:
        dalej = Z.sierp(Z.srodek(n + 1)); sciag(x0, do=946.0 if dalej else ZEBRA[1] + 58); o = R.czesc(f'Zejście · ściąg {n}', 'wyroznione', otoczenie='zejście, ściąg'); o['graniczna'] = True; wyn.append(o)
    return wyn
