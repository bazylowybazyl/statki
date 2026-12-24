# MIASTO ROZRYWKI · światła: „disco podłogi” wokół kasyn i landmarków oraz hologramy z reklamami atrakcji. Czysty numpy, bez bpy.
#   python swiatla.py            raport: powierzchnie, udział świecenia, miejsca, kontrola; zapisuje mapy liter dla Blendera
# Podłoga jest jednym ogromnym ekranem: obraz (`obraz`) płynie przez wszystkie pola, a pola 24–60 m dają mu rytm parkietu, który widać z kanału.
#   PODLOGI, komorki(nazwa)   komórki ekranu (do 7 m) w układzie miasta, przycięte do lądu
#   barwy(K, t, tryb)         światło komórek w chwili t: jedna funkcja miejsca i czasu, ta sama do materiału w grze; zero filmów
#   HOLOGRAMY, hologram(id)   płaty, linie i napisy w układzie miasta (x, g, h)
import math
import sys
import zlib
from functools import lru_cache
from pathlib import Path
import numpy as np
sys.dont_write_bytecode = True
if str(Path(__file__).resolve().parent) not in sys.path: sys.path.insert(0, str(Path(__file__).resolve().parent))
import uklad as U                                                            # noqa: E402
from uklad import gladko                                                     # noqa: E402

TAU = 2 * math.pi
TAKT = 2.0                                           # zegar miasta [s]: wszystkie podłogi biją w jeden takt i nic nie miga częściej
KOMORKA, FUGA, PLYTA = 7.0, .8, 3.0                  # komórka obrazu, mosiężna listwa między polami, szklana płyta [m]
MOC_NOCY, MOC_DNIA = 1.0, 1.10                       # mnożnik światła ekranu; w dzień mierzy się z bielą w Słońcu (ok. 1), dlatego świeci mocniej, a szkło jest ciemne
MOC_SZCZYTU = 2.4                                    # najjaśniejsze miejsce obrazu (liniowo); linia gestu budynku ma ok. 5
UDZIAL_SPOKOJU, UDZIAL_SZCZYTU = .75, .85            # jaka część podłogi może świecić jaśniej niż 0,5: w spoczynku / przez 3 s widowiska


def los(i, z=0.0): q = np.sin(np.asarray(i, float) * 127.1 + z * 311.7) * 43758.5453; return q - np.floor(q)
def _k(*c): return np.array(c, float)
def _mix(a, b, w): return a + (b - a) * np.asarray(w)[..., None]
def _grzbiet(f, w): """Jasny grzbiet fali: f — faza (całkowita = szczyt), w — pół szerokości w ułamku okresu."""; d = np.abs(f - np.floor(f + .5)); return np.exp(-(d / w) ** 2)


# ═══ Podłogi ═══ (wymiary w układzie budynku: środek podstawy, +Y lico; r0 — półosie cokołu, r1 — obrys podłogi) ══════════
PODLOGI = dict(
    wir=dict(tytul='Pałac gier „Wir”', r0=(312, 298), r1=880, pierscienie=12, sektory=60, skret=.80, komorka=4.5, opis='wir trzech wstęg wybiega spod sprężyny budynku, przy cokole kręci się ruletka z 36 kieszeniami'),
    meduza=dict(tytul='Aquapark „Meduza”', r0=(150, 146), r1=460, pierscienie=7, sektory=48, skret=.0, opis='kręgi na wodzie i dwanaście falujących ramion'),
    wachlarz=dict(tytul='Kasyno „Wachlarz”', r0=(190, 150), r1=780, pierscienie=13, sektory=60, skret=.0, srodek=(0, 60), opis='łuski jak w wachlarzu art déco, każda zapala się od nasady ku brzegowi'),
    lodzik=dict(tytul='Kasyno „Łodzik”', r0=(268, 156), r1=700, pierscienie=10, sektory=48, skret=.0, woda=True, opis='spirala komór muszli trzy metry pod lustrem laguny; łodzie płyną nad światłem'),
    manta=dict(tytul='Terminal „Manta”', prostokat=(790, 235), srodek=(0, -330), dx=40.0, dy=36.0, opis='pas odlotów: szewrony płyną do bram'),
    perla=dict(tytul='Hotel „Perła”', r0=(222, 208), r1=335, pierscienie=3, sektory=40, skret=.0, cicha=True, opis='cichy perłowy wieniec, sam oddech'),
    zagiel=dict(tytul='Hotel „Grot i Fok”', r0=(120, 105), r1=205, pierscienie=2, sektory=28, skret=.0, cicha=True, opis='perłowy wieniec na wyspie szczytu, sam oddech'),
    grzywacz=dict(tytul='Opera „Grzywacz”', r0=(285, 215), r1=520, pierscienie=6, sektory=48, skret=.0, opis='rzędy fal biegną na brzeg pod podniebienie opery'),
    kolo=dict(tytul='Koło Fortuny: korona zapory', luk=(9.0, 171.0), q=(1.016, 1.066), pas=6, dl=48.0, komorka=4.8, opis='świetlna promenada 10 km wokół Zapadliska: romby biegną po łuku jak żarówki wokół loterii'),
    przystan=dict(tytul='Przystań Zero', r0=(268, 268), r1=412, pierscienie=4, sektory=40, skret=.0, poziom=39.4, opis='tarcza z dziesięcioma płatkami, płatek zapala się przed promem'),
    park=dict(tytul='Park „Wielka Rafa”', aleja=(26.0, 2), opis='aleja parku i plac wieży: wstęgi karuzeli, kometa biegnie za wielką kolejką'),
)


def _miejsce(n):
    if n == 'przystan': return float(U.PRZYSTAN[0]), float(U.PRZYSTAN[1]), 0.0
    return next((x, g, k) for m, x, g, k, _ in U.JEDYNE if m == n)


def na_miasto(n, X, Y):
    """Układ budynku → (x, g) miasta; obrót jak w wzory.stawiaj."""
    x0, g0, k = _miejsce(n); k = math.radians(k); X, Y = np.asarray(X, float), np.asarray(Y, float); return x0 + X * math.cos(k) + Y * math.sin(k), g0 + X * math.sin(k) - Y * math.cos(k)


def _kawalki(A, u0, u1, v0, v1, pole, wym, kom=KOMORKA):
    """Pole (u0…u1 × v0…v1) dzielone na komórki do `kom` metrów. A(u, v) → (n, 2) punkty układu; wym — (szerokość, głębokość) pola [m]."""
    nu, nv = max(1, round(wym[0] / kom)), max(1, round(wym[1] / kom)); u, v = np.linspace(0, 1, nu + 1), np.linspace(0, 1, nv + 1); UU, VV = np.meshgrid(u, v, indexing='ij'); P = A(u0 + (u1 - u0) * UU, v0 + (v1 - v0) * VV); W = np.stack([UU, VV], -1); q = lambda Z: np.stack([Z[:-1, :-1], Z[1:, :-1], Z[1:, 1:], Z[:-1, 1:]], 2).reshape(-1, 4, Z.shape[-1]); return q(P), q(W), np.full(nu * nv, pole), np.tile(wym, (nu * nv, 1))


