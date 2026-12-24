# SCENA BAZOWA TORU 21: miasto z gry jako instancje, planeta, Słońce, Atlas i kadry. Opis użycia: CZYTAJ.md obok.
#   import baza;  baza.zbuduj('koniec_a')            # miejsce: koniec_a | odkryty | czolo_b | centrum
# Dane: eksport_bazy.mjs (Node, moduły gry) → .tmp/blender/tor21/baza. Jednostka sceny: 1 = 1 metr.
import json
import math
import os
import subprocess
import sys
import time
from pathlib import Path
import numpy as np
import bpy
from mathutils import Matrix, Vector

TU = Path(__file__).resolve().parent
if str(TU) not in sys.path: sys.path.insert(0, str(TU))
import materialy as M
import planeta
import trasa
from trasa import (os_lotu, kamera_gry, z_punktu, widok, punkt, rama, WIDOKI, MIEJSCA, KROK, OKRES, R_RINGU, R_PLANETY,
                   KM_A, KM_B, KM_KORONY, KM_ZEJSCIA, KM_RAMPY, X_RAMPY, SKRAJNIA, SKRAJNIA_PASA, PASY, PLATFORMY, BOK_TORU, X_STYKU,
                   Z_TUNELU, WIDOKI_DODATKOWE)

# Repo po `.git`, więc skrypty działają też z kopii roboczej; TOR21_WYNIKI i TOR21_DANE przestawiają katalogi na czas prób.
REPO = next(p for p in TU.parents if (p / '.git').exists())
WYNIKI = (REPO / os.environ.get('TOR21_WYNIKI', '.tmp/blender/tor21')).resolve()
DANE = (REPO / os.environ.get('TOR21_DANE', '.tmp/blender/tor21/baza')).resolve()
if 'TOR21_DANE' not in os.environ and not DANE.exists():     # worktree: dane eksportu (kilka GB) leżą w głównym folderze
    from blokada import wspolne_repo
    DANE = wspolne_repo() / '.tmp/blender/tor21/baza'
WSPOLNE = DANE / 'wspolne'
PRZESLA = ('Brama', 'PasDna', 'Pylon', 'Pasaz', 'Pochylnia', 'Chlodnia', 'Portal', 'Odprawa', 'Przelot', 'Hala', 'Zatoka', 'Kil',
           'Warsztat', 'Zasilanie', 'RingStocznia')


class _Stan:
    def __init__(self):
        self.miejsce = None; self.opis = None; self.partie = {}; self.siatki = {}; self.pudla = []; self.stale = 0; self.zywe = None
        self.krawedz = 0                                     # −1: miasto po stronie x < 0, 1: po stronie x > 0, 0: bez krawędzi
        self.znikle = []                                     # budowle usunięte przy krawędzi: (punkt, osie 3 × 3, dół, góra bryły)
        self.ped = False                                     # render z ped=1: koncepcja może zbudować to, co ma się zlać w smugę
        self.kadr = None                                     # (opis kadru, nazwa) renderowanego widoku; None w kontroli
        self.uwagi = []                                      # (tekst, czy błąd) — `uwaga()`


S = _Stan()


# ── Wczytanie eksportu ──
def _node(*a):
    subprocess.run(['node', *map(str, a)], cwd=REPO, check=True)


class _Plik:
    """Wspólny odczyt „opis JSON + bajty”."""
    def __init__(self, js, binarny):
        self.o = json.loads(Path(js).read_text(encoding='utf-8'))
        self.b = np.memmap(binarny, np.uint8, 'r') if Path(binarny).stat().st_size else np.zeros(0, np.uint8)

    def tab(self, a, k=1):
        t = np.frombuffer(self.b[a['od']:a['od'] + 4 * a['ile']].tobytes(), '<f4' if a['typ'] == 'f4' else '<u4')
        return t.reshape(-1, k) if k > 1 else t


_modele = None
def modele():
    global _modele
    if _modele is None:
        if not (WSPOLNE / 'modele.json').exists(): _node(TU / 'eksport_bazy.mjs', '--cel', DANE)
        _modele = _Plik(WSPOLNE / 'modele.json', WSPOLNE / 'modele.bin')
    return _modele


def _dane_miejsca(miejsce):
    kat = DANE / 'miejsca' / miejsce
    if not (kat / 'opis.json').exists(): _node(TU / 'eksport_bazy.mjs', '--miejsce', miejsce, '--cel', DANE)
    return _Plik(kat / 'opis.json', kat / 'dane.bin')


# ── Siatki ──
def siatka(nazwa, wierz, idx, atrybuty=(), material=None, plaskie=True):
    """Siatka trójkątna z tablic numpy. `atrybuty`: (nazwa, typ Blendera, tablica n × k)."""
    me = bpy.data.meshes.new(nazwa)
    n, t = len(wierz), len(idx) // 3
    me.vertices.add(n); me.vertices.foreach_set('co', np.asarray(wierz, np.float32).ravel())
    me.loops.add(3 * t); me.loops.foreach_set('vertex_index', np.asarray(idx, np.int32).ravel())
    me.polygons.add(t); me.polygons.foreach_set('loop_start', np.arange(0, 3 * t, 3, dtype=np.int32))
    for naz, typ, tab in atrybuty:
        a = me.attributes.new(naz, typ, 'POINT')
        pole = {'FLOAT_COLOR': 'color', 'FLOAT_VECTOR': 'vector', 'FLOAT2': 'vector', 'QUATERNION': 'value'}.get(typ, 'value')
        a.data.foreach_set(pole, np.asarray(tab, np.float32).ravel())
    me.update(calc_edges=False)
    if plaskie: me.shade_flat()
    if material:
        me.materials.append(material)
        if material.name.startswith('TN Koncepcja'): _szyby(me, idx, next((t for n_, _, t in atrybuty if n_ == 'Color'), None))
    return me


def _szyby(me, idx, kol):
    """Trójkąty o barwie szyby (kody `materialy.SZKLA`, w warsztacie `w.szyba` …) dostają osobny materiał szkła, jak w grze."""
    if kol is None: return
    a = np.asarray(kol, np.float32)[:, 3][np.asarray(idx).reshape(-1, 3)[:, 0]]; nr = np.zeros(len(a), np.int32)
    for nazwa, (kod, _) in M.SZKLA.items():
        t = np.abs(a - kod) < 3e-4
        if t.any(): nr[t] = len(me.materials); me.materials.append(M.szklo(nazwa))
    if nr.any(): me.polygons.foreach_set('material_index', nr); me.update()


