// Palma Nova w ringu: z dawnego miasta znika to, co ona zastępuje, i nic poza tym; w kadłubie jest ujście Zapadliska; bez miasta
// ring jest taki sam jak przedtem. Nad Planetą 21 dawne miasto otacza ją dookoła, a nad dużą Ziemią jest tylko na wyspach przy porcie (`wyspy21.js`),
// więc przy Palma Nova nie ma żadnego jego domu, zostaje sama płyta. Bez karty. Umowa: docs/nowa-gra/KONTRAKT-miasto-rozrywki-w-grze.md, wzór: tor21Przerwa.test.mjs.
import { test } from 'node:test';
import { DLUGI } from './helpers/dlugie.mjs';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as T from 'three/webgpu';
import { uniform } from 'three/tsl';
import { wczytajPrzesla21 } from '../src/3d/ringStocznia/przesla21.js';
import { przytnijGeometrie } from '../src/3d/miastoB/pasazPrzyB.js';
import { siatkiPortowC } from '../src/3d/ringStocznia/portyC.js';
import { stoi21 } from '../src/3d/ringStocznia/rzucajacy21.js';
import { BARWY_STOCZNI } from '../src/3d/ringStocznia/klockiStoczni3D.js';
import { wczytajDzielnice21 } from '../src/3d/ringStocznia/daneDzielnic21.js';
import { rozwiniecie21, wPorcie21 } from '../src/game/ringStocznia/dzielnice21.js';
import { otworyDna21 } from '../src/game/ringStocznia/krawedziePrzerwy21.js';
import { ukladStoczni } from '../src/game/ringStocznia/ukladStoczni.js';
import { ustawMiastoB, wMiescieB } from '../src/game/miastoB/wyciecia21.js';
import { utworzUkladB } from '../src/game/miastoB/uklad.js';
import { ustawPrzerwe21 } from '../src/game/tor21/przerwa21.js';
import { ustawPrzerweKanalu } from '../src/3d/swiatloKanalu.js';
import { zbudujDuzyUklad } from '../src/gra/duzyUklad.js';
import { zbudujUklad } from '../src/gra/mapaUkladu.js';
import { dodajPlanete } from '../src/gra/planeta21/modul.js';
import { STARTY_MIASTA, maBastiony, miastoWlaczone, otworzMiasto, PRZELACZNIK_MIASTA, zPodejsciamiMiasta } from '../src/gra/miastoB/stanMiasta.js';
import { prowadzonePodejscie, utworzKadrRingu } from '../src/gra/stocznia/kadrRingu.js';
import { utworzRejestr } from '../src/gra/przelaczniki.js';
import { wejscieStoczni } from '../src/gra/stocznia/stanStoczni.js';
import { daneMiasta } from './helpers/miastoB.mjs';

const D = daneMiasta(), glb = (nazwa) => { const b = readFileSync(new URL('../assets/' + nazwa + '.glb', import.meta.url)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); };
const zMiastem = (tor = true, bastiony = false, planeta = 'Ziemia') => {
  const mapa = planeta === 'Ziemia' ? zbudujDuzyUklad() : zbudujUklad(); if (planeta !== 'Ziemia') dodajPlanete(mapa, 5675000, 'ring');
  const we = wejscieStoczni(mapa, [], 'C'); if (tor) ustawPrzerwe21(we.orbita);
  const U = utworzUkladB({ orbita: we.orbita, ...D }); ustawMiastoB(we.orbita, U, { bastiony });
  return { U, uklad: ukladStoczni(we) };
};

