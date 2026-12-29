// Ruch wesołego miasteczka: prawdziwy kod karty z `parkiRuch.js` policzony w Node i porównany z torem oraz obrotem liczonym wprost. Do tego stan
// parków: brak prądu zatrzymuje i gasi, powrót rusza z tego samego miejsca, ludzi jest tylu, ilu gości.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { BufferAttribute, BufferGeometry, StorageBufferAttribute, Vector4, WebGPURenderer } from 'three/webgpu';
import { Fn, instanceIndex, storage, uniform, vec3, vec4 } from 'three/tsl';
import { TABLICA_TORU, ruchGondoli, ruchPoTorze, wpiszTor } from '../dema/budowa-miasta/parkiRuch.js';
import * as RT from '../dema/budowa-miasta/ruchTn.js';
import { utworzParki, widacLudzi } from '../dema/budowa-miasta/parkiObraz.js';
import { utworzPropyWypelnien } from '../dema/budynki-miasta/wypelnienia3D.js';
import { utworzGrunt } from '../dema/budowa-miasta/grunt3D.js';
import { atrapaGpu } from './helpers/atrapaGpu.mjs';
import { srodowisko, tlumacz } from './helpers/wgslNaJs.mjs';

const MODEL = 'dema/budynki-miasta/tn2/tn-bo-lunapark-tor.json';     // modele leżą poza gitem
const { kanwa, device, kontekst, zle } = atrapaGpu(), r = new WebGPURenderer({ canvas: kanwa, device, context: kontekst });
await r.init();

/** Uruchamia `f(p, n, obieg)` na liście wierzchołków; zwraca funkcję (obieg) → [[x, y, z, nx, ny, nz]…]. */
function karta(punkty, f) {
  const n = punkty.length, we = new StorageBufferAttribute(new Float32Array(n * 4), 4), wn = new StorageBufferAttribute(new Float32Array(n * 4), 4), wyP = new StorageBufferAttribute(new Float32Array(n * 4), 4), wyN = new StorageBufferAttribute(new Float32Array(n * 4), 4), obieg = uniform(0);
  punkty.forEach(([p, q], i) => { we.array.set(p, 4 * i); wn.array.set(q, 4 * i); });
  const [sP, sN, sWyP, sWyN] = [we, wn, wyP, wyN].map((a, i) => storage(a, 'vec4', n).setName(['weP', 'weN', 'wyP', 'wyN'][i]));
  const jadro = Fn(() => {
    const p = vec3(sP.element(instanceIndex).xyz).toVar(), m = vec3(sN.element(instanceIndex).xyz).toVar();
    f(p, m, obieg); sWyP.element(instanceIndex).assign(vec4(p, 1)); sWyN.element(instanceIndex).assign(vec4(m, 0));
  })().compute(n);
  r.compute(jadro); assert.deepEqual(zle, []);
  const { kod, O } = srodowisko(r, jadro), licz = tlumacz(kod);
  assert.doesNotMatch(kod, /NaN|Infinity|undefined/);
  return (u) => { obieg.value = u; const S = srodowisko(r, jadro).O; for (let i = 0; i < n; i++) licz(i, S); return punkty.map((_, i) => [...wyP.array.subarray(4 * i, 4 * i + 3), ...wyN.array.subarray(4 * i, 4 * i + 3)]); };
}
const odl = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

test('kabina krąży po obręczy i nie obraca się', () => {
  const R = 34.6, h = 39, n = 28, punkty = [];
  for (const k of [0, 5, 13, 27]) { const a = k / n * 2 * Math.PI; for (const [dx, dy, dz] of [[0, 0, 0], [1.5, 0.4, -1.2], [-1.5, -1, 1.3]]) punkty.push([[R * Math.cos(a) + dx, dy, h + R * Math.sin(a) + dz], [0, 0, 1]]); }
  const f = karta(punkty, (p, m, u) => { p.addAssign(ruchGondoli(p, { srodek: vec3(0, 0, h), promien: R, n, obieg: u })); });
  for (const u of [0, 0.13, 0.5, 0.98]) f(u).forEach((q, i) => {
    const a = [0, 5, 13, 27][Math.floor(i / 3)] / n * 2 * Math.PI, d = [[0, 0, 0], [1.5, 0.4, -1.2], [-1.5, -1, 1.3]][i % 3], b = a + u * 2 * Math.PI;
    assert.ok(odl(q, [R * Math.cos(b) + d[0], d[1], h + R * Math.sin(b) + d[2]]) < 2e-3, `kabina ${i} w ${u}`);
  });
});

