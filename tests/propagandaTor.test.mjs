// Ekrany na torze szybkiego ruchu: rozstawienie arkuszy, hasła w polach między filarami, treść jadąca z platformą i pudła rozmycia ruchu.
import './helpers/bezKarty.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three/webgpu';
import { uniform } from 'three/tsl';
import { EKRANY_TORU, TASMY_FRAKCJI, TRESCI_CIAGOW } from '../src/data/propagandaCiagi.js';
import { NUMERY_TRESCI, REKORD } from '../src/game/propaganda/ukladCiagow.js';
import { UkladToru } from '../src/game/propaganda/ukladToru.js';
import { EkranyToru, geometriaArkusza } from '../src/3d/propaganda/ekranyToru.js';
import { TASMA, zlozTasmy } from '../src/3d/propaganda/tasma.js';
import { TRESCI_MAX, materialCiagu, obrazyCiagow, uniformyCiagow } from '../src/3d/propaganda/materialyCiagow.js';
import { wczytajZestaw21 } from '../src/3d/tor21/zestaw21.js';
import { arkuszToru } from '../src/gra/propaganda/modul.js';
import { planOrbity21 } from '../src/game/ringStocznia/orbita21.js';
import { utworzTrase21, Z_TORU } from '../src/game/tor21/trasa21.js';
import { RozmycieRuchu } from '../src/3d/rozmycie/rozmycieRuchu.js';
import { MODELE_SZKIELETU } from '../src/okrety-szkielet/modele.js';

globalThis.self ??= globalThis;
globalThis.fetch = async (u) => { try { return new Response(readFileSync(u)); } catch { return new Response('', { status: 404 }); } };
const { opis, czesci } = await wczytajZestaw21(), HALA = { dlugosc: 1, gruboscBramy: 1, odRingu: 0, polowaObrysu: 1 };
/** Te same pola, które podaje obraz toru (`tor.ekrany`). */
const ekrany = [...czesci.values()].flatMap((c) => c.ekrany.map((e) => ({ id: c.id, strona: e.strona, u: e.u, siatka: e.siatka, przesla: Object.keys(opis.przesla).filter((n) => opis.przesla[n].includes(c.id)).map(Number) })));
const trasa = utworzTrase21(planOrbity21({ x: 0, y: 0, R: 5675000 }, { x: 1e9, y: 0 }, HALA).orbita), { o } = trasa, K = o.krok, hasla = (okret = 'Atlas', f = 'terra_nova') => zlozTasmy(f, { okret }).hasla, H = hasla();
function nowy(h = H) { const U = new UkladToru({ trasa, arkusze: ekrany.map(arkuszToru) }); U.ustawHasla(h, TASMA.W / TASMA.rzad); return U; }
const pasmo = (U, id, znak) => U.pasma.find((p) => p.d.id === id && p.znak === znak);
/** Hasła widoczne na pasie w [s1, s2]: [k, początek, koniec] w metrach toru. */
function napisy(U, p, h, s1, s2, prze = 0) { U._fazy(); const w = [], u0 = U.miejsce(p, s1) + prze / p.P; h[p.c.tasma].forEach((q, k) => { for (let i = -3; i <= 3; i++) { const s = s1 + p.znak * (q.x + i - u0) * p.P, pol = q.pol * p.P; if (s + pol > s1 && s - pol < s2) w.push([k, s - pol, s + pol]); } }); return w; }
// `prze` — własne przesunięcie pola na postoju
/** Jazda ze stałą prędkością klatkami `dt`. */
function jedz(U, s, v, czas, dt = 1 / 60) { for (let t = 0; t < czas - 1e-9; t += dt) { s += v * dt; U.ruch(s, v, dt); } return s; }

