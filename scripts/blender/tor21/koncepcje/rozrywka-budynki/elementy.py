# ELEMENTY MIASTA ROZRYWKI: wspólny słownik dla wszystkich budynków (opis stylu: docs/nowa-gra/STYL-miasto-rozrywki.md).
# Barwy, warstwy z okapem, płatki muszli, tarasy z basenem, markizy, balustrady ze światłem, ekrany w bryle, wejścia, palmy, ludzie,
# jachty, a dla półświatka neony, rury i dobudówki. Wszystko trafia do bufora `siatki`; część zamyka `czesc(nazwa)`.
#
# UKŁAD BUDYNKU: metry, zero w środku podstawy na poziomie bulwaru, +Y lico (ku wodzie i kanałowi), −Y tył (ku ścianie miasta i planecie),
# +X kierunek lotu gracza, +Z góra; poniżej zera jest dolne miasto. Lustro wody: Z_WODY.
# PLAN to łamana (x, y): zamknięta przeciwnie do zegara, otwarta z zewnętrzną stroną po PRAWEJ stronie biegu.
import math
import numpy as np
import warsztat as w
import siatki as R
import o_grzbiet_narz as N
import zielen as Z
import baza
from siatki import K, V3
from czolo_klif_bryly import plat, plat_barw, czworokaty, skrzynki, pion, los

pi = math.pi
Z_WODY = -4.0                                        # lustro laguny względem bulwaru
PIETRO, WARSTWA, POLKA = 3.5, 14.0, 70.0             # okno, warstwa z okapem (4 piętra), półka z ogrodem (5 warstw)

# ── Barwy (liniowe) i kody powierzchni ──
_k = lambda n, rgb, kod=0.0: w.nowy_kolor('Rozrywka • ' + n, rgb, kod)
BIEL = _k('biel okapów', (.74, .70, .62))            # najjaśniejsza: rysuje warstwy z daleka
MUSZLA = _k('porcelana płatka', (.69, .645, .57))    # wielkie gładkie płaszczyzny
MACICA = _k('macica perłowa', (.60, .50, .455))      # wnętrze płatka, lekko różowe
KAMIEN = _k('kamień cokołu', (.43, .40, .345))
PIASKOWIEC = _k('piaskowiec', (.50, .385, .255))     # cokoły, schody, mury nad plażą
POSADZKA = _k('posadzka', (.40, .37, .315), .06)
DREWNO = _k('pokład', (.235, .135, .068))            # tarasy przy basenach, pomosty
SPOD = _k('spód okapu', (.30, .285, .26))
ZLOTO = w.brass
CIEMNE = _k('ciemny metal', (.030, .034, .040))
SZKLO = w.glazing                                    # okna 4,5 × 3,5 m
SZKLO_C = _k('ciemny pas', (.020, .036, .047))
SALA = _k('wnętrze sali', (.62, .33, .125), .61)     # oświetlone wnętrze w głębi
SALA2 = _k('wnętrze sali przygaszone', (.30, .15, .055), .61)
CIEPLA = _k('linia ciepła', (1.0, .58, .23), .81)
CICHA = _k('linia cicha', (.40, .215, .080), .81)
LAMPA = _k('kula lampy', (1.0, .74, .46), .85)
BASEN = _k('basen', (.045, .52, .58), .61)           # podświetlony od dna: świeci także w nocy
BASEN_C = _k('basen głęboki', (.010, .24, .36), .61)
PRZELEW = _k('krawędź przelewowa', (.16, .66, .72), .61)
TRAWA, ZIEMIA = N.trawa, N.ziemia
# Akcenty: jeden na budynek, zawsze w zagłębieniu (wnęka, spód, wnętrze), najwyżej 3% powierzchni.
KORAL = _k('akcent koral', (1.0, .20, .11), .81)     # kasyna
KARMIN = _k('akcent karmin', (.80, .035, .075), .81)
TURKUS = _k('akcent turkus', (.05, .68, .78), .85)   # nabrzeże
MAGENTA = _k('akcent magenta', (1.0, .055, .36), .81)          # tylko strefa zabawy i półświatek
FIOLET = _k('akcent fiolet', (.34, .10, 1.0), .81)
ABSYNT = _k('akcent absynt', (.20, 1.0, .30), .81)   # tylko półświatek
CZERWONE = _k('światło masztu', (1.0, .045, .015), .81)
# Półświatek: te same bryły od spodu.
BETON = _k('mokry beton', (.090, .092, .092), .06)   # kod posadzki
BETON_J = _k('beton', (.185, .175, .155))
RDZA = _k('rdza', (.21, .072, .026))
BLACHA = _k('blacha dobudówek', (.12, .135, .14), .23)
TKANINA = tuple(_k(f'tkanina {i}', c) for i, c in enumerate(((.72, .68, .60), (.62, .13, .065), (.045, .30, .33), (.66, .40, .10), (.33, .055, .12))))
UBRANIA = ((.72, .70, .66), (.55, .10, .06), (.05, .08, .16), (.08, .32, .34), (.62, .42, .14), (.03, .03, .035), (.60, .32, .34))


# ── Płaszczyzny i plany ──
odsun = N.odsun                                      # odsun(plan, d, zamk): d > 0 na zewnątrz


def elipsa(rx, ry, n=48, x=0.0, y=0.0, p=2.0, kat=0.0, a0=0.0, a1=360.0):
    """Superelipsa przeciwnie do zegara; p = 2 elipsa, 3–4 zaokrąglony prostokąt. a0…a1 [°] — łuk otwarty."""
    pelna = abs(a1 - a0) >= 359.9; a = np.radians(np.linspace(a0, a1, n + (0 if pelna else 1), endpoint=not pelna)); c, s = np.cos(a), np.sin(a)
    u, v = rx * np.sign(c) * np.abs(c) ** (2 / p), ry * np.sign(s) * np.abs(s) ** (2 / p); k, q = math.cos(kat), math.sin(kat); return np.stack([x + u * k - v * q, y + u * q + v * k], 1)


