# MIASTO ROZRYWKI · pasażerowie kolejki z bliska: ludzie z gładkich brył (pole odległości, powierzchnia z siatki sześcianów) i fotel-muszla. Czysty numpy.
#   python pasazerowie.py      liczy odmiany i zapisuje je w .tmp/miasto-rozrywki/projekt/wzory/pasazer-*.npz (kilkanaście sekund)
# Układ lokalny wagonu: x do przodu, y w prawo, z w górę, zero 33 cm nad oczami siedzącego; siedzisko na −1,27, podłoga na −1,70.
import hashlib
import math
import sys
from functools import lru_cache
from pathlib import Path
import numpy as np

PI = math.pi; KAT = Path(__file__).resolve().parents[5] / '.tmp/miasto-rozrywki/projekt/wzory'
PORC, ZLOTO, GRAFIT = (.74, .70, .62, 0.), (.52, .335, .13, 0.), (.060, .070, .085, 0.)
SKORY = ((.60, .36, .24), (.46, .255, .15), (.25, .125, .068), (.66, .43, .31), (.135, .070, .042)); WLOSY = ((.022, .015, .011), (.12, .055, .022), (.40, .245, .09), (.055, .030, .018), (.42, .39, .36), (.22, .070, .024))
UBR = ((.70, .68, .63), (.62, .085, .045), (.03, .27, .31), (.72, .43, .08), (.040, .070, .19), (.62, .30, .33), (.10, .24, .13), (.045, .045, .055), (.30, .52, .60)); SPODNIE = ((.045, .075, .16), (.50, .43, .32), (.05, .05, .06), (.16, .19, .22), (.09, .13, .24), (.62, .58, .52)); BUTY = ((.74, .72, .68), (.55, .10, .06), (.04, .04, .045), (.06, .25, .28))
ODMIAN = 14


# ── Powierzchnia z pola odległości ──
def _smin(a, b, k): h = np.clip(.5 + .5 * (b - a) / k, 0, 1); return b + (a - b) * h - k * h * (1 - h)
def _kapsula(X, a, b, r0, r1): a, b = np.asarray(a, float), np.asarray(b, float); d = b - a; t = np.clip(((X - a) @ d) / (d @ d + 1e-12), 0, 1); return np.linalg.norm(X - a - t[..., None] * d, axis=-1) - (r0 + (r1 - r0) * t)
def _elips(X, s, r): q = (X - np.asarray(s, float)) / np.asarray(r, float); n = np.linalg.norm(q, axis=-1); return (n - 1) * min(r) * .9
def _obrot(kat, os_='z'): c, s = math.cos(kat), math.sin(kat); return np.array([[c, -s, 0], [s, c, 0], [0, 0, 1.]]) if os_ == 'z' else np.array([[c, 0, s], [0, 1., 0], [-s, 0, c]])


def powierzchnia(f, lo, hi, kr):
    """Siatka czworokątów na zerze pola f(X) w pudełku lo … hi, oczko `kr` [m] („surface nets”)."""
    ax = [np.arange(a, b + kr, kr) for a, b in zip(lo, hi)]; X = np.stack(np.meshgrid(*ax, indexing='ij'), -1).astype(np.float32); d = f(X); s = d < 0; n = np.array(d.shape) - 1; suma, ile = np.zeros((*n, 3), np.float32), np.zeros(n, np.float32); kr_ = []
    for o in range(3):
        sl0, sl1 = [slice(None)] * 3, [slice(None)] * 3; sl0[o], sl1[o] = slice(None, -1), slice(1, None); a, b = d[tuple(sl0)], d[tuple(sl1)]; m = s[tuple(sl0)] != s[tuple(sl1)]; t = np.where(m, a / np.where(np.abs(a - b) < 1e-9, 1e-9, a - b), 0); P = X[tuple(sl0)].copy(); P[..., o] += t * kr; kr_.append((m, s[tuple(sl0)])); u, v = [q for q in range(3) if q != o]
        for i in (0, 1):
            for j in (0, 1): z = [slice(None)] * 3; z[u] = slice(i, i + n[u]); z[v] = slice(j, j + n[v]); w = m[tuple(z)]; suma += P[tuple(z)] * w[..., None]; ile += w
    ma = ile > 0; nr = np.full(ma.shape, -1); nr[ma] = np.arange(ma.sum()); V = suma[ma] / ile[ma][:, None]; F = []
    for o in range(3):
        m, w = kr_[o]; u, v = (o + 1) % 3, (o + 2) % 3; I = np.argwhere(m); I = I[(I[:, u] > 0) & (I[:, v] > 0) & (I[:, u] < n[u]) & (I[:, v] < n[v])]; e = np.eye(3, dtype=int); q = np.stack([nr[tuple((I - e[u] * a - e[v] * b).T)] for a, b in ((1, 1), (0, 1), (0, 0), (1, 0))], 1); od = w[tuple(I.T)]; q[~od] = q[~od][:, ::-1]; F.append(q)
    F = np.concatenate(F); return V, F[(F >= 0).all(1)]


