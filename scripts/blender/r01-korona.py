"""Korona. Ogrody Przesilenia na tarasie nad zawiniętym miastem.
+Y ku kanałowi, −Y ku planecie. Początek w osi założenia, Z = 0 na spodzie
lokalnych fundamentów. Poziomy galerii i gzymsów w kondygnacjach Terra Novy.
"""


def kor21_czesc(nazwa, kod, rodzaj='nosne'):
    section('TN  /  Korona  /  ' + nazwa, kod, rodzaj)


def kor21_os(s, t, ods=0):
    """Łuk skrzydła, punkt odsunięty wzdłuż normalnej i zwrot poprzeczny."""
    b, x0 = (285, -113) if s == 1 else (264, 148)
    x, y = x0+705*t, s*(76+b*(1-t*t))-57*t
    m = (-2*s*b*t-57)/705
    ny = 1/math.sqrt(1+m*m)
    nx = -m*ny
    return x+nx*ods, y+ny*ods, nx, ny


def kor21_luk(s, a, b, d, z, h, m, n, k, ogrod=False):
    """Plan skrzydła od zaokrąglonego naroża do przeciwległej rotundy."""
    p = []
    for j in range(n+1):
        p.append(kor21_os(s, a+(b-a)*j/n, -d)[:2])
    x, y, nx, ny = kor21_os(s, b)
    for j in range(1, k):
        u = pi*j/k
        p.append((x+d*(ny*sin(u)-nx*cos(u)), y-d*(nx*sin(u)+ny*cos(u))))
    for j in range(n+1):
        p.append(kor21_os(s, b+(a-b)*j/n, d)[:2])
    x, y, nx, ny = kor21_os(s, a)
    for j in range(1, k):
        u = pi*j/k
        p.append((x-d*(ny*sin(u)-nx*cos(u)), y+d*(nx*sin(u)+ny*cos(u))))
    if not ogrod:
        hull(p, [(z, 1, 1, 0, 0), (z+h, 1, 1, 0, 0)], m)
        return
    # W dalekim modelu zieleń na górnym wieńcu i jasny spód dzielą
    # jedną siatkę. Oba materiały mają ten sam kod poszycia w wypieku.
    ile = len(p)
    v = [(x,y,u) for u in (z, z+h) for x,y in p]
    f = [tuple(reversed(range(ile)))]
    for i in range(ile):
        j = (i+1) % ile
        f.append((i, j, j+ile, i+ile))
    f.append(tuple(range(ile, 2*ile)))
    emit(v, f, m)
    M[-1] = foliage


def kor21_pas(os, przekroj, m):
    # Profil w płaszczyźnie pionowej idzie po osiach ogrodów i galerii.
    v = [(x+nx*u, y+ny*u, z+h) for x, y, z, nx, ny in os for u, h in przekroj]
    n = len(przekroj)
    f = [tuple(reversed(range(n))), tuple(range(len(v)-n, len(v)))]
    for i in range(0, len(v)-n, n):
        for j in range(n):
            a, b = i+j, i+(j+1) % n
            f.append((a, b, b+n, a+n))
    emit(v, f, m)


def kor21_plyta(os, y, w, z, h, m):
    kor21_pas(os, [(y-w/2,z), (y+w/2,z), (y+w/2,z+h), (y-w/2,z+h)], m)


def kor21_zielen(x, y, z, j):
    h = skala_tn['drzewoMin']+(skala_tn['drzewoMax']-skala_tn['drzewoMin'])*((19*j+7) % 29)/28
    nasadzenie(x,y,z,h*(.665+.04*(j%4)),h,j)


