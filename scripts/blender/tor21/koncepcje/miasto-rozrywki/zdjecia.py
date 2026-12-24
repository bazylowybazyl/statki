# MIASTO ROZRYWKI · kilka kadrów z jednej sceny (render.py buduje scenę od nowa na każdy kadr, a ta buduje się kilka minut).
#   blender -b --factory-startup --python-exit-code 1 --python zdjecia.py -- [kadry=po_rampie,6_km_dalej] [szer=960] [probki=24] [limit=20] [baza=0] [noc=po_rampie,laguna] [moj="nazwa:x,g,h:x,g,h:fov;…"]
# baza=0 — bez miasta i kadłuba z gry (szybka próba własnych brył). Wynik: .tmp/miasto-rozrywki/atrakcje/calosc/<nazwa>.png (próby z szer < 1600: proby/), inny katalog: do=projekt/kadry.
import ast
import sys
import time
from pathlib import Path
import numpy as np
import bpy

T0 = time.time(); TU = Path(__file__).resolve().parent; WSP = TU.parents[1] / 'wspolne'; sys.dont_write_bytecode = True; sys.path[:0] = [str(TU), str(WSP)]
ARG = dict(a.split('=', 1) for a in (sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []) if '=' in a)
import baza                                                                  # noqa: E402
from blokada import Blokada, MiejsceBudowy                                   # noqa: E402
SZER = int(ARG.get('szer', 1920)); WYS = round(SZER * 9 / 16); WY = baza.WYNIKI.parents[1] / 'miasto-rozrywki' / ARG.get('do', 'atrakcje/calosc') / ('' if SZER >= 1600 else 'proby'); arg = ARG
def log(*a): print(f'[zdjęcia {time.time() - T0:6.1f} s]', *a, flush=True)


zr = (WSP / 'render.py').read_text(encoding='utf-8')
for q in ast.parse(zr).body:                                                 # tonowanie, bloom i ustawienia prosto z render.py, żeby obrazy się nie rozjechały
    if isinstance(q, ast.FunctionDef) and q.name in ('aces', 'srgb', '_zmniejsz', 'bloom', 'ustaw_cycles'): exec(ast.get_source_segment(zr, q))


def noc():
    """Cień planety: Słońce gaśnie, niebo przygasa, zostają lampy miasta, laguna podświetlona od dna i poświata planety."""
    for o in list(baza._kolekcja('Kosmos').objects):
        if o.type == 'LIGHT': o.data.energy *= .045 if o.name == 'Wypełnienie' else 0.0; o.data.color = (.62, .78, 1.0)
    t = bpy.context.scene.world.node_tree; bg = next(q for q in t.nodes if q.type == 'BACKGROUND'); lp, mx = t.nodes.new('ShaderNodeLightPath'), t.nodes.new('ShaderNodeMix'); mx.inputs[2].default_value, mx.inputs[3].default_value = .30, 1.0; t.links.new(lp.outputs['Is Camera Ray'], mx.inputs[0]); t.links.new(mx.outputs[0], bg.inputs['Strength'])
    import planeta; planeta.ustaw_slonce((.985, -.075, .16))
    for m in bpy.data.materials:
        for n in m.node_tree.nodes if m.node_tree else ():
            if n.name.startswith('Noc'): n.outputs[0].default_value = 1.0                                                   # laguna, wodospady palmy, lampy na plażach
            if m.name.startswith('Przyroda') and n.type == 'EMISSION' and not n.inputs[0].links and abs(n.inputs[0].default_value[2] - .285) < .01: n.inputs[0].default_value = (.010, .016, .026, 1.0)      # mgiełka nad wzgórzami nie świeci bez Słońca
    import bryly_swiatel; bryly_swiatel.NOC = True; bryly_swiatel.ustaw_moc()


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True); import koncepcja as K; import wzory
    lista = [(n, K.KADRY[n]()) for n in ARG.get('kadry', ','.join(k for k in K.KADRY) if 'moj' not in ARG else '').split(',') if n]
    for z in ARG.get('moj', '').split(';'):
        if z: n, a, b, f = z.split(':'); v = lambda s: tuple(float(q) for q in s.split(',')); lista.append((n, K._z(v(a), v(b), float(f))))
    baza.zbuduj('centrum', zywe='korona'); baza.S.ped = False; K.zbuduj('centrum', baza, oko=np.asarray(lista[0][1]['oko'], float)); log('koncepcja gotowa')
    if ARG.get('baza') != '0': baza.zastosuj(); log('miasto z gry')
    else:
        wz = bpy.context.view_layer.layer_collection.children.get('Wzory')
        if wz: wz.exclude = True
    ustaw_cycles(int(ARG.get('probki', 96))); WY.mkdir(parents=True, exist_ok=True)
    dzien = len(lista); lista += [(n, K.KADRY[n]()) for n in ARG.get('noc', '').split(',') if n]
    for nr, (n, k) in enumerate(lista):
        if nr == dzien: noc()
        if nr >= dzien: n += '-noc'
        for o in [o for o in bpy.data.objects if o.name.startswith(('Kamera', 'Atlas ·', 'Okręt gracza'))]: bpy.data.objects.remove(o)
        przed = set(bpy.data.objects)
        if k.get('okret') is not None: baza.atlas(k['okret'])
        moje = set(bpy.data.objects) - przed; baza.ustaw_kamere(k, SZER, WYS)
        kam = bpy.context.scene.camera; kam.data.clip_start = k.get('blisko', 8.0); K.ustaw_ruch(n.removesuffix('-noc'), log)
        if nr: wzory.obrazki(np.asarray(k['oko'], float))
        bpy.context.view_layer.update(); sc = bpy.context.scene; exr = WY / f'{n}.exr'; r = sc.render.image_settings; r.file_format = 'OPEN_EXR'; r.color_mode = 'RGB'; r.color_depth = '16'; sc.render.filepath = str(exr); log(n, 'gotowy do renderu')
        with Blokada(log=log): t = time.time(); bpy.ops.render.render(write_still=True); t = time.time() - t
        im = bpy.data.images.load(str(exr)); im.colorspace_settings.name = 'Non-Color'; px = np.empty(4 * SZER * WYS, np.float32); im.pixels.foreach_get(px); o = np.nan_to_num(px.reshape(WYS, SZER, 4)[..., :3], nan=0, posinf=60); wy = srgb(aces(bloom(o))); bpy.data.images.remove(im)
        out = bpy.data.images.new('wynik', SZER, WYS, alpha=False); out.colorspace_settings.name = 'Non-Color'; px[:] = 1; px.reshape(WYS, SZER, 4)[..., :3] = wy; out.pixels.foreach_set(px); out.filepath_raw = str(WY / f'{n}.png'); out.file_format = 'PNG'; out.save(); bpy.data.images.remove(out); exr.unlink(); log(f'{n}: render {t:.1f} s, średnia jasność {float((np.clip(wy, 0, 1) @ np.array([.2126, .7152, .0722])).mean()):.3f}')
        for o in moje:
            if o.name in bpy.data.objects: bpy.data.objects.remove(o)
    log('koniec')


with MiejsceBudowy(log=log): main()