@lru_cache(None)
def komorki(n):
    """Komórki jednej podłogi: Q (m, 4, 3) rogi w mieście, uv (m, 4, 2) w polu, wym (m, 2) pola [m]; dalej wartości na róg (4m): pole — numer pola, X, Y w układzie budynku
    (dla „kolo” i „park”: droga wzdłuż i w poprzek), r, a, u — biegunowo (u: 0 przy cokole, 1 na brzegu)."""
    q = PODLOGI[n]; L = []; nr = 0
    if 'luk' in q:
        f0, f1 = (math.radians(k) for k in q['luk']); ds = 3680.0; m = int((f1 - f0) * ds / q['dl']); A = lambda f, w: np.stack(U.punkt_zapadu(w, f), -1)
        for i in range(m):
            for j in range(q['pas']): a, b = f0 + (f1 - f0) * i / m, f0 + (f1 - f0) * (i + 1) / m; w0, w1 = (q['q'][0] + (q['q'][1] - q['q'][0]) * (j + e) / q['pas'] for e in (0, 1)); L.append(_kawalki(A, a, b, w0, w1, nr, (q['dl'], (w1 - w0) * 3500), q['komorka'])); nr += 1
        lok = lambda P: ((np.arctan2((P[:, 1] - U.ZAPAD['g']) / U.ZAPAD['b'], (P[:, 0] - U.ZAPAD['x']) / U.ZAPAD['a']) - f0) * ds, (U.zapad_q(P[:, 0], P[:, 1]) - q['q'][0]) * 3500)
    elif 'aleja' in q:
        import park as K
        R, (sz, rz) = K.R0, q['aleja']; A = lambda f, r: np.stack([K.S[0] + r * np.cos(f), K.S[1] + r * np.sin(f)], -1); m = int(TAU * R / 30)
        for i in range(m):
            for j in range(rz): r0 = R - sz + j * 2 * sz / rz; L.append(_kawalki(A, TAU * i / m, TAU * (i + 1) / m, r0, r0 + 2 * sz / rz, nr, (30.0, 2 * sz / rz))); nr += 1
        w = K.LILIOWIEC; C = lambda f, r: np.stack([w['x'] + r * np.cos(f), w['g'] + r * np.sin(f)], -1)
        for i in range(24):
            for j in range(3): r0 = 63 + j * 24; L.append(_kawalki(C, TAU * i / 24, TAU * (i + 1) / 24, r0, r0 + 24, nr, (TAU * (r0 + 12) / 24, 24.0))); nr += 1
        lok = lambda P: (np.arctan2(P[:, 1] - K.S[1], P[:, 0] - K.S[0]) * R, np.hypot(P[:, 0] - K.S[0], P[:, 1] - K.S[1]) - R)
    elif 'prostokat' in q:
        (ax, ay), (cx, cy) = q['prostokat'], q['srodek']; A = lambda x, y: np.stack(na_miasto(n, x, y), -1); nx, ny = round(2 * ax / q['dx']), round(2 * ay / q['dy'])
        for i in range(nx):
            for j in range(ny): x0, y0 = cx - ax + i * q['dx'], cy - ay + j * q['dy']; L.append(_kawalki(A, x0, x0 + q['dx'], y0, y0 + q['dy'], nr, (q['dx'], q['dy']))); nr += 1
        lok = None
    else:
        (ea, eb), (cx, cy) = q['r0'], q.get('srodek', (0, 0)); R0 = lambda a: ea * eb / np.hypot(eb * np.cos(a), ea * np.sin(a)); R1 = lambda a: q['r1'] * (1 + .035 * np.sin(3 * a + 1) + .02 * np.sin(5 * a)) if not q.get('cicha') and n != 'przystan' else q['r1'] + 0 * a
        def A(a, u): aa = a + q['skret'] * np.maximum(u - .25, 0); r = R0(aa) + u * (R1(aa) - R0(aa)); return np.stack(na_miasto(n, cx + r * np.cos(aa), cy + r * np.sin(aa)), -1)
        for j in range(q['pierscienie']):
            u0, u1 = j / q['pierscienie'], (j + 1) / q['pierscienie']; ile = q['sektory'] * (2 if j >= q['pierscienie'] / 2 and not q.get('cicha') and n not in ('przystan',) else 1); w = TAU * (R0(.8) + (u0 + u1) / 2 * (q['r1'] - R0(.8))) / ile
            for i in range(ile): L.append(_kawalki(A, TAU * i / ile, TAU * (i + 1) / ile, u0, u1, nr, (w, (q['r1'] - R0(.8)) / q['pierscienie']), q.get('komorka', KOMORKA))); nr += 1
        lok = None
    Q, uv, pole, wym = (np.concatenate([c[i] for c in L]) for i in range(4)); c = Q.mean(1); ok = _wolne(n, c[:, 0], c[:, 1]); Q, uv, pole, wym = Q[ok], uv[ok], pole[ok], wym[ok]; s = Q.reshape(-1, 2); K_ = dict(nazwa=n, uv=uv, pole=np.repeat(pole, 4), wym=wym)
    if lok is None:
        x0, g0, k = _miejsce(n); k = math.radians(k); dx, dg = s[:, 0] - x0, s[:, 1] - g0; X, Y = dx * math.cos(k) + dg * math.sin(k), dx * math.sin(k) - dg * math.cos(k)
        if 'r0' in q: cx, cy = q.get('srodek', (0, 0)); X, Y = X - cx, Y - cy; r = np.hypot(X, Y); a = np.arctan2(Y, X); (ea, eb) = q['r0']; r0 = ea * eb / np.maximum(np.hypot(eb * np.cos(a), ea * np.sin(a)), 1e-9); K_.update(r=r, a=a, u=np.clip((r - r0) / (q['r1'] - r0), 0, 1.1))
        K_.update(X=X, Y=Y)
    else: X, Y = lok(s); K_.update(X=X, Y=Y)
    h = _poziom(n, Q[..., 0], Q[..., 1]); K_['Q'] = np.concatenate([Q, h[..., None]], 2); return K_


def _poziom(n, x, g):
    q = PODLOGI[n]
    if 'poziom' in q: return np.full(np.shape(x), q['poziom'])
    if q.get('woda'): return np.full(np.shape(x), U.H_WODY + .35)                # w obrazie tuż nad lustrem, w grze 3 m pod nim: przygaszona i zabarwiona wodą
    return U.wysokosc(x, g) + .55 if n != 'zagiel' else np.full(np.shape(x), float(U.h_pietra(8)) + .8)


def _wolne(n, x, g):
    """Gdzie podłoga może leżeć: na lądzie, za plażą, poza budowlami i ogrodami, które mają zostać."""
    q = PODLOGI[n]
    if n == 'przystan': f = np.arctan2(g - U.PRZYSTAN[1], x - U.PRZYSTAN[0]); k = (f - .3) / (TAU / 10); return np.abs(k - np.round(k)) * TAU / 10 * np.hypot(x - U.PRZYSTAN[0], g - U.PRZYSTAN[1]) > 44      # stanowiska promów zostają
    if q.get('woda'): return (U.lad(x, g) < -14) & (np.hypot(x - U.LODZIK[0], g - U.LODZIK[1]) < q['r1'] * (.80 + .20 * np.cos(np.arctan2(g - U.LODZIK[1], x - U.LODZIK[0]) - 2.6)) + 20)
    if n == 'park':
        import park as K
        od = lambda e: np.hypot(x - e['x'], g - e['g']); wieza = od(K.LILIOWIEC); aleja = (np.abs(np.hypot(x - K.S[0], g - K.S[1]) - K.R0) < 27) & (wieza > 140); zaj = (wieza < 63) | (od(K.UKWIAL) < 60) | (od(dict(x=K.MUSZLA_B[0], g=K.MUSZLA_B[1])) < 182)
        for a, c, p in K.PERLY: zaj |= np.hypot(x - a, g - c) < p + 12
        return (aleja | (wieza < 136)) & ~zaj & (U.park_lad(x, g) > 26)
    ok = U.lad(x, g) > (U.piasek(x, g) + 6 if n not in ('zagiel',) else -1e3)
    if n == 'kolo': cx, cg = next((a, b) for m, a, b, _, _ in U.JEDYNE if m == 'cien'); ok &= (x < 13322) & (np.hypot(x - cx, g - cg) > 150) & (g > 40) & (np.hypot(x - U.CZOLO_PNIA[0], g - U.CZOLO_PNIA[1]) > 190) & (np.hypot(x - U.WIR[0], g - U.WIR[1]) > 760); a, b = (np.array(U.punkt_zapadu(r, U.KURTYNA[0])) for r in (.99, 1.13)); ok &= U.kapsula(x, g, [a, b], U.KURTYNA[1] + 24) < 0
    if n == 'wir': xm, gm, _ = _miejsce('meduza'); ok &= (g > 26) & (x > 13330) & (np.hypot(x - xm, g - gm) > PODLOGI['meduza']['r1'] * 1.055) & ((np.abs(x - U.WIR[0]) > 96) | (g < U.WIR[1] + 300))      # przedpole z podjazdem i fontannami zostaje
    if n in ('meduza', 'grzywacz', 'wachlarz'): ok &= g > 26
    return ok


