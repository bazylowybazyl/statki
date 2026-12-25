# WINDY: tu platforma wyjeżdża spod pokładu. Każda winda to trzy osobne części, bo dwie się ruszają (dane ruchu: `lewa.ruch` w tor21.json):
#   <winda>          szyb z ramą otworu, prowadnicami, pierścieniami światła i bramami zajezdni na dole
#   <winda>-pomost   pomost z kawałkiem szyny; narysowany w położeniu górnym, równo z pokładem
#   <winda>-klapa    jedno skrzydło klapy, zamknięte; przy otwieraniu schodzi pod pokład i chowa się w kieszeni
# Osie: x = 0 w środku otworu, y od osi szyny (gra dodaje bok 2900 albo 4700), z bezwzględne.
import numpy as np
import miary_lewa as M
from narz_lewa import *

Z, DOL = M.POKLAD, -2150.0                           # dno: pomost zjeżdża o 1100 m (platforma mieści się pod klapą), a pod jego płytą jest jeszcze 190 m rusztu i stóp
KIESZEN = Z - 48.0                                   # pod tą wysokością zaczyna się ściana szybu; wyżej jest szczelina na skrzydła klapy


def _pas_ostrzegawczy(x0, x1, y0, y1, z, co=18.0, ku=1):
    """Ukośne żółte pasy na ciemnym tle."""
    y0, y1 = sorted((y0, y1)); pole_z(x0, x1, y0, y1, z, TYT); n = max(2, round((x1 - x0) / co)); dx = (x1 - x0) / n; sk = min(dx * .5, y1 - y0)
    for i in range(n): x = x0 + i * dx; p = np.array([(x, y0), (x + dx * .5, y0), (x + dx * .5 + sk, y1), (x + sk, y1)]); p[:, 0] = np.minimum(p[:, 0], x1); p = p if ku > 0 else np.column_stack([x0 + x1 - p[:, 0], p[:, 1]])[::-1]; R.dodaj(np.column_stack([p, np.full(4, z + .5)]), [(0, 1, 2, 3)], K(FARBA_Z), None, 1)


