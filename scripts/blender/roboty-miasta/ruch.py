# ROBOTY MIASTA — RUCH: poza robota to miejsce i obrót każdej kości w układzie robota (punkt na ziemi pod nim, +X przód). Nogi ustawia
# odwrócona kinematyka od stopy, więc stopa na ziemi stoi tam, gdzie ma stać, a nie tam, gdzie wypadnie z kątów.
import numpy as np
from siatka import A, PI, norm
from sdf import obrot

X, Y, Z = (1, 0, 0), (0, 1, 0), (0, 0, 1)
LUSTRO = np.diag([1.0, -1.0, 1.0])


def kwat(R):
    """Macierz obrotu → kwaternion (x, y, z, w)."""
    R = np.asarray(R, float); t = np.trace(R)
    if t > 0: s = np.sqrt(t + 1) * 2; q = [(R[2, 1] - R[1, 2]) / s, (R[0, 2] - R[2, 0]) / s, (R[1, 0] - R[0, 1]) / s, s / 4]
    else:
        i = int(np.argmax(np.diag(R))); j, k = (i + 1) % 3, (i + 2) % 3; s = np.sqrt(max(1 + R[i, i] - R[j, j] - R[k, k], 1e-12)) * 2; q = [0, 0, 0, (R[k, j] - R[j, k]) / s]; q[i] = s / 4; q[j] = (R[j, i] + R[i, j]) / s; q[k] = (R[k, i] + R[i, k]) / s
    q = np.array(q); return q / np.linalg.norm(q)


def noga(W, bio, kos, Rs, kol=(1, 0, 0)):
    """Noga od biodra `bio` do kostki `kos`: (udo R, kolano, goleń R). `kol`: w którą stronę zgina się kolano."""
    u, g = W['udo'], W['golen']; d = kos - bio; L = min(np.linalg.norm(d), (u + g) * .9995); d = norm(d); k = A(*kol) - d * (A(*kol) @ d); k = norm(k); c = np.clip((u * u + L * L - g * g) / (2 * u * L), -1, 1); a = np.arccos(c); kp = bio + (d * np.cos(a) + k * np.sin(a)) * u
    def rama_(o, prz): z = -norm(o); y = norm(np.cross(z, prz)); return np.stack([np.cross(y, z), y, z], 1)
    return rama_(kp - bio, k), kp, rama_(bio + d * L - kp, k)


def poza(W, K):
    """Kości z opisu pozy K: `mied` (miejsce i obrót miednicy: dz, dx, dy, kurs, przechył, pochył), `tors` (skręt, pochył, przechył), `glowa` (skręt, pochył),
    `rekaL/P` (w przód, na bok, zgięcie łokcia, do środka, nadgarstek) albo {nad: miejsce nadgarstka, dlon: obrót, lok: strona łokcia} względem tułowia, `palceL/P` (zgięcie 0…1), `hak` (palce zahaczone o uchwyt 0…1), `stopaL/P` ((x, y, z kostki), palce w górę, na zewnątrz)."""
    R = {}; dz, dx, dy, ku, pr, po = K.get('mied', (0,) * 6); Rm = obrot(Z, ku) @ obrot(X, pr) @ obrot(Y, po); pm = A(dx, dy, W['biodro'] + dz); R['miednica'] = (pm, Rm)
    sk, po, pr = K.get('tors', (0, 0, 0)); Rt = Rm @ obrot(Z, sk) @ obrot(X, pr) @ obrot(Y, po); pt = pm + Rm @ A(*W['talia']); Rb = Rm @ obrot(Z, sk / 2) @ obrot(X, pr / 2) @ obrot(Y, po / 2)
    pt2 = pt + Rb @ A(0, 0, W['brzuch']); R['brzuch'] = (pt, Rb); R['tulow'] = (pt2, Rt); gs, gp = K.get('glowa', (0, 0)); R['glowa'] = (pt2 + Rt @ A(*W['szyja']), Rt @ obrot(Z, gs) @ obrot(Y, gp))
    for s, zn in (('L', 1), ('P', -1)):
        q = pt2 + Rt @ (A(*W['bark']) * A(1, zn, 1)); opis = K['reka' + s]
        if isinstance(opis, dict): r, p, (q, Q) = reka(W, zn, q, pt2 + Rt @ (A(*opis['nad']) * A(1, zn, 1)), Rt @ opis['dlon'](zn), Rt @ (A(*opis['lok']) * A(1, zn, 1))); R['ramie' + s], R['przed' + s] = r, p
        else:
            a, b, zg, wn, nd = opis; Q = Rt @ obrot(X, zn * b) @ obrot(Y, -a); R['ramie' + s] = (q, Q); q = q + Q @ A(0, 0, -W['ramie']); Q = Q @ obrot(Z, -zn * wn) @ obrot(Y, -zg); R['przed' + s] = (q, Q); q = q + Q @ A(0, 0, -W['przed']); Q = Q @ obrot(Y, nd)
        R['dlon' + s] = (q, Q); c, h = K.get('palce' + s, .25), K.get('hak', 0); q = q + Q @ A(0, zn * -.002, -.100); Q = Q @ obrot(X, -zn * (8 + 62 * c) * (1 - h)); R['palce1' + s] = (q, Q); q = q + Q @ A(0, 0, -.041); Q = Q @ obrot(X, -zn * ((10 + 78 * c) * (1 - h) + 100 * h)); R['palce2' + s] = (q, Q)
        kos, pal, zew = K['stopa' + s]; bio = pm + Rm @ A(W['bio'][0], zn * W['bio'][1], W['bio'][2]); Rs = obrot(Z, zn * zew) @ obrot(Y, -pal); Ru, kp, Rg = noga(W, bio, A(kos[0], zn * kos[1], kos[2]), Rs, obrot(Z, zn * (zew + 3)) @ A(1, 0, 0)); R['udo' + s] = (bio, Ru); R['golen' + s] = (kp, Rg); R['stopa' + s] = (kp + Rg @ A(0, 0, -W['golen']), Rs)
    return R


