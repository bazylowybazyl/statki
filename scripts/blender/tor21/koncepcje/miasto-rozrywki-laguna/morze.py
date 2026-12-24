# MORZE „PALMA NOVA”: ląd i plaże z map układu, woda, Wielka Szyba z życiem za nią, przelewy, grota „Odpływ”, Kaskady na łuku ściany.
import math
import numpy as np
import przyroda as P
from przyroda import fbm, gladko, na_scene
import uklad as U
import budowle as Q
from budowle import B, BIEL, KOSC, ZLOTO, LISTWA, SZKLO, ZIEL, AQUA, ROZ, FIOLET, CIEPLE, GRAFIT

Z_LUSTRA = P.POZIOM + U.WODA


# ═══ Materiały ═══
def _nowy(nazwa):
    import materialy as M
    return M.material(nazwa)


def mat_ladu():
    """Plaża, ogrody i posadzki: `m1` = (metry od brzegu, szerokość plaży, utwardzenie), `m2` = (zieleń, palma, —)."""
    m, g = _nowy('Palma · ląd')
    if g is None: return m
    a, b = g.atrybut('m1'), g.atrybut('m2'); p = g.swiat(); n1, n2, n3 = g.szum(p, 1 / 240, 4, .6), g.szum(p, 1 / 34, 4, .6), g.szum(p, 1 / 5, 3, .6)
    piasek = g.mix((.58, .47, .31), (.76, .66, .48), n2 * .6 + n1 * .4) * (.86 + n3 * .28); piasek = g.mix((.30, .235, .15), piasek, g.smooth(1.5, 11, a.x + (n2 - .5) * 8))
    trawa = g.mix((.080, .185, .038), (.165, .270, .072), g.smooth(.36, .64, n1 * .5 + n2 * .5)) * (.70 + n3 * .55); gaszcz = g.mix((.030, .085, .020), (.060, .130, .034), n2); ziel = g.mix(trawa, gaszcz, g.smooth(.30, .62, b.x + (n2 - .5) * .3) * .8)
    siat = g.max(g.pas(p.x + n1 * 40, 62, 1.6), g.pas(p.y + n1 * 30, 48, 1.6)); plac = g.mix((.44, .40, .33), (.60, .56, .48), g.smooth(.4, .6, n2)) * (1 - siat * .35); plac = g.mix(plac, ziel, g.smooth(.55, .62, g.szum(p + (70., 0, 0), 1 / 75, 3, .55)))
    kolor = g.mix(ziel, plac, g.smooth(.35, .6, a.z + (n2 - .5) * .3)); prom = g.smooth(0, 3, a.x - a.y) * (1 - g.smooth(20, 23, a.x - a.y)); kolor = g.mix(kolor, (.62, .57, .48), prom * g.step(8, a.y)); kolor = g.mix(piasek, kolor, g.smooth(-3, 3, a.x - a.y + (n2 - .5) * 10))
    return P._zamglenie(P._wyjscie(m, g, kolor, .9, .2, P._bump(g, n3 * .3, 1.0)), g)


def mat_wody():
    """Laguna: jasna toń na koralowym piasku, plamy raf, odbicie nieba przygaszone (niebo jest czarne). `m1` = (głębia [m], metry od brzegu, —)."""
    m, g = _nowy('Palma · woda')
    if g is None: return m
    from wezly import W
    a = g.atrybut('m1'); p = g.swiat(); n1, n2 = g.szum(p, 1 / 520, 4, .58), g.szum(p + (90., 40., 0.), 1 / 120, 4, .62); oko = P._odleglosc_oka(g); gl = a.x * (.75 + n1 * .5)
    k = g.mix((.46, .76, .64), (.12, .62, .57), g.smooth(.1, 2.2, gl)); k = g.mix(k, (.022, .42, .47), g.smooth(1.8, 9, gl)); k = g.mix(k, (.010, .215, .35), g.smooth(8, 24, gl)); k = g.mix(k, (.006, .110, .25), g.smooth(22, 60, gl)); k = g.mix(k, (.003, .034, .125), g.smooth(90, 900, gl))
    rafa = g.smooth(.55, .68, n2) * g.smooth(1.5, 5, gl) * (1 - g.smooth(20, 40, gl)); k = g.mix(k, (.020, .135, .150), rafa * .55); piana = g.smooth(.50, .62, g.szum(p, 1 / 17, 4, .7) + .18 * (1 - g.smooth(-9, -1, a.y))) * (1 - g.smooth(1, 14, g.abs(a.y + 3))); k = g.mix(k, (.80, .84, .82), piana * .8)
    fala = g.szum(g.vec(p.x, p.y * 1.5, 0), 1 / 21, 4, .6) * 1.1 * (1 - g.smooth(1500, 7000, oko)) + g.szum(p, 1 / 5, 3, .6) * .18 * (1 - g.smooth(200, 1500, oko)); N = P._bump(g, fala, .9); fr = g.wezel('ShaderNodeFresnel'); fr.inputs[0].default_value = 1.333; g.wloz(fr.inputs['Normal'], N)
    di, gs, mx = g.wezel('ShaderNodeBsdfDiffuse'), g.wezel('ShaderNodeBsdfAnisotropic'), g.wezel('ShaderNodeMixShader'); g.wloz(di.inputs[0], k); g.wloz(gs.inputs[0], (1., 1., 1.)); g.wloz(gs.inputs['Roughness'], .09 + n2 * .10); g.wloz(gs.inputs['Normal'], N); g.wloz(mx.inputs[0], g.min(W(g, fr.outputs[0], 'f') * .85, .42))
    l = m.node_tree.links.new; l(di.outputs[0], mx.inputs[1]); l(gs.outputs[0], mx.inputs[2]); l(mx.outputs[0], g.wezel('ShaderNodeOutputMaterial').inputs[0]); return P._zamglenie(m, g)


