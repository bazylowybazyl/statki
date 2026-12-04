// Generator statków 3D — fizyka okrętu: WARIANTY STYKU i PILOT NPC (moduł czysty: bez three, bez DOM; działa w Node).
//
// Prawo kontaktu v2 gry (`src/game/destructorBeams3D.js` `_contactV2`, nastawy `HULL_BODY_CONFIG` → `HullBodies.init`)
// liczy się w demie bez zmian w `src/`: wariant to NADPISANIE pól konfiguracji silnika (`HullBodies.engine.config`) na
// czas sesji dema — gra ma własny proces i swoje nastawy. „gra” = nastawy gry (zapamiętane przy pierwszym przełączeniu).
//
// Pokrętła prawa kontaktu v2 (pomiar i opis: .tmp/statki-3d/styk/):
//  - GŁĘBOKOŚĆ ZGNIOTU przy danej prędkości: granica plastyczności frontu
//      jYield = crushStrength · min(pancerz A, pancerz B) · masa węzła lżejszego / komórka · szerokość frontu · dt;
//    impuls potrzebny do zatrzymania zbliżania (jReq = (1 + restitution) · v · masa zredukowana) ponad jYield = zgniot
//    nadmiaru. Mniejsze crushStrength albo pancerz → zgniot zaczyna się przy mniejszej prędkości i sięga głębiej.
//    Podział zgniotu między ciała: (masa drugiego / suma)^crushMassBias / pancerz². Przesunięcie węzła na styk ≤
//    crushMaxCells komórek, co najmniej droga zbliżania w kroku × crushTravelMul. Pękanie belek przy zgniocie:
//    globalBreakMul (próg zerwania × to — mniej = łatwiej pęka, kadłub rozpada się na części).
//  - ODBICIE (prędkość rozejścia po styku): restitution (sprężysty styk poniżej granicy), korekta położenia przenikania
//    separationPercent (część penetracji na krok, przy zgniocie × (1 − crushTransfer)) i — największe — PĘD ZGNIATANYCH
//    WĘZŁÓW: węzeł frontu dostaje prędkość taranu, belki ciągną za nim resztę ciała lżejszego, które po styku jedzie
//    szybciej niż taranujący (pancernik w mały okręt 800 j/s: mały o 62–65 j/s szybciej).
//  - WARIANT „bez odbicia” (`bezOdbicia`): `restitution` 0 tylko w zgniocie (opis przy wariancie).
//  - TARCIE I SKLEJANIE: friction (impuls styczny ≤ friction · impuls normalny); sklejania (spawu po zgniocie) prawo nie
//    ma — po styku ciała łączy tylko tarcie i dalsze zbliżanie.
import { HullBodies, HULL_BODY_CONFIG } from '../../../src/game/hullBodies.js';

/**
 * Warianty (nadpisania pól konfiguracji silnika; `pancerz` — mnożnik pancerza zderzeń ciał dema). Wartości z pomiaru
 * `.tmp/statki-3d/styk/` (opis w wyniku zadania D).
 */
