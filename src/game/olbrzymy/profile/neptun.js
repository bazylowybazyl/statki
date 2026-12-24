// Neptun. Granatowe piętro z mapy, wysoko nad nim włókniste białe chmury metanu z mapy krycia (`wysokie`), a Wielka Ciemna Plama to
// zagłębienie: pokrywa rozstępuje się w jej ciemnym środku i widać głębsze, ciemniejsze chmury. Miejsca z `NEPTUN_ATMOSFERA`.
// Luminancja piętra po przyciemnieniu z grafu kuli: pasy 0,05–0,14, wnętrze plamy do 0,05, jej brzeg od 0,09.
export const PROFIL_NEPTUNA = {
  id: 'neptune', przeplyw: 'neptun',
  pokrywa: { jasnosc: [0.05, 0.135], wierzch: [-9, 9], grubosc: [9, 16], gestosc: 0.26, krycie: [-0.2, -0.1, 0], kleby: [3.6, 1.1],
    spokoj: 0.45, skale: [190, 42], warp: [12, 4] },
  pietra: [
    { wierzch: -46, spod: -60, faluje: 11, krycie: 1.2, gestosc: 0.24, barwa: [0.012, 0.055, 0.26], zMapy: 0.6, skala: 210 },
    { wierzch: -100, spod: -122, faluje: 25, krycie: 0.86, gestosc: 0.2, barwa: [0.05, 0.14, 0.44], zMapy: 0, skala: 330 }
  ],
  wysokie: { wierzch: 62, spod: 55, krycie: 1, gestosc: 0.36, barwa: [0.88, 0.92, 0.97] },
  wiry: { kopula: -13, kolnierz: 4, otwarcie: 1, prog: 0.07 },
  gaz: { skala: 38, rozpraszanie: [0.00016, 0.0004, 0.00105], pochlanianie: [0.004, 0.0009, 0.00012], barwa: [0.4, 0.68, 1],
    mgla: { od: 12, do: 50, gestosc: 0.0004, barwa: [0.5, 0.75, 1] } },
  swiatlo: { niebo: [0.07, 0.13, 0.24], wglab: [22, 44, 76], podPokrywa: 0.5 },
  okrety: { zGory: [0.4, 0.56, 0.82], zDolu: [0.14, 0.24, 0.48] }
};
