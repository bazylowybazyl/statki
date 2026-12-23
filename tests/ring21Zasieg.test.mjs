// Ring Terra Novy nad Planetą 21: wysyłka buforów, zasięg rysowania i pamięć przekrojów nawierzchni (bez GPU).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as T from 'three/webgpu';
import { uniform } from 'three/tsl';
import { describePlanet } from '../src/3d/planetGen/planetGenSpec.js';
import { wczytajPrzesla21, ZASIEG_PRZESEL } from '../src/3d/ringStocznia/przesla21.js';
import { ukladStoczni } from '../src/game/ringStocznia/ukladStoczni.js';
import { punktOrbity21 } from '../src/game/ringStocznia/orbita21.js';
import { zbudujUklad } from '../src/gra/mapaUkladu.js';
import { zbudujDuzyUklad } from '../src/gra/duzyUklad.js';
import { dodajPlanete } from '../src/gra/planeta21/modul.js';
import { wejscieStoczni } from '../src/gra/stocznia/stanStoczni.js';
import { budzetPorcji } from '../src/gra/stocznia/modul.js';

const glb = nazwa => {
  const b = readFileSync(new URL('../assets/' + nazwa + '.glb', import.meta.url));
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
};

test('Ring 21: bufory bez pełnej wysyłki co rysunek, miasto i kanał do zasięgu, nawierzchnia z pamięci równa świeżej', async t => {
  t.mock.method(globalThis, 'fetch', async url => new Response(readFileSync(url)));
  const mapa = zbudujUklad(undefined, { orbity: 10 });
  dodajPlanete(mapa, describePlanet({ type: 'terran', seed: 21 }).rKm * 1000, 'ring');
  const buduj = async () => {
    const a = ukladStoczni(wejscieStoczni(mapa, [], 'C'));
    const P = await wczytajPrzesla21(a, uniform(new T.Vector3(0, 0, 1)), glb('terra-nova/orbita-21'),
      glb('terra-nova/frachtowiec-m03/M03-pokaz'), (plik, lod) => glb('ships3d/' + plik + '_lod' + lod));
    t.after(() => {
      for (const m of P.siatki) m.geometry.dispose();
      for (const m of new Set(P.siatki.map(m => m.material))) m.dispose();
    });
    const o = a.droga.orbita;
    const ustaw = (sektor, czas = 1) => {
      const luk = sektor * o.krok + 300, p = punktOrbity21(a.srodekRingu, o, luk, 0, -350);
      a.droga.pula.luk = luk;
      const c = Math.cos(p.kurs), s = Math.sin(p.kurs);
      P.pozycja(p.x, p.y, -350, czas, true, { position: { x: p.x - c * 1800, y: p.y - s * 1800, z: 350 }, fov: 50, aspect: 16 / 9, przod: [c * .93, s * .93, -.36] });
    };
    return { P, o, ustaw, skorupa: P.siatki.find(m => m.name === 'RingStocznia:21:Skorupa miasta') };
  };
  const A = await buduj(), { P, o } = A;
  A.ustaw(40);

  // three r183 wysyła atrybut z DynamicDrawUsage W CAŁOŚCI przy każdym rysunku siatki (partia dalekiej zabudowy:
  // 6,8 MB na klatkę) — bufory ringu idą zakresem (`zbierzZakres`) albo po `needsUpdate`.
  for (const m of P.siatki) {
    const g = m.geometry;
    for (const [nazwa, at] of [...Object.entries(g.attributes), ['indeks', g.index]]) {
      if (!at) continue;
      const zrodlo = at.isInterleavedBufferAttribute ? at.data : at;
      assert.notEqual(zrodlo.usage, T.DynamicDrawUsage, m.name + ' / ' + nazwa);
    }
  }

  // Nawierzchnia miasta sięga za tarczę planety (ring znika za nią ok. 4100 km dalej po łuku) w obie strony.
  const zasieg = (g) => {
    const p = g.attributes.position.array, ix = g.index.array;
    let max = 0, n = 0;
    for (let i = 0; i < g.drawRange.count; i++) {
      const v = ix[i] * 3, d = Math.hypot(p[v], p[v + 1]);
      assert.ok(Number.isFinite(d));
      if (d > max) max = d;
      n++;
    }
    return { max, n };
  };
  const s40 = zasieg(A.skorupa.geometry);
  assert.ok(s40.max > 4.0e6 && s40.max < 4.4e6, 'zasięg nawierzchni ' + s40.max);
  assert.ok(s40.n / 3 > 110000 && s40.n / 3 < 170000, 'trójkąty nawierzchni ' + s40.n / 3);

  // Uproszczone żebra kanału stoją do ZASIEG_PRZESEL sektorów (335 km) po obu stronach, ani jedno dalej.
  const zebra = P.siatki.find(m => m.name === 'RingStocznia:21:Pylon-LOD').geometry;
  let najdalej = 0;
  for (let i = 0; i < zebra.instanceCount; i++) najdalej = Math.max(najdalej, Math.hypot(zebra.attributes.osadzenie.getX(i), zebra.attributes.osadzenie.getY(i)));
  assert.ok(zebra.instanceCount > 1200, 'żeber ' + zebra.instanceCount);
  assert.ok(najdalej > (ZASIEG_PRZESEL - 1) * o.krok && najdalej < (ZASIEG_PRZESEL + 1) * o.krok, 'najdalsze żebro ' + najdalej);
  // …i w buforze od najbliższych: zasłonięte żebra widziane wzdłuż kanału odpadają na teście głębi.
  const od = i => Math.hypot(zebra.attributes.osadzenie.getX(i), zebra.attributes.osadzenie.getY(i));
  assert.ok(od(0) < 12 * o.krok && od(zebra.instanceCount - 1) > 170 * o.krok);

  // Pamięć przekrojów: droga 40 → 41 → 47 → 40 daje te same liczby co pierwsza budowa w sektorze 40,
  // a sektor 47 dojechany z pamięcią równa się świeżej budowie w 47.
  // tylko zapisana część buforów (wierszy bywa o kilka mniej niż miejsc — dalej leżą liczby poprzedniej budowy)
  const kopia = g => {
    const i = g.index.array.slice(0, g.drawRange.count);
    let w = 0;
    for (const v of i) if (v >= w) w = v + 1;
    return { p: g.attributes.position.array.slice(0, 3 * w), u: g.attributes.ulice.array.slice(0, 4 * w), i, n: g.drawRange.count };
  };
  const pierwsza = kopia(A.skorupa.geometry);
  A.ustaw(41); A.ustaw(47);
  const dojechana = kopia(A.skorupa.geometry);
  const B = await buduj();
  B.ustaw(47);
  const swieza = kopia(B.skorupa.geometry);
  // Liczby z pamięci i świeże różnią się najwyżej ostatnim bitem float32 (położenie wiersza zaokrągla się inaczej
  // przy innym sektorze oka) — przy 4 tys. km od początku siatki to ułamek metra.
  const rowne = (x, y, co) => {
    assert.equal(x.length, y.length, co);
    for (let i = 0; i < x.length; i++) {
      if (Math.abs(x[i] - y[i]) > 1e-3 + 2.5e-7 * Math.abs(x[i])) assert.fail(`${co}[${i}]: ${x[i]} ≠ ${y[i]}`);
    }
  };
  assert.equal(dojechana.n, swieza.n);
  assert.deepEqual(dojechana.i, swieza.i);
  rowne(dojechana.p, swieza.p, 'położenia 47');
  rowne(dojechana.u, swieza.u, 'atrybuty 47');
  A.ustaw(40);
  const powrot = kopia(A.skorupa.geometry);
  assert.equal(powrot.n, pierwsza.n);
  assert.deepEqual(powrot.i, pierwsza.i);
  rowne(powrot.p, pierwsza.p, 'położenia 40');
});

