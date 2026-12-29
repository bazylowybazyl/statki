# SCENA STOCZNI: osie ringu (x, b, z) w kilometrach od środka miasta, zero sceny przy kamerze, moduły jako egzemplarze, światła robocze.
import numpy as np
import bpy
from mathutils import Matrix, Vector
import warsztat                                                     # noqa: F401
import bryly as B
import okrety
import tworzywa_w as T
from miara import Miejsce
from miary import S0

norm = B.norm
_siec = B.Bufor.siec


def _siec_dopasowana(self, P, mat, uv=None, odwroc=False):
    """Lista tworzyw na odcinki profilu może być o pozycję dłuższa albo krótsza: nadmiar odpada, brak powtarza ostatnie."""
    m = np.asarray(mat); ile = np.shape(P)[1] - 1
    if m.ndim == 1 and m.size not in (1, ile): m = np.concatenate([m, np.repeat(m[-1:], max(0, ile - m.size))])[:ile]
    _siec(self, P, m, uv, odwroc)


B.Bufor.siec = _siec_dopasowana


class Scena:
    def __init__(self, oko):
        self.oko = np.asarray(oko, float); self.m = Miejsce(S0 + oko[0], oko[1], oko[2]); self.kol = bpy.context.scene.collection; self.mat = T.zestaw(); self.wz, self.ile, self.lampy = {}, {}, 0; self.tn = T.R.tn(); self.trojkaty = {}

    # ── osie ──
    def p(self, q): q = np.asarray(q, float); return self.m(q[..., 0] + S0, q[..., 1], q[..., 2])
    def macierz(self, M):
        """Macierz 4 × 4 w osiach (x, b, z) → scena; bryła stoi stycznie do obręczy w swoim miejscu."""
        M = np.asarray(M, float); return Matrix(self.m.macierz(M[0, 3] + S0, M[1, 3], M[2, 3], M[:3, :3]).tolist())
    def odl(self, q): return float(np.linalg.norm(np.asarray(q, float) - self.oko))

    # ── bryły ──
    def dodaj(self, nazwa, buf, kat=32.0):
        """Bufor w osiach (x, b, z) zgięty po obręczy."""
        if not buf.n: return None
        self.trojkaty[nazwa] = self.trojkaty.get(nazwa, 0) + buf.trojkaty(); o = B.obiekt(nazwa, buf.przesun(self.p), self.mat, kat); self.kol.objects.link(o); return o

    def wzor(self, klucz, f, kat=32.0):
        if klucz not in self.wz: b = f(); self.wz[klucz] = B.obiekt(klucz, b, self.mat, kat).data; self.ile[klucz] = [b.trojkaty(), 0]
        return self.wz[klucz]

    def postaw(self, klucz, f, M, kat=32.0):
        me = self.wzor(klucz, f, kat); self.ile[klucz][1] += 1; o = bpy.data.objects.new(klucz, me); o.matrix_world = self.macierz(M); self.kol.objects.link(o); return o

    def siatka(self, me, M):
        k = me.name; self.ile.setdefault(k, [sum(len(p.vertices) - 2 for p in me.polygons) if len(me.polygons) < 5000 else len(me.polygons), 0])[1] += 1; o = bpy.data.objects.new(me.name, me); o.matrix_world = self.macierz(M); self.kol.objects.link(o); return o

    def z_gry(self, nazwa, M):
        """Element portu z gry (barwa wierzchołka z kodem powierzchni). `modele.czesc` oddaje siatkę już w kilometrach, a macierze tutaj liczą z metrów."""
        import modele
        if nazwa.startswith('statek') and nazwa not in modele._gotowe:                         # kod .52 to lakier, który gra maluje osobno każdemu statkowi
            _, P, N, C, I, t = modele.surowe(nazwa); C = C.copy(); w = np.abs(C[:, 3] - .52) < .01; C[w] = ((.60, .57, .50, .04), (.16, .24, .40, .04), (.62, .60, .56, .04), (.46, .30, .12, .04), (.58, .56, .50, .04))[('38', '62', '96', '150', '220').index(nazwa[7:])]; modele._gotowe[nazwa] = modele.siatka(nazwa, P * .001, N, C, I, t * 0, [self.tn])
        Q = np.array(M, float); Q[:3, :3] *= 1000; return self.siatka(modele.czesc(nazwa, self.tn), Q)

    # ── okręty ──
    def okret(self, nazwa, x, b, z=0.0, kurs=0.0, maska=None, silniki=0.0, swiatla=1.0, bron=True, bez_broni=lambda p, r: False):
        j = okrety.JEDNOSTKA.get(nazwa, .001); k = (nazwa, 'cały' if maska is None else id(maska), silniki, swiatla); M = okrety.rama(x, b, z, kurs, j)
        if k not in self.wz: self.wz[k] = okrety.okret(nazwa, maska, silniki, swiatla)
        self.siatka(self.wz[k], M)
        if bron:
            for f, Q, r in okrety.bron(nazwa, bez_broni): self.siatka(okrety.czesc_glb(f, silniki=.12 if silniki < .1 else silniki), M @ Q)
        return M

    # ── światła: każde stoi przy widocznej lampie ──
    def plama(self, q, kier, moc, bok=.02, bok2=None, barwa=(1.0, .80, .58), kat=np.pi, zasieg=None):
        """Lampa powierzchniowa: q miejsce, kier dokąd świeci, moc [W w skali sceny: luminancja × pole]."""
        l = bpy.data.lights.new('lampa', 'AREA'); l.shape = 'RECTANGLE'; l.size, l.size_y = bok, bok2 or bok; l.energy = moc; l.color = barwa; l.spread = kat; o = bpy.data.objects.new('lampa', l); d = self.p(np.asarray(q, float) + np.asarray(kier, float) * 1e-3) - self.p(q); o.matrix_world = Matrix.Translation(Vector(self.p(q))) @ Vector(d).to_track_quat('-Z', 'Y').to_matrix().to_4x4(); o.visible_camera = False; self.kol.objects.link(o); self.lampy += 1; return o

    def punkt(self, q, moc, r=.004, barwa=(.55, .76, 1.0)):
        l = bpy.data.lights.new('punkt', 'POINT'); l.energy = moc; l.color = barwa; l.shadow_soft_size = r; o = bpy.data.objects.new('punkt', l); o.location = self.p(q); o.visible_camera = False; self.kol.objects.link(o); self.lampy += 1; return o


