# STUDIO BUDYNKÓW MIASTA ROZRYWKI: lekka scena (skrawek tarasu z wodą, plażą i zabudową z prostych brył, światło ringu, Ziemia w tle), stałe
# kadry, pomiar trójkątów. Bez bazy miasta: jedna scena to ok. 1–2 GB. Styl i lista budynków: docs/nowa-gra/STYL-miasto-rozrywki.md.
#
#   B="/c/Program Files/Blender Foundation/Blender 5.2/blender.exe"; S=scripts/blender/tor21/koncepcje/rozrywka-budynki/wspolne_studio.py
#   "$B" -b --factory-startup --python-exit-code 1 --python $S -- budynek=hotel_perla kadr=1km pora=noc szer=1280 probki=32          # próba
#   "$B" -b --factory-startup --python-exit-code 1 --python $S -- budynek=hotel_perla kadr=6km,1km,500m,stok pora=dzien,noc            # obrazy końcowe 1920 × 1080
#   "$B" -b --factory-startup --python-exit-code 1 --python $S -- budynek=hotel_perla pomiar=1                                         # sam pomiar, bez karty
#
# budynek= nazwa pliku w kasyna/ hotele/ nabrzeze/ polswiatek/ (moduł z OPIS i zbuduj), `bryla:<id>` — bryła wstępna z bryly_miasta.py, `bryla:miasto` — wszystkie
# kadr=    6km 6km_tele 1km 500m brzeg stok tyl gora spod przod;   własne: "moj=portal:-120,330,40:0,187,15:40;balkon:oko:cel:fov"
# pora=    dzien (światło ringu w grze), zloty (niskie Słońce), noc;   teren= taras brzeg woda stok dol (domyślnie z OPIS)
# p.nazwa=wartość — parametr dla `zbuduj` (p.wysokosc=700);   zwrot=1 — ściany odwrócone tyłem na różowo (w grze ich nie widać)
# sylwetki=1 [tylko=wir,oko] — wszystkie bryły do planszy sylwetek (składa plansza_sylwetek.py);   sasiedzi=proste|miasto|brak;   exr=1, zapis=blend, limit= sekundy próbkowania (30)
# Wynik: .tmp/blender/tor21/rozrywka-budynki/<budynek>/<kadr>-<pora>.png i pomiar.json. Kilka kadrów naraz liczy jeden proces.
#
# Pisanie budynku: moduł importuje `elementy as E`, daje OPIS i `zbuduj(teren, **param)` → lista części (E.czesc + E.zamknij_ekrany()). Studio
# samo zamienia znaczniki drzew na te same obrazki, których używa gra, stawia lampy z E.LAMPY i podgląd na ekranach.
import ast
import importlib
import json
import math
import sys
import time
from pathlib import Path
import numpy as np
import bpy

T0 = time.time()
TU = Path(__file__).resolve().parent
TOR = TU.parents[1]
sys.dont_write_bytecode = True
for k in (TOR / 'wspolne', TOR / 'koncepcje/trasa', TU, *(TU / q for q in ('kasyna', 'hotele', 'nabrzeze', 'polswiatek'))): sys.path.insert(0, str(k))
bpy.ops.wm.read_factory_settings(use_empty=True)                             # przed modułami barw: barwy należą do sceny
import baza                                                                  # noqa: E402
import materialy as M                                                        # noqa: E402
import planeta                                                               # noqa: E402
import zielen                                                                # noqa: E402
from blokada import Blokada, MiejsceBudowy                                   # noqa: E402
from mathutils import Vector                                                 # noqa: E402
import elementy as E                                                         # noqa: E402
from wezly import W                                                          # noqa: E402

ARG = dict(a.split('=', 1) for a in (sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []) if '=' in a)
WYNIKI = baza.WYNIKI / 'rozrywka-budynki'
SZER = int(ARG.get('szer', 1920)); WYS = int(ARG.get('wys', round(SZER * 9 / 16)))
BUDZET = dict(dominanta=60000, powtarzalny=12000)
KODY_ZAJETE = (.28, .70)


def log(*a): print(f'[studio {time.time() - T0:6.1f} s]', *a, flush=True)


# Tonowanie i bloom prosto z render.py, żeby obraz studia nie rozjechał się z obrazami toru i gry.
def _z_render_py(*nazwy):
    zr = (TOR / 'wspolne/render.py').read_text(encoding='utf-8')
    for q in ast.parse(zr).body:
        if isinstance(q, ast.FunctionDef) and q.name in nazwy: exec(ast.get_source_segment(zr, q), globals())
_z_render_py('aces', 'srgb', '_zmniejsz', 'bloom')


# ═══ Pory ═══
# kierunek Słońca, moc, barwa, wypełnienie nieba (mnożnik), światło planety, kierunek Słońca dla kuli planety
PORY = {
    'dzien': dict(sl=(-.70, .30, .645), moc=.74, barwa=(1.0, .955, .89), niebo=.80, wyp=.26, planeta=(-.9697, .2443, 0.0)),
    'zloty': dict(sl=(-.80, .52, .235), moc=.92, barwa=(1.0, .80, .56), niebo=.62, wyp=.20, planeta=(-.92, .10, .20)),
    'noc': dict(sl=(-.80, .52, .235), moc=0.0, barwa=(1, 1, 1), niebo=.34, wyp=.10, planeta=(.985, -.075, .16)),
}


def ustaw_pore(pora):
    q = PORY[pora]; kol = baza._kolekcja('Kosmos')
    for o in list(kol.objects):
        if o.type == 'LIGHT': bpy.data.objects.remove(o)
    planeta.swiat(q['planeta'], .0031)
    # wypełnienie nieba: węzły świata mają stałe barwy, więc mnoży je natężenie tła dla promieni innych niż oko
    t = bpy.context.scene.world.node_tree; bg = next(n for n in t.nodes if n.type == 'BACKGROUND'); lp, mx = t.nodes.new('ShaderNodeLightPath'), t.nodes.new('ShaderNodeMix'); mx.inputs[2].default_value, mx.inputs[3].default_value = q['niebo'], 1.0
    t.links.new(lp.outputs['Is Camera Ray'], mx.inputs[0]); t.links.new(mx.outputs[0], bg.inputs['Strength'])
    if q['moc']: s = planeta.slonce(kol, q['sl'], .0031 if pora == 'dzien' else .012, q['moc']); s.data.color = q['barwa']
    s = planeta.slonce(kol, (-.25, .62, .74), .5, q['wyp']); s.name = 'Wypełnienie'; s.data.color = (.80, .90, 1.0)
    planeta.ustaw_slonce(q['planeta'])
    m = bpy.data.materials.get('Studio · woda')
    if m: m.node_tree.nodes['Noc'].outputs[0].default_value = dict(dzien=.25, zloty=.55, noc=1.0)[pora]
    log('pora', pora)


