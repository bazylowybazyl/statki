import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { BEZ_RODZICA, KARTKI, TROJKATY, pokrycie, poziomyKartek } from '../src/3d/odsiew/poziomy.js';
import { PNI, WZOROW, ZAMIANA, ZASIEG_DRZEW, mapaGlebi, oknoDrzew, oknoZagajnikow, rozpakujGestyLas, wzoryZagajnikow } from '../dema/planeta-seamless/gestyLas.js';
import { readPng } from '../scripts/webgpu/png.mjs';
import { DALEKI_LAS, zegarSiania } from '../dema/planeta-seamless/roslinnosc.js';
import { PLACE_M, PLACE_T } from '../src/data/formatTerenu.js';
import { probka, przygotujPole } from '../src/game/planeta21/pole.js';

const bin = readFileSync('assets/las/buk.bin'), opis = JSON.parse(readFileSync('assets/las/buk.json', 'utf8'));
const las = rozpakujGestyLas(opis, bin.buffer.slice(bin.byteOffset, bin.byteOffset + bin.length), {});
const grupa = g => { const o = 12 * g, a = las.grupy; return { kula: a.subarray(o, o + 4), od: a[o + 4], ile: a[o + 5], lisc: a[o + 6] > 0.5, wzrost: a[o + 7], blad: a[o + 8], rodzic: a[o + 9] }; };
const odmiana = o => Array.from({ length: o.grupy[1] }, (_, k) => grupa(o.grupy[0] + k));

test('głębia w każdym widoku trafia w liście i pień z atlasu barwy', () => {
  const dane = readFileSync('assets/las/glebia.bin'), kolor = readPng('assets/las/obrazki.png');
  const mapa = mapaGlebi(opis, dane), bok = opis.obrazki.klatka / 2;
  assert.throws(() => mapaGlebi(opis, dane.subarray(1)), /nie pasuje/);
  assert.equal(mapa.image.width * 2, kolor.width);
  assert.equal(mapa.image.height * 2, kolor.height);
  for (let j = 0; j < mapa.image.height; j += bok) for (let i = 0; i < mapa.image.width; i += bok) {
    let ile = 0, trafienia = 0, blisko = 0, daleko = 0;
    for (let y = j; y < j + bok; y++) for (let x = i; x < i + bok; x++) {
      const a = (2 * y * kolor.width + 2 * x) * 4 + 3;
      const alfa = kolor.data[a] + kolor.data[a + 4] + kolor.data[a + kolor.width * 4] + kolor.data[a + kolor.width * 4 + 4];
      if (alfa <= 510) continue;
      const z = dane[y * mapa.image.width + x];
      ile++; if (z !== 128) trafienia++;
      if (z > 163) blisko++;
      if (z < 128) daleko++;
    }
    assert.ok(ile > 500 && trafienia > ile * 0.96 && blisko > 100 && daleko > 0, `widok ${i},${j} — ${trafienia}/${ile}, ${blisko} z przodu, ${daleko} z tyłu`);
  }
});

test('w chwili przełączenia grupy jej następca ma te same kartki w tych samych rozmiarach', () => {
  for (const o of opis.odmiany) {
    const G = odmiana(o).filter(g => g.lisc), progi = [...new Set(G.map(g => g.rodzic))].filter(t => t < BEZ_RODZICA / 2);
    assert.ok(progi.length > 5, o.nazwa);
    // Kartka u progu: zostające urosły o `wzrost`, znikające zeszły do zera.
    const zbior = (lista, naKoncu) => lista.flatMap(g => Array.from({ length: g.ile }, (_, k) => {
      const c = 16 * (g.od + k), h = las.kartki[c + 3];
      return naKoncu && h < 0 ? null : [...las.kartki.subarray(c, c + 3), Math.abs(h) * (naKoncu ? g.wzrost : 1)].map(x => x.toFixed(3)).join(',');
    })).filter(Boolean).sort();
    for (const t of progi) assert.deepEqual(zbior(G.filter(g => g.rodzic === t), true), zbior(G.filter(g => g.blad === t), false), `${o.nazwa}, próg ${t}`);
  }
});

