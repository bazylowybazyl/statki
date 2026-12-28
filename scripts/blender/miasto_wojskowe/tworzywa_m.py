# TWORZYWA MIASTA. Budynki mają barwę i własne światło w wierzchołkach (scripts/miasto-wojskowe/modele.mjs), wielkie bryły dostają fasady liczone z UV w metrach.
# Światło: jednostki gry. Biel 0,8 prosto w Słońcu świeci 1,18; dach pod pełną Ziemią dostaje 0,09–0,12, ściana połowę.
import bpy
import numpy as np
import warsztat_m                                                  # noqa: F401
from wezly import Graf, W

CIEPLE = (1.0, .60, .30)
ZIEMIA_L = np.array([.0993, .1125, .1330])                         # luminancja dziennej strony Ziemi, z której wychodzi oświetlenie gry (`swiatloPlanety.js`)


def nowy(nazwa): m = bpy.data.materials.new('M ' + nazwa); m.use_nodes = True; m.node_tree.nodes.clear(); m.cycles.emission_sampling = 'NONE'; return m, Graf(m.node_tree)


def bsdf(m, g, barwa, szorst=.5, metal=0.0, odb=.4, em=None, normalna=None):
    t = m.node_tree; b = t.nodes.new('ShaderNodeBsdfPrincipled'); g.wloz(b.inputs['Base Color'], barwa); g.wloz(b.inputs['Roughness'], szorst); g.wloz(b.inputs['Metallic'], metal); g.wloz(b.inputs['Specular IOR Level'], odb)
    if em is not None: g.wloz(b.inputs['Emission Color'], em); b.inputs['Emission Strength'].default_value = 1.0
    if normalna is not None: g.wloz(b.inputs['Normal'], normalna)
    return b


def koniec(m, wezel): m.node_tree.links.new(wezel.outputs[0], m.node_tree.nodes.new('ShaderNodeOutputMaterial').inputs['Surface']); return m


def _los(g): return W(g, g.wezel('ShaderNodeObjectInfo').outputs['Random'], 'f')


def poswiata_ulic(g, h, k, moc=1.0):
    """Światło latarni od spodu ściany: gaśnie z wysokością nad ulicą [m]."""
    return k * CIEPLE * ((g.exp(h * (-1 / 13.0)) * .30 + g.exp(h * (-1 / 60.0)) * .030) * moc)


def budynek(okna=None, nazwa='budynek'):
    """okna: None, 'uv' (kratka 3,4 × 4 m w UV) albo 'miejsce' (okna z położenia na ścianie)."""
    m, g = nowy(nazwa); C, a = g.barwa('C'); E = g.atrybut('E'); p = g.obiekt() * 1000.0; n = g.normalna_lok(); los = _los(g); k = C * (.88 + los * .22); szorst = a; em = E * (.55 + los * .9); sciana = 1 - g.smooth(.45, .8, g.abs(n.z))
    if okna:
        if okna == 'uv': uv = W(g, g.wezel('ShaderNodeUVMap', uv_map='U').outputs[0], 'v'); cu, cv = uv.x, uv.y
        else: cu, cv = (p.x * n.y - p.y * n.x) / 4.5, p.z / 3.5
        iu, iv = g.floor(cu), g.floor(cv); fu, fv = g.fract(cu), g.fract(cv); szyba = g.step(.13, fu) * g.step(fu, .87) * g.step(.20, fv) * g.step(fv, .84)
        # palą się odcinki pięter, nie rozsypane pojedyncze okna
        odc = g.hash(g.floor(iu / 7.0 + g.hash(iv, los * 91.0, 4.0) * 3.0), iv, los * 57.0); poj = g.hash(iu, iv, los * 31.0); pali = g.max(g.step(.56, odc) * g.step(.12, poj), g.step(.90, poj)); jas = .30 + .55 * g.hash(iv, g.floor(iu / 7.0), 8.0)
        if okna == 'miejsce': szyba = szyba * sciana
        k = g.mix(k, (.025, .055, .075), szyba); em = em + g.mix((1.0, .62, .33), (1.0, .80, .58), poj) * (szyba * pali * jas); szorst = g.mix(szorst, .10, szyba)
    em = em + poswiata_ulic(g, p.z, k) * (.35 + .65 * sciana)
    return koniec(m, bsdf(m, g, k, szorst, 0.0, .4, em))