def _g(t): t = np.clip(t, 0, 1); return t * t * (3 - 2 * t)


def krok_stopy(W, f, Lc, oparcie=.58, wys=.075, pieta=20.0, palce=40.0):
    """Stopa w fazie `f` 0…1 cyklu o długości `Lc` [m]: ((x, z kostki), palce w górę [stopnie]). W oparciu punkt styku (pięta, cała stopa, palce) cofa się
    względem ciała dokładnie o przebytą drogę, więc na ziemi stoi w miejscu."""
    h = W['kostka']; HP, PP = A(W.get('pieta', -.085), -h), A(W.get('palce', .118), -h); x0 = Lc * oparcie * .5 - .012; od, pod = .10, .36                       # do `od` opada na całą stopę, od `pod` odrywa piętę
    def styk(f):
        x = x0 - Lc * f
        if f < od: k = np.radians(pieta) * (1 - _g(f / od)); P = HP
        elif f > pod: k = -np.radians(palce) * _g((f - pod) / (oparcie - pod)) ** 1.25; P = PP
        else: return A(x, h), 0.0
        c, s_ = np.cos(k), np.sin(k); return A(x + P[0] - (P[0] * c - P[1] * s_), -(P[0] * s_ + P[1] * c)), np.degrees(k)
    f = f % 1.0
    if f <= oparcie: return styk(f)
    a, ka = styk(oparcie); b, kb = styk(0.0); u = (f - oparcie) / (1 - oparcie); e = 1e-3; va = (styk(oparcie)[0] - styk(oparcie - e)[0]) / e * (1 - oparcie); vb = (styk(e)[0] - styk(0)[0]) / e * (1 - oparcie)
    H = lambda p0, p1, m0, m1: (2 * u ** 3 - 3 * u * u + 1) * p0 + (u ** 3 - 2 * u * u + u) * m0 + (-2 * u ** 3 + 3 * u * u) * p1 + (u ** 3 - u * u) * m1
    q = H(a, b, va * A(.6, .35), vb * A(.9, .5)); q = q + A(0, wys * np.sin(PI * u) ** 1.4 * (1 - .35 * u)); return q, float(np.interp(u, [0, .30, .62, 1], [ka, ka * .45, 14, kb]))


def wDol(zn):
    """Dłoń palcami w dół, wnętrzem do ciała: zahacza o uchwyt z boku niesionej rzeczy."""
    f = norm(A(.10, 0, -1)); y = A(0, 1, 0); return np.stack([np.cross(y, -f), y, -f], 1)


def wPrzod(w_dol, do_srodka=0.0):
    """Dłoń palcami w przód, pochylona o `w_dol` stopni ku ziemi i o `do_srodka` ku osi ciała; wnętrze do środka."""
    def f(zn): d = obrot(Y, w_dol) @ obrot(Z, -zn * do_srodka) @ A(1, 0, 0); y = norm(A(0, 1, 0) - d * d[1]); return np.stack([np.cross(y, -d), y, -d], 1)
    return f


