// ============================================================
// KIERUNEK ŚWIATŁA SŁOŃCA NA OKRĘTACH (nowa gra, runda 2 — przełącznik w grze „Światło Słońca”). Słońce leży w płaszczyźnie
// gry, a światło kierunkowe z mapą cienia (`DirectSun` w `planet3d.assets.js`) przychodzi z kierunku do Słońca podniesionego
// o `elewacja` stopni (dawne 2600 j. w bok i 3000 j. w górę = 49,1°); to samo biorą bryły belek (`kierunekSlonca`, `start.js`)
// i łuna mapy otoczenia płyt (obrót w pionie — `obrazOkretow.js`). Cień ciał (`cienCial.js`) liczy się zawsze z prawdziwego
// kierunku. Moduł czysty (bez three).
// `przyCiele` (0…1) zdejmuje podniesienie przy gruncie Luny i Merkurego (`src/gra/planeta21/obraz.js`): bez powietrza cienie na
// ziemi są ostre i biorą prawdziwy kierunek, a podniesione światło padałoby tam na okręt spod horyzontu.
// `przezPowietrze` (0…1) to ile światła tarczy dochodzi do okrętu gracza: pod zwartą pokrywą chmur (Wenus) prawie nic, tam
// kadłub oświetla samo niebo (`dema/planeta-seamless/oslonaTSL.js`). Mnoży jasność światła z cieniem w `DirectSun`.
// ============================================================
export const ELEWACJA_DAWNA = Math.atan2(3000, 2600) * 180 / Math.PI;
/** Długość ramienia światła (dawne √(2600² + 3000²)). */
export const RAMIE_SWIATLA = Math.sqrt(2600 * 2600 + 3000 * 3000);
export const SWIATLO_SLONCA = { elewacja: ELEWACJA_DAWNA, przyCiele: 0, przezPowietrze: 1 };

/** Przesunięcie światła od celu: (dx, dy) — kierunek do Słońca w płaszczyźnie (dowolna długość) → out [x, y, z] (scena).
 * `przyCiele` domyślnie dla okrętu gracza. Dla nieruchomej stoczni na orbicie Ziemi podaj 0. */
export function przesuniecieSwiatla(dx, dy, out = [0, 0, 0], przyCiele = SWIATLO_SLONCA.przyCiele) {
  const l = Math.sqrt(dx * dx + dy * dy) || 1, e = SWIATLO_SLONCA.elewacja * (1 - przyCiele) * Math.PI / 180;
  const h = Math.cos(e) * RAMIE_SWIATLA;
  out[0] = dx / l * h; out[1] = dy / l * h; out[2] = Math.sin(e) * RAMIE_SWIATLA;
  return out;
}
/** Przełącznik: '49' | '30' | '0' (stopnie) albo liczba. */
export function ustawElewacjeSwiatla(v) {
  const s = String(v);
  SWIATLO_SLONCA.elewacja = s === '49' ? ELEWACJA_DAWNA : Math.max(0, Math.min(89, Number(v) || 0));
  return SWIATLO_SLONCA.elewacja;
}
