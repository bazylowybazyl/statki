# MATERIAŁY BAZY TORU 21: wzory z TSL gry przeniesione na węzły Cycles.
# W grze materiały ringu liczą światło same (bez świateł sceny); tu barwa, okna, oprawy i kody alfy są te same, a słońce,
# cień i zasłonięcie liczy Cycles. Plamy lamp (wzory położenia z gry) dochodzą jako emisja: bez szumu od tysięcy
# drobnych lamp i w tych samych miejscach co w grze.
# Kody alfy barwy wierzchołka (kontrakt): 0 metal / ceramika, 0,06 posadzka, 0,11 żółć przemysłowa, 0,17 mosiądz, 0,23 blacha
# perforowana, 0,35 fasada z oknami, 0,47 szkło oranżerii, 0,61 ciepłe kabiny, 0,81 ciepła listwa, 0,85 oprawy,
# 0,89 godło i litery, 0,925 plazma, 1,0 cyjan. Powyżej 0,55 świeci. Budowle ringu (`r01-technika.py`) mają jeszcze trzy kody:
# 0,26 pas sterowni, 0,41 ściana techniczna, 0,44 witryna. Witryna niesie w barwie wymiary pola, nie kolor, więc dostaje tu średnią.
import math
import bpy
from wezly import Graf, W

CIEPLY = (1.0, .476, .152)
PROMIEN = 6025000.0
KROK = 37856191.47575701 / 20009                     # przęsło [m]
SLONCE_MOC = 0.80                                    # biel prosto w Słońce → tyle jasności (gra: 0,42–0,86 zależnie od materiału)


def obraz(nazwa, plik, barwa=False):
    im = bpy.data.images.get(nazwa)
    if not im:
        im = bpy.data.images.load(str(plik)); im.name = nazwa
        im.colorspace_settings.name = 'sRGB' if barwa else 'Non-Color'
        im.alpha_mode = 'CHANNEL_PACKED'
    return im


# ── Wycięcia: prostopadłościany w osiach ringu (X wzdłuż łuku, Y od osi kanału, Z), z dnem i stropem liniowo po X ──
def grupa_wyciec():
    g = bpy.data.node_groups.get('TOR21 Wycięcie')
    if not g:
        g = bpy.data.node_groups.new('TOR21 Wycięcie', 'ShaderNodeTree')
        g.interface.new_socket('Usuń', in_out='OUTPUT', socket_type='NodeSocketFloat')
        g['pudla'] = '[]'
        przebuduj_wyciecia(g, [])
    return g


def przebuduj_wyciecia(gr, pudla):
    gr.nodes.clear()
    wyj = gr.nodes.new('NodeGroupOutput')
    if not pudla:
        wyj.inputs[0].default_value = 0.0
        return
    g = Graf(gr)
    p = g.swiat()
    x, z = p.x, p.z
    y = p.y + x * x * (0.5 / PROMIEN)
    wynik = None
    for x0, x1, y0, y1, za0, zb0, za1, zb1 in pudla:
        t = (x - x0) / max(1.0, x1 - x0)
        dol, gora = za0 + t * (za1 - za0), zb0 + t * (zb1 - zb0)
        w = g.step(x0, x) * g.step(x, x1) * g.step(y0, y) * g.step(y, y1) * g.step(dol, z) * g.step(z, gora)
        wynik = w if wynik is None else g.max(wynik, w)
    g.wloz(wyj.inputs[0], wynik)


def grupa_lamp():
    """Dwa szeregi opraw na krawędziach kanału, światło dna i półek: `oswietlenieTrasy` z src/3d/swiatloKanalu.js."""
    gr = bpy.data.node_groups.get('TOR21 Lampy kanału')
    if gr:
        return gr
    gr = bpy.data.node_groups.new('TOR21 Lampy kanału', 'ShaderNodeTree')
    gr.interface.new_socket('Światło', in_out='OUTPUT', socket_type='NodeSocketVector')
    g = Graf(gr)
    faza0 = gr.nodes.new('ShaderNodeValue'); faza0.name = faza0.label = 'Początek [m]'
    p, n = g.swiat(), g.normalna()
    x, z = p.x, p.z
    bok = p.y + x * x * (0.5 / PROMIEN)
    faza = (x + W(g, faza0.outputs[0], 'f')) * (2 * math.pi / (KROK / 2))
    t = 0.5 - g.cos(faza) * 0.5
    ab = g.abs(bok)
    brzeg = ab - 1540.0
    pas = 1 - g.smooth(-90, 215, brzeg)
    krawedz = 1 - g.smooth(50, 885, g.abs(brzeg))
    oprawa = t * t
    spadek = lambda a, b: 1.0 / (a * a + b * b + 1.0)
    chlodne = spadek(brzeg / 259, (z + 630) / 387) * oprawa
    cieple = spadek(brzeg / 420, (z + 1720) / 405) * t
    pasma = (chlodne * 1.34 + .034) * (.117, .58, 1.0) + (cieple * 1.68 + .037) * (1.0, .474, .154)
    # Poziome półki kanału biorą w Cycles pełne Słońce i światło odbite od ścian; razem z oprawami były prawie białe.
    pasma = pasma * (1 - g.smooth(.6, .95, n.z) * .62)
    pod = 1 - g.smooth(-2020, -1170, z)
    wiazka = krawedz * .89 * (1 - g.smooth(580, 1360, z))
    dno = (oprawa * .45 + .052) * pas * g.mix(.67, .31, pod) * g.max(0.0, n.z) * (.43, .67, 1.0)
    okna = spadek((bok + 4660) / 540, (z - 95) / 490)
    mostki = spadek((bok + 3700) / 480, (z - 1690) / 340)
    taras = spadek((bok - 3850) / 1230, (z + 540) / 370)
    zlote = ((okna + mostki) * .53 + taras * .227) * (oprawa * .85 + .15) * (1.0, .494, .17)
    zasieg = (1 - g.smooth(2550, 4100, g.abs(z))) * (1 - g.smooth(4900, 6150, ab))
    g.wloz(gr.nodes.new('NodeGroupOutput').inputs[0], (pasma * wiazka * (.82, .84, .95) + dno * 3.0 + zlote) * zasieg)
    return gr


