# LĄD TERRA NOVY: ten sam generator co w grze (src/game/ringSzeroki/teren.js), przepisany na numpy, z jedną zmianą projektu:
# przy dolnej ścianie góry schodzą do tarasu zamiast urywać się na krawędzi (`ZEJSCIE`). Metry tylko w tym pliku, na zewnątrz kilometry.
import numpy as np
import bpy
from bryly import Bufor, gladko, obiekt
from miara import R, OBWOD, KAT_R01
from wezly import Graf, W

SEED = np.uint32((21 * 1664525 ^ 0x216c80b) & 0xffffffff)
GORA, DOL, LICO, PLECY = -4330.0, -150000.0, -6000.0, 4000.0
SZER = GORA - DOL
O = OBWOD * 1000
PRZELECZ, POWROT, S_RONDA, Z_RONDA = 2060000.0, 2460000.0, 2040000.0, -95000.0
TARAS, ZEJSCIE = 650.0, (3200.0, 11500.0)         # wysokość gruntu przy ścianie i pas, w którym góry do niej schodzą

g01 = lambda t: np.where(t <= 0, 0, np.where(t >= 1, 1, t * t * (3 - 2 * t)))
mix = lambda a, b, t: a + (b - a) * t


def _imul(a, b): return (a.astype(np.uint64) * np.uint64(b) & np.uint64(0xffffffff)).astype(np.uint32)


def szum(u, v, n, seed):
    x = u * n; i = np.floor(x); j = np.floor(v); a = (i - np.floor(i / n) * n).astype(np.int64); b = np.where(a + 1 == n, 0, a + 1); f, h = g01(x - i), g01(v - j); s = np.uint32(int(seed) & 0xffffffff); r = []
    for rog in range(4):
        k = _imul((b if rog & 1 else a).astype(np.uint32), 1597334677) ^ _imul((j.astype(np.int64) + (rog >> 1)).astype(np.uint32), 3812015801) ^ s; k = _imul(k ^ (k >> np.uint32(16)), 0x7feb352d); k = _imul(k ^ (k >> np.uint32(15)), 0x846ca68b); r.append((k ^ (k >> np.uint32(16))).astype(np.float64) / 4294967296)
    return mix(mix(r[0], r[1], f), mix(r[2], r[3], f), h)


def probka(s, d):
    """s, d w metrach (d od dolnej krawędzi). → wysokość, pole wody (+ w wodzie), wilgotność"""
    luk = s - np.round(s / O) * O; u = luk / O; v = d * .001; S = lambda a, b, n, k: szum(a, b, n, int(SEED) + k)
    do = SZER - (7300 + GORA) * g01((luk - 303000) / 6800) * g01((1623000 - luk) / 6800); odl = np.minimum(np.abs(luk - PRZELECZ), np.abs(luk - POWROT)); przel = 1 - g01((odl - 18000) / 12500)
    duze, mokro, skos = S(u, v / 55, 601, 0), S(u + .092, v / 26, 1297, 1), S(u, v / 17, 1987, 2) - .5; x = u + (skos * 8400 + (duze - .5) * 15700) / O; y = v + 9 * (mokro - .5)
    grzbiet, rysa, rumosz, drobne = S(x, y / 12, 3263, 3), S(x + y * 430 / O, y / 6.7, 7963, 4), S(x - y * 255 / O, y / 2.45, 20231, 5), S(x, y / .67, 59879, 6)
    brzeg = v; pas = brzeg + (duze - .5) * 12 + skos * 7; gory = (1 - g01((pas - 7) / 19)) * (1 - g01((brzeg - 27) / 8)) * (1 - przel); lancuch = 1 - np.abs(2 * grzbiet - 1 + .26 * (rysa - .5) + .12 * (rumosz - .5)); gran = 1 - np.abs(2 * rysa - 1 + .23 * (rumosz - .5)); skala = 1 - np.abs(2 * rumosz - 1); faldy = .59 * lancuch + .26 * gran + .11 * skala + .04 * drobne
    sciana = 1 - g01(brzeg / 6.2); szczyt = np.minimum(7970, 1700 + 3000 * duze + 4200 * faldy); masyw = mix(180 + 6180 * faldy * faldy + 570 * skos, np.maximum(4050, szczyt), sciana)
    dolina = S(x + y * 630 / O + (rysa - .5) * 2600 / O, (y + 2.2 * rumosz) / 28, 853, 7); rzeka = (dolina - .50 + .016 * (drobne - .5)) * 27800; rozlew = g01((mokro + .24 * skos - .56) / .31); koryto = (.009 + rozlew * .115) * 27800; jezioro = (mokro + .34 * (rysa - .5) + .14 * (rumosz - .5) - .823) * 19300
    prog = gory * 7300 + 8000 * (1 - g01((do - d) / 10500)); dx, dy = luk - S_RONDA, d + DOL - Z_RONDA; plac = 1 - g01((np.sqrt(dx * dx + dy * dy) - 15300) / 3400); woda = np.maximum(koryto - np.abs(rzeka), jezioro) - prog - plac * 15000
    stok = g01(-woda / 5200); pag = 125 + 1480 * duze * duze * (.18 + .82 * faldy) + 540 * skos + 225 * (rysa - .5) + 93 * (rumosz - .5) + 31 * (drobne - .5); grunt = 54 + np.maximum(0, -woda * .031) * (1 - stok) + stok * np.maximum(36, pag); skraj = 1 - g01((do - d) / 11900); wzg = mix(np.minimum(1980, grunt + skraj * (180 + 1290 * faldy)), masyw, gory)
    h = mix(wzg, 210, plac); las = plac + .53 * mokro + .31 * rysa + .38 * rumosz + .23 * (drobne - .5)
    k = g01((d - ZEJSCIE[0]) / (ZEJSCIE[1] - ZEJSCIE[0])); h = mix(np.minimum(h, TARAS), h, k); woda = woda - (1 - k) * 9000; return h, woda, las, do


