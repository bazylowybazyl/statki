# ZIEMIA, ATMOSFERA, SŁOŃCE, GWIAZDY. Kierunki prawdziwe (miara.Miejsce), światło odbite od Ziemi liczy się samo z jej powierzchni.
# Mapy kuli z gry: public/assets/planety/solar/earth (Ziemia do lotu, 8192 × 4096).
import sys
from pathlib import Path
import numpy as np
import bpy

sys.path.append(str(Path(__file__).resolve().parents[1] / 'tor21/wspolne'))
from wezly import Graf, W
import bryly as B
from miara import ZIEMIA

MAPY = Path(__file__).resolve().parents[3] / 'public/assets/planety/solar/earth'
SLONCE = 1.06                                     # biel 0,8 prosto w Słońce → 0,85


def _obraz(plik, barwa): im = bpy.data.images.load(str(MAPY / plik), check_existing=True); im.colorspace_settings.name = 'sRGB' if barwa else 'Non-Color'; return im


def _kula(nazwa, r, n, m):
    lo, la = np.linspace(0, 2 * np.pi, n + 1), np.linspace(-np.pi / 2, np.pi / 2, m + 1); L, F = np.meshgrid(lo, la, indexing='ij'); P = r * np.stack([np.cos(F) * np.cos(L), np.cos(F) * np.sin(L), np.sin(F)], -1); b = B.Bufor(); b.siec(P, 0, np.stack([L / (2 * np.pi), F / np.pi + .5], -1)); return b


def ziemia(kol, miejsce, lon=-30.0, chmury=1.0):
    """lon: południk pod miejscem sceny (Ziemia się obraca, więc każdy kadr może mieć własną chwilę)."""
    m = bpy.data.materials.new('Ziemia'); m.use_nodes = True; m.node_tree.nodes.clear(); g = Graf(m.node_tree); n = g.wezel('ShaderNodeUVMap', uv_map='km'); uv = W(g, n.outputs[0], 'v'); p = g.obiekt()
    d = g.szum(p, .012, 9.0, .62) - .5; d2 = g.szum(p, .055, 7.0, .6) - .5; d3 = g.szum(p, .30, 6.0, .6) - .5; u2 = uv + g.vec(d2 * .00035, d3 * .00035)
    kolor, _ = g.tekstura(_obraz('earth_lot_color.jpg', True), u2); woda, _ = g.tekstura(_obraz('earth_lot_water.jpg', False), u2); chm, _ = g.tekstura(_obraz('earth_lot_clouds.jpg', False), uv + g.vec(d2 * .0011, d3 * .0009))
    w = g.smooth(.36, .64, woda.x + d2 * .50 + d3 * .45); ladu = g.mix(kolor, (.42, .36, .27), g.smooth(.15, .6, woda.x) * .55); kolor = g.mix(ladu * (1 + d * .45 + d2 * .50 + d3 * .55), g.mix((.030, .165, .170), (.006, .062, .085), g.smooth(.55, 1.0, woda.x + d2 * .3)), w); c = g.smooth(.30, .85, chm.x + (d * .5 + d2 * .8 + d3 * .7) * .42) * chmury; kolor = g.mix(kolor * (.98, .95, .80), (.86, .87, .88), c); w = w * (1 - c)
    noc, _ = g.tekstura(_obraz('earth_lot_night.jpg', True), uv); s = miejsce.slonce(); dzien = g.dot(g.norm(p), g.vec(*s)); em = noc * g.vec(1.0, .62, .30) * (g.smooth(.02, -.16, dzien) * .10 * (1 - c * .7))
    t = m.node_tree; b = t.nodes.new('ShaderNodeBsdfPrincipled'); g.wloz(b.inputs['Base Color'], kolor); g.wloz(b.inputs['Roughness'], g.mix(.95, .30, w)); b.inputs['Specular IOR Level'].default_value = .35; g.wloz(b.inputs['Emission Color'], em); b.inputs['Emission Strength'].default_value = 1.0
    t.links.new(b.outputs[0], t.nodes.new('ShaderNodeOutputMaterial').inputs['Surface'])
    o = B.obiekt('Ziemia', _kula('Ziemia', ZIEMIA, 1440, 720), [m], 180); o.location = miejsce.ziemia; o.rotation_euler = (0, 0, 0)
    n.uv_map = 'km'; mp = g.wezel('ShaderNodeMapping'); mp.inputs['Location'].default_value = ((180 + lon - 90) / 360, 0, 0)
    for l in list(t.links):
        if l.from_node == n: to = l.to_socket; t.links.remove(l); t.links.new(mp.outputs[0], to)
    t.links.new(n.outputs[0], mp.inputs[0]); kol.objects.link(o)
    a = atmosfera(miejsce); kol.objects.link(a); return [o, a]


