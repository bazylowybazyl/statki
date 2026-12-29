// STOCZNIA WOJSKOWA — ODCZYT PLIKU OBRAZU (czysty, bez three). `assets/terra-nova/stocznia-w/stocznia.bin` pakuje `scripts/stocznia-w-gry/model.mjs` z projektu w Blenderze.
//
// Plik po rozpakowaniu: wiersz JSON, znak końca wiersza, dane. Wierzchołek ma 16 bajtów (cztery u32):
//   0: x | y << 16      1: z | tworzywo << 16 | światło planety << 24      2: normalna 12 + 12 bitów (ośmiościan) | pół szerokości świecącego paska << 24      3: światło lamp, RGB i wspólny wykładnik
// Miejsce to `od + krok · liczba` strefy, w metrach od początku stoczni, zgięte po obręczy. Świecące trójkąty mają zamiast normalnej kierunek w poprzek paska.

/** Największa liczba tworzyw, jaką zna materiał. */
export const TWORZYW = 192;
export function czytajStocznie(bajty) {
  const k = bajty.indexOf(10), opis = JSON.parse(new TextDecoder().decode(bajty.subarray(0, k))), dane = bajty.slice(k + 1).buffer; if (opis.wersja !== 1) throw new Error('stocznia.bin: wersja ' + opis.wersja); if (opis.paleta.length > TWORZYW) throw new Error('stocznia.bin: za dużo tworzyw');
  const mapa = (C) => ({ ...C, dane: new Uint8Array(dane, C.dane[0], C.dane[1]) }), poziomy = opis.poziomy.map((L) => L.map((s) => ({ ...s, V: new Uint32Array(dane, s.V[0], s.V[1]), I: s.szeroki ? new Uint32Array(dane, s.I[0], s.I[1]) : new Uint16Array(dane, s.I[0], s.I[1]) })));
  return { paleta: opis.paleta, poziomy, slonce: opis.slonce, cien: mapa(opis.cien), cienG: mapa(opis.cienG), bajty: dane.byteLength };
}
/** Strefa → miejsca wierzchołków [m] (narzędzia i testy). */
export function miejscaStrefy(s) { const w = new Float32Array(3 * s.ile); for (let i = 0; i < s.ile; i++) { const a = s.V[4 * i]; w[3 * i] = s.od[0] + s.krok[0] * (a & 65535); w[3 * i + 1] = s.od[1] + s.krok[1] * (a >>> 16); w[3 * i + 2] = s.od[2] + s.krok[2] * (s.V[4 * i + 1] & 65535); } return w; }

/** Teksel mapy cienia → droga powierzchni wzdłuż promieni [m] (−∞ — nic) i część teksela, którą zajmuje. */
export function tekselCienia(C, x, y) { const i = 2 * (y * C.szer + x), k = C.dane[i] + 256 * C.dane[i + 1]; return k < 8 ? { s: -Infinity, czesc: 0 } : { s: C.s[0] + (k >> 3) / 8191 * (C.s[1] - C.s[0]), czesc: ((k & 7) + 1) / 8 }; }
/** Mapa cienia jest z pełnego modelu. O tyle metrów głębiej leżą ścianki lżejszych poziomów; bez zapasu kule i zbiorniki z daleka są czarne. */
export const LUZ_CIENIA = Object.freeze([0, 45, 130]);
/** Do tylu metrów od brzegu strefy stoi poziom 0 i poziom 1, a dalej niż `kres` nie ma jej wcale. */
export const PROGI = Object.freeze({ bliski: 4200, sredni: 21000, kres: 420000 });
/** Poziom strefy (−1: nie rysuje się) z odległości od jej pudła. `byl` — dzisiejszy, `q` — mnożnik jakości; zapas 6% trzyma poziom na granicy. */
export function poziomStrefy(odl, byl, q = 1) { const p = (prog, nr) => prog * q * (byl >= 0 && byl <= nr ? 1.06 : 1); return odl > PROGI.kres ? -1 : odl > p(PROGI.sredni, 1) ? 2 : odl > p(PROGI.bliski, 0) ? 1 : 0; }