# ── Obrazy: barwa światła w miejscu i chwili ──
FIOLET, ZLOTO, KREM, KORAL, TURKUS, BLEKIT, NOC, KARMIN = _k(.25, .025, .86), _k(1.0, .52, .15), _k(1.0, .84, .60), _k(1.0, .20, .10), _k(.03, .72, .70), _k(.04, .26, .95), _k(.018, .010, .060), _k(.85, .03, .07)


def _obraz_wir(K, t):
    r, a, u = K['r'], K['a'], K['u']; u = u * 575 / 385; k = _mix(_k(.018, .004, .085), _k(.045, .006, .20), np.clip(u, 0, 1))                                    # u w miarze ruletki: jej pas ma stałą szerokość, wstęgi biegną dalej
    f = 3 * a / TAU + 1.55 * u - t / 14; w = f - np.floor(f); wst = gladko(.05, .22, w) * (1 - gladko(.50, .68, w)); k = _mix(k, _mix(FIOLET * .95, _k(.38, .03, .80), gladko(.1, .6, w)), wst * .95)                                           # trzy szerokie wstęgi
    k = k + ZLOTO * (_grzbiet(f - .60, .024) * 1.5)[:, None] + KREM * (_grzbiet(f - .05, .010) * .6)[:, None]; f2 = 3 * a / TAU + 1.55 * u - t / 14 + .84; k = k + _k(.22, .05, .9) * (_grzbiet(4 * f2, .22) * (1 - wst) * .42)[:, None]                              # złoty kant, w ciemnych pasach cienkie smugi
    kiesz = (a - t * TAU / 48) / TAU * 36; nr = np.floor(kiesz).astype(int) % 36; pas = (u > .035) & (u < .235); c = np.where((nr % 2 == 0)[:, None], KARMIN * 1.15, _k(.030, .012, .045)); c = np.where((nr == 0)[:, None], TURKUS * 1.2, c); d = np.abs(kiesz - np.round(kiesz)); c = np.where((d < .055)[:, None], ZLOTO * 1.5, c); k = np.where(pas[:, None], c, k)
    k = np.where(((np.abs(u - .035) < .012) | (np.abs(u - .240) < .014))[:, None], ZLOTO * 1.9, k); kula = a + t * .55; d = np.abs((kula + math.pi) % TAU - math.pi) * r; return np.where(((d < 13) & (np.abs(u - .165) * 350 < 13))[:, None], _k(2.4, 2.3, 2.1), k)


def _obraz_wachlarz(K, t):
    r = np.hypot(K['X'], K['Y'] - 0); a = K['a']; w = 118.0; rz = r / w; k = np.zeros((len(r), 3)); czas = t / TAKT
    n0 = np.floor(rz); best = np.zeros(len(r)); kol = np.tile(_k(.050, .006, .010), (len(r), 1))
    for dn in (1, 0):                                                              # łuski: rząd niżej zachodzi na wyższy
        n = n0 + dn - 1; n = np.maximum(n, 1); il = np.maximum(np.round(TAU * (n + 1) * .72), 6); f = a / TAU * il + .5 * (n % 2); i = np.round(f); da = (f - i) / il * TAU * (n + .2) * w; dr = r - (n + .15) * w; d = np.hypot(da, dr) / w; m = (d < 1.0) & (dr > -9); st = d; ja = .35 + .65 * _grzbiet(czas / 2 - n / 9 + .06 * los(i + 31 * n), .20); c = _mix(ZLOTO * .85, _mix(KORAL * 1.0, _k(.32, .015, .04), gladko(.35, .95, st)), gladko(.04, .36, st)) * ja[:, None]
        c = np.where((np.abs(st - .95) < .05)[:, None], ZLOTO * 1.7, c); c = np.where((np.abs(st - .58) < .042)[:, None], KREM * 1.0, c); kol = np.where(m[:, None], c, kol)
    return kol


def _obraz_meduza(K, t):
    r, a, u = K['r'], K['a'], K['u']; k = _mix(_k(.004, .060, .110), _k(.003, .022, .060), u); fala = _grzbiet(r / 92 - t / TAKT / 2, .10); k = k + TURKUS * (fala * (1 - .5 * u) * 1.1)[:, None] + _k(.7, 1.0, .95) * (_grzbiet(r / 92 - t / TAKT / 2, .025) * .9)[:, None]
    b = a + .16 * np.sin(r / 52 - t * 1.1); f = b / TAU * 12; ram = np.exp(-((f - np.round(f)) / (.13 - .05 * u)) ** 2) * gladko(.0, .12, u); k = _mix(k, _mix(TURKUS * 1.5, KORAL * 1.7, gladko(.35, .95, u)), ram * .92); return k + KREM * (np.exp(-((f - np.round(f)) / .022) ** 2) * 1.0)[:, None]


def _obraz_lodzik(K, t):
    r, a, u = K['r'], K['a'], K['u']; b = .185; f = (np.log(np.maximum(r, 30) / 150) / b - a) / TAU; w = f - np.floor(f); obr = a + TAU * np.floor(f); kom = obr * 3.2 + (w - .5) * 1.1; i = np.floor(kom); d = np.minimum(kom - i, i + 1 - kom); puls = .45 + .55 * _grzbiet(i / 14 - t / TAKT / 4, .16); k = _mix(_k(.004, .11, .17), TURKUS * 1.5, (gladko(.0, .75, w)) * puls); k = _mix(k, KORAL * 1.5, gladko(.72, .96, w) * puls * .9)
    k = np.where((d < .055)[:, None], _k(.75, 1.0, .92) * 1.0, k); return np.where(((w < .035) | (w > .965))[:, None], _k(1.0, .92, .72) * 1.8, k)


def _obraz_pas(K, t, a=BLEKIT, b=KREM, c=TURKUS):
    x, y = K['X'], K['Y']; s = np.abs((x + 100) % 200 - 100); f = (y - .75 * s) / 72 - t / TAKT; k = _mix(_k(.003, .030, .060), c * 1.2, _grzbiet(f, .24)); k = k + b * (_grzbiet(f - .12, .055) * 1.3)[:, None]; return np.where((np.abs(s - 98.5) < 2.6)[:, None], b * 1.2, k)


def _obraz_fale(K, t):
    x, y = K['X'], K['Y']; w = 112.0; n0 = np.floor(y / (w * .5)); kol = np.tile(_k(.003, .016, .070), (len(x), 1)); czas = t / TAKT
    for dn in (2, 1, 0):                                                           # rzędy zachodzących fal, biegną ku wodzie
        n = n0 - dn + 1; cy = n * w * .5; cx = np.round((x - (n % 2) * w) / (2 * w)) * 2 * w + (n % 2) * w; d = np.hypot(x - cx, y - cy) / w; m = (d < 1) & (y >= cy - 1); ja = .3 + .7 * _grzbiet(czas / 3 - n / 11, .22); c = _mix(_k(.75, .95, 1.0) * 1.1, BLEKIT * .9, gladko(.05, .55, d)); c = _mix(c, _k(.004, .045, .22), gladko(.55, .98, d)); c = c * ja[:, None]; c = np.where((np.abs(d - .96) < .045)[:, None], _k(.85, .97, 1.0) * 1.5, c); c = np.where((np.abs(d - .62) < .035)[:, None], TURKUS * 1.3, c); kol = np.where(m[:, None], c, kol)
    return kol