def atmosfera(miejsce, H=11.0, gruba=95.0):
    """Powłoka liczona z odległości promienia od środka Ziemi: cienka jasna krawędź i błękitna mgiełka nad tarczą, tylko po dziennej stronie."""
    m = bpy.data.materials.new('Atmosfera'); m.use_nodes = True; m.node_tree.nodes.clear(); g = Graf(m.node_tree); t = m.node_tree; p = g.obiekt(); d = g.ku_oku() * -1.0; tca = g.dot(p, d) * -1.0; h = g.sqrt(g.max(g.dot(p, p) - tca * tca, 0.0)); Rz = ZIEMIA
    trafia = g.step(h, Rz); kos = g.sqrt(g.max(1 - (h / Rz) * (h / Rz), .0004)); nad = g.max(h - Rz, 0.0)
    droga_z = H / (kos + .030); droga_k = g.exp(nad * (-1 / H)) * ((2 * np.pi * Rz * H) ** .5); tau = g.mix(droga_k, droga_z, trafia)
    mgla = g.exp(nad * (-1 / 26.0)) * 150.0 * (1 - trafia)
    s = miejsce.slonce(); q = p + d * tca; wej = g.sqrt(g.max(Rz * Rz - h * h, 0.0)); punkt = g.norm(g.mix(q, p + d * (tca - wej), trafia)); mu = g.dot(punkt, g.vec(*s)); dz = g.smooth(-.16, .22, mu); zmierzch = g.smooth(.30, .0, mu) * g.smooth(-.22, -.02, mu)
    nieb = g.vec(1 - g.exp(tau * -.0014), 1 - g.exp(tau * -.0033), 1 - g.exp(tau * -.0080)); nieb = nieb * g.mix(1.0, .34, trafia); em = nieb * g.mix((.30, .60, .92), (1.0, .50, .24), zmierzch * .8) * dz + g.vec(.02, .06, .19) * (mgla / 150.0 * dz * .9); kryje = (1 - g.exp(tau * -.0030)) * g.mix(1.0, .55, trafia)
    e = t.nodes.new('ShaderNodeEmission'); g.wloz(e.inputs[0], em); tr = t.nodes.new('ShaderNodeBsdfTransparent'); k = 1 - kryje * .8; g.wloz(tr.inputs[0], g.vec(k, k, k)); ad = t.nodes.new('ShaderNodeAddShader'); t.links.new(e.outputs[0], ad.inputs[0]); t.links.new(tr.outputs[0], ad.inputs[1])
    czysta = t.nodes.new('ShaderNodeBsdfTransparent'); mx = t.nodes.new('ShaderNodeMixShader'); lp = g.wezel('ShaderNodeLightPath'); tyl = W(g, g.wezel('ShaderNodeNewGeometry').outputs['Backfacing'], 'f'); g.wloz(mx.inputs[0], g.max(tyl, W(g, lp.outputs['Is Shadow Ray'], 'f'))); t.links.new(ad.outputs[0], mx.inputs[1]); t.links.new(czysta.outputs[0], mx.inputs[2]); t.links.new(mx.outputs[0], t.nodes.new('ShaderNodeOutputMaterial').inputs['Surface'])
    m.cycles.emission_sampling = 'NONE'; o = B.obiekt('Atmosfera', _kula('Atmosfera', ZIEMIA + gruba, 1440, 720), [m], 180); o.location = miejsce.ziemia; return o


def slonce(kol, miejsce, swieci, zaslania):
    """Jedno Słońce zapisane jako dwie lampy, bo gra nie rzuca cienia obręczy na Ziemię ani drugiej strony obręczy na ląd: listy obiektów, które lampa oświetla i które ją zasłaniają."""
    from mathutils import Vector
    l = bpy.data.lights.new('Słońce', 'SUN'); l.energy = np.pi * SLONCE; l.angle = .0093; l.color = (1.0, .965, .90); o = bpy.data.objects.new('Słońce', l); o.rotation_mode = 'QUATERNION'; o.rotation_quaternion = Vector(miejsce.slonce()).to_track_quat('Z', 'Y'); kol.objects.link(o)
    for pole, lista in (('receiver_collection', swieci), ('blocker_collection', zaslania)):
        c = bpy.data.collections.new(pole)
        for q in lista: c.objects.link(q)
        setattr(o.light_linking, pole, c)


def gwiazdy():
    """Gwiazdy widzi tylko kamera. Niebo niczego nie oświetla: bez wypełniania cieni."""
    w = bpy.data.worlds.new('Niebo'); bpy.context.scene.world = w; w.use_nodes = True; t = w.node_tree; g = Graf(t); bg = t.nodes['Background']; tc = W(g, g.wezel('ShaderNodeTexCoord').outputs['Generated'], 'v'); lp = g.wezel('ShaderNodeLightPath'); wyn = None
    for skala, prom, moc, prog in ((95.0, .036, 1.5, .55), (240.0, .050, .55, .45)):
        n = g.wezel('ShaderNodeTexVoronoi'); g.wloz(n.inputs['Vector'], tc); n.inputs['Scale'].default_value = skala; dl = W(g, n.outputs['Distance'], 'f'); los = W(g, n.outputs['Color'], 'v'); j = g.smooth(prom, 0.0, dl) * g.smooth(prog, 1.0, los.x); k = g.mix((1.0, .82, .62), (.70, .82, 1.0), los.y) * (j * moc); wyn = k if wyn is None else wyn + k
    g.wloz(bg.inputs[0], wyn * W(g, lp.outputs['Is Camera Ray'], 'f')); bg.inputs[1].default_value = 1.0; w.cycles.sampling_method = 'NONE'
