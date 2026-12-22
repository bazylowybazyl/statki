// Wnętrze gryzu Ziemi w architekturze Terra Novy: wspólne wymiary. Czysty moduł (bryły, materiał, ściana i testy czytają to samo).
//
// RAMA: Y w górę wzdłuż osi gryzu, X wschód, Z południe, początek na dnie, środek otworu na wysokości BETA. Jednostka to ta
// sama miara co w dawnej elektrowni KOREK (gryz o promieniu 0,46), grupa jest pomniejszona o k = b / 0,46. Przy gryzie
// „średnim” jednostka ma 2216 km, więc 0,001 to 2,2 km.
import { EARTH_BITE } from '../../../data/earthBite.js';
import { earthBiteRadius, earthBiteRimPsi } from '../../earthBiteShape.js';

export const BETA = EARTH_BITE.radiusR;
const D = Math.PI / 180, TAU = Math.PI * 2;

/** Rodzaje powierzchni (`aPart.x`). `aPart`: rodzaj, ziarno (całe 0…256), parametr rodzaju, blask iluminacji 0…1. */
export const RODZAJ = Object.freeze({
  PORCELANA: 0,   // okładzina z płyt
  SATYNA: 1,      // żebrowana konstrukcja; parametr — odstęp żeber (ujemny: żebra w poprzek)
  ZLOTO: 2,       // anodowany tytan
  GRAFIT: 3,      // pokład techniczny; parametr > 0 — tor wózków tej szerokości (u wzdłuż toru)
  ZALUZJE: 4,     // ściana maszyny: żaluzje; parametr > 0 — rząd wentylatorów i krat szerokości 1,5 parametru
  PLAC: 5,        // płyta strefy robotów
  SZKLO: 6,       // szkło obiegu chłodziwa, panele odbiornika
  LISTWA: 7,      // ciepła listwa; parametr — jasność
  JON: 8,         // turkusowe szkło jonowe; parametr — jasność, u wzdłuż biegu impulsów
  BURSZTYN: 9,    // rurociąg z beczek
  ZAR: 10,        // cokół w lawie: parametr — żar 0…1,5; lustro stopu: 2 + jasność
  LAMPA: 11       // światło pozycyjne; parametr — częstotliwość [Hz]
});

export const PLATY = Object.freeze(EARTH_BITE.lobes.slice(0, 2).map(([k, a, faza]) => Object.freeze([k, a, faza * D])));
const gladko = x => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };
/**
 * Tarasy maszyn na ścianie: wysokość pokładu, szerokość, udział płatów gryzu na tej wysokości, liczba przerw i ich faza.
 * W przerwie krawędź chowa się w skałę, więc taras kończy się jak liść, a obwód gryzu nie zamienia się w kosz z obręczy.
 * Przerwy leżą między łękami (co 60°) i mijają się na kolejnych poziomach.
 */
export const TARASY = Object.freeze([[0.080, 0.030, 3, 30], [0.146, 0.047, 2, 90], [0.224, 0.048, 3, 90], [0.306, 0.043, 2, 30]]
  .map(([h, szer, ile, faza]) => Object.freeze({ h, szer, ile, faza: faza * D, w: gladko(Math.acos((BETA - h) / BETA) / (0.6 * 1.4907)) })));
export const PRZERWA = Object.freeze({ od: 0.52, doK: 0.97, gleb: 1.7 });
/** Suma dużych płatów gryzu w azymucie phi. */
export const platy = phi => { let s = 0; for (const [k, a, f] of PLATY) s += a * Math.cos(k * (phi - f)); return s; };

/** Promień gładkiej krawędzi tarasu: idzie za dużymi płatami gryzu, pomija drobne i zęby. Lustro w `material.js` (`cienTarasow`). */
export function krawedzTarasu(t, phi) {
  const r = BETA * (1 + t.w * platy(phi)), c = BETA - t.h;
  const cofa = gladko((Math.cos(t.ile * (phi - t.faza)) - PRZERWA.od) / (PRZERWA.doK - PRZERWA.od)) * PRZERWA.gleb;
  return Math.sqrt(r * r - c * c) - t.szer * (1 - cofa);
}

export const UKLAD = Object.freeze({
  mosty: 6,                 // szlaki co 60°: most z elektrowni, łęk po tarasach, winda za brzegiem
  rdzenR: 0.13,             // promień elektrowni
  poklady: [0.0455, 0.060, 0.074],
  wylotH: 0.073, wylotR: 0.0155,
  odbiornikH: 0.535, odbiornikR: 0.05,
  dokH: 0.21                // doki wind nad gruntem
});

/** Ściana gryzu wielkości b w jednostkach ramy: promień od środka otworu. */
export const sciana = (phi, psi, b) => earthBiteRadius(phi, psi, EARTH_BITE, b) * BETA / b;

/** Promień (od osi) ściany na wysokości h w azymucie phi. */
export function promienSciany(phi, h, b) {
  let lo = 0, hi = Math.PI * 0.52;
  for (let i = 0; i < 40; i++) {
    const m = (lo + hi) / 2;
    if (BETA - sciana(phi, m, b) * Math.cos(m) < h) lo = m; else hi = m;
  }
  return sciana(phi, lo, b) * Math.sin(lo);
}

/** Punkt na powierzchni Ziemi `odsun` za brzegiem gryzu w azymucie phi: { rho, y, kat } (kat — odchylenie pionu od osi). */
export function zaBrzegiem(phi, odsun, b) {
  const Rp = BETA / b, psi = earthBiteRimPsi(phi, EARTH_BITE, b), r = sciana(phi, psi, b);
  const kat = 2 * Math.asin(r / (2 * Rp)) + odsun / Rp;
  return { rho: Math.sin(kat) * Rp, y: BETA - Rp + Math.cos(kat) * Rp, kat, Rp };
}

/** Wysokość dna gryzu (lustra lawy i jego brzegów) w odległości rho od osi. */
export function wysokoscDna(phi, rho, b) {
  let lo = 0, hi = Math.PI * 0.45;
  for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (sciana(phi, m, b) * Math.sin(m) < rho) lo = m; else hi = m; }
  return BETA - sciana(phi, lo, b) * Math.cos(lo);
}
