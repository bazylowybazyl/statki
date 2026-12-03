// Gęstość miasta (plan src/game/cityPlan/ + układ osiedli dema/budynki-miasta/uklad.js): bilans ziemi z rastra 10 m
// liczony z planu i układu — bez warstwy gruntu i bez modeli GLB. Teren budowlany = obrys miasta bez dróg, wody, pól
// celów, placu, nazwanych parków i płyty kosmodromu. Pilnuje: (1) każde oczko „zabudowa” i każda działka budowli
// szczególnej (poza węzłem, kosmodromem, placem i parkiem) ma klocek; (2) pokrycie terenu budowlanego płytami
// klocków i bryłami w strefach — w trybie domyślnym strony złożonej `dema/miasto-razem.html`: budowle łączone `lz`
// z kupionego generatora (spis: tests/helpers/lzSpis.json) i wieże `ccg` w klinach; udziały budynku i podium
// z tests/helpers/pokrycieKlockow.json (klocki własnego generatora — zestaw neon); (3) pustej ziemi w pasach
// szerszych niż 30 m jest mało.
// Liczby referencyjne i mapa: `node scripts/miasto/bilans-miasta.mjs` (raster z warstwy gruntu i masek modeli).
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { planMiasta, STREFY, UZYCIA } from '../src/game/cityPlan/planMiasta.js';
import { oczkoW, srodekOczkaW, prostokatDzialki } from '../src/game/cityPlan/zapytaniaPlanu.js';
import { promienObrysuZ } from '../src/game/cityPlan/siatkaMiasta.js';
import { ukladMiasta } from '../dema/budynki-miasta/uklad.js';

const SIEGE = new URL('../src/3d/planetGen/planetGenSiege.js', import.meta.url);
const NAGRANIE = new URL('./helpers/cityPlanCele.json', import.meta.url);
const cityTargets = process.env.CITYPLAN_CELE !== 'nagrane' && existsSync(SIEGE) ? (await import(SIEGE.href)).cityTargets : null;
const LICZBY = { Infinity: Infinity, '-Infinity': -Infinity, NaN: NaN, '-0': -0 };
const NAGRANE = cityTargets ? null : JSON.parse(readFileSync(NAGRANIE, 'utf8'), (k, v) => (typeof v === 'string' && Object.hasOwn(LICZBY, v) ? LICZBY[v] : v));
const TABELA = JSON.parse(readFileSync(new URL('./helpers/pokrycieKlockow.json', import.meta.url), 'utf8')).tabela;
const SPIS_LZ = JSON.parse(readFileSync(new URL('./helpers/lzSpis.json', import.meta.url), 'utf8')).modele;
const ZESTAW = 'neon';

// te same nazwy i rekordy co w tests/cityPlan.test.mjs (nagranie celów)
const PRZYPADKI = [
  { nazwa: 'neon stolica z morzem i rzeką', rek: { radiusKm: 9, sea: [0.8, -0.6], rot: 0.35, seed: 417.3, style: 'neon', capital: true, kind: 'ujscie' } },
  { nazwa: 'monument stolica z morzem', rek: { radiusKm: 10, sea: [-0.2, 0.98], rot: 1.1, seed: 88.25, style: 'monument', capital: true, kind: 'wybrzeze' } },
  { nazwa: 'neon miasto 6 km', rek: { radiusKm: 6, sea: [0.3, 0.95], rot: 0.9, seed: 712.6, style: 'neon', capital: false, kind: 'ujscie' } }
];
const celeDla = (p) => (cityTargets ? cityTargets([{ dir: [0, 0, 1], ...p.rek }], 6000) : structuredClone(NAGRANE[p.nazwa]));

/**
 * Progi (pokrycie terenu budowlanego, tryb `lz`): płyty klocków i bryły (budynek + podium). Strefy mieszane
 * (przemysł, port, energetyka) — bez progu. Pas pustej ziemi > 30 m: środki pasów najwyżej `pusteMaks` terenu
 * budowlanego bez pasa 150 m przy obrysie (kliny przy drogach ukośnych, rzece i polach celów, na które nie wchodzi
 * ani kwartał 224 × 154 m, ani wieża w klinie).
 * Stan 2026-12-03 (trzy miasta): płyty — śródmieście 79–84%, osiedla 79–81%, obrzeża 76–79%, centrum 65–74%;
 * bryły — 40–43% w strefach, centrum 35–39%. Sufit brył wyznacza model: kwartał `lz` ma 52% płyty pod budynkiem
 * (podwórko), megabudynek 2 × 2 — 36%; cel zlecenia (bryły 65 / 50 / 35%) wymaga gęstszych budowli łączonych
 * (lista dla sesji budynków). Progi pilnują, żeby nie spadło.
 */
