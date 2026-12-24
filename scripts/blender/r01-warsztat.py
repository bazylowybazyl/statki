# Wspólny warsztat Terra Novy. Wykonuje go generator portów C i przęseł orbitalnych.
# Współrzędne w metrach, scena Blendera w kilometrach, dodatnie Z w górę.
import bpy, sys, os, math
from mathutils import Vector
from math import sin, cos, pi

bpy.ops.wm.read_factory_settings(use_empty=True)
S = .001
pal = {}
def mat(key, rgb, metal=.46, rough=.42, glow=0):
    m = bpy.data.materials.new(key)
    m.use_nodes = True
    b = m.node_tree.nodes.get('Principled BSDF')
    b.inputs['Base Color'].default_value = (*rgb,1)
    b.inputs['Metallic'].default_value = metal
    b.inputs['Roughness'].default_value = rough
    b.inputs['Emission Color'].default_value = (*rgb,1)
    b.inputs['Emission Strength'].default_value = glow
    m.diffuse_color = (*rgb,1)
    m['emisja'] = glow
    pal[key] = m
    return key

armor=mat('Tytan', (.24,.315,.405))
navy=mat('Kadłub', (.062,.101,.153))
dark=mat('Grafit', (.024,.04,.063))
well=mat('Kanały', (.008,.015,.025))
ice=mat('Ceramika', (.69,.755,.789),.27)
panel=mat('Aluminium', (.44,.51,.54))
glass=mat('Szkło', (.017,.095,.134),.63,.19)
gold=mat('Suwnice', (.96,.385,.033),.34)
rust=mat('Rdza', (.5,.092,.032))
blue=mat('Kobalt', (.025,.19,.36))
teal=mat('Seledyn', (.038,.45,.43))
cyan=mat('LED lodowy', (.028,.69,1),.05,.26,3)
mint=mat('LED morski', (.05,1,.61),0,.3,2)
amber=mat('Lampy', (1,.45,.035),0,.3,3)
fire=mat('Wytop', (1,.067,.006),0,.28,5)
white=mat('Świetlówka', (.75,.92,1),0,.36,2)
red=mat('Pozycyjne', (1,.024,.01),0,.3,4)

ports={}
def station(code,name):
    global col
    col=bpy.data.collections.new(code+'   /   '+name)
    bpy.context.scene.collection.children.link(col)
    ports[code]=col
    col['kod']=code

V=[]; F=[]; M=[]; sad=[]
def emit(verts,faces,m):
    i=len(V)
    V.extend(verts)
    F.extend([tuple(i+k for k in face) for face in faces])
    M.extend([m]*len(faces))
def section(name, kod=None, rodzaj=None, podpory=None, profil=None, ao=None):
    if not V:
        if sad: raise ValueError('Brak fundamentu nasadzeń: '+name)
        return
    mesh=bpy.data.meshes.new(name)
    mesh.from_pydata([tuple(a*S for a in v) for v in V],[],F)
    keys=list(dict.fromkeys(M))
    for k in keys: mesh.materials.append(pal[k])
    mesh.polygons.foreach_set('material_index',[keys.index(k) for k in M])
    mesh.update()
    obj=bpy.data.objects.new(name,mesh)
    col.objects.link(obj)
    if kod: obj['tn_kod']=kod
    if rodzaj: obj['tn_rodzaj']=rodzaj
    if podpory: obj['tn_podpory']=podpory
    if profil: obj['tn_profil']=profil
    if ao: obj['tn_ao']=ao   # siła okluzji części, bez wpisu pełna
    if sad:
        obj['tn_sad']=[round(float(t),3) for t in sad]
        sad.clear()
    V.clear(); F.clear(); M.clear()


