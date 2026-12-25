# KONTROLA TYŁÓW ŚCIAN: gra rysuje jedną stronę trójkąta, Blender obie. Każdy moduł z 24 stron, tył ściany na jaskrawo; wypisuje udział takich pikseli
# i zapisuje najgorszy widok do .tmp/lewa21/poklad/tyly/. blender -b --factory-startup --python scripts/blender/lewa21/tyly.py -- [id …] [detal=2]
import sys
from pathlib import Path
import numpy as np
TU = Path(__file__).resolve().parent; WSP = TU.parent / 'tor21/wspolne'; sys.dont_write_bytecode = True; sys.path[:0] = [str(TU), str(WSP)]
import bpy
from mathutils import Vector
import barwy_lewa as B
import czesci
from blokada import Blokada, LekkaPraca, wspolne_repo
from klocki import *
arg = sys.argv[sys.argv.index('--') + 1:]; det = next((int(a[6:]) for a in arg if a.startswith('detal=')), 2); ids = [a for a in arg if '=' not in a]


def material():
    m = bpy.data.materials.new('T'); m.use_nodes = True; t = m.node_tree; t.nodes.clear(); g = t.nodes.new('ShaderNodeNewGeometry'); a, b = t.nodes.new('ShaderNodeEmission'), t.nodes.new('ShaderNodeEmission'); a.inputs[0].default_value = (0, .25, 0, 1); b.inputs[0].default_value = (1, 0, 0, 1); x = t.nodes.new('ShaderNodeMixShader'); o = t.nodes.new('ShaderNodeOutputMaterial')
    t.links.new(g.outputs['Backfacing'], x.inputs[0]); t.links.new(a.outputs[0], x.inputs[1]); t.links.new(b.outputs[0], x.inputs[2]); t.links.new(x.outputs[0], o.inputs[0]); return m


def main():
    wy = wspolne_repo() / '.tmp/lewa21/poklad/tyly'; wy.mkdir(parents=True, exist_ok=True)
    for id_ in (k for k in czesci.CZESCI if not ids or any(k.startswith(i) for i in ids)):
        bpy.ops.wm.read_factory_settings(use_empty=True); b = czesci.CZESCI[id_](det, 0); P, N, M = b.tablice(); z = ~np.isin(M, (B.barwy.SZYBA, B.barwy.GALERIA)); P, M = P[z], M[z]
        lo, hi = P.reshape(-1, 3).min(0), P.reshape(-1, 3).max(0); d = 60; G_ = np.array([[(lo[0] - d, lo[1] - d, Z0 - 1), (hi[0] + d, lo[1] - d, Z0 - 1), (hi[0] + d, hi[1] + d, Z0 - 1), (lo[0] - d, hi[1] + d, Z0 - 1)]]); P = np.concatenate([P, G_])
        me = bpy.data.meshes.new('m'); f = [(i, i + 1, i + 2) + (() if (q[2] == q[3]).all() else (i + 3,)) for i, q in zip(range(0, 4 * len(P), 4), P)]; me.from_pydata(P.reshape(-1, 3).tolist(), [], f); me.materials.append(material()); o = bpy.data.objects.new('m', me); sc = bpy.context.scene; sc.collection.objects.link(o)
        c = bpy.data.cameras.new('K'); k = bpy.data.objects.new('K', c); sc.collection.objects.link(k); sc.camera = k; c.clip_start, c.clip_end = 1, 1e6; c.angle = .6; w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (0, 0, 0, 1)
        sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = 1; sc.cycles.use_denoising = False; sc.cycles.max_bounces = 0; sc.render.threads_mode = 'FIXED'; sc.render.threads = 6; sc.render.resolution_x, sc.render.resolution_y = 640, 480; sc.view_settings.view_transform = 'Raw'; sr = (lo + hi) / 2; r = np.linalg.norm(hi - lo) / 2; naj = (0, None)
        for el in (12, 32, 60):
            for az in range(0, 360, 45):
                e, a = np.radians(el), np.radians(az + 20); p = sr + r * 3.0 * np.array([np.cos(a) * np.cos(e), np.sin(a) * np.cos(e), np.sin(e)]); p[2] = max(p[2], Z0 + 15); k.location = p; k.rotation_mode = 'QUATERNION'; k.rotation_quaternion = (Vector(sr) - Vector(p)).to_track_quat('-Z', 'Y'); plik = wy / f'{id_}-{el}-{az}.png'; sc.render.filepath = str(plik); bpy.ops.render.render(write_still=True)
                im = bpy.data.images.load(str(plik)); px = np.array(im.pixels[:]).reshape(480, 640, 4)[::-1]; bpy.data.images.remove(im); zle = (px[..., 0] > .5); ile = zle.sum() / max(1, (px[..., :2].sum(-1) > .1).sum())
                if ile > naj[0]:
                    if naj[1]: naj[1].unlink()
                    naj = (ile, plik)
                else: plik.unlink()
        print(f'{id_:20s} tyły w najgorszym widoku {naj[0]:.3%} {naj[1].name if naj[1] else ""}', flush=True)


with LekkaPraca(): main()
