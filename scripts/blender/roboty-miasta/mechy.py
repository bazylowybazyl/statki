# ROBOTY MIASTA — CIĘŻKIE MECHY, SPIS: maszyny robocze na nogach, 4,5–7 m, bez broni i bez kabiny. Każdy ma inną sylwetkę i inną pracę, a rodzinę znać po białych
# płytach na ciemnym rdzeniu i złotych pierścieniach. Białą głowę w świecącej obręczy, taką jak u Pierścienia, mają tylko humanoidalne (Ładowacz, Przemysłowy); czworonożne mają
# skorupę z pasem czujników pod okapem (`mech_skorupy.py`), bez głowy. Kształty są w `mech_*.py`, elementy w `elementy.py`, ruch w `ruch_mechow.py`. Siłownik to dwie kości (korpus `…S`, tłoczysko `…T`), więc przy zgięciu stawu naprawdę się wysuwa.
import numpy as np
import czlony as C
import ruch_mechow as RUCH
import mech_ladowacz as L
import mech_dzwigowy as D
import mech_budowlany as B
import mech_przemyslowy as P
import mech_skorupy as SK
import mech_dzwigowy2 as D2
import mech_kontener as KO

# `skala`: ile razy grubszy detal niż u robota wzrostu człowieka; `zuzycie`: brud zawodu (1 magazyn, 2 budowa, 3 huta); `lampa`: lampy robocze (x, y, z od ziemi, moc),
# `brudne`: ile razy więcej brudu na części niż na reszcie (bez wpisu 1)
wspolne = lambda **k: dict(dict(zestaw='mechy', kategoria='robot-ciezki', rodzaj='mech'), **k)


def _cien(pudlo, stopa, *kapsuly):
    """Cień na ziemi (`cienMechow.js`): kapsuły brył (kość, miejsce, kość, miejsce, promień); nazwa z „*” to para lewa i prawa, u prawej y się odwraca. `pudlo`: ładunek
    (kość, środek spodu, pół długości, pół szerokości, wysokość), takie samo jak u osobnego modelu, `stopa`: pół długości stopy."""
    W_ = []
    for a, (x, y, z), b, (u, v, w), r in kapsuly:
        for s, zn in ((('L', 1), ('P', -1)) if a.endswith('*') or b.endswith('*') or y or v else (('', 1),)): W_.append([a.replace('*', s), x, zn * y, z, b.replace('*', s), u, zn * v, w, r])
    return dict(kapsuly=W_, pudlo=pudlo, stopy=[['stopaL', stopa], ['stopaP', stopa]])


# cień Dźwigowego: osiem kapsuł nóg, trzy skorupy i cztery barki; kontener liczy się osobno jako pudło
CIEN_DZ = dict(pudlo=['kontener', 0, 0, -2.59, 3.03, 1.22, 2.59], stopy=[[f'stopa{n}', .80] for n in ('1L', '1P', '2L', '2P')], kapsuly=[
    *[[f'udo{n}', 0, 0, 0, f'golen{n}', 0, 0, 0, .36] for n in ('1L', '1P', '2L', '2P')], *[[f'golen{n}', 0, 0, -.1, f'stopa{n}', 0, 0, 0, .31] for n in ('1L', '1P', '2L', '2P')],
    ['korpus', .15, -1.62, .50, 'korpus', .15, 1.62, .50, 1.24], ['korpus', 1.28, -.80, .45, 'korpus', 1.28, .80, .45, 1.10], ['korpus', -1.02, -.95, .48, 'korpus', -1.02, .95, .48, .92],
    *[['korpus', 2.07 * a, 1.66 * b, .32, 'korpus', 2.07 * a, 2.40 * b, .32, .56] for a in (1, -1) for b in (1, -1)]])

