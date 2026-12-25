# RENDERY WIEŻ I MURU (Cycles, przez wspólną blokadę karty). Jedno uruchomienie buduje scenę i robi wszystkie jej ujęcia:
#   blender -b --factory-startup --python-exit-code 1 --python scripts/blender/wieze21/podglad.py -- scena=kule [ujecia=a,b] [noc=1] [szer=1280] [probki=32] [detal=2] [wy=<katalog>]
# Sceny i ich ujęcia: `sceny.py`. Tonowanie i bloom jak w grze (`tor21/wspolne/render.py`), Słońce z kierunku, który miasto przy starcie ma w grze.
# Materiał czyta kody powierzchni ringu; spoiny, okna sterowni i okładzina techniczna są tu wzorem zbliżonym do gry.
# W grze mur i wieże wyglądają trochę inaczej: jaśniejszy mosiądz, łuna lamp z wypieku także na kamieniu obok listew.
import sys
import time
from pathlib import Path
import numpy as np

T0 = time.time(); TU = Path(__file__).resolve().parent; WSP = TU.parent / 'tor21/wspolne'; sys.dont_write_bytecode = True; sys.path[:0] = [str(TU)]; sys.path.append(str(WSP))
import bpy
from mathutils import Matrix, Vector
from blokada import Blokada, LekkaPraca, wspolne_repo
from wezly import Graf
import barwy_wiez as B
import siatka
import sceny

arg = dict(a.split('=', 1) for a in sys.argv[sys.argv.index('--') + 1:]); NOC = arg.get('noc') == '1'; SLONCE = (-.555, .348, .756)
R = {'__file__': str(WSP / 'render.py'), '__name__': 'wzory'}; exec(compile((WSP / 'render.py').read_text(encoding='utf-8').split('\nwith MiejsceBudowy')[0], 'render.py', 'exec'), R)
WY = Path(arg['wy']) if 'wy' in arg else wspolne_repo() / '.tmp/lewa21/ksztalt/modele/podglad'


def material():
    m = bpy.data.materials.new('TN Wieże'); m.use_nodes = True; m.node_tree.nodes.clear(); g = Graf(m.node_tree); rgb, kod = g.barwa('Color'); p, n = g.obiekt(), g.normalna_lok(); a = g.abs(n)
    uv = g.mix(g.mix(g.vec(p.x, p.z), g.vec(p.y, p.z), g.step(a.y, a.x)), g.vec(p.x, p.y), g.step(g.max(a.x, a.y), a.z)); u, v = uv.x, uv.y
    spoina = lambda q, okres, w: g.step(g.fract(q / okres), w / okres)
    kamien, bloki = g.step(kod, .045), g.step(kod, .01); plyty = g.max(g.max(spoina(u, 118.25, 2.2), spoina(v, 100, 2.2)) * .34, g.max(spoina(u, 29.56, .8), spoina(v, 25, .8)) * .26); rz = g.floor(v / 8.4) if hasattr(g, 'floor') else v / 8.4 - g.fract(v / 8.4)
    blok = g.max(spoina(u + rz * 8.4, 16.8, .5), spoina(v, 8.4, .5)) * .20; k = rgb * (1 - g.max(plyty, blok * bloki) * kamien)
    r_ = g.max(.001, g.len(p)); fi, th = g.dwa('ARCTAN2', p.z, p.x) / 6.28319 * 240, g.jeden('ARCCOSINE', g.clamp(p.y / r_, -1.0, 1.0)) / 3.14159 * 104; siatka_ = g.max(g.max(spoina(fi, 1, .035), spoina(th, 1, .035)) * .16, g.max(spoina(fi, 4, .06), spoina(th, 4, .06)) * .13); k = k * (1 - siatka_ * g.rowne(kod, .11, .004) * g.step(.3, rgb.x))      # drobny podział pancerza kuli, jak w materiale gry
    tech = g.rowne(kod, .41, .012); pu, pv = u / 23.65, v / 14.0; ton = g.fract(g.sin((pu - g.fract(pu)) * 12.9898 + (pv - g.fract(pv)) * 78.233) * 43758.5); ram = g.max(spoina(u, 23.65, 1.1), spoina(v, 14, 1.1)); zal = g.step(.62, ton) * g.step(g.fract(v / 1.75), .42) * .45; k = k * g.mix(1.0, (1 - ram * .55) * (1 - zal) * (.72 + ton * .5), tech); lampki = tech * g.step(.955, ton) * g.pas(u, 23.65, 5) * g.pas(v, 14, 2.2) if hasattr(g, 'pas') else 0.0
    ster = g.rowne(kod, .26, .012); okna = (1 - spoina(u, 23, 1.6)) * (g.sin(u * .021 + g.sin(u * .0083) * 2.0) * .16 + .84) * .34; swieci = g.step(.55, kod); mos = g.rowne(kod, .17, .03)
    moc = g.mix(.64, 1.89, g.step(.77, kod)) + g.step(.98, kod) * 1.05; em = g.mix(g.mix((0.0, 0.0, 0.0), (1.0, .70, .40), ster) * okna + lampki * (1.0, .52, .2), rgb * moc, swieci); k = g.mix(k, (.03, .045, .055), ster)
    t = m.node_tree; b = t.nodes.new('ShaderNodeBsdfPrincipled'); g.wloz(b.inputs['Base Color'], g.mix(k, (0.0, 0.0, 0.0), swieci)); g.wloz(b.inputs['Metallic'], mos * .85); g.wloz(b.inputs['Roughness'], g.mix(g.mix(.50, .33, mos), .12, ster)); g.wloz(b.inputs['Specular IOR Level'], .4); g.wloz(b.inputs['Emission Color'], em); b.inputs['Emission Strength'].default_value = 1.0
    t.links.new(b.outputs[0], t.nodes.new('ShaderNodeOutputMaterial').inputs['Surface']); return m


