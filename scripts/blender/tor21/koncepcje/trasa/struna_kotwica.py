# KOTWICA: skrajne przęsło Struny, w którym kończą się jej liny i cięciwa. Wzór: bloki kotwiące wielkich mostów wiszących. Wspólny
# szkielet obu odmian (miasto, fabryka), w układzie, w którym Struna leży w stronę +X; gdy leży po drugiej stronie, całość odbija
# `struna_bryly.lustro_x`. Od Struny do budowli: cięciwa → siodło na maszcie (x 470) → wachlarz splotów → głowica z gniazdami →
# blok kotwiący. Naciągi bloku łapią szynę oporową jak płetwy. Klingi przechodzą przez podstawę i leżą na niej, a w szczelinie między
# pasem głównym i zewnętrznym stoi jeden filar bramy (Y 1018…1230, poza skrajniami).
import math
import numpy as np
import warsztat as w
import siatki as R
import szyny
import o_struna as S
import struna_bryly as B
from siatki import K, V3
from barwy import *

XA, XZ = -640.0, -60.0                               # podstawa i blok wzdłuż toru (tył, przód od strony Struny)
XF, GR_F = -360.0, 130.0                             # środek filara bramy i pół jego długości
X_SIODLA = 470.0
Y_KOS, Y_TOR = 2888.0, 1995.0                        # lica podstawy od kosmosu i od toru
CZERW = w.nowy_kolor('Kotwica • światło pozycyjne', (1.0, .045, .015), .81)


def z_siodla(s):
    """Wysokość cięciwy nad siodłem; s = +1: Struna w stronę +X, −1: w stronę −X (tam cięciwa jest już niżej)."""
    return float(S.os_cieciwy(s * X_SIODLA)[1])


# Przekrój podstawy (y, z): górna krawędź wchodzi 10–16 m w spody kling, dolna to łuk wspornika coraz cięższy ku kosmosowi.
WIERZCH = [(1958, -350), (1900, -418), (1750, -414), (1590, -358), (1438, -322), (1404, -400), (1338, -560), (1262, -700), (1230, -770), (1018, -770), (640, -790), (560, -752), (513, -690), (470, -776), (330, -826), (120, -754), (-120, -660), (-330, -612)]


def spod(n=18):
    t = np.linspace(0, 1, n + 1); return np.stack([-344 + (Y_KOS - 90 + 344) * t, -642 - 560 * np.sin(t * math.pi / 2) ** .92], 1)


def obrys_podstawy(gora=-300.0):
    """Cały przekrój podstawy, przeciwny do zegara."""
    return np.concatenate([spod(), [(Y_KOS, -1060), (Y_KOS, gora), (Y_TOR, gora), (Y_TOR, -346)], WIERZCH])


def opaska_gory(L, profil):
    """Opaska pod górną krawędzią podstawy. Tam, gdzie podstawa schodzi w klin (y 100…450), opaska zwęża się razem z nią i nie wystaje spod spodu."""
    g, d = np.array(WIERZCH[4:], float), spod(); gr = g[:, 1] - np.interp(g[:, 0], d[:, 0], d[:, 1]); k = np.minimum(1.0, gr * .92 / profil[-1][0]); L.pas(g, [(a * k, h, m) for a, h, m in profil], False, w_prawo=True)


def sploty(s, glowica, gniazda, m_siodla, r=3.4):
    """Wachlarz: z siodła do gniazd głowicy. `glowica` — Lico czoła, `gniazda` — lista (u, v)."""
    zs = z_siodla(s); p0 = V3(X_SIODLA - 60, S.CZUBEK[1], zs - 3)
    for i, (u, v) in enumerate(gniazda):
        q = glowica.p(np.array((u, v)), 0.0); k = p0 - q; k /= np.linalg.norm(k); a = 2 * math.pi * i / len(gniazda); st = p0 + V3(0, 11 * math.cos(a), 11 * math.sin(a))
        R.rura([st, q + k * 8], r, SAT, 5, (False, False)); glowica.krazek(u, v, [(17, 0, GRA), (17, 5, GRA), (14, 6, m_siodla), (14, 13, m_siodla), (9, 14, GRA), (7, 26, GRA), (0, 26, GRA)], 10)


def siodlo(s, m=PORC):
    """Wrzeciono siodła jak na czubkach płetw, tylko większe, z obejmą, z której wychodzą sploty."""
    zs = z_siodla(s); y = S.CZUBEK[1]
    R.toczenie((X_SIODLA - 84, y, zs), (1, 0, 0), [(0, 13, GRA), (6, 20, MOS), (14, 22, m), (52, 30, m), (74, 32, GRA), (77, 28, LAMPKA), (88, 28, GRA), (91, 32, m), (112, 30, m), (160, 19, m), (202, 8, MOS), (206, 7, GRA)], m, 16, 30)


