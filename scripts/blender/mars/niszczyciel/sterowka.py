"""Niszczyciel Marsa. Cytadela, pomost panoramiczny i urządzenia na stropie."""

from stocznia import (belka, box, cyl, grupa, kratka, luk, panel, plyta,
                      szczelina, wyciagnij)


DZIAL = '03 • Mostek'


def _obrys(bok):
    return [(x,-y) for x,y in bok] + list(reversed(bok))


def _sciana(dol, gora, z0, z1, s, nr):
    """Nakładki na skośnym pasie pancerza lub na szybie. u wzdłuż
    odcinka obwodu, v od jego dolnej do górnej krawędzi."""
    dx,dy = (dol[nr+1][i]-dol[nr][i] for i in (0,1))
    dl = (dx*dx + dy*dy)**.5

    def punkt(u,v,h):
        x,y = ((1-v)*((1-u)*dol[nr][k]+u*dol[nr+1][k])
               + v*((1-u)*gora[nr][k]+u*gora[nr+1][k]) for k in (0,1))
        return x-h*dy/dl, s*(y+h*dx/dl), z0+(z1-z0)*v

    def nakladka(u0,u1,v0,v1,h,mat,b=.24):
        narozniki = [(u0,v0),(u1,v0),(u1,v1),(u0,v1)]
        wyciagnij([punkt(u,v,-.72) for u,v in narozniki],
                  [punkt(u,v,h) for u,v in narozniki],mat,b)
    return nakladka


def _cytadela():
    grupa(DZIAL,'Cytadela • klin i dolne rygle',(533,0,108))
    stopa = [(390,35),(429,78),(593,78),(681,55),(754,22)]
    dol = [(392,34),(430,76),(592,76),(680,53),(751,21)]
    gora = [(421,23),(447,51),(566,51),(601,42),(624,20)]
    plyta(_obrys(stopa),101,113,'grafit',1.15)
    plyta(_obrys(dol),111,149,'pancerz',1.2,_obrys(gora))
    plyta(_obrys(gora),148,152,'ciemny',.53)
    # Czołowa połać spada od obwodu pomostu do samego pokładu.
    # Dwie prowadnice biegną do końca szybu rewizyjnego.
    def maska(a,b,y0,y1,h,m,bv=.35):
        p = [(751-127*t+u,111+38*t)
             for t,u in ((a,-1),(b,-1),(b,h),(a,h))]
        wyciagnij([(x,y0,z) for x,z in p],[(x,y1,z) for x,z in p],m,bv)

    maska(.045,.97,-19,19,3.8,'grafit')
    maska(.06,.57,-13,13,6.1,'szary')
    maska(.59,.92,-13,13,6.1,'jasny')
    for s in (-1,1):
        maska(.08,.98,15*s,18.5*s,7.2,'tytan')
        maska(.66,.77,7*s,10*s,8.5,'stal')
        maska(.14,.28,10*s,11.8*s,7.4,'czerwien',.18)
        p = _sciana(dol,gora,111,149,s,0)
        p(.14,.85,.09,.91,2.1,'ciemny')
        for u in (.21,.38,.55,.72):
            p(u,u+.081,.2,.77,4.7,'tytan')
        # Rygle są wbudowane w trzy płyty osłonowe na pochyłych burtach.
        p = _sciana(dol,gora,111,149,s,1)
        p(.018,.976,.06,.91,1.37,'grafit')
        for u,v in ((.035,.25),(.267,.78),(.798,.963)):
            p(u,v,.086,.87,3.42,'szary')
            for t in (u+.029,v-.05):
                p(t,t+.02,.14,.29,4.94,'tytan')
        p(.314,.664,.61,.8,4.2,'stal')
        p(.352,.611,.661,.722,4.88,'czerwien',.11)
        p(.083,.194,.38,.71,4.74,'ciemny')
        for u in (.092,.125,.158):
            p(u,u+.018,.46,.651,5.63,'nikiel')
        for u in (.229,.756):
            p(u,u+.057,.033,.965,4.6,'tytan',.44)
            p(u+.01,u+.049,.24,.71,6.1,'pancerz')
        p = _sciana(dol,gora,111,149,s,2)
        p(.021,.969,.064,.95,1.8,'ciemny')
        p(.042,.651,.105,.92,3.45,'szary')
        p(.678,.94,.105,.92,3.45,'pancerz')
        p(.106,.56,.243,.315,4.14,'tytan',.12)
        p(.716,.83,.524,.793,4.82,'tytan')
        p = _sciana(dol,gora,111,149,s,3)
        p(.037,.957,.059,.913,2.57,'szary')
        p(.061,.936,.37,.391,3.42,'stal',.11)
        p(.78,.89,.16,.241,4.73,'nikiel',.19)
        for v in (.64,.72,.8):
            p(.17,.53,v,v+.031,4.1,'tytan',.13)

    # Tylne żaluzje pod cokołem. Skosy podtrzymują wysunięty pokład,
    # między nimi zostają odsłonięte dwie pary przewodów.
    for z in (119,125,131,137):
        x = 392+(z-111)*29/38
        box(x,0,z,9,47,3.2,'stal',.39,1)
        box(x-4,0,z,3.2,44,2.7,'tytan',.31)
    box(519,0,155,140,75,14,'grafit',.78,10)
    for s in (-1,1):
        for ob in ([(446,148),(475,148),(491,164),(458,164)],
                   [(536,148),(585,148),(573,165),(548,165)]):
            wyciagnij([(x,29*s,z) for x,z in ob],[(x,51*s,z) for x,z in ob],
                      'tytan',.72)
        for z in (154,159):
            belka((469,45*s,z),(563,45*s,z),2.08,'stal' if z==154 else 'rdza',10)


