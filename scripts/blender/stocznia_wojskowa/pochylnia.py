# POCHYLNIA: Augusta w budowie, kołyski i szyny wodowania, szpony z torami suwnic, obręcze robocze, ładunki na hakach.
import numpy as np
import warsztat                                                     # noqa: F401
from warsztat import DANE
import klamra
from bryly import Bufor, krzywa, norm, styczne, zaokr, gladko, PI
from miary import *
from scena import belka, walec, superelipsa, wyciag, tarcza
import okrety
from tworzywa_w import *

J = .003
W = np.load(DANE / 'wregi-augusta.npz')
_los = np.random.default_rng(21)


def do_basenu(x, y, z):
    """Rama Augusty (jednostki modelu) → osie ringu."""
    c, s = np.cos(AUGUSTA['kurs']), np.sin(AUGUSTA['kurs']); return AUGUSTA['x'] + (c * x - s * y) * J, AUGUSTA['b'] + (s * x + c * y) * J, AUGUSTA['z'] + z * J


# ── Co już stoi. Budowa z bloków: gotowy dziób i rufa, między nimi otwarte śródokręcie, poszycie rośnie od dna ──
DZIOB = 548.0
def gotowe(x, z, los):
    """Czy płyta o środku (x, z) jest już na miejscu; los 0…1 wspólny dla płyty."""
    front = 40 + 300 * (1 - gladko(-90, 30, z)) + (los - .5) * 190                                 # dolne płyty wyprzedzają górne o 260 j.
    return (x < front) | (x > DZIOB + (los - .5) * 60)


LADUNEK = lambda x, y, z: (x > -430) & (x < -150) & (np.abs(y) < 66) & (z > 104)                          # wieża dowodzenia, która wisi na suwnicy


def maska_kadluba(P, nr, nazwy):
    q = np.array([hash_(n) for n in nazwy]); typ = np.array([0 if n.startswith('plyta__') else 1 if n.startswith('czesc__kadlub') else 2 if n.startswith('czesc__silnik') else 3 for n in nazwy]); ile = len(nazwy); w = np.maximum(np.bincount(nr, minlength=ile), 1); S = np.column_stack([np.bincount(nr, P[:, k], ile) / w for k in range(3)])
    ok = gotowe(S[:, 0], S[:, 2], q); ok &= ~((typ == 1) & (S[:, 0] > -110 + 60 * (S[:, 2] < 0)) & (S[:, 0] < DZIOB - 10)); ok &= ~((typ == 3) & (S[:, 0] > 20) & (S[:, 0] < DZIOB + 20)); ok |= typ == 2; ok &= ~LADUNEK(*S.T); ok &= ~((S[:, 2] > 104) & (S[:, 0] > -440)); return ok[nr]


def maska_ladunku(P, nr, nazwy):
    ile = len(nazwy); w = np.maximum(np.bincount(nr, minlength=ile), 1); S = np.column_stack([np.bincount(nr, P[:, k], ile) / w for k in range(3)]); return LADUNEK(*S.T)[nr]


def hash_(n):
    h = 2166136261
    for c in n.encode(): h = ((h ^ c) * 16777619) & 0xffffffff
    return (h >> 8) / 2 ** 24


def wregi(B, od=-330.0):
    """Wręgi z prawdziwych przekrojów co 54 m: ceownik wzdłuż obrysu, wysoki na 8 j. (24 m), z półką na zewnątrz, na której siądzie poszycie."""
    for k, i in enumerate(W['nr']):
        x = float(W['x'][i])
        if x < od or x > DZIOB + 30: continue
        p = W['p'][W['od'][k]:W['od'][k + 1]].astype(float); T_ = np.roll(p, -1, 0) - np.roll(p, 1, 0); N = norm(np.column_stack([T_[:, 1], -T_[:, 0]])); h = min(8.0, len(p) * .10); g, s = 1.0, 2.6; zam = lambda A: np.vstack([A, A[:1]]); R_ = []
        for q, dx in ((p, -s), (p, s), (p + N * 1.6, s), (p + N * 1.6, g), (p + N * h, g), (p + N * h, -g), (p + N * 1.6, -g), (p + N * 1.6, -s), (p, -s)): q = zam(q); R_.append(np.column_stack(do_basenu(x + dx, q[:, 0], q[:, 1])))
        B.siec(np.stack(R_, 1), MINIA)