def ciecz(s):
    """Odcinek cięciwy od styku przęseł do siodła, w układzie toru (po ewentualnym odbiciu)."""
    if s > 0: S.cieciwa(X_SIODLA + 60, 946.0, siodlo=False)
    else: S.cieciwa(-946.0, -X_SIODLA - 60, siodlo=False)


def maszt(s, z0, m, m_kraw, polowy=((74, 88), (30, 30)), y0=2752.0):
    """Maszt siodła: smukły ostrosłup z ściętymi krawędziami, pochylony za cięciwą; w licu od toru biegnie nitka światła."""
    zs = z_siodla(s) - 24; n = 10; P = []
    for t in np.linspace(0, 1, n + 1):
        k = t ** .8; a, b = (p + (q - p) * k for p, q in zip(*polowy)); sc = min(a, b) * .36; pl = B.plan(-a, a, -b, b, sc) + (X_SIODLA, y0 + (S.CZUBEK[1] - y0) * k); P.append(np.concatenate([pl, np.full((8, 1), z0 + (zs - z0) * t)], 1))
    P = np.array(P); R.siec(P, lambda i, j: K(m_kraw if j % 2 else m), zv=True, kat=20, odwroc=True)
    q = (P[:, 0] + P[:, 1]) / 2; R.siec(np.stack([q + V3(-3, -1.2, 0), q + V3(3, -1.2, 0)], 1), K(NITKA), kat=30, odwroc=True)
    B.czapka(P[-1], m_kraw, V3(0, 0, 1))


def harfa(gorne, xs, r=4.2):
    """Naciągi bloku do mosiężnego grzbietu szyny oporowej: rytm harfy płetw idzie w głąb budowli."""
    for g, x in zip(gorne, xs): d = V3(x, S.Y_KOTWI, S.Z_KOTWI); g = np.asarray(g, float); R.rura([d, g], r, SAT, 5, (False, False)); S.kotew(d, g - d, 4.6); R.toczenie(g, d - g, [(-6, 0, GRA), (-6, 9, GRA), (10, 9, GRA), (12, 7, MOS), (22, 7, MOS), (24, 5, GRA)], GRA, 8)


def swiatlo_pozycyjne(p, h=22.0, m=None):
    R.toczenie(p, (0, 0, 1), [(0, 1.6, GRA), (h, .8, GRA), (h + .5, 3.0, m or CZERW), (h + 6, 3.0, m or CZERW), (h + 7, .5, GRA)], GRA, 6)


# ── Kształt bloku wspólny dla obu odmian: od strony toru odchyla się łukiem jak płetwy Struny ──
Z_B = (-300, 0, 300, 600, 900, 1200, 1380)
# Od kosmosu blok cofa się o tyle, ile wystają żebra: konstrukcja mieści się w |Y| ≤ 2900.
KSZT = dict(xa=(-640, -628, -604, -572, -534, -490, -462), xz=(-60, -84, -118, -154, -192, -230, -252), ya=(1996, 2016, 2058, 2124, 2214, 2328, 2410), yb=(2842, 2846, 2848, 2848, 2846, 2842, 2838))
SC, GZYMSY = 44.0, (90.0, 520.0, 930.0)


def przekroj(z):
    """Granice bloku na wysokości z: (x tyłu, x przodu, y od toru, y od kosmosu)."""
    return tuple(float(R.wart(Z_B, KSZT[k], z)) for k in ('xa', 'xz', 'ya', 'yb'))


def sciana(nr, t, z):
    """Punkt i normalna ściany bloku: nr 0 — od toru, 1 — od Struny, 2 — od kosmosu, 3 — od miasta; t = 0…1 wzdłuż ściany (przeciwnie do zegara w rzucie)."""
    def p(z):
        xa, xz, ya, yb = przekroj(z)
        return (V3(xa + SC + (xz - xa - 2 * SC) * t, ya, z), V3(xz, ya + SC + (yb - ya - 2 * SC) * t, z), V3(xz - SC - (xz - xa - 2 * SC) * t, yb, z), V3(xa, yb - SC - (yb - ya - 2 * SC) * t, z))[nr]
    d = (p(min(z + 5, 1380)) - p(max(z - 5, -300))); d /= np.linalg.norm(d); u = (V3(1, 0, 0), V3(0, 1, 0), V3(-1, 0, 0), V3(0, -1, 0))[nr]; return p(z), u, np.cross(u, d)


