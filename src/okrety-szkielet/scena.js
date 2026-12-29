// Demo „okręt na szkielecie z płytami” — SCENA FIZYKI (moduł czysty: bez three i DOM; ta sama w stronie i w Node).
//
// Dane modelu (szkielet z / bez stężeń, masy, mocowania, partie i trafienia z GLB płyt, mapa wysokości, próbki styku,
// bryła z mapy) budują się raz na model (`daneModelu`, rejestr `modele.js`). `ScenaSzkieletu` trzyma:
//  - KUKŁY — okręty na szkielecie z płytami w rzędzie (Bellator, frachtowiec, Iron Skull — te, których dane są);
//  - GRACZA — okręt na szkielecie (Atlas) z lotem jak w grze (`krokLotu` z dema/miasto-lot/lot.js, napęd z tabeli gry
//    dla klasy kadłuba): lot pisze prędkość i obrót ciała silnika, styk i zgniot robi fizyka;
//  - TARAN-BRYŁĘ — sztywny Bellator z 12 pudeł o masie Atlasa (`fizyka/taran.js`, styk `fizyka/styk.js`) w pierwszą
//    kukłę (przyciski 150 / 300 / 600; wariant porównawczy).
// Każda para okrętów ma styk powierzchni o bryłę (`fizyka/stykOkretow.js`, symetryczny, oba się gniotą).
// Krok 60 Hz. Strona dokłada obraz: iskry ze zdarzeń kroku, pozy z `stan.poza` każdego okrętu.
import { szkieletZJson, masyWezlow, stopnieWezlow, oznaczStezeniaObiektow } from './fizyka/szkielet.js';
import { ModelSilnik, konfiguracjaGry } from './fizyka/silnik.js';
import { mapaWysokosci, polePowierzchni, probkiPowierzchni, punktyStyku } from './fizyka/pole.js';
import { StykSzkieletu, PRAWO_BELLATORA } from './fizyka/styk.js';
import { objetoscZMapy } from './fizyka/stykOkretow.js';
import { zbierzStykiOkretow } from './fizyka/zdarzeniaStyku.js';
import { Taran, pudlaZModelu } from './fizyka/taran.js';
import { mocowaniaZJson, macierzNaKwat } from './plyty/mocowania.js';
import { StanPlyt } from './plyty/plyty.js';
import { BRONIE, promienWObiekty, pudlaObiektow, strzal } from './plyty/bron.js';
import { BrylyOkretow } from './plyty/lotOdlamkow.js';
import { promienWBelki, belkiStrzalu } from './plyty/bronBelki.js';
import { partieZGlb, trojkatyGlb } from './obraz/glb.js';
import { ukladSceny, twardoscModelu, stabilizatorModelu, masaGryModelu, oczkoModelu, MODELE_SZKIELETU } from './modele.js';
import { K } from './fizyka/szkielet.js';
import { DrganiaKadluba } from './fizyka/drgania.js';
import { rzadszyJson, przepnijPlyty } from './fizyka/rzadsza.js';
import { utworzLot, krokLotu, wejscieLotu, PION, postawaLotu, pedOdlotu } from './lot.js';
import { STAN_TARCZY, POSTAWA_TARCZ } from './tarcze/tarcza.js';
import { Lamanie, kraterBroni } from './walka/lamanie.js';
import { createDriveTransmission } from '../game/flight/driveTransmission.js';
// świat okrętów w biegu (dodaj / usuń, pary z siatki) i walka (wieże, pociski) — logika w osobnych plikach, tu wywołania
import { resetSwiata, aktualizujPary, dodajOkret, usunOkret, odepnijOkret } from './swiat/swiatOkretow.js';
import { Walka, KLASA_BRONI_TESTOWEJ } from './walka/walka.js';
// AGENT (krok 2 — napęd, 2026-12-13): automat napędu gracza (warp, hipercruise, TRAVEL TO) — `naped/`; tworzy go worker
import { krokNapedu, zastosujKinematyke, utworzNapedSceny } from './naped/wpiecie.js';
import { obrotHipera } from './naped/hiperReczny.js';
import { krokToru, obrotToru, zdejmijTor } from './naped/tor.js';
import { krokDoku, pracujWDoku, zdejmijDok } from './dok/dok.js';
import { nowyZbiornik, zuzywajPaliwo } from './dok/paliwo.js';
import { nalozUzbrojenie, spisUzbrojenia } from './dok/uzbrojenie.js';
import { przygotujLot, sterPionowy, zastosujLot, resetLotu } from './lotPlanetarny.js';
import { nowyHoryzont, zerujHoryzont, krokHoryzontu, trzymajKierunek } from './horyzont.js';
import { zerujPoziom, krokPoziomu } from './poziom.js';
import { manewryWPowietrzu } from './oporPowietrza.js';
import { PREDKOSC_STOCZNI, limitStoczni, trzymajLimit } from './ring/predkoscStoczni.js';
import { oddajStery } from './aerodynamika.js';
import { krokRewersu } from './ciagWsteczny.js';
import { sterujKadlubem, obrocKadlub, wyrownajKadlub, alfaWzdluz } from './obrotKadluba.js';
import { utworzMoment, liczMoment } from './momentDysz.js';
import { krokWraku, krokWbity, krokPlytWraku, osrodekStrefy, zacznijSpadek } from './wrakPlanety.js';
import { Spadanie } from './spadanie.js';
import { createShipPower, powerAllowsEngines, shipPowerOn } from '../game/shipPower.js';
import { createEngineIgnition, engineRunning } from '../game/engineIgnition.js';
import { krokZasilania, ciagSilnika } from './naped/zasilanie.js';
// AGENT (krok 5 — AI): pilot i mózg NPC (`ai/`) — strony okrętów, decyzje 10 Hz, stery modelu lotu; lustro trzyma stan z migawki
import { AiSceny } from './ai/ai.js';
// AGENT (wnętrzności, 2026-12-14): rdzeń reaktora, ciąg z żywych silników, śmierć okrętu (zdarzenia dla obrazu) — `wnetrznosci/`
import { Wnetrznosci } from './wnetrznosci/wnetrznosci.js';
import { modulyZJson } from './wnetrznosci/moduly.js';
// AGENT (bomby, 2026-12-15): bomba atomowa i plazmowa z dema miasta (klawisze 5 / 6 gry) — `walka/bomby.js`
import { Bomby } from './walka/bomby.js';
import { Superbronie } from './walka/superbronie.js';
import { bateriaOsiowa } from './walka/deimos.js';
import { superlaserOkretu } from './walka/superlaser.js';
// AGENT (myśliwce, 2026-12-15): eskadry maszyn (mózg i pilot ze starej gry, start z wyrzutni, broń przez pulę walki) — `mysliwce/`
import { Mysliwce } from './mysliwce/mysliwce.js';
import { PowrotyFal } from './plyty/powrotFali.js';

import { DT, prng } from './stale.js';
export { DT, prng };
export const MASS_PER_AREA = 1.19;            // HULL_BODY_CONFIG.massPerArea gry
/** Gęstość masy z objętości: 1,19 na j² pola przy średniej wysokości Bellatora (64 j.) — Bellator ma dawną masę. */
export const GESTOSC = MASS_PER_AREA / 64;
export const MASA_TARANU = 800000;            // Atlas w silniku gry
/** Lot 3D (12-09, „fizyka 3d sterowanie 3d. Góra dół”): granica wysokości NPC od poziomu walki [j.] (`poziom.js`; gracz nie ma żadnej),
 *  regulacja pochylenia i przechyłu kadłuba gracza [1/s],
 *  wygaszanie obrotu kukieł [1/s] (łagodne — wrak nie kręci się wiecznie, ale kołysze się w 3D). */
export const LOT_3D = Object.freeze({ granicaZ: 1000, poziomuj: 2.5, gasnieObrotu: 0.25 });
/** Powrót na poziom ringu i planet (Home). Bliżej niż `dysze` [j.] prowadzą dysze pionowe, dalej podróż (`punktPowrotu`): hamowanie dyszami pionu z zapasem [j/s²] (pełne — `PION.trzymaj`), tempo przy samej
 *  płaszczyźnie k · odległość [1/s], koniec — odległość i pion poniżej tylu [j., j/s] przy wyrównanym kadłubie. */
export const POWROT_PLASZCZYZNY = Object.freeze({ hamowanie: 165, k: 1.2, koniec: 0.5, dysze: 3000 });
/** Poligon (12-09, „statki lubią wylecieć poza kadr”): kukła po `ciszaS` s bez styku i trafień łagodnie wyhamowuje
 *  ruch postępowy (`gasnieRuchu` [1/s]) — wrak zostaje w zasięgu. W styku i zaraz po nim — pełna fizyka (pęd zachowany). */
export const POLIGON = Object.freeze({ ciszaS: 2, gasnieRuchu: 0.5 });
/**
 * STABILIZATORY działającej kukły (12-09, użytkownik: „działający statek musi stawiać opór… wraki niech będą takie
 * bezwładne jak teraz”): co krok silniki hamują ruch i obrót ciała głównego z osiągami kadłuba z tabeli lotu gry
 * (`createDriveTransmission({ hullClass })`): wzdłuż kadłuba `decel` (ruch naprzód) / `accel` (wstecz), w bok
 * `strafeAccel`, w pionie `PION.trzymaj` (trzymanie wysokości modelu lotu), obrót `turnAccel` [°/s²] we wszystkich osiach
 * + powrót do poziomu (`poziomuj`, jak model lotu gracza). Siła większa niż ciąg i tak przesuwa okręt.
 * WRAK (sam, gdy rozbity: ciało główne ma < `wrakWezly` węzłów z początku albo zerwano ≥ `wrakGlowne` belek głównych;
 * albo ręcznie — tryb kukieł „wraki”): bez stabilizatorów, z dotychczasowym łagodnym wygaszaniem poligonu.
 */
export const STABILIZATOR = Object.freeze({ poziomuj: 1.5, wrakWezly: 0.6, wrakGlowne: 0.5, oknoMocnych: 1 });
/**
 * SPRĘŻYSTOŚĆ (przełącznik „Sprężystość”, domyślnie wył.; 12-09 do oceny użytkownika): postacie drgań kadłuba
 * (`fizyka/drgania.js` — tylko obraz) pobudzane impulsami styku okręt ↔ okręt i restytucja zależna od prędkości
 * zbliżania: `eMala` do `vMala` [j/s], liniowo do `eDuza` przy `vDuza` (dawne prawo — 0,05 zawsze).
 */
export const SPREZYSTOSC = Object.freeze({ eMala: 0.5, vMala: 15, eDuza: 0.05, vDuza: 60 });
export function restytucjaSprezysta(v) {
  const S = SPREZYSTOSC;
  if (v <= S.vMala) return S.eMala;
  if (v >= S.vDuza) return S.eDuza;
  return S.eMala + (S.eDuza - S.eMala) * (v - S.vMala) / (S.vDuza - S.vMala);
}

// PRNG mulberry32 i krok DT — `stale.js` (wspólne z obrazem).

// Ten sam układ P0 co mocowania. W obu profilach obiekty zachowują kolejność.
function oprawyZJson(lista, indeks, com, uklad) {
  if (!lista?.length) return null;
  const n = lista.length, obiekt = new Int32Array(n);
  const punkt = new Float32Array(3 * n), kierunek = new Float32Array(3 * n);
  const s = uklad?.s || 1, przesuniecie = [uklad?.dx || 0, uklad?.dy || 0, 0];
  for (let i = 0; i < n; i++) {
    const l = lista[i], o = indeks.get(l.obiekt);
    if (o === undefined) throw new Error(`Nieznany obiekt oprawy: ${l.obiekt}`);
    obiekt[i] = o;
    const dl = Math.hypot(...l.kierunek);
    if (!(dl > 0)) throw new Error(`Brak kierunku oprawy: ${l.obiekt}`);
    for (let j = 0; j < 3; j++) {
      punkt[3 * i + j] = s * l.punkt[j] + przesuniecie[j] - com[j];
      kierunek[3 * i + j] = l.kierunek[j] / dl;
    }
  }
  return { n, obiekt, punkt, kierunek };
}

/**
 * Dane jednego modelu. sj — szkielet-fizyka.json, pj — plyty.json, glbPlyt — `parsujGlb` GLB płyt, uklad — skala
 * i przesunięcie do skali gry (rejestr). Czyta tylko wspólną część formatu (Bellator / Atlas / frachtowiec).
 */
