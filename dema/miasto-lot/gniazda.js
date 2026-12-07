// Lot Bellatora nad miastem — GNIAZDA BRONI I DYSZE MAIN modelu `pancernik-tn` (dane, bez kodu).
//
// Układ modelu jak w pliku gry (`assets/ships3d/pancernik-tn.glb`, loader `shipGlb.js`): +X dziób, +Y lewa burta, +Z w
// górę, 1 j. = 1 j. gry, środek płótna sprite'a kadłuba w (0, 0).
//
// GNIAZDA — z raportu eksportu sesji Blendera (`.tmp/blender/pancernik-tn/eksport/raport.json`, pola `gniazda`
// i `wiezaGlowna`): gniazda gry (edytor `battleship`) przeniesione na model, `z` — pokład barbety pod wieżą. Broń jak
// w eksporcie (uzbrojenie NPC Terra Novy): Tempest Ion Mk II na gniazdach głównych, Helios PD na pomocniczych,
// wyrzutnie Grad / Cruise na rakietowych; w osi Yamato L — gniazdo `special` `m_yamato_l`, gdzie gra stawia Yamato L
// w miejscu wieży głównej wyciętej z pliku gry (`defaultNpcLoadout` Bellatora). Skala wież — klasa kadłuba L
// (`weapon3DScale(…, 'L')` = `skala` raportu: barbety modelu są pod nią).
//
// DYSZE MAIN — pozycje dysz edytora gry (`hardpointEditorDefaults.js`, `battleship.engines.main`: px sprite'a × 624 /
// 1158 j., y odwrócone), wylot = najdalszy ku rufie wierzchołek dzwonu w pliku gry (para wewnętrzna x −310,4, zewnętrzna
// x −288,4), promień dzwonu z pliku (z ±21,8 j.). Oś dysz z = 0 (eksport Terra Novy: z = 0 to oś dysz MAIN).

/**
 * Wieża: id, typ gniazda, pozycja modelu (x, y, z — pokład pod wieżą albo spód nad wieżą), broń gry (MASTER_WEAPONS),
 * `strona: 'dol'` — DOLNA BATERIA (decyzja użytkownika D3 2026-12-06, `docs/PLAN-lot-wysokosc.md` § 5.6–5.7: wieże
 * PRZENIESIONE z pokładu na płyty denne, liczba bez zmian — 21): ten sam model do góry nogami (`bellator.js`), lufy od
 * −70° do +8° w układzie okrętu. Na spodzie Tempest 07–10 i Helios PD 15–16; miejsce na kilu K1 (−100; 0; −59,5) wolne.
 */
export const GNIAZDA_BELLATORA = Object.freeze([
  { id: 'tempest2-01', typ: 'main', x: 257.2, y: 59.1, z: 31.75, bron: 'railgun_mk2' },
  { id: 'tempest2-02', typ: 'main', x: 257.2, y: -59.1, z: 31.97, bron: 'railgun_mk2' },
  { id: 'tempest2-03', typ: 'main', x: 207.3, y: 80.5, z: 34.2, bron: 'railgun_mk2' },
  { id: 'tempest2-04', typ: 'main', x: 207.3, y: -80.5, z: 34.21, bron: 'railgun_mk2' },
  { id: 'tempest2-05', typ: 'main', x: 193.7, y: 38.8, z: 42.01, bron: 'railgun_mk2' },
  { id: 'tempest2-06', typ: 'main', x: 193.7, y: -38.8, z: 40.51, bron: 'railgun_mk2' },
  // przeniesione na spód (D3, `docs/PLAN-lot-wysokosc.md` § 5.6–5.7): te same id, strona 'dol', z — najniższy punkt spodu
  // w kole barbety (pełna geometria, r 12 j.); dawne miejsca na pokładzie: 07–08 (12,1; ±127,2; 29,1), 09–10 (−68,9; ±127,7; 29,8 / 27,9)
  { id: 'tempest2-07', typ: 'main', strona: 'dol', x: 150, y: 100, z: -37, bron: 'railgun_mk2' },
  { id: 'tempest2-08', typ: 'main', strona: 'dol', x: 150, y: -100, z: -38, bron: 'railgun_mk2' },
  { id: 'tempest2-09', typ: 'main', strona: 'dol', x: -68.9, y: 127.7, z: -34.2, bron: 'railgun_mk2' },
  { id: 'tempest2-10', typ: 'main', strona: 'dol', x: -68.9, y: -127.7, z: -34.2, bron: 'railgun_mk2' },
  { id: 'heliosPd-11', typ: 'aux', x: 288.4, y: 41.5, z: 29.27, bron: 'laser_pd_mk1' },
  { id: 'heliosPd-12', typ: 'aux', x: 288.4, y: -41.5, z: 30.5, bron: 'laser_pd_mk1' },
  { id: 'heliosPd-13', typ: 'aux', x: 129, y: 135.4, z: 31.48, bron: 'laser_pd_mk1' },
  { id: 'heliosPd-14', typ: 'aux', x: 129, y: -135.4, z: 31.48, bron: 'laser_pd_mk1' },
  // na spód pionowo w dół (D3; spód nierówny o 6 j. — barbeta z Blendera wyrówna), dawniej z 35,5 na pokładzie
  { id: 'heliosPd-15', typ: 'aux', strona: 'dol', x: -173, y: 113.8, z: -43.3, bron: 'laser_pd_mk1' },
  { id: 'heliosPd-16', typ: 'aux', strona: 'dol', x: -173, y: -113.8, z: -43.3, bron: 'laser_pd_mk1' },
  { id: 'cruise-17', typ: 'missile', x: 32.8, y: 55.1, z: 33.5, bron: 'grad_launcher' },
  { id: 'cruise-18', typ: 'missile', x: 32.8, y: -55.1, z: 33.5, bron: 'grad_launcher' },
  { id: 'cruise-19', typ: 'missile', x: -52, y: 56, z: 33.5, bron: 'missile_rack' },
  { id: 'cruise-20', typ: 'missile', x: -52, y: -56, z: 33.5, bron: 'missile_rack' },
  // wieża główna modelu (środek pierścienia łożyska) — w grze Yamato L w gnieździe `special`
  { id: 'm_yamato_l', typ: 'special', x: -58, y: 0, z: 52, bron: 'special_yamato_l' }
]);

/** Klasa wież (skala `weapon3DScale`): L — jak NPC Bellator i barbety modelu. */
export const KLASA_WIEZ_BELLATORA = 'L';

/** Wyloty dzwonów dysz MAIN: (x, y, z) modelu i promień wylotu [j.]; oś wydechu −X. */
export const DYSZE_BELLATORA = Object.freeze([
  { x: -310.4, y: 58.3, z: 0, r: 21.5 },
  { x: -310.4, y: -58.3, z: 0, r: 21.5 },
  { x: -288.4, y: 115.0, z: 0, r: 21.5 },
  { x: -288.4, y: -115.0, z: 0, r: 21.5 }
]);

/** Pudło modelu (pełna geometria pliku gry): długość 619,7 j., dno −86,4 j., góra 114,5 j. */
export const PUDLO_BELLATORA = Object.freeze({ min: [-310.4, -190.7, -86.4], max: [309.3, 193.9, 114.5] });