def zebro(nr, t, zs, szer, gl, m, korona=0.0, swiatlo=None, m_bok=None, m_szczyt=None):
    """Żebro po ścianie bloku: `gl(z)` — wysięg, `korona` — o ile wystaje ponad szczyt."""
    P = []
    for z in zs:
        q, u, n = sciana(nr, t, z); g = gl(z); P.append([q - u * szer / 2 - n * 4, q - u * szer / 2 + n * g * .72, q - u * szer * .30 + n * g, q - u * 1.6 + n * g, q + u * 1.6 + n * g, q + u * szer * .30 + n * g, q + u * szer / 2 + n * g * .72, q + u * szer / 2 - n * 4])
    if korona:
        P = P + [[r + V3(0, 0, korona * .7) - (sciana(nr, t, 1380)[2]) * 3 for r in P[-1]], [(r * .35 + np.mean(P[-1], 0) * .65) + V3(0, 0, korona) for r in P[-1]]]
    P = np.array(P); R.siec(P, lambda i, j: K(swiatlo if swiatlo and j == 3 else (m_bok or m) if j in (0, 6) else m), kat=24, odwroc=True)
    if korona: R.siec(P[-3:][:, [7, 0]], K(m_bok or m), kat=24, odwroc=True); B.czapka(P[-1], m_szczyt or m, V3(0, 0, 1))      # nad szczytem bloku widać też plecy żebra


