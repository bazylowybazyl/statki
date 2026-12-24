# PLANETA 21, ATMOSFERA, SŁOŃCE I GWIAZDY bazy toru. Mapy: `mapy_planety.py` (wypiek generatora gry, ziarno 21).
# Planeta świeci sama (własny Lambert z prawdziwym kierunkiem Słońca w płaszczyźnie ringu): w grze też liczy światło
# w materiale, a Cycles nie musi próbkować kuli o promieniu 5675 km. Chmury mają kształt z mapy gry, a drobne kłęby
# (poniżej 5 km na piksel mapy) dokłada szum — z 350 km widać szczegóły rzędu 300 m.
import math
import numpy as np
import bpy
from mathutils import Matrix, Vector
from wezly import Graf, W
from materialy import obraz, SLONCE_MOC
from trasa import R_PLANETY, R_RINGU

ATMOSFERA = 110000.0
H_ATM = 13000.0                                      # skala wysokości powietrza [m] (trochę grubsza od ziemskiej: czytelna poświata)
TAU = (.010, .025, .058)                             # rozproszenie prosto w dół dla R, G, B
SLONCE_PLANETY = 1.5


def _lancuch(g, p):
    """Wspólne: kierunek od środka planety i cosinus Słońca. Kierunek Słońca w nodzie „Słońce”."""
    s = g.wezel('ShaderNodeCombineXYZ'); s.name = s.label = 'Słońce'
    return p + (0.0, R_RINGU, 0.0), W(g, s.outputs[0], 'v')


def ustaw_slonce(kier):
    for m in bpy.data.materials:
        if m.get('tor21') and m.node_tree and 'Słońce' in m.node_tree.nodes:
            for i in range(3): m.node_tree.nodes['Słońce'].inputs[i].default_value = kier[i]


def _uv(g, d):
    lon = g.dwa('ARCTAN2', d.y, d.x) / (2 * math.pi) + .5
    lat = g.jeden('ARCSINE', g.clamp(d.z, -1.0, 1.0)) / math.pi + .5
    return g.vec(lon, lat)


