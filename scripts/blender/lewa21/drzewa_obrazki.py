# DRZEWA W OBRAZACH Z BLENDERA takie jak w grze: obrazki gatunków z `assets/terra-nova/tor21-drzewa` (barwa, normalne, krycie z ośmiu stron i trzech wysokości)
# na płytkach zwróconych do kamery, ten sam wzór co `src/3d/dworzec21/drzewa.js`. Graniaste bryły koron z generatorów to daleki plan (od 2,5 km), z bliska ich nie ma.
import json
from pathlib import Path
import numpy as np
import bpy

REPO = next(p for p in Path(__file__).resolve().parents if (p / '.git').exists()); KAT = REPO / 'assets/terra-nova/tor21-drzewa'
O = json.loads((KAT / 'drzewa.json').read_text(encoding='utf-8')); NR = {g['nazwa']: i for i, g in enumerate(O['gatunki'])}
los = lambda x, y, z, k: np.modf(np.abs(np.sin(x * 12.9898 + y * 78.233 + z * 37.719 + k * 11.135) * 43758.5453))[0]


def material():
    m = bpy.data.materials.get('Drzewa z obrazków')
    if m: return m
    m = bpy.data.materials.new('Drzewa z obrazków'); m.use_nodes = True; N, L = m.node_tree.nodes, m.node_tree.links; N.clear(); n = lambda t, **o: [None, N.new(t)][1]
    def obraz(plik, przestrzen, dx=0.0, sx=1.0):
        uv, mp, t = n('ShaderNodeUVMap'), n('ShaderNodeMapping'), n('ShaderNodeTexImage'); uv.uv_map = 'UV'; mp.inputs['Location'].default_value = (dx, 0, 0); mp.inputs['Scale'].default_value = (sx, 1, 1); t.image = bpy.data.images.load(str(KAT / plik), check_existing=False); t.image.colorspace_settings.name = przestrzen; L.new(uv.outputs[0], mp.inputs[0]); L.new(mp.outputs[0], t.inputs[0]); return t.outputs[0]
    b = obraz('barwa.webp', 'sRGB'); px, py, a = (obraz('ksztalt.webp', 'Non-Color', i / 3, 1 / 3) for i in range(3))
    at = lambda q: (lambda k: (setattr(k, 'attribute_name', q), k.outputs['Vector'])[1])(n('ShaderNodeAttribute'))
    def licz(op, *w):
        k = n('ShaderNodeMath'); k.operation = op
        for i, v in enumerate(w): L.new(v, k.inputs[i]) if not isinstance(v, (int, float)) else setattr(k.inputs[i], 'default_value', v)
        return k.outputs[0]
    def wek(op, p, q):
        k = n('ShaderNodeVectorMath'); k.operation = op; L.new(p, k.inputs[0]); L.new(q, k.inputs['Scale'] if op == 'SCALE' else k.inputs[1]); return k.outputs[0]
    x, y = (licz('SUBTRACT', licz('MULTIPLY', v, 2.0), 1.0) for v in (px, py)); z = licz('SQRT', licz('MAXIMUM', licz('SUBTRACT', 1.0, licz('ADD', licz('MULTIPLY', x, x), licz('MULTIPLY', y, y))), .02))
    norm = wek('ADD', wek('ADD', wek('SCALE', at('Prawo'), x), wek('SCALE', at('Gora'), y)), wek('SCALE', at('Oko'), z)); ton = wek('MULTIPLY', b, at('Ton'))
    d, tr, pr, mi, mx, wy = n('ShaderNodeBsdfDiffuse'), n('ShaderNodeBsdfTranslucent'), n('ShaderNodeBsdfTransparent'), n('ShaderNodeMixShader'), n('ShaderNodeMixShader'), n('ShaderNodeOutputMaterial')
    L.new(ton, d.inputs[0]); L.new(norm, d.inputs['Normal']); L.new(ton, tr.inputs[0]); mi.inputs[0].default_value = .28; L.new(d.outputs[0], mi.inputs[1]); L.new(tr.outputs[0], mi.inputs[2]); L.new(licz('GREATER_THAN', a, .5), mx.inputs[0]); L.new(pr.outputs[0], mx.inputs[1]); L.new(mi.outputs[0], mx.inputs[2]); L.new(mx.outputs[0], wy.inputs[0]); return m


