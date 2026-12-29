// Morze Palma Nova bez karty: raster gruntu wobec układu miasta, kafle bez dziur i w budżecie w całym przelocie, lustra i mur licem na zewnątrz,
// spadająca woda (tory, czas lotu, brak nieliczb), WGSL w limitach karty, obraz z procesora (dzień, noc, brzeg) i klatka bez pipeline'ów i śmieci.
import './helpers/bezKarty.mjs';
import { test } from 'node:test';
import { DLUGI } from './helpers/dlugie.mjs';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as T from 'three/webgpu';
import { atrapaGpu } from './helpers/atrapaGpu.mjs';
import { allocatedBytes, untilSteady } from './helpers/alokacje.mjs';
import { planOrbity21 } from '../src/game/ringStocznia/orbita21.js';
import { X0, utworzUkladB } from '../src/game/miastoB/uklad.js';
import { BOK, NAJWIECEJ_KAFLI, POD_PLYTA, czytajWarstwe, drzewoKafli, wyborKafli } from '../src/game/miastoB/morzeDane.js';
import { utworzRameB } from '../src/3d/miastoB/ramaB.js';
import { daneMorza, wczytajLagune } from '../src/3d/miastoB/laguna.js';
import { RODZAJ_STALY, siatkaStala } from '../src/3d/miastoB/grunt.js';
import { KAFEL_ZIELENI, MIESZANKI, kafleZieleni, rozrzutKafla, zajeteMiejsca } from '../src/3d/miastoB/drzewaMorza.js';
import { RODZAJ_WODY, czasSpadania, siatkaWody } from '../src/3d/miastoB/wodospady.js';
import { rozpakuj } from '../src/gra/miastoB/stanMiasta.js';
import { WARIANT_INSTANCJI } from '../src/3d/rozgrzewka.js';

globalThis.self ??= globalThis;
globalThis.fetch = async (u) => { try { return new Response(readFileSync(u)); } catch { return new Response('', { status: 404 }); } };
const plik = (n) => readFileSync(new URL('../assets/terra-nova/miasto-b/' + n, import.meta.url)), J = (n) => JSON.parse(plik(n));
const HALA = { dlugosc: 1, gruboscBramy: 1, odRingu: 0, polowaObrysu: 1 }, PLANETY = { 'Planeta 21': 5675000, Ziemia: 6371000 }, dane = J('uklad.json'), mapy = await rozpakuj(plik('uklad-mapy.bin')), osiedla = J('osiedla.json');
const uklad = (R) => { const p = planOrbity21({ x: 3e6, y: -2e6, R }, { x: 6.2e7, y: 2.6e7 }, HALA); return utworzUkladB({ orbita: p.orbita, dane, mapy, osiedla, srodekRingu: p.srodek, poczatek: p.srodek }); };
const U = uklad(PLANETY['Planeta 21']), { D } = await daneMorza(), M0 = { ...D.mapy, grunt: D.mapy.grunt.slice() }, W = utworzRameB(U);
W.slonce.value.set(-.55, .36, .755); const O = await wczytajLagune({ uklad: U, W }), S = D.opis.stale, M = D.mapy;
const kadr = (x, g = -2160, h = 1619, przod = [.93, 0, -.37]) => { const p = U.rama(x, g, h, {}); return [{ x: p.x, y: p.y, z: p.z, px: x, g, h }, { przod, fov: 50, aspect: 16 / 9, wiersze: 1080, gotowe: true, noc: 0 }]; };

test('raster 12 m zgadza się z układem miasta: linia brzegu i wysokość gruntu', () => {
  let ziarno = 5, najB = 0, najH = 0, n = 0; const los = () => { ziarno = (ziarno * 16807) % 2147483647; return ziarno / 2147483647; };
  for (let i = 0; i < 4000; i++) {
    const x = -200 + 37000 * los(), g = 10 + 10900 * los(), q = Math.hypot(x - S.palma[0], g - S.palma[1]); if (U.promienZapadu(x, g) < 1.03 || q < 3400 || Math.hypot(x - S.lej[0], g - S.lej[1]) < 900) continue;
    const L = czytajWarstwe(M, M.brzeg, x, g) * .1, H = czytajWarstwe(M0, M0.grunt, x, g) * .1; if (Math.abs(L) < 300) { najB = Math.max(najB, Math.abs(L - U.woda.brzeg(x, g))); n++; } if (L > 60) najH = Math.max(najH, Math.min(60, Math.abs(H - U.grunt(x, g)))); if (L < -16) assert.ok(Math.abs(H - 14) < .06, `woda ma jedno lustro: ${H} w ${x | 0}, ${g | 0}`);
  }
  assert.ok(n > 300 && najB < 9, `brzeg różni się o ${najB} m`); assert.ok(najH < 45, `grunt różni się o ${najH} m`);      // układ ma oczko 20 m, a podłogi 4 m zagłębienia
});