CIETE = [False]                                      # wariant materiału budowany w tej chwili (patrz `ciety`)


def ciety(fabryka, *a, **k):
    """Ten sam materiał w wariancie z wycięciami. Osobny, bo przezroczystość spowalnia każdy promień cienia."""
    CIETE[0] = True
    try:
        return fabryka(*a, **k)
    finally:
        CIETE[0] = False


def material(nazwa):
    """Nowy materiał i jego graf; drugi raz — ten sam obiekt i None."""
    if CIETE[0]:
        nazwa += ' [cięty]'
    m = bpy.data.materials.get(nazwa)
    if m and m.get('tor21'):
        return m, None
    m = m or bpy.data.materials.new(nazwa)
    m['tor21'] = True
    m.node_tree.nodes.clear()
    m.cycles.emission_sampling = 'NONE'              # tysiące świecących instancji: światło daje emisja wzorów, nie próbkowanie lamp
    return m, Graf(m.node_tree)


def zakoncz(m, g, barwa, emisja=None, szorst=.5, metal=0.0, odbicie=.35, przezr=None):
    t = m.node_tree
    b = t.nodes.new('ShaderNodeBsdfPrincipled')
    g.wloz(b.inputs['Base Color'], barwa)
    g.wloz(b.inputs['Roughness'], szorst)
    g.wloz(b.inputs['Metallic'], metal)
    g.wloz(b.inputs['Specular IOR Level'], odbicie)
    if emisja is not None:
        g.wloz(b.inputs['Emission Color'], emisja)
        b.inputs['Emission Strength'].default_value = 1.0
    wynik = b.outputs[0]
    dziura = None
    if CIETE[0]:
        n = t.nodes.new('ShaderNodeGroup'); n.node_tree = grupa_wyciec()
        dziura = W(g, n.outputs[0], 'f')
    if przezr is not None:
        dziura = przezr if dziura is None else g.max(dziura, przezr)
    if dziura is not None:
        mx, tr = t.nodes.new('ShaderNodeMixShader'), t.nodes.new('ShaderNodeBsdfTransparent')
        g.wloz(mx.inputs[0], dziura)
        t.links.new(wynik, mx.inputs[1]); t.links.new(tr.outputs[0], mx.inputs[2])
        wynik = mx.outputs[0]
    t.links.new(wynik, t.nodes.new('ShaderNodeOutputMaterial').inputs['Surface'])
    return m


def _lampy(g):
    n = g.t.nodes.new('ShaderNodeGroup'); n.node_tree = grupa_lamp()
    return W(g, n.outputs[0], 'v')


def _rzut(g, p, n):
    """Współrzędne arkusza w metrach z płaszczyzny najbliższej normalnej (jak `uv` w materiałach gry)."""
    a = g.abs(n)
    bok = g.mix(g.vec(p.x, p.z), g.vec(p.y, p.z), g.step(a.y, a.x))
    return g.mix(bok, g.vec(p.x, p.y), g.step(g.max(a.x, a.y), a.z))


def _biura(g, p, n, tex, wypelnienie):
    """Okna biur Terra Novy (`biuraTN`): komórka 4,5 × 3,5 m, tekstura 128 × 128 lokali. → (barwa szkła, emisja wnętrz)."""
    l = g.max(.001, g.sqrt(n.x * n.x + n.y * n.y))
    u = (n.y * p.x - n.x * p.y) / l + g.dot(n, p) * .73
    rgb, rama = g.tekstura(tex, g.vec(u / 576.0, p.z / 448.0))
    pion = 1 - g.smooth(.35, .76, g.abs(n.z))
    return (.018, .034, .042), rgb * rama * pion + (.006, .017, .022)


