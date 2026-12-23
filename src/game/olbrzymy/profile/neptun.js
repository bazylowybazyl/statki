// Neptun, profil startowy (sesja Neptuna go dopieszcza). Granatowe piętro z mapy, a wysoko nad nim osobne białe chmury metanu
// z mapy krycia (`wysokie`). Ciemne plamy są zagłębieniami.
export const PROFIL_NEPTUNA = {
  id: 'neptune', przeplyw: 'neptun',
  // Luminancja piętra po przyciemnieniu z grafu kuli: 0,04–0,14. Próg krycia jest ujemny, więc prześwitów nie ma.
  pokrywa: { jasnosc: [0.045, 0.13], wierzch: [-8, 8], grubosc: [9, 16], gestosc: 0.26, krycie: [-0.2, -0.1, 0], kleby: [3.4, 1.1],
    spokoj: 0.4, skale: [190, 42], warp: [15, 5] },
  pietra: [{ wierzch: -40, spod: -56, faluje: 6, krycie: 0.8, gestosc: 0.3, barwa: [0.06, 0.16, 0.42], zMapy: 0.6, skala: 240 }],
  wysokie: { wierzch: 62, spod: 55, krycie: 1, gestosc: 0.28, barwa: [0.88, 0.92, 0.97] },
  wiry: { kopula: -5, kolnierz: 3 },
  gaz: { skala: 23, rozpraszanie: [0.0006, 0.0014, 0.0034], pochlanianie: [0.01, 0.0022, 0.0003], barwa: [0.5, 0.75, 1],
    mgla: { od: 12, do: 50, gestosc: 0.0005, barwa: [0.55, 0.78, 1] } },
  swiatlo: { niebo: [0.07, 0.13, 0.24], wglab: [16, 34, 62], podPokrywa: 0.5 },
  okrety: { zGory: [0.4, 0.56, 0.82], zDolu: [0.14, 0.24, 0.48] }
};
