// Gaz gondoli liczony na procesorze z tych samych grafów TSL (`scripts/gondola-tsl-js.mjs`): żadnych nieliczb w żadnej fazie ruchu
// (jedna rozlałaby się przez poświatę na cały ekran), gaz tam, gdzie ma być, i gładkie gaśnięcie na końcach.
import test from 'node:test';
import assert from 'node:assert/strict';
import { podmienTSL, skompiluj } from '../scripts/gondola-tsl-js.mjs';

await podmienTSL();
const { uniformyGondoli } = await import('../src/3d/okretySzkielet/gondola/material.js');
const { gazKomory, gazStrugi, gazWsteczny } = await import('../src/3d/okretySzkielet/gondola/gaz.js');
const { ruchCzesci } = await import('../src/3d/okretySzkielet/gondola/gondola3D.js');
const { krokGondoli, utworzGondole } = await import('../src/okrety-szkielet/gondola/mechanizm.js');

const U = uniformyGondoli(), NAZWY = ['komora', 'struga', 'wsteczny'], F = [gazKomory, gazStrugi, gazWsteczny].map((f) => skompiluj({ rgb: f(U).material.fragmentNode }));
/** Barwa gazu `q` na promieniu z punktu `o` w kierunku `k` (układ gondoli). */
function promien(q, o, k) {
  const l = Math.hypot(...k), D = 4000, I = { sc0: 11, sc1: 7, pv2: -D, wej: 1e9 };
  for (let i = 0; i < 3; i++) { I[`v${NAZWY[q]}P${i}`] = o[i] + k[i] / l * D; I[`v${NAZWY[q]}O${i}`] = -k[i] / l * D; }
  return { rgb: F[q](I).rgb, wejscie: I.wej };
}
const suma = (v) => v[0] + v[1] + v[2];
let ziarno = 7;
const los = () => { ziarno = (Math.imul(ziarno, 1103515245) + 12345) & 0x7fffffff; return ziarno / 0x7fffffff; };

test('wszystkie fazy pracy: liczby skończone, nieujemne, z sufitem', () => {
  const s = utworzGondole();
  const PLAN = [[0.7, { gaz: 1 }], [3, {}], [1.5, { dopalacz: true }], [2.6, { dopalacz: false, hamulec: true }], [0.5, { hamulec: false }], [0.3, { hamulec: true }], [2, { hamulec: false }], [1.2, { wlaczony: false }]];
  let n = 0;
  for (const [t, o] of PLAN) {
    Object.assign(s, o);
    for (let i = 0; i < t * 60; i++) {
      krokGondoli(s, 1 / 60);
      if (i % 3) continue;
      ruchCzesci(U, s);
      for (let j = 0; j < 14; j++) {
        // promienie losowe i trudne: równo z osią, w poprzek, przez sam środek
        const cel = [los() * 320 - 20, (los() - 0.5) * 130, (los() - 0.5) * 130], k = j === 0 ? [-1, 0, 0] : j === 1 ? [0, 0, -1] : [los() - 0.5, los() - 0.5, los() - 0.5], c = j < 2 ? [cel[0], 0, 0] : cel, l = Math.hypot(...k);
        for (let q = 0; q < 3; q++) { const w = promien(q, c.map((v, i2) => v - k[i2] / l * 500), k).rgb; n++; assert.ok(w.every((v) => Number.isFinite(v) && v >= 0 && v <= 40), `${NAZWY[q]} ${w} przy ${JSON.stringify(s)}`); }
      }
    }
  }
  assert.ok(n > 5000);
});

