# -*- coding: utf-8 -*-
# BIURA TERRA NOVY, poziom 3: Soczewka, Pętla i Wiązka (113–157 m) na wspólnym cokole 14 m. Cokół zajmuje całą szerokość działki,
# więc cokoły sąsiadów łączą się w jedną pierzeję przy ulicy, a na nich ciągnie się park. Wieże mają ogrody wcięte w elewację i
# szczyty, które z góry widać jako ogród, lądowisko albo basen, nie jako goły dach.
from modele2 import *          # noqa: F401,F403
from modele2 import hol, pas_ulicy
from pietra import Wysoki, SALA_JASNA, SALA_CIEMNA
from modele import lamana
from skorupa import soczewka, obroc

HC = (5.8, 4.2, 4.2); ZC = .14 + sum(HC)          # cokół: piętra i wysokość dachu


def cokol(b, portal=True):
    """Cokół na całą działkę: szklany parter i dwa piętra w białych pasach; boki to ściany wspólne z sąsiadem. Zwraca wysokość dachu."""
    S, los = b.S, b.los; b.dzialka(51.7, 51.7); X, Y = 25.85, 22.6; n = 7 if b.dal else 14; xs = [-X + 2 * X * i / n for i in range(n + 1)]; P = [(x, -Y) for x in xs] + [(x, Y) for x in xs[::-1]]; Q = [(x, -Y + 5.2) for x in xs] + [(x, Y - 5.2) for x in xs[::-1]]
    wol = lambda k, x, y: abs(x) > X - .05 or (portal and y < 0 and abs(x) < 7.4 and k < 2); b.pietra(P, .14, HC, pas_h=.45, bialy=True, wysuw=0.0, wnetrze=Q, wolne=wol, sal=2, klucz='cokol', zloto=(1,), noc=[[True] * 14, [i % 5 != 1 for i in range(14)], [i % 3 != 2 for i in range(14)]])
    for y, s in ((-Y, -1), (Y, 1)):          # wysunięte białe pasy stropów, ciągłe z sąsiednim cokołem
        for z in (.14 + HC[0], .14 + HC[0] + HC[1]): S.prost(-X, X, min(y, y + s * .8), max(y, y + s * .8), z - .02, z + .42, 'okladzina', bez='lp' + ('f' if s > 0 else 't'), barwa=BIELA)
        S.prost(-X, X, min(y, y + s * .9), max(y, y + s * .9), ZC, ZC + .9, 'okladzina', bez='lpd' + ('f' if s > 0 else 't'), barwa=BIELA); (S.pf if s < 0 else S.pt)(-X, X, ZC + .36, ZC + .54, y + s * .93, 'zloto')
    for s in (-1, 1): b.plat(((s * X, -Y, .14), (s * X, Y, .14), (s * X, Y, ZC + .9), (s * X, -Y, ZC + .9)), 'okladzina', (s, 0, 0), barwa=BIELA); S.prost(*sorted((s * X, s * (X - .32))), -Y, Y, ZC, ZC + .9, 'okladzina', bez='d' + ('p' if s > 0 else 'l'), barwa=BIELA); [b.okna(s * X, y - 2.6, y + 2.6, z, z + 2.2, s > 0) for y in (-14, -5, 5, 14) for z in (7.0, 11.2)]
    S.pg(-X, X, -Y, Y, ZC, 'dach', barwa=(1.32, 1.28, 1.18))
    if portal:
        h = .14 + HC[0] + HC[1]; hol(b, -7.3, 7.3, -Y + 1.2, -Y + 9.0, .2, h - .4, los.pod('hol'), 2, tyl=False); b.szyby(-7.3, 7.3, .16, h - .4, -Y + 1.2, krok=4.9); b.f(((-7.4, -Y, h - .02), (7.4, -Y, h - .02), (7.4, -Y + 1.2, h - .02), (-7.4, -Y + 1.2, h - .02)), CIEPLE, na=DOL, moc=.16, dzien=.4)
        wstega(S, lamana([(-8.2, .14), (-8.2, h + .8), (8.2, h + .8), (8.2, .14)], [0, 4.5, 4.5, 0], 2 if b.dal else 7), -Y - 2.0, -Y + .6, .9); b.wejscie(0, -Y + 1.2, 6.0, 3.9, 3.4); b.lampa(0, -Y - .4, h - 1.0, 9.0, 2.0, 1)
        for s in (-1, 1): b.f(((s * 7.35, -Y - .1, .2), (s * 7.35, -Y + 9, .2), (s * 7.35, -Y + 9, h - .4), (s * 7.35, -Y - .1, h - .4)), miesz(BIEL, MORSKI, .2), na=(-s, 0, 0))
    l = los.pod('ot')
    for p, q in ((-25.3, -9.6), (9.6, 25.3)):
        w = (q - p) / 2
        for i in range(2): c = p + w * (i + .5); b.rabata(c - w * .5 + .3, c + w * .5 - 1.9, -25.3, -24.0, l.pod('r', p, i), 0, kwiat=(KORAL, None, (.8, .74, .62), ROZ)); b.lawka(c + w * .5 - .9, -24.6, PI / 2, 1.3); b.kinkiet(c + w * .5 - .1, -25.5, .14, .95)
    for i in range(5): c = -20.7 + 10.35 * i; b.rabata(c - 3.9, c + 3.9, 24.0, 25.3, l.pod('t', i), 0, kwiat=(None, MIOD, None, ROZ)); b.lawka(c + 5.1, 24.6, PI / 2, 1.3) if i < 4 else None
    return ZC


