// Obraz pożarów budynków: skąd wychodzi ogień, w jakiej kolejności zajmuje budynek i co widać po ugaszeniu. Bez karty.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three/webgpu';
import { miejscaOgnia, otworyModelu, utworzOgienMiasta } from '../dema/budowa-miasta/ogienMiasta.js';
import { REKORD } from '../dema/budowa-miasta/ogienObraz.js';

/** Dom 20 × 12 × 15 m: na dwóch dłuższych ścianach okna 1,5 × 2 m, dach i okładzina. Role jak w budowlach Terra Novy. */
function dom() {
  const poz = [], nor = [], rola = [], ind = [];
  const kwad = (a, b, c, d, n, r) => { const o = poz.length / 3; poz.push(...a, ...b, ...c, ...d); for (let k = 0; k < 4; k++) { nor.push(...n); rola.push(r, 0); } ind.push(o, o + 1, o + 2, o, o + 2, o + 3); };
  for (const y of [-6, 6]) {
    kwad([-10, y, 0], [10, y, 0], [10, y, 15], [-10, y, 15], [0, Math.sign(y), 0], 0);
    for (let p = 0; p < 4; p++) for (let k = 0; k < 6; k++) { const x = -8.5 + k * 3.4, z = 1.5 + p * 3.5, q = y * 1.002; kwad([x - 0.75, q, z], [x + 0.75, q, z], [x + 0.75, q, z + 2], [x - 0.75, q, z + 2], [0, Math.sign(y), 0], 4); }
  }
  kwad([-10, -6, 15], [10, -6, 15], [10, 6, 15], [-10, 6, 15], [0, 0, 1], 6);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(poz, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('_rola', new THREE.Float32BufferAttribute(rola, 2)); g.setIndex(ind);
  return g;
}
const policz = geo => { const it = otworyModelu(geo); let q; do q = it.next(); while (!q.done); return q.value; };
const zapis = (nazwa, elewacje) => ({ tekstura: new THREE.DataTexture(new Uint8Array(4), 1, 1), opis: { klatek: 48, kolumn: 16, klatka: [80, 128], fps: 30, wys: 12.3, szer: 5.9, glebia: 5.9, skok: 0.02, elewacje: elewacje.map(el => ({ el })) } });
const pozar = z => ({ nr: 3, id: 'd1', x: 100, y: 50, r: 6, faza: 'maly', sila: 0.02, spalone: 0, ruina: false, od: 10, t: 10, wozy: 0, postep: 0, ...z });

/** Atlas dymu (`scripts/blender/ogien/dym.py`): jeden słup w pętli. */
const zapisDymu = () => ({ tekstura: new THREE.DataTexture(new Uint8Array(4), 1, 1), opis: { klatek: 16, klatka: [192, 448], polowa: 1.32, dlugosc: 6.16 } });

test('ogień wychodzi z prawdziwych okien i dachu modelu', () => {
  const m = policz(dom());
  assert.equal(m.okna.length / 7, 48, 'każde okno raz, choć ma dwa trójkąty');
  assert.ok(m.dach.length / 3 > 20 && m.h === 15);
  for (let i = 0; i < m.okna.length; i += 7) { assert.ok(Math.abs(Math.abs(m.okna[i + 1]) - 6) < 0.02); assert.ok(Math.abs(m.okna[i + 5] - 1.5) < 0.01 && Math.abs(m.okna[i + 6] - 2) < 0.01); assert.equal(Math.sign(m.okna[i + 4]), Math.sign(m.okna[i + 1])); }
  for (let i = 2; i < m.dach.length; i += 3) assert.ok(Math.abs(m.dach[i] - 15) < 1e-6);
});

test('zaczyna się w jednym oknie i idzie w górę szybciej niż w dół, a dach na końcu', () => {
  const m = policz(dom()), b = { x: 100, y: 50, obrot: Math.PI / 2 }, a = miejscaOgnia(m, b, 7, 6, 3), c = miejscaOgnia(m, b, 7, 6, 3);
  assert.deepEqual(a.dane, c.dane, 'ten sam pożar wygląda zawsze tak samo');
  assert.equal(a.dane[7], 0, 'pierwsze miejsce to ognisko');
  assert.ok(a.dane[2] < 7 + 15 * 0.66 + 1);
  let wyzej = [], nizej = [];
  for (let k = 0; k < a.n; k++) {
    const [x, y, z, , , , , kiedy, dach] = a.dane.subarray(9 * k, 9 * k + 9);
    assert.ok(kiedy >= 0 && kiedy <= 1 && z >= 7);
    // Obrót o 90°: ściany z oknami stoją teraz wzdłuż y.
    if (!dach) assert.ok(Math.abs(Math.abs(x - 100) - 6) < 0.05 && Math.abs(y - 50) < 10);
    else assert.ok(kiedy > 0.3);
  }
  // Ta sama odległość w górę i w dół: górne okno zajmuje się wcześniej.
  const zr = [...a.dane.subarray(0, 3)];
  for (let k = 1; k < a.n; k++) { const d = a.dane.subarray(9 * k, 9 * k + 9); if (d[8]) continue; const dz = d[2] - zr[2], l = Math.hypot(d[0] - zr[0], d[1] - zr[1], dz); if (dz > 2) wyzej.push(d[7] / l); if (dz < -2) nizej.push(d[7] / l); }
  const sr = t => t.reduce((s, x) => s + x, 0) / t.length;
  if (wyzej.length && nizej.length) assert.ok(sr(wyzej) < sr(nizej));
  // Dom na łuku ulicy: okna idą po łuku razem ze ścianą.
  const luk = miejscaOgnia(m, { x: 0, y: 0, obrot: 0, luk: { kappa: 1 / 60, yF: -6 } }, 0, 6, 3);
  assert.ok(Array.from({ length: luk.n }, (_, k) => Math.hypot(luk.dane[9 * k + 3], luk.dane[9 * k + 4])).every((l, k) => luk.dane[9 * k + 8] ? l === 0 : Math.abs(l - 1) < 1e-5));
});

test('wóz leje w płonące okno po swojej stronie, a po odjeździe strumień opada', () => {
  const geo = dom(), b = { id: 'd1', x: 100, y: 50, obrot: 0 }, partie = new Map([['dom', { nazwa: 'dom', geo, lista: new Map([['d1', b]]) }]]), kody = new Map();
  const O = utworzOgienMiasta({ atlasy: { plomien: zapis('p', [8, 34, 60, 84]), dym: zapisDymu() }, partie, podloga: () => 0, osmal: (id, kod) => kod ? kody.set(id, kod) : kody.delete(id) });
  const stan = { slonce: new THREE.Vector3(0, 0, 1), oko: new THREE.Vector3(0, -300, 200), noc: new THREE.Vector3(1, 1, 1), dzien: 1, mgla: [0.5, 0.6, 0.7, 2e-5], wiatr: { x: 4, y: 1 } };
  const p = pozar({ sila: 0.9, spalone: 0.5, od: -100 }), woz = { pozar: 3, numer: 7, x: 100, y: 30, z: NaN, dysza: [99, 30, 2.9], leje: true };
  let t = 100;
  const krok = wozy => { t += 0.1; O.klatka({ lista: [p], wozy, t, dt: 0.1, ...stan }); return O.stats().strumieni; };
  for (let i = 0; i < 30; i++) krok([woz]);
  assert.equal(O.stats().strumieni, 1);
  const W = O.grupa.children[3], cel = W.material && O.cele()[0];
  assert.ok(cel && Math.abs(cel.y - 44) < 1.5, `wóz stoi od południa, więc leje w ścianę y = 44, a nie ${cel?.y}`);
  for (let i = 0; i < 30; i++) krok([{ ...woz, leje: false }]);
  assert.equal(O.stats().strumieni, 0, 'załoga dopiero wysiada: wóz stoi, a woda jeszcze nie leci');
  for (let i = 0; i < 30; i++) krok([woz]);
  assert.equal(krok([{ ...woz, pozar: 99 }]), 1, 'odjeżdżający strumień opada jeszcze chwilę');
  for (let i = 0; i < 30; i++) krok([]);
  assert.equal(O.stats().strumieni, 0);
  // Osmalenie idzie za ogniem i znika z wpisem.
  const { odczytajKod } = O.kody, k = odczytajKod(...kody.get('d1'));
  assert.ok(k.pali && k.front > 0.6 && !k.ruina);
  p.ruina = true; p.faza = 'slad'; p.sila = 0; krok([]);
  assert.deepEqual(odczytajKod(...kody.get('d1')), { ruina: true, postep: 0, h: 15 });
  p.faza = 'odbudowa'; p.postep = 0.5; krok([]);
  assert.ok(Math.abs(odczytajKod(...kody.get('d1')).postep - 0.5) < 0.01);
  O.klatka({ lista: [], t: t + 1, dt: 0.1, ...stan });
  assert.equal(kody.size, 0);
});

test('działko obraca się ku oknu, zanim ruszy woda, i woda idzie z końca lufy', () => {
  const geo = dom(), b = { id: 'd1', x: 100, y: 50, obrot: 0 }, partie = new Map([['dom', { nazwa: 'dom', geo, lista: new Map([['d1', b]]) }]]);
  const O = utworzOgienMiasta({ atlasy: { plomien: zapis('p', [8, 34, 60, 84]), dym: zapisDymu() }, partie, podloga: () => 0 });
  const stan = { slonce: new THREE.Vector3(0, 0, 1), oko: new THREE.Vector3(0, -300, 200), noc: new THREE.Vector3(1, 1, 1), dzien: 1, mgla: [0.5, 0.6, 0.7, 2e-5], wiatr: { x: 4, y: 1 } };
  // Wóz stoi na południe od domu, przodem na zachód, więc lufa ma do okna ponad ćwierć obrotu.
  const p = pozar({ sila: 0.9, spalone: 0.5, od: -100 }), woz = { pozar: 3, numer: 7, x: 100, y: 30, z: NaN, kurs: Math.PI, os: [99.7, 30], kat: 0, dysza: [0, 0, 3.5], leje: true };
  let t = 100, ruszyla = null; const dt = 1 / 30, krok = wozy => { t += dt; O.klatka({ lista: [p], wozy, t, dt, ...stan }); return O.stats().strumieni; };
  const odchylka = () => { const c = O.cele()[0], k = Math.atan2(c.y - woz.os[1], c.x - woz.os[0]) - woz.kurs - woz.kat; return Math.abs(Math.atan2(Math.sin(k), Math.cos(k))); };
  for (let i = 0; i < 120 && ruszyla === null; i++) if (krok([woz])) ruszyla = i * dt;
  assert.ok(ruszyla > 0.8 && ruszyla < 3, `woda po ${ruszyla} s`);
  assert.ok(odchylka() < 0.08, `lufa patrzy obok celu o ${odchylka()} rad`);
  const lufa = Math.sqrt((woz.dysza[0] - woz.os[0]) ** 2 + (woz.dysza[1] - woz.os[1]) ** 2);
  assert.ok(lufa > 0.2 && woz.dysza[1] > woz.os[1], 'wylot leży na końcu lufy, od strony domu');
  // Raz puszczona woda nie przerywa, choć okna gasną i cel się przesuwa.
  for (let i = 0; i < 240; i++) { p.sila = 0.9 - 0.6 * i / 240; p.spalone = 0.5 + 0.3 * i / 240; assert.equal(krok([woz]), 1, `przerwa w ${i}. klatce`); assert.ok(odchylka() < 0.25); }
  // Załoga jeszcze wysiada: woda nie leci, a lufa już się obraca.
  const drugi = { ...woz, numer: 8, kat: 0, dysza: [0, 0, 3.5], leje: false }; for (let i = 0; i < 200; i++) krok([drugi]);
  assert.equal(O.stats().strumieni, 0); assert.ok(Math.abs(drugi.kat) > 0.8, `lufa ${drugi.kat}`);
  drugi.leje = true; for (let i = 0; i < 4; i++) krok([drugi]); assert.equal(O.stats().strumieni, 1, 'wycelowana wcześniej leje od razu');
});

test('budynek, który w trakcie pożaru dostał inny model, pali się z jego okien', () => {
  const b = { id: 'd1', x: 100, y: 50, obrot: 0 }, A = { nazwa: 'dom', geo: dom(), lista: new Map([['d1', b]]) }, B = { nazwa: 'willa', geo: dom(), lista: new Map() }, partie = new Map([['dom', A], ['willa', B]]);
  const O = utworzOgienMiasta({ atlasy: { plomien: zapis('p', [8, 34, 60, 84]), dym: zapisDymu() }, partie, podloga: (q, P) => P === B ? 40 : 0 });
  const stan = { slonce: new THREE.Vector3(0, 0, 1), oko: new THREE.Vector3(0, -300, 200), noc: new THREE.Vector3(1, 1, 1), dzien: 1, mgla: [0.5, 0.6, 0.7, 2e-5], wiatr: { x: 4, y: 1 } };
  const p = pozar({ sila: 0.9, spalone: 0.5, od: -100 }), nasada = () => { const F = O.grupa.children[1].geometry.instanceCount; return F ? O.swiatla[0].z : null; };
  let t = 100; const krok = n => { for (let i = 0; i < n; i++) { t += 0.1; O.klatka({ lista: [p], t, dt: 0.1, ...stan }); } };
  krok(20); assert.ok(nasada() < 40);
  A.lista.delete('d1'); B.lista.set('d1', b); krok(80);
  assert.ok(nasada() > 40, `ogień ma stać na podłodze nowego modelu, jest na ${nasada()}`);
});

test('trzydzieści dużych pożarów naraz: każdy budynek ma swój ogień i dym', () => {
  const lista = new Map(), partie = new Map([['dom', { nazwa: 'dom', geo: dom(), lista }]]), P = [];
  for (let i = 0; i < 30; i++) { const b = { id: 'd' + i, x: i * 80, y: 0, obrot: 0 }; lista.set(b.id, b); P.push(pozar({ nr: i + 1, id: b.id, x: b.x, y: 0, r: 40, sila: 1, spalone: 0.6, od: -100 })); }
  const O = utworzOgienMiasta({ atlasy: { plomien: zapis('p', [8, 34, 60, 84]), dym: zapisDymu() }, partie, podloga: () => 0 });
  const stan = { slonce: new THREE.Vector3(0, 0, 1), oko: new THREE.Vector3(0, -300, 200), noc: new THREE.Vector3(1, 1, 1), dzien: 1, mgla: [0.5, 0.6, 0.7, 2e-5], wiatr: { x: 4, y: 1 } };
  for (let t = 100, i = 0; i < 40; i++) O.klatka({ lista: P, t: t += 0.1, dt: 0.1, ...stan });
  const s = O.stats(), ogien = O.grupa.children.find(o => o.name === 'Ogień — miasto');
  assert.equal(s.swiatel, 30, 'światło ma każdy budynek, także ostatni'); assert.ok(s.plomieni > 300 && s.plomieni < 3072, `płomieni ${s.plomieni}`); assert.equal(s.dymow, 30, 'słup dymu ma każdy budynek');
  assert.equal(ogien.geometry.instanceCount, s.plomieni);
});

test('ziarno i tempo płomienia nie zmieniają się, gdy ogień rośnie i gaśnie', () => {
  const b = { id: 'd1', x: 0, y: 0, obrot: 0 }, partie = new Map([['dom', { nazwa: 'dom', geo: dom(), lista: new Map([['d1', b]]) }]]), widziane = new Map();
  const O = utworzOgienMiasta({ atlasy: { plomien: zapis('p', [8, 34, 60, 84]), dym: zapisDymu() }, partie, podloga: () => 0 }), p = pozar({ sila: 0.05, spalone: 0, od: 99, x: 0, y: 0 });
  const stan = { slonce: new THREE.Vector3(0, 0, 1), oko: new THREE.Vector3(0, -300, 200), noc: new THREE.Vector3(1, 1, 1), dzien: 1, mgla: [0.5, 0.6, 0.7, 2e-5], wiatr: { x: 4, y: 1 } };
  for (let t = 100, i = 0; i < 600; i++) {
    p.sila = i < 300 ? 0.05 + i / 320 : Math.max(0.1, 1 - (i - 300) / 320); p.spalone = i / 900; O.klatka({ lista: [p], t: t += 0.1, dt: 0.1, ...stan });
    const F = O.rekordy(); for (let k = 0; k < O.stats().plomieni; k++) { const o = k * REKORD * 4, gdzie = [F[o], F[o + 1], F[o + 2]].map(v => v.toFixed(2)).join(); if (widziane.has(gdzie)) assert.equal(F[o + 6], widziane.get(gdzie)); else widziane.set(gdzie, F[o + 6]); }
  }
  assert.ok(widziane.size > 10);
});

test('zapis osmalenia mieści się w liczbie karty i wraca co do kratki', async () => {
  const { RUINA, kodOsmalenia, kodRuiny, odczytajKod } = await import('../dema/budowa-miasta/ogienNaScianie.tsl.js');
  for (const zrodlo of [[0, 0, 0], [-60, 44, 120], [124, -60, 252], [500, 500, 900]]) for (const front of [0, 0.31, 1]) for (const pali of [true, false]) {
    const [a, b] = kodOsmalenia({ zrodlo, front, zasieg: 87.4, pali });
    assert.equal(Math.fround(a), a); assert.equal(Math.fround(b), b); assert.ok(a >= 8 && a < RUINA && b < 0);
    const k = odczytajKod(a, b);
    assert.ok(Math.abs(k.front - front) < 0.01 && k.pali === pali && k.zasieg === 87);
    if (Math.abs(zrodlo[0]) < 125) k.zrodlo.forEach((v, i) => assert.ok(Math.abs(v - zrodlo[i]) <= 4));
  }
  const [a, b] = kodRuiny(1, 240);
  assert.equal(Math.fround(a), a); assert.ok(a < 2 ** 24);
  assert.deepEqual(odczytajKod(a, b), { ruina: true, postep: 1, h: 240 });
});

test('ogień narasta płynnie, w pauzie stoi, a po ugaszeniu zostaje coraz słabszy dym', () => {
  const geo = dom(), b = { id: 'd1', x: 100, y: 50, obrot: 0 }, partie = new Map([['dom', { nazwa: 'dom', geo, lista: new Map([['d1', b]]) }]]);
  const O = utworzOgienMiasta({ atlasy: { plomien: zapis('p', [8, 34, 60, 84]), dym: zapisDymu() }, partie, podloga: () => 0 });
  const noc = new THREE.Vector3(1, 1, 1), slonce = new THREE.Vector3(0, 0, 1), oko = new THREE.Vector3(0, -300, 200), wiatr = { x: 4, y: 1 };
  let t = 10;
  const krok = (p, dt = 0.1) => { t += dt; O.klatka({ lista: p ? [p] : [], t, dt, oko, slonce, noc, dzien: 1, mgla: [0.5, 0.6, 0.7, 2e-5], wiatr }); return O.stats(); };
  const sila = () => { const F = O.grupa.children[1].geometry.instanceCount; return F; };
  assert.equal(krok(null).plomieni, 0);
  const p = pozar();
  krok(p);
  let przed = 0, najw = 0;
  for (let i = 0; i < 2400; i++) { p.sila = Math.min(1, p.sila + 0.1 / 200); p.spalone = Math.min(0.7, p.spalone + p.sila * p.sila * 0.1 / 220); const s = krok(p); assert.ok(s.plomieni - przed <= 6, `skok o ${s.plomieni - przed} płomieni`); przed = s.plomieni; najw = Math.max(najw, s.plomieni); }
  assert.ok(najw > 20 && najw <= 60, `płomieni ${najw}`);
  assert.equal(O.stats().dymow, 1);
  assert.equal(O.swiatla.length, 1);
  // Pauza: czas stoi, nic się nie rusza.
  const F = () => Float32Array.from(O.stats().plomieni ? O.grupa.children[1].material && O.grupa.children[1].geometry.instanceCount ? [O.stats().plomieni, O.swiatla[0].moc, O.swiatla[0].z] : [] : []);
  krok(p, 0); const a = F(); krok(p, 0); assert.deepEqual(F(), a);
  assert.equal(sila(), O.stats().plomieni);
  // Ugaszony: ognia nie ma, dym snuje się jeszcze i znika.
  p.sila = 0; p.faza = 'slad'; p.t = t;
  for (let i = 0; i < 120; i++) krok(p);
  assert.equal(O.stats().plomieni, 0);
  assert.equal(O.stats().dymow, 1, 'jeszcze dymi');
  for (let i = 0; i < 4000; i++) krok(p);
  assert.equal(O.stats().dymow, 0);
  krok(null);
  assert.equal(O.stats().pozarow, 0);
  assert.equal(O.grupa.children.some(o => o.visible), false);
  assert.equal(REKORD, 3);
});

test('gospodarka liczy co sekundę, a ogień i dym idą płynnie w każdej klatce', () => {
  const b = { id: 'd1', x: 0, y: 0, obrot: 0 }, partie = new Map([['dom', { nazwa: 'dom', geo: dom(), lista: new Map([['d1', b]]) }]]);
  const O = utworzOgienMiasta({ atlasy: { plomien: zapis('p', [8, 34, 60, 84]), dym: zapisDymu() }, partie, podloga: () => 0 }), p = pozar({ sila: 0.9, spalone: 0.5, od: 0, x: 0, y: 0 });
  const stan = { slonce: new THREE.Vector3(0, 0, 1), oko: new THREE.Vector3(0, -300, 200), noc: new THREE.Vector3(1, 1, 1), dzien: 1, mgla: [0.5, 0.6, 0.7, 2e-5], wiatr: { x: 4, y: 1 } }, kroki = [];
  let czas = 500.37, przed = null;
  for (let i = 0; i < 400; i++) { czas += 1 / 60; O.klatka({ lista: [p], t: Math.floor(czas), dt: 1 / 60, ...stan }); if (przed !== null) kroki.push(O.U.czas.value - przed); przed = O.U.czas.value; }
  assert.ok(kroki.every(k => Math.abs(k - 1 / 60) < 1e-6), `krok zegara ognia od ${Math.min(...kroki)} do ${Math.max(...kroki)} s`);
  assert.ok(Math.abs(przed - czas) <= 1, 'zegar ognia trzyma się gospodarki');
  O.klatka({ lista: [p], t: 9000, dt: 1 / 60, ...stan }); assert.equal(O.U.czas.value, 9000 % 4096, 'po wczytaniu zapisu od razu przeskakuje do jej czasu');
});