def _rama(a, b, duza=True):
    """Obrzeże otworu. Krótsze boki są płaskie, bo jedzie nad nimi szyna. Na dłuższych stoi mechanizm klap: próg z pasami ostrzegawczymi, siłowniki z mosiężnymi
    tłokami, rygle w narożach, lampy błyskowe i — przy windzie gracza — strzałki kierunku jazdy oraz słupek wezwania."""
    g = 28.0; bz = (Z - 46, Z, Z + 1.6)
    for s in (1, -1):                                                        # krótsze boki: mosiądz, turkusowa linia, porcelana
        for (d0, d1, m) in ((0, 5, MOS), (5, 8, GRA), (8, 13, TURKUS), (13, 16, GRA), (16, g, PORC)): pole_z(s * (a + d0), s * (a + d1), -b, b, bz[2], m)
        siec_ku([[(s * (a - 1), y, z) for z in (bz[0], bz[2])] for y in (-b, b)], GRA, (-s, 0, 0)); siec_ku([[(s * (a - 1), y, bz[2]), (s * a, y, bz[2])] for y in (-b, b)], MOS, (0, 0, 1)); siec_ku([[(s * (a + g), y, z) for z in (bz[2], Z - .5)] for y in (-b, b)], KOSC, (s, 0, 0))
    sz = 64.0 if duza else 30.0; h = 15.0 if duza else 9.0
    for s in (1, -1):
        siec_ku([[(x, s * (b - 1), z) for z in (bz[0], Z + h - 3)] for x in (-a - g, a + g)], GRA, (0, -s, 0))
        pr = [(b - 1, h - 3, MOS), (b + 2, h, MOS), (b + 6, h, GRA), (b + 7, h - 2, TURKUS), (b + 11, h - 2, GRA), (b + 12, h, PORC), (b + sz - 8, h, MOS), (b + sz - 4, h, KOSC), (b + sz, h - 5, KOSC), (b + sz + 1, -.5, KOSC)]
        siec_ku(np.array([[(x, s * y, Z + z) for y, z, _ in pr] for x in (-a - g, a + g)]), lambda i, j: pr[j][2], lambda q, s=s: np.stack([0 * q[:, 0], s * (np.abs(q[:, 1]) - b - sz * .5) / sz, 0 * q[:, 0] + .8], 1), kat=16)
        for k in (0, 1): e = [(-1 if k == 0 else 1) * (a + g)] * len(pr); wielobok(np.array([(x, s * y, Z + z) for x, (y, z, _) in zip(e, pr)] + [(e[0], s * (b - 1), Z - .5)]), PORC, (e[0], 0, 0))
        n = 8 if duza else 3; dx = 2 * a / n; y0, y1 = b + 12, b + sz - 10
        for i in range(n):
            x = -a + (i + .5) * dx
            if duza:                                                         # siłownik klapy: korpus w kołysce, tłok i ucho zawiasu nad krawędzią otworu
                R.toczenie((x, s * (y1 + 2), Z + h + 7), (0, -s, 0), [(0, 0, KOSC), (0, 11, PORC), (27, 11, MOS), (32, 11, GRA), (32, 5, MOS), (46, 5, MOS), (46, 0, MOS)], PORC, 8, 50); kostka(x - 14, x + 14, s * (y1 - 26), s * (y1 - 2), Z + h, Z + h + 6, TYT, 2); kostka(x - 9, x + 9, s * (b + 1), s * (b + 9), Z + h - 1, Z + h + 13, MOS, 2)
                _pas_ostrzegawczy(x + 24, min(x + dx - 24, a - 30), s * (y0 + 2), s * (y0 + 14), Z + h + .4, ku=s)
                for k in range(3 if i < n - 1 else 0): xx = x + dx * .5 - 30 + k * 30; yy = s * (y0 + 29); q = np.array([(xx - 9, yy - 11), (xx - 1, yy - 11), (xx + 10, yy), (xx + 2, yy)]); [R.dodaj(np.column_stack([(p if np.cross(p[1] - p[0], p[2] - p[0]) > 0 else p[::-1]), np.full(4, Z + h + .6)]), [(0, 1, 2, 3)], K(FARBA_T), None, 1) for p in (q, np.column_stack([q[:, 0], 2 * yy - q[:, 1]]))]
            else: _pas_ostrzegawczy(x - dx * .38, x + dx * .38, s * (y0 + 1), s * (y0 + 9), Z + h + .4, 12.0, s)
            for q in ((-a + i * dx,) if i else ()): y = s * (y1 + 3); kostka(q - 4, q + 4, y - 4, y + 4, Z + h, Z + h + 8, KOSC, 1.5); kostka(q - 2.8, q + 2.8, y - 2.8, y + 2.8, Z + h + 8, Z + h + 13, BURSZTYN, 1)
        for sx in (1, -1):                                                   # rygiel w narożu: korpus i trzpień, który trzyma zamknięte skrzydło
            k = 1.0 if duza else .55; x, y = sx * (a + g - 24 * k), s * (b + 30 * k); kostka(x - 22 * k, x + 22 * k, y - 26 * k, y + 26 * k, Z, Z + 27 * k + h * .4, PORC, 6 * k); kostka(x - 17 * k, x + 17 * k, y - 21 * k, y + 21 * k, Z + 27 * k + h * .4, Z + 30 * k + h * .4, MOS); kostka(x - 6 * k, x + 6 * k, y - 6 * k, y + 6 * k, Z + 30 * k + h * .4, Z + 37 * k + h * .4, BURSZTYN, 2)
            R.toczenie((x - sx * 22 * k, y - s * 12 * k, Z + 13 * k), (-sx, 0, 0), [(0, 6 * k, MOS), (16 * k, 6 * k, MOS), (19 * k, 3 * k, MOS), (19 * k, 0, MOS)], MOS, 7)
    if duza:                                                                 # słupek wezwania od strony peronu
        x, y = a * .78, b + sz - 15; R.toczenie((x, y, Z + h), (0, 0, 1), [(0, 0, PORC), (0, 8, PORC), (4, 5, PORC), (20, 3.6, MOS), (21, 5, MOS), (22, 5, TURKUS), (28, 5, MOS), (29, 5, PORC), (30, 0, PORC)], PORC, 10, 40); reflektor((x, y + 8, Z + h + 26), (0, .3, -1), 260)