def przesla(kat, lampy_miejscowe=True, nazwa='TN Przęsła', lampy_kanalu=True):
    """Metal i ceramika przęseł, portów, bram i statków: `materialTarasow` (src/3d/ringStocznia/przesla21.js)."""
    m, g = material(nazwa)
    if g is None:
        return m
    rgb, kod = g.barwa('Color')
    witryna = g.rowne(kod, .44, .012)
    rgb = g.mix(rgb, (.30, .25, .18), witryna)
    p, n = g.obiekt(), g.normalna_lok()
    x, y, z = p.x, p.y, p.z
    blacha = g.tekstura(obraz('blacha', kat / 'blacha.png'), _rzut(g, p, n) / 412.0)[0].x
    ark = blacha * .83 + .52
    bialy_metal = rgb * ark
    lampy, korekta = (0.0, 0.0, 0.0), 1.0
    if lampy_miejscowe:
        ax = g.abs(x)
        cieple = 1 - g.smooth(0, 360, g.abs(z + 768))
        wneka = 1 - g.smooth(0, 202, g.abs(z + 1410))
        posadzka = g.step(y, -1660.0) * g.smooth(-464, -418, z)
        ly = g.cos(x * (math.pi / 236.5)) * 18 + g.sin(x * (3 * math.pi / 473)) * 6 - 1754
        ox = (g.fract((x + 920) / 59.125 + .5) - .5) * 59.125
        oy = y - ly + 8.5
        klosz = 1.0 / ((ox * ox + oy * oy) * .016 + 1)
        park = posadzka * (klosz * 1.33 + .059)
        podpory = g.step(-1683.0, y) * g.step(y, -1090.0) * g.step(z, -508.0)
        nisza = g.smooth(-1516, -1218, y) * .78 + .208
        skraj = g.mix(1.0, nisza, podpory)
        rz = z + 1360
        blask = podpory / (x * x * .000033 + rz * rz * .000017 + 1)
        a, b = x * .011, (z + 775) * .008
        zrodlo = podpory / (a * a + b * b + 1)
        nad_doki = g.step(1850.0, y) * g.step(y, 7820.0) * g.step(-867.0, z)
        pasy = g.abs(ax - 505) * .0057
        luk = (g.fract(y / 836.0) - .5) * 2.4
        reflektor = nad_doki / (pasy * pasy + luk * luk + 1)
        koryto = g.step(z, -2530.0) * g.smooth(-2740, -2690, z)
        lampy = ((cieple * .085 + wneka * .080) * skraj + park) * (1.0, .474, .183) \
            + blask * (.95, .47, .17) + zrodlo * (.030, .307, .461) + reflektor * (.69, .442, .215)
        korekta = (1 - posadzka * .67) * (1 - koryto * .61) * g.mix(1.0, .61 + skraj * .32, podpory)
    swiatlo = g.vec(.021, .021, .021) + lampy
    if lampy_kanalu:
        swiatlo = swiatlo + _lampy(g) * korekta
    swieci = g.step(.55, kod)
    moc = g.mix(.64, 1.89, g.step(.77, kod)) + g.step(.98, kod) * 1.05
    fas = g.rowne(kod, .35, .03)
    oranz = g.rowne(kod, .47, .026)
    szyba, wnetrza = _biura(g, p, n, obraz('biura', kat / 'biura.png'), .1)
    emisja = g.mix(g.mix(bialy_metal * swiatlo + (.078, .05, .026) * witryna, wnetrza, fas), (.157 * .55, .088 * .55, .035 * .55), oranz)
    emisja = g.mix(emisja, rgb * moc, swieci)
    barwa = g.mix(g.mix(g.mix(bialy_metal * korekta * 1.07, szyba, fas), (.05, .04, .025), oranz), (0.0, 0.0, 0.0), swieci)
    gladko = g.max(fas, oranz)
    return zakoncz(m, g, barwa, emisja, szorst=g.mix(.52, .16, gladko), metal=0.0, odbicie=g.mix(.32, .8, gladko))


def koncepcyjny(kat):
    """Ten sam słownik kodów alfy dla części koncepcji, bez lamp zapisanych w układzie kanału miasta. Części świecące
    naprawdę oświetlają otoczenie (w mieście światło lamp jest policzone wzorem)."""
    m = przesla(kat, lampy_miejscowe=False, nazwa='TN Koncepcja', lampy_kanalu=False)
    m.cycles.emission_sampling = 'AUTO'
    return m


# ── Przezroczyste szkło gry ──
# Liczby z `src/3d/szklo/rodzaje.js`: odcień (ile przechodzi na kanał), przydymienie, siła i sufit odbicia, chropowatość.
# Kod alfy rozpoznaje szybę na siatce (`baza._szyby`); wszystkie leżą przy 0,47, więc tam, gdzie szkła nie ma (dalekie poziomy),
# szyba wygląda jak dawne malowane szkło oranżerii.
SZKLA = {
    'szyba': (.471, dict(odcien=(.90, .955, .970), przydymienie=.05, sila=1.15, sufit=.38, chropowatosc=.05)),
    'szyba_b': (.472, dict(odcien=(.79, .82, .87), przydymienie=.10, sila=1.0, sufit=.42, chropowatosc=.05)),
    'szyba_c': (.473, dict(odcien=(.62, .73, .78), przydymienie=.30, sila=1.0, sufit=.48, chropowatosc=.06)),
    'galeria': (.474, dict(odcien=(.88, .95, .94), przydymienie=.05, sila=1.7, sufit=.46, chropowatosc=.045)),
}


