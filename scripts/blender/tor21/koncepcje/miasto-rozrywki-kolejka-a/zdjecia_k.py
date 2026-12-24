# KOLEJKA „PASAT” i PARK „RAFA” · obrazy z Blendera: scena miasta rozrywki (koncepcje/miasto-rozrywki, bez zmian) + bryły z budowa.py.
#   blender -b --factory-startup --python-exit-code 1 --python zdjecia_k.py -- [kadry=kanal_03,park] [noc=kanal_14] [szer=1920] [probki=96] [baza=0]
# Wynik: .tmp/miasto-rozrywki/atrakcje/kolejka-a/blender/<nazwa>.png (próby z szer < 1600: proby/). Jeden proces, przez MiejsceBudowy i Blokadę.
import ast
import sys
import time
from pathlib import Path
import numpy as np
import bpy

T0 = time.time(); TU = Path(__file__).resolve().parent; MR = TU.parent / 'miasto-rozrywki'; WSP = TU.parents[1] / 'wspolne'; sys.dont_write_bytecode = True; sys.path[:0] = [str(TU), str(MR), str(WSP)]
ARG = dict(a.split('=', 1) for a in (sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []) if '=' in a)
import baza                                                                  # noqa: E402
from blokada import Blokada, MiejsceBudowy                                   # noqa: E402
SZER = int(ARG.get('szer', 1920)); WYS = round(SZER * 9 / 16); WY = TU.parents[4] / '.tmp/miasto-rozrywki/atrakcje/kolejka-a' / ('blender' if SZER >= 1600 else 'proby'); arg = ARG
def log(*a): print(f'[kolejka {time.time() - T0:6.1f} s]', *a, flush=True)


zr = (WSP / 'render.py').read_text(encoding='utf-8')
for q in ast.parse(zr).body:                                                 # tonowanie, bloom i ustawienia prosto z render.py
    if isinstance(q, ast.FunctionDef) and q.name in ('aces', 'srgb', '_zmniejsz', 'bloom', 'ustaw_cycles'): exec(ast.get_source_segment(zr, q))
zz = (MR / 'zdjecia.py').read_text(encoding='utf-8'); exec(ast.get_source_segment(zz, next(q for q in ast.parse(zz).body if isinstance(q, ast.FunctionDef) and q.name == 'noc')))      # ta sama noc co w obrazach miasta


def _przy(Q, x, tyl, bok, gora):
    """Oko przy belce w miejscu x: `tyl` metrów za punktem wzdłuż toru, `bok` w bok, `gora` nad nim; cel 60 m nad belką."""
    b = Q.kolejka()['belka']; j = int(np.searchsorted(b['os'][:b['petla'][0], 0], x)); P = b['os'][j]; T = b['T'][j]; L = np.cross(T, (0, 0, 1.0)); L /= np.linalg.norm(L); return tuple(P - T * tyl + L * bok + (0, 0, gora)), tuple(P + (0, 0, 30))


