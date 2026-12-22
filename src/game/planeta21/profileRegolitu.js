// Merkury i Luna: liczby gruntu bez powietrza.
//   regolit.prog      [równina, wyżyna] tangens zmierzonego nachylenia, między którymi rośnie rzeźba, a gdy stroma jest
//                     też okolica, również liczba kraterów
//   regolit.fale      pofałdowanie: udział amplitud z `pole.js` na równinie i wyżynie, oktawy `od`…`do`, ku najmniejszym
//                     wszędzie `drobne`. Dalsze oktawy (poniżej 2 cm) ma tylko obraz.
//   regolit.kratery   [oktawa, równina, wyżyna, zatarcie, odmiana] udział komórek siatki z kraterem (średnica to 0,34–0,8
//                     komórki) i jak mało jest świeżych (`oktawaKraterow`). Mały krater zaciera się najszybciej.
//   swiatlo           moc Słońca (na Merkurym świeci kilka razy mocniej, `cialo.jasnosc` w `planetyLotu.js` robi to samo
//                     z globem), szarosc (jasność mapy, ku której blisko gruntu dąży barwa prowincji: oko się przystosowuje),
//                     polcien (tangens połowy jego tarczy), wypelnienie (światło odbite od gruntu w cieniu),
//                     wstecz (jaśniejszy grunt patrząc od strony Słońca), ziarno i plamy (faktura z bliska),
//                     swieze i stoki (o ile jaśniejsze są świeże kratery i strome ściany),
//                     rozmycie (plamy mapy mniejsze od tylu metrów znikają przy zejściu)
//   slady             pył spod dysz, ziemia i popiół po rozbiciu, cień okrętu (`przyGruncie.js`, `podmuch3D.js`)
//   kamienie, promien, przejrzystosc: opis w `dema/planeta-seamless/profil.js`
// Krater mniejszy niż ok. 250 m jest wszędzie, bo starsze ściera kolejne uderzenie. Większe na bazaltowych
// morzach są rzadkie, a na wyżynach stoją brzeg w brzeg aż do rozmiarów, które niesie pomiar.
const wspolne = {
  // Bez powietrza dal jest tak samo ostra jak grunt pod nogami.
  przejrzystosc: 1e6,
  promien: [[0.84, 0.835, 0.82], [0.84, 0.835, 0.82]]
};
const slady = { proznia: true, cien: [0.975, 0.975, 0.97], rozmycie: [0.00008, 0.03, 0.03, 0.6] };

export const PROFIL_LUNY = {
  ...wspolne,
  regolit: {
    prog: [0.018, 0.095],
    fale: { od: 3, do: 11, rownina: 0.05, wyzyna: 0.42, drobne: 0.42 },
    kratery: [[2, 0.04, 0.8, 1], [2, 0, 0.6, 1.4, 29], [3, 0.13, 1, 1], [3, 0, 0.9, 1.5, 29], [4, 0.4, 1, 1.2],
      [4, 0, 0.9, 1.6, 29], [5, 0.9, 1, 1.6], [6, 1, 1, 2], [7, 1, 1, 2.3], [8, 1, 1, 2.5], [9, 1, 1, 2.5], [10, 1, 1, 2.5]]
  },
  swiatlo: { moc: 1.0, szarosc: 0.24, rozmycie: 3500, polcien: 0.012, wypelnienie: [0.036, 0.036, 0.037], wstecz: 0.42, ziarno: 0.9, plamy: 0.42, swieze: 0.45, stoki: 0.22 },
  kamienie: {
    otoczenie: [0.036, 0.036, 0.037], mgla: [0, 0, 0],
    bazalt: [[0.150, 0.146, 0.137], [0.390, 0.380, 0.352]], piaskowiec: [[0.150, 0.146, 0.137], [0.390, 0.380, 0.352]],
    glaz: [[0.160, 0.156, 0.147], [0.400, 0.390, 0.362]],
    zasieg: 300, skala: [0.16, 1.7], pulap: 30000, rownina: { glazy: 0.15, pustka: 0.45 }
  },
  slady: { ...slady, pyl: [[0.300, 0.293, 0.272], [0.360, 0.352, 0.328]], ziemia: [0.150, 0.146, 0.136], popiol: [0.030, 0.029, 0.028] }
};

export const PROFIL_MERKUREGO = {
  ...wspolne,
  regolit: {
    prog: [0.014, 0.062],
    fale: { od: 3, do: 11, rownina: 0.05, wyzyna: 0.38, drobne: 0.42 },
    kratery: [[1, 0.05, 0.4, 1], [2, 0.1, 0.85, 1], [2, 0, 0.6, 1.4, 29], [3, 0.2, 1, 1], [3, 0, 0.8, 1.5, 29], [4, 0.45, 1, 1.2],
      [5, 0.9, 1, 1.6], [6, 1, 1, 2], [7, 1, 1, 2.3], [8, 1, 1, 2.5], [9, 1, 1, 2.5], [10, 1, 1, 2.5]]
  },
  swiatlo: { moc: 1.45, szarosc: 0.2, rozmycie: 8000, polcien: 0.014, wypelnienie: [0.040, 0.039, 0.037], wstecz: 0.4, ziarno: 0.9, plamy: 0.42, swieze: 0.6, stoki: 0.25 },
  kamienie: {
    otoczenie: [0.040, 0.039, 0.037], mgla: [0, 0, 0],
    bazalt: [[0.105, 0.102, 0.098], [0.285, 0.276, 0.264]], piaskowiec: [[0.105, 0.102, 0.098], [0.285, 0.276, 0.264]],
    glaz: [[0.110, 0.107, 0.102], [0.300, 0.290, 0.277]],
    zasieg: 300, skala: [0.16, 1.7], pulap: 30000, rownina: { glazy: 0.15, pustka: 0.45 }
  },
  slady: { ...slady, pyl: [[0.225, 0.218, 0.209], [0.270, 0.262, 0.251]], ziemia: [0.105, 0.102, 0.098], popiol: [0.028, 0.027, 0.026] }
};
