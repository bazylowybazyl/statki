# TWORZYWA MIASTA. Budynki mają barwę i własne światło w wierzchołkach (scripts/miasto-wojskowe/modele.mjs), wielkie bryły dostają fasady liczone z UV w metrach.
# Światło: jednostki gry. Biel 0,8 prosto w Słońcu świeci 1,18; dach pod pełną Ziemią dostaje 0,09–0,12, ściana połowę.
import bpy
import numpy as np
import warsztat_m                                                  # noqa: F401
from wezly import Graf, W

# Barwy Terra Novy z biur (`biura-miasta/skorupa.py`): ciepła biel okładzin, druga biel w cieniu, grafit ram, złoto listew, wnętrza ciepłe, światło zewnętrzne chłodne.
OKLADZINA, OKLADZINA2, RAMA = (.715, .680, .625), (.530, .517, .484), (.070, .075, .085)
CIEPLE = (1.0, .74, .46)                                           # wnętrza i sklepy
ZIMNE = (.70, .87, 1.0)                                            # latarnie dróg, doki, zakłady
JASNE = (1.0, .985, .95)                                           # światło elewacji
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
    return (k * ZIMNE * (g.exp(h * (-1 / 11.0)) * .20) + k * JASNE * (g.exp(h * (-1 / 90.0)) * .05 + .022)) * moc


def budynek(okna=None, nazwa='budynek', ulica=True, daleki=False):
    """okna: None, 'uv' (kratka 3,4 × 4 m w UV) albo 'miejsce' (okna z położenia na ścianie)."""
    m, g = nowy(nazwa); C, a = g.barwa('C'); E = g.atrybut('E'); p = g.obiekt() * 1000.0; n = g.normalna_lok(); los = _los(g); k = C * (.88 + los * .22); szorst = a; jas = g.atrybut('jas', egzemplarz=True).x if ulica else 1.0; em = E * (g.mix(.16, 3.1, g.step(.73, los)) * jas if daleki else g.mix(.13, .85, g.step(.62, los)) * g.clamp(jas, .5, 1.1)); sciana = 1 - g.smooth(.45, .8, g.abs(n.z))
    if okna:
        if okna == 'uv': uv = W(g, g.wezel('ShaderNodeUVMap', uv_map='U').outputs[0], 'v'); cu, cv = uv.x, uv.y
        else: cu, cv = (p.x * n.y - p.y * n.x) / 4.5, p.z / 3.5
        iu, iv = g.floor(cu), g.floor(cv); fu, fv = g.fract(cu), g.fract(cv); szyba = g.step(.13, fu) * g.step(fu, .87) * g.step(.20, fv) * g.step(fv, .84)
        # palą się odcinki pięter, nie rozsypane pojedyncze okna
        gp = g.floor(iv / 4.0); odc = g.hash(g.floor(iu / 14.0 + g.hash(gp, los * 91.0, 4.0) * 3.0), gp, los * 57.0); poj = g.hash(iu, iv, los * 31.0); pali = g.step(.74, odc) * g.step(.15, poj); jas = .26 + .30 * g.hash(gp, g.floor(iu / 14.0), 8.0)
        if okna == 'miejsce': szyba = szyba * sciana
        k = g.mix(k, (.025, .055, .075), szyba); em = em + g.mix((1.0, .62, .33), (1.0, .80, .58), poj) * (szyba * pali * jas); szorst = g.mix(szorst, .10, szyba)
    if not ulica: jd = g.atrybut('jas', egzemplarz=True).x - 1.0; em = em + k * ZIMNE * (g.clamp(jd) * (.16 + .16 * g.max(n.z, 0.0)))      # okręt przy pirsie stoi w świetle reflektorów doku
    if ulica: em = em + poswiata_ulic(g, g.max(p.z, 0.0), k) * (.35 + .65 * sciana)      # okręt nie stoi przy latarniach, a jego spód ma ujemną wysokość
    return koniec(m, bsdf(m, g, k, szorst, 0.0, .4, em))


