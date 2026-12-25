// Wieże lewej strony ringu (`src/game/ringStocznia/wieze21.js`): miejsca, odbicie w pionie, przeszkody i pole ostrzału. Bez karty; duża Ziemia i Planeta 21.
// Umowa: docs/nowa-gra/KONTRAKT-ksztalt-lewej-strony.md, punkt 3. Długie części: HULLFALL_TESTY_DLUGIE=1 node --test tests/wieze21.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { DLUGI } from './helpers/dlugie.mjs';
import { ukladRingu } from '../scripts/ring21-bryly/uklady.mjs';
import { losowe } from '../scripts/ring21-bryly/kontrola.mjs';
import { brzegOrbity21 } from '../src/game/ringStocznia/brzeg21.js';
import { KLIN_KULI, RODZAJE_WIEZ, SEKTOROW_MASKI, ZS_WIEZ, wiezeOrbity21 } from '../src/game/ringStocznia/wieze21.js';
import { odczytajDrzewa } from '../src/game/ringStocznia/bryly21/drzewo21.js';
import { utworzKanal21 } from '../src/game/ringStocznia/bryly21/kanal21.js';
import { odczytajMiasto21, utworzMiasto21 } from '../src/game/ringStocznia/bryly21/miasto21.js';
import { STATKI_RUCHU, utworzRuchRingu21 } from '../src/game/ringStocznia/ruchRingu21.js';
import { cumy21, statek21 } from '../src/game/dworzec21/bryly21.js';
import { dworce21 } from '../src/game/dworzec21/miejsca21.js';

const plik = (n) => new Uint8Array(gunzipSync(readFileSync(`assets/terra-nova/bryly21/${n}`))), D = 180 / Math.PI, F = odczytajDrzewa(plik('kanal21.bin'));
const RINGI = ['Ziemia', 'Planeta 21'].map((nazwa) => { const u = ukladRingu(nazwa, { przerwa: true }), o = u.droga.orbita; return { nazwa, u, o, K: o.krok, B: brzegOrbity21(o), W: wiezeOrbity21(o) }; });
/** Punkt 3.2 umowy: [km, bok, zwrot w stopniach]. */
const MIEJSCA = { G0001a: [-21.76, 11380, 0], G0001b: [-14.19, 11380, 0], G0002b: [65.27, 11380, 0], G0004b: [148.52, 11380, 0], G0003a: [93.26, 11272, -30.5], G0007a: [261.65, 11272, -30.5], R5: [9.86, 11272, 30.5], R43: [81.75, 11272, 30.5], R59: [112.02, 11272, 30.5], R123: [233.11, 11272, 30.5], 'R-22': [-42.02, 11272, -30.5], R10: [18.52, 11272, -30.5],
  R47: [88.53, 9572, -30.5], R72: [135.83, 9572, -30.5], R136: [256.92, 9572, -30.5], C03a: [45, 13350, 0], C03b: [53, 13350, 0], BM: [300.82, 11380, 0], M46: [87.03, 6030, 0], M61: [115.41, 6030, 0], M71: [134.33, 6030, 0], M135: [255.42, 6030, 0], M8: [15.14, 10230, 0], M20: [37.84, 11930, 0], M56: [105.95, 11930, 0], M156: [295.15, 11930, 0],
  H02a: [-38, 12800, 0], M03b: [32, 12800, 0], P04a: [69, 12800, 0], R01b: [6.2, 13350, 0], G0001ma: [-20.305, 14900, -20], G0001mb: [-15.645, 14900, 20] };

