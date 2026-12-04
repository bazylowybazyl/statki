// src/3d/nozzleAxis.js
//
// OSIE DYSZ MAIN NA MODELU 3D OKRĘTU (2026-12-03, prośba użytkownika: „dysze main wciąż są płaskie — przykład
// flagowiec”). Hak między modułem modeli (ships3d/shipModels3DGame.js — wie, jaki model rysuje okręt i czy obraz ma
// wysokość) a systemem dysz (engineVfxSystem.js — struga MAIN, wylot dzwonu, iskry, plazma warpa) bez importu ciężkiego
// modułu modeli do efektów i testów. Moduł modeli wpisuje funkcje przy imporcie (strona i worker renderu).
//
//   ship(encja, out) → true, gdy okręt rysuje model 3D, a obraz ma wysokość (kamera gry pochylona albo kamery 3D);
//     out.id — model, out.k — skala modelu (j. świata na j. modelu), out.zb / out.zt — dół i góra bryły [j. modelu]
//     (ta sama warstwa głębi co kadłub: modelSlabDepth.js — struga chowa się za wysoką rufą jak bryła za bryłą);
//   mainZ(id, źródło dyszy, ox, oy) → wysokość osi dyszy MAIN pod markerem (ox, oy — offset dyszy w układzie sprite'a,
//     y w dół, jak SideNozzleFrame) [j. modelu]; moduł modeli pamięta wynik per źródło dyszy i model;
//   sideZ(id, źródło dyszy, ox, oy) → wysokość osi dzwonu dyszy SIDE na modelu [j. modelu] — ta sama, na której moduł
//     modeli stawia model dyszy (połowa burty pod markerem); struga i gaz SIDE wychodzą z dzwonu.
//
// Bez haka (testy, narzędzia bez modeli) albo z góry (`?izo=0`) — dawna struga na MAIN_EXHAUST_Z, obraz bit w bit.
export const NozzleAxis = {
  ship: null,
  mainZ: null,
  sideZ: null
};
