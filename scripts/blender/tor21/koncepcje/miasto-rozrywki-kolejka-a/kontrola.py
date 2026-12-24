# KOLEJKA „PASAT” i PARK „RAFA” · kontrola skrajni i przenikania z budowlami miasta, bez Blendera (same wzory z uklad.py).
#   python kontrola.py        → konsola i .tmp/miasto-rozrywki/atrakcje/kolejka-a/kontrola.json
import json
import math
import sys
from pathlib import Path
import numpy as np
TU = Path(__file__).resolve().parent; sys.dont_write_bytecode = True; sys.path.insert(0, str(TU))
import kolejka as Q, park as PK                                                # noqa: E402
U = Q.U
# Bryły budowli jedynych: pół szerokości wzdłuż x, wzdłuż g, wysokość (zgrubnie, z zapasem na obrót)
BRYLY = dict(manta=(800, 330, 625), lodzik=(270, 200, 540), perla=(290, 290, 560), wir=(330, 330, 910), zagiel=(380, 380, 1830), cien=(160, 160, 760), meduza=(260, 260, 345), bukszpryt=(340, 200, 185), wachlarz=(560, 560, 1500), grzywacz=(300, 240, 390), stepka=(240, 140, -1350))
PROMY = [((8002, -150, 120), (3850, -40, 140), 210), ((3350, 660, 150), (6100, 3350, 120), 260), ((6100, 3350, 160), (13782, 3748, 180), 420), ((8002, -150, 170), (17927, 6544, 900), 260), ((8302, -650, 220), (22250, 500, 140), 520)]


def odl_od_lamanej(P, L):
    """Najmniejsza odległość punktów P (n × 3) od łamanej L (m × 3)."""
    d = np.full(len(P), 1e9)
    for a, b in zip(L, L[1:]): ab = b - a; t = np.clip(((P - a) @ ab) / (ab @ ab), 0, 1); d = np.minimum(d, np.linalg.norm(P - a - t[:, None] * ab, axis=1))
    return d


