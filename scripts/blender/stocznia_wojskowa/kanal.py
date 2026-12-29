# KANAŁ I TŁO: istniejąca aleja 3 km z portu, przystań załogi, dalsze pasy portu z gry.
import numpy as np
import warsztat                                                     # noqa: F401
import port
from bryly import Bufor, krzywa, norm, styczne, zaokr, gladko, PI
from miara import KROK
from miary import *
from scena import belka, walec, superelipsa, wyciag, tarcza
import modele
from tworzywa_w import *

Y0, Y1 = -9.6, 7.1                                         # odcinek, na którym bok od kosmosu należy do stoczni


def koryto(B, x0, x1):
    """Kanał i pokład od strony miasta: profil portu do b = 1,95, po stronie stoczni zamyka go grzbiet."""
    p = [((-6.4, WIERZCH_PORTU), POSADZKA), ((-1.95, WIERZCH_PORTU), PANC), ((-1.54, -.79), PANC_C), ((-1.54, DNO_KANALU), POSADZKA), ((1.54, DNO_KANALU), PANC_C), ((1.54, -.79), PANC), ((1.95, WIERZCH_PORTU), PANC), ((1.96, -.70), PANC)]; X = np.linspace(x0, x1, 40); B.siec(np.array([[(x, *q) for q, _ in p] for x in X]), [m for _, m in p][:-1], odwroc=True); B.siec([[(x, *q) for q in ((-6.4, WIERZCH_PORTU), (-6.4, -4.35), (4, -4.35))] for x in (x0, x1)], [PANC, GRANAT_D])


def sciany(B, sc, x0, x1):
    """Ściany kanału: pilastry co 236 m z rytmu portu, między nimi ciepłe światło od dołu, u góry warga ze złotą linią, niżej turkus ruchu cywilnego."""
    for s in (-1, 1):
        for x in np.arange(x0, x1, .2365):
            n = 11; q = np.array([(1.60, -.76), (1.46, -.84), (1.475, -1.15), (1.49, -1.70), (1.45, -2.30), (1.36, -2.66), (1.34, -2.72)]); q = krzywa(q, n); C = np.column_stack([np.full(n, x), s * q[:, 0], q[:, 1]]); X = np.tile([1.0, 0, 0], (n, 1)); T_ = styczne(C); V = np.cross(X, T_); V = V * np.sign(V[:, 1:2] * -s); B.ksztalt(C, X, V, zaokr([(-.030, -.06), (.030, -.06), (.020, .03), (-.020, .03)], .01, 2)[0], PANC, (PANC, PANC)); B.pudlo((x + .085, min(s * 1.50, s * 1.535), -2.50), (x + .155, max(s * 1.50, s * 1.535), -2.47), LAMPA)
            B.pudlo((x + .06, min(s * 1.51, s * 1.538), -1.02), (x + .176, max(s * 1.51, s * 1.538), -1.005), ROBOCZA)
        wr = zaokr([(1.40, -.86), (1.38, -.80), (1.42, -.72), (1.62, -.66), (1.96, -.70), (1.96, -.86)], [.02, .03, .05, .05, .02, 0], 4)[0]; B.siec(np.array([[(x, s * b, z) for b, z in wr] for x in np.linspace(x0, x1, 30)]), PANC, odwroc=s > 0); B.siec([[(x, s * 1.3835, -.808), (x, s * 1.3835, -.790)] for x in (x0, x1)], ZLOTA_LINIA); B.siec([[(x, s * 1.455, -1.92), (x, s * 1.455, -1.895)] for x in (x0, x1)], TURKUS_LINIA); belka(B, (x0, s * 1.47, -1.90), (x1, s * 1.47, -1.90), .05, .06, GRANAT_D)
    B.siec([[(x, -.016, DNO_KANALU + .006), (x, .016, DNO_KANALU + .006)] for x in np.linspace(x0, x1, 30)], ZLOTA_LINIA)
    for b in (-1.0, 1.0): B.siec([[(x, b - .007, DNO_KANALU + .006), (x, b + .007, DNO_KANALU + .006)] for x in np.linspace(x0, x1, 30)], TURKUS_LINIA)
    for x in np.arange(x0 + .5, x1, .9): B.siec([[(x + a, b, DNO_KANALU + .004) for b in (-1.3, 1.3)] for a in (-.006, .006)], CICHA)


