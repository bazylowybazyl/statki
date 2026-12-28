// Zestaw modeli Palma Nova (src/3d/miastoB/zestaw*.js, scripts/miastoB-gry.mjs) bez karty: zgodność manifestu z plikami i rozstawieniem,
// budżet kadru w ośmiu miejscach przelotu, przejścia poziomów bez dziur, zero pracy na postoju, WGSL z budowy three (także policzony w JS),
// zero pipeline'ów w biegu. Umowa: docs/nowa-gra/KONTRAKT-miasto-rozrywki-w-grze.md, „Zestaw”.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three/webgpu';
import { allocatedBytes, untilSteady } from './helpers/alokacje.mjs';
import { tlumacz } from './helpers/wgslNaJs.mjs';
import { KATALOG, kadrGry, scenaB, wgslSiatek } from '../scripts/miastoB-scena.mjs';
import { naprawZwroty, spakuj } from '../scripts/miastoB-gry.mjs';
import { gotowe } from '../scripts/tor21-gry.mjs';
import { BITY_NUMERU, PAS, REKORD, RUCH, SKOK, utworzListy } from '../src/3d/miastoB/zestawListy.js';
import { modelZrodla } from '../src/game/miastoB/welon.js';
import { CIEN_B, cienCpu, mapaCieniaB } from '../src/3d/miastoB/cienMiastaB.js';

const M = JSON.parse(fs.readFileSync(path.join(KATALOG, 'miasto-b.json'), 'utf8')), S = await scenaB(), { z, uklad, W } = S, E = z.egzemplarze, L = z.listy, MIEJSCA = [0, 3000, 6000, 9000, 12000, 16000, 21000, 27000];
const klatka = (k, czas = 10) => { W.oko.value.set(k.oko.x, k.oko.y, k.oko.z); z.klatka(k.oko, czas, k.widok); };

test('manifest: pliki się zgadzają, bufory leżą w swoich plikach, rozstawienie ma modele i mieści się w mieście', () => {
  for (const [cz, c] of Object.entries(M.czesci)) { const b = fs.readFileSync(path.join(KATALOG, c.plik)); assert.equal(b.length, c.bajty, cz); assert.equal(crypto.createHash('sha1').update(b).digest('hex').slice(0, 12), c.odcisk, `${cz}: plik z innego przebiegu niż manifest`); }
  for (const [id, m] of Object.entries(M.modele)) {
    assert.match(id, /^[a-z][a-z0-9_]*$/); assert.equal(m.poziomy.length, 3, id); const { bajty } = M.czesci[m.czesc];
    for (const g of [...m.poziomy, ...(m.szklo ?? [])]) { assert.ok(g.v[0] + g.v[1] <= bajty && g.i[0] + g.i[1] <= bajty, id); assert.equal(g.i[2] % 3, 0, id); for (let k = 0; k < 3; k++) assert.ok(g.pudlo[k + 3] >= g.pudlo[k], id); }
    assert.ok(m.progi[0] < m.progi[1] && m.progi[1] < m.progi[2], `${id}: progi ${m.progi}`); assert.ok(m.r > 0 && m.r < 25000, `${id}: promień ${m.r}`);
  }
  let n = 0; for (const [cz, r] of Object.entries(M.rozstaw)) for (const [id, t] of Object.entries(r)) for (const w of t) {
    n++; const [x, g, h, , sk = 1] = w; assert.ok(w.length >= 6 && w.every(Number.isFinite), `${cz}/${id}`); assert.ok(x > -2500 && x < 39500 && g > -1500 && g < 13000 && h > -2700 && h < 8500, `${cz}/${id} poza miastem: ${w.slice(0, 3)}`); assert.ok(sk > .02 && sk < 20, `${cz}/${id}: skala ${sk}`);
  }
  const stoi = Object.values(M.rozstaw).flatMap((r) => Object.entries(r)).filter(([id]) => M.modele[id] && !modelZrodla(id) && !['modul', 'obreg'].includes(M.modele[id].ruch?.rodzaj)).reduce((s, [, t]) => s + t.length, 0); assert.equal(E.n, stoi); assert.ok(z.ruchome.n > 290, `ruchome ${z.ruchome.n}`); assert.ok(n > 500 && E.n < 1 << BITY_NUMERU);      // ruchome mają osobną listę, a źródło Welonu stoi tylko nad dużą Ziemią
});