def _dopelnij(t, k):
    return np.concatenate([t, np.zeros((len(t), k - t.shape[1]), np.float32)], 1) if t.shape[1] < k else t


def _siatka_modelu(nazwa, mat):
    p = modele(); m = p.o['modele'][nazwa]
    poz, idx = p.tab(m['poz'], 3).copy(), p.tab(m['idx'])
    if nazwa == 'Zieleńce':                                                   # wzór wierzchołka z `oprawy21.js`
        x, y = poz[:, 0].copy(), poz[:, 1].copy()
        poz[:, 0] = x * .66 + ((x >= 0) - .5) * .68; poz[:, 1] = y * .92; poz[:, 2] += 1.09
    atr = []
    if 'kol' in m: atr.append(('Color', 'FLOAT_COLOR', p.tab(m['kol'], 4)))
    if 'rodzaj' in m: atr.append(('rodzaj', 'FLOAT', p.tab(m['rodzaj'])))
    me = siatka(nazwa, poz, idx, atr, mat, plaskie=not nazwa.startswith('Drzewo'))
    if 'uv' in m:
        uv = me.uv_layers.new(name='UVMap')
        uv.uv.foreach_set('vector', p.tab(m['uv'], 2)[idx].ravel())
    if nazwa.startswith('Drzewo'): me.shade_smooth()
    return me


# ── Instancje: jeden obiekt z punktami na model, wspólny układ węzłów geometrii ──
def _wezly_instancji():
    ng = bpy.data.node_groups.get('TOR21 Instancje')
    if ng: return ng
    ng = bpy.data.node_groups.new('TOR21 Instancje', 'GeometryNodeTree')
    ng.interface.new_socket('Geometria', in_out='INPUT', socket_type='NodeSocketGeometry')
    ng.interface.new_socket('Wzór', in_out='INPUT', socket_type='NodeSocketObject')
    ng.interface.new_socket('Geometria', in_out='OUTPUT', socket_type='NodeSocketGeometry')
    n = ng.nodes
    we, wy = n.new('NodeGroupInput'), n.new('NodeGroupOutput')
    inst, info = n.new('GeometryNodeInstanceOnPoints'), n.new('GeometryNodeObjectInfo')
    info.inputs['As Instance'].default_value = True
    ob, sk = n.new('GeometryNodeInputNamedAttribute'), n.new('GeometryNodeInputNamedAttribute')
    ob.data_type, sk.data_type = 'QUATERNION', 'FLOAT_VECTOR'
    ob.inputs[0].default_value, sk.inputs[0].default_value = 'obrot', 'skala'
    l = ng.links.new
    l(we.outputs[0], inst.inputs['Points']); l(we.outputs[1], info.inputs[0]); l(info.outputs['Geometry'], inst.inputs['Instance'])
    l(ob.outputs[0], inst.inputs['Rotation']); l(sk.outputs[0], inst.inputs['Scale']); l(inst.outputs[0], wy.inputs[0])
    return ng


def _kwaterniony(x, z):
    """Osie X i Z (n × 3) → kwaterniony (w, x, y, z)."""
    x = x / np.linalg.norm(x, axis=1, keepdims=True); z = z / np.linalg.norm(z, axis=1, keepdims=True)
    y = np.cross(z, x)
    m00, m10, m20, m01, m11, m21, m02, m12, m22 = *x.T, *y.T, *z.T
    q = np.stack([1 + m00 + m11 + m22, 1 + m00 - m11 - m22, 1 - m00 + m11 - m22, 1 - m00 - m11 + m22], 1)
    k = q.argmax(1); w = np.sqrt(np.maximum(q[np.arange(len(q)), k], 1e-12)) * 2
    o = np.empty((len(q), 4), np.float32)
    for i, wz in enumerate((lambda: (w / 4, (m21 - m12) / w, (m02 - m20) / w, (m10 - m01) / w),
                            lambda: ((m21 - m12) / w, w / 4, (m01 + m10) / w, (m02 + m20) / w),
                            lambda: ((m02 - m20) / w, (m01 + m10) / w, w / 4, (m12 + m21) / w),
                            lambda: ((m10 - m01) / w, (m02 + m20) / w, (m12 + m21) / w, w / 4))):
        s = k == i
        if s.any(): o[s] = np.stack(wz(), 1)[s]
    return o


def instancje(nazwa, wzor, poz, obrot, skala=None, dane=None, kolekcja=None):
    """Instancje obiektu `wzor` w punktach. poz n × 3, obrot n × 4 (w, x, y, z), skala n × 3, dane n × 3 (atrybut „dane”
    egzemplarza dla shadera). Wzór zostaje w scenie ukryty."""
    n = len(poz)
    me = bpy.data.meshes.new(nazwa + ' · punkty')
    me.vertices.add(n); me.vertices.foreach_set('co', np.asarray(poz, np.float32).ravel())
    for naz, typ, tab, pole in (('obrot', 'QUATERNION', obrot, 'value'), ('skala', 'FLOAT_VECTOR', np.ones((n, 3)) if skala is None else skala, 'vector'),
                                ('dane', 'FLOAT_VECTOR', np.zeros((n, 3)) if dane is None else dane, 'vector')):
        me.attributes.new(naz, typ, 'POINT').data.foreach_set(pole, np.asarray(tab, np.float32).ravel())
    o = bpy.data.objects.new(nazwa, me)
    (kolekcja or bpy.context.scene.collection).objects.link(o)
    mod = o.modifiers.new('Instancje', 'NODES'); mod.node_group = _wezly_instancji()
    ident = next(i.identifier for i in mod.node_group.interface.items_tree if i.name == 'Wzór')
    getattr(mod.properties.inputs, ident).value = wzor
    return o


def _kolekcja(nazwa):
    k = bpy.data.collections.get(nazwa)
    if not k:
        k = bpy.data.collections.new(nazwa); bpy.context.scene.collection.children.link(k)
    return k


def _ukryty(nazwa, me):
    o = bpy.data.objects.new(nazwa, me)
    _kolekcja('Wzory').objects.link(o)
    o.hide_render = o.hide_viewport = False
    return o