def mat_tafli():
    """Wielka Szyba: prawie samo przejście, odbicie najwyżej 14% — życie za szkłem ma być widać także pod ostrym kątem z kanału."""
    m, g = _nowy('Palma · tafla')
    if g is None: return m
    from wezly import W
    tr, gs, mx, fr = (g.wezel(n) for n in ('ShaderNodeBsdfTransparent', 'ShaderNodeBsdfAnisotropic', 'ShaderNodeMixShader', 'ShaderNodeFresnel')); g.wloz(tr.inputs[0], (.90, .985, 1.0)); g.wloz(gs.inputs[0], (.8, .95, 1.0)); g.wloz(gs.inputs['Roughness'], .06); fr.inputs[0].default_value = 1.33; g.wloz(mx.inputs[0], g.min(W(g, fr.outputs[0], 'f') * .5, .14))
    l = m.node_tree.links.new; l(tr.outputs[0], mx.inputs[1]); l(gs.outputs[0], mx.inputs[2]); l(mx.outputs[0], g.wezel('ShaderNodeOutputMaterial').inputs[0]); return m


def _ton(g, gleb):
    """Barwa wody za szybą zależnie od głębokości [m]."""
    k = g.mix((.10, .78, .80), (.020, .40, .58), g.smooth(20, 420, gleb)); k = g.mix(k, (.008, .15, .34), g.smooth(380, 1050, gleb)); return g.mix(k, (.004, .040, .125), g.smooth(950, 2100, gleb))


def mat_podwodny(tlo=False):
    """Rzeczy za szybą: własne światło z góry, z odległością od szyby toną w barwie wody. Barwa z `Color`, alfa > 0,55 świeci."""
    m, g = _nowy('Palma · toń' if tlo else 'Palma · pod wodą')
    if g is None: return m
    p = g.swiat(); gl = Z_LUSTRA - p.z; y = p.y + p.x * p.x * (1 / (2 * P.R_RINGU)); dal = g.max(U.SZYBA['y'] - y, 0); ton = _ton(g, gl)
    smug = g.szum(g.vec(p.x * (1 / 74) + gl * .0016, 3.0, 0), 1.0, 3, .6); snop = g.smooth(.48, .74, smug) * g.exp(gl * (-1 / 620))
    if tlo: kolor = ton * (1.15 + snop * 1.5 + g.szum(p, 1 / 600, 3, .5) * .3)
    else:
        rgb, al = g.barwa('Color'); n = g.normalna(); kaus = g.smooth(.45, .60, g.szum(g.vec(p.x, p.y, gl * .15), 1 / 46, 3, .7)); sw = (.40 + g.max(n.z, 0) * (.85 + kaus * 1.2) + .30 * g.max(n.y, 0)) * g.exp(gl * (-1 / 900))
        ob = rgb * g.vec(.62, 1.05, 1.0) * sw * (1 + snop * .7); ob = g.mix(ob, rgb * 2.6, g.step(.55, al)); kolor = g.mix(ob, ton * (1.15 + snop * 1.1), 1 - g.exp(dal * g.mix(-1 / 560, -1 / 900, g.step(.55, al))))
    e = g.wezel('ShaderNodeEmission'); g.wloz(e.inputs[0], kolor); m.node_tree.links.new(e.outputs[0], g.wezel('ShaderNodeOutputMaterial').inputs[0]); m.cycles.emission_sampling = 'NONE'; return m


def mat_spadku(welon=False):
    """Spadająca woda: `m1` = (metry w poprzek, metry spadku, siła 0…1)."""
    m, g = _nowy('Palma · welon' if welon else 'Palma · spadek')
    if g is None: return m
    a = g.atrybut('m1'); x, s = a.x, a.y; nit = g.szum(g.vec(x * (1 / 13), s * (1 / 520), 1.0), 1.0, 5, .66); kl = g.szum(g.vec(x * (1 / 60), s * (1 / 150), 4.0), 1.0, 4, .6); drob = g.szum(g.vec(x * (1 / 4), s * (1 / 60), 8.0), 1.0, 3, .6)
    gest = g.clamp((nit - .5) * 2.6 + (kl - .5) * 1.7 + (drob - .5) * .6 + a.z * 1.5 - .42 * g.smooth(200, 2200, s)); kolor = g.mix((.30, .52, .58), (.86, .92, .93), g.smooth(.32, .66, nit * .6 + kl * .4)); return __import__('materialy').zakoncz(m, g, kolor, kolor * .16, .6, 0.0, .2, przezr=1 - gest)


def mgielka(kol, kule, barwa=(.80, .88, .92), sila=.30):
    """Kłęby pyłu wodnego: miękkie kule (przezroczystość z kąta patrzenia). kule: (punkt sceny, promień)."""
    import baza, bpy
    from wezly import W
    m, g = _nowy(f'Palma · mgła {barwa}')
    if g is not None:
        lw = g.wezel('ShaderNodeLayerWeight'); lw.inputs[0].default_value = .5; sr = 1 - W(g, lw.outputs['Facing'], 'f'); p = g.swiat(); di, em, ad, tr, mx = (g.wezel(n) for n in ('ShaderNodeBsdfDiffuse', 'ShaderNodeEmission', 'ShaderNodeAddShader', 'ShaderNodeBsdfTransparent', 'ShaderNodeMixShader')); g.wloz(di.inputs[0], barwa); g.wloz(em.inputs[0], tuple(q * .10 for q in barwa))
        g.wloz(mx.inputs[0], g.pow(sr, 2.0) * sila * g.smooth(.28, .62, g.szum(p, 1 / 130, 4, .6))); l = m.node_tree.links.new; l(di.outputs[0], ad.inputs[0]); l(em.outputs[0], ad.inputs[1]); l(tr.outputs[0], mx.inputs[1]); l(ad.outputs[0], mx.inputs[2]); l(mx.outputs[0], g.wezel('ShaderNodeOutputMaterial').inputs[0])
    b = B(); th = np.linspace(0, np.pi, 11); f = np.arange(20) * np.pi / 10
    for c, r in kule: b.loft([np.stack([c[0] + r * 1.25 * math.sin(t) * np.cos(f) + 1e-3 * np.cos(f), c[1] + r * math.sin(t) * np.sin(f) + 1e-3 * np.sin(f), np.full(20, c[2] - r * .8 * math.cos(t))], 1) for t in th], BIEL)
    o = bpy.data.objects.new('Mgła', b.siatka('Mgła', m)); o.data.shade_smooth(); kol.objects.link(o); o.visible_shadow = False


