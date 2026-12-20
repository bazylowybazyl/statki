"""Terra Nova M / M03. Blender 5.2, uruchamianie i kontrakt w docs/nowa-gra/frachtowiec-m03.md."""
import bpy
import bmesh
import json
import sys
import math
from mathutils import Vector
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
sys.dont_write_bytecode = True
ROOT = HERE.parents[1]
INPUT = ROOT / '.tmp/blender/frachtowiec-tn/frachtowiec-tn.blend'
OUT = ROOT / 'assets/terra-nova/frachtowiec-m03'
SHOTS = ROOT / '.tmp/m03'
BLEND = OUT / 'TN-M-M03.blend'
ARGS = sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
FPS, END = 24, 768
NOSE = -13.75
LIFT = (106 + 1/3, -31, 22)
SAMPLE = '21-P-G'
PAINT = ('cegla', 'kreda', 'petrol', 'miod')
EMPTY = {(0,1,0), (0,1,1), (2,0,1), (3,0,0), (3,0,1)}
SIDES = ((1, 'L'), (-1, 'P'))
PAIR = (-1, 1)
ZERO = (0, 0, 0)
SHIP = 'TN_M'
PORT = 'M03'
MATS = {}
SLOTS = []
MOVES = {}
COLS = {}


def material(name, color, metal, rough, power=0):
    m = bpy.data.materials.new('M03_' + name)
    m.use_nodes = True
    c = tuple((int(color[i:i+2],16)/255)**2.2 for i in (0,2,4)) + (1,)
    m.diffuse_color = c
    p = m.node_tree.nodes.get('Principled BSDF').inputs
    p['Base Color'].default_value = c
    p['Metallic'].default_value = metal
    p['Roughness'].default_value = rough
    if power:
        p['Emission Color'].default_value = c
        p['Emission Strength'].default_value = power
    MATS[name] = m


def palette():
    material('powloka', 'c5bfb3', .23, .53)
    material('ceramika', 'ddd6c9', .18, .52)
    material('beton', '979591', .5, .38)
    material('mosiadz', 'ca7531', .65, .33)
    material('zolty', 'f59a17', .34, .33)
    material('ochra', 'b5550e', .42, .41)
    material('lakier', '394453', .58, .34)
    material('grafit', '242c38', .47, .39)
    material('guma', '0d1420', .16, .54)
    material('stal', '82909d', .78, .27)
    material('chrom', 'ccd6df', .88, .18)
    material('turkus', '38ffb4', .08, .3, 5)
    material('lampa', 'ffb964', .08, .3, 7)
    material('led', 'b0e8ff', .08, .3, 7)


def obj(name, data=None, pos=ZERO, parent=None, group='01 Kadłub'):
    if group not in COLS:
        c = COLS[group] = bpy.data.collections.new(group)
        bpy.context.scene.collection.children.link(c)
    o = bpy.data.objects.new(name, data)
    COLS[group].objects.link(o)
    o.parent = parent
    o.location = pos
    if data is None:
        o.empty_display_size = 1.8
        o.empty_display_type = 'PLAIN_AXES'
    return o


class Parts:
    """Jeden węzeł na część ruchomą. Wymiary pudeł w pełnych jednostkach."""
    def __init__(self):
        self.v, self.f, self.mi, self.mat = [], [], [], []

    def face(self, ids, mat):
        if mat not in self.mat:
            self.mat.append(mat)
        self.mi.append(self.mat.index(mat))
        self.f.append(tuple(ids))

    def prism(self, a, b, points, mat, axis=2):
        j, n = len(self.v), len(points)
        for t in (a,b):
            for u,v in points:
                self.v.append(((t,u,v), (v,t,u), (u,v,t))[axis])
        self.face(range(j+n-1,j-1,-1), mat)
        self.face(range(j+n,j+2*n), mat)
        for i in range(n):
            x, y = j+i, j+(i+1)%n
            self.face((x,y,y+n,x+n),mat)

    def box(self, c, dims, mat, r=0, axis=2):
        i,k = (axis+1)%3, (axis+2)%3
        x,y = dims[i]/2, dims[k]/2
        a,b = c[axis]-dims[axis]/2, c[axis]+dims[axis]/2
        if r and LOD < 0:
            r = min(r, x*.92, y*.92)
            p = [(-x+r,-y),(x-r,-y),(x,-y+r),(x,y-r),(x-r,y),(-x+r,y),(-x,y-r),(-x,-y+r)]
        else:
            p = [(-x,-y),(x,-y),(x,y),(-x,y)]
        self.prism(a,b,[(u+c[i],v+c[k]) for u,v in p],mat,axis)

    def cyl(self, c, r, length, mat, axis=2, n=16):
        i,k = (axis+1)%3, (axis+2)%3
        if LOD >= 0:
            n = min(n,6)
        ang = [2*math.pi*j/n for j in range(n)]
        self.prism(c[axis]-length/2,c[axis]+length/2,
                   [(c[i]+r*math.cos(q), c[k]+r*math.sin(q)) for q in ang], mat, axis)

    def mesh(self, name):
        m = bpy.data.meshes.new(name)
        m.from_pydata(self.v, [], self.f)
        for mat in self.mat:
            m.materials.append(MATS[mat])
        m.polygons.foreach_set('material_index',self.mi)
        m.update()
        return m

    def make(self,name,pos,parent,group,bevel=0):
        o = obj(name,self.mesh(name),pos,parent,group)
        if bevel and LOD < 0:
            mod = o.modifiers.new('Fazy krawędzi', 'BEVEL')
            mod.width = bevel
            mod.segments = 2
            mod.harden_normals = True
            mod.use_clamp_overlap = False
        return o


def keys(o, entries, path='location'):
    # Klucze co dwie klatki z łagodnym startem i hamowaniem. Bez przestrzału Béziera przy styku.
    MOVES.setdefault(o.name,{})[path] = entries
    for (a,start),(b,stop) in zip(entries,entries[1:]):
        for t in ([a] if start==stop else range(a,b,2)):
            q = (t-a)/(b-a)
            setattr(o,path,Vector(start).lerp(Vector(stop),q*q*(3-2*q)))
            o.keyframe_insert(data_path=path,frame=t,group=o.name)
    setattr(o,path,entries[-1][1])
    o.keyframe_insert(data_path=path,frame=entries[-1][0],group=o.name)
    for layer in o.animation_data.action.layers:
        for strip in layer.strips:
            for bag in strip.channelbags:
                for fc in bag.fcurves:
                    for p in fc.keyframe_points:
                        p.interpolation = 'LINEAR'


