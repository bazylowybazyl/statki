# CZOŁO „KLIF” · portale: trzy głębokie, jasne gardła u podnóża klifu. Wstęgi światła z muszli tunelu biegną po ich ścianach i
# rozchylają się ku ustom, więc z daleka prowadzą wzrok do środka. Nad nimi belka haseł, za belką amfiteatr schodzący do dna kanału.
# Otwory przy krawędzi (x = 0) są te same co w bramie na drugim końcu tunelu; ściana przy nich domyka muszlę szybkiego tunelu.
import math
import numpy as np
import warsztat as w
import siatki as R
import struna_muszla as M
import struna_bryly as B
import czolo_klif_wymiary as W
from czolo_klif_bryly import *
import czolo_klif_bryly as C

XU = W.X_PORTALU


def _po(P, u):
    """Punkt obrysu P dla ułamkowego numeru u."""
    i = np.arange(len(P)); return np.stack([np.interp(u, i, P[:, k]) for k in range(P.shape[1])], 1)


def do_wnetrza(P):
    """Normalne obrysu (y, z) idącego od lewej stopy przez klucz do prawej, zwrócone do środka otworu."""
    d = np.gradient(P, axis=0); d /= np.maximum(np.hypot(d[:, 0], d[:, 1]), 1e-9)[:, None]; return np.stack([d[:, 1], -d[:, 0]], 1)


def gardlo(we, us, progi, sw, ampl=44.0, nisko=6.0, zebra_=(.20, .50, .78)):
    """Lejek od otworu `we` (x = 0) do ust `us` (x = XU). `progi` — numery punktów, na których zaczynają się lamele; każda lamela
    zaczyna się wstęgą światła, a potem schodzi do lica, więc wstęgi rosną ku ustom z niczego. W poprzek: fugi płyt i smukłe żebra."""
    ts = np.array([0, .10, .24, .40, .55, .69, .81, .91, 1.0]); u, d, m = [], [], []
    for a, b in zip(progi, progi[1:]):
        n = max(2, int(round((b - a) / 1.6))); s = min(.24, (b - a) * .2); q = np.concatenate([[a, a + s], np.linspace(a + s, b, n + 1)[1:]]); u += list(q); d += [0, 1] + list(1 - (q[2:] - a - s) / (b - a - s)); m += ['sw'] + ['lam'] * (len(q) - 2) + [None]
    u, d = np.array(u), np.array(d); do = ('do', (XU / 2, float(we[:, 0].mean()), W.Z_TORU + 100.0))
    def przekroj(t, ku=0.0, wsz=1.0):
        P = we + (us - we) * t ** 1.9; Q = _po(P, u); n = _po(do_wnetrza(P), u); n /= np.maximum(np.hypot(n[:, 0], n[:, 1]), 1e-9)[:, None]; g = W.gladko(300, 800, Q[:, 1]); o = d * (nisko + (ampl - nisko) * g) * float(W.gladko(0, .5, t)) * (t > 0)
        return np.concatenate([np.full((len(u), 1), XU * t), Q + n * (o + ku * (.28 * (1 - W.gladko(380, 520, Q[:, 1])) + .04 + .96 * W.gladko(770, 980, Q[:, 1])) * wsz)[:, None] + (0, W.Z_TORU)], 1)
    S = np.array([przekroj(t) for t in ts]); pola = [i for i in range(len(u) - 1) if m[i]]; ton = 1 + .05 * (los(3, len(u)).random((len(ts), len(u))) - .5) * 2
    kol = np.array([[K(sw(u[j]), .9 + .9 * ts[i]) if m[j] == 'sw' else K(BIEL if j % 3 else KOSC, ton[i, j]) for j in range(len(u) - 1)] for i in range(len(ts) - 1)])
    for a, b in R_odcinki(pola): plat(S[:, a:b + 2], kol[:, a:b + 1].reshape(-1, 4), do, 34)
    k = S[-1].copy(); br = np.concatenate([np.full((len(u), 1), XU - 2.0), _po(us, u) + _po(do_wnetrza(us), u) * -4 + (0, W.Z_TORU)], 1); k[:, 0] = XU - 1.0; plat(np.stack([k, br], 1), BIEL, (-1, 0, 0), 60)      # czoło lameli przy wardze
    for t in np.arange(1, 15) / 15:                                          # fugi co 113 m
        q = np.stack([przekroj(t, 1.2), przekroj(t + 1.5 / abs(XU), 1.2)], 1)
        for a, b in R_odcinki([i for i in pola if m[i] == 'lam']): plat(q[a:b + 2], GRA, do, 60)
    for t in zebra_:
        w_ = [przekroj(t + dx / abs(XU), h) for dx, h in ((-19, -2), (-15, 24), (-5, 27), (5, 27), (15, 24), (19, -2))]; plat(np.stack(w_, 1), lambda i, j: K((KOSC, MOS, sw(24.0), MOS, KOSC)[j], 1.0 if j != 2 else .7), do, 20)
    return S


