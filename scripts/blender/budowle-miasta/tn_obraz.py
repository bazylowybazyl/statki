# -*- coding: utf-8 -*-
"""Obraz budowli umowy tn-1 w Blenderze z GOTOWYCH plików gry (`dema/budynki-miasta/tn2/<model>.glb` + `.json`): role palety, barwy
z wierzchołków, cień otoczenia, płyty, ramy okien i światła nocne przybliżają `dema/budowa-miasta/materialTn.js`. Do oceny modelu
przed grą, nie zamiast niej. Ruch (`_ruch`) liczy ten sam wzór co `dema/budowa-miasta/ruchTn.js`.

  from tn_obraz import Scena; s = Scena(noc=False); s.model('…/tn-bo-turbina', 0, 0); s.kadr('plik.png', cel=(0, 0, 40), odl=300)
"""
import bpy
import json
import math
import os
import random
import struct
import sys
import time
import numpy as np
from mathutils import Matrix, Vector
sys.path.append(os.path.dirname(os.path.abspath(__file__)))
import zloto_wymiar  # noqa: E402

REPO = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', '..'))
TN2 = os.path.join(REPO, 'dema', 'budynki-miasta', 'tn2')
PALETA = ('okladzina', 'wneka', 'grafit', 'zloto', 'okno', 'okno-klatka', 'dach', 'nawierzchnia', 'urzadzenia', 'meble', 'panel-pv', 'swiatlo', 'szklo', 'drzwi',
          'swietlik', 'zielen', 'ekran', 'szyld', 'neon-cyjan', 'neon-magenta', 'neon-koral', 'neon-zloto', 'witryna', 'okno-biuro', 'zar', 'para', 'lampa-ostrz',
          'tasma', 'szklo-hali', 'plama', 'pasy', 'szyba')
WIATR = (0.93, 0.36)            # dokąd wieje (jak trawa `trawa3D.js`)
SLONCE = [0.0, 0.0, 1.0]        # ku Słońcu; ustawia scena
STAN = {'scena': 0, 'dach': 0.0}    # stan budowli z gry: numer i położenie części `stan-*` (0 — miejsce z modelu, 1 — o cały zakres dalej)
TYPY = {'uint8': 5121}


def czytaj_glb(plik):
    b = open(plik, 'rb').read()
    n = struct.unpack('<I', b[12:16])[0]
    j = json.loads(b[20:20 + n])
    dane = b[28 + n:]
    TY = {5120: np.int8, 5121: np.uint8, 5122: np.int16, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}
    IL = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}

    def acc(i):
        a = j['accessors'][i]
        v = j['bufferViews'][a['bufferView']]
        t, k = TY[a['componentType']], IL[a['type']]
        od = v.get('byteOffset', 0) + a.get('byteOffset', 0)
        krok = v.get('byteStride', 0)
        if krok and krok != k * t().itemsize:
            w = np.stack([np.frombuffer(dane, t, k, od + r * krok) for r in range(a['count'])])
        else:
            w = np.frombuffer(dane, t, a['count'] * k, od).reshape(-1, k)
        w = w.astype(np.float64)
        if a.get('normalized'):
            w /= np.iinfo(t).max
        return w
    wyn = {}
    for nd in j['nodes']:
        if 'mesh' not in nd:
            continue
        cz = [({k: acc(i) for k, i in p['attributes'].items()}, acc(p['indices']).astype(np.int64).reshape(-1, 3)) for p in j['meshes'][nd['mesh']]['primitives']]
        wyn[nd['name']] = cz
    return wyn


def obroc(P, N, srodek, os_, kat):
    """Obrót Rodriguesa punktów i normalnych o kat [rad]."""
    os_ = np.asarray(os_, float) / np.linalg.norm(os_)
    c, s = math.cos(kat), math.sin(kat)
    f = lambda q: q * c + np.cross(os_, q) * s + np.outer(q @ os_, os_) * (1 - c)
    return f(P - srodek) + srodek, f(N)