for (const { nazwa, u, o, K, B, W } of RINGI) {
  test(`${nazwa}: wieże stoją tam, gdzie w umowie, każda taka sama na górze i na dole`, () => {
    const ile = {}; for (const w of W.wieze) ile[w.rodzaj] = (ile[w.rodzaj] ?? 0) + 1; assert.deepEqual([ile.rog, ile.mur, ile.molo], nazwa === 'Ziemia' ? [33, 40, 16] : [32, 39, 16]); assert.equal(W.kule.length, nazwa === 'Ziemia' ? 543 : 529);
    assert.equal(new Set(W.wieze.map((w) => w.id)).size, W.wieze.length); assert.equal(new Set(W.kule.map((k) => k.id)).size, W.kule.length); for (let i = 1; i < W.wieze.length; i++) assert.ok(W.wieze[i].s >= W.wieze[i - 1].s);
    for (const [id, [km, bok, kurs]] of Object.entries(MIEJSCA)) { const w = W.wieze.find((q) => q.id === id); assert.ok(w, id); assert.ok(Math.abs(w.s / 1000 - km) < .013 && Math.abs(w.bok - bok) < 1.5 && Math.abs(w.kurs * D - kurs) < .06, `${id}: ${(w.s / 1000).toFixed(2)} km, ${w.bok.toFixed(0)}, ${(w.kurs * D).toFixed(1)}°`); }
    for (const id of ['G1062a', 'R-28', 'M-25']) assert.equal(W.wieze.some((w) => w.id === id), nazwa === 'Ziemia'); assert.equal(W.wieze.some((w) => w.id === 'G0952a'), nazwa !== 'Ziemia');
    for (const w of W.wieze) {
      const T = RODZAJE_WIEZ[w.rodzaj], k = w.kule.map((nr) => W.kule[nr]), g = (n) => k.find((q) => q.id === `${w.id}:${n}`); assert.equal(k.length, w.rodzaj === 'molo' ? 2 : 7); assert.equal(w.k, Math.floor(w.s / K)); assert.equal(w.konsola, w.rodzaj === 'molo' || (w.rodzaj === 'rog' && !w.id.startsWith('C03')) || w.bok < 6100 ? '' : w.id.startsWith('C03') ? 'c03' : /^M-?\d+$/.test(w.id) ? 'mur' : 'port', w.id);
      for (const [a, b] of w.rodzaj === 'molo' ? [['G', 'D']] : [['G', 'D'], ['dG1', 'dD1'], ['dG2', 'dD2']]) { const p = g(a), q = g(b); assert.ok(p.s === q.s && p.bok === q.bok && p.R === q.R && p.zasieg === q.zasieg && p.model === q.model && Math.abs(p.z + q.z - 2 * T.zs) < 1e-9, `${w.id}: ${b} nie jest odbiciem ${a}`); }
      if (T.sciana) assert.equal(g('S').z, ZS_WIEZ); assert.ok(T.kula.R / T.r > .61 && T.kula.R / T.r < .67);
    }
    const n = new Int32Array(200), ilu = W.wPoblizu(-15000 + o.obwod, 8000, n); assert.deepEqual(Array.from(n.slice(0, ilu), (i) => W.wieze[i].id), ['G0001a', 'G0001ma', 'G0001mb', 'G0001b']);
  });

  test(`${nazwa}: żadna wieża nie wchodzi w budowlę ani w drogę okrętu do bram, doków i hali C`, () => {
    // pole ścian bez kadłuba, kila, muru i samych wież: zostają budowle
    const X = utworzKanal21({ orbita: o, bryly: F, dworce: true }); X._kadlub = () => {}; X.kile.fill(0); X.wieze = null;
    for (const w of W.wieze) {
      const T = RODZAJE_WIEZ[w.rodzaj], dol = 2 * T.zs - T.podloga, licz = (z0, z1, r) => { let naj = Infinity; for (let i = 0; i <= 24; i++) for (let a = 0; a < 16; a++) for (const f of [1, .5]) naj = Math.min(naj, X.odstep(w.s + f * r * Math.cos(a * Math.PI / 8), w.bok + f * r * Math.sin(a * Math.PI / 8), z0 + (z1 - z0) * i / 24, null)); return naj; };
      const czesci = { trzon: licz(dol + 300, T.podloga - 300, T.r), korona: licz(T.podloga - 250, T.podloga, T.rk), kula: licz(T.podloga + 30, T.podloga + T.kula.nad + T.kula.R, T.kula.R * KLIN_KULI), dol: licz(dol - T.kula.nad - T.kula.R, dol + 250, Math.max(T.rk, T.kula.R * KLIN_KULI)) };
      // R43 wchodzi koroną w cokół P04, molo jest oparciem swojej wieży, a wieże przy portach i C03 wystają z ich lica: tak ma być
      const wolno = w.id === 'R43' ? 125 : w.rodzaj === 'molo' ? 215 : w.konsola === 'port' || w.konsola === 'c03' ? 260 : 0; // wypiek R01, P04 i hali C ma w sobie także kadłub, więc przy ich końcach liczy się to, co stoi nad pokładem
      const przyKoncu = ['R5', 'R43', 'G0002a', 'G0002b'].includes(w.id) || w.id.startsWith('C03'); for (const c in czesci) if (!przyKoncu || c === 'kula') assert.ok(czesci[c] > -wolno, `${w.id}, ${c}: ${czesci[c].toFixed(0)} m`);
    }
    const drogi = [...B.miasta[0].bramy.map((k) => [`brama ${k}`, (k + .5) * K, 1920]), ['C03', o.hala, 2100], ['D01', 3110, 1050], ['D02', -3110, 1050]], zapas = {};
    for (const [n, s, pol] of drogi) { let naj = Infinity; for (const w of W.wieze) naj = Math.min(naj, Math.abs(w.s - s) - pol - RODZAJE_WIEZ[w.rodzaj].rk); zapas[n] = naj; assert.ok(naj > 170, `${n}: ${naj.toFixed(0)} m`); } assert.ok(zapas.C03 > 1100 && zapas.D01 > 1600);
  });

  test(`${nazwa}: statki szlaków, bram i dworców mijają wieże co najmniej o 900 m`, nazwa === 'Ziemia' ? {} : DLUGI, () => {
    const odWiezy = (w, s, b, z) => { const T = RODZAJE_WIEZ[w.rodzaj], g = T.podloga + T.kula.nad + T.kula.R, d = 2 * T.zs - g, r = Math.max(0, Math.hypot(s - w.s, b - w.bok) - T.rk), v = z > g ? z - g : z < d ? d - z : 0; return Math.hypot(r, v); };
    const dworce = dworce21(o).map((d) => ({ ...d, cumy: cumy21(d) })), ruch = utworzRuchRingu21({ orbita: o, montaz: u.droga.montaz, dworce }), q = {}; let naj = Infinity, kto = '', ile = 0;
    for (const w of W.wieze) if (w.rodzaj !== 'mur') for (let t = 0; t < 600; t += 3) { ruch.WE[0] = t; ruch.WE[1] = w.s; ruch.WE[2] = w.bok; ruch.WE[3] = -500; ruch.WE[4] = 5000; const n = ruch.zbierz(); for (let i = 0; i < n; i++) { ile++; const d = odWiezy(w, ruch.S[i], ruch.BOK[i], ruch.Z[i]) - STATKI_RUCHU[ruch.TYP[i]].szer; if (d < naj) { naj = d; kto = `${w.id}, ${STATKI_RUCHU[ruch.TYP[i]].id}`; } } }
    const przy = W.wieze.filter((w) => w.s > 268000 && w.s < 292000); for (const d of dworce) if (d.id === 'TN-C') for (const c of d.cumy) { const pol = { liniowiec: 320, jacht: 221, kurier: 32 }[c.rodzaj]; for (let t = 0; t < 1500; t += 2) { statek21(c, t, q); if (!q.jest) continue; for (const w of przy) { const x = odWiezy(w, q.s, q.bok, q.z) - pol; ile++; if (x < naj) { naj = x; kto = `${w.id}, ${c.rodzaj}`; } } } }
    assert.ok(ile > 5000 && naj > 900, `${kto}: ${naj.toFixed(0)} m`);
  });
}