def _obraz_kolo(K, t):
    s, w = K['X'], K['Y']; sz = 3500 * (PODLOGI['kolo']['q'][1] - PODLOGI['kolo']['q'][0]); e = w / sz; k = np.tile(_k(.060, .020, .008), (len(s), 1)); f = s / 168 - t / TAKT / 2; i = np.floor(f); d = np.abs(f - i - .5) * 2 + np.abs(e - .5) * 2.5; ja = .45 + .55 * _grzbiet(i / 6 - t / TAKT / 2, .24); c = np.where((i % 2 == 0)[:, None], KARMIN * 1.1, ZLOTO * 1.0) * ja[:, None]; k = np.where((d < 1.0)[:, None], c, k); k = np.where((np.abs(d - 1.0) < .07)[:, None], KREM * 1.5, k); k = np.where((d < .30)[:, None], KREM * 1.3, k)
    z = ((s / 42 - t / TAKT) % 3) < 1; kr = (e < .10) | (e > .90); return np.where(kr[:, None], np.where((z & (np.abs((s / 42) % 1 - .5) < .33))[:, None], _k(1.0, .80, .46) * 2.2, _k(.09, .035, .010)), k)


def _obraz_przystan(K, t):
    r, a, u = K['r'], K['a'], K['u']; f = (a - .3) / TAU * 10; i = np.round(f); d = np.abs(f - i); ja = .35 + .65 * _grzbiet(i / 10 - t / 20, .10); k = _mix(_k(.004, .050, .075), _k(.80, .95, 1.0) * 1.3, (d > .30) * _grzbiet(u * 2 - t / TAKT, .22) * ja); return k + TURKUS * ((np.abs(u - .94) < .06) * 1.6)[:, None]


def _obraz_park(K, t):
    s, w = K['X'], K['Y']; f = (s + 1.4 * w) / 96 - t / TAKT / 2; i = np.floor(f).astype(int) % 4; p = np.stack([ZLOTO * 1.15, _k(.035, .015, .03), TURKUS * 1.25, _k(.035, .015, .03)]); k = p[i]; d = np.abs(f - np.round(f)); k = np.where((d < .05)[:, None], KREM * 1.5, k); return np.where((np.abs(np.abs(w) - 24.5) < 2.2)[:, None], KREM * 1.3, k)


def _obraz_cichy(K, t):
    r, a, u = K['r'], K['a'], K['u']; k = _mix(_k(.055, .036, .028), _k(1.0, .74, .52) * .62, _grzbiet(u * 1.5 - t / 24 + .08 * np.sin(5 * a), .20)); return k + _k(.85, .60, .62) * (_grzbiet(u * 3 + a / TAU * 8, .08) * .16)[:, None]


OBRAZY = dict(wir=_obraz_wir, wachlarz=_obraz_wachlarz, meduza=_obraz_meduza, lodzik=_obraz_lodzik, manta=_obraz_pas, perla=_obraz_cichy, zagiel=_obraz_cichy, grzywacz=_obraz_fale, kolo=_obraz_kolo, przystan=_obraz_przystan, park=_obraz_park)
TRYBY = ('obraz', 'fala', 'kometa', 'alarm')


def barwy(K, t, tryb='obraz', zdarzenie=None):
    """Światło na rogach komórek (4m, 3), liniowo do MOC_SZCZYTU. tryby: „obraz” — spoczynek; „fala” — co takt od cokołu wybiega jasny pierścień; „kometa” — zdarzenie = (k, 2) ostatnie miejsca
    składu wielkiej kolejki, głowa jasna, ogon gaśnie; „alarm” — bursztynowe strzałki od budynku do wyjść."""
    k = OBRAZY[K['nazwa']](K, t); cicha = PODLOGI[K['nazwa']].get('cicha'); p = K['pole']; nr = math.floor(t / TAKT); fr = t / TAKT - nr; blysk = 1.0 if K['nazwa'] != 'wir' else (K['u'] > .18)      # ruletka przy „Wirze” zostaje czytelna
    if not cicha:                                                                  # parkiet: pola mają własną jasność, a co takt inne pojedyncze pola biorą światło
        k = k * (.80 + .34 * ((p + np.floor(p / 7)) % 2) * los(p, 3.0) + .10 * los(p, 8.0))[:, None]; bl = (los(p + nr * 17.3, 5.0) > .945) * (1 - gladko(.7, 1, fr)) + (los(p + (nr + 1) * 17.3, 5.0) > .945) * gladko(.7, 1, fr); k = _mix(k, np.where((los(p, 6.0) > .62)[:, None], _k(1.0, .80, .52) * 1.5, k * 2.0 + .12), bl * .72 * blysk)
    odl = K['u'] * 5 if 'u' in K else np.abs(K['Y']) / 40
    if tryb == 'fala' and not cicha: k = k * .75 + _k(1.0, .90, .72) * (_grzbiet(odl / 3 - t / TAKT, .07) * 1.5)[:, None]
    if tryb == 'kometa' and zdarzenie is not None: Z = np.asarray(zdarzenie, float); s = K['Q'].reshape(-1, 3)[:, :2]; w = np.linspace(0, 1, len(Z)); d2 = ((s[:, None] - Z[None]) ** 2).sum(2); k = k * .6 + _k(1.0, .50, .25) * ((np.exp(-d2 / 70.0 ** 2) * w[None] ** 1.6).max(1) * 2.4)[:, None]
    if tryb == 'alarm': f = (odl - t / TAKT) % 1.0; k = _k(1.0, .42, .06) * (.10 + 1.5 * gladko(0, .12, f) * (1 - gladko(.30, .42, f)))[:, None]
    return np.clip(k, 0, MOC_SZCZYTU)


def powierzchnia(K, t):
    """Barwa szkła w dzień: ciemne, przydymione szkło z tym samym obrazem w masie. Jasne szkło w pełnym słońcu bieleje i ekran znika."""
    k = barwy(K, t); m = np.maximum(k.max(1, keepdims=True), 1e-6); return np.clip(.014 + .20 * k / np.maximum(m, .85), 0, .4)


def udzial(K, t, tryb='obraz'): return float((barwy(K, t, tryb).max(1) > .5).mean())


