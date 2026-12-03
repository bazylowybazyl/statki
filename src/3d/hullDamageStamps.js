// src/3d/hullDamageStamps.js
//
// STEMPLE MAPY RAN (zadanie 18-C, docs/webgpu/PROJEKT-BRONI.md §3.4) — parametry z wywołań
// `ctx.stamp(hull, x, y, r, heat, scorch, hole, ion, dx, dy, elong)` w recepturach dema broni
// (dema/bronie-webgpu/recipes.js, stan 3a0c5b2), zebrane w tabelę rodzin. Moduł bez three:
// dane + rozstrzygnięcie „rodzina broni → stempel” (czysty JS, testy w Node).
//
// Wpis stempla: [promień j. świata, żar (1 = pomarańcz, 3 = biel), osmalenie 0..1,
// przestrzelina 0..1 (kształt brzegu rany; > 0,52 z szumem = otwór), jony 0..1, wydłużenie
// wzdłuż kierunku (1 = koło), mnożyć promień przez moc rozmiaru broni (`20 * I` w recepturze)].
// Warianty: `impact` (trafienie), `kerf` (rzaz przebicia, co ~22 j. drogi w materiale),
// `exit` (krater wylotu przestrzeliny — demo go nie stempluje, 18-A robi prawdziwy krater:
// brzeg jak trafienie, mniejszy), `stuck` (zakleszczenie — Valkyrie), `ricochet` (rykoszet
// Vulcana / Gatlinga, 18-B: płytkie osmalenie wydłużone wzdłuż lotu, bez brzegu rany — demo
// stemplowało rykoszet jak zwykłe trafienie).
//
// Tabela dotyczy KRATERÓW i RZAZÓW z haka trafienia kadłuba (HullBodies.onImpact → HullDamageMap),
// które nie przechodzą przez bramkę LOD efektu. Stemple bez krateru (wtórne wybuchy Yamato, znaki
// rzazu przebić, wiązka między taktami, żar płonącej wyrwy) biorą parametry wprost z receptur 17
// (`ctx.stamp` → HullDamageMap.stampRecipe).
//
// KRATER NA MIARĘ RANY (zadanie 25c): lej rany (ciemne dno z żarzącym się brzegiem) jest tak duży jak
// prawdziwa dziura w belkach. Jedno źródło promienia: wpis stempla — `lejRadius` liczy promień leja z
// promienia i brzegu receptury (ten sam próg co materiał rany), a ciężka broń (pole S_CRATER = obrażenia
// wzorcowe > 0) dostaje krater fizyczny tego promienia (`craterRadiusFor` → HullBodies.impact
// { craterRadius }: wszystkie węzły w promieniu giną). Mapa maluje lej tylko w prawdziwej dziurze
// (kanał krateru teksela, hullDamageMap.tsl.js) — poza nią rana to żar i osmalenie.

/** Skala efektu z rozmiaru broni (dema/bronie-webgpu/arsenal.js: SIZE_POWER). */
export const STAMP_SIZE_POWER = Object.freeze({ S: 0.8, M: 1.0, L: 1.25, Capital: 1.6 });

/** Indeksy pól wpisu stempla. */
export const S_R = 0, S_HEAT = 1, S_SCORCH = 2, S_HOLE = 3, S_ION = 4, S_ELONG = 5, S_POW = 6, S_CRATER = 7;

// crater — obrażenia wzorcowe krateru na miarę rany (0 = krater z budżetu HP jak dotąd).
const st = (r, heat, scorch, hole, ion, elong = 1, pow = 0, crater = 0) => Object.freeze([r, heat, scorch, hole, ion, elong, pow, crater]);

