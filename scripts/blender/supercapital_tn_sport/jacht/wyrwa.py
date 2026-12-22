"""Ujęcie próbne: rozerwana burta jachtu i ludzie wyrzuceni w próżnię. Tylko do pokazania pomysłu, w grze zrobi to fizyka.

scena.py -- poziom=plyty ludzie=modele wyrwa=x:y:z:promień   (jednostki robocze, środek wyrwy na poszyciu)
Rozlatują się te same kawałki, które ma gra: płyty i tafle szkła z próbnego eksportu. Ludzie z pokładów za wyrwą zmieniają pozę
na bezwładną i lecą na zewnątrz razem z drobiazgami, a uciekające powietrze zamarza w mgłę."""
import math
import random

import bpy
import numpy as np
from mathutils import Matrix, Vector

import materialy


def _losowy(los):
    w = Vector([los.gauss(0, 1) for _ in range(3)]).normalized()
    return Matrix.Rotation(los.uniform(0, math.tau), 4, w)


def rozerwij(plyty, ludzie, srodek, promien, skala, paleta, kolekcja):
    """Przestawia kawałki w pobliżu `srodek`; zwraca listę ludzi, którzy zostali na miejscach, i listę wyrzuconych."""
    los = random.Random(5)
    C, R = np.array(srodek, float) * skala, promien * skala
    na_zew = np.array([.05, np.sign(C[1]) * .80, .60]) if abs(C[1]) > 15 else np.array([.06, .05, 1.0])      # burta albo szklany dach
    na_zew /= np.linalg.norm(na_zew)
    licz = {'płyty': 0, 'odłamki szkła': 0}
    for ob in list(plyty):
        me = ob.data
        P = np.empty(3 * len(me.vertices), np.float32)
        me.vertices.foreach_get('co', P)
        P = P.reshape(-1, 3).astype(float)
        c = (P.min(0) + P.max(0)) / 2
        d = np.linalg.norm(P - C, axis=1).min()
        szyba = ob.name.startswith('czesc__szyba')
        if szyba and d < R:                             # tafla pęka na odłamki: każdy trójkąt osobno, bliższe środka lecą dalej
            for p in me.polygons:
                q = np.array([me.vertices[i].co[:] for i in p.vertices])
                s = q.mean(0)
                if np.linalg.norm(s - C) > R * 1.15:
                    continue
                for a in range(1, len(q) - 1):
                    for b in range(3):                  # trójkąt na trzy mniejsze wokół środka
                        t = np.array([q[0], q[a], q[a + 1]])
                        m = t.mean(0)
                        o = np.array([t[b], t[(b + 1) % 3], m])
                        g = o.mean(0)
                        me2 = bpy.data.meshes.new('odłamek')
                        naj = max(np.linalg.norm(o[i] - o[i - 1]) for i in range(3))
                        me2.from_pydata(((o - g) * min(los.uniform(.35, .8), los.uniform(.7, 2.1) / naj)).tolist(), [], [(0, 1, 2)])
                        me2.materials.append(paleta['szyba_c'])
                        nowy = bpy.data.objects.new('odłamek', me2)
                        dl = R * los.uniform(.05, 1.0) ** 1.3 * 2.6
                        nowy.matrix_world = Matrix.Translation(Vector(g + na_zew * dl + np.array([los.gauss(0, .22) for _ in range(3)]) * dl)) @ _losowy(los)
                        kolekcja.objects.link(nowy)
                        licz['odłamki szkła'] += 1
            bpy.data.objects.remove(ob)
        elif ob.name.startswith('plyta__') and np.linalg.norm(c - C) < R * 1.05:
            dl = R * los.uniform(.25, 1.1)
            M = Matrix.Translation(Vector(c + na_zew * dl + np.array([los.gauss(0, .30) for _ in range(3)]) * dl)) @ Matrix.Rotation(los.uniform(-1.5, 1.5), 4, Vector([los.gauss(0, 1) for _ in range(3)]).normalized())
            ob.matrix_world = M @ Matrix.Translation(Vector(-c))
            licz['płyty'] += 1
        elif ob.name.startswith('czesc__nadbudowka') and d < R:
            licz['żebra'] = licz.get('żebra', 0) + _zebra(ob, C, na_zew, R, los)
    zostaja, lecacy = [], []
    for c in ludzie:
        p = np.array(c['p'], float) * skala
        h = float(np.dot(p - C, na_zew))                # ujemne: pod poszyciem
        bok = np.linalg.norm(p - C - na_zew * h)
        if bok > R * 1.9 or not -R * 2.2 < h < R * .5 or los.random() < .12 + .5 * (bok / (R * 1.9)) ** 3:
            zostaja.append(c)
            continue
        if los.random() < .22:                          # jeszcze pod dachem, powietrze ciągnie ich do dziury
            k = los.uniform(.25, .9)
            q = p + (C - p) * k + np.array([los.gauss(0, .06) for _ in range(3)]) * R
        else:
            dl = R * (.05 + 3.1 * los.random() ** 1.15)
            q = C + (p - C - na_zew * h) * los.uniform(.2, .55) + na_zew * dl + np.array([los.gauss(0, .30), los.gauss(0, .30), los.gauss(0, .12)]) * dl
        g = Vector([los.gauss(0, 1) for _ in range(3)]).normalized()
        lecacy.append({**c, 'p': (q / skala).tolist(), 'poza': 'prozni', 'gora': list(g), 'kurs': los.uniform(0, math.tau)})
    # drobiazgi z pokładów
    for i in range(120):
        r = los.uniform(.08, .20) if i % 3 else los.uniform(.2, .45)
        me = bpy.data.meshes.new('drobiazg')
        a, b, h = r, r * los.uniform(.3, 1), r * los.uniform(.15, .7)
        me.from_pydata([(x * a, y * b, z * h) for x in (-1, 1) for y in (-1, 1) for z in (-1, 1)], [], [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)])
        me.materials.append(paleta[los.choice(('tkanina', 'tkanina_k', 'tkanina_g', 'kosc_j', 'drewno', 'zielen', 'zielen_j', 'chrom', 'kosc'))])
        o = bpy.data.objects.new('drobiazg', me)
        dl = R * (.1 + 2.6 * los.random() ** 1.2)
        s = C + np.array([los.uniform(-.5, .5) * R, los.uniform(-.4, .4) * R, 0])
        o.matrix_world = Matrix.Translation(Vector(s + na_zew * dl + np.array([los.gauss(0, .24) for _ in range(3)]) * dl)) @ _losowy(los)
        kolekcja.objects.link(o)
    _mgla(C, na_zew, R, kolekcja)
    print('wyrwa:', licz, 'wyrzuceni', len(lecacy))
    return zostaja, lecacy


