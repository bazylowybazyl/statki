# WIDOWISKO PALMA NOVA · obrazy dla krytyków: podłoga i hologram na budynku ze wspólnego studia (rozrywka-budynki/wspolne_studio.py, tylko czytane).
#   B="/c/Program Files/Blender Foundation/Blender 5.2/blender.exe"
#   "$B" -b --factory-startup --python-exit-code 1 --python studio_swiatla.py -- zestaw=wir [szer=960 probki=24 limit=12] [ujecia=po-noc,ruch-1]
# Jedna scena na proces, wszystkie ujęcia zestawu po kolei; pamięć i kartę bierze przez MiejsceBudowy i Blokada jak studio.
# Wynik: .tmp/miasto-rozrywki/atrakcje/swiatla/<zestaw>-<ujęcie>.png (próby z szer < 1600 w proby/).
import math
import sys
from pathlib import Path

MOJE = Path(__file__).resolve().parent; STUDIO = MOJE.parent / 'rozrywka-budynki/wspolne_studio.py'; sys.dont_write_bytecode = True
_moj = __file__; __file__ = str(STUDIO)                                         # studio liczy ścieżki od siebie
exec(compile(STUDIO.read_text(encoding='utf-8').split("\nif __name__ == '__main__':")[0], str(STUDIO), 'exec'), globals())      # funkcje studia jako __main__: moduły budynków szukają ich właśnie tam
__file__ = _moj; sys.path.insert(0, str(MOJE)); sys.path.insert(0, str(MOJE.parent / 'miasto-rozrywki'))
import podlogi as PD                                                            # noqa: E402
import hologramy as HG                                                          # noqa: E402
import kasyno_czesci as C                                                       # noqa: E402

WY = baza.REPO / '.tmp/miasto-rozrywki/atrakcje/swiatla' / ('' if SZER >= 1600 else 'proby')
MOC = dict(dzien=.05, zloty=.25, noc=1.0)                                       # ile światła pól widać o danej porze
# zestaw: budynek studia, podłoga, hologram, promień wolny od sąsiadów, ujęcia (nazwa, pora, kadr, podłoga?, tryb, t, hologram?)
K1 = '1km'; RUCH = ((-1000, 1650, 1250), (0, 110, 20), 46)
ZESTAWY = dict(
    wir=dict(budynek='wir', podloga='wir', hologram='zeton', wolne=700, ujecia=[
        ('przed-dzien', 'dzien', K1, False, None, 0, False), ('po-dzien', 'dzien', K1, True, 'oddech', 3.0, False), ('przed-noc', 'noc', K1, False, None, 0, False), ('po-noc', 'noc', K1, True, 'oddech', 3.0, False),
        ('ruch-1', 'noc', RUCH, True, 'zapowiedz', 2.0, False), ('ruch-2', 'noc', RUCH, True, 'zapowiedz', 7.5, False), ('ruch-3', 'noc', RUCH, True, 'zapowiedz', 10.6, False),
        ('hologram', 'noc', ((-1300, 2100, 600), (0, 0, 820), 50), True, 'oddech', 3.0, True), ('bulwar', 'noc', ((-520, -150, 8), (-200, 240, 60), 62), True, 'oddech', 3.0, False)]),
    wachlarz=dict(budynek='wachlarz', podloga='wachlarz', hologram='karty', wolne=820, ujecia=[('podloga', 'noc', ((-900, 1500, 1250), (0, 260, 120), 46), True, 'fala', 3.3, False), ('hologram', 'noc', ((-760, 1350, 240), (0, 120, 300), 50), True, 'oddech', 3.0, True)]),
    lodzik=dict(budynek='lodzik', podloga='lodzik', hologram=None, wolne=480, ujecia=[('podloga', 'noc', ((-800, 1300, 1150), (0, 40, 60), 48), True, 'oddech', 3.0, False)]),
    meduza=dict(budynek='meduza', podloga='meduza', hologram='meduza', wolne=520, ujecia=[('podloga', 'noc', ((-560, 900, 820), (0, 40, 60), 48), True, 'fala', 3.3, False), ('hologram', 'noc', ((-620, 1050, 330), (0, 0, 400), 50), True, 'oddech', 3.0, True)]),
    perla=dict(budynek='hotel_perla', podloga='perla', hologram=None, wolne=400, ujecia=[('podloga', 'noc', ((-520, 860, 620), (0, 30, 90), 48), True, 'oddech', 3.0, False)]),
    manta=dict(budynek='terminal_manta', podloga=None, hologram='rejs', wolne=840, kw=dict(x0=96.0, y0=-322.0), ujecia=[('hologram', 'noc', ((1950, 300, 560), (120, -560, 780), 50), False, None, 6.5, True)]),
)