test('ciąg świeci za dyszą, hamowanie przed płaszczem, a nie na odwrót', () => {
  const s = utworzGondole();
  s.gaz = 1;
  for (let i = 0; i < 420; i++) krokGondoli(s, 1 / 60);
  ruchCzesci(U, s);
  const zaDysza = suma(promien(1, [240, 0, 500], [0, 0, -1]).rgb), zBoku = () => suma(promien(2, [95, 80, 500], [0, 0, -1]).rgb);
  assert.ok(zaDysza > 0.3 && zBoku() === 0);
  assert.ok(suma(promien(1, [1500, 0, 500], [0, 0, -1]).rgb) === 0, 'struga ma koniec');
  s.hamulec = true;
  for (let i = 0; i < 300; i++) krokGondoli(s, 1 / 60);
  ruchCzesci(U, s);
  assert.ok(zBoku() > 0.1);
  assert.ok(suma(promien(1, [290, 0, 500], [0, 0, -1]).rgb) < 1e-3, 'zamknięty silnik nie ma strugi');
});

test('gaz wsteczny kończy się na obudowie: promień przez środek nie zbiera drugiej strony', () => {
  const przod = promien(2, [120, 0, 500], [0, 0, -1]);
  assert.ok(przod.wejscie < 500 - 55 && przod.wejscie > 500 - 146);
});

// ------------------------------------------------------------------------------------------ szeroki silnik Marsa
const { plazmaKanalu, wstegaGazu, zaslonyWsteczne } = await import('../src/3d/okretySzkielet/gondola/gazSzeroki.js');
const { ruchSzerokiego } = await import('../src/3d/okretySzkielet/gondola/gondola3D.js');
const { krokSzerokiego, utworzSzeroki } = await import('../src/okrety-szkielet/gondola/szczeki.js');
const V = uniformyGondoli(), NM = ['kanal', 'wstega', 'zaslony'], FM = [plazmaKanalu, wstegaGazu, zaslonyWsteczne].map((f) => skompiluj({ rgb: f(V).material.fragmentNode }));
function promienM(q, o, k) {
  const l = Math.hypot(...k), D = 4000, I = { sc0: 11, sc1: 7, pv2: -D, wej: 1e9 };
  for (let i = 0; i < 3; i++) { I[`v${NM[q]}P${i}`] = o[i] + k[i] / l * D; I[`v${NM[q]}O${i}`] = -k[i] / l * D; }
  return FM[q](I).rgb;
}

test('szeroki silnik: gaz bez nieliczb w całym cyklu', () => {
  const s = utworzSzeroki();
  let n = 0;
  for (const [t, o] of [[1, { gaz: 1 }], [4, {}], [1.5, { dopalacz: true }], [2.6, { dopalacz: false, hamulec: true }], [0.6, { hamulec: false }], [0.4, { hamulec: true }], [2.5, { hamulec: false }], [1.5, { wlaczony: false }]]) {
    Object.assign(s, o);
    for (let i = 0; i < t * 60; i++) {
      krokSzerokiego(s, 1 / 60);
      if (i % 4) continue;
      ruchSzerokiego(V, s);
      for (let j = 0; j < 12; j++) {
        const c = j < 3 ? [120, 0, 0] : [los() * 420 - 30, (los() - 0.5) * 220, (los() - 0.5) * 320], k = [[-1, 0, 0], [0, -1, 0], [0, 0, -1]][j] || [los() - 0.5, los() - 0.5, los() - 0.5], l = Math.hypot(...k);
        for (let q = 0; q < 3; q++) { const w = promienM(q, c.map((v, m) => v - k[m] / l * 700), k); n++; assert.ok(w.every((v) => Number.isFinite(v) && v >= 0 && v <= 40), `${NM[q]} ${w}`); }
      }
    }
  }
  assert.ok(n > 5000);
});

test('szeroki silnik: ciąg za wylotem, przy hamowaniu gaz górą i dołem przed szczękami', () => {
  const s = utworzSzeroki(), ile = (q, x, y) => suma(promienM(q, [x, y, 900], [0, 0, -1]));
  s.gaz = 1; for (let i = 0; i < 480; i++) krokSzerokiego(s, 1 / 60);
  ruchSzerokiego(V, s);
  assert.ok(ile(1, 200, 0) > 0.3 && ile(2, 118, 85) === 0 && ile(1, 2000, 0) === 0);
  s.hamulec = true; for (let i = 0; i < 300; i++) krokSzerokiego(s, 1 / 60);
  ruchSzerokiego(V, s);
  assert.ok(ile(2, 118, 85) > 0.1 && ile(2, 118, -85) > 0.1, 'zasłony po obu stronach');
  assert.ok(ile(1, 260, 0) < 1e-3, 'za zamkniętymi szczękami nie ma strugi');
});

