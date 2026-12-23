// Jowisz. Wysokości od 1 bara. Piętra z modelu równowagi: amoniak przy ok. 0,7 bara, wodorosiarczek amonu przy ok. 2 barach
// (−25 km), woda przy ok. 5–6 barach (−60 km). Grubości i uskok między strefą a pasem są w górnej granicy ocen, żeby rzeźba
// była czytelna przy planecie pomniejszonej pięciokrotnie w poziomie.
export const PROFIL_JOWISZA = {
  id: 'jupiter', przeplyw: 'jupiter',
  // Luminancja mapy Cassini: pasy 0,25–0,35, strefy 0,53–0,7.
  pokrywa: { jasnosc: [0.3, 0.55], wierzch: [-12, 24], grubosc: [8, 26], gestosc: 0.42, krycie: [0.07, 0.19, 0.07], kleby: [6.5, 1.5],
    spokoj: 0.3, skale: [168, 47], warp: [15, 5.5] },
  pietra: [
    { wierzch: -30, spod: -44, faluje: 9, krycie: 0.72, gestosc: 0.3, barwa: [0.5, 0.29, 0.15], zMapy: 0.6, skala: 190 },
    { wierzch: -64, spod: -82, faluje: 8, krycie: 0.66, gestosc: 0.36, barwa: [0.42, 0.4, 0.42], zMapy: 0.2, skala: 240 }
  ],
  wiry: { kopula: 9, kolnierz: -9 },
  gaz: { skala: 27, rozpraszanie: [0.0007, 0.00085, 0.0011], pochlanianie: [0.0002, 0.0005, 0.0012], barwa: [1, 0.95, 0.86],
    mgla: { od: 24, do: 58, gestosc: 0.00035, barwa: [1, 0.93, 0.8] } },
  swiatlo: { slonce: 1, niebo: [0.17, 0.17, 0.18], wglab: [46, 31, 20], podPokrywa: 0.42, zachod: 1 },
  okrety: { zGory: [0.92, 0.88, 0.8], zDolu: [0.5, 0.4, 0.31] },
  glebokosc: { ostrzezenie: 10, szkody: 14, zgniecenie: 24 }
};