# ═══ Materiały ═══
def mat_podlogi(woda=False):
    """Pole: szklane płyty 3 m nad diodami, mosiężna listwa na brzegu. Atrybuty: swiatlo (wzór), baza (dzień), pp (u, v w polu), wym (szer., głęb. [m], los)."""
    m, g = M.material('Widowisko · podłoga' + (' pod wodą' if woda else ''))
    if g is None: return m
    moc = m.node_tree.nodes.new('ShaderNodeValue'); moc.name = moc.label = 'Moc'; moc.outputs[0].default_value = 1.0; mo = W(g, moc.outputs[0], 'f')
    sw, ba, pp, wy = g.atrybut('swiatlo'), g.atrybut('baza'), g.atrybut('pp'), g.atrybut('wym'); du = g.min(pp.x, 1 - pp.x) * wy.x; dv = g.min(pp.y, 1 - pp.y) * wy.y; d = g.min(du, dv)
    if woda:                                                                    # 3 m pod lustrem: bez listew, brzegi pól rozmyte przez wodę, barwa przesunięta ku turkusowi
        k = g.mix(ba, (.02, .20, .24), .6); e = sw * (g.smooth(0, 14, d) * .8 + .2) * (.22, .62, .66) * mo; return _swieci(M.zakoncz(m, g, k, e, .06, 0.0, .6))
    fuga = 1 - g.smooth(PD.FUGA * .7, PD.FUGA, d); plyta = g.max(g.pas(pp.x * wy.x, PD.PLYTA, .07), g.pas(pp.y * wy.y, PD.PLYTA, .07)); n = g.hash(g.floor(pp.x * wy.x / PD.PLYTA) + wy.z * 91, g.floor(pp.y * wy.y / PD.PLYTA))
    k = g.mix(ba * (.90 + n * .14) * (1 - plyta * .22), tuple(PD.MOSIADZ), fuga); e = sw * ((1 - fuga) * (1 - plyta * .55) * (.82 + n * .26) * g.smooth(PD.FUGA, PD.FUGA + 2.5, d)) * mo
    return _swieci(M.zakoncz(m, g, k, e, g.mix(.07, .30, fuga), fuga, .55))


def _swieci(m): m.cycles.emission_sampling = 'AUTO'; return m                   # podłoga ma barwić cokół i ludzi


def mat_hologramu(napis=False):
    """Światło dodane do tła. Napis świeci tylko licem na zewnątrz, inaczej przez obręcz widać go drugi raz od tyłu, w lustrze."""
    m, g = M.material('Widowisko · hologram' + (' napis' if napis else ''))
    if g is None: return m
    t = m.node_tree; e, tr, ad = (t.nodes.new(n) for n in ('ShaderNodeEmission', 'ShaderNodeBsdfTransparent', 'ShaderNodeAddShader')); g.wloz(e.inputs[0], g.atrybut('swiatlo') * (1 - W(g, g.wezel('ShaderNodeNewGeometry').outputs['Backfacing'], 'f')) if napis else g.atrybut('swiatlo')); t.links.new(e.outputs[0], ad.inputs[0]); t.links.new(tr.outputs[0], ad.inputs[1]); t.links.new(ad.outputs[0], t.nodes.new('ShaderNodeOutputMaterial').inputs[0]); return _swieci(m)