# ═══ Ląd i woda ═══
class Teren:
    def __init__(self):
        m = self.m = U.mapy(); E, W = m['E'], m['W']; n = np.zeros_like(E); x, g = np.arange(U.X0, U.X1, U.D) + U.D / 2, np.arange(0, U.G1, U.D) + U.D / 2; X, G = np.meshgrid(x, g); wn = np.maximum(0, m['wn']); w = np.where(m['lad'] > 0, gladko(0, 200, wn), 1.0)
        pag = (16 + 105 * gladko(520, 1300, m['lad'])) * gladko(120, 420, m['lad']) * gladko(150, 700, wn) * np.clip(fbm(X / 620, G / 620, 4, 21) * 1.5 + .22, 0, 1) * (1 - m['M']); H = U.WODA + np.clip(E * .055, -9, 4.6) + pag; m['H'] = np.where(E > 0, .4 + (H - .4) * w, H).astype(np.float32); m['H'] = np.where(m['P'] > 0, U.WODA + np.clip(m['P'] * .09, 0, 4.0), m['H']).astype(np.float32)

    def cz(self, k, x, g): return U.czytaj(self.m[k], x, g)
    def h(self, x, g): return self.cz('H', x, g)
    def maska(self, s, t):
        """Skąd znika dzisiejsze miasto: kurort (ląd i morze) oraz łuk ściany pod Kaskadami."""
        s, t = np.asarray(s, float), np.asarray(t, float); ok = (s > U.X0 + 20) & (s < U.X1 - 20) & (t > 25) & (t < 8800); w = np.zeros(s.shape, bool); w[ok] = self.cz('W', s[ok], t[ok]) > .5
        return w | (s > U.KASKADY[0] - 100) & (s < U.KASKADY[1] + 100) & (t > 8500) & (t < 8800 + 2900 * np.clip(kask_profil(s) + .12, 0, 1))


def _plat(x0, x1, g1, d, warunek):
    x, g = np.arange(x0, x1 + d, d), np.arange(0, g1 + d, d); X, G = np.meshgrid(x, g); ok = warunek(X, G); f = ok[:-1, :-1] | ok[1:, :-1] | ok[:-1, 1:] | ok[1:, 1:]; v = np.arange(X.size).reshape(X.shape); a, b, c, e = v[:-1, :-1][f], v[:-1, 1:][f], v[1:, 1:][f], v[1:, :-1][f]
    F = np.concatenate([np.stack([a, c, b], 1), np.stack([a, e, c], 1)]); uz = np.unique(F); nr = np.zeros(X.size, int); nr[uz] = np.arange(len(uz)); return X.ravel()[uz], G.ravel()[uz], nr[F]


def lad_i_woda(t, kol):
    import baza, bpy
    czesci = [(U.X0, 24000, 10.0), (24000, 47900, 26.0)]
    for i, (a, b, d) in enumerate(czesci):
        X, G, F = _plat(a, b, 8800, d, lambda x, g: (t.cz('W', x, g) > .5) & (t.cz('E', x, g) > -34)); E = t.cz('E', X, G); H = t.h(X, G); pal = t.cz('P', X, G)
        me = baza.siatka('Ląd', na_scene(X, G, H), F.ravel(), [('m1', 'FLOAT_VECTOR', np.stack([E, t.cz('S', X, G), t.cz('M', X, G)], 1)), ('m2', 'FLOAT_VECTOR', np.stack([t.cz('Z', X, G), pal, pal * 0], 1))], mat_ladu(), plaskie=False); me.shade_smooth(); kol.objects.link(bpy.data.objects.new(f'Ląd {i}', me)); P.log('ląd', len(F))
        X, G, F = _plat(a, b, 8800, d * 1.6, lambda x, g: (t.cz('W', x, g) > .5) & (t.cz('E', x, g) < 16)); E = t.cz('E', X, G)
        me = baza.siatka('Morze', na_scene(X, G, U.WODA), F.ravel(), [('m1', 'FLOAT_VECTOR', np.stack([U.glebokosc(X, G, E), E, E * 0], 1))], mat_wody(), plaskie=False); kol.objects.link(bpy.data.objects.new(f'Morze {i}', me)); P.log('woda', len(F))
    # Pas wody między krawędzią tarasu a koroną szyby (nad rowem).
    x = np.arange(U.SZYBA['x0'], U.SZYBA['x1'] + 30, 60.0); X, G = np.meshgrid(x, np.array([-420.0, 0, 30])); v = np.arange(X.size).reshape(X.shape); a, b, c, e = v[:-1, :-1].ravel(), v[:-1, 1:].ravel(), v[1:, 1:].ravel(), v[1:, :-1].ravel()
    me = baza.siatka('Morze · rów', na_scene(X, G, U.WODA).reshape(-1, 3), np.concatenate([np.stack([a, c, b], 1), np.stack([a, e, c], 1)]).ravel(), [('m1', 'FLOAT_VECTOR', np.tile((2100.0, -400.0, 0), (X.size, 1)))], mat_wody()); kol.objects.link(bpy.data.objects.new('Morze · rów', me))


# ═══ Wielka Szyba ═══
def _przelew(x): return any(a < x < b for a, b, _ in U.PROGI)


