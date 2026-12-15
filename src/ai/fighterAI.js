// src/ai/fighterAI.js — mózg myśliwca dla STAREJ GRY (okno przeglądarki) i jej testów.
//
// Decyzje mieszkają w czystym `fighterBrain.js` (świat wstrzykiwany — nowa gra podaje go z rdzenia
// `src/okrety-szkielet/mysliwce/`). Tu świat mózgu = pola `window` czytane LENIWIE (getter na pole: testy i gra
// podmieniają je w biegu, np. `window.aiPickBestTarget`), losowanie `Math.random`, wyprzedzenie i ocena celu z
// `aiUtils.js`. Publikacja na `window` jak dawniej (supportGuardBehavior, strojenie `FighterAITune`).
import { getLeadAim, scoreAiTarget } from './aiUtils.js';
import {
  ustawSwiatMozgu, runAdvancedFighterAI, steerFighter, fighterEnvelope, holdFighterAltitude, FIGHTER_AI_TUNE
} from './fighterBrain.js';

export * from './fighterBrain.js';

const POLA_OKNA = ['MASTER_WEAPONS', 'wrapAngle', 'getFighterTargetGeom', 'FighterBombs', 'fighterOverHull',
  'applySeparationForces', 'spawnBulletAdapter', 'queryAIGrid', 'isEnemyUnit', 'getUnitKind', 'ship', 'npcs',
  'getPlayerLockedTarget', 'aiPickBestTarget', 'aiPickTarget', 'SQUAD', 'SupportWing', 'fleetStanceOverride',
  '__aiDecisionTickId', '__aiDecisionHz', 'landFighter'];
const swiatOkna = { random: () => Math.random(), getLeadAim, scoreAiTarget };
for (const n of POLA_OKNA) {
  Object.defineProperty(swiatOkna, n, { get: () => (typeof window !== 'undefined' ? window[n] : undefined), enumerable: true });
}
ustawSwiatMozgu(swiatOkna);

if (typeof window !== 'undefined') {
  window.runAdvancedFighterAI = runAdvancedFighterAI;
  // Używane też przez supportGuardBehavior w index.html, żeby powrót do
  // formacji korzystał z tego samego pilota co walka.
  window.steerFighter = steerFighter;
  window.fighterEnvelope = fighterEnvelope;
  window.FighterAITune = FIGHTER_AI_TUNE;
  // Szyk skrzydła wsparcia (supportGuardBehavior w index.html): wysokość szyku z prześwitem kadłuba (myśliwce 3D, E3).
  window.holdFighterAltitude = holdFighterAltitude;
}
