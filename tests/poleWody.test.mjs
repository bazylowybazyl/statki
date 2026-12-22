// Lustro wody pod okrętem (`src/okrety-szkielet/osrodek/poleWody.js`): lej, garb, pierścienie, odbicie od lądu, spoczynek, pakiet.
import test from 'node:test';
import assert from 'node:assert/strict';
import { allocatedBytes, untilSteady } from './helpers/alokacje.mjs';
import { PoleWody } from '../src/okrety-szkielet/osrodek/poleWody.js';

const OCZKO = 16, KROK = 1 / 60;
/** Pole N × N o głębokości `d` (liczba albo funkcja u, v). */
function pole(N, d) {
  const p = new PoleWody({ N, oczko: OCZKO, g: 9.81 });
  for (let k = 0; k < N * N; k++) p.ustawGlebokosc(k, typeof d === 'function' ? d((k % N - N / 2) * OCZKO, (Math.floor(k / N) - N / 2) * OCZKO) : d);
  return p;
}
function biegnij(p, t, dt = KROK, przed) { const n = Math.round(t / dt); for (let i = 0; i < n; i++) { przed?.(i * dt); p.krok(dt); } }
/** Kadłub wbija się pionowo: lej do `dno`, trzymany do końca czasu t. */
const lej = (p, dno, r, v, t, dt = KROK, u = 0, w = 0) => biegnij(p, t, dt, s => p.wcisnij(u, w, r, -Math.min(dno, v * (s + dt)), v));
const objetosc = p => { let s = 0; for (const e of p.eta) s += e; return s * OCZKO * OCZKO + p.zapas; };
const skrajne = p => { let a = 0, b = 0; for (const e of p.eta) { if (e < a) a = e; if (e > b) b = e; } return [a, b]; };
const zdrowe = p => { for (const T of [p.eta, p.qu, p.qv, p.piana]) for (const x of T) if (!Number.isFinite(x)) return false; return true; };

test('spoczynek: bez kadłuba nic się nie dzieje i nie ma pakietu', () => {
  const p = pole(128, 500);
  biegnij(p, 1);
  assert.equal(p.czynne, false);
  assert.equal(p.pakuj(), null);
  assert.equal(p.poziom(0, 0), 0);
  p.wcisnij(0, 0, 100, 5, 100);             // dno nad lustrem — kadłub nie dotyka wody
  p.krok(KROK);
  assert.equal(p.czynne, false);
});

test('kadłub otwiera lej nie szybciej, niż się wbija, a wyparta woda staje wałem dookoła', () => {
  const p = pole(256, 3000);
  p.wcisnij(0, 0, 180, -180, 600); p.krok(KROK);
  assert.ok(Math.abs(p.poziom(0, 0) + 10) < 0.01, `po kroku ${p.poziom(0, 0)} m, 600 m/s · 1/60 s = 10 m`);
  lej(p, 180, 180, 600, 0.5);
  assert.ok(p.poziom(0, 0) < -176, 'lej sięga dna kadłuba');
  for (const [u, v] of [[230, 0], [-230, 0], [0, 230], [0, -230], [165, 165]]) assert.ok(p.poziom(u, v) > 25, `wał w (${u}, ${v}): ${p.poziom(u, v)}`);
  assert.equal(p.poziom(1500, 0), 0);
  assert.equal(p.poziom(1e6, 0), 0);
});

test('objętość: wody nie przybywa i nie ubywa — lej, wał, woda w powietrzu, także nad płytkim dnem', () => {
  for (const [nazwa, p] of [['głęboko', pole(256, 3000)], ['płytko z lądem', pole(256, (u, v) => u > 700 ? 0 : 60 + 40 * Math.sin(v / 300))]]) {
    const wyparta = 0.5 * Math.PI * 180 ** 2 * 50;
    lej(p, 180, 180, 600, 1.2);
    for (let i = 0; i < 6; i++) {
      biegnij(p, 2);
      assert.ok(Math.abs(objetosc(p)) < wyparta * 2e-3, `${nazwa}, po ${2 * i + 2} s zostało ${objetosc(p).toFixed(0)} m³`);
    }
  }
});