def kor21_ogrod(s, a, b, ods, z, r, lod):
    n = 3 if lod else 9
    def punkt(t):
        x, y, nx, ny = kor21_os(s, t, ods)
        return x, y, z, nx, ny
    os = [punkt(a+(b-a)*j/n) for j in range(n+1)]
    if lod:
        kor21_pas(os, [(r,-1), (.81*r,.87*r), (0,1.21*r),
                       (-.81*r,.87*r), (-r,-1)], szklo_ogrodu)
        return
    def sklepienie(w):
        return [(w,-1)]+[(w*cos(i*pi/6), w*(.31+.89*sin(i*pi/6))) for i in range(7)]+[(-w,-1)]
    kor21_pas(os, sklepienie(r), szklo_ogrodu)
    for i in range(n+1):
        t = a+(b-a)*i/n
        k = (.0026 if i % 3 else .0045)
        kor21_pas([punkt(t-k), punkt(t+k)], sklepienie(r+1.6), brass if i % 3 else champagne)
    kor21_plyta(os, s*r, 4.5, 3.25, 3.2, strip)
    if r > 30:
        kor21_plyta(os, -s*r, 3, 3.25, 2.4, soft)


def kor21_promenada(s, h):
    # Oświetlony balkon zmienia wysokość przed szybami wind. Opiera się
    # na zakrzywionej fasadzie nawet po wpuszczeniu fundamentów w taras.
    os = []
    for j in range(8):
        x, y, nx, ny = kor21_os(s, s*(-.74+.18*j), s*205)
        p = 14+(1-cos(pi*max(0, min(1, (j-2)/2))))*3
        os.append((x, y, p*PIETRO_TN, nx, ny))
    if s < 0:
        os.reverse()
    kor21_plyta(os, 6*s, 20, -4, 5, champagne)
    kor21_plyta(os, 13*s, 4, -5.8, 2.2, strip)
    x, y, nx, ny = kor21_os(s, s*.63, s*205)
    drum(x, y, 0, 20, h+12, patina, 10)
    drum(x, y, h+11, 24, 6, brass, 8)
    block(x+s*19*nx, y+s*19*ny, 5, 5, 5, h+5, strip)


def kor21_skrzydlo(s, lod):
    # Dwa ramiona otwierają się w przeciwnych kierunkach. Poszczególne
    # kondygnacje spotykają się na różnych piętrach przy głównym forum.
    p = PIETRO_TN
    kod = 'kanal' if s > 0 else 'planeta'
    brzeg = 'kanału' if s > 0 else 'planety'
    plan = ((-1, .98, 207, 33), (-.93, .77, 139, 55), (-.87, .60, 79, 70)) if s > 0 else (
            (-.89, 1, 207, 25), (-.82, .91, 139, 49), (-.75, .83, 79, 66))
    z = 0
    for j, (a, b, d, pietra) in enumerate(plan):
        h = p*pietra
        if lod:
            kor21_luk(s, a, b, d+3, z, h-z, glazing, 4, 2)
            kor21_luk(s, a, b, d+9, h-7, 9.5, champagne if j == 1 else porcelain, 4, 2, True)
        else:
            n, k = (11, 5) if j == 0 else (9, 4)
            kor21_luk(s, a, b, d, z, h-z, glazing, n, k)
            kor21_luk(s, a, b, d+7, h-10.5, 3.9, strip if j != 1 else soft, n, k)
            kor21_luk(s, a, b, d+12, h-7, 8, porcelain if j != 1 else champagne, n, k)
            kor21_luk(s, a, b, d+2, h+.75, 2.15, foliage, n, k)
            if not j:
                kor21_promenada(s, h)
            if j < 2:
                for i in range(18):
                    t = a+(b-a)*(.09+.82*i/17)
                    x, y = kor21_os(s, t, s*(d-11 if j == 0 else d-32+7*cos(i)))[:2]
                    kor21_zielen(x, y, h+2.55, i+17*j)
        z = h-.65
    kor21_czesc('Kaskada od strony '+brzeg, 'tarasy-'+kod)
    dol, gora = ((-.94, .36), (-.54, .52)) if s > 0 else ((-.37, .88), (-.68, .39))
    kor21_ogrod(s, *dol, s*167, plan[0][3]*p+2, 20, lod)
    kor21_czesc('Oranżeria od strony '+brzeg, 'oranzeria-'+kod, 'ogrod')
    kor21_ogrod(s, *gora, s*4, plan[2][3]*p+2, 48, lod)
    kor21_czesc('Palmiarnia od strony '+brzeg, 'palmiarnia-'+kod, 'ogrod')



