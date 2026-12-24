# WIELKA HALA na koronie ściany po stronie kosmosu: szklane sklepienie 880 m rozpiętości nad ośmioma torami. Pole 946 m, żebro co 118 m.
import numpy as np
from siatka import A, PI, Bufor
from barwy import *
from drobne import *
from sciana import P2, gwiazda, kolumna, styki
from wymiary import L, PER, W

H = W.hala
GS, RG, RZ = (H.g0 + H.g1) / 2, (H.g1 - H.g0) / 2, H.strzalka


def luk(t, e=0.0):
    """Punkt osi sklepienia: t od 0 (kanał) do π (kosmos), e — odsunięcie na zewnątrz."""
    n = np.stack([-np.cos(t) / RG, np.sin(t) / RZ], -1); n /= np.linalg.norm(n, axis=-1, keepdims=True)
    return np.stack([GS - RG * np.cos(t), H.wezglowie + RZ * np.sin(t)], -1) + n * np.reshape(e, (-1, 1) if np.ndim(e) else ())


def zebro(b, x, szer, wys, wyst, m, m2, n=40, lampa=True):
    """Dźwigar łukowy o skrzynkowym przekroju, wystający `wyst` ponad szybę."""
    t = np.linspace(0, PI, n + 1); o, w = luk(t, wyst), luk(t, wyst - wys); h = szer / 2; q = lambda a, dx: np.column_stack([np.full(len(a), x + dx), a])
    b.siec(np.stack([q(w, -h), q(o, -h), q(o, h), q(w, h)], 1)[::-1], [m, m2, m], True); b.siec(np.stack([q(w, h), q(w, -h)], 1)[::-1], m2)
    if lampa: b.siec(np.stack([q(luk(t, wyst - wys - .3), h * .35), q(luk(t, wyst - wys - .3), -h * .35)], 1)[::-1], LAMPA)


def sklepienie(b, x0, x1, detal=2, szyby=True):
    """Szyby, żebra główne, szprosy i płatwie na odcinku; żebra główne stoją na wielokrotnościach 118 m od środka pola."""
    n = 40 if detal > 1 else 20 if detal else 12; t = np.linspace(0, PI, n + 1)
    if szyby:
        p = luk(t); b.siec(np.stack([np.column_stack([np.full(n + 1, u), p]) for u in (x0, x1)], 1)[::-1], SZYBA, True)
    z = np.array([(i - 3.5) * H.zebro for i in range(8)]); z = z[(z > x0) & (z < x1)]
    for x in z: zebro(b, x, 9.0, 13.0, 4.0, KAMIEN_J, KAMIEN_J, n); zebro(b, x, 3.4, 2.4, 6.2, MOSIADZ, MOSIADZ, n, False)
    if detal > 0:
        co = H.zebro / (3 if detal > 1 else 2); s = np.arange(np.ceil(x0 / co - 1e-6), np.floor(x1 / co + 1e-6) + 1) * co + (co / 2 if detal > 1 else 0); s = [x for x in s if np.abs(z - x).min(initial=1e9) > 6 and x0 < x < x1]
        for x in s: zebro(b, x, 1.3, 3.0, .9, MOSIADZ_C, MOSIADZ_C, n, False)
    k = np.linspace(0, PI, (15 if detal > 1 else 9) if detal else 7)[1:-1]
    for q in k:
        a, c = luk(np.array([q]), 1.6)[0], luk(np.array([q]), -1.6)[0]; d = a - c; d = d / np.linalg.norm(d); u = A(-d[1], d[0]) * (1.6 if abs(q - PI / 2) > .1 else 5.0)
        b.profil([a - u, a + u, c + u, c - u], x0, x1, KAMIEN_J if abs(q - PI / 2) < .1 else MOSIADZ_C, czapki=False)