test('arkusze: Akwedukt od strony kosmosu, tunel i nawa z obu stron, każdy na przęśle z zestawu', () => {
  const U = nowy(); U.ustaw(800 * K, true, Infinity, 300 * K);
  const ile = (id) => U.rodzaje.filter((r) => r.nazwa.startsWith(id)).reduce((a, r) => a + r.n, 0), z = (re) => Object.values(opis.przesla).filter((ids) => ids.some((id) => re.test(id))).length;
  assert.equal(ile('akwedukt'), z(/^akwedukt-przeslo$/)); assert.equal(ile('tunel'), 2 * z(/^tunel-struna-/)); assert.equal(ile('nawa'), 2 * z(/^tunel-akwedukt-(nawa|studnia|przy-rampie)$/));
  assert.ok(U.rodzaje.length <= 10, `rysunki ${U.rodzaje.length}`); assert.equal(U.pasma.length, 13, 'pięć pasów i osiem tarasów zejścia');
  assert.ok(Object.keys(NUMERY_TRESCI).length <= TRESCI_MAX); for (const s of EKRANY_TORU.strefy) for (const t of Object.values(s.tresc)) assert.ok(TRESCI_CIAGOW[t], t);
});

test('obraz leży dokładnie na arkuszach toru, przodem do pasa, z czytaniem od lewej do prawej', () => {
  const U = nowy(); U.ustaw(900 * K, true, Infinity, 200 * K); const v = new THREE.Vector3(), w = new THREE.Vector3(); let najg = 0;
  U.rodzaje.forEach((r) => { for (let i = 0; i < r.n; i++) {
    const d = r.dane.subarray(i * REKORD, (i + 1) * REKORD), s = d[5] * d[4] + U.s0, n = Math.round(s / K - .5), e = ekrany.find((q) => q.przesla.includes(n) && q.strona === d[5]), g = geometriaArkusza(r), P = g.attributes.position, L = g.attributes.lico, a = o.kat - s / o.r, c = Math.cos(d[3]), t = Math.sin(d[3]);
    for (const k of [0, 1, P.count - 2, P.count - 1]) {
      v.fromBufferAttribute(P, k); const x = v.x * c - v.y * t + d[0], y = v.x * t + v.y * c + d[1], z = v.z + d[2];
      let naj = 1e9; for (let j = 0; j < e.siatka.pos.length; j += 3) { const q = e.siatka.pos, X = q[j] * Math.sin(a) + (o.r + q[j + 1]) * Math.cos(a) - U.x0, Y = -q[j] * Math.cos(a) + (o.r + q[j + 1]) * Math.sin(a) - U.y0, u = e.siatka.uv; const od = Math.hypot(X - x, Y - y, q[j + 2] + Z_TORU - z); if (od < naj) { naj = od; if (od < 1.1) { assert.ok(Math.abs(u[j / 3 * 2] - L.getX(k)) < .6, 'metry czytania'); assert.ok(Math.abs(u[j / 3 * 2 + 1] - L.getY(k)) < .01, 'dół i góra'); } } }
      najg = Math.max(najg, naj);
    }
    // normalna patrzy na oś toru, a trójkąt jest z tej samej strony
    w.fromBufferAttribute(g.attributes.normal, 0); const rad = (w.x * c - w.y * t) * Math.cos(a) + (w.x * t + w.y * c) * Math.sin(a); assert.ok(rad * d[5] < -.95, 'przód ku osi');
    const T = [0, 1, 2].map((k) => new THREE.Vector3().fromBufferAttribute(P, g.index.getX(k))), nt = T[1].sub(T[0]).cross(T[2].sub(T[0])).normalize(); assert.ok(nt.dot(w) > .99);
  } });
  assert.ok(najg < 1.1, `rogi rozjechane o ${najg} m`);
});

test('tunel to jeden ciągły pas, a litery gasną tylko przy portalu, przy bramie i przy filarach', () => {
  const U = nowy(), pelne = (n, strona) => { const m = U.wgPrzesla.get(n).find((q) => q.a.strona === strona); return U.rodzaje[m.rodzaj].pelne; };
  assert.deepEqual(pelne(900, 1), [true, true]); assert.deepEqual(pelne(901, -1), [true, true]); assert.deepEqual(pelne(858, 1), [false, true]); assert.deepEqual(pelne(858, -1), [true, false]);
  assert.deepEqual(pelne(972, 1), [true, false]); assert.deepEqual(pelne(972, -1), [false, true]); assert.deepEqual(pelne(980, 1), [false, false]); assert.deepEqual(pelne(750, 1), [false, false]);
  for (const znak of [1, -1]) { const p = pasmo(U, 'tunel', znak); assert.ok(Math.abs(p.sOd - trasa.sB) < 1 && p.sDo < 973 * K); }
  // współrzędna czytania nie skacze na styku przęseł
  U.ustaw(900 * K, true, Infinity, 20 * K); for (const znak of [1, -1]) { const r = []; for (const q of U.rodzaje) for (let i = 0; i < q.n; i++) if (q.dane[i * REKORD + 5] === znak && q.u[1] - q.u[0] > 1800) r.push(q.dane[i * REKORD + 4]); r.sort((a, b) => a - b); for (let i = 1; i < r.length; i++) assert.ok(Math.abs(r[i] - r[i - 1] - K) < .02); }
});