def szklo(rodzaj='szyba'):
    """Szyba jak w grze (`src/3d/szklo/szkloTSL.js`): jeden arkusz bez grubości, tło pod nią ostre i przygaszone tak samo we
    wszystkich barwach, odbicie rosnące pod ostrym kątem do sufitu rodzaju, cienka warstwa własnego odcienia, bez cienia.
    Odbicie otoczenia i Słońca liczy Cycles; niebo gry (pas Drogi Mlecznej, w scenie go nie ma) dochodzi wzorem."""
    m, g = material('TN • ' + rodzaj)
    if g is None: return m
    q = SZKLA[rodzaj][1]; m['szklo'] = rodzaj; t = m.node_tree; n0 = 1.36; f0 = ((n0 - 1) / (n0 + 1)) ** 2
    n, V = g.normalna(), g.ku_oku()
    nv = g.clamp(g.abs(g.dot(n, V)))                                        # obie strony arkusza tak samo
    f1 = g.pow(1 - nv, 5.0) * (1 - f0) + f0
    F = g.min(f1 * 2.0 / (f1 + 1) * q['sila'], min(q['sufit'], .9))
    cos_t = g.sqrt(1 - (1 - nv * nv) / (n0 * n0))
    kan = [g.pow(max(.02, c * (1 - q['przydymienie'])), 1.0 / cos_t) for c in q['odcien']]
    jasno = kan[0] * .2126 + kan[1] * .7152 + kan[2] * .0722
    R = g.norm(n * (g.dot(n, V) * 2.0) - V)
    pas = g.dot(R, (.36, .48, .80)); gora = R.z * .5 + .5
    niebo = (.010, .017, .034) + (.050, .070, .112) * (gora * gora) + (.085, .092, .118) * g.exp(pas * pas * -9.0)
    przez = t.nodes.new('ShaderNodeBsdfTransparent'); g.wloz(przez.inputs[0], g.vec(jasno, jasno, jasno))
    odb = t.nodes.new('ShaderNodeBsdfGlossy'); g.wloz(odb.inputs['Roughness'], q['chropowatosc']); odb.inputs['Color'].default_value = (1, 1, 1, 1)
    mix = t.nodes.new('ShaderNodeMixShader'); g.wloz(mix.inputs[0], F); t.links.new(przez.outputs[0], mix.inputs[1]); t.links.new(odb.outputs[0], mix.inputs[2])
    emi = t.nodes.new('ShaderNodeEmission'); g.wloz(emi.inputs[0], niebo * (F * 1.5) + g.vec(*kan) * ((1 - jasno) * .030)); ad = t.nodes.new('ShaderNodeAddShader')
    t.links.new(mix.outputs[0], ad.inputs[0]); t.links.new(emi.outputs[0], ad.inputs[1])
    # Dla cieni i światła rozproszonego szyby nie ma: wnętrze jest oświetlone tak, jakby stało na dworze.
    lp = g.wezel('ShaderNodeLightPath'); czysta = t.nodes.new('ShaderNodeBsdfTransparent'); wyb = t.nodes.new('ShaderNodeMixShader')
    g.wloz(wyb.inputs[0], g.max(W(g, lp.outputs['Is Shadow Ray'], 'f'), W(g, lp.outputs['Is Diffuse Ray'], 'f')))
    t.links.new(ad.outputs[0], wyb.inputs[1]); t.links.new(czysta.outputs[0], wyb.inputs[2])
    t.links.new(wyb.outputs[0], t.nodes.new('ShaderNodeOutputMaterial').inputs['Surface'])
    return m


def statki(kat):
    return przesla(kat, lampy_miejscowe=False, nazwa='TN Statki ruchu')


def wieze(kat):
    """Wieże, pałace, pierzeje, ogrody, Korona: gałąź „duzy” z `materialMetropolii`."""
    m, g = material('TN Budynki z Blendera')
    if g is None:
        return m
    rgb, kod = g.barwa('Color')
    p, n = g.obiekt(), g.normalna_lok()
    x, y, z = p.x, p.y, p.z
    inst = g.atrybut('dane', egzemplarz=True)                           # x: v (−1 ogród / peron, −2 pociąg)
    peron = g.step(-1.5, inst.x) * g.step(inst.x, -.5)
    kolej = g.step(inst.x, -1.5)
    blacha = g.tekstura(obraz('blacha', kat / 'blacha.png'), _rzut(g, p, n) / 382.0)[0].x
    k = rgb * (blacha * .68 + .62)
    lampa = (g.fract((x + 202) / 23.65 + .5) - .5) * 19
    ky = (y - 78) * .61
    odblask = 1.0 / ((lampa * lampa + ky * ky) * .054 + 1)
    klosz = g.smooth(1, 12, z) * (1 - g.smooth(23, 51, z))
    dachem = klosz * (g.smooth(-29, 46, y) * .69 + .5) * (odblask * .83 + .43)
    lampy = peron * (dachem * .61 + (1 - g.smooth(8.6, 11.4, z)) * .15 + .073)
    swiatlo = (lampy * .82) * (1.0, .51, .167) + kolej * (.45, .31, .2) + (.022, .024, .029)
    fas, oranz, swieci = g.rowne(kod, .35, .03), g.rowne(kod, .47, .026), g.step(.55, kod)
    dach = g.smooth(.72, .96, n.z)
    szyba, wnetrza = _biura(g, p, n, obraz('biura', kat / 'biura.png'), .22)
    parter = peron * (1 - g.smooth(13, 17, z))
    rama = g.max(g.pas(x, 2.38, .137), g.pas(z - 1.34, 4.39, .24))
    poziom = g.fract((z - 1.48) / 4.31)
    sklep = (g.smooth(.03, .93, poziom) * .401 + .116 + g.pas(z, 1.93, .16) * g.pas(x, 7.3, 4.78) * .31
             + g.pas(x, 11.31, 7.14) * g.pas(z - .32, 4.2, .72) * .79) * (1 - rama * .86) * parter
    wnetrza = wnetrza + sklep * (1.0, .437, .116)
    ogrod = g.tekstura(obraz('blacha', kat / 'blacha.png'), g.vec(x, y + z * .82) * .028)[0].x
    rach = g.abs(g.fract(x * .013) - .5)
    la = g.smooth(.22, .49, rach) * g.smooth(.34, .59, ogrod)
    okap = (1 - g.smooth(.3, .98, g.abs(n.z))) * .89 + .11
    oranzeria = (la * .81 + ogrod * .26 + .074) * okap * (1.02, .475, .13) + ogrod * (.076, .056, .028)
    zebra = g.max(g.pas(z, 5.75, .28), g.pas(x, 20.23, .62)) * .69
    e = g.mix(k * swiatlo, g.mix(wnetrza, (.004, .003, .002), dach), fas)
    e = g.mix(e, g.mix(oranzeria, (.01, .008, .004), zebra), oranz)
    e = g.mix(e, rgb * (g.mix(.55, 1.57, g.step(.77, kod)) + g.step(.98, kod) * 1.09), swieci)
    b = g.mix(k * .84, g.mix(szyba, (.156, .124, .091), dach), fas)
    b = g.mix(b, g.mix((.017, .056, .075), (.049, .04, .019), zebra), oranz)
    b = g.mix(b, (0.0, 0.0, 0.0), swieci)
    gladko = g.max(fas * (1 - dach), oranz)
    return zakoncz(m, g, b, e, szorst=g.mix(.5, .14, gladko), odbicie=g.mix(.35, .8, gladko))


