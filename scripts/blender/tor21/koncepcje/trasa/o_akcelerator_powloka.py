# POWŁOKA „AKCELERATORA”: ten sam słownik kodów alfy i te same tekstury co wspólny materiał koncepcji (materialy.przesla), z trzema różnicami, które
# w grze są kilkoma działaniami w TSL (bez nowych tekstur i atrybutów):
#   1. osłony są gładką ceramiką: rysunek blachy słabszy, za to podział na płyty 88 × 33 m z drobną różnicą tonu i cienką szczeliną,
#   2. kod 0,17 (miedź i mosiądz) to metal: odbija Słońce, planetę i pole, zamiast wyglądać jak pomarańczowy lakier,
#   3. szorstkość ceramiki 0,40 zamiast 0,52; kod 0,06 (rury, zbiorniki, posadzki) bez podziału na płyty.
import numpy as np
import bpy
import baza
import materialy as M


def powloka():
    m, g = M.material('TN Akcelerator')
    if g is None: return m
    kat = baza.WSPOLNE
    rgb, kod = g.barwa('Color'); p, n = g.obiekt(), g.normalna_lok()
    uv = M._rzut(g, p, n); blacha = g.tekstura(M.obraz('blacha', kat / 'blacha.png'), uv / 412.0)[0].x
    v = uv.y / 33.0; u = uv.x / 88.0 + g.hash(g.vec(g.floor(v), 7.0, 1.0)) * 5.0       # rzędy przesunięte losowo, jak poszycie okrętu, nie jak mur
    kom = g.vec(g.floor(u), g.floor(v), 3.0); ton = g.hash(kom)
    fu, fv = g.abs(g.fract(u) - .5), g.abs(g.fract(v) - .5)
    szew = g.max(g.step(.4964, fu), g.step(.4905, fv))
    gladkie = g.step(kod, .05)                                                # płyty tylko na osłonach i metalu konstrukcji
    ark = (blacha * .34 + .80) * g.mix(1.0, (ton * .13 + .935) * (1 - szew * .30), gladkie)
    k = rgb * ark
    metal = g.rowne(kod, .17, .03)
    swieci = g.step(.55, kod); moc = g.mix(.64, 1.89, g.step(.77, kod)) + g.step(.98, kod) * 1.05
    fas = g.rowne(kod, .35, .03); oranz = g.rowne(kod, .47, .026)
    szyba, wnetrza = M._biura(g, p, n, M.obraz('biura', kat / 'biura.png'), .1)
    e = g.mix(g.mix(k * .021, wnetrza * 1.25, fas), (.086, .048, .019), oranz); e = g.mix(e, rgb * moc, swieci)
    c = g.mix(g.mix(g.mix(k * 1.07, szyba, fas), (.05, .04, .025), oranz), (0.0, 0.0, 0.0), swieci)
    gladko = g.max(fas, oranz)
    M.zakoncz(m, g, c, e, szorst=g.mix(g.mix(.40, .40, metal), .16, gladko), metal=metal * .78, odbicie=g.mix(.45, .8, gladko))
    m.cycles.emission_sampling = 'AUTO'
    return m


KAT_GLADKI, KAT_MIEDZI = 31.0, 62.0                    # krawędź łagodniejsza od tego kąta [°] cieniuje się gładko; miedź to okrągłe przewody


def czesc(nazwa, rodzaj, **dane):
    """Część ze wszystkiego, co jest w buforze warsztatu, z gładkimi normalnymi: rury, uzwojenia i kadłuby są okrągłe bez dodatkowych
    trójkątów. Wierzchołki łączą się tylko w obrębie jednej barwy, twarde krawędzie zostają z kąta między ścianami."""
    import warsztat as w
    kl = list(dict.fromkeys(w.M)); nr = {k: i for i, k in enumerate(kl)}; kol = np.array([(*w.pal[k].diffuse_color[:3], w.KODY.get(k, 0.0)) for k in kl])
    tr, tm = [], []
    for f, k in zip(w.F, w.M): tr += [(f[0], f[i], f[i + 1]) for i in range(1, len(f) - 1)]; tm += [nr[k]] * (len(f) - 2)
    V, tr, tm = np.array(w.V, float), np.array(tr), np.array(tm); w.V.clear(); w.F.clear(); w.M.clear()
    klucz = np.concatenate([np.round(V[tr.ravel()] * 50).astype(np.int64), np.repeat(tm, 3)[:, None]], 1)
    _, pierw, odw = np.unique(klucz, axis=0, return_index=True, return_inverse=True); idx = odw.reshape(-1, 3)
    dobre = (idx[:, 0] != idx[:, 1]) & (idx[:, 1] != idx[:, 2]) & (idx[:, 0] != idx[:, 2])
    me = baza.siatka(nazwa, V[tr.ravel()[pierw]], idx[dobre].ravel(), [('Color', 'FLOAT_COLOR', kol[np.repeat(tm, 3)[pierw]])], powloka(), plaskie=False)
    me.update(calc_edges=True); me.shade_smooth(); tm = tm[dobre]; n = len(me.polygons)
    e = np.empty(3 * n, np.int32); me.loops.foreach_get('edge_index', e); no = np.empty(3 * n, np.float32); me.polygons.foreach_get('normal', no); no = no.reshape(-1, 3)
    kol_e = np.argsort(e, kind='stable'); es, ps = e[kol_e], (kol_e // 3); ile = np.bincount(es, minlength=len(me.edges)); od = np.concatenate([[0], np.cumsum(ile)[:-1]])
    ostra = np.ones(len(me.edges), bool); dwa = np.nonzero(ile == 2)[0]; p, q = ps[od[dwa]], ps[od[dwa] + 1]
    prog = np.cos(np.radians(np.where(np.abs(kol[tm[p], 3] - .17) < .01, KAT_MIEDZI, KAT_GLADKI))); ostra[dwa] = (no[p] * no[q]).sum(1) < prog
    at = me.attributes.new('sharp_edge', 'BOOLEAN', 'EDGE'); at.data.foreach_set('value', ostra)
    o = bpy.data.objects.new(nazwa, me); o['rodzaj'] = rodzaj
    for k, x in dane.items(): o[k] = x
    return o