def poza(ruch, k, P, N, czas, obrot, ziarno):
    """Część k (od 1) w chwili `czas` [s]: własny ruch, potem rodzica."""
    while k:
        r = ruch[k - 1]
        c, los = np.array(r['srodek']), (ziarno * 7.13 + k * 0.37) % 1.0
        faza = (czas / r['okres'] + los) if r['okres'] else 0
        t = max(0.0, min(1.0, (1 - abs(2 * (faza % 1) - 1) - r.get('postoj', 0)) / max(1e-6, 1 - 2 * r.get('postoj', 0))))
        tam = t * t * (3 - 2 * t)
        z = r['zakres']
        if r['typ'].startswith('stan-'):
            tam = STAN['dach'] ** 2 * (3 - 2 * STAN['dach'])
            tam = min(1.0, tam * r.get('nasycenie', 1)) if r.get('tylko', STAN['scena']) == STAN['scena'] else 0.0
        if r['typ'] == 'stan-przesuw':
            P = P + np.array(r['os']) * z * tam
        elif r['typ'] == 'stan-obrot':
            P, N = obroc(P, N, c, r['os'], math.radians(z) * tam)
        elif r['typ'] == 'obrot':
            P, N = obroc(P, N, c, r['os'], 2 * math.pi * faza)
        elif r['typ'] == 'stan-pochod':
            os_ = np.array(r['os'], float)
            osoba = (np.floor((P - c) @ os_ / r['krok']) + 0.5) * r['krok']
            gdzie = osoba - r['cofniecie'] + tam * z
            P = P + np.outer(gdzie - osoba, os_)
            P[:, 2] += np.clip(-gdzie, 0, r['schody']) * r['nachylenie'] + 0.04 * np.abs(np.sin(gdzie * math.pi / 0.75))
        elif r['typ'] == 'wahadlo':
            P, N = obroc(P, N, c, r['os'], math.radians(z) * tam)
        elif r['typ'] == 'przesuw':
            P = P + np.array(r['os']) * z * tam
        elif r['typ'] == 'wiatr':
            kat = math.atan2(-WIATR[1], -WIATR[0]) + math.pi / 2 - obrot + math.radians(z) * math.sin(2 * math.pi * faza)
            P, N = obroc(P, N, c, r['os'], kat)
        elif r['typ'] in ('slonce', 'slonecznik'):
            co, si = math.cos(obrot), math.sin(obrot)
            sx, sy, h = SLONCE[0] * co + SLONCE[1] * si, SLONCE[1] * co - SLONCE[0] * si, SLONCE[2]
            dal, wolny = math.hypot(sx, sy), r['typ'] == 'slonecznik'
            os_ = np.array([-sy, sx, 0.0]) / max(dal, 1e-4) if wolny else np.array(r['os'], float)
            kat = math.atan2(dal if wolny else sx * os_[1] - sy * os_[0], max(h, 0.02))
            q = max(0, min(1, h / 0.12))
            P, N = obroc(P, N, c, os_, max(-math.radians(z), min(math.radians(z), kat)) * q * q * (3 - 2 * q))
        if r.get('maska') and not (r['maska'] >> STAN['scena']) & 1:      # jak na karcie: najpierw ruch, potem zwinięcie do punktu
            P = np.tile(c, (len(P), 1))
        k = r['rodzic']
    return P, N


# ------------------------------------------------------------------------------------------------ materiały ról
class W:
    """Wyrażenia węzłów: W(nt, gniazdo) z działaniami."""
    def __init__(self, nt, s): self.nt, self.s = nt, s

    def _m(self, op, b=None, c=None):
        n = self.nt.nodes.new('ShaderNodeMath')
        n.operation = op
        for i, q in enumerate((self, b, c)):
            if q is None:
                continue
            if isinstance(q, W):
                self.nt.links.new(q.s, n.inputs[i])
            else:
                n.inputs[i].default_value = float(q)
        return W(self.nt, n.outputs[0])

    def __add__(self, b): return self._m('ADD', b)
    def __sub__(self, b): return self._m('SUBTRACT', b)
    def __mul__(self, b): return self._m('MULTIPLY', b)
    def __truediv__(self, b): return self._m('DIVIDE', b)
    def fract(self): return self._m('FRACT')
    def floor(self): return self._m('FLOOR')
    def abs(self): return self._m('ABSOLUTE')
    def min(self, b): return self._m('MINIMUM', b)
    def max(self, b): return self._m('MAXIMUM', b)
    def mniej(self, b): return self._m('LESS_THAN', b)
    def wiecej(self, b): return self._m('GREATER_THAN', b)