def dalej(B, sc, zasieg):
    """Port poza stocznią: kadłub z projektu ringu i pasy, ramy, baszty z gry."""
    from miary import S0
    for a, c in ((-zasieg, Y0), (Y1, zasieg)):
        b = port.kadlub(np.linspace(a, c, 80)); b.F[4], b.M[4] = b.F[4][:0], b.M[4][:0]                     # bez ciepłej linii na środku pokładu: przy stoczni złota linia znaczy drogę
        sc.dodaj('port za stocznią', b); k0, k1 = int(np.ceil(a / KROK)), int(np.floor(c / KROK))
        for k in range(k0, k1):
            x = (k + .5) * KROK; M = np.eye(4); M[:3, :3] *= .001
            for q in (-.25, .25): M[:3, 3] = (x + q * KROK, 11.8, 0); sc.z_gry('pas-szeroki', M.copy())
            M[:3, 3] = (x, 11.8, 0); sc.z_gry('rama', M.copy())
    for k in range(int(Y0 / KROK), int(Y1 / KROK) + 1): M = np.eye(4); M[:3, :3] *= .001; M[:3, 3] = (k * KROK, 11.80, -.25); sc.z_gry('rama', M)


def latarnia(B, sc, x, b, ku):
    """Słup z wysięgnikiem w stronę `ku` (±1 wzdłuż b): oprawa i jej światło na pokładzie."""
    Z = WIERZCH_PORTU; walec(B, (x, b, Z), (x, b, Z + .24), .010, PANC, 12, r1=.005); belka(B, (x, b, Z + .238), (x, b + ku * .16, Z + .244), .010, .008, GRAFIT_D); B.pudlo((x - .012, min(b + ku * .08, b + ku * .17), Z + .232), (x + .012, max(b + ku * .08, b + ku * .17), Z + .236), ROBOCZA); sc.plama((x, b + ku * .125, Z + .228), (0, ku * .25, -1), .70, .05, .05, (1.0, .92, .80), 2.7)