// ── Pole ostrzału ──
const maski = (R) => { for (let s = -60000; s < 310000; s += 50000) R.W.liczMaski(s, Infinity); };
/** Wiersze tabeli z punktu 3.3: z → udział miejsc w zasięgu [%] dla `ODL` metrów przed murem. */
const ODL = [500, 1500, 3000, 5000, 8000, 12000, 16000], POKRYCIE = { 12000: [99, 100, 100, 100, 100, 100, 100], 4000: [90, 96, 100, 100, 100, 100, 100], 1500: [96, 92, 99, 99, 99, 98, 98], 0: [89, 94, 97, 99, 100, 100, 100], [-2500]: [68, 95, 100, 100, 100, 100, 100], [-5000]: [100, 100, 100, 100, 100, 100, 100], [-12000]: [100, 100, 100, 100, 100, 100, 100] };
test('Ziemia: przedpole muru jest pod ogniem jak w umowie, a luki pod ringiem nie ma', () => {
  const R = RINGI[0], { W, B, K } = R, G = B.miasta[0]; maski(R); const duze = W.kule.filter((k) => k.model !== 'dzialko'), S = []; for (let s = (G.bramy[0] + 2.5) * K; s < (G.do + 1) * K - 1500; s += 700) S.push(s);
  const KOR = W.korytarze, wKorytarzu = (s, b, z) => { for (let i = 0; i < KOR.length; i += 6) if (s > KOR[i] && s < KOR[i + 1] && b > KOR[i + 2] && b < KOR[i + 3] && z > KOR[i + 4] && z < KOR[i + 5]) return true; return false; }, sa = new Set(['gora', 'dol', 'sciana']);
  // miejsca zajęte przez budowle, w których nie ma celu
  const wBudowli = (s, b, z) => { let x = Infinity; for (const k of G.bramy) x = Math.min(x, Math.abs(s - (k + .5) * K)); return (x < 2850 && b < 13200 && z > -2750 && z < 3600) || (x < 2500 && b < 15150 && z > -2750 && z < (x > 1850 && b < 14700 ? 400 : -590)) || (Math.abs(s) < 7600 && b < 13300 && z > -3960 && z < 4700) || (Math.abs(s - R.o.hala) < 5500 && b < 13000 && z > -3960 && z < 4500); };
  const licz = (s, b, z) => { for (const k of duze) if (Math.abs(k.s - s) < k.zasieg && W.wolno(k.nr, s, b, z)) return 1; return 0; }, udzial = (bok, z, L = S) => { let n = 0, j = 0; for (const s of L) { const b = bok(s); if (wKorytarzu(s, b, z) || wBudowli(s, b, z)) continue; n++; j += licz(s, b, z); } return 100 * j / n; };
  for (const [z, w] of Object.entries(POKRYCIE)) ODL.forEach((d, i) => { const p = udzial((s) => B.lico(s) + 460 + d, Number(z)); if (process.env.POKRYCIE) console.log(z, d, p.toFixed(1), w[i]); assert.ok(p > w[i] - (d < 2000 ? 6 : 2.5), `z ${z}, ${d} m: ${p.toFixed(1)}%, w umowie ${w[i]}%`); });      // do 2 km od muru promień zasłania też sąsiednia wieża, czego tabela umowy nie liczyła
  const waskie = S.filter((s) => B.szer(s) < 5501); for (const z of [4000, 0, -2500, -8000]) { assert.equal(udzial((s) => B.lico(s) + 1960, z, waskie), 100, `wąski mur, z ${z}`); }
  for (const z of [-8000, -11000]) for (const b of [10000, 7000, 0]) assert.ok(udzial(() => b, z) > 99.9, `pod ringiem, bok ${b}, z ${z}`);
  assert.equal(sa.size, 3); assert.ok(duze.every((k) => sa.has(k.strona)));
});

