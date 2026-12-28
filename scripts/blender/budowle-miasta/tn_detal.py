# -*- coding: utf-8 -*-
"""Średnie szczegóły poziomu „blisko”: to, czego oko szuka z kilku metrów, żeby poznać skalę. Wszystkie w układzie części:
Z w górę, −Y na zewnątrz ściany (`uklad(S, p, front=normalna)`), 1 j. = 1 m. Siatka: `tn_blisko.Blisko`.

Wymiary są prawdziwe: poręcz 1,1 m, szczebel co 30 cm, śruba 5 cm. Gra nie ma na budowlach ludzi z bliska, więc to one mówią, jak duży jest dom.
"""
import math
from mathutils import Vector
from tn_siatka import trasa
from tn_blisko import segm, tor_kola, tor_lamanej, uklad, zaokr

RAD = math.pi / 180


# ------------------------------------------------------------------------------------------------ drobiazgi
def sruby(S, pts, r=0.03, h=0.03, mat='metal'):
    """Łby śrub: [(x, y, z)], oś +Z układu."""
    S.grupa()
    K = [(math.cos(k * 60 * RAD), math.sin(k * 60 * RAD)) for k in range(6)]
    for x, y, z in pts:
        for k in range(6):
            (a, b), (c, d) = K[k], K[(k + 1) % 6]
            S.f([(x + r * a, y + r * b, z), (x + r * c, y + r * d, z), (x + r * c, y + r * d, z + h), (x + r * a, y + r * b, z + h)], mat, nor=[(a, b, 0), (c, d, 0), (c, d, 0), (a, b, 0)])
        S.f([(x + r * a, y + r * b, z + h) for a, b in K], mat, nor=(0, 0, 1))


def wianek(r, n, z=0.0, a0=0.0):
    return [(r * math.cos((a0 + 360 * k / n) * RAD), r * math.sin((a0 + 360 * k / n) * RAD), z) for k in range(n)]


def kolnierz(S, p, os, r, n=8, g=0.06, mat='metal', w=None, blad=0.010):
    """Złącze rury o promieniu r w punkcie p: dwie tarcze ze śrubami."""
    R = r + (0.05 + 0.10 * r if w is None else w)
    with uklad(S, p, os=os):
        S.obrot(0, 0, [(r * 0.98, -g), (R, -g), (R, g), (r * 0.98, g)], segm(R, blad=blad, mn=12), mat, b=0.012 if r > 0.7 else 0, dokladnie=True)
        if n:
            sruby(S, wianek((r + R) / 2 + 0.01, n, g), 0.022 + 0.012 * r, 0.03, 'rama')


def rurociag(S, wezly, r, R=1.4, mat='metal', kol=8, blad=0.014, sciany=(0, 0), g=0.06, dwa=False):
    """Rura z kolanami o promieniu R i kołnierzem przy każdym (`dwa` — po obu stronach). `sciany` — rozeta tam, gdzie rura wchodzi
    w ścianę (początek, koniec): odległość od końca."""
    W = [Vector(p) for p in wezly]
    S.rura(trasa(W, R=R, seg=segm(R + r, 90, blad, mn=16)), r, mat=mat, blad=blad)
    K = [(W[i + 1] - W[i]).normalized() for i in range(len(W) - 1)]
    for i in range(1, len(W) - 1):
        a, b = K[i - 1], K[i]
        fi = math.acos(max(-1, min(1, a.dot(b))))
        if fi < 0.05 or not kol:
            continue
        t = R * math.tan(fi / 2) + 0.22
        for q, d, dl in ((W[i] - a * t, a, (W[i] - W[i - 1]).length), (W[i] + b * t, b, (W[i + 1] - W[i]).length))[:2 if dwa else 1]:
            if t + 0.3 < dl * (0.5 if 0 < i < len(W) - 1 and len(W) > 3 else 1.0):
                kolnierz(S, q, d, r, kol, g, mat, blad=0.006 if dwa else 0.010)
    for jest, q, d in ((sciany[0], W[0], K[0]), (sciany[1], W[-1], -K[-1])):
        if jest:
            with uklad(S, q + d * jest, os=d):
                S.obrot(0, 0, [(r + 0.22, -0.05), (r + 0.22, 0.05), (r, 0.14)], segm(r, blad=blad), 'rama', b=0, dokladnie=True)


def siodlo(S, p, kier, r, z_dol, mat='rama', szer=0.3):
    """Podpora rury: stopa, dwie nogi, kołyska i obejma."""
    p, kier = Vector(p), Vector(kier).normalized()
    kat = math.degrees(math.atan2(kier.y, kier.x))
    h = p.z - r
    with uklad(S, (p.x, p.y, z_dol), kat):
        w = min(r * 1.7, 1.5)
        S.box(-szer / 2 - 0.06, szer / 2 + 0.06, -w / 2 - 0.12, w / 2 + 0.12, 0, 0.05, 'beton', b=0)
        if h - z_dol > 0.5:
            for y in (-1, 1):
                S.belka((0, y * w * 0.36, 0.05), (0, y * w * 0.36, h - z_dol), 0.14, 0.14, mat)
        S.box(-szer / 2, szer / 2, -w / 2, w / 2, max(0.05, h - z_dol - 0.12), h - z_dol + r * 0.22, mat)
    with uklad(S, p, os=kier):
        S.obrot(0, 0, [(r, -0.05), (r + 0.03, -0.05), (r + 0.03, 0.05), (r, 0.05)], segm(r, 196, 0.02), mat, b=0, a0=-8, a1=188, dokladnie=True)