def przystan(B, sc):
    """Pokład za bramą, od strony portu: przystań załogi. Trzy okrągłe lądowiska promów, niski terminal pod wygiętym dachem, zadaszona droga do grzbietu, magazyn części i pas dla wózków."""
    X, Y = PRZYSTAN; Z = WIERZCH_PORTU; B.siec([[(x, b, Z + .003) for b in np.linspace(2.02, 5.95, 9)] for x in np.linspace(7.05, KRES_X[1], 14)], POSADZKA)
    for i, (x, b, r) in enumerate(((X - .35, Y - .62, .17), (X + .62, Y - .55, .24), (X + .72, Y + .30, .19))):
        c = np.array([x, b, Z]); B.toczenie(c, (0, 0, 1), [(r * 1.16, 0), (r * 1.10, .016), (r, .020), (r * .985, .016), (0, .016)], [PANC, ZLOTO, GRAFIT_D, POSADZKA_S], 56); B.toczenie(c, (0, 0, 1), [(r * .86, .0168), (r * .82, .0168)], TURKUS_LINIA, 56); B.toczenie(c, (0, 0, 1), [(r * .40, .0168), (r * .385, .0168)], CICHA, 40)
        for a in np.arange(8) * PI / 4 + .2: q = c + [r * 1.13 * np.cos(a), r * 1.13 * np.sin(a), 0]; walec(B, q, q + [0, 0, .034], .0055, PANC_S, 10, r1=.004); walec(B, q + [0, 0, .034], q + [0, 0, .038], .0062, ROBOCZA, 10)
        M = np.eye(4); k = (.5, -1.0, 2.3)[i]; M[:3, :3] = np.array([[np.cos(k), -np.sin(k), 0], [np.sin(k), np.cos(k), 0], [0, 0, 1]]) * .001; M[:3, 3] = (x, b, Z + (.030, .046, .036)[i]); sc.z_gry(('statek-62', 'statek-150', 'statek-96')[i], M)
        sc.plama(c + [0, 0, .30], (0, 0, -1), .34, .05, .05, (1.0, .92, .80), 2.4)
    # drogi kołowania między lądowiskami a terminalem, pasy dla pieszych i niska bariera od strony kanału
    for P in (((X - .35, Y - .42), (X - .35, Y - .02), (X - .05, Y + .10)), ((X + .62, Y - .28), (X + .40, Y + .02), (X + .10, Y + .10)), ((X + .50, Y + .30), (X + .32, Y + .22), (X + .10, Y + .16)), ((X - 1.15, Y - 1.02), (X + 1.10, Y - 1.02))):
        q = krzywa(np.array(P), 14) if len(P) > 2 else np.linspace(P[0], P[1], 14); t = styczne(np.column_stack([q, 0 * q[:, 0]]))[:, :2]; n_ = np.column_stack([-t[:, 1], t[:, 0]])
        for o, w, m in ((0, .0022, ZOLTY), (-.052, .0010, CICHA), (.052, .0010, CICHA)): c = q + n_ * o; B.siec(np.stack([np.column_stack([c - n_ * w, np.full(14, Z + .006)]), np.column_stack([c + n_ * w, np.full(14, Z + .006)])], 1), m)
    for x in np.arange(X - 1.1, X + 1.15, .16): B.pudlo((x - .055, Y - 1.30, Z), (x + .055, Y - 1.285, Z + .022), PANC_S); B.pudlo((x - .055, Y - 1.3012, Z + .014), (x + .055, Y - 1.3004, Z + .017), ZLOTO)
    # hala serwisowa promu: otwarta łupina, w środku statek na podnośniku, ramy z narzędziami i stół prób
    hx, hy = X - .78, Y - .50; e = superelipsa(.20, .16, 25, 2.6, od=0, do=PI); H = np.array([np.column_stack([np.full(25, hx + a), hy + e[:, 0], Z + e[:, 1]]) for a in (-.24, -.08, .08, .24)]); B.siec(H, [GRANAT_S if i % 6 == 2 else PANC_S for i in range(24)]); I = np.array([np.column_stack([np.full(25, hx + a), hy + e[:, 0] * .95, Z + e[:, 1] * .95]) for a in (-.24, .24)]); B.siec(I, SCIANA, odwroc=True)
    for a, g_ in ((-.24, 0), (.24, 1)): B.siec(np.stack([H[0 if a < 0 else -1], I[0 if a < 0 else 1]], 1), ZLOTO); [B.pudlo((hx + a - .003, hy + s_ * .165, Z), (hx + a + .003, hy + s_ * .165 + .012, Z + .08), ROBOCZA) for s_ in (-1, .93)]
    for i in range(5):
        for s_ in (-1, 1): y = hy + s_ * .165; u = hx - .20 + i * .10; B.pudlo((u - .035, min(y, y - s_ * .022), Z), (u + .035, max(y, y - s_ * .022), Z + .045 + .016 * (i % 3)), (GRANAT_S, ZOLTY, STAL_S)[(i + (s_ > 0)) % 3]); B.rura([(u, y - s_ * .010, Z + .06), (u, y - s_ * .012, Z + .10), (u + .05, y - s_ * .02, Z + .115)], .004, MIEDZ_S, 8)
    M = np.eye(4); M[:3, :3] *= .001; M[:3, 3] = (hx, hy, Z + .052); sc.z_gry('statek-96', M); [walec(B, (hx + a, hy + c, Z), (hx + a, hy + c, Z + .040), .009, STAL_S, 14, .003, .006, ZOLTY) for a in (-.05, .05) for c in (-.022, .022)]; [sc.plama((hx + a, hy, Z + .150), (0, 0, -1), .06, .10, .03, (1.0, .93, .82), 2.8) for a in (-.12, .12)]
    # terminal: pancerna muszla z trzech żeber, pod nią jasna hala odpraw otwarta na lądowiska
    n = 25; t = np.linspace(0, 1, n); osie = np.linspace(X - .72, X + .20, 24); luk_ = krzywa(np.array([(Y + .78, 0), (Y + .74, .085), (Y + .58, .135), (Y + .34, .125), (Y + .20, .098)]), n); zw = lambda x: 1 - .16 * ((x - (X - .26)) / .46) ** 2
    G = np.array([np.column_stack([np.full(n, x), luk_[:, 0], Z + luk_[:, 1] * zw(x)]) for x in osie]); D = G - [0, 0, .014]; B.siec(G, [GRANAT_S if 5 < i < 12 else PANC_S for i in range(n - 1)], odwroc=True); B.siec(D, PANC_CS); B.siec(np.stack([G[:, -1], D[:, -1]], 1), ZLOTA_LINIA)
    for e in (0, -1): B.siec(np.stack([G[e], D[e]], 1), ZLOTO); B.siec(np.stack([G[e][3:], np.column_stack([G[e][3:, 0], G[e][3:, 1], np.full(n - 3, Z)])], 1), GRAFIT_S)
    B.siec([[(x, Y + .73, Z), (x, Y + .73, Z + .07)] for x in (osie[0], osie[-1])], SCIANA); B.siec([[(x, b, Z + .005) for b in (Y + .16, Y + .74)] for x in (osie[0], osie[-1])], POSADZKA_S)
    for x in osie[2::4]:
        C = krzywa(np.array([(Y + .25, .096), (Y + .30, .05), (Y + .24, 0)]), 9); C = np.column_stack([np.full(9, x), C[:, 0], Z + C[:, 1] * zw(x)]); B.rura(C, np.linspace(.008, .013, 9), PANC_S, 10); B.pudlo((x - .03, Y + .40, Z + .100), (x + .03, Y + .42, Z + .104), LAMPA); sc.plama((x, Y + .41, Z + .098), (0, -.3, -1), .06, .05, .02, (1.0, .82, .60), 2.8)
        for w in (.34, .52): B.pudlo((x - .035, Y + w, Z + .005), (x + .035, Y + w + .03, Z + .022), GRANAT_S if w < .5 else ZOLTY)
    # zadaszona droga do grzbietu, magazyn części w dwóch rzędach i wózki
    C = krzywa(np.array([(X - .74, Y + .52), (X - 1.05, Y + .62), (X - 1.22, Y + .95), (X - 1.20, Y + 1.5)]), 20); B.siec(np.stack([np.column_stack([C[:, 0] - .03, C[:, 1], np.full(20, Z + .032)]), np.column_stack([C[:, 0] + .03, C[:, 1], np.full(20, Z + .032)])], 1), GRANAT_S); B.siec(np.stack([np.column_stack([C[:, 0] - .03, C[:, 1], np.full(20, Z + .027)]), np.column_stack([C[:, 0] + .03, C[:, 1], np.full(20, Z + .027)])], 1), PANC_CS, odwroc=True)
    for q in C[1::2]: walec(B, (q[0], q[1], Z), (q[0], q[1], Z + .03), .003, ZLOTO_S, 8)
    for i in range(8):
        for j in range(2): x, b = X - .50 + i * .15, Y + 1.05 + j * .17; h = .035 + .02 * ((i * 3 + j) % 3); wyciag(B, superelipsa(.052, .058, 20, 6), ((x, b, Z), (1.0, 0, 0), (0, 1.0, 0)), ((x, b, Z + h), (1.0, 0, 0), (0, 1.0, 0)), (GRANAT_S, PANC_S, GRAFIT_S, ZOLTY)[(i + j * 2) % 4], (None, GRAFIT_S)); B.siec([[(x - .053, b + s_, Z + h * .5), (x + .053, b + s_, Z + h * .5)] for s_ in (-.0585, -.0584)], ZLOTO)
    for b in (Y + .98, Y + 1.32): B.siec([[(x, b - .002, Z + .005), (x, b + .002, Z + .005)] for x in (X - .75, X + .85)], ZOLTY)
    # latarnie: nad wózkami, wzdłuż pasa przy kanale, między lądowiskami, za terminalem, przy zachodniej krawędzi i przy drodze do placu materiału
    for x, b, ku in [(X - .30, Y + 1.40, -1), (X + .55, Y + 1.40, -1)] + [(X - 1.05 + i * .43, Y - 1.20, 1) for i in range(6)] + [(X - 1.05 + i * .66, Y + 2.28, 1) for i in range(4)] + [(X - 1.05 + i * .66, Y + 1.74, -1) for i in range(4)] + [(X - .62, Y - .02, -1), (X + .16, Y - .22, 1), (X + 1.08, Y - .10, -1), (X - 1.10, Y + .42, 1), (X - 1.10, Y + .98, 1), (X + .98, Y + .72, 1)]: latarnia(B, sc, x, b, ku)