export function daneModelu(sj, pj, glbPlyt, { uklad = null, klucz = '', nazwa = '', rzadki = null } = {}) {
  const szS = szkieletZJson(sj, { stezenia: true, uklad }), szB = szkieletZJson(sj, { stezenia: false, uklad });
  const m1 = masyWezlow(szS, 1);
  const com = [0, 0, 0];
  { let s = 0; for (let i = 0; i < szS.n; i++) { for (let q = 0; q < 3; q++) com[q] += szS.pos[i * 3 + q] * m1[i]; s += m1[i]; } for (let q = 0; q < 3; q++) com[q] /= s; }
  const M = mocowaniaZJson(pj, com, uklad);
  const indeks = new Map(pj.obiekty.map((o, i) => [o.nazwa, i]));
  const moduly = modulyZJson(pj.moduly, indeks, com, uklad);
  const oprawy = oprawyZJson(pj.oprawy, indeks, com, uklad);
  const glb = partieZGlb(glbPlyt, indeks, M, com, uklad);
  glb.trafienia.aabb = pudlaObiektow(glb.trafienia, M.n);
  const oczko = oczkoModelu(klucz);        // okręt dużo większy od reszty: rzadsza mapa, próbki i siatki styku
  const mapa = mapaWysokosci(glb.trafienia.pos, glb.trafienia.tri, 4 * oczko, { czesc: pj.obiekty, triStart: glb.trafienia.triStart });
  const pole = polePowierzchni(mapa);
  let objetosc = 0, zLo = Infinity, zHi = -Infinity;
  for (let c = 0; c < mapa.W * mapa.H; c++) if (Number.isFinite(mapa.top[c])) {
    objetosc += (mapa.top[c] - mapa.bot[c]) * mapa.cell * mapa.cell;
    if (mapa.bot[c] < zLo) zLo = mapa.bot[c]; if (mapa.top[c] > zHi) zHi = mapa.top[c];
  }
  // Przeniesienie tych samych dział między pokładami nie zmienia masy okrętu.
  // Eksport zachowuje objętość uzbrojonego modelu sprzed przestawienia wież.
  const masa = GESTOSC * (pj.objetoscDoMasy ?? objetosc);
  const twardosc = twardoscModelu(klucz);
  // promień (rama P0) i obrys mapy — kadr, cień, układ sceny
  let R = 0;
  for (let i = 0; i < szS.n; i++) R = Math.max(R, Math.hypot(szS.pos[i * 3] - com[0], szS.pos[i * 3 + 1] - com[1], szS.pos[i * 3 + 2] - com[2]));
  // rzadki — surowe pliki profilu „rzadki” z Blendera ({ sj, pj }); wariant liczony dopiero, gdy scena go wybierze
  const rzadkiZrodlo = rzadki && rzadki.sj && rzadki.pj ? { sj: rzadki.sj, pj: rzadki.pj } : null;
  return { klucz, nazwa, uklad, siatka: 'pelna', szkielet: 'pelny', rzadkiZrodlo, sj, pj, szS, szB, masyS: masyWezlow(szS, masa), masyB: masyWezlow(szB, masa), com, M, glb, oprawy, moduly, mapa, pole, masa,
    objetoscBryly: objetosc, twardosc, oczko,
    probki: probkiPowierzchni(mapa, { krokBok: 8 * oczko, krokPlyta: 14 * oczko }), objetosc: objetoscZMapy(mapa), promien: R,
    obrys: { x0: mapa.x0, x1: mapa.x0 + mapa.W * mapa.cell, y0: mapa.y0, y1: mapa.y0 + mapa.H * mapa.cell, z0: zLo, z1: zHi } };
}

/**
 * TARAN „WGRYZANIE” (12-10, decyzja sesji prowadzącej po próbach `.tmp/szkielet-opt/wgryz.mjs`): w gałęzi zgniotu styk
 * okrętów wyrównuje prędkości ze stałą czasową `tau` [s] (cel dogania dziób wykładniczo, jak w solverze 2D: ~0,5–0,6 s),
 * a granica zgniotu pary jest × `mnoznikGranicy` (przy masach z gry lekki cel nie dogania dziobu od razu). Materiał schodzi
 * z drogi jak dotąd: belki pękają z odkształcenia, płyty odpadają jako odłamki. Pchanie (dawne prawo) — `ustawZgniot('pchanie')`.
 */
export const PRAWO_WGRYZANIA = { tau: 0.33, mnoznikGranicy: 0.25 };

/**
 * ZDERZENIA „KRUCHE” (2026-12-21; uwaga użytkownika: „silnik fizyczny sprawia, że duże statki są sztywne i ciężko je zepsuć.
 * Bardzo fajnie niszczy się Atlasem mniejsze statki, jednak samo niszczenie Atlasa lub Mars vs Atlas trochę kuleje” oraz
 * „jak spadam Atlasem, to powinienem się epicko roztrzaskać, a mam jakieś spowolnione, dziwne efekty”). Wariant sceny
 * `zderzenia`: 'sztywne' (dawne prawo — domyślnie w Node: testy, dema) | 'kruche' (gra, przełącznik „Zderzenia dużych
 * okrętów”). Pomiar przyczyn i prób: `docs/nowa-gra/ZDERZENIA-duzych-okretow-2026-12-21.md`.
 * - `sufitBelek`: twardość okrętu mnoży granicę uplastycznienia i zerwania belek najwyżej tyle razy. Przy twardości 4
 *   (Atlas, supercapital Marsa) granica zerwania wychodziła 100–187% odkształcenia — belki ściskanej nie da się skrócić
 *   o więcej niż 100%, więc zgniot nie zrywał jej NIGDY (ani o drugi okręt, ani o grunt). Twardość dalej działa siłą:
 *   podział zgniotu pary (1 / pancerz²), granica zgniotu, HP belek i płyt od broni.
 * - `twardoscPary`: w styku okręt ↔ okręt pancerz obu stron dzielony przez max(1, słabszy z pary / tyle) — dwa superokręty
 *   gniotą się nawzajem jak dwa zwykłe pancerniki (inaczej granica sprężysta pary rosła × 4 i okręty odbijały się
 *   i wjeżdżały na siebie jak bryły sztywne). Para z okrętem słabszym niż `twardoscPary` — bez zmian (Atlas ↔ Bellator).
 * - grunt planety: reguły w `wrakPlanety.js` (`ROZBICIE_KRUCHE`) i `wnetrznosci.js` (`uderzenieWGrunt`).
 */
export const ZDERZENIA_KRUCHE = Object.freeze({ sufitBelek: 1.25, twardoscPary: 1 });

/** Warianty gęstości szkieletu: promień gron [j. gry] (pełna — dane z Blendera bez zmian). */
export const SIATKI = Object.freeze({ pelna: 0, srednia: 30, rzadka: 40 });

/**
 * Wariant siatki modelu: szkielet z gron (`fizyka/rzadsza.js`), mocowania przepięte; GLB, mapa, próbki, bryła i rama P0
 * (com) wspólne z pełną siatką — ten sam obraz płyt, ta sama powierzchnia styku.
 */
export function wariantSiatki(d, siatka) {
  const promien = SIATKI[siatka];
  if (!promien) return d;
  const us = d.uklad?.s || 1;
  const r = rzadszyJson(d.sj, promien / us);
  const pjR = przepnijPlyty(d.pj, r.mapa);
  const szS = szkieletZJson(r.sj, { stezenia: true, uklad: d.uklad }), szB = szkieletZJson(r.sj, { stezenia: false, uklad: d.uklad });
  return { ...d, siatka, sjWariantu: r.sj, pjWariantu: pjR, szS, szB, masyS: masyWezlow(szS, d.masa), masyB: masyWezlow(szB, d.masa),
    M: mocowaniaZJson(pjR, d.com, d.uklad), mapaWezlow: r.mapa };
}

/**
 * SZKIELET: PEŁNY / RZADKI Z BLENDERA (12-10). Pełny — `eksport/szkielet-fizyka.json` (krata modelu + stężenia Henneberga;
 * przełącznik siatki pełna / średnia / rzadka skleja jego węzły w demie). Rzadki — `eksport/rzadki/` (`rzadki.py`: wręgi co
 * ~42 j., podłużnice, krzyżulce tylko w płaszczyznach wręg; usztywnienie niosą płyty — stężenia z polem `obiekt`, w fizyce,
 * niewidoczne, zrywane z obiektem). Dane rzadkie idą bez sklejania. Okręt bez plików `rzadki/` zostaje przy pełnym.
 */
export const SZKIELETY = Object.freeze(['pelny', 'rzadki']);

/**
 * Wariant rzadki modelu: szkielet i mocowania z `eksport/rzadki/`; GLB, mapa, próbki, bryła, masa i rama P0 (com) wspólne
 * z pełnym — ten sam obraz płyt i ta sama powierzchnia styku (lista obiektów płyt w tej samej kolejności). Bez danych — d.
 */
export function wariantRzadki(d) {
  const r = d.rzadkiZrodlo;
  if (!r) return d;
  const szS = szkieletZJson(r.sj, { stezenia: true, uklad: d.uklad }), szB = szkieletZJson(r.sj, { stezenia: false, uklad: d.uklad });
  const M = mocowaniaZJson(r.pj, d.com, d.uklad);
  oznaczStezeniaObiektow(szS, M); oznaczStezeniaObiektow(szB, M);
  return { ...d, szkielet: 'rzadki', siatka: 'pelna', sjWariantu: r.sj, pjWariantu: r.pj, szS, szB, masyS: masyWezlow(szS, d.masa), masyB: masyWezlow(szB, d.masa), M };
}

/** Pudła taranu-bryły z GLB (Bellator LOD1). */
export function pudlaTaranu(glbTaran) {
  const triT = trojkatyGlb(glbTaran, { pomin: (n) => /^emisja/.test(n) });
  return pudlaZModelu(triT.pos, 12);
}

const _p = [0, 0, 0], _q = [0, 0, 0], _r = [0, 0, 0], _va = [0, 0, 0], _vb = [0, 0, 0];

/** Okręt na szkielecie: ciało silnika, punkty i styk, płyty, stan belek. */
// obraz belek odświeżany, gdy węzeł odciętej części odjechał od obrazu dalej niż √ tego [j.²] (`poKroku`)
const PROG_OBRAZU2 = 0.25 * 0.25;
export class OkretSzkieletu {
  /** opcje.lustro — okręt lustra strony (bez punktów styku: styk liczy tylko worker). */
  constructor(d, stezenia, cfg, ziarno, { lustro = false, sufitBelek = 0 } = {}) {
    this.d = d;
    // mnożnik granic odkształcenia belek: twardość okrętu, w zderzeniach „kruchych” najwyżej `sufitBelek` (`ZDERZENIA_KRUCHE`)
    this.wytrzBelek = sufitBelek > 0 ? Math.min(d.twardosc || 1, sufitBelek) : (d.twardosc || 1);
    this.id = 0;                  // tożsamość w świecie (`swiat/swiatOkretow.js`)
    this.walka = null;            // wieże (`walka/walka.js`, leniwie)
    this.shipPower = createShipPower();
    this.engineIgn = createEngineIgnition();
    this.tarcza = undefined;      // tarcza (`tarcze/tarcza.js`, leniwie — `Walka.tarczaOkretu`; null — model bez tarczy)
    // krok 5 (AI): strona, rekord AI (worker) / stan AI z migawki (lustro), ostatni styk okręt ↔ okręt — pola od początku
    // (jeden kształt obiektu: mózg czyta je w takcie bez dostępu polimorficznego)
    this.strona = 'neutralny'; this.ai = null; this.aiStan = null; this.ostatniStyk = undefined; this.ostatniStykOkretu = undefined;
    this.ostatnieTrafienie = -Infinity;    // czas walki dla przechwytu, bez zwykłych styków fizycznych
    this.strzalyLicz = 0;         // wystrzały okrętu od powstania (walka; migawka AI — narzędzia, wrak ma milczeć)
    this.kuklaResetu = false;     // kukła z resetu sceny (przełącznik „Kukły przy starcie” — `ai/ai.js`), nie okręt dodany w biegu
    // wnętrzności (`wnetrznosci/`): stan rdzenia i silników (worker, leniwie), stan z migawki (lustro), okręt zginął
    // (rdzeń albo rozpad — także gracz: bez lotu i ognia)
    this.wn = null; this.wnStan = null; this.zniszczony = false;
    this.przekroje = null;        // nośność przekrojów (`walka/lamanie.js`), dopiero po trafieniu ciężką bronią
    this.ring = null;             // styk ze ścianami ringu (`ring/stan.js`): punkty i kotwice, dopiero przy ringu
    this._wolneKrok = -1;
    const sz = this.sz = stezenia ? d.szS : d.szB;
    const tw = d.twardosc || 1;
    this.model = new ModelSilnik(sz, stezenia ? d.masyS : d.masyB, { cfg, com: d.com, wytrz: this.wytrzBelek });
    this.model.twardosc = tw;
    this.pk = lustro ? null : punktyStyku(d.probki, this.model.P0, sz.n, [0, 0, 0], { oczko: d.oczko });
    this.styk = lustro ? { slady: new Float32Array(0), nSladow: 0, dmaxRamy: 0 } : new StykSzkieletu(this.model, this.pk, d.oczko);
    this.los = prng(ziarno);
    this.stan = new StanPlyt(d.M, { P0: this.model.P0, stopnie: stopnieWezlow(sz), mapa: d.mapa, com: [0, 0, 0],
      klasy: d.pj, los: this.los, twardosc: d.twardosc || 1, lustro, trafienia: d.glb.trafienia });
    if (!lustro) this.styk.plyty = this.stan;
    this.superlaser = superlaserOkretu(this);   // superkapitał Marsa „Olimp” albo null
    this.deimos = bateriaOsiowa(this);   // działo osiowe Marsa (Deimos supercapitalu, Grot M-07) albo null
    // części udające konstrukcję (kratownica pocięta w komórki) — ukryte: konstrukcję rysują bryły belek fizyki
    for (let o = 0; o < d.M.n; o++) if (/^czesc__kratownica/.test(d.M.nazwa[o])) this.stan.ukryj(o);
    this.X = new Float64Array(sz.n * 3);
    this.dmax = this.model.pozycjeWRamie(this.X);
    this._Xobraz = Float64Array.from(this.X);
    this.uszkodzenia = null;                       // bajty stref i płyt okrętu gracza z migawki (`wnetrznosci/strefy.js`)
    this.czescWezla = new Uint8Array(sz.n);       // 0 — część główna, 1…255 — numer odciętej części: obraz bez ugięcia sprężystości, ściana cięcia jedzie ze swoją częścią      // X z chwili ostatniego znakowania obrazu (`poKroku`, „OBRAZ ZA CZĘŚCIAMI”)
    this.zerw = new Uint8Array(sz.a.length); this.plast = new Float32Array(sz.a.length); this.zerwLicz = 0;
    this.maskaCiecia = new Uint8Array(sz.a.length);
    // stan okrętu: działający (stabilizatory) albo wrak; belki główne do progu rozbicia
    this.dzialajacy = false; this.wrakPowod = null; this.spec = null; this.mnoznikStab = 1; this.wezly0 = this.model.bodies[0].activeNodes;
    let ng = 0; for (let e = 0; e < sz.a.length; e++) if (sz.klasa[e] === K.glowna) ng++;
    this.glowne = ng; this.glowneZerwane = 0;
    this.ster = { x: 0, y: 0, z: 0, obrot: 0 };      // praca stabilizatorów w tym kroku (udział osiągów, obraz dysz)
    // postacie drgań strojone na masie z objętości — masy z gry nie zmieniają ugięcia obrazu
    this.drgania = new DrganiaKadluba(d.obrys, d.masaObjetosci ?? d.masa, d.twardosc || 1);
    this._jl = [0, 0, 0];
    this.wymusBelki = true; this._werCial = -1; this._werCialPlyt = -1;
    // nowo zerwane belki (iskry): po 9 liczb — środek belki (świat), średnia prędkość końców, kierunek rozjazdu końców
    // (prędkość względna końców; bez niej — oś belki)
    this.zerwane = [];
    this._zerwPop = new Uint8Array(sz.a.length);
    this.liniaBrudna = true; this.brylyBrudne = true;
    this.t = { belki: 0, plyty: 0 };
    // stężenia niesione przez obiekty (rzadki szkielet): 1 — obiekt odpadł, jego stężenia zerwane
    this._stezZerw = sz.stezOb ? new Uint8Array(sz.stezOb.length) : null;
    this._stezLista = [];
  }