# ═══ Podłoga ═══
def postaw_podloge(nazwa, t):
    q = PD.PODLOGI[nazwa]; woda = bool(q.get('woda')); F = PD.pola(nazwa, None if woda else PD.maska_studia(nazwa, t.linia, t.plaza)); V = F['V']; z = np.full(len(V), E.Z_WODY + .30) if woda else t.z(V[:, 0], V[:, 1]) + .45; pv = F['pole_v'].astype(int)
    me = baza.siatka('Podłoga · ' + nazwa, np.column_stack([V, z]), F['F'].ravel(), [('swiatlo', 'FLOAT_VECTOR', np.zeros((len(V), 3))), ('baza', 'FLOAT_VECTOR', PD.posadzka(F)[pv]), ('pp', 'FLOAT_VECTOR', np.column_stack([F['uv'], 0 * z])), ('wym', 'FLOAT_VECTOR', np.column_stack([F['w'], F['d'], F['h']])[pv])], mat_podlogi(woda), plaskie=True)
    o = bpy.data.objects.new(me.name, me); baza._kolekcja('Koncepcja').objects.link(o); o.visible_shadow = False; zycie = None
    if not woda:                                                                # kolejność od krawędzi: bulwar z palmami, fontanny, aleje wejść, ludzie na polach
        g = E.los(71); zz = lambda P: np.column_stack([P, t.z(P[:, 0], P[:, 1]) + .5]); b = F['rodzaj'] == 1; P = np.column_stack([F['x'][b], F['y'][b]]); E.palmy(zz(P[::1]), (11, 17), 5, .0)
        s = (F['rodzaj'] == 0) & (np.abs(F['u'] - .55) < .06); i = np.nonzero(s)[0][::max(1, int(s.sum() / 9))]
        for x, y in zip(F['x'][i], F['y'][i]): C.fontanna(x, y, float(t.z(x, y)) + .5, 13, 8, 16)
        pl = np.nonzero(F['rodzaj'] == 0)[0]; j = g.choice(pl, 1500); P = np.column_stack([F['x'][j] + g.uniform(-.4, .4, 1500) * F['w'][j], F['y'][j] + g.uniform(-.4, .4, 1500) * F['d'][j]]); E.ludzie(zz(P), 12)
        j = g.choice(pl, 70); E.palma_w_donicy(zz(np.column_stack([F['x'][j], F['y'][j]])), (8, 12), 3, 1.8)
        zycie = _dodaj(E.czesc('Podłoga · życie'), 'Koncepcja')
    return F, o, zycie


def ustaw_wzor(F, o, tryb, t, zdarzenie=None):
    k = PD.wzor(F, t, tryb, zdarzenie); o.data.attributes['swiatlo'].data.foreach_set('vector', k[F['pole_v'].astype(int)].astype(np.float32).ravel()); o.data.update(); return PD.udzial(F, t, tryb, zdarzenie)


# ═══ Hologram: rury z linii, tarcze, obręcz napisu z punktów, snop ═══
def _rury(linie, gr=1.0):
    Vs, Fs, Cs = [], [], []; n0 = 0
    for P, r, barwa, moc in linie:
        P = np.asarray(P, float)
        if moc <= .01 or len(P) < 2: continue
        d = np.gradient(P, axis=0); d /= np.maximum(np.linalg.norm(d, axis=1, keepdims=True), 1e-9); a = np.cross(d, (0, 0, 1.0)); zl = np.linalg.norm(a, axis=1) < .05; a[zl] = np.cross(d[zl], (1.0, 0, 0)); a /= np.linalg.norm(a, axis=1, keepdims=True); b = np.cross(d, a)
        V = np.concatenate([P + (a * c + b * s) * r * gr for c, s in ((1, 0), (0, 1), (-1, 0), (0, -1))]); n = len(P); i = np.arange(n - 1)
        for k in range(4): p, q = k * n + i, ((k + 1) % 4) * n + i; Fs.append(np.stack([p, q, q + 1], 1) + n0); Fs.append(np.stack([p, q + 1, p + 1], 1) + n0)
        Vs.append(V); Cs.append(np.tile(np.asarray(barwa) * moc, (len(V), 1))); n0 += len(V)
    return Vs, Fs, Cs, n0


