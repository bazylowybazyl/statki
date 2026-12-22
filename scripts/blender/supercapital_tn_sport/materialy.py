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
    ao = wezel(nt, 'AmbientOcclusion', {'Distance': 4.0}, samples=6).outputs['AO']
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
    b = wezel(nt, 'Bump', {'Height': ziarno, 'Strength': .06 * zuzycie, 'Distance': .25, 'Normal': bn})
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


def zbuduj(P, prosto=False):
    d = lambda *a, **k: dodaj(P, *a, prosto=prosto, **k)
    d('kosc', (.655, .592, .478), 0, .36, zuzycie=.35, polysk=.60)
    d('kosc_j', (.735, .675, .565), 0, .34, zuzycie=.35, polysk=.60)
    d('kosc_c', (.548, .488, .388), 0, .38, zuzycie=.45, polysk=.50)
    d('antracyt', (.066, .067, .072), .25, .34, zuzycie=.45, polysk=.55)
    d('antracyt_j', (.108, .109, .115), .25, .36, zuzycie=.5, polysk=.45)
    d('niebieszcz', (.150, .172, .205), .55, .38, zuzycie=.5, polysk=.2)
    d('popiel', (.285, .278, .262), .15, .40, zuzycie=.5, polysk=.35)
    d('popiel_c', (.185, .182, .176), .2, .42, zuzycie=.6, polysk=.25)
    d('grafit', (.052, .055, .062), .55, .42, zuzycie=.6)
    d('grafit_j', (.090, .094, .104), .55, .42, zuzycie=.6)
    d('zloto', (.560, .345, .125), .92, .30, zuzycie=.55)
    d('zloto_c', (.330, .190, .070), .92, .38, zuzycie=.6)
    d('miedz', (.330, .150, .072), .92, .40, zuzycie=.7)
    d('stal', (.145, .145, .148), .8, .42, zuzycie=.6)
    d('tytan', (.250, .245, .235), .75, .42, zuzycie=.6)
    d('silnik', (.060, .057, .054), .85, .44, zuzycie=.8)
    d('zar_slomka', (.300, .205, .105), .9, .34, zuzycie=.6)
    d('zar_fiolet', (.165, .098, .165), .9, .32, zuzycie=.6)
    d('zar_blekit', (.085, .120, .215), .9, .30, zuzycie=.6)
    d('szew', (.012, .012, .014), .3, .72)
    d('wnetrze', (.020, .022, .027), .5, .6)
    d('szklo', (.006, .012, .020), .3, .08)
    d('okno', (1.0, .80, .52), 0, .4, 5.0)
    d('okno_c', (.62, .82, 1.0), 0, .4, 4.0)
    d('swiatlo', (1.0, .95, .86), 0, .4, 8.0)
    d('lampa_c', (1.0, .035, .012), 0, .4, 12.0)
    d('lampa_z', (.03, 1.0, .16), 0, .4, 8.0)
    # moc dobrana tak, żeby AgX nie wybielał błękitu; jasne są tylko cienkie pierścienie
    d('rdzen', (.012, .150, 1.0), 0, .4, 1.7)
    d('rdzen_j', (.070, .40, 1.0), 0, .4, 6.0)
    d('pole', (.045, .22, .85), 0, .4, 1.5)
    d('zar', (.020, .200, 1.0), 0, .4, 7.0)
    d('zar_j', (.26, .62, 1.0), 0, .4, 16.0)
