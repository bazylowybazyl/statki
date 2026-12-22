"""Materiały jachtu: perłowa kość słoniowa, grafit, polerowana miedź, szkło, drewno, zieleń, woda, ciepłe wnętrza.

Barwy w `diffuse_color`, metaliczność i szorstkość są wprost w materiale (glTF ich potrzebuje); ślady zużycia
i rysunek drewna robią węzły Cycles i zostają w scenie. Skale szumów są w jednostkach roboczych, dlatego dzielą się przez SKALA.
"""
import bpy

SK = .25                    # = wspolne.SKALA (tu bez importu całego warsztatu)


def wezel(nt, typ, wej=None, **kw):
    n = nt.nodes.new('ShaderNode' + typ)
    for k, v in kw.items():
        setattr(n, k, v)
    for k, v in (wej or {}).items():
        if isinstance(v, bpy.types.NodeSocket):
            nt.links.new(v, n.inputs[k])
        else:
            n.inputs[k].default_value = v
    return n


def mat(nt, op, a, b=None, clamp=False):
    w = {0: a}
    if b is not None:
        w[1] = b
    return wezel(nt, 'Math', w, operation=op, use_clamp=clamp).outputs[0]


def mieszaj(nt, fac, a, b, typ='MIX'):
    n = wezel(nt, 'Mix', data_type='RGBA', blend_type=typ)
    for k, v in ((0, fac), (6, a), (7, b)):
        if isinstance(v, bpy.types.NodeSocket):
            nt.links.new(v, n.inputs[k])
        else:
            n.inputs[k].default_value = v if k == 0 else (tuple(v) + (1,) if len(v) == 3 else v)
    return n.outputs[2]


def zakres(nt, x, a, b, c=0.0, d=1.0):
    return wezel(nt, 'MapRange', {0: x, 1: a, 2: b, 3: c, 4: d}, clamp=True).outputs[0]


def szum(nt, skala, detal=3.0, rozm=(1, 1, 1), szorst=.55):
    p = wezel(nt, 'NewGeometry').outputs['Position']
    m = wezel(nt, 'Mapping', {'Vector': p, 'Scale': rozm}).outputs[0]
    return wezel(nt, 'TexNoise', {'Vector': m, 'Scale': skala / SK, 'Detail': detal, 'Roughness': szorst}).outputs[0]


def krawedz(nt, r):
    g = wezel(nt, 'NewGeometry').outputs['Normal']
    b = wezel(nt, 'Bevel', {'Radius': r * SK}, samples=4).outputs[0]
    d = wezel(nt, 'VectorMath', {0: b, 1: g}, operation='DOT_PRODUCT').outputs['Value']
    return zakres(nt, mat(nt, 'SUBTRACT', 1.0, d), .004, .11), b


def lakier(m, kolor, metal, szorst, zuzycie=1.0, polysk=0.0):
    """Lakier z lekkim nalotem wzdłuż opływu, brudem w szwach i przetartymi krawędziami."""
    nt = m.node_tree
    bs = nt.nodes['Principled BSDF']
    plamy = szum(nt, .011, 4.0, (1, 1.6, 1.6))
    ziarno = szum(nt, .55, 3.0)
    k = mat(nt, 'MULTIPLY', zakres(nt, plamy, .3, .7, 1 - .10 * zuzycie, 1 + .05 * zuzycie), zakres(nt, ziarno, .3, .7, 1 - .03 * zuzycie, 1 + .02 * zuzycie))
    c = wezel(nt, 'VectorMath', operation='SCALE')
    c.inputs[0].default_value = kolor
    nt.links.new(k, c.inputs[3])
    c = c.outputs[0]
    ciem = tuple(x * .36 for x in kolor)
    smugi = szum(nt, 1.0, 3.0, (.010, .17, .17), .5)
    c = mieszaj(nt, mat(nt, 'MULTIPLY', zakres(nt, smugi, .54, .86), .30 * zuzycie), c, ciem)
    ao = wezel(nt, 'AmbientOcclusion', {'Distance': 4.0 * SK}, samples=6).outputs['AO']
    wkl = mat(nt, 'MULTIPLY', zakres(nt, ao, .92, .40), zakres(nt, szum(nt, .22, 4.0), .25, .75, .5, 1.0))
    c = mieszaj(nt, mat(nt, 'MULTIPLY', wkl, .42 + .30 * zuzycie), c, tuple(x * .14 for x in kolor))
    kr, bn = krawedz(nt, .45)
    odp = mat(nt, 'MULTIPLY', kr, zakres(nt, szum(nt, .7, 4.0, szorst=.7), .50, .64))
    c = mieszaj(nt, mat(nt, 'MULTIPLY', odp, .55 * zuzycie), c, tuple(min(1, x * .5 + .42) for x in kolor))
    rysy = szum(nt, 1.0, 5.0, (.05, .8, .8), .8)
    c = mieszaj(nt, mat(nt, 'MULTIPLY', zakres(nt, rysy, .62, .74), .20 * zuzycie), c, ciem)
    nt.links.new(c, bs.inputs['Base Color'])
    r = mat(nt, 'ADD', zakres(nt, plamy, .3, .75, szorst - .05, szorst + .12 * zuzycie), mat(nt, 'MULTIPLY', wkl, .25), True)
    nt.links.new(r, bs.inputs['Roughness'])
    b = wezel(nt, 'Bump', {'Height': ziarno, 'Strength': .06 * zuzycie, 'Distance': .25 * SK, 'Normal': bn})
    nt.links.new(b.outputs[0], bs.inputs['Normal'])
    if polysk:
        bs.inputs['Coat Weight'].default_value = polysk
        bs.inputs['Coat Roughness'].default_value = .07