MECHY = {
    'ladowacz': wspolne(zestaw='roboty', lody=(1, 2), numer=14, tytul='Ładowacz', pola=dict(cien=_cien(['ladunek', 0, 0, 0, .70, 1.04, 1.39], .60, ('udo*', (0, 0, 0), 'golen*', (0, 0, 0), .30), ('golen*', (0, 0, -.1), 'stopa*', (0, 0, 0), .27), ('stopa*', (-.36, 0, -.22), 'czub*', (.22, 0, -.05), .24),
        ('tulow', (-.95, 0, .35), 'tulow', (.15, 0, .45), .82), ('tulow', (-.05, 0, .84), 'tulow', (.10, 0, 1.45), .80), ('ramie*', (0, 0, 0), 'przed*', (0, 0, 0), .21), ('przed*', (0, 0, 0), 'dlon*', (0, 0, -.40), .19), ('tulow', (1.46, .46, -1.55), 'tulow', (1.46, .46, 1.18), .09), ('karetka', (.15, .40, -.05), 'karetka', (1.36, .40, -.02), .10)), progi=[900, 90, 1.6], gladko=.9, skala=2.2, zuzycie=1, lampa=[.9, 0, 3.9, 1.7], brudne=dict(karetka=1.5, maszt2=1.3, dlon=1.4, stopa=1.4, czub=1.5, golen=1.15, glowa=.4)), pudlo=[[-1.70, -1.75, 0], [2.80, 1.75, 4.65]], W=L.W, spoczynek=RUCH.spoczynek_ladowacza, ruchy=RUCH.ruchy_ladowacza, kosci=[
        ('miednica', L.l_miednica), ('brzuch', L.l_brzuch), ('tulow', L.l_tulow), ('glowa', C.glowa), ('udoL', L.l_udo), ('golenL', L.l_golen), ('stopaL', L.l_stopa), ('czubL', L.l_czub), ('ramieL', L.l_ramie), ('przedL', L.l_przed), ('dlonL', L.l_dlon), ('maszt2', L.l_maszt2), ('karetka', L.l_karetka),
        ('kolanoSL', L.l_kolanoS), ('kolanoTL', L.l_kolanoT), ('kostkaSL', L.l_kostkaS), ('kostkaTL', L.l_kostkaT), ('lokiecSL', L.l_lokiecS), ('lokiecTL', L.l_lokiecT), ('ladunek', L.l_ladunek)]),
    # nogi: 1 przednie, 2 tylne; tylna to ta sama noga obrócona o pół obrotu (kolano w tył), dlatego „2L” stoi po prawej
    'dzwigowy': wspolne(zestaw='roboty', lody=(1, 2), numer=20, tytul='Dźwigowy', pola=dict(cien=CIEN_DZ, widac={'kontener': '-bezLadunku'}, progi=[900, 90, 1.6], gladko=.9, skala=2.8, zuzycie=1, lampa=[3.2, 0, 5.0, 1.9], brudne=dict(chwytnica=1.6, stopa=1.5, golen=1.2, kontener=1.1)), pudlo=[[-3.4, -2.98, 0], [3.4, 2.98, 5.8]], W=D.W, spoczynek=RUCH.spoczynek_dzwigowego, ruchy=RUCH.ruchy_dzwigowego, kosci=[
        ('korpus', SK.d_korpusB), ('chwytnica', D.d_chwytnica), ('kontener', KO.k_zlozony),
        *[(f'{n}{i}{k}L', f if i == 1 else f'{n}1{k}L') for n, k, f in (('udo', '', D.d_udo), ('golen', '', D.d_golen), ('stopa', '', D.d_stopa), ('bio', 'S', D.d_bioS), ('bio', 'T', D.d_bioT), ('kol', 'S', D.d_kolS), ('kol', 'T', D.d_kolT)) for i in (1, 2)]]),
    'budowlany': wspolne(numer=21, tytul='Budowlany', pola=dict(progi=[900, 90, 1.6], gladko=.9, skala=2.4, zuzycie=2, lampa=[1.6, 0, 3.9, 1.8], brudne=dict(szczeka1=1.7, szczeka2=1.7, chwytak=1.5, ramie=1.2, stopa=1.5, golen=1.25, glowa=.4)), pudlo=[[-3.3, -2.88, 0], [4.6, 2.88, 5.7]], W=B.W, spoczynek=RUCH.spoczynek_budowlanego, ruchy=RUCH.ruchy_budowlanego, kosci=[
        ('podwozie', B.b_podwozie), ('nadwozie', B.b_nadwozie), ('glowa', C.glowa), ('wysiegnik', B.b_wysiegnik), ('ramie', B.b_ramie), ('chwytak', B.b_chwytak), ('szczeka1', B.b_szczeka), ('szczeka2', 'szczeka1'), ('ladunek', B.b_ladunek), ('wysS', B.b_wysS), ('wysT', B.b_wysT), ('ramS', B.b_ramS), ('ramT', B.b_ramT),
        *[(f'{n}{i}{k}L', f if i == 1 else f'{n}1{k}L') for n, k, f in (('udo', '', B.b_udo), ('golen', '', B.b_golen), ('stopa', '', B.b_stopa), ('bio', 'S', B.b_bioS), ('bio', 'T', B.b_bioT), ('kol', 'S', B.b_kolS), ('kol', 'T', B.b_kolT)) for i in (1, 2)]]),
    'przemyslowy': wspolne(zestaw='roboty', lody=(1, 2), numer=19, tytul='Przemysłowy', pola=dict(cien=_cien(['ladunek', .03, 0, -1.13, .96, .98, 1.57], .86, ('udo*', (0, 0, 0), 'golen*', (0, 0, 0), .40), ('golen*', (0, 0, -.1), 'stopa*', (0, 0, 0), .36), ('stopa*', (-.52, 0, -.34), 'czub*', (.30, 0, -.06), .33),
        ('tulow', (-.65, 0, .75), 'tulow', (.30, 0, .85), 1.0), ('tulow', (0, 0, 1.3), 'glowa', (0, 0, .25), .95), ('ramie*', (0, 0, 0), 'przed*', (0, 0, 0), .30), ('przed*', (0, 0, 0), 'dlon*', (0, 0, -.45), .27), ('trawersa', (0, 0, 0), 'trawersa', (0, 1.45, 0), .29), ('trawersa', (-.18, 1.30, -.35), 'trawersa', (.02, 1.30, -1.24), .21)), progi=[900, 90, 1.6], gladko=.9, skala=3.0, zuzycie=3, lampa=[1.2, 0, 5.8, 2.0], brudne=dict(trawersa=1.8, dlon=1.7, przed=1.55, kciuk=1.7, ladunek=1.8, ramie=1.2, stopa=1.5, czub=1.6, golen=1.3, tulow=1.1, glowa=.5)), pudlo=[[-1.8, -2.65, 0], [3.4, 2.65, 7.0]], W=P.W, spoczynek=RUCH.spoczynek_przemyslowego, ruchy=RUCH.ruchy_przemyslowego, kosci=[
        ('miednica', P.p_miednica), ('brzuch', P.p_brzuch), ('tulow', P.p_tulow), ('glowa', C.glowa), ('udoL', P.p_udo), ('golenL', P.p_golen), ('stopaL', P.p_stopa), ('czubL', P.p_czub), ('ramieL', P.p_ramie), ('przedL', P.p_przed), ('dlonL', P.p_dlon), ('trawersa', P.p_trawersa), ('kciukL', P.p_kciuk),
        ('kolanoSL', P.p_kolanoS), ('kolanoTL', P.p_kolanoT), ('kostkaSL', P.p_kostkaS), ('kostkaTL', P.p_kostkaT), ('lokiecSL', P.p_lokiecS), ('lokiecTL', P.p_lokiecT), ('ladunek', P.p_ladunek)])
}


