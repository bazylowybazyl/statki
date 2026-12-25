# SZYNY LEWEJ STRONY: te same klingi co na całej trasie (`trasa/szyny.py`), w kawałkach, które dają się zgiąć na zjeździe, i z podstawą na pokładzie.
#   szyny-poklad         ćwierć przęsła klingi pokładowej (spód 840 pod osią) na siodłach, podział wzdłuż toru co 118 m
#   szyny-rampa-wysoka   to samo na szczyt stromego zjazdu: pełny cokół i boczne prowadnice z porcelanowych płatków, wyższe o 150 m: zasłaniają szparę pod końcami platformy
#   szyny-rampa-gieta    klinga tunelowa (spód 690) z tym samym podziałem; powierzchnia ta sama co w `szyny-rampa`
#   szyna-kolejki        ćwierć przęsła małej klingi, podział co 59 m (szczyt zjazdu kolejki ma promień 1,3 km)
#   szyna-kolejki-calosc to samo na całe przęsło 1892 m prostego pokładu (zamiast `lacznica-szyna`)
# Szyny na pokładzie mają denka na obu końcach: przy opuszczonej windzie i na początku odcinka widać ich przekrój.
#   szyny-tunel-tn       tor główny pod miastem A: klinga główna i pas −1550, bez pasa +1550
# Osie: zero na osi szyny, z względem niej.
import numpy as np
from narz_lewa import *
import miary_lewa as M

D = szyny.DL_ODCINKA
X4, X8 = [-D / 4, 0.0, D / 4], [D * k / 8 for k in range(-3, 4)]


def _E(): import eksport_gry; return eksport_gry


ZALUZJA = np.array((.165, .180, .190, .41), np.float32)
def bez_okien(q):
    """Klinga odkrytego toru ma w obuchu galerię z oknami. Szyny lewej strony są techniczne: te same wnęki dostają żaluzje chłodzenia cewek."""
    if q is None: return q
    p, n, c, uv = q; T = p.reshape(-1, 3, 3); g = np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]); d = np.maximum(np.linalg.norm(g, axis=1), 1e-9); c = c.copy(); m = (np.abs(c[::3, 3] - .35) < .02) & (np.abs(g[:, 2] / d) < .6); c[np.repeat(m, 3)] = ZALUZJA; return p, n, c, uv


def techniczne(f):
    """Obudowa budowniczych: wszystkie bryły bez okien mieszkań (fala i jej maski zostają)."""
    return lambda: {k: q if k == 'fala' else bez_okien(q) for k, q in f().items()}


def _warstwy(bryla, szczeliny, cewek, x0, x1, dno, ciecia, pasy='LP', dy=0.0, ku_fali=None, denko=None):
    """Pełna bryła, fala i poziomy z dokładnego przekroju, wszystko pocięte tak samo, żeby po zgięciu leżało na sobie."""
    E = _E(); ws = {'bryla': podziel_x(bryla, ciecia)}; f = E.paski(szczeliny, cewek, x0, x1); ws['fala'] = podziel_x(przesun(f, 0, dy), ciecia) if dy else podziel_x(f, ciecia)
    if ku_fali is not None: c = ws['fala'][2].copy(); c[:, 2] = ku_fali; ws['fala'] = (*ws['fala'][:2], c, None)
    for p in (1, 2):
        g = [x0, *(ciecia if p == 1 else [(x0 + x1) / 2]), x1]; ws[f'poziom{p}'] = przesun(sklej([E.warstwy_z([E.szyny_z_przekroju(p, dno, pasy, a, b)])['bryla'] for a, b in zip(g, g[1:])]), 0, dy)
    if denko is not None:                                                    # denka także z daleka: bez nich koniec szyny byłby pustą skorupą
        for p, co in ((1, 3), (2, 8 if len(denko) > 50 else 4)): ws[f'poziom{p}'] = sklej([ws[f'poziom{p}'], denka(denko, x0, x1, co=co)])
    return ws