def domy(kat):
    """Domy TN2: atlas modeli i rysunek elewacji w metrach (`fasada` z src/3d/haloRing/terraNova/elewacja.js), skrócony
    o wnętrza pokojów, rolety i meble (poniżej piksela z kamery gry)."""
    m, g = material('TN Domy TN2')
    if g is None:
        return m
    p, n = g.obiekt(), g.normalna_lok()
    x, y, z = p.x, p.y, p.z
    dane = g.atrybut('dane', egzemplarz=True)                           # x: ziarno 0–1, y: parter usługowy, z: wysokość
    ziarno, handel0, wys = dane.x, dane.y, dane.z
    uv = g.wezel('ShaderNodeUVMap')
    tex, okna = g.tekstura(obraz('atlas-domow', kat / 'atlas-domow.png', True), W(g, uv.outputs[0], 'v'))
    alb = tex * (ziarno * .22 + .86)
    ton = g.fract(ziarno * 5.83)
    obrobka = g.mix((.38, .44, .5), (.64, .47, .28), g.smooth(.64, .97, ton))
    # ściana
    u = n.x * y - n.y * x
    mu, mv = u / 4.5, z / 3.5
    fu, fv, cu, cv = g.fract(mu), g.fract(mv), g.floor(mu), g.floor(mv)
    los, los2 = g.hash(cu, cv, ziarno * 171), g.hash(cu + 17, cv, ziarno * 171 + 5)
    wejscie = 1 - g.smooth(3.2, 4.1, z)
    handel = handel0 * (1 - g.smooth(4, 15, z))
    ciag = g.smooth(.07, .32, okna)
    hala = g.smooth(.62, .83, ziarno)
    rygiel = g.dwa('LESS_THAN', .5 - g.abs(fv - .5), (.223 - hala * .11 - wejscie * .067) * .5)
    filar = g.dwa('LESS_THAN', .5 - g.abs(fu - .5), (.107 - ton * .081) * .5)
    okno = 1 - g.max(rygiel, filar)
    szklo = ciag * okno
    lum = g.smooth(.12, .55, tex.y) * .7 + .28
    plyty = g.mix(obrobka * lum, tex, .26)
    sciana = g.mix(plyty, obrobka * .86, ciag)
    witra = g.mix((.01, .033, .071), (.054, .141, .149), ton) * (los * .48 + .7)
    sciana = g.mix(sciana, witra, szklo) * (g.smooth(.05, 9.5, z) * .43 + .57)
    prog = ziarno * .29 + .071 + handel * .45 + wejscie * .12
    zar = g.mix((1.0, .459, .154), (.45, .79, 1.0), g.smooth(.49, .94, los2 * .74 + ziarno * .48))
    swieci = g.dwa('LESS_THAN', los, prog)
    lampa = zar * (swieci * (los2 * .7 + .55) * .56)
    niebo = g.mix((.036, .066, .1), (.06, .073, .07), g.smooth(.42, .74, ziarno))
    e_sciana = (lampa + niebo) * szklo
    # dach
    trawa = g.smooth(.012, .066, tex.y - g.max(tex.x, tex.z))
    ton_dachu = g.mix((.45, .5, .55), (.66, .6, .5), ton)
    q = g.vec(x / 2.4, y / 1.6)
    plyta = g.hash(g.floor(q) + 7.0)
    kamien = g.mix(alb, ton_dachu, g.smooth(.26, .58, tex.x) * .54) * (plyta * .19 + .86)
    blok = q / 4.0
    fr = g.abs(g.fract(blok) - .5)
    panel = g.step(.84, g.hash(g.floor(blok) + ziarno * 311)) * (1 - g.step(.36, g.max(fr.x, fr.y))) \
        * g.smooth(.28, .42, tex.x) * g.step(wys - 9, z)
    dach = g.mix(g.mix(kamien, (.022, .071, .127), panel), tex * (.68, .72, .58), trawa)
    na_dachu = g.step(.68, n.z)
    ton_e = g.mix((.34, .36, .38), (.69, .634, .56), g.fract(ziarno * 1024 * .021))
    pietro = g.smooth(1, 11, z) * (1 - g.smooth(4, 17, z))
    styk = g.smooth(0, 28, z) * .66 + .34
    barwa = g.mix(sciana, dach, na_dachu) * ton_e * styk
    emisja = (e_sciana * (1.17, .943, .69) + (pietro + .52) * .7 * (.044, .018, .006)) * (1 - na_dachu)
    gl = szklo * (1 - na_dachu)
    return zakoncz(m, g, barwa * 1.02, emisja + barwa * (.075, .085, .095), szorst=g.mix(.6, .2, gl), odbicie=g.mix(.25, .7, gl))


