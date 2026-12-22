# HOLOGRAMY Terra Novy: strażniczka (postać z Microsoft Rocketbox, MIT — poza, zbroja, peleryna i słońce z tego pliku), planeta z ringiem, godło.
#   blender -b --factory-startup --threads 3 --python-exit-code 1 --python scripts/blender/propaganda/hologramy_tn.py -- <wynik.glb> <katalog podglądu | -> [Strazniczka,Planeta,Godlo]
# Wynik dopisuje modele do istniejących w pliku (np. Flagowiec). Kolor wierzchołka jak w hologram.py: odległości od twardych krawędzi / 64 m, alfa 1 = światło.
import bpy, bmesh, sys, math, random
from pathlib import Path
from math import sin, cos, pi, radians
from mathutils import Matrix, Vector, noise
sys.path[:0] = ['C:/Users/Szymon/Documents/GitHub/statki/scripts/blender/tor21/wspolne']
from blokada import Blokada
ROCKETBOX = Path('C:/Users/Szymon/Documents/GitHub/statki/.tmp/blender/supercapital-tn-sport/jacht/ludzie/zrodlo-rocketbox/Pilot_Female_01.fbx')
arg = sys.argv[sys.argv.index('--') + 1:]; wynik = Path(arg[0]).resolve(); podglad = arg[1] if len(arg) > 1 else '-'; co = (arg[2] if len(arg) > 2 else 'Strazniczka,Planeta,Godlo').split(',')
bpy.ops.object.select_all(action='SELECT'); bpy.ops.object.delete(); sc = bpy.context.scene


class Bryla:
    """Zbiór ścian z flagą światła, wprost do bmesh."""
    def __init__(self): self.bm = bmesh.new()
    def siatka(self, V, F, swieci=0, gladko=True):
        v = [self.bm.verts.new(q) for q in V]
        for f in F:
            try: x = self.bm.faces.new([v[i] for i in f]); x.material_index = swieci; x.smooth = gladko
            except ValueError: pass
    def z_mesh(self, me, M, swieci=lambda n: 0):
        p = len(self.bm.faces); self.bm.from_mesh(me); self.bm.faces.ensure_lookup_table(); nz = [m.name if m else '' for m in me.materials]
        for f in self.bm.faces[p:]: f.material_index = swieci(nz[f.material_index] if nz else '')
        bmesh.ops.transform(self.bm, matrix=M, verts=list({v for f in self.bm.faces[p:] for v in f.verts}))
    def powierzchnia(self, f, nu, nv, grubosc=0, zamknij=False, swieci=0):
        """f(u, v) → punkt; druga strona przesunięta wzdłuż normalnej o `grubosc`."""
        P = [[Vector(f(i / nu, j / nv)) for i in range(nu + (0 if zamknij else 1))] for j in range(nv + 1)]; m = len(P[0]); V = [q for w in P for q in w]; F = []
        for j in range(nv):
            for i in range(nu): F.append((j * m + i, j * m + (i + 1) % m, (j + 1) * m + (i + 1) % m, (j + 1) * m + i))
        if grubosc:
            n = [Vector() for _ in V]
            for q in F:
                k = (V[q[1]] - V[q[0]]).cross(V[q[3]] - V[q[0]])
                for i in q: n[i] += k
            b = len(V); V += [v - k.normalized() * grubosc if k.length else v for v, k in zip(V, n)]; F += [tuple(reversed([i + b for i in q])) for q in F]; brzeg = [(i, i + 1) for i in range(nu)] + [((nv) * m + i + 1, nv * m + i) for i in range(nu)] if not zamknij else [(i, (i + 1) % m) for i in range(m)] + [(nv * m + (i + 1) % m, nv * m + i) for i in range(m)]
            if not zamknij: brzeg += [((j + 1) * m, j * m) for j in range(nv)] + [(j * m + nu, (j + 1) * m + nu) for j in range(nv)]
            F += [(b_, a_, a_ + b, b_ + b) for a_, b_ in brzeg]
        self.siatka(V, F, swieci)
    def walec(self, a, b, r0, r1=None, n=12, swieci=0):
        a, b = Vector(a), Vector(b); r1 = r0 if r1 is None else r1; d = (b - a).normalized(); u = d.cross(Vector((0, 0, 1)) if abs(d.z) < .9 else Vector((1, 0, 0))).normalized(); w = d.cross(u)
        V = [p + (u * cos(2 * pi * i / n) + w * sin(2 * pi * i / n)) * r for p, r in ((a, r0), (b, r1)) for i in range(n)]
        self.siatka(V, [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)] + [tuple(range(n - 1, -1, -1)), tuple(range(n, 2 * n))], swieci)
    def plytka(self, poly, os, u, w, gr, swieci=0):
        """Wielokąt (x, y) wyciągnięty o ±gr/2 na płaszczyźnie (os, u, w)."""
        os, u, w = Vector(os), Vector(u), Vector(w); k = u.cross(w); n = len(poly); V = [os + u * x + w * y + k * s * gr / 2 for s in (1, -1) for x, y in poly]
        self.siatka(V, [tuple(range(n)), tuple(range(2 * n - 1, n - 1, -1))] + [(i, n + i, n + (i + 1) % n, (i + 1) % n) for i in range(n)], swieci, False)