test('lej się zapada, w środku wyrasta garb, na zewnątrz idzie pierścień; wysokość z umiarem', () => {
  const p = pole(256, 3000);
  lej(p, 180, 180, 600, 1.5);
  assert.ok(p.poziom(0, 0) < -176, 'trzymany lej się nie zapada');
  const wal = p.poziom(208, 0);
  biegnij(p, 2.5);
  // wał osuwa się do środka: przy brzegu leja woda opada, dno się podnosi
  assert.ok(p.poziom(208, 0) < wal - 20 && p.poziom(0, 0) > -130, `wał ${wal.toFixed(0)} → ${p.poziom(208, 0).toFixed(0)}, dno ${p.poziom(0, 0).toFixed(0)}`);
  let garb = 0, najwyzej = 0, pierscien = 0;
  biegnij(p, 9, KROK, () => { garb = Math.max(garb, p.poziom(0, 0)); najwyzej = Math.max(najwyzej, p.eta[128 + 256 * 128]); });
  for (let u = 300; u < 700; u += 16) pierscien = Math.max(pierscien, p.poziom(u, 0));
  assert.ok(garb > 25, `garb w środku ${garb.toFixed(0)} m`);
  assert.ok(pierscien > 5, `pierścień ${pierscien.toFixed(1)} m`);
  assert.ok(najwyzej < 95);
  // największy lej: 300 m, 1250 m/s — grzbiet nadal jest falą, nie wieżą
  const w = pole(256, 3000);
  let gora = 0;
  biegnij(w, 14, KROK, t => { if (t < 2) w.wcisnij(0, 0, 350, -Math.min(300, 1250 * (t + KROK)), 1250); if (Math.round(t * 60) % 6 === 0) gora = Math.max(gora, skrajne(w)[1]); });
  assert.ok(gora < 105, `najwyższa fala ${gora.toFixed(0)} m`);
});

test('symetria: lej trafiony w środek czterech oczek zostaje symetryczny, a pierścień jest okrągły', () => {
  const p = pole(256, 3000), N = 256;
  lej(p, 180, 180, 600, 1.2, KROK, 8, 8);
  biegnij(p, 10);
  let roznica = 0;
  for (let j = 0; j < 90; j++) for (let i = 0; i < 90; i++) {
    const e = p.eta[128 + i + 1 + N * (128 + j + 1)];
    for (const x of [p.eta[128 - i + N * (128 + j + 1)], p.eta[128 + i + 1 + N * (128 - j)], p.eta[128 + j + 1 + N * (128 + i + 1)]]) roznica = Math.max(roznica, Math.abs(x - e));
  }
  assert.ok(roznica < 0.5, `lustrzane oczka różnią się o ${roznica.toFixed(2)} m`);
  // dolina przed pierwszym pierścieniem w tej samej odległości wzdłuż osi i po skosie (sam filtr po osiach robi z pierścienia romb)
  const gdzie = (cu, cv) => { let n = 0, m = -1; for (let r = 280; r < 900; r += 4) { const e = p.poziom(8 + cu * r, 8 + cv * r); if (e > m) { m = e; n = r; } } return n; };
  const os = gdzie(1, 0), skos = gdzie(Math.SQRT1_2, Math.SQRT1_2);
  assert.ok(Math.abs(os - skos) < 0.07 * os, `grzbiet: oś ${os} m, skos ${skos} m`);
});

