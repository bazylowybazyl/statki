# PODGLĄD MAŁYCH STATKÓW w Blenderze (lekka scena: statek na jasnej płycie, Słońce i niebo). Karta przez wspólną kolejkę `blokada.py`.
#   blender -b --factory-startup --python-exit-code 1 --python scripts/blender/lewa21/statki/podglad.py -- co=statek-38 kadry=przod,gora,tyl lakier=0 detal=2 szer=960 probki=24
#   co=rzad      wszystkie statki obok siebie w tych samych łożach, co na parkingu; co=lakiery:statek-38 — dwanaście malowań
# Wynik: .tmp/lewa21/statki/<nazwa>.png w głównym folderze repozytorium.
import sys
import time
from pathlib import Path
import numpy as np
TU = Path(__file__).resolve().parent
sys.dont_write_bytecode = True
for p in (str(TU), str(TU.parents[1] / 'tor21/wspolne')): sys.path.insert(0, p)
import bpy                                                                     # noqa: E402
from mathutils import Vector                                                   # noqa: E402
import barwy_statkow as B                                                      # noqa: E402
import kadluby                                                                 # noqa: E402
from blokada import Blokada, wspolne_repo                                      # noqa: E402
arg = dict(a.split('=', 1) for a in (sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else [])); WY = wspolne_repo() / '.tmp/lewa21/statki'
_mat = {}


def material(nr, lakier):
    n, barwa, kod = B.BARWY[nr]; k = (nr, lakier if kod == B.KOD_LAKIERU else 0)
    if k in _mat: return _mat[k]
    m = bpy.data.materials.new(f'{n} {k[1]}'); m.use_nodes = True; q = m.node_tree.nodes['Principled BSDF'].inputs
    if kod == B.KOD_LAKIERU: q['Base Color'].default_value = (*B.LAKIERY[lakier][1 + (n == 'LAK_B')], 1); q['Metallic'].default_value = .15; q['Roughness'].default_value = .32; q['Coat Weight'].default_value = .6; q['Coat Roughness'].default_value = .08
    elif kod > .55: q['Base Color'].default_value = (0, 0, 0, 1); q['Emission Color'].default_value = (*barwa, 1); q['Emission Strength'].default_value = 2.4
    else: q['Base Color'].default_value = (*barwa, 1); q['Metallic'].default_value = 1 if n in ('MOSIADZ', 'STAL') else 0; q['Roughness'].default_value = .06 if n == 'SZYBA' else .28 if n == 'MOSIADZ' else .5
    _mat[k] = m; return m


def obiekt(nazwa, b, lakier, poz=(0, 0, 0), kat=0.0):
    P, N, I, M = b.gotowe(1); me = bpy.data.meshes.new(nazwa); me.from_pydata(P.tolist(), [], I.tolist()); uz, nr = np.unique(M[I[:, 0]], return_inverse=True)
    for u in uz: me.materials.append(material(int(u), lakier))
    me.polygons.foreach_set('material_index', nr.astype(np.int32)); me.polygons.foreach_set('use_smooth', np.ones(len(I), bool)); me.normals_split_custom_set_from_vertices(N.tolist())
    o = bpy.data.objects.new(nazwa, me); o.location = poz; o.rotation_euler[2] = kat; bpy.context.scene.collection.objects.link(o); return o


def scena(r):
    s = bpy.context.scene; w = bpy.data.worlds.new('Świat'); s.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.16, .22, .34, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .55
    for kier, moc, barwa, a in (((-.45, -.62, .64), 3.6, (1, .95, .88), .01), ((.7, .5, .35), .7, (.55, .70, 1), .4)):
        l = bpy.data.lights.new('Słońce', 'SUN'); l.energy, l.color, l.angle = moc, barwa, a; o = bpy.data.objects.new('Słońce', l); o.rotation_mode = 'QUATERNION'; o.rotation_quaternion = (-Vector(kier)).to_track_quat('-Z', 'Y'); s.collection.objects.link(o)
    me = bpy.data.meshes.new('Płyta'); q = r * 40; me.from_pydata([(-q, -q, -.3), (q, -q, -.3), (q, q, -.3), (-q, q, -.3)], [], [(0, 1, 2, 3)]); m = bpy.data.materials.new('Płyta'); m.use_nodes = True; p = m.node_tree.nodes['Principled BSDF'].inputs; p['Base Color'].default_value = (.30, .285, .25, 1); p['Roughness'].default_value = .45; me.materials.append(m); s.collection.objects.link(bpy.data.objects.new('Płyta', me))