/**
 * Tabela rodzin (klucze = rodziny receptur dema / WEAPON_FX[id].fx z zadania 17).
 * `rocket` i `generic` — tylko gra: rakiety (receptury 19 nie stemplują) i trafienie bez źródła;
 * `tear` — rozdarcie poszycia bez broni (zderzenia, zgniot, cięcie wraku: hak HullBodies.onNodeLost).
 * Ósme pole — obrażenia wzorcowe krateru (zadanie 25c): przy nich krater ma promień leja rany;
 * wzorzec = baseDamage broni (wylot / zakleszczenie: krater z 0,5 obrażeń — 18-A), rakieta — 1000
 * (missile_rack). Wzorzec większy niż baseDamage = krater mniejszy niż lej receptury (balans
 * 2026-09-29: Yamato 60 j., armata 24,7 j. — promień ∝ √(obrażenia / wzorzec)). Wpis `kerf` z wzorcem
 * = rów przebicia (łańcuch kraterów wzdłuż drogi w materiale, src/game/hullCraters.js trenchCraters).
 */
export const STAMP = Object.freeze({
  tempest: Object.freeze({ impact: st(20, 2.6, 0.5, 0.62, 1.0, 1, 1) }),
  vulcan: Object.freeze({ impact: st(7, 1.5, 0.35, 0.3, 0), ricochet: st(9, 0.9, 0.3, 0, 0, 2.6) }),
  autocannon: Object.freeze({ impact: st(24, 2.4, 0.8, 0.64, 0, 1, 1) }),
  helios: Object.freeze({ impact: st(18, 2.9, 0.6, 0.5, 0, 1, 1) }),
  // Armata (150 obr.): krater 24,7 j. zamiast pełnego leja 35,4 j. (decyzja 2026-09-29 — pełny zabijał
  // niszczyciele Terra Nova 3,6× szybciej).
  armata: Object.freeze({ impact: st(62, 3.2, 0.95, 0.76, 0, 1, 0, 307) }),
  // Goliath (45 obr. co 0,32 s) — bez krateru na miarę rany: pełny lej (25 j.) w każdym pocisku serii
  // skracał czas zniszczenia niszczyciela 4,3× (szybciej niż Yamato), pancernika 2,4× (bilans 25c).
  // Krater z budżetu HP jak dotąd; lej rany tylko tam, gdzie seria przebije kadłub.
  goliath: Object.freeze({ impact: st(48, 3.0, 0.9, 0.72, 0) }),
  // Yamato (850 obr.): krater 60 j. zamiast pełnego leja 90,7 j. (decyzja 2026-09-29 — pełny rozcinał
  // pancernik salwą w burtę).
  yamato: Object.freeze({ impact: st(130, 3.6, 1.0, 0.9, 0.4, 1, 0, 1940) }),
  plasmaGatling: Object.freeze({ impact: st(34, 2.2, 0.55, 0.56, 0.8) }),
  hexlance: Object.freeze({ impact: st(70, 3.4, 1.0, 0.85, 0.2), kerf: st(34, 3.2, 0.9, 0.85, 0, 2.2) }),
  // Laser tnący złomiarza (reguła `zlomowanie`): rzaz wąski i gorący, mało osmalenia — czyste cięcie, nie trafienie.
  scrapTorch: Object.freeze({ impact: st(12, 3.0, 0.4, 0.8, 0), kerf: st(12, 3.4, 0.45, 0.85, 0, 2.2) }),
  // Promień śmierci (2026-10-19): rzaz (`kerf` — cutSegment, pas ± 55 j.) szeroki i biało-gorący (żar 3,8 stygnie przez
  // czerwień), z poświatą jonową barwy wiązki; zatrzymanie (`impact` — HullBodies.impact z craterRadius) — krater
  // z danych broni (endCrater), wpis bez wzorca krateru (promień leja = dziura z geometrii).
  deathRay: Object.freeze({
    impact: st(120, 3.8, 1.0, 0.9, 0.6), kerf: st(70, 3.8, 1.0, 0.9, 0.5, 1.8),
    exit: st(80, 3.6, 1.0, 0.9, 0.4)
  }),
  // Mjolnir: rów przebicia (decyzja 2026-09-29) — kratery leja rzazu (26,5 j.) wzdłuż drogi w materiale.
  mjolnir: Object.freeze({
    impact: st(80, 3.8, 1.0, 0.9, 0.5, 1, 0, 2500), kerf: st(38, 3.6, 1.0, 0.9, 0.2, 2.2, 0, 2500),
    exit: st(56, 3.6, 1.0, 0.9, 0.3, 1, 0, 1250)
  }),
  valkyrie: Object.freeze({
    impact: st(40, 3.4, 0.9, 0.8, 0, 1, 0, 500), kerf: st(18, 3.2, 0.8, 0.78, 0, 2.4),
    exit: st(28, 3.2, 0.85, 0.78, 0, 1, 0, 250), stuck: st(40, 3.2, 0.9, 0.7, 0, 1, 0, 250)
  }),
  // Warianty rozmiarowe broni specjalnej (Kolec S 180 obr., Oszczep M 380 obr., Yamato L 450 obr.): wpisy
  // rodzica z promieniami × √(obrażenia / obrażenia rodzica) i wzorcem krateru w tej samej proporcji —
  // krater i rana maleją z polem ∝ obrażeń (Kolec 14,7 j., Oszczep 21,4 j. przy 24,4 j. Valkyrie;
  // Yamato L 43,7 j. przy 60 j. baterii Capital). Żar, osmalenie i brzeg jak u rodzica.
  valkyrieM: Object.freeze({
    impact: st(35, 3.4, 0.9, 0.8, 0, 1, 0, 380), kerf: st(16, 3.2, 0.8, 0.78, 0, 2.4),
    exit: st(24, 3.2, 0.85, 0.78, 0, 1, 0, 190), stuck: st(35, 3.2, 0.9, 0.7, 0, 1, 0, 190)
  }),
  valkyrieS: Object.freeze({
    impact: st(24, 3.4, 0.9, 0.8, 0, 1, 0, 180), kerf: st(11, 3.2, 0.8, 0.78, 0, 2.4),
    exit: st(17, 3.2, 0.85, 0.78, 0, 1, 0, 90), stuck: st(24, 3.2, 0.9, 0.7, 0, 1, 0, 90)
  }),
  yamatoL: Object.freeze({ impact: st(95, 3.6, 1.0, 0.9, 0.4, 1, 0, 1037) }),
  // Lanca M / L (main, klasa snajperska, 48 / 100 obr. — receptura Valkyrie): te same wpisy Valkyrie × √(obrażenia
  // / 500), wzorzec krateru = obrażenia — mała czysta przestrzelina (krater 7,6 j. / 10,9 j. przy 24,4 j. Valkyrie).
  lanceM: Object.freeze({
    impact: st(12.4, 3.4, 0.9, 0.8, 0, 1, 0, 48), kerf: st(5.6, 3.2, 0.8, 0.78, 0, 2.4),
    exit: st(8.7, 3.2, 0.85, 0.78, 0, 1, 0, 24), stuck: st(12.4, 3.2, 0.9, 0.7, 0, 1, 0, 24)
  }),
  lanceL: Object.freeze({
    impact: st(17.9, 3.4, 0.9, 0.8, 0, 1, 0, 100), kerf: st(8, 3.2, 0.8, 0.78, 0, 2.4),
    exit: st(12.5, 3.2, 0.85, 0.78, 0, 1, 0, 50), stuck: st(17.9, 3.2, 0.9, 0.7, 0, 1, 0, 50)
  }),
  // Wiązka ciągła: w demie stempel co klatkę × moc wiązki (0..1); w grze co trafienie (20 Hz).
  beamC: Object.freeze({ impact: st(11, 3.2, 0.12, 0.6, 0) }),
  beamP: Object.freeze({ impact: st(14, 3.0, 0.4, 0.6, 0) }),
  laserPD: Object.freeze({ impact: st(6, 2.2, 0.2, 0.3, 0) }),
  ciws: Object.freeze({ impact: st(4, 1.2, 0.25, 0.2, 0) }),
  // Promień: 0,2 × flakBurstRadius (recipes.js: `(p.flakR || 150) * 0.2`) — liczony w resolveStamp.
  flak: Object.freeze({ impact: st(30, 2.2, 0.8, 0.5, 0) }),
  rocket: Object.freeze({ impact: st(36, 3.0, 0.95, 0.7, 0.0, 1, 0, 1000) }),
  generic: Object.freeze({ impact: st(16, 2.4, 0.7, 0.55, 0) }),
  // Rozdarcie po zniszczonym węźle (zderzenie, zgniot, cięcie): na węzeł, lej ~14 j. od środka komórki
  // (15 j.) — ciemny, poszarpany brzeg dziury na blasze sąsiadów; słaby żar (świeci skóra zgniotu).
  tear: Object.freeze({ impact: st(24, 0.9, 0.5, 0.78, 0) })
});