def R_odcinki(q):
    q = np.asarray(q); c = np.concatenate([[0], np.nonzero(np.diff(q) > 1)[0] + 1, [len(q)]]); return [(int(q[a]), int(q[b - 1])) for a, b in zip(c, c[1:])]


def warga(us, x0, sw, dol=1.0, gora=1.0, opaska=(250, 430)):
    """Rozchylona warga dookoła ust: ceramiczny wałek z wstęgą światła po wewnętrznej stronie. `dol`, `gora` — szerokość przy stopach i nad łukiem."""
    n = -do_wnetrza(us); h = W.gladko(250, 900, us[:, 1]); s = dol + (gora - dol) * h; pr = [(0, 0, sw), (11, -34, sw), (17, -44, MOS), (22, -46, BIEL), (44, -56, BIEL), (66, -50, BIEL), (80, -30, KOSC), (86, 30, KAMIEN), (86, 124, KAMIEN)]
    P = np.stack([np.concatenate([np.full((len(us), 1), x0 + dx), us + n * (o * s)[:, None] + (0, W.Z_TORU)], 1) for o, dx, _ in pr], 1); plat(P, lambda i, j: K(pr[j][2]), (-1, 0, .001), 40)
    for q in (P[0], P[-1]): B.czapka(q, KOSC, V3(0, 0, -1))
    k = P[:, -1]; z = us + n * (86 * s + 150 * W.gladko(*opaska, us[:, 1]))[:, None] + (0, W.Z_TORU); z = np.concatenate([np.full((len(us), 1), x0 + 124), z], 1)      # kamienna opaska nad łukiem: zakrywa styk wargi z tarasami
    plat(np.stack([k, z, z + V3(70, 0, 0)], 1), lambda i, j: K((KAMIEN, BIEL)[j]), (-1, 0, .001), 40)


def okna_filara(y, n, z0, z1, x0=-1540.0, x1=-90.0, pola=12):
    """Galerie w ścianie gardła: rzędy szkła w kamiennych ramach; n — zwrot ściany po y."""
    F = B.Lico((0, y, W.Z_TORU), (1, 0, 0), (0, 0, 1), (0, n, 0)); d = (x1 - x0) / pola
    for i in range(pola): F.okna(x0 + i * d + 7, x0 + (i + 1) * d - 7, z0, z1, 7.0)
    for z in (z0 - 5, z1): F.kostka(x0, x1, z, z + 5, 0, 13, KOSC, 1.2, True)
    for i in range(pola + 1): F.kostka(x0 + i * d - 7, x0 + i * d + 7, z0, z1, 0, 11, BIEL, 1, True)
    F.kostka(x0, x1, z0 - 13, z0 - 10, 0, 9, CIEPLA); B.porecz([(x0, y + n * 12), (x1, y + n * 12)], W.Z_TORU + z1 + 5, 1.4, 14, None, False)


