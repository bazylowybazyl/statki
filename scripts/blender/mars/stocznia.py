"""Bryły superkapitału Marsa. +X dziób, +Y lewa burta, +Z góra."""
import math
from mathutils import Vector
import bmesh
import bpy

# Długość od krawędzi dysz do krawędzi klina. Początek w osi kadłuba.
NOS = 2660
SKALA = 1550 / (NOS - 210.4)
SRODEK = Vector(((NOS + 210.4)/2, 0, -25))
sekcje = []
paleta = {}
MALOWANIE = {'szary', 'pancerz', 'jasny', 'srebro', 'ciemny', 'grafit'}


def grupa(kolekcja, nazwa, pivot=(0, 0, 0)):
    sekcje.append((kolekcja, nazwa, pivot, []))


def bryla(verts, faces, mat='szary', b=0.3):
    sekcje[-1][-1].append((verts, faces, mat, b))


def wyciagnij(dol, gora, mat, b):
    n = len(dol)
    assert len(gora) == n and n >= 3
    faces = [tuple(reversed(range(n))), tuple(range(n, 2*n))]
    faces.extend((i, (i+1) % n, n+(i+1) % n, i+n) for i in range(n))
    bryla(dol + gora, faces, mat, b)


def plyta(xy, z0, z1, mat='szary', b=0.6, gora=None):
    if gora is None:
        gora = xy
    wyciagnij([(x, y, z0) for x, y in xy], [(x, y, z1) for x, y in gora], mat, b)


def prostokat(x, y, dx, dy, c=0, a=0):
    u, v = dx/2, dy/2
    c = min(c, u*.89, v*.89)
    if c > .01:
        p = [(-u+c,-v), (u-c,-v), (u,-v+c), (u,v-c),
             (u-c,v), (-u+c,v), (-u,v-c), (-u,-v+c)]
    else:
        p = [(-u,-v), (u,-v), (u,v), (-u,v)]
    ca, sa = math.cos(a), math.sin(a)
    return [(x+ca*i-sa*j, y+sa*i+ca*j) for i, j in p]


def box(x, y, z, dx, dy, dz, mat='szary', b=.6, c=0, a=0):
    plyta(prostokat(x, y, dx, dy, c, a), z-dz/2, z+dz/2, mat, b)


def belka(p1, p2, r, mat='stal', n=10, r2=None, b=.1):
    p, q = Vector(p1), Vector(p2)
    if r2 is None:
        r2 = r
    d = (q-p).normalized()
    if d.length_squared < .5:
        raise ValueError(f'Belka o zerowej długości {p1}')
    i = d.cross(Vector((0,0,1) if abs(d.z) < .99 else (1,0,0))).normalized()
    j = d.cross(i)
    obr = [i*math.cos(math.tau*k/n) + j*math.sin(math.tau*k/n) for k in range(n)]
    wyciagnij([tuple(p+u*r) for u in obr], [tuple(q+u*max(.01,r2)) for u in obr], mat, b)


def cyl(x, y, z, r, h, mat='stal', n=24, os='Z', b=.3, r2=None):
    p = Vector((x,y,z))
    d = Vector((0,0,0))
    d['XYZ'.index(os)] = h/2
    belka(p-d, p+d, r, mat, n, r2, b)


def szczelina(p1, p2, w=1.4, mat='szew'):
    p, q = Vector(p1), Vector(p2)
    d = (q-p).normalized()
    i = d.cross(Vector((0,0,1) if abs(d.z) < .99 else (1,0,0))).normalized() * (w*.5)
    j = d.cross(i)
    obr = [-i-j, i-j, i+j, j-i]
    wyciagnij([tuple(p+u) for u in obr], [tuple(q+u) for u in obr], mat, 0)


def panel(x, y, z, dx, dy, mat='szary', h=1.6, c=3):
    box(x,y,z-.6,dx,dy,1.66,'szew',.12,c)
    box(x,y,z+h*.5,dx-1.6,dy-1.6,h,mat,.34,max(.01,c-.5))


def luk(x,y,z,dx,dy,mat='szary'):
    c = min(dx,dy)*.12
    panel(x,y,z,dx,dy,'tytan',2.2,c)
    panel(x,y,z+2.2,dx*.83,dy*.82,mat,1.35,c*.7)
    for s in (-1,1):
        box(x+dx*s*.29,y+dy*.39,z+3.45,dx*.14,3,2,'stal',.25)
        box(x+dx*s*.29,y-dy*.31,z+3.75,dx*.11,3.8,.72,'nikiel',.15)
    box(x,y-dy*.22,z+3.65,dx*.19,2,.42,'grafit',0)


def kratka(x,y,z,dx,dy,ilosc=6):
    box(x,y,z-.03,dx,dy,2.76,'tytan',.35,1.55)
    box(x,y,z+1.4,dx-2,dy-2,.35,'szew',0,1.2)
    d = (dx-3)/ilosc
    for i in range(ilosc):
        box(x+d*(i-(ilosc-1)/2),y,z+2,d*.48,dy-3,1.65,'stal',.33)


def pasy(bm, indeks, mat):
    # Cztery płaszczyzny tną lakier w poprzek płyt i uskoku burty.
    # Szczeliny, mechanizmy, obręcze i lufy zachowują własne materiały.
    skos = .095
    granice = (1897, 1989, 2011, 2029)
    for x in granice:
        bmesh.ops.bisect_plane(bm, geom=[*bm.verts,*bm.edges,*bm.faces],
                               plane_co=(x,0,0), plane_no=(1,skos,0), dist=.0002)
    for f in bm.faces:
        p = f.calc_center_median()
        x = p.x + skos*p.y
        if mat[f.material_index] in MALOWANIE and (1897 < x < 1989 or 2011 < x < 2029):
            f.material_index = indeks['czerwien']


