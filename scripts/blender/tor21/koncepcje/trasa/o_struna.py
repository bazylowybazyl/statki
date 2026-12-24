# OTOCZENIE „STRUNA” (pustka, gdzie miasta nie ma): co przęsło płetwa jak maszt od kosmosu, z niej harfa naciągów do szyny
# oporowej, po czubkach ciągła cięciwa, która niesie prąd i naciąg całego toru, od planety smukły widelec pasa wewnętrznego.
# Co piąte przęsło „ucho igły”: płetwa rozdwojona wokół stacji zasilania. Forma wprost z koncepcji „Struna”, bez szyn.
# Jest też wzorem modułu otoczenia (umowa: CZYTAJ.md). Z jego cięciwy korzysta kotwice.py: `CIECIWA`, `cieciwa(…)`.
import math
import numpy as np
import warsztat as w
import siatki as R
import szyny
from siatki import K, V3
from barwy import *

L, Y_ZEWN, Y_WEWN = szyny.L, szyny.Y_ZEWN, szyny.Y_WEWN
CO_ILE = 5
Y_KOTWI, Z_KOTWI = szyny.KOTWY['oporowa_gora']['y'], szyny.KOTWY['oporowa_gora']['z']      # mosiężny grzbiet szyny oporowej


def odmiana(n): return 'ucho' if n % CO_ILE == 2 else 'przeslo'


# ── Płetwa, naciągi, cięciwa ──
PL_YZ = ((250, -770), (560, -796), (980, -762), (1380, -640), (1760, -512), (2070, -340), (2330, -70), (2540, 290), (2690, 690), (2790, 1090))
PL_X = (-190, -185, -160, -110, -40, 40, 130, 236, 350, 470)
PL_CI = (1020, 620, 440, 390, 400, 400, 356, 276, 166, 26)
PL_GR = (110, 92, 78, 74, 92, 98, 84, 60, 34, 6)


def pletwa_geom(n, wys=1.0, dx=0.0):
    C = np.stack([np.array(PL_X, float) + dx, *np.array(PL_YZ, float).T], 1)
    if wys != 1.0: C[5:, 2] = -340 + (C[5:, 2] + 340) * wys
    t = np.linspace(0, 1, n + 1); C = R.krzywa(C, n); s = np.linspace(0, 1, len(PL_CI))
    return C, R.wart(s, PL_CI, t), R.wart(s, PL_GR, t)


# Przekrój ostrza: płaski grzbiet, fazy do ostrych krawędzi, w grzbiecie rowek z nitką światła.
OSTRZE_U = np.array((-.50, -.485, -.30, -.175, -.165, -.145, -.135, .30, .485, .50, .27, .05, -.02, -.28))
OSTRZE_V = np.array((.00, .06, .46, .50, .42, .42, .50, .46, .06, .00, -.50, -.50, -.50, -.50))
GRZBIET = (2, 6)                                     # 1 — natarcie, 7 — spływ, 0 i 8 — mosiężna krawędź, 3–5 rowek, 9–13 spód


