"""Materiały supercapitala Terra Novy: kość słoniowa, mosiądz, grafit, miedź, błękit reaktora.

Barwy w `diffuse_color`, metaliczność i szorstkość są wprost w materiale (glTF ich potrzebuje);
ślady zużycia robią węzły Cycles i zostają w scenie.
"""
import bpy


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
    return wezel(nt, 'TexNoise', {'Vector': m, 'Scale': skala, 'Detail': detal, 'Roughness': szorst}).outputs[0]


def krawedz(nt, r):
    g = wezel(nt, 'NewGeometry').outputs['Normal']
    b = wezel(nt, 'Bevel', {'Radius': r}, samples=4).outputs[0]
    d = wezel(nt, 'VectorMath', {0: b, 1: g}, operation='DOT_PRODUCT').outputs['Value']
    return zakres(nt, mat(nt, 'SUBTRACT', 1.0, d), .004, .11), b


def blachy(nt):
    """Drobny podział płyt wzdłuż opływu (UV w jednostkach okrętu). Zwraca (linia 0..1, losowy ton blachy)."""
    uv = wezel(nt, 'UVMap', uv_map='Blachy').outputs[0]
    ceg = wezel(nt, 'TexBrick', {'Vector': uv, 'Color1': (0, 0, 0, 1), 'Color2': (1, 1, 1, 1), 'Mortar': (.5, .5, .5, 1), 'Scale': 1.0,
                                 'Mortar Size': .13, 'Mortar Smooth': .25, 'Bias': 0.0, 'Brick Width': 27.0, 'Row Height': 9.5}, offset=.37)
    jest = mat(nt, 'GREATER_THAN', wezel(nt, 'SeparateXYZ', {0: uv}).outputs[0], -500.0)
    ton = wezel(nt, 'SeparateColor', {0: ceg.outputs[0]}).outputs[0]
    return mat(nt, 'MULTIPLY', ceg.outputs[1], jest), mat(nt, 'MULTIPLY', mat(nt, 'SUBTRACT', ton, .5), jest)


def lakier(m, kolor, metal, szorst, zuzycie=1.0, polysk=0.0):
    """Lakier z lekkim nalotem wzdłuż opływu, brudem w szwach i przetartymi krawędziami."""
    nt = m.node_tree
    bs = nt.nodes['Principled BSDF']
    plamy = szum(nt, .011, 4.0, (1, 1.6, 1.6))
    ziarno = szum(nt, .55, 3.0)
    linia, ton = blachy(nt)
    k = mat(nt, 'MULTIPLY', zakres(nt, plamy, .3, .7, .88, 1.07), zakres(nt, ziarno, .3, .7, .965, 1.03))
    k = mat(nt, 'MULTIPLY', k, mat(nt, 'ADD', 1.0, mat(nt, 'MULTIPLY', ton, .075)))
    k = mat(nt, 'MULTIPLY', k, mat(nt, 'SUBTRACT', 1.0, mat(nt, 'MULTIPLY', linia, .42)))
    c = wezel(nt, 'VectorMath', operation='SCALE')
    c.inputs[0].default_value = kolor
    nt.links.new(k, c.inputs[3])
    c = c.outputs[0]
    ciem = tuple(x * .36 for x in kolor)
    smugi = szum(nt, 1.0, 3.0, (.010, .17, .17), .5)
    c = mieszaj(nt, mat(nt, 'MULTIPLY', zakres(nt, smugi, .52, .86), .34 * zuzycie), c, ciem)
    ao = wezel(nt, 'AmbientOcclusion', {'Distance': 5.0}, samples=6).outputs['AO']
    wkl = mat(nt, 'MULTIPLY', zakres(nt, ao, .94, .42), zakres(nt, szum(nt, .22, 4.0), .25, .75, .5, 1.0))
    c = mieszaj(nt, mat(nt, 'MULTIPLY', wkl, .80 * zuzycie), c, tuple(x * .13 for x in kolor))
    kr, bn = krawedz(nt, .45)
    odp = mat(nt, 'MULTIPLY', kr, zakres(nt, szum(nt, .7, 4.0, szorst=.7), .50, .64))
    c = mieszaj(nt, mat(nt, 'MULTIPLY', odp, .55 * zuzycie), c, tuple(min(1, x * .5 + .42) for x in kolor))
    rysy = szum(nt, 1.0, 5.0, (.05, .8, .8), .8)
    c = mieszaj(nt, mat(nt, 'MULTIPLY', zakres(nt, rysy, .62, .74), .22 * zuzycie), c, ciem)
    nt.links.new(c, bs.inputs['Base Color'])
    r = mat(nt, 'ADD', zakres(nt, plamy, .3, .75, szorst - .05, szorst + .12), mat(nt, 'MULTIPLY', wkl, .25), True)
    nt.links.new(r, bs.inputs['Roughness'])
    b = wezel(nt, 'Bump', {'Height': mat(nt, 'SUBTRACT', ziarno, mat(nt, 'MULTIPLY', linia, 2.2)), 'Strength': .07, 'Distance': .25, 'Normal': bn})
    nt.links.new(b.outputs[0], bs.inputs['Normal'])
    if polysk:
        bs.inputs['Coat Weight'].default_value = polysk
        bs.inputs['Coat Roughness'].default_value = .16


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