# ═══ Teren ═══
def mat_gruntu():
    """Piasek, bulwar z płyt, trawa: `m1` = (metry w głąb lądu od brzegu, szerokość plaży, zieleń 0…1), `m2.x` = mokry beton."""
    m, g = M.material('Studio · grunt')
    if g is None: return m
    a, b = g.atrybut('m1'), g.atrybut('m2'); p = g.swiat(); n1, n2, n3 = g.szum(p, 1 / 210, 4, .6), g.szum(p, 1 / 31, 4, .6), g.szum(p, 1 / 4.4, 3, .6)
    piasek = g.mix((.50, .405, .27), (.66, .565, .41), n2 * .6 + n1 * .4) * (.84 + n3 * .30); piasek = g.mix((.25, .195, .125), piasek, g.smooth(1.5, 12, a.x + (n2 - .5) * 9))
    trawa = g.mix((.034, .082, .017), (.085, .140, .036), g.smooth(.36, .64, n1 * .5 + n2 * .5)) * (.66 + n3 * .60)
    bulwar = 1 - g.smooth(100, 116, a.x - a.y); fuga = g.max(g.pas(p.x, 6, .16), g.pas(p.y, 6, .16)); wzor = g.smooth(.44, .56, g.sin(p.x * .105 + g.sin(p.y * .16) * 1.5) * .5 + .5)      # fala na posadzce bulwaru
    plyty = g.mix((.40, .365, .305), (.205, .188, .160), wzor * .62) * (.84 + n2 * .24) * (1 - fuga * .30)
    ulica = g.max(g.pas(p.x + n1 * 46, 190, 15), g.pas(a.x + n1 * 40, 150, 13)); osie = g.max(g.pas(p.x + n1 * 46, 190, .7), g.pas(a.x + n1 * 40, 150, .7)); plac = g.mix((.215, .196, .166), (.125, .116, .102), g.smooth(.38, .62, n2)) * (.82 + n3 * .30); plac = g.mix(g.mix(plac, (.040, .045, .052), ulica), (.30, .27, .20), osie)      # dalej ulice i place
    kolor = g.mix(g.mix(plac, plyty, bulwar), trawa, g.smooth(.42, .58, a.z + (n2 - .5) * .5) * (1 - ulica * (1 - bulwar)))
    kolor = g.mix(piasek, kolor, g.smooth(-2.5, 2.5, a.x - a.y + (n2 - .5) * 7)); mokry = g.mix((.060, .062, .064), (.115, .110, .100), g.smooth(.42, .60, n2)) * (.8 + n3 * .4); kolor = g.mix(kolor, mokry, b.x)
    kaluza = g.smooth(.52, .60, g.szum(p + (31., 7., 0.), 1 / 17, 4, .62)) * b.x
    return M.zakoncz(m, g, kolor, None, g.mix(.88, .06, kaluza), 0.0, g.mix(.2, .8, kaluza))


def mat_wody():
    """Laguna: `m1` = (głębia, metry od brzegu, —). Nocą płytka woda przy brzegu świeci turkusem od dna."""
    m, g = M.material('Studio · woda')
    if g is None: return m
    noc = m.node_tree.nodes.new('ShaderNodeValue'); noc.name = noc.label = 'Noc'; noc.outputs[0].default_value = .25
    a = g.atrybut('m1'); p = g.swiat(); n1, n2 = g.szum(p, 1 / 460, 4, .58), g.szum(p + (90., 40., 0.), 1 / 110, 4, .62); oko = W(g, g.wezel('ShaderNodeCameraData').outputs['View Distance'], 'f'); gl = a.x * (.75 + n1 * .5)
    k = g.mix((.36, .56, .46), (.075, .42, .40), g.smooth(.1, 2.4, gl)); k = g.mix(k, (.014, .255, .30), g.smooth(1.8, 9, gl)); k = g.mix(k, (.006, .125, .205), g.smooth(8, 20, gl)); k = g.mix(k, (.003, .052, .120), g.smooth(18, 46, gl)); k = k * (.80 + n1 * .42)
    rafa = g.smooth(.55, .68, n2) * g.smooth(1.5, 5, gl); k = g.mix(k, (.018, .125, .145), rafa * .5); piana = g.smooth(.50, .62, g.szum(p, 1 / 15, 4, .7)) * (1 - g.smooth(1, 9, a.y)); k = g.mix(k, (.80, .84, .82), piana * .7)
    fala = g.szum(g.vec(p.x, p.y * 1.5, 0), 1 / 21, 4, .6) * 1.0 * (1 - g.smooth(1500, 7000, oko)) + g.szum(p, 1 / 5, 3, .6) * .16 * (1 - g.smooth(200, 1500, oko)); bu = g.wezel('ShaderNodeBump'); bu.inputs['Distance'].default_value = .9; g.wloz(bu.inputs['Height'], fala); N_ = W(g, bu.outputs[0], 'v')
    fr = g.wezel('ShaderNodeFresnel'); fr.inputs[0].default_value = 1.333; g.wloz(fr.inputs['Normal'], N_); di, gs, mx, em, ad = (g.wezel(n) for n in ('ShaderNodeBsdfDiffuse', 'ShaderNodeBsdfAnisotropic', 'ShaderNodeMixShader', 'ShaderNodeEmission', 'ShaderNodeAddShader'))
    g.wloz(di.inputs[0], k); g.wloz(gs.inputs[0], (1., 1., 1.)); g.wloz(gs.inputs['Roughness'], .07 + n2 * .08 + g.smooth(1200, 5000, oko) * .22); g.wloz(gs.inputs['Normal'], N_); g.wloz(mx.inputs[0], g.min(W(g, fr.outputs[0], 'f') * .95, .55 - g.smooth(900, 4200, oko) * .43))
    g.wloz(em.inputs[0], k * (g.exp(gl * -.11) * (1 - g.smooth(30, 210, a.y)) * (.55 + n2 * .6) * W(g, noc.outputs[0], 'f') * .55))
    l = m.node_tree.links.new; l(di.outputs[0], mx.inputs[1]); l(gs.outputs[0], mx.inputs[2]); l(mx.outputs[0], ad.inputs[0]); l(em.outputs[0], ad.inputs[1]); l(ad.outputs[0], g.wezel('ShaderNodeOutputMaterial').inputs[0]); m.cycles.emission_sampling = 'NONE'; return m


gl = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((np.asarray(x, float) - a) / (b - a), 0, 1))
DNO_DOLU = -132.0                                    # posadzka dolnego miasta w terenie „dol”