# ── Krawędź miasta: płaszczyzna promienia x = 0 (w układzie miejsca dokładnie X = 0) ──
def _przytnij(poz, idx, odl, atrybuty=()):
    """Trójkąty (n × 3 indeksy) po stronie `odl` ≥ 0 z równym cięciem; atrybuty wierzchołków idą liniowo."""
    w = odl[idx] >= 0; ile = w.sum(1)
    calosc, tabl = idx[ile == 3], [np.asarray(poz, np.float64), *[np.asarray(a, np.float64) for a in atrybuty]]
    nowe, sciany, n = [[] for _ in tabl], [calosc], len(poz)
    for k in (1, 2):                                                          # jeden albo dwa wierzchołki w środku
        t, m = idx[ile == k], w[ile == k]
        if not len(t): continue
        r = np.arange(len(t)); i = (m if k == 1 else ~m).argmax(1)            # wierzchołek, który jest sam po swojej stronie
        a, b, c = t[r, i], t[r, (i + 1) % 3], t[r, (i + 2) % 3]
        u, v = odl[a] / (odl[a] - odl[b]), odl[a] / (odl[a] - odl[c])
        for lista, q in zip(nowe, tabl):
            f = lambda x: x.reshape(-1, *[1] * (q.ndim - 1))
            lista += [q[a] + (q[b] - q[a]) * f(u), q[a] + (q[c] - q[a]) * f(v)]
        ab, ac = n + r, n + len(t) + r; n += 2 * len(t)
        sciany += [np.stack([a, ab, ac], 1)] if k == 1 else [np.stack([ab, b, c], 1), np.stack([ab, c, ac], 1)]
    idx = np.concatenate(sciany)
    uz, idx = np.unique(idx, return_inverse=True)
    return idx.reshape(-1, 3), [np.concatenate([q, *l])[uz].astype(np.float32) for q, l in zip(tabl, nowe)]


def _krawedz_instancji(nazwa, rodz, w, poz, rek, sk, pr, kolekcja):
    """Co z listy zostaje przy krawędzi miasta (maska). Dom, wieża, skwer, drzewo, pojazd albo statek, którego obrys
    przecina krawędź, znika w całości; część kadłuba (przęsło, żebro) dostaje osobną, równo uciętą siatkę."""
    zn = S.krawedz; x = poz[:, 0] * zn; zostaje = x - pr >= 0
    for i in np.nonzero(~zostaje & (x + pr > 0))[0]:
        X = rek[i, 4:7] / np.linalg.norm(rek[i, 4:7]); Z = rek[i, 8:11] / np.linalg.norm(rek[i, 8:11]); Y = np.cross(Z, X)
        lo, hi = w.min(0) * sk[i], w.max(0) * sk[i]; os = np.array([X[0], Y[0], Z[0]]) * zn
        daleko = x[i] + np.minimum(os * lo, os * hi).sum(); blisko = x[i] + np.maximum(os * lo, os * hi).sum()
        if daleko >= -.05: zostaje[i] = True
        elif blisko > .05 and rodz == 'sztywne' and not nazwa.startswith('ruch:'):
            p = modele(); m = p.o['modele'][nazwa]; odl = (w * sk[i]) @ os + x[i]
            idx, (v, *kol) = _przytnij(w, p.tab(m['idx']).reshape(-1, 3).astype(np.int64), odl, [p.tab(m['kol'], 4)] if 'kol' in m else [])
            if not len(idx): continue
            me = siatka(nazwa + ' · krawędź', v, idx.ravel(), [('Color', 'FLOAT_COLOR', kol[0])] if kol else [], _rodzina(nazwa)[1]())
            o = bpy.data.objects.new(nazwa + ' · krawędź', me); kolekcja.objects.link(o)
            o.matrix_world = Matrix.LocRotScale(Vector(poz[i]), Matrix((X, Y, Z)).transposed().to_quaternion(), Vector(sk[i]))
    return zostaje


def _bryly(nazwa, r):
    """Pudła egzemplarzy z listy: (punkty n × 3, osie n × 3 × 3 w wierszach X, Y, Z, dół n × 3, góra n × 3) w metrach."""
    poz, _, sk, _ = _rozklad(_rodzina(nazwa)[0], r); w = modele().tab(modele().o['modele'][nazwa]['poz'], 3)
    X, Z = (r[:, k:k + 3] / np.linalg.norm(r[:, k:k + 3], axis=1, keepdims=True) for k in (4, 8))
    return poz, np.stack([X, np.cross(Z, X), Z], 1), w.min(0) * sk, w.max(0) * sk


def _na_zniklych(poz):
    """Maska punktów, które stoją w obrysie budowli usuniętej przy krawędzi, wyżej niż 3 m nad jej podstawą (tarasy, dach).
    To, co rośnie na gruncie działki, zostaje."""
    m = np.zeros(len(poz), bool)
    for p, osie, lo, hi in S.znikle:
        l = (poz - p) @ osie.T
        m |= ((l[:, :2] > lo[:2] - 1) & (l[:, :2] < hi[:2] + 1)).all(1) & (l[:, 2] > 3) & (l[:, 2] < hi[2] + 30)
    return m


def _uprzatnij_krawedz(partie):
    """Listy miasta bez tego, co znika przy krawędzi. Budowla, której obrys przecina krawędź, znika razem z częściami
    o tym samym punkcie wstawienia (ogród i jego szkło, loggia i bulwar z jezdnią) i ze wszystkim, co stoi na jej tarasach
    i dachu: drzewami, zieleńcami, latarniami, pawilonami. Pojedyncze drzewo albo latarnię na krawędzi usuwa `_wstaw`."""
    S.znikle = []
    if not S.krawedz: return partie
    budowle = [n for n, r in partie.items() if len(r) and _rodzina(n)[0] in ('dom', 'budynek')]
    bryly = {n: _bryly(n, partie[n]) for n in budowle}; znika = {}
    for n, (poz, osie, lo, hi) in bryly.items():
        k = osie[:, :, 0] * S.krawedz; znika[n] = poz[:, 0] * S.krawedz + np.minimum(k * lo, k * hi).sum(1) < -.05
    policzone = {n: np.zeros(len(partie[n]), bool) for n in budowle}
    while True:                                              # usunięta budowla może zabrać kolejną, stojącą na jej tarasie
        nowe = [(n, i) for n in budowle for i in np.nonzero(znika[n] & ~policzone[n])[0]]
        if not nowe: break
        for n, i in nowe: policzone[n][i] = True; S.znikle.append(tuple(q[i] for q in bryly[n]))
        punkty = np.array([q[0] for q in S.znikle[-len(nowe):]])
        for n in budowle:
            poz = bryly[n][0]; blisko = np.nonzero(np.abs(poz[:, 0]) < 4000)[0]
            if len(blisko): znika[n][blisko] |= (np.abs(poz[blisko, None] - punkty[None]).max(2) < .5).any(1) | _na_zniklych(poz[blisko])
    return {n: r[~znika[n]] if n in znika else r if _rodzina(n)[0] == 'sztywne' else r[~_na_zniklych(r[:, :3])] for n, r in partie.items()}


