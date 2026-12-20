import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { WARP_DRIVE } from '../src/data/driveModes.js';
import { odtwarzaczSkoku } from '../src/gra/naped/dzwiekSkoku.js';

test('Oba montaże mają cztery fazy stereo, a ładowanie kończy się w chwili skoku', () => {
  for (const nazwa of ['stal', 'echo']) {
    for (const faza of ['ladowanie', 'strzal', 'lot', 'wyjscie']) {
      const plik = new URL(`../public/sounds/warp/${nazwa}-${faza}.flac`, import.meta.url);
      const b = readFileSync(plik);
      assert.equal(b.toString('ascii', 0, 4), 'fLaC');
      // STREAMINFO — 20 bitów częstotliwości, 3 liczby kanałów minus 1, 5 głębi i 36 liczby próbek.
      const info = b.readBigUInt64BE(18);
      assert.equal(Number(info >> 41n & 7n) + 1, 2);
      const sekundy = Number(info & 0xfffffffffn) / Number(info >> 44n);
      assert.ok(sekundy > 0);
      if (faza === 'ladowanie') assert.equal(sekundy, WARP_DRIVE.chargeTime);
    }
  }
});

function proba() {
  const zdarzenia = [];
  const audio = {
    currentTime: 0,
    createGain: () => ({ connect() {}, gain: { setValueAtTime() {}, linearRampToValueAtTime() {}, cancelAndHoldAtTime() {} } }),
    createBufferSource: () => ({
      connect(n) { return n; },
      start(t, od) { zdarzenia.push(['start', this.buffer.id, this.loop, od]); },
      stop(t) { zdarzenia.push(['stop', this.buffer.id, t]); }
    })
  };
  const bufory = {};
  for (const id of ['ladowanie', 'strzal', 'lot', 'wyjscie']) bufory[id] = { id, duration: 1 };
  return { gra: odtwarzaczSkoku(audio, bufory), zdarzenia };
}

test('Jeden strzał, ciągła pętla aż do rampy i jedno wyjście nawet przy krótkim skoku', () => {
  const { gra, zdarzenia } = proba();
  for (const state of ['idle', 'charging', 'charging', 'active', 'active', 'idle', 'idle']) {
    gra.klatka({ state, charge: 0.1, exitRamp: state === 'idle' ? {} : null });
  }
  assert.deepEqual(zdarzenia.filter(z => z[0] === 'start'), [
    ['start', 'ladowanie', false, 0.1], ['start', 'strzal', false, 0],
    ['start', 'lot', true, 0], ['start', 'wyjscie', false, 0]
  ]);
  assert.deepEqual(zdarzenia.filter(z => z[0] === 'stop').map(z => z[1]), ['ladowanie', 'strzal', 'lot']);
});

test('Anulowanie ładowania wygasza cewki bez strzału i bez wyjścia', () => {
  const { gra, zdarzenia } = proba();
  gra.klatka({ state: 'charging', charge: 0 });
  gra.klatka({ state: 'idle' });
  assert.deepEqual(zdarzenia.map(z => z.slice(0, 2)), [['start', 'ladowanie'], ['stop', 'ladowanie']]);
});

test('Wznowienie w locie przywraca tylko pętlę, a reset bez rampy nie odgrywa hamowania', () => {
  const { gra, zdarzenia } = proba();
  gra.klatka({ state: 'active' });
  gra.stop();
  gra.klatka({ state: 'active' });
  gra.klatka({ state: 'idle' });
  assert.deepEqual(zdarzenia.map(z => z.slice(0, 2)), [
    ['start', 'lot'], ['stop', 'lot'], ['start', 'lot'], ['stop', 'lot']
  ]);
});
