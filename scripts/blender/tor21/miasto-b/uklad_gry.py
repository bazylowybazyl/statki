# PALMA NOVA W GRZE · układ miasta dla kodu gry: jedne dane, liczone wprost z uklad.py projektu (czysty numpy, bez Blendera).
#   python scripts/blender/tor21/miasto-b/uklad_gry.py      → assets/terra-nova/miasto-b/uklad.json, uklad-mapy.bin   (ok. 20 s)
# Uruchom po każdej podmianie plików projektu. Test tests/miastoBUklad.test.mjs porównuje odczyty w JS z próbkami policzonymi tutaj.
#
# uklad-mapy.bin: rastry co KR metrów, wiersze po g od G0, w wierszu x od X0; int16 (małe bajty), każdy wiersz zapisany różnicami w x, całość
# spakowana gzipem. Warstwy po kolei: `brzeg` [dm od linii brzegu, + ląd], `grunt` [dm nad tarasem: ląd, lustro i dno Zapadliska],
# `woda` [numer lustra: 0 — nie ma, 1 — laguna, 2 … 9 — zatoki palmy, 10 — dno Zapadliska; + 16, gdy miejsce leży w obszarze miasta].
import gzip
import json
import sys
from pathlib import Path
import numpy as np

KORZEN = Path(__file__).resolve().parents[4]
PROJEKT = KORZEN / 'scripts/blender/tor21/koncepcje/miasto-rozrywki'
WYNIK = KORZEN / 'assets/terra-nova/miasto-b'
sys.dont_write_bytecode = True; sys.path[:0] = [str(PROJEKT), str(PROJEKT.parents[1] / 'wspolne')]; sys.stdout.reconfigure(encoding='utf-8')
import uklad as U  # noqa: E402

KR, X0, X1, G0, G1 = 20.0, -2400.0, 39600.0, -1000.0, 11600.0
LUSTRO_DNA = -2151.0      # czarna woda na dnie Zapadliska: pokład portu z kontraktu (Targ Zero, h −2151)


def warstwy(x, g):
    """(brzeg, grunt, woda) w punktach; brzeg w metrach, woda jako kod z nagłówka."""
    L = U.lad(x, g); H = np.array(U.wysokosc(x, g), float); z = U.zapad(x, g) > 0
    u, v = U.w_osi(x, g); lustro = U.poziom(u, v)
    w = np.where(z, np.where(U.zapad_q(x, g) < U.PIETRA[-1][0], 10, 0), np.where((L <= 0) & ~U.w_leju(x, g), 1 + lustro, 0))
    # Zatoki palmy: `lad` liczy się względem linii wody każdego lustra, więc brzeg jest wspólny.
    return L, H, w + 16 * U.obszar(x, g)


def lista(a, n=1): return np.round(np.asarray(a, float), n).tolist()


