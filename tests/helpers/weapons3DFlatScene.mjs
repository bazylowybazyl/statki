// Scena śladu PŁASKIEGO pętli pocisków (myśliwce 3D, E4): dwa kadłuby na belkach (jeden w ruchu), cztery myśliwce
// w płaszczyźnie (z = 0, w ruchu), 60 pocisków płaskich z ziarna — 90 kroków po 1/60 s. Ślad (zdarzenia, obrażenia,
// pociski na końcu) z pętli SPRZED E4 (commit 551247aa, `glue: false`) leży w weapons3DFlatTrace.json; pętla z bronią
// 3D przy z = 0 wszędzie ma dać ten sam ślad bit w bit (tests/fighterWeapons3D.test.mjs).

import { createBulletLoop, makeHull, makeFighter, plate, releaseAll, shot } from './bulletLoopHarness.mjs';

export function runFlatScene(html, { glue = true, scope = null } = {}) {
  const loop = createBulletLoop(html, { glue });
  if (scope) Object.assign(loop.game, scope);
  let s = 12345;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const random = Math.random;
  Math.random = rnd;
  const hulls = [makeHull(plate(400, 200), 0, 0, { __name: 'A' }), makeHull(plate(160, 80), 900, 300, { __name: 'B', vx: 200, vy: -60 })];
  const fighters = [];
  for (let i = 0; i < 4; i++) {
    fighters.push(makeFighter(-500 + i * 300, 500 - i * 220, 0, { __name: 'F' + i, vx: 300 - i * 150, vy: -200 + i * 90, radius: 12 + i }));
  }
  const npcs = [...hulls, ...fighters];
  loop.game.npcs.push(...npcs);
  const types = ['autocannon', 'ciws', 'plasma', 'rail'];
  for (let k = 0; k < 60; k++) {
    const t = npcs[k % npcs.length];
    const a = rnd() * Math.PI * 2;
    const d = 500 + rnd() * 900;
    const x = t.x + Math.cos(a) * d;
    const y = t.y + Math.sin(a) * d;
    const ang = Math.atan2(t.y - y, t.x - x) + (rnd() - 0.5) * 0.25;
    const sp = 1500 + rnd() * 2500;
    loop.game.bullets.push(shot({ x, y, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp, serial: k + 1, r: 2 + (k % 4),
      type: types[k % 4], damage: 10 + k, owner: k % 3 === 0 ? 'player' : 'npc' }));
  }
  const DT = 1 / 60;
  try {
    for (let step = 0; step < 90; step++) {
      for (const e of npcs) { e.x += (e.vx || 0) * DT; e.y += (e.vy || 0) * DT; }
      loop.step(DT);
    }
  } finally {
    Math.random = random;
  }
  const trace = {
    events: loop.events.map((e) => ({ ...e })),
    hp: npcs.map((e) => [e.__name, e.hpLost]),
    bullets: loop.game.bullets.map((b) => [b.serial, b.x, b.y, b.life])
  };
  releaseAll(hulls);
  return trace;
}
