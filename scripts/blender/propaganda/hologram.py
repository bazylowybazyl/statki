# HOLOGRAM z modelu okrętu: jedna siatka z odległością do twardych krawędzi w kolorze wierzchołka — gra rysuje z niej linie
# o stałej grubości, bez osobnych odcinków.   blender -b --factory-startup --python hologram.py -- <model.glb> <wynik.glb> <nazwa> [próg kąta 30] [długość m]
# COLOR_0: r, g, b = odległość narożnika od krawędzi naprzeciw wierzchołków 0, 1, 2 (metry / 64, 1 = krawędź miękka), a = 1 światło, 0,5 kadłub.
import bpy, bmesh, sys, math
from pathlib import Path
from mathutils import Matrix, Vector
a = sys.argv[sys.argv.index('--') + 1:]; model, wynik, nazwa = a[:3]; kat = math.radians(float(a[3]) if len(a) > 3 else 30); dl = float(a[4]) if len(a) > 4 else 0
bpy.ops.object.select_all(action='SELECT'); bpy.ops.object.delete(); bpy.ops.import_scene.gltf(filepath=str(Path(model).resolve()))
ob = [o for o in bpy.data.objects if o.type == 'MESH']; bm = bmesh.new(); swieci = set()
for o in ob:
    p = len(bm.faces); m = o.data; m.transform(o.matrix_world); im = len(swieci); nazwy = [x.name.lower() if x else '' for x in m.materials]
    bm.from_mesh(m); bm.faces.ensure_lookup_table()
    for f in bm.faces[p:]: f.material_index = 1 if any(k in nazwy[f.material_index] for k in ('lampa', 'okno', 'zar', 'rdzen')) else 0
bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=.002 * max(1, 1))
v = [x.co for x in bm.verts]; lo = Vector([min(q[i] for q in v) for i in range(3)]); hi = Vector([max(q[i] for q in v) for i in range(3)]); print('wymiary', hi - lo, 'środek', (hi + lo) / 2)
s = dl / (hi.x - lo.x) if dl else 1; T = Matrix.Scale(s, 4) @ Matrix.Translation(-(hi + lo) / 2); bm.transform(T)
bmesh.ops.triangulate(bm, faces=bm.faces); bm.normal_update()
twarda = {e: (len(e.link_faces) != 2 or e.link_faces[0].normal.angle(e.link_faces[1].normal, 0) > kat or e.link_faces[0].material_index != e.link_faces[1].material_index) for e in bm.edges}
# krawędzie krótsze niż kilka metrów robią z linii szarą papkę — zostają tylko te, które niosą kształt
prog = (hi.x - lo.x) * s * .0052
twarda = {e: t and e.calc_length() > prog for e, t in twarda.items()}
V, F, C = [], [], []
for f in bm.faces:
    if f.calc_area() < 1e-4: continue
    L = f.loops; P = [l.vert.co for l in L]; k = []
    for i in range(3):                                                  # krawędź naprzeciw wierzchołka i
        e = L[(i + 1) % 3].edge; k.append(2 * f.calc_area() / max(e.calc_length(), 1e-4) if twarda[e] else None)
    b = len(V)
    for i in range(3): V.append(P[i]); C.append(tuple(1.0 if q is None else min(1.0, q / 64) if j == i else 0.0 for j, q in enumerate(k)) + (1.0 if f.material_index else .5,))
    F.append((b, b + 1, b + 2))
m = bpy.data.meshes.new(nazwa); m.from_pydata(V, [], F); m.update(); c = m.color_attributes.new(name='Color', type='FLOAT_COLOR', domain='POINT'); c.data.foreach_set('color', [q for x in C for q in x]); m.color_attributes.active_color = c
o = bpy.data.objects.new(nazwa, m); bpy.context.scene.collection.objects.link(o); bpy.ops.object.select_all(action='DESELECT'); o.select_set(True)
bpy.ops.export_scene.gltf(filepath=str(Path(wynik).resolve()), export_format='GLB', use_selection=True, export_yup=False, export_materials='NONE', export_vertex_color='ACTIVE', export_active_vertex_color_when_no_material=True, export_texcoords=False)
print(nazwa, len(F), 'trójkątów, twardych krawędzi', sum(twarda.values()), 'z', len(twarda), Path(wynik).stat().st_size // 1024, 'kB')