def _zbierz(cz, kr, los):
    """Części [(pole, pudełko, barwa albo funkcja barwy, gęstość)] → czworokąty (n, 4, 3) i barwy (n, 4)."""
    Q, C = [], []
    for f, (lo, hi), c, g in cz:
        V, F = powierzchnia(f, lo, hi, kr * g)
        if not len(F): continue
        q = V[F]; s = q.mean(1); Q.append(q); C.append(np.broadcast_to(np.array([*c, 0.]) if not callable(c) else np.column_stack([c(s), np.zeros(len(s))]), (len(q), 4)))
    return np.concatenate(Q), np.concatenate(C)


# ── Człowiek na fotelu ──
def czlowiek(nr, kr=.0085):
    """Jedna odmiana: wzrost, włosy, ubranie, zwrot głowy, ręce w górze albo na poręczy. → czworokąty i barwy."""
    L = np.random.default_rng([91, nr]); u = L.uniform; sk = np.array(SKORY[nr % 5]) * u(.92, 1.08); wl = np.array(WLOSY[(nr * 5 + 1) % 6]); ub = np.array(UBR[(nr * 4 + 1) % 9]); sp = np.array(SPODNIE[int(L.integers(0, 6))]); bu = np.array(BUTY[nr % 4]); kob = nr % 2 == 1; ba = .92 if kob else 1.0; dx = u(-.02, .06); zw = (0.0, .55, -.35, .15, -.75, .30, -.10)[nr % 7]; poch = u(-.12, .16)
    b0 = np.array([-.165 + dx, 0, -.615]); g = np.array([-.13 + dx * 1.3, .012 * zw, -.402]); Mg = _obrot(-zw) @ _obrot(poch, 'y'); szer = .185 * ba; f_g = lambda X: (X - g) @ Mg                         # do układu głowy: x — nos
    gora = (nr * 7) % 10 < 7; krotki = (nr * 3) % 5 < 3; R = {}
    for z in (-1, 1):
        a = b0 + (0, z * szer, 0)
        if gora: l = a + (.05 + u(-.04, .05), z * u(.03, .11), .275); d = l + (u(-.03, .09), z * u(-.05, .08), .245); k = np.array([u(-.1, .3), z * u(-.15, .30), 1.0])
        else: l = np.array([-.03 + dx, z * .255, -.90]); d = np.array([.225, z * .175, -.915]); k = np.array([1.0, -z * .15, -.10])
        R[z] = (a, l, d, k / np.linalg.norm(k))

    def reka(X, z, rekaw):
        a, l, d, k = R[z]; p = _smin(_kapsula(X, a, l, .050 * ba, .039 * ba), _kapsula(X, l, d, .040 * ba, .026 * ba), .015); w = np.cross(k, (1.0, 0, 0) if abs(k[0]) < .8 else (0, 0, 1.0)); w /= np.linalg.norm(w); w = w * np.sign(w[1] + 1e-6); q = np.cross(w, k); M = np.stack([q, w, k], 1); Y = (X - d) @ M; dl = _elips(Y, (0, 0, .055), (.017, .041, .052)); p = _smin(p, dl, .014)
        for i, (o, h, r) in enumerate(((-.030, .062, -.20), (-.010, .074, -.07), (.011, .070, .06), (.030, .056, .20))): c = np.array([0, o, .092]); e = np.array([.10 + (0 if gora else .9), r, 1.0]); e /= np.linalg.norm(e); m1 = c + e * h * .55; e2 = e + ((.35 if gora else 2.0), 0, 0); m2 = m1 + e2 / np.linalg.norm(e2) * h * .50; p = _smin(p, np.minimum(_kapsula(Y, c, m1, .0098, .0090), _kapsula(Y, m1, m2, .0090, .0070)), .006)
        c = np.array([0, -z * .030, .030]); m1 = c + (.012, -z * .030, .022); p = _smin(p, np.minimum(_kapsula(Y, c, m1, .013, .011), _kapsula(Y, m1, m1 + (.010, -z * .010, .030), .0105, .008)), .009); return p

    def skora(X):
        Y = f_g(X); p = _elips(Y, (-.008, 0, .022), (.098, .077, .100)); p = _smin(p, _elips(Y, (.026, 0, -.050), (.068, .058, .066)), .030); p = _smin(p, _elips(Y, (.050, 0, -.096), (.030, .032, .022)), .020)
        p = _smin(p, _kapsula(Y, (.088, 0, .010), (.111, 0, -.026), .008, .0135), .012); p = _smin(p, _kapsula(Y, (.078, -.040, .028), (.078, .040, .028), .012, .012), .014)
        for z in (-1, 1): p = _smin(p, _elips(Y, (.052, z * .044, -.030), (.030, .024, .026)), .018); p = _smin(p, _elips(Y, (-.010, z * .079, -.008), (.020, .011, .032)), .008); p = np.maximum(p, -_elips(Y, (.092, z * .031, .008), (.016, .017, .011)))
        p = _smin(p, _elips(Y, (.080, 0, -.064), (.020, .030, .017)), .010); usta = _elips(Y, (.098, 0, -.066), (.024, .023, .013 if nr % 3 else .006)); p = np.maximum(p, -usta); return _smin(p, _kapsula(X, b0 + (.0, 0, -.02), g + Mg @ np.array([-.022, 0, -.075]), .060 * ba, .050 * ba), .030)

    rek = lambda X, z: np.maximum(reka(X, z, 0), -(_kapsula(X, R[z][0], R[z][0] + (R[z][1] - R[z][0]) * (.55 if krotki else 1.0), .01, .01) - (.0 if krotki else .02)))
    def koszula(X):
        p = _elips(X, (-.165 + dx * .9, 0, -.74), (.112, .158 * ba, .165)); p = _smin(p, _elips(X, (-.135 + dx * .5, 0, -.965), (.112 * (.92 if kob else 1.04), .142 * (.90 if kob else 1.0), .165)), .06); p = _smin(p, _elips(X, (-.11, 0, -1.10), (.135, .168, .085)), .05)
        if kob: p = _smin(p, np.minimum(_elips(X, (-.085 + dx * .9, .066, -.775), (.062, .066, .060)), _elips(X, (-.085 + dx * .9, -.066, -.775), (.062, .066, .060))), .035)
        for z in (-1, 1):
            a, l, d, _ = R[z]; p = _smin(p, _kapsula(X, b0 + (0, z * .05, .012), a, .060, .064 * ba), .035); e = l if not krotki else a + (l - a) * .62; p = _smin(p, _kapsula(X, a, e, .064 * ba, .054 * ba), .028)
            if not krotki: p = _smin(p, _kapsula(X, l, l + (d - l) * .90, .052 * ba, .036 * ba), .014)
        p = _smin(p, np.minimum(*(_kapsula(X, b0 + (.004, 0, .055), b0 + (0, z * .115, .030), .045, .042) for z in (-1, 1))), .045); p = np.maximum(p, -_kapsula(X, b0 + (.030, 0, .015), g + (.02, 0, 0), .055, .062)); return p + .0017 * np.sin(X[..., 2] * 43 + 2.6 * np.sin(X[..., 1] * 17 + nr) + X[..., 0] * 30) * (.6 + .4 * np.sin(X[..., 1] * 23 + nr))      # fałdy
    def spodnie(X):
        p = _elips(X, (-.10, 0, -1.165), (.150, .172, .100))
        for z in (-1, 1): k = np.array([.375 + dx * .3, z * .125, -1.135]); p = _smin(p, _kapsula(X, (-.08, z * .092, -1.165), k, .086, .066), .035); p = _smin(p, _kapsula(X, k, (.385, z * .120, -1.57), .064, .049), .022)
        return p + .0016 * np.sin(X[..., 0] * 40 + 2 * np.sin(X[..., 2] * 21)) * np.sin(X[..., 1] * 31)
    def buty(X): p = 1e3; return np.minimum(*(np.maximum(_smin(_elips(X, (.445, z * .120, -1.648), (.128, .046, .044)), _elips(X, (.385, z * .120, -1.610), (.056, .043, .058)), .02), -1.692 - X[..., 2]) for z in (-1, 1)))
    styl = (nr * 3 + (4 if kob else 0)) % 7                                    # 0–2 krótkie, 3 czapka, 4 długie rozwiane, 5 kucyk, 6 kok albo afro
    def wlosy(X):
        Y = f_g(X); szum = .0030 * np.sin(Y[..., 1] * 190 + 4 * np.sin(Y[..., 0] * 38)) + .0022 * np.sin(Y[..., 0] * 95 + Y[..., 2] * 120); p = _elips(Y, (-.022, 0, .034), (.106 + .006 * (styl == 1), .088, .108 + .012 * (styl == 2)))
        if styl == 6 and not kob: p = _elips(Y, (-.030, 0, .050), (.128, .118, .118)); szum = .0038 * np.sin(Y[..., 0] * 150) * np.sin(Y[..., 1] * 150) * np.sin(Y[..., 2] * 150)
        twarz = np.minimum(_elips(Y, (.115, 0, -.030), (.090, .092, .098)), _elips(Y, (.02, 0, -.135), (.13, .12, .110 if styl not in (4, 5) else .100))); p = np.maximum(p, -twarz)
        if styl == 4:                                                              # kosmyki niesione pędem do tyłu
            for i in range(9): y = (i - 4) * .019; a = np.array([-.070, y, .035 - abs(y) * .5]); m = np.array([-.19, y * 1.35 + .012 * math.sin(i * 2.3), .030 + .018 * math.sin(i * 1.7)]); e = np.array([-.33 - .05 * math.sin(i * 3.1), y * 1.7 + .022 * math.sin(i * 4.1), .012 + .045 * math.sin(i * 2.9 + 1)]); p = _smin(p, np.minimum(_kapsula(Y, a, m, .034, .021), _kapsula(Y, m, e, .021, .004)), .016)
        if styl == 5: p = _smin(p, _kapsula(Y, (-.108, 0, .048), (-.140, 0, .050), .024, .020), .012); p = _smin(p, np.minimum(_kapsula(Y, (-.140, 0, .050), (-.235, .015, .036), .024, .034), _kapsula(Y, (-.235, .015, .036), (-.375, .045, -.022), .034, .004)), .010)
        if styl == 6 and kob: p = _smin(p, _elips(Y, (-.088, 0, .118), (.050, .050, .046)), .012)
        return p + szum
    def czapka(X): Y = f_g(X); p = np.maximum(_elips(Y, (-.016, 0, .036), (.108, .091, .104)), .040 - Y[..., 2] - Y[..., 0] * .06); return np.minimum(p, np.maximum(_elips(Y, (.080, 0, .046), (.098, .074, .030)), np.abs(Y[..., 2] - .048 + (Y[..., 0] - .08) * .16) - .0045))
    pud = lambda P_, r: (np.min(P_, 0) - r, np.max(P_, 0) + r); Bg = pud([g, g], .20); cz = [(skora, (Bg[0] - (0, 0, .11), Bg[1]), sk, 1.0 * .72), (spodnie, ((-.30, -.24, -1.62), (.48, .24, -1.02)), sp, 1.35), (buty, ((.28, -.20, -1.71), (.62, .20, -1.52)), bu, 1.1)]
    wzor = nr % 4; ub2 = np.array(UBR[(nr * 2 + 5) % 9])
    def b_k(s):                                                                # koszulki gładkie, w pasy, z klinem przez pierś
        if wzor == 1: m = (np.abs(((s[:, 2] + .02 * np.sin(s[:, 1] * 9)) / .072) % 1 - .5) < .20) & (s[:, 2] < -.64)
        elif wzor == 2: m = np.abs(s[:, 2] + .80) < .045
        else: m = np.zeros(len(s), bool)
        return np.where(m[:, None], ub2, ub)
    P_r = np.array([q for z in (-1, 1) for q in R[z][:3]] + [(-.3, -.22, -1.18), (.05, .22, -.55)]); cz.append((koszula, pud(P_r, .09), b_k, 1.15))
    for z in (-1, 1): a, l, d, k = R[z]; cz.append((lambda X, z=z: rek(X, z), pud(np.array([l, d, d + k * .20]) if krotki else np.array([d - (d - l) * .25, d, d + k * .20]), .075), sk, .80))
    if styl == 3: cz.append((czapka, Bg, ub2, .8)); cz.append((lambda X: np.maximum(wlosy(X), f_g(X)[..., 2] - .046), Bg, wl, .85))
    else: cz.append((wlosy, (Bg[0] - (.24, .10, .02), Bg[1] + (0, .10, .05)), wl, .80))
    for z in (-1, 1):                                                          # oczy: białko i tęczówka
        cz.append((lambda X, z=z: _elips(f_g(X), (.078, z * .031, .007), (.0110, .0130, .0078)), pud([g + Mg @ np.array([.078, z * .031, .007])] * 2, .02), (.80, .78, .74), .30)); cz.append((lambda X, z=z: _elips(f_g(X), (.0858, z * .0305, .0068), (.0046, .0060, .0062)), pud([g + Mg @ np.array([.0858, z * .0305, .0068])] * 2, .012), (.030, .022, .018), .20))
    cz.append((lambda X: _elips(f_g(X), (.079, 0, -.066), (.014, .023, .011)), pud([g + Mg @ np.array([.079, 0, -.066])] * 2, .03), (.16, .03, .028), .40)); cz.append((lambda X: _elips(f_g(X), (.091, 0, -.0565), (.0060, .0180, .0034)), pud([g + Mg @ np.array([.091, 0, -.0565])] * 2, .024), (.84, .82, .78), .25))
    return _zbierz(cz, kr, L)


