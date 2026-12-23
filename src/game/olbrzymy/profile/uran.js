// Uran, profil startowy (sesja Urana go dopieszcza). Gładka, prawie pełna pokrywa barwy z mapy, pod nią piętro siarkowodoru.
// Metan w gazie zjada czerwień, więc im głębiej, tym zimniejszy turkus.
export const PROFIL_URANA = {
  id: 'uranus', przeplyw: 'uran',
  // Luminancja mapy 0,31–0,38, jasna czapa północna do 0,5. Pokrywa nie ma prześwitów: z orbity nie widać żadnych.
  pokrywa: { jasnosc: [0.32, 0.48], wierzch: [-6, 7], grubosc: [8, 14], gestosc: 0.24, krycie: [0.02, 0.1, 0.03], kleby: [2.6, 0.9],
    spokoj: 0.45, skale: [220, 44], warp: [14, 4] },
  pietra: [{ wierzch: -42, spod: -58, faluje: 5, krycie: 0.85, gestosc: 0.3, barwa: [0.2, 0.46, 0.52], zMapy: 0.6, skala: 260 }],
  wiry: { kopula: -4, kolnierz: 2 },
  gaz: { skala: 28, rozpraszanie: [0.0007, 0.0014, 0.0021], pochlanianie: [0.004, 0.0009, 0.0004], barwa: [0.72, 0.95, 1],
    mgla: { od: 10, do: 46, gestosc: 0.0006, barwa: [0.7, 0.94, 1] } },
  swiatlo: { niebo: [0.1, 0.17, 0.2], wglab: [18, 48, 56], podPokrywa: 0.5 },
  okrety: { zGory: [0.5, 0.72, 0.78], zDolu: [0.22, 0.42, 0.5] }
};
