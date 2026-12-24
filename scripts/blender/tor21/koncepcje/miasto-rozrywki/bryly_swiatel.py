# MIASTO ROZRYWKI · podłogi świetlne i hologramy w Blenderze. Obrazy, miejsca i kształty: swiatla.py; tu materiały i siatki.
import math
import numpy as np
import baza
import materialy as M
import przyroda as P
import swiatla as W
import uklad as U
from siatki import kol

NOC = False                                          # ustawia zdjecia.noc(): ekrany w pełnej mocy, hologramy słabsze, bo niebo i miasto są ciemne


def _swieci(m, jak='AUTO'): m.cycles.emission_sampling = jak; return m
def _wartosc(m, g, nazwa, v):
    from wezly import W as Wz
    n = g.wezel('ShaderNodeValue'); n.name = n.label = nazwa; n.outputs[0].default_value = v; return Wz(g, n.outputs[0], 'f')


def mat_podlogi(woda=False):
    """Ekran w posadzce: szklane płyty 3 m nad diodami, mosiężna listwa na brzegu pola. Atrybuty: swiatlo, baza, pp (u, v w polu), wym (szerokość, głębokość pola [m])."""
    m, g = M.material('PN · podłoga świetlna' + (' pod wodą' if woda else ''))
    if g is None: return m
    mo = _wartosc(m, g, 'Moc', W.MOC_DNIA); sw, ba, pp, wy = g.atrybut('swiatlo'), g.atrybut('baza'), g.atrybut('pp'), g.atrybut('wym'); du, dv = g.min(pp.x, 1 - pp.x) * wy.x, g.min(pp.y, 1 - pp.y) * wy.y; d = g.min(du, dv)
    if woda: k = g.mix(ba, (.02, .24, .30), .55); return _swieci(M.zakoncz(m, g, k, sw * (g.smooth(0, 10, d) * .45 + .55) * (.42, .80, .86) * mo, .06, 0.0, .6))      # trzy metry wody: barwy ciągną ku turkusowi, brzegi pól rozmyte
    fuga = 1 - g.smooth(W.FUGA * .7, W.FUGA, d); plyta = g.max(g.pas(pp.x * wy.x, W.PLYTA, .07), g.pas(pp.y * wy.y, W.PLYTA, .07)); n = g.hash(g.floor(pp.x * wy.x / W.PLYTA) + wy.x * 7.1, g.floor(pp.y * wy.y / W.PLYTA) + wy.y * 3.7)
    k = g.mix(ba * (.92 + n * .12) * (1 - plyta * .20), (.50, .34, .12), fuga); e = sw * ((1 - fuga) * (1 - plyta * .45) * (.88 + n * .20) * (.55 + .45 * g.smooth(W.FUGA, W.FUGA + 2.2, d))) * mo; return _swieci(M.zakoncz(m, g, k, e, g.mix(.30, .30, fuga), fuga, .06))                  # szkło antyrefleksyjne: odblask Słońca i nabrzeża nie może wybielać obrazu


def podlogi(t=3.0, tryby=None, zdarzenia=None):
    """Wszystkie podłogi miasta w chwili t; `tryby` = {nazwa: tryb}."""
    import bpy
    for o in [o for o in bpy.data.objects if o.name.startswith('PN podłoga')]: me = o.data; bpy.data.objects.remove(o); bpy.data.meshes.remove(me)
    for n, q in W.PODLOGI.items():
        K = W.komorki(n); V = K['Q'].reshape(-1, 3); m = len(K['Q']); i = np.arange(m)[:, None] * 4; F = np.concatenate([i + np.array([0, 1, 2]), i + np.array([0, 2, 3])]); Vs = P.na_scene(V[:, 0], V[:, 1], V[:, 2]); nz = np.cross(Vs[F[:, 1]] - Vs[F[:, 0]], Vs[F[:, 2]] - Vs[F[:, 0]])[:, 2]; F[nz < 0] = F[nz < 0][:, ::-1]
        me = baza.siatka('PN podłoga · ' + n, Vs, F.ravel(), [('swiatlo', 'FLOAT_VECTOR', W.barwy(K, t, (tryby or {}).get(n, 'obraz'), (zdarzenia or {}).get(n))), ('baza', 'FLOAT_VECTOR', W.powierzchnia(K, t)), ('pp', 'FLOAT_VECTOR', np.column_stack([K['uv'].reshape(-1, 2), np.zeros(4 * m)])), ('wym', 'FLOAT_VECTOR', np.column_stack([np.repeat(K['wym'], 4, 0), np.zeros(4 * m)]))], mat_podlogi(bool(q.get('woda'))), plaskie=True); o = bpy.data.objects.new(me.name, me); kol().objects.link(o); o.visible_shadow = False
    ustaw_moc()