def material_planety(kat):
    m = bpy.data.materials.get('Planeta 21')
    if m: return m
    m = bpy.data.materials.new('Planeta 21'); m['tor21'] = True
    m.node_tree.nodes.clear()
    g = Graf(m.node_tree)
    q, L = _lancuch(g, g.swiat())
    n = g.norm(q)
    v = g.ku_oku()
    # Kierunek w układzie mapy: obrót podaje obiekt (współrzędne lokalne kuli jednostkowej).
    d = g.norm(g.obiekt())
    # Zagięcie współrzędnych szumem: linie brzegowe i pasma chmur nie są gładkimi plamami powiększonej mapy.
    fala = g.wezel('ShaderNodeTexNoise', noise_dimensions='3D'); fala.inputs['Scale'].default_value = 90; fala.inputs['Detail'].default_value = 9
    fala.inputs['Roughness'].default_value = .62
    g.wloz(fala.inputs['Vector'], d)
    wir = W(g, fala.outputs['Color'], 'v') - .5
    d1 = g.norm(d + wir * .0034)
    uv = _uv(g, d1)
    dzien, _ = g.tekstura(obraz('planeta-dzien', kat / 'tor-dzien.png', True), uv, 'Cubic')
    dane, _ = g.tekstura(obraz('planeta-dane', kat / 'tor-dane.png'), uv, 'Cubic')
    # Obiekt podaje kierunek Słońca w układzie mapy (rzeźba, cień chmur).
    sl = g.wezel('ShaderNodeVectorTransform', vector_type='VECTOR', convert_from='WORLD', convert_to='OBJECT')
    g.wloz(sl.inputs[0], L)
    Lo = g.norm(W(g, sl.outputs[0], 'v'))
    # Linia brzegowa: poziom z mapy + ułamkowy szum, więc ma zatoki i wyspy mniejsze niż piksel mapy.
    drobny = g.szum(d + wir * .004, 170, 14, .62) - .5
    poziom = (dane.y - .5) * 2 + drobny * .52
    woda = g.smooth(.012, -.004, poziom)
    glab = g.max(0.0, -poziom)
    morze = g.mix(g.mix((.040, .155, .175), (.010, .060, .112), g.smooth(.0, .16, glab)), (.0055, .0215, .049), g.smooth(.10, .62, glab))
    morze = g.mix(morze * (g.szum(d, 140, 6, .55) * .5 + .75), (.62, .68, .72), dane.z)
    # Ląd: plamy lasów i pól, grzbiety z cieniem (różnica szumu w stronę Słońca).
    plamy = g.szum(d, 520, 8, .66)
    r1, r2 = g.szum(d + wir * .006, 560, 12, .60), g.szum(d + wir * .006 + Lo * .00028, 560, 12, .60)
    gory = g.smooth(.22, .62, poziom)
    cien_gor = g.clamp(1 + (r1 - r2) * g.mix(.9, 6.0, gory), .50, 1.4)
    lad = dzien * (plamy * 1.05 + .47) * cien_gor
    lad = g.mix(lad, (.085, .080, .060), g.smooth(.52, .70, g.szum(d, 1500, 6, .6)) * .30)
    pow = g.mix(lad, morze, woda)
    mu = g.dot(n, L)
    # Chmury: pokrycie z mapy + kłęby w czterech rzędach wielkości; cień rzucony od Słońca.
    def pokrycie(dd, wirek):
        c = g.tekstura(bpy.data.images['planeta-dane'], _uv(g, g.norm(dd + wirek * .010)), 'Cubic')[0].x
        k1 = g.szum(dd + wirek * .05, 34, 5, .58)
        k2 = g.szum(dd + wirek * .012, 210, 10, .68)
        gest = c * .62 + (k1 - .5) * 1.7 + (k2 - .5) * 1.25 + .27
        return g.smooth(.29, .56, gest), k2
    chm, klab = pokrycie(d, wir)
    cien, _ = pokrycie(g.norm(d + Lo * .0011), wir)
    swiatlo = g.smooth(-.10, .34, mu) * (g.max(0.0, mu) * .52 + .48)
    odcien = g.mix((1.0, .70, .48), (1.0, .97, .92), g.smooth(-.05, .16, mu))
    ziemia = pow * odcien * swiatlo * SLONCE_PLANETY * (1 - cien * .55)
    # Odblask Słońca na wodzie, szeroki i słaby.
    pol = g.norm(v + L)
    blik = g.pow(g.max(0.0, g.dot(n, pol)), 170.0) * .34 + g.pow(g.max(0.0, g.dot(n, pol)), 28.0) * .05
    ziemia = ziemia + (1.0, .9, .74) * (blik * woda * swiatlo)
    grubosc = g.clamp(chm * 1.05)
    jasne_chm = (.90, .93, .97) * odcien * swiatlo * SLONCE_PLANETY * (g.smooth(.28, .74, klab) * .42 + .60) * g.mix(1.0, .74, g.clamp(cien - chm * .35))
    kolor = g.mix(ziemia, jasne_chm, grubosc * .94)
    # Powietrze między okiem a gruntem.
    nv = g.max(g.dot(n, v), 0.0)
    masa = 1.0 / g.sqrt(nv * nv + 2 * H_ATM / R_PLANETY)
    przep = g.vec(*[g.exp(masa * -t) for t in TAU])
    rozpr = _powietrze(g, mu, g.dot(v, L))
    kolor = kolor * przep + rozpr * (g.vec(1.0, 1.0, 1.0) - przep)
    e = m.node_tree.nodes.new('ShaderNodeEmission'); g.wloz(e.inputs[0], kolor)
    m.node_tree.links.new(e.outputs[0], m.node_tree.nodes.new('ShaderNodeOutputMaterial').inputs[0])
    m.cycles.emission_sampling = 'NONE'
    return m


def _powietrze(g, mu, cos_kata):
    """Barwa nieskończenie grubego powietrza w tym punkcie: błękit w dzień, pomarańcz przy terminatorze."""
    dz = g.smooth(-.16, .26, mu)
    faza = (cos_kata * cos_kata) * .22 + .84
    return g.mix((.62, .24, .09), (.105, .25, .62), g.smooth(-.15, .05, mu)) * (dz * faza)


