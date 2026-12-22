# OBRAZY CIĄGÓW: panorama „ponad chmurami” (360°, zawija się w poziomie) i pas floty w szyku (przezroczyste tło).
#   blender -b --factory-startup --threads 4 --python scripts/blender/propaganda/obrazy_ciagow.py -- panorama|panorama-mars|flota|flota-mars <plik.png> [szerokość 8192|4096] [próbki]
# Mars: kuźnie na wydmach w pyle; okręty Marsa z eksportów sesji modelarskich (.tmp/blender/*-mars/eksport, tylko odczyt).
# Karta przez wspólną blokadę. Pliki gry (WebP) składa scripts/blender/propaganda/koduj_obrazy.py.
import bpy, sys, math, random
import numpy as np
from pathlib import Path
from mathutils import Vector, Matrix, noise
R = Path(__file__).resolve().parents[3]; arg = sys.argv[sys.argv.index('--') + 1:]; co, plik = arg[0], Path(arg[1]).resolve(); MARS = co.endswith('-mars'); co = co.replace('-mars', ''); plik.parent.mkdir(parents=True, exist_ok=True)
# okręty, materiały i strugi z filmu — bez planety i ujęć
sys.argv = ['b', '--', str(plik.parent), '0', '8']; _s = (Path(__file__).with_name('film.py')).read_text(encoding='utf-8').split('# planeta z ringiem: kula 60')[0]; exec(compile(_s, 'film.py', 'exec'), globals())
if MARS:
    for _o in [flag, atl, nisz, nisz2, *fr]:
        for _c in list(_o.children): bpy.data.objects.remove(_c)
        bpy.data.objects.remove(_o)
    def okret_mars(nazwa, dl, dysze):
        przed = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=f'C:/Users/Szymon/Documents/GitHub/statki/.tmp/blender/{nazwa}-mars/eksport/{nazwa}-mars-lod1.glb'); nowe = [o for o in bpy.data.objects if o not in przed]; b = [o for o in nowe if o.type == 'MESH']
        for o in b: o.data.transform(o.matrix_world); o.parent = None; o.matrix_world = Matrix.Identity(4)
        bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in b]; bpy.context.view_layer.objects.active = b[0]
        if len(b) > 1: bpy.ops.object.join()
        g = bpy.context.view_layer.objects.active; [bpy.data.objects.remove(o) for o in list(bpy.data.objects) if o not in przed and o != g]; v = g.data.vertices; lo = min(q.co.x for q in v); hi = max(q.co.x for q in v); zc = sum(q.co.z for q in v) / len(v); k = dl * S / (hi - lo); g.data.transform(Matrix.Scale(k, 4) @ Matrix.Translation((-(lo + hi) / 2, 0, -zc))); g.data.shade_flat()
        for y, z, r in dysze: smuga(g, -dl * S / 2 + .15, y, z, r, r * 15)
        return g
    flag, atl = okret_mars('supercapital', 1550, [(-1.1, 0, .40), (0, 0, .40), (1.1, 0, .40)]), okret_mars('pancernik', 736, [(-.4, 0, .22), (.4, 0, .22)]); nisz, freg = okret_mars('niszczyciel', 330, [(-.2, 0, .12), (.2, 0, .12)]), okret_mars('fregata', 200, [(0, 0, .11)]); nisz2 = grupa(nisz); fr = [freg] + [grupa(freg) for _ in range(5)]
    for _n in bpy.data.materials['struga'].node_tree.nodes:
        if _n.type == 'EMISSION': _n.inputs[0].default_value = (1, .42, .10, 1)
wszystkie = [flag, atl, nisz, nisz2, *fr]


def ustaw(o, x, y, z, kurs=0, skala=1): o.location = (x, y, z); o.rotation_euler = (0, 0, kurs); o.scale = (skala,) * 3
def swiatlo(n, sila, barwa, k, kat=.01, cien=True):
    l = bpy.data.lights.new(n, 'SUN'); l.energy, l.color, l.angle, l.use_shadow = sila, barwa, kat, cien; o = bpy.data.objects.new(n, l); o.rotation_euler = Vector(k).normalized().to_track_quat('Z', 'Y').to_euler(); sc.collection.objects.link(o); return o
