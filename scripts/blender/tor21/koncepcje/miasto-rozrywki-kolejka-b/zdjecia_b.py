# GOLFSZTROM I RAFA · kadry z jednej sceny (wzór: miasto-rozrywki/zdjecia.py). Jeden proces, miejsce i karta przez wspólną blokadę.
#   blender -b --factory-startup --python-exit-code 1 --python zdjecia_b.py -- [kadry=a,b] [noc=c] [szer=1920] [probki=96] [limit=30] [baza=1]
# Wynik: .tmp/miasto-rozrywki/atrakcje/kolejka-b/<nazwa>.png (próby z szer < 1600: robocze/proba_<nazwa>.png).
import ast
import sys
import time
import traceback
from pathlib import Path
import numpy as np
import bpy
T0 = time.time(); TU = Path(__file__).resolve().parent; WSP = TU.parents[1] / 'wspolne'; sys.dont_write_bytecode = True; sys.path[:0] = [str(TU), str(TU.parent / 'miasto-rozrywki'), str(WSP)]; sys.stdout.reconfigure(encoding='utf-8')
ARG = dict(a.split('=', 1) for a in (sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []) if '=' in a); arg = ARG
import baza                                                                  # noqa: E402
from blokada import Blokada, MiejsceBudowy                                   # noqa: E402
SZER = int(ARG.get('szer', 1920)); WYS = round(SZER * 9 / 16); WY = baza.REPO / '.tmp/miasto-rozrywki/atrakcje/kolejka-b' if hasattr(baza, 'REPO') else TU.parents[4] / '.tmp/miasto-rozrywki/atrakcje/kolejka-b'; WY = WY if SZER >= 1600 else WY / 'robocze'; PRE = '' if SZER >= 1600 else 'proba_'
def log(*a): print(f'[kolejka-b {time.time() - T0:6.1f} s]', *a, flush=True)
for p_, nazwy in ((WSP / 'render.py', ('aces', 'srgb', '_zmniejsz', 'bloom', 'ustaw_cycles')), (TU.parent / 'miasto-rozrywki/zdjecia.py', ('noc',))):
    zr = p_.read_text(encoding='utf-8')
    for q in ast.parse(zr).body:
        if isinstance(q, ast.FunctionDef) and q.name in nazwy: exec(ast.get_source_segment(zr, q))


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True); import scena as S; S.podmien_uklad(); import koncepcja as K, wzory; log('układ z parkiem'); KD = S.KADRY(); lista = [(n, 0) for n in ARG.get('kadry', '').split(',') if n] + [(n, 1) for n in ARG.get('noc', '').split(',') if n]; pierwszy = KD[lista[0][0]][0]()
    baza.zbuduj('centrum', zywe='korona'); baza.S.ped = False; K.zbuduj('centrum', baza, oko=None); log('miasto rozrywki'); S.postaw_stale(log); log('kolejka i park')
    if ARG.get('baza') != '0': baza.zastosuj(); log('miasto z gry')
    else:
        wz = bpy.context.view_layer.layer_collection.children.get('Wzory')
        if wz: wz.exclude = True
    ustaw_cycles(int(ARG.get('probki', 96))); WY.mkdir(parents=True, exist_ok=True); byla_noc = False; ostatni = None
    for n, nc in lista:
        try:
            if nc and not byla_noc: noc(); byla_noc = True; log('noc')
            f, t, tp = KD[n]; k = f()
            fw = n.startswith('fotel')
            if ostatni != (t, tp, fw): S.postaw_ruch(t, log, tp, fw); ostatni = (t, tp, fw)
            for o in [o for o in bpy.data.objects if o.name.startswith(('Kamera', 'Atlas ·', 'Okręt gracza'))]: bpy.data.objects.remove(o)
            przed = set(bpy.data.objects)
            if k.get('okret') is not None: baza.atlas(k['okret'])
            moje = {o.name for o in set(bpy.data.objects) - przed}; kam = baza.ustaw_kamere(k, SZER, WYS); kam.data.clip_start = k.get('blisko', 8.0); wzory.obrazki(np.asarray(k['oko'], float)); bpy.context.view_layer.update(); nz = n + ('_noc' if nc else ''); sc = bpy.context.scene; exr = WY / f'{PRE}{nz}.exr'; r = sc.render.image_settings; r.file_format = 'OPEN_EXR'; r.color_mode = 'RGB'; r.color_depth = '16'; sc.render.filepath = str(exr)
            with Blokada(log=log): t0 = time.time(); bpy.ops.render.render(write_still=True); t0 = time.time() - t0
            im = bpy.data.images.load(str(exr)); im.colorspace_settings.name = 'Non-Color'; px = np.empty(4 * SZER * WYS, np.float32); im.pixels.foreach_get(px); o = np.nan_to_num(px.reshape(WYS, SZER, 4)[..., :3], nan=0, posinf=60); wy = srgb(aces(bloom(o))); bpy.data.images.remove(im)
            out = bpy.data.images.new('wynik', SZER, WYS, alpha=False); out.colorspace_settings.name = 'Non-Color'; px[:] = 1; px.reshape(WYS, SZER, 4)[..., :3] = wy; out.pixels.foreach_set(px); out.filepath_raw = str(WY / f'{PRE}{nz}.png'); out.file_format = 'PNG'; out.save(); bpy.data.images.remove(out); exr.unlink(); log(f'{nz}: render {t0:.1f} s, średnia jasność {float((np.clip(wy, 0, 1) @ np.array([.2126, .7152, .0722])).mean()):.3f}')
            for q in moje:
                if q in bpy.data.objects: bpy.data.objects.remove(bpy.data.objects[q])
        except Exception: traceback.print_exc(); log('kadr pominięty:', n)
    log('koniec')


with MiejsceBudowy(log=log): main()