def kor21_elipsa(profil, m, n):
    hull([(cos(i*2*pi/n), sin(i*2*pi/n)) for i in range(n)],
         [(z, w, d, x, y) for x, y, z, w, d in profil], m)


def kor21_forum(lod):
    p = PIETRO_TN
    for i, (x, y, z, h, w, d) in enumerate(((-41, -26, 0, 42*p, 348, 268),
                                           (-84, -12, 41*p, 80*p, 221, 175))):
        def pas(z0, z1, r, m):
            kor21_elipsa([(x,y,z0,w+r,d+r), (x,y,z1,w+r,d+r)], m, 12 if lod else 24-4*i)
        pas(z, h, 0, glazing)
        pas(h-10, h+2, 14, champagne)
        if not lod:
            pas(h-14, h-9.5, 9, strip)
            pas(h+1.5, h+4, 8, foliage)
            for k in range(12):
                a = pi*k/6
                kor21_zielen(x+(w-24)*cos(a), y+(d-24)*sin(a), h+3.6, k+4)
    kor21_czesc('Forum i sady', 'forum')


def kor21_filar(profil, s, w, d, ods, m):
    # Wspólny przekrój przechodzi przez przewężenie i zaokrąglenie szczytu.
    hull([(-1,-1), (1,-1), (1,1), (-1,1)],
         [(z, w*.5, d*.5, x+s*(a+ods), y) for x, y, z, a, b in profil], m)


def kor21_medalion(x, y, z, s):
    block(x, y, z-27, 109, 29, 54, graphite, 6)
    y += s*14
    cyl_y(x, y+s, z, 17, 3.2, brass, 12)
    cyl_y(x, y+2.6*s, z, 13, 2, enamel, 12)
    for t in (-1, 1):
        for i in range(2):
            h = z+3-9*i
            beam((x+t*17, y, h), (x+t*(46-10*i), y, h+5), 4, brass if i else strip, 5)


def kor21_latarnia(lod):
    p = PIETRO_TN
    profil = [(-84,-12,75*p,117,96), (-80,-12,118*p,99,86),
              (-80,-12,170*p,96,83), (-93,-12,186*p,85,74),
              (-124,-12,201*p,56,59), (-145,-12,210*p,33,38)]
    h = 210*p
    kor21_elipsa(profil, glazing, 8 if lod else 20)
    if lod:
        hull([(-1,-1), (1,-1), (1,1), (-1,1)],
             [(z, a+7, 14, x, y) for x, y, z, a, b in profil], porcelain)
        drum(-145, -12, h-3, 44, 21, brass, 8, 24)
        block(-145, -12, h+16, 5, 5, 31, champagne)
    else:
        for s in (-1, 1):
            kor21_filar(profil, s, 15, 41, 0, porcelain)
            kor21_filar(profil, s, 3.8, 9, 8, strip)
            for t in (-1, 1):
                os = [(z, 4.7, 6, x+t*a*.46, y+s*b*.884) for x, y, z, a, b in profil]
                hull([(-1,-1), (1,-1), (1,1), (-1,1)], os, champagne)
                hull([(-1,-1), (1,-1), (1,1), (-1,1)],
                     [(z, 1.7, 1.65, x, y+6*s) for z, w, d, x, y in os], soft)
            kor21_medalion(-80, -12+84*s, 157*p, s)
        for x, y, z, a, b in profil[1:-1]:
            kor21_elipsa([(x,y,z-4,a+8,b+8), (x,y,z+1,a+8,b+8)], brass, 16)
        drum(-145, -12, h-3, 44, 7, porcelain, 16)
        drum(-145, -12, h+3.5, 38, 13, szklo_ogrodu, 16, 24)
        drum(-145, -12, h+16, 26, 3.5, brass, 12)
        drum(-145, -12, h+19, 3.2, 26, champagne, 8, 1.35)
        drum(-145, -12, h+44.5, 1.82, 2.5, alert, 8)
    kor21_czesc('Latarnia Przesilenia', 'latarnia', 'wieza')