def prog(y0, y1):
    """Pomost obsługi przed gardłem: poręcz, pasy ostrzegawcze, latarnie i wózki."""
    z, x0 = W.Z_TORU - 660.0, XU - 30.0; n = max(2, int((y1 - y0) // 36)); d = (y1 - y0) / n
    for i in range(n): plyta_podlogi(x0 + 6, x0 + 22, y0 + (i + .1) * d, y0 + (i + .55) * d, z + .6, w.signal)
    B.porecz([(x0 + 2, y0), (x0 + 2, y1)], z, 3.2, 12, SAT, False); plyta_podlogi(x0 + 40, x0 + 44, y0, y1, z + .6, CYJAN)
    for i in range(max(1, int((y1 - y0) // 150))): y = y0 + (i + .5) * 150; skrzynki([(x0 + 90 + 37 * (i % 3), y, z)], [(26, 11, 9)], (w.signal, BIEL, SAT)[i % 3], 2); skrzynki([(x0 + 60, y + 60, z)], [(3, 3, 26)], w.steel); skrzynki([(x0 + 60, y + 60, z + 26)], [(9, 9, 5)], CIEPLA)


def posadzka_tunelu():
    """Posadzka szybkiego tunelu przedłużona do progu gardła. Jej moduł rysuje od osi toru, a czoło ma wysokości bezwzględne."""
    R.z_warsztatu(); k = len(R.B.v); M.podloga(XU - 34, 0.0); R.z_warsztatu()
    for i in range(k, len(R.B.v)): R.B.v[i] = R.B.v[i] + V3(0, 0, W.Z_TORU)


def plyta_podlogi(x0, x1, y0, y1, z, m): czworokaty([[(x0, y0, z), (x1, y0, z), (x1, y1, z), (x0, y1, z)]], m, (0, 0, 1))


# ── Trzy gardła ──
def gardla():
    we, us = W.usta_srodek(); gardlo(we, us, (0, 7, 12, 17, 21, 27, 31, 36, 41, 48), lambda u: DZIEN if 11 < u < 37 else CIEPLA, 46, 5); warga(us, XU, DZIEN, .98, 1.42, (440, 700))
    for s in (-1, 1):
        a, b = W.usta_bok(s); gardlo(a, b, (0, 9, 16, 21, 27, 32, 39, 48), lambda u: CIEPLA, 26, 5); warga(b, XU, CIEPLA, .96, .96)
    for s in (-1, 1):
        okna_filara(s * W.Y_FIL, -s, -230, -90); okna_filara(s * W.Y_FIL, -s, -40, 100); okna_filara(s * W.Y_FIL, -s, 150, 255)
        okna_filara(s * W.Y_LUK, s, 90, 230, -1500, -120, 8); okna_filara(s * W.Y_LUK, s, -180, -20, -1500, -120, 8)
    okna_filara(-W.Y_JAR_PL, 1, -330, -190, -900, -90, 7); okna_filara(-W.Y_JAR_PL, 1, -130, 10, -900, -90, 7)
    posadzka_tunelu()
    for y0, y1 in ((620, 990), (-990, -600), (-1210, -1060), (-2380, -1900)):  # posadzka gardła: jasne płyty z liniami prowadzenia na ciemnej tafli tunelu
        x = np.linspace(XU - 30, -20, 9); z = W.Z_TORU - 668.0 if abs(y0) < 1300 else W.Z_TORU - 619.0
        for i in range(8): plyta_podlogi(x[i] + 5, x[i + 1] - 5, y0, y1, z, K(GARDLO, .10 + .16 * i / 8) if abs(y0) < 1300 else JEZDNIA)
        for y in (y0 + 7, y1 - 7): plyta_podlogi(x[0], x[-1], y - 4, y + 4, z + .8, K(DZIEN if abs(y0) < 1000 else CIEPLA, .9))
    for zn, prof in M._tasma():                                              # czoło posadzki: od jej profilu w dół do progu
        q = np.array([(zn * a, b) for a, b, *_ in prof]); plat(np.stack([np.stack([np.full(len(q), XU - 31.0), q[:, 0], q[:, 1] + W.Z_TORU], 1), np.stack([np.full(len(q), XU - 31.0), q[:, 0], np.full(len(q), W.Z_TORU - 742.0)], 1)], 1), KOSC, (-1, 0, 0), 60)
    czworokaty([[(XU - 31, a, W.Z_TORU - 742), (XU - 31, b, W.Z_TORU - 742), (XU - 31, b, W.Z_TORU + h), (XU - 31, a, W.Z_TORU + h)] for a, b, h in ((-1652, -1430, -372), (1430, 1932, -402))], KAMIEN, (-1, 0, 0))      # czoła postumentów pod klingami bocznymi
    czworokaty([[(XU - 34, a, W.Z_TORU - 742), (XU - 34, b, W.Z_TORU - 742), (XU + 330, b, W.Z_TORU - 742), (XU + 330, a, W.Z_TORU - 742)] for a, b in ((-2560, -474), (505, 1996))], SPOD, (0, 0, -1))      # spód progu
    # próg: czoło posadzki, pod nim zaczynają się zwykłe stropy klifu
    for y0, y1 in ((-2560, -1640), (-1436, -474), (505, 1436), (1922, 1996)): F = B.czolo(XU - 34, -1); F.kostka(y0, y1, W.Z_TORU - 742, W.Z_TORU - 660, -300, 0, BIEL, 6); F.kostka(y0, y1, W.Z_TORU - 724, W.Z_TORU - 716, 0, 5, CIEPLA); F.kostka(y0, y1, W.Z_TORU - 700, W.Z_TORU - 694, 0, 3, MOS); prog(y0, y1)


def sciana_tunelu():
    """Kamienna ściana w poprzek muszli, licem do tunelu: zakrywa wszystko poza trzema otworami."""
    y = np.concatenate([[2799.0], 2794 * np.cos(np.linspace(.05, math.pi / 2, 22)) ** .62]); q, no = M.luk(y); q = q - no * 6; zew = np.concatenate([[(-2790, W.DNO), (2790, W.DNO)], q, (q * (-1, 1))[::-1]]); L = B.czolo(1.0, 1)
    otw = [W.usta_srodek()[0], W.usta_bok(-1)[0], W.usta_bok(1)[0]]; o = []
    for p in otw: p = p.copy(); p[[0, -1], 1] = W.DNO + 1; o.append(p[::-1] + (0, W.Z_TORU))
    L.plyta(zew + (0, W.Z_TORU), 0, KAMIEN, o)
    for p in o: L.pas(p, [(-34, 0, BIEL), (-34, 9, BIEL), (-12, 9, MOS), (-9, 9, CIEPLA), (-2, 7, BIEL), (0, 0, BIEL)], False, 24, w_prawo=True)
    for s in (-1, 1): L.krazek(s * 1262, W.Z_TORU + 566, [(112, 0, KAMIEN), (112, 12, BIEL), (98, 12, MOS), (94, 5, GRA), (0, 5, GRA)], 28); L.godlo(s * 1262, W.Z_TORU + 566, 82, w.enamel, MOS, .8, 5)


# ── Belka haseł i amfiteatr ──
X_BELKI = XU - 116.0
STRZALKA = 150.0                                     # o ile końce belki leżą niżej niż środek


def os_belki(y): return W.BELKA[0] + 66 + POL_EKRANU - (np.asarray(y, float) / W.Y_BELKI) ** 2 * STRZALKA


POL_EKRANU = 130.0                                  # pas haseł 260 m: litery widać już z 29 km


def belka(n=26):
    y = np.linspace(-W.Y_BELKI - 40, W.Y_BELKI + 40, n + 1); z = os_belki(y); nz = np.gradient(z, y); nn = np.stack([-nz, 0 * nz + 1], 1); nn /= np.hypot(nn[:, 0], nn[:, 1])[:, None]; H = POL_EKRANU
    q = lambda x, h: np.stack([np.full(len(y), x), y + nn[:, 0] * h, z + nn[:, 1] * h], 1)
    pr = [(X_BELKI + 330, -H - 66, SPOD), (X_BELKI + 40, -H - 60, CICHA), (X_BELKI + 22, -H - 58, BIEL), (X_BELKI, -H - 44, BIEL), (X_BELKI - 10, -H - 12, MOS), (X_BELKI - 10, -H - 7, KOSC), (X_BELKI - 6, -H, GRA), (X_BELKI + 6, -H, None)]
    gora = [(X_BELKI + 6, H, GRA), (X_BELKI - 6, H, KOSC), (X_BELKI - 10, H + 7, MOS), (X_BELKI - 10, H + 12, BIEL), (X_BELKI, H + 34, BIEL), (X_BELKI + 20, H + 40, CHODNIK), (X_BELKI + 60, H + 40, TRAWA), (X_BELKI + 170, H + 40, CHODNIK), (X_BELKI + 330, H + 40, None)]
    for p in (pr, gora): plat(np.stack([q(x, h) for x, h, _ in p], 1), lambda i, j: K(p[j][2]), ('od', (XU + 900, 0, W.BELKA[0] + 60)), 26)
    plat(np.stack([q(X_BELKI + 7, -H), q(X_BELKI + 7, H)], 1), WNEKA, (-1, 0, 0), 60)      # dno wnęki za ekranem
    kon = np.stack([q(x, h) for x, h, _ in pr + gora], 1)
    for i, ku in ((0, -1), (-1, 1)): a = kon[i]; pole = float((a[:, 0] * np.roll(a[:, 2], -1) - np.roll(a[:, 0], -1) * a[:, 2]).sum()); R.zaslepka(a, KOSC, (pole < 0) != (ku > 0))      # końce belki
    plat(np.stack([q(X_BELKI + 330, H + 40), q(X_BELKI + 330, -H - 66)], 1), KOSC, (1, 0, 0), 60)
    for i in range(0, n + 1, 2):                                             # wsporniki belki: zęby pod spodem i słupki ramy
        c = q(X_BELKI - 11, 0)[i]; skrzynki([(X_BELKI + 60, c[1], c[2] - H - 74)], [(120, 26, 22)], KAMIEN, 3, True)
    kepy([(X_BELKI + 115, a, float(os_belki(a)) + H + 40) for a in np.arange(-2280, 2281, 84)], 21, 9, gesto=True); return y, z, nn


def amfiteatr():
    """Za belką: rzędy widowni i ogrody opadające od jej grzbietu do dna kanału, środkiem spływa woda. Widać je z kanału i z góry."""
    n = 18; za, zb = W.Z_DNA + 4.0, W.BELKA[1] + 4.0; xs = np.linspace(-90, -1360, n + 1); zs = np.linspace(za, zb, n + 1); Yb = 1560.0; g = los(12)
    def rzad(x0, x1, z, h, y0, y1, m, m_g): czworokaty([[(x0, y0, z), (x0, y1, z), (x0, y1, z + h - 4), (x0, y0, z + h - 4)]], m, (1, 0, 0)); czworokaty([[(x0 + 2, y0, z + h - 4), (x0 + 2, y1, z + h - 4), (x0 + 2, y1, z + h), (x0 + 2, y0, z + h)]], BIEL, (1, 0, 0)); czworokaty([[(x0 + 2, y0, z + h), (x0 + 2, y1, z + h), (x1, y1, z + h), (x1, y0, z + h)]], m_g, (0, 0, 1))
    for k in range(n):
        x0, x1, z, h = xs[k], xs[k + 1], zs[k], zs[k + 1] - zs[k]
        for s in (-1, 1):
            for u0, u1, rodz in ((70, 480, 0), (480, 520, 1), (520, 1120, 2), (1120, 1160, 1), (1160, Yb, 3)):
                y0, y1 = sorted((s * u0, s * u1)); zielony = rodz in (2, 3) and (k + rodz) % 3 == 0; rzad(x0, x1, z, h, y0, y1, CICHA if rodz == 1 else w.glazing if k % 6 == 5 and rodz != 0 else KOSC if k % 2 else KAMIEN, CHODNIK if rodz < 2 else TRAWA if zielony else KAMIEN)
                if zielony: kepy([(x0 - (x0 - x1) * .5, v, z + h) for v in np.arange(y0 + 40, y1 - 30, 88)], 20, k * 7 + rodz + (s > 0))
        plat_barw(np.array([[(x, y, q) for y in np.linspace(-70, 70, 5)] for x, q in ((x1, z + h + 2), (x0 + 5, z + h + 2), (x0 + 6, z))]), np.array([[K(PIANA, f * g.uniform(.6, 1.3)) for _ in range(5)] for f in (.4, 1.5, 1.0)]), (.5, 0, 1))
    B.czapka([(-90 + 190 * math.sin(q), 150 * math.cos(q), za + 2) for q in np.linspace(0, math.pi, 13)], WODA, V3(0, 0, 1))
    czworokaty([[(xs[-1], -Yb, zb), (xs[-1], Yb, zb), (-1560, Yb, zb), (-1560, -Yb, zb)]], CHODNIK, (0, 0, 1)); czworokaty([[(-1560, -Yb, zb - 190), (-1560, Yb, zb - 190), (-1560, Yb, zb), (-1560, -Yb, zb)]], BIEL, (-1, 0, 0)); czworokaty([[(-90, -Yb, za), (-90, Yb, za), (4, Yb, za), (4, -Yb, za)]], CHODNIK, (0, 0, 1))
    for s in (-1, 1):                                                        # boki: ściany przylądków z galeriami
        for a, b in zip(np.linspace(za, zb, 7), np.linspace(za, zb, 7)[1:]):
            m = (a + b) / 2; czworokaty([[(4, s * Yb, a), (-1490, s * Yb, a), (-1490, s * Yb, m), (4, s * Yb, m)]], w.glazing, (0, -s, 0)); czworokaty([[(4, s * (Yb - 14), m), (-1490, s * (Yb - 14), m), (-1490, s * (Yb - 14), b), (4, s * (Yb - 14), b)]], BIEL, (0, -s, 0)); czworokaty([[(4, s * (Yb - 14), b), (-1490, s * (Yb - 14), b), (-1490, s * (Yb + 60), b), (4, s * (Yb + 60), b)]], TRAWA, (0, 0, 1)); czworokaty([[(4, s * (Yb - 14), m), (-1490, s * (Yb - 14), m), (-1490, s * Yb, m), (4, s * Yb, m)]], SPOD, (0, 0, -1))


# ── Zakończenie Akweduktu: bastion, w który wchodzą arkada, pasaż i obręcz ──
def bastion():
    z = W.Z_TORU; y0, y1, h0, h1, x0, x1 = 1986.0, 3060.0, -900.0, 1130.0, -1905.0, -1500.0; L = B.czolo(x0, -1); ob = np.array([(y0 + 20, z + h0), (y1, z + h0), (y1, z + h1 - 70), (y1 - 90, z + h1), (2470, z + h1), (2400, z + h1 - 60), (2360, z + 640), (y0 + 20, z + 560)])
    B.bryla_x(ob, x0, x1, KAMIEN, [KAMIEN, KAMIEN, BIEL, BIEL, BIEL, BIEL, BIEL, KAMIEN], (), None)
    L.pas(ob[2:], [(6, 0, BIEL), (6, 26, BIEL), (30, 26, MOS), (34, 26, CIEPLA), (40, 20, BIEL), (44, 0, BIEL)], False, 24)
    L.spoiny(y0 + 40, y1 - 14, z - 620, z + 540, 74, 42, 1.0, w.nowy_kolor('Klif • fuga', (.17, .16, .14)), 2.0)
    for v in (-820, -640, 556): L.kostka(y0 + 20, y1, z + v, z + v + 16, 0, 14, BIEL, 3); L.kostka(y0 + 20, y1, z + v - 5, z + v - 1, 0, 10, CICHA)
    for y in (2076, 2500, 2912, 3046): L.kostka(y - 12, y + 12, z - 900, z + (540 if y < 2400 else 1060), 0, 20, BIEL, 5)
    for a, b, c, d in ((2926, 3032, -600, 540), (2926, 3032, 590, 1000), (2096, 2260, 590, 620), (2520, 2592, 590, 1010)):
        n = max(1, round((d - c) / 150))
        for i in range(n): q = (d - c) / n; L.pole(a, b, z + c + i * q + 8, z + c + (i + 1) * q - 8, 8, 5, None, BIEL, 38, 38)
    kepy([(x0 + 60 + 90 * i, y, z + h1) for i in range(4) for y in range(2520, 2960, 70)], 26, 61, .8); czworokaty([[(x0, y0 + 20, z + 561), (x1, y0 + 20, z + 561), (x1, 2360, z + 641), (x0, 2360, z + 641)]], TRAWA, (0, 0, 1)); czworokaty([[(x0 + 14, 2484, z + h1 + 1), (x1, 2484, z + h1 + 1), (x1, y1 - 100, z + h1 + 1), (x0 + 14, y1 - 100, z + h1 + 1)]], TRAWA, (0, 0, 1))


# ── Wylot kanału: kołnierz światła i dwie strażnice ──
KANAL = [(1540, -1700), (1540, -1620), (1674, -1490), (1674, -1170), (1540, -1050), (1540, -790), (1604, -712), (1700, -700)]


def wylot():
    for s in (-1, 1):
        p = np.array(KANAL, float) * (s, 1); S = []
        for t, x in ((0, 4), (.25, -120), (.6, -250), (1, -330)): q = p.copy(); q[:, 0] += s * 150 * t ** 2; S.append(np.concatenate([np.full((len(p), 1), x), q], 1))
        plat(S, lambda i, j: K(BIEL if j in (0, 3) else KOSC), ('do', (-150, 0, -1250)), 20)
        k = np.array(S[-1]); pr = [(0, 0, DZIEN), (10, -26, DZIEN), (18, -34, MOS), (24, -36, BIEL), (70, -44, BIEL), (104, -30, KOSC), (112, 60, KAMIEN), (112, 420, KAMIEN)]; plat(np.stack([k + V3(dx, s * o, 0) for o, dx, _ in pr], 1), lambda i, j: K(pr[j][2]), (-1, -.001 * s, 0), 40)
        q = np.stack([k + V3(dx, s * o, 0) for o, dx, _ in pr], 1)[-1]; B.czapka(q, BIEL, V3(0, 0, 1)); czworokaty([[q[0], q[0] + V3(334, 0, 0), q[-1] + V3(0, 0, 0), q[-1]]], BIEL, (0, 0, 1))


def zbuduj(baza, stan):
    gardla(); a = zamknij('Klif · gardła portali'); sciana_tunelu(); b = zamknij('Klif · ściana tunelu'); belka(); amfiteatr(); bastion(); wylot(); c = zamknij('Klif · belka, amfiteatr i wylot kanału')
    for x in (-350, -1050):
        for y, m, r in ((0, 1.5, (900, 600)), (-1760, 1.3, (600, 260)), (1618, 1.3, (600, 260))): baza.swiatlo(x * C.STRONA, y, W.Z_TORU + (650 if not y else 330), m, r, (.86, .92, 1.0) if not y else (1.0, .86, .66), na_osi=False).visible_glossy = False
    return [a, b, c]
