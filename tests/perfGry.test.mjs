// Nakładka wydajności nowej gry (P): czysty moduł okna klatek i skoków (`src/gra/perf/oknoKlatek.js`) — pierścień
// i wypadanie z okna, mediana / 1% low z histogramu, próg skoku, przypisanie przyczyn, okres ekranu z rAF, czas GPU
// klatki z zegara (`zegarGpuKlatki.msKlatki`), brak alokacji w ścieżce próbki; akcja P i pauza pod Pause / `.
// Zegar wstrzykiwany (czasy próbek podaje test) — bez czasu ściany.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { utworzOknoKlatek, ocenPrzyczyne, przyciagnij, PRZYCZYNA, PROG_KROTNOSC, PROG_MS, MIN_PROBEK, SKOKI_POJ } from '../src/gra/perf/oknoKlatek.js';
import { createZegarGpuKlatki } from '../src/3d/zegarGpuKlatki.js';
import { AKCJE_GRY, AKCJA_GRY, akcjaZbocza } from '../src/gra/akcje.js';
import { allocatedBytes, untilSteady } from './helpers/alokacje.mjs';

/** Próbka: dt [ms] po czasie `t`, części CPU (6). */
function wloz(O, t, dt, { cpu = 1, czesci = [0.1, 0.2, 0.2, 0.3, 0.1, 0.1], pipe = 0, gpuFid = -1, krokMs = 0.5, kroki = 0 } = {}) {
  const p = O.p;
  p.teraz = t; p.dt = dt; p.cpu = cpu; for (let k = 0; k < 6; k++) p.czesci[k] = czesci[k] ?? 0;
  p.krokMs = krokMs; p.walkaMs = 0; p.aiMs = 0; p.mysliwceMs = 0; p.kroki = kroki; p.czekania = 0;
  p.pipe = pipe; p.pipeNazwa = pipe ? 'MeshStandardNodeMaterial @ Mesh' : ''; p.modul = -1; p.modulMs = 0; p.gpuFid = gpuFid; p.gpuSr = 3;
  return O.zapisz();
}
/** Seria równych klatek od t0; → czas po serii. */
function seria(O, t0, n, dt, o) { let t = t0; for (let i = 0; i < n; i++) { t += dt; wloz(O, t, dt, o); } return t; }

test('okno: równe klatki 240 Hz — mediana, średnia, 1% low, okres ekranu, bez skoków', () => {
  const O = utworzOknoKlatek();
  const t = seria(O, 0, 1000, 1000 / 240);
  O.odswiez(t);
  assert.ok(Math.abs(O.mediana - 4.17) < 0.2, `mediana ${O.mediana}`);
  assert.ok(Math.abs(O.fpsSr - 240) < 0.5, `fps śr. ${O.fpsSr}`);
  assert.ok(O.fps1Low > 220, `1% low ${O.fps1Low}`);
  assert.ok(Math.abs(O.okresMs - 1000 / 240) < 1e-9, `okres ${O.okresMs}`);
  assert.equal(O.nSkokow, 0); assert.equal(O.zgubione, 0);
  assert.ok(Math.abs(O.prog() - Math.max(PROG_KROTNOSC * O.mediana, O.mediana + PROG_MS)) < 1e-9);
});

test('próg skoku: przy 240 Hz jedna zgubiona klatka ekranu (8,3 ms) nie jest skokiem, dwie (12,5 ms) — są; 60 Hz — jedna już tak', () => {
  const O = utworzOknoKlatek();
  let t = seria(O, 0, 500, 1000 / 240);
  assert.equal(wloz(O, t += 8.33, 8.33), null);
  assert.ok(wloz(O, t += 12.5, 12.5), '12,5 ms przy 240 Hz = skok');
  const B = utworzOknoKlatek();
  let u = seria(B, 0, 200, 1000 / 60);
  assert.ok(wloz(B, u += 33.4, 33.4), '33,3 ms przy 60 Hz = skok');
  // celowo dłuższe równe klatki (limit klatek, gra stale wolniejsza) nie są skokami — próg z mediany okna
  const C = utworzOknoKlatek();
  let w = seria(C, 0, 300, 1000 / 240);
  let nSk = 0; for (let i = 0; i < 600; i++) { w += 1000 / 120; if (wloz(C, w, 1000 / 120)) nSk++; }
  assert.ok(nSk <= 2, `przejście 240 → 120 kl/s dało ${nSk} skoków`);
});