def main():
    K = Q.kolejka(); S = K['belka']['os']; O = K['obieg']['os']; pod = Q.podpory(); W = []; ok = True
    def w(nazwa, wynik, dobrze): nonlocal ok; ok &= bool(dobrze); W.append(dict(co=nazwa, wynik=wynik, dobrze=bool(dobrze))); print(('  dobrze ' if dobrze else '  ŹLE    ') + f'{nazwa}: {wynik}')
    stopy = np.array([s for p in pod for s in p['stopy']]); wsz = np.vstack([O, stopy] + [o for o in PK.osie().values()])
    w('pas gracza w kanale (g > −1060)', f'najmniejsze g całości {wsz[:, 1].min():.0f} m', wsz[:, 1].min() > -1060)
    u, v = U.w_osi(O[:, 0], O[:, 1], U.KOLO['s']); r = np.hypot(v, O[:, 2] - U.KOLO['h']); m = np.abs(u) < 190
    w('Koło Fortuny: belka przechodzi w świetle obręczy, poniżej gondol', f'odległość od środka w płaszczyźnie Koła {r[m].min():.0f}–{r[m].max():.0f} m (gondole od 1430, obręcz od 1670), wysokość {O[m, 2].min():.0f}…{O[m, 2].max():.0f} m', r[m].max() < 1380)
    w('otwór Koła dla okrętu (nad mostem, h > 170)', f'punktów belki w otworze: {int((m & (O[:, 2] > 170)).sum())}', not (m & (O[:, 2] > 170)).any())
    mm = (np.abs(v) < 130) & (u > -2400) & (u < 2100); w('Most Złudzeń (pomost 20…162, kratownica do −280)', f'belka pod mostem na h {O[mm, 2].min():.0f}…{O[mm, 2].max():.0f} m', O[mm, 2].max() < -400)
    sz = (np.abs(O[:, 0] - 9900) < 1500) & (O[:, 1] < 1380) & (O[:, 1] > -980) & (U.zapad(O[:, 0], O[:, 1]) > 0) & (O[:, 2] < 26); szs = (np.abs(stopy[:, 0] - 9900) < 1500) & (stopy[:, 1] < 1380) & (U.zapad(stopy[:, 0], stopy[:, 1]) > 0)
    g_min = O[(np.abs(O[:, 0] - 9900) < 1500) & (O[:, 2] < 0), 1].min(); w('szyb dla okrętów w Zapadlisku (3,0 × 2,0 km: |x − 9900| < 1500, g < 1380)', f'punktów belki {int(sz.sum())}, stóp podpór {int(szs.sum())}; belka najbliżej na g = {g_min:.0f} m', not sz.any() and not szs.any())
    d = np.hypot(O[:, 0] - U.PRZYSTAN[0], O[:, 1] - U.PRZYSTAN[1]).min(); w('Przystań Zero (tarcza Ø 840 m)', f'najbliżej {d:.0f} m od osi trzonu', d > 520)
    for n, x, g, kat, sk in U.JEDYNE:
        a, b, h = BRYLY[n]; dx, dg = np.abs(wsz[:, 0] - x) - a, np.abs(wsz[:, 1] - g) - b; dd = np.hypot(np.maximum(dx, 0), np.maximum(dg, 0)) if n != 'wachlarz' else np.maximum(np.hypot(wsz[:, 0] - x, wsz[:, 1] - g) - a, 0); nad = wsz[:, 2] > abs(h) + 60 if h > 0 else wsz[:, 2] > h + 60; mk = (dd < 1) & ~nad
        w(f'budowla „{n}”', f'najbliżej w planie {dd.min():.0f} m' + ('' if dd.min() > 0 else f', nad nią na h ≥ {wsz[dd < 1, 2].min():.0f} m'), not mk.any())
    for (s, a, b) in U.REDY: e = ((wsz[:, 0] - s[0]) / a) ** 2 + ((wsz[:, 1] - s[1]) / b) ** 2; w(f'Reda ({s[0]:.0f}, {s[1]:.0f}) wolna', f'najbliższy punkt na {math.sqrt(e.min()):.2f} promienia', e.min() > 1.0)
    br = (S[:, 0] > 21750) & (S[:, 0] < 23150); w('wejście jachtów do Mariny Zero (brama x 21,75–23,15 km nad pomostami 2 i 3, lot na h 200–330)', f'belka na h {S[br, 2].min():.0f}…{S[br, 2].max():.0f} m, prześwit {S[br, 2].min() - 330 - 10:.0f} m', S[br, 2].min() > 420)
    ms = stopy[(stopy[:, 0] > 20650) & (stopy[:, 0] < 23750)]; dp = np.abs(ms[:, None, 0] - np.array(U.POMOSTY)[None]).min(1) if len(ms) else np.array([999.]); w('stopy podpór między pomostami mariny', f'{len(ms)} stóp, najbliżej osi pomostu {dp.min():.0f} m (pomost z palcami ±150)', dp.min() > 170)
    for i, (A, C, lu) in enumerate(PROMY):
        t = np.linspace(0, 1, 60)[:, None]; L = np.array(A, float) + (np.array(C, float) - np.array(A, float)) * t; L[:, 2] += 4 * t[:, 0] * (1 - t[:, 0]) * lu; dd = odl_od_lamanej(O, L).min(); w(f'trasa promów {i + 1}', f'najbliżej {dd:.0f} m', dd > 200)
    jb = (S[:, 0] > 15700) & (S[:, 0] < 18700) & (np.arange(len(S)) < K['belka']['petla'][0]); w('jachty mariny → liście palmy (h 200–330) nad belką za parkiem', f'belka na h {S[jb, 2].min():.0f}…{S[jb, 2].max():.0f} m', S[jb, 2].max() < 150)
    kx, kg = U.punkt_zapadu(np.array([1.06, .99, .84]), U.KURTYNA[0]); L = np.array([(kx[0], kg[0], 22), (kx[1], kg[1], 22), (kx[1], kg[1], -560), (kx[2], kg[2], -560)]); dd = odl_od_lamanej(O, L).min(); w('Kurtyna (przelew i pierwszy spad)', f'najbliżej {dd:.0f} m', dd > 150)
    gr = U.wysokosc(S[:, 0][None], S[:, 1][None])[0]; pr = S[:, 2] - Q.BELKA['wys'] - gr; i = int(np.argmin(pr)); w('prześwit pod belką nad gruntem i wodą', f'najmniej {pr[i]:.0f} m w x = {S[i, 0]:.0f}', pr[i] > 12)
    pal = U.palma_lad(O[:, 0], O[:, 1]).max(); w('palma (falochron i liście)', f'belka najbliżej {-pal:.0f} m od brzegu falochronu', pal < -60)
    w('tunel toru szybkiego ruchu (strop na z −2750, czyli h −2331)', f'najniższy punkt kolejki h {wsz[:, 2].min():.0f} m', wsz[:, 2].min() > -2000)
    # park: stoi na wodzie, nie na cudzym lądzie
    xx, gg = np.meshgrid(np.arange(15800, 19250, 20.0), np.arange(380, 1900, 20.0)); m = PK.brzeg(xx, gg) > 0; L = U.lad(xx, gg); w('park „Rafa” stoi na wolnej wodzie laguny', f'{m.sum() * 400 / 1e6:.2f} km² wyspy, z tego {int((m & (L > 0)).sum()) * 400 / 1e4:.1f} ha na dzisiejszym lądzie; cieśnina przy plaży min {(-L[m]).min():.0f} m od brzegu', not (m & (L > 0)).any())
    dp_ = min(float(np.linalg.norm(o[:, None, :] [::8] - S[None, ::4], axis=2).min()) for o in PK.osie().values()); w('kolejki parku a belka „Pasatu”', f'najbliżej {dp_:.0f} m', dp_ > 60)
    o = K['obieg']; ruch = o['v'] > 1; w('przeciążenia w granicach', f'pion {o["g_pion"][ruch].min():+.2f}…{o["g_pion"][ruch].max():+.2f} g, bok do {np.abs(o["g_bok"][ruch]).max():.2f} g', o['g_pion'][ruch].min() > Q.GRANICE['pion'][0] and o['g_pion'][ruch].max() < Q.GRANICE['pion'][1] and np.abs(o['g_bok'][ruch]).max() < Q.GRANICE['bok'])
    # składy w kadrach przelotu: ile jedzie w polu widzenia (do 9 km przed okrętem, po stronie miasta)
    for x in (0, 3, 6, 9, 12, 16, 21, 27):
        ile = [sum(1 for s, P, T, G_, vv in Q.sklady(x * 2.0 + dt) if vv > 20 and x * 1000 - 500 < P[0] < x * 1000 + 9000) for dt in np.arange(0, K['okres'], 7.0)]; w(f'składy w ruchu w kadrze x = {x} km', f'od {min(ile)} do {max(ile)}, średnio {np.mean(ile):.1f}', min(ile) >= 1 or x >= 21)
    print('WYNIK:', 'wszystko wolne' if ok else 'są kolizje'); p = TU.parents[4] / '.tmp/miasto-rozrywki/atrakcje/kolejka-a/kontrola.json'; p.write_text(json.dumps(W, ensure_ascii=False, indent=1), encoding='utf-8')


if __name__ == '__main__': main()