def study_hull():
    """Wycinamy sam szyb i kasetę. Zachowujemy poszycie, wieże i oryginalne materiały Cycles."""
    scene = bpy.context.scene
    result = []
    for o in list(scene.objects):
        if o.type != 'MESH' or o.name.startswith(('detal__kontener-', 'detal__pokrywa-', 'detal__zaciski',
                                                 'detal__pomosty')):
            bpy.data.objects.remove(o,do_unlink=True)
            continue
        if o.name == 'detal__drobiazgi':
            # Krótsza główka śruby w świetle prowadnicy trzeciego przęsła.
            for v in o.data.vertices:
                x,y,z = v.co
                if -120.01 < x < -118 and 16 < y < 21 and 51 < z < 53:
                    v.co.x = -120+(x+120)*.18
        if o.name == 'szkielet__kregoslup':
            bm = bmesh.new()
            bm.from_mesh(o.data)
            def remove(x,y,z):
                return abs(y)>14.05 and z>-31
            for ax,d in ((1,14.05),(1,-14.05),(2,-31)):
                n = Vector(ZERO)
                n[ax] = 1
                bmesh.ops.bisect_plane(bm,geom=list(bm.verts)+list(bm.edges)+list(bm.faces),
                                       dist=1e-5,plane_co=n*d,plane_no=n)
            bmesh.ops.delete(bm,geom=[f for f in bm.faces if remove(*f.calc_center_median())],context='FACES')
            bm.to_mesh(o.data)
            bm.free()
        result.append(o)
    return result


def sockets(ship):
    for k in range(4):
        for i in range(2):
            x = 246+1/3 - 140*k - (56+2/3)*i
            for s,side in SIDES:
                for p,z in enumerate((22,-15.75)):
                    code = f'{k+1}{i+1}-{side}-{"D" if p else "G"}'
                    coord = (x,31*s,z)
                    anchor = obj('SLOT_'+code,None,coord,ship,'03 Gniazda ładowni')
                    anchor['gniazdo'] = code
                    paint = None if (k,i,p) in EMPTY else PAINT[(k*3+i*2+p+(s==1)*3+1)%4]
                    SLOTS.append(dict(id=code, xyz=coord, lakier='cegla' if code==SAMPLE else paint))


def cargo(ship):
    from m03_kontenery import kontener
    meshes = {p:kontener(p,LOD) for p in PAINT}
    for slot in SLOTS:
        if not slot['lakier']:
            continue
        o = obj('detal__kontener-'+slot['id'],meshes[slot['lakier']],slot['xyz'],ship,'04 Kontenery')
        o['lakier'] = slot['lakier']
        o['gniazdo'] = slot['id']
        side_contacts(slot['id'],o,16.5 if slot['xyz'][1]>0 else -16.5,'04 Kontenery')
        for sx in PAIR:
            for sy in PAIR:
                obj(f"TW_{slot['id']}_{'A' if sx>0 else 'B'}{'L' if sy>0 else 'P'}",
                    None,(25*sx,14.5*sy,14),o,'04 Kontenery')
    return meshes

def support_recess(hull):
    # Kieszenie po wewnętrznej stronie szybów. Zostaw rdzeń i węzły pod wręgami.
    if LOD == 2:
        return
    for o in hull:
        if LOD < 0 and o.name != 'szkielet__kregoslup':
            continue
        bm = bmesh.new()
        bm.from_mesh(o.data)
        def candidate(f):
            v = [p.co for p in f.verts]
            return (min(q.z for q in v)<8.1 and max(q.z for q in v)>5.8 and
                    max(q.x for q in v)>-258 and min(q.x for q in v)<274 and
                    max(abs(q.y) for q in v)>6.9 and min(abs(q.y) for q in v)<14.4)
        section = [f for f in bm.faces if candidate(f)]
        for ax,d in [(0,-258),(0,274),(1,-6.9),(1,6.9),(2,5.8),(2,8.1)]:
            region = set(section)
            for f in section:
                region.update(f.edges)
                region.update(f.verts)
            n = Vector(ZERO)
            n[ax] = 1
            bmesh.ops.bisect_plane(bm,geom=list(region),dist=1e-5,plane_co=n*d,plane_no=n)
            section = [f for f in bm.faces if candidate(f)]
        def inside(c):
            return -258<c.x<274 and 6.9<abs(c.y)<14.4 and 5.8<c.z<8.1
        bmesh.ops.delete(bm,geom=[f for f in section if inside(f.calc_center_median())],context='FACES')
        bm.to_mesh(o.data)
        bm.free()


def hatches(ship):
    group = '05 Prowadnice i luk'
    deck = Parts()
    for s,side in SIDES:
        if LOD <= 1:
            deck.box((8,s*49.1,40),(536,2,5),'lakier')
            deck.box((8,s*49.1,3.8),(536,2,4),'lakier')
            deck.box((8,s*10.4,8.46),(536,7,.62),'lakier')
            deck.box((8,s*45,-33),(536,10,5.5),'grafit')
        if LOD <= 0:
            deck.box((8,s*50.15,40),(536,.18,1.3),'stal')
            deck.box((8,s*16,-33),(536,6,5.5),'grafit')
        for k in range(4):
            x = 218-140*k
            if LOD <= 1:
                for dx in (-56.7,0,56.7):
                    deck.box((x+dx,s*49.1,3),(1.6,2,73),'stal')
                    deck.box((x+dx,s*25,45.4),(1.5,49.5,5.8),'lakier')
                    if LOD <= 0:
                        deck.box((x+dx,s*31,-34),(1.7,37,5),'stal')
                        deck.box((x+dx,s*49.5,43),(1.7,1.3,2.4),'zolty')
                    if LOD < 0:
                        deck.box((x+dx,s*50.2,40),(1.35,.2,2.4),'lampa')
                        deck.box((x+dx,s*50.2,1),(1.2,.2,3),'led')
            # Drugi człon prowadnicy zachowuje zakładkę 24 j. z szyną i z pokrywą.
            guide = Parts()
            for dx in (-56.7,0,56.7):
                guide.box((dx,0,0),(1.45,49,1.9),'stal')
                if LOD < 0:
                    guide.box((dx,0,.98),(.72,48,.15),'chrom')
            if LOD <= 1:
                carrier = guide.make(f'SZYNA_{k+1}_{side}',(x,s*25,49.25),ship,group,.08)
            plate = Parts()
            plate.box(ZERO,(115,48.5,2.8),'powloka',1.25)
            if LOD <= 0:
                for edge in PAIR:
                    plate.box((0,edge*22.9,1.51),(114,1.5,.32),'lakier')
                for i in range(4):
                    dx = -42.6+i*28.4
                    plate.box((dx,0,1.84),(27.8,43,.88),'ceramika' if i in (0,3) else 'powloka',1.4)
                    plate.box((dx,s*19.7,2.31),(7.2,1.2,.18),'zolty')
                    if LOD < 0:
                        for f in range(8):
                            plate.box((dx-10.85+f*3.1,-s*.6,2.55),(1.24,33,.6),'powloka',.56)
                        for j in PAIR:
                            for r in PAIR:
                                plate.cyl((dx+j*11.7,r*19.5,2.35),.52,.23,'stal',2,8)
                            plate.box((dx+j*8.6,s*24.3,.01),(4,.55,2.1),'grafit',.4,1)
                            plate.box((dx+j*8.6,s*24.62,.01),(2.4,.15,.65),'lampa')
                if LOD<0:
                    plate.box((0,0,1.6),(.6,41,.37),'stal')
                plate.box((0,s*24.28,0),(110,.14,1.25),'ochra')
            leaf = plate.make(f'detal__pokrywa-{k+1}-{side}',(x,s*24.5,51.78),ship,group,.062)
            start = 100+2*k
            for part,base,dy,h in [(leaf,24.5,49,51.78)] + ([(carrier,25,24.5,49.25)] if LOD<=1 else []):
                a, b = (x,s*base,h),(x,s*(base+dy),h)
                keys(part,[(start,a),(start+34,b),(356+2*k,b),(390+2*k,a)])
    if deck.v:
        deck.make('TN_PROWADNICE',ZERO,ship,group,.06)

    # Podpory osobne dla każdej kolumny. Po zdjęciu górnej skrzyni zsuwa się je do boków.
    supports = Parts()
    for slot in SLOTS:
        x,y,z = slot['xyz']
        s = 1 if y>0 else -1
        for sign in PAIR:
            if z<0:
                if LOD<=0:
                    supports.box((x,y+sign*14.5,z-14.4),(53,3.4,.8),'stal')
                continue
            if LOD<=1:
                arm = Parts()
                outer = sign==s
                arm.box((0,0,-1.05),(53.4,2.1 if outer else 4.6,2.1),'lakier',.52)
                if LOD<=0:
                    for j in PAIR:
                        arm.box((j*25,0,-.52),(3.3,2.15 if outer else 4.8,1.04),'zolty',.3)
                        if LOD<0:
                            arm.box((j*25,0,-1.61),(3.4,2.2 if outer else 6.6,.9),'grafit')
                            arm.box((j*25,sign*(1.12 if outer else 3.35),-1.5),(1.9,.1,.65),'turkus')
                node = arm.make('OPORA_'+slot['id']+('_L' if sign>0 else '_P'),
                                (x,y+sign*14.5,8),ship,group,.055)
                node['odsunY'] = sign*(3.46 if outer else 6)
    if supports.v:
        supports.make('TN_STOPKI_DOLNE',ZERO,ship,group,.06)


