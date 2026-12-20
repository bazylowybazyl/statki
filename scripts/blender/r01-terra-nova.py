# Terra Nova / Orbitalne Zakłady Remontowe. Jednostki wejściowe w skali świata gry.
import json
skala_tn = json.loads((Path(__file__).resolve().parents[2] / 'src/3d/ringStocznia/skalaTN.json').read_text(encoding='utf-8'))
PIETRO_TN = skala_tn['pietro']
PRZESLO_TN = skala_tn['przeslo']
TARAS_TN = skala_tn['zero'] - 49 * PIETRO_TN

porcelain = mat('TN • porcelana', (.699,.625,.505),.24,.32)
champagne = mat('TN • szampańska satyna', (.64,.535,.384),.52,.34)
brass = mat('TN • tytan anodowany', (.82,.456,.114),.73,.27)
steel = mat('TN • stal szczotkowana', (.321,.373,.414),.67,.42)
graphite = mat('TN • grafit', (.072,.095,.114),.56,.37)
glazing = mat('TN • szkło morskie', (.019,.14,.164),.64,.15)
szklo_ogrodu = mat('TN • szkło oranżerii', (.037,.174,.189),.41,.17)
void = mat('TN • guma', (.012,.019,.027),.06,.54)
signal = mat('TN • żółć przemysłowa', (.982,.467,.026),.37,.35)
strip = mat('TN • ciepła biel', (1,.52,.163),.06,.3,3.8)
aqua = mat('TN • szkło jonowe', (.061,.747,.886),.06,.3,4)
alert = mat('TN • pozycyjne', (1,.036,.012),0,.3,6)
foliage = mat('TN • ogrody',(.07,.225,.115),0,.74)
lawn = mat('TN • trawniki',(.158,.32,.195),0,.77)
bone = mat('TN • kość', (.50,.476,.413),.39,.51)
titan = mat('TN • ruszt', (.155,.19,.218),.72,.35)
water = mat('TN • pasy', (.016,.302,.327),.31,.28)
ochre = mat('TN • oksyda', (.464,.124,.021),.52,.46)
soft = mat('TN • kabiny', (1,.434,.134),.18,.35,.72)
polar = mat('TN • oprawy', (.588,.807,1),.12,.32,2.4)

scuk = mat('TN • plazma spawalnicza',(.294,.582,1),.01,.22,31)
enamel = mat('TN • godło i litery', (1,.608,.246),.38,.26,2)
slab = mat('TN • posadzka', (.115,.128,.145),.57,.51)
patina = mat('TN • stop utleniony', (.265,.135,.041),.71,.31)
vent = mat('TN • blacha perforowana', (.092,.083,.073),.72,.44)

def roundbox(x,y,z_base,w,d,h,m,radius,steps=4):
    a=w/2; b=d/2; r=min(a*.998,b*.998,radius)
    p=[]
    for j,(sx,sy) in enumerate(((1,1),(-1,1),(-1,-1),(1,-1))):
        for i in range(steps+1):
            t=(j+i/steps)*pi/2
            p.append((sx*(a-r)+r*cos(t),sy*(b-r)+r*sin(t)))
    hull(p,[(z_base,1,1,x,y),(z_base+h,1,1,x,y)],m)

def pion(x,y,z,w,d,h,m,r=45):
    # Wyoblone krawędzie na ścianie XZ.
    start=len(V)
    roundbox(0,0,-d/2,w,h,d,m,r)
    for i in range(start,len(V)):
        a,b,c=V[i]; V[i]=(x-a,y+c,z+b)

def cyl_y(x,y,z,r,length,m,n=16):
    start=len(V)
    drum(0,0,-length/2,r,length,m,n)
    for i in range(start,len(V)):
        a,b,c=V[i]; V[i]=(x-a,y+c,z+b)