def nawierzchnia(kat, od, do):
    """Taras miasta: płyty, zieleń, gzymsy, strop i pancerz (`materialDzielnicy`, src/3d/ringStocznia/nawierzchnia21.js)."""
    m, g = material('TN Nawierzchnia tarasu')
    if g is None:
        return m
    a, w = g.barwa('ulice')                                             # x: s [m], y: t [m], z: rodzaj, alfa: w
    s, t, k = a.x, a.y, a.z
    gora = g.step(6.5, k) * g.step(k, 7.5)
    uv = g.mix(g.vec(s / 36864.0, t / 18432.0), g.vec(s / 36864.0 + .29, w * .47 + .044), gora)
    mapa, wys = g.tekstura(obraz('mapa-miasta', kat / 'mapa-miasta.png'), uv)
    R, G_, B = mapa.x, mapa.y, mapa.z
    miara = g.vec(s, g.mix(t, w * 11236, gora))
    q = miara / (5.7, 2.85, 1.0)
    rozeta = (g.hash(g.floor(q)) - .5) * .24
    fuga = g.max(g.pas(miara.x, 5.7, .075), g.pas(miara.y, 2.85, .074)) * .44 \
        + g.max(g.pas(miara.x, 39.9, .26), g.pas(miara.y, 39.9, .25)) * .22
    pod_domem = g.step(.02, wys)
    # Poza zasięgiem modeli (dalej niż dane bazy) dachy i place z mapy planu, jak daleka panorama w grze.
    px = g.swiat().x
    dal = 1 - g.smooth(od - 1500, od, px) * (1 - g.smooth(do, do + 1500, px)) if do > od else 1.0
    zielen = g.smooth(.15, .83, G_)
    siec = (R * (1 - pod_domem * .46) + pod_domem * .056) * (1 - fuga + rozeta) * (.817, .794, .742)
    blisko = g.mix(siec, (.033, .095, .044), zielen) * (1 - g.smooth(.015, .23, wys) * .5)
    hx = wys * 255
    budynek = hx * (2 / 3) + g.max(0.0, hx - 180) * (7.6 - 2 / 3)
    daleko = g.mix(g.mix((R + .16) * (.817, .794, .742), (R * .9 + .55) * (.2, .182, .152), g.smooth(4, 24, budynek)),
                   (.03, .086, .04), zielen)
    # Ton zmierzony na czolo_orbita: domy bliżej zacieniają się nawzajem i świecą oknami, płaska mapa była od nich chłodniejsza.
    teren = g.mix(blisko, daleko * (.96, .78, .64), dal)
    e_teren = B * g.mix(g.mix(.72, .119, g.step(.058, wys)), .3, dal) * .79
    # rodzaje pasów
    d = g.abs(g.fract(s / 473 + .5) - .5) * 473
    xo = g.abs(g.fract(s / 27.8 + .5) - .5) * 27.8
    spoina = g.dwa('LESS_THAN', d, 3.2)
    okna = g.smooth(.04, .19, w) * (1 - g.smooth(.76, .94, w)) * g.smooth(.67, 2.7, xo) * (1 - spoina)
    pas = (.15, .128, .10)
    panel = (.93 - spoina * .61) * (.49, .456, .366)
    brzeg = g.abs(w - .5)
    spacer = g.smooth(.441, .462, brzeg)
    tor = g.abs(brzeg - .461)
    podz = g.fract(w * 6)
    opr6 = g.smooth(48, 55, d) * (1 - g.smooth(108, 118, d)) * (1 - g.smooth(.054, .115, g.abs(podz - .5)))
    ruszt = g.step(.93, podz) * .17 + spoina * .29
    rytm = g.abs(g.fract(w * 13) - .5)
    pasy9 = g.pas(w, 1 / 6, .021)
    naw = g.abs(w - .5)
    obwod = g.smooth(.328, .338, naw) * (1 - g.smooth(.351, .367, naw))
    opr10 = g.pas(s, 59.135, 33.48)
    koryto = 1 - g.smooth(.22, .25, naw)
    laczenia = g.max(g.pas(s, 29.55, .65), g.pas(w, 1 / 12, .0037)) * .74
    plaza = g.max(1 - g.smooth(.053, .151, w), g.smooth(.81, .928, w))
    ogrod7 = g.mix((.142, .144, .139), (.043, .106, .056), g.smooth(.19, .89, G_)) * (1 - fuga + rozeta)
    dach7 = g.mix(g.mix(teren, ogrod7, plaza), (.27, .247, .213), spacer)
    e7 = g.mix(e_teren, B * .28, plaza) * CIEPLY + ((1 - g.smooth(.001, .0027, tor)) * .55
         + (1 - g.smooth(.004, .006, tor)) * g.step(d, 23.0)) * CIEPLY
    rodz = [
        (.5, panel, (0.0, 0.0, 0.0)),
        (1.5, (.018, .035, .041), okna * .36 * CIEPLY),
        (2.5, pas, (0.0, 0.0, 0.0)),
        (3.5, (0.0, 0.0, 0.0), (1.24 - spoina * .79) * CIEPLY),
        (4.5, (0.0, 0.0, 0.0), (.027, .56, .81)),
        (5.5, panel * ruszt + (.056, .068, .093), (opr6 * 1.75 + g.max(0.0, .84 - w) * .056) * CIEPLY),
        (6.5, dach7, e7),
        (7.5, panel * g.step(.39, rytm) * .31 + (.065, .083, .115), okna * g.step(rytm, .135) * .19 * CIEPLY),
        (8.5, pasy9 * (.64, .381, .128) + (.027, .047, .061), spoina * .49 * CIEPLY),
        (9.5, g.mix(panel * .694, (.05, .1, .115), koryto) * (1 - laczenia), obwod * (opr10 * 1.17 + .27) * CIEPLY),
    ]
    barwa, em = teren, e_teren * CIEPLY
    for prog, b, e in rodz:
        c = g.step(prog, k)
        barwa, em = g.mix(barwa, b, c), g.mix(em, e, c)
    szkl = g.step(1.5, k) * g.step(k, 2.5)
    # Człon nieba z gry: budynki nie rzucają tam cieni na siebie, więc bez niego grunt między domami jest za ciemny.
    return zakoncz(m, g, barwa * 1.12, em + barwa * (.105, .125, .145), szorst=g.mix(.62, .15, szkl), odbicie=g.mix(.25, .8, szkl))


