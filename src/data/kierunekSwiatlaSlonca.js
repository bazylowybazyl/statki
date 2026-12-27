// ============================================================
// KIERUNEK ŚWIATŁA SŁOŃCA NA OKRĘTACH (nowa gra, runda 2 — przełącznik w grze „Światło Słońca”). Słońce leży w płaszczyźnie
// gry. W trybie 0° kierunek biegnie od celu kamery w 3D do środka tarczy. Warianty 30° i 49° narzucają elewację nad płaszczyzną.
// Ten sam kierunek biorą światło z cieniem (`DirectSun` w `planet3d.assets.js`), bryły belek (`kierunekSlonca`, `start.js`)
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

/** Przesunięcie światła od celu. (dx, dy, dz) to wektor ku Słońcu w osiach sceny. Wynik ma długość RAMIE_SWIATLA.
 * `przyCiele` domyślnie dla okrętu gracza. Dla nieruchomej stoczni na orbicie Ziemi podaj 0. */
export function przesuniecieSwiatla(dx, dy, out = [0, 0, 0], przyCiele = SWIATLO_SLONCA.przyCiele, dz = 0) {
  const xy2 = dx * dx + dy * dy;
  if (SWIATLO_SLONCA.elewacja === 0 || !xy2 || przyCiele === 1) {
    const k = RAMIE_SWIATLA / (Math.sqrt(xy2 + dz * dz) || 1);
    out[0] = !xy2 && !dz ? RAMIE_SWIATLA : dx * k;
    out[1] = dy * k;
    out[2] = dz ? dz * k : 0;
    return out;
  }
  const l = Math.sqrt(xy2), kat = SWIATLO_SLONCA.elewacja * Math.PI / 180;
  const e = przyCiele ? kat + przyCiele * (Math.atan2(dz, l) - kat) : kat;
  const h = Math.cos(e) * RAMIE_SWIATLA;
  out[0] = dx / l * h; out[1] = dy / l * h; out[2] = Math.sin(e) * RAMIE_SWIATLA;
  return out;
}
/** Znak Y odwraca się między grą a sceną. Tarcza ma z = 0. */
export function swiatloKadru(slonce, cam, out) {
  return przesuniecieSwiatla(slonce.x - cam.x, cam.y - slonce.y, out, SWIATLO_SLONCA.przyCiele, -(cam.cel?.[2] ?? 0));
}
/** Przełącznik: '49' | '30' | '0' (stopnie) albo liczba. */
export function ustawElewacjeSwiatla(v) {
  const s = String(v);
  SWIATLO_SLONCA.elewacja = s === '49' ? ELEWACJA_DAWNA : Math.max(0, Math.min(89, Number(v) || 0));
  return SWIATLO_SLONCA.elewacja;
}