def wzdluzniki(B, od=-330.0):
    """Pasy łączące sąsiednie wręgi po obrysie: razem z nimi tworzą kratę, na której siada poszycie."""
    P = [W['p'][W['od'][k]:W['od'][k + 1]].astype(float) for k in range(len(W['nr']))]
    for i in range(len(W['x']) - 1):
        x0, x1 = float(W['x'][i]), float(W['x'][i + 1]); a, b = [P[k] for k in np.nonzero(W['nr'] == i)[0]], [P[k] for k in np.nonzero(W['nr'] == i + 1)[0]]
        if x0 < od or x1 > DZIOB + 20 or not a or not b: continue
        q = np.vstack(b)
        for L in a:
            for p in L[::7]:
                d = np.linalg.norm(q - p, axis=1); j = int(d.argmin())
                if d[j] < 11: belka(B, do_basenu(x0, *p), do_basenu(x1, *q[j]), 3.0 * J, 2.2 * J, MINIA, (0, .3, 1.0), konce=False)


def zapas(B, sc):
    """Na zachodnim końcu pochylni czekają części: dwie kule dział na stojakach i stos płyt."""
    z = POCH_Z + .026
    for x, b, k in ((-4.42, 7.05, .0023), (-4.02, 7.08, .0023), (-4.42, 7.42, .0014)): r = 34 * k; sc.siatka(okrety.czesc_glb('tnGlowna', silniki=.05), okrety.w_gore(x, b, z + .05 + r * .95, PI * .9, k)); B.toczenie((x, b, z), (0, 0, 1), [(r * 1.5, -.026), (r * 1.5, .012), (r * 1.30, .030), (r * 1.22, .05 + r * 1.05), (r * 1.06, .05 + r * 1.05), (r * 1.04, .06)], [ZOLTY, GRAFIT_D, GRANAT_D, ZOLTY, STAL_D], 40)
    import kanal
    kanal.stojak_poszycia(B, -3.50, 6.90, z, .40, 5, 1); kanal.wiazki_belek(B, -2.94, 6.96, z, .44, 4, 2); kanal.wachlarz_plyt(B, -2.42, 6.98, z, 5, 1)


def poklady(B, od=-300.0):
    """Pokłady i grodzie między wręgami: tyle, ile zdążono ułożyć. Brakujące pola pokazują warstwy w głębi."""
    n = W['ksztalt']; R_ = np.unpackbits(W['raster'], count=int(np.prod(n))).reshape(n).astype(bool); X, y0, z0, o = W['x'], float(W['y0']), float(W['z0']), float(W['oczko']); los = np.random.default_rng(8)
    for i in range(len(X) - 1):
        if X[i] < od or X[i] > DZIOB: continue
        for zz in (-66, -40, -14, 12, 38, 64, 86):
            j = int((zz - z0) / o)
            if j >= n[2]: continue
            r = R_[i, :, j] & R_[i + 1, :, j]; d = np.nonzero(np.diff(np.concatenate([[0], r.astype(int), [0]])))[0]
            for a, b in zip(d[::2], d[1::2]):
                if (b - a) * o < 16: continue
                ya, yb = y0 + a * o + 7, y0 + b * o - 7; m = max(1, int((yb - ya) / 26))
                for q in range(m):
                    if los.random() < .30 + .45 * gladko(300, 850, X[i]): continue
                    u, v = ya + (yb - ya) * q / m, ya + (yb - ya) * (q + 1) / m - .8; c = [do_basenu(x, y, z) for x, y, z in ((X[i] + 1, u, zz), (X[i + 1] - 1, u, zz), (X[i + 1] - 1, v, zz), (X[i] + 1, v, zz), (X[i] + 1, u, zz + 1.4), (X[i + 1] - 1, u, zz + 1.4), (X[i + 1] - 1, v, zz + 1.4), (X[i] + 1, v, zz + 1.4))]; c = np.array(c)
                    for f in ((0, 1, 2, 3), (7, 6, 5, 4), (0, 3, 7, 4), (1, 5, 6, 2), (0, 4, 5, 1), (3, 2, 6, 7)): B.siec(c[[f[0], f[1], f[3], f[2]]].reshape(2, 2, 3), STAL_D)
                    if los.random() < .05: w = np.array(do_basenu((X[i] + X[i + 1]) / 2, (u + v) / 2, zz + 14)); B.pudlo(w - [.012, .012, .003], w + [.012, .012, .003], ROBOCZA)