test('Przełącznik miasta i miejsca startu', () => {
  const R = utworzRejestr(); assert.ok(!miastoWlaczone(R)); R.dodaj(PRZELACZNIK_MIASTA); assert.ok(miastoWlaczone(R), 'domyślnie Palma Nova');
  const dawne = utworzRejestr({ adres: '?miastoRozrywki=dawne' }); dawne.dodaj(PRZELACZNIK_MIASTA); assert.ok(!miastoWlaczone(dawne));
  const we = wejscieStoczni(zbudujDuzyUklad(), [], 'C'); assert.equal(otworzMiasto(dawne, we, D), null); assert.ok(!('miastoB' in we.orbita)); assert.equal(otworzMiasto(R, we, null), null);
  const lista = { opcje: [{ wartosc: 'BRAMA', etykieta: 'b' }], domyslna: 'BRAMA' };
  const goly = ukladStoczni(we); assert.equal(zPodejsciamiMiasta(lista, goly), lista, 'bez miasta lista bez zmian');
  assert.ok(otworzMiasto(R, we, D)); const u = ukladStoczni(we), L = zPodejsciamiMiasta(lista, u); assert.equal(L.domyslna, 'BRAMA'); assert.deepEqual(L.opcje.map((q) => q.wartosc), ['BRAMA', 'PALMA', 'LAGUNA']);
  const U = u.droga.orbita.miastoB.uklad, w = {}; for (const [id, [x, g, h]] of Object.entries(STARTY_MIASTA)) { const p = u.punkty.podejscia[id]; U.naPlan(p.x - u.srodekRingu.x, p.y - u.srodekRingu.y, p.z, w); assert.ok(Math.abs(w.x - x) < .01 && Math.abs(w.g - g) < .01 && Math.abs(w.h - h) < 1e-6); assert.ok(prowadzonePodejscie(utworzKadrRingu(u), id)); if (g > 0) assert.ok(U.woda.poziom(x, g) === 14 && h - 14 > 300, 'start nad wodą, z zapasem na kadłub'); }
  assert.ok(!maBastiony(null) && !maBastiony({ modele: { bastion_zach: {} } }) && maBastiony({ modele: { bastion_zach: {}, bastion_wsch: {} } }));
});

for (const planeta of ['Ziemia', 'Planeta 21']) test(`Wycięcia (${planeta}): domy, ulice, żebra i pasaż według miejsca, bez miasta wszystko wraca`, async (t) => {
  t.mock.method(globalThis, 'fetch', async (url) => new Response(readFileSync(url)));
  const { U, uklad } = zMiastem(true, false, planeta), o = uklad.droga.orbita, m = uklad.droga.montaz, B = o.miastoB, { domy } = await wczytajDzielnice21(), u = rozwiniecie21(o), stoi = stoi21({ domy, orbita: o, u });
  // każdy dom z planu: w głębi miasta nie stoi żaden, poza nim stoją dokładnie te same (nad Ziemią ani jeden, także po zdjęciu Palma Nova)
  let zniklo = 0, zostalo = 0; const lista = [], k0 = Math.floor((U.s0 - 8000) / u.okres), k1 = Math.floor((U.s0 + 45000) / u.okres);
  for (let k = k0; k <= k1; k++) for (let j = 8 * (k & 3); j < domy.length; j += 40) { const x = U.miejsce(k * u.okres + domy[j] * u.skala), d = U.granica.odleglosc(x, domy[j + 1]), r = Math.max(domy[j + 4], domy[j + 5]); if (x < -6000 || x > 43000) continue; const jest = stoi(k, j); lista.push([k, j, d, r, jest]); if (d < -20) { assert.ok(!jest); zniklo++; } else if (jest) zostalo++; }
  delete o.miastoB; let wroci = 0;
  for (const [k, j, d, r, jest] of lista) { const dawniej = stoi(k, j); if (jest) assert.ok(dawniej); if (dawniej && !jest) { wroci++; assert.ok(d < r * .8 + 20 + (domy[j + 3] >= 256 && domy[j + 3] < 300 ? 905 : 0), `dom ${j / 8} zniknął ${d.toFixed(0)} m od granicy`); } }
  assert.ok(zniklo > 2500 && (u.plaski ? zostalo === 0 && wroci === 0 : zostalo > 1200 && wroci > 2000), `${zniklo} ${zostalo} ${wroci}`);
  // przęsła
  const obecne = (k) => [0, 1, 2, 3, 4, 8, 11, 14].map((p) => m.obecny(m.adres(k, p)));
  const pelne = Array(8).fill(true); for (const k of [1000, 1004, 1009, 1011, 1012]) assert.deepEqual(obecne(k), pelne);
  o.miastoB = B;
  assert.deepEqual(obecne(1003), pelne); assert.deepEqual(obecne(1012), pelne); assert.deepEqual(obecne(1009 - o.liczba), obecne(1009));
  assert.deepEqual(obecne(1005), [true, true, true, true, false, false, false, true], 'przy lagunie znika tylko pasaż');
  for (const k of [1008, 1009, 1010]) assert.deepEqual(obecne(k), [true, false, true, false, false, false, false, true], 'ujście: od strony kosmosu wszystko zostaje');
  assert.deepEqual(obecne(1007), [true, true, true, false, false, false, false, true]); assert.deepEqual(obecne(1011), [true, false, true, true, false, false, true, true], 'za bastionem wraca ogród');
  assert.deepEqual([1003, 1004, 1006, 1007, 1009, 1011, 1012, 1005 - o.liczba].map((k) => B.pasaz(k)), [null, 'Pasaz-Brzeg', 'Pasaz-Brzeg', null, null, 'Pasaz-Bastion', null, 'Pasaz-Brzeg']);
  ustawMiastoB(o, U, { bastiony: true }); assert.ok(!m.obecny(m.adres(1007, 1)) && !m.obecny(m.adres(1011, 3)) && m.obecny(m.adres(1006, 1)));
  // pas przy kanale i ulice
  for (const x of [0, 3000, 6300, 9900, 13600]) assert.ok(wPorcie21(o, U.droga(x), 0), `pasaż przy ${x}`); for (const x of [-1500, 14200, 15500, 25000]) assert.ok(!wPorcie21(o, U.droga(x), 0));
  assert.ok(wMiescieB(o, U.droga(5000) - o.obwod, 3000) && !wMiescieB(o, U.droga(80000), 3000));
  ustawMiastoB(o, null); assert.ok(!('miastoB' in o) && !wMiescieB(o, U.droga(5000), 3000)); assert.deepEqual(obecne(1009), pelne);
});