class Teren:
    """Brzeg y = linia(x), plaża o szerokości plaza(x) i wysokość lądu. `przod` — jak daleko przed środkiem budynku jest woda."""
    def __init__(self, rodzaj='taras', przod=240.0):
        self.rodzaj, self.przod = rodzaj, przod

    def linia(self, x):
        x = np.asarray(x, float); zat = np.exp(-(x / 780.0) ** 4)
        if self.rodzaj == 'dol': return np.zeros_like(x) + self.przod
        y0 = -900.0 if self.rodzaj == 'woda' else self.przod
        return y0 + (1 - zat) * (150 * np.sin(x / 830 + .8) + 60 * np.sin(x / 310) - 60)

    def plaza(self, x):
        if self.rodzaj == 'dol': return 0 * np.asarray(x, float)
        x = np.asarray(x, float); return 62 * gl(420, 640, np.abs(x)) * (1 - gl(1900, 2100, x)) if self.rodzaj != 'woda' else 0 * x + 60

    def ziemia(self, x, v):
        """Wysokość lądu w odległości v ≥ 0 od brzegu."""
        x, v = np.asarray(x, float), np.asarray(v, float); s = self.plaza(x); q = np.clip(s / 30, 0, 1); z = -6.0 * q * (1 - gl(0, np.maximum(s, 1), v)) ** 1.5
        if self.rodzaj == 'stok': z = z + np.maximum(v - self.przod - 40, 0) * .46 * gl(0, 160, v - self.przod - 40) * (1 - .55 * gl(700, 1700, v))
        tyl = np.maximum(v - 2900, 0); return z + 1700 * gl(0, 5200, tyl) + 3 * gl(300, 900, v) * np.sin(x / 260) * np.sin(v / 210)

    def z(self, x, y):
        v = self.linia(x) - np.asarray(y, float); return np.where(v >= 0, self.ziemia(x, np.maximum(v, 0)), E.Z_WODY)


def _os(gesto, koniec, krok, mnoz=1.16):
    a = list(np.arange(0, gesto, krok)); d = krok
    while a[-1] < koniec: d *= mnoz; a.append(a[-1] + d)
    return np.array(a)


def _siatka_pasow(nazwa, X, Y, Z, atr, mat, gora=True):
    n, k = X.shape; i, j = (q.ravel() for q in np.meshgrid(np.arange(n - 1), np.arange(k - 1), indexing='ij')); a = i * k + j; f = np.concatenate([np.stack([a, a + k, a + k + 1], 1), np.stack([a, a + k + 1, a + 1], 1)])
    P = np.stack([X, Y, Z], 2).reshape(-1, 3); nz = np.cross(P[f[:, 1]] - P[f[:, 0]], P[f[:, 2]] - P[f[:, 0]])[:, 2].sum()
    if (nz < 0) == gora: f = f[:, ::-1]
    me = baza.siatka(nazwa, P, f.ravel(), [(q, 'FLOAT_VECTOR', np.asarray(t, np.float32).reshape(-1, 3)) for q, t in atr], mat, plaskie=False); me.shade_smooth(); o = bpy.data.objects.new(nazwa, me); baza._kolekcja('Studio').objects.link(o); return o


def zbuduj_teren(t, zielono=True):
    xs = _os(1100, 11000, 14); xs = np.concatenate([-xs[:0:-1], xs]); v = _os(420, 8800, 7, 1.12); X, V = np.meshgrid(xs, v, indexing='ij'); L = t.linia(xs)[:, None]; S = t.plaza(xs)[:, None] + 0 * V
    ziel = (.56 + .5 * np.sin(X / 97 + 2 * np.sin(V / 71)) * np.sin(V / 53)) * gl(70, 130, V)
    if t.rodzaj == 'stok': ziel = np.maximum(ziel, gl(t.przod + 60, t.przod + 140, V))
    beton = np.stack([0 * X, 0 * X, 0 * X], 2); _siatka_pasow('Studio · ląd', X, L - V, t.ziemia(X, V), [('m1', np.stack([V, S, ziel], 2)), ('m2', beton)], mat_gruntu())
    if t.rodzaj == 'dol': return _dolne(t, xs)
    q = np.clip(t.plaza(xs) / 30, 0, 1)[:, None]; dno = -(14 * (1 - q) + 6.0 * q); vm = _os(260, 11000, 6, 1.13); X, V = np.meshgrid(xs, vm, indexing='ij'); gleb = -(dno - E.Z_WODY) * (1 - q) + q * 2.0 * gl(-30, 60, V) + 26 * gl(20, 520, V) + .3
    _siatka_pasow('Studio · laguna', X, L + V, 0 * X + E.Z_WODY, [('m1', np.stack([gleb, V, 0 * V], 2))], mat_wody())
    # mur nabrzeża z ciepłą linią
    P = np.column_stack([xs, t.linia(xs)])[::-1]; ok = t.plaza(P[:, 0]) < 12
    for a, b in _odc(ok): E.profil(P[a:b + 1], [(0, -15, E.KAMIEN), (0, -2.2, E.CICHA), (.0, -1.6, E.BIEL), (.8, -1.2, E.BIEL), (.8, .9, E.BIEL), (-.8, .9, E.BIEL), (-.8, -.2, None)], False)
    if ok.any(): _dodaj(E.czesc('Studio · nabrzeże'))


def _odc(m):
    m = np.concatenate([[False], np.asarray(m, bool), [False]]); d = np.nonzero(m[1:] != m[:-1])[0]; return [(a, b - 1) for a, b in zip(d[::2], d[1::2]) if b - a > 1]


def _dolne(t, xs):
    """Teren „dol”: bulwar ucięty na y = przod, pod nim otwarta hala dolnego miasta z mokrą posadzką, kanałem i filarami."""
    y0 = t.przod; vs = np.arange(-900, 1500, 30.0); X, Y = np.meshgrid(xs, y0 + vs, indexing='ij'); _siatka_pasow('Studio · dół', X, Y, 0 * X + DNO_DOLU, [('m1', np.stack([0 * X + 500, 0 * X, 0 * X], 2)), ('m2', np.stack([0 * X + 1, 0 * X, 0 * X], 2))], mat_gruntu())
    V = np.stack([0 * X + 9, 0 * X + 400, 0 * X], 2); k = (vs > 170) & (vs < 330); _siatka_pasow('Studio · kanał', X[:, k], Y[:, k], 0 * X[:, k] + DNO_DOLU + .6, [('m1', V[:, k])], mat_wody())
    E.N.pudla([(-7000, 7000, y0 - 900, y0, -13, -.1)], E.BETON, 'g'); E.profil(np.array([(7000, y0), (-7000, y0)]), [(0, -13, E.BETON_J), (0, -9, E.CICHA), (0, -8.4, E.BIEL), (1.4, -5, E.BIEL), (1.4, 1.1, E.BIEL), (.4, 1.1, E.BIEL), (.4, 0, None)], False)
    g = E.los(77)
    for x in np.arange(-2600, 2601, 130.0):
        for y in (y0 - 20, y0 - 210, y0 - 420): E.N.walec(x, y, DNO_DOLU, -13, 6.5, E.BETON_J, 10, 9.0)
    E.dobudowki(np.array([(2600, y0 - 440), (-2600, y0 - 440)]), DNO_DOLU, -30, 460, 5, (6, 20), (12, 34), (5, 14), .65); E.czworokaty([[(-7000, y0 - 460, DNO_DOLU), (7000, y0 - 460, DNO_DOLU), (7000, y0 - 460, -13), (-7000, y0 - 460, -13)]], E.BETON, (0, 1, 0)); _dodaj(E.czesc('Studio · dolne miasto'))
    # targ i ludzie na posadzce dołu: skala i trochę życia
    for r in range(9):                                                       # rzędy straganów w poprzek hali, między filarami
        x, k = -520 + r * 130, float(g.uniform(-.12, .12))
        for i in range(11):
            for s in (1, -1): E.stragan(x + s * 4.6 + k * i * 8, y0 + 96 - i * 11.5, DNO_DOLU, -s * math.pi / 2 + k, r * 31 + i, 7.5)
    x = np.concatenate([g.choice(np.arange(-520, 521, 130), 460) + g.normal(0, 3, 460), g.uniform(-900, 900, 300)]); P = np.column_stack([x, y0 + g.uniform(-60, 150, 760), np.full(760, DNO_DOLU)]); E.ludzie(P, 9); _dodaj(E.czesc('Studio · targ na dole'))
    for i, x in enumerate(np.arange(-1100, 1101, 137.5)): _lampa((x, y0 - (40 if i % 2 else 190), -20), (0, .15, -1), 9.0, (60, 60), ((1.0, .50, .20), (1.0, .10, .42), (1.0, .55, .24), (.30, .16, 1.0))[i % 4])


