// ============================================================
// Opcje grafiki: preset jakości (Niska / Średnia / Wysoka / Ultra) i pojedyncze ustawienia, które
// preset ustawia (2026-10-15, prośba użytkownika: „prawdziwe ustawienia grafiki low/med/high, może ultra”).
// Moduł czysty (bez DOM, three i window): tabele, normalizacja, zapis, dopasowanie presetu. Stosowanie
// na żywo — blok „OPCJE GRAFIKI” w index.html (applyGraphicsSettings), MSAA i skala renderu przy starcie
// — Core3D.configureQuality (pierwszy moduł index.html, przed Core3D.init).
//
// Zapis: localStorage 'sc_gfx' (JSON wszystkich ustawień + preset). Pięć dawnych opcji ma też swoje klucze
// (sc_planet_quality, sc_shadow_shafts, sc_hull_lacquer, sc_hull_light, sc_space_dust) — piszemy je dalej
// (ring czyta sc_planet_quality przy budowie, reset zapisu zna te klucze), a przy braku 'sc_gfx' z nich
// bierzemy wybór gracza sprzed presetów.
// ============================================================

export const GFX_STORAGE_KEY = 'sc_gfx';
export const GFX_PRESET_IDS = Object.freeze(['low', 'medium', 'high', 'ultra']);
export const GFX_LEVELS = Object.freeze(['low', 'medium', 'high', 'ultra']);