for (const tor of [true, false]) test(`Kadłub z ujściem ${tor ? 'i przerwą na tor' : 'w pełnym ringu'}: pusto w środku, podkład zamyka mury, dno kanału i spód całe`, () => {
  const { U, uklad } = zMiastem(tor), K = uklad.droga.korpus, Z = U.dane.zapadlisko, w = {};
  const siatka = (korpus) => siatkiPortowC([], uklad.poczatek, uniform(new T.Vector3(0, 0, 1)), korpus, BARWY_STOCZNI).find((q) => q.name === 'RingStocznia:korpus').geometry;
  const g = siatka(K), { miastoB, ...bez } = K, g0 = siatka(bez), { brzeg, podklad, wyciete } = g.userData.ujscieB, P = g.attributes.position.array, ix = g.index.array;
  assert.ok(wyciete > 10 && P.every(Number.isFinite) && g.attributes.normal.array.every(Number.isFinite));
  const plan = (i) => { U.naPlan(P[3 * i] - miastoB.cx, P[3 * i + 1] - miastoB.cy, P[3 * i + 2], w); return [w.x, w.g, P[3 * i + 2]]; };
  const pole = (G, od, ile, f = () => true) => { const p = G.attributes.position.array, q = G.index.array; let s = 0; for (let i = od; i < ile; i += 3) { const [a, b, c] = [3 * q[i], 3 * q[i + 1], 3 * q[i + 2]], e = [0, 1, 2].map((k) => p[b + k] - p[a + k]), h = [0, 1, 2].map((k) => p[c + k] - p[a + k]); if (f(a, b, c, p)) s += Math.hypot(e[1] * h[2] - e[2] * h[1], e[2] * h[0] - e[0] * h[2], e[0] * h[1] - e[1] * h[0]) / 2; } return s; };
  // w świetle otworu nie ma nic z kadłuba powyżej dna, a poza nim niczego nie ubyło
  let wSrodku = 0;
  for (let i = 0; i < podklad[0]; i += 3) {
    const v = [0, 1, 2].map((j) => plan(ix[i + j])), sr = [0, 1, 2].map((c) => (v[0][c] + v[1][c] + v[2][c]) / 3);
    if (Math.max(...v.map((q) => q[2])) > -2600 && Math.max(...v.map((q) => Math.abs(q[0]))) < 60000 && U.promienZapadu(sr[0], sr[1]) < .995 && sr[1] > -970) wSrodku++;
  }
  assert.equal(wSrodku, 0, 'kadłub w ujściu');
  const ubylo = pole(g0, 0, g0.index.count) - pole(g, 0, podklad[0]), scian = tor ? 2 : 1;
  // pokład w pół elipsie od y −1540 i ściana kanału na 6,6 km; z przerwą na tor kadłub miasta B ma też stronę wewnętrzną (bez ścian kanału)
  const elipsa = Math.PI / 2 * Z.a * Z.b, wzor = elipsa * scian + 2 * Z.a * 2300;
  assert.ok(Math.abs(ubylo / wzor - 1) < .12, `ubyło ${(ubylo / 1e6).toFixed(1)} km², wzór ${(wzor / 1e6).toFixed(1)}`);
  assert.ok(brzeg[1] > brzeg[0]);
  // podkład: mury patrzą do środka, stoją za licem i sięgają od nabrzeża do dna
  let mury = 0, dol = Infinity, gora = -Infinity;
  for (let i = podklad[0]; i < podklad[1]; i += 3) {
    const v = [0, 1, 2].map((j) => plan(ix[i + j])), e = [0, 1, 2].map((c) => v[1][c] - v[0][c]), f = [0, 1, 2].map((c) => v[2][c] - v[0][c]);
    // plan jest lewoskrętny, więc normalna na zewnątrz bryły ma odwrotny znak
    const n = [-(e[1] * f[2] - e[2] * f[1]), -(e[2] * f[0] - e[0] * f[2]), -(e[0] * f[1] - e[1] * f[0])], dl = Math.hypot(...n); assert.ok(dl > 1, 'trójkąt zdegenerowany');
    const [x, gg, z] = [0, 1, 2].map((c) => (v[0][c] + v[1][c] + v[2][c]) / 3), q = U.promienZapadu(x, gg);
    if (Math.abs(n[2]) / dl > .5) { assert.ok(n[2] > 0 && (z > -415 || (gg < -960 && Math.abs(z + 419 - U.dane.lustroDna) < 6)), 'wierzch nabrzeża albo progu portu'); continue; }
    const kat = Math.atan2((gg - Z.g) / Z.b, (x - Z.x) / Z.a) * 180 / Math.PI; assert.ok(!(q < .52 && gg > -600 && Math.abs(kat - 57) < 27), 'Brama Drugiego Dna zasłonięta');
    if (q < 1.02 && gg > -970 && Math.abs(Math.abs(x - Z.x) - Z.a) > 1) { mury++; assert.ok(n[0] * (Z.x - x) + n[1] * (Z.g - gg) > 0, `mur tyłem przy ${x.toFixed(0)}, ${gg.toFixed(0)}`); assert.ok(Z.pietra.some(([r]) => q > r && q < r + .012), `mur w q ${q}`); dol = Math.min(dol, ...v.map((p) => p[2])); gora = Math.max(gora, ...v.map((p) => p[2])); }
  }
  assert.ok(mury > 400 && Math.abs(dol + 419 + 2175 + 8) < .5 && Math.abs(gora + 419 - 19) < .5, `${mury} ${dol} ${gora}`);
  g.dispose(); g0.dispose();
});