test('wczytane siatki: indeksy w zakresie, normalne po odpakowaniu zgodne z nawinięciem, trójkąty niezerowe', () => {
  const { wierzcholki: v, indeksy: I } = S.pliki, U16 = new Uint16Array(v.buffer, v.byteOffset, v.length / 2); let zle = 0, zerowe = 0, ile = 0;
  for (const m of z.modele) for (const g of new Set(m.poziomy)) {
    const b = g.pudlo, k = [0, 1, 2].map((i) => (b[i + 3] - b[i]) / 65535), P = (i) => { const o = (g.baza + i) * 8; return [0, 1, 2].map((q) => U16[o + q] * k[q]); };
    const krok = Math.max(3, Math.floor(g.ile / 600 / 3) * 3); for (let t = g.od; t < g.od + g.ile; t += krok) {
      const [a, c, d] = [I[t], I[t + 1], I[t + 2]]; assert.ok(Math.max(a, c, d) < g.wierzcholki, m.id); const A = P(a), C = P(c), D = P(d), e = C.map((q, i) => q - A[i]), f = D.map((q, i) => q - A[i]), n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]], dl = Math.hypot(...n); ile++; if (!(dl > 0)) { zerowe++; continue; }
      const w = U16[(g.baza + a) * 8 + 3], ox = (w >> 8) / 127.5 - 1, oy = (w & 255) / 127.5 - 1, nz = 1 - Math.abs(ox) - Math.abs(oy), s = Math.max(-nz, 0), N = [ox - (ox >= 0 ? s : -s), oy - (oy >= 0 ? s : -s), nz]; if (n[0] * N[0] + n[1] * N[1] + n[2] * N[2] < -.05 * dl) zle++;
    }
  }
  assert.ok(zerowe / ile < .004, `zerowe ${zerowe} z ${ile}`); assert.ok(zle / ile < .01, `normalne przeciwne do nawinięcia: ${zle} z ${ile}`);
});

// Limity kontraktu: Zapadlisko 0,8 mln, palma 0,6, Koło z Przystanią 0,3, budowle jedyne 0,3, hotele 0,3, łodzie i gondole 0,4
test('budżet: modele w limicie, kadry przelotu do 2,7 mln trójkątów i ośmiu rysunków three (trzy to rzeczy ruchome), budowle jedyne w pełnym poziomie do 0,3 mln', () => {
  for (const [id, m] of Object.entries(M.modele)) { const n = m.wlasne ?? m.trojkaty[0]; assert.ok(n <= m.budzet * 1.5, `${id}: ${n} trójkątów, limit ${m.budzet}`); assert.ok(m.trojkaty[0] <= n * 2.02, id); }
  for (const x of MIEJSCA) for (const obrot of [0, -.6]) {
    klatka(kadrGry(uklad, x, { obrot })); const { trojkaty, rysunki, poziomy } = z.stan;
    assert.ok(trojkaty < 2.7e6, `x ${x}: ${trojkaty} trójkątów, poziomy ${poziomy}`); assert.equal(z.stan.drzewaBrak ?? 0, 0, `x ${x}: drzewa nie mieszczą się w spisie`); assert.ok(rysunki <= 8, `x ${x}: ${rysunki} rysunków`);
    let jedyne = 0; for (const T of [L.pelne, L.zProgiem]) for (const b of T) { const nr = b / 4 / REKORD % (z.modele.length * 3), m = z.modele[(nr - nr % 3) / 3]; if (nr % 3 === 0 && m.czesc === 'budynki' && m.trojkaty[0] > 28000) jedyne += m.trojkaty[0] * L.rekordy[b / 4 + 1]; } assert.ok(jedyne <= 3e5, `x ${x}: budowle jedyne w pełnym poziomie ${jedyne}`);
  }
  const bajty = Object.values(M.czesci).reduce((s, c) => s + c.bajty, 0); assert.ok(bajty < 90e6, `pliki ${(bajty / 1e6).toFixed(1)} MB`);
  assert.ok(S.pliki.wierzcholki.length + S.pliki.indeksy.byteLength < 260e6, 'pamięć karty');
});