def ruch(sc, x0, x1, ile=26):
    """Ruch cywilny pod poziomem gry, przy ścianach: w stronę portu prawą stroną, z powrotem lewą."""
    los = np.random.default_rng(77)
    for i in range(ile):
        s = 1 if i % 2 else -1; n = ('statek-38', 'statek-62', 'statek-96', 'statek-150', 'statek-220')[los.integers(5)]; M = np.eye(4); k = -1.0 if s > 0 else 1.0; M[:3, :3] = np.diag([k, k, 1.0]) * .001; M[:3, 3] = (los.uniform(x0, x1), s * los.uniform(.70, 1.18), los.uniform(-1.75, -1.25)); sc.z_gry(n, M)


def stojak_poszycia(B, x, b, z, dl, ile, nr=0):
    """Gięte płyty poszycia stoją na sztorc w stojaku, jedna za drugą jak talerze w suszarce: każda z innym łukiem, dołem w gumowych gniazdach, środkiem o belkę."""
    for s_ in (-1, 1): belka(B, (x + s_ * dl * .30, b - .05, z + .012), (x + s_ * dl * .30, b + .05 + ile * .045, z + .012), .030, .024, GRANAT_D); belka(B, (x + s_ * dl * .30, b + .03 + ile * .045, z), (x + s_ * dl * .30, b + .075 + ile * .045, z + .17), .026, .022, ZOLTY)
    belka(B, (x - dl * .36, b + .068 + ile * .045, z + .155), (x + dl * .36, b + .068 + ile * .045, z + .155), .022, .020, ZOLTY); t = np.linspace(-1, 1, 13); h = np.linspace(0, 1, 7)
    for k in range(ile):
        g = .030 + .016 * ((k * 5 + nr) % 3); w = dl * (.50 - .05 * ((k * 3 + nr) % 3)); wys = .21 - .03 * ((k * 7 + nr) % 3); b0 = b + k * .045; m = MINIA if (k + nr) % 4 == 1 else PANC_S
        P = np.array([[(x + w * u, b0 + .055 * v + g * (1 - u * u) * (.4 + .6 * v), z + .024 + wys * v * (1 - .10 * u * u)) for v in h] for u in t]); Q = P + [0, .008, 0]; B.siec(P, m, odwroc=True); B.siec(Q, GRAFIT_D); B.siec(np.stack([P[:, -1], Q[:, -1]], 1), m, odwroc=True); [B.siec(np.stack([P[e], Q[e]], 1), m, odwroc=e == -1) for e in (0, -1)]


