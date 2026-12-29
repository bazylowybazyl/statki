// Ekrany na czołach miast (Brama i Klif toru): obraz na arkuszach zestawu, całe hasła na środku ekranu, reakcje i ten sam graf co ciągi miasta.
import './helpers/bezKarty.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three/webgpu';
import { uniform } from 'three/tsl';
import { EKRANY_CZOL, TASMY_CZOL } from '../src/data/propagandaCiagi.js';
import { UkladCzol } from '../src/game/propaganda/ukladCzol.js';
import { EkranyCzol } from '../src/3d/propaganda/ekranyCzol.js';
import { TASMA, zlozTasmy } from '../src/3d/propaganda/tasma.js';
import { materialCiagu, obrazyCiagow, uniformyCiagow } from '../src/3d/propaganda/materialyCiagow.js';
import { wczytajZestaw21 } from '../src/3d/tor21/zestaw21.js';
import { arkuszCzola } from '../src/gra/propaganda/modul.js';
import { planOrbity21 } from '../src/game/ringStocznia/orbita21.js';
import { utworzTrase21, Z_TORU } from '../src/game/tor21/trasa21.js';

globalThis.self ??= globalThis;
globalThis.fetch = async (u) => { try { return new Response(readFileSync(u)); } catch { return new Response('', { status: 404 }); } };
const { opis, czesci } = await wczytajZestaw21(), HALA = { dlugosc: 1, gruboscBramy: 1, odRingu: 0, polowaObrysu: 1 };
const ekrany = [...czesci.values()].filter((c) => c.czolo).flatMap((c) => c.ekrany.map((e) => ({ czolo: c.czolo, nazwa: e.nazwa, przesloCzola: opis.czola[c.czolo].przeslo, siatka: e.siatka })));
const trasa = utworzTrase21(planOrbity21({ x: 0, y: 0, R: 5675000 }, { x: 1e9, y: 0 }, HALA).orbita), { o } = trasa, S = { x: 3e6, y: -2e6 };
const uklad = () => new UkladCzol({ o, arkusze: ekrany.map(arkuszCzola), tasma: TASMA }), tex = () => new THREE.DataTexture(new Uint8Array(4), 1, 1), SWIATLO = { slonce: uniform(new THREE.Vector3(0, 0, 1)), zegar: uniform(0), noc: uniform(1), dzien: uniform(1) };
function obraz(frakcja = 'terra_nova') { const E = new EkranyCzol({ uklad: uklad(), srodek: S }), C = uniformyCiagow(); E.zbuduj({ obrazy: obrazyCiagow({ tasma: tex(), pano: tex(), flota: tex() }), C, U: SWIATLO, frakcja }); E.dodajDo(new THREE.Group()); return E; }
/** Oko `d` metrów przed czołem, `bok` w stronę kosmosu. */
const oko = (q, d, bok = 0) => { const c = q.x / o.r, t = q.y / o.r; return { x: S.x + q.x + q.nx * d + c * bok, y: S.y + q.y + q.ny * d + t * bok, z: Z_TORU + 600 }; };

test('każdy ekran Bramy i Klifu z zestawu ma treść i hasło w każdej frakcji', () => {
  const U = uklad(); assert.equal(U.ekrany.length, 9); assert.deepEqual(U.czola.map((q) => q.nazwa), ['brama', 'klif']);
  for (const e of ekrany) assert.ok(EKRANY_CZOL[e.czolo][e.nazwa], e.nazwa); for (const [f, T] of Object.entries(TASMY_CZOL)) for (const e of U.ekrany) assert.ok(T[e.nazwa]?.length, `${f} ${e.nazwa}`);
});

