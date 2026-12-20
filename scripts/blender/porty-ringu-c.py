# Blender 5.2 --background --factory-startup --python scripts/blender/porty-ringu-c.py -- porty-c.glb
# Zestaw C. Jednostki wejściowe jak w symulacji. Blender w kilometrach, dodatnie Y od Ziemi.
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

V=[]; F=[]; M=[]
def emit(verts,faces,m):
    i=len(V)
    V.extend(verts)
    F.extend([tuple(i+k for k in face) for face in faces])
    M.extend([m]*len(faces))
def section(name):
    if not V: return
    mesh=bpy.data.meshes.new(name)
    mesh.from_pydata([tuple(a*S for a in v) for v in V],[],F)
    keys=list(dict.fromkeys(M))
    for k in keys: mesh.materials.append(pal[k])
    mesh.polygons.foreach_set('material_index',[keys.index(k) for k in M])
    mesh.update()
    obj=bpy.data.objects.new(name,mesh)
    col.objects.link(obj)
    V.clear(); F.clear(); M.clear()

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

# Oznaczenia z geometrii, czytelne bez tekstur od strony kosmosu.
letters={'R':['11110','10001','10001','11110','10100','10010','10001'],
'H':['10001','10001','10001','11111','10001','10001','10001'],
'M':['10001','11011','10101','10101','10001','10001','10001'],
'P':['11110','10001','10001','11110','10000','10000','10000'],
'0':['01110','10001','10001','10001','10001','10001','01110'],
'1':['00100','01100','00100','00100','00100','00100','01110'],
'2':['11110','00001','00001','01110','10000','10000','11111'],
'3':['11110','00001','00001','01110','00001','00001','11110'],
'4':['10010','10010','10010','11111','00010','00010','00010']}
def label(code,x,y,z,k,m,vertical=False):
    for j,g in enumerate(code):
        for row,bits in enumerate(letters[g]):
            for i,b in enumerate(bits):
                if b=='0': continue
                q=x-(6*(j-1)+i-2)*k
                if vertical: block(q,y,z+(3-row)*k,k,18,k,m)
                else: block(q,y+(row-3)*k,z,k,k,13,m)

def base(code,led,lanes):
    # Rama dolna i trzy kanały transportowe od przyczółków poniżej trasy. Wierzch na -3000.
    for x in (-4900,0,4900):
        reach=5600+43752-math.sqrt(43752**2-max(0,abs(x)-720)**2)
        block(x,(2900-reach)/2,-3740,1440,reach+2900,740,navy,40,90)
        for side in (-1,1):
            block(x+side*485,(1200-reach)/2,-3040,180,reach+1200,40,armor)
        block(x,1900,-3200,1870,2300,1600,dark,310)
    block(0,5220,-2250,13100,9920,1180,dark,1180,120)
    block(0,5270,-1690,14200,10540,760,navy,970,120)
    block(0,5260,-1050,13920,10500,230,armor,910,52)
    for s in (-1,1):
        for i in range(8):
            y=1650+1040*i
            block(s*7040,y,-1730,500,860,1090,armor,90,90)
            block(s*7240,y,-1320,140,680,320,dark,42)
            block(s*7320,y,-1200,21,430,45,led)
            beam((s*6170,y,-2240),(s*7070,y,-1370),222,panel,340)
        for i in range(7):
            block(s*(1470+665*i),10557,-1500,540,95,390,dark,35)
            for k in range(3): block(s*(1470+665*i)+k*125-125,10607,-1320,68,16,58,white)
    block(0,10540,-1850,2390,205,1050,well,70)
    label(code,0,10653,-1395,113,led,True)
    section('01   /   Przyczółki i kadłub')
    for idx,(center,width) in enumerate(lanes):
        d=width/2
        block(center,5300,-827,width,10370,75,well,205)
        block(center,5300,-755,width-205,10280,45,navy,185)
        for j in range(16):
            y=540+j*602
            block(center,y,-712,width-365,565,16,dark,65)
            if j<12: block(center,y,-693,47,215,12,led)
        for s in (-1,1):
            x=center+s*(d-195)
            block(x,5280,-730,168,10100,90,armor,40)
            for i in range(27):
                block(x,380+i*375,-635,61,237 if i%4==0 else 90,26,led)
            for j in (1040,3600,6030,8580):
                for k in range(3):
                    a=center+s*(d-460)
                    beam((a, j+145*k,-659),(a-s*228,j+145*k+118,-659),46,ice,16)
        label(code,center,9010,-685,104,panel)
        for s in (-1,1):
            for i in (0,1): beam((center+s*300,9900+i*150,-654),(center,9750+i*150,-654),80,led,20)
        section('02   /   Podejście '+str(idx+1))