# ═══ Hologramy ═══════════════════════════════════════════════════════════════════════════════════════════════════════════
# Wypełnione, półprzezroczyste bryły światła z własnej budowli i osobny wielki napis zwrócony do nadlatującego: litery 60–110 m.
HOLOGRAMY = dict(
    zeton=dict(budynek='Wir', haslo=('WIR', 'KRĘCI SIĘ DO RANA'), opis='żeton Ø 440 m nad górnym pierścieniem, obrót raz na 20 s, kulka biegnie po rancie'),
    meduza=dict(budynek='Meduza', haslo=('MEDUZA', 'ZMOKNIJ Z KLASĄ'), opis='meduza 520 m nad szklaną czaszą, dzwon pulsuje co 5 s, ramiona falują'),
    rejs=dict(budynek='Manta', haslo=('PALMA NOVA', 'ODLOTY · BRAMA 3'), opis='liniowiec ze światła 600 m, burtą do gracza, kołysze się na falach nad statecznikiem'),
    fortuna=dict(budynek='Koło Fortuny', haslo=('KOŁO FORTUNY',), opis='tarcza loterii Ø 1240 m w pustej osi Koła, napis po łuku nad mostem; rozsuwa się i gaśnie przed okrętem'),
    rozdanie=dict(budynek='Wachlarz', haslo=('WACHLARZ', 'DZIŚ GRASZ TY'), opis='pięć chłodnych, białoniebieskich kart 190 × 280 m rozkłada się nad liśćmi'),
    ryba=dict(budynek='Park „Wielka Rafa”', haslo=('WIELKA RAFA', 'PARK ROZRYWKI'), opis='latająca ryba 460 m wyskakuje łukiem nad pętlą i wpada do laguny'),
    golfsztrom=dict(budynek='„Szpilka” wielkiej kolejki', haslo=('GOLFSZTROM', '81 KM · TRZYMAJ KAPELUSZ'), opis='nad szczytem pierwszej góry płynie pod napisem wstęga prądu, turkus przechodzi w koral'),
    dno=dict(budynek='Targ Zero', haslo=('DRUGIE DNO',), opis='strzałki w dół nad wrakiem, całość niżej niż h −1900; z kanału widać łunę'),
)
B_KREM, B_FIO, B_TUR, B_KOR, B_ZLO, B_LOD, B_MAG = _k(1.0, .92, .78), _k(.46, .16, 1.0), _k(.05, .85, .82), _k(1.0, .26, .14), _k(1.0, .66, .24), _k(.55, .82, 1.0), _k(1.0, .10, .55)
JASNOSC = (.62, .55, .52)                            # płaty, linie, napisy: hologram ma być widoczny na tle nieba i zieleni, a nie świecić jak lampa
KRYCIE = (.70, .80, .94, 0.0)                        # ile tła zasłania: płaty, linie, napisy, snop. Samo dodawanie światła na jasnej lagunie daje białą mgłę bez barwy
OCZY = -5200.0                                       # napisy patrzą na gracza, który jest tyle metrów przed nimi, na osi kanału


def _siatka(P, C, moc):
    """Płat (n × m × 3) → (wierzchołki, trójkąty, światło)."""
    n, m = P.shape[:2]; k = np.arange(n * m).reshape(n, m); F = np.stack([k[:-1, :-1], k[1:, :-1], k[1:, 1:], k[:-1, :-1], k[1:, 1:], k[:-1, 1:]], -1).reshape(-1, 3); C = np.broadcast_to(np.asarray(C, float), (n, m, 3)); return P.reshape(-1, 3), F, (C * np.broadcast_to(np.asarray(moc, float), (n, m))[..., None]).reshape(-1, 3)


def _okrag(c, r, u, v, n=64, a0=0.0, a1=TAU): a = np.linspace(a0, a1, n + 1)[:, None]; return np.asarray(c, float) + r * (np.cos(a) * u + np.sin(a) * v)
def _osie(o): o = np.asarray(o, float); o = o / np.linalg.norm(o); u = np.cross(o, (0, 0, 1.0) if abs(o[2]) < .95 else (1.0, 0, 0)); u /= np.linalg.norm(u); return o, u, np.cross(o, u)
def ku_graczowi(x, g): """Kierunek w planie od miejsca do oka gracza, który dopiero nadlatuje."""; d = np.array([OCZY, -2160.0 - g, 0.0]); return d / np.linalg.norm(d)


def _prawo(e): """Prawa strona widza, który patrzy w kierunku −e; układ (x, g, h) jest lewoskrętny."""; return np.array([e[1], -e[0], 0.0])


@lru_cache(None)
def mapa_liter(tekst):
    """Litery jako tablica 0/1, 48 wierszy. Blender nie ma Pillow: mapy zapisuje na dysk `python swiatla.py`."""
    kat = Path(__file__).resolve().parents[5] / '.tmp/miasto-rozrywki/projekt/napisy'; plik = kat / f'{zlib.crc32(tekst.encode()):08x}.npy'
    if plik.exists(): return np.load(plik)
    from PIL import Image, ImageDraw, ImageFont
    f = ImageFont.truetype('C:/Windows/Fonts/bahnschrift.ttf', 52); f.set_variation_by_name('Bold'); w = int(f.getlength(tekst)) + 6; im = Image.new('L', (w, 66), 0); ImageDraw.Draw(im).text((2, 4), tekst, 255, f); a = np.asarray(im) > 110; a = a[np.nonzero(a.any(1))[0][0]:np.nonzero(a.any(1))[0][-1] + 1]; kat.mkdir(parents=True, exist_ok=True); np.save(plik, a); return a


def napis(tekst, wys, s, barwa, moc, prom=0.0, ku=None):
    """Napis: środek dolnej krawędzi w s (x, g, h), litery wysokości `wys` [m], zwrócony do gracza (albo `ku`); prom > 0 wygina go po łuku o tym promieniu. → płaty (prostokąt na ciąg punktów)."""
    a = mapa_liter(tekst); H, W = a.shape; px = wys / 38.0; ku = ku_graczowi(s[0], s[1]) if ku is None else np.asarray(ku, float); pr = _prawo(ku); V, F = [], []; nr = 0
    for i in range(H):
        z = np.concatenate([[0], a[i].astype(int), [0]]); d = np.diff(z)
        for j0, j1 in zip(np.nonzero(d == 1)[0], np.nonzero(d == -1)[0]):
            for q0 in range(j0, j1, 10):
                q1 = min(q0 + 10, j1); x = (np.array([q0, q1]) - W / 2) * px; y = (H - i - np.array([1.0, 0.0])) * px
                R = [(x[0], y[0]), (x[1], y[0]), (x[1], y[1]), (x[0], y[1])]; V += [np.asarray(s, float) + ((pr * p if not prom else pr * prom * math.sin(p / prom) + ku * prom * (1 - math.cos(p / prom)) * -1) + np.array([0, 0, h])) for p, h in R]; F += [(nr, nr + 1, nr + 2), (nr, nr + 2, nr + 3)]; nr += 4
    V, F = np.array(V), np.array(F); return V, F, np.tile(np.asarray(barwa) * moc, (len(V), 1))


def _poziom_napisu(id_, s, wys, barwa, moc=3.4, prom=0.0):
    h = HOLOGRAMY[id_]['haslo']; W = [napis(h[0], wys, s, barwa, moc, prom)]
    if len(h) > 1: W.append(napis(h[1], wys * .44, (s[0], s[1], s[2] - wys * .62), barwa * .6 + B_KREM * .4, moc * .8, prom))
    return W


def _zeton(t):
    x, g, _ = _miejsce('wir'); c = np.array([x, g, 1262.0]); k = t * TAU / 20; p = .95 + .12 * math.sin(t * .7); e = ku_graczowi(x, g); os_ = e * math.sin(p) * math.cos(k * .25) + np.array([-e[1], e[0], 0]) * math.sin(p) * math.sin(k * .25) + np.array([0, 0, math.cos(p)]); o, u, v = _osie(os_); R = 220.0; P_, L = [], []
    u, v = math.cos(k) * u + math.sin(k) * v, -math.sin(k) * u + math.cos(k) * v; r = np.linspace(0, R, 23); a = np.linspace(0, TAU, 97); RR, AA = np.meshgrid(r, a, indexing='ij'); w = RR / R; f = 3 * AA / TAU + 2.2 * w; f = f - np.floor(f); C = _mix(np.broadcast_to(B_FIO, (*w.shape, 3)), np.broadcast_to(B_ZLO * 1.3, (*w.shape, 3)), (f < .30) & (w < .66)); C = np.where(((w > .70) & (w < .75))[..., None], B_ZLO * 2.4, C); ks = np.floor(AA / TAU * 24) % 2; C = np.where((w > .80)[..., None], np.where((ks == 0)[..., None], B_KREM * 1.5, B_FIO * 1.1), C); moc = .55 + .35 * w
    for s in (-28, 28): P_.append(_siatka(c + o * s + RR[..., None] * (np.cos(AA)[..., None] * u + np.sin(AA)[..., None] * v), C, moc)); L.append((_okrag(c + o * s, R, u, v, 96), 3.4, B_FIO, 4.5))
    A = np.stack([_okrag(c + o * s, R, u, v, 96) for s in (-28, 28)]); ks = np.floor(np.linspace(0, 23.99, 97)) % 2; P_.append(_siatka(A, np.where((ks == 0)[None, :, None], B_KREM * 1.6, B_FIO), .9)); q = _okrag(c, R + 14, u, v, 1, -t * 1.7, -t * 1.7)[0]; L.append((_okrag(q, 11, u, o, 12), 8.0, B_KREM, 7.0))
    return dict(platy=P_, linie=L, napisy=_poziom_napisu('zeton', (x, g, 1556.0), 88.0, B_KREM * .75 + B_FIO * .3), snop=((x, g, 915.0), 150.0, c, R, B_FIO))