def wiazki_belek(B, x, b, z, dl, ile=4, nr=0):
    """Dwuteowniki na wręgi leżą w trapezie na podkładach, spięte dwiema żółtymi taśmami; końce wystają nierówno."""
    for s_ in (-.32, .32): belka(B, (x + s_ * dl, b - .020 * (ile + 1), z + .008), (x + s_ * dl, b + .020 * (ile + 1), z + .008), .018, .016, GRAFIT_D)
    for r in range(ile):
        n = ile - r
        for i in range(n):
            y = b + (i - (n - 1) / 2) * .036; h = z + .016 + r * .034; d = dl * (.5 - .035 * ((i * 5 + r * 3 + nr) % 4)); o = .02 * dl * ((i * 7 + r + nr) % 3 - 1); m = MINIA if (r + nr) % 3 else STAL_D
            B.pudlo((x + o - d, y - .015, h), (x + o + d, y + .015, h + .005), m); B.pudlo((x + o - d, y - .015, h + .027), (x + o + d, y + .015, h + .032), m); B.pudlo((x + o - d, y - .003, h + .005), (x + o + d, y + .003, h + .027), m)
    for s_ in (-.24, .24):
        w = .018 * ile + .006; h = z + .018 + ile * .034; P = np.array([(x + s_ * dl, b - w, z + .014), (x + s_ * dl, b - .020, h), (x + s_ * dl, b + .020, h), (x + s_ * dl, b + w, z + .014)]); B.siec(np.stack([P - [.006, 0, 0], P + [.006, 0, 0]], 1), ZOLTY)


