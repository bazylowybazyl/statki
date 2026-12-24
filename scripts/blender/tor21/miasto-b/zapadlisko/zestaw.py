# ZAPADLISKO · część miasta B dla eksportu (umowa: docs/nowa-gra/KONTRAKT-miasto-rozrywki-w-grze.md). Czysty numpy.
#   python scripts/blender/tor21/miasto-b/eksport.py zapadlisko        zestaw gry
#   python zestaw.py                                                   tabela modeli, sztuk i trójkątów
# miejsca.py — rozkład; polki.py — posadzki, gzymsy, mury, rów Koła; pierzeje.py — domy; detale.py — windy, schody, mostki, latarnie; zapora.py;
# port.py — dno, Targ Zero, barki, wrak; brama.py — Drugie Dno; bastion.py — przęsła 1007 i 1011; kurtyna.py — most, niecki, kołnierz; zaulek.py.
import hashlib
import math
import os
import sys
from pathlib import Path
import numpy as np

TU = Path(__file__).resolve().parent
if str(TU) not in sys.path: sys.path.insert(0, str(TU))
sys.dont_write_bytecode = True
import miejsca as M  # noqa: E402
from miara import wyrownaj  # noqa: E402
REPO = TU.parents[4]
PAMIEC = REPO / '.tmp/miasto-b/zapadlisko/pamiec'                            # gotowe siatki między uruchomieniami; klucz z treści plików, które je liczą
KURTYNA_MOJA = False                                                         # wodę Kurtyny rysuje część „Morze”
NAZWY_BUDYNKOW = dict(mur_zloty='podszewka_ciepla_{}', mur_bursztyn='podszewka_ciepla_{}', mur_neon='podszewka_{}', siec='siec_{}', skrytka='skrytka_{}')


def _pamietaj(id_, pliki, f, rowno=False):
    """Siatki modelu z pamięci na dysku albo policzone od nowa. f(poziom) → S albo (S, dodatki): dodatki poziomu 0 = tablica drzew albo słownik
    { drzewa, szklo, ekrany: [(nazwa, siatka)] }. `rowno`: poziomy 1 i 2 dostają średnią barwę i światło pełnego modelu. Oddaje (poziomy, dodatki)."""
    k = hashlib.sha1(b''.join((TU / n).read_bytes() for n in ('siatka.py', 'detal.py', 'miara.py', *pliki)) + Path(M.U.__file__).read_bytes() + id_.encode()).hexdigest()[:12]; p = PAMIEC / f'{id_}-{k}.npz'; pola = ('poz', 'nor', 'kol', 'luna', 'uv')
    if not p.exists():
        T = {}; wzor = None
        def dodaj(n, w): T.update({f'{n}/{a}': w[a] for a in pola if w.get(a) is not None})
        for i in range(3):
            q = f(i); q, d = q if isinstance(q, tuple) else (q, {}); w = q.siatka(); wzor = wzor or w; dodaj(f'p{i}', wyrownaj(w, wzor, **(dict(kier=rowno) if isinstance(rowno, tuple) else {})) if rowno and i else w)
            if i == 0:
                d = {'drzewa': d} if isinstance(d, np.ndarray) else d
                if len(d.get('drzewa', ())): T['drzewa'] = d['drzewa']
                if d.get('szklo') is not None: dodaj('szklo', d['szklo'])
                for n, w in d.get('ekrany', ()): dodaj(f'ekran:{n}', w)
        PAMIEC.mkdir(parents=True, exist_ok=True); [q.unlink(missing_ok=True) for q in PAMIEC.glob(f'{id_}-*.npz')]; t = p.with_suffix(f'.{os.getpid()}.npz'); np.savez(t, **T); t.replace(p)
    z = np.load(p); W = {}
    for k in z.files: n, _, a = k.partition('/'); W.setdefault(n, {})[a] = z[k]
    g = lambda n: {a: W[n].get(a) for a in pola}; return [g(f'p{i}') for i in range(3)], dict(drzewa=W['drzewa'][''] if 'drzewa' in W else None, szklo=g('szklo') if 'szklo' in W else None, ekrany=[dict(nazwa=n[6:], siatka=g(n)) for n in W if n.startswith('ekran:')])