test('na postoju każde pole między filarami pokazuje jedno całe hasło, z nazwą każdego okrętu', () => {
  for (const [f, okret] of Object.values(MODELE_SZKIELETU).map((m) => ['terra_nova', m.nazwa])) {
    const h = hasla(okret, f), U = nowy(h); let s = 800.3 * K; U.ustaw(s, true, Infinity, 40 * K); U.ruch(s, 0, 1 / 60); s = jedz(U, s, 0, 20);
    for (const p of U.pasma.filter((q) => q.d.pola)) for (let n = p.d.od; n < p.d.od + 12; n++) {
      const q = U.wgPrzesla.get(n)?.find((w) => w.a.strona === p.znak); if (!q) continue; const a = (n + .5) * K - 842, zanik = 1.15 * p.wys, w = napisy(U, p, h, a + zanik * .3, a + 1684 - zanik * .3, q.prze);
      assert.equal(w.length, 1, `${f} ${okret} ${p.d.id} ${n}: ${w.length} haseł`); assert.ok(w[0][1] > a + zanik && w[0][2] < a + 1684 - zanik, `${f} ${okret} ${p.d.id}: hasło wchodzi w gasnący brzeg pola ${(w[0][1] - a - zanik).toFixed(0)} ${(a + 1684 - zanik - w[0][2]).toFixed(0)}`);
    }
    // trójka pól między rozetami czyta się po kolei: witaj, nazwa okrętu, wolna droga
    { const p = pasmo(U, 'akwedukt', 1); assert.deepEqual([749, 750, 751, 753].map((n) => { const q = U.wgPrzesla.get(n)[0], a = (n + .5) * K - 600; return napisy(U, p, h, a, a + 1200, q.prze)[0][0]; }), [0, 1, 2, 0]); }
  }
});

test('w pędzie treść jedzie z okrętem i powoli zostaje w tyle, tak samo przy 60 i 240 klatkach', () => {
  const { dryf } = EKRANY_TORU;
  for (const [dt, v] of [[1 / 60, 30000], [1 / 240, 30000], [1 / 60, 90000], [1 / 144, 90000]]) {
    const U = nowy(), s = 975 * K; U.ruch(s, v, dt); const przed = U.pasma.map((p) => s - p.od), s1 = jedz(U, s, v, 1, dt);
    U.pasma.forEach((p, i) => assert.ok(Math.abs(s1 - p.od - przed[i] - dryf) < 1e-3, `${p.d.id} ${dt}: ${(s1 - p.od - przed[i]).toFixed(3)}`));
    assert.ok(Math.abs(U.vTresci - (v - dryf)) < 1e-6);
  }
});

test('ruszanie, hamowanie i pauza: miejsce taśmy pod okiem nigdy nie skacze', () => {
  const U = nowy(); let s = 760 * K, v = 0; U.ustaw(s, true, Infinity, 40 * K); U.ruch(s, 0, 1 / 60); const stare = U.pasma.map((p) => p.od); let naj = 0;
  for (let k = 0; k < 60 * 26; k++) { v = k < 600 ? Math.min(30000, v + 50) : Math.max(0, v - 50); const ds = v / 60; s += ds; U.ruch(s, v, 1 / 60); U.pasma.forEach((p, i) => { if (s > p.sOd - EKRANY_TORU.przed) { const d = p.od - stare[i]; assert.ok(d > -6 && d < ds + 6, `${p.d.id} przy ${v} m/s: ${d}`); if (v > 3000) naj = Math.max(naj, Math.abs(d - ds)); } stare[i] = p.od; }); }
  assert.ok(naj < 3, `w pędzie napis ucieka o ${naj.toFixed(2)} m na klatkę`);
  const przed = U.pasma.map((p) => p.od); U.ruch(s, 0, 0); U.ruch(s, 0, 0); assert.deepEqual(U.pasma.map((p) => p.od), przed, 'pauza');
  // zmiana sektora oka przestawia początek rekordów, nie miejsce taśmy na ścianie
  const p = pasmo(U, 'tunel', 1), m = () => { U._fazy(); return U.miejsce(p, 880.2 * K); }; U.ustaw(870 * K, true, Infinity, 40 * K); const a = m(); U.ustaw(893 * K, true, Infinity, 40 * K); const d = Math.abs(m() - a); assert.ok(Math.min(d, 1 - d) < 1e-9);
});