# ═══ Sąsiedzi, drzewa, jachty ═══
def _dodaj(o, kol='Studio'):
    czesc, miejsca = rozdziel_drzewa(o); baza._kolekcja(kol).objects.link(czesc)
    if len(miejsca): DRZEWA.append(miejsca)
    return czesc


def sasiedzi_proste(t, promien=430.0, ziarno=3, zajete=None):
    """Zabudowa z prostych brył w tym samym rytmie warstw: niska przy budynku, gęsta i wysoka dalej."""
    g = E.los(ziarno); P = []
    for a, b, n in ((promien, 1500, 260), (1500, 4200, 900), (4200, 9000, 1500)):
        x, v = g.uniform(-b, b, n), g.uniform(90, b, n); y = t.linia(x) - v; r = np.hypot(x, np.maximum(np.abs(y) - 60, 0)); ok = (r > a) & (r < b) & (v > t.plaza(x) + 60)
        if t.rodzaj == 'stok': ok &= (np.abs(x) > 700) | (v > 1500)
        P += [(p, q, d) for p, q, d in zip(x[ok], y[ok], r[ok])]
    zaj = np.zeros((0, 3)) if zajete is None else np.asarray(zajete, float)
    for x, y, d in P:
        b = float(g.uniform(24, 46) * (1 + d / 9000)); 
        if len(zaj) and (np.hypot(zaj[:, 0] - x, zaj[:, 1] - y) < zaj[:, 2] + b * 1.15).any(): continue
        zaj = np.vstack([zaj, (x, y, b)]); h = float(g.uniform(50, 130) * (1 + gl(900, 3200, d) * g.uniform(.2, 2.6))); z = float(t.z(x, y)) - 3; ka = float(g.uniform(0, 3)); m = E.w.glazing
        for k, (u0, u1, s) in enumerate(((0, .62, 1.0), (.62, .90, .74), (.90, 1.0, .46))):
            if d > 3800 and k == 2: break
            p = E.elipsa(b * s, b * s * .72, 8 if d < 3000 else 6, x, y, 2.6, ka); E.N.tasma(p, z + h * u0, p, z + h * u1, m, True, 1.0); q = E.odsun(p, 2.4, True); e = z + h * u1; E.N.tasma(p, e - 3, q, e - 3, E.CICHA, True); E.N.tasma(q, e - 3, q, e + 2, E.BIEL, True); E.pokrywa(q, e + 2, E.POSADZKA)
            if d < 2600:
                for j in range(1, int(h * (u1 - u0) / 14)): e2 = z + h * u0 + j * 14; E.N.tasma(p, e2 - 1.4, q, e2 - 1.4, E.SPOD, True); E.N.tasma(q, e2 - 1.4, q, e2 + .9, E.BIEL, True); E.N.tasma(q, e2 + .9, p, e2 + .9, E.BIEL, True)
    _dodaj(E.czesc('Studio · sąsiedzi'))


def otoczenie_zywe(t, promien=330.0, ziarno=5):
    """Palmy na bulwarze, parki, jachty na wodzie: skala dla oka, nie wlicza się do pomiaru budynku."""
    g = E.los(ziarno); x = np.arange(-2600, 2601, 19.0) + g.uniform(-3, 3, 274); s = t.plaza(x)
    if t.rodzaj != 'woda':
        for w_ in (12, 34):
            y = t.linia(x) - s - w_ - g.uniform(0, 3, len(x)); ok = (np.hypot(x, y - t.przod * .5) > promien * .8) | (y > t.przod - 40); E.palmy(np.column_stack([x, y, t.z(x, y)])[ok], (9, 15), ziarno + w_, .35)
        x, v = g.uniform(-1900, 1900, 5200), g.uniform(100, 800, 5200); y = t.linia(x) - v; ok = (np.hypot(x, y) > promien) & (np.sin(x / 97 + 2 * np.sin(v / 71)) * np.sin(v / 53) > -.05); h = g.uniform(9, 19, len(x)); E.N.drzewa(x[ok], y[ok], t.z(x, y)[ok], h[ok] * .42, h[ok], g, 'gesta', None, .08, 'oranzeria', .5)
    if t.rodzaj == 'dol': return _dodaj(E.czesc('Studio · otoczenie'))
    x = g.uniform(-2300, 2300, 60); y = t.linia(x) + g.uniform(60, 1700, 60) ** 1.0; ok = np.hypot(x, y) > promien * 1.05
    for i, (a, b) in enumerate(zip(x[ok], y[ok])): E.jacht(a, b, float(g.choice((24, 36, 52, 85, 130))), float(g.uniform(0, 6.28)), i, zagle=i % 3 == 0)
    q = np.array([(p, t.linia(p) - f * t.plaza(p)) for p in g.uniform(-1900, 1900, 420) for f in (g.uniform(.25, .85),) if t.plaza(p) > 40])
    if len(q): E.parasole(np.column_stack([q, t.z(q[:, 0], q[:, 1])]), 2.6, 2.6, (0, 1, 2)); q = q + g.uniform(-4, 4, q.shape); E.ludzie(np.column_stack([q, t.z(q[:, 0], q[:, 1])]), 4)
    x = g.uniform(-900, 900, 420); v = g.uniform(2, 80, 420); y = t.linia(x) - t.plaza(x) - v; ok = np.hypot(x, y) > 60; E.ludzie(np.column_stack([x, y, t.z(x, y)])[ok], 6); _dodaj(E.czesc('Studio · otoczenie'))