def szyba():
    m, g = nowy('szyba'); t = m.node_tree; tr = t.nodes.new('ShaderNodeBsdfTransparent'); tr.inputs[0].default_value = (.60, .68, .70, 1); gl = t.nodes.new('ShaderNodeBsdfGlossy'); gl.inputs['Roughness'].default_value = .05; gl.inputs['Color'].default_value = (.8, .95, 1, 1); fr = g.wezel('ShaderNodeFresnel'); fr.inputs[0].default_value = 1.5
    a = t.nodes.new('ShaderNodeMixShader'); g.wloz(a.inputs[0], g.clamp(W(g, fr.outputs[0], 'f') * 1.4, 0, .6)); t.links.new(tr.outputs[0], a.inputs[1]); t.links.new(gl.outputs[0], a.inputs[2]); lp = g.wezel('ShaderNodeLightPath'); cz = t.nodes.new('ShaderNodeBsdfTransparent'); b = t.nodes.new('ShaderNodeMixShader')
    g.wloz(b.inputs[0], g.max(W(g, lp.outputs['Is Shadow Ray'], 'f'), W(g, lp.outputs['Is Diffuse Ray'], 'f'))); t.links.new(a.outputs[0], b.inputs[1]); t.links.new(cz.outputs[0], b.inputs[2]); return koniec(m, b)


def _uv(g, nazwa='km'): return W(g, g.wezel('ShaderNodeUVMap', uv_map=nazwa).outputs[0], 'v') * 1000.0      # UV siatek jest w kilometrach, wzory w metrach


def _plyty(g, u, v, a, b, sp, sol=0.0):
    rz = g.floor(v / b); x = u / a + g.fract(rz * .5) + sol; fx, fy = g.fract(x), g.fract(v / b); d = g.min(g.min(fx, 1 - fx) * a, g.min(fy, 1 - fy) * b); return g.dwa('LESS_THAN', d, sp * .5), g.hash(g.floor(x), rz, sol * 7.3 + 1.7)


def biel(nazwa='biel', barwa=OKLADZINA, swiatlo=.13):
    m, g = nowy(nazwa); uv = _uv(g); s1, t1 = _plyty(g, uv.x, uv.y, 24.0, 7.0, .35); s2, t2 = _plyty(g, uv.x, uv.y, 6.0, 3.5, .12, .37); k = g.vec(*barwa) * ((1 + (t1 - .5) * .12 + (t2 - .5) * .07) * (1 - g.max(s1 * .45, s2 * .22))); return koniec(m, bsdf(m, g, k, .42, 0.0, .4, k * JASNE * swiatlo))


def _pala(g, u, v, los, gesto):
    """Które okna się palą: bloki po kilka warstw na odcinkach 90–180 m, w nich pojedyncze ciemne piętra. → (świeci, barwa, jasność)"""
    bl = g.floor(v / 28.0); sg = g.floor(u / 320.0 + g.hash(bl, los, 2.0) * 5.0); odc = g.step(1 - gesto, g.hash(sg, bl, los + 3.0)); pi = g.floor(v / 3.5); pietro = g.step(.22, g.hash(pi, sg, los + 6.0)); t = g.hash(sg, bl, los + 7.0); return odc * pietro, g.mix(CIEPLE, (1.0, .84, .64), t), .16 + .20 * t


def okladzina_paneli():
    """Mur tarasu: biel Terra Novy z oświetleniem od dołu każdego stopnia, chłodnym przy ulicy."""
    m, g = nowy('okładzina paneli'); uv = _uv(g); p = g.obiekt() * 1000.0; s, t = _plyty(g, p.x + 16.0, p.z, 16.0, 22.0, .22); k = g.vec(*OKLADZINA) * ((1 + (t - .5) * .08) * (1 - s * .35)); void = uv; return koniec(m, bsdf(m, g, k, .45, 0.0, .4, k * JASNE * (.050 + .34 * g.exp(p.z * (-1 / 13.0))) + k * CIEPLE * (.05 * g.exp((66.0 - p.z) * (-1 / 9.0)))))


def szklo_pieter(nazwa='szkło pięter', gesto=.24, moc=1.0):
    """Cofnięta szyba warstwy 14 m (cztery piętra). UV: droga po obrysie i wysokość od podstawy wieży."""
    m, g = nowy(nazwa); uv = _uv(g); u, v = uv.x, uv.y; los = _los(g) * 37.0; pali, bar, jas = _pala(g, u, v, los, gesto); slup = g.max(1 - g.step(.05, g.fract(u / 4.5)), 1 - g.step(.12, g.fract(v / 3.5))); em = bar * (pali * (1 - slup * .8) * jas * (.75 + .45 * g.fract(v / 3.5)) * moc)
    k = g.mix((.020, .042, .060), (.10, .11, .115), slup); return koniec(m, bsdf(m, g, k, g.mix(.06, .4, slup), 0.0, .7, em))


