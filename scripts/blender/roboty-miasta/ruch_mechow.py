# ROBOTY MIASTA — RUCH CIĘŻKICH MECHÓW. Stopa stoi na ziemi tam, gdzie ją postawiono, nogi ustawia odwrócona kinematyka, a siłowniki łączą punkty na dwóch kościach.
# Ciężar robi rytm: długie podparcie, przechył nad nogę, która stoi, i krótkie dobicie w dół tuż po postawieniu stopy.
import numpy as np
from siatka import A, PI, norm
from sdf import _gladko, obrot
from ruch import _g, dloni, kwat, mieszaj, noga, poza, reka

X, Y, Z = (1, 0, 0), (0, 1, 0), (0, 0, 1)


def laczy(R, korpus, tlok, ka, a, kb, b):
    """Siłownik: kość `korpus` od punktu `a` kości `ka` w stronę punktu `b` kości `kb`, kość `tlok` odwrotnie. Zwraca rozstaw sworzni."""
    p, q = R[ka][0] + R[ka][1] @ A(*a), R[kb][0] + R[kb][1] @ A(*b); d = q - p; L = np.linalg.norm(d); o = d / L; y = R[ka][1] @ A(*Y); x = norm(np.cross(y, o)); Q = np.stack([x, np.cross(o, x), o], 1); R[korpus] = (p, Q); R[tlok] = (q, Q); return L


def klucze(*K):
    """Gładka krzywa przez punkty (chwila 0…1, wartość), bez przestrzeleń: ruch ciężkiej maszyny zwalnia przy każdym zatrzymaniu."""
    q, T = _gladko([k[0] for k in K], [[k[1]] for k in K]); return lambda f: float(np.interp(f, q, T[:, 0]))


def silownik(R, nazwa, *punkty): return laczy(R, nazwa[:-1] + 'S' + nazwa[-1], nazwa[:-1] + 'T' + nazwa[-1], *punkty)


def silowniki(R, W, spis):
    """`spis`: [(nazwa, kość, punkt, kość, punkt)] dla lewej strony; prawa jest lustrem."""
    W_ = {}
    for n, ka, a, kb, b in spis:
        for s, zn in (('L', 1), ('P', -1)): m = A(1, zn, 1); W_[n + s] = silownik(R, n + s, ka + s, A(*a) * m, kb + s, A(*b) * m)
    return W_


def krok(W, f, Lc, oparcie=.63, wys=.20, pieta=7.0, palce=16.0):
    """Ciężka stopa w fazie `f`: ((x, z kostki), kąt stopy, kąt czubka) [stopnie, palce w górę]. Pięta i zawias palców to punkty, wokół których stopa się toczy, więc nie ślizga się."""
    h = W['kostka']; HP, PP = A(W['pieta'], -h), A(*W['palce']); x0 = Lc * oparcie * .5 + W.get('stopaX', 0); od, pod = .09, .40
    def styk(f):
        x = x0 - Lc * f
        if f < od: k = np.radians(pieta) * (1 - _g(f / od)); P = HP
        elif f > pod: k = -np.radians(palce) * _g((f - pod) / (oparcie - pod)) ** 1.2; P = PP
        else: return A(x, h), 0.0
        c, s = np.cos(k), np.sin(k); return A(x + P[0] - (P[0] * c - P[1] * s), h + P[1] - (P[0] * s + P[1] * c)), np.degrees(k)
    f = f % 1.0
    if f <= oparcie: q, k = styk(f); return q, k, max(k, 0.0)
    a, ka = styk(oparcie); b, kb = styk(0.0); u = (f - oparcie) / (1 - oparcie); e = 1e-3; va = (styk(oparcie)[0] - styk(oparcie - e)[0]) / e * (1 - oparcie); vb = (styk(e)[0] - styk(0)[0]) / e * (1 - oparcie)
    H = lambda p0, p1, m0, m1: (2 * u ** 3 - 3 * u * u + 1) * p0 + (u ** 3 - 2 * u * u + u) * m0 + (-2 * u ** 3 + 3 * u * u) * p1 + (u ** 3 - u * u) * m1
    q = H(a, b, va * A(.55, .30), vb * A(.8, .45)); q = q + A(0, wys * np.sin(PI * u) ** 1.3 * (1 - .25 * u)); k = float(np.interp(u, [0, .35, .70, 1], [ka, ka * .35, 9, kb])); return q, k, float(np.interp(u, [0, .30, .70, 1], [0, ka * .35, 9, kb]))


def chod(W, f, niesie=False):
    """Marsz ciężkiej maszyny w fazie `f` (lewa stopa dotyka ziemi przy 0)."""
    w = 2 * PI * f; q = W['wzrost'] / 4.6; m = .72 if niesie else 1.0; Lc = W['krokZ'] if niesie else W['krok']; op = .67 if niesie else .63; K = {}
    for s, prz in (('L', 0.0), ('P', .5)): (x, z), k, kt = krok(W, f + prz, Lc, op, W['wys'] * (.8 if niesie else 1), 7 * m, 16 * m); K['stopa' + s] = ((x, W['rozstaw'], z), k, W['zew']); K['czub' + s] = kt
    g = (f % .5) / .5; dobicie = np.exp(-((g - .11) / .065) ** 2) - .35 * np.exp(-((g - .27) / .07) ** 2)
    K['mied'] = (-W['ugiecie'] - (.05 if niesie else 0) * q - .026 * q * np.cos(2 * w - .5) - .026 * q * dobicie, W.get('cofnij', 0), W['kolysanie'] * m * np.sin(w - .25), -4.0 * m * np.cos(w + .25), -2.6 * np.sin(w - .2), 2.0)
    K['tors'] = (5.5 * m * np.cos(w + .30), W['pochyl'] - (8.0 if niesie else 0) + 1.1 * dobicie, 1.1 * np.sin(w - .55)); K['glowa'] = (-2.0 * m * np.cos(w + .3), 1.0 + (4 if niesie else 0) - .8 * dobicie); K['faza'] = w; K['m'] = m; return K


