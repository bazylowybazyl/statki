# MIASTO ROZRYWKI · bez Blendera: uruchamia moduły bryły (budowle, palma, zapadlisko, zycie) na atrapach bpy / baza i zbiera ich geometrię w numpy.
# Służy kontroli kolizji kolejki i parku (kontrola_ukladu.py) oraz zasłanianiu na szybkich kadrach (rysunek.py).
import hashlib
import sys
import types
from pathlib import Path
import numpy as np
TU = Path(__file__).resolve().parent; REPO = TU.parents[4]; WSP = TU.parents[1] / 'wspolne'; sys.dont_write_bytecode = True
for q in (str(WSP), str(TU)):
    if q not in sys.path: sys.path.insert(0, q)


class Cos:
    """Atrapa: przyjmuje wszystko i nic nie robi."""
    def __init__(self, **k): self.__dict__.update(k)
    def __getattr__(self, n): return Cos() if not n.startswith('__') else (_ for _ in ()).throw(AttributeError(n))
    def __call__(self, *a, **k): return Cos()
    def __setattr__(self, n, w): self.__dict__[n] = w
    def __iter__(self): return iter(())
    def __getitem__(self, i): return Cos()
    def __setitem__(self, i, w): pass
    def __matmul__(self, o): return self
    def __rmatmul__(self, o): return self
    def __bool__(self): return True
    def __mul__(self, o): return self


class Siatka(Cos): pass


OBIEKTY = []                                         # (nazwa, siatka, pozycje sceny albo None, kwaterniony, skale)


def atrapy():
    bpy, baza, mathutils, mat, wez = (types.ModuleType(n) for n in ('bpy', 'baza', 'mathutils', 'materialy', 'wezly'))
    def nowy(nazwa, me): o = Cos(name=nazwa, data=me); (OBIEKTY.append((nazwa, me, None, None, None)) if isinstance(me, Siatka) else None); return o
    bpy.data = Cos(objects=Cos(new=nowy, get=lambda n: None), images=Cos(), meshes=Cos()); bpy.context = Cos(); bpy.types = Cos()
    baza.REPO = REPO; baza.siatka = lambda nazwa, v, idx, atr=(), material=None, plaskie=True: Siatka(nazwa=nazwa, v=np.asarray(v, np.float32), i=np.asarray(idx).ravel().astype(np.int64), c=next((np.asarray(a[2], np.float32) for a in atr if a[0] == 'Color'), None))
    baza._ukryty = lambda nazwa, me: Cos(name=nazwa, data=me); baza._kolekcja = lambda n: Cos(objects=Cos(link=lambda o: None)); baza.material_kodow = lambda *a: None; baza.swiatlo = lambda *a, **k: None; baza._wzor = lambda *a, **k: Cos(data=None); baza.wytnij = lambda *a, **k: None
    baza.instancje = lambda nazwa, wzor, poz, ob, s=None, dane=None, kol=None: OBIEKTY.append((nazwa, wzor.data, np.asarray(poz, float), np.asarray(ob, float), np.ones((len(poz), 3)) if s is None else np.asarray(s, float))) if isinstance(getattr(wzor, 'data', None), Siatka) else None
    mathutils.Matrix = Cos(); mathutils.Vector = lambda *a: Cos(); mat.material = lambda n: (Cos(), None); mat.koncepcyjny = lambda *a: None; wez.W = Cos; wez.Graf = Cos
    st = types.ModuleType('statki'); st.wczytaj = lambda *a, **k: Cos(name='statek', data=None)
    for m in (bpy, baza, mathutils, mat, wez, st): sys.modules[m.__name__] = m