def skorupa(nazwa='skorupa'):
    """Gładka porcelana na plecach wieży: wielkie płyty, pionowe szczeliny okien, światło od dołu każdej kondygnacji technicznej."""
    m, g = nowy(nazwa); uv = _uv(g); u, v = uv.x, uv.y; los = _los(g) * 37.0; s1, t1 = _plyty(g, u, v, 56.0, 28.0, .9); s2, t2 = _plyty(g, u, v, 14.0, 7.0, .25, .3); szcz = g.pas(u + 28.0, 56.0, 3.4) * g.step(.20, g.fract(v / 70.0)); pali = g.step(.40, g.hash(g.floor(u / 56.0), g.floor(v / 70.0), los)); k = g.vec(*OKLADZINA) * ((1 + (t1 - .5) * .10 + (t2 - .5) * .05) * (1 - g.max(s1 * .45, s2 * .20))); k = g.mix(k, (.03, .05, .07), szcz)
    return koniec(m, bsdf(m, g, k, g.mix(.38, .1, szcz), 0.0, .45, g.vec(*CIEPLE) * (szcz * pali * .45) + k * JASNE * (.13 + .24 * g.exp(g.fract(v / 70.0) * -4.5))))


def fasada(nazwa='fasada', technika=False, udzialy=(.50, .80), arkady=1.0):
    """Ściana z daleka: te same warstwy co w bliskiej siatce, tylko narysowane. Kwartały towaru mają maszynerię i bramy, okien prawie nie."""
    m, g = nowy(nazwa); uv = _uv(g); u, v = uv.x, uv.y; los = _los(g) * 37.0
    if technika:
        s1, t1 = _plyty(g, u, v, 48.0, 23.3, 1.2); rury = g.pas(u, 17.0, 3.2) * g.step(.35, g.hash(g.floor(u / 170.0), 3.0, 1.0)); polka = g.pas(v, 23.3, 2.4); brama = g.step(g.abs(g.fract(u / 130.0) - .5) * 130.0, 23.0) * g.step(v, 34.0) * g.step(.35, g.hash(g.floor(u / 130.0), 5.0, 2.0)); listwy = brama * g.step(.35, g.fract(v / 5.0)); k = g.vec(.30, .305, .31) * ((1 + (t1 - .5) * .5) * (1 - s1 * .5)); k = g.mix(k, (.16, .14, .115), rury); k = g.mix(k, (.60, .57, .52), polka); k = g.mix(k, (.10, .10, .11), brama)
        lampa = g.pas(u, 32.5, 1.6) * g.pas(v - 1.0, 23.3, 1.5); em = g.vec(*ZIMNE) * (listwy * .10 + lampa * 1.6) + k * ZIMNE * (g.exp(g.fract(v / 23.3) * -3.2) * .10 + g.exp(v * (-1 / 30.0)) * .26)
        return koniec(m, bsdf(m, g, k, .5, .15, .4, em))
    rz, fv = g.floor(v / 70.0), g.fract(v / 70.0) * 70.0; gu = u / 192.0 + g.hash(rz, los, 4.0); gr = g.floor(gu); fg = g.fract(gu) * 192.0; typ = g.hash(gr, rz, los + 1.0); przyp = g.step(fg, 11.0); szk = g.step(udzialy[0], typ) * g.step(typ, udzialy[1]) * (1 - przyp); log_ = g.step(udzialy[1], typ) * (1 - przyp); gzyms = g.step(65.0, fv)
    strop = g.step(11.8, g.fract(v / 13.0) * 13.0); otw = g.step(g.abs(g.fract(u / 16.0) - .5), .42) * g.step(g.abs(g.fract((v - 3.0) / 16.0) - .36), .33); okno = g.max(szk * (1 - strop), log_ * otw) * (1 - gzyms); bl = g.floor(fv / 26.0); swiec = g.step(.74, g.hash(gr * 3.0 + g.floor(fg / 64.0), rz * 7.0 + bl, los + 2.0)); ziel = (log_ * g.step(g.fract((v - 3.0) / 16.0), .17) * g.step(.35, g.hash(g.floor(u / 16.0), g.floor(v / 16.0), 9.0)) + gzyms * g.step(67.4, fv) * g.step(.5, g.szum(g.vec(u * .010, rz * 3.1, los), 1.0, 2.0)))
    k = g.mix(g.vec(*OKLADZINA) * (1 - .10 * g.pas(v, 22.0, .8)), (.022, .040, .052), okno); k = g.mix(k, (.035, .070, .026), g.clamp(ziel)); ark = g.step(v, 27.0) * g.step(g.abs(g.fract(u / 32.0) - .5), .40) * arkady * (1 - przyp) * g.step(.35, g.hash(gr, 5.0, los))
    em = g.vec(*CIEPLE) * (okno * swiec * .30 + ark * .55) + k * ZIMNE * (g.exp(v * (-1 / 11.0)) * .16) + k * JASNE * .075; return koniec(m, bsdf(m, g, k, g.mix(.5, .10, okno), 0.0, .5, em))