def konstrukcja(B, od=-250.0):
    """Podłużnice, słupy i pokładniki z rzadkiego szkieletu fizyki gry."""
    import json
    q = json.loads((warsztat.GRA / 'assets/statki-szkielet/augusta-tn/rzadki/szkielet-fizyka.json').read_text(encoding='utf-8')); V = np.array(q['wezly'], float)
    for e in q['belki']:
        a, b = V[e['a']], V[e['b']]
        if min(a[0], b[0]) < od or max(a[0], b[0]) > DZIOB + 20 or LADUNEK(*((a + b) / 2)) or (a[2] + b[2]) / 2 > 104: continue
        r = e.get('rola'); w = {'podluznica': 4.2, 'slup': 5.0, 'pokladnik': 5.0, 'wrega': 0, 'krzyzulec': 2.6}.get(r, 0)
        if not w: continue
        belka(B, do_basenu(*a), do_basenu(*b), w * J, w * J * 1.25, MINIA if r != 'krzyzulec' else GRAFIT_S, (0, 0, 1.0), konce=False)


def _dno(x):
    """Spód kadłuba na przekroju x: (y, z najniższego pola) albo NaN."""
    i = int(np.clip(np.searchsorted(W['x'], x), 0, len(W['x']) - 1)); n = W['ksztalt']; F = np.unpackbits(W['raster'], count=int(np.prod(n))).reshape(n)[i].astype(bool) if not hasattr(_dno, 'R') else _dno.R[i]
    if not hasattr(_dno, 'R'): _dno.R = np.unpackbits(W['raster'], count=int(np.prod(n))).reshape(n).astype(bool); F = _dno.R[i]
    jest = F.any(1); z = np.where(jest, W['z0'] + F.argmax(1) * W['oczko'], np.nan); return W['y0'] + (np.arange(n[1]) + .5) * W['oczko'], z


