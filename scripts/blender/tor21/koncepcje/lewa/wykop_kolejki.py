# WYKOP KOLEJKI Z PORTALEM: węższy rów na szynie małych statków (oś 4700, −410) i mała brama, w której zaczyna się `rura-kolejki`.
# Budowa jak w `wykopy.py`: prosto w osiach szyny, potem zgięcie i cięcie. Osie: x = 0 w środku otworu, y od osi szyny kolejki, z bezwzględne.
import numpy as np
import miary_lewa as M
import rury as U
from narz_lewa import *
from wykopy import utnij_pokladem

P_, SC, KR = M.KOLEJKI, 292.0, 262.0                 # profil, lico ściany, krawędź otworu
LUK_W, LUK_Z = 94.0, 180.0                           # wysokość łuku otworu i całej bramy nad pokładem
CO, Z = 59.125, M.POKLAD


def _rowek():
    a, b = P_.wykop; a0, b0 = a - 180, b; xs = np.append(np.arange(a0, b0 - 1, CO), b0); d = np.interp(xs, (a0, b - 500, b - 120, b0), (-432.5, -432.5, U.KD, U.KD))
    r = np.random.default_rng(5); ton = 1 + .07 * (r.random((len(xs), 40)) * 2 - 1); plaskie = {TAFLA, GRA, MOS, CIEPLO, CIEPLO_S, GLEBIA, TURKUS}
    for s in (1, -1):
        pr = [(0, 0, GRA), (138, 0, TAFLA), (206, 0, GRA), (208, .5, CIEPLO_S), (213, .5, GRA), (216, 0, PORC), (262, 34, PORC), (270, 78, MOS), (270, 82, GRA), (298, 85, GLEBIA), (298, 138, GRA), (274, 141, GRA), (266, 141, MOS), (262, 143, PORC), (262, 150, MOS)]; h, k = 152.0, 0
        while h < 1500: m = (PORC, KOSC, TECHN_J)[k % 3]; pr += [(284, h, MOS if k % 3 == 0 else GRA), (282, h + (4 if k % 3 == 0 else 2), m), (SC, h + 78, GRA), (SC + 5, h + 80, GRA)]; h += 82; k += 1
        Q = np.array([[(s * y, hh + dd) for y, hh, _ in pr] for dd in d]); siec_ku(wzdluz_x(Q, xs), lambda i, j: pr[j][2] if pr[j][2] in plaskie else K(pr[j][2], ton[i, j % 40]), lambda q: np.stack([0 * q[:, 0], -np.sign(q[:, 1]), 0 * q[:, 0] + .8], 1), kat=20)
        for y, h_, rr, mm in ((280, 98, 8, MOS), (284, 118, 6, MIEDZ)):
            P = np.stack([np.column_stack([xs, 0 * xs + s * y + rr * math.cos(q), d + h_ + rr * math.sin(q)]) for q in np.linspace(math.radians(30), math.radians(330), 6)], 1); siec_ku(P, mm, lambda q, s=s, y=y: np.stack([0 * q[:, 0], q[:, 1] - s * y, 0 * q[:, 0]], 1), zv=True, kat=70)
        for n, x in enumerate(np.arange(a0 + CO / 2, b0 - 60, CO * 2)):
            dd = float(np.interp(x, xs, d)); Qr = [(s * 214, dd + 1), (s * 262, dd + 34), (s * 286, dd + 90), (s * 287, dd + 1500)]; N = np.array([(-s * .2, .98), (-s * .75, .66), (-s, 0), (-s, 0)], float)
            zl = x > b0 - 380                                                # złotem świecą tylko pierścienie przy portalu, dalej ścianę oświetla oprawa
            if n % 2 == 0 and not zl: kinkiet(bok(s * 280, -s), x + CO, dd + 172, 2400, sz=7)
            pierscien(Qr, x, [(-11, 0, KOSC), (-11, 9, PORC), (-5, 17, MOS), (-3.4, 16, ZLOTO if zl else MOS), (3.4, 16, MOS), (5, 17, PORC), (11, 9, KOSC), (11, 0, KOSC)] if n % 2 == 0 else [(-5, 0, TYT), (-5, 8, MOS), (5, 8, TYT), (5, 0, TYT)], N=N)
    return zbierz_bufor('rów kolejki')


