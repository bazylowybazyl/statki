# CZOŁO „KLIF” · poziomy miasta: stropy, ściany z oknami, tarasy, wielkie półki (huby) z ogrodami i placami. Kształt daje
# czolo_klif_wymiary; tu powstaje z niego siatka. Każdy poziom to ten sam układ: okna cofnięte w cień, nad nimi
# biały pas tarasu z balustradą, na nim ogród tak szeroki, o ile cofa się następny poziom.
import math
import numpy as np
import warsztat as w
import siatki as R
import czolo_klif_wymiary as W
from czolo_klif_bryly import *

CO = 34.0                                            # cofnięcie okien pod białym pasem tarasu


def y_miasta(z):
    """Do jakiego y (od planety) na tej wysokości za krawędzią stoi samo miasto; dalej klif ma własną tylną ścianę."""
    if z > 8170: return -10740.0
    return float(np.interp(z, [-420, -419, -300, 0, 500, 1000, 1900, 3000, 8170], [-1640, -10960, -11713, -12320, -12870, -13180, -13402, -13440, -13577]))


def lico(j, y): return W.lico(y, W.STROPY[j]) + W.oddech(j, y)


def glebia(j, y):
    """Głębokość lica poziomu nr j (0 poza klifem) w punktach y."""
    y = np.asarray(y, float); d = np.zeros_like(y)
    if not 1 <= j < len(W.STROPY): return d
    for a, b in W.zakresy(W.STROPY[j - 1], W.STROPY[j]):
        m = (y >= a) & (y <= b)
        if m.any(): d[m] = lico(j, y[m]) * W.zaokraglij(y[m], a, b)
    return d


def blisko(y, z): return abs(y) < 7200 and -5600 < z < 700


def odcinki(y, przerwy_):
    """Zakresy indeksów (od, do włącznie) punktów poza przerwami; granice przerw muszą już być w y."""
    wew = np.zeros(len(y) - 1, bool); s = (y[1:] + y[:-1]) / 2
    for a, b in przerwy_: wew |= (s > a) & (s < b)
    wyn, od = [], None
    for i, q in enumerate(wew):
        if not q and od is None: od = i
        if q and od is not None: wyn.append((od, i)); od = None
    if od is not None: wyn.append((od, len(wew)))
    return wyn


def zarys(j, a, b, dodatkowe):
    """Punkty zarysu poziomu j między a i b: gęste tam, gdzie lico skręca."""
    z = W.STROPY[j]; ys = np.unique(np.concatenate([probki_y(a, b), [q for q in dodatkowe if a < q < b]])); P = np.stack([-lico(j, ys) * W.zaokraglij(ys, a, b), ys], 1); bl = blisko((a + b) / 2, z) or (a < 0 < b and -5600 < z < 700)
    if bl:                                                                   # szeroki przedział: drobno tylko w pobliżu portali
        n = np.abs(ys) < 7200; i = np.concatenate([np.nonzero(m)[0][uprosc(P[m], t, mk)] for m, t, mk in ((n & (ys < 7200), 8.5, 230.0), (ys <= -7200, 25.0, 700.0), (ys >= 7200, 25.0, 700.0)) if m.any()])
    else: i = uprosc(P, 27.0, 760.0)
    i = np.unique(np.concatenate([i, np.searchsorted(ys, [q for q in dodatkowe if a < q < b])]).astype(int)); return P[i]