def loze(B):
    """Pochylnia: pancerna ława z zaokrąglonym czołem, pary szyn wodowania ku kosmosowi i kołyski pod każdym kadłubem."""
    (x0, x1), (b0, b1) = POCH_X, POCH_B; z = POCH_Z; pr = zaokr([(b0, DNO), (b0, z), (b1 + .30, z), (b1 + .30, z - .34), (b1, DNO)], [.02, .16, .12, .14, .02], 6)[0]; n = 18; X = np.linspace(x0, x1, n); konc = .22
    s = np.sqrt(np.clip(1 - (np.clip(np.abs(X - (x0 + x1) / 2) - (x1 - x0) / 2 + konc, 0, konc) / konc) ** 2, .0, 1)); C = np.column_stack([X, 0 * X, 0 * X]); mt = [PANC if q[1] > z - .30 and q[0] < b0 + .10 or q[0] > b1 + .02 else GRANAT_D for q in pr]; mt = [POSADZKA if (pr[i][1] > z - 1e-4 and pr[(i + 1) % len(pr)][1] > z - 1e-4) else m for i, m in enumerate(mt)]; B.ksztalt(C, np.tile([0, 1.0, 0], (n, 1)), np.tile([0, 0, 1.0], (n, 1)), pr, mt, (PANC, PANC))
    for b in (AUGUSTA['b'] - 1.40, AUGUSTA['b'] + 1.40):                                                      # szyny wież montażowych wzdłuż pochylni: przed wodowaniem wieże zjeżdżają na jej końce
        for d in (-.085, .085): belka(B, (x0 + .15, b + d, z + .030), (x1 - .15, b + d, z + .030), .024, .030, STAL_D)
    for q in (b0 + .012,): B.siec([[(x, q - .02, z - .17), (x, q - .02, z - .145)] for x in (x0 + .1, x1 - .1)], ZLOTA_LINIA)
    for xx in np.arange(x0 + .55, x1 - .2, .62):
        for d in (-.075, .075): belka(B, (xx + d, b0 + .15, z + .012), (xx + d, b1 + .36, z + .012), .030, .036, STAL_D)
        B.siec([[(xx - .045, b, z + .004), (xx + .045, b, z + .004)] for b in (b0 + .15, b1 + .33)], GRAFIT_D); B.pudlo((xx - .006, b0 + .2, z + .005), (xx + .006, b1 + .3, z + .009), BIALA_SLABA)
        # kołyska: wezgłowie po obrysie dna, osobne dla każdego kadłuba
        xm = (AUGUSTA['x'] - xx) / J
        if not -790 < xm < 900: continue
        y, d = _dno(xm); ok = np.isfinite(d) & (d < 25); gr = np.split(np.arange(len(y)), np.nonzero(np.diff(ok.astype(int)))[0] + 1)
        for g in gr:
            if not ok[g[0]] or len(g) < 16 or np.nanmedian(d[g]) * J - z > .40: continue
            yy, dd = y[g][2:-2], d[g][2:-2]; k = np.linspace(0, len(yy) - 1, 26).astype(int); b = AUGUSTA['b'] - yy[k] * J; h = dd[k] * J - .012; o = np.argsort(b); b, h = b[o], h[o]
            for zn, gm in ((-1, .10), (1, .10)):
                xk = xx + zn * .105; st = z + .04; dol = np.linspace(b[0] * .97 + b[-1] * .03, b[-1] * .97 + b[0] * .03, len(b)); h = np.maximum(h, st + .06)
                for (xa, xb, m) in ((xk - gm / 2, xk + gm / 2, GRANAT_D),):
                    P = [np.column_stack([np.full(len(b), q), bb, hh]) for q, bb, hh in ((xa, dol, np.full(len(b), st)), (xa, b, h - .05), (xa, b, h), (xb, b, h), (xb, b, h - .05), (xb, dol, np.full(len(b), st)))]; B.siec(np.stack(P, 1), [m, ZOLTY, GUMA, ZOLTY, m]); B.siec(np.stack([np.stack([p[0] for p in P]), np.stack([p[-1] for p in P])]), m) if False else None
                    for e in (0, -1): B.wielokat(np.array([p[e] for p in P]), m)
            belka(B, (xx - .20, (b[0] + b[-1]) / 2, z + .055), (xx + .20, (b[0] + b[-1]) / 2, z + .055), min(.55, (b[-1] - b[0]) * .6), .07, STAL_D)
            for q in (.2, .5, .8): bb = b[0] * (1 - q) + b[-1] * q; walec(B, (xx, bb, z + .08), (xx, bb, float(np.interp(bb, b, h))), .036, STAL_D, 18, .012, .03, ZLOTO_S)