test('okno 5 s: stare próbki wypadają, licznik skoków w oknie maleje; przerwa > 1 s — nie próbka', () => {
  const O = utworzOknoKlatek();
  let t = seria(O, 0, 400, 4);
  assert.ok(wloz(O, t += 50, 50));
  t = seria(O, t, 100, 4);
  O.odswiez(t);
  assert.equal(O.nSkokow, 1);
  assert.ok(O.maksDt >= 50);
  t = seria(O, t, 1400, 4);      // 5,6 s później
  O.odswiez(t);
  assert.equal(O.nSkokow, 0, 'skok wypadł z okna');
  assert.ok(O.maksDt < 5);
  assert.ok(O.n <= 5000 / 4 + 1, `próbek w oknie ${O.n}`);
  assert.equal(O.wszystkichSkokow, 1);
  assert.equal(O.skokiN, 1, 'rekord skoku zostaje na liście');
  assert.equal(wloz(O, t + 4000, 4000), null);
  assert.equal(O.przerwy, 1);
});

test('mało próbek: bez wykrywania skoków (mediana niewiarygodna)', () => {
  const O = utworzOknoKlatek();
  let t = seria(O, 0, MIN_PROBEK - 5, 4);
  assert.equal(wloz(O, t + 60, 60), null);
});

test('przyczyny: pipeline > CPU strony (część największa) > karta > poza pętlą', () => {
  const O = utworzOknoKlatek();
  let t = seria(O, 0, 300, 4);
  const a = wloz(O, t += 40, 40, { pipe: 1, cpu: 35, czesci: [0, 0, 0, 0, 35, 0] });
  assert.equal(a.przyczyna, PRZYCZYNA.PIPELINE); assert.equal(a.pipeNazwa, 'MeshStandardNodeMaterial @ Mesh');
  t = seria(O, t, 10, 4);
  const b = wloz(O, t += 52, 52, { cpu: 50, czesci: [48, 0.5, 0.5, 0.5, 0.3, 0.2] });
  assert.equal(b.przyczyna, PRZYCZYNA.CPU); assert.equal(b.czesc, 0);
  t = seria(O, t, 10, 4);
  const c = wloz(O, t += 30, 30, { cpu: 2, gpuFid: 100 });
  assert.equal(c.przyczyna, PRZYCZYNA.POZA); assert.equal(c.gpuStan, 0);
  // karta rozliczona później: klatka 99 bez próbki, 100 — 25 ms, 98 — nierozliczona → czeka; potem rozliczona
  let stan = -2;
  O.rozliczGpu((f) => (f === 98 ? stan : f === 100 ? 25 : -1));
  assert.equal(c.gpuStan, 0, 'czeka na klatkę 98');
  stan = 1;
  O.rozliczGpu((f) => (f === 98 ? stan : f === 100 ? 25 : -1));
  assert.equal(c.gpuStan, 1); assert.equal(c.gpuMs, 25); assert.equal(c.przyczyna, PRZYCZYNA.KARTA);
  const d = wloz(O, t += 30, 30, { cpu: 2, gpuFid: 200 });
  O.rozliczGpu(() => -1);
  assert.equal(d.gpuStan, 2); assert.equal(d.przyczyna, PRZYCZYNA.POZA);
  assert.equal(O.skokOd(0), d); assert.equal(O.skokOd(3), a); assert.equal(O.skokOd(4), null);
  assert.equal(ocenPrzyczyne({ ...d, czesci: new Float64Array(6), pipe: 0, cpu: 1, gpuStan: 1, gpuMs: 1 }), PRZYCZYNA.POZA);
});

test('pula skoków: najnowsze SKOKI_POJ, kolejność od najnowszego', () => {
  const O = utworzOknoKlatek();
  let t = seria(O, 0, 300, 4);
  for (let i = 0; i < SKOKI_POJ + 5; i++) { wloz(O, t += 20 + i, 20 + i); t = seria(O, t, 40, 4); }
  assert.equal(O.skokiN, SKOKI_POJ);
  assert.equal(O.skokOd(0).dt, 20 + SKOKI_POJ + 4);
  assert.equal(O.skokOd(SKOKI_POJ - 1).dt, 25);
});