def material_atmosfery():
    m = bpy.data.materials.get('Atmosfera 21')
    if m: return m
    m = bpy.data.materials.new('Atmosfera 21'); m['tor21'] = True
    m.node_tree.nodes.clear()
    g = Graf(m.node_tree)
    q, L = _lancuch(g, g.swiat())
    v = g.ku_oku()
    # Najmniejsza odległość promienia od środka planety → wysokość styczna; słup powietrza wzdłuż stycznej.
    wzdl = g.dot(q, v)
    styk = q - v * wzdl
    b = g.len(styk)
    h = g.max(0.0, b - R_PLANETY)
    nad = g.step(R_PLANETY, b)
    masa = g.exp(h / -H_ATM) * math.sqrt(2 * math.pi * R_PLANETY / H_ATM)
    przep = g.vec(*[g.exp(masa * -t) for t in TAU])
    mu = g.dot(g.norm(styk), L)
    # Rąbek w grze jest prawie biało-błękitny tuż nad horyzontem i gaśnie w granat.
    kolor = _powietrze(g, mu, g.dot(v, L)) * (g.vec(1.0, 1.0, 1.0) - przep) * nad * (2.3, 2.5, 2.0)
    t = m.node_tree
    e, tr, ad = t.nodes.new('ShaderNodeEmission'), t.nodes.new('ShaderNodeBsdfTransparent'), t.nodes.new('ShaderNodeAddShader')
    g.wloz(e.inputs[0], kolor); g.wloz(tr.inputs[0], g.mix((1.0, 1.0, 1.0), przep, nad))
    t.links.new(e.outputs[0], ad.inputs[0]); t.links.new(tr.outputs[0], ad.inputs[1])
    t.links.new(ad.outputs[0], t.nodes.new('ShaderNodeOutputMaterial').inputs[0])
    m.cycles.emission_sampling = 'NONE'
    return m


def _kula(nazwa, n_lon, n_lat):
    me = bpy.data.meshes.get(nazwa)
    if me: return me
    lon = np.linspace(0, 2 * math.pi, n_lon, endpoint=False)
    lat = np.linspace(-math.pi / 2, math.pi / 2, n_lat + 1)
    v = np.stack([np.outer(np.cos(lat), np.cos(lon)), np.outer(np.cos(lat), np.sin(lon)), np.outer(np.sin(lat), np.ones(n_lon))], -1).reshape(-1, 3)
    i, j = np.meshgrid(np.arange(n_lat), np.arange(n_lon), indexing='ij')
    a = i * n_lon + j; b = i * n_lon + (j + 1) % n_lon
    f = np.stack([a, b, b + n_lon, a + n_lon], -1).reshape(-1, 4)
    me = bpy.data.meshes.new(nazwa)
    me.vertices.add(len(v)); me.vertices.foreach_set('co', v.astype(np.float32).ravel())
    me.loops.add(f.size); me.loops.foreach_set('vertex_index', f.astype(np.int32).ravel())
    me.polygons.add(len(f)); me.polygons.foreach_set('loop_start', np.arange(0, f.size, 4, dtype=np.int32))
    me.update(calc_edges=True); me.shade_smooth()
    return me