def ostrze(C, ci, gr, swiatlo, okna, spod=GLEBIA, odbij=1, kat=16, wierzch=PORC, mos_od=0.0):
    """Ostrze wzdłuż krzywej: grzbiet do toru. `swiatlo`, `okna` — zakresy (od, do) wzdłuż krzywej 0…1; `mos_od` — odkąd
    krawędzie są mosiężne (nasada wchodzi w brzuch klingi i złote kliny wystawałyby z poszycia)."""
    n = len(C) - 1; T, U, N = R.osie(C)
    if N[n // 2] @ V3(0, -1, 1) < 0: N = -N
    rnd = np.random.default_rng(5); ton = 1 + .035 * (rnd.random(n) * 2 - 1)
    def barwa(i, j):
        t = i / n
        if j in (0, 8): return K(MOS, .9) if t >= mos_od else K(spod)
        if j == 4: return K(NITKA) if swiatlo and swiatlo[0] < t < swiatlo[1] else K(CIEMNY)
        if j in (3, 5): return K(GRA)
        if j == 1: return K(wierzch, 1.05 * ton[i])
        if j == 7: return K(KOSC if wierzch is PORC else wierzch, ton[i])
        if j in GRZBIET: return K(wierzch, ton[i])
        if j == 11 and okna and okna[0] < t < okna[1]: return K(w.glazing)
        if j in (9, 13): return K(spod, 1.5)
        return K(KOSC, .82) if spod is KOSC else K(spod)
    R.loft(C, U, N, lambda i: np.stack([OSTRZE_U * ci[i] * odbij, OSTRZE_V * gr[i]], 1), barwa, kat=kat)
    return U, N


KORZEN = w.nowy_kolor('Struna • ramię korzenia', (.150, .152, .146))    # ciemniejsze od kling: w pędzie nie zlewają się w jasny łuk w szczelinie
T_ROZ = .43                                          # w tym miejscu krzywej ramiona korzenia schodzą się w jedną płetwę


def korzen(wys=1.0, n=22):
    """Nasada płetwy: dwa ostrza od brzucha klingi, które schodzą się pod pasem zewnętrznym; w oku między nimi widać niebo."""
    C0, _, gr0 = pletwa_geom(400, wys); s = np.linspace(0, T_ROZ + .02, n + 1); C1 = np.stack([np.interp(s, np.linspace(0, 1, 401), C0[:, i]) for i in range(3)], 1); gr = np.interp(s, np.linspace(0, 1, 401), gr0)
    for zn in (-1, 1):
        C = C1.copy(); od = R.wart((0, .10, .22, .34, T_ROZ, 1), (262, 206, 170, 132, 100, 100), s); ci = R.wart((0, .10, .22, .34, T_ROZ, 1), (360, 270, 206, 186, 199, 199), s); C[:, 0] += zn * od
        ostrze(C, ci, gr * .94, None, None, GLEBIA, odbij=-zn, wierzch=KORZEN, mos_od=.165)


PIETRO, OKNO_X = 3.5, 4.5                            # podziałka okien załogi: piętro i lokal, jak w całym mieście


def detal_pletwy(C, ci, gr, U, N, od=.06, do=.62, ziarno=3, kier=1):
    """Skala na płetwie: szwy arkuszy co ok. 100 m, dwa pokłady mieszkalne załogi (co trzecie piętro ciągła, ciepło świecąca galeria równej szerokości: z daleka czysty pas linii, piętro 3,5 m, okno 4,5 m; balkony z poręczą), tor
    windy przy rowku światła z wagonikiem, włazy i skrzynki przy szwach."""
    los = np.random.default_rng(ziarno); n = len(C) - 1; dl = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(C, axis=0), axis=1))])
    lico = lambda u: float(np.interp(u, (-.30, -.175, -.135, .30), (.46, .50, .50, .46)))      # grzbiet ostrza opada ku krawędziom (OSTRZE_V)
    pkt = lambda s, u, h: np.array([np.interp(s, dl, (C[:, i] + U[:, i] * u * ci + N[:, i] * (lico(u) * gr + h))) for i in range(3)])
    kr = lambda q: q[::-1] if kier < 0 else q                               # na odbitym ostrzu obieg ścian jest odwrotny
    def plyta(s0, s1, u0, u1, h, m): R.dodaj(kr([pkt(s0, u0, h), pkt(s0, u1, h), pkt(s1, u1, h), pkt(s1, u0, h)]), [(0, 1, 2, 3)], K(m))
    def skrzynka(s, u, ds, du, h, m, m2=None):
        """Mała bryła na licu: ds wzdłuż płetwy, du w poprzek [m], h nad poszyciem."""
        c = abs(float(np.interp(s, dl, ci))); d = du / c / 2; v = [pkt(s + a * ds / 2, u + b * d, q) for q in (-.5, h) for a, b in ((-1, -1), (-1, 1), (1, 1), (1, -1))]; f = [(0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7), (4, 5, 6, 7)]; R.dodaj(v, f if kier > 0 else [q[::-1] for q in f], [K(m)] * 4 + [K(m2 or m)])
    for k, s in enumerate(np.arange(70.0, dl[-1] - 60, 104.0)):
        for a, b in ((-.292, -.18), (-.13, .292)): plyta(s - .8, s + .8, a, b, 1.0, CIEMNY)
        c = abs(float(np.interp(s, dl, ci)))
        if c > 120:
            for u in (-.25, .20 if k % 2 else .25): skrzynka(s + 7, u, 4.5, 7, 1.6, TYT, CIEMNY); skrzynka(s + 7, u + 6.5 / c, 3.2, 1.6, 2.2, MOS)
    for grupa in (od + (do - od) * .52, od + (do - od) * .95):
        s0 = grupa * dl[-1]; ile = 6
        for r in range(ile):
            s = s0 + r * 3 * PIETRO; c = abs(float(np.interp(s, dl, ci))); i = min(n - 1, int(np.searchsorted(dl, s))); T = (C[i + 1] - C[i]) / np.linalg.norm(C[i + 1] - C[i]); a, b = -.112, .285; m = int((b - a) * c / OKNO_X)
            if m < 3: continue
            plyta(s - 1.35, s + 1.35, a, b, 1.0, K(OKNO, .30)); R.okna(kr(np.array([pkt(s, u, 1.5) for u in np.linspace(a + .008, b - .004, m + 1)])), T, los, 2.1, .78, .94, .3, OKNO)
        for s in (s0 - 4.0, s0 + 9 * PIETRO - 5.2, s0 + 15 * PIETRO + 4.4):                                               # balkony: płyta, pod nią cień, poręcz
            c = abs(float(np.interp(s, dl, ci))); a, b = -.118, .292; q = [[pkt(s + e, u, h) for e, h in ((-.7, .5), (-.7, 6.0), (.5, 6.0), (.5, .5))] for u in (a, (a + b) / 2, b)]; R.siec(np.array(q), lambda _, j: K((KOSC, PORC, KOSC)[j], (.7, 1, 1)[j]), kat=20, odwroc=kier < 0)
            R.dodaj(kr([pkt(s + 1.5, a, 5.9), pkt(s + 1.5, b, 5.9), pkt(s + 1.72, b, 5.9), pkt(s + 1.72, a, 5.9)]), [(0, 1, 2, 3)], K(SAT)); R.dodaj(kr([pkt(s + .9, a, 5.9), pkt(s + .9, b, 5.9), pkt(s + 1.02, b, 5.9), pkt(s + 1.02, a, 5.9)]), [(0, 1, 2, 3)], K(SAT))
    sz = np.arange(40.0, dl[-1] - 90, 60.0)                                  # tor windy: dwie szyny obok rowka, wagonik z ciepłym oknem
    for u0 in (-.128, -.118):
        P = np.array([[pkt(s, u0 + d / abs(float(np.interp(s, dl, ci))), h) for d, h in ((0, .4), (0, 2.2), (.9, 2.2), (.9, .4))] for s in sz]); R.siec(P, K(SAT), kat=20, odwroc=kier > 0)
    s = dl[-1] * (.30 + .11 * (ziarno % 3)); skrzynka(s, -.123, 15, 9, 6.5, PORC, KOSC); skrzynka(s + 1, -.123, 8, 6.4, 7.2, w.soft)


