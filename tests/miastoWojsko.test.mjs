// Miasto wojskowe na lądzie ringu: układ zgodny z rysunkiem przyjętym przez użytkownika, wolne drogi okrętów, powtarzalność z ziarna.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ALEJA, DOL_Z, GORA_Z, KOLO, OSIE, PLAC_R, TOR_Z, PORTAL_X, ULICA, ZAULEK, miastoWojsko, miejsceMiasta } from '../src/game/ringSzeroki/miastoWojsko.js';
import { KOMORKA, MODELE, zabudowaKwartalu } from '../src/game/ringSzeroki/miastoKwartal.js';
import { odObrysu, poleWielokata, wSrodku } from '../src/game/ringSzeroki/miastoGeometria.js';

const M = miastoWojsko(), gdzie = (x, z) => miejsceMiasta(M, x * 1000, z * 1000);
/** Najczęstszy rodzaj kwartału w prostokącie [km]. */
function rodzaje(x0, x1, z0, z1) { const n = {}; for (const k of M.kwartaly) if (k.blok !== 'skraj' && k.c[0] > x0 * 1000 && k.c[0] < x1 * 1000 && k.c[1] > z0 * 1000 && k.c[1] < z1 * 1000) n[k.rodzaj] = (n[k.rodzaj] ?? 0) + poleWielokata(k.p); return Object.entries(n).sort((a, b) => b[1] - a[1]).map((q) => q[0]); }

test('kolumny i rzędy jak na rysunku użytkownika', () => {
  for (const [z0, z1] of [[-41, -23], [-127, -109]]) { assert.equal(rodzaje(-56, -28, z0, z1)[0], 'magazyny'); const l = rodzaje(27, 56, z0, z1).slice(0, 4); assert.ok(l.includes('szkoly') && (l.includes('park') || l.includes('jezioro')), `szkoły i parki: ${l}`); }
  assert.equal(rodzaje(-20, 0, -40, -24)[0], 'biura'); assert.equal(rodzaje(12, 21, -40, -24)[0], 'sklepy');          // na górze biura z lewej, sklepy z prawej
  assert.equal(rodzaje(-20, -8, -126, -110)[0], 'sklepy'); assert.equal(rodzaje(0, 20, -126, -110)[0], 'biura');      // na dole odwrotnie
  assert.equal(rodzaje(-20, 20, -104, -46)[0], 'centrum'); for (const [z0, z1] of [[-70, -46], [-104, -80]]) assert.equal(rodzaje(27, 56, z0, z1)[0], 'mieszkania');
  assert.deepEqual(rodzaje(-56, -26, -105, -45).slice(0, 3).sort(), ['koszary', 'stocznia', 'zaklady']);
});

test('doki takie same na obu krawędziach, od lewej: przeładunek, okręty, dworzec', () => {
  for (const gora of [true, false]) {
    const p = M.pirsy.filter((q) => q.gora === gora), sr = (r) => { const l = p.filter((q) => q.rodzaj === r); assert.ok(l.length >= 6, `${r}: ${l.length}`); return l.reduce((s, q) => s + q.x, 0) / l.length; };
    assert.ok(sr('przeladunek') < sr('okrety') && sr('okrety') < sr('dworzec'));
    for (const a of p) for (const b of p) if (a !== b) assert.ok(Math.abs(a.x - b.x) > (a.sz + b.sz) / 2 + 900, 'między pirsami mieści się okręt');
  }
  assert.ok(M.pirsy.every((p) => p.gora ? p.z + p.dl / 2 <= GORA_Z : p.z - p.dl / 2 > -152000));
});

test('aleja, ulice i plac są wolne od zabudowy, a nad tunelem miasto jest ciągłe', () => {
  for (const d of M.drogi) for (let i = 0; i < d.p.length; i++) for (const b of [-.97, -.5, 0, .5, .97]) {
    const a = d.p[Math.max(0, i - 1)], c = d.p[Math.min(d.p.length - 1, i + 1)], l = Math.hypot(c[0] - a[0], c[1] - a[1]), x = d.p[i][0] - (c[1] - a[1]) / l * b * d.sz / 2, z = d.p[i][1] + (c[0] - a[0]) / l * b * d.sz / 2;
    if (Math.abs(x) > 53000) continue; const m = miejsceMiasta(M, x, z); assert.ok(m?.co !== 'kwartal', `${d.id}: kwartał ${m?.k?.id} w świetle drogi przy ${Math.round(x)}, ${Math.round(z)}`);
  }
  for (const k of M.kwartaly) for (const [x, z] of k.p) { assert.ok(Math.hypot(x, z - TOR_Z) > PLAC_R + 100, 'plac 4 km'); assert.ok(z < GORA_Z && z > DOL_Z); }
  // Szybka kolej idzie pod spodem: nad osią toru stoją kwartały lewej kolumny, a portale są za brzegiem miasta.
  let nad = 0; for (let x = -55; x < -25; x += .5) if (gdzie(x, -75)?.co === 'kwartal') nad++; assert.ok(nad > 45, `${nad} z 60`); assert.ok(M.kwartaly.every((k) => k.blok === 'skraj' || Math.abs(k.c[0]) < PORTAL_X - 1500));
});