test('granica z dawnym miastem: grunt schodzi skarpą pod płytę i nigdzie nie kończy się ścianą, na obu planetach', () => {
  for (const R of Object.values(PLANETY)) {
    const u = R === PLANETY['Planeta 21'] ? U : uklad(R); let brzeg = 0; for (let g = 60; g < 8600; g += 240) { let x = 3000; while (x > -5000 && u.granica.odleglosc(x, g) < 0) x -= 12; if (x > -1400) brzeg++; } assert.ok(brzeg > 20, `granica zachodnia widoczna w ${brzeg} wierszach`);
  }
  for (let g = 100; g < 8600; g += 180) for (const [x0, kr] of [[3000, -6], [34000, 6]]) { let x = x0; while (x > -1450 && x < 38600 && U.granica.odleglosc(x, g) < 0) x += kr; if (x <= -1450 || x >= 38600) continue; const h = czytajWarstwe(M, M.grunt, x + kr * 4, g) * .1; assert.ok(h < 1, `za granicą (${x | 0}, ${g}) grunt jest na ${h} m`); }
});

test('kafle: każde miejsce miasta ma dokładnie jeden kafel, szpary zakrywa fartuch, budżet trzyma cały przelot', () => {
  const poziomy = drzewoKafli(M), K = wyborKafli(M, poziomy, { X0, r: U.r }); let naj = 0;
  for (let x = -4000; x < 37000; x += 700) for (const [g, h] of [[-2160, 1619], [-2160, 700], [1500, 500], [6000, 2500]]) for (const p of [[.93, 0, -.37], [.6, -.75, -.28], [-.93, .1, -.37]]) { const [oko, w] = kadr(x, g, h, p), n = K.wybierz(oko, w.przod, 1158, w.aspect, w.wiersze); naj = Math.max(naj, n); assert.ok(n <= NAJWIECEJ_KAFLI); assert.ok(K.stan.uciete < 4.5, `x ${x}, g ${g}: błąd ${K.stan.uciete} px`); }
  assert.ok(naj > 60, String(naj));
  // widok bez odsiewu: szeroki kąt z wysoka; pokrycie liczone w oczkach najdrobniejszego poziomu
  const n = K.wybierz({ x: 0, y: -7000, z: 9000 }, [0, 0, -1], 260, 30, 1080), pokrycie = new Uint8Array(Math.ceil(M.nx / BOK) * 32), kx = Math.ceil((M.nx - 1) / BOK), H = (i, j) => M.grunt[Math.min(M.ny - 1, j) * M.nx + Math.min(M.nx - 1, i)] * .1;
  for (let k = 0; k < n; k++) { const [i, j, s] = K.dane.subarray(k * 4, k * 4 + 3); for (let b = 0; b < s; b++) for (let a = 0; a < s; a++) { const x = i / BOK + a, y = j / BOK + b; if (x < kx && y < 32) pokrycie[y * kx + x]++; } }
  for (let y = 0; y < 32; y++) for (let x = 0; x < kx; x++) { const c = pokrycie[y * kx + x], P = poziomy[0], w = y * P.kx + x; assert.ok(c <= 1, `kafel ${x}, ${y} narysowany ${c} razy`); if (!c) assert.ok(P.hi[w] < POD_PLYTA + 40, `dziura w ${x}, ${y}: ${P.hi[w]} m`); }
  // styk poziomów: krawędź grubszego kafla odchyla się od rastra najwyżej o tyle, ile sięga fartuch któregoś z sąsiadów
  let zle = 0, sprawdzone = 0; for (let k = 0; k < n; k++) { const [i, j, s, f] = K.dane.subarray(k * 4, k * 4 + 4); if (s < 2) continue; for (let a = 0; a < BOK; a++) for (let t = 1; t < s; t++) { const x = i + a * s, z = H(x, j) + (H(x + s, j) - H(x, j)) * t / s; sprawdzone++; if (Math.abs(H(x + t, j) - z) > f + 3) zle++; } } assert.ok(sprawdzone > 1000 && zle < sprawdzone * .004, `${zle} z ${sprawdzone} miejsc styku bez zapasu`);
});