test('długa fala biegnie z prędkością √(g · H)', () => {
  for (const H of [25, 60]) {
    // szeroki kanał: długi garb w poprzek daje falę płaską, bez rozchodzenia się na boki
    const N = 512, p = pole(N, (u, v) => Math.abs(v) < 800 ? H : 0), c = Math.sqrt(9.81 * H);
    for (let j = 207; j < 306; j++) for (let i = 0; i < N; i++) { const u = (i - N / 2) * OCZKO; if (Math.abs(u) < 1200) p.eta[i + N * j] = 2 * Math.exp(-((u / 260) ** 2)); }
    p._obudz(100, 200, N - 100, 312);
    const szczyt = () => { let m = 0, u = 0; for (let x = 400; x < 3600; x += 2) { const e = p.poziom(x, 0); if (e > m) { m = e; u = x; } } return u; };
    const bezCiszy = () => { p._cisza = 0; };
    biegnij(p, 40, KROK, bezCiszy); const a = szczyt();
    biegnij(p, 25, KROK, bezCiszy); const b = szczyt(), v = (b - a) / 25;
    assert.ok(Math.abs(v / c - 1) < 0.08, `H = ${H} m: ${v.toFixed(1)} m/s zamiast ${c.toFixed(1)}`);
  }
});

test('krótka fala na głębokiej wodzie jest wolniejsza od długiej — za czołem idą następne pierścienie', () => {
  const p = pole(256, 3000);
  lej(p, 100, 120, 600, 0.6);
  biegnij(p, 24);
  let zmiany = 0, znak = 0;
  for (let u = 0; u < 1500; u += 16) { const e = p.poziom(u, 0); if (Math.abs(e) < 0.3) continue; const z = Math.sign(e); if (znak && z !== znak) zmiany++; znak = z; }
  assert.ok(zmiany >= 5, `${zmiany} zmian znaku wzdłuż promienia`);
});

test('ląd to ściana: fala nie wchodzi, odbija się osłabiona', () => {
  // to samo bez lądu: różnica w miejscu między lejem a brzegiem jest falą odbitą
  const N = 256, brzeg = 600, q = pole(N, u => u > brzeg ? 0 : 80), w = pole(N, 80);
  let odbita = 0, padajaca = 0;
  for (let i = 0; i < 40 * 60; i++) {
    const t = i * KROK;
    for (const x of [q, w]) { if (t < 0.6) x.wcisnij(-300, 0, 150, -Math.min(60, 300 * (t + KROK)), 300); x.krok(KROK); }
    padajaca = Math.max(padajaca, w.poziom(560, 0)); odbita = Math.max(odbita, Math.abs(q.poziom(300, 0) - w.poziom(300, 0)));
  }
  assert.ok(padajaca > 1, `padająca ${padajaca.toFixed(1)} m`);
  assert.ok(odbita > 0.25 * padajaca && odbita < 0.95 * padajaca, `padająca ${padajaca.toFixed(1)} m, odbita ${odbita.toFixed(1)} m`);
  for (let k = 0; k < N * N; k++) if (q.glebokosc[k] === 0) assert.ok(q.eta[k] === 0 && q.piana[k] === 0, 'na lądzie nie ma wody ani piany');
});

test('lej nie schodzi pod dno', () => {
  const p = pole(256, 45);
  let dol = 0;
  biegnij(p, 12, KROK, t => { if (t < 1.5) p.wcisnij(0, 0, 200, -250, 800); dol = Math.min(dol, skrajne(p)[0]); });
  assert.ok(dol >= -45.3, `najniżej ${dol.toFixed(1)} m przy głębokości 45 m`);
  assert.ok(dol < -40, 'kadłub odsłonił dno');
});