def godlo(B, os, u, w, h, gr):
    """Znak Terra Novy o wysokości h: tarcza słońca, promienie, trzy lotki z każdej strony (te same wymiary co w telebimTSL.js)."""
    kolo = lambda r, n=40: [(h * r * cos(2 * pi * i / n), h * r * sin(2 * pi * i / n)) for i in range(n)]
    B.plytka(kolo(.135), os, u, w, gr * 1.5, 1); V0, V1 = kolo(.152), kolo(.19); n = len(V0); os_, u_, w_ = Vector(os), Vector(u), Vector(w); k = u_.cross(w_) * gr / 2
    V = [os_ + u_ * x + w_ * y + k * s for s in (1, -1) for p in (V0, V1) for x, y in p]; B.siatka(V, [f for i in range(n) for j in [(i + 1) % n] for f in ((i, n + i, n + j, j), (2 * n + j, 3 * n + j, 3 * n + i, 2 * n + i), (n + i, 3 * n + i, 3 * n + j, n + j), (j, 2 * n + j, 2 * n + i, i))], 1, False)
    for i in range(12):
        t = (i + .5) * pi / 6
        if abs(cos(t)) < .39: continue
        dl = .41 if i in (1, 4, 7, 10) else .35; a, b = (sin(t), cos(t)), (cos(t), -sin(t)); B.plytka([(h * (a[0] * r + b[0] * s), h * (a[1] * r + b[1] * s)) for r, s in ((.25, .0155), (.25, -.0155), (dl, -.0155), (dl, .0155))], os, u, w, gr)
    for s in (-1, 1):
        for i in range(3):
            x0, b, z = .25 - .02 * i, .82 - .13 * i, .10 - .11 * i; p = [(x0, z), (b - .16, z), (b, z + .12), (x0, z + .07)]; B.plytka([(s * x * h, y * h) for x, y in (p if s > 0 else p[::-1])], os, u, w, gr)


