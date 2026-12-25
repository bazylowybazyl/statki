# SPIS CZĘŚCI TORU LEWEJ STRONY: id z umowy → (funkcja, opis). Funkcja oddaje narożniki albo słownik warstw {bryla, fala, ekran-…}.
import json
import miary_lewa as M

CZESCI = {}
# odmiana z `stawiaj(id, s, odmiana, …)` układu → część zestawu; id, którego tu nie ma, jest nazwą części
ODMIANY = {
    'portal-zjazdu': ['portal-stromy', 'portal-dlugi'], 'rura-kolejki': ['rura-kolejki', 'rura-kolejki-wrota'], 'rura-b': ['rura-b', 'rura-b-przejscie'], 'rura-port': ['rura-port', 'rura-port-grodz', 'rura-port-szafy'], 'komora-wylot': ['komora-wylot-niska', 'komora-wylot-wysoka'],
    'szyny-rampa': ['szyny-rampa-gieta'], 'szyny-zejscie': ['szyny-poklad-calosc'], 'lacznica-szyna': ['szyna-kolejki-calosc'],
}
def czesc(id_, f, rodzaj, dlugosc, **k): CZESCI[id_] = (f, dict(rodzaj=rodzaj, dlugosc=dlugosc, **k))


import wykopy                                                                # noqa: E402
for _p in (M.STROMY, M.DLUGI): czesc(f'wykop-{_p.nazwa}', lambda p=_p: wykopy.wykop(p), 'wykop', _p.wykop[1] - _p.wykop[0])

import szyny_lewa as S                                                       # noqa: E402
import szyny as _sz                                                          # noqa: E402
_od, _tu = _sz.L / _sz.CEWKI_ODKRYTE, _sz.L / _sz.CEWKI_TUNEL
czesc('szyny-poklad', S.techniczne(S.poklad), 'szyny', _sz.DL_ODCINKA, podzialka=_od); czesc('szyny-poklad-calosc', S.techniczne(S.poklad_calosc), 'szyny', _sz.L, podzialka=_od)
czesc('szyny-rampa-wysoka', S.techniczne(S.rampa_wysoka), 'szyny', _sz.DL_ODCINKA, podzialka=_od); czesc('szyny-rampa-gieta', S.techniczne(S.rampa_gieta), 'szyny', _sz.DL_ODCINKA, podzialka=_tu)
czesc('szyna-kolejki', S.techniczne(S.kolejka), 'szyny', _sz.DL_ODCINKA, podzialka=_od); czesc('szyna-kolejki-calosc', S.techniczne(S.kolejka_calosc), 'szyny', _sz.L, podzialka=_od); czesc('szyny-tunel-tn', S.techniczne(S.tunel_tn), 'szyny', _sz.L, podzialka=_tu)


import portal as P                                                           # noqa: E402
for _p in (M.STROMY, M.DLUGI): czesc(f'portal-{_p.nazwa}', lambda p=_p: P.portal(p), 'portal', M.DL_PORTALU)


import rury as U                                                             # noqa: E402
def _rura(f, odm): return lambda: {'bryla': f(), **{f'poziom{p}': U.mala_daleka(p) if odm == 'mala' else U.daleka(p, odm) for p in (1, 2)}}
for _n, _f, _o in (('rura-a', U.rura_a, 'a'), ('rura-b', U.rura_b, 'b'), ('rura-b-przejscie', lambda: U.rura_b(True), 'b'), ('rura-port', U.rura_port, 'port'), ('rura-port-grodz', lambda: U.rura_port(1), 'port'), ('rura-port-szafy', lambda: U.rura_port(2), 'port'), ('rura-arkada', U.rura_arkada, 'b'), ('rura-kolejki', U.rura_kolejki, 'mala'), ('rura-kolejki-wrota', lambda: U.rura_kolejki(True), 'mala')): czesc(_n, _rura(_f, _o), 'rura', 946.0, okres=946.0)


import windy as W_                                                           # noqa: E402
import wykop_kolejki as WK                                                   # noqa: E402
czesc('winda-gracza', W_.gracza, 'winda', 1940.0); czesc('winda-gracza-pomost', S.techniczne(W_.gracza_pomost), 'winda', 1940.0, podzialka=1940 / W_.G_CEWEK); czesc('winda-gracza-klapa', W_.gracza_klapa, 'winda', 1940.0)
czesc('winda-statkow', W_.statkow, 'winda', 660.0); czesc('winda-statkow-pomost', S.techniczne(W_.statkow_pomost), 'winda', 660.0, podzialka=660 / 26); czesc('winda-statkow-klapa', W_.statkow_klapa, 'winda', 660.0)
czesc('wykop-kolejki', WK.wykop, 'wykop', M.KOLEJKI.wykop[1] - M.KOLEJKI.wykop[0])


