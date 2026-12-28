# POJAZDY MIASTA — część zależna od Blendera: pusta scena i napisy z kroju pisma. Obraz ocenia się na stronie dema (three.js),
# bo tam są prawdziwe światła i materiał.
import bpy
import numpy as np


def czysto():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def napis(tekst, wys, gestosc=2, krój=None):
    """Trójkąty napisu w płaszczyźnie (x w prawo, y w górę), środek w początku, wysokość wielkich liter = `wys`."""
    c = bpy.data.curves.new('n', 'FONT'); c.body = tekst; c.align_x = 'CENTER'; c.align_y = 'CENTER'; c.resolution_u = gestosc; c.fill_mode = 'FRONT'; c.space_character = 1.10; c.offset = .014
    if krój: c.font = bpy.data.fonts.load(krój)
    o = bpy.data.objects.new('n', c); bpy.context.scene.collection.objects.link(o); bpy.context.view_layer.update()
    m = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); m.calc_loop_triangles()
    P = np.array([v.co[:] for v in m.vertices]); T = np.array([t.vertices[:] for t in m.loop_triangles]); o.to_mesh_clear(); bpy.data.objects.remove(o); bpy.data.curves.remove(c)
    P[:, 2] = 0; h = np.ptp(P[:, 1]); P[:, :2] -= (P[:, :2].max(0) + P[:, :2].min(0)) / 2; P *= wys / h; q = P[T]
    n = np.cross(q[:, 1] - q[:, 0], q[:, 2] - q[:, 0])[:, 2]; q[n < 0] = q[n < 0][:, ::-1]
    return q