SRODKI = {}                                                                  # punkt wstawienia modeli jedynych (x, g, h)
def _czesc(C, id_, W, D, nazwa, budzet, progi, s=None, **opis):
    q = lambda w: w if s is None or w is None else {**w, 'poz': (w['poz'].astype(np.float64) - s).astype(np.float32)}; C[id_] = dict(poziomy=[q(w) for w in W], szklo=q(D['szklo']), ekrany=[dict(nazwa=e['nazwa'], siatka=q(e['siatka'])) for e in D['ekrany']], opis=dict(nazwa=nazwa, budzet=budzet, **({'progi': progi} if progi else {}), **opis)); d = D['drzewa']
    if d is not None: d = np.array(d, float); d[:, :3] -= 0 if s is None else s; C[id_]['opis']['drzewa'] = d


def _jedyny(C, id_, pliki, f, nazwa, budzet, progi=None, **opis):
    """Model w układzie planu: siatki przesunięte do punktu wstawienia, żeby liczby były małe."""
    W, D = _pamietaj(id_, ('miejsca.py', *pliki), f); s = SRODKI[id_] = np.round((W[0]['poz'].min(0) + W[0]['poz'].max(0)).astype(float) / 2); _czesc(C, id_, W, D, nazwa, budzet, progi, s, **opis)


def _wielu(C, id_, pliki, f, nazwa, budzet, progi=None, kier=True, **opis): _czesc(C, id_, *_pamietaj(id_, pliki, f, kier), nazwa, budzet, progi, **opis)