def szyb(nr, t0, t1, z0, z1, m_strop, m=None):
    """Szklany pas między żebrami: ściana w siatce lokali 4,5 × 3,5 m, co siedem pięter strop, w osi słupek."""
    zs = np.linspace(z0, z1, max(2, int((z1 - z0) // 150) + 2)); P = np.array([[sciana(nr, t, z)[0] + sciana(nr, t, z)[2] * 1.5 for t in (t0, t1)] for z in zs]); R.siec(P, K(m or w.glazing), kat=1, odwroc=True)
    for z in np.arange(z0, z1 + 1, 24.5):
        (a, u, n), (b, _, _) = sciana(nr, t0, z), sciana(nr, t1, z); h = V3(0, 0, 1.7); q = [a + n * 1.5 - h, a + n * 7 - h, a + n * 7 + h, a + n * 1.5 + h]; R.siec(np.array([q, [r + b - a for r in q]]), lambda i, j: K(m_strop, (.7, 1, 1)[j]), kat=20)


# ── Głowica i stopa. Paleta q_: jasny, sredni, spod, ciemny, swiatlo, zlacze ──
def lico_styku(obrys, q_, otwory, gl=18.0):
    """Lico w płaszczyźnie styku przęseł: nic nie wystaje poza X = −946, okna siedzą w głębokich niszach."""
    L = B.czolo(-946, -1); L.plyta(obrys, 0, q_['sredni'], otwory)
    for o in otwory:
        o = np.asarray(o); u0, v0 = o.min(0); u1, v1 = o.max(0); L.oscieze(o, 0, -gl, q_['jasny']); L.plyta(o, -gl, q_['spod']); g = v1 - (u1 - u0) * .42 if len(o) > 4 else v1 - 6; L.okna(u0 + 9, u1 - 9, v0 + 8, g, -gl + 1)
        for v in np.arange(v0 + 8 + 24.5, g - 4, 24.5): L.kostka(u0, u1, v - 1.4, v + 1.4, -gl + 1, -gl + 6, q_['jasny'], .6)
        for t in (.25, .5, .75): u = u0 + (u1 - u0) * t; L.kostka(u - 2, u + 2, v0, g, -gl + 1, -gl + 8, q_['jasny'], .8)
        L.kostka(u0, u1, v0, v0 + 3, -gl, -gl + 12, q_['swiatlo'])


def glowica(q_):
    """Czoło, w którym kończą się sploty: ukośna, gruba płyta na licu bloku od strony Struny."""
    c = V3(-104, 2530, 560); k = V3(X_SIODLA - 60, S.CZUBEK[1], 1040) - c; k /= np.linalg.norm(k); u = np.cross((0, 0, 1), k); u /= np.linalg.norm(u); L = B.Lico(c + k * 70, u, np.cross(k, u))
    L.kostka(-296, 296, -236, 236, -190, 0, q_['jasny'], 26, True); q = np.array([(-262, -202), (262, -202), (262, 202), (-262, 202)]); L.pas(q, [(-10, 0, q_['zlacze']), (-10, 5, q_['zlacze']), (0, 5, GRA), (0, -0.0, GRA)]); L.plyta(q, .6, q_['ciemny'])
    for v in (-150, -50, 50, 150): L.kostka(-256, 256, v - 34, v + 34, .6, 5, q_['sredni'], 3)
    G = B.Lico(L.o + L.w * 5, L.u, L.v); return G, [(a, v) for v in (-150, -50, 50, 150) for a in np.linspace(-222, 222, 7)]


def but(q_):
    """Stopa bloku od strony Struny: komora splotów między dwoma policzkami, na jej końcu maszt siodła."""
    MARMUR, KAMIEN, TRAWERTYN, LUPEK, ZAR, MOS_ = (q_[k] for k in ('jasny', 'sredni', 'spod', 'ciemny', 'swiatlo', 'zlacze'))
    dno = [(XZ, -1120), (430, -1000), (640, -700), (656, -320), (600, -236), (XZ, 120)]; B.bryla_y(np.array(dno, float), 2130, 2838, KAMIEN, [TRAWERTYN, TRAWERTYN, KAMIEN, MARMUR, LUPEK, KAMIEN])
    pol = np.array([(XZ, -1150), (440, -1028), (662, -716), (684, -330), (640, -206), (560, -150), (240, 60), (XZ, 330)], float)
    for y0, y1, kier in ((2076, 2130, -1), (2838, 2888, 1)):
        B.bryla_y(pol, y0, y1, MARMUR, [TRAWERTYN, KAMIEN, KAMIEN, MARMUR, MARMUR, MARMUR, MARMUR, KAMIEN])
        for y, k in ((y0, -1), (y1, 1)):
            L = B.bok(y, k); L.pas(pol[3:], [(4, 0, MOS_), (4, 3, MOS_), (9, 3, MOS_), (9, 0, MOS_)], False, w_prawo=True)
            if (k < 0) == (y0 < 2500): 
                for a, b, c, d in ((-40, 130, -250, 96), (170, 300, -250, -40), (340, 470, -270, -150)): L.pole(a, b, c, d, 6, 5, None, KAMIEN, 28, 24.5)
                L.spoiny(-50, 500 if y0 < 2500 else 440, -960, -320, *q_.get('cios', (58, 24)), .5, TRAWERTYN, 1.2)
                L.kostka(-50, 640, -300, -288, 0, 9, MARMUR, 3); L.kostka(-50, 640, -286, -284, 0, 7, ZAR)
    B.porecz([(560, 2134), (560, 2834)], -196, 1.4, 12, None, False)
    # czoło stopy: kondygnacje obsługi naciągu między filarami, nad nimi linia światła
    d = V3(16, 0, 380); d /= np.linalg.norm(d); F = B.Lico((640, 0, -700), (0, 1, 0), d, (d[2], 0, -d[0])); n = 7; k = (2838 - 2130) / n
    for i in range(n + 1): y = 2130 + i * k; F.kostka(max(2130, y - 11), min(2838, y + 11), -4, 366, 0, 16, MARMUR, 4)
    for i in range(n): F.pole(2130 + i * k + 24, 2130 + (i + 1) * k - 24, 26, 26 + 11 * 24.5, 7, 6, None, KAMIEN, 28, 24.5)
    F.kostka(2130, 2838, 322, 330, 0, 20, MOS_, 2); F.kostka(2130, 2838, 316, 319, 0, 17, ZAR); F.kostka(2130, 2838, 6, 14, 0, 19, MOS_, 2)
    # komora splotów: tory wózka obsługi, dwa rzędy naciągarek i linie światła na pochyłym dnie
    a, b = V3(XZ + 10, 0, 118), V3(590, 0, -226); d = (b - a) / np.linalg.norm(b - a); L = B.Lico(a, d, (0, 1, 0))
    dl = float(np.linalg.norm(b - a))
    for y in (2212, 2756): L.kostka(8, dl - 8, y - 1.4, y + 1.4, 0, 1.6, ZAR)
    for y in (2452, 2516): L.kostka(0, dl, y - 3, y + 3, 0, 5, MOS_)
    for i in range(6):
        u = 40 + i * (dl - 80) / 5
        for y in (2310, 2658): L.kostka(u - 34, u + 34, y - 30, y + 30, 0, 26, KAMIEN, 6); L.kostka(u - 26, u + 26, y - 13, y + 13, 26, 40, MOS_, 5)
        L.kostka(u - 50, u + 50, 2170, 2174, 0, 9, MARMUR, 1); L.kostka(u - 50, u + 50, 2794, 2798, 0, 9, MARMUR, 1)
    L.kostka(230, 262, 2462, 2506, 5, 22, MARMUR, 4); L.kostka(238, 254, 2468, 2500, 22, 32, w.soft, 2)


