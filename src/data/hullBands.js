// src/data/hullBands.js
//
// PIONOWY PAS KADŁUBA (myśliwce 3D, etap E3, 2026-12-02). Okręty zostają w płaszczyźnie gry (fizyka 2D, silnik
// belek), ale ich bryła zajmuje w osi z pas [zBot, zTop] nad / pod płaszczyzną. Pas mówi, gdzie w pionie JEST
// kadłub — jedno źródło dla dwóch użyć:
//   • E3 — prześwit AI myśliwców (mózg trzyma maszynę nad zTop + zapas albo pod zBot − zapas, gdy leci nad obrysem
//     kadłuba) i awaryjne wypchnięcie w pilocie (maszyna w pasie nad obrysem wychodzi pionowo najkrótszą drogą),
//     separacja myśliwiec–okręt tylko w pasie (± zapas);
//   • E4 — pas trafień broni 3D (pocisk myśliwca leci wzdłuż nosa w 3D; trafia kadłub tylko w pasie).
// Liczby z modeli Blendera (docs/SPIS-modeli-3d-statkow.md: fregata Custos, niszczyciel Hasta, pancernik Bellator,
// superkapitał Colossus — skala gry); kadłub bez modelu — ±70 j., czyli słup okrętu silnika belek
// (HULL_BODY_CONFIG.shipColumn, test pilnuje zgodności).
//
// Czysty moduł danych: bez window, DOM i importów. Wynik w polu encji (`__hullBand`) — bez alokacji po pierwszym
// odczycie; nowy obiekt tylko przy zmianie kadłuba encji.

/** Pas kadłuba bez modelu [j.] — słup okrętu silnika belek (`HULL_BODY_CONFIG.shipColumn`). */
export const HULL_BAND_DEFAULT_HALF = 70;

/** Pasy z modeli 3D, klucz = id profilu kadłuba (`HULL_RENDER_PROFILES`); [zBot, zTop] w j. gry. */
export const HULL_BANDS = Object.freeze({
  terran_frigate: Object.freeze([-23, 25.5]),      // Custos (fregata-tn.glb)
  corvus: Object.freeze([-23, 25.5]),              // Corvus — sprite i model Custosa
  terran_destroyer: Object.freeze([-34, 38]),      // Hasta (niszczyciel-tn.glb)
  terran_battleship: Object.freeze([-86, 114.5]),  // Bellator (pancernik-tn.glb)
  terran_supercapital: Object.freeze([-145, 199]), // Colossus (colossus-tn.glb)
  supercapital: Object.freeze([-145, 199])         // profil „supercapital” — sprite Colossusa
});

const SHIP_FRAME_ALIASES = Object.freeze({
  frigate: 'terran_frigate',
  destroyer: 'terran_destroyer',
  battleship: 'terran_battleship',
  carrier: 'terran_carrier',
  player: 'atlas'
});

/**
 * Id profilu kadłuba encji do pasa (ta sama droga co obraz: gracz — `model3DProfileId`, NPC — `shipFrame`, potem
 * typ i strona jak `getNpcHullRenderProfileId` w index.html). Null — nieznany (pas domyślny).
 */
export function hullBandProfileId(e) {
  if (!e) return null;
  const m = e.model3DProfileId;
  if (typeof m === 'string' && m) return m;
  const frame = e.shipFrame;
  if (typeof frame === 'string' && frame) {
    const f = frame.trim().toLowerCase();
    const id = SHIP_FRAME_ALIASES[f] || f;
    if (id && id !== 'atlas') return id;
  }
  const type = typeof e.type === 'string' ? e.type.toLowerCase() : '';
  if (type === 'battleship') return e.isPirate ? 'pirate_battleship' : 'terran_battleship';
  if (type === 'destroyer') return e.isPirate ? 'pirate_destroyer' : 'terran_destroyer';
  if (type.includes('frigate')) return e.isPirate ? 'pirate_frigate' : 'terran_frigate';
  if (type === 'supercapital') return 'terran_supercapital';
  if (type === 'pirate_supercapital') return 'pirate_supercapital';
  if (type === 'carrier') return 'terran_carrier';
  if (type === 'atlas') return 'atlas';
  return null;
}

/** Pas profilu: { zBot, zTop } (nowy obiekt — do tabel i testów; w pętlach — hullBandOf). */
export function hullBandForProfile(id) {
  const b = (id && HULL_BANDS[id]) || null;
  return b ? { zBot: b[0], zTop: b[1] } : { zBot: -HULL_BAND_DEFAULT_HALF, zTop: HULL_BAND_DEFAULT_HALF };
}

/**
 * Pionowy pas kadłuba encji: { zBot, zTop } [j. nad płaszczyzną gry]. Obiekt żyje w polu encji (`__hullBand`)
 * i zmienia się tylko przy zmianie kadłuba (pola `model3DProfileId`, `shipFrame`, `type`, `isPirate`) — w pętlach
 * AI bez alokacji. Wyniku nie modyfikuj.
 */
export function hullBandOf(e) {
  let b = e.__hullBand;
  if (b && b.m === e.model3DProfileId && b.f === e.shipFrame && b.t === e.type && b.p === !!e.isPirate) return b;
  const id = hullBandProfileId(e);
  const src = (id && HULL_BANDS[id]) || null;
  b = {
    zBot: src ? src[0] : -HULL_BAND_DEFAULT_HALF,
    zTop: src ? src[1] : HULL_BAND_DEFAULT_HALF,
    id,
    m: e.model3DProfileId, f: e.shipFrame, t: e.type, p: !!e.isPirate
  };
  e.__hullBand = b;
  return b;
}
