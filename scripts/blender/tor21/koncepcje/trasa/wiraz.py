# WIRAŻ: szyna obwodu z rozjazdu na Akwedukcie przez łuk nad planetą na wielki pas powrotny. Drogę liczy `obwod.py`; tu część
# prosta (X od −946 do 946 jak przęsło) zostaje WYGIĘTA wzdłuż drogi razem z przechyłem i stoi na swoim miejscu. Same bryły: `wiraz_bryly.py`.
import math
import numpy as np
import bpy
from mathutils import Matrix
import szyny
import baza
import obwod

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
