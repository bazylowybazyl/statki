// Przerwa w ringu Terra Novy na tor szybkiego ruchu: na przęsłach 160–857 nie ma niczego z miasta ani kadłuba, a po obu stronach
// krawędzi miasto jest pełne. Bez karty; Planeta 21 i ring dużej Ziemi. Kontrakt: docs/nowa-gra/KONTRAKT-tor-w-grze.md.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as T from 'three/webgpu';
import { uniform } from 'three/tsl';
import katalog from '../src/3d/haloRing/terraNova/katalog.json' with { type: 'json' };
import { describePlanet } from '../src/3d/planetGen/planetGenSpec.js';
import { wczytajPrzesla21 } from '../src/3d/ringStocznia/przesla21.js';
import { siatkiPortowC } from '../src/3d/ringStocznia/portyC.js';
import { BARWY_STOCZNI } from '../src/3d/ringStocznia/klockiStoczni3D.js';
import { wczytajDzielnice21 } from '../src/3d/ringStocznia/daneDzielnic21.js';
import { ustawPrzerweKanalu } from '../src/3d/swiatloKanalu.js';
import { UkladCiagow } from '../src/game/propaganda/ukladCiagow.js';
import { bramaWPrzerwie21, celZaBrama21, lukBramy21, poleBramy21 } from '../src/game/ringStocznia/bramy21.js';
import { rozwiniecie21, wPorcie21 } from '../src/game/ringStocznia/dzielnice21.js';
import { otworyDna21, przekrojTarasu21, studniaNawy } from '../src/game/ringStocznia/krawedziePrzerwy21.js';
import { montazOrbity21, punktOrbity21 } from '../src/game/ringStocznia/orbita21.js';
import { ukladStoczni } from '../src/game/ringStocznia/ukladStoczni.js';
import { PRZERWA_21, ustawPrzerwe21 } from '../src/game/tor21/przerwa21.js';
import { SKRAJNIA_TORU, utworzTrase21 } from '../src/game/tor21/trasa21.js';
import { zbudujUklad } from '../src/gra/mapaUkladu.js';
import { zbudujDuzyUklad } from '../src/gra/duzyUklad.js';
import { dodajPlanete } from '../src/gra/planeta21/modul.js';
import { wejscieStoczni } from '../src/gra/stocznia/stanStoczni.js';
import { rozpoznajRing, utworzKadrRingu } from '../src/gra/stocznia/kadrRingu.js';

// AGENT: `nawierzchnia21.js` jest w pracy innej sesji i dostaje wstawkę na końcu. Do tego czasu sprawdzian skorupy miasta czeka.
const SKORUPA_GOTOWA = readFileSync(new URL('../src/3d/ringStocznia/nawierzchnia21.js', import.meta.url), 'utf8').includes('sektorWPrzerwie21');

const glb = (nazwa) => { const b = readFileSync(new URL('../assets/' + nazwa + '.glb', import.meta.url)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); };
const mapa21 = () => { const m = zbudujUklad(undefined, { orbity: 10 }); dodajPlanete(m, describePlanet({ type: 'terran', seed: 21 }).rKm * 1000, 'ring'); return m; };
const PLANETY = [['Planeta 21', mapa21], ['Ziemia', () => zbudujDuzyUklad()]];
const zPrzerwa = (mapa) => { const we = wejscieStoczni(mapa(), [], 'C'); ustawPrzerwe21(we.orbita); return ukladStoczni(we); };
// Nad Ziemią miasto stoi tylko na wyspach przy porcie i w Palma Nova (`wyspy21.js`), więc na krawędziach przerwy zostają kanał, pasaż i kadłub bez dzielnic.
const naWyspach = (nazwa) => nazwa === 'Ziemia';
const zawin = (x, n) => x - n * Math.floor(x / n);
/** Ile metrów w głąb przerwy leży miejsce `s` (≤ 0 — w mieście). */
const wGlab = (o, s) => { const q = zawin(s, o.obwod); return Math.min(q - PRZERWA_21.od * o.krok, PRZERWA_21.do * o.krok - q); };