test('stabilność: 60 s przy kroku 1/30, 1/60 i 1/120 — ta sama fala, bez rozbiegania i szachownicy', () => {
  const wynik = [], N = 192;
  for (const dt of [1 / 30, 1 / 60, 1 / 120]) {
    const p = pole(N, (u, v) => Math.max(0, 500 - 0.45 * Math.max(0, u + 200) + 60 * Math.sin(v / 250)));
    let gora = 0;
    biegnij(p, 60, dt, t => {
      if (t < 1.5) p.wcisnij(-500, 100, 220, -Math.min(250, 900 * (t + dt)), 900);
      if (t > 4 && t < 14) { const u = -900 + 120 * (t - 4); for (let i = 0; i < 6; i++) { p.wcisnij(u - 60 * i, -500, 90, -20, 60); p.pchnij(u - 60 * i, -500, 90, 3, 0, dt); } }
      if (Math.round(t / dt) % 20 === 0) gora = Math.max(gora, skrajne(p)[1]);
    });
    assert.ok(zdrowe(p));
    assert.ok(gora < 110, `krok ${dt.toFixed(4)}: ${gora.toFixed(0)} m`);
    let otwarte = 0, plaza = 0;                // przy plaży fala rośnie, na otwartej wodzie już gaśnie
    for (let k = 0; k < p.eta.length; k++) { const e = Math.abs(p.eta[k]); if (p.glebokosc[k] > 200) otwarte = Math.max(otwarte, e); else plaza = Math.max(plaza, e); }
    assert.ok(otwarte < 10 && plaza < 28, `po 60 s ${otwarte.toFixed(1)} m na głębokiej wodzie, ${plaza.toFixed(1)} m przy plaży`);
    let szach = 0, sila = 0;
    for (let j = 8; j < N - 8; j++) for (let i = 8; i < N - 8; i++) { const k = i + N * j, e = p.eta[k]; if (p.glebokosc[k] < 30) continue; const s = e - 0.25 * (p.eta[k - 1] + p.eta[k + 1] + p.eta[k - N] + p.eta[k + N]); szach += s * s; sila += e * e; }
    assert.ok(szach < 0.06 * sila, `drobna szachownica ${(szach / sila).toFixed(3)}`);
    wynik.push(gora);
  }
  assert.ok(Math.max(...wynik) - Math.min(...wynik) < 0.25 * Math.max(...wynik), `najwyższa fala zależy od kroku: ${wynik.map(x => x.toFixed(0))}`);
});

test('fale w całym polu nie rosną, także w narożnikach obszaru czynnego i przy długim kroku fal', () => {
  const N = 256, p = pole(N, 3000);
  p._obudz(6, 6, N - 7, N - 7);
  for (let j = 6; j < N - 6; j++) for (let i = 6; i < N - 6; i++) p.eta[i + N * j] = 12 * Math.sin(i * 0.21) * Math.cos(j * 0.17);
  biegnij(p, 25, KROK, () => { p._cisza = 0; });
  const [a, b] = skrajne(p);
  assert.ok(a > -13 && b < 13, `${a}…${b}`);
});

test('kadłub ślizgający się po wodzie: wał przed dziobem i na boki, za rufą woda wraca do poziomu', () => {
  const p = pole(256, 3000);
  let x = -900;
  biegnij(p, 9, KROK, () => { x += 150 * KROK; for (let i = 0; i < 12; i++) { p.wcisnij(x - i * 60, 0, 100, -22, 40); if (i % 3 === 0) p.pchnij(x - i * 60, 0, 100, 3, 0, KROK); } });
  let dziob = 0, bok = 0;
  for (let d = 60; d < 260; d += 8) { dziob = Math.max(dziob, p.poziom(x + d, 0)); bok = Math.max(bok, p.poziom(x - 300, d + 30)); }
  assert.ok(dziob > 6, `fala dziobowa ${dziob.toFixed(1)} m`);
  assert.ok(bok > 4, `fala burtowa ${bok.toFixed(1)} m`);
  // ramię „V”: grzbiet oddala się od kursu im dalej za dziobem
  const grzbiet = d => { let m = 0, n = 0; for (let v = 60; v < 900; v += 8) { const e = p.poziom(x - d, v); if (e > m) { m = e; n = v; } } return n; };
  assert.ok(grzbiet(900) > grzbiet(200) + 40, `grzbiet ${grzbiet(200)} → ${grzbiet(900)} m od kursu`);
  assert.ok(p.piana.some(b => b > 0.3));
});

test('kadłub stojący w wodzie nie pompuje fali', () => {
  const p = pole(256, 3000), stoi = () => { for (let i = 0; i < 12; i++) p.wcisnij(-330 + i * 60, 0, 100, -24, 30); };
  biegnij(p, 15, KROK, stoi);
  const po15 = skrajne(p)[1];
  biegnij(p, 45, KROK, stoi);
  const po60 = skrajne(p)[1];
  assert.ok(po60 < 0.6 * po15 && po60 < 6, `wał ${po15.toFixed(1)} → ${po60.toFixed(1)} m`);
  assert.ok(p.poziom(0, 0) < -20, 'woda nie zalewa kadłuba');
});