def szyba():
    m, g = nowy('szyba'); t = m.node_tree; tr = t.nodes.new('ShaderNodeBsdfTransparent'); tr.inputs[0].default_value = (.60, .68, .70, 1); gl = t.nodes.new('ShaderNodeBsdfGlossy'); gl.inputs['Roughness'].default_value = .05; gl.inputs['Color'].default_value = (.8, .95, 1, 1); fr = g.wezel('ShaderNodeFresnel'); fr.inputs[0].default_value = 1.5
    a = t.nodes.new('ShaderNodeMixShader'); g.wloz(a.inputs[0], g.clamp(W(g, fr.outputs[0], 'f') * 1.4, 0, .6)); t.links.new(tr.outputs[0], a.inputs[1]); t.links.new(gl.outputs[0], a.inputs[2]); lp = g.wezel('ShaderNodeLightPath'); cz = t.nodes.new('ShaderNodeBsdfTransparent'); b = t.nodes.new('ShaderNodeMixShader')
    g.wloz(b.inputs[0], g.max(W(g, lp.outputs['Is Shadow Ray'], 'f'), W(g, lp.outputs['Is Diffuse Ray'], 'f'))); t.links.new(a.outputs[0], b.inputs[1]); t.links.new(cz.outputs[0], b.inputs[2]); return koniec(m, b)


def _uv(g, nazwa='km'): return W(g, g.wezel('ShaderNodeUVMap', uv_map=nazwa).outputs[0], 'v') * 1000.0      # UV siatek jest w kilometrach, wzory w metrach


def _plyty(g, u, v, a, b, sp, sol=0.0):
    rz = g.floor(v / b); x = u / a + g.fract(rz * .5) + sol; fx, fy = g.fract(x), g.fract(v / b); d = g.min(g.min(fx, 1 - fx) * a, g.min(fy, 1 - fy) * b); return g.dwa('LESS_THAN', d, sp * .5), g.hash(g.floor(x), rz, sol * 7.3 + 1.7)


def biel(nazwa='biel', barwa=(.66, .64, .60), swiatlo=.0):
    m, g = nowy(nazwa); uv = _uv(g); s1, t1 = _plyty(g, uv.x, uv.y, 24.0, 7.0, .35); s2, t2 = _plyty(g, uv.x, uv.y, 6.0, 3.5, .12, .37); k = g.vec(*barwa) * ((1 + (t1 - .5) * .12 + (t2 - .5) * .07) * (1 - g.max(s1 * .45, s2 * .22))); return koniec(m, bsdf(m, g, k, .42, 0.0, .4, k * CIEPLE * swiatlo))


def szklo_pieter(nazwa='szkło pięter', gesto=.52, moc=1.0):
    """Cofnięta szyba warstwy 14 m (cztery piętra). UV: droga po obrysie i wysokość od podstawy wieży."""
    m, g = nowy(nazwa); uv = _uv(g); u, v = uv.x, uv.y; pi = g.floor(v / 3.5); fv = g.fract(v / 3.5); los = _los(g) * 37.0; k7 = g.floor(u / 63.0 + g.hash(pi, los, 2.0) * 5.0); odc = g.hash(k7, pi, los + 3.0); caly = g.hash(g.floor(v / 14.0), los, 9.0); poj = g.hash(g.floor(u / 4.5), pi, los + 5.0)
    pali = g.max(g.step(1 - gesto * (.55 + .9 * caly), odc) * g.step(.08, poj), g.step(.94, poj)); slup = g.max(1 - g.step(.045, g.fract(u / 4.5)), 1 - g.step(.13, fv)); jas = (.26 + .62 * g.hash(pi, k7, 6.0)) * (.72 + .5 * fv) * moc; em = g.mix((1.0, .60, .30), (1.0, .82, .62), g.hash(k7, pi, 7.0)) * (pali * (1 - slup) * jas)
    k = g.mix((.022, .045, .062), (.20, .20, .19), slup); return koniec(m, bsdf(m, g, k, g.mix(.07, .5, slup), 0.0, .6, em))


