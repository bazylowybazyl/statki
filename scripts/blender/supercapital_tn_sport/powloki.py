"""Wspólne powłoki i linie podziału, z których korzysta kilka modułów (podcięty próg, pokład, stopy kabiny, lampy burtowe)."""
import math

import numpy as np

import linie as L
import warsztat as W
from powierzchnie import Pow, jedn, liczba, listwa, loft

def odsuniety(S, h):
    """Powierzchnia równoległa (h > 0 na zewnątrz); h może zależeć od u."""
    def f(u, v):
        P, N, _, _ = S.ramka(u, v)
        return P + N * (h(np.asarray(u, float))[..., None] if callable(h) else h)
    return Pow(f, S.znak, S.u, S.v)


def _lagodnie(x, a, b):
    t = np.clip((np.asarray(x, float) - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


PODCIECIE = 3.2            # o tyle ciemny próg leży głębiej niż jasna skorupa
# ciemny próg: podcięty pod skorupę, przy nosie i przy ostrzu biodra wychodzi na jej poziom
S_PROG = odsuniety(L.S_BL_DOL, lambda x: -PODCIECIE * _lagodnie(x, 820, 640))
S_PROG_B = odsuniety(L.S_B_DOL, lambda u: -PODCIECIE * _lagodnie(u, .02, .16))


def szer(S, x):
    a, b = S.p(np.array([x, x], float), np.array([0., 1.]))
    return float(np.linalg.norm(b - a))


# ------------------------------------------------------------------ linie podziału
CIECIA_BL = (-80, 44, 208, 374, 540, 696, 846)
WSTEGA_BL = (.20, .82)


def _linie_blotnika():
    """Linie podziału biegną przez cały bok: od grzbietu w dół i do przodu, z tym samym pochyleniem co warga wlotu."""
    gora, dol = [], []
    for c in CIECIA_BL:
        k = 0 if c in (CIECIA_BL[0], CIECIA_BL[-1]) else 1
        b = c + k * .80 * szer(L.S_BL_BOK, c)
        gora.append((c, b))
        dol.append((b, b + k * .62 * szer(L.S_BL_DOL, b)))
    return gora, dol


WSTEGA_B = (.075, .40)
CIECIA_B = (0, .155, .345, .555, .775, 1)

# ------------------------------------------------------------------ pokład artyleryjski
SZER_POKLADU = liczba([(150, 61), (200, 60), (260, 58), (330, 55), (420, 50), (520, 43.5), (620, 34), (700, 23.5), (760, 13), (806, 1.5)])
X_POKLAD = (150.0, 806.0)


def w_wew(x):
    """Wewnętrzna granica barku: brzeg pokładu, dalej stopa kabiny, za kabiną oś."""
    x = np.asarray(x, float)
    w = np.where(x > 150, SZER_POKLADU(np.clip(x, 150, 806)), L.K_SZER(np.clip(x, -520, 150)))
    w = np.where(x > 806, 0, np.where(x < -520, 0, w))
    return w


def v_wew(x):
    return np.clip(w_wew(x) / L.BARK(x)[..., 1], 0, 1)


def _poklad(x, v):
    w = SZER_POKLADU(np.clip(x, *X_POKLAD))
    y = v * w
    return np.stack([x, y, L.MASKA(x)[..., 2] + 5.4 - .0013 * y * y], -1)


S_POKLAD = Pow(_poklad, 1, X_POKLAD)


# ------------------------------------------------------------------ dolny kadłub: linia charakteru burty i tory listew dna
V_LINII = liczba([(-770, .46), (-600, .52), (-400, .55), (-200, .52), (0, .46), (200, .41), (400, .37), (600, .33), (760, .30), (846, .29)])
GL_LINII = liczba([(-770, 0), (-735, .4), (-640, 5.5), (-520, 8.5), (-300, 9.5), (0, 9), (300, 8), (500, 6), (680, 2.6), (780, .3), (846, 0)])


def _podciete(x, v):
    """Dolna połać burty: pod linią charakteru cofnięta o GL_LINII, przy dolnej krawędzi wraca na bryłę."""
    P, N, _, _ = L.S_WAN1.ramka(x, v)
    a = V_LINII(x)
    t = np.clip((v - a) / (1 - a), 0, 1)
    return P - N * (np.maximum(GL_LINII(x), 0) * (1 - t))[..., None]


S_DOLNA = Pow(_podciete, L.S_WAN1.znak, L.S_WAN1.u, L.S_WAN1.v)
# listwy na dnie prowadzą strugę do płetw dyfuzora: y(x) toru wewnętrznego i zewnętrznego
TORY = {104: liczba([(-700, 104), (-556, 104), (-300, 97), (-100, 88), (100, 78), (300, 64), (500, 45), (690, 22)]),
        206: liczba([(-730, 206), (-588, 206), (-450, 201), (-300, 187), (-150, 167), (0, 152), (150, 150), (300, 142), (430, 124)])}
KONCE = {104: (-690, 690), 206: (-716, 430)}


def przy_torze(x, y, zapas=24):
    return any(a - 10 < x < b + 10 and abs(abs(y) - float(TORY[k](np.array(float(x))))) < zapas for k, (a, b) in KONCE.items())


# ------------------------------------------------------------------ drobne wspólne elementy
def rant(S, u0, u1, v, zan, w=4.2, h=4.4, mat='kosc_j'):
    """Rant skorupy: jasna listwa wzdłuż krawędzi v (liczba albo funkcja u). zan: długość zwężenia na końcach."""
    u = np.linspace(u0, u1, 150)
    P, N, _, _ = S.ramka(u, v(u) if callable(v) else np.full(150, v))
    k = np.clip(np.minimum((u - u0) / zan[0], (u1 - u) / zan[1]), .12, 1) ** .7
    listwa(P, w * k, h * k, mat, N, .9, -1.2 * k)


def lampa():
    return 'lampa_z' if W._strona[-1] < 0 else 'lampa_c'


def rura_gladka(P, r, mat, n=12):
    """Rura wzdłuż gęstej krzywej P; r liczba albo tablica."""
    P = np.asarray(P, float)
    r = np.broadcast_to(np.asarray(r, float), (len(P),))
    T = jedn(np.gradient(P, axis=0))
    g = np.array([0, 0, 1.0])
    S = np.cross(T, g)
    S = jedn(np.where(np.linalg.norm(S, axis=1, keepdims=True) < 1e-3, [0, 1.0, 0], S))
    G = np.cross(S, T)
    a = np.linspace(0, math.tau, n, endpoint=False)
    Q = P[:, None] + (S[:, None] * np.cos(a)[None, :, None] + G[:, None] * np.sin(a)[None, :, None]) * r[:, None, None]
    loft(Q, mat)


R0, KON = -196.0, -520.0         # gródź między mostkiem a reaktorem i koniec kabiny