def balustrada(S, pts, h=1.1, mat='rama', co=2.0, r=0.026, cokol=True, srodek=True, slupki=None, blad=0.012, stopki=False):
    """Poręcz nad łamaną 3D (podłoga); punkty zamknięte, gdy ostatni równy pierwszemu. `slupki` — punkty słupków zamiast rozstawu `co`."""
    P = [Vector(p) for p in pts]
    gora = Vector((0, 0, 1))
    S.rura([p + gora * h for p in P], r * 1.25, mat=mat, blad=0.03, mn=6)
    if srodek:
        S.rura([p + gora * h * 0.52 for p in P], r * 0.7, mat=mat, blad=0.03, mn=4)
    if cokol and max(p.z for p in P) - min(p.z for p in P) < 1e-3:
        z, zamk = P[0].z, (P[0] - P[-1]).length < 1e-4
        S.pas([(p.x, p.y) for p in (P[:-1] if zamk else P)], z, z + 0.1, -0.012, 0.012, mat, zamk=zamk, b=0, konce=False)
        S.pas([(p.x, p.y) for p in reversed(P[:-1] if zamk else P)], z, z + 0.1, 0.012, 0.012, mat, zamk=zamk, b=0, gora=False, konce=False)
    if slupki is None:
        slupki, d = [], [(b - a).length for a, b in zip(P, P[1:])]
        ile = max(1, round(sum(d) / co))
        for k in range(ile + (0 if (P[0] - P[-1]).length < 1e-4 else 1)):
            s, i = sum(d) * k / ile, 0
            while i < len(d) - 1 and s > d[i]:
                s -= d[i]
                i += 1
            slupki.append(P[i].lerp(P[i + 1], min(1, s / max(d[i], 1e-6))))
    for q in slupki:
        S.rura([q, q + gora * h], r, mat=mat, blad=0.03, mn=5)
        if stopki:
            S.box(q.x - 0.07, q.x + 0.07, q.y - 0.07, q.y + 0.07, q.z, q.z + 0.018, mat, b=0)


def drabina(S, P, N, odsad=0.2, szer=0.46, kosz=2.3, mat='metal', wspor=2.8, blad=0.03):
    """Drabina po łamanej P (przy ścianie) z normalnymi N; od wysokości `kosz` obręcze ochronne (0 — bez)."""
    P, N = [Vector(p) for p in P], [Vector(n).normalized() for n in N]
    d = [(b - a).length for a, b in zip(P, P[1:])]
    L = sum(d)

    def w(s):
        i = 0
        while i < len(d) - 1 and s > d[i]:
            s -= d[i]
            i += 1
        q = max(0.0, min(1.0, s / d[i]))
        t = (P[i + 1] - P[i]).normalized()
        n = N[i].lerp(N[i + 1], q).normalized()
        return P[i].lerp(P[i + 1], q), n, t.cross(n).normalized(), t
    for z in (-1, 1):
        S.rura([p + n * odsad + (P[min(i + 1, len(P) - 1)] - P[max(i - 1, 0)]).normalized().cross(n).normalized() * z * szer / 2 for i, (p, n) in enumerate(zip(P, N))], 0.026, mat=mat, blad=blad, mn=6)
    for k in range(1, int(L / 0.3)):
        p, n, b, _ = w(k * 0.3)
        S.rura([p + n * odsad - b * szer / 2, p + n * odsad + b * szer / 2], 0.016, mat=mat, blad=0.03, mn=4)
    for k in range(max(2, round(L / wspor)) + 1):
        p, n, b, _ = w(min(L - 0.15, max(0.15, L * k / max(2, round(L / wspor)))))
        for z in (-1, 1):
            S.rura([p - n * 0.02 + b * z * szer / 2, p + n * odsad + b * z * szer / 2], 0.02, mat=mat, blad=0.03, mn=4)
    if kosz and L > kosz + 1:
        ob, ile = [], max(2, round((L - kosz) / 1.4))
        for k in range(ile + 1):
            p, n, b, t = w(kosz + (L - 0.05 - kosz) * k / ile)
            K = [p + n * odsad + b * math.cos(a * RAD) * 0.36 + n * (0.12 + math.sin(a * RAD) * 0.5) for a in range(-20, 201, 44)]
            K = [p + n * odsad + b * szer / 2] + K + [p + n * odsad - b * szer / 2]
            tasma(S, K, t, 0.05, mat)
            ob.append((K, n, b))
        for j in (2, 3, 4, 5):
            tasma(S, [K[j] for K, _, _ in ob], ob[0][2] if j in (3, 4) else ob[0][1], 0.045, mat)


def tasma(S, K, szer_os, w, mat):
    """Płaskownik po łamanej: dwie strony, bez brzegów (za cienki, żeby je było widać)."""
    S.grupa()
    q, K = Vector(szer_os).normalized() * (w / 2), [Vector(k) for k in K]
    T = [(K[min(i + 1, len(K) - 1)] - K[max(i - 1, 0)]).normalized() for i in range(len(K))]
    for zn in (1, -1):
        N = [t.cross(q).normalized() * zn for t in T]
        e = [n * 0.004 for n in N]
        for i in range(len(K) - 1):
            S.f([K[i] - q + e[i], K[i + 1] - q + e[i + 1], K[i + 1] + q + e[i + 1], K[i] + q + e[i]], mat, nor=[N[i], N[i + 1], N[i + 1], N[i]])


# ------------------------------------------------------------------------------------------------ na ścianie (−Y na zewnątrz)
def ramka(S, x0, x1, z0, z1, w, g, mat, y=0.0, b=None):
    """Rama prostokątna leżąca na ścianie: szerokość w, wystaje o g. Punkty x0…z1 to jej zewnętrzny brzeg."""
    with uklad(S, (0, y, 0), os=(0, -1, 0)):
        # układ z osią Z ku −Y: X zostaje, Y idzie w górę
        b = (0.012 if min(w, g) > 0.065 else 0) if b is None else b
        S.zamiec(tor_lamanej([(x0, z0), (x1, z0), (x1, z1), (x0, z1)], b, True), [(0, -0.01), (0, g), (-w, g), (-w, -0.01)], mat, b=b)