test('Ring przy dużej Ziemi: nawierzchnia sięga za tarczę planety, a wiersze mieszczą się przy każdym położeniu oka', async t => {
  t.mock.method(globalThis, 'fetch', async url => new Response(readFileSync(url)));
  const a = ukladStoczni(wejscieStoczni(zbudujDuzyUklad(), [], 'C')), o = a.droga.orbita;
  const P = await wczytajPrzesla21(a, uniform(new T.Vector3(0, 0, 1)), glb('terra-nova/orbita-21'),
    glb('terra-nova/frachtowiec-m03/M03-pokaz'), (plik, lod) => glb('ships3d/' + plik + '_lod' + lod));
  t.after(() => {
    for (const m of P.siatki) m.geometry.dispose();
    for (const m of new Set(P.siatki.map(m => m.material))) m.dispose();
  });
  const g = P.siatki.find(m => m.name === 'RingStocznia:21:Skorupa miasta').geometry, p = g.attributes.position.array, ix = g.index.array;
  // cięciwa do miejsca, w którym ring chowa się za Ziemią
  const horyzont = 2 * o.r * Math.sin(Math.acos((o.r - o.wysokosc) / o.r));
  // cała siatka wierszy powtarza się co 24 sektory, porty mają własne wiersze, a za połową obwodu numer sektora przeskakuje
  for (const start of [0, -2310, Math.round(o.liczba / 2) - 12]) for (let i = 0; i < 24; i++) {
    const luk = (start + i) * o.krok + 300, q = punktOrbity21(a.srodekRingu, o, luk, 0, -350), c = Math.cos(q.kurs), s = Math.sin(q.kurs);
    a.droga.pula.luk = luk;
    P.pozycja(q.x, q.y, -350, 1, true, { position: { x: q.x - c * 1800, y: q.y - s * 1800, z: 350 }, fov: 50, aspect: 16 / 9, przod: [c * .93, s * .93, -.36] });
    if (i % 8) continue;
    let max = 0;
    for (let j = 0; j < g.drawRange.count; j++) max = Math.max(max, Math.hypot(p[ix[j] * 3], p[ix[j] * 3 + 1]));
    assert.ok(max > horyzont && max < horyzont * 1.03, `sektor ${start + i}: ${max.toFixed(0)} wobec ${horyzont.toFixed(0)}`);
  }
});