def strazniczka():
    """Oficer straży ringu: laska ze słońcem w prawej ręce, lewa pięść na sercu, peleryna na wietrze, za głową promienie godła."""
    przed = set(bpy.data.objects); bpy.ops.import_scene.fbx(filepath=str(ROCKETBOX), use_image_search=False); nowe = [o for o in bpy.data.objects if o not in przed]; arm = next(o for o in nowe if o.type == 'ARMATURE'); cialo = [o for o in nowe if o.type == 'MESH']; W = arm.matrix_world
    if arm.animation_data: arm.animation_data_clear()
    pb = lambda n: arm.pose.bones['Bip01 ' + n]; glowa = lambda n: W @ pb(n).head; akt = bpy.context.view_layer.update
    def obroc(n, q): p = pb(n); h = W @ p.head; p.matrix = W.inverted() @ Matrix.Translation(h) @ q.to_matrix().to_4x4() @ Matrix.Translation(-h) @ W @ p.matrix; akt()
    def celuj(n, dziecko, d): obroc(n, (glowa(dziecko) - glowa(n)).rotation_difference(Vector(d)))
    from mathutils import Quaternion
    obroc('Spine1', Quaternion((0, 0, 1), radians(-6))); obroc('Head', Quaternion((0, 0, 1), radians(14))); obroc('Head', Quaternion((1, 0, 0), radians(-4)))
    celuj('L Thigh', 'L Calf', (.13, -.03, -1)); celuj('R Thigh', 'R Calf', (-.10, .06, -1)); celuj('L Calf', 'L Foot', (.08, .03, -1)); celuj('R Calf', 'R Foot', (-.07, .05, -1))
    celuj('R UpperArm', 'R Forearm', (-.62, -.30, -.60)); celuj('R Forearm', 'R Hand', (-.42, -.72, .50)); celuj('R Hand', 'R Finger2', (-.05, -.9, .25))
    celuj('L UpperArm', 'L Forearm', (.62, -.12, -.78)); celuj('L Forearm', 'L Hand', (-.74, -.50, .46)); celuj('L Hand', 'L Finger2', (-.95, -.12, .20))
    for s in 'LR':
        os = (glowa(f'{s} Finger4') - glowa(f'{s} Finger1')).normalized() * (1 if s == 'L' else -1)
        for f in '1234':
            for k, kat in (('', 62), ('1', 78), ('2', 52)):
                if 'Bip01 ' + s + ' Finger' + f + k in arm.pose.bones: obroc(f'{s} Finger{f}{k}', Quaternion(os, radians(kat * (-1 if s == 'R' else 1))))
    B = Bryla(); dep = bpy.context.evaluated_depsgraph_get(); dlon = glowa('R Finger2').copy(); bark = {s: glowa(f'{s} UpperArm').copy() for s in 'LR'}; gl = glowa('Head').copy(); pas = glowa('Spine').copy(); przedr = {s: (glowa(f'{s} Forearm').copy(), glowa(f'{s} Hand').copy()) for s in 'LR'}; lyd = {s: (glowa(f'{s} Calf').copy(), glowa(f'{s} Foot').copy()) for s in 'LR'}
    for o in cialo: e = o.evaluated_get(dep); B.z_mesh(e.to_mesh(), o.matrix_world)
    stopa = min(v.co.z for v in B.bm.verts)
    # zbroja: naramienniki z trzech płyt, karwasze, nagolenniki, kołnierz i pas
    for s, zn in (('L', 1), ('R', -1)):
        c = bark[s]
        for k in range(3):
            r = .126 - .014 * k; B.powierzchnia(lambda u, v, k=k, r=r: c + Vector((zn * (-.045 + .020 * k + r * sin(.12 + v * 1.45) * (.80 + .20 * sin(u * pi))), (u - .5) * 2 * r * .92 * zn, -.052 - .050 * k + r * 1.02 * cos(.12 + v * 1.45) * (.86 + .14 * sin(u * pi)))), 14, 5, .009)
        for (a, b), r0, r1 in ((przedr[s], .052, .043), (lyd[s], .072, .056)):
            d = b - a; u0 = d.cross(Vector((0, 1, 0))).normalized(); w0 = d.normalized().cross(u0); B.powierzchnia(lambda u, v: a + d * (.12 + .80 * v) + (u0 * cos((u - .5) * 4.6 - pi / 2) + w0 * sin((u - .5) * 4.6 - pi / 2)) * ((r0 + (r1 - r0) * v) * (1 + .18 * (1 - v) ** 3)), 12, 4, .007)
    B.powierzchnia(lambda u, v: Vector((pas.x + .152 * cos(u * 2 * pi), pas.y - .012 + .118 * sin(u * 2 * pi), pas.z + .055 - .055 * v)), 36, 1, .012, True)
    godlo(B, (pas.x, pas.y - .152, pas.z + .03), (1, 0, 0), (0, 0, 1), .085, .012)
    # poły płaszcza: rozcięte z przodu, z fałdami
    def pola(u, v): t = -pi / 2 + .24 + u * (2 * pi - .48); r = .15 + .185 * v ** .8 + .016 * v * sin(u * 2 * pi * 9 + 1.2); return Vector((pas.x + r * cos(t) * 1.02 + .07 * v * v, pas.y - .01 + r * sin(t) * .80 + .05 * v * v, pas.z + .01 - .56 * v + .012 * sin(u * 40) * v))
    B.powierzchnia(pola, 72, 12, .006)
    # peleryna: od naramienników po ziemię, wiatr z lewej widza
    zg = (bark['L'].z + bark['R'].z) / 2 + .045
    def pel(u, v):
        x = (u - .5) * 2; szer = .205 + .42 * v ** 1.25; fald = (.020 + .060 * v) * sin(x * 13.5 + v * 2.6) + .022 * v * sin(x * 31 + 1.7 - v * 3); y = .075 + .055 * (1 - x * x) + .30 * v ** 1.5 + fald - (.10 * (1 - v) ** 2) * abs(x) ** 5
        return Vector((x * szer + .34 * v ** 1.9 + .02 * sin(v * 7 + x * 2) * v, y + .06 * x * v, zg - (1.35 + .05 * sin(x * 6)) * v - .035 * x * x * (1 - v)))
    B.powierzchnia(pel, 84, 30, .006)
    for s, zn in (('L', 1), ('R', -1)): B.walec((bark[s].x * .82, bark[s].y - .062, zg - .035), (bark[s].x * .82, bark[s].y - .082, zg - .035), .026, .021, 16, 1)
    # laska ze słońcem i skrzydłami
    x, y = dlon.x - .012, dlon.y - .012; B.walec((x, y, stopa), (x, y, stopa + 2.02), .0135, .0115, 10); B.walec((x, y, stopa), (x, y, stopa + .06), .022, .016, 10)
    for h in (1.02, 1.30, 1.84): B.walec((x, y, stopa + h), (x, y, stopa + h + .035), .020, .020, 10)
    godlo(B, (x, y, stopa + 2.23), (1, 0, 0), (0, 0, 1), .46, .026)
    # aureola za głową: obręcz i dwadzieścia cztery promienie
    c = Vector((gl.x, gl.y + .15, gl.z + .085)); n = 72
    for r0, r1, g in ((.245, .262, .016), (.292, .298, .010)):
        V = [c + Vector((r * cos(2 * pi * i / n), s * g / 2, r * sin(2 * pi * i / n))) for s in (-1, 1) for r in (r0, r1) for i in range(n)]; B.siatka(V, [f for i in range(n) for j in [(i + 1) % n] for f in ((i, n + i, n + j, j), (2 * n + j, 3 * n + j, 3 * n + i, 2 * n + i), (n + i, 3 * n + i, 3 * n + j, n + j), (j, 2 * n + j, 2 * n + i, i))], 1, False)
    for i in range(24):
        t = 2 * pi * i / 24
        if sin(t) < -.62: continue
        dl = .62 if i % 6 == 0 else .50 if i % 2 == 0 else .41; a, b = (cos(t), sin(t)), (-sin(t), cos(t)); w = .0095 if i % 2 == 0 else .0055; B.plytka([(a[0] * r + b[0] * q, a[1] * r + b[1] * q) for r, q in ((.318, -w), (dl, -w * .25), (dl, w * .25), (.318, w))], c, (1, 0, 0), (0, 0, 1), .010, 1 if i % 6 == 0 else 0)
    # cokół
    for r, z0, z1 in ((.62, -.02, .0), (.74, -.055, -.02)): B.walec((0, .05, stopa + z0), (0, .05, stopa + z1), r, r - .012, 64)
    for o in nowe: bpy.data.objects.remove(o)
    return B, 232, 34, .010, -(stopa + 1.18)