# ── Przechodnie i plażowicze (promenada, plaża, aleja parku) ──
PRZECHODNIOW = 12
def stojacy(nr, plaza=False, kr=.030):
    """Człowiek na nogach, 1,75 m, przodem do +x, stopy na z = 0; krok, ręka w górze albo na biodrze. plaza — strój kąpielowy."""
    L = np.random.default_rng([93, nr, int(plaza)]); u = L.uniform; kob = nr % 2 == 1; ba = .90 if kob else 1.0; sk, wl = SKORY[(nr * 3 + 1) % 5], WLOSY[(nr * 5 + 2) % 6]; ub, sp = UBR[(nr * 4 + 2) % 9], SPODNIE[(nr * 2 + 1) % 6]; kap = UBR[(nr * 2 + 1) % 9]; kr_ = (0.0, .20, .11, .26)[nr % 4]; g = np.array([.03, 0, 1.615]); czesci = []
    nogi = [((0, z * .085, .93), (.04 + z * kr_ * .45, z * .092, .50), (z * kr_ - .03, z * .095, .07)) for z in (-1, 1)]; rece = []
    for z in (-1, 1):
        a = np.array([-.01, z * .185 * ba, 1.42]); p = (nr + (z > 0)) % 5
        if p == 0: l, d = a + (.06, z * .10, .22), a + (.10, z * .06, .46)
        elif p == 1: l, d = a + (-.06, z * .16, -.24), a + (.08, z * .05, -.40)
        else: l, d = a + (-.02 - z * kr_ * .2, z * .05, -.28), a + (.06 - z * kr_ * .8, z * .05, -.52)
        rece.append((a, l, d))
    def noga(X, r=1.0, do=1.0): p = 1e3; W = [_smin(_kapsula(X, a, b, .080 * r, .058 * r), _kapsula(X, b, np.array(b) + (np.array(c) - b) * do, .056 * r, .042 * r), .02) for a, b, c in nogi]; return np.minimum(*W)
    def reka(X, r=1.0, od=0.0): return np.minimum(*(np.maximum(_smin(_smin(_kapsula(X, a, l, .047 * r, .038 * r), _kapsula(X, l, d, .037 * r, .028 * r), .012), _elips(X, d + (d - l) / np.linalg.norm(d - l) * .06, (.030, .036, .055)), .012), -(_kapsula(X, a, a + (l - a) * od, .01, .01) - .03) if od else -1e3) for a, l, d in rece))
    def tulow(X, r=1.0): p = _smin(_elips(X, (0, 0, 1.28), (.112 * r, .160 * ba * r, .185)), _elips(X, (.0, 0, 1.06), (.104 * r, .138 * (.90 if kob else 1.0) * r, .150)), .05); p = _smin(p, _elips(X, (-.01, 0, .945), (.118 * r, .160 * r, .095)), .04); return _smin(p, np.minimum(*(_kapsula(X, (0, 0, 1.47), a, .048 * r, .056 * r) for a, _, _ in rece)), .035)
    glowa = lambda X: _smin(_smin(_elips(X, g, (.092, .076, .118)), _elips(X, g + (.10, 0, -.015), (.022, .014, .022)), .012), _kapsula(X, (-.005, 0, 1.44), g - (.02, 0, .06), .055, .047), .02); wlosy = lambda X: np.maximum(_smin(_elips(X, g + (-.018, 0, .024), (.104, .090, .118)), _elips(X, g + (-.062, 0, -.10), (.062, .078, .13)) if kob else _elips(X, g + (-.03, 0, .03), (.09, .08, .10)), .03), -_elips(X, g + (.105, 0, -.030), (.090, .100, .105)))
    B = ((-.40, -.42, -.03), (.42, .42, 2.05))
    if plaza: czesci += [(lambda X: _smin(_smin(tulow(X), noga(X), .03), _smin(reka(X), glowa(X), .012), .025), B, sk, 1.0), (lambda X: np.maximum(tulow(X, 1.10) - .006, np.abs(X[..., 2] - (.94 if not kob else 1.12)) - (.085 if not kob else .245)), B, kap, 1.0)]
    else:
        krotkie = nr % 3 == 0; suk = kob and nr % 4 == 1; czesci += [(lambda X: np.minimum(np.minimum(reka(X, 1.0, .55), glowa(X)), noga(X, .96)), B, sk, 1.0), (lambda X: _smin(np.maximum(tulow(X, 1.08), .93 - X[..., 2]), np.minimum(*(_kapsula(X, a, a + (l - a) * .55, .064, .054) for a, l, _ in rece)), .02), B, ub, 1.0)]
        czesci.append((lambda X: np.maximum(_elips(X, (0, 0, 1.0), (.19, .21, .52)), np.maximum(X[..., 2] - 1.02, .56 - X[..., 2])), B, ub, 1.0) if suk else (lambda X: _smin(np.maximum(tulow(X, 1.06), X[..., 2] - .99), noga(X, 1.18, .0 if krotkie else .93), .02), B, sp, 1.0))
    czesci.append((lambda X: np.minimum(*(_elips(X, np.array(c) + (.045, 0, -.030), (.125, .048, .048)) for _, _, c in nogi)), B, sk if plaza else BUTY[nr % 4], .9)); czesci.append((wlosy, B, wl, .9))
    if nr % 5 == 2: czesci.append((lambda X: np.maximum(np.minimum(_elips(X, g + (-.01, 0, .085), (.105, .098, .085)), _elips(X, g + (0, 0, .062), (.21, .20, .016))), .02 - (X[..., 2] - g[2])), B, (.70, .55, .32), .9))      # kapelusz
    return _zbierz(czesci, kr, L)