// ------------------------------------------------------------------------------------------ prędkość („słaby feel prędkości … musi mieć kopa”)
const { PLOMIEN } = await import('../src/okrety-szkielet/gondola/mechanizm.js');
const SILNIKI = [['gondola', utworzGondole, krokGondoli, (s) => ruchCzesci(U, s), (x, y) => suma(promien(1, [x, y, 900], [0, 0, -1]).rgb), 230, 193], ['szeroki', utworzSzeroki, krokSzerokiego, (s) => ruchSzerokiego(V, s), (x, y) => suma(promienM(1, [x, y, 900], [0, 0, -1])), 170, 143]];

for (const [nazwa, utworz, krok, ruch, gaz, x0, dl] of SILNIKI) {
  test(`${nazwa}: gaz mija długość silnika szybciej niż w 0,1 s, a obraz widać, że pędzi`, () => {
    const s = utworz(); s.gaz = 1;
    for (let i = 0; i < 480; i++) krok(s, 1 / 60);
    const a = s.droga; krok(s, 1 / 60);
    assert.ok(((s.droga - a + PLOMIEN.OKRES) % PLOMIEN.OKRES) * 60 > 10 * dl);
    // jasność w stałych punktach strugi zmienia się mocno z klatki na klatkę
    const P = []; for (let i = 0; i < 24; i++) for (const y of [8, 24]) P.push([x0 + i * 9, y]);
    ruch(s); const f0 = P.map(([x, y]) => gaz(x, y)); krok(s, 1 / 60); ruch(s); const f1 = P.map(([x, y]) => gaz(x, y));
    const zmiana = f0.reduce((q, v, i) => q + Math.abs(v - f1[i]), 0) / f0.reduce((q, v) => q + v, 0);
    assert.ok(zmiana > 0.08 && zmiana < 0.8, `zmiana na klatkę ${zmiana}`);
  });
  test(`${nazwa}: odpalenie wystrzeliwuje strugę, zgaszenie ją odrywa, zawinięcie drogi nie mruga`, () => {
    const s = utworz(); s.gaz = 0;
    for (let i = 0; i < 480; i++) krok(s, 1 / 60);
    ruch(s); assert.equal(gaz(x0 + 60, 6), 0);
    s.gaz = 1; let t = 0;
    while (s.czoloStrugi < 250 && t < 60) { krok(s, 1 / 60); t++; }
    assert.ok(t <= 14 && s.wstrzas > 0.4, `czoło 250 j. po ${t} klatkach`);
    for (let i = 0; i < 120; i++) krok(s, 1 / 60);
    s.droga = PLOMIEN.OKRES - 0.01; ruch(s); const p = [0, 40, 90, 150].map((d) => gaz(x0 + d, 10)); s.droga = 0.01; ruch(s); const q = [0, 40, 90, 150].map((d) => gaz(x0 + d, 10));
    p.forEach((v, i) => assert.ok(Math.abs(v - q[i]) < 0.03 * v + 1e-3, `skok przy zawinięciu ${v} → ${q[i]}`));
    s.gaz = 0; for (let i = 0; i < 3; i++) krok(s, 1 / 60);
    ruch(s); assert.ok(gaz(x0 + 5, 6) < 0.05 && gaz(x0 + 170, 6) > 0.02, 'przy dyszy pusto, dalej gaz jeszcze leci');
    for (let i = 0; i < 120; i++) krok(s, 1 / 60);
    assert.equal(s.plomien, 0);
  });
}