def dodaj(P, nazwa, kolor, metal=0.0, szorst=.5, moc=0.0, zuzycie=None, polysk=0.0, prosto=False):
    m = bpy.data.materials.new('TN • ' + nazwa)
    P[nazwa] = m
    m.diffuse_color = (*kolor, 1)
    m.metallic, m.roughness = metal, szorst
    m.use_nodes = True
    bs = m.node_tree.nodes['Principled BSDF']
    bs.inputs['Base Color'].default_value = (*kolor, 1)
    bs.inputs['Metallic'].default_value = metal
    bs.inputs['Roughness'].default_value = szorst
    if moc:
        bs.inputs['Emission Color'].default_value = (*kolor, 1)
        bs.inputs['Emission Strength'].default_value = moc
    elif zuzycie is not None and not prosto:
        lakier(m, kolor, metal, szorst, zuzycie, polysk)
    return m


def szyba(P, nazwa, odcien, sila=.75, najw=.26):
    """Szkło przezroczyste: przepuszcza światło i cienie, odbija według kąta. Każda szyba to cienka zamknięta skorupa (dwie ściany)."""
    m = bpy.data.materials.new('TN • ' + nazwa)
    P[nazwa] = m
    m.diffuse_color = (*odcien, .25)
    m.metallic, m.roughness = 0, .03
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    prz = wezel(nt, 'BsdfTransparent', {'Color': (*odcien, 1)})
    odb = wezel(nt, 'BsdfGlossy', {'Color': (1, 1, 1, 1), 'Roughness': .035})
    # odbicie ograniczone: na dalszej połowie dachu patrzymy płasko i pełny Fresnel zasłoniłby wnętrze czernią
    f = mat(nt, 'MINIMUM', mat(nt, 'MULTIPLY', wezel(nt, 'Fresnel', {'IOR': 1.36}).outputs[0], sila), najw)
    mx = wezel(nt, 'MixShader', {0: f, 1: prz.outputs[0], 2: odb.outputs[0]})
    nt.links.new(mx.outputs[0], wezel(nt, 'OutputMaterial').inputs[0])
    return m


def drewno(m, a, b, szer=1.5):
    """Deski wzdłuż okrętu: słoje z rozciągniętego szumu i ciemne szczeliny co `szer`."""
    nt = m.node_tree
    bs = nt.nodes['Principled BSDF']
    p = wezel(nt, 'SeparateXYZ', {0: wezel(nt, 'NewGeometry').outputs['Position']})
    y = mat(nt, 'DIVIDE', p.outputs[1], szer * SK)
    nr = wezel(nt, 'TexWhiteNoise', {'W': mat(nt, 'FLOOR', y)}, noise_dimensions='1D').outputs['Value']
    sl = szum(nt, 1.0, 4.0, (.05, 1.4, 1.4), .6)
    c = mieszaj(nt, mat(nt, 'ADD', mat(nt, 'MULTIPLY', nr, .45), zakres(nt, sl, .3, .7, 0, .55), True), a, b)
    fr = mat(nt, 'ABSOLUTE', mat(nt, 'SUBTRACT', mat(nt, 'FRACT', y), .5))
    c = mieszaj(nt, mat(nt, 'MULTIPLY', zakres(nt, fr, .455, .49), .75), c, tuple(q * .18 for q in a))
    nt.links.new(c, bs.inputs['Base Color'])