# ── Szpony ──
def szpon(det=2):
    """Żebro ringu w wersji stoczniowej: grubsze u nasady, w środku tor zasilania, od spodu wieszaki szyn suwnic. x od osi szponu.
    U nasady wielki zawias: na wodowanie wszystkie szpony razem z torami odchylają się na zewnątrz i kadłub wychodzi bokiem w kosmos."""
    B = Bufor(); ZW = np.array([0, 11.42, -1.22]); OX = np.array([1.0, 0, 0])
    for r, d, mt in ((.300, .36, STAL_D), (.335, .27, GRANAT_D), (.350, .045, ZLOTO)): walec(B, ZW - OX * d, ZW + OX * d, r, mt, 48 if det else 16)
    for zn in (-1, 1): walec(B, ZW + OX * zn * .355, ZW + OX * zn * .385, .20, PANC, 40, .02, .012, ZLOTO); belka(B, ZW + OX * zn * .30 + [0, -.05, -.05], ZW + OX * zn * .30 + [0, -.55, -.40], .10, .34, PANC, (0, .5, -.8)); [walec(B, ZW + OX * zn * .38 + [0, np.cos(a) * .15, np.sin(a) * .15], ZW + OX * zn * .392 + [0, np.cos(a) * .15, np.sin(a) * .15], .016, STAL_D, 10) for a in np.linspace(0, 2 * PI, 10, endpoint=False)]
    n = {2: 120, 1: 60, 0: 24}[det]; Q = krzywa(np.vstack([[(11.02, -2.05)], SZPON]), n); t = np.linspace(0, 1, n); C = np.column_stack([0 * t, Q[:, 0], Q[:, 1]]); T_ = styczne(C); X = np.array([1.0, 0, 0]); V = np.cross(X, T_); V = V * np.sign((V * (C - [0, 9.0, .2])).sum(1))[:, None]; U = np.tile(X, (n, 1))
    w = np.interp(t, [0, .15, .55, .9, 1], [.50, .44, .32, .17, .03]); h = np.interp(t, [0, .15, .55, .9, 1], [.62, .52, .36, .19, .03]); pts = np.array([p for p, _ in klamra.PRZEKROJ], float); kol = np.array([m for _, m in klamra.PRZEKROJ]); kol = np.array([{PORC_G: PANC, PORC: PANC, PORC_C: PANC_C, ZLOTO: ZLOTO, GRAFIT: GRAFIT_D, CIEPLA: CICHA}[m] for m in kol]); S, bok = zaokr(pts, klamra.R_NAROZA, 4 if det == 2 else 2)
    B.ksztalt(C, U, V, np.stack([S[None, :, 0] * (w / 2)[:, None], (S[None, :, 1] - .5) * h[:, None]], -1), kol[bok], (PANC, PANC))
    if det:                                                                                    # pancerne obejmy w granacie i mosiężne sworznie u nasady
        for a in (.10, .235, .37, .50, .62, .735, .84):
            i = int(a * (n - 1)); c, v, tt = C[i], V[i], T_[i]; ob = superelipsa(w[i] / 2 * 1.10, h[i] / 2 * 1.10, 36, 5); L = .150 * (1 - .5 * a); wyciag(B, ob, (c - tt * L, X, v), (c + tt * L, X, v), GRANAT_D, (GRANAT_D, GRANAT_D)); wyciag(B, ob * 1.02, (c - tt * L * .30, X, v), (c + tt * L * .30, X, v), ZLOTO, (ZLOTO, ZLOTO))
        for b in TORY_SUWNIC:                                                                        # wieszak toru: dwa płaskie cięgna i jarzmo
            i = int(np.argmin(np.abs(C[:, 1] - b) + (C[:, 2] < 1) * 9)); g = C[i, 2] - h[i] * .45
            for d in (-.055, .055): belka(B, (d, b, g + .05), (d * 1.5, b, TOR_Z + .05), .030, .11, STAL_D, (0, 1.0, 0))
            belka(B, (-.17, b, TOR_Z + .075), (.17, b, TOR_Z + .075), .20, .07, GRANAT_D); walec(B, (-.10, b, g - .02), (.10, b, g - .02), .035, ZLOTO, 16)
        for a in np.linspace(.30, .93, 13): i = int(a * (n - 1)); B.toczenie(C[i] - V[i] * h[i] * .52, -V[i], [(.030, 0), (.034, .012), (.026, .02)], GRAFIT_S, 16); B.toczenie(C[i] - V[i] * (h[i] * .52 + .014), -V[i], [(.024, .0), (0, .004)], ROBOCZA, 14)
    return B