def faluj(plan, amp, ile, faza=0.0, zamk=True):
    """Falista krawędź: `ile` fal na obwodzie o wychyleniu `amp` [m]."""
    d = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(np.concatenate([plan, plan[:1]]) if zamk else plan, axis=0).T))]); s = d[:len(plan)] / d[-1]
    return odsun(plan, amp * np.sin(2 * pi * ile * s + faza), zamk)


def profil(plan, lista, zamk=True, kat=34.0):
    """Przekrój przeciągnięty wzdłuż planu: [(odsunięcie na zewnątrz, z, barwa do następnego), …]; odsunięcie i z mogą być tablicami na punkt planu.
    Bieg profilu od wnętrza u dołu, na zewnątrz, ku górze i z powrotem daje lica na zewnątrz. Barwa None = przerwa, szkło dostaje płaskie ściany."""
    n = len(plan); W = [np.column_stack([odsun(plan, np.broadcast_to(np.asarray(d, float), (n,)), zamk) if np.any(np.asarray(d)) else plan, np.broadcast_to(np.asarray(z, float), (n,))]) for d, z, _ in lista]
    bieg = []
    for i in range(len(lista) - 1):
        m = lista[i][2]
        if m is None: bieg = _zamknij_bieg(W, bieg, zamk, kat); continue
        if m in (SZKLO, SZKLO_C): bieg = _zamknij_bieg(W, bieg, zamk, kat); R.siec(np.stack(W[i:i + 2], 1), K(m), zu=zamk, kat=1.0); continue
        bieg.append((i, m))
    _zamknij_bieg(W, bieg, zamk, kat)


def _zamknij_bieg(W, bieg, zamk, kat):
    if bieg: a = bieg[0][0]; b = [K(m) for _, m in bieg]; R.siec(np.stack(W[a:a + len(bieg) + 1], 1), lambda i, j: b[j], zu=zamk, kat=kat)
    return []


def pokrywa(plan, z, m, dol=False): N.plyta(plan, z, m, dol)


# ── Warstwa: podstawowy klocek stylu ──
def warstwa(plan, z0, h=WARSTWA, szklo=.55, wysun=5.0, zamk=True, m=BIEL, swiatlo=CICHA, posadzka=POSADZKA, parapet=1.2, okna=SZKLO):
    """Szkło w cieniu, pod okapem listwa światła, biały wypukły okap z balustradą, na wierzchu taras. `plan` to lico szkła.
    → (plan krawędzi okapu, wysokość tarasu)."""
    zs, z1 = z0 + h * szklo, z0 + h; f = z1 - zs
    profil(plan, [(0, z0, okna), (0, zs, SPOD), (wysun * .55, zs, swiatlo), (wysun * .80, zs, m), (wysun, zs + f * .30, m), (wysun, zs + f * .75, m), (wysun - .5, z1 + parapet, m), (wysun - 1.1, z1 + parapet, m), (wysun - 1.1, z1, None)], zamk)
    q = odsun(plan, wysun - 1.1, zamk); pokrywa(q, z1, posadzka); return odsun(plan, wysun, zamk), z1


def warstwy(plan_fn, z0, z1, krok=WARSTWA, **o):
    """Wieża z warstw: `plan_fn(t, i)` → plan szkła dla t 0…1. Co piąta warstwa ma jaśniejszą listwę i grubszy okap. → [(plan okapu, z), …]."""
    ile = max(1, round((z1 - z0) / krok)); h = (z1 - z0) / ile; wyn = []
    for i in range(ile):
        q = dict(o); gl = (i + 1) % 5 == 0
        if gl: q['wysun'] = o.get('wysun', 5.0) * 1.35; q['swiatlo'] = CIEPLA; q['szklo'] = o.get('szklo', .55) - .08
        wyn.append(warstwa(plan_fn((i + .5) / ile, i), z0 + i * h, h, **q))
    return wyn


# ── Płatek: muszla, żagiel, wachlarz, fala ──
def normalne_siatki(S):
    S = np.asarray(S, float); u, v = np.gradient(S, axis=0), np.gradient(S, axis=1); n = np.cross(u, v); return n / np.maximum(np.linalg.norm(n, axis=2, keepdims=True), 1e-9)


def platek(S, gr=8.0, zew=MUSZLA, wew=MACICA, srodek=None, brzeg=ZLOTO, swiatlo=CIEPLA, zebra=0, zebro=(5.0, 4.0), okna=0, od_v=.06, do_v=.90, kat=40.0):
    """Gruba powłoka z siatki punktów S[u, v, 3]: u w poprzek, v od nasady do czubka. `srodek` — punkt po stronie wewnętrznej.
    Brzegi u = 0 i u = 1 mają mosiężną krawędź ze szczeliną światła. `zebra` — ile żeber zbiegających się ku czubkowi, `okna` — w co którym
    polu między nimi biegnie pion okien."""
    S = np.asarray(S, float); n = normalne_siatki(S); c = np.asarray(srodek, float) if srodek is not None else S.mean((0, 1))
    if ((S - c) * n).sum() < 0: n = -n
    szer = np.linalg.norm(S[-1] - S[0], axis=1); g = np.minimum(gr, .5 * np.linalg.norm(np.diff(S, axis=0), axis=2).sum(0))[None, :, None]; T = S - n * g
    q = ('od', tuple(c)); plat(S, zew, q, kat); plat(T, wew, ('do', tuple(c)), kat)
    for e, k in ((0, 1), (-1, -2)):                                          # boki: biały kant, szczelina światła, mosiądz od wewnątrz
        a, b = S[e], T[e]; ku = (S[e] - S[k]).mean(0); f = lambda t: a * (1 - t) + b * t
        plat(np.stack([f(0), f(.24), f(.68), f(1)], 0), lambda i, j: K((zew, swiatlo or zew, brzeg)[i]), tuple(ku), 20)
    plat(np.stack([S[:, -1], T[:, -1]], 1), zew, tuple((S[:, -1] - S[:, -2]).mean(0)), 20); plat(np.stack([S[:, 0], T[:, 0]], 1), zew, tuple((S[:, 0] - S[:, 1]).mean(0)), 20)
    if zebra: zebra_platka(S, n, zebra, zebro, zew, od_v, do_v, okna)
    return T, n