test('przejścia: w każdej chwili suma widocznych części poziomów to cały model, także tuż przed przebudową listy', () => {
  // jeden egzemplarz, oko odjeżdża z niego po 11 m: listy przebudowuje kod gry, udział pikseli liczy wzór shadera
  const n = E.n - 1, m = z.modele[E.model[n]], g = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); }, zan = (odl, od, po) => [od > 1 ? g(od * (1 - PAS), od * (1 + PAS), odl) : 1, g(po * (1 - PAS), po * (1 + PAS), odl)], P = [E.poz[n * 3], E.poz[n * 3 + 1], E.poz[n * 3 + 2]], q = utworzListy(z.modele, E), sk = E.skala[n], D = m.progi; let wPasie = 0, zmian = 0, bylo = -1;
  for (let d = 0; d < Math.min(16000, D[2] * sk * .9); d += 11) {
    const oko = { x: P[0] - d - E.r[n], y: P[1], z: P[2] }; q.klatka(oko, 0, { przod: [1, 0, 0], fov: 50, aspect: 1.78 }, 1); if (q.L.przebudowy !== bylo) { zmian++; bylo = q.L.przebudowy; }
    let suma = 0; for (const T of [q.L.pelne, q.L.zProgiem]) for (const b of T) { const o = b / 4, od = q.L.rekordy[o + 4]; for (let i = od; i < od + q.L.rekordy[o + 1]; i++) { const e = q.L.lista[i]; if ((e & (1 << BITY_NUMERU) - 1) !== n) continue; const p = e >>> BITY_NUMERU, [a, c] = zan(d, p ? D[p - 1] * sk : 0, D[p] * sk); if (T === q.L.pelne) { assert.ok(a > .999 && c < .001, `poziom ${p} bez odrzucania w pasie progu, ${d} m`); suma += 1; } else { suma += a - c; if (a < .99 || c > .01) wPasie++; } } }
    assert.ok(Math.abs(suma - 1) < 1e-6, `${m.id}, ${d} m: suma ${suma}`);
  }
  assert.ok(wPasie > 5 && zmian > 50); assert.ok(zmian * SKOK < 16000 * 1.3, 'listy przebudowują się co SKOK, nie co klatkę');
});

test('postój: zero przebudów, zero wysyłek na kartę i zero śmieci pamięci', async () => {
  const k = kadrGry(uklad, 6000); klatka(k, 100); const p = z.stan.przebudowy, bryly = z.siatki[0], w = () => bryly.geometry.indirect.version, w0 = w(); for (let i = 0; i < 300; i++) klatka(k, 100 + i / 120);
  assert.equal(z.stan.przebudowy, p); assert.equal(w(), w0);
  const k2 = kadrGry(uklad, 6000 + SKOK * .8); klatka(k2, 101); assert.equal(z.stan.przebudowy, p, 'ruch krótszy niż SKOK'); klatka(kadrGry(uklad, 6000 + SKOK * 1.1), 101); assert.equal(z.stan.przebudowy, p + 1);
  const f = () => z.klatka(k.oko, 101, k.widok), ile = await untilSteady(() => allocatedBytes(f, 2000), (v) => v < 1.6e6); assert.ok(ile < 1.6e6, `${ile} bajtów na 2000 klatek postoju`);      // lista nieruchomych nie śmieci wcale, ruchome (200 sztuk co klatkę) mieszczą się w 0,8 kB
});