test('na wjeździe do każdej strefy pierwsze hasło stoi tam, gdzie gracz je czyta', () => {
  const U = nowy(); for (const v of [30000, 90000]) for (const p of U.pasma) {      // na Akwedukt wjeżdża się z 90 km/s
    let s = p.sOd - 60000; U.ustaw(s, true, Infinity, 40 * K); U.ruch(s, v, 1 / 60); s = jedz(U, s, v, 60000 / v); const w = napisy(U, p, H, s + p.d.czolo - 1500, s + p.d.czolo + 4000).filter((q) => q[0] === 0).map((q) => q[1] - s - p.d.czolo), bliski = w.sort((a, b) => Math.abs(a) - Math.abs(b))[0];
    assert.ok(bliski < 60 && bliski > -500, `${p.d.id} ${p.znak}: bliższy brzeg hasła ${bliski}`);
  }
});

test('zejście: pas na każdym tarasie, na swojej wysokości, z jedną fazą i literami gasnącymi na końcu tarasu', () => {
  const U = nowy(), z = pasmo(U, 'zejscie', 1), tarasy = U.pasma.filter((p) => p.d.id === 'zejscie').sort((a, b) => a.sOd - b.sOd); assert.equal(tarasy.length, 8); assert.ok(tarasy.every((p, i) => !i || p.z < tarasy[i - 1].z - 200), 'coraz niżej');
  let s = 158.4672 * K, v = 0; U.ustaw(s, true, 0, 36 * K); assert.equal(U.rodzaje.reduce((a, r) => a + r.n, 0), 23); U.ruch(s, 0, 1 / 60);
  for (let k = 0; k < 60 * 14; k++) { v = Math.min(30000, v + 40); s += v / 60; U.ruch(s, v, 1 / 60); } for (const p of tarasy) { assert.equal(p.faza, tarasy[0].faza); assert.equal(p.od, z.od); assert.ok(!p.wzor || p.wzor === tarasy[0]); }
  const pelne = (n) => U.rodzaje[U.wgPrzesla.get(n)[0].rodzaj].pelne; assert.deepEqual([160, 161, 162, 163, 164, 165, 182].map(pelne), [[false, true], [true, false], [false, true], [true, true], [true, false], [false, true], [true, false]]);
  const S = { x: 0, y: 0 }, p = trasa.poza(168 * K, 0, 575, {}), a = p.kurs, cam = { position: p, przod: [Math.cos(a), Math.sin(a), 0], prawo: [Math.sin(a), -Math.cos(a), 0], gora: [0, 0, 1], fov: 60, aspect: 3.56 }; U.ruch(168 * K, 12000, 1 / 60); U.ustaw(168 * K, true, 0, 36 * K); const ile = U.pudla({ bryla() {} }, S, cam); assert.ok(ile > 1 && ile <= 14, `pudła ${ile}`);
});

test('w pędzie arkusz tunelu wysuwa się przed listwy ramy, na postoju wraca za nie', () => {
  const U = nowy(), n = 900, m = U.wgPrzesla.get(n).find((q) => q.znak > 0), r = U.rodzaje[m.rodzaj], bok = () => { U.ustaw(n * K, true, Infinity, 3 * K); const d = r.dane, i = [...Array(r.n).keys()].find((j) => d[j * REKORD + 5] > 0 && Math.abs(d[j * REKORD + 4] - m.s + U.s0) < 1) * REKORD; return [Math.hypot(d[i] + U.x0, d[i + 1] + U.y0) - o.r, d[i + 2] - Z_TORU - U.pasma[m.pasmo].z]; };
  U.ruch(n * K, 0, 1 / 60); const a = bok(); assert.ok(Math.hypot(...a) < .01); U.ruch(n * K, 30000, 1 / 60); const b = bok(); assert.ok(b[0] < -2.2 && Math.abs(Math.hypot(...b) - 2.4) < .02, 'ku osi toru'); U.ruch(n * K, 0, 1 / 60); assert.ok(Math.hypot(...bok()) < .01);
});