def split_nose(ship, hull, group):
    # Oś obrotu na tylnej krawędzi klina. Cała oryginalna powierzchnia nosa,
    # w tym wlot, światła i płyty policzków, porusza się razem z połówkami.
    cut = 388.
    halves = {}
    for sign,tag,z in [(1,'G',38.),(-1,'D',-49.)]:
        hinge = obj('TN_DZIOB_'+tag,None,(cut,0,z),ship,group)
        angle = (0,math.radians(-12*sign),0)
        keys(hinge,[(4,ZERO),(32,angle),(736,angle),(764,ZERO)],'rotation_euler')
        halves[sign] = hinge

    def bisect(bm,axis,value):
        n = Vector(ZERO)
        n[axis] = 1
        geo = [f for f in bm.faces if any(v.co.x >= cut-.01 for v in f.verts)]
        geom = set(geo)
        for f in geo:
            geom.update(f.edges)
            geom.update(f.verts)
        bmesh.ops.bisect_plane(bm,geom=list(geom),dist=1e-5,plane_co=n*value,plane_no=n)

    for o in hull:
        if max(p[0] for p in o.bound_box) + o.location.x < cut:
            continue
        assert o.location.length < .001, o.name
        bm = bmesh.new()
        bm.from_mesh(o.data)
        bisect(bm,0,cut)
        # Usuń maszynerię w torze kasety do oryginalnej ściany wlotu.
        if o.name in ('szkielet__dziob','systemy__dziob'):
            for ax,d in [(0,441.5),(1,21),(1,-21),(2,NOSE-10.2),(2,NOSE+10.2)]:
                bisect(bm,ax,d)
            def in_chamber(c):
                return cut<c.x<441.5 and abs(c.y)<21 and abs(c.z-NOSE)<10.2
            bmesh.ops.delete(bm,geom=[f for f in bm.faces if in_chamber(f.calc_center_median())],context='FACES')
        bisect(bm,2,NOSE)
        for f in bm.faces:
            c = f.calc_center_median()
            f.tag = c.x > cut
        if not any(f.tag for f in bm.faces):
            bm.free()
            continue
        for sign,hinge in halves.items():
            tmp = bm.copy()
            other = []
            for f in tmp.faces:
                c = f.calc_center_median()
                if c.x<=cut or sign*(c.z-NOSE)<0:
                    other.append(f)
            bmesh.ops.delete(tmp,geom=other,context='FACES')
            if tmp.faces:
                me = bpy.data.meshes.new(hinge.name+'_'+o.name)
                for mat in o.data.materials:
                    me.materials.append(mat)
                tmp.to_mesh(me)
                obj(me.name,me,-hinge.location,hinge,group)
            tmp.free()
        bmesh.ops.delete(bm,geom=[f for f in bm.faces if f.tag],context='FACES')
        if bm.faces:
            bm.to_mesh(o.data)
        else:
            bpy.data.objects.remove(o,do_unlink=True)
        bm.free()

    # Przekrój przy zawiasie, policzki wewnętrzne, osłona prowadzenia i widoczne przeguby.
    bulkhead = Parts()
    bulkhead.prism(386.5,387.99,[(-33,-42),(33,-42),(45,-34),(45,14),(33,25),(-33,25),(-45,14),(-45,-34)],'grafit',0)
    for sign,hinge in halves.items():
        skin = Parts()
        skin.box((414.7,0,NOSE+sign*10.48),(52.8,43,.5),'grafit')
        skin.box((443,0,NOSE+sign*.71),(2.1,42,1.3),'lakier')
        for s in PAIR:
            if LOD <= 1:
                xy = [(388.3,21),(450.1,21),(450.1,27.7),(388.3,48.8)]
                z = NOSE+sign*1.1
                skin.prism(z-.93,z+.93,[(x,s*y) for x,y in xy[::s]],'lakier')
                skin.box((414.9,s*21.5,NOSE+sign*5.45),(53,1,10.4),'grafit')
                if LOD <= 0:
                    skin.box((432,s*22.2,NOSE+sign*1.1),(35,1.4,1.8),'mosiadz')
                    skin.box((441.65,s*10.72,NOSE+sign*5.42),(.26,21.4,10.4),'lakier')
                    skin.cyl((391,s*45,NOSE+sign*12),3,5,'grafit',1)
                    skin.cyl((391,s*47.75,NOSE+sign*12),2.3,.7,'stal',1)
                    if LOD<0:
                        skin.cyl((391,s*48.3,NOSE+sign*12),1.2,.56,'mosiadz',1,8)
                        for j in range(7):
                            x = 393+7.5*j
                            skin.box((x,s*21.15,NOSE+sign*5.75),(3,.52,6),'stal',.24,1)
                            skin.box((x,s*20.8,NOSE+sign*4.25),(1.6,.24,.8),'lampa')
                        for j in range(10):
                            x = 394+j*5.5
                            y = 47-(x-388)*.34285
                            skin.box((x,s*y,NOSE+sign*.19),(3,1.2,.28),'stal',.28)
                        for j in range(3):
                            bulkhead.cyl((387.9,s*(30+j*4),NOSE+sign*12),1.36,26,'stal',2)
        skin.make(hinge.name+'_WNEKA',-hinge.location,hinge,group,.05)
    bulkhead.make('TN_GRODZ',ZERO,ship,group,.075)