def stoi(W, t):
    """Postój: ciężar powoli przechodzi z nogi na nogę, głowa rozgląda się w lewo i w prawo."""
    w = 2 * PI * t; a, b = np.sin(w), np.sin(2 * w + .6); o = a * _g(abs(a) * 1.6); y = W['rozstaw']; q = W['wzrost'] / 4.6
    return dict(mied=(-W['ugiecie'] - .008 * q * b, W.get('cofnij', 0), .030 * q * a, .8 * a, -.5 * a, 2.0), tors=(-1.2 * a, W['pochyl'] + .5 * b, .4 * a), glowa=(24 * o, 2 + 1.5 * b), stopaL=((.10 * q + W.get('stopaX', 0), y, W['kostka']), 0, W['zew'] + 3), stopaP=((-.12 * q + W.get('stopaX', 0), y, W['kostka']), 0, W['zew'] + 3), czubL=0.0, czubP=0.0, faza=w, m=.25)


# obrót w miejscu: tyle metrów „drogi” agenci doliczają na radian (`AGENCI.pracaMecha.krokObrotu`); z niej idą kroki, więc stopa nie ślizga się także przy zmiennej prędkości obrotu
NA_RADIAN = 1.1


def obraca(W, f, kat, kier, niesie=False):
    """Obrót w miejscu w lewo (`kier` 1) albo w prawo (−1), `kat` stopni na dwa kroki: stopa stoi, a maszyna obraca się nad nią, więc w jej układzie stopa zatacza łuk w drugą stronę. Głowa patrzy tam, dokąd się obraca."""
    w = 2 * PI * f; q = W['wzrost'] / 4.6; x0, r = W.get('stopaX', 0), W['rozstaw']; K = {}
    for s, zn, prz in (('L', 1, 0.0), ('P', -1, .5)):
        a, h = krok4(f + prz, kat, .64, W['wys'] * (.60 if niesie else .75)); a *= kier; c, s_ = np.cos(np.radians(a)), np.sin(np.radians(a))
        K['stopa' + s] = ((x0 * c - zn * r * s_, r * c + zn * x0 * s_, W['kostka'] + h), 0, W['zew'] + 3 + zn * a); K['czub' + s] = 0.0
    g = (f % .5) / .5; dobicie = np.exp(-((g - .11) / .065) ** 2) - .35 * np.exp(-((g - .27) / .07) ** 2)
    K['mied'] = (-W['ugiecie'] - (.05 if niesie else 0) * q - .014 * q * np.cos(2 * w - .5) - .020 * q * dobicie, W.get('cofnij', 0), W['kolysanie'] * .85 * np.sin(w - .25), 0, -1.8 * np.sin(w - .2), 2.0)
    K['tors'] = (kier * 1.5, W['pochyl'] - (8.0 if niesie else 0) + .8 * dobicie, .8 * np.sin(w - .55)); K['glowa'] = (kier * (15 + 2 * np.sin(w)), 1.0 + (4 if niesie else 0) - .6 * dobicie); K['faza'] = w; K['m'] = .5 if niesie else .35; return K


def obroty(W, kat, maszyna):
    """Cztery ruchy: pusty w lewo i w prawo, z ładunkiem w lewo i w prawo. `maszyna(K, niesie)` składa pozę."""
    return [('obrot' + n, 32, float(np.radians(kat) * NA_RADIAN), 1, lambda t, k=k, z=z: maszyna(obraca(W, t, kat, k, z), z)) for n, k, z in (('L', 1, False), ('P', -1, False), ('Lz', 1, True), ('Pz', -1, True))]


def dwunozny(W, K, spis):
    """Poza dwunożnego: szkielet jak u Pierścienia, do tego czubki stóp i siłowniki."""
    R = poza(W, K); R['glowa'] = (*R['glowa'][:2], W['skG'])
    for s, zn in (('L', 1), ('P', -1)): p, Q = R['stopa' + s]; R['czub' + s] = (p + Q @ A(*[W['palce'][0], 0, W['palce'][1]]), obrot(Z, zn * K['stopa' + s][2]) @ obrot(Y, -K['czub' + s]))
    silowniki(R, W, spis); return R


# ── Ładowacz ──

S_LAD = [('kolano', 'udo', (-.345, 0, -.20), 'golen', (-.330, 0, -.170)), ('kostka', 'golen', (.300, 0, -.47), 'stopa', (.300, 0, -.115)), ('lokiec', 'ramie', (-.300, 0, -.34), 'przed', (-.250, 0, -.205))]


def _docisk(zn):
    """Łapa z gumą do środka, w przód i lekko w dół."""
    y = A(0, 1, 0); z = norm(A(-1, 0, .30)); return np.stack([np.cross(y, z), y, z], 1)


# paleta względem wideł: widły wchodzą między jej deski, więc jej spód jest niżej niż ich wierzch
PALETA = A(.115 + .14 + .69, 0, -.1235)
MASZT2 = -1.52                                                          # wewnętrzna rama masztu nad tułowiem; zjeżdża razem z karetką, gdy widły idą do ziemi


def ladowacz(W, K, niesie=False, widly=None, chwyt=None, widac=None):
    """Widły niosą ładunek od spodu, ręce dociskają go z boków; puste ręce kołyszą się przy masztcie. `widly`: wysokość wideł nad ziemią (domyślnie jak w marszu),
    `chwyt`: ile rąk przy ładunku 0…1 (pośrodku rozchylone), `widac`: czy widać ładunek."""
    w, m = K['faza'], K['m']; chwyt = float(niesie) if chwyt is None else chwyt
    for s, zn in (('L', -1), ('P', 1)):
        a = zn * np.cos(w + .12) * m; K['reka' + s] = dict(nad=(1.38, 1.225, -.20 + .012 * np.cos(2 * w - .9)), dlon=_docisk, lok=(-.38, .80, -.50)) if chwyt >= 1 else (5 + 7 * a, 15, 52 + 4 * max(a, -.5), 6, 6 - 3 * a)
    R = dwunozny(W, K, S_LAD)
    if 0 < chwyt < 1:                                                    # ręka w drodze: od zwisu przez rozchylenie do docisku
        p, Q = R['tulow']; u = _g(chwyt)
        for s, zn in (('L', 1), ('P', -1)):
            bark = R['ramie' + s][0]; a, qa = R['dlon' + s]; c, qc = p + Q @ (A(1.38, 1.225 + .30 * np.sin(PI * chwyt), -.20) * A(1, zn, 1)), Q @ _docisk(zn)
            # łokieć zaczyna tam, gdzie jest w zwisie, i płynnie odchodzi na bok
            d = norm(a - bark); e = R['przed' + s][0] - bark; e = norm(e - d * (e @ d)); lok = norm(e * (1 - u) + norm(Q @ (A(-.38, .80, -.50) * A(1, zn, 1))) * u); R['ramie' + s], R['przed' + s], R['dlon' + s] = reka(W, zn, bark, a + (c - a) * u, mieszaj(qa, qc, u), lok)
        silowniki(R, W, [q for q in S_LAD if q[0] == 'lokiec'])
    p, Q = R['tulow']; h = (W['widly'] if niesie else W['widlyPusty']) + .010 * np.cos(2 * w - 1.2) * m
    if widly is not None: h = (widly - p[2] - Q[2, 0] * W['maszt']) / Q[2, 2]
    k = p + Q @ A(W['maszt'], 0, h); R['karetka'] = (k, Q); R['maszt2'] = (p + Q @ A(W['maszt'], 0, min(MASZT2, h - .06)), Q); R['ladunek'] = (k + Q @ PALETA, Q, float(niesie if widac is None else widac)); return R