def zapisz_montaz(sciezka):
    """Granice części w tym samym porządku, w którym export() scala ściany.

    Kolory i kod powierzchni zostają bez zmian. Każda część to zakres indeksów
    jednej siatki, bez dodatkowych atrybutów wierzchołków i osobnych materiałów.
    """
    import json, re, unicodedata
    wynik = {}
    for model,kolekcja in ports.items():
        indeks,grupy = 0,{}
        for ob in kolekcja.objects:
            nazwa = ob.data.name
            ascii = unicodedata.normalize('NFKD',nazwa.lower().replace('ł','l')).encode('ascii','ignore').decode()
            kod = ob.get('tn_kod',re.sub('[^0-9a-z]+','-',ascii).strip('-'))
            if not kod or kod in grupy: raise ValueError(f'Powtórzony klucz {model}/{kod}')
            siatka = ob.data
            n = sum((len(p.vertices)-2)*3 for p in siatka.polygons)
            granice = [round(f(v[i] for v in ob.bound_box)/S,2) for f in (min,max) for i in range(3)]
            grupa = dict(start=indeks,ile=n,pudlo=granice)
            for pole in ('rodzaj','podpory','profil','sad'):
                wartosc=ob.get('tn_'+pole)
                if wartosc is not None:
                    grupa[pole] = wartosc if isinstance(wartosc,str) else list(wartosc)
            grupy[kod] = grupa
            indeks += n
        wynik[model] = grupy
    Path(sciezka).write_text(json.dumps(wynik,ensure_ascii=False,separators=(',',':'))+'\n',encoding='utf-8')

def hull(poly,layers,m):
    n=len(poly)
    v=[(x*fx+cx,y*fy+cy,z) for z,fx,fy,cx,cy in layers for x,y in poly]
    faces=[tuple(range(n-1,-1,-1)),tuple(range(len(v)-n,len(v)))]
    for j in range(len(layers)-1):
        for i in range(n):
            a=j*n+i; b=j*n+(i+1)%n
            faces.append((a,b,b+n,a+n))
    emit(v,faces,m)
def block(x,y,z,w,d,h,m,cut=0,bevel=0):
    a=w/2;b=d/2;t=min(cut,a*.98,b*.98)
    p=[(-a,-b),(a,-b),(a,b),(-a,b)] if not t else [(-a+t,-b),(a-t,-b),(a,-b+t),(a,b-t),(a-t,b),(-a+t,b),(-a,b-t),(-a,-b+t)]
    g=min(bevel,h*.45,a*.4,b*.4)
    layers=[(z,1,1,x,y),(z+h-g,1,1,x,y)]
    if g: layers.append((z+h,1-g/a,1-g/b,x,y))
    hull(p,layers,m)
def drum(x,y,z,r,h,m,n=16,rt=None,sy=1):
    p=[(cos((i+.5)*2*pi/n),sin((i+.5)*2*pi/n)) for i in range(n)]
    s=rt if rt is not None else r
    hull(p,[(z,r,r*sy,x,y),(z+h,s,s*sy,x,y)],m)
def beam(a,b,w,m,d=None,n=4):
    a=Vector(a);b=Vector(b);t=(b-a).normalized()
    u=t.cross(Vector((0,0,1)) if abs(t.z)<.98 else Vector((0,1,0))).normalized()
    v=t.cross(u)
    r=.5/cos(pi/n)
    verts=[p+u*(r*w*cos((i+.5)*2*pi/n))+v*(r*(d or w)*sin((i+.5)*2*pi/n)) for p in (a,b) for i in range(n)]
    faces=[tuple(range(n-1,-1,-1)),tuple(range(n,n*2))]
    for i in range(n):
        j=(i+1)%n;faces.append((i,j,n+j,n+i))
    emit(verts,faces,m)
def line(pts,w,m,d=None,n=4):
    for a,b in zip(pts,pts[1:]): beam(a,b,w,m,d,n)