def coupling(ship,hull):
    group = '02 Sprzęg dziobowy'
    split_nose(ship,hull,group)
    fixed = Parts()
    fixed.box((389,0,0),(2,41,20),'grafit')
    if LOD <= 1:
        for i in PAIR:
            fixed.box((415,i*18,0),(50,2.9,15),'stal',1.4,0)
            if LOD <= 0:
                fixed.box((440.18,i*18,0),(.4,2.9,12),'grafit',.52,0)
                for z in (-3.9,0,3.9):
                    fixed.box((440.46,i*18,z),(.25,1.05,2.4),'lampa')
                if LOD<0:
                    for j in range(9):
                        fixed.box((393+j*5.5,i*19.7,0),(3,.6,12),'grafit',.62,1)
    fixed.make('TN_KASETA',(0,0,NOSE),ship,group,.066)

    def piston(o,ratio):
        keys(o,[(f,(ratio*d-10,0,NOSE)) for f,d in
                [(32,0),(57,44),(70,44),(86,56),(694,56),(710,44),(723,44),(736,0)]])
    middle = Parts()
    base = Parts()
    base.box((431.35,0,0),(3.4,19,17.8),'grafit',1.3,0)
    for s in PAIR:
        middle.box((425.5,s*14.18,0),(44,3.32,12.6),'ochra',.85,1)
        if LOD<=0:
            for e in PAIR:
                middle.cyl((425.5,s*14.18,e*4),1.04,45,'chrom',0)
            if LOD < 0:
                for e in PAIR:
                    middle.box((437,s*15.89,e*4),(19,.1,2.4),'lakier')
                    middle.cyl((437,s*15.96,e*4),.48,18,'chrom',0)
                for j in range(6):
                    middle.box((437+1.4*j,s*15.88,0),(.62,.11,3.25),'grafit')
            middle.box((447.67,s*14.18,0),(.7,3.1,12),'stal',.44,0)
            middle.box((448.1,s*14.18,0),(.3,1.28,6),'led')
        if LOD<=1:
            base.box((417.9,s*10.93,0),(29.8,2.9,11.6),'zolty',1.25,1)
            if LOD<=0:
                base.box((426,s*10.93,5.82),(11,1.6,.25),'chrom')
                base.box((426,s*10.93,-5.82),(11,1.6,.25),'chrom')
                base.box((433.12,s*10.9,0),(.7,2.9,8.6),'grafit')
                base.box((433.53,s*10.9,0),(.18,.95,5.6),'lampa')
                base.box((433.3,s*4.4,0),(.55,1.65,17.4),'stal')
                if LOD < 0:
                    for j in range(7):
                        base.box((422+1.25*j,s*12.39,0),(.52,.14,6),'grafit')
                    for e in PAIR:
                        base.cyl((433.16,s*8,e*5.1),.85,.56,'chrom',0,8)
    if LOD<=1:
        piston(middle.make('TN_STOPIEN_1',(0,0,NOSE),ship,group,.09),.5)
    root = base.make('TN_STOPIEN_2',(0,0,NOSE),ship,group,.095)
    piston(root,1)
    # Płaskie szczęki. Przy z=10,6 ich gardziel obejmuje szyjkę R4,4 tuż za tarczą.
    for s,name in ((1,'G'),(-1,'D')):
        p = Parts()
        p.box((441.825,0,0),(16.35,14.4,4),'zolty',1.15,1)
        p.box((448.08,0,-s*4.1),(3.84,14.4,4.2),'stal',.68)
        if LOD <= 1:
            p.box((434.91,0,-s*4.3),(2.65,13.4,4.6),'lakier',.18,0)
            if LOD < 0:
                for e in PAIR:
                    p.box((434.95,e*6.76,-s*4.26),(1.6,.16,3.7),'chrom')
                    p.cyl((434.92,e*6.96,-s*5.2),.49,.42,'grafit',1,6)
            if LOD<=0:
                p.box((441,0,s*2.15),(11,11,.4),'grafit',.78)
                for e in PAIR:
                    p.cyl((436.3,e*7.4,0),1.68,.7,'grafit',1)
                    p.cyl((436.3,e*7.95,0),1.15,.42,'chrom',1,8)
                    p.box((443,e*7.4,0),(7.6,.5,2.25),'ochra',.4,1)
                    p.box((448,e*7.42,-s*3.9),(2.2,.46,2.8),'lakier',.44,1)
                    p.box((450.13,e*4.85,-s*3.9),(.3,3.26,.68),'turkus')
                    if LOD<0:
                        p.box((443,e*7.7,0),(5.8,.18,1.15),'guma')
                        for i in range(4):
                            p.box((440.9+i*1.4,e*7.81,0),(.56,.08,.8),'ceramika')
                        p.cyl((436.3,e*8.24,0),.66,.25,'guma',1,6)
                        p.box((441,e*4,s*2.46),(9,1.09,.32),'chrom')
                if LOD < 0:
                    for i in range(6):
                        p.box((437.1+i*1.58,0,s*2.48),(.82,4,.32),'zolty')
                    for e in PAIR:
                        p.cyl((448,e*7.85,-s*3.8),.66,.55,'chrom',1,8)
        finger = p.make('TN_SZCZEKA_'+name,(0,0,s*6.92),root,group,.075)
        keys(finger,[(t,(0,0,s*d)) for t,d in
                     [(57,6.92),(70,15.25),(86,15.25),(96,10.6),(684,10.6),(694,15.25),(710,15.25),(723,6.92)]])
    obj('DOCK_TCP',None,(446,0,0),root,group)
    obj('DOCK_M03',None,(492,0,NOSE),ship,group)

SIDE_SAMPLE = '22-P-D'
SIDE_X = 49+2/3


def side_contacts(name, node, y, group):
    for i in PAIR:
        for j in PAIR:
            code = ('A' if i>0 else 'B')+('G' if j>0 else 'D')
            obj('BOK_'+name+'_'+code,None,(25*i,y,12.16*j),node,group)