def zbuduj(P, prosto=False):
    d = lambda *a, **k: dodaj(P, *a, prosto=prosto, **k)
    d('kosc', (.575, .525, .430), 0, .38, zuzycie=.8, polysk=.3)
    d('kosc_j', (.640, .590, .495), 0, .36, zuzycie=.7, polysk=.3)
    d('kosc_c', (.500, .455, .370), 0, .42, zuzycie=.9, polysk=.25)
    d('piora', (.385, .352, .290), 0, .40, zuzycie=.8, polysk=.25)
    d('piora_c', (.270, .250, .212), 0, .42, zuzycie=.9, polysk=.2)
    d('pas', (.030, .038, .056), .25, .34, zuzycie=.6, polysk=.4)
    d('popiel', (.300, .290, .268), .15, .44, zuzycie=.8)
    d('popiel_c', (.215, .210, .200), .2, .45, zuzycie=.8)
    d('grafit', (.052, .055, .062), .55, .42, zuzycie=.6)
    d('grafit_j', (.090, .094, .104), .55, .42, zuzycie=.6)
    d('zloto', (.560, .345, .125), .92, .30, zuzycie=.55)
    d('zloto_c', (.330, .190, .070), .92, .38, zuzycie=.6)
    d('miedz', (.330, .150, .072), .92, .40, zuzycie=.7)
    d('stal', (.145, .145, .148), .8, .42, zuzycie=.6)
    d('tytan', (.250, .245, .235), .75, .42, zuzycie=.6)
    d('dzialo', (.105, .122, .145), .75, .38, zuzycie=.5)
    d('dzialo_j', (.215, .240, .272), .7, .38, zuzycie=.5)
    d('silnik', (.060, .057, .054), .85, .44, zuzycie=.8)
    d('szew', (.012, .012, .014), .3, .72)
    d('wnetrze', (.020, .022, .027), .5, .6)
    d('szklo', (.006, .012, .020), .3, .08)
    d('okno', (1.0, .80, .52), 0, .4, 5.0)
    d('okno_c', (.62, .82, 1.0), 0, .4, 4.0)
    d('swiatlo', (1.0, .95, .86), 0, .4, 8.0)
    d('lampa_c', (1.0, .035, .012), 0, .4, 12.0)
    d('lampa_z', (.03, 1.0, .16), 0, .4, 8.0)
    d('rdzen', (.06, .30, 1.0), 0, .4, 14.0)
    d('rdzen_j', (.16, .48, 1.0), 0, .4, 22.0)
    d('pole', (.05, .24, 1.0), 0, .4, 2.6)
    d('blask', (.05, .26, 1.0), 0, .4, 1.7)
    d('zar', (.045, .22, 1.0), 0, .4, 5.0)
    d('zar_j', (.22, .55, 1.0), 0, .4, 11.0)