def zebra_platka(S, n, ile, zebro=(5.0, 4.0), m=BIEL, od_v=.06, do_v=.90, okna=0):
    """Żebra wzdłuż v na zewnętrznej stronie płatka, zwężane razem z nim; między nimi pionowe szczeliny okien."""
    nu, nv = S.shape[:2]; pr = lambda A, u: A[int(u)] * (1 - (u - int(u))) + A[min(int(u) + 1, nu - 1)] * (u - int(u)); vs = np.arange(int(od_v * (nv - 1)), int(math.ceil(do_v * (nv - 1))) + 1); us = (np.arange(ile) + .5) / ile * (nu - 1)
    szer = np.linalg.norm(np.diff(S, axis=0), axis=2).sum(0); sk = np.clip(szer / szer.max(), .18, 1)[vs][:, None]
    for i, u in enumerate(us):
        c, k = pr(S, u)[vs], pr(n, u)[vs]; t = np.gradient(c, axis=0); b = np.cross(t, k); b /= np.maximum(np.linalg.norm(b, axis=1, keepdims=True), 1e-9); a, h = zebro[0] * .5 * sk, zebro[1] * sk
        plat(np.stack([c - b * a - k, c - b * a * .5 + k * h, c + b * a * .5 + k * h, c + b * a - k], 1), m, tuple(k.mean(0)), 20)
        if okna and i % okna == 0 and i + 1 < ile:
            u2 = (u + us[i + 1]) / 2; c, k = pr(S, u2)[vs], pr(n, u2)[vs]; t = np.gradient(c, axis=0); b = np.cross(t, k); b /= np.maximum(np.linalg.norm(b, axis=1, keepdims=True), 1e-9); a = szer[vs][:, None] / ile * .27
            Q = np.stack([c - b * a + k * .7, c + b * a + k * .7], 1)
            for j in range(0, len(vs) - 1): czworokaty([[Q[j, 0], Q[j, 1], Q[j + 1, 1], Q[j + 1, 0]]], SZKLO, tuple(k[j]))


# ── Tarasy, baseny, skala człowieka ──
def basen(obrys, z, brzeg=1.4, m=BASEN, przelew=None):
    """Lustro basenu z białym brzegiem. `przelew` — (dx, dy): strona, po której woda przelewa się przez krawędź (jasna ściana wody 5 m i spód)."""
    o = N._ccw(obrys); gl = min(5.0, .22 * float(np.ptp(o, axis=0).min())); q = odsun(o, -gl, True)
    R.siec(np.stack([pion(o, z + .35), pion(q, z + .35)], 1), lambda i, j: np.array([K(m), K(m), K(BASEN_C if m == BASEN else m), K(BASEN_C if m == BASEN else m)]), zu=True, kat=5); pokrywa(q, z + .35, BASEN_C if m == BASEN else m); profil(o, [(brzeg, z, BIEL), (brzeg, z + .62, BIEL), (0, z + .62, BIEL), (0, z + .30, None)], True, 20)
    if przelew is not None:                                                  # ściana wody tam, gdzie brzeg patrzy w stronę przelewu
        q = odsun(o, brzeg + .15, True); e = np.roll(q, -1, 0) - q; nn = np.stack([e[:, 1], -e[:, 0]], 1) / np.maximum(np.hypot(*e.T), 1e-9)[:, None]; n = len(q)
        for a in np.nonzero(nn @ np.asarray(przelew, float) > .30)[0]: b = (a + 1) % n; czworokaty([[(*q[a], z + .62), (*q[b], z + .62), (*q[b], z - 5), (*q[a], z - 5)]], PRZELEW, (*nn[a], .1))
        pokrywa(q, z - 5, SPOD, True)                                        # spód wysuniętego basenu: z wody i z kanału patrzy się na niego od dołu


def przegrody(plan, z, h=7.0, gl_=3.4, krok=9.0, zamk=False, m=BIEL):
    """Cienkie ścianki między tarasami pokojów: dają głębię i skalę (6 trójkątów na sztukę)."""
    N.pilastry(plan, z, z + h, krok, .45, gl_, m, zamk)


def balustrada(P, z, h=1.25, zamk=False, swiatlo=True, m=BIEL):
    """Pełna balustrada: biały pas, od strony tarasu ciepła linia przy posadzce."""
    P = np.asarray(P, float); N.tasma(P, z, P, z + h, m, zamk, 1.0); q = P[::-1]
    if swiatlo: N.tasma(q, z, q, z + .35, CICHA, zamk, 1.0); N.tasma(q, z + .35, q, z + h, m, zamk, 1.0)
    else: N.tasma(q, z, q, z + h, m, zamk, 1.0)