def shutter(s, k, row, j):
    p = Parts()
    paint = ['lakier','ceramika','powloka'][j]
    if LOD>=1:
        p.v = [(-55.4,0,-5.77),(55.4,0,-5.77),(55.4,0,5.77),(-55.4,0,5.77)]
        p.face((0,1,2,3) if s<0 else (3,2,1,0),paint)
        return p
    p.box(ZERO,(110.8,.68,11.55),paint,.46,1)
    if LOD==0:
        if not j:
            p.box((0,s*.41,row*4.4),(108,.14,1.3),'ochra')
        return p
    # Wytłoczenia, listwa uszczelniająca i znaczniki kursu na zewnętrznym piórze.
    p.box((0,s*.37,-row*5.45),(109,.12,.43),'guma')
    for i in PAIR:
        p.box((i*53.6,s*.405,0),(2.65,.16,10.45),'stal',.49,1)
        for q in PAIR:
            p.cyl((i*53.6,s*.52,q*3.4),.49,.12,'grafit',1,8)
        if j:
            for a in range(2):
                dx = i*(13.12+a*26.08)
                p.box((dx,s*.405,0),(25.7,.15,9.95),'beton',.65,1)
                p.box((dx,s*.502,0),(25.25,.12,9.47),paint,.65,1)
                for t in range(3):
                    p.box((dx+i*(7.6+1.12*t),s*.59,-row*2.7),(.62,.058,2.1),'lakier')
            p.box((i*48.3,s*.594,row*2.6),(5,.066,1.55),'ochra')
        else:
            p.box((i*30,s*.4,0),(40.1,.2,7.77),'grafit',.75,1)
            p.box((i*30,s*.517,row*3.1),(38,.07,.68),'mosiadz')
            p.box((i*47,s*.54,-row*.6),(3.8,.12,1.22),'lampa')
            for q in range(6):
                p.box((i*(14+q*2.3),s*.518,-row*.55),(1.3,.085,3.8),'lakier')
            for q in range(3):
                x = i*(35+q*2.9)
                p.prism(min(s*.5,s*.58),max(s*.5,s*.58),
                        [(-2.7,x-1.6),(1.7,x+.5),(1.7,x+2),(-2.7,x-.1)],'zolty',1)
    if not j:
        p.box((0,s*.42,0),(17,.22,9.9),'powloka',1.25,1)
        if row>0:
            # Numery przedziałów czytelne z obu burt.
            for cx,digit in [(3.1*s,0),(-3.1*s,k+1)]:
                for q,(dx,z,w,h) in enumerate([(0,3,4,.86),(2,1.5,.9,2.8),(2,-1.5,.9,2.8),
                                               (0,-3,4,.86),(-2,-1.5,.9,2.8),(-2,1.5,.9,2.8),(0,0,4,.86)]):
                    if str(q) in ['012345','12','01643','01623','5612'][digit]:
                        p.box((cx-s*dx,s*.562,z),(w,.08,h),'grafit')
        else:
            for i in PAIR:
                p.box((i*4.3,s*.567,0),(5.5,.1,3.52),'grafit',.5,1)
                p.box((i*4.3,s*.63,0),(3.55,.09,.92),'led')
    return p


def side_doors(ship):
    group = '08 Burty teleskopowe'
    guides = Parts()
    for s,side in SIDES:
        for k in range(4):
            x = 218-140*k
            if LOD<0:
                for i in PAIR:
                    guides.box((x+i*56.65,s*51.75,2.4),(2.12,4.35,90.8),'grafit',.3)
                    guides.box((x+i*56.65,s*54.01,2.4),(1.52,.23,90.2),'stal')
                    for z in (-39,45):
                        guides.box((x+i*56.65,s*54.18,z),(1.92,.17,5),'zolty')
            for row,tag,z in [(1,'G',43),(-1,'D',-36.8)]:
                for j in range(3):
                    y = s*(53.15-1.2*j)
                    closed = (x,y,3.5+row*(5.84+11.16*j))
                    stacked = (x,y,z)
                    name = f'BURTA_{side}_{k+1}_{tag}{j+1}'
                    leaf = shutter(s,k,row,j).make(name,closed,ship,group,.024)
                    delay = 2*k
                    keys(leaf,[(400+delay+6*j,closed),(434+delay,stacked),
                               (640+delay,stacked),(674+delay-6*j,closed)])
    if guides.v:
        guides.make('TN_RAMY_BURT',ZERO,ship,group,.05)


def side_station(port):
    group = '09 M03 · odbiór boczny'
    # Przesunięcie rodzica ustawia cały stół z torem i cyklem w osi wybranego gniazda.
    port = obj('M03_BOK',None,ZERO,port,group)
    x,z = SIDE_X,-15.75
    table = Parts()
    table.box((0,-117,-21),(70,124,7.5),'grafit',2)
    for i in PAIR:
        table.box((i*32,-117,-17.35),(7,124,3.5),'ochra',.93)
        table.box((i*32,-117,-14.8),(4,123,1.6),'stal',.62)
        table.box((i*32,-117,-13.65),(1.5,123,.7),'chrom')
        table.box((i*23,-117,-16.2),(8.2,124,2.24),'lakier')
        for q in range(33):
            table.cyl((i*23,-58.5-q*3.625,-15.25),1.25,7,'stal',0,12)
        for q in range(10):
            table.box((i*35.42,-61-q*12.3,-19.7),(.35,6.6,1.2),'lampa')
        for q in range(6):
            table.box((i*14,-65-q*20,-17.2),(7,18,.6),'lakier',.76)
        table.box((i*31,-146,-17.5),(10,4,3.1),'zolty')
    table.make('M03_BOK_STOL',(x,0,z),port,group,.075)
    obj('M03_BOK_ODBIOR',None,(x,-131,z),port,group)
    # Cztery stopki z elektromagnesami opierają się o narożniki. Płozy zostają na torze poza statkiem.
    p, sled = Parts(), Parts()
    for i in PAIR:
        p.box((i*24,-6,0),(4,4,27.3),'zolty',.74,1)
        p.box((0,-6,i*9.5),(46,3.65,3.9),'ochra',.66,1)
        p.box((0,-8,i*9.5),(38,.43,2.9),'zolty',.32,1)
        p.box((0,-8.32,i*9.5),(9,.42,1.8),'grafit',.28,1)
        for j in PAIR:
            p.cyl((i*25,-.6,j*12.16),1.31,1.2,'chrom',1)
            p.cyl((i*25,-2.8,j*12.16),1.58,3.2,'grafit',1)
            p.box((i*24,-8.25,j*9.5),(5.5,1.2,6.84),'lakier',1,1)
            p.cyl((i*24,-9,j*9.5),1.41,.84,'stal',1,8)
            p.cyl((i*24,-9.45,j*9.5),.67,.24,'turkus',1)
            p.box((j*2,-8.53,i*9.5),(2.5,.18,.65),'led')
        p.box((i*24,-8,0),(3.6,.6,9.7),'grafit',.68,1)
        for q in range(5):
            p.box((i*24,-8.36,-3.6+1.8*q),(2.35,.2,.77),'zolty')
        sled.box((i*32,-14,-11.25),(6,12,4.1),'grafit',.75)
        sled.box((i*32,-14,-8.9),(5.2,10,.88),'zolty',.67)
        sled.box((i*32,-13,-4),(4.5,6.2,10.3),'lakier',.83,0)
        sled.box((i*28,-11,0),(11,6,4.32),'zolty',.67)
        sled.cyl((i*34,-13,0),2.1,1.2,'stal',0)
        sled.cyl((i*34.7,-13,0),1.26,.51,'grafit',0,6)
    holder = p.make('M03_BOK_CHWYTAK',(x,-156,z),port,group,.064)
    sled.make('M03_BOK_WOZEK',ZERO,holder,group,.083)
    side_contacts('MAG',holder,0,group)
    keys(holder,[(t,(x,y,z)) for t,y in [(440,-156),(474,-47.5),(482,-47.5),(526,-147.5),
                                            (540,-156),(554,-147.5),(598,-47.5),(606,-47.5),(640,-156)]])
    box = bpy.data.objects['detal__kontener-'+SIDE_SAMPLE]
    keys(box,[(482,(x,-31,z)),(526,(x,-131,z)),(554,(x,-131,z)),(598,(x,-31,z))])