  /**
   * AGENT: STĘŻENIA OBIEKTÓW (12-10, rzadki szkielet z Blendera): stężenie z polem `obiekt` istnieje, dopóki jego płyta /
   * część siedzi na kadłubie — obiekt oderwany (stan 1 — w locie, 3 — rozbity; także strzałem między krokami) zrywa swoje
   * stężenia w silniku (`zerwijBelki`: rozpad w kolejce, węzły aktywne). Obiekt ukryty (2 — kratownica rysowana belkami)
   * trzyma dalej. Zwraca liczbę zerwanych.
   */
  _stezeniaObiektow() {
    const sz = this.sz, Z = this._stezZerw;
    if (!Z) return 0;
    const st = this.stan.stan, L = this._stezLista, ob = sz.stezOb, od = sz.stezOd, bl = sz.stezBelki;
    L.length = 0;
    for (let i = 0; i < ob.length; i++) {
      if (Z[i]) continue;
      const s = st[ob[i]];
      if (s !== 1 && s !== 3) continue;
      Z[i] = 1;
      for (let j = od[i]; j < od[i + 1]; j++) L.push(bl[j]);
    }
    return L.length ? this.model.zerwijBelki(L) : 0;
  }

  /**
   * Mnożnik granic odkształcenia belek w biegu (przełącznik zderzeń — `ScenaSzkieletu.ustawZderzenia`): granice
   * uplastycznienia i zerwania wszystkich magazynów belek okrętu (ciało główne i odłamy) × nowy / dotychczasowy.
   */
  ustawWytrzBelek(nowa) {
    if (!(nowa > 0) || nowa === this.wytrzBelek) return;
    const k = nowa / this.wytrzBelek;
    const byly = new Set();          // magazyn belek raz (rzadka ścieżka przełącznika — alokacja bez znaczenia)
    for (const b of this.model.bodies) {
      const e = b.beamStore;
      if (!e || byly.has(e)) continue;
      byly.add(e);
      for (let q = 0; q < e.count; q++) { e.brk[q] *= k; e.deform[q] *= k; }
    }
    this.wytrzBelek = nowa;
  }

  /** Poza ciała głównego w świecie: początek modelu (x, y, z — oś MAIN modelu) i kurs; prędkość (vx, vy). */
  ustawPoze(x, y, z, yaw, vx = 0, vy = 0, vz = 0, R = null) {
    const b = this.model.bodies[0], com = this.d.com, c = Math.cos(yaw), s = Math.sin(yaw);
    // ciało = rama P0 (model − com): położenie ciała = początek modelu + Rz · com
    b.pos.x = x + c * com[0] - s * com[1]; b.pos.y = y + s * com[0] + c * com[1]; b.pos.z = z + com[2];
    b.quat.x = 0; b.quat.y = 0; b.quat.z = Math.sin(yaw / 2); b.quat.w = Math.cos(yaw / 2);
    if (R) {
      const q = macierzNaKwat(R, new Float64Array(4), 0);
      b.quat.w = q[0]; b.quat.x = q[1]; b.quat.y = q[2]; b.quat.z = q[3];
      b.pos.x = x + R[0]*com[0] + R[1]*com[1] + R[2]*com[2];
      b.pos.y = y + R[3]*com[0] + R[4]*com[1] + R[5]*com[2];
      b.pos.z = z + R[6]*com[0] + R[7]*com[1] + R[8]*com[2];
    }
    b._rotTick = -1;
    b.vel.x = vx; b.vel.y = vy; b.vel.z = vz;
    b.angVel.x = 0; b.angVel.y = 0; b.angVel.z = 0;
    b._hashTick = -1;
    this.model.liczRame();
    this.dmax = this.model.pozycjeWRamie(this.X);
    this.styk.dmaxRamy = this.dmax;
    // walka: przestawiony okręt (teleport, taran pokazowy) — odcinki pocisków w ruchu względnym od nowej ramy
    if (this.walka) this.walka.zapiszRame();
  }

  /** Znacznik węzłów odciętych części (obraz: ugięcie sprężystości tylko ciała głównego) — przy odświeżeniu obrazu. */
  _czesci() { const m = this.model, c = this.czescWezla; for (let k = 0; k < c.length; k++) { const i = m.indeksCiala(k); c[k] = i > 0 ? (i - 1) % 255 + 1 : 0; } }

  /** Po kroku silnika (i styku): pozycje w ramie M, stan belek, płyty. taran — bryła (odbicia płyt) albo null. */
  poKroku(czas, taran, spokojTaranu, bryly = null) {
    const model = this.model;
    this.dmax = model.pozycjeWRamie(this.X);
    this.styk.dmaxRamy = this.dmax;
    const tB = performance.now();
    this.zerwane.length = 0;
    const ruch = model.aktywne() > 0 || model.wersjaCial !== this._werCial || this.wymusBelki;
    this.wymusBelki = false;
    let nowe = false;
    if (ruch) {
      this._werCial = model.wersjaCial;
      model.stanBelek(this.zerw, this.plast);
      let z = 0;
      for (let e = 0; e < this.zerw.length; e++) z += this.zerw[e];
      if (z !== this.zerwLicz) {
        // tylko belki zerwane W TYM kroku (dawniej: dowolne zerwane — iskry z miejsc sprzed sekund)
        const pop = this._zerwPop, X = this.X;
        let c = 0;
        for (let e = 0; e < this.zerw.length; e++) {
          if (!this.zerw[e] || pop[e]) continue;
          pop[e] = 1;
          if (this.sz.niewid && this.sz.niewid[e]) continue;   // niewidoczne stężenie obiektu — bez iskier (iskrzy płyta)
          if (c >= 30) continue;
          const a = this.sz.a[e], b = this.sz.b[e];
          if (!(X[a * 3] === X[a * 3]) || !(X[b * 3] === X[b * 3])) continue;
          model.zRamy((X[a * 3] + X[b * 3]) * 0.5, (X[a * 3 + 1] + X[b * 3 + 1]) * 0.5, (X[a * 3 + 2] + X[b * 3 + 2]) * 0.5, _p);
          model.predkosc(a, _va); model.predkosc(b, _vb);
          let dx = _vb[0] - _va[0], dy = _vb[1] - _va[1], dz = _vb[2] - _va[2];
          if (dx * dx + dy * dy + dz * dz < 25) {   // końce się nie rozjeżdżają — oś belki (świat)
            model.zRamy(X[b * 3], X[b * 3 + 1], X[b * 3 + 2], _q); model.zRamy(X[a * 3], X[a * 3 + 1], X[a * 3 + 2], _r);
            dx = _q[0] - _r[0]; dy = _q[1] - _r[1]; dz = _q[2] - _r[2];
          }
          this.zerwane.push(_p[0], _p[1], _p[2], (_va[0] + _vb[0]) * 0.5, (_va[1] + _vb[1]) * 0.5, (_va[2] + _vb[2]) * 0.5, dx, dy, dz);
          c++;
        }
        nowe = true; this.zerwLicz = z;
        { let g = 0; for (let e = 0; e < this.zerw.length; e++) if (this.zerw[e] && this.sz.klasa[e] === K.glowna) g++; this.glowneZerwane = g; }
      }
      this.liniaBrudna = true; this.brylyBrudne = true; this._Xobraz.set(this.X); this._czesci();
    } else if (model.bodies.length > 1) {
      // AGENT: OBRAZ ZA CZĘŚCIAMI (12-10, zgłoszenie „szkielet wylatuje z poszycia” / rozciągnięte wręgi): odcięta część,
      // która dryfuje uśpiona (żaden węzeł w obszarze aktywnym, ciała bez zmian), zmienia X w ramie M co krok, a obraz belek
      // (tekstura brył, linie, widoczność; w workerze — X w paczce) odświeżał się tylko przy `ruch`: jej szkielet zostawał
      // przyklejony do ramy ciała głównego (frachtowiec przecięty na pół: połowa szkieletu 2–4 tys. j. od swoich płyt).
      // Węzeł ciała ≠ głównego odjechany od obrazu o > PROG_OBRAZU → odśwież. Tylko obraz: fizyka bez zmian.
      const X = this.X, Xo = this._Xobraz, n = X.length / 3;
      for (let k = 0; k < n; k++) {
        if (model.indeksCiala(k) <= 0) continue;
        const dx = X[k * 3] - Xo[k * 3], dy = X[k * 3 + 1] - Xo[k * 3 + 1], dz = X[k * 3 + 2] - Xo[k * 3 + 2];
        if (dx * dx + dy * dy + dz * dz > PROG_OBRAZU2) { this.liniaBrudna = true; this.brylyBrudne = true; Xo.set(X); this._czesci(); break; }
      }
    }
    const tP = performance.now();
    // odłamy w ruchu (ciała ≠ główne): ich węzły jadą w ramie M, choć żaden węzeł nie jest „aktywny” — płyta przypięta do
    // kadłuba i do odłamu musi się sprawdzać co krok (inaczej rozciągała się do kilku × bez zerwania, 12-09)
    let odlamy = false;
    for (let i = 1; i < model.bodies.length && !odlamy; i++) { const b = model.bodies[i]; odlamy = !b.dead && b.activeNodes > 0; }
    this.stan.krok(model, this.X, czas, this.zerw, this.sz, nowe || model.wersjaCial !== this._werCialPlyt, taran, DT, !ruch && !odlamy && spokojTaranu, bryly);
    this._werCialPlyt = model.wersjaCial;
    this._stezeniaObiektow();
    this.t.belki = tP - tB; this.t.plyty = performance.now() - tP;
  }

  /** Rozbity? (próg wraku — STABILIZATOR); zwraca powód albo null. */
  ocenRozbicie() {
    const b0 = this.model.bodies[0];
    if (b0.dead) return 'ciało główne zniszczone';
    if (b0.activeNodes < STABILIZATOR.wrakWezly * this.wezly0) return `przełamany: ${b0.activeNodes} z ${this.wezly0} węzłów w kadłubie`;
    if (this.glowne > 0 && this.glowneZerwane >= STABILIZATOR.wrakGlowne * this.glowne) return `zerwane belki główne ${this.glowneZerwane} z ${this.glowne}`;
    return null;
  }

  /** Stabilizatory (działający okręt): hamowanie ruchu i obrotu z osiągami kadłuba, powrót do poziomu. */
  stabilizuj(dt, mocne = false) {
    const sp = this.spec, b = this.model.bodies[0], D = this.model.D, st = this.ster;
    st.x = st.y = st.z = st.obrot = 0;
    if (!sp || b.dead) return;
    const R = D._refreshRot(b), v = b.vel, w = b.angVel;
    // prędkość w osiach kadłuba (Rᵀ v)
    const lx = R[0] * v.x + R[3] * v.y + R[6] * v.z, ly = R[1] * v.x + R[4] * v.y + R[7] * v.z, lz = R[2] * v.x + R[5] * v.y + R[8] * v.z;
    // mocne (tłumik bezwładności w zderzeniu): główna oś tabeli × mnożnik okrętu we wszystkich kierunkach
    const am = mocne ? sp.decel * this.mnoznikStab * dt : 0;
    const ax = Math.max(am, (lx > 0 ? sp.decel : sp.accel) * dt), ay = Math.max(am, sp.strafeAccel * dt), az = Math.max(am, PION.trzymaj * dt);
    const dx = -Math.sign(lx) * Math.min(Math.abs(lx), ax), dy = -Math.sign(ly) * Math.min(Math.abs(ly), ay), dz = -Math.sign(lz) * Math.min(Math.abs(lz), az);
    v.x += R[0] * dx + R[1] * dy + R[2] * dz; v.y += R[3] * dx + R[4] * dy + R[5] * dz; v.z += R[6] * dx + R[7] * dy + R[8] * dz;
    st.x = ax > 0 ? dx / ax : 0; st.y = ay > 0 ? dy / ay : 0; st.z = az > 0 ? dz / az : 0;
    // obrót: cel = powrót do poziomu (oś „góra” kadłuba ku +Z), bez obrotu w kursie; przyspieszenie obrotu z tabeli
    const k = STABILIZATOR.poziomuj, aw = sp.turnAccel * Math.PI / 180 * dt * (mocne ? Math.max(1, sp.decel / sp.strafeAccel * this.mnoznikStab) : 1);
    const cx = k * R[5] - w.x, cy = -k * R[2] - w.y, cz = -w.z;
    const ux = Math.sign(cx) * Math.min(Math.abs(cx), aw), uy = Math.sign(cy) * Math.min(Math.abs(cy), aw), uz = Math.sign(cz) * Math.min(Math.abs(cz), aw);
    w.x += ux; w.y += uy; w.z += uz;
    st.obrot = aw > 0 ? Math.max(Math.abs(ux), Math.abs(uy), Math.abs(uz)) / aw : 0;
    if (Math.abs(dx) + Math.abs(dy) + Math.abs(dz) + Math.abs(ux) + Math.abs(uy) + Math.abs(uz) > 1e-9) D.wake(b, D.config.wakeHoldFrames);
  }