test('cień miasta: mapa ma dachy, obok wysokiej budowli po stronie przeciwnej do Słońca jest cień, w Słońcu go nie ma', () => {
  const mapa = mapaCieniaB(), H = (o) => THREE.DataUtils.fromHalfFloat(mapa.dane[o]), u = mapa.uniform.value; let pelne = 0; for (let o = 0; o < mapa.dane.length; o += 97) if (H(o) > -3000) pelne++; assert.ok(pelne * 97 > 40000, `pokryte ${pelne * 97} tekseli`); assert.equal(u.z, 1);
  // najwyższy model bez ruchu: punkt na jego promieniu Słońca, kilkadziesiąt metrów niżej
  let naj = -1; for (let i = 0; i < E.n; i++) if (!E.ruch[i] && E.r[i] > 90 && E.r[i] < 900 && (naj < 0 || E.poz[i * 3 + 2] > E.poz[naj * 3 + 2])) naj = i; const L_ = W.slonce.value, t = E.r[naj] * 2.2, P = [E.poz[naj * 3] - L_.x * t, E.poz[naj * 3 + 1] - L_.y * t, E.poz[naj * 3 + 2] - L_.z * t], cien = (a, b, c) => cienCpu(H, u.x, u.y, a, b, c, 0, 0, 1);
  let min = 1; for (let i = -6; i <= 6; i++) min = Math.min(min, cien(P[0] + i * 12, P[1], P[2])); assert.ok(min < .2, `za budowlą ${min}`); assert.ok(cien(P[0], P[1], 7000) > .99); assert.ok(CIEN_B.nx <= 8192 && CIEN_B.ny <= 8192);
});

const Q = await wgslSiatek(z.siatki, W, uklad), kod = (n) => Q.wyn['RingStocznia:B:zestaw:' + n];
test('WGSL: buduje się raz na materiał, bez NaN i bez tekstur ponad limit, wersja z progiem różni się tylko odrzucaniem', () => {
  for (const [n, q] of Object.entries(Q.wyn)) {
    assert.ok(q.f.length > 800 && !/NaN|Infinity|undefined/.test(q.f + q.v), n); assert.ok((q.f.match(/texture_\w+/g) ?? []).length <= 16, n); assert.ok((q.v.match(/var<storage, read> \w+/g) ?? []).length <= 8, n);
    assert.ok((q.v.match(/@location\( \d+ \) \w+ : \w+<f32>,?\n?/g) ?? []).length <= 16);
  }
  assert.ok(!/discard/.test(kod('bryły').f), 'bryły bez progu nie odrzucają pikseli (wczesny test głębi)'); assert.match(kod('bryły, próg').f, /discard/); assert.match(kod('bryły').v, /mbLista\.value\[ instanceIndex \]/);
});