for (const [nazwa, mapa] of PLANETY) {
  test(`Przerwa, ${nazwa}: miasto, adresy przęseł i bramy znikają między krawędziami i nigdzie indziej`, () => {
    const o = wejscieStoczni(mapa(), [], 'C').orbita, m = montazOrbity21(o), a = PRZERWA_21.od, b = PRZERWA_21.do, znak = (nr) => [celZaBrama21(o, nr, 1), celZaBrama21(o, nr, -1)];
    const przed = [-20, 100, 159, 160, 500, 857, 858, 3000].map((k) => [poleBramy21(o, k), wPorcie21(o, (k + .5) * o.krok, 9000, 20), m.obecny(m.adres(k, 4))]);
    const bramy = []; for (let i = 0; i < o.wloty.ile; i++) if (o.wloty.osie[i] > a - 40 && o.wloty.osie[i] < b + 40) bramy.push(i);
    ustawPrzerwe21(o);
    for (const k of [a, 500, b - 1, 500 - o.liczba]) for (const t of [0, 5000, 18000]) assert.ok(wPorcie21(o, (k + .5) * o.krok, t), `przęsło ${k}`);
    const wMiescie = naWyspach(nazwa) ? -60 : 9000;
    assert.ok(!wPorcie21(o, a * o.krok - 60, wMiescie, 50) && wPorcie21(o, a * o.krok - 40, wMiescie, 50) && !wPorcie21(o, b * o.krok + 60, wMiescie, 50));
    if (naWyspach(nazwa)) assert.ok(wPorcie21(o, a * o.krok - 60, 9000, 50) && !wPorcie21(o, 1000, 9000, 50), 'dzielnice tylko na wyspach');
    for (const [k, jest] of [[a - 1, true], [a, false], [b - 1, false], [b, true]]) for (let pole = 0; pole < 16; pole++) assert.equal(m.obecny(m.adres(k, pole)), jest, `przęsło ${k}`);
    m.zarejestrujDzielnice(100); assert.ok(m.obecny(m.dzialka(8, 5)));
    // odłączenie i odbudowa działają dalej, przęsło z przerwy nie wraca
    m.ustaw(m.adres(a - 1, 4), false); assert.ok(!m.obecny(m.adres(a - 1, 4))); m.ustaw(m.adres(a - 1, 4), true); m.ustaw(m.adres(a, 4), true);
    assert.ok(m.obecny(m.adres(a - 1, 4)) && !m.obecny(m.adres(a, 4)) && m.brakujace().length === 0);
    // na obu planetach w przerwie leżą 34 bramy, przecięte krawędzią nie ma żadnej
    assert.equal(bramy.filter((i) => bramaWPrzerwie21(o, i)).length, 34);
    for (const i of bramy) for (const d of [-1, 0, 1]) assert.equal(poleBramy21(o, o.wloty.osie[i] + d) !== 0, !bramaWPrzerwie21(o, i));
    // tablice przed przerwą wskazują bramę w drugim mieście
    const pierwsza = bramy.findIndex((i) => bramaWPrzerwie21(o, i)), ostatnia = bramy.findLastIndex((i) => bramaWPrzerwie21(o, i)), A = bramy[pierwsza - 1], B = bramy[ostatnia + 1], kod = (i) => 'G' + (i + 1).toString().padStart(4, '0');
    assert.equal(znak(A + 1)[0], kod(B)); assert.equal(znak(B + 1)[1], kod(A));
    ustawPrzerwe21(o, null);
    assert.deepEqual([-20, 100, 159, 160, 500, 857, 858, 3000].map((k) => [poleBramy21(o, k), wPorcie21(o, (k + .5) * o.krok, 9000, 20), m.obecny(m.adres(k, 4))]), przed);
    assert.equal(znak(A + 1)[0], kod(A + 1));
  });

  test(`Przerwa, ${nazwa}: kamera ringu i jego bramy nie działają nad odkrytym torem`, () => {
    const u = zPrzerwa(mapa), o = u.droga.orbita, r = utworzKadrRingu(u), stan = (s, bok, z = 0) => { const p = punktOrbity21(u.srodekRingu, o, s, bok, z); rozpoznajRing(r, p.x, p.y, z, p.kurs); return [r.sila, r.ciasno, r.sciana]; };
    for (let i = 0; i < o.wloty.ile; i++) if (bramaWPrzerwie21(o, i)) for (const bok of [0, 3000, 9000]) assert.deepEqual(stan(lukBramy21(o, i), bok), [0, 0, 0]);
    assert.ok(stan(150 * o.krok, 0)[0] > .9 && stan(870 * o.krok, 0)[0] > .9);
    // żadne podejście z listy F2 nie zaczyna w przerwie ani tuż przy niej
    for (const [id, p] of Object.entries(u.punkty.podejscia)) assert.ok(wGlab(o, (o.kat - Math.atan2(p.y - u.srodekRingu.y, p.x - u.srodekRingu.x)) * o.r) < -20000, id);
    ustawPrzerwe21(o, null);
    assert.ok(stan(500 * o.krok, 0)[0] > .9);
  });

  test(`Przerwa, ${nazwa}: kadłub jest zamknięty ścianami na krawędziach, z portalami toru i otworem nad rampą`, () => {
    const u = zPrzerwa(mapa), o = u.droga.orbita, K = u.droga.korpus, P = K.przerwa, a = PRZERWA_21.od * o.krok, b = PRZERWA_21.do * o.krok;
    const mesh = siatkiPortowC([], u.poczatek, uniform(new T.Vector3(0, 0, 1)), K, BARWY_STOCZNI).find((m) => m.name === 'RingStocznia:korpus'), g = mesh.geometry;
    const poz = g.attributes.position.array, ix = g.index.array, { kadlub, miasto, wnetrze } = g.userData.czesciPrzerwy, v = [0, 0, 0], n = ix.length / 3;
    assert.ok(poz.every(Number.isFinite) && g.attributes.normal.array.every(Number.isFinite) && wnetrze[1] === g.userData.czolaTarasu[0] && g.userData.czolaTarasu[1] === ix.length);      // na końcu siatki: czoła tarasu przy portach
    // każdy wierzchołek w układzie ringu: łuk, bok, z
    const lok = new Float64Array(poz.length);
    for (let i = 0; i < poz.length; i += 3) { const x = poz[i] - P.cx, y = poz[i + 1] - P.cy; lok[i] = zawin((o.kat - Math.atan2(y, x)) * o.r, o.obwod); lok[i + 1] = Math.sqrt(x * x + y * y) - o.r; lok[i + 2] = poz[i + 2]; }
    let najglebiej = -Infinity, naA = 0, naB = 0; const sB = P.krawedzie[1].s; assert.ok(sB > b + 645 && sB < b + 900, 'za salami Klifu');
    for (let i = 0; i < ix.length; i++) { const s = lok[3 * ix[i]], d = Math.min(s - a, b - s); najglebiej = Math.max(najglebiej, d); if (Math.abs(s - a) < .3) naA++; if (Math.abs(s - sB) < .3) naB++; }
    assert.ok(najglebiej < .5, `kadłub wchodzi w przerwę na ${najglebiej} m`); assert.ok(naA > 200 && naB > (naWyspach(nazwa) ? 150 : 200), `${naA} ${naB}`);
    // zamknięta bryła ma zerową sumę wektorów pola: zostają portale i otwór w dnie (ściana B stoi za salami Klifu, więc kołnierz powłoki przed nią daje do 2%)
    const S = [0, 0, 0], sciana = [0, 0], pole2 = (w) => w.reduce((q, p, i) => { const r = w[(i + 1) % w.length]; return q + (p[0] * r[1] - r[0] * p[1]) / 2; }, 0);
    for (let i = kadlub[0]; i < kadlub[1]; i += 3) {
      const [A, B, C] = [3 * ix[i], 3 * ix[i + 1], 3 * ix[i + 2]], e = [0, 1, 2].map((c) => poz[B + c] - poz[A + c]), f = [0, 1, 2].map((c) => poz[C + c] - poz[A + c]);
      v[0] = e[1] * f[2] - e[2] * f[1]; v[1] = e[2] * f[0] - e[0] * f[2]; v[2] = e[0] * f[1] - e[1] * f[0]; for (let c = 0; c < 3; c++) S[c] += v[c] / 2;
      for (const [w, s] of [[0, a], [1, sB]]) if ([A, B, C].every((q) => Math.abs(lok[q] - s) < .3)) sciana[w] += ((lok[B + 1] - lok[A + 1]) * (lok[C + 2] - lok[A + 2]) - (lok[B + 2] - lok[A + 2]) * (lok[C + 1] - lok[A + 1])) / 2;
    }
    const pelna = Math.abs(pole2(K.profil)), otwory = P.krawedzie.map((q) => q.otwory.reduce((x, [y0, y1, z0, z1]) => x + (y1 - y0) * (z1 - z0), 0)), rampy = otworyDna21(o), dno = 2360 * rampy.reduce((x, q) => x + q.do - q.od, 0);
    assert.ok(Math.abs(sciana[0] - (pelna - otwory[0])) < 200, `ściana miasta A ${sciana[0]}`); assert.ok(Math.abs(sciana[1] + (pelna - otwory[1])) < 200, `ściana miasta B ${sciana[1]}`);
    const styczna = (s) => { const k = o.kat - s / o.r; return [Math.sin(k), -Math.cos(k)]; }, tA = styczna(a), tB = styczna(sB);
    for (let c = 0; c < 2; c++) assert.ok(Math.abs(S[c] + otwory[0] * tA[c] - otwory[1] * tB[c]) < .02 * pelna, `bilans ściany ${c}: ${S[c]}`);
    assert.ok(Math.abs(S[2] + dno) < 2e4, `bilans dna ${S[2] + dno}`);
    // skrajnia pasa głównego przechodzi portalem B i otworem w dnie, pasy boczne portalami obu miast
    const T21 = utworzTrase21(o), w = {}, B = P.krawedzie[1].otwory;
    assert.ok(B.some(([y0, y1, z0, z1]) => y0 <= -1000 && y1 >= 1000 && z0 <= -4050 && z1 >= -2900));
    for (const { otwory: lista } of P.krawedzie) for (const y of [-1550, 1550]) assert.ok(lista.some(([y0, y1, z0, z1]) => y0 <= y - 300 && y1 >= y + 300 && z0 <= -3850 && z1 >= -3300));
    for (let s = T21.sRampy; s < T21.sKorony; s += 20) { T21.os(s, w); const gora = w.z + SKRAJNIA_TORU.gora * Math.cos(w.kat), dol = w.z + SKRAJNIA_TORU.dol * Math.cos(w.kat); if (gora > -2700 && dol < -2700) for (const h of [SKRAJNIA_TORU.gora, SKRAJNIA_TORU.dol]) { const x = s - h * Math.sin(w.kat); assert.ok(x > rampy[0].od && x < rampy[0].do, `skrajnia w ${s}`); } }
    // pusta platforma zjeżdża za Koroną przez drugi otwór: jej obrys (bez okrętu) mieści się w nim na całej grubości dna
    let przez = 0;
    for (let s = T21.sKorony; s < T21.sPustych; s += 20) { T21.osPustej(s, w); for (const x of [-945, 905]) for (const h of [0, -450]) { const z = w.z + x * Math.sin(w.kat) + h * Math.cos(w.kat), q = s + x * Math.cos(w.kat) - h * Math.sin(w.kat); if (z < -2631 && z > -2705) { przez++; assert.ok(q > rampy[1].od && q < rampy[1].do, `platforma w dnie przy ${s}`); } } }
    assert.ok(przez > 10); assert.ok(rampy[1].od > T21.sKorony + 3000, 'otwór zaczyna się dopiero za puszczeniem okrętu');
    for (let i = kadlub[0]; i < kadlub[1]; i += 3) { const q = [0, 1, 2].map((j) => 3 * ix[i + j]); if (q.every((j) => Math.abs(lok[j + 2] + 2700) < 1 && Math.abs(lok[j + 1]) < 1200)) assert.ok(!rampy.some((r) => q.every((j) => lok[j] > r.od - .3 && lok[j] < r.do + .3)), 'dno w otworze rampy'); }
    // ściany nad pokładem mają pełny przekrój tarasu i patrzą w przerwę
    let tarasy = 0;
    for (let i = miasto[0]; i < miasto[1]; i += 3) { const [A, C, D] = [3 * ix[i], 3 * ix[i + 1], 3 * ix[i + 2]], p = ((lok[C + 1] - lok[A + 1]) * (lok[D + 2] - lok[A + 2]) - (lok[C + 2] - lok[A + 2]) * (lok[D + 1] - lok[A + 1])) / 2; assert.ok(Math.abs(p) < 100 || (lok[A] < b - 10 ? p > 0 : p < 0), `ściana tarasu tyłem: ${p} m² w ${lok[A]}, ${lok[A + 1]}, ${lok[A + 2]}`); tarasy += Math.abs(p); }
    const wzor = P.krawedzie.flatMap((q) => q.nadPokladem).reduce((x, q) => x + Math.abs(pole2(q)), 0);
    assert.ok(naWyspach(nazwa) ? tarasy === 0 && wzor === 0 : Math.abs(tarasy - wzor) < 1e-4 * wzor && wzor > 1.5e8, `tarasy ${tarasy} wobec ${wzor}`);
    assert.ok(n < (naWyspach(nazwa) ? 340000 : 300000), `trójkątów kadłuba ${n}`);      // lico tarasu nad Ziemią ma własne wiersze co 400 m (`KROK_TARASU`)
  });
}