def ogrod_elewacji(b, P, Q, i0, ile, z0, z1, los, pieter, drzew=None, hp=3.9):
    """Ogród wcięty w elewację o dowolnym obrysie: boki i0…i0+ile obrysu P zastępuje taras z drzewami sięgający do obrysu Q."""
    n = len(P); I = [(i0 + q) % n for q in range(ile + 1)]; A, B = [P[i] for i in I], [Q[i] for i in I]; le = lambda p, q, t: (p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t); L = lambda t: [le(p, q, t) for p, q in zip(A, B)]
    for q in range(ile):
        b.pas_stropu(A[q], A[q + 1], A[q], A[q + 1], z0 - .45, z0 + .02, True, 0.0, False); b.f(((*A[q], z0), (*A[q + 1], z0), (*B[q + 1], z0), (*B[q], z0)), DESKA if q % 2 else DESKA2, na=GORA); b.f(((*A[q], z1), (*A[q + 1], z1), (*B[q + 1], z1), (*B[q], z1)), BIEL, na=DOL)
        nn = (B[q + 1][1] - B[q][1], B[q][0] - B[q + 1][0]); l_ = math.hypot(*nn) or 1; nn = (nn[0] / l_, nn[1] / l_)
        for k in range(pieter): za = z0 + hp * k; b.szyba(((*B[q], za), (*B[q + 1], za), (*B[q + 1], za + hp - .45), (*B[q], za + hp - .45)), math.dist(B[q], B[q + 1]), hp - .45, 2); cc = lambda p: (p[0] - nn[0] * 2.2, p[1] - nn[1] * 2.2); b.pole_sali(B[q], B[q + 1], cc(B[q]), cc(B[q + 1]), za, za + hp - .48, True, los.pod('s', q, k), WYKLAD, meble=k == 0); (None if k == 0 else b.f(((*B[q], za - .45), (*B[q + 1], za - .45), (*B[q + 1], za), (*B[q], za)), BIEL, na=(nn[0], nn[1], 0)))
    for p, q, s in ((A[0], B[0], 1), (A[-1], B[-1], -1)): t = le(A[0], A[-1], .5); b.f(((*p, z0), (*q, z0), (*q, z1), (*p, z1)), miesz(BIEL, MORSKI, .12), na=(t[0] - p[0], t[1] - p[1], 0)); u = (t[0] - p[0], t[1] - p[1]); o = math.hypot(*u) or 1; u = (-u[0] / o * .07, -u[1] / o * .07); b.f(((p[0] + u[0], p[1] + u[1], z0), (q[0] + u[0], q[1] + u[1], z0), (q[0] + u[0], q[1] + u[1], z1), (p[0] + u[0], p[1] + u[1], z1)), SCIANA, na=(u[0], u[1], 0), moc=.02)          # druga strona ściany, od sąsiedniej sali
    G = L(.30) + L(.84)[::-1]; b.trawnik(G, z0, .38); S_, sr = L(.57), max(1, drzew or ile)
    dl = [0.0]; [dl.append(dl[-1] + math.dist(p, q)) for p, q in zip(S_, S_[1:])]; na = lambda t: next(le(S_[i], S_[i + 1], (t * dl[-1] - dl[i]) / max(1e-6, dl[i + 1] - dl[i])) for i in range(len(S_) - 1) if t * dl[-1] <= dl[i + 1] + 1e-6)
    for i in range(sr): x, y = na((i + .5) / sr); b.drzewo(x, y, z0 + .3, min(z1 - z0 - .7, 7.5) * los.pod('h', i).u(.86, 1.0), min(2.0, dl[-1] / sr * .55), los.pod('d', i))
    m = 2 if b.dal else max(3, int(dl[-1] / 2.2)); K1, K2 = L(.38), L(.76)
    for i in range(m): t = (i + .5) / m; j = min(ile - 1, int(t * ile)); x, y = le((K1 if i % 2 else K2)[j], (K1 if i % 2 else K2)[j + 1], t * ile - j); b.krzew(x, y, z0 + .27, los.u(.45, .65), los.u(.5, .8), los.pod('k', i), lisci=8, kwiat=(KORAL, None, ROZ, MIOD)[i % 4])
    b.balustrada(L(.04), z0); W = L(.17); [b.osoba(*le(W[j], W[j + 1], los.u(.1, .9)), z0 + .02, los.u(0, TAU), los.pod('o', j)) for j in range(0, ile, 1 if ile < 5 else 2)]; b.girlanda(L(.2), z1 - .5, 1.6, .3, 1.5); x, y = na(.5); b.lampa(x, y, z1 - 1.0, 11.0, 2.0, 1)