MAT = [None]
def obiekt(nazwa, buf):
    """Siatka Blendera z bufora: barwa z kodem w atrybucie „Color”, normalne z bufora."""
    MAT[0] = MAT[0] or material(); P, N, I, M = buf.gotowe(1); P, N, C, I = siatka.zespawaj(P, N, B.tabela()[M], I); me = bpy.data.meshes.new(nazwa); n, t = len(P), len(I)
    me.vertices.add(n); me.vertices.foreach_set('co', np.asarray(P, 'f4').ravel()); me.loops.add(3 * t); me.loops.foreach_set('vertex_index', np.asarray(I, 'i4').ravel()); me.polygons.add(t); me.polygons.foreach_set('loop_start', np.arange(0, 3 * t, 3, dtype='i4'))
    a = me.attributes.new('Color', 'FLOAT_COLOR', 'POINT'); a.data.foreach_set('color', np.asarray(C, 'f4').ravel()); me.update(calc_edges=False); me.materials.append(MAT[0]); me.normals_split_custom_set_from_vertices(N.tolist()); return bpy.data.objects.new(nazwa, me)


def swiat():
    w = bpy.data.worlds.new('Świat'); bpy.context.scene.world = w; w.use_nodes = True; t = w.node_tree; g = Graf(t); bg = t.nodes['Background']
    # tło: gwiazdy tylko dla oka kamery; niebo, które oświetla, to słaby błękit planety z dołu i z boku miasta
    lp, tc = t.nodes.new('ShaderNodeLightPath'), t.nodes.new('ShaderNodeTexCoord'); vor = t.nodes.new('ShaderNodeTexVoronoi'); vor.inputs['Scale'].default_value = 210; t.links.new(tc.outputs['Generated'], vor.inputs['Vector']); mr = t.nodes.new('ShaderNodeMapRange'); mr.inputs[1].default_value, mr.inputs[2].default_value, mr.inputs[3].default_value, mr.inputs[4].default_value = 0, .045, 1.4, 0; t.links.new(vor.outputs['Distance'], mr.inputs[0])
    mx = t.nodes.new('ShaderNodeMix'); mx.data_type = 'RGBA'; t.links.new(lp.outputs['Is Camera Ray'], mx.inputs[0]); mx.inputs[6].default_value = (.010, .016, .034, 1) if NOC else (.045, .068, .115, 1); t.links.new(mr.outputs[0], mx.inputs[7]); t.links.new(mx.outputs[2], bg.inputs[0]); bg.inputs[1].default_value = .6 if NOC else 1.0
    for n, k, moc, kat, barwa in (('Słońce', SLONCE, .80 * (.004 if NOC else 1), .006, (1, .97, .925)), ('Planeta', (.1, -.82, -.55), .16 * (.12 if NOC else 1), 1.4, (.55, .75, 1)), ('Pokład', (-.35, -.5, .5), .07 * (.3 if NOC else 1), 1.2, (1, .9, .75))):
        l = bpy.data.lights.new(n, 'SUN'); l.energy = np.pi * moc; l.angle = kat; l.color = barwa; o = bpy.data.objects.new(n, l); bpy.context.scene.collection.objects.link(o); o.rotation_mode = 'QUATERNION'; o.rotation_quaternion = Vector(k).to_track_quat('Z', 'Y')