test('obraz leży na arkuszach, przodem do toru, i czyta się od lewej do prawej', () => {
  const U = uklad(), P = (q, i) => { const c = Math.cos(q.obrot), s = Math.sin(q.obrot); return [q.x + q.pos[i] * c - q.pos[i + 1] * s, q.y + q.pos[i] * s + q.pos[i + 1] * c, q.pos[i + 2]]; };
  for (const q of U.czola) {
    let k = 0; const c = q.x / o.r, t = q.y / o.r; assert.ok(Math.abs(q.nx * c + q.ny * t) < 1e-9);
    // te same punkty co w zestawie, w osiach toru: X wzdłuż stycznej (t, −c), Y od planety
    const wzor = ekrany.filter((w) => w.czolo === q.nazwa).flatMap((e) => { const p = e.siatka.pos, w = []; for (let i = 0; i < p.length; i += 3) w.push([q.x + p[i] * t + p[i + 1] * c, q.y - p[i] * c + p[i + 1] * t, p[i + 2] + Z_TORU]); return w; });
    for (let i = 0; i < q.pos.length; i += 3) { const a = P(q, i); if (wzor.some((b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < .02)) k++; } assert.equal(k, q.pos.length / 3);
    // trójkąty licem do patrzącego, U rośnie w jego prawo
    for (let i = 0; i < q.idx.length; i += 3) { const [a, b, d] = [0, 1, 2].map((j) => new THREE.Vector3(...P(q, 3 * q.idx[i + j]))), n = b.clone().sub(a).cross(d.clone().sub(a)).normalize(); assert.ok(n.x * q.nx + n.y * q.ny > .999); }
    for (let i = 0; i < q.idx.length; i += 3) for (const j of [1, 2]) { const a = q.idx[i], b = q.idx[i + j], du = q.lico[4 * b] - q.lico[4 * a]; if (q.tresc[4 * a + 2] !== q.tresc[4 * b + 2]) assert.fail('trójkąt między ekranami'); const A = P(q, 3 * a), B = P(q, 3 * b), w = (B[0] - A[0]) * -q.ny + (B[1] - A[1]) * q.nx; if (Math.abs(du) > 100 && Math.abs(w) > 2 * Math.abs(B[2] - A[2])) assert.ok(du * w > 0, 'kierunek czytania'); }
  }
});

test('hasła są całe, wewnątrz ekranu, środkowe dokładnie na osi, a litery nie zgniecione', () => {
  for (const f of Object.keys(TASMY_CZOL)) { const E = obraz(f); for (const e of E.uklad.ekrany) {
    const h = E.zlozone.hasla[e.nazwa], pol = e.dlugosc / 2 / TASMA.W; assert.equal(h.length, TASMY_CZOL[f][e.nazwa].length);
    for (const q of h) assert.ok(Math.abs(q.x - .5) + q.pol < pol - 20 / TASMA.W, `${f} ${e.nazwa}: hasło wychodzi za ekran`);
    if (e.d.pola) e.d.pola.forEach(([a, b], i) => { assert.equal(e.d.pola.length, h.length); const s = (h[i].x - .5) / e.u, p = h[i].pol / e.u; assert.ok(s - p > a + 20 && s + p < b - 20, `${f} ${e.nazwa}: hasło ${i} zachodzi za wieżę`); });
    if (h.length === 1) assert.ok(Math.abs(h[0].x - .5) < 1e-9); assert.ok(e.rozciag >= 1 && e.rozciag < 1.4, `${e.nazwa} rozciągnięcie ${e.rozciag}`);
    const naScianie = h[0].pol * 2 / e.u; assert.ok(naScianie < e.szer && Math.abs(e.u * e.szer - e.dlugosc / TASMA.W) < 1e-9);
  } }
});

test('własna taśma: rząd bez zawijania, a taśma miasta bez zmian', () => {
  const E = obraz(), { dane, W, H, hasla } = E.zlozone; assert.equal(H, TASMA.rzad * 11); const nr = E.rzedy.indexOf('okno-panoramy-2'), e = E.uklad.ekrany[nr];
  let poza = 0; for (let j = 0; j < TASMA.rzad; j++) for (const i of [0, 100, Math.floor(W / 2 - e.dlugosc / 2), Math.ceil(W / 2 + e.dlugosc / 2), W - 1]) if (dane[((nr * TASMA.rzad + j) * W + i) * 4]) poza++; assert.equal(poza, 0, 'litery poza ekranem');
  const M = zlozTasmy('terra_nova', { tylko: ['praca'] }); assert.equal(M.H, TASMA.rzad * TASMA.rzedow); assert.ok(M.hasla.praca.length >= 2 && hasla.praca === undefined);
});

test('widać je od strony toru, z daleka stoją przed ścianą, w tunelu i na rampie wcale', () => {
  const E = obraz(), [B, Kl] = E.uklad.czola, ktore = () => E.siatki.map((s) => s.visible); E.klatka(oko(Kl, 30000), true); assert.deepEqual(ktore(), [false, true]); const blisko = Math.hypot(E.siatki[1].position.x - S.x - Kl.x, E.siatki[1].position.y - S.y - Kl.y); assert.ok(blisko < 1);
  E.klatka(oko(Kl, 300000), true); const d = Math.hypot(E.siatki[1].position.x - S.x - Kl.x, E.siatki[1].position.y - S.y - Kl.y); assert.ok(d > 60 && d <= 150); E.klatka(oko(B, 20000), true); assert.deepEqual(ktore(), [true, false]); E.klatka(oko(B, -20000), true); assert.deepEqual(ktore(), [false, false]);
  E.klatka(oko(Kl, 30000), false); assert.equal(E.widac, false); assert.deepEqual(ktore(), [false, false]);
});

test('napisy stoją, płynie tylko flota i krajobraz; alarm i zwycięstwo wchodzą, gdzie się mieszczą', () => {
  const E = obraz(), w = E.C.w, kopia = (k) => w[k].map((v) => v.toArray()); E.klatka(oko(E.uklad.czola[1], 9000), true); E.krok(10, null, null, 1); const a = kopia('bieg'), r = kopia('ruch'); E.krok(17, null, null, 1); assert.deepEqual(kopia('bieg'), a); assert.notDeepEqual(kopia('ruch'), r);
  E.krok(20, null, 'zwyciestwo', 1); const wiersze = E.uklad.ekrany.map((e, i) => w.pas[i].x); assert.ok(wiersze.includes(10)); E.uklad.ekrany.forEach((e, i) => assert.equal(wiersze[i], E.miesci[i] ? 10 : i)); assert.ok(E.miesci[E.rzedy.indexOf('belka-nad-portalami')]);
  E.krok(30, { s: E.uklad.czola[1].s - 5000, t0: 28 }, null, 1); assert.ok(Math.abs(E.C.alarm.value.x + 5000) < 1e-3 && E.C.alarm.value.z === 9); const pol = E.zlozone.hasla.alarm[0].pol * TASMA.W; for (const e of E.uklad.ekrany) assert.ok(pol < e.dlugosc / 2 - 10, `ALARM na ${e.nazwa}`);
  E.krok(40, null, null, 1); assert.equal(E.C.alarm.value.y, -1); E.uklad.ekrany.forEach((e, i) => assert.equal(w.pas[i].x, i));
});

test('WGSL: ten sam shader co ciągi miasta poza liczbą rzędów taśmy', () => {
  const canvas = { width: 1, height: 1, style: {}, addEventListener() {}, removeEventListener() {}, getContext() { return null; } }, r = new THREE.WebGPURenderer({ canvas }); r.hasFeature = () => false; const E = obraz();
  const kod = (s) => { const q = r.backend.createNodeBuilder(s, r); q.material = s.material; q.scene = new THREE.Scene(); q.camera = new THREE.PerspectiveCamera(); q.context.material = s.material; q.build(); return q; };
  const a = kod(E.siatki[0]), b = kod(E.siatki[1]), miasto = kod(new THREE.Mesh(E.siatki[0].geometry, materialCiagu({ obrazy: obrazyCiagow({ tasma: tex(), pano: tex(), flota: tex() }), C: uniformyCiagow(), U: SWIATLO }))); assert.equal(a.fragmentShader, b.fragmentShader); assert.equal(a.vertexShader, b.vertexShader);
  assert.doesNotMatch(a.fragmentShader, /undefined|NaN/); assert.ok(Math.abs(a.fragmentShader.split('\n').length - miasto.fragmentShader.split('\n').length) <= 2); assert.ok([...a.fragmentShader.matchAll(/texture_2d<f32>/g)].length <= 16);
});
