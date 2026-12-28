// Nagrania blachy, szkła i pętli z jednego pliku Opus (`public/sounds/zderzenia/`): cięcie na osobne bufory (czyste) i wczytanie na stronie.
// Źródło: „Trollvei 84” by @matthewabides, https://github.com/matthewthedude/rallybench, CC BY 4.0 (`public/sounds/zderzenia/LICENCJA.md`).
export const PROBKI = 48000;

/** `x` — cały plik zdekodowany do 48 kHz. Dekoder bywa opóźniony, więc miejsca liczą się od kliknięcia na początku. → { nazwa: [Float32Array…] } */
export function potnijNagrania(x, { znak, nagrania }, nazwy = Object.keys(nagrania)) {
  let gora = 0, od = 0;
  for (let i = 0; i < 3 * znak; i++) { const a = Math.abs(x[i]); if (a > gora) { gora = a; od = i - znak; } }
  if (!(gora > .1)) throw new Error('nagrania zderzeń: brak znacznika początku');
  const w = {};
  for (const id of nazwy) {
    if (!nagrania[id]) throw new Error('nagrania zderzeń: nie ma ' + id);
    w[id] = nagrania[id].map(([p, n]) => { const d = new Float32Array(n); d.set(x.subarray(Math.max(0, p + od), Math.min(x.length, p + od + n))); return d; });
  }
  return w;
}

/** Plik i tabela → bufory `nazwa_1`, `nazwa_2`… wpisane do `bufory`. Dekodowanie zawsze w 48 kHz, także gdy karta dźwiękowa chodzi szybciej. */
export async function wczytajNagrania(audio, okno, nazwy, bufory, przygotuj = null) {
  const pobierz = async (p) => { const r = await okno.fetch('/sounds/zderzenia/' + p, { priority: 'low' }); if (!r.ok) throw new Error(`${p}: HTTP ${r.status}`); return r; };
  const [tabela, dane] = await Promise.all([pobierz('nagrania.json').then((r) => r.json()), pobierz('nagrania.ogg').then((r) => r.arrayBuffer())]);
  const calosc = await new okno.OfflineAudioContext(1, 1, PROBKI).decodeAudioData(dane), P = potnijNagrania(calosc.getChannelData(0), tabela, nazwy);
  let ile = 0;
  for (const id of nazwy) for (let i = 0; i < P[id].length; i++) {
    const d = P[id][i], b = audio.createBuffer(1, d.length, PROBKI); if (przygotuj) przygotuj(id, d);
    b.getChannelData(0).set(d); bufory[`${id}_${i + 1}`] = b; ile++;
  }
  return ile;
}