def kratka(S, x0, x1, z0, z1, mat='rama', lamele=None, g=0.06):
    """Kratka wentylacyjna: rama, ciemne tło i pochyłe lamele."""
    ramka(S, x0, x1, z0, z1, 0.07, g, mat)
    a, b, c, d = x0 + 0.07, x1 - 0.07, z0 + 0.07, z1 - 0.07
    S.f([(a, -0.004, c), (b, -0.004, c), (b, -0.004, d), (a, -0.004, d)], 'rama', nor=(0, -1, 0))
    n = lamele or max(3, round((d - c) / 0.13))
    h = (d - c) / n
    S.grupa()
    for k in range(n):
        z = c + k * h
        S.f([(a, -g * 0.9, z + h * 0.15), (b, -g * 0.9, z + h * 0.15), (b, -0.006, z + h * 0.8), (a, -0.006, z + h * 0.8)], mat, nor=Vector((0, -0.65, 0.76)).to_tuple())
        S.f([(a, -g * 0.9, z + h * 0.15), (b, -g * 0.9, z + h * 0.15), (b, -g * 0.9 + 0.012, z), (a, -g * 0.9 + 0.012, z)], mat, nor=(0, -0.9, -0.44))


def drzwi(S, x, z, w=1.0, h=2.1, mat='metal', lampa=True, stopien=True, dwoje=False):
    """Drzwi techniczne: ościeżnica, skrzydło z dwoma polami, klamka, zawiasy, oprawa nad wejściem."""
    ramka(S, x - w / 2 - 0.09, x + w / 2 + 0.09, z - 0.02, z + h + 0.09, 0.09, 0.09, 'rama')
    S.f([(x - w / 2, -0.02, z), (x + w / 2, -0.02, z), (x + w / 2, -0.02, z + h), (x - w / 2, -0.02, z + h)], mat, nor=(0, -1, 0))
    for sk in ((-0.5, 0.0), (0.0, 0.5)) if dwoje else ((-0.5, 0.5),):
        a, b = x + sk[0] * w + 0.10, x + sk[1] * w - 0.10
        for za, zb in ((0.16, 0.92), (1.04, h - 0.16)):
            ramka(S, a, b, z + za, z + zb, 0.035, 0.02, mat, y=-0.02)
        k = b - 0.02 if sk[0] < 0 else a + 0.02
        S.box(k - 0.03, k + 0.03, -0.035, -0.02, z + 0.95, z + 1.15, 'rama', dol='rama', b=0)
        S.rura([(k, -0.03, z + 1.06), (k, -0.08, z + 1.06), (k - 0.13 * (1 if sk[0] < 0 else -1), -0.08, z + 1.06)], 0.014, mat='rama', blad=0.03, mn=5)
    if lampa:
        with uklad(S, (x, 0, z + h + 0.32)):
            lampa_scienna(S, 0.5)
    if stopien:
        S.box(x - w / 2 - 0.2, x + w / 2 + 0.2, -0.75, 0, z - 0.14, z - 0.02, 'beton', bez='N')


def lampa_scienna(S, w=0.5, g=0.28, h=0.17):
    """Oprawa na ścianie: płytka, klosz świecący do przodu i w dół, cienki daszek i boczki. Klosz widać też z góry, z kamery gry."""
    S.box(-w / 2 + 0.05, w / 2 - 0.05, -0.03, 0, -0.08, 0.12, 'rama', bez='N', dol='rama')
    S.wyciagnij([(-0.02, -h), (-0.02, h), (-g * 0.55, h), (-g, -h * 0.35), (-g, -h)][::-1], (-w / 2 + 0.03, 0, 0), (w / 2 - 0.03, 0, 0), (0, 1, 0), (0, 0, 1), 'lampa', b=0.012)
    for x in (-w / 2, w / 2 - 0.05):
        S.wyciagnij([(0.0, -h - 0.02), (0.0, h + 0.03), (-g * 0.55 - 0.02, h + 0.03), (-g - 0.03, -h * 0.35), (-g - 0.03, -h - 0.02)][::-1], (x, 0, 0), (x + 0.05, 0, 0), (0, 1, 0), (0, 0, 1), 'rama', 'rama', 'rama', b=0)
    S.box(-w / 2, w / 2, -g * 0.55 - 0.03, 0, h, h + 0.05, 'rama', dol='rama', bez='N', b=0)


def okno(S, x0, x1, z0, z1, gl=0.16, krok=1.1, mat='okno', parapet=True, w=0.09, glify='okladzina'):
    """Okno w otworze ściany (`sciana_otwory`): rama, prawdziwe szprosy w miejscach, w których rysuje je materiał, tafla i parapet."""
    S.grupa()
    S.f([(x0 + 0.01, gl, z0 + 0.01), (x1 - 0.01, gl, z0 + 0.01), (x1 - 0.01, gl, z1 - 0.01), (x0 + 0.01, gl, z1 - 0.01)], mat, uv=True, nor=(0, -1, 0))
    ramka(S, x0, x1, z0, z1, w, 0.07, 'rama', y=gl)
    n = max(1, round((x1 - x0) / krok))
    for k in range(1, n):
        x = x0 + 0.01 + (x1 - x0 - 0.02) * k / n
        S.belka((x, gl - 0.025, z0 + w * 0.8), (x, gl - 0.025, z1 - w * 0.8), 0.045, 0.07, 'rama', b=0.01)
    if parapet:
        S.wyciagnij([(-0.09, -0.02), (gl, 0.02), (gl, 0.045), (-0.09, 0.015)], (x0 - 0.06, 0, z0), (x1 + 0.06, 0, z0), (0, 1, 0), (0, 0, 1), 'rama', 'rama', 'rama', b=0.006)