def antresola(b, x0=-P2, x1=P2, detal=2):
    """Górne tory: po obu stronach hali estakada przy samym wezgłowiu, z wąską galerią nad peronami i rzędem mosiężnych kolumn."""
    for g, s in zip(H.gorneTory, (1, -1)):
        z = H.gorneZ; y = lambda d: g + s * d; Q = lambda p, m, **k: b.profil(p if s > 0 else p[::-1], x0, x1, m if s > 0 or not isinstance(m, list) else m[::-1], zamkniety=False, **k)
        Q([(y(-15), z - 5), (y(14.5), z - 5), (y(18), z - 3.4), (y(18), z + PER + .1), (y(17.4), z + PER + .1), (y(17.4), z + PER), (y(11), z + PER), (y(11), z), (y(-11), z), (y(-11), z + PER), (y(-15), z + PER)][::-1], [KAMIEN_C, KAMIEN_J, KAMIEN_J, MOSIADZ, KAMIEN_J, POSADZKA, KAMIEN_C, TOROWISKO, KAMIEN_C, KAMIEN_J][::-1])
        Q([(y(-3.4), z), (y(-2.6), z + 1.9), (y(2.6), z + 1.9), (y(3.4), z)][::-1], [STAL, GRAFIT, STAL])
        for q in (-4.4, 4.0): b.kw([[(x0, y(q) if s > 0 else y(q + .4), z + .06), (x1, y(q) if s > 0 else y(q + .4), z + .06), (x1, y(q + .4) if s > 0 else y(q), z + .06), (x0, y(q + .4) if s > 0 else y(q), z + .06)]], CYJAN)
        a, c = sorted((y(18.06), y(18.06))); f = [(x0, a, z - .4), (x1, a, z - .4), (x1, a, z + .8), (x0, a, z + .8)]; b.kw([f if s < 0 else f[::-1]], LAMPA)
        a, c = sorted((y(6), y(8))); b.kw([[(x0, a, z - 5.1), (x0, c, z - 5.1), (x1, c, z - 5.1), (x1, a, z - 5.1)]], BIALE)
        if not detal: continue
        b.profil([(y(17.5), z + PER), (y(17.5), z + PER + 1.15), (y(17.9), z + PER + 1.15), (y(17.9), z + PER)], x0, x1, MOSIADZ, czapki=False)
        for x in np.arange(np.ceil((x0 + 1) / 59.12) * 59.12 - 29.56, x1, 59.12):
            if not x0 + 2 < x < x1 - 2: continue
            h = z - 5 - (H.z + PER); b.toczenie((x, y(14), H.z + PER), [(3.0, 0), (3.0, 1.6), (1.6, 2.4), (1.4, h * .80), (2.0, h * .86), (4.4, h)], [KAMIEN_J, MOSIADZ, KAMIEN, MOSIADZ, KAMIEN_J], 10 if detal > 1 else 5)


def podloga(b, x0=-P2, x1=P2, detal=2):
    """Osiem torów i cztery szerokie perony, wezgłowia sklepienia z cokołem i galerią."""
    z = H.z; h = z + PER; r = []; g = H.g0
    for i in range(4):
        a, c = H.tory[2 * i], H.tory[2 * i + 1]; r += [('peron' if i else 'peron', g, a - 12), ('tor', a - 12, a + 12), ('peron', a + 12, c - 12), ('tor', c - 12, c + 12)]; g = c + 12
    r.append(('peron', g, H.g1))
    tory_i_perony(b, r, z, x0, x1, detal); antresola(b, x0, x1, detal)
    for s, g in ((-1, H.g0), (1, H.g1)):                                       # wezgłowia: ściana z łukami od kanału i od mola
        y = lambda d: g + s * d
        p = [(y(-16), h), (y(-16), H.wezglowie - 4), (y(-10), H.wezglowie), (y(14), H.wezglowie), (y(20), H.wezglowie - 6), (y(20), z - 4)]
        b.profil(p if s > 0 else p[::-1], x0, x1, [KAMIEN, KAMIEN_J, KAMIEN_J, KAMIEN_J, KAMIEN] if s > 0 else [KAMIEN, KAMIEN_J, KAMIEN_J, KAMIEN_J, KAMIEN], zamkniety=False)
        for q in (y(20.3),): b.profil([(q, H.wezglowie - 12), (q, H.wezglowie - 9)][:: 1 if s < 0 else -1], x0, x1, LAMPA, zamkniety=False)
        b.profil([(y(-16.2), h + 2), (y(-16.2), h + 13)][:: 1 if s > 0 else -1], x0, x1, CIEPLE, zamkniety=False)
        if detal:
            n = 32; u = -P2 + (np.arange(n) + .5) * L / n; u = u[(u > x0) & (u < x1)]
            if s < 0: b.skrzynie(np.column_stack([u, 0 * u + y(20) - 2, 0 * u + z]), (5, 4, H.wezglowie - 6 - z), KAMIEN_J, 'z- g+')


Z_MEBLAMI = [True]                         # w grze wyposażenie peronów jest osobną częścią (`meble`): widać je krócej niż halę