  /** Impuls styku (świat) → postacie drgań kadłuba (rama M). */
  impulsDrgan(wx, wy, wz, jx, jy, jz) {
    const m = this.model, p = this._jl, R = m.ramaM.R;
    m.doRamy(wx, wy, wz, p);
    this.drgania.impuls(p[0], p[1], p[2], R[0] * jx + R[3] * jy + R[6] * jz, R[1] * jx + R[4] * jy + R[7] * jz, R[2] * jx + R[5] * jy + R[8] * jz);
  }

  /** Kurs ciała głównego (obrót wokół Z) [rad]. */
  kurs() { const R = this.model.D._refreshRot(this.model.bodies[0]); return Math.atan2(R[3], R[0]); }
}

export class ScenaSzkieletu {
  /**
   * @param modele  { klucz: daneModelu } — dostępne modele
   * @param o       { gracz: klucz | null, kukly: [klucze], pudlaT, stezenia }
   */
  constructor(modele, { gracz = null, kukly = [], pudlaT = null, stezenia = true, tryb = 'okret', siatka = 'pelna', trybKukiel = 'wraki', stabilizatory = 'mocne',
    zgniot = 'pchanie', masy = 'objetosc', szkielet = 'pelny', lustro = false, zderzenia = 'sztywne', grunt = 'sztywny' } = {}) {
    // grunt i woda planety: 'ustepuje' (kadłub wbija się w teren, `osrodek/`; gra) | 'sztywny' (dawne — domyślnie w Node)
    this.trybGruntu = grunt === 'ustepuje' ? 'ustepuje' : 'sztywny';
    this.trybOporu = 'nowy';                         // opór powietrza (`oporPowietrza.js`): 'nowy' | 'dawny'
    this.modele = modele;
    // zderzenia dużych okrętów i rozbicie o grunt: 'kruche' (`ZDERZENIA_KRUCHE`; gra) | 'sztywne' (dawne — domyślnie w Node)
    this.zderzenia = zderzenia === 'kruche' ? 'kruche' : 'sztywne';
    // ciężka broń: 'jak2d' — krater na miarę rany i łamanie kadłuba (`walka/lamanie.js`; gra) | 'dawne' (domyślnie w Node)
    this.lamanie = 'dawne'; this.lam = new Lamanie(this);
    // okręt na hologramie celu (id, −1 — żaden): jego uszkodzenia idą w paczce jak okrętu gracza (`wnetrznosci/strefy.js`)
    this.podglad = -1; this._podglad = null;
    // lustro strony (nowa gra): nigdy nie liczy kroku — okręty bez punktów styku, pary styku z migawki
    this.lustro = !!lustro;
    // taran okrętów: 'wgryzanie' (`PRAWO_WGRYZANIA`; strona) | 'pchanie' (dawne prawo — domyślnie w Node: dawne testy)
    this.trybZgniotu = zgniot === 'wgryzanie' ? 'wgryzanie' : 'pchanie';
    // masy okrętów: 'gra' (`MASY_GRY`; strona) | 'objetosc' (gęstość × objętość mapy — domyślnie w Node)
    this.masy = masy === 'gra' ? 'gra' : 'objetosc';
    // stabilizatory działających kukieł: 'mocne' (tłumik bezwładności w zderzeniu) | 'tabela' (tylko osiągi z tabeli lotu)
    this.trybStabilizatorow = stabilizatory === 'tabela' ? 'tabela' : 'mocne';
    // kukły: 'dzialajace' (stabilizatory; strona) | 'wraki' (bezwładne — domyślnie w Node: dawne testy pędu i zgniotu)
    this.trybKukiel = trybKukiel === 'dzialajace' ? 'dzialajace' : 'wraki';
    this.siatka = SIATKI[siatka] !== undefined ? siatka : 'pelna';
    // szkielet: 'pelny' (dane z Blendera, siatka wyżej) | 'rzadki' (`eksport/rzadki/`, bez sklejania — `wariantRzadki`)
    this.szkielet = szkielet === 'rzadki' ? 'rzadki' : 'pelny';
    this._warianty = {};             // klucz:siatka → dane wariantu (liczone raz)
    this.kluczGracza = gracz && modele[gracz] ? gracz : null;
    this.kluczeKukiel = kukly.filter((k) => modele[k]);
    this.stezenia = stezenia;
    this.trybTaranu = tryb;                     // przyciski taranu: 'okret' (gracz) | 'bryla' (sztywny Bellator)
    this.taran = new Taran({ pudla: pudlaT || [{ c: [0, 0, 0], h: [10, 10, 10] }], M: MASA_TARANU });
    this.wejscie = wejscieLotu();
    // ster dysz (obraz): pion, bok, obrot (A / D + zwrot ustawienia), pochyl / beczka — udziały momentu osi kadłuba Y / X
    this.sterDysz = { pion: 0, bok: 0, obrot: 0, pochyl: 0, beczka: 0 };
    // obrót kadłuba gracza strzałkami (`obrotKadluba.js`, rozkaz `obrotKadluba`; przełączniki w grze — przeżywają reset):
    // 'dysze' (moment dysz i bezwładność) | 'dawny' (wpisana prędkość), stabilizacja wł. / wył.; moment dysz gracza
    this.trybObrotu = 'dysze';
    this.stabilizacja = true;            // klawisz L (decyzja użytkownika 2026-12-21: „klawisz l + kokpit”)
    this.powrotPlaszczyzny = false;      // klawisz Home: powrót do płaszczyzny gry (reset kasuje)
    this.horyzont = nowyHoryzont();      // horyzont planety albo kosmosu, z którego gracz ma „górę” (`horyzont.js`)
    this.momentDysz = utworzMoment();
    this._alfaKursu = new Float64Array(2);   // przyspieszenie kursu A / D z dysz [w lewo, w prawo] — model lotu i autopilot
    this.stat = { kroki: 0, fizMs: 0, fizMax: 0, stykMs: 0, plytyMs: 0, belkiMs: 0, silnikMs: 0, lotMs: 0, walkaMs: 0, aiMs: 0, mysliwceMs: 0, ringMs: 0, ruchRinguMs: 0 };
    // AI okrętów (krok 5): ustawienia i przełącznik kukieł przeżywają reset
    this.ai = new AiSceny(this, { STABILIZATOR, granicaZ: LOT_3D.granicaZ, poziomuj: LOT_3D.poziomuj });
    // wnętrzności okrętów: przełącznik (rozkaz `wnetrznosci`) przeżywa reset; domyślnie wył. (testy, demo, narzędzia)
    this.wnetrznosci = new Wnetrznosci(this);
    // zestrzelone okręty spadają na planetę i rozpadają się po drodze ('rozpad' — gra; domyślnie 'dawne': tylko wrak gracza, w całości)
    this.spadanie = new Spadanie(this);
    // bomby (`walka/bomby.js`): zrzut rozkazem `bomba`, lot i fala wybuchu w kroku po walce; reset czyści
    this.bomby = new Bomby(this);
    this.superbronie = new Superbronie(this);
    // myśliwce (`mysliwce/`): rozkazy `mysliwce`, krok po walce; przełączniki przeżywają reset, maszyny — nie
    this.mysliwce = new Mysliwce(this, { granicaZ: LOT_3D.granicaZ });
    this.powrotyFal = new PowrotyFal();
    // pierścienie planety (`pierscienie/stan.js`, rozkaz `pierscienie`): null — nic się nie liczy; lista przeżywa reset, rozbite bryły nie
    this.pierscienie = null;
    // tarcze okrętów (`tarcze/`, przełącznik „Tarcze” nowej gry — rozkaz `tarcze`): rdzeń domyślnie BEZ pól (testy, dema,
    // narzędzia bez rozkazu — przebieg jak przed tarczami); przeżywa reset
    this.tarczeWl = false;
    this.tarczeMocne = false;
    // tryb TARCZE gracza (rozkaz `postawaTarcz`, dawna postawa starej gry — `POSTAWA_TARCZ`): pole twardsze i widoczne,
    // okręt wolniejszy; przeżywa reset
    this.postawaTarcz = false;
    this._postawaEfekt = false;                     // tryb TARCZE w tym kroku (z polem, poza skokiem) — tarcza, lot, migawka
    // ściany ringu (`ring/stan.js`, `ustawRing`): null — ringu nie ma i nic się nie liczy; przeżywa reset
    this.zdarzeniaStyku = null; this._nrStyku = 0; this.nZdStyku = 0;      // zderzenia okręt–okręt dla obrazu (`fizyka/zdarzeniaStyku.js`)
    this.ring = null; this.zdarzeniaRingu = null; this._nrRingu = 0;
    this.limitPredkosci = 0;                        // [m/s] ograniczenie prędkości w miejscu gracza (`ring/predkoscStoczni.js`) dla paska; 0 — brak
    this.ruchRingu = null;                          // statki w ringu (`ruchRingu/stan.js`, rozkaz `ruchRingu`): null — nic się nie liczy; reset oddaje je wzorowi
    this.miastoB = null;                            // miasto rozrywki na ringu (`src/game/miastoB/lot.js`, rozkaz `miastoB`): pole nad wodą i przy murach
    this.tor = null;                                // tor szybkiego ruchu (`naped/tor.js`): jest dopiero po rozkazie strony z trasą
    // dok okrętu gracza (`dok/dok.js`): stanowiska przychodzą rozkazem strony; wyposażenie i paliwo gracza przeżywają reset
    this.dok = null; this.uzbrojenieGracza = null; this.paliwoStart = 1; this.zuzyciePaliwa = 'brak';
    this.reset();
  }

  /** Broń zapisana przez gracza (`dok/uzbrojenie.js`): wchodzi z powstaniem wież okrętu, w rdzeniu i w lustrze tak samo. */
  nalozWyposazenie(ok) { if (this.uzbrojenieGracza) nalozUzbrojenie(ok, this.uzbrojenieGracza); }
  ustawWyposazenie(spis) { this.uzbrojenieGracza = spis && Object.keys(spis).length ? spis : null; if (this.gracz) { this.walka.wiezeOkretu(this.gracz); nalozUzbrojenie(this.gracz, this.uzbrojenieGracza); } return true; }
  /** Okręt od nowa (F9) ma tę samą broń i tyle samo paliwa, co przed chwilą, a nie te z początku gry. */
  _zachowajWyposazenie() {
    const g = this.gracz; if (!g || !(this.dok || this.lustro)) return;
    if (g.walka) { const w = spisUzbrojenia(g); this.uzbrojenieGracza = Object.keys(w).length ? w : null; }
    if (g.paliwo?.maks > 0) this.paliwoStart = g.paliwo.ile / g.paliwo.maks;
  }

