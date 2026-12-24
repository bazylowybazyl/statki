# BUDYNKI MIASTA B · odlew bez Blendera: uruchamia generatory stylu (koncepcje/rozrywka-budynki) na atrapach bpy / baza / mathutils i oddaje
# gotową geometrię w numpy. Ten sam kod buduje więc obrazy w studiu i siatki gry.
#   import odlew;  S = odlew.zbuduj('hotel_perla')  →  dict(poz, nor, kol, ekrany, drzewa, lampy, opis)
# Układ odlewu jak w stylu: +Y lico (ku wodzie i kanałowi), +Z w górę, narożniki trójkątów po trzy, przeciwnie do zegara od zewnątrz.
import importlib
import sys
import types
from pathlib import Path
import numpy as np

TU = Path(__file__).resolve().parent
TOR = TU.parents[1]
REPO = next(p for p in TU.parents if (p / '.git').exists())
STYL = TOR / 'koncepcje/rozrywka-budynki'
sys.dont_write_bytecode = True


class Cos:
    """Atrapa: przyjmuje wszystko i nic nie robi."""
    def __init__(self, **k): self.__dict__.update(k)
    def __getattr__(self, n):
        if n.startswith('__'): raise AttributeError(n)
        return Cos()
    def __call__(self, *a, **k): return Cos()
    def __iter__(self): return iter(())
    def __getitem__(self, i): return self.__dict__.get(i, Cos())
    def __setitem__(self, i, w): self.__dict__[i] = w
    def keys(self): return ()


class Vector(tuple):
    """Tyle z mathutils.Vector, ile używa warsztat (litery, obrysy)."""
    def __new__(cls, q=(0, 0, 0)): return tuple.__new__(cls, (float(a) for a in q))
    x, y, z = (property(lambda s, i=i: s[i]) for i in range(3))
    length = property(lambda s: sum(a * a for a in s) ** .5)
    def __add__(s, o): return Vector(a + b for a, b in zip(s, o))
    def __sub__(s, o): return Vector(a - b for a, b in zip(s, o))
    def __mul__(s, k): return Vector(a * k for a in s)
    __rmul__ = __mul__
    def __truediv__(s, k): return Vector(a / k for a in s)
    def __neg__(s): return s * -1
    def dot(s, o): return sum(a * b for a, b in zip(s, o))
    def cross(s, o): return Vector((s[1] * o[2] - s[2] * o[1], s[2] * o[0] - s[0] * o[2], s[0] * o[1] - s[1] * o[0]))
    def normalized(s): return s / max(s.length, 1e-12)


class Czesc(dict):
    """Część w numpy z tym, czego generatory oczekują od obiektu Blendera: `name` i `data.transform(przesunięcie)`."""
    name = ''
    @property
    def data(self): return self
    def transform(self, M): self['poz'] = (self['poz'] + np.asarray(M, 'f4')).astype('f4')