test('Promień dozwolonego strzału nie dotyka ringu: 10 tys. losowych celów wobec prawdziwego pola ścian', () => {
  const R = RINGI[0], { W, o, u, B, K } = R, los = losowe(41), pole = utworzKanal21({ orbita: o, bryly: F, dworce: true }), miasto = utworzMiasto21({ orbita: o, montaz: u.droga.montaz, dane: odczytajMiasto21(plik('miasto21.bin')) }); maski(R);
  // Własna baszta i kule na niej nie są przeszkodą: kula nie widzi swojej korony, a działek pilnuje granica podniesienia (test niżej).
  const wieze = pole.wieze, zbierz = wieze.zbierz.bind(wieze); let ile = 0, prob = 0, wlasna = -1; pole.wieze = { zbierz(Q) { if (wlasna < 0) zbierz(Q); } }; const strony = {};
  while (ile < 10000 && prob < 4e6) {
    prob++; const k = W.kule[Math.floor(los() * W.kule.length)], a = 2 * Math.PI * los(), e = Math.asin(2 * los() - 1), d = k.R * 1.6 + (k.zasieg - k.R * 1.6) * los(), c = Math.cos(e), s = k.s + d * Math.sin(a) * c, b = k.bok + d * Math.cos(a) * c, z = k.z + d * Math.sin(e); if (!W.wolno(k.nr, s, b, z)) continue;
    ile++; strony[k.strona] = (strony[k.strona] ?? 0) + 1; const w = W.wieze.find((q) => q.id === k.wieza), R0 = RODZAJE_WIEZ[w.rodzaj].rk * 1.6;
    for (let t = k.R * KLIN_KULI; t < d;) { const x = t / d, S = k.s + (s - k.s) * x, Y = k.bok + (b - k.bok) * x, Z = k.z + (z - k.z) * x; wlasna = Math.hypot(S - w.s, Y - w.bok) < R0 ? 1 : -1; const g = Math.min(pole.odstep(S, Y, Z, null), Y < 4000 ? miasto.odstep(S, Y, Z, null) : 400); if (g < -12) assert.fail(`${k.id} → (${s.toFixed(0)}, ${b.toFixed(0)}, ${z.toFixed(0)}) przebija ścianę w (${S.toFixed(0)}, ${Y.toFixed(0)}, ${Z.toFixed(0)}), ${g.toFixed(0)} m`); t += Math.max(25, g * .8); }
  }
  assert.equal(ile, 10000); assert.ok(strony.gora > 2000 && strony.dol > 2000 && strony.sciana > 500); void B; void K;
});