def tory(B):
    for b in TORY_SUWNIC:
        x0, x1 = SZPONY[0] - .45, SZPONY[-1] + .45
        belka(B, (x0, b, TOR_Z), (x1, b, TOR_Z), .085, .105, PANC_CS); belka(B, (x0 - .02, b, TOR_Z - .070), (x1 + .02, b, TOR_Z - .070), .13, .030, STAL_D); B.pudlo((x0, b - .046, TOR_Z - .008), (x1, b + .046, TOR_Z + .008), ZLOTO)
        for x in (x0, x1): B.pudlo((x - .03, b - .08, TOR_Z - .11), (x + .03, b + .08, TOR_Z + .07), ZOLTY)


def suwnica(B, x, hak=()):
    """Most suwnicy na dwóch torach: dwie skrzynkowe belki, wózki jezdne, na nich wciągarki. hak: [(b, z góry ładunku, rozstaw lin)]."""
    b0, b1 = TORY_SUWNIC; z = TOR_Z - .16
    for d in (-.11, .11):
        n = 15; t = np.linspace(0, 1, n); C = np.column_stack([np.full(n, x + d), b0 - .22 + (b1 - b0 + .44) * t, z - .035 * np.sin(PI * t)]); h = .085 + .085 * np.sin(PI * t); S = zaokr([(-.5, -.5), (.5, -.5), (.5, .5), (-.5, .5)], .12, 2)[0]; B.ksztalt(C, np.tile([1.0, 0, 0], (n, 1)), np.tile([0, 0, 1.0], (n, 1)), np.stack([S[None, :, 0] * .075 + 0 * h[:, None], S[None, :, 1] * h[:, None]], -1), ZOLTY, (ZOLTY, ZOLTY)); B.siec([[(x + d * 1.36, b, z + .01), (x + d * 1.36, b, z + .018)] for b in (b0, b1)], BIALA_SLABA)
    for b in TORY_SUWNIC:
        B.pudlo((x - .24, b - .10, z - .055), (x + .24, b + .10, z + .055), GRANAT_D)
        for d in (-.17, .17):
            for s in (-1, 1): walec(B, (x + d, b + s * .075, z + .075), (x + d, b + s * .045, z + .075), .042, STAL_D, 18)
    for (b, zl, r, *zaczepy) in hak:
        B.pudlo((x - .20, b - .14, z + .03), (x + .20, b + .14, z + .12), PANC_CS); B.pudlo((x - .13, b - .10, z + .12), (x + .13, b + .10, z + .17), GRAFIT_D); walec(B, (x - .15, b, z + .16), (x + .15, b, z + .16), .055, STAL_D, 22, .012, .02, ZLOTO_S); zz = zl + .16
        for dx in (-.05, .05):
            for db in (-.05, .05): B.rura([[x + dx, b + db, z], [x + dx, b + db, zz + .05]], .0055, STAL_S, 6)
        B.pudlo((x - .085, b - .085, zz), (x + .085, b + .085, zz + .055), ZOLTY); B.pudlo((x - .09, b - .02, zz + .012), (x + .09, b + .02, zz + .02), CZERWONA)
        konce = zaczepy[0] if zaczepy else [(x + np.cos(a) * r, b + np.sin(a) * r, zl) for a in np.linspace(0, 2 * PI, 4, endpoint=False) + PI / 4]              # zawiesia kończą się na ładunku, a nie w powietrzu
        for q in konce: q = np.asarray(q, float); k = norm((q - [x, b, 0]) * [1, 1, 0] + 1e-9); B.rura([[x + k[0] * .08, b + k[1] * .08, zz + .01], q], .0045, STAL_S, 6); B.pudlo(q - .012, q + .012, ZOLTY)


