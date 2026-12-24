# MIASTO WOKÓŁ DOLINY: zieleń wchodzi w każdą pustą płytę między zachowaną zabudową, zabudowa pasa rośnie schodami od kanału,
# nabrzeża idą po linii brzegu, wzdłuż alei stoją szpalery. Bilans liczony na jednym okresie planu.
import json
import numpy as np
import przyroda as P
import modul
import ulice
from przyroda import fbm, gladko
from trasa import OKRES

D = 8.0                                              # oczko rastra zajętości [m]
T_WYP = 8704.0                                       # wypełnienie sięga końca płaskiej części tarasu


# ═══ Zajętość: co z planu zostaje, gdy zieleń zajmie swoje ════════════════════════════════════════════════════════════
_OBRYS = {}
def _obrys(nazwa):
    """Punkty rzutu modelu co ok. 6 m, z prawdziwych trójkątów: gmach w półksiężycu nie zajmuje swojego wnętrza."""
    if nazwa not in _OBRYS:
        import baza
        m = baza.modele().o['modele'][nazwa]; V = baza.modele().tab(m['poz'], 3); F = baza.modele().tab(m['idx']).reshape(-1, 3); q = []
        A, B, C = (V[F[:, i], :2].astype(float) for i in range(3)); n = np.ceil(np.maximum(np.hypot(*(B - A).T), np.hypot(*(C - A).T)) / 5).astype(int).clip(1, 400)
        for k in np.unique(n):
            i = n == k; u, v = np.meshgrid(np.linspace(0, 1, k + 1), np.linspace(0, 1, k + 1)); w = u + v <= 1.0001; u, v = u[w], v[w]
            q.append((A[i, None] + (B - A)[i, None] * u[None, :, None] + (C - A)[i, None] * v[None, :, None]).reshape(-1, 2))
            q[-1] = np.unique(np.round(q[-1] / 6), axis=0) * 6
        _OBRYS[nazwa] = np.unique(np.concatenate(q), axis=0)
    return _OBRYS[nazwa]


