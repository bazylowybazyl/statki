// Paleta robocza Złomiarzy (HD_PALETTES.work) w liniowym RGB materiałów GLB.
// Grafit i żółte pasy na poszyciu, stal nadbudówek, rdzawa blacha i ciepłe okna.
const FARBA = {
  pancerz: [0.07, 0.077, 0.084],
  pancerzCiemny: [0.745, 0.366, 0.014],
  pancerzNadbudowka: [0.266, 0.287, 0.31],
  maszynownia: [0.035, 0.037, 0.042],
  stal: [0.337, 0.356, 0.376],
  stalCiemna: [0.067, 0.069, 0.07],
  miedz: [0.3, 0.07, 0.035]
};

/** Raz na materiał modelu, bez zmiany nazw i kolejności w tablicy używanej przez wszystkie poziomy szczegółów. */
export function przemalujZlomiarzy(material) {
  const kolor = FARBA[material.name];
  if (kolor) return { ...material, pbrMetallicRoughness: { ...material.pbrMetallicRoughness, baseColorFactor: [...kolor, 1] } };
  if (material.name === 'okno') return { ...material, emissiveFactor: [1, 0.62, 0.28] };
  return material;
}

/** Orły i napisy leżą na tych samych płytach co pancerz. Usuwamy z obrazu tylko ich trójkąty. */
export function oznaczeniaTN(nazwa) {
  return nazwa === 'naklejkaOrzel' || nazwa === 'naklejkaTerraNova';
}