// ── Miasto przy krawędziach ──
/** Połowy wymiarów egzemplarza [x0, x1, y0, y1] w jego osiach, według wzorów z materiałów (`materialMetropolii.js`, `sylwety21.js`, `parki21.js`, `oprawy21.js`). */
function obrys(nazwa, g, d, k) {
  const v = d[k + 3], w = d[k + 7], h = d[k + 11];
  if (nazwa.startsWith('TN2-')) { const m = katalog[Math.floor(v)]; return [-m.dl / 2, m.dl / 2, -m.gl / 2, m.gl / 2]; }
  if (nazwa.startsWith('Daleka zabudowa')) return [-Math.abs(v) * .484, Math.abs(v) * .484, -Math.abs(w) * .484, Math.abs(w) * .484];
  if (nazwa.startsWith('Gaj-')) return [-.45 * w, .49 * w, -.46 * w, .46 * w];
  if (nazwa.startsWith('Podszyt-')) return [-w, w, -w, w];
  if (nazwa === 'Zieleńce') return [-w, w, -h, h];
  if (nazwa === 'Piesi') return [-.5, .5, -.5, .5];
  if (nazwa === 'Odbicia') return [-6.8, 17, -4.5, 4.5];
  if (nazwa === 'Styk') return [-6, 6, -3, 3];
  const { min, max } = g.boundingBox ?? (g.computeBoundingBox(), g.boundingBox);
  if (nazwa === 'Auta' || nazwa === 'Latarnie') return [min.x * v, max.x * v, min.y, max.y];
  if (/^(Taksowka|Kurier|Omnibus|Sygnal|Kolej)/.test(nazwa)) return [min.x, max.x, min.y, max.y];
  const x = Math.max(.03, w), y = Math.max(.03, h);
  return [min.x * x, max.x * x, min.y * y, max.y * y];
}

