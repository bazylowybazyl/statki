import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

// 2026-10-19: dawny dolny dok HUD-u z mini-radarem CIC (CicMiniRadarHUD, drawCicHudRadarSurface,
// przyciski zasięgu w DOM) usunięty — radar jest w kokpicie (src/ui/cockpitUI.js, src/ui/radar/).
test('dawny mini-radar HUD-u usunięty (fasada HUD, rysunek w cicDisplay)', () => {
  const hudSystem = readFileSync('src/ui/hudSystem.js', 'utf8');
  const cicDisplay = readFileSync('src/ui/cicDisplay.js', 'utf8');
  assert.doesNotMatch(hudSystem, /CicMiniRadarHUD|drawCicHudRadarSurface/);
  assert.doesNotMatch(cicDisplay, /drawCicHudRadarSurface|getHudRadarSnapshot|triggerHudRadarBurst/);
});
