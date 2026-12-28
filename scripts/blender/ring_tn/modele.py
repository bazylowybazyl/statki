# MODELE Z GRY (wieże, mur portu, szyna, platforma, okręty) odczytane przez dekoduj.mjs. Metry gry → kilometry sceny.
import json
from pathlib import Path
import numpy as np
import bpy

DANE = [None]
_gotowe = {}


def surowe(nazwa):
    q = json.loads((DANE[0] / f'{nazwa}.json').read_text(encoding='utf-8')); b = (DANE[0] / f'{nazwa}.bin').read_bytes(); n, t = q['n'], q['t']; F = np.frombuffer(b, '<f4', 10 * n); I = np.frombuffer(b, '<u4', 4 * t, 40 * n)
    return q, F[:3 * n].reshape(n, 3).astype(float), F[3 * n:6 * n].reshape(n, 3).astype(float), F[6 * n:].reshape(n, 4), I[:3 * t].reshape(t, 3), I[3 * t:]


def siatka(nazwa, P, N, C, I, M, materialy):
    me = bpy.data.meshes.new(nazwa); n, t = len(P), len(I); me.vertices.add(n); me.vertices.foreach_set('co', np.asarray(P, 'f4').ravel()); me.loops.add(3 * t); me.loops.foreach_set('vertex_index', np.asarray(I, 'i4').ravel()); me.polygons.add(t); me.polygons.foreach_set('loop_start', np.arange(0, 3 * t, 3, dtype='i4')); me.polygons.foreach_set('material_index', np.asarray(M, 'i4'))
    a = me.attributes.new('Color', 'FLOAT_COLOR', 'POINT'); a.data.foreach_set('color', np.asarray(C, 'f4').ravel())
    for m in materialy: me.materials.append(m)
    me.update(calc_edges=False); me.normals_split_custom_set_from_vertices(np.asarray(N, float).tolist()); return me


def czesc(nazwa, mat, skala=.001):
    """Element ringu z gry jako siatka w kilometrach (X z lotem, Y ku kosmosowi, Z w górę)."""
    if nazwa not in _gotowe: q, P, N, C, I, M = surowe(nazwa); _gotowe[nazwa] = siatka(nazwa, P * skala, N, C, I, M * 0, [mat])
    return _gotowe[nazwa]


def okret(nazwa, skala=.001, jasniej=1.0, silniki=1.0):
    """Okręt gry: GLB ma +X dziób i +Y górę; tu +X dziób, +Y lewa burta, +Z góra."""
    if nazwa in _gotowe: return _gotowe[nazwa]
    q, P, N, C, I, M = surowe(nazwa); obr = lambda v: np.column_stack([v[:, 0], -v[:, 2], v[:, 1]]); mats = []
    for m in q['materialy']:
        x = bpy.data.materials.new(m['nazwa']); x.use_nodes = True; b = x.node_tree.nodes['Principled BSDF']; k = np.array(m['barwa'][:3]) * jasniej; e = np.array(m['emisja']); a = x.node_tree.nodes.new('ShaderNodeAttribute'); a.attribute_name = 'Color'; w = x.node_tree.nodes.new('ShaderNodeVectorMath'); w.operation = 'MULTIPLY'; w.inputs[1].default_value = tuple(k); ton = C[:, 2].max() < .01; mr = x.node_tree.nodes.new('ShaderNodeSeparateColor'); mt = x.node_tree.nodes.new('ShaderNodeMath'); mt.operation = 'MULTIPLY_ADD'; mt.inputs[1].default_value, mt.inputs[2].default_value = 1.1, .45; x.node_tree.links.new(a.outputs['Color'], mr.inputs[0]); x.node_tree.links.new(mr.outputs[0], mt.inputs[0]); x.node_tree.links.new(mt.outputs[0] if ton else a.outputs['Vector'], w.inputs[0]); x.node_tree.links.new(w.outputs[0], b.inputs['Base Color']); b.inputs['Metallic'].default_value = min(m['metal'], .55); b.inputs['Roughness'].default_value = max(m['szorst'], .28)
        if 'Zar' in m['nazwa'] or 'rdzen' in m['nazwa']: e = e * silniki
        if e.max() > 0: b.inputs['Emission Color'].default_value = (*(e / e.max()), 1); b.inputs['Emission Strength'].default_value = min(float(e.max()), 5.0)
        mats.append(x)
    _gotowe[nazwa] = siatka(nazwa, obr(P) * skala, obr(N), C, I, M, mats); return _gotowe[nazwa]


def zgieta(nazwa, mat, poza, od, dl, ile):
    """Przęsła szyny wygięte po krzywej: poza(u) → (punkt, przód, lewo, góra) w osiach sceny. Jedna siatka z `ile` przęseł."""
    q, P, N, C, I, M = surowe(nazwa); L = 1892.0; PP, NN, CC, II = [], [], [], []
    for i in range(ile):
        u = od + (i + .5 + P[:, 0] / L) * dl; X, T, B, G = poza(u); PP.append(X + B * (P[:, 1:2] * .001) + G * (P[:, 2:3] * .001)); NN.append(T * N[:, :1] + B * N[:, 1:2] + G * N[:, 2:3]); CC.append(C); II.append(I + i * len(P))
    return siatka(nazwa + ' zgięta', np.vstack(PP), np.vstack(NN), np.vstack(CC), np.vstack(II), np.zeros(ile * len(I), int), [mat])
