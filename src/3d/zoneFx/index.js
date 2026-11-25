// src/3d/zoneFx/ — efekty przejść strefy międzygwiezdnej (wylot, przylot, przechwycenie, powrót z bitwy, mapa układu
// ↔ mapa gwiezdna). Oś czasu (czysta), nakładka GPU z refrakcją (TSL), ekran ładowania (kanwa 2D strony).
// Demo: dema/przejscia-strefy.html; opis: reguła `strefa-w-grze`, docs/PLAN-mapa-gwiezdna.md § „SPEC wdrożenia w grze”.
export * from './zoneFxLook.js';
export * from './zoneFxOverlay.js';
export * from './zoneLoadingLook.js';