/** Odchyłka [m], o jaką egzemplarz może wystawać za krawędź: przęsła z Blendera są o 2–3 m dłuższe od podziału, piesi idą grupami. */
const LUZ = (nazwa) => nazwa === 'Piesi' || nazwa === 'Styk' ? 4 : /^(Podszyt|Odbicia)/.test(nazwa) ? 12 : /^(Pylon|PasDna|Pasaz|Kil|Zasilanie|Pochylnia|Chlodnia|Hala|Warsztat|Ogrod|Peron|Gaj|Zieleńce)/.test(nazwa) ? 4 : 1;

/** Wszystkie rysowane egzemplarze: wywołuje `f(nazwa, adres, głębokość w przerwie, siatka)`, głębokość ≤ 0 — całość w mieście. */
function przejrzyj(P, uklad, f) {
  const { orbita: o, pula } = uklad.droga;
  for (const m of P.siatki) {
    const g = m.geometry, n = g.instanceCount, nazwa = m.name.replace(/^RingStocznia:(21:)?/, '');
    if (!g.isInstancedBufferGeometry || !(n > 0) || nazwa === 'Skorupa miasta' || nazwa.startsWith('lewa:')) continue;      // lewa strona: `lewa21Obraz`
    const X0 = m.position.x - pula.cx, Y0 = m.position.y - pula.cy, luk = (x, y) => (o.kat - Math.atan2(Y0 + y, X0 + x)) * o.r;
    const adresy = m.userData.adresyMiasta ?? m.userData.adresyTN ?? null;
    if (g.attributes.miejsceTN) {
      const d = g.attributes.miejsceTN.data.array, k0 = g.attributes.miejsceTN.data.stride;
      for (let i = 0; i < n; i++) {
        const k = i * k0, [x0, x1, y0, y1] = obrys(nazwa, g, d, k), ax = d[k + 4], ay = d[k + 5], bx = d[k + 9] * d[k + 6] - d[k + 10] * d[k + 5], by = d[k + 10] * d[k + 4] - d[k + 8] * d[k + 6];
        let gl = -Infinity;
        for (const x of [x0, x1]) for (const y of [y0, y1]) gl = Math.max(gl, wGlab(o, luk(d[k] + ax * x + bx * y, d[k + 1] + ay * x + by * y)));
        f(nazwa, adresy ? adresy[i] : -1, gl, m);
      }
    } else if (g.attributes.drogaA) {
      const d = g.attributes.drogaA.data.array;
      for (let i = 0; i < n; i++) {
        const k = i * 16; let gl = -Infinity;
        for (const e of [0, 4]) for (const z of [-1, 1]) gl = Math.max(gl, wGlab(o, luk(d[k + e] + z * d[k + 8 + e], d[k + e + 1] + z * d[k + 9 + e])));
        f(nazwa, adresy[i], gl, m);
      }
    } else if (g.attributes.osadzenie) {
      const d = g.attributes.osadzenie.array, { min, max } = g.boundingBox ?? (g.computeBoundingBox(), g.boundingBox);
      for (let i = 0; i < n; i++) {
        const k = i * 4, c = Math.cos(d[k + 3]), s = Math.sin(d[k + 3]); let gl = -Infinity;
        for (const x of [min.x, max.x]) for (const y of [min.y, max.y]) gl = Math.max(gl, wGlab(o, luk(d[k] + c * x - s * y, d[k + 1] + s * x + c * y)));
        f(nazwa, adresy ? adresy[i] : -1, gl, m);
      }
    } else assert.fail('Nieznany układ instancji ' + m.name);
  }
}