def postaw_hologram(id_, t, **kw):
    for o in [o for o in bpy.data.objects if o.name.startswith('Hologram')]: me = o.data; bpy.data.objects.remove(o); bpy.data.meshes.remove(me)
    if id_ is None: return
    B = HG.bryla(id_, t, **kw); Vs, Fs, Cs, n0 = _rury(B['linie'])
    for P, barwa, moc in B.get('tarcze', []): n = len(P) - 1; i = np.arange(1, n); Vs.append(P); Fs.append(np.stack([0 * i, i, i + 1], 1) + n0); Cs.append(np.tile(np.asarray(barwa) * moc, (len(P), 1))); n0 += len(P)
    if B.get('napis'):
        tekst, c, R, wys, barwa, obrot = B['napis']; a, v = HG.znaki_napisu(tekst, wys, R, obrot); da, dv = wys / 32 / R * .55, wys / 32 * .55; n = len(a)
        Q = np.stack([np.stack([c[0] + R * np.cos(a + sa * da), c[1] + R * np.sin(a + sa * da), c[2] + v + sv * dv], 1) for sa, sv in ((-1, -1), (1, -1), (1, 1), (-1, 1))], 1).reshape(-1, 3); i = np.arange(n) * 4
        me = baza.siatka('Hologram napis · ' + id_, Q, np.concatenate([np.stack([i, i + 1, i + 2], 1), np.stack([i, i + 2, i + 3], 1)]).ravel(), [('swiatlo', 'FLOAT_VECTOR', np.tile(np.asarray(barwa) * 3.0, (len(Q), 1)))], mat_hologramu(True), plaskie=True); on = bpy.data.objects.new(me.name, me); baza._kolekcja('Koncepcja').objects.link(on); on.visible_shadow = False
        for dz in (-.12, 1.12): Vr, Fr, Cr, k = _rury([(HG.okrag(c + (0, 0, wys * dz), R, np.array((1., 0, 0)), np.array((0, 1., 0)), 72), .9, barwa, 1.6)]); Vs += Vr; Fs += [f + n0 for f in Fr]; Cs += Cr; n0 += k
    if B.get('snop'):
        c0, r0, c1, r1, barwa = B['snop']; a = np.linspace(0, HG.TAU, 41)[:-1]; ko = np.stack([np.cos(a), np.sin(a), 0 * a], 1); V = np.concatenate([np.asarray(c0, float) + ko * r0, np.asarray(c1, float) + ko * r1]); i = np.arange(40); j = (i + 1) % 40
        Vs.append(V); Fs.append(np.concatenate([np.stack([i, j, j + 40], 1), np.stack([i, j + 40, i + 40], 1)]) + n0); Cs.append(np.concatenate([np.tile(np.asarray(barwa) * .07, (40, 1)), np.tile(np.asarray(barwa) * .012, (40, 1))])); n0 += 80
    me = baza.siatka('Hologram · ' + id_, np.concatenate(Vs), np.concatenate(Fs).ravel(), [('swiatlo', 'FLOAT_VECTOR', np.concatenate(Cs))], mat_hologramu(), plaskie=True); o = bpy.data.objects.new(me.name, me); baza._kolekcja('Koncepcja').objects.link(o); o.visible_shadow = False


_SP, _OZ = sasiedzi_proste, otoczenie_zywe