def _przysiad(W, dz=0.0, dx=0.0, pochyl=0.0, glowa=0.0):
    """Obie stopy na ziemi jak w postoju, ciało niżej i pochylone o `pochyl` stopni razem z miednicą."""
    q = W['wzrost'] / 4.6; return dict(mied=(dz - W['ugiecie'], W.get('cofnij', 0) + dx, 0, 0, 0, 0), tors=(0, pochyl, 0), glowa=(0, glowa), stopaL=((.10 * q + W.get('stopaX', 0), W['rozstaw'], W['kostka']), 0, W['zew'] + 3), stopaP=((-.12 * q + W.get('stopaX', 0), W['rozstaw'], W['kostka']), 0, W['zew'] + 3), czubL=0.0, czubP=0.0, faza=0.0, m=0.0)


# środek palety przed mechem i podłoga ciężarówki nad jezdnią [m]; w połowie ruchów 5, 6 i 8 ładunek leży dokładnie tam, gdzie agenci stawiają osobny
ODL, PAKA = 2.40, 1.30


def _dx_palety(W): return ODL - W['maszt'] - PALETA[0]                   # przy prostym tułowiu


def ladowacz_odklada(W, f, widac=lambda f: f < .5 + 1e-6):
    """Ruch 5: puszcza boki, przysiada, maszt zjeżdża do ziemi; w połowie paleta stoi, potem widły opadają o włos i zostają nisko (odjazd ruchem 7).
    Puszczony od końca to ruch 6: mech podjechał ruchem 7 z widłami pod paletą, podnosi ją i dociska."""
    dx = _dx_palety(W); K = _przysiad(W, klucze((0, -.05), (.12, -.05), (.44, -.29), (.56, -.29), (1, -.10))(f), dx * klucze((0, 0), (.40, 1), (1, 1))(f), klucze((0, -1.2), (.12, -1.2), (.42, 0), (1, 0))(f), klucze((0, 4), (.35, 26), (.65, 24), (1, 12))(f))
    return ladowacz(W, K, False, klucze((0, 1.19), (.12, 1.19), (.40, .19), (.485, .1235), (.505, .1235), (.58, .105), (1, .105))(f), klucze((0, 1), (.04, 1), (.20, 0), (1, 0))(f), widac(f))


def ladowacz_z_paki(W, f):
    """Ruch 8, branie z ciężarówki: widły na wysokość paki, w połowie paleta jest już na nich, potem w górę, odchylenie i docisk rąk."""
    dx = _dx_palety(W); K = _przysiad(W, klucze((0, 0), (.36, .03), (.50, .02), (.60, -.07), (.76, -.04), (1, -.05))(f), dx * klucze((0, 0), (.30, 3.2), (.485, 1), (.62, 1.6), (.84, 3.4), (1, 1))(f), klucze((0, 7), (.34, 0), (.56, 0), (.86, -2.2), (1, -1.2))(f), klucze((0, 2), (.35, 12), (.70, 8), (1, 4))(f))
    return ladowacz(W, K, False, klucze((0, .894), (.34, PAKA + .095), (.44, PAKA + .100), (.49, PAKA + .1235), (.505, PAKA + .1235), (.70, PAKA + .24), (.80, PAKA + .22), (1, 1.19))(f), klucze((0, 0), (.62, 0), (.92, 1), (1, 1))(f), f > .5 - 1e-6)


def ruchy_ladowacza(W):
    # drobne kroki: przy zwykłych stopa wchodzi na widły, które jadą tuż nad ziemią
    Wn = {**W, 'krok': 1.2, 'wys': .15}; nisko = lambda t: ladowacz(W, (lambda K: {**K, 'mied': (*K['mied'][:3], 0, 0, 0), 'tors': (0, 0, 0)})(chod(Wn, t)), False, .125)
    return [('stoi', 48, 9.0, 0, lambda t: ladowacz(W, stoi(W, t))), ('idzie', 48, W['krok'], 1, lambda t: ladowacz(W, chod(W, t))), ('niesie', 48, W['krokZ'], 1, lambda t: ladowacz(W, chod(W, t, True), True)),
            ('trzyma', 48, 9.0, 0, lambda t: ladowacz(W, _trzyma(W, t, -1.2), True)), ('spi', 2, 9.0, 0, lambda t: ladowacz(W, _przysiad(W, -.16, 0, 6, 30))),
            ('rozladowuje', 97, 7.0, 2, lambda t: ladowacz_odklada(W, t)), ('laduje', 97, 7.0, 2, lambda t: ladowacz_odklada(W, 1 - t)), ('idzieNisko', 48, Wn['krok'], 1, nisko), ('laduje-z-paki', 97, 7.0, 2, lambda t: ladowacz_z_paki(W, t))] + obroty(W, 60, lambda K, z: ladowacz(W, K, z))


