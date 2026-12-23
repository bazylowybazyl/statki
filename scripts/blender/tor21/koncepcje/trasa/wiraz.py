# WIRAŻ: szyna obwodu z rozjazdu na Akwedukcie przez łuk nad planetą na wielki pas powrotny. Drogę liczy `obwod.py`; tu część
# prosta (X od −946 do 946 jak przęsło) zostaje WYGIĘTA wzdłuż drogi razem z przechyłem i stoi na swoim miejscu.
#
# Konstrukcja „Struny” dla łuku: siła odśrodkowa pcha w podłogę szyny, więc ciężar niesie kil pod nią, a z niego po obu stronach
# wyrastają żebra. Nad okrętem jest pusto: tam przez cały łuk wisi planeta.
import math
import numpy as np
import bpy
from mathutils import Matrix
import warsztat as w
import siatki as R
import szyny
import baza
import obwod
from siatki import K, V3
from barwy import *

L = szyny.L


# ── Droga w układzie miejsca ──
class Droga:
    def __init__(s, miejsce=None):
        s.o = obwod.Obwod(baza.R_RINGU, obwod.PRZESLO_ROZJAZDU * baza.KROK); s.al0 = baza.MIEJSCA[miejsce or baza.S.miejsce] * 1000 / baza.R_RINGU
        c, t = math.cos(s.al0), math.sin(s.al0); o = s.o
        s.X = o.x * c - o.y * t; s.Y = (o.x * t + o.y * c) - baza.R_RINGU
        # tangens drogi do Hermite'a liczy się z kąta, nie z różnic
        s.ile = round(o.dl / baza.KROK); s.krok = o.dl / s.ile

    def ramy(s, u):
        """Punkty i osie drogi dla tablicy `u`: P, przód, lewo, góra (n, 3), z przechyłem."""
        o = s.o; u = np.asarray(u, float); q = lambda f: np.interp(u, o.u, f)
        # położenie: kubicznie z kierunku w węzłach (interpolacja liniowa dawałaby kanty co 250 m)
        i = np.clip(np.searchsorted(o.u, u, 'right') - 1, 0, len(o.u) - 2); h = o.u[i + 1] - o.u[i]; t = (u - o.u[i]) / h; psi = o.psi - s.al0
        tx, ty = np.cos(psi), -np.sin(psi); H = (2 * t ** 3 - 3 * t ** 2 + 1, (t ** 3 - 2 * t ** 2 + t) * h, 3 * t ** 2 - 2 * t ** 3, (t ** 3 - t ** 2) * h)
        X = H[0] * s.X[i] + H[1] * tx[i] + H[2] * s.X[i + 1] + H[3] * tx[i + 1]; Y = H[0] * s.Y[i] + H[1] * ty[i] + H[2] * s.Y[i + 1] + H[3] * ty[i + 1]
        p, k, r = q(psi), q(o.kat), q(o.roll); z0 = np.zeros_like(p); P = np.stack([X, Y, baza.Z_TUNELU + obwod.wysokosc(u, o.dl)], 1)
        F = np.stack([np.cos(p) * np.cos(k), -np.sin(p) * np.cos(k), np.sin(k)], 1); Le = np.stack([np.sin(p), np.cos(p), z0], 1); G = np.cross(F, Le)
        c, t = np.cos(r)[:, None], np.sin(r)[:, None]; return P, F, Le * c + G * t, G * c - Le * t

    def macierz(s, u):
        P, F, Le, G = (q[0] for q in s.ramy([u])); m = np.eye(4); m[:3, 0], m[:3, 1], m[:3, 2], m[:3, 3] = F, Le, G, P; return m


def wygnij(o, d, u, nazwa):
    """Kopia części `o` wygięta wzdłuż drogi `d` ze środkiem w `u`; siatka w układzie środka."""
    me = o.data; me.calc_loop_triangles(); n = len(me.vertices); v = np.empty(3 * n, np.float32); me.vertices.foreach_get('co', v); v = v.reshape(-1, 3).astype(float)
    t = np.empty(3 * len(me.loop_triangles), np.int32); me.loop_triangles.foreach_get('vertices', t); a = me.color_attributes['Color']; c = np.empty(4 * len(a.data), np.float32); a.data.foreach_get('color', c)
    nl = np.empty(3 * len(me.loops), np.float32); me.corner_normals.foreach_get('vector', nl); li = np.empty(len(me.loops), np.int32); me.loops.foreach_get('vertex_index', li); nn = np.zeros((n, 3)); nn[li] = nl.reshape(-1, 3)
    M0 = np.linalg.inv(d.macierz(u)); P, F, Le, G = d.ramy(np.clip(u + v[:, 0] * d.krok / L, 0, d.o.dl)); q = P + Le * v[:, 1:2] + G * v[:, 2:]; N = F * nn[:, :1] + Le * nn[:, 1:2] + G * nn[:, 2:]
    me2 = baza.siatka(nazwa, q @ M0[:3, :3].T + M0[:3, 3], t, [('Color', 'FLOAT_COLOR', c.reshape(-1, 4))], baza.material_kodow(), plaskie=False)
    me2.shade_smooth(); me2.normals_split_custom_set_from_vertices((N @ M0[:3, :3].T).tolist()); return bpy.data.objects.new(nazwa, me2)


