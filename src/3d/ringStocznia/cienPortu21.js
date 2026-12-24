// CIEŃ RINGU (port, bramy, przęsła, kanał, doki, dworzec, tor). STYK, wersja startowa: bez cienia. Pełna treść w następnym commicie.
import { float } from 'three/tsl';

/** Okręt w cieniu brył ringu: { s — ile Słońca widać (0…1), okolica — ile otwartej przestrzeni wokół (0…1) }. Opis w `.tmp/zasada/STYK.md`. */
export function cienRinguNaOkret(rel, n) {      // eslint-disable-line no-unused-vars
  return { s: float(1).toVar(), okolica: float(1).toVar() };
}