test('wagony jadą po torze jeden za drugim, kołami do szyn', { skip: !existsSync(MODEL) && 'brak modelu toru' }, () => {
  const M = JSON.parse(readFileSync(MODEL, 'utf8')), W = M.ruch.find((q) => q.typ === 'tor'), N = TABLICA_TORU.N, os = (i) => W.tor.slice(3 * i, 3 * i + 3), gora = (i) => W.gora.slice(3 * i, 3 * i + 3);
  wpiszTor(W);
  const ile = W.skladow * W.wagonow, srodki = Array.from({ length: ile }, (_, k) => [[0, (k - (ile - 1) / 2) * W.rozstaw, 0], [0, 0, 1]]), przody = srodki.map(([p]) => [[1, p[1], 0], [1, 0, 0]]), lewe = srodki.map(([p]) => [[0, p[1] + 1, 0], [0, 1, 0]]);
  const f = karta([...srodki, ...przody, ...lewe], (p, m, u) => ruchPoTorze(p, m, u));
  const najblizej = (q) => { let b = 0, d = Infinity; for (let i = 0; i < N; i++) { const e = odl(os(i), q); if (e < d) { d = e; b = i; } } return [b, d]; };
  let petla = false, przed = null;
  for (let k = 0; k <= 200; k++) {
    const u = k / 200, P = f(u);
    for (let w = 0; w < ile; w++) {
      const q = P[w], [i, d] = najblizej(q), g = gora(i), up = q.slice(3), t = P[ile + w].slice(3), l = P[2 * ile + w].slice(3);
      assert.ok(d < 1.35, `wagon ${w} w ${u}: ${d.toFixed(2)} m od toru`);
      assert.ok(up[0] * g[0] + up[1] * g[1] + up[2] * g[2] > 0.93, `wagon ${w} w ${u}: przechylony inaczej niż tor`);
      assert.ok(Math.abs(Math.hypot(...up) - 1) < 1e-3 && Math.abs(odl(P[ile + w], q) - 1) < 1e-3 && Math.abs(odl(P[2 * ile + w], q) - 1) < 1e-3, 'wagon zachowuje kształt');
      // układ prawoskrętny: przód × lewo = góra
      assert.ok((t[1] * l[2] - t[2] * l[1]) * up[0] + (t[2] * l[0] - t[0] * l[2]) * up[1] + (t[0] * l[1] - t[1] * l[0]) * up[2] > 0.99, 'wagon odbity w lustrze');
      if (up[2] < -0.8) petla = true;
      if (w % W.wagonow) { const e = odl(q, P[w - 1]); /* droga liczy się po głowach pasażerów, więc na szynach odstęp trochę oddycha */ assert.ok(e > W.co * 0.75 && e < W.co * 1.25, `odstęp wagonów ${e.toFixed(2)} m w ${u}`); const v = [P[w - 1][0] - q[0], P[w - 1][1] - q[1], P[w - 1][2] - q[2]]; assert.ok(v[0] * t[0] + v[1] * t[1] + v[2] * t[2] > 0, 'poprzedni wagon jedzie z przodu'); }
    }
    assert.ok(odl(P[0], P[W.wagonow]) > 25, `składy zderzyłyby się w ${u}`);
    if (przed) assert.ok(odl(P[0], przed) < 31 * W.okres / 200, 'bez przeskoków');
    przed = P[0];
  }
  assert.ok(petla, 'skład przejeżdża pętlę do góry nogami');
  const a = f(0), b = f(0.999999); assert.ok(odl(a[0], b[0]) < 0.1, 'okrążenie się domyka');
});

// ---- stan parków. `zegarBudowli` i `odswiezSkale` leżą w plikach strony; dopóki strona ich nie ma, testy je pomijają.
const bezZegara = !RT.fazaRuchuTn && 'strona nie ma jeszcze zegara budowli';
const ulamek = (v) => v - Math.floor(v), roznica = (a, b) => ulamek(a - b + 0.5) - 0.5;   // fazy są cykliczne
/** Faza, w której stoją części przy liczbie `z` z rekordu partii. */
const fazaZ = (z, faza) => (z < 0 ? -1 - z : ulamek(faza - (z - 1)));