def _kabina():
    grupa(DZIAL,'Sterówka • osłona, przeszklenie i okap',(535,0,161))
    # Szyby wychylone do przodu. Zwężający się przód i załamane naroża
    # dają ciągły pas widzenia od trawersu po dziób.
    spod = [(447,29),(474,59),(538,59),(587,41),(599,24)]
    prog = [(449,42),(476,78),(554,78),(612,53),(625,25)]
    szyby = [(451,41),(476,74),(551,74),(608,50),(622,23)]
    szyby_g = [(454,42),(479,76),(555,76),(612,52),(626,24)]
    okap = [(448,45),(477,81),(556,81),(616,55),(631,26)]
    dach = [(454,42),(482,74),(554,74),(611,50),(623,23)]
    plyta(_obrys(spod),159.5,174,'szary',.84,_obrys(prog))
    plyta(_obrys(prog),173,176,'tytan',.41)
    plyta(_obrys(szyby),174,189.5,'szklo',.47,_obrys(szyby_g))
    plyta(_obrys(okap),188,191.5,'grafit',.51)
    plyta(_obrys(okap),190.6,200,'jasny',.66,_obrys(dach))
    # Wsporniki wiążą strop ze słupkami przy skrzydłach mostka.
    for s in (-1,1):
        box(517,75*s,191,35,6.6,8,'ciemny',.56,1.4)
    plyta(_obrys(dach),199.3,201.7,'tytan',.36)
    for x in (487,549):
        for s in (-1,1):
            cyl(x,s*66,196.9,3.8,13.4,'stal',10,b=.27)
            cyl(x,s*66,203.5,2.4,1.4,'nikiel',6,b=.16)
    for s in (-1,1):
        for i,n in enumerate((3,6,5,2)):
            szyba = _sciana(szyby,szyby_g,174,189.5,s,i)
            for j in range(n):
                u = j/n
                szyba(u,u+.025,.046,.98,1.36,'stal')
                if (i+j)%3 == 0:
                    u += .41/n
                    szyba(u,u+.258/n,.244,.326,1.03,
                          'led' if i==0 else 'lod',.1)
            p = _sciana(spod,prog,159.5,174,s,i)
            p(.023,.982,.52,.615,1.1,'tytan',.11)
        # Przednie słupki zlicowane ze szkłem i dolna krawędź wizjera.
        for y in (10,21):
            szczelina((622,s*y,175),(626,s*y,189.3),1.9,'stal')
        for y in (5,15,18):
            box(623.5,s*y,178.5,1.6,2.55,1.07,'lod',.12)
        box(625,s*14,174.8,2,13,1.08,'nikiel',.16)
        # Wpuszczone w okap narożne głowice optyczne.
        box(487,s*76,181,25,9,14,'pancerz',.71,2)
        box(487,s*80.3,181,22,3.1,10,'grafit',.45)
        box(487,s*81.6,181,18,1.25,4.25,'szklo',.24)
        box(484,s*82.15,181,9,1,1.1,'led',.1)
        box(494,s*82.14,181,2.7,1.1,1.72,'lod',.13)
        box(484,s*76,174,30,7,4.5,'szary',.65,2)
        box(490,s*80,190.5,31,4,3.5,'tytan',.52,1)
    szczelina((622,0,175),(626,0,189),2.6,'tytan')
    for y in (-31,-15,0,15,31):
        szczelina((451,y,175),(454,y,189),1.95,'stal')


def _strop():
    grupa(DZIAL,'Sterówka • poszycie dachu i serwis',(533,0,200))
    # Rufowe połowy poszycia niosą maszt i obrotową antenę radarową.
    for s in (-1,1):
        for p,m in (
            ([(459,1),(512,1),(512,70),(484,70),(459,40)],'pancerz'),
            ([(514,1),(552,1),(552,70),(514,70)],'szary'),
            ([(554,1),(619,1),(619,22),(607,47),(554,69)],'jasny')
        ):
            plyta([(x,y*s) for x,y in p],201.05,203.15,m,.46)
        panel(533,s*57,203.15,27,19,'jasny',1.46,2.4)
        box(537,s*57,204.62,8,2.4,1.2,'tytan',.16)
        # Krótki, podwójny znak Marsa na skrajach dachu.
        for x,w in ((566,5.5),(574,1.5)):
            plyta([(x,29*s),(x+w,29*s),(x+w+7,(56-.43*(x+w-566))*s),
                   (x+7,(56-.43*(x-566))*s)],202.8,203.6,'czerwien',.11)
        for x,y in ((503,63),(560,58),(602,37),(612,17)):
            cyl(x,s*y,203.31,1.42,1.19,'tytan',8,b=.14)
    panel(584,0,203.14,47,45,'szary',1.36,5)
    for y in (-11,11):
        box(582,y,204.74,30,2.6,1.32,'tytan',.29,1)
        box(571,y,205.23,6,3,1.48,'nikiel',.31)
    luk(533,15,203.14,28,40,'pancerz')
    kratka(535,-19,203.14,26,34,6)
    box(489,-3,203.3,34,7,3.7,'grafit',.4,1.1)
    for x in (480,486,492,498):
        box(x,-3,205.25,3,4,1.34,'tytan',.16)