test('kwartały się nie nakładają i dzieli je co najmniej zaułek', () => {
  const kr = new Map(), B = 3000; for (const k of M.kwartaly) for (const [x, z] of k.p) { const q = `${Math.floor(x / B)},${Math.floor(z / B)}`; if (!kr.has(q)) kr.set(q, new Set()); kr.get(q).add(k); }
  let naj = Infinity; for (const k of M.kwartaly) { if (k.blok === 'skraj') continue; for (const [x, z] of k.p) for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (const s of kr.get(`${Math.floor(x / B) + i},${Math.floor(z / B) + j}`) ?? []) if (s !== k && s.blok !== 'skraj') naj = Math.min(naj, -odObrysu(s.p, x, z)); }
  assert.ok(naj > ZAULEK - 12, `najwęższy zaułek ${naj.toFixed(0)} m`); assert.ok(ALEJA > 3000 && ULICA === 1000);
});

test('wysokość rośnie od doków ku centrum', () => {
  const sr = (f) => { const l = M.kwartaly.filter((k) => ['centrum', 'biura', 'sklepy', 'dowodztwo'].includes(k.rodzaj) && f(k.c)); return l.reduce((s, k) => s + k.tarasy, 0) / l.length; }, r = (c) => Math.hypot(c[0], c[1] - TOR_Z) / 1000;
  const a = sr((c) => r(c) < 10), b = sr((c) => r(c) > 12 && r(c) < 24), c = sr((q) => r(q) > 36); assert.ok(a > b + 2 && b > c + .5, `${a} ${b} ${c}`);
  const w = [...M.wieze].sort((p, q) => q.h - p.h)[0]; assert.equal(w.rodzaj, 'korona'); assert.ok(Math.hypot(w.x, w.z - TOR_Z) < KOLO.aleja1);
});

test('to samo ziarno daje to samo miasto i te same domy, inne ziarno inne', () => {
  const B = miastoWojsko(); assert.deepEqual(M, B); assert.notDeepEqual(M.kwartaly[5].p, miastoWojsko({ ziarno: 7 }).kwartaly[5].p);
  const k = M.kwartaly.find((q) => q.rodzaj === 'biura'); assert.deepEqual(zabudowaKwartalu(k), zabudowaKwartalu(k));
});

test('domy stoją w swoim kwartale, gęsto i bez nakładania', () => {
  for (const r of ['centrum', 'mieszkania', 'koszary', 'magazyny', 'stocznia', 'zaklady']) {
    const k = M.kwartaly.find((q) => q.rodzaj === r && q.blok !== 'skraj' && poleWielokata(q.p) > 5e6), Z = zabudowaKwartalu(k), n = Z.domy.length / 5; let pole = 0; assert.ok(n > 120, `${r}: ${n}`);
    const szczyt = Z.stopnie[Z.stopnie.length - 1], zaj = new Set(), c = Math.cos(Z.ulice.kat), s = Math.sin(Z.ulice.kat);
    for (let i = 0; i < Z.domy.length; i += 5) {
      const [m, x, z, h, kat] = Z.domy.subarray(i, i + 5), [, w, g] = MODELE[m]; assert.ok(wSrodku(k.p, x, z), `${r}: dom poza kwartałem`); if (h !== szczyt.h1) continue; pole += w * g;
      // Komórki 26 m pod domem na dachu kwartału są tylko jego.
      const u = (x - Z.ulice.x) * c + (z - Z.ulice.z) * s, v = (z - Z.ulice.z) * c - (x - Z.ulice.x) * s, ob = Math.abs(Math.cos(kat - Z.ulice.kat)) > .7, dl = ob ? g : w, sz = ob ? w : g;
      for (let a = Math.floor((u - dl / 2 + 7) / KOMORKA); a <= Math.floor((u + dl / 2 - 7) / KOMORKA); a++) for (let b = Math.floor((v - sz / 2 + 7) / KOMORKA); b <= Math.floor((v + sz / 2 - 7) / KOMORKA); b++) { const q = a * 4096 + b; assert.ok(!zaj.has(q), `${r}: dwa domy w jednej komórce`); zaj.add(q); }
    }
    assert.ok(pole / poleWielokata(szczyt.p) > .4, `${r}: zabudowa ${(pole / poleWielokata(szczyt.p) * 100).toFixed(0)}%`);
  }
});

test('co jest gdzie: zapytanie o miejsce', () => {
  assert.equal(gdzie(0, -75).co, 'plac'); assert.equal(gdzie(40, -75).co, 'ulica'); assert.equal(gdzie(OSIE.aleja(-60000) / 1000, -60).co, 'aleja'); assert.equal(gdzie(-40, OSIE.dokiG(-40000) / 1000).co, 'aleja'); assert.equal(gdzie(100, -60), null); assert.equal(gdzie(OSIE.towar(-60000) / 1000, -60).co, 'ulica');
});

test('moduły są czyste: bez three, strony i Math.random', () => {
  for (const p of ['miastoWojsko', 'miastoKwartal', 'miastoGeometria']) { const s = readFileSync(new URL(`../src/game/ringSzeroki/${p}.js`, import.meta.url), 'utf8').replace(/^\s*(\/\/|\*|\/\*).*$/gm, ''); assert.ok(!/Math\.random|\bwindow\b|\bdocument\b|from 'three/.test(s), p); }
});
