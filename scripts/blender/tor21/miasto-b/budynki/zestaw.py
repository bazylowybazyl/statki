# MIASTO B · część „budynki”: kasyna, hotele, wille, nabrzeże, półświatek. Umowa: docs/nowa-gra/KONTRAKT-miasto-rozrywki-w-grze.md, „Budynki”.
#   czesci()  — siatki z wypiek/*.npz (wytwarza je `python wypiek.py`, bez Blendera), obrócone z układu stylu (+Y lico) do planu (+Y w głąb)
#   rozstaw() — miejsca z projektu (uklad.py i reguły z zycie.py), czysty numpy
import json
import math
import sys
from pathlib import Path
import numpy as np

TU = Path(__file__).resolve().parent
TOR = TU.parents[1]
WYPIEK = TU / 'wypiek'
for _k in (TOR / 'wspolne', TOR / 'koncepcje/miasto-rozrywki'):
    if str(_k) not in sys.path: sys.path.insert(0, str(_k))
import uklad as U  # noqa: E402

PI = math.pi
# Progi zmiany poziomów i koniec rysowania [m od kuli obejmującej], wg przedrostka id
PROGI = dict(manta=(2500, 9000, 90000), lodzik=(2500, 9000, 90000), perla=(2300, 9000, 90000), cien=(2300, 9000, 90000), stepka=(1800, 7000, 60000), wir=(2600, 10000, 90000), meduza=(2300, 8000, 90000), zagiel=(2600, 10000, 90000), bukszpryt=(2000, 7000, 90000), wachlarz=(2800, 11000, 90000), grzywacz=(2300, 9000, 90000), oko=(2300, 9000, 90000),
             kaskada=(2300, 8500, 90000), fala=(1900, 6500, 70000), lisc=(700, 2600, 20000), krople=(900, 3600, 20000), wydma=(1500, 5500, 60000), posesja=(1200, 4500, 40000), polka=(2600, 9000, 90000), podszewka=(1100, 4500, 50000), podszewka_ciepla=(1100, 4500, 50000), siec=(1000, 4000, 40000), skrytka=(1000, 4000, 40000), pomost_mariny=(1500, 6000, 60000), palec_mariny=(1000, 4500, 40000), grobla=(1300, 6000, 60000))
WYSOKI_LISC = 30.0                                    # h, od którego willa stoi na tarasie, a nie nad morzem
BEZ_DRZEW = ('lisc',)                                 # drzewa między willami sadzi Palma


def _przedrostek(id_): q = id_.rsplit('_', 1); return q[0] if q[-1].isdigit() else id_


def _siatka(z, n, cieple=False):
    """Zapis wypieku → siatka z umowy: Y zmienia znak, kolejność narożników się odwraca, żeby iloczyn dalej wskazywał na zewnątrz."""
    *lo, sk = z[n + '.o']; p = (z[n + '.p'].astype(np.float64) * sk + lo).astype(np.float32).reshape(-1, 3, 3)[:, ::-1]; q = (z[n + '.n'].astype(np.float32) / 127).reshape(-1, 3, 3)[:, ::-1]; pal = z[n + '.k']
    if cieple: import wypiek; pal = wypiek.ociepl(pal)
    k = pal[z[n + '.i'].reshape(-1, 3)[:, ::-1]]; f = np.array((1, -1, 1), np.float32); q = q * f; q /= np.maximum(np.linalg.norm(q, axis=2, keepdims=True), 1e-6); uv = z[n + '.u'].reshape(-1, 3, 2)[:, ::-1].reshape(-1, 2) if n + '.u' in z.files else None
    return dict(poz=(p * f).reshape(-1, 3), nor=q.reshape(-1, 3), kol=k.reshape(-1, 4).astype(np.float32), uv=uv)


# Opera w stylu ma przed schodami własny pomost z jachtami. W mieście stoi licem do kanału, więc wypadał na jezdni za murem nabrzeża.
BEZ_POMOSTU = dict(grzywacz=-249.0)
def _bez_pomostu(s, y):
    if s is None: return None
    m = np.repeat(s['poz'].reshape(-1, 3, 3)[..., 1].min(1) > y, 3); return {k: v if v is None else v[m] for k, v in s.items()}