test('Ring 21: przebudowa miasta w porcjach równa przebudowie naraz; w trakcie obraz stoi na poprzednim stanie, a ruch i piesi jadą dalej', async t => {
  t.mock.method(globalThis, 'fetch', async url => new Response(readFileSync(url)));
  const mapa = zbudujUklad(undefined, { orbity: 10 });
  dodajPlanete(mapa, describePlanet({ type: 'terran', seed: 21 }).rKm * 1000, 'ring');
  const buduj = async () => {
    const a = ukladStoczni(wejscieStoczni(mapa, [], 'C')), o = a.droga.orbita;
    const P = await wczytajPrzesla21(a, uniform(new T.Vector3(0, 0, 1)), glb('terra-nova/orbita-21'),
      glb('terra-nova/frachtowiec-m03/M03-pokaz'), (plik, lod) => glb('ships3d/' + plik + '_lod' + lod));
    t.after(() => {
      for (const m of P.siatki) m.geometry.dispose();
      for (const m of new Set(P.siatki.map(m => m.material))) m.dispose();
    });
    // Oko nisko nad ulicami, 7 km od kanału: domy z bliska, auta na bocznych ulicach, piesi na chodnikach.
    const ustaw = (metry, budzet = null) => {
      const luk = 40.5 * o.krok + metry, p = punktOrbity21(a.srodekRingu, o, luk, -7000, -380);
      a.droga.pula.luk = luk;
      const c = Math.cos(p.kurs), s = Math.sin(p.kurs);
      P.pozycja(p.x, p.y, -380, 5, true, { position: { x: p.x, y: p.y, z: -380 }, fov: 50, aspect: 16 / 9, przod: [c, s, 0] }, budzet);
      // oko w układzie siatek miasta (względem początku grupy stoczni)
      return { x: p.x - a.poczatek.x, y: p.y - a.poczatek.y };
    };
    return { P, o, ustaw };
  };
  const RUCHOME = /:(Auta|Kolej|Kolej-LOD|Piesi|Styk|Odbicia|Taksowka|Kurier|Omnibus)$/;
  const stale = P => P.miasto.siatki.filter(m => m.geometry.isInstancedBufferGeometry && !RUCHOME.test(m.name));
  // Stan siatek stałych: licznik instancji, położenie siatki, wersja bufora (rośnie przy zleceniu wysyłki na kartę)
  // i zapisana część tablicy. Karta widzi tablicę dopiero po wysyłce — w trakcie przebudowy liczy się wersja.
  const obraz = P => stale(P).map(m => {
    const g = m.geometry, n = g.instanceCount, at = Object.values(g.attributes).find(a => a.isInterleavedBufferAttribute && a.data.isInstancedInterleavedBuffer);
    return { nazwa: m.name, n, x: m.position.x, y: m.position.y, wersja: at ? at.data.version : 0, dane: at ? at.data.array.slice(0, n * at.data.stride) : null };
  });
  const rowne = (x, y, co, { dane = true, wersja = false } = {}) => {
    assert.equal(x.length, y.length);
    for (let i = 0; i < x.length; i++) {
      assert.equal(x[i].nazwa, y[i].nazwa);
      assert.equal(x[i].n, y[i].n, co + ': liczba instancji ' + x[i].nazwa);
      assert.equal(x[i].x, y[i].x, co + ': początek ' + x[i].nazwa);
      assert.equal(x[i].y, y[i].y, co + ': początek ' + x[i].nazwa);
      if (wersja) assert.equal(x[i].wersja, y[i].wersja, co + ': wysyłka bufora ' + x[i].nazwa);
      if (dane && x[i].dane) assert.deepEqual(x[i].dane, y[i].dane, co + ': dane ' + x[i].nazwa);
    }
  };
  const BEZ_ZMIAN = { dane: false, wersja: true };
  // Położenia pieszych w układzie grupy stoczni (początek siatki + instancja) — nie zależą od początku siatki.
  const piesi = P => {
    const m = P.miasto.siatki.find(s => s.name === 'RingStocznia:21:Piesi'), d = m.geometry.attributes.miejsceTN.data;
    const w = [];
    for (let i = 0; i < m.geometry.instanceCount; i++) w.push([m.position.x + d.array[i * d.stride], m.position.y + d.array[i * d.stride + 1], d.array[i * d.stride + 2]]);
    return w;
  };
  const auta = P => P.miasto.siatki.find(s => s.name === 'RingStocznia:21:Auta').geometry.instanceCount;
  // Zegar testu: każde pytanie o czas to 1 ms, budżet 0 — dokładnie jeden krok przebudowy na wywołanie.
  const zegar = () => { let n = 0; return { ms: 0, teraz: () => ++n }; };

  const N = await buduj(), S = await buduj();   // N — naraz (wzorzec), S — w porcjach
  N.ustaw(-290); S.ustaw(-290, zegar());
  assert.equal(S.P.miasto.wToku(), false, 'pierwsza budowa idzie naraz');
  rowne(obraz(S.P), obraz(N.P), 'pierwsza budowa');
  assert.ok(S.P.stan.miasto.domy > 3000 && S.P.stan.miasto.piesi > 5 && S.P.stan.miasto.dojazdy > 50, JSON.stringify(S.P.stan.miasto));

  // 1) Przesunięcie oka o 230 m w tym samym sektorze: przebudowa w wielu krokach (powyżej 250 m kończy się naraz —
  //    pasy przenikania domów liczą na ten sufit drogi oka, `LOD_DOMOW.zapas`).
  const przed = obraz(S.P), autPrzed = auta(S.P);
  N.ustaw(-60);
  let krokow = 0;
  const B = zegar();
  for (S.ustaw(-60, B); S.P.miasto.wToku(); S.ustaw(-60, B)) {
    krokow++;
    assert.ok(krokow < 2000, 'przebudowa się nie kończy');
    rowne(obraz(S.P), przed, 'w trakcie przebudowy (krok ' + krokow + ')', BEZ_ZMIAN);
    assert.ok(Math.abs(auta(S.P) - autPrzed) < autPrzed * .2, 'auta w trakcie: ' + auta(S.P) + ' wobec ' + autPrzed);
    assert.ok(S.P.stan.miasto.piesi > 5, 'piesi w trakcie');
  }
  assert.ok(krokow > 20, 'przebudowa poszła w ' + krokow + ' krokach');
  rowne(obraz(S.P), obraz(N.P), 'po przebudowie w porcjach');
  assert.equal(auta(S.P), auta(N.P));
  assert.deepEqual(piesi(S.P), piesi(N.P));

  // 2) Krok przez granicę sektora (120 m): początek siatek zmienia się na starcie przebudowy, a listy chodników
  //    z poprzedniej budowy jadą razem z nim — pieszy widziany przed krokiem stoi w świecie tam, gdzie stał.
  const piesiPrzed = piesi(S.P), okoPrzed = S.ustaw(-60, B);
  const przed2 = obraz(S.P);
  N.ustaw(60);
  const B2 = zegar();
  S.ustaw(60, B2);
  assert.equal(S.P.miasto.wToku(), true);
  rowne(obraz(S.P), przed2, 'granica sektora, pierwszy krok', BEZ_ZMIAN);
  const wTrakcie = piesi(S.P);
  let wspolnych = 0;
  for (const p of wTrakcie) {
    if (Math.hypot(p[0] - okoPrzed.x, p[1] - okoPrzed.y) > 250) continue;   // poza zasięgiem widzenia sprzed kroku
    assert.ok(piesiPrzed.some(q => Math.abs(q[0] - p[0]) < .02 && Math.abs(q[1] - p[1]) < .02 && Math.abs(q[2] - p[2]) < .02), 'pieszy przestawiony przy zmianie początku: ' + p);
    wspolnych++;
  }
  assert.ok(wspolnych > 3, 'pieszych wspólnych ' + wspolnych);
  for (krokow = 0; S.P.miasto.wToku(); S.ustaw(60, B2)) assert.ok(++krokow < 2000);
  rowne(obraz(S.P), obraz(N.P), 'po zmianie sektora w porcjach');
  assert.deepEqual(piesi(S.P), piesi(N.P));

  // 3) Skok oka (teleport) idzie naraz także z budżetem — stary stan stoi gdzie indziej.
  N.ustaw(9000); S.ustaw(9000, zegar());
  assert.equal(S.P.miasto.wToku(), false);
  rowne(obraz(S.P), obraz(N.P), 'skok oka');
});

