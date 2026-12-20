"""Domy pracownicze przy R01. Wywoływane w układzie prostego nabrzeża przed nawinięciem łuku.

Przekroje z GLB tn-1 w dema/budynki-miasta/tn2 (lokalna biblioteka, poza Git).
Z LOD1 bierzemy obrys kolejnych uskoków, promienie naroży i poziomy stropów.
Z LOD0 wysokości urządzeń dachowych. Wąskie tafle w jednym rzędzie łączymy
w pas szkła dla materiału biur R01. Jednostką jest metr, front patrzy ku −Y.
"""

def budynek_tn(x, y, z, typ, obrot=0):
    """Typ 0–2 mieści się na działce 30 × 24 m, 3–5 na 52 × 52 m. Obrót w radianach."""
    start = len(V)

    def segment(x0, y0, x1, y1, r, dol, n, hp, pas, h0=None):
        # Zaokrąglone naroża ceramiczne ciągną się przez cały segment.
        # Podział szyb osobno na każdym piętrze, wyższy parter dla witryn.
        gora = dol+(h0 if h0 is not None else hp)+(n-1)*hp
        luk = []
        promienie = r if isinstance(r, tuple) else (r,)*4
        for j, (cx, cy, sx, sy) in enumerate(((x1,y1,1,1), (x0,y1,-1,1), (x0,y0,-1,-1), (x1,y0,1,-1))):
            rad = promienie[j]
            pts = []
            for i in range(3 if rad else 1):
                a = (2*j+i)*pi/4
                pts.append((cx+rad*(cos(a)-sx), cy+rad*(sin(a)-sy)))
            luk.append(pts)
        obrys = [p for k in luk for p in k]
        emit([(*p,gora) for p in obrys], [tuple(range(len(obrys)))], champagne)

        def bok(a,b,z0,z1,m):
            emit([(*a,z0),(*b,z0),(*b,z1),(*a,z1)], [(0,1,2,3)], m)

        for j, pts in enumerate(luk):
            for a,b in zip(pts,pts[1:]):
                bok(a,b,dol,gora,porcelain)
            a,b = pts[-1],luk[(j+1)%4][0]
            k = dol
            for i in range(n):
                top = k+(h0 if i==0 and h0 is not None else hp)
                strop = top-(.85 if i==0 and h0 is not None else pas)
                bok(a,b,k,strop,glazing)
                bok(a,b,strop,top,brass if i==n-1 else porcelain)
                k = top

    def pergola(cx,cy,h,w,d):
        for dx in (-1,1):
            for dy in (-1,1):
                block(cx+dx*(w*.5-.8),cy+dy*(d*.5-.8),h,.35,.35,4.47,titan)
        block(cx,cy,h+4.47,w,d,.4,graphite)
        block(cx,cy-d*.5-.03,h+4.4,w*.85,.09,.16,soft)

    def nadajnik(cx,cy,h):
        block(cx,cy,h,1.8,1.6,1.31,vent)
        block(cx,cy,h+1.31,.27,.27,4.69,titan)
        block(cx,cy,h+6,.22,.22,.17,alert)

    w,d = (28.9,22.9) if typ<3 else (51.7,51.7)
    block(0,0,0,w,d,.14,steel,.8)
    if typ==0:  # tn-pz-24-n-tarasowy-z1
        segment(-12,-9,12,9,2.8,0,2,3.3,.52,4.4)
        segment(-10.37,-7.39,10.37,7.7,2.8,7.7,2,3.3,.52)
        segment(-8.73,-5.78,8.73,6.4,2.8,14.3,2,3.3,.52)
        segment(-7.1,-4.17,7.1,5.1,2.8,20.9,1,3.3,.52)
        pergola(0,.465,24.2,12.3,7.37)
    elif typ==1:  # tn-hz-24-w-rozrywkowy-z1
        segment(-12,-7.2,2.4,9,(0,5.6,5.6,0),0,4,4,.55,5.8)
        segment(2.4,-9,12,9,(3,0,0,3),0,6,4,.55,5.8)
        block(-4.8,.35,17.8,10.6,9.2,4.41,glazing,1.2)
        block(7.2,5.25,25.8,5.6,.48,5.57,graphite)
        block(7.2,5.25,31.37,5.76,.6,.08,brass)
        block(5.7,-9.07,5.98,3.9,.16,11.4,aqua)
    elif typ==2:  # tn-pz-24-w-brama-z1
        segment(-12,-9,-1.6,9,(0,4.2,4.2,0),0,2,3.4,.52,4.8)
        segment(6.66,-9,12,9,(4.2,0,0,4.2),0,2,3.4,.52,4.8)
        segment(-12,-9,12,9,4.2,8.2,7,3.4,.52)
        emit([(-1.6,-9,8.2),(-1.6,9,8.2),(6.66,9,8.2),(6.66,-9,8.2)],[(0,1,2,3)],graphite)
        block(2.53,-3.9,32,4.4,3.6,2.9,porcelain)
        block(-6.8,0,32,6.4,11.6,.86,vent)
        nadajnik(10.03,-3.9,31.96)
    elif typ==3:  # tn-hw-52x52-h-kluby-z1
        segment(-14.57,-14.57,14.57,14.57,7,0,2,4,.55,5.8)
        segment(-11.64,-11.64,14.57,14.57,7,9.8,4,4,.55)
        segment(-11.64,-11.64,11.56,11.56,7,25.8,3,4,.55)
        segment(-11.64,-11.64,11.56,8.55,7,37.8,4,4,.55)
        for i in (-1,1):
            block(-.04+i*7,-1.545,53.8,.52,.52,3.4,titan)
        roundbox(-.04,-1.545,57.2,25.04,25.03,1.66,graphite,9,2)
        roundbox(-.04,-1.545,58.86,25.04,25.03,.34,champagne,9,2)
        block(-.04,-14.08,57.56,6.6,.1,.86,strip)
    elif typ==4:  # tn-wp-52x52-h-z1
        segment(-23.4,-23.4,23.4,23.4,3,0,3,3.2,.36,4.8)
        segment(-16.57,-6.27,6.54,13.98,3.4,11.2,5,3.2,.36)
        segment(-16.57,-3.61,6.54,11.32,3.4,27.2,6,3.2,.36)
        segment(-16.57,-3.61,3.37,8.15,3.4,46.4,7,3.2,.36)
        pergola(-6.6,2.27,68.8,18.04,9.86)
    elif typ==5:  # tn-wp-52x52-h-z2
        segment(-23.4,-23.4,23.4,23.4,3,0,2,3.5,.52,4.8)
        segment(-12.7,-7.78,10.73,12.88,4.2,8.3,9,3.5,.52)
        segment(-12.7,-7.78,8.18,12.88,4.2,39.8,5,3.5,.52)
        segment(-12.7,-5.41,5.81,12.88,4.2,57.3,9,3.5,.52)
        block(.335,3.74,88.8,6.05,3.2,1.51,vent,.4)
        nadajnik(-6.42,.76,88.8)
    else:
        raise ValueError(f'Nieznany typ domu Terra Novy {typ}')
    c,s = cos(obrot),sin(obrot)
    for i in range(start,len(V)):
        u,v,h = V[i]
        V[i] = (x+c*u-s*v,y+s*u+c*v,z+h)