  /** Tarcze okrętów włączone / wyłączone (pola gasną z animacją gaszenia, wstają rozruchem). */
  ustawTarcze(wl, mocne = false) {
    this.tarczeWl = !!wl;
    if (this.tarczeMocne !== !!mocne) {
      this.tarczeMocne = !!mocne;
      for (const ok of this.okrety) ok.tarcza?.ustawWzmocnienie(this.tarczeMocne);
    }
    return this.tarczeWl;
  }
  /** Tryb TARCZE gracza wł. / wył. (`POSTAWA_TARCZ`): tarcza gracza i koszt w locie — co krok w `krok`. */
  ustawPostaweTarcz(wl) { this.postawaTarcz = !!wl; return this.postawaTarcz; }
  /** Obrót strzałkami: { tryb: 'dysze' | 'dawny', stabilizacja: bool } (pola opcjonalne) → stan po zmianie. */
  ustawObrot(o = {}) {
    if (o.tryb !== undefined) this.trybObrotu = o.tryb === 'dawny' ? 'dawny' : 'dysze';
    if (o.stabilizacja !== undefined) this.stabilizacja = !!o.stabilizacja;
    return { tryb: this.trybObrotu, stabilizacja: this.stabilizacja };
  }
  /** Stabilizacja obrotu (klawisz L): `wl` — ustaw, bez argumentu — przełącz. → stan po zmianie. */
  przelaczStabilizacje(wl) {
    this.stabilizacja = wl === undefined || wl === null ? !this.stabilizacja : !!wl;
    return this.stabilizacja;
  }
  /**
   * POWRÓT NA POZIOM RINGU I PLANET (klawisz Home; prośba użytkownika 2026-12-21: „potrzebny jeszcze jeden przycisk — powrót do
   * płaszczyzny gameplayowej”). Blisko (`POWROT_PLASZCZYZNY.dysze`) dysze pionowe prowadzą okręt do wysokości płaszczyzny
   * (`zStartu`) i hamują przed nią, kadłub się wyrównuje (kąt i przechył 0, kurs zostaje). R / F i strzałki przejmują stery
   * (przerywa), drugie wciśnięcie — przerywa. Dalej i znad planety: `podroz` w wyniku, a okręt wiezie automat napędu
   * (`fizyka.worker.js`, `powrotPodroza`); `tylkoDysze` — tor ringu odstawia okręt sam. Nie w skoku / hipercruise'ie, bez zasilania. → { wl, powod, podroz? }.
   */
  powrotDoPlaszczyzny(tylkoDysze = false) {
    if (this.powrotPlaszczyzny) { this.powrotPlaszczyzny = false; return { wl: false, powod: 'przerwany' }; }
    const g = this.gracz;
    const powod = !g || g.zniszczony ? 'okręt zniszczony'
      : this.tor?.trzyma ? 'okręt na platformie toru' : this.tor?.prowadzi ? 'okręt prowadzi stacja kolei' : this.dok?.faza ? 'okręt trzyma dok'
      : this.naped?.zajety?.() ? 'napęd zajęty (skok / hipercruise)' : !powerAllowsEngines(g) ? 'bez zasilania' : '';
    if (powod) return { wl: false, powod };
    if (this.naped && !tylkoDysze && (this.planeta21?.aktywna || Math.abs(g.model.bodies[0].pos.z - this.zStartu) > POWROT_PLASZCZYZNY.dysze)) return { wl: true, powod: '', podroz: true };
    if (this.planeta21?.aktywna) return { wl: false, powod: 'lot planetarny' };
    this.powrotPlaszczyzny = true;
    wyrownajKadlub(this.lot);
    return { wl: true, powod: '' };
  }
  /** Krok powrotu do płaszczyzny (lot w kosmosie, po modelu lotu): pion z `vz0` ku płaszczyźnie, koniec przy niej w poziomie. */
  _powrot(s, w, b, vz0, R) {
    if (w.gora || w.dol || w.dziobGora || w.dziobDol || w.beczkaL || w.beczkaP) { this.powrotPlaszczyzny = false; return; }
    const P = POWROT_PLASZCZYZNY, dz = b.pos.z - (this.zStartu ?? b.pos.z), d = Math.abs(dz);
    // tempo ku płaszczyźnie: hamowanie dyszami z zapasem (jak zejście `sterPionowy`), przy samej płaszczyźnie wykładniczo
    const cel = d < 1e-6 ? 0 : (dz > 0 ? -1 : 1) * Math.min(PION.maks, Math.sqrt(2 * P.hamowanie * d), P.k * d);
    const hamuje = Math.abs(cel) < Math.abs(vz0) || cel * vz0 < 0;
    const a = (hamuje ? PION.trzymaj : PION.przysp) * DT;
    s.vz = vz0 < cel ? Math.min(cel, vz0 + a) : Math.max(cel, vz0 - a);
    if (d < P.koniec && Math.abs(s.vz) < P.koniec && Math.abs(R[6]) < 0.005 && Math.abs(R[7]) < 0.005) this.powrotPlaszczyzny = false;
  }
  /**
   * Kurs A / D z momentu dysz (tryb 'dysze'): przyspieszenie wokół pionu z budżetu osi kadłuba w bieżącym ustawieniu —
   * model lotu (`krokKursuDysz`) i autopilot (droga hamowania obrotu). Surowe stery: bez stabilizacji, wyrównywania
   * i dolotu po TRAVEL TO.
   */
  _kursZDysz(s, strefa, R) {
    if (this.trybObrotu === 'dawny') return;
    const A = s.alfaDysz, q = this._alfaKursu;
    const n = strefa ? strefa.dz : R[6], l = strefa ? strefa.lz : R[7], u = strefa ? strefa.uz : R[8];
    q[0] = alfaWzdluz(A, n, l, u, 1); q[1] = alfaWzdluz(A, n, l, u, -1);
    s.alfaKursu = q;
    s.alfaKursuPelna = Math.min(this.momentDysz.alfaPelne[4], this.momentDysz.alfaPelne[5]) * s.obrotPostawa;
    s.surowyObrot = !this.stabilizacja && !s.poziomowanie && !strefa?.stan.przylot;
  }
  /** Ster dysz po obrocie kadłuba: udziały momentu osi (X — beczka, Y — pochylenie, Z — zwrot dokłada się do A / D). */
  _dyszeObrotu(s) {
    const sd = this.sterDysz, u = s.uDysz, z = sd.obrot + u[2];
    sd.beczka = u[0]; sd.pochyl = u[1]; sd.obrot = z < -1 ? -1 : z > 1 ? 1 : z;
  }

  /** Wymiana okrętu bez resetowania sceny. Lustro odtwarza strukturę przed odebraniem pozy z workera. */
  zmienOkretGracza(klucz, wyposazenie = {}) {
    const stary = this.gracz;
    if (!stary || !Object.hasOwn(this.modele, klucz)) return false;
    if (klucz === this.kluczGracza) return true;
    const d = this.dane(klucz), b = stary.model.bodies[0], { o, R } = stary.model.ramaM;
    const nowy = new OkretSzkieletu(d, this.stezenia, this.cfg, 0x7a2a, { lustro: this.lustro, sufitBelek: this.sufitBelek() });
    const kurs = stary.kurs(), v = b.vel;
    nowy.id = stary.id;
    // Rama leży w środku masy. UstawPoze oczekuje początku modelu, do którego sama dolicza R · com.
    const c = d.com;
    const x = o[0] - (R[0]*c[0] + R[1]*c[1] + R[2]*c[2]);
    const y = o[1] - (R[3]*c[0] + R[4]*c[1] + R[5]*c[2]);
    const z = o[2] - (R[6]*c[0] + R[7]*c[1] + R[8]*c[2]);
    nowy.ustawPoze(x, y, z, kurs, v.x, v.y, v.z, R);
    zdejmijTor(this);
    zdejmijDok(this);
    odepnijOkret(this, stary);
    this.kluczGracza = klucz;
    this.gracz = this.okrety[0] = nowy;
    this._graczWrak = false;
    this.ai.nadajStrone(nowy);
    this.bryly.dodaj({ model: nowy.model, mapa: d.mapa, V: d.objetosc, obrys: d.obrys, stan: nowy.stan, trafienia: d.glb.trafienia });
    if (!this.lustro) this.ring?.przygotuj(nowy);
    this.paliwoStart = wyposazenie.paliwo ?? 1;
    nowy.paliwo = nowyZbiornik(nowy, this.paliwoStart);
    this.uzbrojenieGracza = wyposazenie.bron ?? null;
    this.walka.wiezeOkretu(nowy);
    this.walka.tarczaOkretu(nowy);
    this.superbronie.reset();
    this.mysliwce?.zmienNosiciela();
    resetLotu(this.planeta21);
    this._nowyLot(o[0], o[1], o[2], kurs);
    if (this.naped) {
      const n = this.naped;
      this.naped = utworzNapedSceny(this);
      this.naped.ustawKule(n.kule, n.pas, { skala: n.skala });
      this.naped.cel = n.cel;
    }
    return true;
  }

  _nowyLot(x, y, z, kurs) {
    this.lot = utworzLot({ x, y, z, kurs });
    this.lot.naped = createDriveTransmission({ hullClass: MODELE_SZKIELETU[this.kluczGracza]?.lotGracza || 'atlas' });
    this.lot.spec = this.lot.naped.flightSpec;
  }

  /** Wszystkie okręty od nowa w układzie startowym. */
  reset(o = {}) {
    this._zachowajWyposazenie();
    if (o.stezenia !== undefined) this.stezenia = !!o.stezenia;
    if (o.tryb) this.trybTaranu = o.tryb;
    if (o.siatka && SIATKI[o.siatka] !== undefined) this.siatka = o.siatka;
    if (o.szkielet) this.szkielet = o.szkielet === 'rzadki' ? 'rzadki' : 'pelny';
    if (o.masy) this.masy = o.masy === 'gra' ? 'gra' : 'objetosc';
    if (o.zgniot) this.trybZgniotu = o.zgniot === 'wgryzanie' ? 'wgryzanie' : 'pchanie';
    if (o.zderzenia) this.zderzenia = o.zderzenia === 'kruche' ? 'kruche' : 'sztywne';
    this.cfg = konfiguracjaGry();         // nowa konfiguracja = D.init: silnik od zera (kolejki rozpadów, liczniki)
    const dK = this.kluczeKukiel.map((k) => this.dane(k));
    const dG = this.kluczGracza ? this.dane(this.kluczGracza) : null;
    const uk = ukladSceny(dK.map((d) => Math.max(-d.obrys.y0, d.obrys.y1) + 0), dG ? Math.max(-dG.obrys.x0, dG.obrys.x1) : 0);
    if (o.kukly) this.trybKukiel = o.kukly === 'wraki' ? 'wraki' : 'dzialajace';
    this.kukly = dK.map((d, i) => {
      const ok = new OkretSzkieletu(d, this.stezenia, this.cfg, 0x5eed + i * 101, { lustro: this.lustro, sufitBelek: this.sufitBelek() });
      const u = uk.kukly[i];
      ok.ustawPoze(u.x, u.y, 0, u.kurs);
      ok.spec = createDriveTransmission({ hullClass: MODELE_SZKIELETU[d.klucz]?.naped || 'battleship' }).flightSpec;
      ok.mnoznikStab = stabilizatorModelu(d.klucz);
      ok.dzialajacy = this.trybKukiel === 'dzialajace'; ok.wrakPowod = ok.dzialajacy ? null : 'tryb: wraki';
      return ok;
    });
    this.gracz = null;
    if (dG) {
      this.gracz = new OkretSzkieletu(dG, this.stezenia, this.cfg, 0x7a2a, { lustro: this.lustro, sufitBelek: this.sufitBelek() });
      this.gracz.ustawPoze(uk.gracz.x, uk.gracz.y, 0, uk.gracz.kurs);
      this.zStartu = this.gracz.model.bodies[0].pos.z;      // płaszczyzna ringu i orbit planet, stała; poziom walki idzie za graczem (`poziom.js`)
      this._nowyLot(uk.gracz.x, uk.gracz.y, 0, uk.gracz.kurs);
    }
    this.okrety = this.gracz ? [this.gracz, ...this.kukly] : this.kukly.slice();
    // id okrętów i pary styku z siatki (`swiat/swiatOkretow.js`: para powstaje, gdy okręty się zbliżą)
    resetSwiata(this);
    const pdTryb = this.walka?.pdTryb;
    this.walka = new Walka(this, this.walka?.nastawy);   // nastawy zasięgu przeżywają reset
    if (pdTryb) this.walka.ustawObrone(pdTryb);         // przełącznik obrony punktowej też
    // strony okrętów i AI kukieł (przełącznik „Kukły przy starcie”) — `ai/ai.js`
    this.ai.poResecie();
    // odłamki w locie zderzają się z bryłą każdego okrętu (`plyty/lotOdlamkow.js`); `zderzeniaOdlamkow = false` — dawny lot
    // bez zderzeń (A/B)
    this.bryly = new BrylyOkretow(this.okrety.map((ok) => ({ model: ok.model, mapa: ok.d.mapa, V: ok.d.objetosc, obrys: ok.d.obrys, stan: ok.stan, trafienia: ok.d.glb.trafienia })));
    this.ustawSprezystosc(!!this.sprezystosc);
    this.ustawZgniot(this.trybZgniotu);
    if (this.zderzeniaOdlamkow === undefined) this.zderzeniaOdlamkow = true;
    this.uklad = uk;
    this.taran.aktywny = false;
    this.powrotPlaszczyzny = false;
    this.czas = 0;
    this._krokSwiata = 0;
    // wnętrzności: zdarzenia sprzed resetu nie idą w wyniku rozkazu (lustro ma nowe okręty), wrak gracza od nowa
    this.wnetrznosci.poczatekKroku();
    this._graczWrak = false;
    if (this.gracz) this.gracz.paliwo = nowyZbiornik(this.gracz, this.paliwoStart);
    zdejmijTor(this);
    zdejmijDok(this);
    this.spadanie.wyczysc();
    resetLotu(this.planeta21);
    zerujHoryzont(this.horyzont);
    zerujPoziom(this);
    this.bomby.wyczysc();
    this.superbronie.reset();
    this.mysliwce?.wyczysc();
    this.powrotyFal.n = 0;
    this.pierscienie?.wyczysc();
    this.ruchRingu?.wyczysc();
    if (this.ring !== null && !this.lustro) for (const ok of this.okrety) this.ring.przygotuj(ok);
  }

  /**
   * Gracz zginął (wnętrzności): dysze pionowe i boczne gasną, automat napędu staje (skok, ładowanie, hipercruise, TRAVEL TO —
   * migawka mówi „bojowy”, gracz przestaje być duchem), prędkość ciała przycięta do limitu bojowego (wrak nie leci dalej
   * z prędkością kinematyki skoku), obrót gaśnie jak u kukły. Raz na śmierć (`_graczWrak`; reset — od nowa).
   */
  _wrakGracza() {
    this._graczWrak = true;
    this.powrotPlaszczyzny = false;
    zdejmijTor(this); zdejmijDok(this);
    const sd = this.sterDysz; sd.pion = 0; sd.bok = 0; sd.obrot = 0; sd.pochyl = 0; sd.beczka = 0;
    const st = this.gracz.ster; st.x = st.y = st.z = st.obrot = 0;
    for (const k in this.wejscie) this.wejscie[k] = false;
    if (this.naped) {
      this.naped.resetuj();
      const o = this.naped.wyj; if (o) { o.kinematyka = false; o.duch = false; o.stery = null; }
    }
    const b = this.gracz.model.bodies[0], v = b.vel, vmax = this.lot?.spec?.maxSpeed || 600;
    const sp = Math.sqrt(v.x * v.x + v.y * v.y + v.z * v.z);
    // rozbicie o grunt w zderzeniach „kruchych”: wrak wchodzi w planetę z prędkością lotu (to nie kinematyka skoku)
    const oGrunt = this.zderzenia === 'kruche' && !!this.planeta21?.stan.rozbity;
    if (sp > vmax && !oGrunt) { const k = vmax / sp; v.x *= k; v.y *= k; v.z *= k; }
  }