def poziom(j, zielen):
    """Okna w cofniętym pasie, nad nimi biały pas tarasu, na nim ogród. Biel rysuje bryłę klifu, okna siedzą w cieniu pod nią."""
    z0, z1 = float(W.STROPY[j - 1]), float(W.STROPY[j]); gz = j % 3 == 0; f = (z1 - z0) * (W.PAS_GZYMSU if gz else W.PAS); zs = z1 - f; m0 = BIEL if gz else BIEL2
    for a, b in W.zakresy(z0, z1):
        ps, pt = W.wyciecia((z0 + zs) / 2), W.wyciecia(z1 - f / 2); amf = W.Z_DNA < z1 < W.BELKA[1] + 2; dod = sorted({q for p in ps + pt for q in p} | ({-1610.0, -1540.0, 1540.0, 1610.0} if amf else set())); P = zarys(j, a, b, dod); n = normalne(P); y = P[:, 1]; D = -P[:, 0]
        if len(P) < 3: continue
        dol, gora = glebia(j - 1, y), glebia(j + 1, y); bl = -5600 < z1 < 700
        for i0, i1 in odcinki(y, ps):                                        # okna
            q = P[i0:i1 + 1] - n[i0:i1 + 1] * CO; q[:, 0] = np.minimum(q[:, 0], -.5); gest = bl and abs(q[:, 1].mean()) < 9000; h = [z0 - 3, zs - 7, zs] if gest or gz else [z0 - 3, zs]
            plat(np.stack([pion(q, t) for t in h], 1), lambda u, v: K(SZKLO_C if gz else w.glazing) if v == 0 else K(CIEPLA if gz else CICHA), ('od', (4000.0, float(q[:, 1].mean()), (z0 + z1) / 2)), 34)
            s = np.nonzero(D[i0:i1 + 1] - CO - dol[i0:i1 + 1] > 0)[0]        # poziom wystaje nad poprzedni: spód
            if len(s) > 1: x1 = -np.maximum(np.minimum(dol[i0:i1 + 1] - 40, D[i0:i1 + 1]), 0); zd = z0 - 2.0; plat(np.stack([np.stack([q[:, 0], q[:, 1], 0 * x1 + zd], 1), np.stack([np.maximum(x1, q[:, 0]), q[:, 1], 0 * x1 + zd], 1)], 1), SPOD, (0, 0, -1), 60)      # pod wierzchem tarasu albo huby, żeby go nie przykryć
        for i0, i1 in odcinki(y, pt):                                        # pas: spód, wypukłe czoło, krawędź; za nim taras
            p, m = P[i0:i1 + 1], n[i0:i1 + 1]; e = lambda d, h: pion(np.stack([np.minimum((p - m * d)[:, 0], 0), (p - m * d)[:, 1]], 1), h); sr = ('od', (4000.0, float(p[:, 1].mean()), z1 - 8)); t = W.cien(p[:, 1], z1) * W.warstwa(p[:, 1], z1)
            pr = [(CO + 1, 0, SPOD, 1), (3, 0, m0, .86), (-3, .30, m0, 1.0), (0, .84, m0, 1.08), (3, 1.0, None, 1)] if not (bl and abs(p[:, 1].mean()) < 9000) else [(CO + 1, 0, SPOD, 1), (3, 0, m0, .86), (-1, .16, w.glazing, 1), (-2, .16 + 10.5 / f, m0, 1.0), (-1, .80, GRA, 1), (-1, .80 + 2.4 / f, m0, 1.06), (3, 1.0, None, 1)]
            plat(np.stack([e(d, zs + h * f + (1.3 if h == 1 else 0)) for d, h, _, _ in pr], 1), lambda u, v: K(pr[v][2], float(t[u]) * pr[v][3]), sr, 40)
            Dk, Gk = D[i0:i1 + 1], np.minimum(gora[i0:i1 + 1], D[i0:i1 + 1]); stok = np.sqrt(1 + np.gradient(Gk, p[:, 1]) ** 2); s = np.maximum(Dk - Gk, 0) + np.minimum(CO * 1.15 * stok + 14, 420)      # pod okna następnego poziomu, także na stromym boku fałdy
            if abs(z1 - W.STALE[1][0]) < 1: s = np.where(np.abs(p[:, 1]) < 2700, Dk, s)      # strop pod całym portalem
            s = np.where(amf & (np.abs(p[:, 1]) < 1560), CO + 60, s); xs = lambda f_: np.stack([np.minimum(-Dk + s * f_, 0), p[:, 1], 0 * Dk + z1], 1); szer = float(np.percentile(s, 80 if bl else 50))
            if szer < 70: plat(np.stack([e(4, z1), xs(1)], 1), CHODNIK, (0, 0, 1), 60)
            else: plat(np.stack([e(4, z1), xs(min(.3, 14 / szer)), xs(.72), xs(1)], 1), lambda u, v, y_=p[:, 1], pod=abs(z1 - W.STALE[1][0]) < 1: K((CHODNIK, JEZDNIA if pod and abs(y_[u]) < 2700 else TRAWA, CHODNIK)[v]), (0, 0, 1), 60)
            zielen.append((j, p, m, Dk, np.where(amf & (np.abs(p[:, 1]) < 1560), 0, np.maximum(Dk - Gk, 0) + CO + 14), f))
        # ściana od strony miasta tam, gdzie za krawędzią nic nie stoi
        g = max(a, y_miasta((z0 + z1) / 2) - 60)
        if z1 > W.Z_POKLADU and g < b - 30:
            if a > 0: g = a
            for h0, h1, k, o in ((z0, zs, w.glazing, CO), (zs, z1 + 1.3, m0, 0)): czworokaty([[(0, g + (o if a > 0 else 0), h0), (0, b - o, h0), (0, b - o, h1), (0, g + (o if a > 0 else 0), h1)]], k, (1, 0, 0))