def _trzyma(W, t, pochyl):
    """Postój z ładunkiem: ten sam powolny oddech co bez niego, ale mniejszy."""
    K = _przysiad(W, -.05 - .006 * np.sin(4 * PI * t), 0, pochyl + .3 * np.sin(2 * PI * t), 4); w = 2 * PI * t; K['mied'] = (*K['mied'][:2], .018 * W['wzrost'] / 4.6 * np.sin(w), .4 * np.sin(w), -.3 * np.sin(w), 0); K['glowa'] = (18 * np.sin(w), 4); K['faza'], K['m'] = w, .15; return K


def spoczynek_ladowacza(W):
    """Poza do światła otoczenia: postój bez ładunku, ładunek obok."""
    R = ladowacz(W, stoi(W, 0.0)); R['ladunek'] = (A(9, 0, 0), np.eye(3), 1); return {k: (*v[:2], v[2] if len(v) > 2 else 1) for k, v in R.items()}


# ── czworonożne ──
# noga: (kiedy w cyklu staje na ziemi, przód albo tył, lewa albo prawa). Tylna to przednia obrócona o pół obrotu, więc „2L” jest po prawej. Kolejność jak u słonia: tylna, potem
# przednia tej samej strony; w powietrzu jest najwyżej jedna noga i krótko druga
NOGI4 = {'1L': (.25, 1, 1), '1P': (.75, 1, -1), '2L': (.50, -1, -1), '2P': (.0, -1, 1)}


def krok4(f, Lc, oparcie, wys):
    """Płaska stopa w fazie `f`: (przesunięcie w przód od miejsca postoju, wysokość). Na ziemi cofa się względem ramy o przebytą drogę."""
    f = f % 1.0; x0 = Lc * oparcie * .5
    if f <= oparcie: return x0 - Lc * f, 0.0
    u = (f - oparcie) / (1 - oparcie); d = Lc * (1 - oparcie); a, b = x0 - Lc * oparcie, x0; m = -d * .45; return float((2 * u ** 3 - 3 * u * u + 1) * a + (u ** 3 - 2 * u * u + u) * m + (-2 * u ** 3 + 3 * u * u) * b + (u ** 3 - u * u) * m), float(wys * np.sin(PI * u) ** 1.25 * (1 - .20 * u))


def rama4(W, f, niesie=False, idzie=True):
    """(opis ruchu ramy, przesunięcia stóp) w fazie `f`: ciało odchyla się od nogi, która idzie w powietrzu, i osiada po każdym postawieniu stopy."""
    w = 2 * PI * f; q = W['wzrost'] / 6.6; m = .75 if niesie else 1.0
    if not idzie: a, b = np.sin(w), np.sin(2 * w + .6); return dict(dz=-.010 * q * b, dx=0, dy=.030 * q * a, ku=.3 * a, pr=-.25 * a, po=.25 * b, w=w, dobicie=0.0), {n: (0.0, 0.0) for n in NOGI4}
    Lc, op = (W['krokZ'], .78) if niesie else (W['krok'], .74); St = {n: krok4(f - c, Lc, op, W['wys'] * (.8 if niesie else 1)) for n, (c, _, _) in NOGI4.items()}; g = (4 * f) % 1.0; dob = np.exp(-((g - .16) / .10) ** 2) - .4 * np.exp(-((g - .42) / .12) ** 2)
    return dict(dz=-.020 * q * dob - .012 * q, dx=.030 * q * np.sin(2 * w + .4), dy=-.095 * q * m * np.cos(w - .15), ku=.9 * m * np.sin(w + .5), pr=1.1 * m * np.cos(w - .35), po=.8 * m * np.sin(2 * w + .9), w=w, dobicie=dob), St


def nogi4(R, W, korpus, bio, stopa, St, kolano=None):
    """Cztery nogi od bioder w korpusie do stóp na ziemi. `St`: przesunięcie stopy od miejsca postoju (w przód, w górę) albo (w przód, w lewo, w górę, obrót na ziemi w stopniach). `kolano`: kierunek zgięcia (domyślnie przednie w przód, tylne w tył)."""
    p, Q = R[korpus][:2]
    for n, (_, sx, sy) in NOGI4.items():
        b = p + Q @ A(sx * bio[0], sy * bio[1], 0); dx, dy, dz, ob = St[n] if len(St[n]) == 4 else (St[n][0], 0.0, St[n][1], 0.0); s = A(sx * stopa[0] + dx, sy * stopa[1] + dy, W['kostka'] + dz); k = A(sx, 0, 0) if kolano is None else A(*kolano) + 0 * b; Ru, kp, Rg = noga(W, b, s, None, k); R['udo' + n] = (b, Ru); R['golen' + n] = (kp, Rg)
        # stopa patrzy na zewnątrz jak noga, podeszwa zostaje pozioma
        z = obrot(Z, ob) @ A(sx, 0, 0) if ob else Rg[:, 0] * A(1, 1, 0); z = norm(z) if np.linalg.norm(z) > .2 else A(sx, 0, 0); R['stopa' + n] = (kp + Rg @ A(0, 0, -W['golen']), np.stack([z, np.cross(A(*Z), z), A(*Z)], 1))


# ── Dźwigowy ──

def dzwigowy(W, f, niesie=False, idzie=True):
    o, St = rama4(W, f, niesie, idzie); w = o['w']; R = {}; p = A(o['dx'], o['dy'], W['biodro'] + o['dz']); Q = obrot(Z, o['ku']) @ obrot(X, o['pr']) @ obrot(Y, o['po']); R['korpus'] = (p, Q)
    g = np.sin(w) * _g(abs(np.sin(w)) * 1.6) if not idzie else .15 * np.sin(w); R['glowa'] = (p + Q @ A(*W['szyja']), Q @ obrot(Z, 30 * g) @ obrot(Y, 6), W['skG'])
    # kontener wisi na czterech kolumnach i buja się z małym opóźnieniem
    h = W['hak'] if niesie else W['hakPusty']; Qc = Q @ obrot(X, .5 * np.cos(w - 1.1) * idzie) @ obrot(Y, .35 * np.sin(2 * w) * idzie); c = p + Q @ A(0, 0, h - .010 * o['dobicie']); R['chwytnica'] = (c, Qc); R['kontener'] = (c, Qc, float(niesie)); nogi4(R, W, 'korpus', W['bio'], W['stopa'], St)
    for n, (_, sx, sy) in NOGI4.items(): silownik(R, 'bio' + n, 'korpus', (sx * (W['bio'][0] - 1.10), sy * W['bio'][1], -.115), 'udo' + n, (-.420, 0, -.62)); silownik(R, 'kol' + n, 'udo' + n, (-.430, 0, -1.02), 'golen' + n, (-.470, 0, -.62))
    return R