def _lawa():
    """Ława pod małą klingą: ciąg dalszy ławy z pokładu. Osobno od rowu, bo na początku wystaje nad pokład i nie wolno jej z nim uciąć."""
    a, b = P_.wykop; a0, b0 = a - 60, b; xs = np.append(np.arange(a0, b0 - 1, CO), b0); d = np.interp(xs, (a0, b - 500, b - 120, b0), (-432.5, -432.5, U.KD, U.KD))
    pr = [(138, 0, KOSC), (130, 40, MOS), (126, 46, KOSC)]; L1 = np.array([[(-y, h + dd if h == 0 else max(dd + 1, h - 432.5)) for y, h, _ in pr] + [(y, h + dd if h == 0 else max(dd + 1, h - 432.5)) for y, h, _ in pr[::-1]] for dd in d]); siec_ku(wzdluz_x(L1, xs), lambda i, j: (KOSC, MOS, KOSC, MOS, KOSC)[j], (0, 0, 1), kat=20); return zbierz_bufor('ława')


def _brama():
    """Portal: łuk nad pokładem do −662, w kluczu tablica STATKI, za nim krótki kaptur; gardziel schodzi do stropu rury."""
    b = P_.wykop[1]; f = np.linspace(0, math.pi / 2, 13); luk = lambda y, z, e=2.0: np.column_stack([y * np.maximum(np.cos(f), 0) ** (2 / e), Z + z * np.maximum(np.sin(f), 0) ** (2 / e)]); obie = lambda P: np.concatenate([P, P[::-1][1:] * (-1, 1)])
    we, ze = obie(luk(KR, LUK_W)), obie(luk(346, LUK_Z, 2.6)); pr = [(0, -34, MOS), (0, 6, MOS), (.05, 11, GRA), (.07, 8, ZLOTO), (.14, 8, GRA), (.16, 13, PORC), (.34, 24, PORC), (.52, 20, MOS), (.56, 20, GRA), (.58, 8, KOSC), (.86, 8, MOS), (.89, 16, PORC), (1, 13, KOSC), (1, -20, KOSC)]
    siec_ku(np.stack([np.column_stack([np.full(len(we), b - d), we + (ze - we) * t]) for t, d, _ in pr], 1), lambda i, j: pr[j][2], (-1, 0, 0), kat=26); st = [(b + 14, 1.0, MOS), (b + 18, .98, PORC), (b + 62, .93, KOSC), (b + 96, .70, KOSC)]
    siec_ku(np.stack([np.column_stack([np.full(len(ze), x), obie(luk(340 * k ** .3, (LUK_Z - 5) * k, 2.6))]) for x, k, _ in st], 1), lambda i, j: st[j][2], lambda q: np.stack([0 * q[:, 0] + .3, q[:, 1] / 300, (q[:, 2] - Z) / 90], 1), kat=30); wielobok(np.column_stack([np.full(len(ze), b + 96), obie(luk(340 * .7 ** .3, (LUK_Z - 5) * .7, 2.6))]), KOSC, (1, 0, 0))
    F = Lico((b - 25, 0, 0), (0, 1, 0), (0, 0, 1), (-1, 0, 0)); F.kostka(-92, 92, Z + 113, Z + 159, -18, 6, PORC, 7); F.kostka(-85, 85, Z + 119, Z + 153, 6, 7.2, MOS); F.kostka(-82, 82, Z + 121, Z + 151, 7, 7.8, GLEBIA); F.napis('STATKI', 0, Z + 136, 21, CIEPLO, 9); [F.kreska([(k * 146 - 11, Z + 122 - abs(k) * 9), (k * 146, Z + 112 - abs(k) * 9), (k * 146 + 11, Z + 122 - abs(k) * 9)], 4, 24, TURKUS, 0) for k in (-1, 1)]
    for s in (1, -1): kostka(b - 34, b + 2, s * 270, s * 340, Z, Z + 16, PORC, 4); kostka(b - 30, b - 2, s * 274, s * 336, Z + 16, Z + 19, MOS)
    # gardziel: od lica (pionowo) do początku rury (prostopadle do szyny)
    zf = float(P_.punkt(P_.x_dla(b, U.KD), U.KD)[1]); A = np.concatenate([np.column_stack([np.full(6, SC), np.linspace(zf, Z - 22, 6)]), [(KR, Z - 22), (KR, Z - 1)], luk(KR, LUK_W)[1:]]); Qk = U._maly(12)[1:]; d = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(Qk, axis=0), axis=1))]); d /= d[-1]; u = np.concatenate([np.linspace(0, .62, 6), [.66, .70], np.linspace(.70, 1, 13)[1:]]); y, h = np.interp(u, d, Qk[:, 0]), np.interp(u, d, Qk[:, 1])
    xb, zb = P_.punkt(b, h); s_ = P_.x_dla(np.full(len(h), b + 1.5), h); xl, zl = P_.punkt(s_, h); pz = xb < b + 1.5; xb, zb = np.where(pz, xl, xb), np.where(pz, zl, zb); L_ = lambda P: np.concatenate([P, P[::-1][1:] * (1, -1, 1)]); A3, B3 = L_(np.column_stack([np.full(len(A), b + .5), A])), L_(np.column_stack([xb, y, zb]))
    st = np.linspace(0, 1, 8); nad = np.maximum(0, A3[:, 2] - (Z - 4)); baza = np.where(nad > 0, Z - 6, A3[:, 2]); P = np.zeros((len(A3), len(st), 3))
    for j, v in enumerate(st):
        x = A3[:, 0] + (B3[:, 0] - A3[:, 0]) * v; g = np.sqrt(np.clip(1 - ((x - b) / 66) ** 2, 0, 1)); P[:, j] = np.column_stack([x, A3[:, 1] + (B3[:, 1] - A3[:, 1]) * v, baza + (B3[:, 2] - baza) * v + nad * g])
    m = [MOS, KOSC, BRAZ, ZLOTO, BRAZ, KOSC, ZLOTO]; sr = np.array((b - 150, 0, Z - 160)); siec_ku(P, lambda i, j: m[j], lambda q: sr - q, kat=30)
    for s in (1, -1): F = bok(s * SC, -s); F.kostka(b - 40, b + 1, zf - 20, Z - 22, 0, 14, KOSC, 4); F.kostka(b - 34, b - 6, zf - 20, Z - 22, 14, 24, PORC, 5); F.kostka(b - 25, b - 16, zf - 20, Z - 24, 24, 25.5, ZLOTO)
    return zbierz_bufor('portal kolejki')