def szyba(kol):
    """Kolumnada palm z porcelany co 946 m, między nimi szkło 2,2 km wysokości; na koronie promenada „Grobla”."""
    import baza, bpy
    S = U.SZYBA; y, zd, zg = S['y'], S['dol'], S['gora']; pol = 945.98; xs = np.arange(S['x0'], S['x1'] + 10, pol); wst = lambda n, b, m=None: kol.objects.link(bpy.data.objects.new(n, b.siatka(n, m)))
    # Kolumna: pień wychodzi z dna kanału, u góry dzieli się na dziewięć żeber (wachlarz jak liście), które niosą koronę.
    b = B(); f = np.linspace(0, 1, 7); b.belka(np.stack([0 * f, y + 96 - 44 * f, zd - 60 + (1160 + 60) * f], 1), 72 - 30 * f, BIEL, 10); b.belka(np.stack([0 * f, y + 172 - 74 * f, zd + 30 + 1100 * f], 1), 6, LISTWA, 4); zb = zd + 1160
    for i in range(13):
        a = (i - 6) / 6; u = np.linspace(0, 1, 14); X = a * 946 * u ** 1.10; Z = zb + (zg - 14 - zb) * (1 - (1 - u) ** (1.35 + .5 * (1 - abs(a)))); Yy = y + 52 + 60 * u ** 2; b.belka(np.stack([X, Yy, Z], 1), 25 - 14 * u, BIEL if i % 2 == 0 else ZLOTO, 6)
        if i % 2 == 0: b.belka(np.stack([X, Yy + 20 - 8 * u, Z], 1), 3.4, LISTWA, 4)
    for z, r in ((zd + 20, 118), (zb - 30, 60)): b.walec(0, y + 80 if r > 100 else y + 50, z - 40, z + 40, r, r * .86, KOSC, 12, ZLOTO)
    kol_w = bpy.data.objects.new('Kolumna-palma', b.siatka('Kolumna-palma')); baza.postaw(kol_w, [(x, 0, 0) for x in xs[::2]], na_osi=False)
    # Szyby i podziały; w przęsłach z przelewem szkła nie ma.
    b, r = B(), B(); zz = np.linspace(zd, zg, 7)
    for x0 in np.arange(S['x0'], S['x1'] - 10, pol / 2):
        if _przelew(x0 + 100): continue
        for z0, z1 in zip(zz[:-1], zz[1:]): b.dodaj([(x0, y, z0), (x0 + pol / 2, y, z0), (x0 + pol / 2, y, z1), (x0, y, z1)], [(0, 1, 2), (0, 2, 3)], (.79, .82, .87, .472)); 
        r.pudlo(x0 - 5, x0 + 5, y - 8, y + 10, zd, zg, KOSC)
    for x0 in xs[:-1]:
        if not _przelew(x0 + 100): [r.pudlo(x0, x0 + pol, y - 6, y + 8, z - 4, z + 4, KOSC) for z in zz[1:-1]]
    wst('Szyba', b, mat_tafli()); wst('Podziały szyby', r)
    b = B(); b.pudlo(S['x0'], S['x1'], y - 60, -1130, zd - 90, zd - 24, KOSC, GRAFIT); b.pudlo(S['x0'], S['x1'], -1330, -1200, zd - 24, zd - 20, Q.BASEN); b.pudlo(S['x0'], S['x1'], -1196, -1186, zd - 24, zd - 8, LISTWA); b.pudlo(S['x0'], S['x1'], -1470, -1345, zd - 24, zd - 19, ZIEL); wst('Dolny bulwar', b)
    # Korona: promenada 130 m, galerie z oknami pod nią, listwa cyjanowa nad szkłem, ogrody; cokół z tarasem widokowym na dnie kanału.
    b = B()
    for i, x0 in enumerate(xs[:-1]):
        pr = _przelew(x0 + 100); x1 = x0 + pol
        if pr: b.pudlo(x0, x1, y - 60, y - 30, zg - 60, zg - 3, KOSC); b.pudlo(x0, x1, y - 118, y - 88, zg + 26, zg + 34, BIEL); continue
        b.pudlo(x0, x1, y - 130, y + 64, zg + 2, zg + 14, BIEL, KOSC); b.pudlo(x0, x1, y - 40, y + 50, zg - 34, zg + 2, SZKLO); b.pudlo(x0, x1, y + 62, y + 68, zg - 2, zg + 8, AQUA); b.pudlo(x0, x1, y - 96, y - 40, zg + 14, zg + 17, ZIEL); b.pudlo(x0, x1, y + 6, y + 26, zg + 14, zg + 16.5, ZIEL)
        for q in range(6): xx = x0 + 80 + q * 157; Q.pietra(b, lambda t: Q.elipsa(46, 15, 16, x=xx, y=y - 14, p=4), zg + 14, zg + 38, 12, 3, 2, dach=ZIEL, co=1)
        b.pudlo(x0, x1, y + 4, y + 150, zd - 80, zd + 8, KOSC, GRAFIT); b.pudlo(x0, x1, y + 146, y + 153, zd + 2, zd + 9, LISTWA)
    for x in (S['x0'], S['x1']):                                                                          # przyczółki zamykają przekrój: tu szyba styka się ze zwykłą ścianą kanału
        b.pudlo(x - 36, x + 36, y - 640, y + 96, -2700, zg + 34, BIEL, KOSC); b.pudlo(x - 40, x + 40, y + 96, y + 101, -2600, zg + 20, LISTWA); Q.pietra(b, lambda t: Q.elipsa(30, 62, 18, x=x, y=y - 40, p=4), zg + 34, zg + 150, 19, 4, 2, dach=ZIEL)
    wst('Grobla', b)