def zbuduj(kat, kolekcja, km_trasy):
    """Planeta i atmosfera. Kula stoi w (0, −6025 km, 0); obrót mapy zależy od kilometra trasy, więc krajobraz pod ringiem
    przesuwa się tak, jak wzdłuż toru."""
    # Środek kadru z odkrytego odcinka (km 1000) nad punktem mapy: długość 227°, szerokość −18°: lot na zachód, w przód wybrzeże z zatokami i ocean.
    lon, lat = math.radians(227 - 180), math.radians(-18)
    a = Vector((math.cos(lat) * math.cos(lon), math.cos(lat) * math.sin(lon), math.sin(lat)))     # ku ringowi (+Y)
    pn = (Vector((0, 0, 1)) - a * a.z).normalized()
    M = Matrix((-pn.cross(a), a, pn))                # wiersze: osie sceny X (= zachód mapy), Y, Z w układzie mapy
    M = Matrix.Rotation((km_trasy - 1000.0) * 1000 / R_RINGU, 3, 'Z') @ M
    for nazwa, me, prom, mat in (('Planeta 21', _kula('Kula planety', 2048, 1024), R_PLANETY, material_planety(kat)),
                                 ('Atmosfera 21', _kula('Kula atmosfery', 512, 256), R_PLANETY + ATMOSFERA, material_atmosfery())):
        o = bpy.data.objects.new(nazwa, me)
        kolekcja.objects.link(o)
        me.materials.clear(); me.materials.append(mat)
        o.matrix_world = Matrix.LocRotScale(Vector((0, -R_RINGU, 0)), M.to_quaternion(), Vector((prom,) * 3))
        o.visible_diffuse = o.visible_shadow = o.visible_volume_scatter = False
        o.visible_glossy = o.visible_transmission = nazwa.startswith('Planeta')
    return M


def swiat(tarcza, promien_katowy):
    """Gwiazdy i tarcza Słońca dla oka, równe chłodne wypełnienie (odpowiednik członu nieba z gry) dla odbić rozproszonych."""
    w = bpy.data.worlds.new('Kosmos 21'); bpy.context.scene.world = w
    t = w.node_tree; t.nodes.clear()
    g = Graf(t)
    d = g.norm(g._tc('Generated'))
    lp = t.nodes.new('ShaderNodeLightPath')
    oko = W(g, lp.outputs['Is Camera Ray'], 'f')
    vor = g.wezel('ShaderNodeTexVoronoi', voronoi_dimensions='3D', feature='F1'); vor.inputs['Scale'].default_value = 1.0
    obr = g.wezel('ShaderNodeVectorRotate', rotation_type='EULER_XYZ'); obr.inputs['Rotation'].default_value = (.61, .93, .37)
    g.wloz(obr.inputs['Vector'], d)
    g.wloz(vor.inputs['Vector'], W(g, obr.outputs[0], 'v') * 150.0)
    los = W(g, vor.outputs['Color'], 'v')
    r = W(g, vor.outputs['Distance'], 'f') / 150.0    # odległość kątowa od środka gwiazdy
    jasn = g.pow(los.x, 22.0) * 1.0 + g.step(.72, los.y) * .035
    gw = g.exp(r * r * (-1 / (.00052 ** 2))) * jasn
    gwiazdy = g.mix((1.0, .82, .64), (.66, .80, 1.0), los.z) * gw * 1.7
    mgla = g.szum(d, 2.3, 5, .6)
    tlo = (.0016, .0022, .0036) + (.0042, .0050, .0078) * g.smooth(.50, .78, mgla)
    kat = g.jeden('ARCCOSINE', g.clamp(g.dot(d, tuple(tarcza)), -1.0, 1.0))
    tarcz = 1 - g.smooth(promien_katowy * .97, promien_katowy * 1.03, kat)
    blask = g.exp(kat * -46.0) * .32 + g.exp(kat * -9.0) * .020
    slonce = (1.0, .93, .80) * (tarcz * 34.0 + blask)
    wypeln = g.mix((.066, .092, .130), (.088, .128, .184), g.smooth(.15, -.75, d.y))
    bg = t.nodes.new('ShaderNodeBackground')
    g.wloz(bg.inputs[0], g.mix(wypeln, gwiazdy + tlo + slonce, oko))
    t.links.new(bg.outputs[0], t.nodes.new('ShaderNodeOutputWorld').inputs[0])
    w.cycles.sampling_method = 'NONE'
    return w


def slonce(kolekcja, kierunek, promien_katowy, moc=SLONCE_MOC):
    l = bpy.data.lights.new('Słońce', 'SUN')
    l.energy = math.pi * moc; l.color = (1.0, .97, .925); l.angle = 2 * promien_katowy
    o = bpy.data.objects.new('Słońce', l); kolekcja.objects.link(o)
    o.rotation_mode = 'QUATERNION'; o.rotation_quaternion = Vector(kierunek).to_track_quat('Z', 'Y')
    return o