def szum_d(u, v, n, seed):
    """Szum z pochodnymi po obu osiach (na komórkę), piąty stopień wygładzenia."""
    x = u * n; i = np.floor(x); j = np.floor(v); a = (i - np.floor(i / n) * n).astype(np.int64); b = np.where(a + 1 == n, 0, a + 1); fx, fy = x - i, v - j; s = np.uint32(int(seed) & 0xffffffff); r = []
    for rog in range(4):
        k = _imul((b if rog & 1 else a).astype(np.uint32), 1597334677) ^ _imul((j.astype(np.int64) + (rog >> 1)).astype(np.uint32), 3812015801) ^ s; k = _imul(k ^ (k >> np.uint32(16)), 0x7feb352d); k = _imul(k ^ (k >> np.uint32(15)), 0x846ca68b); r.append((k ^ (k >> np.uint32(16))).astype(np.float64) / 4294967296)
    f = lambda t: t * t * t * (t * (t * 6 - 15) + 10); df = lambda t: 30 * t * t * (t * (t - 2) + 1); A, B, C, D = r; p, q = f(fx), f(fy); k1, k2, k3 = B - A, C - A, A - B - C + D
    return A + k1 * p + k2 * q + k3 * p * q, (k1 + k3 * q) * df(fx), (k2 + k3 * p) * df(fy)


