// Jednostki wejścia są wspólne dla chmur lokalnych, SDF i orbity.
// Punkt w km względem środka planety, przed odjęciem dryfu pogody.
import { clamp, max, normalize, smoothstep, sqrt, vec2 } from 'three/tsl';

export const PODSTAWA = 1.24, STROP = 11.6, PIETRO_WYSOKIE = 12.35;
export { WIATR_MS } from './pedChmur.js';

// Odwrotna mapa transportu w przekroju kilwateru. S to pole w jednostkach
// pola wyrwy. Między S=1 i S=3,2 pole źródłowe dogania S. Jego pochodna
// daje zagęszczenie na brzegu, więc wał odzyskuje masę z pustego rdzenia.
// Wynik zawiera względne przesunięcie do źródła i mnożnik gęstości.
export function transportKropel(s) {
  const u = clamp(s.sub(1).div(2.2), 0, 1).toVar();
  const brzeg = clamp(s.sub(0.78).div(0.44), 0, 1).toVar();
  const pole = max(0, s.sub(1.22)).add(brzeg.pow2().mul(0.22)).add(smoothstep(1, 3.2, s));
  const skala = sqrt(pole.div(max(1e-8, s))).sub(1);
  return vec2(skala, brzeg.add(u.mul(u.oneMinus()).mul(6 / 2.2))).toVar();
}

// Jedyny punkt zmiany gęstości. "odczyt" to opis dla budowniczego grafu,
// nie uniform. Bez zmiany zwracamy oryginalny węzeł, także bez przeliczeń
// współrzędnych. Na orbicie cofamy wizualne rozciągnięcie pionu.
export function gestoscChmur(p, punkt, baza, odczyt, pietroOrbity = null) {
  if (!p.zmiana) return baza;
  const km = pietroOrbity === null ? punkt
    : normalize(punkt).mul(pietroOrbity.mul(STROP - PODSTAWA).add(p.R + PODSTAWA));
  // W objętości odczytujemy gęstość tam, skąd napłynęło powietrze.
  // Gotowe wartości (np. z wypieku) dostają tę samą zmianę zagęszczenia.
  const ruch = p.zmiana.przeplyw?.(km, p.n, p);
  const gestosc = typeof baza === 'function' ? baza(ruch.xyz, ruch.w) : baza;
  return p.zmiana.gestosc(km, gestosc, odczyt, ruch);
}

// Predykat TSL bada CAŁY odcinek przed pierwszym skokiem. Ten sam
// wynik może oznaczać piksel pełnej rozdzielczości bez historii klatek.
export function zajetyOdcinek(p, o, ray, start, odcinek) {
  if (!p.zmiana) return null;
  return p.zmiana.przecina(o.add(ray.mul(start)), o.add(ray.mul(start.add(odcinek)))).toVar();
}
