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
    z = np.arange(np.ceil((x0 + .5) / H.zebro) * H.zebro, x1 - .5, H.zebro) if False else np.array([(i - 3.5) * H.zebro for i in range(8)]); z = z[(z > x0) & (z < x1)]
    for x in z: zebro(b, x, 9.0, 13.0, 5.0, KAMIEN_J, MOSIADZ, n)
    if detal > 0:
        co = H.zebro / (5 if detal > 1 else 2); s = np.arange(np.ceil(x0 / co - 1e-6), np.floor(x1 / co + 1e-6) + 1) * co + (0 if detal > 1 else 0); s = [x for x in s if np.abs(z - x).min(initial=1e9) > 6 and x0 < x < x1]
        for x in s: zebro(b, x, 1.5, 3.2, 1.0, MOSIADZ, MOSIADZ, n, False)
    k = np.linspace(0, PI, (21 if detal > 1 else 11) if detal else 7)[1:-1]
    for q in k:
        a, c = luk(np.array([q]), 1.6)[0], luk(np.array([q]), -1.6)[0]; d = a - c; d = d / np.linalg.norm(d); u = A(-d[1], d[0]) * (1.6 if abs(q - PI / 2) > .1 else 5.0)
        b.profil([a - u, a + u, c + u, c - u], x0, x1, KAMIEN_J if abs(q - PI / 2) < .1 else MOSIADZ, czapki=False)


def podloga(b, x0=-P2, x1=P2, detal=2):
    """Osiem torów i cztery szerokie perony, wezgłowia sklepienia z cokołem i galerią."""
    z = H.z; h = z + PER; r = []; g = H.g0
    for i in range(4):
        a, c = H.tory[2 * i], H.tory[2 * i + 1]; r += [('peron' if i else 'peron', g, a - 12), ('tor', a - 12, a + 12), ('peron', a + 12, c - 12), ('tor', c - 12, c + 12)]; g = c + 12
    r.append(('peron', g, H.g1))
    from sciana import poklad
    poklad(b, 2, x0, x1, [(q, a + 0.0, c + 0.0) for q, a, c in r], detal=False, lico=False) if False else tory_i_perony(b, r, z, x0, x1)
    for s, g in ((-1, H.g0), (1, H.g1)):                                       # wezgłowia: ściana z łukami od kanału i od mola
        y = lambda d: g + s * d
        p = [(y(-16), h), (y(-16), H.wezglowie - 4), (y(-10), H.wezglowie), (y(14), H.wezglowie), (y(20), H.wezglowie - 6), (y(20), z - 4)]
        b.profil(p if s > 0 else p[::-1], x0, x1, [KAMIEN, KAMIEN_J, KAMIEN_J, KAMIEN_J, KAMIEN] if s > 0 else [KAMIEN, KAMIEN_J, KAMIEN_J, KAMIEN_J, KAMIEN], zamkniety=False)
        for q in (y(20.3),): b.profil([(q, H.wezglowie - 12), (q, H.wezglowie - 9)][:: 1 if s < 0 else -1], x0, x1, LAMPA, zamkniety=False)
        b.profil([(y(-16.2), h + 2), (y(-16.2), h + 13)][:: 1 if s > 0 else -1], x0, x1, CIEPLE, zamkniety=False)
        if detal:
            n = 32; u = -P2 + (np.arange(n) + .5) * L / n; u = u[(u > x0) & (u < x1)]
            if s < 0: b.skrzynie(np.column_stack([u, 0 * u + y(20) - 2, 0 * u + z]), (5, 4, H.wezglowie - 6 - z), KAMIEN_J, 'z- g+')


def tory_i_perony(b, pasy, z, x0, x1):
    h = z + PER
    for r, a, c in pasy:
        if r == 'peron': b.profil([(a, h), (c, h)], x0, x1, POSADZKA, zamkniety=False); continue
        m = (a + c) / 2; b.profil([(a, h), (a, z), (c, z), (c, h)], x0, x1, [KAMIEN_C, TOROWISKO, KAMIEN_C], zamkniety=False)
        b.profil([(m - 3.4, z), (m - 2.6, z + 1.9), (m + 2.6, z + 1.9), (m + 3.4, z)], x0, x1, [STAL, GRAFIT, STAL], zamkniety=False)
        for q in (m - 4.4, m + 4.0): b.profil([(q, z + .06), (q + .4, z + .06)], x0, x1, CYJAN, zamkniety=False)
        for q, d in ((a, -1), (c, 1)):
            p = sorted((q + d * .25, q + d * .75)); b.profil([(p[0], h + .03), (p[1], h + .03)], x0, x1, LAMPA, zamkniety=False)
            p = sorted((q + d * 1.0, q + d * 2.8)); b.profil([(p[0], h + .02), (p[1], h + .02)], x0, x1, POSADZKA_C, zamkniety=False)


def kladka(b, x, detal=2):
    """Poprzeczna galeria nad torami (66 m nad peronem): ruchomy chodnik, tablice na całą szerokość, schody na każdy peron."""
    z = H.z + 46; g0, g1 = H.g0 + 4, H.g1 - 4; w = 17.0
    b.profil([(x - w, z - 7), (x + w, z - 7), (x + w, z), (x - w, z)], 0, 1, KAMIEN) if False else b.pudlo(x - w, x + w, g0, g1, z - 7, z, KAMIEN_J)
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