def kor21_satelita(s, lod):
    p = PIETRO_TN
    if s > 0:
        profil = [(-632,243,65*p,73,71), (-632,243,115*p,73,71),
                  (-628,243,130*p,67,62), (-616,243,142*p,54,51), (-600,243,150*p,37,41)]
        kod = 'skrzydlo'
    else:
        profil = [(592,-274,63*p,78,72), (592,-274,83*p,63,59),
                  (592,-274,135*p,63,59), (592,-274,142*p,78,72), (592,-274,161*p,78,72)]
        kod = 'belweder'
    kor21_elipsa(profil, glazing, 8 if lod else 16)
    x, y, h, a, b = profil[-1]
    if lod:
        drum(x, y, h-2, a+9, 28, champagne, 8, a*.54, b/a)
    else:
        for j in (-1, 1):
            kor21_filar(profil, j, 9.5, 26, 0, porcelain)
            kor21_filar(profil, j, 2.6, 6, 5.2, strip)
        for u, v, z, w, d in profil[1:]:
            kor21_elipsa([(u,v,z-3,w+5,d+5), (u,v,z+2,w+5,d+5)], champagne, 14)
        drum(x, y, h+1.5, a+9, 4, brass, 16, a+6, b/a)
        drum(x, y, h+5, a*.81, 16, glazing, 14, a*.75, b/a)
        drum(x, y, h+20.5, a*.81, 5.5, porcelain, 14, a*.54, b/a)
    kor21_czesc('Skrzydło' if s > 0 else 'Belweder', kod, 'wieza')


def kor21_pawilon(s, lod):
    p = PIETRO_TN
    x, y, r = (816, 286, 151) if s > 0 else (-803, -312, 192)
    podest, h = (32*p, 101*p) if s > 0 else (24*p, 83*p)
    profil = ([(843,286,podest-2,92,80), (843,286,h,67,58)] if s > 0 else
              [(-806,-312,podest-2,130,91), (-804,-312,190,113,80),
               (-821,-310,250,86,74), (-852,-313,h,53,64)])
    u, v, _, a, b = profil[-1]
    kor21_elipsa(profil, glazing, 8 if lod else 14)
    if lod:
        drum(x, y, 0, r+8, podest, glazing, 8, sy=.82)
        drum(u, v, h-2, a+11, 35, champagne, 6, a*.66, b/a)
    else:
        drum(x, y, 0, r, podest, glazing, 16, sy=.82)
        drum(x, y, podest-11, r+9, 5, strip, 16, sy=.82)
        drum(x, y, podest-6.5, r+14, 9, champagne, 16, sy=.82)
        drum(x, y, podest+1.8, r+6, 3.3, foliage, 16, sy=.82)
        drum(u, v, h-6, a+8, 4, soft, 14, sy=b/a)
        drum(u, v, h-2.5, a+12, 7.5, porcelain, 14, sy=b/a)
        drum(u, v, h+4, a+4, 29, szklo_ogrodu, 14, a*.66, b/a)
        kor21_filar(profil, s, 12, 28, 0, brass)
        kor21_filar(profil, s, 4.2, 6, 6.2, strip)
        for k in range(11):
            a = 2*pi*k/11
            kor21_zielen(x+(r-20)*cos(a), y+(r-20)*.82*sin(a), podest+5, k)
    kor21_czesc('Pawilon kanału' if s > 0 else 'Pawilon planety',
                'pawilon-kanal' if s > 0 else 'pawilon-planeta', 'wieza')



