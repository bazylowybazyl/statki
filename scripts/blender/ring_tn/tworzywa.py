# TWORZYWA RINGU. Język Palma Nova: ciepła porcelana, granat w cieniu, oszczędne złoto, światło tylko w listwach i lampach.
# Podziały płyt liczą się z UV w kilometrach, w trzech skalach: z daleka widać duże pola, z przelotu płyty, z kolei spoiny.
import sys
from pathlib import Path
import bpy

sys.path.append(str(Path(__file__).resolve().parents[1] / 'tor21/wspolne'))
from wezly import Graf, W

PORC, PORC_C, GRANAT, GRAFIT, ZLOTO, CIEPLA, TURKUS, BATERIA, CHLODNICA, LAMPA, RURA, POKLAD, GALERIA, STAL, PORC_G, CICHA, MIEDZ, TECH, STRUMIEN, IMPULS, ROBOCZA, WIRNIK, METAL, DROBNA = range(24)
CIEPLY = (1.0, .56, .20)
MOC = dict(ciepla=1.0, cicha=.45, turkus=1.0, lampa=11.0, poklad=1.0)      # luminancje źródeł przy bieli w Słońcu = 1


def _uv(g): n = g.wezel('ShaderNodeUVMap', uv_map='km'); return W(g, n.outputs[0], 'v')


def _plyty(g, u, v, a, b, spoina, sol=0.0):
    """Mijane płyty a × b km. → (spoina 0/1, ton płyty 0…1)"""
    rz = g.floor(v / b); x = u / a + g.fract(rz * .5) + sol; ix = g.floor(x); fx, fy = g.fract(x), g.fract(v / b)
    d = g.min(g.min(fx, 1 - fx) * a, g.min(fy, 1 - fy) * b); return g.dwa('LESS_THAN', d, spoina * .5), g.hash(ix, rz, sol * 7.3 + 1.7)


def _bsdf(m, g, barwa, szorst=.45, metal=0.0, odbicie=.4, emisja=None, sila=1.0, wypukl=None, lakier=0.0):
    t = m.node_tree; b = t.nodes.new('ShaderNodeBsdfPrincipled'); g.wloz(b.inputs['Base Color'], barwa); g.wloz(b.inputs['Roughness'], szorst); g.wloz(b.inputs['Metallic'], metal); g.wloz(b.inputs['Specular IOR Level'], odbicie)
    if lakier: b.inputs['Coat Weight'].default_value = lakier; b.inputs['Coat Roughness'].default_value = .18
    if emisja is not None: g.wloz(b.inputs['Emission Color'], emisja); b.inputs['Emission Strength'].default_value = sila
    if wypukl is not None: g.wloz(b.inputs['Normal'], wypukl)
    t.links.new(b.outputs[0], t.nodes.new('ShaderNodeOutputMaterial').inputs['Surface']); return m


def _nowy(nazwa): m = bpy.data.materials.new('RING ' + nazwa); m.use_nodes = True; m.node_tree.nodes.clear(); return m, Graf(m.node_tree)


def porcelana(nazwa, barwa, podzial=True, kontrast=1.0, szorst=.42):
    m, g = _nowy(nazwa); uv = _uv(g); u, v = uv.x, uv.y
    if not podzial: return _bsdf(m, g, barwa, szorst, lakier=.25)
    s1, t1 = _plyty(g, u, v, 5.2, 1.7, .030); s2, t2 = _plyty(g, u, v, 1.3, .425, .008, .37); s3, t3 = _plyty(g, u, v, .26, .106, .0022, .71)
    ton = 1 + ((t1 - .5) * .085 + (t2 - .5) * .055 + (t3 - .5) * .03) * kontrast; sp = g.max(g.max(s1 * .42, s2 * .26), s3 * .16)
    # zacieki i kurz po długości: bardzo słabe, żeby biel nie była plastikiem
    kurz = g.szum(g.vec(u * .22, v * 1.4, 3.1), 1.0, 5.0, .6); ton = ton * (1 - g.smooth(.52, .80, kurz) * .10)
    return _bsdf(m, g, g.vec(*barwa) * ton * (1 - sp), g.mix(szorst, szorst + .16, t2), odbicie=.38, lakier=.18)


def granat(nazwa, barwa, metal=.35):
    m, g = _nowy(nazwa); uv = _uv(g); u, v = uv.x, uv.y; s1, t1 = _plyty(g, u, v, 7.3, 3.66, .060); s2, t2 = _plyty(g, u, v, 1.46, .915, .012, .41); s3, t3 = _plyty(g, u, v, .366, .183, .003, .13)
    ton = 1 + (t1 - .5) * .30 + (t2 - .5) * .20 + (t3 - .5) * .10; sp = g.max(g.max(s1 * .60, s2 * .42), s3 * .25)
    return _bsdf(m, g, g.vec(*barwa) * ton * (1 - sp), g.mix(.34, .52, t2), metal, .45)