// ------------------------------------------------------------------------------------------ poprzeczny silnik Marsa: lamele
const { arkuszeWsteczne, plazmaPierscieni, wstegaLamel } = await import('../src/3d/okretySzkielet/gondola/gazLamel.js'), { ruchLameli } = await import('../src/3d/okretySzkielet/gondola/gondola3D.js');
const { krokLameli, utworzLamele } = await import('../src/okrety-szkielet/gondola/lamele.js');
const X = uniformyGondoli(), NL = ['kanal', 'wstega', 'arkusze'], FLa = [plazmaPierscieni, wstegaLamel, arkuszeWsteczne].map((f) => skompiluj({ rgb: f(X).material.fragmentNode }));
function promienL(q, o, k) {
  const l = Math.hypot(...k), D = 4000, I = { sc0: 11, sc1: 7, pv2: -D, wej: 1e9 };
  for (let i = 0; i < 3; i++) { I[`v${NL[q]}P${i}`] = o[i] + k[i] / l * D; I[`v${NL[q]}O${i}`] = -k[i] / l * D; }
  return FLa[q](I).rgb;
}

test('lamele: gaz bez nieliczb w całym cyklu', () => {
  const s = utworzLamele();
  let n = 0;
  for (const [t, o] of [[1, { gaz: 1 }], [3, {}], [1.2, { dopalacz: true }], [1.8, { dopalacz: false, hamulec: true }], [0.4, { hamulec: false }], [0.3, { hamulec: true }], [1.8, { hamulec: false }], [1.2, { wlaczony: false }]]) {
    Object.assign(s, o);
    for (let i = 0; i < t * 60; i++) {
      krokLameli(s, 1 / 60);
      if (i % 4) continue;
      ruchLameli(X, s);
      for (let j = 0; j < 12; j++) {
        const c = j < 3 ? [70, 0, 0] : [los() * 380 - 60, (los() - 0.5) * 200, (los() - 0.5) * 240], k = [[-1, 0, 0], [0, -1, 0], [0, 0, -1]][j] || [los() - 0.5, los() - 0.5, los() - 0.5], l = Math.hypot(...k);
        for (let q = 0; q < 3; q++) { const w = promienL(q, c.map((v, m) => v - k[m] / l * 700), k); n++; assert.ok(w.every((v) => Number.isFinite(v) && v >= 0 && v <= 40), `${NL[q]} ${w}`); }
      }
    }
  }
  assert.ok(n > 4500);
});

test('lamele: ciąg za wylotem, przy hamowaniu dwa arkusze do przodu i nic za ścianą', () => {
  const s = utworzLamele(), ile = (q, x, y) => suma(promienL(q, [x, y, 900], [0, 0, -1]));
  s.gaz = 1; for (let i = 0; i < 480; i++) krokLameli(s, 1 / 60);
  ruchLameli(X, s);
  assert.ok(ile(1, 180, 0) > 0.3 && ile(2, 40, 60) === 0 && ile(1, 2000, 0) === 0);
  s.hamulec = true; for (let i = 0; i < 240; i++) krokLameli(s, 1 / 60);
  ruchLameli(X, s);
  assert.ok(ile(2, 30, 60) > 0.1 && ile(2, 30, -60) > 0.1, 'arkusze nad i pod silnikiem, przed szczelinami');
  assert.ok(ile(2, 120, 60) < 1e-3, 'gaz idzie do przodu, nie do tyłu');
  assert.ok(ile(1, 180, 0) < 1e-3, 'za zamkniętymi lamelami nie ma strugi');
});

// ------------------------------------------------------------------------------------------ silnik-skrzydło Marsa (wersja D)
const { arkuszeSkrzydla, komoraPoprzeczna, wstegaSkrzydla } = await import('../src/3d/okretySzkielet/gondola/gazSkrzydla.js'), { ruchSkrzydla } = await import('../src/3d/okretySzkielet/gondola/gondola3D.js');
const Y = uniformyGondoli(), NS = ['okno', 'wstega', 'arkusze'], FS = [komoraPoprzeczna, wstegaSkrzydla, arkuszeSkrzydla].map((f) => skompiluj({ rgb: f(Y).material.fragmentNode }));
function promienS(q, o, k) {
  const l = Math.hypot(...k), D = 4000, I = { sc0: 11, sc1: 7, pv2: -D, wej: 1e9 };
  for (let i = 0; i < 3; i++) { I[`v${NS[q]}P${i}`] = o[i] + k[i] / l * D; I[`v${NS[q]}O${i}`] = -k[i] / l * D; }
  const w = FS[q](I).rgb; promienS.wejscie = I.wej;
  return w;
}

