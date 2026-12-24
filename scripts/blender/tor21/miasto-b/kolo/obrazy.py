# Obrazy kontrolne w Cycles z materiałem i światłem z bazy toru 21 (te same co w obrazach projektu), bez miasta z gry.
#   python podglad.py <kadr> …   potem:
#   blender -b --factory-startup --python-exit-code 1 --python obrazy.py -- kadry=6_km_dalej,park [noc=park] [szer=960] [probki=24]
# Wynik: .tmp/miasto-b/kolo/<kadr>-cycles[-noc].png. Kolejka na pamięć i kartę: blokada.py (jedna scena naraz na całym komputerze).
import ast
import json
import sys
import time
from pathlib import Path
import bpy
import numpy as np

T0 = time.time(); TU = Path(__file__).resolve().parent; WSP = TU.parents[1] / 'wspolne'; PROJ = TU.parents[1] / 'koncepcje/miasto-rozrywki'; REPO = TU.parents[4]; sys.dont_write_bytecode = True; sys.path[:0] = [str(PROJ), str(WSP)]
ARG = dict(a.split('=', 1) for a in sys.argv[sys.argv.index('--') + 1:] if '=' in a); SZER = int(ARG.get('szer', 1920)); WYS = round(SZER * 9 / 16); SC = REPO / '.tmp/miasto-b/kolo/scena'; WY = SC.parent
import baza                                                                  # noqa: E402
from blokada import Blokada, MiejsceBudowy                                   # noqa: E402
def log(*a): print(f'[koło {time.time() - T0:6.1f} s]', *a, flush=True)
for q in ast.parse((WSP / 'render.py').read_text(encoding='utf-8')).body:
    if isinstance(q, ast.FunctionDef) and q.name in ('aces', 'srgb', '_zmniejsz', 'bloom', 'ustaw_cycles'): exec(ast.get_source_segment((WSP / 'render.py').read_text(encoding='utf-8'), q))
for q in ast.parse((PROJ / 'zdjecia.py').read_text(encoding='utf-8')).body:
    if isinstance(q, ast.FunctionDef) and q.name == 'noc': exec(ast.get_source_segment((PROJ / 'zdjecia.py').read_text(encoding='utf-8'), q).replace('import bryly_swiatel; bryly_swiatel.NOC = True; bryly_swiatel.ustaw_moc()', 'pass'))
arg = ARG


def szyba():
    m = bpy.data.materials.new('Szkło'); t = m.node_tree; t.nodes.clear(); a, b, x, o, w = (t.nodes.new(n) for n in ('ShaderNodeBsdfTransparent', 'ShaderNodeBsdfGlossy', 'ShaderNodeMixShader', 'ShaderNodeOutputMaterial', 'ShaderNodeLayerWeight')); a.inputs[0].default_value = (.86, .95, .95, 1); b.inputs[1].default_value = .06; w.inputs[0].default_value = .35; t.links.new(w.outputs[1], x.inputs[0]); t.links.new(a.outputs[0], x.inputs[1]); t.links.new(b.outputs[0], x.inputs[2]); t.links.new(x.outputs[0], o.inputs[0]); return m


def wstaw(kadr):
    import przyroda as P
    S = json.loads((SC / f'{kadr}.json').read_text()); V = np.frombuffer((SC / f'{kadr}.bin').read_bytes(), '<f4').reshape(-1, 10); G = {0: [], 1: [], 2: []}
    for e in S['egz']: od, n = S['siatki'][e[0]]; M = np.array(e[1:10]).reshape(3, 3); q = V[od:od + n]; p = q[:, :3] @ M.T + e[10:13]; nr = q[:, 3:6] @ np.linalg.inv(M); G[e[13]].append((p, nr, q[:, 6:10]))
    for k, L in G.items():
        if not L: continue
        p, nr, c = (np.concatenate([q[i] for q in L]) for i in range(3)); c = c.copy(); c[np.abs(c[:, 3] - .52) < .01, 3] = 0
        if k == 2: s = .5 + .5 * np.sin((p[:, 0] * .8 + p[:, 1] * .55) / 190 * 6.28 + p[:, 2] / 41); c = np.column_stack([.010 + .012 * s, .055 + .06 * s, .095 + .07 * s, 0 * s + .81])
        v = P.na_scene(p[:, 0], p[:, 1], p[:, 2]); i = np.arange(len(v)).reshape(-1, 3)[:, ::-1].ravel(); me = baza.siatka(f'Koło {k}', v, i, [('Color', 'FLOAT_COLOR', c)], szyba() if k == 1 else baza.material_kodow(), plaskie=False); nr = nr * (1, -1, 1); nr = nr / np.linalg.norm(nr, axis=1, keepdims=True); me.shade_smooth(); me.normals_split_custom_set(nr[i].astype(np.float32).tolist()); o = bpy.data.objects.new(f'Koło {k}', me); bpy.context.scene.collection.objects.link(o)
    return S['kamera']


def main():
    import przyroda as P
    bpy.ops.wm.read_factory_settings(use_empty=True); baza.zbuduj('centrum', zywe='korona'); baza.S.ped = False; ustaw_cycles(int(ARG.get('probki', 48))); log('baza'); LI = [(k, False) for k in ARG.get('kadry', '').split(',') if k] + [(k, True) for k in ARG.get('noc', '').split(',') if k]; ciemno = False
    for kadr, nocny in LI:
        for o in [o for o in bpy.data.objects if o.name.startswith(('Kamera', 'Koło '))]: m = o.data; bpy.data.objects.remove(o); (bpy.data.meshes.remove(m) if isinstance(m, bpy.types.Mesh) else None)
        if nocny and not ciemno: noc(); ciemno = True
        K = wstaw(kadr); baza.ustaw_kamere(P.kadr(K['oko'], K['cel'], K['fov']), SZER, WYS); bpy.context.scene.camera.data.clip_start = 1.0; bpy.context.view_layer.update(); sc = bpy.context.scene; n = f'{kadr}-cycles' + ('-noc' if nocny else ''); exr = WY / f'{n}.exr'; r = sc.render.image_settings; r.file_format = 'OPEN_EXR'; r.color_mode = 'RGB'; r.color_depth = '16'; sc.render.filepath = str(exr); log(n, 'gotowy')
        with Blokada(log=log): t = time.time(); bpy.ops.render.render(write_still=True); t = time.time() - t
        im = bpy.data.images.load(str(exr)); im.colorspace_settings.name = 'Non-Color'; px = np.empty(4 * SZER * WYS, np.float32); im.pixels.foreach_get(px); o = np.nan_to_num(px.reshape(WYS, SZER, 4)[..., :3], nan=0, posinf=60); wy = srgb(aces(bloom(o))); bpy.data.images.remove(im); out = bpy.data.images.new('wynik', SZER, WYS, alpha=False); out.colorspace_settings.name = 'Non-Color'; px[:] = 1; px.reshape(WYS, SZER, 4)[..., :3] = wy; out.pixels.foreach_set(px); out.filepath_raw = str(WY / f'{n}.png'); out.file_format = 'PNG'; out.save(); bpy.data.images.remove(out); exr.unlink(); log(n, f'render {t:.1f} s')


with MiejsceBudowy(log=log): main()