def liscie(m, a, b, skala=.35, przepust=.0):
    nt = m.node_tree
    bs = nt.nodes['Principled BSDF']
    c = mieszaj(nt, zakres(nt, szum(nt, skala, 4.0, szorst=.7), .36, .64), a, b)
    nt.links.new(c, bs.inputs['Base Color'])
    h = szum(nt, skala * 4, 3.0, szorst=.7)
    nt.links.new(wezel(nt, 'Bump', {'Height': h, 'Strength': .9, 'Distance': .8 * SK}).outputs[0], bs.inputs['Normal'])


def woda(m):
    nt = m.node_tree
    bs = nt.nodes['Principled BSDF']
    h = szum(nt, .16, 3.0, szorst=.5)
    nt.links.new(wezel(nt, 'Bump', {'Height': h, 'Strength': .35, 'Distance': 1.2 * SK}).outputs[0], bs.inputs['Normal'])
    c = mieszaj(nt, zakres(nt, szum(nt, .35, 2.0), .42, .60), (.010, .30, .40), (.05, .62, .66))
    nt.links.new(c, bs.inputs['Emission Color'])


def pokoj(m, moc):
    """Świecące wnętrze za oknem: jaśniejsze u góry (lampy), z plamami zasłon i mebli."""
    nt = m.node_tree
    bs = nt.nodes['Principled BSDF']
    s = mat(nt, 'MULTIPLY', zakres(nt, szum(nt, .16, 2.0, (1, 1, .35)), .34, .66, .45, 1.25), zakres(nt, szum(nt, .7, 1.0, (1, 1, .12)), .35, .62, .70, 1.10))
    nt.links.new(mat(nt, 'MULTIPLY', s, moc), bs.inputs['Emission Strength'])


def planeta(m):
    """Hologram planety: morza, lądy i chmury z szumu."""
    nt = m.node_tree
    bs = nt.nodes['Principled BSDF']
    c = mieszaj(nt, zakres(nt, szum(nt, .16, 6.0), .48, .53), (.010, .080, .42), (.10, .34, .10))
    c = mieszaj(nt, zakres(nt, szum(nt, .30, 5.0, (1, 1, 2.2)), .54, .64), c, (.85, .92, 1.0))
    nt.links.new(c, bs.inputs['Emission Color'])


