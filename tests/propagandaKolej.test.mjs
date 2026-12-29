// Tablice szybkiej kolei i zapowiedzi w kanale: ekrany stacji, portali i komór na swoich miejscach, przodem do patrzącego, treść z celów i kolejki, tunel pod miastem A i głowice żeber.
import './helpers/bezKarty.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three/webgpu';
import { uniform } from 'three/tsl';
import { TRESCI_CIAGOW } from '../src/data/propagandaCiagi.js';
import { FRAKCJE_PROPAGANDY } from '../src/data/propaganda.js';
import { NUMERY_TRESCI, UkladCiagow } from '../src/game/propaganda/ukladCiagow.js';
import { UkladToru } from '../src/game/propaganda/ukladToru.js';
import { OBRAZ_TABLIC, POLA, TABLICE, trescTablic, ukladTablic } from '../src/game/propaganda/ukladKolei.js';
import { EkranyKolei, rysujTablice } from '../src/3d/propaganda/ekranyKolei.js';
import { TASMA, zlozTasmy } from '../src/3d/propaganda/tasma.js';
import { rozwiniecie21 } from '../src/game/ringStocznia/dzielnice21.js';
import { wczytajZestaw21 } from '../src/3d/tor21/zestaw21.js';
import { wczytajTor21 } from '../src/3d/tor21/tor21.js';
import { arkuszToru, tablicaToru, zapowiedziKolei } from '../src/gra/propaganda/modul.js';
import { ringZKoleja } from './helpers/skrajniaRingu21.mjs';

globalThis.self ??= globalThis;
const zPliku = async (u) => { try { return new Response(readFileSync(u)); } catch { return new Response('', { status: 404 }); } }; globalThis.fetch = zPliku;
const { T, o } = ringZKoleja('Ziemia'), siec = T.siec, K = o.krok, S = { x: 3e6, y: -2e6 };
const tor = await wczytajTor21({ trasa: T, uklad: { srodekRingu: S, poczatek: { x: S.x, y: S.y } }, slonce: uniform(new THREE.Vector3(.5, .3, .8)), tarcza: { x: 6e7, y: 3e7 }, zestaw: await wczytajZestaw21({ siec: true }) });
/** To samo co `lewa.ekrany()` obrazu pokładu, prosto z opisu zestawu. */
const opisLewej = JSON.parse(readFileSync(new URL('../assets/terra-nova/lewa21/lewa21.json', import.meta.url))), poklad = [];
for (const q of siec.lewa.odcinki) for (let k = q.przesla[0]; k <= q.przesla[1]; k++) siec.lewa.moduly(k, (id, s) => { const m = opisLewej.moduly[id]; if (m?.ekrany) poklad.push({ modul: id, odcinek: q.id, s, lista: m.ekrany.lista }); });
const cele = new Map(tor.ekrany.filter((e) => e.wMiescieA && e.nazwa === 'cel').map((e) => [e.id, e])), zToru = tor.miejscaEkranow().filter((m) => cele.has(m.id)).map((m) => tablicaToru(m, cele.get(m.id)));
const grupy = ukladTablic({ o, poklad, tor: zToru }), SWIATLO = { slonce: uniform(new THREE.Vector3(0, 0, 1)), zegar: uniform(0), noc: uniform(1), dzien: uniform(1) };
const tablice = () => new EkranyKolei({ grupy, pola: POLA, obraz: OBRAZ_TABLIC, tablice: TABLICE, srodek: S }).zbuduj({ U: SWIATLO, frakcja: 'terra_nova' });

test('pola obrazu tablic nie zachodzą na siebie i mają proporcje ekranów', () => {
  const P = Object.entries(POLA), prop = { odjazdy: 3, cel: 660 / 114, wylot: 1800 / 260, 'perony-lewo': 124 / 24, 'perony-prawo': 124 / 24, zejscie: 6.8 };
  for (const [n, [x, y, w, h]] of P) { assert.ok(x >= 0 && y >= 0 && x + w <= OBRAZ_TABLIC.W && y + h <= OBRAZ_TABLIC.H, n); assert.ok(Math.abs(w / h / prop[n] - 1) < .14, `${n}: ${w / h}`); for (const [m, [a, b, c, d]] of P) assert.ok(m === n || x + w <= a || a + c <= x || y + h <= b || b + d <= y, `${n} na ${m}`); }
});