def sprzataj():
    """Poprzedni budynek znika, zanim powstanie następny: w pamięci jest zawsze jedna scena."""
    for kol in ('Koncepcja', 'Studio'):
        for o in list(baza._kolekcja(kol).objects):
            me = o.data; bpy.data.objects.remove(o)
            if isinstance(me, bpy.types.Mesh) and me.users == 0: bpy.data.meshes.remove(me)      # bez orphans_purge: zabrałby barwy palety
    DRZEWA.clear(); E.LAMPY.clear(); E.EKRANY.clear()
    globals().update(sasiedzi_proste=_SP, otoczenie_zywe=_OZ, _nabrzeze=False)      # moduł nabrzeża podmienia te funkcje pod swój budynek
    if 'nab' in sys.modules: sys.modules['nab'].ZAJETE.clear()


def zestaw(id_, pierwszy):
    Z = ZESTAWY[id_]; nazwa = Z['budynek']; mod = wczytaj(nazwa); opis = mod.OPIS; rodz = opis.get('teren', 'taras'); czesci = mod.zbuduj(teren=rodz); lampy = list(E.LAMPY); q = pomiar(czesci, opis, len(lampy)); H = max(q['gora'], 60.0); t = Teren(rodz, float(opis.get('przod', 240.0)))
    for o in czesci: _ekran(_dodaj(o, 'Koncepcja'))
    for l in lampy: _lampa(*l)
    zbuduj_teren(t); otoczenie_zywe(t, float(opis.get('promien', 330.0)))
    if Z['wolne']: sasiedzi_proste(t, float(Z['wolne']))
    if pierwszy: planeta.zbuduj(baza.DANE / 'planeta21', baza._kolekcja('Kosmos'), 1900.0)
    przed = list(DRZEWA); F = o = zycie = None; po = przed
    if Z['podloga']:
        F, o, zycie = postaw_podloge(Z['podloga'], t); moje = DRZEWA[len(przed):]; cx, cy = F['x'], F['y']
        def poza(D): d = np.hypot(D[:, 0, None] - cx[None], D[:, 1, None] - cy[None]).min(1); return D[d > 34]      # drzewa parku ustępują podłodze
        po = [poza(D) for D in przed] + moje
    log(id_, 'scena gotowa'); tylko = [u for u in ARG.get('ujecia', '').split(',') if u]; pora0 = None
    for nazwa_u, pora, kd, jest, tryb, czas, holo in Z['ujecia']:
        if tylko and nazwa_u not in tylko: continue
        try:
            if pora != pora0: ustaw_pore(pora); pora0 = pora
            if o is not None:
                o.hide_render = not jest
                if zycie is not None: zycie.hide_render = not jest
                DRZEWA[:] = po if jest else przed
                for m in bpy.data.materials:
                    if m.name.startswith('Widowisko · podłoga'): m.node_tree.nodes['Moc'].outputs[0].default_value = MOC[pora] * float(ARG.get('moc', 1))
                if jest: log(f'{nazwa_u}: {tryb} t = {czas}, świeci {ustaw_wzor(F, o, tryb, czas, 5 if tryb == "zapowiedz" else None):.0%} pól')
            postaw_hologram(Z['hologram'] if holo else None, czas, **Z.get('kw', {})); oko, cel, fov, orto = kadr(kd, H, t, q['dol']) if isinstance(kd, str) else (np.array(kd[0], float), np.array(kd[1], float), kd[2], None)
            kamera(oko, cel, fov, orto); obrazki(oko); bpy.context.view_layer.update(); renderuj(WY / f'{id_}-{nazwa_u}.png')
        except Exception:
            import traceback; log('BŁĄD ujęcia', id_, nazwa_u); traceback.print_exc()
    postaw_hologram(None, 0)


def main():
    ustaw_cycles(int(ARG.get('probki', 64)), float(ARG.get('limit', 30)))
    for i, id_ in enumerate(ARG.get('zestaw', 'wir').split(',')):
        try: sprzataj(); zestaw(id_, i == 0)
        except Exception:
            import traceback; log('BŁĄD zestawu', id_); traceback.print_exc()
    log('koniec')


with MiejsceBudowy(ile=2, log=log): main()
