"""Sprawdzenie ruchu oryginalnego dziobu i kontaktu ze sworzniem w scenie M03."""
import bpy
from mathutils.bvhtree import BVHTree
from pathlib import Path

path = Path(__file__).resolve().parents[2] / 'assets/terra-nova/frachtowiec-m03/TN-M-M03.blend'
bpy.ops.wm.open_mainfile(filepath=str(path),load_ui=False)
sc = bpy.context.scene
sc.frame_set(1)
O = bpy.data.objects


def geo(ob):
    me = ob.evaluated_get(bpy.context.evaluated_depsgraph_get()).data
    v = [p.co.copy() for p in me.vertices]
    return v, [tuple(t.vertices) for t in me.loop_triangles]


def tree(o,mesh):
    v,faces = mesh
    pts = [o.matrix_world @ q for q in v]
    return BVHTree.FromPolygons(pts,faces,all_triangles=True),pts,faces


movers = ['TN_STOPIEN_1','TN_STOPIEN_2','TN_SZCZEKA_G','TN_SZCZEKA_D']
shells = [o.name for o in sc.objects if o.type=='MESH' and o.parent and o.parent.name.startswith('TN_DZIOB_')]
parts = movers + ['TN_KASETA','M03_TRZPIEN'] + shells
local = {n:geo(O[n]) for n in parts}
pairs = [(a,b) for a in movers for b in shells+['TN_KASETA','M03_TRZPIEN']]
pairs += [(a,'TN_KASETA') for a in shells]
pairs += [('TN_STOPIEN_1','TN_STOPIEN_2'),('TN_SZCZEKA_G','TN_SZCZEKA_D')]
pairs += [('TN_STOPIEN_2',n) for n in movers[2:]]
errors = {}
for f in list(range(1,97))+list(range(684,769)):
    sc.frame_set(f)
    world = {a:tree(O[a],data) for a,data in local.items()}
    # Obie połowy muszą zostać przed krawędzią cięcia i po swojej stronie szczeliny.
    for name in shells:
        sign = 1 if O[name].parent.name == 'TN_DZIOB_G' else -1
        assert all(p.x >= 387.999 and sign * (p.z + 13.75) >= -.001
                   for p in world[name][1]), (f, name)
    for a,b in pairs:
        t,v,polys = world[a]
        hits = t.overlap(world[b][0])
        if not hits:
            continue
        if b=='M03_TRZPIEN' and f in (96,684) and a.startswith('TN_SZCZEKA'):
            continue
        rec = errors.setdefault((a,b),[f,f,0,None])
        rec[1] = f
        rec[2] = max(len(hits),rec[2])
        rec[3] = [tuple(round(x,2) for x in v[k]) for k in polys[hits[0][0]]]
for k,v in errors.items():
    print(k,v)
assert not errors, len(errors)
sc.frame_set(96)
assert (O['DOCK_TCP'].matrix_world.translation-O['M03_KOLNIERZ'].matrix_world.translation).length<1e-4
print('Sprawdzono klin i teleskop, 181 klatek z ruchem. Zgodne punkty sprzęgu.')