# Liternictwo szablonowe. Tekst jest bryłą, nie używa czcionki ani atlasu w grze.
glyph={
 'R':[[[0,0],[0,10],[5,10],[6,9],[6,6],[5,5],[0,5]],[[3,5],[6,0]]],
 '0':[[[1,0],[0,1],[0,9],[1,10],[5,10],[6,9],[6,1],[5,0],[1,0]]],
 '1':[[[1,8],[3.5,10],[3.5,0]],[[1,0],[6,0]]],
 '2':[[[0,8],[1,10],[5,10],[6,9],[6,6],[0,2],[0,0],[6,0]]],
 'T':[[[0,10],[6,10]],[[3,10],[3,0]]],
 'E':[[[6,10],[0,10],[0,0],[6,0]],[[0,5],[5,5]]],
 'A':[[[0,0],[0,6],[3,10],[6,6],[6,0]],[[0,4],[6,4]]],
 'N':[[[0,0],[0,10],[6,0],[6,10]]],
 'O':[[[1,0],[0,1],[0,9],[1,10],[5,10],[6,9],[6,1],[5,0],[1,0]]],
 'V':[[[0,10],[0,6],[3,0],[6,6],[6,10]]],
 'D':[[[0,0],[0,10],[4,10],[6,8],[6,2],[4,0],[0,0]]],
 'K':[[[0,0],[0,10]],[[6,10],[0,4],[0,5],[6,0]]],
 ' ':[]}
def napis(text,x,y,z,h,m,deck=False,gr=1.28):
    # Płaskie litery o stałej głębokości, obrys prowadzony po dwusiecznych.
    k=h/10
    for j,ch in enumerate(text):
        for path in glyph[ch]:
            ring=path[0]==path[-1]
            t=[Vector(a) for a in path]
            dirs=[(b-a).normalized() for a,b in zip(t,t[1:])]
            edge=[Vector((-v.y,v.x)) for v in dirs]
            if ring: t=t[:-1]
            profile=[]
            for i,v in enumerate(t):
                p=edge[i-1] if i or ring else edge[0]
                q=edge[min(i,len(edge)-1)]
                corner=(p+q)*(gr*.5/max(.45,1+p.dot(q)))
                if not ring:
                    if i==0: v=v-dirs[0]*(gr*.23)
                    if i==len(t)-1: v=v+dirs[-1]*(gr*.23)
                profile.append((v-corner,v+corner))
            def at(pt,d):
                a=x-((j-(len(text)-1)*.5)*9+pt.x-3)*k
                b=(pt.y-5)*k
                return (a,y-b,z+d) if deck else (a,y+d,z+b)
            dep=5 if deck else min(48,max(13,h*.123))
            for i in range(len(dirs)):
                a,b=profile[i]; c,d=profile[(i+1)%len(t)]
                shape=(a,c,d,b)
                faces=[(3,2,1,0),(4,5,6,7),(0,1,5,4),(2,3,7,6)]
                if not ring and i==0: faces.append((3,0,4,7))
                if not ring and i==len(dirs)-1: faces.append((1,2,6,5))
                emit([at(p,dz) for dz in (-dep,0) for p in shape],faces,m)

def znak(x,y,z,h,m):
    k=h/100
    cyl_y(x,y,z,22*k,4*k,patina,32)
    cyl_y(x,y+3*k,z,19*k,3*k,m,32)
    for i in range(12):
        a=(i+.5)*pi/6
        if abs(sin(a))<.39:continue
        L=(41 if i%3==0 else 34)*k
        beam((x+cos(a)*25*k,y,z+sin(a)*25*k),(x+cos(a)*L,y,z+sin(a)*L),k*3,m,k*3)
    for s in (-1,1):
        for i in range(3):
            a=(25-2*i)*k;b=(82-i*13)*k
            h=(10-i*11)*k
            pts=[(x+s*u,y+v,z+w) for v in (-4*k,0)
                 for u,w in [(a,h),(b-16*k,h),(b,h+12*k),(a,h+7*k)]]
            faces=[(0,1,2,3),(7,6,5,4)]+[(i,i+4,(i+1)%4+4,(i+1)%4) for i in range(4)]
            emit(pts,faces if s==1 else [f[::-1] for f in faces],m)