def zapisz(nazwa, W_, H):
    sc = bpy.context.scene; plik = WY / f'{nazwa}.png'; exr = plik.with_suffix('.exr'); f = sc.render.image_settings; f.file_format = 'OPEN_EXR'; f.color_mode = 'RGB'; f.color_depth = '16'; sc.render.filepath = str(exr)
    with Blokada(): bpy.ops.render.render(write_still=True)
    im = bpy.data.images.load(str(exr)); im.colorspace_settings.name = 'Non-Color'; px = np.empty(4 * W_ * H, np.float32); im.pixels.foreach_get(px); o = np.nan_to_num(px.reshape(H, W_, 4)[..., :3], nan=0, posinf=60); wyn = R['srgb'](R['aces'](R['bloom'](o))); bpy.data.images.remove(im)
    out = bpy.data.images.new('w', W_, H, alpha=False); out.colorspace_settings.name = 'Non-Color'; px[:] = 1; px.reshape(H, W_, 4)[..., :3] = wyn; out.pixels.foreach_set(px); out.filepath_raw = str(plik); out.file_format = 'PNG'; out.save(); bpy.data.images.remove(out); exr.unlink(); print(f'zapisano {plik} po {time.time() - T0:.1f} s', flush=True)


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True); swiat(); WY.mkdir(parents=True, exist_ok=True); kol = bpy.context.scene.collection; sc = bpy.context.scene; wz = {}; det = int(arg.get('detal', 2)); S = sceny.SCENY[arg.get('scena', 'kule')](det, arg)
    for klucz, buf, M in S['rzeczy']:
        if klucz not in wz: b = buf() if callable(buf) else buf; wz[klucz] = obiekt(klucz, b); print(klucz, b.trojkaty(), 'trójkątów', flush=True)
        o = wz[klucz].copy(); o.matrix_world = Matrix(np.asarray(M, float).tolist()); kol.objects.link(o)
    c = bpy.data.cameras.new('K'); k = bpy.data.objects.new('K', c); kol.objects.link(k); c.sensor_fit = 'VERTICAL'; c.clip_start, c.clip_end = 1, 4e6; sc.camera = k; k.rotation_mode = 'QUATERNION'; R['arg'] = arg
    R['ustaw_cycles'](int(arg.get('probki', 32))); sc.cycles.time_limit = float(arg.get('limit', 14)); sc.cycles.max_bounces = 5; sc.cycles.diffuse_bounces = 3; sc.render.use_persistent_data = True; chce = arg.get('ujecia', '').split(',') if arg.get('ujecia') else None
    for n, (oko, cel, fov, *r) in S['ujecia'].items():
        if chce and n not in chce: continue
        W_ = int(arg.get('szer', r[1] if len(r) > 1 else 1280)); H = round(W_ * (r[0] if r else .5625)); sc.render.resolution_x, sc.render.resolution_y = W_, H; k.location = oko; k.rotation_quaternion = (Vector(cel) - Vector(oko)).to_track_quat('-Z', 'Y'); c.angle = np.radians(fov); zapisz(n + ('-noc' if NOC else '') + arg.get('dopisek', ''), W_, H)


with LekkaPraca(): main()