test('okres ekranu przyciągany do znanych częstotliwości (±6%), inaczej surowy', () => {
  assert.equal(przyciagnij(4.2), 1000 / 240);
  assert.equal(przyciagnij(6.9), 1000 / 144);
  assert.equal(przyciagnij(16.5), 1000 / 60);
  assert.equal(przyciagnij(25), 25);
  // gra wolniejsza niż ekran przez chwilę nie przestawia wykrytego okresu w górę
  const O = utworzOknoKlatek();
  let t = seria(O, 0, 1300, 1000 / 240); O.odswiez(t);
  t = seria(O, t, 700, 1000 / 120); O.odswiez(t);
  assert.ok(Math.abs(O.okresMs - 1000 / 240) < 1e-9, `okres ${O.okresMs}`);
  // zgubione klatki ekranu: 120 kl/s na ekranie 240 Hz — po jednej na klatkę
  assert.ok(O.zgubione >= 590, `zgubione ${O.zgubione}`);
});

test('ścieżka próbki bez alokacji (stan ustalony JIT), także ze skokiem i rozliczeniem GPU', async () => {
  const O = utworzOknoKlatek();
  let t = seria(O, 0, 2000, 4);
  // próbka wprost przez `O.p` (pomocnik `wloz` alokuje swoje opcje — to koszt testu, nie modułu)
  const p = O.p; p.cpu = 1; p.krokMs = 0.5; p.pipe = 0; p.modul = -1; p.gpuSr = 3;
  const T = Float64Array.of(t);     // czas w tablicy: liczba double w zmiennej domknięcia testu pakowałaby się przy zapisie
  const krok = (i) => { const d = i % 97 === 0 ? 30 : 4; T[0] += d; p.teraz = T[0]; p.dt = d; p.gpuFid = i; p.czesci[0] = d * 0.1; O.zapisz(); };
  const gpu = (f) => (f & 1 ? 3.5 : -1);
  const mierz = () => allocatedBytes((i) => { krok(i); if ((i & 63) === 0) O.rozliczGpu(gpu); }, 50000);
  for (let i = 0; i < 20000; i++) krok(i);
  const b = await untilSteady(mierz, (x) => x < 4096, { warm: () => { for (let i = 0; i < 5000; i++) krok(i); } });
  assert.ok(b < 4096, `alokacje ścieżki próbki: ${b} B na 50 000 próbek (stały narzut pomiaru ~2 KB)`);
});

test('zegar GPU: msKlatki — znana po rozliczeniu, −2 przed, −1 bez próbki i poza pierścieniem', () => {
  const Z = createZegarGpuKlatki();
  // klatka 0 z próbką: para render (offset 0) i wynik; klatka 1 bez próbki
  Z.setSampled(true);
  Z.noteQuery('render', 0);
  Z.frameEnd();
  Z.setSampled(false);
  Z.frameEnd();
  assert.equal(Z.msKlatki(0), -2, 'przed rozliczeniem');
  Z.beforeResolve('render', { queryOffsets: new Map([['r0', 0]]) });
  Z.onResult('render', new Map([['r0', 2.5]]));
  const ms0 = Z.msKlatki(0);
  assert.equal(ms0, 2.5, 'klatka 0 rozliczona');
  assert.equal(Z.msKlatki(1), -1, 'klatka 1 bez znaczników');
  assert.equal(Z.msKlatki(5), -1, 'klatka z przyszłości');
  assert.equal(Z.msKlatki(-3), -1);
});

test('klawisze: P — nakładka wydajności, pauza pod Pause i `, P nie pauzuje; brak kolizji', () => {
  assert.equal(akcjaZbocza('KeyP'), 'perf.nakladka');
  assert.equal(akcjaZbocza('Pause'), 'gra.pauza');
  assert.equal(akcjaZbocza('Backquote'), 'gra.pauza');
  assert.deepEqual([...AKCJA_GRY['gra.pauza'].klawisze], ['Pause', 'Backquote']);
  const uzyte = new Map();
  for (const a of AKCJE_GRY) for (const k of a.klawisze) { assert.ok(!uzyte.has(k), `${k}: ${uzyte.get(k)} i ${a.id}`); uzyte.set(k, a.id); }
  const src = readFileSync(new URL('../src/gra/moduly.js', import.meta.url), 'utf8');
  assert.match(src, /MODULY_GRY = Object\.freeze\(\[modulPerf, /, 'moduł wydajności pierwszy (otwiera klatkę)');
  const start = readFileSync(new URL('../src/gra/start.js', import.meta.url), 'utf8');
  assert.match(start, /czesci: new Float64Array\(6\)/);
});
