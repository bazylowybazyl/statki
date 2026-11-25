// Efekty przejść strefy po stronie gry (src/game/zone/zoneFxSpecs.js): wpisy rejestru z czasami faz i CZYSTĄ funkcją
// zakrycia (1 w `hold` i na styku out → hold → in, 0 na początku i końcu), automat gry liczy `cover` tą funkcją i
// przełącza tylko w `hold` przy 1, przełącznik `?przejscia=fade` / `?strefaObraz=0` zostawia efekt domyślny, nazwy
// efektów (skoki — zakrycie rysuje obraz, mapa — ciemna kurtyna strony), zgodność z osią czasu obrazu i z tabelami
// rodzajów gry i renderu, moduł czysty (bez three i DOM).
// node --test tests/zoneFxSpecs.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { zoneFxSpecs, zoneFxEnabled, installZoneFxSpecs, ZONE_FX_NAMES } from '../src/game/zone/zoneFxSpecs.js';
import {
  createTransitionFx, createZoneTransitions, ZONE_TRANSITION_KINDS, ZONE_PHASES, FADE_FX
} from '../src/game/zone/zoneTransitions.js';
import { ZONE_FX_TIMING, ZONE_FX_KINDS, ZONE_FX_PHASES, zoneFxCoverAt, zoneFxLook, newZoneFxLook } from '../src/render/zoneFxLook.js';
import { ZONE_TRANSITION_KINDS as RENDER_KINDS, ZONE_TRANSITION_PHASES as RENDER_PHASES, createZoneTransition, copyZoneTransition } from '../src/render/zoneFrame.js';

const code = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/\/\/[^\n]*/g, ' ');

test('wpisy: każdy rodzaj przejścia gry ma czasy, minHold, nazwę i funkcję zakrycia; tabele gry, osi czasu i renderu zgodne', () => {
  assert.deepEqual([...ZONE_FX_KINDS], [...ZONE_TRANSITION_KINDS]);
  assert.deepEqual([...ZONE_FX_PHASES], [...ZONE_PHASES]);
  assert.deepEqual(RENDER_KINDS.slice(1), [...ZONE_FX_KINDS], 'render: indeks 0 = brak przejścia');
  assert.deepEqual(RENDER_PHASES.slice(1), [...ZONE_FX_PHASES]);
  const specs = zoneFxSpecs();
  assert.deepEqual(Object.keys(specs), [...ZONE_TRANSITION_KINDS]);
  for (const kind of ZONE_TRANSITION_KINDS) {
    const s = specs[kind];
    assert.deepEqual(Object.keys(s.durations), ['charge', 'out', 'in', 'settle']);
    assert.deepEqual(s.durations, { ...ZONE_FX_TIMING[kind].durations });
    assert.ok(s.minHold > 0);
    assert.equal(s.name, ZONE_FX_NAMES[kind]);
    assert.equal(s.cover('hold', 0), 1);
    assert.equal(s.cover('hold', 1), 1);
    assert.equal(s.cover('out', 1), 1);
    assert.equal(s.cover('in', 0), 1);
    assert.equal(s.cover('charge', 0.5), 0);
    assert.equal(s.cover('out', 0), 0);
    assert.equal(s.cover('in', 1), 0);
    assert.equal(s.cover('settle', 0.5), 0);
    for (const phase of ZONE_PHASES) for (let u = 0; u <= 1.0001; u += 0.05) {
      const c = s.cover(phase, u);
      assert.ok(c >= 0 && c <= 1 && Number.isFinite(c), `${kind}/${phase}/${u}`);
      assert.equal(c, zoneFxCoverAt(kind, phase, u));
    }
  }
  // czasy SPEC (wartości z dema): wylot ~7 s, mapa ~0,7 s, sterowanie w przechwyceniu wraca na początku settle (5 s)
  assert.deepEqual(specs.depart.durations, { charge: 0, out: 1.3, in: 1.6, settle: 0.3 });
  assert.deepEqual(specs.arrive.durations, { charge: 0, out: 1.4, in: 1.5, settle: 0.3 });
  assert.deepEqual(specs.intercept.durations, { charge: 1.2, out: 1.3, in: 2.5, settle: 5 });
  assert.deepEqual(specs.disengage.durations, { charge: 2.5, out: 1.5, in: 1.5, settle: 0.5 });
  assert.ok(Math.abs(specs.mapOpen.durations.out + specs.mapOpen.durations.in - 0.7) < 1e-9);
  // skoki: zakrycie rysuje obraz (nazwa inna niż 'fade' — strona nie kładzie czerni); mapa: ciemna kurtyna strony
  for (const k of ['depart', 'arrive', 'intercept', 'disengage']) assert.notEqual(specs[k].name, FADE_FX.name);
  for (const k of ['mapOpen', 'mapClose']) assert.equal(specs[k].name, FADE_FX.name);
});

