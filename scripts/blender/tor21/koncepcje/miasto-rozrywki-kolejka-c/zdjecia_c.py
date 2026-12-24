# „WIELKI PRĄD” · obrazy z Blendera: scena miasta rozrywki (koncepcje/miasto-rozrywki, bez zmian) + bryły kolejki i parku. Kilka kadrów z jednej sceny.
#   blender -b --factory-startup --python-exit-code 1 --python zdjecia_c.py -- [kadry=gra_01,gra_16,park,sklad] [noc=gra_16,park] [szer=1920] [probki=96] [t=120] [baza=0] [bez=zieleń,…]
# Wynik: .tmp/miasto-rozrywki/atrakcje/kolejka-c/<nazwa>.png (próby z szer < 1600: proby/). Jedna scena w pamięci (MiejsceBudowy) i jeden render na karcie (Blokada).
import ast
import os
import sys
import time
from pathlib import Path
import numpy as np
import bpy

T0 = time.time(); TU = Path(__file__).resolve().parent; MR = TU.parent / 'miasto-rozrywki'; WSP = TU.parents[1] / 'wspolne'; sys.dont_write_bytecode = True; sys.path[:0] = [str(TU), str(MR), str(WSP)]
ARG = dict(a.split('=', 1) for a in (sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []) if '=' in a)
if 'bez' in ARG: os.environ['MR_BEZ'] = ARG['bez']
import baza                                                                  # noqa: E402
from blokada import Blokada, MiejsceBudowy                                   # noqa: E402
SZER = int(ARG.get('szer', 1920)); WYS = round(SZER * 9 / 16); WY = TU.parents[4] / '.tmp/miasto-rozrywki/atrakcje/kolejka-c' / ('' if SZER >= 1600 else 'proby'); CZAS = float(ARG.get('t', 120)); arg = ARG
def log(*a): print(f'[zdjęcia C {time.time() - T0:6.1f} s]', *a, flush=True)


for plik, nazwy in ((WSP / 'render.py', ('aces', 'srgb', '_zmniejsz', 'bloom', 'ustaw_cycles')), (MR / 'zdjecia.py', ('noc',))):      # tonowanie i noc te same co w obrazach miasta
    zr = plik.read_text(encoding='utf-8')
    for q in ast.parse(zr).body:
        if isinstance(q, ast.FunctionDef) and q.name in nazwy: exec(ast.get_source_segment(zr, q))


def kadry():
    import koncepcja as KM, kolejka as K, park as PK
    def przy_skladzie():
        """Rozbieg po lagunie zachodniej: skład 134 m/s tuż nad wodą, w tle „Łodzik” i Koło. Chwila t jest dobrana tak, żeby skład był właśnie tutaj."""
        return KM._z((4480, 872, 58), (5010, 1078, 44), 40)
    cx, cg = PK.S
    return {'gra_01': lambda: KM._gra(1500.0), 'gra_06': lambda: KM._gra(6000.0), 'gra_12': lambda: KM._gra(12000.0), 'gra_16': lambda: KM._gra(16000.0), 'gra_21': lambda: KM._gra(21000.0),
            'park': lambda: KM._z((cx - 1750, cg - 1030, 300), (cx + 80, cg + 60, 250), 52), 'park_bliski': lambda: KM._z((cx - 560, cg - 840, 96), (cx + 250, cg + 240, 190), 58),
            'sklad': przy_skladzie, 'skok': lambda: KM._z((8300, -900, 250), (11000, 1750, -560), 54), 'grzbiet': lambda: KM._z((cx + 1500, cg + 900, 120), (cx, cg + 1500, 470), 56)}


def chwila(miejsce=(4900., 1085.)):
    """Czas, w którym czoło jednego ze składów jest w danym miejscu planu."""
    import kolejka as K
    T = K.tor(); i = int(np.argmin(np.hypot(T['P'][:, 0] - miejsce[0], T['P'][:, 1] - miejsce[1]) + 1e3 * (T['P'][:, 2] > 80))); return float((K.POSTOJ + T['t'][i]) % ((T['czas'] + K.POSTOJ) / K.N_SKLADOW)) + (T['czas'] + K.POSTOJ) / K.N_SKLADOW


def main():
    global CZAS
    bpy.ops.wm.read_factory_settings(use_empty=True); import koncepcja as KM, wzory, bryly; KD = kadry()
    if 't' not in ARG: CZAS = chwila(); log(f'chwila t = {CZAS:.1f} s')
    lista = [(n, KD[n]()) for n in ARG.get('kadry', 'gra_16,park').split(',') if n]
    baza.zbuduj('centrum', zywe='korona'); baza.S.ped = False; KM.zbuduj('centrum', baza, oko=None); log('miasto gotowe'); bryly.zbuduj(CZAS, log)
    for x, g, w, gat in bryly.drzewa_parku(): wzory.sadz(x, g, bryly.PK.H_PARKU, w, gat)
    wzory.obrazki(np.asarray(lista[0][1]['oko'], float)); log('drzewa')
    if ARG.get('baza') != '0': baza.zastosuj(); log('miasto z gry')
    else:
        wz = bpy.context.view_layer.layer_collection.children.get('Wzory')
        if wz: wz.exclude = True
    ustaw_cycles(int(ARG.get('probki', 96))); WY.mkdir(parents=True, exist_ok=True)
    dzien = len(lista); lista += [(n, KD[n]()) for n in ARG.get('noc', '').split(',') if n]
    for nr, (n, k) in enumerate(lista):
        if nr == dzien: noc()
        if nr >= dzien: n += '-noc'
        for o in [o for o in bpy.data.objects if o.name.startswith(('Kamera', 'Atlas ·', 'Okręt gracza'))]: bpy.data.objects.remove(o)
        przed = set(bpy.data.objects)
        if k.get('okret') is not None: baza.atlas(k['okret'])
        moje = set(bpy.data.objects) - przed; baza.ustaw_kamere(k, SZER, WYS)
        if nr: wzory.obrazki(np.asarray(k['oko'], float))
        bpy.context.view_layer.update(); sc = bpy.context.scene; exr = WY / f'{n}.exr'; r = sc.render.image_settings; r.file_format = 'OPEN_EXR'; r.color_mode = 'RGB'; r.color_depth = '16'; sc.render.filepath = str(exr); log(n, 'gotowy do renderu')
        with Blokada(log=log): t = time.time(); bpy.ops.render.render(write_still=True); t = time.time() - t
        im = bpy.data.images.load(str(exr)); im.colorspace_settings.name = 'Non-Color'; px = np.empty(4 * SZER * WYS, np.float32); im.pixels.foreach_get(px); o = np.nan_to_num(px.reshape(WYS, SZER, 4)[..., :3], nan=0, posinf=60); wy = srgb(aces(bloom(o))); bpy.data.images.remove(im)
        out = bpy.data.images.new('wynik', SZER, WYS, alpha=False); out.colorspace_settings.name = 'Non-Color'; px[:] = 1; px.reshape(WYS, SZER, 4)[..., :3] = wy; out.pixels.foreach_set(px); out.filepath_raw = str(WY / f'{n}.png'); out.file_format = 'PNG'; out.save(); bpy.data.images.remove(out); exr.unlink(); log(f'{n}: render {t:.1f} s')
        for o in moje:
            if o.name in bpy.data.objects: bpy.data.objects.remove(o)
    log('koniec')


with MiejsceBudowy(log=log): main()