def sciana_otwory(S, A, B, z0, z1, otwory, mat, gl=0.16, b=0.018, glify=None, u0=0.0):
    """Ściana A → B z prostokątnymi otworami [(x0, x1, z0, z1)] liczonymi od A; brzeg otworu ma fazę, w głąb idą glify. Pola między
    otworami to pełna krata, więc nigdzie nie ma styku w kształcie litery T (a z nim jasnych kropek)."""
    A, B = Vector((A[0], A[1])), Vector((B[0], B[1]))
    W = (B - A).length
    t = (B - A) / W
    s = max(1, round(W / 1.2)) * 1.2 / W if W > 0.8 else 1.0
    with uklad(S, (A.x, A.y, 0), front=(t.y, -t.x)):
        S.grupa()
        O = [(p - b, q + b, c - b, d + b) for p, q, c, d in otwory]
        X = sorted({0.0, W, *(v for o in O for v in o[:2])})
        Z = sorted({z0, z1, *(v for o in O for v in o[2:])})
        for xa, xb in zip(X, X[1:]):
            for za, zb in zip(Z, Z[1:]):
                xs, zs = (xa + xb) / 2, (za + zb) / 2
                if any(p < xs < q and c < zs < d for p, q, c, d in O):
                    continue
                S.f([(xa, 0, za), (xb, 0, za), (xb, 0, zb), (xa, 0, zb)], mat, nor=(0, -1, 0), metry=[(u0 + xa * s, za), (u0 + xb * s, za), (u0 + xb * s, zb), (u0 + xa * s, zb)])
        for p, q, c, d in otwory:
            m = glify or mat
            zew = [(p - b, 0, c - b), (q + b, 0, c - b), (q + b, 0, d + b), (p - b, 0, d + b)]
            wew = [(p, b, c), (q, b, c), (q, b, d), (p, b, d)]
            tyl = [(p, gl + 0.02, c), (q, gl + 0.02, c), (q, gl + 0.02, d), (p, gl + 0.02, d)]
            for k, n in enumerate(((0, 0, 1), (-1, 0, 0), (0, 0, -1), (1, 0, 0))):
                j = (k + 1) % 4
                S.f([zew[k], zew[j], wew[j], wew[k]], mat, nor=[(0, -1, 0), (0, -1, 0), n, n])
                S.f([wew[k], wew[j], tyl[j], tyl[k]], m, nor=n)


# ------------------------------------------------------------------------------------------------ na dachu i na placu
def blok(S, x0, x1, y0, y1, z1, rn=1.5, rk=1.0, mat='okladzina', z0=0.0, att=0.5, rogi=(1, 1, 1, 1), otwory=None, gl=0.16, dach='dach', opaska=None, polac=0.36):
    """Budynek: zaokrąglone naroża, ścięta i wygładzona krawędź dachu, attyka z obróbką, połać o `polac` niżej.
    `otwory` — {'S': [(x0, x1, z0, z1)] w układzie budowli wzdłuż ściany (x dla S i N, y dla E i W)}."""
    ob = zaokr(x0, x1, y0, y1, rn, rogi, blad=0.010)
    tor = tor_lamanej(ob, 0.05, True)
    zs, f = z1 - rk, min(0.35, rk * 0.34)
    luk = lambda a, b, c: [tuple(Vector(a) * (1 - t) ** 2 + Vector(b) * 2 * t * (1 - t) + Vector(c) * t * t) for t in (0, 0.33, 0.67, 1)]
    q = 0.7071 * f
    gorny = luk((0, zs - f), (0, zs), (-q, zs + q)) + luk((-rk + q, z1 - q), (-rk, z1), (-rk - min(f, att * 0.4), z1))
    S.zamiec(tor, gorny, mat, b=0, kat=40, metry='tor', v0=zs - f)
    zp = z1 - polac
    S.zamiec(tor, [(gorny[-1][0], z1), (-rk - att, z1), (-rk - att, zp + 0.04)], 'okladzina-2', b=0.02)
    # obróbka blacharska i rynna wzdłuż attyki
    S.zamiec(tor, [(-rk - att, zp + 0.06), (-rk - att - 0.22, zp + 0.06), (-rk - att - 0.22, zp - 0.02)], 'rama', b=0)
    S.pokrywa(tor, -rk - att - 0.2, zp, dach)
    # ściany: proste odcinki z otworami, łuki naroży gładkie
    zg, n = zs - f, len(tor)
    strony = {'S': (0, -1), 'E': (1, 0), 'N': (0, 1), 'W': (-1, 0)}
    S.grupa()
    for A, B, ua, ub in tor.pary():
        d = B.p - A.p
        str_ = next((k for k, w in strony.items() if d.length > 0.9 and A.n.dot(Vector(w)) > 0.98 and B.n.dot(Vector(w)) > 0.98), None)
        O = (otwory or {}).get(str_) if str_ else None
        if not O:
            S.f([(*A.p, z0), (*B.p, z0), (*B.p, zg), (*A.p, zg)], mat, nor=[(*A.n, 0), (*B.n, 0), (*B.n, 0), (*A.n, 0)], metry=[(ua, z0), (ub, z0), (ub, zg), (ua, zg)])
            continue
        o_ = {'S': lambda a, b: (a - A.p.x, b - A.p.x), 'N': lambda a, b: (A.p.x - b, A.p.x - a), 'E': lambda a, b: (a - A.p.y, b - A.p.y), 'W': lambda a, b: (A.p.y - b, A.p.y - a)}[str_]
        sciana_otwory(S, A.p, B.p, z0, zg, [(*o_(w[0], w[1]), w[2], w[3]) for w in O], mat, gl=gl, u0=ua)
        for w in O:
            a, b = o_(w[0], w[1])
            if len(w) > 4 and w[4] is None:
                continue
            with uklad(S, (A.p.x, A.p.y, 0), front=(A.n.x, A.n.y)):
                okno(S, a, b, w[2], w[3], gl=gl, **(w[4] if len(w) > 4 else {}))
    if opaska:
        for za, zb in opaska:
            S.zamiec(tor, [(0, za), (0.06, za), (0.06, zb), (0, zb)], 'zloto', b=0.02)
    return tor