SKROT = hashlib.sha1(Path(__file__).read_bytes()).hexdigest()[:8]
@lru_cache(None)
def pasazer(nr, dokladny=True):
    """Odmiana z dysku (liczona raz): czworokąty (n, 4, 3) i barwy (n, 4)."""
    p = KAT / f'pasazer-{SKROT}-{nr}{"" if dokladny else "-daleki"}.npz'
    if not p.exists(): KAT.mkdir(parents=True, exist_ok=True); Q, C = czlowiek(nr, .0085 if dokladny else .019); np.savez(p, q=Q.astype('f4'), c=C.astype('f4'))
    z = np.load(p); return z['q'].astype(float), z['c'].astype(float)


# ── Fotel ──
def _splot(P, w, gr, ksz, wyg, n=30, zmiana=None):
    """Płat o zaokrąglonym przekroju wzdłuż linii P (x, z): w — pół szerokości, gr — pół grubości, wyg — jak mocno boki idą do przodu."""
    P = np.asarray(P, float); T = np.gradient(P, axis=0); T /= np.linalg.norm(T, axis=1, keepdims=True); N = np.stack([-T[:, 1], T[:, 0]], 1); N *= np.sign(N[:, :1] + N[:, 1:] * .4 + 1e-9); f = np.linspace(0, 2 * PI, n, endpoint=False); cy, cn = np.sign(np.cos(f)) * np.abs(np.cos(f)) ** ksz, np.sign(np.sin(f)) * np.abs(np.sin(f)) ** ksz; R = []
    for i in range(len(P)): y = w[i] * cy; h = gr[i] * cn + wyg[i] * np.abs(cy) ** 2.6 + (zmiana(i, cy, cn) if zmiana else 0); R.append(np.column_stack([P[i, 0] + N[i, 0] * h, y, P[i, 1] + N[i, 1] * h]))
    return np.array(R)