test('skrzydło: gaz bez nieliczb w całym cyklu, także dla promieni równoległych do wstęgi', () => {
  const s = utworzLamele();
  let n = 0;
  for (const [t, o] of [[1, { gaz: 1 }], [3, {}], [1.2, { dopalacz: true }], [1.8, { dopalacz: false, hamulec: true }], [0.4, { hamulec: false }], [0.3, { hamulec: true }], [1.8, { hamulec: false }], [1.2, { wlaczony: false }]]) {
    Object.assign(s, o);
    for (let i = 0; i < t * 60; i++) {
      krokLameli(s, 1 / 60);
      if (i % 4) continue;
      ruchSkrzydla(Y, s);
      for (let j = 0; j < 14; j++) {
        const c = j < 4 ? [70, 0, 0] : [los() * 420 - 130, (los() - 0.4) * 220, (los() - 0.5) * 280], k = [[-1, 0, 0], [0, -1, 0], [0, 0, -1], [-1, 0, 0.4]][j] || [los() - 0.5, los() - 0.5, los() - 0.5], l = Math.hypot(...k);
        for (let q = 0; q < 3; q++) { const w = promienS(q, c.map((v, m) => v - k[m] / l * 700), k); n++; assert.ok(w.every((v) => Number.isFinite(v) && v >= 0 && v <= 40), `${NS[q]} ${w}`); }
      }
    }
  }
  assert.ok(n > 5000);
});

test('skrzydło: plazma w oknie świeci na jałowym, wstęga idzie z wylotu, a przy hamowaniu dwa arkusze nad i pod kadłubem', () => {
  const s = utworzLamele(), zGory = (q, x, z, y = 0) => suma(promienS(q, [x, y + 700, z], [0, -1, 0])), zDolu = (q, x, z) => suma(promienS(q, [x, -700, z], [0, 1, 0]));
  s.gaz = 0; for (let i = 0; i < 300; i++) krokLameli(s, 1 / 60);
  ruchSkrzydla(Y, s);
  assert.ok(zGory(0, 26.5, 30) > 0.1 && zGory(1, 200, 0) < 1e-3, 'jałowy: komora pracuje, wylot czeka');
  s.gaz = 1; for (let i = 0; i < 300; i++) krokLameli(s, 1 / 60);
  ruchSkrzydla(Y, s);
  let sr = 0; for (let z = -60; z <= 60; z += 6) sr += zGory(1, 160, z) / 21;
  assert.ok(sr > 0.1 && zGory(1, 160, 170) < 1e-3 && zGory(2, -20, 40) === 0, `wstęga ${sr}`);
  s.hamulec = true; for (let i = 0; i < 240; i++) krokLameli(s, 1 / 60);
  ruchSkrzydla(Y, s);
  assert.ok(zGory(1, 160, 0) < 1e-3, 'za zamkniętą ścianą nie ma strugi');
  let g = 0, d = 0; for (let z = -60; z <= 60; z += 6) { g += zGory(2, -30, z) / 21; d += zDolu(2, 20, z) / 21; }
  assert.ok(g > 0.05 && d > 0.05 && zGory(2, 90, 20) < 1e-3, `arkusze ${g} ${d}`);
});