test('znak stacji PORT, hale i portale mają tablice, na każdym odcinku i przodem do nadlatującego', () => {
  assert.deepEqual(grupy.map((g) => g.odcinek).sort(), ['M1', 'M2', 'M3', 'M4', 'M5', 'PORT']); assert.ok(zToru.filter((e) => e.id.startsWith('portal')).length >= 6, `portale ${zToru.length}`);
  const port = grupy.find((g) => g.odcinek === 'PORT'); let znak = 0, portal = 0;
  for (const g of grupy) for (let q = 0; q < g.ile; q++) {
    const P = (i) => new THREE.Vector3(...g.pos.slice(12 * q + 3 * i, 12 * q + 3 * i + 3)), n = new THREE.Vector3(...g.nor.slice(12 * q, 12 * q + 3)), prawo = P(1).sub(P(0)), gora = P(3).sub(P(0)), x = g.x + (P(0).x + P(2).x) / 2, y = g.y + (P(0).y + P(2).y) / 2, s = (o.kat - Math.atan2(y, x)) * o.r, bok = Math.hypot(x, y) - o.r;
    assert.ok(prawo.clone().cross(gora).normalize().dot(n) > .9999, 'licem do patrzącego, czyta się w prawo'); assert.ok(gora.z > 0); const [a, b, c] = g.idx.slice(6 * q, 6 * q + 3).map((i) => P(i - 4 * q)); assert.ok(b.sub(a).cross(c.sub(a)).dot(n) > 0);
    const uv = g.uv.slice(8 * q, 8 * q + 8); assert.ok(uv[2] > uv[0] && uv[7] > uv[1]); if (g !== port) continue;
    const kat = o.kat - s / o.r, wzdluz = n.x * Math.sin(kat) - n.y * Math.cos(kat); if (Math.abs(prawo.length() - 420) < 1) { znak++; assert.ok(Math.abs(s + 11000) < 200 && Math.abs(bok - 2000) < 2); } if (Math.abs(prawo.length() - 660) < 1) { portal++; assert.ok(wzdluz < -.99, 'tarcza patrzy na nadlatującego od stacji'); assert.ok(Math.abs(s - siec.stacje[0].dane.portal[0]) < 300 && Math.abs(bok - 2900) < 5, `portal ${s} ${bok}`); }
  }
  assert.equal(znak, 2, 'znak stacji z obu stron'); assert.equal(portal, 1);
});

test('treść: oba cele z czasem jazdy, kolejka albo platforma gracza; obraz zmienia się tylko z treścią', () => {
  const C = [{ id: 'PN', nazwa: 'Palma Nova', czas: 60.3, wybrany: true }, { id: 'dookola', nazwa: 'Dookoła, do portu', czas: 89.2, wybrany: false }], t = trescTablic({ cele: C, kolejka: { przede: 3, czas: 26 } });
  assert.deepEqual(t.odjazdy, [['PALMA NOVA', '1:01', false], ['DOOKOŁA', '1:30', false], ['KOLEJKA', '3', false]]); assert.deepEqual(t.cel, ['PALMA NOVA', '1:01']); assert.equal(t.wylot, 'PALMA NOVA');
  assert.deepEqual(trescTablic({ cele: C, kolejka: { przede: 2, czas: 23, faza: 'naprowadza' } }).odjazdy[2], ['TWOJA PLATFORMA', '0:25', true]); assert.equal(trescTablic({ cele: C, kolejka: { przede: 2, czas: 24, faza: 'naprowadza' } }).klucz, trescTablic({ cele: C, kolejka: { przede: 2, czas: 23, faza: 'naprowadza' } }).klucz);
  assert.deepEqual(trescTablic({ cele: C.map((c) => ({ ...c, wybrany: !c.wybrany })), kolejka: null }).cel, ['DOOKOŁA', '1:30']); assert.ok(trescTablic({}).odjazdy.length === 2);
  // rysunek mieści się w polach: kreski napisu nie wychodzą poza swoje pole na boki
  let pole = null, naj = 0; const c = new Proxy({}, { get: (_, k) => (k === 'rect' ? (x, y, w, h) => { if (Object.values(POLA).some((q) => q[0] === x && q[1] === y && q[2] === w && q[3] === h)) pole = [x, y, w, h]; } : k === 'moveTo' || k === 'lineTo' ? (x, y) => { naj = Math.max(naj, pole[0] - x, x - pole[0] - pole[2], pole[1] - y, y - pole[1] - pole[3]); } : () => {}), set: () => true });
  for (const f of Object.values(FRAKCJE_PROPAGANDY)) rysujTablice(c, trescTablic({ cele: C, kolejka: { przede: 2, czas: 24, faza: 'gotowy' } }), f, POLA, OBRAZ_TABLIC); assert.ok(naj <= 0, `litery ${naj.toFixed(0)} px za polem`);
});

