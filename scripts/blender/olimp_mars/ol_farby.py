"""Farby floty Marsa. Barwy i świecenie jak w `scripts/blender/mars/scena.py`, ślady zużycia w skali kilkukilometrowego okrętu.

`zbuduj` wypełnia też nazwy, których używa warsztat Terra Novy (`kosc`, `popiel`, `zloto`…): jego narzędzia kładą wtedy blachy Marsa.
"""
import bpy

from materialy import krawedz, mat, mieszaj, szum, wezel, zakres

SZARE = {'grafit': .058, 'ciemny': .121, 'ciemny_j': .134, 'pancerz_c': .196, 'pancerz': .212, 'pancerz_j': .228, 'szary_c': .237, 'szary': .253, 'szary_j': .270,
         'jasny_c': .285, 'jasny': .300, 'srebro': .380}
ZAMIENNIKI = {'kosc': 'szary', 'kosc_j': 'jasny', 'kosc_c': 'pancerz', 'piora': 'pancerz', 'piora_c': 'ciemny', 'pas': 'czerwien', 'popiel': 'pancerz',
              'popiel_c': 'ciemny', 'grafit_j': 'ciemny', 'zloto': 'srebro', 'zloto_c': 'nikiel', 'miedz': 'rdza', 'dzialo': 'stal', 'dzialo_j': 'pancerz',
              'silnik': 'stal', 'okno': 'bialy', 'okno_c': 'lod', 'swiatlo': 'bialy', 'lampa_c': 'led', 'lampa_z': 'led', 'rdzen': 'led', 'rdzen_j': 'led',
              'pole': 'lod', 'blask': 'dysza', 'zar': 'dysza', 'zar_j': 'dysza'}


def lakier(m, kolor, metal, szorst, zuzycie):
    """Matowy pancerz: duże plamy nalotu, zacieki, brud w szwach, obite krawędzie."""
    nt = m.node_tree
    bs = nt.nodes['Principled BSDF']
    chmury = szum(nt, .0125, 6.0, (1, 1.3, 1.3), .62)
    ziarno = szum(nt, .42, 3.0)
    k = mat(nt, 'MULTIPLY', zakres(nt, chmury, .28, .72, .56, 1.10), zakres(nt, ziarno, .3, .7, .90, 1.10))
    c = wezel(nt, 'VectorMath', operation='SCALE')
    c.inputs[0].default_value = kolor
    nt.links.new(k, c.inputs[3])
    c = c.outputs[0]
    ciem = tuple(x * .40 for x in kolor)
    smugi = szum(nt, 1.0, 4.0, (.013, .16, .16), .6)
    c = mieszaj(nt, mat(nt, 'MULTIPLY', zakres(nt, smugi, .52, .84), .42 * zuzycie), c, ciem)
    ao = wezel(nt, 'AmbientOcclusion', {'Distance': 9.0}, samples=6).outputs['AO']
    wkl = mat(nt, 'MULTIPLY', zakres(nt, ao, .95, .42), zakres(nt, szum(nt, .18, 4.0), .25, .75, .55, 1.0))
    c = mieszaj(nt, mat(nt, 'MULTIPLY', wkl, .82 * zuzycie), c, tuple(x * .14 for x in kolor))
    kr, bn = krawedz(nt, .8)
    odp = mat(nt, 'MULTIPLY', kr, zakres(nt, szum(nt, .5, 4.0, szorst=.7), .46, .62))
    c = mieszaj(nt, mat(nt, 'MULTIPLY', odp, .60 * zuzycie), c, tuple(min(1, x * .5 + .30) for x in kolor))
    rysy = szum(nt, 1.0, 5.0, (.04, .7, .7), .8)
    c = mieszaj(nt, mat(nt, 'MULTIPLY', zakres(nt, rysy, .66, .76), .30 * zuzycie), c, (.42, .407, .38))
    nt.links.new(c, bs.inputs['Base Color'])
    r = mat(nt, 'ADD', zakres(nt, chmury, .3, .75, szorst - .10, szorst + .16), mat(nt, 'MULTIPLY', wkl, .22), True)
    nt.links.new(r, bs.inputs['Roughness'])
    b = wezel(nt, 'Bump', {'Height': ziarno, 'Strength': .10, 'Distance': .4, 'Normal': bn})
    nt.links.new(b.outputs[0], bs.inputs['Normal'])


def tworzywo(P, nazwa, kolor, metal=.38, szorst=.49, moc=0.0, zuzycie=1.0, prosto=False):
    m = bpy.data.materials.new('Mars • ' + nazwa)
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
    elif zuzycie and not prosto:
        lakier(m, kolor, metal, szorst, zuzycie)


def zbuduj(P, prosto=False):
    d = lambda *a, **k: tworzywo(P, *a, prosto=prosto, **k)
    for n, c in SZARE.items():
        d(n, (c * .98, c, c * 1.023))
    d('stal', (.069, .078, .091), .65, .43, zuzycie=.6)
    d('tytan', (.169, .171, .172), .68, .42, zuzycie=.6)
    d('nikiel', (.378, .36, .33), .7, .32, zuzycie=.5)
    d('rdza', (.31, .115, .053), .6, .47, zuzycie=.6)
    d('czerwien', (.234, .041, .032), .31, .51, zuzycie=.8)
    d('szew', (.008, .011, .016), .32, .68, zuzycie=0)
    d('wnetrze', (.02, .026, .037), .56, .54, zuzycie=0)
    d('szklo', (.009, .025, .042), .58, .17, zuzycie=0)
    d('led', (1, .012, .003), .1, .3, 4)
    d('bialy', (1, .77, .50), .15, .42, 4)
    d('swietlowka', (1, .80, .56), .15, .42, 15)
    d('lod', (.36, .65, 1), .1, .35, 2.6)
    d('dysza', (.36, .63, 1), .1, .3, 5)
    d('laser', (1, .020, .010), .1, .3, 4.6)
    d('laser_j', (1, .05, .025), .1, .3, 14)
    for a, b in ZAMIENNIKI.items():
        P[a] = P[b]
