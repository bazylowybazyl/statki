# AKWEDUKT · fala: cewki pod prądem wokół każdej platformy. Pełny blask pod platformą, krótkie narastanie przed dziobem i dłuższe
# wygasanie za rufą. Przy Atlasie prąd widać też w łękach, którymi schodzi z obręczy do szyny. Cewki stoją w miejscu (rozmywa je pęd).
from ak_bryly import *
from ak_przeslo import KC, KB, RYL, RYP, RB, Z_CEWKI, Z_CEWKI_B, LEK_G
import statki

N = 9
STOPNIE = [w.nowy_kolor(f'AK • fala {i}', tuple(a + (b - a) * (i / (N - 1)) ** 2.0 for a, b in zip((.002, .028, .040), (.30, .92, 1.08))), 1.0) for i in range(N)]


def moc(dx, pol, przod, tyl):
    """1 pod platformą (połowa długości `pol`), dalej wygaszanie; dx dodatnie = przed dziobem."""
    d = abs(dx) - pol
    return 1.0 if d <= 0 else math.exp(-d / (przod if dx > 0 else tyl))


def _barwa(m):
    i = round(m * (N - 1)); return STOPNIE[i] if i > 0 else None


def cewki(srodki, x0, y, z, dx, dy, krok, ile, pol, przod, tyl, kier=1):
    """Świecące zwoje dokładnie nad cewkami przęseł `srodki` (x w miejscu), w układzie z początkiem w x0 → listy na pół przęsła."""
    wyn = {}
    for c in srodki:
        for i in range(ile):
            x = c - STYK + (i + .5) * krok; m = moc((x - x0) * kier, pol, przod, tyl); k = _barwa(m)
            if k: wyn.setdefault((c, x > c), []).append((x, m, k))
    for (c, _), l in wyn.items():
        a, b = dx / 2, dy / 2; e = min(a, b); s = e * .52
        for x, m, k in l:
            X = x - c; zwoj(X, y, z + 2.6, a - e * .10, b - e * .10, s, e * .22, k)                     # zwój zewnętrzny pełnym blaskiem, wewnętrzny ciszej
            q = round(m * (N - 1) * .62)
            if q: zwoj(X, y, z + 2.4, a - e * .42, b - e * .42, s * .6, e * .09, STOPNIE[q])
            q = round(m * (N - 1) * .40)
            if q: r = [(X + u, y + v, z + 2.2) for u, v in _osm(a - e * .56, b - e * .56, s * .42)]; wielokat(r, STOPNIE[q])
        yield c, l


def _osm(a, b, s): return [(-a + s, -b), (a - s, -b), (a, -b + s), (a, b - s), (a - s, b), (-a + s, b), (-a, b - s), (-a, -b + s)]


def postaw(miejsce, baza, rodzaj='przeslo', leki=True, zasieg=26000, od=-1e9):
    ile = 0
    def zamknij(nazwa, c):
        nonlocal ile
        o = w.czesc(nazwa); o['rodzaj'] = rodzaj; baza.postaw(o, [(c, 0, 0)], z_pasa=baza.Z_TUNELU); ile += 1
    okrety = list(statki.OKRETY[miejsce]) if statki._bez_statkow() else [x for x in (statki.okret(miejsce),) if x is not None]
    for x0 in okrety:
        if abs(baza.os_lotu(baza.trasa.km(miejsce, x0))[0] - baza.Z_TUNELU) > 1: continue            # na zejściu i rampie robi to następny krok
        sr = baza.przesla_od_do(x0 - 5200, x0 + 4200)
        for y, dy in ((RYL, 132), (RYP, 188)):
            for c, _ in cewki(sr, x0, y, Z_CEWKI, 115, dy, KC, 16, 800, 420, 1050): zamknij(f'Akwedukt · fala {y:.0f} {c:.0f}', c)
        for c in sr:                                                         # zasobniki przy szynie oporowej oddają energię: jarzy się oko kopuły
            for i in range(9):                                               # na styku przęseł świeci po połowie z każdej strony
                x = c - STYK + i * 236.5; k = _barwa(moc(x - x0, 700, 500, 1300) * .8); a0, n = (-pi / 2, 8) if i == 0 else (pi / 2, 8) if i == 8 else (0, 16)
                d = 2.5 if i == 0 else -2.5 if i == 8 else 0
                if k: wielokat([(x - c + d + (19 - abs(d)) * cos(a0 + j * pi / 8), 738 + 19 * sin(a0 + j * pi / 8), -466.5) for j in range(n + (n == 8))], k); zamknij(f'Akwedukt · zasobnik {c:.0f} {i}', c)
        if leki:
            for c in sr:
                for s in (-1, 1):
                    x = c + s * STYK; m = moc(x - x0, 500, 900, 1500); k = _barwa(m * .85)
                    if not k: continue
                    with lustro_x(s): przemiec([((STYK - 52, o[1], o[2]), e, f) for o, e, f in tor_yz(LEK_G)], [(-9, 0), (0, -9), (9, 0)], k, zam=False)
                    zamknij(f'Akwedukt · prąd w łęku {c:.0f} {s}', c)
    srodek = okrety[0] if okrety else 0
    for nazwa, x0, pas, kier in statki.rozklad(miejsce):
        if abs(x0 - srodek) > zasieg or x0 < od: continue
        y0 = baza.trasa.PASY[pas][0]; pol = {'jacht': 215, 'liniowiec': 290, 'kurier': 60}.get(nazwa, 140); sr = baza.przesla_od_do(x0 - 3400, x0 + 3400)
        for sy in (-1, 1):
            for c, _ in cewki(sr, x0, y0 + sy * RB, Z_CEWKI_B, 91, 74, KB, 20, pol, 160, 420, kier): zamknij(f'Akwedukt · fala {nazwa} {x0:.0f} {sy} {c:.0f}', c)
    return ile