def punkty_w(plan, ile, ziarno=1, zapas=3.0):
    """Losowe punkty wewnątrz planu, nie bliżej niż `zapas` od brzegu."""
    p = N._ccw(plan); g = los(ziarno, ile, len(p)); lo, hi = p.min(0), p.max(0); wyn = np.zeros((0, 2))
    for _ in range(12):
        q = g.uniform(lo, hi, (ile * 4, 2)); a, b = p, np.roll(p, -1, 0); d = b - a; L = np.maximum(np.hypot(*d.T), 1e-9)
        t = np.clip(((q[:, None] - a) * d).sum(2) / L ** 2, 0, 1); od = np.hypot(*(q[:, None] - a - t[..., None] * d).transpose(2, 0, 1)).min(1)
        x, y = q[:, :1], q[:, 1:]; c = ((a[:, 1] > y) != (b[:, 1] > y)) & (x < (b[:, 0] - a[:, 0]) * (y - a[:, 1]) / np.where(b[:, 1] == a[:, 1], 1e-9, b[:, 1] - a[:, 1]) + a[:, 0]); wyn = np.concatenate([wyn, q[(c.sum(1) % 2 == 1) & (od > zapas)]])
        if len(wyn) >= ile: break
    return wyn[:ile]


def ludzie(P, ziarno=1, wys=1.75):
    """Sylwetki: graniastosłup o trzech bokach (6 trójkątów). P[n, 3] — stopy."""
    P = np.asarray(P, float).reshape(-1, 3); n = len(P)
    if not n: return
    g = los(ziarno, n); a = g.uniform(0, 6.28, n)[:, None] + np.arange(3) * 2 * pi / 3; r = .30; h = wys * g.uniform(.92, 1.06, n)
    o = np.stack([P[:, :1] + r * np.cos(a), P[:, 1:2] + r * .75 * np.sin(a), np.repeat(P[:, 2:], 3, 1)], 2); t = o.copy(); t[:, :, 2] += h[:, None]; v = np.concatenate([o, t], 1).reshape(-1, 3); f = np.array([(0, 1, 4, 3), (1, 2, 5, 4), (2, 0, 3, 5)])
    c = np.array([(*UBRANIA[i], 0) for i in g.integers(0, len(UBRANIA), n)]); R.dodaj(v, (f[None] + 6 * np.arange(n)[:, None, None]).reshape(-1, 4), np.repeat(c, 3, 0), None, 60)


def parasole(P, r=2.4, h=2.6, barwy=(0, 1), ziarno=1, n=6):
    """Parasole: płaski stożek tkaniny (6 trójkątów). P[n, 3] — podstawa."""
    P = np.asarray(P, float).reshape(-1, 3); ile = len(P)
    if not ile: return
    g = los(ziarno, ile, 5); a = np.arange(n) * 2 * pi / n; o = np.stack([P[:, :1] + r * np.cos(a), P[:, 1:2] + r * np.sin(a), np.repeat(P[:, 2:] + h, n, 1)], 2); v = np.concatenate([o, (P + (0, 0, h + r * .34))[:, None]], 1).reshape(-1, 3)
    f = np.array([(i, (i + 1) % n, n, -1) for i in range(n)]); F = np.where(f[None] >= 0, f[None] + (n + 1) * np.arange(ile)[:, None, None], -1).reshape(-1, 4); c = np.array([K(TKANINA[barwy[i]]) for i in g.integers(0, len(barwy), ile)]); R.dodaj(v, F, np.repeat(c, n, 0), None, 20)


def lezaki(P, kat=0.0, m=None):
    """Leżaki 2 × 0,75 m (4 trójkąty: siedzisko i oparcie)."""
    P = np.asarray(P, float).reshape(-1, 3); c, s = math.cos(kat), math.sin(kat); u, v = np.array((c, s, 0)), np.array((-s, c, 0)) * .38; Q = []
    for p in P: a, b, d = p + (0, 0, .45), p + u * 1.35 + (0, 0, .42), p - u * .6 + (0, 0, .95); Q += [(a - v, b - v, b + v, a + v), (d - v, a - v, a + v, d + v)]
    czworokaty(Q, m or TKANINA[0], (0, 0, 1))


def plaza_basenowa(obrys, z, krok=7.0, od=3.2, pas=2, ziarno=1, kat=None):
    """Rzędy leżaków z parasolami dookoła basenu `obrys`."""
    for r in range(pas):
        q = odsun(N._ccw(obrys), od + r * 5.5, True); W = N._wzdluz(q, krok, True)
        if not len(W): continue
        g = los(ziarno, r); W = W[g.random(len(W)) < .8]; P = np.column_stack([W[:, :2], np.full(len(W), z)]); lezaki(P, kat if kat is not None else 0.0); lezaki(P + (1.4, 0, 0), kat if kat is not None else 0.0); parasole(P[::2] + (.7, 1.2, 0), ziarno=ziarno + r)


def taras_z_basenem(plan, z, bas, ziarno=1, palmy_=10, osob=30, przelew=None, posadzka=DREWNO, barwa=BASEN):
    """Taras gotowy do życia: pokład, podświetlony basen `bas` (obrys), leżaki, parasole, palmy w donicach, ludzie, balustrada ze światłem."""
    p = N._ccw(plan); pokrywa(p, z + .12, posadzka); basen(bas, z + .12, m=barwa, przelew=przelew); balustrada(odsun(p, -.4, True), z, zamk=True); plaza_basenowa(bas, z + .15, ziarno=ziarno)
    q = punkty_w(p, palmy_, ziarno + 3, 5.0); q = q[_poza(q, bas, 5.0)]
    if len(q): palma_w_donicy(np.column_stack([q, np.full(len(q), z + .1)]), ziarno=ziarno)
    q = punkty_w(p, osob, ziarno + 9, 1.5); q = q[_poza(q, bas, 1.6)]; ludzie(np.column_stack([q, np.full(len(q), z + .15)]), ziarno)


def _poza(q, obrys, zapas):
    if not len(q): return np.zeros(0, bool)
    p = odsun(N._ccw(obrys), zapas, True); a, b = p, np.roll(p, -1, 0); x, y = q[:, :1], q[:, 1:]
    return ((((a[:, 1] > y) != (b[:, 1] > y)) & (x < (b[:, 0] - a[:, 0]) * (y - a[:, 1]) / np.where(b[:, 1] == a[:, 1], 1e-9, b[:, 1] - a[:, 1]) + a[:, 0])).sum(1) % 2) == 0