def _czesc(id_, plik, cieple=False):
    with np.load(plik) as z:
        o = _przedrostek(id_); D = z['drzewa'].astype(float).reshape(-1, 10) * (1, -1, 1, 1, 1, -1, 1, 1, 1, 1); L = z['lampy'].astype(float).reshape(-1, 12); opis = dict(nazwa=str(z['nazwa']) + (' (ciepła)' if cieple else ''), budzet=int(z['budzet']), jedyny=str(z['rodzaj']) == 'dominanta', progi=PROGI[o], otwarte=True)      # `otwarte`: tyły sprawdza i domyka naprawa.py, z kierunków, z których gracz w ogóle patrzy
        if len(D) and o not in BEZ_DRZEW: opis['drzewa'] = D
        if len(L): opis['lampy'] = [dict(p=[q[0], -q[1], q[2]], kier=[q[3], -q[4], q[5]], moc=q[6], rozmiar=[q[7], q[8]], barwa=[*q[9:12]]) for q in L.tolist()]
        bez = (lambda s: _bez_pomostu(s, BEZ_POMOSTU[id_])) if id_ in BEZ_POMOSTU else (lambda s: s)
        if id_ in BEZ_POMOSTU and 'drzewa' in opis: opis['drzewa'] = opis['drzewa'][opis['drzewa'][:, 1] > BEZ_POMOSTU[id_]]
        return dict(poziomy=[bez(_siatka(z, f'p{i}', cieple)) for i in range(3)], szklo=bez(_siatka(z, 'sz')) if 'sz.p' in z.files else None, ekrany=[dict(nazwa=str(n), siatka=_siatka(z, f'e{i}')) for i, n in enumerate(z['ekrany'])], opis=opis)


def czesci():
    import wypiek
    C = {}
    for id_ in wypiek.LISTA:
        p = WYPIEK / f'{id_}.npz'
        if not p.exists(): print(f'  !! {id_}: brak wypieku (python scripts/blender/tor21/miasto-b/budynki/wypiek.py {id_})', flush=True); continue
        C[id_] = _czesc(id_, p)
        if id_.startswith('podszewka_'): C[id_.replace('podszewka_', 'podszewka_ciepla_')] = _czesc(id_.replace('podszewka_', 'podszewka_ciepla_'), p, True)
    return C


# ═══ Miejsca ═══
def _r(*a): return np.random.default_rng([abs(int(q)) for q in a])
def _na(x, g): return U.wysokosc(np.atleast_1d(np.asarray(x, float)), np.atleast_1d(np.asarray(g, float)))
def _lad(x, g): return U.lad(np.asarray(x, float), np.asarray(g, float))


class _Spis(dict):
    def wpisz(self, id_, x, g, h, kat, skala=1.0, sy=1.0, sz=1.0):
        """Wiersze (x, g, h, obrót [°], skala, ziarno, mnożnik Y, mnożnik Z); `kat` w radianach jak w projekcie."""
        x, g, h, kat, skala, sy, sz = (np.atleast_1d(q).astype(float) for q in np.broadcast_arrays(*(np.asarray(q, float) for q in (x, g, h, kat, skala, sy, sz)))); od = len(self.setdefault(id_, [])) and sum(map(len, self[id_])); self[id_].append(np.column_stack([x, g, h, np.degrees(kat) % 360, skala, od + np.arange(len(x)), sy, sz]))


def _palma():
    """Miejsca willi i posesji z części „palma” (ksztalt.py); bez niej ta sama reguła z projektu, liczona tutaj."""
    try:
        k = str(TOR / 'miasto-b/palma')
        if k not in sys.path: sys.path.append(k)
        import ksztalt; return ksztalt.wille(), ksztalt.posesje()
    except Exception as e: print(f'  palma/ksztalt.py niedostępny ({type(e).__name__}: {e}), wille i posesje bez miejsc', flush=True); return np.zeros((0, 6)), np.zeros((0, 6))


def _kaskady():
    """Lista „Kaskad” wprost z tekstu zycie.py (moduł potrzebuje Blendera): (x, metry za brzegiem w głębi, skala)."""
    import ast, re
    zr = (TOR / 'koncepcje/miasto-rozrywki/zycie.py').read_text(encoding='utf-8'); return ast.literal_eval(re.search(r'^KASKADY = (\[.*?\])', zr, re.M | re.S).group(1))


def jedyne(S):
    wys = dict(lodzik=U.H_WODY + 4, zagiel=float(U.h_pietra(8)), stepka=U.PIETRA[2][1] + 14, manta=U.H_BULWARU, bukszpryt=U.H_BULWARU)
    for n, x, g, k, s in U.JEDYNE: S.wpisz(n, x, g, wys.get(n, float(_na(x, g)[0])), math.radians(k), s)