def wachlarz_plyt(B, x, b, z, ile, nr=0):
    """Trapezowe płyty pancerza burt leżą schodkowo na wózku: każda następna cofnięta i lekko obrócona, więc widać brzeg każdej."""
    B.pudlo((x - .17, b - .13, z + .016), (x + .17, b + .13, z + .034), GRANAT_D); [walec(B, (x + a, b + c - .012, z + .010), (x + a, b + c + .012, z + .010), .010, GUMA, 12) for a in (-.13, 0, .13) for c in (-.11, .11)]
    for k in range(ile):
        t = .05 * ((k * 3 + nr) % 5 - 2); c, s_ = np.cos(t), np.sin(t); o = np.array([(-.20, -.13), (.16, -.15), (.22, .06), (.10, .15), (-.17, .13)]) * (1 - .035 * k) + [.016 * k, -.010 * k]; o = np.column_stack([o[:, 0] * c - o[:, 1] * s_, o[:, 0] * s_ + o[:, 1] * c]); o = zaokr(o, .012, 2)[0]; h = z + .036 + k * .019; m = (PANC_S, GRANAT_S, PANC_S, MINIA)[(k + nr) % 4]
        wyciag(B, o, ((x, b, h), (1.0, 0, 0), (0, 1.0, 0)), ((x, b, h + .013), (1.0, 0, 0), (0, 1.0, 0)), m, (GRAFIT_D, m))


