// Myśliwce 3D, etap E5 — HUD i wybór myszą z wysokością (reguła `mysliwce`, „HUD i wybór”).
// Chmury eskadr, radar (rekord i ślad z wysokością) i CIC (podpis wysokości).
import test from 'node:test';
import assert from 'node:assert/strict';
import { craftViewShift } from '../src/game/craftView.js';
import { computeFighterClouds, computeBattles } from '../src/game/fighterClouds.js';
import { createRadarFeed } from '../src/ui/radar/radarFeed.js';
import { createRadarTracker, stepRadarTracker, radarTheta } from '../src/ui/radar/radarTracker.js';
import { RADAR_TUNE } from '../src/ui/radar/radarConfig.js';

globalThis.window = globalThis.window || {};
const { cicAltLabel, CIC_ALT_MIN } = await import('../src/ui/cicDisplay.js');

const DEG = Math.PI / 180;

test('E5: chmury eskadr — środek na średniej wysokości, bąbel z widokiem większy niż płaski', () => {
  const camera = { x: 200, y: -150, zoom: 0.45, tilt: 40 * DEG, roll: 0 };
  const k = craftViewShift(camera, { kx: 0, ky: 0, on: false });
  const desc = [
    { x: 0, y: 0, z: 400, team: 'friendly' },
    { x: 200, y: 50, z: 0, team: 'friendly' },
    { x: 100, y: -60, z: -200, team: 'friendly' },
    { x: 600, y: 0, z: 100, team: 'enemy' }
  ];
  const { clouds } = computeFighterClouds(desc, { linkDist: 720, viewK: k, minRadius: 1, radiusPad: 0 });
  const fr = clouds.find((c) => c.team === 'friendly');
  assert.ok(Math.abs(fr.cz - 200 / 3) < 1e-9);
  // bez widoku (dawne wywołanie) — promień w płaszczyźnie, wysokość nie wpływa
  const flat = computeFighterClouds(desc, { linkDist: 720, minRadius: 1, radiusPad: 0 }).clouds.find((q) => q.team === 'friendly');
  assert.ok(flat.radius < fr.radius);
  const { battles } = computeBattles(clouds, { engageDist: 1300, viewK: k });
  assert.equal(battles.length, 1);
  assert.ok(Number.isFinite(battles[0].centroid.z) && Number.isFinite(battles[0].friendlyCentroid.z));
});

test('E5: radar — rekord myśliwca niesie wysokość, ślad: żywa (ciągły) albo z malowania', () => {
  const fb = createRadarFeed(RADAR_TUNE);
  const ship = { pos: { x: 0, y: 0 }, vel: { x: 0, y: 0 }, angle: 0 };
  const ally = { x: 2000, y: 0, z: 320, vx: 0, vy: 0, fighter: true, type: 'fighter', friendly: true };
  const foe = { x: 3000, y: 500, z: -250, vx: 0, vy: 0, fighter: true, type: 'fighter', friendly: false };
  const bb = { x: -4000, y: 0, z: 999, type: 'battleship', friendly: false, isCapitalShip: true };
  const feed = fb.collect({ ship, range: 20000, npcs: [ally, foe, bb], isHostile: (e) => !e.friendly, hullMetrics: () => ({ worldW: 300, worldH: 100 }) });
  const byKey = new Map(feed.targets.slice(0, feed.count).map((r) => [r.key, r]));
  assert.equal(byKey.get(ally).z, 320);
  assert.equal(byKey.get(foe).z, -250);
  assert.equal(byKey.get(bb).z, 0, 'okręt — płaszczyzna gry (pole z nie jest rozgrywką okrętu)');
  feed.theta = radarTheta(0, 'head');
  const tr = createRadarTracker(RADAR_TUNE);
  const dt = 1 / 30;
  for (let i = 0; i < Math.round(RADAR_TUNE.sweepPeriod * 2 / dt); i++) stepRadarTracker(tr, feed, dt, RADAR_TUNE);
  assert.equal(tr.tracks.get(ally).sz, 320, 'sojusznik ciągły — żywa wysokość');
  assert.equal(tr.tracks.get(foe).sz, -250, 'wróg — wysokość z malowania');
  ally.z = 100;
  foe.z = 50;
  stepRadarTracker(tr, feed, dt, RADAR_TUNE);
  assert.equal(tr.tracks.get(ally).sz, 100);
  assert.equal(tr.tracks.get(foe).sz, -250, 'między malowaniami wysokość wroga stoi');
  assert.ok(RADAR_TUNE.altMarkMin > 0 && RADAR_TUNE.altMarkMin === CIC_ALT_MIN);
});

test('E5: CIC — podpis wysokości kontaktu od progu', () => {
  assert.equal(cicAltLabel(340), '▲340');
  assert.equal(cicAltLabel(-280.4), '▼280');
  assert.equal(cicAltLabel(CIC_ALT_MIN - 1), '');
  assert.equal(cicAltLabel(0), '');
  assert.equal(cicAltLabel(undefined), '');
});
