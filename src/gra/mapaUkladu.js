// ============================================================
// NOWA GRA — MAPA UKŁADU SŁONECZNEGO (moduł czysty). Te same stałe i rachunek co stara gra (`makeSolarPlanets`,
// `computeWorldDiameter`, `alignWorldToCenter` w tagu `checkpoint-stara-gra-2026-12-13`): `buildSystemMap` z pasem
// z `BELT_DEFINITIONS`, skalą planet `DEFAULT_PLANET_SCALE`, kątami z ziarna świata — żeby ruch statków (ruch v2) dało się
// podpiąć później bez zmian w danych. Słońce w środku świata (WORLD.w / 2).
// Ziarno: `?ziarno=` albo stałe ZIARNO_STARTU (krok 1 nie ma zapisu — świat ma być powtarzalny dla zrzutów i ocen).
// SKALA UKŁADU ×10 (decyzja użytkownika 2026-12-14: „X10” — `SKALA_UKLADU_DOMYSLNA`; przełącznik „Skala układu” F2 ×1 / ×5 / ×10
// zostaje do obejrzenia przeliczenia; `?orbity=N` tylko narzędzia): JEDNO miejsce
// skali — jednostka AU mapy × N, więc odległości planet od Słońca i promienie oraz szerokości pól pasa (pas liczy się
// z `auInWorldUnits`) rosną N razy; rozmiary planet, ringów i Słońca, księżyce przy planetach, start przy ringu Ziemi
// i kukły — bez zmian. Prędkości warpa i hipercruise'u × N dostaje rdzeń napędu (`skalaOrbit` w rozkazie `kule`), far
// kamery — `start.js`. Bez parametru (N = 1) układ bit w bit jak dotąd (test).
// ============================================================
import { buildSystemMap, SYSTEM_MAP_CONSTANTS, systemMapAngleForSeed, normalizeWorldSeed } from '../data/systemMap.js';
import { BELT_DEFINITIONS, getOutermostBeltEdgeAu } from '../data/asteroidTypes.js';
import { DEFAULT_PLANET_SCALE } from '../config/constants.js';
import { SOL_SYSTEM } from '../data/starSystems.js';
import { computeHaloRingLayout } from '../3d/haloRing/haloRingLayout.js';

export const ZIARNO_STARTU = 20261213;

/** Ziarno świata z adresu (`?ziarno=`) albo stałe. */
export function ziarnoZAdresu(search = '') {
  let v = null;
  try { v = new URLSearchParams(String(search || '')).get('ziarno'); } catch { v = null; }
  const n = v != null ? normalizeWorldSeed(v) : null;
  return n ?? ZIARNO_STARTU;
}

/** Mnożnik skali orbit z tekstu (N z [1, 20]) albo null. */
export function skalaOrbitZTekstu(v) {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) && n >= 1 && n <= 20 ? n : null;
}

/** Mnożnik skali orbit z adresu (`?orbity=N` — NADPISANIE dla narzędzi i testów; N z [1, 20], inne wartości i brak — 1). */
export function skalaOrbitZAdresu(search = '') {
  let v = null;
  try { v = new URLSearchParams(String(search || '')).get('orbity'); } catch { v = null; }
  return skalaOrbitZTekstu(v) ?? 1;
}

/** Skala układu gry (decyzja użytkownika 2026-12-14: „X10”). `zbudujUklad` bez opcji i `?orbity=` bez liczby — ×1 (czysty rachunek mapy). */
export const SKALA_UKLADU_DOMYSLNA = 10;

/**
 * PRZEŁĄCZNIK W GRZE „Skala układu” (panel F2, rejestr `src/gra/przelaczniki.js`; decyzja użytkownika 2026-12-14 —
 * warianty do oceny przełącznikiem w grze, nie `?orbity=`). Tryb `przeladuj`: skala buduje świat przy starcie strony.
 * Parametr `?orbity=N` zostaje nadpisaniem dla narzędzi (także wartości spoza opcji — `zAdresu`).
 */
export const PRZELACZNIK_SKALI_UKLADU = Object.freeze({
  id: 'orbity',
  nazwa: 'Skala układu',
  krotko: 'skala układu',
  opis: 'Odległości planet od Słońca i szerokość pasa asteroid razy N; rozmiary ciał bez zmian, podróż trwa tyle samo.',
  opcje: [{ wartosc: 1, etykieta: '×1' }, { wartosc: 5, etykieta: '×5' }, { wartosc: 10, etykieta: '×10' }],
  // ×10 NA STAŁE (decyzja użytkownika 2026-12-14: „X10”); przełącznik zostaje do obejrzenia przeliczenia, potem zdjęty
  domyslna: SKALA_UKLADU_DOMYSLNA,
  tryb: 'przeladuj',
  zAdresu: skalaOrbitZTekstu
});