def swiecace(nazwa, barwa, sila):
    m, g = _nowy(nazwa); t = m.node_tree; e = t.nodes.new('ShaderNodeEmission'); g.wloz(e.inputs[0], barwa); e.inputs[1].default_value = sila; t.links.new(e.outputs[0], t.nodes.new('ShaderNodeOutputMaterial').inputs['Surface']); return m


def bateria():
    m, g = _nowy('bateria'); uv = _uv(g); u, v = uv.x, uv.y; a = g.max(g.pas(u, 1.2, .035), g.pas(v, .8, .035)); b = g.max(g.pas(u, .15, .006), g.pas(v, .10, .006)); ton = g.hash(g.floor(u / 1.2), g.floor(v / .8), 2.0)
    k = g.mix(g.mix((.012, .034, .105), (.018, .052, .150), ton), (.09, .12, .17), b * .5); k = g.mix(k, (.62, .44, .21), a)
    return _bsdf(m, g, k, g.mix(.13, .3, a), g.mix(.15, .8, a), .7, lakier=.6)


def galeria():
    """Ściana sterowni za żebrami: granat, trzy piętra przeszkleń z ciepłym światłem w nielicznych polach."""
    m, g = _nowy('galeria'); uv = _uv(g); u, v = uv.x, uv.y; pietro = g.pas(v, .62, .20); ku, kv = g.floor(u / .118), g.floor(v / .62); los = g.hash(ku, kv, 5.0); dl = g.hash(g.floor(u / 1.9), kv, 9.0); pole = 1 - g.pas(u, .118, .030)
    s, t = _plyty(g, u, v, 1.9, .62, .02); em = g.vec(*CIEPLY) * (pietro * pole * g.step(.42, los * .6 + dl * .5) * 1.15)
    return _bsdf(m, g, g.vec(.050, .068, .100) * (1 + (t - .5) * .3) * (1 - s * .5) * (1 - pietro * .5), .42, .3, .5, em, 1.0)


def tn(nazwa='modele gry'):
    """Modele ringu z gry: barwa wierzchołka i kod powierzchni w alfie (umowa ringu: 0,17 mosiądz, 0,26 sterownia, 0,41 okładzina, od 0,55 świeci)."""
    m, g = _nowy(nazwa); rgb, kod = g.barwa('Color'); swieci = g.step(.55, kod); mos = g.rowne(kod, .17, .03); ster = g.rowne(kod, .26, .012); p = g.obiekt(); okna = 1 - g.pas(p.x + p.y * .7, .023, .003)
    moc = g.mix(.64, 1.9, g.step(.77, kod)) + g.step(.98, kod) * 1.0; em = g.mix((1.0, .70, .40) * (ster * okna * .45), rgb * moc, swieci); k = g.mix(g.mix(rgb, (.03, .045, .055), ster), (0.0, 0.0, 0.0), swieci)
    return _bsdf(m, g, k, g.mix(.48, .30, mos), mos * .85, .4, em, 1.0)


def miasto_z_daleka():
    """Zabudowa wyspy z kilkuset kilometrów: duże dzielnice z jasnego kamienia, parki, aleje i kropki okien. UV: droga i bok w kilometrach."""
    m, g = _nowy('miasto z daleka'); uv = _uv(g); u, v = uv.x, uv.y; dz = g.hash(g.floor(u / 2.4), g.floor(v / 1.9), 4.0); kw = g.hash(g.floor(u / .30), g.floor(v / .24), 7.0); park = g.step(.90, dz) * g.step(.25, kw); al = g.max(g.pas(u, 2.4, .16), g.pas(v, 1.9, .16))
    k = g.mix((.43, .40, .355), (.70, .66, .59), kw * .75 + dz * .25); k = g.mix(k, (.14, .19, .11), park); k = g.mix(k, (.80, .75, .66), al); em = g.vec(1.0, .66, .36) * (g.step(.86, g.hash(g.floor(u / .11), g.floor(v / .11), 6.0)) * (1 - park) * 1.0 + (1 - park) * .10 + al * .34)
    return _bsdf(m, g, k, .75, 0.0, .3, em, 1.0)