test('skrzydło: górny gaz wsteczny omija mostek i idzie skosem na boki', () => {
  const s = utworzLamele(); s.gaz = 1; for (let i = 0; i < 300; i++) krokLameli(s, 1 / 60);
  s.hamulec = true; for (let i = 0; i < 240; i++) krokLameli(s, 1 / 60);
  ruchSkrzydla(Y, s);
  // tylko górny arkusz: bez kadłuba promień z góry trafia też w dolny
  const zGory = (x, z) => { const w = suma(promienS(2, [x, 700, z], [0, -1, 0])); return 700 - promienS.wejscie > 40 ? w : 0; }, pas = (x, a, b) => { let w = 0, n = 0; for (let z = a; z <= b; z += 4) for (const q of [1, -1]) { w += zGory(x, z * q); n++; } return w / n; };
  // mostek: od 64 m przed szczeliną, do 45 m w bok przy podstawie i 65 m dalej (odczyt z płyt Olimpu)
  assert.ok(pas(-55, 0, 45) < 1e-3 && pas(-85, 0, 56) < 1e-3 && pas(-10, 0, 20) < 1e-3, `przed mostkiem ${pas(-55, 0, 45)} ${pas(-85, 0, 56)} ${pas(-10, 0, 20)}`);
  const blisko = pas(-10, 40, 110), dalej = pas(-60, 85, 170); assert.ok(blisko > 0.05 && dalej > 0.02, `boki ${blisko} ${dalej}`);
  // środek smugi odjeżdża na zewnątrz co najmniej o dwie trzecie drogi do przodu
  const srodek = (x) => { let w = 0, m = 0; for (let z = 0; z <= 240; z += 3) { const g = zGory(x, z); w += g * z; m += g; } return w / m; };
  assert.ok(srodek(-60) - srodek(-10) > 0.6 * 50, `${srodek(-10)} → ${srodek(-60)}`);
});

test('boczny silnik: gaz bez nieliczb w całym cyklu, wsteczny tylko na zewnątrz burty', async () => {
  const { SB } = await import('../src/3d/okretySzkielet/gondola/brylySkrzydla.js'), G = await import('../src/3d/okretySzkielet/gondola/gazSkrzydla.js'), N = ['okno', 'wstega', 'arkusze'];
  const FB = [G.komoraPoprzeczna, G.wstegaSkrzydla, G.arkuszeSkrzydla].map((f) => skompiluj({ rgb: f(Y, SB).material.fragmentNode }));
  const promien = (q, o, k) => { const l = Math.hypot(...k), D = 4000, I = { sc0: 11, sc1: 7, pv2: -D, wej: 1e9 }; for (let i = 0; i < 3; i++) { I[`v${N[q]}P${i}`] = o[i] + k[i] / l * D; I[`v${N[q]}O${i}`] = -k[i] / l * D; } return FB[q](I).rgb; };
  const s = utworzLamele();
  for (const [t, o] of [[4, { gaz: 1 }], [1, { dopalacz: true }], [1.8, { dopalacz: false, hamulec: true }], [1.2, { hamulec: false }]]) {
    Object.assign(s, o);
    for (let i = 0; i < t * 60; i++) { krokLameli(s, 1 / 60); if (i % 6) continue; ruchSkrzydla(Y, s); for (let j = 0; j < 10; j++) { const c = [los() * 420 - 130, (los() - 0.4) * 220, (los() - 0.5) * 140], k = [los() - 0.5, los() - 0.5, los() - 0.5], l = Math.hypot(...k); for (let q = 0; q < 3; q++) { const w = promien(q, c.map((v, m) => v - k[m] / l * 700), k); assert.ok(w.every((v) => Number.isFinite(v) && v >= 0 && v <= 40), `${N[q]} ${w}`); } } }
  }
  s.hamulec = true; for (let i = 0; i < 240; i++) krokLameli(s, 1 / 60);
  ruchSkrzydla(Y, s);
  let zewn = 0, wewn = 0; for (let z = -40; z <= 40; z += 5) { zewn += suma(promien(2, [-25, 700, z], [0, -1, 0])) / 17; for (const x of [-25, 20, 50]) wewn += suma(promien(2, [x, -700, z], [0, 1, 0.0001])) * (x > 11 ? 1 : 0); }
  assert.ok(zewn > 0.05 && wewn < 1e-3, `na zewnątrz ${zewn}, od środka ${wewn}`);
});