def kor21_galeria(kod, a, b, j, ods, lod):
    # Pod galerią pozostaje prześwit dla zawieszonych nad dachami promenad.
    ux, uy = b[0]-a[0], b[1]-a[1]
    d = math.hypot(ux, uy)
    os = []
    n = 2 if lod else 5
    for i in range(n+1):
        t = i/n
        q = sin(t*pi)*ods/d
        x, y = a[0]+t*ux-uy*q, a[1]+t*uy+ux*q
        os.append((x, y, PIETRO_TN*j, -uy/d, ux/d))
    if lod:
        kor21_plyta(os, 0, 40, -4, 29, champagne)
    else:
        kor21_plyta(os, 0, 43, -5, 6, porcelain)
        kor21_plyta(os, 0, 35, .5, 6*PIETRO_TN, glazing)
        kor21_plyta(os, 0, 41, 6*PIETRO_TN, 4, brass)
        kor21_plyta(os, 0, 31, -7, 2.45, soft)
    kor21_czesc('Galeria '+kod, 'galeria-'+kod, 'lacznik')


def kor21_piazza(lod):
    # Rezerwa wielkiej parceli Korony. Nawierzchnia dachu przecina
    # fundamenty kompleksu na z=28 m. Na obu bokach placu rosną aleje.
    block(0,0,9,2570,1576,19.5,titan,128)
    for s in (-1,1):
        block(0,729*s,28.5,2386,103,.5,porcelain,22)
        block(0,754*s,29,2353,3,.18,soft)
        block(0,717*s,29,2347,2,.19,brass)
        block(1179*s,0,28.5,50,1487,.93,porcelain,19)
        block(1160*s,0,29.43,1.3,1460,.28,soft)
        if lod: continue
        for i in range(-4,5):
            if i==0: continue
            x=233*i
            roundbox(x,616*s,28.5,203,87,1.38,brass,41,4)
            roundbox(x,616*s,29.88,198,83,.51,champagne,39,4)
            roundbox(x,616*s,30.39,192,78,.56,foliage,38,4)
            if i%2:
                roundbox(x,616*s,30.95,139,38,.44,water,18,4)
            for k in range(10):
                nasadzenie(x-78+k*17.4,616*s+23*(1 if k%2 else -1),30.95,11,14+4*sin(2.94*k+i),k*13+i)
        # Złote prowadnice, świetliki i rytm wind na końcach poprzecznej osi.
        for i in range(-2,3):
            y=i*249
            roundbox(s*1076,y,28.5,103,206,2.24,champagne,44,4)
            roundbox(s*1076,y,30.74,97,194,.57,foliage if i else water,37,4)
            if i:
                roundbox(s*1076,y,31.31,66,119,15.2,glazing,31,5)
                roundbox(s*1076,y,46.51,70,126,2.84,porcelain,32,5)
                roundbox(s*1076,y,49.35,57,105,6.59,szklo_ogrodu,27,5)
                roundbox(s*1076,y,55.94,43,82,.61,brass,20,5)
            for j in range(9):
                nasadzenie(s*1112,y+j*17-68,31.31,9.7,11+3.1*cos(j*2.7),15*i+j)
        for i in range(-10,11):
            x=i*112
            block(x,s*685,29,1.07,1.07,14,brass)
            block(x,s*685,43,2.47,2.47,5.08,strip)
            block(x,s*685,48.08,3.83,3.83,.87,titan)
    kor21_czesc('Esplanada i sadzawki', 'plac', 'nosne')


def zestaw_korony_tn():
    for lod in (False, True):
        station('Korona-LOD' if lod else 'Korona', 'Ogrody Przesilenia')
        kor21_piazza(lod)
        for s in (1, -1):
            kor21_skrzydlo(s, lod)
        kor21_forum(lod)
        kor21_latarnia(lod)
        for s in (1, -1):
            kor21_satelita(s, lod)
            kor21_pawilon(s, lod)
        kor21_galeria('zachod', (-632,243), (-80,-12), 114, 75, lod)
        kor21_galeria('wschod', (-80,-12), (592,-274), 137, -69, lod)
        kor21_galeria('planeta', (-830,-312), (-632,243), 74, 83, lod)
        kor21_galeria('kanal', (592,-274), (843,286), 88, -90, lod)