# kontener w marszu wisi `W['hak']` pod osią bioder; na ziemi jego górna ściana jest na wysokości `KONT`, na niskiej ramie ciężarówki o `RAMA` wyżej
KONT, RAMA = 2.59, .85
# rozstawiony nad ciężarówką: wysokość bioder i odległość stóp od osi (między talerzami jest wtedy 3,5 m)
WYSOKO, SZEROKO = 4.85, 2.55


def _poza_dz(W, St, hak, widac, bio=None, stopa=None, o=None, buja=0.0):
    """`hak`: wysokość górnej ściany kontenera nad ziemią, `bio`: wysokość bioder, `o`: kołysanie ramy z `rama4`, `buja`: ile kontener wychyla się na linach."""
    o = o or dict(dz=0, dx=0, dy=0, ku=0, pr=0, po=0, w=0, dobicie=0); w = o['w']; R = {}; p = A(o['dx'], o['dy'], (W['biodro'] if bio is None else bio) + o['dz']); Q = obrot(Z, o['ku']) @ obrot(X, o['pr']) @ obrot(Y, o['po']); R['korpus'] = (p, Q); nogi4(R, W, 'korpus', W['bio'], stopa or W['stopa'], St)
    Qc = Q @ obrot(X, .5 * buja * np.cos(w - 1.1)) @ obrot(Y, .35 * buja * np.sin(2 * w)); c = p + Q @ A(0, 0, hak - (W['biodro'] if bio is None else bio) - .010 * o['dobicie'] * buja); R['chwytnica'] = (c, Qc); R['kontener'] = (c, Qc, float(widac))
    for n, (_, sx, sy) in NOGI4.items(): silownik(R, 'bio' + n, 'korpus', (sx * (W['bio'][0] - 1.10), sy * W['bio'][1], -.115), 'udo' + n, (-.420, 0, -.62)); silownik(R, 'kol' + n, 'udo' + n, (-.430, 0, -1.02), 'golen' + n, (-.470, 0, -.62))
    return R


def _hak(W, niesie): return W['biodro'] + (W['hak'] if niesie else W['hakPusty'])
STOI4 = {n: (0.0, 0.0) for n in NOGI4}


def dz_odstawia(W, f, widac):
    """Ruch 5: maszyna lekko przysiada i opuszcza kontener na linach, w połowie kontener stoi dokładnie pod jej środkiem, potem trawersa puszcza naroża i jedzie w górę. Od końca to ruch 6, podnoszenie."""
    return _poza_dz(W, STOI4, klucze((0, _hak(W, True)), (.06, _hak(W, True)), (.43, KONT + .04), (.49, KONT), (.59, KONT), (.95, _hak(W, False)), (1, _hak(W, False)))(f), widac, klucze((0, W['biodro']), (.10, W['biodro']), (.43, W['biodro'] - .25), (.58, W['biodro'] - .25), (.93, W['biodro']), (1, W['biodro']))(f))


def dz_rozstawia(W, f, niesie):
    """Ruchy 9 i 13: cztery krótkie kroki na boki, noga po nodze, a rama idzie w górę. Od końca: zejście do marszu, gdy ciężarówka odjechała."""
    y0 = W['stopa'][1]; St = {}
    for n, a, b in (('2P', .08, .26), ('1L', .28, .46), ('2L', .52, .70), ('1P', .72, .90)): u = np.clip((f - a) / (b - a), 0, 1); St[n] = (0.0, NOGI4[n][2] * (SZEROKO - y0) * _g(u), .22 * np.sin(PI * u) ** 1.2, 0.0)
    o = dict(dz=0, dx=0, dy=klucze((0, 0), (.09, -.11), (.44, -.11), (.55, .11), (.88, .11), (1, 0))(f), ku=0, pr=klucze((0, 0), (.09, -1.0), (.44, -1.0), (.55, 1.0), (.88, 1.0), (1, 0))(f), po=0, w=0, dobicie=0); gora = _g(f)
    return _poza_dz(W, St, _hak(W, niesie) * (1 - gora) + (WYSOKO + W['hakPusty']) * gora, niesie, W['biodro'] * (1 - gora) + WYSOKO * gora, o=o)


def dz_z_ciezarowki(W, f, widac):
    """Ruch 8: rozstawiona maszyna opuszcza trawersę na kontener stojący na ciężarówce, w połowie trzyma go za naroża, potem podnosi 43 cm nad ramę. Od końca: stawianie na ciężarówce."""
    G, D_ = WYSOKO + W['hakPusty'], KONT + RAMA; return _poza_dz(W, STOI4, klucze((0, G), (.05, G), (.41, D_ + .03), (.47, D_), (.57, D_), (.93, G), (1, G))(f), widac, klucze((0, WYSOKO), (.42, WYSOKO - .05), (.58, WYSOKO - .05), (.92, WYSOKO), (1, WYSOKO))(f), (W['stopa'][0], SZEROKO))


def dz_stawia_szeroko(W, f, widac):
    """Ruch 10: to samo co odstawianie, ale z rozstawionych nóg i z najwyższego podniesienia, gdy ciężarówka odjechała spod maszyny."""
    G = WYSOKO + W['hakPusty']; return _poza_dz(W, STOI4, klucze((0, G), (.05, G), (.43, KONT + .04), (.49, KONT), (.58, KONT), (.95, G), (1, G))(f), widac, klucze((0, WYSOKO), (.10, WYSOKO), (.43, WYSOKO - .28), (.58, WYSOKO - .28), (.93, WYSOKO), (1, WYSOKO))(f), (W['stopa'][0], SZEROKO))


def dz_szeroko(W, f, niesie=False):
    """Ruch 7 (i 12 z kontenerem): drobny krok nad ciężarówką, na prawie prostych nogach."""
    o, St = rama4({**W, 'krok': 1.30, 'wys': .26}, f); o = {**o, 'dy': o['dy'] * .6, 'pr': o['pr'] * .5, 'po': o['po'] * .5, 'dz': o['dz'] * .5}; return _poza_dz(W, St, WYSOKO + W['hakPusty'], niesie, WYSOKO, (W['stopa'][0], SZEROKO), o, .5)


