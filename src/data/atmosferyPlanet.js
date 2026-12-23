// ============================================================
// ATMOSFERY PLANET UKŁADU SŁONECZNEGO W NOWEJ GRZE (dane czyste: bez three, DOM i okna).
//
// Jedno źródło dla obrazu (`src/3d/atmosferaPlanet.js` — powłoka z rozpraszaniem w trybie `Core3D.jedenSwiat`) i rozgrywki
// (`src/gra/cialaNiebieskie.js` — grubość atmosfery: wlot w kulę, zakres głębi kadru). Model i liczby z dema
// `dema/planeta-zblizenie.html` (`atmosphereUniforms` w `src/3d/planetGen/planetGenShell.tsl.js`): powłoka 1,07 R,
// wysokość skali 0,012 R, grubość optyczna pionu 0,1 + 0,2 · mgiełka planety, siła 1,25 · max(0,35, siła poświaty).
// Wszystkie długości w promieniach planety (R = 1).
//   grubosc — wysokość powłoki nad powierzchnią (powłoka = 1 + grubosc); ~6 wysokości skali — powietrze gaśnie do ~0,3%
//   hs      — wysokość skali gęstości e^(−h / hs)
//   gestosc — grubość optyczna pionu dla najmocniej rozpraszanej barwy
//   sila    — mnożnik jasności powłoki
//   beta    — barwa rozpraszania (największa składowa = 1; błękitne atmosfery z rozjazdem jak w Rayleighu)
//   mie     — rgb barwa mgiełki pod słońce, a — siła
// Planety bez wpisu (Merkury) nie mają atmosfery.
// ============================================================

const z = (o) => Object.freeze({ ...o, beta: Object.freeze(o.beta), mie: Object.freeze(o.mie) });

export const ATMOSFERY_PLANET = Object.freeze({
  // Ziemia: dokładnie liczby dema dla planety terrańskiej z wodą (mgiełka 1,0, poświata 0,95)
  earth: z({ grubosc: 0.07, hs: 0.012, gestosc: 0.3, sila: 1.19, beta: [0.2, 0.47, 1.0], mie: [1.0, 0.9, 0.78, 0.1] }),
  // Mars: rzadka, płowa (barwa dnia poświaty 0,85 / 0,5 / 0,3, mgiełka 0,32, siła poświaty 0,55)
  mars: z({ grubosc: 0.06, hs: 0.01, gestosc: 0.164, sila: 0.69, beta: [1.0, 0.59, 0.35], mie: [1.0, 0.86, 0.7, 0.12] }),
  // Wenus: żółtawa i cienka, bo liczy się od wierzchu chmur (reguła `wenus`)
  venus: z({ grubosc: 0.03, hs: 0.0052, gestosc: 0.2, sila: 0.8, beta: [1.0, 0.82, 0.45], mie: [1.0, 0.88, 0.62, 0.16] }),
  // olbrzymy: beżowe Jowisz i Saturn, błękitne Uran i Neptun
  jupiter: z({ grubosc: 0.07, hs: 0.012, gestosc: 0.12, sila: 0.94, beta: [1.0, 0.89, 0.72], mie: [1.0, 0.9, 0.75, 0.1] }),
  saturn: z({ grubosc: 0.07, hs: 0.012, gestosc: 0.12, sila: 0.94, beta: [1.0, 0.88, 0.63], mie: [1.0, 0.9, 0.72, 0.1] }),
  // Uran: cienka i rzadka. Przy większej gęstości światło przy brzegu tarczy czerwienieje, a metan Urana czerwień pochłania
  uranus: z({ grubosc: 0.07, hs: 0.006, gestosc: 0.045, sila: 0.8, beta: [0.34, 0.84, 1.0], mie: [0.40, 0.85, 1.0, 0.05] }),
  // Neptun: jak Uran, tylko głębszy błękit. Gęstsza powłoka bieliła cały brzeg tarczy
  neptune: z({ grubosc: 0.07, hs: 0.006, gestosc: 0.05, sila: 0.8, beta: [0.16, 0.42, 1.0], mie: [0.30, 0.52, 1.0, 0.05] })
});

/** Klucz planety (id / name / label, małe litery) → wpis atmosfery albo null. */
export function atmosferaPlanetyDane(p) {
  const kandydaci = typeof p === 'string' ? [p] : [p?.id, p?.name, p?.label];
  for (const k of kandydaci) {
    const s = String(k || '').trim().toLowerCase();
    if (ATMOSFERY_PLANET[s]) return ATMOSFERY_PLANET[s];
  }
  return null;
}