def rzezba(s, d, h, woda):
    """Dodatek projektu do generatora gry: grzbiety i doliny jak po erozji, od 15 km do 0,5 km, wysokie na wyżynach, łagodne na nizinach. Przy wodzie i pod ścianą zanika.
    Strome miejsce grubszej oktawy wygasza drobniejsze, stąd ostre granie i gładkie dna. → (wysokość, wyżynność 0…1, grzbietowość 0…1)"""
    luk = s - np.round(s / O) * O; u = luk / O; v = d * .001; S = lambda a, b, n, k: szum(a, b, n, int(SEED) + k); km = O / 1000
    w1, w2 = S(u, v / 19, 2203, 21) - .5, S(u + .31, v / 19, 2203, 22) - .5; x, y = u + w1 * 7 / km, v + w2 * 7; wyz = g01((S(u, v / 46, 911, 23) * .65 + S(u, v / 21, 2003, 24) * .35 - .33) / .24)
    suma, a, dx, dy = 0.0, 1.0, 0.0, 0.0; dlf = 13.0; waga = 1.0
    for k in range(7):
        n, p, q = szum_d(x + y * (.37 * k % 1 - .4) / km, y / dlf + 7.3 * k, int(round(km / dlf)), int(SEED) + 30 + k); dx, dy = dx + p * waga, dy + q * waga; w = a * n / (1 + dx * dx + dy * dy); suma = suma + w; a *= .55; waga *= .78; dlf *= .50
    suma = np.clip((suma - .12) / .95, 0, 1.3); dod = wyz * 2300 * suma ** 1.15 + (1 - wyz) * 420 * suma; ex, ey = luk - S_RONDA, d + DOL - Z_RONDA; m = g01((-woda - 40) / 2600) * g01((d - ZEJSCIE[0]) / 6000) * g01((SZER - d) / 5000) * g01((np.sqrt(ex * ex + ey * ey) - 15300) / 5000)
    # pod odnogą i łącznicami ronda szyna leci tylko 4,2 km nad lądem: wzgórza zostają tam niskie
    odl = np.minimum(np.abs(luk - PRZELECZ), np.abs(luk - POWROT)); nisko = np.maximum(1 - g01((odl - 9000) / 16000), g01((luk - 1850000) / 15000) * g01((2175000 - luk) / 15000) * (1 - g01((np.abs(d + DOL + 85000) - 16000) / 14000))); dod = dod * (1 - .72 * nisko)
    return h + dod * m + 26 * g01((-woda - 25) / 160), wyz * m, np.clip(suma * 1.25, 0, 1)


def siatka_s(s0, blisko, ds, zasieg, ile_dal=260):
    """Drobno przy kadrze, dalej coraz rzadziej, do pełnego okrążenia."""
    a = np.arange(0, blisko, ds); b = blisko * (zasieg / blisko) ** (np.linspace(0, 1, ile_dal)); p = np.concatenate([a, b]); return s0 + np.concatenate([-p[:0:-1], p])


def zbuduj(miejsce, s0, blisko=60.0, ds=.25, dz=.30, okna=1.0):
    """Dwa obiekty: ląd do 420 km od kadru i reszta okrążenia."""
    X = siatka_s(s0, blisko, ds, OBWOD / 2); i, j = np.searchsorted(X, (s0 - 420, s0 + 420)); m = material(okna); return [_kawalek(miejsce, s0, x, dz, m, n) for x, n in ((X[i:j + 1], 'Ląd'), (X[:i + 1], 'Ląd daleki'), (X[j:], 'Ląd daleki 2'))]


def _kawalek(miejsce, s0, X, dz, mat, nazwa):
    d = np.concatenate([np.arange(5.6, 145.67, dz), [145.67]]) * 1000
    czesci = []
    for i in range(0, max(1, len(X) - 1), 200):
        x = X[i:i + 201]; S_, D = np.meshgrid(x * 1000, d, indexing='ij'); h, w, l, do = probka(S_, D); h, wyz, grz = rzezba(S_, D, h, w); czesci.append((np.minimum(D, do), h, w, l, wyz, grz))
    D2, H, Wd, L, Wy, Gr = (np.concatenate([q[k] if j == 0 else q[k][1:] for j, q in enumerate(czesci)]) for k in range(6)); XX = np.repeat(X[:, None], len(d), 1)
    St = np.hypot(np.gradient(H, X * 1000, axis=0), np.gradient(H, d, axis=1)); B = Bufor(); B.siec(miejsce(XX, (LICO - H) * .001, (DOL + D2) * .001), 0, np.stack([XX - s0, D2 * .001], -1)); o = obiekt(nazwa, B, [mat], 180)
    return _atrybuty(o, B, dict(gleba=(H * .001, Wd * .001, L), rzezba=(Wy, Gr, St)))


def _atrybuty(o, B, pola):
    """Atrybuty idą po zespawaniu punktów tą samą kolejnością co siatka."""
    me = o.data; P = np.vstack(B.P); skala = max(np.abs(P).max(), 1.0); q = np.round(P / (2e-7 * skala + 2e-6)).astype(np.int64); _, pierw = np.unique(q, axis=0, return_index=True)
    if len(pierw) != len(me.vertices): raise RuntimeError('Ląd: liczba punktów nie zgadza się po zespawaniu')
    for n, f in pola.items(): a = me.attributes.new(n, 'FLOAT_VECTOR', 'POINT'); a.data.foreach_set('vector', np.stack([x.ravel()[pierw] for x in f], -1).astype('f4').ravel())
    return o