def _const(nt, v):
    n = nt.nodes.new('ShaderNodeValue')
    n.outputs[0].default_value = v
    return W(nt, n.outputs[0])


def _atr(nt, nazwa):
    n = nt.nodes.new('ShaderNodeAttribute')
    n.attribute_name = nazwa
    return n


def _xyz(nt, wyj):
    n = nt.nodes.new('ShaderNodeSeparateXYZ')
    nt.links.new(wyj, n.inputs[0])
    return [W(nt, n.outputs[i]) for i in range(3)]


def _mix(nt, a, b, f):
    n = nt.nodes.new('ShaderNodeMix')
    n.data_type = 'RGBA'
    for i, q in ((6, a), (7, b)):
        if isinstance(q, tuple):
            n.inputs[i].default_value = (*q, 1)
        else:
            nt.links.new(q, n.inputs[i])
    if isinstance(f, W):
        nt.links.new(f.s, n.inputs[0])
    else:
        n.inputs[0].default_value = f
    return n.outputs[2]


def _razy(nt, kol, w):
    n = nt.nodes.new('ShaderNodeVectorMath')
    n.operation = 'SCALE'
    nt.links.new(kol, n.inputs[0])
    if isinstance(w, W):
        nt.links.new(w.s, n.inputs['Scale'])
    else:
        n.inputs['Scale'].default_value = w
    return n.outputs[0]