def fasada_wiezy(nazwa='fasada wieży'):
    """Wieża z daleka: białe stropy co 14 m, między nimi ciemne szkło, palą się bloki pięter."""
    m, g = nowy(nazwa); uv = _uv(g); u, v = uv.x, uv.y; los = _los(g) * 37.0; plyta = g.max(g.step(10.8, g.fract(v / 14.0) * 14.0), g.pas(u, 63.0, 4.0)); pali, bar, jas = _pala(g, u, v, los, .24); k = g.mix((.022, .042, .056), OKLADZINA, plyta); return koniec(m, bsdf(m, g, k, g.mix(.10, .5, plyta), 0.0, .55, bar * ((1 - plyta) * pali * jas) + k * JASNE * .10))


def szklo_t():
    """Szyba panelu tarasu: ciemna albo zapalona w całości (`jas` egzemplarza), sufit pomieszczenia jaśniejszy niż podłoga."""
    m, g = nowy('szyba tarasu'); jas = g.atrybut('jas', egzemplarz=True).x; p = g.obiekt() * 1000.0; r = g.max(1 - g.step(.05, g.fract(p.x / 5.0)), 1 - g.step(.09, g.fract(p.z / 4.33))); f = g.fract(p.z / 4.33); em = g.mix(CIEPLE, (1.0, .86, .68), g.hash(g.floor(p.z / 13.0), 2.0, 1.0)) * (jas * (1 - r) * (.10 + .34 * f * f) * (.7 + .6 * g.hash(g.floor(p.x / 5.0), g.floor(p.z / 4.33), jas))); return koniec(m, bsdf(m, g, g.mix((.020, .038, .050), RAMA, r), g.mix(.06, .4, r), 0.0, .7, em))


def witryna():
    """Sklepy i lokale przy ulicy: jasne wnętrza w kilku ciepłych barwach, regały i ludzie jako ciemniejsze plamy."""
    m, g = nowy('witryna'); p = g.obiekt() * 1000.0; los = _los(g); s = g.hash(g.floor(p.x / 8.6 + .5), g.floor(p.z / 12.0), los * 31.0); reg = g.step(.52, g.szum(g.vec(p.x * .5, p.z * .7, los * 40.0), 1.0, 2.0)) * g.step(p.z, 8.0); return koniec(m, bsdf(m, g, (.05, .05, .05), .3, 0.0, .4, g.mix(g.vec(*CIEPLE), (1.0, .90, .74), s) * ((.42 + .5 * s) * (1 - reg * .6))))


def kamien():
    """Posadzka placu: jasny kamień w pierścieniach, listwy, chłodne plamy latarni."""
    m, g = nowy('kamień placu'); p = g.swiat() * 1000.0; r = g.sqrt(p.x * p.x + p.z * p.z); f = g.wezel('ShaderNodeMath', operation='ARCTAN2'); g.wloz(f.inputs[0], p.z); g.wloz(f.inputs[1], p.x); a = W(g, f.outputs[0], 'f'); pr = g.floor(r / 54.0); w = a / 6.28319 * g.floor(g.max(pr, 1.0) * 6.0); pole = g.hash(g.floor(w), pr, 3.0); fuga = g.max(1 - g.step(.03, g.fract(r / 54.0)), 1 - g.step(.03, g.fract(w))); s, t = _plyty(g, p.x, p.z, 9.0, 4.5, .25)
    k = g.mix((.36, .355, .34), (.47, .46, .435), pole) * ((1 + (t - .5) * .22) * (1 - s * .25)); k = g.mix(k, (.62, .60, .55), fuga); d = g.sqrt((g.fract(r / 54.0) - .5) * (g.fract(r / 54.0) - .5) + (g.fract(w) - .5) * (g.fract(w) - .5)); return koniec(m, bsdf(m, g, k, .45, 0.0, .45, k * ZIMNE * (g.exp(d * -4.0) * .34 + .11)))