def chod(W, f, Lc=1.72, niesie=False, bok=.0):
    """Poza marszu w fazie `f` (lewa pięta dotyka ziemi przy 0)."""
    w = 2 * PI * f; ma, ze = 1 - .45 * niesie, W.get('rozstaw', .114) + .008 * niesie; K = {}
    for s, prz in (('L', 0.0), ('P', .5)): (x, z), k = krok_stopy(W, f + prz, Lc, .58 + .03 * niesie, .075 * (1 - .2 * niesie), 20 * ma + 4, 40 * ma + 6); K['stopa' + s] = ((x, ze, z), k, 5)
    # miednica opada w podwójnym podparciu, przenosi się nad nogę, która stoi, i skręca za krokiem
    ku, pr = 6.0 * ma * np.cos(w + .25), 3.0 * ma * np.sin(w - .15); K['mied'] = (-.050 - .012 * niesie - .017 * np.cos(2 * w - .35), .010, .016 * np.sin(w - .1), -ku, -pr, 2.0)
    sk = 11.0 * ma * np.cos(w + .30); K['tors'] = (sk, 3.5 - 7.0 * niesie + .8 * np.cos(2 * w), pr * .8); K['glowa'] = (-(sk - ku) * .9, 1.0 - .6 * np.cos(2 * w) + 3 * niesie)
    if niesie:
        # skrzynka wisi na palcach zahaczonych o uchwyty po bokach, więc z przodu widać obie dłonie
        for s in 'LP': K['reka' + s] = dict(nad=(.330, W['chwyt'][0], .262 + .005 * np.cos(2 * w)), dlon=wDol, lok=(-.60, .70, -.25)); K['palce' + s] = .02
        K['hak'] = 1
    else:
        for s, zn in (('L', -1), ('P', 1)): a = zn * np.cos(w + .12); K['reka' + s] = (3 + 26 * a, 8, 20 + 15 * max(a, -.4), 10, -4 * a); K['palce' + s] = .30
    return K


def stoi(W, t=0.0):
    """Swobodne stanie, faza `t` 0…1: ciężar przechodzi z nogi na nogę, głowa rozgląda się raz w lewo, raz w prawo."""
    w = 2 * PI * t; a, b = np.sin(w), np.sin(2 * w + .6); o = np.sin(w) * _g(abs(np.sin(w)) * 1.6); y = W['bio'][1] + .012
    return dict(mied=(-.014 - .003 * a * a, .002 * b, .012 * a, 2.0 * a, 1.0 * a, 0), tors=(-2.6 * a, 1.5 + .7 * b, -1.0 * a), glowa=(24 * o, 2.5 + 2.0 * b), rekaL=(2 + 1.6 * b, 9, 15 + 1.5 * a, 14, 0), rekaP=(1 - 1.4 * b, 9, 14 - 1.2 * a, 14, 0), palceL=.24 + .05 * a, palceP=.22 - .04 * b, stopaL=((.014, y, W['kostka']), 0, 7), stopaP=((-.012, y, W['kostka']), 0, 7))


def laduje(W, t=0.0):
    """Na stanowisku ładowania: stoi prosto i bez ruchu, ręce wzdłuż ciała, głowa opuszczona."""
    y = W['bio'][1] + .004; s = lambda: ((0.0, y, W['kostka']), 0, 3)
    return dict(mied=(-.006, 0, 0, 0, 0, 0), tors=(0, 1.0, 0), glowa=(0, 15), rekaL=(0, 7, 8, 10, 0), rekaP=(0, 7, 8, 10, 0), palceL=.18, palceP=.18, stopaL=s(), stopaP=s())