def zbuduj(bez=('zieleń', 'plaże', 'ruch', 'wodospady', 'ściana', 'marina')):
    """→ lista (nazwa, wierzchołki trójkątów świata (n, 3, 3) w układzie planu x, g, h, barwy (n, 4)). Bez drzew i statków."""
    if 'bpy' not in sys.modules: atrapy()
    import przyroda as P, palma, zapadlisko, budowle, zycie
    OBIEKTY.clear()
    for n, f in (('mury', palma.mury), ('pień', palma.pien), ('ściany', zapadlisko.sciany), ('szyba', zapadlisko.szyba), ('kurtyna', zapadlisko.kurtyna), ('półki', zapadlisko.polki), ('port', zapadlisko.port), ('mur', zapadlisko.mur_ujscia), ('koło', budowle.kolo), ('most', budowle.most), ('przystań', budowle.przystan), ('jedyne', zycie.jedyne), ('na palmie', zycie.na_palmie), ('wybrzeża', zycie.wybrzeza), ('plaże', zycie.plaze), ('marina', zycie.marina), ('ruch', zycie.ruch), ('wodospady', zycie.wodospady), ('ściana', zycie.sciana), ('zieleń', zycie.zielen)):
        if n in bez: continue
        try: f()
        except Exception as e: print(f'  pominięte „{n}”: {type(e).__name__} {e}')
    W = []; plan = lambda q: np.stack(P.ze_sceny(q), -1)
    for nazwa, me, poz, ob, sk in OBIEKTY:
        v = me.v.astype(float); c = me.c
        if poz is None: W.append((nazwa, plan(v)[me.i].reshape(-1, 3, 3).astype(np.float32), None if c is None else (c[::3] if len(c) == len(me.i) else c[me.i[::3]]))); continue
        a = 2 * np.arctan2(ob[:, 3], ob[:, 0])
        for p, k, s in zip(poz, a, sk): q = v * s; r = np.column_stack([q[:, 0] * np.cos(k) - q[:, 1] * np.sin(k), q[:, 0] * np.sin(k) + q[:, 1] * np.cos(k), q[:, 2]]) + p; W.append((nazwa, plan(r)[me.i].reshape(-1, 3, 3).astype(np.float32), None if c is None else (c[::3] if len(c) == len(me.i) else c[me.i[::3]])))
    return W


def chmura(T, krok=8.0):
    """Punkty na trójkątach co ok. `krok` metrów (n, 3) i numer trójkąta."""
    a, b, c = T[:, 0], T[:, 1], T[:, 2]; m = np.maximum(np.linalg.norm(b - a, axis=1), np.maximum(np.linalg.norm(c - a, axis=1), np.linalg.norm(c - b, axis=1))); n = np.clip(np.ceil(m / krok), 1, 400).astype(int); O, N = [], []; nr = np.arange(len(T))
    for k in np.unique(n):
        q = n == k; i, j = np.meshgrid(np.arange(k), np.arange(k)); z = i + j < k; u, w = ((i[z] + 1 / 3) / k).astype(np.float32), ((j[z] + 1 / 3) / k).astype(np.float32); A, B, C = a[q], b[q], c[q]; O.append((A[:, None] + u[None, :, None] * (B - A)[:, None] + w[None, :, None] * (C - A)[:, None]).reshape(-1, 3)); N.append(np.repeat(nr[q], len(u)))
    return np.concatenate(O).astype(np.float32), np.concatenate(N)