def kadlub(kat):
    """Profil kadłuba pod miastem i kanał (`siatkiPortowC` + `BARWY_STOCZNI`)."""
    m, g = material('TN Kadłub ringu')
    if g is None:
        return m
    rgb, e = g.barwa('Color')
    p, n = g.swiat(), g.normalna()
    blacha = g.tekstura(obraz('blacha', kat / 'blacha.png'), _rzut(g, p, n) / 946.0)[0].x
    k = rgb * (blacha * .5 + .66)
    em = k * (_lampy(g) + .010) + rgb * e * 1.05
    return zakoncz(m, g, k * .62, em, szorst=.5, odbicie=.35)


def drogi(kat, szklo=False):
    """Jezdnie, estakady i linia ekspresu (`materialJezdni`, src/3d/ringStocznia/transport21.js)."""
    m, g = material('TN Szlak pod szkłem' if szklo else 'TN Ulice i estakady')
    if g is None:
        return m
    a, gz = g.barwa('droga')                                            # x: v (−1..1), y: połowa szerokości, z: typ; alfa: wysokość
    metr, wez = g.atrybut('metry').x, g.atrybut('metry').y
    v, szer, typ = g.abs(a.x), a.y, a.z
    r = v * szer
    kolej = g.step(.5, typ) * g.step(typ, 1.5)
    os = g.step(typ, .5)
    lokalna = g.step(3.5, typ)
    ile = 1 + g.step(9.0, szer) + g.step(18.0, szer) * 2
    pas_r = (szer * .77 - .67) / ile
    kreska = g.pas(r - .67, pas_r, .21) * g.pas(metr, 11, 4.5) * g.step(1.16, r)
    ciagla = g.dwa('LESS_THAN', g.abs(r - g.mix(.49, 1.27, os)), .19)
    krawedz = g.dwa('LESS_THAN', g.abs(v - .77), .016)
    szyna = g.dwa('LESS_THAN', g.abs(r - 2.84), .3)
    do_w = wez - szer * .84
    przejazd = g.smooth(-.3, .12, do_w)
    zebra = g.step(.73, do_w) * g.step(do_w, 4.52) * g.pas(r, 1.6, .81)
    znak = g.mix(g.max(g.max(ciagla, kreska), g.max(krawedz, zebra)), szyna, kolej) * przejazd
    separator = 1 - g.smooth(.43, 1.3, r)
    asf = g.mix(g.mix((.029, .044, .061), (.09, .10, .125), lokalna), (.128, .155, .171), separator * os)
    kostka = (1 - g.max(g.pas(metr, 1.84, .064), g.pas(r, .92, .061)) * .43) * (.23, .216, .188)
    krawez = g.smooth(.81, .87, v)
    farba = g.mix(asf + znak * (.46, .45, .408), kostka, krawez * przejazd)
    lat = g.pas(metr, 22.5, 2.4)
    obwod = g.smooth(.95, .98, v)
    zrodla = lat * przejazd * (obwod + separator * os * .46) * (1 - lokalna * .63)
    em = (zrodla * 1.25 + obwod * przejazd * .1) * (1.0, .54, .205)
    bok = g.step(gz, -.25)
    posz = g.mix((.067, .093, .132), (.417, .392, .337), g.step(-5.84, gz))
    barwa, em = g.mix(farba, posz, bok), g.mix(em, posz * .06, bok)
    if not szklo:
        return zakoncz(m, g, barwa, em, szorst=.6, odbicie=.25)
    zeb, bel = g.pas(metr, 10, .63), g.pas(metr, 33, .98)
    dach = g.step(10.98, gz)
    listwa = g.step(10.67, gz) * g.step(gz, 11.62) + g.step(gz, 1.21)
    zloty = (.69, .46, .223)
    b2 = g.mix(g.mix((.008, .015, .022), g.mix((.031, .094, .113), zloty, zeb), dach), zloty, bel)
    dziura = g.step(1.21, gz) * g.step(gz, 10.67) * (1 - bel)
    return zakoncz(m, g, b2, listwa * (.684, .332, .116) + b2 * .15, szorst=.3, odbicie=.6, przezr=dziura)