def meble(detal=2):
    b = Bufor(); h = H.z + PER; [wyspy(b, (H.tory[i] + H.tory[i + 1]) / 2, h, -P2, P2, detal) for i in range(7)]; return b


def tory_i_perony(b, pasy, z, x0, x1, detal=2):
    h = z + PER
    for r, a, c in pasy:
        if r == 'peron' and c - a > 50:                                          # oś peronu: ciemny marmur, na nim rząd kul światła
            m = (a + c) / 2; b.profil([(m - 3, h + .02), (m + 3, h + .02)], x0, x1, POSADZKA_C, zamkniety=False)
            if Z_MEBLAMI[0]: wyspy(b, m, h, x0, x1, detal)
    for r, a, c in pasy:
        if r == 'peron': b.profil([(a, h), (c, h)], x0, x1, POSADZKA, zamkniety=False); continue
        m = (a + c) / 2; b.profil([(a, h), (a, z), (c, z), (c, h)], x0, x1, [KAMIEN_C, TOROWISKO, KAMIEN_C], zamkniety=False)
        b.profil([(m - 3.4, z), (m - 2.6, z + 1.9), (m + 2.6, z + 1.9), (m + 3.4, z)], x0, x1, [STAL, GRAFIT, STAL], zamkniety=False)
        for q in (m - 4.4, m + 4.0): b.profil([(q, z + .06), (q + .4, z + .06)], x0, x1, CYJAN, zamkniety=False)
        for q, d in ((a, -1), (c, 1)):
            p = sorted((q + d * .25, q + d * .75)); b.profil([(p[0], h + .03), (p[1], h + .03)], x0, x1, LAMPA, zamkniety=False)
            p = sorted((q + d * 1.0, q + d * 2.8)); b.profil([(p[0], h + .02), (p[1], h + .02)], x0, x1, POSADZKA_C, zamkniety=False)