def fasada(nazwa='fasada', technika=False):
    """Ściana z daleka: te same warstwy co w bliskiej siatce, tylko narysowane. Kwartały towaru mają maszynerię i bramy, okien prawie nie."""
    m, g = nowy(nazwa); uv = _uv(g); u, v = uv.x, uv.y; los = _los(g) * 37.0
    if technika:
        s1, t1 = _plyty(g, u, v, 48.0, 23.3, 1.2); rury = g.pas(u, 17.0, 3.2) * g.step(.35, g.hash(g.floor(u / 170.0), 3.0, 1.0)); polka = g.pas(v, 23.3, 2.4); brama = g.step(g.abs(g.fract(u / 130.0) - .5) * 130.0, 23.0) * g.step(v, 34.0) * g.step(.35, g.hash(g.floor(u / 130.0), 5.0, 2.0)); listwy = brama * g.step(.35, g.fract(v / 5.0)); k = g.vec(.30, .305, .31) * ((1 + (t1 - .5) * .5) * (1 - s1 * .5)); k = g.mix(k, (.16, .14, .115), rury); k = g.mix(k, (.60, .57, .52), polka); k = g.mix(k, (.10, .10, .11), brama)
        lampa = g.pas(u, 32.5, 1.6) * g.pas(v - 1.0, 23.3, 1.5); em = g.vec(1.0, .66, .36) * (listwy * .55 + lampa * 2.0) + k * CIEPLE * (g.exp(g.fract(v / 23.3) * -3.2) * .16 + g.exp(v * (-1 / 30.0)) * .4)
        return koniec(m, bsdf(m, g, k, .5, .15, .4, em))
    fv = g.fract(v / 14.0) * 14.0; plyta = g.step(10.4, fv); pi = g.floor(v / 3.5); k7 = g.floor(u / 63.0 + g.hash(pi, los, 2.0) * 5.0); odc = g.hash(k7, pi, los + 3.0); poj = g.hash(g.floor(u / 4.5), pi, los + 5.0); pali = g.max(g.step(.44, odc) * g.step(.08, poj), g.step(.94, poj)); slup = g.max(g.pas(u, 24.0, 1.6), 1 - g.step(.12, g.fract(v / 3.5)))
    ziel = plyta * g.step(12.2, fv) * g.step(.52, g.szum(g.vec(u * .012, g.floor(v / 14.0) * 3.1, los), 1.0, 2.0)); k = g.mix(g.mix((.03, .05, .065), (.36, .35, .33), slup), (.66, .64, .60), plyta); k = g.mix(k, (.045, .085, .030), ziel); em = g.mix((1.0, .60, .30), (1.0, .82, .62), poj) * ((1 - plyta) * (1 - slup) * pali * (.28 + .6 * g.hash(pi, k7, 6.0))) + g.vec(1.0, .66, .34) * (g.step(10.4, fv) * g.step(fv, 11.0) * .55) + k * CIEPLE * (g.exp(v * (-1 / 26.0)) * .32 + .035)
    return koniec(m, bsdf(m, g, k, g.mix(.14, .5, plyta), 0.0, .45, em))


def swiecace(nazwa, barwa, sila): m, g = nowy(nazwa); e = m.node_tree.nodes.new('ShaderNodeEmission'); g.wloz(e.inputs[0], barwa); e.inputs[1].default_value = sila; return koniec(m, e)


def lakier(nazwa, barwa, szorst=.45, metal=0.0, plyta=(12.0, 6.0), kontrast=.25, em=0.0):
    m, g = nowy(nazwa); uv = _uv(g); s, t = _plyty(g, uv.x, uv.y, plyta[0], plyta[1], plyta[1] * .03); s2, t2 = _plyty(g, uv.x, uv.y, plyta[0] * .25, plyta[1] * .5, plyta[1] * .012, .4); k = g.vec(*barwa) * ((1 + (t - .5) * kontrast + (t2 - .5) * kontrast * .5) * (1 - g.max(s * .5, s2 * .25))); return koniec(m, bsdf(m, g, k, szorst, metal, .4, k * CIEPLE * em if em else None))


def dach_ulic(nazwa, chodnik=(.33, .325, .315), trawa=.35, mocniej=1.0):
    """Dach albo grunt kwartału: kratka ulic z `ulice` kwartału (UV w komórkach po 26 m, w alfie barwy szerokość oczka), chodniki, trawniki, latarnie."""
    m, g = nowy(nazwa); uv = W(g, g.wezel('ShaderNodeUVMap', uv_map='ulice').outputs[0], 'v'); u, v = uv.x, uv.y; co = g.atrybut('co').x; fu, fv = g.fract(u / co) * co, g.fract(v / co) * co; ul = g.max(g.step(fu, 1.0), g.step(fv, 1.0)); os = g.min(g.abs(fu - .5) + g.step(1.0, fu) * 9, g.abs(fv - .5) + g.step(1.0, fv) * 9)
    p = g.swiat() * 1000.0; s, t = _plyty(g, u * 26, v * 26, 13.0, 13.0, .5); sz = g.szum(g.vec(u, v, 1.0), .35, 3.0); zie = g.smooth(.62 - trawa * .5, .66 - trawa * .5, sz) * (1 - ul); jezdnia = ul * g.step(os, .30); linia = ul * g.step(os, .012) * g.step(.45, g.fract((u + v) * 3.0))
    k = g.vec(*chodnik) * ((1 + (t - .5) * .25) * (1 - s * .35)); k = g.mix(k, g.mix((.040, .085, .026), (.075, .115, .040), g.szum(g.vec(u, v, 2.0), 3.0, 3.0)), zie); k = g.mix(k, (.050, .052, .058), jezdnia); k = g.mix(k, (.55, .53, .48), linia)
    lam = g.smooth(.55, .0, os * ul + (1 - ul) * 9) * (.55 + .45 * g.pas((u + v) * 26, 30.0, 14.0)); plac = (1 - ul) * (1 - zie); em = k * CIEPLE * ((lam * 1.5 + plac * .16 + zie * .03) * mocniej) + g.vec(1.0, .62, .30) * (lam * .030 * mocniej); void = p; return koniec(m, bsdf(m, g, k, .8, 0.0, .25, em))