// Ustawienia: dozwolone wartości (pierwsza pozycja listy nie ma znaczenia — domyślna w `def`), dawny klucz
// zapisu, `preset: false` — preferencja poza presetami (pył kosmiczny: ~2 rysunki, to „wrażenie lotu”, nie koszt),
// `restart: true` — działa od następnego uruchomienia gry.
export const GFX_SETTINGS = Object.freeze({
  // Skala rozdzielczości renderu 3D względem kanwy gry (px CSS): < 1 — render mniejszy i rozciągnięty,
  // > 1 — nadpróbkowanie (wygładza też to, czego nie łapie MSAA: okna ringu, odblaski, cienkie linie).
  renderScale: { values: [0.5, 0.67, 0.85, 1, 1.25, 1.5], def: 1 },
  // Próbki MSAA celu sceny (WebGPU: 1 albo 4). Zmiana = nowy klucz każdego pipeline'u — tylko przy starcie.
  msaa: { values: [0, 4], def: 4, restart: true },
  // Poświata: wyłączona / liczona w połowie rozdzielczości / pełna.
  bloom: { values: ['off', 'half', 'full'], def: 'full' },
  // Gorące powietrze za dyszami, nad wybuchami i tarczami (zniekształcenia w „uber”).
  heatHaze: { values: ['on', 'off'], def: 'on' },
  // Rozmycie ruchu przy ogromnych prędkościach (nowa gra, src/3d/rozmycie/): 'off' — przełącznik F2 „Rozmycie ruchu”
  // startuje wyłączony; wybór gracza w F2 ma pierwszeństwo (src/gra/rozmycie/modul.js).
  motionBlur: { values: ['on', 'off'], def: 'on' },
  shadowShafts: { values: ['off', 'low', 'medium', 'high'], def: 'high', legacyKey: 'sc_shadow_shafts' },
  planetQuality: { values: ['low', 'medium', 'high', 'ultra'], def: 'high', legacyKey: 'sc_planet_quality' },
  // Gaz 3D wybuchów, wystrzałów i zapłonów (GFX_EXPLOSIONS).
  explosions: { values: GFX_LEVELS, def: 'high' },
  // Budżety efektów: światła dysz SIDE, pełne wyloty i trafienia broni, reflektory w pasie asteroid,
  // drobiny ośrodka warpa (GFX_EFFECTS).
  effects: { values: GFX_LEVELS, def: 'high' },
  // Pył i para w halach K-7 (pole gazu 2D na GPU).
  hallDust: { values: ['on', 'off'], def: 'on' },
  // Gaz w otwartej przestrzeni (pas asteroid: pole gazu z transportem na GPU — src/3d/spaceGas/).
  spaceGas: { values: ['on', 'off'], def: 'on' },
  lacquer: { values: ['on', 'off'], def: 'on', legacyKey: 'sc_hull_lacquer' },
  hullLight: { values: ['pbr', 'classic'], def: 'pbr', legacyKey: 'sc_hull_light' },
  // Geometria okrętów z Blendera (src/3d/ships3d/ships/shipGlb.js, SHIP_GLB_QUALITY): niska — najwyżej LOD1, średnia —
  // LOD0 / 1 / 2 jak przed opcją, wysoka — pełna geometria bez odchudzania (pliki `_pelny`, ~22 MB) aż do prawie
  // najdalszego oddalenia (Atlas — do ZOOM X0,02; 2026-12-03, user: „geometria low/med/high w ustawieniach”, progi 12-09).
  shipGeometry: { values: ['low', 'medium', 'high'], def: 'high' },
  spaceDust: { values: ['on', 'off'], def: 'on', legacyKey: 'sc_space_dust', preset: false },
  // PRÓBY KOSZTU ZBLIŻENIA KAMERY (2026-12-08, wpisy tymczasowe do oceny użytkownika — docs/AUDYT-koszt-zblizenia-
  // 2026-12-08.md; domyślnie obraz jak dotąd, preferencje poza presetami): pełna geometria okrętów z bliska od progu LOD0
  // ('std') albo dopiero od ~1500 px długości okrętu przy skali 125% ('late' — 1875 px bufora; niżej plik LOD0) —
  // działa przy geometrii „Wysokiej” (shipModels3DGame.js, setShipCloseVariants); cień własny okrętów 20 próbek ('full')
  // albo 8 próbek na okręcie dłuższym niż 1000 px bufora ('cheap').
  shipFullPx: { values: ['std', 'late'], def: 'std', preset: false },
  selfShadow: { values: ['full', 'cheap'], def: 'full', preset: false },
  // WNĘTRZE RAN OKRĘTÓW (2026-12-08, wpis tymczasowy do oceny użytkownika — shipModels3DGame.js setShipWoundLook,
  // preferencja poza presetami): przez dziurę w modelu okrętu 'section' — ściany przekroju z wypieczonego wnętrza modelu
  // (pancerz, kratownica, systemy; model bez pliku wnętrza — jak 'dark') i ciemna komora, 'dark' — ciemna komora i ciemne
  // ściany, 'off' — dawny wygląd (pusta skorupa). Rany od broni: 'sphere' — kula na wysokości trafienia (pancerz nad i pod
  // kraterem zostaje), 'column' — dawny słup przez całą wysokość burty. Sam obraz — rozgrywka bez zmian.
  woundInterior: { values: ['section', 'dark', 'off'], def: 'section', preset: false },
  weaponWound: { values: ['sphere', 'column'], def: 'sphere', preset: false },
  // Głębia zgniotu i ran (krok D, 2026-12-09, wpis tymczasowy): blacha przy ranie odgięta na zewnątrz w płatki, ściśnięty
  // kadłub wybrzusza się w pionie ('on'), 'off' — płaska skóra jak dotąd. Sam obraz.
  woundDepth: { values: ['on', 'off'], def: 'on', preset: false },
  // Rozdzielczość dynamiczna (src/game/dynamicResolution.js): docelowe FPS — gdy czas GPU klatki przekracza
  // budżet, skala renderu schodzi stopniami poniżej renderScale; 'off' — stała skala. Preferencja poza presetami.
  // '240' (2026-12-08, próba do oceny — monitor 240 Hz, budżet 4,2 ms; docs/AUDYT-koszt-zblizenia-2026-12-08.md).
  dynamicRes: { values: ['off', '60', '120', '240'], def: 'off', preset: false },
  // VSync: 'on' — klatki w takcie odświeżania ekranu, 'off' — bez limitu klatek. Tylko gra w Electronie (flagi
  // Chromium przy starcie procesu — electron/main.js, plik Dokumenty\HULLFALL\uruchomienie.json przez preload;
  // tam też źródło wyboru); w przeglądarce VSync ustawia przeglądarka. Preferencja poza presetami.
  vsync: { values: ['on', 'off'], def: 'on', preset: false, restart: true },
  // Limit klatek (src/render/frameLimiter.js): pętla gry i tło menu rysują najwyżej tyle klatek na sekundę — przy
  // ekranie 240 Hz limit 120 to ~połowa pracy karty (ciszej, mniej prądu). 'off' — tyle, ile ekran (z VSync) albo
  // karta (bez VSync). Na żywo, preferencja poza presetami.
  frameLimit: { values: ['off', '240', '144', '120', '60'], def: 'off', preset: false }
});

