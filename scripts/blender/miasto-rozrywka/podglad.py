# -*- coding: utf-8 -*-
"""ROZRYWKA MIASTA: scena podglądu w Blenderze (EEVEE na karcie): materiały z `role_tn.PODGLAD`, dzień i noc, kamery."""
import bpy, math
import numpy as np
from mathutils import Vector
from role_tn import PODGLAD

NOC = False


def czysto():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def material(nazwa):
    m = bpy.data.materials.get(nazwa)
    if m: return m
    kol, met, sz, em, noc, dz = PODGLAD.get(nazwa) or PODGLAD['okladzina']
    m = bpy.data.materials.new(nazwa); m.use_nodes = True; nt = m.node_tree; b = nt.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*kol, 1); b.inputs['Metallic'].default_value = met; b.inputs['Roughness'].default_value = sz
    m.diffuse_color = (*kol, 1); moc = noc if NOC else dz
    if em and moc:
        b.inputs['Emission Color'].default_value = (*em, 1); b.inputs['Emission Strength'].default_value = moc
    if nazwa in ('okno', 'okno-pokoj') and NOC:            # nocą świeci część pomieszczeń (losowo na taflę)
        at = nt.nodes.new('ShaderNodeAttribute'); at.attribute_name = 'los'; mt = nt.nodes.new('ShaderNodeMath'); mt.operation = 'LESS_THAN'; mt.inputs[1].default_value = .62
        mm = nt.nodes.new('ShaderNodeMath'); mm.operation = 'MULTIPLY'; mm.inputs[1].default_value = moc
        nt.links.new(at.outputs['Fac'], mt.inputs[0]); nt.links.new(mt.outputs[0], mm.inputs[0]); nt.links.new(mm.outputs[0], b.inputs['Emission Strength'])
    if nazwa == 'trybuna': _tlum(nt, b)
    return m


def _tlum(nt, b, zajete=0.0):
    """Trybuna w podglądzie: kolumny siedzeń i rzędy z UV (u — miejsce, v — rząd); tłum robi dopiero materiał gry."""
    uv = nt.nodes.new('ShaderNodeUVMap'); sep = nt.nodes.new('ShaderNodeSeparateXYZ'); nt.links.new(uv.outputs[0], sep.inputs[0])
    fr = nt.nodes.new('ShaderNodeMath'); fr.operation = 'FRACT'; nt.links.new(sep.outputs[1], fr.inputs[0])
    cr = nt.nodes.new('ShaderNodeValToRGB'); cr.color_ramp.elements[0].color = (.10, .30, .34, 1); cr.color_ramp.elements[1].color = (.05, .15, .18, 1); cr.color_ramp.elements[0].position = .55; cr.color_ramp.elements[1].position = .7
    nt.links.new(fr.outputs[0], cr.inputs[0]); nt.links.new(cr.outputs[0], b.inputs['Base Color'])


def losy(ob, ziarno=1):
    """Losowa liczba na ścianę (stała na tafli = ścianie): okna w podglądzie nocnym."""
    me = ob.data; a = me.attributes.new('los', 'FLOAT', 'FACE'); a.data.foreach_set('value', np.random.default_rng(ziarno).random(len(me.polygons)).astype(np.float32))


def scena(noc=False, tlo=None, grunt=(.105, .125, .085), slonce=(-.50, .62, -.72), bok=6000.0, moc=3.6):
    """Światło, niebo, grunt. Wołać po `czysto()`, przed budową materiałów."""
    global NOC
    NOC = noc; sc = bpy.context.scene
    sc.render.engine = 'BLENDER_EEVEE' if 'BLENDER_EEVEE' in [e.identifier for e in bpy.types.RenderSettings.bl_rna.properties['engine'].enum_items] else 'BLENDER_EEVEE_NEXT'
    for k, v in (('use_shadows', True), ('use_raytracing', True), ('taa_render_samples', 24)):
        if hasattr(sc.eevee, k): setattr(sc.eevee, k, v)
    sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - Medium High Contrast' if not noc else 'None'
    sc.view_settings.exposure = 0.0 if not noc else .35
    w = bpy.data.worlds.new('niebo'); w.use_nodes = True; bg = w.node_tree.nodes['Background']; sc.world = w
    bg.inputs[0].default_value = (*(tlo or ((.006, .009, .018) if noc else (.42, .52, .66))), 1); bg.inputs[1].default_value = 1.0 if noc else .85
    s = bpy.data.lights.new('slonce', 'SUN'); s.energy = .10 if noc else moc; s.angle = math.radians(1.2); s.color = (.6, .7, 1) if noc else (1, .95, .87)
    o = bpy.data.objects.new('slonce', s); o.rotation_euler = Vector(slonce).to_track_quat('-Z', 'Y').to_euler(); sc.collection.objects.link(o)
    if grunt is not None:
        me = bpy.data.meshes.new('grunt'); me.from_pydata([(-bok, -bok, -.05), (bok, -bok, -.05), (bok, bok, -.05), (-bok, bok, -.05)], [], [(0, 1, 2, 3)])
        m = bpy.data.materials.new('grunt'); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (*grunt, 1); b.inputs['Roughness'].default_value = 1
        me.materials.append(m); g = bpy.data.objects.new('grunt', me); sc.collection.objects.link(g)
    return sc


def kamera(cel, el=45.0, az=-90.0, odl=600.0, fov=None, orto=None, rx=1280, ry=800, plik=None, probki=None, przezr=False):
    """Render: cel [m], el — kąt nad horyzontem, az — skąd patrzymy (−90 = od frontu), fov [°] albo orto — szerokość kadru [m]."""
    sc = bpy.context.scene; c = bpy.data.objects.get('kamera')
    if not c: c = bpy.data.objects.new('kamera', bpy.data.cameras.new('kamera')); sc.collection.objects.link(c); sc.camera = c
    e, a = math.radians(el), math.radians(az); k = Vector((math.cos(e) * math.cos(a), math.cos(e) * math.sin(a), math.sin(e))); cel = Vector(cel)
    c.location = cel + k * odl
    if abs(el - 90) < 1e-3: c.rotation_euler = (0, 0, math.radians(az + 90))
    else: c.rotation_euler = (-k).to_track_quat('-Z', 'Y').to_euler()
    d = c.data; d.sensor_fit = 'HORIZONTAL'; d.clip_start = max(.5, odl * .02); d.clip_end = odl * 4 + 6000
    if orto: d.type = 'ORTHO'; d.ortho_scale = orto
    else: d.type = 'PERSP'; d.angle = math.radians(fov or 30)
    sc.render.resolution_x, sc.render.resolution_y, sc.render.resolution_percentage = rx, ry, 100; sc.render.film_transparent = przezr
    if probki: sc.eevee.taa_render_samples = probki
    if plik:
        sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_mode = 'RGBA' if przezr else 'RGB'; sc.render.filepath = plik; bpy.ops.render.render(write_still=True); print('OBRAZ', plik, flush=True)