def _meduza(t):
    x, g, _ = _miejsce('meduza'); f = .5 + .5 * math.sin(t * TAU / 5); R, H = 185 * (.86 + .22 * f), 172 * (1.10 - .22 * f); c = np.array([x, g, 372 + 330.0 + 14 * f]); b = np.linspace(.02, math.pi / 2 + .22, 17); a = np.linspace(0, TAU, 73); BB, AA = np.meshgrid(b, a, indexing='ij'); zeb = .5 + .5 * np.cos(AA * 12); P_ = [_siatka(c + np.stack([R * np.sin(BB) * np.cos(AA) * (1 + .03 * zeb), R * np.sin(BB) * np.sin(AA) * (1 + .03 * zeb), H * np.cos(BB) - 10 * zeb * (BB > 1.5)], -1), _mix(np.broadcast_to(B_TUR, (*BB.shape, 3)), np.broadcast_to(B_LOD * 1.2, (*BB.shape, 3)), zeb ** 3), .22 + .75 * (BB / b[-1]) ** 3)]; L = []
    P_.append(_siatka(c + np.stack([R * .45 * np.sin(BB) * np.cos(AA), R * .45 * np.sin(BB) * np.sin(AA), H * .55 * np.cos(BB)], -1), B_KOR, .35 + .3 * f)); s = np.linspace(0, 1, 26)
    for i in range(10):
        q = i * TAU / 10 + .2; d, e = np.array([math.cos(q), math.sin(q), 0]), np.array([-math.sin(q), math.cos(q), 0]); r = R * (.80 - .34 * s) + 18 * np.sin(s * 7 - t * 1.9 + i); S = c + np.outer(r, d) + np.outer(14 * np.sin(s * 5 - t * 1.4 + i * 2), e) - np.outer(330 * s, [0, 0, 1.]); w = (17 * (1 - .75 * s))[:, None]; P_.append(_siatka(np.stack([S - e * w, S, S + e * w], 1), _mix(np.broadcast_to(B_TUR, (26, 3, 3)), np.broadcast_to(B_KOR * 1.2, (26, 3, 3)), np.repeat(gladko(.4, .95, s)[:, None], 3, 1)), .9))
    L.append((_okrag(c + (0, 0, H * math.cos(1.57)), R, np.array([1., 0, 0]), np.array([0, 1., 0]), 72), 3.0, B_TUR, 4.0)); return dict(platy=P_, linie=L, napisy=_poziom_napisu('meduza', (x - 40, g - 170, 948.0), 74.0, B_TUR * .6 + B_KREM * .5), snop=((x, g, 352.0), 60.0, c - (0, 0, 60.0), R * .9, B_TUR))


def _rejs(t):
    """Liniowiec ze światła, burtą do gracza: kadłub, trzy pokłady z oknami, dwa koralowe kominy; kołysze się na dwóch wstęgach fal."""
    x, g, _ = _miejsce('manta'); e = ku_graczowi(x, g); pr = _prawo(e); z = np.array([0, 0, 1.0]); ko = .035 * math.sin(t * TAU / 8); d, go = pr * math.cos(ko) + z * math.sin(ko), z * math.cos(ko) - pr * math.sin(ko); c = np.array([x + 60, g + 250, 945.0]) + pr * 70 * math.sin(t * TAU / 32) + z * 9 * math.sin(t * TAU / 8 + 1); P_, L = [], []; L2 = 300.0; u = np.linspace(-1, 1, 41); v = np.linspace(0, 1, 5)
    def plat(lo, hi, dol, gora, moc, ile=2):                                       # pole między dwiema krzywymi, z przodu i z tyłu bryły
        for s in ((1, -1) if ile > 1 else (0,)): S = np.stack([c + e * 17 * s + np.outer(q_, d) + np.outer(lo + (hi - lo) * w, go) for w in v], 1); P_.append(_siatka(S, _mix(np.broadcast_to(dol, S.shape), np.broadcast_to(gora, S.shape), np.broadcast_to(v[None], S.shape[:2])), moc))
    q_ = u * L2; gorna = 62 + 30 * np.clip((u - .45) / .55, 0, 1) ** 2 + 8 * np.clip((-u - .6) / .4, 0, 1) ** 2; kil = 58 * np.clip((u - .62) / .38, 0, 1) ** 1.7 + 44 * np.clip((-u - .80) / .20, 0, 1) ** 2; plat(np.minimum(kil, gorna - 1), gorna, B_TUR * .9, B_TUR * .6 + B_LOD * .7, .85); r = np.concatenate([np.outer(q_, d) + np.outer(gorna, go), (np.outer(q_, d) + np.outer(np.minimum(kil, gorna - 1), go))[::-1], (np.outer(q_, d) + np.outer(gorna, go))[:1]]); L.append((c + e * 18 + r, 2.6, B_KREM, 3.2))
    for i, (a0, a1) in enumerate(((-.80, .42), (-.66, .30), (-.46, .14))):
        q_ = np.linspace(a0, a1, 13) * L2; h0 = 64 + 27 * i; plat(0 * q_ + h0, 0 * q_ + 25 + h0 - 9 * np.clip((q_ / L2 - a1 + .10) / .10, 0, 1), B_LOD * .8, B_LOD * 1.05, .80)
        for w in np.arange(a0 * L2 + 14, a1 * L2 - 22, 22.0): o = c + e * 19 + d * w + go * (h0 + 11); P_.append((np.array([o, o + d * 11, o + d * 11 + go * 7, o + go * 7]), np.array([(0, 1, 2), (0, 2, 3)]), np.tile(B_ZLO * 2.6, (4, 1))))
    for w in np.arange(-.78 * L2, .60 * L2, 27.0): o = c + e * 19 + d * w + go * 38; L.append((_okrag(o, 4.0, d, go, 10), 1.8, B_KREM, 3.6))
    for w in (-.30, -.04): q_ = np.linspace(w, w + .13, 5) * L2; pochyl = -12.0; P_ += [_siatka(np.stack([c + e * 17 * s + np.outer(q_ + pochyl * k, d) + np.outer(0 * q_ + 145 + 48 * k, go) for k in v], 1), np.where((np.abs(v[None, :, None] - .75) < .13), B_KREM * 1.2, B_KOR), 1.0) for s in (1, -1)]
    q = np.linspace(-1, 1, 61)
    for i, (h, gr, moc) in enumerate(((-6, 12, 1.2), (-30, 7, .8))): f = 11 * np.sin(q * 11 - t * 1.6 + i * 1.2); S = c * (1, 1, 0) + np.array([0, 0, 945.0]) + e * 30 + np.outer(q * (380 - 60 * i), pr) + np.outer(h + f, z); w = gr * np.sqrt(np.clip(1 - q ** 4, 0, 1)); P_.append(_siatka(np.stack([S - np.outer(w, z), S + np.outer(w, z)], 1), B_TUR, moc))
    return dict(platy=P_, linie=L, napisy=_poziom_napisu('rejs', (x + 60, g + 300, 760.0), 84.0, B_TUR * .55 + B_KREM * .5), snop=((x + 95, g + 325, 640.0), 24.0, c + z * 20, 170.0, B_TUR))