# ── Rodziny modeli: materiał, skala i dane egzemplarza ──
def _rodzina(nazwa):
    if nazwa.startswith('TN2-'): return 'dom', lambda: M.domy(WSPOLNE)
    if nazwa.startswith('Drzewo'): return 'drzewo', M.drzewa
    if nazwa == 'Zieleńce': return 'zieleniec', M.zielence
    if nazwa == 'Latarnie': return 'latarnia', M.latarnie
    if nazwa == 'Auta': return 'auto', M.auta
    if nazwa.endswith('-Szklo'): return 'budynek', M.szklo_galerii
    if nazwa.startswith('ruch:'): return 'sztywne', lambda: M.statki(WSPOLNE)
    if nazwa.split('-')[0].split(':')[0] in PRZESLA: return 'sztywne', lambda: M.przesla(WSPOLNE)
    return 'budynek', lambda: M.wieze(WSPOLNE)


def _rozklad(rodz, r):
    """Zapis gry (16 liczb) → pozycja, obrót, skala, dane egzemplarza."""
    v, w, h = r[:, 3], r[:, 7], r[:, 11]
    n = len(r); skala, dane = np.ones((n, 3), np.float32), np.zeros((n, 3), np.float32)
    if rodz == 'dom':
        ziarno = np.modf(h)[0]
        dane[:] = np.stack([ziarno, (np.floor(h) > 0) * .7, w], 1)
    elif rodz == 'budynek':
        skala[:] = np.stack([np.maximum(.03, w), np.maximum(.03, h), np.where(v > .01, v, 1)], 1)
        dane[:, 0] = np.minimum(v, 0)
    elif rodz == 'drzewo':
        skala[:] = np.stack([w, .92 * w, h], 1); dane[:, 0] = np.where(v < 0, 1.5, 0) + np.modf(np.abs(v) / 32 * 7.3)[0] * .999
    elif rodz == 'zieleniec':
        skala[:] = np.stack([w, h, np.ones(n)], 1); dane[:, 0] = v
    elif rodz == 'latarnia':
        skala[:] = v[:, None]
    elif rodz == 'auto':
        skala[:, 0] = v; dane[:, 1] = w
    return r[:, :3], _kwaterniony(r[:, 4:7], r[:, 8:11]), skala, dane


def _wzor(nazwa, ciety=False):
    klucz = 'Wzór ' + nazwa + (' [cięty]' if ciety else '')
    o = bpy.data.objects.get(klucz)
    if o: return o
    fabryka = _rodzina(nazwa)[1]
    baz = bpy.data.objects.get('Wzór ' + nazwa)
    if ciety and baz:
        me = baz.data.copy(); me.materials[0] = M.ciety(fabryka)
    else:
        me = _siatka_modelu(nazwa, M.ciety(fabryka) if ciety else fabryka())
    return _ukryty(klucz, me)


def _wstaw(nazwa, rek, kolekcja, koncowka=''):
    """Lista instancji jednego modelu; przy wycięciach: całe w środku znikają, przecięte dostają materiał cięty."""
    if not len(rek): return
    rodz = _rodzina(nazwa)[0]
    poz, ob, sk, da = _rozklad(rodz, rek)
    p = modele().o['modele'][nazwa]; w = modele().tab(p['poz'], 3)
    zas = np.abs(w).max(0)
    pr = np.linalg.norm(zas * sk, axis=1)                                     # promień kuli obejmującej (od punktu wstawienia)
    if S.krawedz:
        q = _krawedz_instancji(nazwa, rodz, w, poz, rek, sk, pr, kolekcja)
        if not q.any(): return
        poz, ob, sk, da, pr, rek = poz[q], ob[q], sk[q], da[q], pr[q], rek[q]
    x, y = poz[:, 0], poz[:, 1] + poz[:, 0] ** 2 / (2 * R_RINGU)
    znika, tnie = np.zeros(len(poz), bool), np.zeros(len(poz), bool)
    for x0, x1, y0, y1, za0, zb0, za1, zb1 in S.pudla:
        blisko = (x + pr > x0) & (x - pr < x1) & (y + pr > y0) & (y - pr < y1) & (poz[:, 2] + pr > min(za0, za1)) & (poz[:, 2] - pr < max(zb0, zb1))
        for i in np.nonzero(blisko)[0]:                                       # dokładnie: osiem naroży pudła modelu
            X = rek[i, 4:7] / np.linalg.norm(rek[i, 4:7]); Z = rek[i, 8:11] / np.linalg.norm(rek[i, 8:11])
            lo, hi = w.min(0) * sk[i], w.max(0) * sk[i]
            nar = np.array([[lo[0] if a & 1 else hi[0], lo[1] if a & 2 else hi[1], lo[2] if a & 4 else hi[2]] for a in range(8)])
            q = poz[i] + nar[:, :1] * X + nar[:, 1:2] * np.cross(Z, X) + nar[:, 2:] * Z
            q[:, 1] += q[:, 0] ** 2 / (2 * R_RINGU)
            if q[:, 0].max() <= x0 or q[:, 0].min() >= x1 or q[:, 1].max() <= y0 or q[:, 1].min() >= y1: continue
            t = np.clip((q[:, 0] - x0) / max(1, x1 - x0), 0, 1); dol, gora = za0 + t * (za1 - za0), zb0 + t * (zb1 - zb0)
            if q[:, 2].max() <= dol.min() or q[:, 2].min() >= gora.max(): continue
            wsr = (q[:, 0] >= x0) & (q[:, 0] <= x1) & (q[:, 1] >= y0) & (q[:, 1] <= y1) & (q[:, 2] >= dol) & (q[:, 2] <= gora)
            if wsr.all(): znika[i] = True
            else: tnie[i] = True
    tnie &= ~znika
    for maska, c in ((~znika & ~tnie, False), (tnie, True)):
        if maska.any():
            instancje(nazwa + koncowka + (' [cięte]' if c else ''), _wzor(nazwa, c), poz[maska], ob[maska], sk[maska], da[maska], kolekcja)