def kopula():
    """Szkło kopuły dworca: ciemne tafle, ciepłe światło hali mocniejsze tam, gdzie patrzy się prosto w szybę."""
    m, g = nowy('kopuła'); uv = _uv(g); u, v = uv.x, uv.y; ram = g.max(1 - g.step(.045, g.fract(u / 13.0)), 1 - g.step(.05, g.fract(v / 9.5))); n = g.abs(g.dot(g.normalna(), g.ku_oku())); los = g.hash(g.floor(u / 13.0), g.floor(v / 9.5), 2.0); em = g.vec(1.0, .66, .36) * ((1 - ram) * (.10 + .62 * n * n * n) * (.75 + .5 * los)); return koniec(m, bsdf(m, g, g.mix((.03, .05, .065), (.66, .64, .60), ram), g.mix(.05, .4, ram), 0.0, .7, em))


def jezdnia(nazwa='jezdnia', barwa=ZIMNE, moc=1.0):
    """Ulica dookoła kwartału (62 m: chodnik, sześć pasów, chodnik) z plamami latarni co 36 m. UV: droga i bok."""
    m, g = nowy(nazwa); uv = _uv(g); u, v = uv.x, uv.y; b = g.abs(v - 31.0); jez = g.step(b, 19.0); pr = g.pas(v - 12.0, 6.3, .5) * g.step(.5, g.fract(u / 18.0)) * jez; s, t = _plyty(g, u, v, 6.0, 3.0, .15); k = g.mix(g.vec(.36, .355, .34) * ((1 + (t - .5) * .3) * (1 - s * .3)), (.055, .057, .062), jez); k = g.mix(k, (.55, .53, .48), pr); d = g.fract(u / 36.0) - .5; pl = g.exp((d * d * 5.0 + (b - 21.0) * (b - 21.0) * .0035) * -1.0); pas_ = g.floor((v - 12.0) / 6.3); aut = jez * g.step(.90, g.hash(g.floor(u / 12.0), pas_, 3.0)) * g.step(g.abs(g.fract((v - 12.0) / 6.3) - .5), .16) * g.step(g.abs(g.fract(u / 12.0) - .5), .2); em = k * g.vec(*barwa) * (pl * 1.5 * moc) + g.vec(*barwa) * ((g.step(g.abs(b - 21.0), .8) * g.step(g.abs(d), .035)) * 7.0 * moc + pl * .030 * moc) + g.mix((1.0, .88, .70), (1.0, .12, .05), g.step(31.0, v)) * (aut * 1.2)
    return koniec(m, bsdf(m, g, k, .7, 0.0, .3, em))


def swiecace(nazwa, barwa, sila): m, g = nowy(nazwa); e = m.node_tree.nodes.new('ShaderNodeEmission'); g.wloz(e.inputs[0], barwa); e.inputs[1].default_value = sila; return koniec(m, e)


def lakier(nazwa, barwa, szorst=.45, metal=0.0, plyta=(12.0, 6.0), kontrast=.25, em=0.0):
    m, g = nowy(nazwa); uv = _uv(g); s, t = _plyty(g, uv.x, uv.y, plyta[0], plyta[1], plyta[1] * .03); s2, t2 = _plyty(g, uv.x, uv.y, plyta[0] * .25, plyta[1] * .5, plyta[1] * .012, .4); k = g.vec(*barwa) * ((1 + (t - .5) * kontrast + (t2 - .5) * kontrast * .5) * (1 - g.max(s * .5, s2 * .25))); return koniec(m, bsdf(m, g, k, szorst, metal, .4, k * JASNE * em if em else None))