test('rzeczy stałe: osiem luster palmy, czarna woda dna i mur, licem na zewnątrz i bez zdegenerowanych trójkątów', () => {
  const Q = siatkaStala(D, U), pole = {}, wys = new Set(); let odwrotnie = 0, zle = 0;
  for (let t = 0; t < Q.P.length; t += 12) {
    const v = [0, 4, 8].map((o) => [Q.P[t + o], -2160 - Q.P[t + o + 1], Q.P[t + o + 2]]), r = Q.P[t + 3], e = v[1].map((q, i) => q - v[0][i]), f = v[2].map((q, i) => q - v[0][i]), n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]], N = Q.N.subarray(t / 4 * 3, t / 4 * 3 + 3), s = Math.hypot(...n) / 2;
    if (n[0] * N[0] + n[1] * N[1] + n[2] * N[2] <= 0) odwrotnie++; if (!(s > .05)) zle++; pole[r] = (pole[r] ?? 0) + s; if (r === RODZAJ_STALY.lustro) wys.add(Math.round(v[0][2]));
  }
  assert.equal(odwrotnie, 0); assert.equal(zle, 0); assert.deepEqual([...wys].sort((a, b) => a - b), Array.from({ length: 8 }, (_, k) => S.woda + S.dh * (k + 1))); assert.ok(pole[1] > 6.3e6 && pole[1] < 6.8e6, `lustra ${pole[1]}`); assert.ok(pole[2] > 4e6 && pole[3] > 3e5); assert.ok(Q.trojkaty < 45000, String(Q.trojkaty));
});

test('spadająca woda: tory z projektu, przyspieszenie z hamowaniem powietrza, same liczby, budżet', () => {
  const t = czasSpadania([[0, 0, 5700], [0, 0, 0]], 118, 6); assert.ok(t[1] > 48 && t[1] < 62, `Welon leci ${t[1]} s`); const k = czasSpadania([[0, 0, 80], [0, 0, 60], [0, 0, 0]], 1e9, 3); assert.ok(Math.abs(k[2] - 3.75) < .15, `swobodny spadek 80 m: ${k[2]} s`);
  const q = siatkaWody(D, U), n = q.A.length / 4; for (const a of [q.A, q.B, q.N]) assert.ok(a.every(Number.isFinite)); assert.ok(q.ix.length / 3 < 80000 && q.ix.every((i) => i < n), String(q.ix.length / 3));
  const rodzaje = new Set(), zakres = {}; for (let i = 0; i < n; i++) { const r = Math.floor(q.B[i * 4 + 3]); rodzaje.add(r); const z = zakres[r] ??= [1e9, -1e9]; z[0] = Math.min(z[0], q.A[i * 4 + 2]); z[1] = Math.max(z[1], q.A[i * 4 + 2]); if (r < 5) assert.ok(Math.abs(Math.hypot(q.N[i * 4], q.N[i * 4 + 1], q.N[i * 4 + 2]) - 1) < 1e-3, `normalna ${i}`); }
  assert.equal(rodzaje.size, 8); assert.ok(zakres[RODZAJ_WODY.welon][1] > 7000 && zakres[RODZAJ_WODY.welon][0] < 1500 && zakres[RODZAJ_WODY.kurtyna][0] < -2100, JSON.stringify(zakres));
});