_ZAMIENNIK = {}
def _nazwa_modelu(n):
    """Daleki poziom modelu zastępuje pełny (instancje są w Cycles tanie), jeśli gra ma pełny."""
    if n not in _ZAMIENNIK:
        k = n.removesuffix('-LOD').removesuffix('-M')
        _ZAMIENNIK[n] = k if k in modele().o['modele'] else n
    return _ZAMIENNIK[n]


def _zbierz(plik, partie):
    wyn = {}
    for nazwa, a in partie.items():
        r = plik.tab(a, 16)
        if nazwa == 'Drzewa':
            wariant = (np.abs(r[:, 0] * 7.13 + r[:, 1] * 3.71).astype(np.int64)) % 8
            for i in range(8): wyn.setdefault(f'Drzewo-B-{i}', []).append(r[wariant == i])
        else:
            wyn.setdefault(_nazwa_modelu(nazwa), []).append(r)
    return {k: np.concatenate(v) for k, v in wyn.items()}


# ── Siatki ciągłe: nawierzchnia, kadłub, drogi ──
_SIATKI = {
    'Nawierzchnia': (lambda: M.nawierzchnia(WSPOLNE, S.opis['od'], S.opis['do']), [('ulice', 'FLOAT_COLOR', 4)]),
    'Kadlub': (lambda: M.kadlub(WSPOLNE), [('kol', 'FLOAT_COLOR', 4)]),
    'Ulice': (lambda: M.drogi(WSPOLNE), [('droga', 'FLOAT_COLOR', 4), ('metry', 'FLOAT_VECTOR', 2)]),
    'Estakady': (lambda: M.drogi(WSPOLNE), [('droga', 'FLOAT_COLOR', 4), ('metry', 'FLOAT_VECTOR', 2)]),
    'Świetliki': (lambda: M.drogi(WSPOLNE, szklo=True), [('droga', 'FLOAT_COLOR', 4), ('metry', 'FLOAT_VECTOR', 2)]),
}


def _wstaw_siatke(nazwa, a, plik):
    fabryka, opis = _SIATKI[nazwa]
    poz, idx = plik.tab(a['poz'], 3), plik.tab(a['idx']).reshape(-1, 3).astype(np.int64)
    atr = []
    for n, typ, k in opis:
        t = plik.tab(a[n], k)
        atr.append(('Color' if n == 'kol' else n, typ, _dopelnij(t, 3) if typ == 'FLOAT_VECTOR' else t))
    if S.krawedz:
        idx, (poz, *tab) = _przytnij(poz, idx, poz[:, 0] * S.krawedz, [t for _, _, t in atr])
        atr = [(n, typ, t) for (n, typ, _), t in zip(atr, tab)]
    me = siatka(nazwa, poz, idx.ravel(), atr, fabryka())
    if S.pudla and len(idx):
        x, z = poz[:, 0], poz[:, 2]; y = poz[:, 1] + x * x / (2 * R_RINGU)
        tn = np.zeros(len(idx), bool)
        for x0, x1, y0, y1, za0, zb0, za1, zb1 in S.pudla:
            t = lambda v, a, b: (v[idx].max(1) > a) & (v[idx].min(1) < b)
            tn |= t(x, x0, x1) & t(y, y0, y1) & t(z, min(za0, za1), max(zb0, zb1))
        if tn.any():
            me.materials.append(M.ciety(fabryka))
            me.polygons.foreach_set('material_index', tn.astype(np.int32))
    o = bpy.data.objects.new(nazwa, me); _kolekcja('Baza').objects.link(o)
    return o


# ── Wycięcia ──
def wytnij(x0, x1, y0, y1, z0, z1, opis=''):
    """Usuwa z bazy (miasto, kadłub, nawierzchnia, drogi) wszystko w prostopadłościanie w układzie miejsca: x po łuku,
    y od osi ringu, z w górę. `z0` / `z1` mogą być parami (na początku x0, na końcu x1) — rampa. Części koncepcji zostają.
    Wołaj w `zbuduj` koncepcji; wycięcie wchodzi, gdy render składa scenę."""
    a = z0 if isinstance(z0, (tuple, list)) else (z0, z0); b = z1 if isinstance(z1, (tuple, list)) else (z1, z1)
    S.pudla.append((float(x0), float(x1), float(y0), float(y1), float(a[0]), float(b[0]), float(a[1]), float(b[1])))


def otwor_rampy(y=1175.0, z0=-2800.0, z1=-2350.0, zapas=60.0):
    """Najmniejszy otwór w dnie kanału, przez który skrajnia pasa głównego wychodzi rampą: (x0, x1) po łuku.
    `baza.wytnij_rampe()` od razu go wycina."""
    x = np.arange(X_RAMPY - 2000, X_RAMPY + (KM_RAMPY[1] - KM_RAMPY[0]) * 1000 + 1000, 5.0); h, a = trasa.os_tab((KM_KORONY if S.miejsce is None else MIEJSCA[S.miejsce]) + x / 1000)
    gora, dol = h + SKRAJNIA['gora'] * np.cos(a), h + SKRAJNIA['dol'] * np.cos(a)
    xg, xd = x - SKRAJNIA['gora'] * np.sin(a), x - SKRAJNIA['dol'] * np.sin(a)
    return float(xg[gora > z0].min() - zapas), float(xd[dol < z1].max() + zapas)


def wytnij_rampe(y=1175.0, z0=-2800.0, z1=-2350.0, zapas=60.0):
    """Wycina `otwor_rampy` w dnie kanału („centrum”, a z daleka także „tunel_b”) i oddaje jego (x0, x1)."""
    x0, x1 = otwor_rampy(y, z0, z1, zapas); wytnij(x0, x1, -y, y, z0, z1, 'dno kanału nad rampą'); return x0, x1