# Siatki do gry. Wypiek triangulowany po jednej siatce na budynek, bez pomocników i świateł sceny.
# COLOR_0: liniowy kolor powłoki. Alfa jest kodem materiału w R01, w innych portach flagą emisji.
def wypiek_tn(mesh, colors, sila=None):
    # Okluzja otoczenia w kolorze wierzchołków. Jednostki Blendera = 1000 j. świata.
    from mathutils.bvhtree import BVHTree
    bvh=BVHTree.FromPolygons([v.co for v in mesh.vertices],[p.vertices[:] for p in mesh.polygons])
    kierunki=[]
    for i in range(27):
        az=i*2.39996323
        z=(i+.5)*2/27-1
        r=math.sqrt(1-z*z)
        kierunki.append(Vector((r*cos(az),r*sin(az),z)))
    for i,v in enumerate(mesh.vertices):
        r,g,b,typ=colors[i]
        if typ>.55 or typ==.44: continue   # .44: barwa niesie wymiary witryny, okluzja by je zmieniła
        n=v.normal
        start=v.co+n*.005
        total=0;free=0
        for d in kierunki:
            a=d.dot(n)
            if a<.08: continue
            total+=a
            hit=bvh.ray_cast(start,d,1.58)[3]
            free+=a*(1 if hit is None else min(1,(hit/1.58)**.62))
        ao=.112+.888*(free/max(total,.001))**1.25
        # Wielka gładka ściana ma wierzchołki tylko w narożach, przy gzymsie i przy ziemi, więc pełna okluzja ściemnia ją całą.
        k=min(sila[i] if sila else 1,.45 if typ==.41 else 1)
        if k<1: ao=1-(1-ao)*k
        colors[i]=(r*ao,g*ao,b*ao,typ)

def export(path, terra_nova=False):
    bpy.ops.object.select_all(action='DESELECT')
    if '--montaz' in sys.argv:
        bpy.context.view_layer.update()
        zapisz_montaz(sys.argv[sys.argv.index('--montaz')+1])
        if '--tylko-montaz' in sys.argv: return
    temp=[]
    for code,src in ports.items():
        vs=[]; fs=[]; colors=[]; sila=[]
        tn=terra_nova or code.startswith('R01')
        typy={slab:.06,signal:.11,brass:.17,vent:.23,glazing:.35,szklo_ogrodu:.47,soft:.61,alert:.70,strip:.81,polar:.85,enamel:.89,scuk:.925,aqua:1.}
        typy.update(globals().get('KODY_TECHNIKI',{}))
        for obj in src.objects:
            g=obj.data
            beg=len(vs)
            vs.extend([obj.matrix_world @ v.co for v in g.vertices])
            colors.extend([None]*len(g.vertices))
            sila.extend([obj.get('tn_ao',1)]*len(g.vertices))
            for poly in g.polygons:
                m=g.materials[poly.material_index]
                color=(*m.diffuse_color[:3],typy.get(m.name,0.) if tn else float(m['emisja']>0))
                face=tuple(i+beg for i in poly.vertices)
                for i in face: colors[i]=color
                fs.append(face)
        mesh=bpy.data.meshes.new(code)
        mesh.from_pydata(vs,[],fs)
        mesh.update()
        if tn: wypiek_tn(mesh, colors, sila)
        attr=mesh.color_attributes.new(name='Metal',type='FLOAT_COLOR',domain='POINT')
        attr.data.foreach_set('color',[q for c in colors for q in c])
        mesh.color_attributes.active_color=attr
        o=bpy.data.objects.new(code,mesh)
        bpy.context.scene.collection.objects.link(o)
        o.select_set(True)
        temp.append(o)
    bpy.ops.export_scene.gltf(filepath=path,export_format='GLB',use_selection=True,export_yup=False,
        export_materials='NONE',export_vertex_color='ACTIVE',export_active_vertex_color_when_no_material=True,export_texcoords=False)
    for o in temp:
        g=o.data
        bpy.data.objects.remove(o,do_unlink=True)
        bpy.data.meshes.remove(g)