def zapisz(obraz, wyj):
    im = bpy.data.images.load(str(obraz)); w, h = im.size; d = np.empty(w * h * 4, np.float32); im.pixels.foreach_get(d); return d.reshape(h, w, 4)


def bmesh_komin():
    """Komin kuźni o wysokości 6 (600 m): stożek z pierścieniami świateł i płomieniem."""
    V, F, C = [], [], []; n = 20
    def krag(z, r, kol, a): b = len(V); [(V.append((r * math.cos(2 * math.pi * i / n), r * math.sin(2 * math.pi * i / n), z)), C.append((*kol, a))) for i in range(n)]; return b
    prof = [(0, .85, (.5, .45, .4), 0), (2.2, .52, (.5, .45, .4), 0), (4.9, .40, (.5, .45, .4), 0), (5.0, .55, (.3, .28, .26), 0), (5.6, .55, (.3, .28, .26), 0), (5.6, .30, (1, .30, .05), 1), (6.0, .24, (1, .42, .09), 1), (7.1, .02, (1, .62, .20), 1)]; ps = [krag(*q) for q in prof]
    for a, b in zip(ps, ps[1:]): F.extend((a + i, a + (i + 1) % n, b + (i + 1) % n, b + i) for i in range(n))
    for z in (1.4, 3.0, 4.4): r = .85 - (.33 * z / 2.2 if z < 2.2 else .33 + .12 * (z - 2.2) / 2.7) + .02; a, b = krag(z, r, (1, .16, .05), 1), krag(z + .09, r, (1, .16, .05), 1); F.extend((a + i, a + (i + 1) % n, b + (i + 1) % n, b + i) for i in range(n))
    s = bpy.data.meshes.new('komin'); s.from_pydata(V, [], F); s.update(); c = s.color_attributes.new(name='Color', type='FLOAT_COLOR', domain='POINT'); c.data.foreach_set('color', [q for x in C for q in x]); s.materials.append(bpy.data.materials['miasto']); return s


def flota():
    W_ = int(arg[2]) if len(arg) > 2 else 4096; ustaw(flag, -3, 0, -.25); ustaw(nisz, 13.5, -3, .95); ustaw(nisz2, 17, 2, -.95); ustaw(atl, -25.5, 0, .15)
    for o, x, z in zip(fr, (23, 27, 8.5, -13.5, -11, -37.5), (.25, -.5, 1.35, 1.1, -1.35, -1.0)): ustaw(o, x, random.uniform(-2, 2), z)
    swiatlo('klucz', 7.5 if MARS else 5.2, (1, .70, .46) if MARS else (1, .84, .62), (.55, -.75, .55)); swiatlo('kontra', 2.6, (1, .22, .10) if MARS else (.35, .62, 1), (-.7, .25, -.35)); swiatlo('gora', 1.2, (.8, .9, 1), (0, .1, 1))
    c = bpy.data.cameras.new('k'); c.type = 'ORTHO'; c.ortho_scale = 72; c.clip_end = 400; o = bpy.data.objects.new('k', c); sc.collection.objects.link(o); sc.camera = o; a = math.radians(9); o.location = (-2, -100 * math.cos(a), 100 * math.sin(a)); o.rotation_euler = (math.pi / 2 - a, 0, 0)
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.05, .08, .13, 1)
    sc.render.engine = 'BLENDER_EEVEE'; sc.eevee.taa_render_samples = 48; sc.render.film_transparent = True; sc.render.resolution_x, sc.render.resolution_y = W_, W_ * 5 // 64; sc.render.image_settings.file_format = 'OPEN_EXR'; sc.render.image_settings.color_mode = 'RGBA'; tmp = plik.with_suffix('.exr'); sc.render.filepath = str(tmp)
    with Blokada(): bpy.ops.render.render(write_still=True)
    d = zapisz(tmp, None); rgb = np.maximum(d[..., :3], 0) * 1.35; rgb = rgb * (2.51 * rgb + .03) / (rgb * (2.43 * rgb + .59) + .14); al = np.maximum(d[..., 3], np.clip(rgb.max(-1), 0, 1))
    srgb = np.where(rgb <= .0031308, rgb * 12.92, 1.055 * np.clip(rgb, 1e-6, 1) ** (1 / 2.4) - .055); wyn = np.dstack([np.clip(srgb / np.maximum(al, 1e-4)[..., None], 0, 1), np.clip(al, 0, 1)])
    np.save(plik.with_suffix('.npy'), (wyn[::-1] * 255 + .5).astype(np.uint8)); print('flota', wyn.shape, flush=True)