import tunel_tn as TT                                                        # noqa: E402
for _n, _f in TT.ODMIANY.items(): czesc('tunel-tn-' + _n, _f, 'tunel', _sz.L, okres=_sz.L)
czesc('tunel-tn-pomost', TT.pomost, 'tunel', 1800.0)


import styk_nawy as SN                                                       # noqa: E402
czesc('tunel-tn-zamkniecie', SN.zamkniecie, 'tunel', 18.0)
for _n, _y in SN.TARASY.items(): czesc('dodatek-taras-' + _n, lambda y=_y: SN.taras(*y), 'dodatek', _sz.L)      # bez własnego wpisu w zestawie: dokłada je `bezOkien`


import komory as KO                                                          # noqa: E402
for _w, _n in ((0, 'niska'), (1, 'wysoka')):
    for _b in (0, 1): czesc(f'komora-{_n}-{"ab"[_b]}', lambda w=_w, b=_b: KO.komora(w, b), 'komora', _sz.L, okres=_sz.L)
czesc('komora-czolo-niskie', lambda: KO.czolo_zachodnie(0), 'komora', 40.0); czesc('komora-czolo-wysokie', lambda: KO.czolo_zachodnie(1), 'komora', 40.0)
czesc('komora-wylot-niska', lambda: KO.wylot(0), 'komora', 40.0); czesc('komora-wylot-wysoka', lambda: KO.wylot(1), 'komora', 40.0)
czesc('podpora-szyny', KO.podpora, 'podpora', 300.0); czesc('podpora-kolejki', lambda: KO.podpora(True), 'podpora', 220.0); czesc('wrota-kolejki', KO.wrota_kolejki, 'komora', 200.0)


import przerobki as PR                                                       # noqa: E402
czesc('tunel-tn-klapa', PR.tunel_klapa, 'tunel', _sz.L, okres=_sz.L); czesc('klapa-kolejki', PR.klapa_kolejki, 'winda', 2 * PR.KL_X); czesc('szyb-boczny', PR.szyb_boczny, 'komora', _sz.L); czesc('szyb-boczny-koniec', PR.szyb_koniec, 'komora', 120.0); czesc('iglica-ramie', PR.ramie, 'podpora', 700.0)


# ── Części, które robi wspólny eksport trasy z podmienionymi funkcjami ──
PRZERABIANE = range(176, 187)                        # przęsła zejścia z nowymi podporami


def z_trasy(E, chce):
    """Zejście, środek Bramy i platformy w zwykłym kierunku; zapisuje je `eksport_gry.zapisz`. → dane do opisu."""
    import tunel_tn as T
    wyn = {}; zapisz = E.zapisz
    if chce('platforma'):
        import platformy, statki
        for n in ('aquila', 'pancernik'):
            k = statki.kadlub(n, platformy.UCHWYT[n]); o = platformy.platforma(n, 1); q = platformy.MIARY[n]; ws = E.warstwy_z([o], False); p = ws['bryla'][0]
            zapisz(f'platforma-{n}', ws, modul='platformy', odmiana=n, kierunek=1, rodzaj='platforma', dlugosc=float(p[:, 0].max() - p[:, 0].min()), polowa=(q['przod'] - q['tyl']) / 2, lewa=True)
    if chce('zejscie'):
        import zejscie_estakada as ZE, zejscie_plan as ZP
        E.baza.KRAWEDZ_CZOLA = 'A'; stare = ZE.widelki, ZP.H_SIERPU; ZE.widelki, ZP.H_SIERPU = PR.widelki_rozstawione, 1600.0; PR.RAMIONA.clear(); E.TYLKO = ['zejscie']; nowe = {f'zejscie-{"sierpy" if n == 176 else "widelki"}-{n}' for n in PRZERABIANE}
        def zapis(id_, ws, **o):
            if id_ in nowe: zapisz(id_ + '-tn', ws, **{**o, 'odmiana': id_[8:] + '-tn', 'lewa': True})
        E.zapisz = zapis; opis = dict(przesla={}); E.zejscie_gry(opis); E.zapisz = zapisz; ZE.widelki, ZP.H_SIERPU = stare
        zm = lambda i: i + '-tn' if i in nowe else i
        wyn['zejscie'] = {str(n): [zm(i) for i in opis['przesla'][str(n)]] for n in PRZERABIANE}; wyn['wysokosciZejscia'] = {str(n): {zm(i): z for i, z in opis['wysokosci'].get(str(n), {}).items()} for n in PRZERABIANE if str(n) in opis['wysokosci']}; wyn['ramiona'] = [r for r in PR.RAMIONA if r[0] in PRZERABIANE]
    if chce('brama'):
        import sys
        for m in [m for m in sys.modules if m.startswith('czolo_brama')]: del sys.modules[m]
        E.baza.BRAMA_TUNEL = T.pelny_obrys() + (0.0, E.baza.Z_TUNELU); E.baza.KRAWEDZ_CZOLA = 'A'; E.TYLKO = ['brama']; wy = E.WY; E.WY = wy / 'brama'; E.zapisz = zapisz; E.czola(dict()); E.WY = wy
    E.TYLKO = []; return wyn