def kadry():
    import koncepcja as K, kolejka as Q
    o = Q.kolejka()['obieg']; p = o['pocz']; S = Q.kolejka()['belka']['os']; i0 = Q.kolejka()['belka']['petla'][0]
    def t_w(x, wsch=True): j = int(np.searchsorted(S[:i0, 0], x)); return float(o['t'][p[1] + j] if wsch else o['t'][p[3] + len(S) - 1 - j])     # chwila, w której czoło składu nr 0 jest w x
    return {
        'kanal_03': (K._gra(3000.0), 6.0), 'kanal_06': (K._gra(6000.0), 12.0), 'kanal_14': (K._gra(14000.0), 28.0), 'kanal_19': (K._gra(19000.0), 38.0),
        'belka': (K._z(*_przy(Q, 4700, 300, -170, 95), 50), t_w(4840)),                          # belka, maszt i skład z bliska
        'belka2': (K._z(*_przy(Q, 15080, -330, 210, 70), 52), t_w(15000, False) ),                 # skład zjeżdża z „Bastionu” nad wodę, w tle Wir i Koło
        'park': (K._z((16150, -260, 560), (17700, 1180, 120), 52), 20.0),                        # park znad plaży kanałowej
        'petla': (K._z((17900, 300, 330), (19000, 1400, 470), 54), 20.0),
        'zapadlisko': (K._z((7500, -2150, -250), (10700, 1300, -820), 56), t_w(10700)),           # skład w dolnym łuku Koła
        'stacja': (K._z((16900, 1650, 140), (17500, 2090, 70), 50), 239.0 + 20),
    }


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True); import koncepcja as K; import wzory, budowa
    KD = kadry(); dz = [n for n in ARG.get('kadry', '').split(',') if n]; nc = [n for n in ARG.get('noc', '').split(',') if n]; lista = [(n, *KD[n], False) for n in dz] + [(n, *KD[n], True) for n in nc]
    baza.zbuduj('centrum', zywe='korona'); baza.S.ped = False; K.zbuduj('centrum', baza, oko=np.asarray(lista[0][1]['oko'], float)); log('miasto rozrywki gotowe')
    budowa.belka(); budowa.podpory(); budowa.stacje(); budowa.park(); log('kolejka i park gotowe'); tr = sum(len(o.data.polygons) for o in bpy.data.objects if o.name.startswith('KP ')); log(f'trójkątów kolejki i parku ok. {2 * tr}')
    if ARG.get('baza') != '0': baza.zastosuj(); log('miasto z gry')
    else:
        wz = bpy.context.view_layer.layer_collection.children.get('Wzory')
        if wz: wz.exclude = True
    ustaw_cycles(int(ARG.get('probki', 96))); WY.mkdir(parents=True, exist_ok=True); byla_noc = False
    for nr, (n, k, t, czy_noc) in enumerate(lista):
        if czy_noc and not byla_noc: noc(); byla_noc = True
        if czy_noc: n += '-noc'
        for o in [o for o in bpy.data.objects if o.name.startswith(('Kamera', 'Atlas ·', 'Okręt gracza'))]: bpy.data.objects.remove(o)
        przed = set(bpy.data.objects)
        if k.get('okret') is not None: baza.atlas(k['okret'])
        moje = set(bpy.data.objects) - przed; baza.ustaw_kamere(k, SZER, WYS); budowa.sklady(t); wzory.obrazki(np.asarray(k['oko'], float))
        bpy.context.view_layer.update(); sc = bpy.context.scene; exr = WY / f'{n}.exr'; r = sc.render.image_settings; r.file_format = 'OPEN_EXR'; r.color_mode = 'RGB'; r.color_depth = '16'; sc.render.filepath = str(exr); log(n, 'gotowy do renderu')
        with Blokada(log=log): tt = time.time(); bpy.ops.render.render(write_still=True); tt = time.time() - tt
        im = bpy.data.images.load(str(exr)); im.colorspace_settings.name = 'Non-Color'; px = np.empty(4 * SZER * WYS, np.float32); im.pixels.foreach_get(px); o = np.nan_to_num(px.reshape(WYS, SZER, 4)[..., :3], nan=0, posinf=60); wy = srgb(aces(bloom(o))); bpy.data.images.remove(im)
        out = bpy.data.images.new('wynik', SZER, WYS, alpha=False); out.colorspace_settings.name = 'Non-Color'; px[:] = 1; px.reshape(WYS, SZER, 4)[..., :3] = wy; out.pixels.foreach_set(px); out.filepath_raw = str(WY / f'{n}.png'); out.file_format = 'PNG'; out.save(); bpy.data.images.remove(out); exr.unlink(); log(f'{n}: render {tt:.1f} s')
        for o in moje:
            if o.name in bpy.data.objects: bpy.data.objects.remove(o)
    log('koniec')


with MiejsceBudowy(log=log): main()