def tresc_szyby(kol):
    """Życie za szkłem: iglice rafowe, las wodorostów, lewiatany, hotel w kulach powietrza, batyskafy. Wszystko w pasie 1060 m."""
    import baza, bpy
    S = U.SZYBA; los = np.random.default_rng(7); wst = lambda n, o, m: (kol.objects.link(bpy.data.objects.new(n, o.siatka(n, m))), None); b = B(); x0, x1 = S['x0'], S['x1']; yt = S['tyl']
    b.dodaj([(x0, yt, S['dol'] - 90), (x1, yt, S['dol'] - 90), (x1, yt, Z_LUSTRA), (x0, yt, Z_LUSTRA)], [(0, 1, 2), (0, 2, 3)], BIEL)
    for x in (x0, x1, *[q for a, c, _ in U.PROGI for q in (a, c)]): b.dodaj([(x, yt, S['dol'] - 90), (x, S['y'], S['dol'] - 90), (x, S['y'], Z_LUSTRA), (x, yt, Z_LUSTRA)], [(0, 1, 2), (0, 2, 3)], BIEL)
    wst('Toń', b, mat_podwodny(True)); b = B()
    # Dno i zbocze rafy.
    X, Y = np.meshgrid(np.arange(x0, x1 + 1, 40.0), np.linspace(S['y'] - 4, yt, 28)); d = (S['y'] - Y) / (S['y'] - yt); Zg = S['dol'] - 60 + 260 * fbm(X / 900, Y / 900, 5, 31) + 1500 * d ** 2.4 * (.75 + .5 * fbm(X / 1500, Y / 3000, 4, 32)) + 60 * fbm(X / 130, Y / 130, 4, 33); Zg = np.minimum(Zg, -470); R = np.stack([X, Y, Zg], -1)
    kor = np.array([(.42, .30, .20, 0), (.50, .20, .17, 0), (.16, .34, .22, 0), (.46, .38, .24, 0), (.36, .15, .34, 0)]); m, n = Y.shape; v = np.arange(m * n).reshape(m, n); F = np.concatenate([np.stack([v[:-1, :-1], v[:-1, 1:], v[1:, 1:]], -1).reshape(-1, 3), np.stack([v[:-1, :-1], v[1:, 1:], v[1:, :-1]], -1).reshape(-1, 3)]); sr = R.reshape(-1, 3)[F].mean(1); b.dodaj(R, F[:, ::-1], kor[((fbm(sr[:, 0] / 160, sr[:, 1] / 160, 3, 34) + .5) * 5).astype(int).clip(0, 4)])
    for _ in range(46):                                                                                    # iglice z półkami koralowca
        x = los.uniform(x0 + 90, x1 - 90)
        if x0 + 1700 < x < x0 + 3900: continue
        yy = S['y'] - los.uniform(120, 620); H = los.uniform(350, 1750) * (1 if los.random() < .4 else .6); z0 = S['dol'] - 80; k = 15; r0 = 44 + H * .075; a = np.arange(14) * 2 * np.pi / 14; R = []
        for i in range(k): t = i / (k - 1); r = r0 * (1 - t) ** .75 * (1 + .30 * math.sin(i * 2.4)) + 7; w = 1 + .30 * np.array([fbm(x / 90 + 2 * math.cos(q), i * .6 + 2 * math.sin(q), 3, 35) for q in a]); R.append(np.stack([x + 26 * math.sin(i * .7 + x) * t + r * w * np.cos(a), yy + r * w * np.sin(a), np.full(14, z0 + H * t)], 1))
        c = kor[los.integers(0, 5, k - 1)]; b.loft(R, c, None, c[-1])
    for _ in range(170):                                                                                   # wodorosty przy szybie
        x = los.uniform(x0, x1); yy = S['y'] - los.uniform(30, 260); H = los.uniform(180, 620); f = np.linspace(0, 1, 7); z0 = S['dol'] - 40 + los.uniform(0, 260); b.belka(np.stack([x + 22 * np.sin(f * 5 + x), yy + 12 * np.cos(f * 4 + x), z0 + H * f], 1), (7 + 5 * np.sin(f * np.pi)), (.10, .30, .08, 0), 4, .25)
    for x, yy, z, L, k in ((900, -1900, -1050, 330, .15), (4050, -1840, -900, 380, -.12), (4460, -1960, -1010, 240, -.05), (5900, -2060, -1500, 420, 3.0), (7900, -1880, -820, 300, .2), (9500, -1930, -1300, 400, 3.3), (60, -1870, -1500, 260, .1)): lewiatan(b, x, yy, z, L, k)
    for i, (x, z) in enumerate(((6480, -760), (6560, -900), (6420, -1010), (6590, -1130), (6470, -1270), (6560, -1420), (6660, -1000), (6330, -880))):      # hotel „Głębia”: kule powietrza na wspólnym pniu
        r = (62, 74, 58, 80, 66, 88, 44, 46)[i]; a = np.arange(20) * np.pi / 10; yy = -1850; b.loft([np.stack([x + r * math.sin(t) * np.cos(a) + .01 * np.cos(a), yy + r * math.sin(t) * np.sin(a) + .01 * np.sin(a), np.full(20, z - r * math.cos(t))], 1) for t in np.linspace(0, np.pi, 11)], [(1.0, .62, .26, .81) if q % 2 else (.16, .50, .56, 0) for q in range(10)]); b.belka([(x, yy, z), (6500, yy - 20, z - 60)], 12, BIEL, 6)
    b.belka([(6500, -1870, S['dol'] - 60), (6500, -1870, -640)], 26, BIEL, 8)
    for x, z, s in ((2050 + 5200, -1180, 1), (8420, -980, -1), (10100, -760, 1), (350, -820, 1), (5320, -1240, -1)): b.belka([(x + s * q, -1760, z + .04 * q) for q in (-62, -45, 0, 45, 62)], (6, 15, 17, 14, 3), (.80, .62, .12, 0), 10); b.belka([(x + s * 60, -1760, z), (x + s * 74, -1760, z - 1)], 9, (1.0, .92, .66, .81), 8); b.belka([(x - 40, -1744, z + 4), (x + 40, -1744, z + 4)], 3.4, (1.0, .62, .26, .81), 4)
    for _ in range(26):                                                                                    # ławice
        c = np.array([los.uniform(x0 + 100, x1 - 100), S['y'] - los.uniform(40, 330), los.uniform(-1900, -560)]); N = 90; q = c + los.normal(0, 1, (N, 3)) * (75, 40, 26); L = los.uniform(9, 15, N); s = 1 if los.random() < .5 else -1
        P4 = np.stack([q + np.outer(L, (s, 0, 0)), q + np.outer(L * .30, (0, 0, 1)), q - np.outer(L, (s, 0, 0)), q - np.outer(L * .30, (0, 0, 1))], 1).reshape(-1, 3); o = np.arange(N)[:, None] * 4; b.dodaj(P4, np.concatenate([o + (0, 1, 2), o + (0, 2, 3)]), ((.75, .80, .82, 0), (.95, .55, .12, 0))[los.integers(0, 2)])
    wst('Życie za szybą', b, mat_podwodny())