def material_roli(rola, noc):
    nazwa = 'tn:%s:%d' % (rola, noc)
    m = bpy.data.materials.get(nazwa)
    if m:
        return m
    m = bpy.data.materials.new(nazwa)
    nt = m.node_tree
    bs = nt.nodes.get('Principled BSDF')
    kol = _atr(nt, 'barwa').outputs['Color']
    par = _xyz(nt, _atr(nt, 'par').outputs['Vector'])
    los = W(nt, _atr(nt, 'los').outputs['Fac'])
    uv = _xyz(nt, _atr(nt, 'uvm').outputs['Vector'])
    um = _xyz(nt, _atr(nt, 'uv1').outputs['Vector'])
    baza, sz, met, em, moc = kol, 0.62, 0.0, None, 0.0
    if rola in ('okladzina', 'dach', 'nawierzchnia', 'plama'):
        pw, ph = {'okladzina': (2.4, 1.2), 'dach': (1.5, 1.5)}.get(rola, (1.0, 1.0))
        rz = (uv[1] / ph).floor()
        fx = (uv[0] / pw + (rz * 0.5 if rola == 'okladzina' else 0.0)).fract()
        fy = (uv[1] / ph).fract()
        dx, dy = (fx - 0.5).abs() * -1 + 0.5, (fy - 0.5).abs() * -1 + 0.5
        fuga = (dx * pw).mniej(0.02).max((dy * ph).mniej(0.02))
        baza = _razy(nt, kol, _const(nt, 1.0) - fuga * 0.2)
        sz = 0.36 if rola == 'okladzina' else 0.7
        if rola == 'plama' and noc:                          # krąg światła lampy, środek w UV (0,5; 0,5)
            dx, dy = um[0] - 0.5, um[1] - 0.5
            sp = (_const(nt, 1.0) - (dx * dx + dy * dy)._m('SQRT') * 2).max(0.0)
            em, moc = _razy(nt, _mix(nt, (0.42, 0.29, 0.147), (0.42, 0.29, 0.147), 0.0), sp * sp * (sp * -2 + 3) * sp), 2.2
    elif rola in ('okno', 'okno-biuro', 'drzwi', 'szklo-hali', 'swietlik', 'okno-klatka'):
        x, y = um[0] * par[0], um[1] * par[1]
        dr = x.min(par[0] - x).min(y.min(par[1] - y))
        pu = (um[0] * par[2]).fract()
        ds = ((pu - 0.5).abs() * -1 + 0.5) * (par[0] / par[2])
        kr = dr.mniej(0.07).max(ds.mniej(0.03))
        szklo = {'szklo-hali': (0.30, 0.50, 0.55), 'drzwi': (0.03, 0.035, 0.04)}.get(rola, (0.030, 0.105, 0.115))
        baza = _mix(nt, szklo, kol, kr)
        sz = 0.08
        em, moc = _razy(nt, _mix(nt, {'szklo-hali': (1.0, 0.58, 0.27), 'drzwi': (1.0, 0.8, 0.52)}.get(rola, (1.0, 0.74, 0.44)), (0, 0, 0), kr), los * 0.3 + 0.7), (1.3 if noc else 0.06)
    elif rola == 'swiatlo':
        baza = _mix(nt, (0.85, 0.83, 0.78), kol, par[2])
        em = _razy(nt, kol, par[0] * 5.0 if noc else par[0] * par[1] * 5.0)
        moc, sz = 1.0, 0.35
    elif rola == 'zloto':
        sz, met = 0.34, 0.55
        if noc:
            em, moc = _razy(nt, _mix(nt, (1.0, 0.66, 0.26), (1.0, 0.66, 0.26), 0.0), par[0]), 1.5
    elif rola == 'zar':
        baza, em, moc = (0.05, 0.025, 0.012), _mix(nt, (1.0, 0.27, 0.05), (1.0, 0.27, 0.05), 0.0), 2.6
    elif rola == 'lampa-ostrz':
        em, moc = kol, 3.2 if noc else 1.6
    elif rola == 'grafit':
        sz, met = 0.42, 0.35
    elif rola == 'urzadzenia':
        sz, met = 0.45, 0.6
    elif rola == 'meble':
        sz = 0.55
        # drewno mebli ulicy (`par.x` = 1): słój wzdłuż pierwszej osi metrów, `par.y` przesuwa deskę
        szum = nt.nodes.new('ShaderNodeTexNoise')
        szum.inputs['Scale'].default_value, szum.inputs['Detail'].default_value = 1.0, 3
        w = nt.nodes.new('ShaderNodeCombineXYZ')
        nt.links.new((uv[0] * 2.2 + par[1] * 40).s, w.inputs[0])
        nt.links.new((uv[1] * 150).s, w.inputs[1])
        nt.links.new((par[1] * 91).s, w.inputs[2])
        nt.links.new(w.outputs[0], szum.inputs['Vector'])
        baza = _razy(nt, kol, _const(nt, 1.0) - par[0] * ((W(nt, szum.outputs[0]) - 0.5).abs() * 1.3))
    elif rola == 'szklo':
        sz = 0.08
    elif rola == 'panel-pv':
        x, y = um[0] * par[0], um[1] * par[1]
        dr = x.min(par[0] - x).min(y.min(par[1] - y))
        g = lambda q: (((q / 0.33).fract() - 0.5).abs() * -1 + 0.5) * 0.33
        baza = _mix(nt, _mix(nt, (0.028, 0.038, 0.07), (0.16, 0.18, 0.21), g(x).mniej(0.012).max(g(y).mniej(0.012)) * 0.35), (0.50, 0.51, 0.52), dr.mniej(0.05))
        sz = 0.12
    elif rola == 'pasy':
        x, y = um[0] * par[0], um[1] * par[1]
        dr = x.min(par[0] - x).min(y.min(par[1] - y))
        kresk = ((((x + y) / 1.2).fract() - 0.5).abs() * -1 + 0.5) * 1.2
        baza = _mix(nt, kol, (0.60, 0.40, 0.03), dr.mniej(0.15).max(kresk.mniej(0.1)))
    if isinstance(baza, tuple):
        bs.inputs['Base Color'].default_value = (*baza, 1)
    else:
        nt.links.new(baza, bs.inputs['Base Color'])
    bs.inputs['Roughness'].default_value, bs.inputs['Metallic'].default_value = sz, met
    if em is not None:
        nt.links.new(em, bs.inputs['Emission Color'])
        bs.inputs['Emission Strength'].default_value = moc
    m.use_backface_culling = True                           # gra nie rysuje lewych stron ścian
    if rola == 'para':
        bs.inputs['Alpha'].default_value = 0.0
    if rola == 'szyba':                                      # przezroczysta szyba przed wnętrzem: lekki turkus i odbicie
        bs.inputs['Base Color'].default_value = (0.05, 0.13, 0.14, 1)
        bs.inputs['Roughness'].default_value, bs.inputs['Alpha'].default_value = 0.05, 0.22
        m.surface_render_method = 'BLENDED'
    return m