def wstaw(kolekcja, lista, oko, nazwa='Drzewa'):
    """`lista` — [(x, y, z, wysokość, promień korony, gatunek)] w układzie sceny, `oko` — kamera."""
    if not lista: return None
    P = np.array([q[:5] for q in lista], float); g = np.array([NR[q[5]] for q in lista]); n = len(P); h = P[:, 3]; sz = P[:, 4] / np.array([O['gatunki'][i]['promien'] for i in g]); X = P[:, :3]
    ku = np.asarray(oko, float) - X - np.column_stack([0 * h, 0 * h, h / 2]); d = ku / np.linalg.norm(ku, axis=1, keepdims=True); pr = np.column_stack([-d[:, 1], d[:, 0] + 1e-9, 0 * h]); pr /= np.linalg.norm(pr, axis=1, keepdims=True); go = np.cross(d, pr); L = lambda k: los(P[:, 0], P[:, 1], P[:, 2], k)
    el = np.degrees(np.arcsin(np.clip(d[:, 2], 0, 1))); ie = np.clip(np.floor(np.where(el < 30, el / 30, (el - 30) / 35 + 1) + .5 + (L(7) - .5) * .5), 0, 2).astype(int); st = np.floor(L(5) * O['strony']).astype(int)
    k = np.array([[O['gatunki'][a]['a'], *O['gatunki'][a]['kadry'][b], np.sin(np.radians(O['wysokosci'][b]))] for a, b in zip(g, ie)]); K, Z = O['komorka'], O['zapas'] - 1; zap = (K - 2 * Z) / (K - 2 * O['zapas']); pion = h * (1 - k[:, 3]) + sz * k[:, 3]
    kol, wie = O['kolumny'] * O['strony'], -(-len(O['gatunki']) // O['kolumny']) * len(O['wysokosci']); V, UV = [], []
    for cx, cy in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
        V.append(X + d * np.minimum(h, sz)[:, None] * .16 + pr * (cx * k[:, 0] * zap * sz)[:, None] + go * ((k[:, 1] + cy * k[:, 2] * zap) * pion)[:, None]); u = Z / K + (1 - 2 * Z / K) * (cx * .5 + .5); v = 1 - Z / K - (1 - 2 * Z / K) * (cy * .5 + .5)
        UV.append(np.column_stack([((g % O['kolumny']) * O['strony'] + st + u) / kol, 1 - ((g // O['kolumny']) * len(O['wysokosci']) + ie + v) / wie]))
    V = np.stack(V, 1).reshape(-1, 3); UV = np.stack(UV, 1).reshape(-1, 2); me = bpy.data.meshes.new(nazwa); me.from_pydata(V.tolist(), [], np.arange(4 * n).reshape(-1, 4).tolist()); uv = me.uv_layers.new(name='UV'); uv.data.foreach_set('uv', UV.astype('f4').ravel())
    t = 2.3 * (.72 + .5 * L(2))[:, None] * np.column_stack([.88 + .3 * L(3), 0 * h + 1, .85 + .3 * L(4)])
    for q, w in (('Prawo', pr), ('Gora', go), ('Oko', d), ('Ton', t)): a = me.attributes.new(q, 'FLOAT_VECTOR', 'POINT'); a.data.foreach_set('vector', np.repeat(w, 4, 0).astype('f4').ravel())
    me.materials.append(material()); o = bpy.data.objects.new(nazwa, me); kolekcja.objects.link(o); bpy.context.scene.cycles.transparent_max_bounces = 48; return o


def bez_koron(b):
    """Bufor bez graniastych koron i pni zastępczych (`drobne.drzewo`)."""
    import barwy_lewa as B
    for i, m in enumerate(b.m): w = ~np.isin(m, B.barwy.KORONY); b.p[i], b.n[i], b.m[i] = b.p[i][w], b.n[i][w], m[w]
    return b