test('widok: z rampy tunel tylko blisko, z tunelu bez Akweduktu, bez toru nic', () => {
  const U = nowy(), ile = () => U.rodzaje.reduce((a, r) => a + r.n, 0); U.ustaw(998 * K, false, 16000, 36 * K); assert.ok(ile() > 6 && ile() < 30); U.ustaw(998 * K, false, 0, 36 * K); assert.equal(ile(), 0);
  U.ustaw(860 * K, false, Infinity, 36 * K); const t = ile(); assert.equal(U.ustaw(860 * K, false, Infinity, 36 * K), false); U.ustaw(860 * K, true, Infinity, 36 * K); assert.ok(ile() > t);
});

test('pudła rozmycia obejmują pas z jadącą treścią i nie sięgają listew ramy', () => {
  const S = { x: 3e6, y: -2e6 }, kadr = (n, cofnij = 3249, w = 1.78) => { const p = trasa.poza(n * K - cofnij, 0, 575, {}), a = p.kurs, sk = Math.sin(-.1), ck = Math.cos(.1); return { position: { x: p.x + S.x, y: p.y + S.y, z: p.z }, przod: [Math.cos(a) * ck, Math.sin(a) * ck, sk], prawo: [Math.sin(a), -Math.cos(a), 0], gora: [-Math.cos(a) * sk, -Math.sin(a) * sk, ck], fov: 50, aspect: w }; };
  for (const [n, id] of [[800, 'akwedukt'], [900, 'tunel'], [985, 'nawa'], [857, 'tunel'], [971, 'nawa']]) for (const asp of [1.78, 3.56]) {
    const U = nowy(); U.ruch(n * K, 20000, 1 / 60); U.ustaw(n * K, true, Infinity, 36 * K); const pud = [], cam = kadr(n, 3249, asp); U.pudla({ bryla: (...q) => pud.push([...q.slice(0, 3), [...q[3]], ...q.slice(4)]) }, S, cam);
    assert.ok(pud.length > 0 && pud.length <= 9, `${id} ${n}: ${pud.length} pudeł`); assert.ok(pud.every((q) => Math.abs(Math.hypot(q[7], q[8]) - U.vTresci) < 1e-6 && !q[10]));
    const wPudle = (x, y, z) => pud.some((q) => { const d = [x + S.x - q[0], y + S.y - q[1], z - q[2]], M = q[3]; return [0, 1, 2].every((k) => Math.abs(d[0] * M[k] + d[1] * M[3 + k] + d[2] * M[6 + k]) <= q[4 + k] + 1e-6); });
    for (const p of U.pasma.filter((q) => q.d.id === id)) for (let s = Math.max(p.sOd, n * K + 2000); s < Math.min(p.sDo, n * K + 27000); s += 333) for (const g of [-.49, 0, .49]) {
      const a = o.kat - s / o.r, w = p.znak * (p.d.listwy ?? 0), r = o.r + p.bok + g * p.wys * p.gora[0] - p.gora[1] * w, z = Z_TORU + p.z + g * p.wys * p.gora[1] + p.gora[0] * w; assert.ok(wPudle(r * Math.cos(a), r * Math.sin(a), z), `${id}: treść poza pudłem przy ${s - n * K}`);
      // listwy ramy tunelu stoją 2,2 m przed arkuszem (normalna do przodu: −gz, gy razy strona)
      const przed = (d) => { const q = r - p.znak * p.gora[1] * d; return wPudle(q * Math.cos(a), q * Math.sin(a), z + p.znak * p.gora[0] * d); }; assert.ok(przed(1.1), 'zapas na dokładność głębi'); if (s < n * K - 3249 + 5400) assert.ok(!przed(2.15), `pudło sięga listew ramy przy ${(s - n * K).toFixed(0)}`);
    }
  }
  const U = nowy(); U.ustaw(900 * K, true, Infinity, 36 * K); U.ruch(900 * K, 0, 1 / 60); assert.equal(U.pudla({ bryla: () => assert.fail('na postoju bez pudeł') }, S, kadr(900)), 0);
  assert.ok(RozmycieRuchu);
});