def ustaw_moc():
    import bpy
    for m in bpy.data.materials:
        if m.name.startswith('PN · podłoga świetlna'): m.node_tree.nodes['Moc'].outputs[0].default_value = W.MOC_NOCY if NOC else W.MOC_DNIA
        if m.name.startswith('PN · hologram'): m.node_tree.nodes['Moc'].outputs[0].default_value = .80 if NOC else 1.0


def mat_hologramu(napis=False):
    """Światło na częściowo zasłoniętym tle: `krycie` mówi, ile tła zostaje. Barwę niesie atrybut."""
    m, g = M.material('PN · hologram' + (' napis' if napis else ''))
    if g is None: return m
    from wezly import W as Wz
    t = m.node_tree; mo = _wartosc(m, g, 'Moc', 1.0); e, tr, ad = (g.wezel(n) for n in ('ShaderNodeEmission', 'ShaderNodeBsdfTransparent', 'ShaderNodeAddShader'))
    if napis: lic = 1 - Wz(g, g.wezel('ShaderNodeNewGeometry').outputs['Backfacing'], 'f'); g.wloz(e.inputs[0], g.atrybut('swiatlo') * (mo * lic)); g.wloz(tr.inputs[0], g.vec(1, 1, 1) * (1 - g.atrybut('krycie').x * lic))
    else: g.wloz(e.inputs[0], g.atrybut('swiatlo') * mo); g.wloz(tr.inputs[0], g.vec(1, 1, 1) * (1 - g.atrybut('krycie').x))
    t.links.new(e.outputs[0], ad.inputs[0]); t.links.new(tr.outputs[0], ad.inputs[1]); t.links.new(ad.outputs[0], g.wezel('ShaderNodeOutputMaterial').inputs[0]); return _swieci(m, 'NONE')


def hologramy(t=3.0, ktore=None, okret=1e9):
    import bpy
    for o in [o for o in bpy.data.objects if o.name.startswith('PN hologram')]: me = o.data; bpy.data.objects.remove(o); (bpy.data.meshes.remove(me) if me.users == 0 else None)
    for n in ktore if ktore is not None else W.HOLOGRAMY:
        k = dict(okret=okret) if n == 'fortuna' else {}
        for co in ('bryla', 'napisy'):
            V, F, C = W.trojkaty_hologramu(n, t, co=co, **k)
            if not len(V): continue
            Vs = P.na_scene(V[:, 0], V[:, 1], V[:, 2]); F = F.copy()
            if co == 'napisy': nz = np.cross(Vs[F[:, 1]] - Vs[F[:, 0]], Vs[F[:, 2]] - Vs[F[:, 0]]); m = nz[:, 0] > 0; F[m] = F[m][:, ::-1]      # licem ku −x, skąd nadlatuje gracz
            me = baza.siatka(f'PN hologram · {n} {co}', Vs, F.ravel(), [('swiatlo', 'FLOAT_VECTOR', C[:, :3]), ('krycie', 'FLOAT_VECTOR', np.repeat(C[:, 3:], 3, 1))], mat_hologramu(napis=co == 'napisy'), plaskie=True); o = bpy.data.objects.new(me.name, me); kol().objects.link(o); o.visible_shadow = False
    ustaw_moc()


def zycie_podlog():
    """Palmy w donicach na zewnętrznej krawędzi podłóg i kępy między wstęgami: obrazki drzew, te same co na bulwarze."""
    import wzory
    L = np.random.default_rng(83)
    for n in ('wir', 'meduza', 'wachlarz', 'grzywacz'):
        K = W.komorki(n); c = K['Q'].mean(1); u = K['u'].reshape(-1, 4).mean(1); i = np.nonzero((u > .955) | (np.abs(u - .60) < .018))[0]; i = L.permutation(i)[:260]; wzory.sadz(c[i, 0], c[i, 1], c[i, 2] - .3, 15, dict(palma=5, daktylowiec=3), los=L)


_MASKA = None
def pod_podloga(x, g):
    """Czy punkt leży na podłodze świetlnej (raster 12 m): tam nie rosną zwykłe drzewa i nie stoją parasole."""
    global _MASKA
    if _MASKA is None:
        _MASKA = np.zeros((1100, 3400), bool)
        for n, q in W.PODLOGI.items():
            if q.get('woda') or n in ('przystan', 'zagiel'): continue
            Q = W.komorki(n)['Q'][..., :2].reshape(-1, 2); i, j = ((Q[:, 1] + 1000) / 12).astype(int), ((Q[:, 0] + 1500) / 12).astype(int); _MASKA[i, j] = True
    i, j = ((np.asarray(g) + 1000) / 12).astype(int), ((np.asarray(x) + 1500) / 12).astype(int); ok = (i >= 0) & (i < 1100) & (j >= 0) & (j < 3400); return ok & _MASKA[np.clip(i, 0, 1099), np.clip(j, 0, 3399)]