def postaw(o, d, us, kolekcja=None, pudlo=None):
    """Część wygięta osobno na każdym miejscu z `us`."""
    for u in us:
        q = wygnij(o, d, u, f'{o.name} {u / 1000:.1f}'); q.matrix_world = Matrix(d.macierz(u).tolist()); (kolekcja or baza.kolekcja_koncepcji()).objects.link(q)


# ── Części ──
def szyna():
    szyny._glowna(szyny.CEWKI_ODKRYTE); szyny.okna_brzucha(); szyny.wozek(-512, 420, -502, 30); return R.czesc('Wiraż · szyna', 'przeslo', szyny=True)


ZE_YZ = ((120, -800), (620, -1010), (1120, -900), (1520, -610), (1790, -200), (1930, 260), (1960, 700), (1900, 1080))
ZE_X = (-160, -130, -70, 0, 90, 200, 320, 440)
ZE_CI = (880, 560, 430, 390, 350, 280, 180, 24)
ZE_GR = (120, 100, 92, 92, 82, 62, 38, 6)


def zebro_geom(n):
    C = np.stack([np.array(ZE_X, float), *np.array(ZE_YZ, float).T], 1); t = np.linspace(0, 1, n + 1); s = np.linspace(0, 1, len(ZE_CI)); return R.krzywa(C, n), R.wart(s, ZE_CI, t), R.wart(s, ZE_GR, t)


def zebra(n=34):
    """Para żeber i kil: przęsło konstrukcji łuku. Po czubkach i pod kilem biegną ciągłe linie światła."""
    import o_struna as S
    C0, ci, gr = zebro_geom(n)
    for zn in (1, -1):
        C = C0 * (1, zn, 1); T, U, N = R.osie(C)
        if N[n // 2] @ V3(0, -zn, .4) < 0: N = -N
        def barwa(i, j, zn=zn):
            t = i / n
            if j in (0, 8): return K(MOS, .9) if t > .12 else K(GLEBIA)
            if j == 4: return K(NITKA) if t > .10 else K(CIEMNY)
            if j in (3, 5): return K(GRA)
            if j in (1, 2, 6, 7): return K(PORC, 1.0) if t > .28 else K(RAMIE, 1.1)
            if j == 11 and .25 < t < .8: return K(w.glazing)
            return K(KOSC, .8) if t > .28 else K(GLEBIA, 1.3)
        R.loft(C, U, N, lambda i: np.stack([S.OSTRZE_U * ci[i], S.OSTRZE_V * gr[i]], 1), barwa, kat=16)
        cz = C[-1]
        for dz, r, m in ((0, 7.0, GRA), (6, 5.0, NITKA)):                  # listwa po czubkach
            a = 2 * math.pi * (np.arange(6) + .5) / 6; R.siec(np.array([[(x, cz[1] + r * math.cos(q), cz[2] - 14 + dz + r * math.sin(q)) for q in a] for x in np.linspace(-946, 946, 5)]), K(m), zv=True, kat=70, odwroc=True)
        for k in range(9):                                                   # odciągi od żebra do krawędzi szyny
            q = k / 8; i = int((.46 + .5 * q) * n); d = V3(-240 - 560 * q, zn * (470 if zn > 0 else 430), -590); R.rura([d, C[i] - U[i] * ci[i] * .47], 3.6, SAT, 5, (False, False))
    P = np.array(((-150, -1080), (-60, -1250), (60, -1250), (150, -1080), (70, -930), (-70, -930)), float); R.wyciag(P, [GLEBIA, K(NITKA), GLEBIA, TYT, GRA, TYT], -946, 946)       # kil: ciągła belka pod szyną
    for x in (-700, -230, 240, 710): R.pudlo(x, 0, -940, 90, 120, 260, GLEBIA, 10)
    return R.czesc('Wiraż · żebra', 'przeslo')


def tablica(zn=1, n=3):
    """Znak ostrego zakrętu: świecące strzałki po zewnętrznej łuku."""
    for i in range(n):
        for s in (-1, 1): w.beam((i * 130 - 130, 0, 0), (i * 130 - 60, 0, s * 110), 26, w.signal)
    return R.czesc('Wiraż · strzałki', 'przeslo')