def park_cokolu(b, los, pola, basen=None, wieza=None, ile=12):
    """Park na dachu cokołu: ogrody i tarasy w podanych prostokątach, basen z leżakami."""
    for i, (rodz, x0, x1, y0, y1, *r) in enumerate(pola): l = los.pod('park', i); (b.ogrod(x0, x1, y0, y1, ZC, l, *(r or (4, 5.4)))) if rodz == 'ogrod' else b.taras(x0, x1, y0, y1, ZC, l, *(r or (4, True)))
    if basen: basen_dachu(b, *basen, ZC, los.pod('basen'))
    if wieza: zaludnij(b, -25.0, 25.0, -21.7, 21.7, ZC, [q[1:5] for q in pola] + ([basen] if basen else []) + [wieza], los.pod('wypelnienie'), ile)


def zaludnij(b, x0, x1, y0, y1, z, zajete, los, ile=14, posadzka=True):
    """Puste miejsca dachu: donice z drzewem i ławką dookoła, świetliki, kwietniki i ludzie. `zajete` — prostokąty (x0, x1, y0, y1)
    albo funkcje (x, y, promień) → True, gdy koło wchodzi na coś, co już stoi."""
    def pelne(x, y, r):
        for q in zajete:
            if callable(q):
                if q(x, y, r): return True
            elif max(q[0] - x, x - q[1], 0) ** 2 + max(q[2] - y, y - q[3], 0) ** 2 < r * r: return True
        return False
    if posadzka and not b.dal:
        for i in range(1, int((x1 - x0) / 5.2)): x = x0 + (x1 - x0) * i / int((x1 - x0) / 5.2); b.S.pg(x - .07, x + .07, y0, y1, z + .03, 'nawierzchnia', barwa=(.72, .68, .60))
    st = []
    for i in range(ile * 14):
        l = los.pod('z', i); r = (2.0, 1.6, 1.3)[len(st) % 3]; x, y = l.u(x0 + r, x1 - r), l.u(y0 + r, y1 - r)
        if len(st) >= ile: break
        if pelne(x, y, r + .5) or any((x - a) ** 2 + (y - c) ** 2 < (r + q + 1.3) ** 2 for a, c, q in st): continue
        st.append((x, y, r)); n = 6 if b.dal else 14
        if r == 2.0:
            b.walec(x, y, 1.35, z, z + .62, n, BIEL, czapka=ZIEMIA); b.drzewo(x, y, z + .5, l.u(4.6, 5.6), 1.8, l.pod('d')); (b.obrecz(x, y, 1.45, 1.95, z + .46, n, DREWNO) if not b.dal else None); [b.osoba(x + 1.75 * math.cos(q), y + 1.75 * math.sin(q), z + .04, q, l.pod('o', e), siedzi=True) for e, q in enumerate((l.u(0, 3), l.u(3.2, 6)))]; b.kinkiet(x + 1.7, y - 1.7, z)
        elif r == 1.6: b.swietlik(x, y, z, 1.4)
        else:
            b.walec(x, y, 1.1, z, z + .5, n, BIEL, czapka=(.10, .225, .042)); [b.krzew(x + .5 * math.cos(TAU * e / 3 + 1), y + .5 * math.sin(TAU * e / 3 + 1), z + .45, .55, .7, l.pod('k', e), lisci=8, kwiat=(KORAL, MIOD, ROZ)[e]) for e in range(1 if b.dal else 3)]
        [b.osoba(x + (r + .8) * math.cos(q), y + (r + .8) * math.sin(q), z + .02, l.u(0, TAU), l.pod('p', e), idzie=True) for e, q in enumerate((l.u(0, TAU),)) if not pelne(x + (r + .8) * math.cos(q), y + (r + .8) * math.sin(q), .3)]


def basen_dachu(b, x0, x1, y0, y1, z, los):
    """Podświetlony basen w deskach z leżakami i parasolami."""
    b.deski(x0, x1, y0, y1, z + .03); g = min(1.5, (y1 - y0) * .22); P = prostokat(x0 + 1.2, x1 - 1.2, y0 + g, y1 - g, 0 if b.dal else 1.0, 3); O = odsuniety(P, .35); n = len(P)
    for i in range(n): j = (i + 1) % n; b.f(((*O[i], z + .22), (*O[j], z + .22), (*P[j], z + .22), (*P[i], z + .22)), BIEL, na=GORA); b.scianka(O[i], O[j], z, z + .22, BIEL)
    b.f([(*p, z + .16) for p in P], (.04, .44, .50), na=GORA, moc=.22, dzien=.4, z=1.0); b.lampa((x0 + x1) / 2, (y0 + y1) / 2, z + 1.2, 6.0, 2.0, 1); m = max(2, int((x1 - x0) / 3.2))
    for i in range(0 if b.dal else m):
        x = x0 + (x1 - x0) * (i + .5) / m; b.prost(x - .32, x + .32, y0 + .15, y0 + g - .35, z + .1, z + .34, (BIEL, KORAL, MORSKI)[i % 3]); (b.osoba(x, y0 + .6, z + .02, PI / 2, los.pod('l', i), siedzi=True) if los.szansa(.6) else None)
    b.balustrada([(x0, y0), (x1, y0), (x1, y1), (x0, y1)], z + .03, True)


