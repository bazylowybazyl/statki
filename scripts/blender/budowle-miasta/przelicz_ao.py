# -*- coding: utf-8 -*-
"""Zacienienie otoczenia (AO) gotowego modelu gry policzone od nowa, bez ruszania siatki: zmienia się tylko czwarta składowa COLOR_0.

Eksporter brał AO w samym wierzchołku. Narożnik ściany stoi zwykle w kącie albo pod listwą, więc dostawał prawie zero, a karta rozciągała
tę ciemność na całą płaszczyznę: białe ściany i zbiorniki robiły się szarobrązowe. Tutaj narożnik trójkąta bierze średnią z drogi do środka
trójkąta (waga rośnie z drogą, jak pole), a wierzchołek średnią ze swoich trójkątów ważoną polem. Punkty całkiem zakryte (płyta działki pod
budynkiem, dach pod ogrodem) się nie liczą, bo nikt ich nie widzi, a wierzchołek nie wychodzi ciemniejszy niż w samym narożniku: bez tego
chodniki i białe dachy robiły się ciemne (poprawka sesji biurowców).

  blender -b --factory-startup --python scripts/blender/budowle-miasta/przelicz_ao.py -- <katalog wyjścia> <model.glb>… [probki=24]
"""
import json
import os
import struct
import sys
import time
import bpy
import numpy as np

GDZIE = (0.02, 0.10, 0.32, 0.55, 0.78)                     # pierwszy punkt to sam narożnik
PODLOGA, ZASIEG = 0.1, 2.5
PARA, SZYBA = 25, 31
TYP = {5120: np.int8, 5121: np.uint8, 5122: np.int16, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}
ILE = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}


def nakladki(P, N, F, rola, ao, grubosc=0.03):
    """Pas tej samej roli położony do 3 cm nad płytą (cień u stóp bryły) nie może być od niej jaśniejszy, bo widać jego brzeg."""
    from mathutils.bvhtree import BVHTree
    plaskie = np.flatnonzero(N[F][:, :, 2].min(1) > 0.999)
    if not len(plaskie):
        return ao
    G = F[plaskie]
    drzewo = BVHTree.FromPolygons([tuple(p) for p in P], [tuple(int(v) for v in t) for t in G])
    ao = ao.copy()
    for v in sorted(set(G.ravel().tolist()), key=lambda i: P[i, 2]):      # od najniższej: pas na pasie bierze już poprawioną wartość
        o, _, i, _ = drzewo.ray_cast((P[v, 0], P[v, 1], P[v, 2] - 0.002), (0, 0, -1), grubosc)
        if o is None:
            continue
        t = G[i]
        if rola[t[0]] != rola[v]:
            continue
        a, b, c = P[t][:, :2]
        m = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1])
        if abs(m) < 1e-9:
            continue
        x = ((b[1] - c[1]) * (o.x - c[0]) + (c[0] - b[0]) * (o.y - c[1])) / m
        y = ((c[1] - a[1]) * (o.x - c[0]) + (a[0] - c[0]) * (o.y - c[1])) / m
        ao[v] = min(ao[v], x * ao[t[0]] + y * ao[t[1]] + (1 - x - y) * ao[t[2]])
    return ao