_C = None
def czesci():
    global _C
    if _C is not None: return _C
    import pierzeje as P, polki as K
    C = {}
    for i in range(3): _wielu(C, f'pierzeja_sierp_{i}', ('pierzeje.py', 'miejsca.py'), lambda p, i=i: P.sierp(i, p), ('Kamienica „Fala”', 'Kamienica „Dwie Wieże”', 'Kamienica „Brama”')[i], 8000, (1600, 12000, 60000))
    for i in range(3): _wielu(C, f'pierzeja_srodek_{i}', ('pierzeje.py', 'miejsca.py'), lambda p, i=i: P.srodek(i, p), ('Galeriowiec', 'Studnia', 'Schodki')[i], 8000, (1600, 12000, 60000))
    for i in range(4): _wielu(C, f'skupisko_{i}', ('pierzeje.py', 'miejsca.py'), lambda p, i=i: P.skupisko(i, p), f'Skupisko {i + 1}', 8000, (1600, 12000, 60000))
    for i in range(2): _wielu(C, f'salon_{i}', ('pierzeje.py', 'miejsca.py'), lambda p, i=i: P.salon(i, p), ('Salon „Rotunda”', 'Salon „Trzy Muszle”')[i], 3000, (900, 5000, 26000))
    for k in range(M.SEKTORY): _jedyny(C, f'polki_{k}', ('polki.py',), lambda p, k=k: K.wycinek(k, p), f'Półki Zapadliska, wycinek {k + 1}', 40000, (1800, 14000, 90000), ao=True, otwarte=True)
    _jedyny(C, 'row_kola', ('polki.py',), K.row_kola, 'Rów pod Koło', 14000, (1800, 12000, 60000), otwarte=True)
    import mury as MU
    for t, ton in enumerate(MU.TONY if MU.gotowe() else ()):
        for i in range(4): _wielu(C, f'mur_{ton}_{i}', ('mury.py', f'../budynki/wypiek/podszewka_{i}.npz'), lambda p, i=i, t=t: MU.mur(t, i, p), f'Podszewka, {("złote", "bursztynowe", "neonowe")[t]} piętro', 12000, (1400, 5500, 60000), kier=((0, .1), (.6, .3), (-.6, .3)), otwarte=True)
    import zapora as Z
    def zap(i, p): q, sz, ek = Z.modul(i, p); return q, dict(szklo=sz, ekrany=[(f'Ekran · korona zapory {i + 1}', ek)] if ek is not None else [])
    for i in range(Z.MODULOW): _jedyny(C, f'zapora_{i}', ('zapora.py',), lambda p, i=i: zap(i, p), f'Zapora ze szkła, moduł {i + 1}', 8000, (1900, 14000, 60000), otwarte=True)
    import detale as D
    for n, f, ile, b, pr, op in (('winda', D.winda, 2, 3000, (1300, 9000, 50000), 'Winda panoramiczna'), ('schodnia', D.schodnia, 2, 3000, (1300, 9000, 50000), 'Wielkie schody'), ('mostek', D.mostek, 2, 1500, (800, 5000, 24000), 'Mostek'), ('latarnia', D.latarnia, 4, 200, (320, 1300, 6000), 'Latarnia'),
                                 ('stragany', D.stragany, 2, 1500, (450, 2500, 11000), 'Rząd straganów'), ('staw', D.staw, 1, 500, (600, 3500, 18000), 'Basen ogrodowy'), ('sterta', D.sterta, 3, 600, (500, 2800, 12000), 'Plac składowy'), ('trawnik', D.trawnik, 4, 400, (520, 4500, 24000), 'Wyspa zieleni')):
        for i in range(ile): _wielu(C, f'zp_{n}_{i}', ('detale.py',), lambda p, i=i, f=f: f(i, p), op, b, pr, **({'obie_strony': True} if n in ('schodnia', 'mostek', 'stragany') else {}))
    import port as PO
    _wielu(C, 'zp_wrak', ('port.py', 'miejsca.py'), PO.wrak, 'Wrak „Fortuna”', 40000, (2100, 13000, 60000)); _wielu(C, 'zp_targ_zero', ('port.py', 'miejsca.py'), PO.targ, 'Targ Zero', 20000, (1600, 10000, 50000)); _wielu(C, 'zp_zuraw', ('port.py', 'miejsca.py'), PO.zuraw, 'Żuraw portowy', 2500, (1000, 6000, 26000)); _jedyny(C, 'zp_nabrzeze', ('port.py', 'brama.py'), PO.nabrzeze, 'Nabrzeże i dno', 16000, (1700, 12000, 60000), otwarte=True)
    for i in range(4): _wielu(C, f'zp_pirs_{i}', ('port.py', 'miejsca.py'), lambda p, i=i: PO.pirs(i, p), f'Pirs {i + 1}', 8000, (1200, 8000, 36000))
    for i in range(3): _wielu(C, f'zp_barka_{i}', ('port.py', 'miejsca.py'), lambda p, i=i: PO.barka(i, p), 'Barka portowa', 2500, (600, 4000, 18000), ruch={'rodzaj': 'fala'})
    for i in range(2): _wielu(C, f'zp_frachtowiec_{i}', ('port.py', 'miejsca.py'), lambda p, i=i: PO.frachtowiec(i, p), 'Stary frachtowiec', 8000, (1200, 8000, 36000))
    import brama as BR
    _jedyny(C, 'brama_dna', ('brama.py', 'port.py'), BR.brama, 'Brama Drugiego Dna', 40000, (2000, 14000, 60000), otwarte=True)
    import bastion as BA
    for i, n in enumerate(('bastion_zach', 'bastion_wsch')): _jedyny(C, n, ('bastion.py', 'port.py'), lambda p, i=i: BA.bastion(i, p), ('Bastion zachodni z Wieżą Celną', 'Bastion wschodni z Latarnią')[i], 104000, (2200, 15000, 90000), otwarte=True)
    import kurtyna as KU
    _jedyny(C, 'kurtyna_most', ('kurtyna.py',), KU.most, 'Most nad Kurtyną i próg przelewu', 15000, (1400, 10000, 50000)); _jedyny(C, 'kurtyna_niecki', ('kurtyna.py',), KU.niecki, 'Niecki i koryta Kurtyny na półkach', 12000, (1400, 9000, 45000), otwarte=True); _jedyny(C, 'kurtyna_kolnierz', ('kurtyna.py',), KU.kolnierz, 'Kołnierz kolejki w Kurtynie', 6000, (1200, 8000, 36000), otwarte=True)
    if KURTYNA_MOJA: _jedyny(C, 'kurtyna_woda', ('kurtyna.py',), KU.woda, 'Kurtyna: zapasowa woda', 6000, (1500, 6000, 50000), otwarte=True)
    import zaulek as ZA
    _jedyny(C, 'zaulek_pod_fala', ('zaulek.py',), ZA.zaulek, 'Zaułek Pod Falą', 40000, (900, 2500, 6000), otwarte=True)
    _C = C; return C