# OSOBNY ŁADUNEK: to samo, co mech trzyma w rękach, stoi na ziemi, zanim go weźmie i gdy go odłoży. Plamy brudu i odprysków zależą od numeru kości, skali i zużycia, więc model
# powtarza je po mechu (puste kości przed właściwą), a agent daje mu to samo ziarno. Wtedy w połowie ruchu 5 i 6 podmiany nie widać.
def _pusta(K): pass


def _ladunek(mech, kosc, numer, tytul, dol, pudlo, **zm):
    """`dol`: początek bryły nad ziemią, gdy ładunek stoi. Punkt modelu leży pod jego środkiem."""
    M = MECHY[mech]; naz = [k for k, _ in M['kosci']]; ile = naz.index(kosc); pola = {k: M['pola'][k] for k in ('gladko', 'skala', 'zuzycie')}; brud = M['pola']['brudne'].get(kosc, 1); poza = lambda W: {**{f'pusta{i}': (np.zeros(3), np.eye(3), 1) for i in range(ile)}, kosc: (np.array([0, 0, dol], float), np.eye(3), 1)}
    return dict(zestaw=M['zestaw'], lody=(1, 2), numer=numer, tytul=tytul, kategoria='ladunek', rodzaj='ladunek', pola=dict(progi=[900, 60, 1.6], **pola, brudne={kosc: brud}, kabina=[.98, .98, .98, 0], **zm), pudlo=pudlo, W=dict(krok=1, krokZ=1), spoczynek=poza, ruchy=lambda W: [('stoi', 2, 1.0, 0, lambda t: poza(W))],
                kosci=[*[(f'pusta{i}', _pusta) for i in range(ile)], (kosc, dict(M['kosci'])[kosc])])