def _zebra(ob, C, na_zew, R, los):
    """Żebra dachu wygięte na zewnątrz, w środku wyrwy urwane."""
    import bmesh
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    nr = {i for i, m in enumerate(ob.data.materials) if m and m.name.endswith(('kosc_j', 'chrom'))}
    zeb = [f for f in bm.faces if f.material_index in nr and f.calc_center_median().z > C[2] - R * .42 and (np.array(f.calc_center_median()[:]) - C) @ na_zew > -R * .5]
    kr = list({e for f in zeb for e in f.edges if e.calc_length() > 1.2 and (np.array(((e.verts[0].co + e.verts[1].co) / 2)[:]) - C) @ (np.array(((e.verts[0].co + e.verts[1].co) / 2)[:]) - C) < (2.2 * R) ** 2})
    if kr:
        bmesh.ops.subdivide_edges(bm, edges=kr, cuts=3, use_grid_fill=True)
    zeb = [f for f in bm.faces if f.material_index in nr and f.calc_center_median().z > C[2] - R * .42]
    usun = [f for f in zeb if np.linalg.norm(np.array(f.calc_center_median()[:]) - C) < R * los.uniform(.42, .60)]
    for v in {v for f in zeb for v in f.verts}:
        p = np.array(v.co[:])
        d = np.linalg.norm(p - C) / R
        if d < 1.05:
            k = (1.05 - d) ** 1.6
            bok = p - C - na_zew * ((p - C) @ na_zew)
            v.co = Vector(p + na_zew * k * R * .62 + bok * k * .45)
    bmesh.ops.delete(bm, geom=usun, context='FACES')
    bm.to_mesh(ob.data)
    bm.free()
    return len(usun)


def _mgla(C, na_zew, R, kolekcja):
    """Powietrze zamarzające w próżni: rozszerzający się stożek rzadkiej mgły."""
    import bmesh
    me = bpy.data.meshes.new('mgła')
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, segments=32, radius1=1.0, radius2=2.3, depth=2.0, cap_ends=True)
    bm.to_mesh(me)
    bm.free()
    m = bpy.data.materials.new('mgła')
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    nd, mt, zk = materialy.wezel, materialy.mat, materialy.zakres
    p = nd(nt, 'TexCoord').outputs['Object']
    x = nd(nt, 'SeparateXYZ', {0: p})
    r = mt(nt, 'SQRT', mt(nt, 'ADD', mt(nt, 'MULTIPLY', x.outputs[0], x.outputs[0]), mt(nt, 'MULTIPLY', x.outputs[1], x.outputs[1])))
    w = mt(nt, 'ADD', mt(nt, 'MULTIPLY', x.outputs[2], .65), 1.65)      # promień stożka na tej wysokości
    brzeg = zk(nt, mt(nt, 'DIVIDE', r, w), .15, .95, 1.0, 0.0)
    dal = zk(nt, x.outputs[2], -1.0, .95, 1.0, 0.0)
    sz = nd(nt, 'TexNoise', {'Vector': p, 'Scale': 1.5, 'Detail': 5.0, 'Roughness': .62, 'Distortion': .7}).outputs[0]
    g = mt(nt, 'MULTIPLY', mt(nt, 'MULTIPLY', brzeg, mt(nt, 'POWER', dal, 1.5)), zk(nt, sz, .40, .74, 0.0, 1.0))
    v = nd(nt, 'VolumeScatter', {'Color': (.90, .95, 1.0, 1), 'Density': mt(nt, 'MULTIPLY', g, 3.6 / R), 'Anisotropy': .25})
    nt.links.new(v.outputs[0], nd(nt, 'OutputMaterial').inputs['Volume'])
    me.materials.append(m)
    o = bpy.data.objects.new('mgła', me)
    obr = Vector(na_zew).to_track_quat('Z', 'Y').to_matrix().to_4x4()
    o.matrix_world = Matrix.Translation(Vector(C + na_zew * R * 1.25)) @ obr @ Matrix.Scale(R * .85, 4, (1, 0, 0)) @ Matrix.Scale(R * .55, 4, (0, 1, 0)) @ Matrix.Scale(R * 1.35, 4, (0, 0, 1))
    kolekcja.objects.link(o)