# ── Zieleń (prawdziwe drzewa: `zielen`, tu tylko dobór) ──
def palmy(P, h=(9, 16), ziarno=1, podszyt=.5, gatunek='palma'):
    """Palmy w punktach P[n, 3] (podstawa). W studiu i w grze stoją obrazki drzew, w dalekich poziomach bryła zastępcza."""
    P = np.asarray(P, float).reshape(-1, 3); n = len(P)
    if not n: return
    g = los(ziarno, n, 2); hh = g.uniform(*h, n); N.drzewa(P[:, 0], P[:, 1], P[:, 2], hh * Z.GATUNKI[gatunek], hh, g, 'gesta', None, 0, gatunek, podszyt)


def palma_w_donicy(P, h=(7, 11), ziarno=1, r=1.5):
    """Palma w białej donicy z linią światła u stopy (24 trójkąty na donicę)."""
    P = np.asarray(P, float).reshape(-1, 3)
    for x, y, z in P: N.obrotowa(x, y, [(z, r * .72, CICHA), (z + .25, r * .72, BIEL), (z + 1.1, r, ZIEMIA), (z + 1.1, 0.0, None)], 6)
    palmy(P + (0, 0, 1.0), h, ziarno, 0.0)


def ogrod(plan, z, ziarno=1, krok=11.0, wys=(7, 15), mix='oranzeria', grunt=TRAWA, podszyt=.6):
    """Zwarty ogród na tarasie albo półce."""
    p = N._ccw(plan); pokrywa(p, z + .25, grunt); a = abs((p[:, 0] * np.roll(p[:, 1], -1) - np.roll(p[:, 0], -1) * p[:, 1]).sum()) / 2; q = punkty_w(p, int(a / krok ** 2), ziarno, 2.5); n = len(q)
    if n: g = los(ziarno, n, 4); h = g.uniform(*wys, n); N.drzewa(q[:, 0], q[:, 1], np.full(n, z), h * .42, h, g, 'gesta', None, .10, mix, podszyt)


def zwisy(P, z, dl=(8, 18), krok=15.0, udzial=.7): Z.zwisy(odsun(np.asarray(P, float), .8, False), z, dl, krok, udzial)


# ── Markizy, wejścia, ekrany ──
def markiza(rogi, m=None, ugiecie=.10, n=4, maszty=True, r=.35):
    """Napięty żagiel między czterema punktami rogi[4, 3] (na przemian wysoki i niski róg); ugina się do środka. Widać go z obu stron."""
    a, b, c, d = np.asarray(rogi, float); t = np.linspace(0, 1, n + 1); u, v = np.meshgrid(t, t, indexing='ij'); P = (a * ((1 - u) * (1 - v))[..., None] + b * (u * (1 - v))[..., None] + c * (u * v)[..., None] + d * ((1 - u) * v)[..., None])
    L = max(np.linalg.norm(c - a), np.linalg.norm(d - b)); s = P.mean((0, 1)); k = 1 - ugiecie * 1.6 * (np.abs(u - .5) * np.abs(v - .5) < .2) * ((4 * u * (1 - u)) + (4 * v * (1 - v)) - 1).clip(0); P[..., :2] = s[:2] + (P[..., :2] - s[:2]) * k[..., None]
    P[..., 2] -= ugiecie * L * .35 * (16 * u * (1 - u) * v * (1 - v)); m = m or TKANINA[0]; plat(P, m, (0, 0, 1), 60); plat(P - (0, 0, .12), m, (0, 0, -1), 60)
    if maszty:
        for q in (a, b, c, d): R.rura([(q[0], q[1], min(0.0, q[2] - 1)), q + (0, 0, .8)], r, BIEL, 4, (False, False))


def wejscie(x, y, z, kier=90.0, szer=36.0, wys=30.0, gleb=42.0, akcent=CIEPLA, jezyk=16.0, m=BIEL, n=12):
    """Sklepiony portal wysunięty z budynku: gruby biały łuk, złoty kant, w środku jasna sala z żyrandolem, nad nim język markizy.
    (x, y, z) — środek progu na zewnętrznym licu, `kier` — kąt, w który patrzy portal [°] (90 = ku wodzie)."""
    a = math.radians(kier); f, s = np.array((math.cos(a), math.sin(a), 0)), np.array((-math.sin(a), math.cos(a), 0)); o = np.array((x, y, z), float); P = lambda u, d, h: o + s * np.asarray(u)[..., None] + f * np.asarray(d)[..., None] + np.array((0, 0, 1.0)) * np.asarray(h)[..., None]
    t = np.linspace(0, pi, n + 1); gr = max(1.6, szer * .07); r0, r1 = szer / 2, szer / 2 + gr; hs = wys - szer / 2 * .92; luk = lambda r: (np.concatenate([[r], r * np.cos(t), [-r]]), np.concatenate([[0], hs + r * .92 * np.sin(t), [0]]))
    (u0, h0), (u1, h1), (um, hm) = luk(r0), luk(r1), luk((r0 + r1) / 2); L = len(u0); D = lambda v: np.full(L, float(v)); sr = tuple(o + (0, 0, wys * .4) - f * gleb / 2)
    plat(np.stack([P(u1, D(-gleb), h1), P(u1, D(0), h1)], 1), m, ('od', sr), 40); plat(np.stack([P(u1, D(0), h1), P(um, D(1.2), hm), P(u0, D(.4), h0)], 1), lambda i, j: K((m, ZLOTO)[j]), tuple(f), 20)
    rz = [0, .10, .13, .45, .48, .80, .83, 1.0]; plat(np.stack([P(u0, D(.4 - gleb * q), h0) for q in rz], 1), lambda i, j: K(akcent if j % 2 else SALA2 if j < 5 else SALA), ('do', sr), 40)
    dn = P(u0, D(-gleb * .98), h0); R.dodaj(np.concatenate([dn, dn.mean(0)[None]]), [((i, (i + 1) % L, L, -1) if np.cross(dn[1] - dn.mean(0), dn[2] - dn.mean(0)) @ f > 0 else ((i + 1) % L, i, L, -1)) for i in range(L)], K(SALA), None, 5)
    czworokaty([[P(-r0, .4, .15), P(r0, .4, .15), P(r0, -gleb, .15), P(-r0, -gleb, .15)]], SALA2, (0, 0, 1)); lampion(P(0, -gleb * .35, hs * .95), szer * .09)
    if jezyk:                                                              # język: płytka muszla nad progiem, od spodu świeci
        uu = np.linspace(-1, 1, 9); dd = np.linspace(0, 1, 5); U, V = np.meshgrid(uu, dd, indexing='ij'); sz = r1 * 1.12; Q = P(U * sz * (1 - .30 * V ** 2), V * jezyk * (1 - .55 * U ** 2), wys * .80 + (1 - U ** 2) * wys * .10 + V * wys * .10); plat(Q, m, (0, 0, 1), 60); plat(Q - (0, 0, .9), SPOD, (0, 0, -1), 60)
        plat(np.stack([Q[:, -1], Q[:, -1] - (0, 0, .9)], 1), akcent, tuple(f), 60)