def ogrody_tarasow(zielen):
    """Zieleń na tarasach: firany zwisów w wielkich płatach i korony za balustradą; drobniejsze przy portalach."""
    Pk, rk = [], []
    for j, p, m, D, s, f in zielen:
        z = float(W.STROPY[j]); g = los(j, int(p[0, 1]), 3); c = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(p, axis=0).T))]); bl = blisko(float(p[:, 1].mean()), z)
        if c[-1] < 120: continue
        zwis(p, m, z, lambda y: np.where((np.abs(y) < 4300) & (z < -400), .32, 1) * np.clip((W.zarosla(y, z) - .60) * 5, 0, 1), j * 3 + 1, 56 if bl else 132, (f * .22, f * .95), 2.0, not bl)
        if -4700 < z < -4200 or -2750 < z < -1780:                 # przy portalach: żywopłot i krzewy przewieszone przez balustradę, płyty czoła
            t = np.arange(8, c[-1], 25.0); y = np.interp(t, c, p[:, 1]); k = np.nonzero((np.abs(y) < 3700) & (W.zarosla(y, z) + .05 * np.sin(y / 60) > .60))[0]
            if len(k): x = np.interp(t[k], c, p[:, 0]) + 1; kepy(np.stack([x + g.uniform(-3, 5, len(k)), y[k], z - g.uniform(0, 7, len(k))], 1), g.uniform(12, 20, len(k)), j + 900, .8)
            t = np.arange(24, c[-1], 48.0); y = np.interp(t, c, p[:, 1]); k = np.abs(y) < 4300; q = np.stack([np.interp(t, c, p[:, a] + m[:, a] * 3.6) for a in (0, 1)], 1)[k]; ta = np.stack([np.gradient(p[:, a], c) for a in (0, 1)], 1); ta = np.stack([np.interp(t, c, ta[:, a]) for a in (0, 1)], 1)[k]
            m_ = lambda v: np.stack([np.interp(v, p[:, 1], m[:, a]) for a in (0, 1)], 1)
            if len(q): fuga = lambda v0, v1: czworokaty(np.stack([pion(q - ta * .7, z - f + v0 * f), pion(q + ta * .7, z - f + v0 * f), pion(q + ta * .7, z - f + v1 * f), pion(q - ta * .7, z - f + v1 * f)], 1), GRA, (-1, 0, 0)); fuga(.02, .15); fuga(.32, .78); r = q - m_(y[k]) * (CO + 2); czworokaty(np.stack([pion(r - ta * 3, W.STROPY[j - 1]), pion(r + ta * 3, W.STROPY[j - 1]), pion(r + ta * 3, z - f), pion(r - ta * 3, z - f)], 1), KOSC, (-1, 0, 0))
        sz = np.where(s > 66, s, 0); w_ = lambda u: np.stack([-D + s * u, p[:, 1], 0 * D + z], 1); jest = lambda y: (np.interp(y, p[:, 1], sz) > 66) & (W.zarosla(y, z) > (.40 if bl else .47)); kom = (44 if abs(float(p[:, 1].mean())) < 4200 and z > -700 else 62) if bl else 165
        if (sz > 0).any() and z > -5300: runo(w_(.16), w_(.60), 17 if bl else 24, j * 5 + int(abs(p[0, 1])) % 97, kom, (0, .05, .5, .97), jest)
        k = int(c[-1] / (520 if bl else 1500))
        if k: t = g.uniform(0, c[-1], k); y = np.interp(t, c, p[:, 1]); d = np.interp(t, c, D); q = np.interp(t, c, s); ok = (q > 66) & (z > -5300); Pk += [(-b_ + e * g.uniform(.12, .72), a_, z) for a_, b_, e in zip(y[ok], d[ok], q[ok])]; rk += [min(26 if bl else 40, e * .2) * g.uniform(.7, 1.2) for e in q[ok]]
    kepy(Pk, rk, 77); print(f'  kępy na tarasach: {len(Pk)}', flush=True)


# ── Huby ──
RODZAJ = {0: 'korona', 1: 'korona', 7: 'plac', 18: 'plac', 30: 'plac', 31: 'przystan', 32: 'przystan', 35: 'przystan', 37: 'przystan', 2: 'las', 5: 'las', 9: 'las', 15: 'las', 24: 'las', 29: 'las', 28: 'las', 34: 'las'}