def material(okna=1.0):
    """Barwa idzie za rzeźbą: niziny w polach i łąkach, lasy na stokach wyżyn, suche grzbiety, jasne brzegi. Miasteczka mają ulice i drogi do sąsiadów."""
    m = bpy.data.materials.new('Ląd'); m.use_nodes = True; m.node_tree.nodes.clear(); g = Graf(m.node_tree); t = m.node_tree; uv = W(g, g.wezel('ShaderNodeUVMap', uv_map='km').outputs[0], 'v'); a, rz = g.atrybut('gleba'), g.atrybut('rzezba'); h, woda = a.x, a.y; wyz, grz, stok = rz.x, rz.y, rz.z
    s0, s1, s2, s3, s4 = (g.szum(uv, k, 5.0, .6) for k in (.028, .12, .55, 2.4, 9.0)); nurt = woda + (s2 - .5) * .55 + (s3 - .5) * .20 + (s4 - .5) * .05; jez = g.smooth(-.006, .006, nurt); piasek = g.smooth(-.085, -.015, nurt) * (1 - jez) * g.smooth(.35, .55, s2)
    # pola: okręgi po kilka kilometrów, każdy z własnym kierunkiem miedz
    ok = uv * (1 / 6.5) + g.vec(s2 * .22, s1 * .3); oi, oj = g.floor(ok.x), g.floor(ok.y); kat = g.hash(oi, oj, 2.0) * 3.14159; c, n = g.cos(kat), g.sin(kat); px, py = uv.x * c + uv.y * n, uv.y * c - uv.x * n; sz, dl = .30 + .28 * g.hash(oi, oj, 5.0), .85 + .8 * g.hash(oi, oj, 8.0); ry = g.floor(py / sz); qx = px / dl + g.hash(ry, oi, 3.0); los = g.hash(g.floor(qx), ry, oi * 3.1 + oj); br = g.min(g.min(g.fract(qx), 1 - g.fract(qx)) * dl, g.min(g.fract(py / sz), 1 - g.fract(py / sz)) * sz)
    orne = g.mix(g.mix((.085, .115, .040), (.155, .165, .058), g.smooth(.1, .5, los)), g.mix((.245, .215, .100), (.150, .122, .066), g.smooth(.72, .92, los)), g.smooth(.48, .62, los)) * (.88 + s4 * .24) * (1 - g.dwa('LESS_THAN', br, .013) * .45)
    laki = g.mix((.066, .112, .042), (.150, .160, .066), g.smooth(.32, .68, s1 * .6 + grz * .4)) * (.80 + s4 * .40); upr = g.smooth(.42, .56, s0 * .55 + s1 * .45) * g.smooth(.42, .15, wyz) * g.smooth(.13, .05, stok) * g.smooth(-.05, -.30, nurt)
    las = g.smooth(.30, .85, wyz * .62 + g.smooth(.03, .20, stok) * .30 + (s2 - .5) * .75 + (s3 - .5) * .35 + (s0 - .5) * .5) * g.smooth(2.5, 1.5, h); bory = g.mix((.026, .054, .027), (.050, .088, .040), s2 * .5 + grz * .5) * (.70 + s4 * .60); such = g.smooth(.50, .80, grz) * g.smooth(.9, 1.9, h + (s3 - .5) * .5) * g.smooth(.3, .8, wyz)
    skaly = g.max(g.smooth(2.1, 3.3, h + (s2 - .5) * 1.2 + (s3 - .5) * .7), g.smooth(.46, .80, stok + (s3 - .5) * .30) * .9); snieg = g.smooth(3.7, 4.6, h + (s2 - .5) * 1.4 + (s3 - .5) * .6); kam = g.mix((.115, .108, .098), (.27, .240, .195), s2 * .6 + grz * .4) * (.60 + s3 * .8)
    k = g.mix(g.mix(laki, orne, upr), bory, las * .92); k = g.mix(k, (.245, .215, .125), such * .62 * (1 - las * .5)); k = g.mix(k, kam, skaly); k = g.mix(g.mix(k, (.82, .86, .90), snieg), (.44, .385, .255), piasek) * (.86 + grz * .62); wk = g.mix(g.mix((.045, .180, .165), (.012, .085, .100), g.smooth(.0, .10, nurt)), (.004, .024, .042), g.smooth(.06, .8, nurt)); k = g.mix(k, wk, jez)
    # miasteczka i drogi: jedno w oczku 13 km, różnej wielkości; droga łączy je z czterema sąsiadami
    q = uv + g.vec(s1 - .5, s2 - .5) * (1.7, 1.1, 0.0); kom = q * (1 / 13.0); ci, cj = g.floor(kom.x), g.floor(kom.y); sr = lambda i, j: g.vec((ci + i + .28 + .44 * g.hash(ci + i, cj + j, 11.0)) * 13.0, (cj + j + .28 + .44 * g.hash(ci + i, cj + j, 12.0)) * 13.0)
    c0 = sr(0, 0); los1, los2 = g.hash(ci, cj, 13.0), g.hash(ci, cj, 14.0); droga = None
    for i, j in ((1, 0), (-1, 0), (0, 1), (0, -1)):
        ba, pa = sr(i, j) - c0, q - c0; o = pa - ba * g.clamp(g.dot(pa, ba) / g.dot(ba, ba)); r = g.len(o); droga = r if droga is None else g.min(droga, r)
    lad = g.smooth(-.02, -.10, nurt); nisko = g.smooth(1.1, .6, h); lok = uv - c0; ro = g.len(lok * (.85, 1.15, 0.0)); pr = .45 + 1.45 * los1 * los1; mias = g.smooth(1.0, .55, ro / pr + (s3 - .5) * .9 + (s2 - .5) * .5) * lad * nisko
    ka = los2 * 3.14159; tx, ty = lok.x * g.cos(ka) + lok.y * g.sin(ka), lok.y * g.cos(ka) - lok.x * g.sin(ka); ul = g.max(g.pas(tx, .34, .030), g.pas(ty, .26, .030)); szosa = g.dwa('LESS_THAN', droga, .022) * lad * g.smooth(1.7, 1.1, h); dach = g.hash(g.floor(tx / .085), g.floor(ty / .065), 6.0); cent = g.smooth(.55, .1, ro / pr)
    k = g.mix(k, g.mix((.20, .175, .145), (.50, .455, .385), dach), mias * (1 - ul) * g.mix(.55, .95, cent)); k = g.mix(k, (.30, .28, .24), g.max(szosa * .8, ul * mias)); punkt = g.dwa('LESS_THAN', g.max(g.abs(g.fract(tx / .085) - .5), g.abs(g.fract(ty / .065) - .5)), .20); lamp = mias * g.max(ul * g.pas(tx + ty, .11, .035) * .9, punkt * g.step(.76 - cent * .30, dach) * 1.1) + szosa * g.pas(uv.x + uv.y, .42, .05) * .5; em = g.mix((1.0, .52, .19), (1.0, .76, .48), los2) * (lamp * 1.5 * okna)
    b = t.nodes.new('ShaderNodeBsdfPrincipled'); g.wloz(b.inputs['Base Color'], k); g.wloz(b.inputs['Roughness'], g.mix(.92, .10, jez)); g.wloz(b.inputs['Specular IOR Level'], g.mix(.12, .5, jez)); g.wloz(b.inputs['Emission Color'], em); b.inputs['Emission Strength'].default_value = 1.0
    bump = t.nodes.new('ShaderNodeBump'); g.wloz(bump.inputs['Height'], (s3 * .16 + s4 * .05) * (.12 + las * .5 + skaly * 1.1) * (1 - jez) * (1 - mias)); bump.inputs['Distance'].default_value = 1.0; bump.inputs['Strength'].default_value = .6; t.links.new(bump.outputs[0], b.inputs['Normal']); t.links.new(b.outputs[0], t.nodes.new('ShaderNodeOutputMaterial').inputs['Surface']); m.cycles.emission_sampling = 'NONE'; return m