KADRY = {'przod': (.88, .62, .42), 'gora': (-.18, -.55, .82), 'tyl': (-.86, .52, .40), 'bok': (.02, 1, .10), 'rzut': (0, -.001, 1), 'nos': (1, .16, .22), 'nisko': (.75, -.66, .10)}


def rysuj(nazwa, kier, cel, r, fov=26):
    s = bpy.context.scene; c = bpy.data.cameras.new('k'); c.angle = np.radians(fov); c.clip_end = 1e5; o = bpy.data.objects.new('k', c); s.collection.objects.link(o); d = Vector(kier).normalized(); o.location = Vector(cel) + d * r / np.tan(np.radians(fov / 2)); o.rotation_mode = 'QUATERNION'; o.rotation_quaternion = (-d).to_track_quat('-Z', 'Y'); s.camera = o
    x = int(arg.get('szer', 960)); s.render.resolution_x, s.render.resolution_y = x, int(x * float(arg.get('prop', .5625))); s.render.filepath = str(WY / f'{nazwa}.png')
    with Blokada(): t = time.time(); bpy.ops.render.render(write_still=True); print(nazwa, f'{time.time() - t:.1f} s', flush=True)


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True); s = bpy.context.scene; s.render.engine = 'CYCLES'; s.cycles.samples = int(arg.get('probki', 24)); s.cycles.use_denoising = True; s.view_settings.view_transform = 'AgX'; s.view_settings.look = 'AgX - Medium High Contrast'
    pr = bpy.context.preferences.addons['cycles'].preferences
    try: pr.compute_device_type = 'OPTIX'; pr.get_devices(); [setattr(q, 'use', q.type == 'OPTIX') for q in pr.devices]; s.cycles.device = 'GPU'
    except Exception as e: print('bez karty:', e)
    WY.mkdir(parents=True, exist_ok=True); co, d = arg.get('co', 'statek-38'), int(arg.get('detal', 2)); lak = int(arg.get('lakier', 0)); kadry = arg.get('kadry', 'przod,gora,tyl').split(',')
    if co == 'rzad':
        # pięć statków obok siebie, w trzech rzędach: pełny, średni i daleki poziom; `rowno=1` — każdy powiększony do tej samej długości
        rowno = arg.get('rowno') == '1'; y = 0.0; scena(260)
        for i, (n, f) in enumerate(kadluby.WSZYSTKIE.items()):
            w = 0.0
            for g in range(3):
                b = f(2 - g); P = np.concatenate(b.p); sk = 100 / np.ptp(P[..., 0]) if rowno else 1.0; w = max(w, P[..., 1].max() * sk); o = obiekt(f'{n} {g}', b, (lak + i * 2) % 12, ((1 - g) * (118 if rowno else 245), 0, 0)); o.scale = (sk,) * 3; o['y'] = 1
                o.location[1] = y + w + 5
            y += 2 * w + 10
        for k in kadry: rysuj(f"rzad-{k}{arg.get('dop', '')}", KADRY[k], (0, y / 2, 5), max(y * .62, 210 if rowno else 420) * float(arg.get('r', 1)))
    elif co.startswith('lakiery:'):
        n = co.split(':')[1]; b = kadluby.WSZYSTKIE[n](d); P = np.concatenate(b.p); dx, dy = np.ptp(P[..., 0]) * 1.15, np.ptp(P[..., 1]) * 1.25; scena(dx)
        for i in range(12): obiekt(f'{n} {i}', b, i, ((i % 3 - 1) * dx, (i // 3 - 1.5) * dy, 0))
        rysuj(f'lakiery-{n}', (.25, -.60, .80), (0, 0, 0), max(dx * 1.05, dy * 1.4))
    else:
        for n in co.split(','):
            for o in list(s.collection.objects): bpy.data.objects.remove(o)
            b = kadluby.WSZYSTKIE[n](d); P = np.concatenate(b.p).reshape(-1, 3); r = float(np.ptp(P[:, 0])) / 2; scena(r); obiekt(n, b, lak)
            for k in kadry: rysuj(f"{n}-{k}{'' if d == 2 else '-d%d' % d}{arg.get('dop', '')}", KADRY[k], (0, 0, float(P[:, 2].max()) * .38), r * float(arg.get('r', 1.12 if k != 'rzut' else 1.05)))


if __name__ == "__main__": main()