ROB = REPO / '.tmp/miasto-rozrywki/atrakcje/calosc/robocze'
ODLEWY = ''.join(f'{p.name}{p.stat().st_size}' for p in sorted((REPO / '.tmp/miasto-rozrywki/projekt/wzory').glob('*.npz')) if not p.name.startswith('pasazer'))
SKROT = hashlib.sha1(b''.join((TU / n).read_bytes() for n in ('uklad.py', 'palma.py', 'zycie.py', 'budowle.py', 'zapadlisko.py')) + ODLEWY.encode()).hexdigest()[:8]      # zmiana bryły albo odlewu budynku = nowe punkty
_K = None
def klocki():
    """Miasto jako punkty co 8 m: dict(p = (n, 3) x, g, h; c = barwa uint8 (n, 4), kanał 3 = świeci; o = numer obiektu; nazwy). Liczone raz, trzymane na dysku."""
    global _K
    if _K is None:
        plik = ROB / f'klocki-{SKROT}.npz'
        if not plik.exists():
            [q.unlink() for q in ROB.glob('klocki-*.npz')]; [q.unlink() for q in ROB.glob('glebia-*.npy')]
            W = zbuduj(); nazwy = sorted({q[0] for q in W}); nr = {n: i for i, n in enumerate(nazwy)}; K, C, O = [], [], []
            for n, T, c in W:
                P_, j = chmura(T, 8.0); k = np.floor(P_ / 8.0).astype(np.int32); q = (k[:, 0].astype(np.int64) + 4096) << 40 | (k[:, 1].astype(np.int64) + 4096) << 20 | (k[:, 2].astype(np.int64) + 4096); _, ix = np.unique(q, return_index=True); b = np.full((len(ix), 4), .5, np.float32) if c is None else np.nan_to_num(c[j[ix]]); K.append(P_[ix].astype(np.float32)); C.append(np.column_stack([np.clip(b[:, :3], 0, 1) ** .5 * 255, np.where(b[:, 3] > .78, 255, np.where(b[:, 3] > .3, 120, 0))]).astype(np.uint8)); O.append(np.full(len(ix), nr[n], np.int16))
            ROB.mkdir(parents=True, exist_ok=True); np.savez(plik, p=np.concatenate(K), c=np.concatenate(C), o=np.concatenate(O), nazwy=np.array(nazwy))
        z = np.load(plik); _K = {k: z[k] for k in z.files}
    return _K


# ── Kontrola skrajni ──
class Siec:
    """Punkty miasta w sześcianach 96 m: szybkie pytanie o sąsiedztwo toru."""
    B = 96.0
    def __init__(self, p):
        k = np.floor(p / self.B).astype(np.int64) + 512; q = k[:, 0] << 40 | k[:, 1] << 20 | k[:, 2]; self.kol = np.argsort(q, kind='stable'); q = q[self.kol]; u, i = np.unique(q, return_index=True); self.d = dict(zip(u.tolist(), zip(i.tolist(), np.append(i[1:], len(q)).tolist())))
    def blisko(self, s, r):
        a, b = (np.floor((s + z * r) / self.B).astype(int) + 512 for z in (-1, 1)); L = [self.kol[slice(*self.d[k])] for i in range(a[0], b[0] + 1) for j in range(a[1], b[1] + 1) for l in range(a[2], b[2] + 1) if (k := i << 40 | j << 20 | l) in self.d]; return np.concatenate(L) if L else np.zeros(0, int)


_S = None
def kolizje(P, T, U, R, bok, dol, gora, zapas=12.0, pomin=()):
    """Punkty miasta i grunt w skrajni toru (bok, dol … gora względem osi) powiększonej o `zapas`. → [(nr próbki, nazwa, ile, najmniejszy prześwit)]."""
    global _S
    import mapy
    K = klocki()
    if _S is None: _S = Siec(K['p'])
    zle = np.isin(K['nazwy'], [n for n in K['nazwy'] if any(n.startswith(q) for q in pomin)]); W = []; r = max(bok, -dol, gora) + zapas + 8
    for i in range(len(P)):
        j = _S.blisko(P[i], r)
        if len(j):
            d = K['p'][j] - P[i]; a, b, c = d @ T[i], d @ R[i], d @ U[i]; od = np.maximum(np.maximum(np.abs(b) - bok, np.maximum(dol - c, c - gora)), np.abs(a) - 8); m = (od < zapas) & ~zle[K['o'][j]]
            if m.any():
                for o in np.unique(K['o'][j][m]): q = m & (K['o'][j] == o); W.append((i, str(K['nazwy'][o]), int(q.sum()), float(od[q].min())))
        rogi = P[i] + np.array([x * R[i] + y * U[i] for x in (-bok, 0, bok) for y in (dol, gora)]); hg = mapy.czytaj('H', rogi[:, 0], rogi[:, 1], False); z = float((rogi[:, 2] - hg).min())
        if z < zapas * .3: W.append((i, 'GRUNT', 1, z))
    return W


if __name__ == '__main__':
    import time
    sys.stdout.reconfigure(encoding='utf-8'); t = time.time(); K = klocki(); print(len(K['p']) / 1e6, 'mln punktów,', K['p'].nbytes / 1e6, 'MB,', len(K['nazwy']), 'rodzajów,', round(time.time() - t), 's')