test('zegar budowli na karcie: wspólny, spóźniony i podana faza', { skip: bezZegara }, () => {
  const okres = 60, od = RT.zarejestrujRuchyTn({ nazwa: 'karuzela', ruch: [{ typ: 'obrot', srodek: [0, 0, 0], os: [0, 0, 1], okres, zakres: 0, postoj: 0, rodzic: 0, cien: false }] });
  const wy = new StorageBufferAttribute(new Float32Array(4), 4), sWy = storage(wy, 'vec4', 1).setName('wy'), iB = uniform(new Vector4(0.37, 0, 1, 0)), iC = uniform(new Vector4(1e-6, 0, 0, 0)), iA = uniform(new Vector4(0, 0, 1, 0));
  const jadro = Fn(() => { const p = vec3(1, 0, 0).toVar(), n = vec3(0, 0, 1).toVar(); RT.ruchTn(p, n, { iA, iB, iC, pole: uniform(RT.MNOZNIK_RUCHU * (od + 1)) }); sWy.element(instanceIndex).assign(vec4(p, 1)); })().compute(1);
  r.compute(jadro); assert.deepEqual(zle, []);
  const { kod, O } = srodowisko(r, jadro), licz = tlumacz(kod), kat = (z, stan = 0) => { iB.value.set(0.37, stan, z, 0); licz(0, O); return Math.atan2(wy.array[1], wy.array[0]) / 2 / Math.PI; };
  const baza = RT.RUCH_TN.baza, przesun = (s) => RT.krokRuchuTn(s), blisko = (a, b, co) => assert.ok(Math.abs(roznica(a, b)) < 2e-3, `${co}: ${a} zamiast ${b}`);
  przesun(400); const teraz = RT.fazaRuchuTn(), k400 = kat(1);
  blisko(kat(0), k400, 'dach stadionu (0…1) nie rusza zegara');
  przesun(25); const k425 = kat(1); assert.ok(Math.abs(roznica(k425, k400)) > 0.05, 'zegar wspólny idzie');
  blisko(kat(1 + 25 / baza), k400, 'spóźniony o 25 s pokazuje to, co 25 s temu');
  blisko(kat(-1 - teraz), k400, 'podana faza'); przesun(13); blisko(kat(-1 - teraz), k400, 'podana faza stoi, choć zegar idzie');
  iC.value.z = 0.5; blisko(kat(-1 - teraz), kat(1), 'w druku pole niesie chwilę startu, zegar jest wspólny'); iC.value.z = 0;
});

/** Strona na niby: czas miasta, jeden budynek, zapisane zegary i odświeżeni ludzie. */
function strona(rodzaj, { wBudowie } = {}) {
  let faza = 0.25; const baza = 960, zegary = new Map(), propyStref = new Map(), odswiezone = [], S = { w: { dziala: true, pelne: 1 } };
  const parki = utworzParki({ grunt: { ustawStrefe: () => [] }, las: { propyStref, propy: { odswiezSkale: (l) => odswiezone.push(l.length) } } });
  const krok = (s, predkosc = 1, dt = 1 / 60) => { for (let i = Math.round(s / dt); i > 0; i--) { faza = ulamek(faza + dt * predkosc / baza); parki.krok(dt, predkosc, { stan: () => S.w, wBudowie, ustawZegary: (ids, z) => ids.forEach((id) => zegary.set(id, z)), faza: () => faza, baza }); } };
  krok(0.1);                                                   // strona już chodzi, gdy gracz stawia park
  parki.dodaj({ id: 'bo2', rodzaj, x: 0, y: 0, obrot: 0 }, null);
  const U = parki.uklad('bo2'), ludzie = () => U.propy.filter((p) => p.rodzina === 'czlowiek' && p.skala > 0.1).length, wszyscy = U.propy.filter((p) => p.rodzina === 'czlowiek').length;
  return { S, U, krok, zegary, odswiezone, ludzie, wszyscy, z: () => zegary.get(U.zegarowe[0]) ?? 1, faza: () => faza, miejsce: () => fazaZ(zegary.get(U.zegarowe[0]) ?? 1, faza), baza };
}