# ── Atlas ──
def _atlas_wzor():
    plik = DANE / 'atlas.blend'
    if not plik.exists():
        raise RuntimeError('Brak ' + str(plik) + ' — uruchom: blender -b --factory-startup --python scripts/blender/tor21/wspolne/atlas.py')
    with bpy.data.libraries.load(str(plik), link=False) as (z, do):
        do.objects = ['Atlas']
    return bpy.data.objects['Atlas']


def _strugi(rodzic, kol):
    """Żar pięciu dysz MAIN i krótkie strugi (gra: `src/3d/engineFrame.js`; tu prosty odpowiednik do zdjęcia)."""
    m, g = M.material('Atlas · struga')
    if g is not None:
        p = g.atrybut('struga')                                             # x: 0 dysza … 1 koniec, y: 1 = tarcza dyszy
        lw = g.wezel('ShaderNodeLayerWeight'); lw.inputs[0].default_value = .5
        srod = 1 - M.W(g, lw.outputs['Facing'], 'f')
        moc = g.pow(1 - p.x, 2.6) * g.pow(srod, 1.8) * .85
        kolor = g.mix(g.mix((.10, .34, 1.0), (.45, .80, 1.0), g.pow(1 - p.x, 5.0)) * moc, (1.5, 2.5, 3.0), p.y)
        t = m.node_tree
        e, tr, ad = t.nodes.new('ShaderNodeEmission'), t.nodes.new('ShaderNodeBsdfTransparent'), t.nodes.new('ShaderNodeAddShader')
        g.wloz(e.inputs[0], kolor)
        t.links.new(e.outputs[0], ad.inputs[0]); t.links.new(tr.outputs[0], ad.inputs[1])
        t.links.new(ad.outputs[0], t.nodes.new('ShaderNodeOutputMaterial').inputs[0])
    v, f, a = [], [], []
    for x, y, r in ((-785, 137, 27), (-785, -137, 27), (-806, 76, 26), (-806, -76, 26), (-824, 0, 33)):
        for warstwa, (r0, r1, dl) in enumerate(((.86, .86, 0), (.80, .30, 330), (.46, .10, 210))):
            n, o = 24, len(v)
            for i in range(n):
                k = 2 * math.pi * i / n
                v.append((x - 4, y + r * r0 * math.cos(k), r * r0 * math.sin(k))); a.append((0, 0 if dl else 1, 0))
                if dl: v.append((x - 4 - dl, y + r * r1 * math.cos(k), r * r1 * math.sin(k))); a.append((1, 0, 0))
            if dl: f += [t for i in range(n) for j in [(i + 1) % n] for t in ((o + 2 * i, o + 2 * i + 1, o + 2 * j + 1), (o + 2 * i, o + 2 * j + 1, o + 2 * j))]
            else: f += [(o, o + i, o + i + 1) for i in range(1, n - 1)]
    me = siatka('Atlas · strugi', np.array(v), np.array(f).ravel(), [('struga', 'FLOAT_VECTOR', np.array(a))], m, plaskie=False)
    me.shade_smooth()
    o = bpy.data.objects.new('Atlas · strugi', me); kol.objects.link(o); o.parent = rodzic
    o.visible_shadow = o.visible_diffuse = False
    l = bpy.data.lights.new('Atlas · światło dysz', 'POINT'); l.energy = 4 * math.pi * 260 ** 2 * .45; l.color = (.32, .62, 1.0); l.shadow_soft_size = 60
    lo = bpy.data.objects.new('Atlas · światło dysz', l); kol.objects.link(lo); lo.parent = rodzic; lo.location = (-1010, 0, 0)


def atlas(macierz, strugi=True):
    """Okręt gry w ramie `macierz` (4 × 4: dziób w +X, lewa burta w +Y, góra w +Z)."""
    kol = _kolekcja('Atlas')
    o = _atlas_wzor(); kol.objects.link(o)
    o.matrix_world = Matrix([list(map(float, w)) for w in macierz])
    zar = bpy.data.materials.get('atlasZar')                                   # w pliku 40: w grze zasłania go struga silnika
    if zar: next(n for n in zar.node_tree.nodes if n.type == 'BSDF_PRINCIPLED').inputs['Emission Strength'].default_value = 1.6
    if strugi: _strugi(o, kol)
    return o


# ── Budowa miejsca ──
def przygotuj(miejsce):
    """Sam stan miejsca (opis, kolekcja „Koncepcja”) bez obrazu bazy — dla kontroli."""
    global X_RAMPY
    X_RAMPY = (KM_RAMPY[0] - MIEJSCA[miejsce]) * 1000                          # początek rampy w układzie tego miejsca, nie tylko „centrum”
    S.__init__(); S.miejsce = miejsce; S.plik = _dane_miejsca(miejsce); S.opis = S.plik.o
    S.krawedz = {'koniec_a': -1, 'czolo_b': 1}.get(miejsce, 0)
    _kolekcja('Koncepcja')
    return S


def zbuduj(miejsce, zywe=None, km_przesun=0.0):
    """Stawia bazę miejsca: planeta, Słońce, gwiazdy, miasto jako instancje. `zywe` — nazwa widoku, z którego chwili
    biorą się statki, auta i pociągi. Miasto wchodzi do sceny w `zastosuj()` (po wycięciach koncepcji)."""
    przygotuj(miejsce); S.zywe = zywe; plik = S.plik
    sl = plik.o['slonce']
    kol = _kolekcja('Kosmos')
    planeta.zbuduj(DANE / 'planeta21', kol, MIEJSCA[miejsce] + km_przesun)
    planeta.swiat(sl['tarcza'], sl['promienKatowy'])
    planeta.slonce(kol, sl['swiatlo'], sl['promienKatowy'])
    # Rozproszone światło od otwartej strony: w grze nawis i domy nie rzucają cienia na taras, tu bez niego ściana miasta czernieje.
    w = planeta.slonce(kol, (-.35, .80, .48), .35, .20); w.name = 'Wypełnienie'; w.data.color = (.84, .92, 1.0)
    planeta.ustaw_slonce(sl['tarcza'])
    gr = M.grupa_lamp(); gr.nodes['Początek [m]'].outputs[0].default_value = plik.o['s0'] % (KROK / 2)
    return S