test('wierzchołek z WGSL policzony w JS: położenie, obrót, ruch i progi jak na procesorze', () => {
  const src = kod('bryły').v, i0 = src.indexOf('fn main'), wej = [...src.slice(i0).matchAll(/@location\( \d+ \) (\w+) : vec(\d)<f32>/g)].map((m) => m[1]); let c = src.slice(i0).replace(/fn main\([\s\S]*?\) -> VaryingsStruct/, 'fn main() -> VaryingsStruct').replace(/\tpositionLocal = vec3<f32>\( 0\.0, 0\.0, 0\.0 \);/, '').replace(/\tpositionLocal = nodeVar[\s\S]*?\/\/ result/, '\t// result').replace(/varyings\.builtinClipSpace[^;]*;/, '').replace(/return varyings;/, 'return;');
  for (const n of wej) c = c.replace(new RegExp(`\\b${n}\\b`, 'g'), `we.${n}`); c = c.replace(/varyings\.(\w+) = ([^;]+);/g, 'textureStore(o_$1, vec2<u32>( 0u, 0u ), $2);');
  const biegnij = tlumacz(src.slice(0, i0) + `struct weStruct {\n${wej.map((n) => `${n} : vec${n === 'position' ? 3 : 4}<f32>`).join(',\n')}\n};\nvar<uniform> we : weStruct;\n` + c), wy = {}, we = Object.fromEntries(wej.map((n) => [n, { x: 0, y: 0, z: 0, w: 0 }])), geo = z.siatki[0].geometry, uni = Object.fromEntries(kod('bryły').builder.uniforms.vertex.map((q) => [q.name, q.node.value]));
  const O = { uniformy: { ...uni, ...we }, bufory: { mbLista: L.lista, mbMiejsca: E.dane, mbWzory: null }, tekstury: new Proxy({}, { get: (_, n) => ({ store: (__, w) => { wy[n.slice(2)] = w; } }) }) }; for (const q of kod('bryły').builder.uniforms.vertex) if (q.name === 'mbWzory') O.bufory.mbWzory = q.node.value.array;
  O.bufory.mbWzory ??= Object.values(kod('bryły').builder.uniforms.vertex).map((q) => q.value).find((v) => v?.isStorageBufferAttribute && v.itemSize === 4 && v.array !== E.dane)?.array; assert.ok(O.bufory.mbWzory, 'bufor wzorów');
  const A = geo.attributes, czas = 57; klatka(kadrGry(uklad, 6000), czas); O.uniformy.mbZestawCzas = czas; const rodzaje = new Set();
  for (const T of [L.pelne]) for (const b of T) { const o = b / 4, nr = o / REKORD, od = L.rekordy[o + 4], e = L.lista[od], n = e & (1 << BITY_NUMERU) - 1, m = z.modele[E.model[n]], g = m.poziomy[nr % 3]; if (rodzaje.has(m.id + nr % 3)) continue; rodzaje.add(m.id + nr % 3);
    // środek ciężkości kilku wierzchołków nie wystarcza: sprawdzamy, że każdy leży w kuli egzemplarza, a przy modelu bez ruchu dokładnie w swoim miejscu
    for (const v of [0, g.wierzcholki >> 1, g.wierzcholki - 1]) {
      const i = g.baza + v; for (const [nazwa, w] of Object.entries(we)) for (const [k, os] of ['x', 'y', 'z', 'w'].entries()) w[os] = [A[nazwa].getX, A[nazwa].getY, A[nazwa].getZ, A[nazwa].getW][k].call(A[nazwa], i);
      biegnij(od, O); const P = wy.vMbR, d = Math.hypot(P[0] - E.poz[n * 3], P[1] - E.poz[n * 3 + 1], P[2] - E.poz[n * 3 + 2]); assert.ok(d <= E.r[n] * 1.02 + 3, `${m.id}: wierzchołek ${d.toFixed(1)} m od środka, kula ${E.r[n].toFixed(1)} m, ruch ${E.ruch[n]}`);
      assert.ok(Math.abs(Math.hypot(...wy.vMbNr.slice(0, 3)) - 1) < .02, m.id); const odl = Math.max(0, Math.hypot(E.poz[n * 3] - W.oko.value.x, E.poz[n * 3 + 1] - W.oko.value.y, E.poz[n * 3 + 2] - W.oko.value.z) - E.r[n]); assert.ok(wy.vMbF[0] > .99 && wy.vMbF[1] < .01, `${m.id} poziom ${nr % 3}: egzemplarz z listy bez progu ma udział ${wy.vMbF[0]} … ${wy.vMbF[1]} (${odl.toFixed(0)} m)`);
      if (E.ruch[n] === RUCH.brak) { const D = E.dane, a = n * 16, q = [D[a + 4], D[a + 5], D[a + 6], D[a + 7]], p = wy.vMbP, t = [2 * (q[1] * p[2] - q[2] * p[1]), 2 * (q[2] * p[0] - q[0] * p[2]), 2 * (q[0] * p[1] - q[1] * p[0])], R = [p[0] + q[3] * t[0] + q[1] * t[2] - q[2] * t[1], p[1] + q[3] * t[1] + q[2] * t[0] - q[0] * t[2], p[2] + q[3] * t[2] + q[0] * t[1] - q[1] * t[0]]; for (let k = 0; k < 3; k++) assert.ok(Math.abs(R[k] + D[a + k] - P[k]) < .02, m.id); }
    } }
  assert.ok(rodzaje.size > 15, `sprawdzone modele: ${rodzaje.size}`);
});