# ================================================================ 8. SOCZEWKA
def bryla_soczewki(b, los, z, pieter, ogrody, lustro=1, dl=42.0, sz=21.0, os_=1.6, m=14, spad=20.0, ST=6, zapas=1, gest=None, klucz='wieza', ostrze=4.5):
    """Wieża o rzucie soczewki (dłuższa oś x, środek na y = os_). Szczyt ścięty na skos: pod szklanym dachem schodzi tarasami ogród."""
    S = b.S; m = m // 2 if b.dal else m; hp = 3.9; A_, B_ = dl / 2, sz / 2; P = obroc(soczewka(dl, sz, m), 0, 0, os_); Q = obroc(soczewka(dl - 8.5, sz - 9.0, m), 0, 0, os_); n = len(P); H = z + pieter * hp; sg = lustro; g = lambda x, y: H - (sg * x + A_) / dl * spad; K0 = pieter - ST - zapas
    xs = [-A_ + dl * j / ST for j in range(ST + 1)]; stopien = lambda x: ST - 1 - max(0, min(ST - 1, int((sg * x + A_) / dl * ST))); og = [] if b.dal else [(k, h, i, w) for k, h, i, w in ogrody]
    if b.dal: og = [(k, h, i // 2, max(1, w // 2)) for k, h, i, w in ogrody]
    wciete = lambda k, x, y: any(a <= k < a + h and any(math.dist(((P[(i + q) % n][0] + P[(i + q + 1) % n][0]) / 2, (P[(i + q) % n][1] + P[(i + q + 1) % n][1]) / 2), (x, y)) < .05 for q in range(w)) for a, h, i, w in og)
    gest = gest or (lambda k: .85 if k < 6 or k > pieter - 12 else .45)          # nisko widać z ulicy, wysoko z góry
    b.pietra(P, z, [hp] * pieter, pas_h=.42, wnetrze=Q, sal=3, klucz=klucz, wolne=lambda k, x, y: k >= K0 + stopien(x) or wciete(k, x, y), gest=gest); b.zebra(P, z + .2, H, 1, .42, .2, gora=lambda x, y: g(x, y))
    for i, (k, h, i0, w) in enumerate(og): ogrod_elewacji(b, P, Q, i0, w, z + k * hp + .45, z + (k + h) * hp, los.pod('og', i), h, drzew=max(2, w - 1))
    # szczyt: skóra ze szkła, skośny dach i ogród schodzący tarasami
    R_ = (A_ * A_ + B_ * B_) / sz; pol = lambda x: max(.05, math.sqrt(max(0, R_ * R_ - x * x)) - (R_ - B_)); d_ = los.pod('szczyt')
    for i in range(n):
        a, c = P[i], P[(i + 1) % n]; mx = (a[0] + c[0]) / 2; zt = z + (K0 + stopien(mx)) * hp; ta, tc = g(*a), g(*c); N = 1 if b.dal else 2
        for q in range(N): za, zb = [zt + ((ta if e == 0 else tc) - zt) * q / N for e in (0, 1)], [zt + ((ta if e == 0 else tc) - zt) * (q + 1) / N for e in (0, 1)]; b.szyba(((*a, za[0]), (*c, za[1]), (*c, zb[1]), (*a, zb[0])), math.dist(a, c), max(1.0, ((zb[0] - za[0]) + (zb[1] - za[1])) / 2), 2)
        b.pas_stropu(a, c, a, c, zt, zt + .42, True, 0.0, False)
    for i in range(m): a, c, e, f_ = P[i], P[i + 1], P[(n - i - 1) % n], P[(n - i) % n]; b.szyba(((*a, g(*a)), (*c, g(*c)), (*e, g(*e)), (*f_, g(*f_))), math.dist(a, c), max(1.0, math.dist(c, e)), 1)
    for j in range(ST):          # tarasy ogrodu pod szkłem
        x0, x1 = (xs[j], xs[j + 1]) if sg > 0 else (-xs[j + 1], -xs[j]); q = ST - 1 - j; zt = z + (K0 + q) * hp + .42; A = [(x0, os_ - pol(x0)), (x1, os_ - pol(x1)), (x1, os_ + pol(x1)), (x0, os_ + pol(x0))]; xm = (x0 + x1) / 2; A = [A[0], (xm, os_ - pol(xm)), A[1], A[2], (xm, os_ + pol(xm)), A[3]]; l = d_.pod(j); b.f([(*p, zt) for p in A], DESKA if j % 2 else LASTRYKO, na=GORA, moc=.085, dzien=.6); w = min(pol(x0), pol(x1)) - .9
        if w > 1.2: b.trawnik([(x0 + .8, os_ - w), (x1 - .8, os_ - w), (x1 - .8, os_ + w), (x0 + .8, os_ + w)] if not b.dal else [(x0 + .8, os_ - w), (x1 - .8, os_ - w), (x1 - .8, os_ + w), (x0 + .8, os_ + w)], zt, .35); [b.drzewo(xm + l.u(-1.2, 1.2), os_ + w * (.55 if e else -.55), zt + .25, min(5.6, g(xm, 0) - zt - 1.2), min(2.0, w * .5), l.pod('d', e)) for e in range(2 if w > 3 else 1)]; [b.krzew(l.u(x0 + 1.4, x1 - 1.4), os_ + l.u(-w + .7, w - .7), zt + .22, .55, .65, l.pod('k', e), lisci=8, kwiat=(KORAL, ROZ, MIOD, None)[e % 4]) for e in range(1 if b.dal else 4)]
        [b.osoba(l.u(x0 + .4, x1 - .4), os_ + (pol(xm) - .5) * l.wybor((-1, 1)) * l.u(.8, .98), zt + .02, l.u(0, TAU), l.pod('o', e)) for e in range(3 if w > 1.2 else 0)]; b.lampa(xm, os_, min(g(xm, 0) - 1.0, zt + 6), 9.0, 2.0, 1); (None if b.dal else [b.kula(xm + l.u(-1.5, 1.5), os_ + l.u(-.6, .6) * max(1, w), g(xm, 0) - 1.4 - l.u(0, 1.2), .30, JASNE, .42, 4) for _ in range(2)])
        for s in (-1, 1):          # ściana rdzenia pod tarasem: zamyka szparę tam, gdzie próg wypada w środku pola fasady
            Y_ = [(x, os_ + s * max(.3, pol(x) - 4.3)) for x in (x0, xm, x1)]
            for p, q in zip(Y_, Y_[1:]): b.f(((*p, zt - hp - .4), (*q, zt - hp - .4), (*q, zt - .03), (*p, zt - .03)), SCIANA, na=(0, s, 0), moc=.03, dzien=.7)
        if j < ST - 1:          # próg między tarasami: szyba i sala, licem w dół skosu
            xb = xs[j + 1] * sg; w2 = pol(xb) - .1; zl = zt - hp; p, r = ((xb, os_ - w2), (xb, os_ + w2)) if sg > 0 else ((xb, os_ + w2), (xb, os_ - w2)); N = max(1, int(w2 / 3)) if not b.dal else 1
            for e in range(N): u, v = (xb, p[1] + (r[1] - p[1]) * e / N), (xb, p[1] + (r[1] - p[1]) * (e + 1) / N); b.szyba(((*u, zl), (*v, zl), (*v, zt - .4), (*u, zt - .4)), math.dist(u, v), hp - .4, 2); b.pole_sali(u, v, (xb - sg * 2.0, u[1]), (xb - sg * 2.0, v[1]), zl, zt - .42, True, l.pod('p', e), WYKLAD, meble=False)
            b.f(((xb - sg * 2.07, os_ - w2, zl), (xb - sg * 2.07, os_ + w2, zl), (xb - sg * 2.07, os_ + w2, zt - .42), (xb - sg * 2.07, os_ - w2, zt - .42)), SCIANA, na=(-sg, 0, 0), moc=.03, dzien=.7)          # druga strona ściany progu, od sal
            b.plat(((xb, os_ - w2, zt - .42), (xb, os_ + w2, zt - .42), (xb, os_ + w2, zt + .04), (xb, os_ - w2, zt + .04)), 'okladzina', (sg, 0, 0), barwa=BIELA)
    O, I = odsuniety(P, .5), odsuniety(P, -.35)          # biała krawędź skosu
    for i in range(n):
        j = (i + 1) % n; za, zb = g(*P[i]), g(*P[j]); S.wielokat(((*O[i], za - 1.1), (*O[j], zb - 1.1), (*O[j], zb + .35), (*O[i], za + .35)), 'okladzina', barwa=BIELA); S.wielokat(((*O[i], za + .35), (*O[j], zb + .35), (*I[j], zb + .35), (*I[i], za + .35)), 'okladzina', barwa=BIELA); S.wielokat(((*I[j], zb), (*I[i], za), (*I[i], za + .35), (*I[j], zb + .35)), 'okladzina', barwa=BIELA); S.wielokat(((*O[j], zb - 1.1), (*O[i], za - 1.1), (*P[i], za - 1.1), (*P[j], zb - 1.1)), 'okladzina', barwa=BIELA)
        if not b.dal: E = odsuniety(P, .53); S.wielokat(((*E[i], za - .52), (*E[j], zb - .52), (*E[j], zb - .26), (*E[i], za - .26)), 'zloto')
    for s in (-1, 1):          # białe ostrza na końcach soczewki
        x = s * A_; zt = g(x, 0) + ostrze; S.prost(min(x - s * 1.2, x + s * 1.3), max(x - s * 1.2, x + s * 1.3), os_ - .9, os_ + .9, z, zt, 'okladzina', barwa=BIELA); S.prost(x + s * 1.3 - .05, x + s * 1.3 + .05, os_ - .25, os_ + .25, z, zt, 'zloto'); b.prost(x - .25, x + .25, os_ - .25, os_ + .25, zt, zt + .6, (.75, .92, 1.0), moc=.5, dzien=.2)


def soczewka_wieza(b, pieter=31, ogrody=((7, 3, 2, 5), (15, 3, 17, 5), (21, 2, 7, 4)), lustro=1):
    los = b.los; z = cokol(b); bryla_soczewki(b, los, z, pieter, ogrody, lustro)
    park_cokolu(b, los, (('ogrod', -24.8, 2.5, -21.6, -11.4, 5, 5.4), ('taras', 4.0, 24.8, -21.4, -12.2, 5, False), ('ogrod', -8.0, 24.8, 14.2, 21.6, 4, 5.2), ('taras', -24.8, -9.4, 14.4, 21.6, 3, True)), wieza=lambda x, y, r: (x / (21 + r + 1)) ** 2 + ((y - 1.6) / (10.5 + r + .6)) ** 2 < 1)


# ================================================================ 9. PĘTLA
def petla(b, pieter=24, dach='ladowisko', ogrody=((8, 3, 0, -1), (15, 3, 1, -1), (11, 3, 1, 1))):
    """Dach cokołu podnosi się i obiega całą wieżę. Środkiem, od ziemi po szczyt, idzie zielona szczelina z windami."""
    S, los = b.S, b.los; z = cokol(b); hp = 3.9; hs = [hp] * pieter; g = 1.4; H = z + pieter * hp + g; X = 15.6; r = 8.5; Y0, Y1 = -7.6, 11.4; yg, yt = -6.2, 10.0; xi = X - g; xs_ = 2.6
    wstega(S, lamana([(-25.85, z + 1.4), (-X, z + 1.4), (-X, H), (X, H), (X, z + 1.4), (25.85, z + 1.4)], [0, 6.0, r, r, 6.0, 0], 3 if b.dal else 10), Y0, Y1, g)
    ri = r - g + .4; cz = H - r; szczyt = lambda x, y: cz + math.sqrt(max(0.0, ri ** 2 - max(0.0, abs(x) - (X - r)) ** 2)) if abs(x) > X - r else H - g + .02; kon = [-xi, -xi + .7, -xi + 1.8, -xi + 3.4] if not b.dal else [-xi, -xi + 2.4]; gest = lambda k: 1.0 if k < 12 else .75
    for c, (x0, x1) in enumerate(((-xi, -xs_), (xs_, xi))):          # dwa skrzydła wieży
        srod = [x0 + (x1 - x0) * i / (2 if b.dal else 3) for i in range((2 if b.dal else 3) + 1)]; xs = sorted({round(v, 3) for v in srod + [v if c == 0 else -v for v in kon]}); xs = [v for i, v in enumerate(xs) if i == 0 or v - xs[i - 1] > .3 or v in (round(x0, 3), round(x1, 3))]
        P = [(x, yg) for x in xs] + [(x, yt) for x in xs[::-1]]; Q = [(x, yg + 4.8) for x in xs] + [(x, yt - 4.8) for x in xs[::-1]]; m = len(xs); og = [(k, h, s) for k, h, sk, s in ogrody if sk == c]
        b.pietra(P, z, hs, pas_h=.42, wnetrze=Q, sal=3, klucz='s%d' % c, scinek=szczyt, gest=gest, wolne=lambda k, x, y: abs(abs(x) - xs_) < .02 or abs(abs(x) - xi) < .02 or any(a <= k < a + h and y * s > 0 for a, h, s in og))
        for i in range(1, 6 if not b.dal else 3):          # białe żebra dzielą szkło na równe pola
            xr = x0 + (x1 - x0) * i / (6 if not b.dal else 3); zr = szczyt(xr, 0) - .1
            for yy, sg in ((yg, -1), (yt, 1)):
                u, v = sorted((yy, yy + sg * .5)); S.prost(xr - .1, xr + .1, u, v, z, zr, 'okladzina', bez='gd' + ('t' if sg < 0 else 'f') if not b.dal else 'gdlp' + ('t' if sg < 0 else 'f'), barwa=BIELA)
        for q, (k, h, s) in enumerate(og): i0 = 0 if s < 0 else m; ogrod_elewacji(b, P, Q, i0, m - 1, z + k * hp + .45, z + (k + h) * hp, los.pod('og', c, q), h, drzew=3)
        for x, d in ((xs_ if c else -xs_, -1 if c else 1),):          # ściany szczeliny: szkło i sale na każdym piętrze
            for k in range(pieter):
                za, zb = z + k * hp, z + (k + 1) * hp; l = los.pod('sz', c, k); p, q_ = ((x, yt - 1.2), (x, yg + 1.2)) if d < 0 else ((x, yg + 1.2), (x, yt - 1.2)); b.f(((*p, za), (*q_, za), (*q_, za + .42), (*p, za + .42)), BIEL, na=(d, 0, 0), moc=.06, dzien=.7)
                if k % 2 == 0 or not b.dal: b.szyba(((*p, za + .42), (*q_, za + .42), (*q_, zb), (*p, zb)) if (q_[1] - p[1]) * d > 0 else ((*q_, za + .42), (*p, za + .42), (*p, zb), (*q_, zb)), 13.8, hp - .42, 6); u, v = (p, q_) if (q_[1] - p[1]) * d > 0 else (q_, p); b.pole_sali(u, v, (x - d * 2.2, u[1]), (x - d * 2.2, v[1]), za + .42, zb - .02, l.szansa(.75), l, WYKLAD, meble=False)
    zs = H - g; nr = 1; ls = los.pod('szcz')          # szczelina: posadzka, zielone ściany, windy, kładki, kule światła
    b.szyby(-xs_, xs_, z, zs, yg + .8, krok=5.2, slup=1.3); b.szyby(-xs_, xs_, z, zs, yt - .8, True, krok=5.2, slup=1.3); b.f(((-xs_, yg + .8, z + .05), (xs_, yg + .8, z + .05), (xs_, yt - .8, z + .05), (-xs_, yt - .8, z + .05)), LASTRYKO, na=GORA)
    b.zielona_sciana(-1.9, 1.9, yg + 4.8, z, zs - 5, ls.pod('zf'), -1); b.zielona_sciana(-1.9, 1.9, yt - 5.4, z, zs - 5, ls.pod('zt'), 1)
    for i in range(4): zk = z + (zs - z - 10) * ((i * .29 + .12) % 1.0); y = yg + 2.2 if i % 2 else yt - 2.6; b.prost(-1.0, 1.0, y - .6, y + .8, zk, zk + 2.5, JASNE, moc=.24, dzien=.6, bez='')
    for i in range(int(pieter / 3)): zk = z + hp * (3 * i + 2); [b.f(((-xs_, y - .8, zk), (xs_, y - .8, zk), (xs_, y + .8, zk), (-xs_, y + .8, zk)), JASNY, na=GORA, moc=.09, dzien=.6) for y in (yg + 3.4, yt - 4.0)]; b.osoba(ls.u(-1.4, 1.4), yg + 3.4, zk, ls.u(0, TAU), ls.pod('k', i)); (None if b.dal else b.kula(0, yg + 2.0, zk + 5, .34, JASNE, .45, 4))
    for i in range(int((zs - z) / 9)): b.lampa(0, yg + 1.6, z + 5 + 9 * i, 9.0, 2.0, nr); b.lampa(0, yt - 1.6, z + 5 + 9 * i, 9.0, 2.0, nr)
    for s in (-1, 1): S.prost(s * xs_ - .2, s * xs_ + .2, Y0 + .3, yg + .8, z, zs, 'okladzina', bez='dt', barwa=BIELA); (S.pf(s * xs_ - .06, s * xs_ + .06, z + 1, zs, Y0 + .28, 'zloto') if not b.dal else None); [b.okna(s * X, y - 1.5, y + 1.5, z + hp * k + 1.2, z + hp * k + 3.3, s > 0) for k in range(3, pieter - 3, 2 if b.dal else 1) for y in (-2.6, 1.9, 6.4)]
    if dach == 'ladowisko': b.ladowisko(0, 1.9, H, 8.2, los.pod('dl')); [b.donica(s * 8.6, y, H, los.pod('dd', s, y), 2.4, 1.0, PI / 2, .6, KORAL) for s in (-1, 1) for y in (-3.6, 7.4)]
    else: b.ogrod(-7.6, 7.6, Y0 + 1.0, Y1 - 1.0, H, los.pod('do'), 5, 5.2)
    park_cokolu(b, los, (('ogrod', -24.8, -4.0, -21.6, -9.6, 5, 5.6), ('ogrod', 6.0, 24.8, 13.4, 21.6, 4, 5.4), ('taras', -24.8, 4.0, 13.6, 21.6, 5, True)), basen=(-2.4, 24.8, -21.4, -10.2), wieza=(-25.85, 25.85, -8.4, 12.2), ile=6)


# ================================================================ 10. WIĄZKA
def wiazka(b, wieze=((-8.6, 6.0, 10.4, 36, 'ladowisko', ((9, 3, 9, 6), (24, 3, 14, 5))), (9.6, 5.2, 9.4, 29, 'ogrod', ((14, 3, 18, 5),)), (1.4, -8.4, 8.8, 21, 'basen', ((8, 3, 15, 5),)))):
    """Trzy okrągłe wieże zrośnięte bokami, każda innej wysokości i z innym dachem: lądowisko, ogród i basen."""
    S, los = b.S, b.los; z = cokol(b); hp = 3.9; n = 12 if b.dal else 24
    for w, (x, y, R, pieter, dach, ogrody) in enumerate(wieze):
        P = owal(x, y, R, R, n); Q = owal(x, y, R - 4.4, R - 4.4, n); inne = [(u, v, r, q) for i, (u, v, r, q, *_) in enumerate(wieze) if i != w]; l = los.pod('w', w); og = [(k, h, i // 2, max(1, c // 2)) if b.dal else (k, h, i, c) for k, h, i, c in ogrody]
        kat = lambda px, py: int(((math.atan2(py - y, px - x)) % TAU) / TAU * n) % n; w_innej = lambda k, px, py: any(math.hypot(px - u, py - v) < r - .15 and z + k * hp < z + q * hp - .1 for u, v, r, q in inne)
        wol = lambda k, px, py: w_innej(k, px, py) or any(a <= k < a + h and (kat(px, py) - i) % n < c for a, h, i, c in og); gest = lambda k: .66 if k < 8 else .38 if k < 18 else .26
        zt = b.pietra(P, z, [hp] * pieter, pas_h=.42, wnetrze=Q, sal=3, klucz='w%d' % w, wolne=wol, gest=gest); b.zebra([p for p in P], z + .2, zt + .4, 1, .45, .22)
        for q, (k, h, i, c) in enumerate(og): ogrod_elewacji(b, P, Q, i, c, z + k * hp + .45, z + (k + h) * hp, l.pod('og', q), h, drzew=max(2, c - 2))
        for q in range(9, pieter - 2, 9):          # białe obręcze co dziewięć pięter
            E = odsuniety(P, .7); zq = z + q * hp
            for i in range(n):
                j = (i + 1) % n; mx, my = (P[i][0] + P[j][0]) / 2, (P[i][1] + P[j][1]) / 2
                if w_innej(q, mx, my): continue
                S.wielokat(((*E[i], zq - .3), (*E[j], zq - .3), (*E[j], zq + .5), (*E[i], zq + .5)), 'okladzina', barwa=BIELA); S.wielokat(((*E[i], zq + .5), (*E[j], zq + .5), (*P[j], zq + .5), (*P[i], zq + .5)), 'okladzina', barwa=BIELA); S.wielokat(((*E[j], zq - .3), (*E[i], zq - .3), (*P[i], zq - .3), (*P[j], zq - .3)), 'okladzina', barwa=BIELA)
        b.attyka(odsuniety(P, .7), zt, 1.6, 1.0); d = l.pod('dach')
        if dach == 'ladowisko': b.ladowisko(x, y, zt + .5, R - 1.6, d)
        elif dach == 'ogrod':
            K = owal(x, y, R - .8, R - .8, 8 if b.dal else 18); b.trawnik(K, zt, .45); b.obrecz(x, y, R * .42, R * .60, zt + .40, 10 if b.dal else 22, LASTRYKO); [b.drzewo(x + (R * (.76 if i % 2 else .26)) * math.cos(TAU * i / 7), y + (R * (.76 if i % 2 else .26)) * math.sin(TAU * i / 7), zt + .35, d.u(4.4, 6.0), 1.8, d.pod('d', i)) for i in range(7)]; [b.krzew(x + R * .72 * math.cos(TAU * i / 9 + .3), y + R * .72 * math.sin(TAU * i / 9 + .3), zt + .32, .6, .7, d.pod('k', i), lisci=9, kwiat=(KORAL, None, ROZ, MIOD)[i % 4]) for i in range(3 if b.dal else 9)]; [b.osoba(x + R * .51 * math.cos(TAU * i / 5), y + R * .51 * math.sin(TAU * i / 5), zt + .42, TAU * i / 5 + PI / 2, d.pod('o', i), idzie=True) for i in range(5)]; [b.kinkiet(x + R * .64 * math.cos(TAU * i / 5 + .5), y + R * .64 * math.sin(TAU * i / 5 + .5), zt + .36) for i in range(5)]
        else:
            m = 9 if b.dal else 22; b.f([(*p, zt + .03) for p in owal(x, y, R - .4, R - .4, m)], DESKA, na=GORA); b.f([(*p, zt + .26) for p in owal(x, y, R * .50, R * .50, m)], (.04, .44, .50), na=GORA, moc=.22, dzien=.4, z=1.0); b.obrecz(x, y, R * .50, R * .56, zt + .28, m, BIEL); b.walec(x, y, R * .56, zt, zt + .28, m, BIEL); b.lampa(x, y, zt + 1.4, 7.0, 2.0, 1); [b.stolik(x + R * .78 * math.cos(TAU * i / 6), y + R * .78 * math.sin(TAU * i / 6), zt + .04, d.pod('s', i), (KORAL, MIOD, MORSKI)[i % 3], 2) for i in range(6)]
        b.girlanda([(x + (R - .6) * math.cos(TAU * i / 12), y + (R - .6) * math.sin(TAU * i / 12)) for i in range(13)], zt + 2.6, 2.6, .3, 1.2) if dach != 'ladowisko' else None
    park_cokolu(b, los, (('ogrod', -24.8, -10.0, -21.6, -7.4, 4, 5.6), ('taras', 12.0, 24.8, -21.4, -7.6, 4, True), ('ogrod', -24.8, 24.8, 17.2, 21.7, 6, 5.0)), wieza=lambda x, y, r: any(math.hypot(x - u, y - v) < q + r + .8 for u, v, q, *_ in wieze))


MODELE3 = {
    'tn-bs-52x52-h-z1': (soczewka_wieza, dict(), (51.7, 51.7), 'h', (5.8, 3.9), 34, False, (62000, 9000)),
    'tn-bs-52x52-h-z2': (soczewka_wieza, dict(pieter=26, ogrody=((5, 3, 16, 5), (12, 3, 3, 5)), lustro=-1), (51.7, 51.7), 'h', (5.8, 3.9), 29, False, (62000, 9000)),
    'tn-bl-52x52-h-z1': (petla, dict(), (51.7, 51.7), 'h', (5.8, 3.9), 27, False, (62000, 9000)),
    'tn-bl-52x52-h-z2': (petla, dict(pieter=30, dach='ogrod', ogrody=((6, 3, 1, -1), (17, 3, 0, -1), (12, 3, 0, 1))), (51.7, 51.7), 'h', (5.8, 3.9), 33, False, (62000, 9000)),
    'tn-bw-52x52-h-z1': (wiazka, dict(), (51.7, 51.7), 'h', (5.8, 3.9), 39, False, (64500, 12000)),
    'tn-bw-52x52-h-z2': (wiazka, dict(wieze=((8.8, 6.2, 10.2, 30, 'basen', ((12, 3, 21, 5), (21, 3, 1, 5))), (-9.4, 5.0, 9.6, 34, 'ogrod', ((8, 3, 10, 5), (20, 3, 13, 5))), (-1.2, -8.6, 8.8, 18, 'ladowisko', ((6, 3, 16, 5),)))), (51.7, 51.7), 'h', (5.8, 3.9), 37, False, (64500, 12000)),
}