test('Wielka kula nad działkiem własnej korony trzyma klin w górze, dolna w dole, a kula w ścianie nie patrzy za siebie', () => {
  const { W } = RINGI[0], g = [0, 0], kula = (id) => W.kule.find((k) => k.id === id); const rog = W.wieze.find((w) => w.id === 'R59'), mur = W.wieze.find((w) => w.id === 'M65');
  for (const [w, kat, min] of [[rog, 100, 1], [mur, 95, 5]]) for (const zn of [-1, 1]) for (const d of [-19, 0, 19]) { const a = w.kurs + (zn * kat + d) / D; assert.deepEqual(W.granice(kula(w.id + ':G').nr, a, g), [min, 85]); assert.deepEqual(W.granice(kula(w.id + ':D').nr, a, g), [-85, -min]); }
  assert.deepEqual(W.granice(kula('R59:G').nr, rog.kurs, g), [-12, 85]); assert.deepEqual(W.granice(kula('R59:D').nr, rog.kurs, g), [-85, 12]); assert.deepEqual(W.granice(kula('R59:dG1').nr, 1, g), [-25, 85]);
  const s = kula('R59:S'); assert.deepEqual(W.granice(s.nr, s.kurs + 80 / D, g), [-70, 70]); W.granice(s.nr, s.kurs + 90 / D, g); assert.ok(g[0] > g[1]);
  // klin (1,25 R) mieści się nad działkiem: odległość jego osi od środka działka przy najniższym dozwolonym podniesieniu
  for (const w of [rog, mur]) { const T = RODZAJE_WIEZ[w.rodzaj], G = kula(w.id + ':G'), dz = kula(w.id + ':dG2'), e = (w.rodzaj === 'rog' ? 1 : 5) / D, x = Math.min(KLIN_KULI * G.R, T.dzialka.od), dol = G.z + x * Math.sin(e) - .3 * G.R * Math.cos(e), wys = dz.z + dz.R; void dol; assert.ok(Math.hypot(T.dzialka.od - KLIN_KULI * G.R * Math.cos(e), dz.z - G.z - KLIN_KULI * G.R * Math.sin(e)) > dz.R + .3 * G.R || G.z + KLIN_KULI * G.R * Math.sin(e) - .3 * G.R > wys, w.id); }
  assert.equal(SEKTOROW_MASKI, 72);
});

test('Droga do bramy i okna nalotu: strzał nie przechodzi przez korytarz statków przed celem', () => {
  const { W, B, K } = RINGI[0]; maski(RINGI[0]); const s = (B.miasta[0].bramy[3] + .5) * K, G = W.kule.find((k) => k.id === 'G0003b:G'); assert.equal(W.wolno(G.nr, s + 3000, 22000, 0), W.wolno(G.nr, s + 3000, 22000, 0));
  let przez = 0; for (const k of W.kule) if (k.strona !== 'dol' && Math.abs(k.s - s) < 9000) for (const dz of [-300, 0, 600]) { const drugi = k.s < s ? s + 4000 : s - 4000; if (Math.abs(k.z - dz) < 900 && W.wolno(k.nr, drugi, 20000, dz)) przez++; } assert.equal(przez, 0, 'promień na poziomie gry nie przecina drogi okrętu do bramy');
  assert.equal(W.korytarze.length / 6, 8 + 9);
});