def _gzyms():
    a, b = P_.wykop; xs = np.linspace(a, b, 24); H = 9 + 42 * np.clip((xs - (b - 560)) / 560, 0, 1) ** 2
    for s in (1, -1):
        W = [(SC + 8, 0 * xs + Z - 20, GRA), (280, 0 * xs + Z - 20, CIEPLO), (274, 0 * xs + Z - 20, GRA), (KR + 3, 0 * xs + Z - 20, MOS), (KR, 0 * xs + Z - 17, PORC), (KR, Z + H - 4, TURKUS), (KR + .6, Z + H - 2, MOS), (KR + 2, Z + H, KOSC), (KR + 14, Z + H - 1, KOSC), (KR + 24, 0 * xs + Z - .5, KOSC)]
        siec_ku(np.stack([np.column_stack([xs, 0 * xs + s * y, z]) for y, z, _ in W], 1), lambda i, j: W[j][2], lambda q, s=s: np.stack([0 * q[:, 0], np.where(np.abs(q[:, 1]) > KR + 9, s, -s) * (q[:, 2] > Z - 18), np.where(q[:, 2] < Z - 18, -1, .4)], 1), kat=20); wielobok([(a, s * y, float(z[0])) for y, z, _ in W[4:]], PORC, (-1, 0, 0))
    kostka(a - 1, a + 6, -KR - 20, KR + 20, Z - 26, Z + .4, PORC, 0, True); return zbierz_bufor('gzyms kolejki')


def wykop():
    a, b = P_.wykop; q = zegnij(_rowek(), P_, 0.0); q = tnij(tnij(utnij_pokladem(q, 264.0, Z - 18), (1, 0, 0), b), (-1, 0, 0), -a); l = tnij(tnij(zegnij(_lawa(), P_, 0.0), (1, 0, 0), b), (-1, 0, 0), -a); kostka(a - 1, a + 3, -137, 137, Z, float(P_.z(a)) - 387.5, KOSC); return przesun(sklej([q, l, zbierz_bufor('czoło ławy'), _gzyms(), _brama()]), -(a + b) / 2)