def zaplecze(B, sc):
    """Zachodni pokład za pirsem: zbiorniki paliwa w pancernych gniazdach i rurociągi. Wschodni za basenem: plac gotowych sekcji."""
    for i in range(4):
        for j in range(3):
            x, b, r = -9.0 - i * .92, 7.35 + j * 1.15, .36; c = np.array([x, b, WIERZCH_PORTU]); B.toczenie(c, (0, 0, 1), [(r * 1.28, 0), (r * 1.28, .06), (r * 1.10, .12), (r * 1.02, .12)], [GRANAT_D, PANC, GRAFIT_D], 48); t = np.linspace(0, PI / 2, 12); B.toczenie(c, (0, 0, 1), [(r, .10), (r, .42)] + [(r * np.cos(a), .42 + r * .8 * np.sin(a)) for a in t[1:]], PANC, 56)
            for z in (.18, .40): B.toczenie(c + [0, 0, z], (0, 0, 1), [(r * 1.02, -.014), (r * 1.02, .014)], ZLOTO, 56)
            B.rura([c + [r, 0, .10], c + [r + .10, 0, .06], c + [r + .10, .57, .06]], .030, RURA, 10)
    for b in (7.92, 9.07): C = np.array([(x, b, WIERZCH_PORTU + .06) for x in np.linspace(-12.2, -7.7, 20)]); B.rura(C, .045, RURA, 14); [walec(B, q - [.03, 0, 0], q + [.03, 0, 0], .062, ZLOTO, 16) for q in C[2::3]]
    for k in range(3):                                                                                                     # gotowe pierścienie kadłuba czekające na pochylnię
        x = 7.62 + k * .66; e = superelipsa(.62, .42, 57, 2.6); e = np.vstack([e, e[:1]])
        for d in (-.12, 0, .12): P = [np.column_stack([np.full(len(e), x + d + q), 9.45 + e[:, 0] * s, -.38 + e[:, 1] * s]) for s, q in ((1, -.012), (1, .012), (.93, .012), (.93, -.012), (1, -.012))]; B.siec(np.stack(P, 1), MINIA)
        for od, do in ((.05, .75), (.95, 1.35)): w = superelipsa(.626, .426, 26, 2.6, od=od * PI, do=do * PI); P = np.array([[(x + d, 9.45 + a * s, -.38 + c * s) for a, c in w] for d, s in ((-.17, 1), (.17, 1), (.17, .985), (-.17, .985), (-.17, 1))]); B.siec(P, PANC)
        B.pudlo((x - .14, 9.10, WIERZCH_PORTU), (x + .14, 9.80, WIERZCH_PORTU + .05), ZOLTY)
    # materiał na pochylnię: trzy różne składy, każdy ułożony po swojemu
    for x, b, dl, n, i in ((7.42, 7.18, .46, 6, 0), (8.02, 7.30, .40, 4, 1), (9.16, 7.16, .44, 7, 3)): stojak_poszycia(B, x, b, WIERZCH_PORTU, dl, n, i)
    for x, b, dl, n, i in ((7.62, 6.36, .62, 5, 0), (7.70, 6.66, .50, 4, 1), (8.66, 6.30, .58, 6, 2)): wiazki_belek(B, x, b, WIERZCH_PORTU, dl, n, i)
    for x, b, n, i in ((8.62, 6.78, 5, 0), (9.16, 6.62, 3, 2), (8.60, 7.42, 7, 1)): wachlarz_plyt(B, x, b, WIERZCH_PORTU, n, i)
    # opaski krawędzi basenu na obu końcach
    for x, zn, b0 in ((-7.62, 1, 4.44), (6.30, -1, 5.0)): p = zaokr([(0, -.86), (zn * .02, -.80), (zn * .12, -.80), (zn * .17, -.90), (zn * .12, -1.05), (0, -1.12), (0, DNO)], [0, .02, .04, .05, .04, .02, 0], 3)[0]; B.siec(np.array([[(x + a, b, z) for a, z in p] for b in (b0, 10.5)]), PANC, odwroc=zn < 0); B.siec([[(x + zn * .171, b, z) for b in (b0, 10.5)] for z in (-.905, -.890)], ZLOTA_LINIA)
    for a, c, d, e_ in ((KRES_X[0], -7.62, 4.30, 10.6), (6.30, KRES_X[1], 5.95, 10.6)): B.siec([[(x, d, WIERZCH_PORTU + .003), (x, e_, WIERZCH_PORTU + .003)] for x in np.linspace(a, c, 12)], POSADZKA, odwroc=True)


def zbuduj(sc, det=2, zasieg=60, od=Y0, do=30.0):
    B = Bufor(); koryto(B, Y0, Y1); sc.dodaj('koryto kanału', B); B = Bufor(); sciany(B, sc, od, do); sc.dodaj('ściany kanału', B); dalej(None, sc, zasieg); ruch(sc, -4, 34); B = Bufor(); przystan(B, sc); sc.dodaj('przystań', B); B = Bufor(); zaplecze(B, sc); sc.dodaj('zaplecze', B)