def _brzeg(x, z, zn):
    """Skrajna burta Augusty na przekroju x (jednostki modelu) w pasie wysokości z ± 12, po stronie zn: |y| albo None."""
    _dno(x); i = int(np.clip(np.searchsorted(W['x'], x), 0, len(W['x']) - 1)); j = int((z - W['z0']) / W['oczko']); F = _dno.R[i][:, max(0, j - 8):j + 8].any(1); k = np.nonzero(F)[0]
    if not len(k): return None
    y = W['y0'] + (k + .5) * W['oczko']; return max(0.0, float((y * zn).max()))


def wieza_robocza(B, x, zn):
    """Wieża montażowa na szynach pochylni: opływowy trzon przy burcie, pomosty na kilku wysokościach dosunięte do poszycia, na szczycie żuraw."""
    b = AUGUSTA['b'] + zn * 1.40; e = superelipsa(.105, .058, 40, 2.6); Z = np.array([POCH_Z + .02, POCH_Z + .10, -.35, -.05, .18, .24]); k = np.array([1.45, 1.05, .92, .84, .78, .55]); C = np.column_stack([np.full(6, x), np.full(6, b), Z]); B.ksztalt(C, np.tile([1.0, 0, 0], (6, 1)), np.tile([0, 1.0, 0], (6, 1)), e[None] * k[:, None, None], [PANC], (PANC, PANC)); B.pudlo((x - .20, b - .12, POCH_Z + .012), (x + .20, b + .12, POCH_Z + .07), GRANAT_D)
    for z in (-.42, .16): wyciag(B, e * 1.05, ((x, b, z - .012), (1.0, 0, 0), (0, 1.0, 0)), ((x, b, z + .012), (1.0, 0, 0), (0, 1.0, 0)), ZLOTO if z > 0 else GRANAT_D, (GRAFIT_D, GRAFIT_D))
    B.siec([[(x - .004, b - zn * .0585, z), (x + .004, b - zn * .0585, z)] for z in (POCH_Z + .15, .15)], ROBOCZA); xm = (AUGUSTA['x'] - x) / J                 # rama okrętu patrzy dziobem ku −x, więc jego lewa burta to −b
    for z in (-.34, -.16, .02, .15):
        y = _brzeg(xm, z / J, -zn)
        if y is None or y < 60: continue
        koniec = AUGUSTA['b'] + zn * (y * J + .018); a, c = sorted((b - zn * .03, koniec))
        if abs(b - koniec) > 1.0: continue
        for x0, w in ((x - .13, .010), (x + .13, .010)): B.pudlo((x0 - w, a, z - .034), (x0 + w, c, z - .008), STAL_D)
        B.pudlo((x - .15, a, z - .008), (x + .15, c, z), GRAFIT_S); B.pudlo((x - .15, koniec - .007, z - .010), (x + .15, koniec + .007, z + .004), ZOLTY); B.pudlo((x - .11, (a + c) / 2 - .01, z - .016), (x + .11, (a + c) / 2 + .01, z - .009), ROBOCZA)
        for q in (x - .148, x + .148): B.rura([(q, a, z + .012), (q, c, z + .012)], .0016, ZOLTY, 6)
    # żuraw: obrotnica, prosty wysięgnik z przeciwwagą i płyta pancerza na linach w drodze na swoje miejsce
    zt, Y = .27, np.array([0, -zn * 1.0, 0]); O = np.array([x, b, 0]); walec(B, (x, b, zt - .03), (x, b, zt + .03), .050, STAL_D, 24, .010, .012, ZLOTO_S); B.pudlo((x - .050, b - .055, zt + .03), (x + .050, b + .055, zt + .115), GRANAT_D); B.pudlo((x + .050, b - .030, zt + .05), (x + .056, b + .030, zt + .095), STEROWNIA_S)
    belka(B, O + [0, 0, zt + .14] - Y * .17, O + [0, 0, zt + .14] + Y * .58, .050, .055, ZOLTY, (0, 0, 1.0), .022, .024); belka(B, O + [0, 0, zt + .115] - Y * .20, O + [0, 0, zt + .115] - Y * .10, .090, .085, GRAFIT_D); s_ = .40 + .10 * np.sin(x * 9); W_ = O + [0, 0, zt + .115] + Y * s_; B.pudlo(W_ - [.022, .022, .014], W_ + [.022, .022, .012], GRAFIT_D)
    for d in (-.05, .05): B.rura([W_, W_ + [d, 0, -.085]], .0018, STAL_S, 6)
    B.pudlo(W_ + [-.085, -.050, -.098], W_ + [.085, .050, -.086], PANC_S)