test('Przycięty pasaż: tylko właściwa strona płaszczyzny, reszta modelu bez zmian', () => {
  const g = new T.BoxGeometry(100, 100, 100, 4, 4, 4); g.setAttribute('color', new T.BufferAttribute(new Float32Array(g.attributes.position.count * 4).fill(.5), 4));
  const w = przytnijGeometrie(g, [{ os: 1, od: -20 }]), p = w.attributes.position, ix = w.index; let pole = 0, najnizej = Infinity; const a = new T.Vector3(), b = new T.Vector3(), c = new T.Vector3();
  for (let i = 0; i < ix.count; i += 3) { a.fromBufferAttribute(p, ix.getX(i)); b.fromBufferAttribute(p, ix.getX(i + 1)); c.fromBufferAttribute(p, ix.getX(i + 2)); najnizej = Math.min(najnizej, a.y, b.y, c.y); const n = b.clone().sub(a).cross(c.clone().sub(a)); pole += n.length() / 2; assert.ok(n.dot(new T.Vector3().fromBufferAttribute(w.attributes.normal, ix.getX(i))) > 0, 'zwrot'); }
  assert.ok(Math.abs(najnizej + 20) < 1e-4 && Math.abs(pole - (4 * 100 * 70 + 100 * 100)) < 1, `${najnizej} ${pole}`); assert.ok(w.attributes.color.array.every((v) => Math.abs(v - .5) < 1e-6));
});

