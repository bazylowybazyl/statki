// Strażnik TDZ skryptu modułu index.html (scripts/tdz-modulu.mjs): wywołanie z poziomu modułu, które sięga do
// `let` / `const` / `class` zadeklarowanych niżej w pliku, wywraca start strony („Cannot access 'x' before
// initialization”) — 2026-11-25 tak padał start na stronach układów bez domu (`zoneBoundaryR` → `_zoneBoundaryR`).
// Lista ZNANYCH łańcuchów to stan z 2026-11-25 (gra z nimi startuje — chronione warunkiem w biegu); nowy łańcuch =
// porażka: przenieś deklarację wyżej (obok stałych, których używa) albo wołaj funkcję dopiero w biegu.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readIndexHtml } from './helpers/indexSource.mjs';
import { tdzSuspects } from '../scripts/tdz-modulu.mjs';

const KNOWN = new Set([
  'syncMenuAudioSliders>input',
  'makeSolarPlanets>planets',
  'computeWorldDiameter>planets',
  'applyPlayerHullProfile>attachEntityReactorCores>player2Ship',
  'applyPlayerHullProfile>attachEntityReactorCores>ReactorGame',
  'applyPlayerHullProfile>attachEntityReactorCores>attachEntityFuelTank>editorFuelTanksFor>_fuelEditorAt',
  'applyPlayerHullProfile>attachEntityReactorCores>attachEntityFuelTank>editorFuelTanksFor>_fuelEditorShips',
  'loadLoadout>applyPlayerHullProfile>attachEntityReactorCores>player2Ship',
  'loadLoadout>applyPlayerHullProfile>attachEntityReactorCores>ReactorGame',
  'loadLoadout>applyPlayerHullProfile>attachEntityReactorCores>attachEntityFuelTank>editorFuelTanksFor>_fuelEditorAt',
  'loadLoadout>applyPlayerHullProfile>attachEntityReactorCores>attachEntityFuelTank>editorFuelTanksFor>_fuelEditorShips',
  'saveState>saveState2>prevState2'
]);

test('index.html: brak nowych odwołań z poziomu modułu do let / const zadeklarowanych niżej (TDZ przy starcie strony)', async () => {
  const list = await tdzSuspects(readIndexHtml());
  const fresh = list.filter((s) => !KNOWN.has(s.chain.join('>')));
  assert.deepEqual(fresh.map((s) => `${s.line} → ${s.chain.join(' → ')} (deklaracja w ${s.declLine})`), []);
});