def luminancja(L, a, b=None):
    """Moc lampy powierzchniowej o bokach a × b, która widziana wprost ma luminancję L (biel w Słońcu ≈ 0,85)."""
    return L * a * (b or a) * np.pi * 4 / 4


# ── Ogólne przepisy brył (układ dowolny) ──
def belka(Bf, P0, P1, w, g, mat, ku=(0, 0, 1.0), w1=None, g1=None, f=.16, konce=True):
    """Belka o ściętych narożach od P0 do P1; `ku`: kierunek wymiaru `g`."""
    P0, P1 = np.asarray(P0, float), np.asarray(P1, float); T_ = norm(P1 - P0); k = np.asarray(ku, float); V = k - T_ * (k @ T_)
    if np.linalg.norm(V) < 1e-6: k = np.array([1.0, .2, 0]); V = k - T_ * (k @ T_)
    V = norm(V); U = np.cross(V, T_); S = lambda a, c: [(-a / 2, -c * (.5 - f)), (-a * (.5 - f), -c / 2), (a * (.5 - f), -c / 2), (a / 2, -c * (.5 - f)), (a / 2, c * (.5 - f)), (a * (.5 - f), c / 2), (-a * (.5 - f), c / 2), (-a / 2, c * (.5 - f))]
    Bf.ksztalt([P0, P1], [U, U], [V, V], np.array([S(w, g), S(w1 or w, g1 or g)]), mat, (mat, mat) if konce else (None, None))


def walec(Bf, P0, P1, r, mat, m=20, kol=0.0, dlk=None, mk=None, r1=None):
    """Walec z zaślepkami; `kol` wysokość kołnierzy na końcach, `dlk` ich długość, `mk` ich tworzywo."""
    P0, P1 = np.asarray(P0, float), np.asarray(P1, float); d = float(np.linalg.norm(P1 - P0)); r1 = r if r1 is None else r1
    if not kol: Bf.toczenie(P0, P1 - P0, [(0, 0), (r, 0), (r1, d), (0, d)], mat, m); return
    k = dlk or r * .35; z = mk if mk is not None else mat; Bf.toczenie(P0, P1 - P0, [(0, 0), (r + kol, 0), (r + kol, k), (r, k), (r1, d - k), (r1 + kol, d - k), (r1 + kol, d), (0, d)], [z, z, z, mat, z, z, z], m)


