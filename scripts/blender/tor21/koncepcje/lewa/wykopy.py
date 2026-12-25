# WYKOPY ZJAZDU: rów w pokładzie, którym szyna schodzi pod doki i bramę. Rów jest zbudowany prosto, w osiach szyny (x wzdłuż, h prostopadle),
# potem `zegnij` kładzie go na profilu zjazdu, a `tnij` ucina równo z pokładem — dlatego żebra ze światłem i rury na ścianach biegną razem z szyną.
# Funkcje: ściany trzymają pokład nad zjazdem, w bruździe idzie zasilanie cewek i chłodzenie, pomost służy przeglądom, pierścienie światła prowadzą w dół.
# Osie części: x = 0 w środku otworu, y = 0 na osi szyny, z bezwzględne. Światło otworu ±550 m jest skrajnią: nic z rowu w nie nie wchodzi.
import numpy as np
import miary_lewa as M
from narz_lewa import *

SCIANA, KRAWEDZ = 604.0, 552.0                       # lico ściany pod pokładem i krawędź otworu w pokładzie [m od osi]
CO = 118.25                                          # podział wzdłuż szyny; co drugi pierścień świeci


def _dno(prof):
    """Spód rowu pod osią szyny w miejscu x (od szczytu): 840 pod klingą pokładową, przy pierwszym odcinku tunelowym już 690."""
    k = M.KONIEC_WYSOKICH[prof.nazwa]; a = k - 330.0
    return lambda x: -(M.SPOD_POKLADU + (M.SPOD_TUNELU - M.SPOD_POKLADU) * np.clip((np.asarray(x, float) - a) / (k - a), 0, 1)) - 1.5


def _wys_parapetu(prof, x):
    """Burta nad pokładem: niska listwa na początku, przy portalu wyrasta w skrzydło, które przechodzi w jego ościeżnicę."""
    a, b = prof.wykop; dl = min(1700.0, (b - a) * .55); t = np.clip((np.asarray(x, float) - (b - dl)) / dl, 0, 1); return 16.0 + 158.0 * t ** 1.9