def dz_bokiem(W, f, niesie):
    """Ruchy 11 i 14: krok w bok jak u kraba. Droga rosnąca to lewo, malejąca prawo."""
    o, St = rama4({**W, 'krok': 1.30, 'krokZ': 1.10, 'wys': .34}, f, niesie); return _poza_dz(W, {n: (0.0, d, h, 0.0) for n, (d, h) in St.items()}, _hak(W, niesie), niesie, o={**o, 'dx': o['dy'] * .5, 'dy': o['dx']}, buja=.7)


def dz_obraca(W, f, kat, kier, niesie):
    """Obrót w miejscu: każda stopa stoi na swoim łuku, a maszyna obraca się nad nimi."""
    o, St = rama4({**W, 'krok': kat, 'krokZ': kat, 'wys': .34}, f, niesie); X_ = {}
    for n, (_, sx, sy) in NOGI4.items(): a = kier * St[n][0]; s = A(sx * W['stopa'][0], sy * W['stopa'][1], 0); q = obrot(Z, a) @ s - s; X_[n] = (float(q[0]), float(q[1]), St[n][1], float(a))
    return _poza_dz(W, X_, _hak(W, niesie), niesie, o={**o, 'ku': 1.2 * kier}, buja=.7)


def dz_maszeruje(W, f):
    """Szybki marsz pustej maszyny: ten sam porządek nóg, ale krok dłuższy o połowę i biodra niżej. Od 3 m/s zwykły krok jest za krótki i nogi migają, a tu przy 4 m/s stopa jest tak szybka jak w zwykłym kroku przy 2,5.
    Długość i wysokość kroku są na granicy siłowników kolan i wyprostu nóg, więc po zmianie puść `sprawdz.py ruch`."""
    Lc, op, bio = MARSZ, .60, W['biodro'] - .05; w = 2 * PI * f; g = (4 * f) % 1.0; dob = np.exp(-((g - .16) / .10) ** 2) - .4 * np.exp(-((g - .42) / .12) ** 2)
    o = dict(dz=-.028 * dob - .020 * np.cos(2 * w - .6), dx=.05 * np.sin(2 * w + .4), dy=-.085 * np.cos(w - .15), ku=1.4 * np.sin(w + .5), pr=1.3 * np.cos(w - .35), po=1.2 * np.sin(2 * w + .9), w=w, dobicie=dob)
    return _poza_dz(W, {n: krok4(f - c, Lc, op, .38) for n, (c, _, _) in NOGI4.items()}, bio + W['hakPusty'], False, bio, o=o, buja=1.2)


MARSZ = 5.2                                                              # cztery kroki szybkiego marszu [m]


def ruchy_dzwigowego(W):
    """Numery 0–11 to czynności agenta. Od 12 warianty z kontenerem, obroty i szybki marsz, które strona wybiera sama (`roboty.js`, `planRuchu.js`)."""
    P_ = lambda i: float(np.radians(i) * NA_RADIAN)
    return [('stoi', 48, 11.0, 0, lambda t: dzwigowy(W, t, False, False)), ('idzie', 64, W['krok'], 1, lambda t: dzwigowy(W, t)), ('niesie', 64, W['krokZ'], 1, lambda t: dzwigowy(W, t, True)), ('trzyma', 48, 11.0, 0, lambda t: dzwigowy(W, t, True, False)),
            ('spi', 2, 11.0, 0, lambda t: _poza_dz(W, STOI4, W['biodro'] - .42 + W['hakPusty'], False, W['biodro'] - .42)), ('rozladowuje', 97, 8.0, 2, lambda t: dz_odstawia(W, t, t < .5 + 1e-6)), ('laduje', 97, 8.0, 2, lambda t: dz_odstawia(W, 1 - t, t > .5 - 1e-6)),
            ('idzieSzeroko', 64, 1.30, 1, lambda t: dz_szeroko(W, t)), ('laduje-z-paki', 97, 7.0, 2, lambda t: dz_z_ciezarowki(W, t, t > .5 - 1e-6)), ('rozstawia', 65, 5.0, 2, lambda t: dz_rozstawia(W, t, False)), ('stawiaSzeroko', 97, 6.0, 2, lambda t: dz_stawia_szeroko(W, t, t < .5 + 1e-6)),
            ('bokiem', 64, 1.30, 1, lambda t: dz_bokiem(W, t, False)), ('idzieSzerokoZ', 64, 1.30, 1, lambda t: dz_szeroko(W, t, True)), ('rozstawiaZ', 65, 5.0, 2, lambda t: dz_rozstawia(W, t, True)), ('bokiemZ', 64, 1.10, 1, lambda t: dz_bokiem(W, t, True)),
            *[('obrot' + n, 48, P_(k), 1, lambda t, k=k, zn=zn, ni=ni: dz_obraca(W, t, k, zn, ni)) for n, k, zn, ni in (('L', 40, 1, False), ('P', 40, -1, False), ('Lz', 30, 1, True), ('Pz', 30, -1, True))], ('maszeruje', 64, MARSZ, 1, lambda t: dz_maszeruje(W, t))]


def dzwigowy_szeroki(W, f, ile=0, idzie=True):
    """Wersja na dwa kontenery: `ile` 0, 1 (na prawej trawersie) albo 2. Nogi to te same kości powiększone o `noga`, więc i punkty siłowników na nich."""
    o, St = rama4(W, f, ile > 0, idzie); w, n_ = o['w'], W['noga']; R = {}; p = A(o['dx'], o['dy'], W['biodro'] + o['dz']); Q = obrot(Z, o['ku']) @ obrot(X, .8 * o['pr']) @ obrot(Y, o['po']); R['korpus'] = (p, Q); nogi4(R, W, 'korpus', W['bio'], W['stopa'], St)
    for i, zn in ((1, 1), (2, -1)):
        jest = ile == 2 or (ile == 1 and i == 2); h = W['hak'] if jest else W['hakPusty']; Qc = Q @ obrot(X, .5 * np.cos(w - 1.1) * idzie) @ obrot(Y, .35 * np.sin(2 * w) * idzie); c = p + Q @ A(0, zn * W['odstep'], h - .010 * o['dobicie']); R[f'chwytnica{i}'] = (c, Qc); R[f'kontener{i}'] = (c, Qc, float(jest))
    for n, (_, sx, sy) in NOGI4.items():
        silownik(R, 'bio' + n, 'korpus', (sx * (W['bio'][0] - 1.10 * n_), sy * W['bio'][1], -.115 * n_), 'udo' + n, (-.420 * n_, 0, -.62 * n_)); silownik(R, 'kol' + n, 'udo' + n, (-.430 * n_, 0, -1.02 * n_), 'golen' + n, (-.470 * n_, 0, -.62 * n_))
        for k in ('udo', 'golen', 'stopa', 'bioS', 'bioT', 'kolS', 'kolT'): k = k[:3] + n[0] + k[3:] + n[1] if k[3:] in ('S', 'T') else k + n; R[k] = (*R[k][:2], n_)
    return R