def _glowna(cewek, dno, x0, x1, gesto, ciecia, okna=False):
    """Klinga główna jak `szyny._glowna`, ale poszycie od razu w krótkich odcinkach: cięcie gotowych arkuszy dawało dwa razy więcej trójkątów."""
    g = [x0, *ciecia, x1]
    for a, b in zip(g, g[1:]): szyny._wyciag(szyny.profil_glowny(dno), a, b)
    for s in 'LP': szyny.cewki(s, cewek, szyny.GLOWA[s], x0, x1)
    szyny.rowek_glowny(x0, x1, gesto); szyny.mikro_glowna(x0, x1, gesto); return _E().dwustronne_porecze(zbierz_bufor('klinga'), x1 - x0)


def denka(P, x0, x1, m=PORC, co=1, detal=0, strony=(-1, 1)):
    P0 = P = np.asarray(P, float); i = np.arange(len(P)); P = P[(i % co == 0) | (P[:, 1] < P[:, 1].min() + 2) | (np.abs(P[:, 0]) > np.abs(P[:, 0]).max() - 2)]      # rzadszy obrys zachowuje dolne naroża
    for x, zn in ((x0, -1), (x1, 1)): wielobok(np.column_stack([np.full(len(P), x), P]), m, (zn, 0, 0))
    if detal:
        for x, zn in ((x0, -1), (x1, 1)):
            if zn in strony: czolo_klingi(P0, x, zn, detal > 1)
    return zbierz_bufor('denka')


def czolo_klingi(P, x, zn, pelne=True):
    """Zakończenie wielkiej klingi: przy opuszczonej windzie i na początku odcinka stoi naprzeciw gracza. Ciemne pole w mosiężnej ramie, wręgi, dwa gniazda rygli,
    w które wchodzą trzpienie pomostu, końce szyn prądowych i lampy końca toru. Wystaje najwyżej 2 m; na styku kawałków siedzi w sąsiednim."""
    P = np.asarray(P, float); z0 = P[:, 1].min(); zs = np.array([-566.3, -613.3, -668.7, -730.3, z0 + 33.7]); lewa, prawa = [], []
    for z in zs:
        y = [a[0] + (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]) for a, b in zip(P, np.roll(P, -1, 0)) if (a[1] - z) * (b[1] - z) < 0]; lewa.append((min(y) + 34, z)); prawa.append((max(y) - 34, z))
    lewa = [q for q, r in zip(lewa, prawa) if r[0] - q[0] > 60]; prawa = prawa[:len(lewa)]; pole = np.array(lewa + prawa[::-1]); F = czolo(x + zn * .3, zn); F.plyta(pole, .3, TECHN)
    if not pelne: return
    F.pas(pole, [(-9, .2, MOS), (-9, 1.8, MOS), (-3, 1.8, GRA), (0, .4, GRA)] if (pole[:, 0] * np.roll(pole[:, 1], -1) - np.roll(pole[:, 0], -1) * pole[:, 1]).sum() > 0 else [(9, .2, MOS), (9, 1.8, MOS), (3, 1.8, GRA), (0, .4, GRA)][::-1])
    sz = lambda z: (float(np.interp(-z, [-q[1] for q in lewa], [q[0] for q in lewa])), float(np.interp(-z, [-q[1] for q in prawa], [q[0] for q in prawa]))); a, b = sz(-600.0); c, d = sz(-690.0)
    F.kostka(a + 16, b - 16, -608, -584, .3, 1.5, PORC, .8); F.kostka(max(a, c) + 12, min(b, d) - 12, -702, -686, .3, 1.5, KOSC, .8)
    for y in np.linspace(a + 60, b - 60, 7):                                 # wręgi, każda do dolnej krawędzi pola w swoim miejscu
        dol = next((z for z in np.arange(z0 + 44, -640, 8.0) if sz(z)[0] + 14 < y < sz(z)[1] - 14), None)
        if dol is not None: F.kostka(y - 9, y + 9, dol, -609, .3, 1.9, PORC, 1)
    m = (max(a, sz(-660.0)[0]) + b) / 2; w_ = (b - max(a, sz(-660.0)[0])) / 2
    for k in (-.5, .5):                                                      # gniazda rygli, miedziane końce szyn prądowych i lampy końca toru
        y = m + k * w_; F.krazek(y, -648, [(35, .4, KOSC), (33, 2.2, MOS), (24, 2.2, GRA), (22, .5, GLEBIA), (0, .5, GLEBIA)], 14); F.kostka(m + k * w_ * 1.72 - 17, m + k * w_ * 1.72 + 17, -668, -630, .3, 2, MIEDZ, .8); F.kostka(m + k * w_ * 1.72 - 11, m + k * w_ * 1.72 + 11, -600, -592, 1.5, 2.1, BURSZTYN)


