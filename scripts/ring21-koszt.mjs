// Koszt CPU ringu Terra Novy nad Planetą 21 w samym Node (bez przeglądarki i GPU): ruch uliczny co klatkę,
// przebudowa list miasta po przesunięciu oka, zmiana sektora (nawierzchnia + przęsła), obrót kamery ponad próg.
//
//   node scripts/ring21-koszt.mjs [--rundy=3]
//
// Buduje to samo co gra (`wczytajPrzesla21` z prawdziwymi plikami z `assets/`) i woła `pozycja` jak klej strony.
// Liczby są w ms na wywołanie (mediana rund); porównuj wersje PO KOLEI na cichej maszynie — inny harness albo pełne
// testy w tle podnoszą wynik nawet dwukrotnie. Czy zmiana niczego nie gubi, sprawdza `scripts/ring21-odcisk.mjs`.
import { readFileSync } from 'node:fs';
import * as T from 'three/webgpu';
import { uniform } from 'three/tsl';
import { describePlanet } from '../src/3d/planetGen/planetGenSpec.js';
import { wczytajPrzesla21 } from '../src/3d/ringStocznia/przesla21.js';
import { ukladStoczni } from '../src/game/ringStocznia/ukladStoczni.js';
import { punktOrbity21 } from '../src/game/ringStocznia/orbita21.js';
import { zbudujUklad } from '../src/gra/mapaUkladu.js';
import { dodajPlanete } from '../src/gra/planeta21/modul.js';
import { wejscieStoczni } from '../src/gra/stocznia/stanStoczni.js';

const rundy = Number((process.argv.find((a) => a.startsWith('--rundy=')) || '').split('=')[1]) || 3;
globalThis.fetch = async (url) => new Response(readFileSync(url));
const glb = (nazwa) => { const b = readFileSync(new URL('../assets/' + nazwa + '.glb', import.meta.url)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); };
const mapa = zbudujUklad(undefined, { orbity: 10 });
dodajPlanete(mapa, describePlanet({ type: 'terran', seed: 21 }).rKm * 1000, 'ring');
const a = ukladStoczni(wejscieStoczni(mapa, [], 'C'));
const o = a.droga.orbita;
const t0 = performance.now();
const P = await wczytajPrzesla21(a, uniform(new T.Vector3(0, 0, 1)), glb('terra-nova/orbita-21'),
  glb('terra-nova/frachtowiec-m03/M03-pokaz'), (plik, lod) => glb('ships3d/' + plik + '_lod' + lod));
console.log('wczytanie', Math.round(performance.now() - t0), 'ms; sektorów', o.liczba, 'po', o.krok.toFixed(1), 'm');