def wyspy(b, m, h, x0, x1, detal):
    """Środek szerokiego peronu: na zmianę ogród z ławą, zejście na niższe poziomy pod szklanym daszkiem i pawilon; między nimi kandelabry."""
    co = 118.2475; nr = int(m)
    for i in range(8):
        x = (i - 3.5) * co
        if not x0 < x < x1: continue
        typ = (i * 3 + nr // 100) % 4
        if abs(x) < 40 and typ == 2: typ = 0
        if typ in (0, 3):                                                      # ogród: kamienna misa z drzewami i ławą dookoła
            a, d = (27, 9) if typ == 0 else (17, 13); o = [(x + a * np.cos(t), m + d * np.sin(t)) for t in np.linspace(0, 2 * PI, (20 if detal > 1 else 10) + 1)[:-1]]; w = lambda k: [(x + (u - x) * k, m + (v - m) * k) for u, v in o]
            b.slup([(w(1.06), h), (w(1.06), h + .5), (w(.98), h + .5), (w(.98), h + 1.3), (w(.94), h + 1.3), (w(.94), h + 1.0)], [DREWNO, DREWNO, KAMIEN_J, KAMIEN_J, KAMIEN_J], dol=False, gora=False); b.wielokat([(*q, h + 1.0) for q in w(.94)], ZIELEN)
            for k in range(7 if detal > 1 else 3): t = k * 2.4; r = np.sqrt((k + .4) / 7.5); drzewo(b, x + a * .82 * r * np.cos(t), m + d * .78 * r * np.sin(t), h + 1, 11 + 5 * ((k * 7 + i) % 4) / 3, ('palma', 'daktylowiec', 'palma', 'platan', 'krzew', 'bananowiec', 'palma')[k])
        elif typ == 1:                                                         # zejście: schody w dół w kamiennej ramie, daszek jak muszla nad wejściem
            b.pudlo(x - 25, x + 25, m - 7.6, m - 6.6, h, h + 1.2, KAMIEN_J, 'z-'); b.pudlo(x - 25, x + 25, m + 6.6, m + 7.6, h, h + 1.2, KAMIEN_J, 'z-'); b.kw([[(x - 25, m - 6.6, h + .04), (x + 25, m - 6.6, h + .04), (x + 25, m + 6.6, h + .04), (x - 25, m + 6.6, h + .04)]], GRAFIT)
            for s in (-1, 1): b.kw([[(x + s * 23, m - 6, h + .08), (x + s * 23, m + 6, h + .08), (x + s * 3, m + 6, h + .08), (x + s * 3, m - 6, h + .08)][:: -1 if s > 0 else 1][::-1]], CIEPLE)
            n = 12 if detal > 1 else 5; t = np.linspace(0, PI, n + 1); P = np.stack([np.stack([0 * t + u, m - 8.6 * np.cos(t), h + 3.6 + 6.2 * np.sin(t)], 1) for u in (x - 27, x + 27)], 1); b.siec(P[::-1], SZYBA if detal > 1 else SZKLO_M, True)
            for u in np.linspace(x - 26, x + 26, 7 if detal > 1 else 2): b.lamana(np.concatenate([[(u, m - 8.7, h)], np.stack([0 * t + u, m - 8.7 * np.cos(t), h + 3.7 + 6.2 * np.sin(t)], 1), [(u, m + 8.7, h)]]), .8, .7, MOSIADZ, gora=(1, 0, 0))
        else: b.wstaw(pawilon(detal), [(x, m, h)])
    if detal:
        for x in np.arange(np.ceil((x0 + 1) / 59.12) * 59.12, x1 - 1, 59.12):
            for s in (-1, 1): b.wstaw(kandelabr(detal), [(x, m + s * 27, h, 0, .74)])


@bufor
def kandelabr(b, detal=2):
    """Wysoki kandelabr hali: kanelowany trzon, trzy ramiona i kula na szczycie."""
    n = 6 if detal > 1 else 4; b.toczenie((0, 0, 0), [(1.7, 0), (1.7, 1.0), (.62, 2.4), (.40, 14.8), (.26, 19)] if detal > 1 else [(1.3, 0), (.4, 2.4), (.3, 19)], [KAMIEN_J, KAMIEN_J, MOSIADZ, MOSIADZ] if detal > 1 else MOSIADZ, n)
    for i in range(3 if detal > 1 else 0): a = i * 2.094; c, d = np.cos(a), np.sin(a); b.lamana([(0, 0, 14.8), (c * 2.2, d * 2.2, 14.2), (c * 3.4, d * 3.4, 15.8)], .3, .3, MOSIADZ); kula(b, c * 3.4, d * 3.4, 17.0, 1.25, KLOSZ, 7, 4)
    kula(b, 0, 0, 20.6, 1.9 if detal > 1 else 2.6, KLOSZ, 9 if detal > 1 else 4, 5 if detal > 1 else 2)


@bufor
def pawilon(b, detal=2):
    """Pawilon na peronie: kawiarnia i kasy w szkle, wygięty dach z granatowym otokiem, zegar i napis."""
    l, d, n = 22.0, 8.0, 14 if detal > 1 else 6; t = np.linspace(0, 2 * PI, 2 * n + 1)[:-1]; o = lambda k, e=0: [(k * (l + e) * np.sign(np.cos(q)) * abs(np.cos(q)) ** .55, k * (d + e) * np.sign(np.sin(q)) * abs(np.sin(q)) ** .75) for q in t]
    b.slup([(o(1.0), 0), (o(1.0), .9)], GRANAT, dol=False, gora=False); b.slup([(o(.985), .9), (o(.985), 6.0)], CIEPLE, dol=False, gora=False); b.slup([(o(1.0, 1.6), 6.0), (o(1.0, 2.4), 6.6), (o(1.0, 2.4), 7.6), (o(1.0, 1.4), 8.2), (o(.6, 1.4), 9.4)], [KAMIEN_J, GRANAT, KAMIEN_J, KAMIEN_J]); b.slup([(o(1.0, 2.5), 6.75), (o(1.0, 2.5), 7.1)], LAMPA, dol=False, gora=False)
    if detal > 1:
        P = np.array(o(1.0)); b.skrzynie(np.column_stack([P, np.full(len(P), .9)]), (.34, .34, 5.1), MOSIADZ, 'z- z+'); b.wstaw(zegar_peronowy(2.6, 14), [(0, 0, 0)])
        for s in (-1, 1):
            for x in (-14, -5, 5, 14): b.toczenie((x, s * 13.5, 0), [(.9, 0), (.12, .1), (.12, 1.05), (1.0, 1.05), (1.0, 1.15), (0, 1.15)], MOSIADZ, 8); b.toczenie((x, s * 13.5, 0), [(.06, 1.1), (.06, 3.0), (2.4, 2.9), (0, 3.7)], (MOSIADZ, KAMIEN_J, GRANAT), 8)


def kladka(b, x, detal=2):
    """Poprzeczna galeria nad torami (66 m nad peronem): ruchomy chodnik, tablice na całą szerokość, schody na każdy peron."""
    z = H.z + 46; g0, g1 = H.g0 + 4, H.g1 - 4; w = 17.0
    b.pudlo(x - w, x + w, g0, g1, z - 7, z, KAMIEN_J)
    b.kw([[(x - w + 1, g0, z + .05), (x + w - 1, g0, z + .05), (x + w - 1, g1, z + .05), (x - w + 1, g1, z + .05)]], POSADZKA)
    for s in (-1, 1):
        q = x + s * (w + .15); P = [(q, g0 + 14, z - 9.5), (q, g1 - 14, z - 9.5), (q, g1 - 14, z + 1.0), (q, g0 + 14, z + 1.0)]; b.kw([P if s > 0 else P[::-1]], TABLICA); b.pudlo(min(q, q - s * .8), max(q, q - s * .8), g0, g1, z + 1.0, z + 1.8, MOSIADZ); b.pudlo(min(q, q - s * .8), max(q, q - s * .8), g0, g1, z - 10.3, z - 9.5, MOSIADZ)
    for g in H.perony:
        for s in (-1, 1): schody_ruchome(b, x + s * (w + 84), x + s * (w + 4), g, H.z + PER, z, 5.0, 2, False); b.pudlo(x + s * w - 3, x + s * w + 3, g - 3, g + 3, H.z + PER, z - 7, KAMIEN, 'z- z+', faza=.8)


def hala(detal=2, z_kladka=True):
    b = Bufor(); sklepienie(b, -P2, P2, detal); podloga(b, detal=detal)
    if z_kladka: kladka(b, 0, detal)
    return b


def czolo_hali(detal=2):
    """Fasada na końcu hali: wachlarz szprosów w łuku, granatowa archiwolta z mosiądzem. Leży w x = 0, licem ku −x."""
    b = Bufor(); n = 48 if detal > 1 else 24; t = np.linspace(0, PI, n + 1); X = lambda p, x: np.column_stack([np.full(len(p), x), p])
    for x0, x1, a, c, m in ((-14, 22, 26, -16, KAMIEN_J), (-20, -14, 20, 4, GRANAT), (-23, -14, 26, 20, MOSIADZ), (-23, -14, 4, -2, MOSIADZ)):
        o, w = luk(t, a), luk(t, c); b.siec(np.stack([X(w, x0), X(o, x0)], 1)[::-1], m); b.siec(np.stack([X(o, x0), X(o, x1)], 1)[::-1], m, True); b.siec(np.stack([X(w, x1), X(w, x0)], 1)[::-1], m, True); b.siec(np.stack([X(o, x1), X(w, x1)], 1)[::-1], m)
    c = A(GS, H.z + 60); p = luk(t, -16); q = np.column_stack([p[:, 0], np.full(n + 1, H.wezglowie)]); b.siec(np.stack([X(q, 0), X(p, 0)], 1)[::-1], GALERIA)
    k = np.linspace(0, PI, 26)[1:-1]; e = luk(k, -14)
    for f0, f1, w in ((.16, 1.0, 3.2),): r = A(GS, H.wezglowie); b.prety(np.column_stack([0 * k - 2, r + (e - r) * f0]), np.column_stack([0 * k - 2, r + (e - r) * f1]), w, 5, MOSIADZ, gora=(1, 0, 0))
    r = A(GS, H.wezglowie)
    for f in (.16, .42, .70): b.lamana(X(r + (luk(t, -14) - r) * f, -2), 6, 3.6, MOSIADZ, gora=(1, 0, 0))
    b.pudlo(-10, 14, H.g0, H.g1, H.wezglowie - 12, H.wezglowie, KAMIEN_J); b.kw([[(-10.2, H.g1 - 20, H.wezglowie - 11), (-10.2, H.g0 + 20, H.wezglowie - 11), (-10.2, H.g0 + 20, H.wezglowie - 1), (-10.2, H.g1 - 20, H.wezglowie - 1)]], TABLICA)
    q = Bufor(); tarcza_zegara(q, 0, 0, 0, 46, obwod=40); q.toczenie((0, 0, 0), [(60, -4), (60, 2), (55, 4), (55, .5)], [KAMIEN_J, KAMIEN_J, GRANAT], 40, 'g'); b.wstaw(q, [(-10, GS, H.wezglowie + 74, -PI / 2)]); return b


if __name__ == '__main__':
    for d in (2, 1, 0): print(d, 'hala', hala(d).trojkaty(), 'czoło', czolo_hali(d).trojkaty())