/**
 * Układ Sol: { SUN, planets, auInWorldUnits, worldSize, seed, skalaOrbit }. Planety z x, y (układ gry, y w dół).
 * `orbity` — mnożnik jednostki AU mapy (podgląd skali układu, nagłówek); 1 — dzisiejszy układ. `srodek` — współrzędna
 * Słońca (domyślnie środek świata; układ dużych planet ma je w zerze, `duzyUklad.js`).
 */
export function zbudujUklad(seed = ZIARNO_STARTU, { orbity = 1, srodek = null } = {}) {
  const beltEdge = getOutermostBeltEdgeAu(BELT_DEFINITIONS);
  const sunR = SOL_SYSTEM.star.r;
  const skalaOrbit = Number(orbity) > 1 ? Number(orbity) : 1;
  const opcje = { planets: SOL_SYSTEM.planets, planetScale: DEFAULT_PLANET_SCALE, sunRadius: sunR, angleFor: systemMapAngleForSeed(seed) };
  // jednostka AU tej samej mapy × N (rachunek `computeWorldUnitsPerAu` bez zmian — z mapy bez mnożnika)
  if (skalaOrbit !== 1) opcje.auInWorldUnits = buildSystemMap(beltEdge, opcje).auInWorldUnits * skalaOrbit;
  const { auInWorldUnits, planets } = buildSystemMap(beltEdge, opcje);
  const maxAu = planets.map((p) => p.orbitAU).filter(Number.isFinite).reduce((m, v) => Math.max(m, v), 0);
  const worldSize = Math.max(SYSTEM_MAP_CONSTANTS.worldTargetDiameter, (Math.max(maxAu, beltEdge) + SYSTEM_MAP_CONSTANTS.safetyMarginAu) * auInWorldUnits * 2);
  const SUN = {
    x: srodek ?? worldSize / 2, y: srodek ?? worldSize / 2, r: sunR, label: SOL_SYSTEM.label,
    color: { ...SOL_SYSTEM.star.color },
    corona: { rays: 72, jitter: 0.35, length: 0.85, pulse: 0.22, haze: 2.8 },
    seed: 93731
  };
  for (const p of planets) {
    if (p.baseR == null) p.baseR = p.r;
    p.x = SUN.x + Math.cos(p.angle) * p.orbitRadius;
    p.y = SUN.y + Math.sin(p.angle) * p.orbitRadius;
    p.label = p.name.charAt(0).toUpperCase() + p.name.slice(1);
  }
  return { SUN, planets, auInWorldUnits, worldSize, seed, skalaOrbit };
}

/**
 * Miejsce startu (układ gry): punkt na zewnątrz ringu „Halo” Ziemi, `odstep` j. za zewnętrzną krawędzią pasa
 * wojskowego, w kierunku `kierunek` od Ziemi (układ gry, domyślnie na ZACHÓD: [−1, 0]). Jeden świat 3D (2026-12-13):
 * kamera pochylona patrzy ku północy (+Y sceny = −y gry), więc punkt na północ od Ziemi bliżej niż R / cos tilt leży ZA
 * kulą (zasłonięty); zachód — okręty i ich rząd kukieł (na północ od gracza) widać, ring po prawej, Ziemia w głębi.
 * Zwraca { x, y, kierunekX, kierunekY, ringR, ziemia }.
 */
export function miejsceStartu(uklad, odstep = 2600, kierunek = [-1, 0]) {
  const e = uklad.planets.find((p) => p.id === 'earth');
  const L = computeHaloRingLayout(e);
  // Duża Ziemia ma ring Terra Novy: kukły stoją 50 km za jego bramą, gracza ustawia przy ringu moduł stoczni.
  const port = e.ringTN?.port;
  let dx = port ? port.x - e.x : kierunek[0], dy = port ? port.y - e.y : kierunek[1];
  const l = Math.sqrt(dx * dx + dy * dy) || 1; dx /= l; dy /= l;
  // Ziemia w skali lotu nie ma ringu, a dawny promień startu leży w środku kuli: start 400 km nad gruntem.
  const r = e.ladowanie ? e.ladowanie.R + 400000 : L.outerRadius + odstep;
  return { x: e.x + dx * r, y: e.y + dy * r, kierunekX: dx, kierunekY: dy, ringR: L.outerRadius, ziemia: e };
}