def ruchy_szerokiego(W):
    return [('stoi', 48, 11.0, 0, lambda t: dzwigowy_szeroki(W, t, 0, False)), ('jeden', 48, 11.0, 0, lambda t: dzwigowy_szeroki(W, t, 1, False)), ('dwa', 48, 11.0, 0, lambda t: dzwigowy_szeroki(W, t, 2, False)), ('idzie', 64, W['krok'], 1, lambda t: dzwigowy_szeroki(W, t)), ('niesie', 64, W['krokZ'], 1, lambda t: dzwigowy_szeroki(W, t, 2))]


def spoczynek_szerokiego(W):
    R = dzwigowy_szeroki(W, 0.0, 0, False)
    for i in (1, 2): R[f'kontener{i}'] = (A(14, 4 * i, 3), np.eye(3), 1)
    return {k: (*v[:2], v[2] if len(v) > 2 else 1) for k, v in R.items()}


def spoczynek_dzwigowego(W):
    R = dzwigowy(W, 0.0, False, False); R['kontener'] = (A(14, 0, 3), np.eye(3), 1); return {k: (*v[:2], v[2] if len(v) > 2 else 1) for k, v in R.items()}


# ── Budowlany ──

def budowlany(W, f, niesie=False, idzie=True):
    """Podwozie na nogach jak u pająka (kolana w górę), na nim obrotnica, która lekko oddaje kołysanie, wysięgnik złożony przed sobą."""
    o, St = rama4(W, f, niesie, idzie); w = o['w']; R = {}; p = A(o['dx'], o['dy'], W['biodro'] + o['dz']); Q = obrot(Z, o['ku']) @ obrot(X, o['pr']) @ obrot(Y, o['po']); R['podwozie'] = (p, Q); nogi4(R, W, 'podwozie', W['bio'], W['stopa'], St, Z)
    for n, (_, sx, sy) in NOGI4.items():
        d = norm(A(sx * (W['stopa'][0] - W['bio'][0]), sy * (W['stopa'][1] - W['bio'][1]), 0)); q = A(sx * W['bio'][0], sy * W['bio'][1], -.56) + d * .06; silownik(R, 'bio' + n, 'podwozie', q, 'udo' + n, (-.420, 0, -.80)); silownik(R, 'kol' + n, 'udo' + n, (.450, 0, -.46), 'golen' + n, (.225, 0, .185))
    kurs = 1.3 * np.sin(w - .8) if idzie else 11 * np.sin(w); Qn = Q @ obrot(Z, kurs) @ obrot(X, -.35 * o['pr']); pn = p + Q @ A(0, 0, W['obrotnica']); R['nadwozie'] = (pn, Qn)
    g = np.sin(w + .9) * _g(abs(np.sin(w + .9)) * 1.6) if not idzie else .1 * np.sin(w); R['glowa'] = (pn + Qn @ A(*W['glowa']), Qn @ obrot(Z, 26 * g) @ obrot(Y, 5), W['skG'])
    # wysięgnik podnosi się o `gora`, ramię odchylone do siebie o `do`
    gora, do = (27 - .7 * o['dobicie'], 2) if niesie else (28 - .5 * o['dobicie'] + (1.5 * np.sin(w + 1) if not idzie else 0), 31 + (2 * np.sin(w) if not idzie else 0)); m = pn + Qn @ A(*W['maszt']); Qw = Qn @ obrot(Y, -gora); R['wysiegnik'] = (m, Qw); c = m + Qw @ A(*W['czub']); Qr = Qn @ obrot(Y, do); R['ramie'] = (c, Qr); t = c + Qr @ A(0, 0, -W['dl'])
    # chwytak wisi pionowo i buja się z opóźnieniem
    Qz = obrot(Z, np.degrees(np.arctan2(Qn[1, 0], Qn[0, 0]))); b = (1.6 if niesie else 2.4) * idzie; Qc = Qz @ obrot(Y, b * np.sin(2 * w - 1.2)) @ obrot(X, .7 * b * np.sin(w - 1.4)); R['chwytak'] = (t, Qc); sx, sz = W['szczeki']; otw = W['chwyt'] if niesie else 4
    for i, zn in ((1, 1), (2, -1)): R[f'szczeka{i}'] = (t + Qc @ A(zn * sx, 0, sz), Qc @ (np.eye(3) if zn > 0 else obrot(Z, 180)) @ obrot(Y, -otw))
    R['ladunek'] = (t + Qc @ A(0, 0, sz - .50), Qc, float(niesie))
    laczy(R, 'wysS', 'wysT', 'nadwozie', W['nogaMasztu'], 'wysiegnik', W['wPol']); laczy(R, 'ramS', 'ramT', 'wysiegnik', W['wGora'], 'ramie', (0, 0, .50)); return R


def ruchy_budowlanego(W):
    return [('stoi', 64, 12.0, 0, lambda t: budowlany(W, t, False, False)), ('idzie', 64, W['krok'], 1, lambda t: budowlany(W, t)), ('niesie', 64, W['krokZ'], 1, lambda t: budowlany(W, t, True))]


def spoczynek_budowlanego(W):
    R = budowlany(W, 0.0, False, False); R['ladunek'] = (A(14, 0, 3), np.eye(3), 1); return {k: (*v[:2], v[2] if len(v) > 2 else 1) for k, v in R.items()}