test('drzewa: stały rozrzut, żadne nie stoi na podłodze świetlnej ani w wodzie, nad laguną mieszczą się w budżecie zieleni', async () => {
  const R = rozrzutKafla(); assert.deepEqual(R, rozrzutKafla()); assert.equal(R.length, KAFEL_ZIELENI.drzew * 4); assert.ok(R.every((v) => v >= 0 && v < 1)); for (const l of Object.values(MIESZANKI)) for (const [g, w, h] of l) assert.ok(g >= 0 && g < 16 && w > 0 && h > 3 && h < 25);
  const z = await zajeteMiejsca(D, U), K = kafleZieleni(D); let zle = 0, n = 0;
  for (const p of D.podlogi) { if (p.woda || p.id === 'zagiel' || p.id === 'przystan') continue; for (let t = 0; t < p.T.length; t += 3) { let x = 0, g = 0; for (let k = 0; k < 3; k++) { x += p.V[p.T[t + k] * 4] / 3; g += p.V[p.T[t + k] * 4 + 1] / 3; } n++; if (!z[Math.round((g - M.g0) / M.krok) * M.nx + Math.round((x - M.x0) / M.krok)]) zle++; } } assert.ok(n > 5000 && zle === 0, `${zle} z ${n} trójkątów podłóg bez zakazu`);
  let zajete = 0; for (const v of z) zajete += v; assert.ok(zajete > 25000 && zajete < z.length * .06, String(zajete)); let kafli = 0; for (const v of K.w) kafli += v; assert.ok(kafli > K.w.length * .25 && kafli < K.w.length * .8, `${kafli} z ${K.w.length}`);
  let naj = 0, brak = 0; for (let x = 1000; x < 35000; x += 900) for (const [g, h] of [[600, 300], [4500, 700], [8600, 1500]]) for (const p of [[.93, 0, -.37], [0, -.93, -.37]]) { const [oko, w] = kadr(x, g, Math.max(h, U.grunt(x, g) + 200), p); O.klatka(oko, 3, w); naj = Math.max(naj, O.stan.drzewa); brak += O.stan.drzewa / (KAFEL_ZIELENI.drzew * 4) >= KAFEL_ZIELENI.najwiecej ? 1 : 0; } assert.ok(naj > 40000 && naj <= 400000, `drzewa ${naj}`); assert.equal(brak, 0, 'kadr z uciętą listą kafli');
});

// ── Karta na niby ──
const A = atrapaGpu(), renderer = new T.WebGPURenderer({ canvas: A.kanwa, device: A.device, context: A.kontekst }); await renderer.init(); renderer.highPrecision = true;
const potoki = []; for (const k of ['createRenderPipeline', 'createRenderPipelineAsync']) { const f = A.device[k]; A.device[k] = (d) => { potoki.push(d.label); return f(d); }; }

test('materiały: osiem grafów, limity karty, bez planu dawnego miasta i bez zmiennych czytanych przed przypisaniem', () => {
  const mat = new Set(O.siatki.map((m) => m.material)); assert.equal(O.siatki.length, 8); assert.equal(mat.size, 8);
  for (const m of O.siatki) {
    const b = renderer.backend.createNodeBuilder(m, renderer); b.scene = new T.Scene(); b.camera = new T.PerspectiveCamera(); b.material = m.material; b.context.material = m.material; b.build(); const n = m.material.name; assert.ok(m.name.startsWith('RingStocznia:B:morze:'), m.name);
    for (const kod of [b.vertexShader, b.fragmentShader]) {
      assert.ok(!/ring21Gi|latarnie21|mapaMiasta/.test(kod), n + ': plan miasta'); assert.ok(!/\bNaN\b|\bInfinity\b|undefined/.test(kod), n); assert.ok((kod.match(/var<uniform>/g) || []).length <= 12, n + ': bufory uniformów'); assert.ok((kod.match(/: texture_\w+</g) || []).length <= 16, n + ': tekstury'); assert.ok((kod.match(/var<storage/g) || []).length <= 8, n);
      const cialo = kod.slice(kod.indexOf('// flow')), zapis = new Map(); for (const q of cialo.matchAll(/\b(nodeVar\d+)\b(\s*=[^=])?/g)) if (!zapis.has(q[1])) { zapis.set(q[1], 1); assert.ok(q[2], `${n}: ${q[1]} czytana przed przypisaniem`); }
    }
    assert.ok(b.getAttributesArray().length <= 8, n);
  }
});

