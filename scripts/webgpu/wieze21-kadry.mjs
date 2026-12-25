// KADRY WIEŻ, wspólne dla gry (`wieze21-gra.mjs`) i podglądu na procesorze (`scripts/wieze21-podglad.mjs`). Miejsca [droga od R01, bok od osi kanału, wysokość] w metrach:
// `okret` — okręt gracza, `oko` patrzy na `cel`, `celKul` — cel, na który obracają się kule, `noc` — Słońce schowane za planetę, `start` — pierwszy kadr gry bez zmian.
/** Wielka wieża na rogu R59, wieża na wąskim murze M65 i oś bramy G0004. */
export const R59 = 112020, M65 = 122980, G4 = 144780;
export const KADRY = {
  start: { start: true },
  'dolot-brama': { okret: [G4, 24000, -300], oko: [G4 + 900, 26500, 700], cel: [G4, 11000, -900] },
  'kanal-121': { okret: [120400, 0, -200], oko: [119000, -300, 900], cel: [124500, 6200, -500] },
  'kanal-165': { okret: [165600, 0, -200], oko: [167000, -300, 900], cel: [161500, 6200, -500] },
  'z-gory': { okret: [125000, 16000, 0], oko: [125000, 13500, 9500], cel: [122500, 8000, -900] },
  'spod-ringu': { okret: [125000, 14000, -5000], oko: [126500, 12000, -8000], cel: [122000, 7000, -2600] },
  rog: { okret: [R59 + 3400, 14500, -1500], oko: [R59 + 2600, 15600, 500], cel: [R59, 11272, -1900] },
  'kula-przod': { okret: [R59 + 4000, 16000, -4000], oko: [R59 - 250, 12750, 120], cel: [R59, 11272, -330], celKul: [R59 - 1200, 16500, 900] },
  'kula-bok': { okret: [R59 + 4000, 16000, -4000], oko: [R59 + 1450, 11600, 60], cel: [R59, 11272, -330], celKul: [R59 - 1200, 16500, 900] },
  'kula-tyl': { okret: [R59 + 4000, 16000, -4000], oko: [R59 + 700, 10050, 260], cel: [R59, 11272, -330], celKul: [R59 - 1200, 16500, 900] },
  'kula-dol': { okret: [R59 + 4000, 16000, 0], oko: [R59 - 700, 12900, -5150], cel: [R59, 11272, -4300], celKul: [R59 - 1200, 16500, -9000] },
  'kula-sciana': { okret: [R59 + 4000, 16000, -4000], oko: [R59 + 1500, 13200, -1900], cel: [R59 + 350, 11950, -2371] },
  mur: { okret: [M65 + 2000, 9000, 0], oko: [M65 + 1100, 8300, 350], cel: [M65 - 400, 5600, -1500] },
  'mur-kula': { okret: [M65 + 4000, 12000, 0], oko: [M65 + 420, 6900, -330], cel: [M65, 6030, -560] },
  molo: { okret: [G4 + 4000, 19000, 0], oko: [G4 + 3400, 17000, -350], cel: [G4 + 2330, 14900, -900] },
  'daleko-20km': { okret: [100000, 16000, 0], oko: [92000, 17000, 3000], cel: [113000, 9000, -1500] },
  'orbita-130': { okret: [120000, 15000, 2000], oko: [112000, 60000, 118000], cel: [125000, 4000, -900] },
  'orbita-335': { okret: [120000, 15000, 2000], oko: [100000, 130000, 300000], cel: [130000, 4000, -900] },
  'noc-rog': { noc: true, okret: [R59 + 3400, 14500, -1500], oko: [R59 + 2600, 15600, 500], cel: [R59, 11272, -1900] },
  'noc-kanal': { noc: true, okret: [120400, 0, -200], oko: [119000, -300, 900], cel: [124500, 6200, -500] },
  'noc-kula': { noc: true, okret: [R59 + 4000, 16000, -4000], oko: [R59 + 900, 12600, 160], cel: [R59, 11272, -330], celKul: [R59 - 1200, 16500, 900] }
};