def palma(S):
    """Wille, posesje, wieże i wydmy na pniu i falochronie (zycie.py: na_palmie)."""
    W, B = _palma(); L = _r(4); os_ = math.radians(U.OS)
    for i in range(3):
        for q, nr in ((W[i::3][W[i::3][:, 2] <= WYSOKI_LISC], i), (W[i::3][W[i::3][:, 2] > WYSOKI_LISC], i + 3)) if len(W) else ():      # wyżej niż brzeg morza willa nie ma pomostu z łodzią
            if len(q): S.wpisz(f'lisc_{nr}', q[:, 0], q[:, 1], q[:, 2], np.radians(q[:, 3]), q[:, 4])
        q = B[i::3]
        if len(q): S.wpisz(f'posesja_{i}', q[:, 0], q[:, 1], q[:, 2], np.radians(q[:, 3]), q[:, 4])
    u = np.arange(-4020, -2400, 390.0); k = np.arange(len(u))
    for z in (-1, 1):
        x, g = U.osiowo(u + 95 * z, z * 78.0); w = (k * 2 + (z > 0)) % 3
        for i in range(3): m = w == i; S.wpisz(f'fala_{i}', x[m], g[m], U.H_BULWARU + 6, os_ + (PI if z > 0 else 0), .62 + .12 * ((k[m] * 7) % 3) / 2)
    n = 0
    def wydmy(x, g, h, kat, sx, sy, sz):                                      # odmiany na przemian; skala projektu (sx, sy, sz) → skala i dwa mnożniki
        nonlocal n; x, g, h, kat, sx, sy, sz = (np.array(q, float) for q in np.broadcast_arrays(x, g, h, kat, sx, sy, sz)); o = (n + np.arange(len(x)) * 2 + np.arange(len(x)) // 5) % 3; n += len(x) + 1
        for i in range(3): m = o == i; m.any() and S.wpisz(f'wydma_{i}', x[m], g[m], h[m], kat[m], sx[m], sy[m] / sx[m], sz[m] / sx[m])
    for z in (-1, 1): u = np.concatenate([np.arange(U.poczatek_pnia(k) + 120, (U.poczatek_pnia(k + 1) if k < 8 else 2200) - 60, 150.0) for k in range(1, 9)]); x, g = U.osiowo(u, z * 72.0 + 0 * u); wydmy(x, g, U.h_grzbietu(u), os_ + (PI if z > 0 else 0), .40, .55, .34)
    kk = np.concatenate([[q for q in np.arange(a + 5.5, b - 5, 6.0) if abs(q - a - 23.5) > 3] for a, b in U.WYSPY_FALOCHRONU]); f = np.radians(kk); x, g = U.osiowo((U.R_FALOCHRONU + 34) * np.cos(f), (U.R_FALOCHRONU + 34) * np.sin(f)); wydmy(x, g, _na(x, g) - .5, f + os_ + PI / 2 + PI, .82, .62, .95 * L.uniform(.6, 1.15, len(f)))
    f = np.radians(np.arange(28, 124, 4.6)); r = U.R_ZATOKI + 40; x, g = U.osiowo(r * np.cos(f), r * np.sin(f)); r = r + np.clip(88 - _lad(x, g), -150, 200); x, g = U.osiowo(r * np.cos(f), r * np.sin(f)); m = (_lad(x, g) > 60) & (g > 6300); wydmy(x[m], g[m], _na(x[m], g[m]) - .5, (f + os_ + PI / 2)[m], .9, .8, L.uniform(.6, 1.2, len(f))[m])
    kk = np.array([c for a, b in U.WYSPY_FALOCHRONU for c in (a + 20.8, a + 23.5, a + 26.2)]); f = np.radians(kk); x, g = U.osiowo((U.R_FALOCHRONU + 28) * np.cos(f), (U.R_FALOCHRONU + 28) * np.sin(f))      # kępa wież między hotelami, za rzędem willi
    for i in range(3): S.wpisz(f'fala_{(1, 3, 0)[i]}', x[i::3], g[i::3], _na(x[i::3], g[i::3]) - .5, f[i::3], .85)
    return wydmy


def wybrzeza(S, wydmy):
    """Kępy wież, wydmy i kaskady pod wzgórzami, wydmy plaży kanałowej, domki na płyciznach (zycie.py: wybrzeza)."""
    L = _r(12); K_ = _kaskady()
    for x0, x1 in ((300, 12800), (19600, 36400)):
        x = np.arange(x0, x1, 300.0); x = x + L.uniform(-70, 70, len(x)); g = U.brzeg_gor(x) + 230 + L.uniform(-20, 60, len(x)); kt = 2 * PI + np.arctan(np.gradient(U.brzeg_gor(x), x)); m = (_lad(x, g) > 140) & (U.w_palmie(x, g) < -900); wydmy(x[m], g[m], _na(x[m], g[m]) - 1, kt[m], .95, 1.0, L.uniform(.7, 1.25, m.sum()))
        c = np.arange(x0 + 700, x1, 2350.0) + L.uniform(-300, 300, len(np.arange(x0 + 700, x1, 2350.0))); X = np.concatenate([q + np.array([-250, -110, 30, 170, 300]) for q in c]); G = U.brzeg_gor(X) + 480 + np.tile([60, -30, 90, 0, 120], len(c)); w = np.tile([0, 2, 3, 1, 0], len(c)); m = (_lad(X, G) > 200) & (U.w_palmie(X, G) < -900) & (np.min([np.hypot(X - a, G - U.brzeg_gor(a) - e) - 480 * s for a, e, s in K_], 0) > 0)
        for i in range(4): q = m & (w == i); kat = L.uniform(0, 6.28, q.sum()); q.any() and S.wpisz(f'fala_{i}', X[q], G[q], _na(X[q], G[q]) - 2, kat, 1.0)
    q = np.array(K_, float); x = q[:, 0]; g = U.brzeg_gor(x) + q[:, 1]; hh = _na(x, g); m = hh > 30; S.wpisz('kaskada', x[m], g[m], hh[m] - 24, L.normal(0, .25, m.sum()), q[m, 2])
    x = np.concatenate([np.arange(17000, 19500, 330.0), np.arange(26400, 36800, 380.0)]); d = x - 27700; x = np.where(np.abs(d) < 660, 27700 + np.sign(d) * 660, x)[np.abs(d) > 480]; g = 0 * x + 118; wydmy(x, g, U.H_BULWARU + 2, PI, .85, .85, .85)
    X, G, K = [], [], []
    for (a, c), r, gr in U.ATOLE:
        for f in np.linspace(-1.5, 3.6, max(4, int(r / 62))): X.append(a + (r + gr + 95) * math.cos(f)); G.append(c + (r + gr + 95) * math.sin(f)); K.append(f + PI / 2 + PI)
    for x0, x1 in ((900, 12000), (21000, 35800)): x = np.arange(x0, x1, 1250.0); X += list(x); G += list(U.brzeg_gor(x) - 150); K += list(np.arctan(np.gradient(U.brzeg_gor(x), x)))
    X, G, K = np.array(X), np.array(G), np.array(K); m = (_lad(X, G) < -45) & (U.w_palmie(X, G) < -300)
    for i in range(2): q = m & (np.arange(len(X)) % 2 == i); S.wpisz(f'krople_{i}', X[q], G[q], U.H_WODY + 4, K[q])


def marina(S):
    """Trzy pomosty i 36 palców między stanowiskami jachtów (zycie.py: marina)."""
    for j, x in enumerate(U.POMOSTY):
        S.wpisz('pomost_mariny', x, 1560.0, U.H_WODY - .0, PI)                  # +Y modelu (głowica) ku planecie
        for k in range(6):
            for z in (-1, 1): S.wpisz(f'palec_mariny_{(k + j + (z > 0)) % 3}', x, 830 + k * 268 + 134.0, U.H_WODY, 0.0 if z > 0 else PI)


def grobla(S):
    a, b = U.X_GROBLI; n = 4; d = (b - a) / n; s = d / 1892.0
    for i in range(n): S.wpisz(f'grobla_{1 if i == 1 else 0}', a + (i + .5) * d, U.G_GROBLI + 31.0, U.H_BULWARU, 0.0, s, 1 / s, 1 / s)


def polki(S):
    """Sześć półek rezydencji na ścianie miasta (zycie.py: sciana)."""
    import przyroda as P
    import trasa
    s0 = trasa.KM_KORONY * 1000
    for i, (x, h) in enumerate(((4300, 3300), (9800, 4600), (13600, 3000), (21900, 3500), (26400, 2100), (1200, 2300))): f = float(P.zgiecie(np.array([s0 + x]))[0]); t = np.linspace(9000, 18400, 900); g, hh = P.przekroj(f, t); j = int(np.abs(hh - h).argmin()); S.wpisz(f'polka_{i % 2}', x, g[j] - 330, h, 0.0, .9 + .2 * (i % 3) / 2)


def _bez_zderzen(R):
    """W projekcie kilka wież stoi w hotelu „Wydma” (falochron) albo na skraju „Kaskady”. Ustępuje mniejszy i liczniejszy."""
    zb = lambda p: np.concatenate([v[:, :2] for k, v in R.items() if _przedrostek(k) == p]); F, K_ = zb('fala'), zb('kaskada')
    for k in list(R):
        o = _przedrostek(k)
        if o in ('fala', 'wydma'): W, d = ((K_, 415), (F, 150))[o == 'wydma']; m = np.hypot(*(R[k][:, None, :2] - W[None]).transpose(2, 0, 1)).min(1) > d; R[k] = R[k][m]
    return R


def rozstaw():
    S = _Spis(); jedyne(S); wydmy = palma(S); wybrzeza(S, wydmy); marina(S); grobla(S); polki(S); return _bez_zderzen({k: np.concatenate(v) for k, v in S.items()})


if __name__ == '__main__':
    R = rozstaw(); print(json.dumps({k: len(v) for k, v in R.items()}), sum(map(len, R.values())))