for (const [nazwa, mapa] of PLANETY) test(`Przerwa, ${nazwa}: nic z miasta nie wchodzi w odkryty tor, a za krawędziami miasto jest pełne`, async (t) => {
  t.mock.method(globalThis, 'fetch', async (url) => new Response(readFileSync(url)));
  const u = zPrzerwa(mapa), o = u.droga.orbita, { montaz, pula } = u.droga, a = PRZERWA_21.od * o.krok, b = PRZERWA_21.do * o.krok, rampy = otworyDna21(o);
  const P = await wczytajPrzesla21(u, uniform(new T.Vector3(0, 0, 1)), glb('terra-nova/orbita-21'), glb('terra-nova/frachtowiec-m03/M03-pokaz'), (plik, lod) => glb('ships3d/' + plik + '_lod' + lod));
  t.after(() => { ustawPrzerweKanalu(null); for (const m of P.siatki) m.geometry.dispose(); for (const m of new Set(P.siatki.map((q) => q.material))) m.dispose(); });
  let czas = 10;
  const ustaw = (luk, bok, z, obrot, zaRufa = 1800, okoZ = 700) => {
    const p = punktOrbity21(u.srodekRingu, o, luk, bok, z), k = p.kurs + obrot, c = Math.cos(k), s = Math.sin(k); pula.luk = luk;
    P.pozycja(p.x, p.y, z, czas += .37, true, { position: { x: p.x - c * zaRufa, y: p.y - s * zaRufa, z: z + okoZ }, fov: 50, aspect: 32 / 9, viewH: 1080, przod: [c * .93, s * .93, -.36] });
  };
  const pelny = (tak) => { ustawPrzerwe21(o, tak ? null : PRZERWA_21); montaz.rewizja++; };
  // okręt na torze i w kanale przy obu krawędziach, nad miastem przy krawędzi, daleko w przerwie, w tunelu i nad rampą
  const POZY = [[192 * o.krok, 0, -3600, 0], [a + 900, 0, 0, Math.PI], [a - 1200, 0, 0, 0], [a - 700, -9000, 1500, .5], [a - 2600, -13000, 9400, .2], [a - 60, -5200, -419, 0, 330, 60], [b + 60, -7300, -419, Math.PI, 330, 60], [500 * o.krok, 0, -3600, 0], [b - 1500, 0, -3600, 0], [b + 900, -6000, 800, Math.PI], [b + 2500, -12000, 9400, Math.PI], [(rampy[0].od + rampy[0].do) / 2, 0, -1500, 0]];
  const widziane = new Set();
  for (const poza of POZY) {
    const opis = `łuk ${(poza[0] / 1000).toFixed(1)} km`, sa = new Map();
    pelny(false); ustaw(...poza);
    przejrzyj(P, u, (n, adres, gl) => {
      if (gl > LUZ(n)) assert.fail(`${opis}: ${n} (adres ${adres}) sięga ${gl.toFixed(1)} m w przerwę`);
      widziane.add(n); if (adres >= 0) sa.set(adres, n);
    });
    // drugi rysunek bez przebudowy list: ruch uliczny, promy i kursy statków w innej chwili
    ustaw(poza[0] + 3, ...poza.slice(1));
    przejrzyj(P, u, (n, adres, gl) => { if (gl > LUZ(n)) assert.fail(`${opis}, dalej: ${n} sięga ${gl.toFixed(1)} m w przerwę`); });
    // Ten sam ring bez przerwy: wszystko, co stoi w całości w mieście, jest też przy przerwie. Przęsła bez zapasu, budynki od 30 m,
    // ulice od 55 m (`wPorcie21` pyta o nie z promieniem 52 m od środka odcinka), drzewa od 95 m (znika cała rabata albo szpaler).
    pelny(true); ustaw(...poza);
    let brak = 0, wPrzerwie = 0, przyklad = '';
    przejrzyj(P, u, (n, adres, gl) => {
      if (adres < 0) return;
      if (gl > 30) { wPrzerwie++; return; }
      if (gl > (/^(Pylon|PasDna|Pasaz|Kil|Zasilanie|Pochylnia|Chlodnia|Hala|Ogrod|Peron|Konsola)/.test(n) ? 4 : /^(Ulice|Estakady|Świetliki|Latarnie|Sygnal)/.test(n) ? -55 : /^(Gaj|Podszyt|Zieleńce)/.test(n) ? -95 : -30) || sa.has(adres)) return;
      brak++; przyklad ||= `${n} ${adres} ${gl.toFixed(0)} m`;
    });
    assert.equal(brak, 0, `${opis}: przy przerwie brakuje ${brak} rzeczy miasta, np. ${przyklad}`);
    if (poza[0] > a && poza[0] < b) assert.ok(wPrzerwie > 300, `${opis}: pełny ring ma tu miasto (${wPrzerwie})`);
  }
  for (const n of ['Pylon', 'Pylon-LOD', 'Pylon-LOD-Rampa', 'Pylon-Rampa', 'Kil-LOD', ...(naWyspach(nazwa) ? [] : ['TN2-0', 'TN2-1', 'TN2-2-P', 'Piesi', 'Daleka zabudowa', 'Ulice', 'Estakady', 'Auta', 'Latarnie', 'Gaj-0']), 'Ogrod-LOD']) assert.ok(widziane.has(n), `próba nie objęła siatki ${n}`);

  // Żebra nad rampą, nad zjazdem pustych platform i nad studniami nawy nie mają płyty dna, a pierwsze za otworem już tak.
  const dno = (m) => { const z = m.geometry.attributes.position, ix = m.geometry.index; for (let i = 0; i < ix.count; i += 3) if ([0, 1, 2].every((j) => z.getZ(ix.getX(i + j)) < -2600)) return true; return false; };
  for (const rampa of rampy) { pelny(false); ustaw((rampa.od + rampa.do) / 2, 0, -1500, 0); const nry = new Map(); przejrzyj(P, u, (n, adres, gl, m) => {
    if (!/^(Pylon|PasDna)/.test(n)) return;
    const d = m.geometry.attributes.osadzenie.array; nry.set(m, (nry.get(m) ?? -1) + 1); const k = 4 * nry.get(m), s = (o.kat - Math.atan2(m.position.y - pula.cy + d[k + 1], m.position.x - pula.cx + d[k])) * o.r, nad = rampy.some((r) => s + o.krok / 4 > r.od + 1 && s - o.krok / 4 < r.do - 1) || studniaNawy(Math.floor(s / o.krok));
    assert.equal(dno(m), !nad, `${n} w ${(s / 1000).toFixed(2)} km`);
  }); }

  // Propaganda: ekrany stoją na tym, co zostało.
  const { domy } = await wczytajDzielnice21(), Q = new UkladCiagow({ orbita: o, plan: rozwiniecie21(o), montaz, domy }), REK = 8;
  for (const [s, ile] of [[a - 3000, 100], [b + 3000, 100], [500 * o.krok, 0]]) {
    Q.ustaw(s); let n = 0;
    for (const [rodzaj, L] of Object.entries(Q.listy)) for (let i = 0; i < L.n; i++, n++) { const x = L.dane[i * REK] + Q.x0, y = L.dane[i * REK + 1] + Q.y0, gl = wGlab(o, (o.kat - Math.atan2(y, x)) * o.r); assert.ok(gl <= ({ Brama: -2500, Helios: -840, Forum: -840, Selene: -840, Proporzec: -15, ProporzecD: -22 }[rodzaj] ?? -470), `${rodzaj} ${gl}`); }
    assert.ok(ile ? n > ile : n === 0, `ekranów przy ${(s / 1000).toFixed(0)} km: ${n}`);
  }
});

