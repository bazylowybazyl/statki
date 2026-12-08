// Styk 1A ↔ 1B: automat przejść gry (src/game/zone/zoneTransitions.js) i stan przejścia renderu
// (src/render/zoneFrame.js) trzymają OSOBNE tabele rodzajów i faz — automat gry nie importuje nic z src/render,
// a blok migawki `zone` niesie indeksy z tabel renderu. Rozjazd tabel = obraz bez przejścia (ostrzeżenie w konsoli
// zamiast błędu), więc pilnuje go ten test.
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  ZONE_PHASES, ZONE_TRANSITION_KINDS as GAME_KINDS, createTransitionFx, createZoneTransitions
} from '../src/game/zone/zoneTransitions.js';
import {
  ZONE_TRANSITION_KINDS as RENDER_KINDS, ZONE_TRANSITION_PHASES as RENDER_PHASES, ZONE_TRANSITION_FIELDS,
  createZoneTransition, copyZoneTransition
} from '../src/render/zoneFrame.js';

test('przejścia strefy: tabele rodzajów i faz gry i renderu są te same (render ma tylko „none” na indeksie 0)', () => {
  assert.equal(RENDER_KINDS[0], 'none');
  assert.equal(RENDER_PHASES[0], 'none');
  assert.deepEqual(RENDER_KINDS.slice(1), [...GAME_KINDS]);
  assert.deepEqual(RENDER_PHASES.slice(1), [...ZONE_PHASES]);
});

test('przejścia strefy: rekord automatu gry przechodzi do stanu renderu w każdej fazie każdego rodzaju', () => {
  // wpisy z niezerowym czasem każdej fazy — automat odwiedza wszystkie pięć (fade pomija charge i settle)
  const fx = createTransitionFx();
  for (const kind of GAME_KINDS) {
    fx.register(kind, { name: 'test', durations: { charge: 0.2, out: 0.2, in: 0.2, settle: 0.2 }, minHold: 0.1 });
  }
  const dst = createZoneTransition();
  for (const kind of GAME_KINDS) {
    const m = createZoneTransitions({ fx });
    const seen = new Set();
    assert.equal(m.start(kind, { seed: 7, params: { dirX: 0.6, dirY: -0.8, tint: '#ff8040', reload: true, p6: 3, p7: 5 } }), true);
    let guard = 0;
    while (m.current && guard++ < 400) {
      const c = m.current;
      seen.add(c.phase);
      for (const k of ZONE_TRANSITION_FIELDS) assert.equal(typeof c[k], 'number', `${kind} / ${c.phase}: pole płaskie ${k}`);
      copyZoneTransition(dst, c);
      assert.equal(dst.kind, kind, `${kind} / ${c.phase}: rodzaj w stanie renderu`);
      assert.equal(dst.phase, c.phase, `${kind}: faza ${c.phase} w stanie renderu`);
      assert.equal(dst.cover, c.cover);
      assert.equal(dst.seed, 7);
      assert.equal(dst.reload, 1);
      assert.equal(dst.p6, 3);
      assert.equal(dst.p7, 5);
      if (c.phase === 'hold') m.release();
      m.step(0.05);
    }
    assert.equal(m.current, null, `${kind}: przejście dobiegło końca`);
    assert.deepEqual([...seen], [...ZONE_PHASES], `${kind}: wszystkie fazy po kolei`);
  }
  // brak przejścia: null → „none” (klej podaje null po końcu przejścia)
  copyZoneTransition(dst, null);
  assert.equal(dst.kind, 'none');
  assert.equal(dst.phase, 'none');
  assert.equal(dst.cover, 0);
});