def policz(P, N, F, rola, probki=24, przezroczyste=None):
    """P, N — wierzchołki (Z w górę), F — trójkąty, rola — numer roli wierzchołka. Zwraca AO wierzchołków 0…1. `przezroczyste` — trójkąty,
    które nie zasłaniają nikogo (para i prawdziwe szyby nie zasłaniają nigdy)."""
    sc = bpy.context.scene
    sc.world = sc.world or bpy.data.worlds.new('ao')
    sc.world.light_settings.distance = ZASIEG
    sc.render.engine, sc.cycles.samples, sc.cycles.device = 'CYCLES', probki, 'CPU'
    T = P[F]
    c = T.mean(1, keepdims=True)
    d = c - T
    g = np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0])
    pole = np.linalg.norm(g, axis=1)
    g = g / np.maximum(pole[:, None], 1e-12)
    rog = d * np.minimum(GDZIE[0], 0.03 / np.maximum(np.linalg.norm(d, axis=2, keepdims=True), 1e-9))      # najwyżej 3 cm od wierzchołka, też na wielkiej płycie
    Q = np.concatenate([T + (rog if k == 0 else d * t) + g[:, None] * 0.004 for k, t in enumerate(GDZIE)])
    waga_t = np.repeat(np.array(GDZIE), len(F) * 3)
    FF = np.tile(F, (len(GDZIE), 1))

    def siatka(nazwa, V, idx):
        me = bpy.data.meshes.new(nazwa)
        me.vertices.add(len(V))
        me.vertices.foreach_set('co', V.astype(np.float32).ravel())
        me.loops.add(len(idx))
        me.loops.foreach_set('vertex_index', idx.astype(np.int32))
        me.polygons.add(len(idx) // 3)
        me.polygons.foreach_set('loop_start', np.arange(0, len(idx), 3, dtype=np.int32))
        me.update()
        o = bpy.data.objects.new(nazwa, me)
        sc.collection.objects.link(o)
        return o, me
    pelny, szkl = bpy.data.materials.new('ao_pelny'), bpy.data.materials.new('ao_szyba')
    szkl.use_nodes = True
    w = szkl.node_tree
    w.nodes.clear()
    w.links.new(w.nodes.new('ShaderNodeBsdfTransparent').outputs[0], w.nodes.new('ShaderNodeOutputMaterial').inputs[0])
    m, me = siatka('ao_model', P, F.ravel())
    me.materials.append(pelny)
    me.materials.append(szkl)
    puszcza = np.isin(rola[F[:, 0]], [PARA, SZYBA])
    if przezroczyste is not None:
        puszcza |= przezroczyste
    me.polygons.foreach_set('material_index', puszcza.astype(np.int32))
    q, mq = siatka('ao_probki', Q.reshape(-1, 3), np.arange(len(FF) * 3))
    mq.polygons.foreach_set('use_smooth', np.ones(len(FF), bool))
    mq.normals_split_custom_set_from_vertices([tuple(x) for x in N[FF].reshape(-1, 3)])
    mq.materials.append(pelny)
    mq.color_attributes.new('ao', 'FLOAT_COLOR', 'POINT')
    mq.color_attributes.active_color = mq.color_attributes['ao']
    q.visible_shadow = False
    bpy.ops.mesh.primitive_plane_add(size=600.0, location=(0, 0, -0.01))
    grunt = bpy.context.active_object
    for x in sc.objects:
        x.hide_render = x not in (m, q, grunt)
    bpy.ops.object.select_all(action='DESELECT')
    q.select_set(True)
    bpy.context.view_layer.objects.active = q
    sc.render.bake.target, sc.render.bake.use_selected_to_active = 'VERTEX_COLORS', False
    bpy.ops.object.bake(type='AO')
    a = np.empty(len(FF) * 12, np.float32)
    mq.color_attributes['ao'].data.foreach_get('color', a)
    a = np.clip(a[0::4], 0, 1)
    waga = np.repeat(np.tile(pole, len(GDZIE)), 3) * waga_t * (a > 0.03)
    S, W = np.bincount(FF.ravel(), a * waga, len(P)), np.bincount(FF.ravel(), waga, len(P))
    wn = np.repeat(pole, 3)
    naroznik = np.bincount(F.ravel(), a[:len(F) * 3] * wn, len(P)) / np.maximum(np.bincount(F.ravel(), wn, len(P)), 1e-12)
    # szew UV albo roli na gładkiej ścianie: kilka wierzchołków w jednym miejscu ma wspólną wartość, inaczej widać granicę cienia
    _, gr = np.unique(np.concatenate([np.round(P / 0.002), np.round(N * 16)], 1).astype(np.int64), axis=0, return_inverse=True)
    gr = gr.ravel()
    S, W = np.bincount(gr, S)[gr], np.bincount(gr, W)[gr]
    ao = np.maximum(np.maximum(S / np.maximum(W, 1e-12), naroznik), PODLOGA)
    ao[rola == SZYBA] = 1.0
    for x in (m, q, grunt):
        bpy.data.objects.remove(x, do_unlink=True)
    return nakladki(P, N, F, rola, ao)


def przelicz(plik, wyj, probki=24):
    """Podmienia AO wszystkich siatek pliku GLB; reszta bajtów zostaje."""
    b = bytearray(open(plik, 'rb').read())
    n = struct.unpack('<I', b[12:16])[0]
    j = json.loads(b[20:20 + n])
    baza = 28 + n

    def widok(i):
        a = j['accessors'][i]
        v = j['bufferViews'][a['bufferView']]
        t, k = TYP[a['componentType']], ILE[a['type']]
        krok = v.get('byteStride') or k * t().itemsize
        od = baza + v.get('byteOffset', 0) + a.get('byteOffset', 0)
        return np.ndarray((a['count'], k), t, b, od, (krok, t().itemsize)), a
    wynik = {}
    for w in j['nodes']:
        if 'mesh' not in w:
            continue
        for p in j['meshes'][w['mesh']]['primitives']:
            A = p['attributes']
            up = lambda q: np.stack([q[:, 0], -q[:, 2], q[:, 1]], 1)
            P, N = up(widok(A['POSITION'])[0].astype(np.float64)), up(widok(A['NORMAL'])[0].astype(np.float64))
            F = widok(p['indices'])[0].astype(np.int64).reshape(-1, 3)
            rola = np.round(widok(A['_ROLA'])[0][:, 0]).astype(int) % 32
            K, a = widok(A['COLOR_0'])
            pelna = 1.0 if K.dtype == np.float32 else float(np.iinfo(K.dtype).max)
            przed = K[:, 3] / pelna
            ao = policz(P, N, F, rola, probki)
            K[:, 3] = np.round(ao * pelna).astype(K.dtype) if pelna > 1 else ao
            wynik[w['name']] = (float(przed.mean()), float(ao.mean()))
    os.makedirs(os.path.dirname(os.path.abspath(wyj)), exist_ok=True)
    open(wyj, 'wb').write(b)
    return wynik


if __name__ == '__main__':
    arg = sys.argv[sys.argv.index('--') + 1:]
    probki = next((int(a.split('=')[1]) for a in arg if a.startswith('probki=')), 24)
    for f in (a for a in arg[1:] if '=' not in a):
        t = time.time()
        bpy.ops.wm.read_factory_settings(use_empty=True)
        w = przelicz(f, os.path.join(arg[0], os.path.basename(f)), probki)
        print('AO %s %.1f s ' % (os.path.basename(f), time.time() - t), ', '.join('%s %.2f → %.2f' % (k, *v) for k, v in w.items()), flush=True)