test('obraz z procesora: prawdziwe barwy brzegu, toni, dżungli i Welonu; noc ciemniejsza, płycizny świecą; ani jednej nieliczby', DLUGI, async () => {
  const { utworzRysownik } = await import('../scripts/miasto-b/rysownik.mjs'), { cienCialUniforms: C } = await import('../src/3d/slonce/cienCial.js'), R = await utworzRysownik(), g = new T.Group(); g.add(...O.siatki.filter((m) => !m.name.endsWith('drzewa')));      // obrazków drzew w Node nie ma
  C.wlaczony.value = 1; C.cialo[0].value.set(0, -5.67e6, 0, 5675000); C.zasieg[0].value.set(1e9, 2e9); C.poswiata.value.set(0, -6.02e6, 0, 5675000);
  const rysuj = async (x, gg, h, cel, noc) => { const p = U.rama(x, gg, h, {}), q = U.rama(...cel, {}), cam = new T.PerspectiveCamera(50, 16 / 9, 10, 4e5); cam.up.set(0, 0, 1); cam.position.set(p.x, p.y, p.z); cam.lookAt(q.x, q.y, q.z); cam.updateMatrixWorld(true); const d = new T.Vector3(q.x - p.x, q.y - p.y, q.z - p.z).normalize(); W.obrot.value.set(1, 0); W.oko.value.copy(cam.position); W.noc.value = noc; W.czas.value = 7; C.slonce.value.set(...(noc ? [0, -6e7, 0] : [-5e7, 3e7, 0]), 2e5); O.klatka({ x: p.x, y: p.y, z: p.z }, 7, { przod: d.toArray(), fov: 50, aspect: 16 / 9, wiersze: 1080, gotowe: true, noc }); return R.rysuj({ siatki: [], grupa: g, kamera: cam, szer: 96, wys: 54, watki: 3 }); };
  const srednia = (o, f) => { const s = [0, 0, 0]; let n = 0; for (let y = 0; y < o.H; y++) for (let x = 0; x < o.W; x++) if (f(x / o.W, y / o.H)) { n++; for (let k = 0; k < 3; k++) s[k] += o.rgb[(y * o.W + x) * 3 + k]; } return s.map((v) => v / n); };
  // z góry na środek kadru: plaża kanałowa, turkus przy brzegu, granat Redy, dżungla
  const miejsce = async (x, gg, noc = 0) => { const z = Math.max(14, U.grunt(x, gg)), o = await rysuj(x, gg - 60, z + 246, [x, gg, z], noc); assert.equal(o.stat.nieliczby, 0, `${x}, ${gg}`); return srednia(o, (u, v) => Math.abs(u - .5) < .12 && Math.abs(v - .5) < .12); }, plaza = await miejsce(16600, 150), plytko = await miejsce(2000, -335), gleboko = await miejsce(1500, 2700), las = await miejsce(9000, 9300), noc = await miejsce(2000, -335, 1), nocG = await miejsce(1500, 2700, 1);
  assert.ok(plaza[0] > .35 && plaza[0] > plaza[2], 'piasek ' + plaza); assert.ok(plytko[1] > plytko[0] * 2 && plytko[1] > .2 && plytko[2] > .2, 'turkus ' + plytko); assert.ok(gleboko[2] > gleboko[1] && gleboko[2] < .32 && gleboko[0] < .06, 'głębia ' + gleboko); assert.ok(las[1] > las[0] && las[1] > las[2] * 1.5 && las[1] < .16, 'dżungla ' + las);
  assert.ok(noc[1] < plytko[1] && noc[1] > nocG[1] * 2.5 && nocG[2] < .08, `noc: płycizna ${noc}, głębia ${nocG}`);
  const w = await rysuj(12800, 5200, 2200, [18776, 10380, 4300], 0), kol = srednia(w, (u, v) => Math.abs(u - .5) < .01 && v > .3 && v < .6); assert.equal(w.stat.nieliczby, 0); assert.ok(Math.min(...kol) > .3 && Math.max(...kol) < 1.2, 'Welon ' + kol); g.clear();
});

test('każda siatka ma dość wierzchołków: bez indeksu three rysuje najwyżej tyle, ile ma „position” (tak ginęły w grze drzewa gruntu)', () => {
  for (const m of O.siatki) { const g = m.geometry, ile = g.drawRange.count; if (!g.index && Number.isFinite(ile)) assert.ok(g.attributes.position.count >= ile, `${m.name}: ${g.attributes.position.count} wierzchołków, a rysunek chce ${ile}`); }
  const las = O.siatki.find((m) => /drzewa/.test(m.name)); assert.equal(las.geometry.attributes.position.count, 306 * 12);
});