export const WARIANTY_STYKU = Object.freeze({
  gra: Object.freeze({ nazwa: 'jak w grze', silnik: Object.freeze({}), pancerz: 1 }),
  miekki: Object.freeze({
    nazwa: 'miękki',
    silnik: Object.freeze({ restitution: 0, separationPercent: 0.35, friction: 0.9 }),
    pancerz: 1, klej: 0.12,
  }),
  taran: Object.freeze({
    nazwa: 'taran',
    silnik: Object.freeze({ crushMaxCells: 2, globalBreakMul: 0.35 }),
    pancerz: 1, zgniotSzybki: Object.freeze({ prog: 200, crushStrength: 80000 }),
  }),
  // BANAN (pomiar .tmp/statki-3d/banan/, wariant E3): cel taranowany w środek zagina się wokół dziobu zamiast dostać
  // szczelinę. Przy szybkim zbliżaniu (> prog) niższa granica zgniotu, mocniejsze belki i BEZ zmęczenia belek
  // (plasticFatigue 0 — przeciążona belka pękała po kilku krokach mimo progu zerwania, węzeł bez belek ginął i środek
  // burty wypadał), szerszy obszar solvera (próg ruchu 0,1·cs, 16 kroków ciszy). Wolne pchanie — jak w grze.
  // BEZ ODBICIA (pomiar `.tmp/statki-3d/para/narz/drgania-fizyki.mjs`, 2026-12-03): w ciągłym styku z ciężkim taranującym
  // taranowany okręt drga jako całość z okresem 2 kroków (30 Hz; autokorelacja przyspieszeń z sąsiednim krokiem −0,64) —
  // przestrzał korekty przenikania i odbicie co krok. Przy zbliżaniu w styku (> prog 20 j/s — cały zgniot, także długie
  // dopychanie po uderzeniu; z progiem 200 jak „taran” zostaje połowa drgania: 1,29) `restitution` 0, reszta nastaw gry
  // (granica zgniotu gry); spoczynek i rozchodzenie się — jak w grze. Flagowiec → Bellator 800 j/s: drganie 1,58 → 0,97
  // j./krok², okres 2 kroków znika, Bellator traci 281 komórek zamiast 315; Bellator → frachtowiec M: 0,355 → 0,298,
  // 114 zabitych zamiast 121.
  bezOdbicia: Object.freeze({
    nazwa: 'bez odbicia',
    silnik: Object.freeze({}),
    pancerz: 1,
    zgniotSzybki: Object.freeze({ prog: 20, crushStrength: HULL_BODY_CONFIG.crushStrength, plus: Object.freeze({ restitution: 0 }) }),
  }),
  banan: Object.freeze({
    nazwa: 'banan',
    silnik: Object.freeze({}),
    pancerz: 1,
    zgniotSzybki: Object.freeze({
      prog: 200, crushStrength: 15000,
      plus: Object.freeze({
        globalBreakMul: 2.5, plasticFatigue: 0, plasticRate: 0.25, mountMinSupportRatio: 0.05,
        activeMotionThreshold: 0.1 * HULL_BODY_CONFIG.cellPx, activeSettleFrames: 16,
      }),
    }),
  }),
});
export const KOLEJNOSC_STYKU = Object.freeze(['gra', 'miekki', 'taran', 'banan', 'bezOdbicia']);

let _baza = null, _biezacy = 'gra';
/** Klucze nadpisywane przez którykolwiek wariant (także zgniot szybki: crushStrength + pola `plus`). */
const KLUCZE = [...new Set(Object.values(WARIANTY_STYKU).flatMap((w) => [...Object.keys(w.silnik),
  ...(w.zgniotSzybki ? ['crushStrength', ...Object.keys(w.zgniotSzybki.plus || {})] : [])]))];

/** Przełącza wariant styku w silniku (globalnie dla wszystkich ciał dema). Zwraca nazwę wariantu. */
export function ustawStyk(nazwa) {
  HullBodies.init();
  const cfg = HullBodies.engine.config;
  if (!_baza) { _baza = {}; for (const k of KLUCZE) _baza[k] = cfg[k]; }
  const w = WARIANTY_STYKU[nazwa] || WARIANTY_STYKU.gra;
  for (const k of KLUCZE) cfg[k] = k in w.silnik ? w.silnik[k] : _baza[k];
  _biezacy = WARIANTY_STYKU[nazwa] ? nazwa : 'gra';
  return _biezacy;
}
export function biezacyStyk() { return _biezacy; }
/** Liczba styków węzłów w ostatnim kroku silnika (wszystkie pary). */
export function kontaktyKroku() { return HullBodies.perf.lastContacts || 0; }
/** Nastawy gry (przed pierwszym przełączeniem — bieżące wartości silnika). */
export function nastawyGry() {
  HullBodies.init();
  const cfg = HullBodies.engine.config, o = {};
  for (const k of KLUCZE) o[k] = _baza ? _baza[k] : cfg[k];
  return o;
}