def planeta():
    """Dom: planeta z lądami jako wzniesionymi płytami, siatka południków i ring z zabudową."""
    B = Bryla(); random.seed(5); ico = bmesh.new(); bmesh.ops.create_icosphere(ico, subdivisions=6, radius=1); ico.verts.ensure_lookup_table()
    w = [noise.fractal(v.co * 1.5 + Vector((3.1, 7.7, 1.2)), .95, 2.05, 5) - .10 for v in ico.verts]; V, F, m = [], [], {}
    def pkt(k, r):                                                          # k: numer wierzchołka albo para (krawędź przecięta brzegiem lądu)
        q = (k, r)
        if q not in m:
            if isinstance(k, tuple): i, j = k; t = w[i] / (w[i] - w[j]); x = ico.verts[i].co.lerp(ico.verts[j].co, t).normalized()
            else: x = ico.verts[k].co
            m[q] = len(V); V.append(x * r)
        return m[q]
    for f in ico.faces:
        i = [v.index for v in f.verts]; ile = sum(w[k] > 0 for k in i)
        if ile in (0, 3): F.append(tuple(pkt(k, 1.014 if ile else 1) for k in i)); continue
        for znak_, r in ((1, 1.014), (-1, 1)):
            q = []
            for n_ in range(3):
                a_, b_ = i[n_], i[(n_ + 1) % 3]
                if w[a_] * znak_ > 0: q.append(pkt(a_, r))
                if w[a_] * w[b_] < 0: q.append(pkt((min(a_, b_), max(a_, b_)), r))
            F.append(tuple(q))
        c = [(min(i[n_], i[(n_ + 1) % 3]), max(i[n_], i[(n_ + 1) % 3])) for n_ in range(3) if w[i[n_]] * w[i[(n_ + 1) % 3]] < 0]; F.append((pkt(c[0], 1.014), pkt(c[1], 1.014), pkt(c[1], 1), pkt(c[0], 1)))
    ico.free(); B.siatka(V, F)
    for k in range(12):                                                     # południki i równoleżniki jako cienkie listwy
        t = pi * k / 12; n = 72; B.powierzchnia(lambda u, v: Vector((cos(t) * cos(u * 2 * pi), sin(t) * cos(u * 2 * pi), sin(u * 2 * pi))) * 1.017 + Vector((-sin(t), cos(t), 0)) * (v - .5) * .004, n, 1, 0, True)
    for k in range(-2, 3): f = k * pi / 7; B.powierzchnia(lambda u, v: Vector((cos(f) * cos(u * 2 * pi), cos(f) * sin(u * 2 * pi), sin(f))) * 1.017 + Vector((0, 0, (v - .5) * .004)), 84, 1, 0, True)
    N = 240
    for r0, r1, z, s in ((1.36, 1.50, .012, 0), (1.525, 1.545, .006, 1)):
        prof = [(r0, -z), (r1, -z), (r1, z), (r0, z)]; V = [Vector((r * cos(2 * pi * i / N), r * sin(2 * pi * i / N), h)) for i in range(N) for r, h in prof]; B.siatka(V, [(i * 4 + k, ((i + 1) % N) * 4 + k, ((i + 1) % N) * 4 + (k + 1) % 4, i * 4 + (k + 1) % 4) for i in range(N) for k in range(4)], s, False)
    for i in range(420):
        t, r = random.uniform(0, 2 * pi), random.uniform(1.375, 1.485); a, b, h = random.uniform(.006, .020), random.uniform(.006, .016), .012 + .075 * random.random() ** 3; c, s = cos(t), sin(t); z = random.choice((-1, 1)); M = lambda x, y, q: Vector(((r + y) * c - x * s, (r + y) * s + x * c, z * (.012 + q)))
        V = [M(x, y, q) for q in (0, h) for x, y in ((-a, -b), (a, -b), (a, b), (-a, b))]; F = [(4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]; B.siatka(V, F if z > 0 else [tuple(reversed(f)) for f in F], 1 if h > .055 else 0, False)
    bmesh.ops.transform(B.bm, matrix=Matrix.Rotation(radians(17), 4, 'X') @ Matrix.Rotation(radians(6), 4, 'Y'), verts=B.bm.verts[:]); return B, 255, 34, .002, 0


def znak(): B = Bryla(); godlo(B, (0, 0, 0), (1, 0, 0), (0, 0, 1), 1, .07); return B, 560, 25, .01, 0


def na_hologram(B, nazwa, skala, kat, prog, dz):
    bm = B.bm; bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=.0004); bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:]); bmesh.ops.triangulate(bm, faces=bm.faces[:]); bmesh.ops.transform(bm, matrix=Matrix.Scale(skala, 4) @ Matrix.Translation((0, 0, dz)), verts=bm.verts[:]); bm.normal_update(); kr = radians(kat); mn = prog * skala
    tw = {e: e.calc_length() > mn and (len(e.link_faces) != 2 or e.link_faces[0].normal.angle(e.link_faces[1].normal, 0) > kr or e.link_faces[0].material_index != e.link_faces[1].material_index) for e in bm.edges}; V, F, C = [], [], []
    for f in bm.faces:
        A = f.calc_area()
        if A < 1e-4: continue
        L = f.loops; k = [2 * A / max(L[(i + 1) % 3].edge.calc_length(), 1e-4) if tw[L[(i + 1) % 3].edge] else None for i in range(3)]; b = len(V)
        for i in range(3): V.append(L[i].vert.co.copy()); C.append(tuple(1.0 if q is None else min(1.0, q / 64) if j == i else 0.0 for j, q in enumerate(k)) + (1.0 if f.material_index else .5,))
        F.append((b, b + 1, b + 2))
    m = bpy.data.meshes.new(nazwa); m.from_pydata(V, [], F); m.update(); c = m.color_attributes.new(name='Color', type='FLOAT_COLOR', domain='POINT'); c.data.foreach_set('color', [q for x in C for q in x]); m.color_attributes.active_color = c; o = bpy.data.objects.new(nazwa, m); sc.collection.objects.link(o); z = [v.z for v in V]; print(f'{nazwa}: {len(F)} trójkątów, z {min(z):.0f}…{max(z):.0f} m, linie {sum(tw.values())}', flush=True); return o


