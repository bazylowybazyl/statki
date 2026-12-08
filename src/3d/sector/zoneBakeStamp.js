// src/3d/sector/zoneBakeStamp.js — JEDNOSTKI WYPIEKU strefy i STEMPEL plików (decyzja SPEC 2026-11-24: obrazy tła
// strefy to gotowe pliki `public/assets/strefa/`, wypiekane offline narzędziem `scripts/webgpu/strefa-wypiek.mjs`).
//
// Jednostka = obraz: tło galaktyki 2560 × 1600 (styl „galaktyka”, nastawa `gra`, bez gwiazd) i sześć wariantów mgławic
// 1280 × 800 (styl „mgławica”, nastawa wariantu + kompozycja duszka). Nastawy i ziarna wypieku liczy się TU (wypiekacz w
// grze — zapas — i narzędzie biorą je z tej samej funkcji). Stempel = ziarno i wersja sektora, wersja wypieku, rozmiary,
// pliki i HASZ nastaw — gra porównuje stempel pliku ze stemplem liczonym z kodu (zmiana nastaw stylu, ziarna sektora albo
// rozmiarów = pliki nieaktualne → wypiek w grze jako zapas + ostrzeżenie; strażnik `tests/zoneView.test.mjs`).
// Kodowanie pliku: wartość tekstury wypieku (po odwróceniu ACES gry, w [0, 1] — `acesGryInv` przycina) zapisana jako sRGB
// 8 bit z ditheringiem ±1 LSB (jak `nebula.webp`), WebP bezstratny; gra czyta teksturę jako sRGB (dekodowanie sprzętowe).
import { GALAKTYKA_DEFAULTS, GALAKTYKA_PRESETS } from '../skybake/styleGalaktyka.js';
import { MGLAWICA_DEFAULTS, MGLAWICA_PRESETS } from '../skybake/styleMglawica.js';
import { hashU32 } from '../../game/sector/index.js';
import { CLOUD_NOISE } from './zoneCloudNoise.js';

/** Wersja wypieku (zmiana kodowania, kompozycji albo stylu poza nastawami → +1, pliki do wypieku od nowa). */
export const ZONE_BAKE_VERSION = 1;
/** Katalog plików względem strony (worker przepina fetch na adres strony). */
export const ZONE_BAKE_DIR = 'assets/strefa/';

export const NEBULA_VARIANTS = Object.freeze([
  { name: 'gra', preset: 'gra' },
  { name: 'kolorowa', preset: 'kolorowa' },
  { name: 'rozeta', preset: 'rozeta' },
  { name: 'filary', preset: 'filary' },
  { name: 'fiolet', preset: 'fiolet' },
  { name: 'pylowa', preset: 'pylowa' }
]);
export const NEBULA_BAKE_SIZE = Object.freeze({ width: 1280, height: 800 });
export const BG_BAKE_SIZE = Object.freeze({ width: 2560, height: 1600 });
/** Kompozycja duszka: masa główna w środku, wydłużona wzdłuż x (elipsa danych), bez mgiełki tła (brzegi czarne). */
export const SPRITE_COMPOSITION = Object.freeze({ srodekX: 0, srodekY: 0, kat: 0, wydluzenie: 1.45, rozmiar: 0.3, masyRozmiar: 0.55, mgielka: 0, gwiazdy: 0 });

/**
 * Jednostki wypieku sektora o ziarnie `seed`: { name, file, style, width, height, seed (ziarno wypieku), params (pełne
 * nastawy stylu) } — tło, potem warianty mgławic w kolejności NEBULA_VARIANTS.
 */
export function zoneBakeUnits(seed) {
  const s = seed >>> 0;
  const units = [{
    name: 'tlo', file: 'tlo.webp', style: 'galaktyka', width: BG_BAKE_SIZE.width, height: BG_BAKE_SIZE.height,
    seed: (hashU32(s, 'tło') % 9999) + 1,
    params: { ...GALAKTYKA_DEFAULTS, ...(GALAKTYKA_PRESETS.gra || {}), gwiazdy: 0 }
  }];
  NEBULA_VARIANTS.forEach((v, i) => units.push({
    name: `mglawica-${v.name}`, file: `mglawica-${v.name}.webp`, style: 'mglawica',
    width: NEBULA_BAKE_SIZE.width, height: NEBULA_BAKE_SIZE.height,
    seed: (hashU32(s, 'mgławica-wypiek', i) % 9999) + 1,
    params: { ...MGLAWICA_DEFAULTS, ...(MGLAWICA_PRESETS[v.preset] || {}), ...SPRITE_COMPOSITION }
  }));
  return units;
}

/** Stempel plików dla sektora (`seed`, `version`) — liczony z kodu; plik `stempel.json` musi mieć to samo. */
export function zoneBakeStamp(seed, version) {
  const units = zoneBakeUnits(seed);
  const key = JSON.stringify(units.map((u) => [u.name, u.style, u.width, u.height, u.seed, u.params]));
  return {
    v: ZONE_BAKE_VERSION,
    sectorSeed: seed >>> 0,
    sectorVersion: version,
    kodowanie: 'srgb8-dither-acesGryInv',
    hash: hashU32(key) >>> 0,
    pliki: units.map((u) => ({ name: u.name, file: u.file, width: u.width, height: u.height })),
    // kafle szumu chmur (`zoneCloudNoise.js`, narzędzie `scripts/strefa-szum.mjs`) — osobna wersja wzoru
    szum: { v: CLOUD_NOISE.version, size: CLOUD_NOISE.size, pliki: [...CLOUD_NOISE.files] }
  };
}

/** Czy stempel pliku pasuje do stempla z kodu (pola główne i lista plików). */
export function zoneBakeStampMatches(fileStamp, codeStamp) {
  if (!fileStamp || !codeStamp) return false;
  for (const k of ['v', 'sectorSeed', 'sectorVersion', 'kodowanie', 'hash']) if (fileStamp[k] !== codeStamp[k]) return false;
  return JSON.stringify(fileStamp.pliki) === JSON.stringify(codeStamp.pliki);
}

/** Czy kafle szumu chmur w plikach pasują do wzoru z kodu (wersja, rozmiar, nazwy). */
export function zoneCloudNoiseStampMatches(fileStamp, codeStamp) {
  return !!(fileStamp && codeStamp) && JSON.stringify(fileStamp.szum || null) === JSON.stringify(codeStamp.szum);
}