# ── Przemysłowy ──

S_PRZ = [('kolano', 'udo', (-.520, 0, -.26), 'golen', (-.500, 0, -.240)), ('kostka', 'golen', (.440, 0, -.70), 'stopa', (.440, 0, -.150)), ('lokiec', 'ramie', (-.450, 0, -.50), 'przed', (-.400, 0, -.32))]


def przemyslowy(W, K, niesie=False, cel=None, zapadka=None, widac=None):
    """Ręce zawsze trzymają trawersę, więc nie machają: belka idzie za tułowiem i lekko się buja, z kadzią wyżej. `cel`: (x, z) środka belki w metrach nad ziemią,
    `zapadka`: otwarcie haków w stopniach, `widac`: czy widać kadź."""
    w, m = K['faza'], K['m']; po = np.radians(K['mied'][5] + K['tors'][1]); c, s_ = np.cos(po), np.sin(po)
    for s, zn in (('L', -1), ('P', 1)):
        if cel is None: K['reka' + s] = dict(nad=(W['belka'][0], W['uchoY'], W['belka'][2 if niesie else 1] + .96 + (.016 * np.cos(2 * w - .9) + .010 * zn * np.cos(w + .4)) * m), dlon=lambda q: obrot(Y, 0), lok=(-.35, 1.0, .20))
        else:
            # nadgarstek nad uchem belki, w układzie pochylonego tułowia; dłoń zostaje pionowa
            pt = A(K['mied'][1], 0, W['biodro'] + K['mied'][0]) + obrot(Y, K['mied'][5]) @ A(*W['talia']) + obrot(Y, K['mied'][5] + K['tors'][1] / 2) @ A(0, 0, W['brzuch']); d = A(cel[0], 0, cel[1] + .96) - pt
            K['reka' + s] = dict(nad=(c * d[0] - s_ * d[2], W['uchoY'], s_ * d[0] + c * d[2]), dlon=lambda q, k=K['mied'][5] + K['tors'][1]: obrot(Y, -k), lok=(-.35, 1.0, .20))
    R = dwunozny(W, K, S_PRZ); hx, hz = W['hak']; T = [R['dlon' + s][0] + R['dlon' + s][1] @ A(0, 0, -.50) for s in 'LP']; y = norm(T[0] - T[1]); x = norm(np.cross(y, A(0, 0, 1))); Qb = np.stack([x, y, np.cross(x, y)], 1); b = (T[0] + T[1]) / 2 - Qb @ A(0, 0, .46); R['trawersa'] = (b, Qb)
    R['ladunek'] = (b + Qb @ A(hx, 0, hz), Qb @ obrot(Y, 1.5 * np.sin(2 * w - 1.3) * (m > .5)), float(niesie if widac is None else widac)); kat = (0 if niesie else -34) if zapadka is None else zapadka
    for s, zn in (('L', 1), ('P', -1)): R['kciuk' + s] = (b + Qb @ A(hx - .03, zn * W['hakY'], hz + .43), Qb @ obrot(Y, kat))
    return R


# kadź stoi tak daleko przed mechem, a jej czopy tak wysoko nad ziemią [m]; `ODCZEP`: o tyle cofają się haki, żeby zejść z czopów
KADZ, CZOPY, ODCZEP = 2.10, 1.13, .56


def _hak_przy_kadzi(W, f, w_dol):
    """Droga belki przy kadzi na ziemi w chwili `f` ruchu 6 (podnoszenie); odstawianie to ta sama droga od końca. → (x, z) belki i otwarcie zapadek."""
    H = -W['hak'][1]; return (klucze((0, 2.12), (.15, KADZ - ODCZEP), (.32, KADZ - ODCZEP), (.43, KADZ), (.60, KADZ), (.86, 2.158), (1, 2.158))(f), klucze((0, 2.836), (.13, 2.72), (.31, CZOPY + H - w_dol), (.43, CZOPY + H - w_dol), (.49, CZOPY + H), (.505, CZOPY + H), (.86, 3.56), (1, 3.56))(f)), klucze((0, -34), (.455, -34), (.50, -8), (.56, 0), (1, 0))(f)


def przemyslowy_bierze(W, f, widac):
    """Haki cofają się, schodzą pod czopy, wsuwają się i podnoszą; w połowie kadź odrywa się od ziemi."""
    K = _przysiad(W, klucze((0, 0), (.14, -.05), (.32, -.32), (.44, -.32), (.52, -.31), (.60, -.30), (.88, -.06), (1, -.07))(f), klucze((0, 0), (.12, -.31), (.33, -.31), (.46, -.12), (.88, 0), (1, 0))(f), klucze((0, 10.3), (.16, 8), (.32, 19), (.46, 21), (.62, 16), (.90, 1.2), (1, 1.8))(f), klucze((0, 2), (.30, 22), (.60, 20), (1, 5))(f))
    cel, zap = _hak_przy_kadzi(W, f, .20); return przemyslowy(W, K, False, cel, zap, widac)


def ruchy_przemyslowego(W):
    return [('stoi', 48, 11.0, 0, lambda t: przemyslowy(W, stoi(W, t))), ('idzie', 48, W['krok'], 1, lambda t: przemyslowy(W, chod(W, t))), ('niesie', 48, W['krokZ'], 1, lambda t: przemyslowy(W, chod(W, t, True), True)),
            ('trzyma', 48, 11.0, 0, lambda t: przemyslowy(W, _trzyma(W, t, 1.8), True)), ('spi', 2, 11.0, 0, lambda t: przemyslowy(W, _przysiad(W, -.22, 0, 12, 30))),
            ('rozladowuje', 97, 7.0, 2, lambda t: przemyslowy_bierze(W, 1 - t, t < .5 + 1e-6)), ('laduje', 97, 7.0, 2, lambda t: przemyslowy_bierze(W, t, t > .5 - 1e-6))] + obroty(W, 72, lambda K, z: przemyslowy(W, K, z))


def spoczynek_przemyslowego(W):
    R = przemyslowy(W, stoi(W, 0.0)); R['ladunek'] = (A(12, 0, CZOPY), np.eye(3), 1); return {k: (*v[:2], v[2] if len(v) > 2 else 1) for k, v in R.items()}