def _fortuna(t, okret=1e9):
    """`okret` — odległość okrętu od płaszczyzny Koła [m]: poniżej 1500 m tarcza rozsuwa się i gaśnie, przy 400 m zostaje sama słaba obręcz."""
    q = U.KOLO; c = np.array((*q['s'], 640.0)); u0, v0 = np.array((*U.V, 0.0)), np.array([0, 0, 1.0]); k = -t * TAU / 90; u, v = math.cos(k) * u0 + math.sin(k) * v0, -math.sin(k) * u0 + math.cos(k) * v0; otw = float(np.clip((okret - 400) / 1100, 0, 1)); L, P_ = [], []; r0 = 190 + 280 * (1 - otw); ob = [B_KOR, B_ZLO, B_FIO, B_ZLO, B_TUR, B_ZLO]
    for i in range(24):
        a = np.linspace(i * TAU / 24, (i + 1) * TAU / 24, 6); w = np.cos(a)[:, None] * u + np.sin(a)[:, None] * v; pole = np.stack([c + w * r for r in (r0, 330, 470)]) if otw > .05 else None; b = ob[i % 6]
        if pole is not None: P_.append(_siatka(pole, b, .44 * otw))
        P_.append(_siatka(np.stack([c + w * r for r in (478, 560)]), B_KREM if i % 2 else B_KOR * .9, .80 * (.25 + .75 * otw))); L.append((np.array([c + w[0] * r0, c + w[0] * 478]), 2.4, B_KREM, 1.8 * otw))
    for r, gr, m, b in ((566, 6.5, 4.0, B_ZLO), (474, 4.0, 3.0, B_KREM), (r0, 3.0, 2.6, B_ZLO)): L.append((_okrag(c, r, u, v, 120), gr, b, m * (.25 + .75 * otw)))
    a = t * 1.1; L.append((_okrag(c + (math.cos(a) * u + math.sin(a) * v) * 519, 24, u, v, 14), 8.0, B_KREM, 6.0 * otw)); W = napis('KOŁO FORTUNY', 104.0, (float(q['s'][0]), float(q['s'][1]), 1262.0), B_ZLO * .7 + B_KREM * .5, 3.6 * (.2 + .8 * otw)); return dict(platy=P_, linie=L, napisy=[W], snop=None)


def _rozdanie(t):
    x, g, _ = _miejsce('wachlarz'); e = ku_graczowi(x, g); pr = _prawo(e); f = .62 + .38 * math.sin(t * TAU / 12); c0 = np.array([x, g, 1290.0]) + e * 60; P_, L = [], []; zn = [B_LOD, B_KOR, B_LOD, B_KOR, B_LOD]
    for i in range(5):
        a = (i - 2) * .30 * f; go = np.array([0, 0, math.cos(a)]) + pr * math.sin(a); bo = pr * math.cos(a) - np.array([0, 0, math.sin(a)]); o = c0 + go * 500 + e * (i - 2) * 9; k = np.linspace(-1, 1, 5); KX, KY = np.meshgrid(k, k, indexing='ij'); P_.append(_siatka(o + KX[..., None] * 95 * bo + KY[..., None] * 140 * go, B_LOD, .34 + .12 * (np.abs(KX) + np.abs(KY)))); r = [o + bo * p * 95 + go * q * 140 for p, q in ((-1, -1), (1, -1), (1, 1), (-1, 1), (-1, -1))]; L.append((np.array(r), 3.2, B_LOD * .6 + B_KREM * .5, 4.0))
        h = np.linspace(0, TAU, 41); s = np.stack([np.sin(h) ** 3 * 16, 13 * np.cos(h) - 5 * np.cos(2 * h) - 2 * np.cos(3 * h) - np.cos(4 * h)], 1) if i % 2 else np.stack([np.sign(np.cos(h)) * np.abs(np.cos(h)) ** 1.6 * 15, np.sign(np.sin(h)) * np.abs(np.sin(h)) ** 1.6 * 21], 1); s = s * 2.7; K3 = o + s[:, :1] * bo + s[:, 1:] * go + e * 1.5; P_.append((np.concatenate([[o + e * 1.5], K3]), np.stack([0 * np.arange(1, 41), np.arange(1, 41), np.arange(2, 42)], 1), np.tile(zn[i] * 2.6, (42, 1))))
    return dict(platy=P_, linie=L, napisy=_poziom_napisu('rozdanie', (x + e[0] * 90, g + e[1] * 90, 1985.0), 96.0, B_LOD * .5 + B_KREM * .6), snop=None)


def _ryba(t):
    """Latająca ryba: kadłub z przekrojów, rozłożone płetwy, ogon; leci łukiem nad parkiem w poprzek spojrzenia."""
    s0 = U.PARK['s']; e = ku_graczowi(*s0); pr = _prawo(e); f = (t % 14) / 14; a = -.62 + 1.24 * f; c = np.array([s0[0], s0[1], 640.0]) + e * 260 + pr * 900 * math.sin(a) + np.array([0, 0, 570 * (math.cos(a) - .78) / .22]); d = pr * math.cos(a * 1.35) - np.array([0, 0, math.sin(a * 1.35)]); go = np.cross(e, d); go = go if go[2] > 0 else -go; dl = 460.0; s = np.linspace(0, 1, 27); r = 46 * np.sin(math.pi * np.clip(s * .93 + .05, 0, 1)) ** .75 * (1 - .45 * s); q = np.linspace(0, TAU, 21); fal = 16 * np.sin(s * 5 - t * 3) * s
    S = c + np.outer((.45 - s) * dl, d) + np.outer(fal, go); P_ = [_siatka(S[:, None] + r[:, None, None] * (np.cos(q)[None, :, None] * e * .7 + np.sin(q)[None, :, None] * go), _mix(np.broadcast_to(B_TUR, (27, 21, 3)), np.broadcast_to(B_LOD * 1.3, (27, 21, 3)), np.broadcast_to(gladko(-.2, .9, np.sin(q))[None], (27, 21))), .75)]; L = []
    for z, k in ((1, 1.0), (-1, .8)):                                              # płetwy jak skrzydła, z promieniami
        n = np.linspace(0, 1, 13); m = np.linspace(0, 1, 9); N, M_ = np.meshgrid(n, m, indexing='ij'); ko = .30 + 1.05 * N; dlg = 300 * k * np.sin(math.pi * (.30 + .52 * N)) ** 1.2; b0 = c + d * dl * .17; P = b0 + (-np.cos(ko) * dlg * M_.T.T)[..., None] * d + (np.sin(ko) * dlg * M_)[..., None] * (go * (.80 if z > 0 else -.35) + e * z * .55); P_.append(_siatka(P, B_FIO * .7 + B_TUR * .5, .25 + .65 * M_)); [L.append((P[i], 1.7, B_LOD, 2.6)) for i in range(0, 13, 2)]
    og = S[-1]; n = np.linspace(0, 1, 11)                                          # ogon: dwa wygięte sierpy, ku końcom z turkusu w koral
    for z in (1, -1): dl_o = 150 if z > 0 else 125; sr = og - np.outer(dl_o * n ** 1.25, d) + np.outer(z * dl_o * .92 * n ** .8, go) + np.outer(10 * np.sin(t * 3 + n * 2), e); sz = 21 * np.sin(math.pi * np.clip(n * .82 + .16, 0, 1)) ** .8; w = d * .75 + go * z * .5; P_.append(_siatka(np.stack([sr - sz[:, None] * w, sr, sr + sz[:, None] * w], 1), _mix(np.broadcast_to(B_TUR, (11, 3, 3)), np.broadcast_to(B_KOR * 1.1, (11, 3, 3)), np.repeat(gladko(.25, 1.0, n)[:, None], 3, 1)), .85)); L.append((sr, 1.6, B_LOD, 2.2))
    oko = c + d * dl * .37 + go * 12 + e * 24; L.append((_okrag(oko, 6, d, go, 12), 4.0, B_KREM, 6.0))
    return dict(platy=P_, linie=L, napisy=_poziom_napisu('ryba', (float(s0[0]) - 60, float(s0[1]) - 60, 1590.0), 96.0, B_TUR * .5 + B_KREM * .6), snop=None)


