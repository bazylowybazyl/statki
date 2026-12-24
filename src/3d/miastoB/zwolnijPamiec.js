// PALMA NOVA: KOPIE DANYCH, KTÓRE SĄ JUŻ NA KARCIE. three trzyma w pamięci strony każdą tablicę wierzchołków i każdy obraz, choć po wysyłce czyta z nich
// tylko typ i długość. Miasto to ok. 230 MB takich kopii, a gra i bez niego stoi tuż pod progiem, od którego przeglądarka zaczyna odśmiecać bez
// przerwy: z kopiami klatka co kilkanaście kroków trwała 12 ms zamiast 4. Zwalniamy tylko to, co na pewno jest na karcie i czego nikt nie zmieni.

const bufor = (a) => (a?.isInterleavedBufferAttribute ? a.data : a);
/** Zostaje pusta tablica tego samego typu: three rozpoznaje po niej format bufora i indeksu. → ile bajtów oddano. */
export function zwolnijAtrybut(renderer, atrybut) {
  const b = bufor(atrybut); if (!b?.array?.length || !renderer?.backend?.get?.(b)?.buffer) return 0;
  const n = b.array.byteLength; b.array = new b.array.constructor(0); return n;
}
/** Siatka o stałym kształcie: atrybuty i indeks. `zostaw` — nazwy atrybutów, które część jeszcze zapisuje. */
export function zwolnijSiatke(renderer, siatka, zostaw = []) {
  const g = siatka?.geometry; if (!g) return 0; let n = zwolnijAtrybut(renderer, g.index); for (const k of Object.keys(g.attributes)) if (!zostaw.includes(k)) n += zwolnijAtrybut(renderer, g.attributes[k]); return n;
}
/** Tekstura z danymi: wymiary zostają, bajty wszystkich poziomów odchodzą. */
export function zwolnijTeksture(renderer, t) {
  if (!t?.isTexture || !renderer?.backend?.get?.(t)?.texture) return 0; let n = 0;
  if (t.image?.data) { n += t.image.data.byteLength; t.image.data = null; } for (const m of t.mipmaps ?? []) if (m?.data) { if (m !== t.image) n += m.data.byteLength; m.data = null; } return n;
}