test('każdy poziom drzewa jest kompletny, listy maleją po progu rodzica, a kule obejmują swoje kartki', () => {
  for (const o of opis.odmiany) {
    const G = odmiana(o);
    G.forEach((g, k) => {
      assert.ok(g.blad < g.rodzic && g.ile > 0 && g.ile <= (g.lisc ? KARTKI : TROJKATY));
      if (k) assert.ok(g.rodzic <= G[k - 1].rodzic, 'pętla kernela kończy się na pierwszej grupie z progiem poniżej t');
      if (g.lisc) for (let c = 16 * g.od; c < 16 * (g.od + g.ile); c += 16) {
        const d = Math.sqrt([0, 1, 2].reduce((s, q) => s + (las.kartki[c + q] - g.kula[q]) ** 2, 0));
        assert.ok(d + Math.abs(las.kartki[c + 3]) * Math.max(1, g.wzrost) <= g.kula[3] + 0.01);
      }
    });
    // Z odległością kartek i trójkątów tylko ubywa, a drzewo nigdy nie znika.
    let przed = [Infinity, Infinity];
    for (let t = 0.001; t < 3; t *= 1.04) {
      const widac = G.filter(g => g.blad <= t && t < g.rodzic), ile = [true, false].map(l => widac.filter(g => g.lisc === l).reduce((s, g) => s + g.ile, 0));
      assert.ok(ile[0] >= 10 && ile[1] >= 12, `${o.nazwa}: ${ile} przy ${t}`);
      ile.forEach((n, q) => assert.ok(n <= przed[q]));
      przed = ile;
    }
  }
});

test('drabina kartek zachowuje pokrycie korony', () => {
  let x = 7;
  const los = () => (x = (x * 16807) % 2147483647) / 2147483647, ile = 900, we = { ile, srodek: new Float32Array(ile * 3), polBoku: new Float32Array(ile).fill(0.5), u: new Float32Array(ile * 3), v: new Float32Array(ile * 3), krycie: new Float32Array(ile).fill(0.3) };
  for (let i = 0; i < ile; i++) {
    const a = 6.283 * los(), z = 2 * los() - 1, r = 5 * Math.cbrt(los()), s = Math.sqrt(1 - z * z), b = 6.283 * los();
    we.srodek.set([r * s * Math.cos(a), r * s * Math.sin(a), 8 + r * z], 3 * i);
    we.u.set([Math.cos(b), Math.sin(b), 0], 3 * i); we.v.set([-Math.sin(b) * 0.6, Math.cos(b) * 0.6, 0.8], 3 * i);
  }
  const { kartki, grupy } = poziomyKartek(we), poziom = n => {
    const k = grupy.filter(g => g.poziom === n).flatMap(g => kartki.slice(g.od, g.od + g.ile)), w = tab => Float32Array.from(k.flatMap(e => [...tab.subarray(3 * e.zrodlo, 3 * e.zrodlo + 3)]));
    return pokrycie({ ile: k.length, srodek: w(we.srodek), u: w(we.u), v: w(we.v), polBoku: Float32Array.from(k, e => e.polBoku), krycie: new Float32Array(k.length).fill(0.3) });
  };
  const pelne = poziom(0);
  for (let n = 1; n <= Math.max(...grupy.map(g => g.poziom)); n++) assert.ok(Math.abs(poziom(n) / pelne - 1) < 0.2, `poziom ${n}: ${(poziom(n) / pelne).toFixed(2)}`);
});

// ------------------------------------------------------------------------------------------------ siew

const R = 5675000, w = 32, h = 16, kod = (v, Z) => Math.round((v - Z.lo) / (Z.hi - Z.lo) * 255);
const p = przygotujPole({ width: w, height: h, data: new Uint8Array(w * h * 4), heightM: new Int16Array(w * h).fill(700),
  temp: new Uint8Array(w * h).fill(kod(0.8, PLACE_T)), moist: new Uint8Array(w * h).fill(kod(0.5, PLACE_M)) }, R, 21);
const LON = 1.2, LAT = 0.21, tu = (lon, lat) => probka(p, lon, lat, {});
const wolny = () => { const z = zegarSiania(() => 0); z.nowaKlatka(); return z; };
const wzory = wzoryZagajnikow();

test('wzory zagajników wypełniają całe oczko i nie sadzą pni na sobie', () => {
  for (let n = 0; n < WZOROW; n++) for (let a = 0; a < PNI; a++) {
    const o = 4 * (n * PNI + a);
    assert.ok(Math.abs(wzory[o]) < 31.7 && Math.abs(wzory[o + 1]) < 31.7);
    for (let b = 0; b < a; b++) { const q = 4 * (n * PNI + b); assert.ok((wzory[o] - wzory[q]) ** 2 + (wzory[o + 1] - wzory[q + 1]) ** 2 > 1.5 ** 2); }
  }
});