def klimatyzator(S, x0, x1, y0, y1, z, h, wentylatory=1, plyta=None):
    """Urządzenie na dachu: ramy podłogowe, obudowa z kratkami i wentylator pod osłoną; `plyta` to barwa pola na wierzchu."""
    for y in (y0 + 0.25, y1 - 0.4):
        S.box(x0 + 0.1, x1 - 0.1, y, y + 0.15, z, z + 0.14, 'rama', b=0)
    S.box(x0, x1, y0, y1, z + 0.14, z + h, 'metal', dol='metal')
    for A, B in (((x0, y0), (x1, y0)), ((x1, y1), (x0, y1))):
        t = (Vector(B) - Vector(A))
        with uklad(S, (*A, z), front=(t.y, -t.x)):
            kratka(S, 0.18, t.length - 0.18, 0.34, h - 0.22, 'metal', max(4, round((h - 0.56) / 0.2)), 0.035)
    if plyta:
        S.box(x0 + 0.4, x1 - 0.4, y0 + 0.4, y1 - 0.4, z + h - 0.01, z + h + 0.06, plyta)
        h += 0.06
    for k in range(wentylatory):
        cx = x0 + (x1 - x0) * (k + 0.5) / wentylatory
        r = min((x1 - x0) / wentylatory, y1 - y0) * 0.36
        wentylator(S, cx, (y0 + y1) / 2, z + h, r)


def wentylator(S, cx, cy, z, r, mat='rama', h=0.16):
    """Wentylator w dachu urządzenia: kołnierz, ciemne wnętrze, pięć łopat, piasta i pręty osłony."""
    n = segm(r, blad=0.014)
    S.obrot(cx, cy, [(r + 0.1, z), (r + 0.06, z + h), (r, z + h), (r - 0.03, z + 0.02)], n, mat, b=0, dokladnie=True)
    tor = tor_kola(cx, cy, n, r)
    S.pokrywa(tor, r - 0.03, z + 0.012, 'rama')
    S.grupa()
    for k in range(5):
        a = k * 72 * RAD
        P = [Vector((cx + q * math.cos(a + w), cy + q * math.sin(a + w), z + zz)) for q, w, zz in ((r * 0.18, -0.3, 0.05), (r * 0.9, -0.16, 0.035), (r * 0.9, 0.24, 0.085), (r * 0.18, 0.5, 0.1))]
        S.f(P, 'metal', nor=(-0.1 * math.sin(a), 0.1 * math.cos(a), 1))
    S.obrot(cx, cy, [(r * 0.2, z + 0.02), (r * 0.2, z + 0.13), (0, z + 0.13)], 10, 'metal', b=0.02, dokladnie=True)
    for k in range(3):
        a = k * 60 * RAD
        S.rura([(cx - (r + 0.02) * math.cos(a), cy - (r + 0.02) * math.sin(a), z + h), (cx + (r + 0.02) * math.cos(a), cy + (r + 0.02) * math.sin(a), z + h)], 0.014, mat=mat, blad=0.03, mn=4)


def wlaz(S, x, y, z, a=1.1, b=1.1, h=0.35, kat=0.0):
    """Właz dachowy: kołnierz, klapa z fazą, uchwyt i zawiasy."""
    with uklad(S, (x, y, z), kat):
        S.box(-a / 2, a / 2, -b / 2, b / 2, 0, h, 'okladzina-2', bez='G')
        S.box(-a / 2 - 0.06, a / 2 + 0.06, -b / 2 - 0.06, b / 2 + 0.06, h, h + 0.09, 'metal', dol='metal')
        S.rura([(-0.16, -b / 2 + 0.12, h + 0.09), (-0.16, -b / 2 + 0.12, h + 0.17), (0.16, -b / 2 + 0.12, h + 0.17), (0.16, -b / 2 + 0.12, h + 0.09)], 0.016, mat='rama', mn=6)
        for q in (-0.3, 0.3):
            S.rura([(q * a - 0.09, b / 2 + 0.07, h + 0.05), (q * a + 0.09, b / 2 + 0.07, h + 0.05)], 0.03, mat='rama', kap0=True, kap1=True, mn=8)


def szafka(S, x, y, z, kat=0.0, w=1.2, d=0.6, h=1.7, mat='okladzina-2'):
    """Szafa sterownicza: cokół, dwoje drzwi, kratka, uchwyty; front ku −Y."""
    with uklad(S, (x, y, z), kat):
        S.box(-w / 2 + 0.04, w / 2 - 0.04, -d / 2 + 0.04, d / 2 - 0.04, 0, 0.12, 'rama', bez='G', b=0)
        S.box(-w / 2, w / 2, -d / 2, d / 2, 0.12, h, mat, dol='rama')
        for zn in (-1, 1):
            ramka(S, min(0, zn * w / 2) + 0.03, max(0, zn * w / 2) - 0.03, 0.18, h - 0.06, 0.025, 0.016, mat, y=-d / 2)
            S.box(zn * 0.07 - 0.015, zn * 0.07 + 0.015, -d / 2 - 0.05, -d / 2, 0.85, 1.1, 'rama', bez='N', dol='rama', b=0)
            with uklad(S, (0, -d / 2, 0)):
                kratka(S, zn * w / 4 - w * 0.15, zn * w / 4 + w * 0.15, 0.28, 0.6, 'rama', 4, 0.03)
        S.box(-w / 2 - 0.03, w / 2 + 0.03, -d / 2 - 0.05, d / 2 + 0.03, h, h + 0.05, mat, dol=mat)