/**
 * MAŁE ODŁAMY JAKO KAWAŁKI 3D (przełącznik strony „małe → kawałki 3D”, opis przy ODLAMKI w `dema/statki-3d.js`): próg
 * odłamu silnika `splitMinNodes` (gra: 4) podniesiony do `PROG_ODLAMU` na czas sesji dema — wyspa rozpadu mniejsza niż
 * próg nie zostaje ciałem (słupem na całą wysokość okrętu: obrys komórek × wysokość, ruch tylko w płaszczyźnie gry),
 * tylko silnik niszczy jej węzły jak drobnicę rozpadu (`destructorBeams3D.js`, `processSplits`: `splitDestroyedSmall`),
 * każdy z prędkością węzła; `cialo.js` znakuje te komórki (`StanCiala.odlam`), a złom stylu 6 (`zlom.js`,
 * `maleOdlamy`) robi z nich kawałki 3D (góra, dół, wnętrze) w locie z prędkością odłamu. Okruch wraku poniżej progu
 * (`dissolveCrumbWreck` w `hullBodies.js`) — ten sam próg. Wyłączenie wraca do wartości silnika sprzed pierwszego
 * włączenia. Wartość dobrana pomiarem (`.tmp/statki-3d/odlamki/male-node.mjs`).
 */
export const PROG_ODLAMU = 32;
let _progBaza = null;
export function ustawMaleOdlamy(wl, prog = PROG_ODLAMU) {
  HullBodies.init();
  const cfg = HullBodies.engine.config;
  if (_progBaza === null) { _progBaza = cfg.splitMinNodes; cfg._splitMinNodesGry = _progBaza; }
  cfg.splitMinNodes = wl ? Math.max(_progBaza, prog | 0) : _progBaza;
  return cfg.splitMinNodes;
}

/**
 * Pancerz zderzeń ciał okrętu (`cialo.js`: okręt + wraki) × mnożnik wariantu — pancerz bazowy zapamiętany na ciele
 * (`_pancerzBaza`), więc przełączanie w tę i z powrotem nie kumuluje.
 */
export function pancerzCiala(cialo, nazwa) {
  const w = WARIANTY_STYKU[nazwa] || WARIANTY_STYKU.gra;
  for (const e of cialo.encje) {
    const b = e.beamHull && e.beamHull.entity === e ? e.beamHull.body : null;
    if (!b) continue;
    if (!(b._pancerzBaza > 0)) b._pancerzBaza = b.collisionArmor;
    b.collisionArmor = b._pancerzBaza * w.pancerz;
  }
}

const _encjeA = [], _encjeB = [];
/**
 * KLEJ STYKU (wariant „miękki”, po stronie dema — prawo kontaktu gry go nie ma): para okrętów w styku (`HullBodies.
 * hasContact` dowolnego ciała jednego rodu z dowolnym ciałem drugiego — okno 0,1 s gry) traci prędkość względną środków
 * mas rodów ze stałą czasową `tau` [s], z zachowaniem pędu (masy zderzeń ciał). Bez obrotu. Wołać przed krokiem silnika.
 * Zwraca true, gdy para jest w styku.
 */