const PROGI = {
  plyty: { centrum: 0.6, srodmiescie: 0.75, osiedla: 0.75, obrzeza: 0.7 },
  bryly: { centrum: 0.3, srodmiescie: 0.37, osiedla: 0.36, obrzeza: 0.35 },
  pusteMaks: 0.06
};
const KROK = 10;
// (ccg — średni prostokąt wieży z pomiaru modeli, nie gniazdo klinu)
const RZUT = { kwartal: [224, 154], zespol: [470, 336], kompleks: [720, 516], arkologia: [438, 438], wieza: [124, 124], nabrzeze: [140, 300], ccg: [72, 54] };
const udzial = (p) => {
  let t;
  if (p.rodzaj === 'lz') t = (p.lz === 'megabudynek' ? TABELA[`lz-megabudynek-${p.oczka[0]}x${p.oczka[1]}`] : TABELA[`lz-${p.lz}`])?.lz;
  else if (p.rodzaj === 'ccg') t = TABELA.ccg?.ccg;
  else t = TABELA[p.rodzaj]?.[ZESTAW];
  return t ? (t.budynek || 0) + (t.podium || 0) : 0.5;
};

function bilans(P) {
  const rek = { dir: [0, 0, 1], ...P.rek };
  const plan = planMiasta(rek, celeDla(P));
  const u = ukladMiasta(rek, celeDla(P), { plan, lz: { modele: SPIS_LZ } });
  const Z = plan.R * 1.05, N = Math.ceil((2 * Z) / KROK);
  const x0 = -Z, y0 = -Z;
  const PUSTO = 0, DROGA = 1, WODA = 2, POZA_BUD = 3, PLYTA = 4;
  const kl = new Uint8Array(N * N), bryla = new Float32Array(N * N);
  const kom = (x, y) => { const ix = Math.floor((x - x0) / KROK), iy = Math.floor((y - y0) / KROK); return ix < 0 || iy < 0 || ix >= N || iy >= N ? -1 : iy * N + ix; };
  // wypełnienie: komórki, których środek spełnia warunek w prostokącie zasięgu
  const wypelnij = (xa, ya, xb, yb, war, kod, b = 0) => {
    for (let iy = Math.max(0, Math.floor((ya - y0) / KROK)); iy <= Math.min(N - 1, Math.floor((yb - y0) / KROK)); iy++) {
      const y = y0 + (iy + 0.5) * KROK;
      for (let ix = Math.max(0, Math.floor((xa - x0) / KROK)); ix <= Math.min(N - 1, Math.floor((xb - x0) / KROK)); ix++) {
        const x = x0 + (ix + 0.5) * KROK;
        if (war(x, y)) { kl[iy * N + ix] = kod; bryla[iy * N + ix] = b; }
      }
    }
  };
  // klocki: prostokąty płyt (obrót z pozycji)
  for (const p of u.pozycje) {
    const [dl, gl] = (p.rodzaj === 'lz' && p.rzut) || RZUT[p.rodzaj] || [100, 100];
    const c = Math.cos(p.obrot), s = Math.sin(p.obrot), r = 0.5 * Math.hypot(dl, gl);
    wypelnij(p.x - r, p.y - r, p.x + r, p.y + r, (x, y) => {
      const lx = (x - p.x) * c + (y - p.y) * s, ly = -(x - p.x) * s + (y - p.y) * c;
      return Math.abs(lx) <= dl / 2 && Math.abs(ly) <= gl / 2;
    }, PLYTA, udzial(p));
  }
  // drogi (pas drogi; autostrada — utwardzony pas pod estakadą)
  const odlOdc = (px, py, ax, ay, bx, by) => {
    const dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy || 1;
    const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / L2));
    return Math.hypot(px - ax - dx * t, py - ay - dy * t);
  };
  const { wezly, krawedzie } = plan.drogi;
  for (const e of krawedzie) {
    if (e.teren) continue;
    const A = wezly[e.a], B = wezly[e.b], pol = e.klasa === 'autostrada' ? 25 : e.szer / 2;
    wypelnij(Math.min(A.x, B.x) - pol, Math.min(A.y, B.y) - pol, Math.max(A.x, B.x) + pol, Math.max(A.y, B.y) + pol, (x, y) => odlOdc(x, y, A.x, A.y, B.x, B.y) < pol, DROGA);
  }
  // woda: rzeka i morze za brzegiem
  if (plan.rzeka) {
    const R = plan.rzeka;
    for (let k = 1; k < R.punkty.length; k++) {
      const [ax, ay] = R.punkty[k - 1], [bx, by] = R.punkty[k], pol = R.szer / 2;
      wypelnij(Math.min(ax, bx) - pol, Math.min(ay, by) - pol, Math.max(ax, bx) + pol, Math.max(ay, by) + pol, (x, y) => odlOdc(x, y, ax, ay, bx, by) < pol, WODA);
    }
  }
  if (plan.brzeg.morze) { const [sx, sy] = plan.brzeg.s, d = plan.brzeg.d; wypelnij(-Z, -Z, Z, Z, (x, y) => x * sx + y * sy > d, WODA); }
  // poza terenem budowlanym: pola celów, plac, parki, kosmodrom
  for (const c of plan.cele) wypelnij(c.x - c.r, c.y - c.r, c.x + c.r, c.y + c.r, (x, y) => Math.hypot(x - c.x, y - c.y) < c.r, POZA_BUD);
  const pl = plan.plac;
  wypelnij(pl.x - pl.rDrogi, pl.y - pl.rDrogi, pl.x + pl.rDrogi, pl.y + pl.rDrogi, (x, y) => Math.hypot(x - pl.x, y - pl.y) < pl.r, POZA_BUD);
  const [ux, uy] = plan.siatka.u, [vx, vy] = plan.siatka.v;
  for (const d of plan.dzialki) {
    if (d.rodzaj !== 'park' && d.rodzaj !== 'kosmodrom') continue;
    const [u0, u1, v0, v1] = prostokatDzialki(plan, d, false);
    const r = Math.hypot(u1 - u0, v1 - v0);
    wypelnij(d.x - r, d.y - r, d.x + r, d.y + r, (x, y) => { const a = x * ux + y * uy, b = x * vx + y * vy; return a > u0 && a < u1 && b > v0 && b < v1; }, POZA_BUD);
  }
  // strefy i obrys
  const { N: NR, W: WR, strefa, uzycie, dzialka } = plan.oczka;
  const s = { teren: {}, plyty: {}, bryly: {} };
  const pusto = new Uint8Array(N * N), skraj = new Uint8Array(N * N);
  let teren = 0;
  for (let iy = 0; iy < N; iy++) for (let ix = 0; ix < N; ix++) {
    const x = x0 + (ix + 0.5) * KROK, y = y0 + (iy + 0.5) * KROK, k = iy * N + ix;
    const rO = promienObrysuZ(plan.obrys, x, y), rr = Math.hypot(x, y);
    if (rr > rO) continue;
    if (rr > rO - 150) skraj[k] = 1;
    const c = kl[k];
    if (c === DROGA || c === WODA || c === POZA_BUD) continue;
    const { i, j } = oczkoW(plan, x, y);
    const z = i < -NR || i > NR || j < -NR || j > NR ? 'poza' : STREFY[strefa[(i + NR) * WR + (j + NR)]];
    s.teren[z] = (s.teren[z] || 0) + 1;
    teren++;
    if (c === PLYTA) { s.plyty[z] = (s.plyty[z] || 0) + 1; s.bryly[z] = (s.bryly[z] || 0) + bryla[k]; } else pusto[k] = 1;
  }
  // pasy pustej ziemi: transformata odległości (3-4) — środki pasów szerszych niż 30 m
  const d = new Float32Array(N * N);
  for (let k = 0; k < d.length; k++) d[k] = pusto[k] ? 1e9 : 0;
  for (let iy = 0; iy < N; iy++) for (let ix = 0; ix < N; ix++) {
    const k = iy * N + ix; if (!d[k]) continue;
    let v = d[k];
    if (ix > 0) v = Math.min(v, d[k - 1] + 1);
    if (iy > 0) { v = Math.min(v, d[k - N] + 1); if (ix > 0) v = Math.min(v, d[k - N - 1] + 1.4142); if (ix < N - 1) v = Math.min(v, d[k - N + 1] + 1.4142); }
    d[k] = v;
  }
  let srodki = 0;
  for (let iy = N - 1; iy >= 0; iy--) for (let ix = N - 1; ix >= 0; ix--) {
    const k = iy * N + ix; if (!d[k]) continue;
    let v = d[k];
    if (ix < N - 1) v = Math.min(v, d[k + 1] + 1);
    if (iy < N - 1) { v = Math.min(v, d[k + N] + 1); if (ix < N - 1) v = Math.min(v, d[k + N + 1] + 1.4142); if (ix > 0) v = Math.min(v, d[k + N - 1] + 1.4142); }
    d[k] = v;
    // (bez skraju miasta: pas 150 m przy obrysie — brzeg zabudowy schodkuje po oczkach, za obrysem są pola)
    if (v * KROK > 15 && !skraj[k]) srodki++;
  }
  // oczka „zabudowa” i działki z zabudową zastępczą: środek oczka pod płytą klocka
  const bezKlocka = [];
  const POMIN = new Set(['wezel', 'kosmodrom', 'plac', 'park']);
  const ZAB = UZYCIA.indexOf('zabudowa'), DZ = UZYCIA.indexOf('dzialka');
  for (let i = -NR; i <= NR; i++) for (let j = -NR; j <= NR; j++) {
    const k = (i + NR) * WR + (j + NR);
    const zab = uzycie[k] === ZAB || (uzycie[k] === DZ && dzialka[k] >= 0 && !POMIN.has(plan.dzialki[dzialka[k]].rodzaj));
    if (!zab) continue;
    const [x, y] = srodekOczkaW(plan, i, j);
    const kk = kom(x, y);
    if (kk < 0 || kl[kk] !== PLYTA) bezKlocka.push(`${i},${j} (${UZYCIA[uzycie[k]]})`);
  }
  const pokrycie = (n) => Object.fromEntries(Object.keys(s.teren).map((z) => [z, (s[n][z] || 0) / s.teren[z]]));
  return { plyty: pokrycie('plyty'), bryly: pokrycie('bryly'), teren: s.teren, puste30: srodki / Math.max(1, teren), bezKlocka, u };
}