def pracuje(W, t=0.0):
    """Naprawa przed sobą, na wysokości pasa: ugięte nogi, pochylony tors, prawa ręka prowadzi palnik małymi kołami z boku nóg, lewa podpiera, głowa patrzy na łuk.
    Co pewien czas palnik się cofa, a robot ogląda miejsce."""
    w = 2 * PI * t; cof = _g((np.cos(w) - .55) / .35); m = 1 - cof; x, y = np.cos(5 * w) * m, np.sin(5 * w) * m; yb = W['bio'][1] + .060
    return dict(mied=(-.150 + .006 * y, -.070, -.030 + .010 * np.sin(w), -6, 0, 8), tors=(-10 + 2 * np.sin(w) - 4 * cof, 24 - 6 * cof, 2), glowa=(-14 + 8 * cof, 20 - 6 * cof),
                rekaP=dict(nad=(.300 + .012 * x - .080 * cof, .395 + .012 * y, .118 + .010 * y + .030 * cof), dlon=wPrzod(16 + 3 * y - 14 * cof, 7 + 3 * x), lok=(-.45, .60, -.70)),
                rekaL=dict(nad=(.330 + .004 * np.sin(w), .330, .060), dlon=wPrzod(34, 18), lok=(-.50, .75, -.45)), palceL=.42, palceP=.88, stopaL=((.230, yb, W['kostka']), 0, 8), stopaP=((-.240, yb, W['kostka']), 0, 18))


# ── ręka prowadzona od chwytaka ──

def reka(W, zn, bark, cel, Rh, lok):
    """Ręka od barku `bark` do nadgarstka `cel` z chwytakiem ustawionym `Rh`; `lok`: w którą stronę odchodzi łokieć. → [(miejsce, obrót)] ramienia, przedramienia, chwytaka."""
    a, b = W['ramie'], W['przed']; d = cel - bark; L = np.linalg.norm(d); Lm = (a + b) * .9992; d = d / L; L = min(L, Lm); k = A(*lok); k = norm(k - d * (k @ d)); c = (a * a + L * L - b * b) / (2 * a * L); lo = bark + (d * c + k * np.sqrt(max(1 - c * c, 0))) * a; nad = bark + d * L
    # oś łokcia w poprzek płaszczyzny ręki, na zewnątrz ciała; ta sama dla ramienia i przedramienia, więc przegub zgina się jak zawias
    y = norm(np.cross(d, k))
    def rama_(o): z = -norm(o); return np.stack([np.cross(y, z), y, z], 1)
    return (bark, rama_(lo - bark)), (lo, rama_(nad - lo)), (nad, Rh)


def dloni(przod, bok, w_dol):
    """Obrót chwytaka: palce wzdłuż `przod` pochylone o `w_dol` stopni ku ziemi, wnętrze dłoni prostopadłe do `bok` (kierunek na lewo od robota)."""
    b = norm(A(*bok)); f = A(*przod); f = norm(f - b * (f @ b)); f = obrot(b, w_dol) @ f; z = -f; return np.stack([np.cross(b, z), b, z], 1)


def lustro(R):
    """Ta sama poza odbita na drugą stronę."""
    para = lambda n: n[:-1] + {'L': 'P', 'P': 'L'}[n[-1]] if n[-1] in 'LP' else n
    return {n: (R[para(n)][0] * A(1, -1, 1), LUSTRO @ R[para(n)][1] @ LUSTRO, *R[para(n)][2:]) for n in R}


def mieszaj(A_, B, u):
    """Obrót między `A_` (u = 0) a `B` (u = 1)."""
    if u <= 0: return A_
    if u >= 1: return B
    a, b = kwat(A_), kwat(B); b = b if a @ b >= 0 else -b; q = a + (b - a) * u; q = q / np.linalg.norm(q); x, y, z, w = q
    return np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)], [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]])


# ── klatki ──

def tabela(R, nazwy, skale=None):
    """Poza → [(miejsce, skala), (kwaternion)] na kość."""
    return np.array([[*R[n][0], (skale or {}).get(n, R[n][2] if len(R[n]) > 2 else 1.0), *kwat(R[n][1])] for n in nazwy], np.float32)


def zapisz(plik, roboty):
    """`roboty`: {nazwa: {ruchy: [(nazwa, klatek, długość [m] albo czas [s], z drogi?)], klatki: tablica (klatek, kości, 8)}} → ruch.json."""
    import base64, json
    J = {}
    for n, r in roboty.items():
        k = np.asarray(r['klatki'], np.float32).copy()
        # kwaternion tej samej kości bez zmiany znaku między klatkami, bo karta miesza je wprost
        for i in range(1, len(k)): z = (k[i, :, 4:] * k[i - 1, :, 4:]).sum(-1) < 0; k[i, z, 4:] *= -1
        J[n] = dict(ruchy=r['ruchy'], pudlo=r['pudlo'], klatki=base64.b64encode(k.tobytes()).decode(), **r.get('pola', {}))
    open(plik, 'w', encoding='utf-8').write(json.dumps(J))