// Okręt na łuku `luk` [m], oko za rufą i nad nim, wzrok w przód lekko w dół (jak kamera ringu).
function ustaw(luk, czas, { bok = 0, z = 0, obrot = 0, okoZ = 900, zaRufa = 1800 } = {}, budzet = null) {
  const p = punktOrbity21(a.srodekRingu, o, luk, bok, z);
  a.droga.pula.luk = luk;
  const k = p.kurs + obrot, c = Math.cos(k), s = Math.sin(k), d = Math.hypot(zaRufa, okoZ);
  P.pozycja(p.x, p.y, z, czas, true, { position: { x: p.x - c * zaRufa, y: p.y - s * zaRufa, z: z + okoZ }, fov: 50, aspect: 32 / 9, przod: [c * zaRufa / d, s * zaRufa / d, -okoZ / d] }, budzet);
}
// Przebudowa w porcjach jak w grze (budżet 0,6 ms na klatkę przy 240 Hz): czas KAŻDEGO wywołania `pozycja`, aż listy
// będą gotowe — najdłuższe wywołanie to przycięcie, które zostaje (krok dłuższy niż budżet), liczba — opóźnienie w klatkach.
const BUDZET = { ms: 0.6, teraz: () => performance.now() };
function porcje(nazwa, n, krok) {
  for (let i = 0; i < 6; i++) { krok(i); while (P.miasto.wToku()) krok(i); }
  const czasy = [], klatek = [];
  for (let i = 0; i < n; i++) {
    let ile = 0;
    do { const t = performance.now(); krok(i + 50); czasy.push(performance.now() - t); ile++; } while (P.miasto.wToku());
    klatek.push(ile);
  }
  czasy.sort((x, y) => x - y); klatek.sort((x, y) => x - y);
  const q = (t, p) => t[Math.min(t.length - 1, Math.floor(t.length * p))];
  console.log('  ' + nazwa.padEnd(48), 'p50', q(czasy, 0.5).toFixed(3).padStart(8), 'p95', q(czasy, 0.95).toFixed(3).padStart(8), 'max', q(czasy, 1).toFixed(3).padStart(8), 'ms; klatek na przebudowę', q(klatek, 0.5), '(najwięcej', q(klatek, 1) + ')');
}
function pomiar(nazwa, n, krok) {
  for (let i = 0; i < Math.min(n, 12); i++) krok(i);   // rozgrzanie JIT
  const wyn = [];
  for (let r = 0; r < rundy; r++) {
    const czasy = new Float64Array(n);
    for (let i = 0; i < n; i++) { const t = performance.now(); krok(i + r * n + 100); czasy[i] = performance.now() - t; }
    czasy.sort();
    wyn.push([czasy[n >> 1], czasy[Math.floor(n * 0.95)], czasy[n - 1]]);
  }
  wyn.sort((x, y) => x[0] - y[0]);
  const w = wyn[wyn.length >> 1];
  console.log('  ' + nazwa.padEnd(48), 'p50', w[0].toFixed(3).padStart(8), 'p95', w[1].toFixed(3).padStart(8), 'max', w[2].toFixed(3).padStart(8), 'ms');
}
const S0 = 40 * o.krok + 300;   // między portami, pełne miasto
const stan = () => { const s = P.stan.miasto; return `domy ${s.domy}, wieże ${s.wieze}, sylwety ${s.sylwety}, aut ${s.aut}, jezdnie ${s.jezdnie}, trójkąty miasta ${Math.round(s.trojkaty)}, przęseł ${Math.round(P.stan.trojkaty)}`; };
for (const [opis, opcje] of [['w kanale, z = −350', { z: -350, okoZ: 700 }], ['nad miastem, 6 km od kanału, z = 1500', { bok: -6000, z: 1500, okoZ: 1200 }], ['wysoko, z = 20 km', { z: 20000, okoZ: 6000, zaRufa: 9000 }]]) {
  ustaw(S0, 0, opcje);
  console.log('\n== ' + opis + ' — ' + stan());
  pomiar('postój (ruch uliczny co klatkę)', 240, (i) => ustaw(S0, 10 + i / 240, opcje));
  pomiar('lot 4 m na klatkę (bez przebudowy)', 240, (i) => ustaw(S0 + (i % 40) * 4, 10 + i / 240, opcje));
  pomiar('przebudowa miasta (skok 200 m, ten sam sektor)', 60, (i) => ustaw(S0 + (i % 3) * 200, 10 + i / 60, opcje));
  pomiar('zmiana sektora (skok o jeden sektor)', 60, (i) => ustaw(S0 + (i % 30) * o.krok, 10 + i / 60, opcje));
  pomiar('obrót kamery ponad próg', 60, (i) => ustaw(S0, 10 + i / 60, { ...opcje, obrot: (i % 20) * 0.2 }));
  porcje('W PORCJACH: przebudowa (skok 200 m)', 40, (i) => ustaw(S0 + (i % 3) * 200, 10 + i / 60, opcje, BUDZET));
  porcje('W PORCJACH: zmiana sektora', 40, (i) => ustaw(S0 + (i % 30) * o.krok, 10 + i / 60, opcje, BUDZET));
}