def _radar():
    grupa(DZIAL,'Radar • obrotnica',(488,32,203))
    for r,z,h,m in ((20,204,4,'stal'),(17.5,206.5,4,'szary'),
                    (14,208.3,2.4,'grafit'),(9,210,4,'tytan')):
        cyl(488,32,z,r,h,m,24,b=.38)
    grupa(DZIAL,'Radar • antena szczelinowa',(488,32,210))
    # Płaska antena na widełkach. Oś podziału przechodzi przez środek sworznia.
    box(488,32,212,16,34,4,'pancerz',.52,2)
    for y in (18,46):
        box(485,y,218,6,6,13,'tytan',.59,1.6)
        cyl(485,y,223,3.8,8,'stal',12,'Y')
    cyl(485,32,222.5,2.2,45,'stal',12,'Y')
    profil = [(488,216),(497,216),(493,231),(486,231)]
    wyciagnij([(x,7,z) for x,z in profil],[(x,57,z) for x,z in profil],'pancerz',.55)
    for y in (9,55):
        szczelina((496.4,y,217),(492.7,y,230),2.6,'jasny')
    for z in (218.5,222,225.5,229):
        x = 497-4*(z-216)/15
        box(x,32,z,2.1,41,2.6,'grafit',.31)
        for y in (18,32,46):
            box(x+1.09,y,z,1.17,11.3,.97,'tytan',.16)
    box(489,32,231.3,7,48,1.64,'szary',.41,1.65)
    box(489,32,232.2,1.97,37,1.16,'jasny',.25)
    box(485.6,32,225.3,4.6,20,8,'tytan',.56,1.4)
    for y in (27,32,37):
        box(483,y,225.3,2,2.6,5,'grafit',.22)


def _maszty():
    grupa(DZIAL,'Łączność • maszt skośny',(488,-31,202))
    dol = [(473,-46),(503,-46),(510,-38),(510,-24),(503,-17),(473,-17)]
    gora = [(474,-42),(493,-42),(499,-37),(499,-26),(493,-21),(474,-21)]
    plyta(dol,201.6,215,'pancerz',.81,gora)
    box(486,-31.5,215.3,23,20,3.4,'tytan',.34,2)
    cyl(486,-31.5,218.2,8,4.7,'grafit',16,r2=6)
    # Ramię pochylone ku rufie. Skośny zastrzał wyznacza trójkątny prześwit.
    belka((486,-31.5,218.9),(478,-31.5,257),4.6,'stal',12,2.45)
    belka((503,-31.5,209),(482,-31.5,241),2.54,'tytan',10,1.51)
    belka((482,-31.5,238),(480.8,-31.5,244),4.19,'szary',12,3.8)
    box(478,-31.5,256.7,9,10,6,'pancerz',.52,1.7)
    belka((478,-31.5,258),(471,-31.5,289),1.76,'tytan',10,.75)
    cyl(471,-31.5,289.5,1.06,2.6,'led',8,b=.1)
    for z,x in ((257,478),(251,479)):
        cyl(x,-31.5,z,1.28,49,'tytan' if z==257 else 'stal',10,'Y')
    for y in (-53,-10):
        belka((480,y,246),(476,y,266),1.04,'stal',8,.81)
        cyl(476,y,266.4,.95,1.92,'nikiel',8,b=.13)
    box(482,-42,210.7,13,5,4.6,'stal',.47,1.1)
    box(482,-44.5,210.7,8,1.4,1.52,'lod',.14)

    grupa(DZIAL,'Łączność • antena rufowa',(433,11,151))
    box(435,5,153,23,37,6,'szary',.74,4)
    box(435,-6,156,15,12,3.7,'tytan',.51,2)
    for x in (431,435,439):
        box(x,-6,158,2,9,1.65,'stal',.17)
    cyl(434,11,157,7.5,6.1,'grafit',12)
    cyl(434,11,162.6,5,7.8,'tytan',12,r2=3.7)
    belka((434,11,165),(427,11,193),2.25,'stal',10,1.6)
    cyl(427,11,193.5,2.6,4.3,'tytan',10)
    belka((427,11,195),(420,11,222),1.2,'stal',10,.64)
    cyl(420,11,222.4,.92,2.32,'nikiel',8,b=.12)


def zbuduj():
    _cytadela()
    _kabina()
    _strop()
    _radar()
    _maszty()