def lewiatan(b, x, y, z, L, k):
    """Wieloryb z Planety 21 (240–420 m): ciało, płetwy, ogon, pasy światła na boku."""
    f = np.linspace(0, 1, 15); r = L * .105 * np.sin(np.pi * f ** .62) ** .8 * (1 - .28 * f) + L * .006; X = L * (.5 - f); Zz = L * .035 * np.sin(f * 3.6 + x); c, s = math.cos(k), math.sin(k); R = lambda q: np.stack([x + q[:, 0] * c - q[:, 1] * s, y + q[:, 0] * s * .5 + q[:, 1] * c, z + q[:, 2]], 1)
    kol = (.10, .17, .22, 0); b.belka(R(np.stack([X, 0 * X, Zz], 1)), r, kol, 12, .86); t = X[-1], Zz[-1]
    for u in (-1, 1): b.dodaj(R(np.array([(t[0] + .06 * L, 0, t[1]), (t[0] - .10 * L, u * .16 * L, t[1] + .02 * L), (t[0] - .03 * L, 0, t[1])])), [(0, 1, 2), (0, 2, 1)], kol); b.dodaj(R(np.array([(.22 * L, u * .07 * L, -.03 * L), (.02 * L, u * .30 * L, -.13 * L), (.08 * L, u * .07 * L, -.04 * L)])), [(0, 1, 2), (0, 2, 1)], (.16, .25, .30, 0))
    b.dodaj(R(np.array([(t[0] + .14 * L, 0, t[1] + .03 * L), (t[0] - .02 * L, 0, t[1] + .13 * L), (t[0] + .02 * L, 0, t[1])])), [(0, 1, 2), (0, 2, 1)], kol)
    for h in (.018, -.02): i = np.arange(3, 12); q = np.stack([X[i], r[i] * 1.0, Zz[i] + h * L], 1); b.belka(R(q), L * .0045, (.20, .95, .90, .81), 4)


# ═══ Przelewy i grota ═══
def _zaslona(X0_, X1_, tor, sila, n=2):
    """Wstęga wody: tor = (y, z)…; → tablice dla mat_spadku."""
    T = np.asarray(tor, float); s = np.r_[0, np.cumsum(np.hypot(*np.diff(T, axis=0).T))]; x = np.linspace(X0_, X1_, max(2, int((X1_ - X0_) / 30) + 1)); X = np.repeat(x[None], len(T), 0); fal = 7 * np.sin(x / 41) + 5 * np.sin(x / 17); Pp = np.stack([X, T[:, 0, None] + fal[None] * np.minimum(1, s / 200)[:, None], np.repeat(T[:, 1, None], len(x), 1)], -1); return Pp, X, np.repeat(s[:, None], len(x), 1), np.full(X.shape, sila)


def wstaw_spadki(kol, lista, nazwa='Spadek'):
    import baza, bpy
    Ps, Fs, As, n = [], [], [], 0
    for Pp, X, S, M in lista:
        v = np.arange(X.size).reshape(X.shape) + n; a, b, c, d = v[:-1, :-1].ravel(), v[:-1, 1:].ravel(), v[1:, 1:].ravel(), v[1:, :-1].ravel(); Fs.append(np.concatenate([np.stack([a, b, c], 1), np.stack([a, c, d], 1)])); Ps.append(Pp.reshape(-1, 3)); As.append(np.stack([X.ravel(), S.ravel(), M.ravel()], 1)); n += X.size
    me = baza.siatka(nazwa, np.concatenate(Ps), np.concatenate(Fs).ravel(), [('m1', 'FLOAT_VECTOR', np.concatenate(As))], mat_spadku(), plaskie=False); o = bpy.data.objects.new(nazwa, me); kol.objects.link(o)


def przelewy(kol):
    import baza, bpy
    S = U.SZYBA; y, zg, zd = S['y'], S['gora'], S['dol']; f = np.linspace(0, 1, 26); tor = lambda wys, dol=zd - 70: np.stack([y - 32 + wys * np.sqrt(f) , zg + 2 - (zg - dol) * f ** 1.25], 1); w, kule = [], []; los = np.random.default_rng(3)
    a, c, _ = U.PROGI[0]; w += [_zaslona(a + 70, a + 640, tor(175), .62), _zaslona(c - 640, c - 70, tor(175), .62), _zaslona(a + 640, c - 640, tor(168), .06), _zaslona(a + 200, a + 520, tor(215), .30), _zaslona(c - 560, c - 230, tor(215), .30)]
    a2, c2, _ = U.PROGI[1]; w += [_zaslona(a2 + 70, a2 + 520, tor(175), .60), _zaslona(c2 - 520, c2 - 70, tor(175), .60)]; wstaw_spadki(kol, w)
    for x0, x1, n in ((a, a + 700, 11), (c - 700, c, 11), (a2, a2 + 560, 9), (c2 - 560, c2, 9)):
        for _ in range(n): kule.append((baza.punkt(los.uniform(x0, x1), y + los.uniform(90, 330), zd + los.uniform(-20, 170)), los.uniform(80, 190)))
    mgielka(kol, kule)
    # Śluza jachtowa: wolna brama 850 m w koronie, rampa wodna z ramą świateł; pod nią szyba.
    b = B(); m0, m1 = a2 + 520, c2 - 520
    for x in (m0, m1): b.loft([np.column_stack([Q.elipsa(34, 60, 16, x=x, y=y - 30), np.full(16, z)]) for z in (zd - 60, zg + 40)], BIEL); b.loft([np.column_stack([Q.elipsa(r, r * 1.6, 16, x=x, y=y - 30), np.full(16, z)]) for r, z in ((36, zg + 40), (52, zg + 70), (52, zg + 78), (18, zg + 210), (2, zg + 330))], [LISTWA, BIEL, SZKLO, BIEL], None, LISTWA)
    for i in range(5): b.pudlo(m0 + 34, m1 - 34, y - 30 - i * 74, y - 26 - i * 74, zg - 1 - (0 if i else 3), zg + 3, AQUA)
    b.pudlo(m0 + 30, m1 - 30, y - 8, y + 6, zd, zg - 4, (.79, .82, .87, .472)); b.pudlo(m0, m1, y - 20, y + 60, zg - 26, zg - 6, BIEL); b.pudlo(m0, m1, y + 60, y + 65, zg - 22, zg - 12, AQUA); kol.objects.link(bpy.data.objects.new('Śluza jachtowa', b.siatka('Śluza jachtowa')))
    grota(kol, (a + c) / 2)