# ═══ Drzewa: znaczniki z `zielen.py` → te same obrazki co w grze (src/3d/tor21/drzewaToru.js) ═══
DRZEWA = []
KAT_DRZEW = baza.REPO / 'assets/terra-nova/tor21-drzewa'


def _tablice(o):
    me = o.data; me.calc_loop_triangles(); n = len(me.loop_triangles); lp = np.empty(3 * n, np.int32); me.loop_triangles.foreach_get('loops', lp); vi = np.empty(3 * n, np.int32); me.loop_triangles.foreach_get('vertices', vi)
    v = np.empty(3 * len(me.vertices), np.float32); me.vertices.foreach_get('co', v); a = me.color_attributes['Color']; c = np.empty(4 * len(a.data), np.float32); a.data.foreach_get('color', c); nl = np.empty(3 * len(me.loops), np.float32); me.corner_normals.foreach_get('vector', nl)
    return v.reshape(-1, 3)[vi], c.reshape(-1, 4)[vi if len(a.data) == len(me.vertices) else lp], nl.reshape(-1, 3)[lp]


def rozdziel_drzewa(o):
    """(obiekt bez zieleni, miejsca drzew n × 10: x, y, z, wysokość, promień, obrót, gatunek, odcień × 3). Oryginał idzie do eksportu bez zmian."""
    p, c, n = _tablice(o); k = c.reshape(-1, 3, 4)[:, 0, 3]; zn = (k > zielen.KOD_DRZEWA - .0001) & (k < zielen.KOD_DRZEWA + len(zielen.GATUNKI) * zielen.SKOK_KODU - .0001); out = zn | (np.abs(k - zielen.KOD_BRYLY) < .0005) | (np.abs(k - zielen.KOD_PODGLADU) < .0005)
    if not out.any(): return o, np.zeros((0, 10))
    z = p.reshape(-1, 3, 3)[zn]; b = z[:, 2] - z[:, 0]; kol = c.reshape(-1, 3, 4)[zn, 0]; miejsca = np.column_stack([z[:, 0], z[:, 1, 2] - z[:, 0, 2], np.hypot(b[:, 0], b[:, 1]), np.arctan2(b[:, 1], b[:, 0]), np.round((kol[:, 3] - zielen.KOD_DRZEWA) / zielen.SKOK_KODU), kol[:, :3] / zielen.BARWA_ZNACZNIKA * 2])
    m = np.repeat(~out, 3)
    if not m.any(): me = bpy.data.meshes.new(o.name + ' · bez drzew')
    else: me = baza.siatka(o.name + ' · bez drzew', p[m], np.arange(m.sum()), [('Color', 'FLOAT_COLOR', c[m])], baza.material_kodow(), plaskie=False); me.shade_smooth(); me.normals_split_custom_set_from_vertices(n[m].tolist())
    q = bpy.data.objects.new(o.name + ' · bez drzew', me)
    for f in o.keys(): q[f] = o[f]
    return q, miejsca


def mat_drzew():
    m, g = M.material('Studio · drzewa')
    if g is None: return m
    def im(n):
        i = bpy.data.images.load(str(KAT_DRZEW / n), check_existing=True); i.colorspace_settings.name = 'Non-Color'; return i
    uv = W(g, g.wezel('ShaderNodeUVMap').outputs[0], 'v'); ks = lambda i: g.tekstura(im('ksztalt.webp'), g.vec((uv.x + i) * (1 / 3), uv.y))[0].x; ton = g.atrybut('ton'); pr, go, d = g.atrybut('prawo'), g.atrybut('gora'), g.atrybut('oko')
    b = g.tekstura(im('barwa.webp'), uv)[0]; barwa = g.pow(b, (2.2, 2.2, 2.2)) * ton * 1.75; nx, ny = ks(0) * 2 - 1, ks(1) * 2 - 1; N_ = g.norm(pr * nx + go * ny + d * g.sqrt(g.max(1 - nx * nx - ny * ny, .02))); al = g.step(.42, ks(2))
    M.zakoncz(m, g, barwa, barwa * (.030, .032, .026), .8, 0.0, .1, przezr=1 - al); g.wloz(next(q for q in m.node_tree.nodes if q.type == 'BSDF_PRINCIPLED').inputs['Normal'], N_); return m


def obrazki(oko):
    """Jedna siatka obrazków zwróconych do oka, dla bieżącej kamery."""
    st = bpy.data.objects.get('Studio · drzewa')
    if st: me = st.data; bpy.data.objects.remove(st); bpy.data.meshes.remove(me)
    if not DRZEWA: return
    D = np.concatenate(DRZEWA); O = json.loads((KAT_DRZEW / 'drzewa.json').read_text(encoding='utf-8')); G = O['gatunki']; K, Z = O['komorka'], O['zapas'] - 1; wiersze = math.ceil(len(G) / O['kolumny']) * len(O['wysokosci']); kolumn = O['kolumny'] * O['strony']; zap = (K - 2 * Z) / (K - 2 * O['zapas'])
    P0, h = D[:, :3], D[:, 3]; g = D[:, 6].astype(int); prom = np.array([q['promien'] for q in G])[g]; sz = D[:, 4] / prom; ku = np.asarray(oko, float) - P0 - np.column_stack([0 * h, 0 * h, h * .5]); od = np.linalg.norm(ku, axis=1); d = ku / od[:, None]; pr = np.column_stack([-d[:, 1], d[:, 0], 0 * h]); pr /= np.maximum(np.linalg.norm(pr, axis=1, keepdims=True), 1e-6); go = np.cross(d, pr)
    el = np.degrees(np.arcsin(np.clip(d[:, 2], 0, 1))); ie = np.clip(np.floor(np.where(el < 30, el / 30, (el - 30) / 35 + 1) + .5), 0, 2).astype(int); s = np.floor(((np.arctan2(d[:, 1], d[:, 0]) - D[:, 5]) / (2 * math.pi) + 2) % 1 * O['strony'] + .5).astype(int) % O['strony']
    a = np.array([q['a'] for q in G])[g] * zap; kad = np.array([q['kadry'] for q in G])[g, ie]; pion = h * (1 - np.sin(np.radians(np.array(O['wysokosci'])[ie]))) + sz * np.sin(np.radians(np.array(O['wysokosci'])[ie])); V, U = [], []; kol, wie = (g % O['kolumny']) * O['strony'] + s, g // O['kolumny'] * len(O['wysokosci']) + ie
    for cx, cy in ((-1, -1), (1, -1), (1, 1), (-1, 1)): V.append(P0 + d * (np.minimum(h, sz) * .16)[:, None] + pr * (cx * a * sz)[:, None] + go * ((kad[:, 0] + cy * kad[:, 1] * zap) * pion)[:, None]); U.append(np.column_stack([(kol + (Z / K if cx < 0 else 1 - Z / K)) / kolumn, 1 - (wie + (1 - Z / K if cy < 0 else Z / K)) / wiersze]))
    n = len(D); V, U = np.stack(V, 1).reshape(-1, 3), np.stack(U, 1).reshape(-1, 2); f = (np.array([0, 1, 2, 0, 2, 3])[None] + 4 * np.arange(n)[:, None]).ravel(); r4 = lambda q: np.repeat(q, 4, 0); me = baza.siatka('Studio · drzewa', V, f, [('ton', 'FLOAT_VECTOR', r4(D[:, 7:10])), ('prawo', 'FLOAT_VECTOR', r4(pr)), ('gora', 'FLOAT_VECTOR', r4(go)), ('oko', 'FLOAT_VECTOR', r4(d))], mat_drzew())
    me.uv_layers.new(name='UVMap').uv.foreach_set('vector', U[f].astype(np.float32).ravel()); o = bpy.data.objects.new('Studio · drzewa', me); baza._kolekcja('Studio').objects.link(o)