# ── Podział wielokąta (z otworami) na trójkąty, zamiast mathutils.geometry.tessellate_polygon ──
def podziel(petle):
    """Lista pętli punktów (pierwsza zewnętrzna, dalsze otwory) → trójki indeksów w spisie wszystkich punktów, przeciwnie do zegara w płaszczyźnie pętli."""
    if len(petle[0]) < 3: return np.zeros((0, 3), int)
    P3 = [np.array([tuple(q) for q in p], float) for p in petle]; P3 = [np.column_stack([p, np.zeros((len(p), 3 - p.shape[1]))]) if p.shape[1] < 3 else p for p in P3]; W = np.concatenate(P3)
    a = P3[0]; n = np.cross(a - a.mean(0), np.roll(a, -1, 0) - a.mean(0)).sum(0); k = int(np.abs(n).argmax())
    osie = [(1, 2), (2, 0), (0, 1)][k]; Q = W[:, osie]; pole = lambda I: float((Q[I, 0] * Q[np.roll(I, -1), 1] - Q[np.roll(I, -1), 0] * Q[I, 1]).sum())
    od, L = 0, []
    for p in P3: L.append(np.arange(od, od + len(p))); od += len(p)
    zew = list(L[0] if pole(L[0]) > 0 else L[0][::-1])
    for o in sorted(L[1:], key=lambda I: -Q[I, 0].max()):                      # otwór dołączany mostkiem do najbliższego widocznego punktu
        o = list(o if pole(o) < 0 else o[::-1]); i = int(np.argmax(Q[o, 0])); o = o[i:] + o[:i]; p = Q[o[0]]; d = np.hypot(*(Q[zew] - p).T); w = None
        for j in np.argsort(d):
            q = Q[zew[j]]; A, B = Q[zew], Q[np.roll(zew, -1)]; c = lambda a, b, c_: (b[..., 0] - a[..., 0]) * (c_[..., 1] - a[..., 1]) - (b[..., 1] - a[..., 1]) * (c_[..., 0] - a[..., 0])
            if not ((c(p[None], q[None], A) * c(p[None], q[None], B) < -1e-12) & (c(A, B, p[None]) * c(A, B, q[None]) < -1e-12)).any(): w = int(j); break
        w = int(np.argmin(d)) if w is None else w; zew = zew[:w + 1] + o + [o[0]] + zew[w:]
    T, I, prob = [], zew, 0
    while len(I) > 3:                                                          # obcinanie uszu, za każdym razem najkrótsza przekątna wśród poprawnych
        n = len(I); J = np.array(I); A, B, C = Q[np.roll(J, 1)], Q[J], Q[np.roll(J, -1)]; w = (B[:, 0] - A[:, 0]) * (C[:, 1] - A[:, 1]) - (B[:, 1] - A[:, 1]) * (C[:, 0] - A[:, 0]); d = np.hypot(*(C - A).T); wyp = w > 1e-9; R = Q[J[~wyp]] if (~wyp).any() else np.zeros((0, 2)); zn_ = None
        for i in np.argsort(np.where(wyp, d, 1e18)):
            if not wyp[i]: break
            if len(R):
                f = lambda a, b: (b[0] - a[0]) * (R[:, 1] - a[1]) - (b[1] - a[1]) * (R[:, 0] - a[0]); s = (f(A[i], B[i]) > 1e-9) & (f(B[i], C[i]) > 1e-9) & (f(C[i], A[i]) > 1e-9)
                if s.any(): continue
            zn_ = int(i); break
        if zn_ is None: zn_ = int(np.argmin(np.abs(w)))                        # punkty na jednej prostej: ucho zerowe, odpadnie przy zamykaniu części
        T.append((I[zn_ - 1], I[zn_], I[(zn_ + 1) % n])); I = I[:zn_] + I[zn_ + 1:]
    T.append(tuple(I)); return T


def _atrapy():
    if 'bpy' in sys.modules: return
    bpy, baza, mu, mug, mat, wez, blok, st = (types.ModuleType(n) for n in ('bpy', 'baza', 'mathutils', 'mathutils.geometry', 'materialy', 'wezly', 'blokada', 'statki'))
    bpy.data, bpy.context, bpy.ops, bpy.types = Cos(), Cos(), Cos(), Cos()
    baza.REPO = REPO; baza.siatka = lambda *a, **k: Cos(); baza.material_kodow = lambda *a: None; baza._kolekcja = lambda n: Cos()
    mu.Vector = Vector; mu.Matrix = Cos(Translation=lambda t: tuple(t)); mug.tessellate_polygon = podziel; mu.geometry = mug
    mat.SZKLA = {'szyba': (.471, dict(odcien=(.90, .955, .970))), 'szyba_b': (.472, dict(odcien=(.79, .82, .87))), 'szyba_c': (.473, dict(odcien=(.62, .73, .78))), 'galeria': (.474, dict(odcien=(.88, .95, .94)))}
    mat.material = lambda n: (Cos(), None); wez.W = Cos; wez.Graf = Cos; st.wczytaj = lambda *a, **k: Cos(); st.wymiary = lambda n: (np.zeros(3), np.zeros(3))
    for m in (bpy, baza, mu, mug, mat, wez, blok, st): sys.modules[m.__name__] = m


def srodowisko():
    """Ścieżki i moduły stylu z podmienionym zamknięciem części. → moduł `elementy`."""
    for k in (TOR / 'wspolne', TOR / 'koncepcje/trasa', STYL, *(STYL / q for q in ('kasyna', 'hotele', 'nabrzeze', 'polswiatek')), TU / 'nowe', TU):
        if str(k) not in sys.path: sys.path.insert(0, str(k))
    _atrapy()
    import siatki as R
    if Path(R.__file__).parent.name != 'trasa': raise ImportError('siatki: wczytany zły moduł ' + R.__file__)
    import elementy as E
    if not getattr(R, 'odlew', False):
        R.odlew = True; R.czesc = lambda nazwa, rodzaj=None, **pola: _czesc(R, nazwa)
        E.czesc = lambda nazwa, rodzaj=None, **pola: _czesc(R, nazwa); E.zamknij_ekrany = lambda: _ekrany(E)
    return E