test('obraz: siatki na materiale ciągów, fazy we wspólnych tablicach, listy tylko przy zmianie sektora', () => {
  const E = new EkranyToru({ uklad: new UkladToru({ trasa, arkusze: ekrany.map(arkuszToru) }), srodek: { x: 5, y: 7 } }).zbuduj(new THREE.MeshBasicMaterial()), C = uniformyCiagow(); E.ustawHasla(H); E.dodajDo(new THREE.Group());
  E.klatka(900 * K, null); assert.equal(E.grupa.visible, false); const W = { odkryty: true, tunel: Infinity, zasieg: 66000 }; E.klatka(900 * K, W); assert.ok(E.widac && E.stan.rysunki <= 2 && E.stan.moduly === 138, JSON.stringify(E.stan)); E.klatka(900.2 * K, W); assert.equal(E.stan.przebudowy, 1);
  E.uklad.ruch(900 * K, 30000, 1 / 60); E.fazy(C); assert.equal(C.ped.value, 1); E.fazy(C, 'alarm'); assert.ok(E.uklad.pasma.every((p) => p.hasla === H.alarm), 'alarm środkuje własne hasła'); E.fazy(C); assert.ok(E.uklad.pasma.every((p) => p.hasla === H[p.c.tasma])); for (const p of E.uklad.pasma) { const B = C.w.bieg[p.tresc]; assert.ok(B.x >= 0 && B.x < 1 && B.x === B.y && Math.abs(B.z * p.P - 1) < 1e-12); }
});

test('WGSL: ten sam graf buduje się dla modułu kanału i dla arkusza toru z kryciem liter', () => {
  const canvas = { width: 1, height: 1, style: {}, addEventListener() {}, removeEventListener() {}, getContext() { return null; } }, r = new THREE.WebGPURenderer({ canvas }); r.hasFeature = () => false;
  const tex = () => new THREE.DataTexture(new Uint8Array(4), 1, 1), U = { slonce: uniform(new THREE.Vector3(0, 0, 1)), zegar: uniform(0), noc: uniform(1), dzien: uniform(1) }, C = uniformyCiagow(), m = materialCiagu({ obrazy: obrazyCiagow({ tasma: tex(), pano: tex(), flota: tex() }), C, U });
  const kod = (kLica) => { const zw = (k) => new THREE.BufferAttribute(new Float32Array(3 * k), k), b = new THREE.InstancedInterleavedBuffer(new Float32Array(16), 8, 1), g = new THREE.InstancedBufferGeometry(); for (const [n, a] of Object.entries({ position: zw(3), normal: zw(3), lico: zw(kLica), osadzenie: new THREE.InterleavedBufferAttribute(b, 4, 0), tresc: new THREE.InterleavedBufferAttribute(b, 4, 4) })) g.setAttribute(n, a); const q = r.backend.createNodeBuilder(new THREE.Mesh(g, m), r); q.material = m; q.scene = new THREE.Scene(); q.camera = new THREE.PerspectiveCamera(); q.context.material = m; q.build(); return q; };
  const kanal = kod(3), tor = kod(4); assert.match(kanal.vertexShader, /vec4<f32>\( ?lico, 1\.0 ?\)/, 'moduł kanału ma pełne litery'); assert.match(tor.vertexShader, /lico : vec4<f32>/);
  for (const q of [kanal, tor]) { assert.doesNotMatch(q.fragmentShader + q.vertexShader, /undefined|NaN/); assert.ok([...q.fragmentShader.matchAll(/var<uniform>/g)].length <= 12); assert.ok([...q.fragmentShader.matchAll(/texture_2d<f32>/g)].length <= 16); }
  assert.equal(kanal.fragmentShader, tor.fragmentShader, 'jeden shader pikseli');
});

test('każda frakcja ma hasła toru', () => { for (const f of Object.keys(TASMY_FRAKCJI)) for (const s of EKRANY_TORU.strefy) for (const t of Object.values(s.tresc)) assert.ok(TASMY_FRAKCJI[f][TRESCI_CIAGOW[t].tasma]?.length, `${f} ${t}`); });