def _szyb(a, b, lico, wreg, prowadnice, brama):
    """Szyb: wręgi, prowadnice pomostu z zębatkami, rygle na wysokościach postoju, wnęki ewakuacyjne z drabinami, wentylacja; w krótszych ścianach wrota do zajezdni.
    Światło dają oprawy na wręgach: górą i w połowie wysokości, między nimi ściana gaśnie."""
    ax = a + 34.0; r = np.random.default_rng(3); zs = [KIESZEN, -1330.0, -1800.0, DOL]; duzy = lico > 400
    for s in (1, -1):
        F = bok(s * lico, -s); F.plyta([(-ax, DOL), (ax, DOL), (ax, KIESZEN), (-ax, KIESZEN)], 0, GRA)
        F.kostka(-ax, ax, KIESZEN - 10, KIESZEN, 0, lico - b - 2, MOS, 2); F.kostka(-ax, ax, KIESZEN - 24, KIESZEN - 10, 0, 30, KOSC, 4)
        for z in zs[1:-1]: F.kostka(-ax, ax, z - 11, z + 11, 0, 20, KOSC, 4); F.kostka(-ax, ax, z + 11, z + 14, 0, 23, MOS)
        x_ = sorted([-ax, *wreg, ax]); hw = lico - b - 12                    # pola między wręgami
        for x in wreg:
            F.kostka(x - 20, x + 20, DOL, KIESZEN - 10, 0, hw * .62, KOSC, 6); F.kostka(x - 11, x + 11, DOL, KIESZEN - 10, hw * .62, hw, PORC, 5)
            L_ = Lico((0, s * (lico - hw), 0), (1, 0, 0), (0, 0, 1), (0, -s, 0)) if s < 0 else bok(s * (lico - hw), -s)
            for z in ((KIESZEN - 150, -1560.0) if duzy else (KIESZEN - 200,)): kinkiet(L_, x, z, 0, sz=9 if duzy else 6); [reflektor((x + d * 30, s * (lico - hw * .75), z), (d * .8, s * .55, -.12), 1500 if duzy else 380) for d in (-1, 1)]
        for x in prowadnice:                                                 # prowadnica: rynna, zębatka co 40 m skoku, wąska linia stanu
            h = lico - b - 22; g = 26 if duzy else 15; F.kostka(x - g, x + g, DOL, KIESZEN - 10, 0, h, TYT, 5); [F.kostka(*sorted((x + d * (g - 7), x + d * g)), DOL, KIESZEN - 10, h, h + 7, KOSC, 2) for d in (-1, 1)]; F.kostka(x - g + 9, x - g + 11.5, DOL, KIESZEN - 10, h, h + 1.6, TURKUS)
            n = 27 if duzy else 20; dz = (KIESZEN - 20 - DOL) / n; v0 = DOL + (np.arange(n) + .5) * dz; w0, w1 = x - g + 15, x + g - 9
            for v in v0: R.dodaj([F.p(np.array(q), d) for q, d in (((w0, v - dz * .32), h + .5), ((w1, v - dz * .32), h + .5), ((w1, v), h + 7.5), ((w0, v), h + 7.5), ((w0, v + dz * .32), h + .5), ((w1, v + dz * .32), h + .5))], [(0, 1, 2, 3), (3, 2, 5, 4)] if not F.lustro else [(3, 2, 1, 0), (4, 5, 2, 3)], K(MOS), None, 10)
            for z in ((-1120.0, -1930.0) if duzy else (-1930.0,)):           # rygle postoju po obu stronach zębatki
                for d in (-1, 1): xx = x + d * (g + (17 if duzy else 10)); q = 13.0 if duzy else 7.0; F.kostka(xx - q, xx + q, z - q * 1.5, z + q * 1.5, 0, h - 6, PORC, 4); R.toczenie(F.p((xx, z), h - 6), F.w, [(0, q * .62, MOS), (14, q * .62, MOS), (19, q * .34, MOS), (19, 0, MOS)], MOS, 7); F.kostka(xx - q * .5, xx + q * .5, z + q * 1.5 + 2, z + q * 1.5 + 6, 0, h - 12, BURSZTYN)
        for i, (x0, x1) in enumerate(zip(x_, x_[1:])):                       # pola: na przemian wentylacja, wnęka ewakuacyjna z drabiną, przewody
            zaj = [p for p in prowadnice if x0 < p < x1]; e = [x0 + 22, *[v for p in zaj for v in (p - (64 if duzy else 34), p + (64 if duzy else 34))], x1 - 22]
            for k in range(0, len(e), 2):
                u0, u1 = e[k], e[k + 1]
                if u1 - u0 < 26: continue
                for z0, z1 in zip(zs[1:], zs[:-1]): F.kostka(u0, u1, z0 + 20, z1 - 30, 0, 4, K((KOSC, PORC)[(i + k // 2) % 2], .93 + .08 * r.random()), 2)
                co = (i * 2 + k // 2 + (s > 0)) % 4; um = (u0 + u1) / 2; du = min(46.0, (u1 - u0) / 2 - 8)
                if co == 0 and u1 - u0 > 60: q = np.array([(um - du, -1980), (um + du, -1980), (um + du, -1880), (um - du, -1880)], float); F.pas(q, [(-9, 4, PORC), (-9, 14, PORC), (-2, 16, MOS), (0, 14, GRA), (0, 5, GRA)]); F.plyta(q, 4.6, GLEBIA); F.kostka(um - du * .5, um + du * .5, -1978, -1902, 4.6, 6, TECHN_J); F.kostka(um - du * .7, um + du * .7, -1892, -1887, 5, 11, CIEPLO); reflektor(F.p((um, -1894), 26), -F.v * .7 - F.w * .7, 420); F.kostka(um - du - 14, um + du + 14, -1996, -1988, 0, 40, KOSC, 3, True); porecz([tuple(F.p((v, 0), 38)[:2]) for v in (um - du - 12, um + du + 12)], -1988, 3.0, 18, SAT, False); _drabina_szybu(F, um + du + 6, -1986, KIESZEN - 60)
                elif co == 1: [F.kostka(um - du, um + du, z, z + 66, 4, 9, TYT, 3) or [F.kostka(um - du + 5, um + du - 5, z + 6 + q * 15, z + 13 + q * 15, 9, 13, TECHN_J, 1) for q in range(4)] for z in (-1240.0, -1700.0)]
                elif co == 2: [rura_p([F.p((um + d, DOL + 8), 15), F.p((um + d, KIESZEN - 40), 15)], rr, mm, 8) for d, rr, mm in ((-20, 9, KOSC), (0, 7, MOS), (17, 8, TYT))]; [F.kostka(um - 34, um + 30, z, z + 9, 4, 25, KOSC, 2) for z in (-1100.0, -1480.0, -1700.0, -2040.0)]
                elif co == 3 and duzy: F.kostka(um - du * .8, um + du * .8, -1500, -1376, 4, 16, TECHN_J, 4); F.plyta([(um - du * .62, -1484), (um + du * .62, -1484), (um + du * .62, -1430), (um - du * .62, -1430)], 16.6, w.vent); [F.kostka(um - du * .5 + q * 9, um - du * .5 + 4 + q * 9, -1408, -1400, 16, 17, (TURKUS_S, TURKUS_S, BURSZTYN)[q], 0) for q in range(3)]
    by, bz = brama
    for s in (1, -1):
        F = czolo(s * ax, -s); F.plyta([(-lico, DOL), (lico, DOL), (lico, KIESZEN), (-lico, KIESZEN)], 0, GRA); F.kostka(-lico, lico, KIESZEN - 10, KIESZEN, 0, 26, MOS, 2); F.kostka(-lico, lico, KIESZEN - 24, KIESZEN - 10, 0, 24, KOSC, 4)
        F.kostka(-by - 34, by + 34, DOL, bz + 40, 0, 12, KOSC, 6); F.kostka(-by, by, DOL, bz, 12, 14, GRA)
        for t in (1, -1):
            u0, u1 = sorted((t * 4, t * (by - 14))); F.kostka(u0, u1, DOL + 4, bz - 16, 14, 24, PORC, 5); nz = max(3, round((bz - DOL) / 230)); dz = (bz - 24 - DOL) / nz
            for i in range(nz): F.kostka(u0 + 14, u1 - 14, DOL + 14 + i * dz, DOL + 2 + (i + 1) * dz, 24, 28, KOSC if i % 2 else TECHN_J, 3); F.kostka(u0 + 14, u1 - 14, DOL + 2 + (i + .5) * dz, DOL + 9 + (i + .5) * dz, 28, 34, MOS, 2)
            F.kostka(*sorted((t * .5, t * 4)), DOL + 4, bz - 16, 14, 20, MOS); F.kostka(*sorted((t * (by - 12), t * by)), DOL, bz, 12, 40, PORC, 4); F.kostka(t * by * .5 - 30, t * by * .5 + 30, bz + 14, bz + 25, 12, 20, BURSZTYN, 3); kinkiet(F, t * (by + 17) if lico > by + 60 else t * (by - 30), min(bz - 120, -1220.0), 1300 if duzy else 420, sz=9)
        F.kostka(-by, by, bz - 12, bz, 12, 40, MOS, 3); F.napis('ZAJEZDNIA', 0, bz - 70 if duzy else bz - 52, 44 if duzy else 22, MOS, 32)
        for u0, u1 in ((-lico, -by - 40), (by + 40, lico)):
            if u1 - u0 > 30: [F.kostka(u0 + 6, u1 - 6, z0 + 20, z1 - 26, 0, 4, KOSC, 2) for z0, z1 in zip(zs[1:], zs[:-1])]
        if KIESZEN - bz > 130: F.kostka(-by, by, bz + 56, KIESZEN - 30, 0, 5, KOSC, 3)
    P = Lico((0, 0, DOL), (1, 0, 0), (0, 1, 0), (0, 0, 1)); P.plyta([(-ax, -lico), (ax, -lico), (ax, lico), (-ax, lico)], 0, KAMIEN)
    for s in (1, -1): pole_z(-ax, ax, s * by * .52, s * (by * .52 - 9), DOL + .5, FARBA_T); P.kostka(-ax, ax, *sorted((s * (lico - 26), s * lico)), 0, 14, KOSC, 5); _pas_ostrzegawczy(-ax, ax, s * (by * .86), s * (by * .86 + (16 if duzy else 8)), DOL + .4, 24.0, s)
    for x in np.linspace(-a * .8, a * .8, 4):
        for y in (-by * .72, by * .72): w.drum(x, y, DOL, 19, 10, KOSC, 7, 22); w.drum(x, y, DOL + 10, 13, 26, TYT, 7); w.drum(x, y, DOL + 36, 16, 5, MOS, 7)      # zderzaki na dnie, 1,3 km pod pokładem


def _drabina_szybu(F, u, v0, v1):
    for d in (-4, 4): F.kostka(u + d - .8, u + d + .8, v0, v1, 8, 10, SAT)
    v = np.arange(v0 + 14, v1, 14.0); P, f = [], []
    for q in v: o = len(P); P += list(F.p(np.array([(u - 4, q - .6), (u + 4, q - .6), (u + 4, q + .6), (u - 4, q + .6)]), 9.4)); f.append((o, o + 1, o + 2, o + 3))
    f = np.array(f); R.dodaj(np.array(P), f[:, ::-1] if F.lustro else f, K(SAT), None, 1)


def _plyta_pomostu(a, b, uklad, stopy):
    """Płyta pomostu: posadzka z oznaczeniami, turkusowa krawędź, pod spodem ruszt belek i stopy na prowadnicach."""
    kostka(-a, a, -b, b, Z - 38, Z - .4, TYT, 0, True); P = Lico((0, 0, Z), (1, 0, 0), (0, 1, 0), (0, 0, 1)); P.plyta([(-a, -b), (a, -b), (a, b), (-a, b)], -.2, w.slab)
    for s in (1, -1):
        P.kostka(-a, a, *sorted((s * b, s * (b - 5))), -.2, 1.4, MOS); P.kostka(-a + 8, a - 8, *sorted((s * (b - 9), s * (b - 12))), -.2, 1.2, TURKUS)
        P.kostka(*sorted((s * a, s * (a - 5))), -b, b, -.2, 1.0, MOS)
        n = max(4, round(2 * a / 240))
        for i in range(n):                                                   # pasy ostrzegawcze przy krawędzi
            x = -a + (i + .5) * 2 * a / n
            for k in range(4): P._dodaj(P.p(np.array([(x - 36 + k * 18, s * (b - 22)), (x - 27 + k * 18, s * (b - 22)), (x - 18 + k * 18, s * (b - 34)), (x - 27 + k * 18, s * (b - 34))][::s]), .5), [(0, 1, 2, 3)], K(ZOLTY), 1)
    for y in uklad: kostka(-a + 6, a - 6, y - 11, y + 11, Z - 118, Z - 38, KOSC, 0, True)
    for x in np.linspace(-a + 30, a - 30, max(3, round(2 * a / 300) + 1)): kostka(x - 9, x + 9, -b + 8, b - 8, Z - 92, Z - 38, TECHN, 0, True)
    for x in stopy:
        for s in (1, -1): kostka(x - 34, x + 34, s * (b - 30), s * (b + 10), Z - 190, Z - 60, PORC, 6, True); kostka(x - 26, x + 26, s * (b + 4), s * (b + 13), Z - 178, Z - 74, MIEDZ, 1, True)


# ── Winda gracza: 1940 × 1040 m ──
GA, GB, G_PROW, G_WREG = 970.0, 520.0, (-640.0, -210.0, 210.0, 640.0), (-850.0, -425.0, 0.0, 425.0, 850.0)
G_CEWEK = 74


def gracza(): _rama(GA, GB); _szyb(GA, GB, 600.0, G_WREG, G_PROW, (490.0, -985.0)); return przesun(zbierz_bufor('winda gracza'), 0, M.SZYNA)


def gracza_pomost():
    import eksport_gry as E
    import szyny_lewa as S
    dno = -M.SPOD_POKLADU + 1.0; q = []
    szyny._glowna(G_CEWEK, dno, -GA, GA, .8); P = szyny.profil_glowny(dno)[0]
    for s in (1, -1): wielobok(np.column_stack([np.full(len(P), s * GA), P]), PORC, (s, 0, 0)); S.czolo_klingi(P, s * GA, s)
    q.append(E.dwustronne_porecze(zbierz_bufor('klinga pomostu'), 2 * GA)); S.cokol(-GA, GA, dno, .4); q.append(zbierz_bufor('cokół pomostu')); _plyta_pomostu(GA - 5, GB - 5, (-470, -250, 0, 250, 470), G_PROW); q.append(zbierz_bufor('płyta pomostu')); dy = lambda t: przesun(t, 0, M.SZYNA)
    ws = {'bryla': dy(sklej(q)), 'fala': dy(E.paski('LP', G_CEWEK, -GA, GA))}; _plyta_pomostu(GA - 5, GB - 5, (-470, 470), ()); pl = zbierz_bufor('płyta pomostu')
    pr = E.warstwy_z([E.szyny_z_przekroju(1, dno, 'L', -GA, GA)])['bryla']; ws['poziom1'] = dy(sklej([pr, pl])); kostka(-GA + 5, GA - 5, -GB + 5, GB - 5, Z - 90, Z, w.slab); d = zbierz_bufor('płyta z daleka'); ws['poziom2'] = dy(sklej([E.warstwy_z([E.szyny_z_przekroju(2, dno, 'L', -GA, GA)])['bryla'], d])); return ws


def _skrzydlo(a, y0, y1, duze=True):
    """Skrzydło klapy: porcelanowe pole w mosiężnej ramie ze ściętymi narożami, pasy ostrzegawcze przy szwie, znak windy z mosiądzu, kratka przy zawiasach; pod spodem
    żebra i dźwigar."""
    P = Lico((0, 0, Z), (1, 0, 0), (0, 1, 0), (0, 0, 1)); kostka(-a, a, y0, y1, Z - 20, Z - .3, TYT, 0, True); P.plyta([(-a, y0), (a, y0), (a, y1), (-a, y1)], -.2, GRA); sz = y1 - y0; n = 4 if duze else 2; pw = 20.0 if duze else 14.0
    P.kostka(-a, a, y0, y0 + 4, -.2, 1.2, MOS); P.kostka(-a, a, y1 - 4, y1, -.2, 1.0, MOS); [P.kostka(*sorted((s * a, s * (a - 4))), y0, y1, -.2, 1.0, MOS) for s in (1, -1)]; _pas_ostrzegawczy(-a + 6, a - 6, y0 + 6, y0 + 6 + pw, Z + .3, 40.0 if duze else 20.0)
    v0, v1 = y0 + pw + 10, y1 - (34 if duze else 20); c = 22.0 if duze else 12.0
    for i in range(n):                                                       # cztery wielkie arkusze ze ściętymi narożami, między nimi ciemna szczelina
        u0, u1 = -a + 8 + i * (2 * a - 16) / n + 2.5, -a + 8 + (i + 1) * (2 * a - 16) / n - 2.5; q = np.array([(u0 + c, v0), (u1 - c, v0), (u1, v0 + c), (u1, v1 - c), (u1 - c, v1), (u0 + c, v1), (u0, v1 - c), (u0, v0 + c)]); P.plyta(q, .5, K(PORC if i % 2 else KOSC, .97)); [P.kostka(x - 4, x + 4, y - 4, y + 4, .5, 1.6, MOS, 1) for x in (u0 + c * 1.5, u1 - c * 1.5) for y in (v0 + c, v1 - c)]
    for x in np.arange(-a + 14, a - 13.9, 60.0 if duze else 48.0): P.kostka(x, min(x + (44 if duze else 34), a - 8), v1 + 6, y1 - 7, -.2, .6, w.vent)
    if duze: malowany('WINDA', 480, (v0 + v1) / 2, Z + 1.4, 0, MOS) if 0 else P.napis('WINDA', a * .5, (v0 + v1) / 2, min(118.0, (v1 - v0) * .62), MOS, 1.4)
    for x in np.linspace(-a + 20, a - 20, 9 if duze else 5): kostka(x - 6, x + 6, y0 + 6, y1 - 6, Z - 40, Z - 20, TECHN, 0, True)


def gracza_klapa(): _skrzydlo(GA - 3, 1.0, GB / 2 - .5); return przesun(zbierz_bufor('klapa windy gracza'), 0, M.SZYNA)


# ── Winda statków kolejki: 660 × 360 m ──
SA, SB, S_PROW, S_WREG = 330.0, 180.0, (-170.0, 170.0), (-300.0, 0.0, 300.0)


def statkow(): _rama(SA, SB, False); _szyb(SA, SB, 232.0, S_WREG, S_PROW, (176.0, -1230.0)); return przesun(zbierz_bufor('winda statków'), 0, M.KOLEJKA)


def statkow_pomost():
    import eksport_gry as E
    import szyny_lewa as S
    z = M.Z_KOLEJKI; n = 26; q = przesun(S._mala(-SA, SA, n), 0, 0, z); kostka(-SA, SA, -132, 134, Z, Z + 46.5, KOSC, 6); [kostka(-SA + 4, SA - 4, s * 135, s * 137, Z + 30, Z + 34, CIEPLO_S) for s in (1, -1)]; _plyta_pomostu(SA - 4, SB - 4, (-150, 0, 150), S_PROW); P = szyny.profil_wewn()[0] - (szyny.Y_WEWN, -z)
    for s in (1, -1): wielobok(np.column_stack([np.full(len(P), s * SA), P]), PORC, (s, 0, 0))
    pl = zbierz_bufor('pomost statków'); f = przesun(E.paski('W', n, -SA, SA), 0, -szyny.Y_WEWN, z); f[2][:, 2] = 1.0; dy = lambda t: przesun(t, 0, M.KOLEJKA); ws = {'bryla': dy(sklej([q, pl])), 'fala': dy(f)}
    kostka(-SA, SA, -132, 134, Z, Z + 46.5, KOSC); kostka(-SA + 4, SA - 4, -SB + 4, SB - 4, Z - 90, Z, w.slab); d = zbierz_bufor('płyta z daleka')
    for p in (1, 2): ws[f'poziom{p}'] = dy(sklej([przesun(E.warstwy_z([E.szyny_z_przekroju(p, None, 'W', -SA, SA)])['bryla'], 0, -szyny.Y_WEWN, z), d]))
    return ws


def statkow_klapa(): _skrzydlo(SA - 2, 1.0, SB - 1.5, False); return przesun(zbierz_bufor('klapa windy statków'), 0, M.KOLEJKA)


# Ruch: skrzydła [[przesunięcie zamkniętego po y, obrót o 180°, droga w bok po otwarciu, o ile niżej w kieszeni]], pomost na dole [m]
RUCH = {
    'winda-gracza': dict(pomost=-1100.0, klapy=[[0, 0, 522, -26], [GB / 2, 0, 262, -4], [0, 1, 522, -26], [GB / 2, 1, 262, -4]], czasKlap=1.2, czasPomostu=5.5),
    'winda-statkow': dict(pomost=-1100.0, klapy=[[0, 0, 184, -4], [0, 1, 184, -4]], czasKlap=.8, czasPomostu=4.0),
}