test('przełącznik: ?przejscia=fade i ?strefaObraz=0 zostawiają efekt domyślny; inaczej wpisy trafiają do rejestru', () => {
  assert.equal(zoneFxEnabled(''), true);
  assert.equal(zoneFxEnabled('?uklad=sol&dev=1'), true);
  assert.equal(zoneFxEnabled('?przejscia=fade'), false);
  assert.equal(zoneFxEnabled('?uklad=sol&przejscia=fade&x=1'), false);
  assert.equal(zoneFxEnabled('?przejscia=fadeout'), true);
  assert.equal(zoneFxEnabled('?strefaObraz=0'), false);
  const off = createTransitionFx();
  assert.equal(installZoneFxSpecs('?przejscia=fade', off), false);
  for (const kind of ZONE_TRANSITION_KINDS) assert.equal(off.get(kind), FADE_FX);
  const on = createTransitionFx();
  assert.equal(installZoneFxSpecs('?uklad=tau-ceti', on), true);
  for (const kind of ZONE_TRANSITION_KINDS) {
    assert.equal(on.has(kind), true);
    assert.equal(on.get(kind).durations.out, ZONE_FX_TIMING[kind].durations.out);
    assert.equal(typeof on.get(kind).cover, 'function');
  }
});

test('automat gry z wpisami efektów: zakrycie z funkcji efektu, 1 w hold (praca gry), wznowienie od hold po przeładowaniu', () => {
  const fx = createTransitionFx();
  installZoneFxSpecs('', fx);
  for (const kind of ZONE_TRANSITION_KINDS) {
    const phases = [];
    let coverAtHold = -1;
    const m = createZoneTransitions({ fx, onPhase: (k, phase, tr) => { phases.push(phase); if (phase === 'hold') coverAtHold = tr.cover; } });
    assert.equal(m.start(kind, { seed: 5, params: { dirX: 1, dirY: 0, tint: '#ff4b3a' } }), true);
    let maxStep = 0;
    let prev = m.cover;
    let lockedInSettle = null;
    for (let i = 0; i < 4000 && m.active; i++) {
      if (m.phase === 'hold') m.release();
      m.step(1 / 120);
      if (!m.active) break;
      const c = m.current;
      assert.equal(c.cover, zoneFxCoverAt(kind, c.phase, c.u), `${kind}/${c.phase}`);
      if (c.phase === 'hold') assert.equal(c.cover, 1);
      if (c.phase === 'settle') lockedInSettle = m.locked;
      maxStep = Math.max(maxStep, Math.abs(c.cover - prev));
      prev = c.cover;
    }
    assert.equal(coverAtHold, 1, `${kind}: praca gry w hold przy pełnym zakryciu`);
    assert.ok(maxStep < 0.2, `${kind}: zakrycie bez skoków (${maxStep})`);
    assert.equal(phases[phases.length - 1], 'done');
    if (ZONE_FX_TIMING[kind].durations.settle > 0) assert.equal(lockedInSettle, false, `${kind}: sterowanie wraca w settle`);
    assert.equal(m.last.fx, ZONE_FX_NAMES[kind]);
  }
  // wznowienie po przeładowaniu strony: od hold, zakrycie 1, potem `in` od zera z tym samym ziarnem
  const m = createZoneTransitions({ fx });
  m.start('arrive', { seed: 777, params: { reload: true }, from: 'hold' });
  assert.equal(m.phase, 'hold');
  assert.equal(m.cover, 1);
  assert.equal(m.current.seed, 777);
  m.release();
  m.step(0.2);
  assert.equal(m.phase, 'in');
  assert.ok(m.current.u < 0.2 && m.cover > 0.3, 'początek in: czoło błysku jeszcze zakrywa');
});

test('rekord automatu → stan renderu → wygląd: obraz czyta to samo zakrycie, barwa i kierunek z pól płaskich', () => {
  const fx = createTransitionFx();
  installZoneFxSpecs('', fx);
  const m = createZoneTransitions({ fx });
  m.start('intercept', { seed: 9, params: { dirX: 0.6, dirY: -0.8, tint: '#ff4b3a', reload: true } });
  const dst = createZoneTransition();
  const look = newZoneFxLook();
  for (let i = 0; i < 2000 && m.active; i++) {
    if (m.phase === 'hold') m.release();
    m.step(1 / 60);
    if (!m.active) break;
    copyZoneTransition(dst, m.current);
    assert.equal(dst.kind, 'intercept');
    assert.equal(dst.cover, m.current.cover);
    zoneFxLook(dst, look);
    assert.equal(look.active, 1);
    assert.equal(look.cover, m.current.cover);
    if (m.phase === 'hold') assert.ok(look.frontR >= 1.4, 'hold: czoło obejmuje cały kadr');
  }
  copyZoneTransition(dst, null);
  assert.equal(zoneFxLook(dst, look).active, 0, 'brak przejścia: nakładka nie rysuje');
});

test('moduł wpisów jest czysty: bez three, DOM i losowości; importuje tylko oś czasu i rejestr', () => {
  const src = code('src/game/zone/zoneFxSpecs.js');
  assert.doesNotMatch(src, /from\s+'three|\bwindow\b|\bdocument\b|Math\.random|performance\.now/);
  const imports = [...src.matchAll(/from\s+'([^']+)'/g)].map((x) => x[1]).sort();
  assert.deepEqual(imports, ['../../render/zoneFxLook.js', './zoneTransitions.js']);
  assert.doesNotMatch(code('src/render/zoneFxLook.js'), /from\s+'/, 'oś czasu bez importów');
});
