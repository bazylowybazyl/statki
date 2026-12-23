// Saturn, profil startowy (sesja Saturna go dopieszcza). Ciążenie jest 2,4 raza słabsze niż na Jowiszu, więc atmosfera jest wyższa:
// piętra leżą rzadziej (wodorosiarczek ok. 4 barów, woda ok. 10), a nad chmurami stoi gruba, ciepła mgła, która łagodzi rzeźbę.
export const PROFIL_SATURNA = {
  id: 'saturn', przeplyw: 'saturn',
  // Luminancja mapy: pasy 0,28–0,4, jasna strefa równikowa 0,8–0,95.
  pokrywa: { jasnosc: [0.32, 0.72], wierzch: [-8, 22], grubosc: [12, 30], gestosc: 0.3, krycie: [0.05, 0.16, 0.06], kleby: [5, 1.6],
    spokoj: 0.35, skale: [210, 56], warp: [16, 5] },
  pietra: [
    { wierzch: -72, spod: -90, faluje: 8, krycie: 0.75, gestosc: 0.28, barwa: [0.52, 0.36, 0.2], zMapy: 0.7, skala: 230 },
    { wierzch: -140, spod: -165, faluje: 9, krycie: 0.66, gestosc: 0.34, barwa: [0.44, 0.42, 0.42], zMapy: 0.2, skala: 280 }
  ],
  wiry: { kopula: 6, kolnierz: -5 },
  gaz: { skala: 48, rozpraszanie: [0.0005, 0.0006, 0.0008], pochlanianie: [0.0001, 0.0003, 0.0009], barwa: [1, 0.93, 0.78],
    mgla: { od: 22, do: 78, gestosc: 0.0006, barwa: [1, 0.9, 0.7] } },
  swiatlo: { niebo: [0.17, 0.16, 0.14], wglab: [120, 85, 52], podPokrywa: 0.42 },
  okrety: { zGory: [0.64, 0.58, 0.47], zDolu: [0.42, 0.34, 0.24] }
};
