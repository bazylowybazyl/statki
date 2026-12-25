// Palma Nova, hologramy, neony i reklamy na ekranach (src/3d/miastoB/hologramy*.js, ekranyMiasta.js) bez karty: treść i rozmiary z projektu, napisy czytelne
// z każdej strony, WGSL z budowy three policzony w JS (bez NaN, krycie 0…1), tarcza ustępuje okrętowi, kolejność rysowania, ekrany bez zastępczego obrazu.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three/webgpu';
import { POLA, pikselHolo, scenaHologramow, wierzcholek } from '../scripts/miastoB-hologramy-rysunek.mjs';
import { kadrGry, kadrPunkt } from '../scripts/miastoB-scena.mjs';
import { FARBY, HOLOGRAMY_MIASTA, KARTY, NEONY, PASY_OBRAZOW, PLANSZE, POLA_TARCZY, PROGRAMY, TLA, napisyMiasta } from '../src/data/reklamyMiastaB.js';
import { HOLO, RAMKI, RODZAJ, nrHolo, nrRamki } from '../src/3d/miastoB/hologramyKsztalty.js';
import { IKONY } from '../src/3d/miastoB/hologramyNapisy.js';
import { TARCZA } from '../src/3d/miastoB/hologramyRuch.js';
import { szyldyZapadliska } from '../src/3d/miastoB/neonyZapadliska.js';
import { UKLAD, wysokoscEkranu } from '../src/3d/miastoB/ekranyMiasta.js';
import { allocatedBytes, untilSteady } from './helpers/alokacje.mjs';

const WZOR = JSON.parse(readFileSync(new URL('./helpers/miastoBHologramy.json', import.meta.url), 'utf8')), K = await scenaHologramow(), { S, H, Q, q, qE, siatki, VS, FS, FE, fazy, ctx } = K, { uklad, W, z } = S, R = H.ruch.wy, G = H.siatki[1].geometry;
const widok = (w) => ({ ...w, wiersze: 1080, aspect: 16 / 9, gotowe: true, noc: 0 }), klatka = ({ oko, widok: w }, czas) => { W.oko.value.set(oko.x, oko.y, oko.z); H.klatka(oko, czas, widok(w)); };
const ramka = (n) => { const o = nrRamki(n) * 16, F = R.ramki; return { X: [F[o], F[o + 4], F[o + 8]], Y: [F[o + 1], F[o + 5], F[o + 9]], Z: [F[o + 2], F[o + 6], F[o + 10]], o: [F[o + 3], F[o + 7], F[o + 11]], moc: F[o + 12] }; }, il = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const rodzaj = (i) => Math.round(G.attributes.hoD.getX(i)), holo = (i) => Math.round(G.attributes.hoD.getZ(i));

test('treść: te same hasła co w projekcie, każdy znak jest w kroju, okna atlasu nie zachodzą na siebie', () => {
  const nazwy = Object.keys(HOLOGRAMY_MIASTA); assert.deepEqual([...nazwy].sort(), Object.keys(WZOR).filter((n) => n !== 'szpilka').sort()); for (const n of nazwy) assert.deepEqual(HOLOGRAMY_MIASTA[n].haslo, WZOR[n].haslo, n);
  assert.deepEqual([R.miejsca.szpilka.x, R.miejsca.szpilka.g].map(Math.round), WZOR.szpilka.slice(0, 2).map(Math.round), 'szczyt „Szpilki” z trasy kolejki'); assert.equal(POLA_TARCZY.length, 24); assert.equal(KARTY.length, 5);
  const A = H.atlas, okna = [...A.napisy.values(), ...Object.values(A.ikony)]; for (const { t } of napisyMiasta()) assert.ok(A.napisy.get(t)?.szer > 0, t); assert.ok(A.W * A.H < 5e6, `atlas ${A.W} × ${A.H}`);
  for (let i = 0; i < okna.length; i++) for (let j = 0; j < i; j++) { const a = okna[i], b = okna[j]; assert.ok(a.u1 <= b.u0 || b.u1 <= a.u0 || a.v1 <= b.v0 || b.v1 <= a.v0, `okna ${i} i ${j}`); }
});