def lampion(p, r=2.0, m=LAMPA, n=6): R.toczenie(p, (0, 0, 1), [(-r, r * .25, m), (-r * .4, r * .92, m), (r * .4, r * .92, m), (r, r * .25, m)], m, n)


def schody(x0, x1, y0, y1, z0, z1, ile=8, m=PIASKOWIEC):
    """Szerokie stopnie od y0 (góra, z1) do y1 (dół, z0), ku +Y."""
    d, h = (y1 - y0) / ile, (z1 - z0) / ile
    for i in range(ile): N.pudlo(x0, x1, y0 + i * d, y0 + (i + 1) * d, z0 - 1, z1 - i * h, m, 'dt' if i else 'd')


EKRANY = []


def pas_ekranu(nazwa, P, z0, z1, zamk=False, wysun=0.0, rama=1.4, wneka=1.2, plansza='fala', moc=.62):
    """Ekran na całą szerokość ściany: rama z mosiądzu i wnęka zostają w bryle, tafla jest osobną częścią „Ekran · …” według umowy z modułem
    propagandy: jeden arkusz licem na zewnątrz, U w metrach w stronę czytania (0 w środku), V zapisane jako 1 − v, w siatce zgaszony.
    P — łamana po licu ściany (plan), tekst czyta się zgodnie z jej biegiem. Podgląd w studiu: `plansza` fala / cekiny / karty."""
    P = np.asarray(P, float); profil(P, [(wysun, z0 - rama, ZLOTO), (wysun + rama * .7, z0 - rama, ZLOTO), (wysun + rama * .7, z0, CIEMNE), (wysun + rama * .7 - wneka, z0, None), (wysun + rama * .7 - wneka, z1, CIEMNE), (wysun + rama * .7, z1, ZLOTO), (wysun + rama * .7, z1 + rama, ZLOTO), (wysun, z1 + rama, None)], zamk, 10)
    q = odsun(P, wysun + rama * .7 - wneka + .05, zamk); q = np.concatenate([q, q[:1]]) if zamk else q; ekran_z_siatki(nazwa, np.stack([np.column_stack([q, np.full(len(q), z0)]), np.column_stack([q, np.full(len(q), z1)])], 1), plansza, moc)