def kadlub_i_przesla(x0, x1):
    """Same części kadłuba w odcinku (kontrola: czy koncepcja wycięła to, co wchodzi w skrajnię), bez nawierzchni i domów."""
    kol = _kolekcja('Baza')
    if 'Kadlub' in S.opis['siatki']: _wstaw_siatke('Kadlub', S.opis['siatki']['Kadlub'], S.plik)
    for nazwa, r in _zbierz(S.plik, S.opis['partie']).items():
        if _rodzina(nazwa)[0] == 'sztywne': _wstaw(nazwa, r[(r[:, 0] > x0 - 2000) & (r[:, 0] < x1 + 2000)], kol)


def zastosuj():
    """Wstawia miasto po zebraniu wycięć. Woła render.py po `zbuduj` koncepcji."""
    if S.miejsce is None: return
    M.przebuduj_wyciecia(M.grupa_wyciec(), S.pudla)
    kol = _kolekcja('Baza')
    for nazwa, a in S.opis['siatki'].items():
        if a['idx']['ile']: _wstaw_siatke(nazwa, a, S.plik)
    for nazwa, r in _uprzatnij_krawedz(_zbierz(S.plik, S.opis['partie'])).items(): _wstaw(nazwa, r, kol)
    if S.zywe and S.zywe in S.opis['zywe']:
        for nazwa, r in _zbierz(S.plik, S.opis['zywe'][S.zywe]).items(): _wstaw(nazwa, r[~_na_zniklych(r[:, :3])], kol, ' · ruch')
    wz = bpy.context.view_layer.layer_collection.children.get('Wzory')
    if wz: wz.exclude = True
    planeta.ustaw_slonce(S.opis['slonce']['tarcza'])


def swiatla_pomocnicze(widok_, k, pusta_baza):
    """Światło zdjęciowe. Tunel i rampa: tylko bez koncepcji (pusty, ciemny kadłub; koncepcja oświetla go sama).
    Przekrój rampy: zawsze, bo wnętrze kadłuba odsłania dopiero cięcie."""
    kol = _kolekcja('Światło zdjęciowe')
    def plac(poz, cel, rozm, jasn, barwa):
        l = bpy.data.lights.new('Pomocnicze', 'AREA'); l.shape = 'RECTANGLE'; l.size, l.size_y = rozm; l.color = barwa
        l.energy = math.pi * rozm[0] * rozm[1] * jasn
        o = bpy.data.objects.new('Pomocnicze', l); kol.objects.link(o); o.location = poz
        o.rotation_mode = 'QUATERNION'; o.rotation_quaternion = (Vector(cel) - Vector(poz)).to_track_quat('-Z', 'Y')
        o.visible_camera = o.visible_glossy = False
    if widok_ in ('tunel', 'rampa') and pusta_baza:
        # Pusty kadłub ma być czytelny (kontrakt: średnia jasność 0,16): światło na dno, na strop i na dalekie boki.
        x = trasa.OKRET_TUNEL if widok_ == 'tunel' else trasa.OKRET_RAMPA
        for dx in range(-4000, 42000, 4000):
            for y in (-5000, 0, 4000): plac(punkt(x + dx, y, -2990), punkt(x + dx, y, -4300), (3600, 900), 6.5, (.75, .87, 1.0))
            for y in (-1700, 1700): plac(punkt(x + dx, y, -4250), punkt(x + dx, y * .4, -2700), (3600, 700), 13.0, (.80, .89, 1.0))
            for y in (-3000, 3000): plac(punkt(x + dx, y, -3500), punkt(x + dx, y * 3, -3400), (3600, 500), 8.0, (1.0, .88, .72))
        plac(punkt(x - 6500, 0, -3200), punkt(x, 0, -3650), (3600, 900), 2.6, (.80, .90, 1.0))
    if widok_ == 'rampa_bok':
        plac((-7000, 26000, 6000), (-7000, 0, -1500), (24000, 9000), .55, (.86, .92, 1.0))
        # Tylna ściana kadłuba 20 km za torem: jasne tło, na którym widać tor, otwór i platformę.
        plac((-7000, -18200, -3450), (-7000, -22000, -3400), (30000, 1300), 7.0, (.62, .78, 1.0))


# ── Kamera i pomoce dla koncepcji ──
def ustaw_kamere(k, szer=1920, wys=1080):
    c = bpy.data.cameras.new('Kamera'); o = bpy.data.objects.new('Kamera', c)
    bpy.context.scene.collection.objects.link(o)
    p, g = Vector(k['przod']).normalized(), Vector(k['gora'])
    pr = p.cross(g).normalized(); gg = pr.cross(p)
    m = Matrix((pr, gg, -p)).transposed().to_4x4(); m.translation = Vector(k['oko']); o.matrix_world = m
    c.clip_start, c.clip_end = 8.0, 2.0e7
    if k.get('orto'):
        c.type = 'ORTHO'; c.ortho_scale = k['orto']
        if k.get('przekroj') is not None: c.clip_start = k['oko'][1] - k['przekroj']
    else:
        c.sensor_fit = 'VERTICAL'; c.angle = math.radians(k['fov'])
    r = bpy.context.scene.render
    r.resolution_x, r.resolution_y, r.resolution_percentage = szer, wys, 100
    bpy.context.scene.camera = o
    return o