def zielen(nazwa='park', woda=False):
    m, g = nowy(nazwa); p = g.swiat() * 1000.0; q = g.vec(p.x, p.z, 0.0); a, b, c = g.szum(q, .0016, 4.0), g.szum(q, .011, 4.0), g.szum(q, .07, 3.0); las = g.smooth(.47, .56, a * .6 + b * .4); k = g.mix(g.mix((.050, .095, .028), (.10, .125, .045), c), g.mix((.012, .030, .012), (.030, .055, .020), c), las); sc = g.abs(g.szum(q, .0021, 2.0) - .5); al = g.smooth(.012, .006, sc) * (1 - las * .6); al2 = g.smooth(.008, .004, g.abs(g.szum(q + g.vec(900.0, 400.0, 0.0), .0035, 1.0) - .5)); dr = g.max(al, al2); k = g.mix(k, (.36, .33, .28), dr); em = k * CIEPLE * (dr * 1.6 + .05) + g.vec(1.0, .62, .30) * (dr * g.step(.985, g.szum(q, .05, 1.0) * 1.5) * 1.5); return koniec(m, bsdf(m, g, k, .9, 0.0, .15, em))


def woda():
    m, g = nowy('woda'); p = g.swiat() * 1000.0; q = g.vec(p.x, p.z, 0.0); t = m.node_tree; b = t.nodes.new('ShaderNodeBump'); g.wloz(b.inputs['Height'], g.szum(q, .05, 5.0)); b.inputs['Strength'].default_value = .25; b.inputs['Distance'].default_value = .0006; w = bsdf(m, g, (.006, .030, .040), .05, 0.0, .7); t.links.new(b.outputs[0], w.inputs['Normal']); return koniec(m, w)


def teren():
    """Ląd z barwą z gry (okna z kernela). `m`: x — grunt miasta 0/1, y — ściana wykopu kolei 0/1, z — aleja, ulica albo zaułek."""
    m, g = nowy('teren'); C, a = g.barwa('C'); M = g.atrybut('m'); p = g.swiat() * 1000.0; uv = W(g, g.wezel('ShaderNodeUVMap', uv_map='U').outputs[0], 'v') * 1000.0; q = g.vec(uv.x, uv.y, 0.0); s1, s2 = g.szum(q, .004, 5.0, .6), g.szum(q, .03, 4.0); k = C * (.62 + s1 * .5 + s2 * .28)
    # ulice miasta na gruncie: ciemna nawierzchnia, pasy ruchu, trawniki środkiem, latarnie przy ścianach
    zie = g.smooth(.50, .56, g.szum(q, .0045, 3.0)); mk = g.mix((.060, .062, .068), g.mix((.030, .060, .020), (.060, .085, .032), s2), zie); s, t = _plyty(g, uv.x, uv.y, 60.0, 60.0, 2.0); mk = mk * ((1 + (t - .5) * .3) * (1 - s * .3)); k = g.mix(k, mk, M.x)
    h = a * 1000.0; taras = g.pas(h, 70.0, 5.0); skala = g.vec(.21, .205, .195) * (.7 + s1 * .6); k = g.mix(k, g.mix(skala, (.56, .54, .50), taras), M.y); em = k * CIEPLE * (M.x * (.06 + .50 * (1 - zie))) + g.vec(1.0, .62, .30) * (M.y * g.pas(h - 5.0, 70.0, 3.0) * .40 + M.x * .006)
    return koniec(m, bsdf(m, g, k, .9, 0.0, .15, em))


def niebo_miasta(kol):
    """Kamera widzi gwiazdy, a scenę oświetla dzienna strona Ziemi: krąg o promieniu 71,5° nad głową, w ilości policzonej wzorem gry."""
    import niebo
    niebo.gwiazdy(); w = bpy.context.scene.world; t = w.node_tree; g = Graf(t); bg = t.nodes['Background']; gw = bg.inputs[0].links[0].from_socket; lp = g.wezel('ShaderNodeLightPath'); kam = W(g, lp.outputs['Is Camera Ray'], 'f'); d = W(g, g.wezel('ShaderNodeTexCoord').outputs['Generated'], 'v'); kr = g.smooth(.300, .335, d.y * -1.0)
    g.wloz(bg.inputs[0], g.mix(g.vec(*ZIEMIA_L) * kr, W(g, gw, 'v'), kam)); w.cycles.sampling_method = 'AUTOMATIC'