def zajetosc(k, w):
    """Rastry (t × x) tego, co zostaje: budynki i ulice. `w` — surowe listy miasta."""
    import baza
    x0, nx, ny = k.o['x0'], int((k.o['x1'] - k.o['x0']) / D), int(T_WYP / D); bud = np.zeros((ny, nx), bool)

    def znacz(cel, s, t, h):
        i, j = ((s - x0) / D).astype(int), (t / D).astype(int); m = (i >= 0) & (j >= 0) & (i < nx) & (j < ny) & (h < 60); cel[j[m], i[m]] = True
    for n, r in w.items():
        if not n.startswith(('TN2-', 'Wieza', 'Pierzeja', 'Arkadia', 'Skwer', 'Pawilon')) or not len(r): continue
        r = r[(r[:, 0] > x0 - 900) & (r[:, 0] < k.o['x1'] + 900) & (r[:, 2] < 200)]
        if not len(r): continue
        zost = np.concatenate([~k.maska(*P._plan(P._rzut(n, q)[0])[:2]).any(1) for q in np.array_split(r, len(r) // 20000 + 1)]); r = r[zost]
        if not len(r): continue
        poz, _, sk, _ = baza._rozklad(baza._rodzina(n)[0], r); X = r[:, 4:7] / np.linalg.norm(r[:, 4:7], axis=1, keepdims=True); Z = r[:, 8:11] / np.linalg.norm(r[:, 8:11], axis=1, keepdims=True); Y = np.cross(Z, X); O = _obrys(n)
        for a in range(0, len(r), max(1, 1500000 // len(O))):
            q = slice(a, a + max(1, 1500000 // len(O))); L = poz[q, None] + (O[None, :, :1] * sk[q, None, :1]) * X[q, None] + (O[None, :, 1:] * sk[q, None, 1:2]) * Y[q, None]; znacz(bud, *(e.ravel() for e in P._plan(L.astype(float))))
    ul = k.siec.raster(k.siec.zost, x0, nx, ny, D); s, t = x0 + (np.arange(nx) + .5) * D, (np.arange(ny) + .5) * D
    for r in k.siec.ronda: ul |= np.hypot(s[None] - r['x'], t[:, None] - r['g']) < ulice.R_RONDA + 3
    return bud, ul


def odleglosc(Z, zasieg):
    """Odległość [m] do najbliższej zajętej komórki, do `zasieg` (dalej: stała)."""
    n = int(zasieg / D) + 1; ny, nx = Z.shape; i = np.arange(nx, dtype=np.float32)[None]; duzo = np.float32(1e6)
    lewo = np.maximum.accumulate(np.where(Z, i, -duzo), 1); prawo = np.minimum.accumulate(np.where(Z, i, duzo)[:, ::-1], 1)[:, ::-1]; g = np.minimum(np.minimum(i - lewo, prawo - i), n + 1).astype(np.float32) ** 2; w = g.copy()
    for d in range(1, n + 1): w[d:] = np.minimum(w[d:], g[:-d] + d * d); w[:-d] = np.minimum(w[:-d], g[d:] + d * d)
    return np.minimum(np.sqrt(w), n + 1) * D


def wypelnij_puste(k, w, promien=42.0):
    """Puste płyty i końce ulic przy zieleni zamieniają się w parki: wszystko, w co wchodzi koło o promieniu `promien` między
    zachowaną zabudową, oraz każdy skrawek między nią a doliną. Zmienia mapy krajobrazu; miasta nie rusza."""
    bud, ul = zajetosc(k, w); r = 2; ny2, nx2 = bud.shape[0] // r, bud.shape[1] // r; d = k.o['krok']; assert D * r == d
    od = np.minimum(odleglosc(bud, 220) - 3, odleglosc(ul, 220) + 3); T = (np.arange(bud.shape[0]) + .5) * D; od = np.minimum(od, np.maximum(0, T - 14)[:, None])
    H = k.map['H']; dzika = np.repeat(np.repeat(H[:ny2] > 0, r, 0), r, 1)[:bud.shape[0], :bud.shape[1]]; jadro = (od > promien) | dzika
    E = np.minimum(od - 6, promien + 6 - odleglosc(jadro, 120))
    # Po ulicy cofniętej do skrzyżowania zostaje pas parku między domami, choćby wąski; tak samo skrawki tuż przy dolinie.
    pas_ = k.siec.raster(~k.siec.zost, k.o['x0'], bud.shape[1], bud.shape[0], D) & (od > 9); skrawki = (od > 18) & (odleglosc(dzika, 220) < 190)
    for j_, r_ in ((pas_, 24.0), (skrawki, 26.0)): E = np.maximum(E, np.minimum(od - 4, r_ - odleglosc(j_, 60)))
    E = E[:ny2 * r, :nx2 * r].reshape(ny2, r, nx2, r).mean((1, 3)).astype(np.float32); k.map['H0'] = H.copy()
    X, G = np.meshgrid(k.o['x0'] + (np.arange(nx2) + .5) * d, (np.arange(ny2) + .5) * d); garb = 1.6 + 1.5 * fbm(X / 170, G / 170, 3, 501)
    h = np.where(E > -8, np.clip(E * .13, -1.1, None), -4); h = np.where(h > 0, np.minimum(h, .8 + garb * gladko(8, 60, E)), h); nowe = (h > 0) & (H[:ny2] <= 0)
    M = k.map; M['H'][:ny2] = np.maximum(M['H'][:ny2], h); gaj = .5 * fbm(X / 260, G / 260, 4, 502) + .5 * fbm(X / 90, G / 90, 3, 503)
    las = gladko(-.10, .12, gaj + .06) * gladko(13, 24, E); al = gladko(14, 34, np.abs(G - bieg_promenady(X))); las *= al; M['las'][:ny2] *= al; M['las'][:ny2] = np.where(nowe, las, M['las'][:ny2]); M['miejski'][:ny2] = np.where(nowe, .75, 0) * gladko(0, 10, E)
    M['E'][:ny2] = np.where(E > -12, np.maximum(M['E'][:ny2], E), M['E'][:ny2]); wygladz_przy_rondach(k); P.log(f'puste płyty zamienione w parki: {nowe.sum() * d * d / 1e6:.2f} km²'); return nowe


def wygladz_przy_rondach(k):
    """Wokół ronda grunt leży tuż pod jezdnią i nic na nim nie rośnie."""
    M = k.map; d = k.o['krok']; ny, nx = M['H'].shape
    for r in k.siec.ronda:
        i, j = int((r['x'] - k.o['x0']) / d), int(r['g'] / d); a, b, c, e = max(0, i - 8), min(nx, i + 9), max(0, j - 8), min(ny, j + 9); X, G = np.meshgrid(k.o['x0'] + (np.arange(a, b) + .5) * d, (np.arange(c, e) + .5) * d); q = np.hypot(X - r['x'], G - r['g']) - ulice.R_RONDA
        w = gladko(52, 14, q); o = np.s_[c:e, a:b]; M['H'][o] = np.where(M['H'][o] > .7, M['H'][o] * (1 - w) + .7 * w, M['H'][o]); M['E'][o] = np.where(q < 30, np.minimum(M['E'][o], 12), M['E'][o]); M['las'][o] *= gladko(4, 22, q)


# ═══ Zabudowa: schodami od kanału ku wodzie ═══════════════════════════════════════════════════════════════════════════
def zagesc(k):
    """Wysokość zabudowy idzie za `k.sufit`: korona wież przy kanale i za klinami, niżej mieszane, nad wodą pierzeje. Drugi przebieg
    dostawia pierzeje w resztę działek. Osiedla okrągłe rosną bez zmiany planu."""
    # Aleje i ulice zbiorcze zostają przejezdne: wieża staje najwyżej na wąskiej uliczce.
    d = 4.0; nx, ny = int((k.o['x1'] - k.o['x0']) / d), int(T_WYP / d); zakaz = k.siec.raster(k.siec.zost & (k.siec.szer > 20), k.o['x0'], nx, ny, d); wolna = lambda s, t: ~zakaz[(t / d).astype(int).clip(0, ny - 1), ((s - k.o['x0']) / d).astype(int).clip(0, nx - 1)] & (k.siec.odl_ronda(s, t) > 10)

    def maska(x0, x1, a, b, osiedla=False):
        def f(s, t):
            s, t = np.asarray(s, float), np.asarray(t, float); m = (s > x0) & (s <= x1) & (t < 6000) & (t > 330)
            if m.any(): q = np.nonzero(m); lim = k.sufit(s[q], t[q]); m[q] = (lim > a) & (lim <= b) & (t[q] < k.granica(s[q])) & (k.czytaj('E', s[q], t[q]) < -9) & wolna(s[q], t[q])
            if not m.any(): return m
            o = np.zeros(m.shape, bool)
            for x, g_, a_, b_ in modul.OSIEDLA: o |= np.hypot(modul.okr(s - x) / a_, (t - g_) / b_) < 1
            return m & (o if osiedla else ~o)
        return f
    def przelecz(x0, x1):
        def f(s, t):
            s, t = np.asarray(s, float), np.asarray(t, float); m = (s > x0) & (s <= x1) & (t > 6300) & (t < 8650)
            if m.any(): q = np.nonzero(m); m[q] = (k.czytaj('E', s[q], t[q]) < -9) & wolna(s[q], t[q])
            return m
        return f
    def sciana(x0, x1):                                                  # za górami domy ściany rosną na swoich działkach: oddają mieszkania zabrane przez dolinę
        return lambda s, t: (np.asarray(s) > x0) & (np.asarray(s) <= x1) & (np.asarray(t) > 11900) & (np.asarray(t) < 18000)
    # Odcinki i ziarna trzymają się okresu planu, nie kadru: w każdym ujęciu i w każdym okresie stoją te same wieże.
    krok = OKRES / 4
    for n in range(int((k.o['x0'] - modul.SZEW) // krok), int((k.o['x1'] - modul.SZEW) // krok) + 1):
        x = modul.SZEW + n * krok; z = lambda a, b: maska(x, x + krok, a, b); zi = 10 * (n % 4)
        P.zagesc(z(560, 9e9), 1.0, (1.1, 1.6), .95, .0, zi); P.zagesc(z(300, 560), 1.0, (.95, 1.1), .62, .0, zi + 1); P.zagesc(z(560, 9e9), 1.0, (1.1, 1.6), 1.0, .0, zi + 6); P.zagesc(z(300, 560), 1.0, (.95, 1.2), .8, .0, zi + 7); P.zagesc(z(-1, 300), 1.0, (.8, 1.0), .0, .97, zi + 2)
        P.zagesc(z(300, 9e9), 1.0, (1.0, 1.35), .0, .97, zi + 3); P.zagesc(maska(x, x + krok, -1, 9e9, True), 1.0, (.9, 1.2), 0, .97, zi + 4); P.zagesc(przelecz(x, x + krok), 1.0, (.85, 1.1), .5, .97, zi + 5)
        P.zagesc(z(-1, 300), 1.0, (.8, 1.1), .0, .0, zi + 8); P.zagesc(sciana(x, x + krok), 0.0, (1, 1), 0, .88, zi + 9)


def przytnij_wieze(k, w):
    """Wieża wyższa od sufitu widoku oddaje miejsce niższemu modelowi o podobnym rzucie (kondygnacje bez zmiany wysokości)."""
    import baza
    wys = {n: float(baza.modele().tab(baza.modele().o['modele'][n]['poz'], 3)[:, 2].max()) for n in w if n.startswith('Wieza') and not n.endswith(('Szklo', 'LOD'))}; kol = sorted(wys, key=wys.get); ile = 0
    for n in kol[::-1]:
        r = w[n]; s, t, h = P._plan(r[:, :3].astype(float)); lim = k.sufit(s, t) * 1.12 + 40; za = (r[:, 3] * wys[n] > lim) & (t < k.granica(s)) & (h < 60) & (s > k.o['x0']) & (s < k.o['x1'])
        if not za.any(): continue
        for i in np.nonzero(za)[0]:
            m = next((m for m in kol[::-1] if wys[m] * r[i, 3] <= lim[i]), kol[0])
            if m != n: w[m] = np.concatenate([w[m], r[i:i + 1]]); ile += 1
            else: za[i] = False
        w[n] = r[~za]
    P.log('wieże obniżone do sufitu widoku:', ile)


def zasypane(k, w):
    """Domy u tylnego stoku gór, którym grunt przykrywa podstawę o ponad 5 m, znikają."""
    ile = 0
    for n in list(w):
        if not n.startswith(('TN2-', 'Wieza', 'Pierzeja')) or not len(w[n]): continue
        s, t, h = P._plan(w[n][:, :3].astype(float)); q = np.nonzero((t > 8600) & (t < 11900) & (s > k.o['x0'] + 100) & (s < k.o['x1'] - 100) & (h < 60))[0]
        if not len(q): continue
        s, t, h = P._plan(P._rzut(n, w[n][q])[0].astype(float)); f = P.zgiecie(k.s0 + s); g = P.przekroj(f, t)[0]; nad = np.maximum.reduce([k.nad_pokladem(s + a, g + b) for a in (-22, 0, 22) for b in (-22, 0, 22)]).max(1); z = q[nad > 5]
        if len(z): w[n] = np.delete(w[n], z, 0); ile += len(z)
    P.log('domy zasypane tylnym stokiem, usunięte:', ile)


def mieszkania(w):
    """Powierzchnia mieszkalna [mln m²] jednego okresu planu."""
    a = 0.0
    for n, r in w.items():
        if n.startswith(('TN2-', 'Wieza', 'Pierzeja')) and len(r): x = P.R_RINGU * np.arctan2(r[:, 0], P.R_RINGU + r[:, 1]); a += P._mieszkania(n, r[(x >= modul.SZEW) & (x < modul.SZEW + OKRES)])
    return a / 1e6


def udzial(k, maska=None):
    """Udział przyrody w rozwinięciu tarasu (18 432 m) na jednym okresie; siatka 16 × 16 m."""
    s = np.arange(modul.SZEW + 8, modul.SZEW + OKRES, 16.0); t = np.arange(8, P.SZER_TARASU, 16.0); q = 0
    for a in np.array_split(t, 24): S_, T_ = np.meshgrid(s, a); q += int((maska or k.maska)(S_, T_).sum())
    return q / len(s) / len(t)


# ═══ Nabrzeża po linii brzegu ═════════════════════════════════════════════════════════════════════════════════════════
def linia_brzegu(k, x0, x1, g0, g1, poziom=5.0):
    """Izolinie odległości od brzegu wody w oknie → lista łamanych (x, g); woda po prawej ręce."""
    d = k.o['krok']; a, b = int((x0 - k.o['x0']) / d), int((x1 - k.o['x0']) / d); c, e = int(g0 / d), int(g1 / d); a, c = max(a, 0), max(c, 0); T = k.map['T'][c:e, a:b].astype(float) - poziom
    if T.size == 0 or not (T > 0).any(): return []
    nast = {}; pk = {}

    def pkt(j, i, os_):                                                  # przecięcie krawędzi siatki
        kl = (j, i, os_)
        if kl not in pk: u, v = T[j, i], T[j + (os_ == 1), i + (os_ == 0)]; q = u / (u - v); pk[kl] = (k.o['x0'] + (a + i + .5 + q * (os_ == 0)) * d, (c + j + .5 + q * (os_ == 1)) * d)
        return kl
    W = T > 0; r = W[:-1, :-1].astype(int) + 2 * W[:-1, 1:] + 4 * W[1:, 1:] + 8 * W[1:, :-1]
    for j, i in zip(*np.nonzero((r > 0) & (r < 15))):
        kraw = [(W[j, i], W[j, i + 1], (j, i, 0)), (W[j, i + 1], W[j + 1, i + 1], (j, i + 1, 1)), (W[j + 1, i + 1], W[j + 1, i], (j + 1, i, 0)), (W[j + 1, i], W[j, i], (j, i, 1))]
        we = [q[2] for q in kraw if q[0] and not q[1]]; wy = [q[2] for q in kraw if not q[0] and q[1]]
        for u, v in zip(we, wy): nast[pkt(*u)] = pkt(*v)
    pocz = [q for q in nast if q not in set(nast.values())]; wyn = []
    while nast:
        q = pocz.pop() if pocz else next(iter(nast)); lista = [q]
        while q in nast: q = nast.pop(q); lista.append(q)
        if len(lista) > 12: wyn.append(np.array([pk[z] for z in lista]))
    return wyn


def nabrzeza(k, zb, kol, los):
    """Dwupoziomowa promenada z listwą świateł i szpalerem na odcinkach z `k.nabrzeza` (warunek na punkt brzegu)."""
    k.zb = zb; w = P._Wstegi(); kamien, plyta, dol = (.34, .32, .29, 1), (.45, .43, .39, 1), (.38, .36, .33, 1); razem = 0.0
    for okno, warunek, L in k.nabrzeza:
        for Q in linia_brzegu(k, *okno):
            m = warunek(Q[:, 0], Q[:, 1])
            for c in np.split(np.arange(len(Q)), np.nonzero(np.diff(m.astype(int)))[0] + 1):
                if len(c) < 14 or not m[c[0]]: continue
                q = Q[c]
                for _ in range(8): q[1:-1] = (q[:-2] + 2 * q[1:-1] + q[2:]) / 4
                R = P.krzywa(q[::3], 6); n = P._normalne2(R); od = k.czytaj('T', *(R[:, :2] + n * 30).T); n = n * (1 if np.median(od) > np.median(k.czytaj('T', *(R[:, :2] - n * 30).T)) else -1); razem += 6 * len(R)      # n ku wodzie
                prof = ((10, L - 5, kamien), (10, L + 1.6, kamien), (9, L + 1.7, dol), (0, L + 1.7, dol), (-.2, L + 5.2, kamien), (-1, L + 5.3, plyta), (-25, L + 5.4, plyta), (-26, L + 4.0, kamien), (-52, L + .6, kamien))
                for (o0, h0, _), (o1, h1, kl) in zip(prof, prof[1:]):
                    e = np.array([o0, o1], float); X, G = R[:, 0, None] + n[:, 0, None] * e, R[:, 1, None] + n[:, 1, None] * e; w.siatka(X, G, np.broadcast_to(np.array([h0, h1], float), X.shape), kl)
                for o0, h0, moc, sz in ((.15, L + 4.7, 2.4, .5), (9.6, L + 1.95, 1.9, .4), (-25.4, L + 5.75, 1.7, .4)):
                    e = np.array([o0 - sz / 2, o0 + sz / 2]); X, G = R[:, 0, None] + n[:, 0, None] * e, R[:, 1, None] + n[:, 1, None] * e; w.siatka(X, G, np.full(X.shape, h0), (1.0, .56, .22, moc))
                for o0, co, gt in ((-20, 2, ('buk', 2)), (-33, 3, ('dab', 2)), (-43, 3, ('buk', 1))):
                    i = np.arange(1, len(R) - 1, co); S = R[i, :2] + n[i] * o0 + los.normal(0, .5, (len(i), 2)); s = k.czytaj('T', S[:, 0], S[:, 1]) < 0; i, S = i[s], S[s]; h = np.full(len(i), L + 5.3 if o0 > -26 else L + 2.6)
                    zb.dodaj(('drzewo', *gt, 0), P.na_scene(S[:, 0], S[:, 1], h), los.uniform(0, 6.28, len(i)), los.uniform(.85, 1.15, len(i)), np.stack([los.random(len(i)), np.zeros(len(i)), np.zeros(len(i))], 1)); zb.drzew += len(i)
    promenada(k, w, getattr(k, 'oko', None)); w.wstaw('Nabrzeża', kol); P.log(f'nabrzeża: {razem / 1000:.1f} km')


# ═══ Bilans ═══════════════════════════════════════════════════════════════════════════════════════════════════════════
def pas(k, w):
    """Zabudowa pasa między kanałem i doliną w jednym okresie → (powierzchnia mieszkalna [m²], wysokości wież, wysokości wszystkich budynków)."""
    a, wieze, wsz = 0.0, [], []
    for n, r in w.items():
        if not n.startswith(('TN2-', 'Wieza', 'Pierzeja')) or n.endswith('Szklo') or not len(r): continue
        s, t, h = P._plan(r[:, :3].astype(float)); r = r[(s >= modul.SZEW) & (s < modul.SZEW + OKRES) & (t < k.granica(s)) & (h < 60)]
        if not len(r): continue
        a += P._mieszkania(n, r); wy = P._rzut(n, r)[2]; wsz.append(wy)
        if n.startswith('Wieza'): wieze.append(wy)
    return a, np.concatenate(wieze), np.concatenate(wsz)


def zapisz_bilans(k, przed, w, surowe=None):
    """Liczby układu na jednym okresie → `.tmp/blender/tor21/krajobraz-dolina/bilans.json` (tylko gdy mapa obejmuje cały okres)."""
    import baza
    if k.o['x0'] > modul.SZEW or k.o['x1'] < modul.SZEW + OKRES: P.log('bilans pominięty: kadr nie obejmuje całego okresu'); return
    po = mieszkania(w); wiel = udzial(k); wsz = udzial(k, lambda s, t: P.Krajobraz.maska(k, s, t)); S = P._swieze().bilans
    s_, t_ = np.meshgrid(np.arange(modul.SZEW + 8, modul.SZEW + OKRES, 16.0), np.arange(8, 6400, 16.0)); grunt = float(((t_ < k.granica(s_)) & ~P.Krajobraz.maska(k, s_, t_)).sum()) * 256; calosc = float((t_ < k.granica(s_)).sum()) * 256
    a1, w1, h1 = pas(k, w); a0, w0, h0 = pas(k, surowe); opis = lambda a, w_, h, ziemia: dict(mieszkania_mln_m2=round(a / 1e6, 1), m2_mieszkan_na_m2_gruntu=round(a / ziemia, 2), wiez=len(w_), wysokosc_wiez_mediana=round(float(np.median(w_))), wysokosc_wiez_najwyzsza=round(float(w_.max())), budynkow_od_150_m=int((h >= 150).sum()), budynkow_od_300_m=int((h >= 300).sum()), budynkow=len(h), wysokosc_budynkow_srednia=round(float(h.mean())))
    q = dict(przyroda_procent=round(100 * wiel, 1), z_parkami_procent=round(100 * wsz, 1), mieszkania_przed_mln_m2=round(przed, 1), mieszkania_po_mln_m2=round(po, 1), nowych_wiez_w_danych=S.get('nowych', 0), domow_podwyzszonych=S.get('wyzszych', 0), budynkow_usunietych_w_danych=S.get('budynkow', 0), pas_przed=opis(a0, w0, h0, calosc), pas_po=opis(a1, w1, h1, grunt), pas_grunt_km2=round(grunt / 1e6, 1))
    (baza.WYNIKI / 'krajobraz-dolina').mkdir(parents=True, exist_ok=True); (baza.WYNIKI / 'krajobraz-dolina/bilans.json').write_text(json.dumps(q, ensure_ascii=False, indent=1), encoding='utf-8'); P.log('BILANS okresu:', q)


# ═══ Zieleń podwórek i promenada nad kanałem ══════════════════════════════════════════════════════════════════════════
def podworka(k, w, zasieg=7000.0):
    """Drzewa na wolnych skrawkach między domami, ulicami i wieżami (po zagęszczeniu), do `zasieg` metrów od oka."""
    oko = getattr(k, 'oko', None)
    if oko is None or not hasattr(k, 'zb'): return
    xo = float(P.ze_sceny(oko.oko)[0]); stare = k.o['x0'], k.o['x1']; a = max(stare[0], xo - 1500); b = min(stare[1], xo + zasieg); a, b = stare[0] + 16 * int((a - stare[0]) / 16), stare[0] + 16 * int((b - stare[0]) / 16)
    if b - a < 500: return
    k.o['x0'], k.o['x1'] = a, b; mapy = k.map; i = int((a - stare[0]) / 16); k.map = {n: m[:, i:i + int((b - a) / 16)] for n, m in mapy.items()}
    try:
        bud, ul = zajetosc(k, w); od = np.minimum(odleglosc(bud, 60), odleglosc(ul, 60) - 3); j, i = np.nonzero(od > 6.5); los = np.random.default_rng(77); x, t = a + (i + los.random(len(i))) * D, (j + los.random(len(i))) * D
        m = (k.czytaj('E', x, t) < -4) & (los.random(len(x)) < .55 * gladko(-.35, .25, fbm(x / 210, t / 210, 3, 601))) & (t > 30); x, t = x[m], t[m]
    finally: k.o['x0'], k.o['x1'] = stare; k.map = mapy
    Q = P.na_scene(x, t, 0.0); m = oko.widac(Q, 30); Q = Q[m]; n = len(Q)
    if not n: return
    gt = np.array(['dab', 'buk', 'brzoza', 'krzew'])[los.choice(4, n, p=(.36, .30, .16, .18))]
    for g in np.unique(gt): i = gt == g; k.zb.dodaj(('drzewo', str(g), 2, 0), Q[i], los.uniform(0, 6.28, i.sum()), los.uniform(.7, 1.05, i.sum()), np.stack([los.random(i.sum()), np.zeros(i.sum()), np.zeros(i.sum())], 1))
    k.zb.drzew += n; P.log('drzewa podwórek:', n)


def bieg_promenady(x): return 190 + 62 * P.szum(x / 760, x * 0 + .5, 611) + 12 * P.szum(x / 300, x * 0 + .5, 612)


def promenada(k, w_, oko, zasieg=16000.0):
    """Aleja spacerowa przez pas parków nad kanałem: wije się środkiem zieleni, z listwą świateł po stronie kanału."""
    xo = float(P.ze_sceny(oko.oko)[0]) if oko else 0; x = np.arange(max(k.o['x0'] + 300, xo - 1500), min(k.o['x1'] - 300, xo + zasieg), 24.0); g = bieg_promenady(x)
    m = (k.czytaj('H', x, g) > .4) & (k.czytaj('T', x, g) < -20)
    for c in np.split(np.arange(len(x)), np.nonzero(np.diff(m.astype(int)))[0] + 1):
        if len(c) < 5 or not m[c[0]]: continue
        q = P.krzywa(np.stack([x[c], g[c]], 1), 8); w_.wstega(k, q, 14, (.46, .43, .38, 1), 1.8, 8); n = P._normalne2(q); w_.wstega(k, q + n * 7.6 * np.sign(-n[:, 1:2]), 1.6, (1.0, .56, .22, 1.8), 2.2, 8)


def woda_lodowcowa(m):
    """Jeziora z lodowcowej wody: mączka skalna rozprasza światło, więc toń jest turkusowa i czyta się także z kadru gry, gdzie w samym
    odbiciu byłoby czarne niebo. Zmienia tylko barwę toni w materiale wody."""
    ile = 0
    for n in m.node_tree.nodes:
        for s in n.inputs:
            v = getattr(s, 'default_value', None)
            if not hasattr(v, '__len__') or len(v) < 3 or s.is_linked: continue
            for stara, nowa in (((.050, .082, .058), (.085, .190, .165)), ((.011, .031, .035), (.020, .112, .132))):
                if max(abs(v[i] - stara[i]) for i in range(3)) < 1e-4:
                    for i in range(3): v[i] = nowa[i]
                    ile += 1
    if not ile and not m.get('lodowcowa'): P.log('UWAGA: materiał wody zmienił wzór, toń zostaje ciemna')
    m['lodowcowa'] = True; return m