  /** Sufit mnożnika granic belek dla nowych okrętów (0 — bez sufitu: zderzenia sztywne). */
  sufitBelek() { return this.zderzenia === 'kruche' ? ZDERZENIA_KRUCHE.sufitBelek : 0; }

  /**
   * Zderzenia dużych okrętów: 'kruche' | 'sztywne' (`ZDERZENIA_KRUCHE`; rozkaz `zderzenia`, przełącznik w grze — przeżywa
   * reset). W biegu: granice belek żywych okrętów i prawo styku wszystkich par; grunt planety czyta wariant co krok.
   */
  /** Łamanie okrętów bronią: 'jak2d' | 'dawne' (`walka/lamanie.js`; rozkaz `lamanie`, przełącznik w grze — przeżywa reset). */
  ustawLamanie(t) { this.lamanie = t === 'jak2d' ? 'jak2d' : 'dawne'; this.lam.reset(); return this.lamanie; }
  ustawZderzenia(t) {
    this.zderzenia = t === 'kruche' ? 'kruche' : 'sztywne';
    const sufit = this.sufitBelek();
    for (const ok of this.okrety) { const tw = ok.d.twardosc || 1; ok.ustawWytrzBelek(sufit > 0 ? Math.min(tw, sufit) : tw); }
    for (const p of this.pary) this._ustawPare(p);
    return this.zderzenia;
  }

  /** Grunt i woda planety: 'ustepuje' | 'sztywny' (rozkaz `grunt`, przełącznik w grze — przeżywa reset). */
  ustawGrunt(t) { return (this.trybGruntu = t === 'ustepuje' ? 'ustepuje' : 'sztywny'); }

  /** Opór powietrza: 'nowy' (`oporPowietrza.js`) | 'dawny' (rozkaz `opor`, przełącznik w grze — przeżywa reset). */
  ustawOpor(t) { return (this.trybOporu = t === 'dawny' ? 'dawny' : 'nowy'); }

  /** Spadanie na planetę: 'rozpad' (`spadanie.js`) | 'dawne' (rozkaz `spadanie`, przełącznik w grze — przeżywa reset). */
  ustawSpadanie(t) { return this.spadanie.ustaw(t); }

  /** Taran okrętów: 'wgryzanie' | 'pchanie' (prawo styku wszystkich par; bez resetu). */
  ustawZgniot(t) {
    this.trybZgniotu = t === 'wgryzanie' ? 'wgryzanie' : 'pchanie';
    for (const p of this.pary) this._ustawPare(p);
    return this.trybZgniotu;
  }

  /** Ustawienia sceny na parze styku (nowa para w biegu i przełączniki): prawo zgniotu, sprężystość. */
  _ustawPare(p) {
    if (!p.styk || !p.A) return;
    p.styk.wgryzanie = this.trybZgniotu === 'wgryzanie' ? PRAWO_WGRYZANIA : null;
    p.styk.twardoscPary = this.zderzenia === 'kruche' ? ZDERZENIA_KRUCHE.twardoscPary : 0;
    if (!this.sprezystosc) { p.styk.ujscie = null; p.styk.restytucja = null; return; }
    const A = p.A, B = p.B;
    p.styk.ujscie = (strona, wx, wy, wz, jx, jy, jz) => (strona === 0 ? A : B).impulsDrgan(wx, wy, wz, jx, jy, jz);
    p.styk.restytucja = restytucjaSprezysta;
  }

  /** Okręt w biegu (`swiat/swiatOkretow.js`): klucz modelu, miejsce { x, y, z, kurs, vx, vy, vz, dzialajacy } → id. */
  dodajOkret(klucz, miejsce) { return dodajOkret(this, klucz, miejsce); }
  /** Usunięcie okrętu w biegu (gracz zostaje) → true / false. */
  usunOkret(id) { return usunOkret(this, id); }

  /** Sprężystość (postacie drgań kadłubów + restytucja zależna od prędkości): wł. / wył. */
  ustawSprezystosc(wl) {
    this.sprezystosc = !!wl;
    for (const p of this.pary) this._ustawPare(p);
    if (!this.sprezystosc) for (const ok of this.okrety) ok.drgania.zeruj();
    return this.sprezystosc;
  }

  /** Tryb kukieł: 'dzialajace' (stabilizatory; rozbite i tak przechodzą w wrak) | 'wraki' (wszystkie bezwładne). */
  ustawKukly(tryb) {
    this.trybKukiel = tryb === 'wraki' ? 'wraki' : 'dzialajace';
    for (const ok of this.kukly) {
      if (ok.zniszczony) continue;                 // zginął (wnętrzności) — zostaje wrakiem
      if (this.trybKukiel === 'wraki') { ok.dzialajacy = false; ok.wrakPowod = 'ręcznie'; continue; }
      const p = ok.ocenRozbicie();
      ok.dzialajacy = !p; ok.wrakPowod = p;
    }
    return this.trybKukiel;
  }

  /** Dane modelu w bieżącym wariancie szkieletu i siatki (wariant liczony raz). */
  dane(k) {
    const d0 = this.modele[k];
    const mg = this.masy === 'gra' ? masaGryModelu(k) : null;
    // rzadki z Blendera (gdy okręt ma pliki): bez sklejania — siatka dotyczy tylko pełnego szkieletu
    const rz = this.szkielet === 'rzadki' && !!d0.rzadkiZrodlo;
    const siatka = rz ? 'pelna' : this.siatka;
    if (!rz && siatka === 'pelna' && !mg) return d0;
    const key = `${k}:${rz ? 'rzadki' : 'pelny'}:${siatka}:${mg || 0}`;
    if (this._warianty[key]) return this._warianty[key];
    let d = rz ? (this._warianty[`${k}:rzadki:pelna:0`] ||= wariantRzadki(d0))
      : siatka === 'pelna' ? d0 : (this._warianty[`${k}:pelny:${siatka}:0`] ||= wariantSiatki(d0, siatka));
    // masa z gry: rozkład na węzły jak z objętości (`masyWezlow`), objętość zostaje (drgania, odłamki)
    if (mg) d = { ...d, masa: mg, masaObjetosci: d0.masa, masyS: masyWezlow(d.szS, mg), masyB: masyWezlow(d.szB, mg) };
    return (this._warianty[key] = d);
  }

  // zgodność ze stroną i narzędziami: „cel” = pierwsza kukła
  get cel() { return this.kukly[0]; }
  get model() { return this.cel.model; }
  get styk() { return this.cel.styk; }
  get stan() { return this.cel.stan; }
  get X() { return this.cel.X; }
  get sz() { return this.cel.sz; }
  get zerwLicz() { return this.cel.zerwLicz; }
  get taranAktywny() { return this.taran.aktywny; }