test('powrót do spoczynku: fale gasną, obszar czynny się zamyka, ostatni pakiet zeruje stronę', () => {
  const N = 256, p = pole(N, 3000), eta = new Int16Array(N * N), piana = new Uint8Array(N * N);
  let t = 0, zostalo = 0;
  const przyjmij = () => { const w = p.pakuj(); if (!w) return; for (let j = 0; j < w.h; j++) { eta.set(w.eta.subarray(j * w.w, (j + 1) * w.w), w.i0 + N * (w.j0 + j)); piana.set(w.piana.subarray(j * w.w, (j + 1) * w.w), w.i0 + N * (w.j0 + j)); } };
  while (t < 160 && (t < 2 || p.czynne)) {
    if (t < 1.2) p.wcisnij(0, 0, 150, -Math.min(120, 500 * (t + KROK)), 500);
    p.krok(KROK); t += KROK; przyjmij();
    if (Math.abs(t - 50) < KROK / 2) zostalo = skrajne(p)[1];
  }
  assert.equal(p.czynne, false, `po ${t.toFixed(0)} s pole dalej pracuje`);
  assert.ok(zostalo < 8, `po 50 s fala ${zostalo.toFixed(1)} m`);
  assert.ok(p.eta.every(x => x === 0) && p.qu.every(x => x === 0) && p.qv.every(x => x === 0) && p.piana.every(x => x === 0));
  assert.ok(eta.every(x => x === 0) && piana.every(x => x === 0), 'na stronie nic nie zostało');
  biegnij(p, 0.2);
  assert.equal(p.pakuj(), null);
});

test('pakuj: prostokąt, jednostki i rytm z kontraktu; brzeg pola zerowy', () => {
  const N = 256, p = pole(N, 3000);
  let ile = 0;
  for (let i = 0; i < 120; i++) {
    p.wcisnij(1300 - i * 4, 1400, 200, -80, 300); p.pchnij(1300 - i * 4, 1400, 200, 6, 6, KROK);
    p.krok(KROK);
    const w = p.pakuj();
    if (!w) continue;
    ile++;
    assert.ok(w.eta instanceof Int16Array && w.piana instanceof Uint8Array && w.eta.length === w.w * w.h && w.piana.length === w.w * w.h);
    assert.ok(w.i0 >= 6 && w.j0 >= 6 && w.i0 + w.w <= N - 6 && w.j0 + w.h <= N - 6);
    assert.ok(w.eta.byteOffset === 0 && w.eta.buffer.byteLength === 2 * w.w * w.h, 'bufor idzie transferem w całości');
    for (let j = 0; j < w.h; j += 3) for (let k = 0; k < w.w; k += 3) {
      const c = w.i0 + k + N * (w.j0 + j);
      assert.ok(Math.abs(w.eta[k + w.w * j] * 0.05 - p.eta[c]) <= 0.02501);
      assert.ok(Math.abs(w.piana[k + w.w * j] / 255 - p.piana[c]) <= 0.00197);
    }
  }
  assert.ok(ile >= 55 && ile <= 60, `${ile} paczek w 2 s`);
  for (let k = 0; k < N * N; k++) { const i = k % N, j = Math.floor(k / N); if (i < 6 || j < 6 || i > N - 7 || j > N - 7) assert.ok(p.eta[k] === 0 && p.piana[k] === 0); }
  // przy samej krawędzi pola gąbka nie zostawia progu
  let prog = 0;
  for (let i = 6; i < N - 6; i++) prog = Math.max(prog, Math.abs(p.eta[i + N * (N - 7)]), Math.abs(p.eta[N - 7 + N * i]));
  assert.ok(prog < 1.5, `próg ${prog.toFixed(1)} m`);
});