stare = []
if wynik.exists():
    bpy.ops.import_scene.gltf(filepath=str(wynik))
    for o in [o for o in bpy.data.objects if o.type == 'MESH']:
        if o.name in co: bpy.data.objects.remove(o); continue
        o.data.transform(Matrix.Rotation(-pi / 2, 4, 'X') @ o.matrix_world if o.matrix_world != Matrix.Identity(4) else Matrix.Rotation(-pi / 2, 4, 'X')); o.matrix_world = Matrix.Identity(4); o.data.materials.clear(); stare.append(o)
nowe = [na_hologram(*(lambda w: (w[0], n, *w[1:]))({'Strazniczka': strazniczka, 'Planeta': planeta, 'Godlo': znak}[n]())) for n in co]
bpy.ops.object.select_all(action='DESELECT')
for o in stare + nowe: o.select_set(True)
bpy.ops.export_scene.gltf(filepath=str(wynik), export_format='GLB', use_selection=True, export_yup=False, export_materials='NONE', export_vertex_color='ACTIVE', export_active_vertex_color_when_no_material=True, export_texcoords=False); print('zapis', wynik.stat().st_size // 1024, 'kB', [o.name for o in stare + nowe], flush=True)
if podglad != '-':
    m = bpy.data.materials.new('h'); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (.25, .62, .75, 1); b.inputs['Roughness'].default_value = .4; sc.render.engine = 'BLENDER_EEVEE'; sc.eevee.taa_render_samples = 12; sc.render.resolution_x, sc.render.resolution_y = 1000, 1100; w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.03, .05, .08, 1)
    for k, e in (((-.6, -.7, .7), 3.5), ((.9, .5, .3), 2.5)): l = bpy.data.lights.new('l', 'SUN'); l.energy = e; q = bpy.data.objects.new('l', l); q.rotation_euler = Vector(k).to_track_quat('Z', 'Y').to_euler(); sc.collection.objects.link(q)
    c = bpy.data.cameras.new('c'); c.clip_end = 5000; ko = bpy.data.objects.new('c', c); sc.collection.objects.link(ko); sc.camera = ko
    with Blokada():
        for o in nowe:
            for q in stare + nowe: q.hide_render = q is not o
            o.data.materials.append(m); o.data.shade_flat()
            for i, (az, el, d) in enumerate(((20, 4, 1250), (-150, 8, 1250), (12, 2, 520))[: 3 if o.name == 'Strazniczka' else 1]):
                cel = Vector((0, 0, 0 if i < 2 else 170)); a, e = radians(az), radians(el); ko.location = cel + Vector((sin(a) * cos(e), -cos(a) * cos(e), sin(e))) * d; ko.rotation_euler = (cel - ko.location).to_track_quat('-Z', 'Y').to_euler(); sc.render.filepath = str(Path(podglad).resolve() / f'{o.name}-{i}.png'); bpy.ops.render.render(write_still=True)