def _sciana(s, xs, d, ziarno):
    """Jedna ściana rowu: posadzka, cokół, bruzda z instalacją, pomost i lamele aż po pokład."""
    rnd = np.random.default_rng(ziarno); ton = 1 + .07 * (rnd.random((len(xs), 40)) * 2 - 1)
    pr = [(486, 0, KAMIEN), (536, 0, GRA), (538, .6, CIEPLO_S), (546, .6, GRA), (548, 0, TYT), (572, 0, PORC), (592, 26, PORC), (598, 118, MOS), (598, 124, GRA), (626, 128, GLEBIA), (626, 262, GRA), (600, 266, GRA), (584, 266, MOS), (578, 268, PORC), (578, 280, MOS), (580, 283, POKLAD), (622, 283, GRA)]
    h, r = 292.0, 0; barwy = (PORC, KOSC, PORC, TECHN_J)
    while h < 2700:
        wys = 128.0 if r % 3 else 150.0; m = barwy[r % 4]
        # lamela: dół bliżej osi, góra cofnięta; między lamelami ciemna fuga, co trzecia ma mosiężny próg. Światło dają oprawy przy żebrach, nie kreski na ścianie
        pr += [(594, h, MOS if r % 3 == 0 else GRA), (592, h + (5 if r % 3 == 0 else 3), m), (SCIANA, h + wys - 4, GRA)]; h += wys; r += 1
    Q = np.array([[(s * y, hh + dd) for y, hh, _ in pr] for dd in d]); plaskie = {TAFLA, GRA, MOS, CIEPLO, CIEPLO_S, GLEBIA, POKLAD, KAMIEN}
    def barwa(i, j): m = pr[j][2]; return m if m in plaskie else K(m, ton[i // 2, j % 40])
    siec_ku(wzdluz_x(Q, xs), barwa, lambda q: np.stack([0 * q[:, 0], -np.sign(q[:, 1]), 0 * q[:, 0] + .8], 1), kat=20)


def rowek(prof):
    """Cały rów prosto, w osiach szyny: x od szczytu."""
    a, b = prof.wykop; a0 = CO * np.floor((a - 260) / CO); b0 = b + M.DL_PORTALU; xs = np.arange(a0, b0 - 1, CO / 2); xs = np.append(xs[xs < b0 - 20], b0)      # kończy się w płaszczyźnie, w której zaczyna się posadzka rury
    f = _dno(prof); d = f(xs)
    for s in (1, -1): _sciana(s, xs, d, 7 if s > 0 else 8)
    # pierścienie: żebra z mosiężnym grzbietem, idą po posadzce do klingi i po obu ścianach. Złotym światłem świecą tylko ostatnie, przy portalu; wcześniej ścianę
    # przy co drugim żebrze oświetla oprawa nad pomostem, a między nimi jest ciemniej.
    ost = b0 - 130 - CO * 3 - M.DL_PORTALU
    for n, x in enumerate(np.arange(np.ceil(a0 / CO) * CO + CO / 2, b0 - 130, CO)):
        dd = float(f(x)); duze = n % 2 == 0; zlote = duze and x > ost
        for s in (1, -1):
            Q = [(s * 500, dd + 1), (s * 566, dd + 1), (s * 586, dd + 12), (s * 598, dd + 60), (s * 599, dd + 292), (s * 599, dd + 2700)]
            pr = [(-24, 0, KOSC), (-24, 18, PORC), (-15, 30, PORC), (-8, 34, MOS), (-6, 32, ZLOTO if zlote else MOS), (6, 32, MOS), (8, 34, PORC), (15, 30, PORC), (24, 18, KOSC), (24, 0, KOSC)] if duze else [(-9, 0, TYT), (-9, 13, MOS), (9, 13, TYT), (9, 0, TYT)]
            N = np.array([(0, 1), (-s * .25, .97), (-s * .8, .6), (-s, .05), (-s, 0), (-s, 0)], float); N /= np.linalg.norm(N, axis=1, keepdims=True)
            pierscien(Q, x, pr, N=N)
            if duze and not zlote: F = bok(s * 592, -s); kinkiet(F, x + CO / 2, dd + 330, 9000, sz=13); reflektor((x + CO / 2, s * 575, dd + 90), (0, -s * .7, -.35), 1500)
    # instalacja w bruździe: rura chłodzenia i miedziana szyna zasilania, obejmy przy żebrach; drzwi i lampa przy pomoście
    for s in (1, -1):
        for y, h, r, m in ((608, 166, 14, MOS), (611, 222, 10, MIEDZ)):
            P = np.stack([np.column_stack([xs, 0 * xs + s * y + r * math.cos(q), d + h + r * math.sin(q)]) for q in np.linspace(math.radians(30), math.radians(330), 7)], 1)
            siec_ku(P, m, lambda q, s=s, y=y: np.stack([0 * q[:, 0], q[:, 1] - s * y, 0 * q[:, 0]], 1), zv=True, kat=70)
        for n, x in enumerate(np.arange(a0 + CO * 2, b0 - 200, CO * 4)):
            dd = float(f(x)) + 283; y = s * 599
            kostka(x - 5, x + 5, y, y - s * 4, dd, dd + 15, PORC, .8); R.dodaj([(x - 3.2, y - s * 4.3, dd + .4), (x + 3.2, y - s * 4.3, dd + .4), (x + 3.2, y - s * 4.3, dd + 11), (x - 3.2, y - s * 4.3, dd + 11)][::-s], [(0, 1, 2, 3)], K(w.soft)); kostka(x - 7, x + 7, y, y - s * 7, dd + 17, dd + 19, MOS)
        for h_ in (1.2, 2.4): pasek_z(xs, s * 580, d + 283 + h_, .22, SAT, s)
    q = zbierz_bufor(f'rów {prof.nazwa}'); return q


def pasek_z(xs, y, h, g, m, s):
    """Cienka listwa poręczy wzdłuż rowu, widoczna z obu stron."""
    for k in (1, -1): siec_ku(np.stack([np.column_stack([xs, 0 * xs + y, h - g]), np.column_stack([xs, 0 * xs + y, h + g])], 1), m, (0, k, 0))


def gzyms(prof, xs):
    """Krawędź pokładu nad ścianą i burta: gruby mur z porcelany, zwężany ku górze, z mosiężną koroną; od strony pokładu przypory po łuku. Na początku otworu
    burta zaczyna się dwoma masztami, a w pokładzie obok niej leży linia prowadząca aż do portalu. x od szczytu, z bezwzględne."""
    Z = M.POKLAD; H = _wys_parapetu(prof, xs); g = np.clip((H - 16) / 158, 0, 1); kor = 26 + 20 * g      # grubość korony
    for s in (1, -1):
        pr = [(SCIANA + 14, Z - 30, GRA), (584, Z - 30, MOS), (574, Z - 30, GRA), (KRAWEDZ + 6, Z - 30, MOS), (KRAWEDZ, Z - 26, PORC), (KRAWEDZ, Z - 1, GRA), (KRAWEDZ + 1.5, Z + 1, TURKUS), (KRAWEDZ + 1.5, Z + 3.4, GRA), (KRAWEDZ, Z + 5, PORC)]
        Q = np.array([[(s * y, z) for y, z, _ in pr] for _ in xs]); ku = lambda q, s=s: np.stack([0 * q[:, 0], 0 * q[:, 0] - s, 0 * q[:, 0] - .15], 1)
        siec_ku(wzdluz_x(Q, xs), lambda i, j: pr[j][2], ku, kat=18)
        y0 = KRAWEDZ + 2 + 6 * g; y1 = y0 + kor; j_ = 0 * xs
        W = [(KRAWEDZ + j_, Z + 5 + j_), (KRAWEDZ + 1 + 3 * g, Z + H * .62), (y0 - 1, Z + H - 14), (y0 - 4, Z + H - 11), (y0 - 4, Z + H - 3), (y0, Z + H), (y1, Z + H), (y1 + 4, Z + H - 3), (y1 + 4, Z + H - 11), (y1, Z + H - 14), (y1 + 3 + 9 * g, Z + H * .45), (y1 + 8 + 16 * g, Z + 12 + j_), (y1 + 12 + 16 * g, Z + 11 + j_), (y1 + 12 + 16 * g, Z - .5 + j_)]
        m = [PORC, PORC, GRA, MOS, MOS, KOSC, MOS, MOS, GRA, PORC, KOSC, MOS, KOSC]
        siec_ku(np.stack([np.column_stack([xs, s * y, z]) for y, z in W], 1), lambda i, j: m[j], lambda q, s=s: np.stack([0 * q[:, 0], np.where(np.abs(q[:, 1]) > 572, s, -s) * 1.0, 0 * q[:, 0] + .3], 1), kat=24)
        for x in xs[1:-1:2]:                                                 # przypory: łuk od korony do pokładu, z mosiężnym grzbietem
            h = float(np.interp(x, xs, H)); e = float(np.interp(x, xs, y1)); gg = float(np.interp(x, xs, g)); st = 636.0 - 22 * (1 - gg)
            if h < 26: continue
            l = luk_wkl((st, Z), (e + 5, Z + h - 17), 4); p = np.array([(s * y, z) for y, z in l] + [(s * (e + 2), Z)]); pletwa(p, x, [18, 17, 15, 13, 12, 18], KOSC, MOS if gg > .12 else KOSC, 4)
        p = [(xs[0], s * y[0], z[0]) for y, z in W]; wielobok(p + [(xs[0], s * KRAWEDZ, Z - .5)], PORC, (-1, 0, 0))
        # linia prowadząca w pokładzie: turkus w mosiężnym rowku, wzdłuż stopy muru, od masztu do portalu
        for a, b, mm, z in ((637, 639.6, MOS, .9), (631.5, 637, TURKUS, 1.0), (629, 631.5, MOS, .9)): pole_z(xs[0] - 60, xs[-1], s * a, s * b, Z + z, mm)
        _maszt_wlotu(xs[0] + 26, s * 606)


def _maszt_wlotu(x, y):
    """Maszt świetlny przy wlocie: trzon z porcelany na okrągłej stopie, w koronie latarnia, która świeci na pokład. Sięga 176 m nad pokład."""
    Z = M.POKLAD; R.toczenie((x, y, Z), (0, 0, 1), [(0, 0, KOSC), (0, 28, KOSC), (5, 28, MOS), (8, 25, PORC), (20, 14, PORC), (46, 9.5, PORC), (118, 7.0, MOS), (122, 8.5, MOS), (126, 7.0, PORC), (138, 9, KOSC), (141, 14, MOS), (143, 14, GRA), (143.5, 10, CIEPLO), (166, 10, GRA), (166.5, 15, MOS), (170, 15, PORC), (176, 7, PORC), (176.5, 0, PORC)], PORC, 12, 40)
    for a in range(4): q = (a + .5) * math.pi / 2; kostka(x + 12.6 * math.cos(q) - 1.4, x + 12.6 * math.cos(q) + 1.4, y + 12.6 * math.sin(q) - 1.4, y + 12.6 * math.sin(q) + 1.4, Z + 142, Z + 167, MOS)
    reflektor((x, y, Z + 139), (0, 0, -1), 5000)


def lawa(prof):
    """Ława pod klingą, osobno od rowu: na długim zjeździe szyna z niższym spodem zaczyna się, zanim zejdzie pod pokład, więc ława wystaje tam nad niego do 50 m."""
    a, b = prof.wykop; xs = np.linspace(a, b + M.DL_PORTALU, max(8, round((b - a) / CO)) + 3); d = _dno(prof)(xs); pr = [(-492, -110, KOSC), (-490, -6, MOS), (-487, 0, GRA), (487, 0, MOS), (490, -6, KOSC), (492, -110, KOSC)]
    siec_ku(np.stack([np.column_stack([xs, 0 * xs + y, d + h]) for y, h, _ in pr], 1), lambda i, j: pr[j][2], (0, 0, 1), kat=20); return zbierz_bufor(f'ława {prof.nazwa}')


def utnij_pokladem(q, polowa, sciany):
    """Posadzka rowu nie wystaje nad pokład (na początku leży z nim równo), ściany kończą się niżej, pod gzymsem."""
    T = q[0].reshape(-1, 3, 3); m = (np.abs(T[:, :, 1]).max(1) < polowa) & (q[1].reshape(-1, 3, 3)[:, :, 2].min(1) > .5); w_ = lambda k: tuple(None if t is None else t.reshape(-1, 3, t.shape[1])[k].reshape(-1, t.shape[1]) for t in q)
    dno = w_(m); dno[0][:, 2] = np.minimum(dno[0][:, 2], M.POKLAD - .6); return sklej([dno, tnij(w_(~m), (0, 0, 1), sciany)])


def wykop(prof):
    """Wykop zjazdu gracza jako gotowe narożniki: x = 0 w środku otworu."""
    a, b = prof.wykop; x0 = (a + b) / 2; q = rowek(prof)
    q = zegnij(q, prof, 0.0, x0=0.0); q = sklej([utnij_pokladem(q, 574.0, M.POKLAD - 27.0), zegnij(lawa(prof), prof, 0.0, x0=0.0)]); q = tnij(q, (1, 0, 0), b); q = tnij(q, (-1, 0, 0), -a)
    n = max(8, round((b - a) / CO)); gzyms(prof, np.linspace(a, b, n + 1)); g = zbierz_bufor('gzyms'); q = sklej([q, g])
    # czoło na początku: próg, z którego szyna schodzi w dół
    kostka(a - 1, a + 10, -588, 588, M.POKLAD - 40, M.POKLAD + .5, PORC, 0, True); q = sklej([q, zbierz_bufor('próg')])
    return przesun(q, -x0)


if __name__ == '__main__':
    for p in (M.STROMY, M.DLUGI): t = wykop(p)[0]; print(p.nazwa, len(t) // 3, t.min(0).round(1), t.max(0).round(1))