def station():
    group = '06 M03 · stanowisko wzorcowe'
    port = obj(PORT, None,ZERO,None,group)
    anchor = obj('M03_KOLNIERZ',None,(492,0,NOSE),port,group)
    block = Parts()
    for x,r,l,m in [(-3,8.5,6,'stal'),(-6.3,6,.6,'lakier'),(-6.8,3.8,.4,'mosiadz'),
                    (4.5,4.4,9,'chrom'),(10,8.2,2,'stal'),(14,11,6,'zolty'),
                    (19,10.5,4,'grafit'),(25,13,8,'stal')]:
        block.cyl((x,0,0),r,l,m,0,32)
    block.box((34,0,0),(11,34,76),'lakier',5,0)
    block.box((44,0,0),(11,40,96),'grafit',3,0)
    for s in PAIR:
        block.box((30,0,s*27),(9,30,17),'stal',2.4,0)
        block.box((29,0,s*27),(9,23,14),'zolty',2.2,0)
        block.box((24.2,0,s*27),(1,19,6),'grafit',1.4,0)
        for e in PAIR:
            block.cyl((28,16*e,27*s),4.8,2,'grafit',1)
            block.cyl((28,17.1*e,27*s),3.7,.9,'mosiadz',1)
            block.cyl((28,17.7*e,27*s),2.3,.55,'stal',1,6)
            block.cyl((39,17.7*e,34*s),1.2,25,'mosiadz')
            block.box((28.1,e*12.7,s*11),(1.4,3.5,10),'guma',1,0)
            block.box((27.2,e*12.7,s*11),(.42,1.6,7),'turkus')
            for j in range(3):
                block.box((23.4,(2+j*2.7)*e,s*27),(.6,1.1,2.4),'lampa')
    for j in range(10):
        a = 2*math.pi*j/10
        block.cyl((10.76,9.3*math.sin(a),9.3*math.cos(a)),.63,.65,'grafit',0,6)
    block.make('M03_TRZPIEN',ZERO,anchor,group,.095)

    # Cztery bębny nad trawersą. Odwijany odcinek liny ma zawsze końce na bębnie i uchu.
    x = LIFT[0]
    table = Parts()
    table.box((0,0,-4),(69,49,6),'lakier',4)
    for i in PAIR:
        table.box((i*25,0,-.8),(5,38,1.6),'stal',1.1)
        table.box((0,i*21,-.5),(56,2,1.6),'zolty',.72)
        table.box((i*31,0,-1),(3,39,2),'zolty',1)
        for j in PAIR:
            table.box((i*31,j*20,-1),(6,6,6),'grafit',1)
            table.box((i*31,j*20,2.1),(4,2,.52),'turkus')
            table.box((i*23,j*24.6,-4),(12,.8,1),'lampa')
        for q in range(7):
            table.box((0,i*(2+2.42*q),-.97),(38,1.5,.4),'grafit')
    table.make('M03_STOL',(x,-174,82),port,group,.16)
    obj('M03_ODBIOR',None,(x,-174,96),port,group)
    rail = Parts()
    for s in PAIR:
        rail.box((s*19,-81,0),(5,274,9),'zolty',1)
        for h in PAIR:
            rail.box((s*19,-81,h*4.55),(8,274,1.1),'lakier')
    rail.make('M03_TOR',(x,0,190),port,group,.18)
    carriage = Parts()
    carriage.box((0,0,0),(50,28,6),'zolty',2.7)
    carriage.box((0,0,-3.3),(43,23,1.5),'grafit',1.8)
    for i in PAIR:
        for j in PAIR:
            carriage.cyl((18*i,j*10,-6),3.2,9,'grafit',0)
            carriage.cyl((23*i,j*10,-6),2.7,1.2,'stal',0)
            carriage.box((i*15,j*14,-.3),(7,.5,1.2),'lampa')
    trolley = carriage.make('M03_WOZEK',(x,-31,181.8),port,group,.15)
    p = Parts()
    for sx in PAIR:
        p.box((sx*18,0,6),(5,30.5,4.5),'zolty',1.15)
        p.box((sx*18,0,8.45),(3.8,25,.5),'ochra',1.2)
        for sy in PAIR:
            p.box((sx*25,sy*14.5,1.3),(3,3,2.6),'stal',.24)
            p.box((sx*24,sy*14,3.1),(5,4,2.7),'grafit',.6)
            p.cyl((sx*18,sy*10,10),2.5,3.6,'grafit',0)
            p.cyl((sx*18,sy*10,10),1.4,4.1,'chrom',0)
            p.box((sx*24,sy*16.1,3.1),(2.3,.3,.76),'turkus')
            for q in range(4):
                p.box((sx*(10.3+q*1.6),sy*15.65,6),(.87,.3,2.5),'grafit')
        p.box((0,sx*13.8,6),(52,3.5,4.5),'zolty',1.24,1)
        p.box((0,sx*15.69,6),(12,.45,3.2),'grafit',.48,1)
        for j in range(3):
            p.box(((j-1)*3,sx*16,6),(2.1,.19,.68),'lampa')
        p.box((0,sx*5,5.7),(32,1.3,2.4),'stal')
    p.box((0,0,6),(13,15,6),'lakier',1.6)
    p.box((0,0,9),(11,13,1.2),'zolty',1)
    spreader = p.make('M03_TRAWERSA',(x,-31,134),port,group,.09)
    wire = Parts()
    for i in PAIR:
        for j in PAIR:
            wire.cyl((i*18,j*10,-.5),.39,1,'stal',2,10)
            obj('TW_M03_'+('A' if i>0 else 'B')+('L' if j>0 else 'P'),None,(25*i,14.5*j,0),spreader,group)
    wire = wire.make('M03_LINY',ZERO,trolley,group)
    path = [(140,-31,134),(178,-31,36),(184,-31,36),(218,-31,134),
            (244,-174,134),(254,-174,110),(258,-174,115),(262,-174,110),(272,-174,134),(298,-31,134),(332,-31,36),
            (338,-31,36),(372,-31,134)]
    keys(trolley,[(t,(x,y,181.8)) for t,y,z in path])
    keys(wire,[(t,(1,1,181.8-z-10)) for t,y,z in path],'scale')
    keys(spreader,[(t,(x,y,z)) for t,y,z in path])
    keys(bpy.data.objects['detal__kontener-'+SAMPLE],[(t,(x,y,z-14)) for t,y,z in path[2:-2] if t!=258])
    side_station(port)
    return port


def camera(name,target,offset,width):
    cam = bpy.data.cameras.new(name)
    cam.clip_end = 20000
    cam.clip_start = .7
    cam.sensor_width = 36
    cam.lens = 36*Vector(offset).length/width
    ob = obj(name,cam,Vector(target)+Vector(offset),None,'07 Zdjęcia')
    ob.rotation_euler = (-Vector(offset)).to_track_quat('-Z','Y').to_euler()
    return ob