def sorted_box(a, b, r): a, b = np.minimum(a, b) - r * .5, np.maximum(a, b) + r * .5; return a, b


def zbuduj(sc, det=2):
    a = Bufor(); loze(a); sc.dodaj('pochylnia', a); a = Bufor(); wregi(a); wzdluzniki(a); sc.dodaj('wręgi Augusty', a, 60); a = Bufor(); zapas(a, sc); sc.dodaj('części na pochylni', a); a = Bufor(); konstrukcja(a); poklady(a); sc.dodaj('konstrukcja Augusty', a, 60)
    ost = lambda p, r: -200 < p[0] < 590 or p[2] > 95 or r == 'tnwielka'
    sc.okret('augusta', AUGUSTA['x'], AUGUSTA['b'], AUGUSTA['z'], AUGUSTA['kurs'], maska_kadluba, bez_broni=ost)
    LX = float(do_basenu(-385, 0, 0)[0]); sc.okret('augusta', AUGUSTA['x'], AUGUSTA['b'], AUGUSTA['z'] + .20, AUGUSTA['kurs'], maska_ladunku, bron=False)
    M = np.eye(4); M[:3, 3] = 0
    for i, x in enumerate(SZPONY): sc.postaw('szpon', lambda: szpon(det), _prz(x))
    a = Bufor(); tory(a); suwnica(a, LX, [(AUGUSTA['b'], .86, 0, [np.array(do_basenu(*q)) + [0, 0, .20] for q in ((-436, 22, 200), (-436, -22, 200), (-300, 26, 122), (-300, -26, 122))])]); KX = -3.12; suwnica(a, KX, [(AUGUSTA['b'], .495, .055)]); suwnica(a, -4.25, []); sc.dodaj('suwnice', a)
    G = okrety.w_gore(KX, AUGUSTA['b'], .44, .4, J * 27.69 / 36.18); sc.siatka(okrety.czesc_glb('tnGlowna', silniki=.1), G)                          # wielka kula działa (średnica 170 m) na haku
    a = Bufor()
    for x in (-1.26, .29): wieza_robocza(a, x, -1)
    for x in (-3.12, -2.19, -.95, -.02): wieza_robocza(a, x, 1)
    sc.dodaj('wieże montażowe', a); a = Bufor(); los = np.random.default_rng(31)
    import grzbiet
    for _ in range(26):                                                                       # spawacze na wręgach i na krawędzi gotowego poszycia
        k = int(los.choice(np.nonzero((W['x'][W['nr']] > -60) & (W['x'][W['nr']] < 780))[0])); p = W['p'][W['od'][k]:W['od'][k + 1]]; q = p[los.integers(len(p))]; grzbiet.iskra(a, sc, do_basenu(float(W['x'][W['nr'][k]]), q[0] * 1.02, q[1] + 2), .0065, 2.2)
    sc.dodaj('łuki spawalnicze', a)


def _prz(x, b=0.0, z=0.0): M = np.eye(4); M[:3, 3] = (x, b, z); return M