def siatka(nazwa, czesci, maluj, detal):
    vs, fs, typy, fazy = [], [], [], []
    for punkty, sciany, kolor, faza in czesci:
        off = len(vs)
        vs.extend(punkty)
        fs.extend(tuple(j+off for j in f) for f in sciany)
        typy.extend([kolor]*len(sciany))
        fazy.extend([faza]*len(punkty))
    me = bpy.data.meshes.new(nazwa)
    me.from_pydata(vs, [], fs)
    mat = list(dict.fromkeys(typy + (['czerwien'] if maluj else [])))
    indeks = {m:i for i,m in enumerate(mat)}
    for m in mat:
        me.materials.append(paleta[m])
    me.polygons.foreach_set('material_index', [indeks[m] for m in typy])
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.recalc_face_normals(bm,faces=bm.faces[:])
    bm.normal_update()
    if detal:
        warstwa = bm.edges.layers.float.new('bevel_weight_edge')
        # Indywidualne szerokości faz. Nie zmieniamy siatki bazowej.
        for v in bm.verts:
            fazy[v.index] = min(fazy[v.index], min(e.calc_length() for e in v.link_edges)*.29)
        for e in bm.edges:
            if e.calc_face_angle(0) > .55:
                e[warstwa] = min(1., *(fazy[v.index]/4 for v in e.verts))
    if maluj:
        pasy(bm, indeks, mat)
    if not all(e.is_contiguous for e in bm.edges):
        raise ValueError('Niespójna bryła w ' + nazwa)
    bm.to_mesh(me)
    bm.free()
    me.update()
    return me


def kolekcja(nazwa):
    kol = bpy.data.collections.get(nazwa)
    if not kol:
        kol = bpy.data.collections.new(nazwa)
        bpy.context.scene.collection.children.link(kol)
    return kol


def model():
    for dzial, nazwa, pivot, czesci in sekcje:
        if not czesci:
            continue
        me = siatka(nazwa, czesci, dzial.startswith('04'), True)
        ob = bpy.data.objects.new(nazwa, me)
        kolekcja(dzial).objects.link(ob)
        if tuple(pivot) == (0,0,0):
            pivot = sum((Vector(v) for v in ob.bound_box), Vector()) / 8
        pivot = Vector(pivot)
        for v in me.vertices:
            v.co = (v.co - pivot)*SKALA
        ob.location = (pivot-SRODEK)*SKALA
        mod = ob.modifiers.new('Fazy poszycia', 'BEVEL')
        mod.width = 4*SKALA
        mod.limit_method = 'WEIGHT'
        mod.use_clamp_overlap = False
        mod.segments = 1
        mod.loop_slide = False
        me.update()
    bpy.context.view_layer.update()


def mocowania():
    """Osadzenie rygli i oznaczeń wzdłuż krawędzi większych płyt w ich własnym układzie."""
    from random import Random
    los = Random(107)
    for dzial,nazwa,pivot,czesci in list(sekcje):
        if dzial == 'Artyleria' or nazwa.startswith('Galeria burtowa'):
            continue
        # Elementy trafiają do tej samej siatki co ich płyta.
        grupa(dzial,nazwa,pivot)
        for punkty,sciany,kolor,faza in czesci:
            if kolor not in MALOWANIE or len(sciany) > 14 or faza<.2:
                continue
            powierzchnia = [Vector(punkty[i]) for i in sciany[1]]
            if len(powierzchnia)<4 or len(powierzchnia)>10:
                continue
            h = powierzchnia[0].z
            if (h < 0 and h > -90) or any(abs(p.z-h)>.01 for p in powierzchnia):
                continue
            if h<0:
                powierzchnia = [Vector(punkty[i]) for i in sciany[0]]
                h = powierzchnia[0].z
                if any(abs(p.z-h)>.01 for p in powierzchnia):
                    continue
            zwrot = 1 if h>0 else -1
            if min((max(p[i] for p in powierzchnia)-min(p[i] for p in powierzchnia)) for i in (0,1))<26:
                continue
            zwrot_obrysu = sum(p.cross(powierzchnia[(i+1)%len(powierzchnia)]).z
                                for i,p in enumerate(powierzchnia))
            for i, p in enumerate(powierzchnia):
                q = powierzchnia[(i+1)%len(powierzchnia)]
                if (q-p).length<35 or los.random()<.22:
                    continue
                u = (q-p).normalized()
                v = Vector((-u.y,u.x,0))
                if zwrot_obrysu<0:
                    v.negate()
                a = math.atan2(u.y,u.x)
                # Dwa zagłębione rygle oraz krótka kreska na krawędzi płyty.
                for punkt in (p+u*7, q-u*7):
                    x,y,_ = punkt+v*3.65
                    box(x,y,h+.12*zwrot,2.4,1.8,.69,'stal',0,a=a)
                    box(x,y,h+.44*zwrot,1.4,1.17,.41,'nikiel',0,a=a)
                if (q-p).length<52:
                    continue
                s = los.random()
                if s<.45:
                    start = p + (q-p)*.28 + v*2
                    for j,dl in enumerate((6.2,2.8,1.7)):
                        x,y,_ = start+u*(0,6.45,10.6)[j]
                        box(x,y,h+.08*zwrot,dl,1.5,.42,'srebro' if s<.35 else 'tytan',0,a=a)
                elif s<.9:
                    x,y,_ = (p+q)*.5 + v*2.85
                    box(x,y,h+.1*zwrot,16,2.2,.73,'tytan',0,a=a)
                    box(x,y,h+.5*zwrot,10,1.4,.57,'pancerz',0,a=a)
        czesci.extend(sekcje.pop()[-1])