def dach_ulic(nazwa, chodnik=(.33, .325, .315), trawa=.35, mocniej=1.0, lampa=ZIMNE):
    """Dach albo grunt kwartału: kratka ulic z `ulice` kwartału (UV w komórkach po 26 m, w alfie barwy szerokość oczka), chodniki, trawniki, latarnie."""
    m, g = nowy(nazwa); uv = W(g, g.wezel('ShaderNodeUVMap', uv_map='ulice').outputs[0], 'v'); u, v = uv.x, uv.y; co = g.atrybut('co').x; fu, fv = g.fract(u / co) * co, g.fract(v / co) * co; ul = g.max(g.step(fu, 1.0), g.step(fv, 1.0)); os = g.min(g.abs(fu - .5) + g.step(1.0, fu) * 9, g.abs(fv - .5) + g.step(1.0, fv) * 9)
    p = g.swiat() * 1000.0; s, t = _plyty(g, u * 26, v * 26, 13.0, 13.0, .5); sz = g.szum(g.vec(u, v, 1.0), .35, 3.0); zie = g.smooth(.62 - trawa * .5, .66 - trawa * .5, sz) * (1 - ul); jezdnia = ul * g.step(os, .30); linia = ul * g.step(os, .012) * g.step(.45, g.fract((u + v) * 3.0))
    k = g.vec(*chodnik) * ((1 + (t - .5) * .25) * (1 - s * .35)); k = g.mix(k, g.mix((.040, .085, .026), (.075, .115, .040), g.szum(g.vec(u, v, 2.0), 3.0, 3.0)), zie); k = g.mix(k, (.050, .052, .058), jezdnia); k = g.mix(k, (.55, .53, .48), linia)
    lam = g.smooth(.55, .0, os * ul + (1 - ul) * 9) * (.55 + .45 * g.pas((u + v) * 26, 30.0, 14.0)); plac = (1 - ul) * (1 - zie); em = k * lampa * ((lam * 1.8 + plac * .07 + zie * .02) * mocniej) + g.vec(*lampa) * (lam * .030 * mocniej); void = p; return koniec(m, bsdf(m, g, k, .8, 0.0, .25, em))


def zielen(nazwa='park', woda=False):
    m, g = nowy(nazwa); p = g.swiat() * 1000.0; q = g.vec(p.x, p.z, 0.0); a, b, c = g.szum(q, .0016, 4.0), g.szum(q, .011, 4.0), g.szum(q, .07, 3.0); las = g.smooth(.47, .56, a * .6 + b * .4); k = g.mix(g.mix((.050, .095, .028), (.10, .125, .045), c), g.mix((.012, .030, .012), (.030, .055, .020), c), las); sc = g.abs(g.szum(q, .0021, 2.0) - .5); al = g.smooth(.012, .006, sc) * (1 - las * .6); al2 = g.smooth(.008, .004, g.abs(g.szum(q + g.vec(900.0, 400.0, 0.0), .0035, 1.0) - .5)); dr = g.max(al, al2); k = g.mix(k, (.36, .33, .28), dr); em = k * CIEPLE * (dr * .55 + .02); return koniec(m, bsdf(m, g, k, .9, 0.0, .15, em))


def pola():
    """Skraj miasta: pola i sady w pasach, polne drogi, tu i ówdzie światło przy gospodarstwie."""
    m, g = nowy('pola'); uv = W(g, g.wezel('ShaderNodeUVMap', uv_map='ulice').outputs[0], 'v'); u, v = uv.x, uv.y; pu, pv = g.floor(u / 16.0), g.floor(v / 9.0); los = g.hash(pu, pv, 3.0); rz = g.pas(u + los * 40.0, .9, .3) * g.step(.5, los); s = g.szum(g.vec(u, v, 0.0), .4, 4.0); k = g.mix(g.mix((.050, .085, .028), (.125, .120, .050), g.step(.45, los)), (.095, .070, .042), g.step(.80, los)) * (.75 + s * .5) * (1 - rz * .45); dr = g.max(g.pas(u, 16.0, .35), g.pas(v, 9.0, .35)); k = g.mix(k, (.22, .20, .17), dr); lam = g.step(.90, g.hash(pu, pv, 8.0)) * g.exp((g.abs(g.fract(u / 16.0) - .5) * 16.0 + g.abs(g.fract(v / 9.0) - .5) * 9.0) * -1.1); return koniec(m, bsdf(m, g, k, .9, 0.0, .15, k * CIEPLE * (lam * 5.0) + g.vec(1.0, .64, .32) * (lam * .25)))