test('Ring 21: budżet porcji bierze zapas klatki w granicach 5–25% taktu i 3 ms', () => {
  // 240 Hz, zwykła klatka: ruch 1,1 ms, reszta 1,8 ms ± 0,2 — zostaje ok. 0,35 ms na porcje
  const T = 1000 / 240, K = { takt: T, ruch: 1.1, reszta: 1.8, odchylenie: .2 };
  const zwykla = budzetPorcji(K, .1);
  assert.ok(zwykla > .25 && zwykla < .6, String(zwykla));
  // wywołanie ruszyło 1,6 ms po znaczniku klatki: zostaje dolna granica (przebudowa kończy się mimo spóźnień)
  assert.equal(budzetPorcji(K, 1.6), .05 * T);
  // nierówna reszta klatki zabiera zapas
  assert.equal(budzetPorcji({ ...K, odchylenie: .8 }, .1), .05 * T);
  // lekka klatka przy 240 Hz: najwyżej ćwierć taktu
  assert.equal(budzetPorcji({ ...K, ruch: .1, reszta: .5 }, .1), .25 * T);
  // 60 Hz: zapasu jest dużo, ale porcja nie przekracza 3 ms
  assert.equal(budzetPorcji({ ...K, takt: 1000 / 60 }, .1), 3);
});