def ekran_z_siatki(nazwa, S, plansza='fala', moc=.62):
    """Ekran o dowolnym kształcie z siatki S[u, v, 3]: u w stronę czytania, v od dołu do góry; lico tam, gdzie u × v."""
    S = np.asarray(S, float); nu, nv = S.shape[:2]; sr = S[:, nv // 2]; s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(sr, axis=0), axis=1))]); s -= s[-1] / 2
    i, j = (q.ravel() for q in np.meshgrid(np.arange(nu - 1), np.arange(nv - 1), indexing='ij')); a = i * nv + j; b = a + nv; f = np.concatenate([np.stack([a, b, b + 1], 1), np.stack([a, b + 1, a + 1], 1)])
    uv = np.stack([np.repeat(s, nv), np.tile(np.linspace(0, 1, nv), nu)], 1); EKRANY.append(dict(nazwa=nazwa, v=S.reshape(-1, 3), f=f, uv=uv, wys=float(np.linalg.norm(S[nu // 2, -1] - S[nu // 2, 0])), plansza=plansza, moc=moc))


def zamknij_ekrany():
    """Osobne części „Ekran · …” ze wszystkiego, co dodało `pas_ekranu`."""
    import bpy
    wyn = []
    for e in EKRANY:
        me = baza.siatka('Ekran · ' + e['nazwa'], e['v'], e['f'].ravel(), [('Color', 'FLOAT_COLOR', np.tile((.010, .013, .018, 0.0), (len(e['v']), 1)))], baza.material_kodow()); uv = me.uv_layers.new(name='UVMap').uv; q = np.stack([e['uv'][:, 0], 1 - e['uv'][:, 1]], 1)[e['f'].ravel()]; uv.foreach_set('vector', q.astype(np.float32).ravel())
        o = bpy.data.objects.new('Ekran · ' + e['nazwa'], me); o['ekran'] = True; o['plansza'] = e['plansza']; o['moc'] = e['moc']; o['wys'] = e['wys']; wyn.append(o)
    EKRANY.clear(); return wyn


# ── Lampy: w grze lista świateł części, w studiu prawdziwe lampy ──
LAMPY = []


def lampa(p, kier=(0, 0, 1), moc=2.0, rozmiar=(60, 20), barwa=(1.0, .62, .30)):
    """Światło, które maluje wielką powierzchnię (wnętrze płatka, podniebienie). Najwyżej osiem na dominantę, dwa na budynek powtarzalny."""
    LAMPY.append((tuple(map(float, p)), tuple(map(float, kier)), float(moc), tuple(rozmiar), tuple(barwa)))


# ── Woda i ruch ──
def jacht(x, y, dl=60.0, kier=0.0, ziarno=1, z=Z_WODY, zagle=False):
    """Jacht na wodzie, 60–110 trójkątów: kadłub z ostrym dziobem, dwa pokłady nadbudowy, okna, światła. `kier` — kąt dziobu od +X [rad]."""
    g = los(ziarno, dl, x); c, s = math.cos(kier), math.sin(kier); M = np.array([(c, s, 0), (-s, c, 0), (0, 0, 1)]); m = (BIEL, BIEL, SZKLO_C, MUSZLA)[g.integers(0, 4)]; k = dl
    with N.zmien(lambda P: P @ M + (x, y, z)):
        t = np.array([-.5, -.2, .15, .38, .5]); b = np.array([.085, .10, .092, .045, .002]); dk = np.array([.055, .056, .062, .072, .080]); lw, pr = np.stack([t, b, dk], 1) * k, np.stack([t, -b, dk], 1) * k; d0, d1 = np.stack([t * .97, b * .72, 0 * t - .01], 1) * k, np.stack([t * .97, -b * .72, 0 * t - .01], 1) * k
        plat(np.stack([d0, lw], 1), m, (0, 1, 0), 40); plat(np.stack([d1, pr], 1), m, (0, -1, 0), 40); plat(np.stack([lw, pr], 1), DREWNO, (0, 0, 1), 40); czworokaty([[d0[0], d1[0], pr[0], lw[0]]], BIEL, (-1, 0, 0))
        if zagle:
            h = k * 1.25
            for x0, x1, e, hh in ((.05, -.42, .0, h), (.08, .46, .0, h * .86)): q = np.array([(x0 * k, 0, k * .09), (x1 * k, k * .05, k * .10), (x0 * k, 0, hh)]); R.dodaj(np.concatenate([q, q]), [(0, 1, 2, -1), (5, 4, 3, -1)], K(TKANINA[0]), None, 5)
            R.rura([(.06 * k, 0, k * .05), (.06 * k, 0, h * 1.02)], k * .006, BIEL, 4, (False, False))
        else:
            for a, e, h0, h1, q in ((-.36, .20, .058, .098, .066), (-.27, .08, .098, .132, .048)):
                p = np.array([(a, -q), (e - .03, -q), (e + .03, 0), (e - .03, q), (a, q)]) * k; N.tasma(p, h0 * k, p, (h0 + (h1 - h0) * .72) * k, SZKLO_C if m != SZKLO_C else SZKLO, True, 1.0); N.tasma(p, (h0 + (h1 - h0) * .72) * k, p, h1 * k, BIEL, True, 20); pokrywa(p, h1 * k, BIEL)
            czworokaty([[(-.44 * k, y_ * .092 * k, .05 * k), (.10 * k, y_ * .101 * k, .055 * k), (.10 * k, y_ * .101 * k, .049 * k), (-.44 * k, y_ * .092 * k, .044 * k)] for y_ in (1.03,)], CIEPLA, (0, 1, 0)); czworokaty([[(-.44 * k, -.095 * k, .05 * k), (.10 * k, -.104 * k, .055 * k), (.10 * k, -.104 * k, .049 * k), (-.44 * k, -.095 * k, .044 * k)]], CIEPLA, (0, -1, 0))


def pomost(P, szer=5.0, z=-1.5, krok=14.0, swiatlo=CICHA):
    """Drewniany pomost wzdłuż łamanej P (x, y) na palach, z linią światła na krawędzi."""
    P = np.asarray(P, float); a, b = odsun(P, szer / 2, False), odsun(P, -szer / 2, False); A, B_ = pion(a, z), pion(b, z); plat(np.stack([A, B_], 1), DREWNO, (0, 0, 1), 5); d = (0, 0, .7)
    for q, zn in ((A, 1), (B_, -1)): n = np.cross(q[-1] - q[0], (0, 0, 1)) * zn; plat(np.stack([q, q - d], 1), swiatlo, tuple(n), 5)
    W = N._wzdluz(P, krok, False)
    if len(W): N.pudla([(x - .4, x + .4, y - .4, y + .4, Z_WODY - 6, z - .1) for x, y, *_ in W], DREWNO, 'dg')


# ── Półświatek: spód tych samych budynków ──
def neon(P, m=MAGENTA, r=.35, n=4):
    """Goła rura neonu wzdłuż łamanej P[n, 3]. Tylko w dolnym mieście."""
    R.rura(np.asarray(P, float), r, m, n, (False, False))


def rury(P, r=1.2, ile=3, odstep=3.0, m=(BETON_J, RDZA, BLACHA), kier=(0, 0, -1), n=6):
    """Wiązka rur wzdłuż P[n, 3], jedna obok drugiej w stronę `kier`."""
    for i in range(ile): R.rura(np.asarray(P, float) + np.asarray(kier, float) * odstep * i, r * (1 - .18 * (i % 3)), m[i % len(m)], n, (False, False))


def dobudowki(P, z0, z1, ile=40, ziarno=1, gl=(4, 11), szer=(5, 13), wys=(3.2, 8), swieci=.35, zaulek=130.0):
    """Skrzynki przyklejone do ściany wzdłuż planu P: blacha, beton, tkanina. Część świeci: przeważnie ciepłe okno na całą szerokość, co piąta
    barwny szyld. Szyldy na odcinku `zaulek` metrów mają JEDNĄ barwę, inaczej z daleka robi się konfetti."""
    g = los(ziarno, ile); W = N._wzdluz(np.asarray(P, float), 2.0, False); i = g.integers(0, len(W), ile); m = (BLACHA, BETON_J, RDZA, TKANINA[2], BLACHA)
    for k in i:
        x, y, ux, uy = W[k]; s, d, h, z = g.uniform(*szer), g.uniform(*gl), g.uniform(*wys), g.uniform(z0, z1); a = math.atan2(uy, ux); nx, ny = uy, -ux; skrzynki([(x + nx * d / 2, y + ny * d / 2, z, a)], [(s, d, h)], m[g.integers(0, len(m))], 0.0, True)
        if g.random() < swieci:
            q = np.array((x + nx * (d + .15), y + ny * (d + .15), z)); szyld = g.random() < .2; e = np.array((ux, uy, 0)) * s * (g.uniform(.12, .20) if szyld else g.uniform(.34, .44)); h0, h1 = (.10, .92) if szyld else (.30, .74); b = (MAGENTA, FIOLET, ABSYNT)[int((x * abs(ux) + y * abs(uy)) // zaulek) % 3] if szyld else (SALA, SALA2, SALA2)[g.integers(0, 3)]
            czworokaty([[q - e + (0, 0, h * h0), q + e + (0, 0, h * h0), q + e + (0, 0, h * h1), q - e + (0, 0, h * h1)]], b, (nx, ny, 0))


def stragan(x, y, z=0.0, kat=0.0, ziarno=1, szer=6.0):
    """Stragan targu: lada z towarem, oświetlona tylna ścianka, cztery słupki, napięta płachta i lampion (ok. 90 trójkątów)."""
    g = los(ziarno, x, y); s = szer / 2
    with N.obrot_z(x, y, z, kat):
        N.pudlo(-s, s, 1.2, 1.9, 0, 1.05, (RDZA, BLACHA, DREWNO)[g.integers(0, 3)], 'd'); N.pudlo(-s, s, -1.9, -1.7, 0, 2.6, BLACHA, 'd'); czworokaty([[(-s + .2, -1.65, .9), (s - .2, -1.65, .9), (s - .2, -1.65, 2.4), (-s + .2, -1.65, 2.4)]], SALA, (0, 1, 0)); skrzynki([(q, 1.55, 1.05) for q in np.linspace(-s + .7, s - .7, 5)], [(.9, .5, .35)], np.array([K(TKANINA[i]) for i in g.integers(0, 5, 5)]))
        for a, b, h in ((-s, -2.1, 3.0), (s, -2.1, 3.7), (s, 2.3, 2.9), (-s, 2.3, 3.6)): N.pudlo(a - .07, a + .07, b - .07, b + .07, 0, h, BLACHA, 'dg')
        markiza([(-s - .5, -2.6, 3.0), (s + .5, -2.6, 3.7), (s + .5, 2.9, 2.9), (-s - .5, 2.9, 3.6)], TKANINA[g.integers(0, 5)], .06, 2, False); lampion((0, 1.0, 2.75), .28, n=4)


def korzen(plan, gl=110.0, ziarno=1, warstw=5, stopa=.42, m=BETON):
    """Korzeń: ten sam budynek poniżej bulwaru. Warstwy zwężają się w dół; pod każdą galerią żółte światło zaplecza, na ścianach rury,
    dobudówki i pojedynczy neon. Świeci wnętrze, a nie obrys."""
    p = N._ccw(plan); c = p.mean(0); h = gl / warstw
    for i in range(warstw):
        k = 1 - (1 - stopa) * (i + 1) / warstw; z1, z0 = -i * h, -(i + 1) * h; q = (c + (p - c) * k)[::max(1, len(p) // 24)]
        profil(q, [(0, z0, m), (0, z0 + h * .10, SZKLO if i % 2 else BETON_J), (0, z0 + h * .56, SALA2), (1.5, z0 + h * .60, SALA2), (5.5, z0 + h * .66, m), (5.5, z0 + h * .76, BETON_J), (0, z0 + h * .76, m), (0, z1, None)], True, 20); pokrywa(q, z0, m, True)
        o = odsun(q, 5.2, True); L = np.concatenate([o, o[:1]]); N.tasma(L, z0 + h * .76, L, z0 + h * .76 + 1.2, BLACHA, False, 1.0); W = np.concatenate([q, q[:1]]); dobudowki(W, z0 + h * .02, z0 + h * .32, 11, ziarno * 10 + i, (4, 9), (9, 22), (4, h * .28), .8); dobudowki(L, z0 + h * .76, z0 + h * .80, 6, ziarno * 10 + i + 50, (3, 6), (6, 14), (3, 6), .8)
        r = np.column_stack([odsun(q, 2.0, True), np.full(len(q), z0 + h * .93)]); r = np.concatenate([r, r[:1]])[::2]; rury(r[:len(r) * 2 // 3 + 1], 1.3, 2, 2.9, n=4)
        for s in range(3): x, y = q[(i * 5 + s * 7) % len(q)]; R.rura([(x, y, z1), (x + (x - c[0]) * .03, y + (y - c[1]) * .03, z0 - h * .4)], 1.1, (RDZA, BETON_J, BLACHA)[s], 5, (False, False))
        if i in (0, 2): d = odsun(q, 6.0, True); j = np.arange(len(q) // 12, len(q) // 2); neon(np.column_stack([d[j], np.full(len(j), z0 + h * .62)]), (MAGENTA, FIOLET, ABSYNT)[(i // 2 + ziarno) % 3], .7)
    return c + (p - c) * stopa


# ── Zamknięcie ──
def czesc(nazwa, rodzaj=None, **pola): return R.czesc(nazwa, rodzaj, **pola)
def ile(): return R.trojkaty()