def pletwa(n=36):
    korzen(); C, ci, gr = pletwa_geom(400); s = np.concatenate([[T_ROZ - .035], np.linspace(T_ROZ, 1, n)]); i = np.round(s * 400).astype(int); C, ci, gr = C[i], ci[i], gr[i]; ci[0] *= .2
    U, N = ostrze(C, ci, gr, (.06, 1.1), (.18, .70), KOSC)
    detal_pletwy(C, ci, gr, U, N)
    return C, ci, gr, U, N


def kotew(d, kier, r):
    """Zakotwienie naciągu: gniazdo, mosiężna nakrętka, tłumik drgań."""
    R.toczenie(d - V3(0, 0, 3), kier, [(0, 0, GRA), (0, r * 2.3, GRA), (r * 3, r * 2.3, GRA), (r * 3.2, r * 1.9, MOS), (r * 5, r * 1.9, MOS), (r * 5.2, r * 1.5, GRA), (r * 13, r * 1.05, GRA), (r * 13, 0, GRA)], GRA, 8)


def naciagi(C, ci, U, ile=14):
    """Harfa: od krawędzi natarcia płetwy w dół do szyny oporowej, i podwójny odciąg do przodu."""
    n = len(C) - 1; y0, z0 = Y_KOTWI, Z_KOTWI
    for k in range(ile):
        q = k / (ile - 1); s = (.235 + .745 * q ** .94) * n; i = int(s); f = s - i; g = (C[i] - U[i] * ci[i] * .485) * (1 - f) + (C[i + 1] - U[i + 1] * ci[i + 1] * .485) * f if i < n else C[n]
        d = V3(-262 - 650 * q, y0, z0); R.rura([d, g], 3.7, SAT, 5, (False, False)); kotew(d, g - d, 4)
    g = C[-3] + U[-3] * ci[-3] * .4
    for s in (-1, 1):
        d = V3(905, y0 + s * 8, z0); R.rura([d, g + V3(0, s * 2.5, 0)], 4.6, SAT, 6, (False, False)); kotew(d, g - d, 5)