# ── Siodła pod klingą na pokładzie ──
def siodla(xs, dno=-M.SPOD_POKLADU + .4):
    """Wsporniki wtopione w pokład: klinga dotyka go tylko jedną krawędzią, resztę niosą dwie płetwy o łukowym brzegu, grube u stopy i wąskie pod klingą."""
    spod = lambda y: szyny.brzeg('glowna', y)[0]; ys = np.linspace(-330, 470, 13); gora = [(float(y), spod(y) + 5) for y in ys]
    for x in xs:
        obr = [(560, dno), *[(p[0], p[1]) for p in luk_wkl((560, dno), (492, dno + 150), 5)[1:-1]], *[(min(y, 486), z) for y, z in gora[::-1] if z > dno + 10], *[(p[0], p[1]) for p in luk_wkl((-452, dno), (-352, gora[0][1] - 26), 5)[::-1][:-1]], (-452, dno)]
        obr = np.array(obr); h = np.clip((obr[:, 1] - dno) / 180, 0, 1); pletwa(obr, x, 46 - 20 * h, PORC, KOSC)
        for s, y in ((1, 556), (-1, -448)): kostka(x - 40, x + 40, y - s * 70, y + s * 12, dno, dno + 9, KOSC, 4); kostka(x - 32, x + 32, y - s * 62, y + s * 5, dno + 9, dno + 12, MOS); [w.drum(x + d, y - s * 8, dno + 9, 6, 9, TYT, 8) for d in (-31, 31)]