def latarnia(S, x, y, z, h, kat, dl=2.6, sz=1.0):
    """Latarnia placu: stopa na śrubach, zwężany słup z drzwiczkami, głowica z żebrami i kloszem."""
    with uklad(S, (x, y, z), kat):
        S.obrot(0, 0, [(0.36, 0), (0.36, 0.05), (0.17, 0.09), (0.17, 0.75), (0.13, 0.9), (0.085, h)], 0, 'rama', b=0.015, metry='tor')
        sruby(S, wianek(0.28, 4, 0.05), 0.028, 0.035, 'metal')
        S.box(-0.07, 0.07, -0.2, -0.1, 0.3, 0.62, 'metal', dol='metal', bez='N')
        S.box(-dl / 2, dl / 2, -sz / 2, sz / 2, h + 0.02, h + 0.28, 'lampa', dol='lampa', bez='G')
        S.box(-dl / 2 - 0.03, dl / 2 + 0.03, -sz / 2 - 0.03, sz / 2 + 0.03, h + 0.28, h + 0.34, 'rama', dol='rama')
        for k in range(5):
            q = -dl / 2 + 0.35 + k * (dl - 0.7) / 4
            S.box(q - 0.03, q + 0.03, -sz / 2 + 0.1, sz / 2 - 0.1, h + 0.34, h + 0.42, 'rama', b=0)
        S.obrot(0, 0, [(0.2, h - 0.12), (0.2, h + 0.02)], 0, 'rama', b=0)
        S.belka((-dl * 0.42, 0, h - 0.02), (dl * 0.42, 0, h - 0.02), 0.14, 0.09, 'rama', kap=True)


def pacholek(S, x, y, z=0.1, h=1.0, r=0.11):
    S.obrot(x, y, [(r + 0.05, z), (r + 0.05, z + 0.04), (r, z + 0.05), (r, z + h - 0.06), (r - 0.05, z + h), (0, z + h)], 12, 'rama', b=0, dokladnie=True)
    S.obrot(x, y, [(r + 0.012, z + h * 0.68), (r + 0.012, z + h * 0.84)], 12, 'zloto', b=0, dokladnie=True)


def cien_styku(S, pts, z=0.115, szer=(0.0, 0.4, 1.2, 2.6), mat='nawierzchnia'):
    """Pas tej samej nawierzchni wokół stopy bryły: niesie zacienienie styku z gruntem, którego jedna wielka płyta placu nie ma gdzie zapisać.
    `pts` — obrys bryły (CCW); pas leży 1,5 cm nad placem i ma jego fugi."""
    tor = tor_lamanej(pts, 0, True)
    S.grupa()
    for a, b in zip(szer, szer[1:]):
        for A, B, _, _ in tor.pary():
            P = [(*(A.p + A.m * a), z), (*(A.p + A.m * b), z), (*(B.p + B.m * b), z), (*(B.p + B.m * a), z)]
            S.f(P, mat, nor=(0, 0, 1))


def studzienka(S, x, y, z, r=0.42):
    """Pokrywa studzienki: pierścień, tarcza z dwoma rowkami i zaczepami."""
    S.obrot(x, y, [(r + 0.08, z), (r + 0.06, z + 0.03), (r, z + 0.03), (r, z + 0.012)], 16, 'metal', b=0, dokladnie=True)
    S.obrot(x, y, [(r - 0.015, z + 0.03), (r * 0.62, z + 0.03), (r * 0.56, z + 0.018), (r * 0.5, z + 0.03), (0, z + 0.03)], 16, 'rama', b=0, dokladnie=True)


def krata_sciekowa(S, x, y, z, dl=1.6, sz=0.42, kat=0.0, n=10):
    """Odwodnienie liniowe: rama i pręty nad ciemnym korytem."""
    with uklad(S, (x, y, z), kat):
        S.f([(-dl / 2, -sz / 2, 0.006), (dl / 2, -sz / 2, 0.006), (dl / 2, sz / 2, 0.006), (-dl / 2, sz / 2, 0.006)], 'rama', nor=(0, 0, 1))
        S.zamiec(tor_lamanej([(-dl / 2, -sz / 2), (dl / 2, -sz / 2), (dl / 2, sz / 2), (-dl / 2, sz / 2)], 0, True), [(0.05, 0), (0.05, 0.03), (0, 0.03), (0, 0.006)], 'metal', b=0)
        for k in range(n):
            q = -dl / 2 + dl * (k + 0.5) / n
            S.box(q - 0.022, q + 0.022, -sz / 2, sz / 2, 0.006, 0.026, 'metal', b=0)


def zawor(S, p, os, r, trzpien=(0, 0, 1)):
    """Zawór na rurze: korpus z kołnierzami, trzpień i koło."""
    p, t = Vector(p), Vector(trzpien).normalized()
    with uklad(S, p, os=os):
        S.obrot(0, 0, [(r, -0.42), (r + 0.12, -0.42), (r + 0.12, -0.32), (r + 0.02, -0.3), (r * 1.22, -0.1), (r * 1.22, 0.1), (r + 0.02, 0.3), (r + 0.12, 0.32), (r + 0.12, 0.42), (r, 0.42)], segm(r, blad=0.016), 'rama', b=0, dokladnie=True)
    h = r * 1.2 + 0.55
    S.rura([p + t * r, p + t * h], 0.07, mat='metal', mn=8)
    with uklad(S, p + t * h, os=t):
        R = 0.16 + r * 0.45
        S.rura([(R * math.cos(k * 24 * RAD), R * math.sin(k * 24 * RAD), 0) for k in range(16)], 0.024, mat='zloto', blad=0.03, mn=5)
        for k in range(3):
            S.rura([(-R * math.cos(k * 60 * RAD), -R * math.sin(k * 60 * RAD), 0), (R * math.cos(k * 60 * RAD), R * math.sin(k * 60 * RAD), 0)], 0.016, mat='zloto', mn=5)
        S.obrot(0, 0, [(0.05, -0.05), (0.05, 0.05), (0, 0.05)], 8, 'rama', b=0, dokladnie=True)