test('miasteczko bez prądu gaśnie od razu, wytraca prędkość i rusza z tego samego miejsca', () => {
  const s = strona('wesole-miasteczko'); s.krok(3); assert.equal(s.zegary.size, 0, 'gdy działa, nikt nie pisze zegarów');
  s.S.w = { dziala: false, pelne: 0 }; s.krok(0.6); assert.ok(s.z() < 0, 'światła zgaszone od razu');
  let przed = s.miejsce(), poprz = Infinity;
  for (let i = 0; i < 40; i++) { s.krok(0.2); const v = roznica(s.miejsce(), przed) * s.baza / 0.2; assert.ok(v > -1e-6 && v <= Math.min(1.001, poprz + 1e-3), `prędkość ${v} po ${poprz}`); przed = s.miejsce(); poprz = v; }
  assert.ok(poprz < 1e-9, 'stoi po 8 s'); const stoi = s.miejsce(); s.krok(300); assert.equal(s.miejsce(), stoi, 'stoi dalej');
  s.S.w = { dziala: true, pelne: 1 }; s.krok(0.5); assert.ok(s.z() >= 1, 'światła wracają'); assert.ok(Math.abs(roznica(s.miejsce(), stoi)) * s.baza < 0.05, 'rusza stamtąd, gdzie stanęło');
  przed = s.miejsce(); s.krok(10); const z = s.z(); s.krok(5); assert.equal(s.z(), z, 'po rozpędzeniu zegar jest stały, bez pracy co klatkę');
  const a = s.miejsce(); s.krok(4); assert.ok(Math.abs(roznica(s.miejsce(), a) * s.baza - 4) < 0.01, 'i idzie pełnym tempem');
  assert.ok(s.U.zegarowe.length > 20 && s.U.zegarowe.length < s.U.czesci.length, 'zieleń nie dostaje zegara');
  assert.ok(s.U.drukowane.length > 20 && s.U.drukowane.every((r) => !/krzewy|kwiaty|zywoplot/.test(r.model)), 'zieleń się nie drukuje');
});

test('park gaśnie bez hamowania, a pauza niczego nie rusza', () => {
  const s = strona('park-sredni'); s.krok(2); s.S.w = { dziala: false, pelne: 0 };
  const przed = s.ludzie(); s.krok(30, 0); assert.equal(s.zegary.size, 0, 'pauza'); assert.equal(s.ludzie(), przed);
  s.krok(0.6); const z = s.z(); assert.ok(z < 0); s.krok(20); assert.equal(s.z(), z);
});

test('ludzi jest tylu, ilu gości; w budowie nikogo, a zmieniają się po kilku', () => {
  let budowa = true; const s = strona('park-duzy', { wBudowie: (id) => { assert.ok(String(id).startsWith('bo2/')); return budowa; } });
  assert.ok(s.wszyscy > 100); s.krok(5); assert.equal(s.ludzie(), 0, 'plac budowy jest pusty');
  budowa = false; s.S.w = { dziala: true, pelne: 0.25 }; s.krok(12); assert.equal(s.ludzie(), widacLudzi(s.wszyscy, 0.25)); assert.ok(Math.max(...s.odswiezone) <= s.wszyscy * 0.07, 'po kilku');
  const ile = s.odswiezone.length; s.krok(30); assert.equal(s.odswiezone.length, ile, 'bez zmian frekwencji nic się nie odświeża');
  s.S.w = { dziala: true, pelne: 1 }; s.krok(12); assert.equal(s.ludzie(), s.wszyscy); s.S.w = { dziala: false, pelne: 0 }; s.krok(12); assert.equal(s.ludzie(), widacLudzi(s.wszyscy, 0));
  s.S.w = null; s.krok(12); assert.equal(s.ludzie(), s.wszyscy, 'bez gospodarki park jest pełny');
});