# ── Co stoi przy torze głównym pod miastem A (numer przęsła → części); zapisuje się w tor21.json jako `lewa.przesla` ──
KOMORY = [(23, 29), (47, 52), (72, 77), (93, 98), (111, 116), (136, 141)]      # z umowy, punkt 5.2: tam hale stawia układ, tu są same szyny
RYTM = ('rozdzielnia', 'serwis', 'przejscie', 'peron', 'serwis', 'rozdzielnia', 'przejscie', 'serwis', 'peron', 'rozdzielnia', 'przejscie')      # jedenaście przęseł, dwa takie same nigdy obok siebie
# peron techniczny: tylko tam, gdzie szyna ze zjazdu jest już na osi (koniec przejścia w bok z punktu 5.2 umowy) i nie bliżej niż sześć przęseł przed komorą i 23 km za portalem
# zjazdu, bo z wykopu widać naraz komorę, rurę i tunel z obu jej stron (budżet rysunków w `tor21ObrazSieci`); miejscami przerwa
WOLNE = [(60, 66), (84, 87), (123, 130), (148, 152), (154, 156)]


def otoczenie_toru():
    wyn, i, prz = {}, 0, None; na_osi = lambda n: any(a <= n <= b for a, b in WOLNE) and n % 7 != 5
    for n in range(23, 160):
        if any(a <= n <= b for a, b in KOMORY): wyn[str(n)] = ['szyny-tunel-tn']; prz = None; continue
        if n == 153: wyn[str(n)] = ['szyny-tunel-tn', 'tunel-tn-klapa']; prz = 'peron'; continue
        while RYTM[i % len(RYTM)] == prz or n == 152 and RYTM[i % len(RYTM)] == 'peron': i += 1
        prz = RYTM[i % len(RYTM)]; i += 1; wyn[str(n)] = ['szyny-tunel-tn', 'tunel-tn-' + prz] + (['tunel-tn-pomost'] if na_osi(n) else []) + (['szyb-boczny'] if n >= 157 else [])
    return wyn


# rzeczy poza środkiem przęsła: [część, przęsło, x od jego środka]; `podpory` — pylony pod szynami schodzącymi przez komorę: gra rozciąga trzon jak w `rampa-podpora`
DODATKI = [['tunel-tn-zamkniecie', 22, 946.0], ['szyb-boczny-koniec', 157, -946.0]]
PODPORY = {'podpora-szyny': dict(wysokosc=1000, trzon=[60, 740], spod=M.SPOD_TUNELU, pierwsza=473, co=946, najnizsza=130, walek=KO.WALEK), 'podpora-kolejki': dict(wysokosc=1000, trzon=[60, 740], spod=386, pierwsza=473, co=946, najnizsza=130, walek=KO.WALEK)}
ZAMIANY = {'brama-srodek': 'brama-srodek-otwarta', 'tunel-akwedukt-nawa': 'tunel-tn-nawa', 'tunel-akwedukt-przy-rampie': 'tunel-tn-przy-rampie', 'tunel-akwedukt-boczne': 'tunel-tn-boczne'}


def zapisz_opis(plik, dodatek=None):
    plik.parent.mkdir(parents=True, exist_ok=True)
    stare = json.loads(plik.read_text(encoding='utf-8')) if plik.exists() else {}      # eksport wybranych części nie gubi reszty opisu
    profile = {p.nazwa: dict(z0=p.z0, m=p.m, L1=p.L1, L2=p.L2, wykop=list(p.wykop)) for p in M.PROFILE.values()}
    opis = dict(miary=dict(profile=profile, portal=M.DL_PORTALU, spod=dict(poklad=M.SPOD_POKLADU, tunel=M.SPOD_TUNELU, kolejka=386.0)), odmiany=ODMIANY, zamiany=ZAMIANY, przesla=otoczenie_toru(), dodatki=DODATKI, podpory=PODPORY, ruch={**W_.RUCH, **PR.RUCH}, **{**{k: stare[k] for k in ('zejscie', 'wysokosciZejscia', 'ramiona') if k in stare}, **(dodatek or {})})
    plik.write_text(json.dumps(opis, ensure_ascii=False, indent=1), encoding='utf-8')