def _golfsztrom(t):
    """Nad szczytem „Szpilki”: pod napisem płynie wstęga prądu, turkus przechodzi w koral."""
    import kolejka as F
    P = F.ramka(F.s_zn('szczyt'))[0]; e = ku_graczowi(P[0], P[1]); pr = _prawo(e); s = np.linspace(-1, 1, 61); c = np.array([P[0] + 60, P[1] - 120, 0.0]); P_ = []
    for i, (h, gr, moc) in enumerate(((1318, 15, 1.5), (1284, 8, 1.0), (1256, 5, .7))): f = 17 * np.sin(s * 5.2 - t * 1.3 + i * .7) * (1 - .3 * i); S = c + np.outer(s * (320 - 50 * i) - 60, pr) + np.array([0, 0, h]) + np.outer(f, [0, 0, 1.0]); w = gr * np.sqrt(np.clip(1 - s ** 4, 0, 1)); P_.append(_siatka(np.stack([S - np.outer(w, [0, 0, 1.]), S + np.outer(w, [0, 0, 1.])], 1), _mix(np.broadcast_to(B_TUR, (61, 2, 3)), np.broadcast_to(B_KOR * 1.2, (61, 2, 3)), np.repeat(gladko(-.5, .8, s)[:, None], 2, 1)), moc))
    return dict(platy=P_, linie=[], napisy=[napis('GOLFSZTROM', 70.0, (c[0] - pr[0] * 60, c[1] - pr[1] * 60, 1364.0), B_KOR * .45 + B_KREM * .7, 2.8), napis('81 KM · TRZYMAJ KAPELUSZ', 27.0, (c[0] - pr[0] * 60, c[1] - pr[1] * 60, 1204.0), B_KREM, 2.2)], snop=None)


def _dno(t):
    c = np.array([10160.0, -560.0, -2152.0]); P_ = []
    for i in range(5):
        h = 200 * (1 - ((i / 5 + t / 9) % 1)); r = np.linspace(0, TAU, 5)[:-1]
        for a in r: d, e = np.array([math.cos(a), math.sin(a), 0]), np.array([-math.sin(a), math.cos(a), 0]); w = lambda q, z: c + d * 120 + e * q + np.array([0, 0, h + z]); P_.append((np.array([w(-56, 34), w(0, 0), w(56, 34), w(56, 14), w(0, -20), w(-56, 14)]), np.array([(0, 1, 4), (0, 4, 5), (1, 2, 3), (1, 3, 4)]), np.tile(B_MAG * 2.2 * math.sin(math.pi * h / 200), (6, 1))))
    return dict(platy=P_, linie=[], napisy=[], snop=None)


_HOLO = dict(zeton=_zeton, meduza=_meduza, rejs=_rejs, fortuna=_fortuna, rozdanie=_rozdanie, ryba=_ryba, golfsztrom=_golfsztrom, dno=_dno)
def hologram(id_, t, **k): return _HOLO[id_](t, **k)


def trojkaty_hologramu(id_, t, gr=1.0, co='wszystko', **k):
    """Hologram jako jedna siatka świateł: (V, F, C × krycie, czyli n × 4) — płaty, rury z linii, snop i napisy. `co`: „bryla” bez napisów, „napisy” same litery (świecą tylko licem do gracza, od tyłu byłyby w lustrze)."""
    B = hologram(id_, t, **k); kr = lambda q, a: (q[0], q[1], np.column_stack([q[2], np.broadcast_to(a, (len(q[2]),))])); gas = 1.0 if id_ != 'fortuna' else float(np.clip((k.get('okret', 1e9) - 400) / 1100, 0, 1)); W = ([kr((V, F, C * JASNOSC[0]), KRYCIE[0] * gas * np.clip(C.max(1) * 2.4, 0, 1)) for V, F, C in B['platy']] if co != 'napisy' else []) + ([kr((V, F, C * JASNOSC[2]), KRYCIE[2] * gas) for V, F, C in B['napisy']] if co != 'bryla' else [])
    for P, r, barwa, moc in B['linie'] if co != 'napisy' else ():
        P = np.asarray(P, float)
        if moc < .02: continue
        d = np.gradient(P, axis=0); d /= np.maximum(np.linalg.norm(d, axis=1, keepdims=True), 1e-9); a = np.cross(d, (0, 0, 1.0)); z = np.linalg.norm(a, axis=1) < .05; a[z] = np.cross(d[z], (1.0, 0, 0)); a /= np.linalg.norm(a, axis=1, keepdims=True); b = np.cross(d, a); f = np.linspace(0, TAU, 6); R = P[:, None] + r * gr * (np.cos(f)[None, :, None] * a[:, None] + np.sin(f)[None, :, None] * b[:, None]); W.append(kr(_siatka(R, barwa, moc * .5 * JASNOSC[1]), KRYCIE[1] * gas * min(1, moc)))
    if B.get('snop') and co != 'napisy': c0, r0, c1, r1, barwa = B['snop']; a = np.linspace(0, TAU, 41); k_ = np.stack([np.cos(a), np.sin(a), 0 * a], 1); W.append(kr(_siatka(np.stack([np.asarray(c0, float) + k_ * r0, np.asarray(c1, float) + k_ * r1]), barwa, np.array([[.050] * 41, [.004] * 41])), KRYCIE[3]))
    o = np.cumsum([0] + [len(q[0]) for q in W[:-1]]) if W else []; return (np.concatenate([q[0] for q in W]), np.concatenate([q[1] + i for q, i in zip(W, o)]), np.concatenate([q[2] for q in W])) if W else (np.zeros((0, 3)), np.zeros((0, 3), int), np.zeros((0, 4)))


def raport():
    print('PODŁOGI'); ha = 0
    for n, q in PODLOGI.items():
        K = komorki(n); Q = K['Q']; d1, d2 = Q[:, 2] - Q[:, 0], Q[:, 3] - Q[:, 1]; pow_ = .5 * np.abs(d1[:, 0] * d2[:, 1] - d1[:, 1] * d2[:, 0]).sum() / 1e4; ha += pow_; print(f'  {n:9} {q["tytul"]:28} {pow_:6.1f} ha  {len(np.unique(K["pole"])):5d} pól  {len(Q):6d} komórek  świeci {udzial(K, 3.0):.0%}, fala {udzial(K, 3.3, "fala"):.0%}  g {Q[..., 1].min():.0f}…{Q[..., 1].max():.0f}  h {Q[..., 2].min():.0f}…{Q[..., 2].max():.0f}')
    print(f'  razem {ha:.0f} ha\nHOLOGRAMY')
    for n, q in HOLOGRAMY.items(): P = np.concatenate([trojkaty_hologramu(n, t)[0] for t in np.arange(0, 16, 2.0)]); lo, hi = P.min(0), P.max(0); print(f'  {n:10} x {lo[0]:6.0f}…{hi[0]:6.0f}  g {lo[1]:6.0f}…{hi[1]:6.0f}  h {lo[2]:6.0f}…{hi[2]:6.0f}   {" / ".join(q["haslo"])}')


if __name__ == '__main__': sys.stdout.reconfigure(encoding='utf-8'); raport()