test('zmiana ludzi dopisuje tylko ich partie', (t) => {
  const g = () => { const q = new BufferGeometry(); for (const [n, k] of [['position', 3], ['normal', 3], ['color', 4], ['uv', 2]]) q.setAttribute(n, new BufferAttribute(new Float32Array(3 * k), k)); return q; };
  const wpis = (rodzina, wariant) => ({ nazwa: `prop__${rodzina}-${wariant}`, rodzina, wariant, wysokosc: 1.8, rzut: { r: 0.4 } }), manifest = { propy: [wpis('czlowiek', 1), wpis('czlowiek', 2), wpis('lawka', 1)] };
  const propy = Array.from({ length: 300 }, (_, i) => ({ rodzina: i % 3 ? 'czlowiek' : 'lawka', wariant: i % 3 || 1, x: (i * 37.31) % 400 - 200, y: (i * 91.7) % 300 - 150, z: 1.5, kat: i, skala: 1, ziarno: (i * 0.618) % 1 }));
  const P = utworzPropyWypelnien({ propy, zestaw: { manifest, geometrie: new Map(manifest.propy.map((w) => [w.nazwa, g()])) }, wszystkie: true });
  if (!P.odswiezSkale) return t.skip('strona nie ma jeszcze `odswiezSkale`');
  P.ustawWidok(0, 0, 400, 6); const wersje = () => P.partie.map((pa) => pa.bufor.version), widac = () => P.partie.reduce((s, pa) => { for (let i = 0; i < pa.n; i++) if (pa.dane[i * 12 + 4] > 0.1) s++; return s; }, 0);
  assert.equal(widac(), 300); const v0 = wersje(), schowani = propy.filter((p) => p.rodzina === 'czlowiek' && p.wariant === 2).slice(0, 40); schowani.forEach((p) => { p.skala = 1e-6; });
  assert.equal(P.odswiezSkale(schowani), 1); assert.equal(widac(), 260); assert.deepEqual(wersje().map((v, i) => v > v0[i]), P.partie.map((pa) => pa.wezel === 'prop__czlowiek-2'));
  schowani.forEach((p) => { p.skala = 1; }); P.odswiezSkale(schowani); assert.equal(widac(), 300);
});

test('bez prądu gasną alejki tylko tego parku, bez przebudowy gruntu', (t) => {
  for (const wysokosc of [null, (x, y) => 0.03 * x + 0.02 * y]) {
    const G = utworzGrunt({ material: null, wysokosc }), kawalek = (x, y, w) => ({ warstwa: 'grunt', ix: 0, iy: 0, ox: 0, oy: 0, pozycje: new Float32Array([x, y, 0, x + 9, y, 0, x, y + 9, 0]), normalne: new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1]), pow: new Float32Array(12), noc: new Float32Array([1, 1, 1, w, 1, 1, 1, w, 1, 1, 1, w]), indeksy: new Uint16Array([0, 1, 2]) });
    if (!G.swiatlaStrefy) return t.skip('strona nie ma jeszcze `swiatlaStrefy`');
    G.ustawDrogi([kawalek(0, 0, 40)], ['0,0']); G.ustawStrefe('park|a', [kawalek(20, 0, 13), kawalek(40, 0, -9)]); G.przebuduj(G.ustawStrefe('park|b', [kawalek(60, 0, 15)]));
    const siatka = () => [...G.siatki.values()][0].geometry, lampy = () => { const g = siatka(), P = g.getAttribute('position').array, N = g.getAttribute('noc').array, m = new Map(); for (let i = 0; i < P.length / 3; i++) m.set(Math.floor((P[3 * i] + 0.01) / 20), +N[4 * i + 3].toFixed(2)); return [0, 1, 2, 3].map((k) => m.get(k)); }, przed = siatka(), przebudowy = G.rewizja;
    assert.deepEqual(lampy(), [40, 13, -9, 15]);
    G.swiatlaStrefy('park|a', false); G.swiatlaStrefy('park|a', false); assert.deepEqual(lampy(), [40, -9987, -10009, 15], 'zgaszony jeden park, dwa razy to samo nic nie psuje');
    assert.equal(siatka(), przed); assert.equal(G.rewizja, przebudowy); assert.ok(siatka().getAttribute('noc').updateRanges.length > 0, 'na kartę idzie tylko park');
    G.przebuduj(G.ustawStrefe('nowa', [kawalek(0, 20, 7)])); assert.deepEqual(lampy().slice(1), [-9987, -10009, 15], 'przebudowa nie zapala');
    G.swiatlaStrefy('park|a', true); assert.deepEqual(lampy().slice(1), [13, -9, 15]);
  }
});
