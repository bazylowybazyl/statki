// src/data/systemBelts.js
//
// PASY UKŁADU GWIEZDNEGO (2026-11-24, reguła `uklady-gwiezdne`): Układ Słoneczny ma ręczne definicje pasów
// (`BELT_DEFINITIONS`, `src/data/asteroidTypes.js` — pas główny z lukami Kirkwooda, Trojańczycy i Hildy przy Jowiszu,
// NEA, Kuiper z plutonkami), a układ z sektora mapy gwiezdnej — pasy z wpisu rejestru (`belts`: { id: 'pas<n>',
// kind: 'asteroid' | 'ice', innerAU, outerAU }). Ta funkcja robi z nich definicje w formacie `BELT_DEFINITIONS`
// (pierścienie wokół gwiazdy — pole pasa `AsteroidBeltField`, strefy HUD i warpa, CIC). Id pasów zostają z wpisu
// ('pas1'…) — kod Słońca szukający 'main' / 'kuiper' (luki Kirkwooda, rodziny planetoid, krawędź pasa głównego)
// ich nie dotyka. Skład: pas skalny — mieszanka pasa głównego (krzem, żelazo, węgiel, metal), lodowy — skład Kuipera.
// Moduł czysty.

import { BELT_DEFINITIONS } from './asteroidTypes.js';

/** Skład pasa skalnego układu proceduralnego (jak środek pasa głównego Słońca). */
const ROCK_TYPES = Object.freeze([Object.freeze({
  au: 0, dark: 0.4,
  ore: Object.freeze({ silicon: 0.28, carbon: 0.22, iron: 0.14, metal: 0.12, copper: 0.08, titan: 0.07, crystal: 0.05, basalt: 0.02, platinum: 0.02 })
})]);
/** Skład pasa lodowego (jak pas Kuipera Słońca — lód, organika D, kryształ, uran). */
const ICE_TYPES = Object.freeze([Object.freeze({ au: 0, dark: 1, ore: Object.freeze({ ice: 0.40, primitive: 0.28, crystal: 0.18, uran: 0.14 }) })]);

/**
 * Definicje pasów układu (format `BELT_DEFINITIONS`): układ ręczny (`handmade`) → `BELT_DEFINITIONS`; układ z sektora →
 * pierścienie z `system.belts`. Wynik zamrożony; pusta tablica — układ bez pasów.
 */
export function systemBeltDefinitions(system) {
  if (!system || system.handmade) return BELT_DEFINITIONS;
  const out = [];
  for (const b of system.belts || []) {
    const inner = Number(b.innerAU);
    const outer = Number(b.outerAU);
    if (!(inner > 0) || !(outer > inner)) continue;
    const ice = b.kind === 'ice';
    out.push(Object.freeze({
      id: String(b.id || `pas${out.length + 1}`),
      shape: 'ring',
      innerAU: inner,
      outerAU: outer,
      edgeAU: Math.min(1.2, (outer - inner) * 0.15),
      ice: ice ? 1 : 0,
      kind: ice ? 'ice' : 'asteroid',
      types: ice ? ICE_TYPES : ROCK_TYPES
    }));
  }
  return Object.freeze(out);
}

/** Pierwszy pas danego rodzaju ('asteroid' | 'ice') z definicji układu proceduralnego albo null. */
export function systemBeltOfKind(defs, kind) {
  for (const d of defs || []) if (d && d.kind === kind && d.shape === 'ring') return d;
  return null;
}

/**
 * Opcje świata pasa (`createBeltWorld` / `BeltWorld`) dla układu: Słońce — {} (pas i olbrzymy jak dotąd); układ
 * z sektora — definicje pasów z wpisu, pole BEZ luk Kirkwooda i krawędzi pasa głównego Słońca (rezonanse Jowisza;
 * czyta je też warstwa pasa w CIC), olbrzymy pasa szukane w pierwszym pasie skalnym (bez pasa skalnego — bez olbrzymów;
 * skan Słońca 37,5–45,5 AU postawiłby olbrzyma w pustce).
 */
export function systemBeltWorldOptions(system, defs = systemBeltDefinitions(system)) {
  if (!system || system.handmade) return {};
  const rock = systemBeltOfKind(defs, 'asteroid');
  const pad = rock ? Math.min((rock.outerAU - rock.innerAU) * 0.2, rock.edgeAU || 0) : 0;
  return {
    beltDefs: defs,
    fieldConfig: { kirkwoodGaps: [], mainOuterAu: null },
    giants: rock ? { config: { scanRAu: [rock.innerAU + pad, rock.outerAU - pad] } } : { sites: [] }
  };
}