def tower(x,y,z,h,led):
    block(x,y,z,870,925,h,navy,155,50)
    for j in (-1,1):
        block(x+j*355,y,z+120,180,1030,h-140,panel,45,45)
        for i in range(6): block(x+j*265,y+475,z+h-290-i*110,112,25,30,led)
    for w,d,b,t,m in [(1120,1100,-40,195,armor),(1360,1250,155,85,led),(1320,1220,240,172,glass),(1500,1410,412,158,ice)]:
        block(x,y,z+h+b,w,d,t,m,221,24)
    drum(x,y,z+h+566,329,128,dark,12)
    for j in (-1,1):
        v=z+h+660; q=680+190*j
        drum(x+j*182,y,v,52,q,armor,8,24)
        drum(x+j*182,y,v+q,32,55,red,8)

# Osobne moduły korzystają z tych samych funkcji siatek i wspólnej palety.
from pathlib import Path
def r01_script(name):
    script = Path(__file__).with_name('r01-' + name + '.py')
    exec(compile(script.read_text(encoding='utf-8'), str(script), 'exec'), globals())

r01_script('terra-nova')
r01_script('suwnice')
r01_script('galeria')
r01_script('stocznia')
r01_script('kanal')

station('H02','Huta orbitalna')
base('H02',amber,[(0,4130)])
for s in (-1,1):
    block(s*4500,5050,-821,4700,9410,883,dark,510,104)
    for j in range(3):
        x=s*(4110 if j!=1 else 4300)
        y=1890+j*3060
        h=2340+910*((j+(s+1)//2)%3)
        for z,r,b,m,r2 in [(32,1550,315,armor,1450),(325,1230,195,rust,1370),(520,1380,120,fire,None),
                            (635,1380,610,navy,1310),(1240,1310,250,armor,992),(1470,931,h-1470,dark,845),
                            (h,964,188,armor,1020),(h+188,1005,176,rust,890),(h+364,900,77,fire,None),
                            (h+441,725,28,well,None),(h+469,438,21,fire,None),(h+490,232,18,amber,None)]:
            drum(x,y,z,r,b,m,20,r2)
        for q in range(2):
            z=1600+q*(h-1800)*.62
            drum(x,y,z,998,138,armor,20)
            drum(x,y,z+138,977,47,fire,20)
        for k in range(12):
            t=2*pi*k/12
            vec=lambda r,z:(x+cos(t)*r,y+sin(t)*r,z)
            line([vec(1460,130),vec(1460,836),vec(1010,1510),vec(1010,h-82)],115,panel if k%3 else gold,128)
        for jx in (s*2450,s*5840):
            line([(x,y,990),(jx,y,990),(jx,y,325)],202,rust,n=8)
        section('03   /   Bateria pieców '+str(j+1))
    for j in range(4):
        x=s*(5790+j*254)
        line([(x,1150,40),(x,1150,734),(x,8430,734),(x,8860,450),(x,8860,35)],166,panel if j%2 else rust,n=8)
        for k in range(9): block(x,1620+k*743,588,225,80,274,navy)
    for k in range(14):
        y=716+622*k
        block(s*2290,y,69,345,467,310,rust,70)
        block(s*2290,y,367,270,352,41,amber,56)
    tower(s*5910,9360,48,1530,amber)
    section('04   /   Rurociągi i nastawnia')

station('M03','Magazyn i przeładunek')
base('M03',amber,[(0,3940)])
for s in (-1,1):
    x=s*4400
    block(x,5180,-819,4590,9600,585,navy,465,94)
    block(x,5120,-232,4270,9330,149,panel,292,52)
    for r in range(6):
        for j in range(7):
            xx=s*(2650+j*566); y=1340+r*1320
            h=(2+(j*13+r*7+s)%4)*266
            m=[rust,panel,blue,armor,gold,teal,ice][(r*13+j*3+s)%7]
            block(xx,y,-92,503,1075,h,m,42,32)
            for i in range(1,h//266):
                block(xx,y,-92+266*i,515,1081,29,dark)
            for i in (-1,1):
                block(xx+i*171,y,h-93,50,940,23,navy)
        if r%2: section('03   /   Stosy kontenerów')
    for x in (s*2200,s*6620):
        block(x,4850,210,210,8800,175,dark,65,41)
        for j in range(6): block(x,j*1500+1160,-130,139,337,414,gold)
    tower(s*4460,9300,-70,1270,amber)
    section('04   /   Magazyn wysokiego składu')
# Wielkie kratownice dźwigów nad pasem ładunkowym.
for i,y in enumerate((2260,6860)):
    z=2320+i*610
    for s in (-1,1):
        for j in (-1,1):
            beam((s*6560,y+j*940,343),(s*5660,y+j*352,z),309,gold,331)
            block(s*6550,y+j*925,345,552,560,413,armor,88)
        block(s*5690,y,z-120,1280,1330,415,navy,210,57)
        block(s*5900,y,z+338,104,1210,54,amber)
    for j in (-1,1):
        q=y+j*390
        for h in (0,720): block(0,q,z+h,14000,205,158,gold,28,27)
        for k in range(20):
            beam((-6700+670*k,q,z+128+600*(k%2)),(-6030+670*k,q,z+128+600*((k+1)%2)),131,gold)
    x=(-1 if i else 1)*2790
    block(x,y,z+850,1940,1370,415,armor,207,54)
    block(x,y,z+1265,1030,900,110,gold,85)
    block(x,y,z-392,1340,1190,460,navy,168)
    block(x,y,z-466,930,760,85,amber,52)
    section('05   /   Sortownia na suwnicy')

station('P04','Terminal pasażerski')
base('P04',mint,[(0,4510)])
for s in (-1,1):
    x=s*4430
    block(x,4980,-820,4130,9250,641,navy,1140,60)
    for j in range(4):
        z=-185+j*492
        w=4450-j*328
        d=9210-j*936
        y=5010-j*204
        block(x,y,z,w,d,136,ice,1010,32)
        block(x,y,z+136,w-276,d-319,315,glass,954)
        block(x,y,z+449,w-182,d-240,48,mint if j==2 else panel,977)
        for q in range(14-j):
            block(x-s*(w*.5-129),y+(q-(13-j)*.5)*427,z+202,37,223,50,white)
    block(x,4400,1780,3280,6120,240,ice,1060,125)
    for j in range(2):
        y=3000+j*2900
        drum(x,y,2020,1170,135,navy,24)
        drum(x,y,2150,1020,72,mint,24)
        drum(x,y,2220,1120,440,glass,24,851)
        drum(x,y,2660,844,271,glass,24,314)
        drum(x,y,2931,307,39,ice,24)
        for i in range(8):
            t=pi*i/4
            line([(x+r*cos(t),y+r*sin(t),z) for r,z in [(1120,2214),(852,2656),(295,2940)]],57,panel)
    for j in range(8):
        y=1220+j*977
        block(s*6600,y,-235,1540,733,366,panel,165,65)
        block(s*7020,y,142,590,570,127,teal,99,29)
    section('03   /   Galerie i świetliki')
    tower(x,9160,26,1250,mint)
    section('04   /   Wieża terminalu')
for y in (1340,6220):
    for z,b,m in [(1410,220,armor),(1630,465,glass),(2095,200,ice)]:
        block(0,y,z,6100,1130,b,m,115,40)
    for j in range(19):
        block((j-9)*247,y+575,1730,162,28,108,mint)
        block((j-9)*247,y,2295,112,961,43,panel)
    section('05   /   Łączniki pasażerskie')

# Siatki do gry. Wypiek triangulowany po jednej siatce na budynek, bez pomocników i świateł sceny.
# COLOR_0: liniowy kolor powłoki. Alfa jest kodem materiału w R01, w innych portach flagą emisji.
def wypiek_tn(mesh, colors):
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
        if typ>.55: continue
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
        colors[i]=(r*ao,g*ao,b*ao,typ)

def export(path):
    bpy.ops.object.select_all(action='DESELECT')
    temp=[]
    for code,src in ports.items():
        vs=[]; fs=[]; colors=[]
        tn=code.startswith('R01')
        typy={slab:.06,signal:.11,brass:.17,vent:.23,glazing:.35,soft:.61,alert:.70,strip:.81,polar:.85,enamel:.89,scuk:.925,aqua:1.}
        for obj in src.objects:
            g=obj.data
            beg=len(vs)
            vs.extend([obj.matrix_world @ v.co for v in g.vertices])
            colors.extend([None]*len(g.vertices))
            for poly in g.polygons:
                m=g.materials[poly.material_index]
                color=(*m.diffuse_color[:3],typy.get(m.name,0.) if tn else float(m['emisja']>0))
                face=tuple(i+beg for i in poly.vertices)
                for i in face: colors[i]=color
                fs.append(face)
        mesh=bpy.data.meshes.new(code)
        mesh.from_pydata(vs,[],fs)
        mesh.update()
        if tn: wypiek_tn(mesh, colors)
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

if __name__=='__main__': export(os.path.abspath(sys.argv[sys.argv.index('--')+1]))
