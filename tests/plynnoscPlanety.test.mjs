// Płynność nad planetą (`src/gra/planeta21/plynnosc.js`): stopień rozdzielczości chmur i gruntu z czasu karty.
import test from 'node:test';
import assert from 'node:assert/strict';
import { STOPNIE, czestotliwoscEkranu, utworzPlynnosc } from '../src/gra/planeta21/plynnosc.js';

// Karta: stały koszt okrętu i postu oraz część zależna od liczby pikseli chmur i gruntu. Wynik wraca co cztery klatki.
function karta({ stale, chmury, grunt, hz, najwyzej }) {
  const core = { gpuFrameSamples: 0, gpuComputeSamples: 0, gpuFrameMs: 0, gpuComputeMs: 0 };
  let c = 1, g = 1, widac = true, t = 0, n = 0, zmian = 0;
  const p = utworzPlynnosc(core, { skalaChmur(s) { c = s; zmian++; }, skalaGruntu(s) { g = s; }, widac: () => widac }, najwyzej ? { najwyzej } : undefined);
  const okres = 1000 / hz;
  return {
    p, zmian: () => zmian, widac(w) { widac = w; }, ms: () => stale + chmury * c * c + grunt * g * g,
    sekundy(s) {
      for (const kres = t + s * 1000; t < kres;) {
        const ms = stale + chmury * c * c + grunt * g * g;
        t += Math.max(1, Math.ceil(ms / okres - 1e-9)) * okres;
        if (++n % 4 === 0) { core.gpuFrameMs = stale + grunt * g * g; core.gpuComputeMs = chmury * c * c; core.gpuFrameSamples++; core.gpuComputeSamples++; }
        p.klatka(t);
      }
    }
  };
}

test('stopnie schodzą tylko w dół, chmury nie są ostrzejsze od gruntu', () => {
  assert.deepEqual(STOPNIE[0], [1, 1]);
  for (let i = 1; i < STOPNIE.length; i++) {
    const [c, g] = STOPNIE[i], [C, G] = STOPNIE[i - 1];
    assert.ok(c <= g && c < C && g <= G && c >= 0.4 && g >= 0.7, `stopień ${i}`);
  }
});

test('ciężki kadr zostaje na najlżejszym stopniu, lekki dochodzi do pełnej ostrości i się nie waha', () => {
  const ciezki = karta({ stale: 2, chmury: 9, grunt: 5, hz: 240 });
  ciezki.sekundy(8);
  assert.equal(ciezki.p.stan().stopien, STOPNIE.length - 1);
  const lekki = karta({ stale: 0.5, chmury: 0.8, grunt: 0.7, hz: 240 });
  lekki.sekundy(20);
  assert.equal(lekki.p.stan().stopien, 0);
  const przed = lekki.zmian();
  lekki.sekundy(20);
  assert.equal(lekki.zmian(), przed);
});

test('na wolniejszym ekranie ta sama karta trzyma ostrzejszy obraz', () => {
  const szybki = karta({ stale: 2, chmury: 6, grunt: 4, hz: 240 }), wolny = karta({ stale: 2, chmury: 6, grunt: 4, hz: 60 });
  szybki.sekundy(20); wolny.sekundy(20);
  assert.equal(wolny.p.stan().stopien, 0);
  assert.ok(szybki.p.stan().stopien > 0);
});

test('granica klatek: miasto schodzi z ostrością dopiero, gdy brakuje do niej, a nie do 240', () => {
  // 7 ms karty: do 100 kl/s wystarcza z zapasem, do 240 nie.
  const lot = karta({ stale: 3, chmury: 2, grunt: 2, hz: 240 }), miasto = karta({ stale: 3, chmury: 2, grunt: 2, hz: 240, najwyzej: 100 });
  lot.sekundy(20); miasto.sekundy(20);
  assert.ok(lot.p.stan().stopien > 0);
  assert.equal(miasto.p.stan().stopien, 0);
  // Ciężki kadr miasta schodzi tak samo jak lot.
  const ciezki = karta({ stale: 4, chmury: 9, grunt: 8, hz: 240, najwyzej: 100 });
  ciezki.sekundy(20);
  assert.equal(ciezki.p.stan().stopien, STOPNIE.length - 1);
});

test('stały tryb nie patrzy na czas karty, a nad pustą orbitą regulator stoi', () => {
  const k = karta({ stale: 2, chmury: 9, grunt: 5, hz: 240 });
  k.p.ustawTryb('pelna'); k.sekundy(4);
  assert.equal(k.p.stan().stopien, 0);
  k.p.ustawTryb('najlzejsza'); k.sekundy(1);
  assert.equal(k.p.stan().stopien, STOPNIE.length - 1);
  k.p.ustawTryb('auto'); k.sekundy(4);
  const przed = k.zmian();
  k.widac(false); k.sekundy(10);
  assert.equal(k.zmian(), przed);
});

test('częstotliwość ekranu z najkrótszego powtarzalnego odstępu', () => {
  const e = czestotliwoscEkranu();
  let fps = 0;
  for (let i = 0; i < 480; i++) fps = e((i % 5 ? 2 : 1) * 1000 / 240);     // co piąta klatka zdąża, reszta trwa dwa okresy
  assert.ok(Math.abs(fps - 240) < 12, String(fps));
  const wolny = czestotliwoscEkranu();
  for (let i = 0; i < 480; i++) fps = wolny(i === 7 ? 3 : 1000 / 60);      // pojedynczy krótki odstęp nie liczy się
  assert.ok(Math.abs(fps - 60) < 3, String(fps));
});