# ═══ Lampy i podgląd ekranów ═══
def _lampa(p, kier, moc, rozmiar, barwa):
    l = bpy.data.lights.new('Lampa', 'AREA'); l.shape = 'RECTANGLE'; l.size, l.size_y = rozmiar; l.color = barwa; l.energy = math.pi * rozmiar[0] * rozmiar[1] * moc; o = bpy.data.objects.new('Lampa', l); baza._kolekcja('Studio').objects.link(o); o.location = p; o.rotation_mode = 'QUATERNION'; o.rotation_quaternion = Vector(kier).to_track_quat('-Z', 'Y'); o.visible_camera = False


def mat_ekranu(plansza, moc, wys):
    """Podgląd treści bez zdjęć: wzór liczony w metrach ekranu. W grze obraz daje moduł propagandy, w siatce ekran jest zgaszony."""
    m, g = M.material(f'Studio · ekran {plansza} {moc} {wys:.0f}')
    if g is None: return m
    uv = W(g, g.wezel('ShaderNodeUVMap').outputs[0], 'v'); u, v = uv.x / wys, 1 - uv.y; n = g.szum(g.vec(u * .5, v * .5, 3.0), 1.6, 4, .55)
    if plansza == 'karty':                                                    # rzędy złotych rombów na karminie
        a, b = g.abs(g.fract(u * 1.1) - .5), g.abs(v - .5); romb = 1 - g.smooth(.27, .29, a * 1.1 + b * .62); srodek = 1 - g.smooth(.15, .165, a * 1.1 + b * .62); k = g.mix((.23, .010, .022), (1.0, .56, .17), romb); k = g.mix(k, (.55, .020, .035), srodek); k = k + (1.0, .50, .15) * g.pas(v - .06, 1.0, .03)
    elif plansza == 'cekiny':                                                 # cekiny: siatka krążków, przez które idzie fala jasności
        q = g.vec(g.fract(u * 14) - .5, g.fract(v * 14) - .5, 0); dysk = 1 - g.smooth(.36, .44, g.len(q)); los_ = g.hash(g.floor(u * 14), g.floor(v * 14)); fal = g.smooth(-.2, 1.0, g.sin(g.floor(u * 14) * .16 + g.floor(v * 14) * .24 + n * 6)); k = g.mix((.10, .012, .06), (1.0, .28, .22), fal) * (dysk * (los_ * .7 + .45)) + (1.0, .75, .45) * (g.step(.965, los_) * dysk * .8)
    else:                                                                     # fala: warstwy morza od granatu po koral
        k = (.006, .030, .075)
        for i, (c, h) in enumerate((((1.0, .40, .22), .83), ((.88, .17, .22), .69), ((.10, .50, .56), .52), ((.030, .28, .40), .35), ((.010, .11, .22), .18))): y = h + (g.sin(u * (1.7 + i * .43) + i * 1.9) * .5 + g.sin(u * (3.9 - i * .37) + i) * .22) * .10; k = g.mix(k, c, 1 - g.smooth(y - .006, y + .006, v)); k = k + (1.0, .86, .66) * ((1 - g.smooth(.004, .013, g.abs(v - y))) * .55)
    e = g.wezel('ShaderNodeEmission'); g.wloz(e.inputs[0], k * moc); m.node_tree.links.new(e.outputs[0], g.wezel('ShaderNodeOutputMaterial').inputs[0]); m.cycles.emission_sampling = 'AUTO'; return m


def _ekran(o):
    if o.get('ekran'): o.data.materials.clear(); o.data.materials.append(mat_ekranu(o['plansza'], o['moc'], o['wys']))
    return o


# ═══ Budynek i pomiar ═══
def wczytaj(nazwa):
    if nazwa.startswith('bryla:'): import bryly_miasta; return bryly_miasta.modul(nazwa[6:])
    plik = next((p for k in ('kasyna', 'hotele', 'nabrzeze', 'polswiatek') for p in [TU / k / f'{nazwa}.py'] if p.exists()), None)
    if not plik: raise SystemExit(f'Nie ma budynku {nazwa}; są: ' + ', '.join(sorted(p.stem for k in ('kasyna', 'hotele', 'nabrzeze', 'polswiatek') for p in (TU / k).glob('*.py'))))
    return importlib.import_module(nazwa)


def parametry():
    wyn = {}
    for k, v in ARG.items():
        if not k.startswith('p.'): continue
        try: wyn[k[2:]] = json.loads(v)
        except ValueError: wyn[k[2:]] = v
    return wyn