test('rozmiary: każdy hologram stoi tam, gdzie w projekcie, i jest tej wielkości; bryły nad wodą, nie w budowlach', () => {
  const wy = {}, pud = {}; for (const czas of [2, 6, 10, 14]) {
    klatka(kadrGry(uklad, 0), czas); for (let i = 0; i < G.attributes.position.count; i++) { const r = rodzaj(i), n = HOLO[holo(i)]; if (r !== RODZAJ.NAPIS && i % 3) continue; if (n === 'neony' || [RODZAJ.SNOP, RODZAJ.SOCZEWKA, RODZAJ.LUNA, RODZAJ.PYL, RODZAJ.KROPLA].includes(r)) continue; const w = wierzcholek(VS, G, i), napis = r === RODZAJ.NAPIS && G.attributes.hoE.getZ(i) < .5, k = n + (napis ? '|napisy' : '|bryla'); uklad.zRamy(w[0] + W.oko.value.x, w[1] + W.oko.value.y, w[2] + W.oko.value.z, wy); const p = pud[k] ??= [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]; [wy.x, wy.g, wy.h].forEach((v, c) => { p[c] = Math.min(p[c], v); p[c + 3] = Math.max(p[c + 3], v); }); }
  }
  for (const n of Object.keys(HOLOGRAMY_MIASTA)) for (const co of ['bryla', 'napisy']) {
    const a = pud[`${n}|${co}`], b = WZOR[n][co]; assert.ok(a, `${n} ${co}`); if (!b) continue; /* „rejs” celowo stoi bliżej kanału: nie wchodzi na „Łodzik” */ const sr = (p, i) => (p[i] + p[i + 3]) / 2, d = Math.hypot(sr(a, 0) - sr(b, 0), sr(a, 1) - sr(b, 1)); assert.ok(d < (n === 'rejs' ? 330 : 200), `${n} ${co}: ${d.toFixed(0)} m obok projektu`); assert.ok(a[2] > b[2] - 90 && a[5] < b[5] + (n === 'golfsztrom' ? 260 : 130), `${n} ${co}: h ${a[2].toFixed(0)}…${a[5].toFixed(0)}, projekt ${b[2]}…${b[5]}`);
  }
  assert.ok(pud['dno|bryla'][5] < -1900, 'strzałki półświatka zostają na dnie');
});

test('napisy: z której strony się patrzy, tak się czyta; przy obejściu dookoła nie ma skoku', () => {
  for (const [i, n] of Object.keys(HOLOGRAMY_MIASTA).entries()) {
    const N = R.napisy[i], r = 2600; let poprz = null; for (let a = 0; a < 720; a++) {
      const f = (a + .5) * Math.PI / 360, oko = { x: N.o[0] + r * Math.cos(f), y: N.o[1] + r * Math.sin(f), z: N.o[2] + 700 }; H.ruch.klatka(12, oko); const m = ramka('n_' + n), d = [N.o[0] - oko.x, N.o[1] - oko.y, 0], l = Math.hypot(...d), prawo = [d[1] / l, -d[0] / l, 0], bok = il(m.Y, d) / l;
      assert.ok(il(m.X, prawo) > 0 && bok > 0, `${n}, ${a / 2}°: napis w lustrze`); assert.ok(Math.abs(il(m.X, m.Y)) < 1e-6 && m.Z[2] === 1);
      if (poprz) { const skok = Math.acos(Math.min(1, il(m.X, poprz.X))); if (skok > .1) assert.ok(bok < .05 && poprz.bok < .05, `${n}, ${a / 2}°: skok o ${(skok * 57.3).toFixed(0)}° przy widocznym napisie`); } poprz = { X: m.X, bok };
    }
  }
  // z kanału, gdzie lata gracz, tytuły stoją prawie na wprost
  for (const x of [0, 6000, 12000]) { const { oko } = kadrGry(uklad, x); H.ruch.klatka(12, oko); for (const [i, n] of Object.keys(HOLOGRAMY_MIASTA).entries()) { const N = R.napisy[i], d = [N.o[0] - oko.x, N.o[1] - oko.y, 0], l = Math.hypot(...d); if (d[0] > 1500) assert.ok(il(ramka('n_' + n).Y, d) / l > .75, `${n} z x ${x}`); } }
});