# ------------------------------------------------------------------------------------------------ scena
class Scena:
    def __init__(self, noc=False, slonce=(48, 215), barwa_ziemi=(0.055, 0.085, 0.028), rozm=(1536, 1024), probki=32):
        bpy.ops.wm.read_factory_settings(use_empty=True)
        self.sc, self.noc, self.t0, self.siatki = bpy.context.scene, noc, time.time(), {}
        sc = self.sc
        sc.render.engine = 'BLENDER_EEVEE'
        sc.eevee.taa_render_samples = probki
        sc.eevee.use_raytracing = True
        sc.eevee.use_shadows = True
        sc.render.resolution_x, sc.render.resolution_y = rozm
        sc.render.image_settings.file_format = 'PNG'
        sc.view_settings.view_transform = 'ACES 1.3'
        sc.view_settings.exposure = 0.55 if noc else 0.35
        w = bpy.data.worlds.new('niebo')
        sc.world = w
        nt = w.node_tree
        bg = nt.nodes.get('Background') or nt.nodes.new('ShaderNodeBackground')
        tc, sep = nt.nodes.new('ShaderNodeTexCoord'), nt.nodes.new('ShaderNodeSeparateXYZ')
        r = nt.nodes.new('ShaderNodeValToRGB')
        nt.links.new(tc.outputs['Generated'], sep.inputs[0])
        nt.links.new(sep.outputs[2], r.inputs[0])
        a, b = ((0.010, 0.014, 0.030), (0.004, 0.006, 0.016)) if noc else ((0.62, 0.74, 0.86), (0.16, 0.34, 0.66))
        r.color_ramp.elements[0].color, r.color_ramp.elements[1].color = (*a, 1), (*b, 1)
        nt.links.new(r.outputs[0], bg.inputs[0])
        bg.inputs[1].default_value = 1.0 if noc else 0.85
        L = bpy.data.lights.new('slonce', 'SUN')
        L.energy, L.angle, L.color = (0.10, math.radians(1), (0.55, 0.68, 1.0)) if noc else (4.2, math.radians(0.6), (1.0, 0.95, 0.86))
        o = bpy.data.objects.new('slonce', L)
        el, az = math.radians(slonce[0]), math.radians(slonce[1])
        o.rotation_euler = Vector((math.cos(el) * math.cos(az), math.cos(el) * math.sin(az), math.sin(el))).to_track_quat('Z', 'Y').to_euler()
        sc.collection.objects.link(o)
        SLONCE[:] = [math.cos(el) * math.cos(az), math.cos(el) * math.sin(az), -1.0 if noc else math.sin(el)]
        self.barwa_ziemi, self.wys = barwa_ziemi, (lambda x, y: 0.0)

    # ---------------------------------------------------------------- budowle
    def model(self, plik, x=0.0, y=0.0, obrot=0.0, lod=0, czas=0.0, ziarno=0.0, z=None, tylko=None, scena=0, dach=0.0, wezel=None):
        """Budowla z pliku gry; `czas` — chwila ruchu [s], `obrot` [°] działki, `scena` i `dach` — stan z gry (`STAN`).
        `lod` −1 to poziom z bliska z osobnego pliku `<model>-blisko.glb`, `wezel` — model z pliku zbiorczego (meble ulicy)."""
        STAN['scena'], STAN['dach'] = scena, dach
        if not os.path.isabs(plik):
            plik = os.path.join(TN2, plik)
        J = json.load(open(plik + '.json', encoding='utf-8'))
        ruch = [r for r in J.get('ruch', []) if isinstance(r, dict)]
        (A, idx), = czytaj_glb(plik + ('-blisko.glb' if lod < 0 else '.glb'))[('%s__lod%d' % (wezel, lod)) if wezel else 'blisko' if lod < 0 else 'lod%d' % lod]
        up = lambda q: np.stack([q[:, 0], -q[:, 2], q[:, 1]], 1)
        P, N = up(A['POSITION']).copy(), up(A['NORMAL']).copy()
        if '_RUCH' in A and ruch:
            nr = np.round(A['_RUCH'][:, 0]).astype(int)
            for k in np.unique(nr):
                if k:
                    P[nr == k], N[nr == k] = poza(ruch, int(k), P[nr == k], N[nr == k], czas, math.radians(obrot), ziarno)
        rola = np.round(A['_ROLA'][:, 0]).astype(int) % 32
        tr = rola[idx[:, 0]]
        if (tr == 25).any():
            idx, tr = idx[tr != 25], tr[tr != 25]
        # złoto świeci nocą dokładnie jak na stronie: 0,35 m / wymiar z UV modułu
        zl = tr == 3
        A['_PAR'] = A['_PAR'].copy(); A['_PAR'][idx[zl].ravel(), 0] = np.repeat(zloto_wymiar.moc(P[idx[zl]], A['TEXCOORD_1'][idx[zl]]), 3)
        me = bpy.data.meshes.new(os.path.basename(plik))
        me.vertices.add(len(P)); me.vertices.foreach_set('co', P.astype(np.float32).ravel())
        me.loops.add(len(idx) * 3); me.loops.foreach_set('vertex_index', idx.astype(np.int32).ravel())
        me.polygons.add(len(idx)); me.polygons.foreach_set('loop_start', np.arange(0, len(idx) * 3, 3, dtype=np.int32))
        jest = sorted(set(tr.tolist()))
        for r in jest:
            me.materials.append(material_roli(PALETA[r], self.noc))
        me.update()
        me.polygons.foreach_set('material_index', np.array([jest.index(r) for r in tr], np.int32))
        me.polygons.foreach_set('use_smooth', np.ones(len(idx), bool))
        me.normals_split_custom_set_from_vertices([tuple(n / max(np.linalg.norm(n), 1e-9)) for n in N])
        # strona stawia tafle modeli bez znacznika `uv1_v` na nogi (`prostujTafle` w `budowleTn.js`)
        if J.get('uv1_v') != 'w-gore':
            s_ = np.isin(np.round(A['_ROLA'][:, 0]).astype(int) % 32, (4, 5, 12, 13, 16, 17, 22, 23, 28, 31))
            A['TEXCOORD_1'] = np.where(s_[:, None], np.stack([A['TEXCOORD_1'][:, 0], 1 - A['TEXCOORD_1'][:, 1]], 1), A['TEXCOORD_1'])
        C = A['COLOR_0']
        ao = 1 - (1 - C[:, 3]) * np.where(np.abs(N[:, 2]) > 0.7, 0.3, 0.6)
        kol = np.clip(C[:, :3] * 2, 0, None)
        kol *= np.minimum(1, 0.88 / np.maximum(kol.max(1), 1e-3))[:, None] * ao[:, None]
        for nm, v in (('barwa', kol), ('par', A['_PAR']), ('uvm', np.pad(A['TEXCOORD_0'], ((0, 0), (0, 1)))), ('uv1', np.pad(A['TEXCOORD_1'], ((0, 0), (0, 1))))):
            v = v.copy()
            a = me.attributes.new(nm, 'FLOAT_VECTOR', 'POINT')
            a.data.foreach_set('vector', v.astype(np.float32).ravel())
        los = np.modf(np.sin(A['_ROLA'][:, 1] * 12.9898 + ziarno) * 43758.5453)[0]
        me.attributes.new('los', 'FLOAT', 'POINT').data.foreach_set('value', np.abs(los).astype(np.float32))
        o = bpy.data.objects.new(me.name, me)
        o.location, o.rotation_euler = (x, y, self.wys(x, y) if z is None else z), (0, 0, math.radians(obrot))
        self.sc.collection.objects.link(o)
        if J.get('roboty') and not wezel:                     # w grze rysuje je moduł robotów, tu stoją zastępcze w tych samych miejscach
            from tn_budowla import _material
            from tn_ksztalt import Ksztalt
            from tn_roboty import humanoid
            S = Ksztalt()
            for q in J['roboty']:
                humanoid(S, Matrix.Translation(q[:3]) @ Matrix.Rotation(q[3] + math.pi / 2, 4, 'Z'), max(lod, 0))
            r = S.gotowa('roboty', _material)
            r.location, r.rotation_euler = o.location, o.rotation_euler
            self.sc.collection.objects.link(r)
        if self.noc:                                          # poświata lamp na otoczeniu (gra ma bloom, Blender — światła punktowe)
            sw = (rola == 11) & (A['_PAR'][:, 0] > 0.5)
            if sw.any():
                Q = np.unique(np.round(P[sw] / 1.5), axis=0) * 1.5
                for q in Q[:: max(1, len(Q) // 24)][:24]:
                    l_ = bpy.data.lights.new('lampa', 'POINT')
                    l_.energy, l_.color, l_.use_shadow, l_.shadow_soft_size = 260, (1.0, 0.76, 0.5), False, 0.5
                    lo = bpy.data.objects.new('lampa', l_)
                    lo.parent, lo.location = o, (q[0], q[1], q[2] + 0.4)
                    self.sc.collection.objects.link(lo)
        return o

    # ---------------------------------------------------------------- teren, las
    def teren(self, wys=None, bok=1600, oczko=8, wolne=()):
        """Grunt z funkcji wysokości; w promieniu działek (`wolne`: [(x, y, r)]) wyrównany do wysokości środka."""
        f = wys or (lambda x, y: 0.0)

        def h(x, y):
            z = f(x, y)
            for cx, cy, r in wolne:
                d = math.hypot(x - cx, y - cy)
                if d < r + 40:
                    t = max(0.0, min(1.0, (d - r) / 40))
                    t = t * t * (3 - 2 * t)
                    z = f(cx, cy) * (1 - t) + z * t
            return z
        self.wys = h
        n = int(bok / oczko)
        X = np.linspace(-bok / 2, bok / 2, n + 1)
        V_ = [(x, y, h(x, y) - 0.03) for y in X for x in X]
        F = [(j * (n + 1) + i, j * (n + 1) + i + 1, (j + 1) * (n + 1) + i + 1, (j + 1) * (n + 1) + i) for j in range(n) for i in range(n)]
        me = bpy.data.meshes.new('teren')
        me.from_pydata(V_, [], F)
        me.polygons.foreach_set('use_smooth', np.ones(len(F), bool))
        m = bpy.data.materials.new('trawa')
        nt = m.node_tree
        b = nt.nodes['Principled BSDF']
        sz, r = nt.nodes.new('ShaderNodeTexNoise'), nt.nodes.new('ShaderNodeValToRGB')
        tc = nt.nodes.new('ShaderNodeTexCoord')
        nt.links.new(tc.outputs['Object'], sz.inputs['Vector'])
        sz.inputs['Scale'].default_value, sz.inputs['Detail'].default_value = 0.02, 8
        g = self.barwa_ziemi
        r.color_ramp.elements[0].position, r.color_ramp.elements[1].position = 0.32, 0.72
        r.color_ramp.elements[0].color, r.color_ramp.elements[1].color = (g[0] * 0.75, g[1] * 0.8, g[2] * 0.8, 1), (g[0] * 1.9, g[1] * 1.45, g[2] * 1.5, 1)
        nt.links.new(sz.outputs[0], r.inputs[0])
        nt.links.new(r.outputs[0], b.inputs['Base Color'])
        b.inputs['Roughness'].default_value = 0.95
        b.inputs['Specular IOR Level'].default_value = 0.1
        me.materials.append(m)
        self.sc.collection.objects.link(bpy.data.objects.new('teren', me))

    def _drzewa(self):
        if 'drzewa' in self.siatki:
            return self.siatki['drzewa']
        kat = os.path.join(REPO, 'dema', 'budynki-miasta', 'drzewa-liscie')
        G = czytaj_glb(os.path.join(kat, 'drzewa-liscie.glb'))
        ob = bpy.data.images.load(os.path.join(kat, 'liscie.png'))
        lisc, kora = bpy.data.materials.new('lisc'), bpy.data.materials.new('kora')
        nt = lisc.node_tree
        b = nt.nodes['Principled BSDF']
        t = nt.nodes.new('ShaderNodeTexImage')
        t.image = ob
        c = _atr(nt, 'cien')
        nt.links.new(_razy(nt, t.outputs[0], W(nt, c.outputs['Fac']) * 0.75 + 0.2), b.inputs['Base Color'])
        nt.links.new((W(nt, t.outputs[1]).wiecej(0.42)).s, b.inputs['Alpha'])
        b.inputs['Roughness'].default_value = 0.8
        b.inputs['Specular IOR Level'].default_value = 0.15
        kora.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (0.10, 0.075, 0.05, 1)
        wyn = []
        for nm in sorted(G):
            if not nm.endswith('lod1'):
                continue
            A, idx = G[nm][0]
            P = np.stack([A['POSITION'][:, 0], -A['POSITION'][:, 2], A['POSITION'][:, 1]], 1)
            me = bpy.data.meshes.new(nm)
            me.from_pydata(P.tolist(), [], idx.tolist())
            me.materials.append(kora); me.materials.append(lisc)
            C = A['COLOR_0']
            me.polygons.foreach_set('material_index', (C[idx[:, 0], 1] > 0.5).astype(np.int32))
            uv = me.uv_layers.new(name='uv')
            q = A['TEXCOORD_0'][idx.ravel()].copy()
            q[:, 1] = 1 - q[:, 1]
            uv.data.foreach_set('uv', q.astype(np.float32).ravel())
            me.attributes.new('cien', 'FLOAT', 'POINT').data.foreach_set('value', C[:, 0].astype(np.float32))
            Nn = np.stack([A['NORMAL'][:, 0], -A['NORMAL'][:, 2], A['NORMAL'][:, 1]], 1)
            me.polygons.foreach_set('use_smooth', np.ones(len(idx), bool))
            me.normals_split_custom_set_from_vertices([tuple(v / max(np.linalg.norm(v), 1e-9)) for v in Nn])
            wyn.append(me)
        self.siatki['drzewa'] = wyn
        return wyn

    def las(self, n, x0, x1, y0, y1, wolno=lambda x, y: True, ziarno=1, skala=(0.8, 1.25), odstep=5.5):
        rnd, siatka, D = random.Random(ziarno), {}, self._drzewa()
        k = 0
        for _ in range(n * 6):
            if k >= n:
                break
            x, y = rnd.uniform(x0, x1), rnd.uniform(y0, y1)
            c = (int(x // odstep), int(y // odstep))
            if not wolno(x, y) or any((c[0] + i, c[1] + j) in siatka for i in (0, 1, -1) for j in (0,)):
                continue
            siatka[c] = 1
            o = bpy.data.objects.new('drzewo', D[rnd.randrange(len(D))])
            s = rnd.uniform(*skala)
            o.location, o.rotation_euler, o.scale = (x, y, self.wys(x, y) - 0.2), (0, 0, rnd.uniform(0, 6.28)), (s, s, s * rnd.uniform(0.9, 1.1))
            self.sc.collection.objects.link(o)
            k += 1
        return k

    def czlowiek(self, x, y, z=None):
        bpy.ops.mesh.primitive_cylinder_add(vertices=10, radius=0.28, depth=1.8, location=(x, y, (self.wys(x, y) if z is None else z) + 0.9))
        m = bpy.data.materials.get('czlowiek') or bpy.data.materials.new('czlowiek')
        m.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (0.7, 0.12, 0.05, 1)
        bpy.context.object.data.materials.append(m)

    # ---------------------------------------------------------------- kadr
    def kadr(self, plik, cel=(0, 0, 0), odl=300, az=235, el=45, fov=30, orto=None, rozm=None):
        """`az` [°] — skąd patrzy kamera (270 — od frontu −Y), `el` — wysokość kąta, `orto` — szerokość kadru w metrach."""
        sc = self.sc
        if rozm:
            sc.render.resolution_x, sc.render.resolution_y = rozm
        c = bpy.data.cameras.new('kamera')
        o = bpy.data.objects.new('kamera', c)
        sc.collection.objects.link(o)
        c.sensor_fit, c.angle, c.clip_start, c.clip_end = 'HORIZONTAL', math.radians(fov), max(0.5, odl * 0.02), 12000
        if orto:
            c.type, c.ortho_scale = 'ORTHO', orto
        a, e, cel = math.radians(az), math.radians(el), Vector(cel)
        o.location = cel + odl * Vector((math.cos(e) * math.cos(a), math.cos(e) * math.sin(a), math.sin(e)))
        o.rotation_euler = (cel - o.location).to_track_quat('-Z', 'Y').to_euler()
        sc.camera = o
        os.makedirs(os.path.dirname(os.path.abspath(plik)), exist_ok=True)
        sc.render.filepath = os.path.abspath(plik)
        bpy.ops.render.render(write_still=True)
        print('KADR %5.1f s  %s' % (time.time() - self.t0, plik), flush=True)