for (const planeta of ['Ziemia', 'Planeta 21']) test(`Ring z miastem (${planeta}): nic z dawnego miasta nie wchodzi w Palma Nova, a poza nią nie brakuje niczego`, { ...DLUGI, timeout: 240000 }, async (t) => {
  t.mock.method(globalThis, 'fetch', async (url) => new Response(readFileSync(url)));
  const { U, uklad } = zMiastem(true, false, planeta), wyspy = planeta === 'Ziemia', o = uklad.droga.orbita, { montaz, pula } = uklad.droga, B = o.miastoB, atrapa = { usuwa: () => false, bezMiejsca: () => false, pasaz: () => null, pasPlyty: (a, b, c, d, t) => new Uint8Array(t.length) }, S = uklad.srodekRingu;
  const P = await wczytajPrzesla21(uklad, uniform(new T.Vector3(0, 0, 1)), glb('terra-nova/orbita-21'), glb('terra-nova/frachtowiec-m03/M03-pokaz'), (plik, lod) => glb('ships3d/' + plik + '_lod' + lod));
  t.after(() => { ustawPrzerweKanalu(null); for (const m of P.siatki) m.geometry.dispose(); for (const m of new Set(P.siatki.map((q) => q.material))) m.dispose(); });
  let czas = 10; const w = {}, p = {};
  const ustaw = (x, g, h, obrot) => { U.naRing(x, g, h, p); pula.luk = U.droga(x); const k = p.kurs + obrot, c = Math.cos(k), s = Math.sin(k), X = p.x + S.x, Y = p.y + S.y; P.pozycja(X, Y, p.z, czas += .37, true, { position: { x: X - c * 1800, y: Y - s * 1800, z: p.z + 700 }, fov: 50, aspect: 32 / 9, viewH: 1080, przod: [c * .93, s * .93, -.36] }); };
  const kazdy = (f) => { for (const m of P.siatki) { const G = m.geometry, n = G.instanceCount, nazwa = m.name.replace(/^RingStocznia:(21:)?/, ''); if (!G.isInstancedBufferGeometry || !(n > 0) || nazwa === 'Skorupa miasta' || nazwa.startsWith('lewa:')) continue; const a = G.attributes, q = (a.miejsceTN ?? a.drogaA)?.data, tab = q ? q.array : a.osadzenie.array, skok = q ? q.stride : 4, adresy = m.userData.adresyMiasta ?? m.userData.adresyTN ?? null;
    for (let i = 0; i < n; i++) { const k = i * skok; let x = tab[k], y = tab[k + 1], z = tab[k + 2]; if (a.drogaA) { x = (x + tab[k + 4]) / 2; y = (y + tab[k + 5]) / 2; z = (z + tab[k + 6]) / 2; } U.naPlan(x + m.position.x - pula.cx, y + m.position.y - pula.cy, z, w); f(nazwa, adresy ? adresy[i] : -1, w.x, w.g, w.h); } } };
  // dach tarasu, galerie techniczne nad miastem i kanał zostają
  const przyciety = /^Pasaz-(Brzeg|Bastion)/, nasze = (x, g, h) => g > 40 && h < 3500 && U.granica.odleglosc(x, g) < -140 && g < 8800, wPasie = (n, x, g) => !przyciety.test(n) && /^(Pasaz|Ogrod|Peron|Auta|Kolej|Latarnie|Piesi)/.test(n) && g > -640 && g <= 40 && x > U.pas[0] + 150 && x < U.pas[1] - 150;
  let porownane = 0;
  for (const [x, g, h, obrot] of [[0, -2160, 419, 0], [6000, -2160, 419, 0], [9900, -2160, 419, -1.2], [16000, 1500, 1200, .4], [30000, -2160, 419, 0], [37500, 3000, 900, 2.6], [-2500, 4000, 800, 0], [-30000, -2160, 419, 0]]) {
    const opis = `x ${x}, g ${g}`, sa = new Set(); o.miastoB = B; montaz.rewizja++; ustaw(x, g, h, obrot);
    const zly = (n, id, a, b, c) => { if (nasze(a, b, c) || wPasie(n, a, b)) assert.fail(`${opis}: ${n} (${id}) stoi w Palma Nova: x ${a.toFixed(0)} g ${b.toFixed(0)} h ${c.toFixed(0)}`); if (id >= 0) sa.add(n.replace(/-(LOD|P)$/, '') + id); };
    kazdy(zly); ustaw(x + 3, g, h, obrot); kazdy(zly);      // druga klatka: ruch uliczny bez przebudowy list
    o.miastoB = atrapa; montaz.rewizja++; ustaw(x, g, h, obrot); let brak = 0, przyklad = '', byly = 0;
    kazdy((n, id, a, b, c) => {
      if (id < 0) return; if (nasze(a, b, c)) { byly++; return; }
      const daleko = b <= 40 ? a < U.pas[0] - 1000 || a > U.pas[1] + 1500 || !/^(Pylon|PasDna|Pasaz|Ogrod|Taras|Wneka|Ulice|Estakady|Peron|Gaj|Podszyt|Zieleńce|Latarnie)/.test(n) : b > 8800 ? c > 3500 : U.granica.odleglosc(a, b) > (/^(Wieza|Arkadia|Skwer|Korona)/.test(n) ? 950 : /^(Ulice|Estakady|Świetliki|Latarnie|Sygnal|Peron)/.test(n) ? 260 : 120);
      if (!daleko) return; porownane++; if (!sa.has(n.replace(/-(LOD|P)$/, '') + id)) { brak++; przyklad ||= `${n} ${id}: x ${a.toFixed(0)} g ${b.toFixed(0)} h ${c.toFixed(0)}`; }
    });
    assert.equal(brak, 0, `${opis}: brakuje ${brak} rzeczy, np. ${przyklad}`); if (x > 5000 && x < 31000) assert.ok(wyspy ? byly === 0 : byly > 500, `${opis}: dawniej stało tu miasto (${byly})`);
  }
  assert.ok(porownane > (wyspy ? 4000 : 20000), `${porownane}`);
  // dno kanału w ujściu: płyta zamiast żebra wszędzie poza otworem, którym zjeżdżają puste platformy toru
  o.miastoB = B; montaz.rewizja++; ustaw(9900, -2160, 419, 0); const zjazd = otworyDna21(o)[1].od, zjazdDo = otworyDna21(o)[1].do, plyty = []; kazdy((n, id, a, b) => { if (n === 'PasDna') plyty.push(a); });
  assert.ok(plyty.length >= 1 && plyty.every((a) => a > 5100 && a < 14700 && (U.droga(a) + 473 < zjazd + 1 || U.droga(a) - 473 > zjazdDo - 1)), `${plyty.map(Math.round)} wobec ${U.miejsce(zjazd).toFixed(0)}…${U.miejsce(zjazdDo).toFixed(0)}`);
  // skorupa miasta: nad Zapadliskiem i pod laguną nie ma dawnej płyty, na ścianie nad wzgórzami i za krańcami jest. Nad Ziemią ściany nie ma, za krańcami leży płaska płyta
  o.miastoB = B; montaz.rewizja++; ustaw(9000, -2160, 419, 0); const m = P.siatki.find((q) => q.name.endsWith('Skorupa miasta')), G = m.geometry, poz = G.attributes.position.array, ix = G.index.array; let sciana = 0, zaKrancem = 0;
  for (let i = 0; i < G.drawRange.count; i += 3) { let a = 0, b = 0, c = 0; for (let j = 0; j < 3; j++) { const q = 3 * ix[i + j]; U.naPlan(poz[q] + m.position.x - pula.cx, poz[q + 1] + m.position.y - pula.cy, poz[q + 2], w); a += w.x / 3; b += w.g / 3; c += w.h / 3; } if (c > 3000 || b < 5) continue; assert.ok(U.promienZapadu(a, b) > .97, `płyta nad Zapadliskiem: x ${a.toFixed(0)} g ${b.toFixed(0)}`); if (b < 8700 && Math.abs(c) < 5 && a > 200 && a < 36500) assert.fail(`płyta pod miastem: x ${a.toFixed(0)} g ${b.toFixed(0)}`); if (c > 1500 && a > 0 && a < 30000) sciana++; if (a < -2000 && a > -20000) zaKrancem++; }
  assert.ok((wyspy ? sciana === 0 && zaKrancem > 50 : sciana > 500 && zaKrancem > 500), `${sciana} ${zaKrancem}`);
});