export function klejStyku(cA, cB, dt, tau) {
  if (!(tau > 0)) return false;
  _encjeA.length = 0; _encjeB.length = 0;
  for (const e of cA.encje) if (zywa(e)) _encjeA.push(e);
  for (const e of cB.encje) if (zywa(e)) _encjeB.push(e);
  let styk = false;
  for (let i = 0; i < _encjeA.length && !styk; i++) for (let j = 0; j < _encjeB.length; j++) {
    if (HullBodies.hasContact(_encjeA[i], _encjeB[j]) || HullBodies.hasContact(_encjeB[j], _encjeA[i])) { styk = true; break; }
  }
  if (!styk) return false;
  let mA = 0, pxA = 0, pyA = 0, xA = 0, yA = 0, mB = 0, pxB = 0, pyB = 0, xB = 0, yB = 0;
  for (const e of _encjeA) { const m = e.beamHull.body.mass; mA += m; pxA += m * e.vx; pyA += m * e.vy; xA += m * e.x; yA += m * e.y; }
  for (const e of _encjeB) { const m = e.beamHull.body.mass; mB += m; pxB += m * e.vx; pyB += m * e.vy; xB += m * e.x; yB += m * e.y; }
  if (!(mA > 0 && mB > 0)) return true;
  let rx = pxA / mA - pxB / mB, ry = pyA / mA - pyB / mB;
  // tylko ROZCHODZENIE SIĘ (składowa prędkości względnej wzdłuż kierunku środek B → środek A, gdy dodatnia): zbliżanie
  // i zgniot liczy silnik jak w grze, ślizg wzdłuż burt — tarcie silnika
  let nx = xA / mA - xB / mB, ny = yA / mA - yB / mB;
  const dl = Math.sqrt(nx * nx + ny * ny);
  if (!(dl > 1e-6)) return true;
  nx /= dl; ny /= dl;
  const s = rx * nx + ry * ny;
  if (!(s > 0)) return true;
  rx = nx * s; ry = ny * s;
  const f = 1 - Math.exp(-dt / tau);
  // Δv_A = −f · r · mB / (mA + mB), Δv_B = +f · r · mA / (mA + mB) — pęd zachowany
  const kA = f * mB / (mA + mB), kB = f * mA / (mA + mB);
  for (const e of _encjeA) { e.vx -= rx * kA; e.vy -= ry * kA; }
  for (const e of _encjeB) { e.vx += rx * kB; e.vy += ry * kB; }
  return true;
}
/**
 * ZBLIŻANIE SIĘ dwóch okrętów (rodów: okręt + wraki) [j/s]: składowa prędkości względnej środków mas wzdłuż kierunku
 * środek B → środek A ze znakiem „zbliżają się” (> 0). Bez alokacji.
 */
export function zblizanie(cA, cB) {
  let mA = 0, pxA = 0, pyA = 0, xA = 0, yA = 0, mB = 0, pxB = 0, pyB = 0, xB = 0, yB = 0;
  for (const e of cA.encje) { if (!zywa(e)) continue; const m = e.beamHull.body.mass; mA += m; pxA += m * e.vx; pyA += m * e.vy; xA += m * e.x; yA += m * e.y; }
  for (const e of cB.encje) { if (!zywa(e)) continue; const m = e.beamHull.body.mass; mB += m; pxB += m * e.vx; pyB += m * e.vy; xB += m * e.x; yB += m * e.y; }
  if (!(mA > 0 && mB > 0)) return 0;
  const nx = xA / mA - xB / mB, ny = yA / mA - yB / mB, dl = Math.sqrt(nx * nx + ny * ny) || 1;
  return -((pxA / mA - pxB / mB) * nx + (pyA / mA - pyB / mB) * ny) / dl;
}

/**
 * ZGNIOT SZYBKI (wariant „taran”): granica plastyczności wariantu (`zgniotSzybki.crushStrength`) tylko przy zbliżaniu
 * szybszym niż `zgniotSzybki.prog` [j/s] — taran przy prędkościach lotu; wolne pchanie i dobijanie zostają przy granicy
 * gry (niższa granica przy wolnym pchaniu gniotła front co krok i węzły drgały ~4× częściej — pomiar d2). Wołać przed
 * krokiem silnika (para okrętów sceny). Zwraca true, gdy w tym kroku działa granica wariantu.
 * Pola `zgniotSzybki.plus` (wariant „banan”) przełączają się tak samo: przy szybkim zbliżaniu wartości wariantu, przy
 * wolnym — wartości bazowe wariantu (jego `silnik`, inaczej nastawy gry).
 */
export function zgniotSzybki(cA, cB) {
  const w = WARIANTY_STYKU[_biezacy], z = w && w.zgniotSzybki;
  if (!z) return false;
  const cfg = HullBodies.engine.config;
  const szybko = zblizanie(cA, cB) > z.prog;
  cfg.crushStrength = szybko ? z.crushStrength : (_baza ? _baza.crushStrength : cfg.crushStrength);
  if (z.plus) {
    for (const k in z.plus) {
      if (szybko) cfg[k] = z.plus[k];
      else if (k in w.silnik) cfg[k] = w.silnik[k];
      else if (_baza) cfg[k] = _baza[k];
    }
  }
  return szybko;
}
/**
 * Czy ciało nr okrętu `cialo` (encja `cialo.encje[nr]`) ma styk z jakimkolwiek innym żywym ciałem okrętów `ciala`
 * (okno styku silnika `HullBodies.hasContact`, w obie strony). Koziołkowanie odłamów (`fizyka/koziol.js`). Bez alokacji.
 */