def panorama():
    W_ = int(arg[2]) if len(arg) > 2 else 8192; prob = int(arg[3]) if len(arg) > 3 else 96; random.seed(8); SL = Vector((math.cos(math.radians(4.5)), 0, math.sin(math.radians(4.5))))
    MGLA, ZIMNA = ((.95, .42, .16), (.42, .17, .09)) if MARS else ((.92, .56, .34), (.30, .43, .60))
    def mgla(n, shader, dl):
        """Powietrze: z odległością kolor nieba przy horyzoncie, cieplejszy od strony Słońca."""
        L = n.links.new; cd = n.nodes.new('ShaderNodeCameraData'); dz = n.nodes.new('ShaderNodeMath'); dz.operation = 'DIVIDE'; dz.inputs[1].default_value = -dl; L(cd.outputs['View Distance'], dz.inputs[0]); ex = n.nodes.new('ShaderNodeMath'); ex.operation = 'EXPONENT'; L(dz.outputs[0], ex.inputs[0])
        g = n.nodes.new('ShaderNodeNewGeometry'); do = n.nodes.new('ShaderNodeVectorMath'); do.operation = 'DOT_PRODUCT'; do.inputs[1].default_value = -SL; L(g.outputs['Incoming'], do.inputs[0]); mr = n.nodes.new('ShaderNodeMapRange'); mr.inputs[1].default_value = -.5; L(do.outputs['Value'], mr.inputs[0]); mx = n.nodes.new('ShaderNodeMix'); mx.data_type = 'RGBA'; L(mr.outputs[0], mx.inputs[0]); mx.inputs[6].default_value = (*ZIMNA, 1); mx.inputs[7].default_value = (*MGLA, 1)
        e = n.nodes.new('ShaderNodeEmission'); L(mx.outputs[2], e.inputs[0]); e.inputs[1].default_value = .82; m = n.nodes.new('ShaderNodeMixShader'); L(ex.outputs[0], m.inputs[0]); L(e.outputs[0], m.inputs[1]); L(shader.outputs[0], m.inputs[2]); o = next(q for q in n.nodes if q.type == 'OUTPUT_MATERIAL'); L(m.outputs[0], o.inputs[0])
    # morze chmur: siatka biegunowa, gęsta przy oku
    KA, RA = 2400, 460; r = .5 * (1400 / .5) ** (np.arange(RA) / (RA - 1)); a = np.arange(KA) * 2 * np.pi / KA; X = np.outer(r, np.cos(a)); Y = np.outer(r, np.sin(a)); Z = np.empty((RA, KA), np.float32); f = noise.noise
    for i in range(RA):
        ri = r[i]; g1 = min(1, 60 / ri); g2 = min(1, 22 / ri); xs, ys = X[i], Y[i]
        for j in range(KA):
            x, y = xs[j], ys[j]; b1 = 1 - abs(f((x * .045, y * .045, 1.7))) * 1.5; q = b1 * 1.5 + f((x * .012, y * .012, 9)) * 2.4
            if ri < 700: b2 = 1 - abs(f((x * .16, y * .16, 5.1))) * 1.7; q += b2 * .62 * b1
            if g1 > .1: q += (1 - abs(f((x * .5, y * .5, 2.3))) * 1.8) * .26 * g1 * b1
            if g2 > .12: q += (1 - abs(f((x * 1.5, y * 1.5, 7.7))) * 1.8) * .095 * g2
            if MARS: q = b1 * 1.1 + f((x * .012, y * .012, 9)) * 3.2 + (.5 - abs(((y * .55 + f((x * .07, y * .07, 3)) * 2.2) % 1) - .5)) * .55 * min(1, 90 / ri) + (f((x * .9, y * .9, 4)) * .10 * g1 if g1 > .1 else 0)
            Z[i, j] = q
    V = np.stack([X, Y, Z - 5.3], -1).reshape(-1, 3); i0 = (np.arange(RA - 1)[:, None] * KA + np.arange(KA)).ravel(); i1 = (np.arange(RA - 1)[:, None] * KA + (np.arange(KA) + 1) % KA).ravel(); F = np.stack([i0, i0 + KA, i1 + KA, i1], -1)
    s = bpy.data.meshes.new('chmury'); s.vertices.add(len(V)); s.vertices.foreach_set('co', V.ravel()); s.loops.add(F.size); s.loops.foreach_set('vertex_index', F.ravel().astype(np.int32)); s.polygons.add(len(F)); s.polygons.foreach_set('loop_start', np.arange(len(F), dtype=np.int32) * 4); s.update(); s.shade_smooth()
    m = bpy.data.materials.new('chmura'); m.use_nodes = True; n = m.node_tree; b = n.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (.42, .145, .058, 1) if MARS else (.80, .79, .80, 1); b.inputs['Roughness'].default_value = 1; b.inputs['Specular IOR Level'].default_value = 0; b.inputs['Subsurface Weight'].default_value = 0 if MARS else .7; b.inputs['Subsurface Radius'].default_value = (1.4, 1.0, .8); b.inputs['Subsurface Scale'].default_value = .5; mgla(n, b, 120 if MARS else 210); s.materials.append(m); sc.collection.objects.link(bpy.data.objects.new('chmury', s))
    # miasto: prawdziwe wieże i pałace ringu wynurzone z chmur
    przed = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=str(R / 'assets/terra-nova/orbita-21.glb')); typy = {}
    m = bpy.data.materials.new('miasto'); m.use_nodes = True; n = m.node_tree; b = n.nodes['Principled BSDF']; L = n.links.new; k = n.nodes.new('ShaderNodeVertexColor'); k.layer_name = 'Color'; ko_ = n.nodes.new('ShaderNodeMix'); ko_.data_type = 'RGBA'; ko_.blend_type = 'MULTIPLY'; ko_.inputs[0].default_value = 1; L(k.outputs[0], ko_.inputs[6]); ko_.inputs[7].default_value = (.34, .19, .15, 1) if MARS else (1, 1, 1, 1); L(ko_.outputs[2], b.inputs['Base Color']); b.inputs['Metallic'].default_value = .12; b.inputs['Roughness'].default_value = .34
    tc = n.nodes.new('ShaderNodeTexCoord'); sp = n.nodes.new('ShaderNodeSeparateXYZ'); L(tc.outputs['Object'], sp.inputs[0])
    def ma(op, x, y=None):
        q = n.nodes.new('ShaderNodeMath'); q.operation = op
        for i, v in enumerate((x, y)):
            if v is None: continue
            if isinstance(v, (int, float)): q.inputs[i].default_value = v
            else: L(v, q.inputs[i])
        return q.outputs[0]
    okx = ma('FLOOR', ma('MULTIPLY', ma('ADD', sp.outputs[0], ma('MULTIPLY', sp.outputs[1], 1.31)), 16)); okz = ma('FLOOR', ma('MULTIPLY', sp.outputs[2], 26)); co_ = n.nodes.new('ShaderNodeCombineXYZ'); L(okx, co_.inputs[0]); L(okz, co_.inputs[1]); wn = n.nodes.new('ShaderNodeTexWhiteNoise'); L(co_.outputs[0], wn.inputs[0])
    szklo = ma('LESS_THAN', ma('ABSOLUTE', ma('SUBTRACT', k.outputs[1], .35)), .04); swieci = ma('MULTIPLY', szklo, ma('GREATER_THAN', wn.outputs[0], .86)); lampa = ma('GREATER_THAN', k.outputs[1], .55); mx = n.nodes.new('ShaderNodeMix'); mx.data_type = 'RGBA'; L(lampa, mx.inputs[0]); mx.inputs[6].default_value = (1, .34, .08, 1) if MARS else (1, .60, .26, 1); (mx.inputs[7].__setattr__('default_value', (1, .22, .035, 1)) if MARS else L(k.outputs[0], mx.inputs[7])); L(mx.outputs[2], b.inputs['Emission Color']); L(ma('ADD', ma('MULTIPLY', swieci, 2.2), ma('MULTIPLY', lampa, .95 if MARS else 1.7)), b.inputs['Emission Strength']); mgla(n, b, 170)
    for o in [o for o in bpy.data.objects if o not in przed]:
        if o.type == 'MESH' and (o.name in ('Warsztat', 'Pochylnia', 'Zatoka', 'Zasilanie', 'Wieza-1', 'Wieza-4') if MARS else (o.name.startswith('Wieza-') or o.name.startswith('Arkadia-')) and 'LOD' not in o.name):
            s = o.data; s.transform(Matrix.Scale(10, 4) @ Matrix.Rotation(-math.pi / 2, 4, 'X')); s.materials.clear(); s.materials.append(m); [setattr(c, 'name', 'Color') for c in s.color_attributes]; typy[o.name] = s
            if MARS:
                xs, ys, zs = zip(*[tuple(v.co) for v in s.vertices]); s.transform(Matrix.Translation((-(min(xs) + max(xs)) / 2, -(min(ys) + max(ys)) / 2, -min(zs))))
        bpy.data.objects.remove(o)
    wieze = [s for n_, s in typy.items() if n_.startswith('Wieza')]; palace = [s for n_, s in typy.items() if n_.startswith('Ark')]
    if MARS:
        # kominy kuźni: trzon, pierścienie i płomień nad koroną
        kom = bmesh_komin(); palace = [typy[k_] for k_ in ('Warsztat', 'Pochylnia', 'Zatoka', 'Zasilanie', 'Warsztat')]; wieze = [kom, kom, typy['Wieza-1'], typy['Wieza-4'], typy['Wieza-1']]
    def dom(s, x, y, z, kat, sk): o = bpy.data.objects.new('dom', s); o.location = (x, y, z); o.rotation_euler = (0, 0, kat); o.scale = (sk, sk, sk) if isinstance(sk, (int, float)) else sk; sc.collection.objects.link(o)
    for az, d, ile, roz, sk in ((9, 74, 60, 20, 1.7), (24, 118, 80, 34, 2.4), (40, 46, 30, 9, 1.05), (66, 96, 74, 27, 2.1), (92, 62, 46, 14, 1.35), (118, 130, 90, 38, 2.6), (139, 54, 34, 11, 1.15), (172, 104, 84, 30, 2.3), (203, 58, 40, 12, 1.2), (228, 124, 86, 34, 2.5), (251, 70, 50, 17, 1.5), (283, 50, 30, 10, 1.1), (301, 112, 78, 31, 2.3), (331, 66, 44, 15, 1.45), (347, 140, 90, 40, 2.7)):
        az = math.radians(az); cx, cy = d * math.cos(az), d * math.sin(az)
        for i in range(int(ile * .5) if MARS else ile):
            q = random.random() ** .62 * roz; t = random.uniform(0, 6.283); w = sk * (1.75 - 1.35 * (q / roz) ** .7) * random.uniform(.75, 1.25); g = sk * random.uniform(.62, .86); dom(random.choice(wieze), cx + q * math.cos(t), cy + q * math.sin(t), -5.8 - random.random(), random.uniform(0, 6.28), (g, g, w))
        for i in range(5 if MARS else 1 + (d > 90)): t = random.uniform(0, 6.283); dom(random.choice(palace), cx + roz * .7 * math.cos(t), cy + roz * .7 * math.sin(t), -4.6 if MARS else -6.6, az - math.pi / 2 + (random.uniform(-.5, .5) if MARS else 0), sk * (.34 if MARS else .5))
    # ring nad horyzontem: łuk wielkiego koła, wzniesiony na 16°, z taśmą świateł
    Vr, Fr = [], []; N = 900
    for i in range(N + 1):
        t = math.radians(100 + 200 * i / N) - math.pi * .13; e = math.atan(math.tan(math.radians(16.5)) * -math.cos(math.radians(100 + 200 * i / N)))
        for q in (-.72, -.10, .10, .72): u = e + math.radians(q); Vr.append((3000 * math.cos(t) * math.cos(u), 3000 * math.sin(t) * math.cos(u), 3000 * math.sin(u)))
    for i in range(N):
        for q in range(3): Fr.append((i * 4 + q, i * 4 + q + 1, i * 4 + q + 5, i * 4 + q + 4))
    s = bpy.data.meshes.new('ring'); s.from_pydata(Vr, [], Fr); s.update(); m = bpy.data.materials.new('ringN'); m.use_nodes = True; n = m.node_tree; n.nodes.clear(); o = n.nodes.new('ShaderNodeOutputMaterial'); e = n.nodes.new('ShaderNodeEmission'); t = n.nodes.new('ShaderNodeBsdfTransparent'); mi = n.nodes.new('ShaderNodeMixShader'); L = n.links.new; g = n.nodes.new('ShaderNodeNewGeometry'); sp = n.nodes.new('ShaderNodeSeparateXYZ'); L(g.outputs['Position'], sp.inputs[0]); mr = n.nodes.new('ShaderNodeMapRange'); mr.inputs[1].default_value = 60; mr.inputs[2].default_value = 620; mr.inputs[4].default_value = .92; L(sp.outputs[2], mr.inputs[0]); vo = n.nodes.new('ShaderNodeTexVoronoi'); vo.inputs['Scale'].default_value = .035; L(g.outputs['Position'], vo.inputs['Vector']); ra = n.nodes.new('ShaderNodeValToRGB'); ra.color_ramp.elements[0].position = .1; ra.color_ramp.elements[0].color = (1.0, .74, .42, 1); ra.color_ramp.elements[1].position = .34; ra.color_ramp.elements[1].color = (.50, .46, .42, 1); L(vo.outputs['Distance'], ra.inputs[0]); L(ra.outputs[0], e.inputs[0]); e.inputs[1].default_value = .85; L(mr.outputs[0], mi.inputs[0]); L(t.outputs[0], mi.inputs[1]); L(e.outputs[0], mi.inputs[2]); L(mi.outputs[0], o.inputs[0]); s.materials.append(m); q = bpy.data.objects.new('ring', s); q.visible_shadow = False; q.visible_diffuse = False; sc.collection.objects.link(q) if not MARS else None
    # kilka okrętów zawieszonych daleko nad miastem
    for o in wszystkie: ustaw(o, 0, 0, -400)
    for o, az, d, el, sk in ((flag, 148, 95, 7.5, 1), (nisz, 160, 80, 10.5, 1), (fr[0], 141, 70, 11.5, 1), (fr[1], 137, 76, 6.2, 1), (nisz2, 268, 60, 9, 1), (fr[2], 274, 52, 11, 1), (fr[3], 38, 60, 12, 1)): t = math.radians(az); ustaw(o, d * math.cos(t), d * math.sin(t), d * math.tan(math.radians(el)), t + math.pi / 2 + .25, sk)
    # niebo: poświata przy Słońcu, granat wyżej, gwiazdy u góry
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; n = w.node_tree; L = n.links.new; bg = n.nodes['Background']; tc = n.nodes.new('ShaderNodeTexCoord'); sp = n.nodes.new('ShaderNodeSeparateXYZ'); L(tc.outputs['Generated'], sp.inputs[0]); ra = n.nodes.new('ShaderNodeValToRGB'); ra.color_ramp.interpolation = 'B_SPLINE'; e = ra.color_ramp.elements
    e[0].position = .0; e[0].color = (.62, .26, .12, 1) if MARS else (.60, .47, .42, 1); e[1].position = 1; e[1].color = (.020, .006, .008, 1) if MARS else (.004, .012, .035, 1)
    for p_, c_ in (((.08, (.50, .19, .09, 1)), (.24, (.26, .085, .045, 1)), (.55, (.075, .021, .018, 1))) if MARS else ((.08, (.52, .47, .48, 1)), (.24, (.17, .28, .43, 1)), (.55, (.030, .078, .17, 1)))): q = e.new(p_); q.color = c_
    mr = n.nodes.new('ShaderNodeMapRange'); mr.inputs[2].default_value = .42; L(sp.outputs[2], mr.inputs[0]); L(mr.outputs[0], ra.inputs[0]); do = n.nodes.new('ShaderNodeVectorMath'); do.operation = 'DOT_PRODUCT'; do.inputs[1].default_value = SL; L(tc.outputs['Generated'], do.inputs[0]); mk = n.nodes.new('ShaderNodeMath'); mk.operation = 'MAXIMUM'; L(do.outputs['Value'], mk.inputs[0]); cu = None
    for wyk, kol_ in ((2600, (3.2, 2.3, 1.3)), (150, (.62, .34, .13)), (18, (.34, .155, .050)), (4, (.10, .042, .020))):
        po = n.nodes.new('ShaderNodeMath'); po.operation = 'POWER'; po.inputs[1].default_value = wyk; L(mk.outputs[0], po.inputs[0]); mu = n.nodes.new('ShaderNodeVectorMath'); mu.operation = 'SCALE'; mu.inputs[0].default_value = kol_; L(po.outputs[0], mu.inputs['Scale'])
        if cu is None: cu = mu
        else: su = n.nodes.new('ShaderNodeVectorMath'); L(cu.outputs[0], su.inputs[0]); L(mu.outputs[0], su.inputs[1]); cu = su
    ad = n.nodes.new('ShaderNodeMix'); ad.data_type = 'RGBA'; ad.blend_type = 'ADD'; ad.inputs[0].default_value = 1; L(ra.outputs[0], ad.inputs[6]); L(cu.outputs[0], ad.inputs[7])
    vo = n.nodes.new('ShaderNodeTexVoronoi'); vo.inputs['Scale'].default_value = 90; L(tc.outputs['Generated'], vo.inputs['Vector']); g1 = n.nodes.new('ShaderNodeMapRange'); g1.inputs[1].default_value = .055; g1.inputs[2].default_value = .01; g1.inputs[4].default_value = .8; L(vo.outputs['Distance'], g1.inputs[0]); g2 = n.nodes.new('ShaderNodeMapRange'); g2.inputs[1].default_value = .16; g2.inputs[2].default_value = .34; L(sp.outputs[2], g2.inputs[0]); g3 = n.nodes.new('ShaderNodeMath'); g3.operation = 'MULTIPLY'; L(g1.outputs[0], g3.inputs[0]); L(g2.outputs[0], g3.inputs[1]); a2 = n.nodes.new('ShaderNodeMix'); a2.data_type = 'RGBA'; a2.blend_type = 'ADD'; a2.inputs[0].default_value = 1; L(ad.outputs[2], a2.inputs[6]); L(g3.outputs[0], a2.inputs[7]); L(a2.outputs[2], bg.inputs[0]); bg.inputs[1].default_value = 1
    swiatlo('slonce', 6.5, (1, .60, .31), SL + Vector((0, 0, .06)), .02)
    c = bpy.data.cameras.new('p'); c.type = 'PANO'; c.panorama_type = 'EQUIRECTANGULAR'; c.latitude_min, c.latitude_max = math.radians(-15.5), math.radians(29.5); c.clip_end = 20000; c.clip_start = .02; o = bpy.data.objects.new('p', c); sc.collection.objects.link(o); sc.camera = o; o.rotation_euler = (math.pi / 2, 0, 0)
    sc.render.engine = 'CYCLES'; p = bpy.context.preferences.addons['cycles'].preferences; p.compute_device_type = 'OPTIX'; p.get_devices(); [setattr(d, 'use', d.type == 'OPTIX') for d in p.devices]; cy = sc.cycles; cy.device = 'GPU'; cy.samples = prob; cy.use_adaptive_sampling = True; cy.adaptive_threshold = .03; cy.use_denoising = True; cy.max_bounces = 5; cy.sample_clamp_indirect = 4; cy.use_auto_tile = True; cy.tile_size = 2048
    sc.render.resolution_x, sc.render.resolution_y = W_, W_ // 8; sc.render.image_settings.file_format = 'PNG'; sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - Medium High Contrast'; sc.view_settings.exposure = .2; sc.render.filepath = str(plik)
    print('scena gotowa', flush=True)
    with Blokada(): bpy.ops.render.render(write_still=True)


{'flota': flota, 'panorama': panorama}[co]()