ZWIS = 64.0
CZUBEK = pletwa_geom(400)[0][-1]                     # czubek zwykłej płetwy (x, y, z): wierzchołek cięciwy
LINY = ((-7, 0, 5.2, GRA), (7, 0, 5.2, GRA), (0, 4, 3.6, NITKA))      # (dy, dz, promień, barwa): dwie ciemne liny nośne i świecący rdzeń nadprzewodnika


def os_cieciwy(x):
    """Oś cięciwy w przęśle: (y, z) w punkcie x. Zwis między płetwami, na styku przęseł ta sama wysokość."""
    u = ((np.asarray(x, float) - CZUBEK[0]) / L) % 1; return CZUBEK[1], CZUBEK[2] - 14 - ZWIS * 4 * u * (1 - u)


CIECIWA = tuple(float(q) for q in os_cieciwy(946.0)) # (y, z) cięciwy na styku przęseł: tu przejmuje ją kotwica


def cieciwa(od=-946.0, do=946.0, siodlo=True, klamry=True):
    """Cięciwa po czubkach płetw. `siodlo` — wrzeciono na czubku (w uchu igły cięciwa przechodzi przez stację, więc bez niego)."""
    x0 = CZUBEK[0]; X = np.unique(np.concatenate([np.linspace(-946, x0, 15), np.linspace(x0, 946, 8)])); X = np.unique(np.concatenate([[od, do], X[(X > od + 5) & (X < do - 5)]]))
    for dy, dz, r, m in LINY:
        a = 2 * math.pi * (np.arange(6) + .5) / 6; P = np.array([[(x, os_cieciwy(x)[0] + dy + r * math.cos(q), os_cieciwy(x)[1] + dz + r * math.sin(q)) for q in a] for x in X]); R.siec(P, K(m), zv=True, kat=70, odwroc=True)
    for i in range(12) if klamry else ():                                    # klamry spinające liny
        x = -946 + (i + .5) * L / 12
        if od < x < do: R.pudlo(x, os_cieciwy(x)[0], os_cieciwy(x)[1] - 6, 9, 27, 9, MOS, 2)
    if siodlo:                                                               # siodło: smukłe wrzeciono na czubku, z jednym pierścieniem światła
        R.toczenie(CZUBEK + V3(-96, 0, -14), (1, 0, 0), [(0, 0, PORC), (0, 7, PORC), (30, 14, PORC), (62, 18.5, PORC), (84, 19.5, GRA), (86, 18, LAMPKA), (93, 18, GRA), (95, 19.5, PORC), (118, 18.5, PORC), (160, 13, PORC), (196, 7, PORC), (196, 0, PORC)], PORC, 14, 30)


# ── Wspornik pasa wewnętrznego ──
WS_YZ = ((-70, -716), (-420, -742), (-820, -700), (-1180, -556), (-1420, -430), (-1562, -362))      # koniec wchodzi 10 m w spód klingi wewnętrznej
CIEGNO = w.nowy_kolor('Struna • wspornik od planety', (.088, .096, .102))