MECHY.update({
    'paleta': _ladunek('ladowacz', 'ladunek', 22, 'Paleta ze skrzyniami', 0, [[-.70, -1.04, 0], [.70, 1.04, 1.39]]), 'kadz': _ladunek('przemyslowy', 'ladunek', 23, 'Kadź', RUCH.CZOPY, [[-.93, -1.65, 0], [.99, 1.65, 1.57]], szerCienia=.98),
    'kontener': _ladunek('dzwigowy', 'kontener', 24, 'Kontener', 2.59, [[-3.07, -1.24, 0], [3.09, 1.24, 2.62]], cien=dict(pudlo=['kontener', 0, 0, -2.59, 3.03, 1.22, 2.59], kapsuly=[], stopy=[]))
})


# Kadłuby do wyboru (zestaw `skorupy`, `pakuj.mjs --zestaw skorupy`): te same nogi i narzędzia co w maszynie `baza`, bez głowy. Dźwigowy jest już wybrany (B zwykły, A poszerzony), Budowlany czeka
def _skorupa(baza, kosc, f, **zm):
    M = MECHY[baza]; return {**M, 'zestaw': 'skorupy', 'baza': baza, 'kosci': [(k, f if k == kosc else g) for k, g in M['kosci'] if k != 'glowa'], **zm}


MECHY.update({
        'budowlanyA': _skorupa('budowlany', 'nadwozie', SK.b_nadwozieA, tytul='Budowlany A'), 'budowlanyB': _skorupa('budowlany', 'nadwozie', SK.b_nadwozieB, tytul='Budowlany B', W=SK.W_B)
})