test('zakotwicz: nowe miejsce zaczyna się od gładkiej wody i pustych głębokości', () => {
  const p = pole(128, 800);
  lej(p, 80, 100, 400, 0.5);
  p.zakotwicz();
  assert.equal(p.czynne, false);
  assert.ok(p.eta.every(x => x === 0) && p.glebokosc.every(x => x === 0) && p.cisn.every(x => x === 0));
  assert.equal(p.pakuj(), null);
  p.wcisnij(0, 0, 100, -50, 300); p.krok(KROK);
  assert.equal(p.czynne, false, 'bez głębokości wszędzie jest ląd');
  for (let k = 0; k < 128 * 128; k++) p.ustawGlebokosc(k, 800);
  lej(p, 80, 100, 400, 0.5);
  assert.ok(p.poziom(0, 0) < -76);
});

test('przesun: okno idzie za okrętem, a fale zostają na swoim miejscu i biegną dalej tak samo', () => {
  const N = 256, dno = (u, v) => Math.max(0, 300 - 0.3 * Math.max(0, u + 400) + 40 * Math.sin(v / 300)), stoi = pole(N, dno), idzie = pole(N, dno);
  for (const p of [stoi, idzie]) { lej(p, 90, 110, 400, 0.6); biegnij(p, 2 + KROK); }
  const przed = stoi.poziom(200, 40), di = 32, dj = -32, U = di * OCZKO, V = dj * OCZKO;
  idzie.przesun(di, dj);
  assert.ok(Math.abs(idzie.poziom(200 - U, 40 - V) - przed) < 1e-4);
  // odsłonięty pas: rdzeń dopisuje głębokości
  for (let k = 0; k < N * N; k++) { const i = k % N, j = Math.floor(k / N); if (i + di >= N || j + dj < 0) { assert.equal(idzie.glebokosc[k], 0); idzie.ustawGlebokosc(k, dno((i - N / 2) * OCZKO + U, (j - N / 2) * OCZKO + V)); } }
  const paczka = idzie.pakuj();
  assert.ok(paczka && paczka.w === idzie.i1 - idzie.i0 + 1, 'strona dostaje od razu cały obszar');
  for (const p of [stoi, idzie]) biegnij(p, 6);
  for (const [u, v] of [[0, 0], [300, 100], [-300, 0], [100, -350], [-200, 250]]) assert.ok(Math.abs(idzie.poziom(u - U, v - V) - stoi.poziom(u, v)) < 0.05, `(${u}, ${v}): ${idzie.poziom(u - U, v - V)} zamiast ${stoi.poziom(u, v)}`);
  // daleko: wszystko zostaje za oknem
  idzie.przesun(220, 0);
  assert.equal(idzie.czynne, false);
  assert.ok(idzie.eta.every(x => x === 0) && idzie.niskie.every(x => x === 0));
});

test('grunt wypiętrzony w biegu wypiera wodę z oczka i staje się ścianą', () => {
  const p = pole(128, 100), N = 128;
  lej(p, 60, 120, 400, 1);
  biegnij(p, 2);
  for (let j = 50; j < 78; j++) for (let i = 70; i < 78; i++) p.ustawGlebokosc(i + N * j, 0);
  biegnij(p, 8);
  assert.ok(zdrowe(p));
  for (let j = 50; j < 78; j++) for (let i = 70; i < 78; i++) assert.equal(p.eta[i + N * j], 0);
});

test('krok, wcisnij, pchnij i poziom nie alokują', async () => {
  const p = pole(128, (u, v) => u > 600 ? 0 : 200 + 150 * Math.sin(v / 300));
  let x = 0, s = 0;
  const krok = i => {
    x = 200 * Math.sin(i * 0.01);
    p.wcisnij(x, 0, 80, -30, 200); p.wcisnij(x + 50, 20, 80, -30, 200); p.pchnij(x, 0, 80, 2, 1, KROK);
    p.krok(KROK); s += p.poziom(x, 10);
  };
  for (let i = 0; i < 400; i++) krok(i);
  const n = 300, ile = await untilSteady(() => allocatedBytes(krok, n), b => b < 200 * n, { warm: () => { for (let i = 0; i < 200; i++) krok(i); } });
  assert.ok(ile < 200 * n, `${(ile / n).toFixed(0)} B na krok`);
  assert.ok(Number.isFinite(s));
});