for (const [nazwa, mapa] of PLANETY) test(`Przerwa, ${nazwa}: skorupa miasta kończy się dokładnie na krawędziach`, { skip: !SKORUPA_GOTOWA && 'nawierzchnia21.js czeka na wstawkę przerwy' }, async (t) => {
  t.mock.method(globalThis, 'fetch', async (url) => new Response(readFileSync(url)));
  const { nawierzchnia21 } = await import('../src/3d/ringStocznia/nawierzchnia21.js');
  const o = wejscieStoczni(mapa(), [], 'C').orbita, u = rozwiniecie21(o), a = PRZERWA_21.od * o.krok, b = PRZERWA_21.do * o.krok, pula = { cx: 0, cy: 0 };
  ustawPrzerwe21(o);
  const G = nawierzchnia21(o, u, uniform(new T.Vector3(0, 0, 1)), new T.DataTexture(new Uint8Array(4), 1, 1), montazOrbity21(o)), g = G.mesh.geometry, w = [0, 0, 0];
  t.after(() => { g.dispose(); G.mesh.material.dispose(); });
  for (const sektor of [150, 159, 160, 192, 300, 500, 858, 860, 1003, 12]) {
    const k = o.kat - sektor * o.krok / o.r, x0 = o.r * Math.cos(k), y0 = o.r * Math.sin(k); G.ustaw(sektor, x0, y0, pula);
    const p = g.attributes.position.array, ix = g.index.array; let ileA = 0, ileB = 0, naj = -Infinity;
    for (let i = 0; i < g.drawRange.count; i += 3) {
      for (let j = 0; j < 3; j++) { const q = 3 * ix[i + j]; w[j] = zawin((o.kat - Math.atan2(y0 + p[q + 1], x0 + p[q])) * o.r, o.obwod); naj = Math.max(naj, Math.min(w[j] - a, b - w[j])); }
      if (Math.max(...w) > a - 1 && w[0] < a + 1) ileA++; if (Math.min(...w) < b + 1 && w[0] > b - 1) ileB++;
      if (Math.min(...w) < a + 1 && Math.max(...w) > b - 1 && Math.max(...w) - Math.min(...w) < o.obwod / 2) assert.fail(`trójkąt przez całą przerwę, sektor ${sektor}`);
    }
    assert.ok(naj < 1.5, `sektor ${sektor}: skorupa sięga ${naj} m w przerwę`); assert.ok(naWyspach(nazwa) || ileA > 100 && ileB > 100, `sektor ${sektor}: miasto dochodzi do krawędzi (${ileA}, ${ileB})`);
  }
  // ściany krawędzi mają ten sam przekrój co skorupa: jej wiersz na krawędzi leży na obrysie tarasu
  for (const [sektor, s] of [[159, a], [859, b]]) {
    const k = o.kat - sektor * o.krok / o.r, x0 = o.r * Math.cos(k), y0 = o.r * Math.sin(k); G.ustaw(sektor, x0, y0, pula);
    const p = g.attributes.position.array, ul = g.attributes.ulice.array, ix = g.index.array, W = przekrojTarasu21(u, s), byly = new Set(); let ile = 0;
    for (let i = 0; i < g.drawRange.count; i++) {
      const q = ix[i]; if (byly.has(q)) continue; byly.add(q);
      const x = x0 + p[3 * q], y = y0 + p[3 * q + 1]; if (Math.abs(zawin((o.kat - Math.atan2(y, x)) * o.r, o.obwod) - s) > .6) continue;
      const Y = Math.hypot(x, y) - o.r, z = p[3 * q + 2], od = Math.min(...W.flatMap((l) => l.map(([y1, z1], j) => { const [y2, z2] = l[(j + 1) % l.length], d = Math.max(1e-9, (y2 - y1) ** 2 + (z2 - z1) ** 2), f = Math.max(0, Math.min(1, ((Y - y1) * (y2 - y1) + (z - z1) * (z2 - z1)) / d)); return Math.hypot(Y - y1 - f * (y2 - y1), z - z1 - f * (z2 - z1)); })));
      assert.ok(od < 13, `przekrój w ${(s / 1000).toFixed(1)} km: punkt rodzaju ${ul[4 * q + 2]} (${Y.toFixed(0)}, ${z.toFixed(0)}) leży ${od.toFixed(1)} m od ściany`); ile++;
    }
    assert.ok(naWyspach(nazwa) || ile > 80, `wiersz na krawędzi ${ile}`);
  }
});
