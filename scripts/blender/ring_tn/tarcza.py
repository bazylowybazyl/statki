# TARCZA: błona napięta między ścianami na klamrach jak na pałąkach. Nie świeci i nie ma barwy: widać ją tylko po załamaniu obrazu w fali za okrętem i przy samych kotwach.
import numpy as np
import bpy
from bryly import Bufor, krzywa, gladko, obiekt, norm
from miara import KLAMRA, KLAMRA_S0
from wezly import Graf, W

# (z, b) od rowka w dolnej ścianie do okapu portu; między klamrami błona wisi nieco niżej
PROFIL = np.array([(-149.0, -9.6), (-147.0, -15.5), (-139.5, -25.0), (-124.0, -34.8), (-101.0, -42.6), (-75.0, -45.2), (-49.0, -42.6), (-26.0, -34.0), (-10.5, -23.5), (-5.5, -14.5), (-4.6, -8.0)], float)
ZWIS = 5.0
IOR = 1.22
UGIECIE = .75                                      # normalna załamania liczona od kierunku patrzenia: spokojna błona nie przesuwa obrazu, tylko fala                                        # błona nie ma grubości: ugina tak samo z obu stron i nigdy nie robi się lustrem


def profil(s, z):
    p = krzywa(PROFIL, 400); o = np.argsort(p[:, 0]); b = np.interp(z, p[o, 0], p[o, 1]); f = ((np.asarray(s) - KLAMRA_S0) / KLAMRA) % 1; zw = ZWIS * np.sin(np.pi * f) ** .7 * np.clip((-6 - b) / 39.2, 0, 1) ** 1.3; return b + zw


def zbuduj(kol, miejsce, X, nz=160, fala=None, jasno=1.0, widok=1.0):
    p = krzywa(PROFIL, nz); z = p[:, 0]; d = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]); XX, Z = np.meshgrid(X, z, indexing='ij'); B0 = np.stack([profil(XX[:, j], z[j]) for j in range(nz)], 1); P = miejsce(XX, B0, Z)
    B = Bufor(); B.siec(P, 0, np.stack(np.meshgrid(X - X[0], d, indexing='ij'), -1)); o = obiekt('Tarcza', B, [material(d[-1], fala, jasno, widok)], 180); kol.objects.link(o); return o


def material(dl, fala, jasno, widok):
    """fala: (środek w osiach sceny, promień kadłuba, długość fali, zasięg, siła) albo None."""
    m = bpy.data.materials.new('Tarcza'); m.use_nodes = True; m.node_tree.nodes.clear(); g = Graf(m.node_tree); t = m.node_tree; uv = W(g, g.wezel('ShaderNodeUVMap', uv_map='km').outputs[0], 'v'); p = g.swiat(); n0 = g.normalna(); V = g.ku_oku(); v = uv.y; od = g.min(v, dl - v)
    # spokojna powierzchnia: bardzo długie, niskie falowanie
    h = ((g.szum(uv, .10, 2.0, .5) - .5) * .30 + (g.szum(uv, .42, 2.0, .5) - .5) * .06) * g.exp(od * (-1 / 3.0)); ruch = 0.0; zal = 0.0; jas = 1.0
    if fala:
        c, r0, dlf, zas, sila = fala; q = p - g.vec(*c); r = g.len(q); x = g.max(r - r0, 0.0); ob = g.exp(x * (-1 / zas)); fal = g.sin(x * (2 * np.pi / dlf)); ruch = g.smooth(.03, .25, ob); jas = 1 - ob * (.5 - fal * .5) * .38; zal = ob; h = h * (1 - ob) + fal * ob * (dlf * .015 * sila) + g.exp(x * x * (-1 / (r0 * .30) ** 2)) * (r0 * .03 * sila)
    bump = t.nodes.new('ShaderNodeBump'); g.wloz(bump.inputs['Height'], h); bump.inputs['Distance'].default_value = 1.0; bump.inputs['Strength'].default_value = 1.0; N = W(g, bump.outputs[0], 'v'); nv = g.clamp(g.abs(g.dot(N, V))); F = g.min(g.pow(1 - nv, 5.0) * .98 + .02, .62)
    ref = t.nodes.new('ShaderNodeBsdfRefraction'); g.wloz(ref.inputs['Color'], g.vec(.97, .985, .985) * jas); ref.inputs['Roughness'].default_value = 0; g.wloz(ref.inputs['IOR'], g.mix(IOR, 1 / IOR, W(g, g.wezel('ShaderNodeNewGeometry').outputs['Backfacing'], 'f'))); g.wloz(ref.inputs['Normal'], g.norm(V + (N - n0) * UGIECIE)); odb = t.nodes.new('ShaderNodeBsdfGlossy'); odb.inputs['Roughness'].default_value = .02; g.wloz(odb.inputs['Normal'], N); odb.inputs['Color'].default_value = (.80, .95, 1.0, 1)
    # Uginanie tylko tam, gdzie błona pracuje: przy kotwach i w fali za okrętem. Gdzie indziej obraz przechodzi bez zmian.
    spokoj = t.nodes.new('ShaderNodeBsdfTransparent'); praca = t.nodes.new('ShaderNodeMixShader'); g.wloz(praca.inputs[0], g.clamp(g.exp(od * (-1 / 1.4)) * .9 + ruch)); t.links.new(spokoj.outputs[0], praca.inputs[1]); t.links.new(ref.outputs[0], praca.inputs[2])
    mx = t.nodes.new('ShaderNodeMixShader'); g.wloz(mx.inputs[0], g.min(F * (g.mix(.04, .35, zal) * widok), .5)); t.links.new(praca.outputs[0], mx.inputs[1]); t.links.new(odb.outputs[0], mx.inputs[2]); ad = mx
    lp = g.wezel('ShaderNodeLightPath'); cz = t.nodes.new('ShaderNodeBsdfTransparent'); wy = t.nodes.new('ShaderNodeMixShader'); g.wloz(wy.inputs[0], W(g, lp.outputs['Is Camera Ray'], 'f')); t.links.new(cz.outputs[0], wy.inputs[1]); t.links.new(ad.outputs[0], wy.inputs[2]); t.links.new(wy.outputs[0], t.nodes.new('ShaderNodeOutputMaterial').inputs['Surface']); m.cycles.emission_sampling = 'NONE'; return m
