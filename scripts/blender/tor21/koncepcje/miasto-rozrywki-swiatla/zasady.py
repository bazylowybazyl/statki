# WIDOWISKO PALMA NOVA · nowe zasady światła (propozycja po słowach użytkownika z 2026-12-23: podłogi-ekrany i hologramy) oraz kontrola skrajni.
# Zastępują w STYL-miasto-rozrywki § 7–8 dwa limity: „jeden ekran na budynek” i „akcent najwyżej 3% powierzchni”. Reszta stylu zostaje.
#   python zasady.py        strefy, liczby podłóg i hologramów, kontrola: pas gracza, Redy, szyb Zapadliska, otwór Koła
import sys, math
from pathlib import Path
import numpy as np
MOJE = Path(__file__).resolve().parent; sys.dont_write_bytecode = True; sys.path[:0] = [str(MOJE), str(MOJE.parent / 'miasto-rozrywki')]
import uklad as U, podlogi as PD, hologramy as HG

ZASADY = (
    'SCENA: pełne widowisko tylko w pięciu miejscach przy kanale: Manta, Koło z Przystanią Zero, przylądek Wiru i Meduzy, park z kolejką, półwysep Wachlarza z operą.',
    'PÓŁCIEŃ: hotele, palma, marina, atole — tylko ciepła biel i turkus wody; podłoga najwyżej cicha (Perła: sam oddech), bez reklam i hologramów.',
    'CISZA: wzgórza, Złoty Brzeg, obie Redy, ściana miasta — nic nowego nie świeci. Między dwiema scenami zawsze co najmniej 300 m ciemni: woda, piasek albo ogród.',
    'PODŁOGA: tylko wokół budowli jedynych, nie dalej niż 700 m od cokołu; dwie barwy funkcji i biel; pole 24–60 m, listwa z mosiądzu, płyty 3 m.',
    f'MIARA: w spoczynku świeci najwyżej {PD.UDZIAL_SPOKOJU:.0%} pól, w szczycie {PD.UDZIAL_SZCZYTU:.0%} przez 3 s; najjaśniejsze pole {PD.MOC_SZCZYTU} wobec ok. 5 linii gestu budynku; nic nie miga częściej niż raz na {PD.TAKT:.0f} s.',
    f'JEDEN ZEGAR: wszystkie podłogi biją w takt miasta ({PD.TAKT:.0f} s). Zapowiedź i reklamę gra naraz jedna scena; sztafeta idzie wzdłuż kanału z prędkością okrętu (500 m/s), więc gracz leci razem z nią.',
    'HOLOGRAM: jeden na budowlę, wychodzi z jej własnego otworu albo szczytu (oczko, czasza, statecznik, oś Koła, zawias), bez masztów; w kadrze najwyżej pięć; nie wyższy niż sama budowla, wyjątkiem jest Koło.',
    'EKRAN W BUDOWLI zostaje jeden na budynek jak dotąd; podłoga i hologram nie liczą się do tego limitu, ale razem z ekranem niosą tę samą barwę i to samo hasło.',
    'ALARM: wszystkie podłogi przechodzą w spokojny bursztyn ze strzałkami od budynku do wyjść, hologramy zwijają się do źródła w 3 s. Tor lotu okrętu zawsze wygrywa: tarcza w Kole rozsuwa się przed okrętem.',
    'DZIEŃ: podłoga gaśnie do 5% i jest posadzką ze szkła, porcelany i mosiądzu; hologramy zostają, o połowę słabsze.',
)
# Sceny: (nazwa, x od, x do, g do). Poza nimi obowiązuje półcień albo cisza.
SCENY = (('Manta', 2400, 4400, 800), ('Łodzik (pod wodą)', 3900, 5500, 2300), ('Koło i Przystań Zero', 7500, 11200, 2400), ('Wir i Meduza', 13200, 15700, 1150), ('Park i kolejka', 16300, 19600, 330), ('Wachlarz i opera', 24000, 28300, 1950))


def strefa(x, g):
    """2 — scena (pełne widowisko), 1 — półcień, 0 — cisza."""
    x, g = np.asarray(x, float), np.asarray(g, float); s = np.zeros(np.shape(x), int); s[(g < 7600) & (U.lad(x, g) > -900)] = 1; r1, r2 = U.REDY
    for (c, a, b) in (r1, r2): s[((x - c[0]) / a) ** 2 + ((g - c[1]) / b) ** 2 < 1] = 0
    for _, x0, x1, g1 in SCENY: s[(x > x0) & (x < x1) & (g < g1) & (g > -700)] = 2
    return s


if __name__ == '__main__':
    for z in ZASADY: print('-', z)
    print('\nPODŁOGI (x, g środka · zasięg g · ha · pól · pole):'); zle = []
    for n in PD.PODLOGI:
        F = PD.pola(n); M_ = PD.MIEJSCA_WLASNE.get(n); M_ = M_ if isinstance(M_, list) else [M_]
        for m in M_:
            x, g = PD.na_miasto(n, F['V'][:, 0], F['V'][:, 1], m); lad_ = (U.lad(*PD.na_miasto(n, F['x'], F['y'], m)) > 0).mean(); r = min(float(np.hypot((x - c[0]) / a, (g - c[1]) / b).min()) for c, a, b in U.REDY)
            print(f'  {n:9s} x {x.mean():7.0f} g {g.mean():6.0f}  g {g.min():6.0f}…{g.max():6.0f}  {(F["w"] * F["d"]).sum() / 1e4:5.0f} ha  {len(F["id"]):4d} pól  {F["w"].mean():3.0f} × {F["d"].mean():3.0f} m  na lądzie {lad_:.0%}  do Redy {r:.2f}')
            if g.min() < -1060: zle.append(f'{n}: wchodzi w pas gracza (g {g.min():.0f})')
            if r < 1 and not PD.PODLOGI[n].get('woda'): zle.append(f'{n}: wchodzi w Redę')
    print('\nHOLOGRAMY (zasięg x, g, h w mieście):')
    for n, q in HG.HOLOGRAMY.items():
        kw = dict(x0=96.0, y0=-322.0) if n == 'rejs' else {}; P = np.concatenate([np.concatenate([HG.w_miescie(n, l[0]) for l in HG.bryla(n, t, **kw)['linie']]) for t in np.arange(0, 16, 1.0)]); lo, hi = P.min(0), P.max(0)
        print(f'  {n:9s} x {lo[0]:6.0f}…{hi[0]:6.0f}  g {lo[1]:6.0f}…{hi[1]:6.0f}  h {lo[2]:6.0f}…{hi[2]:6.0f}   „{q["haslo"]}”')
        if lo[1] < -1060: zle.append(f'hologram {n}: w pasie gracza')
        if n == 'dno' and hi[2] > -1900: zle.append('hologram dno: w szybie okrętów')
    B = HG.bryla('fortuna', 0.0, okret=400.0); print('\nKoło, okręt 400 m od otworu: najjaśniejsza linia tarczy', round(max(l[3] for l in B['linie']), 2), '(pełna 3,4); szprychy i kula zgaszone:', all(l[3] < .01 for l in B['linie'] if l[1] in (1.8, 7.0)))
    print('\nKONTROLA:', 'bez zastrzeżeń' if not zle else '; '.join(zle))