def photography():
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    sc.cycles.samples = 32
    sc.cycles.max_bounces = 4
    sc.cycles.use_denoising = True
    sc.cycles.sample_clamp_indirect = 4
    sc.render.resolution_percentage = 100
    sc.render.resolution_x,sc.render.resolution_y = 1920,1080
    sc.view_settings.view_transform = 'AgX'
    sc.view_settings.look = 'AgX - Medium High Contrast'
    sc.view_settings.exposure = .14
    sc.render.image_settings.file_format = 'PNG'
    sc.render.filepath = '//../../../.tmp/m03/klatka-'
    sc.world.node_tree.nodes['Wypelnienie'].inputs['Strength'].default_value = .27
    for name,direction,energy,rgb,angle in [
        ('Klucz',(0.56,-.44,1),6.35,(1,.84,.68),9),
        ('Kontra',(-.94,.26,.88),2.1,(.5,.75,1),10),
        ('Odbicie',(1,-.8,-.4),1.6,(.75,.84,1),16)]:
        light = bpy.data.lights.new(name,'SUN')
        light.energy = energy
        light.color = rgb
        light.angle = math.radians(angle)
        obj(name,light,ZERO,None,'07 Zdjęcia').rotation_euler = (-Vector(direction)).to_track_quat('-Z','Y').to_euler()
    cams = {
        'Ogólny':((48,-4,24),(1120,-2210,1030),1060),
        'Dziób':((447,0,-8),(117,-262,62),177),
        'Szczęki':((478,0,NOSE),(52,-196,33),108),
        'Klin':((418,0,-5),(126,-247,83),213),
        'Luki':((7,0,30),(490,-582,860),644),
        'Pobranie':((106,-29,77),(185,-347,252),244),
        'Suwnica':((106,-93,98),(331,-181,216),328),
        'Blokada':((107,-32,45),(152,-135,185),129),
        'Powrót':((40,-10,43),(640,-1440,740),1084),
        'Burty':((72,-46,3),(95,-354,65),227),
        'Uchwyty':((50,-62,-6),(-137,-207,38),138),
        'Wyjazd':((56,-85,-5),(257,-148,106),195),
        'Wózek':((49,-126,-14),(-126,-189,92),131),
        'Załadunek':((50,-85,-1),(-292,-165,94),218),
        'Bok':((6,-37,6),(294,-820,205),635),
        'Profil':((478,0,NOSE),(8,-167,15),108),
    }
    for name,(target,offset,width) in cams.items():
        camera(name,target,offset,width)
    sc.timeline_markers.clear()
    for f,n in [(1,'Klin'),(35,'Dziób'),(71,'Szczęki'),(97,'Luki'),(141,'Pobranie'),
                (217,'Suwnica'),(299,'Pobranie'),(322,'Blokada'),(350,'Powrót'),
                (397,'Burty'),(441,'Uchwyty'),(481,'Wyjazd'),(527,'Wózek'),
                (554,'Załadunek'),(605,'Burty'),(641,'Bok'),(685,'Profil'),(714,'Klin')]:
        m = sc.timeline_markers.new(n,frame=f)
        m.camera = bpy.data.objects[n]
    for f,n in [(32,'Otwarty dziób'),(96,'Sprzęg zaryglowany'),(140,'Dach otwarty'),
                (184,'Pobranie 21-P-G'),(254,'Rozładunek'),(332,'Załadunek'),
                (396,'Luki zamknięte'),(440,'Otwarte burty'),(482,'Wyjazd 22-P-D'),
                (526,'Odbiór boczny'),(598,'Powrót 22-P-D'),(680,'Burty zamknięte'),(764,'Gotowy do lotu')]:
        sc.timeline_markers.new(n,frame=f)
    sc.camera = bpy.data.objects['Klin']
    sc.frame_set(1)
    for screen in bpy.data.screens:
        for area in screen.areas:
            if area.type == 'VIEW_3D':
                space = area.spaces.active
                space.clip_end = 20000
                space.region_3d.view_perspective = 'CAMERA'
                space.region_3d.view_camera_zoom = 5
                space.overlay.show_overlays = False
                space.shading.type = 'SOLID'
                space.shading.color_type = 'MATERIAL'
                space.shading.show_cavity = True
                space.shading.cavity_type = 'WORLD'


def build(level,showcase=False):
    global LOD
    LOD = level
    for d in (SLOTS,MATS,MOVES,COLS):
        d.clear()
    if LOD == -1:
        bpy.ops.wm.open_mainfile(filepath=str(INPUT),load_ui=False)
        hull = study_hull()
    else:
        bpy.ops.wm.read_factory_settings(use_empty=True)
        from m03_kadlub_lod import kadlub
        hull = kadlub(LOD)
        if showcase:
            LOD = -1  # Pełna mechanika i wszystkie cztery współdzielone siatki studyjne.
    sc = bpy.context.scene
    sc.render.fps = FPS
    sc.render.fps_base = 1
    sc.frame_start,sc.frame_end = 1,END
    bpy.context.preferences.filepaths.save_version = 0
    palette()
    ship = obj(SHIP)
    for ob in hull:
        ob.parent = ship
    sockets(ship)
    cargo(ship)
    support_recess(hull)
    coupling(ship,hull)
    hatches(ship)
    side_doors(ship)
    if level<0:
        station()
        photography()
        bpy.ops.file.pack_all()
        bpy.ops.wm.save_as_mainfile(filepath=str(BLEND),compress=True)
    sc.frame_set(1)
    bpy.context.view_layer.update()
    return ship


def gpu(samples):
    prefs = bpy.context.preferences.addons['cycles'].preferences
    try:
        prefs.compute_device_type = 'OPTIX'
        prefs.get_devices()
        for d in prefs.devices:
            d.use = d.type == 'OPTIX'
    except TypeError:
        pass
    sc = bpy.context.scene
    sc.cycles.device = 'GPU' if any(d.use and d.type=='OPTIX' for d in prefs.devices) else 'CPU'
    sc.cycles.samples = samples
    sc.cycles.use_denoising = True
    sc.cycles.denoiser = 'OPTIX' if sc.cycles.device=='GPU' else 'OPENIMAGEDENOISE'
    sc.render.use_persistent_data = True
    sc.render.image_settings.file_format = 'PNG'
    sc.render.image_settings.color_mode = 'RGB'


def render_stills(shots,samples=12,w=1280):
    sc = bpy.context.scene
    gpu(samples)
    sc.render.resolution_x,sc.render.resolution_y = w,int(w*9/16)
    sc.timeline_markers.clear()
    for shot in shots:
        name, frame = shot.split('@')
        sc.frame_set(int(frame))
        sc.camera = bpy.data.objects[name]
        sc.render.filepath = str(SHOTS/(shot+'.png'))
        bpy.ops.render.render(write_still=True)