def izolator(S, x, y, z0, z1, r, klosze=5, n=12, mat='szklo', rdzen=0.5):
    """Izolator z kloszami; klosze gładkie, cieniowane jak ceramika."""
    h, P = (z1 - z0) / klosze, []
    for k in range(klosze):
        z = z0 + k * h
        P += [(r * rdzen, z), (r, z + h * 0.42)]
    P.append((r * rdzen, z1))
    S.obrot(x, y, P, n, mat, b=0, kat=20, metry='tor', dokladnie=True)


def schody_spiralne(S, cx, cy, r, z0, z1, a0, zn=1, szer=0.85, mat='rama', podest=28):
    """Schody dookoła zbiornika: stopnie z kratki, policzek, poręcz i podest na górze (`podest` — jego kąt)."""
    ile = max(3, round((z1 - z0) / 0.2))
    da = zn * 0.27 / (r + szer / 2) / RAD
    P = lambda ro, a, z: Vector((cx + ro * math.cos(a * RAD), cy + ro * math.sin(a * RAD), z))
    for k in range(ile):
        a, z = a0 + da * k, z0 + (z1 - z0) * (k + 1) / ile
        q = [P(r + 0.04, a, z), P(r + szer, a, z), P(r + szer, a + da * 1.12, z), P(r + 0.04, a + da * 1.12, z)]
        S.grupa()
        S.f(q, mat, nor=(0, 0, 1))
        S.f([v - Vector((0, 0, 0.05)) for v in q], mat, nor=(0, 0, -1))
        t = Vector((math.sin(a * RAD), -math.cos(a * RAD), 0)) * zn
        S.f([q[0], q[1], q[1] - Vector((0, 0, 0.05)), q[0] - Vector((0, 0, 0.05))], mat, nor=t.to_tuple())
    ak = a0 + da * ile
    kr = max(8, ile // 3)
    L = [P(r + szer, a0 + da * ile * k / kr, z0 + (z1 - z0) * k / kr) for k in range(kr + 1)] + [P(r + szer, ak + zn * podest * k / 4, z1) for k in range(1, 5)]
    for zn2 in (1, -1):                                       # policzek zewnętrzny
        S.grupa()
        for k in range(len(L) - 1):
            n0, n1 = [(v - Vector((cx, cy, v.z))).normalized() * zn2 for v in (L[k], L[k + 1])]
            d = 0.02 if zn2 > 0 else 0.0
            u = Vector((0, 0, 0.16))
            S.f([L[k] - u + n0 * d, L[k + 1] - u + n1 * d, L[k + 1] + u * 0.6 + n1 * d, L[k] + u * 0.6 + n0 * d], mat, nor=[n0, n1, n1, n0])
    os_ = Vector((cx, cy, 0))
    balustrada(S, [v - (v - os_ - Vector((0, 0, v.z))).normalized() * 0.05 for v in L], 1.05, mat, co=1.7, cokol=False)
    # podest
    S.grupa()
    for k in range(4):
        a, b = ak + zn * podest * k / 4, ak + zn * podest * (k + 1) / 4
        for dz, nn in ((0, 1), (-0.06, -1)):
            S.f([P(r, a, z1 + dz), P(r + szer, a, z1 + dz), P(r + szer, b, z1 + dz), P(r, b, z1 + dz)], mat, nor=(0, 0, nn))
    for k in range(0, 5, 2):                                  # wsporniki podestu
        a = ak + zn * podest * k / 4
        S.belka(P(r, a, z1 - 0.9), P(r + szer * 0.9, a, z1 - 0.08), 0.07, 0.07, mat)


def po_sciezce(S, sc, przekroj, mat, b=0.02, maty=None, konce=None, zamk=False):
    """Przekrój [(a, b)] (a — w bok, b — od powierzchni) prowadzony po ścieżce [(punkt, bok, na zewnątrz)]; ścieżka gładka, normalne wspólne."""
    S.grupa()
    tor = tor_lamanej(przekroj, b, zamk)
    R, s = [], 0.0
    for i, (p, u, v) in enumerate(sc):
        p, u, v = Vector(p), Vector(u).normalized(), Vector(v).normalized()
        if i:
            s += (p - pp).length
        pp = p
        R.append(([p + u * w.p.x + v * w.p.y for w in tor], [u * w.n.x + v * w.n.y for w in tor], s))
    ids = {id(w): i for i, w in enumerate(tor)}
    for (P0, N0, s0), (P1, N1, s1) in zip(R, R[1:]):
        for A, B, ua, ub in tor.pary():
            i, j = ids[id(A)], ids[id(B)]
            S.f([P0[i], P0[j], P1[j], P1[i]], maty.get(A.kr, mat) if maty else mat, nor=[N0[i], N0[j], N1[j], N1[i]], metry=[(ua, s0), (ub, s0), (ub, s1), (ua, s1)])
    if konce:
        for (P0, _, _), (P1, _, _) in ((R[0], R[1]), (R[-1], R[-2])):
            S.f(P0, konce, nor=(P0[0] - P1[0]).normalized())


# ------------------------------------------------------------------------------------------------ na łukach
def tafla_luk(S, r, a0, a1, z0, z1, n, mat, cx=0.0, cy=0.0):
    """Jedna gięta tafla (UV 0…1 przez wszystkie pola, więc materiał widzi jedno okno): kąty w stopniach, normalna na zewnątrz."""
    S.grupa()
    A = [(a0 + (a1 - a0) * k / n) * RAD for k in range(n + 1)]
    for k in range(n):
        a, b = A[k], A[k + 1]
        na, nb = (math.cos(a), math.sin(a), 0), (math.cos(b), math.sin(b), 0)
        S.f([(cx + r * na[0], cy + r * na[1], z0), (cx + r * nb[0], cy + r * nb[1], z0), (cx + r * nb[0], cy + r * nb[1], z1), (cx + r * na[0], cy + r * na[1], z1)], mat,
            uv=[(k / n, 0), ((k + 1) / n, 0), ((k + 1) / n, 1), (k / n, 1)], nor=[na, nb, nb, na], metry=[(r * a, z0), (r * b, z0), (r * b, z1), (r * a, z1)])


def slupek_luk(S, a, r0, r1, szer, z0, z1, mat='rama', b=0.02, gora=False):
    """Słupek między taflami na łuku: trzy ściany, dwie fazy, czoło na zewnątrz."""
    with uklad(S, (0, 0, 0), kat=a):
        S.box(r0, r1, -szer / 2, szer / 2, z0, z1, mat, bez='W' + ('' if gora else 'G'), b=b)


def zaokr_naroza(poly, R):
    """Obrys CCW z naroży zaokrąglonych promieniem: R — {nr wierzchołka: promień}."""
    n, W = len(poly), []
    for i in range(n):
        p = Vector(poly[i])
        if not R.get(i):
            W.append(p)
            continue
        a, b = (Vector(poly[i - 1]) - p).normalized(), (Vector(poly[(i + 1) % n]) - p).normalized()
        pol = math.acos(max(-1, min(1, a.dot(b)))) / 2
        r = R[i]
        s = p + (a + b).normalized() * (r / math.sin(pol))
        q0, q1 = p + a * (r / math.tan(pol)) - s, p + b * (r / math.tan(pol)) - s
        kat = q0.angle_signed(q1, 0)                        # dodatni zgodnie z ruchem wskazówek
        m = segm(r, abs(kat) / RAD)
        a0 = math.atan2(q0.y, q0.x)
        W += [s + Vector((math.cos(a0 - kat * k / m), math.sin(a0 - kat * k / m))) * r for k in range(m + 1)]
    return [(q.x, q.y) for q in W]


def kolo(r, n=None, z=0.0, a0=0.0, a1=360.0, blad=0.012):
    """Punkty okręgu (zamkniętego powtórzeniem pierwszego) albo łuku, dla poręczy i rur obwodowych."""
    n = n or segm(r, a1 - a0, blad)
    return [(r * math.cos((a0 + (a1 - a0) * k / n) * RAD), r * math.sin((a0 + (a1 - a0) * k / n) * RAD), z) for k in range(n + 1)]


def lina(S, P, r, mat, skok=1.1, zyly=3, n=9, blad=9.0):
    """Sznur pleciony z żył: przekrój o `zyly` garbach obraca się co `skok` metrów. `P` — oś sznura, `blad` — gęstość pierścieni [na skok]."""
    P = [Vector(p) for p in P]
    d = [(b - a).length for a, b in zip(P, P[1:])]
    L, S_ = sum(d), [0.0]
    for q in d:
        S_.append(S_[-1] + q)
    m = max(2, math.ceil(L / skok * blad))

    def os_(s):
        i = max(k for k in range(len(d)) if S_[k] <= s + 1e-9)
        return P[i].lerp(P[i + 1], min(1, (s - S_[i]) / max(d[i], 1e-9)))
    Q = [os_(L * k / m) for k in range(m + 1)]
    S.grupa()
    u, R = None, []
    for k, q in enumerate(Q):
        t = (Q[min(k + 1, m)] - Q[max(k - 1, 0)]).normalized()
        u = (Vector((0, 0, 1)).cross(t) if abs(t.z) < 0.95 else Vector((1, 0, 0))) if u is None else u - t * u.dot(t)
        u.normalize()
        v, f, W, N = t.cross(u), 2 * math.pi * L * k / m / skok / zyly, [], []
        for j in range(n):
            a = 2 * math.pi * j / n
            g = math.cos(zyly * (a - f))
            ro = r * (0.86 + 0.14 * g)
            e, b = u * math.cos(a) + v * math.sin(a), v * math.cos(a) - u * math.sin(a)
            W.append(q + e * ro)
            N.append((e + b * (0.42 * math.sin(zyly * (a - f)))).normalized())
        R.append((W, N, L * k / m))
    for (A, NA, sa), (C, NC, sc) in zip(R, R[1:]):
        for j in range(n):
            i = (j + 1) % n
            S.f([A[j], A[i], C[i], C[j]], mat, nor=[NA[j], NA[i], NC[i], NC[j]], metry=[(j / n, sa), ((j + 1) / n, sa), ((j + 1) / n, sc), (j / n, sc)])


def fredzle(S, z0, z1, r0, r1, mat, ile=24, grub=0.075):
    """Frędzle chwostu: osobne nitki od opaski (z0, promień r0) do nierównego brzegu (z1, r1); w środku ciemny trzon, żeby nie prześwitywały."""
    los = lambda k: math.fmod(abs(math.sin((k + 0.37) * 91.17) * 43758.5453), 1.0)
    for rz, (sk, ob) in enumerate(((1.0, 0.0), (0.72, 0.5))):
        for k in range(ile if rz == 0 else ile * 2 // 3):
            a = 2 * math.pi * (k + ob) / (ile if rz == 0 else ile * 2 // 3) + 0.08 * los(k + 40 * rz)
            c, s = math.cos(a), math.sin(a)
            e = z1 + 0.28 * los(k + 11 + 50 * rz)
            pr = lambda t: sk * (r0 + (r1 - r0) * t ** 1.4 + 0.06 * math.sin(t * math.pi) * (los(k + 70) - 0.3))
            S.rura([(pr(t) * c, pr(t) * s, z0 + (e - z0) * t) for t in (0, 0.2, 0.45, 0.72, 1)], grub * (1.1 - 0.25 * los(k + 90)), mat=mat, blad=0.03, mn=5, kap1=True)
    S.obrot(0, 0, [(r0 * 0.55, z0), (r1 * 0.55, z1 + 0.6), (0, z1 + 0.6)][::-1], 10, 'rama', b=0, dokladnie=True)
