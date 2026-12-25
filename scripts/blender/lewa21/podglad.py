# PODGLĄD SAMYCH MODUŁÓW (bez miasta, lekka scena, kilka sekund):
#   blender -b --factory-startup --python-exit-code 1 --python scripts/blender/lewa21/podglad.py -- co=hala:0:0,hala-czolo:473:0 oko=x,g,z cel=x,g,z fov=40 nazwa=… szer=1280 probki=24 [noc=1] [detal=2] [statki=1]
# `co` — id[:x[:odmiana[:zwrot]]], przecinki; pokład podkłada się sam. Tonowanie i bloom takie jak w `tor21/wspolne/render.py`. Wynik: .tmp/lewa21/poklad/podglad/.
import importlib
import sys
import time
from pathlib import Path
import numpy as np
T0 = time.time(); TU = Path(__file__).resolve().parent; WSP = TU.parent / 'tor21/wspolne'
sys.dont_write_bytecode = True; sys.path[:0] = [str(TU), str(WSP)]
import bpy
from mathutils import Vector
import barwy_lewa
barwy_lewa.do_obrazow()
import baza
import czesci
import drzewa_obrazki as DO
import scena
from blokada import Blokada, LekkaPraca, wspolne_repo
from klocki import *
arg = dict(a.split('=', 1) for a in sys.argv[sys.argv.index('--') + 1:]); NOC = arg.get('noc') == '1'
R = {'__file__': str(WSP / 'render.py'), '__name__': 'render_wzory'}; exec(compile((WSP / 'render.py').read_text(encoding='utf-8').split('\nwith MiejsceBudowy')[0], 'render.py', 'exec'), R)


def swiat():
    w = bpy.data.worlds.new('Świat'); bpy.context.scene.world = w; w.use_nodes = True; t = w.node_tree.nodes['Background']; t.inputs[0].default_value = (.010, .016, .034, 1) if NOC else (.05, .075, .13, 1); t.inputs[1].default_value = .55 if NOC else 1.0
    kier = tuple(float(v) for v in arg.get('slonce', '-0.55,0.36,0.756').split(','))
    for n, k, moc, kat, barwa in (('Słońce', kier, .80 * (.004 if NOC else 1), .006, (1, .97, .925)), ('Wypełnienie', (-.35, .80, .48), .20 * (.05 if NOC else 1), .7, (.84, .92, 1))):
        l = bpy.data.lights.new(n, 'SUN'); l.energy = np.pi * moc; l.angle = kat; l.color = barwa; o = bpy.data.objects.new(n, l); bpy.context.scene.collection.objects.link(o); o.rotation_mode = 'QUATERNION'; o.rotation_quaternion = Vector(k).to_track_quat('Z', 'Y')


def plyta(x0, x1, g0, g1):
    """Pokład pod modułem: płyty 59 m w dwóch tonach."""
    b = Bufor(); d = 59.125; a, c = np.meshgrid(np.arange(np.floor(x0 / d), np.ceil(x1 / d)) * d, np.arange(np.floor(g0 / d), np.ceil(g1 / d)) * d, indexing='ij'); a, c = a.ravel(), c.ravel(); r = np.random.default_rng(4)
    pas(b, a + .5, a + d - .5, c + .5, c + d - .5, Z0 - .05, np.where(r.random(len(a)) < .16, PLYTA_S, PLYTA)); pas(b, x0 - 60, x1 + 60, g0 - 60, g1 + 60, Z0 - 1, STAL); return b