# DŹWIGOWY SZEROKI, wersja ulepszona na dwa kontenery (użytkownik 28.12: „na podwojny kontener - poszerzyc go zeby byl zupgradowanym dzwigowym”). Na razie bryła w zestawie `skorupy`; nogi, chwytnica
# i kontener to kości zwykłego Dźwigowego, więc biorą się z jego pamięci
MECHY['dzwigowyDuzy'] = {**{k: v for k, v in MECHY['dzwigowy'].items() if k != 'lody'}, 'zestaw': 'skorupy', 'baza': 'dzwigowy', 'numer': 28, 'tytul': 'Dźwigowy szeroki', 'W': D2.W, 'pudlo': [[-3.9, -4.65, 0], [3.9, 4.65, 7.0]], 'spoczynek': RUCH.spoczynek_szerokiego, 'ruchy': RUCH.ruchy_szerokiego,
    'pola': {**{k: v for k, v in MECHY['dzwigowy']['pola'].items() if k not in ('cien', 'widac')}, 'brudne': dict(chwytnica1=1.6, chwytnica2=1.6, stopa=1.5, golen=1.2, kontener1=1.1, kontener2=1.1)},
    'kosci': [('korpus', D2.w_korpus), ('chwytnica1', D.d_chwytnica), ('chwytnica2', 'chwytnica1'), ('kontener1', D.d_kontener), ('kontener2', 'kontener1'), *[(k, g) for k, g in MECHY['dzwigowy']['kosci'] if k[:3] in ('udo', 'gol', 'sto', 'bio', 'kol')]]}

# KONTENER ROZKŁADANY: rama i bok (lewy; prawy to ten sam model obrócony o 180°), każdy bok ma własną fazę. Cień: krótkie ściany, długa ściana i dach z kapsuł, które jadą razem z kośćmi
_kont = lambda numer, tytul, kosci, spocz, ruchy, pudlo, zestaw='roboty', **pola: dict(zestaw=zestaw, lody=(1, 2), numer=numer, tytul=tytul, kategoria='ladunek', rodzaj='ladunek', W=dict(krok=1, krokZ=1), spoczynek=spocz, ruchy=ruchy, pudlo=pudlo, pola=dict(progi=[900, 60, 1.6], gladko=.9, skala=2.8, zuzycie=1, brudne={}, **pola), kosci=kosci)
MECHY['kontenerRama'] = _kont(26, 'Kontener: rama', [('rama', KO.k_rama)], lambda W: {k: (*v, 1) for k, v in KO.poza_ramy(0).items()}, lambda W: [('stoi', 2, 1.0, 0, KO.poza_ramy)], [[-3.06, -1.24, 0], [3.10, 1.24, 2.62]],
    cien=dict(pudlo=['rama', 0, 0, 0, 3.03, 1.22, .17], stopy=[], kapsuly=[['rama', s * 2.96, -.98, h, 'rama', s * 2.96, .98, h, .26] for s in (-1, 1) for h in (.28, .78, 1.28, 1.78, 2.30)]))
MECHY['kontenerBok'] = _kont(27, 'Kontener: bok', [('sciana', KO.k_sciana), ('dach', KO.k_dach)], KO.spoczynek_boku, KO.ruchy_boku, [[-2.95, -.02, 0], [2.95, 3.68, 3.90]],
    cien=dict(pudlo=None, stopy=[], kapsuly=[*[['sciana', -2.64, 0, h, 'sciana', 2.64, 0, h, .27] for h in (.25, .72, 1.19, 1.66, 2.13)], *[['dach', -2.60, y, -.04, 'dach', 2.60, y, -.04, .27] for y in (-.28, -.62, -.94)]]))
MECHY['wyposazenie'] = _kont(29, 'Wyposażenie domu', [('stojaki', KO.k_stojaki), *[(n, dict(okna=KO.k_okna, balustrady=KO.k_balustrady, pompa=KO.k_pompa, szafa=KO.k_szafa)[n[:-1]] if n.endswith('1') else n[:-1] + '1') for n, _, _ in KO.GRUPY]],
    lambda W: {k: (*v[:2], 1) for k, v in KO.poza_wyposazenia(0).items()}, lambda W: [('wydaje', 17, 16.0, 2, KO.poza_wyposazenia)], [[-2.9, -1.1, 0], [2.9, 1.1, 2.1]], zestaw='zapas', grupy=[[n, KO.RODZAJE[n[:-1]][1], x, y, KO.PODL + KO.RODZAJE[n[:-1]][0][2] / 2, *KO.RODZAJE[n[:-1]][0]] for n, x, y in KO.GRUPY])
