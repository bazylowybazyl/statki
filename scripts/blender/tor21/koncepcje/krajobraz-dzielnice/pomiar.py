# POMIAR UKŁADU na jednym okresie planu (36,86 km): udział przyrody z masek, powierzchnia mieszkalna przed i po, wysokość i gęstość.
#   blender -b --factory-startup --python-exit-code 1 --python scripts/blender/tor21/koncepcje/krajobraz-dzielnice/pomiar.py -- koncepcja=krajobraz-dzielnice
# Wynik: .tmp/blender/tor21/krajobraz-dzielnice/pomiar.json. Karty nie używa.
import json, sys
from pathlib import Path
import numpy as np
TU = Path(__file__).resolve().parent; sys.path[:0] = [str(TU), str(TU.parents[1] / 'wspolne')]; sys.dont_write_bytecode = True
import bpy
bpy.ops.wm.read_factory_settings(use_empty=True)
import baza, przyroda as P, kd_uklad as U, koncepcja
from blokada import MiejsceBudowy

X0 = U.srodek(0) - U.GNIAZDO / 2; X1 = X0 + U.OKRES


def spis(w):
    """Budynki okresu: powierzchnia użytkowa, rzut i wysokość każdego (miary `przyroda`)."""
    q = []
    for n, r in w.items():
        if not len(r) or not n.startswith(('TN2-', 'Wieza', 'Pierzeja')): continue
        s, t, h = P._plan(r[:, :3].astype(float)); _, pow_, wys = P._rzut(n, r); m = (s >= X0) & (s < X1) & (t < P.SZER_TARASU); q.append(np.stack([s, t, pow_, wys, pow_ * wys / 3.5 * .62, np.full(len(r), n.startswith('Wieza'))], 1)[m])
    return np.concatenate(q)


def opis(q, ha):
    f = q[:, 4]; k = np.argsort(q[:, 3]); c = np.cumsum(f[k]) / f.sum()
    return dict(budynkow=len(q), wiez=int(q[:, 5].sum()), mieszkalna_mln_m2=round(f.sum() / 1e6, 1), srednia_wysokosc_m=round(float((q[:, 3] * f).sum() / f.sum()), 0), mediana_wysokosci_wg_powierzchni_m=round(float(q[k, 3][np.searchsorted(c, .5)]), 0),
                najwyzszy_m=round(float(q[:, 3].max()), 0), zabudowa_gruntu=round(float(q[:, 2].sum() / 1e4 / ha), 3), intensywnosc=round(float(f.sum() / 1e4 / ha), 2))


with MiejsceBudowy():
    baza.przygotuj('centrum'); przed = spis(baza._zbierz(baza.S.plik, baza.S.opis['partie'])); koncepcja.zbuduj('centrum', baza); po = spis(baza._zbierz(baza.S.plik, baza.S.opis['partie']))
    k = koncepcja.krajobraz().policz(); d = 20.0; s, t = np.meshgrid(np.arange(X0 + d / 2, X1, d), np.arange(d / 2, P.SZER_TARASU, d)); ksz = s.shape; s, t = s.ravel(), t.ravel(); M = np.concatenate([k.maska(a, b) for a, b in zip(np.array_split(s, 40), np.array_split(t, 40))])
    g = P.przekroj(P.zgiecie(k.s0 + s), t)[0]; T, las, H, nach = (k.czytaj(q, s, g) for q in ('T', 'las', 'H', 'nach')); par = U.park(s, g) > 0; ogr = U.ogrod(s, g) > 0; f = P.zgiecie(k.s0 + s)
    ile = lambda m, w=slice(None): round(float(m[w].mean()) * 100, 1); taras = t < P.ZALOM + P.LUK * .75; pl = t < P.ZALOM; km2 = lambda m: round(float(m.sum()) * d * d / 1e6, 1)
    ha0 = len(s) * d * d / 1e4; hap = float((~M).sum()) * d * d / 1e4; plm = lambda q: q[q[:, 1] < P.ZALOM]
    w = dict(okres_km=[round(X0 / 1000, 2), round(X1 / 1000, 2)], powierzchnia_km2=round(len(s) * d * d / 1e6, 1), przyroda_km2=km2(M),
             udzial_przyrody_proc=dict(plaski_taras_do_8800=ile(M, pl), taras_do_sciany_11600=ile(M, taras), cale_rozwiniecie_18432=ile(M)),
             sklad_km2=dict(woda=km2(M & (T > 0)), las=km2(M & (T <= 0) & (las > .35)), skala_i_snieg=km2(M & (T <= 0) & (las <= .35) & ((nach > .9) | (H > 1500))), laki_i_inne=km2(M & (T <= 0) & (las <= .35) & ~((nach > .9) | (H > 1500)))),
             parki_wielkie_km2=km2(M & par), park_miejski_km2=km2(M & ogr), bulwar_i_os_km2=km2(M & ~par & ~ogr), dlugosc_parku_przy_kanale_km=round(2 * U.POL / 1000, 2), dlugosc_dzielnicy_przy_kanale_km=round((U.GNIAZDO - 2 * U.POL) / 1000, 2),
             miasto_przed=opis(przed, ha0), miasto_po=opis(po, hap), plaski_taras=dict(przed=opis(plm(przed), pl.sum() * d * d / 1e4), po=opis(plm(po), (pl & ~M).sum() * d * d / 1e4)), szczyty_m={U.rodzaj(n): round(float(H[(np.abs(s - U.srodek(n)) < 4500)].max())) for n in (0, 1)},
             bilans_calej_sceny=P.bilans())
    # Woda płynie w dół: poziom rzeki i dna potoków tylko maleje, a dno rzeki leży pod lustrem. Styk modułu: ta sama mapa w x i x + okres.
    b = list(k.biegi) or [k.map[q] for q in k.map if q.startswith('bieg')]; w['woda_w_dol'] = dict(rzeka_od_do_m=[[round(float(q[0, -1]), 1), round(float(q[-1, -1]), 1)] for q in b], rzeka_najwiekszy_wzrost_m=round(float(max(np.diff(q[:, -1]).max() for q in b)), 3), dno_nad_lustrem_m=round(float(max((k.czytaj('H', q[30:-30, 0], q[30:-30, 1]) - q[30:-30, -1]).max() for q in b)), 2),
                                             potokow=len(k.potoki), potok_najwiekszy_wzrost_dna_m=round(float(max(np.diff(q[:, 3]).max() for q in k.potoki)), 3))
    gs = np.arange(4.0, 8700, 16); w['styk_okresu'] = {n: round(float(np.abs(k.czytaj(n, np.full(len(gs), X0 + a), gs) - k.czytaj(n, np.full(len(gs), X1 + a), gs)).max()), 3) for n in ('H', 'E') for a in (0.0,)}
    tk = lambda a, b: {(round(float(x)), round(float(y))) for x, y in zip(a, b)}
    z = tk(przed[:, 0], przed[:, 1]); zost = sum((round(float(x)), round(float(y))) in z for x, y in po[:, :2]); w['budynkow_na_starych_miejscach'] = zost
    plik = P.REPO / '.tmp/blender/tor21/krajobraz-dzielnice/pomiar.json'; plik.write_text(json.dumps(w, ensure_ascii=False, indent=1), encoding='utf-8'); print(json.dumps(w, ensure_ascii=False, indent=1))