test('rysunek na atrapie: po rozgrzewce żaden kadr nie tworzy pipeline’u; klatka bez śmieci; poza gotowością nic nie widać', async () => {
  const scena = new T.Scene(), grupa = new T.Group(), kam = new T.PerspectiveCamera(50, 16 / 9, 30, 1e6); grupa.add(...O.siatki); scena.add(grupa); for (const m of O.siatki) { m.visible = true; WARIANT_INSTANCJI.apply(m); for (const [n, a] of Object.entries(m.geometry.attributes)) assert.notEqual((a.data ?? a).usage, T.DynamicDrawUsage, m.name + ' ' + n); }
  kam.position.set(0, 0, 1200); kam.updateMatrixWorld(true); renderer.render(scena, kam); const po = potoki.length; assert.ok(po > 0); let naj = 0, rys = 0, las = 0;
  for (let x = -3000; x < 36000; x += 3000) for (const p of [[.93, 0, -.37], [.4, -.88, -.25]]) { const [oko, w] = kadr(x, -2160, 1619, p); O.klatka(oko, x / 500 + 10, w); kam.position.set(oko.x, oko.y, oko.z); kam.lookAt(oko.x + p[0], oko.y + p[1], oko.z + p[2]); kam.updateMatrixWorld(true); renderer.render(scena, kam); naj = Math.max(naj, O.stan.trojkaty - O.stan.drzewa); las = Math.max(las, O.stan.drzewa); rys = Math.max(rys, O.stan.rysunki); }
  assert.equal(potoki.length, po, 'pipeline w biegu'); assert.deepEqual(A.zle, []); assert.ok(naj < 460000, `trójkąty ${naj}`); assert.ok(rys <= 5, `rysunki ${rys}`); assert.ok(las < 125000, `drzewa z kanału: ${las}`);      // z ogrodami nabrzeża (zasięg 4,2 km); sama dżungla mieściła się w 60 tys.
  const [oko, w] = kadr(6000); let x = 0; const klatka = () => { oko.x += Math.sin(x++); O.klatka(oko, x / 60, w); }; for (let i = 0; i < 400; i++) klatka(); const bajty = await untilSteady(() => allocatedBytes(klatka, 200) / 200, (b) => b < 900, { warm: () => { for (let i = 0; i < 300; i++) klatka(); } }); assert.ok(bajty < 900, `${bajty | 0} B na klatkę`);
  w.gotowe = false; O.klatka(oko, 1, w); assert.ok(O.siatki.every((m) => !m.visible) && O.stan.rysunki === 0);
});

test('zwolnienie kopii: mapy i siatki stałe znikają z pamięci strony, a następne kadry rysują się bez wysyłki i bez błędów', () => {
  const przed = potoki.length, MB = O.zwolnij(renderer) / 1e6; assert.ok(MB > 45, `${MB.toFixed(0)} MB`); assert.equal(O.zwolnij(renderer), 0, 'drugi raz nie ma czego oddać');
  const scena = O.siatki[0].parent.parent, kam = new T.PerspectiveCamera(50, 16 / 9, 30, 1e6);
  for (let x = 0; x < 30000; x += 5000) { const [oko, w] = kadr(x); O.klatka(oko, x / 500, w); kam.position.set(oko.x, oko.y, oko.z); kam.lookAt(oko.x + 10, oko.y - 3, oko.z - 4); kam.updateMatrixWorld(true); renderer.render(scena, kam); }
  assert.equal(potoki.length, przed); assert.deepEqual(A.zle, []); assert.ok(O.stan.kafli > 20);
});

test('siatka plaży jest obrotem: model parasola staje dokładnie tam, gdzie jego cień, także na najdalszym atolu', async () => {
  const { PLAZA } = await import('../src/3d/miastoB/parasole.js'), { cos: c, sin: s } = PLAZA;
  for (const [x, g] of [[-16100, 5200], [12200, 2300]]) { const u = x * c - g * s, v = g * c + x * s; assert.ok(Math.hypot(u * c + v * s - x, v * c - u * s - g) < .01); }
});