  /** Jeden krok 60 Hz. Zwraca czas kroku [ms]. */
  krok() {
    const t0 = performance.now();
    const T = this.taran, st = this.stat, cel = this.cel;
    this.wnetrznosci.poczatekKroku();
    this.pierscienie?.poczatekKroku();
    this.ruchRingu?.poczatekKroku();
    this.ring?.poczatekKroku();
    krokZasilania(this, DT);
    this.walka.male.nowyKrok();      // małe cele (`walka/maleCele.js`): licznik kroku przed ruchem rakiet, myśliwców, bomb
    aktualizujPary(this);           // pary styku z siatki (okręty dodane / rozjechane)
    this.bryly.poczatekKroku();     // ramy okrętów przed krokiem (także po teleporcie) — początek odcinków ruchu odłamków
    // lot gracza: stan lotu z ciała (prędkość, kurs, obrót) → krok lotu gry → prędkość i obrót z powrotem w ciało
    let tLot = 0;
    // gracz zniszczony (wnętrzności: rdzeń albo rozpad) — bez lotu i napędu: wrak dryfuje (raz: dysze gasną, automat
    // napędu przerwany, prędkość kinematyki skoku / hipercruise'u przycięta do limitu bojowego)
    if (this.gracz?.zniszczony && this.planeta21) zacznijSpadek(this.planeta21);
    if (this.gracz && this.gracz.zniszczony && !this._graczWrak) this._wrakGracza();
    if (this.gracz?.zniszczony) this.tor?.st?.kol.krok(DT, this.tor.od);      // statki przy stacji toru jeżdżą dalej, choć gracz zginął
    this._postawaEfekt = false; this.limitPredkosci = 0;
    if (this.gracz && !this.gracz.zniszczony) {
      const a = performance.now();
      const b = this.gracz.model.bodies[0], s = this.lot;
      // oś pionowa z modelu lotu (`PION`: R / F na stronie dema, puszczone — pion gaśnie); wysokość w lot.js liczy się w mieście
      // (granice nad gruntem) — tu stan lotu trzyma środek przedziału, a gracz nie ma granicy wysokości
      s.vx = b.vel.x; s.vy = b.vel.y; s.vz = b.vel.z; s.z = (PION.minZ + PION.maxZ) / 2; s.kurs = this.gracz.kurs(); s.omega = b.angVel.z - s.obrotZ;
      // obrót kadłuba strzałkami (`obrotKadluba.js`): pionowa składowa ustawienia z poprzedniego kroku, tryb i stabilizacja
      // sceny (rozkaz `obrotKadluba`), budżet dysz liczony niżej (bez niego — w kinematyce automatu — tryb dawny)
      s.obrotZ0 = s.obrotZ; s.trybObrotu = this.trybObrotu; s.stabilizacja = this.stabilizacja; s.alfaDysz = null; s.uDysz.fill(0);
      s.alfaKursu = null; s.dKurs = 0; s.surowyObrot = false;
      if (this.powrotPlaszczyzny) s.poziomowanie = true;   // kadłub w poziomie do końca powrotu, także bez stabilizacji
      // AGENT (krok 2 — napęd): automat napędu (worker; lustro go nie ma) — stery autopilota albo prowadzenie kinematyczne
      // tryb TARCZE działa tylko z polem: tarcze sceny wł., gracz żywy, pole nie pęknięte / nie zgaszone (rozruch i aktywne);
      // w skoku i hipercruise'ie (prowadzenie kinematyczne) — nieaktywny, wraca po wyjściu (rozstrzygnięcie 2026-12-15)
      const Tg = this.gracz.tarcza;
      const poleJest = !!(this.tarczeWl && Tg && Tg.wl && (Tg.stan === STAN_TARCZY.AKTYWNA || Tg.stan === STAN_TARCZY.ROZRUCH));
      const postawaChce = this.postawaTarcz && poleJest && shipPowerOn(this.gracz);
      if (this.naped) {
        this.naped.postawa = postawaChce ? POSTAWA_TARCZ : null;   // autopilot zna mniejsze przyspieszenia
        // i prawdziwe przyspieszenie kursu z dysz (ostatni krok lotu; tryb dawny — tabela)
        this.naped.alfaKursu = this.trybObrotu !== 'dawny' && this.momentDysz.ok === this.gracz ? this._alfaKursu : null;
      }
      // platforma toru prowadzi okręt zamiast automatu, tak samo kinematycznie (`nap.tor`: broń i tryby działają dalej)
      const nap = (this.tor && krokToru(this, DT)) || (this.dok && krokDoku(this, DT)) || (this.naped ? krokNapedu(this, DT) : null);
      zuzywajPaliwo(this, DT);
      if (this.planeta21) {
        this.planeta21.kruche = this.zderzenia === 'kruche';   // rozbicie o grunt: wariant zderzeń sceny
        this.planeta21.ustepuje = this.trybGruntu === 'ustepuje';
        this.planeta21.oporDawny = this.trybOporu === 'dawny';
        this.planeta21.wPowietrzu = this.spadanie.wl;
        if (!this.planeta21.ustepuje && this.planeta21.osrodek) osrodekStrefy(this.planeta21);
      }
      const H = this.horyzont, automat = !!(nap?.kinematyka || nap?.stery);
      krokHoryzontu(H, this.planeta21?.k ?? null, b.pos, this.wejscie.gora || this.wejscie.dol, automat && !nap.reczny3D, DT, !!nap?.tor);
      if (this.planeta21) this.planeta21.horyzont = H.k === this.planeta21.k ? H.t : NaN;
      const strefa = this.planeta21 && przygotujLot(this.planeta21, this.gracz, s, nap, this.naped?.ostatniaPodroz);
      s.obrotZ = 0;
      if (nap?.stery || nap?.kinematyka) {
        wyrownajKadlub(s);
        // Po ręcznym locie regulator dostaje kąty względem aktualnego horyzontu.
        s.zadanyKat = nap.reczny3D?.kat ?? (nap.kat || 0);
        s.zadanyPrzechyl = nap.reczny3D?.przechyl ?? 0;
      }
      const vz0 = s.vz, om0 = s.omega;
      this._postawaEfekt = postawaChce && !(nap && nap.kinematyka && !nap.tor);
      const wejL = nap && nap.stery ? nap.stery : this.wejscie;
      const sterowanie = powerAllowsEngines(this.gracz);
      // powrót do płaszczyzny gry przerywa lot planetarny, automat napędu i utrata zasilania
      if (this.powrotPlaszczyzny && (strefa || nap?.stery || nap?.kinematyka || !sterowanie)) this.powrotPlaszczyzny = false;
      if (nap && nap.kinematyka) zastosujKinematyke(this, nap); else if (sterowanie) {
      this.wnetrznosci.ciagLotu(this.gracz, s);     // ciąg z żywych silników (wnętrzności; wył. — pełny)
      s.ciag *= ciagSilnika(this.gracz, wejL);
      if (strefa?.stan.wbity && strefa.osrodek?.oparty) s.ciag *= 0.35;   // dysze zasypane ziemią albo zalane
      postawaLotu(s, this._postawaEfekt);           // tryb TARCZE: limit lotu, ciąg i obrót (dawna postawa)
      manewryWPowietrzu(s, strefa);                 // gęste powietrze: słabsze dysze obrotu i boku, niższe tempo
      // moment dysz manewrowych (żywe dysze × ramię / bezwładność kadłuba; tryb TARCZE — moc do pola, × obrotPostawa)
      s.alfaDysz = liczMoment(this.momentDysz, this.gracz, s.spec, s.obrotPostawa);
      if (strefa) oddajStery(strefa,s,wejL);
      if (strefa && H.obraca) trzymajKierunek(strefa, s, wejL, LOT_3D.poziomuj, H);
      if (H.koniec) s.zadanyPrzechyl = 0;            // przechył z obrotu horyzontu nie jest manewrem gracza
      if (!nap?.stery && !strefa?.stan.naGruncie && !strefa?.stan.rozbity) sterujKadlubem(s,wejL,DT);
      const szybowanie = strefa && (strefa.stan.reczny || strefa.hamowanie) ? strefa : null;
      const R = strefa ? null : this.gracz.model.D._refreshRot(b);
      this._kursZDysz(s, strefa, R);
      const pionDziobu = s.zadanyKat && !strefa ? R[6] : 0;
      // prędkość z odlotu zostaje, dopóki okręt jest na ciągu
      const v3 = Math.sqrt(b.vel.x * b.vel.x + b.vel.y * b.vel.y + b.vel.z * b.vel.z);
      if (strefa) s.ped = H.t < 1 ? v3 : 0;
      pedOdlotu(s, v3, wejL.naprzod, DT);
      // stocznia wojskowa: limit tylko dla sterów gracza; dopalacz go przełamuje, automat napędu leci po swojemu
      const limit = strefa || nap?.stery || s.ped > 0 ? 0 : limitStoczni(this.ring, b.pos, s.spec.maxSpeed * s.naped.stanceLimit), vPrzed = limit ? Math.sqrt(s.vx * s.vx + s.vy * s.vy) : 0;
      krokLotu(s, wejL, DT, szybowanie, pionDziobu);
      if (limit) { if (!s.dopalacz) trzymajLimit(s, vPrzed, limit, DT); if (limit < 1.2 * PREDKOSC_STOCZNI.maks) this.limitPredkosci = PREDKOSC_STOCZNI.maks; }
      if (strefa) sterPionowy(strefa, s, wejL, DT);
      else if (this.powrotPlaszczyzny) this._powrot(s, wejL, b, vz0, R);
      // ster dysz (obraz): przyspieszenia z modelu lotu w udziałach tabeli — pion (+ w górę; utrzymanie wysokości
      // też pracuje dyszami), bok (Q / E), obrót (A / D i hamowanie obrotu)
      { const sd = this.sterDysz, cl = (v) => (v < -1 ? -1 : v > 1 ? 1 : v);
        const glownyPion = pionDziobu && s.ciagGlowny && !wejL.gora && !wejL.dol;
        const pion = cl(strefa ? strefa.pion : glownyPion ? 0 : (s.vz - vz0) / DT / PION.przysp);
        const bok = (wejL.bokL ? 1 : 0) - (wejL.bokP ? 1 : 0);
        // Pion i bok pilota są względem horyzontu, dysze względem kadłuba.
        // Na plecach R otwiera górne dysze, na boku odpowiednią burtę.
        const roll = strefa ? strefa.stan.przechyl : Math.atan2(R[7], R[8]);
        const c = Math.cos(roll), f = Math.sin(roll);
        sd.pion = cl(c*pion - f*bok);
        sd.bok = cl(f*pion + c*bok);
        // kurs z dysz: udział osi Z (razem z A / D) dokłada `_dyszeObrotu`; tabela — z przyrostu tempa kursu
        sd.obrot = s.alfaKursu ? 0 : cl((s.omega - om0) / DT / Math.max(1e-6, s.spec.turnAccel * Math.PI / 180)) * c; }
      if (!strefa) { b.vel.x = s.vx; b.vel.y = s.vy; b.vel.z = s.vz; b.angVel.z = s.omega; }
      }
      krokRewersu(s, DT, sterowanie && !nap?.kinematyka, strefa);
      if (strefa) {
        zastosujLot(strefa, this.gracz, s, sterowanie, DT, LOT_3D.poziomuj);
        if (strefa.stan.wbity) krokWbity(strefa, this.gracz, DT, wejL.gora || wejL.naprzod || wejL.wstecz || wejL.bokL || wejL.bokP); else strefa.zaryty = false;
        this._dyszeObrotu(s);
        if (strefa.stan.naGruncie || strefa.stan.rozbity) {
          this.sterDysz.pion = this.sterDysz.bok = this.sterDysz.obrot = this.sterDysz.pochyl = this.sterDysz.beczka = 0;
        }
        if (strefa.nowaKolizja) {
          strefa.nowaKolizja = false;
          this.wnetrznosci.uderzenieWGrunt(this.gracz, strefa.stan, strefa.podwozie);
        }
      }
      else {
      // ze ścianami ringu pole miasta trzyma okręt już tylko nad wodą: mury, grunt i budowle są twarde (`ring/stan.js`)
      if (this.miastoB !== null && !nap?.kinematyka) this.miastoB.krok(this.gracz.model.ramaM, this.gracz.d.obrys, b.vel, b.pos, this.ring !== null);
      if (nap?.tor) obrotToru(b, nap, this.sterDysz);
      else if (nap?.reczny3D) {
        obrotHipera(nap.reczny3D, b, this.gracz.model.D.config, DT);
        s.ped = 0;
        s.hamowanieHipera = !nap.duch && this.wejscie.wstecz;
      }
      else if (sterowanie) { obrocKadlub(s,b,LOT_3D.poziomuj,DT,null,this.gracz.model.D._refreshRot(b)); this._dyszeObrotu(s); }
      }
      // integrate w silniku belek tłumi wszystkie trzy składowe. Przy
      // następnym odczycie odejmujemy tylko pozostały obrót od beczki.
      if (s.obrotZ) s.obrotZ *= Math.exp(-this.gracz.model.D.config.angularDamping * DT);
      const w = wejL;
      if (sterowanie && (s.ciagGlowny || w.lewo || w.prawo || w.bokL || w.bokP || w.wstecz || w.gora || w.dol ||
        w.dziobGora || w.dziobDol || w.beczkaL || w.beczkaP || Math.abs(b.angVel.x)+Math.abs(b.angVel.y)+Math.abs(s.obrotZ)>0.001))
        this.gracz.model.D.wake(b, this.gracz.model.D.config.wakeHoldFrames);
      tLot = performance.now() - a;
    }
    // Fale i osypująca się ziemia żyją dalej także wtedy, gdy okręt już odleciał.
    this.planeta21?.osrodek?.krok(DT);
    // Po utracie sterowności ciała wraku uderzają w teren niezależnie.
    if (this.gracz?.zniszczony && this.planeta21?.stan.rozbity)
      krokWraku(this.planeta21, this.gracz, DT);
    { const a = performance.now(); this.spadanie.krok(DT); st.spadanieMs = performance.now() - a; }
    if (T.aktywny) T.przewiduj(DT);
    krokPoziomu(this, DT);
    // AI okrętów (krok 5): decyzje w takcie i pilot (stery modelu lotu) — przed krokiem silnika, w miejscu stabilizatorów
    { const a = performance.now(); this.ai.krok(this._krokSwiata); st.aiMs = performance.now() - a; }
    // stabilizatory działających kukieł (przed krokiem silnika: hamują ruch, zanim styk go przeliczy)
    for (const ok of this.kukly) {
      if (ok.ai && ok.ai.steruje) continue;          // pilot AI steruje (ster dysz z pilota)
      if (ok.dzialajacy && shipPowerOn(ok) && engineRunning(ok)) ok.stabilizuj(DT, this.trybStabilizatorow === 'mocne' && this.czas - (ok.ostatniStyk ?? -1e9) < STABILIZATOR.oknoMocnych);
      else { const s2 = ok.ster; s2.x = s2.y = s2.z = s2.obrot = 0; }
    }
    let tS = 0, tSil = 0;
    // AGENT: LICZNIK SILNIKA NIEZALEŻNY OD LICZBY OKRĘTÓW (krok 3 nowej gry): `D.update` dzieli ciała, gdy WSPÓLNY licznik
    // `D._tick` trafi w wielokrotność `splitCheckInterval`, a każdy model podbija go o 1 — chwile rozpadów zależały od liczby
    // okrętów (okręt dodany w biegu daleko zmieniał przebieg pozostałych). Licznik przed krokiem modelu = 2 × krok świata
    // (+1 dla każdego okrętu poza pierwszym): pierwszy widzi tiki nieparzyste, reszta parzyste — dokładnie jak dawniej
    // w scenie z dwoma okrętami (gracz + kukła) i z jednym (testy, demo), a niezależnie od tego, ile okrętów dojdzie.
    // Poprawne tylko bez `D.pairFilter` (filtr par liczy fazę z `_tick + id` — okręty na szkielecie go nie ustawiają);
    // ustawienie filtra wymaga własnej fazy na model.
    const kS = this._krokSwiata++;
    for (let io = 0; io < this.okrety.length; io++) {
      const ok = this.okrety[io];
      ok.model.D._tick = 2 * kS + (io === 0 ? 0 : 1);
      const a = performance.now();
      if (ok === cel && T.aktywny) ok.model.krok(DT, (mod, dt) => { const q = performance.now(); cel.styk.krok(T, dt, PRAWO_BELLATORA, cel.X); tS += performance.now() - q; });
      else ok.model.krok(DT);
      tSil += performance.now() - a;
    }
    if (T.aktywny) T.zakoncz(DT);
    tSil -= tS;
    const b = performance.now();
    // AGENT: duch fizyki pomija styki. Trafienia w szybkim ręcznym hipercruise i na platformie toru nadal się liczą.
    const duch = this.tor?.trzyma || this.tor?.prowadzi || this.dok?.faza || (this.naped && this.naped.wyj.duch) ? this.gracz : null;
    // para pominięta (duch): ślady styku zerowane — inaczej migawka co krok wysyłałaby stare ślady, a iskry sypałyby się przez skok
    for (const p of this.pary) { if (p.A !== duch && p.B !== duch) p.styk.krok(DT, PRAWO_BELLATORA, p.A.X, p.B.X, st.kroki); else p.styk.nSladow = 0; }
    zbierzStykiOkretow(this, duch);      // dźwięk i wstrząs zderzeń okręt–okręt
    if (this.pierscienie !== null) this.pierscienie.krok(this, duch);   // okręty w bryłach lodu
    // statki w ringu przed ścianami: ściana ma ostatnie słowo
    st.ruchRinguMs = st.ringMs = 0;
    if (this.ruchRingu !== null) { const a = performance.now(); this.ruchRingu.krok(this, duch); st.ruchRinguMs = performance.now() - a; }
    this.naped?.gruntLadu?.krok(this, duch);
    if (this.ring !== null) { const a = performance.now(); this.ring.krok(this, duch); st.ringMs = performance.now() - a; }      // okręty i ich odłamy na ścianach ringu
    // kukły w pełnym 3D (12-09, „fizyka 3d”): obrót wygasa ŁAGODNIE we wszystkich osiach (wrak nie kręci się
    // wiecznie), pion i kołysanie zostają z fizyki styku
    // (wraki; działające — stabilizatory)
    { const f = Math.exp(-LOT_3D.gasnieObrotu * DT); for (const ok of this.kukly) { if (ok.dzialajacy || ok.przekroje?.polamany || this.spadanie.spada(ok)) continue; for (const b of ok.model.bodies) { if (b.dead) continue; b.angVel.x *= f; b.angVel.y *= f; b.angVel.z *= f; } } }
    // `ostatniStyk` — styk albo trafienie (poligon, tłumik kukły); `ostatniStykOkretu` — tylko styk okręt ↔ okręt (AI: taran)
    for (const p of this.pary) if (p.styk.stat.kontakty > 0) { p.A.ostatniStyk = p.A.ostatniStykOkretu = this.czas; p.B.ostatniStyk = p.B.ostatniStykOkretu = this.czas; }
    {
      const f = Math.exp(-POLIGON.gasnieRuchu * DT);
      for (const ok of this.kukly) {
        // wrak okrętu z AI dryfuje z pędem (bez poligonu — `AI_OKRETOW.wrakDryfuje`)
        if (ok.dzialajacy || ok.przekroje?.polamany || (ok.ai && ok.ai.wl) || this.spadanie.spada(ok) || this.czas - (ok.ostatniStyk ?? -1e9) < POLIGON.ciszaS) continue;
        for (const b of ok.model.bodies) { if (b.dead) continue; b.vel.x *= f; b.vel.y *= f; b.vel.z *= f; }
      }
    }
    tS += performance.now() - b;
    // praca w doku zmienia szkielet i płyty: przed ramami i płytami, więc obraz i fizyka mają ten sam krok
    if (this.dok !== null) pracujWDoku(this, DT);
    // ramy wszystkich okrętów przed płytami (zderzenia odłamków widzą każdy okręt na końcu kroku)
    for (const ok of this.okrety) ok.model.liczRame();
    const bryly = this.zderzeniaOdlamkow ? this.bryly : null;
    if (bryly) bryly.poKrokuSilnika();
    for (const ok of this.okrety) ok.stan.czesciami = this.lamanie === 'jak2d';
    for (const ok of this.okrety) ok.poKroku(this.czas, ok === cel && T.aktywny ? T : null, !(ok === cel && T.aktywny), bryly);
    if (this.ring !== null) for (const ok of this.okrety) this.ring.krokPlyt(ok, this.czas + DT);   // oderwane płyty odbijają się od ringu
    if (this.sprezystosc) for (const ok of this.okrety) ok.drgania.krok();
    // działający okręt rozbity → wrak (sam)
    for (const ok of this.kukly) if (ok.dzialajacy) { const p = ok.ocenRozbicie(); if (p) { ok.dzialajacy = false; ok.wrakPowod = p; this.wnetrznosci.smierc(ok, p); } }
    // gracz też ginie przez rozpad — tylko z wnętrznościami (bez nich gracz nie bywa wrakiem, jak dotąd)
    if (this.gracz && this.wnetrznosci.wl && !this.gracz.zniszczony) { const p = this.gracz.ocenRozbicie(); if (p) this.wnetrznosci.smierc(this.gracz, p); }
    this.czas += DT;
    // walka: wieże i pociski po kroku okrętów (trafienia jak strzał między krokami)
    // tryb TARCZE gracza → jego tarcza (twardość, odbudowa, przyjmowane obrażenia) przed krokiem tarcz w walce
    // tryb TARCZE → tarcza gracza (rozstrzygnięcia 2026-12-15): ODBUDOWA (× 2,5, krótsza przerwa), przyjmowane obrażenia
    // i twardość — przy włączonych tarczach i żywym graczu, także przy pękniętym polu (jak dawna postawa); SPOWOLNIENIE lotu
    // i POKAZANIE pola (`pokaz`) — tylko przy żywym polu, poza skokiem i hipercruise'em (`_postawaEfekt`)
    if (this.gracz && this.gracz.tarcza) {
      const Tg = this.gracz.tarcza;
      Tg.postawa = !!(this.postawaTarcz && this.tarczeWl && !this.gracz.zniszczony && shipPowerOn(this.gracz));
      Tg.pokaz = !!this._postawaEfekt && !this.gracz.zniszczony;
    }
    { const a = performance.now(); this.walka.krok(); st.walkaMs = performance.now() - a; }
    // myśliwce: mózgi (20 Hz), pilot, start i lądowanie (po walce: trafienia pocisków tego kroku już na maszynach)
    { const a = performance.now(); this.mysliwce.krok(); st.mysliwceMs = performance.now() - a; }
    // bomby: lot i fala wybuchu (po walce, przed wnętrznościami — rdzeń trafiony falą ginie w tym kroku)
    this.bomby.krok();
    if (this.lamanie === 'jak2d') this.lam.krok();
    // wnętrzności: rdzenie (trafienia walki tego kroku, taran), silniki, śmierć od rdzenia
    this.wnetrznosci.krok();
    // śmierć w locie nad planetą: spadek zaczyna się w tym samym kroku, więc migawka nie traci stanu lotu
    if (this.gracz?.zniszczony && this.planeta21) zacznijSpadek(this.planeta21);
    if (this.powrotyFal.n) this.powrotyFal.krok(this.okrety, this.czas);
    if (this.gracz?.zniszczony && this.planeta21?.stan.rozbity)
      krokPlytWraku(this.planeta21, this.gracz.stan, this.czas, DT, st.kroki);
    this.spadanie.poKroku(DT, st.kroki);
    const dt = performance.now() - t0;
    st.kroki++; st.fizMs = dt; if (dt > st.fizMax) st.fizMax = dt;
    st.stykMs = tS; st.silnikMs = tSil; st.lotMs = tLot;
    let bel = 0, pl = 0; for (const ok of this.okrety) { bel += ok.t.belki; pl += ok.t.plyty; }
    st.belkiMs = bel; st.plytyMs = pl;
    return dt;
  }