export function maStykCiala(cialo, nr, ciala) {
  const e = cialo.encje[nr];
  if (!zywa(e)) return false;
  for (let i = 0; i < ciala.length; i++) {
    const E = ciala[i].encje;
    for (let j = 0; j < E.length; j++) {
      const f = E[j];
      if (f === e || !zywa(f)) continue;
      if (HullBodies.hasContact(e, f) || HullBodies.hasContact(f, e)) return true;
    }
  }
  return false;
}
function zywa(e) {
  const h = e && e.beamHull;
  return !!h && h.entity === e && !!h.body && !h.body.dead && h.body.activeNodes > 0 && !h.solid3D;
}

/** Osiągi pancernika (src/data/shipFlightSpecs.js, battleship) — pilot NPC dema. */
export const LOT_NPC = Object.freeze({ decel: 400, turnAccel: 34 * Math.PI / 180, tau: 0.3 });

/**
 * PILOT NPC dema: okręt bez rozkazu w grze (`stepShipFlight`, intencja bez celu — prędkość zadana 0) hamuje dryf
 * regulatorem prędkości (stała czasowa tau, nie szybciej niż decel) i wytraca obrót przyspieszeniem kątowym turnAccel.
 * Działa na encji gry okrętu (vx, vy, angVel — przed krokiem silnika, jak lot gry przed `HullBodies.step`); wraki
 * dryfują jak w grze (tarcie wraków silnika). `czekajNaStyk` — taranujący trzyma prędkość do pierwszego styku.
 * `poStyku` — taranujący trzyma prędkość przez CAŁY styk (jak okręt gracza z ciągiem: hamowanie w trakcie zgniotu
 * osłabiało taran — po pierwszym styku pilot brał 400 j/s² i mały tracił w przeglądarce ~13% zamiast 18–21% jak w grze);
 * włącza się po `cisza` krokach bez styku po pierwszym styku albo najpóźniej `limit` kroków po nim (styk z odłamkami).
 * @param {object} cialo  cialo.js (pole `okret` — encja) albo bryła
 * @param {{ czekajNaStyk?: boolean, poStyku?: boolean, cisza?: number, limit?: number, lot?: object }} [o]
 */
export function pilotNpc(cialo, o = {}) {
  const L = o.lot || LOT_NPC;
  const cisza = o.cisza > 0 ? o.cisza : 30, limit = o.limit > 0 ? o.limit : 240;
  let byl = false, bez = 0, od = 0;
  const p = {
    aktywny: !o.czekajNaStyk && !o.poStyku,
    /** Krok pilota przed krokiem silnika; `styk` — w tym kroku para jest w styku (taranujący włącza się po nim). */
    krok(dt, styk = false) {
      if (!p.aktywny) {
        if (o.poStyku) {
          if (styk) { byl = true; bez = 0; } else if (byl) bez++;
          if (byl) od++;
          if (!(byl && (bez >= cisza || od >= limit))) return;
          p.aktywny = true;
        } else if (styk) p.aktywny = true; else return;
      }
      const e = cialo.okret;
      if (!e || !e.beamHull || e.beamHull.entity !== e || e.beamHull.body.dead) return;
      const vx = Number(e.vx) || 0, vy = Number(e.vy) || 0;
      const v = Math.sqrt(vx * vx + vy * vy);
      if (v > 1e-6) {
        const dv = Math.min(v, v / L.tau * dt, L.decel * dt);
        const k = (v - dv) / v;
        e.vx = vx * k; e.vy = vy * k;
      }
      const w = Number(e.angVel) || 0, dw = L.turnAccel * dt;
      e.angVel = Math.abs(w) <= dw ? 0 : w - Math.sign(w) * dw;
    },
  };
  return p;
}