def wspornik(n=24):
    """Widelec od brzucha klingi do struny od strony planety; razem z nią zamyka smukłe oko, przez które widać planetę. Ostrza stoją
    na sztorc, wąskie w kierunku jazdy i ciemne: przy 30 km/s zlewają się w cień, a nie w jasny łuk nad szczeliną. Z boku i na
    postoju rysuje je mosiężna krawędź i jasna listwa po grzbiecie."""
    t = np.linspace(0, 1, n + 1); s = np.linspace(0, 1, 6)
    for zn in (-1, 1):
        x = zn * R.wart((0, .20, .6, 1), (52, 58, 252, 372), t) - 90; yz = R.krzywa(np.array(WS_YZ, float), n); C = np.concatenate([x[:, None], yz], 1)
        T, U, N = R.osie(C); ci = R.wart(s, (150, 72, 42, 34, 40, 96), t); gr = R.wart(s, (86, 74, 60, 48, 38, 24), t)
        if N[n // 2][2] < 0: N = -N
        uu = np.array((-.5, -.5, -.16, -.07, .07, .16, .5, .5, .22, -.22)); vv = np.array((-.02, .06, .46, .5, .5, .46, .06, -.02, -.5, -.5))
        R.loft(C, U, N, lambda i: np.stack([uu * ci[i], vv * gr[i]], 1), lambda i, j: K(MOS, .85) if j in (0, 6) and i > 4 else K(RAMIE, .8) if j == 3 else K(CIEGNO) if j < 6 else K(GLEBIA, 1.1), kat=16)


# ── Ucho igły: przęsło wyróżnione ──
def ucho_igly(n=46):
    """Stacja zasilania: płetwa rozdziela się na dwa ostrza, które schodzą się w czubku, a przez powstałe oko przechodzi cięciwa."""
    korzen(1.36); C0, ci, gr = pletwa_geom(400, 1.36); s = np.linspace(T_ROZ - .01, 1, n + 1); i = np.round(s * 400).astype(int); C0, ci, gr = C0[i], ci[i], gr[i]
    u = np.linspace(0, 1, n + 1); odch = 330 * np.sin(np.clip(u, 0, 1) ** .9 * math.pi) ** .85; odch = np.maximum(odch, 100 * (1 - u / .12)); k = np.clip(u / .2, 0, 1)
    for zn in (-1, 1):
        C = C0.copy(); C[:, 0] += zn * odch; c2 = np.maximum(20, 199 * (1 - k) + ci * .42 * k); g2 = gr * (1 + .20 * k) + np.clip((u - .6) / .4, 0, 1) * 10
        U, N = ostrze(C, c2, g2, (.04, 1.1), (.10, .86), KOSC, odbij=-zn); detal_pletwy(C, c2 * -zn, g2, U, N, .06, .80, 5 + zn, -zn)
    return C0, u, odch


def stacja(C, t, odch):
    """Węzeł w uchu igły: cięciwa wchodzi w dławik, a prąd spływa pięcioma strunami do szyny oporowej."""
    i = int(np.argmin(np.abs(C[:, 2] - (CZUBEK[2] - 14)))); xc = C[i][0]; yc = C[i][1]; hx = odch[i]; y, z = (float(q) for q in os_cieciwy(xc))
    R.toczenie((xc - 210, y, z), (1, 0, 0), [(0, 10, GRA), (18, 24, MOS), (22, 25, PORC), (90, 48, PORC), (128, 54, MOS), (132, 54, GRA), (134, 46, LAMPKA), (154, 46, GRA), (156, 56, PORC), (190, 58, GRA), (192, 50, LAMPKA), (228, 50, GRA),
                                             (230, 58, PORC), (264, 56, GRA), (266, 46, LAMPKA), (286, 46, GRA), (288, 54, MOS), (292, 54, PORC), (330, 48, PORC), (398, 25, MOS), (402, 24, GRA), (420, 10, GRA)], PORC, 24, 28)
    for zn in (-1, 1):                                                       # ramiona dławika do obu ostrzy
        a, b = V3(xc + zn * 60, y, z), V3(xc + zn * (hx + 12), yc - 4, z)
        for d in (-26, 26): R.rura([a + V3(0, 0, d), (a + b) / 2 + V3(0, 0, d * .7), b + V3(0, 0, d * .5)], 6.5, SAT, 6)
    for q in (.27, .36, .45):                                                # pokłady stacji: trzy przeszklone kładki między ostrzami, niżej w oku
        k = int(q * len(t)); a = odch[k] - 6; yy, zz = C[k][1], C[k][2]; h = 11.0
        R.pudlo(C[k][0], yy, zz - h / 2 - 3, a * 2, 44, 3, PORC, 0); R.pudlo(C[k][0], yy, zz - h / 2, a * 2, 36, h, w.glazing, 0); R.pudlo(C[k][0], yy, zz + h / 2, a * 2, 46, 4, PORC, 2)
        R.pudlo(C[k][0], yy - 23.4, zz + h / 2 + 1, a * 1.96, 1.8, 1.6, w.strip, 0)
    for k in range(5):
        d = V3(C[8][0] + (k - 2) * 105, Y_KOTWI, Z_KOTWI); R.rura([(xc + (k - 2) * 38, y - 20, z - 48), d], 4.2, NITKA if k % 2 == 0 else SAT, 5, (False, False)); kotew(d, V3(0, .5, 1), 5)
    R.toczenie(C[-1] + V3(-2, 0, -10), (.12, .10, 1), [(0, 10, GRA), (30, 8, MOS), (34, 6, LAMPKA), (52, 5, GRA), (54, 2.4, GRA), (150, .8, GRA)], GRA, 8)


def drobiazgi():
    """Rzeczy, które dają skalę człowieka i maszyn: gondola inspekcyjna na cięciwie, pomost u nasady płetwy z pojazdami, światła."""
    x = -380.0; y, z = (float(q) for q in os_cieciwy(x)); R.pudlo(x, y, z + 7, 26, 9, 4, GRA, 1); [R.pudlo(x + d, y, z + 3, 3, 16, 9, MOS, 1) for d in (-9, 9)]; R.pudlo(x, y, z - 27, 22, 10, 11, PORC, 2.5); R.pudlo(x, y - 5.1, z - 21, 17, .5, 3.4, w.soft, 0); [R.pudlo(x + d, y, z - 16, 1.2, 1.2, 20, GRA, 0) for d in (-8, 8)]
    y0, z0 = 1981.0, -340.0                                                  # pomost za szyną oporową: płyta, poręcz, wózki i zasobniki części
    R.pudlo(100, y0 + 14, z0, 760, 30, 5, KOSC, 1.2); [R.dodaj([(-280, y0 + 28.6, z0 + 5 + h), (480, y0 + 28.6, z0 + 5 + h), (480, y0 + 28.6, z0 + 5.25 + h), (-280, y0 + 28.6, z0 + 5.25 + h)], [(0, 1, 2, 3)], K(SAT)) for h in (.6, 1.2)]
    for i in range(48): xx = -272 + i * 16; R.dodaj([(xx, y0 + 28.6, z0 + 5), (xx + .3, y0 + 28.6, z0 + 5), (xx + .3, y0 + 28.6, z0 + 6.4), (xx, y0 + 28.6, z0 + 6.4)], [(0, 1, 2, 3)], K(SAT))
    for xx, dl in ((-210, 12), (-120, 9), (330, 12)): szyny.wozek(xx, y0 + 17, z0 + 5, dl)
    for i, xx in enumerate((-60, -44, -28, 392, 408)): R.pudlo(xx, y0 + 18, z0 + 5, 12, 5, 5, (MOS, TYT, KOSC)[i % 3], .6)


# ── Odmiany ──
def przeslo():
    wspornik(); C, ci, gr, U, N = pletwa(); naciagi(C, ci, U); cieciwa(); drobiazgi()
    return R.czesc('Struna · przęsło', 'przeslo')


def ucho():
    wspornik(); C, t, odch = ucho_igly(); cieciwa(siodlo=False); stacja(C, t, odch); drobiazgi()
    return R.czesc('Struna · ucho igły', 'wyroznione')


ODMIANY = {'przeslo': przeslo, 'ucho': ucho}