def statki_na_probe(kol, id_, x0):
    """Trzy z czterech łóż zajęte: jacht i kurier z zestawu toru, reszta z małych statków w różnych malowaniach."""
    import parking as PK, statki, zlozenie
    for x, g, kat, dl, sz, nr in PK.loza(id_.split('-')[1]):
        if (nr * 7 + 3) % 4 == 0: continue
        n = {480: ('jacht',), 260: ('statek-150', 'statek-220'), 110: ('statek-38', 'statek-62', 'statek-96', 'kurier')}[dl]; id2 = n[(nr * 5 + nr // 3) % len(n)]; z = PK.WIERZCH
        if id2 in ('jacht', 'kurier'): w = statki.wczytaj(id2); d = statki.wymiary(id2); z -= float(d[0][2]) if np.ndim(d[0]) else -d[2] / 2
        else: w = zlozenie.statek(id2, (nr * 5 + 2) % 12)
        o = w.copy(); o.location = (x + x0, g, z); o.rotation_euler = (0, 0, kat); kol.objects.link(o)


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True); swiat(); kol = bpy.context.scene.collection; det = int(arg.get('detal', 2)); w = [0, 0, 1e9, -1e9]; wz = {}; naj = [1e9, -1e9, 1e9, -1e9]
    for q in arg['co'].split(','):
        id_, x, odm, zw = (q.split(':') + ['0', '0', '1'])[:4] if q.count(':') < 3 else q.split(':'); x, odm, zw = float(x), int(odm), int(zw); k = (id_, odm, zw)
        if arg.get('gra') and k not in wz:
            import zlozenie; o0 = zlozenie.z_zestawu(id_, 2 - det, wspolne_repo() / '.tmp/lewa21/raw-lewa')
            wz[k] = (o0, czesci.CZESCI[id_](det, odm))
        elif k not in wz: b = czesci.CZESCI[id_](det, odm); b = b.lustro() if zw < 0 else b; wz[k] = (scena.obiekt(f'{id_} {odm} {zw}', DO.bez_koron(barwy_lewa.bez_ekranow(b)), 1), b); print(id_, b.trojkaty(), 'trójkątów', flush=True)
        o0, b = wz[k]; o = o0.copy(); o.location = (x, 0, 0); kol.objects.link(o); P = b.tablice()[0].reshape(-1, 3); naj = [min(naj[0], P[:, 0].min() + x), max(naj[1], P[:, 0].max() + x), min(naj[2], P[:, 1].min()), max(naj[3], P[:, 1].max())]
        if b.drzewa and arg.get('drzewa') != '0': DO.wstaw(kol, [(u + x, *r) for u, *r in b.drzewa], [float(v) for v in arg['oko'].split(',')], f'Drzewa {id_} {x:.0f}')
        if arg.get('statki') == '1' and id_.startswith('parking-') and id_ != 'parking-koniec': statki_na_probe(kol, id_, x)
    m = float(arg.get('plyta', 500))
    if m > 0: o = scena.obiekt('Pokład', plyta(naj[0] - m, naj[1] + m, naj[2] - m, naj[3] + m), 1); kol.objects.link(o)
    wzk = bpy.context.view_layer.layer_collection.children.get('Wzory')
    if wzk: wzk.exclude = True
    oko, cel = (Vector([float(v) for v in arg[k].split(',')]) for k in ('oko', 'cel')); c = bpy.data.cameras.new('K'); o = bpy.data.objects.new('K', c); kol.objects.link(o); c.sensor_fit = 'VERTICAL'; c.angle = np.radians(float(arg.get('fov', 40))); c.clip_start, c.clip_end = 1, 1e6
    o.location = oko; o.rotation_mode = 'QUATERNION'; o.rotation_quaternion = (cel - oko).to_track_quat('-Z', 'Y'); sc = bpy.context.scene; sc.camera = o; W_ = int(arg.get('szer', 1280)); H = round(W_ * float(arg.get('prop', .5625))); sc.render.resolution_x, sc.render.resolution_y = W_, H
    R['arg'] = arg; R['ustaw_cycles'](int(arg.get('probki', 24))); sc.cycles.time_limit = float(arg.get('limit', 15)); sc.cycles.max_bounces = 5; sc.cycles.diffuse_bounces = 3
    wy = wspolne_repo() / '.tmp/lewa21/poklad/podglad'; wy.mkdir(parents=True, exist_ok=True); plik = wy / (arg.get('nazwa', 'proba') + '.png'); exr = plik.with_suffix('.exr'); f = sc.render.image_settings; f.file_format = 'OPEN_EXR'; f.color_mode = 'RGB'; f.color_depth = '16'; sc.render.filepath = str(exr)
    with Blokada(): bpy.ops.render.render(write_still=True)
    im = bpy.data.images.load(str(exr)); im.colorspace_settings.name = 'Non-Color'; px = np.empty(4 * W_ * H, np.float32); im.pixels.foreach_get(px); o = np.nan_to_num(px.reshape(H, W_, 4)[..., :3], nan=0, posinf=60); wyn = R['srgb'](R['aces'](R['bloom'](o)))
    out = bpy.data.images.new('w', W_, H, alpha=False); out.colorspace_settings.name = 'Non-Color'; px[:] = 1; px.reshape(H, W_, 4)[..., :3] = wyn; out.pixels.foreach_set(px); out.filepath_raw = str(plik); out.file_format = 'PNG'; out.save(); exr.unlink(); print(f'zapisano {plik} po {time.time() - T0:.1f} s', flush=True)


with LekkaPraca(): main()