test('tablice rysują się tylko w pobliżu, jednym rysunkiem na odcinek, a kanwa idzie na kartę najwyżej raz na sekundę', () => {
  const E = tablice(); E.dodajDo(new THREE.Group()); const p = T.poza(-18000, 0, 0, {}), oko = { x: S.x + p.x, y: S.y + p.y, z: 400 }; assert.ok(E.klatka(oko, true)); assert.deepEqual(E.siatki.filter((s) => s.visible).map((s) => s.name), ['Propaganda:Kolej:PORT']); assert.equal(E.klatka(oko, false), false);
  const d = T.poza(9e5, 0, 0, {}); assert.equal(E.klatka({ x: S.x + d.x, y: S.y + d.y, z: 0 }, true), false); assert.equal(E.krok(5, trescTablic({})), false, 'z daleka nic się nie rysuje');
  const kanwa = new Proxy({}, { get: () => () => {}, set: () => true }); E.c = kanwa; E.klatka(oko, true); assert.equal(E.krok(10, trescTablic({ kolejka: { przede: 1 } })), true); assert.equal(E.krok(10.4, trescTablic({ kolejka: { przede: 2 } })), false); assert.equal(E.krok(11.1, trescTablic({ kolejka: { przede: 2 } })), true); assert.equal(E.krok(20, trescTablic({ kolejka: { przede: 2 } })), false, 'ta sama treść'); E.dispose();
});

test('WGSL tablic buduje się z szybą ekranów miasta', () => {
  const canvas = { width: 1, height: 1, style: {}, addEventListener() {}, removeEventListener() {}, getContext() { return null; } }, r = new THREE.WebGPURenderer({ canvas }); r.hasFeature = () => false; const E = tablice(), s = E.siatki[0];
  const q = r.backend.createNodeBuilder(s, r); q.material = s.material; q.scene = new THREE.Scene(); q.camera = new THREE.PerspectiveCamera(); q.context.material = s.material; q.build(); assert.doesNotMatch(q.fragmentShader + q.vertexShader, /undefined|NaN/); assert.match(q.vertexShader, /vKoN/);
});

test('tunel pod miastem A ma pasy z obu stron, własną fazę i nie miesza się z tunelem pod Palma Nova', () => {
  const U = new UkladToru({ trasa: T, arkusze: tor.ekrany.filter((e) => !e.czolo && e.przesla.length).map(arkuszToru) }), H = zlozTasmy('terra_nova', { okret: 'Atlas' }).hasla; U.ustawHasla(H, TASMA.W / TASMA.rzad);
  const a = U.pasma.filter((p) => p.d.id === 'tunel-a'); assert.equal(a.length, 2); assert.ok(a.every((p) => p.sOd < 60000 && p.sDo > 156 * K)); const inne = U.pasma.filter((p) => p.d.id !== 'tunel-a').map((p) => p.tresc); assert.ok(a.every((p) => !inne.includes(p.tresc) && TRESCI_CIAGOW[Object.keys(NUMERY_TRESCI)[p.tresc]]));
  const ile = () => U.rodzaje.filter((r) => r.nazwa.startsWith('tunel-a')).reduce((q, r) => q + r.n, 0); U.ustaw(150000, false, 0, 90000, Infinity); assert.ok(ile() > 60, `${ile()}`); U.ustaw(150000, true, 0, 90000, 0); assert.equal(ile(), 0, 'z kanału nad tunelem ich nie widać');
  // napis stoi przy okręcie także w drodze powrotnej, gdy droga maleje
  let s = 250000; for (let i = 0; i < 120; i++) { s -= 26000 / 60; U.ruch(s, 26000, 1 / 60); } const m0 = U.miejsce(a[0], s); for (let i = 0; i < 30; i++) { s -= 26000 / 60; U.ruch(s, 26000, 1 / 60); } let r = Math.abs(U.miejsce(a[0], s) - m0); r = Math.min(r, 1 - r) * a[0].P; assert.ok(r < 200, `${r.toFixed(0)} m w pół sekundy`);
});

test('głowice żeber zapowiadają kolej przed każdym miejscem wezwania, a brzeg zapowiedzi jest bez liter', () => {
  const kolej = zapowiedziKolei(siec); assert.equal(kolej.length, 6); assert.deepEqual(zapowiedziKolei(null), []); const U = new UkladCiagow({ orbita: o, plan: rozwiniecie21(o), kolej }), nr = NUMERY_TRESCI.kolej, od = (k) => { const L = U.listy.Gzyms, w = []; for (let i = 0; i < L.n; i++) { const d = L.dane.subarray(8 * i, 8 * i + 8); if (d[6] === k && d[5] > 0) w.push(d[4] * d[5] + U.s0); } return w; };
  for (const [i, [a, b]] of kolej.entries()) { U.sektor = NaN; U.ustaw((a + b) / 2); const w = od(nr).filter((s) => s > a - 2000 && s < b + 2000); assert.ok(w.length >= 2, `${siec.stacje[i].id}: ${w.length} głowic`); assert.ok(w.every((s) => s > a && s < b)); }
  const bez = new UkladCiagow({ orbita: o, plan: rozwiniecie21(o) }); bez.ustaw(-15000); for (let i = 0; i < bez.listy.Gzyms.n; i++) assert.notEqual(bez.listy.Gzyms.dane[8 * i + 6], nr);
});