  /**
   * Taran w pierwszą kukłę: 'prawa' (prawa burta, −Y — strona, z której nadlatuje gracz; lewą zasłania następna kukła),
   * 'lewa' (+Y), 'dziob', 'rufa'; prędkość względna v [j/s].
   * tryb 'okret' — gracz ustawiony przed burtą i rozpędzony; 'bryla' — sztywny taran.
   */
  taranuj(v, strona) {
    const cel = this.cel, rm = cel.model.ramaM, R = rm.R, ob = cel.d.obrys;
    // z góry / od spodu (lot 3D): gracz nad / pod środkiem celu, równolegle do niego, z prędkością pionową ∓ v
    if ((strona === 'gora' || strona === 'dol') && this.trybTaranu === 'okret' && this.gracz) {
      const g = this.gracz, sg = strona === 'gora' ? 1 : -1, b0 = cel.model.bodies[0];
      const yaw = Math.atan2(R[3], R[0]);
      const odstep = 12 + v * 0.35;
      // środek ciała gracza: od środka ciała celu o (wierzch celu + spód gracza) w górę albo (spód celu + wierzch gracza) w dół
      const dzc = sg > 0 ? ob.z1 - g.d.obrys.z0 + odstep : ob.z0 - g.d.obrys.z1 - odstep;
      const c = Math.cos(yaw), s = Math.sin(yaw), cg = g.d.com;
      const bx = b0.pos.x, by = b0.pos.y, bz = b0.pos.z + dzc;
      g.ustawPoze(bx - (c * cg[0] - s * cg[1]), by - (s * cg[0] + c * cg[1]), bz - cg[2], yaw, b0.vel.x, b0.vel.y, b0.vel.z - sg * v);
      this.taran.aktywny = false;
      return { v, strona, tryb: 'okret', yaw, pion: -sg };
    }
    const kier = { prawa: { p: [0, -1, 0], d: [0, 1, 0] }, lewa: { p: [0, 1, 0], d: [0, -1, 0] }, dziob: { p: [1, 0, 0], d: [-1, 0, 0] }, rufa: { p: [-1, 0, 0], d: [1, 0, 0] } }[strona] || null;
    if (!kier) return null;
    const ax = kier.p[0] !== 0 ? 0 : 1;
    const brzeg = ax === 0 ? (kier.p[0] > 0 ? ob.x1 : ob.x0) : (kier.p[1] > 0 ? ob.y1 : ob.y0);
    const px = ax === 0 ? brzeg : 0, py = ax === 1 ? brzeg : 0;
    const dwx = R[0] * kier.d[0] + R[1] * kier.d[1], dwy = R[3] * kier.d[0] + R[4] * kier.d[1];
    const dl = Math.hypot(dwx, dwy) || 1, dx = dwx / dl, dy = dwy / dl;
    const pw = cel.model.zRamy(px, py, 0, [0, 0, 0]);
    const odstep = 12 + v * 0.35;
    const yaw = Math.atan2(dy, dx);
    const b0 = cel.model.bodies[0];
    if (this.trybTaranu === 'okret' && this.gracz) {
      // gracz przed burtą kukły, dziobem w nią, z prędkością względną v (lot przejmuje od następnego kroku)
      const g = this.gracz, czubek = g.d.obrys.x1 + g.d.com[0];
      const z = rm.o[2] - cel.d.com[2];
      g.ustawPoze(pw[0] - dx * (czubek + odstep), pw[1] - dy * (czubek + odstep), z, yaw, b0.vel.x + dx * v, b0.vel.y + dy * v);
      this.taran.aktywny = false;
      return { v, strona, tryb: 'okret', yaw };
    }
    const T = this.taran;
    const z = rm.o[2] - cel.d.com[2];
    T.ustaw(pw[0] - dx * (T.max[0] + odstep), pw[1] - dy * (T.max[0] + odstep), z, yaw, b0.vel.x + dx * v, b0.vel.y + dy * v);
    T.aktywny = true;
    return { v, strona, tryb: 'bryla', start: [T.pos[0], T.pos[1]], yaw };
  }

  /**
   * Strzał promieniem w świecie (o, d — jednostkowy): najbliższe trafienie w kukłach (gracz pomijany).
   * Zwraca wynik prawa obrażeń z `okret`, albo { trafienie: false }.
   */
  strzelSwiat(bronId, ox, oy, oz, dx, dy, dz) {
    const bron = BRONIE[bronId];
    if (!bron) return null;
    const t0 = performance.now();
    let best = null, bestT = Infinity, bestOk = null, bestD = null;
    const o = [0, 0, 0];
    for (const ok of this.kukly) {
      const m = ok.model, R = m.ramaM.R;
      m.doRamy(ox, oy, oz, o);
      const ddx = R[0] * dx + R[3] * dy + R[6] * dz, ddy = R[1] * dx + R[4] * dy + R[7] * dz, ddz = R[2] * dx + R[5] * dy + R[8] * dz;
      const traf = this._promien(ok, o[0], o[1], o[2], ddx, ddy, ddz);
      if (traf && traf.t < bestT) { bestT = traf.t; best = traf; bestOk = ok; bestD = [ddx, ddy, ddz]; }
    }
    const tT = performance.now();
    // tarcze kukieł: pole przed płytami zatrzymuje strzał (obrażenia broni do HP tarczy, zdarzenie trafienia pola)
    if (this.walka && this.tarczeWl) {
      const p = this.walka.promienWPola(this.kukly, ox, oy, oz, dx, dy, dz, best ? bestT : 1e6);
      if (p && (!best || p.t < bestT)) {
        const kl = KLASA_BRONI_TESTOWEJ[bronId] ?? 1;
        this.walka.trafTarcze(p.ok, p.x, p.y, p.z, bron.obrazenia, kl, bron.wybuch > 0 ? 1 : 0, -1, ox + dx * p.t, oy + dy * p.t, oz + dz * p.t, -1);
        return { trafienie: false, tarcza: true, okretTarczy: p.ok, msPromien: tT - t0 };
      }
    }
    if (!best) return { trafienie: false, msPromien: tT - t0 };
    return this._trafienie(bestOk, best, bron, bestD, t0, tT);
  }

  /** Strzał w ramie M pierwszej kukły (narzędzia: punkt modelu i kierunek). */
  strzelM(bronId, ox, oy, oz, dx, dy, dz, okret = null) {
    const bron = BRONIE[bronId];
    if (!bron) return null;
    const cel = okret || this.cel, t0 = performance.now();
    const traf = this._promien(cel, ox, oy, oz, dx, dy, dz);
    const tT = performance.now();
    if (!traf) return { trafienie: false, msPromien: tT - t0 };
    return this._trafienie(cel, traf, bron, [dx, dy, dz], t0, tT);
  }

  /**
   * Promień w okręt (rama M): najbliższe trafienie PŁYTY / części (`promienWObiekty`) albo BELKI szkieletu
   * (`promienWBelki` — kapsuła z przekrojem; „co widać, to trzyma”: przez dziurę bez płyt trafia się w belki).
   * Wynik niesie tor (ro, rd) do cięcia belek.
   */
  _promien(ok, ox, oy, oz, dx, dy, dz) {
    ok.stan.pozyWolnychDoPromienia(ok.model);       // płyty w locie: pozy z lotu analitycznego (obraz liczy je na karcie)
    const tp = promienWObiekty(ok.stan, ok.d.glb.trafienia, ox, oy, oz, dx, dy, dz,
      (o) => ok.stan.stan[o] >= 2 || (ok.stan.stan[o] === 1 && !ok.stan.lotAktywny(o)));
    const tb = promienWBelki(ok.sz, ok.X, ok.zerw, ox, oy, oz, dx, dy, dz);
    let traf = tp;
    if (tb && (!tp || tb.t < tp.t)) traf = { o: -1, belka: tb.e, t: tb.t, x: tb.x, y: tb.y, z: tb.z, nx: -dx, ny: -dy, nz: -dz };
    if (traf) { traf.ro = [ox, oy, oz]; traf.rd = [dx, dy, dz]; }
    return traf;
  }

  _trafienie(ok, traf, bron, d, t0, tT) {
    const w = strzal(ok.model, ok.stan, ok.X, traf, bron, d[0], d[1], d[2], this.czas, this.lamanie === 'jak2d' && kraterBroni(bron) !== null);
    ok.ostatniStyk = ok.ostatnieTrafienie = this.czas;
    // belki szkieletu na torze pocisku (energia, która przeszła przez płyty) i w promieniu wybuchu
    if (traf.ro) {
      const E = w.reszta;
      const hpTab = ok.hpBelek || (ok.hpBelek = new Float32Array(ok.sz.a.length).fill(NaN));
      // wnętrzności: wejście toru w komorę reaktora → energia, która do niej doszła (po płycie i belkach przed nią)
      const tR = E > 0 ? this.wnetrznosci.tRdzenia(ok, traf.ro, traf.rd) : NaN;
      const r = belkiStrzalu(ok.sz, ok.X, ok.zerw, ok.d.twardosc || 1, bron, E, traf.ro[0], traf.ro[1], traf.ro[2], traf.rd[0], traf.rd[1], traf.rd[2], 0, traf.x, traf.y, traf.z, hpTab, tR);   // tor od początku: trafiony bywa odłam w środku kadłuba
      w.rdzen = this.wnetrznosci.poTrafieniu(ok, bron, r.przyRdzeniu, traf.x, traf.y, traf.z);
      w.belkiZerwane = ok.model.zerwijBelki(r.belki);
      for (const e of r.belki) ok.zerw[e] = 1;
    }
    if (this.lamanie === 'jak2d') this.lam.trafienie(ok, traf, bron, d);
    const tK = performance.now();
    ok.wymusBelki = true; ok.liniaBrudna = true; ok.brylyBrudne = true;
    const R = ok.model.ramaM.R;
    w.nSw = [R[0] * traf.nx + R[1] * traf.ny + R[2] * traf.nz, R[3] * traf.nx + R[4] * traf.ny + R[5] * traf.nz, R[6] * traf.nx + R[7] * traf.ny + R[8] * traf.nz];
    w.ms = tK - t0; w.msPromien = tT - t0; w.msPrawo = tK - tT;
    w.traf = traf; w.okret = ok;
    return w;
  }

  /** Pęd całości — kontrola zachowania. */
  ped() {
    const p = [0, 0, 0];
    for (const ok of this.okrety) { const q = ok.model.ped(); p[0] += q[0]; p[1] += q[1]; p[2] += q[2]; }
    if (this.taran.aktywny) { const q = this.taran.ped(); p[0] += q[0]; p[1] += q[1]; }
    return p;
  }
}