def _czesc(R, nazwa):
    """Bufor stylu → (n, 3) narożników; ten sam podział czworokątów i te same normalne co w Blenderze."""
    R.z_warsztatu()
    if not R.B.v: return Czesc(nazwa=nazwa, poz=np.zeros((0, 3), 'f4'), nor=np.zeros((0, 3), 'f4'), kol=np.zeros((0, 4), 'f4'))
    v, f, c, n0, gr, prog = (np.concatenate(q) for q in (R.B.v, R.B.f, R.B.c, R.B.n, R.B.gr, R.B.prog)); R.B.czysc(); n = R._normalne(v, f, gr, prog, n0); tr = f[:, 3] < 0; q = np.nonzero(~tr)[0]; pv = [v[f[q, i]] for i in range(4)]
    kr = np.linalg.norm(pv[0] - pv[2], axis=1) <= np.linalg.norm(pv[1] - pv[3], axis=1); fi = np.concatenate([np.nonzero(tr)[0], q, q]); ro = np.concatenate([np.tile([0, 1, 2], (int(tr.sum()), 1)), np.where(kr[:, None], [0, 1, 2], [0, 1, 3]), np.where(kr[:, None], [0, 2, 3], [1, 2, 3])])
    p, nn, cc = v[f[fi[:, None], ro]], n[fi[:, None], ro], c[fi[:, None], ro]; ok = np.linalg.norm(np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0]), axis=1) > 1e-3
    return Czesc(nazwa=nazwa, poz=p[ok].reshape(-1, 3).astype('f4'), nor=nn[ok].reshape(-1, 3).astype('f4'), kol=cc[ok].reshape(-1, 4).astype('f4'))


def _ekrany(E):
    W = []
    for e in E.EKRANY:
        f = np.asarray(e['f']); p = np.asarray(e['v'], float)[f]; n = np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0]); n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)
        uv = np.stack([e['uv'][:, 0], 1 - e['uv'][:, 1]], 1)[f]; m = len(f) * 3; W.append(Czesc(nazwa='Ekran · ' + e['nazwa'], ekran=e['nazwa'], wys=e['wys'], plansza=e['plansza'], moc=e['moc'], poz=p.reshape(-1, 3).astype('f4'), nor=np.repeat(n, 3, 0).astype('f4'), uv=uv.reshape(-1, 2).astype('f4'), kol=np.tile(np.array((.010, .013, .018, 0), 'f4'), (m, 1))))
    E.EKRANY.clear(); return W


def rozdziel_drzewa(S):
    """Zdejmuje z części znaczniki i bryły zastępcze drzew. → (część bez zieleni, drzewa n × 10: x, y, z, wysokość, promień, obrót, gatunek, odcień × 3)."""
    import zielen as Z
    k = S['kol'].reshape(-1, 3, 4)[:, 0, 3]; zn = (k > Z.KOD_DRZEWA - .0001) & (k < Z.KOD_DRZEWA + len(Z.GATUNKI) * Z.SKOK_KODU - .0001); out = zn | (np.abs(k - Z.KOD_BRYLY) < .0005) | (np.abs(k - Z.KOD_PODGLADU) < .0005)
    if not out.any(): return S, np.zeros((0, 10), 'f4')
    z = S['poz'].reshape(-1, 3, 3)[zn]; b = z[:, 2] - z[:, 0]; kol = S['kol'].reshape(-1, 3, 4)[zn, 0]; m = np.repeat(~out, 3)
    D = np.column_stack([z[:, 0], z[:, 1, 2] - z[:, 0, 2], np.hypot(b[:, 0], b[:, 1]), np.arctan2(b[:, 1], b[:, 0]), np.round((kol[:, 3] - Z.KOD_DRZEWA) / Z.SKOK_KODU), kol[:, :3] / Z.BARWA_ZNACZNIKA * 2])
    return {**S, **{q: S[q][m] for q in ('poz', 'nor', 'kol')}}, D.astype('f4')


def zlacz(czesci, opis=None, lampy=()):
    B, D, EK = [], [], []
    for o in czesci:
        if 'ekran' in o: EK.append(o); continue
        q, d = rozdziel_drzewa(o); B.append(q); D.append(d)
    return dict(poz=np.concatenate([q['poz'] for q in B]), nor=np.concatenate([q['nor'] for q in B]), kol=np.concatenate([q['kol'] for q in B]), ekrany=EK, drzewa=np.concatenate(D), lampy=list(lampy), opis=opis or {}, czesci=[(q['nazwa'], len(q['poz']) // 3) for q in B])


def zbuduj(nazwa, teren=None, **par):
    """Budynek ze stylu albo z `nowe/`: moduł z OPIS i zbuduj(teren, **par)."""
    E = srodowisko(); E.LAMPY.clear(); E.EKRANY.clear(); E.R.B.czysc(); m = importlib.import_module(nazwa); return zlacz(m.zbuduj(teren=teren or m.OPIS.get('teren', 'taras'), **par), m.OPIS, E.LAMPY)