def _gladka(P, n): P = np.asarray(P, float); t = np.linspace(0, len(P) - 1, n); S = np.stack([np.interp(t, np.arange(len(P)), P[:, k]) for k in range(P.shape[1])], 1); [S.__setitem__(slice(1, -1), (S[:-2] + 2 * S[1:-1] + S[2:]) / 4) for _ in range(max(2, n // len(P)) * 3)]; return S


@lru_cache(None)
def fotel():
    """Fotel-muszla: porcelanowa skorupa z mosiężnym rantem, skórzane poduszki w przeszyciach, z tyłu linia światła; oparcie kończy się na barkach."""
    from siatki import Bryla
    b = Bryla()
    def dodaj(R, c, konce=True):
        A, B = R[:-1], R[1:]; b.czworokaty(np.stack([A, np.roll(A, -1, 1), np.roll(B, -1, 1), B], 2).reshape(-1, 4, 3), c)
        if konce: b.denko(R[0][::-1], c); b.denko(R[-1], c)
    os_ = _gladka([(.44, -1.335), (.20, -1.375), (-.08, -1.395), (-.26, -1.35), (-.345, -1.20), (-.385, -.98), (-.412, -.80), (-.425, -.66), (-.428, -.575)], 44); t = np.linspace(0, 1, 44); w = .315 - .045 * np.clip((t - .62) / .38, 0, 1) ** 2 - .05 * np.clip(.06 - t, 0, 1) / .06; koniec = np.sqrt(np.clip(1 - np.clip((t - .93) / .07, 0, 1) ** 2, .04, 1)) * np.sqrt(np.clip(1 - np.clip((.05 - t) / .05, 0, 1) ** 2, .10, 1)); wyg = .085 * np.sin(PI * np.clip(t * 1.02, 0, 1)) ** .6
    S = _splot(os_, w * koniec, .026 * koniec + .002, .62, wyg); dodaj(S, PORC)
    for j in (0, 15): b.rura(S[1:-1, j] , .0105, ZLOTO, 8)
    for a, c, sz, gr, il in ((.05, .40, .245, .046, 4), (.47, .93, .232, .040, 7)):                  # siedzisko i oparcie, każde z przeszyciami
        n = 58; q = np.linspace(a, c, n); O = np.stack([np.interp(q, t, os_[:, k]) for k in range(2)], 1); e = np.sqrt(np.clip(1 - np.abs(np.linspace(-1, 1, n)) ** 7, .02, 1)); wg = np.interp(q, t, wyg); szew = np.abs(np.sin(np.linspace(0, il * PI, n))) ** .35; T = np.gradient(O, axis=0); T /= np.linalg.norm(T, axis=1, keepdims=True); N = np.stack([-T[:, 1], T[:, 0]], 1); N *= np.sign(N[:, :1] + N[:, 1:] * .4 + 1e-9); dodaj(_splot(O + N * .040, sz * e, gr * e * (.72 + .28 * szew), .70, wg * .62), (.47, .052, .030, 0.))
    y = np.linspace(-.165, .165, 13); b.rura(np.column_stack([-.415 + .5 * y ** 2, y, 0 * y - .505]), .036 * np.clip(1 - np.abs(y / .172) ** 8, .3, 1), (.47, .052, .030, 0.), 14); [b.rura(np.array([(-.428, z * .085, -.60), (-.418, z * .085, -.52)]), .011, ZLOTO, 8) for z in (-1, 1)]      # wałek za karkiem: głowy zostają widoczne
    L = S[:, 22] + 0.0; m = slice(20, 40); N = np.gradient(S[:, 22], axis=0); N = np.stack([-N[:, 2], 0 * N[:, 0], N[:, 0]], 1); N /= np.linalg.norm(N, axis=1, keepdims=True); tyl = L[m] + N[m] * np.sign(N[m][:, :1]) * -1 * .004; b.rura(tyl, .0065, (1.0, .50, .20, .81), 6)
    b.toczona([(.165, -1.70, GRAFIT), (.160, -1.675, GRAFIT), (.075, -1.65, GRAFIT), (.060, -1.60, PORC), (.075, -1.45, PORC), (.150, -1.39, None)], (-.02, 0, 0), 24, wiek=False); return b


def rzedy(dl=22.0, odstep=2.4): return np.arange(-dl / 2 + 2.2, dl / 2 - 1.2, odstep)
MIEJSCA = np.concatenate([np.arange(-7, 1) * 1.28 - 1.05 + .0, np.arange(0, 8) * 1.28 + 1.05])


def obsada(dl, ziarno=0, pusty=()):
    """Kto gdzie siedzi: (rząd, miejsce, x, y, odmiana albo −1); sąsiedzi są różni."""
    L = np.random.default_rng([5, ziarno]); W = []; prz = -1
    for i, x in enumerate(rzedy(dl)):
        kol = L.permutation(ODMIAN)
        for j, y in enumerate(MIEJSCA): W.append((i, j, float(x), float(y), -1 if (i, j) in (pusty or ()) or L.random() < .05 else int(kol[j % ODMIAN])))
    return W


def wnetrze(b, C, t, r, u, dl, k):
    """Poręcze nad kolanami, listwy i próg przedziału jednego wagonu; fotele i ludzi stawia scena (atrakcje.pasazerowie)."""
    q = lambda a, c, e: C + (t * a + r * c + u * e) * k
    for x in rzedy(dl):
        for z in (-1, 1):
            y0, y1 = z * .52, z * 10.6; b.rura(np.stack([q(x + .47, y0, -1.68), q(x + .47, y0, -1.10), q(x + .46, y0 + z * .02, -1.02), q(x + .43, y0 + z * .10, -.965), q(x + .40, y0 + z * .22, -.955), q(x + .40, y1, -.955)]), .020 * k, ZLOTO, 10)
            for y in MIEJSCA[MIEJSCA * z > 0]: b.rura(np.stack([q(x + .40, y + e, -.955 + .02 * math.cos(e * 4)) for e in np.linspace(-.30, .30, 7)]), np.array([.022, .034, .037, .037, .037, .034, .022]) * k, GRAFIT, 12)
    for x in rzedy(dl):                                                         # ryflowane progi rzędów
        for z in (-1, 1): b.czworokaty([[q(x - 1.02 + e, z * .62, -1.688), q(x - .96 + e, z * .62, -1.688), q(x - .96 + e, z * 11.4, -1.688), q(x - 1.02 + e, z * 11.4, -1.688)] for e in (0.0, .16, .32)], (.17, .15, .13, 0.))
    for z in (-1, 1):
        for a, c, kol in ((.46, .50, (1.0, .42, .16, .81)), (.53, .55, ZLOTO)): b.czworokaty([[q(-dl / 2 + .5, z * a, -1.690), q(dl / 2 - .5, z * a, -1.690), q(dl / 2 - .5, z * c, -1.690), q(-dl / 2 + .5, z * c, -1.690)]], kol)


if __name__ == '__main__':
    import time
    sys.stdout.reconfigure(encoding='utf-8'); [q.unlink() for q in KAT.glob('pasazer-*.npz') if SKROT not in q.name]
    for i in range(ODMIAN):
        t0 = time.time(); print(i, *(f'{len(pasazer(i, d)[0])} czworokątów' for d in (True, False)), f'{time.time() - t0:.1f} s', flush=True)