def grota(kol, xs):
    """Port „Odpływ” za Kurtyną: otwór 1000 × 640 m w ścianie kanału, trzy piętra nabrzeży, neony, sklepienie z rur odpływowych."""
    import baza, bpy
    b = B(); y, zd = U.SZYBA['y'], -2210.0; W, H, G = 500.0, 640.0, 1000.0; t = np.linspace(0, np.pi, 25); luk = lambda k, yy, dz=0: np.array([(xs + W * k * np.sign(math.cos(q)) * abs(math.cos(q)) ** .55, yy, zd + dz + H * k * math.sin(q) ** .7) for q in t]); beton, rdza = (.085, .082, .080, 0), (.20, .085, .035, 0)
    # Ściana kanału w tym przęśle: zamiast szyby mur z żebrami, w środku otwór.
    ram = [(xs - 946, y - 40, -2690), (xs - 946, y - 40, -470), (xs + 946, y - 40, -470), (xs + 946, y - 40, -2690)]; l = luk(1.06, y - 40); obw = np.concatenate([[(xs + W * 1.06, y - 40, -2690)], l, [(xs - W * 1.06, y - 40, -2690)]]); zew = np.array([(xs + 946 * max(-1, min(1, (p[0] - xs) / 420)), y - 40, -470 if p[2] > zd + 330 else -2690 + (p[2] + 2690) * 1.0) for p in obw]); b.loft(np.stack([obw, zew]), (.15, .15, .155, 0), zamkniety=False); b.pudlo(xs - W * 1.06, xs + W * 1.06, y - 60, y - 40, -2690, zd, (.15, .15, .155, 0))
    b.belka(luk(1.06, y - 24), 26, KOSC, 6, gora=(0, 1, 0)); b.belka(luk(1.0, y - 10), 7, ROZ, 4, gora=(0, 1, 0)); b.loft(np.stack([luk(1, y - 40), luk(1, y - 40 - G)]), beton, zamkniety=False); b.dodaj(np.vstack([luk(1, y - 40 - G), [[xs, y - 40 - G, zd]]]), [(i, i + 1, 25) for i in range(24)], (.02, .02, .03, 0)); b.pudlo(xs - W, xs + W, y - 40 - G, y + 210, zd - 30, zd, GRAFIT, beton); b.pudlo(xs - 420, xs + 420, y + 205, y + 212, zd - 22, zd - 4, ROZ)
    los = np.random.default_rng(9); neony = (ROZ, FIOLET, (.10, 1.0, .55, .82), (1.0, .55, .19, .81), (.08, .70, 1.0, .82), (1.0, .14, .05, .82))
    for s in (-1, 1):                                                                                     # nabrzeża: budy w trzech piętrach po obu bokach i w głębi
        for p in range(5):
            z = zd + 8 + p * 92; w0 = W * (1.0 - .055 * p ** 1.35); b.pudlo(*sorted((xs + s * w0, xs + s * (w0 - 170 + 14 * p))), y - 20 - G, y - 30, z - 8, z, rdza); b.pudlo(*sorted((xs + s * (w0 - 172 + 14 * p), xs + s * (w0 - 167 + 14 * p))), y - 20 - G, y - 34, z - 3, z + 1.5, neony[(p * 2 + (s > 0)) % 6])
            for i in range(17): yy = y - 78 - i * 57; q = w0 - 128 + 14 * p; h = los.uniform(26, 72); b.pudlo(*sorted((xs + s * q, xs + s * (q + 80))), yy - 23, yy + 23, z, z + h, (.12, .10, .09, 0) if los.random() < .5 else SZKLO); b.pudlo(*sorted((xs + s * (q - 3), xs + s * q)), yy - 17, yy + 17, z + h * .45, z + h * los.uniform(.62, .9), neony[los.integers(0, 6)])
    for i in range(9): x = xs - 400 + i * 100; b.belka([(x, y - 60 - G * .9, zd + H * .84), (x, y - 40, zd + H * (.93 - .02 * abs(i - 4)))], 15, rdza, 8)
    for i in range(3): b.pudlo(xs - 260 + i * 220, xs - 180 + i * 220, y - 700 + i * 120, y - 250 + i * 190, zd + 4, zd + 44 + 12 * i, (.09, .10, .115, 0)); b.pudlo(xs - 264 + i * 220, xs - 260 + i * 220, y - 690 + i * 120, y - 260 + i * 190, zd + 22, zd + 27, neony[i * 2])
    kol.objects.link(bpy.data.objects.new('Odpływ', b.siatka('Odpływ')))
    for i, (dx, dy, dz, k) in enumerate(((-330, -260, 330, (1.0, .10, .45)), (330, -430, 330, (.40, .18, 1.0)), (0, -760, 420, (.1, .8, 1.0)), (-120, -120, 560, (1.0, .30, .50)))): baza.swiatlo(xs + dx, y + dy, zd + dz, 24, (240, 240), k, (0, .1, -1), na_osi=False)