def zestaw():
    """Lista materiałów w kolejności numerów z początku pliku."""
    Z = {PORC: porcelana('porcelana', (.655, .595, .505)), PORC_C: porcelana('porcelana w cieniu', (.47, .425, .36)), GRANAT: granat('granat', (.060, .095, .165)), GRAFIT: granat('grafit', (.052, .061, .078), .4),
         PORC_G: porcelana('porcelana gładka', (.735, .685, .600), kontrast=.5, szorst=.34), STAL: granat('stal', (.20, .215, .235), .75)}
    m, g = _nowy('złoto'); uv = _uv(g); s, t = _plyty(g, uv.x, uv.y, 1.9, .5, .012); Z[ZLOTO] = _bsdf(m, g, g.vec(.80, .56, .25) * (1 + (t - .5) * .12) * (1 - s * .4), .44, .78, .4)
    m, g = _nowy('rura'); uv = _uv(g); s, t = _plyty(g, uv.x, uv.y, 2.4, 9.0, .03); Z[RURA] = _bsdf(m, g, g.vec(.185, .150, .115) * (1 + (t - .5) * .25) * (1 - s * .5), .34, .65, .5)
    m, g = _nowy('chłodnica'); uv = _uv(g); a = g.pas(uv.x, .30, .05); Z[CHLODNICA] = _bsdf(m, g, g.mix((.050, .062, .082), (.11, .125, .15), a), .42, .4, .5)
    Z[CIEPLA] = swiecace('ciepła linia', CIEPLY, MOC['ciepla']); Z[CICHA] = swiecace('cicha linia', (1.0, .60, .26), MOC['cicha']); Z[TURKUS] = swiecace('turkus', (.10, .74, .86), MOC['turkus']); Z[LAMPA] = swiecace('lampa', (1.0, .62, .28), MOC['lampa'])
    m, g = _nowy('pokład'); uv = _uv(g); s, t = _plyty(g, uv.x, uv.y, .9, .9, .03); lin = g.pas(uv.x, 1.8, .05); Z[POKLAD] = _bsdf(m, g, g.vec(.30, .275, .235) * (1 + (t - .5) * .2) * (1 - s * .4), .5, 0.0, .4, g.vec(*CIEPLY) * (lin * 1.4), 1.0)
    m, g = _nowy('miedź'); uv = _uv(g); s, t = _plyty(g, uv.x, uv.y, .9, .3, .008); Z[MIEDZ] = _bsdf(m, g, g.vec(.66, .33, .175) * (1 + (t - .5) * .25) * (1 - s * .4), .42, .5, .5)
    # ściana maszynowni: ciemne płyty z rowkami, rzadkie mosiężne listwy, bez okien
    m, g = _nowy('maszynownia'); uv = _uv(g); u, v = uv.x, uv.y; s1, t1 = _plyty(g, u, v, 2.095, 1.25, .05); s2, t2 = _plyty(g, u, v, .419, .31, .012, .3); row = g.pas(v, .155, .022); Z[TECH] = _bsdf(m, g, g.vec(.150, .158, .172) * (1 + (t1 - .5) * .4 + (t2 - .5) * .25) * (1 - g.max(s1 * .7, s2 * .45)) * (1 - row * .35), .46, .5, .45)
    Z[STRUMIEN] = swiecace('strumień', (.10, .62, .80), .16); Z[IMPULS] = swiecace('impuls', (.16, .80, 1.0), 1.8); Z[ROBOCZA] = swiecace('lampa robocza', (1.0, .80, .56), 4.5); Z[DROBNA] = swiecace('drobna lampa', (1.0, .84, .60), 9.0)
    m, g = _nowy('wirnik'); uv = _uv(g); s, t = _plyty(g, uv.x, uv.y, 1.466, .52, .02); s2, t2 = _plyty(g, uv.x, uv.y, .2932, .104, .005, .4); Z[WIRNIK] = _bsdf(m, g, g.vec(.40, .335, .265) * (1 + (t - .5) * .22 + (t2 - .5) * .16) * (1 - g.max(s * .45, s2 * .30)), .40, .45, .5)
    m, g = _nowy('metal maszyn'); uv = _uv(g); s, t = _plyty(g, uv.x, uv.y, .74, .37, .010, .2); s2, t2 = _plyty(g, uv.x, uv.y, .148, .074, .0032, .6); Z[METAL] = _bsdf(m, g, g.vec(.335, .345, .36) * (1 + (t - .5) * .20 + (t2 - .5) * .16) * (1 - g.max(s * .4, s2 * .30)), .42, .45, .5)
    Z[BATERIA] = bateria(); Z[GALERIA] = galeria(); return [Z[i] for i in range(24)]