test('biegiem: zmiana poziomów i list nie tworzy ani jednego pipeline’u', () => {
  const { renderer, scena, cam } = Q, pu = renderer.backend.pipelineUtils, buduj = pu.createRenderPipeline; let nowe = 0; pu.createRenderPipeline = function (...a) { nowe++; return buduj.apply(this, a); };
  klatka(kadrGry(uklad, 3000)); for (const m of z.siatki) m.visible = true; renderer.render(scena, cam);      // rozgrzewka gry kompiluje wszystkie siatki, także te bez egzemplarzy w kadrze
  const po = nowe; assert.ok(po > 0);
  for (let x = 3000; x < 27000; x += 400) { klatka(kadrGry(uklad, x)); renderer.render(scena, cam); } assert.equal(nowe, po, `nowe pipeline’y w biegu: ${nowe - po}`); assert.deepEqual(Q.A.zle, []);
  // jeden bufor wierzchołków: drugi widok tej samej pamięci to druga kopia na karcie
  assert.equal(new Set(Object.values(z.siatki[0].geometry.attributes).map((q) => q.data)).size, 1, 'bufory wierzchołków');
  // kopie wierzchołków odchodzą, gdy są na karcie: następne kadry idą dalej bez błędu i bez nowych pipeline’ów
  const MB = z.zwolnij(renderer) / 1e6; assert.ok(MB > 120, `${MB.toFixed(0)} MB`); for (let x = 4000; x < 26000; x += 3000) { klatka(kadrGry(uklad, x)); renderer.render(scena, cam); } assert.equal(nowe, po); pu.createRenderPipeline = buduj; assert.deepEqual(Q.A.zle, []);
});

test('eksport: arkusz widziany od tyłu dostaje drugą stronę, zwrotów bez zgody nie zmienia, spawanie zachowuje liczbę trójkątów', async () => {
  await gotowe(); const w = { n: 6, p: Float32Array.from([0, 0, 0, 10, 0, 0, 10, 0, 10, 0, 0, 0, 10, 0, 10, 0, 0, 10]), nor: new Float32Array(18).map((_, i) => (i % 3 === 1 ? -1 : 0)), kol: new Float32Array(24).fill(.5), uv: null };
  const q = naprawZwroty(w); assert.equal(q.n, 12); assert.equal(q.plecy, 2); assert.equal(q.odwrocone2, 0); const s = spakuj(q, null); assert.equal(s.trojkaty, 4); assert.equal(s.ile, 8);
});

test('łodzie: tory płynących się nie przecinają, szyk regat krąży razem, a kotwice stoją poza torami', () => {
  const T = M.rozstaw.lodzie, kola = [], kotwice = [], szyki = new Map();
  for (const [id, t] of Object.entries(T)) { const pol = (M.modele[id].pudlo[3] - M.modele[id].pudlo[0]) / 2; for (const [x, g, , kat, skala, R] of t) { if (Math.abs(R) < 1) { kotwice.push([x, g, pol * skala]); continue; } const a = kat * Math.PI / 180, q = [x - Math.sin(a) * R, g + Math.cos(a) * R, Math.abs(R), pol * skala];
    if (M.modele[id].ruch.okres) { const k = [...szyki.keys()].find((c) => Math.hypot(c[0] - q[0], c[1] - q[1]) < 2) ?? q; (szyki.get(k) ?? szyki.set(k, []).get(k)).push([x, g]); k[2] = Math.max(k[2], q[2]); } else kola.push(q); } }
  assert.ok(kola.length > 100 && szyki.size === 4, `${kola.length} płynących, ${szyki.size} regat`); let zle = 0;
  for (let i = 0; i < kola.length; i++) { const [x, g, r, p] = kola[i]; for (let j = 0; j < i; j++) { const q = kola[j], d = Math.hypot(x - q[0], g - q[1]); if (d < r + q[2] + p + q[3] && d + r > q[2] - p - q[3] && d + q[2] > r - p - q[3]) zle++; } for (const c of szyki.keys()) if (Math.hypot(x - c[0], g - c[1]) < r + c[2] + p) zle++; for (const k of kotwice) if (Math.abs(Math.hypot(x - k[0], g - k[1]) - r) < p + k[2]) zle++; }
  for (const L_ of szyki.values()) for (let i = 0; i < L_.length; i++) for (let j = 0; j < i; j++) if (Math.hypot(L_[i][0] - L_[j][0], L_[i][1] - L_[j][1]) < 30) zle++; assert.equal(zle, 0);
});