const procent = (o) => Object.entries(o).map(([z, v]) => `${z} ${(v * 100).toFixed(1)}%`).join(', ');
for (const P of PRZYPADKI) {
  test(`gęstość miasta (${P.nazwa}): każde oczko zabudowy ma klocek, pokrycie stref, bez pustych pasów > 30 m`, (t) => {
    const b = bilans(P);
    t.diagnostic(`płyty: ${procent(b.plyty)}`);
    t.diagnostic(`bryły (lz): ${procent(b.bryly)}`);
    t.diagnostic(`puste pasy > 30 m: ${(b.puste30 * 100).toFixed(2)}% terenu budowlanego`);
    assert.deepEqual(b.bezKlocka.slice(0, 10), [], `oczka bez klocka: ${b.bezKlocka.length}`);
    for (const [miara, progi] of [['plyty', PROGI.plyty], ['bryly', PROGI.bryly]]) {
      for (const [z, prog] of Object.entries(progi)) {
        if (!b.teren[z] || b.teren[z] * KROK * KROK < 0.5e6) continue;      // strefa mniejsza niż 0,5 km² — bez progu
        assert.ok(b[miara][z] >= prog, `${miara} ${z}: ${(b[miara][z] * 100).toFixed(1)}% < ${prog * 100}% (${procent(b[miara])})`);
      }
    }
    assert.ok(b.puste30 <= PROGI.pusteMaks, `puste pasy > 30 m: ${(b.puste30 * 100).toFixed(1)}% terenu budowlanego`);
  });
}