test('neony: na licu murów półświatka, przodem do Zapadliska, niżej niż półka −1100', () => {
  const T = szyldyZapadliska(z), wy = {}, Z = uklad.dane.zapadlisko, s = uklad.rama(Z.x, Z.g + 900, -1700, {}), barwne = new Set(NEONY.map((n) => n[1])); assert.ok(T.length > 40 && T.length < 160, `${T.length} szyldów`);
  for (const q of T) { const przod = [q.prawo[1], -q.prawo[0], 0]; assert.ok(il(przod, q.przod) > .999, 'napis czyta się od strony lica'); const d = [s.x - q.p[0], s.y - q.p[1], 0], l = Math.hypot(...d); assert.ok(il(d, q.przod) / l > -.2, `${q.t} patrzy w mur`); uklad.zRamy(...q.p, wy); assert.ok(wy.h < -1090 && wy.h > -2160, `${q.t} na h ${wy.h.toFixed(0)}`); assert.ok(H.atlas.napisy.has(q.t) && barwne.has(q.barwa)); }
});

test('WGSL: jeden graf na obie strony, granice karty, bez odwróconych progów', () => {
  assert.equal(H.siatki[0].material.outputNode, H.siatki[1].material.outputNode); assert.equal(H.siatki[0].material.side, THREE.BackSide); assert.equal(H.siatki.length, 3);
  for (const [n, k] of Object.entries(Q.wyn)) { const w = k.v + k.f; assert.ok(!/NaN|Infinity|undefined/.test(w), n); assert.ok((k.f.match(/: texture_\w+/g) ?? []).length <= 16, n); for (const e of [k.v, k.f]) assert.ok((e.match(/var<uniform>/g) ?? []).length <= 12, n); assert.ok((k.v.match(/@location\( \d+ \) \w+ : \S+/g) ?? []).length <= 24); const odwrocone = [...w.matchAll(/smoothstep\( (-?[\d.]+), (-?[\d.]+),/g)].filter((m) => !(+m[1] < +m[2])); assert.ok(odwrocone.length <= (n.endsWith('ekrany') ? 3 : 0), `${n}: ${odwrocone.map((m) => m[0])}`);      // trzy ma wspólna szyba propagandy
    assert.doesNotMatch(k.f, /discard/); }
  for (const m of H.siatki.slice(0, 2)) assert.ok(m.material.transparent && !m.material.depthWrite && m.material.forceSinglePass && m.material.blendSrcAlpha === THREE.ZeroFactor && m.material.blendDstAlpha === THREE.OneFactor, 'alfa celu bez zmian'); assert.ok(Object.keys(G.attributes).length <= 8); assert.equal(H.siatki[2].material.transparent, false);
});

test('piksele z WGSL: każdy rodzaj świeci, krycie 0…1, nic nieskończonego, w dzień i w nocy, z daleka i z bliska', () => {
  const byly = new Map(), I = G.index.array, grupy = new Map(); for (let t = 0; t < I.length; t += 3) { const r = rodzaj(I[t]); if (!grupy.has(r)) grupy.set(r, []); grupy.get(r).push(t); } const probki = [...grupy.values()].flatMap((L) => L.filter((_, i) => i % Math.ceil(L.length / 90) === 0)); for (const [oko, czas, noc] of [[kadrGry(uklad, 1500), 12, 0], [kadrGry(uklad, 7500), 3.3, 1], [kadrPunkt(uklad, [13300, 100, 1330], [13930, 520, 1262]), 8.8, 0], [kadrPunkt(uklad, [9900, -500, -1900], [10160, -560, -2030]), 21, 1]]) {
    klatka(oko, czas); H.uniformy.noc.value = noc; const pam = new Map(), wz = (i) => { let w = pam.get(i); if (!w) pam.set(i, w = wierzcholek(VS, G, i)); return w; };
    for (const t of probki) { const a = wz(I[t]), b = wz(I[t + 1]), c = wz(I[t + 2]), p = a.map((v, i) => v * .4 + b[i] * .35 + c[i] * .25); assert.ok(p.every(Number.isFinite), 'wierzchołek ' + t); const k = pikselHolo(FS, p), r = rodzaj(I[t]); assert.ok(k.every(Number.isFinite), `rodzaj ${r}`); assert.ok(k[3] >= 0 && k[3] <= 1 && Math.min(k[0], k[1], k[2]) >= 0 && Math.max(k[0], k[1], k[2]) < 12, `rodzaj ${r}: ${k}`); const s = byly.get(r) ?? { jas: 0, kry: 0 }; s.jas = Math.max(s.jas, k[0] + k[1] + k[2]); s.kry = Math.max(s.kry, k[3]); byly.set(r, s); }
  }
  for (const [n, r] of Object.entries(RODZAJ)) assert.ok(byly.get(r)?.jas > (n === 'LUNA' ? .004 : .02), `${n} nie świeci`); for (const n of ['SNOP', 'LUNA', 'PYL', 'KROPLA']) assert.equal(byly.get(RODZAJ[n]).kry, 0, `${n} tylko dodaje światło`); for (const [n, od] of [['ZETON', .6], ['KARTA', .7], ['NAPIS', .85], ['STATEK', .6]]) assert.ok(byly.get(RODZAJ[n]).kry > od, `${n} zasłania tło`);
});

test('tarcza w Kole rozsuwa się przed okrętem, a nie przed kamerą', () => {
  const T = R.bazy.tarcza, przed = (d) => ({ x: T.o[0] + T.e[0] * d, y: T.o[1] + T.e[1] * d, z: T.o[2] }), i = nrHolo('fortuna') * 4, daleko = przed(6000), otw = (d) => { H.ruch.klatka(5, daleko, przed(d)); return R.stan[i + 1]; };
  assert.equal(otw(TARCZA.od + 50), 1); assert.equal(otw(TARCZA.do - 20), 0); assert.ok(otw(900) > .2 && otw(900) < .8); assert.ok(R.stan[i] > 0); H.ruch.klatka(5, przed(200), daleko); assert.equal(R.stan[i + 1], 1, 'sama kamera jej nie rusza');
});

test('klatka: od najdalszego, w kadrze, bez alokacji; poza zasięgiem oddaje ekrany zestawowi', async () => {
  const wlasne = []; const pokaz = z.pokazEkrany; z.pokazEkrany = (wl) => wlasne.push(wl); const kadr = kadrGry(uklad, 1500); klatka(kadr, 12); const o = H.siatki[1].geometry.indirectOffset, rek = H.siatki[1].geometry.indirect.array; assert.ok(o.length >= 6 && o.length <= HOLO.length); assert.deepEqual([...H.siatki[0].geometry.indirectOffset], [...o]); assert.equal(H.stan.rysunki, 3); assert.ok(H.stan.trojkaty < 1e5);
  let ost = Infinity; for (const b of o) { const h = holo(G.index.array[rek[b / 4 + 2]]), c = R.srodki[h], d = Math.hypot(c[0] - kadr.oko.x, c[1] - kadr.oko.y, c[2] - kadr.oko.z); assert.ok(d <= ost + 1e-6); ost = d; }
  klatka(kadrGry(uklad, 33000), 12); assert.ok(H.siatki[1].geometry.indirectOffset.length <= 1, 'za plecami nic się nie rysuje');
  H.klatka(kadr.oko, 12, { ...widok(kadr.widok), gotowe: false }); assert.ok(H.siatki.every((m) => !m.visible)); klatka(kadr, 13); assert.deepEqual(wlasne.slice(-2), [true, false]); z.pokazEkrany = pokaz;
  const v = widok(kadr.widok); let t = 20; const n = await untilSteady(() => allocatedBytes(() => H.klatka(kadr.oko, t += .016, v), 300), (b) => b < 330000); assert.ok(n < 330000, `${n} bajtów na 300 klatek`);      // ok. 0,8 KB na klatkę: same liczby w wywołaniach, żadnych tablic ani obiektów
});

test('ekrany: każdy ma swój program, hasła się mieszczą, a U rośnie w stronę czytania', () => {
  const P = H.reklamy; assert.equal(P.opis.length, z.ekrany.length); for (const e of P.opis) assert.ok(e.program >= 0, `${e.id} bez reklam`); for (const p of PROGRAMY) { assert.ok(P.programy.some((q2) => q2.wzor === p.wzor && q2.H > 0), p.wzor); for (const n of p.plansze) assert.ok(PLANSZE[n], n); }
  for (const [n, p] of Object.entries(PLANSZE)) { assert.ok(p.i in IKONY && p.tlo in TLA && p.a in FARBY && p.b in FARBY, n); if (p.tlo === 'obraz') assert.ok(PASY_OBRAZOW.includes(p.o), n); assert.ok(!/film|flota|ring|straż/i.test(p.t), `${n}: reklama miasta, nie wojsko`); }
  for (const e of z.ekrany) { const g = e.siatka, H0 = wysokoscEkranu(g); assert.ok(H0 > 5 && H0 < 700, `${e.id}: ${H0}`); let dobrze = 0, zle = 0; for (let t = 0; t < g.n; t += 3) { const a = t * 3, u = t * 2, du1 = g.uv[u + 2] - g.uv[u], dv1 = g.uv[u + 3] - g.uv[u + 1], du2 = g.uv[u + 4] - g.uv[u], dv2 = g.uv[u + 5] - g.uv[u + 1], s = du1 * dv2 - du2 * dv1; if (Math.abs(s) < 1e-7) continue; const A = [0, 1, 2].map((k) => g.pos[a + 3 + k] - g.pos[a + k]), B = [0, 1, 2].map((k) => g.pos[a + 6 + k] - g.pos[a + k]), n = [A[1] * B[2] - A[2] * B[1], A[2] * B[0] - A[0] * B[2], A[0] * B[1] - A[1] * B[0]]; if (il(n, [g.nor[a], g.nor[a + 1], g.nor[a + 2]]) * s > 0) dobrze++; else zle++; } assert.ok(zle <= dobrze * .02, `${e.id} ${e.nazwa}: ${zle} z ${zle + dobrze} pól w lustrze`); }
  const tab = P.uniformy.tab.array; for (const [i, p] of P.programy.entries()) { let x = 0; for (let k = 0; k < p.ile; k++) { const v = tab[P.programy.length * 2 + (p.od + k) * 3]; assert.ok(Math.abs(v.x - x) < 1e-9); assert.ok(v.y > 3); x += v.y; } assert.ok(Math.abs(tab[i * 2].z - x) < 1e-6, p.wzor); } assert.ok(UKLAD.wersalik < 1);
});

test('ekrany: piksele z WGSL na każdym ekranie, bez dziur i bez bieli ponad miarę', () => {
  H.reklamy.klatka(33, .0009); H.reklamy.uniformy.fazy.array.forEach((v, i) => fazy.set(v.toArray(), i * 4)); const a = H.siatki[2].geometry.attributes, n = a.position.count; let jasne = 0, ile = 0;
  for (let i = 0; i < n; i += 3 * 23) { const w = (at, k) => (at.getComponent(i, k) + at.getComponent(i + 1, k) + at.getComponent(i + 2, k)) / 3, N = [0, 1, 2].map((k) => w(a.normal, k)), P = [0, 1, 2].map((k) => -N[k] * 900); Object.assign(FE.we.vReP, { x: P[0], y: P[1], z: P[2] }); Object.assign(FE.we.vReN, { x: N[0], y: N[1], z: N[2] }); Object.assign(FE.we.vReU, { x: w(a.uv, 0), y: w(a.uv, 1) }); Object.assign(FE.we.vReE, { x: a.ekA.getX(i), y: a.ekA.getY(i), z: a.ekA.getZ(i), w: a.ekA.getW(i) }); Object.assign(FE.we.wzglOka, { x: P[0], y: P[1], z: P[2] }); FE.licz(); const c = FE.wy.kolor; assert.ok(c.every(Number.isFinite) && Math.min(...c) >= 0, `${i}: ${c}`); assert.equal(c[3], 1); assert.ok(Math.max(c[0], c[1], c[2]) < 6); jasne += Math.max(c[0], c[1], c[2]); ile++; }
  assert.ok(ile > 200 && jasne / ile > .05 && jasne / ile < 1.3, `średnio ${(jasne / ile).toFixed(2)}`); void ctx; void qE; void q; void siatki; void POLA; void RAMKI;
});

test('odbicia dla wody: siedem brył, tarcza przygasa razem z hologramem; po wysłaniu na kartę kopie znikają', () => {
  assert.equal(H.odbicia.length, 7); for (const o of H.odbicia) assert.ok(o.r > 100 && o.h1 > o.h0 && o.moc > 0 && o.barwa.length === 3, o.id); const kadr = kadrGry(uklad, 6000), T = R.bazy.tarcza, t = H.odbicia.find((o) => o.id === 'fortuna'); klatka(kadr, 12); const pelna = t.moc; klatka({ oko: { x: T.o[0], y: T.o[1], z: T.o[2] }, widok: kadr.widok }, 12); assert.ok(t.moc < pelna * .5);
  const n = H.zwolnij({ backend: { get: () => ({ buffer: {}, texture: {} }) } }); assert.ok(n > 6e6, `${n} B`); assert.equal(H.zwolnij({ backend: { get: () => ({ buffer: {}, texture: {} }) } }), 0); klatka(kadr, 14); assert.ok(H.siatki[1].visible);
});