/** Promień dziury (kanał krateru) stempla rozdarcia — w komórkach silnika wokół zniszczonego węzła. */
export const TEAR_HOLE_CELLS = 1.1;

// ── Lej i krater (zadanie 25c) ──────────────────────────────────────────────
// Kanał brzegu teksela: brzeg · clamp(RIM_EDGE_A − RIM_EDGE_B · r / R, 0, 1) (kernel mapy ran), lej w
// materiale: smoothstep(LEJ_LO, LEJ_HI, brzeg + szum) — promień leja bez szumu i falowania obrysu to
// r, w którym brzeg · krawędź = środek progu.
export const RIM_EDGE_A = 1.25;
export const RIM_EDGE_B = 0.9;
export const LEJ_LO = 0.52;
export const LEJ_HI = 0.6;
/** Krater rośnie z obrażeniami (pole ∝ energii: r ∝ √obrażeń) najwyżej do tylu promieni wzorcowych. */
export const CRATER_MAX_SCALE = 2;

/** Promień leja wpisu stempla [j. świata] (power — moc rozmiaru broni dla wpisów z S_POW); 0 = bez leja. */
export function lejRadius(entry, power = 1) {
  const h = entry ? entry[S_HOLE] : 0;
  if (!(h > 0)) return 0;
  const edge = 0.5 * (LEJ_LO + LEJ_HI) / h;
  if (edge > 1) return 0;
  const r = entry[S_R] * (entry[S_POW] ? power : 1);
  return r * (RIM_EDGE_A - edge) / RIM_EDGE_B;
}