def ped(x_okretu, migawka=1 / 120):
    """Kadr w pędzie: tor, miasto i lampy uciekają pod okrętem o drogę z migawki (przy 30 km/s i 1/120 s — 250 m). Oko, Atlas,
    platformy i statki ruchu zostają, statki pod prąd mają własne rozmycie (`statki._ruch_pod_prad`, te same klucze klatek).
    → długość rozmycia [m]."""
    v = trasa.predkosc(trasa.km(S.miejsce, x_okretu)); d = v * migawka
    if d < .5: return 0.0
    r = trasa.rama(S.miejsce, x_okretu, 0, None); krok = Vector(r[:3, 0]) * d
    pr = bpy.context.preferences.edit; stare = pr.keyframe_new_interpolation_type; pr.keyframe_new_interpolation_type = 'LINEAR'
    wz = {o.name for o in _kolekcja('Wzory').all_objects}; ruch = {o.name for o in kolekcja_ruchu().all_objects}
    def z_okretem(o):
        q = o.modifiers.get('Instancje') if o.type == 'MESH' else None
        if q:
            ident = next(i.identifier for i in q.node_group.interface.items_tree if i.name == 'Wzór')
            w = getattr(q.properties.inputs, ident).value
            if w is not None and w.get('rodzaj') == 'platforma' and not o.get('schowana'): return True
        return o.name in ruch or o.get('rodzaj') == 'platforma' or bool(o.get('z_okretem'))
    ile = 0
    for kol in (kolekcja_koncepcji(), _kolekcja('Baza')):
        for o in kol.all_objects:
            if o.name in wz or o.animation_data or o.parent or z_okretem(o): continue
            p0 = o.location.copy()
            for klatka, k in ((0, 1), (2, -1)): o.location = p0 + krok * k; o.keyframe_insert('location', frame=klatka)
            o.location = p0; ile += 1
    pr.keyframe_new_interpolation_type = stare
    sc = bpy.context.scene; sc.render.use_motion_blur = True; sc.render.motion_blur_shutter = 1.0; sc.render.motion_blur_position = 'CENTER'
    sc.frame_set(1); print(f'w pędzie: {v / 1000:.1f} km/s, rozmycie {d:.0f} m, obiektów {ile}', flush=True)
    return d


def kolekcja_koncepcji():
    return _kolekcja('Koncepcja')


def uwaga(tekst, blad=False):
    """Komunikat koncepcji: od razu w konsoli, potem w json widoku i na planszy, a w kontroli jako ostrzeżenie albo błąd."""
    if (tekst, blad) not in S.uwagi: S.uwagi.append((tekst, blad)); print(('  !! BŁĄD ' if blad else '  !! UWAGA ') + tekst, flush=True)


def material_kodow(swieci=True):
    """Materiał części koncepcji: atrybut wierzchołka „Color” = barwa liniowa + kod alfy z kontraktu."""
    m = M.koncepcyjny(WSPOLNE)
    if not swieci: m.cycles.emission_sampling = 'NONE'
    return m


def czesc(nazwa, wierz, sciany, barwy, material=None):
    """Część z list: wierzchołki [m], ściany (dowolne wielokąty), barwy ścian (r, g, b, kod). → obiekt-wzór (jeszcze poza
    sceną): wstaw go przez `postaw` albo `kolekcja_koncepcji().objects.link(o)`."""
    v, t, b = [], [], []
    for f, kol in zip(sciany, barwy):
        o = len(v); v += [wierz[i] for i in f]; b += [kol] * len(f)
        t += [(o, o + i, o + i + 1) for i in range(1, len(f) - 1)]
    me = siatka(nazwa, np.array(v), np.array(t).ravel(), [('Color', 'FLOAT_COLOR', np.array(b))], material or material_kodow())
    return bpy.data.objects.new(nazwa, me)


def kolekcja_ruchu():
    """Statki i to, co leci razem z nimi. Kontrola nie szuka tu naruszeń skrajni."""
    return _kolekcja('Ruch')


def postaw(wzor, x_y_z, dane=None, pochylenie=None, na_osi=True, z_pasa=None, kolekcja=None):
    """Instancje części koncepcji w ramie toru. `x_y_z`: lista (x po łuku, y, z względem osi lotu albo — przy
    `na_osi=False` — wysokość bezwzględna bez pochylenia). `z_pasa` — oś na stałej wysokości bez pochylenia (pasy boczne:
    `z_pasa=baza.Z_TUNELU`, także tam, gdzie pas główny schodzi albo wspina się rampą). `kolekcja` — domyślnie „Koncepcja”."""
    poz, ob = [], []
    for x, y, z in x_y_z:
        m = rama(S.miejsce, x) if na_osi else rama(S.miejsce, x, 0, 0.0, 0.0)
        if z_pasa is not None: m = rama(S.miejsce, x, 0, z_pasa, 0.0)
        elif na_osi and pochylenie is not None: m = rama(S.miejsce, x, 0, None, pochylenie)
        poz.append(m[:3, 3] + m[:3, 1] * y + m[:3, 2] * z)
        ob.append(tuple(Matrix(m[:3, :3].tolist()).to_quaternion()))
    if wzor.name not in _kolekcja('Wzory').objects: _kolekcja('Wzory').objects.link(wzor)
    return instancje(wzor.name + ' · tor', wzor, np.array(poz), np.array(ob), None, dane, kolekcja or kolekcja_koncepcji())


def przesla_od_do(x0, x1):
    """Środki przęseł toru (x po łuku), które leżą między x0 i x1. Granice przęseł są na całkowitych wielokrotnościach
    1891,96 m (jak żebra miasta), więc środki w połowie; styki w X = ±946. Krawędzie miast to granice."""
    s0 = MIEJSCA[S.miejsce] * 1000
    return [(i + .5) * KROK - s0 for i in range(math.ceil((s0 + x0) / KROK - .5 - 1e-6), math.floor((s0 + x1) / KROK - .5 + 1e-6) + 1)]


def swiatlo(x, y, z, moc_w_metrze, rozmiar=(200, 40), barwa=(1, 1, 1), kierunek=(0, 0, -1), na_osi=True):
    """Prawdziwa lampa (prostokąt) tam, gdzie sama emisja części nie wystarcza, np. w tunelu. `moc_w_metrze` — jasność
    powierzchni lampy (1 ≈ biel w Słońcu). Do kolekcji „Koncepcja”, niewidoczna dla oka."""
    m = rama(S.miejsce, x) if na_osi else rama(S.miejsce, x, 0, 0.0, 0.0)
    l = bpy.data.lights.new('Światło koncepcji', 'AREA'); l.shape = 'RECTANGLE'; l.size, l.size_y = rozmiar; l.color = barwa
    l.energy = math.pi * rozmiar[0] * rozmiar[1] * moc_w_metrze
    o = bpy.data.objects.new('Światło koncepcji', l); kolekcja_koncepcji().objects.link(o)
    k = Matrix(m[:3, :3].tolist()) @ Vector(kierunek)
    q = Vector(k).to_track_quat('-Z', 'X').to_matrix().to_4x4(); q.translation = Vector(m[:3, 3] + m[:3, 1] * y + m[:3, 2] * z)
    o.matrix_world = q; o.visible_camera = False
    return o