def zbuduj(P, prosto=False):
    d = lambda *a, **k: dodaj(P, *a, prosto=prosto, **k)
    # pancerz: perłowa kość słoniowa Terra Novy, gładszy i czystszy niż na okrętach floty
    d('kosc', (.690, .640, .545), 0, .30, zuzycie=.16, polysk=.80)
    d('kosc_j', (.770, .730, .650), 0, .28, zuzycie=.14, polysk=.80)
    d('kosc_c', (.545, .492, .402), 0, .34, zuzycie=.25, polysk=.65)
    d('antracyt', (.050, .053, .060), .35, .28, zuzycie=.22, polysk=.75)
    d('antracyt_j', (.092, .096, .106), .35, .30, zuzycie=.3, polysk=.6)
    d('niebieszcz', (.150, .172, .205), .55, .38, zuzycie=.4, polysk=.2)
    d('popiel', (.285, .280, .268), .15, .36, zuzycie=.35, polysk=.5)
    d('popiel_c', (.180, .180, .178), .2, .38, zuzycie=.4, polysk=.4)
    d('grafit', (.050, .053, .060), .55, .40, zuzycie=.4)
    d('grafit_j', (.090, .094, .104), .55, .40, zuzycie=.4)
    d('miedz', (.330, .150, .072), .92, .38, zuzycie=.5)
    d('miedz_p', (.760, .400, .235), 1.0, .20)
    d('stal', (.150, .150, .154), .8, .40, zuzycie=.4)
    d('chrom', (.620, .620, .630), 1.0, .14)
    d('tytan', (.250, .246, .238), .75, .40, zuzycie=.4)
    d('silnik', (.060, .057, .054), .85, .44, zuzycie=.6)
    d('zar_slomka', (.300, .205, .105), .9, .34, zuzycie=.5)
    d('zar_fiolet', (.165, .098, .165), .9, .32, zuzycie=.5)
    d('zar_blekit', (.085, .120, .215), .9, .30, zuzycie=.5)
    d('szew', (.012, .012, .014), .3, .72)
    d('wnetrze', (.020, .022, .027), .5, .6)
    d('szklo', (.006, .012, .020), .3, .06)
    szyba(P, 'szyba', (.90, .955, .970))
    szyba(P, 'szyba_b', (.79, .82, .87), 1.0, .34)       # burty: lekko przydymione, żeby pokłady odcinały się od jasnego pancerza
    szyba(P, 'szyba_c', (.62, .73, .78), 1.0, .4)
    # wykończenie wnętrz
    drewno(d('drewno', (.330, .175, .080), 0, .45), (.250, .122, .050), (.420, .235, .115))
    drewno(d('drewno_j', (.560, .400, .250), 0, .42), (.470, .325, .195), (.640, .475, .310), 2.2)
    d('kamien', (.600, .570, .520), 0, .35)
    d('kamien_c', (.300, .285, .262), 0, .35)
    d('sciana', (.720, .650, .540), 0, .55)
    d('tkanina', (.780, .740, .670), 0, .85)
    d('tkanina_g', (.035, .080, .160), 0, .85)
    d('tkanina_k', (.520, .130, .060), 0, .85)
    liscie(d('zielen', (.060, .165, .035), 0, .65), (.045, .150, .030), (.180, .360, .075))
    liscie(d('zielen_j', (.140, .270, .050), 0, .65), (.110, .240, .040), (.320, .480, .110))
    liscie(d('trawa', (.075, .190, .040), 0, .8), (.075, .200, .040), (.160, .330, .080), .9)
    d('pien', (.150, .095, .055), 0, .8)
    d('ziemia', (.060, .040, .028), 0, .9)
    woda(d('woda', (.030, .470, .540), 0, .05, .85))
    d('skora_a', (.560, .330, .220), 0, .6)
    d('skora_b', (.190, .095, .055), 0, .6)
    for n, k in (('a', (.760, .740, .700)), ('b', (.030, .060, .140)), ('c', (.560, .090, .050)), ('d', (.620, .420, .080)), ('e', (.060, .260, .270)), ('f', (.055, .050, .055))):
        d('ubior_' + n, k, 0, .85)
    d('wlosy', (.050, .032, .020), 0, .6)
    d('lakier', (.012, .012, .014), 0, .12, polysk=.9)
    d('pomarancz', (.700, .190, .030), 0, .38, polysk=.5)
    # światła
    d('okno', (1.0, .80, .52), 0, .4, 5.0)
    d('okno_c', (.62, .82, 1.0), 0, .4, 4.0)
    d('swiatlo', (1.0, .95, .86), 0, .4, 8.0)
    d('cieplo', (1.0, .64, .30), 0, .4, 6.0)
    pokoj(d('pokoj', (1.0, .70, .38), 0, .4, 1.9), 1.9)
    pokoj(d('pokoj_s', (1.0, .58, .27), 0, .4, .75), .75)
    pokoj(d('pokoj_c', (.66, .82, 1.0), 0, .4, 1.3), 1.3)
    d('lampa_c', (1.0, .035, .012), 0, .4, 12.0)
    d('lampa_z', (.03, 1.0, .16), 0, .4, 8.0)
    d('holo', (.10, .46, 1.0), 0, .4, 2.6)
    planeta(d('planeta', (.05, .25, .70), 0, .5, 2.2))
    # moc dobrana tak, żeby AgX nie wybielał błękitu; jasne są tylko cienkie pierścienie
    d('rdzen', (.012, .150, 1.0), 0, .4, 1.7)
    d('rdzen_j', (.070, .40, 1.0), 0, .4, 6.0)
    d('pole', (.045, .22, .85), 0, .4, 1.5)
    d('zar', (.020, .200, 1.0), 0, .4, 7.0)
    d('zar_j', (.26, .62, 1.0), 0, .4, 16.0)