test('drzewo i jego obrazek stoją w tym samym miejscu', () => {
  const blisko = oknoDrzew(p, wzory, wolny()), daleko = oknoZagajnikow(p, wolny()), s = tu(LON, LAT);
  assert.equal(blisko.ustaw(LON, LAT, 2, s), true);
  assert.equal(daleko.ustaw(LON, LAT, 2, s), true);
  const Z = [s.x, s.y, s.z].map(x => x / R), LE = Math.hypot(Z[0], Z[2]), E = [Z[2] / LE, 0, -Z[0] / LE].map(x => -x), N = [Z[1] * E[2] - Z[2] * E[1], Z[2] * E[0] - Z[0] * E[2], Z[0] * E[1] - Z[1] * E[0]];
  const osie = (x, y, z) => [E, N, Z].map(o => (x - s.x) * o[0] + (y - s.y) * o[1] + (z - s.z) * o[2]);
  // Kierunki E i N jak na karcie: E w stronę rosnącej długości.
  const obok = tu(LON + 1e-5, LAT), znak = Math.sign((obok.x - s.x) * E[0] + (obok.z - s.z) * E[2]), polnoc = tu(LON, LAT + 1e-5), znakN = Math.sign((polnoc.x - s.x) * N[0] + (polnoc.y - s.y) * N[1] + (polnoc.z - s.z) * N[2]);
  const klucz = (x, y, typ) => `${Math.floor(typ * 200)}`, drzewa = new Map();
  let ileDrzew = 0;
  blisko.stan.forEach((q, k) => { for (let t = 0; t < q.n; t++) { const o = (k * blisko.LIMIT + t) * 8, a = blisko.dane.array, m = osie(q.x + a[o], q.y + a[o + 1], q.z + a[o + 2]); ileDrzew++; const kl = klucz(0, 0, a[o + 3] % 1); drzewa.set(kl, [...(drzewa.get(kl) || []), m]); } });
  assert.ok(ileDrzew > 3000, `${ileDrzew} drzew w oknie`);
  let sprawdzone = 0, obrazkow = 0;
  const pion = [];
  daleko.stan.forEach((q, k) => { for (let t = 0; t < q.n; t++) {
    const o = (k * daleko.LIMIT + t) * 8, a = daleko.dane.array, m = osie(q.x + a[o], q.y + a[o + 1], q.z + a[o + 2]);
    if (Math.hypot(m[0], m[1]) > ZASIEG_DRZEW - 240) continue;
    for (let n = 0; n < a[o + 6]; n++) {
      const v = 4 * (a[o + 7] % 16 * PNI + n), typ = (a[o + 3] + wzory[v + 2]) % 1, x = m[0] + znak * wzory[v], y = m[1] + znakN * wzory[v + 1];
      const kandydaci = drzewa.get(klucz(0, 0, typ)) || [], d = kandydaci.map(c => [Math.hypot(c[0] - x, c[1] - y), c[2] - (m[2] + wzory[v] * a[o + 4] + wzory[v + 1] * a[o + 5])]).sort((c, e) => c[0] - e[0])[0];
      obrazkow++;
      if (!d || d[0] > 0.5) continue;
      sprawdzone++; pion.push(Math.abs(d[1]));
    }
  } });
  pion.sort((a, b) => a - b);
  // Reszta to pnie na brzegu wody i śniegu, które siew drzew pomija osobno, a obrazek rysuje całym zagajnikiem.
  assert.ok(sprawdzone > 0.97 * obrazkow, `${sprawdzone} par z ${obrazkow}`);
  assert.ok(pion[Math.floor(pion.length * 0.9)] < 4, `pionowo 90%: ${pion[Math.floor(pion.length * 0.9)].toFixed(2)} m`);
});

test('okna sięgają dalej niż ich drzewa, a płaty nie zależą od drogi kamery', () => {
  assert.ok(ZAMIANA[1] * 1.08 < ZASIEG_DRZEW && ZASIEG_DRZEW < DALEKI_LAS);
  const o = oknoDrzew(p, wzory, wolny()), plat = k => { const b = k * o.LIMIT * 8; return Array.from(o.dane.array.slice(b, b + o.stan[k].n * 8)); };
  o.ustaw(LON, LAT, 2, tu(LON, LAT));
  const przed = o.stan.map((q, k) => [q.i + ',' + q.j, plat(k)]), krok = 1500 / R / Math.cos(LAT);
  o.ustaw(LON + krok, LAT, 2, tu(LON + krok, LAT));
  o.ustaw(LON, LAT, 2, tu(LON, LAT));
  const po = new Map(o.stan.map((q, k) => [q.i + ',' + q.j, plat(k)]));
  let wspolne = 0;
  for (const [klucz, dane] of przed) if (dane.length && po.has(klucz)) { wspolne++; assert.deepEqual(po.get(klucz), dane); }
  assert.ok(wspolne > 25, `${wspolne}`);
  for (const q of o.stan) assert.ok(q.n <= o.LIMIT);
});

