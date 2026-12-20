// Montaż modelu przed wysłaniem do partii. Jeden zakres indeksów przypada
// na obiekt źródłowy w Blenderze. Podział nie zależy od położenia w świecie,
// obrotu portu, gięcia nabrzeża ani od liczby aktywnych instancji.
import porty from '../../../assets/terra-nova/porty-c.montaz.json' with { type: 'json' };
import zestaw from '../../../assets/terra-nova/orbita-21.montaz.json' with { type: 'json' };

export const MONTAZ_TN = Object.freeze({ ...porty, ...zestaw });

export function przypiszMontaz(g, model) {
  const czesci = MONTAZ_TN[model];
  if (!czesci) throw new Error('Brak podziału modelu ' + model);
  let koniec = 0;
  for (const c of Object.values(czesci)) {
    if (c.start !== koniec || !c.ile || c.ile % 3) throw new Error('Błąd zakresu części w ' + model);
    koniec += c.ile;
  }
  if (koniec !== g.index.count) throw new Error('Podział niezgodny z modelem ' + model);
  g.userData.montazTN = model;
  return g;
}

// Kopia tylko trafionej części, w ramach lokalnych siatki, po przeliczeniu
// promienia i w metrach. Nie przekazujemy buforów żywej geometrii workerowi.
export function wydzielCzescTN(g, kod) {
  const model = g.userData.montazTN;
  const opis = MONTAZ_TN[model]?.[kod];
  if (!opis) throw new Error('Nieznana część ' + model + '/' + kod);
  const ile = opis.ile, pos = g.attributes.position, nor = g.attributes.normal, rgb = g.attributes.color;
  const indeksy = new Uint32Array(ile), mapa = new Map();
  for (let j = 0; j < ile; j++) {
    const i = g.index.getX(opis.start + j);
    if (!mapa.has(i)) mapa.set(i, mapa.size);
    indeksy[j] = mapa.get(i);
  }
  const pozycje = new Float32Array(3*mapa.size), normalne = new Float32Array(pozycje.length);
  const kolor = new Float32Array(4*mapa.size);
  for (const [i,j] of mapa) {
    pozycje[3*j] = pos.getX(i); pozycje[3*j+1] = pos.getY(i); pozycje[3*j+2] = pos.getZ(i);
    normalne[3*j] = nor.getX(i); normalne[3*j+1] = nor.getY(i); normalne[3*j+2] = nor.getZ(i);
    kolor[4*j] = rgb.getX(i); kolor[4*j+1] = rgb.getY(i); kolor[4*j+2] = rgb.getZ(i); kolor[4*j+3] = rgb.getW(i);
  }
  return { model, kod, opis, pozycje, normalne, kolor, indeksy };
}