def woda():
    m, g = nowy('woda'); p = g.swiat() * 1000.0; q = g.vec(p.x, p.z, 0.0); t = m.node_tree; b = t.nodes.new('ShaderNodeBump'); g.wloz(b.inputs['Height'], g.szum(q, .05, 5.0)); b.inputs['Strength'].default_value = .25; b.inputs['Distance'].default_value = .0006; w = bsdf(m, g, (.006, .030, .040), .05, 0.0, .7); t.links.new(b.outputs[0], w.inputs['Normal']); return koniec(m, w)


def teren():
    """Ląd z barwą z gry (okna z kernela). `m`: x — grunt miasta 0/1, y — ściana wykopu kolei 0/1, z — aleja, ulica albo zaułek."""
    m, g = nowy('teren'); C, a = g.barwa('C'); M = g.atrybut('m'); p = g.swiat() * 1000.0; uv = W(g, g.wezel('ShaderNodeUVMap', uv_map='U').outputs[0], 'v') * 1000.0; q = g.vec(uv.x, uv.y, 0.0); s1, s2 = g.szum(q, .004, 5.0, .6), g.szum(q, .03, 4.0); k = C * (.62 + s1 * .5 + s2 * .28)
    # dno doków: pola po 300 m, białe i żółte znaki stanowisk, lampy na skrzyżowaniach pól
    s3, t3 = _plyty(g, uv.x, uv.y, 310.0, 155.0, 7.0); s4, t4 = _plyty(g, uv.x, uv.y, 62.0, 31.0, 1.6, .3); dno = g.vec(.175, .180, .190) * ((1 + (t3 - .5) * .55 + (t4 - .5) * .30) * (1 - g.max(s3 * .6, s4 * .35))); znak = g.pas(uv.x, 620.0, 7.0) * g.step(.35, g.fract(uv.y / 90.0)); lam = g.exp(g.sqrt((g.fract(uv.x / 310.0) - .5) * (g.fract(uv.x / 310.0) - .5) + (g.fract(uv.y / 310.0) - .5) * (g.fract(uv.y / 310.0) - .5)) * -7.0)
    # ulice miasta na gruncie: ciemna nawierzchnia, pasy ruchu, trawniki środkiem, latarnie przy ścianach
    zie = g.smooth(.50, .56, g.szum(q, .0045, 3.0)); mk = g.mix((.060, .062, .068), g.mix((.030, .060, .020), (.060, .085, .032), s2), zie); s, t = _plyty(g, uv.x, uv.y, 60.0, 60.0, 2.0); mk = mk * ((1 + (t - .5) * .3) * (1 - s * .3)); k = g.mix(g.mix(k, mk, M.x), g.mix(dno, (.55, .42, .16), znak), M.z)
    h = a * 1000.0; taras = g.pas(h, 70.0, 5.0); skala = g.vec(.21, .205, .195) * (.7 + s1 * .6); k = g.mix(k, g.mix(skala, (.56, .54, .50), taras), M.y); em = k * ZIMNE * (M.x * (.05 + .34 * (1 - zie)) * (1 - M.z)) + k * ZIMNE * (.10 + .16 * s1) * M.z
    return koniec(m, bsdf(m, g, k, .9, 0.0, .15, em))


def niebo_miasta(kol):
    """Kamera widzi gwiazdy, a scenę oświetla dzienna strona Ziemi: krąg o promieniu 71,5° nad głową, w ilości policzonej wzorem gry."""
    import niebo
    niebo.gwiazdy(); w = bpy.context.scene.world; t = w.node_tree; g = Graf(t); bg = t.nodes['Background']; gw = bg.inputs[0].links[0].from_socket; lp = g.wezel('ShaderNodeLightPath'); kam = W(g, lp.outputs['Is Camera Ray'], 'f'); d = W(g, g.wezel('ShaderNodeTexCoord').outputs['Generated'], 'v'); kr = g.smooth(.300, .335, d.y * -1.0)
    g.wloz(bg.inputs[0], g.mix(g.vec(*ZIEMIA_L) * kr, W(g, gw, 'v'), kam)); w.cycles.sampling_method = 'AUTOMATIC'