/**
 * Promień krateru na miarę rany [j. świata] dla trafienia: źródło jak stampFamilyFor (pocisk, broń,
 * id), wariant ('impact' | 'exit' | 'stuck' | …), obrażenia krateru. Lej wpisu × √(obrażenia /
 * wzorzec) (≤ CRATER_MAX_SCALE); 0 — broń bez krateru na miarę rany (krater z budżetu HP). Bez alokacji.
 */
export function craterRadiusFor(src, variant = 'impact', damage = 0) {
  const e = stampEntry(stampFamilyFor(src), variant);
  const ref = e[S_CRATER];
  const dmg = Number(damage) || 0;
  if (!(ref > 0) || !(dmg > 0)) return 0;
  const k = Math.sqrt(Math.min(dmg / ref, CRATER_MAX_SCALE * CRATER_MAX_SCALE));
  return lejRadius(e, stampPowerFor(src)) * k;
}

/**
 * Promień krateru rowu przebicia [j. świata] (wpis `kerf` rodziny z wzorcem krateru — dziś Mjolnir) dla
 * obrażeń (energii) pocisku w materiale; 0 = broń bez rowu (rzaz to sam żar i osmalenie). Bez alokacji.
 */
export function trenchRadiusFor(src, damage = 0) {
  const f = STAMP[stampFamilyFor(src)];
  const e = f ? f.kerf : null;
  if (!e || !(e[S_CRATER] > 0)) return 0;
  return craterRadiusFor(src, 'kerf', damage);
}

/**
 * Broń gry → rodzina stempla (27 broni dema — kolumna `fx` tabeli WEAPON_FX zadania 17; warianty
 * rozmiarowe broni specjalnej i Lanca mają własne, mniejsze wpisy STAMP przy tej samej recepturze efektu).
 */