# ═══ Kaskady ═══
def kask_profil(x):
    """Wysokość Kaskad 0…1 (× 34 poziomy) wzdłuż ringu; maleje ku końcom i za zgięciem tarasu."""
    x = np.asarray(x, float); a, b = U.KASKADY; f = np.clip(U.zgiecie(x / 1000), 0, 1); return gladko(a, a + 3600, x) * gladko(b, b - 5200, x) * np.clip(.72 + .22 * np.sin(x / 2300 + 2.2) + .14 * np.sin(x / 910), .35, 1.0) * gladko(.12, .8, f)


SPADKI = [(6900, 90), (9300, 130), (12250, 110), (15300, 80), (17800, 100), (20650, 300), (24600, 80)]      # siedem źródeł laguny; szósty to Welon na osi widokowej


def g_sciany(f, h):
    k = np.maximum(f, 1e-3) * (np.pi / 2 / P.LUK); R = 1 / k; return P.ZALOM + R * np.sin(np.arccos(np.clip(1 - h / R, -1, 1)))


def kaskady(kol):
    """Hotele-tarasy na łuku ściany: poziomy co 62 m, faliste krawędzie jak w Klifie, ogrody i baseny na wierzchu."""
    import baza, bpy
    x = np.arange(U.KASKADY[0], U.KASKADY[1] + 1, 34.0); f = U.zgiecie(x / 1000); prof = kask_profil(x); DH, N = 62.0, 34; b = B(); st = {}; n = len(x)
    def czolo(k): h = 26 + DH * k; w = 95 + 120 * np.clip(fbm(x / 1300, np.full(n, k * .16), 4, 41) + .45, 0, 1.2) + 210 * np.clip(fbm(x / 620, np.full(n, k * .30), 3, 42) - .12, 0, 1) * 1.6; g = g_sciany(f, np.minimum(h, 2350 / np.maximum(f, .05))) - w; return np.maximum(g, 8530 + 11 * k + 26 * fbm(x / 500, np.full(n, k * .4), 3, 43)), h
    for k in range(N):
        g, h = czolo(k); st[k] = g; jest = prof * N > k; tyl = g_sciany(f, h) + 30 + 60 * (k < 2); gl_d = g_sciany(f, max(h - DH, 0)) if k else np.full(n, 8870.0)
        for c in np.split(np.arange(n), np.nonzero(np.diff(jest.astype(int)))[0] + 1):
            if len(c) < 5 or not jest[c[0]]: continue
            q = lambda gg, hh, c=c: na_scene(x[c], np.broadcast_to(gg, n)[c], np.broadcast_to(hh, n)[c]); wc = q(tyl, h); fasada = [q(g + 15, h - DH), q(g + 13, h - 13), q(g - 3, h - 12), q(g - 3, h - 2), q(g + 7, h), wc]
            zi = fbm(x[c][:-1] / 230, np.full(len(c) - 1, k * .8), 3, 44); wierzch = np.where((zi > -.12)[:, None], ZIEL, KOSC); wierzch[zi > .34] = Q.BASEN
            wisi = fbm(x[c][:-1] / 170, np.full(len(c) - 1, k * 1.7), 3, 45) > -.02; zw = q(g + 1, h - 13 - 30 * np.clip(fbm(x / 90, np.full(n, k * 1.1), 2, 46) + .6, .2, 1.1)); zg_ = q(g - 4, h - 3); m = len(c) - 1; i_ = np.nonzero(wisi)[0]          # zieleń zwisająca z krawędzi: z kanału Kaskady widać od czoła
            b.dodaj(np.stack([zw, zg_]).reshape(-1, 3), np.concatenate([np.stack([i_, i_ + 1, i_ + 1 + len(c)], 1), np.stack([i_, i_ + 1 + len(c), i_ + len(c)], 1)]), (.045, .15, .040, 0))
            for a, kolr in zip(range(5), (SZKLO, LISTWA if k % 3 == 1 else KOSC, BIEL, BIEL, None)): R = np.stack([fasada[a], fasada[a + 1]]); m = len(c) - 1; b.dodaj(R.reshape(-1, 3), np.concatenate([np.stack([np.arange(m), np.arange(m) + 1, np.arange(m) + 1 + len(c)], 1), np.stack([np.arange(m), np.arange(m) + 1 + len(c), np.arange(m) + len(c)], 1)]), kolr if kolr is not None else np.concatenate([wierzch, wierzch]))
    kol.objects.link(bpy.data.objects.new('Kaskady', b.siatka('Kaskady'))); w, kule = [], []; los = np.random.default_rng(6)
    for xs, sz in SPADKI:                                                                                  # wodospady przez wszystkie poziomy aż do laguny
        i = int((xs - x[0]) / 34); K = int(prof[i] * N); tor = []; nad = 0
        if K < 3: continue
        h0 = 26 + DH * (K - 1)
        if xs == 20650: tor += [(-P.BRZEG - (st[K - 1][i] - 40), P.POZIOM + h0 + 1100), (-P.BRZEG - (st[K - 1][i] - 30), P.POZIOM + h0 + 550)]
        for k in range(K - 1, -1, -1): g = st[k][i - 1:i + 2].min(); h = 26 + DH * k; tor += [(-P.BRZEG - g + 14, P.POZIOM + h + 4), (-P.BRZEG - g + 24, P.POZIOM + h - 30)]
        tor += [(-P.BRZEG - 8440, P.POZIOM + 15)]; T = np.array(tor); Pp, X, S, M = _zaslona(xs - sz, xs + sz, T, .62); q = na_scene(Pp[..., 0], -P.BRZEG - Pp[..., 1], Pp[..., 2] - P.POZIOM); w.append((q, X, S, M))
        for _ in range(7): kule.append((na_scene(xs + los.uniform(-sz, sz) * 1.3, 8460 - los.uniform(-60, 120), los.uniform(20, 110)), los.uniform(50, 120)))
        for k in range(2, K, 5): kule.append((na_scene(xs + los.uniform(-sz, sz) * .6, st[k][i] - 30, 26 + DH * k + 10), los.uniform(40, 75)))
    if w: wstaw_spadki(kol, w, 'Źródła')
    if kule: mgielka(kol, kule)
