// MIEJSCA POD MIASTA na szerokim ringu (czyste). Miasto zajmuje całą szerokość obręczy, wzór: docs/nowa-gra/KONTRAKT-miasta-ringu-2026-12-27.md.
// Teren pod nimi jest niski i spokojny, bez gór, morza i własnych osad. Po zmianie listy puść wypiek (`scripts/ring-teren/wypiek.mjs`).
/** s — środek, pol — połowa długości [km od R01, w stronę ruchu w kanale]. Wojskowe stoi 900 km przed portem i tam zaczyna się gra.
 * `portal` patrz niżej. Rondo (km 2040) i bramy odnogi (2060 i 2470) zostają bez miasta. */
export const MIASTA_RINGU = [
  { id: 'wojsko', nazwa: 'wojsko', s: 41329, pol: 60, portal: 63 },
  { id: 'przemysl', nazwa: 'przemysł', s: 3000, pol: 60 },
  { id: 'rolnictwo', nazwa: 'rolnictwo', s: 5500, pol: 60 },
  { id: 'nauka', nazwa: 'nauka', s: 14900, pol: 60 }
];
/** Portale szybkiej kolei stoją tyle km od środka miasta. Pod gotowym miastem tunel sięga za brzeg zabudowy (`PORTAL_X` w `miastoWojsko.js`), pozostałe czekają na swój układ. */
export const portalMiasta = (m) => m.portal ?? 25;
/** Przejście spokojnego terenu w zwykły po obu końcach miasta [km]. */
export const PRZEJSCIE_MIASTA = 25;

/** Odległość od granicy najbliższego miasta [km], ujemna w środku. `obwod` w km. */
export function doMiasta(s, obwod) {
  let naj = Infinity;
  for (const m of MIASTA_RINGU) { let x = s - m.s; x -= Math.round(x / obwod) * obwod; naj = Math.min(naj, Math.abs(x) - m.pol); }
  return naj;
}
/** Udział miasta w terenie: 1 pod miastem, 0 za przejściem. */
export function udzialMiasta(s, obwod) {
  const t = Math.min(1, Math.max(0, 1 - doMiasta(s, obwod) / PRZEJSCIE_MIASTA));
  return t * t * (3 - 2 * t);
}
