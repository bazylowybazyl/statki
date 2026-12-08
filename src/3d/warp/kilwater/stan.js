// src/3d/warp/kilwater/stan.js — stan klatki kilwatera skoku gracza czytany przez inne moduły renderu (bez three).
//
// Pisze go sterownik (kilwaterGracza.js) w WarpNurt.update — w obu trybach renderu przed Core3D.render, więc kroki
// Core3D.fx tej klatki (pas asteroid) widzą świeże wartości.
//   • on — nowy warp włączony (domyślnie; `?warp=stary` — dawny obraz skoku: soczewka świata, smugi gwiazd, boki kadru);
//   • fieldVis — udział prawdziwego widoku pola pasa asteroid w skoku gracza (1 — pole widać, 0 — pas wyłączony): pas
//     w skoku nie jest rysowany (decyzja użytkownika 2026-10-27, reguła `pas-asteroid`) — dawniej od β soczewki świata,
//     przy nowym warpie od stanu skoku: ładowanie gasi pole tą samą krzywą co dawne „wstawanie świata”
//     (warpLensChargeBeta / chargeBeta), od kopu do zatrzymania 0, po nim pole wraca (stepWarpFieldFade).
export const KILWATER_STAN = {
  on: false,
  fieldVis: 1
};