def export_glb(filename, roots, clips=()):
    """Geometria z eksportera Blendera. Kanały z tych samych krzywych co film,
    osobno dla każdego podzespołu, bez pieczenia ruchu na nieruchomych węzłach."""
    import struct
    from mathutils import Euler
    scene = bpy.context.scene
    scene.frame_set(1)
    bpy.ops.object.select_all(action='DESELECT')
    for root in roots:
        for o in (root,*root.children_recursive):
            o.select_set(True)
    path = OUT / (filename+'.glb')
    bpy.ops.export_scene.gltf(filepath=str(path), use_selection=True, export_animations=False,
                              export_format='GLB', export_yup=True, export_extras=True,
                              export_apply=False)
    raw = path.read_bytes()
    size = struct.unpack_from('<I',raw,12)[0]
    doc = json.loads(raw[20:20+size])
    binary = bytearray(raw[28+size:])
    names = {node['name']:j for j,node in enumerate(doc['nodes'])}
    triangles = sum(doc['accessors'][p['indices']]['count']//3 for node in doc['nodes']
                    if 'mesh' in node for p in doc['meshes'][node['mesh']]['primitives'])
    print(filename, 'trójkąty z instancjami', triangles)
    if not clips:
        return triangles

    def stream(data,kind):
        values = [x for row in data for x in row]
        b = struct.pack('<%df'%len(values), *values)
        idx = len(doc['bufferViews'])
        doc['bufferViews'].append(dict(buffer=0,byteOffset=len(binary),byteLength=len(b)))
        binary.extend(b)
        spec = dict(bufferView=idx,componentType=5126,count=len(data),type=kind)
        if kind=='SCALAR':
            spec.update(min=[values[0]],max=[values[-1]])
        doc['accessors'].append(spec)
        return len(doc['accessors'])-1

    def sample(fc,attr,t):
        x,y,z = [f.evaluate(t) for f in fc]
        if attr=='rotation_euler':
            q = Euler((x,y,z)).to_quaternion()
            return q.x,q.z,-q.y,q.w
        return (x,z,-y) if attr=='location' else (x,z,y)

    doc['animations'] = []
    for label,lo,hi,prefix in clips:
        samplers, channels = [], []
        for n,paths in MOVES.items():
            if n not in names or not n.startswith(prefix):
                continue
            o = scene.objects[n]
            data = o.animation_data
            bag = data.action.layers[0].strips[0].channelbag(data.action_slot)
            for attr in paths:
                fc = sorted((f for f in bag.fcurves if f.data_path==attr),key=lambda f:f.array_index)
                times = sorted({lo,hi} | {int(p.co.x) for p in fc[0].keyframe_points if lo<p.co.x<hi})
                t = stream([((frame-lo)/FPS,) for frame in times],'SCALAR')
                val = [sample(fc,attr,k) for k in times]
                idx = stream(val,'VEC4' if attr=='rotation_euler' else 'VEC3')
                path_id = dict(rotation_euler='rotation',location='translation',scale='scale')[attr]
                channels.append(dict(sampler=len(samplers),target=dict(node=names[n],path=path_id)))
                samplers.append(dict(input=t,output=idx,interpolation='LINEAR'))
        assert channels, label
        doc['animations'].append(dict(name=label,channels=channels,samplers=samplers))
    doc['buffers'][0]['byteLength'] = len(binary)
    desc = json.dumps(doc,ensure_ascii=False,separators=(',',':')).encode('utf-8')
    desc += b' '*(-len(desc)%4)
    head = struct.pack('<4sIII4s',b'glTF',2,28+len(desc)+len(binary),len(desc),b'JSON')
    path.write_bytes(head+desc+struct.pack('<I4s',len(binary),b'BIN\0')+binary)
    return triangles


def exports():
    roof = ('detal__pokrywa-', 'SZYNA_')
    nose = ('TN_DZIOB_', 'TN_STOPIEN_', 'TN_SZCZEKA_')
    clips = [('Cykl_M03',1,END,nose+roof+('BURTA_',)),('Sprzeganie',1,96,nose),
             ('Otwieranie_lukow',100,140,roof),('Zamykanie_lukow',356,396,roof),
             ('Rozprzeganie',684,END,nose)]
    for _,side in SIDES:
        prefix = 'BURTA_'+side+'_'
        clips.extend([('Otwieranie_burty_'+side,400,440,prefix),('Zamykanie_burty_'+side,640,680,prefix)])
    stats = []
    for level in (2,1,0):
        ship = build(level)
        name = f'TN-M-M03_LOD{level}'
        count = export_glb(name,[ship],clips)
        stats.append(dict(plik=name+'.glb',lod=level,trojkaty=count))
    ship = build(0,showcase=True)
    port = station()
    bpy.context.scene.frame_set(1)
    export_glb('M03-pokaz',[ship,port],[('Przeladunek_M03',1,END,'')])
    export_glb('M03-stanowisko',[port],[('Suwnica',1,END,'M03_'),
                  ('Odbior_gora',140,372,('M03_WOZEK','M03_LINY','M03_TRAWERSA')),
                  ('Odbior_bok',440,640,'M03_BOK_')])
    for paint in PAINT:
        mesh = next(o.data for o in ship.children if o.get('lakier') == paint)
        single = obj('K03_'+paint,mesh)
        for i in PAIR:
            for j in PAIR:
                obj('TW_'+('A' if i>0 else 'B')+('L' if j>0 else 'P')+'_'+paint,None,
                    (25*i,14.5*j,14),single)
        for s,side in SIDES:
            side_contacts(side+'_'+paint,single,s*16.5,'04 Kontenery')
        obj('DNO_'+paint,None,(0,0,-14),single)
        export_glb('K03-'+paint,[single])
    data = dict(model='frachtowiec-tn-m',uklad='Blender XYZ',doGLB=['x','z','-y'],
                skala=0.556632,dx=2.186,fps=FPS,klatki=[1,END],lod=stats[::-1],
                sprzeg=dict(styk=[492,0,NOSE],promienSzyjki=4.4,promienTarczy=8.5,
                            gruboscTarczy=6,skok=56,katPolowki=12),
                ladownia=dict(gniazda=SLOTS,kontener=[54,33,28],rozstawZaczepow=[50,29],
                             zZaczepu=14,skokDachu=49,przyklad=SAMPLE,stol=[LIFT[0],-174,96]),
                burty=dict(przyklad=SIDE_SAMPLE,stol=[SIDE_X,-131,-15.75],odsunY=100,
                            stykiXZ=[50,24.32],yStyku=16.5,otwarteZ=[-36.8,43],wysokoscPiora=11.55,
                            zamknieteZ=[3.5,5.84,11.16],absY=[53.15,51.95,50.75]),
                klipy=[dict(nazwa=n,klatki=[a,b]) for n,a,b,_ in clips])
    (OUT/'gniazda.json').write_text(json.dumps(data,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
    for item in stats:
        assert item['trojkaty'] <= (34000,7000,2000)[item['lod']], item


OUT.mkdir(exist_ok=True,parents=True)
SHOTS.mkdir(exist_ok=True,parents=True)
if 'glb' in ARGS:
    exports()
if 'studio' in ARGS:
    build(-1)
if 'film' in ARGS:
    bpy.ops.wm.open_mainfile(filepath=str(BLEND),load_ui=False)
    sc = bpy.context.scene
    gpu(10)
    sc.render.resolution_x,sc.render.resolution_y = 1280,720
    if 'bok' in ARGS:
        sc.frame_start,sc.frame_end = 397,684
    sc.render.filepath = str(SHOTS/('M03-bok.mp4' if 'bok' in ARGS else 'TN-M-M03-burty.mp4'))
    sc.render.image_settings.media_type = 'VIDEO'
    sc.render.image_settings.file_format = 'FFMPEG'
    sc.render.ffmpeg.format = 'MPEG4'
    sc.render.ffmpeg.codec = 'H264'
    sc.render.ffmpeg.constant_rate_factor = 'HIGH'
    sc.render.ffmpeg.ffmpeg_preset = 'GOOD'
    bpy.ops.render.render(animation=True)
if 'stills' in ARGS:
    if 'studio' not in ARGS:
        bpy.ops.wm.open_mainfile(filepath=str(BLEND),load_ui=False)
    i = ARGS.index('stills')
    render_stills(ARGS[i+3:],int(ARGS[i+1]),int(ARGS[i+2]))
