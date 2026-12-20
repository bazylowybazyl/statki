// Jednostki wejścia są wspólne dla chmur lokalnych, SDF i orbity.
// Punkt w km względem środka planety, przed odjęciem dryfu pogody.
import { normalize } from 'three/tsl';

export const PODSTAWA = 1.24, STROP = 11.6, PIETRO_WYSOKIE = 12.35;
export const WIATR_MS = [21, 3, 14];

// Jedyny punkt zmiany gęstości. "odczyt" to opis dla budowniczego grafu,
// nie uniform. Bez zmiany zwracamy oryginalny węzeł, także bez przeliczeń
// współrzędnych. Na orbicie cofamy wizualne rozciągnięcie pionu.
export function gestoscChmur(p, punkt, baza, odczyt, pietroOrbity = null) {
  if (!p.zmiana) return baza;
  const km = pietroOrbity === null ? punkt
    : normalize(punkt).mul(pietroOrbity.mul(STROP - PODSTAWA).add(p.R + PODSTAWA));
  // W objętości odczytujemy gęstość tam, skąd napłynęło powietrze.
  // Gotowe wartości (np. z wypieku) dostają tę samą zmianę zagęszczenia.
  const ruch = p.zmiana.przeplyw?.(km, p.n);
  const gestosc = typeof baza === 'function' ? baza(ruch.xyz, ruch.w) : baza;
  return p.zmiana.gestosc(km, gestosc, odczyt, ruch);
}

// Predykat TSL bada CAŁY odcinek przed pierwszym skokiem. Ten sam
// wynik może oznaczać piksel pełnej rozdzielczości bez historii klatek.
export function zajetyOdcinek(p, o, ray, start, odcinek) {
  if (!p.zmiana) return null;
  return p.zmiana.przecina(o.add(ray.mul(start)), o.add(ray.mul(start.add(odcinek)))).toVar();
}