export const WEAPON_STAMP_FAMILY = Object.freeze({
  special_yamato_cannon: 'yamato',
  special_yamato_l: 'yamatoL',
  hexlance_siege: 'hexlance',
  death_ray: 'deathRay',
  siege_railgun: 'mjolnir',
  special_valkyrie_railgun: 'valkyrie',
  special_valkyrie_m: 'valkyrieM',
  special_valkyrie_s: 'valkyrieS',
  special_goliath_autocannon: 'goliath',
  special_plasma_gatling: 'plasmaGatling',
  armata_mk1: 'armata',
  tempest_ion_l: 'tempest',
  helios_lance_l: 'helios',
  heavy_autocannon_l: 'autocannon',
  lance_rail_l: 'lanceL',
  lance_rail_m: 'lanceM',
  railgun_mk1: 'tempest',
  railgun_mk2: 'tempest',
  helios_laser: 'helios',
  vulcan_minigun: 'vulcan',
  heavy_autocannon: 'autocannon',
  beam_continuous: 'beamC',
  beam_pulse: 'beamP',
  tempest_ion_s: 'tempest',
  helios_laser_s: 'helios',
  gatling_s: 'vulcan',
  ciws_mk1: 'ciws',
  ciws_mk2: 'ciws',
  laser_pd_mk1: 'laserPD',
  flak_s: 'flak',
  flak_m: 'flak',
  flak_l: 'flak',
  flak_capital: 'flak',
  // Broń maszyn eskadr (2026-10-14): bomba i torpeda lotnicza — krater rakiety (wzorzec 1000 obr.: bomba 420 obr.
  // → lej ~11,7 j., torpeda 1100 → ~18,9 j.), działko kanonierki — autokanon (bez krateru na miarę rany).
  fighter_bomb: 'rocket',
  aerial_torpedo: 'rocket',
  gunship_autocannon: 'autocannon',
  // Działka i laser maszyn (2026-12-03) — rany jak dawnej broni ról (CIWS, laser PD); rakiety maszyn — krater rakiety
  fighter_cannon: 'ciws',
  fighter_cannon_heavy: 'ciws',
  fighter_turret_gun: 'ciws',
  fighter_laser: 'laserPD',
  fighter_missile: 'rocket',
  fighter_rocket: 'rocket'
});

/**
 * Rodzina z kategorii pocisku / broni (pociski spoza fireWeaponCore — CIWS, flak — nie mają
 * vfxKey). Jak `projectileFamilyFor` zadania 17; rakiety, torpedy i bomby lotnicze → `rocket`, nieznane → `generic`.
 */
export function stampFamilyForType(type, beamMode = null) {
  switch (type) {
    case 'rail': return 'tempest';
    case 'ciws': return 'ciws';
    case 'flak': return 'flak';
    case 'autocannon': return 'autocannon';
    case 'plasma': return 'helios';
    case 'armata': return 'armata';
    case 'rocket':
    case 'torpedo':
    case 'bomb': return 'rocket';
    case 'beam': return beamMode === 'continuous' ? 'beamC' : 'beamP';
    case 'superweapon': return 'hexlance';
    default: return 'generic';
  }
}

/**
 * Rodzina stempla ze źródła trafienia: id broni (string), pocisk gry (`vfxKey`, `type`) albo opis
 * broni z MASTER_WEAPONS (`id`, `category`, `beamMode`). Bez alokacji.
 */
export function stampFamilyFor(src) {
  if (!src) return 'generic';
  if (typeof src === 'string') return WEAPON_STAMP_FAMILY[src] || (STAMP[src] ? src : 'generic');
  const key = src.vfxKey || src.id || src.weaponId || null;
  if (key && WEAPON_STAMP_FAMILY[key]) return WEAPON_STAMP_FAMILY[key];
  return stampFamilyForType(src.type || src.category || null, src.beamMode || null);
}

/** Moc rozmiaru broni (S 0,8 … Capital 1,6) ze źródła; string / brak → 1. */
export function stampPowerFor(src) {
  if (!src || typeof src !== 'object') return 1;
  return STAMP_SIZE_POWER[src.weaponSize || src.size] || 1;
}

/** Promień rażenia flaku ze źródła (pocisk: flakBurstRadius; broń: flakBurstRadius) albo 0. */
export function stampFlakRadiusFor(src) {
  if (!src || typeof src !== 'object') return 0;
  return Number(src.flakBurstRadius) || 0;
}

/** Wpis stempla rodziny w wariancie (brak wariantu → impact; brak rodziny → generic). */
export function stampEntry(family, variant = 'impact') {
  const f = STAMP[family] || STAMP.generic;
  return f[variant] || f.impact;
}