def _sciany():
    """Moduły „Podszewka”: cztery rzędy na mur, końce stykają się na łuku. Górne mury w ciepłym świetle, dolne w neonie."""
    import mury as MU
    W = {}; gora = M.GORA; mury = [f'mur_{t}_{{}}' if MU.gotowe() else NAZWY_BUDYNKOW[f'mur_{t}'] for t in MU.TONY]      # bez wypieku Budynków zostają ich moduły bez światła
    for w, (q0, h1) in enumerate(M.PIETRA):
        H = (gora - h1) / 4; sk = H / 132.0; q = q0 - .013; dl = M.dlugosc(q); n = math.ceil((dl - 44) / (236.5 * sk)); s = 22 + (np.arange(n) + .5) * (dl - 44) / n; a = M.kat_s(q, s); x, g = M.pkt(q, a); ob = M.obrot_na(a); u, v = M.od_kola(x, g)
        for r in range(4):
            h = gora - r * H; ok = np.ones(n, bool)
            if w == 0: ok &= ~((a > M.U.SZYBA[0] - .030) & (a < M.U.SZYBA[1] + .030))
            row = (np.abs(u) < M.ROW + 118 * sk) & (np.abs(v) < M.R_ROWU + 60); ok &= ~(row & (h > M.dno_rowu(v) - 8))
            if w == 0: ok &= ~(M.przy_siodle(x, g, 40) & (r > 0))
            if w == 3: import brama as B; vb = B.z_planu(x, g)[1]; ok &= ~((np.abs(vb) < 750 + 128 * sk) & (h - H < np.maximum(B.otwor(vb - 118 * sk, 34), np.maximum(B.otwor(vb, 34), B.otwor(vb + 118 * sk, 34)))))      # Brama Drugiego Dna
            for i in range(4):
                m = ok & ((np.arange(n) * 3 + r * 5 + w * 2 + np.arange(n) // 7) % 4 == i)
                if m.any(): W.setdefault(mury[0 if w < 2 else 1 if w == 2 and r < 2 else 2].format(i), []).append(np.column_stack([x[m], g[m], np.full(m.sum(), h), ob[m], np.full(m.sum(), sk), np.nonzero(m)[0] + 100 * r + 1000 * w]))
        gora = h1
    return {k: np.concatenate(v) for k, v in W.items()}


def _drobne(R):
    """Windy, schody, mostki, lampy i wyposażenie półek."""
    U = M.U
    def wpisz(id_, q, a, h, sk=1.0, ob=0.0, **k):
        a = np.atleast_1d(np.asarray(a, float))
        if not len(a): return
        x, g = M.pkt(q, a); n = len(a); kol = [x, g, np.full(n, float(h)), M.obrot_na(a) + ob, np.broadcast_to(sk, (n,)), np.arange(n) + 1.0]; kol += [np.full(n, k.get('y', 1.0)), np.full(n, k.get('z', 1.0))] if k else []; R.setdefault(id_, []).append(np.column_stack(kol))
    for w in range(4):
        gora = (M.GORA if w == 0 else M.WYSOKOSC[w - 1]) + 1; h = M.WYSOKOSC[w] if w < 3 else M.POKLAD; q0 = M.PIETRA[w][0]; wpisz(f'zp_winda_{int(w > 1)}', q0 - .0385, M.KATY_WIND[w], h, y=1.0, z=(gora - h) / 541.0); wpisz(f'zp_schodnia_{int(w > 1)}', q0 - .0245, M.schodnie(w), h, y=1.0, z=(gora - h - 29) / 512.0)
    for w in range(3):
        P = M.lampy(w); a = M.qa(P[:, 0], P[:, 1])[1]; import polki as K; k = K._kolory_lamp(w, P); rodz = np.full(len(P), w) if w < 2 else np.where(k[:, 0] < .5, 3, np.where(k[:, 1] < .15, 2, 1)); kr = M.f_rzedu(w, M.qa(P[:, 0], P[:, 1])[0]) > 1.165
        for i in range(4):
            m = rodz == i
            if m.any(): R.setdefault(f'zp_latarnia_{i}', []).append(np.column_stack([P[m], M.WYSOKOSC[w] + kr[m] * 1.0, M.obrot_na(a[m]) + 90, np.ones(m.sum()), np.nonzero(m)[0]]))
    T = M.trawniki(); sk = T[:, 3] / 100
    for i in range(4): m = (T[:, 5] % 4 == i); R.setdefault(f'zp_trawnik_{i}', []).append(np.column_stack([T[m][:, :2], T[m][:, 7], M.obrot_na(T[m][:, 2]) + 180 * (T[m][:, 5] % 8 > 3), sk[m], T[m][:, 5], T[m][:, 4] / 40 / sk[m], 1 / sk[m]]))
    for i in range(2): wpisz(f'salon_{i}', M.q_rzedu(0, 1.0), [a for j, (_, a) in enumerate(M.SALONY) if j % 2 == i], M.WYSOKOSC[0])
    wpisz('zp_staw_0', M.q_rzedu(0, .475), M.STAWY, M.WYSOKOSC[0])
    ul = M.ulice(1); a = M._czyste(1, .43, M._co(.43, 1, 58.0), 26); a = a[np.abs(a[:, None] - ul[None]).min(1) * 2600 > 27]; L = np.random.default_rng(6); t = L.random(len(a)) < .85
    for i in range(2): wpisz(f'zp_stragany_{i}', M.q_rzedu(1, .405 if i else .455), a[t & (np.arange(len(a)) % 2 == i)], M.WYSOKOSC[1])
    ul = M.ulice(2)
    for f, skok in ((.478, 74.0), (.985, 92.0)):
        a = M._czyste(2, f, M._co(f, 2, skok), 24); a = a[(np.abs(a[:, None] - ul[None]).min(1) * 2100 > 28) & (L.random(len(a)) < .8)]; [wpisz(f'zp_sterta_{i}', M.q_rzedu(2, f), a[np.arange(len(a)) % 3 == i], M.WYSOKOSC[2], ob=L.uniform(-8, 8)) for i in range(3)]
    for w, n in ((1, 'siec'), (2, 'skrytka')):
        for j, (a, _) in enumerate(M.PLACE[w]): wpisz(NAZWY_BUDYNKOW[n].format(j % 3), M.q_rzedu(w, .47), a, M.WYSOKOSC[w], 1.5)
    for w in range(3):                                                                          # mostki nad strumieniem Kurtyny i jeden przez rów Koła
        for f in (.40, .845): wpisz(f'zp_mostek_{int(w > 0)}', M.q_rzedu(w, f), M.A_KURTYNY, M.WYSOKOSC[w] + 7.4, 2.02, y=.62, z=.95)
    x, g = U.osiowo(0, 1195.0, U.KOLO['s']); R.setdefault('zp_mostek_1', []).append(np.array([[float(x), float(g), M.WYSOKOSC[1], U.OS, 3.06, 9, .55, 1.0]]))


def _port(R):
    """Pirsy, żurawie, frachtowce przy pirsach, wrak, Targ Zero z namiotami i barki rozrzucone po czarnej wodzie."""
    import port as PO
    p = M.POKLAD; w = PO.WRAK; tx, tg, dx, dy = PO.TARG; R['zp_wrak'] = [np.array([[w['x'], w['g'], w['h'], math.degrees(w['kurs']), 1, 0]], float)]; R['zp_targ_zero'] = [np.array([[tx, tg, p, 0, 1, 0]], float)]; Z, F = [], [[], []]
    for i, (x, g, dl) in enumerate(PO.PIRSY):
        R[f'zp_pirs_{i}'] = [np.array([[x, g, p, 0, 1, i]], float)]; Z += [(x + s * 34, g + e * dl / 3.4, p, 90 * s, 1, j) for j, (s, e) in enumerate(((1, -1), (-1, .55)))]
    P0, P1, P2, P3 = PO.PIRSY
    a, b = M.WODA + 14, M.WODA + 12                                                            # wschodni brzeg zajmują nogi siodła Koła: tam pirsy stoją gęściej, a jeden statek czeka przy Przystani
    F[0] = [(P0[0] - 104, P0[1], a, 90, 1, 1), (P1[0] - 104, P1[1] - 70, a, 90, 1, 2), (P2[0] + 104, P2[1] - 84, a, -90, .9, 3), (tx - 1080, -470., a, 14, 1, 4)]; F[1] = [(P0[0] + 98, P0[1] + 90, b, 90, 1, 5), (P1[0] + 98, P1[1] + 72, b, 90, 1, 6), (8560., -640., b, 76, 1, 7), (P3[0] - 98, P3[1], b, 90, 1, 8), (tx + 960, -560., b, 126, 1, 9)]
    import brama as B                                                                          # skupiska spiętrzone po bokach Bramy, przy murze
    K = [[], [], [], []]
    for s in (-1, 1):
        sk = 1.12 if s > 0 else .8                                                              # po wschodniej stronie obok stoi noga siodła: wieża jest węższa
        for j, v in enumerate((912., 1032.) if s > 0 else (874.,)):
            for r in range((3 if s > 0 else 4) - j): a, b, _ = B.na_plan(np.array([[B.PRZOD - 34. - 6 * r, s * v, 0.]]))[0]; o = float(M.obrot_na(M.qa(a, b)[1])); K[(r * 2 + j + (s > 0)) % 4].append((a, b, p + r * 100. * sk, o + (180 if r % 2 else 0), sk, 900 + r, 1.0, 1.22))
    [R.setdefault(f'skupisko_{i}', []).append(np.array(q, float)) for i, q in enumerate(K) if q]
    R['zp_zuraw'] = [np.array(Z, float)]; [R.__setitem__(f'zp_frachtowiec_{i}', [np.array(F[i], float)]) for i in range(2)]
    X, G = np.meshgrid(np.linspace(-690, 690, 8), (-135., 135.)); X, G = X.ravel(), G.ravel(); L = np.random.default_rng(8); ob = L.choice((0., 90., 180.), 16)
    for i in range(3): m = np.arange(16) % 3 == i; R.setdefault(NAZWY_BUDYNKOW['siec'].format(i), []).append(np.column_stack([tx + X[m], tg + G[m], np.full(m.sum(), p), ob[m], np.full(m.sum(), 1.12), np.nonzero(m)[0]]))
    # barki: na wodzie, nie na pirsach, wraku, nogach Koła i torze do Bramy
    n = 420; f, r = L.uniform(0, 2 * np.pi, n), np.sqrt(L.random(n)); x, g = M.XS + 1450 * r * np.cos(f), 1080 * r * np.sin(f); q = M.qa(x, g)[0]; ok = (q < M.PIETRA[3][0] - .085) & (g > -340)
    c, s = math.cos(w['kurs']), math.sin(w['kurs']); u, v = (x - w['x']) * c + (g - w['g']) * s, -(x - w['x']) * s + (g - w['g']) * c; ok &= (np.abs(u) > 960) | (np.abs(v) > 300)
    for a, b, dl in PO.PIRSY: ok &= (np.abs(x - a) > 190) | (np.abs(g - b) > dl / 2 + 60)
    uu, vv = M.od_kola(x, g); ok &= (np.abs(uu) > 370) | (np.abs(vv) > 700); ok &= np.hypot(x - M.U.PRZYSTAN[0], g - M.U.PRZYSTAN[1]) > 380; ok &= np.hypot(x - 11270, g + 38) > 330; x, g = x[ok], g[ok]; wy = []
    for a, b in zip(x, g):
        if all((a - e) ** 2 + (b - h) ** 2 > 105 ** 2 for e, h in wy): wy.append((a, b))
    wy = np.array(wy[:64]); k = L.integers(0, 3, len(wy)); sk = L.uniform(.75, 1.35, len(wy))
    for i in range(3): m = k == i; R[f'zp_barka_{i}'] = [np.column_stack([wy[m], np.full(m.sum(), M.WODA), L.uniform(0, 360, m.sum()), sk[m], np.nonzero(m)[0]])]


def rozstaw():
    C = czesci(); R = {k: np.array([[*s, 0, 1, 0]], float) for k, s in SRODKI.items() if k in C}
    for n in M.RZEDY:
        w = M.RZEDY[n][0]; r = M.rzad(n); id_ = ('pierzeja_sierp_{}', 'pierzeja_srodek_{}', 'skupisko_{}')[w]
        for i in np.unique(r[:, 5]).astype(int): m = r[:, 5] == i; q = r[m]; R.setdefault(id_.format(i), []).append(np.column_stack([q[:, :5], np.nonzero(m)[0] + 50 * list(M.RZEDY).index(n)]))
    R.update({k: v for k, v in _sciany().items()}); _drobne(R); _port(R)
    # Trzon Przystani Zero i kolebki Koła przebijają półkę Dół: zostaje przy nich pusty krąg
    def wolne(q):
        ok = np.ones(len(q), bool)
        for x, g in ((M.U.PRZYSTAN[0], M.U.PRZYSTAN[1]), (9844, 1672), (10219, 1924), (10487, 1526), (10113, 1274)): ok &= (np.hypot(q[:, 0] - x, q[:, 1] - g) > 205) | (np.abs(q[:, 2] - M.WYSOKOSC[2]) > 60)
        return q[ok]
    for k in [k for k in R if k.startswith(('pierzeja', 'skupisko', 'salon', 'zp_')) and k != 'zp_nabrzeze']: R[k] = [wolne(q) if len(q) else q for q in (R[k] if isinstance(R[k], list) else [R[k]])]
    def zloz(v):
        v = v if isinstance(v, list) else [v]; n = max(q.shape[1] for q in v); return np.concatenate([np.column_stack([q, np.ones((len(q), n - q.shape[1]))]) if q.shape[1] < n else q for q in v]).astype(np.float64)
    return {k: zloz(v) for k, v in R.items()}


def tabela():
    C, R = czesci(), rozstaw(); suma = [0, 0, 0]
    for k, q in C.items(): n = len(R.get(k, ())); t = [len(s['poz']) // 3 for s in q['poziomy']]; suma = [a + b * n for a, b in zip(suma, t)]; print(f'{k:22} {n:4} szt.  {t[0]:6} {t[1]:6} {t[2]:5}  budżet {q["opis"]["budzet"]}' + ('  PRZEKROCZONY' if t[0] > q['opis']['budzet'] else ''))
    print('cudze:', {k: len(v) for k, v in R.items() if k not in C}); print('razem we wszystkich egzemplarzach:', suma)


if __name__ == '__main__': sys.stdout.reconfigure(encoding='utf-8'); tabela()
