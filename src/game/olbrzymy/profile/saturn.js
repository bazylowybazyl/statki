// Saturn. Ciążenie jest 2,4 raza słabsze niż na Jowiszu, więc atmosfera jest wyższa: piętra leżą rzadziej (amoniak przy ok. 1 barze,
// wodorosiarczek ok. 3 barów, woda ok. 9), a nad chmurami stoi gruba, kremowa mgła, która łagodzi rzeźbę i barwy pasów.
// Między piętrami jest pusto i jasno. Gaz jest przejrzysty na setki kilometrów, żeby z każdej przerwy było widać strop i następne
// morze chmur pod spodem. Rzeźbę biegunów (sześciokąt, oko cyklonu) dokłada `src/3d/olbrzymy/biegunSaturna.js`.
export const PROFIL_SATURNA = {
  id: 'saturn', przeplyw: 'saturn',
  // Luminancja mapy: pasy 0,29–0,38, strefy 0,46–0,52, równik 0,8–0,97, biegun 0,03–0,15.
  pokrywa: { jasnosc: [0.3, 0.8], wierzch: [-10, 30], grubosc: [11, 30], gestosc: 0.27, krycie: [0.0, 0.04, 0.02], kleby: [6.5, 1.5],
    spokoj: 0.4, skale: [230, 58], warp: [17, 5] },
  pietra: [
    { wierzch: -62, spod: -78, faluje: 14, krycie: 0.64, gestosc: 0.24, barwa: [0.86, 0.6, 0.36], zMapy: 0.4, skala: 250 },
    { wierzch: -148, spod: -184, faluje: 24, krycie: 0.84, gestosc: 0.26, barwa: [0.92, 0.93, 0.95], zMapy: 0, skala: 300 }
  ],
  wiry: { kopula: 9, kolnierz: -7 },
  gaz: { skala: 60, rozpraszanie: [0.00016, 0.00019, 0.00025], pochlanianie: [0.00002, 0.00006, 0.0002], barwa: [1, 0.9, 0.72],
    mgla: { od: 30, do: 96, gestosc: 0.0013, barwa: [1, 0.87, 0.66] } },
  swiatlo: { slonce: 0.94, niebo: [0.25, 0.27, 0.3], wglab: [330, 250, 170], podPokrywa: 0.72, zachod: 0.45 },
  okrety: { zGory: [0.64, 0.58, 0.47], zDolu: [0.44, 0.38, 0.3] }
};