def poklad():
    q = _glowna(szyny.CEWKI_ODKRYTE // 4, None, -D / 2, D / 2, 1.0, X4); siodla((-D / 4, D / 4)); q = sklej([q, zbierz_bufor('siodła'), denka(szyny.profil_glowny()[0], -D / 2, D / 2, detal=2)])
    ws = _warstwy(q, 'LP', szyny.CEWKI_ODKRYTE, -D / 2, D / 2, None, X4); siodla((-D / 4, D / 4)); s = zbierz_bufor('siodła'); ws['poziom1'] = sklej([ws['poziom1'], s, denka(szyny.profil_glowny()[0], -D / 2, D / 2, co=3, detal=1)]); ws['poziom2'] = sklej([ws['poziom2'], denka(szyny.profil_glowny()[0], -D / 2, D / 2, co=8)]); return ws


def poklad_calosc():
    """Całe przęsło 1892 m na prosty pokład: `szyny-zejscie` z siodłami."""
    E = _E(); cw = [E.dwustronne_porecze(narozniki(szyny.odcinek_glowny()), D)]; xs = [(i - 1.5) * D for i in range(4)]; siodla([x + d for x in xs for d in (-D / 4, D / 4)]); s = zbierz_bufor('siodła')
    ws = {'bryla': sklej([przesun(cw[0], x) for x in xs] + [s, denka(szyny.profil_glowny()[0], -2 * D, 2 * D, detal=2)]), 'fala': sklej([E.paski('LP', szyny.CEWKI_ODKRYTE, x - D / 2, x + D / 2) for x in xs])}
    for p in (1, 2): ws[f'poziom{p}'] = E.warstwy_z([E.szyny_z_przekroju(p, None, 'LP', -2 * D, 2 * D)])['bryla']
    ws['poziom1'] = sklej([ws['poziom1'], s, denka(szyny.profil_glowny()[0], -2 * D, 2 * D, co=4, detal=1)]); ws['poziom2'] = sklej([ws['poziom2'], denka(szyny.profil_glowny()[0], -2 * D, 2 * D, co=8)]); return ws


# ── Szczyt stromego zjazdu ──
def _brzeg_platka(u): return 92.0 + 58.0 * np.sin(np.pi * np.clip(u, 0, 1)) ** .62


def prowadnica(s, y0, y1, x0, x1, n=6, pelna=True):
    """Boczna prowadnica: cztery porcelanowe płatki na kawałek szyny, między nimi ramiona w kształcie chwytaków platform, z rolką i lampą na czubku. Płatki
    rozchylają się na zewnątrz i sięgają 150 m nad wierzch klingi: z kanału zasłaniają szparę pod końcami platformy. `n` — podział płatka wzdłuż toru."""
    we = y0; pol = (x1 - x0) / 4; G_ = -466.0; bieg = lambda q: s * 46 * q ** 1.7      # wychylenie lica na wysokości q (0 u dołu, 1 na 150 m)
    for i in range(4):
        a = x0 + i * pol; u = np.linspace(0, 1, n + 1); xs = a + pol * u; H = _brzeg_platka(u); P = []; gr = lambda q: 34 - 25 * q
        st = [(0.0, 0, PORC), (.34, 0, PORC), (.68, 0, PORC), (.93, 0, MOS), (1.0, .35, MOS), (1.0, .8, KOSC), (.90, 1, PORC), (.55, 1, PORC), (.15, 1, KOSC), (-.35, 1, GRA)] if pelna else [(0.0, 0, PORC), (.6, 0, PORC), (1.0, .2, MOS), (1.0, .8, KOSC), (.5, 1, KOSC), (-.35, 1, GRA)]
        for q, k, _ in st: h = q * H if q >= 0 else 0 * H - 122; P.append(np.column_stack([xs, we + bieg(np.maximum(h, 0) / 150) + s * gr(np.clip(h / 150, 0, 1)) * k, G_ + h + (-130 if q == 0 else 0)]))
        P = np.stack(P, 1); sr = we + s * 34
        siec_ku(P, lambda i_, j: st[j][2], lambda q: np.stack([0 * q[:, 0], np.where(np.abs(q[:, 1] - (we + bieg(np.clip((q[:, 2] - G_) / 150, 0, 1)))) < 5, -s, s), 0 * q[:, 0] + .5], 1), kat=26)
        for e, zn in ((0, -1), (-1, 1)): wielobok(P[e], KOSC, (zn, 0, 0))
        if pelna:                                                            # lampka prowadząca w licu płatka: krótka turkusowa kreska pod koroną
            k = n // 2; p = [np.array((x, we + bieg(h / 150) - s * .8, G_ + h)) for h in (112.0, 117.0) for x in (a + pol * .32, a + pol * .68)]; siec_ku(np.array(p).reshape(2, 2, 3), TURKUS, (0, -s, 0))
        _ramie_prowadnicy(a + (16 if i == 0 else 0), s, we - s * 8, pelna)


def _ramie_prowadnicy(x, s, we, pelna):
    """Ramię między płatkami: sierp od cokołu, wychylony na zewnątrz i zawrócony ku platformie."""
    C = R.krzywa([(x, we + s * 40, -640), (x, we + s * 56, -540), (x, we + s * 84, -430), (x, we + s * 88, -350), (x, we + s * 62, -290)], 7 if pelna else 3); n = len(C); T = np.gradient(C, axis=0); T /= np.linalg.norm(T, axis=1, keepdims=True); U = np.tile((1.0, 0, 0), (n, 1)); N = np.cross(T, U); N *= np.where(N[:, 1:2] * s < 0, -1, 1); t = np.linspace(0, 1, n); a, g = 15 - 8 * t, 21 - 12 * t
    R.loft(C, U, N, lambda i: np.array([(a[i], -g[i]), (a[i], g[i] * .6), (a[i] * .4, g[i]), (-a[i] * .4, g[i]), (-a[i], g[i] * .6), (-a[i], -g[i])]), lambda i, j: (PORC, KOSC, MOS, KOSC, PORC, KOSC)[j], 28, (False, True))
    if not pelna: return
    q = C[-1]; R.toczenie((x - 9, q[1] - s * 5, q[2] + 3), (1, 0, 0), [(0, 0, MOS), (0, 8, MOS), (2, 11, GRA), (16, 11, MOS), (18, 8, MOS), (18, 0, MOS)], MOS, 10); kostka(x - 5, x + 5, *sorted((q[1] + s * 3, q[1] + s * 11)), q[2] + 6, q[2] + 13, CIEPLO, 0, True)


def cokol(a, b, dno, g=1.0):
    """Bok klingi, która stoi na pokładzie całą szerokością: żebra co 59 m, między nimi panele obsługi cewek, u dołu próg z ciepłą linią, u góry mosiężny gzyms.
    `g` — jak bardzo wystaje: pomost windy przechodzi przez otwór ± 520 m, więc ma cokół płytszy."""
    n = max(1, round((b - a) / 59.125)); dx = (b - a) / n; r = np.random.default_rng(17)
    for s, y in ((1, 511), (-1, -490)):
        # od planety ściana klingi pochyla się ku ostrzu, więc lico idzie po niej
        F = bok(y, s) if s > 0 else Lico((0, y, dno), (1, 0, 0), (0, 38, 239), (0, -239, 38)); z0, z1 = (dno, -640) if s > 0 else (0, 200)
        for i in range(n):
            x0, x1 = a + i * dx, a + (i + 1) * dx; xm = (x0 + x1) / 2; F.kostka(xm - 6, xm + 6, z0 + 2, z1, 0, 15 * g, KOSC, 3 * g)
            for u0, u1 in ((x0 + 1.5, xm - 9), (xm + 9, x1 - 1.5)): F.kostka(u0, u1, z0 + 40, z1 - 14, 0, 5 * g, K((TECHN_J, KOSC, TECHN_J, PORC)[int(r.integers(4))], .94 + .1 * r.random()), 2 * g)
            if i % 4 == 1: F.plyta([(x0 + 4, z0 + 52), (xm - 12, z0 + 52), (xm - 12, z0 + 96), (x0 + 4, z0 + 96)], 5 * g + .6, w.vent); F.kostka(xm + 14, xm + 22, z0 + 60, z0 + 70, 5 * g, 5 * g + 1, TURKUS)
        F.kostka(a, b, z0 + 2, z0 + 26, 0, 20 * g, PORC, 5 * g); F.kostka(a, b, z0 + 27, z0 + 31, 0, 8 * g, CIEPLO_S); F.kostka(a, b, z1 - 8, z1, 0, 18 * g, MOS, 2 * g)


def rampa_wysoka():
    a, b = -D / 2, D / 2; dno = -M.SPOD_POKLADU; q = _glowna(szyny.CEWKI_ODKRYTE // 4, dno, a, b, .5, X4); boki = lambda n, pelna=True: (prowadnica(1, 449, 497, a, b, n, pelna), prowadnica(-1, -427, -462, a, b, n, pelna), zbierz_bufor('prowadnice'))[2]
    pr = boki(6); cokol(a, b, dno); co = zbierz_bufor('cokół'); ws = _warstwy(sklej([q, co, denka(szyny.profil_glowny(dno)[0], a, b, detal=2, strony=(-1,))]), 'LP', szyny.CEWKI_ODKRYTE, a, b, dno, X4, denko=szyny.profil_glowny(dno)[0])
    ws['bryla'] = sklej([ws['bryla'], pr]); ws['poziom1'] = sklej([ws['poziom1'], boki(4, False)]); ws['poziom2'] = sklej([ws['poziom2'], boki(2, False)]); return ws


def rampa_gieta():
    q = _glowna(szyny.CEWKI_TUNEL // 4, szyny.DNO_TUNELU, -D / 2, D / 2, .5, X4); return _warstwy(q, 'LP', szyny.CEWKI_TUNEL, -D / 2, D / 2, szyny.DNO_TUNELU, X4)


# ── Mała szyna kolejki ──
def _mala(x0, x1, cewek, ciecia=X8):
    y = szyny.Y_WEWN; g = [x0, *ciecia, x1]
    for a, b in zip(g, g[1:]): szyny._wyciag(szyny.profil_wewn(), a, b)
    # osłona cewek: spoiny arkuszy co 59 m, w co drugim arkuszu klapa serwisowa z uchwytem, raz na 473 m lampa pozycyjna
    n = max(1, round((x1 - x0) / 59.125)); d = (x1 - x0) / n
    for (ya, za), (yb, zb), s in (((-67, -278), (-113, -316), -1), ((64, -267), (111, -301.5), 1)):
        v = np.array((0.0, yb - ya, zb - za)); dl = np.linalg.norm(v); F = Lico((0, y + ya, za), (1, 0, 0), v, (0, s * abs(zb - za), abs(yb - ya)))
        for i in range(n):
            x = x0 + i * d
            if i: F.plyta([(x - 1, 0), (x + 1, 0), (x + 1, dl), (x - 1, dl)], .5, GRA)
            if i % 2: F.kostka(x + 14, x + d - 14, dl * .30, dl * .74, 0, 1.6, KOSC, .8); F.plyta([(x + d / 2 - 6, dl * .48), (x + d / 2 + 6, dl * .48), (x + d / 2 + 6, dl * .56), (x + d / 2 - 6, dl * .56)], 1.9, MOS)
            if i % 8 == 4: F.kostka(x + d / 2 - 7, x + d / 2 + 7, dl * .40, dl * .62, 0, 4, PORC, 1.5); F.plyta([(x + d / 2 - 5, dl * .45), (x + d / 2 + 5, dl * .45), (x + d / 2 + 5, dl * .57), (x + d / 2 - 5, dl * .57)], 4.4, CIEPLO)
    szyny.cewki('W', cewek, szyny.GLOWA['W'], x0, x1); return przesun(zbierz_bufor('mała klinga'), 0, -y)


def _przekroj_malej(): return np.asarray(szyny.profil_wewn()[0], float) - (szyny.Y_WEWN, 0)


def kolejka():
    a, b = -D / 2, D / 2; q = sklej([_mala(a, b, szyny.CEWKI_ODKRYTE // 4), denka(_przekroj_malej(), a, b)])
    return _warstwy(q, 'W', szyny.CEWKI_ODKRYTE, a, b, None, X8, 'W', -szyny.Y_WEWN, 1.0, _przekroj_malej())


def kolejka_calosc():
    a, b = -2 * D, 2 * D; ci = [-D, 0.0, D]; q = sklej([_mala(a, b, szyny.CEWKI_ODKRYTE, ci), denka(_przekroj_malej(), a, b)]); return _warstwy(q, 'W', szyny.CEWKI_ODKRYTE, a, b, None, ci, 'W', -szyny.Y_WEWN, 1.0, _przekroj_malej())


def tunel_tn():
    E = _E(); A, B = szyny.X0, szyny.X1; szyny._glowna(szyny.CEWKI_TUNEL, szyny.DNO_TUNELU, gesto=.5); szyny._wyciag(szyny.profil_wewn()); szyny.cewki('W', szyny.CEWKI_TUNEL, szyny.GLOWA['W']); q = E.dwustronne_porecze(zbierz_bufor('szyny tunelu TN'), B - A)
    ws = {'bryla': q, 'fala': E.paski('LPW', szyny.CEWKI_TUNEL, A, B)}
    for p in (1, 2): ws[f'poziom{p}'] = E.warstwy_z([E.szyny_z_przekroju(p, szyny.DNO_TUNELU, 'LPW', A, B)])['bryla']
    return ws