/**
 * Ustawienia z `restart: true`, których wybór różni się od działającego w tym uruchomieniu — do informacji
 * „zmieni się po ponownym uruchomieniu”. `running`: { msaa — próbki celu sceny tej strony, vsync — VSync tego
 * uruchomienia (true / false; inna wartość — nieznany, np. przeglądarka: pomijany) }.
 */
export function gfxRestartPending(settings, running) {
  const s = normalizeGfx(settings);
  const out = [];
  if (!running) return out;
  if (Number.isFinite(Number(running.msaa)) && (s.msaa > 0) !== (Number(running.msaa) > 0)) out.push('msaa');
  if (typeof running.vsync === 'boolean' && (s.vsync !== 'off') !== running.vsync) out.push('vsync');
  return out;
}

// Docelowe FPS rozdzielczości dynamicznej (0 = wyłączona).
export function gfxDynamicTargetFps(value) {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

// Limit klatek [kl/s] (0 = bez limitu) — FrameLimiter.setFps.
export function gfxFrameLimitFps(value) {
  const n = Number(normalizeGfxValue('frameLimit', value));
  return Number.isFinite(n) && n > 0 ? n : 0;
}

/**
 * Docelowe FPS sterownika rozdzielczości dynamicznej z limitem klatek: cel 120 przy limicie 60 to budżet limitu
 * (16,7 ms) — gra rysuje 60 kl/s, więc skala nie spada do budżetu 8,3 ms. Wyłączona (0) zostaje wyłączona.
 */
export function gfxDynamicBudgetFps(dynamicRes, frameLimit) {
  const target = gfxDynamicTargetFps(dynamicRes);
  const limit = gfxFrameLimitFps(frameLimit);
  return target > 0 && limit > 0 ? Math.min(target, limit) : target;
}

/** Nadpisanie limitu klatek z adresu (?limitKlatek=120|0|off) — na tę sesję bez zapisu (narzędzia, pomiary); null — brak. */
export function gfxFrameLimitFromQuery(search) {
  let q = null;
  try { q = new URLSearchParams(String(search || '')).get('limitKlatek'); } catch { q = null; }
  if (q == null || q === '') return null;
  const s = String(q).toLowerCase();
  return s === '0' || s === 'off' || s === 'brak' ? 'off' : normalizeGfxValue('frameLimit', s);
}

// Dobór presetu przy pierwszym uruchomieniu (src/game/graphicsAutoPreset.js): co wybrano i dlaczego — informacja
// w opcjach („dobrane automatycznie”), dopóki gracz czegoś nie zmieni.
export const GFX_AUTO_KEY = 'sc_gfx_auto';

export const GFX_KEYS = Object.freeze(Object.keys(GFX_SETTINGS));
export const GFX_PRESET_KEYS = Object.freeze(GFX_KEYS.filter((k) => GFX_SETTINGS[k].preset !== false));

// Presety. Wysoka = pełna jakość przy natywnej rozdzielczości (domyślna); Ultra — nadpróbkowanie 1,25,
// ring z mapami 16K, większe budżety gazu i efektów; Średnia i Niska — oszczędności od najdroższych
// na GPU (rozdzielczość, MSAA, bloom, smugi, gaz).
export const GFX_PRESETS = Object.freeze({
  low: Object.freeze({
    renderScale: 0.67, msaa: 0, bloom: 'half', heatHaze: 'off', motionBlur: 'off', shadowShafts: 'off', planetQuality: 'low',
    explosions: 'low', effects: 'low', hallDust: 'off', spaceGas: 'off', lacquer: 'off', hullLight: 'classic', shipGeometry: 'low'
  }),
  medium: Object.freeze({
    renderScale: 0.85, msaa: 4, bloom: 'full', heatHaze: 'on', motionBlur: 'on', shadowShafts: 'low', planetQuality: 'medium',
    explosions: 'medium', effects: 'medium', hallDust: 'on', spaceGas: 'on', lacquer: 'on', hullLight: 'pbr', shipGeometry: 'medium'
  }),
  high: Object.freeze({
    renderScale: 1, msaa: 4, bloom: 'full', heatHaze: 'on', motionBlur: 'on', shadowShafts: 'high', planetQuality: 'high',
    // geometria okrętów Wysoka (pełne bryły prawie do najdalszego oddalenia) — decyzja użytkownika 2026-12-09: „Tak, zmień
    // preset” (do tego dnia Średnia — geometria sprzed opcji)
    explosions: 'high', effects: 'high', hallDust: 'on', spaceGas: 'on', lacquer: 'on', hullLight: 'pbr', shipGeometry: 'high'
  }),
  ultra: Object.freeze({
    renderScale: 1.25, msaa: 4, bloom: 'full', heatHaze: 'on', motionBlur: 'on', shadowShafts: 'high', planetQuality: 'ultra',
    explosions: 'ultra', effects: 'ultra', hallDust: 'on', spaceGas: 'on', lacquer: 'on', hullLight: 'pbr', shipGeometry: 'high'
  })
});

// Gaz wybuchów (EXPLOSION_TUNE, src/3d/explosions/explosionFx.js — na żywo). „Wysoka” = strojenie gry
// sprzed opcji. fineGas — atlas 128² dla dużych kul (bez niego duże kule biorą siatkę 96²), gasMinPx — kula
// mniejsza na ekranie bez gazu (same cząstki), marchBudget [mln próbek marszu] i marchStepMax — ponad budżetem
// krok marszu rośnie (taniej, mniej detalu), muzzleGas — dym wystrzałów armat i Yamato.
export const GFX_EXPLOSIONS = Object.freeze({
  low: Object.freeze({ fineGas: false, fineMinPx: 60, gasMinPx: 20, marchBudget: 12, marchStepMax: 3, muzzleGas: false }),
  medium: Object.freeze({ fineGas: false, fineMinPx: 60, gasMinPx: 14, marchBudget: 24, marchStepMax: 2.5, muzzleGas: true }),
  high: Object.freeze({ fineGas: true, fineMinPx: 60, gasMinPx: 14, marchBudget: 40, marchStepMax: 2.5, muzzleGas: true }),
  ultra: Object.freeze({ fineGas: true, fineMinPx: 45, gasMinPx: 12, marchBudget: 80, marchStepMax: 1.6, muzzleGas: true })
});

// Budżety efektów (na żywo). „Wysoka” = wartości gry sprzed opcji: SIDE_JET_TUNE.maxLights 48 / minGasPx 1,1
// (sideJets3D.js), MUZZLE_PER_FRAME / IMPACT_PER_FRAME 48 (weaponFx.js), ASTEROID_BELT_CONFIG.maxLitShips 6 /
// maxShadowShips 2 (asteroidBelt.js — każda mapa cienia to render atlasu), MEDIUM_COUNT_DEFAULT 1 mln (warp/medium.js;
// najwyżej pojemność z init, więc Ultra nie dokłada drobin). cargoSwarmSlots — stanowiska przeładunku z rojem dronów
// liczonym na żywo na GPU (E12, src/3d/swarm/swarmBerthPool.js; decyzja 2026-10-22: Niska 0 — sam stan z zegara
// postoju, Średnia 4, Wysoka i Ultra 8 = pojemność puli). warpKilwaterLod — gradient tafli kilwatera skoku gracza
// (src/3d/warp/kilwater/kilwaterGracza.js: KILWATER_LOD; 2026-12-08): 2 — „auto” (trzy próbki pola tylko tam, gdzie tafla
// ma treść — obraz dema), 3 — tani (z pochodnych ekranu w całym kadrze — przy dużym kadłubie schodki wzdłuż ramion; Niska).
export const GFX_EFFECTS = Object.freeze({
  low: Object.freeze({ sideJetLights: 12, sideJetGasPx: 2.2, weaponMuzzles: 16, weaponImpacts: 16, beltLitShips: 3, beltShadowShips: 1, warpParticles: 400000, cargoSwarmSlots: 0, warpKilwaterLod: 3 }),
  medium: Object.freeze({ sideJetLights: 24, sideJetGasPx: 1.5, weaponMuzzles: 32, weaponImpacts: 32, beltLitShips: 4, beltShadowShips: 1, warpParticles: 700000, cargoSwarmSlots: 4, warpKilwaterLod: 2 }),
  high: Object.freeze({ sideJetLights: 48, sideJetGasPx: 1.1, weaponMuzzles: 48, weaponImpacts: 48, beltLitShips: 6, beltShadowShips: 2, warpParticles: 1000000, cargoSwarmSlots: 8, warpKilwaterLod: 2 }),
  ultra: Object.freeze({ sideJetLights: 64, sideJetGasPx: 0.9, weaponMuzzles: 64, weaponImpacts: 64, beltLitShips: 8, beltShadowShips: 3, warpParticles: 1000000, cargoSwarmSlots: 8, warpKilwaterLod: 2 })
});

// Skala bloomu (Core3D.bloomResolutionScale) i włącznik (perfToggles.bloom).
export function gfxBloomScale(level) { return level === 'half' ? 0.5 : 1; }

/**
 * Ustawienia OBRAZU dla renderu w workerze (2026-10-28): worker ma własne Core3D i moduły efektów, a
 * `applyGraphicsSettings` strony ustawia tylko moduły strony — do workera szły jedynie skala i MSAA przy starcie, więc
 * w trybie domyślnym worker zawsze liczył bloom pełny, gaz wybuchów i efekty „Wysokie”, smugi cieni domyślne Core3D.
 * Zwykły obiekt (structured clone): Core3D (skala renderu — z rozdzielczością dynamiczną, bloom, gorące powietrze,
 * smugi cieni), lakier, oświetlenie kadłubów, geometria okrętów, pył hal K-7 (`HALL_DUST_TUNE.enabled` — symulację liczy worker),
 * `GFX_EXPLOSIONS` (→ `EXPLOSION_TUNE`) i pola `GFX_EFFECTS` czytane przez moduły renderu. Stosuje `render.worker.js` (wiadomość `gfx`).
 */
export function gfxRenderRecord(settings, renderScale) {
  const s = normalizeGfx(settings);
  const ex = GFX_EXPLOSIONS[s.explosions] || GFX_EXPLOSIONS.high;
  const fx = GFX_EFFECTS[s.effects] || GFX_EFFECTS.high;
  return {
    renderScale: Number.isFinite(renderScale) && renderScale > 0 ? renderScale : s.renderScale,
    bloom: s.bloom !== 'off', bloomScale: gfxBloomScale(s.bloom), heatHaze: s.heatHaze !== 'off',
    shadowShafts: s.shadowShafts, lacquer: s.lacquer !== 'off', hullLight: s.hullLight, hallDust: s.hallDust !== 'off',
    shipGeometry: s.shipGeometry, shipFullPx: s.shipFullPx, selfShadow: s.selfShadow,
    woundInterior: s.woundInterior, weaponWound: s.weaponWound, woundDepth: s.woundDepth,
    explosions: { ...ex },
    effects: { sideJetLights: fx.sideJetLights, sideJetGasPx: fx.sideJetGasPx, weaponMuzzles: fx.weaponMuzzles,
      weaponImpacts: fx.weaponImpacts, beltLitShips: fx.beltLitShips, beltShadowShips: fx.beltShadowShips, warpParticles: fx.warpParticles,
      warpKilwaterLod: fx.warpKilwaterLod }
  };
}

/** Wartość dozwolona dla ustawienia `key` (liczby — najbliższa z listy), inaczej domyślna. */
export function normalizeGfxValue(key, value) {
  const spec = GFX_SETTINGS[key];
  if (!spec) return undefined;
  if (typeof spec.def === 'number') {
    const v = Number(value);
    if (!Number.isFinite(v)) return spec.def;
    let best = spec.values[0];
    for (const c of spec.values) if (Math.abs(c - v) < Math.abs(best - v)) best = c;
    return best;
  }
  const s = String(value ?? '').toLowerCase();
  const alias = s === 'med' ? 'medium' : s;
  return spec.values.includes(alias) ? alias : spec.def;
}

/** Pełny zestaw ustawień z dowolnego obiektu (brakujące — domyślne). */
export function normalizeGfx(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const out = {};
  for (const k of GFX_KEYS) out[k] = k in src ? normalizeGfxValue(k, src[k]) : GFX_SETTINGS[k].def;
  return out;
}

export function defaultGfx() { return normalizeGfx(null); }

/** Ustawienia po wyborze presetu: wartości presetu, preferencje spoza presetów bez zmian. */
export function gfxWithPreset(current, presetId) {
  const p = GFX_PRESETS[presetId];
  const base = normalizeGfx(current);
  if (!p) return base;
  return normalizeGfx({ ...base, ...p });
}

/** Preset, któremu odpowiadają ustawienia ('low' … 'ultra'), albo 'custom'. */
export function matchGfxPreset(settings) {
  const s = normalizeGfx(settings);
  for (const id of GFX_PRESET_IDS) {
    const p = GFX_PRESETS[id];
    if (GFX_PRESET_KEYS.every((k) => s[k] === p[k])) return id;
  }
  return 'custom';
}

function readKey(storage, key) {
  try { return storage ? storage.getItem(key) : null; } catch { return null; }
}

/**
 * Ustawienia z zapisu: 'sc_gfx', przy braku pola — dawny klucz opcji (wybór sprzed presetów), potem domyślne
 * (= preset Wysoka). `storage` — localStorage albo atrapa z getItem.
 */
export function loadGfxSettings(storage) {
  let saved = null;
  const raw = readKey(storage, GFX_STORAGE_KEY);
  if (raw) {
    try { saved = JSON.parse(raw); } catch { saved = null; }
  }
  const src = {};
  for (const k of GFX_KEYS) {
    if (saved && typeof saved === 'object' && k in saved) { src[k] = saved[k]; continue; }
    const legacy = GFX_SETTINGS[k].legacyKey;
    const v = legacy ? readKey(storage, legacy) : null;
    if (v != null && v !== '') src[k] = v;
  }
  const s = normalizeGfx(src);
  // Zapis presetu Wysoka sprzed 2026-12-09 (geometria okrętów Średnia) → dzisiejsza Wysoka: 'sc_gfx' trzyma wszystkie
  // klucze, więc bez tego gracz z presetem Wysoka zostałby na „Własnej” ze starą geometrią.
  if (saved && s.shipGeometry === 'medium' && GFX_PRESET_KEYS.every((k) => k === 'shipGeometry' || s[k] === GFX_PRESETS.high[k])) {
    s.shipGeometry = 'high';
  }
  // Zapis presetu Niska sprzed rozmycia ruchu (bez pola `motionBlur`) → dzisiejsza Niska, nie „Własna” z rozmyciem.
  if (saved && !('motionBlur' in saved) && GFX_PRESET_KEYS.every((k) => k === 'motionBlur' || s[k] === GFX_PRESETS.low[k])) {
    s.motionBlur = 'off';
  }
  return s;
}

/**
 * Czy gracz ma już jakiekolwiek ustawienia grafiki ('sc_gfx' albo dawny klucz którejś opcji). Bez nich —
 * pierwsze uruchomienie: preset dobiera graphicsAutoPreset.js.
 */
export function hasSavedGfx(storage) {
  const v = readKey(storage, GFX_STORAGE_KEY);
  if (v != null && v !== '') return true;
  for (const k of GFX_KEYS) {
    const legacy = GFX_SETTINGS[k].legacyKey;
    const lv = legacy ? readKey(storage, legacy) : null;
    if (lv != null && lv !== '') return true;
  }
  return false;
}

/** Zapis: 'sc_gfx' (wszystko) + dawne klucze pięciu opcji. Zwraca znormalizowane ustawienia. */
export function saveGfxSettings(storage, settings) {
  const s = normalizeGfx(settings);
  if (!storage) return s;
  try {
    storage.setItem(GFX_STORAGE_KEY, JSON.stringify(s));
    for (const k of GFX_KEYS) {
      const legacy = GFX_SETTINGS[k].legacyKey;
      if (legacy) storage.setItem(legacy, String(s[k]));
    }
  } catch { /* bez zapisu (tryb prywatny) — ustawienia działają do przeładowania */ }
  return s;
}

/** Nadpisanie z adresu (?grafika=niska|srednia|wysoka|ultra albo low|medium|high|ultra) — bez zapisu. */
export function gfxPresetFromQuery(search) {
  let q = '';
  try { q = new URLSearchParams(String(search || '')).get('grafika') || ''; } catch { q = ''; }
  const k = q.toLowerCase();
  const map = { niska: 'low', low: 'low', srednia: 'medium', średnia: 'medium', medium: 'medium', med: 'medium', wysoka: 'high', high: 'high', ultra: 'ultra' };
  return map[k] || null;
}