def pomiar(czesci, opis, lampy=0):
    """Trójkąty poziomu 0 bez zieleni (w grze drzewa to obrazki), wymiary, kody zajęte, udział barwnych akcentów w powierzchni."""
    suma, drz, lo, hi, tab, pole, akc, zle, swiatlo = 0, 0, np.full(3, 1e9), np.full(3, -1e9), [], 0.0, 0.0, set(), 0.0
    for o in czesci:
        p, c, _ = _tablice(o); k = c.reshape(-1, 3, 4)[:, 0]; a = k[:, 3]; ziel = (a > .005) & (a < .0135); d = int(((a > zielen.KOD_DRZEWA - .0001) & (a < .0135)).sum()); t = p.reshape(-1, 3, 3)[~ziel]; k, a = k[~ziel], a[~ziel]; suma += len(t); drz += d; tab.append((o.name, len(t), d))
        if not len(t): continue
        lo, hi = np.minimum(lo, t.min((0, 1))), np.maximum(hi, t.max((0, 1))); s = np.linalg.norm(np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0]), axis=1) / 2; pole += s.sum(); sw = a > .55; swiatlo += s[sw].sum()
        rgb = k[:, :3]; mx = rgb.max(1); naj = rgb.argmax(1); nasyc = (mx - rgb.min(1)) / np.maximum(mx, 1e-6); cieply = (naj == 0) & (rgb[:, 1] > rgb[:, 0] * .30) & (rgb[:, 2] < rgb[:, 1]); basen = (np.abs(a - .61) < .004) & (naj == 2); akc += s[sw & (nasyc > .55) & ~cieply & ~basen].sum(); zle |= {round(float(q), 3) for q in np.unique(a) if min(abs(q - z) for z in KODY_ZAJETE) < .012}
    b = opis.get('budzet') or BUDZET[opis['rola']]; wyn = dict(budynek=opis['nazwa'], rola=opis['rola'], trojkaty=suma, budzet=b, drzewa=drz, lampy=lampy, wymiary=[round(float(q), 1) for q in hi - lo], dol=round(float(lo[2]), 1), gora=round(float(hi[2]), 1), udzial_swiatla=round(float(swiatlo / max(pole, 1)), 4), udzial_akcentow=round(float(akc / max(pole, 1)), 4), kody_zajete=sorted(zle), czesci=[dict(nazwa=n, trojkaty=t, drzewa=d) for n, t, d in tab])
    log(f'POMIAR {opis["nazwa"]}: {suma} trójkątów z {b}' + (' — ZA DUŻO' if suma > b else '') + f', drzew {drz}, lamp {lampy}, wymiary {wyn["wymiary"]} m, z {wyn["dol"]}…{wyn["gora"]}, świeci {wyn["udzial_swiatla"]:.1%}, akcenty {wyn["udzial_akcentow"]:.1%}' + (' — WIĘCEJ NIŻ 3%' if wyn['udzial_akcentow'] > .03 and opis['zespol'] != 'polswiatek' else '') + (f', KODY ZAJĘTE {wyn["kody_zajete"]}' if zle else ''))
    for n, t, d in tab: log(f'   {n}: {t}' + (f' + {d} drzew' if d else ''))
    return wyn


# ═══ Kadry ═══
def kadr(nazwa, H, t, dol=0.0):
    """Kamera kadru dla budynku o wysokości H: (oko, cel, fov, rzut równoległy [m] albo None). Odległości rosną dla dominant wyższych niż 700 m."""
    s = max(1.0, H / 620.0); m = lambda x, y, z=0.0: np.array((x, y, max(z, float(t.z(x, y)) + 12)), float); sr = np.array((0, 0, H * .46))
    return {'6km': (np.array((-3700., 4700., 1900.)), np.array((0, 0, H * .30)), 50, None), '6km_tele': (np.array((-3700., 4700., 1900.)), sr, 15 if H < 800 else 22, None),      # oko gry nad kanałem: 2 km nad tarasem
            '1km': (m(-520 * s, 860 * s, 300 * s), sr * .92, 50, None), '500m': (m(-300, 400, 95 + H * .16), np.array((0, 0, H * .34)), 56, None), 'brzeg': (np.array((-190 * s, t.przod + 330 * s, 22.)), np.array((0, 0, H * .40)), 58, None),
            'stok': (m(560 * s, -760 * s, 520 * s), np.array((-40, 130, H * .30)), 46, None), 'tyl': (m(420 * s, -900 * s, 260 * s), sr, 46, None), 'gora': (np.array((-260 * s, 420 * s, 1150 * s)), np.array((0, 30, H * .2)), 40, None),
            'spod': (np.array((-210., t.przod + 330., DNO_DOLU + 62)), np.array((20, 0, -40.)), 52, None), 'przod': (np.array((0, 6000., (H + dol) / 2)), np.array((0, 0, (H + dol) / 2)), 0, max(H - dol, 300) * 1.12)}[nazwa]


def kamera(oko, cel, fov, orto=None):
    p = np.asarray(cel, float) - oko; st = bpy.context.scene.camera
    if st: bpy.data.objects.remove(st)
    k = dict(oko=np.asarray(oko, float), przod=p / np.linalg.norm(p), gora=(0, 0, 1.0), fov=fov or 50); o = baza.ustaw_kamere(k, SZER, WYS)
    if orto: o.data.type = 'ORTHO'; o.data.sensor_fit = 'VERTICAL'; o.data.ortho_scale = orto
    o.data.clip_start = 2.0; return o


def ustaw_cycles(probki, limit):
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; c = sc.cycles
    if ARG.get('gpu') != '0':
        pr = bpy.context.preferences.addons['cycles'].preferences; pr.compute_device_type = 'OPTIX'; pr.get_devices()
        for d in pr.devices: d.use = d.type == 'OPTIX'
        c.device = 'GPU'
    c.samples = probki; c.use_adaptive_sampling = True; c.adaptive_threshold = .014; c.adaptive_min_samples = 16; c.time_limit = limit; c.use_denoising = True; c.denoiser = 'OPENIMAGEDENOISE'; c.denoising_use_gpu = ARG.get('gpu') != '0'; c.denoising_input_passes = 'RGB_ALBEDO_NORMAL'; c.denoising_prefilter = 'ACCURATE'
    c.max_bounces, c.diffuse_bounces, c.glossy_bounces, c.transmission_bounces, c.transparent_max_bounces = 4, 2, 2, 0, 48; c.sample_clamp_indirect = 3.0; c.caustics_reflective = c.caustics_refractive = False; c.use_auto_tile = False; c.blur_glossy = 1.0; c.use_light_tree = True; sc.view_settings.view_transform = 'Raw'; sc.render.film_transparent = ARG.get('tlo') == '0'


def renderuj(plik):
    exr = plik.with_suffix('.exr'); plik.parent.mkdir(parents=True, exist_ok=True); sc = bpy.context.scene; r = sc.render.image_settings; r.file_format = 'OPEN_EXR'; r.color_mode = 'RGBA' if sc.render.film_transparent else 'RGB'; r.color_depth = '16'; sc.render.filepath = str(exr)
    with Blokada(log=log): t = time.time(); bpy.ops.render.render(write_still=True); t = time.time() - t
    im = bpy.data.images.load(str(exr)); im.colorspace_settings.name = 'Non-Color'; px = np.empty(4 * SZER * WYS, np.float32); im.pixels.foreach_get(px); px = px.reshape(WYS, SZER, 4); o = np.nan_to_num(px[..., :3], nan=0, posinf=60); wy = srgb(aces(bloom(o) if not sc.render.film_transparent else o)); al = px[..., 3].copy(); bpy.data.images.remove(im)
    out = bpy.data.images.new('wynik', SZER, WYS, alpha=bool(sc.render.film_transparent)); out.colorspace_settings.name = 'Non-Color'; q = np.ones((WYS, SZER, 4), np.float32); q[..., :3] = wy; q[..., 3] = al if sc.render.film_transparent else 1; out.pixels.foreach_set(q.ravel()); out.filepath_raw = str(plik); out.file_format = 'PNG'; out.save(); bpy.data.images.remove(out)
    if ARG.get('exr') != '1': exr.unlink()
    log(f'{plik.name}: render {t:.1f} s, średnia jasność {float((np.clip(wy, 0, 1) @ np.array([.2126, .7152, .0722])).mean()):.3f}')