test('rozkazy rysunku trafiają w swoje klasy grup, a rysunek i zmiana lasu przechodzą na atrapie karty', async () => {
  const { atrapaGpu } = await import('./helpers/atrapaGpu.mjs'), THREE = await import('three/webgpu'), { uniform, vec3, vec4, float } = await import('three/tsl');
  const { gestyLas } = await import('../dema/planeta-seamless/gestyLas.js'), { cienPokrycia } = await import('../dema/planeta-seamless/roslinnosc.js');
  const { odstepSiatki, wagaSiatki } = { odstepSiatki: d => d.mul(0.01), wagaSiatki: () => float(1) };
  const karta = atrapaGpu(), renderer = new THREE.WebGPURenderer({ canvas: karta.kanwa, device: karta.device, context: karta.kontekst });
  await renderer.init();
  const kamera = new THREE.PerspectiveCamera(50, 1.8, 1, 9000); kamera.updateMatrixWorld();
  const s = tu(LON, LAT), Z = new THREE.Vector3(s.x, s.y, s.z).normalize(), E = new THREE.Vector3(0, 1, 0).cross(Z).normalize(), N = Z.clone().cross(E);
  const u = { E: uniform(E), N: uniform(N), Z: uniform(Z), baza: uniform(s.h), wys: uniform(2), sun: uniform(new THREE.Vector3(0.3, 0, 0.95)), czas: uniform(0), kamera, sianie: wolny() };
  const obraz = () => { const t = new THREE.DataTexture(new Uint8Array(4), 1, 1); t.needsUpdate = true; return t; };
  u.przestrzenny = uniform(0);
  const zestaw = { ...las, tekstury: { liscie: obraz(), obrazki: obraz(), obrazkiN: obraz(), glebia: obraz() } }, korony = cienPokrycia(u, 920), grupy = cienPokrycia(u, DALEKI_LAS);
  const L = gestyLas(p, u, zestaw, obraz(), { cien: () => float(1), widok: (lok, barwa) => barwa }, korony, grupy, { odstepSiatki, wagaSiatki, atmosfera: () => vec3(0.5) });
  for (const o of L.obiekty) {
    const g = o.geometry, r = g.indirect.array, wierzcholkow = g.index ? g.index.count : g.attributes.position.count;
    const pasy = [g.indirectOffset].flat().map(b => [r[b / 4 + 2], r[b / 4 + 2] + r[b / 4], r[b / 4 + 1]]);
    pasy.forEach(([od, koniec, ile], k) => { assert.equal(od, k ? pasy[k - 1][1] : 0, o.name); assert.equal(ile, 0); if (k === pasy.length - 1) assert.equal(koniec, wierzcholkow, o.name); });
  }
  let najszersza = 0;
  const { korona } = korony; korony.korona = (x, y, z, r, sila) => { najszersza = Math.max(najszersza, r); korona(x, y, z, r, sila); };
  const scena = new THREE.Scene(); scena.add(...L.obiekty);
  L.ustawWariant('gesty');
  const klatki = n => { for (let k = 0; k < n; k++) { u.sianie.nowaKlatka(); L.ustaw(LON, LAT, 2, s); L.krok.update({ renderer }); renderer.render(scena, kamera); } };
  klatki(1);
  assert.equal(L.gotowa, true);
  assert.deepEqual(L.obiekty.map(o => o.visible), [true, true, true, false]);
  klatki(120);
  assert.equal(korony.aktywne.value, 1, 'mapa cienia koron złożona');
  const wersja = L.okno.wersja, daleko = L.daleko.wersja;
  assert.equal(L.obiekty[2].geometry.indirect, L.obiekty[3].geometry.indirect);
  assert.notEqual(L.obiekty[2].geometry.indirectOffset, L.obiekty[3].geometry.indirectOffset);
  assert.ok(!L.obiekty[2].material.depthNode && L.obiekty[3].material.depthNode);
  for (const w of ['przestrzenny', 'gesty', 'przestrzenny']) {
    L.ustawWariant(w); klatki(1);
    const tak = w === 'przestrzenny';
    assert.equal(u.przestrzenny.value, Number(tak));
    assert.deepEqual(L.obiekty.map(o => o.visible), [true, true, true, tak]);
    assert.equal(L.okno.wersja, wersja); assert.equal(L.daleko.wersja, daleko);
    assert.equal(korony.aktywne.value, 1);
  }
  assert.ok(najszersza > 6 && najszersza < 9.8, `cień jednej korony ma ${najszersza.toFixed(1)} m, a nie wielkość zagajnika`);
  L.ustawWariant('dawny'); L.ukryj();
  assert.equal(u.przestrzenny.value, 0);
  assert.equal(L.wlaczona.value, 0);
  assert.ok(L.obiekty.every(o => !o.visible) && !L.gotowa);
  L.ustawWariant('gesty');
  klatki(2);
  assert.equal(korony.aktywne.value, 0, 'po powrocie mapa powstaje od nowa');
  assert.equal(L.ustaw(LON, LAT, 20000, s), true);
  assert.ok(L.obiekty.every(o => !o.visible), 'z wysoka nic się nie rysuje');
  assert.deepEqual(karta.zle, []);
});