def opis(proby):
    k, p, z = U.KOLO, U.PARK, U.ZAPAD
    g = np.arange(-441, 9000, 6.0); brzegi = []
    for q in np.arange(-500, 37001, 100.0):
        m = (U.morze(np.full(len(g), q), g) > 0) & (g > (0 if q > U.X_GROBLI[1] else U.G_GROBLI))
        if m.any(): i = np.nonzero(m)[0]; brzegi.append([float(q), float(g[i[0]]), float(g[i[-1]])])
    return dict(
        jednostki='m; x od Korony zespołu 13 w kierunku lotu, g od krawędzi tarasu przy kanale w głąb, h nad płaską częścią tarasu',
        woda=U.H_WODY, bulwar=U.H_BULWARU, dno=U.H_DNA, lustroDna=LUSTRO_DNA, os=U.OS, x=[U.X_POCZ, U.X_KONC], gKonca=U.G_KONC,
        mapy=dict(plik='uklad-mapy.bin', krok=KR, x0=X0, g0=G0, nx=int((X1 - X0) / KR) + 1, ny=int((G1 - G0) / KR) + 1, warstwy=['brzeg', 'grunt', 'woda']),
        kolo=dict(s=lista(k['s']), h=k['h'], r=k['r']), przystan=lista(U.PRZYSTAN),
        zapadlisko=dict(**z, zapora=U.ZAPORA, pietra=U.PIETRA, szyba=U.SZYBA, kurtyna=U.KURTYNA),
        palma=dict(srodek=lista(U.PALMA), r=U.R_FALOCHRONU, polFalochronu=U.SZER_FALOCHRONU, wyspyFalochronu=U.WYSPY_FALOCHRONU, rZatoki=U.R_ZATOKI, dh=U.DH,
                   zPnia=U.U_PNIA, katy=U.KAT_LISCIA, rCzubka=U.R_CZUBKA, spad=U.SPAD, wygiecie=U.WYGIECIE, hPlazy=U.H_PLAZY,
                   progi=[lista(U.progi(i + 1), 4) for i in range(U.N_LISCI)], progiPnia=[U.poczatek_pnia(i) for i in range(1, U.N_LISCI + 1)],
                   liscie=[dict(nr=i, strona=s, punkty=lista(U.lisc(i, s)[0]), pol=lista(U.lisc(i, s)[1])) for i, s in U.LISCIE], szczyt=lista(U.SZCZYT)),
        grobla=dict(g=U.G_GROBLI, x=U.X_GROBLI), atole=U.ATOLE, marina=dict(**U.MARINA, pomosty=U.POMOSTY), redy=U.REDY,
        park=dict(srodek=lista(p['s']), r=p['r'], pol=p['pol'], h=p['h'], wyspy=U.WYSPY_PARKU, most=U.MOST_PARKU), lej=dict(s=U.LEJ['s'], r=U.LEJ['r']),
        jedyne=[dict(id=n, x=round(a, 1), g=round(b, 1), obrot=o, skala=sk) for n, a, b, o, sk in U.JEDYNE],
        trasy=[dict(nazwa=n, punkty=lista(Q[::25]) + [lista(Q[-1])], polSzerokosci=sz, polWysokosci=wy) for n, Q, sz, wy in U.trasy()],
        brzeg=brzegi, proby=proby)


def probki(n=700):
    """Punkty kontrolne dla testu JS: wartości wprost z projektu, także przy brzegach, progach i murach."""
    r = np.random.default_rng(21); x = r.uniform(U.X_POCZ, U.X_KONC, n); g = r.uniform(-420, 10800, n)
    p = np.arange(n) % 3 == 1; k = r.uniform(0, 2 * np.pi, n); q = 3300 * np.sqrt(r.uniform(0, 1, n)); x[p] = U.PALMA[0] + (q * np.cos(k))[p]; g[p] = U.PALMA[1] + (q * np.sin(k))[p]
    p = np.arange(n) % 9 == 2; x[p] = r.uniform(6700, 13100, p.sum()); g[p] = r.uniform(-600, 3200, p.sum())
    x, g = np.round(x, 1), np.round(g, 1); L, H, W = warstwy(x, g)
    return [[float(a), float(b), round(float(c), 2), round(float(d), 2), int(e)] for a, b, c, d, e in zip(x, g, L, H, W)]


def main():
    x, g = np.arange(X0, X1 + .5, KR), np.arange(G0, G1 + .5, KR); T = np.empty((3, len(g), len(x)), np.int16)
    for a in range(0, len(g), 40):
        X, G = np.meshgrid(x, g[a:a + 40]); L, H, W = warstwy(X, G)
        H = np.where(H > 120, np.rint(H), H)      # wzgórza co metr: szum terenu w decymetrach potrajał plik
        T[0, a:a + 40] = np.clip(np.rint(L * 10), -32000, 32000); T[1, a:a + 40] = np.clip(np.rint(H * 10), -32000, 32000); T[2, a:a + 40] = W
    R = T.copy(); R[..., 1:] = T[..., 1:] - T[..., :-1]      # różnice zawijają się w int16, odczyt robi to samo
    WYNIK.mkdir(parents=True, exist_ok=True); b = gzip.compress(R.astype('<i2').tobytes(), 9, mtime=0); (WYNIK / 'uklad-mapy.bin').write_bytes(b)
    d = opis(probki()); assert (d['mapy']['nx'], d['mapy']['ny']) == (len(x), len(g))
    s = json.dumps(d, ensure_ascii=False, separators=(',', ':'), default=float); (WYNIK / 'uklad.json').write_text(s, encoding='utf-8', newline='\n')
    print(f'uklad.json {len(s) // 1024} kB, uklad-mapy.bin {len(b) // 1024} kB, raster {len(x)} × {len(g)}')


if __name__ == '__main__': main()