def brzeg_huby(k):
    z, c, s, r, _, _ = W.HUBY[k]; j = int(np.abs(W.STROPY - z).argmin()); ys = probki_y(max(c - s, W.Y_PLANETA), min(c + s, W.Y_KOSMOS), 200, 200, 20); P = np.stack([-W.huba(ys, c, s, r), ys], 1); bl = blisko(c, z); return P[uprosc(P, 8.0 if bl else 16.0, 190.0 if bl else 340.0)], j, bl


def huba_bryla(k):
    """Półka jak muszla: płaski wierzch, białe czoło z wstęgą światła i zamieszkana czasza, która schodzi do ściany klifu."""
    z, c, s, r, _, sala = W.HUBY[k]; G, H = W.grubosc(s, r), W.czasza(r); P, j, bl = brzeg_huby(k); z = z + 2.5      # nad tarasem stropu, w którym siedzi półka
    y = P[:, 1]; D = -P[:, 0]; pod = glebia(j, y); ok = np.nonzero(D > np.minimum(pod, D * 2) - 60)[0]; i0, i1 = ok[0], ok[-1] + 1; P, D, y = P[i0:i1], D[i0:i1], y[i0:i1]; n = normalne(P); nad = glebia(j + 1, y)
    e = lambda d, h: pion(np.stack([np.minimum((P - n * d)[:, 0], 0), (P - n * d)[:, 1]], 1), z + h); sw = CIEPLA if k % 3 else DZIEN; q = (D / D.max()) ** .7; zew = ('od', (4000.0, c, z + 400))
    pr = [(0, -G, BIEL), (-3, -G * .5, BIEL), (0, -13, GRA), (3, -12, CICHA), (3, -8, BIEL), (0, -7, BIEL), (0, 1.6, KOSC), (2.4, 1.6, KOSC), (2.4, 0, KOSC)] if bl else [(0, -G, BIEL), (-3, -G * .4, BIEL), (0, 1.6, KOSC), (2.4, 0, KOSC)]
    plat(np.stack([e(d, h) for d, h, _ in pr], 1), lambda u, v: K(pr[v][2]), zew, 34)
    # czasza: pierścienie od czoła do nasady, w nich okna i wstęgi
    pier = [(0, sw), (.02, SPOD), (.07, BIEL), (.15, w.glazing), (.22, KOSC), (.31, w.glazing), (.37, KOSC), (.47, CICHA if k % 2 else w.glazing), (.50, KAMIEN), (.72, KAMIEN), (1.0, KAMIEN)] if r > 1500 else [(0, sw), (.03, BIEL), (.16, w.glazing), (.26, KOSC), (.5, KAMIEN), (1.0, KAMIEN)]
    def pas(t):
        h = z - G - (H - G) * q * (1 - (1 - t) ** 1.75); wew = np.maximum(glebia(max(j - int(H * .8 // 180), 1), y) - 90, 0); return np.stack([np.minimum(-D + 9 + np.maximum(D - 9 - wew, 0) * t ** 1.12, 0), y, h], 1)
    warstwy = [e(0, -G), e(9, -G)] + [pas(t) for t, _ in pier]; bar = [SPOD, SPOD] + [m for _, m in pier[:-1]]; warstwy[2] = pas(0) ; plat(np.stack([warstwy[0], *[pas(t) for t, _ in pier]], 1), lambda u, v: K(([SPOD] + [m for _, m in pier])[v]), ('od', (0.0, c, z + H)), 34)
    for t0 in np.linspace(.12, .88, max(3, int(s / (330 if bl else 560)))):  # żebra czaszy
        i = int(np.clip(t0 * len(P), 1, len(P) - 2)); L = np.array([pas(t)[i] for t in (0, .2, .45, .75, 1.0)]); b = V3(0, 1, 0) * (7 + .004 * r); d = np.array([2, 16, 20, 24, 26])[:, None] * V3(-.55, 0, -.83); L2 = L + d
        plat(np.stack([L - b, L2 - b * .7, L2 + b * .7, L + b], 1), lambda u, v: K((KAMIEN, BIEL, KAMIEN)[v]), (-.5, 0, -.9), 20)
    # wierzch: promenada przy krawędzi, dalej ogród albo plac
    xe, xw = e(2.4, 0)[:, 0], -np.maximum(np.minimum(nad, D) - CO - 16, 0); xw = np.maximum(xw, xe); rodz = RODZAJ.get(k, 'park')
    tab = dict(korona=((.05, CHODNIK), (.40, TRAWA), (.46, CHODNIK), (.75, TRAWA2), (1, CHODNIK)), las=((.05, CHODNIK), (.62, TRAWA), (.68, CHODNIK), (1, TRAWA)), park=((.05, CHODNIK), (.30, TRAWA2), (.34, CHODNIK), (.56, WODA), (.60, CHODNIK), (.86, TRAWA), (1, CHODNIK)),
               plac=((.05, CHODNIK), (.075, JEZDNIA), (.20, TRAWA), (.23, CHODNIK), (.24, CICHA), (.33, JEZDNIA), (.36, KAMIEN), (.47, TRAWA2), (.50, KAMIEN), (.60, JEZDNIA), (.61, CICHA), (.80, CHODNIK), (1, KAMIEN)), przystan=((.05, CHODNIK), (.054, CYJAN), (.40, JEZDNIA), (.41, CICHA), (.70, KAMIEN), (1, CHODNIK)))[rodz]
    plat(np.stack([np.stack([xe + (xw - xe) * t, y, 0 * y + z], 1) for t in (0.0, *[t for t, _ in tab])], 1), lambda u, v: K(tab[v][1]), (0, 0, 1), 60)
    if z > W.Z_POKLADU:                                                      # tył półki wysuniętej poza klif
        a, b = (max(y[0], y_miasta(z)), y[-1]) if c < 0 else (y[0], y[-1]); t = np.linspace(a, b, 9)
        if b > a: g = np.array([np.interp(t, y, pas(v)[:, 2]) for v in (0, 1)]); plat(np.stack([np.stack([0 * t, t, 0 * t + z + 1.6], 1), np.stack([0 * t, t, g[0]], 1), np.stack([0 * t, t, g[1]], 1)], 1), lambda u, v: K((BIEL, w.glazing)[v]), (1, 0, 0), 60)
    return dict(k=k, z=z, P=P, n=n, D=D, xe=xe, xw=xw, rodzaj=rodz, blisko=bl, r=r, s=s, c=c, G=G, sala=sala)


def ogrody_hub(huby):
    """Lasy, szpalery i zwisy na wielkich półkach: zwarte runo w pasach zieleni, przy nim pojedyncze kępy."""
    for h in huby:
        g = los(h['k'], 11); y = h['P'][:, 1]; rodz = h['rodzaj']; z = h['z']; szer = h['xw'] - h['xe']; kom = 52 if h['blisko'] else 95; f = lambda t: np.stack([h['xe'] + szer * t, y, 0 * y + z], 1)
        pasy = {'las': ((.08, .60), (.71, .97)), 'korona': ((.08, .38), (.50, .74)), 'park': ((.08, .28), (.63, .84)), 'plac': ((.09, .19), (.375, .46)), 'przystan': ((.72, .97),)}[rodz]
        for i, (a, b) in enumerate(pasy):
            gl = (b - a) * float(szer.max()); rz = np.concatenate([[0, .03], np.linspace(.06, .97, max(2, min(7, int(gl / (kom * 1.1)) + 1)))[1:]]); prog_ = {'las': -.75, 'korona': -.25, 'park': -.15, 'plac': -.35, 'przystan': -.1}[rodz]; fz = g.uniform(0, 6)
            runo(f(a), f(b), 20 if h['blisko'] else 27, h['k'] * 9 + i, kom, rz, lambda q: (np.sin(q / 173.0 + fz) + .6 * np.sin(q / 61.0 + fz * 2) > prog_) & (np.interp(q, y, szer) > 150))
        ile = int(min(22, float(np.trapezoid(szer, y)) / 70000)); a = g.uniform(y[0], y[-1], ile * 2); s_ = np.interp(a, y, szer); ok = s_ > 120; a, s_ = a[ok][:ile], s_[ok][:ile]; kepy(np.stack([np.interp(a, y, h['xe']) + s_ * g.uniform(.06, .95, len(a)), a, 0 * a + z], 1), g.uniform(22, 44, len(a)) * (.62 if h['blisko'] else 1), h['k'] + 100)
        zwis(h['P'], h['n'], z, lambda y, f_=los(h['k'], 2).uniform(0, 6): np.clip(np.sin(y / 210.0 + f_) + .5 * np.sin(y / 83.0) - .25, 0, 1), h['k'] + 5, 56 if h['blisko'] else 125, (h['G'] * .3, h['G'] * 1.05), 1.0)


def zbuduj():
    zielen = []
    for j in range(1, len(W.STROPY)): poziom(j, zielen)
    a = zamknij('Klif · poziomy miasta'); ogrody_tarasow(zielen); b = zamknij('Klif · zieleń tarasów')
    huby = [huba_bryla(k) for k in range(len(W.HUBY))]; c = zamknij('Klif · huby'); ogrody_hub(huby); d = zamknij('Klif · ogrody hub')
    return [a, b, c, d], huby