def tarcza(Bf, obrys, h0, h1, os, mat, brzeg=None, faza=0.0, C=(0, 0, 0)):
    """Płyta z zamkniętego obrysu 2D między h0 i h1; os: (U, V, W) kierunki obrysu i grubości. Wierzch wachlarzem (obrys gwiaździsty wobec środka)."""
    U, V, W = (np.asarray(q, float) for q in os); C = np.asarray(C, float); p = np.asarray(obrys, float); q = lambda s, h: C + s[:, :1] * U + s[:, 1:] * V + h * W; c = p.mean(0); p2 = c + (p - c) * (1 - faza / np.maximum(np.linalg.norm(p - c, axis=1, keepdims=True), 1e-9)); z = lambda A: np.vstack([A, A[:1]]); zn = 1 if h1 > h0 else -1
    Bf.siec(np.stack([z(q(p, h0)), z(q(p, h1 - faza * zn)), z(q(p2, h1))]), mat if brzeg is None else brzeg); Bf.wielokat(q(p2, h1), mat); Bf.wielokat(q(p, h0)[::-1], mat)


def lico(Bf, P, mat):
    """Płaskie lico z dowolnego, także wklęsłego obrysu."""
    from mathutils import Vector
    from mathutils.geometry import tessellate_polygon
    P = np.asarray(P, float); c = P.mean(0); n = norm(np.cross(P - c, np.roll(P, -1, 0) - c).sum(0)); u = norm(np.cross(n, [0, 0, 1.0]) if abs(n[2]) < .9 else np.array([1.0, 0, 0])); v = np.cross(n, u); T_ = np.array(tessellate_polygon([[Vector(q) for q in P]]), int).reshape(-1, 3)
    Bf.P.append(P); Bf.UV.append(np.column_stack([(P - c) @ u, (P - c) @ v])); Bf.F.append(np.column_stack([T_, T_[:, 2]]) + Bf.n); Bf.M.append(np.full(len(T_), mat)); Bf.n += len(P)


def superelipsa(a, b, n=48, w=3.2, x0=0.0, y0=0.0, od=0.0, do=2 * np.pi):
    """Punkty zaokrąglonego prostokąta (superelipsy) o półosiach a, b."""
    t = np.linspace(od, do, n, endpoint=abs(do - od) < 6.28); c, s = np.cos(t), np.sin(t); return np.column_stack([x0 + a * np.sign(c) * np.abs(c) ** (2 / w), y0 + b * np.sign(s) * np.abs(s) ** (2 / w)])


def wyciag(Bf, obrys, os0, os1, mat, konce=(None, None)):
    """Obrys 2D rozciągnięty między dwiema ramkami (C, U, V)."""
    p = np.asarray(obrys, float); z = np.vstack([p, p[:1]]); P = [np.asarray(C, float) + z[:, :1] * np.asarray(U, float) + z[:, 1:] * np.asarray(V, float) for C, U, V in (os0, os1)]; Bf.siec(np.stack(P), mat)
    for k, q in zip(konce, P):
        if k is not None: Bf.wielokat(q[:-1], k)


def barierka(Bf, P, h=.0011, mat=T.ZLOTO_S, r=.00004, skok=.002):
    """Barierka 1,1 m wzdłuż łamanej P (osie, z w górę): poręcz, linka i słupki."""
    P = np.asarray(P, float); Z = np.array([0, 0, 1.0])
    for k in (1.0, .55): Bf.rura(P + Z * h * k, r * (1.3 if k == 1 else .8), mat, 5)
    d = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]); n = max(2, int(d[-1] / skok) + 1)
    for t in np.linspace(0, d[-1], n): q = np.array([np.interp(t, d, P[:, k]) for k in range(3)]); belka(Bf, q, q + Z * h, r * 2, r * 2, mat, (1.0, 0, 0))