def auta():
    m, g = material('TN Auta')
    if g is None:
        return m
    rodz = g.atrybut('rodzaj', 'f')
    los = g.atrybut('dane', egzemplarz=True).y
    p = g.obiekt()
    chl = g.mix((.033, .073, .117), (.308, .46, .54), g.smooth(.07, .53, los))
    jas = g.mix((.701, .59, .403), (.74, .138, .049), g.smooth(.81, .9, los))
    lak = g.mix(chl, jas, g.smooth(.57, .59, los))
    szyba = g.step(.5, rodz) * g.step(rodz, 1.5)
    swiatla = g.step(1.5, rodz)
    tyl = g.step(2.5, rodz)
    lampy = g.mix(.06, 1.0, g.smooth(.37, .6, g.abs(p.y)))
    return zakoncz(m, g, g.mix(lak, (.02, .04, .055), szyba), g.mix((2.02, 2.28, 2.44), (2.65, .105, .021), tyl) * swiatla * lampy,
                   szorst=.3, odbicie=.5)


def latarnie():
    m, g = material('TN Latarnie')
    if g is None:
        return m
    t = g.atrybut('rodzaj', 'f')
    b = g.mix(g.mix((.039, .052, .059), (.485, .295, .118), g.step(.5, t)), (.752, .703, .599), g.step(1.5, t))
    k = g.step(2.5, t)
    return zakoncz(m, g, g.mix(b, (0.0, 0.0, 0.0), k), k * (3.6, 2.1, .87))


def drzewa():
    """Liście i kora z `powierzchniaDrzewa`; odcień z losu egzemplarza."""
    m, g = material('TN Drzewa')
    if g is None:
        return m
    a, nasiono = g.barwa('Color')                                       # x: liść, y: półcień, z: ton
    los = g.atrybut('dane', egzemplarz=True).x
    c = g.vec(g.fract(los * 1.7) * .26 + .247, g.fract(los * 2.9) * .106 + .537, g.fract(los * 4.3) * .05 + .22)
    zielen = c * c * (c * .26 + .74)
    li = g.mix((.79, .83, 1.03), (1.22, 1.08, .88), a.z * .58 + nasiono * .3)
    b = g.mix((.111, .069, .043), zielen * li, a.x) * g.clamp(a.y, .25, 1.15)
    sad = g.step(1.0, los)
    return zakoncz(m, g, b * (.81, 1.03, .62), b * (.03, .035, .02) + b * sad * (.43, .33, .12), szorst=.75, odbicie=.12)


def zielence():
    m, g = material('TN Zieleńce')
    if g is None:
        return m
    p = g.obiekt()
    d = g.atrybut('dane', egzemplarz=True)
    r = 1 - g.sqrt(p.x * p.x + p.y * p.y)
    brzeg = g.smooth(.06, .16, r) * g.step(1.0, p.z)
    traw = g.mix((.021, .082, .037), (.106, .195, .054), d.x) * (g.szum(p, 9.0) * .5 + .7)
    mos = g.smooth(.73, .91, p.z) * (1 - g.smooth(.93, 1.04, p.z))
    return zakoncz(m, g, g.mix((.373, .347, .297), traw, brzeg), mos * (.3, .14, .037), szorst=.7, odbicie=.15)


def szklo_galerii():
    """Tafle nad aleją ogrodów (`szkloGalerii21`): przezroczyste szkło z mosiężnym rusztem."""
    m, g = material('TN Szkło galerii')
    if g is None:
        return m
    p = g.obiekt()
    ruszt = g.max(g.pas(p.x, 5.057, .173), g.pas(p.z + p.y * .176, 5.08, .136))
    portal = g.pas(p.x + .21, 20.23, .3)
    lw = g.wezel('ShaderNodeLayerWeight'); lw.inputs[0].default_value = .35
    alfa = g.clamp(W(g, lw.outputs['Facing'], 'f') * .62 + .22 + g.max(ruszt, portal) * .68, .16, .96)
    b = g.mix(g.mix((.03, .09, .11), (.043, .037, .021), ruszt), (.418, .257, .111), portal)
    return zakoncz(m, g, b, (.010, .022, .026), szorst=.08, odbicie=.9, przezr=1 - alfa)