def _zwrot():
    m, g = M.material('Studio · zwrot'); t = m.node_tree
    if g is None: return m
    geo = t.nodes.new('ShaderNodeNewGeometry'); e = t.nodes.new('ShaderNodeEmission'); n = W(g, geo.outputs['Normal'], 'v'); g.wloz(e.inputs[0], g.mix(g.vec(.32, .32, .32) * (.5 + .5 * g.abs(n.z)) + n * .06, (2.5, .02, 1.2), W(g, geo.outputs['Backfacing'], 'f'))); t.links.new(e.outputs[0], t.nodes.new('ShaderNodeOutputMaterial').inputs[0]); return m


def sylwetki():
    """Wszystkie budynki po kolei: rzut równoległy od wody na przezroczystym tle, jedna skala (`skala` px na metr). Składa je plansza_sylwetek.py."""
    global SZER, WYS
    import bryly_miasta as B; kat = WYNIKI / 'sylwetki'; kat.mkdir(parents=True, exist_ok=True); sk = float(ARG.get('skala', .72)); tylko = [q for q in ARG.get('tylko', '').split(',') if q]; ARG['tlo'] = '0'; ustaw_cycles(int(ARG.get('probki', 48)), 12); pora = ARG.get('pora', 'zloty').split(',')[0]; ustaw_pore(pora); opis = {}
    for id_ in B.LISTA:
        if tylko and id_ not in tylko: continue
        for o in list(baza._kolekcja('Koncepcja').objects) + list(baza._kolekcja('Studio').objects): bpy.data.objects.remove(o)
        DRZEWA.clear(); E.LAMPY.clear(); E.EKRANY.clear(); mod = wczytaj('hotel_perla') if id_ == 'perla' else B.modul(id_); cz = None
        if id_ in B.BOKIEM:
            with E.N.obrot_z(0, 0, 0, -math.pi / 2): B.LISTA[id_][0]()
            cz = [E.czesc('Bryła · ' + id_)] + E.zamknij_ekrany()
        cz = cz or mod.zbuduj(teren='taras'); q = pomiar(cz, mod.OPIS, 0)
        for o in cz: _ekran(_dodaj(o, 'Koncepcja'))
        for l in E.LAMPY: _lampa(*l)
        k = sk * float(dict(lisc=4, krople=2.5).get(id_, 1)); dol, gora = q['dol'], q['gora']; pts = np.concatenate([_tablice(o)[0] for o in cz if len(o.data.vertices)]); x0, x1 = float(pts[:, 0].min()) - 12, float(pts[:, 0].max()) + 12; SZER = int(round((x1 - x0) * k / 2)) * 2; WYS = int(round((gora - dol + 24) * k / 2)) * 2; oko = np.array(((x0 + x1) / 2, 7000.0, (gora + dol) / 2))
        o = kamera(oko, oko - (0, 7000, 0), 0, max(WYS, SZER) / k); o.data.sensor_fit = 'AUTO'; obrazki(oko); bpy.context.view_layer.update(); renderuj(kat / f'{id_}-{pora}.png'); opis[id_] = dict(x0=x0, x1=x1, dol=dol - 12, gora=gora + 12, px=k, trojkaty=q['trojkaty'], wymiary=q['wymiary'])
        p = kat / 'opis.json'; st = json.loads(p.read_text(encoding='utf-8')) if p.exists() else {}; st.update(opis); p.write_text(json.dumps(st, ensure_ascii=False, indent=1), encoding='utf-8')


def main():
    if ARG.get('sylwetki') == '1': return sylwetki()
    nazwa = ARG.get('budynek', 'hotel_perla'); mod = wczytaj(nazwa); opis = mod.OPIS; rodz = ARG.get('teren', opis.get('teren', 'taras')); kat = WYNIKI / nazwa.replace(':', '-'); kat.mkdir(parents=True, exist_ok=True)
    E.LAMPY.clear(); E.EKRANY.clear(); czesci = mod.zbuduj(teren=rodz, **parametry()); lampy = list(E.LAMPY); log('budynek gotowy'); q = pomiar(czesci, opis, len(lampy)); (kat / 'pomiar.json').write_text(json.dumps(q, ensure_ascii=False, indent=1), encoding='utf-8')
    if ARG.get('pomiar') == '1': return
    H = max(q['gora'], 60.0); t = Teren(rodz, float(ARG.get('przod', opis.get('przod', 240.0))))
    for o in czesci:
        _ekran(_dodaj(o, 'Koncepcja'))
    for l in lampy: _lampa(*l)
    czysto = ARG.get('tlo') == '0'
    if not czysto:
        zbuduj_teren(t); otoczenie_zywe(t, float(opis.get('promien', 330.0))); s = ARG.get('sasiedzi', 'proste')
        if s == 'proste': sasiedzi_proste(t, float(opis.get('promien', 330.0)) + 60)
        if s == 'miasto':
            import bryly_miasta
            for o in bryly_miasta.miasto(t, nazwa): _ekran(_dodaj(o))
            sasiedzi_proste(t, 420.0, 3, bryly_miasta.zajete(t))
        planeta.zbuduj(baza.DANE / 'planeta21', baza._kolekcja('Kosmos'), 1900.0); log('scena gotowa, drzew', sum(map(len, DRZEWA)))
    ustaw_cycles(int(ARG.get('probki', 64)), float(ARG.get('limit', 30)))
    if ARG.get('zwrot') == '1': bpy.context.view_layer.material_override = _zwrot()
    for pora in ARG.get('pora', 'dzien').split(','):
        ustaw_pore(pora)
        if czysto: bpy.context.scene.world.cycles_visibility.camera = True
        v3 = lambda s: np.array([float(q) for q in s.split(',')]); wlasne = {n: (v3(a), v3(b), float(f), None) for n, a, b, f in (z.split(':') for z in ARG.get('moj', '').split(';') if z)}
        for k in [z for z in ARG.get('kadr', '' if wlasne else '1km').split(',') if z] + list(wlasne):
            oko, cel, fov, orto = wlasne[k] if k in wlasne else kadr(k, H, t, q['dol'])
            kamera(oko, cel, fov, orto); obrazki(oko); bpy.context.view_layer.update()
            if ARG.get('zapis') == 'blend': bpy.ops.wm.save_as_mainfile(filepath=str(kat / f'{k}.blend'), compress=True)
            renderuj(kat / f'{k}-{pora}{"-zwrot" if ARG.get("zwrot") == "1" else ""}.png')
    log('koniec')


if __name__ == '__main__':
    if ARG.get('pomiar') == '1': main()
    else:
        with MiejsceBudowy(ile=2, log=log): main()
